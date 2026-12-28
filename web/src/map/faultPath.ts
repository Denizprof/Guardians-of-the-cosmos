// The mapped fault next to an epicentre, so that the drawn rupture runs where the fault really is.
export type LonLat = [number, number];
/** The rupture from the point next to the epicentre: `west` and `east` both start there. */
export interface FaultPath { west: LonLat[]; east: LonLat[] }

const NEAR_KM = 30; // farther than this from every mapped fault: we do not know which one would break
const JOIN_KM = 10; // gap across which the next mapped piece still counts as the same fault

const km = (a: LonLat, b: LonLat): number => {
  const dLon = ((((b[0] - a[0]) % 360) + 540) % 360) - 180;
  return Math.hypot(dLon * 111.32 * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180), (b[1] - a[1]) * 111.32);
};
const between = (a: LonLat, b: LonLat, f: number): LonLat => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
/** Heading a→b as a unit vector in km. */
const heading = (a: LonLat, b: LonLat): [number, number] => {
  const x = (b[0] - a[0]) * Math.cos((a[1] * Math.PI) / 180), y = b[1] - a[1], l = Math.hypot(x, y) || 1;
  return [x / l, y / l];
};

/** Goes along `first` (and the pieces that carry on from its end) for `want` km. */
function follow(lines: LonLat[][], used: Set<LonLat[]>, first: LonLat[], want: number): LonLat[] {
  const out: LonLat[] = [first[0]];
  let rest = first.slice(1), left = want;
  for (;;) {
    for (const p of rest) {
      const at = out[out.length - 1], d = km(at, p);
      if (d >= left) { out.push(between(at, p, left / d)); return out; }
      out.push(p);
      left -= d;
    }
    const end = out[out.length - 1];
    const dir = heading(out[out.length - 2] ?? end, end);
    let best: LonLat[] | null = null, bestLine: LonLat[] | null = null, turn = 0.5; // at most 60° of bend
    for (const l of lines) {
      if (used.has(l)) continue;
      const seg = km(end, l[0]) <= JOIN_KM ? l : km(end, l[l.length - 1]) <= JOIN_KM ? [...l].reverse() : null;
      if (!seg) continue;
      const h = heading(seg[0], seg[seg.length - 1]);
      const cos = h[0] * dir[0] + h[1] * dir[1];
      if (cos > turn) { turn = cos; best = seg; bestLine = l; }
    }
    if (!best) return out;
    used.add(bestLine!);
    rest = best;
  }
}

export function faultPath(lines: LonLat[][], lat: number, lon: number, lengthKm: number): FaultPath | null {
  const here: LonLat = [lon, lat], kx = Math.cos((lat * Math.PI) / 180);
  let near: { line: LonLat[]; i: number; at: LonLat; d: number } | null = null;
  for (const line of lines) {
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1], b = line[i];
      if (Math.abs(a[1] - lat) > 3) continue;
      const dx = (b[0] - a[0]) * kx, dy = b[1] - a[1];
      const f = Math.max(0, Math.min(1, ((lon - a[0]) * kx * dx + (lat - a[1]) * dy) / (dx * dx + dy * dy || 1)));
      const at = between(a, b, f), d = km(here, at);
      if (d <= NEAR_KM && (!near || d < near.d)) near = { line, i, at, d };
    }
  }
  if (!near) return null;
  const used = new Set([near.line]);
  const back = [near.at, ...near.line.slice(0, near.i).reverse()];
  const forth = [near.at, ...near.line.slice(near.i)];
  const a = follow(lines, used, back, lengthKm / 2), b = follow(lines, used, forth, lengthKm / 2);
  return a[a.length - 1][0] <= b[b.length - 1][0] ? { west: a, east: b } : { west: b, east: a };
}
