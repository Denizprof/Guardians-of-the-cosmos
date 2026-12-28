import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Map as MlMap, MapMouseEvent } from 'maplibre-gl';
import { stopSpin, crossLine, fetchHeights, fetchWeather, weatherWords, type Weather } from './placeData';
import MountainProfile from '../components/MountainProfile';
import TurkeyPanel from '../components/TurkeyPanel';
import { GestureIcon } from '../tutorial/parts';

type Tool = 'none' | 'measure' | 'route' | 'pen' | 'mark' | 'weather' | 'mountain';
type Pt = [number, number];

const R = 6371008.8;
export function haversine(a: Pt, b: Pt): number {
  const rad = Math.PI / 180;
  const dLat = (b[1] - a[1]) * rad;
  const dLon = (b[0] - a[0]) * rad;
  const s = Math.sin(dLat / 2) ** 2 + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
export function pathLength(pts: Pt[]): number {
  let t = 0;
  for (let i = 1; i < pts.length; i++) t += haversine(pts[i - 1], pts[i]);
  return t;
}
export function fmtDistance(m: number): string {
  return m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toFixed(m < 10000 ? 2 : 1)} km`;
}
/** Height of the camera above the ground at the map centre, from zoom, latitude and the view height. */
export function cameraHeight(zoom: number, lat: number, viewHeightPx: number): number {
  const mpp = (78271.517 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
  return mpp * viewHeightPx * 1.5;
}
export function fmtHeight(m: number): string {
  return m < 10000 ? `${Math.round(m)} m` : `${Math.round(m / 1000).toLocaleString('en')} km`;
}
export function fmtCoord(p: Pt): string {
  return `${Math.abs(p[1]).toFixed(5)}°${p[1] >= 0 ? 'N' : 'S'}, ${Math.abs(p[0]).toFixed(5)}°${p[0] >= 0 ? 'E' : 'W'}`;
}

/** In the space round the globe MapLibre still reports the nearest edge point; projecting it back shows it is not under the mouse. */
export function onGlobe(map: Pick<MlMap, 'project' | 'getTerrain'>, e: Pick<MapMouseEvent, 'point' | 'lngLat'>): boolean {
  if (map.getTerrain()) return true; // close up, the ground fills the view
  const back = map.project(e.lngLat);
  return Math.hypot(back.x - e.point.x, back.y - e.point.y) <= 3;
}

const SRC = 'tools-src';
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

/** A tool's line drawing (16 px, decorative: the button carries the name). */
const glyph = (d: string) => (
  <svg className="icon" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={d} /></svg>
);

export function MapTools({ map, offKey = 0, onActive, onUse, onProgress }: { map: MlMap | null; /** each change switches the tool in use off; drawings stay */ offKey?: number; /** the tool switched on ('' = none); `clicks`: it takes the clicks on the map */ onActive?: (tool: string, clicks: boolean) => void; /** the tool really did something: a distance measured, a place clicked, a mineral chosen */ onUse?: (tool: string) => void; /** points set so far, and whether an answer is still on its way (the tutorial waits for it) */ onProgress?: (points: number, loading: boolean, result: string, failed: boolean) => void }) {
  const [tool, setTool] = useState<Tool>('none');
  const [pts, setPts] = useState<Pt[]>([]);
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const [marks, setMarks] = useState<Pt[]>([]);
  const [here, setHere] = useState<Pt | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [height, setHeight] = useState('');
  const [msg, setMsg] = useState('');
  const drawing = useRef<Pt[] | null>(null);
  const wxAsk = useRef<AbortController | null>(null);
  const [wx, setWx] = useState<{ at: Pt; w: Weather } | null>(null);
  const [profile, setProfile] = useState<number[] | null>(null);
  const [turkey, setTurkey] = useState(false);
  const PROFILE_HALF_KM = 15;

  useEffect(() => { onActive?.(tool !== 'none' ? tool : turkey ? 'turkey' : '', tool !== 'none'); }, [tool, turkey, onActive]);
  useEffect(() => { if (offKey) setTool('none'); }, [offKey]);
  const measured = tool === 'measure' && pts.length === 2;
  useEffect(() => { if (measured) onUse?.('measure'); }, [measured, onUse]);
  const loading = msg.endsWith('…');
  const failed = msg.includes('could not be loaded');
  const result = measured ? fmtDistance(pathLength(pts)) : tool === 'weather' && wx ? `${Math.round(wx.w.temp)} °C` : '';
  useEffect(() => { onProgress?.(pts.length, loading, result, failed); }, [pts.length, loading, result, failed, onProgress]);

  // ---- layers
  useEffect(() => {
    if (!map) return;
    const add = () => {
      if (map.getSource(SRC)) return;
      map.addSource(SRC, { type: 'geojson', data: empty });
      map.addLayer({ id: 'tools-line', type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'line'], paint: { 'line-color': '#ffd23f', 'line-width': 3, 'line-dasharray': [2, 1] } });
      map.addLayer({ id: 'tools-pen', type: 'line', source: SRC, filter: ['==', ['get', 'k'], 'pen'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ff4d6d', 'line-width': 3.5 } });
      map.addLayer({ id: 'tools-pt', type: 'circle', source: SRC, filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': ['coalesce', ['get', 'c'], '#ffd23f'], 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    };
    // isStyleLoaded() is false whenever a tile is on its way, and 'style.load' does not come again: ask for a layer
    if (map.getLayer('satellite')) add();
    map.on('style.load', add);
    return () => { map.off('style.load', add); };
  }, [map]);

  useEffect(() => {
    const src = map?.getSource(SRC) as { setData?: (d: GeoJSON.FeatureCollection) => void } | undefined;
    if (!src?.setData) return;
    const f: GeoJSON.Feature[] = [];
    if (pts.length > 1) f.push({ type: 'Feature', properties: { k: 'line' }, geometry: { type: 'LineString', coordinates: pts } });
    for (const p of pts) f.push({ type: 'Feature', properties: { c: '#ffd23f' }, geometry: { type: 'Point', coordinates: p } });
    for (const s of strokes) if (s.length > 1) f.push({ type: 'Feature', properties: { k: 'pen' }, geometry: { type: 'LineString', coordinates: s } });
    for (const p of marks) f.push({ type: 'Feature', properties: { c: '#35c9ff' }, geometry: { type: 'Point', coordinates: p } });
    if (here) f.push({ type: 'Feature', properties: { c: '#4d8dff' }, geometry: { type: 'Point', coordinates: here } });
    src.setData({ type: 'FeatureCollection', features: f });
  }, [map, pts, strokes, marks, here]);

  // ---- readouts: cursor coordinates and camera height
  useEffect(() => {
    if (!map) return;
    const mv = (e: MapMouseEvent) => setCursor(onGlobe(map, e) ? [e.lngLat.lng, e.lngLat.lat] : null);
    const out = () => setCursor(null);
    const upd = () => {
      const c = map.getCenter();
      setHeight(fmtHeight(cameraHeight(map.getZoom(), c.lat, map.getCanvas().clientHeight)));
    };
    map.on('mousemove', mv);
    map.on('mouseout', out);
    map.on('move', upd);
    upd();
    return () => { map.off('mousemove', mv); map.off('mouseout', out); map.off('move', upd); };
  }, [map]);

  // ---- tool interaction
  useEffect(() => {
    if (!map || tool === 'none') return;
    const canvas = map.getCanvas();
    canvas.style.cursor = tool === 'pen' ? 'crosshair' : 'crosshair';
    const click = (e: MapMouseEvent) => {
      if (!onGlobe(map, e)) return;
      const p: Pt = [e.lngLat.lng, e.lngLat.lat];
      if (tool === 'measure') setPts((s) => (s.length >= 2 ? [p] : [...s, p]));
      else if (tool === 'route') setPts((s) => [...s, p]);
      else if (tool === 'mark') setMarks((s) => [...s, p]);
      else if (tool === 'weather') {
        onUse?.('weather');
        setMsg('Asking the weather service…');
        setWx(null);
        wxAsk.current?.abort(); // only the last place clicked may answer
        const ac = (wxAsk.current = new AbortController());
        fetchWeather(p[1], p[0], ac.signal).then((w) => { if (!ac.signal.aborted) { setWx({ at: p, w }); setMsg(''); } })
          .catch(() => { if (!ac.signal.aborted) setMsg('Weather could not be loaded. Try again.'); });
        setMarks([p]);
      } else if (tool === 'mountain') {
        onUse?.('mountain');
        const line = crossLine(p[1], p[0], PROFILE_HALF_KM, 80);
        setPts([line[0], line[line.length - 1]]);
        setProfile(null);
        setMsg('Measuring the ground heights…');
        fetchHeights(line).then((h) => { setProfile(h); setMsg(''); }).catch(() => setMsg('Heights could not be loaded. Try again.'));
      }
    };
    const down = (e: MapMouseEvent) => {
      if (tool !== 'pen' || !onGlobe(map, e)) return;
      e.preventDefault();
      drawing.current = [[e.lngLat.lng, e.lngLat.lat]];
      setStrokes((s) => [...s, drawing.current!]);
    };
    const move = (e: MapMouseEvent) => {
      if (tool !== 'pen' || !drawing.current || !onGlobe(map, e)) return;
      drawing.current = [...drawing.current, [e.lngLat.lng, e.lngLat.lat]];
      const cur = drawing.current;
      setStrokes((s) => [...s.slice(0, -1), cur]);
    };
    const up = () => { drawing.current = null; };
    if (tool === 'pen') map.dragPan.disable();
    map.on('click', click);
    map.on('mousedown', down);
    map.on('mousemove', move);
    window.addEventListener('mouseup', up);
    return () => {
      map.off('click', click);
      map.off('mousedown', down);
      map.off('mousemove', move);
      window.removeEventListener('mouseup', up);
      map.dragPan.enable();
      canvas.style.cursor = '';
    };
  }, [map, tool, onUse]);

  const pick = (t: Tool) => { wxAsk.current?.abort(); setWx(null); setProfile(null); if (t === 'weather' || t === 'mountain') setMarks([]); setTool((c) => (c === t ? 'none' : t)); if (t !== 'pen') setPts((s) => (t === tool ? s : [])); setMsg(''); };
  const locate = () => {
    if (!map) return;
    if (!navigator.geolocation) return setMsg('Location is not available in this browser');
    setMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: Pt = [pos.coords.longitude, pos.coords.latitude];
        setHere(p);
        stopSpin(map).flyTo({ center: p, zoom: Math.max(map.getZoom(), 12) });
        setMsg(`You are here: ${fmtCoord(p)}`);
      },
      () => setMsg('Could not get your location (permission denied?)'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const clear = () => { setPts([]); setStrokes([]); setMarks([]); setHere(null); setMsg(''); };

  const total = pathLength(pts);
  const btn = (t: Tool, label: string, d: string) => (
    <button type="button" data-tut={`tool-${t}`} className={`maptool-btn${tool === t ? ' on' : ''}`} aria-pressed={tool === t} title={label} onClick={() => pick(t)}>
      {glyph(d)}
      <span>{label}</span>
    </button>
  );

  // the buttons live in the Tools drawer (App renders #maptools-slot inside it)
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  useEffect(() => {
    const find = () => setSlot(document.getElementById('maptools-slot'));
    find();
    const mo = new MutationObserver(find);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  const buttons = (
      <div className="maptools-row" role="toolbar" aria-label="Measuring and drawing tools">
        {btn('measure', 'Measure', 'M2 11 11 2l3 3-9 9zM5 8l1.500 1.500M8 5l1.500 1.500')}
        {btn('route', 'Route', 'M3.500 13.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M12.500 5.500a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3M5 12h4.500a2.250 2.250 0 0 0 0-4.500h-3a2.250 2.250 0 0 1 0-3.500H11')}
        {btn('pen', 'Pen', 'M2.500 13.500l.7-3L11 2.700l2.300 2.300-7.800 7.800zM9.500 4.200l2.300 2.300')}
        {btn('mark', 'Mark', 'M4 14V2.500h8L10 5.500l2 3H4')}
        {btn('weather', 'Weather', 'M5 13h6a2.700 2.700 0 0 0 .3-5.400A3.600 3.600 0 0 0 4.500 7.300 2.900 2.900 0 0 0 5 13M8 1.200v1.300M3.300 3.300l.9.900M12.700 3.300l-.9.900')}
        {btn('mountain', 'Mountain cut', 'M1.500 13 6 4.500l3 5L10.500 7.500l4 5.500z')}
        <button type="button" className={`maptool-btn${turkey ? ' on' : ''}`} data-tut="turkey" aria-pressed={turkey} title="Explore Türkiye" onClick={() => { setTurkey((v) => !v); setTool('none'); }}>{glyph('M8 14s4.200-3.900 4.200-7.400a4.200 4.200 0 1 0-8.400 0C3.800 10.100 8 14 8 14zM8 8a1.400 1.400 0 1 0 0-2.800A1.400 1.400 0 0 0 8 8')}<span>Türkiye</span></button>
        <button type="button" className="maptool-btn" title="My location" onClick={locate}>{glyph('M8 12.500a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9M8 1v2.500M8 12.500V15M1 8h2.500M12.500 8H15')}<span>My location</span></button>
        <button type="button" className="maptool-btn" title="Clear drawings" onClick={clear}>{glyph('M3 4.500h10M6 4.500V3h4v1.500M4.500 4.500l.6 8.500h5.800l.6-8.500')}<span>Clear</span></button>
      </div>
  );

  return (
    <>
    {slot && createPortal(buttons, slot)}
    <div className="maptools">
      {(tool === 'measure' || tool === 'route') && (
        <div className="maptools-info" role="status">
          {pts.length < 2 && <GestureIcon kind="map" />}
          {pts.length < 2 ? 'Click on the map to add points' : `Distance: ${fmtDistance(total)}${pts.length > 2 ? ` (${pts.length - 1} legs)` : ''}`}
          {pts.length > 0 && <button type="button" className="maptool-undo" onClick={() => setPts((s) => s.slice(0, -1))}>Undo</button>}
        </div>
      )}
      {tool === 'pen' && <div className="maptools-info" role="status"><GestureIcon kind="drag" />Hold the mouse and drag to draw</div>}
      {tool === 'mark' && (
        <div className="maptools-info" role="status">
          {!marks.length && <GestureIcon kind="map" />}
          {marks.length ? fmtCoord(marks[marks.length - 1]) : 'Click to mark a place and see its coordinates'}
        </div>
      )}
      {tool === 'weather' && !wx && !msg && <div className="maptools-info" role="status"><GestureIcon kind="map" />Click any place to see its weather right now</div>}
      {tool === 'weather' && wx && (
        <div className="maptools-info wx" role="status">
          <span className="wx-icon" aria-hidden="true">{weatherWords(wx.w.code)[0]}</span>
          <span className="wx-temp">{Math.round(wx.w.temp)} °C</span>
          <span>{weatherWords(wx.w.code)[1]}</span>
          {wx.w.feels !== null && <span className="wx-row"><span>Feels like</span> {Math.round(wx.w.feels)} °C</span>}
          <span className="wx-row"><span>Wind</span> {Math.round(wx.w.wind)} km/h</span>
          <span className="wx-row"><span>Humidity</span> {wx.w.humidity}%</span>
          <span className="wx-row wx-source">{`Source: ${wx.w.source}`}</span>
        </div>
      )}
      {tool === 'mountain' && !profile && !msg && <div className="maptools-info" role="status"><GestureIcon kind="map" />Click on a mountain to see it from the side</div>}
      {tool === 'mountain' && profile && <MountainProfile heights={profile} widthKm={PROFILE_HALF_KM * 2} onClose={() => { setProfile(null); setPts([]); }} />}
      {turkey && <TurkeyPanel map={map} onClose={() => setTurkey(false)} onMineral={() => onUse?.('turkey')} />}
      {msg && <div className="maptools-info" role="status">{msg}</div>}
    </div>
      <div className="maptools-status">
        {cursor && <span className="maptools-at">{fmtCoord(cursor)}</span>}
        <span>{`Camera height: ${height || "…"}`}</span>
      </div>
    </>
  );
}
