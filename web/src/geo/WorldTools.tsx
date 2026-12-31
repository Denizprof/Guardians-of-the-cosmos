import { useEffect, useRef, useState } from 'react';
import type { LayerSpecification, Map as MlMap, MapMouseEvent, MapTouchEvent, SourceSpecification } from 'maplibre-gl';
import { getLang } from '../i18n';
import { FONT } from '../map/style';
import { fc, useClick, useMapData, type Layer, type Pt } from './mapHooks';
import { KOPPEN_COLORS, centroid, climateCode, climateName, languageName, moveShape } from './world';

interface Country { en: string; tr: string; c: string; cap: [string, string] | null; pop: number; year: number; area: number | null; lang: [string, string][]; n: string[] }
type Shape = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon, Country>;
const file = (name: string) => `${import.meta.env.BASE_URL}data/${name}`;

function useCountries() {
  const [all, setAll] = useState<Shape[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    fetch(file('countries.json')).then((r) => r.json()).then((d) => setAll(d.features)).catch(() => setFailed(true));
  }, []);
  return { all, failed };
}
const under = (map: MlMap, e: MapMouseEvent | MapTouchEvent, layer: string): string | undefined =>
  map.getLayer(layer) ? (map.queryRenderedFeatures(e.point, { layers: [layer] })[0]?.properties?.c as string | undefined) : undefined;

const area = (fill: string, opacity: number, filter?: unknown) => ({ type: 'fill', ...(filter ? { filter } : {}), paint: { 'fill-color': fill, 'fill-opacity': opacity } }) as Layer;
const edge = (color: string, width: number) => ({ type: 'line', paint: { 'line-color': color, 'line-width': width } }) as Layer;

