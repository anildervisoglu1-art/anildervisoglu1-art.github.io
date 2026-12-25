// Kalıcı veri. localStorage yoksa (gizli sekme vb.) bellekte çalışır.
import { eloUpdate, pairKey } from './engine.js';
const K = 'omubumu.v1', mem = {};
const read = k => { try { return JSON.parse(localStorage.getItem(K + '.' + k)); } catch { return mem[k] ?? null; } };
const timers = {};
export let persistent = true;
function write(k, v, now) {
  mem[k] = v; clearTimeout(timers[k]);
  const go = () => { try { localStorage.setItem(K + '.' + k, JSON.stringify(v)); } catch { persistent = false; } };
  now ? go() : (timers[k] = setTimeout(go, 250));
}
export const settings = Object.assign({ theme: 'dark', sound: true, vibrate: true, layout: 'auto', cats: [] }, read('settings'));
export const saveSettings = () => write('settings', settings, true);

const blank = () => ({ total: 0, elo: {}, prefs: {}, hard: {}, recent: [], hist: [], champs: [], friends: [], reigns: [], daily: {}, tours: [], best: {} });
export const data = Object.assign(blank(), read('data'));
const seenArr = read('seen') || [];
export const seen = new Set(seenArr);
export function save(now) {
  write('data', data, now);
  if (seen.size > 12000) { const a = [...seen].slice(-9000); seen.clear(); a.forEach(x => seen.add(x)); }
  write('seen', [...seen], now);
}
addEventListener('pagehide', () => save(true));
addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') save(true); });

export const memory = () => ({ seen, recent: data.recent, prefs: data.prefs, hard: data.hard, elo: data.elo });
/** Tek bir seçimi kaydeder; geri alınabilmesi için önceki durumu döndürür */
export function record({ win, lose, mode, ms, rel, hard, rank = true }) {
  const ea = data.elo[win.id], eb = data.elo[lose.id];
  const undo = { ea: ea && ea.slice(), eb: eb && eb.slice(), win, lose, rel, hard, rank };
  if (rank) {
    const a = data.elo[win.id] || [1000, 0, 0], b = data.elo[lose.id] || [1000, 0, 0];
    const [x, y] = eloUpdate(a[0], b[0], a[1], b[1]);
    data.elo[win.id] = [Math.round(x * 10) / 10, a[1] + 1, a[2] + 1]; data.elo[lose.id] = [Math.round(y * 10) / 10, b[1] + 1, b[2]];
    data.prefs[win.main] = (data.prefs[win.main] || 0) + 1;
  }
  if (hard && rel) data.hard[rel] = (data.hard[rel] || 0) + 1;
  data.total++;
  data.hist.push([win.id, lose.id, Date.now(), mode, Math.round(ms || 0), hard ? 1 : 0]);
  if (data.hist.length > 3000) data.hist.splice(0, 500);
  save(); return undo;
}
export function unrecord(u) {
  if (u.rank) {
    for (const [it, e] of [[u.win, u.ea], [u.lose, u.eb]]) e ? (data.elo[it.id] = e) : delete data.elo[it.id];
    data.prefs[u.win.main] = Math.max(0, (data.prefs[u.win.main] || 1) - 1);
  }
  if (u.hard && u.rel) data.hard[u.rel] = Math.max(0, (data.hard[u.rel] || 1) - 1);
  data.total--; data.hist.pop(); save();
}
export function markHard(rel) { data.hard[rel] = (data.hard[rel] || 0) + 1; save(); }
export function reset() { Object.keys(data).forEach(k => delete data[k]); Object.assign(data, blank()); seen.clear(); save(true); try { localStorage.removeItem(K + '.kuyruk'); localStorage.removeItem(K + '.kimlik'); } catch { /* */ } }
export function exportAll() { return JSON.stringify({ v: 1, data, seen: [...seen], settings }); }
export function importAll(t) { 
  const o = JSON.parse(t), D = o?.data, bad = () => { throw new Error('Bu metin geçerli bir O mu, bu mu? yedeği değil.'); }, N = Number, S = x => String(x ?? '').slice(0, 80), obj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {}), arr = x => (Array.isArray(x) ? x : []);
  if (o?.v !== 1 || !D || typeof D.total !== 'number') bad();
  const nums = x => Object.fromEntries(Object.entries(obj(x)).filter(e => Number.isFinite(e[1])));
  // Önce bütünüyle doğrula, sonra değiştir: bozuk yedek eldeki veriyi silmesin
  const d = { total: N(D.total), prefs: nums(D.prefs), hard: nums(D.hard), recent: arr(D.recent).map(S), best: { hizli: nums(D.best?.hizli) },
    elo: Object.fromEntries(Object.entries(obj(D.elo)).filter(e => arr(e[1]).length === 3 && e[1].every(Number.isFinite))),
    hist: arr(D.hist).filter(h => arr(h).length >= 4).map(h => [S(h[0]), S(h[1]), N(h[2]) || 0, S(h[3]), N(h[4]) || 0, h[5] ? 1 : 0]),
    champs: arr(D.champs).map(c => ({ id: S(c?.id), name: S(c?.name), size: N(c?.size) || 0, title: S(c?.title), t: N(c?.t) || 0 })),
    friends: arr(D.friends).filter(f => arr(f?.names).length === 2).map(f => ({ names: f.names.map(S), pct: N(f.pct) || 0, n: N(f.n) || 0, t: N(f.t) || 0 })),
    reigns: arr(D.reigns).map(r => ({ id: S(r?.id), run: N(r?.run) || 0, t: N(r?.t) || 0 })),
    daily: Object.fromEntries(Object.entries(obj(D.daily)).filter(e => /^\d{4}-\d\d-\d\d$/.test(e[0]) && arr(e[1]).every(Array.isArray))),
    tours: arr(D.tours).filter(t => Array.isArray(t?.names)).map(t => ({ title: S(t.title), names: t.names.map(S) })) }, sn = arr(o.seen).filter(x => typeof x === 'string');
  reset(); Object.assign(data, d); sn.forEach(x => seen.add(x)); const st = obj(o.settings); for (const k of ['sound', 'vibrate']) if (typeof st[k] === 'boolean') settings[k] = st[k]; if (['auto', 'yan', 'ust'].includes(st.layout)) settings.layout = st.layout; if (['dark', 'light'].includes(st.theme)) settings.theme = st.theme; saveSettings(); save(true);
}
export { pairKey };

// Yönetim panelindeki değişiklikler (yerel): IndexedDB, çünkü görsel içerebilir
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('omubumu', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
export async function kvGet(k) { try { const d = await idb(); return await new Promise((ok, no) => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } catch { return mem['kv' + k]; } }
export async function kvSet(k, v) { mem['kv' + k] = v; const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); }
