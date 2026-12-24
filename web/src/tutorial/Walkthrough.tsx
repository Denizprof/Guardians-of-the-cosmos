/**
 * The front page walkthrough: eight tools on real screenshots of the app. For every step the picture moves to the
 * control, four corners close in on it and the visitor presses it to go on. The first tool in view plays by itself
 * once; any press takes over, and nothing plays under reduced motion.
 */
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { IconAsk, IconFilters, IconInvestigations, IconLayers, IconLens, IconProbe, IconSim } from '../components/icons';
import { reducedMotion } from './motion';
import { Check } from './parts';

const BASE = import.meta.env.BASE_URL;
const W = 1200;
const H = 750;
/** left, top, width, height of the control in the 1200 x 750 screenshot */
type Box = [number, number, number, number];
export interface WalkStep { say: string; box: Box }
export interface WalkTool { id: string; name: string; icon: ReactNode; text: string; steps: WalkStep[]; caption: string }

const IconSearch = () => (
  <svg className="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.200" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
);

/** Named exactly as on the buttons. Every sentence is something the app does. */
export const WALK: WalkTool[] = [
  {
    id: 'investigations', name: 'Investigations', icon: <IconInvestigations />,
    text: 'Radar images from before and after a real event, with an explanation of what changed.',
    steps: [
      { say: 'Press Investigations, choose an event type and open its NISAR radar investigation.', box: [540, 11, 40, 38] },
      { say: 'Drag the handle to compare before and after.', box: [364, 351, 48, 48] },
      { say: 'Click a date on the timeline to change an image.', box: [14, 630, 758, 88] },
      { say: 'Read the explanation in plain words, or press Scientific.', box: [1015, 496, 158, 36] },
    ],
    caption: 'The Limpopo and Incomati floods: radar before and after, split by the handle.',
  },
  {
    id: 'predictions', name: 'Predictions', icon: <IconLens />,
    text: 'Where scientists expect big events in the coming years. Nobody can say the exact date.',
    steps: [
      { say: 'Press Predictions. Circles appear on the globe.', box: [581, 11, 38, 38] },
      { say: 'Click a circle.', box: [438, 388, 52, 52] },
      { say: 'Read the chance, the time window and the source.', box: [804, 316, 330, 238] },
    ],
    caption: 'A forecast for the Marmara Sea, with its source.',
  },
  {
    id: 'ask', name: 'Ask', icon: <IconAsk />,
    text: 'An assistant that answers questions about radar, NISAR and the app.',
    steps: [
      { say: 'Press Ask, or click the satellite circling the globe.', box: [621, 11, 38, 38] },
      { say: 'Type a question, or pick one of the examples.', box: [804, 568, 368, 58] },
      { say: 'Look under the answer: it names its sources.', box: [817, 403, 341, 34] },
    ],
    caption: 'The assistant answering a question, with its sources.',
  },
  {
    id: 'search', name: 'Search', icon: <IconSearch />,
    text: 'The quickest way to a place, an investigation or exact coordinates.',
    steps: [
      { say: 'Type a place, the name of an investigation or coordinates such as 41.0, 29.0.', box: [297, 10, 305, 42] },
      { say: 'Choose a result. The map flies there.', box: [300, 58, 298, 52] },
    ],
    caption: 'Searching for Istanbul.',
  },
  {
    id: 'whatif', name: 'What if?', icon: <IconSim />,
    text: 'Try out an event that has not happened and see its effects on the map. The result is a simulation, not a forecast.',
    steps: [
      { say: 'Open More tools and press What if?', box: [662, 11, 36, 38] },
      { say: 'Choose an event and pick a place on the globe.', box: [312, 299, 152, 152] },
      { say: 'Set its size and speed, then press Validate and run.', box: [803, 432, 136, 37] },
      { say: 'Play it back and see how far each effect reaches.', box: [17, 537, 560, 193] },
    ],
    caption: 'A simulated asteroid impact and its effects.',
  },
  {
    id: 'filters', name: 'Filters', icon: <IconFilters />,
    text: 'Choose which events you see on the globe.',
    steps: [
      { say: 'Open More tools and press Filters.', box: [21, 391, 224, 38] },
      { say: 'Tick the kinds of event you want to see.', box: [274, 143, 296, 170] },
      { say: 'Switch event catalogs on or off: earthquakes, tsunamis, active fires, eruptions, flood alerts and landslides.', box: [274, 404, 296, 200] },
    ],
    caption: 'The Filters panel: categories, event catalogs and years.',
  },
  {
    id: 'layers', name: 'Satellite layers', icon: <IconLayers />,
    text: 'Any of 20 global datasets over the globe, from daily true-colour imagery to flood water, night lights and crop types.',
    steps: [
      { say: 'Open More tools and press Satellite layers.', box: [20, 431, 224, 38] },
      { say: 'Tick a layer.', box: [274, 379, 312, 38] },
      { say: 'Move the slider to see the globe through it.', box: [412, 414, 176, 30] },
      { say: 'Read the legend: it says what each colour means.', box: [300, 450, 284, 162] },
    ],
    caption: 'The vegetation greenness layer with its colour legend.',
  },
  {
    id: 'probe', name: 'Coverage probe', icon: <IconProbe />,
    text: 'What NISAR recorded at any point on Earth.',
    steps: [
      { say: 'Open More tools and press Coverage probe.', box: [21, 471, 224, 38] },
      { say: 'Click a point on the globe.', box: [281, 304, 54, 54] },
      { say: 'The panel lists the radar images taken there, with their dates.', box: [803, 124, 368, 136] },
      { say: 'Press Prev and Next to see each one on the map.', box: [980, 281, 184, 38] },
    ],
    caption: 'The coverage probe near Ankara, with the radar images taken there.',
  },
];

