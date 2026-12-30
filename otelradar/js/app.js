import * as C from './core.js';
import { REGIONS, PROVINCES } from './regions.js';
import { PROV, SPOTS } from './places.js';
import { DISTRICTS } from './ilceler.js';
const ilOf = (x) => x.sub.split(', ').pop();
const district = (name, il) => DISTRICTS.find((d) => d.il === il && d.name === name);
// Tatil yerleri. Adı bir ilçeyse her yerden ilçenin tamamı aranır, aynı ad iki farklı sonuç vermez.
const AREAS = [...REGIONS, ...SPOTS].map((x) => { const d = district(x.name, ilOf(x)); return d ? { ...x, rect: d.rect, at: d.at, il: d.il } : x; });
const dName = (d) => (d.name === 'Merkez' ? `${d.il} Merkez` : d.name);
import { createMap } from './map.js';
import { SKUS, ApiError, createApi, quotaText, renewHour } from './google.js';

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const web = (u) => (/^https?:\/\//i.test(u ?? '') ? u : null);

/* ---------- ikonlar ---------- */
const I = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  map: '<path d="M9 4 3.5 6.5v13L9 17l6 2.5 5.5-2.5V4L15 6.5z"/><path d="M9 4v13M15 6.5v13"/>',
  heart: '<path d="M12 20S3.5 15 3.5 9.2A4.6 4.6 0 0 1 12 6.7a4.6 4.6 0 0 1 8.500 2.500C20.500 15 12 20 12 20z"/>',
  compare: '<path d="M8 4v16M16 4v16M4 8h8M12 16h8"/>',
  pin: '<path d="M12 21s7-6.200 7-11.500a7 7 0 1 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.300"/>',
  locate: '<circle cx="12" cy="12" r="6"/><path d="M12 2.500V6M12 18v3.500M2.500 12H6M18 12h3.500"/>',
  back: '<path d="m14.500 5-7 7 7 7"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', right: '<path d="m9.500 6 6 6-6 6"/>',
  filter: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  phone: '<path d="M6 3.500h3l1.500 4.500-2 1.500a11 11 0 0 0 5 5l1.500-2 4.500 1.500v3a2 2 0 0 1-2.200 2A16 16 0 0 1 4 5.700a2 2 0 0 1 2-2.200z"/>',
  globe: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>',
  mark: '<path d="m12 3.500 2.600 5.400 5.900.800-4.300 4.100 1.100 5.900L12 16.900l-5.300 2.800 1.100-5.900L3.500 9.700l5.900-.800z"/>',
  trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 5H4.500v1.500A3.500 3.500 0 0 0 8 10M16 5h3.500v1.500A3.500 3.500 0 0 1 16 10M12 13v4M8.500 20h7"/>',
  photo: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><circle cx="9" cy="10" r="1.600"/><path d="m4 17 5-4.500 3.500 3 3-2.500 4.500 4"/>',
  route: '<path d="M12 2.800 21.200 12 12 21.200 2.800 12z"/><path d="M9 14.500V12a1.500 1.500 0 0 1 1.500-1.500H15M13 8.500l2 2-2 2"/>',
  share: '<path d="M12 15V3.500M8 7l4-3.500L16 7M6 11H5v9.500h14V11h-1"/>',
  baby: '<circle cx="12" cy="12.500" r="8"/><path d="M12 4.500c-1.800 1.600-.4 3.700 1.300 3M9 12v.6M15 12v.6M9.300 15.400c1.500 1.700 3.900 1.700 5.400 0"/>',
  sort: '<path d="M7 4.500v15M3.500 16 7 19.500l3.500-3.500M17 19.500v-15M13.500 8 17 4.500 20.500 8"/>',
  install: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>',
  down: '<path d="m6 9.500 6 6 6-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', check: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  clock: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7v5l3.500 2"/>', info: '<circle cx="12" cy="12" r="8.500"/><path d="M12 11v5M12 7.800v.2"/>',
  bed: '<path d="M3.500 18.500V6M3.500 15h17v3.500M20.500 15v-2a3 3 0 0 0-3-3H10v5"/><circle cx="6.800" cy="11.300" r="1.500"/>',
  list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.010M4 12h.010M4 18h.010"/>',
  trash: '<path d="M5 7h14M10 7V4.500h4V7M7 7l1 13h8l1-13"/>', chat: '<path d="M4 5h16v11H10l-4 3.500V16H4z"/>',
};
const ic = (n, c = '') => `<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const star = '<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2.800 2.800 6 6.500.800-4.800 4.500 1.300 6.500L12 17.300l-5.800 3.300 1.300-6.500L2.700 9.600l6.500-.800z"/></svg>';

/* ---------- kalıcı veri: yalnızca Place ID ve kullanıcının kendi tercihleri ---------- */
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`or:${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`or:${k}`, JSON.stringify(v)); } catch { toast('Tarayıcı depolaması kapalı, seçimin kaydedilemedi.'); } },
};
const defLists = () => ['Yaz tatili', 'Ailece gidilecekler', 'Hafta sonu', 'Kararsız kaldıklarım'].map((name, i) => ({ id: `l${i}`, name, ids: [] }));
const S = {
  cfg: null, filters: C.emptyFilters(), sort: 'rec', search: null,
  db: new Map(), full: new Map(), user: null, lists: store.get('lists', null) ?? defLists(), listId: 'all',
  compare: store.get('compare', []), recents: store.get('recents', []), weights: store.get('weights', { rating: 2, count: 1 }),
  autoPhoto: store.get('autoPhoto', true),
};
const saveLists = () => store.set('lists', S.lists);
const favIds = () => [...new Set(S.lists.flatMap((l) => l.ids))];
const isFav = (id) => S.lists.some((l) => l.ids.includes(id));
const remember = (h) => { S.db.set(h.id, { ...S.db.get(h.id), ...h }); return h; };

/* ---------- sunucu ---------- */
class Err extends Error { constructor(code, m) { super(m); this.code = code; } }
// Sunucusuz sürüm: anahtar yalnızca bu cihazda durur, istekler doğrudan Google'a gider.
const month = () => new Date().toISOString().slice(0, 7);
const used = () => { const u = store.get('usage', {}); return u.month === month() ? u : { month: month(), n: {} }; };
const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const today = () => { const t = store.get('gun', {}); return t.d === pacificDay() ? t.n : 0; };
const direct = createApi({
  getKey: () => store.get('key', ''), isDemo: () => store.get('demo', true),
  take(sku) {
    const u = used(), n = u.n[sku] ?? 0;
    if (n >= SKUS[sku].free) throw new ApiError(429, 'BUDGET', `Bu ayki ücretsiz "${SKUS[sku].label}" sınırına ulaşıldı. Ücret oluşmaması için istek gönderilmedi.`);
    u.n[sku] = n + 1; store.set('usage', u); store.set('gun', { d: pacificDay(), n: today() + 1 });
  },
  config: () => ({ placesReady: !!store.get('key', ''), mapsKey: store.get('key', '') || null, demo: store.get('demo', true) }),
  usage: () => ({ month: month(), items: Object.entries(SKUS).map(([id, k]) => ({ label: k.label, used: used().n[id] ?? 0, cap: k.free })) }),
});
let device = store.get('device', false), modeP = null;
async function api(path, body) {
  if (!device) await modeP; // sunucu olup olmadığı anlaşılmadan istek gitmez
  if (device) {
    if (navigator.onLine === false && !['config', 'usage'].includes(path)) throw new Err('OFFLINE', 'İnternet bağlantısı yok.');
    const u = new URL(`/api/${path}`, location.origin);
    try { return await direct[`${body ? 'POST' : 'GET'} ${u.pathname}`](u, body); } catch (e) { throw new Err(e.code ?? 'SERVER', e instanceof ApiError ? e.message : 'Beklenmeyen bir sorun oluştu.'); }
  }
  let r;
  try {
    r = await fetch(`api/${path}`, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      headers: { ...(body && { 'Content-Type': 'application/json' }), 'X-Access-Code': encodeURIComponent(store.get('code', '')) },
    });
  } catch { throw new Err('OFFLINE', navigator.onLine === false ? 'İnternet bağlantısı yok.' : 'Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene.'); }
  const d = await r.json().catch(() => ({}));
  if (r.ok) return d;
  if (d.error === 'CODE') { askCode(); }
  throw new Err(d.error ?? 'SERVER', d.message ?? 'Sunucu yanıt vermedi.');
}
const pending = new Map();
function details(id, full) {
  if (full ? S.full.has(id) : S.db.has(id)) return Promise.resolve(full ? S.full.get(id) : S.db.get(id));
  const k = `${id}|${full}`;
  if (!pending.has(k)) {
    pending.set(k, api(`place?id=${encodeURIComponent(id)}${full ? '&full=1' : ''}`).then((h) => {
      remember(h); if (full) S.full.set(h.id, h);
      if (h.id !== id) { swapId(id, h.id); S.db.set(id, h); if (full) S.full.set(id, h); }
      return h;
    }).finally(() => pending.delete(k)));
  }
  return pending.get(k);
}
// Google yer kimliğini değiştirmişse kayıtlı kimlikleri günceller.
function swapId(a, b) {
  S.lists.forEach((l) => { l.ids = [...new Set(l.ids.map((x) => (x === a ? b : x)))]; }); saveLists();
  const all = store.get('ask', {}); if (all[a]) { all[b] = { a: { ...all[a].a, ...all[b]?.a }, note: all[b]?.note || all[a].note || '' }; delete all[a]; store.set('ask', all); }
  S.compare = [...new Set(S.compare.map((x) => (x === a ? b : x)))]; store.set('compare', S.compare);
}

/* ---------- fotoğraflar: yalnızca ekrana gelince istenir ---------- */
const uris = new Map();
const photoUri = (name) => { if (!uris.has(name)) uris.set(name, api(`photo?name=${encodeURIComponent(name)}`).then((d) => d.uri).catch((e) => { uris.delete(name); throw e; })); return uris.get(name); };
async function loadPhoto(el) {
  if (el.dataset.state) return;
  el.dataset.state = 'busy';
  try {
    const src = await photoUri(el.dataset.photo);
    const img = new Image(); img.alt = el.dataset.alt; img.decoding = 'async'; img.referrerPolicy = 'no-referrer';
    img.onload = () => { el.dataset.state = 'ok'; };
    img.onerror = () => { el.dataset.state = 'bad'; img.remove(); };
    img.src = src; el.prepend(img);
  } catch (e) { el.dataset.state = 'bad'; const s = $('.ph-note', el); if (s) s.textContent = e.code === 'BUDGET' ? 'Fotoğraf sınırı doldu' : 'Fotoğraf yüklenemedi'; }
}
const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); loadPhoto(e.target); } }), { rootMargin: '80px' });
const watchPhotos = (root) => { $$('[data-photo]:not([data-state])', root).forEach((el) => { if (S.autoPhoto || el.dataset.force) seen.observe(el); }); };
function photo(h, i = 0, force = false) {
  const p = h.photos?.[i];
  if (!p) return `<div class="ph empty">${ic('bed')}<span class="ph-note">${S.cfg?.demo ? 'Deneme modunda fotoğraf yok' : 'Google\'da fotoğraf yok'}</span></div>`;
  const by = p.by[0];
  return `<div class="ph" data-photo="${esc(p.name)}" data-alt="${esc(h.name)}" ${force ? 'data-force="1"' : ''}><span class="ph-note">${S.autoPhoto || force ? '' : '<button class="link" data-act="photo">Fotoğrafı göster</button>'}</span>${by ? `<span class="by">Foto: ${web(by.uri) ? `<a href="${esc(by.uri)}" target="_blank" rel="noopener">${esc(by.name)}</a>` : esc(by.name)}${force && web(p.uri) ? ` · <a href="${esc(p.uri)}" target="_blank" rel="noopener">Google Maps'te gör</a>` : ''}</span>` : ''}</div>`;
}

