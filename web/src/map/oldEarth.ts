/**
 * Real pictures of the Earth in past years, for the year bar.
 *
 *  - before 1984: no worldwide picture is available as map tiles (Landsat began in 1972), so the globe is an old-style map;
 *  - 1984 to 2001: NASA Web-Enabled Landsat Data (WELD), three sets of three years: 1984-86, 1989-91, 1999-2001.
 *    One year alone has holes (few ground stations received Landsat then), so the other two years of the set
 *    fill them. A year between two sets shows the nearer one, and the year bar says when the photos were taken;
 *  - 2002 to 2017: NASA MODIS (Terra) surface reflectance of that very year, three 8-day pictures from July to
 *    September; the middle one of the three values of a pixel is shown, which removes most clouds;
 *  - from 2018: EOX Sentinel-2 cloudless, one mosaic a year (the one of 2017 is largely blank).
 *
 * Nothing is invented: every pixel is a pixel NASA served. Places without a photo stay transparent, and the
 * globe under them is grey.
 */
export const OLD_PROTOCOL = 'oldearth';
export const PHOTO_FIRST = 1984;
export const MODIS_FIRST = 2002;
export const SHARP_FIRST = 2018;

/** now: today's map. map: old-style map. landsat, modis, sharp: a real picture of that time. */
export type EarthLook = 'now' | 'map' | 'landsat' | 'modis' | 'sharp';

export function lookOf(year: number | null): EarthLook {
  if (year === null) return 'now';
  if (year < PHOTO_FIRST) return 'map';
  if (year < MODIS_FIRST) return 'landsat';
  return year < SHARP_FIRST ? 'modis' : 'sharp';
}

const LANDSAT_SETS: [number, number][] = [[1984, 1986], [1989, 1991], [1999, 2001]];

/** First and last year in which the photos shown for `year` were taken; null when there is no photo. */
export function photoYears(year: number): [number, number] | null {
  const look = lookOf(year);
  if (look === 'map') return null;
  if (look !== 'landsat') return [year, year];
  const away = ([a, b]: [number, number]) => (year < a ? a - year : year > b ? year - b : 0);
  return LANDSAT_SETS.reduce((best, s) => (away(s) < away(best) ? s : best));
}

const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best';
const WELD = 'Landsat_WELD_CorrectedReflectance_TrueColor_Global_Annual';
const MODIS = 'MODIS_Terra_L3_SurfaceReflectance_Bands143_8Day';
/** Starts of 8-day periods (days 185, 217 and 249 of the year). */
const MODIS_DAYS = ['07-04', '08-05', '09-06'];

export type Pick = 'first' | 'middle';

/** oldearth://landsat/1985/{z}/{y}/{x} -> the NASA pictures that make up the tile, or null for any other address. */
export function oldTileRequests(url: string): { urls: string[]; pick: Pick } | null {
  const m = /^oldearth:\/\/(landsat|modis)\/(\d{4})\/(\d{1,2})\/(\d{1,7})\/(\d{1,7})$/.exec(url);
  if (!m) return null;
  const [year, z, y, x] = m.slice(2).map(Number);
  if (lookOf(year) !== m[1] || x >= 2 ** z || y >= 2 ** z) return null;
  if (m[1] === 'modis') return { pick: 'middle', urls: MODIS_DAYS.map((d) => `${GIBS}/${MODIS}/default/${year}-${d}/GoogleMapsCompatible_Level8/${z}/${y}/${x}.jpg`) };
  const [a, b] = photoYears(year)!;
  const years = [b, b - 1, a]; // the last year of each set has the fewest holes
  // each WELD year runs from December to November and is named after its first day
  return { pick: 'first', urls: years.map((v) => `${GIBS}/${WELD}/default/${v - 1}-12-01/GoogleMapsCompatible_Level12/${z}/${y}/${x}.jpeg`) };
}

/** JPEG has no transparency: the service paints "no picture" black. */
const EMPTY = 10;

/** One picture out of several of the same place: see `Pick`. A pixel that is empty in all of them is transparent. */
export function mergePhotos(layers: Uint8ClampedArray[], pick: Pick): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(layers[0].length);
  const have: { l: Uint8ClampedArray; sum: number }[] = [];
  for (let i = 0; i < out.length; i += 4) {
    have.length = 0;
    for (const l of layers) {
      if (l[i] <= EMPTY && l[i + 1] <= EMPTY && l[i + 2] <= EMPTY) continue;
      have.push({ l, sum: l[i] + l[i + 1] + l[i + 2] });
      if (pick === 'first') break;
    }
    if (!have.length) continue;
    if (have.length > 1) have.sort((p, q) => p.sum - q.sum);
    const { l } = have[(have.length - 1) >> 1]; // of two, the darker one: the brighter is more often a cloud
    out[i] = l[i]; out[i + 1] = l[i + 1]; out[i + 2] = l[i + 2]; out[i + 3] = 255;
  }
  return out;
}

const PX = 256;

async function load(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const req = oldTileRequests(url);
  if (!req) throw new Error(`not an old-Earth tile address: ${url}`);
  const canvas: OffscreenCanvas | HTMLCanvasElement =
    typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(PX, PX) : Object.assign(document.createElement('canvas'), { width: PX, height: PX });
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D | null;
  if (!ctx) throw new Error('2D canvas unavailable for the old pictures');
  const got = await Promise.allSettled(req.urls.map(async (u) => {
    const res = await fetch(u, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${u}`);
    return createImageBitmap(await res.blob());
  }));
  signal.throwIfAborted();
  const layers: Uint8ClampedArray[] = [];
  for (const g of got) {
    if (g.status !== 'fulfilled') continue; // one missing picture leaves the others
    ctx.clearRect(0, 0, PX, PX);
    ctx.drawImage(g.value, 0, 0, PX, PX);
    g.value.close();
    layers.push(ctx.getImageData(0, 0, PX, PX).data);
  }
  if (!layers.length) throw (got[0] as PromiseRejectedResult).reason; // MapView reports it
  ctx.putImageData(new ImageData(mergePhotos(layers, req.pick), PX, PX), 0, 0);
  const blob = canvas instanceof HTMLCanvasElement
    ? await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('PNG encode failed'))), 'image/png'))
    : await canvas.convertToBlob({ type: 'image/png' });
  return blob.arrayBuffer();
}

let registered = false;

/** Register once (idempotent), like the other tile loaders. */
export function registerOldEarthProtocol(lib: {
  addProtocol: (name: string, fn: (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>) => void;
}) {
  if (registered) return;
  registered = true;
  lib.addProtocol(OLD_PROTOCOL, async (params, abort) => ({ data: await load(params.url, abort.signal) }));
}
