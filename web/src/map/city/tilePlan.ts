// Which tiles to show for a view.
import { inTurkiye, tileAt } from './constants';

/** Buildings appear from this zoom. */
export const CITY_ZOOM = 14.2;
export const tileKey = (x: number, y: number): string => `${x}-${y}`;

/** The tiles nearest to the centre of the view, nearest first; none outside Türkiye or when zoomed too far out. */
export function wantedTiles(lon: number, lat: number, zoom: number, most: number): { x: number; y: number }[] {
  if (zoom < CITY_ZOOM || !inTurkiye(lon, lat)) return [];
  const [cx, cy] = tileAt(lon, lat), ix = Math.floor(cx), iy = Math.floor(cy), out: { x: number; y: number; d: number }[] = [];
  // close up, only what is less than half a tile (about 1 km) beyond the centre's tile matters
  const reach = zoom >= 16.5 ? 0.6 : 1.1;
  for (let x = ix - 1; x <= ix + 1; x++) for (let y = iy - 1; y <= iy + 1; y++) {
    const d = Math.hypot(Math.max(0, x - cx, cx - x - 1), Math.max(0, y - cy, cy - y - 1));
    if (d <= reach) out.push({ x, y, d });
  }
  return out.sort((a, b) => a.d - b.d).slice(0, most).map(({ x, y }) => ({ x, y }));
}

/** A tile this many tiles (about 2 km each) from the middle of the view is not coming back by a little panning. */
const NEAR = 2.5;
/**
 * Loaded tiles to let go, oldest first. The ones just left stay for a while, as people pan back and forth, but not those of
 * another city: the streets of a tile alone take tens of megabytes. `cx` and `cy` are the middle of the view in tiles.
 */
export function tilesToDrop(loaded: readonly string[], wanted: readonly string[], cx: number, cy: number, most: number): string[] {
  const near = (key: string) => { const [x, y] = key.split('-').map(Number); return Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= NEAR; };
  const spare = loaded.filter((k) => !wanted.includes(k)), kept = spare.filter(near), room = Math.max(0, Math.round(most * 1.4) - wanted.length);
  const over = new Set(kept.slice(0, Math.max(0, kept.length - room)));
  return spare.filter((k) => over.has(k) || !kept.includes(k));
}
