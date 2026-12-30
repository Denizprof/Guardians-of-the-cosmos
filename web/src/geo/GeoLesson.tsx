import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { GeoJSONSource, LayerSpecification, Map as MlMap, MapMouseEvent } from 'maplibre-gl';
import { IconClose } from '../components/icons';
import { getLang, onLangChange } from '../i18n';
import { FONT } from '../map/style';
import { QUIZ, SPECIAL_LINES, distanceKm, fetchClimate, graticule, nightPolygon, parallel, points, sunPosition, zoneTime, type Climate, type Question } from './lesson';

export type GeoTool = 'sun' | 'climate' | 'quiz' | 'plates' | 'coords';
const TITLES: Record<GeoTool, string> = { sun: 'Day and night', climate: 'Climate chart', quiz: 'Find it on the map', plates: 'Plate boundaries', coords: 'Coordinates and time' };
type Pt = [number, number];
const fc = (features: GeoJSON.Feature[]): GeoJSON.FeatureCollection => ({ type: 'FeatureCollection', features });
const dot = (p: Pt, color: string): GeoJSON.Feature => ({ type: 'Feature', properties: { color }, geometry: { type: 'Point', coordinates: p } });
type Layer = Omit<LayerSpecification, 'id' | 'source'> & { id?: string };
const dots = { type: 'circle', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 6, 'circle-color': ['get', 'color'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 2 } } as Layer;

