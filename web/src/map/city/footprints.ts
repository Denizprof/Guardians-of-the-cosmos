// Overture building tile -> outlines with a height, a roof and how the height is known.
import { classifyRings, VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { FLOOR, SOURCE, type HeightSource } from './constants';
import { area, centroid, cleanRing, clipHalfPlane, perimeter, pointInRing, ringBox, type P2 } from './geometry';
import { heightEstimator, knownFrom, type Known } from './heights';

export type Roof = 'auto' | 'flat' | 'hipped' | 'pyramid' | 'dome' | 'centralDome';
export interface Building {
  ring: P2[]; holes: P2[][];
  /** metres above the ground: underside (parts that start higher up), top, and the roof's share of it */
  base: number; top: number; roofHeight: number;
  roof: Roof; source: HeightSource; name: string; cls: string;
  /** mosques, churches and buildings mapped in 3D parts: stone, exact shape */
  landmark: boolean;
  /** cut at the tile border: the other half belongs to the next tile, so no wall there */
  cut: boolean;
  /** drawn by the next tile; here only so that roads, trees and balconies keep clear of it */
  outside: boolean;
  /** steady number from the building's own id: both tiles that draw a cut building give it the same look */
  look: number;
}
interface Raw { props: Record<string, string | number | boolean>; ring: P2[]; holes: P2[][]; at: P2; area: number; cut: boolean; outside: boolean; /** the first piece of its building */ first: boolean }

/** Tiles come with this much of their neighbours around them (64 of 4096 units; one is left for rounding). */
const MARGIN = 63 / 4096;
const TOUCH = 0.3;
const CUT_HEIGHT = 3 * FLOOR;
type Plane = [P2, number];
/** The tile itself, and the four strips around it. */
const inside = (h: number): Plane[] => [[[1, 0], -h], [[-1, 0], -h], [[0, 1], -h], [[0, -1], -h]];
const around = (h: number): Plane[][] => [[[[1, 0], h]], [[[-1, 0], h]], [[[0, 1], h], [[1, 0], -h], [[-1, 0], -h]], [[[0, -1], h], [[1, 0], -h], [[-1, 0], -h]]];
const clip = (r: P2[], planes: Plane[]): P2[] => planes.reduce((q, [n, keep]) => clipHalfPlane(q, [0, 0], n, keep), r);
/**
 * Is this building shared between two tiles? It is when it reaches further over the border than the neighbour can see.
 * Both tiles come to the same answer, so it is never drawn twice and never left out.
 */
export function isShared(ring: readonly P2[], side: number): boolean {
  const h = side / 2, far = side * MARGIN, [x0, y0, x1, y1] = ringBox(ring);
  return [[x0, x1], [y0, y1], [-x1, -x0], [-y1, -y0]].some(([lo, hi]) => lo < h - TOUCH && hi > h + TOUCH && (hi >= h + far || lo <= h - far));
}
export function lookOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 8;
}

const ROOFS: Record<string, Roof> = { dome: 'dome', onion: 'dome', pyramidal: 'pyramid', cone: 'pyramid', hipped: 'hipped', gabled: 'hipped', half_hipped: 'hipped', round: 'hipped', flat: 'flat' };
const LOW = /station|terminal|transport|kiosk|shed|^roof$|garage|parking|warehouse|hangar|toilets|industrial|service|greenhouse|barn|stable|farm/;
const LOW_NAME = /Terminal|İskele|İstasyon|Garı/;
const MOSQUE_NAME = / (Cami|Camii|Camisi|Mescidi)( |$)/;
const MIN_AREA = 9;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function readLayer(tile: VectorTile, name: string, side: number): Raw[] {
  const layer = tile.layers[name], out: Raw[] = [];
  if (!layer) return out;
  const e = layer.extent, m = side / e, half = side / 2;
  const local = (q: { x: number; y: number }): P2 => [q.x * m - half, half - q.y * m];
  for (let i = 0; i < layer.length; i++) {
    const f = layer.feature(i);
    if (f.type !== 3 || f.properties.is_underground === true) continue;
    for (const poly of classifyRings(f.loadGeometry())) {
      const open = poly.map((r) => r.map(local).slice(0, -1)), cut = isShared(open[0], side);
      let first = true;
      for (const [k, planes] of (cut ? [inside(half), ...around(half)] : [[]]).entries()) {
        const ring = cleanRing(clip(open[0], planes));
        if (ring.length < 3) continue;
        const at = centroid(ring), a = area(ring);
        if (a < (name === 'building' ? MIN_AREA : 0.3)) continue;
        const holes = open.slice(1).map((h) => cleanRing(clip(h, planes), false)).filter((h) => h.length > 2 && area(h) > 4);
        const outside = cut ? k > 0 : at[0] < -half || at[0] >= half || at[1] < -half || at[1] >= half;
        out.push({ props: f.properties, ring, holes, at, area: a, cut, outside, first });
        first = false;
      }
    }
  }
  return out;
}

