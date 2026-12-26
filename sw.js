// TOEFL Koçu — masaüstü/telefon uygulaması (PWA) servis çalışanı. Yalnızca web sitesi sürümünde kayıtlı.
// İnternet varsa her zaman en yeni sürüm gelir (önce ağ); yoksa daha önce açılan sayfa, ses ve resimler önbellekten açılır.
// BUILD her derlemede değişir: tarayıcı yeni sürümü fark eder, kurar ve açık pencereye "yeni sürüm" bildirimi gider.
const BUILD = "13675ac8fbcf";
const CACHE = "toefl-koc";
const BIG = "toefl-koc-whisper-1"; // whisper/ değişirse sayıyı artır
const SHELL = ["./", "./index.html", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png", "./audio/index.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: "reload" })))).catch(() => {}).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("toefl-koc-whisper-") && k !== BIG).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  // Yalnızca sitenin kendi dosyaları; sunucu işlevleri (/api/) ve başka sitelere dokunulmaz.
  if (req.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  e.respondWith((async () => {
    // Ses tanıma dosyaları büyüktür (~90 MB) ve değişmez: bir kez iner, sonra hep önbellekten açılır.
    if (url.pathname.includes("/whisper/")) {
      const big = await caches.open(BIG);
      const hit = await big.match(req, { ignoreSearch: true });
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok && res.status === 200) big.put(req, res.clone()).catch(() => {});
      return res;
    }
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req);
      if (res.ok && res.status === 200 && res.type === "basic") cache.put(req, res.clone()).catch(() => {});
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: true });
      if (hit) return hit;
      if (req.mode === "navigate") return (await cache.match("./index.html")) || Response.error();
      return Response.error();
    }
  })());
});
// Sürüm bilgisi (uygulama "Ayarlar"da gösterir).
self.addEventListener("message", (e) => { if (e.data === "version" && e.source) e.source.postMessage({ build: BUILD }); });
