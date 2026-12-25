// Streets at the width the fitting step found for them, draped over the terrain, with shadows and names on top.
import type { Coordinates, ExpressionSpecification, GeoJSONSource, ImageSource, LayerSpecification, Map as MlMap } from 'maplibre-gl';
import { FONT } from '../style';
import { mapNameExpression } from '../../i18n';
import { tileMetres, TILE_ZOOM } from './constants';
import { SHADOW_MARGIN } from './groundShadow';
import type { CityTile } from './buildTile';
import { bands } from './bands';
import type { P2 } from './geometry';
import { isTrack } from './roads';

const ROADS = 'city-roads';
const SURFACES = 'city-surfaces';
const GROUND = 'city-ground';
const NAMES = 'city-names';
type E = ExpressionSpecification;

/** Pixels per metre in the middle of Türkiye (39 degrees north; 4% off at most in its south and north). */
const px = (z: number) => 2 ** z / 78271.517 / Math.cos((39 * Math.PI) / 180);
const metres = (m: number): E => ['interpolate', ['exponential', 2], ['zoom'], 12, m * px(12), 22, m * px(22)];
const ramp = (from: number, to: number, v: number): E => ['interpolate', ['linear'], ['zoom'], from, 0, to, v];
const has = (...c: string[]): E => ['in', ['get', 'c'], ['literal', c]] as unknown as E;
/** Roads with a line down the middle. */
const MARKED = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const BIG = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'link', 'busway'];
const line = { type: 'line' as const, source: ROADS, minzoom: 13.5 };
// From z12, although invisible until 17: towards the horizon the map uses coarser tiles, and those would leave the layer out.
const cover = { source: 'openmaptiles', type: 'fill' as const, minzoom: 12 };

type OnBridge = 0 | 1;
const ofKind = (b: OnBridge, kind: E, ...more: unknown[]): E => ['all', ['==', ['get', 'b'], b], kind, ...more] as unknown as E;
const TRACK = has('rail', 'tram');
const named = (id: string, b: OnBridge) => `city-${id}${b ? '-bridge' : ''}`;

/** Which surface of a road: pavement, kerbstone, asphalt, or a footpath. */
type Surface = 'pavement' | 'stone' | 'asphalt' | 'path';
const area = (id: string, b: OnBridge, surface: Surface, from: number, paint: { 'fill-color': string | E; 'fill-opacity': E }): LayerSpecification => (
  { id: named(id, b), type: 'fill', source: SURFACES, minzoom: from, filter: ['all', ['==', ['get', 'b'], b], ['==', ['get', 's'], surface]] as unknown as E, layout: { 'fill-sort-key': ['get', 'w'] as unknown as E }, paint });
const streets = (b: OnBridge): LayerSpecification[] => [
  area('path', b, 'path', 13.5, { 'fill-color': '#c6bba8', 'fill-opacity': ramp(14.5, 15.5, 0.95) }),
  area('kerb', b, 'pavement', 13.5, { 'fill-color': '#a9a399', 'fill-opacity': ramp(13.5, 14.8, 0.97) }),
  area('kerbstone', b, 'stone', 17, { 'fill-color': '#dcd7cc', 'fill-opacity': ramp(17, 18, 0.95) }),
  area('asphalt', b, 'asphalt', 13.5, { 'fill-color': ['match', ['get', 'c'], BIG, '#4d4f54', '#625f5a'] as unknown as E, 'fill-opacity': ramp(13.5, 14.8, 1) }),
  { id: named('centre', b), ...line, minzoom: 15.5, filter: ofKind(b, has(...MARKED), ['==', ['get', 'o'], 0], ['>', ['get', 'w'], 7]), paint: { 'line-color': '#f1ede2', 'line-width': metres(0.2), 'line-dasharray': [16, 14], 'line-opacity': 0.85 } },
];
/** Gravel wide enough that neighbouring tracks (about 4 m apart) share one bed; on a bridge, a concrete deck around it. */
const trackBed = (b: OnBridge): LayerSpecification[] => [
  ...(b ? [{ id: 'city-rail-deck', ...line, filter: ofKind(b, has('rail')), layout: { 'line-join': 'round' }, paint: { 'line-color': '#bdb8ad', 'line-width': metres(6.2), 'line-opacity': ramp(13.5, 14.8, 1) } } satisfies LayerSpecification] : []),
  { id: named('rail-bed', b), ...line, filter: ofKind(b, has('rail')), layout: { 'line-join': 'round', 'line-cap': b ? 'butt' : 'round' }, paint: { 'line-color': '#6f675d', 'line-width': metres(4.8), 'line-opacity': ramp(13.5, 14.8, 0.97) } },
  { id: named('sleepers', b), ...line, minzoom: 17.5, filter: ofKind(b, has('rail')), layout: { 'line-join': 'round' }, paint: { 'line-color': '#a39c90', 'line-width': metres(2.5), 'line-dasharray': [0.1, 0.14], 'line-opacity': ramp(17.5, 18.5, 0.9) } },
];
const rails = (b: OnBridge): LayerSpecification[] => [
  { id: named('rail-shade', b), ...line, minzoom: 17.5, filter: ofKind(b, TRACK), layout: { 'line-join': 'round' }, paint: { 'line-color': '#3b3632', 'line-gap-width': metres(1.3), 'line-width': metres(0.26), 'line-opacity': ramp(17.5, 18.5, 0.75) } },
  { id: named('rails', b), ...line, minzoom: 15, filter: ofKind(b, TRACK), layout: { 'line-join': 'round' }, paint: { 'line-color': '#c3c7cb', 'line-gap-width': metres(1.435), 'line-width': metres(0.1), 'line-opacity': ramp(15, 16.5, 0.95) } },
];

