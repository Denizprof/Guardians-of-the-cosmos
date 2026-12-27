import type { Box } from './geometry';

/** Türkiye's bounding box: west, south, east, north. */
export const TURKIYE: Box = [25.6, 35.75, 44.9, 42.2];
export const inTurkiye = (lon: number, lat: number): boolean => lon >= TURKIYE[0] && lon <= TURKIYE[2] && lat >= TURKIYE[1] && lat <= TURKIYE[3];

/** Building outlines, roads and the 3D mesh all use the same zoom 14 tile. */
export const TILE_ZOOM = 14;
const EQUATOR = 40075016.68557849;
export const tileLat = (y: number): number => (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** TILE_ZOOM))) * 180) / Math.PI;
/** Side of a tile in metres on the ground. */
export const tileMetres = (y: number): number => (EQUATOR * Math.cos((tileLat(y) * Math.PI) / 180)) / 2 ** TILE_ZOOM;
export const tileAt = (lon: number, lat: number): [number, number] => {
  const n = 2 ** TILE_ZOOM, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n];
};

/** Afternoon sun in the south-west, 40 degrees high: unit vector east, north, up. */
export const SUN: [number, number, number] = (() => {
  const az = (232 * Math.PI) / 180, el = (40 * Math.PI) / 180;
  return [Math.sin(az) * Math.cos(el), Math.cos(az) * Math.cos(el), Math.sin(el)];
})();

/** Height source of a building, as shown on its card. */
export const SOURCE = { mapped: 0, floors: 1, estimated: 2 } as const;
export type HeightSource = (typeof SOURCE)[keyof typeof SOURCE];
export const FLOOR = 3.1;

/** What a surface is made of; the numbers are read by the shader. */
export const KIND = { wall: 0, shop: 1, blank: 2, stone: 3, industrial: 4, glass: 5, flatRoof: 6, tiles: 7, lead: 8, gate: 9 } as const;
/** Small objects drawn as instances of one box. */
export const ITEM = { balcony: 0, hut: 1, tank: 2, panel: 3, chimney: 4, cooler: 5 } as const;
