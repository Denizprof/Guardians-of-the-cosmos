import { deflateSync, crc32 } from 'node:zlib';
import type { Page, Route } from '@playwright/test';
import { archive, slice, square, vectorTile } from '../fixtures/cityTiles';
import { aboutPanel, expect, openAbout, test } from './fixtures';

// The 3D city of Türkiye, on made-up tiles: one tower in the middle of a tile in Istanbul, and a street beside it.
const X = 9511, Y = 6142, N = 2 ** 14;
const CENTRE: [number, number] = [((X + 0.5) / N) * 360 - 180, (Math.atan(Math.sinh(Math.PI * (1 - (2 * (Y + 0.5)) / N))) * 180) / Math.PI];
const CORS = { 'access-control-allow-origin': '*' };

/** A flat elevation tile at sea level. */
function flatGround(): Buffer {
  const chunk = (name: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(name, 'latin1'), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4); return out; };
  const head = Buffer.from([0, 0, 1, 0, 0, 0, 1, 0, 8, 2, 0, 0, 0]), row = Buffer.alloc(1 + 256 * 3);
  for (let i = 0; i < 256; i++) row[1 + i * 3] = 128;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(Buffer.concat(Array.from({ length: 256 }, () => row)))), chunk('IEND', Buffer.alloc(0))]);
}

async function mockCity(page: Page, o: { broken?: () => boolean } = {}) {
  const file = archive([{ z: 14, x: X, y: Y, data: vectorTile({ building: [square(1948, 1948, 200, 200, { id: 'tower', '@name': 'Deneme Kulesi', height: 40 }), square(2400, 1948, 60, 60, { id: 'house' })] }) }]);
  const streets = Buffer.from(vectorTile({ transportation: [{ type: 'line', points: [[1000, 2300], [3000, 2300]], props: { class: 'minor' } }] })), ground = flatGround();
  await page.route('https://overturemaps-extras-us-west-2.s3.amazonaws.com/**', (r: Route) => {
    if (o.broken?.()) return r.fulfill({ status: 503, headers: CORS });
    const range = r.request().headers().range;
    if (range) return r.fulfill({ status: 206, headers: CORS, body: slice(file, range) });
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: { ...CORS, 'access-control-allow-headers': 'range' } });
    return r.fulfill({ status: 200, headers: CORS, body: '<ListBucketResult><CommonPrefixes><Prefix>tiles/2026-12-16.0/</Prefix></CommonPrefixes></ListBucketResult>' });
  });
  await page.route(/tiles\.openfreemap\.org\/.*\/14\/\d+\/\d+\.pbf/, (r) => (r.request().url().includes(`/14/${X}/${Y}.pbf`) ? r.fulfill({ status: 200, headers: CORS, body: streets }) : r.fulfill({ status: 204, headers: CORS })));
  await page.route('https://s3.amazonaws.com/elevation-tiles-prod/**', (r) => r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'image/png' }, body: ground }));
}

/** Lite mode (the default on the software graphics used here) has no 3D city, so it is switched off. */
async function openCity(page: Page, query = '?lite=0') {
  await page.goto(`/${query}`);
  await expect(page.locator('.app[data-ready="true"]')).toBeVisible();
  await page.waitForFunction(() => (window as any).__gsMaps?.a?.isStyleLoaded());
  await page.evaluate((center) => (window as any).__gsMaps.a.jumpTo({ center, zoom: 16.8, pitch: 0 }), CENTRE);
}
const button = (page: Page) => page.locator('.city-ctrl button').first();
const status = (page: Page) => page.locator('.city-note');
const ready = (page: Page) => expect(status(page)).toHaveAttribute('data-status', 'ready', { timeout: 40_000 });
const clickMiddle = async (page: Page) => { const b = (await page.locator('.maplibregl-canvas').first().boundingBox())!; await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };

