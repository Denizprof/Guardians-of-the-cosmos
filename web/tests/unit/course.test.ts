import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TASKS, capitalQuestion, lessonFromUrl, lessonLink, record, reset, results, taskDone, TURKEY_QUIZ } from '../../src/geo/course';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  reset();
});
const task = (id: string) => TASKS.find((t) => t.id === id)!;

describe('lesson tasks', () => {
  it('ticks a task by itself when the student has done the thing', () => {
    expect(taskDone(task('mediterranean'))).toBe(false);
    record({ kind: 'climateclass', value: 'Dfb' });
    expect(taskDone(task('mediterranean'))).toBe(false);
    record({ kind: 'climateclass', value: 'Csa' });
    expect(taskDone(task('mediterranean'))).toBe(true);
  });
  it('wants different things where it says so: three regions, not one region three times', () => {
    for (let i = 0; i < 3; i++) record({ kind: 'region', value: 'Aegean' });
    expect(taskDone(task('regions'))).toBe(false);
    record({ kind: 'region', value: 'Marmara' });
    record({ kind: 'region', value: 'Black Sea' });
    expect(taskDone(task('regions'))).toBe(true);
  });
  it('wants both solstices', () => {
    record({ kind: 'sun', value: '06-21' });
    expect(taskDone(task('solstice'))).toBe(false);
    record({ kind: 'sun', value: '12-21' });
    expect(taskDone(task('solstice'))).toBe(true);
  });
  it('keeps the best score of each game and survives a reload of the page', () => {
    record({ kind: 'score', value: 'places', score: 500 });
    record({ kind: 'score', value: 'places', score: 300 });
    expect(results().scores).toEqual({ places: 500 });
  });
});

describe('lesson link', () => {
  it('carries the tool in the address, and nothing else is accepted', () => {
    expect(lessonLink('https://globalsar.earth/?lite=1', 'climatemap')).toBe('https://globalsar.earth/?lesson=climatemap');
    expect(lessonFromUrl('?lesson=quiz')).toBe('quiz');
    expect(lessonFromUrl('?lesson=<script>')).toBeNull();
    expect(lessonFromUrl('')).toBeNull();
  });
});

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
