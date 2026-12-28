/*
 * Türk Tavlası — yapay zekâ çalışanı (Web Worker)
 * Hesaplamayı ana iş parçacığının dışında yapar; arayüz hiç donmaz.
 * Kural motoru ve yapay zekâ, sayfadakiyle aynı dosyalardır.
 */
/* global importScripts, TavlaAI */
importScripts('engine.js', 'ai.js');

self.onmessage = (ev) => {
  const m = ev.data || {};
  if (m.type !== 'choose') return;
  let result = null;
  let error = null;
  try {
    const r = TavlaAI.chooseTurn(m.state, m.player, m.dice, m.level, {
      timeLimitMs: m.timeLimitMs, style: m.style,
    });
    if (r) result = { moves: r.moves, state: r.state, info: r.info };
  } catch (e) {
    error = String(e && e.message || e);
  }
  self.postMessage({ id: m.id, result, error });
};
