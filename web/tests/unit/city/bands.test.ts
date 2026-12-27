import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { bands } from '../../../src/map/city/bands';
import { pointInRing, pointSegment, signedArea, type P2 } from '../../../src/map/city/geometry';

describe('road surfaces', () => {
  it('a straight road has its exact width, and round ends', () => {
    const [ring] = bands([[0, 0], [100, 0]], 3);
    expect(signedArea(ring)).toBeGreaterThan(600);
    expect(Math.max(...ring.map((p) => p[1]))).toBeCloseTo(3);
    expect(Math.max(...ring.map((p) => p[0]))).toBeCloseTo(103);
  });
  it('covers the whole road and nothing beyond it, whatever the bends', async () => {
    const coord = fc.integer({ min: -60, max: 60 });
    await fc.assert(fc.property(fc.array(fc.tuple(coord, coord), { minLength: 2, maxLength: 7 }), fc.constantFrom(0.4, 1.4, 3, 9), fc.array(fc.tuple(fc.nat(6), fc.double({ min: 0, max: 1, noNaN: true }), fc.double({ min: -0.9, max: 0.9, noNaN: true })), { minLength: 5, maxLength: 5 }), (line, half, probes) => {
      const rings = bands(line as P2[], half);
      for (const r of rings) for (const p of r) expect(Math.min(...line.slice(1).map((b, i) => pointSegment(p, line[i], b)))).toBeLessThanOrEqual(half * 1.11);
      for (const [s, t, side] of probes) {
        const i = s % (line.length - 1), a = line[i], b = line[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (l < 1) continue;
        const q: P2 = [a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / l) * side * half, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / l) * side * half];
        expect(rings.some((r) => pointInRing(q, r))).toBe(true);
      }
    }), { numRuns: 2000 });
  });
});
