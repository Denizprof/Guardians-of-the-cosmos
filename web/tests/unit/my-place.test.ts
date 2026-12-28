import { describe, expect, it } from 'vitest';
import { eventsNear } from '../../src/nearby';
import { TURKEY_SECTIONS, TURKEY_FACTS, MORE_PLACES } from '../../src/data/turkeyInfo';
import { translate } from '../../src/i18n';
import type { ContextEvent } from '../../src/types';

const ev = (id: string, lat: number, lon: number, date: string): ContextEvent => ({ id, title: id, category: 'earthquake', date, lat, lon, source: 's', url: 'u' });

describe('my place', () => {
  it('lists only events close by, newest first, with their distance', () => {
    const out = eventsNear([ev('old', 40.7, 29.9, '1999-08-17'), ev('far', 38.6, 43.4, '2011-10-23'), ev('new', 40.8, 29.5, '2020-01-01')], 40.77, 29.92);
    expect(out.map((x) => x.event.id)).toEqual(['new', 'old']);
    expect(out[1].km).toBeLessThan(10);
  });
  it('measures across the date line', () => {
    expect(eventsNear([ev('a', 0, -179.9, '2000-01-01')], 0, 179.9)).toHaveLength(1);
  });
  it('counts one event once', () => {
    expect(eventsNear([ev('a', 40, 30, '2000-01-01'), ev('a', 40, 30, '2000-01-01')], 40, 30)).toHaveLength(1);
  });
});

describe('Türkiye information', () => {
  it('has a Turkish text for every English one', () => {
    const texts = [...TURKEY_FACTS.flat(), ...TURKEY_SECTIONS.flatMap((s) => [s.title, ...s.rows.flat()]), ...MORE_PLACES.flatMap((p) => [p.name, p.note])];
    // names and bare numbers read the same in both languages
    const same = /^([\d\s.,–]+(km²|km|m)?|Ankara|İstanbul|Kızılırmak|Sakarya|Erciyes|Göbeklitepe|Marmara|Süphan|Nemrut \(Bitlis\)|(1939|1999|2011|2023) [^ ]+)$/;
    expect(texts.filter((t) => !same.test(t) && translate(t, 'tr') === t)).toEqual([]);
  });
});
