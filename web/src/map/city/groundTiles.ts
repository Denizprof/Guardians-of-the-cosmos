// Ground height and the aerial photo of one tile, read in the worker.
import { TILE_ZOOM } from './constants';
import { insetRing, pointInRing, ringBox, type P2 } from './geometry';
import { isPlaceholder } from '../placeholder';

const DEM_ZOOM = 11;
const DEM_PX = 256;
const DEM = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const PHOTO = 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile';
const PHOTO_ZOOM = 17;
const PHOTO_TILES = 2 ** (PHOTO_ZOOM - TILE_ZOOM);

async function image(url: string, signal?: AbortSignal): Promise<ImageBitmap> {
  const res = await fetch(url, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return createImageBitmap(await res.blob());
}
function pixels(w: number, h: number, draw: (g: OffscreenCanvasRenderingContext2D) => void): Uint8ClampedArray {
  const g = new OffscreenCanvas(w, h).getContext('2d', { willReadFrequently: true });
  if (!g) throw new Error('No 2D canvas');
  draw(g);
  return g.getImageData(0, 0, w, h).data;
}

export type Ground = (x: number, y: number) => number;

/**
 * Heights between the pixels of an elevation tile, exactly as MapLibre 6 draws its terrain: pixel i describes the middle
 * of its cell (i + 0.5). Reading it at the cell's corner put buildings and trees up to 5 m into a hillside.
 * `at` may be asked for pixels -1 and 256, which belong to the neighbouring tiles.
 */
export function between(at: (i: number, j: number) => number, u: number, v: number): number {
  const i = Math.floor(u - 0.5), j = Math.floor(v - 0.5), a = u - 0.5 - i, b = v - 0.5 - j;
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}

/** Ground height in metres at a point of the tile (metres from its centre). */
export async function loadGround(x: number, y: number, side: number, signal?: AbortSignal): Promise<Ground> {
  const per = 2 ** (TILE_ZOOM - DEM_ZOOM), tx = Math.floor(x / per), ty = Math.floor(y / per), px0 = x % per, py0 = y % per;
  // a tile at the edge of the elevation tile also needs the first pixels of the neighbour
  const need = (d: number, p: number) => d === 0 || (d < 0 ? p === 0 : p === per - 1);
  const jobs = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => [i, j])).filter(([i, j]) => need(i, px0) && need(j, py0));
  const tiles = await Promise.all(jobs.map(([i, j]) => image(`${DEM}/${DEM_ZOOM}/${tx + i}/${ty + j}.png`, signal).catch((e: unknown) => {
    if (signal?.aborted || (!i && !j)) throw e;
    return null; // without a neighbour the last own pixel is used
  })));
  const w = DEM_PX + 2;
  const px = pixels(w, w, (g) => tiles.forEach((t, k) => { if (t) g.drawImage(t, 1 + jobs[k][0] * DEM_PX, 1 + jobs[k][1] * DEM_PX); t?.close(); }));
  const at = (i: number, j: number): number => {
    const o = ((j + 1) * w + i + 1) * 4;
    if (px[o + 3]) return px[o] * 256 + px[o + 1] + px[o + 2] / 256 - 32768;
    const inside = (k: number) => Math.max(0, Math.min(DEM_PX - 1, k));
    return at(inside(i), inside(j));
  };
  const scale = DEM_PX / per / side, ox = (px0 / per) * DEM_PX, oy = (py0 / per) * DEM_PX, clamp = (k: number) => Math.max(0, Math.min(DEM_PX, k));
  return (mx, my) => between(at, clamp(ox + (mx + side / 2) * scale), clamp(oy + (side / 2 - my) * scale));
}

export type Rgb = [number, number, number];
export class Photo {
  constructor(private readonly px: Uint8ClampedArray, private readonly size: number, private readonly side: number) {}
  at(x: number, y: number): Rgb | null {
    const i = Math.floor((x / this.side + 0.5) * this.size), j = Math.floor((0.5 - y / this.side) * this.size);
    if (i < 0 || j < 0 || i >= this.size || j >= this.size) return null;
    const o = (j * this.size + i) * 4;
    return this.px[o + 3] ? [this.px[o], this.px[o + 1], this.px[o + 2]] : null;
  }
  /** The roof's own colour: the middle value of the pixels well inside it, so shadows and neighbours do not count. */
  roof(ring: readonly P2[]): Rgb | null {
    const [x0, y0, x1, y1] = ringBox(ring), inner = insetRing(ring, Math.min(1.5, Math.min(x1 - x0, y1 - y0) * 0.15));
    const step = Math.max(0.9, Math.sqrt(((x1 - x0) * (y1 - y0)) / 60)), found: Rgb[] = [];
    for (let x = x0 + step / 2; x < x1; x += step) for (let y = y0 + step / 2; y < y1; y += step) {
      const c = pointInRing([x, y], inner) ? this.at(x, y) : null;
      if (c) found.push(c);
    }
    if (found.length < 3) return null;
    // a little above the middle: the shaded half of a pitched roof would darken it
    const mid = (k: number) => { const v = found.map((c) => c[k]).sort((a, b) => a - b); return v[Math.floor(v.length * 0.58)]; };
    return [mid(0), mid(1), mid(2)];
  }
}

/** The tile's aerial photo at about 0.9 m per pixel, or null where Esri has none that sharp. */
export async function loadPhoto(x: number, y: number, side: number, signal?: AbortSignal): Promise<Photo | null> {
  const jobs = Array.from({ length: PHOTO_TILES ** 2 }, (_, k) => [k % PHOTO_TILES, Math.floor(k / PHOTO_TILES)]);
  const tiles = await Promise.all(jobs.map(([i, j]) => image(`${PHOTO}/${PHOTO_ZOOM}/${y * PHOTO_TILES + j}/${x * PHOTO_TILES + i}`, signal).catch((e: unknown) => {
    if (signal?.aborted) throw e;
    return null; // one missing photo tile only means plain roof colours there
  })));
  const size = PHOTO_TILES * 256;
  const px = pixels(size, size, (g) => tiles.forEach((t, k) => { if (t) g.drawImage(t, jobs[k][0] * 256, jobs[k][1] * 256); t?.close(); }));
  return isPlaceholder(px) || tiles.filter(Boolean).length < jobs.length / 2 ? null : new Photo(px, size, side);
}
