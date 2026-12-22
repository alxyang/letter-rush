// Keeps the game playable offline. Built files have a hash in their name, so a cached copy is never stale;
// everything else is fetched fresh when there is a network.
const CACHE = 'letter-rush-1';
self.addEventListener('install', (e) => {
  // The page, its script and styles, and the font they use, so the first visit is enough to play offline.
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const html = await (await fetch('./')).text();
      const files = html.match(/assets\/[^"]+/g) || [];
      const css = files.find((f) => f.endsWith('.css'));
      const font = css && (await (await fetch(css)).text()).match(/overpass-latin-wght-normal[^)"']+/);
      await cache.addAll(['./', './words.txt', ...files, ...(font ? [`assets/${font[0]}`] : [])]);
      await self.skipWaiting();
    })(),
  );
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  const keep = (res) => {
    if (res.ok) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(e.request, copy)));
    }
    return res;
  };
  if (url.pathname.includes('/assets/')) e.respondWith(caches.match(e.request).then((hit) => hit || fetch(e.request).then(keep)));
  else e.respondWith(fetch(e.request).then(keep).catch(() => caches.match(e.request).then((hit) => hit || Response.error())));
});
