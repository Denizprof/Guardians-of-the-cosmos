import type { ContextEvent } from './types';

export interface Province {
  type: 'Feature';
  properties: { plate: number; name: string; region: string; area: number };
  geometry: { type: 'MultiPolygon'; coordinates: [number, number][][][] };
}

export function inProvince(p: Province, lat: number, lon: number): boolean {
  return p.geometry.coordinates.some(([ring]) => {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i], [xj, yj] = ring[j];
      if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  });
}

/** Earthquakes inside a province, or just offshore and named after Türkiye, oldest first. */
export function turkeyQuakes(events: ContextEvent[], provinces: Province[]): ContextEvent[] {
  return events.filter((e) => /Turkey|Türkiye/.test(e.title) || provinces.some((p) => inProvince(p, e.lat, e.lon))).sort((a, b) => a.date.localeCompare(b.date));
}

let cache: Promise<Province[]> | null = null;
export function loadProvinces(): Promise<Province[]> {
  cache ??= fetch('data/tr-provinces.json')
    .then((r) => { if (!r.ok) throw new Error(`provinces: HTTP ${r.status}`); return r.json(); })
    .then((c) => c.features as Province[])
    .catch((e) => { cache = null; throw e; });
  return cache;
}
