// İçerik yönetimi. Değişiklikler bu cihazda "ek paket" olarak tutulur; dışa aktarılıp data/ek.json olarak ya da sunucuya yayınlanır.
import { db, apply, reindex, sheet, load } from './data.js';
import { kvGet, kvSet } from './store.js';
import { $, esc, nf, icon, fillPics, toast, copy, sheetBox, closeSheet, ask, pic } from './ui.js';
import { norm } from './engine.js';
import { apiBase, online } from './net.js';
let P, U, tab = 'ozet';
const blank = () => ({ mains: [], subs: [], items: [], edit: {}, del: [] });
export async function open(ui) { U = ui; P = Object.assign(blank(), await kvGet('ek')); draw(); }
async function commit(msg) { apply(P); reindex(); try { await kvSet('ek', P); toast(msg); } catch { toast('Kaydedilemedi: cihazda yer yok'); } }
const slug = s => norm(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48);
const subOpts = cur => Object.values(db.mains).map(m => `<optgroup label="${esc(m.name)}">${m.subs.map(s => `<option value="${esc(s)}" ${s === cur ? 'selected' : ''}>${esc(db.subs[s].name)}</option>`).join('')}</optgroup>`).join('');
const TABS = [['ozet', 'Rapor'], ['icerik', 'İçerikler'], ['kat', 'Kategoriler'], ['toplu', 'Toplu ekle'], ['denetim', 'Denetim'], ['yayin', 'Yayınla']];
function draw(t = tab) {
  tab = t; U.screen(`${U.top('İçerik yönetimi', 'oyna')}<div class="scroll">${TABS.map(([k, n]) => `<button class="chip" data-tab="${k}" aria-pressed="${k === t}">${n}</button>`).join('')}</div><div id="yo" style="margin-top:18px"></div>`, { dock: 1 });
  document.querySelectorAll('[data-tab]').forEach(b => (b.onclick = () => draw(b.dataset.tab))); ({ ozet, icerik, kat, toplu, denetim, yayin })[t]($('#yo')); fillPics($('#yo'));
}
function ozet(o) {
  const n = db.items.length, f = db.items.filter(x => x.img).length, ms = Object.values(db.mains).sort((a, b) => b.n - a.n), mx = ms[0].n, u = new Set(db.items.map(x => norm(x.name))).size;
  o.innerHTML = `<div class="nums"><div><b>${nf(n)}</b><span>içerik</span></div><div><b>${Object.keys(db.mains).length}</b><span>ana kategori</span></div><div><b>${Object.keys(db.subs).length}</b><span>alt kategori</span></div></div>
  <div class="nums"><div><b>${nf(u)}</b><span>farklı ad</span></div><div><b>${nf(f)}</b><span>fotoğraflı</span></div><div><b>%${Math.round(f / n * 100)}</b><span>fotoğraf oranı</span></div></div>
  <p class="note">Uzun vadeli hedef 20.000 içerik. Şu an hedefin %${(n / 200).toLocaleString('tr-TR', { maximumFractionDigits: 1 })} kadarı var.</p>
  <section><h2>Kategori kapsamı</h2><p class="mut sm" style="margin-bottom:8px">Sağdaki sayı: içerik / fotoğraflı</p>${ms.map(m => { const p = db.items.filter(x => x.main === m.id && x.img).length; return `<div class="cov"><span>${esc(m.name)}</span><div class="bar"><span style="width:${m.n / mx * 100}%"></span></div><span class="tn">${m.n}/${p}</span></div>`; }).join('')}</section>`;
}
function icerik(o) {
  o.innerHTML = `<input class="fld" id="q" placeholder="Ad ara" aria-label="Ad ara"><label for="fs">Alt kategori</label><select id="fs"><option value="">Hepsi</option>${subOpts()}</select><div class="row"><button class="btn a" id="yeni">Yeni içerik</button></div><p class="mut sm" id="say" style="margin:14px 0 6px"></p><div class="tbl" id="l"></div>`;
  const list = () => { const f = norm($('#q').value), s = $('#fs').value, r = db.items.filter(x => (!s || x.sub === s) && (!f || norm(x.name).includes(f))); $('#say').textContent = `${nf(r.length)} sonuç${r.length > 60 ? ', ilk 60 gösteriliyor' : ''}`; rows($('#l'), r.slice(0, 60)); };
  $('#q').oninput = $('#fs').onchange = list; $('#yeni').onclick = () => edit(null, $('#fs').value); list();
}
function rows(h, l, note) { h.innerHTML = l.map(x => `<button data-e="${esc(x.id)}">${U.th(x)}<span><strong>${esc(x.name)}</strong><small>${esc(note?.(x) || db.subs[x.sub].name)}</small></span><small>${x.pop}</small></button>`).join(''); fillPics(h); h.querySelectorAll('[data-e]').forEach(b => (b.onclick = () => edit(db.byId.get(b.dataset.e)))); }
function edit(x, sub) {
  let img = x?.img || null; const v = x || { name: '', pop: 50, country: '', era: '', tags: [], emoji: '', kaynak: '' };
  sheetBox(x ? 'İçeriği düzenle' : 'Yeni içerik', `<div id="on" style="width:150px;height:180px;border-radius:16px;overflow:hidden;margin:auto"></div>
  <label for="e1">Ad</label><input class="fld" id="e1" maxlength="64" value="${esc(v.name)}"><label for="e2">Alt kategori</label><select id="e2">${subOpts(x?.sub || sub)}</select>
  <label for="e3">Popülerlik (1-100)</label><input class="fld" id="e3" type="number" inputmode="numeric" min="1" max="100" value="${v.pop}"><label for="e4">Ülke kodu</label><input class="fld" id="e4" maxlength="2" value="${esc(v.country)}" placeholder="TR"><label for="e5">Dönem (yıl)</label><input class="fld" id="e5" type="number" value="${v.era ?? ''}">
  <label for="e6">Etiketler (virgülle)</label><input class="fld" id="e6" value="${esc(v.tags.join(', '))}"><label for="e7">Simge (fotoğraf yoksa)</label><input class="fld" id="e7" maxlength="8" value="${esc(v.emoji)}"><label for="e8">Kaynak</label><input class="fld" id="e8" value="${esc(v.kaynak || '')}" placeholder="Fotoğrafın adresi, sahibi ve lisansı">
  <label for="e9">Yeni fotoğraf</label><input class="fld" id="e9" type="file" accept="image/*"><label for="e10">ya da fotoğraf adresi</label><input class="fld" id="e10" type="url" value="${esc(img?.url?.startsWith('http') ? img.url : '')}" placeholder="https://"><p id="eh" class="mut" role="alert" style="margin-top:8px"></p>
  <div class="row">${x ? `<button class="btn" id="sil">İçeriği sil</button>${img ? '<button class="btn" id="fk">Fotoğrafı kaldır</button>' : ''}` : ''}<button class="btn a" id="kay">Kaydet</button></div>`);
  const show = () => $('#on').replaceChildren(pic({ ...v, main: x?.main, sub: x?.sub, emoji: $('#e7').value, name: $('#e1').value || '?', img })); show();
  $('#e9').onchange = async e => { try { const b = await createImageBitmap(e.target.files[0]), c = document.createElement('canvas'), W = 480, H = 600, s = Math.max(W / b.width, H / b.height); c.width = W; c.height = H; c.getContext('2d').drawImage(b, (W - b.width * s) / 2, (H - b.height * s) / 2, b.width * s, b.height * s); img = { url: c.toDataURL('image/jpeg', .8) }; show(); } catch { $('#eh').textContent = 'Bu dosya açılamadı. JPEG ya da PNG dene.'; } };
  $('#e10').onchange = e => { const u = e.target.value.trim(); if (!u) return; if (!/^https:\/\//.test(u)) return ($('#eh').textContent = 'Adres https:// ile başlamalı.'); img = { url: u }; show(); };
  if ($('#fk')) $('#fk').onclick = () => { img = null; show(); };
  if ($('#sil')) $('#sil').onclick = async () => { if (!await ask('İçerik silinsin mi?', x.name, 'Sil')) return; P.items = P.items.filter(i => i.id !== x.id); delete P.edit[x.id]; if (!P.del.includes(x.id)) P.del.push(x.id); await commit('Silindi'); draw(); };
  $('#kay').onclick = async () => {
    const n = { name: $('#e1').value.trim(), sub: $('#e2').value, pop: Math.max(1, Math.min(100, +$('#e3').value || 50)), country: $('#e4').value.trim().toUpperCase(), era: +$('#e5').value || null, tags: $('#e6').value.split(',').map(s => s.trim()).filter(Boolean), emoji: $('#e7').value.trim(), kaynak: $('#e8').value.trim(), img };
    if (!n.name) return ($('#eh').textContent = 'Bir ad yaz.'); const main = db.subs[n.sub].main, dup = db.items.find(i => i.main === main && i.id !== x?.id && norm(i.name) === norm(n.name));
    if (dup) return ($('#eh').textContent = `Bu kategoride zaten var: ${dup.name} (${db.subs[dup.sub].name}).`);
    if (x && !x.ek) { const fark = Object.fromEntries(Object.entries(n).filter(([k, v]) => JSON.stringify(v || '') !== JSON.stringify(x[k] || ''))); if (Object.keys(fark).length) P.edit[x.id] = { ...P.edit[x.id], ...fark }; } else { const id = x?.id || uid(main, n.name); P.items = P.items.filter(i => i.id !== id); P.items.push({ id, ...n }); P.del = P.del.filter(d => d !== id); }
    closeSheet(); await commit('Kaydedildi'); draw();
  };
}
function uid(main, name, taken = db.byId) { let id = main + '/' + (slug(name) || 'x'), k = 2; const b = id; while (taken.has(id)) id = b + '-' + k++; return id; }
function kat(o) {
  o.innerHTML = `<h2>Yeni ana kategori</h2><label for="k1">Ad</label><input class="fld" id="k1" maxlength="40"><label for="k2">Grup</label><select id="k2">${db.groups.map(g => `<option>${esc(g)}</option>`).join('')}</select><label for="k3">Fotoğraf yönü</label><select id="k3"><option value="dikey">Dikey (kişi, yemek, ürün)</option><option value="yatay">Yatay (araç, şehir, manzara)</option></select><div class="row"><button class="btn a" id="kb">Kategoriyi ekle</button></div>
  <section><h2>Yeni alt kategori</h2><label for="a1">Ana kategori</label><select id="a1">${Object.values(db.mains).map(m => `<option value="${esc(m.id)}">${esc(m.name)}</option>`).join('')}</select><label for="a2">Ad</label><input class="fld" id="a2" maxlength="40"><label for="a3">Soru</label><input class="fld" id="a3" maxlength="50" placeholder="Hangisini seçersin?"><label for="a4">Şununla da eşleşsin</label><select id="a4"></select><div class="row"><button class="btn a" id="ab">Alt kategoriyi ekle</button></div></section>`;
  const rel = () => { $('#a4').innerHTML = '<option value="">Yalnızca kendi içinde</option>' + db.mains[$('#a1').value].subs.map(s => `<option value="${esc(db.subs[s].rel)}">${esc(db.subs[s].name)}</option>`).join(''); }; rel(); $('#a1').onchange = rel;
  $('#kb').onclick = async () => { const name = $('#k1').value.trim(), id = slug(name); if (!id) return toast('Kategoriye bir ad yaz'); if (db.mains[id]) return toast('Bu kategori zaten var'); P.mains.push({ id, name, group: $('#k2').value, layout: $('#k3').value }); await commit('Kategori eklendi. Şimdi alt kategori ekle'); draw(); $('#a1').value = id; $('#a1').onchange(); };
  $('#ab').onclick = async () => { const main = $('#a1').value, name = $('#a2').value.trim(), id = main + '-' + slug(name); if (!name) return toast('Alt kategoriye bir ad yaz'); if (db.subs[id]) return toast('Bu alt kategori zaten var'); P.subs.push({ id, name, main, rel: $('#a4').value || id, q: $('#a3').value.trim() || 'Hangisini seçersin?' }); await commit('Alt kategori eklendi'); draw('icerik'); };
}
const ALAN = { ad: 'ad', name: 'name', altkategori: 'altKategori', sub: 'sub', populerlik: 'populerlik', pop: 'pop', ulke: 'ulke', country: 'country', donem: 'donem', era: 'era', etiketler: 'etiketler', tags: 'tags', simge: 'simge', emoji: 'emoji', gorsel: 'gorsel', kaynak: 'kaynak' };
export function parseCSV(t) { // tırnaklı alanları destekler; ayraç , ya da ;
  t = t.replace(/^\ufeff/, ''); const ilk = t.split('\n')[0], sep = [',', ';', '\t'].sort((a, b) => ilk.split(b).length - ilk.split(a).length)[0], R = [[]]; let c = '', q = false;
  for (let i = 0; i < t.length; i++) { const x = t[i]; if (q) { if (x === '"') t[i + 1] === '"' ? (c += '"', i++) : (q = false); else c += x; } else if (x === '"' && !c.trim()) { q = true; c = ''; } else if (x === sep) { R.at(-1).push(c); c = ''; } else if (x === '\n') { R.at(-1).push(c); c = ''; R.push([]); } else if (x !== '\r') c += x; }
  R.at(-1).push(c); const [h, ...b] = R.filter(r => r.some(x => x.trim())); return b.map(r => Object.fromEntries(h.map((k, i) => [ALAN[norm(k).replace(/ /g, '')] || k.trim(), (r[i] || '').trim()])));
}
/** Satırları doğrular: {ok:[], err:[]} */
export function validate(list, d = db) {
  const ok = [], err = [], seen = new Map(d.items.map(x => [x.main + '|' + norm(x.name), x.name])), ids = new Set(d.byId.keys()), bySub = new Map(), cift = new Set(); for (const s of Object.values(d.subs)) { const k = norm(s.name); bySub.has(k) ? cift.add(k) : bySub.set(k, s); } for (const s of Object.values(d.subs)) bySub.set(s.id, s);
  list.forEach((r, i) => {
    if (!r || typeof r !== 'object') return err.push(`${i + 1}. satır: içerik değil`);
    const name = String(r.ad ?? r.name ?? '').trim(), sb = String(r.altKategori ?? r.sub ?? '').trim(), s = bySub.get(sb) || bySub.get(norm(sb)), e = m => err.push(`${i + 1}. satır${name ? ` (${name})` : ''}: ${m}`);
    if (!name) return e('ad boş'); if (name.length > 64) return e('ad 64 karakterden uzun'); if (!s) return e(`alt kategori bulunamadı: ${sb || 'boş'}`);
    if (!d.subs[sb] && cift.has(norm(sb))) return e(`"${sb}" birden çok kategoride var, kimliğini yaz: ${Object.values(d.subs).filter(x => norm(x.name) === norm(sb)).map(x => x.id).join(' ya da ')}`);
    const k = s.main + '|' + norm(name); if (seen.has(k)) return e('mükerrer, zaten var'); seen.set(k, name);
    const url = String(r.gorsel ?? '').trim(); if (url && !/^https:\/\//.test(url)) return e('görsel adresi https:// ile başlamalı');
    const tags = r.etiketler ?? r.tags ?? [], id = uid(s.main, name, ids); ids.add(id);
    ok.push({ id, name, sub: s.id, pop: Math.max(1, Math.min(100, parseInt(r.populerlik ?? r.pop) || 50)), country: String(r.ulke ?? r.country ?? '').toUpperCase().slice(0, 2), era: parseInt(r.donem ?? r.era) || null, tags: Array.isArray(tags) ? tags.map(String) : String(tags).split(/[|,]/).map(x => x.trim()).filter(Boolean), emoji: String(r.simge ?? r.emoji ?? ''), kaynak: String(r.kaynak ?? ''), img: url ? { url } : null });
  }); return { ok, err };
}
function toplu(o) {
  o.innerHTML = `<p>JSON dizisi ya da başlık satırlı CSV yapıştır, istersen dosya seç.</p><p class="note sm" style="margin:12px 0;overflow-wrap:anywhere">ad, altKategori, populerlik, ulke, donem, etiketler, simge, gorsel, kaynak<br>Kuzu tandır, Kebaplar, 88, TR, , et|fırın, 🍖, ,</p><label for="tf">Dosya</label><input class="fld" type="file" id="tf" accept=".json,.csv,text/csv,application/json"><label for="tt">İçerik</label><textarea id="tt" rows="9"></textarea><div class="row"><button class="btn a" id="tk">Kontrol et</button></div><div id="ts" style="margin-top:16px"></div>`;
  $('#tf').onchange = async e => { $('#tt').value = await e.target.files[0].text(); };
  $('#tk').onclick = () => {
    let l; const t = $('#tt').value.trim(); try { l = /^[[{]/.test(t) ? JSON.parse(t) : parseCSV(t); if (!Array.isArray(l)) l = l.items || []; } catch { $('#ts').innerHTML = '<p class="note">JSON okunamadı. Virgül ve tırnakları kontrol et.</p>'; return; }
    const r = validate(l); $('#ts').innerHTML = `<p><b>${r.ok.length}</b> içerik eklenmeye hazır, <b>${r.err.length}</b> satır atlanacak.</p>${r.err.length ? `<div class="note sm" style="margin-top:10px">${r.err.slice(0, 30).map(esc).join('<br>')}</div>` : ''}${r.ok.length ? '<div class="row"><button class="btn a" id="te">Hazır olanları ekle</button></div>' : ''}`;
    if ($('#te')) $('#te').onclick = async () => { P.items.push(...r.ok); await commit(`${r.ok.length} içerik eklendi`); draw('ozet'); };
  };
}
export function near(items) { // yazımı çok yakın adlar: aynı ana kategoride, 1-2 harf farkı
  const by = {}, out = []; for (const x of items) { const n = norm(x.name).replace(/ /g, ''); if (n.length > 5) (by[x.main + n[0]] ||= []).push([n, x]); }
  const d1 = (a, b) => { if (Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, e = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++e > 1) return false; if (a.length >= b.length) i++; if (b.length >= a.length) j++; } return e + (a.length - i) + (b.length - j) <= 1; };
  for (const l of Object.values(by)) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) if (d1(l[i][0], l[j][0])) out.push([l[i][1], l[j][1]]); return out;
}
function denetim(o) {
  const ex = {}; for (const x of db.items) (ex[x.main + norm(x.name)] ||= []).push(x); const dup = [...Object.values(ex).filter(l => l.length > 1), ...near(db.items)].slice(0, 60), thin = Object.values(db.subs).filter(s => s.n < 8), bad = db.items.filter(x => !(x.pop >= 1 && x.pop <= 100) || x.name.length > 64 || (x.era && x.era > new Date().getFullYear() + 1)), no = db.items.filter(x => !x.img).sort((a, b) => b.pop - a.pop), nn = db.items.filter(x => !x.img && !x.emoji);
  const sec = (t, n, id) => `<details><summary>${t}<span class="mut">${nf(n)}</span></summary><div class="tbl" id="${id}"></div></details>`;
  o.innerHTML = sec('Yinelenmiş olabilecekler', dup.length, 'd1') + sec('Fotoğrafı olmayanlar', no.length, 'd2') + sec('Fotoğrafı ve simgesi olmayanlar', nn.length, 'd5') + sec('Alan hatası olanlar', bad.length, 'd3') + sec('8 içerikten az alt kategoriler', thin.length, 'd4') + `<div class="row"><button class="btn a" id="bz">Bozuk fotoğrafları tara</button></div><p id="bs" role="status" class="mut" style="margin-top:10px"></p><div class="tbl" id="bl"></div>`;
  rows($('#d1'), dup.flat(), x => `${db.subs[x.sub].name}`); rows($('#d2'), no.slice(0, 80)); rows($('#d5'), nn.slice(0, 80)); rows($('#d3'), bad); $('#d4').innerHTML = thin.map(s => `<p>${esc(db.mains[s.main].name)}: ${esc(s.name)} (${s.n})</p>`).join('') || '<p class="mut">Yok.</p>';
  $('#bz').onclick = async e => { e.currentTarget.disabled = true; const by = new Map(); for (const x of db.items) if (x.img) { const k = x.img.s || x.img.url; by.has(k) ? by.get(k).push(x) : by.set(k, [x]); } const l = [...by], N = l.length, broken = []; const w = async () => { for (let p; (p = l.pop());) { try { if (p[1][0].img.s) await sheet(p[0]); else await new Promise((ok, no) => { const i = new Image(); i.onload = ok; i.onerror = no; i.src = p[0]; }); } catch { broken.push(...p[1]); } if (!$('#bs')) return; $('#bs').textContent = `${N - l.length} / ${N} dosya kontrol edildi`; } }; await Promise.all([w(), w(), w(), w()]); if (!$('#bs')) return; $('#bs').textContent = broken.length ? `${broken.length} içeriğin fotoğrafı açılmıyor:` : `${N} fotoğraf dosyasının hepsi açılıyor.`; rows($('#bl'), broken); };
}
function yayin(o) {
  const n = P.mains.length + P.subs.length + P.items.length + Object.keys(P.edit).length + P.del.length, json = JSON.stringify(P);
  o.innerHTML = `<p>${n ? `Bu cihazda yayınlanmamış <b>${n}</b> değişiklik var.` : 'Bu cihazda bekleyen değişiklik yok.'}</p><p class="mut" style="margin-top:8px">Herkesin görmesi için paketi oyunun <b>data/ek.json</b> dosyasına kaydet ve manifest.json içindeki "ek" değerini true yap. Oy sunucusu kuruluysa buradan doğrudan yayınlayabilirsin.</p>
  <div class="row"><button class="btn a" id="yk" ${n ? '' : 'disabled'}>Paketi kopyala</button>${window.claude ? '' : `<a class="btn" id="yi" download="ek.json" href="${URL.createObjectURL(new Blob([json], { type: 'application/json' }))}">ek.json indir</a>`}<button class="btn" id="ys" ${n ? '' : 'disabled'}>Değişiklikleri geri al</button></div>
  ${online ? `<section><h2>Sunucuya yayınla</h2><label for="ya">Yönetici anahtarı</label><input class="fld" id="ya" type="password" autocomplete="off"><div class="row"><button class="btn a" id="yb">Yayınla</button></div></section>` : ''}`;
  $('#yk').onclick = () => copy(json); $('#ys').onclick = async () => { if (await ask('Bütün değişiklikler geri alınsın mı?', `${n} değişiklik bu cihazdan silinir.`, 'Geri al')) { await kvSet('ek', null); location.reload(); } };
  if ($('#yb')) $('#yb').onclick = async () => { try { const r = await fetch(apiBase() + '/api/ek', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + $('#ya').value }, body: json }); toast(r.ok ? 'Yayınlandı' : r.status === 401 ? 'Yönetici anahtarı yanlış' : 'Sunucu kabul etmedi'); } catch { toast('Sunucuya ulaşılamadı'); } };
}
