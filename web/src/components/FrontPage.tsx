import { useEffect, useRef } from 'react';
import LangSwitch from './LangSwitch';

interface Props {
  /** "Explore the globe" / "Open the app": leave the front page for the tool. */
  onStart: () => void;
  /** Leave the front page and start the interactive tutorial (components/Tutorial.tsx) in the tool. */
  onTutorial: () => void;
}

const BASE = import.meta.env.BASE_URL;

/**
 * One entry per tool, named exactly as on its button (the first four are in the top bar, the rest in More tools), with the steps to use it and a screenshot of the
 * real app (public/front, taken from the running tool). Every sentence is something the app does.
 */
const TOOLS: { n: string; id: string; name: string; text: string; steps: string[]; caption: string }[] = [
  {
    n: '01', id: 'investigations', name: 'Investigations',
    text: 'Compare radar images from before and after a real event, and read what changed.',
    steps: [
      'Press Investigations and choose an event type.',
      'Press NISAR radar investigation in the panel.',
      'Drag the handle on the map to compare before and after. You can also press Side by side or Overlay.',
      'Click a date on the timeline to change an image.',
      'Read the explanation. Choose Simple or Scientific.',
    ],
    caption: 'The Limpopo and Incomati floods: radar before and after, split by the handle.',
  },
  {
    n: '02', id: 'predictions', name: 'Predictions',
    text: 'See where scientists expect big events in the coming years. Nobody can say the exact date.',
    steps: [
      'Press Predictions. Circles appear on the globe.',
      'Click a circle to read the chance, the time window and the source.',
      'Press Predictions again to go back.',
    ],
    caption: 'A forecast for the Marmara Sea, with its source.',
  },
  {
    n: '03', id: 'ask', name: 'Ask',
    text: 'Ask the built-in assistant about radar, NISAR or the app.',
    steps: [
      'Press Ask, or click the satellite circling the globe.',
      'Type a question, or pick one of the examples.',
      'Every answer names its sources. Without a source, the assistant says so and does not guess.',
    ],
    caption: 'The assistant answering a question, with its sources.',
  },
  {
    n: '04', id: 'search', name: 'Search',
    text: 'Fly straight to a place, an investigation or coordinates.',
    steps: [
      'Type a place name and choose a result. The map flies there.',
      'Type the name of an investigation to open it.',
      'Type coordinates, such as 41.0, 29.0, to go to an exact point.',
    ],
    caption: 'Searching for Istanbul.',
  },
  {
    n: '05', id: 'whatif', name: 'What if?',
    text: 'Try out an event that has not happened and see its effects on the map.',
    steps: [
      'Open More tools and press What if?',
      'Choose an event, such as an asteroid impact or an earthquake.',
      'Press Pick on the globe, then click a place.',
      'Press Validate and run. The result is a simulation, not a forecast.',
    ],
    caption: 'A simulated asteroid impact and its effects.',
  },
  {
    n: '06', id: 'filters', name: 'Filters',
    text: 'Choose which events you see on the globe.',
    steps: [
      'Open More tools and press Filters.',
      'Tick what you want to see, such as geohazards, fire and forests, or water.',
      'Switch event catalogs on or off: earthquakes, tsunamis, active fires, eruptions, flood alerts and landslides.',
      'Set a range of years.',
      'Click a dot on the globe to read about that event.',
    ],
    caption: 'The Filters panel: categories, event catalogs and years.',
  },
  {
    n: '07', id: 'layers', name: 'Satellite layers',
    text: 'Lay any of 20 global datasets over the globe, from daily true-colour imagery to flood water, night lights and crop types.',
    steps: [
      'Open More tools, press Satellite layers and tick a layer.',
      'Move the slider under it to make the layer more or less transparent.',
      'Read the colour legend to see what each colour means.',
      'Press the i button to read what a layer shows and what its limits are.',
    ],
    caption: 'The vegetation greenness layer with its colour legend.',
  },
  {
    n: '08', id: 'probe', name: 'Coverage probe',
    text: 'Find out what NISAR recorded at any point on Earth.',
    steps: [
      'Open More tools, press Coverage probe, then click a point on the globe.',
      'The panel lists the radar images taken there, with their dates.',
      'Press Prev and Next to see each one on the map.',
    ],
    caption: 'The coverage probe near Ankara, with the radar images taken there.',
  },
];

/**
 * The front page: a screen of its own, shown on a first visit instead of the tool. It says what Global SAR is,
 * who it is for, what it is not, how to use each tool step by step and where the data comes from, and ends
 * with "Explore the globe". The tool loads behind it (inert), so the globe is ready when the visitor arrives.
 */
