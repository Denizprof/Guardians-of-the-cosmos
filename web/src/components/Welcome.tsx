import { useEffect, useRef, useState, type ReactNode } from 'react';
import { IconAsk, IconFilters, IconInvestigations, IconLayers, IconLens, IconProbe, IconSim } from './icons';

interface Props {
  /** "Explore the globe", "Skip tour", Escape: close the intro and hand over to the tool. */
  onClose: () => void;
  /** Close the intro and open the About panel, which carries the full data credits. */
  onCredits: () => void;
}

const IconSearch = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <circle cx="11" cy="11" r="7" />
    <path d="M20 20l-4-4" />
  </svg>
);

/**
 * One entry per main tool, named exactly as on its button. The first four are in the top bar, the rest in More
 * tools. Every claim here is something the app does.
 */
const TOOLS: { icon: ReactNode; name: string; text: string }[] = [
  { icon: <IconInvestigations />, name: 'Investigations', text: 'Compare radar images from before and after four real events.' },
  { icon: <IconLens />, name: 'Predictions', text: 'See where scientists expect big events. These are chances, not dates.' },
  { icon: <IconAsk />, name: 'Ask', text: 'Ask the assistant a question. The answer names its sources.' },
  { icon: <IconSearch />, name: 'Search', text: 'Find a place, an investigation or coordinates and fly there.' },
  { icon: <IconSim />, name: 'What if?', text: 'Simulate an asteroid impact, an earthquake or another event anywhere.' },
  { icon: <IconFilters />, name: 'Filters', text: 'Choose which events and which years you see on the globe.' },
  { icon: <IconLayers />, name: 'Satellite layers', text: 'Put satellite data on the globe. Each layer has a colour legend.' },
  { icon: <IconProbe />, name: 'Coverage probe', text: 'Click a point to list the radar images NISAR took there.' },
];

/** The four investigations the app ships (checked against events.json by the tests). */
const CASES: { cat: string; label: string; name: string; what: string }[] = [
  { cat: 'earthquake', label: 'Earthquake', name: 'Venezuela earthquakes', what: 'Ground motion in centimetres' },
  { cat: 'flood', label: 'Flood', name: 'Limpopo and Incomati floods', what: 'New flood water under the clouds' },
  { cat: 'volcano', label: 'Volcano', name: 'Krasheninnikov volcano', what: 'Lava fields over five months' },
  { cat: 'wildfire', label: 'Wildfire', name: 'Aspen Acres wildfire', what: 'Burned canopy in Colorado' },
];

const STEP_TITLES = ['Welcome', 'Investigations', 'Tools', 'Before you start'];
const FOCUSABLE = 'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** A radar satellite sending pulses down to the globe: the idea of the app in one picture. Decorative. */
const BASE = import.meta.env.BASE_URL;

function RadarArt() {
  // 3D render (three.js): NISAR's radar beam over Europe, North Africa and Türkiye
  return <img className="tour-art tour-art-3d" src={`${BASE}intro/nisar-earth.webp`} alt="" aria-hidden="true" width={1200} height={984} decoding="async" />;
}

/** Real NISAR radar images of the Mozambique floods, before and after, split by a swipe handle. Decorative. */
function CompareArt() {
  // small copies (900 px, about 80 KB each) of the Mozambique GCOV images; the full-size ones stay in the investigation
  return (
    <div className="tour-art tour-compare" aria-hidden="true">
      <img src={`${BASE}intro/flood-20260105.webp`} alt="" decoding="async" />
      <img className="tour-compare-after" src={`${BASE}intro/flood-20260117.webp`} alt="" decoding="async" />
      <span className="tour-compare-tag">5 Jan</span>
      <span className="tour-compare-tag right">17 Jan</span>
      <span className="tour-compare-handle" />
    </div>
  );
}

/**
 * Guided introduction shown over the (blurred) live globe on a first visit, in four short steps: what the tool
 * is, the investigations, the tools, and what to know before starting. A modal dialog: focus moves in on open
 * and to each step's heading as the step changes, stays inside while open; Escape closes it without reaching the
 * app's own Escape handling; the left and right arrow keys change step.
 */
