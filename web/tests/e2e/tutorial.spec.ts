// The interactive tutorial (components/Tutorial.tsx) in a real browser: the visitor does each step in the live
// app and the card moves on by itself. Three chapters of four steps.
// Uses Playwright's own `test`, not ./fixtures (this spec decides itself whether the visitor is new).
import { expect, test } from '@playwright/test';
import { mockServices } from './fixtures';

type Page = import('@playwright/test').Page;
const INTRO_SEEN_KEY = 'global-sar.intro-seen';
const ready = (page: Page) => expect(page.locator('.app[data-ready="true"]')).toBeAttached();
const card = (page: Page) => page.getByRole('region', { name: 'Interactive tutorial' });
const onStep = (page: Page, title: string) => expect(card(page).getByRole('heading', { level: 2 })).toHaveText(title, { timeout: 15000 });
const seen = (page: Page) => page.addInitScript((k) => { try { localStorage.setItem(k, '3'); } catch { /* storage blocked */ } }, INTRO_SEEN_KEY);
const marked = (page: Page) => page.locator('.tut-target');
const skip = (page: Page) => card(page).getByRole('button', { name: 'Skip this step' }).click();
const start = async (page: Page, chapter?: 'Basics' | 'Tools' | 'Extras') => {
  await seen(page);
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'About Global SAR' }).click();
  await page.getByRole('button', { name: 'Start the interactive tutorial' }).click();
  await onStep(page, 'Learn by doing');
  if (chapter) await card(page).getByRole('list', { name: 'Chapters' }).getByRole('button', { name: chapter }).click();
};
/** Free points on the visible globe: they survive the round trip through the projection and nothing covers them. */
const globePoints = (page: Page) =>
  page.evaluate(() => {
    const a = (window as any).__gsMaps.a;
    const canvas = a.getCanvas() as HTMLCanvasElement;
    const rect = canvas.getBoundingClientRect();
    const out: { x: number; y: number }[] = [];
    for (let y = 130; y < rect.height - 60; y += 45) {
      for (let x = 40; x < rect.width - 40; x += 45) {
        const back = a.project(a.unproject([x, y]));
        if (Math.hypot(back.x - x, back.y - y) <= 1 && document.elementFromPoint(rect.left + x, rect.top + y) === canvas) out.push({ x: rect.left + x, y: rect.top + y });
      }
    }
    const mid = (p: { x: number; y: number }) => Math.hypot(p.x - rect.width / 2, p.y - rect.height / 2);
    return out.sort((p, q) => mid(p) - mid(q));
  });
const clickGlobe = async (page: Page, n = 0) => {
  const pts = await globePoints(page);
  expect(pts.length, 'free points on the visible globe').toBeGreaterThan(n);
  await page.mouse.click(pts[n].x, pts[n].y);
};
const openMeteo = (page: Page) =>
  page.route('https://api.open-meteo.com/**', (r) => {
    const heights = r.request().url().includes('/elevation');
    const n = (new URL(r.request().url()).searchParams.get('latitude') ?? '').split(',').length;
    return r.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify(heights ? { elevation: Array.from({ length: n }, (_, i) => 500 + 20 * i) } : { current: { temperature_2m: 16, apparent_temperature: 15, relative_humidity_2m: 60, wind_speed_10m: 12, weather_code: 0 } }),
    });
  });

