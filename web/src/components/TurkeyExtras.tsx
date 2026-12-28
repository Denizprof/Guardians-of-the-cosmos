import { useEffect, useState } from 'react';
import type { GeoJSONSource, Map as MlMap, MapLayerMouseEvent } from 'maplibre-gl';
import { CATALOGS, loadCatalog } from '../lib';
import { stopSpin } from '../map/placeData';
import { inProvince, loadProvinces, turkeyQuakes, type Province } from '../turkey';
import type { ContextEvent } from '../types';

const EMPTY: GeoJSON.FeatureCollection = { type: 'FeatureCollection', features: [] };
const FIRST = 1900;
const LAST = 2025;

const centre = (p: Province): [number, number] => {
  const pts = p.geometry.coordinates.flatMap(([r]) => r);
  const xs = pts.map((c) => c[0]), ys = pts.map((c) => c[1]);
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
};

function whenReady(map: MlMap, draw: () => void) {
  if (map.isStyleLoaded()) draw();
  else map.once('idle', draw);
}

function remove(map: MlMap, source: string, layers: string[]) {
  if (!map.style) return;
  for (const id of layers) if (map.getLayer(id)) map.removeLayer(id);
  if (map.getSource(source)) map.removeSource(source);
}

/** Province pages and the earthquake timeline of the Explore Türkiye panel. */
export default function TurkeyExtras({ map }: { map: MlMap | null }) {
  const [provinces, setProvinces] = useState<Province[]>([]);
  const [events, setEvents] = useState<ContextEvent[]>([]);
  const [failed, setFailed] = useState(false);
  const [plate, setPlate] = useState(0);
  const [timeline, setTimeline] = useState(false);
  const [year, setYear] = useState(LAST);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    let live = true;
    loadProvinces().then((p) => live && setProvinces(p)).catch(() => live && setFailed(true));
    Promise.allSettled(CATALOGS.map((c) => loadCatalog(c.id))).then((r) => {
      if (live) setEvents(r.flatMap((x) => (x.status === 'fulfilled' ? x.value.events : [])));
    });
    return () => { live = false; };
  }, []);

  const chosen = provinces.find((p) => p.properties.plate === plate) ?? null;
  const here = chosen ? events.filter((e) => inProvince(chosen, e.lat, e.lon)).sort((a, b) => b.date.localeCompare(a.date)) : [];
  const quakes = turkeyQuakes(events.filter((e) => e.category === 'earthquake' && e.id.startsWith('usgs-')), provinces);
  const shown = quakes.filter((e) => new Date(e.date).getUTCFullYear() <= year);
  const latest = shown[shown.length - 1];

  // province borders, clickable while the panel is open
  useEffect(() => {
    if (!map || !provinces.length) return;
    const pick = (e: MapLayerMouseEvent) => setPlate(Number(e.features?.[0]?.properties?.plate) || 0);
    whenReady(map, () => {
      if (map.getSource('tr-prov')) return;
      map.addSource('tr-prov', { type: 'geojson', data: { type: 'FeatureCollection', features: provinces } });
      map.addLayer({ id: 'tr-prov-fill', type: 'fill', source: 'tr-prov', paint: { 'fill-color': '#ffffff', 'fill-opacity': 0.03 } });
      map.addLayer({ id: 'tr-prov-line', type: 'line', source: 'tr-prov', paint: { 'line-color': '#ffffff', 'line-opacity': 0.55, 'line-width': 0.8 } });
      map.addLayer({ id: 'tr-prov-on', type: 'line', source: 'tr-prov', filter: ['==', ['get', 'plate'], 0], paint: { 'line-color': '#ffd23f', 'line-width': 3 } });
      map.on('click', 'tr-prov-fill', pick);
    });
    return () => {
      map.off('click', 'tr-prov-fill', pick);
      remove(map, 'tr-prov', ['tr-prov-on', 'tr-prov-line', 'tr-prov-fill']);
    };
  }, [map, provinces]);

  useEffect(() => {
    if (!map || !chosen) return;
    if (map.getLayer('tr-prov-on')) map.setFilter('tr-prov-on', ['==', ['get', 'plate'], chosen.properties.plate]);
    stopSpin(map).flyTo({ center: centre(chosen), zoom: 7.5, duration: 2000 });
  }, [map, chosen]);

  useEffect(() => {
    if (!map) return;
    const data: GeoJSON.FeatureCollection = timeline
      ? { type: 'FeatureCollection', features: shown.map((e) => ({ type: 'Feature', properties: { m: e.magnitude ?? 7 }, geometry: { type: 'Point', coordinates: [e.lon, e.lat] } })) }
      : EMPTY;
    whenReady(map, () => {
      const src = map.getSource('tr-quakes') as GeoJSONSource | undefined;
      if (src) return void src.setData(data);
      map.addSource('tr-quakes', { type: 'geojson', data });
      map.addLayer({ id: 'tr-quakes', type: 'circle', source: 'tr-quakes', paint: { 'circle-radius': ['*', 3, ['-', ['get', 'm'], 5]], 'circle-color': '#ff4d4d', 'circle-opacity': 0.75, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1.5 } });
    });
  }, [map, timeline, year, events, provinces]);
  useEffect(() => () => { if (map) remove(map, 'tr-quakes', ['tr-quakes']); }, [map]);

  useEffect(() => {
    if (!playing) return;
    if (year >= LAST) { setPlaying(false); return; }
    const t = setTimeout(() => setYear(year + 1), 120);
    return () => clearTimeout(t);
  }, [playing, year]);

  const play = () => {
    setTimeline(true);
    if (map) stopSpin(map).flyTo({ center: [35.3, 39], zoom: 5, pitch: 0, duration: 1500 });
    if (year >= LAST) setYear(FIRST);
    setPlaying(!playing);
  };
  const fly = (e: ContextEvent) => map && stopSpin(map).flyTo({ center: [e.lon, e.lat], zoom: 8.5, duration: 2000 });

  return (
    <>
      <h3>Earthquake timeline</h3>
      <p className="trpanel-small">Magnitude 7 and larger since 1900, from the USGS list.</p>
      <div className="trpanel-timeline">
        <button type="button" className="maptool-btn" onClick={play}>{playing ? 'Pause' : 'Play'}</button>
        <input type="range" min={FIRST} max={LAST} value={year} aria-label="Timeline year" onChange={(e) => { setPlaying(false); setTimeline(true); setYear(Number(e.target.value)); }} />
        <span className="mono">{year}</span>
      </div>
      {timeline && (
        <p className="small">
          <span>Earthquakes so far:</span> <b className="mono">{shown.length}</b>
          {latest && <> · <button type="button" className="link" onClick={() => fly(latest)}>{latest.title}</button></>}
        </p>
      )}

      <h3>Province pages</h3>
      {failed && <p className="trpanel-small" role="status">The province list could not be loaded.</p>}
      <select value={plate} onChange={(e) => setPlate(Number(e.target.value))} aria-label="Choose a province">
        <option value={0}>Choose a province, or click it on the map</option>
        {provinces.map((p) => <option key={p.properties.plate} value={p.properties.plate}>{p.properties.name}</option>)}
      </select>
      {chosen && (
        <div className="trpanel-mineral">
          <dl className="trpanel-facts">
            <div><dt>Plate code</dt><dd>{String(chosen.properties.plate).padStart(2, '0')}</dd></div>
            <div><dt>Region</dt><dd>{chosen.properties.region}</dd></div>
            <div><dt>Area (approximate)</dt><dd>{`${chosen.properties.area.toLocaleString('en-US')} km²`}</dd></div>
            <div><dt>Recorded events</dt><dd>{here.length}</dd></div>
          </dl>
          {here.length === 0 && <p className="trpanel-small">No records in our lists. That does not mean nothing happened.</p>}
          <ul>{here.slice(0, 8).map((e) => <li key={e.id}><button type="button" className="link" onClick={() => fly(e)}>{e.title}</button> <span className="mono">{e.date.slice(0, 4)}</span></li>)}</ul>
        </div>
      )}
    </>
  );
}
