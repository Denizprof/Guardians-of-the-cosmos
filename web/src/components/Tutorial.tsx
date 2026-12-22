import { useEffect, useRef, useState } from 'react';

/** What the tutorial can see of the app: just enough to tell whether the visitor did what a step asks. */
export interface TutorialState {
  selectedId: string | null;
  mode: string;
  level: string;
  /** satellite layers switched on */
  layersOn: number;
  lensOn: boolean;
  /** a point was picked with the coverage probe */
  probed: boolean;
  /** changes each time a place search moves the map */
  flyNonce: number;
  assistantOpen: boolean;
  /** map tools pressed so far (measure, weather, mountain, turkey…) */
  toolsUsed: string[];
}
/** The app state plus what the tutorial watches itself: how often the visitor turned or zoomed the globe. */
export type TutorialSnapshot = TutorialState & { globeMoved: number };

export interface TutorialStep {
  id: string;
  title: string;
  text: string;
  /** CSS selector of the control to mark (a stable data-tut attribute: labels are translated, selectors are not). */
  target?: string;
  /** `now` against `base`, the snapshot taken when the step began: only what the visitor does during the step counts. */
  done: (now: TutorialSnapshot, base: TutorialSnapshot) => boolean;
  /** Given the state when the step would begin: is there anything left for the visitor to do? If not, the step is passed over. */
  applies?: (start: TutorialSnapshot) => boolean;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  { id: 'globe', title: 'Move the globe', text: 'Hold the mouse on the Earth and drag it to turn it. Use the mouse wheel to get closer or farther.', done: (n, b) => n.globeMoved > b.globeMoved },
  { id: 'investigation', title: 'Open an event', text: 'Press Investigations at the top and pick one event, for example an earthquake.', target: '[data-tut="investigations"]', done: (n) => !!n.selectedId },
  { id: 'compare', title: 'Before and after', text: 'In the panel, find Compare and press Side by side. Now you see the place before and after the event, next to each other.', target: '[data-tut="compare"]', done: (n) => !!n.selectedId && n.mode === 'side' },
  { id: 'level', title: 'Simple or detailed', text: 'Lower in the panel, press Scientific to read a more detailed explanation.', target: '[data-tut="level"]', done: (n) => !!n.selectedId && n.level === 'scientific' },
  { id: 'close', title: 'Back to the globe', text: 'Press the X at the top of the panel (or the Esc key) to go back.', done: (n) => !n.selectedId, applies: (s) => !!s.selectedId },
  { id: 'measure', title: 'Measure a distance', text: 'Open More tools at the top and press Measure. Click two places on the map: you will see how many km are between them.', target: '[data-tut="tool-measure"]', done: (n) => n.toolsUsed.includes('measure') },
  { id: 'weather', title: 'Check the weather', text: 'In More tools, press Weather and click any city. You will see its temperature and wind right now.', target: '[data-tut="tool-weather"]', done: (n) => n.toolsUsed.includes('weather') },
  { id: 'mountain', title: 'Cut a mountain open', text: 'In More tools, press Mountain cut and click on a mountain. You will see it from the side, with its layers: forest, meadow, rock and snow.', target: '[data-tut="tool-mountain"]', done: (n) => n.toolsUsed.includes('mountain') },
  { id: 'turkey', title: 'Explore Türkiye', text: 'In More tools, press Türkiye. Pick a mine like Boron and see where there is a lot of it.', target: '[data-tut="turkey"]', done: (n) => n.toolsUsed.includes('turkey') },
  { id: 'layers', title: 'Add a satellite layer', text: 'Press Satellite layers and tick one box. A small colour key shows what the colours mean.', target: '[data-tut="layers"]', done: (n, b) => n.layersOn > b.layersOn },
  { id: 'probe', title: 'What did NISAR see here?', text: 'Press Coverage probe, then click a place. You get a list of the radar pictures taken there.', target: '[data-tut="probe"]', done: (n) => n.probed, applies: (s) => !s.probed },
  { id: 'search', title: 'Find a place', text: 'Write a place name (like Ankara) in the search box and choose it. The map flies there.', target: '[data-tut="search"]', done: (n, b) => n.flyNonce !== b.flyNonce },
  { id: 'ask', title: 'Ask the assistant', text: 'Press Ask, or click the little satellite flying around the Earth, and ask a question.', target: '[data-tut="ask"]', done: (n) => n.assistantOpen, applies: (s) => !s.assistantOpen },
];

