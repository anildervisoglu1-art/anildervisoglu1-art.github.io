// Oyun modları. Her mod bir "yönetici" döndürür: next(), pick(), undo?(), result()
import { Matcher, Bracket, tournamentPool, rng, hash, omuBumu } from './engine.js';
import { db, relOf } from './data.js';
import { data, memory, save, seen } from './store.js';

const itemsOf = subs => { const s = new Set(subs); return subs?.length ? db.items.filter(x => s.has(x.sub)) : db.items; };
const NOPREF = new Set(['Hayal gücü']);
const ABSTRACT = x => NOPREF.has(db.mains[x.main].group);
// Alt kategoriler farklıysa türün ortak sorusu ("Hangi filmi izlersin?"), türler de farklıysa genel soru
const q = (a, b) => { const x = db.subs[a.sub], y = db.subs[b.sub]; return x === y || x.q === y.q ? x.q : x.t && x.t === y.t && x.mq && x.mq === y.mq ? x.mq : 'Hangisini seçersin?'; };
const label = (a, b) => (a.main !== b.main ? 'Karışık' : a.sub === b.sub ? db.subs[a.sub].name : db.mains[a.main].name);
const wrap = (p, extra) => p && { a: p[0], b: p[1], q: q(...p), label: label(...p), ...extra };

export const MODES = [
  { id: 'basit', name: 'O mu, bu mu?', icon: 'play', rule: 'Kategoriyi seç, karşındakine sor, cevabına dokun. Sonunda galip çıkar.', cats: 'one', main: true },
  { id: 'sonsuz', name: 'Sonsuz', icon: 'inf', rule: 'Bitmeyen sorular. İstediğin an bitir, özetini gör.', cats: 'many' },
  { id: 'kategori', name: 'Tek kategori', icon: 'grid', rule: 'Bir kategori seç, sonunda kişisel sıralaman çıksın.', cats: 'one', counts: [10, 20, 30] },
  { id: 'karisik', name: 'Karışık', icon: 'mix', rule: 'Her soru başka bir kategoriden gelir.', cats: 'many', counts: [15, 25, 40] },
  { id: 'turnuva', name: 'Turnuva', icon: 'cup', rule: 'Eleme usulü. Kaybeden gider, tek şampiyon kalır.', cats: 'one', sizes: [8, 16, 32, 64] },
  { id: 'taht', name: 'Tahtın sahibi', icon: 'crown', rule: 'Seçtiğin tahtta kalır, karşısına yeni rakip gelir. En çok 30 rakip.', cats: 'one' },
  { id: 'arkadas', name: 'Arkadaş uyumu', icon: 'duo', rule: 'Aynı soruları gizlice yanıtlayın, uyumunuz ortaya çıksın.', cats: 'many', counts: [10, 15, 20], names: true },
  { id: 'hizli', name: 'Hızlı karar', icon: 'bolt', rule: 'Süre dolarsa soru kaçar. Üç kaçırma oyunu bitirir.', cats: 'many', secs: [3, 5] },
  { id: 'zor', name: 'Zor kararlar', icon: 'scale', rule: '15 çetin ikilem. Soru değiştirmek yok.', cats: null },
  { id: 'kaos', name: 'Kaos', icon: 'swirl', rule: 'Elma ile armut. Her soruda kural da değişir.', cats: null },
  { id: 'nostalji', name: 'Nostalji', icon: 'tape', rule: 'Bir dönem seç, 20 soruda geçmişe dön.', cats: null, eras: true },
  { id: 'ozel', name: 'Kendi turnuvan', icon: 'pen', rule: 'Katılımcıları sen yaz, elemeyi arkadaşlarınla oyna.', cats: null, custom: true },
  { id: 'gunun', name: 'Günün 10 sorusu', icon: 'sun', rule: 'Herkese aynı 10 soru. Her gün yenilenir.', cats: null, noskip: true },
  { id: 'topluluk', name: 'Topluluk', icon: 'crowd', rule: 'Seç, gerçek oyuncuların ne dediğini gör.', cats: 'many' },
];
export const mode = id => MODES.find(m => m.id === id);

/** Kuyruklu standart akış; geri alınan soru kuyruğun başına döner */
function flow(gen, limit) {
  const queue = []; let n = 0;
  const fill = () => { while (queue.length < 3 && (!limit || n + queue.length < limit)) { const p = gen(n + queue.length); if (!p) break; queue.push(p); } };
  return {
    next() { fill(); const p = queue.shift(); if (!p) return null; n++; fill(); return { ...p, prog: limit ? [n, limit] : [n, 0] }; },
    peek: () => queue.slice(0, 2).flatMap(p => [p.a, p.b]),
    undo(cur) { if (cur) { queue.unshift(cur); n--; } }, // ekrandaki soru kuyruğa döner, bir önceki yeniden gösterilir
    skip() { n--; fill(); },
  };
}
const matcher = (items, o = {}) => new Matcher(items, o.subs || db.subs, o.fresh ? {} : memory(), o.rnd);

