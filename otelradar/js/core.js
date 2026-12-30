// Saf mantık: DOM ve ağ yok, testler doğrudan bunu çalıştırır.
export const PRIOR_MEAN = 4.3;
export const PRIOR_WEIGHT = 400;

export const norm = (s) => String(s ?? '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');

// Bayes ortalaması: yalnızca sıralamada kullanılır, ekranda puan olarak gösterilmez.
export function rankScore(h) {
  if (!h.rating || !h.count) return 0;
  return (h.count * h.rating + PRIOR_WEIGHT * PRIOR_MEAN) / (h.count + PRIOR_WEIGHT);
}

export function distanceKm(a, b) {
  if (!a || !b || a.lat == null || b.lat == null) return null;
  const r = Math.PI / 180, x = (b.lat - a.lat) * r, y = (b.lng - a.lng) * r;
  const s = Math.sin(x / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(y / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(s));
}

// Tür filtresi: Google'ın yer türü ya da işletmenin kendi adındaki açık ifade.
export const KINDS = [
  { id: 'resort', label: 'Resort', types: ['resort_hotel'], words: ['resort'] },
  { id: 'butik', label: 'Butik otel', types: [], words: ['butik', 'boutique'] },
  { id: 'tatilkoyu', label: 'Tatil köyü', types: [], words: ['tatil koyu', 'holiday village'] },
  { id: 'termal', label: 'Termal otel', types: [], words: ['termal', 'thermal', 'kaplica'] },
  { id: 'apart', label: 'Apart otel', types: ['extended_stay_hotel'], words: ['apart'] },
  { id: 'bungalov', label: 'Bungalov', types: ['camping_cabin', 'cottage'], words: ['bungalov', 'bungalow'] },
  { id: 'pansiyon', label: 'Pansiyon', types: ['guest_house', 'bed_and_breakfast', 'inn'], words: ['pansiyon', 'pension'] },
];
export function hasKind(h, id) {
  const k = KINDS.find((x) => x.id === id);
  if (!k) return false;
  const n = norm(h.name);
  return k.types.some((t) => h.types.includes(t)) || k.words.some((w) => n.includes(w));
}

export const PRESETS = [
  { id: 'iyi', label: 'İyi', min: 4.3, count: 250 },
  { id: 'cokiyi', label: 'Çok iyi', min: 4.5, count: 500 },
  { id: 'mukemmel', label: 'Mükemmel', min: 4.6, count: 1000 },
  { id: 'seckin', label: 'Seçkin', min: 4.7, count: 2500 },
  { id: 'zirve', label: 'Zirve', min: 4.8, count: 5000 },
];

export const emptyFilters = () => ({ min: 0, count: 0, kinds: [], child: false, dogs: false, freeParking: false, phrase: '' });
export const needsPlus = (f) => f.child || f.dogs || f.freeParking;
export const activeCount = (f) => (f.min ? 1 : 0) + (f.count ? 1 : 0) + f.kinds.length + ['child', 'dogs', 'freeParking', 'phrase'].filter((k) => f[k]).length;

export function applyFilters(list, f) {
  return list.filter((h) => (!f.min || (h.rating != null && h.rating >= f.min))
    && (!f.count || (h.count != null && h.count >= f.count))
    && (!f.kinds.length || f.kinds.some((k) => hasKind(h, k)))
    && (!f.child || h.child === true) && (!f.dogs || h.dogs === true) && (!f.freeParking || h.freeParking === true));
}

export const isGood = (h) => h.rating >= 4.5 && h.count >= 100;       // "Yakın ve iyi"
export function sortHotels(list, mode, ref) {
  const name = (a, b) => a.name.localeCompare(b.name, 'tr');
  const by = {
    rec: (a, b) => rankScore(b) - rankScore(a),
    rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.count ?? 0) - (a.count ?? 0),
    count: (a, b) => (b.count ?? 0) - (a.count ?? 0),
    near: (a, b) => (distanceKm(ref, a) ?? Infinity) - (distanceKm(ref, b) ?? Infinity) || 0,
    good: (a, b) => isGood(b) - isGood(a) || by.near(a, b),
  };
  return [...list].sort((a, b) => by[mode](a, b) || name(a, b));
}

