// Small things that make a street look lived in: balconies, rooftop water heaters, stair huts, chimneys, trees.
// They are drawn from typical Turkish buildings, not surveyed. Trees stand where the aerial photo shows a green crown.
import { ITEM } from './constants';
import type { Item, Tree } from './buffers';
import { area, insetRing, pointInRing, ringBox, type P2 } from './geometry';
import type { Ground, Photo, Rgb } from './groundTiles';
import { baysOf, chance } from './look';
import type { Placed } from './mesh';
import type { Space } from './space';

const WHITE: Rgb = [226, 226, 222];
const SUNNY_LATITUDE = 39.4;

function balconies(p: Placed, space: Space): Item[] {
  if (p.plain || p.floors < 3 || chance(p.building.look, 10) < 0.18) return [];
  const best = p.walls.filter((w) => w.length > 5).sort((a, b) => Number(b.street) - Number(a.street) || b.length - a.length).slice(0, 2);
  const step = (p.eave - p.ground - p.building.base) / p.floors, every = chance(p.building.look, 11) < 0.5 ? 2 : 3;
  const solid: Rgb = chance(p.building.look, 12) < 0.5 ? [p.colour[0] * 1.06, p.colour[1] * 1.06, p.colour[2] * 1.06] : WHITE;
  const out: Item[] = [];
  for (const w of best) {
    const bays = baysOf(w.length, p.seed), bay = w.length / bays, d: P2 = [(w.b[0] - w.a[0]) / w.length, (w.b[1] - w.a[1]) / w.length], angle = Math.atan2(d[1], d[0]);
    const depth = w.street ? 0.9 : 1.25;
    for (let k = bays === 1 ? 0 : Math.floor(every / 2); k < bays; k += every) {
      const t = (k + 0.5) * bay, x = w.a[0] + d[0] * t + (d[1] * depth) / 2, y = w.a[1] + d[1] * t - (d[0] * depth) / 2;
      for (let f = 1; f < p.floors; f++) {
        const b: Item = { at: [x, y, p.ground + p.building.base + f * step], angle, size: [Math.min(bay * 0.88, w.length - 0.8), depth, 1.05], rgb: solid, kind: ITEM.balcony, id: p.id };
        if (space.claim([b], p, false)) out.push(b);
      }
    }
  }
  return out;
}

function rooftop(p: Placed, lat: number, space: Space): Item[] {
  const out: Item[] = [], size = area(p.ring);
  if (p.building.landmark) return out;
  if (p.shape === 'hipped' && p.ridge && size > 45) {
    const [a, b] = p.ridge, t = 0.2 + 0.6 * chance(p.building.look, 13);
    out.push({ at: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, p.top - 0.5], angle: Math.atan2(b[1] - a[1], b[0] - a[0]), size: [0.9, 0.55, 1.7], rgb: [186, 160, 140], kind: ITEM.chimney, id: p.id });
    return out;
  }
  if (p.shape !== 'flat' || size < 70 || p.floors < 2) return out;
  const roof = p.eave - 0.55, inner = insetRing(p.ring, 2), [x0, y0, x1, y1] = ringBox(inner);
  const wall = p.walls[0] ?? { a: p.ring[0], b: p.ring[1] }, angle = Math.atan2(wall.b[1] - wall.a[1], wall.b[0] - wall.a[0]);
  const free: P2[] = [];
  for (let y = y0 + 1; y < y1; y += 4.2) for (let x = x0 + 1; x < x1; x += 4.2) if (pointInRing([x, y], inner)) free.push([x, y]);
  if (!free.length) return out;
  const put = (...parts: Item[]) => { if (space.claim(parts, p, true)) out.push(...parts); };
  if (p.floors >= 3 && !p.plain) put({ at: [...free[Math.floor(free.length / 2)], roof], angle, size: [3.4, 2.6, 2.5], rgb: p.colour, kind: ITEM.hut, id: p.id });
  const heaters = p.plain ? 0 : Math.min(8, Math.round((size / 80) * (lat < SUNNY_LATITUDE ? 1 : 0.35)));
  const coolers = p.plain ? Math.min(12, Math.round(size / 160)) : 0;
  for (let k = 0; k < heaters + coolers && k < free.length; k++) {
    const [x, y] = free[Math.floor(chance(p.building.look, 20 + k) * free.length)];
    if (k >= heaters) put({ at: [x, y, roof], angle, size: [2.4, 1.5, 1.3], rgb: [196, 199, 200], kind: ITEM.cooler, id: p.id });
    else put({ at: [x, y, roof], angle: 0, size: [2, 1.3, 0.9], rgb: [40, 58, 92], kind: ITEM.panel, id: p.id }, { at: [x, y + 0.75, roof + 0.7], angle: 0, size: [1.7, 0.55, 0.55], rgb: WHITE, kind: ITEM.tank, id: p.id });
  }
  return out;
}

