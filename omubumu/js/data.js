// İçerik yükleme: data/manifest.json + data/m/<ana>.json + (varsa) data/ek.json + bu cihazdaki yönetim değişiklikleri
import { kvGet } from './store.js';
export const db = { groups: [], mains: {}, subs: {}, items: [], byId: new Map(), sheets: {}, ver: '' };
const get = async u => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' ' + r.status); return r.json(); };

export async function load(onProgress) {
  const m = await get('data/manifest.json');
  db.ver = m.ver; db.groups = m.groups; db.count = m.count;
  for (const x of m.mains) db.mains[x.id] = { ...x, subs: [] };
  for (const s of m.subs) { db.subs[s.id] = s; db.mains[s.main].subs.push(s.id); }
  let n = 0; const list = [];
  await Promise.all(m.mains.map(async (x, k) => {
    const c = await get(`data/m/${x.id}.json?v=${m.ver}`); const l = [];
    for (const [slug, name, si, pop, country, era, tags, emoji, sheet, cell, not, tam] of c.items)
      l.push({ id: x.id + '/' + slug, name, main: x.id, sub: c.subs[si], pop, pop0: pop, country, era: era || null, tags: tags ? tags.split(',') : [], emoji, img: sheet ? { s: sheet, i: cell } : null, ...(not && { not }), ...(tam && { tam }) });
    list[k] = l; onProgress?.(++n / m.mains.length);
  }));
  db.items = list.flat();
  let ek = null; if (m.ek) try { ek = await get('data/ek.json?v=' + m.ver); } catch { /* ek paket yok */ }
  if (ek) apply(ek);
  const local = await kvGet('ek'); if (local) apply(local);
  reindex(); return db;
}
/** Ek paket: {mains:[], subs:[], items:[], edit:{id:{…}}, del:[id]} */
export function apply(p) {
  for (const x of p.mains || []) if (!db.mains[x.id]) db.mains[x.id] = { layout: 'dikey', group: 'Yaşam', ...x, subs: [], ek: 1 };
  for (const s of p.subs || []) if (db.mains[s.main]) { if (!db.subs[s.id]) db.mains[s.main].subs.push(s.id); db.subs[s.id] = { rel: s.id, q: 'Hangisini seçersin?', ...s, ek: 1 }; }
  const have = new Map(db.items.map((x, i) => [x.id, i]));
  for (const x of p.items || []) { if (!db.subs[x.sub]) continue; const it = { pop: 50, country: '', era: null, tags: [], emoji: '', img: null, ...x, main: db.subs[x.sub].main, ek: 1 }; have.has(x.id) ? (db.items[have.get(x.id)] = it) : db.items.push(it); }
  if (p.edit) for (const it of db.items) if (p.edit[it.id]) { Object.assign(it, p.edit[it.id]); if (db.subs[it.sub]) it.main = db.subs[it.sub].main; }
  if (p.del?.length) { const d = new Set(p.del); db.items = db.items.filter(x => !d.has(x.id)); }
}
export function reindex() { db.byId = new Map(db.items.map(x => [x.id, x])); for (const m of Object.values(db.mains)) m.n = 0; for (const s of Object.values(db.subs)) s.n = 0; for (const x of db.items) { db.mains[x.main].n++; db.subs[x.sub].n++; } }
export const relOf = it => it.main + '/' + db.subs[it.sub].rel;

// Görseller: 3×3 karoluk yapraklar. Bir yaprak aynı alt kategoriyi tuttuğundan sonraki sorular çoğunlukla hazırdır.
const sheets = new Map();
export function sheet(name) {
  if (!sheets.has(name)) {
    const p = new Promise((ok, no) => { const i = new Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => { sheets.delete(name); no(new Error('görsel ' + name)); }; i.src = 'g/' + name + '.webp'; });
    p.catch(() => {}); sheets.set(name, p);
    if (sheets.size > 16) sheets.delete(sheets.keys().next().value);
  } else { const p = sheets.get(name); sheets.delete(name); sheets.set(name, p); }
  return sheets.get(name);
}
export const preload = it => it?.img?.s && sheet(it.img.s).catch(() => {});
export async function drawInto(canvas, it, w) {
  const im = await sheet(it.img.s), tw = im.naturalWidth / 3, rows = im.naturalHeight / (tw * (it.img.s.startsWith('y') ? .75 : 1.25)), th = im.naturalHeight / Math.round(rows);
  const sc = w ? Math.min(1, w / tw) : 1; canvas.width = Math.round(tw * sc); canvas.height = Math.round(th * sc);
  const k = it.tam ? 3 : 0; // yaprakta komşu karonun rengi kenara sızmasın
  canvas.getContext('2d').drawImage(im, (it.img.i % 3) * tw + k, Math.floor(it.img.i / 3) * th + k, tw - 2 * k, th - 2 * k, 0, 0, canvas.width, canvas.height);
  // logo ve başlık kartı kırpılmaz; çevresi kendi zemin rengiyle dolar
  if (it.tam) { const [r, g, b] = canvas.getContext('2d').getImageData(canvas.width >> 1, Math.round(canvas.height * .05), 1, 1).data, z = `rgb(${r},${g},${b})`; canvas.className = 'tam'; canvas.style.background = z; if (canvas.parentNode) canvas.parentNode.style.background = z; }
}