const LAYERS: LayerSpecification[] = [
  // From the pavement the aerial photo is a blur, so close up plain ground takes over: paving, grass, water.
  { id: 'city-paving', type: 'fill', source: GROUND, minzoom: 17, paint: { 'fill-color': '#b3aa9b', 'fill-opacity': ramp(17.2, 19.2, 0.72) } },
  { id: 'city-green', ...cover, 'source-layer': 'landcover', filter: ['in', ['get', 'class'], ['literal', ['grass', 'wood', 'farmland']]] as unknown as E, paint: { 'fill-color': '#6d7f4b', 'fill-opacity': ramp(17.2, 19.2, 0.85) } },
  { id: 'city-water', ...cover, 'source-layer': 'water', paint: { 'fill-color': '#2f6077', 'fill-opacity': ramp(17.2, 19.2, 0.95) } },
  // Over- and underpasses: track beds, streets, the rails (also across level crossings), then everything that is on a bridge.
  ...trackBed(0), ...streets(0), ...rails(0), ...streets(1), ...trackBed(1), ...rails(1),
];
/** Under the buildings, so a name disappears behind a house as it would in reality. */
const NAME_LAYER: LayerSpecification = {
  id: NAMES, type: 'symbol', source: 'openmaptiles', 'source-layer': 'transportation_name', minzoom: 15,
  filter: ['!', ['in', ['get', 'class'], ['literal', ['ferry', 'rail', 'transit']]]] as unknown as E,
  layout: { 'symbol-placement': 'line', 'text-font': FONT, 'symbol-spacing': 260, 'text-size': ['interpolate', ['linear'], ['zoom'], 15, 10, 19, 15] },
  paint: { 'text-color': '#ffffff', 'text-halo-color': 'rgba(8,11,16,0.9)', 'text-halo-width': 1.6 },
};

const lonLat = (x: number, y: number): [number, number] => {
  const n = 2 ** TILE_ZOOM;
  return [(x / n) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI];
};
const square = (x: number, y: number, margin: number): Coordinates => [lonLat(x - margin, y - margin), lonLat(x + 1 + margin, y - margin), lonLat(x + 1 + margin, y + 1 + margin), lonLat(x - margin, y + 1 + margin)];

const WALKED = new Set(['path', 'pedestrian']);
const WIDE_PAVEMENT = new Set(BIG);
/** Pavement on each side of the asphalt, in metres: main streets, and others. */
const PAVEMENT = [2.8, 1.5];
const STONE = 0.18;

