// Outlines from different sources sometimes overlap. Two buildings in one place would cut through each other,
// so the smaller one is cut back to the other's wall, or dropped when it lies mostly inside a building at least as tall.
import earcut from 'earcut';
import { area, cleanRing, clipHalfPlane, Grid, insetRing, pointInRing, ringBox, signedArea, type P2 } from './geometry';
import type { Building } from './footprints';

/** Shared ground in square metres that nobody can see, and that is not worth dropping a building for. */
const TOLERATED = 0.05;
const SLIVER = 2;
const MOSTLY = 0.5;
const SMALLEST = 9;

type Triangle = [P2, P2, P2];
const triangles = (r: readonly P2[]): Triangle[] => {
  const t = earcut(r.flat()), out: Triangle[] = [];
  for (let k = 0; k < t.length; k += 3) { const q: Triangle = [r[t[k]], r[t[k + 1]], r[t[k + 2]]]; out.push(signedArea(q) > 0 ? q : [q[0], q[2], q[1]]); }
  return out;
};
/** The part of any ring that lies inside a convex, counter-clockwise one. */
export function insideConvex(ring: readonly P2[], convex: readonly P2[]): P2[] {
  let r: P2[] = ring.slice();
  for (let i = 0; i < convex.length && r.length > 2; i++) {
    const a = convex[i], b = convex[(i + 1) % convex.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l > 1e-6) r = clipHalfPlane(r, a, [(a[1] - b[1]) / l, (b[0] - a[0]) / l], 0);
  }
  return r.length > 2 ? r : [];
}
export const overlapArea = (a: readonly P2[], b: readonly P2[]): number => triangles(b).reduce((s, t) => { const r = insideConvex(a, t); return s + (r.length ? area(r) : 0); }, 0);

/** `ring` cut along the wall of `other` that costs the least, or null when no single cut separates them. */
function cutAgainst(ring: P2[], other: readonly P2[]): P2[] | null {
  let best: P2[] | null = null;
  for (let i = 0; i < other.length; i++) {
    const a = other[i], b = other[(i + 1) % other.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) continue;
    const kept = clipHalfPlane(ring, a, [(b[1] - a[1]) / l, (a[0] - b[0]) / l], 0.02);
    if (kept.length > 2 && (!best || area(kept) > area(best)) && overlapArea(kept, other) < TOLERATED) best = kept;
  }
  return best;
}

/** Pulls all walls in a little: for corners that interlock, where no straight cut helps. */
function shrink(ring: P2[], other: readonly P2[]): P2[] | null {
  for (let d = 0.3; d <= 1.5; d += 0.3) {
    const r = insetRing(ring, d);
    if (signedArea(r) > area(ring) * 0.6 && r.every((p) => pointInRing(p, ring)) && overlapArea(r, other) < TOLERATED) return r;
  }
  return null;
}

export function separate(input: readonly Building[]): Building[] {
  const rings: (P2[] | null)[] = input.map((b) => b.ring), grid = new Grid(30);
  input.forEach((b, i) => grid.add(i, ringBox(b.ring)));
  // the largest keep their shape; landmarks always do
  // a building shared by two tiles comes next: the tiles must agree on its shape, and each sees only half its size
  const order = input.map((_, i) => i).sort((a, b) => Number(input[b].landmark) - Number(input[a].landmark) || Number(input[b].cut) - Number(input[a].cut) || area(input[b].ring) - area(input[a].ring));
  const rank = new Map(order.map((i, k) => [i, k]));
  for (const i of order) {
    const b = input[i];
    if (b.landmark || b.base > 0) continue;
    for (const j of grid.near(ringBox(b.ring))) {
      const mine = rings[i], other = rings[j];
      if (j === i || !mine || !other || rank.get(j)! > rank.get(i)! || input[j].base >= b.top || input[j].holes.some((h) => pointInRing(mine[0], h))) continue;
      const shared = overlapArea(mine, other);
      if (shared < TOLERATED) continue;
      if (shared > area(mine) * MOSTLY) { if (b.top <= input[j].top + 0.5) rings[i] = null; continue; } // taller: a tower on its podium stays
      const cut = cutAgainst(mine, other), clean = cut && cleanRing(cut, true, 0.02);
      if (clean && clean.length > 2 && area(clean) >= SMALLEST) rings[i] = clean;
      else rings[i] = shrink(mine, other) ?? (shared > SLIVER ? null : mine);
    }
  }
  return input.flatMap((b, i) => { const ring = rings[i]; return ring ? [ring === b.ring ? b : { ...b, ring, holes: b.holes.filter((h) => h.every((p) => pointInRing(p, ring))) }] : []; });
}
