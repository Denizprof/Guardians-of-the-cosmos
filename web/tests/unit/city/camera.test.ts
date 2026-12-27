import { describe, expect, it } from 'vitest';
import { cameraOf, inView, tileMatrix, type Vec3 } from '../../../src/map/city/camera';
import { TILE_ZOOM } from '../../../src/map/city/constants';

type M = ArrayLike<number>;
const times = (m: M, p: number[]): number[] => [0, 1, 2, 3].map((r) => m[r] * p[0] + m[4 + r] * p[1] + m[8 + r] * p[2] + m[12 + r]);
/** Looks straight down from `eye`, 90 degrees wide. */
const down = ([x, y, z]: Vec3): number[] => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, -1, -x, -y, z - 1, z];

describe('camera', () => {
  it('finds where the camera is', () => {
    cameraOf(down([120, -40, 300])).forEach((v, i) => expect(v).toBeCloseTo([120, -40, 300][i], 9));
  });
  it('a tile\'s own metres land where the map puts the same place', () => {
    const n = 2 ** TILE_ZOOM, side = 1850, map = [2, 0.1, 0, 0, 0.3, -2, 0.2, 0.1, 0, 0.4, 3, 1, -1, 1, 0.5, 2];
    const m = tileMatrix(map, 9511, 6142, side, 80), east = 300, north = -200, up = 15;
    const there = [(9511.5 + east / side) / n, (6142.5 - north / side) / n, (80 + up) / side / n];
    const a = times(m, [east, north, up]), b = times(map, there);
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 12));
  });
  it('skips a tile that is out of view, and keeps one that surrounds the camera', () => {
    expect(inView(down([0, 0, 300]), 100, 0, 30)).toBe(true);
    expect(inView(down([5000, 0, 300]), 100, 0, 30)).toBe(false);
    expect(inView(down([0, 0, -50]), 100, 0, 30)).toBe(false); // behind the camera
    expect(inView(down([0, 0, 10]), 900, 0, 30)).toBe(true);
  });
});
