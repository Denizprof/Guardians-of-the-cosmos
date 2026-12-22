// The motion system of src/styles.css: four durations, two curves, no endless loops, nothing moves for people
// who asked for less motion. jsdom runs no animations, so this reads the stylesheet.
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const css = fs.readFileSync(path.resolve(__dirname, '../../src/styles.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const moving = [...css.matchAll(/(?:^|[;{\s])((?:animation|transition):[^;}]+)/g)].map((m) => m[1]);

describe('motion system', () => {
  it('defines the shared durations and curves', () => {
    for (const t of ['--dur-1: 120ms', '--dur-2: 200ms', '--dur-3: 320ms', '--dur-4: 700ms', '--ease-out: cubic-bezier(0.2, 0.8, 0.2, 1)', '--ease-in-out: cubic-bezier(0.65, 0, 0.35, 1)']) expect(css).toContain(t);
  });
  it('uses them everywhere: no animation or transition states its own time', () => {
    expect(moving.length).toBeGreaterThan(10);
    expect(moving.filter((d) => /[\d.]+m?s\b/.test(d))).toEqual([]);
  });
  it('never loops forever', () => {
    expect(css).not.toMatch(/\binfinite\b/);
  });
  it('sweeps the radar beam once, and only for people who have not asked for less motion', () => {
    const at = css.indexOf('.sweep {', css.indexOf('@keyframes sweep-beam'));
    expect(css.lastIndexOf('@media (prefers-reduced-motion: no-preference)', at)).toBeGreaterThan(css.lastIndexOf('@media (prefers-reduced-motion: reduce)', at));
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\s*\*, \*::before, \*::after \{ animation-duration: 0\.01ms !important/);
  });
  it('keeps the introduction and tutorial styles on tokens: no raw colours', () => {
    const rules = [...css.matchAll(/([^{}]*\.(?:tour|tut|welcome|tutorial)[^{}]*)\{([^{}]*)\}/g)];
    expect(rules.length).toBeGreaterThan(40);
    expect(rules.filter((m) => /#[0-9a-f]{3,8}\b|rgba?\(/i.test(m[2])).map((m) => m[0].trim())).toEqual([]);
  });
});
