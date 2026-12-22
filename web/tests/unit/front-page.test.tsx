// The front page: a full screen shown on a first visit that says what the app is and how to use it, then
// "Explore the globe" (components/FrontPage.tsx).
import { describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FrontPage from '../../src/components/FrontPage';
import { CATALOGS } from '../../src/lib';
import { translate } from '../../src/i18n';
import shippedLayers from '../../public/data/layers.json';

const setup = () => {
  const onStart = vi.fn();
  const onTutorial = vi.fn();
  const { container } = render(<FrontPage onStart={onStart} onTutorial={onTutorial} />);
  return { onStart, onTutorial, container };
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

  it('explains, in this order: what it is, who it is for and what it is not, how to use it, where the data comes from', () => {
    setup();
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(titles).toEqual(['What it is', 'Who it is for', 'What it is not', 'How to use it', 'Where the data comes from']);
    expect(screen.getByText(/not a live emergency alert system/)).toBeInTheDocument();
    expect(screen.getByText(/not official NASA products/)).toBeInTheDocument();
  });

  it('lists the eight tools by the names on their toolbar buttons, each with steps to follow and a screenshot that ships', () => {
    const { container } = setup();
    const list = screen.getByRole('list', { name: 'The tools' });
    const names = within(list).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
    expect(names).toEqual(['Investigations', 'Predictions', 'Ask', 'Search', 'What if?', 'Filters', 'Satellite layers', 'Coverage probe']);
    expect(screen.getByText('Eight tools: four in the top bar, four in More tools.')).toBeInTheDocument();
    const tools = [...container.querySelectorAll('.fp-tool')];
    expect(tools).toHaveLength(8);
    for (const t of tools) {
      expect(t.querySelectorAll('.fp-steps li').length, t.querySelector('h3')!.textContent!).toBeGreaterThanOrEqual(3);
      const img = t.querySelector('img')!;
      const file = path.resolve(__dirname, '../../public', img.getAttribute('src')!.replace(/^\//, ''));
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size).toBeLessThan(250_000); // each screenshot stays light
      expect(img.getAttribute('loading')).toBe('lazy'); // below the fold: not fetched until scrolled to
      expect(t.querySelector('figcaption')!.textContent!.length).toBeGreaterThan(10);
    }
  });

  it('says how to move the globe, and names the two explanation levels', () => {
    setup();
    const moves = within(screen.getByRole('list', { name: 'Moving the globe' })).getAllByRole('listitem');
    expect(moves).toHaveLength(3);
    expect(screen.getByText(/two levels, Simple and Scientific/)).toBeInTheDocument();
  });

  it('states only numbers that are true of the shipped app, and names every kind of catalog it ships', () => {
    setup();
    const layers = (shippedLayers as { layers: unknown[] }).layers.length;
    expect(screen.getByText(new RegExp(`Lay any of ${layers} global datasets over the globe`))).toBeInTheDocument();
    const line = screen.getByText(/Switch event catalogs on or off/).textContent!;
    for (const [id, word] of [['usgs-earthquakes', 'earthquakes'], ['noaa-tsunamis', 'tsunamis'], ['firms-fires', 'active fires'], ['noaa-volcanoes', 'eruptions'], ['gdacs-floods', 'flood alerts'], ['nasa-glc', 'landslides']] as const) {
      expect(CATALOGS.some((c) => c.id === id), id).toBe(true);
      expect(line).toContain(word);
    }
  });

  it('"Explore the globe" comes after the explanation and opens the app; so does "Open the app" at the top', async () => {
    const { onStart, container } = setup();
    const start = screen.getByRole('button', { name: 'Explore the globe' });
    const lastSection = [...container.querySelectorAll('section')].at(-1)!;
    expect(lastSection.contains(start)).toBe(true);
    await userEvent.click(start);
    await userEvent.click(screen.getByRole('button', { name: 'Open the app' }));
    expect(onStart).toHaveBeenCalledTimes(2);
  });

  it('"How to use it" in the hero scrolls to that section and moves focus to its heading, so reading continues there', async () => {
    setup();
    const scrolled = vi.fn();
    const had = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollIntoView');
    Element.prototype.scrollIntoView = scrolled; // jsdom has none
    try {
      await userEvent.click(screen.getByRole('link', { name: 'How to use it' }));
      const h2 = screen.getByRole('heading', { level: 2, name: 'How to use it' });
      expect(scrolled).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(h2);
      expect(h2.getAttribute('tabindex')).toBe('-1'); // focusable from script, not an extra Tab stop
      expect(h2.closest('section')!.id).toBe('fp-how');
    } finally {
      if (had) Object.defineProperty(Element.prototype, 'scrollIntoView', had);
      else delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });

  it('offers the interactive tutorial as a second way in', async () => {
    const { onTutorial, onStart } = setup();
    await userEvent.click(screen.getByRole('button', { name: 'Take the interactive tutorial' }));
    expect(onTutorial).toHaveBeenCalledTimes(1);
    expect(onStart).not.toHaveBeenCalled();
  });

  it('every sentence has a Turkish version (names and marked-as-English text aside)', () => {
    const { container } = setup();
    const keep = new Set(['GLOBAL SAR', 'EN', 'TR']);
    const missing: string[] = [];
    const walk = document.createTreeWalker(container, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = (n.nodeValue ?? '').trim();
      if (!/[A-Za-z]{2}/.test(text) || keep.has(text)) continue;
      if ((n.parentElement as HTMLElement).closest('[data-no-i18n]')) continue;
      if (translate(text, 'tr') === text) missing.push(text);
    }
    expect(missing).toEqual([]);
  });
});
