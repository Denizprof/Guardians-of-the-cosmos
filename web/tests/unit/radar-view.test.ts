import { describe, expect, it } from 'vitest';
import { RADAR_DAYS, collectDays, radarDays, radarOverlay } from '../../src/map/radarView';

const days = radarDays(new Date('2026-12-30T10:00:00Z'));

describe('the radar view of the globe', () => {
  it('looks back 24 days, newest first, so two passes of the 12-day orbit are in it', () => {
    expect(RADAR_DAYS).toBe(24);
    expect(days[0]).toBe('2026-12-29');
    expect(days[23]).toBe('2026-12-06');
  });
  it('is one layer, not one for each day', () => {
    const o = radarOverlay(new Date('2026-12-30T10:00:00Z'));
    expect(o.id).toBe('radar-view-all');
    expect(o.url).toBe('radar-view://2026-12-29/{z}/{y}/{x}');
    expect(o.tileSize).toBe(512); // a quarter of the requests: every tile may need 24 of them
  });
  const run = async (answer: (i: number) => string | null, fullAt: number) => {
    const asked: string[] = [], drawn: string[] = [];
    const n = await collectDays(days, async (d) => { asked.push(d); const a = answer(days.indexOf(d)); if (a === 'fail') throw new Error('404'); return a; },
      (p) => { drawn.push(p); return { full: drawn.length >= fullAt, empty: false }; });
    return { asked: asked.length, drawn, n };
  };
  it('stops asking once the picture is full', async () => expect((await run((i) => `d${i}`, 3)).asked).toBe(12));
  it('draws the newest first', async () => expect((await run((i) => `d${i}`, 99)).drawn.slice(0, 3)).toEqual(['d0', 'd1', 'd2']));
  it('goes on past a missing day', async () => expect((await run((i) => (i < 12 ? 'fail' : `d${i}`), 1)).drawn[0]).toBe('d12'));
  it('gives up on open sea: nothing seen in a whole 12-day orbit', async () => {
    let asked = 0;
    await collectDays(days, async () => { asked++; return 'blank'; }, () => ({ full: false, empty: true }));
    expect(asked).toBe(12);
  });
  it('fails only when no day can be loaded at all', async () => { await expect(run(() => 'fail', 1)).rejects.toThrow('404'); });
});
