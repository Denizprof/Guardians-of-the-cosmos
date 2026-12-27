import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { placeCard, type Placement, type Rect } from './tutorialPlacement';
import { flyTo, turn, type View } from '../tutorial/camera';
import { DUR, easeInOut, play, reducedMotion, tween } from '../tutorial/motion';
import { Alert, Beacon, ChapterArt, ChapterOpening, Check, DemoPointer, GestureIcon, OrbitTrack } from '../tutorial/parts';
import { Spotlight } from '../tutorial/spotlight';
import '../tutorial/tutorial.css';
import { TUTORIAL_CHAPTERS, cueFor, forTouch, readingTime, say, type TutorialSnapshot, type TutorialState, type TutorialStep } from '../tutorial/steps';

export { TUTORIAL_CHAPTERS, TUTORIAL_STEPS } from '../tutorial/steps';
export type { TutorialSnapshot, TutorialState, TutorialStep } from '../tutorial/steps';

interface Props {
  state: TutorialState;
  /** The live globe, for the camera moves and the beacons (null until it is ready). */
  map?: MlMap | null;
  /** "End tutorial" and "Back to exploring". */
  onEnd: () => void;
  /** A chapter begins: close whatever is open, so its first step makes sense. */
  onChapter?: () => void;
  /** Close the open list and side panel; with `results` also what the tools left on the map. */
  onTidy?: (results: boolean) => void;
  /** Phones: put the side panel's sheet down (or up again), so the picture gets the screen. */
  onSheet?: (down: boolean) => void;
  /** Phones: close the lists and the drawer, so the globe under them shows. */
  onBare?: () => void;
  /** Let new water appear in blue on the real flood image (or take it away again). */
  onReveal?: (on: boolean) => void;
  /** Show the wipe on the real handle: 0 = left edge, 1 = right edge of the visible map. */
  onDemoWipe?: (at: number) => void;
  /** How long the success line stays before the next step, ms. Without it: the time it takes to read it. */
  advanceMs?: number;
}

const ON_GLOBE = '.maplibregl-canvas-container, .maplibregl-canvas';
const DRAG_PX = 24;
const POLL_MS = 120;
/** What the visitor just did still loads: wait for it, but not for ever. */
const BUSY_MS = 8000;
/** A service step: this long without "loading" means the answer is really there. */
const SETTLE_MS = 160;
const QUIET_MS = 500;
/** The side panel's sheet needs this long to go up or down. */
const SHEET_MS = 520;
/** No action for this long: the control asks for attention again, at most twice. */
const NUDGE_MS = 9000;
/** What the card must not cover on a desktop: open lists, panels and the controls themselves. */
const OBSTACLES = '.topbar > *, .popover, .tools-drawer, .panel, .maptools > *, .search-results, .history, .timeline, .swipe-handle .grip';
const PHONE = '(max-width: 820px)';
/** What the app draws over the globe: it steps back more than the globe does while a control is in the light. */
const INTERFACE = '.topbar > *, .popover, .tools-drawer, .panel, .history, .timeline, .maptools > *';
const DONE_KEY = 'gsar-tutorial-done';

const matches = (q: string): boolean => !!window.matchMedia?.(q).matches;
const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};
const hidden = (el: Element, list: Element): boolean => {
  const a = rectOf(el);
  const b = rectOf(list);
  return a.top < b.top - 1 || a.bottom > Math.min(b.bottom, window.innerHeight) + 1;
};
/** Everybody types in a text field: that says nothing about how somebody finds their way around. */
const typing = (e: Event) => e.target instanceof Element && e.target.matches('input:not([type="checkbox"]):not([type="range"]), textarea');
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const find = (selectors: string[]): Element | null => {
  for (const s of selectors) {
    const el = document.querySelector(s);
    if (el) return el;
  }
  return null;
};
/** Chapters finished on an earlier visit. A convenience only: storage can be blocked. */
const loadDone = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
};
const saveDone = (ids: string[]) => {
  try {
    localStorage.setItem(DONE_KEY, JSON.stringify(ids));
  } catch {
    // not remembered
  }
};

