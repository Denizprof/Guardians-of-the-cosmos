import { describe, expect, it, afterEach } from 'vitest';
import provinces from '../../public/data/tr-provinces.json';
import { inProvince, turkeyQuakes, type Province } from '../../src/turkey';
import { readHash } from '../../src/app/readHash';
import type { ContextEvent } from '../../src/types';

const all = provinces.features as unknown as Province[];
const by = (n: string) => all.find((p) => p.properties.name === n)!;
const ev = (id: string, lat: number, lon: number, date: string): ContextEvent => ({ id, title: id, category: 'earthquake', date, lat, lon, source: 's', url: 'u' });

describe('provinces', () => {
  it('has all 81, by plate code', () => {
    expect(all.map((p) => p.properties.plate)).toEqual(Array.from({ length: 81 }, (_, i) => i + 1));
  });
  it('knows which province a point is in', () => {
    expect(inProvince(by('Ankara'), 39.93, 32.85)).toBe(true);
    expect(inProvince(by('Konya'), 39.93, 32.85)).toBe(false);
    expect(inProvince(by('İstanbul'), 41.02, 28.95)).toBe(true);
  });
  it('keeps an offshore quake the list names as Turkish', () => {
    expect(turkeyQuakes([{ ...ev('sea', 40.9, 28.0, '1912-08-09'), title: 'M 7.0 - Sea of Marmara, Turkey' }], all)).toHaveLength(1);
  });
  it('keeps the earthquakes of Türkiye, oldest first', () => {
    const list = [ev('izmit', 40.76, 29.97, '1999-08-17'), ev('erz', 39.8, 39.5, '1939-12-26'), ev('japan', 38, 142, '2011-03-11')];
    expect(turkeyQuakes(list, all).map((e) => e.id)).toEqual(['erz', 'izmit']);
  });
});

describe('a shared place link', () => {
  afterEach(() => { window.location.hash = ''; });
  it('carries the point', () => {
    window.location.hash = '#/p/40.7700,29.9200';
    expect(readHash().place).toEqual({ lat: 40.77, lon: 29.92 });
  });
  it('ignores a broken one', () => {
    window.location.hash = '#/p/999,29';
    expect(readHash().place).toBeNull();
  });
});
