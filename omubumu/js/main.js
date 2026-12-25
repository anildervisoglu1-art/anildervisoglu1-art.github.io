import { load, db, preload, reindex } from './data.js';
import { $, esc, nf, icon, pic, fillPics, sound, toast, share, copy, sheetBox, closeSheet, ask, onClose } from './ui.js';
import { settings, saveSettings, data, record, unrecord, markHard, save, seen, reset, exportAll, importAll, memory, persistent } from './store.js';
import { MODES, mode, create, itemsOf, today, friendCode, readFriendCode, dailyPairs } from './modes.js';
import { Matcher, Bracket, tournamentPool, norm } from './engine.js';
import * as net from './net.js';

const app = $('#app'), tabs = $('#tabs');
const sel = new Set(settings.cats); // seçili alt kategoriler; boş = hepsi
let G = null; // süren oyun
// Kapaklar ayrı küçük dosyalardır; ana ekran büyük yaprakları beklemez
const kap = o => `<div class="th">${o.kapak ? `<img src="k/${esc(o.kapak)}.webp" alt="" decoding="async" onerror="if(!this.dataset.t){this.dataset.t=1;setTimeout(()=>{this.src=this.src+'?2'},1500)}">` : ''}</div>`;
const th = it => `<div class="th" data-pic="${esc(it.id)}"></div>`;
const applyTheme = () => { document.documentElement.dataset.theme = settings.theme; $('meta[name=theme-color]').content = settings.theme === 'light' ? '#f3f2ee' : '#17191d'; };

function screen(html, { tab, dock } = {}) {
  G?.stop?.(); $('#toast').classList.remove('on'); document.body.className = dock ? 'duz' : ''; tabs.hidden = !tab;
  app.innerHTML = html; fillPics(app); scrollTo(0, 0);
  tabs.innerHTML = [['oyna', 'play', 'Oyna'], ['favoriler', 'heart', 'Favorilerim'], ['gecmis', 'crown', 'Karnem']].map(([id, i, n]) => `<button data-go="${id}" ${tab === id ? 'aria-current="page"' : ''}>${icon(i)}${n}</button>`).join('');
}
const top = (t, back) => `<header class="top">${back ? `<button class="ib" data-go="${back}" aria-label="Geri">${icon('back')}</button>` : ''}<h1>${esc(t)}</h1></header>`;
const go = { oyna: home, favoriler: favs, gecmis: record_, yonetim: admin };
const HASH = { oyna: '', favoriler: 'favoriler', gecmis: 'karne', yonetim: 'yonetim' };
function nav(id) { G = quit(); try { history.replaceState(history.state, '', HASH[id] ? '#' + HASH[id] : location.pathname + location.search); } catch { /* kum havuzu */ } if (id !== 'oyna') deep(); go[id](); }
const deep = () => { try { if (!history.state?.d) history.pushState({ d: 1 }, ''); } catch { /* kum havuzu */ } }; // telefonun geri tuşu uygulamadan çıkarmasın
addEventListener('popstate', () => { if ($('#sheet').open) { closeSheet(); return deep(); } if (G) { deep(); $('#cik')?.click(); } else if (tabs.hidden || !$('#cg')) home(); });
function quit() { G?.stop?.(); return null; }
document.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) return nav(b.dataset.go); const m = e.target.closest('[data-mode]'); if (m) setup(m.dataset.mode); });

