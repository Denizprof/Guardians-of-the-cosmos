// The interactive tutorial (components/Tutorial.tsx): three chapters of four steps. The card asks the visitor to
// use a tool, marks the control to press and moves on when the app's state shows they did it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import fs from 'node:fs';
import path from 'node:path';
import Tutorial, { TUTORIAL_CHAPTERS, TUTORIAL_STEPS, type TutorialState } from '../../src/components/Tutorial';
import { placeCard } from '../../src/components/tutorialPlacement';
import { translate } from '../../src/i18n';

const idle: TutorialState = { selectedId: null, mode: 'swipe', level: 'simple', layersOn: 0, probing: false, probeKey: null, flyNonce: 0, assistantOpen: false, activeTool: '', toolUses: {} };
const step = (id: string) => TUTORIAL_STEPS.find((s) => s.id === id)!;
const withMoves = (s: TutorialState, globeMoved = 0) => ({ ...s, globeMoved });

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const title = () => screen.getByRole('heading', { level: 2 }).textContent;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const skip = () => press('Skip this step');
const settle = (ms = 1000) => act(() => { vi.advanceTimersByTime(ms); });
const chapter = (n: number) => fireEvent.click(within(screen.getByRole('list', { name: 'Chapters' })).getAllByRole('button')[n]);
const ui = (state: Partial<TutorialState> = {}, props: Partial<Parameters<typeof Tutorial>[0]> = {}) => <Tutorial state={{ ...idle, ...state }} onEnd={() => {}} {...props} />;