const heightOf = (p: Raw['props']): [number, HeightSource] | null =>
  num(p.height) > 2 ? [num(p.height), SOURCE.mapped] : num(p.num_floors) > 0 ? [num(p.num_floors) * FLOOR, SOURCE.floors] : null;

function partsOf(parts: Raw[], fallback: number, name: string, cls: string): Building[] {
  return parts.map((q) => {
    const h = heightOf(q.props) ?? [Math.min(fallback, 12), SOURCE.estimated] as [number, HeightSource];
    const base = num(q.props.min_height), roof = ROOFS[text(q.props.roof_shape)] ?? 'flat', radius = Math.sqrt(q.area / Math.PI);
    const roofHeight = roof === 'flat' ? 0 : Math.min(num(q.props.roof_height) || radius * (roof === 'dome' ? 0.9 : 0.8), h[0] - base);
    return { ring: q.ring, holes: q.holes, base, top: h[0], roofHeight, roof, source: h[1], name, cls, landmark: true, cut: q.cut, outside: q.outside, look: lookOf(text(q.props.id)) };
  }).filter((b) => b.top - b.base > 0.2);
}

/** Every building of the tile, and those of its neighbours that stand near the border. `side` is the tile's width in metres; coordinates are metres from its centre. */
export function readBuildings(bytes: Uint8Array, side: number): Building[] {
  const tile = new VectorTile(new PbfReader(bytes));
  const whole = readLayer(tile, 'building', side), parts = readLayer(tile, 'building_part', side);
  const known: Known[] = whole.flatMap((q) => { const h = heightOf(q.props); return h ? [knownFrom(q.at, q.ring, h[0])] : []; });
  const estimate = heightEstimator(whole, known);
  const byParent = new Map<string, Raw[]>();
  for (const p of parts) {
    const id = text(p.props.building_id) || text(whole.find((w) => pointInRing(p.at, w.ring))?.props.id);
    const list = byParent.get(id);
    if (list) list.push(p); else byParent.set(id, [p]);
  }
  return whole.flatMap((q) => {
    const name = text(q.props['@name']), cls = text(q.props.class), mosque = cls === 'mosque' || MOSQUE_NAME.test(name);
    const guess = (): [number, HeightSource] => {
      const cap = LOW.test(cls) || LOW_NAME.test(name) ? 8 : q.area < 45 ? 2.6 + q.area / 18 : q.area < 70 ? 9.3 : Infinity;
      // each tile sees another half of a cut building, so an estimate from its size would differ between them
      return [Math.min(q.cut ? CUT_HEIGHT : estimate(q.at, q.area), cap), SOURCE.estimated];
    };
    const [top, source] = heightOf(q.props) ?? guess();
    const own = byParent.get(text(q.props.id)) ?? [];
    const covered = own.filter((p) => !num(p.props.min_height)).reduce((s, p) => s + p.area, 0) / q.area;
    const base = { ring: q.ring, holes: q.holes, base: 0, name, cls, cut: q.cut, outside: q.outside, look: lookOf(text(q.props.id)) };
    if (own.length) {
      const list = q.first ? partsOf(own, top, name, cls) : [];
      return covered < 0.6 ? [...list, { ...base, top: Math.min(top, 9), roofHeight: 0, roof: 'flat' as Roof, source: SOURCE.estimated, landmark: true }] : list;
    }
    const compact = (4 * Math.PI * q.area) / perimeter(q.ring) ** 2;
    const mapped = ROOFS[text(q.props.roof_shape)];
    const roof: Roof = mapped ?? (mosque ? (q.area > 60 && compact > 0.6 && !q.cut ? 'centralDome' : 'flat') : 'auto');
    const roofHeight = num(q.props.roof_height) || (roof === 'dome' || roof === 'pyramid' ? Math.sqrt(q.area) * 0.4 : 0);
    return [{ ...base, top, roofHeight: Math.min(roofHeight, top * 0.7), roof, source, landmark: mosque || /church|cathedral|museum|castle|monastery/.test(cls) }];
  });
}
