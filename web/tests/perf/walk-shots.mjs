// Takes the pictures of the front page walkthrough (src/tutorial/Walkthrough.tsx) from the running app, in English and
// Turkish, and writes down where each marked control is. Nothing is drawn or edited: what the visitor sees there is
// the app itself. Needs `npm run dev`, the network, and Python with Pillow for the WebP files.
//   node tests/perf/walk-shots.mjs [en|tr|all] [view ...]     CHROME=/path/to/chrome when Playwright has none of its own
// PYTHON=python where python3 has another name (Windows).
// Views: home search predictions ask investigations drawer filters layers probe whatif.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(here, '../../public/front');
const BOXES = path.resolve(here, '../../src/tutorial/walkPictures.json');
const BASE = process.env.BASE_URL ?? 'http://localhost:5173/';
const TMP = fs.mkdtempSync(path.join(process.env.TMPDIR ?? '/tmp', 'walk-'));
const W = 1200;
const H = 750;
const SCALE = 1.75;
const [langArg = 'all', ...only] = process.argv.slice(2);

const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });

/** One view: open the app, bring it to the state, take the picture. `mark` notes a control for step `n` of a tool. */
async function take(lang, view, run) {
  const marks = {};
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, reducedMotion: 'reduce' });
  await page.addInitScript((l) => { localStorage.setItem('gsar-lang', l); localStorage.setItem('global-sar.intro-seen', '4'); }, lang);
  const map = (src, arg) => page.evaluate(([s, x]) => new Function('a', 'x', s)(window.__gsMaps.a, x), [src, arg]);
  const t = {
    page, map, lang,
    open: async (hash = '') => {
      await page.goto(BASE + hash);
      await page.locator('.app[data-ready="true"]').waitFor();
    },
    /** Every tile is there and the camera rests. */
    settled: async (ms = 1200) => {
      for (let i = 0; i < 50; i++) {
        await page.waitForTimeout(400);
        if (await map('return a.areTilesLoaded() && !a.isMoving()')) break;
      }
      await page.waitForTimeout(ms);
    },
    look: (o) => map('a.jumpTo({ pitch: 0, bearing: 0, ...x })', o),
    shot: async (name) => {
      await page.mouse.move(W - 2, H - 2);
      await page.waitForTimeout(250);
      const png = path.join(TMP, `${lang}-${name}.png`);
      await page.screenshot({ path: png });
      const webp = path.join(OUT, lang, `${name}.webp`);
      fs.mkdirSync(path.dirname(webp), { recursive: true });
      execFileSync(process.env.PYTHON ?? 'python3', ['-c', 'import sys; from PIL import Image; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], quality=58, method=6)', png, webp]);
      console.log(lang, name, Math.round(fs.statSync(webp).size / 1024), 'KB');
    },
    put: (tool, n, img, [x, y, w, h]) => {
      const l = Math.max(0, x), u = Math.max(0, y);
      marks[`${tool}.${n}`] = { img, box: [l, u, Math.min(W, x + w) - l, Math.min(H, y + h) - u].map(Math.round) };
    },
    mark: async (tool, n, img, sel, pad = 3) => {
      const r = await page.locator(sel).first().boundingBox();
      if (!r) throw new Error(`${lang} ${tool}: ${sel} is not on the page`);
      t.put(tool, n, img, [r.x - pad, r.y - pad, r.width + 2 * pad, r.height + 2 * pad]);
    },
    /** A place on the map: its position, and the square around it. */
    at: async (lngLat) => map('const p = a.project(x); return [p.x, p.y]', lngLat),
  };
  try { await run(t); } catch (e) { console.log(lang, view, 'FAILED', String(e).split('\n')[0]); await page.screenshot({ path: path.join(process.env.TMPDIR ?? '/tmp', `walk-fail-${lang}-${view}.png`) }); }
  await page.close();
  return marks;
}

const tut = (id) => `[data-tut="${id}"]`;
const FILTERS = tut('filters');
const GLOBE = { center: [22, 18], zoom: 1.75 };
const square = ([x, y], s) => [x - s / 2, y - s / 2, s, s];
const drawer = async (t) => { await t.page.locator(tut('more')).click(); await t.page.waitForTimeout(500); };

