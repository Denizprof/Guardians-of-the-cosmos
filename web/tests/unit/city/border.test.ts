// Two neighbouring tiles are built separately, and still have to fit together at their border.
import { describe, expect, it } from 'vitest';
import { clipLine } from '../../../src/map/city/assemble';
import { isShared, lookOf } from '../../../src/map/city/footprints';
import type { P2 } from '../../../src/map/city/geometry';
import { fitRoads, type Outline } from '../../../src/map/city/roads';

const SIDE = 1850, HALF = SIDE / 2, SEEN = (SIDE * 64) / 4096;
const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const inNext = (r: readonly P2[]): P2[] => r.map(([x, y]): P2 => [x - SIDE, y]);
/** What a tile really receives: nothing beyond the margin around it. */
const received = (r: readonly P2[]): P2[] => r.map(([x, y]): P2 => [Math.max(-HALF - SEEN, Math.min(HALF + SEEN, x)), y]);

describe('a building on the border', () => {
  it.each([[5, 10], [28, 10], [10, 28], [40, 6], [6, 40], [60, 60]])('%i m on this side and %i m on the other: both tiles agree', (here, there) => {
    const ring = box(HALF - here, 0, here + there, 12);
    expect(isShared(received(ring), SIDE)).toBe(isShared(received(inNext(ring)), SIDE));
    expect(isShared(received(ring), SIDE)).toBe(Math.max(here, there) > SEEN);
  });
  it('looks the same from both tiles', () => {
    expect(lookOf('08b1ec9018a1cfff')).toBe(lookOf('08b1ec9018a1cfff'));
    expect(lookOf('08b1ec9018a1cfff')).not.toBe(lookOf('08b1ec9018a1cffe'));
  });
});

describe('a road over the border', () => {
  it('is drawn by each tile up to the border only', () => {
    expect(clipLine([[0, 0], [20, 0]], 10)).toEqual([[[0, 0], [10, 0]]]);
    expect(clipLine([[-20, 0], [20, 0]], 10)).toEqual([[[-10, 0], [10, 0]]]);
    expect(clipLine([[0, 0], [5, 5], [5, 30], [0, 30], [0, 5]], 10)).toEqual([[[0, 0], [5, 5], [5, 10]], [[0, 10], [0, 5]]]);
    expect(clipLine([[20, 0], [30, 0]], 10)).toEqual([]);
  });
  it('gets the same width beside a house from both sides', () => {
    const house = box(HALF - 9, 2.4, 14, 10), line: P2[] = [[HALF - 70, 0], [HALF + 90, 0]];
    const width = (shift: (r: readonly P2[]) => P2[]) => {
      const o: Outline = { ring: shift(house), holes: [], fixed: false }, f = fitRoads([{ cls: 'minor', bridge: false, pts: received(shift(line)) }], [o], HALF);
      const x = shift([[HALF, 0]])[0][0];
      return f.lines.find((l) => l.pts.some((p, k) => k > 0 && l.pts[k - 1][0] <= x && p[0] >= x))?.width;
    };
    expect(width((r) => r.slice())).toBe(width(inNext));
  });
});