export const buildingItems = (placed: readonly Placed[], lat: number, space: Space): Item[] => placed.flatMap((p) => (p.building.outside ? [] : [...balconies(p, space), ...rooftop(p, lat, space)]));

const SPACING = 6.5;
const MOST_TREES = 16000;
/** How far a crown's bumps reach beyond its radius (the shader draws them), and the smallest tree worth drawing. */
export const CROWN = 1.2;
const SAPLING = 1.1;

/** A tree crown in the photo: dark, green, and uneven (lawns and fields are green but smooth). */
export function isCrown(photo: Pick<Photo, 'at'>, x: number, y: number): Rgb | null {
  const c = photo.at(x, y);
  if (!c || c[1] < c[0] * 1.03 || c[1] < c[2] * 1.06) return null;
  const light = (c[0] + c[1] + c[2]) / 3;
  if (light < 18 || light > 112) return null;
  let green = 0, sum = 0, square = 0, n = 0;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const q = photo.at(x + i * 1.9, y + j * 1.9);
    if (!q) continue;
    const l = (q[0] + q[1] + q[2]) / 3;
    n++; sum += l; square += l * l;
    if (q[1] >= q[0] && q[1] > q[2]) green++;
  }
  return green >= 6 && Math.sqrt(Math.max(0, square / n - (sum / n) ** 2)) > 5 ? c : null;
}

export function plantTrees(photo: Photo | null, space: Space, water: readonly P2[][], ground: Ground, side: number, baseZ: number): Tree[] {
  if (!photo) return [];
  const out: Tree[] = [];
  const n = Math.floor(side / SPACING);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const id = j * n + i, x = ((i + 0.15 + 0.7 * chance(id, 30)) / n - 0.5) * side, y = ((j + 0.15 + 0.7 * chance(id, 31)) / n - 0.5) * side;
    const crown = isCrown(photo, x, y);
    if (!crown) continue;
    const p: P2 = [x, y], z = ground(x, y) - baseZ, most = 1.7 + 1.9 * chance(id, 32), radius = Math.min(most, (side / 2 - Math.max(Math.abs(x), Math.abs(y))) / CROWN, space.room(p, most * CROWN, z + most * 3.5) / CROWN); // the next tile's trees are not known here
    if (radius < SAPLING || water.some((w) => pointInRing(p, w))) continue;
    space.plant(p, radius * CROWN);
    const lift = 88 / Math.max(45, (crown[0] + crown[1] + crown[2]) / 3);
    const grey = (crown[0] + crown[1] + crown[2]) / 3, dull = (c: number) => (c * 0.6 + grey * 0.4) * lift;
    out.push({ at: [x, y, z], height: radius * (2.6 + 0.8 * chance(id, 33)), radius, rgb: [dull(crown[0]) * 0.9, dull(crown[1]) * 1.05, dull(crown[2]) * 0.68], seed: chance(id, 34) });
  }
  // a forest would need far more than can be drawn: thin it evenly
  const keep = MOST_TREES / out.length;
  return keep >= 1 ? out : out.filter((_, k) => chance(k, 35) < keep);
}
