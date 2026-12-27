/**
 * The hands-on diagrams that explain radar: used by the introduction (Welcome) and, playing by themselves once,
 * on the front page. Geometry and numbers follow the physics: the radar looks down at an angle; calm water
 * mirrors the pulse away; a wall and the ground send it straight back; motion of half a wavelength along the
 * line of sight (12 cm for NISAR's 24 cm waves) is one full turn of the phase, because the path is walked twice.
 */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { DUR, EASE_OUT, easeInOut, play, reducedMotion, tween } from './motion';

const BASE = import.meta.env.BASE_URL;
const img = (n: string) => `${BASE}intro/${n}.webp`;

export interface SceneProps {
  /** The visitor did what the scene asks for (called once). */
  onDone?: () => void;
  /** Play the story once without the visitor (front page). A press takes over at any time, and afterwards it is theirs. */
  auto?: boolean;
}
const useOnce = (f?: () => void) => {
  const did = useRef(false);
  const cb = useRef(f);
  cb.current = f;
  return useCallback(() => {
    if (did.current) return;
    did.current = true;
    cb.current?.();
  }, []);
};
/** Timed steps of an automatic scene; with reduced motion all of them at once. Returns how to stop it. */
function useStory(auto: boolean | undefined, steps: [number, () => void][]): () => void {
  const s = useRef(steps);
  s.current = steps;
  const running = useRef<number[]>([]);
  const stop = useCallback(() => {
    running.current.forEach((t) => window.clearTimeout(t));
    running.current = [];
  }, []);
  useEffect(() => {
    if (!auto) return;
    if (reducedMotion()) {
      s.current.forEach(([, f]) => f());
      return;
    }
    running.current = s.current.map(([ms], i) => window.setTimeout(() => s.current[i][1](), ms));
    return stop;
  }, [auto, stop]);
  return stop;
}

// ---------------------------------------------------------------- 1. light, clouds and night

/**
 * A camera and a radar satellite look at the same village; the visitor takes the light and the clear sky away.
 * The valley, the clouds and both views from above are renders of one 3D scene (design/tutorial-art). The radar view
 * is computed from it with simple scattering rules, so river, fields, trees and houses sit in the same places.
 */
