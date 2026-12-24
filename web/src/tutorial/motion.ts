/**
 * The motion system in script: the same five durations and two curves as the custom properties in styles.css
 * (tests/unit/motion.test.ts keeps them equal), and three small tools that respect reduced motion.
 * Everything here ends by itself: nothing in the tutorials loops for ever.
 */
export const DUR = { press: 120, panel: 200, step: 320, sweep: 700, scene: 1400 } as const;

type Curve = [number, number, number, number];
const OUT: Curve = [0.2, 0.8, 0.2, 1];
const IN_OUT: Curve = [0.65, 0, 0.35, 1];
export const EASE_OUT = `cubic-bezier(${OUT.join(', ')})`;
export const EASE_IN_OUT = `cubic-bezier(${IN_OUT.join(', ')})`;

/** A CSS cubic-bezier as a function, for the camera and the canvas. */
function bezier([x1, y1, x2, y2]: Curve): (t: number) => number {
  const at = (a: number, b: number, t: number) => ((1 - 3 * b + 3 * a) * t + (3 * b - 6 * a)) * t * t + 3 * a * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 18; i++) {
      const d = at(x1, x2, t) - x;
      if (Math.abs(d) < 1e-4) break;
      if (d > 0) hi = t;
      else lo = t;
      t = (lo + hi) / 2;
    }
    return at(y1, y2, t);
  };
}
export const easeOut = bezier(OUT);
export const easeInOut = bezier(IN_OUT);

export const reducedMotion = (): boolean => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** Run `frame(0..1)` for `ms`, eased. With reduced motion it jumps to the end. Returns a stop function. */
export function tween(ms: number, frame: (v: number) => void, { ease = easeInOut, done }: { ease?: (t: number) => number; done?: () => void } = {}): () => void {
  if (reducedMotion() || typeof requestAnimationFrame === 'undefined') {
    frame(1);
    done?.();
    return () => {};
  }
  let raf = 0;
  let from = 0;
  const tick = (now: number) => {
    if (!from) from = now;
    const t = Math.min(1, (now - from) / ms);
    frame(ease(t));
    if (t < 1) raf = requestAnimationFrame(tick);
    else done?.();
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/** One-shot keyframes on an element (transform and opacity only, so the compositor runs them). Nothing happens with reduced motion. */
export function play(el: Element | null | undefined, frames: Keyframe[], ms: number, opts: KeyframeAnimationOptions = {}): Animation | null {
  if (!el || reducedMotion() || typeof el.animate !== 'function') return null;
  return el.animate(frames, { duration: ms, easing: EASE_IN_OUT, fill: 'both', ...opts });
}