export default function Welcome({ onClose, onCredits }: Props) {
  const [step, setStep] = useState(0);
  const dialog = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  const last = STEP_TITLES.length - 1;

  useEffect(() => {
    // focus the step heading so a screen reader reads each step from the top
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation(); // the app behind has its own Escape chain (popover, lens, panel)
        close.current();
        return;
      }
      const t = e.target as HTMLElement | null;
      const typing = t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
      if (!typing && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        e.stopPropagation();
        setStep((s) => Math.max(0, Math.min(last, s + (e.key === 'ArrowRight' ? 1 : -1))));
        return;
      }
      if (e.key !== 'Tab' || !dialog.current) return;
      const items = [...dialog.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute('disabled'));
      if (!items.length) return;
      const firstEl = items[0];
      const lastEl = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      const inside = !!active && dialog.current.contains(active);
      if (e.shiftKey ? !inside || active === firstEl || active === heading.current : !inside || active === lastEl) {
        e.preventDefault();
        (e.shiftKey ? lastEl : firstEl).focus();
      }
    };
    // capture phase on the document: runs before, and stops, the app's window-level key handling
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [last]);

  const next = () => (step === last ? onClose() : setStep(step + 1));

  return (
    <div className="welcome">
      <div ref={dialog} className="welcome-card tour sweep" role="dialog" aria-modal="true" aria-label="Global SAR introduction">
        <div className="tour-top">
          <p className="welcome-kicker">Started at NASA Space Apps Challenge 2026</p>
          {step < last && (
            <button type="button" className="link tour-skip" onClick={onClose}>
              Skip tour
            </button>
          )}
        </div>

        <div className="tour-progress" aria-hidden="true">
          {STEP_TITLES.map((t, i) => (
            <span key={t} className={i <= step ? 'on' : ''} />
          ))}
        </div>
        <p className="sr-only" aria-live="polite">{`Step ${step + 1} of ${STEP_TITLES.length}: ${STEP_TITLES[step]}`}</p>

        <div className="welcome-scroll tour-body" key={step}>
          {step === 0 && (
            <section className="tour-step tour-hero">
              <div className="tour-hero-text">
                <h1 id="welcome-title" ref={heading} tabIndex={-1}>
                  Global SAR: see how Earth changes, by radar
                </h1>
                <p className="welcome-lede">
                  Global SAR is a 3D globe. The radar images in its investigations come from NISAR, a NASA and ISRO satellite. Radar sends its own signal, so it shows things a photo cannot.
                </p>
                <ul className="tour-facts">
                  <li><b>Sees through clouds</b><span>Smoke too. It works during floods and fires.</span></li>
                  <li><b>Works day and night</b><span>It does not need sunlight.</span></li>
                  <li><b>Measures centimetres</b><span>It shows how far the ground moved in an earthquake.</span></li>
                </ul>
                <p className="tour-who">
                  <b>Who it is for:</b> students, teachers, journalists and anyone curious. You do not need to know anything about radar.
                </p>
              </div>
              <RadarArt />
            </section>
          )}

          {step === 1 && (
            <section className="tour-step">
              <h2 ref={heading} tabIndex={-1}>Start with an investigation</h2>
              <div className="tour-split">
                <div>
                  <p className="welcome-lede">
                    Each investigation compares radar images from before and after a real event. A timeline shows the dates. You can read the explanation in two ways: Simple or Scientific.
                  </p>
                  <CompareArt />
                  <p className="tour-caption">Drag the handle to compare before and after. You can also see them side by side.</p>
                </div>
                <ul className="tour-cases" aria-label="The four investigations">
                  {CASES.map((c) => (
                    <li key={c.cat} className={`tour-case cat-${c.cat}`}>
                      <span className="tour-dot" aria-hidden="true" />
                      <span>
                        <span className="tour-case-cat">{c.label}</span>
                        <b>{c.name}</b>
                        <span className="tour-case-what">{c.what}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="tour-step">
              <h2 ref={heading} tabIndex={-1}>Explore with the tools</h2>
              <p className="tour-sub">The first four are in the top bar. The other four are in More tools.</p>
              <ol className="tour-tools" aria-label="How to use the tools">
                {TOOLS.map((s) => (
                  <li key={s.name}>
                    <span className="tour-tool-icon" aria-hidden="true">{s.icon}</span>
                    <b>{s.name}</b>
                    <span className="tour-tool-text">{s.text}</span>
                  </li>
                ))}
              </ol>
              <div className="tour-gestures" aria-label="Moving the globe">
                <span><kbd>Drag</kbd> to turn the globe</span>
                <span><kbd>Scroll</kbd> or pinch to zoom</span>
                <span><kbd>Right-drag</kbd> or use two fingers to tilt</span>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="tour-step">
              <h2 ref={heading} tabIndex={-1}>Before you start</h2>
              <div className="tour-split">
                <div className="tour-note">
                  <h3>Please note</h3>
                  <p>This is not a live emergency alert system. The investigations are our own analysis, not official NASA products.</p>
                  <p>Every layer says what it is: an observation, a measurement we derived or an interpretation. Known limits are written next to the results.</p>
                </div>
                <div className="tour-sources">
                  <h3>Where the data comes from</h3>
                  <p>
                    Radar: NISAR (NASA/JPL-Caltech and ISRO), distributed by the Alaska Satellite Facility. Other layers and event records come from NASA (GIBS, FIRMS, EONET, the Global Landslide Catalog), USGS, NOAA, GDACS, the European Commission's JRC, the University of Maryland, Copernicus Sentinel imagery by EOX and OpenStreetMap.
                  </p>
                  <button type="button" className="link" onClick={onCredits}>See the full credits</button>
                </div>
              </div>
              <h3 className="tour-badges-title">Every layer carries a label</h3>
              <ul className="tour-badges" aria-label="Evidence labels">
                <li><span className="tour-badge tb-obs">Observation</span><span>What a satellite recorded, shown as NASA published it.</span></li>
                <li><span className="tour-badge tb-der">Derived measurement</span><span>A number our team computed from the radar, such as centimetres of motion.</span></li>
                <li><span className="tour-badge tb-int">Interpretation</span><span>What we think it means, with the evidence and its limits.</span></li>
              </ul>
            </section>
          )}
        </div>

        <div className="welcome-actions tour-actions">
          <button type="button" className="btn tour-back" onClick={() => setStep(step - 1)} disabled={step === 0} aria-hidden={step === 0} tabIndex={step === 0 ? -1 : 0}>
            Back
          </button>
          <span className="tour-count" aria-hidden="true">{`${step + 1} / ${STEP_TITLES.length}`}</span>
          <button type="button" className="btn primary welcome-start" onClick={next}>
            {step === last ? 'Explore the globe' : 'Next'}
          </button>
        </div>
      </div>
    </div>
  );
}
