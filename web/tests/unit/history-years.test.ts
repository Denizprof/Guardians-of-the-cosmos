import { describe, expect, it } from 'vitest';
import { HISTORY_IMAGE_FIRST } from '../../src/components/HistoryTimeline';
import { GSAR_GRADE, STYLE, gradeBase } from '../../src/map/style';

/** What a year on the slider looks like: without a photo of that year it must not look like today. */
const paints = (past: boolean) => {
  const set: Record<string, Record<string, unknown>> = {};
  gradeBase({ getLayer: () => ({}), setPaintProperty: (l: string, k: string, v: unknown) => { (set[l] ??= {})[k] = v; } } as never, past);
  return set;
};

describe('the years on the slider', () => {
  it('start the photos at 2018: the 2017 world mosaic of the provider is largely blank', () => {
    expect(HISTORY_IMAGE_FIRST).toBe(2018);
  });
  it('show a year without a photo in black and white, on every picture layer', () => {
    const set = paints(true);
    const pictures = STYLE.layers.filter((l) => l.type === 'raster').map((l) => l.id);
    expect(Object.keys(set).sort()).toEqual(pictures.sort());
    for (const id of pictures) expect(set[id]['raster-saturation']).toBe(-1);
  });
  it('give the colours back afterwards', () => {
    const set = paints(false);
    expect(set.satellite['raster-saturation']).toBe(GSAR_GRADE['raster-saturation']);
    expect(set['satellite-hires']['raster-saturation']).toBe(0);
  });
});
