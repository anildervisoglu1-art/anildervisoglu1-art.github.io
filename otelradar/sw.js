// Yalnızca uygulama kabuğu saklanır. Google verisi (/api/) hiçbir zaman önbelleğe alınmaz.
const CACHE = 'otelradar-kabuk-v33';
const SHELL = ['/', '/style.css', '/js/app.js', '/js/core.js', '/js/regions.js', '/js/places.js', '/js/ilceler.js', '/js/map.js', '/js/google.js', '/manifest.webmanifest', '/icons/icon-192.png', '/icons/icon.svg', '/icons/google-maps.svg'].map((x) => new URL('.' + x, self.registration.scope).pathname);
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((x) => new Request(x, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('otelradar-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return;
  e.respondWith(fetch(e.request).then((r) => {
    if (r.ok && SHELL.includes(u.pathname)) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(u.pathname, c))); }
    return r;
  }).catch(async () => (await caches.match(u.pathname, { cacheName: CACHE })) || (e.request.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).pathname, { cacheName: CACHE }) : Response.error())));
});
