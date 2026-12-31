// Keeps what the site has already loaded, for weak or broken school connections.
const APP = 'gsar-app-1';
const TILES = 'gsar-tiles-1';
const TILE_LIMIT = 1500;
const TILE_HOSTS = ['tiles.maps.eox.at', 'tiles.openfreemap.org', 'cloudless.eox.at', 's3.amazonaws.com', 'server.arcgisonline.com'];
// a radar picture of one day does not change (its address carries the date); other NASA layers do
const RADAR = 'OPERA_L2_Radiometric_Terrain_Corrected_SAR';
// the geography class works without a connection once these are in
const LESSON = ['./', 'data/events.json', 'data/layers.json', 'data/context.json', 'data/countries.json', 'data/landforms.json', 'data/plates.json', 'data/koppen.png', 'data/tr-provinces.json'];

self.strategy = (url, navigate) => {
  const u = new URL(url);
  if (u.origin === self.location.origin) {
    if (navigate) return 'network-first';
    if (u.pathname.includes('/assets/')) return 'cache-first';
    if (u.pathname.includes('/api/')) return 'network';
    return 'stale-while-revalidate';
  }
  if (u.hostname === 'gibs.earthdata.nasa.gov') return u.pathname.includes(RADAR) ? 'cache-first' : 'network';
  // the list naming the newest street map: an old copy would point at files that are gone
  if (u.hostname === 'tiles.openfreemap.org' && u.pathname === '/planet') return 'stale-while-revalidate';
  return TILE_HOSTS.includes(u.hostname) ? 'cache-first' : 'network';
};

const keep = async (name, request, response) => {
  if (!response.ok) return;
  const cache = await caches.open(name);
  await cache.put(request, response);
  if (name !== TILES) return;
  const keys = await cache.keys();
  await Promise.all(keys.slice(0, Math.max(0, keys.length - TILE_LIMIT)).map((k) => cache.delete(k)));
};

const fetchAndKeep = async (event, name) => {
  const response = await fetch(event.request);
  event.waitUntil(keep(name, event.request, response.clone()).catch(() => {})); // a full disk must not break the page
  return response;
};

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(APP).then((c) => Promise.allSettled(LESSON.map((u) => c.add(u)))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n.startsWith('gsar-') && n !== APP && n !== TILES && n !== 'gsar-city-1').map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

// the files of the first visit were loaded before this worker was in charge: the page names them
self.addEventListener('message', (event) => {
  const urls = (event.data && event.data.keep) || [];
  event.waitUntil(caches.open(APP).then((c) => Promise.allSettled(urls.filter((u) => self.strategy(u, false) !== 'network').map((u) => c.add(u)))));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const how = self.strategy(request.url, request.mode === 'navigate');
  if (how === 'network') return;
  const name = new URL(request.url).origin === self.location.origin ? APP : TILES;
  event.respondWith((async () => {
    // the address may carry ?lite=1 or the like: the page is the same
    const kept = await caches.match(request, { ignoreSearch: request.mode === 'navigate', ignoreVary: true });
    if (how === 'network-first') {
      try {
        return await fetchAndKeep(event, name);
      } catch (e) {
        const home = kept || (await caches.match('./', { ignoreVary: true }));
        if (home) return home;
        throw e;
      }
    }
    if (how === 'cache-first') return kept || fetchAndKeep(event, name);
    const fresh = fetchAndKeep(event, name);
    if (!kept) return fresh;
    event.waitUntil(fresh.catch(() => {}));
    return kept;
  })());
});
