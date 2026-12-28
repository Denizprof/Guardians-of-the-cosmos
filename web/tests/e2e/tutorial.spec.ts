// The interactive tutorial (components/Tutorial.tsx) in a real browser: the visitor does each step in the live
// app and the card moves on by itself once there was time to read. Three chapters (src/tutorial/steps.ts).
// Uses Playwright's own `test`, not ./fixtures (this spec decides itself whether the visitor is new).
import { expect, test } from '@playwright/test';
import { mockServices } from './fixtures';

type Page = import('@playwright/test').Page;
const INTRO_SEEN_KEY = 'global-sar.intro-seen';
const ready = (page: Page) => expect(page.locator('.app[data-ready="true"]')).toBeAttached();
const card = (page: Page) => page.getByRole('region', { name: 'Interactive tutorial' });
const onStep = (page: Page, title: string) => expect(card(page).getByRole('heading', { level: 2 })).toHaveText(title, { timeout: 25000 });
const seen = (page: Page) => page.addInitScript((k) => { try { localStorage.setItem(k, '4'); } catch { /* storage blocked */ } }, INTRO_SEEN_KEY);
const marked = (page: Page) => page.locator('.tut-target');
const skip = (page: Page) => card(page).getByRole('button', { name: 'Skip this step' }).click();
/** The chapter's opening is over and its first step is on. */
const begun = (page: Page) => expect(page.locator('.tutorial[data-kind="step"]')).toBeVisible({ timeout: 15000 });
const cue = (page: Page, text: string) => expect(card(page).locator('.tut-cue')).toContainText(text, { timeout: 15000 });
const goOn = (page: Page) => card(page).getByRole('button', { name: 'Continue' }).click();
/** Drag the before/after handle a real distance. */
const wipe = async (page: Page) => {
  const grip = (await page.locator('.swipe-handle .grip').boundingBox())!;
  await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
  await page.mouse.down();
  await page.mouse.move(grip.x - 160, grip.y + grip.height / 2, { steps: 8 });
  await page.mouse.up();
};
/** Press the place the beacon on the globe stands on. */
const pressBeacon = async (page: Page, place: string) => {
  const beacon = page.locator('.tut-beacon.click');
  await expect(beacon).toContainText(place);
  await expect(beacon.locator('b')).toBeVisible();
  const at = () => page.evaluate(() => { const r = document.querySelector('.tut-beacon.click b')!.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; });
  // the camera may still be on its way
  let p = await at();
  await expect(async () => { const q = await at(); const still = q.x === p.x && q.y === p.y; p = q; expect(still).toBe(true); }).toPass({ intervals: [400] });
  // the card glides aside once a control gives way to the globe: it must be off the beacon, or it takes the press
  await expect.poll(() => page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.tagName, [p.x, p.y]), { message: `nothing lies on ${place}` }).toBe('CANVAS');
  await page.mouse.click(p.x, p.y);
};
const start = async (page: Page, chapter?: 'See a change' | 'Use the tools' | 'Go further') => {
  await seen(page);
  await page.goto('/');
  await ready(page);
  await page.getByRole('button', { name: 'About Global SAR' }).click();
  await page.getByRole('button', { name: 'Start the interactive tutorial' }).click();
  await onStep(page, 'Learn by doing');
  if (!chapter) return;
  await card(page).getByRole('list', { name: 'Chapters' }).getByRole('button', { name: chapter }).click();
  await begun(page);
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
  test('See a change, from the front page: each step waits for the visitor and marks the control to press', async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto('/');
    await ready(page);
    await page.locator('.front').getByRole('button', { name: 'Start the tutorial' }).first().click();
    await expect(page.locator('.front')).toHaveCount(0);
    expect(await page.evaluate((k) => localStorage.getItem(k), INTRO_SEEN_KEY)).toBe('4');
    await onStep(page, 'Learn by doing');
    await card(page).getByRole('button', { name: 'Start from the beginning' }).click();
    // the opening paints the chapter's title once; the card waits until it is over
    await expect(page.locator('.tut-open .to-title')).toHaveText('See a change');
    await begun(page);
    await expect(page.locator('.tut-open')).toHaveCount(0);

    // 1 turn the globe: shown once, but nothing counts until the visitor does it
    await onStep(page, 'Turn the Earth');
    await page.waitForTimeout(3500);
    await onStep(page, 'Turn the Earth');
    const before = await page.evaluate(() => (window as any).__gsMaps.a.getCenter().lng);
    const [p] = await globePoints(page);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
    await page.mouse.move(p.x - 120, p.y, { steps: 6 });
    await page.mouse.up();
    await expect(card(page).locator('.tut-done')).toContainText('Done');
    expect(await page.evaluate(() => (window as any).__gsMaps.a.getCenter().lng)).not.toBeCloseTo(before, 0);

    // 2 open an investigation: one action after the other, each with its control lit
    await onStep(page, 'Open a real flood');
    await cue(page, 'Press Investigations');
    await expect(marked(page)).toHaveAttribute('data-tut', 'investigations');
    await expect(page.locator('.tut-veil')).toHaveAttribute('data-on', 'true');
    await expect(page.locator('.tut-beacon')).toContainText('Limpopo River');
    await page.locator('[data-tut="investigations"]').click(); // through the dimmed layer
    await cue(page, 'Choose Flood');
    await marked(page).click();
    await cue(page, 'Press NISAR radar investigation');
    await marked(page).click();
    await expect(card(page)).toContainText('5 January and 17 January');

    // 3 the camera goes down to the flood; the handle is shown once, then the visitor drags it
    await onStep(page, 'Wipe from before to after');
    await expect.poll(() => page.evaluate(() => (window as any).__gsMaps.a.getZoom()), { timeout: 15000 }).toBeGreaterThan(8.5);
    await cue(page, 'Drag the handle left and right');
    await wipe(page);
    await expect(card(page)).toContainText('Bright blue marks the new water our team counted');
    // and it is there, on the image after the flood; it goes when the step does
    const water = () => page.evaluate(() => { const b = (window as any).__gsMaps.b; return b.getLayer('sar-water_new') ? b.getPaintProperty('sar-water_new', 'raster-opacity') : null; });
    await expect.poll(water).toBeGreaterThan(0.5);
    await goOn(page);
    await expect.poll(water).toBeNull();

    // 4 inside the panel
    await onStep(page, 'Choose how deep to go');
    await page.getByRole('group', { name: 'Explanation level' }).getByRole('button', { name: 'Scientific' }).click();
    await goOn(page);

    await onStep(page, 'Chapter complete');
    await expect(marked(page)).toHaveCount(0);
    await expect(page.locator('section.panel')).toHaveCount(0); // back to a clean globe
    await expect(card(page).getByRole('list', { name: 'What you learned' }).locator('li.on')).toHaveCount(4);
    await card(page).getByRole('button', { name: 'Next chapter: Use the tools' }).click();
    await page.keyboard.press('Space'); // any key skips the opening
    await onStep(page, 'Fly to a place');
    await expect(page.locator('.tools-drawer')).toHaveCount(0);
  });

  test('Use the tools: search, a layer, the coverage probe and a distance', async ({ page }) => {
    test.setTimeout(120_000);
    await mockServices(page);
    await start(page, 'Use the tools');
    await onStep(page, 'Fly to a place');
    const box = page.locator('[data-tut="search"] input');
    await box.fill('41.0, 29.0');
    await expect(page.getByRole('option').first()).toBeVisible(); // Enter chooses from the list, so the list comes first
    await cue(page, 'Choose a result');
    await box.press('Enter');

    await onStep(page, 'Add satellite data');
    await cue(page, 'Press Satellite layers');
    await expect(marked(page)).toHaveAttribute('data-tut', 'layers');
    await marked(page).click();
    await cue(page, 'Tick Vegetation greenness');
    await page.getByRole('checkbox', { name: /Vegetation greenness/ }).check();

    // the control is in the closed drawer: Tools is marked first
    await onStep(page, 'Ask what NISAR recorded');
    await cue(page, 'Press Tools');
    await expect(marked(page)).toHaveAttribute('data-tut', 'more');
    await marked(page).click();
    await cue(page, 'Press Coverage probe');
    await marked(page).click();
    await pressBeacon(page, 'Mount Etna');

    await onStep(page, 'Measure a distance');
    // the layer the tutorial switched on and the probe do not stay in the way
    await expect(page.locator('[data-tut="layers"] .tool-count')).toHaveCount(0);
    await expect(page.locator('section.panel')).toHaveCount(0);
    await page.locator('[data-tut="tool-measure"]').click();
    await pressBeacon(page, 'İstanbul');
    await onStep(page, 'Measure a distance'); // one point is not a distance
    await pressBeacon(page, 'Ankara');
    const km = card(page).locator('.tut-result');
    await expect(km).toHaveText(/km$/);
    expect(parseFloat((await km.textContent())!)).toBeGreaterThan(330); // about 350 km in a straight line
    expect(parseFloat((await km.textContent())!)).toBeLessThan(370);
    await onStep(page, 'Chapter complete');
    await card(page).getByRole('button', { name: 'Back to exploring' }).click();
    await expect(card(page)).toHaveCount(0);
    await expect(marked(page)).toHaveCount(0);
  });

  test('Go further: weather, a mountain, Türkiye, the assistant and a measured earthquake', async ({ page }) => {
    test.setTimeout(180_000);
    await openMeteo(page);
    await start(page, 'Go further');
    await onStep(page, 'Check the weather');
    await marked(page).click(); // Tools
    await page.locator('[data-tut="tool-weather"]').click();
    await pressBeacon(page, 'İzmir');
    await expect(card(page).locator('.tut-result')).toHaveText('16 °C');
    await goOn(page);
    await onStep(page, 'See a mountain from the side');
    await expect(page.locator('.maptools-info.wx')).toHaveCount(0); // the weather is gone
    await page.locator('[data-tut="tool-mountain"]').click();
    await pressBeacon(page, 'Mount Ağrı');
    await goOn(page);
    await onStep(page, 'Find what Türkiye mines');
    await page.locator('[data-tut="turkey"]').click();
    await cue(page, 'Choose Boron');
    await marked(page).click();
    await goOn(page);
    await onStep(page, 'Ask a question');
    await page.locator('[data-tut="ask"]').click();
    await cue(page, 'Pick an example');
    await onStep(page, 'Ask a question'); // an open chat is not a question yet
    await page.locator('.asst-suggest button').first().click();
    await goOn(page);
    await onStep(page, 'Measure an earthquake');
    for (const c of ['Press Investigations', 'Choose Earthquake', 'Press NISAR radar investigation']) {
      await cue(page, c);
      await marked(page).click();
    }
    await cue(page, 'Drag the handle left and right');
    await wipe(page);
    await expect(card(page)).toContainText('up to about 45 cm');
    await goOn(page);
    await onStep(page, 'Tutorial complete');
    await card(page).getByRole('button', { name: 'All chapters' }).click();
    await expect(card(page).getByRole('button', { name: /Go further/ })).toContainText('Done');
  });

  test('it can be started again, skipped and ended at any time', async ({ page }) => {
    await start(page, 'See a change');
    await expect(page.locator('section.panel[aria-label="About Global SAR"]')).toHaveCount(0); // starts on a clean app
    await onStep(page, 'Turn the Earth');
    await skip(page);
    await onStep(page, 'Open a real flood');
    await card(page).getByRole('button', { name: 'Back' }).click();
    await onStep(page, 'Turn the Earth');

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

  for (const vp of [{ width: 1440, height: 900 }, { width: 1280, height: 640 }, { width: 800, height: 900 }, { width: 375, height: 812 }, { width: 360, height: 640 }]) {
    test(`at ${vp.width} x ${vp.height} every card stays on screen and never covers the control it points at`, async ({ page }) => {
      test.setTimeout(180_000);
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
      await begun(page);
      await check('globe');
      await skip(page);
      await check('investigations');
      await page.locator('[data-tut="investigations"]').click();
      await cue(page, 'Choose Flood');
      await check('event types');
      await marked(page).click();
      await cue(page, 'Press NISAR radar investigation');
      await check('activity panel');
      await marked(page).click();
      await onStep(page, 'Wipe from before to after');
      await cue(page, 'Drag the handle');
      await check('wipe');
      await skip(page);
      await check('level');
      await skip(page);
      await onStep(page, 'Chapter complete');
      await check('end');
      await card(page).getByRole('button', { name: 'Next chapter: Use the tools' }).click();
      await begun(page);
      await check('search');
      await skip(page);
      await cue(page, 'Press Satellite layers');
      await check('layers');
      await marked(page).click();
      await cue(page, 'Tick Vegetation greenness');
      await check('the layer to tick');
      await skip(page);
      await check('probe');
      await skip(page);
      await check('measure');
    });
  }

  test('on a phone, what a map tool shows never covers the next button in the drawer', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openMeteo(page);
    await start(page, 'Go further');
    await skip(page);
    await onStep(page, 'See a mountain from the side');
    await marked(page).click(); // Tools
    await page.locator('[data-tut="tool-mountain"]').click();
    await expect(page.locator('.tools-drawer')).toHaveCount(0); // the globe is free to click
    await pressBeacon(page, 'Mount Ağrı');
    await expect(page.locator('.mprofile')).toBeVisible();
    await onStep(page, 'Find what Türkiye mines');
    await marked(page).click(); // Tools
    await expect(marked(page)).toHaveAttribute('data-tut', 'turkey');
    await marked(page).click();
    await expect(page.locator('.trpanel')).toBeVisible();
  });

  test('the opening can be skipped, and that press does nothing to the app behind it', async ({ page }) => {
    await seen(page);
    await page.goto('/');
    await ready(page);
    await page.getByRole('button', { name: 'About Global SAR' }).click();
    await page.getByRole('button', { name: 'Start the interactive tutorial' }).click();
    const at = (await page.locator('[data-tut="investigations"]').boundingBox())!;
    await card(page).getByRole('list', { name: 'Chapters' }).getByRole('button', { name: 'See a change' }).click();
    await expect(page.getByRole('button', { name: 'Skip', exact: true })).toBeFocused();
    await page.mouse.click(at.x + 10, at.y + 10); // where Investigations waits behind the opening
    await onStep(page, 'Turn the Earth');
    await expect(page.locator('.inv-menu')).toHaveCount(0);
  });

  test('works with the keyboard alone: arrow keys turn the globe, and a button clicks the marked place', async ({ page }) => {
    test.setTimeout(120_000);
    await openMeteo(page);
    await start(page, 'See a change');
    await onStep(page, 'Turn the Earth');
    await page.waitForTimeout(2600); // the gesture has been shown
    await page.locator('.maplibregl-canvas').first().focus();
    await page.keyboard.press('ArrowRight');
    await expect(card(page).locator('.tut-done')).toContainText('Done');
    await page.waitForTimeout(9000);
    await onStep(page, 'Turn the Earth'); // the keyboard sets the pace
    await card(page).getByRole('button', { name: 'End tutorial' }).click();
    await start(page, 'Go further');
    await marked(page).press('Enter');
    await page.locator('[data-tut="tool-weather"]').press('Enter');
    await cue(page, 'Click İzmir');
    await card(page).getByRole('button', { name: 'Use İzmir' }).press('Enter');
    await expect(card(page).locator('.tut-result')).toHaveText('16 °C');
  });

  test('says so when the weather service does not answer', async ({ page }) => {
    for (const host of ['api.open-meteo.com', 'api.met.no']) await page.route(`https://${host}/**`, (r) => r.fulfill({ status: 503, headers: { 'access-control-allow-origin': '*' }, body: '' }));
    await start(page, 'Go further');
    await marked(page).click();
    await page.locator('[data-tut="tool-weather"]').click();
    await pressBeacon(page, 'İzmir');
    await expect(card(page)).toContainText('The weather service does not answer right now');
    await expect(card(page)).not.toContainText('These are the conditions now');
  });

  test('nothing keeps moving: a step comes to rest while it waits for the visitor', async ({ page }) => {
    await start(page, 'Go further');
    await onStep(page, 'Check the weather');
    const endless = () => page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime === Infinity).length);
    expect(await endless()).toBe(0);
    await page.waitForTimeout(5000);
    expect(await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)).toBe(0);
  });

  test('with reduced motion nothing moves and everything is there at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await start(page, 'Go further');
    await expect(page.locator('.tut-open')).toHaveCount(0);
    await onStep(page, 'Check the weather');
    const moving = await page.evaluate(() => document.querySelector('.tutorial')!.getAnimations({ subtree: true }).filter((a) => a.playState === 'running' && Number(a.effect!.getComputedTiming().endTime) > 20).length);
    expect(moving).toBe(0);
    await expect(card(page).getByRole('button', { name: 'Skip this step' })).toBeVisible();
    await expect(page.locator('.tut-veil')).toHaveAttribute('data-on', 'true');
    // the camera is already at the place the step is about
    const c = await page.evaluate(() => { const a = (window as any).__gsMaps.a; return [a.getCenter().lng, a.getCenter().lat, a.isMoving()]; });
    expect(c[0]).toBeCloseTo(29.2, 0);
    expect(c[2]).toBe(false);
  });
});
