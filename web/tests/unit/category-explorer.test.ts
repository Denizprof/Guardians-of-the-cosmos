import { describe, expect, it } from 'vitest';
import { eventsOfType, matches } from '../../src/components/CategoryExplorer';
import { MAARIF } from '../../src/content/maarif';
import type { ContextEvent } from '../../src/types';

const ev = (id: string, category: ContextEvent['category'], date: string, title = id): ContextEvent => ({ id, title, category, date, lon: 0, lat: 0, source: 'test', url: '' });

describe('category explorer', () => {
  it('keeps one type, removes duplicates and sorts newest first', () => {
    const out = eventsOfType('earthquake', [ev('a', 'earthquake', '2020-01-01'), ev('f', 'flood', '2024-01-01')], [ev('a', 'earthquake', '2020-01-01'), ev('b', 'earthquake', '2023-05-01')]);
    expect(out.map((e) => e.id)).toEqual(['b', 'a']);
  });
  it('searches ignoring case, accents and the Turkish dotless i', () => {
    const e = ev('x', 'earthquake', '2023-02-06', 'M 7.8 - Pazarcık, Türkiye');
    expect(matches(e, 'turkiye')).toBe(true);
    expect(matches(e, 'PAZARCIK 2023')).toBe(true);
    expect(matches(e, 'chile')).toBe(false);
    expect(matches(e, '  ')).toBe(true);
    expect(matches(ev('y', 'earthquake', '1999-11-12', 'M 7.2 - Düzce, Turkey'), 'Türkiye')).toBe(true);
  });
  it('has a bilingual Maarif activity for all five investigation types', () => {
    for (const c of ['earthquake', 'flood', 'volcano', 'deforestation', 'wildfire'] as const) {
      const a = MAARIF[c]!;
      expect(a.steps.length).toBeGreaterThanOrEqual(3);
      expect(a.courses.some((x) => x.level.en === 'University')).toBe(true);
      expect(a.courses.some((x) => x.level.en === 'High school')).toBe(true);
      for (const x of [a.question, ...a.steps]) expect(x.tr.length && x.en.length).toBeTruthy();
    }
  });
});