const STEP_MS = 3400;
/** The picture's scale and position (in shares of the stage) that bring a control to the middle. */
function view([x, y, w, h]: Box) {
  const s = Math.max(1.12, Math.min(2.3, W / (w * 2.1), H / (h * 2.1)));
  const at = (c: number, full: number) => Math.min(0, Math.max(1 - s, 0.5 - (c / full) * s));
  const tx = at(x + w / 2, W);
  const ty = at(y + h / 2, H);
  // the control as it then lies on the stage
  const pad = 0.008;
  const l = (x / W) * s + tx - pad;
  const t = (y / H) * s + ty - pad * 1.6;
  return { s, tx, ty, l, t, r: ((x + w) / W) * s + tx + pad, b: ((y + h) / H) * s + ty + pad * 1.6 };
}

export default function Walkthrough() {
  const [tool, setTool] = useState(0);
  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [started, setStarted] = useState(false);
  const [seen, setSeen] = useState<Record<string, true>>({});
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const t = WALK[tool];
  const last = step === t.steps.length - 1;
  const v = view(t.steps[step].box);

  useEffect(() => { if (last) setSeen((s) => ({ ...s, [t.id]: true })); }, [last, t.id]);
  // the first tool shows itself when the stage comes into view
  useEffect(() => {
    if (started || !root.current || typeof IntersectionObserver === 'undefined') return;
    const o = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      setStarted(true);
      if (!reducedMotion()) setPlaying(true);
    }, { threshold: 0.5 });
    o.observe(root.current);
    return () => o.disconnect();
  }, [started]);
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => { if (last) setPlaying(false); else setStep(step + 1); }, STEP_MS);
    return () => window.clearTimeout(id);
  }, [playing, step, last]);

  const pick = useCallback((i: number, play = true) => {
    setTool(i);
    setStep(0);
    setStarted(true);
    setPlaying(play && !reducedMotion());
    const tab = tabs.current?.children[i] as HTMLElement | undefined;
    tabs.current?.scrollTo?.({ left: (tab?.offsetLeft ?? 0) - 24, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, []);
  const goTo = (i: number) => { setPlaying(false); setStarted(true); setStep(i); };
  const press = () => (last ? pick((tool + 1) % WALK.length, false) : goTo(step + 1));
  const onKey = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowRight' ? tool + 1 : e.key === 'ArrowLeft' ? tool - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? WALK.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const i = (to + WALK.length) % WALK.length;
    pick(i, false);
    (tabs.current?.children[i] as HTMLElement | undefined)?.focus({ preventScroll: true });
  };
  const pos = (x: number, y: number): CSSProperties => ({ transform: `translate(${(x * 100).toFixed(3)}cqw, ${(y * 100).toFixed(3)}cqh)` });

  return (
    <div className="walk" ref={root}>
      <div className="walk-tabs" role="tablist" aria-label="The tools" ref={tabs} onKeyDown={onKey}>
        {WALK.map((w, i) => (
          <button key={w.id} type="button" role="tab" id={`walk-${w.id}`} aria-selected={i === tool} aria-controls="walk-panel" tabIndex={i === tool ? 0 : -1} onClick={() => pick(i)}>
            {w.icon}
            <span>{w.name}</span>
            {seen[w.id] && <Check size={16} />}
          </button>
        ))}
      </div>
      <div className="walk-main" role="tabpanel" id="walk-panel" aria-labelledby={`walk-${t.id}`}>
        <div className="walk-say" key={t.id}>
          <h3>{t.name}</h3>
          <p>{t.text}</p>
          <ol className="walk-steps">
            {t.steps.map((s, i) => (
              <li key={s.say} className={i === step ? 'now' : i < step ? 'on' : ''}>
                <button type="button" aria-current={i === step ? 'step' : undefined} onClick={() => goTo(i)}>
                  <span className="mono" aria-hidden="true" data-no-i18n>{i + 1}</span>
                  <span>{s.say}</span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <figure className="walk-stage">
          <div className="walk-view">
            <div className="walk-cam" style={{ transform: `translate(${(v.tx * 100).toFixed(3)}%, ${(v.ty * 100).toFixed(3)}%) scale(${v.s.toFixed(4)})` }}>
              <img key={t.id} src={`${BASE}front/${t.id}.webp`} alt="" width={W} height={H} loading="lazy" decoding="async" />
            </div>
            {started && (
              <>
                <i className="wc tl" style={pos(v.l, v.t)} /><i className="wc tr" style={pos(v.r, v.t)} /><i className="wc br" style={pos(v.r, v.b)} /><i className="wc bl" style={pos(v.l, v.b)} />
                <span className="walk-hand" aria-hidden="true" style={pos((v.l + v.r) / 2, (v.t + v.b) / 2)}><i key={`${tool}-${step}`} /></span>
                <button type="button" className="walk-hot" style={{ left: `${v.l * 100}%`, top: `${v.t * 100}%`, width: `${(v.r - v.l) * 100}%`, height: `${(v.b - v.t) * 100}%` }} onClick={press} aria-label={last ? 'Next tool' : 'Next step'} title={last ? 'Next tool' : 'Next step'} />
              </>
            )}
            <span className="walk-bar" aria-hidden="true">{t.steps.map((s, i) => <i key={s.say} className={i < step || (last && !playing) ? 'on' : i === step ? (playing ? 'runs' : 'now') : ''} style={{ '--hold': `${STEP_MS}ms` } as CSSProperties} />)}</span>
          </div>
          <figcaption>
            <span>{t.caption}</span>
            <button type="button" className="btn walk-play" onClick={() => { if (playing) setPlaying(false); else { if (last) setStep(0); setStarted(true); setPlaying(true); } }}>
              {playing ? 'Pause' : last ? 'Play again' : 'Play'}
            </button>
          </figcaption>
        </figure>
      </div>
    </div>
  );
}
