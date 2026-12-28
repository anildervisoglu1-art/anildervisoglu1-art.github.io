// Uygulama kabuğu internet yokken de açılsın. Veriler telefonda (localStorage) durur; data.enc ve Claude istekleri önbelleğe alınmaz.
const CACHE = 'hayati-kabuk-v10';
const SHELL = ['./', 'index.html', 'claude-shim.js', 'hg-standalone.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png'].map((x) => new URL(x, self.registration.scope).pathname);
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((x) => x.startsWith('hayati-') && x !== CACHE).map((x) => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !SHELL.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(CACHE).then((x) => x.put(u.pathname, c))); } return r; })
    .catch(async () => (await caches.match(u.pathname, { cacheName: CACHE })) || (e.request.mode === 'navigate' ? caches.match(new URL('./', self.registration.scope).pathname, { cacheName: CACHE }) : Response.error())));
});
