// Speed and memory of the 3D city, on live data and this computer's own graphics card.
// Run with the dev server up: node tests/perf/city.mjs <desktop|phone> [place,place,...]
// "phone" is a phone's screen, a 4 times slower main thread and the smaller tile count a phone gets; the graphics card stays this computer's.
import { chromium } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PLACES = {
  istanbul: [28.974, 41.0256], ankara: [32.8541, 39.9208], izmir: [27.1384, 38.4189], gaziantep: [37.3781, 37.0662], konya: [32.4932, 37.8715],
  trabzon: [39.7178, 41.0027], van: [43.38, 38.5012], diyarbakir: [40.2306, 37.9144], antalya: [30.7056, 36.8841], erzurum: [41.2769, 39.9055],
};
const phone = process.argv[2] === 'phone', places = (process.argv[3] ?? Object.keys(PLACES).join(',')).split(',');
const BASE = process.env.BASE_URL ?? 'http://localhost:5173';
function findEdge() {
  for (const root of ['C:/Program Files (x86)/Microsoft/Edge/Application', 'C:/Program Files/Microsoft/Edge/Application']) if (fs.existsSync(path.join(root, 'msedge.exe'))) return path.join(root, 'msedge.exe');
  for (const root of ['C:/Program Files (x86)/Microsoft/EdgeCore', 'C:/Program Files/Microsoft/EdgeCore']) {
    if (fs.existsSync(root)) for (const v of fs.readdirSync(root).sort().reverse()) if (fs.existsSync(path.join(root, v, 'msedge.exe'))) return path.join(root, v, 'msedge.exe');
  }
}
const browser = await chromium.launch({ executablePath: process.env.EDGE_PATH ?? findEdge(), args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu', '--enable-precise-memory-info'] });
// never leaves a browser behind, also when something hangs
setTimeout(() => { console.log('gave up: out of time'); void browser.close().finally(() => process.exit(1)); }, 1000 * Number(process.env.LIMIT_SEC ?? 300)).unref();
const context = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } : { viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
await page.addInitScript((small) => {
  localStorage.setItem('global-sar.intro-seen', '3');
  localStorage.setItem('gsar-city', '0'); // starts switched off, for the comparison
  if (small) { Object.defineProperty(navigator, 'deviceMemory', { get: () => 4 }); Object.defineProperty(navigator, 'hardwareConcurrency', { get: () => 8 }); }
  window.__long = [];
  new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long.push(e.duration); }).observe({ entryTypes: ['longtask'] });
  // bytes held by the graphics card: every buffer, texture and render buffer the page makes
  const g = WebGL2RenderingContext.prototype, held = new Map(), bound = new WeakMap(), mb = () => [...held.values()].reduce((s, v) => s + v, 0) / 1048576;
  window.__gpu = mb;
  const now = (gl, k) => bound.get(gl)?.get(k), hook = (name, f) => { const o = g[name]; g[name] = function (...a) { const r = o.apply(this, a); f(this, a, r); return r; }; };
  const bind = (gl, k, v) => { if (!bound.has(gl)) bound.set(gl, new Map()); bound.get(gl).set(k, v); };
  const unit = (gl) => now(gl, 'unit') ?? 0;
  hook('activeTexture', (gl, [u]) => bind(gl, 'unit', u));
  hook('bindBuffer', (gl, [t, b]) => bind(gl, t, b)); hook('bindTexture', (gl, [t, x]) => bind(gl, `t${unit(gl)}-${t}`, x)); hook('bindRenderbuffer', (gl, [, r]) => bind(gl, 'r', r));
  hook('bufferData', (gl, [t, d]) => { const b = now(gl, t); if (b) held.set(b, typeof d === 'number' ? d : d?.byteLength ?? 0); });
  hook('texStorage2D', (gl, [t, levels, f, w, h]) => { const x = now(gl, `t${unit(gl)}-${t}`); if (x) held.set(x, w * h * (f === gl.R16F ? 2 : 4) * (levels > 1 ? 4 / 3 : 1)); });
  hook('texImage2D', (gl, a) => { const x = now(gl, `t${unit(gl)}-${a[0]}`), s = a[a.length - 1], w = a.length > 6 ? a[3] : s?.width, h = a.length > 6 ? a[4] : s?.height; if (x && a[1] === 0) held.set(x, (w || 0) * (h || 0) * 4); });
  hook('renderbufferStorage', (gl, [, , w, h]) => { const r = now(gl, 'r'); if (r) held.set(r, w * h * 4); });
  for (const n of ['deleteBuffer', 'deleteTexture', 'deleteRenderbuffer']) hook(n, (_gl, [x]) => held.delete(x));
}, phone);
let bytes = 0;
page.on('requestfinished', (r) => { if (/overturemaps|openfreemap|elevation-tiles|arcgisonline/.test(r.url())) r.sizes().then((s) => { bytes += s.responseBodySize; }).catch(() => {}); });