/* ---------- Ana ekran: kategoriye dokun, sormaya başla ---------- */
function home() {
  const dn = data.daily[today()];
  const btn = (x, wide) => `<button class="mode ${wide ? 'wide' : ''}" data-mode="${x.id}">${icon(x.icon)}<b>${x.name}</b>${wide ? `<small>${esc(wide)}</small>` : ''}</button>`;
  screen(`<header class="top"><p class="logo"><b>O mu,</b> <i>bu mu?</i></p><button class="ib" id="ayar" aria-label="Ayarlar">${icon('gear')}</button></header>
  <div class="intro"><h1>Hangi kategoriden soralım?</h1><p class="mut">Karşındakine sor, cevabına dokun. Sonunda galip çıksın.</p></div>
  <div class="find"><input class="fld" id="ara" placeholder="Kategori ara" aria-label="Kategori ara"><button class="btn a" id="rast">${icon('mix')}Rastgele</button></div>
  <div id="cg">${catGrid('one')}</div>
  <section id="modlar"><h2>Başka oyun modları</h2><div class="modes">${btn(mode('gunun'), dn ? `Bugün oynandı · seri ${streak()} gün` : 'Herkese aynı 10 soru')}${btn(mode('arkadas'), 'İki kişi gizlice yanıtlar')}${MODES.filter(x => !x.main && !['gunun', 'arkadas'].includes(x.id)).map(x => btn(x)).join('')}</div></section>`, { tab: 'oyna' });
  $('#ayar').onclick = openSettings; const wire = () => wireCats($('#cg'), 'one', simple); wire();
  $('#ara').oninput = e => { $('#cg').innerHTML = catGrid('one', e.target.value); fillPics($('#cg')); wire(); };
  $('#rast').onclick = () => { const l = Object.values(db.subs).filter(s => s.n >= 8 && !db.items.some(x => x.sub === s.id && x.pop < 8)), s = l[Math.floor(Math.random() * l.length)]; play(s.main, [s.id]); };
}
/** Basit oyun: alt kategoriye dokununca hemen başlar */
function simple(id) {
  const m = db.mains[id], size = () => settings.size || 0, subs = m.subs.filter(s => db.subs[s].n >= 4);
  sheetBox(m.name, `<h3 style="margin-bottom:10px">Kaç seçenek yarışsın?</h3><div class="chips">${[0, 8, 16, 32].map(n => `<button class="chip" data-n="${n}" aria-pressed="${size() === n}">${n || 'Otomatik'}</button>`).join('')}</div>
  <div class="tbl" style="margin-top:18px">${subs.length > 1 ? `<button data-s="">${m.kapak || m.n ? kap(m) : ''}<strong>Hepsinden karışık</strong>${icon('play')}</button>` : ''}${subs.map(s => `<button data-s="${esc(s)}">${kap(db.subs[s])}<strong>${esc(db.subs[s].name)}</strong>${icon('play')}</button>`).join('')}</div>`, d => {
    d.querySelectorAll('[data-n]').forEach(b => (b.onclick = () => { settings.size = +b.dataset.n; saveSettings(); d.querySelectorAll('[data-n]').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
    d.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => { closeSheet(); play(id, b.dataset.s ? [b.dataset.s] : m.subs.slice()); }));
  });
}
function play(main, subs) {
  // Karışık turda aynı türden olanlar yarışır; tür, içerik sayısına göre rastgele seçilir
  if (subs.length > 1) { const g = {}; subs.forEach(s => (g[db.subs[s].g || main] ||= []).push(s)); let r = Math.random() * subs.reduce((n, s) => n + db.subs[s].n, 0); subs = Object.values(g).find(v => (r -= v.reduce((n, s) => n + db.subs[s].n, 0)) < 0) || subs; }
  // Otomatik: 8-15 fotoğraflı kategoride 8'li oynanır, fotoğrafla simge karışmaz
  const l = itemsOf(subs), n = l.length, ph = l.filter(x => x.img).length, want = settings.size || (ph >= 8 && ph < 16 ? 8 : 16), size = [32, 16, 8, 4].find(k => k <= want && k <= n) || 2;
  start('basit', { main, subs, size, title: subs.length === 1 ? db.subs[subs[0]].name : db.mains[main].name });
}
function catGrid(kind, filter = '') {
  const f = norm(filter), groups = [...new Set([...db.groups, ...Object.values(db.mains).map(m => m.group)])];
  return groups.map(g => {
    const ms = Object.values(db.mains).filter(m => m.group === g && m.n > 1 && (!f || norm(m.name + ' ' + m.subs.map(s => db.subs[s].name).join(' ')).includes(f))); if (!ms.length) return '';
    return `<div class="grp"><h3>${esc(g)}</h3>${kind === 'many' ? `<button data-grp="${esc(g)}">Tümünü seç</button>` : ''}</div><div class="cats">${ms.map(m => { const n = m.subs.filter(s => sel.has(s)).length; return `<button class="cat ${kind === 'many' && n ? 'on' : ''}" data-cat="${esc(m.id)}" ${kind === 'many' ? `aria-pressed="${!!n}"` : ''}>${kap(m)}<b>${esc(m.name)}</b>${kind === 'many' && n ? `<span class="n">${n === m.subs.length ? '✓' : n + '/' + m.subs.length}</span>` : ''}</button>`; }).join('')}</div>`;
  }).join('') || '<p class="note">Bu adla kategori yok. Daha kısa bir kelime dene.</p>';
}
function wireCats(root, kind, cb) { root.querySelectorAll('[data-cat]').forEach(b => (b.onclick = () => cb(b.dataset.cat))); root.querySelectorAll('[data-grp]').forEach(b => (b.onclick = () => { const ss = Object.values(db.mains).filter(m => m.group === b.dataset.grp).flatMap(m => m.subs), all = ss.every(s => sel.has(s)); ss.forEach(s => (all ? sel.delete(s) : sel.add(s))); cb(null); })); }

/* ---------- Oyun hazırlığı ---------- */
const cfgMem = {};
function setup(id, mainId) {
  const m = mode(id); G = quit(); deep();
  if (id === 'gunun' && data.daily[today()]) return dailyDone();
  if (id === 'gunun' || id === 'zor' || id === 'kaos') return start(id, {});
  if (m.custom) return customSetup();
  if (m.cats === 'one' && !mainId) { screen(`${top(m.name, 'oyna')}<p class="mut">${m.rule}</p>${catGrid('one')}`, { dock: 1 }); return wireCats(app, 'one', x => setup(id, x)); }
  const c = (cfgMem[id] ||= { size: 16, count: m.counts?.[0], secs: 3, era: 'hepsi', names: ['', ''] });
  const rels = mainId && db.mains[mainId]; let pick = new Set();
  if (rels) { if (id === 'kategori') pick = new Set(rels.subs); else { const by = {}; rels.subs.forEach(s => { const r = db.subs[s].rel; (by[r] ||= []).push(s); }); pick = new Set(Object.values(by).sort((a, b) => b.reduce((n, s) => n + db.subs[s].n, 0) - a.reduce((n, s) => n + db.subs[s].n, 0))[0]); } }
  let ilk = true;
  const draw = () => {
    const pool = rels ? itemsOf([...pick]).filter(x => pick.size) : itemsOf([...sel]), chip = (k, v, t, dis) => `<button class="chip" data-k="${k}" data-v="${v}" aria-pressed="${c[k] == v}" ${dis ? 'disabled style="opacity:.35"' : ''}>${t}</button>`;
    if (m.sizes && pool.length < c.size) c.size = m.sizes.filter(s => s <= pool.length).pop() || 8;
    const y = ilk ? 0 : scrollY, bad = pool.length < (m.sizes ? 8 : 2) || (m.eras && false);
    screen(`${top(rels ? rels.name : m.name, 'oyna')}<p class="mut">${m.rule}</p>
    ${rels ? `<div class="opt"><h3>Neler yarışsın?</h3><div class="chips">${rels.subs.filter(s => db.subs[s].n).map(s => `<button class="chip" data-s="${esc(s)}" aria-pressed="${pick.has(s)}">${esc(db.subs[s].name)}</button>`).join('')}</div></div>` : ''}
    ${m.sizes ? `<div class="opt"><h3>Kaç katılımcı?</h3><div class="chips">${m.sizes.map(s => chip('size', s, s, pool.length < s)).join('')}</div></div>` : ''}
    ${m.counts ? `<div class="opt"><h3>Kaç soru?</h3><div class="chips">${m.counts.map(s => chip('count', s, s)).join('')}</div></div>` : ''}
    ${m.secs ? `<div class="opt"><h3>Soru başına süre</h3><div class="chips">${m.secs.map(s => chip('secs', s, s + ' saniye')).join('')}</div></div>` : ''}
    ${m.eras ? `<div class="opt"><h3>Hangi dönem?</h3><div class="chips">${[['hepsi', 'Hepsi'], [70, "60'lar ve 70'ler"], [80, "80'ler"], [90, "90'lar"], [2000, "2000'ler"]].map(([v, t]) => chip('era', v, t)).join('')}</div></div>` : ''}
    ${m.names ? `<div class="opt"><h3>Oyuncular</h3><label for="n0">Birinci oyuncu</label><input class="fld" id="n0" maxlength="20" value="${esc(c.names[0])}" placeholder="Adın"><label for="n1">İkinci oyuncu</label><input class="fld" id="n1" maxlength="20" value="${esc(c.names[1])}" placeholder="Arkadaşının adı"></div><div class="opt"><h3>Arkadaşın yanında değil mi?</h3><div class="row" style="margin-top:0"><button class="btn" id="kodv">Yanıtla, kod gönder</button><button class="btn" id="koda">Gelen kodu gir</button></div></div>` : ''}
    ${m.cats === 'many' ? `<div class="opt"><h3>${sel.size ? `${sel.size} alt kategori seçili` : 'Bütün kategoriler oyunda'}</h3><input class="fld" id="ara" placeholder="Kategori ara" aria-label="Kategori ara" value="">${sel.size ? '<div class="row"><button class="btn" id="temiz">Seçimi temizle</button></div>' : ''}<div id="cg">${catGrid('many')}</div></div>` : ''}
    <div class="dock"><button class="btn a w" id="bas" ${bad ? 'disabled' : ''}>${icon('play')}${bad ? 'Daha fazla alt kategori seç' : 'Başla'}</button></div>`, { dock: 1 });
    scrollTo(0, y); ilk = false;
    app.querySelectorAll('[data-k]').forEach(b => (b.onclick = () => { names(); c[b.dataset.k] = isNaN(b.dataset.v) ? b.dataset.v : +b.dataset.v; draw(); }));
    app.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => { const s = b.dataset.s; pick.has(s) ? pick.delete(s) : pick.add(s); draw(); }));
    const after = x => { if (x) return subPick(x, draw); keep(); draw(); };
    if ($('#cg')) { wireCats($('#cg'), 'many', after); $('#ara').oninput = e => { $('#cg').innerHTML = catGrid('many', e.target.value); fillPics($('#cg')); wireCats($('#cg'), 'many', after); }; }
    if ($('#temiz')) $('#temiz').onclick = () => { names(); sel.clear(); keep(); draw(); };
    const names = () => { if ($('#n0')) c.names = [$('#n0').value.trim(), $('#n1').value.trim()]; };
    const cfg = () => { names(); return { ...c, names: [c.names[0] || '1. oyuncu', c.names[1] || '2. oyuncu'], subs: rels ? [...pick] : [...sel], main: mainId }; };
    $('#bas').onclick = () => start(id, cfg());
    if (m.names) { $('#kodv').onclick = () => start(id, { ...cfg(), remote: 'send' }); $('#koda').onclick = enterCode; }
  };
  draw();
}
const keep = () => { settings.cats = [...sel]; saveSettings(); };
function subPick(id, done) {
  const m = db.mains[id]; if (!m.subs.some(s => sel.has(s))) m.subs.forEach(s => sel.add(s));
  const html = () => `<div class="chips">${m.subs.filter(s => db.subs[s].n).map(s => `<button class="chip" data-s="${esc(s)}" aria-pressed="${sel.has(s)}">${esc(db.subs[s].name)}</button>`).join('')}</div><div class="row"><button class="btn" id="kal">Kategoriyi çıkar</button><button class="btn a" data-close>Tamam</button></div>`;
  const open = () => { const d = sheetBox(m.name, html()); d.querySelectorAll('[data-s]').forEach(b => (b.onclick = () => { const s = b.dataset.s; sel.has(s) ? sel.delete(s) : sel.add(s); b.setAttribute('aria-pressed', sel.has(s)); })); $('#kal').onclick = () => { m.subs.forEach(s => sel.delete(s)); closeSheet(); }; onClose(d, () => { keep(); done(); }); };
  open();
}
function enterCode() {
  sheetBox('Arkadaşının kodu', `<label for="kod">Kodu yapıştır</label><textarea id="kod" rows="4" placeholder="OB1-…"></textarea><label for="kad">Senin adın</label><input class="fld" id="kad" maxlength="20"><p id="kh" class="mut" role="alert" style="margin-top:10px"></p><div class="row"><button class="btn a" id="kbas">Başla</button></div>`);
  $('#kbas').onclick = () => { try { const f = readFriendCode($('#kod').value), me = $('#kad').value.trim() || 'Sen'; closeSheet(); start('arkadas', { names: [f.name, me], pairs: f.pairs, first: f.first, count: f.pairs.length }); } catch (e) { $('#kh').textContent = e.message; } };
}
function customSetup(edit) {
  const c = edit || { title: '', names: [] };
  screen(`${top('Kendi turnuvan', 'oyna')}<p class="mut">Her satıra bir katılımcı yaz: 8, 16, 32 ya da 64. Oyundaki bir içeriğin adını yazarsan fotoğrafı da gelir.</p>
  <label for="ct">Turnuvanın sorusu</label><input class="fld" id="ct" maxlength="60" placeholder="Bu akşam hangi filmi izleyelim?" value="${esc(c.title)}">
  <label for="cl">Katılımcılar</label><textarea id="cl" rows="10" placeholder="Hababam Sınıfı&#10;Tosun Paşa&#10;…">${esc(c.names.join('\n'))}</textarea><p id="cn" class="mut sm" role="status"></p>
  <label for="cs">Kütüphaneden ekle</label><input class="fld" id="cs" placeholder="İçerik ara" autocomplete="off"><div id="cr" class="tbl"></div>
  ${data.tours.length ? `<section><h2>Kayıtlı turnuvaların</h2><div class="tbl">${data.tours.map((t, i) => `<button data-t="${i}"><span class="ib">${icon('cup')}</span><span><strong>${esc(t.title || 'Adsız turnuva')}</strong><small>${t.names.length} katılımcı</small></span>${icon('next')}</button>`).join('')}</div></section>` : ''}
  <div class="dock"><button class="btn a w" id="bas">${icon('play')}Başla</button></div>`, { dock: 1 });
  const lines = () => { const s = new Set(); return $('#cl').value.split('\n').map(x => x.trim().slice(0, 60)).filter(x => x && !s.has(norm(x)) && s.add(norm(x))); };
  const cnt = () => { const n = lines().length, ok = [8, 16, 32, 64].includes(n), next = [8, 16, 32, 64].find(x => x > n); $('#cn').textContent = `${n} katılımcı.` + (ok ? ' Hazır.' : next ? ` ${next} için ${next - n} tane daha ekle.` : ' En çok 64 olabilir.'); $('#bas').disabled = !ok; }; cnt();
  $('#cl').oninput = cnt;
  $('#cs').oninput = e => { const f = norm(e.target.value); $('#cr').innerHTML = f.length < 2 ? '' : db.items.filter(x => norm(x.name).includes(f)).sort((a, b) => b.pop - a.pop).slice(0, 8).map(x => `<button data-add="${esc(x.id)}">${th(x)}<span><strong>${esc(x.name)}</strong><small>${esc(db.subs[x.sub].name)}</small></span>${icon('check')}</button>`).join(''); fillPics($('#cr')); $('#cr').querySelectorAll('[data-add]').forEach(b => (b.onclick = () => { $('#cl').value = [...lines(), db.byId.get(b.dataset.add).name].join('\n'); cnt(); toast('Eklendi'); })); };
  app.querySelectorAll('[data-t]').forEach(b => (b.onclick = () => customSetup(data.tours[+b.dataset.t])));
  $('#bas').onclick = () => {
    const names = lines(), title = $('#ct').value.trim(), by = new Map(); for (const x of db.items) { const k = norm(x.name), o = by.get(k); if (!o || (!o.img && x.img) || x.pop > o.pop) by.set(k, x); }
    data.tours = [{ title, names }, ...data.tours.filter(t => t.title !== title || t.names.join() !== names.join())].slice(0, 12); save();
    start('ozel', { title: title || 'Hangisi turu geçer?', entries: names.map((n, i) => by.get(norm(n)) || { id: 'ozel/' + norm(n), name: n, pop: 50 }) });
  };
}

