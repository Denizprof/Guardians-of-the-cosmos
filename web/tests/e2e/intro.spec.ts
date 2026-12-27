// First visit in a real browser: the front page (components/FrontPage.tsx) over the live globe, then the tool; and
// the introduction, how radar sees (components/Welcome.tsx), reached from the front page and from About.
// Uses Playwright's own `test`, not ./fixtures: that fixture marks the intro as seen so every other spec starts in the tool.
import { expect, test } from '@playwright/test';

type Page = import('@playwright/test').Page;
const INTRO_SEEN_KEY = 'global-sar.intro-seen';
const front = (page: Page) => page.locator('.front');
const intro = (page: Page) => page.getByRole('dialog', { name: /Global SAR/ });
const ready = (page: Page) => expect(page.locator('.app[data-ready="true"]')).toBeAttached();
/** Start as a returning visitor, so the tool is what loads. */
const seen = (page: Page) => page.addInitScript((k) => { try { localStorage.setItem(k, '4'); } catch { /* storage blocked */ } }, INTRO_SEEN_KEY);
const openTour = async (page: Page) => {
  await page.getByRole('button', { name: 'About Global SAR' }).click();
  const again = page.getByRole('button', { name: /Show the introduction again/ });
  await again.scrollIntoViewIfNeeded();
  await again.click();
};

test.describe('front page', () => {
  test('a first visit shows the front page as a screen of its own; Explore the globe opens the tool, remembers it, and hands it focus', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await expect(front(page)).toBeVisible();
    await expect(front(page).getByRole('heading', { level: 1 })).toHaveText('Watch the surface of the Earth change, through radar.');
    // the tool behind it cannot be reached by keyboard or pointer while the front page is up
    await expect(page.locator('.app')).toHaveAttribute('inert', '');
    expect(await front(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);
    // a whole screen: behind it only the globe shows, none of the tool's controls
    await expect(page.locator('.topbar')).toBeHidden();
    await expect(page.locator('.maplibregl-canvas').first()).toBeVisible();
    const box = await front(page).boundingBox();
    const vp = page.viewportSize()!;
    expect(box).toMatchObject({ x: 0, y: 0, width: vp.width, height: vp.height });

    const start = front(page).getByRole('button', { name: 'Explore the globe' }).last();
    await start.scrollIntoViewIfNeeded();
    await start.click();
    await expect(front(page)).toHaveCount(0);
    await expect(intro(page)).toHaveCount(0);
    await expect(page.locator('.app')).not.toHaveAttribute('inert', '');
    expect(await page.evaluate((k) => localStorage.getItem(k), INTRO_SEEN_KEY)).toBe('4');
    expect(await page.evaluate(() => !!document.activeElement?.closest('.topbar'))).toBe(true);

    await page.reload();
    await ready(page);
    await expect(front(page)).toHaveCount(0);
  });

  test('"Open the app" at the top does the same as Explore the globe', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await front(page).getByRole('button', { name: 'Open the app' }).click();
    await expect(front(page)).toHaveCount(0);
    await expect(page.getByRole('toolbar', { name: 'Map tools' })).toBeVisible();
  });

  test('a shared link to an investigation skips the front page and the tour, even on a first visit', async ({ page }) => {
    await page.goto('/#/e/venezuela-2026');
    await ready(page);
    await expect(page.locator('section.panel[aria-label$="investigation"]')).toBeVisible();
    await expect(front(page)).toHaveCount(0);
    await expect(intro(page)).toHaveCount(0);
  });

  test('on a phone the front page fits the screen width and Explore the globe can be reached', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await ready(page);
    await expect(front(page)).toBeVisible();
    expect(await front(page).evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const start = front(page).getByRole('button', { name: 'Explore the globe' }).last();
    await start.scrollIntoViewIfNeeded();
    await expect(start).toBeInViewport();
    expect((await start.boundingBox())!.height).toBeGreaterThanOrEqual(44);
  });

  test('the About tab in the tool leads back to the front page, and Explore the globe returns to the tool', async ({ page }) => {
    await page.addInitScript((k) => { try { localStorage.setItem(k, '4'); } catch { /* storage blocked */ } }, INTRO_SEEN_KEY);
    await page.goto('/');
    await ready(page);
    await expect(front(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: 'Back to the front page' }).click();
    await expect(front(page)).toBeVisible();
    await expect(front(page).getByRole('heading', { level: 1 })).toBeFocused();
    await expect(page.locator('.app')).toHaveAttribute('inert', '');

    const start = front(page).getByRole('button', { name: 'Explore the globe' }).last();
    await start.scrollIntoViewIfNeeded();
    await start.click();
    await expect(front(page)).toHaveCount(0);
    await expect(page.getByRole('toolbar', { name: 'Map tools' })).toBeVisible();
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.topbar'))).toBe(true);
  });

  test('the language switch on the front page turns it Turkish', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    await front(page).getByRole('button', { name: 'TR' }).click();
    await expect(front(page).getByRole('heading', { level: 1 })).toHaveText('Yeryüzünün değişimini radarla izleyin.');
    await expect(front(page).getByRole('button', { name: 'Küreyi keşfedin', exact: true }).first()).toBeAttached();
  });
});

