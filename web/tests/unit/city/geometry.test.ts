import { describe, expect, it } from 'vitest';
import { area, cleanRing, clipHalfPlane, Grid, insetRing, segmentRingDistance, signedArea, subtractStrip, type P2 } from '../../../src/map/city/geometry';

const square: P2[] = [[0, 0], [10, 0], [10, 10], [0, 10]];

describe('building outline geometry', () => {
  it('measures, insets and grows a square', () => {
    expect(signedArea(square)).toBe(100);
    expect(area(insetRing(square, 1))).toBeCloseTo(64);
    expect(area(insetRing(square, -1))).toBeCloseTo(144);
  });
  it('drops points on a straight wall and fixes the winding', () => {
    const r = cleanRing([[0, 0], [0, 10], [10, 10], [10, 0], [5, 0.05]]);
    expect(r).toHaveLength(4);
    expect(signedArea(r)).toBeGreaterThan(0);
  });
  it('cuts a square in half', () => {
    expect(area(clipHalfPlane(square, [5, 0], [1, 0], 0))).toBeCloseTo(50);
  });
  it('a strip through the middle leaves two parts', () => {
    const parts = subtractStrip(square, [5, -5], [5, 15], 1);
    expect(parts.map(area).map(Math.round)).toEqual([40, 40]);
  });
  it('a strip that ends inside leaves the rest whole', () => {
    expect(subtractStrip(square, [5, -5], [5, 4], 1).reduce((s, p) => s + area(p), 0)).toBeCloseTo(90);
  });
  it('is 0 metres from a line that crosses or lies inside, but not from one in the courtyard', () => {
    expect(segmentRingDistance([-5, 5], [15, 5], square)).toBe(0);
    expect(segmentRingDistance([4, 5], [6, 5], square)).toBe(0);
    expect(segmentRingDistance([13, 0], [13, 10], square)).toBeCloseTo(3);
    expect(segmentRingDistance([4.5, 5], [5.5, 5], square, [[[3, 3], [3, 7], [7, 7], [7, 3]]])).toBeCloseTo(1.5);
  });
  it('the grid finds neighbours across cells and negative coordinates', () => {
    const g = new Grid(40);
    g.add(1, [-5, -5, 5, 5]); g.add(2, [200, 200, 210, 210]);
    expect(g.near([-60, -60, -50, -50], 50)).toEqual([1]);
  });
});