/* ---------- Düello bileşeni ---------- */
const isWide = () => innerWidth >= 760 || innerWidth > innerHeight;
function duel(host, p, onPick) {
  const lay = settings.layout, y = x => db.mains[x.main]?.layout === 'yatay';
  const stack = !(innerHeight < 500 && isWide()) && (lay === 'ust' || (lay === 'auto' && !isWide() && y(p.a) && y(p.b)));
  const d = document.createElement('div'); d.className = 'duel gir' + (stack ? ' stack' : ''); let done = false;
  const cards = [[p.a, 'o'], [p.b, 'b']].map(([it, c]) => {
    const el = document.createElement('button'); el.className = 'card ' + c; el.type = 'button';
    const s = document.createElement('strong'), sp = document.createElement('span'); sp.textContent = it.name; if (it.name.length > 26) s.className = 'l';
    if (it.era > 0 && /^(film|dizi|yesilcam|sinema|turk|yabanci|oto|oyun|sarki|kitap)/.test(it.main)) { const y = document.createElement('small'); y.textContent = it.era; sp.append(y); }
    const tu = db.subs[p.a.sub]?.t, tv = db.subs[p.b.sub]?.t; if (tu && tv && tu !== tv) { const y = document.createElement('small'); y.textContent = db.subs[it.sub].t; sp.append(y); } if (it.not) { const y = document.createElement('small'); y.textContent = it.not; sp.append(y); } s.append(sp);
    const t = document.createElement('span'); t.className = 'tik'; t.innerHTML = icon('check'); el.append(pic(it), s, t); d.append(el); return el;
  });
  const vs = document.createElement('span'); vs.className = 'vs'; vs.textContent = 'VS'; d.append(vs); host.replaceChildren(d);
  const choose = i => { if (done) return; done = true; d.classList.add('done'); cards[i].style.transform = cards[1 - i].style.transform = ''; cards[i].classList.add('win'); cards[1 - i].classList.add('lose'); sound('sec'); onPick(i ? p.b : p.a, i ? p.a : p.b, i); };
  // Dokun ya da seçmek istediğin tarafa kaydır
  let sx, sy, pid = null, moved = false;
  d.onpointerdown = e => { if (e.button) return; pid = e.pointerId; sx = e.clientX; sy = e.clientY; moved = false; };
  d.onpointermove = e => { if (e.pointerId !== pid || done) return; const v = stack ? e.clientY - sy : e.clientX - sx; if (Math.abs(v) > 8 && !moved) { moved = true; try { d.setPointerCapture(pid); } catch { /* */ } } if (!moved) return; const m = Math.max(-46, Math.min(46, v * .5)); cards.forEach((c, i) => { const on = (v > 0) === !!i; c.style.transform = on ? (stack ? `translateY(${m}px)` : `translateX(${m}px)`) : `scale(${1 - Math.min(.06, Math.abs(v) / 900)})`; c.classList.toggle('hov', on && Math.abs(v) > 54); }); };
  const end = e => { if (e.pointerId !== pid) return; pid = null; const v = stack ? e.clientY - sy : e.clientX - sx; cards.forEach(c => { c.style.transform = ''; c.classList.remove('hov'); }); if (moved && Math.abs(v) > 54 && e.type === 'pointerup') choose(v > 0 ? 1 : 0); setTimeout(() => (moved = false), 0); };
  d.onpointerup = end; d.onpointercancel = () => { pid = null; moved = false; cards.forEach(c => { c.style.transform = ''; c.classList.remove('hov'); }); };
  cards.forEach((c, i) => (c.onclick = () => { if (!moved) choose(i); }));
  return { choose, el: d, cards, stack };
}
addEventListener('keydown', e => { if (!G?.cur || $('#sheet').open || $('.big')) return; const k = { ArrowLeft: 0, ArrowUp: 0, ArrowRight: 1, ArrowDown: 1 }[e.key]; if (k != null) { e.preventDefault(); G.d?.choose(k); } else if (e.key === 'Backspace') G.undo(); });