export default function FrontPage({ onStart, onTutorial }: Props) {
  const heading = useRef<HTMLHeadingElement>(null);
  const how = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  return (
    <div className="front">
      <header className="fp-bar">
        <div className="fp-brand">
          <b data-no-i18n>GLOBAL SAR</b>
          <span className="mono">Earth change explorer</span>
        </div>
        <div className="fp-bar-actions">
          <LangSwitch />
          <button type="button" className="btn primary" onClick={onStart}>Open the app</button>
        </div>
      </header>

      <main className="fp-main">
        <section className="fp-hero">
          <div className="fp-hero-text">
            <p className="fp-kicker">Started at NASA Space Apps Challenge 2026</p>
            <h1 ref={heading} tabIndex={-1}>Watch the surface of the Earth change, through radar.</h1>
            <p className="fp-lede">Global SAR is a globe you can explore. It compares satellite images from before and after earthquakes, floods, eruptions and fires. You see what changed on the ground.</p>
            <p className="fp-sub">The radar images in the investigations come from NISAR, a NASA and ISRO satellite. It sees through clouds and darkness. It returns to the same place every 12 days.</p>
            <a className="btn fp-jump" href="#fp-how" onClick={(e) => { e.preventDefault(); document.getElementById('fp-how')?.scrollIntoView({ block: 'start' }); how.current?.focus({ preventScroll: true }); }}>How to use it</a>
          </div>
          {/* 3D render of a radar satellite and its beam over Europe and North Africa: an illustration, not a photograph */}
          <img className="fp-art" src={`${BASE}intro/nisar-earth.webp`} alt="" aria-hidden="true" width={1200} height={984} decoding="async" />
        </section>

        <section className="fp-section">
          <h2 className="fp-label">What it is</h2>
          <div className="fp-cols">
            <div>
              <h3>Radar shows what photos cannot</h3>
              <p>A camera needs daylight and a clear sky. Radar sends its own signal. It records the ground at night and through clouds, smoke and rain.</p>
            </div>
            <div>
              <h3>Before and after, side by side</h3>
              <p>Each investigation puts radar images from before and after an event on the globe. It explains the difference in plain words or in scientific detail.</p>
            </div>
            <div>
              <h3>Every layer says what it is</h3>
              <p>Each layer has a label: an observation, a measurement we derived or an interpretation. Its source and known limits are next to the results.</p>
            </div>
          </div>
        </section>

        <section className="fp-section fp-two">
          <div>
            <h2 className="fp-label">Who it is for</h2>
            <p className="fp-big">Students and teachers, journalists, people who work on disasters and the environment, and anyone curious about our planet.</p>
          </div>
          <div>
            <h2 className="fp-label">What it is not</h2>
            <p>It is not a live emergency alert system. Do not use it to decide whether a place is safe right now.</p>
            <p>The investigations are our own analysis of public data. They are not official NASA products.</p>
          </div>
        </section>

        <section className="fp-section" id="fp-how">
          <h2 className="fp-label" ref={how} tabIndex={-1}>How to use it</h2>
          <p className="fp-how-title">Eight tools: four in the top bar, four in More tools.</p>
          <ul className="fp-moves" aria-label="Moving the globe">
            <li>Drag to turn the globe.</li>
            <li>Scroll or pinch to zoom.</li>
            <li>Right-drag, or use two fingers, to tilt.</li>
          </ul>
          <ol className="fp-tools" aria-label="The tools">
            {TOOLS.map((t) => (
              <li key={t.id} className="fp-tool">
                <figure className="fp-shot">
                  <img src={`${BASE}front/${t.id}.webp`} alt="" width={1200} height={750} loading="lazy" decoding="async" />
                  <figcaption>{t.caption}</figcaption>
                </figure>
                <div className="fp-tool-text">
                  <span className="fp-num" aria-hidden="true" data-no-i18n>{t.n}</span>
                  <h3>{t.name}</h3>
                  <p>{t.text}</p>
                  <ol className="fp-steps">
                    {t.steps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ol>
                </div>
              </li>
            ))}
          </ol>
          <p className="fp-levels">More tools also has map tools: measure a distance, draw a route, check the weather, cut a mountain open and explore Türkiye.</p>
          <p>Every explanation has two levels, Simple and Scientific. You can switch at any time. The app is in English and Turkish.</p>
        </section>

        <section className="fp-section">
          <h2 className="fp-label">Where the data comes from</h2>
          <p className="fp-sources">NISAR radar from NASA/JPL-Caltech and ISRO, distributed by the Alaska Satellite Facility. Global layers from NASA GIBS and OPERA, ESA WorldCereal, the Joint Research Centre of the European Commission, the University of Maryland and EOX. Event catalogs from USGS, NOAA, NASA FIRMS, GDACS and the NASA Global Landslide Catalog. To see the full credits, open the app and press GLOBAL SAR at the top.</p>
        </section>

        <section className="fp-section fp-end">
          <p className="fp-end-title">That is all you need to know. The globe is waiting.</p>
          <div className="fp-end-actions">
            <button type="button" className="btn primary fp-start" onClick={onStart}>
              Explore the globe
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h12M10 4l5 5-5 5" /></svg>
            </button>
            <button type="button" className="link fp-tour" onClick={onTutorial}>Take the interactive tutorial</button>
          </div>
          <p className="fp-fine">Runs in your browser. No account and nothing to install.</p>
        </section>
      </main>

      <footer className="fp-foot">
        <span>Global SAR, started at the NASA Space Apps Challenge 2026</span>
        <span>Not affiliated with or endorsed by NASA or ISRO</span>
      </footer>
    </div>
  );
}
