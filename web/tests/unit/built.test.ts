import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { chunkOf, chunksOf, standing, yearRule } from '../../src/map/city/built';

describe('buildings follow the year', () => {
  it('shows a building only once its ground was built up', () => {
    expect(standing(0, 2010)).toBe(false); // not built up by 2015
    expect(standing(1, 1985)).toBe(true); // already there in 1985
    expect(standing(16, 1999)).toBe(false);
    expect(standing(16, 2000)).toBe(true);
  });
  it('knows nothing before 1985, and shows today’s city after 2015 or with no year chosen', () => {
    expect(yearRule(1974)).toBe('before');
    expect(yearRule(1985)).toBe(1985);
    expect(yearRule(2015)).toBe(2015);
    expect(yearRule(2016)).toBeNull();
    expect(yearRule(null)).toBeNull();
  });
  it('finds the data piece of a place, and every piece a tile touches', () => {
    expect(chunkOf(28.89, 40.99)).toBe('57_81');
    expect(chunksOf(28.99, 40.99, 29.01, 41.01).sort()).toEqual(['57_81', '57_82', '58_81', '58_82']);
    const index = JSON.parse(fs.readFileSync('public/data/built/index.json', 'utf8')) as string[];
    expect(index).toContain('57_81'); // İstanbul
    for (const key of index) expect(fs.existsSync(`public/data/built/${key}.png`)).toBe(true);
  });
});
