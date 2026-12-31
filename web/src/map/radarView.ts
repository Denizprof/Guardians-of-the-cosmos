// The whole globe as the Sentinel-1 radar sees it (OPERA RTC-S1 on NASA GIBS). One day holds only the strips flown
// that day, so each tile is put together from the newest day backwards until no hole is left.
import { isLite } from '../app/perf';
import type { TileOverlay } from './overlays';

export const RADAR_PROTOCOL = 'radar-view';
/** Two repeats of the 12-day orbit: a pass that was skipped once is still there. */
export const RADAR_DAYS = 24;
const ORBIT_DAYS = 12;
const PX = 256;
const GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/OPERA_L2_Radiometric_Terrain_Corrected_SAR_Sentinel-1/default';

/** The complete UTC days before `now`, newest first. */
export const radarDays = (now: Date, n = RADAR_DAYS): string[] =>
  Array.from({ length: n }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1 - i)).toISOString().slice(0, 10));

export function radarOverlay(now = new Date()): TileOverlay {
  return {
    id: `${RADAR_PROTOCOL}-all`,
    url: `${RADAR_PROTOCOL}://${radarDays(now, 1)[0]}/{z}/{y}/{x}`,
    // twice the picture size: a quarter of the tiles, because each may need 24 requests
    tileSize: PX * 2,
    minzoom: 0,
    maxzoom: isLite() ? 9 : 12, // closer in, the lighter version enlarges what it has
    opacity: 1,
    // grey like a radar picture: the colour channels of the product look like noise on a globe
    paint: { 'raster-saturation': -1, 'raster-contrast': 0.25, 'raster-brightness-min': 0.05 },
    attribution: 'OPERA RTC-S1 (Copernicus Sentinel-1) via NASA GIBS',
  };
}

/** Asks a whole orbit at once, then another if holes are left, until `draw` says the picture is full. Returns the days drawn. */
export async function collectDays<T>(days: string[], load: (day: string) => Promise<T>, draw: (picture: T) => { full: boolean; empty: boolean }, atOnce = ORBIT_DAYS): Promise<number> {
  let drawn = 0, failure: unknown, nothing = true;
  for (let i = 0; i < days.length; i += atOnce) {
    for (const got of await Promise.allSettled(days.slice(i, i + atOnce).map(load))) {
      if (got.status === 'rejected') { failure = got.reason; continue; }
      const { full, empty } = draw(got.value);
      drawn++;
      nothing &&= empty;
      if (full) return drawn;
    }
    if (drawn && nothing && i + atOnce >= ORBIT_DAYS) break; // open sea: the radar does not record here
  }
  if (!drawn) throw failure;
  return drawn;
}

async function tile(url: string, signal: AbortSignal): Promise<ArrayBuffer> {
  const [end, z, y, x] = url.slice(`${RADAR_PROTOCOL}://`.length).split('/');
  const canvas = new OffscreenCanvas(PX, PX);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.globalCompositeOperation = 'destination-over'; // what is drawn later (older) only fills the holes
  const after = new Date(Date.parse(`${end}T00:00:00Z`) + 864e5);
  await collectDays(radarDays(after), async (day) => {
    const r = await fetch(`${GIBS}/${day}/GoogleMapsCompatible_Level12/${z}/${y}/${x}.png`, { signal });
    if (!r.ok) throw Object.assign(new Error(`radar ${r.status}`), { status: r.status });
    return createImageBitmap(await r.blob());
  }, (picture) => {
    ctx.drawImage(picture, 0, 0, PX, PX);
    picture.close();
    const a = ctx.getImageData(0, 0, PX, PX).data;
    let holes = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i] === 0) holes++;
    return { full: holes === 0, empty: holes === PX * PX };
    // weak computer or connection: ask a few days at a time, and stop as soon as the picture is full
  }, isLite() ? 4 : ORBIT_DAYS);
  signal.throwIfAborted();
  return (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer();
}

let registered = false;

export function registerRadarProtocol(lib: {
  addProtocol: (name: string, fn: (params: { url: string }, abort: AbortController) => Promise<{ data: ArrayBuffer }>) => void;
}) {
  if (registered) return;
  registered = true;
  lib.addProtocol(RADAR_PROTOCOL, async (params, abort) => ({ data: await tile(params.url, abort.signal) }));
}
