import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { reducedMotion } from '../tutorial/motion';
import { Check, GestureIcon, OrbitTrack } from '../tutorial/parts';
import { EchoScene, LightScene, MotionScene, TrustScene, WipeScene, type SceneProps } from '../tutorial/scenes';
import type { Gesture } from '../tutorial/steps';
import '../tutorial/tour.css';

interface Props {
  /** "Explore the globe", "Skip the introduction", Escape: close the intro and hand over to the tool. */
  onClose: () => void;
  /** Close the intro and open the About panel, which carries the full data credits. */
  onCredits: () => void;
  /** Close the intro and start the interactive tutorial on the globe. */
  onTutorial?: () => void;
}

interface Slide {
  id: string;
  title: string;
  text: string;
  /** What the visitor does here. */
  ask: string;
  gesture: Gesture;
  /** What they have seen when they did it. */
  learned: string;
  Scene: (p: SceneProps) => ReactNode;
}

/** Five ideas, one per screen, each with something to try. Every claim is in the app's sources (content/explain.ts). */
export const SLIDES: Slide[] = [
  {
    id: 'light', Scene: LightScene, gesture: 'press',
    title: 'Radar works in the dark',
    text: 'A camera needs daylight and a clear sky. A radar satellite sends its own signal and records the echo.',
    ask: 'Make it night, or bring in clouds',
    learned: 'The camera sees nothing now. The radar image has not changed.',
  },
  {
    id: 'echo', Scene: EchoScene, gesture: 'press',
    title: 'Dark means no echo came back',
    text: 'The satellite looks down at an angle. What the pulse hits decides how much of it returns.',
    ask: 'Send a pulse to all three surfaces',
    learned: 'Calm water reflects the pulse away like a mirror. That is why water looks dark in a radar image.',
  },
  {
    id: 'change', Scene: WipeScene, gesture: 'drag',
    title: 'Two passes show what changed',
    text: 'These are real images from NISAR, a NASA and ISRO satellite. It returns to the same place every 12 days.',
    ask: 'Drag the line across the image',
    learned: 'The river has left its banks. Most of the new dark area is flood water.',
  },
  {
    id: 'motion', Scene: MotionScene, gesture: 'drag',
    title: 'Radar measures centimetres',
    text: 'When the ground moves away, the second echo arrives a little later. Colours show the delay.',
    ask: 'Move the ground by 12 cm',
    learned: 'One full turn of the colours is 12 cm of motion. In NASA’s picture of the Venezuela earthquakes the steps are wider: about 42 cm.',
  },
  {
    id: 'trust', Scene: TrustScene, gesture: 'press',
    title: 'Know what you are looking at',
    text: 'Every layer in the app says what kind of claim it is, and what its limits are.',
    ask: 'Open all three layers',
    learned: 'Look for these labels. They tell you how far you can trust a picture.',
  },
];
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';
/** After a success the next idea comes by itself, unless the visitor goes on trying things here. */
const ADVANCE_MS = 9000;

/**
 * The introduction, over the (blurred) live globe: how radar sees, in five hands-on diagrams. A modal dialog:
 * focus moves in on open and to each heading as the idea changes, and stays inside; Escape closes it without
 * reaching the app's own Escape handling; the left and right arrow keys change the idea (except on a slider).
 */
