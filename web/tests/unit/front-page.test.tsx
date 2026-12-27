// The front page (components/FrontPage.tsx): a full screen shown on a first visit. The live globe is its first
// picture; below it three ideas, the walkthrough of the tools (tutorial/Walkthrough.tsx) and the data sources.
import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FrontPage from '../../src/components/FrontPage';
import Walkthrough, { WALK, walkPicture } from '../../src/tutorial/Walkthrough';
import { CATALOGS } from '../../src/lib';
import { setLang, translate } from '../../src/i18n';
import shippedLayers from '../../public/data/layers.json';

afterEach(() => { vi.useRealTimers(); setLang('en'); });
const setup = () => {
  const onStart = vi.fn();
  const onTutorial = vi.fn();
  const onIntro = vi.fn();
  const { container } = render(<FrontPage onStart={onStart} onTutorial={onTutorial} onIntro={onIntro} />);
  return { onStart, onTutorial, onIntro, container };
};

describe('front page', () => {
  it('is a page of its own with one main heading, focused so a screen reader starts at the top', () => {
    const { container } = setup();
    expect(container.querySelector('.front')).toBeTruthy();
    const h1 = screen.getByRole('heading', { level: 1 });
    expect(h1).toHaveTextContent('Watch the surface of the Earth change, through radar.');
    expect(document.activeElement).toBe(h1);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('explains, in this order: what radar shows, the tools, who it is for and what it is not, where the data comes from', () => {
    setup();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['Radar shows what photos cannot', 'Before and after, on the same map', 'Every layer says what it is', 'Eight tools, step by step', 'Who it is for', 'What it is not', 'Where the data comes from']);
    expect(screen.getByText(/not a live emergency alert system/)).toBeInTheDocument();
    expect(screen.getByText(/not official NASA products/)).toBeInTheDocument();
  });

  it('offers the tutorial first, then the globe, at the top and again at the end', async () => {
    const { onStart, onTutorial } = setup();
    const start = screen.getAllByRole('button', { name: 'Start the tutorial' });
    const explore = screen.getAllByRole('button', { name: 'Explore the globe' });
    expect([start.length, explore.length]).toEqual([2, 2]);
    await userEvent.click(start[0]);
    expect(onTutorial).toHaveBeenCalledTimes(1);
    await userEvent.click(explore[1]);
    await userEvent.click(screen.getByRole('button', { name: 'Open the app' }));
    expect(onStart).toHaveBeenCalledTimes(2);
  });

  it('leads to the hands-on introduction', async () => {
    const { onIntro } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'How radar sees, in five steps' }));
    expect(onIntro).toHaveBeenCalledOnce();
  });

  it('says how to move the globe, and names the two explanation levels', () => {
    setup();
    expect(within(screen.getByRole('list', { name: 'Moving the globe' })).getAllByRole('listitem')).toHaveLength(3);
    expect(screen.getByText(/two levels, Simple and Scientific/)).toBeInTheDocument();
  });

  it('moves the live globe aside for the title and brings it back when the page goes', () => {
    const map = { setPadding: vi.fn(), easeTo: vi.fn(), fire: vi.fn() };
    const { unmount } = render(<FrontPage map={map as never} onStart={() => {}} onTutorial={() => {}} />);
    expect(map.setPadding).toHaveBeenCalledOnce();
    expect(Object.values(map.setPadding.mock.calls[0][0] as Record<string, number>).some((v) => v > 0)).toBe(true);
    unmount();
    expect(map.easeTo).toHaveBeenCalledWith(expect.objectContaining({ padding: { left: 0, top: 0, right: 0, bottom: 0 } }));
  });

  it('every sentence has a Turkish version (names and marked-as-English text aside)', () => {
    const { container } = setup();
    const keep = new Set(['GLOBAL SAR', 'EN', 'TR', 'Radar']);
    const texts = WALK.flatMap((w) => [w.name, w.text, w.caption, ...w.steps]);
    const walk = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement!.closest('[data-no-i18n]')) texts.push((n.nodeValue ?? '').trim());
    expect([...new Set(texts)].filter((t) => /[A-Za-z]{2}/.test(t) && !keep.has(t) && translate(t, 'tr') === t)).toEqual([]);
  });
});

