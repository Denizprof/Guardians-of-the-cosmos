import { useEffect, useState, type ReactNode } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { IconClose } from '../components/icons';
import { getLang, onLangChange } from '../i18n';
import { FONT } from '../map/style';
import { dot, dots, fc, useClick, useMapData, type Layer, type Pt } from './mapHooks';
import { RegionsTool, TasksTool } from './CourseTools';
import { TURKEY_QUIZ, capitalQuestion, lessonLink, record, type Capital, type LessonTool } from './course';
import { ClimateMapTool, CountriesTool, LandformsTool, PopulationTool, TrueSizeTool } from './WorldTools';
import { QUIZ, SPECIAL_LINES, distanceKm, fetchClimate, graticule, nightPolygon, parallel, points, sunPosition, zoneTime, type Climate, type Question } from './lesson';

export type GeoTool = 'sun' | 'climate' | 'quiz' | 'plates' | 'coords' | 'countries' | 'landforms' | 'climatemap' | 'population' | 'size' | 'regions' | 'tasks';
const TITLES: Record<GeoTool, string> = { sun: 'Day and night', climate: 'Climate chart', quiz: 'Find it on the map', plates: 'Plate boundaries', coords: 'Coordinates and time', countries: 'Countries', landforms: 'Mountains and rivers', climatemap: 'Climate zones', population: 'Population map', size: 'True size', regions: 'Regions of Türkiye', tasks: 'Lesson tasks' };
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
  useEffect(() => { record({ kind: 'sun', value: when.toISOString().slice(5, 10) }); }, [day]); // eslint-disable-line react-hooks/exhaustive-deps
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
    fetchClimate(at[1], at[0]).then((c) => { done({ c }); record({ kind: 'climatechart', value: `${at}` }); }).catch(() => done({ failed: true }));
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
const shuffled = (all: Question[]) => [...all].sort(() => Math.random() - 0.5).slice(0, ROUND);
function PlaceQuiz({ map, all, mode }: { map: MlMap | null; all: Question[]; mode: string }) {
  const lang = getLang();
  const [set, setSet] = useState<Question[]>(() => shuffled(all));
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
  useEffect(() => { if (!q) record({ kind: 'score', value: mode, score }); }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!q) return (
    <>
      <p><span>Your score</span> <b className="geo-big">{`${score} / ${ROUND * 100}`}</b></p>
      <button type="button" className="history-btn" onClick={() => { setSet(shuffled(all)); setN(0); setScore(0); setGuess(null); }}>Play again</button>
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

function CapitalQuiz() {
  const lang = getLang();
  const [all, setAll] = useState<Capital[]>([]);
  const [question, setQuestion] = useState<ReturnType<typeof capitalQuestion> | null>(null);
  const [n, setN] = useState(0);
  const [score, setScore] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}data/countries.json`).then((r) => r.json()).then((d) => {
      const list = d.features.map((f: GeoJSON.Feature) => f.properties) as Capital[];
      setAll(list);
      setQuestion(capitalQuestion(list, getLang()));
    }).catch(() => {});
  }, []);
  useEffect(() => { if (n === ROUND) record({ kind: 'score', value: 'capitals', score }); }, [n, score]);
  if (n === ROUND) return (
    <>
      <p><span>Your score</span> <b className="geo-big">{`${score} / ${ROUND * 100}`}</b></p>
      <button type="button" className="history-btn" onClick={() => { setN(0); setScore(0); setChosen(null); setQuestion(capitalQuestion(all, lang)); }}>Play again</button>
    </>
  );
  if (!question) return <p>Loading…</p>;
  return (
    <>
      <p><span>Question</span>{` ${n + 1} / ${ROUND} · `}<span>Score</span>{` ${score}`}</p>
      <p><span>Which country has this capital?</span></p>
      <p className="geo-big">{question.capital}</p>
      <div className="geo-options">
        {question.options.map((o) => (
          <button key={o} type="button" className={`history-btn${chosen && o === question.answer ? ' right' : chosen === o ? ' wrong' : ''}`} disabled={!!chosen} onClick={() => { setChosen(o); if (o === question.answer) setScore(score + 100); }}>{o}</button>
        ))}
      </div>
      {chosen && <button type="button" className="history-btn" onClick={() => { setN(n + 1); setChosen(null); setQuestion(capitalQuestion(all, lang)); }}>Next</button>}
    </>
  );
}

function Quiz({ map }: { map: MlMap | null }) {
  const [mode, setMode] = useState<'places' | 'turkey' | 'capitals'>('places');
  return (
    <>
      <div className="geo-row">
        {([['places', 'Places of the world'], ['turkey', 'Türkiye'], ['capitals', 'Capitals']] as const).map(([id, name]) => (
          <button key={id} type="button" className="history-btn" aria-pressed={mode === id} onClick={() => setMode(id)}>{name}</button>
        ))}
      </div>
      {mode === 'capitals' ? <CapitalQuiz /> : <PlaceQuiz key={mode} map={map} mode={mode} all={mode === 'turkey' ? TURKEY_QUIZ : QUIZ} />}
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

const BODY: Record<Exclude<GeoTool, 'tasks'>, (p: { map: MlMap | null }) => ReactNode> = { regions: RegionsTool, sun: Sun, climate: ClimateTool, quiz: Quiz, plates: Plates, coords: Coords, countries: CountriesTool, landforms: LandformsTool, climatemap: ClimateMapTool, population: PopulationTool, size: TrueSizeTool };

/** The globe as it is now, as a PNG file (for homework). */
function savePicture(map: MlMap | null) {
  if (!map) return;
  map.once('render', () => {
    const a = document.createElement('a');
    a.href = map.getCanvas().toDataURL('image/png');
    a.download = 'global-sar-map.png';
    a.click();
  });
  map.triggerRepaint();
}

export default function GeoLesson({ tool, map, onClose, onOpen }: { tool: GeoTool; map: MlMap | null; onClose: () => void; onOpen: (t: LessonTool) => void }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => setCopied(false), [tool]);
  const [, setLang] = useState(getLang);
  useEffect(() => onLangChange(setLang), []);
  const Body = tool === 'tasks' ? null : BODY[tool];
  return (
    <section className="weather-card geo-card" aria-label={TITLES[tool]}>
      <div className="weather-card-head">
        <b>{TITLES[tool]}</b>
        <button type="button" className="history-x" onClick={onClose} aria-label="Close" title="Close"><IconClose size={12} /></button>
      </div>
      {Body ? <Body key={tool} map={map} /> : <TasksTool map={map} open={onOpen} />}
      <div className="geo-row">
        {tool !== 'tasks' && (
          <button type="button" className="history-btn" title="A link that opens this tool: send it to your class" onClick={() => { navigator.clipboard?.writeText(lessonLink(location.href, tool)).then(() => setCopied(true)).catch(() => {}); }}>
            {copied ? 'Link copied' : 'Copy lesson link'}
          </button>
        )}
        <button type="button" className="history-btn" onClick={() => savePicture(map)}>Save the map as a picture</button>
      </div>
    </section>
  );
}