interface Props {
  state: TutorialState;
  /** "End tutorial" and the final "Close". */
  onEnd: () => void;
  /** How long "Done" shows before the next step, ms. */
  advanceMs?: number;
}

const ON_GLOBE = '.maplibregl-canvas-container, .maplibregl-canvas';
const DRAG_PX = 24;

/**
 * Interactive tutorial: a small card over the live app that asks the visitor to use each tool and moves on
 * when the app's state shows they did. It never acts for the visitor and never blocks the app: every step can
 * be skipped and the tutorial can be ended at any time.
 */
export default function Tutorial({ state, onEnd, advanceMs = 900 }: Props) {
  const [index, setIndex] = useState(0);
  const [moves, setMoves] = useState(0);
  const [passed, setPassed] = useState(false);
  const now: TutorialSnapshot = { ...state, globeMoved: moves };
  const latest = useRef(now);
  latest.current = now;
  const base = useRef(now);
  const heading = useRef<HTMLHeadingElement>(null);
  // keyboard and screen-reader users start at the card, not somewhere behind it
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);
  const step: TutorialStep | undefined = TUTORIAL_STEPS[index];

  const go = (n: number) => {
    // pass over steps whose starting state leaves nothing to do (closing an investigation that is not open):
    // shown, they would say "Done" at once and move on without the visitor having done anything
    let i = n;
    for (let s = TUTORIAL_STEPS[i]; s?.applies && !s.applies(latest.current); s = TUTORIAL_STEPS[i]) i++;
    base.current = latest.current;
    setPassed(false);
    setIndex(i);
  };

  // the step is done when the app says so
  const isDone = !!step && step.done(now, base.current);
  useEffect(() => {
    if (isDone && !passed) setPassed(true);
  }, [isDone, passed]);
  useEffect(() => {
    if (!passed) return;
    const t = window.setTimeout(() => go(index + 1), advanceMs);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passed, index, advanceMs]);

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

  // mark the control to press; it may appear later (inside a panel), so look again now and then
  const target = step?.target;
  useEffect(() => {
    if (!target) return;
    let marked: Element | null = null;
    const mark = () => {
      const el = document.querySelector(target);
      if (el !== marked) marked?.classList.remove('tut-target');
      el?.classList.add('tut-target'); // every time: a re-render may have rewritten the class list
      marked = el;
    };
    mark();
    const t = window.setInterval(mark, 500);
    return () => {
      window.clearInterval(t);
      marked?.classList.remove('tut-target');
    };
  }, [target]);

  const total = TUTORIAL_STEPS.length;
  return (
    <aside className="tutorial" role="region" aria-label="Interactive tutorial">
      <div className="tut-head">
        <span className="mono tut-count">{step ? `Step ${index + 1} of ${total}` : ''}</span>
        {step && <button type="button" className="link tut-end" onClick={onEnd}>End tutorial</button>}
      </div>
      <div className="tut-progress" aria-hidden="true">
        {TUTORIAL_STEPS.map((s, i) => (
          <span key={s.id} className={i < index || (i === index && passed) ? 'on' : i === index ? 'now' : ''} />
        ))}
      </div>
      <div aria-live="polite">
        <h2 className="tut-title" ref={heading} tabIndex={-1}>{step ? step.title : 'Tutorial complete'}</h2>
        <p className="tut-text">{step ? step.text : 'Well done! You tried every main tool. Now explore by yourself. You can start this tutorial again from About.'}</p>
      </div>
      <div className="tut-foot">
        {!step ? (
          <button type="button" className="btn primary" onClick={onEnd}>Close</button>
        ) : passed ? (
          <span className="tut-done" role="status">Done</span>
        ) : (
          <button type="button" className="btn" onClick={() => go(index + 1)}>Skip this step</button>
        )}
      </div>
    </aside>
  );
}
