// Turns on the keeping of loaded files (public/sw.js). Only in the published build: it would get in the way while developing.
export function keepForOffline() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(async () => {
      const worker = (await navigator.serviceWorker.ready).active;
      // a moment later: the program files and first map pictures are in by then
      window.setTimeout(() => worker?.postMessage({ keep: performance.getEntriesByType('resource').map((e) => e.name) }), 8000);
    }).catch(() => {}); // blocked storage or an old browser: the site works as before
  });
}
