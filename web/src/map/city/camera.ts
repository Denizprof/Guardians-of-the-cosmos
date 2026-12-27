// Matrix helpers for the city layer. 64-bit numbers throughout: 32-bit ones make close buildings jitter.
import { TILE_ZOOM } from './constants';

export type Vec3 = [number, number, number];

/** Map matrix -> matrix for one tile's metres (east, north, up from the tile's centre and base height). */
export function tileMatrix(a: ArrayLike<number>, x: number, y: number, side: number, baseZ: number): Float64Array {
  const n = 2 ** TILE_ZOOM, unit = 1 / n / side, ox = (x + 0.5) / n, oy = (y + 0.5) / n, m = new Float64Array(16);
  for (let r = 0; r < 4; r++) {
    m[r] = a[r] * unit; m[4 + r] = -a[4 + r] * unit; m[8 + r] = a[8 + r] * unit;
    m[12 + r] = a[r] * ox + a[4 + r] * oy + a[12 + r] + m[8 + r] * baseZ;
  }
  return m;
}

/** Where the camera is, in the matrix's own coordinates: the point that projects to x = y = w = 0. */
export function cameraOf(m: ArrayLike<number>): Vec3 {
  const row = (r: number) => [m[r], m[4 + r], m[8 + r]], [a, b, c] = [row(0), row(1), row(3)], d = [-m[12], -m[13], -m[15]];
  const cross = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  const bc = cross(b, c), ca = cross(c, a), ab = cross(a, b), det = a[0] * bc[0] + a[1] * bc[1] + a[2] * bc[2];
  return [0, 1, 2].map((k) => (d[0] * bc[k] + d[1] * ca[k] + d[2] * ab[k]) / det) as Vec3;
}

/** False when a box lies entirely outside one side of the view. */
export function inView(m: ArrayLike<number>, half: number, low: number, high: number): boolean {
  const out = [0, 0, 0, 0, 0];
  for (const x of [-half, half]) for (const y of [-half, half]) for (const z of [low, high]) {
    const p = [0, 1, 3].map((r) => m[r] * x + m[4 + r] * y + m[8 + r] * z + m[12 + r]);
    if (p[0] < -p[2]) out[0]++; if (p[0] > p[2]) out[1]++; if (p[1] < -p[2]) out[2]++; if (p[1] > p[2]) out[3]++; if (p[2] <= 0) out[4]++;
  }
  return !out.includes(8);
}
