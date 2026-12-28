import { describe, expect, it } from 'vitest';
import { historyOverlay } from '../../src/components/HistoryTimeline';
import { STYLE, gradeBase } from '../../src/map/style';
import { PHOTO_FIRST, SHARP_FIRST, lookOf, mergePhotos, oldTileRequests, photoYears } from '../../src/map/oldEarth';

/** What a year on the slider looks like: an old year shows an old picture, and never today's as if it were old. */
const paints = (look: Parameters<typeof gradeBase>[1]) => {
  const paint: Record<string, Record<string, unknown>> = {};
  const shown: Record<string, unknown> = {};
  gradeBase({
    getLayer: () => ({}),
    setPaintProperty: (l: string, k: string, v: unknown) => { (paint[l] ??= {})[k] = v; },
    setLayoutProperty: (l: string, _k: string, v: unknown) => { shown[l] = v; },
  } as never, look);
  return { paint, shown };
};

describe('the picture of each year on the slider', () => {
  it('is an old-style map while there is no worldwide satellite picture to show', () => {
    expect(PHOTO_FIRST).toBe(1984);
    for (const y of [1900, 1950, 1983]) { expect(lookOf(y)).toBe('map'); expect(photoYears(y)).toBeNull(); expect(historyOverlay(y)).toBeNull(); }
  });
  it('is the nearest Landsat set from 1984 to 2001, and says when the photos were taken', () => {
    expect(photoYears(1984)).toEqual([1984, 1986]);
    expect(photoYears(1987)).toEqual([1984, 1986]);
    expect(photoYears(1988)).toEqual([1989, 1991]);
    expect(photoYears(1995)).toEqual([1989, 1991]);
    expect(photoYears(1996)).toEqual([1999, 2001]);
    expect(photoYears(2001)).toEqual([1999, 2001]);
  });
  it('is a picture of that very year from 2002 on', () => {
    for (let y = 2002; y <= 2025; y++) { expect(photoYears(y)).toEqual([y, y]); expect(historyOverlay(y)!.url).toContain(String(y)); }
    expect(lookOf(2017)).toBe('modis');
    expect(SHARP_FIRST).toBe(2018);
    expect(lookOf(2018)).toBe('sharp');
    expect(lookOf(null)).toBe('now');
  });
  it('asks NASA for the three years of a Landsat set, the one with the fewest holes first', () => {
    const { urls, pick } = oldTileRequests('oldearth://landsat/1985/6/24/37')!;
    expect(pick).toBe('first');
    // the service names each yearly picture after the December before it
    expect(urls.map((u) => /default\/(\d{4}-\d\d-\d\d)\//.exec(u)![1])).toEqual(['1985-12-01', '1984-12-01', '1983-12-01']);
    expect(urls[0]).toMatch(/GoogleMapsCompatible_Level12\/6\/24\/37\.jpe?g$/);
  });
  it('asks for three summer weeks of a MODIS year, and refuses any other address', () => {
    const { urls, pick } = oldTileRequests('oldearth://modis/2005/3/2/4')!;
    expect(pick).toBe('middle');
    expect(urls).toHaveLength(3);
    for (const u of urls) expect(u).toContain('/default/2005-');
    for (const bad of ['oldearth://modis/2005/3/2', 'oldearth://modis/1990/3/2/4', 'oldearth://landsat/1985/3/9/4', 'https://x/1']) expect(oldTileRequests(bad)).toBeNull();
  });
});

describe('merging the pictures of one tile', () => {
  const px = (...v: number[][]) => new Uint8ClampedArray(v.flatMap((g) => [g[0], g[0], g[0], 255]));
  it('fills the gaps of the first picture from the others, and leaves a gap in all of them see-through', () => {
    const out = mergePhotos([px([0], [90], [0]), px([50], [60], [3])], 'first');
    expect([...out]).toEqual([50, 50, 50, 255, 90, 90, 90, 255, 0, 0, 0, 0]);
  });
  it('takes the middle one of three weeks, so a cloud in one week goes away', () => {
    expect([...mergePhotos([px([240]), px([60]), px([70])], 'middle')].slice(0, 4)).toEqual([70, 70, 70, 255]);
    expect([...mergePhotos([px([240]), px([60]), px([0])], 'middle')].slice(0, 4)).toEqual([60, 60, 60, 255]);
  });
});

describe('the globe under an old picture', () => {
  it('never shows today in colour, nor today\'s close-ups and roads', () => {
    for (const look of ['map', 'landsat', 'modis'] as const) {
      const { paint, shown } = paints(look);
      expect(paint.satellite['raster-saturation']).toBe(-1);
      expect(paint['satellite-base']['raster-saturation']).toBe(-1);
      expect(shown['satellite-hires']).toBe('none');
      expect(shown['road-major']).toBe('none');
    }
  });
  it('is drawn on paper for the years without a photo', () => {
    expect(paints('map').paint.background['background-color']).not.toBe(paints('now').paint.background['background-color']);
  });
  it('comes back exactly as the style defines it', () => {
    const { paint, shown } = paints('now');
    for (const id of ['satellite-base', 'satellite', 'background']) {
      const own = STYLE.layers.find((l) => l.id === id)!.paint as Record<string, unknown>;
      for (const [k, v] of Object.entries(paint[id])) expect(v, `${id} ${k}`).toEqual(own[k] ?? (k === 'raster-opacity' ? 1 : undefined));
    }
    expect(shown['satellite-hires']).toBe('visible');
    expect(shown['ocean-under']).toBe('none');
    expect(shown['ocean-over']).toBe('none');
  });
});
