// When the ground under a building was first built up: World Settlement Footprint Evolution (DLR, CC BY 4.0),
// yearly 1985-2015, about 60 m. It dates the land, not the single building. Made by scripts/build-built-years.py.
export const FIRST_YEAR = 1985;
export const LAST_YEAR = 2015;
const SIZE = 0.5, PX = 960;

/** 'before': no data, so no city. null: today's city. A number: only what stood by then. */
export function yearRule(year: number | null): number | 'before' | null {
  if (year === null || year > LAST_YEAR) return null;
  return year < FIRST_YEAR ? 'before' : year;
}
/** A pixel of the data: 0 = not built up by 2015, else the year minus 1984. */
export const standing = (value: number, year: number): boolean => value > 0 && value + 1984 <= year;
export const chunkOf = (lon: number, lat: number): string => `${Math.floor(lon / SIZE)}_${Math.floor(lat / SIZE)}`;
export const chunksOf = (west: number, south: number, east: number, north: number): string[] =>
  [...new Set([chunkOf(west, south), chunkOf(west, north), chunkOf(east, south), chunkOf(east, north)])];

let index: Promise<Set<string>> | null = null;
const pieces = new Map<string, Promise<Uint8ClampedArray>>();

async function get(url: string): Promise<Response> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`built-up years: HTTP ${r.status}`);
  return r;
}
async function pixels(url: string): Promise<Uint8ClampedArray> {
  const picture = await createImageBitmap(await (await get(url)).blob(), { colorSpaceConversion: 'none' });
  const ctx = new OffscreenCanvas(PX, PX).getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(picture, 0, 0);
  picture.close();
  return ctx.getImageData(0, 0, PX, PX).data;
}

/** For one tile: did the place (lon, lat) stand in `year`? `base` is the address of the data folder. */
export async function builtBy(base: string, year: number, west: number, south: number, east: number, north: number): Promise<(lon: number, lat: number) => boolean> {
  const has = await (index ??= get(`${base}index.json`).then(async (r) => new Set((await r.json()) as string[])).catch((e: unknown) => { index = null; throw e; }));
  const data = new Map<string, Uint8ClampedArray>();
  await Promise.all(chunksOf(west, south, east, north).filter((k) => has.has(k)).map(async (key) => {
    let p = pieces.get(key);
    if (!p) {
      p = pixels(`${base}${key}.png`);
      pieces.set(key, p);
      p.catch(() => pieces.delete(key));
      if (pieces.size > 4) pieces.delete(pieces.keys().next().value!); // 3.7 MB each
    }
    data.set(key, await p);
  }));
  return (lon, lat) => {
    const piece = data.get(chunkOf(lon, lat));
    if (!piece) return false;
    const x = Math.floor(((lon / SIZE) % 1) * PX), y = Math.min(PX - 1, Math.floor((1 - ((lat / SIZE) % 1)) * PX));
    return standing(piece[(y * PX + x) * 4], year);
  };
}
