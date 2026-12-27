// Hayatı Güzelleştir · GitHub sürümüne özel: Claude anahtarı, eski kayıtları getirme, yedek
(function(){
  var $ = function(s){ return document.querySelector(s); };
  var ls = { get: function(k){ try { return localStorage.getItem(k); } catch(e) { return null; } }, set: function(k, v){ try { localStorage.setItem(k, v); } catch(e) {} }, del: function(k){ try { localStorage.removeItem(k); } catch(e) {} } };
  var hasKey = !!ls.get('hg-apikey'), imported = !!ls.get('hg-imported');

  // İki kayıt kümesini birleştir: hiçbir taraftaki kayıt kaybolmasın
  function byKey(a, b, f){ var m = {}, out = []; (a || []).concat(b || []).forEach(function(x){ if (!x) return; var k = x[f]; if (k === undefined) { out.push(x); return; } m[k] = x; }); return out.concat(Object.keys(m).map(function(k){ return m[k]; })); }
  function mergeDay(n, c){
    if (!n) return c; if (!c) return n;
    ['water','coffee','tea','steps'].forEach(function(k){ if ((c[k] || 0) > (n[k] || 0)) n[k] = c[k]; });
    n.done = Array.from(new Set((n.done || []).concat(c.done || [])));
    n.supps = Array.from(new Set((n.supps || []).concat(c.supps || [])));
    n.eat = n.eat || {}; Object.keys(c.eat || {}).forEach(function(i){ var e = c.eat[i], o = n.eat[i]; if (e && (!o || (e.t || 0) > (o.t || 0))) n.eat[i] = e; });
    n.drinks = byKey(n.drinks, c.drinks, 't').sort(function(a, b){ return (a.t || 0) - (b.t || 0); });
    n.fixes = byKey(n.fixes, c.fixes, 't');
    Object.keys(c).forEach(function(k){ if (n[k] === undefined) n[k] = c[k]; });
    return n;
  }
  function mergeState(N, C){
    Object.keys(C.days || {}).forEach(function(d){ N.days[d] = mergeDay(N.days[d], C.days[d]); });
    N.bp = byKey(N.bp, C.bp, 't').sort(function(a, b){ return a.t - b.t; });
    N.log = byKey(N.log, C.log, 'id');
    N.asks = byKey(N.asks, C.asks, 't').sort(function(a, b){ return b.t - a.t; });
    N.meals = byKey(N.meals, C.meals, 't').sort(function(a, b){ return b.t - a.t; });
    N.wt = byKey(N.wt, C.wt, 'd');
    ['moves', 'gd', 'weeks'].forEach(function(k){ if (!C[k]) return; N[k] = N[k] || {}; Object.keys(C[k]).forEach(function(w){ N[k][w] = Object.assign({}, N[k][w] || {}, C[k][w]); }); });
    Object.keys(C).forEach(function(k){ if (N[k] === undefined) N[k] = C[k]; });
    return N;
  }
  function card(html){ var d = document.createElement('div'); d.className = 'card'; d.style.marginBottom = '18px'; d.innerHTML = html; return d; }
  var diger = $('#s-diger'); if (!diger) return;

  // 1) Eski kayıtları getir
  if (!imported) {
    var c1 = card('<h2 style="margin-top:0">📦 Eski kayıtlarını getir</h2><p class="sub">Claude’daki uygulamadaki tüm ölçümlerin, öğünlerin ve hedeflerin bu telefona taşınır. Sana verdiğim kodu yaz.</p>' +
      '<div style="display:flex;gap:8px;margin-top:10px"><input id="hgcode" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Kod" style="flex:1;min-width:0;font:inherit;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink)"><button class="b" id="hgget" type="button">Getir</button></div><p class="sub" id="hgmsg" style="margin-top:8px"></p>');
    diger.insertBefore(c1, diger.firstChild);
    $('#hgget').addEventListener('click', async function(){
      var m = $('#hgmsg'), code = ($('#hgcode').value || '').toLowerCase().replace(/[^a-z0-9]/g, ''); code = (code.match(/.{1,4}/g) || []).join('-');
      if (!code) { m.textContent = 'Önce kodu yaz.'; return; }
      m.textContent = 'Getiriyorum…';
      try {
        var r = await fetch('data.enc?' + Date.now(), { cache: 'no-store' }); if (!r.ok) throw new Error('dosya');
        var o = await r.json(), b = function(s){ return Uint8Array.from(atob(s), function(c){ return c.charCodeAt(0); }); };
        var base = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveKey']);
        var key = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b(o.salt), iterations: o.it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
        var plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b(o.iv) }, key, b(o.ct));
        var N = JSON.parse(new TextDecoder().decode(plain)); if (!N || !N.days) throw new Error('veri');
        var cur = null; try { cur = JSON.parse(ls.get('hg-state') || 'null'); } catch(e) {}
        if (cur && cur.days) N = mergeState(N, cur); // bu telefonda girilenleri koru
        N.v = Date.now(); ls.set('hg-state', JSON.stringify(N)); ls.set('hg-imported', String(Date.now()));
        m.textContent = 'Tamam! Kayıtların geldi, açılıyor…'; setTimeout(function(){ location.reload(); }, 700);
      } catch(e) { m.textContent = 'Kod yanlış ya da bağlantı yok. Kodu kontrol edip tekrar dene.'; }
    });
    // Bugün sayfasına kısa hatırlatma
    var bg = $('#s-bugun');
    if (bg) { var a = card('<b>📦 Eski kayıtların henüz gelmedi</b><p class="sub" style="margin:4px 0 0">Diğer sayfasında kodu yazıp tek dokunuşla getir.</p><button class="b" type="button" onclick="location.hash=\'#diger\'" style="margin-top:8px">Kayıtları getir →</button>'); a.style.borderColor = '#ffb020'; bg.insertBefore(a, bg.firstChild); }
  }

  // 2) Claude bağlantısı
  var c2 = card(''); diger.appendChild(c2);
  function drawKey(){
    var hk = !!ls.get('hg-apikey'), bad = !!ls.get('hg-keybad');
    c2.innerHTML = '<h2 style="margin-top:0">🤖 Claude bağlantısı</h2>' + (hk
      ? (bad ? '<p class="sub" style="color:#b3261e;font-weight:700">Anahtar geçersiz görünüyor; kaldırıp yeniden gir.</p>' : '<p class="sub">Bağlı ✓ Yorumlar ve fotoğraf okuma çalışıyor. Her yorum, Claude hesabından küçük bir ücret düşer.</p>') + '<button class="b" id="hgkdel" type="button" style="margin-top:8px">Anahtarı kaldır</button>'
      : '<p class="sub">Öğün yorumları, Sor bana ve tansiyon aletinden fotoğrafla okuma için kendi Claude API anahtarını gir. Anahtarı console.anthropic.com adresinden alırsın; yalnızca bu telefonda saklanır. Anahtar olmadan da uygulamanın geri kalanı çalışır.</p>' +
        '<div style="display:flex;gap:8px;margin-top:10px"><input id="hgkey" type="password" autocomplete="off" placeholder="sk-ant-…" style="flex:1;min-width:0;font:inherit;padding:12px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--ink)"><button class="b" id="hgksave" type="button">Kaydet</button></div><p class="sub" id="hgkmsg" style="margin-top:8px"></p>');
    if (hk) { $('#hgkdel').addEventListener('click', function(){ ls.del('hg-apikey'); ls.del('hg-keybad'); location.reload(); }); return; }
    $('#hgksave').addEventListener('click', async function(){
      var k = ($('#hgkey').value || '').trim(), m = $('#hgkmsg');
      if (!/^sk-ant-/.test(k)) { m.textContent = 'Anahtar “sk-ant-” ile başlamalı.'; return; }
      m.textContent = 'Deniyorum…';
      try {
        var r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': k, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' }, body: JSON.stringify({ model: 'claude-sonnet-5-6', max_tokens: 5, messages: [{ role: 'user', content: 'merhaba' }] }) });
        if (r.status === 401 || r.status === 403) { m.textContent = 'Anahtar geçersiz görünüyor.'; return; }
        var note = 'Bağlandı ✓ Açılıyor…';
        if (!r.ok) { var bd = null; try { bd = await r.json(); } catch(_) {} var em = (bd && bd.error && bd.error.message) || ''; if (/credit balance|billing/i.test(em)) { m.textContent = 'Anahtar doğru ama Claude hesabında kredi yok. console.anthropic.com’dan kredi yükleyip tekrar kaydet.'; return; } if (r.status !== 404 && !/model/i.test(em)) note = 'Kaydedildi. Claude şu an yoğun olduğu için denenemedi; ilk yorumda anlaşılır. Açılıyor…'; }
        ls.del('hg-keybad'); ls.set('hg-apikey', k); m.textContent = note; setTimeout(function(){ location.reload(); }, note.length > 30 ? 1800 : 600);
      } catch(e) { m.textContent = 'Bağlantı yok; internet açıkken tekrar dene.'; }
    });
  }
  drawKey();
  window.addEventListener('hashchange', function(){ if (location.hash === '#diger' && !document.querySelector('#hgkey:focus')) drawKey(); });

  // 3) Yedek
  var c3 = card('<h2 style="margin-top:0">💾 Yedek</h2><p class="sub">Kayıtların bu telefonda saklanır. Arada bir yedek indir; telefon değişirse yedekten yükle.</p><div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button class="b" id="hgbk" type="button">Yedeği indir</button><label class="b" style="cursor:pointer">Yedekten yükle<input type="file" id="hgrs" accept="application/json,.json" hidden></label></div><p class="sub" id="hgbmsg" style="margin-top:8px"></p>');
  diger.appendChild(c3);
  $('#hgbk').addEventListener('click', function(){
    var s = ls.get('hg-state') || '{}', a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([s], { type: 'application/json' })); a.download = 'hayati-yedek-' + new Date().toISOString().slice(0, 10) + '.json'; document.body.appendChild(a); a.click(); a.remove();
  });
  $('#hgrs').addEventListener('change', function(e){
    var f = e.target.files && e.target.files[0]; if (!f) return; var m = $('#hgbmsg');
    f.text().then(function(t){ var N = JSON.parse(t); if (!N || !N.days) throw 0; N.v = Date.now(); ls.set('hg-state', JSON.stringify(N)); ls.set('hg-imported', '1'); m.textContent = 'Yedek yüklendi, açılıyor…'; setTimeout(function(){ location.reload(); }, 600); }).catch(function(){ m.textContent = 'Bu dosya bir yedek değil.'; });
  });

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function(){});
})();
