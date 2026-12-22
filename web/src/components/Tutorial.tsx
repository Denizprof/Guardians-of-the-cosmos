import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { placeCard, type Placement, type Rect } from './tutorialPlacement';

/** What the tutorial can see of the app: just enough to tell whether the visitor did what a step asks. */
export interface TutorialState {
  selectedId: string | null;
  mode: string;
  level: string;
  /** satellite layers switched on */
  layersOn: number;
  /** the coverage probe is on and waits for a click on the globe */
  probing: boolean;
  /** the point the panel shows coverage for ("lon,lat"), or null */
  probeKey: string | null;
  /** changes each time a place search moves the map */
  flyNonce: number;
  assistantOpen: boolean;
  /** the map tool in use now ('' = none): measure, weather, mountain, turkey… */
  activeTool: string;
  /** how often each map tool was really used (a distance measured, a place clicked), not just switched on */
  toolUses: Record<string, number>;
}
/** The app state plus what the tutorial watches itself: how often the visitor turned or zoomed the globe. */
export type TutorialSnapshot = TutorialState & { globeMoved: number };

export interface TutorialStep {
  id: string;
  title: string;
  /** Under 140 characters, action first, the button named exactly as on screen. */
  text: string;
  /** CSS selectors of the control to mark, most specific first: the first one on the page is marked. */
  targets?: string[];
  /** The control sits in the More tools drawer. */
  inDrawer?: boolean;
  /** `now` against `base`, the snapshot taken when the step began: only what the visitor does during the step counts. */
  done: (now: TutorialSnapshot, base: TutorialSnapshot) => boolean;
  /** Given the state when the step would begin: is there anything left for the visitor to do? If not, the step is passed over. */
  applies?: (start: TutorialSnapshot) => boolean;
  /** The step before leaves a list or panel open that would be in the way: close it ('narrow': only where they do not fit side by side). */
  tidy?: true | 'narrow';
  /** The control has been pressed and the rest happens on the map: stop dimming it. */
  working?: (now: TutorialSnapshot) => boolean;
}
export interface TutorialChapter {
  id: string;
  title: string;
  about: string;
  steps: TutorialStep[];
}

const tut = (id: string) => `[data-tut="${id}"]`;
const used = (tool: string) => (n: TutorialSnapshot, b: TutorialSnapshot) => (n.toolUses[tool] ?? 0) > (b.toolUses[tool] ?? 0);
const inUse = (tool: string) => (n: TutorialSnapshot) => n.activeTool === tool;
/** Nothing to press inside an investigation until one is open: the mark then leads there. */
const OPEN_ONE = [tut('open-radar'), tut('investigations')];