export default function Welcome({ onClose, onCredits, onTutorial }: Props) {
  const [step, setStep] = useState(0);
  const [won, setWon] = useState<Record<string, true>>({});
  /** the clock to the next idea runs: only right after a success, until the visitor touches anything */
  const [clock, setClock] = useState(false);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const last = SLIDES.length - 1;
  const s = SLIDES[step];
  const done = !!won[s.id];

  const go = useCallback((n: number) => {
    setClock(false);
    setStep(Math.max(0, Math.min(last, n)));
  }, [last]);
  const win = useCallback((id: string) => {
    setWon((w) => ({ ...w, [id]: true }));
    // a moment later: the press that completed the step must not stop the clock it starts
    window.setTimeout(() => setClock(true), 400);
  }, []);
  const running = clock && done && step < last && !reducedMotion();
  useEffect(() => {
    if (!running) return;
    const stop = () => setClock(false);
    const t = window.setTimeout(() => go(step + 1), ADVANCE_MS);
    window.addEventListener('pointerdown', stop, true);
    window.addEventListener('keydown', stop, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', stop, true);
      window.removeEventListener('keydown', stop, true);
    };
  }, [running, step, go]);

  useEffect(() => {
    // focus the heading so a screen reader reads each idea from the top
    heading.current?.focus({ preventScroll: true });
    dialog.current?.querySelector('.tour-body')?.scrollTo?.(0, 0);
  }, [step]);

  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // the app behind has its own Escape chain (popover, lens, panel)
        close.current();
        return;
      }
      const t = e.target as HTMLElement | null;
      const own = !!t?.closest?.('input[type="text"], textarea, select, [data-arrows]'); // sliders use the arrows themselves
      if (!own && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        e.stopPropagation();
        setClock(false);
        setStep((n) => Math.max(0, Math.min(last, n + (e.key === 'ArrowRight' ? 1 : -1))));
        return;
      }
      if (e.key !== 'Tab' || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
      if (!items.length) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && dialog.current.contains(active);
      if (e.shiftKey ? !inside || active === firstEl : !inside || active === lastEl) {
        e.preventDefault();
        (e.shiftKey ? lastEl : firstEl).focus();
      }
    };
    // capture phase on the document: runs before, and stops, the app's window-level key handling
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [last]);

  const Heading = step === 0 ? 'h1' : 'h2';
  return (
    <div className="welcome">
      <div ref={dialog} className={`tour sweep is-${s.id}`} role="dialog" aria-modal="true" aria-label="Global SAR introduction">
        <div className="tour-top">
          <p className="mono tour-kicker">How radar sees</p>
          <OrbitTrack count={SLIDES.length} at={step} passed={done} />
          <button type="button" className="link tour-skip" onClick={onClose}>Skip the introduction</button>
        </div>

        <div className="tour-body" key={s.id}>
          <div className="tour-scene"><s.Scene onDone={() => win(s.id)} /></div>
          <div className="tour-say">
            <p className="sr-only" aria-live="polite">{`Step ${step + 1} of ${SLIDES.length}`}</p>
            <Heading id="welcome-title" ref={heading} tabIndex={-1}>{s.title}</Heading>
            <p className="tour-text">{s.text}</p>
            <div aria-live="polite">
              {done ? (
                <div className="tut-won"><span className="tut-done"><Check /><span className="sr-only">Done</span></span><p>{s.learned}</p></div>
              ) : (
                <div className="tut-cue"><GestureIcon kind={s.gesture} /><span>{s.ask}</span></div>
              )}
            </div>
            {step === last && (
              <div className="tour-note">
                <p><b>Please note:</b> this is not a live emergency alert system. The investigations are our own analysis, not official NASA products.</p>
                <p>Radar images: NISAR (NASA/JPL-Caltech and ISRO), distributed by the Alaska Satellite Facility. <button type="button" className="link" onClick={onCredits}>See the full credits</button></p>
              </div>
            )}
          </div>
        </div>

        <div className="tour-actions">
          <button type="button" className="btn tour-back" onClick={() => go(step - 1)} disabled={step === 0} aria-hidden={step === 0} tabIndex={step === 0 ? -1 : 0} aria-label="Back">
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 9H3M8 4L3 9l5 5" /></svg>
            <span>Back</span>
          </button>
          <span className="tour-count mono" aria-hidden="true" data-no-i18n>{`${step + 1} / ${SLIDES.length}`}</span>
          {step < last ? (
            <button type="button" className={`btn tour-next${done ? ' tut-primary' : ''}${running ? ' runs' : ''}`} style={{ '--hold': `${ADVANCE_MS}ms` } as React.CSSProperties} onClick={() => go(step + 1)}>Next</button>
          ) : (
            <>
              <button type="button" className={`btn${onTutorial ? '' : ' tut-primary'}`} onClick={onClose}>Explore the globe</button>
              {onTutorial && <button type="button" className="btn tut-primary" onClick={onTutorial}>Start the tutorial</button>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