/* ---------- küçük parçalar ---------- */
let toastT;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 3400); }
const GM = '<span class="gm" translate="no">Google Maps</span>';
const LOGO = '<img class="logo" src="icons/google-maps.svg" alt="Google Maps" translate="no">';
// Bir yer arandıysa uzaklık hep o yerin merkezine göredir. Yalnızca "Yakınımdaki oteller" kullanıcıya göre ölçülür. Arama alanı dışındaki otele "merkeze" uzaklık yazılmaz.
const byUser = () => !!S.user && (!S.search || !!S.search.mine);
const refPoint = () => (byUser() ? S.user : S.search?.ref);
const distKm = (h) => { const q = S.search?.rect; return byUser() || (q && h.lat >= q.south && h.lat <= q.north && h.lng >= q.west && h.lng <= q.east) ? C.distanceKm(refPoint(), h) : null; };
const distText = (h) => { const d = C.fmtKm(distKm(h)); return d ? `${byUser() ? 'Sana' : 'Merkeze'} ${d}` : null; };
const place = (h) => [h.ilce, h.il].filter((x, i, a) => x && a.indexOf(x) === i).join(', ');
const rate = (h) => (h.rating ? `<span class="rate">${star}<b>${C.fmtRating(h.rating)}</b> <span class="n">${C.fmtCount(h.count)} değerlendirme</span></span>` : '<span class="rate"><span class="n">Henüz Google puanı yok</span></span>');
const heartBtn = (h) => `<button class="round heart ${isFav(h.id) ? 'on' : ''}" data-act="fav" data-id="${esc(h.id)}" aria-pressed="${isFav(h.id)}" aria-label="Favorilere ekle: ${esc(h.name)}">${ic('heart')}</button>`;
const cmpBtn = (h) => { const on = S.compare.includes(h.id); return `<button class="cmp ${on ? 'on' : ''}" data-act="cmp" data-id="${esc(h.id)}" aria-pressed="${on}">${ic(on ? 'check' : 'compare')}<span>${on ? 'Seçildi' : 'Karşılaştır'}</span></button>`; };
const revUrl = (h) => web(h.reviewsUri) ?? `https://search.google.com/local/reviews?placeid=${encodeURIComponent(h.id)}`;
// Deneme anahtarı fotoğraf vermez: otelin Google'daki fotoğraf sayfası açılır, sayfa adresi gelmediyse otelin kendi sayfası.
const phoUrl = (h) => web(h.photosUri) ?? web(h.mapsUri) ?? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.name)}&query_place_id=${encodeURIComponent(h.id)}`;
// Fotoğraflar, Yorumlar ve Karşılaştır yalnızca otel sayfasında durur, liste sade kalır.
const hotelActs = (h) => `<div class="c-acts${h.photos?.length || !h.count ? '' : ' three'}">${h.photos?.length ? '' : `<a class="fo" href="${esc(phoUrl(h))}" target="_blank" rel="noopener" aria-label="Fotoğraflar: ${esc(h.name)}">${ic('photo')}Fotoğraflar</a>`}${h.count ? `<a class="rv" href="${esc(revUrl(h))}" target="_blank" rel="noopener" aria-label="Yorumları oku: ${esc(h.name)}">${ic('chat')}Yorumlar</a>` : ''}${cmpBtn(h)}</div>`;
const attr = (h) => (h.attributions?.length ? `<p class="fine">Kaynak: ${h.attributions.map((a) => (web(a.uri) ? `<a href="${esc(a.uri)}" target="_blank" rel="noopener">${esc(a.name)}</a>` : esc(a.name))).join(', ')}</p>` : '');
const bars = (t) => { const k = { 'Az yorum': 1, 'Yeterli yorum': 2, 'Çok yorum': 3 }[t]; return `<svg class="bars" viewBox="0 0 14 14" aria-hidden="true">${[[1, 8, 5], [5.5, 5, 8], [10, 1.5, 11.5]].map(([x, y, b], i) => `<rect x="${x}" y="${y}" width="3" height="${b}" rx="1.2" opacity="${i < k ? 1 : 0.3}"/>`).join('')}</svg>`; };
// Dolu yeşil rozet yalnızca puanı da 4,0 ve üstü olan çok yorumlu otele verilir: düşük puanlı otel övülmüş gibi görünmez.
const trustTag = (h) => { const t = C.trust(h), hi = t === 'Çok yorum' && h.rating >= 4; return t ? `<em class="tr ${hi ? 'hi' : { 'Az yorum': 'lo', 'Yeterli yorum': 'mid', 'Çok yorum': 'flat-tr' }[t]}">${bars(t)}${t}</em>` : ''; };
const distRow = (h) => { const d = distText(h); return d ? `<p class="where">${ic('pin')}${esc(d)}</p>` : ''; };
// Puan kutusu kartın solunda durur. Fotoğraf varsa yerini fotoğraf alır, puan satıra geçer.
// Kutunun altın kenarı 5 üzerinden puan kadar dolar.
const RING = 'M36 3.5H49A19.5 19.5 0 0 1 68.5 23V49A19.5 19.5 0 0 1 49 68.5H23A19.5 19.5 0 0 1 3.5 49V23A19.5 19.5 0 0 1 23 3.5Z';
const tile = (h) => `<div class="tile" role="img" aria-label="${h.rating ? `Google puanı 5 üzerinden ${C.fmtRating(h.rating)}` : 'Google puanı yok'}"><svg class="ring" viewBox="0 0 72 72" aria-hidden="true"><path d="${RING}"/>${h.rating ? `<path class="fill" pathLength="100" stroke-dasharray="${(h.rating * 20).toFixed(1)} 100" d="${RING}"/>` : ''}</svg><b>${C.fmtRating(h.rating)}</b>${h.rating ? star : ''}</div>`;
// Otopark işareti: yeşil P sorunsuz, kırmızı P sorunlu. Bilgi yoksa işaret konmaz. Kullanıcının kendi işareti önce gelir.
const parkOf = (h) => { const m = store.get('park', {})[h.id]; return m ? { state: m, src: 'me' } : S.full.get(h.id)?.park ?? h.park ?? null; };
const pMark = (st) => `<span class="pk ${st ?? 'un'}" role="img" aria-label="${{ good: 'Otopark: olumlu', bad: 'Otopark: sorunlu' }[st] ?? 'Otopark bilgisi yok'}">P</span>`;
// Google'ın "çocuklara uygun" alanı neredeyse her otelde işaretlidir ve bebek kabulünü göstermez: ondan işaret üretilmez.
// Bebek işareti yalnızca kullanıcı otelden öğrenip işaretlerse veya otelin adında yetişkin oteli olduğu yazıyorsa çıkar.
const kidOf = (h) => { const m = store.get('kid', {})[h.id]; return m ? { state: m, src: 'me' } : C.adultOnly(h.name) ? { state: 'bad', src: 'name' } : null; };
const kMark = (st) => `<span class="pk kid ${st ?? 'un'}" role="img" aria-label="${{ good: 'Bebek kabul ediyor', bad: 'Bebek kabul etmiyor' }[st] ?? 'Bebek kabulü bilinmiyor'}">${ic('baby')}</span>`;
const parkTag = (h) => { const p = parkOf(h), k = kidOf(h); return `${p ? pMark(p.state) : ''}${k ? kMark(k.state) : ''}`; };
// Google'da otel adı, yeri ve konuyla hazır arama açar. Sonuç okunmaz, kullanıcı bakıp kendisi işaretler.
const askWeb = (h, words, t) => `<a class="btn ghost wide askw" href="https://www.google.com/search?q=${encodeURIComponent([h.name, place(h).replace(/,/g, ''), words].filter(Boolean).join(' '))}" target="_blank" rel="noopener">${ic('search')}${t}</a>`;
const markBtns = (h, k, x, mark, items) => `<div class="pkc">${items.map(([v, t]) => { const on = x?.src === 'me' && x.state === v; return `<button class="chip ${on ? 'on' : ''}" data-act="mark" data-k="${k}" data-id="${esc(h.id)}" data-v="${v}" aria-pressed="${on}">${mark(v)}${t}</button>`; }).join('')}</div>`;
function kidBox(h) {
  const k = kidOf(h), t = k?.src === 'name' ? 'Yetişkin oteli olabilir' : { good: 'Bebek kabul ediyor', bad: 'Bebek kabul etmiyor' }[k?.state] ?? 'Bebek kabulü bilinmiyor';
  const note = k?.src === 'me' ? 'Senin işaretin.' : k ? 'Otelin adında öyle yazıyor. Otele sorup kesinleştir.' : 'Google bu bilgiyi vermiyor. Rezervasyondan önce otele sor.';
  return `<section class="pkb kidb"><div class="pkh kidr">${kMark(k?.state)}<div><b>${t}</b><p>${note}</p></div></div>${askWeb(h, 'bebek kabul ediyor mu', 'Bebek bilgisini ara')}<p class="pkq">Öğrendiysen işaretle:</p>${markBtns(h, 'kid', k, kMark, [['good', 'Kabul ediyor'], ['bad', 'Etmiyor']])}</section>`;
}
function parkBox(h) {
  const p = parkOf(h), t = !p ? 'Otopark bilgisi yok' : p.src === 'google' ? p.text : p.state === 'good' ? 'Park etmek sorun değil' : 'Otoparkta sorun var';
  const from = !p ? '' : p.src === 'me' ? 'Senin işaretin.' : p.src === 'google' ? "Google'daki otel bilgisinden." : `"${esc(p.text)}" <span class="by2">${esc(p.by)}, Google yorumu.</span>`;
  const note = p?.src === 'review' ? "Google'ın verdiği en fazla 5 yoruma bakıldı." : p?.src === 'me' ? '' : S.cfg?.demo ? 'Ücretsiz anahtar yorumları vermiyor, yorumlara bakılamadı.' : 'Gelen yorumlarda otoparktan söz edilmiyor.';
  return `<section class="pkb"><div class="pkh">${pMark(p?.state)}<div><b>${t}</b>${from || note ? `<p>${from}${from && note ? ' ' : ''}${note}</p>` : ''}</div></div>${askWeb(h, 'otopark', 'Otopark bilgisini ara')}<p class="pkq">Öğrendiysen işaretle:</p>${markBtns(h, 'park', p, pMark, [['good', 'Park kolay'], ['bad', 'Sorunlu']])}</section>`;
}
// Otel sayfasının üstündeki kutular. Otopark ve bebek yalnızca bilgi varsa çıkar, bilinmeyen gösterilmez.
function glance(h) {
  const p = parkOf(h), k = kidOf(h), d = C.fmtKm(distKm(h));
  const pt = !p ? '' : p.src === 'google' ? p.text : p.state === 'good' ? 'Park etmek kolay' : 'Otopark sorunlu', ps = !p ? '' : { me: 'Senin işaretin', google: 'Google bilgisi', review: 'Google yorumu' }[p.src];
  const kt = k?.src === 'name' ? 'Yetişkin oteli olabilir' : { good: 'Bebek kabul ediyor', bad: 'Bebek kabul etmiyor' }[k?.state] ?? '', ks = k?.src === 'me' ? 'Senin işaretin' : 'Adında yazıyor';
  const id = `data-id="${esc(h.id)}"`, box = (k, m, t, n) => `<button class="gl" data-act="know" data-k="${k}" ${id}><span class="gl-t">${m}${ic('right')}</span><b>${t}</b><small>${n}</small></button>`;
  return `<div class="glance">${h.rating ? `<a class="gl gl-r" href="${esc(revUrl(h))}" target="_blank" rel="noopener">${tile(h)}<span><b>${C.fmtCount(h.count)}</b><small>yorum</small></span></a>` : '<div class="gl"><b>Puan yok</b><small>Google\'da henüz puanlanmamış</small></div>'}<button class="gl" data-act="on-map" ${id}><span class="gl-t">${d ? `<b class="km">${d}</b>` : ic('map')}${ic('right')}</span>${d ? `<b>${byUser() ? 'Sana uzaklık' : 'Merkeze uzaklık'}</b>` : '<b>Yeri</b>'}<small>Haritada göster</small></button>${p ? box('park', pMark(p.state), esc(pt), ps) : ''}${k ? box('kid', kMark(k.state), kt, ks) : ''}</div>`;
}
function knowSheet({ k, id }) {
  const h = S.full.get(id) ?? S.db.get(id); if (!h) return;
  openSheet(k === 'kid' ? 'Bebek' : 'Otopark', k === 'kid' ? kidBox(h) : parkBox(h)); sheet.classList.add('low');
}
const cntRow = (h) => `<div class="cr">${h.photos?.length || !h.rating ? rate(h) : `<p class="rate"><span class="n">${C.fmtCount(h.count)} değerlendirme</span></p>`}${parkTag(h)}</div>`;
const lead = (h) => (h.photos?.length ? photo(h) : tile(h));
const rateRow = (h) => `<div class="r1">${h.photos?.length || !h.rating ? rate(h) : `<span class="rate"><span class="n">${C.fmtCount(h.count)} değerlendirme</span></span>`}${trustTag(h)}</div>`;
// Listenin çoğunda aynı olan yer adı kartlarda yinelenmez, farklı olan yazılır.
const commonPlace = (list) => { const m = new Map(); for (const h of list) m.set(place(h), (m.get(place(h)) ?? 0) + 1); const [w, n] = [...m].sort((a, b) => b[1] - a[1])[0] ?? []; return n > 1 && n * 2 > list.length ? w : null; };
function card(h, common) {
  const w = place(h), d = distText(h);
  return `<article class="card ${h.photos?.length ? 'pic' : ''}" data-hotel="${esc(h.id)}">${lead(h)}<div class="card-b"><h3><a href="#/otel/${esc(h.id)}">${esc(h.name)}</a></h3>
    ${cntRow(h)}<div class="r1">${trustTag(h)}${distRow(h)}</div>${!d || w !== common ? `<p class="pl">${esc(w || 'Konum bilgisi yok')}</p>` : ''}${h.kind && h.kind !== 'Otel' && h.kind.length < 18 ? `<em class="tag">${esc(h.kind)}</em>` : ''}
    ${h.status === 'CLOSED_TEMPORARILY' ? '<p class="warn">Geçici olarak kapalı</p>' : ''}${attr(h)}</div>${heartBtn(h)}</article>`;
}
const problem = (e, act) => `<div class="empty-s"><h2>${e.code === 'SETUP' ? 'Google bağlantısı bekleniyor' : 'Sonuçlar alınamadı'}</h2><p>${esc(e.message)}</p>${e.code === 'SETUP' ? '<button class="btn" data-act="setup">Kurulum adımları</button>' : e.code === 'KEY' ? '<button class="btn" data-act="setup">Google anahtarını değiştir</button>' : `<button class="btn" data-act="${act}">Yeniden dene</button>`}</div>`;

/* ---------- arama ---------- */
const memo = new Map(); // yalnızca bu oturumun belleği
let runNo = 0;
// İlçe çerçevesine taşan komşu ilçe otelleri ayıklanır. İlçesi bilinmeyen veya tanınmayan otel gizlenmez.
const bare = (n, il) => C.norm(n).replace(C.norm(il), '').trim() || 'merkez';
const otherDistrict = (h, s) => !!s.ilce && !!h.ilce && bare(h.ilce, s.il) !== bare(s.ilce, s.il) && DISTRICTS.some((d) => d.il === s.il && bare(d.name, d.il) === bare(h.ilce, s.il));
// Her yeni yer bütün otellerle başlar: önceki yerde seçilen filtre ve sıralama taşınmaz.
const clean = () => { if (S.search) { S.filters = C.emptyFilters(); S.sort = 'rec'; } };
function queryFor(f) {
  if (f.phrase) return `${f.phrase} otel`;
  if (f.kinds.length === 1) return C.KINDS.find((k) => k.id === f.kinds[0]).label;
  return 'otel';
}
async function scan(s, rect, no, from = { token: null, page: 0, raw: 0 }) {
  let { token, raw } = from;
  for (let page = from.page; page < 3; page++) {
    s.resume = { rect, token, page, raw }; // yarıda kalırsa yalnızca kalan sayfa istenir
    const d = await api('search', { q: s.q, rect, plus: s.plus, pageToken: token });
    if (no !== runNo) return false;
    s.requests++; raw += d.raw; s.plus ||= !!d.plus;
    const ok = d.places.filter((h) => (!h.country || h.country === 'TR') && h.status !== 'CLOSED_PERMANENTLY');
    d.places.forEach((h) => { if (h.country && h.country !== 'TR') s.abroad.add(h.id); });
    ok.forEach(remember); s.all = C.mergeById(s.all, ok);
    s.hotels = s.all.filter((h) => C.inProvince(h, s.il) && !otherDistrict(h, s));
    token = d.next; paint();
    if (!token) break;
  }
  s.resume = null;
  if (raw >= 60 || token) s.saturated.push(rect);
  return true;
}
let navNo = 0; // geç gelen konum yanıtı, bu sırada başlatılmış yeni aramanın yerine geçemez
async function runSearch({ label, rect, ref, il = null, ilce = null, fit = true, auto = false, keep = null, mine = false }) {
  const f = S.filters, q = queryFor(f), plus = C.needsPlus(f);
  const key = JSON.stringify([q, plus, il, ilce, mine, Object.values(rect).map((x) => +x.toFixed(4))]);
  const no = ++runNo; navNo++;
  const hit = memo.get(key);
  if (S.search?.key !== key) $('#v-list').scrollTop = 0;
  S.search = hit ? Object.assign(hit, { label, ref: ref ?? hit.ref, loading: false }) : { key, label, rect, ref: ref ?? C.rectCenter(rect), il, ilce, mine, q, plus, keep, all: [], hotels: [], saturated: [], requests: 0, abroad: new Set(), loading: true, error: null };
  const s = S.search;
  selectHotel(null);
  if (fit) fitMap(rect);
  paint();
  if (hit) return;
  await finish(s, no, () => scan(s, rect, no));
  if (auto && no === runNo && s.hotels.length) { const n = C.areaName(s.hotels); if (n) { s.label = `${n} çevresi`; paint(); } }
}
async function finish(s, no, work) {
  try { if (await work() === false) return; memo.set(s.key, s); s.keep = null; } catch (e) {
    if (no !== runNo) return;
    if (!s.hotels.length && s.keep) { // filtre için yeni arama başarısız: eldeki liste ve filtre geri gelir
      S.search = s.keep.s; S.filters = s.keep.f; selectHotel(null); paint(); toast(`${e.message} Önceki liste korundu.`); return;
    }
    s.error = e; if (s.hotels.length) toast(e.message);
  }
  s.loading = false; paint();
}
function resume(s) {
  const no = ++runNo, r = s.resume; s.loading = true; s.error = null; paint();
  return finish(s, no, () => scan(s, r.rect, no, r).catch((e) => { if (e.code === 'BAD' && r.token) return scan(s, r.rect, no); throw e; }));
}
async function deepen() {
  const s = S.search; if (!s?.saturated.length || s.loading) return;
  const no = ++runNo, rect = s.saturated.shift(), before = s.hotels.length, parts = C.splitRect(rect);
  s.loading = true; s.error = null; paint();
  let i = 0;
  try { for (; i < parts.length; i++) if (await scan(s, parts[i], no) === false) break; } catch (e) { s.error = e; }
  s.resume = null;
  if (i < parts.length) s.saturated.push(...parts.slice(i)); // yarım kalan parçalar kaybolmaz
  s.loading = false; paint();
  if (no === runNo) toast(s.error ? s.error.message : `${s.hotels.length - before} yeni otel bulundu.`);
}
function retry(old = null) {
  const s = S.search; if (!s) return;
  if (s.resume && !needsNew(S.filters)) return resume(s);
  runSearch({ label: s.label, rect: s.rect, ref: s.ref, il: s.il, ilce: s.ilce, mine: s.mine, fit: false, keep: s.loading || !s.hotels.length ? s.keep : { s, f: old ?? S.filters } });
}
const visible = () => (S.search ? C.sortHotels(C.applyFilters(S.search.hotels, S.filters), S.sort, refPoint()) : []);
function filtersChanged(old) {
  const s = S.search;
  if (s && needsNew(S.filters) && ['liste', 'harita'].includes(route())) return retry(old);
  selectHotel(null); paint();
}
const needsNew = (f) => { const s = S.search; return !!s && (queryFor(f) !== s.q || (C.needsPlus(f) && !s.plus)); };
function pushRecent(r) { S.recents = [r, ...S.recents.filter((x) => x.label !== r.label)].slice(0, 8); store.set('recents', S.recents); renderHome(); }
function goRegion(r, view = 'liste') {
  if (r.il) return goDistrict(r.il, r.name);
  closeSheet(); clean(); pushRecent({ label: r.name, region: r.name });
  runSearch({ label: r.name, rect: r.rect, ref: r.at }); go(view);
}
function goDistrict(il, name) { // sınır uygulamada hazır: konum için Google isteği harcanmaz
  const d = district(name, il); if (!d) return;
  closeSheet(); clean(); pushRecent({ label: dName(d), il, ilce: name });
  runSearch({ label: dName(d), rect: d.rect, ref: d.at, il, ilce: name }); go('liste');
}
const places = new Map(); // yalnızca bu oturumun belleği
async function goPlace(id, label) {
  closeSheet(); const no = ++navNo;
  try {
    if (!places.has(id)) toast(`${label} aranıyor`);
    const p = places.get(id) ?? await api(`region?id=${encodeURIComponent(id)}`); places.set(id, p);
    if (no !== navNo) return; $('#toast').classList.remove('on');
    pushRecent({ label, place: p.id });
    const rect = C.atLeast(p.rect ?? C.rectAround(p, 4), 2.5);
    clean(); runSearch({ label, rect, ref: { lat: p.lat, lng: p.lng } }); go('liste');
  } catch (e) { e.code === 'SETUP' ? setupSheet() : toast(e.message); }
}
function goProvince(il) { // il sınırı ve merkezi uygulamada hazır: konum için Google isteği harcanmaz
  closeSheet(); clean(); const p = PROV[il]; pushRecent({ label: `${il} ili`, il });
  runSearch({ label: `${il} ili`, rect: p.rect, ref: p.at, il }); go('liste');
}
const askPosition = (o) => new Promise((ok, no) => navigator.geolocation.getCurrentPosition(ok, no, o));
async function locate(then) {
  if (!navigator.geolocation) { toast('Tarayıcın konumu desteklemiyor.'); return null; }
  toast('Konumun alınıyor');
  try {
    let p;
    try { p = await askPosition({ enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }); } catch (e) {
      if (e.code === 1) throw e; // izin yok: yeniden denemek işe yaramaz
      p = await askPosition({ enableHighAccuracy: true, timeout: 20000, maximumAge: 600000 });
    }
    $('#toast').classList.remove('on');
    S.user = { lat: p.coords.latitude, lng: p.coords.longitude }; M?.me(S.user); paint(); return S.user;
  } catch (e) { $('#toast').classList.remove('on'); locationSheet(e.code === 1, then); return null; }
}
function locationSheet(denied, act) {
  openSheet(denied ? 'Konum izni kapalı' : 'Konumun bulunamadı', `${denied ? `<p>Safari bu siteye konumunu vermiyor. iPhone'da açmak için:</p><ol class="steps">
    <li><b>Ayarlar</b> uygulamasında <b>Gizlilik ve Güvenlik</b>, sonra <b>Konum Servisleri</b>'ni aç. En üstteki anahtar açık olmalı.</li>
    <li>Aynı listede <b>Safari Web Siteleri</b>'ne dokun, <b>Uygulamayı Kullanırken</b>'i seç.</li>
    <li>Buraya dönüp yeniden dene. Safari sorarsa <b>İzin Ver</b>'e dokun.</li></ol>` : '<p>İzin açık ama telefonun konumunu bulamadı. Kapalı alanda veya zayıf sinyalde olabilir. Biraz bekleyip yeniden dene.</p>'}<p class="fine">Konum vermeden de bölge arayabilir ya da haritayı kullanabilirsin.</p>`,
  `<button class="btn ghost" data-act="search">Bölge ara</button><button class="btn grow" data-act="${act}">Yeniden dene</button>`);
}
async function nearby() { closeSheet(); const no = ++navNo, p = await locate('near'); if (p && no === navNo) { clean(); runSearch({ label: 'Yakınımdaki oteller', rect: C.rectAround(p, 6), ref: p, mine: true }); go('liste'); } }

/* ---------- Keşfet ---------- */
const POPULAR = ['Antalya', 'Side', 'Alanya', 'Bodrum', 'Çeşme', 'Fethiye'];
function renderHome() {
  $('#v-home').innerHTML = `<div class="home">
    <header class="hero"><svg class="rings" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="60"/><circle cx="200" cy="200" r="110"/><circle cx="200" cy="200" r="160"/><circle cx="200" cy="200" r="199"/></svg>
      <div class="brand"><span>OtelRadar</span>${standalone() ? '' : `<button class="kur" data-act="install">${ic('install')}Yükle</button>`}<button class="round plain" data-act="about" aria-label="Uygulama hakkında ve kota">${ic('info')}</button></div>
      <h1>Nereye gitmek istiyorsun?</h1>
      <button class="searchbar" data-act="search">${ic('search')}<span>Yer veya otel adı yaz</span></button>
      <button class="btn wide near" data-act="near">${ic('locate')}Yakınımdaki oteller</button>
    </header>
    ${S.cfg && !S.cfg.placesReady ? `<button class="notice" data-act="setup">${ic('info')}<span><b>Google bağlantısı bekleniyor</b>Gerçek otelleri göstermek için API anahtarını ekle.</span>${ic('right')}</button>` : ''}
    ${S.recents.length ? `<section><div class="row-h"><h2>Son aramaların</h2><button class="link" data-act="clear-recents">Temizle</button></div><div class="recs">${S.recents.slice(0, 2).map((r, i) => `<button data-act="recent" data-i="${i}">${ic('clock')}<span>${esc(r.label)}</span>${ic('right')}</button>`).join('')}</div></section>` : ''}
    <section><h2>Popüler yerler</h2><div class="pops">${POPULAR.map((n) => `<button data-act="region" data-i="${AREAS.findIndex((x) => x.name === n)}">${n}</button>`).join('')}</div>
      <button class="link all81" data-act="search">Bütün iller ve bölgeler</button></section>
    <p class="fine">Otel bilgileri ${GM} kaynaklıdır. <a href="kosullar.html">Koşullar</a> · <a href="gizlilik.html">Gizlilik</a></p></div>`;
}

/* ---------- liste ---------- */
const SORTS = { // düğme adı, açıklama
  rec: [() => 'Önerilen', () => 'Puan ve değerlendirme sayısına göre.'],
  near: [() => (byUser() ? 'Bana en yakın' : 'Merkeze en yakın'), () => (byUser() ? 'Senin konumuna göre.' : 'Aradığın yerin merkezine göre.')],
  good: [() => 'Yakın ve yüksek puanlı', () => `4,5 ve üstü puanlı, en az 100 değerlendirmeli oteller önce, ${byUser() ? 'sana' : 'merkeze'} yakından uzağa.`],
  count: [() => 'En çok değerlendirilen', () => 'En çok kişinin puan verdiği oteller önce.'],
  rating: [() => 'En yüksek puanlı', () => 'Az değerlendirilen oteller de üste çıkabilir.'],
};

const toolbar = () => {
  const n = C.activeCount(S.filters);
  return `<div class="tools"><button class="tool main ${n ? 'on' : ''}" data-act="filters">${ic('filter')}Filtrele${n ? ` (${n})` : ''}</button></div>`;
};
function sortSheet() {
  openSheet('Sırala', `<div class="sorts" role="group" aria-label="Sırala">${Object.entries(SORTS).map(([k, [t, d]]) => `<button class="${S.sort === k ? 'on' : ''}" data-act="set-sort" data-id="${k}" aria-pressed="${S.sort === k}"><span><b>${t()}</b><small>${d()}</small></span>${S.sort === k ? ic('check') : ''}</button>`).join('')}</div>`);
  sheet.classList.add('low');
}
const WHY = { trust: 'Puanı en güçlü', near: () => (byUser() ? 'Sana en yakın' : 'Merkeze en yakın'), count: 'En çok değerlendirilen', rating: 'En yüksek puanlı (50+\u00a0yorum)' };
const WHY_IC = { trust: 'mark', near: 'pin', count: 'chat', rating: 'trophy' };
// Yana kayan öne çıkanlar. İlk neden üstte yazar, ötekiler ilgili sayının altında.
function picksBox(list) {
  const p = list.length < 6 || S.search.loading ? [] : C.picks(list, refPoint());
  if (!p.length) return '<div class="one none"></div>';
  const why1 = (w) => `<p class="neden">${ic(WHY_IC[w])}${typeof WHY[w] === 'function' ? WHY[w]() : WHY[w]}</p>`, has = (why, w) => why[0] !== w && why.includes(w);
  return `<section class="one picks"><svg class="rings" viewBox="0 0 400 400" aria-hidden="true"><circle cx="200" cy="200" r="60"/><circle cx="200" cy="200" r="110"/><circle cx="200" cy="200" r="160"/><circle cx="200" cy="200" r="199"/></svg><div class="one-h"><h2>Öne çıkan oteller</h2><span class="lg">${LOGO}</span></div><div class="vit">${p.map(({ why, h }) => { const d = C.fmtKm(distKm(h)), c = has(why, 'count'), n = has(why, 'near'); return `<article class="pick ${h.photos?.length ? 'pic' : ''}" data-hotel="${esc(h.id)}"><div class="bas">${lead(h)}<div class="card-b">${why1(why[0])}${has(why, 'rating') ? why1('rating') : ''}<h3><a href="#/otel/${esc(h.id)}">${esc(h.name)}</a></h3>
    ${h.photos?.length ? rate(h) : ''}<div class="r1">${trustTag(h)}${parkTag(h)}</div></div></div><div class="olcu">${h.count ? `<div class="${c ? 'vur' : ''}"><b>${C.fmtCount(h.count)} <i>değerlendirme</i></b><span>${c ? WHY.count : "Google'da"}</span></div>` : ''}${d ? `<div class="km ${n ? 'vur' : ''}"><b>${d}</b><span>${n ? 'En yakın' : byUser() ? 'Sana' : 'Merkeze'}</span></div>` : ''}</div>${heartBtn(h)}</article>`; }).join('')}</div></section>`;
}
const sortRow = () => `<p class="s-why"><span><b>${SORTS[S.sort][0]()}.</b>${S.sort === 'rec' ? '' : ` ${SORTS[S.sort][1]()}`}</span>${S.sort === 'rec' ? ' <button class="link" data-act="why">Nasıl sıralanıyor?</button>' : ''}</p>`;
function limits(s) {
  if (s.loading) return '';
  const err = s.error ? `<p class="warn">${esc(s.error.message)}</p>` : '';
  if (!s.saturated.length) return s.error ? `<div class="limit"><p>${esc(s.error.message)} Liste eksik olabilir.</p><button class="btn small" data-act="retry">Yeniden dene</button></div>` : '';
  return `<div class="limit"><p><b>Google sonuç sınırına ulaşıldı.</b> Google bir alan için en çok 60 sonuç verir, bu bölgede listelenmeyen oteller olabilir.</p>${err}
    ${s.il && !s.ilce ? `<button class="btn small" data-act="pick">İlçe seç</button>` : ''}<button class="btn small ${s.il && !s.ilce ? 'ghost' : ''}" data-act="deepen">Alanı 4 parçaya bölüp tara</button><p class="fine">Bölerek tarama en çok 12 Google isteği kullanır. Haritada yakınlaşıp "Bu alanda ara" da diyebilirsin.</p></div>`;
}
function renderList() {
  const s = S.search, el = $('#v-list');
  if (!s) { el.innerHTML = `<div class="page"><div class="empty-s"><h2>${S.recents[0] ? 'Liste kapandı' : 'Henüz arama yapmadın'}</h2>${S.recents[0] ? `<p>Sayfa yenilenince liste bellekten silinir.</p><button class="btn" data-act="recent" data-i="0">Son aramana dön: ${esc(S.recents[0].label)}</button>` : ''}<button class="btn ${S.recents[0] ? 'ghost' : ''}" data-act="search">Bölge ara</button></div></div>`; return; }
  const list = visible();
  const y = el.scrollTop, vx = S.search.key === el.dataset.key ? $('.vit', el)?.scrollLeft ?? 0 : 0; el.dataset.key = S.search.key;
  const common = commonPlace(list), sub = s.ilce ? s.il : s.il ? 'İl geneli' : AREAS.find((x) => x.name === s.label)?.sub;
  const count = s.loading ? `${s.hotels.length} otel bulundu, sürüyor` : `${list.length}${list.length !== s.hotels.length ? ` / ${s.hotels.length}` : ''} otel`;
  const head = `<div class="top"><div class="top-r"><a class="round plain" href="#/" aria-label="Ana sayfaya dön">${ic('back')}</a><button class="title" data-act="search"><b>${esc(s.label)}</b><span>${sub && sub !== s.label ? `${esc(sub)} · ` : ''}${count}</span></button><button class="round plain" data-act="search" aria-label="Başka yer ara">${ic('search')}</button><a class="round plain" href="#/harita" aria-label="Haritada göster">${ic('map')}</a></div>${toolbar()}</div>`;
  let body;
  if (s.error && !s.hotels.length) body = problem(s.error, 'retry');
  else if (!s.hotels.length && s.loading) body = '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  else if (!list.length && !s.loading) body = `<div class="empty-s"><h2>${s.hotels.length ? 'Bu filtrelere uyan otel yok' : s.il && !s.ilce ? 'Bu ilde otel bulunamadı' : 'Bu alanda otel bulunamadı'}</h2><p>${s.hotels.length ? `Bulunan ${s.hotels.length} otelin hiçbiri seçtiğin koşulları karşılamıyor.` : s.il && s.all.length ? `Google yalnızca komşu ${s.ilce ? 'ilçelerden' : 'illerden'} sonuç verdi, onlar gösterilmedi.` : C.activeCount(S.filters) ? 'Daha geniş bir alan seç veya filtreleri gevşet.' : 'Daha geniş bir alan seç.'}</p><button class="btn" data-act="${C.activeCount(S.filters) ? 'reset' : 'search'}">${C.activeCount(S.filters) ? 'Filtreleri temizle' : 'Başka bölge ara'}</button></div>${limits(s)}`;
  else body = `${picksBox(list)}<div class="yuzey"><div class="src">${LOGO}${s.saturated.length && !s.loading ? `<span>İlk ${s.all.length} otel <button class="link" data-act="deepen">Kalanını getir</button></span>` : ''}</div>${S.filters.phrase ? `<p class="fine note">"${esc(S.filters.phrase)}" ifadesi Google arama eşleşmesidir. Rezervasyondan önce otelden doğrula.</p>` : ''}${hiddenCount() ? `<div class="hidbar"><p>Seçtiğin filtre: ${esc(filterWords())}. <b>${hiddenCount()} otel gizli.</b></p><button class="link" data-act="reset">Hepsini göster</button></div>` : ''}<div class="allh"><h2>Tüm oteller <span>(${list.length})</span></h2><button class="btn small" data-act="sort">${ic('sort')}Sırala</button></div>${sortRow()}<div class="cards">${list.map((h) => card(h, common)).join('')}</div>${s.loading ? '<div class="skel"></div>' : limits(s)}${s.abroad.size && !s.loading ? `<p class="fine">Türkiye dışında kalan ${s.abroad.size} sonuç gösterilmedi.</p>` : ''}</div>`;
  // Yüklenmiş fotoğraflar yeniden çizimde korunur.
  const phKey = (p) => (p.closest('.picks') ? 'p ' : 'c ') + p.dataset.photo; // aynı otel iki bölümde de olabilir
  const kept = new Map($$('.ph[data-state="ok"]', el).map((p) => [phKey(p), p]));
  const fresh = !s.loading && list.length && !s.shown; if (fresh) s.shown = true; // halkalar yalnızca ilk gösterimde dolar
  el.innerHTML = `<div class="page${fresh ? ' fresh' : ''}">${head}${body}</div>`;
  $$('.ph[data-photo]', el).forEach((p) => { const k = kept.get(phKey(p)); if (k) p.replaceWith(k); });
  el.scrollTop = y; if (vx && $('.vit', el)) $('.vit', el).scrollLeft = vx; watchPhotos(el);
}
let painting = false;
function paint() { if (painting) return; painting = true; requestAnimationFrame(() => { painting = false; renderList(); renderMap(); renderTray(); }); }

/* ---------- harita ---------- */
let M = null, mapBusy = false, selId = null, lastRect = null, tapped = null, fitNext = null, cardsKey = '';
const fitMap = (r) => { tapped = null; M?.drop(null); if (M && route() === 'harita') M.fit(r); else fitNext = r; };
async function openMap() {
  renderMap();
  if (M) { if (fitNext) { M.fit(fitNext); fitNext = null; } return; }
  if (mapBusy) return;
  const msg = $('#map-msg');
  if (!S.cfg?.mapsKey) { msg.hidden = false; msg.innerHTML = '<div class="empty-s"><h2>Harita anahtarı bekleniyor</h2><p>Google haritasını açmak için tarayıcı anahtarını ekle. Puanlar Google kurallarına göre başka bir haritada gösterilemez.</p><button class="btn" data-act="setup">Kurulum adımları</button></div>'; return; }
  mapBusy = true; msg.hidden = true;
  try {
    M = await createMap($('#gmap'), S.cfg.mapsKey, {
      onIdle: (r) => { lastRect = r; renderMapTop(); },
      onTap: (p) => { if (!$('#map-cards').hidden) { selId = null; group = null; cardsOff = true; M.select(null); renderMapCards(); return; } tapped = p; M.drop(p); renderMapTop(); },
      onPoi: async (id) => { try { const h = await details(id, false); if (h.types.includes('lodging')) selectHotel(id); else toast(`${h.name} bir konaklama tesisi olarak kayıtlı değil.`); } catch (e) { toast(e.message); } },
      onSelect: selectHotel,
    });
    if (S.user) M.me(S.user);
    const r = fitNext ?? S.search?.rect; if (r) M.fit(r); fitNext = null;
    renderMap();
  } catch (e) { msg.hidden = false; msg.innerHTML = `<div class="empty-s"><h2>Harita açılamadı</h2><p>${esc(e.message)}</p><button class="btn" data-act="map-retry">Yeniden dene</button></div>`; }
  mapBusy = false;
}
document.addEventListener('harita-yetki', () => { const m = $('#map-msg'); m.hidden = false; m.innerHTML = '<div class="empty-s"><h2>Google harita anahtarını reddetti</h2><p>"Maps JavaScript API" iznini, web sitesi kısıtını ve faturalandırmayı kontrol et.</p><button class="btn" data-act="setup">Kurulum adımları</button></div>'; });
// Filtrelerin kaç oteli gizlediği her zaman görünür, tek dokunuşla geri gelir.
const hiddenCount = () => (S.search && !S.search.loading ? S.search.hotels.length - visible().length : 0);
function filterWords() {
  const f = S.filters, w = [];
  if (f.min) w.push(`${C.fmtRating(f.min)} ve üstü puan`);
  if (f.count) w.push(`en az ${C.fmtCount(f.count)} değerlendirme`);
  const o = C.activeCount(f) - w.length; if (o > 0) w.push(w.length ? `${o} filtre daha` : `${o} filtre`);
  return w.join(', ');
}
function renderMapTop() {
  const s = S.search, list = visible();
  // Taranmış ve eksiksiz bir alanın içinde yakınlaşınca yeniden arama önerilmez.
  const show = M && lastRect && !s?.loading && C.moved(s?.rect, lastRect) && !(s && !s.saturated.length && !s.error && C.within(s.rect, lastRect));
  const hid = hiddenCount(); let pill = '';
  if (s?.loading) pill = `<span class="pill">${s.hotels.length} otel bulundu, sürüyor</span>`;
  else if (tapped) pill = `<button class="pill act" data-act="tap-search">${ic('pin')}Bu noktanın 3 km çevresinde ara</button>`;
  else if (show) pill = `<button class="pill act" data-act="area">${ic('search')}Bu alanda ara</button>`;
  else if (s?.saturated.length) pill = `<button class="pill" data-act="limit">60 sonuç sınırı, eksik olabilir ${ic('info')}</button>`;
  $('#map-top').innerHTML = `<button class="searchbar" data-act="search">${ic('search')}<span class="${s ? 'has' : ''}">${s ? esc(s.label) : 'Bölge ara'}</span>${s ? `<small>${hid ? `${list.length} / ${s.hotels.length}` : list.length} otel</small>` : ''}</button>${toolbar()}<div class="pill-w">${pill}${hid && list.length ? `<button class="pill hid" data-act="reset">Filtren ${hid} oteli gizliyor <b>Hepsini göster</b></button>` : ''}</div>`;
}
function renderMap() {
  renderMapTop();
  $('#map-tools').innerHTML = `<button class="round" data-act="zin" aria-label="Yakınlaştır">${ic('plus')}</button><button class="round" data-act="zout" aria-label="Uzaklaştır">${ic('minus')}</button><button class="round" data-act="me" aria-label="Konumuma git">${ic('locate')}</button><a class="round" href="#/liste" aria-label="Listeyi göster">${ic('list')}</a>`;
  const list = visible(); M?.setHotels(list);
  renderMapCards();
}
function mini(h) { return `<article class="mini ${h.photos?.length ? 'pic' : ''}" data-hotel="${esc(h.id)}">${lead(h)}<div class="mini-b"><h3><a href="#/otel/${esc(h.id)}">${esc(h.name)}</a></h3><p class="where">${esc([place(h), distText(h)].filter(Boolean).join(' · '))}</p>${rateRow(h)}<div class="mini-f">${cmpBtn(h)}${parkTag(h)}${heartBtn(h)}</div></div></article>`; }
let cardsOff = false, group = null;
function renderMapCards() {
  const box = $('#map-cards'), all = visible();
  let list = group ? all.filter((h) => group.includes(h.id)) : all;
  if (selId && !list.some((h) => h.id === selId) && S.db.has(selId)) list = [S.db.get(selId), ...list];
  const on = !!M && list.length > 0 && !cardsOff;
  document.body.classList.toggle('has-cards', on); box.hidden = !on;
  const q = S.search, note = !M || on || !q || q.loading ? '' : all.length ? `<button class="pill" data-act="cards-on">${ic('list')}${all.length} oteli göster</button>`
    : q.error ? `<button class="pill" data-act="${q.error.code === 'SETUP' ? 'setup' : 'retry'}">Sonuç alınamadı, yeniden dene</button>`
      : q.hotels.length ? '<button class="pill" data-act="reset">Filtrelere uyan otel yok, temizle</button>' : '<span class="pill">Bu alanda otel bulunamadı</span>';
  $('#map-show').innerHTML = note;
  if (!on) { cardsKey = ''; return; }
  const key = list.map((h) => h.id).join();
  if (key !== cardsKey) { cardsKey = key; box.innerHTML = list.map(mini).join(''); box.scrollLeft = 0; }
  const el = selId && $$('.mini', box).find((x) => x.dataset.hotel === selId);
  box.dataset.auto = '1';
  if (el) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.clientWidth) / 2;
  setTimeout(() => { delete box.dataset.auto; watchPhotos(box); }, 250);
}
function selectHotel(id, ids = null) {
  selId = id; group = ids; tapped = null; cardsOff = false; M?.drop(null);
  M?.select(id ? S.db.get(id) : null); renderMapTop(); renderMapCards();
}
let scT;
$('#map-cards').addEventListener('scroll', (e) => {
  const box = e.currentTarget; if (box.dataset.auto) return;
  clearTimeout(scT); scT = setTimeout(() => {
    const mid = box.scrollLeft + box.clientWidth / 2;
    const el = $$('.mini', box).reduce((a, b) => (Math.abs(b.offsetLeft + b.clientWidth / 2 - mid) < Math.abs(a.offsetLeft + a.clientWidth / 2 - mid) ? b : a));
    if (el && el.dataset.hotel !== selId) { selId = el.dataset.hotel; M?.select(S.db.get(selId)); }
  }, 140);
}, { passive: true });

/* ---------- otel detayı ---------- */
const yes = (v) => (v == null ? 'Bilinmiyor' : v ? 'Evet' : 'Hayır');
let detId = null, seqFrom = null, lastStep = null, detT; // seqFrom: otelin açıldığı liste, lastStep: oradan ilerleyerek gelinen son otel
const seqIds = () => (seqFrom === 'favs' ? $$('#v-favs [data-hotel]').map((x) => x.dataset.hotel) : seqFrom ? visible().map((h) => h.id) : []);
const around = (h) => { const q = seqIds(), i = q.findIndex((x) => x === h.id || x === hashId()); return i < 0 ? {} : { prev: q[i - 1], next: q[i + 1], i, n: q.length }; };
// Sıradaki otel geçmişe yeni adım eklemez: geri her zaman listeye döner.
function stepTo(id) {
  if (!id) return;
  lastStep = id; history.replaceState(null, '', `#/otel/${encodeURIComponent(id)}`); show();
}
function detBar(h, partial) {
  const s = around(h), tel = h.phone && esc((h.phoneIntl ?? h.phone).replace(/[^+\d]/g, ''));
  const mv = s.next ? `<button class="btn nx" data-act="step" data-id="${esc(s.next)}">Sonraki otel${ic('right')}</button>` : s.n ? '<button class="btn nx ghost" data-act="back">Listeye dön</button>' : '';
  return `${s.n > 1 ? `<div class="seq">${s.prev ? `<button data-act="step" data-id="${esc(s.prev)}" aria-label="Önceki otel">${ic('back')}Önceki</button>` : ''}<span>${s.i + 1} / ${s.n}</span></div>` : ''}<div class="det-bar">${tel ? `<a href="tel:${tel}">${ic('phone')}Ara</a>` : partial ? `<span class="off">${ic('phone')}Ara</span>` : ''}<button class="heart ${isFav(h.id) ? 'on' : ''}" data-act="fav" data-id="${esc(h.id)}" aria-pressed="${isFav(h.id)}" aria-label="Favorilere kaydet: ${esc(h.name)}">${ic('heart')}<span class="no">Kaydet</span><span class="ye">Kayıtlı</span></button>${mv}</div>`;
}
async function renderDetail(id) {
  clearTimeout(detT); const quick = lastStep === id;
  detId = id; const el = $('#v-detail'); el.scrollTop = 0;
  const h0 = S.full.get(id) ?? S.db.get(id);
  if (h0) paintDetail(h0, !S.full.has(id)); else el.innerHTML = `<div class="page"><a class="round float" href="#/" data-act="back" aria-label="Geri">${ic('back')}</a><div class="skel tall"></div></div>`;
  if (S.full.has(id)) return;
  // Hızlı geçilen otel için günlük hak harcanmaz: ayrıntı, sayfada durulunca istenir.
  if (quick && h0) { await new Promise((ok) => { detT = setTimeout(ok, 500); }); if (detId !== id) return; }
  try { const h = await details(id, true); if (detId === id) { detId = h.id; paintDetail(h, false); } } catch (e) {
    if (detId !== id) return;
    if (h0) { $('.more', el).innerHTML = `<p class="warn">${esc(e.message)}</p><button class="btn small" data-act="det-retry">Yeniden dene</button>`; } else el.innerHTML = `<div class="page"><a class="round float" href="#/" data-act="back" aria-label="Geri">${ic('back')}</a>${problem(e, 'det-retry')}</div>`;
  }
}
function paintDetail(h, partial) {
  const el = $('#v-detail'), q = encodeURIComponent(h.name), pid = encodeURIComponent(h.id);
  const maps = web(h.mapsUri) ?? `https://www.google.com/maps/search/?api=1&query=${q}&query_place_id=${pid}`;
  const was = el.dataset.h === h.id ? $$('.fold[open]', el).map((x) => x.dataset.f) : []; el.dataset.h = h.id; // açık bölüm yeniden çizimde açık kalır
  const n = Math.min(h.photos.length, 10);
  const facts = [['Tür', h.kind], ['Google: çocuklara uygun', h.child], ['Evcil hayvan', h.dogs], ['Ücretsiz otopark', h.freeParking], ['Kahvaltı servisi', h.breakfast], ['Tekerlekli sandalye girişi', h.wheelchair]].filter(([, v]) => v != null).map(([a, v]) => [a, typeof v === 'string' ? v : yes(v)]);
  const keep = new Map($$('.ph[data-state="ok"]', el).map((p) => [p.dataset.photo, p]));
  el.innerHTML = `<div class="page det"><a class="round float" href="#/" data-act="back" aria-label="Geri">${ic('back')}</a><div class="float-r"><button class="round" data-act="share" aria-label="Paylaş">${ic('share')}</button></div>
    <div class="gal ${n ? '' : 'none'}" tabindex="0" aria-label="Fotoğraf galerisi">${n ? Array.from({ length: n }, (_, i) => photo(h, i, true)).join('') : ''}</div>${n > 1 ? `<div class="gal-n"><span id="gn">1</span> / ${n}</div>` : ''}
    <div class="det-b"><h1>${esc(h.name)}</h1><p class="where">${esc(h.address ?? place(h))}</p>
    ${glance(h)}<div class="gsrc">${trustTag(h)}${LOGO}</div>${hotelActs(h)}
    ${h.status === 'CLOSED_TEMPORARILY' ? '<p class="warn">Google\'da geçici olarak kapalı görünüyor.</p>' : ''}
    <div class="rows"><a href="${esc(maps)}" target="_blank" rel="noopener">${ic('search')}<span>Fiyata bak</span><small>Google Maps</small></a><a href="https://www.google.com/maps/dir/?api=1&destination=${q}&destination_place_id=${pid}" target="_blank" rel="noopener">${ic('route')}<span>Yol tarifi</span><small>Google Maps</small></a>${web(h.website) ? `<a class="site" href="${esc(h.website)}" target="_blank" rel="noopener">${ic('globe')}<span>Resmî site</span></a>` : ''}</div>
    ${partial ? '<div class="more"><div class="skel"></div></div>' : `<details class="fold" data-f="ask"${was.includes('ask') ? ' open' : ''}><summary>Otele sor<small>${questions().length + 2} soru</small></summary><section id="ask"></section></details>
    <details class="fold" data-f="facts"${was.includes('facts') ? ' open' : ''}${facts.length ? '' : ' hidden'}><summary>Diğer bilgiler<small>${facts.length} bilgi</small></summary><dl class="facts">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd class="${b === 'Bilinmiyor' ? 'un' : ''}">${esc(b)}</dd></div>`).join('')}</dl></details>
    ${h.reviews.length ? `<section><h2>Google yorumları</h2><p class="sub">Google'ın alaka düzeyine göre sıraladığı ${h.reviews.length} yorum, özgün dilinde. Google yorumları doğrulamaz, belirlediği sahte içeriği kaldırır. ${C.fmtCount(h.count)} değerlendirmenin tamamını temsil etmez, bu yüzden otopark dışında konu analizi üretilmez.</p>${h.reviews.map((r) => `<article class="rev"><header>${web(r.photo) ? `<img src="${esc(r.photo)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><b>${web(r.authorUri) ? `<a href="${esc(r.authorUri)}" target="_blank" rel="noopener">${esc(r.author)}</a>` : esc(r.author)}</b><span>${r.rating ? `${r.rating}/5 · ` : ''}${esc(r.when)}</span></div></header><p>${esc(r.text)}</p>${web(r.uri) ? `<a class="link" href="${esc(r.uri)}" target="_blank" rel="noopener">Google'da oku</a>` : ''}</article>`).join('')}<a class="btn ghost wide" href="${esc(maps)}" target="_blank" rel="noopener">Tüm yorumlar Google Maps'te</a></section>` : ''}`}${attr(h)}</div>${detBar(h, partial)}</div>`;
  $$('.ph[data-photo]', el).forEach((p) => { const k = keep.get(p.dataset.photo); if (k) p.replaceWith(k); });
  if (!partial) { drawAsk(h.id); }
  const g = $('.gal', el); g.addEventListener('scroll', () => { const x = $('#gn'); if (x) x.textContent = Math.round(g.scrollLeft / g.clientWidth) + 1; }, { passive: true });
  watchPhotos(el);
}