export function mergeById(old, more) {
  const m = new Map(old.map((h) => [h.id, h]));
  for (const h of more) m.set(h.id, { ...m.get(h.id), ...h });
  return [...m.values()];
}

export function splitRect(r) {
  const y = (r.south + r.north) / 2, x = (r.west + r.east) / 2;
  return [
    { south: r.south, west: r.west, north: y, east: x }, { south: r.south, west: x, north: y, east: r.east },
    { south: y, west: r.west, north: r.north, east: x }, { south: y, west: x, north: r.north, east: r.east },
  ];
}
export const rectCenter = (r) => ({ lat: (r.south + r.north) / 2, lng: (r.west + r.east) / 2 });
export function rectAround(p, km) {
  const y = km / 111.32, x = km / (111.32 * Math.cos(p.lat * Math.PI / 180));
  return { south: p.lat - y, north: p.lat + y, west: p.lng - x, east: p.lng + x };
}
// Çok küçük (tek nokta) bölgeler için alanı en az km kadar genişletir.
export function atLeast(r, km) {
  const c = rectCenter(r), m = rectAround(c, km);
  return { south: Math.min(r.south, m.south), north: Math.max(r.north, m.north), west: Math.min(r.west, m.west), east: Math.max(r.east, m.east) };
}
export function moved(a, b) {
  if (!a) return true;
  const w = a.east - a.west, h = a.north - a.south, ca = rectCenter(a), cb = rectCenter(b);
  const zoom = (b.east - b.west) / w;
  return Math.abs(ca.lng - cb.lng) > w * 0.18 || Math.abs(ca.lat - cb.lat) > h * 0.18 || zoom < 0.62 || zoom > 1.6;
}

