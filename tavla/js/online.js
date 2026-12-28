/*
 * Türk Tavlası — çevrim içi bağlantı (kodla karşılıklı oyun)
 * ---------------------------------------------------------------
 * Oda kuran oyuncu 0–9 arası tek rakamlık bir kod alır ve arkadaşına
 * gönderir; arkadaşı o rakama dokununca ikisi aynı odaya bağlanır. Oda
 * kuran beyaz, katılan siyah oynar. Arka planda her oda için rastgele bir
 * oda kimliği (rid), her cihaz için kalıcı bir oyuncu kimliği (pid)
 * üretilir: tek rakamlı kod yalnızca buluşma noktasıdır; görüntüler oda
 * kimliği tutmazsa yok sayılır, oyun başlayınca oda o rakibe kilitlenir.
 *
 * Taşıma: Claude'da paylaşılan sayfanın "room" yeteneği. Her oyuncu
 * oyunun son halini (anlık görüntü) kendi "presence" alanında yayınlar;
 * platform bunu karşı tarafa anında iletir, sonradan gelene ve yeniden
 * bağlanana da verir. Hangi görüntünün yeni olduğu (gid, seq) ile seçilir.
 *
 * Bu dosya kural bilmez; gelen veriyi yalnızca biçim olarak denetler.
 * Kural denetimi js/sync.js ile (kaydı motorla baştan oynatarak) yapılır.
 *
 * Taşıyıcılar: (1) Claude odası, (2) ?sunucu=wss://… verilirse
 * server/server.js bağımsız sunucusu, (3) ?yerel-oda ile aynı
 * tarayıcının sekmeleri arası test odası.
 *
 * Test için: adres ?yerel-oda içeriyorsa aynı tarayıcının sekmeleri
 * arasında BroadcastChannel ile çalışan yerel bir oda kullanılır.
 */
