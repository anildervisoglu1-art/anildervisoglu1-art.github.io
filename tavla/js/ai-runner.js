/*
 * Türk Tavlası — yapay zekâ çalıştırıcı
 * ---------------------------------------------------------------
 * Hesaplamayı mümkünse Web Worker'da yapar (js/ai-worker.js). Worker
 * açılamazsa (ör. index.html dosyadan açıldığında tarayıcı izin vermez)
 * aynı hesabı ana iş parçacığında küçük dilimlere bölerek yapar.
 *
 * İptal: cancel() bekleyen her isteği null ile sonuçlandırır ve Worker'ı
 * sonlandırır (yeni oyun / menüye dönüş). Böylece eski bir hesaplamanın
 * sonucu yeni oyuna asla karışmaz.
 *
 * Güvenlik: Worker'dan gelen sonuç, motorun o konum ve zar için ürettiği
 * yasal turlardan biri değilse kullanılmaz; ana iş parçacığında yeniden
 * hesaplanır.
 */
(function (root) {
  'use strict';
  const E = root.TavlaEngine;
  const AI = root.TavlaAI;

  let worker = null;
  let workerBroken = false;
  let seq = 0;
  const pending = new Map(); // id → {resolve, fallback}
  const asyncSignals = new Set();

  function getWorker() {
    if (workerBroken || typeof root.Worker !== 'function') return null;
    if (worker) return worker;
    try {
      worker = new root.Worker('js/ai-worker.js');
    } catch (e) {
      workerBroken = true;
      return null;
    }
    worker.onmessage = (ev) => {
      const m = ev.data || {};
      const job = pending.get(m.id);
      if (!job) return; // iptal edilmiş
      pending.delete(m.id);
      if (m.error || !m.result) job.fallback();
      else job.resolve(m.result);
    };
    worker.onerror = (ev) => {
      if (ev && ev.preventDefault) ev.preventDefault();
      // Worker yüklenemedi ya da çöktü: bekleyenleri ana iş parçacığında bitir.
      workerBroken = true;
      try { worker.terminate(); } catch (e) { /* yok say */ }
      worker = null;
      const jobs = [...pending.values()];
      pending.clear();
      jobs.forEach((j) => j.fallback());
    };
    return worker;
  }

  /** İşçinin önerdiği eli kurallara göre doğrular; geçerliyse motorun kendi
   *  ürettiği hamle dizisini döndürür (işçinin hamle listesine güvenilmez). */
  function legalize(state, player, dice, result) {
    if (!result || !result.state) return null;
    const key = E.stateKey(result.state);
    const t = E.getValidTurns(state, player, dice).find((v) => E.stateKey(v.state) === key);
    return t ? Object.assign({}, result, { moves: t.moves, state: t.state }) : null;
  }

  function runAsync(state, player, dice, level, opts) {
    const signal = { cancelled: false };
    asyncSignals.add(signal);
    return AI.chooseTurnAsync(state, player, dice, level, Object.assign({}, opts, { signal }))
      .finally(() => asyncSignals.delete(signal));
  }

  /**
   * Hamle seç. Promise: {moves, state, info} ya da (iptalde / hamle yoksa) null.
   * opts: {timeLimitMs, style}
   */
  function choose(state, player, dice, level, opts) {
    opts = opts || {};
    const w = getWorker();
    if (!w) return runAsync(state, player, dice, level, opts);
    const id = ++seq;
    return new Promise((resolve) => {
      let settled = false;
      const done = (v) => { if (!settled) { settled = true; resolve(v); } };
      const fallback = () => { runAsync(state, player, dice, level, opts).then(done, () => done(null)); };
      pending.set(id, {
        resolve: (r) => {
          const lr = legalize(state, player, dice, r); if (lr) done(lr);
          else fallback();
        },
        fallback,
        cancel: () => done(null),
      });
      try {
        w.postMessage({ type: 'choose', id, state, player, dice, level, timeLimitMs: opts.timeLimitMs, style: opts.style });
      } catch (e) {
        pending.delete(id);
        fallback();
      }
    });
  }

  /** Bekleyen bütün hesaplamaları iptal et. */
  function cancel() {
    const jobs = [...pending.values()];
    pending.clear();
    jobs.forEach((j) => j.cancel());
    asyncSignals.forEach((s) => { s.cancelled = true; });
    asyncSignals.clear();
    if (worker) {
      try { worker.terminate(); } catch (e) { /* yok say */ }
      worker = null; // bir sonraki istekte yenisi açılır
    }
  }

  root.TavlaAIRunner = { choose, cancel, usingWorker: () => !!worker && !workerBroken };
})(window);
