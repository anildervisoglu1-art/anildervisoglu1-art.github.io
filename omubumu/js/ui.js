import { drawInto, db } from './data.js';
import { settings } from './store.js';
export const $ = (s, r = document) => r.querySelector(s);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const nf = n => Number(n).toLocaleString('tr-TR');
const P = {
  inf: 'M7 8c-5 0-5 8 0 8 4 0 6-8 10-8 5 0 5 8 0 8-4 0-6-8-10-8z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', mix: 'M4 7h3c5 0 5 10 10 10h3M4 17h3c2 0 3-1.5 4-3M14 9c1-1.3 2-2 3-2h3M18 4l3 3-3 3M18 14l3 3-3 3',
  cup: 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3.5 5M17 6h3c0 4-1 5-3.5 5M12 15v4M8 20h8', crown: 'M4 18h16M4 15l-1-8 5 4 4-6 4 6 5-4-1 8z', duo: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 19c0-7 12-7 12 0M16 5.5a3 3 0 0 1 0 5.5M17.5 14c2.3.7 3.5 2.3 3.5 5',
  bolt: 'M13 3L5 14h6l-1 7 8-11h-6z', scale: 'M12 4v16M8 20h8M5 7h14M5 7l-3 7h6zM19 7l-3 7h6z', swirl: 'M12 12c0-2 3-2 3 .5 0 4-7 4-7-.5 0-6 11-6 11 .5 0 8-15 8-15-.5 0-4 2-7 5-8', tape: 'M3 6h18v12H3zM8 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM16 13.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 13.5h8M7 18l1.5-2h7l1.5 2',
  pen: 'M4 20l1-5L16 4l4 4L9 19zM13 7l4 4', sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', crowd: 'M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 19c0-7 12-7 12 0M4.5 12a2 2 0 1 0 0-4M2 17c0-2 1-3 2.5-3.5M19.5 12a2 2 0 1 1 0-4M22 17c0-2-1-3-2.5-3.5',
  back: 'M15 5l-7 7 7 7', x: 'M6 6l12 12M18 6L6 18', gear: 'M4 7h9M17 7h3M15 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM4 17h3M11 17h9M9 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', undo: 'M8 5L4 9l4 4M4 9h10a5 5 0 0 1 0 10h-4', swap: 'M4 8h14l-3-3M20 16H6l3 3', fire: 'M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-3.5 2-4.5 0 2 1 3 2 3 1.5-3 .5-6 2-9.5z',
  play: 'M7 4l13 8-13 8z', heart: 'M12 20C4 14 3 10 4.5 7.5 6.5 4.5 10.5 5 12 8c1.5-3 5.5-3.5 7.5-.5C21 10 20 14 12 20z', check: 'M5 12l5 5 9-11', next: 'M9 5l7 7-7 7', search: 'M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L21 21', share: 'M12 15V4M8 7l4-4 4 4M5 12v8h14v-8', home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
};
export const icon = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${P[n] || ''}"/></svg>`;

let hue = {};
export const tone = it => { const k = it.sub || 'x'; return hue[k] ??= [...k].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7) % 6; };
/** Görsel ya da düzgün alternatif gösterim. w: çizim genişliği */
export function pic(it, w) {
  const d = document.createElement('div'); d.className = 'pic';
  const alt = () => {
    d.className = 'pic alt t' + tone(it); d.replaceChildren(); const e = document.createElement('span');
    const flag = db.subs[it.sub]?.id.startsWith('ulke-') && /^[A-Z]{2}$/.test(it.country) && String.fromCodePoint(...[...it.country].map(c => 127397 + c.charCodeAt(0)));
    const s = it.emoji || flag || db.subs[it.sub]?.e; // simge yoksa (kişiler) adın baş harfleri
    if (s) e.textContent = s; else { e.className = 'harf'; e.textContent = it.name.split(/\s+/).filter(w => /\p{L}/u.test(w)).map(w => w[0]).filter((_, i, l) => i === 0 || i === l.length - 1).join('').toLocaleUpperCase('tr') || '?'; }
    d.append(e);
  };
  if (it.img?.url) { const i = new Image(); i.alt = ''; i.onerror = alt; i.src = it.img.url; d.append(i); }
  else if (it.img) { const c = document.createElement('canvas'); d.append(c); drawInto(c, it, w).then(() => d.classList.add('ok')).catch(alt); }
  else alt();
  return d;
}
/** innerHTML ile basılan [data-pic] yer tutucularını doldurur; ekrana yaklaşınca yüklenir */
const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); const it = db.byId.get(e.target.dataset.pic); it && e.target.replaceChildren(pic(it, 180)); } }, { rootMargin: '300px' });
export function fillPics(r) { r.querySelectorAll('[data-pic]').forEach(e => io.observe(e)); }

let ac;
const tones = { sec: [[520, 0, .07], [780, .05, .09]], tur: [[392, 0, .1], [523, .1, .1], [659, .2, .16]], son: [[523, 0, .12], [659, .12, .12], [784, .24, .12], [1046, .36, .3]], yok: [[180, 0, .18]], tik: [[900, 0, .03]] };
export function sound(n) {
  if (settings.sound) try { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); for (const [f, t, d] of tones[n]) { const o = ac.createOscillator(), g = ac.createGain(), s = ac.currentTime + t; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.13, s + .01); g.gain.exponentialRampToValueAtTime(.0001, s + d); o.connect(g).connect(ac.destination); o.start(s); o.stop(s + d + .02); } } catch { /* ses yok */ }
  if (settings.vibrate && n !== 'tik') navigator.vibrate?.(n === 'son' ? [30, 40, 60] : n === 'yok' ? 60 : 14);
}
let tt; export function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), 2600); }
export async function share(text) {
  try { if (navigator.share && matchMedia('(pointer:coarse)').matches) { await navigator.share({ text }); return; } } catch (e) { if (e.name === 'AbortError') return; }
  await copy(text);
}
export async function copy(text) {
  try { await navigator.clipboard.writeText(text); toast('Kopyalandı'); }
  catch { sheetBox('Kopyala', `<p>Metni seçip kopyala:</p><textarea id="kopya" rows="6" readonly>${esc(text)}</textarea>`); $('#kopya').select(); }
}
let lastFocus;
export function sheetBox(title, html, onOpen) {
  const d = $('#sheet'); lastFocus = document.activeElement;
  d.innerHTML = `<div class="box"><header><h2>${esc(title)}</h2><button class="ib" data-close aria-label="Kapat">${icon('x')}</button></header><div class="in">${html}</div></div>`;
  d.onclick = e => { if (e.target === d || e.target.closest('[data-close]')) closeSheet(); };
  if (!d.open) d.showModal(); fillPics(d); onOpen?.(d); return d;
}
/** Kapanınca bir kez çağrılır; pencere yeniden açıldıysa önceki kapanışın gecikmiş olayını yok sayar */
export function onClose(d, cb) { d.addEventListener('close', function f() { if (d.open) return; d.removeEventListener('close', f); cb(); }); }
export function closeSheet() { const d = $('#sheet'); if (d.open) d.close(); lastFocus?.focus?.(); }
/** alert/confirm yerine sayfa içi onay */
export const ask = (title, text, yes, no = 'Vazgeç') => new Promise(ok => { let v = false; const d = sheetBox(title, `<p>${esc(text)}</p><div class="row"><button class="btn" data-close>${esc(no)}</button><button class="btn a" id="evet">${esc(yes)}</button></div>`); $('#evet').onclick = () => { v = true; closeSheet(); }; onClose(d, () => ok(v)); });