test.describe('3D city of Türkiye', () => {
  test('buildings load, and a click opens the card of the building, in both languages', async ({ page }) => {
    await mockCity(page);
    await openCity(page);
    await ready(page);
    await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
    await clickMiddle(page);
    const card = page.locator('.city-card');
    await expect(card).toContainText('Deneme Kulesi');
    await expect(card).toContainText('40.0 m tall, about 13 floors');
    await expect(card).toContainText('Height as mapped');
    await expect(card).toContainText('drawn, not surveyed');

    await openCity(page, '?lite=0&lang=tr');
    await ready(page);
    await expect(button(page)).toHaveText('3B şehir');
    await clickMiddle(page);
    await expect(card).toContainText('Deneme Kulesi'); // a name is not translated
    await expect(card).toContainText('40.0 m yüksek, yaklaşık 13 kat');
    await expect(card).toContainText('ölçüm değildir');
  });

  test('the button switches it off and on, and the choice is remembered', async ({ page }) => {
    await mockCity(page);
    await openCity(page);
    await ready(page);
    const drawn = () => page.evaluate(() => { const m = (window as any).__gsMaps.a; return [!!m.getLayer('city-3d'), !!m.getSource('city-surfaces'), !!m.getSource('city-credit')]; });
    expect(await drawn()).toEqual([true, true, true]);
    await clickMiddle(page);
    await expect(page.locator('.city-card')).toBeVisible();
    await button(page).click();
    await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
    await expect(page.locator('.city-card')).toHaveCount(0);
    expect(await drawn()).toEqual([false, false, false]);
    await openCity(page);
    await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
    await button(page).click();
    await ready(page);
    expect(await drawn()).toEqual([true, true, true]);
  });

  test('says so when buildings cannot be loaded, and recovers', async ({ page }) => {
    let broken = true;
    await mockCity(page, { broken: () => broken });
    await openCity(page);
    await expect(status(page)).toHaveText(/could not be loaded/, { timeout: 40_000 });
    broken = false;
    await button(page).click();
    await button(page).click();
    await ready(page);
  });

  test('is offered only over Türkiye, and not in lite mode', async ({ page }) => {
    await mockCity(page);
    await openCity(page);
    await expect(button(page)).toBeVisible();
    await page.evaluate(() => (window as any).__gsMaps.a.jumpTo({ center: [2.35, 48.85], zoom: 16 }));
    await expect(button(page)).toBeHidden();
    await openCity(page, '?lite=1');
    await expect(page.locator('.city-ctrl')).toHaveCount(0);
  });

  test('the About panel names its sources', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.app[data-ready="true"]')).toBeVisible();
    await openAbout(page);
    await expect(aboutPanel(page)).toContainText('Overture Maps Foundation, © OpenStreetMap contributors, Microsoft and Google (ODbL)');
    await expect(aboutPanel(page)).toContainText('Heights nobody has mapped are estimated');
  });
});

test.describe('3D city on a phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  test('starts switched off and loads nothing until asked; the choice is remembered', async ({ page }) => {
    await mockCity(page);
    const asked: string[] = [];
    page.on('request', (r) => { if (r.url().includes('overturemaps')) asked.push(r.url()); });
    await openCity(page);
    await expect(button(page)).toHaveAttribute('aria-pressed', 'false');
    await page.waitForTimeout(1500);
    expect(asked).toEqual([]);
    await button(page).tap();
    await ready(page);
    await openCity(page);
    await expect(button(page)).toHaveAttribute('aria-pressed', 'true');
    await ready(page);
  });
  test('the button is on screen, a tap opens the card and the card fits', async ({ page }) => {
    await mockCity(page);
    await openCity(page);
    await button(page).tap();
    await ready(page);
    await page.waitForFunction(() => { const m = (window as any).__gsMaps.a; return m.getPitch() > 60 && !m.isMoving(); }); // switching on tilts the view
    const b = (await button(page).boundingBox())!;
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.x + b.width).toBeLessThanOrEqual(375);
    expect(b.height).toBeGreaterThanOrEqual(24);
    const c = (await page.locator('.maplibregl-canvas').first().boundingBox())!;
    // the menus at the bottom move the middle of the view up, so ask the map where the building is
    const at = await page.evaluate((centre) => { const q = (window as any).__gsMaps.a.project(centre); return { x: q.x, y: q.y }; }, CENTRE);
    await page.touchscreen.tap(c.x + at.x, c.y + at.y);
    const card = (await page.locator('.city-popup .maplibregl-popup-content').boundingBox())!;
    expect(card.x).toBeGreaterThanOrEqual(0);
    expect(card.x + card.width).toBeLessThanOrEqual(375);
  });
});