test.describe('introduction: how radar sees', () => {
  test('the front page leads to it, and its last idea leads to the tutorial', async ({ page }) => {
    await page.goto('/');
    await ready(page);
    const link = front(page).getByRole('button', { name: 'How radar sees, in five steps' });
    await link.scrollIntoViewIfNeeded();
    await link.click();
    await expect(front(page)).toHaveCount(0);
    await expect(intro(page)).toBeVisible();
    for (let i = 0; i < 4; i++) await intro(page).getByRole('button', { name: 'Next' }).click();
    await intro(page).getByRole('button', { name: 'Start the tutorial' }).click();
    await expect(intro(page)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Interactive tutorial' })).toBeVisible();
  });

  test('every idea is learned by doing: light, echo, change, motion, trust', async ({ page }) => {
    test.setTimeout(90_000);
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    const won = intro(page).locator('.tut-won');
    const next = () => intro(page).getByRole('button', { name: 'Next' }).click();
    await intro(page).getByRole('button', { name: 'Bring in clouds' }).click();
    await expect(won).toContainText('The radar image has not changed');
    await next();
    for (const n of [/Calm water/, /Fields/, /Town/]) {
      await expect(won).toHaveCount(0);
      await intro(page).getByRole('button', { name: n }).click();
    }
    await expect(won).toContainText('water looks dark');
    await next();
    await page.waitForTimeout(3200); // the line crosses the picture once by itself; that is not the visitor
    await expect(won).toHaveCount(0);
    const w = (await intro(page).locator('.wipe').boundingBox())!;
    await page.mouse.move(w.x + w.width * 0.5, w.y + w.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(w.x + w.width * 0.9, w.y + w.height * 0.5, { steps: 6 });
    await page.mouse.move(w.x + w.width * 0.2, w.y + w.height * 0.5, { steps: 6 });
    await page.mouse.up();
    await expect(won).toContainText('flood water');
    await next();
    await intro(page).getByRole('slider').fill('12');
    await expect(won).toContainText('One full turn of the colours means the ground moved 12 cm');
    await next();
    for (const n of [/^Observation/, /^Derived measurement/, /^Interpretation/]) await intro(page).getByRole('button', { name: n }).click();
    await expect(won).toContainText('how far you can trust a picture');
  });

  test('with reduced motion the ideas are shown finished: no pulse is needed to read them', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    await intro(page).getByRole('button', { name: 'Next' }).click();
    await intro(page).getByRole('button', { name: /Calm water/ }).click();
    await expect(intro(page).getByText('No echo: dark')).toBeVisible();
    const moving = await intro(page).evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && Number(a.effect!.getComputedTiming().endTime) > 20).length);
    expect(moving).toBe(0);
  });

  test('About opens the tour; its last step, Explore the globe, closes it and hands focus to the tool', async ({ page }) => {
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    await expect(front(page)).toHaveCount(0);
    await expect(intro(page)).toBeVisible();
    await expect(intro(page)).toHaveAttribute('aria-modal', 'true');
    expect(await intro(page).evaluate((el) => el.contains(document.activeElement))).toBe(true);

    for (let i = 0; i < 4; i++) await intro(page).getByRole('button', { name: 'Next' }).click();
    await page.getByRole('button', { name: 'Explore the globe' }).click();
    await expect(intro(page)).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), INTRO_SEEN_KEY)).toBe('4');
    // focus is handed over just after the dialog is gone
    await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('.topbar'))).toBe(true);
  });

  test('Escape closes the tour', async ({ page }) => {
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    await expect(intro(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(intro(page)).toHaveCount(0);
  });

  test('the tour can be reopened from the About panel, and its credits link opens About', async ({ page }) => {
    await page.addInitScript((k) => { try { localStorage.setItem(k, '4'); } catch { /* storage blocked */ } }, INTRO_SEEN_KEY);
    await page.goto('/');
    await ready(page);
    await expect(front(page)).toHaveCount(0);
    await expect(intro(page)).toHaveCount(0);

    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: /Show the introduction again/ }).click();
    await expect(intro(page)).toBeVisible();

    for (let i = 0; i < 4; i++) await intro(page).getByRole('button', { name: 'Next' }).click();
    await intro(page).getByRole('button', { name: /full credits/i }).click();
    await expect(intro(page)).toHaveCount(0);
    await expect(page.locator('section.panel[aria-label="About Global SAR"]')).toBeVisible();
  });

  test('on a phone the tour fits the screen width and its buttons stay in view', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    await expect(intro(page)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(intro(page).getByRole('button', { name: 'Next' })).toBeInViewport();
    for (let i = 0; i < 4; i++) await intro(page).getByRole('button', { name: 'Next' }).click();
    await expect(page.getByRole('button', { name: 'Explore the globe' })).toBeInViewport();
  });

  test('Skip the introduction closes it from the first idea', async ({ page }) => {
    await seen(page);
    await page.goto('/');
    await ready(page);
    await openTour(page);
    await intro(page).getByRole('button', { name: 'Skip the introduction' }).click();
    await expect(intro(page)).toHaveCount(0);
  });
});
