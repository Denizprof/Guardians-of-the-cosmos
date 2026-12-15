import { useEffect, useRef, useState } from 'react';
import type { Map as MlMap, MapMouseEvent } from 'maplibre-gl';

type Tool = 'none' | 'measure' | 'route' | 'pen' | 'mark';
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

const SRC = 'tools-src';
const empty: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };

export function MapTools({ map, onActive }: { map: MlMap | null; onActive?: (on: boolean) => void }) {
  const [tool, setTool] = useState<Tool>('none');
  const [pts, setPts] = useState<Pt[]>([]);
  const [strokes, setStrokes] = useState<Pt[][]>([]);
  const [marks, setMarks] = useState<Pt[]>([]);
  const [here, setHere] = useState<Pt | null>(null);
  const [cursor, setCursor] = useState<Pt | null>(null);
  const [height, setHeight] = useState('');
  const [msg, setMsg] = useState('');
  const drawing = useRef<Pt[] | null>(null);

  useEffect(() => { onActive?.(tool !== 'none'); }, [tool, onActive]);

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
    if (map.isStyleLoaded()) add();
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
    const mv = (e: MapMouseEvent) => setCursor([e.lngLat.lng, e.lngLat.lat]);
    const upd = () => {
      const c = map.getCenter();
      setHeight(fmtHeight(cameraHeight(map.getZoom(), c.lat, map.getCanvas().clientHeight)));
    };
    map.on('mousemove', mv);
    map.on('move', upd);
    upd();
    return () => { map.off('mousemove', mv); map.off('move', upd); };
  }, [map]);

  // ---- tool interaction
  useEffect(() => {
    if (!map || tool === 'none') return;
    const canvas = map.getCanvas();
    canvas.style.cursor = tool === 'pen' ? 'crosshair' : 'crosshair';
    const click = (e: MapMouseEvent) => {
      const p: Pt = [e.lngLat.lng, e.lngLat.lat];
      if (tool === 'measure') setPts((s) => (s.length >= 2 ? [p] : [...s, p]));
      else if (tool === 'route') setPts((s) => [...s, p]);
      else if (tool === 'mark') setMarks((s) => [...s, p]);
    };
    const down = (e: MapMouseEvent) => {
      if (tool !== 'pen') return;
      e.preventDefault();
      drawing.current = [[e.lngLat.lng, e.lngLat.lat]];
      setStrokes((s) => [...s, drawing.current!]);
    };
    const move = (e: MapMouseEvent) => {
      if (tool !== 'pen' || !drawing.current) return;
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
  }, [map, tool]);

  const pick = (t: Tool) => { setTool((c) => (c === t ? 'none' : t)); if (t !== 'pen') setPts((s) => (t === tool ? s : [])); setMsg(''); };
  const locate = () => {
    if (!map) return;
    if (!navigator.geolocation) return setMsg('Location is not available in this browser');
    setMsg('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const p: Pt = [pos.coords.longitude, pos.coords.latitude];
        setHere(p);
        map.flyTo({ center: p, zoom: Math.max(map.getZoom(), 12) });
        setMsg(`You are here: ${fmtCoord(p)}`);
      },
      () => setMsg('Could not get your location (permission denied?)'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const clear = () => { setPts([]); setStrokes([]); setMarks([]); setHere(null); setMsg(''); };

  const total = pathLength(pts);
  const btn = (t: Tool, label: string, icon: string) => (
    <button type="button" className={`maptool-btn${tool === t ? ' on' : ''}`} aria-pressed={tool === t} title={label} onClick={() => pick(t)}>
      <span aria-hidden="true">{icon}</span> {label}
    </button>
  );

  return (
    <div className="maptools" role="toolbar" aria-label="Measuring and drawing tools">
      <div className="maptools-row">
        {btn('measure', 'Measure', '📏')}
        {btn('route', 'Route', '🧭')}
        {btn('pen', 'Pen', '✏️')}
        {btn('mark', 'Mark', '📍')}
        <button type="button" className="maptool-btn" title="My location" onClick={locate}><span aria-hidden="true">◎</span> My location</button>
        <button type="button" className="maptool-btn" title="Face north" onClick={() => map?.easeTo({ bearing: 0, pitch: 0 })}><span aria-hidden="true">⊕</span> North</button>
        <button type="button" className="maptool-btn" title="Clear drawings" onClick={clear}>Clear</button>
      </div>
      {(tool === 'measure' || tool === 'route') && (
        <div className="maptools-info" role="status">
          {pts.length < 2 ? 'Click on the map to add points' : `Distance: ${fmtDistance(total)}${pts.length > 2 ? ` (${pts.length - 1} legs)` : ''}`}
          {pts.length > 0 && <button type="button" className="maptool-undo" onClick={() => setPts((s) => s.slice(0, -1))}>Undo</button>}
        </div>
      )}
      {tool === 'pen' && <div className="maptools-info" role="status">Hold the mouse and drag to draw</div>}
      {tool === 'mark' && (
        <div className="maptools-info" role="status">
          {marks.length ? fmtCoord(marks[marks.length - 1]) : 'Click to mark a place and see its coordinates'}
        </div>
      )}
      {msg && <div className="maptools-info" role="status">{msg}</div>}
      <div className="maptools-status">
        <span>{cursor ? fmtCoord(cursor) : 'Move the mouse over the map'}</span>
        <span>{`Camera height: ${height}`}</span>
      </div>
    </div>
  );
}
