// How a building looks where nothing is mapped: wall colour, floors and window bays, and the roof read from the photo.
import { area, perimeter, type P2 } from './geometry';
import type { Building } from './footprints';
import type { Rgb } from './groundTiles';

export const SEEDS = 64;
/** A steady pseudo-random number (0 to 1) for building `id`; `salt` gives independent ones. */
export function chance(id: number, salt = 0): number {
  let h = Math.imul(id + 1, 0x9e3779b1) ^ Math.imul(salt + 1, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Plaster colours common on Turkish apartment blocks: cream, sand, white, salmon, ochre, pale grey, pale green. */
const PLASTER: Rgb[] = [[226, 211, 184], [214, 190, 155], [233, 229, 220], [219, 178, 150], [217, 183, 125], [203, 203, 199], [205, 212, 193], [229, 217, 200], [196, 171, 150], [238, 233, 224]];
const STONE: Rgb[] = [[205, 193, 168], [198, 184, 158], [212, 202, 180]];

export const isIndustrial = (b: Pick<Building, 'cls' | 'top'>, footprint: number): boolean => /industrial|warehouse|hangar|factory|manufacture/.test(b.cls) || (footprint > 2500 && b.top < 14 && !b.cls);

export function wallColour(b: Pick<Building, 'landmark'>, id: number): Rgb {
  const list = b.landmark ? STONE : PLASTER, c = list[Math.floor(chance(id, 1) * list.length)], k = 0.93 + 0.12 * chance(id, 2);
  return [c[0] * k, c[1] * k, c[2] * k];
}

/** Floors and window bays of a wall; the shader and the balconies must agree, so both use these numbers. */
export const FLOOR_HEIGHT = 3.05;
export const floorsOf = (height: number): number => Math.max(1, Math.round(height / FLOOR_HEIGHT));
export const baysOf = (length: number, seed: number): number => Math.max(1, Math.floor(length / (2.6 + (0.9 * seed) / (SEEDS - 1))));

/** Terracotta tiles in an aerial photo: clearly red, not too dark to tell. */
export const isTiled = ([r, g, b]: Rgb): boolean => r > 68 && r > g * 1.13 && r > b * 1.28;

/** Photo colours are dull and shaded; these bring them to the brightness of a sunlit surface, keeping their tint. */
export function tileColour(photo: Rgb | null, id: number): Rgb {
  const base: Rgb = [184, 104, 72], k = 0.9 + 0.2 * chance(id, 3);
  if (!photo) return [base[0] * k, base[1] * k, base[2] * k];
  const lift = 178 / Math.max(90, photo[0]);
  return [0, 1, 2].map((i) => (photo[i] * lift * 0.55 + base[i] * 0.45) * (0.95 + 0.1 * chance(id, 3))) as Rgb;
}
export function flatColour(photo: Rgb | null, id: number): Rgb {
  if (!photo) { const v = 150 + 40 * chance(id, 3); return [v, v * 0.985, v * 0.95]; }
  const light = (photo[0] + photo[1] + photo[2]) / 3, target = Math.max(105, Math.min(215, light * 1.2)), k = target / Math.max(20, light);
  // half-way to grey: flat roofs in the photo are tinted blue by the sky
  return photo.map((c) => (c * 0.55 + light * 0.45) * k) as Rgb;
}

function hullArea(points: readonly P2[]): number {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), hull: P2[] = [];
  for (const pass of [p, [...p].reverse()]) {
    const start = hull.length;
    for (const q of pass) {
      while (hull.length >= start + 2) {
        const a = hull[hull.length - 2], b = hull[hull.length - 1];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        hull.pop();
      }
      hull.push(q);
    }
    hull.pop();
  }
  return area(hull);
}

export type RoofShape = 'flat' | 'hipped' | 'sloped' | 'pyramid' | 'dome' | 'centralDome';
/** Roof shape and height. Where OpenStreetMap does not say, a red roof in the photo is pitched and any other is flat. */
export function roofOf(b: Building, ring: readonly P2[], photo: Rgb | null): { shape: RoofShape; rise: number; tiled: boolean } {
  if (b.cut) return { shape: 'flat', rise: 0, tiled: false }; // half a building: a pitched roof would not meet the other half
  const a = area(ring), root = Math.sqrt(a);
  const convex = a / Math.max(1e-6, hullArea(ring)) > 0.92 && ring.length <= 8;
  const narrow = (2 * a) / perimeter(ring); // about half the width of a long building
  if (b.roof === 'dome' || b.roof === 'centralDome' || b.roof === 'pyramid') return { shape: b.roof, rise: b.roofHeight || root * 0.4, tiled: false };
  const tiled = b.roof === 'hipped' || (b.roof === 'auto' && (photo ? isTiled(photo) : a < 220));
  if (!tiled || a < 16 || b.top - b.base < 2.2 || narrow < 1.2) return { shape: 'flat', rise: 0, tiled: b.roof === 'auto' && !!photo && isTiled(photo) };
  const rise = b.roofHeight || Math.min(3.4, Math.max(0.9, narrow * 0.55), (b.top - b.base) * 0.45);
  return { shape: convex && a < 1200 ? 'hipped' : 'sloped', rise, tiled: true };
}