describe('tutorial chapters and steps', () => {
  it('are three chapters of four steps', () => {
    expect(TUTORIAL_CHAPTERS.map((c) => [c.title, ...c.steps.map((s) => s.id)])).toEqual([
      ['Basics', 'globe', 'investigation', 'compare', 'level'],
      ['Tools', 'search', 'layers', 'probe', 'measure'],
      ['Extras', 'weather', 'mountain', 'turkey', 'ask'],
    ]);
  });

  it('keep every text under 140 characters, in English and in Turkish', () => {
    for (const s of TUTORIAL_STEPS) {
      expect(s.text.length, s.id).toBeLessThan(140);
      expect(translate(s.text, 'tr').length, `${s.id} (tr)`).toBeLessThan(140);
    }
  });

  it('name each button exactly as it appears on screen, in both languages', () => {
    const names: [string, string[]][] = [
      ['investigation', ['Investigations']], ['compare', ['Side by side']], ['level', ['Scientific', 'Simple']], ['layers', ['Satellite layers']], ['probe', ['Coverage probe']],
      ['measure', ['Measure']], ['weather', ['Weather']], ['mountain', ['Mountain cut']], ['turkey', ['Türkiye', 'Boron']], ['ask', ['Ask']],
    ];
    for (const [id, labels] of names) for (const l of labels) {
      expect(step(id).text, id).toContain(l);
      expect(translate(step(id).text, 'tr'), `${id} (tr)`).toContain(translate(l, 'tr'));
    }
    // the card in the activity panel writes its own Turkish (CategoryExplorer)
    const panel = fs.readFileSync(path.resolve(__dirname, '../../src/components/CategoryExplorer.tsx'), 'utf8');
    expect(panel).toContain("tr ? 'NISAR radar incelemesi' : 'NISAR radar investigation'");
    expect(step('investigation').text).toContain('NISAR radar investigation');
    expect(translate(step('investigation').text, 'tr')).toContain('NISAR radar incelemesi');
  });

  it('address the visitor as "siz" in Turkish', () => {
    const all = TUTORIAL_STEPS.flatMap((s) => [s.title, s.text]).map((t) => translate(t, 'tr')).join(' ');
    expect(all).not.toMatch(/(^|[\s(])(bas|seç|yaz|tıkla|sürükle|görürsün|bak|dön|keşfet|ölç|ekle)([\s.,:)]|$)/);
    expect(all).not.toMatch(/Aferin/);
  });

  it('nothing counts as done before the visitor has acted', () => {
    const s = withMoves(idle);
    for (const st of TUTORIAL_STEPS) expect(st.done(s, s), st.id).toBe(false);
  });

  it('each step is done exactly when the visitor did the thing it asks for', () => {
    const base = withMoves(idle);
    const done = (id: string, s: Partial<TutorialState>, moved = 0) => step(id).done(withMoves({ ...idle, ...s }, moved), base);
    expect(done('globe', {}, 1)).toBe(true);
    expect(done('investigation', { selectedId: 'venezuela-2026' })).toBe(true);
    expect(done('compare', { selectedId: 'x', mode: 'side' })).toBe(true);
    expect(done('compare', { selectedId: 'x', mode: 'overlay' })).toBe(false);
    expect(done('level', { selectedId: 'x', level: 'scientific' })).toBe(true);
    expect(done('layers', { layersOn: 1 })).toBe(true);
    expect(done('ask', { assistantOpen: true })).toBe(true);
    for (const t of ['measure', 'weather', 'mountain', 'turkey']) {
      expect(done(t, { activeTool: t }), `${t}: switched on is not used yet`).toBe(false);
      expect(done(t, { activeTool: t, toolUses: { [t]: 1 } }), t).toBe(true);
    }
  });

  it('only what happens during the step counts', () => {
    const later = (id: string, before: Partial<TutorialState>, after: Partial<TutorialState>) => step(id).done(withMoves({ ...idle, ...after }), withMoves({ ...idle, ...before }));
    expect(later('search', { flyNonce: 5 }, { flyNonce: 5 })).toBe(false);
    expect(later('search', { flyNonce: 5 }, { flyNonce: 6 })).toBe(true);
    expect(later('layers', { layersOn: 1 }, { layersOn: 1 })).toBe(false);
    expect(later('layers', { layersOn: 1 }, { layersOn: 2 })).toBe(true);
    expect(later('weather', { toolUses: { weather: 2 } }, { toolUses: { weather: 2 } })).toBe(false);
    expect(later('weather', { toolUses: { weather: 2 } }, { toolUses: { weather: 3 } })).toBe(true);
    // a place search also lists the coverage there: that is not a click with the probe
    expect(later('probe', { probeKey: '32,39' }, { probeKey: '32,39', probing: true })).toBe(false);
    expect(later('probe', {}, { probeKey: '32,39' })).toBe(false);
    expect(later('probe', { probeKey: '32,39' }, { probeKey: '10,10', probing: true })).toBe(true);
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
    expect(screen.getByText('Extras')).toBeInTheDocument();
  });

  it('does not move on by itself: the visitor has to do the step', () => {
    render(ui());
    chapter(0);
    settle(5000);
    expect(title()).toBe(step('globe').title);
  });

  it('shows a check mark when the app shows the step was done, then goes on', () => {
    const { rerender, container } = render(ui());
    chapter(0);
    skip();
    expect(title()).toBe(step('investigation').title);
    rerender(ui({ selectedId: 'venezuela-2026' }));
    expect(screen.getByRole('status')).toHaveTextContent('Done');
    expect(container.querySelector('.tut-done .tut-check')).toBeTruthy();
    expect(title()).toBe(step('investigation').title); // still shown for a moment
    settle();
    expect(title()).toBe(step('compare').title);
    expect(screen.getByText('Step 3 of 4')).toBeInTheDocument();
  });

  it('turning or zooming the globe completes the first step', () => {
    const { container } = render(<div><div className="maplibregl-canvas-container"><canvas className="maplibregl-canvas" /></div>{ui()}</div>);
    chapter(0);
    fireEvent.wheel(container.querySelector('canvas')!, { deltaY: -100 });
    expect(screen.getByRole('status')).toHaveTextContent('Done');
    settle();
    expect(title()).toBe(step('investigation').title);
  });

  it('at the end of a chapter offers the next one or Back to exploring; the last one ends the tutorial', () => {
    const onEnd = vi.fn();
    render(ui({}, { onEnd }));
    chapter(0);
    for (let i = 0; i < 4; i++) skip();
    expect(title()).toBe('Chapter complete');
    expect(screen.queryByRole('button', { name: 'Skip this step' })).toBeNull();
    press('Next chapter: Tools');
    expect(title()).toBe(step('search').title);
    for (let i = 0; i < 4; i++) skip();
    press('Next chapter: Extras');
    for (let i = 0; i < 4; i++) skip();
    expect(title()).toBe('Tutorial complete');
    expect(screen.queryByRole('button', { name: /Next chapter/ })).toBeNull();
    press('All chapters');
    expect(screen.getAllByText('Done')).toHaveLength(3); // the finished chapters are ticked
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    press('Back to exploring');
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('closes what the step before left open, where it would be in the way', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: false, media: q })); // a wide desktop window
    const onTidy = vi.fn();
    render(ui({}, { onTidy }));
    chapter(1);
    expect(onTidy).not.toHaveBeenCalled();
    skip(); // the search opened a coverage panel
    skip(); // the list of layers
    expect(onTidy).toHaveBeenCalledTimes(2);
    skip(); // the coverage list may stay beside the map on a desktop
    expect(onTidy).toHaveBeenCalledTimes(2);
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

  it('passes over a step that leaves nothing to do: the assistant is already open', () => {
    render(ui({ assistantOpen: true }));
    chapter(2);
    for (let i = 0; i < 3; i++) skip();
    expect(title()).toBe('Tutorial complete');
  });

  it('keeps focus where the visitor is working when a step changes, and takes it back when it would be lost', () => {
    const field = (s: Partial<TutorialState>) => <div><input aria-label="field" />{ui(s)}</div>;
    const { rerender } = render(field({}));
    chapter(1);
    screen.getByLabelText('field').focus();
    rerender(field({ flyNonce: 1 }));
    settle();
    expect(title()).toBe(step('layers').title);
    expect(document.activeElement).toBe(screen.getByLabelText('field'));
    screen.getByRole('button', { name: 'Skip this step' }).focus();
    skip();
    expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  });
});

