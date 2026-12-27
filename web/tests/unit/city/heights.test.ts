import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { heightEstimator, knownFrom, typicalHeight, type Known } from '../../../src/map/city/heights';

const known = (x: number, height: number, area = 200): Known => ({ at: [x, 0], area, height });

describe('estimated heights', () => {
  it('copies the middle value of the nearest buildings of similar size', () => {
    const list = [known(10, 9), known(20, 12), known(30, 30)];
    expect(heightEstimator(list, list)([0, 0], 200)).toBe(12);
  });
  it('prefers similar size over a little less distance', () => {
    const shops = [40, 45, 50, 55, 60].map((x) => known(x, 4, 40)), blocks = [70, 75, 80, 85, 90].map((x) => known(x, 24, 400));
    expect(heightEstimator([], [...shops, ...blocks])([0, 0], 400)).toBe(24);
  });
  it('needs three neighbours within 250 m, and ignores towers and wrong values', () => {
    const typical = typicalHeight(200, 0), ask = (l: Known[]) => heightEstimator([], l)([0, 0], 200);
    expect(ask([known(10, 20), known(20, 20)])).toBe(typical);
    expect(ask([260, 270, 280].map((x) => known(x, 20)))).toBe(typical);
    expect(ask([known(10, 180), known(20, 180), known(30, 0.5), known(40, 1)])).toBe(typical);
  });
  it('without neighbours, a dense centre is taller than a village', () => {
    const dense = Array.from({ length: 100 }, (_, i) => ({ at: [(i % 10) * 30 - 150, Math.floor(i / 10) * 30 - 150] as [number, number], area: 350 }));
    expect(heightEstimator(dense, [])([0, 0], 350)).toBeGreaterThan(heightEstimator([], [])([0, 0], 350));
  });
  it('is always a sensible height, whatever the size and density', async () => {
    await fc.assert(fc.property(fc.double({ min: 0, max: 1e6, noNaN: true }), fc.double({ min: 0, max: 5, noNaN: true }), (a, d) => {
      const h = typicalHeight(a, d);
      expect(h).toBeGreaterThan(3);
      expect(h).toBeLessThan(19);
    }));
  });
  it('measures the outline it is given', () => {
    expect(knownFrom([0, 0], [[0, 0], [10, 0], [10, 5], [0, 5]], 7)).toEqual({ at: [0, 0], area: 50, height: 7 });
  });
});
