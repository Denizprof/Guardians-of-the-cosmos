// Fits roads and buildings together, so that no building stands on asphalt.
//
// OpenStreetMap gives a road as a line and a class, not a width. Drawn at a fixed width per class, a third of
// the buildings in old İstanbul stood in the road (1,941 of 5,697). Here every road takes the width that is
// really free between its buildings; only where even a narrow lane does not fit is a building's corner cut back.
import { area, cleanRing, clipHalfPlane, Grid, pointInRing, ringBox, segmentRingDistance, subtractStrip, type Box, type P2 } from './geometry';

export interface Road {
  cls: string;
  bridge: boolean;
  /** one direction of a divided road, or a one-way street: narrower than the class's usual width */
  oneway?: boolean;
  pts: P2[];
}
export interface Outline {
  ring: P2[];
  holes: P2[][];
  /** landmarks and mapped 3D parts keep their exact shape */
  fixed: boolean;
}
export interface FittedLine { cls: string; bridge: boolean; oneway: boolean; width: number; pts: P2[] }
/** Where a small road runs through a building: the gateway in the wall. */
export interface Gate { outline: number; at: P2; dir: P2; width: number }
export interface FittedOutline extends Outline {
  /** index in the input */
  source: number;
  /** a road runs through it, under an archway */
  passed: boolean;
}
export interface FitReport {
  checked: number;
  /** stood in the road at the standard width of its class */
  before: number;
  cutBack: number;
  removed: number;
  gateways: number;
  /** still on asphalt after fitting: must be 0 */
  after: number;
}
export interface Fit { lines: FittedLine[]; outlines: FittedOutline[]; gates: Gate[]; report: FitReport }

/** Asphalt width in metres: usual, and the narrowest that still reads as that kind of road. */
export const ROAD_WIDTH: Record<string, { usual: number; least: number }> = {
  motorway: { usual: 20, least: 11 }, trunk: { usual: 15, least: 8 }, primary: { usual: 12, least: 6.5 }, secondary: { usual: 10, least: 5.5 },
  tertiary: { usual: 8, least: 4.2 }, minor: { usual: 5.5, least: 2.6 }, busway: { usual: 7, least: 3.2 }, service: { usual: 4, least: 2.2 },
  link: { usual: 6.5, least: 4 }, pedestrian: { usual: 6, least: 2.2 }, path: { usual: 1.8, least: 0.7 },
  rail: { usual: 3.2, least: 3.2 }, tram: { usual: 2.6, least: 2.6 },
};
/** Tracks: they keep one width and get no asphalt. */
export const isTrack = (cls: string): boolean => cls === 'rail' || cls === 'tram';
const MAJOR = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary']);
/** Free strip between asphalt and wall. */
export const KERB = 0.4;
const STEP = 12;
const ONEWAY = 0.65;
/** A road may change its width by this much from one piece to the next, so that it never jumps. */
const TAPER = 0.5;
const QUANTUM = 0.25;
/** Thinnest line still drawn, beside a landmark that may not be cut. */
const LEAST_HALF = 0.3;
const MIN_OUTLINE = 9;
/** A road goes through a building when at least this share of it remains on both sides; otherwise it only clips it. */
const THROUGH = 0.2;

interface Seg { road: number; a: P2; b: P2; half: number }
interface Work { ring: P2[]; holes: P2[][]; fixed: boolean; source: number; box: Box }

const segBox = (a: P2, b: P2): Box => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
const apart = (p: Box, q: Box, m: number) => p[0] > q[2] + m || p[2] < q[0] - m || p[1] > q[3] + m || p[3] < q[1] - m;

/**
 * Where to divide a-b, as shares of its length. A piece that touches the tile border is measured out from there:
 * the next tile sees the same road up to another point, and has to find the same pieces near the border.
 */
function stops(a: P2, b: P2, border: number): number[] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const seams = [0, 1].flatMap((i) => [-border, border].map((v) => (v - a[i]) / (b[i] - a[i]))).filter((t) => t > 0 && t < 1).sort((p, q) => p - q);
  const marks = [0, ...seams, 1], out = [0];
  for (let k = 1; k < marks.length; k++) {
    const from = marks[k - 1], to = marks[k], n = Math.max(1, Math.ceil(((to - from) * l) / STEP)), step = STEP / l;
    const fromSeam = k > 1, toSeam = k < marks.length - 1;
    for (let i = 1; i < n; i++) out.push(fromSeam === toSeam ? from + ((to - from) * i) / n : fromSeam ? from + i * step : to - (n - i) * step);
    out.push(to);
  }
  return out;
}

