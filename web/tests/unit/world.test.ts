import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { centroid, climateCode, climateName, languageName, moveShape } from '../../src/geo/world';
import { distanceKm } from '../../src/geo/lesson';

const data = (n: string) => JSON.parse(fs.readFileSync(`public/data/${n}`, 'utf8'));
const square: GeoJSON.Polygon = { type: 'Polygon', coordinates: [[[0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]] };
const side = (g: GeoJSON.Polygon, i: number) => { const r = g.coordinates[0]; return distanceKm(r[i][1], r[i][0], r[i + 1][1], r[i + 1][0]); };

describe('true size', () => {
  it('keeps every distance when a shape is moved, so only the drawing changes', () => {
    const to = moveShape(square, [5, 5], [40, 65]) as GeoJSON.Polygon;
    for (let i = 0; i < 4; i++) expect(side(to, i)).toBeCloseTo(side(square, i), 3);
    const c = centroid(to);
    expect(c[0]).toBeCloseTo(40, 0);
    expect(c[1]).toBeCloseTo(65, 0);
  });
  it('does not wrap a shape around the globe at the date line', () => {
    const to = moveShape(square, [5, 5], [179, 0]) as GeoJSON.Polygon;
    const lons = to.coordinates[0].map((p) => p[0]);
    expect(Math.max(...lons) - Math.min(...lons)).toBeLessThan(12);
  });
});

describe('climate zones and countries', () => {
  it('reads the class back from its colour, also when the browser shifts it a little', () => {
    expect(climateCode(255, 255, 0)).toBe('Csa');
    expect(climateCode(254, 254, 1)).toBe('Csa');
    expect(climateCode(10, 20, 30)).toBeNull();
  });
  it('names a class in both languages', () => {
    expect(climateName('Csa', 'tr')).toBe('Akdeniz iklimi: kışı ılık, yazı kurak ve sıcak');
    expect(climateName('Dfc', 'en')).toContain('Continental');
    expect(climateName('BWh', 'tr')).toContain('çöl');
  });
  it('names a language, falling back to the English name', () => {
    expect(languageName(['tur', 'Turkish'], 'tr')).toBe('Türkçe');
    expect(languageName(['xxx', 'Some Tongue'], 'tr')).toBe('Some Tongue');
  });
  it('ships Turkey with capital, area, neighbours and Turkish names', () => {
    const tr = data('countries.json').features.find((f: GeoJSON.Feature) => f.properties!.c === 'TUR').properties;
    expect(tr.tr).toBe('Türkiye');
    expect(tr.cap).toEqual(['Ankara', 'Ankara']);
    expect(tr.n).toContain('GRC');
    expect(tr.area).toBeGreaterThan(700000);
  });
  it('ships rivers, lakes and peaks, the Kızılırmak among them', () => {
    const names = data('landforms.json').features.map((f: GeoJSON.Feature) => f.properties!.tr);
    expect(names.some((n: string) => n.includes('Kızılırmak'))).toBe(true);
    expect(names).toEqual(expect.arrayContaining(['Fırat', 'Dicle', 'Büyük Menderes', 'Van Gölü', 'Tuz Gölü', 'Ağrı Dağı 5137 m']));
    expect(names.filter((n: string) => /[?\uFFFD]/.test(n))).toEqual([]);
    expect(names.some((n: string) => n.includes('Van'))).toBe(true);
  });
});
