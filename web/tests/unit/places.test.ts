// Catalog titles, places and countries in Turkish (src/i18n/places.ts), thousands grouping, and the land check
// that decides how close the camera goes to a reported event (src/map/land.ts).
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { groupDigits, placeName, translate } from '../../src/i18n';
import { inPolygons } from '../../src/map/land';

const tr = (s: string) => translate(s, 'tr');

describe('catalog titles in Turkish', () => {
  it.each([
    ['M 6.4 - 30 km WSW of Lata, Solomon Islands', 'M 6.4 · Lata, Solomon Adaları (30 km batı-güneybatısı)'],
    ['M 6.4 - southeast of Easter Island', 'M 6.4 · Paskalya Adası yakını (güneydoğu)'],
    ['M 7.0 - Acapulco, Mexico', 'M 7.0 · Acapulco, Meksika'],
    ['M 7.7 - Sea of Okhotsk', 'M 7.7 · Okhotsk Denizi'],
    ['M 7.8 - central Turkey', 'M 7.8 · Orta Türkiye'],
    ['M 8.1 - off the east coast of Honshu, Japan', 'M 8.1 · Honshu, Japonya, doğu kıyısı açıkları'],
    ['Flood in Philippines (GDACS ORANGE alert)', 'Sel, Filipinler (GDACS turuncu uyarı)'],
    ['Flood in Italy 1103839', 'Sel, İtalya 1103839'],
    ['Wildfire in Australia 1033026', 'Orman yangını, Avustralya 1033026'],
    ['Tsunami after M 7 earthquake, 2021 — S. Mexico', 'Tsunami, 2021 · S. Mexico (M 7 depremden sonra)'],
    ['Hekla eruption 1980 — Iceland', 'Hekla patlaması, 1980 · İzlanda'],
    ['Titan Ridge Volcano, Papua New Guinea', 'Titan Ridge Yanardağı, Papua Yeni Gine'],
    ['Landslide — Guangdong', 'Heyelan · Guangdong'],
  ])('%s', (en, out) => {
    expect(tr(en)).toBe(out);
    expect(translate(en, 'en')).toBe(en);
  });
  it('leaves ordinary sentences alone', () => {
    for (const s of ['No flood data found for this year', 'Flood', 'Wildfire']) expect(tr(s)).not.toMatch(/^Sel, /);
    expect(tr('Some text with no rule')).toBe('Some text with no rule');
  });
  it('knows most earthquakes the app ships', () => {
    const events = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/data/catalogs/usgs-earthquakes.json'), 'utf8')).events as { title: string }[];
    expect(events.filter((e) => tr(e.title) === e.title)).toEqual([]);
    expect(events.filter((e) => /\b(Japan|Turkey|Russia|Indonesia|Chile|Greece|Philippines)$/.test(tr(e.title)))).toEqual([]);
  });
});

describe('catalog notes in Turkish', () => {
  it('has no English sentence left in the notes of the shipped catalogs', () => {
    const left = new Set<string>();
    for (const f of ['usgs-earthquakes', 'noaa-tsunamis', 'noaa-volcanoes', 'gdacs-floods', 'firms-fires']) {
      const events = JSON.parse(fs.readFileSync(path.resolve(__dirname, `../../public/data/catalogs/${f}.json`), 'utf8')).events as { notes?: string }[];
      for (const e of events) if (e.notes && /\b(not|the|observation|Reported|level|event)\b/.test(tr(e.notes))) left.add(`${f}: ${tr(e.notes)}`);
    }
    expect([...left].slice(0, 5)).toEqual([]);
  });
  it('no place name in the earthquake catalog has a lost letter', () => {
    const s = fs.readFileSync(path.resolve(__dirname, '../../public/data/catalogs/usgs-earthquakes.json'), 'utf8');
    expect(s.match(/"title": ?"[^"]*\w\?\w[^"]*"/g)).toBeNull();
  });
});

describe('countries, today and in old borders', () => {
  it.each([['Germany', 'Almanya'], ['USSR', 'SSCB'], ['Ottoman Empire', 'Osmanlı İmparatorluğu'], ['Angola (Portugal)', 'Angola (Portekiz)'], ['Republic of Turkey', 'Türkiye'], ['Sokotra Kingdom', 'Sokotra Kingdom']])('%s', (en, out) => {
    expect(placeName(en, 'tr')).toBe(out);
    expect(placeName(en, 'en')).toBe(en);
  });
});

describe('thousands', () => {
  it('are grouped with a space in Turkish, and coordinates, lists and decimals stay as they are', () => {
    expect(tr('Camera height: 25,839 km')).toBe('Kamera yüksekliği: 25\u00a0839 km');
    expect(tr('1,234,567')).toBe('1\u00a0234\u00a0567');
    for (const s of ['41.0, 29.0', '6.4', '1,5', '12,3456', '2026-11-09']) expect(groupDigits(s)).toBe(s);
  });
});

describe('land or sea', () => {
  const square: [number, number][] = [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]];
  const hole: [number, number][] = [[4, 4], [6, 4], [6, 6], [4, 6], [4, 4]];
  it('is land inside an outline and sea outside it or in a hole', () => {
    expect(inPolygons(2, 2, [[square, hole]])).toBe(true);
    expect(inPolygons(5, 5, [[square, hole]])).toBe(false);
    expect(inPolygons(20, 2, [[square, hole]])).toBe(false);
  });
  it('agrees with the shipped map', () => {
    const fc = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../public/data/countries-110m.json'), 'utf8')) as GeoJSON.FeatureCollection;
    const ps = fc.features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : (f.geometry as GeoJSON.MultiPolygon).coordinates)) as [number, number][][][];
    expect(inPolygons(32.85, 39.93, ps)).toBe(true); // Ankara
    expect(inPolygons(165.56, -10.87, ps)).toBe(false); // west of Lata
    expect(inPolygons(-30, 0, ps)).toBe(false); // Atlantic
  });
});