export function create(id, cfg) {
  const items = itemsOf(cfg.subs);
  if (id === 'sonsuz' || id === 'topluluk') { const m = matcher(items); return flow(() => wrap(m.next())); }
  if (id === 'kategori') { const m = matcher(items); return flow(() => wrap(m.next()), cfg.count); }
  if (id === 'karisik') {
    const m = matcher(items); let used = new Set();
    return flow(() => { let p, t = 0; const mains = m.byMain.size; if (used.size >= mains) used = new Set(); do p = m.next(); while (p && used.has(p[0].main) && ++t < 12); if (p) used.add(p[0].main); return wrap(p); }, cfg.count);
  }
  if (id === 'hizli') { const m = matcher(items); let miss = 0; const f = flow(() => wrap(m.next())); return { ...f, secs: cfg.secs, next: () => (miss >= 3 ? null : f.next()), timeout() { miss++; return miss; }, get miss() { return miss; } }; }
  if (id === 'zor') {
    const hardSubs = db.items.filter(x => /^zor/.test(x.main) || /^zor/.test(x.sub)), m1 = matcher(hardSubs), m2 = matcher(db.items.filter(x => x.pop >= 60 && !ABSTRACT(x)));
    return flow(n => wrap(n % 3 === 2 ? m2.next({ hard: true }) : m1.next({ hard: true }) || m2.next({ hard: true })), 15);
  }
  if (id === 'kaos') {
    const good = db.items.filter(x => x.pop >= 45 && !/^(zor|gunluk|bedava|iliski)-/.test(x.sub)), m = matcher(good);
    const twist = ['Birini sonsuza dek unutacaksın. Hangisi aklında kalsın?', 'Hangisi daha efsane?', 'Uzaylılara önce hangisini tanıtırsın?', 'Dünyayı hangisi kurtarır?', 'Arkadaşların senin için hangisini seçerdi?', 'Hangisi olmadan bir yıl daha zor geçer?', 'Hangisinin müzesini açarsın?', 'Hiç düşünmeden hangisini seçersin?', 'Hangisi seni daha iyi anlatır?', 'Hangisini herkese anlatırsın?'];
    let last = -1; return flow(() => { let t; do t = Math.floor(Math.random() * twist.length); while (t === last); last = t; return wrap(m.cross(), { q: twist[t], label: 'Kaos', norank: true }); }, 20);
  }
  if (id === 'nostalji') {
    const [lo, hi] = { hepsi: [1960, 2009], 70: [1960, 1979], 80: [1980, 1989], 90: [1990, 1999], 2000: [2000, 2009] }[cfg.era || 'hepsi'];
    const pool = db.items.filter(x => (x.era >= lo && x.era <= hi) || (cfg.era === 'hepsi' && /^(nostalji|cocukluk)/.test(x.main)));
    const m = matcher(pool); return flow(() => wrap(m.next()), 20);
  }
  if (id === 'gunun') return daily();
  if (id === 'arkadas') return friend(cfg, items);
  if (id === 'taht') return throne(items);
  if (id === 'turnuva') return tournament(Bracket.seed(tournamentPool(items, cfg.size), cfg.size));
  if (id === 'basit') {
    const ph = items.filter(x => x.img), t = tournament(Bracket.seed(tournamentPool(ph.length >= cfg.size ? ph : items, cfg.size), cfg.size)), all = cfg.size - 1; let n = 0; const nx = t.next, pk = t.pick, un = t.undo;
    return Object.assign(t, { next() { const p = nx(); return p && { ...p, q: omuBumu(p.a, p.b), alt: q(p.a, p.b), label: cfg.title, prog: [n + 1, all], roundStart: p.roundStart && n + 1 === all && all > 1 }; }, pick(w) { n++; pk(w); }, undo() { n--; un(); } });
  }
  if (id === 'ozel') return tournament(cfg.entries.slice().sort(() => Math.random() - .5), cfg.title);
}

export const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export function dailyPairs(day = today()) {
  // Fotoğraf durumu ve yerel değişiklikler sonucu etkilemesin diye yalın kopyalarla seçilir
  const m = matcher(db.items.filter(x => x.pop0 >= 60 && !x.ek).map(x => ({ id: x.id, name: x.name, main: x.main, sub: x.sub, pop: x.pop0, tags: x.tags })), { fresh: true, rnd: rng(hash('omubumu' + day)) }), out = [];
  while (out.length < 10) { const p = m.next(); if (!p) break; const q = p.map(x => db.byId.get(x.id)); if (q[0] && q[1]) out.push(wrap(q)); } return out;
}
function daily() { const day = today(), l = dailyPairs(day); return { ...flow(n => l[n], l.length), day }; }

