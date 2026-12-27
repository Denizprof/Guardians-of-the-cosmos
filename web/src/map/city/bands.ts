// Roads as surfaces of a true width. MapLibre can draw a line at a width in metres, but computes it per map tile, and
// tiles further from the camera came out up to a quarter narrower: every road had a step where they met.
import type { P2 } from './geometry';

/** Sharper turns than this get a round corner instead of a point. */
const SHARP = Math.cos((50 * Math.PI) / 180);

const direction = (a: P2, b: P2): P2 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };

function outline(pts: readonly P2[], half: number): P2[] {
  const left: P2[] = [], right: P2[] = [];
  pts.forEach((p, i) => {
    const before = direction(pts[Math.max(0, i - 1)], pts[Math.max(1, i)]), after = direction(pts[Math.min(pts.length - 2, i)], pts[Math.min(pts.length - 1, i + 1)]);
    const k = half / (1 + before[0] * after[0] + before[1] * after[1]), n: P2 = [-(before[1] + after[1]) * k, (before[0] + after[0]) * k];
    left.push([p[0] + n[0], p[1] + n[1]]);
    right.push([p[0] - n[0], p[1] - n[1]]);
  });
  const steps = half < 1 ? 3 : 6;
  const cap = (c: P2, d: P2): P2[] => Array.from({ length: steps - 1 }, (_, k): P2 => {
    const t = ((k + 1) / steps) * Math.PI, u = Math.sin(t) * half, v = -Math.cos(t) * half; // from the right side round to the left
    return [c[0] + d[0] * u - d[1] * v, c[1] + d[1] * u + d[0] * v];
  });
  const end = direction(pts[pts.length - 2], pts[pts.length - 1]), start = direction(pts[1], pts[0]);
  return [...right, ...cap(pts[pts.length - 1], end), ...left.reverse(), ...cap(pts[0], start)];
}

/** Outlines (counter-clockwise, open) that together cover everything within `half` metres of the line. */
export function bands(line: readonly P2[], half: number): P2[][] {
  const pts = line.filter((p, i) => !i || Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]) > 0.02), out: P2[][] = [];
  if (pts.length < 2) return out;
  let from = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const a = direction(pts[i - 1], pts[i]), b = direction(pts[i], pts[i + 1]), cos = a[0] * b[0] + a[1] * b[1];
    // on the inside of a bend the edge runs backwards when the pieces are short for the width: start a new outline there
    const reach = half * Math.sqrt(Math.max(0, (1 - cos) / (1 + cos + 1e-9))), room = Math.min(Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]), Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]));
    if (cos > SHARP && reach * 2 < room) continue;
    out.push(outline(pts.slice(from, i + 1), half));
    from = i;
  }
  out.push(outline(pts.slice(from), half));
  return out;
}