test.describe('interactive tutorial', () => {
  test('Basics, from the front page: each step waits for the visitor and marks the control to press', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');
    await ready(page);
    const link = page.locator('.front').getByRole('button', { name: 'Take the interactive tutorial' });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(page.locator('.front')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), INTRO_SEEN_KEY)).toBe('3');
    await onStep(page, 'Learn by doing');
    await card(page).getByRole('button', { name: 'Start from the beginning' }).click();

    // 1 move the globe: nothing happens until the visitor does it
    await onStep(page, 'Move the globe');
    await page.waitForTimeout(1500);
    await onStep(page, 'Move the globe');
    await page.mouse.move(420, 300);
    await page.mouse.wheel(0, -240);

    // 2 open an investigation: the button is marked, then the radar investigation in the activity panel
    await onStep(page, 'Open an investigation');
    await expect(marked(page)).toHaveAttribute('data-tut', 'investigations');
    await expect(page.locator('.tut-spot')).toBeVisible();
    await page.locator('[data-tut="investigations"]').click(); // through the dimmed layer
    await page.locator('.inv-menu').getByRole('button', { name: 'Flood' }).click();
    await expect(marked(page)).toHaveAttribute('data-tut', 'open-radar');
    await marked(page).click();

    // 3 and 4: inside the panel
    await onStep(page, 'See before and after');
    await expect(marked(page)).toHaveAttribute('data-tut', 'compare');
    await page.getByRole('group', { name: 'Comparison mode' }).getByRole('button', { name: 'Side by side' }).click();
    await onStep(page, 'Choose how much detail');
    await page.getByRole('group', { name: 'Explanation level' }).getByRole('button', { name: 'Scientific' }).click();

    await onStep(page, 'Chapter complete');
    await expect(marked(page)).toHaveCount(0);
    await card(page).getByRole('button', { name: 'Next chapter: Tools' }).click();
    await onStep(page, 'Find a place');
    await expect(page.locator('section.panel')).toHaveCount(0); // the chapter starts on a clean app
    await expect(page.locator('.tools-drawer')).toHaveCount(0);
  });

  test('Tools: search, a layer, the coverage probe and a distance', async ({ page }) => {
    test.setTimeout(120_000);
    await mockServices(page);
    await start(page, 'Tools');
    await onStep(page, 'Find a place');
    const box = page.locator('[data-tut="search"] input');
    await box.fill('41.0, 29.0');
    await expect(page.getByRole('option').first()).toBeVisible(); // Enter chooses from the list, so the list comes first
    await box.press('Enter');

    // the control is in the closed drawer: More tools is marked first
    await onStep(page, 'Add a satellite layer');
    await expect(marked(page)).toHaveAttribute('data-tut', 'more');
    await expect(card(page)).toContainText('Open More tools first');
    await marked(page).click();
    await expect(marked(page)).toHaveAttribute('data-tut', 'layers');
    await expect(card(page)).not.toContainText('Open More tools first');
    await marked(page).click();
    await page.getByRole('checkbox', { name: /Farmland and crop types/ }).check();

    await onStep(page, 'See what NISAR recorded');
    await marked(page).click();
    await clickGlobe(page);

    await onStep(page, 'Measure a distance');
    await page.locator('[data-tut="tool-measure"]').click();
    await clickGlobe(page, 0);
    await onStep(page, 'Measure a distance'); // one point is not a distance
    await clickGlobe(page, 12);
    await onStep(page, 'Chapter complete');
    await card(page).getByRole('button', { name: 'Back to exploring' }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(marked(page)).toHaveCount(0);
  });

  test('Extras: weather, a mountain, Türkiye and the assistant', async ({ page }) => {
    test.setTimeout(120_000);
    await openMeteo(page);
    await start(page, 'Extras');
    await onStep(page, 'Check the weather');
    await marked(page).click(); // More tools
    await page.locator('[data-tut="tool-weather"]').click();
    await clickGlobe(page);
    await onStep(page, 'Cut a mountain open');
    await page.locator('[data-tut="tool-mountain"]').click();
    await clickGlobe(page);
    await onStep(page, 'Explore Türkiye');
    await page.locator('[data-tut="turkey"]').click();
    await page.locator('.trpanel').getByRole('button', { name: 'Boron' }).click();
    await onStep(page, 'Ask the assistant');
    await page.locator('[data-tut="ask"]').click();
    await onStep(page, 'Tutorial complete');
    await card(page).getByRole('button', { name: 'All chapters' }).click();
    await expect(card(page).getByRole('button', { name: /Extras/ })).toContainText('Done');
  });

  test('it can be started again, skipped and ended at any time', async ({ page }) => {
    await start(page, 'Basics');
    await expect(page.locator('section.panel[aria-label="About Global SAR"]')).toHaveCount(0); // starts on a clean app
    await onStep(page, 'Move the globe');
    await skip(page);
    await onStep(page, 'Open an investigation');

    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: 'Start the interactive tutorial' }).click();
    await onStep(page, 'Learn by doing');
    await expect(card(page).getByRole('heading', { level: 2 })).toBeFocused();

    // going back to the front page ends it; it does not come back by itself
    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: 'Back to the front page' }).click();
    await page.locator('.front').getByRole('button', { name: 'Open the app' }).click();
    await expect(card(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: 'Start the interactive tutorial' }).click();
    await card(page).getByRole('button', { name: 'End tutorial' }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(marked(page)).toHaveCount(0);
    await expect(page.locator('.maptools-status')).toHaveCount(1);
  });

  for (const vp of [{ width: 1440, height: 900 }, { width: 1100, height: 760 }, { width: 800, height: 900 }, { width: 375, height: 812 }]) {
    test(`at ${vp.width}px every card stays on screen and never covers the control it points at`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize(vp);
      const check = async (what: string) => {
        await page.waitForTimeout(700); // the card and the drawer have settled
        const c = (await card(page).boundingBox())!;
        expect(c.x, what).toBeGreaterThanOrEqual(0);
        expect(c.y, what).toBeGreaterThanOrEqual(0);
        expect(c.x + c.width, what).toBeLessThanOrEqual(vp.width);
        expect(c.y + c.height, what).toBeLessThanOrEqual(vp.height);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), what).toBe(true);
        for (const t of await marked(page).all()) await t.click({ trial: true, timeout: 5000 }); // nothing on top of it
      };
      await start(page);
      await check('picker');
      await card(page).getByRole('button', { name: 'Start from the beginning' }).click();
      await check('globe');
      await skip(page);
      await check('investigation');
      await page.locator('[data-tut="investigations"]').click();
      await page.locator('.inv-menu').getByRole('button', { name: 'Flood' }).click();
      await check('activity panel');
      await marked(page).click();
      await onStep(page, 'See before and after');
      await check('compare');
      await skip(page);
      await check('level');
      await skip(page);
      await card(page).getByRole('button', { name: 'Next chapter: Tools' }).click();
      await check('search');
      await skip(page);
      await check('open the drawer');
      await marked(page).click();
      await check('layers');
      await marked(page).click();
      await page.locator('.layers-panel').getByRole('checkbox').first().click({ trial: true }); // the list is not behind the card
      await skip(page);
      await check('probe');
      await skip(page);
      await check('measure');
    });
  }

  test('on a phone, what a map tool shows never covers the next button in the drawer', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openMeteo(page);
    await start(page, 'Extras');
    await skip(page);
    await onStep(page, 'Cut a mountain open');
    await marked(page).click(); // More tools
    await page.locator('[data-tut="tool-mountain"]').click();
    await expect(page.locator('.tools-drawer')).toHaveCount(0); // the globe is free to click
    await clickGlobe(page);
    await expect(page.locator('.mprofile')).toBeVisible();
    await onStep(page, 'Explore Türkiye');
    await marked(page).click(); // More tools
    await expect(marked(page)).toHaveAttribute('data-tut', 'turkey');
    await marked(page).click();
    await expect(page.locator('.trpanel')).toBeVisible();
  });

  test('with reduced motion nothing moves and everything is there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, 'Extras');
    const moving = await page.evaluate(() => document.querySelector('.tutorial')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && Number(a.effect!.getComputedTiming().endTime) > 20).length);
    expect(moving).toBe(0);
    await expect(card(page).getByRole('button', { name: 'Skip this step' })).toBeVisible();
    await expect(page.locator('.tut-spot')).toBeVisible();
  });
});