const system = await browser.newBrowserCDPSession(), cdp = await context.newCDPSession(page);
/** Private memory in MB of the page's process and of the graphics process. */
async function memory() {
  await cdp.send('HeapProfiler.collectGarbage');
  const { processInfo } = await system.send('SystemInfo.getProcessInfo'), ids = processInfo.map((p) => p.id);
  const rows = JSON.parse(execFileSync('powershell', ['-NoProfile', '-Command', `ConvertTo-Json @(Get-Process -Id ${ids.join(',')} -ErrorAction SilentlyContinue | Select-Object Id,PrivateMemorySize64)`], { encoding: 'utf8' }));
  const of = (type) => Math.round(Math.max(0, ...processInfo.filter((p) => p.type === type).map((p) => (rows.find((r) => r.Id === p.id)?.PrivateMemorySize64 ?? 0) / 1048576)));
  return { page: of('renderer'), graphicsProcess: of('GPU'), graphicsCard: Math.round(await page.evaluate(() => window.__gpu())) };
}
/**
 * Work for one frame in milliseconds while the camera turns and moves, page and graphics card together: the average, and
 * the slowest 1 in 20. The screen's own refresh rate does not count. 16.7 ms or less is a smooth 60 frames a second.
 */
const frames = () => page.evaluate(async () => {
  const m = window.__gsMaps.a, t = [], c = m.getCenter(), gl = m.painter.context.gl, px = new Uint8Array(4);
  for (let i = 0; i < 80; i++) {
    m.jumpTo({ bearing: m.getBearing() + 1, center: [c.lng + Math.sin(i / 15) * 5e-4, c.lat] });
    const from = performance.now();
    m.redraw();
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); // waits until the graphics card is done
    if (i >= 20) t.push(performance.now() - from);
    await new Promise(requestAnimationFrame);
  }
  m.jumpTo({ center: c });
  t.sort((a, b) => a - b);
  return { mean: +(t.reduce((s, v) => s + v, 0) / t.length).toFixed(1), slow: +t[Math.floor(t.length * 0.95)].toFixed(1) };
});
const go = (center, zoom) => page.evaluate(([c, z]) => { window.__gsMaps.a.jumpTo({ center: c, zoom: z, pitch: 62, bearing: 20 }); }, [center, zoom]); // returns nothing: copying the map object out of the page takes seconds
const toggle = () => page.evaluate(() => document.querySelector('.city-ctrl button').click());
const idle = () => page.evaluate(() => new Promise((r) => { const m = window.__gsMaps.a, t = setTimeout(r, 8000); m.once('idle', () => { clearTimeout(t); r(); }); m.triggerRepaint(); }));

await page.goto(`${BASE}/?lite=0`);
await page.waitForFunction(() => window.__gsMaps?.a?.isStyleLoaded(), null, { timeout: 30000 });
if (phone) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') console.log(`   ! ${m.text().slice(0, 160)}`); });
console.log(await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'), e = gl.getExtension('WEBGL_debug_renderer_info'); return gl.getParameter(e.UNMASKED_RENDERER_WEBGL); }));
const table = [], begun = Date.now(), note = (t) => console.log(`${((Date.now() - begun) / 1000).toFixed(1)} s  ${t}`);
await go(PLACES[places[0]], 16.8); await idle();
note('map loaded without the city');
table.push({ place: `${places[0]}, city off`, ...(await frames()), ...(await memory()) });
await toggle();
for (const name of places) {
  bytes = 0;
  await page.evaluate(() => { window.__long = []; });
  const t0 = Date.now();
  await go(PLACES[name], 16.8);
  const state = () => page.evaluate(() => document.querySelector('.city-note').dataset.status);
  let first = 0, s = '';
  while (Date.now() - t0 < 60000) {
    s = await state();
    first ||= (await page.evaluate(() => !!window.__gsMaps.a.getSource('city-surfaces') && window.__gsMaps.a.style._layers['city-3d']?.implementation?.data?.size > 0)) ? Date.now() - t0 : 0;
    if (s === 'ready' || s === 'failed' || s === 'empty') break;
    await page.waitForTimeout(50);
  }
  const all = Date.now() - t0;
  note(`${name}: ${s}`);
  await idle();
  const long = await page.evaluate(() => Math.round(Math.max(0, ...window.__long)));
  note('  map settled');
  const street = await frames();
  note(`  moving at zoom 16.8: ${street.mean} ms per frame`);
  await go(PLACES[name], 19); await idle();
  const near = await frames();
  note(`  moving at street level: ${near.mean} ms per frame`);
  table.push({ place: name, status: s, readySec: +(all / 1000).toFixed(1), longestStop: long, ...street, nearMean: near.mean, nearSlow: near.slow, ...(await memory()), downloadMB: +(bytes / 1048576).toFixed(1) });
}
await toggle(); await page.waitForTimeout(1500);
table.push({ place: 'switched off again', ...(await memory()) });
for (const row of table) console.log(JSON.stringify(row));
await browser.close();
