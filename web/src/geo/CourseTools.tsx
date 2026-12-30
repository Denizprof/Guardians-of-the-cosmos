import { useEffect, useState } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { getLang } from '../i18n';
import { TASKS, onResults, record, reset, results, taskDone, type LessonTool } from './course';
import { fc, useClick, useMapData, type Layer } from './mapHooks';

const REGIONS: Record<string, [color: string, name: string]> = {
  Marmara: ['#4ea1ff', 'Marmara'], Aegean: ['#2ec4b6', 'Aegean'], Mediterranean: ['#ffd23f', 'Mediterranean'], 'Black Sea': ['#35d07f', 'Black Sea'],
  'Central Anatolia': ['#ff9f5a', 'Central Anatolia'], 'Eastern Anatolia': ['#b98cff', 'Eastern Anatolia'], 'Southeastern Anatolia': ['#ff6b8a', 'Southeastern Anatolia'],
};

export function RegionsTool({ map }: { map: MlMap | null }) {
  const [data, setData] = useState<GeoJSON.FeatureCollection>(fc([]));
  const [picked, setPicked] = useState<{ region: string; provinces: string[] } | null>(null);
  useEffect(() => { fetch(`${import.meta.env.BASE_URL}data/tr-provinces.json`).then((r) => r.json()).then(setData).catch(() => {}); }, []);
  useEffect(() => { map?.fitBounds([[25.6, 35.8], [44.8, 42.2]], { padding: 40 }); }, [map]);
  useMapData(map, 'geo-regions', data, [
    { type: 'fill', paint: { 'fill-color': ['match', ['get', 'region'], ...Object.entries(REGIONS).flatMap(([k, v]) => [k, v[0]]), '#888888'], 'fill-opacity': 0.6 } } as unknown as Layer,
    { type: 'line', paint: { 'line-color': '#ffffff', 'line-width': 0.6 } } as unknown as Layer,
  ]);
  useClick(map, (_, e) => {
    if (!map?.getLayer('geo-regions-0')) return;
    const region = map.queryRenderedFeatures(e.point, { layers: ['geo-regions-0'] })[0]?.properties?.region as string | undefined;
    if (!region) return;
    setPicked({ region, provinces: data.features.filter((f) => f.properties?.region === region).map((f) => f.properties!.name as string) });
    record({ kind: 'region', value: region });
  });
  return (
    <>
      <p>The seven regions of Türkiye. Click one to see its provinces.</p>
      {picked && (
        <div role="status">
          <p className="geo-big">{REGIONS[picked.region]?.[1]}</p>
          <p>{picked.provinces.join(', ')}</p>
        </div>
      )}
      <div className="geo-legend">
        {Object.values(REGIONS).map(([color, name]) => <span key={name}><i className="geo-swatch" style={{ background: color }} /><span>{name}</span></span>)}
      </div>
    </>
  );
}

const useResults = () => {
  const [, set] = useState(0);
  useEffect(() => onResults(() => set((n) => n + 1)), []);
  return results();
};

const GAMES: Record<string, string> = { places: 'Places of the world', turkey: 'Türkiye', capitals: 'Capitals' };

export function TasksTool({ open }: { map: MlMap | null; open: (t: LessonTool) => void }) {
  const r = useResults();
  const [name, setName] = useState('');
  const done = TASKS.filter(taskDone).length;
  return (
    <>
      <p><span>Done</span>{`: ${done} / ${TASKS.length}`}</p>
      <progress max={TASKS.length} value={done} />
      <ol className="geo-tasks">
        {TASKS.map((t) => (
          <li key={t.id} className={taskDone(t) ? 'done' : ''}>
            <button type="button" className="link-btn" onClick={() => open(t.tool)}>{t.text}</button>
            {taskDone(t) && <span aria-label="Done"> ✓</span>}
          </li>
        ))}
      </ol>
      <label><span>Your name (for the result sheet)</span><input type="text" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} /></label>
      <div className="geo-row">
        <button type="button" className="history-btn" onClick={() => window.print()}>Print the result sheet</button>
        <button type="button" className="history-btn" onClick={reset}>Start again</button>
      </div>
      <p>Your progress stays on this computer only.</p>
      <div className="result-sheet" aria-hidden="true">
        <h1>Global SAR</h1>
        <h2>Geography lesson: result sheet</h2>
        <p><b>{name || '........................'}</b> · {new Date().toLocaleDateString(getLang())}</p>
        <ul>{TASKS.map((t) => <li key={t.id}><span>{taskDone(t) ? '☑' : '☐'}</span> <span>{t.text}</span></li>)}</ul>
        {Object.entries(r.scores).map(([k, v]) => <p key={k}><span>{GAMES[k] ?? k}</span>: <b>{v}</b></p>)}
      </div>
    </>
  );
}
