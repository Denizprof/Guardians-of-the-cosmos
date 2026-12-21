/** Free, keyless Open-Meteo services: weather at a point and ground height along a line. */

export interface Weather {
  temp: number;
  feels: number;
  humidity: number;
  wind: number;
  rain: number;
  code: number;
}

export async function fetchWeather(lat: number, lon: number, signal?: AbortSignal): Promise<Weather> {
  const u = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,precipitation,weather_code`;
  const r = await fetch(u, { signal });
  if (!r.ok) throw new Error(`weather ${r.status}`);
  const c = (await r.json()).current;
  return { temp: c.temperature_2m, feels: c.apparent_temperature, humidity: c.relative_humidity_2m, wind: c.wind_speed_10m, rain: c.precipitation, code: c.weather_code };
}

/** WMO weather code in plain words, with a picture. */
export function weatherWords(code: number): [string, string] {
  if (code === 0) return ['☀️', 'Clear sky'];
  if (code <= 2) return ['🌤️', 'A few clouds'];
  if (code === 3) return ['☁️', 'Cloudy'];
  if (code === 45 || code === 48) return ['🌫️', 'Fog'];
  if (code >= 51 && code <= 57) return ['🌦️', 'Drizzle'];
  if (code >= 61 && code <= 67) return ['🌧️', 'Rain'];
  if (code >= 71 && code <= 77) return ['❄️', 'Snow'];
  if (code >= 80 && code <= 82) return ['🌧️', 'Rain showers'];
  if (code === 85 || code === 86) return ['🌨️', 'Snow showers'];
  if (code >= 95) return ['⛈️', 'Thunderstorm'];
  return ['🌡️', 'Weather'];
}

/** Points on a west–east line through the click, `halfKm` each side. */
export function crossLine(lat: number, lon: number, halfKm: number, n: number): [number, number][] {
  const dLon = halfKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  return Array.from({ length: n }, (_, i) => [lon - dLon + (2 * dLon * i) / (n - 1), lat] as [number, number]);
}

export async function fetchHeights(pts: [number, number][], signal?: AbortSignal): Promise<number[]> {
  const la = pts.map((p) => p[1].toFixed(4)).join(',');
  const lo = pts.map((p) => p[0].toFixed(4)).join(',');
  const r = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${la}&longitude=${lo}`, { signal });
  if (!r.ok) throw new Error(`elevation ${r.status}`);
  return (await r.json()).elevation as number[];
}

/** The life zones of a mountain, bottom to top, as students learn them. */
export const ZONES: { from: number; color: string; name: string; note: string }[] = [
  { from: -500, color: '#7fb069', name: 'Plain and farmland', note: 'Warm, people live and farm here.' },
  { from: 500, color: '#3d7a3a', name: 'Forest', note: 'Trees grow well; it gets cooler as you climb.' },
  { from: 1800, color: '#a3a05a', name: 'High meadow', note: 'Too cold for big trees: grass and flowers.' },
  { from: 2700, color: '#8a7563', name: 'Bare rock', note: 'Strong wind and cold: almost nothing grows.' },
  { from: 3800, color: '#f2f5f8', name: 'Snow and ice', note: 'Snow can stay here all year.' },
];

/** Stops the idle globe spin (see MapView) so a camera move started by a tool is not taken back. */
export function stopSpin<M>(map: M): M {
  (map as unknown as { fire: (t: string) => void }).fire('gs-stopspin');
  return map;
}
