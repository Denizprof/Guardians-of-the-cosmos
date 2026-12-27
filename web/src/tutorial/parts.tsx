/** The moving parts of the tutorial: the orbit that counts the steps, the beacon on the globe, the pointer that shows a gesture and the opening of a chapter. */
import { useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { onScreen } from './camera';
import { DUR, EASE_OUT, play, reducedMotion } from './motion';
import type { Gesture, Place, TutorialChapter } from './steps';

const BASE = import.meta.env.BASE_URL;
const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const Check = ({ size = 22 }: { size?: number }) => (
  <svg className="tut-check" width={size} height={size} viewBox="0 0 24 24" {...S} strokeWidth="2.5" aria-hidden="true">
    <circle cx="12" cy="12" r="10" pathLength="1" />
    <path d="M7.5 12.5l3 3 6-6.500" pathLength="1" />
  </svg>
);

/** The step was taken, but the service behind it did not answer. */
export const Alert = () => <svg className="tut-alert" width="30" height="30" viewBox="0 0 24 24" {...S} strokeWidth="2.2" aria-hidden="true"><circle cx="12" cy="12" r="10" /><path d="M12 7v6M12 16.600v.1" /></svg>;

/** What the hand does: press, drag, type, or click the globe. */
export function GestureIcon({ kind }: { kind: Gesture }) {
  const inner: Record<Gesture, ReactNode> = {
    press: <><path d="M8 4l9 8.500-4.200.5 2.500 4.700-2.100 1.100-2.500-4.800L8 17z" /><path d="M4 8l-1.500-.6M5 4.500L4 3.200M9 2V.8" opacity=".7" /></>,
    pick: <><rect x="3.500" y="4" width="4" height="4" rx="1" /><path d="M11 6h9.500M11 12h9.500M11 18h9.500" /><path d="M4 12l1.500 1.500L8.500 10.500" /><rect x="3.500" y="16" width="4" height="4" rx="1" /></>,
    drag: <><path d="M9 11V6.500a1.500 1.500 0 013 0V11m0-1a1.500 1.500 0 013 0v1.500a1.500 1.500 0 013 0V15c0 3.500-2 5.500-5 5.500-2.600 0-3.800-1-5-3L6 14.200c-.8-1.500 1-2.700 2-1.400l1 1.200" /><path d="M5 4H1.500m0 0L3 2.500M1.500 4L3 5.500M17 4h3.500m0 0L19 2.500M20.500 4L19 5.500" opacity=".7" /></>,
    type: <><rect x="2" y="6" width="20" height="12" rx="2.500" /><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M8 14h8" /></>,
    map: <><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="1.800" fill="currentColor" stroke="none" /><path d="M12 2v5M12 17v5M2 12h5M17 12h5" /></>,
  };
  return <svg className="tut-gesture" width="22" height="22" viewBox="0 0 24 24" {...S} aria-hidden="true">{inner[kind]}</svg>;
}

/** A radar satellite in a few strokes: solar wings, body, and the round reflector. */
export const SatGlyph = () => (
  <g className="sat-glyph">
    <path d="M-13 -1.800h8v3.600h-8zM5 -1.800h8v3.600h-8z" />
    <rect x="-3.600" y="-3" width="7.200" height="6" rx="1.200" />
    <path className="dish" d="M-5 6.200a7 7 0 0110 0M0 3v2" />
  </g>
);

const A = { x0: 14, x1: 306, y0: 33, top: 5 };
const onArc = (t: number) => ({ x: A.x0 + (A.x1 - A.x0) * t, y: (1 - t) ** 2 * A.y0 + 2 * t * (1 - t) * A.top + t * t * A.y0, turn: (t - 0.5) * 18 });
/**
 * Progress as one satellite pass: every step is a place under the orbit. When a step is done the satellite flies
 * over its place and the place lights up; behind it lies the strip it has already covered.
 */
export function OrbitTrack({ count, at, passed }: { count: number; at: number; passed: boolean }) {
  const t = Math.min(0.985, (at + (passed ? 0.92 : 0.12)) / count);
  const sat = onArc(at >= count ? 0.985 : t);
  const arc = `M${A.x0} ${A.y0} Q160 ${A.top} ${A.x1} ${A.y0}`;
  const covered = at >= count ? 1 : t;
  return (
    <svg className="tut-orbit" viewBox="0 0 320 44" aria-hidden="true">
      <path className="limb" d={`M${A.x0} ${A.y0 + 9} Q160 ${A.top + 9} ${A.x1} ${A.y0 + 9}`} />
      <path className="path" d={arc} />
      <path className="swath" d={`M${A.x0} ${A.y0 + 9} Q160 ${A.top + 9} ${A.x1} ${A.y0 + 9}`} pathLength="1" style={{ strokeDashoffset: 1 - covered }} />
      {Array.from({ length: count }, (_, i) => {
        const p = onArc((i + 0.5) / count);
        const state = i < at || (i === at && passed) ? 'on' : i === at ? 'now' : '';
        return (
          <g key={i} className={`station ${state}`} transform={`translate(${p.x} ${p.y + 9})`}>
            <circle className="ring" r="9" />
            <circle className="spot" r="3.400" />
          </g>
        );
      })}
      <g className="sat" style={{ transform: `translate(${sat.x}px, ${sat.y - 5}px) rotate(${sat.turn}deg)` }}>
        <path className="beam" d="M0 5L-7 15h14z" />
        <SatGlyph />
      </g>
    </svg>
  );
}

/** A place on the globe, held in its spot while the globe turns. `click`: this is where to click. */
export function Beacon({ map, place, click, tone, nudge, spot }: { map: MlMap | null; place: Place; click: boolean; tone?: 'flood'; nudge: number; spot?: RefObject<{ x: number; y: number } | null> }) {
  const el = useRef<HTMLDivElement>(null);
  const [lon, lat] = place.at;
  useLayoutEffect(() => {
    const follow = () => {
      const p = onScreen(map, [lon, lat]);
      if (spot) spot.current = p;
      if (!el.current) return;
      el.current.style.visibility = p ? 'visible' : 'hidden';
      if (p) el.current.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`;
    };
    follow();
    map?.on('move', follow);
    map?.on('resize', follow);
    return () => {
      map?.off('move', follow);
      map?.off('resize', follow);
      if (spot) spot.current = null;
    };
  }, [map, lon, lat, spot]);
  return (
    <div ref={el} className={`tut-beacon${click ? ' click' : ''}${tone ? ` ${tone}` : ''}`} aria-hidden="true" style={{ visibility: 'hidden' }}>
      <div key={nudge}>
        <i /><i /><i />
      </div>
      <b />
      <span>{place.label}</span>
    </div>
  );
}

/** The pointer that shows a gesture once. Its owner moves it (see Tutorial). */
export function DemoPointer({ hand }: { hand: RefObject<HTMLDivElement | null> }) {
  return (
    <div ref={hand} className="tut-hand" aria-hidden="true">
      <i />
      <svg width="30" height="30" viewBox="0 0 24 24"><path d="M9 11V5.500a1.600 1.600 0 013.200 0V11V9.600a1.500 1.500 0 013 0V11.500a1.500 1.500 0 013 0V15.500c0 3.600-2.200 5.700-5.400 5.700-2.700 0-4-1.100-5.200-3.200L5.300 14.300c-.9-1.600 1.100-2.900 2.200-1.500L9 14.500z" /></svg>
    </div>
  );
}

/**
 * One pass of the satellite uncovers what is inside, column by column, the way a radar image is recorded: window
 * and picture slide against each other, and the satellite rides on the column being recorded now. Without motion
 * (reduced, or no support) the content is simply there.
 */
export function RadarPass({ children, delay = DUR.step }: { children: ReactNode; delay?: number }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const q = (s: string) => root.current?.querySelector(s);
    const pass = { delay, fill: 'both' as const };
    play(q('.to-window'), [{ transform: 'translateX(-100%)' }, { transform: 'none' }], DUR.scene, pass);
    play(q('.to-picture'), [{ transform: 'translateX(100%)' }, { transform: 'none' }], DUR.scene, pass);
    play(q('.to-carrier'), [{ transform: 'translateX(-100%)' }, { transform: 'none' }], DUR.scene, pass);
    play(q('.to-sat'), [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.84 }, { opacity: 0 }], DUR.scene, pass);
    play(q('.to-edge'), [{ opacity: 1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], DUR.scene, pass);
  }, [delay]);
  return (
    <div ref={root} className="to-strip">
      <div className="to-carrier" aria-hidden="true">
        <div className="to-sat">
          <img src={`${BASE}intro/nisar.webp`} alt="" width={1173} height={529} />
          <span className="to-beam" />
        </div>
      </div>
      <div className="to-window"><div className="to-picture">{children}</div><span className="to-edge" aria-hidden="true" /></div>
    </div>
  );
}

/**
 * The opening of a chapter: a radar pass paints its title. Skip, a press anywhere or a key ends it, and that press
 * does nothing else: the app behind waits. With reduced motion it is not shown.
 */
export function ChapterOpening({ chapter, n, of, onDone }: { chapter: TutorialChapter; n: number; of: number; onDone: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const skip = useRef<HTMLButtonElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const el = root.current;
    const over = () => done.current();
    if (!el || reducedMotion() || typeof el.animate !== 'function') {
      over();
      return;
    }
    const q = (s: string) => el.querySelector(s);
    play(q('.to-idea'), [{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], DUR.step, { delay: DUR.scene + DUR.press, easing: EASE_OUT });
    el.querySelectorAll('.to-steps li').forEach((li, i) =>
      play(li, [{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], DUR.step, { delay: DUR.scene + DUR.panel + i * 70, easing: EASE_OUT }));
    let out = 0;
    const leave = () => {
      window.clearTimeout(out);
      stop();
      play(el, [{ opacity: 1 }, { opacity: 0 }], DUR.step, { easing: EASE_OUT });
      out = window.setTimeout(over, DUR.step);
    };
    skip.current?.focus({ preventScroll: true }); // so the keyboard and a screen reader know where they are
    const key = (e: KeyboardEvent) => { if (e.key !== 'Tab' && e.key !== 'Shift') { e.preventDefault(); leave(); } };
    const stop = () => {
      window.removeEventListener('pointerdown', leave, true);
      window.removeEventListener('keydown', key, true);
    };
    window.addEventListener('pointerdown', leave, true);
    window.addEventListener('keydown', key, true);
    out = window.setTimeout(leave, DUR.scene * 2 + DUR.sweep);
    return () => {
      window.clearTimeout(out);
      stop();
    };
  }, []);
  return (
    <div ref={root} className="tut-open">
      <div className="to-inner">
        <RadarPass><p className="to-num mono">{`Chapter ${n} of ${of}`}</p><p className="to-title">{chapter.title}</p></RadarPass>
        <p className="to-idea">{chapter.idea}</p>
        <ol className="to-steps">{chapter.steps.map((s, i) => <li key={s.id}><span className="mono" data-no-i18n>{i + 1}</span>{s.title}</li>)}</ol>
      </div>
      <button ref={skip} type="button" className="btn to-skip" onClick={() => done.current()}>Skip</button>
    </div>
  );
}

/** One picture per chapter: a real before/after pair (`known`: what the chapter found, for its last card: the new water, the ground that moved), the strips of a radar satellite on the globe, a mountain with the line it is measured along. */
export function ChapterArt({ id, known }: { id: string; known?: boolean }) {
  if (id === 'further' && known) return <span className="ch-art ch-quake"><img src={`${BASE}data/events/venezuela-2026/los_after.webp`} alt="" /></span>;
  if (id !== 'change') return <span className="ch-art"><img src={`${BASE}intro/${id === 'tools' ? 'chapter-globe' : 'chapter-mountain'}.webp`} alt="" width={720} height={427} /></span>;
  return (
    <span className="ch-art ch-wipe">
      <img src={`${BASE}intro/flood-before.webp`} alt="" />
      <span className="ch-after"><img src={`${BASE}intro/flood-after.webp`} alt="" />{known && <img className="ch-water" src={`${BASE}intro/flood-water.webp`} alt="" />}</span>
      <i />
    </span>
  );
}
