import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { inTurkiye, tileAt, tileLat, tileMetres, TURKIYE } from '../../../src/map/city/constants';
import { CITY_ZOOM, tileKey, wantedTiles, tilesToDrop } from '../../../src/map/city/tilePlan';

const GALATA: [number, number] = [28.974, 41.0256];

describe('which tiles to load', () => {
  it('none outside Türkiye or from far away', () => {
    expect(wantedTiles(2.35, 48.85, 16, 9)).toEqual([]);
    expect(wantedTiles(...GALATA, CITY_ZOOM - 0.01, 9)).toEqual([]);
    expect(wantedTiles(...GALATA, CITY_ZOOM, 9).length).toBeGreaterThan(3);
  });
  it('starts with the tile in the middle of the view, never repeats one and keeps to the limit', async () => {
    const inside = fc.tuple(fc.double({ min: TURKIYE[0], max: TURKIYE[2], noNaN: true }), fc.double({ min: TURKIYE[1], max: TURKIYE[3], noNaN: true }));
    await fc.assert(fc.property(inside, fc.double({ min: CITY_ZOOM, max: 20.5, noNaN: true }), fc.constantFrom(4, 9), ([lon, lat], zoom, most) => {
      const list = wantedTiles(lon, lat, zoom, most), [x, y] = tileAt(lon, lat);
      expect(list[0]).toEqual({ x: Math.floor(x), y: Math.floor(y) });
      expect(list.length).toBeLessThanOrEqual(most);
      expect(new Set(list.map((t) => tileKey(t.x, t.y))).size).toBe(list.length);
    }));
  });
  it('needs fewer tiles close up', () => {
    expect(wantedTiles(...GALATA, 18, 9).length).toBeLessThan(wantedTiles(...GALATA, 15, 9).length);
  });
});

describe('tile sizes', () => {
  it('a tile is about 1.8 km wide in Istanbul and wider in the south', () => {
    const y = (lat: number) => Math.floor(tileAt(30, lat)[1]);
    expect(tileMetres(y(41))).toBeGreaterThan(1830);
    expect(tileMetres(y(41))).toBeLessThan(1860);
    expect(tileMetres(y(36.2))).toBeGreaterThan(tileMetres(y(41)));
    expect(tileLat(y(41))).toBeCloseTo(41, 1);
  });
  it('knows its own country box', () => {
    expect([inTurkiye(...GALATA), inTurkiye(43.4, 38.5), inTurkiye(12.5, 41.9)]).toEqual([true, true, false]);
  });
});

describe('which loaded tiles are let go', () => {
  const wanted = ['100-100', '101-100'];
  it('keeps the tiles just left while they are near: people pan back and forth', () => {
    expect(tilesToDrop([...wanted, '99-100', '102-101'], wanted, 100.5, 100.5, 4)).toEqual([]);
  });
  it('lets go of another city at once, however few tiles there are', () => {
    expect(tilesToDrop(['500-300', ...wanted], wanted, 100.5, 100.5, 9)).toEqual(['500-300']);
  });
  it('lets go of the oldest near ones when there are too many', () => {
    expect(tilesToDrop(['99-99', '99-100', '99-101', '100-99', '100-101', ...wanted], wanted, 100.5, 100.5, 4)).toEqual(['99-99']);
  });
  it('never lets go of a tile that is wanted', () => {
    expect(tilesToDrop(wanted, wanted, 900.5, 900.5, 1)).toEqual([]);
  });
});
