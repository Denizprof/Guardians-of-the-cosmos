// The interactive tutorial (components/Tutorial.tsx, tutorial/steps.ts): three chapters on the live globe. A
// step shows one action at a time, marks its control and moves on when the app's state shows it was done and there was
// time to read what it says.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import Tutorial, { TUTORIAL_CHAPTERS, TUTORIAL_STEPS, type TutorialState } from '../../src/components/Tutorial';
import { placeCard } from '../../src/components/tutorialPlacement';
import { cueFor, forTouch, readingTime, say } from '../../src/tutorial/steps';
import { EVENT_CONTENT } from '../../src/content/explain';
import { translate } from '../../src/i18n';
import events from '../../public/data/events.json';
import layers from '../../public/data/layers.json';

const idle: TutorialState = { selectedId: null, mode: 'swipe', level: 'simple', layersOn: 0, probing: false, probeKey: null, flyNonce: 0, swipes: 0, asked: 0, activeTool: '', toolPoints: 0, toolUses: {}, busy: false, result: '', failed: false };
const FLOOD = 'mozambique-floods-2026';
const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
const snap = (s: Partial<TutorialState> = {}, globeMoved = 0) => ({ ...idle, ...s, globeMoved });
/** Every sentence a step can show, whichever investigation is open. */
const sentences = (s: (typeof TUTORIAL_STEPS)[number]) => [idle.selectedId, FLOOD, 'venezuela-2026'].flatMap((selectedId) => [say(s.text, snap({ selectedId })), say(s.learned, snap({ selectedId })), say(s.learned, snap({ selectedId, failed: true }))]).concat(s.keep);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => vi.useRealTimers());

const title = () => screen.getByRole('heading', { level: 2 }).textContent;
const cueText = () => document.querySelector('.tut-cue > span')?.textContent;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const skip = () => press('Skip this step');
/** Longer than the longest line needs. */
const settle = (ms = 12_200) => act(() => { vi.advanceTimersByTime(ms); });
const chapter = (n: number) => fireEvent.click(within(screen.getByRole('list', { name: 'Chapters' })).getAllByRole('button')[n]);
const ui = (state: Partial<TutorialState> = {}, props: Partial<Parameters<typeof Tutorial>[0]> = {}) => <Tutorial state={{ ...idle, ...state }} onEnd={() => {}} {...props} />;