export function LightScene({ onDone, auto }: SceneProps) {
  const [night, setNight] = useState(false);
  const [clouds, setClouds] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const done = useOnce(onDone);
  const pulse = useCallback(() => {
    const q = (s: string) => root.current?.querySelector(s);
    // out through the cloud, down to the ground and back
    ['.w1', '.w2', '.w3'].forEach((s, i) => play(q(s), [
      { transform: 'translate(0, 0) scale(0.45)', opacity: 0 },
      { opacity: 1, offset: 0.08 },
      { transform: 'translate(-138px, 194px) scale(2.1)', opacity: 1, offset: 0.5 },
      { transform: 'translate(0, 0) scale(0.6)', opacity: 0.7, offset: 0.94 },
      { transform: 'translate(0, 0) scale(0.45)', opacity: 0 },
    ], DUR.scene * 1.2, { delay: i * 130, easing: 'linear' }));
    play(q('.scan'), [{ transform: 'translateX(-105%)' }, { transform: 'translateX(105%)' }], DUR.scene, { delay: DUR.sweep, easing: 'linear' });
  }, []);
  useEffect(pulse, [pulse]);
  const flip = (what: 'night' | 'clouds') => {
    stop();
    if (what === 'night') setNight((v) => !v);
    else setClouds((v) => !v);
    pulse();
    done();
  };
  const stop = useStory(auto, [[900, () => { setClouds(true); pulse(); }], [3400, () => { setNight(true); pulse(); }]]);
  return (
    <div className={`sc sc-light${night ? ' night' : ''}${clouds ? ' cloudy' : ''}`} ref={root}>
      <div className="sc-stage light-stage">
        <span className="sky" /><span className="sky dark-sky" />
        <svg viewBox="0 0 640 300" aria-hidden="true">
          <g className="stars">{[[40, 30, 1.2], [88, 74, 0.9], [150, 22, 1.4], [206, 62, 0.8], [244, 16, 1], [300, 30, 1.3], [382, 18, 0.9], [420, 70, 1.1], [456, 40, 0.8], [520, 92, 1], [600, 104, 1.2], [20, 100, 0.8], [270, 92, 1], [116, 104, 1.1], [352, 84, 0.7]].map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}</g>
          <defs><radialGradient id="sun-g"><stop offset="0" stopColor="#fff" /><stop offset="0.16" stopColor="#fffbe8" /><stop offset="0.2" stopColor="#ffe9ad" stopOpacity="0.75" /><stop offset="0.45" stopColor="#ffd98a" stopOpacity="0.28" /><stop offset="1" stopColor="#ffd98a" stopOpacity="0" /></radialGradient></defs>
          <circle className="sun" cx="74" cy="52" r="92" fill="url(#sun-g)" />
        </svg>
        <img className="valley" src={img('valley-day')} alt="" width={1600} height={640} />
        <img className="valley at-night" src={img('valley-night')} alt="" width={1600} height={640} />
        <svg viewBox="0 0 640 300" aria-hidden="true">
          {/* sunlight reaches the ground and goes up to the camera */}
          <g className="rays"><path d="M96 64L432 236" /><path d="M432 236L338 60" /></g>
          <path className="cone" d="M334 52L372 238q62 22 124 0z" />
        </svg>
        <div className="clouds"><img src={img('clouds')} alt="" width={1500} height={420} /><img className="by-night" src={img('clouds')} alt="" width={1500} height={420} /></div>
        <svg viewBox="0 0 640 300" aria-hidden="true">
          <defs><linearGradient id="beam-r" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#ffd27a" stopOpacity="0.85" /><stop offset="1" stopColor="#ffd27a" stopOpacity="0.2" /></linearGradient></defs>
          <path className="beam" d="M572 32L374 240q60 24 122 0z" fill="url(#beam-r)" />
          <path className="foot" d="M374 240q60 24 122 0q-60 -22 -122 0z" />
          <g className="waves">{['w1', 'w2', 'w3'].map((w) => <path key={w} className={w} d="M548 34q4 18 26 20" />)}</g>
          <image href={img('camsat')} x="286" y="8" width="96" height="46" />
          <image href={img('nisar')} x="446" y="4" width="170" height="78" />
        </svg>
      </div>
      <div className="sc-controls">
        <button type="button" className="sc-chip" aria-pressed={night} onClick={() => flip('night')}><Moon />Make it night</button>
        <button type="button" className="sc-chip" aria-pressed={clouds} onClick={() => flip('clouds')}><CloudIcon />Bring in clouds</button>
      </div>
      <div className="sc-screens">
        <figure className="screen cam">
          <div><img src={img('valley-top')} alt="" width={800} height={413} /><img className="cover" src={img('clouds-top')} alt="" width={800} height={413} /><span className="dark" /><span className="lamps" /></div>
          <figcaption>Camera</figcaption>
        </figure>
        <figure className="screen rad">
          <div><img src={img('valley-radar')} alt="" width={800} height={413} /><span className="scan" /></div>
          <figcaption>Radar</figcaption>
        </figure>
      </div>
    </div>
  );
}
const line = { width: 18, height: 18, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
const Moon = () => <svg {...line}><path d="M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z" /></svg>;
const CloudIcon = () => <svg {...line}><path d="M7 18.500a4.500 4.500 0 01-.4-9A6 6 0 0118 10.500a4 4 0 01-.5 8z" /></svg>;

// ---------------------------------------------------------------- 2. what the echo depends on

type Surface = 'water' | 'field' | 'town';
const ZONES: { id: Surface; x: number; name: string; back: string }[] = [
  { id: 'water', x: 200, name: 'Calm water', back: 'No echo: dark' },
  { id: 'field', x: 370, name: 'Fields', back: 'A weak echo: grey' },
  { id: 'town', x: 540, name: 'Town', back: 'A strong echo: bright' },
];
const GROUND = 250;
/** The line of sight: 40 degrees from the vertical, about what NISAR uses in the middle of its strip. */
const LOS = { x: 0.643, y: 0.766 };
const REACH = 232;

export function EchoScene({ onDone, auto }: SceneProps) {
  const [seen, setSeen] = useState<Surface[]>([]);
  const [at, setAt] = useState<Surface>('water');
  const [run, setRun] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const done = useOnce(onDone);
  const zone = ZONES.find((z) => z.id === at)!;
  const landing = useRef<number[]>([]);
  useEffect(() => () => landing.current.forEach((t) => window.clearTimeout(t)), []);
  const press = (id: Surface) => { stop(); send(id); };
  const send = (id: Surface) => {
    setAt(id);
    setRun((n) => n + 1);
    // the pixel gets its brightness when the echo is back (or is not)
    const land = () => setSeen((s) => (s.includes(id) ? s : [...s, id]));
    if (reducedMotion()) land();
    else landing.current.push(window.setTimeout(land, DUR.step + 2 * DUR.sweep));
  };
  useEffect(() => { if (seen.length === ZONES.length) done(); }, [seen, done]);
  useEffect(() => {
    if (!run) return;
    const q = (s: string) => root.current?.querySelector(s);
    const dx = LOS.x * REACH;
    const dy = LOS.y * REACH;
    const leg = DUR.sweep;
    const wait = DUR.step;
    play(q('.p-in'), [{ transform: `translate(${-dx}px, ${-dy}px)`, opacity: 0 }, { opacity: 1, offset: 0.15 }, { transform: 'none', opacity: 1, offset: 0.98 }, { transform: 'none', opacity: 0 }], leg, { delay: wait, easing: 'linear' });
    const out = { delay: wait + leg, easing: 'linear' };
    if (at === 'water') play(q('.p-away'), [{ transform: 'none', opacity: 1 }, { transform: `translate(${dx}px, ${-dy}px)`, opacity: 0 }], leg, out);
    if (at === 'field') q('.p-rings')?.childNodes.forEach((r, i) => play(r as Element, [{ transform: 'scale(0.1)', opacity: 0.9 }, { transform: 'scale(1)', opacity: 0 }], leg, { delay: wait + leg + i * 120, easing: EASE_OUT }));
    if (at !== 'water') play(q('.p-back'), [{ transform: 'none', opacity: at === 'town' ? 1 : 0.5 }, { transform: `translate(${-dx}px, ${-dy}px)`, opacity: at === 'town' ? 1 : 0.35 }], leg, out);
    root.current?.querySelectorAll('.r-out').forEach((r) => play(r, [{ opacity: 0 }, { opacity: 1 }], DUR.step, { delay: wait + leg + DUR.panel, easing: EASE_OUT }));
  }, [run, at]);
  const stop = useStory(auto, [[700, () => send('water')], [3300, () => send('field')], [5900, () => send('town')]]);
  const ends = (x: number, y: number, len: number) => ({ x2: zone.x + x * len, y2: GROUND + y * len });
  return (
    <div className="sc sc-echo" ref={root}>
      <div className="sc-stage">
        <svg viewBox="10 -26 620 314" aria-hidden="true">
          <defs>
            <marker id="tip" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0l8 4-8 4z" fill="context-stroke" /></marker>
          </defs>
          {/* the three grounds: 160 wide, 10 apart (the row below the drawing uses the same numbers); the wall stands at x = 549 */}
          <image href={img('echo')} x="10" y="116" width="620" height="172" />
          <g className="echo-sat" style={{ transform: `translate(${zone.x - LOS.x * REACH}px, ${GROUND - LOS.y * REACH}px)` }}><image href={img('nisar')} width="148" height="68" transform="scale(-1 1) translate(-110 -24)" /></g>
          {run > 0 && (
            <g key={run}>
              <line className="r-in" x1={zone.x - LOS.x * REACH} y1={GROUND - LOS.y * REACH} x2={zone.x} y2={GROUND - 1} />
              {at === 'water' && <line className="r-out lost" x1={zone.x} y1={GROUND - 1} {...ends(LOS.x, -LOS.y, REACH * 0.86)} markerEnd="url(#tip)" />}
              {at === 'field' && [[-0.95, -0.3], [-0.643, -0.766], [-0.18, -0.98], [0.34, -0.94], [0.76, -0.65]].map(([x, y], i) => <line key={i} className={`r-out${i === 1 ? ' weak' : ' lost'}`} x1={zone.x} y1={GROUND - 1} {...ends(x, y, i === 1 ? 92 : 52)} markerEnd="url(#tip)" />)}
              {at === 'town' && <><path className="r-out strong" d={`M${zone.x} ${GROUND - 1}l9-11`} /><line className="r-out strong" x1={zone.x + 9} y1={GROUND - 12} x2={zone.x - LOS.x * REACH + 54} y2={GROUND - LOS.y * REACH + 52} markerEnd="url(#tip)" /></>}
              <g transform={`translate(${zone.x} ${GROUND})`}>
                {[['p-in', 1], ['p-away', -1], ['p-back', 1]].map(([k, m]) => <g key={k} className={`packet ${k}`}>{[0, 8, 16].map((d) => <path key={d} d="M-11 0q11 5 22 0" transform={`rotate(${-40 * Number(m)}) translate(0 ${-d})`} />)}</g>)}
                <g className="p-rings">{[0, 1, 2].map((i) => <path key={i} d="M-74 0a74 74 0 01148 0" />)}</g>
              </g>
            </g>
          )}
        </svg>
      </div>
      <div className="echo-row">
        {ZONES.map((z) => (
          <button key={z.id} type="button" className={`echo-pick ${z.id}${seen.includes(z.id) ? ' seen' : ''}`} aria-pressed={at === z.id && run > 0} onClick={() => press(z.id)}>
            <span className="pixel" aria-hidden="true" />
            <b>{z.name}</b>
            <span className="back">{seen.includes(z.id) ? z.back : 'Send a pulse'}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 3. before and after

/** Two real NISAR images of the same place on one brightness scale, and what the team counted as new water. */
export function WipeScene({ onDone, auto }: SceneProps) {
  const box = useRef<HTMLDivElement>(null);
  const at = useRef(50);
  const from = useRef(50);
  const travelled = useRef(0);
  const stop = useRef(() => {});
  const [water, setWater] = useState(false);
  const [value, setValue] = useState(50);
  const done = useOnce(() => { setWater(true); onDone?.(); });
  const paint = useCallback((v: number) => {
    at.current = Math.max(0, Math.min(100, v));
    box.current?.style.setProperty('--at', String(at.current));
  }, []);
  // the line crosses the picture once: this is how it is used
  useEffect(() => {
    paint(100);
    const t = window.setTimeout(() => {
      // on the front page it goes to the far side and comes back to the middle, ready for the visitor
      const path = (v: number) => (!auto ? 100 - 50 * easeInOut(v) : v < 0.62 ? 100 - 88 * easeInOut(v / 0.62) : 12 + 38 * easeInOut((v - 0.62) / 0.38));
      stop.current = tween(DUR.scene * (auto ? 3 : 1.5), (v) => paint(path(v)), {
        ease: (v) => v,
        done: () => { if (auto) setWater(true); setValue(50); },
      });
    }, reducedMotion() ? 0 : DUR.sweep);
    stop.current = () => window.clearTimeout(t); // a visitor who starts at once is not interrupted
    return () => {
      window.clearTimeout(t);
      stop.current();
    };
  }, [auto, paint]);
  const go = (v: number) => {
    travelled.current += Math.abs(v - at.current);
    paint(v);
    if (travelled.current > 45) done();
  };
  const x = (e: PointerEvent<HTMLElement>) => {
    const r = box.current!.getBoundingClientRect();
    return ((e.clientX - r.left) / r.width) * 100;
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    stop.current();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    from.current = at.current;
    go(x(e));
  };
  const key = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowLeft' ? -8 : e.key === 'ArrowRight' ? 8 : 0;
    if (!d) return;
    e.preventDefault();
    e.stopPropagation();
    stop.current();
    go(at.current + d);
    setValue(Math.round(at.current));
  };
  return (
    <div className="sc sc-wipe">
      <div className="wipe" ref={box} onPointerDown={down} onPointerMove={(e) => { if (e.buttons) go(x(e)); }} onPointerUp={() => setValue(Math.round(at.current))}>
        <img src={img('flood-after')} alt="" draggable={false} width={880} height={660} />
        <img className={`wipe-water${water ? ' on' : ''}`} src={img('flood-water')} alt="" draggable={false} width={640} height={480} />
        <img className="wipe-before" src={img('flood-before')} alt="" draggable={false} width={880} height={660} />
        <span className="wipe-tag before">5 January 2026</span>
        <span className="wipe-tag after">17 January 2026</span>
        <span className="wipe-line">
          <i role="slider" tabIndex={0} aria-label="Wipe between before and after" aria-valuemin={0} aria-valuemax={100} aria-valuenow={value} aria-orientation="horizontal" data-arrows onKeyDown={key} />
        </span>
        <span className={`wipe-key${water ? ' on' : ''}`}><i />New water, counted by our team</span>
      </div>
      <p className="sc-credit">NISAR, Limpopo River near Chókwè, Mozambique. Both images use the same brightness scale.</p>
    </div>
  );
}

// ---------------------------------------------------------------- 4. centimetres from the phase

const CYCLE_CM = 12;
const MAX_CM = 30;
/** NASA's cyclic colour table for these pictures is matplotlib's "twilight"; these are its corner colours. */
const TWILIGHT: [number, number, number][] = [[226, 217, 226], [158, 187, 201], [103, 133, 190], [94, 67, 165], [47, 20, 54], [125, 34, 79], [178, 86, 82], [206, 172, 148]];
const twilight = (t: number): [number, number, number] => {
  const f = (((t % 1) + 1) % 1) * TWILIGHT.length;
  const i = Math.floor(f);
  const a = TWILIGHT[i % TWILIGHT.length];
  const b = TWILIGHT[(i + 1) % TWILIGHT.length];
  return [0, 1, 2].map((k) => Math.round(a[k] + (b[k] - a[k]) * (f - i))) as [number, number, number];
};
const css = (t: number) => `rgb(${twilight(t).join(' ')})`;
/** The colours of one turn, ready for the pixels of the small map. */
const TURN = (() => {
  const out = new Uint32Array(256);
  const b = new Uint8Array(out.buffer);
  for (let i = 0; i < 256; i++) b.set([...twilight(i / 256), 255], i * 4);
  return out;
})();
/**
 * The ground sinks like a bowl: most in the middle, nothing at the rim. The cut through the village and the small map
 * from above use the same bowl, so the rings of the map belong to the hollow in the drawing.
 */
const BOWL = { x: 180, r: 40 };
const sinks = (x: number, y = 0) => Math.exp(-(((x - BOWL.x) / BOWL.r) ** 2 + (y / BOWL.r) ** 2));
/** How far the drawing sinks at the deepest point, in its own units per centimetre: far more than life. */
const DRAWN = 1.15;
const FRINGE = { w: 132, h: 100 };
/** The bowl from above: 160 units of the drawing are as wide as the map. */
const BUMP = (() => {
  const out = new Float32Array(FRINGE.w * FRINGE.h);
  const k = 160 / FRINGE.w;
  for (let y = 0; y < FRINGE.h; y++) for (let x = 0; x < FRINGE.w; x++) out[y * FRINGE.w + x] = sinks(BOWL.x + (x - FRINGE.w / 2) * k, (y - FRINGE.h / 2) * k);
  return out;
})();
const CUT = { w: 280, h: 100, px: 3 };
/** The village seen from the side, bent: without perspective, sinking shifts each column of the picture straight down. */
function bend(c: CanvasRenderingContext2D, picture: HTMLImageElement, cm: number) {
  const { w, h, px } = CUT;
  const k = picture.naturalWidth / (w * px);
  const step = 2;
  c.clearRect(0, 0, w * px, h * px);
  for (let x = 0; x < w * px; x += step) c.drawImage(picture, x * k, 0, step * k, picture.naturalHeight, x, sinks(x / px) * cm * DRAWN * px, step, h * px);
  // the slopes catch less light on one side
  c.globalCompositeOperation = 'source-atop';
  const slope = c.createLinearGradient(0, 0, w * px, 0);
  for (let i = 0; i <= 28; i++) {
    const x = (i / 28) * w;
    const lean = (sinks(x + 1) - sinks(x - 1)) * cm;
    slope.addColorStop(i / 28, lean > 0 ? `rgba(4, 7, 13, ${Math.min(0.5, lean * 0.55).toFixed(3)})` : 'rgba(4, 7, 13, 0)');
  }
  c.fillStyle = slope;
  c.fillRect(0, 0, w * px, h * px);
  c.globalCompositeOperation = 'source-over';
}
const context = (el: HTMLCanvasElement | null) => (typeof CanvasRenderingContext2D === 'undefined' ? null : (el?.getContext('2d') ?? null));
const PERIOD = 104;
const wavePath = (() => {
  let d = 'M-420 0';
  for (let x = -420; x <= 560; x += 6) d += `L${x} ${(-Math.sin((x / PERIOD) * 2 * Math.PI) * 22).toFixed(1)}`;
  return d;
})();

export function MotionScene({ onDone, auto }: SceneProps) {
  const [cm, setCm] = useState(0);
  const [real, setReal] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const cut = useRef<HTMLCanvasElement>(null);
  const [village, setVillage] = useState<HTMLImageElement | null>(null);
  const pixels = useRef<ImageData | null>(null);
  const stop = useRef(() => {});
  const done = useOnce(() => { setReal(true); onDone?.(); });
  const turns = cm / CYCLE_CM;
  useEffect(() => {
    const el = new Image();
    el.onload = () => setVillage(el);
    el.src = img('ground');
    return () => { el.onload = null; };
  }, []);
  useEffect(() => {
    const c = context(cut.current);
    if (c && village) bend(c, village, cm);
  }, [village, cm]);
  useEffect(() => {
    const c = context(canvas.current);
    if (!c) return;
    const map = (pixels.current ??= c.createImageData(FRINGE.w, FRINGE.h));
    const out = new Uint32Array(map.data.buffer);
    for (let i = 0; i < out.length; i++) out[i] = TURN[(BUMP[i] * turns * 256) & 255];
    c.putImageData(map, 0, 0);
  }, [turns]);
  // the ground twitches once: it can be moved
  useEffect(() => {
    if (reducedMotion()) {
      if (auto) { setCm(MAX_CM * 0.8); setReal(true); }
      return;
    }
    const t = window.setTimeout(() => {
      stop.current = tween(DUR.scene * (auto ? 3 : 1), (v) => setCm(auto ? 24 * easeInOut(v) : 4 * Math.sin(Math.PI * v)), { ease: (v) => v, done: () => { if (auto) setReal(true); else setCm(0); } });
    }, DUR.sweep);
    stop.current = () => window.clearTimeout(t);
    return () => {
      window.clearTimeout(t);
      stop.current();
    };
  }, [auto]);
  const move = (v: number) => {
    stop.current();
    setCm(v);
    if (v >= CYCLE_CM) done();
  };
  // the beam ends on the ground, wherever that is now
  const ground = Array.from({ length: 21 }, (_, i) => 118 + i * 6.2).map((x) => `${x.toFixed(1)} ${(139 + sinks(x) * cm * DRAWN).toFixed(1)}`);
  return (
    <div className="sc sc-motion">
      <div className="sc-stage motion-stage">
        <canvas ref={cut} className="cut" width={CUT.w * CUT.px} height={CUT.h * CUT.px} aria-hidden="true" />
        <svg viewBox="0 -40 640 240" aria-hidden="true">
          <defs>
            <clipPath id="scope"><rect x="296" y="-26" width="332" height="212" rx="12" /></clipPath>
            <linearGradient id="beam-m" x1="0" y1="0" x2="0.6" y2="1"><stop offset="0" stopColor="#ffd27a" stopOpacity="0.75" /><stop offset="1" stopColor="#ffd27a" stopOpacity="0.16" /></linearGradient>
          </defs>
          <path d={`M88 0L${ground.join('L')}z`} fill="url(#beam-m)" />
          <path className="old-ground" d="M110 139h140" />
          <image href={img('nisar')} x="-4" y="-34" width="138" height="64" />
          {/* the two echoes as they arrive: the second one is late by twice the motion */}
          <rect x="296" y="-26" width="332" height="212" rx="12" className="scope" />
          <g clipPath="url(#scope)">
            <path className="axis" d="M296 34h332M296 130h332" />
            <g transform="translate(334 34)"><path className="wave first" d={wavePath} /></g>
            <g style={{ transform: `translate(${334 + turns * PERIOD}px, 130px)` }}><path className="wave second" d={wavePath} /></g>
            <path className="lag" d={`M360 34V162M${360 + turns * PERIOD} 108V162`} />
            {turns > 0.12 && <path className="lag-bar" d={`M360 162H${360 + turns * PERIOD}`} />}
          </g>
        </svg>
        <span className="tag t1">First pass</span>
        <span className="tag t2">12 days later</span>
        <span className="tag larger">Drawn much larger than life</span>
      </div>
      <div className="motion-row">
        <label className="motion-slider">
            <span>Ground moves away <b className="mono" data-no-i18n>{cm.toFixed(0)} cm</b></span>
            <input type="range" min={0} max={MAX_CM} step={0.5} value={cm} aria-label="Ground motion away from the satellite, in centimetres" data-arrows onChange={(e) => move(Number(e.target.value))} style={{ '--v': `${(cm / MAX_CM) * 100}%`, '--mark': `${(CYCLE_CM / MAX_CM) * 100}%` } as React.CSSProperties} />
            <span className="cycle"><i style={{ background: `linear-gradient(90deg, ${Array.from({ length: 17 }, (_, i) => css(i / 16)).join(', ')})` }} /><em style={{ left: `${((turns % 1) || (turns >= 1 ? 1 : 0)) * 100}%`, background: css(turns) }} /></span>
            <span className="cycle-ends mono" data-no-i18n><i>0 cm</i><i>12 cm</i></span>
        </label>
        <figure className="fringe"><canvas ref={canvas} width={FRINGE.w} height={FRINGE.h} aria-hidden="true" /><figcaption>The same ground from above</figcaption></figure>
        <figure className={`fringe real${real ? ' on' : ''}`}><div><img className="veiled" src={img('fringes')} alt="" width={800} height={575} /><img className="clear" src={img('fringes')} alt="" width={800} height={575} /></div><figcaption>{real ? <><b>Venezuela, June 2026</b> <span>In this NASA picture one full turn is about 42 cm.</span></> : 'Reach 12 cm to see a real one'}</figcaption></figure>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- 5. what kind of claim it is

export const LAYERS: { id: 'obs' | 'der' | 'int'; name: string; text: string }[] = [
  { id: 'obs', name: 'Observation', text: 'What the satellite recorded, shown as NASA published it.' },
  { id: 'der', name: 'Derived measurement', text: 'What our team calculated from it: where new water appeared.' },
  { id: 'int', name: 'Interpretation', text: 'What we think it means: the river flooded the fields along its banks.' },
];
export function TrustScene({ onDone, auto }: SceneProps) {
  const [on, setOn] = useState(-1);
  const [seen, setSeen] = useState<number[]>([]);
  const done = useOnce(onDone);
  const press = (i: number) => { stop(); pick(i); };
  const pick = (i: number) => {
    setOn(i);
    setSeen((s) => (s.includes(i) ? s : [...s, i]));
  };
  useEffect(() => { if (seen.length === LAYERS.length) done(); }, [seen, done]);
  const stop = useStory(auto, [[900, () => pick(0)], [2600, () => pick(1)], [4300, () => pick(2)]]);
  return (
    <div className="sc sc-trust">
      <div className={`stack s${on}`} aria-hidden="true">
        <span className="plane p0"><img src={img('flood-browse')} alt="" /></span>
        <span className="plane p1"><img src={img('flood-water')} alt="" /></span>
        <span className="plane p2"><svg viewBox="0 0 640 480"><path d="M36 40C120 20 150 110 190 130s150 10 250 110 140 90 176 110l-20 110c-90 10-170-30-220-110S150 260 90 200 10 90 36 40z" /></svg></span>
      </div>
      <div className="trust-list">
        {LAYERS.map((l, i) => (
          <button key={l.id} type="button" className={`trust t-${l.id}${seen.includes(i) ? ' seen' : ''}`} aria-pressed={on === i} aria-expanded={seen.includes(i)} onClick={() => press(i)}>
            <b>{l.name}</b>
            <span>{l.text}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** Mount a scene when it scrolls into view, so its story starts in front of the visitor. */
export function WhenSeen({ children, className }: { children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (seen || !el.current) return;
    const o = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setSeen(true); }, { threshold: 0.35 });
    o.observe(el.current);
    return () => o.disconnect();
  }, [seen]);
  return <div ref={el} className={`${className ?? ''}${seen ? ' seen' : ''}`}>{seen ? children : null}</div>;
}
