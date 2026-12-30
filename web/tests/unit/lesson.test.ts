import fs from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { QUIZ, distanceKm, fetchClimate, graticule, isNight, nightPolygon, points, sunPosition, zoneTime } from '../../src/geo/lesson';

const at = (s: string) => new Date(s);
afterEach(() => vi.unstubAllGlobals());

describe('day and night', () => {
  it('puts the sun over the tropics at the solstices and over the equator at the equinox', () => {
    expect(sunPosition(at('2026-06-21T12:00:00Z')).lat).toBeCloseTo(23.4, 0);
    expect(sunPosition(at('2026-12-21T12:00:00Z')).lat).toBeCloseTo(-23.4, 0);
    expect(Math.abs(sunPosition(at('2026-03-20T12:00:00Z')).lat)).toBeLessThan(0.6);
  });
  it('has the sun near the meridian of Greenwich at 12:00 UTC, over 90° W at 18:00', () => {
    expect(Math.abs(sunPosition(at('2026-03-20T12:00:00Z')).lon)).toBeLessThan(3);
    expect(sunPosition(at('2026-03-20T18:00:00Z')).lon).toBeCloseTo(-90, -1);
  });
  it('keeps the north pole lit and the south pole dark in June', () => {
    const sun = sunPosition(at('2026-06-21T12:00:00Z'));
    expect(isNight(89, 0, sun)).toBe(false);
    expect(isNight(-89, 0, sun)).toBe(true);
    expect(isNight(39.9, 32.9, sunPosition(at('2026-06-21T23:00:00Z')))).toBe(true);
  });
  it('draws the night down to the dark pole', () => {
    const lats = nightPolygon(sunPosition(at('2026-06-21T12:00:00Z'))).coordinates.flat(3).filter((_, i) => i % 2 === 1);
    expect(Math.min(...lats)).toBeLessThan(-89);
  });
});

describe('grid, climate, quiz', () => {
  it('has a line every 30° of latitude and 15° of longitude', () => expect(graticule().features).toHaveLength(5 + 24));
  it('turns NASA values into monthly temperature and rain', async () => {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ properties: { parameter: { T2M: Object.fromEntries(months.map((m, i) => [m, i])), PRECTOTCORR: Object.fromEntries(months.map((m) => [m, 1])) } } })));
    const c = await fetchClimate(39.9, 32.9);
    expect(c.temp[11]).toBe(11);
    expect(c.rain[0]).toBe(31);
    expect(c.rain[1]).toBe(28);
  });
  it('rejects a place without values', async () => {
    vi.stubGlobal('fetch', async () => new Response('{}'));
    await expect(fetchClimate(0, 0)).rejects.toThrow();
  });
  it('scores a guess by its distance', () => {
    expect(distanceKm(41.01, 28.98, 39.93, 32.86)).toBeCloseTo(350, -1);
    expect(points(0)).toBe(100);
    expect(points(5000)).toBe(0);
    expect(points(500)).toBeGreaterThan(points(1000));
    expect(new Set(QUIZ.map((q) => q.tr)).size).toBe(QUIZ.length);
  });
  it('gives the zone by longitude', () => {
    expect(zoneTime(32.86, at('2026-01-01T12:00:00Z'))).toEqual({ offset: 2, time: '14:00' });
    expect(zoneTime(-74, at('2026-01-01T02:00:00Z'))).toEqual({ offset: -5, time: '21:00' });
  });
  it('ships the plate boundaries', () => expect(JSON.parse(fs.readFileSync('public/data/plates.json', 'utf8')).features.length).toBeGreaterThan(200));
});