export const TUTORIAL_CHAPTERS: TutorialChapter[] = [
  {
    id: 'basics', title: 'Basics', about: 'Move the globe and open an investigation',
    steps: [
      { id: 'globe', title: 'Move the globe', text: 'Drag the Earth to turn it. Scroll, or use two fingers, to move closer or farther away.', done: (n, b) => n.globeMoved > b.globeMoved },
      { id: 'investigation', title: 'Open an investigation', text: 'Press Investigations and choose an event type. Then press NISAR radar investigation in the panel.', targets: OPEN_ONE, done: (n) => !!n.selectedId, applies: (s) => !s.selectedId },
      { id: 'compare', title: 'See before and after', text: 'Press Side by side in the panel. The map splits in two: before the event and after it.', targets: [tut('compare'), ...OPEN_ONE], done: (n) => !!n.selectedId && n.mode === 'side', applies: (s) => s.mode !== 'side' },
      { id: 'level', title: 'Choose how much detail', text: 'Press Scientific to read the detailed explanation. Press Simple to go back to plain words.', targets: [tut('level'), ...OPEN_ONE], done: (n) => !!n.selectedId && n.level === 'scientific', applies: (s) => s.level !== 'scientific' },
    ],
  },
  {
    id: 'tools', title: 'Tools', about: 'Search, satellite layers, radar coverage, distance',
    steps: [
      { id: 'search', title: 'Find a place', text: 'Type a place name in the search box, for example Ankara, and choose a result. The map flies there.', targets: [tut('search')], done: (n, b) => n.flyNonce !== b.flyNonce },
      { id: 'layers', title: 'Add a satellite layer', text: 'Press Satellite layers and tick a box. The colour legend under it says what the colours mean.', targets: [tut('layers')], inDrawer: true, tidy: true, done: (n, b) => n.layersOn > b.layersOn },
      { id: 'probe', title: 'See what NISAR recorded', text: 'Press Coverage probe, then click a point on the globe. A panel lists the radar images taken there.', targets: [tut('probe')], inDrawer: true, tidy: true, working: (n) => n.probing, done: (n, b) => n.probing && !!n.probeKey && n.probeKey !== b.probeKey },
      { id: 'measure', title: 'Measure a distance', text: 'Press Measure, then click two points on the map. The distance between them appears.', targets: [tut('tool-measure')], inDrawer: true, tidy: 'narrow', working: inUse('measure'), done: used('measure') },
    ],
  },
  {
    id: 'extras', title: 'Extras', about: 'Weather, mountains, Türkiye, the assistant',
    steps: [
      { id: 'weather', title: 'Check the weather', text: 'Press Weather, then click a city. Its temperature, wind and humidity right now appear.', targets: [tut('tool-weather')], inDrawer: true, working: inUse('weather'), done: used('weather') },
      { id: 'mountain', title: 'Cut a mountain open', text: 'Press Mountain cut, then click a mountain. You see it from the side, with its height and its layers.', targets: [tut('tool-mountain')], inDrawer: true, working: inUse('mountain'), done: used('mountain') },
      { id: 'turkey', title: 'Explore Türkiye', text: 'Press Türkiye, then choose a mineral such as Boron. The map shows where it is found.', targets: [tut('turkey')], inDrawer: true, working: inUse('turkey'), done: used('turkey') },
      { id: 'ask', title: 'Ask the assistant', text: 'Press Ask and type a question about radar or this app. The answer names its sources.', targets: [tut('ask')], done: (n) => n.assistantOpen, applies: (s) => !s.assistantOpen },
    ],
  },
];
export const TUTORIAL_STEPS: TutorialStep[] = TUTORIAL_CHAPTERS.flatMap((c) => c.steps);

interface Props {
  state: TutorialState;
  /** "End tutorial" and "Back to exploring". */
  onEnd: () => void;
  /** A chapter begins: close whatever is open, so its first step makes sense. */
  onChapter?: () => void;
  /** Close the open list and side panel, nothing else. */
  onTidy?: () => void;
  /** How long the check mark shows before the next step, ms. */
  advanceMs?: number;
}

const ON_GLOBE = '.maplibregl-canvas-container, .maplibregl-canvas';
const DRAG_PX = 24;
const POLL_MS = 120;
const DRAWER = '.tools-drawer';
/** What the card must not cover on a desktop: open lists, panels and the controls themselves. */
const OBSTACLES = '.topbar > *, .popover, .tools-drawer, .panel, .maptools > *, .search-results, .history, .timeline';
const PHONE = '(max-width: 820px)';
/** Too narrow for the drawer, the card and a side panel next to each other. */
const NARROW = '(max-width: 1240px)';

const matches = (q: string): boolean => !!window.matchMedia?.(q).matches;
const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
};
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

interface Spot {
  /** the marked control on screen; null while it has no size or no control is marked */
  rect: Rect | null;
  /** the control is hidden in a closed drawer, so the More tools button is marked instead */
  openDrawer: boolean;
  /** the control is open or on: the visitor works in a list or on the map, so nothing is dimmed */
  lit: boolean;
  card: Placement | null;
}
const NO_SPOT: Spot = { rect: null, openDrawer: false, lit: true, card: null };

const Check = () => (
  <svg className="tut-check" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" pathLength="1" />
    <path d="M7.5 12.5l3 3 6-6.5" pathLength="1" />
  </svg>
);

/**
 * Interactive tutorial: a small card over the live app, in three chapters of four steps. It asks the visitor to
 * use a tool, lights up the control to press and moves on when the app's state shows they did it. It never acts
 * for the visitor and never blocks the app: the dimmed layer takes no clicks, every step can be skipped and the
 * tutorial can be ended at any time.
 */
