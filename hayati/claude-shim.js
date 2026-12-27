// Hayatı Güzelleştir · Claude bağlantısı (GitHub sürümü)
// Kendi Claude API anahtarın bu telefonda saklanır (localStorage 'hg-apikey'); başka hiçbir yere gönderilmez, yalnızca api.anthropic.com'a gider.
(function(){
  var KEY = null; try { KEY = localStorage.getItem('hg-apikey'); } catch(e) {}
  if (!KEY) return; // anahtar yoksa uygulama Claude'suz çalışır
  var MODELS = ['claude-sonnet-5-6', 'claude-sonnet-5-5'], mi = 0; try { mi = Math.min(MODELS.length - 1, +(localStorage.getItem('hg-model') || 0)); } catch(e) {}
  function b64(blob){ return new Promise(function(res, rej){ var r = new FileReader(); r.onload = function(){ res(String(r.result).split(',')[1] || ''); }; r.onerror = rej; r.readAsDataURL(blob); }); }
  function parseJSON(t){
    t = String(t || '').trim(); try { return JSON.parse(t); } catch(e) {}
    var m = t.match(/```(?:json)?\s*([\s\S]*?)```/); if (m) { try { return JSON.parse(m[1]); } catch(e) {} }
    // ilk tam {…} bloğunu parantez sayarak bul (sonrasındaki metin bozmasın)
    for (var a = t.indexOf('{'); a >= 0; a = t.indexOf('{', a + 1)) {
      var dep = 0, str = false, esc = false;
      for (var j = a; j < t.length; j++) { var ch = t[j];
        if (str) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') str = false; continue; }
        if (ch === '"') str = true; else if (ch === '{') dep++; else if (ch === '}') { dep--; if (!dep) { try { return JSON.parse(t.slice(a, j + 1)); } catch(e) {} break; } }
      }
    }
    throw { code: 'invalid_json', message: 'JSON bekleniyordu' };
  }
  async function json(prompt, o){
    o = o || {};
    try { if (localStorage.getItem('hg-keybad')) throw { code: 'auth', message: 'anahtar geçersiz' }; } catch(e) { if (e && e.code) throw e; }
    var content = [];
    var imgs = Array.isArray(o.images) ? o.images : (o.images ? [o.images] : []);
    for (var i = 0; i < imgs.length; i++) {
      var im = imgs[i]; if (!im) continue;
      var type = (im.type && /^image\/(jpeg|png|gif|webp)$/.test(im.type)) ? im.type : 'image/jpeg';
      content.push({ type: 'image', source: { type: 'base64', media_type: type, data: await b64(im) } });
    }
    content.push({ type: 'text', text: String(prompt) + '\n\nYanıtın yalnızca geçerli bir JSON nesnesi olsun; başka yazı ekleme.' });
    var maxT = 3000;
    for (var att = 0; att < 2; att++) {
    var resp;
    try {
      resp = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST', signal: o.signal,
        headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: MODELS[mi], max_tokens: maxT, messages: [{ role: 'user', content: content }] })
      });
    } catch(e) {
      if (o.signal && o.signal.aborted) throw { code: 'cancelled' };
      throw { code: navigator.onLine ? 'network' : 'offline', message: String(e && e.message || e) };
    }
    var body = null; try { body = await resp.json(); } catch(e) {}
    if (!resp.ok) {
      var msg = body && body.error && body.error.message || ('HTTP ' + resp.status);
      if ((resp.status === 404 || (resp.status === 400 && /model/i.test(msg))) && mi < MODELS.length - 1) { mi++; try { localStorage.setItem('hg-model', String(mi)); } catch(e) {} att--; continue; }
      var code = resp.status === 401 || resp.status === 403 ? 'auth' : resp.status === 429 ? 'rate_limited' : resp.status === 529 ? 'overloaded' : resp.status === 413 ? 'too_large' : resp.status === 400 ? (/image/i.test(msg) ? 'image_rejected' : 'invalid_request') : 'unknown';
      if (/credit balance|billing/i.test(msg)) code = 'credit';
      if (code === 'auth') { try { localStorage.setItem('hg-keybad', '1'); } catch(e) {} }
      throw { code: code, message: msg };
    }
    var text = (body && body.content || []).filter(function(c){ return c.type === 'text'; }).map(function(c){ return c.text; }).join('');
    if (body && body.stop_reason === 'max_tokens') { if (att === 0) { maxT = 8000; continue; } }
    return parseJSON(text);
    }
    throw { code: 'invalid_json', message: 'yanıt yarım kaldı' };
  }
  var sample = { json: json, limits: function(){ return Promise.resolve({ images: true }); } };
  window.claude = { use: function(c){ return Promise.resolve(c === 'sample' ? sample : null); } };
})();