/* ---------- otele sor: kullanıcının kendi notları ---------- */
const QS = ['Bebek yatağı ücretsiz mi?', 'Mama sandalyesi var mı?', 'Çocuk havuzu ısıtmalı mı?', 'Odada su ısıtıcı var mı?', 'Plaj bebek arabasına uygun mu?', 'Sessiz oda ayarlanabilir mi?', 'Otopark ücretsiz mi?'];
const questions = () => [...QS, ...store.get('questions', [])];
const answers = (id) => { const x = store.get('ask', {})[id]; return { a: x?.a ?? {}, note: x?.note ?? '' }; };
const setAnswers = (id, v) => { const all = store.get('ask', {}); if (Object.keys(v.a).length || v.note) all[id] = v; else delete all[id]; store.set('ask', all); };
// Bebek ve otopark cevabı otelin üstünde kutu, listede işaret olur.
const MARKS = [['kid', 'Bebek kabul ediyor mu?'], ['park', 'Park etmek kolay mı?']];
const markAsk = (id) => MARKS.map(([k, t]) => { const v = store.get(k, {})[id]; return `<li><span>${t}</span>${[['Evet', 'good', 'y'], ['Hayır', 'bad', 'n']].map(([a, x, c]) => `<button class="yn ${v === x ? c : ''}" data-act="mark" data-k="${k}" data-id="${esc(id)}" data-v="${x}" aria-pressed="${v === x}" aria-label="${t} ${a}">${a}</button>`).join('')}</li>`; }).join('');
function drawAsk(id) {
  const box = $('#ask'); if (!box) return; const v = answers(id), h = S.full.get(id), own = store.get('questions', []);
  box.innerHTML = `<p class="sub">Oteli ararken cevapları işaretle. Karşılaştırma tablosuna da eklenir.</p>
    <ul class="ask">${markAsk(id)}${questions().map((q) => `<li><span>${esc(q)}${own.includes(q) ? `<button class="link" data-act="q-del" data-q="${esc(q)}">Sil</button>` : ''}</span>${[['Evet', 1], ['Hayır', 0]].map(([t, x]) => `<button class="yn ${v.a[q] === x ? (x ? 'y' : 'n') : ''}" data-act="ans" data-q="${esc(q)}" data-x="${x}" aria-pressed="${v.a[q] === x}" aria-label="${esc(q)} ${t}">${t}</button>`).join('')}</li>`).join('')}</ul>
    <form class="inline" data-form="q"><input name="q" maxlength="80" required placeholder="Kendi sorunu ekle" aria-label="Kendi sorunu ekle"><button class="btn small">Ekle</button></form>
    <textarea id="ask-note" rows="2" maxlength="500" placeholder="Not: konuştuğun kişi, verilen fiyat" aria-label="Otel notu">${esc(v.note)}</textarea>
    ${h?.phone ? `<a class="btn wide" href="tel:${esc((h.phoneIntl ?? h.phone).replace(/[^+\d]/g, ''))}">${ic('phone')}Oteli ara</a>` : ''}<p class="fine">Cevapların ve notun yalnızca bu cihazda saklanır.</p>`;
  $('#ask-note').addEventListener('input', (e) => setAnswers(id, { ...answers(id), note: e.target.value.trim() }));
}
$('#v-detail').addEventListener('scroll', (e) => e.currentTarget.classList.toggle('sc', e.currentTarget.scrollTop > 200), { passive: true });