describe('the walkthrough of the tools', () => {
  const stage = () => document.querySelector('.walk-stage img[data-on="true"]')!.getAttribute('src');
  const now = () => screen.getByRole('list').querySelector('[aria-current="step"]')!.textContent;

  it('has the eight tools by the names on their buttons, each with steps on a screenshot that ships', () => {
    expect(WALK.map((w) => w.name)).toEqual(['Investigations', 'Predictions', 'Ask', 'Search', 'What if?', 'Filters', 'Satellite layers', 'Coverage probe']);
    const app = fs.readFileSync(path.resolve(__dirname, '../../src/App.tsx'), 'utf8');
    for (const w of WALK) {
      if (w.id !== 'search') expect(app, w.name).toContain(`<span className="tool-label">${w.name}</span>`);
      expect(w.steps.length, w.id).toBeGreaterThanOrEqual(2);
      // every step has its own picture of the app in both languages, and the marked control lies inside it
      for (const lang of ['en', 'tr'] as const) w.steps.forEach((say, i) => {
        const at = `${lang} ${w.id}: ${say}`;
        const p = walkPicture(lang, w.id, i);
        expect(p, at).toBeTruthy();
        const file = path.resolve(__dirname, `../../public/front/${lang}/${p.img}.webp`);
        expect(fs.existsSync(file), file).toBe(true);
        expect(fs.statSync(file).size, file).toBeLessThan(260_000); // each picture stays light
        const [x, y, bw, h] = p.box;
        expect(x >= 0 && y >= 0 && bw > 20 && h > 20 && x + bw <= 1200 && y + h <= 750, at).toBe(true);
      });
    }
  });

  it('states only numbers that are true of the shipped app, and names every kind of catalog it ships', () => {
    const layers = (shippedLayers as { layers: unknown[] }).layers.length;
    expect(WALK.find((w) => w.id === 'layers')!.text).toContain(`Any of ${layers} global datasets`);
    const line = WALK.find((w) => w.id === 'filters')!.steps.join(' ');
    for (const [id, word] of [['usgs-earthquakes', 'earthquakes'], ['noaa-tsunamis', 'tsunamis'], ['firms-fires', 'active fires'], ['noaa-volcanoes', 'eruptions'], ['gdacs-floods', 'flood alerts'], ['nasa-glc', 'landslides']] as const) {
      expect(CATALOGS.some((c) => c.id === id), id).toBe(true);
      expect(line).toContain(word);
    }
  });

  it('goes on when the visitor presses the marked spot, and to the next tool after the last step', () => {
    render(<Walkthrough />);
    expect(stage()).toMatch(/en\/home/);
    fireEvent.click(screen.getByRole('tab', { name: /Investigations/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(stage()).toMatch(/en\/investigations/); // the marked button opens what it opens in the app
    fireEvent.click(screen.getByRole('tab', { name: /Search/ }));
    expect(stage()).toMatch(/en\/home/);
    expect(now()).toContain('Type a place');
    fireEvent.click(screen.getByRole('button', { name: 'Next step' }));
    expect(now()).toContain('Choose a result');
    expect(stage()).toMatch(/en\/search/);
    fireEvent.click(screen.getByRole('button', { name: 'Next tool' }));
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('What if?');
    expect(stage()).toMatch(/en\/drawer/);
  });

  it('shows the app in the language of the page', () => {
    setLang('tr');
    render(<Walkthrough />);
    expect(stage()).toMatch(/tr\/home/);
    act(() => setLang('en'));
    expect(stage()).toMatch(/en\/home/);
  });

  it('plays a tool once, then stops; a press on a step takes over', () => {
    vi.useFakeTimers();
    render(<Walkthrough />);
    const wait = () => act(() => { vi.advanceTimersByTime(3500); });
    fireEvent.click(screen.getByRole('tab', { name: /Search/ }));
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    wait();
    expect(now()).toContain('Choose a result');
    for (let i = 0; i < 5; i++) wait();
    expect(now()).toContain('Choose a result');
    expect(screen.getByRole('tab', { selected: true })).toHaveTextContent('Search'); // it does not wander off to the next tool, and never starts over by itself
    fireEvent.click(screen.getByRole('button', { name: 'Play again' }));
    expect(now()).toContain('Type a place');
    fireEvent.click(screen.getByRole('button', { name: /Type a place/ }));
    for (let i = 0; i < 3; i++) wait();
    expect(now()).toContain('Type a place');
  });

  it('is a tab list for the keyboard: arrows, Home and End', async () => {
    render(<Walkthrough />);
    screen.getByRole('tab', { selected: true }).focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toHaveTextContent('Predictions');
    expect(screen.getByRole('tab', { selected: true })).toBe(document.activeElement);
    await userEvent.keyboard('{End}');
    expect(document.activeElement).toHaveTextContent('Coverage probe');
    await userEvent.keyboard('{ArrowRight}');
    expect(document.activeElement).toHaveTextContent('Investigations');
  });
});