/* ---------- Oyun döngüsü ---------- */
function start(id, cfg) {
  quit(); deep(); const m = mode(id), ctl = create(id, cfg); let timer = 0, raf = 0, dead = false;
  const g = G = { id, cfg, ctl, cur: null, d: null, hist: [], log: [], t0: Date.now(),
    stop() { dead = true; clearTimeout(timer); cancelAnimationFrame(raf); $('.big')?.remove(); if (G === g) G = null; document.body.classList.remove('oyun'); },
    undo() { if (!g.hist.length || g.busy || ctl.canUndo?.() === false) return; clear(); const h = g.hist.pop(); if (h.rec) unrecord(h.rec); g.log.pop(); ctl.undo?.(g.cur); g.cur = h.cur; paint(); } };
  const clear = () => { clearTimeout(timer); cancelAnimationFrame(raf); };
  document.body.className = 'oyun'; tabs.hidden = true; scrollTo(0, 0);
  app.innerHTML = `<div class="gtop"><button class="ib" id="cik" aria-label="Oyunu bitir">${icon('x')}</button><span id="gl"></span><small id="gp" class="tn"></small></div><div class="bar gbar ${ctl.secs ? 'time' : ''}"><span id="gb"></span></div><div class="stage"><p id="ga" class="mut" hidden></p><h1 id="gq" aria-live="polite"></h1><div id="gd"></div></div><div class="acts"><button class="act" id="ug">${icon('undo')}Geri</button><button class="act" id="uz">${icon('fire')}Kararsızım</button><button class="act" id="us">${icon('swap')}Değiştir</button></div>`;
  $('#cik').onclick = async () => { if (!g.log.length) return nav('oyna'); if (['sonsuz', 'topluluk', 'taht'].includes(id)) return finish(); const kalan = g.son - performance.now(); clear(); $('.stage').style.visibility = 'hidden'; if (await ask('Oyundan çıkılsın mı?', 'Bu oyunun sonucu kaydedilmez, seçimlerin kalır.', 'Çık', 'Devam et')) return nav('oyna'); if (dead) return; $('.stage').style.visibility = ''; if (g.busy) step(); else if (ctl.secs) arm(Math.max(600, kalan)); };
  $('#ug').onclick = g.undo; const canSkip = ctl.skip && !['zor', 'gunun'].includes(id);
  $('#us').onclick = () => { if (!canSkip || g.busy) return; clear(); ctl.skip(); step(); };
  $('#uz').onclick = () => { if (g.busy || !g.cur) return; const c = g.cur; if (c.a.sub) markHard(c.a.main + '/' + db.subs[c.a.sub].rel); c.hard = true; if (canSkip) { toast('Not edildi: buna benzer zor sorular gelecek'); clear(); ctl.skip(); step(); } else toast('Zor soru olarak not edildi'); };
  if (id === 'basit') { $('#uz').remove(); $('#us').remove(); $('.acts').classList.add('tek'); }
  function step() {
    if (dead) return; const p = ctl.next(); if (!p) return finish(); g.cur = p;
    if (p.pass) { g.busy = true; const b = big(`<h1>Sıra sende, ${esc(p.pass)}</h1><p class="mut">Telefonu ver. Önceki yanıtlar gizli.</p><button class="btn a">Hazırım</button>`); g.hist.length = 0; $('.btn', b).onclick = () => { b.remove(); g.busy = false; paint(); }; return; }
    if (p.roundStart && !(p.round === 0 && g.log.length)) { big(`<h1>${id === 'basit' ? 'Final' : p.label}</h1><p class="mut">${ctl.bracket.left > 1 ? ctl.bracket.left + ' eşleşme' : 'Son karar'}</p>`, true); if (p.round) sound('tur'); paint(); g.shown += 950; return; }
    paint();
  }
  function paint() {
    const p = g.cur; g.busy = false; $('#gl').textContent = p.label; $('#gq').textContent = p.q; $('#ga').hidden = !p.alt; $('#ga').textContent = p.alt || '';
    $('#gp').textContent = ctl.secs ? '♥'.repeat(3 - ctl.miss) : p.prog ? (p.prog[1] ? `${p.prog[0]}/${p.prog[1]}` : p.prog[0]) : '';
    if (!ctl.secs) { $('.gbar').style.visibility = p.prog?.[1] ? '' : 'hidden'; $('#gb').style.width = p.prog?.[1] ? (p.prog[0] - 1) / p.prog[1] * 100 + '%' : 0; }
    const odak = $('#gd').contains(document.activeElement) && document.activeElement.matches(':focus-visible'); g.d = duel($('#gd'), p, picked); if (odak) g.d.cards[0].focus({ focusVisible: true }); g.shown = performance.now();
    if (p.king) { const i = p.king.id === p.a.id ? 0 : 1; const s = document.createElement('small'); s.textContent = `${p.run} kez kazandı`; $('strong span', g.d.cards[i]).append(s); }
    $('#ug').disabled = !g.hist.length; if ($('#us')) $('#us').disabled = !canSkip; (ctl.peek?.() || []).forEach(preload); if (ctl.secs) arm();
  }
  function arm(kalan) {
    const T = ctl.secs * 1000, t = performance.now() - (T - (kalan || T)), bar = $('#gb'); clear(); g.son = t + T;
    const f = () => { const r = 1 - (performance.now() - t) / T; bar.style.width = Math.max(0, r * 100) + '%'; if (r > 0 && !dead) raf = requestAnimationFrame(f); }; f();
    timer = setTimeout(() => { g.busy = true; g.d.el.style.pointerEvents = 'none'; ctl.timeout(); g.log.push({ miss: true, ms: T, a: g.cur.a, b: g.cur.b }); g.hist.length = 0; sound('yok'); toast('Süre doldu'); timer = setTimeout(step, 700); }, t + T - performance.now());
  }
  async function picked(w, l) {
    clear(); g.busy = true; const ms = performance.now() - g.shown, p = g.cur;
    const slow = g.log.filter(x => !x.miss).map(x => x.ms).sort((a, b) => a - b), med = slow[slow.length >> 1] || 0, hard = p.hard || (slow.length > 4 && ms > Math.max(4500, med * 2.2) && ms < 60000);
    const rec = w.sub && l.sub && !p.norank ? record({ win: w, lose: l, mode: id, ms, hard, rel: w.main + '/' + db.subs[w.sub].rel }) : null;
    g.log.push({ w, l, ms, hard, who: p.who, label: p.label }); g.hist.push({ cur: p, rec }); ctl.pick?.(w); let wait = 400;
    if (id === 'topluluk' || id === 'gunun') { const v = net.vote(w, l); if (id === 'topluluk') { const r = await v; if (dead) return; if (r && r.win + r.lose >= net.MIN_VOTES) { const t = r.win + r.lose; for (const [x, n] of [[w, r.win], [l, r.lose]]) { const o = document.createElement('span'); o.className = 'oran'; o.textContent = '%' + Math.round(n / t * 100); g.d.cards[x === p.a ? 0 : 1].append(o); } $('#gq').textContent = `${nf(t)} gerçek oy`; wait = 1700; } else if (r) { $('#gq').textContent = `İlk oylardan biri senin (${nf(r.win + r.lose)} oy)`; wait = 1100; } } }
    timer = setTimeout(step, wait);
  }
  function finish() { clear(); const done = g.log.slice(); document.body.classList.remove('oyun'); dead = true; G = null; result(id, cfg, ctl, done); }
  step();
}
function big(html, flash) { $('.big')?.remove(); const b = document.createElement('div'); b.className = 'big' + (flash ? ' flash' : ''); b.innerHTML = html; document.body.append(b); if (flash) setTimeout(() => b.remove(), 950); return b; }

