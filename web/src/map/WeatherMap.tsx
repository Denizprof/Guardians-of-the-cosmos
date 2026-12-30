import { useEffect, useState } from 'react';
import type { GeoJSONSource, Map as MlMap } from 'maplibre-gl';
import { IconClose } from '../components/icons';
import { getLang, onLangChange } from '../i18n';
import { FONT } from './style';
import { CITIES, fetchCityWeather, label, type CityWeather } from './weatherMap';

const SRC = 'weather-cities';
const REFRESH_MS = 10 * 60_000;

/** City labels on the globe and the card that says what the colours mean. */
export default function WeatherMap({ map, onClose }: { map: MlMap | null; onClose: () => void }) {
  const [lang, setLang] = useState(getLang);
  useEffect(() => onLangChange(setLang), []);
  const [data, setData] = useState<{ source: string; cities: CityWeather[]; at: Date } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    const load = () => fetchCityWeather(CITIES, ac.signal)
      .then((r) => { setData({ ...r, at: new Date() }); setFailed(false); })
      .catch(() => { if (!ac.signal.aborted) setFailed(true); });
    load();
    const t = window.setInterval(load, REFRESH_MS);
    return () => { ac.abort(); window.clearInterval(t); };
  }, []);

  useEffect(() => {
    if (!map) return;
    const collection: GeoJSON.FeatureCollection = {
      type: 'FeatureCollection',
      features: (data?.cities ?? []).map((c) => ({ type: 'Feature', properties: { text: label(c.name, c.temp, c.wind, lang), rank: c.rank }, geometry: { type: 'Point', coordinates: [c.lon, c.lat] } })),
    };
    const draw = () => {
      if (!map.getLayer('satellite')) return;
      const src = map.getSource(SRC) as GeoJSONSource | undefined;
      if (src) { src.setData(collection); return; }
      map.addSource(SRC, { type: 'geojson', data: collection });
      map.addLayer({
        id: SRC, type: 'symbol', source: SRC,
        layout: { 'text-field': ['get', 'text'], 'text-font': FONT, 'text-size': 13, 'text-anchor': 'top', 'text-offset': [0, 0.5], 'symbol-sort-key': ['get', 'rank'] },
        paint: { 'text-color': '#ffd23f', 'text-halo-color': '#0d1015', 'text-halo-width': 1.6 },
      });
    };
    draw();
    map.on('style.load', draw);
    return () => { map.off('style.load', draw); };
  }, [map, data, lang]);

  useEffect(() => () => {
    if (map?.getLayer(SRC)) map.removeLayer(SRC);
    if (map?.getSource(SRC)) map.removeSource(SRC);
  }, [map]);

  return (
    <section className="weather-card" aria-label="Weather map">
      <div className="weather-card-head">
        <b>Weather map</b>
        <button type="button" className="history-x" onClick={onClose} aria-label="Close the weather map" title="Close the weather map"><IconClose size={12} /></button>
      </div>
      <p role="status">
        {failed && !data ? 'City weather could not be loaded.' : data ? <><span>{`Source: ${data.source}`}</span> · {data.at.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</> : 'Asking the weather service…'}
      </p>
      <p>Temperature and wind now. Zoom in for more cities.</p>
      <div className="weather-scale rain" /><p className="weather-scale-words"><span>Rain: light</span><span>heavy</span></p>
      <div className="weather-scale snow" /><p className="weather-scale-words"><span>Snow: light</span><span>heavy</span></p>
      <p className="weather-note">Rain and snow: NASA GPM satellites, a few hours behind.</p>
    </section>
  );
}