export function CountriesTool({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const { all, failed } = useCountries();
  const [code, setCode] = useState<string | null>(null);
  const picked = all?.find((f) => f.properties.c === code)?.properties;
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => {
    setData(fc((all ?? []).map((f) => ({ ...f, properties: { c: f.properties.c, role: f.properties.c === code ? 'picked' : picked?.n.includes(f.properties.c) ? 'near' : 'other' } }))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [all, code]);
  useMapData(map, 'geo-countries', data, [
    area('#000000', 0.01),
    area('#ffd23f', 0.45, ['==', ['get', 'role'], 'picked']),
    area('#4ea1ff', 0.35, ['==', ['get', 'role'], 'near']),
    edge('#ffffff88', 0.8),
  ]);
  useClick(map, (_, e) => { const c = under(map!, e, 'geo-countries-0'); if (c) setCode(c); });
  const row = (label: string, value: string) => (<p><span>{label}</span>: <b>{value}</b></p>);
  return (
    <>
      <p>{failed ? 'The country data could not be loaded.' : all ? 'Click a country. Its neighbours turn blue.' : 'Loading…'}</p>
      {picked && (
        <div role="status">
          <p className="geo-big">{picked[lang]}</p>
          {picked.cap && row('Capital', picked.cap[lang === 'tr' ? 1 : 0])}
          {(picked.c === 'ISR' || picked.c === 'PSE') && <p>The status of Jerusalem is disputed internationally.</p>}
          {row('Population', `${picked.pop.toLocaleString(lang)}${picked.year ? ` (${picked.year})` : ''}`)}
          {picked.area && row('Surface area', `${picked.area.toLocaleString(lang)} km²`)}
          {picked.lang.length > 0 && row('Official languages', picked.lang.map((l) => languageName(l, lang)).join(', '))}
          {row('Neighbours', picked.n.map((n) => all!.find((f) => f.properties.c === n)?.properties[lang]).filter(Boolean).join(', ') || '—')}
        </div>
      )}
      <p>Data: Natural Earth and mledoze/countries (ODbL). Borders are approximate.</p>
    </>
  );
}

export function LandformsTool({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => { fetch(file('landforms.json')).then((r) => r.json()).then(setData).catch(() => {}); }, []);
  const name = ['get', lang];
  const kind = (k: string) => ['==', ['get', 'k'], k];
  useMapData(map, `geo-land-${lang}`, data, [
    area('#3fa9ff', 0.7, kind('lake')),
    { type: 'line', filter: kind('river'), paint: { 'line-color': '#4cc3ff', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1, 6, 2.5] } } as unknown as Layer,
    { type: 'symbol', filter: ['!', kind('peak')], layout: { 'symbol-placement': 'point', 'text-field': name, 'text-font': FONT, 'text-size': 11 }, paint: { 'text-color': '#bfe6ff', 'text-halo-color': '#0d1015', 'text-halo-width': 1.4 } } as unknown as Layer,
    { type: 'circle', filter: kind('peak'), paint: { 'circle-radius': 4, 'circle-color': '#ff9f5a', 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } } as unknown as Layer,
    { type: 'symbol', filter: kind('peak'), layout: { 'text-field': name, 'text-font': FONT, 'text-size': 11, 'text-anchor': 'top', 'text-offset': [0, 0.5] }, paint: { 'text-color': '#ffd0ae', 'text-halo-color': '#0d1015', 'text-halo-width': 1.4 } } as unknown as Layer,
  ]);
  return (
    <>
      <p>Blue: rivers and lakes. Orange dots: mountains with their height. Zoom in on Türkiye for more.</p>
      <p>Data: Natural Earth.</p>
    </>
  );
}

/** A picture laid on the globe under the written names, while the component is there. */
function useRaster(map: MlMap | null, id: string, add: (map: MlMap) => void) {
  useEffect(() => {
    if (!map) return;
    const draw = () => {
      if (!map.getLayer('satellite') || map.getLayer(id)) return;
      add(map);
    };
    draw();
    map.on('style.load', draw);
    return () => {
      map.off('style.load', draw);
      if (map.getLayer(id)) map.removeLayer(id);
      if (map.getSource(id)) map.removeSource(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
}
const firstName = (map: MlMap) => map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
const raster = (id: string, opacity: number) => ({ id, type: 'raster', source: id, paint: { 'raster-opacity': opacity, 'raster-resampling': 'nearest' } }) as LayerSpecification;

export function ClimateMapTool({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const [code, setCode] = useState<string | null>(null);
  const pixels = useRef<CanvasRenderingContext2D | null>(null);
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      pixels.current = canvas.getContext('2d', { willReadFrequently: true });
      pixels.current?.drawImage(img, 0, 0);
    };
    img.src = file('koppen.png');
  }, []);
  useRaster(map, 'geo-koppen', (m) => {
    m.addSource('geo-koppen', { type: 'image', url: file('koppen.png'), coordinates: [[-180, 85], [180, 85], [180, -85], [-180, -85]] } as unknown as SourceSpecification);
    m.addLayer(raster('geo-koppen', 0.7), firstName(m));
  });
  useClick(map, ([lon, lat]) => {
    const c = pixels.current;
    if (!c || Math.abs(lat) >= 85) return;
    const top = Math.log(Math.tan(Math.PI / 4 + (85 * Math.PI) / 360));
    const y = ((1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / top) / 2) * c.canvas.height;
    const [r, g, b, a] = c.getImageData(Math.floor(((lon + 180) / 360) * c.canvas.width), Math.floor(y), 1, 1).data;
    setCode(a ? climateCode(r, g, b) : null);
  });
  const legend: [string, string][] = [['Af', 'Tropical'], ['BWh', 'Desert'], ['BSk', 'Steppe'], ['Csa', 'Mediterranean'], ['Cfb', 'Oceanic'], ['Dfb', 'Continental'], ['ET', 'Tundra'], ['EF', 'Ice']];
  return (
    <>
      <p>Click the land to read its climate.</p>
      {code && <p role="status" className="geo-big"><i className="geo-swatch" style={{ background: KOPPEN_COLORS[code] }} />{`${climateName(code, lang)} (${code})`}</p>}
      <div className="geo-legend">
        {legend.map(([c, n]) => <span key={c}><i className="geo-swatch" style={{ background: KOPPEN_COLORS[c] }} /><span>{n}</span></span>)}
      </div>
      <p>Köppen-Geiger classes, 1951 to 2000: Kottek et al. (2006).</p>
    </>
  );
}

export function PopulationTool({ map }: { map: MlMap | null }) {
  useRaster(map, 'geo-population', (m) => {
    m.addSource('geo-population', { type: 'raster', tiles: ['https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GPW_Population_Density_2020/default/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png'], tileSize: 256, maxzoom: 7, attribution: 'GPWv4 population density (NASA SEDAC, CIESIN) via NASA GIBS' });
    m.addLayer(raster('geo-population', 0.85), firstName(m));
  });
  return (
    <>
      <p>People per square kilometre in 2020. The redder, the more crowded.</p>
      <div className="geo-scale" />
      <p className="weather-scale-words"><span>1</span><span>25</span><span>250</span><span>1000+</span></p>
      <p>Data: GPWv4, NASA SEDAC.</p>
    </>
  );
}

export function TrueSizeTool({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const { all, failed } = useCountries();
  const [moved, setMoved] = useState<{ shape: Shape; from: Pt; to: Pt } | null>(null);
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  const [copy, setCopy] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => setData(fc(all ?? [])), [all]);
  // on a globe a country keeps its look wherever it goes; a flat (Mercator) map stretches it towards the poles
  const [flat, setFlat] = useState(true);
  useEffect(() => {
    if (!map || !flat) return;
    map.setProjection({ type: 'mercator' });
    map.easeTo({ center: [20, 30], zoom: 1.4, pitch: 0, bearing: 0, duration: 0 });
    return () => { if (map.style) map.setProjection({ type: 'globe' }); };
  }, [map, flat]);
  useEffect(() => setCopy(fc(moved ? [{ type: 'Feature', properties: { c: moved.shape.properties.c }, geometry: moveShape(moved.shape.geometry, moved.from, moved.to) }] : [])), [moved]);
  useMapData(map, 'geo-size', data, [area('#000000', 0.01), edge('#ffffff66', 0.8)]);
  useMapData(map, 'geo-size-copy', copy, [area('#ff6b8a', 0.55), edge('#ffffff', 2)]);
  const latest = useRef({ all, moved });
  latest.current = { all, moved };
  useEffect(() => {
    if (!map) return;
    let grab: { shape: Shape; from: Pt; start: Pt; at: Pt } | null = null;
    const down = (e: MapMouseEvent | MapTouchEvent) => {
      const { all: list, moved: m } = latest.current;
      const onCopy = m && under(map, e, 'geo-size-copy-0');
      const shape = onCopy ? m.shape : list?.find((f) => f.properties.c === under(map, e, 'geo-size-0'));
      if (!shape) return; // the sea: the globe turns as usual
      e.preventDefault();
      const from = centroid(shape.geometry);
      grab = { shape, from, at: onCopy ? m.to : from, start: [e.lngLat.lng, e.lngLat.lat] };
      setMoved({ shape, from, to: grab.at });
    };
    const move = (e: MapMouseEvent | MapTouchEvent) => {
      if (!grab) return;
      const lat = Math.max(-80, Math.min(80, grab.at[1] + e.lngLat.lat - grab.start[1]));
      setMoved({ shape: grab.shape, from: grab.from, to: [grab.at[0] + e.lngLat.lng - grab.start[0], lat] });
    };
    const up = () => { grab = null; };
    const events = [['mousedown', down], ['touchstart', down], ['mousemove', move], ['touchmove', move], ['mouseup', up], ['touchend', up]] as const;
    for (const [name, f] of events) map.on(name, f);
    map.getCanvas().style.cursor = 'grab';
    return () => {
      for (const [name, f] of events) map.off(name, f);
      map.getCanvas().style.cursor = '';
    };
  }, [map]);
  return (
    <>
      <p>{failed ? 'The country data could not be loaded.' : all ? 'Drag a country somewhere else and compare. Its size on the ground stays the same.' : 'Loading…'}</p>
      <div className="geo-row">
        <button type="button" className="history-btn" aria-pressed={flat} onClick={() => setFlat(true)}>Flat map</button>
        <button type="button" className="history-btn" aria-pressed={!flat} onClick={() => setFlat(false)}>Globe</button>
      </div>
      <p>{flat ? 'On this flat map a country looks bigger the nearer it is to a pole, and smaller near the equator.' : 'On the globe a country looks the same everywhere.'}</p>
      {moved && (
        <div role="status">
          <p className="geo-big">{moved.shape.properties[lang]}</p>
          {moved.shape.properties.area && <p><span>Surface area</span>: <b>{`${moved.shape.properties.area.toLocaleString(lang)} km²`}</b></p>}
          <button type="button" className="history-btn" onClick={() => setMoved(null)}>Put it back</button>
        </div>
      )}
    </>
  );
}