describe('tutorial chapters and steps', () => {
  it('are three chapters, from a first look at the globe to a measured earthquake', () => {
    expect(TUTORIAL_CHAPTERS.map((c) => [c.title, ...c.steps.map((s) => s.id)])).toEqual([
      ['See a change', 'globe', 'investigation', 'wipe', 'level'],
      ['Use the tools', 'search', 'layers', 'probe', 'measure'],
      ['Go further', 'weather', 'mountain', 'turkey', 'ask', 'motion'],
    ]);
  });

  it('keep every sentence short, in English and in Turkish', () => {
    for (const s of TUTORIAL_STEPS) {
      for (const t of sentences(s)) for (const l of [t, translate(t, 'tr')]) expect(l.length, `${s.id}: ${l}`).toBeLessThan(140);
      for (const c of s.cues) for (const l of [c.say, translate(c.say, 'tr')]) expect(l.length, `${s.id}: ${l}`).toBeLessThan(50);
    }
  });

  it('name each button exactly as it appears on screen, in both languages', () => {
    const names: [string, string[]][] = [
      ['investigation', ['Investigations', 'Flood']], ['level', ['Scientific']], ['layers', ['More tools', 'Satellite layers']], ['probe', ['Coverage probe']],
      ['measure', ['Measure']], ['weather', ['Weather']], ['mountain', ['Mountain cut']], ['turkey', ['Türkiye', 'Boron']], ['ask', ['Ask']], ['motion', ['Investigations', 'Earthquake']],
    ];
    for (const [id, labels] of names) for (const l of labels) {
      const cues = step(id).cues.map((c) => c.say);
      expect(cues.join(' | '), id).toContain(l);
      expect(cues.map((c) => translate(c, 'tr')).join(' | '), `${id} (tr)`).toContain(translate(l, 'tr'));
    }
    // the card in the activity panel writes its own Turkish (CategoryExplorer)
    const panel = fs.readFileSync(path.resolve(__dirname, '../../src/components/CategoryExplorer.tsx'), 'utf8');
    expect(panel).toContain("tr ? 'NISAR radar incelemesi' : 'NISAR radar investigation'");
    expect(translate('Press NISAR radar investigation', 'tr')).toContain('NISAR radar incelemesi');
    // the layer to tick is one the app ships, under that name
    const layer = (layers as { layers: { id: string; title: string }[] }).layers.find((l) => l.id === 'gibs-modis-terra-ndvi-16day')!;
    expect(layer.title).toContain('Vegetation greenness');
    expect(translate(layer.title, 'tr')).toContain('Bitki örtüsü yeşilliği');
  });

  it('address the visitor as "siz" in Turkish', () => {
    const all = TUTORIAL_CHAPTERS.flatMap((c) => [c.title, c.about, c.idea, ...c.steps.flatMap((s) => [s.title, ...sentences(s), ...s.cues.map((x) => x.say)])]).map((t) => translate(t, 'tr')).join(' ');
    expect(all).not.toMatch(/(^|[\s(])(bas|seç|yaz|tıkla|sürükle|görürsün|bak|dön|keşfet|ekle|izle|aç|işaretle|basın mı)([\s.,:)]|$)/i);
    expect(all).not.toMatch(/Aferin/);
  });

  it('say about the flood only what the investigation says', () => {
    const flood = (events as unknown as { events: { id: string; layers: { id: string; acquisition: { start?: string } }[] }[] }).events.find((e) => e.id === FLOOD)!;
    const day = (id: string) => flood.layers.find((l) => l.id === id)!.acquisition.start!.slice(0, 10);
    expect([day('hh_db_before'), day('hh_db_after')]).toEqual(['2026-01-05', '2026-01-17']); // 12 days apart
    expect(say(step('wipe').text, snap({ selectedId: FLOOD }))).toMatch(/5 January.*17 January/);
    expect(TUTORIAL_CHAPTERS[0].idea).toContain('12 days apart');
    expect(EVENT_CONTENT[FLOOD].readSimple[0]).toMatch(/5 and 17 January.*calm water/);
    // the finale: two passes 12 days apart around 24 June, the second one 12 hours after the earthquakes
    const quake = (events as unknown as { events: { id: string; date: string; layers: { id: string; acquisition: { reference: string; secondary: string } }[] }[] }).events.find((e) => e.id === 'venezuela-2026')!;
    const after = quake.layers.find((l) => l.id === 'los_after')!.acquisition;
    expect(Math.round((Date.parse(after.secondary) - Date.parse(quake.date)) / 3_600_000)).toBe(12);
    expect(Math.round((Date.parse(after.secondary) - Date.parse(after.reference)) / 86_400_000)).toBe(12);
    expect(say(step('motion').learned, snap({ selectedId: 'venezuela-2026' }))).toContain('up to about 45 cm');
    expect(EVENT_CONTENT['venezuela-2026'].readSimple.join(' ')).toContain('up to about 45 cm away from the satellite (deep blue)');
    // for any other investigation the texts name no date and no water
    for (const id of ['wipe', 'investigation']) expect(say(step(id).learned, snap({ selectedId: 'venezuela-2026' }))).not.toMatch(/water|January/);
  });

  it('nothing counts as done before the visitor has acted', () => {
    for (const st of TUTORIAL_STEPS) expect(st.done(snap(), snap()), st.id).toBe(false);
  });

  it('each step is done exactly when the visitor did the thing it asks for', () => {
    const done = (id: string, s: Partial<TutorialState>, moved = 0) => step(id).done(snap(s, moved), snap());
    expect(done('globe', {}, 1)).toBe(true);
    expect(done('investigation', { selectedId: 'venezuela-2026' })).toBe(true);
    expect(done('wipe', { selectedId: 'x', swipes: 1 })).toBe(true);
    expect(done('wipe', { selectedId: 'x', mode: 'side' })).toBe(false);
    expect(done('motion', { selectedId: 'venezuela-2026' })).toBe(false);
    expect(done('motion', { selectedId: 'venezuela-2026', swipes: 1 })).toBe(true);
    expect(done('level', { selectedId: 'x', level: 'scientific' })).toBe(true);
    expect(done('layers', { layersOn: 1 })).toBe(true);
    expect(done('ask', { asked: 1 })).toBe(true);
    for (const [id, t] of [['measure', 'measure'], ['weather', 'weather'], ['mountain', 'mountain'], ['turkey', 'turkey']]) {
      expect(done(id, { activeTool: t }), `${t}: switched on is not used yet`).toBe(false);
      expect(done(id, { activeTool: t, toolUses: { [t]: 1 } }), t).toBe(true);
    }
  });

  it('only what happens during the step counts', () => {
    const later = (id: string, before: Partial<TutorialState>, after: Partial<TutorialState>) => step(id).done(snap(after), snap(before));
    expect(later('search', { flyNonce: 5 }, { flyNonce: 5 })).toBe(false);
    expect(later('search', { flyNonce: 5 }, { flyNonce: 6 })).toBe(true);
    expect(later('layers', { layersOn: 1 }, { layersOn: 1 })).toBe(false);
    expect(later('weather', { toolUses: { weather: 2 } }, { toolUses: { weather: 2 } })).toBe(false);
    expect(later('weather', { toolUses: { weather: 2 } }, { toolUses: { weather: 3 } })).toBe(true);
    expect(later('ask', { asked: 2 }, { asked: 2 })).toBe(false);
    // a place search also lists the coverage there: that is not a click with the probe
    expect(later('probe', { probeKey: '32,39' }, { probeKey: '32,39', probing: true })).toBe(false);
    expect(later('probe', {}, { probeKey: '32,39' })).toBe(false);
    expect(later('probe', { probeKey: '32,39' }, { probeKey: '10,10', probing: true })).toBe(true);
  });

  it('the cue follows what is on the screen, forwards and backwards', () => {
    const on = (...present: string[]) => (sel: string[]) => (sel.some((s) => present.includes(s)) ? document.body : null);
    const cue = (id: string, s: Partial<TutorialState>, ...present: string[]) => cueFor(step(id), snap(s), snap(), on(...present)).cue.say;
    const tut = (id: string) => `[data-tut="${id}"]`;
    expect(cue('investigation', {}, tut('investigations'))).toBe('Press Investigations');
    expect(cue('investigation', {}, tut('investigations'), tut('type-flood'))).toBe('Choose Flood');
    expect(cue('investigation', {}, tut('investigations'), tut('open-radar'))).toBe('Press NISAR radar investigation');
    expect(cue('measure', {}, tut('more'))).toBe('Press More tools');
    expect(cue('measure', {}, tut('more'), tut('tool-measure'))).toBe('Press Measure');
    expect(cue('measure', { activeTool: 'measure' }, tut('more'), tut('tool-measure'))).toBe('Click İstanbul');
    expect(cue('measure', { activeTool: 'measure', toolPoints: 1 }, tut('more'))).toBe('Now click Ankara');
    expect(cue('measure', {}, tut('more'))).toBe('Press More tools'); // the drawer was closed again
    expect(cue('wipe', {}, tut('investigations'), '.swipe-handle .grip')).toBe('Press Investigations'); // the panel was closed
    expect(cue('wipe', { selectedId: FLOOD }, tut('investigations'), '.swipe-handle .grip')).toBe('Drag the handle left and right');
  });
});

