import { stopSpin } from '../map/placeData';
import { useEffect, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import TurkeyExtras from './TurkeyExtras';
import { MINERALS } from '../data/turkeyMinerals';
import { MORE_PLACES, TURKEY_FACTS, TURKEY_SECTIONS } from '../data/turkeyInfo';

const SRC = 'tr-minerals';
const PLACES: { name: string; lat: number; lon: number; zoom: number; note: string }[] = [
  { name: 'Mount Ağrı', lat: 39.702, lon: 44.298, zoom: 11.5, note: 'An old volcano and the highest mountain.' },
  { name: 'Kahramanmaraş 2023 earthquakes', lat: 37.23, lon: 37.04, zoom: 8, note: 'Two big earthquakes (M7.8 and M7.5) on the East Anatolian Fault.' },
  { name: 'Marmara and the North Anatolian Fault', lat: 40.72, lon: 29.3, zoom: 8, note: 'The fault runs under the Sea of Marmara, close to İstanbul.' },
  { name: 'Cappadocia', lat: 38.64, lon: 34.83, zoom: 12, note: 'Volcanic ash turned into soft rock, shaped by wind and rain.' },
  { name: 'Pamukkale', lat: 37.92, lon: 29.12, zoom: 13.5, note: 'White terraces made by hot water full of calcium.' },
  { name: 'Lake Van', lat: 38.63, lon: 42.9, zoom: 8.5, note: 'A salty, soda-rich lake with no outlet.' },
];

export default function TurkeyPanel({ map, onClose, onMineral }: { map: MlMap | null; onClose: () => void; onMineral?: () => void }) {
  const [mineral, setMineral] = useState<string | null>(null);
  const m = MINERALS.find((x) => x.id === mineral) ?? null;

  useEffect(() => {
    if (!map) return;
    const fc: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: (m?.sites ?? []).map((s) => ({ type: 'Feature', properties: { name: s.name, w: s.w }, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } })),
    };
    const draw = () => {
      if (!map.getSource(SRC)) {
        map.addSource(SRC, { type: 'geojson', data: fc });
        map.addLayer({
          id: 'tr-min-heat', type: 'heatmap', source: SRC,
          paint: {
            'heatmap-weight': ['/', ['get', 'w'], 3],
            'heatmap-radius': ['interpolate', ['exponential', 2], ['zoom'], 3, 25, 7, 140, 10, 400],
            'heatmap-intensity': 1.6,
            'heatmap-opacity': 0.85,
          },
        });
        map.addLayer({ id: 'tr-min-dot', type: 'circle', source: SRC, paint: { 'circle-radius': ['+', 3, ['*', 2, ['get', 'w']]], 'circle-color': '#fff', 'circle-stroke-color': '#000', 'circle-stroke-width': 1 } });
        map.addLayer({ id: 'tr-min-label', type: 'symbol', source: SRC, layout: { 'text-field': ['get', 'name'], 'text-size': 12, 'text-offset': [0, 1.3], 'text-anchor': 'top', 'text-font': ['Noto Sans Regular'] }, paint: { 'text-color': '#fff', 'text-halo-color': '#000', 'text-halo-width': 1.6 } });
      } else (map.getSource(SRC) as unknown as { setData: (d: GeoJSON.FeatureCollection) => void }).setData(fc);
      if (m) {
        map.setPaintProperty('tr-min-heat', 'heatmap-color', ['interpolate', ['linear'], ['heatmap-density'], 0, 'rgba(0,0,0,0)', 0.2, m.color + '55', 0.5, m.color + 'aa', 1, m.color]);
      }
    };
    if (map.isStyleLoaded()) draw();
    else map.once('idle', draw);
    if (m) {
      const lons = m.sites.map((x) => x.lon), lats = m.sites.map((x) => x.lat);
      // fit the deposits, leaving room on the left for this panel
      stopSpin(map).fitBounds([[Math.min(...lons) - 1, Math.min(...lats) - 1], [Math.max(...lons) + 1, Math.max(...lats) + 1]], { padding: window.innerWidth > 900 ? { left: 420, top: 80, right: 60, bottom: 140 } : 40, maxZoom: 7, pitch: 0, bearing: 0 });
    }
  }, [map, m]);

  // remove the layers when the panel closes
  useEffect(() => () => {
    if (!map) return;
    for (const id of ['tr-min-label', 'tr-min-dot', 'tr-min-heat']) if (map.getLayer(id)) map.removeLayer(id);
    if (map.getSource(SRC)) map.removeSource(SRC);
  }, [map]);

  const go = (o: Parameters<MlMap['flyTo']>[0]) => (map ? stopSpin(map).flyTo(o) : undefined);
  const fly = (p: (typeof PLACES)[number]) => go({ center: [p.lon, p.lat], zoom: p.zoom, pitch: p.zoom > 10 ? 60 : 30, bearing: -15, duration: 3500 });

  return (
    <section className="trpanel" aria-label="Explore Türkiye">
      <div className="mprofile-head">
        <strong>Explore Türkiye</strong>
        <button type="button" className="maptool-undo" onClick={onClose}>Close</button>
      </div>
      <dl className="trpanel-facts">
        {TURKEY_FACTS.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
      </dl>
      {TURKEY_SECTIONS.map((s) => (
        <details key={s.id}>
          <summary>{s.title}</summary>
          <dl className="trpanel-facts">
            {s.rows.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>
        </details>
      ))}
      <TurkeyExtras map={map} />
      <h3>Mines and rocks</h3>
      <p className="trpanel-small">Choose one: the map glows where there is a lot of it.</p>
      <div className="trpanel-chips">
        {MINERALS.map((x) => (
          <button key={x.id} type="button" data-tut={`mineral-${x.id}`} className={`maptool-btn${mineral === x.id ? ' on' : ''}`} aria-pressed={mineral === x.id} onClick={() => { setMineral(mineral === x.id ? null : x.id); if (mineral !== x.id) onMineral?.(); }}>
            {x.name}
          </button>
        ))}
      </div>
      {m && (
        <div className="trpanel-mineral">
          <p>{m.what}</p>
          <ul>{m.sites.map((s) => (<li key={s.name}><button type="button" className="link" onClick={() => go({ center: [s.lon, s.lat], zoom: 11, pitch: 55 })}>{s.name}</button></li>))}</ul>
          <p className="trpanel-small">Places are approximate (town level). Source: MTA public summaries.</p>
        </div>
      )}
      <h3>Go and look (3D)</h3>
      <ul className="trpanel-places">
        {[...PLACES, ...MORE_PLACES].map((p) => (
          <li key={p.name}><button type="button" className="link" onClick={() => fly(p)}>{p.name}</button><span>{p.note}</span></li>
        ))}
      </ul>
    </section>
  );
}