function split(roads: readonly Road[], border: number): Seg[] {
  const out: Seg[] = [];
  roads.forEach((r, road) => {
    const { usual, least } = ROAD_WIDTH[r.cls], half = Math.max(least, usual * (r.oneway ? ONEWAY : 1)) / 2;
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i], ts = stops(a, b, border);
      const at = (t: number): P2 => (t === 1 ? b : [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      for (let k = 1; k < ts.length; k++) out.push({ road, a: at(ts[k - 1]), b: at(ts[k]), half });
    }
  });
  return out;
}

/** The ring without what lies closer than `keep` to the road piece, or null when the road goes through the building. */
function cutBack(ring: P2[], s: Seg, keep: number, mayPass: boolean): P2[][] | null {
  const l = Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) || 1;
  const n: P2 = [-(s.b[1] - s.a[1]) / l, (s.b[0] - s.a[0]) / l];
  const whole = area(ring);
  const [left, right] = [clipHalfPlane(ring, s.a, n, keep), clipHalfPlane(ring, s.a, [-n[0], -n[1]], keep)];
  if (mayPass && Math.min(area(left), area(right)) > whole * THROUGH && segmentRingDistance(s.a, s.b, ring) === 0) return null;
  const best = area(left) > area(right) ? left : right;
  const loss = whole - area(best);
  const pieces = subtractStrip(ring, s.a, s.b, keep);
  const strip = whole - pieces.reduce((t, p) => t + area(p), 0);
  return loss <= strip * 1.6 + 3 ? [best] : pieces; // one clean straight cut where it costs little more
}

