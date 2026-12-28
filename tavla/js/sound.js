/*
 * Türk Tavlası — sesler
 * Ses dosyası gerektirmez: sesler Web Audio API ile anlık üretilir.
 * Her olayın kendine özgü sesi vardır: zarın ahşaba çarpıp yuvarlanması,
 * taşın haneye konması (tok ahşap), kırma (iki taşın sert çarpışması),
 * taş toplama (kasaya kayan taş), pas, kazanma/kaybetme ve mars.
 * Açık/kapalı ve ses düzeyi tercihi tarayıcıda saklanır.
 */
(function (root) {
  'use strict';

  const KEY = 'tavla.sound';
  const VKEY = 'tavla.volume';
  let ctx = null;
  let master = null;
  let enabled = true;
  let volume = 0.7;
  try {
    enabled = root.localStorage.getItem(KEY) !== '0';
    const v = Number(root.localStorage.getItem(VKEY));
    if (root.localStorage.getItem(VKEY) != null && v >= 0 && v <= 1) volume = v;
  } catch (e) { /* gizli mod vb. */ }

  function audio() {
    if (!enabled) return null;
    if (!ctx) {
      const C = root.AudioContext || root.webkitAudioContext;
      if (!C) return null;
      try { ctx = new C({ latencyHint: 'interactive' }); } catch (e) { ctx = new C(); }
      master = ctx.createGain();
      master.gain.value = volume;
      master.connect(ctx.destination);
    }
    if (ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume(); } catch (e) { /* */ } }
    if (volume <= 0) return null;
    return ctx;
  }

  /*
   * Gecikmesiz ses için:
   *  1) Ses motoru ilk dokunuşta açılır ve her dokunuşta uyanık tutulur (telefonlar
   *     motoru uyutur; uyanması ilk sesi geciktirir).
   *  2) Sesler, canlandırmanın olay anına (taş inişi, zar düşüşü) ses saatiyle önceden
   *     yerleştirilir; cihazın çıkış gecikmesi kadar erken başlatılır ki kulağa tam o
   *     anda gelsin.
   */
  let unlocked = false;
  function warm() {
    const ac = audio();
    if (!ac || unlocked) return;
    try { // iOS: sessiz kısa bir ses motoru gerçekten açar
      const b = ac.createBuffer(1, 1, ac.sampleRate);
      const s = ac.createBufferSource();
      s.buffer = b;
      s.connect(ac.destination);
      s.start(0);
      unlocked = true;
    } catch (e) { /* */ }
  }
  if (root.addEventListener) {
    for (const ev of ['pointerdown', 'touchstart', 'keydown']) root.addEventListener(ev, warm, { capture: true, passive: true });
    root.addEventListener('visibilitychange', () => {
      if (root.document && !root.document.hidden && ctx) warm();
    });
  }

  function latency(ac) {
    const l = (ac.outputLatency || 0) + (ac.baseLatency || 0);
    return Math.max(0, Math.min(0.25, l || 0));
  }
  /** Ses saatinde, şimdiden `delay` saniye sonra duyulacak an (çıkış gecikmesi düşülmüş). */
  function when(ac, delay) {
    return ac.currentTime + Math.max(0, (delay || 0) - latency(ac));
  }

  // Henüz başlamamış sesler: canlandırma iptal edilirse (yeni oyun vb.) susturulur.
  let pending = [];
  function track(node, t) {
    const now = ctx ? ctx.currentTime : 0;
    pending = pending.filter((x) => x.t > now);
    if (t > now + 0.005) pending.push({ node, t });
  }

  let noiseBuf = null;
  function noise(ac) {
    if (!noiseBuf) {
      noiseBuf = ac.createBuffer(1, Math.floor(ac.sampleRate * 0.25), ac.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  /** Kısa, filtrelenmiş gürültü patlaması: tahta/zar tıkırtısı. */
  function knock(ac, t, freq, dur, gain) {
    const src = ac.createBufferSource();
    src.buffer = noise(ac);
    const f = ac.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = freq;
    f.Q.value = 3;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(master);
    src.start(t);
    src.stop(t + dur + 0.02);
    track(src, t);
  }

  function tone(ac, t, freq, dur, gain, type) {
    const o = ac.createOscillator();
    o.type = type || 'sine';
    o.frequency.value = freq;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
    track(o, t);
  }

  /** Düşük frekanslı tok vuruş: ahşap gövdenin rezonansı. */
  function thud(ac, t, freq, dur, gain) {
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(freq, t + dur * 0.6);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + dur + 0.02);
    track(o, t);
  }

  const rnd = (a, b) => a + Math.random() * (b - a);

  // Kayıtlı ses dosyaları (tepki sesleri): bir kez indirilip çözülür, ana ses düğmesinden çalınır.
  const clips = new Map(); // url → Promise<AudioBuffer|null>
  let clipNow = null;
  function loadClip(url) {
    if (!clips.has(url)) {
      const ac = audio();
      if (!ac || !root.fetch) return Promise.resolve(null);
      clips.set(url, root.fetch(url).then((r) => (r.ok ? r.arrayBuffer() : null))
        .then((b) => (b ? new Promise((ok, no) => ac.decodeAudioData(b, ok, no)) : null))
        .catch(() => { clips.delete(url); return null; }));
    }
    return clips.get(url);
  }

  const Sound = {
    get enabled() { return enabled; },
    get volume() { return volume; },
    setEnabled(v) {
      enabled = !!v;
      try { root.localStorage.setItem(KEY, enabled ? '1' : '0'); } catch (e) { /* yok say */ }
      if (enabled) audio();
    },
    setVolume(v) {
      volume = Math.max(0, Math.min(1, Number(v) || 0));
      try { root.localStorage.setItem(VKEY, String(volume)); } catch (e) { /* yok say */ }
      if (master) master.gain.value = volume;
    },
    /** Ses motorunu şimdi aç/uyandır (dokunuş anında çağrılır). */
    warm,
    /** Ses dosyalarını önceden indir. */
    preload(urls) { if (audio()) for (const u of urls) loadClip(u); },
    /**
     * Kayıtlı sesi çal (önceki tepki sesi susar). Döner: Promise<boolean> (çalındı mı).
     * İndirilmemişse indirip hemen çalar.
     */
    clip(url) {
      const ac = audio();
      if (!ac) return Promise.resolve(false);
      return loadClip(url).then((buf) => {
        if (!buf || !master) return false;
        if (clipNow) { try { clipNow.stop(); } catch (e) { /* */ } }
        const src = ac.createBufferSource();
        src.buffer = buf;
        src.connect(master);
        src.start(ac.currentTime + 0.01);
        clipNow = src;
        src.onended = () => { if (clipNow === src) clipNow = null; };
        return true;
      });
    },
    /** Başlamamış bütün sesleri sustur (canlandırmalar iptal edildiğinde). */
    stopPending() {
      for (const x of pending) { try { x.node.stop(); } catch (e) { /* */ } }
      pending = [];
    },
    /**
     * Zar sesleri, canlandırmanın çarpma anlarında: hits = [{at: sn, die: k, power: 0..1}].
     * at: şimdiden kaç saniye sonra zarın tahtaya değdiği. İlk değme serttir (gövde vuruşuyla).
     */
    diceHits(hits) {
      const ac = audio();
      if (!ac) return;
      for (const h of hits || []) {
        const t = when(ac, h.at);
        const g = 0.55 * Math.max(0.05, Math.min(1, h.power == null ? 1 : h.power));
        knock(ac, t, rnd(1700, 2600) - (h.die || 0) * 300, 0.035, g);
        if (h.power == null || h.power >= 0.9) thud(ac, t, 140 + (h.die || 0) * 25, 0.09, 0.35);
      }
    },
    /** Eski çağrılar için: canlandırmasız zar sesi (hemen). */
    dice() {
      Sound.diceHits([{ at: 0, die: 0, power: 1 }, { at: 0.07, die: 0, power: 0.5 }, { at: 0.04, die: 1, power: 1 }, { at: 0.12, die: 1, power: 0.45 }]);
    },
    /** Taş haneye konur: yumuşak, tok ahşap sesi. delay: taşın inmesine kalan süre (sn). */
    place(delay) {
      const ac = audio();
      if (!ac) return;
      const t = when(ac, delay);
      knock(ac, t, 650, 0.06, 0.45);
      thud(ac, t, 110, 0.12, 0.4);
    },
    /**
     * Kırma: iki taşın sert çarpışması (delay) ve kırılan taşın bara düşüşü (barDelay).
     */
    hit(delay, barDelay) {
      const ac = audio();
      if (!ac) return;
      const t = when(ac, delay);
      const tb = barDelay == null ? t + 0.2 : Math.max(t + 0.05, when(ac, barDelay));
      knock(ac, t, 2400, 0.04, 0.8);
      knock(ac, t + 0.012, 1500, 0.06, 0.5);
      thud(ac, t, 160, 0.1, 0.35);
      knock(ac, tb, 800, 0.08, 0.35);
      thud(ac, tb, 95, 0.14, 0.3);
    },
    /** Taş toplama: taş kasaya kayar ve yığına oturur (delay: kasaya varış). */
    bearOff(delay) {
      const ac = audio();
      if (!ac) return;
      // Kayma sesi varıştan 0.15 sn önce başlar, oturma sesi varışta.
      const t = Math.max(ac.currentTime, when(ac, delay) - 0.15);
      const src = ac.createBufferSource();
      src.buffer = noise(ac);
      const f = ac.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(1800, t);
      f.frequency.exponentialRampToValueAtTime(500, t + 0.16);
      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      src.connect(f).connect(g).connect(master);
      src.start(t);
      src.stop(t + 0.2);
      track(src, t);
      knock(ac, t + 0.15, 1100, 0.05, 0.4);
      tone(ac, t + 0.15, 520, 0.12, 0.05, 'triangle');
    },
    pass() {
      const ac = audio();
      if (!ac) return;
      const t = ac.currentTime;
      tone(ac, t, 330, 0.15, 0.1);
      tone(ac, t + 0.15, 247, 0.22, 0.1);
    },
    /** big: mars ya da maç kazanma — biraz daha uzun bir nağme. */
    win(big) {
      const ac = audio();
      if (!ac) return;
      const t = ac.currentTime;
      const notes = big ? [523, 659, 784, 1047, 1319] : [523, 659, 784, 1047];
      notes.forEach((f, i) => tone(ac, t + i * 0.12, f, 0.32, 0.13, 'triangle'));
      if (big) tone(ac, t + notes.length * 0.12, 1568, 0.6, 0.08, 'sine');
    },
    lose() {
      const ac = audio();
      if (!ac) return;
      const t = ac.currentTime;
      [392, 330, 262].forEach((f, i) => tone(ac, t + i * 0.16, f, 0.35, 0.11, 'triangle'));
    },
  };

  root.TavlaSound = Sound;
})(typeof window !== 'undefined' ? window : globalThis);