const VIEWS = {
  home: async (t) => {
    await t.open(); await t.look(GLOBE); await t.settled(3500);
    await t.shot('home');
    await t.mark('investigations', 0, 'home', tut('investigations'));
    await t.mark('filters', 0, 'home', tut('filters'));
    await t.mark('layers', 0, 'home', tut('layers'));
    await t.mark('ask', 0, 'home', tut('ask'));
    await t.mark('search', 0, 'home', tut('search'));
  },
  search: async (t) => {
    await t.open(); await t.look(GLOBE); await t.settled(2500);
    const list = t.page.locator('.search-results [role="option"]').first();
    for (let i = 0; i < 10; i++) { // the place service sometimes drops a connection
      await t.page.locator(`${tut('search')} input`).fill('');
      await t.page.waitForTimeout(600);
      await t.page.locator(`${tut('search')} input`).fill('Istanbul');
      if (await list.waitFor({ timeout: 6500 }).then(() => true, () => false)) break;
    }
    await t.page.waitForTimeout(500);
    await t.shot('search');
    await t.mark('search', 1, 'search', '.search-results [role="option"]', 0);
  },
  predictions: async (t) => {
    await t.open();
    await drawer(t);
    await t.page.locator(tut('predictions')).click();
    await t.page.locator(tut('more')).click();
    await t.look({ center: [26.5, 39.6], zoom: 4.7 }); await t.settled(2500);
    await t.shot('predictions-1');
    const p = await t.at([28.6, 40.8]);
    t.put('predictions', 1, 'predictions-1', square(p, 76));
    await t.page.mouse.click(p[0], p[1]);
    await t.page.locator('.panel h2').first().waitFor();
    await t.settled(2000);
    await t.shot('predictions-2');
    await t.mark('predictions', 2, 'predictions-2', '.panel .panel-body dl', 8);
  },
  ask: async (t) => {
    await t.open(); await t.look(GLOBE);
    await t.page.locator(tut('ask')).click();
    await t.page.locator('.asst-suggest button').first().waitFor();
    await t.settled(2500);
    await t.shot('ask-1');
    await t.mark('ask', 1, 'ask-1', '.asst-suggest', 6);
    await t.page.locator('.asst-suggest button').first().click();
    await t.page.locator('.asst-cites').first().waitFor();
    await t.page.waitForTimeout(900);
    await t.page.locator('.asst-cites').first().evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await t.shot('ask-2');
    await t.mark('ask', 2, 'ask-2', '.asst-cites', 5);
  },
  investigations: async (t) => {
    await t.open('#/e/mozambique-floods-2026');
    await t.page.locator('.swipe-handle').waitFor();
    await t.page.waitForTimeout(1500);
    await t.look({ center: [33.05, -24.6], zoom: 9.1 });
    await t.page.evaluate(() => document.activeElement?.blur());
    await t.settled(3000);
    await t.shot('investigations');
    await t.mark('investigations', 1, 'investigations', '.swipe-handle .grip', 8);
    await t.mark('investigations', 2, 'investigations', '.timeline', 2);
    await t.mark('investigations', 3, 'investigations', tut('level'), 5);
  },
  drawer: async (t) => {
    await t.open(); await t.look(GLOBE); await drawer(t); await t.settled(3000);
    await t.shot('drawer');
    await t.mark('whatif', 0, 'drawer', '.tool-feature >> nth=0');
    await t.mark('predictions', 0, 'drawer', tut('predictions'));
    await t.mark('probe', 0, 'drawer', tut('probe'));
  },
  filters: async (t) => {
    await t.open(); await t.look(GLOBE);
    await t.page.locator(FILTERS).click();
    await t.page.locator('.popover.filters').waitFor();
    await t.settled(2500);
    await t.shot('filters');
    const area = (sel) => t.page.locator(sel).evaluateAll((es) => es.map((e) => e.getBoundingClientRect()).reduce((a, r) => [Math.min(a[0], r.left), Math.min(a[1], r.top), Math.max(a[2], r.right), Math.max(a[3], r.bottom)], [1e4, 1e4, 0, 0]));
    const box = ([l, u, r, b]) => [l - 6, u - 5, r - l + 12, b - u + 10];
    t.put('filters', 1, 'filters', box(await area('.popover.filters .group')));
    await t.page.locator('.popover.filters .popover-body').evaluate((e) => { const h = [...e.querySelectorAll('h3')][2]; e.scrollTop += h.getBoundingClientRect().top - e.getBoundingClientRect().top - 12; });
    await t.shot('filters-2');
    const [l, u, r, b] = await area('.popover.filters .popover-body > div:not(.group)');
    const body = await t.page.locator('.popover.filters').boundingBox();
    t.put('filters', 2, 'filters-2', box([l, u, r, Math.min(b, body.y + body.height - 8)]));
  },
  layers: async (t) => {
    await t.open(); await t.look({ center: [16, 14], zoom: 2.75 });
    await t.page.locator(tut('layers')).click();
    const row = t.page.locator(tut('layer-greenness'));
    await row.waitFor();
    const scroll = (d) => row.evaluate((e, k) => { const b = e.closest('.popover-body'); b.scrollTop += e.getBoundingClientRect().top - b.getBoundingClientRect().top - k; }, d);
    await scroll(120); await t.settled(1500);
    await t.shot('layers-1');
    await t.mark('layers', 1, 'layers-1', tut('layer-greenness'), 4);
    await row.locator('input').check();
    await scroll(70); await t.settled(4000);
    await t.shot('layers-2');
    await t.mark('layers', 2, 'layers-2', '.layer-controls input[type="range"]', 8);
    await t.mark('layers', 3, 'layers-2', '.popover.layers-panel .layer-item .layer-legend', 4);
  },
  probe: async (t) => {
    await t.open(); await drawer(t);
    await t.page.locator(tut('probe')).click();
    await t.look({ center: [34.2, 39.2], zoom: 5.4 }); await t.settled(2500);
    await t.shot('probe-1');
    const p = await t.at([32.86, 39.93]);
    t.put('probe', 1, 'probe-1', square(p, 72));
    await t.page.mouse.click(p[0], p[1]);
    await t.page.locator('.coverage-viewer').waitFor({ timeout: 60000 });
    await t.settled(6000);
    const lost = await t.page.locator('.coverage-viewer img').evaluateAll((es) => es.filter((e) => !e.naturalWidth).length);
    if (lost) console.log(t.lang, 'probe-2: NASA browse pictures did not load, take this one again');
    await t.shot('probe-2');
    const v = await t.page.locator('.coverage-viewer').boundingBox();
    const s = await t.page.locator('.panel .badge').first().boundingBox();
    t.put('probe', 2, 'probe-2', [v.x, s.y - 60, v.width, s.height + 68]);
    await t.mark('probe', 3, 'probe-2', '.coverage-viewer .row .row', 5);
  },
  whatif: async (t) => {
    await t.open(); await t.look({ center: [15, 30], zoom: 2.1 }); await drawer(t);
    await t.page.locator('.tool-feature >> nth=0').click();
    await t.page.locator('.sim-lab').waitFor();
    await t.settled(2500);
    await t.shot('whatif-1');
    await t.mark('whatif', 1, 'whatif-1', '.sim-lab .sim-field', 6);
    const run = t.page.locator('.sim-form button[type="submit"]');
    await run.evaluate((e) => e.scrollIntoView({ block: 'end' }));
    await t.page.locator('.sim-lab .panel-body').evaluate((e) => { e.scrollTop += 24; });
    await t.shot('whatif-2');
    await t.mark('whatif', 2, 'whatif-2', '.sim-form button[type="submit"]', 6);
    await run.click();
    await t.page.locator('.sim-timeline').waitFor();
    await t.settled(3500);
    await t.shot('whatif-3');
    await t.mark('whatif', 3, 'whatif-3', '.sim-timeline', 4);
  },
};

for (const lang of langArg === 'all' ? ['en', 'tr'] : [langArg]) {
  const names = only.length ? only : Object.keys(VIEWS);
  const results = [];
  for (let i = 0; i < names.length; i += 3) results.push(...await Promise.all(names.slice(i, i + 3).map((v) => take(lang, v, VIEWS[v]))));
  const all = fs.existsSync(BOXES) ? JSON.parse(fs.readFileSync(BOXES, 'utf8')) : {};
  all[lang] = Object.fromEntries(Object.entries(Object.assign({}, all[lang], ...results)).sort(([a], [b]) => a.localeCompare(b)));
  fs.writeFileSync(BOXES, `{\n${Object.entries(all).map(([l, m]) => ` "${l}": {\n${Object.entries(m).map(([k, v]) => `  "${k}": ${JSON.stringify(v)}`).join(',\n')}\n }`).join(',\n')}\n}\n`);
}
await browser.close();
fs.rmSync(TMP, { recursive: true });
