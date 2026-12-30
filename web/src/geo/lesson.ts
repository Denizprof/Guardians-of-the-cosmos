// What the geography-class tools compute. No drawing here.
const RAD = Math.PI / 180;
export interface Sun { lat: number; lon: number }

/** The point of the globe that has the sun straight overhead (good to about half a degree). */
export function sunPosition(d: Date): Sun {
  const day = (d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5;
  const b = (2 * Math.PI * (day - 81)) / 365;
  const lat = Math.asin(Math.sin(23.44 * RAD) * Math.sin((2 * Math.PI * (day - 81)) / 365.24)) / RAD;
  const eot = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b); // minutes
  const hours = d.getUTCHours() + d.getUTCMinutes() / 60 + eot / 60;
  return { lat, lon: ((((12 - hours) * 15 + 540) % 360) + 360) % 360 - 180 };
}

export const isNight = (lat: number, lon: number, sun: Sun): boolean =>
  Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) + Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD) < 0;

/** The dark half: cut in strips of 30° so that the globe can fill each one. */
export function nightPolygon(sun: Sun): GeoJSON.MultiPolygon {
  const dec = (Math.abs(sun.lat) < 0.1 ? (sun.lat < 0 ? -0.1 : 0.1) : sun.lat) * RAD;
  const edge = (lon: number) => Math.atan(-Math.cos((lon - sun.lon) * RAD) / Math.tan(dec)) / RAD;
  const pole = dec > 0 ? -89.9 : 89.9;
  const strips: GeoJSON.Position[][][] = [];
  for (let w = -180; w < 180; w += 30) {
    const top: GeoJSON.Position[] = [];
    for (let lon = w; lon <= w + 30; lon += 2) top.push([lon, edge(lon)]);
    const bottom: GeoJSON.Position[] = [];
    for (let lon = w + 30; lon >= w; lon -= 2) bottom.push([lon, pole]);
    strips.push([[...top, ...bottom, top[0]]]);
  }
  return { type: 'MultiPolygon', coordinates: strips };
}

const along = (from: number, to: number, f: (v: number) => GeoJSON.Position): GeoJSON.Position[] => {
  const out: GeoJSON.Position[] = [];
  for (let v = from; v <= to; v += 2) out.push(f(v));
  return out;
};
const line = (coordinates: GeoJSON.Position[], name = ''): GeoJSON.Feature => ({ type: 'Feature', properties: { name }, geometry: { type: 'LineString', coordinates } });
export const parallel = (lat: number, name = ''): GeoJSON.Feature => line(along(-180, 180, (lon) => [lon, lat]), name);

export const graticule = (): GeoJSON.FeatureCollection => ({
  type: 'FeatureCollection',
  features: [
    ...[-60, -30, 0, 30, 60].map((lat) => parallel(lat)),
    ...Array.from({ length: 24 }, (_, i) => -180 + i * 15).map((lon) => line(along(-84, 84, (lat) => [lon, lat]))),
  ],
});

export const SPECIAL_LINES: { lat: number; en: string; tr: string }[] = [
  { lat: 66.56, en: 'Arctic Circle', tr: 'Kuzey Kutup Dairesi' },
  { lat: 23.44, en: 'Tropic of Cancer', tr: 'Yengeç Dönencesi' },
  { lat: 0, en: 'Equator', tr: 'Ekvator' },
  { lat: -23.44, en: 'Tropic of Capricorn', tr: 'Oğlak Dönencesi' },
  { lat: -66.56, en: 'Antarctic Circle', tr: 'Güney Kutup Dairesi' },
];

export interface Climate { temp: number[]; rain: number[] }
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Monthly means of 2001–2025 from NASA POWER: °C, and mm of rain and snow in the month. */
export async function fetchClimate(lat: number, lon: number, signal?: AbortSignal): Promise<Climate> {
  const r = await fetch(`https://power.larc.nasa.gov/api/temporal/climatology/point?parameters=T2M,PRECTOTCORR&community=AG&longitude=${lon.toFixed(2)}&latitude=${lat.toFixed(2)}&format=JSON`, { signal });
  if (!r.ok) throw new Error(`climate ${r.status}`);
  const p = (await r.json()).properties?.parameter;
  const read = (k: string) => MONTHS.map((m) => { const v = p?.[k]?.[m]; if (typeof v !== 'number' || v <= -900) throw new Error('climate: no values'); return v; });
  return { temp: read('T2M'), rain: read('PRECTOTCORR').map((v, i) => Math.round(v * DAYS[i])) };
}

export interface Question { en: string; tr: string; lat: number; lon: number }
const q = (en: string, tr: string, lat: number, lon: number): Question => ({ en, tr, lat, lon });
export const QUIZ: Question[] = [
  q('Ankara', 'Ankara', 39.93, 32.86), q('Mount Ağrı', 'Ağrı Dağı', 39.70, 44.30), q('Lake Van', 'Van Gölü', 38.63, 42.90),
  q('the mouth of the Kızılırmak river', 'Kızılırmak’ın denize döküldüğü yer', 41.73, 35.95), q('the Bosphorus', 'İstanbul Boğazı', 41.11, 29.06),
  q('Mount Everest', 'Everest Dağı', 27.99, 86.93), q('the mouth of the Nile', 'Nil’in denize döküldüğü yer', 31.4, 31.0),
  q('the Strait of Gibraltar', 'Cebelitarık Boğazı', 35.97, -5.6), q('the Panama Canal', 'Panama Kanalı', 9.08, -79.68),
  q('Tokyo', 'Tokyo', 35.68, 139.69), q('Cairo', 'Kahire', 30.04, 31.24), q('Brasília', 'Brasília', -15.79, -47.88),
  q('Canberra', 'Canberra', -35.28, 149.13), q('the Caspian Sea', 'Hazar Denizi', 41.7, 50.6), q('Madagascar', 'Madagaskar', -19.4, 46.7),
  q('Iceland', 'İzlanda', 64.9, -18.6), q('the Grand Canyon', 'Büyük Kanyon', 36.1, -112.1), q('Lake Baikal', 'Baykal Gölü', 53.5, 108.2),
];

export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 + Math.cos(lat1 * RAD) * Math.cos(lat2 * RAD) * Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}
/** 100 within 50 km, nothing from 2000 km. */
export const points = (km: number): number => Math.round(100 * Math.max(0, Math.min(1, (2000 - km) / 1950)));

/** The time zone the longitude gives (15° for each hour). Countries often choose another. */
export function zoneTime(lon: number, now: Date): { offset: number; time: string } {
  const offset = Math.round(lon / 15) || 0;
  return { offset, time: new Date(now.getTime() + offset * 36e5).toISOString().slice(11, 16) };
}
