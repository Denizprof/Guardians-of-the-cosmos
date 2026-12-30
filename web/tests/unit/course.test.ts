import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { capitalQuestion, TURKEY_QUIZ } from '../../src/geo/course';

describe('quiz modes', () => {
  it('asks for a capital with four different answers, the right one among them', () => {
    const countries = JSON.parse(fs.readFileSync('public/data/countries.json', 'utf8')).features.map((f: GeoJSON.Feature) => f.properties);
    for (let i = 0; i < 30; i++) {
      const q = capitalQuestion(countries, 'tr');
      expect(new Set(q.options).size).toBe(4);
      expect(q.options).toContain(q.answer);
      expect(['Kudüs', 'Ramallah']).not.toContain(q.capital);
    }
  });
  it('has enough places in Türkiye for a round, all inside the country', () => {
    expect(TURKEY_QUIZ.length).toBeGreaterThanOrEqual(12);
    for (const q of TURKEY_QUIZ) { expect(q.lat).toBeGreaterThan(35); expect(q.lat).toBeLessThan(43); expect(q.lon).toBeGreaterThan(25); expect(q.lon).toBeLessThan(45); }
  });
});
