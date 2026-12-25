// Eşleştirme motoru. Arayüzden bağımsızdır; Node testleri de bu dosyayı kullanır.
export const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

export function rng(seed) { // mulberry32: günün soruları gibi tekrarlanabilir sıralar için
  let t = seed >>> 0;
  return () => { t = (t + 0x6d2b79f5) | 0; let r = Math.imul(t ^ (t >>> 15), 1 | t); r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r; return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
}
export function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

const plain = s => String(s).toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
export const norm = s => plain(s).replace(/[^\p{L}\p{N}+#]+/gu, ' ').trim() || String(s).trim();
// "Baklava" ile "Fıstıklı baklava" gibi biri diğerini içeren adlar iyi soru olmaz
export function overlaps(a, b) { const x = ' ' + norm(a.name) + ' ', y = ' ' + norm(b.name) + ' '; return x.includes(y) || y.includes(x); }

export function eloUpdate(ra, rb, na, nb) { // a kazandı
  const e = 1 / (1 + 10 ** ((rb - ra) / 400)), k = n => (n < 8 ? 40 : n < 20 ? 28 : 18);
  return [ra + k(na) * (1 - e), rb - k(nb) * (1 - e)];
}

function weighted(list, w, rnd) {
  let sum = 0; const ws = list.map(x => { const v = Math.max(0, w(x)); sum += v; return v; });
  if (!sum) return list[Math.floor(rnd() * list.length)];
  let r = rnd() * sum;
  for (let i = 0; i < list.length; i++) if ((r -= ws[i]) <= 0) return list[i];
  return list[list.length - 1];
}

export class Matcher {
  /** memory: {seen:Set, recent:[id], prefs:{main:n}, hard:{rel:n}, elo:{id:[puan,maç]}} (kalıcı hafıza, dışarıdan gelir) */
  constructor(items, subs, memory = {}, rnd = Math.random) {
    this.items = items; this.subs = subs; this.rnd = rnd;
    this.m = { seen: new Set(), recent: [], prefs: {}, hard: {}, elo: {}, ...memory };
    this.used = new Set(); this.lastMains = []; this.lastRels = []; this.bal = 0; this.index();
  }
  index() {
    this.byRel = new Map(); this.byMain = new Map();
    for (const it of this.items) {
      const s = this.subs[it.sub]; if (!s) continue;
      const rk = it.main + '/' + s.rel;
      if (!this.byRel.has(rk)) this.byRel.set(rk, []);
      this.byRel.get(rk).push(it);
      if (!this.byMain.has(it.main)) this.byMain.set(it.main, new Set());
      this.byMain.get(it.main).add(rk);
    }
    for (const [k, l] of this.byRel) if (l.length < 2) { this.byRel.delete(k); this.byMain.get(l[0].main).delete(k); }
    for (const [k, s] of this.byMain) if (!s.size) this.byMain.delete(k);
  }
  relOf(it) { return it.main + '/' + this.subs[it.sub].rel; }

  score(a, b, o = {}) {
    let s = -Math.abs(a.pop - b.pop) / (o.hard ? 9 : 13);
    if (Math.abs(a.pop - b.pop) > 30) s -= 2.5;
    if (a.sub === b.sub) s += 1.2;
    if (!!a.img === !!b.img) s += 1.8; else if (a.img && !b.emoji) s -= 0.8;
    if (a.era && b.era) s -= Math.min(1, Math.abs(a.era - b.era) / 60);
    const ea = this.m.elo[a.id], eb = this.m.elo[b.id];
    if (ea && eb) s += (o.hard ? 2.4 : 0.8) * (1 - Math.min(1, Math.abs(ea[0] - eb[0]) / 160));
    if (o.hard) s += (a.pop + b.pop) / 80;
    const r = this.recentPos(b.id); if (r) s -= 4 * r;
    return s;
  }
  recentPos(id) { const n = this.m.recent.length, i = this.m.recent.lastIndexOf(id); return i < 0 ? 0 : Math.max(0, 1 - (n - i) / 160); }

  /** Aynı veya ilişkili alt kategoriden yeni bir ikili. o: {hard, anchor, exclude:Set, mainRotate} */
  next(o = {}) {
    for (let tryNo = 0; tryNo < 30; tryNo++) {
      const p = o.anchor ? this.against(o.anchor, o, tryNo > 6) : this.fresh(o, tryNo > 22);
      if (p) return this.commit(p);
      if (o.anchor && tryNo > 8) return null;
    }
    return null;
  }
  fresh(o, relax) {
    const mains = [...this.byMain.keys()]; if (!mains.length) return null;
    const main = weighted(mains, m => {
      const i = this.lastMains.lastIndexOf(m), gap = i < 0 ? 99 : this.lastMains.length - i;
      const need = Math.min(mains.length - 1, 6);
      return (1 + Math.min(1.5, (this.m.prefs[m] || 0) / 12)) * (gap <= need ? 0.04 * gap : 1) * Math.sqrt(this.byMain.get(m).size);
    }, this.rnd);
    const rel = weighted([...this.byMain.get(main)], k => {
      const i = this.lastRels.lastIndexOf(k), gap = i < 0 ? 99 : this.lastRels.length - i;
      return this.byRel.get(k).length ** 0.6 * (1 + Math.min(2, (this.m.hard[k] || 0) * 0.35)) * (gap <= 3 ? 0.15 * gap : 1);
    }, this.rnd);
    const pool = this.byRel.get(rel);
    const a = weighted(pool, x => (this.used.has(x.id) ? 0.02 : 1) * (x.img ? 1 : x.emoji ? 0.7 : 0.22) * (o.hard ? x.pop ** 1.6 : 12 + x.pop) * (1 - 0.95 * this.recentPos(x.id)), this.rnd);
    return this.against(a, { ...o, pool }, relax);
  }
  against(a, o, relax) {
    let pool = o.pool || this.byRel.get(this.relOf(a)) || []; const pair = a.tags?.find(t => /^çift\d/.test(t)); if (pair) { pool = pool.filter(x => x.tags?.includes(pair)); relax = relax || this.rnd() < .1; } let best = null, bs = -1e9;
    const n = Math.min(pool.length, 70), off = Math.floor(this.rnd() * pool.length);
    for (let i = 0; i < n; i++) {
      const b = pool[(off + i) % pool.length];
      if (b.id === a.id || o.exclude?.has(b.id) || overlaps(a, b)) continue;
      if (!relax && this.m.seen.has(pairKey(a.id, b.id))) continue;
      const s = this.score(a, b, o) + (this.used.has(b.id) ? -3 : 0) - 1.4 * Math.log(-Math.log(this.rnd() * 0.998 + 0.001));
      if (s > bs) { bs = s; best = b; }
    }
    return best && [a, best];
  }
  /** Kaos modu: yalnız burada farklı ana kategoriler karşılaşır */
  cross(ok = () => true) {
    const mains = [...this.byMain.keys()]; if (mains.length < 2) return this.next();
    for (let t = 0; t < 60; t++) {
      const m1 = weighted(mains, m => (this.lastMains.slice(-6).includes(m) ? 0.1 : 1), this.rnd), m2 = weighted(mains, m => (m === m1 ? 0 : this.lastMains.slice(-6).includes(m) ? 0.1 : 1), this.rnd);
      if (m1 === m2) continue;
      const pick = m => { const r = [...this.byMain.get(m)], l = this.byRel.get(r[Math.floor(this.rnd() * r.length)]).filter(x => ok(x) && !this.used.has(x.id)); return l.length ? weighted(l, x => x.pop ** 2, this.rnd) : null; };
      const a = pick(m1), b = pick(m2);
      if (!a || !b || Math.abs(a.pop - b.pop) > 30 || overlaps(a, b) || this.m.seen.has(pairKey(a.id, b.id)) || (t < 40 && !!a.img !== !!b.img)) continue;
      return this.commit([a, b]);
    }
    return null;
  }
  commit([a, b]) {
    // Güçlü seçenek hep aynı tarafta kalmasın
    const strong = a.pop >= b.pop ? a : b, weak = strong === a ? b : a;
    const left = this.rnd() < 0.5 - this.bal * 0.18; this.bal = Math.max(-2, Math.min(2, this.bal + (left ? 1 : -1)));
    this.note(a, b);
    return left ? [strong, weak] : [weak, strong];
  }
  note(a, b) {
    this.m.seen.add(pairKey(a.id, b.id));
    for (const x of [a, b]) { this.used.add(x.id); this.m.recent.push(x.id); }
    if (this.m.recent.length > 400) this.m.recent.splice(0, this.m.recent.length - 300);
    if (this.used.size > this.items.length * 0.7) this.used.clear();
    this.lastMains.push(a.main); this.lastRels.push(this.relOf(a));
    if (this.lastMains.length > 40) { this.lastMains.shift(); this.lastRels.shift(); }
  }
}

/** Turnuva: seri başı yerleşimi (güçlüler erken karşılaşmasın), tek maç eleme */
export class Bracket {
  constructor(entries) { this.size = entries.length; this.rounds = [entries.slice()]; this.r = 0; this.i = 0; this.rounds.push([]); this.log = []; }
  static seed(items, n, rnd = Math.random) {
    const chosen = items.slice().sort((a, b) => b.pop - a.pop), order = [0];
    while (order.length < n) { const s = order.length * 2 - 1; order.splice(0, order.length, ...order.flatMap(x => [x, s - x])); }
    const out = order.map(k => chosen[k]);
    for (let k = 0; k < n; k += 2) if (rnd() < 0.5) [out[k], out[k + 1]] = [out[k + 1], out[k]]; // sağ-sol dengesi
    return out;
  }
  get match() { const c = this.rounds[this.r]; return c.length > 1 ? [c[this.i * 2], c[this.i * 2 + 1]] : null; }
  get left() { return this.rounds[this.r].length / 2; }
  get champion() { const l = this.rounds[this.r]; return l.length === 1 ? l[0] : null; }
  win(it) {
    this.log.push([this.r, this.i]); this.rounds[this.r + 1][this.i] = it; this.i++;
    if (this.i * 2 >= this.rounds[this.r].length) { this.r++; this.i = 0; if (this.rounds[this.r].length > 1) this.rounds.push([]); return true; }
    return false;
  }
  undo() { const l = this.log.pop(); if (!l) return false; [this.r, this.i] = l; this.rounds.length = this.r + 2; this.rounds[this.r + 1] ||= []; this.rounds[this.r + 1].length = this.i; return true; }
  static roundName(n) { return { 2: 'Final', 4: 'Yarı final', 8: 'Çeyrek final', 16: 'Son 16', 32: 'Son 32', 64: 'Son 64' }[n] || 'Tur'; }
}
/** Turnuva havuzu: popüler ama her seferinde değişen n öğe, tercihen hepsi fotoğraflı */
export function tournamentPool(items, n, rnd = Math.random) {
  const names = new Set(), out = [], rest = [], l = items.slice();
  const w = x => (10 + x.pop) ** 1.7 * (x.img ? 9 : 1);
  while (out.length < n && l.length) { const x = weighted(l, w, rnd); l.splice(l.indexOf(x), 1); const k = norm(x.name); if (!names.has(k) && !out.some(o => overlaps(o, x))) { names.add(k); out.push(x); } else rest.push(x); }
  return out.concat(rest.slice(0, n - out.length)); // benzer adlılar yalnız havuz yetmezse
}

/** Türkçe soru eki: "İskender mi", "Lahmacun mu", "Ferrari F40 mı" */
export function soruEki(name) {
  const t = name.replace(/\([^)]*\)/g, ' ').trim().toLocaleLowerCase('tr'), num = t.match(/(\d+)\D{0,2}$/);
  if (num) {
    const n = num[1], tens = { 1: 'mu', 2: 'mi', 3: 'mu', 4: 'mı', 5: 'mi', 6: 'mı', 7: 'mi', 8: 'mi', 9: 'mı' };
    if (/000$/.test(n)) return 'mi'; if (/00$/.test(n)) return 'mü'; if (/^0+$/.test(n)) return 'mı'; if (/0$/.test(n)) return tens[n.at(-2)];
    return { 1: 'mi', 2: 'mi', 3: 'mü', 4: 'mü', 5: 'mi', 6: 'mı', 7: 'mi', 8: 'mi', 9: 'mu' }[n.at(-1)];
  }
  const r = t.match(/ (ı{2,3}|ı?v|vı{1,3}|ıx)$/); if (r) return { 'ıı': 'mi', 'ııı': 'mü', 'ıv': 'mü', v: 'mi', 'vı': 'mı', 'vıı': 'mi', 'vııı': 'mi', 'ıx': 'mu' }[r[1]]; // Roma rakamı
  if (/(^|[\s-])[^\saeıioöuü\d]{1,3}$/.test(t)) return /[hk]$/.test(t) ? 'mı' : 'mi'; // kısaltmalar harf harf okunur: BMW, GT-R
  if (/(^|[^a-zçğışöü])(sky|fly|my)$/.test(t)) return 'mı';
  if (/[^aâeıiîoöuûüáàãéèêíóôú\s]y$/.test(t)) return 'mi'; // yabancı adlarda sondaki "y" i okunur: Snoopy, Anthony
  const v = [...t.normalize('NFC')].reverse().find(c => 'aâeıiîoöuûüáàãéèêíóôú'.includes(c));
  return 'aâıáàã'.includes(v) ? 'mı' : 'oóôuûú'.includes(v) ? 'mu' : 'öü'.includes(v) ? 'mü' : 'mi';
}
export const omuBumu = (a, b) => `${a.name} ${soruEki(a.name)}? ${b.name} ${soruEki(b.name)}?`;