(function (root) {
  'use strict';

  // Kod tek rakamdır: 0–9. On oda vardır; oda kuran boş olanı alır.
  const CODE_CHARS = '0123456789';
  const CODE_LEN = 1;

  /** 0–9 rakamları rastgele sırayla (boş oda ararken denenecek sıra). */
  function codeOrder() {
    const d = CODE_CHARS.split('');
    const buf = new Uint32Array(d.length);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(buf);
    else for (let i = 0; i < d.length; i++) buf[i] = Math.floor(Math.random() * 4294967296);
    for (let i = d.length - 1; i > 0; i--) {
      const j = buf[i] % (i + 1);
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  }

  /** Kullanıcının yazdığı kodu düzeltir; tek rakam değilse null. */
  function cleanCode(text) {
    const s = String(text == null ? '' : text).replace(/\s/g, '');
    return /^[0-9]$/.test(s) ? s : null;
  }

  /* ---------------- Yerel test odası (BroadcastChannel) ---------------- */

  function localRoomNamespace() {
    const me = 'p' + Math.random().toString(36).slice(2, 10);
    return {
      join(name) {
        const ch = new BroadcastChannel('tavla-yerel-' + name);
        let mine = {};
        const others = new Map(); // peer → {presence, seen}
        const listeners = new Set();
        const list = () => [{ peer: me, isMe: true, sameTab: true, presence: mine }]
          .concat([...others.entries()].map(([peer, o]) => ({ peer, isMe: false, sameTab: false, presence: o.presence })));
        const fire = () => { const peers = list(); listeners.forEach((fn) => fn({ peers })); };
        let shut = false;
        const send = (type) => { if (!shut) ch.postMessage({ type, peer: me, presence: mine }); };
        ch.onmessage = (ev) => {
          const m = ev.data || {};
          if (!m.peer || m.peer === me) return;
          if (m.type === 'leave') { others.delete(m.peer); fire(); return; }
          const isNew = !others.has(m.peer);
          others.set(m.peer, { presence: m.presence || {}, seen: Date.now() });
          if (m.type === 'hello' || isNew) send('state');
          fire();
        };
        const beat = setInterval(() => {
          send('state');
          const now = Date.now();
          let changed = false;
          for (const [peer, o] of others) if (now - o.seen > 4000) { others.delete(peer); changed = true; }
          if (changed) fire();
        }, 1000);
        root.addEventListener('pagehide', () => send('leave'));
        setTimeout(() => send('hello'), 0);
        return Promise.resolve({
          presence(patch) {
            mine = Object.assign({}, mine);
            for (const k of Object.keys(patch)) {
              if (patch[k] === null) delete mine[k]; else mine[k] = patch[k];
            }
            send('state');
            return Promise.resolve();
          },
          onPeers(fn) {
            listeners.add(fn);
            setTimeout(() => fn({ peers: list() }), 0);
            return () => listeners.delete(fn);
          },
          leave() { send('leave'); shut = true; clearInterval(beat); ch.close(); listeners.clear(); return Promise.resolve(); },
        });
      },
    };
  }

  /* ---------------- Oda ---------------- */

  let roomPromise = null;

  /** ?sunucu=wss://… verilmişse bağımsız sunucunun adresi. */
  function serverUrl() {
    try {
      const v = new URLSearchParams(root.location.search).get('sunucu') || root.TAVLA_SUNUCU;
      return v && /^wss?:\/\/[^\s]+$/.test(v) ? v : null;
    } catch (e) {
      return null;
    }
  }
  function getRoomNamespace() {
    if (roomPromise) return roomPromise;
    const srv = serverUrl();
    if (srv && root.WebSocket) {
      roomPromise = Promise.resolve(wsRoomNamespace(srv));
    } else if (/[?&]yerel-oda\b/.test(root.location.search) && root.BroadcastChannel) {
      roomPromise = Promise.resolve(localRoomNamespace());
    } else if (root.claude && typeof root.claude.use === 'function') {
      roomPromise = Promise.resolve().then(() => root.claude.use('room')).catch(() => null)
        .then((r) => { if (!r) roomPromise = null; return r; }); // başarısız denetim saklanmaz: sonra yeniden denenir
    } else {
      roomPromise = Promise.resolve(null);
    }
    return roomPromise;
  }

  /** Çevrim içi oyun bu görünümde kullanılabilir mi? (Claude'da paylaşılan sayfa) */
  function available() {
    return getRoomNamespace().then((r) => !!r);
  }

  /* ---------------- Bağımsız sunucu (isteğe bağlı) ---------------- */

  /**
   * server/server.js ile konuşan oda. Arayüzü Claude odasıyla aynıdır
   * (join → presence / onPeers / leave). Adres sayfaya ?sunucu=wss://…
   * ile verilir. Sunucu her görüntüyü kural motoruyla denetler.
   */
  const JOIN_WAIT = 75000;

  /**
   * Ücretsiz sunucuyu uyandır: boşta kalınca uyur ve ilk istekte ~1 dk içinde
   * kalkar. Oyun açılır açılmaz çağrılır; kodla oyuna geçildiğinde hazır olur.
   */
  let lastWake = 0;
  function wake(url) {
    url = url || serverUrl();
    if (!url || !root.fetch || Date.now() - lastWake < 20000) return;
    lastWake = Date.now();
    const http = url.replace(/^ws/, 'http').replace(/\/?$/, '/') + 'saglik';
    try { root.fetch(http, { mode: 'no-cors', cache: 'no-store' }).catch(() => {}); } catch (e) { /* */ }
  }

  function wsRoomNamespace(url) {
    return {
      join(name) {
        return new Promise((resolve, reject) => {
          let ws = null;
          let mine = {};
          let me = null;
          let peers = [];
          let shut = false;
          let joined = false;
          let online = false;
          let tries = 0;
          let retryT = null;
          const listeners = new Set();
          const linkListeners = new Set();
          const rejectListeners = new Set();
          const fire = () => listeners.forEach((fn) => fn({ peers: peers.slice() }));
          const setLink = (on) => {
            if (on === online) return;
            online = on;
            linkListeners.forEach((fn) => fn(on));
          };
          const send = (m) => { if (!shut && ws && ws.readyState === 1) ws.send(JSON.stringify(m)); };
          // İlk bağlantı: ücretsiz sunucu uyuyorsa uyanması ~1 dk sürer; o süre boyunca
          // yeniden denenir, sonra hata verilir.
          const timer = setTimeout(() => {
            if (joined) return;
            shut = true;
            if (retryT) { clearTimeout(retryT); retryT = null; }
            reject(new Error('timeout'));
            try { ws.close(); } catch (e) { /* */ }
          }, JOIN_WAIT);
          const open = () => {
            try { ws = new root.WebSocket(url); } catch (e) {
              retry();
              return;
            }
            ws.onopen = () => send({ t: 'join', room: name, presence: mine });
            ws.onmessage = (ev) => {
              let m;
              try { m = JSON.parse(ev.data); } catch (e) { return; }
              if (m.t === 'joined') {
                me = m.me;
                tries = 0;
                setLink(true);
                if (!joined) { joined = true; clearTimeout(timer); resolve(api); }
              } else if (m.t === 'peers') {
                peers = (m.peers || []).map((p) => ({ peer: p.peer, isMe: p.peer === me, sameTab: p.peer === me, presence: p.presence || {} }));
                fire();
              } else if (m.t === 'reject') {
                // Sunucu son görüntümüzü kabul etmedi: oyun bunu kullanıcıya bildirir
                const reason = typeof m.reason === 'string' ? m.reason.slice(0, 120) : 'bilinmeyen neden';
                rejectListeners.forEach((fn) => fn(reason));
              }
            };
            ws.onclose = () => {
              if (shut) return;
              if (!joined) {
                // Sunucuya henüz ulaşılamadı (uyanıyor olabilir): kısa aralıkla yeniden dene
                wake(url);
                retry();
                return;
              }
              // Kendi bağlantımız koptu: rakip "ayrıldı" sayılmaz; yeniden bağlanılır.
              setLink(false);
              retry();
            };
          };
          const retry = () => {
            if (shut || retryT) return;
            const wait = Math.min(joined ? 8000 : 2000, 600 * Math.pow(1.7, tries++)); // uyanırken sık dene
            retryT = setTimeout(() => { retryT = null; if (!shut) open(); }, wait);
          };
          // Ağ geri gelince ya da uygulama öne gelince beklemeden dene
          const kick = () => {
            if (shut || online || !joined) return;
            if (retryT) { clearTimeout(retryT); retryT = null; }
            tries = 0;
            if (!ws || ws.readyState === 3) open();
          };
          root.addEventListener && root.addEventListener('online', kick);
          document.addEventListener && document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
          const api = {
            presence(patch) {
              mine = Object.assign({}, mine);
              for (const k of Object.keys(patch)) {
                if (patch[k] === null) delete mine[k]; else mine[k] = patch[k];
              }
              send({ t: 'presence', presence: mine });
              return Promise.resolve();
            },
            onPeers(fn) {
              listeners.add(fn);
              setTimeout(() => fn({ peers: peers.slice() }), 0);
              return () => listeners.delete(fn);
            },
            /** Sunucunun reddettiği görüntüler (neden metniyle). */
            onReject(fn) {
              rejectListeners.add(fn);
              return () => rejectListeners.delete(fn);
            },
            /** Kendi bağlantımızın durumu (true: bağlı). */
            onLink(fn) {
              linkListeners.add(fn);
              return () => linkListeners.delete(fn);
            },
            leave() {
              send({ t: 'leave' });
              shut = true;
              if (retryT) clearTimeout(retryT);
              root.removeEventListener && root.removeEventListener('online', kick);
              try { if (ws) ws.close(); } catch (e) { /* */ }
              listeners.clear();
              linkListeners.clear();
              return Promise.resolve();
            },
          };
          open();
        });
      },
    };
  }

  /* ---------------- Gelen anlık görüntüyü biçim olarak denetle ---------------- */

  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isDie = (v) => isInt(v, 1, 6);
  const isId = (v) => typeof v === 'string' && /^[a-z0-9]{6,40}$/.test(v);
  const okPos = (v) => v === 'bar' || v === 'off' || isInt(v, 0, 23);
  const cleanPacked = (a) => (Array.isArray(a) && a.length === 3 && okPos(a[0]) && okPos(a[1]) && isDie(a[2]) ? [a[0], a[1], a[2]] : null);
  function cleanMoves(list) {
    if (!Array.isArray(list) || list.length > 4) return null;
    const out = list.map(cleanPacked);
    return out.every(Boolean) ? out : null;
  }
  const cleanDice = (d) => (Array.isArray(d) && d.length === 2 && d.every(isDie) ? [d[0], d[1]] : null);

  /*
   * Ağ biçimi: Claude odasında bir oyuncunun "presence" bilgisi en çok 4 KB
   * olabilir. Uzun bir oyunun kaydı JSON olarak bunu aşıyor ve görüntü
   * gönderilemiyordu (oyun ortada takılıyordu). Kayıt bu yüzden kısa bir
   * metne sıkıştırılır: her el "p d1 d2" + hamle başına 3 harf
   * (nereden, nereye, zar; hane a–x, bar y, toplama z), eller "." ile ayrılır;
   * 900 harflik parçalar halinde gönderilir.
   */
  const POS = 'abcdefghijklmnopqrstuvwx';
  const posCh = (v) => (v === 'bar' ? 'y' : v === 'off' ? 'z' : POS[v]);
  const chPos = (c) => (c === 'y' ? 'bar' : c === 'z' ? 'off' : POS.indexOf(c));
  const TURN_RE = /^[01][1-6][1-6](?:[a-z][a-z][1-6]){0,4}$/;
  function packLog(log) {
    const txt = log.map((e) => '' + e.p + e.d[0] + e.d[1] + e.m.map((m) => posCh(m[0]) + posCh(m[1]) + m[2]).join('')).join('.');
    const out = [];
    for (let i = 0; i < txt.length; i += 900) out.push(txt.slice(i, i + 900));
    return out;
  }
  function unpackLog(L) {
    if (!Array.isArray(L) || L.length > 12 || !L.every((x) => typeof x === 'string' && x.length <= 1000)) return null;
    const txt = L.join('');
    if (!txt) return [];
    const log = [];
    for (const t of txt.split('.')) {
      if (!TURN_RE.test(t)) return null;
      const m = [];
      for (let i = 3; i < t.length; i += 3) m.push([chPos(t[i]), chPos(t[i + 1]), Number(t[i + 2])]);
      log.push({ p: Number(t[0]), d: [Number(t[1]), Number(t[2])], m });
    }
    return log;
  }
  /** Gönderilecek görüntü: kayıt sıkıştırılmış (L). */
  function toWire(snap) {
    if (!snap || !Array.isArray(snap.log)) return snap;
    const w = Object.assign({}, snap, { L: packLog(snap.log) });
    delete w.log;
    return w;
  }

  /** Rakipten gelen görüntü: biçimi bozuksa null döner. (Kural denetimi TavlaSync'te.) */
  function cleanSnap(s) {
    if (!s || typeof s !== 'object' || s.v !== 2) return null;
    if (s.log === undefined && s.L !== undefined) {
      const log = unpackLog(s.L);
      if (!log) return null;
      s = Object.assign({}, s, { log });
    }
    if (!isInt(s.gid, 1, 9e15) || !isInt(s.seq, 0, 1e9) || !isId(s.rid)) return null;
    if (!['opening', 'roll', 'move', 'over'].includes(s.phase)) return null;
    if (s.turn !== 0 && s.turn !== 1) return null;
    const st = s.state;
    if (!st || !Array.isArray(st.points) || st.points.length !== 24 ||
        !Array.isArray(st.bar) || st.bar.length !== 2 || !Array.isArray(st.off) || st.off.length !== 2) return null;
    if (!st.points.every((v) => isInt(v, -15, 15)) || !st.bar.every((v) => isInt(v, 0, 15)) ||
        !st.off.every((v) => isInt(v, 0, 15))) return null;
    const opening = cleanDice(s.opening);
    if (!opening || !Array.isArray(s.log) || s.log.length > 600) return null;
    const log = [];
    for (const e of s.log) {
      if (!e || (e.p !== 0 && e.p !== 1)) return null;
      const d = cleanDice(e.d);
      const m = cleanMoves(e.m);
      if (!d || !m) return null;
      log.push({ p: e.p, d, m });
    }
    const out = {
      v: 2, rid: s.rid, gid: s.gid, seq: s.seq, phase: s.phase, turn: s.turn, opening, log,
      state: { points: st.points.slice(), bar: st.bar.slice(), off: st.off.slice() },
      dice: null, moves: [],
    };
    if (s.dice != null) {
      out.dice = cleanDice(s.dice);
      if (!out.dice) return null;
    }
    if (s.moves != null) {
      out.moves = cleanMoves(s.moves);
      if (!out.moves) return null;
    }
    if (s.resign != null) {
      if (s.resign !== 0 && s.resign !== 1) return null;
      out.resign = s.resign;
    }
    if (s.match != null) {
      const m = s.match;
      if (!m || !isInt(m.to, 0, 25) || !Array.isArray(m.pts) || !m.pts.every((v) => isInt(v, 0, 99))) return null;
      out.match = { to: m.to, pts: m.pts.slice(0, 2) };
    }
    return out;
  }

  const newer = (a, b) => !b || a.gid > b.gid || (a.gid === b.gid && a.seq > b.seq);

  /** Rastgele kimlik (oda kimliği, oyuncu kimliği). */
  function randomId(n) {
    const buf = new Uint8Array(n || 10);
    if (root.crypto && root.crypto.getRandomValues) root.crypto.getRandomValues(buf);
    else for (let i = 0; i < buf.length; i++) buf[i] = Math.floor(Math.random() * 256);
    return Array.from(buf, (b) => (b % 36).toString(36)).join('');
  }

  /** Bu cihazın kalıcı oyuncu kimliği. */
  function playerId() {
    const KEY = 'tavla.pid';
    try {
      let v = root.localStorage.getItem(KEY);
      if (!isId(v)) { v = randomId(12); root.localStorage.setItem(KEY, v); }
      return v;
    } catch (e) {
      if (!playerId.mem) playerId.mem = randomId(12);
      return playerId.mem;
    }
  }

  /**
   * Odaya bağlan. role: 'host' (beyaz) ya da 'guest' (siyah).
   * handlers.onSnap(snap): rakipten daha yeni bir görüntü geldi (biçimi denetlenmiş).
   * handlers.onOpponent(present): rakip odada mı?
   * handlers.onConflict(kind): 'role' aynı rolde daha önce gelmiş biri var;
   *   'locked' oda sahibi başka bir rakiple oyunda.
   * handlers.onWant(gid): rakip yeni oyun onayı verdi (gid: bittiği oyun).
   * handlers.onReject(reason, kind): sunucu son görüntümüzü reddetti ('server') ya da oda sınırı aşıldı ('size').
   * opts.probe: oda kurarken önce bak; odada başka oyuncu varsa çık ve
   *   Error('busy') fırlat (başkasının oyununa karışmamak için).
   * opts.rid / opts.opponent: kaldığı yerden devam ederken eski oda ve rakip kimliği.
   */
  async function connect(code, role, handlers, opts) {
    opts = opts || {};
    const probe = !!opts.probe;
    const ns = await getRoomNamespace();
    if (!ns) throw new Error('unavailable');
    const room = await ns.join('tavla-' + code.toLowerCase());
    const pid = playerId();
    const joinedAt = Date.now();
    let rid = opts.rid || (role === 'host' ? randomId(10) : null);
    let locked = opts.opponent || null;
    let lastSeen = null;
    let present = null;
    let closed = false;
    let lastWant = null;
    let lastReact = null;
    let reactN = 0;
    const opp = role === 'host' ? 'guest' : 'host';
    const base = { app: 'tavla', v: 2, role, pid, t: joinedAt, rid, opp: locked, snap: null, want: null };
    await room.presence(base);
    let probing = probe;
    let latest = [];
    // Not: Claude odasında "isMe" aynı hesabın BÜTÜN açık sayfalarıdır (ikinci
    // telefon da). Rakip bu yüzden isMe ile değil, bu sekme (sameTab) ve
    // oyuncu kimliği (pid) ile ayırt edilir: aynı hesapla iki telefonda da oynanır.
    const valid = (p) => !p.sameTab && p.presence && p.presence.app === 'tavla' && p.presence.v === 2 &&
      isId(p.presence.pid) && p.presence.pid !== pid;
    const handlePeers = (peers) => {
      const others = peers.filter(valid);
      // Aynı rolde biri daha: önce gelen kalır (eşitlikte kimliği küçük olan).
      const rivals = others.filter((p) => p.presence.role === role && p.presence.pid !== pid);
      if (rivals.some((p) => p.presence.t < joinedAt || (p.presence.t === joinedAt && p.presence.pid < pid))) {
        if (handlers.onConflict) handlers.onConflict('role');
        return;
      }
      let cands = others.filter((p) => p.presence.role === opp);
      if (locked) cands = cands.filter((p) => p.presence.pid === locked);
      else cands.sort((a, b) => a.presence.t - b.presence.t);
      const o = cands[0] || null;
      if (o && role === 'guest') {
        // Oda sahibi başka bir rakibe kilitliyse bu oda bizim değil.
        const hostOpp = o.presence.opp;
        if (hostOpp && hostOpp !== pid) {
          if (handlers.onConflict) handlers.onConflict('locked');
          return;
        }
        if (isId(o.presence.rid) && rid !== o.presence.rid) {
          // Oda kimliği bir kez alındıktan sonra değişemez.
          if (rid) { if (handlers.onConflict) handlers.onConflict('locked'); return; }
          rid = o.presence.rid;
          room.presence({ rid }).catch(() => {});
        }
      }
      const here = !!o;
      if (here !== present) {
        const was = present;
        present = here;
        // İlk "yok" bildirilmez: rakip henüz hiç gelmedi, kopmadı.
        if ((was !== null || here) && handlers.onOpponent) handlers.onOpponent(here, o ? o.presence.pid : null);
      }
      if (!o) return;
      // Tepki: yalnızca sabit listeden bir sıra numarası gelir (serbest metin yok).
      const r = o.presence.react;
      if (r && typeof r === 'object' && isInt(r.i, 0, 40) && isInt(r.n, 1, 1e9) && r.n !== lastReact) {
        const first = lastReact === null;
        lastReact = r.n;
        // Bağlanınca odada kalmış eski tepki tekrar gösterilmez
        if (!first && handlers.onReact) handlers.onReact(r.i);
      } else if (!r && lastReact === null) {
        lastReact = 0;
      }
      const w = o.presence.want;
      if (isInt(w, 0, 9e15) && w !== lastWant) {
        lastWant = w;
        if (handlers.onWant) handlers.onWant(w);
      } else if (w == null) {
        lastWant = null;
      }
      // Aynı görüntü iki kez işlenmez. (Yenilik ve kural denetimi oyunda,
      // kabul edilmiş son görüntüye göre yapılır: büyük seq'li sahte bir
      // görüntü sonraki gerçek görüntüleri engelleyemez.)
      const s = cleanSnap(o.presence.snap);
      if (s && s.rid === rid && !(lastSeen && s.gid === lastSeen.gid && s.seq === lastSeen.seq)) {
        lastSeen = s;
        handlers.onSnap(s, o.presence.pid);
      }
    };
    // Kendi bağlantımız koptuğunda/geri geldiğinde (destekleyen odalarda)
    let unLink = null;
    if (typeof room.onLink === 'function') {
      unLink = room.onLink((on) => { if (!closed && handlers.onLink) handlers.onLink(on); });
    } else if (typeof room.onConnection === 'function') {
      // Claude odası: kısa kopmalar olağandır; ~2,5 sn süren kopukluk bildirilir.
      let downT = null;
      let reported = false;
      unLink = room.onConnection((on) => {
        if (closed) return;
        if (!on) {
          if (!downT && !reported) downT = setTimeout(() => { downT = null; reported = true; if (!closed && handlers.onLink) handlers.onLink(false); }, 2500);
        } else {
          if (downT) { clearTimeout(downT); downT = null; }
          if (reported) { reported = false; if (handlers.onLink) handlers.onLink(true); }
        }
      }, () => {});
    }
    let unReject = null;
    if (typeof room.onReject === 'function') {
      unReject = room.onReject((reason) => { if (!closed && handlers.onReject) handlers.onReject(reason, 'server'); });
    }
    const unsub = room.onPeers((change) => {
      if (closed) return;
      latest = change.peers || [];
      if (!probing) handlePeers(latest);
    }, (e) => {
      // Kalıcı hata (erişim yok / kaldırıldı): oyun bunu kullanıcıya söyler.
      if (!closed && handlers.onFatal) handlers.onFatal(e && e.code);
    });
    if (probe) {
      // Odadakiler bir iki saniye içinde gelir; bekle ve bak.
      await new Promise((r) => setTimeout(r, 2000));
      const busy = latest.some(valid) || latest.some((p) => !p.sameTab && p.presence && p.presence.app === 'tavla' && p.presence.pid !== pid);
      if (busy) {
        closed = true;
        try { unsub(); } catch (e) { /* yok say */ }
        await room.leave().catch(() => {});
        throw new Error('busy');
      }
      probing = false;
      handlePeers(latest);
    }
    return {
      code,
      role,
      pid,
      get rid() { return rid; },
      get opponent() { return locked; },
      /** Bu rakiple oyuna başlandı: odaya sonradan gelen başkaları kabul edilmez. */
      lock(opponentPid) {
        if (!isId(opponentPid) || locked === opponentPid) return;
        locked = opponentPid;
        room.presence({ opp: locked }).catch(() => {});
      },
      publish(snap) {
        if (closed) return;
        room.presence({ snap: toWire(snap) }).catch((e) => {
          // Bağlantı yoksa yeniden bağlanınca son hali gider; başka bir ret görünür olsun.
          if (e && e.code === 'invalid_argument') {
            if (root.console) console.warn('Görüntü gönderilemedi:', e.message);
            if (!closed && handlers.onReject) handlers.onReject('oyun kaydı odanın sınırını aştı', 'size');
          }
        });
      },
      react(i) {
        if (closed || !isInt(i, 0, 40)) return;
        room.presence({ react: { i, n: ++reactN + (joinedAt % 1e6) } }).catch(() => {});
      },
      want(gid) {
        if (closed) return;
        room.presence({ want: gid == null ? null : gid }).catch(() => {});
      },
      opponentHere: () => !!present,
      leave() {
        closed = true;
        try { unsub(); } catch (e) { /* yok say */ }
        try { if (unLink) unLink(); } catch (e) { /* yok say */ }
        try { if (unReject) unReject(); } catch (e) { /* yok say */ }
        return room.leave().catch(() => {});
      },
    };
  }

  root.TavlaOnline = { toWire, unpackLog, codeOrder, cleanCode, CODE_CHARS, available, connect, cleanSnap, newer, CODE_LEN, randomId, playerId, serverUrl, wake };
})(typeof window !== 'undefined' ? window : globalThis);
