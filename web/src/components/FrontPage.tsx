import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Map as MlMap } from 'maplibre-gl';
import { stopSpin } from '../map/placeData';
import { DUR, EASE_OUT, easeInOut, play, reducedMotion } from '../tutorial/motion';
import { RadarPass } from '../tutorial/parts';
import { LightScene, TrustScene, WhenSeen, WipeScene } from '../tutorial/scenes';
import Walkthrough from '../tutorial/Walkthrough';
import '../tutorial/tour.css';
import '../tutorial/front.css';
import LangSwitch from './LangSwitch';

interface Props {
  /** The live globe behind the page: it is the picture of the first screen. */
  map?: MlMap | null;
  /** "Explore the globe" / "Open the app": leave the front page for the tool. */
  onStart: () => void;
  /** Leave the front page and start the interactive tutorial (components/Tutorial.tsx) in the tool. */
  onTutorial: () => void;
  /** Leave the front page and open the introduction (components/Welcome.tsx): how radar sees, hands-on. */
  onIntro?: () => void;
  onLesson?: () => void;
}

const Arrow = () => <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9h12M10 4l5 5-5 5" /></svg>;

const IDEAS: { id: string; title: string; text: string; scene: ReactNode }[] = [
  { id: 'light', title: 'Radar shows what photos cannot', text: 'A camera needs daylight and a clear sky. Radar sends its own signal. It records the ground at night and through clouds, smoke and rain.', scene: <LightScene auto /> },
  { id: 'change', title: 'Before and after, on the same map', text: 'Each investigation puts radar images from before and after an event on the globe. It explains the difference in plain words or in scientific detail.', scene: <WipeScene auto /> },
  { id: 'trust', title: 'Every layer says what it is', text: 'Each layer has a label: an observation, a measurement we derived or an interpretation. Its source and known limits are next to the results.', scene: <TrustScene auto /> },
];

/**
 * The front page: a screen of its own, shown on a first visit above the tool. Its first screen is the live globe
 * itself, moved aside for the title; below it come three ideas that play once as they scroll into view, the
 * walkthrough of the tools, and where the data comes from. Leaving it brings the globe back to the middle.
 */