/** Everything drawn for the roads of one tile: surfaces, and the lines for markings and rails. */
export function roadFeatures(t: Pick<CityTile, 'x' | 'y' | 'side' | 'lines'>): { surfaces: GeoJSON.Feature[]; lines: GeoJSON.Feature[] } {
  // a tile is small enough to be flat in both directions: four corners give the scale
  const [[west, north], [east, south]] = [lonLat(t.x, t.y), lonLat(t.x + 1, t.y + 1)];
  const at = (p: P2): [number, number] => [west + (east - west) * (p[0] / t.side + 0.5), north + (south - north) * (0.5 - p[1] / t.side)];
  const surfaces: GeoJSON.Feature[] = [], lines: GeoJSON.Feature[] = [];
  for (const l of t.lines) {
    const properties = { c: l.cls, w: l.width, o: l.oneway ? 1 : 0, b: l.bridge ? 1 : 0 };
    if (isTrack(l.cls) || MARKED.has(l.cls)) lines.push({ type: 'Feature', properties, geometry: { type: 'LineString', coordinates: l.pts.map(at) } });
    if (isTrack(l.cls)) continue;
    const add = (s: Surface, half: number) => surfaces.push({ type: 'Feature', properties: { ...properties, s }, geometry: { type: 'MultiPolygon', coordinates: bands(l.pts, half).map((r) => { const q = r.map(at); return [[...q, q[0]]]; }) } });
    if (WALKED.has(l.cls)) { add('path', l.width / 2); continue; }
    add('pavement', l.width / 2 + PAVEMENT[WIDE_PAVEMENT.has(l.cls) ? 0 : 1]);
    add('stone', l.width / 2 + STONE);
    add('asphalt', l.width / 2);
  }
  return { surfaces, lines };
}

export class Streets {
  private readonly tiles = new Map<string, { roads: ReturnType<typeof roadFeatures>; ground: GeoJSON.Feature; url: string | null }>();
  private timer = 0;
  constructor(private readonly map: MlMap, before: string | undefined) {
    const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
    map.addSource(GROUND, { type: 'geojson', data: empty });
    map.addSource(SURFACES, { type: 'geojson', data: empty, maxzoom: 16, tolerance: 0.05, buffer: 32 });
    map.addSource(ROADS, { type: 'geojson', data: empty, maxzoom: 16, tolerance: 0.1, buffer: 64 });
    for (const l of LAYERS) map.addLayer(l, before);
    map.addLayer(NAME_LAYER, before);
    this.relabel();
  }

  relabel(): void { this.map.setLayoutProperty(NAMES, 'text-field', mapNameExpression() as E); }

  add(key: string, t: CityTile): void {
    const url = t.shadow ? URL.createObjectURL(t.shadow) : null, ring = square(t.x, t.y, 0);
    this.tiles.set(key, { url, roads: roadFeatures(t), ground: { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[...ring, ring[0]]] } } });
    if (url) {
      const id = `city-shadow-${key}`;
      this.map.addSource(id, { type: 'image', url, coordinates: square(t.x, t.y, SHADOW_MARGIN / tileMetres(t.y)) });
      this.map.addLayer({ id, type: 'raster', source: id, minzoom: 13.5, paint: { 'raster-fade-duration': 0, 'raster-opacity': ramp(13.8, 14.8, 1) } }, NAMES);
    }
    this.refresh();
  }

  drop(key: string): void {
    const t = this.tiles.get(key), id = `city-shadow-${key}`;
    if (!t) return;
    this.tiles.delete(key);
    if (this.map.getLayer(id)) this.map.removeLayer(id);
    if (this.map.getSource<ImageSource>(id)) this.map.removeSource(id);
    if (t.url) URL.revokeObjectURL(t.url);
    this.refresh();
  }

  /** Several tiles often arrive together: the road data is rebuilt once for all of them. */
  private refresh(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => {
      const all = [...this.tiles.values()];
      this.map.getSource<GeoJSONSource>(ROADS)?.setData({ type: 'FeatureCollection', features: all.flatMap((t) => t.roads.lines) });
      this.map.getSource<GeoJSONSource>(SURFACES)?.setData({ type: 'FeatureCollection', features: all.flatMap((t) => t.roads.surfaces) });
      this.map.getSource<GeoJSONSource>(GROUND)?.setData({ type: 'FeatureCollection', features: all.map((t) => t.ground) });
    }, 60);
  }

  remove(): void {
    window.clearTimeout(this.timer);
    for (const key of [...this.tiles.keys()]) this.drop(key);
    window.clearTimeout(this.timer);
    for (const id of [NAMES, ...LAYERS.map((l) => l.id)]) if (this.map.getLayer(id)) this.map.removeLayer(id);
    for (const id of [ROADS, SURFACES, GROUND]) if (this.map.getSource(id)) this.map.removeSource(id);
  }
}
