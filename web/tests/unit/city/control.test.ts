import { describe, expect, it, vi } from 'vitest';
import { CityControl, type CityStatus } from '../../../src/map/city/CityControl';
import { buildingCard } from '../../../src/map/city/card';
import { SOURCE } from '../../../src/map/city/constants';
import type { CityTile } from '../../../src/map/city/buildTile';
import { translate } from '../../../src/i18n';

function setup() {
  const on = { toggle: vi.fn(), tilt: vi.fn() }, control = new CityControl(on), box = control.onAdd();
  const [button, tilt] = box.querySelectorAll('button');
  return { on, control, box, button, tilt, note: box.querySelector('[role=status]')! };
}
const card = (source: number, top: number, name?: string) => buildingCard({ id: 1, tile: { tops: Float32Array.from([0, top]), sources: Uint8Array.from([0, source]), names: name ? { 1: name } : {} } as unknown as CityTile });
const texts = (e: Element) => [...e.querySelectorAll('p')].map((p) => p.textContent!);

describe('the 3D city button', () => {
  it('is there only where the city is, and says whether it is on', () => {
    const { control, box, button } = setup();
    control.show('hidden', true);
    expect(box.hidden).toBe(true);
    control.show('off', true);
    expect([box.hidden, button.getAttribute('aria-pressed')]).toEqual([false, 'false']);
    control.show('ready', false);
    expect(button.getAttribute('aria-pressed')).toBe('true');
  });
  it('offers to tilt a flat view while there is something to see', () => {
    const { control, tilt, on } = setup();
    const shown = (s: CityStatus, flat: boolean) => { control.show(s, flat); return !tilt.hidden; };
    expect([shown('ready', true), shown('loading', true), shown('ready', false), shown('empty', true), shown('off', true)]).toEqual([true, true, false, false, false]);
    tilt.click();
    expect(on.tilt).toHaveBeenCalledOnce();
  });
  it('calls back when pressed', () => {
    const { button, on } = setup();
    button.click();
    expect(on.toggle).toHaveBeenCalledOnce();
  });
  it('does not write the same note again: a translated one would jump back to English', () => {
    const { control, note } = setup();
    control.show('loading', false);
    note.textContent = 'Binalar yükleniyor…';
    control.show('loading', false);
    expect(note.textContent).toBe('Binalar yükleniyor…');
    control.show('ready', false);
    expect(note.textContent).toBe('');
  });
  it('every text has Turkish', () => {
    const { control, button, tilt, note } = setup(), all = [button.textContent!, button.title, tilt.textContent!, tilt.title];
    for (const s of ['far', 'loading', 'empty', 'failed'] as const) { control.show(s, false); all.push(note.textContent!); }
    for (const t of all) expect(translate(t, 'tr'), t).not.toBe(t);
  });
});

describe('the card of a building', () => {
  it('says how the height is known, and does not claim more than that', () => {
    expect(texts(card(SOURCE.mapped, 21.44, 'Galata Kulesi'))).toEqual(['Galata Kulesi', '21.4 m tall, about 7 floors', 'Height as mapped', 'Windows, balconies and colours are drawn, not surveyed']);
    expect(texts(card(SOURCE.floors, 12.4))[1]).toBe('12 m tall, about 4 floors');
    expect(texts(card(SOURCE.estimated, 15.5))[1]).toBe('About 16 m tall, about 5 floors');
  });
  it('shows a name as it is, never as markup and never translated', () => {
    const c = card(SOURCE.mapped, 10, '<img src=x>');
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('.city-card-name')!.hasAttribute('data-no-i18n')).toBe(true);
  });
  it('every sentence has Turkish, with its numbers', () => {
    for (const s of Object.values(SOURCE)) for (const t of texts(card(s, 12.4))) {
      const tr = translate(t, 'tr');
      expect(tr, t).not.toBe(t);
      for (const n of t.match(/\d+/g) ?? []) expect(tr).toContain(n);
    }
  });
});
