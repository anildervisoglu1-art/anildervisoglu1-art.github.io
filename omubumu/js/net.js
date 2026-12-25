// Topluluk oyları: yalnız gerçek sunucu bağlıysa. Bağlı değilse hiçbir yüzde gösterilmez.
import { pairKey } from './engine.js';
const Q = 'omubumu.v1.kuyruk';
let base = null; export let online = false; export const MIN_VOTES = 5;
const me = () => { try { let v = localStorage.getItem('omubumu.v1.kimlik'); if (!v) localStorage.setItem('omubumu.v1.kimlik', v = crypto.randomUUID()); return v; } catch { return 'gecici-' + Math.random().toString(36).slice(2, 12); } };
const queue = () => { try { return JSON.parse(localStorage.getItem(Q)) || []; } catch { return []; } };
const setQueue = q => { try { localStorage.setItem(Q, JSON.stringify(q.slice(-500))); } catch { /* yer yok */ } };
export async function connect() {
  try { const c = await (await fetch('data/config.json')).json(); base = (c.api || '').replace(/\/$/, ''); if (!base && !c.ayniSunucu) return false; const r = await fetch(base + '/api/saglik', { signal: AbortSignal.timeout(6000) }); online = r.ok && (await r.json()).tamam === true; } catch { online = false; }
  if (online) flush(); return online;
}
export const apiBase = () => base || '';
async function post(v) { const r = await fetch(base + '/api/oy', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...v, kim: me() }), signal: AbortSignal.timeout(6000) }); if (r.status >= 500 || r.status === 429) throw new Error('sunucu'); return r.ok ? r.json() : null; }
export async function flush() { const q = queue(); while (q.length) { try { await post(q[0]); q.shift(); setQueue(q); } catch { return; } } }
/** Oy verir; {a,b} gerçek oy sayılarını ya da null döndürür */
export async function vote(win, lose) {
  const v = { a: win.id, b: lose.id };
  if (!online) { setQueue([...queue(), v]); return null; }
  try { const r = await post(v); return r && { win: r.a, lose: r.b }; } catch { setQueue([...queue(), v]); return null; }
}
export async function popular() { if (!online) return []; try { return await (await fetch(base + '/api/populer')).json(); } catch { return []; } }
export { pairKey };