/* ---------- Sonuç ekranları ---------- */
const nums = l => `<div class="nums">${l.map(([v, t]) => `<div><b>${v}</b><span>${t}</span></div>`).join('')}</div>`;
const secs = ms => (ms / 1000).toLocaleString('tr-TR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + ' sn';
const champCard = (it, sub) => `<div class="champ">${it.sub ? th(it) : `<div class="th" id="ozp"></div>`}<div class="y"><p>${esc(sub)}</p><h1>${esc(it.name)}</h1></div></div>`;
const rankLi = (it, i, r) => `<li><b>${i + 1}</b>${th(it)}<span><strong>${esc(it.name)}</strong><small>${esc(db.subs[it.sub]?.name || '')}</small></span><b class="tn">${r}</b></li>`;
function streak() { let n = 0; const d = new Date(); if (!data.daily[today()]) d.setDate(d.getDate() - 1); for (;;) { const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; if (!data.daily[k]) return n; n++; d.setDate(d.getDate() - 1); } }
function result(id, cfg, ctl, log) {
  const m = mode(id), ok = log.filter(x => !x.miss), again = `<div class="row"><button class="btn" data-go="oyna">${icon('home')}Ana ekran</button><button class="btn a" id="tek">${icon('swap')}Bir daha</button></div>`;
  if (!ok.length) { screen(`${top(m.name, 'oyna')}<p class="note">${log.length ? 'Üç soruyu da süre dolmadan yanıtlayamadın. 5 saniyelik süreyle dene.' : 'Hiç seçim yapılmadı.'}</p>${again}`, { dock: 1 }); $('#tek').onclick = () => setup(id, cfg.main); return; }
  const cnt = new Map(), wins = new Map(); ok.forEach(x => { wins.set(x.w, (wins.get(x.w) || 0) + 1); if (x.w.main) cnt.set(x.w.main, (cnt.get(x.w.main) || 0) + 1); });
  const avg = ok.reduce((s, x) => s + x.ms, 0) / ok.length, slowest = ok.reduce((a, b) => (b.ms > a.ms ? b : a)), topMain = [...cnt].sort((a, b) => b[1] - a[1])[0];
  const lastPicks = l => `<div class="agree">${l.map(x => `<div class="ok"><span>${esc(x.w.name)}</span>${icon('check')}<span class="mut" style="font-weight:400">${esc(x.l.name)}</span></div>`).join('')}</div>`;
  let body = '', text = '';
  if (id === 'basit') {
    const c = ctl.bracket.champion, b = ctl.bracket, last = b.rounds[b.rounds.length - 2].find(x => x !== c);
    data.champs.unshift({ id: c.id, name: c.name, size: b.size, title: cfg.title, t: Date.now() }); data.champs.length = Math.min(100, data.champs.length); save(true); sound('son');
    screen(`<div class="galip"><p class="logo">${esc(cfg.title)}</p>${champCard(c, 'Galip')}<p class="mut">Finalde ${esc(last.name)} elendi.</p><div class="row"><button class="btn" id="tek">${icon('swap')}Aynı kategori</button><button class="btn a" data-go="oyna">${icon('grid')}Yeni kategori</button></div><details><summary>Bütün cevaplar${icon('next')}</summary>${lastPicks(ok)}</details><button class="btn w" id="pay">${icon('share')}Paylaş</button></div>`, { dock: 1 });
    $('#tek').onclick = () => start(id, cfg); $('#pay').onclick = () => share(`${cfg.title} galibi: ${c.name} 🏆 Finalde ${last.name} elendi.`); return;
  }
  if (id === 'turnuva' || id === 'ozel') {
    const c = ctl.bracket.champion, b = ctl.bracket, fin = b.rounds[b.rounds.length - 2];
    data.champs.unshift({ id: c.id, name: c.name, size: b.size, title: cfg.title || db.mains[c.main]?.name || '', t: Date.now() }); data.champs.length = Math.min(100, data.champs.length); save(true); sound('son');
    body = champCard(c, `${b.size} katılımcının şampiyonu`) + `<section><h2>Şampiyonluk yolu</h2><div class="agree">${b.rounds.slice(0, -1).map(r => { const i = r.indexOf(c), o = r[i ^ 1]; return `<div><span class="mut">${Bracket.roundName(r.length)}</span>${icon('check')}<span>${esc(o.name)}</span></div>`; }).join('')}</div></section><section><h2>Eleme tablosu</h2><div class="brk" tabindex="0">${b.rounds.map((r, k) => `<ol>${r.map(x => `<li class="${b.rounds[k + 1]?.includes(x) ? 'w' : ''}">${esc(x.name)}</li>`).join('')}</ol>`).join('')}</div></section>`;
    text = `Şampiyonum: ${c.name} 🏆 Finalde ${fin.find(x => x !== c).name} kaybetti. (${b.size} kişilik turnuva)`;
  } else if (id === 'taht') {
    const ks = ctl.kings.slice().sort((a, b) => b.run - a.run), k = ks[0]; data.reigns.push({ id: k.it.id, run: k.run, t: Date.now() }); data.reigns.sort((a, b) => b.run - a.run); data.reigns.length = Math.min(50, data.reigns.length); save(true); sound('son');
    body = champCard(k.it, `${k.run} rakibi üst üste geçti`) + nums([[log.length, 'karşılaşma'], [ks.length, 'tahta çıkan'], [k.run, 'en uzun seri']]) + `<section><h2>Tahta çıkanlar</h2><ol class="rank">${ks.slice(0, 10).map((x, i) => rankLi(x.it, i, x.run)).join('')}</ol></section>`;
    text = `${k.it.name} tahtta ${k.run} rakip devirdi 👑`;
  } else if (id === 'arkadas') {
    if (cfg.remote === 'send') { const code = friendCode(ctl); screen(`${top('Kodun hazır', 'oyna')}<p>Bu kodu arkadaşına gönder. Oyunda "Arkadaş uyumu" bölümünden "Gelen kodu gir" ile aynı soruları yanıtlasın; uyumunuz onun ekranında çıkar.</p><label for="kodu">Kod</label><textarea id="kodu" rows="6" readonly>${code}</textarea><div class="row"><button class="btn" data-go="oyna">Ana ekran</button><button class="btn a" id="pay">${icon('share')}Kodu gönder</button></div>`, { dock: 1 }); $('#pay').onclick = () => share(code); return; }
    const r = ctl.result(), n = cfg.names; data.friends.unshift({ names: n, pct: r.pct, n: r.same.length, t: Date.now() }); data.friends.length = Math.min(60, data.friends.length); save(true); sound('son');
    const by = {}; ctl.pairs.forEach((p, i) => { const k = p.a.main; (by[k] ||= [0, 0])[1]++; if (r.same[i]) by[k][0]++; });
    body = `<p class="pct">%${r.pct}</p><h2 style="text-align:center">${esc(n[0])} ve ${esc(n[1])}: ${r.pct >= 80 ? 'aynı kafadasınız' : r.pct >= 60 ? 'iyi anlaşırsınız' : r.pct >= 40 ? 'yarı yarıya' : 'zıt kutuplar'}</h2>
    <section><h2>Kategorilere göre</h2>${Object.entries(by).map(([k, [a, b]]) => `<div class="cov"><span>${esc(db.mains[k].name)}</span><div class="bar"><span style="width:${a / b * 100}%"></span></div><span>${a}/${b}</span></div>`).join('')}</section>
    <section><h2>Seçimleriniz</h2><div class="agree">${ctl.pairs.map((p, i) => `<div class="${r.same[i] ? 'ok' : ''}"><span>${esc((ctl.answers[0][i] ? p.b : p.a).name)}</span>${icon(r.same[i] ? 'check' : 'x')}<span>${esc((ctl.answers[1][i] ? p.b : p.a).name)}</span></div>`).join('')}</div></section>`;
    text = `${n[0]} ve ${n[1]} uyumu: %${r.pct}`;
  } else if (id === 'hizli') {
    const f = ok.reduce((a, b) => (b.ms < a.ms ? b : a)), rec = Math.max(data.best.hizli?.[cfg.secs] || 0, ok.length), neu = ok.length > (data.best.hizli?.[cfg.secs] || 0); (data.best.hizli ||= {})[cfg.secs] = rec; save(true); sound('son');
    body = `<p class="pct">${ok.length}</p><h2 style="text-align:center">karar verdin${neu ? ', yeni rekorun!' : `. Rekorun ${rec}`}</h2>${nums([[secs(avg), 'ortalama'], [secs(f.ms), 'en hızlı'], [cfg.secs + ' sn', 'süre sınırı']])}<section><h2>Düşünmeden seçtiklerin</h2>${lastPicks(ok.slice().sort((a, b) => a.ms - b.ms).slice(0, 5))}</section>`; text = `Hızlı karar: ${cfg.secs} saniyede ${ok.length} seçim ⚡`;
  } else if (id === 'zor') {
    body = `<section><h2>Seni en çok zorlayan</h2>${lastPicks([slowest])}<p class="mut" style="margin-top:10px">${secs(slowest.ms)} düşündün.</p></section>${nums([[ok.length, 'ikilem'], [secs(avg), 'ortalama'], [ok.filter(x => x.hard).length, 'çok zor']])}<section><h2>Kararların</h2>${lastPicks(ok)}</section>`; text = `En zor kararım: ${slowest.w.name} (${slowest.l.name} yerine)`;
  } else if (id === 'kaos') {
    body = `<section><h2>Kaostan sağ çıkanlar</h2>${lastPicks(ok)}</section>${nums([[ok.length, 'tur'], [cnt.size, 'farklı kategori'], [secs(avg), 'ortalama']])}`; text = `Kaos modunda ${slowest.w.name}, ${slowest.l.name} karşısında kazandı.`;
  } else if (id === 'gunun') {
    data.daily[ctl.day] = ok.map(x => [x.w.id, x.l.id]); save(true); sound('son'); return dailyDone(ctl.day);
  } else {
    const rk = [...wins.keys()].filter(x => x.sub).sort((a, b) => wins.get(b) - wins.get(a) || (data.elo[b.id]?.[0] || 0) - (data.elo[a.id]?.[0] || 0));
    body = (id === 'kategori' || id === 'nostalji' ? champCard(rk[0], id === 'nostalji' ? 'Geçmişten en çok seçtiğin' : 'Bu oyunun öne çıkanı') : '') + nums([[ok.length, 'seçim'], [secs(avg), 'ortalama'], [id === 'kategori' ? wins.size : cnt.size, id === 'kategori' ? 'farklı favori' : 'kategori']])
      + (id === 'topluluk' && !net.online ? `<p class="note">Topluluk sunucusu henüz bağlı değil. Oyların bu cihazda sırada bekliyor; sunucu bağlanana kadar yüzde gösterilmez.</p>` : '')
      + (id !== 'kategori' && topMain ? `<p class="note">En çok <b>${esc(db.mains[topMain[0]].name)}</b> kategorisinde seçim yaptın.</p>` : '') + `<section><h2>Seçtiklerin</h2><ol class="rank">${rk.slice(0, 10).map((x, i) => rankLi(x, i, '')).join('')}</ol></section>`; text = `O mu, bu mu? oynadım: ${ok.length} seçimde öne çıkanım ${rk[0].name}.`;
  }
  screen(`${top(m.name, 'oyna')}${body}<div class="row"><button class="btn w" id="pay">${icon('share')}Sonucu paylaş</button></div>${again}`, { dock: 1 });
  if ($('#ozp')) $('#ozp').append(pic(ctl.bracket.champion)); $('#pay').onclick = () => share(text); $('#tek').onclick = () => (id === 'ozel' ? customSetup({ title: cfg.title, names: cfg.entries.map(x => x.name) }) : start(id, cfg));
}
function dailyDone(day = today()) {
  const l = data.daily[day].map(([w, x]) => [db.byId.get(w), db.byId.get(x)]).filter(x => x[0] && x[1]);
  screen(`${top('Günün 10 sorusu', 'oyna')}<p class="pct">${streak()}</p><h2 style="text-align:center">günlük seri</h2><p class="mut" style="text-align:center;margin-top:8px">Yarın yeni 10 soru var.</p><section><h2>Bugünkü seçimlerin</h2><div class="agree">${l.map(([w, x]) => `<div class="ok"><span>${esc(w.name)}</span>${icon('check')}<span class="mut" style="font-weight:400">${esc(x.name)}</span></div>`).join('')}</div></section><div class="row"><button class="btn" data-go="oyna">Ana ekran</button><button class="btn a" id="pay">${icon('share')}Paylaş</button></div>`, { dock: 1 });
  $('#pay').onclick = () => share('Bugünkü seçimlerim:\n' + l.map(([w, x]) => `✔ ${w.name} (${x.name} yerine)`).join('\n'));
}

/* ---------- Favoriler ve karne ---------- */
const FAV = [['Yemekler', m => m.group === 'Yeme içme'], ['Futbolcular', m => /^futbol(cu|-efsane)/.test(m.id)], ['Film ve diziler', m => m.group === 'Ekran']];
function favs(key = 'tum') {
  const rated = Object.entries(data.elo).map(([id, e]) => ({ it: db.byId.get(id), e })).filter(x => x.it), has = new Set(rated.map(x => x.it.main));
  const tabsL = [['tum', 'Hepsi', () => true], ...FAV.map(([n, f], i) => ['f' + i, n, f]), ...Object.values(db.mains).filter(m => has.has(m.id)).map(m => [m.id, m.name, x => x.id === m.id])].filter(t => t[0] === 'tum' || rated.some(x => t[2](db.mains[x.it.main])));
  const t = tabsL.find(x => x[0] === key) || tabsL[0], l = rated.filter(x => t[2](db.mains[x.it.main])).sort((a, b) => b.e[0] - a.e[0]);
  screen(`${top('Favorilerim')}${rated.length ? `<div class="scroll">${tabsL.map(x => `<button class="chip" data-f="${esc(x[0])}" aria-pressed="${x === t}">${esc(x[1])}</button>`).join('')}</div>
  <div style="margin:18px 0">${champCard(l[0].it, `${l[0].e[1]} karşılaşmada ${l[0].e[2]} galibiyet`)}</div><ol class="rank">${l.slice(0, 50).map((x, i) => rankLi(x.it, i, Math.round(x.e[0]))).join('')}</ol><p class="mut sm" style="margin-top:14px">Sayı kişisel puandır: güçlü bir rakibi yenen daha çok puan alır. Seçim yaptıkça sıralama oturur.</p>` : `<p class="note">Henüz favorin yok. Birkaç seçim yap, sıralaman burada oluşsun.</p><div class="row"><button class="btn a" data-go="oyna">${icon('play')}Oynamaya başla</button></div>`}`, { tab: 'favoriler' });
  app.querySelectorAll('[data-f]').forEach(b => { b.onclick = () => favs(b.dataset.f); if (b.getAttribute('aria-pressed') === 'true') b.parentElement.scrollLeft = b.offsetLeft - 40; });
}
function record_() {
  const nm = id => db.byId.get(id)?.name, date = t => new Date(t).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }), pm = Object.entries(data.prefs).filter(x => db.mains[x[0]] && x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 8), mx = pm[0]?.[1] || 1;
  screen(`${top('Karnem')}${nums([[nf(data.total), 'tercih'], [nf(data.champs.length), 'turnuva'], [data.reigns[0]?.run || 0, 'en uzun taht']])}
  ${pm.length ? `<section><h2>En çok seçim yaptığın kategoriler</h2>${pm.map(([k, n]) => `<div class="cov"><span>${esc(db.mains[k].name)}</span><div class="bar"><span style="width:${n / mx * 100}%"></span></div><span class="tn">${nf(n)}</span></div>`).join('')}</section>` : '<p class="note">Karnen boş. İlk seçiminden sonra dolmaya başlar.</p>'}
  ${data.champs.length ? `<section><h2>Turnuva şampiyonların</h2><div class="tbl">${data.champs.slice(0, 12).map(c => `<div>${db.byId.has(c.id) ? th(db.byId.get(c.id)) : `<span class="ib">${icon('cup')}</span>`}<span><strong>${esc(c.name)}</strong><small>${esc(c.title)} · ${c.size} katılımcı</small></span><small>${date(c.t)}</small></div>`).join('')}</div></section>` : ''}
  ${data.reigns.length ? `<section><h2>En uzun şampiyonluk serileri</h2><ol class="rank">${data.reigns.filter(r => db.byId.has(r.id)).slice(0, 8).map((r, i) => rankLi(db.byId.get(r.id), i, r.run)).join('')}</ol></section>` : ''}
  ${data.friends.length ? `<section><h2>Arkadaş uyumları</h2><div class="tbl">${data.friends.slice(0, 12).map(f => `<div><span class="ib">${icon('duo')}</span><span><strong>${esc(f.names.join(' ve '))}</strong><small>${f.n} soru · ${date(f.t)}</small></span><b>%${f.pct}</b></div>`).join('')}</div></section>` : ''}
  ${data.hist.length ? `<section><h2>Son tercihlerin</h2><div class="agree">${data.hist.slice(-30).reverse().filter(h => nm(h[0]) && nm(h[1])).map(h => `<div class="ok"><span>${esc(nm(h[0]))}</span>${icon('check')}<span class="mut" style="font-weight:400">${esc(nm(h[1]))}</span></div>`).join('')}</div></section>` : ''}`, { tab: 'gecmis' });
}