function tournament(entries, title) {
  const b = new Bracket(entries);
  return {
    bracket: b, title,
    next() { const m = b.match; if (!m) return null; const n = b.rounds[b.r].length; return { a: m[0], b: m[1], q: title || (m[0].sub ? q(...m) : 'Hangisi turu geçer?'), label: Bracket.roundName(n), round: b.r, roundStart: b.i === 0, prog: [b.i + 1, n / 2], norank: !m[0].sub || !m[1].sub }; },
    pick(w) { b.win(w); }, undo() { b.undo(); },
    peek() { const c = b.rounds[b.r]; return c.slice(b.i * 2 + 2, b.i * 2 + 4); },
  };
}
function throne(items) {
  const flat = new Proxy({}, { get: (_, k) => (db.subs[k] ? { rel: 'taht' } : undefined) }), m = new Matcher(items, flat, { ...memory(), seen: new Set() });
  const met = new Set(); let king = null, run = 0, n = 0, cur = null, kings = []; const LIM = Math.min(30, items.length - 1), stack = [];
  return {
    get kings() { return king ? [...kings, { it: king, run }] : kings; },
    next() {
      if (n >= LIM) return null;
      const p = king ? m.next({ anchor: king, exclude: met }) : m.next({ hard: true }); if (!p) return null;
      n++; p.forEach(x => met.add(x.id)); cur = p; return wrap(p, { label: king ? `Tahtta: ${king.name}` : 'Taht boş', prog: [n, LIM], king, run, norel: true });
    },
    pick(w) { stack.push([king, run, kings.slice(), n]); if (king && w.id === king.id) run++; else { if (king) kings.push({ it: king, run }); king = w; run = 1; } },
    undo(c) { [king, run, kings, n] = stack.pop(); if (c) for (const x of [c.a, c.b]) if (x.id !== king?.id) met.delete(x.id); },
    peek: () => [],
  };
}

const code36 = id => hash(id).toString(36);
function friend(cfg, items) {
  let pairs;
  if (cfg.pairs) pairs = cfg.pairs; else { const m = matcher(items); pairs = []; while (pairs.length < cfg.count) { const p = m.next(); if (!p) break; pairs.push(wrap(p)); } }
  const A = [cfg.first ? cfg.first.slice() : [], []]; let who = cfg.first ? 1 : 0, handed = !!cfg.first;
  return {
    pairs, answers: A, names: cfg.names, remote: cfg.remote,
    next() {
      if (A[who].length >= pairs.length) { if (who === 1 || cfg.remote === 'send') return null; who = 1; }
      const i = A[who].length, p = pairs[i]; const pass = who === 1 && i === 0 && !handed; if (pass) handed = true;
      return { ...p, label: `${cfg.names[who]} seçiyor`, prog: [i + 1, pairs.length], pass: pass && cfg.names[1], norank: who === 1 && !cfg.first, who };
    },
    pick(w) { const i = A[who].length; A[who].push(w.id === pairs[i].a.id ? 0 : 1); },
    undo() { A[who].pop(); }, canUndo: () => A[who].length > 0,
    peek() { const p = pairs[A[who].length + 1]; return p ? [p.a, p.b] : []; },
    result() { const same = pairs.map((_, i) => A[0][i] === A[1][i]); return { same, pct: Math.round(same.filter(Boolean).length / pairs.length * 100) }; },
  };
}
export function friendCode(ctl) { return 'OB1-' + btoa(unescape(encodeURIComponent(JSON.stringify([ctl.names[0], ctl.pairs.map(p => [code36(p.a.id), code36(p.b.id)]), ctl.answers[0].join('')])))).replace(/=+$/, ''); }
export function readFriendCode(t) {
  const s = t.trim().match(/OB1-([A-Za-z0-9+/]+)/); if (!s) throw new Error('Kod tanınmadı. OB1- ile başlayan kodun tamamını yapıştır.');
  let j; try { j = JSON.parse(decodeURIComponent(escape(atob(s[1])))); } catch { throw new Error('Kod eksik ya da bozuk görünüyor.'); }
  if (!Array.isArray(j) || !Array.isArray(j[1]) || !j[1].every(Array.isArray) || !/^[01]+$/.test(j[2]) || j[2].length !== j[1].length) throw new Error('Kod eksik ya da bozuk görünüyor.');
  const by = new Map(db.items.map(x => [code36(x.id), x]));
  const pairs = j[1].map(([a, b]) => [by.get(a), by.get(b)]); if (!pairs.length || pairs.some(p => !p[0] || !p[1])) throw new Error('Bu kod oyunun başka bir sürümünden.');
  return { name: String(j[0]).slice(0, 20), pairs: pairs.map(p => wrap(p)), first: [...j[2]].map(Number) };
}
export { itemsOf, relOf, data, save, seen };
