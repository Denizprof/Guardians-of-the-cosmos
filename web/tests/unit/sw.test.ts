import fs from 'node:fs';
import vm from 'node:vm';
import { describe, expect, it } from 'vitest';
import { slowNetwork } from '../../src/app/perf';

const self = { addEventListener: () => {}, location: { origin: 'https://globalsar.earth' } } as Record<string, unknown>;
vm.runInNewContext(fs.readFileSync('public/sw.js', 'utf8'), { self, URL });
const how = self.strategy as (url: string, navigate: boolean) => string;

describe('what is kept for a weak connection', () => {
  it('asks the network first for the page, so a new version arrives, and falls back to the copy', () => {
    expect(how('https://globalsar.earth/?lite=1', true)).toBe('network-first');
  });
  it('keeps hashed program files and map pictures', () => {
    expect(how('https://globalsar.earth/assets/index-abc.js', false)).toBe('cache-first');
    expect(how('https://tiles.maps.eox.at/wmts/1.0.0/a/default/g/1/0/0.jpg', false)).toBe('cache-first');
    expect(how('https://tiles.openfreemap.org/fonts/x/0-255.pbf', false)).toBe('cache-first');
  });
  it('shows the kept data at once and renews it behind', () => {
    expect(how('https://globalsar.earth/data/countries.json', false)).toBe('stale-while-revalidate');
  });
  it('never keeps weather, searches or other services: old answers would mislead', () => {
    expect(how('https://api.open-meteo.com/v1/forecast?x=1', false)).toBe('network');
    expect(how('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/IMERG_Precipitation_Rate_30min/default/GoogleMapsCompatible_Level6/1/0/0.png', false)).toBe('network');
  });
  it('turns light mode on for 2G, 3G and data saving', () => {
    expect(slowNetwork({ effectiveType: '3g' })).toBe(true);
    expect(slowNetwork({ saveData: true })).toBe(true);
    expect(slowNetwork({ effectiveType: '4g' })).toBe(false);
    expect(slowNetwork(undefined)).toBe(false);
  });
});