/* ---------- Ayarlar ---------- */
const inFrame = !!window.claude || self !== top_();
function top_() { try { return window.top; } catch { return null; } }
function openSettings() {
  const sw = (k, t) => `<div class="set"><span id="l-${k}">${t}</span><button class="sw" role="switch" aria-labelledby="l-${k}" aria-checked="${settings[k]}" data-sw="${k}"></button></div>`;
  sheetBox('Ayarlar', `${sw('sound', 'Ses')}${sw('vibrate', 'Titreşim')}<div class="set"><span id="l-t">Açık tema</span><button class="sw" role="switch" aria-labelledby="l-t" aria-checked="${settings.theme === 'light'}" id="tema"></button></div>
  <div class="opt"><h3>Kart düzeni</h3><div class="chips">${[['auto', 'Otomatik'], ['yan', 'Yan yana'], ['ust', 'Üst üste']].map(([v, t]) => `<button class="chip" data-l="${v}" aria-pressed="${settings.layout === v}">${t}</button>`).join('')}</div></div>
  <div class="row">${'caches' in self && navigator.serviceWorker?.controller ? '<button class="btn" id="indir">Bütün fotoğrafları indir</button>' : ''}<button class="btn" id="kredi">Fotoğraf kaynakları</button><button class="btn" id="yon">İçerik yönetimi</button><button class="btn" id="yedek">Yedek kopyala</button><button class="btn" id="geri">Yedekten yükle</button><button class="btn" id="sifir">Verilerimi sil</button></div>
  <p class="mut sm" style="margin-top:18px">${persistent ? 'Seçimlerin yalnızca bu cihazda saklanır.' : 'Tarayıcı kayda izin vermiyor; seçimlerin sayfa kapanınca silinir.'} ${nf(db.items.length)} içerik, ${Object.keys(db.subs).length} alt kategori.</p>`, d => {
    d.querySelectorAll('[data-sw]').forEach(b => (b.onclick = () => { const k = b.dataset.sw; settings[k] = !settings[k]; b.setAttribute('aria-checked', settings[k]); saveSettings(); sound('sec'); }));
    d.querySelectorAll('[data-l]').forEach(b => (b.onclick = () => { settings.layout = b.dataset.l; saveSettings(); d.querySelectorAll('[data-l]').forEach(x => x.setAttribute('aria-pressed', x === b)); }));
    $('#tema').onclick = e => { settings.theme = settings.theme === 'light' ? 'dark' : 'light'; e.currentTarget.setAttribute('aria-checked', settings.theme === 'light'); saveSettings(); applyTheme(); };
    $('#kredi').onclick = credits; $('#yon').onclick = () => { closeSheet(); nav('yonetim'); }; $('#yedek').onclick = () => copy(exportAll());
    $('#geri').onclick = () => { sheetBox('Yedekten yükle', `<p>Yedek metnini yapıştır. Şimdiki verilerinin yerine geçer.</p><label for="yt">Yedek</label><textarea id="yt" rows="6"></textarea><p id="yh" role="alert" class="mut"></p><div class="row"><button class="btn a" id="yy">Yükle</button></div>`); $('#yy').onclick = () => { try { importAll($('#yt').value); closeSheet(); applyTheme(); toast('Yedek yüklendi'); nav('gecmis'); } catch (e) { $('#yh').textContent = e instanceof SyntaxError ? 'Metin eksik ya da bozuk. Yedeğin tamamını yapıştır.' : e.message; } }; };
    $('#sifir').onclick = async () => { if (await ask('Bütün verilerin silinsin mi?', `${nf(data.total)} tercih, favori sıralaman ve turnuvaların silinir. Geri alınamaz.`, 'Sil')) { reset(); toast('Verilerin silindi'); nav('oyna'); } };
    if ($('#indir')) $('#indir').onclick = async e => { const b = e.currentTarget; b.disabled = true; const l = await (await fetch('data/gorseller.json')).json(), c = await caches.open('omubumu-g'); let n = 0; const w = async () => { for (let u; (u = l.shift()); n++, b.textContent = `%${Math.round(n / (n + l.length) * 100)}`) if (!(await c.match(u))) try { await c.add(u); } catch { /* sonraki sefere */ } }; await Promise.all([w(), w(), w(), w()]); b.textContent = 'Fotoğraflar hazır'; };
  });
}
function credits() {
  sheetBox('Fotoğraf kaynakları', `<p class="mut">Fotoğraflar Wikimedia Commons'tan, belirtilen lisanslarla; kart oranına göre kırpıldı. Logolar sahiplerinin markasıdır. Düz renkli başlık kartları oyunun kendi çizimidir, resmî logo değildir.</p>${Object.values(db.mains).filter(m => m.foto).map(m => `<details data-m="${esc(m.id)}"><summary>${esc(m.name)}<span class="mut">${m.foto}</span></summary><div class="sm"></div></details>`).join('')}`, d => d.querySelectorAll('details').forEach(x => (x.ontoggle = async () => { const o = $('div', x); if (!x.open || o.childElementCount) return; try { const l = await (await fetch(`data/kredi/${x.dataset.m}.json`)).json(); o.innerHTML = l.filter(x => !x[1].startsWith('kart:')).map(([n, f, by, lic, u]) => `<p style="margin-bottom:8px;overflow-wrap:anywhere"><a style="color:inherit" href="https://commons.wikimedia.org/wiki/File:${encodeURIComponent(f.replace(/ /g, '_'))}" target="_blank" rel="noopener"><b>${esc(n)}</b></a>: ${esc(by || 'yazar belirtilmemiş')}, ${/^https?:/.test(u) ? `<a style="color:inherit" href="${esc(u)}" target="_blank" rel="noopener">${esc(lic)}</a>` : esc(lic)}</p>`).join(''); } catch { o.textContent = 'Liste yüklenemedi. Bağlantını kontrol edip yeniden aç.'; } })));
}
async function admin() { const a = await import('./admin.js'); a.open({ screen, top, th, nav }); }

/* ---------- Açılış ---------- */
applyTheme();
addEventListener('gesturestart', e => document.body.classList.contains('oyun') && e.preventDefault()); // iOS iki parmakla yakınlaştırma oyun sırasında yanlışlıkla olmasın
load(p => ($('#yuk').style.width = p * 100 + '%')).then(() => {
  for (const s of [...sel]) if (!db.subs[s]) sel.delete(s);
  const h = location.hash.slice(1); go[Object.keys(HASH).find(k => HASH[k] === h && h) || 'oyna'](); net.connect();
  addEventListener('hashchange', () => { const k = Object.keys(HASH).find(k => HASH[k] === location.hash.slice(1)); if (k) nav(k); });
  if ('serviceWorker' in navigator && !window.claude && location.protocol === 'https:' || location.hostname === 'localhost') navigator.serviceWorker?.register('sw.js').catch(() => {});
}).catch(e => { console.error(e); $('#yukm').textContent = 'İçerikler yüklenemedi. Bağlantını kontrol edip sayfayı yenile.'; });
addEventListener('online', () => net.connect());