// İl aramasında çerçeveye giren komşu il otellerini ayırır. İl bilgisi olmayan otel elenmez.
export const inProvince = (h, il) => !il || !h.il || norm(h.il).includes(norm(il));
// Türkçe tamlayan eki: Muğla'nın, İzmir'in, Ordu'nun.
export function genitive(s) {
  const v = [...s.toLocaleLowerCase('tr-TR')].filter((c) => 'aeıioöuüâî'.includes(c)).pop();
  const e = { a: 'ı', ı: 'ı', â: 'ı', e: 'i', i: 'i', î: 'i', o: 'u', u: 'u', ö: 'ü', ü: 'ü' }[v];
  return `${s}'${/[aeıioöuüâî]$/i.test(s) ? 'n' : ''}${e}n`;
}
// "van otelleri", "samsun ili" gibi yazılınca yalnızca yer adı kalır. Tek başına "otel" silinmez.
export const placeWords = (n) => n.replace(/['’]/g, ' ').replace(/\s+/g, ' ').trim().replace(/( (otel|oteli|oteller|otelleri|otelde|konaklama|ili|ilinde|ilcesi|sehri))+$/, '');
const SUFFIX = /^ ?(y?[aeiu]|[dt][ae]|[dt][ae]n|n?[iu]n|[dt][ae]ki|l[iu])$/;
// Yazılan sözcüğü bilinen yer adına çevirir: önce Türkçe ek ("vana", "muglaya"), sonra küçük yazım hatası ("anlara").
export function fixPlace(n, names) {
  const all = [...new Set(names)].map((name) => ({ name, k: norm(name) }));
  const stem = all.filter((x) => n.startsWith(x.k) && SUFFIX.test(n.slice(x.k.length))).sort((a, b) => b.k.length - a.k.length)[0];
  if (stem) return { name: stem.name, why: 'ek' };
  if (n.length < 5) return null;
  const max = n.length < 8 ? 1 : 2; let best = null;
  for (const x of all) { const d = edits(n, x.k); if (d <= max && x.k.length > 3 && (!best || d < best.d)) best = { name: x.name, why: 'yazim', d }; }
  return best;
}
function edits(a, b) { // yer değiştirmiş iki harf tek hata sayılır
  if (Math.abs(a.length - b.length) > 2) return 9;
  const m = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 0; j <= b.length; j++) m[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
    m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) m[i][j] = Math.min(m[i][j], m[i - 2][j - 2] + 1);
  }
  return m[a.length][b.length];
}
export const within = (o, i) => !!o && i.south >= o.south && i.north <= o.north && i.west >= o.west && i.east <= o.east;
// En sık geçen ilçe: harita aramasına anlaşılır bir ad verir.
export function areaName(list) {
  const n = new Map(); for (const h of list) { const k = h.ilce ?? h.il; if (k) n.set(k, (n.get(k) ?? 0) + 1); }
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// Ekran pikseline göre kümeleme. Öne çıkan otel kümenin çapası olur.
export function cluster(points, radius) {
  const out = [];
  for (const p of points) {
    const c = out.find((k) => Math.abs(k.x - p.x) < radius && Math.abs(k.y - p.y) < radius * 0.72);
    if (c) c.items.push(p); else out.push({ x: p.x, y: p.y, items: [p] });
  }
  return out;
}

// Yorum miktarı etiketi. OtelRadar'a aittir, Google puanını değiştirmez.
export const trust = (h) => (!h.rating || h.count == null ? null : h.count < 100 ? 'Az yorum' : h.count < 1000 ? 'Yeterli yorum' : 'Çok yorum');

// Her etiket sözünü tutar: en yakın gerçekten en yakın, en çok değerlendirilen gerçekten en çok. Aynı otel iki etiketi birden taşıyabilir.
export function picks(list, ref) {
  const out = [], add = (why, h) => { if (!h) return; const o = out.find((x) => x.h.id === h.id); if (o) o.why.push(why); else out.push({ why: [why], h }); };
  const rated = list.filter((h) => h.rating);
  add('trust', sortHotels(rated, 'rec')[0]);
  if (ref) add('near', sortHotels(list.filter((h) => h.lat != null && h.lng != null), 'near', ref)[0]);
  add('count', sortHotels(rated, 'count')[0]);
  add('rating', sortHotels(rated.filter((h) => h.count >= 50), 'rating')[0]); // birkaç oyla alınan 5,0 öne çıkarılmaz, etikette de yazar
  return out.length > 1 ? out : [];
}

export const CRITERIA = [
  { id: 'rating', label: 'Google puanı' }, { id: 'count', label: 'Değerlendirme sayısı' }, { id: 'near', label: 'Yakınlık' },
  { id: 'child', label: 'Çocuklara uygun' }, { id: 'freeParking', label: 'Ücretsiz otopark' }, { id: 'dogs', label: 'Evcil hayvan' },
];
const clamp = (x) => Math.max(0, Math.min(1, x));
function criterion(h, id, all, ref) {
  if (id === 'rating') return h.rating ? clamp((h.rating - 3.5) / 1.5) : null;
  if (id === 'count') return h.count ? clamp(Math.log10(h.count) / Math.log10(20000)) : null;
  if (id === 'near') {
    const d = distanceKm(ref, h); if (d == null) return null;
    const max = Math.max(...all.map((x) => distanceKm(ref, x) ?? 0));
    return max ? 1 - d / max : 1;
  }
  return h[id] == null ? null : +h[id];
}
// Önceliklere göre uygunluk. Bilinmeyen bilgi nötr (0,5) sayılır ve ayrıca bildirilir.
export function decide(hotels, weights, ref) {
  const ids = CRITERIA.map((c) => c.id).filter((id) => weights[id] > 0);
  if (hotels.length < 2 || !ids.length) return null;
  const rows = hotels.map((h) => {
    const parts = ids.map((id) => ({ id, v: criterion(h, id, hotels, ref), w: weights[id] }));
    const total = parts.reduce((s, p) => s + p.w, 0);
    return { h, parts, score: parts.reduce((s, p) => s + (p.v ?? 0.5) * p.w, 0) / total };
  }).sort((a, b) => b.score - a.score);
  const [a, b] = rows;
  const lead = ids.filter((id) => {
    const mine = a.parts.find((p) => p.id === id).v, other = b.parts.find((p) => p.id === id).v;
    return mine != null && mine > (other ?? 0.5) + 0.001;
  });
  const behind = ids.filter((id) => {
    const mine = a.parts.find((p) => p.id === id).v, other = b.parts.find((p) => p.id === id).v;
    return other != null && other > (mine ?? 0.5) + 0.001;
  });
  return { winner: a.h, second: b.h, close: a.score - b.score < 0.02, lead, behind, unknown: a.parts.filter((p) => p.v == null).map((p) => p.id) };
}

// Hangi sütunlar avantajlı? Hepsi eşitse kimse vurgulanmaz.
export function best(values, dir = 'max') {
  const known = values.filter((v) => v != null);
  if (known.length < 2) return values.map(() => false);
  const top = dir === 'max' ? Math.max(...known) : Math.min(...known);
  if (known.every((v) => v === top)) return values.map(() => false);
  return values.map((v) => v === top);
}

export const fmtRating = (r) => (r == null ? '–' : r.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }));
export const fmtCount = (n) => (n == null ? '–' : n.toLocaleString('tr-TR'));
export const fmtKm = (d) => (d == null ? null : d < 1 ? `${Math.max(10, Math.round(d * 100) * 10)} m` : `${d.toLocaleString('tr-TR', { maximumFractionDigits: d < 10 ? 1 : 0 })} km`);
export const parseNum = (s) => { const n = Number(String(s).trim().replace(',', '.')); return Number.isFinite(n) && n > 0 ? n : 0; };