/* ---------- favoriler ---------- */
// Hak, anahtar ya da bağlantı hatasında kalan otelleri istemeyi bırakır.
const FATAL = ['QUOTA', 'BUDGET', 'KEY', 'SETUP', 'OFFLINE', 'CODE'];
async function fill(ids, full) {
  const out = []; let stop = null, i = 0;
  const one = async () => { while (i < ids.length) { const k = i++, id = ids[k]; try { if (stop && !(full ? S.full : S.db).has(id)) throw stop; out[k] = await details(id, full); } catch (e) { if (FATAL.includes(e.code)) stop = e; out[k] = { id, error: e }; } } };
  await Promise.all([one(), one(), one(), one()]);
  return out;
}
let favNo = 0;
async function renderFavs() {
  const el = $('#v-favs'), no = ++favNo;
  const cur = S.lists.find((l) => l.id === S.listId); if (!cur) S.listId = 'all';
  const ids = cur ? cur.ids : favIds();
  const head = `<h1 class="pt">Favoriler</h1><div class="wrap lists"><button class="chip ${cur ? '' : 'on'}" data-act="list" data-id="all">Tümü ${favIds().length}</button>${S.lists.map((l) => `<button class="chip ${l === cur ? 'on' : ''}" data-act="list" data-id="${esc(l.id)}">${esc(l.name)} ${l.ids.length}</button>`).join('')}<button class="chip" data-act="new-list">${ic('plus')}Yeni liste</button></div>${cur ? `<div class="row-h"><span class="sub">${esc(cur.name)}</span><span><button class="link" data-act="ren-list">Adını değiştir</button><button class="link del" data-act="del-list">Listeyi sil</button></span></div>` : ''}`;
  if (!ids.length) { el.innerHTML = `<div class="page pad">${head}<div class="empty-s"><h2>Bu liste boş</h2><p>Bir otelin kalp simgesine dokunup bu listeye ekleyebilirsin.</p><button class="btn" data-act="search">Otel ara</button></div></div>`; return; }
  if (!ids.every((id) => S.db.has(id))) el.innerHTML = `<div class="page pad">${head}<div class="skel"></div></div>`;
  const got = await fill(ids, false); if (no !== favNo) return;
  const lost = got.filter((h) => h.error && h.error.code !== 'NOT_FOUND'), hs = got.filter((h) => !lost.includes(h));
  const miss = lost.length ? `<div class="limit"><p><b>${lost.length} otelin bilgisi şu an alınamadı.</b> ${esc(lost[0].error.message)} Otellerin listende duruyor.</p><button class="btn small" data-act="${lost[0].error.code === 'KEY' ? 'setup' : 'fav-retry'}">${lost[0].error.code === 'KEY' ? 'Google anahtarını değiştir' : 'Yeniden dene'}</button></div>` : '';
  el.innerHTML = `<div class="page pad">${head}<div class="src">${LOGO}<span>Güncel bilgiler</span></div>${miss}<div class="cards">${hs.map((h) => (h.error ? `<article class="card bad"><div class="card-b"><h3>Bu otel Google'da artık yok</h3><p class="sub">${esc(h.error.message)}</p><button class="btn small ghost" data-act="fav" data-id="${esc(h.id)}">Listeleri düzenle</button></div></article>` : card(h))).join('')}</div></div>`;
  watchPhotos(el);
}
function favSheet(id) {
  const draw = () => openSheet('Listeye kaydet', `<div class="lines">${S.lists.map((l) => `<button data-act="in-list" data-id="${esc(id)}" data-list="${esc(l.id)}" aria-pressed="${l.ids.includes(id)}"><span>${esc(l.name)}</span><i class="box ${l.ids.includes(id) ? 'on' : ''}">${l.ids.includes(id) ? ic('check') : ''}</i></button>`).join('')}</div><form class="inline" data-form="new-list" data-id="${esc(id)}"><input name="n" placeholder="Yeni liste adı" maxlength="40" required aria-label="Yeni liste adı"><button class="btn small">Ekle</button></form>`, `<button class="btn wide" data-act="close">Tamam</button>`);
  draw();
}
function syncButtons() {
  $$('[data-act="fav"].heart').forEach((b) => { const on = isFav(b.dataset.id); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  $$('.cmp[data-act="cmp"]').forEach((b) => { const t = document.createElement('template'); t.innerHTML = cmpBtn({ id: b.dataset.id }); const n = t.content.firstChild, f = document.activeElement === b; b.replaceWith(n); if (f) n.focus({ preventScroll: true }); });
  renderTabs();
}

/* ---------- karşılaştırma ---------- */
let cmpNo = 0;
async function renderCompare() {
  const el = $('#v-compare'), no = ++cmpNo, ids = S.compare;
  const head = '<h1 class="pt">Karşılaştır</h1>';
  if (ids.length < 2) { el.innerHTML = `<div class="page pad">${head}<div class="empty-s"><h2>${ids.length ? 'Bir otel daha seç' : 'Karşılaştırılacak otel seç'}</h2><p>2 ile 5 otel yan yana gösterilir. Otel kartlarındaki "Karşılaştır" düğmesini kullan.</p>${ids.length ? `<p class="sub">Seçili: ${esc(S.db.get(ids[0])?.name ?? '1 otel')}</p>` : ''}<a class="btn" href="${S.search ? '#/liste' : '#/'}">Otellere dön</a></div></div>`; return; }
  if (!ids.every((id) => S.full.has(id))) el.innerHTML = `<div class="page pad">${head}<div class="skel tall"></div></div>`;
  const all = await fill(ids, true); if (no !== cmpNo) return;
  const hs = all.filter((h) => !h.error), bad = all.filter((h) => h.error);
  const km = hs.map(distKm), ref = km.every((x) => x != null) ? refPoint() : null, bool = (k) => ({ v: hs.map((h) => (h[k] == null ? null : +h[k])), t: hs.map((h) => yes(h[k])) });
  const rows = [
    ['Google puanı', { v: hs.map((h) => h.rating), t: hs.map((h) => (h.rating ? C.fmtRating(h.rating) : 'Bilinmiyor')) }],
    ['Yorum sayısı', { v: hs.map((h) => h.count), t: hs.map((h) => (h.count == null ? 'Bilinmiyor' : C.fmtCount(h.count))) }],
    ['Yorum miktarı', { v: hs.map((h) => ({ 'Az yorum': 1, 'Yeterli yorum': 2, 'Çok yorum': 3 })[C.trust(h)] ?? null), t: hs.map((h) => C.trust(h) ?? 'Bilinmiyor') }],
    [byUser() ? 'Sana uzaklık' : 'Merkeze uzaklık', { v: km, t: km.map((x) => C.fmtKm(x) ?? 'Bilinmiyor'), dir: 'min' }],
    ['Bölge', { t: hs.map((h) => place(h) || 'Bilinmiyor') }], ['Tür', { t: hs.map((h) => h.kind ?? 'Bilinmiyor') }],
    ['Çocuklara uygun', bool('child')], ['Ücretsiz otopark', bool('freeParking')], ['Evcil hayvan', bool('dogs')], ['Kahvaltı servisi', bool('breakfast')], ['Tekerlekli sandalye girişi', bool('wheelchair')],
    ['Resmî yıldız', { t: hs.map(() => 'Bilinmiyor') }], ['Konsept', { t: hs.map(() => 'Bilinmiyor') }], ['Fiyat', { t: hs.map(() => 'Bilinmiyor') }],
  ];
  for (const [k, t] of MARKS) { const m = store.get(k, {}); if (hs.some((h) => m[h.id])) rows.push([t, { t: hs.map((h) => ({ good: 'Evet', bad: 'Hayır' })[m[h.id]] ?? 'Sorulmadı'), own: true }]); }
  for (const q of questions()) if (hs.some((h) => answers(h.id).a[q] != null)) { const a = hs.map((h) => answers(h.id).a[q] ?? null); rows.push([q, { t: a.map((x) => (x == null ? 'Sorulmadı' : x ? 'Evet' : 'Hayır')), own: true }]); }
  const empty = rows.filter(([, x]) => x.t.every((t) => t === 'Bilinmiyor')), shown = S.showUnk ? rows : rows.filter((x) => !empty.includes(x));
  const lab = (id) => C.CRITERIA.find((c) => c.id === id).label.toLocaleLowerCase('tr-TR').replace('google', 'Google');
  const d = C.decide(hs, S.weights, ref);
  const verdict = !d ? 'Bir öncelik seç, hangi otelin neden daha uygun olduğunu açıklayalım.' : d.close ? `<b>${esc(d.winner.name)}</b> ile <b>${esc(d.second.name)}</b> arasında önceliklerine göre belirgin bir fark yok.` : `<b>${esc(d.winner.name)}</b> önceliklerine daha uygun. ${d.lead.length ? `En yakın rakibi ${esc(d.second.name)} karşısında öne geçtiği konular: ${d.lead.map(lab).join(', ')}.` : ''} ${d.behind.length ? `Geride kaldığı konular: ${d.behind.map(lab).join(', ')}.` : ''}`;
  el.innerHTML = `<div class="page pad">${head}
    <section class="prio"><h2>Senin için ne önemli?</h2><p class="sub">Dokundukça: önemsiz, önemli, çok önemli.</p><div class="wrap">${C.CRITERIA.map((c) => { const w = S.weights[c.id] ?? 0; return `<button class="chip w${w}" data-act="weight" data-id="${c.id}" aria-label="${c.label}: ${['önemsiz', 'önemli', 'çok önemli'][w]}">${c.label}<i>${'•'.repeat(w)}</i></button>`; }).join('')}</div>
    <div class="verdict"><p>${verdict}</p>${d?.unknown.length ? `<p class="fine">Bu otelde bilinmeyen: ${d.unknown.map(lab).join(', ')}. Bilinmeyen bilgi ne artı ne eksi sayılır.</p>` : ''}</div></section>
    ${bad.length ? `<p class="warn">${bad.length} otelin bilgisi alınamadı: ${esc(bad[0].error.message)} <button class="link" data-act="cmp-retry">Yeniden dene</button></p>` : ''}
    ${hs.length ? `<div class="tw ${hs.length < 4 ? 'short' : 'wide'}"><table class="${hs.length < 4 ? 'fit' : ''}"><thead><tr><th></th>${hs.map((h) => `<th scope="col"><a href="#/otel/${esc(h.id)}"><span>${esc(h.name)}</span></a><button class="link" data-act="cmp" data-id="${esc(h.id)}">Çıkar</button></th>`).join('')}</tr></thead><tbody>${shown.map(([n, r]) => { const b = r.v ? C.best(r.v, r.dir) : []; return `<tr class="${r.own ? 'own-r' : ''}"><th scope="row">${esc(n)}</th>${r.t.map((t, i) => `<td class="${b[i] ? 'best' : ''} ${t === 'Bilinmiyor' || t === 'Sorulmadı' ? 'un' : ''}">${esc(t)}${b[i] ? '<span class="vh"> avantajlı</span>' : ''}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>${empty.length ? `<button class="unk" data-act="cmp-unk" aria-expanded="${!!S.showUnk}"><span>${S.showUnk ? 'Bilinmeyen bilgiler gösteriliyor' : `Bu otellerin hiçbirinde bilinmeyen ${empty.length} satır gizlendi`}</span><b>${S.showUnk ? 'Gizle' : 'Göster'}</b></button>` : ''}` : ''}
    ${LOGO}<p class="fine">Uygunluk yorumu ve yorum miktarı etiketi OtelRadar'a, "Otele sor" cevapları sana aittir. Google değerlendirmesi değildir.</p></div>`;
}
function toggleCompare(id) {
  if (S.compare.includes(id)) S.compare = S.compare.filter((x) => x !== id);
  else if (S.compare.length >= 5) return toast('En fazla 5 otel karşılaştırılabilir.');
  else { S.compare = [...S.compare, id]; if (route() === 'harita') toast(S.compare.length === 1 ? 'Eklendi. Bir otel daha seç.' : `${S.compare.length} otel karşılaştırmada.`); }
  store.set('compare', S.compare); syncButtons();
  if (route() === 'karsilastir') renderCompare();
}

/* ---------- alttan açılan ekranlar ---------- */
const sheet = $('#sheet');
function openSheet(title, body, foot = '', full = false) {
  $('#sheet-in').innerHTML = `<div class="grab"></div><header><h2>${title}</h2><button class="round plain" data-act="close" aria-label="Kapat">${ic('close')}</button></header><div class="sheet-b">${body}</div>${foot ? `<footer>${foot}</footer>` : ''}`;
  sheet.classList.toggle('full', full); sheet.classList.remove('low'); if (!sheet.open) sheet.showModal(); mark();
}
// Açık ekran tarayıcı geçmişinde bir adımdır: geri kaydırmak sayfadan çıkmaz, yalnızca ekranı kapatır.
let unwinding = false, goAfter = null;
const anyOpen = () => sheet.open || finder.open;
function mark() { if (!history.state?.sheet) history.pushState({ sheet: 1 }, ''); }
function unmark() { if (history.state?.sheet && !anyOpen() && !unwinding) { unwinding = true; history.back(); } }
window.addEventListener('popstate', () => { if (unwinding) { unwinding = false; const g = goAfter; goAfter = null; if (g != null) go(g); else if (anyOpen()) mark(); } else if (!history.state?.sheet) closeSheet(); });
function closeSheet() { if (sheet.open) sheet.close(); if (finder.open) finder.close(); }
sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
sheet.addEventListener('close', unmark);
let dragY = null;
sheet.addEventListener('touchstart', (e) => { dragY = e.target.closest('.grab, header') ? e.touches[0].clientY : null; }, { passive: true });
sheet.addEventListener('touchend', (e) => { if (dragY != null && e.changedTouches[0].clientY - dragY > 60) closeSheet(); dragY = null; });

// Arama, üstten sabit tam ekran açılır: yazı kutusu hep yukarıda durur, klavye ekranı itmez.
const finder = $('#finder'), vv = window.visualViewport;
finder.addEventListener('close', () => { clearTimeout(sugT); unmark(); });
function fitFinder() { if (finder.open && vv) { finder.style.height = `${vv.height}px`; finder.style.top = `${vv.offsetTop}px`; } }
vv?.addEventListener('resize', fitFinder); vv?.addEventListener('scroll', fitFinder);
let sugT, sugNo = 0, sugLast = [];
const sugMemo = new Map(); // yalnızca bu oturumun belleği
function searchSheet(fill = '') {
  closeSheet(); sugLast = [];
  finder.innerHTML = `<div class="find-h"><button class="round plain" data-act="close" aria-label="Aramayı kapat">${ic('back')}</button><input id="q" type="search" placeholder="İl, ilçe, tatil yeri veya otel" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="search" aria-label="Bölge veya otel ara"></div><div id="sug"></div>`;
  finder.style.height = finder.style.top = ''; finder.showModal(); mark();
  const q = $('#q'); q.value = fill; suggest(fill); if (fill) q.blur(); else q.focus({ preventScroll: true }); fitFinder(); // il hazır geldiyse klavye listeyi kapatmasın
  q.addEventListener('input', () => suggest(q.value));
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); const b = $('#sug [data-first]') ?? $('#sug [data-act="sug"], #sug [data-act="sug-hotel"]'); if (b) b.click(); else if (q.value.trim().length > 2) suggest(q.value, true, true); } });
  $('#sug').addEventListener('touchmove', () => { if (document.activeElement === q) q.blur(); }, { passive: true });
}
const PLACE_NAMES = [...PROVINCES, ...AREAS.map((x) => x.name), ...DISTRICTS.filter((d) => d.name !== 'Merkez').map((d) => d.name)];
// Yazılan söz hiçbir yer adına uymuyorsa ek veya yazım hatası düzeltilir: "vana" Van, "anlara" Ankara, "samsun atakuma" Atakum olur.
function readPlace(q) {
  const n = C.placeWords(C.norm(q)), hit = (t, x) => { const k = C.norm(t); return k.startsWith(x) || k.split(' ').some((w) => w.startsWith(x)); };
  if (n.length < 3 || PLACE_NAMES.some((t) => hit(t, n))) return { n };
  const [a, ...b] = n.split(' '), tail = b.join(' ');
  const pf = tail && (PROVINCES.find((p) => C.norm(p) === a) ?? C.fixPlace(a, PROVINCES)?.name);
  if (pf) {
    const names = [...DISTRICTS.filter((d) => d.il === pf).map((d) => d.name), ...AREAS.filter((x) => ilOf(x) === pf).map((x) => x.name)];
    if (names.some((t) => hit(t, tail))) return { n: `${C.norm(pf)} ${tail}` };
    const t = C.fixPlace(tail, names); return t ? { n: `${C.norm(pf)} ${C.norm(t.name)}`, guess: t.why === 'yazim' && t.name } : { n };
  }
  if (DISTRICTS.some((d) => `${C.norm(d.name)} ${C.norm(d.il)}`.startsWith(n))) return { n };
  const f = C.fixPlace(n, PLACE_NAMES); return f ? { n: C.norm(f.name), guess: f.why === 'yazim' && f.name } : { n };
}
function suggest(v, force = false, open = false) {
  const box = $('#sug'), q = v.trim(), key = C.norm(q), { n, guess } = readPlace(q); clearTimeout(sugT); const no = ++sugNo;
  const line = (act, d, t, s, i = 'pin') => `<button data-act="${act}" ${d}>${ic(i)}<span>${esc(t)}<small>${esc(s)}</small></span></button>`;
  const starts = (t) => C.norm(t).split(' ').some((w) => w.startsWith(n)) || C.norm(t).startsWith(n) || n.startsWith(`${C.norm(t)} `); // "samsun atakum" yazınca Samsun ekranda kalır
  if (!n) {
    sugLast = [];
    box.innerHTML = `<div class="lines">${line('near', '', 'Yakınımdaki oteller', 'Konumunu kullanır', 'locate')}</div>
      ${S.recents.length ? `<h3>Son aramalar</h3><div class="lines">${S.recents.slice(0, 4).map((x, i) => `<button data-act="recent" data-i="${i}">${ic('clock')}<span>${esc(x.label)}</span></button>`).join('')}</div>` : ''}
      <h3>Popüler bölgeler</h3><div class="wrap">${REGIONS.map((x, i) => `<button class="chip" data-act="region" data-i="${i}">${x.name}</button>`).join('')}</div>
      <h3>81 il</h3><div class="wrap">${PROVINCES.map((p) => `<button class="chip" data-act="prov" data-n="${p}">${p}</button>`).join('')}</div>`;
    box.scrollTop = 0; return;
  }
  const prov = PROVINCES.filter(starts).slice(0, 4), st = C.fixPlace(n, PROVINCES);
  if (st?.why === 'ek' && !prov.includes(st.name)) prov.unshift(st.name); // "muşa" hem Muş hem Musabeyli olabilir, ikisi de görünür
  // Tek bir il yazıldıysa ilçeleri de açılır. "samsun ata" gibi yazılınca o ilin ilçeleri süzülür.
  const il = n.length > 2 ? prov.find((p) => C.norm(p) === n || n.startsWith(`${C.norm(p)} `)) ?? (prov.length === 1 && C.norm(prov[0]).startsWith(n) ? prov[0] : null) : null;
  const rest = il && n.startsWith(`${C.norm(il)} `) ? n.slice(C.norm(il).length + 1).trim() : '';
  const inIl = il ? DISTRICTS.filter((d) => d.il === il && (!rest || C.norm(d.name).startsWith(rest))) : [];
  const spots = il ? AREAS.map((x, i) => ({ ...x, i })).filter((x) => !x.il && ilOf(x) === il && x.name !== il && (!rest || C.norm(x.name).startsWith(rest))) : [];
  const reg = AREAS.map((x, i) => ({ ...x, i })).filter((x) => !x.il && starts(x.name) && !spots.some((y) => y.i === x.i)).slice(0, 4);
  const dis = n.length > 1 ? DISTRICTS.filter((d) => d.name !== 'Merkez' && !inIl.includes(d) && !(il && d.il === il) && (C.norm(d.name).startsWith(n) || `${C.norm(d.name)} ${C.norm(d.il)}`.startsWith(n))).sort((a, b) => (C.norm(b.name) === n) - (C.norm(a.name) === n)).slice(0, 5) : [];
  const own0 = [...reg.map((x) => x.name), ...prov, ...dis.map((d) => d.name)].every((x) => n.startsWith(`${C.norm(x)} `)); // yazı ilden fazlasını söylüyorsa ara tuşu ili açmaz
  const di = (d) => line('ilce', `data-il="${d.il}" data-n="${d.name}"`, d.name, d.il);
  // Yeni yanıt gelene kadar, yazılanla hâlâ eşleşen eski öneriler ekranda kalır.
  const draw = (items, state) => {
    const areas = items.filter((x) => !x.hotel && !prov.some((p) => C.norm(p) === C.norm(x.title)) && ![...dis, ...inIl].some((d) => C.norm(d.name) === C.norm(x.title) && C.norm(x.sub).includes(C.norm(d.il))) && !reg.some((g) => C.norm(g.name) === C.norm(x.title) && (g.sub === 'Merkez' || C.norm(x.sub).includes(C.norm(g.sub.split(', ').pop()))))), hotels = items.filter((x) => x.hotel);
    const g = (x) => line(x.hotel ? 'sug-hotel' : 'sug', `data-id="${esc(x.id)}" data-n="${esc(x.title)}"`, x.title, x.sub, x.hotel ? 'bed' : 'pin');
    const pr = (p) => line('prov', `data-n="${p}"`, p === il ? `${C.genitive(p)} tamamı` : p, p === il ? 'Geniş alan, bazı oteller eksik kalabilir' : 'İl geneli', 'map');
    const own = [...(il ? [pr(il)] : []), ...dis.filter((d) => C.norm(d.name) === n).map(di), ...reg.map((x) => line('region', `data-i="${x.i}"`, x.name, x.sub)), ...prov.filter((p) => p !== il).map(pr), ...dis.filter((d) => C.norm(d.name) !== n).map(di)];
    if (rest && inIl.length + spots.length) own.splice(0, 1); // aranan ilçe aşağıda, ilin tamamı en sona gider
    if (own.length && !own0) own[0] = own[0].replace('<button ', '<button data-first ');
    const chip = (x, k) => `<button class="chip" data-act="region" data-i="${x.i}"${rest && !k ? ' data-first' : ''}>${x.name}</button>`;
    const where = inIl.length + spots.length ? `<h2 class="q-h">${C.genitive(il)} neresi?</h2>${spots.length ? `<h3>Tatil yerleri</h3><div class="wrap">${spots.map((x, k) => chip(x, inIl.length || k)).join('')}</div>` : ''}${inIl.length ? `<h3>İlçeler</h3><div class="ilg">${inIl.map((d, k) => `<button data-act="ilce" data-il="${il}" data-n="${d.name}"${rest && !k ? ' data-first' : ''}><span>${d.name}</span>${ic('right')}</button>`).join('')}</div>` : ''}${rest ? `<div class="lines">${pr(il)}</div>` : ''}` : '';
    box.innerHTML = `${guess ? `<p class="guess">Bunu mu demek istedin: <b>${esc(guess)}</b></p>` : ''}${own.length ? `<div class="lines">${own.join('')}</div>` : ''}${where}${areas.length ? `<h3>Bölgeler</h3><div class="lines">${areas.map(g).join('')}</div>` : ''}${hotels.length ? `<h3>Oteller</h3><div class="lines">${hotels.map(g).join('')}</div>` : ''}${items.length ? LOGO : ''}${state === 'own' ? `<div class="lines">${line('sug-more', '', `"${q}" için Google'da ara`, 'Aynı adlı otel ve yerler', 'search')}</div>` : ''}
      <p class="state" role="status">${state === 'wait' && !items.length ? 'Aranıyor' : state === 'done' && !items.length && !own.length ? `"${esc(q)}" için yer bulunamadı. Yazımı kontrol et veya ilçe adını dene.` : state === 'short' && !own.length ? 'En az 3 harf yaz.' : ''}</p>${state?.message ? `<p class="warn">${esc(state.message)}</p>` : ''}`;
  };
  sugLast = sugLast.filter((x) => starts(x.title) || C.norm(x.title).includes(key));
  if (q.length < 3) { draw(sugLast, 'short'); return; }
  const mem = sugMemo.get(key); if (mem) { sugLast = mem; draw(mem, 'done'); return; }
  // Adı uygulamada zaten kayıtlı yer için Google isteği harcanmaz.
  if (!force && (il || [...AREAS, ...DISTRICTS].some((x) => C.norm(x.name) === n)) && (!rest || inIl.length + spots.length)) { draw(sugLast, 'own'); return; }
  draw(sugLast, 'wait');
  sugT = setTimeout(async () => {
    try { const { items } = await api('suggest', { q }); if (no !== sugNo || !finder.open) return; sugMemo.set(key, items); sugLast = items; draw(items, 'done'); if (open) $('#sug [data-act="sug"], #sug [data-act="sug-hotel"]')?.click(); } catch (e) { if (no === sugNo && finder.open) draw(sugLast, e); }
  }, force ? 0 : 450);
}

let F, moreOpen = false;
const MINS = [4, 4.2, 4.4, 4.5, 4.6, 4.7, 4.8, 4.9], COUNTS = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 20000];
const PHRASES = ['5 yıldızlı', '4 yıldızlı', '3 yıldızlı', 'Ultra her şey dahil', 'Her şey dahil', 'Yarım pansiyon', 'Oda kahvaltı', 'Denize sıfır', 'Özel plajlı', 'Kum plajlı', 'Aquaparklı', 'Açık havuzlu', 'Kapalı havuzlu', 'Isıtmalı havuzlu', 'Spa', 'Bebek dostu', 'Çocuk kulübü olan', 'Yetişkin'];
function filterSheet() { F = structuredClone(S.filters); moreOpen = false; drawFilters(); }
function drawFilters() {
  const y = $('.sheet-b')?.scrollTop ?? 0, was = sheet.open;
  const ch = (on, act, val, t) => `<button class="chip ${on ? 'on' : ''}" data-act="${act}" data-v="${esc(val)}" aria-pressed="${on}">${t}</button>`;
  const s = S.search, okText = () => (!s ? 'Uygula' : needsNew(F) ? 'Uygula ve yeniden ara' : `${C.applyFilters(s.hotels, F).length} oteli göster`);
  const more = F.kinds.length + [F.dogs, F.freeParking, F.phrase].filter(Boolean).length;
  openSheet('Filtrele', `
    <h3>Hazır seçim</h3><div class="grid3">${C.PRESETS.map((p) => ch(F.min === p.min && F.count === p.count, 'f-pre', p.id, `<b>${p.label}</b><span>${C.fmtRating(p.min)}+ / ${C.fmtCount(p.count)}+</span>`)).join('')}</div>
    <h3>Google puanı</h3><div class="grid5">${ch(!F.min, 'f-min', 0, 'Hepsi')}${MINS.map((m) => ch(F.min === m, 'f-min', m, `${C.fmtRating(m)}+`)).join('')}</div>
    <h3>En az değerlendirme</h3><div class="grid5">${ch(!F.count, 'f-count', 0, 'Hepsi')}${COUNTS.map((m) => ch(F.count === m, 'f-count', m, `${C.fmtCount(m)}+`)).join('')}</div>
    <h3>Aile</h3><div class="wrap">${ch(F.child, 'f-bool', 'child', 'Çocuklara uygun')}</div><p class="fine">Google'daki işarete bakar. Bebek kabul edildiğini göstermez, otele sor.</p>
    <details id="f-more" ${moreOpen || more ? 'open' : ''}><summary>Daha fazla filtre${more ? ` (${more})` : ''}</summary>
    <h3>Kendi sınırın</h3><div class="ownr"><label>Puan<input id="f-min" inputmode="decimal" placeholder="4,3" value="${F.min ? String(F.min).replace('.', ',') : ''}"></label><label>Değerlendirme<input id="f-count" inputmode="numeric" placeholder="750" value="${F.count || ''}"></label></div>
    <h3>Otel türü</h3><p class="sub">Google'ın yer türüne veya otelin adına bakılır.</p><div class="wrap">${C.KINDS.map((k) => ch(F.kinds.includes(k.id), 'f-kind', k.id, k.label)).join('')}</div>
    <h3>Google'da işaretli özellikler</h3><div class="wrap">${ch(F.dogs, 'f-bool', 'dogs', 'Evcil hayvan kabul eden')}${ch(F.freeParking, 'f-bool', 'freeParking', 'Ücretsiz otopark')}</div>
    <h3>Google'da bu ifadeyle ara</h3><p class="sub">Doğrulanmış filtre değildir, sonucu otelden teyit et.</p><div class="wrap">${PHRASES.map((p) => ch(F.phrase === p, 'f-phrase', p, p)).join('')}</div></details>`,
  `<button class="btn ghost" data-act="f-reset">Temizle</button><button class="btn grow" data-act="f-ok">${okText()}</button>`, true);
  if (was) { $('.sheet-b').scrollTop = y; }
  $('#f-more').addEventListener('toggle', (e) => { moreOpen = e.target.open; });
  const okb = () => { $('#sheet [data-act="f-ok"]').textContent = okText(); };
  $('#f-min').addEventListener('input', (e) => { F.min = Math.min(5, C.parseNum(e.target.value)); okb(); });
  $('#f-count').addEventListener('input', (e) => { F.count = Math.round(C.parseNum(e.target.value.replace(/[.\s]/g, ''))); okb(); });
}
const whySheet = () => openSheet('Önerilen sıralama', `<p>Az oyla alınan yüksek puan yanıltabilir. Bu yüzden her otele, sıralama sırasında <b>${C.PRIOR_WEIGHT} adet ${C.fmtRating(C.PRIOR_MEAN)}</b> puanlık sanal oy eklenmiş gibi hesap yapılır (Bayes ortalaması).</p><p>Çok değerlendirilen otelde bu ek oyların etkisi kaybolur, az değerlendirilen otel ise ortalamaya yaklaşır. Örneğin 20 değerlendirmeli 4,9'luk bir otel, 10.000 değerlendirmeli 4,8'lik otelin önüne geçemez.</p><p><b>Yorum etiketi</b> otelin kalitesini değil, puanın kaç kişiye dayandığını söyler. 100'den az değerlendirme: Az yorum. 100 ile 999 arası: Yeterli yorum. 1.000 ve üstü: Çok yorum.</p><p>Kartta gördüğün puan her zaman Google'ın kendi puanıdır, değiştirilmez. Bu sıralama OtelRadar'a aittir, Google'ın değerlendirmesi değildir.</p>`, '<button class="btn wide" data-act="close">Anladım</button>');
const limitSheet = () => openSheet('Sonuç sınırı', limits(S.search));
function keySheet() {
  openSheet('Google anahtarını ekle', `${standalone() && !store.get('key', '') ? '<p><b>Safari\'de "Bilgilerimi kopyala" dediysen</b> aşağıya yapıştırıp Bağlan\'a dokun. Demediysen:</p>' : ''}<ol class="steps"><li><a href="https://developers.google.com/maps/billing-and-pricing/demo-key-setup" target="_blank" rel="noopener"><b>Google sayfasını aç</b></a> ve <b>Get a Demo Key</b> düğmesine dokun. Kart istemez.</li><li>Verilen anahtarı kopyala, buraya yapıştır.</li></ol>
    <form data-form="key"><div class="inline"><input name="k" required autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="${standalone() ? 'Anahtar veya kopyaladığın kod' : 'AIza ile başlayan anahtar'}" aria-label="Google anahtarı"><button class="btn">Bağlan</button></div>
    <label class="own"><span>Kartsız deneme anahtarı<br><small>Faturalı anahtar kullanıyorsan işareti kaldır</small></span><input name="d" type="checkbox" ${store.get('demo', true) ? 'checked' : ''}></label><p class="warn" id="key-e" role="alert"></p></form>
    <p class="fine">Anahtar yalnızca bu cihazda saklanır ve yalnızca Google'a gönderilir. Deneme anahtarı günde 100 istek verir, fotoğraf ve yorum içermez.</p>${store.get('key', '') ? '<button class="link" data-act="key-del">Kayıtlı anahtarı sil</button>' : ''}`);
}
async function saveKey(f) {
  let k = String(new FormData(f).get('k')).trim(); const out = $('#key-e'), b = $('button', f), moved = k.startsWith('OTELRADAR1.') ? unpackAll(k) : null;
  if (k.startsWith('OTELRADAR1.')) { if (!moved || typeof moved.key !== 'string') { out.textContent = 'Kod eksik kopyalanmış. Safari\'de yeniden kopyala.'; return; } k = moved.key; }
  if (!/^[\w-]{20,200}$/.test(k)) { out.textContent = 'Bu bir anahtara benzemiyor. Baştan sona kopyaladığından emin ol.'; return; }
  b.disabled = true; out.textContent = '';
  try { // yalnızca kimlik istenir, bu deneme ücretsizdir
    const r = await fetch('https://places.googleapis.com/v1/places:searchText', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': k, 'X-Goog-FieldMask': 'places.id' }, body: JSON.stringify({ textQuery: 'otel Belek', pageSize: 1 }) });
    if (!r.ok) { out.textContent = r.status === 429 ? quotaText() : r.status === 403 ? 'Google anahtarı tanıdı ama izin vermedi. "Places API (New)" açık olmalı.' : 'Google bu anahtarı kabul etmedi. Yeniden kopyalayıp yapıştır.'; b.disabled = false; return; }
    store.set('demo', moved ? moved.demo !== false : f.elements.d.checked); store.set('key', k);
    if (moved) { mergeAll(moved); location.reload(); return; }
    if (M) { location.reload(); return; }
    closeSheet(); toast('Google bağlantısı kuruldu.');
    await start(); if (S.search?.error) retry();
  } catch { out.textContent = 'Google\'a ulaşılamadı. Bağlantını kontrol et.'; b.disabled = false; }
}
/* ---------- uygulama olarak yükleme ---------- */
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const MAC_SAFARI = !IOS && /Macintosh/.test(navigator.userAgent) && /Version\/.*Safari/.test(navigator.userAgent);
let installEv = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEv = e; });
window.addEventListener('appinstalled', () => { installEv = null; closeSheet(); toast('OtelRadar yüklendi.'); });
// iPhone ve Safari, yüklenen uygulamanın kayıtlarını tarayıcıdan ayrı tutar. Taşıma kodu yalnızca panoya yazılır, hiçbir yere gönderilmez.
const MOVE = ['key', 'demo', 'lists', 'favList', 'compare', 'recents', 'ask', 'questions', 'park', 'kid', 'weights'];
const packAll = () => `OTELRADAR1.${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(Object.fromEntries(MOVE.map((k) => [k, store.get(k, null)]).filter(([, v]) => v != null))))))}`;
function unpackAll(t) { try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(t.replace(/\s/g, '').slice(11)), (c) => c.charCodeAt(0)))); } catch { return null; } }
function mergeAll(x) {
  const d = C.readMove(x), own = store.get('lists', null) ?? defLists();
  for (const l of d.lists) { const o = own.find((y) => y.name === l.name); if (o) o.ids = [...new Set([...o.ids, ...l.ids])]; else own.push({ id: `l${Date.now()}${own.length}`, name: l.name, ids: l.ids }); }
  store.set('lists', own); store.set('compare', [...new Set([...S.compare, ...d.compare])].slice(0, 5));
  store.set('recents', [...S.recents, ...d.recents.filter((r) => !S.recents.some((y) => y.label === r.label))].slice(0, 8));
  store.set('questions', [...new Set([...store.get('questions', []), ...d.questions])]);
  for (const k of ['ask', 'park', 'kid']) store.set(k, { ...d[k], ...store.get(k, {}) });
}
function installSheet() {
  const step = (a) => `<ol class="steps">${a.map((x) => `<li>${x}</li>`).join('')}</ol>`, code = (IOS || MAC_SAFARI) && store.get('key', '');
  const copy = code ? '<button class="btn wide" data-act="copy-move">Bilgilerimi kopyala</button><p class="fine">Anahtarın, favorilerin ve notların kopyalanır. İçinde anahtarın var, kimseye gönderme.</p>' : '';
  const paste = code ? ['Yeni simgeden aç, <b>Google bağlantısı bekleniyor</b> satırına dokun, kopyaladığını yapıştır.'] : [];
  const body = IOS ? `${copy}${step([`Safari'de <b>Paylaş</b> ${ic('share')} düğmesine dokun. Görünmüyorsa önce <b>•••</b> düğmesine dokun.`, '<b>Ana Ekrana Ekle</b> seç, sonra <b>Ekle</b> de.', ...paste])}`
    : MAC_SAFARI ? `${copy}${step(['Üst menüden <b>Dosya</b>, sonra <b>Dock\'a Ekle</b> seç.', ...paste])}`
      : installEv ? '<p>Masaüstüne simgesi gelir, kendi penceresinde açılır. Anahtarın ve favorilerin aynen kalır.</p><button class="btn wide" data-act="install-go">Yükle</button>'
        : step(['Sayfayı <b>Chrome</b> veya <b>Edge</b> ile aç.', 'Tarayıcının menüsünden <b>Uygulamayı yükle</b> ya da <b>Ana ekrana ekle</b> seç.']);
  openSheet('Uygulama olarak yükle', `${body}<p class="fine">Güncellemeler kendiliğinden gelir, yeniden yüklemen gerekmez.</p>`); sheet.classList.add('low');
}
function setupSheet() {
  if (device) return keySheet();
  openSheet('Google bağlantısını kur', `<p><b>Hızlı deneme:</b> Google'ın <a href="https://developers.google.com/maps/billing-and-pricing/demo-key-setup" target="_blank" rel="noopener">Maps Demo Key</a> anahtarı kart istemez. Günde 100 istek verir, fotoğraf ve yorum içermez. İki alana da aynı anahtarı gir ve <code>MAPS_DEMO_KEY=1</code> ekle.</p><h3>Kalıcı kurulum</h3><ol class="steps">
    <li><b>Google Cloud'da proje aç.</b> <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noopener">Proje oluştur</a>, ardından faturalandırma hesabı bağla.</li>
    <li><b>İki API'yi etkinleştir:</b> "Places API (New)" ve "Maps JavaScript API".</li>
    <li><b>Sunucu anahtarı:</b> Yalnızca Places API (New) izni ver. Adı <code>PLACES_API_KEY</code>.</li>
    <li><b>Tarayıcı anahtarı:</b> Yalnızca Maps JavaScript API izni ver ve web sitesi kısıtına <code>${esc(location.origin)}/*</code> ekle. Adı <code>MAPS_BROWSER_KEY</code>.</li>
    <li><b>Anahtarları sunucuya gir.</b> Render'da Environment bölümüne ekle ve yeniden başlat. Sohbete veya koda yazma.</li>
    <li><b>Kota koy.</b> Google Cloud'da günlük istek sınırı ve bütçe uyarısı ayarla.</li></ol>`, '<button class="btn wide" data-act="close">Kapat</button>');
}
const renewText = () => `Hak genelde Türkiye saatiyle ${renewHour()}.00 civarında yenilenir.`;
async function aboutSheet() {
  openSheet('Kota ve veri', '<div class="skel"></div>');
  let u = ''; try { const d = await api('usage'); u = device && S.cfg?.demo ? `<p class="use"><b>Bugün bu cihazdan ${today()} istek gönderildi.</b> Ücretsiz deneme anahtarının günlük hakkı yaklaşık 100 istektir.</p><p class="fine">Bir bölge araması en çok 3, bir otel sayfası 1 istek harcar. ${renewText()}</p>` : `<table class="use"><thead><tr><th>Bu ay</th><th>Kullanım</th><th>Sınır</th></tr></thead><tbody>${d.items.map((i) => `<tr><th scope="row">${i.label}</th><td>${C.fmtCount(i.used)}</td><td>${C.fmtCount(i.cap)}</td></tr>`).join('')}</tbody></table><p class="fine">${device ? 'Yalnızca bu cihazdaki kullanım sayılır.' : 'Sayaç sunucu yeniden kurulursa sıfırlanabilir.'} Kesin rakam Google Cloud'dadır.</p>`; } catch (e) { u = `<p class="warn">${esc(e.message)}</p>`; }
  if (!sheet.open) return;
  openSheet('Kota ve veri', `${u}<div class="lines"><button data-act="auto-photo" aria-pressed="${S.autoPhoto}"><span>Kart fotoğraflarını otomatik yükle<small>Kapatınca fotoğraf kotası daha yavaş tükenir</small></span><i class="box ${S.autoPhoto ? 'on' : ''}">${S.autoPhoto ? ic('check') : ''}</i></button></div>${standalone() ? '' : '<button class="btn ghost wide" data-act="install">Uygulama olarak yükle</button>'}${device ? '<button class="btn ghost wide" data-act="setup">Google anahtarını değiştir</button>' : ''}<p class="fine">İl ve ilçe sınırları: <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap katkıcıları</a>, <a href="https://overturemaps.org" target="_blank" rel="noopener">Overture Maps</a>. İlçe merkezleri: <a href="https://www.geonames.org" target="_blank" rel="noopener">GeoNames</a></p><p>Bu cihazda Google yer kimlikleri, listelerin, notların, son aramaların, tercihlerin ve anahtarın saklanır. Puan, yorum ve fotoğraflar her seferinde Google'dan alınır.</p><p class="fine"><a href="kosullar.html">Kullanım koşulları</a> · <a href="gizlilik.html">Gizlilik</a></p>`);
}
function askCode() { if (sheet.open && $('[data-form="code"]')) return; openSheet('Erişim kodu', '<p>Bu uygulama kişisel kullanım için korunuyor.</p><form class="inline" data-form="code"><input name="c" type="password" required autocomplete="current-password" aria-label="Erişim kodu" placeholder="Erişim kodu"><button class="btn small">Gir</button></form>'); }
const nameSheet = (title, form, val = '') => openSheet(title, `<form class="inline" data-form="${form}"><input name="n" maxlength="40" required value="${esc(val)}" aria-label="Liste adı" placeholder="Liste adı"><button class="btn small">Kaydet</button></form>`);