/** `border`: distance from the middle to the tile's edges, when the roads belong to a tile. */
export function fitRoads(input: readonly Road[], given: readonly Outline[], border = Infinity): Fit {
  // repeated points have no direction, so they are dropped first
  const roads = input.map((r) => ({ ...r, pts: r.pts.filter((p, i, all) => !i || Math.hypot(p[0] - all[i - 1][0], p[1] - all[i - 1][1]) > 0.05) }))
    .filter((r) => ROAD_WIDTH[r.cls] && r.pts.length > 1);
  const segs = split(roads, border);
  const work: (Work | null)[] = given.map((o, source) => ({ ring: o.ring, holes: o.holes, fixed: o.fixed, source, box: ringBox(o.ring) }));
  const grid = new Grid();
  work.forEach((w, i) => grid.add(i, w!.box));
  const report: FitReport = { checked: given.length, before: 0, cutBack: 0, removed: 0, gateways: 0, after: 0 };
  const inRoad = new Set<number>(), cut = new Set<number>(), passed = new Set<string>(), through = new Set<number>(), cutBy = new Set<string>();
  const passKey = (i: number, road: number) => `${work[i]!.source}/${road}`;

  // 1. cut back the buildings that leave no room for even the narrowest lane
  for (const s of segs) {
    const r = roads[s.road], keep = ROAD_WIDTH[r.cls].least / 2 + KERB, box = segBox(s.a, s.b);
    for (const i of grid.near(box, s.half)) {
      const w = work[i];
      if (!w || apart(w.box, box, s.half)) continue;
      const d = segmentRingDistance(s.a, s.b, w.ring, w.holes);
      if (d < s.half && r.cls !== 'path') inRoad.add(w.source);
      if (d >= keep || passed.has(passKey(i, s.road))) continue;
      if (r.cls === 'path') { if (d < LEAST_HALF + KERB) passed.add(passKey(i, s.road)); continue; }
      if (w.fixed) { if (d < LEAST_HALF + KERB) { passed.add(passKey(i, s.road)); through.add(w.source); } continue; }
      const key = `${w.source}/${s.road}`;
      const parts = cutBack(w.ring, s, keep + 0.02, !MAJOR.has(r.cls) && !cutBy.has(key));
      if (!parts) { passed.add(passKey(i, s.road)); through.add(w.source); continue; }
      work[i] = null;
      cut.add(w.source); cutBy.add(key);
      for (const p of parts) {
        const ring = cleanRing(p, true, 0.02);
        if (ring.length < 3 || area(ring) < MIN_OUTLINE) continue;
        const holes = w.holes.filter((h) => h.every((q) => pointInRing(q, ring)));
        const id = work.push({ ring, holes, fixed: false, source: w.source, box: ringBox(ring) }) - 1;
        grid.add(id, work[id]!.box);
      }
    }
  }

  // 2. every road piece takes the width that is free, and changes width gradually
  const near = (s: Seg, reach: number) => {
    const box = segBox(s.a, s.b);
    return grid.near(box, reach).filter((i) => work[i] && !apart(work[i]!.box, box, reach) && !passed.has(passKey(i, s.road)));
  };
  for (const s of segs) for (const i of near(s, s.half + KERB)) {
    const d = segmentRingDistance(s.a, s.b, work[i]!.ring, work[i]!.holes) - KERB;
    if (d < s.half) s.half = Math.max(LEAST_HALF, d);
  }
  for (let k = 1; k < segs.length; k++) if (segs[k].road === segs[k - 1].road) segs[k].half = Math.min(segs[k].half, segs[k - 1].half + TAPER / 2);
  for (let k = segs.length - 2; k >= 0; k--) if (segs[k].road === segs[k + 1].road) segs[k].half = Math.min(segs[k].half, segs[k + 1].half + TAPER / 2);

  const lines: FittedLine[] = [];
  segs.forEach((s, k) => {
    const width = Math.max(LEAST_HALF * 2, Math.floor((s.half * 2) / QUANTUM) * QUANTUM), last = lines[lines.length - 1];
    if (k && segs[k - 1].road === s.road && last.width === width) last.pts.push(s.b);
    else lines.push({ cls: roads[s.road].cls, bridge: roads[s.road].bridge, oneway: !!roads[s.road].oneway, width, pts: [s.a, s.b] });
  });

  // 3. gateways, and a last look at every building
  const slot = new Map<number, number>();
  const outlines: FittedOutline[] = [];
  work.forEach((w, i) => { if (w) slot.set(i, outlines.push({ ring: w.ring, holes: w.holes, fixed: w.fixed, source: w.source, passed: through.has(w.source) }) - 1); });
  const gates: Gate[] = [], bad = new Set<number>();
  for (const s of segs) {
    const r = roads[s.road], box = segBox(s.a, s.b);
    if (r.cls === 'path') continue;
    for (const i of grid.near(box, s.half)) {
      const w = work[i];
      if (!w || apart(w.box, box, s.half)) continue;
      if (passed.has(passKey(i, s.road))) { gates.push(...gatesOf(w, slot.get(i)!, s)); continue; }
      if (segmentRingDistance(s.a, s.b, w.ring, w.holes) < s.half - 0.01) bad.add(w.source);
    }
  }
  const alive = new Set(outlines.map((o) => o.source));
  report.before = inRoad.size;
  report.cutBack = [...cut].filter((c) => alive.has(c)).length;
  report.removed = given.length - alive.size;
  report.gateways = through.size;
  report.after = bad.size;
  return { lines, outlines, gates, report };
}

function gatesOf(w: Work, outline: number, s: Seg): Gate[] {
  const out: Gate[] = [];
  for (let i = 0, j = w.ring.length - 1; i < w.ring.length; j = i++) {
    const a = w.ring[j], b = w.ring[i];
    const den = (b[0] - a[0]) * (s.b[1] - s.a[1]) - (b[1] - a[1]) * (s.b[0] - s.a[0]);
    if (Math.abs(den) < 1e-9) continue;
    const t = ((s.a[0] - a[0]) * (s.b[1] - s.a[1]) - (s.a[1] - a[1]) * (s.b[0] - s.a[0])) / den;
    const u = ((s.a[0] - a[0]) * (b[1] - a[1]) - (s.a[1] - a[1]) * (b[0] - a[0])) / den;
    if (t < 0 || t > 1 || u < 0 || u >= 1) continue;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]), width = Math.min(4, Math.max(2.4, s.half * 2), 2 * Math.min(t, 1 - t) * l);
    if (width >= 1.8) out.push({ outline, at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], dir: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], width });
  }
  return out;
}