export default function Tutorial({ state, onEnd, onChapter, onTidy, advanceMs = 900 }: Props) {
  /** null: the chapter picker */
  const [chapter, setChapter] = useState<number | null>(null);
  /** step within the chapter; equal to its length: the chapter is finished */
  const [index, setIndex] = useState(0);
  const [finished, setFinished] = useState<string[]>([]);
  const [moves, setMoves] = useState(0);
  const [passed, setPassed] = useState(false);
  const [spot, setSpot] = useState<Spot>(NO_SPOT);
  const now: TutorialSnapshot = { ...state, globeMoved: moves };
  const latest = useRef(now);
  latest.current = now;
  const base = useRef(now);
  const card = useRef<HTMLElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  const chap = chapter === null ? null : TUTORIAL_CHAPTERS[chapter];
  const step: TutorialStep | undefined = chap?.steps[index];
  const nextChapter = chapter === null ? undefined : TUTORIAL_CHAPTERS[chapter + 1];

  // Keyboard and screen-reader users start at the card. Later steps take focus only when it would otherwise be
  // lost (the button they pressed is gone): never away from a panel or a field the visitor is using.
  useEffect(() => {
    const a = document.activeElement;
    if (chapter === null || index === 0 || !a || a === document.body || card.current?.contains(a)) heading.current?.focus({ preventScroll: true });
  }, [chapter, index]);

  const go = (steps: TutorialStep[], n: number) => {
    // pass over steps whose starting state leaves nothing to do: shown, they would say "Done" at once
    let i = n;
    for (let s = steps[i]; s?.applies && !s.applies(latest.current); s = steps[i]) i++;
    const tidy = steps[i]?.tidy;
    if (tidy === true || (tidy && matches(NARROW))) onTidy?.();
    base.current = latest.current;
    setPassed(false);
    setIndex(i);
  };
  const startChapter = (c: number) => {
    onChapter?.(); // in the same update as the first step, so the step begins on a clean app
    base.current = latest.current;
    setPassed(false);
    setIndex(0);
    setChapter(c);
  };
  const next = () => chap && go(chap.steps, index + 1);

  const over = !!chap && !step;
  useEffect(() => {
    if (over && chap) setFinished((f) => (f.includes(chap.id) ? f : [...f, chap.id]));
  }, [over, chap]);

  // the step is done when the app says so
  const isDone = !!step && step.done(now, base.current);
  useEffect(() => {
    if (isDone && !passed) setPassed(true);
  }, [isDone, passed]);
  useEffect(() => {
    if (!passed) return;
    const t = window.setTimeout(next, advanceMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passed, index, chapter, advanceMs]);

  // first step: notice the visitor turning (a real drag, not a click) or zooming the globe
  const watching = step?.id === 'globe';
  useEffect(() => {
    if (!watching) return;
    let from: { x: number; y: number } | null = null;
    const onGlobe = (e: Event) => e.target instanceof Element && !!e.target.closest(ON_GLOBE);
    const down = (e: PointerEvent) => { from = onGlobe(e) ? { x: e.clientX, y: e.clientY } : null; };
    const move = (e: PointerEvent) => {
      if (!from || Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_PX) return;
      from = null;
      setMoves((m) => m + 1);
    };
    const up = () => { from = null; };
    const wheel = (e: Event) => { if (onGlobe(e)) setMoves((m) => m + 1); };
    document.addEventListener('pointerdown', down, true);
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', up, true);
    document.addEventListener('wheel', wheel, { capture: true, passive: true });
    return () => {
      document.removeEventListener('pointerdown', down, true);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', up, true);
      document.removeEventListener('wheel', wheel, true);
    };
  }, [watching]);

  // Mark the control to press and place the card next to it. Panels and lists open, close and move while a step
  // is shown, so the page is looked at again a few times a second; React only hears about it when it changed.
  useLayoutEffect(() => {
    let marked: Element | null = null;
    const look = () => {
      const working = !!step?.working?.(latest.current);
      let el: Element | null = null;
      for (const s of step?.targets ?? []) if ((el = document.querySelector(s))) break;
      const openDrawer = !!step?.inDrawer && !el && !working && !document.querySelector(DRAWER);
      if (openDrawer) el = document.querySelector(tut('more'));
      if (el !== marked) {
        marked?.classList.remove('tut-target');
        // inside a scrolling panel the control may be out of sight
        if (el?.closest('.panel-body, .popover-body, .tools-drawer')) el.scrollIntoView?.({ block: 'center' });
      }
      el?.classList.add('tut-target'); // every time: a re-render may have rewritten the class list
      marked = el;

      const r = el ? rectOf(el) : null;
      const rect = r && r.right > r.left && r.bottom > r.top ? r : null;
      const lit = working || (!openDrawer && (el?.getAttribute('aria-expanded') === 'true' || el?.getAttribute('aria-pressed') === 'true' || !!el?.querySelector('[aria-expanded="true"]')));
      const box = card.current;
      let place: Placement | null = null;
      if (box && box.offsetWidth && !window.matchMedia?.(PHONE).matches) {
        const holder = el?.closest('.tools-drawer, .panel');
        place = placeCard({
          view: { width: window.innerWidth, height: window.innerHeight },
          card: { width: box.offsetWidth, height: box.offsetHeight },
          target: rect,
          edge: holder ? rectOf(holder) : null,
          // the result list opens under the search box: keep that space free from the start
          keepBelow: step?.id === 'search' ? 300 : 0,
          obstacles: [...document.querySelectorAll(OBSTACLES)].map(rectOf).filter((o) => o.right > o.left && o.bottom > o.top),
        });
      }
      if (box) document.documentElement.style.setProperty('--tut-h', `${box.offsetHeight}px`);
      const s: Spot = { rect, openDrawer, lit, card: place };
      setSpot((old) => (same(old, s) ? old : s));
    };
    look();
    const t = window.setInterval(look, POLL_MS);
    window.addEventListener('resize', look);
    return () => {
      window.clearInterval(t);
      window.removeEventListener('resize', look);
      marked?.classList.remove('tut-target');
    };
  }, [step]);

  const dim = !!step && !passed && !spot.lit && spot.rect;
  const at = spot.card;
  return (
    <>
      {dim && (
        <div
          className="tut-spot"
          aria-hidden="true"
          style={{ left: dim.left - 10, top: dim.top - 10, width: dim.right - dim.left + 20, height: dim.bottom - dim.top + 20 }}
        />
      )}
      <aside
        ref={card}
        className="tutorial"
        role="region"
        aria-label="Interactive tutorial"
        data-side={at?.side}
        style={at ? ({ left: at.left, top: at.top, bottom: 'auto', transform: 'none', '--tut-arrow': `${at.arrow}px` } as CSSProperties) : undefined}
      >
        <div className="tut-inner sweep" key={chapter ?? 'pick'}>
          <div className="tut-head">
            <span className="mono tut-count">
              {chap && <span>{chap.title}</span>}
              {step && <span>{`Step ${index + 1} of ${chap!.steps.length}`}</span>}
            </span>
            {(step || !chap) && <button type="button" className="link tut-end" onClick={onEnd}>End tutorial</button>}
          </div>
          {chap && (
            <div className="tut-progress" aria-hidden="true">
              {chap.steps.map((s, i) => (
                <span key={s.id} className={i < index || (i === index && passed) ? 'on' : i === index ? 'now' : ''} />
              ))}
            </div>
          )}

          <div aria-live="polite">
            <div className="tut-step" key={step?.id ?? 'end'}>
              <h2 className="tut-title" ref={heading} tabIndex={-1}>
                {step ? step.title : !chap ? 'Learn by doing' : nextChapter ? 'Chapter complete' : 'Tutorial complete'}
              </h2>
              <p className="tut-text">
                {step ? step.text
                  : !chap ? 'Three short chapters, four steps each. Choose one, or start from the beginning.'
                  : nextChapter ? 'Congratulations. You can go on to the next chapter or explore on your own.'
                  : 'Congratulations. You can now explore on your own. To see this tutorial again, press GLOBAL SAR at the top.'}
              </p>
              {step && spot.openDrawer && !passed && <p className="tut-hint">Open More tools first</p>}
            </div>
          </div>

          {!chap && (
            <ol className="tut-chapters" aria-label="Chapters">
              {TUTORIAL_CHAPTERS.map((c, i) => (
                <li key={c.id}>
                  <button type="button" className="tut-chapter" onClick={() => startChapter(i)}>
                    <span className="mono tut-num" aria-hidden="true" data-no-i18n>{i + 1}</span>
                    <b>{c.title}</b>
                    <span>{c.about}</span>
                    {finished.includes(c.id) && <span className="tut-chapter-done"><Check /><span className="sr-only">Done</span></span>}
                  </button>
                </li>
              ))}
            </ol>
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
            ) : passed ? (
              <span className="tut-done" role="status"><Check />Done</span>
            ) : (
              <button type="button" className="btn" onClick={next}>Skip this step</button>
            )}
          </div>
        </div>
      </aside>
    </>
  );
}