/* ---------- yönlendirme ---------- */
const route = () => location.hash.split('/')[1] ?? '';
const go = (r) => { const h = `#/${r}`; closeSheet(); if (unwinding) { goAfter = r; return; } if (location.hash === h) show(); else if (history.state?.sheet) { history.replaceState(null, '', h); depth++; show(); } else location.hash = h; };
// Not: Safari location.replace(#...) sonucunu geç işler, bu yüzden açık ekranın geçmiş adımı replaceState ile hemen değiştirilir.
let depth = 0, tabRoot = '';
const VIEW = { '': 'home', liste: 'list', harita: 'map', favoriler: 'favs', karsilastir: 'compare', otel: 'detail' };
function renderTabs() {
  const r = route(), cur = r === 'otel' ? tabRoot : r, act = { '': '', liste: '', harita: 'harita', favoriler: 'favoriler', karsilastir: 'karsilastir' }[cur];
  $('#tabs').innerHTML = [['', 'search', 'Keşfet'], ['harita', 'map', 'Harita'], ['favoriler', 'heart', 'Favoriler'], ['karsilastir', 'compare', 'Karşılaştır']].map(([k, i, t]) => `<a href="#/${k === '' && S.search && r !== 'liste' ? 'liste' : k}" ${act === k ? 'aria-current="page"' : ''}>${ic(i)}<span>${t}</span>${k === 'karsilastir' && S.compare.length ? `<b class="badge">${S.compare.length}</b>` : ''}</a>`).join('');
  renderTray();
}
function renderTray() {
  const v = document.body.dataset.view, n = S.compare.length, tray = n > 0 && ['list', 'favs'].includes(v);
  document.body.classList.toggle('has-tray', tray);
  $('#tray').innerHTML = `${tray ? `<div class="bar" role="region" aria-label="Karşılaştırma seçimi"><button class="round plain" data-act="cmp-clear" aria-label="Seçimi temizle">${ic('close')}</button><span>${n} otel seçildi</span>${n > 1 ? '<a class="btn small" href="#/karsilastir">Karşılaştır</a>' : '<em>Bir otel daha seç</em>'}</div>` : ''}`;
}
const hashId = () => { try { return decodeURIComponent(location.hash.split('/')[2] ?? ''); } catch { return ''; } };
function show() {
  const r = route(), v = VIEW[r] ?? 'home', was = document.body.dataset.view;
  if (v === 'detail' && was !== 'detail') { seqFrom = { list: 'list', map: 'list', favs: 'favs' }[was] ?? null; lastStep = null; }
  if (r !== 'otel') { tabRoot = r; detId = null; }
  $$('.view').forEach((x) => { x.hidden = x.id !== `v-${v}`; });
  document.body.dataset.view = v; renderTabs(); $('meta[name="theme-color"]').content = ['home', 'list'].includes(v) ? '#0B1A38' : '#EEF2F8';
  if (v === 'home') renderHome(); if (v === 'list') renderList(); if (v === 'map') openMap();
  if (v === 'favs') renderFavs(); if (v === 'compare') renderCompare(); if (v === 'detail') renderDetail(hashId());
  if (was === 'detail' && lastStep && v !== 'detail') { // listede en son bakılan otelin yanına dönülür
    const id = lastStep; lastStep = null;
    if (v === 'list') $$('#v-list .cards [data-hotel]').find((x) => x.dataset.hotel === id)?.scrollIntoView({ block: 'center' });
    if (v === 'map') selectHotel(id);
  }
  if ((v === 'list' || v === 'map') && S.search && !S.search.loading && needsNew(S.filters)) retry();
}
window.addEventListener('hashchange', () => { depth++; closeSheet(); show(); });