describe('tutorial card', () => {
  it('opens on the chapter picker, in a labelled region, and takes keyboard focus without trapping it', () => {
    render(ui());
    expect(screen.getByRole('region', { name: 'Interactive tutorial' })).toBeInTheDocument();
    expect(title()).toBe('Learn by doing');
    expect(within(screen.getByRole('list', { name: 'Chapters' })).getAllByRole('button')).toHaveLength(3);
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
    screen.getByRole('button', { name: 'End tutorial' }).focus();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'End tutorial' }));
  });

  it('starts from the beginning, or at the chapter the visitor picks, on a clean app', () => {
    const onChapter = vi.fn();
    const { unmount } = render(ui({}, { onChapter }));
    press('Start from the beginning');
    expect(onChapter).toHaveBeenCalledTimes(1);
    expect(title()).toBe(step('globe').title);
    expect(screen.getByText('Step 1 of 4')).toBeInTheDocument();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
    unmount();
    render(ui({}, { onChapter }));
    chapter(2);
    expect(onChapter).toHaveBeenCalledTimes(2);
    expect(title()).toBe(step('weather').title);
    expect(screen.getByText('Go further')).toBeInTheDocument();
  });

  it('does not move on by itself: the visitor has to do the step', () => {
    render(ui());
    chapter(0);
    settle(60_000);
    expect(title()).toBe(step('globe').title);
  });

  it('says what the visitor has just seen when a step is done, then goes on', () => {
    const { rerender, container } = render(ui());
    chapter(0);
    skip();
    expect(title()).toBe(step('investigation').title);
    expect(cueText()).toBe('Press Investigations');
    rerender(ui({ selectedId: FLOOD }));
    expect(container.querySelector('.tut-done')).toHaveTextContent('Done');
    expect(container.querySelector('.tut-done .tut-check')).toBeTruthy();
    expect(screen.getByText('Two radar images of the same place: 5 January and 17 January.')).toBeInTheDocument();
    expect(title()).toBe(step('investigation').title); // still shown for a moment
    settle(4900);
    expect(title()).toBe(step('investigation').title); // even the shortest line gets five seconds
    settle();
    expect(title()).toBe(step('wipe').title);
    expect(screen.getByText('Step 3 of 4')).toBeInTheDocument();
  });

  it('gives a longer line more time', () => {
    const words = (n: number) => Array(n).fill('word').join(' ');
    expect(readingTime(words(3))).toBe(5000);
    expect(readingTime(words(18))).toBeGreaterThan(8500);
    expect(readingTime(words(18))).toBeLessThan(readingTime(words(24)));
    expect(readingTime(words(200))).toBe(12_000);
  });

  it('a double click on Continue does not skip the next step', () => {
    const { rerender } = render(ui());
    chapter(1);
    rerender(ui({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    press('Continue');
    skip(); // the second click lands on the button that took its place
    expect(title()).toBe(step('layers').title);
    settle(600);
    skip();
    expect(title()).toBe(step('probe').title);
  });

  it('does not interrupt a visitor who goes on working in the app, and leaves the pace to the keyboard and to a finger on the card', () => {
    const on = (after: () => void) => {
      const { rerender, unmount } = render(<div><div data-testid="app" />{ui()}</div>);
      chapter(1);
      rerender(<div><div data-testid="app" />{ui({ flyNonce: 1 })}</div>);
      settle(200); // the search step waits for the archive
      after();
      const t = title();
      unmount();
      return t;
    };
    const work = () => { for (let i = 0; i < 6; i++) { settle(4000); fireEvent.pointerDown(screen.getByTestId('app')); fireEvent.pointerUp(screen.getByTestId('app')); } };
    expect(on(work)).toBe(step('search').title);
    expect(on(() => { work(); settle(); })).toBe(step('layers').title);
    expect(on(() => { fireEvent.keyDown(document.body, { key: 'Tab' }); settle(60_000); })).toBe(step('search').title);
    // Enter in the search field is typing, not finding the way with the keyboard
    const search = (s: Partial<TutorialState>) => <div><input aria-label="field" />{ui(s)}</div>;
    const typed = render(search({}));
    chapter(1);
    fireEvent.pointerDown(document.body);
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'Enter' });
    typed.rerender(search({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    settle();
    expect(title()).toBe(step('layers').title);
    typed.unmount();
    // also when the key press is what completed the step
    const { rerender, unmount } = render(ui());
    chapter(1);
    fireEvent.keyDown(document.body, { key: 'Enter' });
    rerender(ui({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    settle(60_000);
    expect(title()).toBe(step('search').title);
    unmount();
    expect(on(() => { fireEvent.pointerDown(screen.getByRole('region', { name: 'Interactive tutorial' }), { pointerType: 'touch' }); settle(60_000); })).toBe(step('search').title);
  });

  it('never moves on by itself with reduced motion', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduce'), addEventListener() {}, removeEventListener() {} }));
    const { rerender } = render(ui());
    chapter(1);
    rerender(ui({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    settle(60_000);
    expect(title()).toBe(step('search').title);
    press('Continue');
    expect(title()).toBe(step('layers').title);
    vi.unstubAllGlobals();
  });

  it('goes back a step, over the ones that have nothing left to do', () => {
    const onChapter = vi.fn();
    const { rerender } = render(ui({}, { onChapter }));
    chapter(0);
    expect(screen.queryByRole('button', { name: 'Back' })).toBeNull(); // the first step
    skip();
    rerender(ui({ selectedId: FLOOD }, { onChapter }));
    press('Continue');
    expect(title()).toBe(step('wipe').title);
    onChapter.mockClear();
    press('Back'); // the investigation is open already: there is nothing to do in that step
    expect(title()).toBe(step('globe').title);
    expect(onChapter).toHaveBeenCalledTimes(1); // and the globe is clean again
  });

  it('claims nothing when a service does not answer, and says so', () => {
    const { rerender, container } = render(ui());
    chapter(2);
    const used = { activeTool: 'weather', toolUses: { weather: 1 } };
    rerender(ui({ ...used, busy: true }));
    settle(3000);
    expect(cueText()).toBe('One moment…'); // the answer is not there yet
    rerender(ui({ ...used, failed: true }));
    settle(300);
    expect(screen.getByText('The weather service does not answer right now. Try again later.')).toBeInTheDocument();
    expect(container.querySelector('.tut-done .tut-check')).toBeNull();
    // switching the tool off is no answer either; asking again and getting one is
    rerender(ui({ toolUses: { weather: 1 } }));
    expect(screen.queryByText(/These are the conditions now/)).toBeNull();
    rerender(ui({ ...used, busy: true }));
    rerender(ui({ ...used, result: '16 °C' }));
    expect(screen.getByText(/These are the conditions now/)).toBeInTheDocument();
    expect(container.querySelector('.tut-done .tut-check')).toBeTruthy();
  });

  const weather = { activeTool: 'weather', toolUses: { weather: 1 } };
  const tick = () => document.querySelector('.tut-done .tut-check');

  it('claims nothing while a slow service has not answered, and takes the answer when it comes', () => {
    const { rerender } = render(ui());
    chapter(2);
    rerender(ui({ ...weather, busy: true }));
    settle(8100);
    expect(screen.queryByText(/These are the conditions now/)).toBeNull();
    expect(screen.getByText('The weather service does not answer right now. Try again later.')).toBeInTheDocument();
    expect(tick()).toBeNull();
    rerender(ui({ ...weather, result: '16 °C' }));
    expect(screen.getByText(/These are the conditions now/)).toBeInTheDocument();
    expect(tick()).toBeTruthy();
  });

  it('keeps saying so when the slow service fails, or the tool is put away before it answers', () => {
    for (const after of [{ ...weather, failed: true }, { toolUses: { weather: 1 } }]) {
      const { rerender, unmount } = render(ui());
      chapter(2);
      rerender(ui({ ...weather, busy: true }));
      settle(8100);
      rerender(ui(after));
      expect(screen.queryByText(/These are the conditions now/)).toBeNull();
      expect(tick()).toBeNull();
      unmount();
      localStorage.clear();
    }
  });

  it('does not promise a list of recordings when the archive does not answer a search', () => {
    const { rerender } = render(ui());
    chapter(1);
    rerender(ui({ flyNonce: 1, busy: true }));
    rerender(ui({ flyNonce: 1, failed: true }));
    settle(300);
    expect(screen.queryByText(/The side panel lists/)).toBeNull();
    expect(screen.getByText('You are there. The data archive does not answer right now.')).toBeInTheDocument();
  });

  it('shows the new water on the image when the flood was wiped, and takes it away again', () => {
    const onReveal = vi.fn();
    const { rerender } = render(ui({ selectedId: FLOOD }, { onReveal }));
    chapter(0);
    skip();
    expect(title()).toBe(step('wipe').title);
    expect(onReveal).not.toHaveBeenCalled();
    rerender(ui({ selectedId: FLOOD, swipes: 1 }, { onReveal }));
    expect(onReveal.mock.calls).toEqual([[true]]);
    press('Continue');
    expect(onReveal.mock.calls).toEqual([[true], [false]]);
  });

  it('on a phone clears the lists away when the result is on the globe under them', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('820px'), addEventListener() {}, removeEventListener() {} }));
    const onBare = vi.fn();
    const { rerender } = render(ui({}, { onBare }));
    chapter(1);
    skip();
    expect(onBare).not.toHaveBeenCalled();
    rerender(ui({ layersOn: 1 }, { onBare }));
    expect(onBare).toHaveBeenCalledTimes(1);
    vi.unstubAllGlobals();
  });

  it('puts the sheet down on a phone while the picture is what matters', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('820px'), addEventListener() {}, removeEventListener() {} }));
    const onSheet = vi.fn();
    render(ui({ selectedId: FLOOD }, { onSheet }));
    chapter(0);
    skip();
    expect(onSheet.mock.calls).toEqual([[true]]);
    skip();
    expect(onSheet.mock.calls).toEqual([[true], [false]]);
    vi.unstubAllGlobals();
  });

  it('Continue goes on at once; the mouse on the card, or a result that still loads, holds the clock', () => {
    const { rerender } = render(ui());
    chapter(1);
    rerender(ui({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    press('Continue');
    expect(title()).toBe(step('layers').title);
    rerender(ui({ flyNonce: 1, layersOn: 1 }));
    const card = screen.getByRole('region', { name: 'Interactive tutorial' });
    fireEvent.pointerEnter(card, { pointerType: 'mouse', clientX: 50, clientY: 50 });
    fireEvent.pointerMove(card, { pointerType: 'mouse', clientX: 90, clientY: 60 });
    settle(60_000);
    expect(title()).toBe(step('layers').title);
    fireEvent.pointerLeave(card);
    settle();
    expect(title()).toBe(step('probe').title);
    rerender(ui({ flyNonce: 1, layersOn: 1, probing: true, probeKey: '1,1', busy: true }));
    settle(5000);
    expect(title()).toBe(step('probe').title);
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull();
    rerender(ui({ flyNonce: 1, layersOn: 1, probing: true, probeKey: '1,1' }));
    settle(300);
    settle();
    expect(title()).toBe(step('measure').title);
  });

  it('a card that slides under a mouse lying still does not wait for it', () => {
    const { rerender } = render(ui());
    chapter(1);
    rerender(ui({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    const card = screen.getByRole('region', { name: 'Interactive tutorial' });
    fireEvent.pointerEnter(card, { pointerType: 'mouse', clientX: 50, clientY: 50 });
    settle();
    expect(title()).toBe(step('layers').title);
  });

  it('shows the number a tool found with the success line', () => {
    const { rerender } = render(ui());
    chapter(1);
    for (let i = 0; i < 3; i++) skip();
    rerender(ui({ activeTool: 'measure', toolPoints: 2, toolUses: { measure: 1 }, result: '349.6 km' }));
    expect(screen.getByText('349.6 km')).toBeInTheDocument();
  });

  it('turning or zooming the globe completes the first step', () => {
    const { container } = render(<div><div className="maplibregl-canvas-container"><canvas className="maplibregl-canvas" /></div>{ui()}</div>);
    chapter(0);
    fireEvent.wheel(container.querySelector('.maplibregl-canvas')!, { deltaY: -100 });
    expect(container.querySelector('.tut-done')).toHaveTextContent('Done');
    settle();
    expect(title()).toBe(step('investigation').title);
  });

  it('at the end of a chapter shows what was done and what was skipped, and offers the next one', () => {
    const onEnd = vi.fn();
    const { rerender } = render(ui({}, { onEnd }));
    chapter(0);
    skip();
    rerender(ui({ selectedId: FLOOD }, { onEnd }));
    settle();
    skip();
    skip();
    expect(title()).toBe('Chapter complete');
    const recap = within(screen.getByRole('list', { name: 'What you learned' })).getAllByRole('listitem').map((li) => li.textContent);
    expect(recap).toEqual(['Turn the Earthskipped', `Open a real flood${step('investigation').keep}`, 'Wipe from before to afterskipped', 'Choose how deep to goskipped']);
    expect(screen.queryByRole('button', { name: 'Skip this step' })).toBeNull();
    press('Next chapter: Use the tools');
    expect(title()).toBe(step('search').title);
    for (let i = 0; i < 4; i++) skip();
    press('Next chapter: Go further');
    for (let i = 0; i < 5; i++) skip();
    expect(title()).toBe('Tutorial complete');
    expect(screen.queryByRole('button', { name: /Next chapter/ })).toBeNull();
    press('All chapters');
    expect(screen.getAllByText('Done')).toHaveLength(3); // the finished chapters are ticked
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    press('Back to exploring');
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('remembers finished chapters for the next visit, and works when storage is blocked', () => {
    const { unmount } = render(ui());
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    unmount();
    render(ui()).unmount();
    const again = render(ui());
    expect(within(screen.getByRole('list', { name: 'Chapters' })).getAllByRole('button')[1]).toHaveTextContent('Done');
    again.unmount();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    render(ui());
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    expect(title()).toBe('Chapter complete');
  });

  it('closes what the step before left open, where it would be in the way', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q })); // a wide desktop window
    const onTidy = vi.fn();
    const onChapter = vi.fn();
    render(ui({}, { onTidy, onChapter }));
    chapter(1);
    expect(onTidy).not.toHaveBeenCalled();
    for (let i = 0; i < 3; i++) skip(); // the search opened a coverage panel, the layers a list, the probe a panel
    // a list or a panel is closed; what the probe put on the globe, and the layer, go too
    expect(onTidy.mock.calls).toEqual([[false], [true], [true]]);
    expect(onChapter).toHaveBeenCalledTimes(1);
    skip();
    expect(onChapter).toHaveBeenCalledTimes(2); // the end pulls back to a clean globe
    vi.unstubAllGlobals();
  });

  it('can be ended from any step', () => {
    const onEnd = vi.fn();
    render(ui({}, { onEnd }));
    press('End tutorial');
    chapter(1);
    press('End tutorial');
    expect(onEnd).toHaveBeenCalledTimes(2);
  });

  it('passes over a step that leaves nothing to do: the scientific level is already on', () => {
    render(ui({ level: 'scientific' }));
    chapter(0);
    for (let i = 0; i < 3; i++) skip();
    expect(title()).toBe('Chapter complete');
  });

  it('keeps focus where the visitor is working when a step changes, and takes it back when it would be lost', () => {
    const field = (s: Partial<TutorialState>) => <div><input aria-label="field" />{ui(s)}</div>;
    const { rerender } = render(field({}));
    chapter(1);
    screen.getByLabelText('field').focus();
    rerender(field({ flyNonce: 1 }));
    settle(200); // the search step waits for the archive
    settle();
    expect(title()).toBe(step('layers').title);
    expect(document.activeElement).toBe(screen.getByLabelText('field'));
    screen.getByRole('button', { name: 'Skip this step' }).focus();
    skip();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  });
});

describe('the globe takes part', () => {
  const globe = () => ({
    fire: vi.fn(), flyTo: vi.fn(), easeTo: vi.fn(), on: vi.fn(), off: vi.fn(),
    getTerrain: () => null, getContainer: () => document.body,
    project: ([lng, lat]: [number, number]) => ({ x: lng * 10, y: 500 - lat * 5 }),
    unproject: ({ x, y }: { x: number; y: number }) => ({ lng: x / 10, lat: (500 - y) / 5 }),
  });

  it('the camera opens each chapter, shows the place of a step and pulls back at the end', () => {
    const map = globe();
    const { rerender } = render(ui({}, { map: map as never }));
    settle(100);
    const last = () => map.flyTo.mock.calls.at(-1)![0] as { center: [number, number]; zoom: number };
    chapter(0);
    skip();
    settle(100);
    expect(last().center[0]).toBeCloseTo(30, 0); // towards southern Africa
    rerender(ui({ selectedId: FLOOD }, { map: map as never }));
    settle();
    settle(100);
    expect(last().zoom).toBeGreaterThan(8); // down to the flood itself
    skip();
    skip();
    settle(100);
    expect(last().zoom).toBeLessThan(2.1);
  });

  it('a beacon stands on the place to click, and is gone when the step is done', () => {
    const map = globe();
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, right: 1000, bottom: 800, width: 1000, height: 800, x: 0, y: 0, toJSON: () => ({}) });
    const { rerender } = render(ui({}, { map: map as never }));
    chapter(2);
    expect(document.querySelector('.tut-beacon')).toBeNull();
    rerender(ui({ activeTool: 'weather' }, { map: map as never }));
    settle(300);
    const beacon = document.querySelector<HTMLElement>('.tut-beacon.click')!;
    expect(beacon).toHaveTextContent('İzmir');
    expect(beacon.style.visibility).toBe('visible');
    expect(beacon).toHaveAttribute('aria-hidden', 'true');
    // for the keyboard: a button that clicks there
    press('Use İzmir');
    expect(map.fire).toHaveBeenCalledWith('click', expect.objectContaining({ lngLat: { lng: 27.14, lat: 38.42 } }));
    rerender(ui({ activeTool: 'weather', toolUses: { weather: 1 }, result: '16 °C' }, { map: map as never }));
    settle(300);
    expect(document.querySelector('.tut-beacon')).toBeNull();
    box.mockRestore();
  });
});

describe('the control to press', () => {
  const marked = () => [...document.querySelectorAll('.tut-target')].map((e) => e.getAttribute('data-tut'));
  const veil = () => document.querySelector<HTMLCanvasElement>('.tut-veil')!.dataset;

  it('is marked, stays marked when the app rewrites its classes, and is unmarked on the next step', () => {
    render(<div><button data-tut="investigations">Investigations</button>{ui()}</div>);
    chapter(0);
    expect(marked()).toEqual([]);
    skip();
    expect(marked()).toEqual(['investigations']);
    document.querySelector('[data-tut="investigations"]')!.className = 'tool';
    settle(300);
    expect(marked()).toEqual(['investigations']);
    skip();
    skip();
    skip();
    expect(marked()).toEqual([]);
  });

  it('is the More tools button while the drawer that holds the control is closed, then the control, then the globe', () => {
    const app = (open: boolean, s: Partial<TutorialState> = {}) => (
      <div>
        <button data-tut="more">More tools</button>
        {open && <aside className="tools-drawer"><button data-tut="tool-weather">Weather</button></aside>}
        {ui(s)}
      </div>
    );
    const { rerender } = render(app(false));
    chapter(2);
    expect([marked(), cueText()]).toEqual([['more'], 'Press More tools']);
    rerender(app(true));
    settle(300);
    expect([marked(), cueText()]).toEqual([['tool-weather'], 'Press Weather']);
    rerender(app(false, { activeTool: 'weather' })); // on a phone the drawer closes once the tool is on
    settle(300);
    expect([marked(), cueText()]).toEqual([[], 'Click İzmir, or any other place']);
  });

  it('is lit by a dimmed layer that takes no clicks; on the globe itself nothing is dimmed', () => {
    render(<div><button data-tut="investigations">Investigations</button>{ui()}</div>);
    chapter(0);
    expect(veil().on).toBe('false');
    skip();
    settle(300);
    expect(veil()).toMatchObject({ on: 'true', target: 'investigations' });
    expect(document.querySelector('.tut-veil')).toHaveAttribute('aria-hidden', 'true');
    const css = fs.readFileSync(path.resolve(__dirname, '../../src/tutorial/tutorial.css'), 'utf8');
    for (const c of ['tut-veil', 'tut-beacon', 'tut-hand']) expect(new RegExp(`\\.${c} \\{[^}]*\\}`).exec(css)![0], c).toContain('pointer-events: none');
  });
});

describe('placing the card on a desktop', () => {
  const view = { width: 1280, height: 800 };
  const card = { width: 380, height: 200 };
  const at = (left: number, top: number, w = 100, h = 36) => ({ left, top, right: left + w, bottom: top + h });
  const place = (o: Partial<Parameters<typeof placeCard>[0]>) => placeCard({ view, card, target: null, edge: null, keepBelow: 0, obstacles: [], ...o });

  it('goes under a top-bar button, with its pointer on the button', () => {
    const p = place({ target: at(800, 12) });
    expect(p.side).toBe('below');
    expect(p.left + p.arrow).toBe(850);
    expect(p.top).toBeGreaterThan(48);
  });
  it('goes beside the drawer, not over its other buttons', () => {
    const drawer = at(12, 60, 240, 440);
    const p = place({ target: at(24, 200), edge: drawer, obstacles: [drawer] });
    expect(p.side).toBe('right');
    expect(p.left).toBeGreaterThan(drawer.right);
  });
  it('moves out of the way of a list that opened there', () => {
    const drawer = at(12, 60, 240, 440);
    const list = at(272, 60, 340, 560);
    const p = place({ target: at(24, 200), edge: drawer, obstacles: [drawer, list] });
    expect(p.left >= list.right || p.top >= list.bottom).toBe(true);
  });
  it('leaves the space under the search box to its results', () => {
    const box = at(300, 12, 300);
    const p = place({ target: box, keepBelow: 300 });
    expect(p.left >= box.right || p.left + card.width <= box.left).toBe(true);
  });
  it('uses a side of the window while the visitor works on the globe itself, and stays put while it is in no one\'s way', () => {
    const p = place({ aside: true });
    expect(p.left).toBeGreaterThan(view.width * 0.6);
    const kept = { left: 40, top: 300, side: 'none' as const, arrow: 0 };
    expect(place({ keep: kept })).toMatchObject({ left: 40, top: 300 });
    expect(place({ keep: kept, obstacles: [at(30, 280, 400, 300)] })).not.toMatchObject({ left: 40, top: 300 });
  });
  it('without a control it sits at the bottom centre; it never leaves the window', () => {
    expect(place({})).toMatchObject({ left: 450, side: 'none' });
    for (const target of [at(0, 0), at(1200, 0), at(1200, 760), at(0, 760)]) {
      const p = place({ target });
      expect(p.left).toBeGreaterThanOrEqual(12);
      expect(p.left + card.width).toBeLessThanOrEqual(view.width - 11);
      expect(p.top + card.height).toBeLessThanOrEqual(view.height - 11);
    }
  });
});

describe('Turkish', () => {
  it('every sentence has a Turkish version', () => {
    const texts = ['Interactive tutorial', 'Skip this step', 'End tutorial', 'Done', 'Continue', 'Watch first', 'skipped', 'What you learned', 'Chapters', 'Back', 'Skip', 'One moment…', 'This is what you know now:', 'This is what you know now. Two more buttons to try: Predictions and What if?', 'Back to exploring', 'All chapters', 'Next chapter: Use the tools', 'Next chapter: Go further', 'Step 3 of 4', 'Chapter 1 of 3',
      ...TUTORIAL_CHAPTERS.flatMap((c) => [c.title, c.about, c.idea]),
      ...TUTORIAL_STEPS.flatMap((s) => [s.title, ...sentences(s), ...s.cues.flatMap((c) => [c.say, forTouch(c.say), ...(c.place ? [`Use ${c.place.label}`] : [])])])];
    render(ui());
    const seen = () => texts.push(title()!, document.querySelector('.tut-text')!.textContent!);
    seen();
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    seen();
    press(/Next chapter/);
    for (let i = 0; i < 5; i++) skip();
    seen();
    expect([...new Set(texts)].filter((t) => translate(t, 'tr') === t)).toEqual([]);
    expect(translate('Next chapter: Use the tools', 'tr')).toBe('Sonraki bölüm: Araçları kullanın');
  });
});