describe('the control to press', () => {
  const marked = () => [...document.querySelectorAll('.tut-target')].map((e) => e.getAttribute('data-tut'));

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

  it('moves into the activity panel once an event type is chosen', () => {
    const app = (open: boolean) => <div><button data-tut="investigations">Investigations</button>{open && <button data-tut="open-radar">card</button>}{ui()}</div>;
    const { rerender } = render(app(false));
    chapter(0);
    skip();
    expect(marked()).toEqual(['investigations']);
    rerender(app(true));
    settle(300);
    expect(marked()).toEqual(['open-radar']);
  });

  it('is the More tools button, with a hint, while the drawer that holds the control is closed', () => {
    const app = (open: boolean, s: Partial<TutorialState> = {}) => (
      <div>
        <button data-tut="more">More tools</button>
        {open && <aside className="tools-drawer"><button data-tut="tool-weather">Weather</button></aside>}
        {ui(s)}
      </div>
    );
    const { rerender } = render(app(false));
    chapter(2);
    expect(marked()).toEqual(['more']);
    expect(screen.getByText('Open More tools first')).toBeInTheDocument();
    rerender(app(true));
    settle(300);
    expect(marked()).toEqual(['tool-weather']);
    expect(screen.queryByText('Open More tools first')).toBeNull();
    // on a phone the drawer closes once the tool is on: the visitor works on the map now, nothing to open
    rerender(app(false, { activeTool: 'weather' }));
    settle(300);
    expect(marked()).toEqual([]);
    expect(screen.queryByText('Open More tools first')).toBeNull();
  });

  it('is lit by a dimmed layer that takes no clicks, only until it has been pressed', () => {
    const box = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue({ left: 100, top: 20, right: 200, bottom: 56, width: 100, height: 36, x: 100, y: 20, toJSON: () => ({}) });
    const app = (expanded: boolean) => <div><button data-tut="investigations" aria-expanded={expanded}>Investigations</button>{ui()}</div>;
    const { rerender } = render(app(false));
    chapter(0);
    expect(document.querySelector('.tut-spot')).toBeNull(); // the first step is on the globe itself
    skip();
    const spot = document.querySelector<HTMLElement>('.tut-spot')!;
    expect(spot.style.left).toBe('90px');
    expect(spot.style.width).toBe('120px');
    expect(spot).toHaveAttribute('aria-hidden', 'true');
    rerender(app(true));
    settle(300);
    expect(document.querySelector('.tut-spot')).toBeNull();
    box.mockRestore();
    const css = fs.readFileSync(path.resolve(__dirname, '../../src/styles.css'), 'utf8');
    expect(/\.tut-spot \{[^}]*\}/.exec(css)![0]).toContain('pointer-events: none');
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
    const fixed = ['Interactive tutorial', 'Skip this step', 'End tutorial', 'Done', 'Learn by doing', 'Chapters', 'Start from the beginning', 'Chapter complete', 'Tutorial complete', 'Back to exploring', 'All chapters', 'Open More tools first', 'Next chapter: Tools', 'Next chapter: Extras', 'Step 3 of 4'];
    const texts = [...fixed, ...TUTORIAL_CHAPTERS.flatMap((c) => [c.title, c.about]), ...TUTORIAL_STEPS.flatMap((s) => [s.title, s.text])];
    render(ui());
    const text = () => texts.push(document.querySelector('.tut-text')!.textContent!);
    text();
    chapter(1);
    for (let i = 0; i < 4; i++) skip();
    text();
    press(/Next chapter/);
    for (let i = 0; i < 4; i++) skip();
    text();
    expect(texts.filter((t) => translate(t, 'tr') === t)).toEqual([]);
    expect(translate('Next chapter: Tools', 'tr')).toBe('Sonraki bölüm: Araçlar');
  });
});