/* ---------- eylemler ---------- */
const setF = (o) => { const old = S.filters; S.filters = { ...S.filters, ...o }; filtersChanged(old); };
const A = {
  search: () => searchSheet(), pick: () => searchSheet(S.search.il), ilce: (d) => goDistrict(d.il, d.n), close: closeSheet, near: nearby, setup: setupSheet, about: aboutSheet, filters: filterSheet, why: whySheet, limit: limitSheet, retry: () => retry(), deepen: () => { closeSheet(); deepen(); },
  region: (d) => goRegion(AREAS[d.i]), prov: (d) => goProvince(d.n), sug: (d) => goPlace(d.id, d.n), 'sug-more': () => suggest($('#q').value, true), 'sug-hotel': (d) => { closeSheet(); go(`otel/${d.id}`); },
  recent: (d) => { const r = S.recents[d.i], g = AREAS.find((x) => x.name === r.region); if (r.ilce) goDistrict(r.il, r.ilce); else if (r.il) goProvince(r.il); else if (g) goRegion(g); else if (r.place) goPlace(r.place, r.label); },
  'clear-recents': () => { S.recents = []; store.set('recents', []); renderHome(); },
  photo: (_d, el) => loadPhoto(el.closest('.ph')), fav: (d) => {
    // İlk dokunuş hemen kaydeder (en son kullanılan listeye). Kayıtlı otelde kalp, liste seçme ekranını açar.
    const l = S.lists.find((x) => x.id === store.get('favList', '')) ?? S.lists[0]; if (isFav(d.id) || !l) return favSheet(d.id);
    l.ids = [...l.ids, d.id]; saveLists(); syncButtons(); toast(`"${l.name}" listesine kaydedildi. Değiştirmek için kalbe yeniden dokun.`);
  }, cmp: (d) => toggleCompare(d.id),
  'in-list': (d, el) => { const l = S.lists.find((x) => x.id === d.list); l.ids = l.ids.includes(d.id) ? l.ids.filter((x) => x !== d.id) : [...l.ids, d.id]; saveLists(); syncButtons(); const on = l.ids.includes(d.id); if (on) store.set('favList', l.id); const box = $('.box', el); el.setAttribute('aria-pressed', on); box.classList.toggle('on', on); box.innerHTML = on ? ic('check') : ''; if (route() === 'favoriler') renderFavs(); },
  'fav-retry': () => renderFavs(),
  list: (d) => { S.listId = d.id; renderFavs(); }, 'new-list': () => nameSheet('Yeni liste', 'new-list'), 'ren-list': () => nameSheet('Listenin adı', 'ren-list', S.lists.find((l) => l.id === S.listId).name),
  'del-list': () => { const l = S.lists.find((x) => x.id === S.listId); openSheet('Listeyi sil', `<p>"${esc(l.name)}" listesi ve içindeki ${l.ids.length} kayıt silinecek.</p>`, '<button class="btn ghost" data-act="close">Vazgeç</button><button class="btn grow danger" data-act="del-ok">Listeyi sil</button>'); },
  'del-ok': () => { S.lists = S.lists.filter((l) => l.id !== S.listId); S.listId = 'all'; saveLists(); closeSheet(); renderFavs(); },
  'cmp-clear': () => { S.compare = []; store.set('compare', []); syncButtons(); }, 'cmp-unk': () => { S.showUnk = !S.showUnk; renderCompare(); },
  weight: (d) => { S.weights[d.id] = ((S.weights[d.id] ?? 0) + 1) % 3; store.set('weights', S.weights); renderCompare(); }, 'cmp-retry': renderCompare,
  'set-sort': (d) => { S.sort = d.id; closeSheet(); paint(); requestAnimationFrame(() => { const el = $('#v-list'), x = $('.allh', el); if (x) el.scrollTop += x.getBoundingClientRect().top - $('.top', el).getBoundingClientRect().bottom - 6; }); }, // sıralanan listenin başı görünür
  sort: sortSheet, know: knowSheet, install: installSheet,
  'install-go': async () => { const e = installEv; installEv = null; if (e) { e.prompt(); await e.userChoice; } closeSheet(); },
  'copy-move': async (d, el) => { try { await navigator.clipboard.writeText(packAll()); el.textContent = 'Kopyalandı, şimdi yükle'; } catch { toast('Kopyalanamadı, yeniden dene.'); } },
  mark: (d) => { const k = d.k === 'kid' ? 'kid' : 'park', m = store.get(k, {}); if (m[d.id] === d.v) delete m[d.id]; else m[d.id] = d.v; store.set(k, m); closeSheet(); toast(m[d.id] ? 'İşaretin kaydedildi.' : 'İşaretin kaldırıldı.'); const el = $('#v-detail'), y = el.scrollTop, bh = el.scrollHeight, h = S.full.get(d.id); if (h) { const dr = $('[name="q"]', el)?.value; paintDetail(h, false); if (dr) $('[name="q"]', el).value = dr; el.scrollTop = y > 200 ? y + el.scrollHeight - bh : y; } paint(); },
  reset: () => setF(C.emptyFilters()),
  'f-pre': (d) => { const p = C.PRESETS.find((x) => x.id === d.v); F.min = p.min; F.count = p.count; drawFilters(); }, 'f-min': (d) => { F.min = +d.v; drawFilters(); }, 'f-count': (d) => { F.count = +d.v; drawFilters(); },
  'f-kind': (d) => { F.kinds = F.kinds.includes(d.v) ? F.kinds.filter((x) => x !== d.v) : [...F.kinds, d.v]; drawFilters(); }, 'f-bool': (d) => { F[d.v] = !F[d.v]; drawFilters(); }, 'f-phrase': (d) => { F.phrase = F.phrase === d.v ? '' : d.v; drawFilters(); },
  'f-reset': () => { F = C.emptyFilters(); drawFilters(); }, 'f-ok': () => { closeSheet(); $('#v-list').scrollTop = 0; setF(F); },
  area: () => { const r = lastRect; if (r.north - r.south > 8 || r.east - r.west > 12) return toast('Alan çok geniş. Biraz yakınlaş.'); runSearch({ label: 'Haritadaki alan', rect: r, fit: false, auto: true }); },
  'tap-search': () => { const p = tapped; runSearch({ label: 'Seçtiğim nokta', rect: C.rectAround(p, 3), ref: p, auto: true }); },
  'cards-on': () => { cardsOff = false; renderMapCards(); },
  zin: () => M?.zoom(1), zout: () => M?.zoom(-1), me: async () => { closeSheet(); const p = await locate('me'); if (p) M?.center(p, 13); }, 'map-retry': openMap,
  'on-map': async (d) => { const h = S.db.get(d.id); go('harita'); fitNext = C.rectAround(h, 1.5); const wait = setInterval(() => { if (M && route() === 'harita') { clearInterval(wait); if (fitNext) { M.fit(fitNext); fitNext = null; } selectHotel(d.id); } }, 120); setTimeout(() => clearInterval(wait), 15000); },
  back: (_d, _el, e) => { e.preventDefault(); if (depth > 0) { history.back(); depth = Math.max(0, depth - 2); } else go(''); },
  step: (d) => stepTo(d.id),
  'det-retry': () => renderDetail(detId),
  ans: (d, el) => { const v = answers(detId), x = +d.x; if (v.a[d.q] === x) delete v.a[d.q]; else v.a[d.q] = x; setAnswers(detId, v); $$('.yn', el.closest('li')).forEach((b) => { const on = v.a[d.q] === +b.dataset.x; b.className = `yn ${on ? (+b.dataset.x ? 'y' : 'n') : ''}`; b.setAttribute('aria-pressed', on); }); },
  'q-del': (d) => { store.set('questions', store.get('questions', []).filter((q) => q !== d.q)); drawAsk(detId); },
  share: async () => { const h = S.db.get(detId), url = `${location.origin}${location.pathname}#/otel/${encodeURIComponent(detId)}`; try { if (navigator.share) await navigator.share({ title: h?.name ?? 'OtelRadar', url }); else { await navigator.clipboard.writeText(url); toast('Bağlantı kopyalandı.'); } } catch (e) { if (e.name !== 'AbortError') toast('Paylaşılamadı.'); } },
  'key-del': () => { store.set('key', ''); location.reload(); },
  'auto-photo': () => { S.autoPhoto = !S.autoPhoto; store.set('autoPhoto', S.autoPhoto); aboutSheet(); paint(); },
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-act]');
  if (el && !el.disabled) { A[el.dataset.act]?.(el.dataset, el, e); return; }
  const c = e.target.closest('[data-hotel]');
  if (c && !e.target.closest('a,button')) go(`otel/${encodeURIComponent(c.dataset.hotel)}`);
});
document.addEventListener('submit', async (e) => {
  e.preventDefault(); const f = e.target, v = new FormData(f), n = String(v.get('n') ?? '').trim();
  if (f.dataset.form === 'key') return saveKey(f);
  if (f.dataset.form === 'code') { store.set('code', String(v.get('c'))); closeSheet(); return start(); }
  if (f.dataset.form === 'q') { const q = String(v.get('q')).trim(); if (q && !questions().includes(q)) store.set('questions', [...store.get('questions', []), q]); return drawAsk(detId); }
  if (!n) return;
  if (f.dataset.form === 'new-list') { const l = { id: `l${Date.now()}`, name: n, ids: f.dataset.id ? [f.dataset.id] : [] }; S.lists.push(l); saveLists(); syncButtons(); if (f.dataset.id) favSheet(f.dataset.id); else { S.listId = l.id; closeSheet(); } }
  if (f.dataset.form === 'ren-list') { S.lists.find((l) => l.id === S.listId).name = n; saveLists(); closeSheet(); }
  if (route() === 'favoriler') renderFavs();
});
window.addEventListener('offline', () => toast('İnternet bağlantısı kesildi.'));