/** Keeps one GeoJSON source and its layers on the map while the component is there. */
function useMapData(map: MlMap | null, id: string, data: GeoJSON.FeatureCollection | string, layers: Layer[]) {
  useEffect(() => {
    if (!map) return;
    const draw = () => {
      if (!map.getLayer('satellite')) return;
      const src = map.getSource(id) as GeoJSONSource | undefined;
      if (src) { src.setData(data as GeoJSON.FeatureCollection); return; }
      map.addSource(id, { type: 'geojson', data: data as GeoJSON.FeatureCollection });
      layers.forEach((l, i) => map.addLayer({ ...l, id: `${id}-${i}`, source: id } as LayerSpecification));
    };
    draw();
    map.on('style.load', draw);
    return () => { map.off('style.load', draw); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, data]);
  useEffect(() => () => {
    if (!map?.getSource(id)) return;
    layers.forEach((_, i) => map.removeLayer(`${id}-${i}`));
    map.removeSource(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map]);
}

function useClick(map: MlMap | null, on: (p: Pt) => void) {
  const latest = useRef(on);
  latest.current = on;
  useEffect(() => {
    if (!map) return;
    const click = (e: MapMouseEvent) => latest.current([e.lngLat.wrap().lng, e.lngLat.lat]);
    map.on('click', click);
    map.getCanvas().style.cursor = 'crosshair';
    return () => { map.off('click', click); map.getCanvas().style.cursor = ''; };
  }, [map]);
}

/** Takes every written name off the map while the component is there: the quiz must not show its answers. */
function useNoNames(map: MlMap | null) {
  useEffect(() => {
    if (!map) return;
    const hidden = new Set<string>();
    const hide = () => {
      for (const l of map.getStyle()?.layers ?? []) {
        if (l.type !== 'symbol' || map.getLayoutProperty(l.id, 'visibility') === 'none') continue;
        map.setLayoutProperty(l.id, 'visibility', 'none');
        hidden.add(l.id);
      }
    };
    hide();
    map.on('styledata', hide); // layers that arrive later
    return () => {
      map.off('styledata', hide);
      for (const id of hidden) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
    };
  }, [map]);
}

const coord = (p: Pt) => `${Math.abs(p[1]).toFixed(2)}° ${p[1] >= 0 ? 'N' : 'S'}, ${Math.abs(p[0]).toFixed(2)}° ${p[0] >= 0 ? 'E' : 'W'}`;

function Sun({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const now = new Date();
  const [day, setDay] = useState(Math.floor((now.getTime() - Date.UTC(now.getUTCFullYear(), 0, 1)) / 864e5));
  const [hour, setHour] = useState(now.getUTCHours());
  const when = new Date(Date.UTC(now.getUTCFullYear(), 0, 1 + day, hour));
  const sun = sunPosition(when);
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => {
    setData(fc([
      { type: 'Feature', properties: { night: true }, geometry: nightPolygon(sunPosition(when)) },
      ...SPECIAL_LINES.map((l) => parallel(l.lat, l[lang])),
      dot([sun.lon, sun.lat], '#ffd23f'),
    ]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, hour, lang]);
  useMapData(map, 'geo-sun', data, [
    { type: 'fill', filter: ['has', 'night'], paint: { 'fill-color': '#020616', 'fill-opacity': 0.55 } } as Layer,
    { type: 'line', filter: ['has', 'name'], paint: { 'line-color': '#ffd23f', 'line-width': 1.2, 'line-dasharray': [3, 2] } } as Layer,
    { type: 'symbol', filter: ['has', 'name'], layout: { 'symbol-placement': 'line', 'text-field': ['get', 'name'], 'text-font': FONT, 'text-size': 12 }, paint: { 'text-color': '#ffd23f', 'text-halo-color': '#0d1015', 'text-halo-width': 1.5 } } as Layer,
    dots,
  ]);
  const set = (month: number) => { setDay(Math.floor((Date.UTC(now.getUTCFullYear(), month, 21) - Date.UTC(now.getUTCFullYear(), 0, 1)) / 864e5)); };
  return (
    <>
      <label><span>Date</span> <b>{when.toLocaleDateString(lang, { day: 'numeric', month: 'long', timeZone: 'UTC' })}</b>
        <input type="range" min={0} max={364} value={day} onChange={(e) => setDay(+e.target.value)} aria-label="Date" /></label>
      <label><span>Time (UTC)</span> <b>{`${String(hour).padStart(2, '0')}:00`}</b>
        <input type="range" min={0} max={23} value={hour} onChange={(e) => setHour(+e.target.value)} aria-label="Time (UTC)" /></label>
      <div className="geo-row">
        <button type="button" className="history-btn" onClick={() => set(2)}>21 March</button>
        <button type="button" className="history-btn" onClick={() => set(5)}>21 June</button>
        <button type="button" className="history-btn" onClick={() => set(8)}>23 September</button>
        <button type="button" className="history-btn" onClick={() => set(11)}>21 December</button>
      </div>
      <p>The yellow dot has the sun straight overhead. The dark side has night.</p>
    </>
  );
}

function Chart({ c, color }: { c: Climate; color: string }) {
  const lang = getLang();
  const top = Math.max(100, ...c.rain);
  const y = (t: number) => 80 - ((t + 30) / 70) * 75; // −30 to 40 °C on every chart, so two places compare
  return (
    <svg viewBox="0 0 240 96" role="img" aria-label="Monthly temperature line and rain bars">
      <line x1="0" x2="240" y1={y(0)} y2={y(0)} stroke="#ffffff33" />
      {c.rain.map((r, i) => <rect key={i} x={i * 20 + 4} width="12" y={80 - (r / top) * 60} height={(r / top) * 60} fill="#3b82f6" opacity="0.75"><title>{`${r} mm`}</title></rect>)}
      <polyline fill="none" stroke={color} strokeWidth="2" points={c.temp.map((t, i) => `${i * 20 + 10},${y(t)}`).join(' ')} />
      {c.temp.map((_, i) => <text key={i} x={i * 20 + 10} y="93" textAnchor="middle" fontSize="8" fill="#9aa3ad">{new Date(Date.UTC(2001, i, 15)).toLocaleDateString(lang, { month: 'narrow' })}</text>)}
    </svg>
  );
}

const PLACE_COLORS = ['#ffd23f', '#ff6b8a'];
function ClimateTool({ map }: { map: MlMap | null }) {
  const [places, setPlaces] = useState<{ at: Pt; c: Climate | null; failed?: boolean }[]>([]);
  useClick(map, (at) => {
    setPlaces((s) => [...s.slice(-1), { at, c: null }]);
    const done = (patch: { c?: Climate; failed?: boolean }) => setPlaces((s) => s.map((p) => (p.at === at ? { ...p, ...patch } : p)));
    fetchClimate(at[1], at[0]).then((c) => done({ c })).catch(() => done({ failed: true }));
  });
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => setData(fc(places.map((p, i) => dot(p.at, PLACE_COLORS[i])))), [places]);
  useMapData(map, 'geo-climate', data, [dots]);
  return (
    <>
      <p>Click a place. Click a second one to compare.</p>
      {places.map((p, i) => (
        <div key={`${p.at}`} className="geo-place">
          <b style={{ color: PLACE_COLORS[i] }}>{coord(p.at)}</b>
          {p.c ? (
            <>
              <Chart c={p.c} color={PLACE_COLORS[i]} />
              <p><span>Year average</span>{` ${(p.c.temp.reduce((a, b) => a + b, 0) / 12).toFixed(1)} °C · ${p.c.rain.reduce((a, b) => a + b, 0)} mm`}</p>
            </>
          ) : <p role="status">{p.failed ? 'The climate data could not be loaded.' : 'Asking NASA…'}</p>}
        </div>
      ))}
      {places.length > 0 && <p>Line: temperature. Blue bars: rain and snow. Averages of 2001 to 2025, NASA POWER.</p>}
    </>
  );
}

const ROUND = 8;
const shuffled = () => [...QUIZ].sort(() => Math.random() - 0.5).slice(0, ROUND);
function Quiz({ map }: { map: MlMap | null }) {
  const lang = getLang();
  const [set, setSet] = useState<Question[]>(shuffled);
  const [n, setN] = useState(0);
  const [score, setScore] = useState(0);
  const [guess, setGuess] = useState<{ at: Pt; km: number } | null>(null);
  const q = set[n];
  useNoNames(map);
  useClick(map, (at) => {
    if (guess || !q) return;
    const km = distanceKm(at[1], at[0], q.lat, q.lon);
    setGuess({ at, km });
    setScore((s) => s + points(km));
  });
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  useEffect(() => setData(fc(guess && q ? [
    { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: [guess.at, [q.lon, q.lat]] } },
    dot(guess.at, '#ff6b8a'), dot([q.lon, q.lat], '#35d07f'),
  ] : [])), [guess, q]);
  useMapData(map, 'geo-quiz', data, [{ type: 'line', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#fff', 'line-width': 2, 'line-dasharray': [2, 1] } } as Layer, dots]);
  if (!q) return (
    <>
      <p><span>Your score</span> <b className="geo-big">{`${score} / ${ROUND * 100}`}</b></p>
      <button type="button" className="history-btn" onClick={() => { setSet(shuffled()); setN(0); setScore(0); setGuess(null); }}>Play again</button>
    </>
  );
  return (
    <>
      <p><span>Question</span>{` ${n + 1} / ${ROUND} · `}<span>Score</span>{` ${score}`}</p>
      <p className="geo-big">{q[lang]}</p>
      {!guess ? <p>Click where you think it is.</p> : (
        <>
          <p role="status"><b>{`${Math.round(guess.km)} km · +${points(guess.km)}`}</b> <span>Green is the right place.</span></p>
          <button type="button" className="history-btn" onClick={() => { setGuess(null); setN(n + 1); }}>Next</button>
        </>
      )}
    </>
  );
}

function Plates({ map }: { map: MlMap | null }) {
  useMapData(map, 'geo-plates', `${import.meta.env.BASE_URL}data/plates.json` as unknown as GeoJSON.FeatureCollection, [
    { type: 'line', paint: { 'line-color': '#ff7a1a', 'line-width': ['interpolate', ['linear'], ['zoom'], 1, 1.6, 6, 3] } } as Layer,
  ]);
  return (
    <>
      <p>The orange lines are where the plates of the Earth's crust meet. Most earthquakes and volcanoes are near them: switch them on in Filters and compare.</p>
      <p>Data: Peter Bird (2003), digitised by Hugo Ahlenius (ODC-By).</p>
    </>
  );
}

function Coords({ map }: { map: MlMap | null }) {
  const [at, setAt] = useState<Pt | null>(null);
  useClick(map, setAt);
  const [grid] = useState(graticule);
  const [data, setData] = useState<GeoJSON.FeatureCollection>(grid);
  useEffect(() => setData(fc([...grid.features, ...(at ? [dot(at, '#ffd23f')] : [])])), [at, grid]);
  useMapData(map, 'geo-grid', data, [{ type: 'line', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#ffffff', 'line-opacity': 0.35, 'line-width': 1 } } as Layer, dots]);
  const z = at && zoneTime(at[0], new Date());
  return (
    <>
      <p>Click a place. Lines: every 30° of latitude and 15° of longitude (one hour).</p>
      {at && z && (
        <div role="status">
          <p className="geo-big">{coord(at)}</p>
          <p><span>Time there by longitude</span> <b>{`${z.time} (UTC${z.offset >= 0 ? '+' : ''}${z.offset})`}</b></p>
          <p>Countries often choose a different clock time.</p>
        </div>
      )}
    </>
  );
}

const BODY: Record<GeoTool, (p: { map: MlMap | null }) => ReactNode> = { sun: Sun, climate: ClimateTool, quiz: Quiz, plates: Plates, coords: Coords };

export default function GeoLesson({ tool, map, onClose }: { tool: GeoTool; map: MlMap | null; onClose: () => void }) {
  const [, setLang] = useState(getLang);
  useEffect(() => onLangChange(setLang), []);
  const Body = BODY[tool];
  return (
    <section className="weather-card geo-card" aria-label={TITLES[tool]}>
      <div className="weather-card-head">
        <b>{TITLES[tool]}</b>
        <button type="button" className="history-x" onClick={onClose} aria-label="Close" title="Close"><IconClose size={12} /></button>
      </div>
      <Body key={tool} map={map} />
    </section>
  );
}
