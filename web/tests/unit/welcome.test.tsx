// Introduction (components/Welcome.tsx): how radar sees, in five hands-on diagrams, then the tutorial or the globe.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import fs from 'node:fs';
import path from 'node:path';
import Welcome, { SLIDES } from '../../src/components/Welcome';
import { LAYERS } from '../../src/tutorial/scenes';
import { EVENT_CONTENT, CONCEPTS } from '../../src/content/explain';
import { translate } from '../../src/i18n';
import { INTRO_SEEN_KEY, INTRO_VERSION, markIntroSeen, shouldShowIntro } from '../../src/app/introSeen';

beforeEach(() => localStorage.clear());
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('first-visit memory', () => {
  it('shows the intro on a first visit to the landing view', () => {
    expect(shouldShowIntro({ event: null })).toBe(true);
  });
  it('does not show it again once the visitor has seen it', () => {
    markIntroSeen();
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe(INTRO_VERSION);
    expect(shouldShowIntro({ event: null })).toBe(false);
  });
  it('shows a redesigned intro once more to someone who only saw an older version', () => {
    localStorage.setItem(INTRO_SEEN_KEY, '3');
    expect(shouldShowIntro({ event: null })).toBe(true);
  });
  it('a shared link to an investigation goes straight to it, even on a first visit', () => {
    expect(shouldShowIntro({ event: 'venezuela-2026' })).toBe(false);
  });
  it('still works when browser storage is blocked (private mode): intro shows, nothing throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(shouldShowIntro({ event: null })).toBe(true);
    expect(() => markIntroSeen()).not.toThrow();
  });
});

const setup = () => {
  const onClose = vi.fn();
  const onCredits = vi.fn();
  const onTutorial = vi.fn();
  render(<Welcome onClose={onClose} onCredits={onCredits} onTutorial={onTutorial} />);
  return { onClose, onCredits, onTutorial, dialog: screen.getByRole('dialog', { name: /Global SAR/ }) };
};
const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next' }));
const title = () => within(screen.getByRole('dialog')).getByRole('heading').textContent;
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));