// Başka sekmede yapılan değişiklik burada ezilmez.
function reload() {
  const a = JSON.stringify([S.lists, S.compare, S.recents]);
  S.lists = store.get('lists', S.lists); S.compare = store.get('compare', S.compare); S.recents = store.get('recents', S.recents);
  if (JSON.stringify([S.lists, S.compare, S.recents]) === a) return;
  syncButtons(); if (route() === 'favoriler') renderFavs(); if (route() === 'karsilastir') renderCompare();
}
window.addEventListener('storage', (e) => { if (['or:lists', 'or:compare', 'or:recents'].includes(e.key)) reload(); });
document.addEventListener('visibilitychange', () => { if (!document.hidden) reload(); });
try { ['kontrol', 'filters', 'sort'].forEach((k) => localStorage.removeItem(`or:${k}`)); } catch { /* depolama kapalı */ }
if (history.state?.sheet) history.replaceState(null, '');
async function start() {
  // yanında sunucu yoksa (statik barındırma) cihaz sürümüne geç
  if (!device) modeP = fetch('api/config').then((c) => { if (c.status === 404) { device = true; store.set('device', true); } }, () => {});
  show(); await modeP;
  try { S.cfg = await api('config'); show(); } catch (e) { if (e.code !== 'CODE') toast(e.message); }
}
start();
// Yüklü uygulama günlerce kapanmayabilir: her dönüşte yeni sürüm aranır. Yeni sürüm, sonuçları silmemek için ana ekranda uygulanır.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  let had = !!navigator.serviceWorker.controller, fresh = false, last = Date.now();
  const apply = () => { if (fresh && route() === '' && !anyOpen()) { fresh = false; location.reload(); } };
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((g) => document.addEventListener('visibilitychange', () => {
    if (document.hidden) return; apply(); if (Date.now() - last > 6e5) { last = Date.now(); g.update().catch(() => {}); }
  })).catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!had) { had = true; return; } fresh = true; apply(); });
  window.addEventListener('hashchange', () => setTimeout(apply));
}
