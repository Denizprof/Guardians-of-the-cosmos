import type { ContextEvent } from './types';

export const NEAR_KM = 150;
const R = 6371;
const rad = (d: number) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

/** The recorded events around a place, newest first, each once. */
export function eventsNear(events: ContextEvent[], lat: number, lon: number, km = NEAR_KM): { event: ContextEvent; km: number }[] {
  const seen = new Set<string>();
  const out: { event: ContextEvent; km: number }[] = [];
  for (const event of events) {
    if (seen.has(event.id)) continue;
    const d = distanceKm(lat, lon, event.lat, event.lon);
    if (d > km) continue;
    seen.add(event.id);
    out.push({ event, km: d });
  }
  return out.sort((a, b) => b.event.date.localeCompare(a.event.date));
}