/* ---------- otopark ---------- */
const fold = (t) => String(t ?? '').toLocaleLowerCase('tr').replace(/[çğıöşüâîû]/g, (c) => 'cgiosuaiu'['çğıöşüâîû'.indexOf(c)]).replace(/[’`´]/g, "'").replace(/\s+/g, ' ');
const NOT_CAR = /(aqua ?|aqa ?|aqva ?|su |luna ?|milli |cocuk |oyun |tema |hayvan |kent |sehir )park\w*/g;
const CAR = /oto ?park|car ?park|parking|to park|park (yer|alan|et|ed|yap|sorun|problem|sikinti|imkan|konusu|icin)|parki? (yok|var)|\bvale\b|\bvalet\b|(arac|araba|oto)\w*( \w+){0,3} park/;
// "sorun yok", "zor değil", "zorlanmadık": olumsuz kelime geçse de olumlu anlamdadır.
const FINE = /(sorun|problem|sikinti|dert|zorluk)\w*( \w+){0,2} (yok\w*|yasama(d|z)\w*|cekme(d|z)\w*|olma(d|z)\w*|degil\w*|cikma(d|z)\w*)|(sorun|problem|sikinti)s[iu]z\w*|zorlanma(d|z)\w*|(zor|uzak|dar|kucuk|pahali|kotu) degil\w*|(no|any|without) (problem|issue|trouble|difficult)\w*|(not|never) (a |an )?(problem|issue|hard|difficult)\w*/g;
const BAD = /\byok(tu|tur|mus|)\b|bulama|bulunm(uyor|az|adi|amakta)|bulmak (cok )?(zor|imkansiz)|degil|sorun|problem|sikinti|\bdert|\bzor|yetersiz|\bdar(\b|di|acik)|kucuk|\baz(\b|di)|\bkotu|pahali|\bdolu|\buzak|\bceza|cizil|carp|kalma(d|m|z)|imkansiz|rezalet|eksik|berbat|maalesef|ne yazik|\bno\b|\bnot\b|n't|difficult|\bhard\b|limited|expensive|\bsmall\b|\btight|impossible|\bfull\b|nightmare|lack|terrible|\bbad\b/;
const GOOD = /rahat|kolay|genis|\bvar(\b|di|dir)|mevcut|ucretsiz|guvenli|yeterli|\bbol\b|buyuk|bulunmakta|bulunuyor|sahip|ed(il)?eb[iı]l|yapab[iı]l|onunde|\biyi|guzel|harika|super|\bfree\b|easy|easily|available|ample|plenty|spacious|secure|private|\bgood|great|\bhas\b|\bhave\b/;
const say = (t) => { const ok = (t.match(FINE) ?? []).length > 0, rest = t.replace(FINE, ' '); return BAD.test(rest) ? 'bad' : ok || GOOD.test(rest) ? 'good' : null; };
// Bir yorumun otoparktan söz eden cümlesini bulur. Aynı cümledeki başka konular (kahvaltı, oda) sayılmaz.
export function parkTalk(text) {
  let good = null;
  for (const raw of String(text ?? '').split(/(?<=[.!?…])\s+|\n+/)) {
    const parts = fold(raw).split(/([,;:]|\b(?:ama|fakat|ancak|lakin|yalniz|but|however)\b)/);
    for (let i = 0; i < parts.length; i += 2) {
      const at = parts[i].replace(NOT_CAR, ' '); if (!CAR.test(at)) continue;
      const next = (parts[i + 2] ?? '').replace(NOT_CAR, ' '), turn = /[a-z]/.test(parts[i + 1] ?? '');
      let r = say(at);
      if (r === null && next) r = say(next);
      else if (r === 'good' && turn && /\byer|\bbul|arac|araba|park|\bdar\b|uzak|dolu|ucret|space|spot/.test(next) && say(next) === 'bad') r = 'bad';
      if (r === 'bad') return { state: 'bad', text: raw.trim() };
      if (r === 'good') good ??= { state: 'good', text: raw.trim() };
    }
  }
  return good;
}
// Yorumlarda tek olumsuz söz varsa kırmızı, yalnızca olumlu söz varsa yeşil. Yorumdan sonuç çıkmazsa Google'ın otopark alanı kullanılır.
export function parking(options, reviews) {
  let good = null;
  for (const r of reviews ?? []) {
    const t = parkTalk(r.originalText?.text ?? r.text?.text ?? r.text); if (!t) continue;
    const x = { ...t, src: 'review', by: r.authorAttribution?.displayName ?? r.author ?? 'Google kullanıcısı' };
    if (t.state === 'bad') return x; good ??= x;
  }
  if (good) return good;
  const o = options ?? {}, g = (text, state = 'good') => ({ state, src: 'google', text });
  if (o.freeParkingLot || o.freeGarageParking) return g('Ücretsiz otopark var');
  if (o.paidParkingLot || o.paidGarageParking) return g('Ücretli otopark var');
  if (o.valetParking) return g('Vale hizmeti var');
  if (o.freeStreetParking || o.paidStreetParking) return g(`Sokakta ${o.freeStreetParking ? 'ücretsiz' : 'ücretli'} park yeri var`);
  if (o.freeParkingLot === false && o.paidParkingLot === false) return g('Otopark yok', 'bad');
  return null;
}
// Yalnızca adında açıkça yetişkin oteli yazan oteller. "+16", "Adults Only" gibi.
export const adultOnly = (name) => /adults? ?(only|friendly|hotel)|only adults|\byetiskin|(^|[\s(-])\+ ?1[2-8]\b|\b1[2-8] ?\+/.test(fold(name));

// Başka cihazdan yapıştırılan taşıma kodu: yalnızca beklenen biçimdeki veri alınır.
export function readMove(x) {
  const id = (v) => typeof v === 'string' && /^[\w-]{10,300}$/.test(v), arr = (v) => (Array.isArray(v) ? v : []), str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : '');
  const ent = (v, f) => Object.fromEntries(Object.entries(v && typeof v === 'object' ? v : {}).filter(([k]) => id(k)).map(([k, y]) => [k, f(y)]).filter(([, y]) => y));
  const mark = (y) => (['good', 'bad'].includes(y) ? y : null);
  return {
    lists: arr(x?.lists).filter((l) => str(l?.name, 40)).map((l) => ({ name: str(l.name, 40), ids: arr(l.ids).filter(id) })), compare: arr(x?.compare).filter(id),
    recents: arr(x?.recents).filter((q) => str(q?.label, 80)).map((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => typeof v === 'string'))),
    questions: arr(x?.questions).map((q) => str(q, 80)).filter(Boolean), park: ent(x?.park, mark), kid: ent(x?.kid, mark),
    ask: ent(x?.ask, (y) => (y && typeof y === 'object' ? { a: Object.fromEntries(Object.entries(y.a ?? {}).filter(([, v]) => v === 0 || v === 1)), note: str(y.note, 500) } : null)),
  };
}
