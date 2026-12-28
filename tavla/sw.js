/*
 * Türk Tavlası — çevrim dışı önbellek (service worker).
 *
 * Ücretsiz sunucu boşta kalınca uyur; uyanırken bir süre 502 verebilir ya da
 * geç cevap verir. Oyunun kendisi (tek oyunculu, iki kişilik) sunucuya muhtaç
 * değildir: dosyalar telefonda saklanır, sunucu cevap vermezse saklanan kopya
 * açılır. Ağ çalışıyorsa her zaman yeni sürüm alınır (önce ağ).
 *
 * Sunucu bu dosyayı sunarken dosya listesini ve içerik özetini (sürüm)
 * aşağıdaki yer tutuculara yazar (server/server.js).
 */
'use strict';

const VERSION = "e870a27392c6";
const CACHE = 'tavla-' + VERSION;
const FILES = ["./","css/style.css","js/academy.js","js/ai-runner.js","js/ai-worker.js","js/ai.js","js/boards-felt.js","js/boards-original.js","js/boards.js","js/engine.js","js/game.js","js/online.js","js/sound.js","js/stats.js","js/sync.js","js/themes.js","js/ui.js","img/checker-anadolu-black.png","img/checker-anadolu-white.png","img/checker-bordo-black.png","img/checker-bordo-white.png","img/checker-ceviz-black.png","img/checker-ceviz-white.png","img/checker-gece-black.png","img/checker-gece-white.png","img/checker-kahvehane-black.png","img/checker-kahvehane-white.png","img/checker-lacivert-black.png","img/checker-lacivert-white.png","img/checker-mermer-black.png","img/checker-mermer-white.png","img/checker-osmanli-black.png","img/checker-osmanli-white.png","img/checker-turnuva-black.png","img/checker-turnuva-white.png","img/checker-yildiz-black.png","img/checker-yildiz-white.png","img/checker-yuzuk-black.png","img/checker-yuzuk-white.png","img/checker-zumrut-black.png","img/checker-zumrut-white.png","img/icon-180.png","img/icon-192.png","img/icon-512.png","img/manifest.webmanifest","img/preview-anadolu.webp","img/preview-bordo.webp","img/preview-ceviz.webp","img/preview-gece.webp","img/preview-kahvehane.webp","img/preview-lacivert.webp","img/preview-mermer.webp","img/preview-osmanli.webp","img/preview-turnuva.webp","img/preview-yildiz.webp","img/preview-yuzuk.webp","img/preview-zumrut.webp","img/ses/r0.mp3","img/ses/r1.mp3","img/ses/r10.mp3","img/ses/r11.mp3","img/ses/r12.mp3","img/ses/r13.mp3","img/ses/r14.mp3","img/ses/r15.mp3","img/ses/r16.mp3","img/ses/r17.mp3","img/ses/r2.mp3","img/ses/r3.mp3","img/ses/r4.mp3","img/ses/r5.mp3","img/ses/r6.mp3","img/ses/r7.mp3","img/ses/r8.mp3","img/ses/r9.mp3"];
const NET_WAIT = 3500; // ms: bu süre içinde cevap gelmezse saklanan kopya

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      // Biri inmese de diğerleri saklansın
      Promise.all(FILES.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {}))))
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('tavla-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function fromCache(req) {
  return caches.open(CACHE).then((c) =>
    c.match(req).then((r) => r || c.match(req, { ignoreSearch: true }))
      .then((r) => r || (req.mode === 'navigate' ? c.match('./', { ignoreSearch: true }) : null)));
}

function store(req, res) {
  if (!res || res.status !== 200 || res.type === 'opaque') return Promise.resolve();
  const copy = res.clone();
  return caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/saglik' || url.pathname === '/sw.js' || req.headers.has('range')) return;

  // Görseller ve sesler değişmez (adlarında sürüm var): önce saklanan kopya
  if (url.pathname.startsWith('/img/')) {
    e.respondWith(fromCache(req).then((hit) => hit || fetch(req).then((res) => {
      e.waitUntil(store(req, res));
      return res;
    })));
    return;
  }

  // Sayfa, kod, stil: önce ağ; ağ geç kalır ya da hata verirse saklanan kopya
  e.respondWith(new Promise((resolve) => {
    let done = false;
    const fallback = () => fromCache(req).then((hit) => hit);
    const net = fetch(req).then((res) => {
      if (res && res.ok) {
        e.waitUntil(store(req, res));
        if (!done) { done = true; resolve(res); }
        return;
      }
      // 502 gibi sunucu hatası: saklanan kopya varsa o
      return fallback().then((hit) => { if (!done) { done = true; resolve(hit || res); } });
    }).catch(() => fallback().then((hit) => {
      if (!done) { done = true; resolve(hit || new Response('Bağlantı yok. Biraz sonra yeniden deneyin.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } })); }
    }));
    e.waitUntil(net);
    setTimeout(() => {
      if (done) return;
      fallback().then((hit) => { if (hit && !done) { done = true; resolve(hit); } });
    }, NET_WAIT);
  }));
});
