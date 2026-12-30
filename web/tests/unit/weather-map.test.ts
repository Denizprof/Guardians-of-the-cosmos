import { afterEach, describe, expect, it, vi } from 'vitest';
import { CITIES, fetchCityWeather, label, rainOverlay } from '../../src/map/weatherMap';
import { translate } from '../../src/i18n';

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const MET = { properties: { timeseries: [{ data: { instant: { details: { air_temperature: 4.4, relative_humidity: 70, wind_speed: 5 } } } }] } };
const two = CITIES.slice(0, 2);
afterEach(() => vi.unstubAllGlobals());

describe('the weather map', () => {
  it('shows the newest half-hour rain picture of NASA', () => {
    expect(rainOverlay().url).toBe('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png');
    expect(rainOverlay().maxzoom).toBe(6);
  });
  it('has Turkish cities and world cities, each once', () => {
    expect(CITIES.length).toBeGreaterThan(40);
    expect(new Set(CITIES.map((c) => c.name)).size).toBe(CITIES.length);
    expect(CITIES.filter((c) => c.name === 'İstanbul' || c.name === 'Ankara' || c.name === 'Tokyo')).toHaveLength(3);
  });
  it('asks Open-Meteo for all cities in one request', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { asked.push(u); return json(two.map((_, i) => ({ current: { temperature_2m: 10 + i, wind_speed_10m: 20 } }))); });
    const r = await fetchCityWeather(two);
    expect(asked).toHaveLength(1);
    expect(r.source).toBe('Open-Meteo');
    expect(r.cities.map((c) => c.temp)).toEqual([10, 11]);
  });
  it('asks MET Norway city by city when Open-Meteo is out, and keeps the cities that answer', async () => {
    let met = 0;
    vi.stubGlobal('fetch', async (u: string) => (u.includes('open-meteo') ? json({}, 429) : ++met === 1 ? json(MET) : json({}, 503)));
    const r = await fetchCityWeather(two);
    expect(r.source).toBe('MET Norway');
    expect(r.cities).toEqual([{ ...two[0], temp: 4.4, wind: 18 }]);
  });
  it('fails when nobody answers', async () => {
    vi.stubGlobal('fetch', async () => json({}, 503));
    await expect(fetchCityWeather(two)).rejects.toThrow();
  });
  it('writes the city, its temperature and wind, in Turkish too', () => {
    expect(label('London', 4.4, 18, 'en')).toBe('London\n4° · 18 km/h');
    expect(label('London', -0.4, 18.6, 'tr')).toBe('Londra\n0° · 19 km/sa');
    expect(translate('Weather map', 'tr')).toBe('Hava haritası');
  });
});
