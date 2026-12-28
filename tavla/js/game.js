/*
 * Türk Tavlası — oyun yöneticisi
 * ---------------------------------------------------------------
 * Sıra akışı, zar atma, adım adım hamleler, geri alma, bilgisayarın
 * hamlesi, aynı cihazda iki kişi, kodla çevrim içi oyun, maçlar
 * (5/7/11 puan), hızlı tavla, turnuva, Tavla Akademisi, kayıt ve
 * devam, istatistikler. Yasal hamleleri her zaman TavlaEngine'den alır;
 * kendisi kural uygulamaz.
 *
 * Oyunun tamamı bir kayıtla (açılış zarları + oynanmış eller) tutulur;
 * kaydetme, devam etme ve rakipten gelen görüntülerin doğrulanması bu
 * kaydın motorla yeniden oynatılmasıyla (TavlaSync) yapılır.
 */
(function (root) {
  'use strict';

  const E = root.TavlaEngine;
  const AI = root.TavlaAI;
  const AIR = root.TavlaAIRunner;
  const Sync = root.TavlaSync;
  const Stats = root.TavlaStats;
  const LESSONS = root.TavlaAcademy;
  const Sound = root.TavlaSound;
  const THEMES = root.TavlaThemes;
  const BoardView = root.TavlaBoardView;
  const Online = root.TavlaOnline;
  const WHITE = E.WHITE;
  const BLACK = E.BLACK;
  const LEVELS = AI.LEVELS;
  const LEVEL_NAMES = AI.LEVEL_NAMES;
  const ULTRA_TIME_MS = 2500;
  const TOUR_MATCH = 3;

  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ---------------- Ayarlar, skor, istatistik (kalıcı) ---------------- */

  function load(key, fallback) {
    try {
      const v = root.localStorage.getItem(key);
      return v == null ? fallback : JSON.parse(v);
    } catch (e) {
      return fallback;
    }
  }
  function save(key, value) {
    try {
      if (value == null) root.localStorage.removeItem(key);
      else root.localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* yok say */ }
  }

  const MODES = ['cpu', 'pvp', 'online', 'tour', 'academy'];
  const LENGTHS = ['single', 'quick', '5', '7', '11'];
  const settings = Object.assign({
    level: 'dahi', style: 'dengeli', mode: 'cpu', length: 'single', theme: 'ceviz',
    autoConfirm: false, autoRoll: false, opening: 'reroll', speed: 1, vibrate: true, reactions: true, arrows: false, zar: 'klasik', trays: true, voice: true,
  }, load('tavla.settings', {}));
  if (!THEMES.some((t) => t.id === settings.theme)) settings.theme = 'ceviz';
  if (!MODES.includes(settings.mode)) settings.mode = 'cpu';
  if (!LEVELS.includes(settings.level)) settings.level = 'dahi';
  if (!AI.STYLES[settings.style]) settings.style = 'dengeli';
  if (!LENGTHS.includes(String(settings.length))) settings.length = 'single';
  settings.length = String(settings.length);
  if (![0.6, 1, 1.4].includes(Number(settings.speed))) settings.speed = 1;
  const saveSettings = () => save('tavla.settings', settings);
  // Türk kuralı: açılışta büyük atan, açılış zarlarıyla başlar. Eski kayıtlı ayarlar bir kez buna geçirilir.
  // Rakibin hamle okları varsayılan olarak kapalı (isteyen ayarlardan açar)
  if (settings.arrowsV !== 2) { settings.arrows = false; settings.arrowsV = 2; saveSettings(); }
  if (settings.openingV !== 2) { settings.opening = 'use'; settings.openingV = 2; saveSettings(); }

  const savedScore = load('tavla.score', {});
  const score = { cpu: { w: 0, b: 0 }, pvp: { w: 0, b: 0 }, online: { w: 0, b: 0 } };
  for (const k of Object.keys(score)) if (savedScore[k]) Object.assign(score[k], savedScore[k]);
  if (typeof savedScore.you === 'number') { score.cpu.w = savedScore.you; score.cpu.b = savedScore.ai || 0; }

  let stats = Stats.normalize(load('tavla.stats', null));
  const saveStats = () => save('tavla.stats', stats);
  /** Skorun bir kez eklendiği oyunlar (çevrim içi: oda + oyun kimliği). */
  const counted = load('tavla.counted', []);

  let tour = Object.assign({ stage: 0, best: 0 }, load('tavla.tour', {}));
  if (!(tour.stage >= 0 && tour.stage < LEVELS.length)) tour.stage = 0;

  /* ---------------- Zar: kriptografik, yansız ---------------- */

  function rollDie() {
    if (root.crypto && root.crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      const limit = 4294967292; // 6'nın katı: modulo yanlılığı yok
      do { root.crypto.getRandomValues(buf); } while (buf[0] >= limit);
      return 1 + (buf[0] % 6);
    }
    return 1 + Math.floor(Math.random() * 6);
  }
  function rollPair() {
    const d = [rollDie(), rollDie()];
    Stats.recordRoll(stats, d[0], d[1]);
    saveStats();
    return d;
  }

  /* ---------------- Oyun durumu ---------------- */

  const G = {
    token: 0,
    mode: settings.mode,
    state: E.createInitialState(),
    phase: 'idle', // opening | roll | move | done | passing | cpu | remote | waiting | over | lesson
    turn: WHITE,
    dice: null,
    remaining: [],
    turnMoves: [],
    turnStart: null,
    undoStack: [],
    legal: [],
    selected: null,
    dests: new Map(),
    recent: new Set(),
    busy: false,
    autoTimer: null,
    slowTimer: null,
    talk: { said: new Set() }, // otomatik masa lafları: söylenmiş olaylar
    aiReactTurn: -9,
    // Kayıt
    gid: 0,
    seq: 0,
    opening: null,
    log: [],
    // Maç / turnuva / hızlı
    match: null,      // {to, pts:[beyaz, siyah]}
    quick: false,
    level: settings.level,
    style: settings.style,
    // Akademi
    lesson: -1,
    // Çevrim içi
    online: null,
    myColor: WHITE,
    lastSnap: null,   // son kabul edilmiş (bizim ya da rakibin) görüntü
    ownSnap: null,    // bizim son yayınladığımız görüntü
    pendingSnap: null,
    opponentHere: false,
    opponentPid: null,
    iWant: null,      // yeni oyun onayı verdiğimiz (biten) oyun
    oppWant: null,
  };

  const isHuman = (p) => G.mode === 'pvp' || (G.mode === 'online' ? p === G.myColor : p === WHITE);
  const localColor = () => (G.mode === 'online' ? G.myColor : WHITE);
  const nameOf = (p) => {
    if (G.mode === 'pvp') return p === WHITE ? 'Beyaz' : 'Siyah';
    if (G.mode === 'online') return p === G.myColor ? 'Siz' : 'Rakip';
    if (G.mode === 'academy') return p === WHITE ? 'Siz' : 'Rakip';
    return p === WHITE ? 'Siz' : LEVEL_NAMES[G.level];
  };
  const speedFactor = () => (G.quick ? 0.55 : Number(settings.speed) || 1);
  const spd = (ms) => ms * speedFactor();
  const autoRoll = () => settings.autoRoll || G.quick;
  const autoConfirm = () => settings.autoConfirm || G.quick;
  const usesSave = () => G.mode === 'cpu' || G.mode === 'pvp' || G.mode === 'tour';

  const view = new BoardView($('boardWrap'), $('board'), {
    onSelect: (key) => selectSource(key),
    onMove: (key, rect) => moveTo(key, rect),
  });
  view.vibrate = settings.vibrate !== false;
  view.traysAlways = settings.trays !== false;
  // Yakınlaştırmayı engelle (iPhone Safari user-scalable=no'yu her zaman dinlemez):
  // iki parmak hareketi ve çift dokunuşla büyütme kapalı.
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) {
    document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener('touchmove', (e) => {
    if (e.touches && e.touches.length > 1) e.preventDefault();
  }, { passive: false });
  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });
  // Çift dokunuş her ekranda (düğmeler dahil) büyütmesin. İkinci dokunuşun varsayılanı
  // engellenince tıklama da düşer; düğme/onay kutusu ise elle tıklanır.
  let lastTouchEnd = 0;
  document.addEventListener('touchend', (e) => {
    const now = Date.now();
    const t = e.target instanceof Element ? e.target : null;
    const typing = t && t.closest('select, textarea, input:not([type=checkbox]):not([type=radio]):not([type=button])');
    if (!typing && now - lastTouchEnd < 350 && e.changedTouches && e.changedTouches.length === 1) {
      e.preventDefault();
      const c = t && t.closest('button, a[href], label, input, [role=button], [role=radio], [role=menuitem], .zar-card, .model-card, .net-notice, [data-mode]');
      if (c && !c.disabled) c.click();
    }
    lastTouchEnd = now;
  }, { passive: false });
  // Zar sesi, zarların tahtaya değdiği anlarda (canlandırmanın kendisi bildirir)
  view.onDiceSound = (hits) => Sound.diceHits(hits);
  // Titreşim desteklemeyen cihazlarda (ör. iPhone Safari, masaüstü) ayar gizlenir
  if (!(root.navigator && typeof root.navigator.vibrate === "function")) { const vr = document.getElementById("vibrateRow"); if (vr) vr.hidden = true; }

  function vm() {
    const sources = new Set();
    if (G.phase === 'move' && !G.busy) for (const m of G.legal) sources.add(String(m.from));
    const arrows = settings.arrows === false ? null : lastArrows();
    const recent = new Set(G.recent);
    if (arrows) for (const m of arrows.moves) { recent.add(String(m.from)); if (m.to !== E.OFF) recent.add(String(m.to)); }
    return { player: G.turn, sources, selected: G.selected, dests: G.dests, recent, arrows };
  }

  /**
   * Rakibin son eli (oklarla gösterilir). Bilgisayar ya da çevrim içi rakip
   * oynarken canlı; sıra size geçince siz ilk taşı oynayana kadar durur.
   * İki kişilik oyunda her oyuncu diğerinin son elini görür.
   */
  function lastArrows() {
    if (G.mode === 'academy' || G.phase === 'opening' || G.phase === 'over') return null;
    if (!isHuman(G.turn)) {
      if (G.turnMoves.length) return { p: G.turn, moves: G.turnMoves.slice() };
      return null;
    }
    if (G.turnMoves.length) return null;
    const e = G.log[G.log.length - 1];
    if (!e || e.p === G.turn || !e.m.length) return null;
    if (G.mode !== 'pvp' && isHuman(e.p)) return null;
    return { p: e.p, moves: e.m.map(Sync.unpackMove).filter(Boolean) };
  }

  function render() {
    view.render(G.state, vm());
    updatePanel();
  }

  function updatePanel() {
    let w; let b;
    if (G.match) { w = G.match.pts[WHITE]; b = G.match.pts[BLACK]; } else {
      const sc = score[G.mode] || { w: 0, b: 0 };
      w = sc.w; b = sc.b;
    }
    // Solda her zaman "siz": çevrim içinde siyahla oynarken taraflar yer değiştirir.
    const L = G.mode === 'online' && G.myColor === BLACK ? BLACK : WHITE;
    const pts = [w, b];
    $('scoreWhite').textContent = pts[L];
    $('scoreBlack').textContent = pts[1 - L];
    $('nameWhite').textContent = nameOf(L);
    $('nameBlack').textContent = nameOf(1 - L);
    $('dotLeft').className = 'score-dot ' + (L === WHITE ? 'white' : 'black');
    $('dotRight').className = 'score-dot ' + (L === WHITE ? 'black' : 'white');
    $('scoreBox').classList.toggle('hide-score', G.mode === 'academy');
    $('scoreBox').setAttribute('aria-label', 'Skor: ' + nameOf(L) + ' ' + pts[L] + ', ' + nameOf(1 - L) + ' ' + pts[1 - L]);
    $('matchTo').textContent = G.match ? '/' + G.match.to : '';
    // Akademide yok; çevrim içinde rakip yokken tepki kimseye ulaşmaz
    document.querySelector('.react-wrap').hidden = G.mode === 'academy' || (G.mode === 'online' && !G.opponentHere);
    $('undoBtn').disabled = !((G.phase === 'move' || G.phase === 'done') && G.undoStack.length > 0 && !G.busy);
    $('resignBtn').hidden = !(canResign() && hopelessFor(resignerColor()));
  }

  /**
   * Oyunun sonucu belli mi: taşlar artık birbirine değmiyor (kırma ihtimali
   * yok) ve p'nin rakibi yarışta açık ara önde. Sıra p'deyse ona bir zar
   * (yaklaşık 8 hane) avans verilir.
   */
  function hopelessFor(p, st) {
    st = st || G.state;
    if (!st || st.bar[0] > 0 || st.bar[1] > 0) return false;
    let wMax = -1, bMin = 24, wPip = 0, bPip = 0;
    for (let i = 0; i < 24; i++) {
      const n = st.points[i];
      if (n > 0) { wMax = Math.max(wMax, i); wPip += n * (i + 1); }
      else if (n < 0) { bMin = Math.min(bMin, i); bPip += -n * (24 - i); }
    }
    if (wMax >= bMin) return false; // temas sürüyor
    const mine = (p === WHITE ? wPip : bPip) - (G.turn === p ? 8 : 0);
    const theirs = p === WHITE ? bPip : wPip;
    if (theirs === 0) return false;
    return mine - theirs >= 10 + theirs * 0.25;
  }

  function pill(text, thinking) {
    const el = $('turnPill');
    el.textContent = '';
    if (thinking) {
      const sp = document.createElement('span');
      sp.className = 'spinner';
      sp.setAttribute('aria-hidden', 'true');
      el.appendChild(sp);
    }
    // Dar ekranda uzun yazı skoru kapatmasın: "Ultra Dahi düşünüyor" → "Düşünüyor"
    const narrow = root.innerWidth < 520;
    el.appendChild(document.createTextNode(thinking && narrow ? 'Düşünüyor' : text));
    el.title = text;
    el.classList.toggle('pill-black', G.turn === BLACK && G.phase !== 'over' && G.phase !== 'opening');
    fitPill(el);
  }

  /** Yazı sığmazsa (ör. çevrim içi rozetiyle) yazıyı adım adım küçült: "SIRA RAKİPT…" olmasın. */
  function fitPill(el) {
    el.style.fontSize = '';
    el.style.letterSpacing = '';
    el.style.paddingLeft = el.style.paddingRight = '';
    let fs = parseFloat(getComputedStyle(el).fontSize) || 12;
    for (let k = 0; k < 8 && el.scrollWidth > el.clientWidth + 1 && fs > 8.5; k++) {
      fs -= 0.75;
      el.style.fontSize = fs + 'px';
      el.style.letterSpacing = '0';
      el.style.paddingLeft = el.style.paddingRight = '7px';
    }
  }

  function turnPillText() {
    if (G.mode === 'pvp') return G.turn === WHITE ? 'Sıra beyazda' : 'Sıra siyahta';
    if (G.mode === 'online') return G.turn === G.myColor ? 'Sıra sizde' : 'Sıra rakipte';
    return G.turn === WHITE ? 'Sıra sizde' : 'Sıra bilgisayarda';
  }

  function status(text) {
    $('status').textContent = text;
  }

  function setAction(label, handler) {
    const b = $('actionBtn');
    b.onclick = handler || null;
    b.hidden = !label;
    if (label) b.textContent = label;
  }

  const diceText = (d) => d[0] + '-' + d[1];

  /** p'nin barda taşı var ve giriş hanelerinin hepsi rakipçe tutulmuş mu (kapılar kapalı: hiçbir zar giremez). */
  function doorClosedFor(p, st) {
    st = st || G.state;
    if (!st || !(st.bar[p] > 0)) return false;
    return p === WHITE ? [18, 19, 20, 21, 22, 23].every((i) => st.points[i] <= -2)
      : [0, 1, 2, 3, 4, 5].every((i) => st.points[i] >= 2);
  }

  function showDice(player) {
    if (!G.dice) { view.clearDice(); return; }
    const all = E.expandDice(G.dice[0], G.dice[1]);
    const rem = G.remaining.slice();
    const used = all.map((v) => {
      const k = rem.indexOf(v);
      if (k >= 0) { rem.splice(k, 1); return false; }
      return true;
    });
    view.setDice(all, used, all.map(() => player));
  }

  function clearAutoTimer() {
    if (G.autoTimer) { clearTimeout(G.autoTimer); G.autoTimer = null; }
  }

  /* ---------------- Kayıt: görüntü üretme, kaydetme, geri yükleme ---------------- */

  function buildSnap(phase) {
    return {
      v: 2,
      rid: G.online ? G.online.rid : 'yerel0',
      gid: G.gid,
      seq: G.seq,
      phase,
      turn: G.turn,
      opening: G.opening ? G.opening.slice() : null,
      log: G.log.map((e) => ({ p: e.p, d: e.d.slice(), m: e.m.map((x) => x.slice()) })),
      dice: phase === 'move' && G.dice ? G.dice.slice() : null,
      moves: phase === 'move' ? Sync.packMoves(G.turnMoves) : [],
      state: E.cloneState(G.state),
      match: G.match ? { to: G.match.to, pts: G.match.pts.slice() } : null,
      resign: phase === 'over' && G.resigned != null ? G.resigned : null,
    };
  }

  /** Oyunun o anki halini kaydet (yerel) ya da rakibe bildir (çevrim içi). */
  function publish(phase, opts) {
    if (!G.opening) return;
    if (G.mode === 'online') {
      if (!G.online) return;
      G.seq++;
      const snap = buildSnap(phase);
      G.lastSnap = snap;
      G.ownSnap = snap;
      G.online.publish(snap);
      saveOnline();
    } else if (usesSave()) {
      const snap = buildSnap(phase);
      // Bilgisayarın süren eli kaydedilmez: devam edildiğinde aynı zarla baştan oynar.
      if (opts && opts.cpu) snap.moves = [];
      if (opts && opts.cpu) snap.state = E.cloneState(G.turnStart);
      saveLocal(snap);
    }
  }

  function saveLocal(snap) {
    save('tavla.game', {
      v: 2, mode: G.mode, level: G.level, style: G.style, quick: G.quick, match: G.match, snap,
    });
  }

  function loadLocal() {
    const g = load('tavla.game', null);
    if (!g || g.v !== 2 || !['cpu', 'pvp', 'tour'].includes(g.mode)) return null;
    if (g.snap) {
      const rep = Sync.replay(g.snap);
      if (!rep.ok || rep.result) return g.match && g.match.pts && !matchDone(g.match) ? Object.assign(g, { snap: null }) : null;
      g.rep = rep;
    } else if (!g.match || matchDone(g.match)) {
      return null;
    }
    return g;
  }

  const matchDone = (m) => !!m && (m.pts[0] >= m.to || m.pts[1] >= m.to);

  /** Kayıttan (motorla yeniden oynatılmış) konuma geç. */
  function restoreFrom(snap, rep) {
    // Aynı oyunda sıra numarası geri gitmez (kuyruktaki görüntü için ayrılmış olabilir)
    G.seq = snap.gid === G.gid ? Math.max(G.seq, snap.seq) : snap.seq;
    G.gid = snap.gid;
    G.opening = snap.opening.slice();
    G.log = snap.log.map((e) => ({ p: e.p, d: e.d.slice(), m: e.m.map((x) => x.slice()) }));
    G.state = rep.state;
    G.turn = rep.turn;
    G.turnStart = rep.turnStart;
    G.dice = rep.dice;
    G.remaining = rep.remaining.slice();
    G.turnMoves = rep.moves.slice();
    G.undoStack = [];
    // Geri alma yığınını yeniden kur
    let s = rep.turnStart;
    let rem = rep.dice ? E.expandDice(rep.dice[0], rep.dice[1]) : [];
    const done = [];
    for (const m of rep.moves) {
      G.undoStack.push({ state: s, remaining: rem.slice(), turnMoves: done.slice() });
      s = E.applyMove(s, rep.turn, m);
      rem = E.removeDie(rem, m.die);
      done.push(m);
    }
    G.recent = new Set();
    G.selected = null;
    G.dests = new Map();
    G.legal = [];
    // Başka bir oyundan (ya da sayfa yeniden açılınca) bu oyuna geçildi: geçmiş olaylar yeniden söylenmesin
    if (G.talk.gid !== snap.gid) {
      G.talk = { said: new Set(), gid: snap.gid };
      talkTurn(true);
      for (let k = 0; k <= G.log.length; k++) for (const c of [WHITE, BLACK]) G.talk.said.add('dbl' + c + ':' + k);
      if (snap.phase === 'over') G.talk.said.add('win');
    }
  }

  /* ---------------- Yeni oyun ve açılış ---------------- */

  function resetBoard() {
    Object.assign(G, {
      state: E.createInitialState(), phase: 'opening', turn: WHITE, dice: null, remaining: [],
      turnMoves: [], turnStart: null, undoStack: [], legal: [], selected: null, dests: new Map(),
      recent: new Set(), busy: false, pendingSnap: null, opening: null, log: [], resigned: null,
      talk: { said: new Set() }, aiReactTurn: -9,
    });
    clearSlow();
  }

  function cancelWork() {
    G.token++;
    clearSlow();
    AIR.cancel();
    clearAutoTimer();
    view.cancelAnimations();
    Sound.stopPending();
  }

  async function newGame() {
    preloadVoices();
    if (G.mode === 'online' && G.myColor !== WHITE) return; // yeni oyunu oda sahibi başlatır
    if (G.mode === 'academy') { startLesson(G.lesson < 0 ? 0 : G.lesson); return; }
    if (G.match && matchDone(G.match)) {
      if (G.mode === 'tour') { startTour(); return; }
      G.match = { to: G.match.to, pts: [0, 0] };
    }
    cancelWork();
    const tok = G.token;
    closeDialogs();
    resetBoard();
    G.gid = Math.max(Date.now(), G.gid + 1);
    G.talk.gid = G.gid;
    G.seq = 0;
    G.iWant = null;
    G.oppWant = null;
    if (G.mode === 'online') {
      $('codeCard').hidden = true;
      if (G.online && G.opponentPid) G.online.lock(G.opponentPid);
      if (G.online) G.online.want(null);
    }
    setAction(null);
    view.clearDice();
    render();
    pill('Açılış');

    // Her oyuncu kendi zarını kendi tarafına atar: önce siz (iki kişilikte Beyaz), sonra rakip.
    const first = G.mode === 'pvp' ? WHITE : localColor();
    let w;
    let b;
    if (G.mode === 'online') {
      // Çevrim içi: açılış önce belirlenir ve hemen yayınlanır/kaydedilir (canlandırma sırasında
      // sayfa yenilense de oyun kaybolmaz). Canlandırma ve bekleme boyunca gelen görüntüler
      // kuyrukta bekler; açılış bitince sırayla uygulanır.
      do { w = rollDie(); b = rollDie(); } while (w === b);
      G.opening = [w, b];
      G.turn = w > b ? WHITE : BLACK;
      G.busy = true;
      publish('roll');
      for (const p of [first, 1 - first]) {
        status(openingRollText(p));
        await view.rollAnimation([p === WHITE ? w : b], [p], spd(900), { left: openingLeft(p) });
        if (tok !== G.token) return;
      }
    } else {
      for (;;) {
        const got = {};
        for (const p of [first, 1 - first]) {
          got[p] = await openingRoll(p, tok);
          if (got[p] == null || tok !== G.token) return;
        }
        [w, b] = [got[WHITE], got[BLACK]];
        if (w !== b) break;
        status('İki taraf da ' + w + ' attı; açılış zarı yeniden atılacak.');
        await sleep(spd(1300));
        if (tok !== G.token) return;
        view.clearDice();
      }
    }
    const starter = w > b ? WHITE : BLACK;
    G.opening = [w, b];
    G.turn = starter;
    const who = G.mode === 'pvp' ? nameOf(starter) + ' başlıyor.' : (starter === localColor() ? 'Siz başlıyorsunuz!' : nameOf(starter) + ' başlıyor.');
    status(nameOf(WHITE) + ' ' + w + ', ' + nameOf(BLACK) + ' ' + b + ' attı. ' + who);
    await sleep(spd(1400));
    if (tok !== G.token) return;
    view.clearDice();
    G.busy = false;
    startTurn(starter, null); // açılış zarlarıyla başlama kuralını startTurn uygular
    flushRemote(); // açılış sırasında gelen (ör. hızlı rakibin ilk hamlesi) görüntü
  }

  /** Açılış zarı sol yarıma mı düşer: kendi zarınız sağda, karşı tarafınki solda. */
  function openingLeft(p) {
    return p !== (G.mode === 'pvp' ? WHITE : localColor());
  }

  /** Açılışta bir oyuncu tek zarını kendi tarafına atar. İnsan oyuncu "Zar at"a basar;
   *  bilgisayar (ve çevrim içi oyunda oda sahibinin cihazı) kendiliğinden atar. */
  function openingRoll(p, tok) {
    return new Promise((resolve) => {
      let went = false;
      const go = async () => {
        if (went || tok !== G.token) return;
        went = true;
        clearAutoTimer();
        setAction(null);
        const v = rollDie();
        await view.rollAnimation([v], [p], spd(900), { left: openingLeft(p) });
        resolve(tok === G.token ? v : null);
      };
      const tap = G.mode !== 'online' && isHuman(p) && !autoRoll();
      if (tap) {
        setAction('🎲 Zar at', go);
        status(G.mode === 'pvp' ? nameOf(p) + ', açılış zarını atın. Büyük atan başlar.'
          : 'Açılış zarınızı atın. Büyük atan başlar.');
      } else {
        status(openingRollText(p));
        G.autoTimer = setTimeout(go, spd(isHuman(p) ? 350 : 650));
      }
    });
  }

  const openingRollText = (p) => (isHuman(p) && G.mode !== 'pvp' ? 'Açılış zarınız atılıyor…' : nameOf(p) + ' açılış zarını atıyor…');

  /** Açılışı kazananın ilk eli açılış zarlarıyla oynanır (çevrim içi her zaman). */
  function openingDice(p) {
    if (!G.opening || G.log.length || G.mode === 'academy') return null;
    if (G.mode !== 'online' && settings.opening !== 'use') return null;
    const [w, b] = G.opening;
    if ((w > b ? WHITE : BLACK) !== p) return null;
    return p === WHITE ? [w, b] : [b, w];
  }

  function startTurn(p, presetDice) {
    if (!presetDice && (G.mode !== 'online' || isHuman(p))) presetDice = openingDice(p);
    G.turn = p;
    talkTurn();
    armSlow();
    G.selected = null;
    G.dests = new Map();
    G.legal = [];
    G.turnStart = G.state;
    G.turnMoves = [];
    G.undoStack = [];
    pill(turnPillText());
    if (G.mode === 'online' && !isHuman(p)) {
      G.phase = 'remote';
      G.dice = null;
      G.remaining = [];
      view.clearDice();
      setAction(null);
      render();
      // Aynı durum (açılışta newGame) az önce yayınlandıysa yeniden yayınlama: sıra numarası boşuna ilerlemesin
      const o = G.ownSnap;
      if (!(o && o === G.lastSnap && o.gid === G.gid && o.phase === 'roll' && o.turn === p && o.log.length === G.log.length)) publish('roll');
      status(G.opponentHere ? 'Rakip zar atıyor…' : 'Sıra rakipte. Rakibin bağlanması bekleniyor…');
      return;
    }
    if (G.mode !== 'online') { G.dice = null; publish('roll'); }
    if (!isHuman(p)) {
      cpuTurn(presetDice);
      return;
    }
    if (presetDice) {
      beginHumanMove(presetDice);
      return;
    }
    G.phase = 'roll';
    G.dice = null;
    view.clearDice();
    // Kapılar kapalı: zar atmanın anlamı yok, sıra hemen geçer
    if (doorClosedFor(p)) { humanRoll(); return; }
    // Otomatik zar açıksa "Zar at" düğmesi hiç gösterilmez (bir an görünüp kaybolmasın)
    setAction(autoRoll() ? null : '🎲 Zar at', humanRoll);
    render();
    status(autoRoll() ? (G.mode === 'pvp' ? nameOf(p) + ' zar atıyor…' : 'Zar atılıyor…')
      : (G.mode === 'pvp' ? nameOf(p) + ' zar atsın.' : 'Sıra sizde — zar atın.'));
    if (autoRoll()) G.autoTimer = setTimeout(() => { if (G.phase === 'roll') humanRoll(); }, spd(350));
  }

  /* ---------------- İnsan oyuncu (her iki renk) ---------------- */

  async function humanRoll() {
    if (G.phase !== 'roll' || G.busy) return;
    clearAutoTimer();
    const tok = G.token;
    const p = G.turn;
    G.busy = true; // canlandırma sürerken yeniden zar atılamaz
    setAction(null);
    const d = rollPair();
    // Zar, canlandırmadan ÖNCE belirlenir ve kaydedilir: canlandırma sonucu değiştirmez.
    G.dice = d;
    G.remaining = E.expandDice(d[0], d[1]);
    G.phase = 'rolling';
    publish('move');
    const shut = doorClosedFor(p);
    if (!shut) await view.rollAnimation(d, [p, p], spd(900));
    G.busy = false;
    if (tok !== G.token) return;
    if (!shut) talkDice(p, d);
    beginHumanMove(d, true);
    flushRemote();
  }

  function beginHumanMove(d, published) {
    if ((G.mode === 'cpu' || G.mode === 'tour') && d[0] === d[1]) aiReact([1, 12], 0.4);
    G.dice = d;
    G.remaining = E.expandDice(d[0], d[1]);
    G.turnMoves = [];
    G.undoStack = [];
    G.recent = new Set();
    G.phase = 'move';
    if (!published) publish('move');
    refreshHuman();
  }

  function remainingText() {
    const r = G.remaining;
    if (r.length === 0) return '';
    if (r.length > 1 && r.every((v) => v === r[0])) return r.length + ' × ' + r[0];
    return r.join(' ve ');
  }

  async function refreshHuman() {
    clearAutoTimer();
    if (G.mode === 'cpu' || G.mode === 'tour') armSlow(); // her hamlede bekleme süresi yeniden başlar
    const tok = G.token;
    const p = G.turn;
    const result = E.getResult(G.state);
    if (result) {
      commitTurn();
      gameOver(result);
      return;
    }
    G.legal = G.phase === 'move' ? E.legalFirstMoves(G.state, p, G.remaining) : [];
    const shut = G.turnMoves.length === 0 && doorClosedFor(p);
    if (shut) view.clearDice(); else showDice(p);
    const who = G.mode === 'pvp' ? nameOf(p) + ': ' : '';

    if (G.legal.length === 0) {
      G.selected = null;
      G.dests = new Map();
      if (G.turnMoves.length === 0) {
        G.phase = 'passing';
        render();
        setAction(null);
        status(shut ? who + 'Kapılar kapalı, kırık pul giremiyor; sıra geçiyor.'
          : who + 'Zar ' + diceText(G.dice) + ': oynanabilir hamle yok, sıra geçiyor.');
        Sound.pass();
        await sleep(spd(1900));
        if (tok !== G.token || G.phase !== 'passing') return; // bu arada oyun bitmiş olabilir (rakip pes etti)
        endHumanTurn();
        return;
      }
      G.phase = 'done';
      render();
      if (G.mode === 'academy') {
        setAction('✓ Hamlemi değerlendir', confirmTurn);
        status('Hamleniz tamam. Değerlendirmek için onaylayın ya da geri alın.');
        return;
      }
      if (autoConfirm()) {
        status(who + 'Hamle tamamlandı.');
        G.autoTimer = setTimeout(confirmTurn, spd(450));
      } else {
        setAction('✓ Onayla', confirmTurn);
        status(who + (G.remaining.length
          ? 'Kalan zar (' + remainingText() + ') kurallara göre oynanamaz. Onaylayın ya da geri alın.'
          : 'Hamle tamam. Onaylayın ya da geri alın.'));
      }
      return;
    }

    setAction(null);
    const sources = new Set(G.legal.map((m) => String(m.from)));
    if (G.selected && !sources.has(G.selected)) G.selected = null;
    if (!G.selected && sources.size === 1) G.selected = sources.values().next().value;
    G.dests = G.selected ? destinationsFrom(G.selected) : new Map();
    render();
    let hint = 'Oynayın: ' + remainingText() + '.';
    if (G.dice && G.dice[0] === G.dice[1] && G.turnMoves.length === 0) {
      hint = 'Çift ' + G.dice[0] + '! Dört kez ' + G.dice[0] + ' oynarsınız.';
    }
    if (G.state.bar[p] > 0) {
      hint = 'Kırık taş önce bardan sokulmalı (' + remainingText() + ').';
    } else if (G.turnMoves.length === 0 && G.remaining.length === 2 && G.remaining[0] !== G.remaining[1]) {
      const turns = E.getValidTurns(G.state, p, G.remaining);
      if (turns.length && turns[0].used === 1) {
        hint = 'İki zar birlikte oynanamıyor; yalnızca ' + G.legal[0].die + ' oynanabilir.';
      }
    }
    status(who + hint);
  }

  /**
   * Seçilen kaynaktan gidilebilecek hedefler. Aynı taşla art arda birden
   * çok zarı oynayan bileşik hedefler de eklenir; her adım motordan
   * legalFirstMoves ile doğrulanır. Sonuç: Map(hedef → hamle yolu)
   */
  function destinationsFrom(srcKey) {
    const p = G.turn;
    const best = new Map();
    const better = (a, b) => {
      if (a.length !== b.length) return a.length < b.length;
      const ha = a.filter((m) => m.hit).length;
      const hb = b.filter((m) => m.hit).length;
      if (ha !== hb) return ha > hb;
      return a[0].die < b[0].die;
    };
    let frontier = [{ state: G.state, rem: G.remaining, path: [], pos: srcKey }];
    while (frontier.length) {
      const next = [];
      for (const node of frontier) {
        for (const m of E.legalFirstMoves(node.state, p, node.rem)) {
          if (String(m.from) !== node.pos) continue;
          const path = node.path.concat([m]);
          const key = m.to === E.OFF ? 'off' : String(m.to);
          const cur = best.get(key);
          if (!cur || better(path, cur)) best.set(key, path);
          if (m.to !== E.OFF) {
            next.push({ state: E.applyMove(node.state, p, m), rem: E.removeDie(node.rem, m.die), path, pos: key });
          }
        }
      }
      frontier = next;
    }
    best.delete(srcKey);
    return best;
  }

  function selectSource(key) {
    if (G.phase !== 'move' || G.busy) return;
    const sources = new Set(G.legal.map((m) => String(m.from)));
    if (key && !sources.has(key)) key = null;
    G.selected = key;
    G.dests = key ? destinationsFrom(key) : new Map();
    render();
  }

  /** Taş inince: kırılan taşa bilgisayarın tepkisi. */
  function moveSound(m) {
    if (m.hit && (G.mode === 'cpu' || G.mode === 'tour')) {
      if (isHuman(G.turn)) aiReact([0, 2, 12], 0.45); else aiReact([3, 4, 11, 13, 14, 15, 15, 16], 0.4);
    }
  }

  /** Taş uçmaya başlarken: sesi iniş anına yerleştir (sn). barAt: kırılan taşın bara inişi. */
  function moveSoundAt(m, at, barAt) {
    if (m.hit) Sound.hit(at, barAt);
    else if (m.to === E.OFF) Sound.bearOff(at);
    else Sound.place(at);
  }

  async function moveTo(destKey, dropRect) {
    if (G.phase !== 'move' || G.busy || !G.selected) return;
    const path = G.dests.get(destKey);
    if (!path) return;
    const tok = G.token;
    const p = G.turn;
    G.busy = true;
    G.selected = null;
    G.dests = new Map();
    for (let k = 0; k < path.length; k++) {
      const m = path[k];
      // Güvenlik: her adım o anki yasal hamleler içinde olmalı.
      if (!E.legalFirstMoves(G.state, p, G.remaining).some((x) => E.sameMove(x, m))) break;
      G.undoStack.push({ state: G.state, remaining: G.remaining.slice(), turnMoves: G.turnMoves.slice() });
      const prev = G.state;
      G.state = E.applyMove(G.state, p, m);
      G.remaining = E.removeDie(G.remaining, m.die);
      G.turnMoves.push(m);
      publish('move');
      showDice(p);
      await view.animateMove(prev, G.state, m, p, vm(), { fromRect: k === 0 ? dropRect : null, ms: spd(300), onFly: (at, barAt) => moveSoundAt(m, at, barAt), onLand: () => moveSound(m) });
      if (tok !== G.token) return;
    }
    G.busy = false;
    refreshHuman();
    flushRemote();
  }

  function undo() {
    if (G.busy || !(G.phase === 'move' || G.phase === 'done') || G.undoStack.length === 0) return;
    clearAutoTimer();
    const snap = G.undoStack.pop();
    G.state = snap.state;
    G.remaining = snap.remaining;
    G.turnMoves = snap.turnMoves;
    G.phase = 'move';
    G.selected = null;
    G.dests = new Map();
    Sound.place();
    publish('move');
    refreshHuman();
  }

  function confirmTurn() {
    if (G.phase !== 'done' || G.busy) return;
    clearAutoTimer();
    if (G.mode === 'academy') { reviewLesson(); return; }
    endHumanTurn();
  }

  /** Biten eli kayda ekle. */
  function commitTurn() {
    if (!G.dice) return;
    G.log.push({ p: G.turn, d: G.dice.slice(), m: Sync.packMoves(G.turnMoves) });
  }

  function endHumanTurn() {
    setAction(null);
    commitTurn();
    startTurn(1 - G.turn, null);
  }

  /* ---------------- Bilgisayar ---------------- */

  async function cpuTurn(presetDice) {
    const tok = G.token;
    const p = G.turn;
    G.phase = 'cpu';
    setAction(null);
    render();
    let d = presetDice;
    if (!d) {
      status(LEVEL_NAMES[G.level] + ' zar atıyor…');
      d = rollPair();
      G.dice = d;
      G.remaining = E.expandDice(d[0], d[1]);
      publish('move', { cpu: true });
      if (!doorClosedFor(p)) {
        await view.rollAnimation(d, [p, p], spd(900));
        if (tok !== G.token) return;
        talkDice(p, d);
      }
    }
    G.dice = d;
    G.remaining = E.expandDice(d[0], d[1]);
    G.turnMoves = [];
    publish('move', { cpu: true });
    const shut = doorClosedFor(p);
    if (shut) view.clearDice(); else showDice(p);

    if (!E.hasAnyMove(G.state, p, G.remaining)) {
      G.phase = 'passing';
      updatePanel();
      status(shut ? 'Kapılar kapalı: ' + nameOf(p) + ' giremiyor. Sıra sizde.'
        : nameOf(p) + ' ' + diceText(d) + ' attı; oynayacak hamlesi yok. Sıra sizde.');
      Sound.pass();
      await sleep(spd(1900));
      if (tok !== G.token) return;
      commitTurn();
      startTurn(1 - p, null);
      return;
    }

    const level = G.level;
    pill(nameOf(p) + ' düşünüyor', true);
    status(nameOf(p) + ' düşünüyor…');
    const t0 = performance.now();
    let choice = null;
    try {
      choice = await AIR.choose(G.state, p, G.remaining, level, { timeLimitMs: ULTRA_TIME_MS, style: G.style });
    } catch (err) {
      console.error(err);
    }
    if (tok !== G.token) return;
    if (!choice) {
      // İptal edilmediyse hesap bir nedenle başarısız oldu: tamamlanmış en hızlı yasal seçim.
      choice = AI.chooseTurn(G.state, p, G.remaining, 'dahi');
      if (!choice) return;
    }
    const minThink = spd(level === 'ultra' ? 900 : 600);
    const waited = performance.now() - t0;
    if (waited < minThink) await sleep(minThink - waited);
    if (tok !== G.token) return;

    pill(turnPillText());
    status(nameOf(p) + ' oynuyor: ' + diceText(d));
    G.recent = new Set();
    for (const m of choice.moves) {
      const prev = G.state;
      G.state = E.applyMove(G.state, p, m);
      G.remaining = E.removeDie(G.remaining, m.die);
      G.turnMoves.push(m);
      G.recent.add(String(m.from));
      if (m.to !== E.OFF) G.recent.add(String(m.to));
      showDice(p);
      await view.animateMove(prev, G.state, m, p, vm(), { ms: spd(420), onFly: (at, barAt) => moveSoundAt(m, at, barAt), onLand: () => moveSound(m) });
      if (tok !== G.token) return;
      await sleep(spd(300));
      if (tok !== G.token) return;
    }
    commitTurn();
    const result = E.getResult(G.state);
    if (result) {
      gameOver(result);
      return;
    }
    await sleep(spd(250));
    if (tok !== G.token) return;
    startTurn(1 - p, null);
  }

  /* ---------------- Oyun sonu ---------------- */

  function gameKey() {
    // Çevrim içi anahtar oda sahibinin değiştirebileceği oda kimliğine değil,
    // iki oyuncunun kimliğine ve oyun numarasına bağlıdır.
    if (G.mode === 'online' && G.online) return 'o:' + [G.online.pid, G.opponentPid || '?'].sort().join('-') + ':' + G.gid;
    return 'l:' + G.gid;
  }

  /* ---------------- Pes etme ---------------- */

  function canResign() {
    if (G.mode === 'academy' || !G.opening || G.phase === 'over' || G.phase === 'opening') return false;
    if (G.mode === 'online' && !G.online) return false;
    return true;
  }

  /** Pes eden: çevrim içinde kendi renginiz, iki kişilik oyunda sırası gelen oyuncu. */
  function resignerColor() {
    return G.mode === 'pvp' ? G.turn : localColor();
  }

  function askResign() {
    if (!canResign()) return;
    const who = resignerColor();
    const off = G.turnStart ? G.turnStart.off[who] : G.state.off[who];
    const pts = off === 0 ? '2 puan (mars — hiç taş toplamadınız)' : '1 puan';
    const name = G.mode === 'pvp' ? nameOf(who) + ' pes etsin mi?' : 'Pes etmek istiyor musunuz?';
    askConfirm(name, 'Rakip bu oyundan ' + pts + ' alır.', '🏳 Pes et').then((ok) => { if (ok) resign(who); });
  }

  /**
   * Oyunun kendi onay penceresi. Tarayıcının confirm() kutusu Claude'un sayfa
   * çerçevesinde engellendiği için kullanılmaz.
   */
  function askConfirm(title, text, yesLabel) {
    return askChoice(title, text, yesLabel).then((v) => v === 'yes');
  }

  /** Evet/Hayır sorusu: 'yes', 'no' ya da kapatıldıysa '' döner. */
  function askChoice(title, text, yesLabel, noLabel) {
    return new Promise((resolve) => {
      const dlg = $('confirmDialog');
      $('confirmTitle').textContent = title;
      $('confirmText').textContent = text || '';
      $('confirmYesBtn').textContent = yesLabel || 'Evet';
      $('confirmNoBtn').textContent = noLabel || 'Vazgeç';
      dlg.returnValue = '';
      const done = () => { dlg.removeEventListener('close', done); resolve(dlg.returnValue); };
      dlg.addEventListener('close', done);
      if (dlg.open) dlg.close('');
      dlg.showModal();
      $('confirmNoBtn').focus({ preventScroll: true });
    });
  }

  /** Pes edince süren el geçersiz sayılır; konum son tamamlanan ele döner.
   *  Sonuç: kazanan rakip, pes eden hiç taş toplamadıysa mars (Sync.resignResult). */
  function resign(who) {
    if (!canResign()) return;
    cancelWork();
    G.busy = false;
    if (G.mode === 'online') {
      // Rakibin canlandırılan ya da kuyrukta bekleyen son görüntüsünü önce benimse; yoksa pes etme
      // görüntümüz onunkinden eski kalır ve rakip onu reddeder.
      const opp = 1 - G.myColor;
      let snap = G.lastSnap;
      const pend = G.pendingSnap;
      if (pend && pend.gid === G.gid && (!snap || pend.seq > snap.seq) && Sync.continues(snap && snap.gid === G.gid ? snap : null, pend, opp).ok) snap = pend;
      G.pendingSnap = null;
      if (snap && snap.gid === G.gid) {
        const rep = Sync.replay(snap);
        if (rep.ok && rep.result) { G.busy = false; applyRemote(snap); return; } // oyun zaten bitmiş
        if (rep.ok) {
          const seq = Math.max(G.seq, snap.seq);
          restoreFrom(snap, rep);
          G.seq = seq;
          G.lastSnap = snap;
        }
      }
    }
    G.pendingSnap = null;
    if (G.turnStart) G.state = E.cloneState(G.turnStart);
    G.turnMoves = [];
    G.undoStack = [];
    G.dice = null;
    G.remaining = [];
    G.resigned = who;
    view.clearDice && view.clearDice();
    gameOver(Sync.resignResult(G.state, who));
  }

  /** result her zaman motorun hesabıdır (E.getResult). */
  function gameOver(result, fromRemote) {
    G.phase = 'over';
    G.selected = null;
    G.dests = new Map();
    G.legal = [];
    G.dice = null;
    G.remaining = [];
    if (G.mode === 'online' && !fromRemote) publish('over');
    setAction(null);
    clearSlow();

    // Skor ve istatistik: her oyun yalnızca bir kez.
    const key = gameKey();
    const first = counted.indexOf(key) < 0;
    if (first && G.mode !== 'academy') talkWin(result.winner);
    if (first) {
      counted.push(key);
      if (counted.length > 400) counted.splice(0, counted.length - 400);
      save('tavla.counted', counted);
      if (G.match) G.match.pts[result.winner] += result.points;
      else if (score[G.mode]) {
        const sc = score[G.mode];
        if (result.winner === WHITE) sc.w += result.points; else sc.b += result.points;
        save('tavla.score', score);
      }
      if (G.mode === 'cpu' || G.mode === 'tour' || G.mode === 'online') {
        Stats.recordGame(stats, {
          key, mode: G.mode, level: G.mode === 'online' ? null : G.level,
          won: result.winner === localColor(), mars: result.mars, points: result.points,
        });
        saveStats();
      }
    }
    render();

    const pts = result.points + ' puan' + (result.mars ? ' (mars)' : '');
    const youWon = result.winner === localColor();
    let title;
    let text;
    if (G.mode === 'pvp') {
      title = nameOf(result.winner) + ' kazandı' + (result.mars ? ', mars!' : '!');
      text = nameOf(result.winner) + ' bu oyundan ' + pts + ' aldı.';
    } else {
      const opp = G.mode === 'online' ? 'Rakip' : nameOf(BLACK);
      title = youWon ? (result.mars ? 'Mars yaptınız!' : 'Kazandınız!') : (result.mars ? 'Mars oldunuz' : opp + ' kazandı');
      text = youWon ? 'Bu oyundan ' + pts + ' aldınız.' : opp + ' bu oyundan ' + pts + ' aldı.';
    }
    if (G.resigned != null) {
      const mine = G.mode !== 'pvp' && G.resigned === localColor();
      const who = G.mode === 'pvp' ? nameOf(G.resigned) : (G.mode === 'online' ? 'Rakip' : nameOf(BLACK));
      if (G.mode !== 'pvp') title = mine ? 'Pes ettiniz' : 'Rakip pes etti';
      if (G.mode === 'pvp') text = who + ' pes etti. ' + text;
    }
    let newLabel = 'Yeni oyun';
    let matchOver = false;
    if (G.match) {
      text += ' Maç: ' + nameOf(WHITE) + ' ' + G.match.pts[WHITE] + ' – ' + G.match.pts[BLACK] + ' ' + nameOf(BLACK) + ' (' + G.match.to + ' puanlık).';
      if (matchDone(G.match)) {
        matchOver = true;
        const mw = G.match.pts[WHITE] >= G.match.to ? WHITE : BLACK;
        title = G.mode === 'pvp' ? nameOf(mw) + ' maçı kazandı!' : (mw === WHITE ? 'Maçı kazandınız!' : 'Maçı ' + nameOf(BLACK) + ' kazandı');
        newLabel = 'Yeni maç';
        if (G.mode === 'tour') {
          if (mw === WHITE) {
            tour.best = Math.max(tour.best, tour.stage + 1);
            if (tour.stage === LEVELS.length - 1) {
              title = 'Turnuva şampiyonu!';
              text += ' Beş rakibin hepsini yendiniz.';
              tour.stage = 0;
              newLabel = 'Turnuvayı yeniden başlat';
            } else {
              tour.stage++;
              text += ' Sıradaki rakip: ' + LEVEL_NAMES[LEVELS[tour.stage]] + '.';
              newLabel = 'Sonraki tur';
            }
          } else {
            text += ' Turnuvadan elendiniz; turnuva baştan başlayacak.';
            tour.stage = 0;
            newLabel = 'Turnuvaya yeniden başla';
          }
          save('tavla.tour', tour);
        }
      } else {
        newLabel = 'Sonraki oyun';
      }
    } else if (G.mode !== 'pvp') {
      const sc = score[G.mode];
      text += ' Skor: ' + nameOf(WHITE) + ' ' + sc.w + ' – ' + sc.b + ' ' + nameOf(BLACK) + '.';
    }
    if (G.mode === 'online') newLabel = 'Yeni oyun iste';
    if (usesSave()) {
      if (G.match && !matchOver) saveLocal(null);
      else save('tavla.game', null);
    }

    if (G.mode === 'pvp' || youWon) Sound.win(result.mars || matchOver); else Sound.lose();
    pill(matchOver ? 'Maç bitti' : 'Oyun bitti');
    // Durum kutusu kısa kalsın (uzun metin tahtayı küçültür); ayrıntı pencerede.
    status(title + ' · ' + pts);
    setAction(newLabel, onNewGameRequest);
    $('resultTitle').textContent = title;
    $('resultText').textContent = text;
    $('resultNewBtn').textContent = newLabel;
    $('resultWant').hidden = true;
    if (G.mode === 'online' && G.oppWant === G.gid) {
      $('resultWant').hidden = false;
      $('resultNewBtn').textContent = 'Yeni oyunu kabul et';
    }
    const badge = $('resultBadge');
    badge.hidden = !(result.mars || matchOver);
    badge.textContent = matchOver ? (G.mode === 'tour' && title === 'Turnuva şampiyonu!' ? '🏆' : '🏅') : 'MARS';
    badge.className = 'result-badge' + (matchOver ? ' trophy' : ' mars');
    const dlg = $('resultDialog');
    dlg.classList.toggle('celebrate', !!(youWon || G.mode === 'pvp') && (result.mars || matchOver));
    setTimeout(() => {
      if (G.phase === 'over' && dlg.showModal && !dlg.open) {
        dlg.returnValue = '';
        dlg.showModal();
      }
    }, spd(700));
  }

  /** Sonuç penceresindeki / menüdeki "Yeni oyun". Çevrim içinde iki tarafın onayı gerekir. */
  function onNewGameRequest() {
    if (G.mode !== 'online') { newGame(); return; }
    if (!G.online) return;
    G.iWant = G.gid;
    G.online.want(G.gid);
    if (G.myColor === WHITE && G.oppWant === G.gid) { newGame(); return; }
    setAction(null);
    status(G.oppWant === G.gid ? 'Oda sahibi yeni oyunu başlatıyor…' : 'Yeni oyun için rakibin onayı bekleniyor…');
  }

  /* ---------------- Tepkiler ---------------- */

  // 0–5 menüde; 6–10 yalnızca olaylarda kendiliğinden söylenir (çevrim içinde iki cihaz da aynı olayı
  // kendi kaydından hesaplar, yalnızca "Hadi oyna artık" rakibe gönderilir).
  const REACTIONS = ['Hay aq', 'Ne şanslısın aq', 'Hay şansına sokayım', 'Ağlama oyna', 'basittt', 'Hadi oyna artık',
    'Yine mi çift aq', 'Zarı kayırıyorlar!', 'Kır kır, nereye kadar', 'Bu oyun bitti artık', 'Çaylar senden ☕',
    // 11+: menüde de var, bilgisayar da söyler
    'Tavlayı bırak okey oyna', 'Bu ne lan böyle', 'Mars olacaksın haberin yok', 'Garı gibi oynuyorsun', 'Aaha yandın', 'Dukturr yohhh mu dukturr',
    'Kapılar kapandı, bekle bakalım'];
  const R_DOOR = 17;
  const EXTRA_FROM = 11;
  // Menüdeki sıra: ilk 6 ve 11 sonrası
  const MENU_IDX = [0, 1, 2, 3, 4, 5].concat(REACTIONS.map((_, i) => i).filter((i) => i >= EXTRA_FROM));
  const R_SLOW = 5;
  const R_DOUBLE2 = 6;
  const R_DOUBLE3 = 7;
  const R_HIT3 = 8;
  const R_LEAD = 9;
  const R_WIN = 10;
  // Bilgisayarın sizin tepkinize cevabı
  const AI_REPLY = [3, 4, 3, 0, 2, 4];
  const SLOW_MS = 30000; // bu kadar süre oynanmazsa "Hadi oyna artık"
  const LEAD_PIPS = 35; // "Bu oyun bitti": en az bu kadar pip önde…
  const LEAD_TURNS = 6; // …art arda bu kadar el sonunda
  let lastReactAt = 0;

  /** Konuşan rengin balonu: kendi tarafınız altta, karşı taraf üstte. */
  function whoOf(c) {
    return c === (G.mode === 'pvp' ? WHITE : localColor()) ? 'me' : 'opp';
  }

  /** Tahtada konuşma balonu: 'me' altta, 'opp' üstte. color: konuşan; big: büyük balon. */
  function showReaction(i, who, color, big) {
    const text = REACTIONS[i];
    if (!text) return;
    const layer = $('reactLayer');
    const old = layer.querySelector('.react-bubble.' + who);
    if (old) old.remove();
    const b = document.createElement('div');
    b.className = 'react-bubble ' + who + (big ? ' big' : '');
    const from = document.createElement('small');
    const c = color != null ? color : who === 'me' ? (G.mode === 'pvp' ? G.turn : localColor())
      : (G.mode === 'pvp' ? G.turn : G.mode === 'online' ? 1 - G.myColor : BLACK);
    from.textContent = nameOf(c);
    b.appendChild(from);
    b.appendChild(document.createTextNode(text));
    layer.appendChild(b);
    if (!speakReaction(i, text, who)) Sound.pass();
    setTimeout(() => b.remove(), big ? 3400 : 2800);
  }

  /** Tepkiyi sesli oku: uygulamada telefonun konuşma motoru, tarayıcıda Web Speech. Döner: okundu mu. */
  // Kayıtlı tepki sesleri (img/ses/rN.mp3): her telefonda aynı ses. Dosyası olmayan tepki telefonun
  // konuşma motoruyla okunur.
  const VOICE_CLIPS = new Set([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17]);
  const clipUrl = (i) => 'img/ses/r' + i + '.mp3?v=2';
  function preloadVoices() {
    if (settings.voice === false || settings.reactions === false) return;
    Sound.preload([...VOICE_CLIPS].map(clipUrl));
  }

  function speakReaction(i, text, who) {
    if (settings.voice === false || !Sound.enabled || Sound.volume <= 0) return false;
    if (VOICE_CLIPS.has(i)) {
      Sound.clip(clipUrl(i)).then((ok) => { if (!ok) speakText(text, who); });
      return true;
    }
    return speakText(text, who);
  }

  function speakText(text, who) {
    const say = text.replace(/[☕!]/g, '').replace(/\b(aq|amk)\b/gi, 'amına koyayım').replace(/basit+/gi, 'basiiit').replace(/dukturr/gi, 'duktuuur').replace(/yohhh/gi, 'yooook').trim();
    const opp = who === 'opp';
    const pitch = opp ? 0.85 : 1.1;
    const rate = 1.08;
    try {
      const A = root.TavlaAndroid;
      if (A && typeof A.speak === 'function') return !!A.speak(say, pitch, rate, Sound.volume);
      const ss = root.speechSynthesis;
      if (!ss || typeof root.SpeechSynthesisUtterance !== 'function') return false;
      const voices = ss.getVoices();
      const v = voices.find((x) => /^tr/i.test(x.lang));
      if (voices.length && !v) return false; // Türkçe ses yok: yabancı aksanla okumasın
      ss.cancel();
      const u = new root.SpeechSynthesisUtterance(say);
      u.lang = 'tr-TR';
      if (v) u.voice = v;
      u.pitch = pitch;
      u.rate = rate;
      u.volume = Sound.volume;
      ss.speak(u);
      return true;
    } catch (e) {
      return false;
    }
  }

  function sendReaction(i) {
    closeReactMenu();
    const now = Date.now();
    if (now - lastReactAt < 1200) return; // art arda basmaya sınır
    lastReactAt = now;
    // İki kişilik oyunda balon sıradaki oyuncunun tarafında çıkar
    const who = G.mode === 'pvp' && G.turn === BLACK ? 'opp' : 'me';
    showReaction(i, who);
    if (G.mode === 'online' && G.online) G.online.react(i);
    else if (G.mode === 'cpu' || G.mode === 'tour') aiReact(i < AI_REPLY.length ? [AI_REPLY[i], 11, 12, 14, 16] : [3, 4, 11, 12, 13, 14, 15, 16], 0.6, true);
  }

  /** Bilgisayarın tepkisi: ara sıra, en az iki el arayla (cevapta beklemesiz). */
  function aiReact(list, prob, reply) {
    if (settings.reactions === false || (G.mode !== 'cpu' && G.mode !== 'tour')) return;
    if (!reply && G.log.length - G.aiReactTurn < 2) return;
    if (Math.random() > prob) return;
    G.aiReactTurn = G.log.length;
    const i = list[Math.floor(Math.random() * list.length)];
    const tok = G.token;
    setTimeout(() => { if (tok === G.token) showReaction(i, 'opp'); }, reply ? 900 : 650);
  }

  /* ----- Otomatik masa lafları: olaylara kendiliğinden verilen tepkiler ----- */

  const talkOn = () => settings.reactions !== false && G.mode !== 'academy';

  /** Olayı söylet (her olay anahtarı oyunda bir kez). Döner: söylendi mi. */
  function say(key, i, color, delay, big) {
    if (!G.talk || G.talk.said.has(key)) return false;
    G.talk.said.add(key);
    if (!talkOn()) return false;
    G.aiReactTurn = G.log.length; // aynı anda bilgisayarın rastgele tepkisi çıkmasın
    const tok = G.token;
    setTimeout(() => { if (tok === G.token) showReaction(i, whoOf(color), color, big); }, delay || 0);
    return true;
  }

  /** Kayıttan: her oyuncunun kaç kez kırdığı ve önde olanın art arda kaç el önde bittiği. */
  function logFacts() {
    let st = E.createInitialState();
    const hits = [0, 0];
    let lead = null;
    let leadN = 0;
    for (const e of G.log) {
      for (const a of e.m) {
        const before = st.bar[1 - e.p];
        st = E.applyMove(st, e.p, Sync.unpackMove(a));
        if (st.bar[1 - e.p] > before) hits[e.p]++;
      }
      const pw = E.pipCount(st, WHITE);
      const pb = E.pipCount(st, BLACK);
      const now = pb - pw >= LEAD_PIPS ? WHITE : pw - pb >= LEAD_PIPS ? BLACK : null;
      if (now !== null && now === lead) leadN++;
      else { lead = now; leadN = now === null ? 0 : 1; }
    }
    return { hits, lead, leadN };
  }

  /** Her elin başında: 3. kırış ve uzun süre açık ara önde olma. silent: yalnızca işaretle (kayıttan dönüş). */
  function talkTurn(silent) {
    if (!G.talk || !G.opening || G.mode === 'academy') return;
    const f = logFacts();
    const events = [];
    for (const p of [WHITE, BLACK]) if (f.hits[p] >= 3) events.push(['hit' + p, R_HIT3, 1 - p]);
    if (f.lead !== null && f.leadN >= LEAD_TURNS) events.push(['lead' + f.lead, R_LEAD, f.lead]);
    // Kapı kapandı: p evindeki 6 haneyi tuttu ve rakibin barda taşı var (giremiyor). Her kapanışta bir kez.
    const st = G.state;
    if (!G.talk.door) G.talk.door = [false, false];
    for (const p of [WHITE, BLACK]) {
      const home = p === WHITE ? [0, 1, 2, 3, 4, 5] : [18, 19, 20, 21, 22, 23];
      const closed = st && st.bar[1 - p] > 0 && home.every((i) => (p === WHITE ? st.points[i] >= 2 : st.points[i] <= -2));
      if (closed && !G.talk.door[p]) events.unshift(['door' + p + ':' + G.log.length, R_DOOR, p]);
      G.talk.door[p] = !!closed;
    }
    for (const [key, i, c] of events) {
      if (G.talk.said.has(key)) continue;
      if (silent) { G.talk.said.add(key); continue; }
      say(key, i, c, 350);
      return; // aynı anda tek laf; kalanı sonraki elde
    }
  }

  /** Zar görününce: p üst üste 2. çiftini attıysa "Yine mi çift aq", 3. ve fazlasıysa büyük tepki. */
  function talkDice(p, d) {
    if (!G.talk || !d || d[0] !== d[1] || G.mode === 'academy') return false;
    let streak = 1;
    for (let k = G.log.length - 1; k >= 0; k--) {
      const e = G.log[k];
      if (e.p !== p) continue;
      if (e.d[0] !== e.d[1]) break;
      streak++;
    }
    if (streak < 2) return false;
    return say('dbl' + p + ':' + G.log.length, streak >= 3 ? R_DOUBLE3 : R_DOUBLE2, 1 - p, 250, streak >= 3);
  }

  /** Oyun bitince kazanan söyler. */
  function talkWin(winner) {
    say('win', R_WIN, winner, 700);
  }

  /* Yavaş oynama: sıradaki insan oyuncu uzun süre oynamazsa bekleyen taraf "Hadi oyna artık" der. */
  function clearSlow() {
    if (G.slowTimer) { clearTimeout(G.slowTimer); G.slowTimer = null; }
  }
  function armSlow() {
    clearSlow();
    if (!talkOn() || !G.opening || G.phase === 'over') return;
    let speaker;
    if (G.mode === 'online') {
      if (G.turn === G.myColor || !G.opponentHere) return; // rakibi bekliyorsak
      speaker = G.myColor;
    } else if (G.mode === 'cpu' || G.mode === 'tour') {
      if (!isHuman(G.turn)) return; // bilgisayar sizi bekliyorsa
      speaker = BLACK;
    } else return;
    const tok = G.token;
    const at = G.log.length;
    const turn = G.turn;
    G.slowTimer = setTimeout(() => {
      G.slowTimer = null;
      if (tok !== G.token || G.log.length !== at || G.turn !== turn || G.phase === 'over' || !talkOn()) return;
      if (G.mode === 'online') {
        if (!G.online || !G.opponentHere || G.linkDown) return;
        if (!say('slow:' + at, R_SLOW, speaker)) return;
        lastReactAt = Date.now();
        G.online.react(R_SLOW);
      } else {
        say('slow:' + at, R_SLOW, speaker);
      }
    }, SLOW_MS);
  }

  function buildReactMenu() {
    const menu = $('reactMenu');
    MENU_IDX.forEach((i) => {
      const t = REACTIONS[i];
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'react-item';
      b.setAttribute('role', 'menuitem');
      b.textContent = t;
      b.addEventListener('click', () => sendReaction(i));
      menu.appendChild(b);
    });
  }
  function closeReactMenu() {
    $('reactMenu').hidden = true;
    $('reactBtn').setAttribute('aria-expanded', 'false');
  }

  /* ---------------- Tavla Akademisi ---------------- */

  function startLesson(i) {
    cancelWork();
    closeDialogs();
    G.mode = 'academy';
    G.match = null;
    G.quick = false;
    G.lesson = Math.max(0, Math.min(LESSONS.length - 1, i));
    const L = LESSONS[G.lesson];
    resetBoard();
    G.state = E.setupPosition(L.spec);
    G.turn = WHITE;
    G.turnStart = G.state;
    showGameScreen();
    pill('Ders ' + (G.lesson + 1) + '/' + LESSONS.length);
    view.setDice(L.dice, null, [WHITE, WHITE]);
    beginHumanMove(L.dice.slice());
    status(L.title + ' — ' + L.task);
  }

  const normMoves = (s) => String(s).trim().split(/\s+/).sort().join(' ');

  function reviewLesson() {
    const L = LESSONS[G.lesson];
    const p = WHITE;
    const dice = E.expandDice(L.dice[0], L.dice[1]);
    const mine = E.stateKey(G.state) + '|' + G.state.off.join(',');
    const ranked = AI.analyze(G.turnStart, p, dice, { include: mine, top: 6 });
    const rank = ranked.findIndex((c) => c.key === mine);
    const best = ranked[0];
    const myC = ranked[rank];
    const loss = myC ? Math.max(0, best.value - myC.value) : 0;
    // Derse yazılmış açılış teorisi motorun puanından önce gelir.
    const keyOf = (list) => new Set(E.getValidTurns(G.turnStart, p, dice)
      .filter((t) => (list || []).some((m) => normMoves(E.formatMoves(p, t.moves)) === normMoves(m)))
      .map((t) => E.stateKey(t.state) + '|' + t.state.off.join(',')));
    const isBest = keyOf([L.best]).has(mine);
    const isBad = keyOf(L.bad).has(mine);
    const isOk = keyOf(L.accept).has(mine);
    let verdict;
    if (isBest) verdict = '✔ En iyi hamle! ' + E.formatMoves(p, G.turnMoves);
    else if (isBad) verdict = '✘ Hata: ' + (L.badNote || 'bu hamle açılış teorisine göre zayıftır.');
    else if (isOk) verdict = '△ Kabul edilebilir, ama daha iyisi var: ' + L.best + '.';
    else if (rank === 0) verdict = '✔ En iyi hamle! ' + E.formatMoves(p, G.turnMoves);
    else if (loss < 3) verdict = '✔ Çok iyi — en iyisine çok yakın (' + (rank + 1) + '. sırada).';
    else if (loss < 12) verdict = '△ Kabul edilebilir, ama daha iyisi var (' + (rank + 1) + '. sırada).';
    else verdict = '✘ Hata: bu hamle belirgin şekilde zayıf (' + (rank + 1) + '. sırada, ' + ranked.length + ' seçenek).';
    $('lessonTitle').textContent = L.title;
    $('lessonVerdict').textContent = verdict;
    const ol = $('lessonRank');
    ol.textContent = '';
    const badKeys = keyOf(L.bad);
    const show = ranked.filter((c) => !badKeys.has(c.key) || c.key === mine).slice(0, 3);
    if (myC && !show.includes(myC)) show.push(myC);
    for (const c of show) {
      const li = document.createElement('li');
      const diff = c === best ? 'en iyi' : '−' + (best.value - c.value).toFixed(1);
      li.textContent = E.formatMoves(p, c.moves) + '  (' + diff + ')';
      if (c.key === mine) li.className = 'mine';
      li.value = ranked.indexOf(c) + 1;
      ol.appendChild(li);
    }
    $('lessonNote').textContent = 'Uzman notu: ' + L.note + ' (Değerler yapay zekânın 2 katlı hesabıdır; 100 = bir oyun.)';
    $('lessonNextBtn').hidden = G.lesson >= LESSONS.length - 1;
    G.phase = 'lesson';
    setAction('Analizi göster', () => $('lessonDialog').showModal());
    status(verdict);
    if (isBest || (rank === 0 && !isBad)) Sound.win(false);
    $('lessonDialog').returnValue = '';
    $('lessonDialog').showModal();
  }

  /* ---------------- Tavla modeli ---------------- */

  function applyTheme(id) {
    if (!root.TavlaBoards || !root.TavlaBoards[id]) id = THEMES[0].id;
    settings.theme = id;
    view.setGeometry(root.TavlaBoards[id]);
    saveSettings();
    for (const t of THEMES) document.body.classList.toggle('theme-' + t.id, t.id === id);
    const th = THEMES.find((t) => t.id === id);
    document.body.setAttribute('data-dice', (th && th.dice) || 'ivory');
    document.querySelectorAll('[data-theme-id]').forEach((n) => {
      const on = n.getAttribute('data-theme-id') === id;
      n.classList.toggle('active', on);
      n.setAttribute('aria-checked', on ? 'true' : 'false');
    });
  }

  function buildThemePickers(containerId) {
    const cards = $(containerId);
    for (const t of THEMES) {
      const c = document.createElement('button');
      c.type = 'button';
      c.className = 'model-card';
      c.setAttribute('role', 'radio');
      c.setAttribute('data-theme-id', t.id);
      const img = document.createElement('img');
      img.src = t.img;
      img.alt = t.name + ' tavla modeli';
      img.loading = 'lazy';
      img.decoding = 'async';
      img.setAttribute('fetchpriority', 'low'); // tahta resimleri önce insin
      c.appendChild(img);
      const cap = document.createElement('span');
      cap.textContent = t.name;
      c.appendChild(cap);
      c.addEventListener('click', () => {
        applyTheme(t.id);
        // Başlangıç ekranında tavla seçilince sıra zar seçiminde
        if (containerId === 'modelCards') {
          const zb = $('zarBlockStart');
          zb.classList.remove('zar-glow');
          void zb.offsetWidth;
          zb.classList.add('zar-glow');
          zb.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
      cards.appendChild(c);
    }
  }

  /* ---------------- Ekranlar: seçim → oyun ---------------- */

  function closeDialogs() {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close(''));
  }

  function stopGame() {
    cancelWork();
    G.phase = 'idle';
    G.busy = false;
  }

  /** Oyundan çık: kaydedilen oyunda sonra devam edilip edilmeyeceği sorulur. */
  async function exitGame() {
    if (usesSave() && G.phase !== 'over' && G.phase !== 'idle' && loadLocal()) {
      const v = await askChoice('Oyundan çık', 'Bu oyuna sonra kaldığınız yerden devam etmek ister misiniz?', 'Evet, sakla', 'Hayır, sil');
      if (v === '') return; // kapatıldı: oyunda kal
      showStart();
      if (v === 'no') {
        try { root.localStorage.removeItem('tavla.game'); } catch (e) { /* */ }
        refreshResume();
      }
      return;
    }
    showStart();
  }

  function showStart() {
    stopGame();
    leaveRoom();
    refreshResume();
    closeDialogs();
    document.body.classList.add('screen-start');
    document.body.classList.remove('screen-game');
    root.scrollTo(0, 0);
    syncSettingsUI();
  }

  function lockLandscape() {
    try {
      const o = root.screen && root.screen.orientation;
      if (o && o.lock) o.lock('landscape').catch(() => {});
    } catch (e) { /* desteklenmiyor */ }
  }

  function showGameScreen() {
    document.body.classList.remove('screen-start');
    document.body.classList.add('screen-game');
    root.scrollTo(0, 0);
    lockLandscape();
    view.setFlip(G.mode === 'online' && G.myColor === BLACK);
    view.layout();
    $('menuNote').hidden = !usesSave();
  }

  function startGame() {
    const mode = settings.mode;
    if (mode === 'online') return; // kodla oyun Oda kur / Katıl ile başlar
    if (mode === 'academy') { startLesson(0); return; }
    if (mode === 'tour') { startTour(); return; }
    leaveRoom();
    G.mode = mode;
    G.level = settings.level;
    G.style = settings.style;
    G.quick = settings.length === 'quick';
    G.match = /^\d+$/.test(settings.length) ? { to: Number(settings.length), pts: [0, 0] } : null;
    showGameScreen();
    newGame();
  }

  function startTour() {
    leaveRoom();
    G.mode = 'tour';
    G.level = LEVELS[tour.stage];
    G.style = 'dengeli';
    G.quick = false;
    G.match = { to: TOUR_MATCH, pts: [0, 0] };
    showGameScreen();
    newGame();
  }

  /** Kaydedilmiş yerel oyuna dön. */
  function resumeLocal() {
    const g = loadLocal();
    if (!g) { refreshResume(); return; }
    leaveRoom();
    cancelWork();
    G.mode = g.mode;
    G.level = LEVELS.includes(g.level) ? g.level : 'dahi';
    G.style = AI.STYLES[g.style] ? g.style : 'dengeli';
    G.quick = !!g.quick;
    G.match = g.match && g.match.to ? { to: g.match.to, pts: g.match.pts.slice(0, 2) } : null;
    showGameScreen();
    if (!g.snap) { newGame(); return; }
    resetBoard();
    restoreFrom(g.snap, g.rep);
    const p = G.turn;
    render();
    if (g.snap.phase === 'roll' || !G.dice) {
      startTurn(p, null);
    } else if (!isHuman(p)) {
      G.state = G.turnStart;
      cpuTurn(G.dice.slice());
    } else {
      G.phase = 'move';
      pill(turnPillText());
      refreshHuman();
    }
  }

  /* ---------------- Çevrim içi: kodla karşılıklı oyun ---------------- */

  const ONLINE_KEY = 'tavla.online';

  function saveOnline() {
    if (!G.online) return;
    save(ONLINE_KEY, {
      v: 2, code: G.online.code, role: G.online.role, rid: G.online.rid,
      opponent: G.opponentPid, snap: G.lastSnap, own: G.ownSnap,
    });
  }

  function flushRemote() {
    if (G.pendingSnap && !G.busy) {
      const snap = G.pendingSnap;
      G.pendingSnap = null;
      applyRemote(snap);
    }
  }

  function rejectRemote(reason) {
    console.warn('Rakip görüntüsü reddedildi:', reason);
    const text = 'Rakipten kurallara uymayan bir görüntü geldi ve kabul edilmedi (' + reason + '). Oyun son geçerli konumda bekliyor.';
    status(text);
    notice(text);
  }

  /** Göze çarpan kısa uyarı (durum satırı hemen değişebildiği için ayrıca gösterilir). */
  function notice(text) {
    let el = $('netNotice');
    if (!el) {
      el = document.createElement('div');
      el.id = 'netNotice';
      el.className = 'net-notice';
      el.setAttribute('role', 'alert');
      el.addEventListener('click', () => { el.hidden = true; });
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(notice.t);
    notice.t = setTimeout(() => { el.hidden = true; }, 9000);
  }

  /**
   * Sunucu kendi görüntümüzü reddetti. Sıra numarası çakışmasında son halimiz yeni
   * numarayla yeniden gönderilir (kendiliğinden toparlanır); başka bir nedende oyuncu uyarılır.
   */
  function onServerReject(reason, kind) {
    const own = G.ownSnap;
    if (kind === 'size') {
      notice('Oyun kaydı odanın sınırını aştı; son hamleniz rakibe gönderilemedi. Yeni oyun başlatmanız gerekiyor.');
      return;
    }
    // Rakipten daha yeni bir görüntü aldıysak reddedilen, eskimiş kendi görüntümüzdür (yeniden bağlanınca olur): zararsız.
    if (!own || own.gid !== G.gid || G.lastSnap !== own) return;
    const now = Date.now();
    if (now - (G.rejectAt || 0) > 15000) G.rejectTries = 0;
    G.rejectAt = now;
    if (/eski görüntü/.test(reason) && G.rejectTries < 3) {
      G.rejectTries++;
      G.seq = Math.max(G.seq, own.seq) + 1;
      const snap = Object.assign({}, own, { seq: G.seq });
      G.ownSnap = snap;
      G.lastSnap = snap;
      G.online.publish(snap);
      saveOnline();
      return;
    }
    console.warn('Sunucu görüntüyü reddetti:', reason);
    notice('Sunucu son hamlenizi kabul etmedi (' + reason + '). Rakibiniz oyunu son geçerli konumda görüyor; sayfayı yenileyip “Oyuna dön” ile devam edin.');
  }

  /** Rakipten gelen görüntüyü doğrula ve uygula. */
  async function applyRemote(snap, pid) {
    if (G.mode !== 'online' || !G.online) return;
    if (G.busy) {
      G.pendingSnap = snap;
      // Kuyruktaki görüntünün sıra numarasını şimdiden ayır: bu arada yayınlanan kendi görüntümüz onunla çakışmasın
      if (snap.gid === G.gid) G.seq = Math.max(G.seq, snap.seq);
      return;
    }
    if (!Online.newer(snap, { gid: G.gid, seq: G.lastSnap && G.lastSnap.gid === G.gid ? G.lastSnap.seq : -1 })) return;
    const opp = 1 - G.myColor;
    const sameGame = snap.gid === G.gid && !!G.lastSnap;
    if (sameGame && G.phase === 'over') {
      // Bitmiş oyun yeniden oynatılmaz; yalnızca son elin kaydı (geçmiş için) eksikse tamamlanır.
      if (snap.phase === 'over' && snap.log.length > G.log.length) {
        const r = Sync.replay(snap);
        if (r.ok && r.result && E.stateKey(r.state) === E.stateKey(G.state)) {
          G.log = snap.log.map((e) => ({ p: e.p, d: e.d.slice(), m: e.m.map((x) => x.slice()) }));
          G.lastSnap = snap;
          saveOnline();
        }
      }
      return;
    }
    if (sameGame && snap.seq > G.lastSnap.seq + 2000) return rejectRemote('sıra numarası geçersiz');
    if (!sameGame) {
      // Yeni oyun: yalnızca oda sahibi başlatır; ilk oyun dışında iki tarafın onayı gerekir.
      if (G.myColor === WHITE) return rejectRemote('yeni oyunu oda sahibi başlatır');
      if (snap.gid < G.gid) return;
      if (snap.gid < Sync.OPENING_RULE_GID) return rejectRemote('rakip oyunun eski bir sürümünü kullanıyor; sayfayı yenilemesi gerek');
      if (G.gid !== 0 && G.iWant !== G.gid) return rejectRemote('yeni oyun onayınız olmadan başlatılamaz');
    }
    const cont = Sync.continues(sameGame ? G.lastSnap : null, snap, opp);
    if (!cont.ok) return rejectRemote(cont.reason);
    const rep = Sync.replay(snap);
    if (!rep.ok) return rejectRemote(rep.reason);
    if (pid && G.online.role === 'guest') G.online.lock(pid);
    if (pid && !G.opponentPid) G.opponentPid = pid;

    const tok = G.token;
    G.busy = true;
    setAction(null);
    if (!sameGame) {
      cancelWork();
      closeDialogs();
      resetBoard();
      $('codeCard').hidden = true;
      G.iWant = null;
      G.oppWant = null;
      G.online.want(null);
      if (snap.match) G.match = { to: snap.match.to, pts: snap.match.pts.slice() };
      G.busy = true; // resetBoard meşguliyeti sıfırlar: açılış canlandırması sürerken gelen görüntü beklesin
    }
    const tok2 = G.token;
    const prevLog = sameGame ? G.log.length : 0;
    const shownMoves = sameGame && G.turn === opp ? G.turnMoves.slice() : [];
    const hadDice = sameGame && G.turn === opp && !!G.dice;
    G.gid = snap.gid;
    G.seq = Math.max(G.seq, snap.seq);
    G.lastSnap = snap;
    saveOnline();

    // Canlandırma: açılış, rakibin zarı ve yeni hamleleri
    if (!sameGame && snap.log.length === 0) {
      G.phase = 'opening';
      G.opening = snap.opening.slice();
      render();
      pill('Açılış');
      view.clearDice();
      // Önce kendi zarınız (sağa), sonra rakibinki (sola)
      for (const p of [G.myColor, 1 - G.myColor]) {
        status(openingRollText(p));
        await view.rollAnimation([snap.opening[p === WHITE ? 0 : 1]], [p], spd(900), { left: openingLeft(p) });
        if (tok2 !== G.token) return;
      }
      const [w, b] = snap.opening;
      status(nameOf(WHITE) + ' ' + w + ', ' + nameOf(BLACK) + ' ' + b + ' attı. ' +
        (rep.starter === G.myColor ? 'Siz başlıyorsunuz!' : 'Rakip başlıyor.'));
      await sleep(spd(1400));
      if (tok2 !== G.token) return;
      view.clearDice();
    } else if (sameGame) {
      // Rakibin bu elde oynadığı (ya da biten elinin) hamleleri
      let moves = null;
      let dice = null;
      if (snap.log.length > prevLog) {
        const t = rep.turns[prevLog];
        if (t && t.p === opp) { moves = t.moves; dice = t.dice; }
      } else if (rep.turn === opp && rep.dice) {
        moves = rep.moves; dice = rep.dice;
      }
      if (dice && !hadDice) {
        G.turn = opp;
        G.recent = new Set();
        if (!doorClosedFor(opp)) {
          await view.rollAnimation(dice, [opp, opp], spd(900));
          if (tok2 !== G.token) return;
          talkDice(opp, dice);
        } else status('Kapılar kapalı: rakip giremiyor.');
        G.dice = dice;
      }
      const prefix = moves && shownMoves.length <= moves.length && shownMoves.every((m, i) => E.sameMove(m, moves[i]));
      if (moves && prefix) {
        G.turn = opp;
        G.dice = dice;
        let rem = E.expandDice(dice[0], dice[1]);
        for (const m of shownMoves) rem = E.removeDie(rem, m.die);
        for (let i = shownMoves.length; i < moves.length; i++) {
          const m = moves[i];
          const prev = G.state;
          G.state = E.applyMove(G.state, opp, m);
          rem = E.removeDie(rem, m.die);
          G.remaining = rem;
          G.turnMoves = moves.slice(0, i + 1);
          G.recent.add(String(m.from));
          if (m.to !== E.OFF) G.recent.add(String(m.to));
          showDice(opp);
          await view.animateMove(prev, G.state, m, opp, vm(), { ms: spd(380), onFly: (at, barAt) => moveSoundAt(m, at, barAt), onLand: () => moveSound(m) });
          if (tok2 !== G.token) return;
        }
      }
    }
    if (tok !== G.token && sameGame) return;

    // Doğrulanmış kayda geç (motorun hesapladığı konum).
    const recent = G.recent;
    restoreFrom(snap, rep);
    if (sameGame) G.recent = recent;
    G.busy = false;

    if (rep.result) {
      G.resigned = snap.resign != null ? snap.resign : null;
      showDice(rep.turn);
      gameOver(rep.result, true);
    } else if (rep.turn === G.myColor) {
      // Rakip elini bitirdi, sıra bizde.
      startTurn(G.myColor, null);
    } else {
      G.phase = 'remote';
      pill(turnPillText());
      showDice(opp);
      render();
      status(rep.dice ? 'Rakip oynuyor: ' + diceText(rep.dice) + '.' : 'Rakip zar atıyor…');
      armSlow(); // rakip her ilerlediğinde bekleme süresi yeniden başlar
    }
    updateRoomChip();
    flushRemote();
  }

  function updateRoomChip() {
    const on = G.mode === 'online' && !!G.online;
    $('roomChip').hidden = !on;
    if (!on) return;
    $('roomCode').textContent = G.online.code;
    $('roomDot').classList.toggle('on', G.opponentHere && !G.linkDown);
    $('roomDot').classList.toggle('down', !!G.linkDown);
    $('roomChip').title = G.linkDown ? 'Sizin bağlantınız koptu' : G.opponentHere ? 'Rakip bağlı' : 'Rakip bağlı değil';
  }

  const UNAVAILABLE_TEXT = 'Kodla oyun bu açılışta kapalı: oyunu herkese açık bağlantıyla ya da Claude’a giriş yapmadan açtınız. ' +
    'Claude, karşılıklı oyuna yalnızca oyunun sahibinin e-postayla davet ettiği ve giriş yapmış kişileri alıyor. ' +
    'Oyunun sahibi claude.ai’de oyunu açıp Paylaş menüsünden e-posta adresinizi eklesin; siz de gelen davetteki bağlantıyı Claude hesabınızla açın.';

  /** Oda hatalarının anlaşılır karşılığı. */
  function roomErrorText(code) {
    if (Online.serverUrl()) return 'Sunucuya bağlanılamadı. İnternetinizi kontrol edip bir daha deneyin.';
    if (code === 'not_granted' || code === 'not_permitted' || code === 'revoked') return UNAVAILABLE_TEXT;
    if (code === 'limit_reached' || code === 'upstream_error') return 'Oda şu an yanıt vermiyor. Birkaç saniye sonra yeniden deneyin.';
    return 'Bağlanılamadı. Kodla oyun, oyunu Claude’daki bağlantısından (giriş yapmış olarak) açtığınızda çalışır.';
  }

  function onlineError(text) {
    // Aynı açıklama zaten üstteki uyarı kutusunda yazıyorsa ikinci kez yazılmaz; kutu göze çarpsın diye titretilir
    const note = $('onlineNote');
    if (text && note && note.textContent === text) {
      $('onlineError').textContent = '';
      note.classList.remove('shake');
      void note.offsetWidth;
      note.classList.add('shake');
      return;
    }
    $('onlineError').textContent = text || '';
  }

  /** Odaya bağlan ve oyun ekranını aç. saved: kaldığı yerden devam için. */
  async function enterRoom(code, role, saved, opts) {
    onlineError('');
    setOnlineButtons(false);
    let sess;
    const myColor = role === 'host' ? WHITE : BLACK;
    // Sunucu uyuyorsa uyanması bir dakikayı bulabilir: kullanıcı beklediğini bilsin
    const waitNote = Online.serverUrl() ? setTimeout(() => {
      if (!sess) $('onlineError').textContent = 'Sunucu uyanıyor, lütfen bekleyin (en çok 1 dakika)…';
    }, 2500) : null;
    try {
      sess = await Online.connect(code, role, {
        onSnap: (snap, pid) => { if (G.online === sess) applyRemote(snap, pid); },
        onOpponent: (here, pid) => {
          if (G.online !== sess) return;
          G.opponentHere = here;
          if (here && pid && !G.opponentPid) G.opponentPid = pid;
          updateRoomChip();
          updatePanel();
          if (here && G.phase === 'remote') armSlow();
          if (here) {
            if (G.phase === 'waiting') { setAction(null); pill(role === 'host' ? 'Bekleniyor' : 'Bağlanıyor'); }
            if (role === 'host' && G.gid === 0 && G.phase === 'waiting') newGame();
            else if (G.phase === 'remote') status('Rakip bağlandı. Sıra rakipte.');
          } else if (G.phase === 'remote' || G.phase === 'waiting') {
            status('Rakibin bağlantısı koptu. Geri gelmesi bekleniyor; oyun kaldığı yerden sürecek.');
          }
        },
        onWant: (gid) => {
          if (G.online !== sess) return;
          G.oppWant = gid;
          if (gid !== G.gid) return;
          if (role === 'host' && G.iWant === G.gid) newGame();
          else if (G.iWant !== G.gid) {
            if (G.phase !== 'over' && !$('actionBtn').hidden) {
              // Oyun sürüyor ve sizin bir düğmeniz var (Zar at / Onayla): onu silme, isteği yalnızca bildir
              status('Rakip yeni oyun istiyor. Kabul etmek için menüden “Yeni oyun iste”yi seçin.');
              return;
            }
            status('Rakip yeni oyun istiyor. Kabul etmek için “Yeni oyunu kabul et”e dokunun.');
            setAction('Yeni oyunu kabul et', onNewGameRequest);
            // Sonuç penceresi açıksa istek orada da görünsün
            const dlg = $('resultDialog');
            if (dlg.open) {
              $('resultWant').hidden = false;
              $('resultNewBtn').textContent = 'Yeni oyunu kabul et';
            }
          }
        },
        onReject: (reason, kind) => {
          if (G.online !== sess) return;
          onServerReject(reason, kind);
        },
        onReact: (i) => {
          if (G.online !== sess || settings.reactions === false) return;
          showReaction(i, 'opp');
        },
        onFatal: (code) => {
          if (G.online !== sess) return;
          G.linkDown = true;
          updateRoomChip();
          status(roomErrorText(code));
        },
        onLink: (on) => {
          if (G.online !== sess) return;
          G.linkDown = !on;
          updateRoomChip();
          if (!on) status('İnternet bağlantınız koptu. Yeniden bağlanılıyor…');
          else {
            const mine = G.turn === G.myColor && (G.phase === 'roll' || G.phase === 'move' || G.phase === 'done');
            status('Bağlantı geri geldi. ' + (G.phase === 'remote' ? 'Sıra rakipte.' : mine ? (G.phase === 'roll' ? 'Sıra sizde — zar atın.' : 'Sıra sizde.') : ''));
          }
        },
        onConflict: (kind) => {
          if (G.online !== sess) return;
          if (G.gid !== 0 && kind === 'role') return; // oyun sürüyor: sonradan gelen çıkar
          const wasHost = role === 'host' && G.gid === 0;
          showStart();
          if (wasHost && !saved) { hostRoom(); return; } // aynı anda iki kişi aynı odayı kurdu: başka oda
          onlineError(kind === 'locked' ? code + ' numaralı odada başka iki kişi oynuyor.' : code + ' numaralı odada zaten iki oyuncu var.');
        },
      }, Object.assign({}, opts, saved ? { rid: saved.rid, opponent: saved.opponent } : {}));
    } catch (e) {
      clearTimeout(waitNote);
      setOnlineButtons(true);
      if (e && e.message === 'busy') return 'busy';
      onlineError(roomErrorText(e && (e.code || (e.message === 'unavailable' ? 'not_granted' : null))));
      return 'error';
    }
    clearTimeout(waitNote);
    if ($('onlineError').textContent.startsWith('Sunucu uyanıyor')) $('onlineError').textContent = '';
    setOnlineButtons(true);
    stopGame();
    G.online = sess;
    G.mode = 'online';
    G.myColor = myColor;
    G.match = null;
    G.quick = false;
    G.opponentHere = false;
    G.linkDown = false;
    G.opponentPid = saved ? saved.opponent || null : null;
    G.iWant = null;
    G.oppWant = null;
    resetBoard();
    Object.assign(G, { phase: 'waiting', gid: 0, seq: 0, lastSnap: null, ownSnap: null });
    showGameScreen();
    view.clearDice();
    setAction(null);
    render();
    updateRoomChip();
    $('codeValue').textContent = code;
    $('codeCard').hidden = role !== 'host' || !!saved;
    pill(role === 'host' ? 'Bekleniyor' : 'Bağlanıyor');
    status(role === 'host' ? 'Kodu arkadaşınıza gönderin. Rakip bekleniyor…' : 'Oda sahibine bağlanılıyor…');

    if (saved && saved.snap) {
      const snap = Online.cleanSnap(saved.snap);
      const rep = snap && Sync.replay(snap);
      if (rep && rep.ok) {
        restoreFrom(snap, rep);
        G.lastSnap = snap;
        G.ownSnap = saved.own ? Online.cleanSnap(saved.own) : null;
        if (G.ownSnap) sess.publish(G.ownSnap); // rakip yeniden bağlandığında son halimizi görsün
        render();
        if (rep.result) {
          G.phase = 'over';
          pill('Oyun bitti');
          status('Oyun bitmişti. Yeni oyun için “Yeni oyun iste”ye dokunun.');
          setAction('Yeni oyun iste', onNewGameRequest);
        } else if (rep.turn === G.myColor) {
          if (rep.dice) { G.phase = 'move'; pill(turnPillText()); refreshHuman(); } else startTurn(G.myColor, null);
        } else {
          G.phase = 'remote';
          pill(turnPillText());
          showDice(rep.turn);
          render();
          status('Oyuna dönüldü. Sıra rakipte.');
        }
      }
    } else {
      saveOnline();
    }
    if (role === 'guest' && !saved) {
      setTimeout(() => {
        if (G.online === sess && G.phase === 'waiting' && !G.opponentHere) {
          pill('Oda bulunamadı');
          status('Oda bulunamadı: ' + code + ' numaralı odada kimse yok. Kodu kontrol edin; beklemeye devam ediliyor…');
          setAction('Vazgeç', () => { leaveRoom(); showStart(); });
        }
      }, 6000);
    }
    return 'ok';
  }

  function setOnlineButtons(on) {
    $('hostBtn').disabled = !on;
    $('resumeBtn').disabled = !on;
    document.querySelectorAll('#digitPad button').forEach((b) => { b.disabled = !on; });
  }

  /** Boş bir oda (0–9) bul ve kur. */
  let hosting = false;
  async function hostRoom() {
    if (hosting) return;
    hosting = true;
    const btn = $('hostBtn');
    const label = btn.textContent;
    btn.textContent = 'Boş oda aranıyor…';
    onlineError('');
    let r = 'busy';
    for (const d of Online.codeOrder()) {
      if (document.body.classList.contains('screen-game')) break;
      r = await enterRoom(d, 'host', null, { probe: true });
      if (r !== 'busy') break;
    }
    btn.textContent = label;
    hosting = false;
    if (r === 'busy') onlineError('Şu an 10 odanın hepsi dolu. Biraz sonra yeniden deneyin.');
  }

  function leaveRoom() {
    if (G.online) {
      G.online.leave();
      G.online = null;
    }
    G.opponentHere = false;
    view.setFlip(false);
    updateRoomChip();
    $('codeCard').hidden = true;
  }

  async function shareCode() {
    if (!G.online) return;
    const code = G.online.code;
    // Oyun kendi sitesinde (oda sunucusuyla) açıldıysa davet bağlantısı doğrudan odaya götürür
    const link = Online.serverUrl() && /^https?:$/.test(location.protocol) ? location.origin + location.pathname + '?oda=' + code : '';
    const text = link ? 'Tavla oynayalım! Bu bağlantıyı aç, doğrudan odama girersin: ' + link +
        '\n(Tavla uygulaması varsa: "Kodla karşılıklı" bölümünde ' + code + ' rakamına dokun.)'
      : 'Tavla oynayalım! Oyunu açıp "Kodla karşılıklı" bölümünde ' + code + ' rakamına dokun.';
    // Android uygulaması: telefonun paylaşım menüsü (WhatsApp vb.)
    try {
      if (root.TavlaAndroid && typeof root.TavlaAndroid.share === 'function') {
        root.TavlaAndroid.share(text);
        return;
      }
    } catch (e) { /* köprü yok; aşağıdakileri dene */ }
    try {
      // Claude'un sayfa çerçevesinde paylaşım menüsü engellidir: orada doğrudan kopyalanır.
      let framed = true;
      try { framed = root.self !== root.top; } catch (e) { /* çerçeve */ }
      if (navigator.share && !framed) {
        await navigator.share({ title: 'Türk Tavlası', text });
        return;
      }
    } catch (e) { /* paylaşım kapatıldı; kopyalamayı dene */ }
    try {
      await navigator.clipboard.writeText(text);
      $('shareBtn').textContent = '✓ Kopyalandı';
      setTimeout(() => { $('shareBtn').textContent = 'Kodu gönder'; }, 1800);
    } catch (e) {
      $('codeCardText').textContent = 'Kodu arkadaşınıza yazın: ' + code;
    }
  }

  function refreshResume() {
    const saved = load(ONLINE_KEY, null);
    const ok = saved && saved.v === 2 && saved.code && Online.cleanCode(saved.code) && (saved.role === 'host' || saved.role === 'guest') &&
      (!!saved.snap || saved.role === 'host');
    $('resumeBtn').hidden = !ok;
    // Biten oyunda (ya da oyun başlamadan) da odaya dönülebilir: yeni oyun oradan başlar
    if (ok) $('resumeBtn').textContent = (saved.snap && saved.snap.phase !== 'over' ? 'Oyuna dön' : 'Odaya dön') + ' (kod ' + saved.code + ')';
    const g = loadLocal();
    const rb = $('resumeLocalBtn');
    rb.hidden = !g;
    if (g) {
      const what = g.mode === 'pvp' ? 'iki kişilik oyun' : g.mode === 'tour' ? 'turnuva (' + LEVEL_NAMES[g.level] + ')' : LEVEL_NAMES[g.level] + ' ile oyun';
      rb.textContent = '▶ Devam et: ' + what + (g.match ? ' — maç ' + g.match.pts[0] + '-' + g.match.pts[1] + '/' + g.match.to : '');
    }
  }

  let onlineChecked = false;
  function checkOnlineAvailable() {
    if (onlineChecked) return;
    onlineChecked = true;
    const note = $('onlineNote');
    const base = note.textContent;
    note.textContent = 'Bağlantı denetleniyor…';
    note.classList.remove('online-warn');
    // Düğmeler denetim sürerken de açık: dokunulursa bağlantı hazır olunca odaya girilir.
    // Claude bazen bir dakikaya kadar yanıt vermeyebilir: kullanıcı beklediğini bilsin.
    const slow = setTimeout(() => {
      if (note.textContent === 'Bağlantı denetleniyor…') {
        note.textContent = 'Bağlantı denetleniyor… (biraz sürebilir; Claude’a giriş yapılmamışsa ya da oyun herkese açık bağlantıyla açıldıysa kodla oyun çalışmaz)';
      }
    }, 8000);
    Online.available().then((ok) => {
      clearTimeout(slow);
      note.textContent = ok ? base : UNAVAILABLE_TEXT;
      note.classList.toggle('online-warn', !ok);
      if (!ok) onlineChecked = false;
    });
  }

  /* ---------------- Ayarlar, geçmiş, istatistik pencereleri ---------------- */

  function syncSettingsUI() {
    const mark = (sel, attr, val) => document.querySelectorAll(sel).forEach((b) => {
      const on = b.getAttribute(attr) === val;
      b.classList.toggle('active', on);
      b.setAttribute('aria-checked', on ? 'true' : 'false');
    });
    mark('#levelSeg [data-level]', 'data-level', settings.level);
    mark('#styleSeg [data-style]', 'data-style', settings.style);
    mark('#modeSeg [data-mode]', 'data-mode', settings.mode);
    mark('#lengthSeg [data-length]', 'data-length', settings.length);
    const m = settings.mode;
    $('levelBlock').hidden = m !== 'cpu';
    $('lengthBlock').hidden = !(m === 'cpu' || m === 'pvp');
    $('onlineBlock').hidden = m !== 'online';
    $('tourBlock').hidden = m !== 'tour';
    $('academyBlock').hidden = m !== 'academy';
    $('startBtn').hidden = m === 'online' || m === 'academy';
    $('startBtn').textContent = m === 'tour' ? (tour.stage ? 'Turnuvaya devam (' + LEVEL_NAMES[LEVELS[tour.stage]] + ')' : 'Turnuvaya başla') : 'Oyuna başla';
    const notes = {
      single: 'Tek oyun: kazanan 1 puan, mars 2 puan alır.',
      quick: 'Hızlı tavla: zar kendiliğinden atılır, hamle bitince kendiliğinden onaylanır, canlandırmalar hızlıdır. Kurallar aynıdır.',
    };
    $('lengthNote').textContent = notes[settings.length] || settings.length + ' puana ilk ulaşan maçı kazanır (mars 2 puan).';
    if (m === 'online') checkOnlineAvailable();
    const lad = $('tourLadder');
    lad.textContent = '';
    LEVELS.forEach((l, i) => {
      const li = document.createElement('li');
      li.textContent = LEVEL_NAMES[l];
      li.className = i < tour.stage ? 'done' : i === tour.stage ? 'now' : '';
      lad.appendChild(li);
    });
    const sb = $('soundBtn');
    sb.textContent = Sound.enabled ? '🔊' : '🔇';
    sb.setAttribute('aria-pressed', Sound.enabled ? 'true' : 'false');
  }

  function openSettings() {
    $('volumeRange').value = String(Math.round(Sound.volume * 100));
    $('speedSelect').value = String(Number(settings.speed));
    $('autoRollChk').checked = !!settings.autoRoll;
    $('autoConfirmChk').checked = !!settings.autoConfirm;
    $('vibrateChk').checked = settings.vibrate !== false;
    $('reactChk').checked = settings.reactions !== false;
    $('voiceChk').checked = settings.voice !== false;
    $('arrowsChk').checked = settings.arrows !== false;
    $('traysChk').checked = settings.trays !== false;
    $('openingChk').checked = settings.opening === 'use';
    const inCpu = document.body.classList.contains('screen-game') ? (G.mode === 'cpu') : true;
    $('setLevelGroup').hidden = !inCpu;
    $('levelSelect').value = document.body.classList.contains('screen-game') && G.mode === 'cpu' ? G.level : settings.level;
    $('styleSelect').value = document.body.classList.contains('screen-game') && G.mode === 'cpu' ? G.style : settings.style;
    $('settingsDialog').showModal();
  }

  function openHistory() {
    const ol = $('historyList');
    ol.textContent = '';
    const add = (text, p) => {
      const li = document.createElement('li');
      li.textContent = text;
      if (p != null) li.className = p === WHITE ? 'h-white' : 'h-black';
      ol.appendChild(li);
    };
    if (G.mode === 'academy') {
      add('Akademi dersi: ' + (LESSONS[G.lesson] ? LESSONS[G.lesson].title : ''));
    } else if (G.opening) {
      add('Açılış: ' + nameOf(WHITE) + ' ' + G.opening[0] + ' – ' + nameOf(BLACK) + ' ' + G.opening[1]);
      // Kayıt zaten doğrulanmış ellerdir; doğrudan yazılır.
      for (const e of G.log) {
        const moves = e.m.map(Sync.unpackMove).filter(Boolean);
        add(nameOf(e.p) + ' ' + diceText(e.d) + ': ' + (moves.length ? E.formatMoves(e.p, moves) : 'oynanacak hamle yok'), e.p);
      }
      if (G.dice && G.phase !== 'over') {
        add(nameOf(G.turn) + ' ' + diceText(G.dice) + ': ' + (G.turnMoves.length ? E.formatMoves(G.turn, G.turnMoves) : '…') + ' (sürüyor)', G.turn);
      }
    }
    if (!ol.children.length) add('Henüz hamle yok.');
    $('historyDialog').showModal();
    ol.scrollTop = ol.scrollHeight;
  }

  function openStats() {
    const s = stats;
    const body = $('statsBody');
    body.textContent = '';
    const row = (k, v) => {
      const d = document.createElement('div');
      d.className = 'stat-row';
      const a = document.createElement('span'); a.textContent = k;
      const b = document.createElement('b'); b.textContent = v;
      d.append(a, b);
      body.appendChild(d);
    };
    const head = (t) => { const h = document.createElement('h3'); h.textContent = t; body.appendChild(h); };
    head('Genel (bilgisayara karşı, turnuva, çevrim içi)');
    row('Oynanan oyun', s.games);
    row('Kazanılan / kaybedilen', s.won + ' / ' + s.lost);
    row('Kazanma oranı', '%' + Stats.rate(s.won, s.lost));
    row('Mars yaptığınız / olduğunuz', s.marsWon + ' / ' + s.marsLost);
    row('Şu anki seri', s.streak > 0 ? s.streak + ' galibiyet' : s.streak < 0 ? (-s.streak) + ' yenilgi' : '—');
    row('En uzun galibiyet serisi', s.bestStreak);
    row('Çevrim içi kazanılan / kaybedilen', s.online.won + ' / ' + s.online.lost);
    head('Rakip seviyesine göre');
    for (const l of LEVELS) {
      const b = s.byLevel[l] || { won: 0, lost: 0 };
      row(LEVEL_NAMES[l], b.won + ' – ' + b.lost + (b.won + b.lost ? '  (%' + Stats.rate(b.won, b.lost) + ')' : ''));
    }
    head('Bu cihazda atılan zarlar (' + s.rolls + ' atış)');
    const total = s.dice.reduce((a, b) => a + b, 0);
    const bars = document.createElement('div');
    bars.className = 'dice-bars';
    const max = Math.max(1, ...s.dice);
    s.dice.forEach((n, i) => {
      const c = document.createElement('div');
      c.className = 'dice-bar';
      const fill = document.createElement('i');
      fill.style.height = Math.round((100 * n) / max) + '%';
      const lab = document.createElement('span');
      lab.textContent = (i + 1) + '';
      const pct = document.createElement('small');
      pct.textContent = total ? '%' + ((100 * n) / total).toFixed(1) : '—';
      c.append(pct, fill, lab);
      bars.appendChild(c);
    });
    body.appendChild(bars);
    row('Çift gelme oranı', s.rolls ? '%' + ((100 * s.doubles) / s.rolls).toFixed(1) + ' (beklenen %16,7)' : '—');
    $('statsDialog').showModal();
    $('statsCloseBtn').focus({ preventScroll: true });
    $('statsDialog').scrollTop = 0;
  }

  /* ---------------- Kontroller ---------------- */

  function buildChoices() {
    const lv = $('levelSeg');
    for (const l of LEVELS) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice small';
      b.setAttribute('data-level', l);
      b.setAttribute('role', 'radio');
      b.innerHTML = '<span class="choice-name"></span>';
      b.firstChild.textContent = LEVEL_NAMES[l];
      lv.appendChild(b);
      const o = document.createElement('option');
      o.value = l;
      o.textContent = LEVEL_NAMES[l];
      $('levelSelect').appendChild(o);
    }
    const st = $('styleSeg');
    for (const k of Object.keys(AI.STYLES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'choice small';
      b.setAttribute('data-style', k);
      b.setAttribute('role', 'radio');
      b.innerHTML = '<span class="choice-name"></span>';
      b.firstChild.textContent = AI.STYLES[k].label;
      st.appendChild(b);
      const o = document.createElement('option');
      o.value = k;
      o.textContent = AI.STYLES[k].label;
      $('styleSelect').appendChild(o);
    }
    const ll = $('lessonList');
    LESSONS.forEach((L, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn lesson-btn';
      b.textContent = (i + 1) + '. ' + L.title;
      b.addEventListener('click', () => startLesson(i));
      ll.appendChild(b);
    });
  }

  const segHandler = (id, attr, key) => $(id).addEventListener('click', (e) => {
    const b = e.target.closest('button[' + attr + ']');
    if (!b) return;
    settings[key] = b.getAttribute(attr);
    saveSettings();
    syncSettingsUI();
  });

  $('startBtn').addEventListener('click', startGame);
  $('resumeLocalBtn').addEventListener('click', resumeLocal);
  $('hostBtn').addEventListener('click', hostRoom);
  for (const d of Online.CODE_CHARS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'digit';
    b.textContent = d;
    b.setAttribute('aria-label', d + ' numaralı odaya katıl');
    b.addEventListener('click', () => {
      const code = Online.cleanCode(d);
      if (!code) return;
      // Bu odada kayıtlı bir oyununuz varsa (sayfa yenilendi vb.) ona dönülür; yoksa
      // rakip, kaydında sizin hamleleriniz olan oyunu yeni katılan birine kabul ettiremez.
      const saved = load(ONLINE_KEY, null);
      if (saved && saved.v === 2 && saved.code === code && saved.role === 'guest' && saved.snap) enterRoom(code, 'guest', saved);
      else enterRoom(code, 'guest', null);
    });
    $('digitPad').appendChild(b);
  }
  $('resumeBtn').addEventListener('click', () => {
    const saved = load(ONLINE_KEY, null);
    if (saved && saved.code) enterRoom(saved.code, saved.role, saved);
  });
  $('shareBtn').addEventListener('click', shareCode);
  $('menuBtn').addEventListener('click', () => {
    $('menuNewBtn').textContent = G.mode === 'online' ? '↻ Yeni oyun iste' : G.mode === 'academy' ? '↻ Dersi baştan al' : '↻ Yeni oyun';
    $('menuResignBtn').hidden = !canResign();
    // Çevrim içinde oyun başlamadan "yeni oyun iste" anlamsız
    $('menuNewBtn').hidden = G.mode === 'online' && (!G.gid || G.phase === 'waiting');
    $('menuDialog').returnValue = '';
    $('menuDialog').showModal();
  });
  $('menuDialog').addEventListener('close', () => {
    const v = $('menuDialog').returnValue;
    if (v === 'new') {
      if (G.mode === 'academy') startLesson(G.lesson);
      else if (G.mode === 'online') onNewGameRequest();
      else {
        // Süren maç/turnuva oyunu bırakılırsa maç baştan başlar.
        if (G.match && G.mode !== 'tour') G.match = { to: G.match.to, pts: [0, 0] };
        newGame();
      }
    } else if (v === 'resign') askResign();
    else if (v === 'settings') openSettings();
    else if (v === 'history') openHistory();
    else if (v === 'stats') openStats();
    else if (v === 'exit') exitGame();
  });
  $('historyBtn').addEventListener('click', openHistory);
  $('statsBtnStart').addEventListener('click', openStats);
  $('settingsBtnStart').addEventListener('click', openSettings);
  $('statsDialog').addEventListener('close', () => {
    if ($('statsDialog').returnValue !== 'reset') return;
    askConfirm('Bütün istatistikler silinsin mi?', 'Bu işlem geri alınamaz.', 'Sil').then((ok) => {
      if (!ok) return;
      const keep = stats.counted;
      stats = Stats.create();
      stats.counted = keep; // sayılmış oyunlar yeniden sayılmasın
      saveStats();
    });
  });
  $('volumeRange').addEventListener('input', (e) => { Sound.setVolume(Number(e.target.value) / 100); syncSettingsUI(); });
  $('volumeRange').addEventListener('change', () => Sound.place());
  $('speedSelect').addEventListener('change', (e) => { settings.speed = Number(e.target.value); saveSettings(); });
  $('autoRollChk').addEventListener('change', (e) => {
    settings.autoRoll = e.target.checked;
    saveSettings();
    // Zar atma sırası beklerken ayar değişirse düğme / zamanlayıcı ona uysun
    if (G.phase === 'roll' && !G.busy && document.body.classList.contains('screen-game')) {
      clearAutoTimer();
      if (autoRoll()) G.autoTimer = setTimeout(() => { if (G.phase === 'roll') humanRoll(); }, spd(350));
      else setAction('🎲 Zar at', humanRoll);
    }
  });
  $('autoConfirmChk').addEventListener('change', (e) => { settings.autoConfirm = e.target.checked; saveSettings(); });
  $('reactChk').addEventListener('change', (e) => { settings.reactions = e.target.checked; saveSettings(); });
  $('voiceChk').addEventListener('change', (e) => { settings.voice = e.target.checked; saveSettings(); preloadVoices(); });
  // Tarayıcı sesleri geç yüklenir: listeyi önceden iste
  try { if (root.speechSynthesis) root.speechSynthesis.getVoices(); } catch (e) { /* */ }
  // iPhone: konuşma ilk kez bir dokunuşla başlatılmalı; sessiz bir cümleyle kilidi aç
  const unlockSpeech = () => {
    document.removeEventListener('pointerdown', unlockSpeech, true);
    try {
      const ss = root.speechSynthesis;
      if (!ss || root.TavlaAndroid || typeof root.SpeechSynthesisUtterance !== 'function') return;
      const u = new root.SpeechSynthesisUtterance(' ');
      u.volume = 0;
      ss.speak(u);
    } catch (e) { /* */ }
  };
  document.addEventListener('pointerdown', unlockSpeech, true);
  $('arrowsChk').addEventListener('change', (e) => { settings.arrows = e.target.checked; saveSettings(); render(); });
  $('traysChk').addEventListener('change', (e) => { settings.trays = e.target.checked; saveSettings(); view.traysAlways = settings.trays; view.layout(); render(); });
  buildReactMenu();
  $('reactBtn').addEventListener('click', (e) => {
    e.stopPropagation();
    const m = $('reactMenu');
    m.hidden = !m.hidden;
    $('reactBtn').setAttribute('aria-expanded', m.hidden ? 'false' : 'true');
  });
  document.addEventListener('pointerdown', (e) => {
    if (!$('reactMenu').hidden && !e.target.closest('.react-wrap')) closeReactMenu();
  });
  $('vibrateChk').addEventListener('change', (e) => { settings.vibrate = e.target.checked; view.vibrate = settings.vibrate; saveSettings(); });
  $('openingChk').addEventListener('change', (e) => { settings.opening = e.target.checked ? 'use' : 'reroll'; saveSettings(); });
  $('levelSelect').addEventListener('change', (e) => {
    settings.level = e.target.value;
    if (G.mode === 'cpu') G.level = e.target.value;
    saveSettings(); syncSettingsUI(); updatePanel();
  });
  $('styleSelect').addEventListener('change', (e) => {
    settings.style = e.target.value;
    if (G.mode === 'cpu') G.style = e.target.value;
    saveSettings(); syncSettingsUI();
  });
  $('lessonDialog').addEventListener('close', () => {
    const v = $('lessonDialog').returnValue;
    if (v === 'retry') startLesson(G.lesson);
    else if (v === 'next') startLesson(G.lesson + 1);
    else if (v === 'menu') { settings.mode = 'academy'; showStart(); }
  });
  $('undoBtn').addEventListener('click', undo);
  $('resignBtn').addEventListener('click', askResign);
  segHandler('levelSeg', 'data-level', 'level');
  segHandler('styleSeg', 'data-style', 'style');
  segHandler('modeSeg', 'data-mode', 'mode');
  segHandler('lengthSeg', 'data-length', 'length');
  $('soundBtn').addEventListener('click', () => {
    Sound.setEnabled(!Sound.enabled);
    syncSettingsUI();
  });
  $('resultDialog').addEventListener('close', () => {
    const v = $('resultDialog').returnValue;
    if (v === 'new') onNewGameRequest();
    else if (v === 'menu') showStart();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('reactMenu').hidden) { closeReactMenu(); $('reactBtn').focus({ preventScroll: true }); return; }
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'SELECT' || tag === 'INPUT' || tag === 'BUTTON') return;
    if (!document.body.classList.contains('screen-game')) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      const b = $('actionBtn');
      if (!b.hidden) b.click();
    } else if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') {
      undo();
    } else if (e.key === 'Escape') {
      if (!$('reactMenu').hidden) closeReactMenu();
      else selectSource(null);
    }
  });

  buildChoices();
  buildThemePickers('modelCards');
  buildThemePickers('modelCardsSettings');
  // Zar seçimi: tahtadan bağımsız
  const ZARLAR = [
    { id: 'klasik', name: 'Klasik' }, { id: 'ejder', name: 'Ejder Yüzüğü' }, { id: 'cuce', name: 'Cüce Demiri' },
    { id: 'fatih', name: 'Fatih' }, { id: 'cizgi', name: 'Çizgi Roman' }, { id: 'neon', name: 'Neon Kahraman' },
    { id: 'isik', name: 'Işık ve Gölge', duo: true },
  ];
  function applyZar(id) {
    if (!ZARLAR.some((z) => z.id === id)) id = 'klasik';
    settings.zar = id;
    const wrap = $('boardWrap');
    if (id === 'klasik') wrap.removeAttribute('data-zar'); else wrap.setAttribute('data-zar', id);
    document.querySelectorAll('.zar-cards .zar-card').forEach((n) => n.setAttribute('aria-checked', n.dataset.id === id ? 'true' : 'false'));
  }
  for (const boxId of ['zarCards', 'zarCardsStart']) {
    const box = $(boxId);
    for (const z of ZARLAR) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'zar-card';
      b.dataset.id = z.id;
      b.setAttribute('role', 'radio');
      if (z.id !== 'klasik') b.setAttribute('data-zar', z.id);
      if (z.duo) { // beyaz ve siyah tarafın zarları farklı
        const duo = document.createElement('span');
        duo.className = 'duo';
        duo.appendChild(view.dieEl(4, WHITE, false));
        duo.appendChild(view.dieEl(2, 1 - WHITE, false));
        b.appendChild(duo);
      } else b.appendChild(view.dieEl(5, WHITE, false));
      const t = document.createElement('span');
      t.textContent = z.name;
      b.appendChild(t);
      b.addEventListener('click', () => { applyZar(z.id); saveSettings(); Sound.diceHits([{ at: 0, die: 0, power: 1 }]); });
      box.appendChild(b);
    }
  }
  applyZar(settings.zar);
  applyTheme(settings.theme);
  refreshResume();
  syncSettingsUI();
  render();

  // Davet bağlantısı (?oda=7): doğrudan o odaya misafir olarak gir
  (function joinFromLink() {
    let code = null;
    try { code = Online.cleanCode(new URLSearchParams(location.search).get('oda') || ''); } catch (e) { code = null; }
    if (!code || !Online.serverUrl()) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) { /* yok say */ }
    const modeBtn = document.querySelector('[data-mode="online"]');
    if (modeBtn) modeBtn.click();
    // Bir dokunuşla katılınır: tarayıcı sesi ancak dokunuştan sonra açar
    askConfirm('Tavla daveti', 'Arkadaşınızın ' + code + ' numaralı odasına katılın; oyun hemen başlar.', 'Odaya katıl').then((ok) => {
      if (!ok) return;
      const saved = load(ONLINE_KEY, null);
      if (saved && saved.v === 2 && saved.code === code && saved.snap) enterRoom(code, saved.role, saved);
      else enterRoom(code, 'guest', null);
    });
  })();

  // Ücretsiz sunucu uyuyorsa şimdiden uyandır (kodla oyuna geçince hazır olsun)
  try { Online.wake(); } catch (e) { /* */ }
  // Çevrim dışı önbellek: sunucu uyurken ya da hata verirken oyun telefondaki kopyadan açılır.
  // Yalnızca oyunun kendi sitesinde (sunucu sw.js'i sunar); Android uygulaması dosyaları zaten içinde taşır.
  if (root.navigator && 'serviceWorker' in root.navigator && Online.serverUrl() && !root.TAVLA_UYGULAMA &&
      /^https?:$/.test(location.protocol) && location.origin && (Online.serverUrl().indexOf(location.host) >= 0 || root.TAVLA_SW === true)) {
    const reg = () => { root.navigator.serviceWorker.register('sw.js').catch(() => {}); };
    if (document.readyState === 'complete') reg(); else root.addEventListener('load', reg);
  }

  // Hata ayıklama ve uçtan uca testler için.
  root.TavlaGame = {
    G, view, settings, newGame, startGame, showStart, undo, confirmTurn, humanRoll, selectSource, moveTo, startLesson, applyTheme,
    resumeLocal, startLesson, openStats, openHistory, onNewGameRequest, get stats() { return stats; },
    logFacts, talkTurn, startTurn, hopelessFor, render, // test ve hata ayıklama için
  };
})(window);