export default function FrontPage({ map = null, onStart, onTutorial, onIntro, onLesson }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const how = useRef<HTMLHeadingElement>(null);
  const [leaving, setLeaving] = useState(false);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  // the globe moves aside for the title (on a phone it rises from the bottom edge), and back to the middle when the page goes
  useEffect(() => {
    if (!map) return;
    const wide = window.innerWidth > 820;
    const aside = () => map.setPadding(wide ? { left: Math.round(window.innerWidth * 0.53), top: 0, right: 0, bottom: 0 } : { top: Math.round(window.innerHeight * 0.8), left: 0, right: 0, bottom: 0 });
    aside();
    return () => {
      const zero = { left: 0, top: 0, right: 0, bottom: 0 };
      stopSpin(map).easeTo({ padding: zero, duration: reducedMotion() ? 0 : DUR.scene, easing: easeInOut });
    };
  }, [map]);
  // behind the title the globe is a picture: its names wait until the visitor is on the map
  useEffect(() => {
    if (!map?.getStyle || !map.on) return;
    const hidden = new Set<string>();
    const hide = () => {
      for (const l of map.getStyle()?.layers ?? []) {
        if (l.type !== 'symbol' || hidden.has(l.id) || l.layout?.visibility === 'none') continue;
        hidden.add(l.id);
        map.setLayoutProperty(l.id, 'visibility', 'none');
      }
    };
    hide();
    map.on('styledata', hide);
    return () => {
      map.off('styledata', hide);
      for (const id of hidden) if (map.getLayer(id)) map.setLayoutProperty(id, 'visibility', 'visible');
    };
  }, [map]);
  // out of sight, the globe behind the page rests
  const onScroll = () => { if (map && (root.current?.scrollTop ?? 0) > window.innerHeight * 0.8) stopSpin(map); };

  const leave = (then: () => void) => () => {
    if (leaving) return;
    const out = play(root.current, [{ opacity: 1 }, { opacity: 0 }], DUR.step, { easing: EASE_OUT });
    if (!out) return then();
    setLeaving(true);
    window.setTimeout(then, DUR.step);
  };

  return (
    <div className="front" ref={root} onScroll={onScroll}>
      <section className="fp-hero">
        <header className="fp-bar">
          <div className="fp-brand">
            <b data-no-i18n>GLOBAL SAR</b>
            <span className="mono">Earth change explorer</span>
          </div>
          <div className="fp-bar-actions">
            <LangSwitch />
            <button type="button" className="btn" onClick={leave(onStart)}>Open the app</button>
          </div>
        </header>
        <div className="fp-hero-text">
          <p className="fp-kicker mono">Started at NASA Space Apps Challenge 2026</p>
          <RadarPass><h1 ref={heading} tabIndex={-1}>Watch the surface of the Earth change, through radar.</h1></RadarPass>
          <p className="fp-lede">Compare satellite images from before and after earthquakes, floods, eruptions and fires, and see what changed on the ground.</p>
          <div className="fp-actions">
            <button type="button" className="btn tut-primary fp-start" onClick={leave(onTutorial)}>Start the tutorial<Arrow /></button>
            <button type="button" className="btn fp-start" onClick={leave(onStart)}>Explore the globe</button>
            {onLesson && <button type="button" className="btn" onClick={leave(onLesson)}>Geography lesson</button>}
          </div>
          <a className="fp-jump" href="#fp-ideas" onClick={(e) => { e.preventDefault(); document.getElementById('fp-ideas')?.scrollIntoView({ block: 'start', behavior: reducedMotion() ? 'auto' : 'smooth' }); }}>See how it works<svg aria-hidden="true" width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 3v12M4 10l5 5 5-5" /></svg></a>
        </div>
      </section>

      <main className="fp-main">
        <section className="fp-section fp-ideas" id="fp-ideas" aria-label="What it is">
          {IDEAS.map((i) => (
            <div key={i.id} className="fp-idea">
              <div>
                <h2>{i.title}</h2>
                <p>{i.text}</p>
              </div>
              <WhenSeen className={`fp-scene s-${i.id}`}>{i.scene}</WhenSeen>
            </div>
          ))}
          {onIntro && (
            <div className="fp-try">
              <p>Want to go step by step? Send a pulse, move the ground, wipe a flood.</p>
              <button type="button" className="btn" onClick={leave(onIntro)}>How radar sees, in five steps</button>
            </div>
          )}
        </section>

        <section className="fp-section" id="fp-how">
          <h2 ref={how} tabIndex={-1}>Eight tools, step by step</h2>
          <p className="fp-how-text">Press the marked spot in the picture to go on. Search, Ask, Investigations, Satellite layers and Filters are in the top bar, the others in Tools.</p>
          <Walkthrough />
          <ul className="fp-moves" aria-label="Moving the globe">
            <li>Drag to turn the globe.</li>
            <li>Scroll or pinch to zoom.</li>
            <li>Right-drag, or use two fingers, to tilt.</li>
          </ul>
          <p className="fp-more">Tools also has map tools: measure a distance, draw a route, check the weather, see a mountain from the side and explore Türkiye. Every explanation has two levels, Simple and Scientific.</p>
        </section>

        <section className="fp-section fp-two">
          <div>
            <h2>Who it is for</h2>
            <p>Students and teachers, journalists, people who work on disasters and the environment, and anyone curious about our planet. You do not need to know anything about radar.</p>
          </div>
          <div>
            <h2>What it is not</h2>
            <p>It is not a live emergency alert system. Do not use it to decide whether a place is safe right now.</p>
            <p>The investigations are our own analysis of public data. They are not official NASA products.</p>
          </div>
          <div>
            <h2>Where the data comes from</h2>
            <p>NISAR radar from NASA/JPL-Caltech and ISRO, distributed by the Alaska Satellite Facility. Global layers from NASA GIBS and OPERA, ESA WorldCereal, the Joint Research Centre of the European Commission, the University of Maryland and EOX. Event catalogs from USGS, NOAA, NASA FIRMS, GDACS and the NASA Global Landslide Catalog. To see the full credits, open the app and press GLOBAL SAR at the top.</p>
          </div>
        </section>

        <section className="fp-section fp-end">
          <p className="fp-end-title">The globe is waiting.</p>
          <div className="fp-actions">
            <button type="button" className="btn tut-primary fp-start" onClick={leave(onTutorial)}>Start the tutorial<Arrow /></button>
            <button type="button" className="btn fp-start" onClick={leave(onStart)}>Explore the globe</button>
            {onLesson && <button type="button" className="btn" onClick={leave(onLesson)}>Geography lesson</button>}
          </div>
          <p className="fp-fine">Runs in your browser. No account and nothing to install.</p>
        </section>
        <footer className="fp-foot">
          <span>Global SAR, started at the NASA Space Apps Challenge 2026</span>
          <a href="https://github.com/Denizprof/Guardians-of-the-cosmos/issues" target="_blank" rel="noopener">Questions and feedback</a>
          <span>Not affiliated with or endorsed by NASA or ISRO</span>
        </footer>
      </main>
    </div>
  );
}
