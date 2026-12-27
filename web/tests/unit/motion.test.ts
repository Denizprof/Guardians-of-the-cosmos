// The motion system of src/styles.css and src/tutorial: five durations, two curves, no endless loops, nothing moves for people
// who asked for less motion. jsdom runs no animations, so this reads the stylesheet.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { DUR, EASE_IN_OUT, EASE_OUT, easeInOut, easeOut, play, tween } from '../../src/tutorial/motion';

const read = (f: string) => fs.readFileSync(path.resolve(__dirname, '../../src', f), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const tutorials = ['tutorial/tutorial.css', 'tutorial/tour.css', 'tutorial/front.css'].map(read).join('\n');
const css = read('styles.css') + tutorials;
const moving = [...css.matchAll(/(?:^|[;{\s])((?:animation|transition):[^;}]+)/g)].map((m) => m[1]);

describe('motion system', () => {
  it('defines the shared durations and curves', () => {
    for (const t of ['--dur-1: 120ms', '--dur-2: 200ms', '--dur-3: 320ms', '--dur-4: 700ms', '--dur-5: 1400ms', '--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)', '--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)']) expect(css).toContain(t);
  });
  it('scripts use the same values', () => {
    expect(Object.values(DUR).map((ms, i) => `--dur-${i + 1}: ${ms}ms`).every((t) => css.includes(t))).toBe(true);
    expect(css).toContain(`--ease-out: ${EASE_OUT}`);
    expect(css).toContain(`--ease-in-out: ${EASE_IN_OUT}`);
    for (const f of [easeOut, easeInOut]) {
      expect([f(0), f(1)]).toEqual([0, 1]);
      for (let t = 0.1; t < 1; t += 0.1) expect(f(t)).toBeGreaterThan(f(t - 0.1));
    }
    expect(easeInOut(0.5)).toBeCloseTo(0.5, 2);
  });
  it('with reduced motion a scripted move is at its end at once and nothing is animated', () => {
    const had = window.matchMedia;
    window.matchMedia = ((q: string) => ({ matches: q.includes('reduce'), media: q })) as never;
    try {
      const seen: number[] = [];
      let done = false;
      tween(1000, (v) => seen.push(v), { done: () => { done = true; } });
      expect(seen).toEqual([1]);
      expect(done).toBe(true);
      const el = document.createElement('div');
      el.animate = () => { throw new Error('must not animate'); };
      expect(play(el, [{ opacity: 0 }, { opacity: 1 }], 100)).toBeNull();
    } finally {
      window.matchMedia = had;
    }
  });
  it('uses them everywhere: no animation or transition states its own time', () => {
    expect(moving.length).toBeGreaterThan(10);
    expect(moving.filter((d) => /[\d.]+m?s\b/.test(d))).toEqual([]);
  });
  it('never loops forever', () => {
    expect(css + read('components/sim/help.css')).not.toMatch(/\binfinite\b/);
  });
  it('sweeps the radar beam once, and only for people who have not asked for less motion', () => {
    const at = css.indexOf('.sweep {', css.indexOf('@keyframes sweep-beam'));
    expect(css.lastIndexOf('@media (prefers-reduced-motion: no-preference)', at)).toBeGreaterThan(css.lastIndexOf('@media (prefers-reduced-motion: reduce)', at));
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation-duration: 0\.01ms !important/);
  });
  it('moves only what the compositor can move cheaply: no keyframes on size or position', () => {
    const frames = [...css.matchAll(/@keyframes [\w-]+ \{((?:[^{}]*\{[^{}]*\})*)/g)].map((m) => m[1]).join(' ');
    expect(frames.length).toBeGreaterThan(200);
    expect(frames).not.toMatch(/[{;\s](left|top|right|bottom|width|height|margin|box-shadow)\s*:/);
  });
  it('keeps the tutorial styles on tokens: no raw colours', () => {
    const rules = [...tutorials.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(300);
    expect(rules.filter((m) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(m[2])).map((m) => m[0].trim())).toEqual([]);
  });
});
