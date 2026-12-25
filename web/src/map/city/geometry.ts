// Plane geometry for building outlines and road lines. All lengths are metres, east / north.
export type P2 = [number, number];

const EPS = 1e-9;

/** Signed area: positive for a counter-clockwise ring. Rings are open (first point not repeated). */
export function signedArea(r: readonly P2[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}
export const area = (r: readonly P2[]): number => Math.abs(signedArea(r));

export function centroid(r: readonly P2[]): P2 {
  let x = 0, y = 0;
  for (const p of r) { x += p[0]; y += p[1]; }
  return [x / r.length, y / r.length];
}

export function perimeter(r: readonly P2[]): number {
  let s = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]);
  return s;
}

/** Drops repeated and nearly collinear points (tile coordinates wobble by up to half a metre) and sets the winding. */
export function cleanRing(ring: readonly P2[], ccw = true, tolerance = 0.22): P2[] {
  let q = ring.slice();
  for (let changed = true; changed && q.length > 3; ) {
    changed = false;
    for (let i = 0; i < q.length; i++) {
      const a = q[(i + q.length - 1) % q.length], b = q[i], c = q[(i + 1) % q.length];
      const l = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const off = l < EPS ? 0 : Math.abs((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / l;
      if (off < tolerance || Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3) { q = [...q.slice(0, i), ...q.slice(i + 1)]; changed = true; break; }
    }
  }
  return signedArea(q) > 0 === ccw ? q : q.reverse();
}

/** Moves every wall inwards by `d` metres (outwards when negative); corners stay corners. Counter-clockwise rings. */
export function insetRing(r: readonly P2[], d: number): P2[] {
  const n = r.length;
  const normal = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, (a[0] - b[0]) / l]; };
  return r.map((v, k): P2 => {
    const p = normal(r[(k + n - 1) % n], v), q = normal(v, r[(k + 1) % n]);
    const s = d / Math.max(0.35, 1 + p[0] * q[0] + p[1] * q[1]);
    return [v[0] - (p[0] + q[0]) * s, v[1] - (p[1] + q[1]) * s];
  });
}

/** The part of the ring where (p - origin) . normal >= keep. */
export function clipHalfPlane(r: readonly P2[], origin: P2, normal: P2, keep: number): P2[] {
  const out: P2[] = [];
  const side = (p: P2) => (p[0] - origin[0]) * normal[0] + (p[1] - origin[1]) * normal[1] - keep;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[j], b = r[i], sa = side(a), sb = side(b);
    if (sa >= 0 !== sb >= 0) { const t = sa / (sa - sb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    if (sb >= 0) out.push(b);
  }
  return out;
}

/** Cuts the strip `half` metres either side of a-b out of a ring, and returns the pieces that remain. */
export function subtractStrip(r: readonly P2[], a: P2, b: P2, half: number, minArea = 1): P2[][] {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d: P2 = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n: P2 = [-d[1], d[0]];
  const back: P2 = [-d[0], -d[1]], right: P2 = [-n[0], -n[1]];
  const out: P2[][] = [];
  // left of the strip, right of it, then (between those two lines) behind its start and beyond its end
  let rest: P2[] = r.slice();
  for (const [origin, normal] of [[a, n], [a, right], [a, back], [b, d]] as [P2, P2][]) {
    const piece = clipHalfPlane(rest, origin, normal, half);
    if (piece.length > 2 && area(piece) >= minArea) out.push(piece);
    rest = clipHalfPlane(rest, origin, [-normal[0], -normal[1]], -half);
    if (rest.length < 3) break;
  }
  return out;
}

export function pointInRing(p: P2, r: readonly P2[]): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c;
  }
  return c;
}

export function pointSegment(p: P2, a: P2, b: P2): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
  const t = l < EPS ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l));
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}

const turn = (p: P2, q: P2, r: P2) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
export const crosses = (a: P2, b: P2, c: P2, d: P2): boolean => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

/** Distance between a line and a building; 0 when the line crosses it or runs inside it. Courtyards are outside. */
export function segmentRingDistance(a: P2, b: P2, ring: readonly P2[], holes: readonly (readonly P2[])[] = []): number {
  const inside = (p: P2) => pointInRing(p, ring) && !holes.some((h) => pointInRing(p, h));
  if (inside(a) || inside(b)) return 0;
  let best = Infinity;
  for (const r of [ring, ...holes]) {
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      if (crosses(a, b, r[j], r[i])) return 0;
      best = Math.min(best, pointSegment(r[i], a, b), pointSegment(a, r[j], r[i]), pointSegment(b, r[j], r[i]));
    }
  }
  return best;
}

export type Box = [number, number, number, number];
export function ringBox(r: readonly P2[]): Box {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}

/** Finds the items near a box without looking at all of them. */
export class Grid {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly size = 40) {}
  private each(b: Box, f: (key: number) => void): void {
    const s = this.size;
    for (let i = Math.floor(b[0] / s); i <= Math.floor(b[2] / s); i++) for (let j = Math.floor(b[1] / s); j <= Math.floor(b[3] / s); j++) f((i + 4096) * 8192 + j + 4096);
  }
  add(id: number, b: Box): void {
    this.each(b, (k) => { const c = this.cells.get(k); if (c) c.push(id); else this.cells.set(k, [id]); });
  }
  near(b: Box, margin = 0): number[] {
    const found = new Set<number>();
    this.each([b[0] - margin, b[1] - margin, b[2] + margin, b[3] + margin], (k) => this.cells.get(k)?.forEach((id) => found.add(id)));
    return [...found];
  }
}