/**
 * Interactive tutorial: a card over the live app, in three chapters (tutorial/steps.ts). Each step teaches one idea
 * by having the visitor do it. The camera shows the place, the spotlight travels to the control, and the card moves
 * on when the app's state shows it was used and there was time to read what it says. The clock stands still while
 * the visitor works in the app, reads with the mouse on the card, uses the keyboard or asked for reduced motion.
 * Apart from showing a gesture once, it never acts for the visitor and never blocks the app: the dimmed layer takes
 * no clicks, every step can be skipped or taken again, and the tutorial can be ended at any time.
 */
export default function Tutorial({ state, map = null, onEnd, onChapter, onTidy, onSheet, onBare, onReveal, onDemoWipe, advanceMs }: Props) {
  /** null: the chapter picker */
  const [chapter, setChapter] = useState<number | null>(null);
  /** the chapter's opening is playing */
  const [opening, setOpening] = useState(false);
  /** step within the chapter; equal to its length: the chapter is finished */
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState<string[]>(loadDone);
  /** steps really done (not skipped) in the chapter that is on */
  const [did, setDid] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  /** the step is done and its success line is shown */
  const [passed, setPassed] = useState(false);
  /** the service did not answer when the step was done (asking again and getting an answer clears it) */
  const [missed, setMissed] = useState(false);
  const retried = useRef(false);
  /** the map tool in use when the step was done: a late answer counts only while it is still on */
  const wonWith = useRef('');
  /** the mouse is on the card: somebody is reading */
  const [resting, setResting] = useState(false);
  /** touched, or used with the keyboard: this visitor goes on with the button */
  const [byHand, setByHand] = useState(false);
  /** raised when the visitor goes on working in the app: the clock starts again */
  const [again, setAgain] = useState(0);
  const [demo, setDemo] = useState(false);
  /** the gesture was shown, or the visitor did not wait for it */
  const [demoOver, setDemoOver] = useState(false);
  const showing = useRef(false);
  showing.current = demo;
  const [nudge, setNudge] = useState(0);
  const [cueIndex, setCueIndex] = useState(0);
  /** the first cue this visitor needs: an investigation may be open already */
  const [cueFrom, setCueFrom] = useState<number | null>(null);
  /** the camera is on its way to what the step is about: the light waits */
  const flying = useRef(0);
  /** until then a press on "Skip this step" was meant for the button before it */
  const quiet = useRef(0);
  const [place, setPlace] = useState<Placement | null>(null);
  const now: TutorialSnapshot = { ...state, globeMoved: moves };
  const latest = useRef(now);
  latest.current = now;
  const base = useRef(now);
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const veil = useRef<HTMLCanvasElement>(null);
  const light = useRef<Spotlight | null>(null);
  const hand = useRef<HTMLDivElement>(null);
  const beaconAt = useRef<{ x: number; y: number } | null>(null);
  const seat = useRef({ x: 0, y: 0 });
  /** where the card is; it stays there when the step is done */
  const spot = useRef<Placement | null>(null);
  const lastPress = useRef<{ x: number; y: number; t: number } | null>(null);
  /** the last thing the visitor used was the keyboard */
  const keyed = useRef(false);
  const wipe = useRef(onDemoWipe);
  wipe.current = onDemoWipe;
  const tidyUp = useRef(onChapter);
  tidyUp.current = onChapter;

  const chap = chapter === null ? null : TUTORIAL_CHAPTERS[chapter];
  const step: TutorialStep | undefined = opening ? undefined : chap?.steps[index];
  const nextChapter = chapter === null ? undefined : TUTORIAL_CHAPTERS[chapter + 1];
  const kind = !chap ? 'picker' : opening ? 'opening' : step ? 'step' : 'end';
  const cue = step?.cues[Math.min(cueIndex, step.cues.length - 1)];
  const won = passed && step ? say(step.learned, { ...now, failed: missed }) : null;

  useEffect(() => {
    if (!veil.current) return;
    const s = new Spotlight(veil.current);
    light.current = s;
    window.addEventListener('resize', s.resize);
    return () => {
      window.removeEventListener('resize', s.resize);
      s.destroy();
      light.current = null;
    };
  }, []);

  // Keyboard and screen-reader users start at the card. Later steps take focus only when it would otherwise be
  // lost (the button they pressed is gone): never away from a panel or a field the visitor is using.
  useEffect(() => {
    if (opening) return;
    const a = document.activeElement;
    if (chapter === null || index === 0 || !a || a === document.body || card.current?.contains(a)) heading.current?.focus({ preventScroll: true });
  }, [chapter, index, opening]);

  const begin = (i: number) => {
    base.current = latest.current;
    spot.current = null;
    setPassed(false);
    setByHand(false);
    setCueIndex(0);
    setCueFrom(null);
    setDemoOver(false);
    setIndex(i);
  };
  const usable = (s: TutorialStep) => !s.applies || s.applies(latest.current);
  const go = (steps: TutorialStep[], n: number, by: 1 | -1 = 1) => {
    // pass over steps whose starting state leaves nothing to do: shown, they would say "Done" at once
    let i = n;
    while (steps[i] && !usable(steps[i])) i += by;
    if (i < 0) return;
    // going back takes the visitor to the state the step began in
    const tidy = by < 0 && i === 0 ? 'all' : steps[i]?.tidy;
    if (tidy === 'all') onChapter?.();
    else if (tidy) onTidy?.(tidy === 'results');
    begin(i);
  };
  const startChapter = (c: number) => {
    onChapter?.(); // in the same update as the first step, so the step begins on a clean app
    setDid([]);
    begin(0);
    setChapter(c);
    setOpening(!reducedMotion());
  };
  const opened = useCallback(() => {
    base.current = latest.current;
    setOpening(false);
  }, []);
  const next = () => {
    if (!chap) return;
    if (passed) quiet.current = performance.now() + QUIET_MS;
    go(chap.steps, index + 1);
  };
  // "Skip this step" comes up where Continue was: a press meant for that one, or a double click, must not skip a step
  const skipStep = () => { if (performance.now() >= quiet.current) next(); };
  const back = () => chap && go(chap.steps, index - 1, -1);
  const canGoBack = !!step && chap!.steps.slice(0, index).some((s) => !s.applies || s.applies(now));

  const over = kind === 'end';
  useEffect(() => {
    if (!over || !chap) return;
    setFinished((f) => {
      if (f.includes(chap.id)) return f;
      const all = [...f, chap.id];
      saveDone(all);
      return all;
    });
    light.current?.echo(window.innerWidth / 2, window.innerHeight * 0.36, true);
    tidyUp.current?.(); // the camera pulls back to a clean globe
  }, [over, chap]);

  // ---- the camera: the chapter opens on its part of the Earth, a step (or one of its cues) on its place, the end on
  // the whole globe. A moment later than the app's own move, which goes home when a chapter closes an investigation.
  const cueView = kind === 'step' && cueIndex > 0 ? cue?.camera : undefined;
  useEffect(() => {
    const view: View | null | undefined = kind === 'opening' || (kind === 'step' && index === 0 && !step?.camera && reducedMotion()) ? { ...chap!.opening, clear: true as const }
      : kind === 'step' ? (cueView ?? (typeof step!.camera === 'function' ? step!.camera(latest.current) : step!.camera))
      : kind === 'end' || kind === 'picker' ? { center: [24, 16] as [number, number], zoom: 1.9, lift: kind === 'end' ? 0.24 : 0.17, clear: true as const } : null;
    if (!view || !map) return;
    const ms = reducedMotion() ? 0 : (view.time ?? 2200);
    // on a phone the sheet goes down first: the map makes room for it, which would cut the flight short
    const wait = step?.overPanel && matches(PHONE) ? SHEET_MS : 60;
    if (kind === 'step') flying.current = performance.now() + wait + ms + 200;
    const t = window.setTimeout(() => {
      // on a phone the card covers the lower part: aim at the middle of what is left under the top bar
      const free = kind === 'step' && matches(PHONE) && card.current ? { lift: Math.max(0, (card.current.offsetHeight + 40 - 60) / 2 / window.innerHeight) } : null;
      flyTo(map, { ...view, ...free });
    }, wait);
    // a visitor who takes the globe in hand does not wait for the camera
    const land = () => { flying.current = 0; };
    window.addEventListener('pointerdown', land, true);
    window.addEventListener('wheel', land, { capture: true, passive: true });
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', land, true);
      window.removeEventListener('wheel', land, true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, chapter, index, map, cueView]);

  // ---- the step is done when the app says so, and when a service was asked, not before its answer is there
  const isDone = !!step && step.done(now, base.current);
  const waiting = isDone && !passed && !!step?.waits;
  useEffect(() => {
    if (!isDone || passed || !step) return;
    const win = () => {
      setPassed(true);
      // still loading after BUSY_MS is no answer either: claim nothing until there is one
      const unanswered = latest.current.failed || latest.current.busy;
      setMissed(!!step.waits && unanswered);
      wonWith.current = latest.current.activeTool;
      retried.current = false;
      setByHand(keyed.current);
      setDid((d) => (d.includes(step.id) ? d : [...d, step.id]));
      if (unanswered) return;
      // the echo comes back from where the visitor acted
      const p = lastPress.current && performance.now() - lastPress.current.t < 2500 ? lastPress.current : beaconAt.current;
      if (p) light.current?.echo(p.x, p.y);
    };
    if (!step.waits) return win();
    const t = window.setTimeout(win, state.busy ? BUSY_MS : SETTLE_MS);
    return () => window.clearTimeout(t);
  }, [isDone, passed, step, state.busy]);

  useEffect(() => {
    if (!missed) return;
    if (state.busy) retried.current = true;
    else if (retried.current && !state.failed && state.activeTool === wonWith.current) setMissed(false);
  }, [missed, state.busy, state.failed, state.activeTool]);

  // ---- and on it goes when there was time to read. The visitor sets the pace: working on in the app starts the
  // clock again, a finger on the card or a key stops it for good, and with reduced motion nothing moves by itself.
  const hold = advanceMs ?? readingTime(won ?? '');
  const byItself = passed && !byHand && !reducedMotion();
  const runs = byItself && !resting && !state.busy;
  useEffect(() => {
    if (!runs) return;
    const t = window.setTimeout(next, hold);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runs, hold, again, index, chapter]);
  useEffect(() => {
    if (!byItself) return;
    const onward = (e: Event) => { if (!(e.target instanceof Element && card.current?.contains(e.target))) setAgain((n) => n + 1); };
    const press = (e: PointerEvent) => { if (e.pointerType !== 'mouse' && e.target instanceof Element && card.current?.contains(e.target)) setByHand(true); else onward(e); };
    const key = (e: KeyboardEvent) => { if (typing(e)) onward(e); else setByHand(true); };
    window.addEventListener('pointerdown', press, true);
    window.addEventListener('pointerup', onward, true);
    window.addEventListener('wheel', onward, { capture: true, passive: true });
    window.addEventListener('keydown', key, true);
    document.addEventListener('visibilitychange', onward);
    return () => {
      window.removeEventListener('pointerdown', press, true);
      window.removeEventListener('pointerup', onward, true);
      window.removeEventListener('wheel', onward, true);
      window.removeEventListener('keydown', key, true);
      document.removeEventListener('visibilitychange', onward);
    };
  }, [byItself]);

  // ---- the reward of the flood step: the new water comes up in blue on the image itself
  const water = passed && step?.reveal === 'water';
  const reveal = useRef(onReveal);
  reveal.current = onReveal;
  useEffect(() => {
    if (!water) return;
    reveal.current?.(true);
    return () => reveal.current?.(false);
  }, [water]);
  // ---- phones: the result is on the globe, under the list it was switched on in
  const bare = passed && !!step?.bare;
  const strip = useRef(onBare);
  strip.current = onBare;
  useEffect(() => { if (bare && matches(PHONE)) strip.current?.(); }, [bare]);
  // ---- phones: while the picture is all that matters the sheet is down
  const wide = !!step?.overPanel && !!state.selectedId;
  const sheet = useRef(onSheet);
  sheet.current = onSheet;
  useEffect(() => {
    if (!wide || !matches(PHONE)) return;
    sheet.current?.(true);
    return () => sheet.current?.(false);
  }, [wide]);

  // where the visitor pressed last, and on the first step whether they turned (a real drag, not a click) or zoomed the globe
  const watching = step?.id === 'globe';
  useEffect(() => {
    let from: { x: number; y: number } | null = null;
    const onGlobe = (e: Event) => e.target instanceof Element && !!e.target.closest(ON_GLOBE);
    const typed = (e: KeyboardEvent) => { if (!typing(e)) keyed.current = true; };
    const down = (e: PointerEvent) => {
      keyed.current = false;
      lastPress.current = { x: e.clientX, y: e.clientY, t: performance.now() };
      from = watching && onGlobe(e) ? { x: e.clientX, y: e.clientY } : null;
    };
    const move = (e: PointerEvent) => {
      if (lastPress.current && e.buttons) lastPress.current = { x: e.clientX, y: e.clientY, t: performance.now() };
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
      from = null;
      setMoves((m) => m + 1);
    };
    const up = () => { from = null; };
    const wheel = (e: Event) => { if (watching && onGlobe(e)) setMoves((m) => m + 1); };
    // the arrow keys on the globe and the + and - buttons turn and zoom it too
    const byKeys = (e: { originalEvent?: unknown }) => { if (watching && (e.originalEvent instanceof KeyboardEvent || (e.originalEvent instanceof MouseEvent && e.originalEvent.type === 'click'))) setMoves((m) => m + 1); };
    if (watching) map?.on('movestart', byKeys);
    document.addEventListener('keydown', typed, true);
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('wheel', wheel, { capture: true, passive: true });
    return () => {
      document.removeEventListener('keydown', typed, true);
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('wheel', wheel, true);
      map?.off('movestart', byKeys);
    };
  }, [watching, map]);

  // ---- show the gesture once, then it is the visitor's turn. Their first press ends the demonstration.
  const shows = step?.demo;
  const ready = shows === 'turn' || (shows === 'wipe' && !!state.selectedId);
  useEffect(() => {
    if (!shows || !ready || reducedMotion() || typeof requestAnimationFrame === 'undefined') return;
    let stop = () => {};
    const at = (x: number, y: number) => { if (hand.current) hand.current.style.transform = `translate3d(${x}px, ${y}px, 0)`; };
    const end = () => {
      stop();
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', cancel, true);
      setDemo(false);
      setDemoOver(true);
    };
    const cancel = (e: PointerEvent) => { if (!(e.target instanceof Element && card.current?.contains(e.target))) end(); };
    const run = () => {
      if (shows === 'turn') {
        const box = document.querySelector('.map.a')?.getBoundingClientRect();
        if (!map || !box) return end();
        const radius = (512 * 2 ** map.getZoom()) / (2 * Math.PI);
        const reach = Math.min(130, radius * 0.45, box.width * 0.3);
        const y = box.top + box.height * 0.46;
        const x = box.left + box.width / 2;
        at(x + reach, y);
        setDemo(true);
        // the globe turns exactly as far as the hand pulls it
        turn(map, ((2 * Math.asin(reach / radius)) * 180) / Math.PI, DUR.scene);
        stop = tween(DUR.scene, (v) => at(x + reach - 2 * reach * v, y), { ease: easeInOut, done: end });
      } else {
        const grip = document.querySelector('.swipe-handle .grip');
        if (!grip) return end();
        setDemo(true);
        const path = [0.5, 0.78, 0.24, 0.5];
        stop = tween(DUR.scene * 2.4, (v) => {
          const i = Math.min(2, Math.floor(v * 3));
          wipe.current?.(path[i] + (path[i + 1] - path[i]) * easeInOut(v * 3 - i));
          const r = grip.getBoundingClientRect();
          at(r.left + r.width / 2, r.top + r.height / 2);
        }, { ease: (v) => v, done: end });
      }
    };
    // the wipe is shown on the image itself: not before the camera is there
    const wait = shows === 'wipe' ? Math.max(DUR.sweep, flying.current - performance.now()) : DUR.sweep;
    const t = window.setTimeout(run, wait);
    window.addEventListener('pointerdown', cancel, true);
    return end;
  }, [shows, ready, map]);
  useEffect(() => { play(hand.current, [{ opacity: 0 }, { opacity: 1 }], DUR.panel); }, [demo]);

  // ---- Aim the light at the control of the cue that fits now, and place the card next to it. Panels and lists
  // open, close and move while a step is shown, so the page is looked at again a few times a second; React only
  // hears about it when something changed.
  useLayoutEffect(() => {
    let marked: Element | null = null;
    let markedAt = 0;
    const look = () => {
      const found = step ? cueFor(step, latest.current, base.current, find) : null;
      const el = passed ? null : (found?.el ?? null);
      if (found) {
        setCueIndex(found.index);
        setCueFrom((c) => (c === null || found.index < c ? found.index : c));
      }
      if (el !== marked) {
        marked?.classList.remove('tut-target');
        if (!passed) spot.current = null;
        markedAt = performance.now();
      }
      // inside a scrolling panel the control may be out of sight, and a panel that still opens may cut it off again
      const list = el?.closest('.panel-body, .popover-body, .tools-drawer, .trpanel');
      const since = performance.now() - markedAt;
      if (el && list && (el !== marked || (since > 500 && since < 2200 && hidden(el, list)))) el.scrollIntoView?.({ block: 'center', behavior: reducedMotion() ? 'auto' : 'smooth' });
      el?.classList.add('tut-target'); // every time: a re-render may have rewritten the class list
      marked = el;
      // the handle is used on the map itself: nothing there is dimmed
      light.current?.aim({ target: showing.current ? null : el, // the hand is on it
        light: found?.cue.light ? document.querySelector(found.cue.light) : null,
        dim: !!el && found?.cue.gesture !== 'drag' && performance.now() > flying.current,
        ui: el && found?.cue.gesture !== 'drag' ? [...document.querySelectorAll(INTERFACE)].map(rectOf) : [],
      });

      const box = card.current;
      if (!box) return;
      document.documentElement.style.setProperty('--tut-h', `${box.offsetHeight}px`);
      let to: Placement | null = null;
      if (step && box.offsetWidth && !matches(PHONE)) {
        const r = el && !step.aside ? rectOf(el) : null;
        const rect = r && r.right > r.left && r.bottom > r.top ? r : null;
        const holder = !step.aside && el?.closest('.tools-drawer, .panel, .popover, .trpanel');
        const obstacles = [...document.querySelectorAll(OBSTACLES)].map(rectOf).filter((o) => o.right > o.left && o.bottom > o.top);
        const b = beaconAt.current;
        if (b) obstacles.push({ left: b.x - 90, top: b.y - 70, right: b.x + 90, bottom: b.y + 70 });
        to = placeCard({
          view: { width: window.innerWidth, height: window.innerHeight },
          card: { width: box.offsetWidth, height: box.offsetHeight },
          target: rect,
          edge: holder ? rectOf(holder) : null,
          // the result list opens under the search box: keep that space free from the start
          keepBelow: step.id === 'search' ? 300 : 0,
          obstacles,
          aside: step.aside || found?.cue.gesture === 'drag' || found?.cue.gesture === 'map',
          keep: rect ? null : spot.current,
        });
        const panel = step.overPanel && document.querySelector('.panel');
        if (panel) {
          const p = rectOf(panel);
          to = { left: Math.round(p.left + (p.right - p.left - box.offsetWidth) / 2), top: Math.round((window.innerHeight - box.offsetHeight) / 2), side: 'none', arrow: 0 };
        }
        spot.current = to;
      }
      setPlace((old) => (same(old, to) ? old : to));
    };
    look();
    const t = window.setInterval(look, POLL_MS);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', look);
      marked?.classList.remove('tut-target');
    };
  }, [step, passed]);

  // ---- a visitor who hesitates: the control asks for attention again, twice at most
  useEffect(() => {
    setNudge(0);
    if (!cue || passed || demo) return;
    let n = 0;
    const t = window.setInterval(() => {
      if (++n > 2) return window.clearInterval(t);
      light.current?.pulse();
      setNudge(n);
    }, NUDGE_MS);
    return () => window.clearInterval(t);
  }, [cue, passed, demo]);

  const target = passed ? undefined : cue?.place;
  const shown = target ?? (step?.mark && !state.selectedId && !passed ? step.mark : undefined);
  const watch = demo || (!!shows && ready && !passed && !demoOver && !reducedMotion());
  const sayNow = waiting ? 'One moment…' : watch ? 'Watch first' : cue && matches('(pointer: coarse)') ? forTouch(cue.say) : cue?.say;
  /** For the keyboard: put the click where the beacon is. */
  const usePlace = () => { if (map && target) map.fire('click', { lngLat: { lng: target.at[0], lat: target.at[1] }, point: map.project(target.at), originalEvent: {} }); };
  return (
    <>
      <canvas ref={veil} className="tut-veil" aria-hidden="true" />
      {shown && <Beacon key={shown.label + (target ? '!' : '')} map={map} place={shown} click={!!target} tone={target ? undefined : 'flood'} nudge={nudge} spot={target ? beaconAt : undefined} />}
      {demo && <DemoPointer hand={hand} />}
      {opening && chap && <ChapterOpening key={chap.id} chapter={chap} n={chapter! + 1} of={TUTORIAL_CHAPTERS.length} onDone={opened} />}
      <aside
        ref={card}
        className="tutorial"
        role="region"
        aria-label="Interactive tutorial"
        data-kind={kind}
        data-gesture={kind === 'step' && !passed ? cue?.gesture : undefined}
        data-side={place?.side}
        data-over={!!step && ((step.overPanel && !!state.selectedId) || (passed && step.id === 'investigation'))}
        // the card may slide under a mouse that lies still: only a mouse that moves on it is somebody reading
        data-short={!!step && !passed}
        onPointerEnter={(e) => { seat.current = { x: e.clientX, y: e.clientY }; }}
        onPointerMove={(e) => { if (e.pointerType === 'mouse' && Math.hypot(e.clientX - seat.current.x, e.clientY - seat.current.y) > 3) setResting(true); }}
        onPointerLeave={() => setResting(false)}
        style={place ? ({ transform: `translate3d(${place.left}px, ${place.top}px, 0)`, left: 0, top: 0, bottom: 'auto', '--tut-arrow': `${place.arrow}px` } as CSSProperties) : undefined}
      >
        <div className="tut-inner" key={kind === 'step' ? `c${chapter}` : kind}>
          {over && <ChapterArt id={chap!.id} known />}
          <div className="tut-head">
            <span className="mono tut-count">
              {chap && <span>{chap.title}</span>}
              {step && <span>{`Step ${index + 1} of ${chap!.steps.length}`}</span>}
            </span>
            {(step || !chap) && <button type="button" className="link tut-end" onClick={onEnd}>End tutorial</button>}
          </div>
          {chap && <OrbitTrack count={chap.steps.length} at={opening ? 0 : index} passed={passed} />}

          <div aria-live="polite" className="tut-live">
            <div className="tut-step" key={step?.id ?? kind}>
              <h2 className="tut-title" ref={heading} tabIndex={-1}>
                {step ? step.title : !chap ? 'Learn by doing' : nextChapter ? 'Chapter complete' : 'Tutorial complete'}
              </h2>
              {!passed && (
                <p className="tut-text">
                  {step ? say(step.text, now)
                    : !chap ? 'Three short chapters on the live globe. You do each step yourself, and you can skip or stop at any time.'
                    : !did.length ? 'You skipped these steps. All chapters takes you back to them at any time.'
                    : nextChapter ? 'This is what you know now:'
                    : 'This is what you know now. Two more buttons to try: Predictions and What if?'}
                </p>
              )}
              {step && !passed && cue && (
                <div className={`tut-cue${watch || waiting ? ' demo' : ''}`} key={sayNow}>
                  <GestureIcon kind={cue.gesture} />
                  <span>{sayNow}</span>
                  {!watch && !waiting && step.cues.length - (cueFrom ?? 0) > 1 && <CueDots of={step.cues.length - (cueFrom ?? 0)} at={cueIndex - (cueFrom ?? 0)} />}
                </div>
              )}
              {passed && (
                <div className={`tut-won${missed ? ' missed' : ''}`}>
                  <span className="tut-done">{missed ? <Alert /> : <><Check /><span className="sr-only">Done</span></>}</span>
                  <p>{step?.result && state.result && <b className="tut-result mono" data-no-i18n>{state.result}</b>}{won}</p>
                </div>
              )}
            </div>
          </div>

          {!chap && (
            <ol className="tut-chapters" aria-label="Chapters">
              {TUTORIAL_CHAPTERS.map((c, i) => (
                <li key={c.id} style={{ '--i': i } as CSSProperties}>
                  <button type="button" className="tut-chapter" onClick={() => startChapter(i)}>
                    <ChapterArt id={c.id} />
                    <span className="mono tut-num" aria-hidden="true" data-no-i18n>{i + 1}</span>
                    <b>{c.title}</b>
                    <span className="tut-about">{c.about}</span>
                    {finished.includes(c.id) && <span className="tut-chapter-done"><Check size={20} /><span className="sr-only">Done</span></span>}
                  </button>
                </li>
              ))}
            </ol>
          )}
          {over && (
            <ul className="tut-recap" aria-label="What you learned">
              {chap!.steps.map((s, i) => (
                <li key={s.id} className={did.includes(s.id) ? 'on' : ''} style={{ '--i': i } as CSSProperties}>
                  {did.includes(s.id) ? <Check size={20} /> : <span className="tut-skipped" aria-hidden="true" />}
                  <span><b>{s.title}</b>{did.includes(s.id) ? <span>{s.keep}</span> : <span className="faint">skipped</span>}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="tut-foot">
            {!chap ? (
              <button type="button" className="btn tut-primary" onClick={() => startChapter(0)}>Start from the beginning</button>
            ) : !step ? (
              <>
                {nextChapter && <button type="button" className="btn tut-primary" onClick={() => startChapter(chapter! + 1)}>{`Next chapter: ${nextChapter.title}`}</button>}
                <button type="button" className={nextChapter ? 'btn' : 'btn tut-primary'} onClick={onEnd}>Back to exploring</button>
                <button type="button" className="link" onClick={() => setChapter(null)}>All chapters</button>
              </>
            ) : (
              <>
                {passed
                  ? <button type="button" className={`btn tut-continue${byItself ? '' : ' tut-primary'}`} onClick={next}>{runs && <i key={again} className="tut-clock" style={{ '--hold': `${hold}ms` } as CSSProperties} aria-hidden="true" />}<span>Continue</span></button>
                  : <button type="button" className="btn" onClick={skipStep}>Skip this step</button>}
                {!passed && target && <button type="button" className="btn tut-use" onClick={usePlace}>{`Use ${target.label}`}</button>}
                {canGoBack && <button type="button" className="link tut-back" onClick={back}>Back</button>}
              </>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}

/** How far along the small actions of this step are. */
const CueDots = ({ of, at }: { of: number; at: number }) => (
  <span className="tut-dots" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} className={i < at ? 'on' : i === at ? 'now' : ''} />)}</span>
);
