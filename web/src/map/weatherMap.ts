// The weather map: NASA's rain measured from space, and the temperature and wind now over big cities.
import type { TileOverlay } from './overlays';
import { fetchMetNorway } from './placeData';

export interface City { name: string; lat: number; lon: number; /** 0 is shown first where labels collide */ rank: number }
export interface CityWeather extends City { temp: number; wind: number }

const list = (rank: number, s: string): City[] => s.split(';').map((c) => { const [name, lat, lon] = c.split(','); return { name: name.trim(), lat: +lat, lon: +lon, rank }; });
export const CITIES: City[] = [
  ...list(0, 'İstanbul,41.01,28.98;London,51.51,-0.13;New York,40.71,-74.01;Tokyo,35.68,139.69;Cairo,30.04,31.24;São Paulo,-23.55,-46.63;Sydney,-33.87,151.21;Delhi,28.61,77.21;Moscow,55.76,37.62;Nairobi,-1.29,36.82'),
  ...list(1, 'Beijing,39.90,116.40;Los Angeles,34.05,-118.24;Mexico City,19.43,-99.13;Buenos Aires,-34.60,-58.38;Lima,-12.05,-77.04;Lagos,6.52,3.38;Johannesburg,-26.20,28.05;Madrid,40.42,-3.70;Berlin,52.52,13.41;Tehran,35.69,51.39;Riyadh,24.71,46.68;Mumbai,19.08,72.88;Bangkok,13.76,100.50;Jakarta,-6.21,106.85;Chicago,41.88,-87.63;Toronto,43.65,-79.38'),
  ...list(2, 'Ankara,39.93,32.86;Vancouver,49.28,-123.12;Anchorage,61.22,-149.90;Bogotá,4.71,-74.07;Santiago,-33.45,-70.67;Casablanca,33.57,-7.59;Algiers,36.75,3.06;Kinshasa,-4.32,15.31;Paris,48.86,2.35;Rome,41.90,12.50;Oslo,59.91,10.75;Kyiv,50.45,30.52;Tashkent,41.30,69.24;Novosibirsk,55.03,82.92;Seoul,37.57,126.98;Manila,14.60,120.98;Perth,-31.95,115.86;Auckland,-36.85,174.76;Reykjavík,64.15,-21.94'),
  ...list(3, 'İzmir,38.42,27.14;Antalya,36.90,30.70;Adana,37.00,35.32;Trabzon,41.00,39.72;Erzurum,39.90,41.27;Diyarbakır,37.91,40.24;Konya,37.87,32.48;Samsun,41.29,36.33;Van,38.49,43.38;Gaziantep,37.07,37.38'),
];

/** The newest half hour NASA has published (the address without a time). */
export function rainOverlay(): TileOverlay {
  return {
    id: 'weather-rain',
    url: 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/GoogleMapsCompatible_Level6/{z}/{y}/{x}.png',
    tileSize: 256,
    minzoom: 0,
    maxzoom: 6,
    opacity: 0.75,
    attribution: 'IMERG precipitation (NASA GPM) via NASA GIBS',
  };
}

export async function fetchCityWeather(cities: City[], signal?: AbortSignal): Promise<{ source: 'Open-Meteo' | 'MET Norway'; cities: CityWeather[] }> {
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${cities.map((c) => c.lat).join(',')}&longitude=${cities.map((c) => c.lon).join(',')}&current=temperature_2m,wind_speed_10m`;
    const r = await fetch(u, { signal });
    if (!r.ok) throw new Error(`weather ${r.status}`);
    const all = [await r.json()].flat() as { current?: { temperature_2m?: number; wind_speed_10m?: number } }[];
    const out = cities.flatMap((c, i) => { const d = all[i]?.current; return typeof d?.temperature_2m === 'number' ? [{ ...c, temp: d.temperature_2m, wind: d.wind_speed_10m ?? 0 }] : []; });
    if (!out.length) throw new Error('weather: no values');
    return { source: 'Open-Meteo', cities: out };
  } catch (e) {
    if (signal?.aborted) throw e;
  }
  const out: CityWeather[] = [];
  for (let i = 0; i < cities.length; i += 8) { // a few at a time: MET Norway is a free public service
    const got = await Promise.allSettled(cities.slice(i, i + 8).map(async (c) => { const w = await fetchMetNorway(c.lat, c.lon, signal); return { ...c, temp: w.temp, wind: w.wind }; }));
    for (const g of got) if (g.status === 'fulfilled') out.push(g.value);
    signal?.throwIfAborted();
  }
  if (!out.length) throw new Error('weather: nobody answers');
  return { source: 'MET Norway', cities: out };
}

export const label = (name: string, temp: number, wind: number, lang: 'en' | 'tr'): string =>
  `${(lang === 'tr' && TR_NAMES[name]) || name}\n${Math.round(temp) || 0}° · ${Math.round(wind)} ${lang === 'tr' ? 'km/sa' : 'km/h'}`;
const TR_NAMES: Record<string, string> = { London: 'Londra', Cairo: 'Kahire', Sydney: 'Sidney', Delhi: 'Delhi', Moscow: 'Moskova', Beijing: 'Pekin', Tehran: 'Tahran', Riyadh: 'Riyad', Jakarta: 'Cakarta', Algiers: 'Cezayir', Casablanca: 'Kazablanka', Rome: 'Roma', Kyiv: 'Kiev', Tashkent: 'Taşkent', Seoul: 'Seul', Athens: 'Atina' };
