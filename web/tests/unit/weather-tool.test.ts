import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWeather, metCode } from '../../src/map/placeData';
import { translate } from '../../src/i18n';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const METEO = { current: { temperature_2m: 16, apparent_temperature: 15, relative_humidity_2m: 60, wind_speed_10m: 12, precipitation: 0, weather_code: 0 } };
const MET = { properties: { timeseries: [{ data: { instant: { details: { air_temperature: 9.4, relative_humidity: 71.2, wind_speed: 5 } }, next_1_hours: { summary: { symbol_code: 'lightrainshowers_day' }, details: { precipitation_amount: 0.4 } } } }] } };
const serve = (a: () => Promise<Response>, b: () => Promise<Response>) => {
  const asked: string[] = [];
  vi.stubGlobal('fetch', (u: string) => { const h = new URL(u).host; asked.push(h); return h === 'api.open-meteo.com' ? a() : b(); });
  return asked;
};
afterEach(() => vi.unstubAllGlobals());

describe('the Weather tool', () => {
  it('asks Open-Meteo, and nobody else while it answers', async () => {
    const asked = serve(async () => json(METEO), async () => json(MET));
    expect(await fetchWeather(39.9, 32.8)).toEqual({ temp: 16, feels: 15, humidity: 60, wind: 12, rain: 0, code: 0, source: 'Open-Meteo' });
    expect(asked).toEqual(['api.open-meteo.com']);
  });
  it.each([
    ['its daily limit is used up', async () => json({ error: true }, 429)],
    ['it cannot be reached', async () => { throw new TypeError('Failed to fetch'); }],
    ['it answers without values', async () => json({ current: { temperature_2m: null } })],
  ])('asks MET Norway when %s', async (_n, broken) => {
    const asked = serve(broken as () => Promise<Response>, async () => json(MET));
    // wind in km/h; no "feels like" is made up
    expect(await fetchWeather(39.9, 32.8)).toEqual({ temp: 9.4, feels: null, humidity: 71, wind: 18, rain: 0.4, code: 80, source: 'MET Norway' });
    expect(asked).toEqual(['api.open-meteo.com', 'api.met.no']);
  });
  it('fails only when both fail', async () => {
    serve(async () => json({}, 429), async () => json({}, 503));
    await expect(fetchWeather(39.9, 32.8)).rejects.toThrow();
  });
  it('reads the names of the sky of MET Norway', () => {
    const want: Record<string, number> = { clearsky_night: 0, fair_day: 1, partlycloudy_day: 2, cloudy: 3, fog: 45, rain: 61, heavyrain: 61, sleet: 71, snow: 71, heavysnowshowers_day: 85, rainshowers_day: 80, rainandthunder: 95, snowshowersandthunder_day: 95, something: -1 };
    for (const [k, v] of Object.entries(want)) expect(metCode(k), k).toBe(v);
  });
  it('names its source in Turkish too', () => expect(translate('Source: MET Norway', 'tr')).toBe('Kaynak: MET Norway'));
});