describe('introduction dialog', () => {
  it('is a modal dialog that opens on the first idea, says which step it is and takes the focus', () => {
    const { dialog } = setup();
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(within(dialog).getByRole('heading', { level: 1 })).toHaveTextContent('Radar works in the dark');
    expect(document.activeElement).toBe(within(dialog).getByRole('heading', { level: 1 }));
    expect(dialog).toHaveTextContent('Step 1 of 5');
  });

  it('goes through five ideas in order, and back; the last one offers the tutorial and the globe', () => {
    const { dialog, onTutorial, onClose } = setup();
    for (let i = 1; i < SLIDES.length; i++) {
      next();
      expect(title()).toBe(SLIDES[i].title);
      expect(document.activeElement).toBe(within(dialog).getByRole('heading', { level: 2 }));
    }
    press('Back');
    expect(title()).toBe(SLIDES[3].title);
    next();
    press('Start the tutorial');
    expect(onTutorial).toHaveBeenCalledOnce();
    press('Explore the globe');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('can be skipped from every idea, also with Escape, which does not leak to the app behind', async () => {
    const outer = vi.fn();
    window.addEventListener('keydown', outer);
    const { onClose } = setup();
    for (let i = 0; i < SLIDES.length; i++) {
      expect(screen.getByRole('button', { name: 'Skip the introduction' })).toBeInTheDocument();
      if (i < SLIDES.length - 1) next();
    }
    press('Skip the introduction');
    await userEvent.keyboard('{Escape}');
    window.removeEventListener('keydown', outer);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(outer).not.toHaveBeenCalled();
  });

  it('the arrow keys change the idea, except on a control that uses them itself', async () => {
    setup();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    expect(title()).toBe('Two passes show what changed');
    screen.getByRole('slider').focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(title()).toBe('Two passes show what changed');
    screen.getByRole('button', { name: 'Back' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(title()).toBe('Dark means no echo came back');
  });

  it('keeps keyboard focus inside while open (Tab wraps from the last control to the first)', async () => {
    const { dialog } = setup();
    within(dialog).getAllByRole('button').at(-1)!.focus();
    await userEvent.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it('says honestly what the tool is not, and names the real data source', () => {
    const { dialog, onCredits } = setup();
    for (let i = 0; i < 4; i++) next();
    expect(dialog).toHaveTextContent(/not a live emergency alert system/);
    expect(dialog).toHaveTextContent(/our own analysis, not official NASA products/);
    expect(dialog).toHaveTextContent(/NISAR \(NASA\/JPL-Caltech and ISRO\)/);
    press(/full credits/i);
    expect(onCredits).toHaveBeenCalledOnce();
  });
});

describe('learning by doing: each idea is done when the visitor did it', () => {
  const learned = (i: number) => screen.queryByText(SLIDES[i].learned);
  const to = (i: number) => { for (let k = 0; k < i; k++) next(); };

  it('light: taking the light or the clear sky away', () => {
    setup();
    expect(learned(0)).toBeNull();
    press('Bring in clouds');
    expect(screen.getByRole('button', { name: 'Bring in clouds' })).toHaveAttribute('aria-pressed', 'true');
    expect(learned(0)).toBeInTheDocument();
  });
  it('echo: a pulse to all three surfaces, and each answers as it does in nature', () => {
    vi.useFakeTimers();
    setup();
    to(1);
    for (const [name, answer] of [[/Calm water/, 'No echo: dark'], [/Fields/, 'A weak echo: grey'], [/Town/, 'A strong echo: bright']] as const) {
      expect(learned(1)).toBeNull();
      press(name);
      expect(screen.queryByText(answer)).toBeNull(); // the pulse is still on its way
      act(() => { vi.advanceTimersByTime(2500); });
      expect(screen.getByText(answer)).toBeInTheDocument();
    }
    expect(learned(1)).toBeInTheDocument();
  });
  it('change: wiping across the image, also with the arrow keys', () => {
    setup();
    to(2);
    const line = screen.getByRole('slider');
    fireEvent.keyDown(line, { key: 'ArrowLeft' });
    expect(learned(2)).toBeNull();
    for (let i = 0; i < 12; i++) fireEvent.keyDown(line, { key: 'ArrowLeft' });
    expect(learned(2)).toBeInTheDocument();
  });
  it('motion: one full turn of the colours, 12 cm', () => {
    setup();
    to(3);
    const slider = screen.getByRole('slider');
    fireEvent.change(slider, { target: { value: '11' } });
    expect(learned(3)).toBeNull();
    fireEvent.change(slider, { target: { value: '12' } });
    expect(learned(3)).toBeInTheDocument();
    expect(screen.getByText('Venezuela, June 2026')).toBeInTheDocument();
  });
  it('trust: opening all three layers', () => {
    setup();
    to(4);
    for (const l of LAYERS) press(new RegExp(`^${l.name}`));
    expect(learned(4)).toBeInTheDocument();
  });
  it('after a success the next idea comes by itself, unless the visitor goes on trying things', () => {
    vi.useFakeTimers();
    setup();
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(title()).toBe(SLIDES[0].title); // never before it is done
    press('Make it night');
    act(() => { vi.advanceTimersByTime(500); });
    fireEvent.pointerDown(document.body);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(title()).toBe(SLIDES[0].title);
    press('Next');
    press('Back');
    press('Make it night');
    act(() => { vi.advanceTimersByTime(500); });
    act(() => { vi.advanceTimersByTime(9500); });
    expect(title()).toBe(SLIDES[1].title);
  });
});

describe('the introduction claims only what the app and its data show', () => {
  it('its numbers are the ones in the explanations of the investigations', () => {
    const insar = CONCEPTS.find((c) => c.id === 'insar')!;
    expect(insar.scientific).toContain('λ/2 ≈ 12 cm'); // one turn of the colours
    expect(EVENT_CONTENT['venezuela-2026'].readSimple.join(' ')).toContain('about 42 cm');
    expect(SLIDES[3].learned).toContain('12 cm');
    // the real picture next to it uses wider steps, and says so itself
    expect(fs.readFileSync(path.resolve(__dirname, '../../src/tutorial/scenes.tsx'), 'utf8')).toContain('In this NASA picture one full turn is about 42 cm.');
  });
  it('the pictures it shows ship, and stay light', () => {
    for (const f of ['flood-before', 'flood-after', 'flood-water', 'flood-browse', 'fringes', 'nisar']) {
      const file = path.resolve(__dirname, `../../public/intro/${f}.webp`);
      expect(fs.existsSync(file), f).toBe(true);
      expect(fs.statSync(file).size, f).toBeLessThan(150_000);
    }
  });
  it('every sentence of every idea, before and after the visitor acts, has a Turkish version', () => {
    vi.useFakeTimers();
    const { dialog } = setup();
    const missing: string[] = [];
    const collect = () => {
      const walk = document.createTreeWalker(dialog, NodeFilter.SHOW_TEXT);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const text = (n.nodeValue ?? '').trim();
        if (n.parentElement!.closest('[data-no-i18n]') || text === 'Radar') continue; // the same word in Turkish
        if (/[A-Za-z]{2}/.test(text) && translate(text, 'tr') === text) missing.push(text);
      }
    };
    const act1 = [
      () => press('Make it night'),
      () => { for (const n of [/Calm water/, /Fields/, /Town/]) press(n); act(() => { vi.advanceTimersByTime(3000); }); },
      () => { for (let i = 0; i < 14; i++) fireEvent.keyDown(screen.getByRole('slider'), { key: 'ArrowLeft' }); },
      () => fireEvent.change(screen.getByRole('slider'), { target: { value: '20' } }),
      () => { for (const l of LAYERS) press(new RegExp(`^${l.name}`)); },
    ];
    act1.forEach((go, i) => { collect(); go(); collect(); if (i < 4) next(); });
    expect(missing).toEqual([]);
  });
});
