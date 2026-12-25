// OpenFreeMap tile (OpenStreetMap data) -> roads and railway tracks, and the water that trees must keep clear of.
import { classifyRings, VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import { TILE_ZOOM } from './constants';
import type { P2 } from './geometry';
import type { Road } from './roads';

const INDEX = 'https://tiles.openfreemap.org/planet';
const DRAWN = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'busway', 'service', 'path']);

let template: Promise<string> | null = null;
/** Address pattern of the current OpenFreeMap build; it changes every week, so it is asked for once per visit. */
function tileUrl(): Promise<string> {
  return (template ??= fetch(INDEX).then((r) => { if (!r.ok) throw new Error(`OpenFreeMap: HTTP ${r.status}`); return r.json() as Promise<{ tiles: string[] }>; })
    .then((j) => j.tiles[0]).catch((e: unknown) => { template = null; throw e; }));
}

export async function loadMapTile(x: number, y: number, signal?: AbortSignal): Promise<Uint8Array | null> {
  const url = (await tileUrl()).replace('{z}', String(TILE_ZOOM)).replace('{x}', String(x)).replace('{y}', String(y));
  const res = await fetch(url, { signal });
  if (res.status === 204 || res.status === 404) return null;
  if (!res.ok) throw new Error(`OpenFreeMap tile: HTTP ${res.status}`);
  return new Uint8Array(await res.arrayBuffer());
}

export interface MapTile { roads: Road[]; water: P2[][] }

export function readMapTile(bytes: Uint8Array | null, side: number): MapTile {
  if (!bytes?.length) return { roads: [], water: [] };
  const tile = new VectorTile(new PbfReader(bytes)), roads: Road[] = [], water: P2[][] = [];
  const lines = tile.layers.transportation, sea = tile.layers.water;
  const local = (extent: number) => (q: { x: number; y: number }): P2 => [(q.x / extent - 0.5) * side, (0.5 - q.y / extent) * side];
  for (let i = 0; i < (lines?.length ?? 0); i++) {
    const f = lines.feature(i), p = f.properties, kind = String(p.class);
    const track = kind === 'rail' || kind === 'transit';
    if (f.type !== 2 || !(track || DRAWN.has(kind)) || p.brunnel === 'tunnel' || p.subclass === 'platform') continue;
    const cls = track ? (p.subclass === 'tram' ? 'tram' : 'rail') : kind === 'path' && p.subclass === 'pedestrian' ? 'pedestrian' : p.ramp === 1 && kind !== 'minor' ? 'link' : kind;
    for (const l of f.loadGeometry()) roads.push({ cls, bridge: p.brunnel === 'bridge', oneway: p.oneway === 1 || p.oneway === -1, pts: l.map(local(lines.extent)) });
  }
  for (let i = 0; i < (sea?.length ?? 0); i++) {
    const f = sea.feature(i);
    if (f.type === 3) for (const poly of classifyRings(f.loadGeometry())) water.push(poly[0].map(local(sea.extent)));
  }
  return { roads, water };
}
