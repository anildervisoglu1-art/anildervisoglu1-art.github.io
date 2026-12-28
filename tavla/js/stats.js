/*
 * Türk Tavlası — istatistikler
 * ---------------------------------------------------------------
 * Bilgisayara karşı, turnuva ve çevrim içi oyunların sonuçları,
 * seviyelere göre başarı, seriler ve bu cihazda atılan zarların dağılımı.
 * Her oyun benzersiz bir anahtarla (oda kimliği + oyun kimliği) bir kez
 * sayılır: aynı sonuç sayfa yenilense ya da rakipten yeniden gelse de
 * ikinci kez eklenmez.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavlaStats = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const MAX_KEYS = 400;

  function create() {
    return {
      v: 1, games: 0, won: 0, lost: 0, marsWon: 0, marsLost: 0, points: 0,
      streak: 0, bestStreak: 0, byLevel: {}, online: { won: 0, lost: 0 },
      dice: [0, 0, 0, 0, 0, 0], doubles: 0, rolls: 0, counted: [],
    };
  }

  /** Bozuk ya da eski kayıtları onarır. */
  function normalize(st) {
    const base = create();
    if (!st || typeof st !== 'object' || st.v !== 1) return base;
    const out = Object.assign(base, st);
    if (!Array.isArray(out.dice) || out.dice.length !== 6) out.dice = [0, 0, 0, 0, 0, 0];
    if (!Array.isArray(out.counted)) out.counted = [];
    if (!out.byLevel || typeof out.byLevel !== 'object') out.byLevel = {};
    if (!out.online || typeof out.online !== 'object') out.online = { won: 0, lost: 0 };
    return out;
  }

  /** Bu anahtarlı oyun daha önce sayıldı mı? */
  const isCounted = (st, key) => st.counted.indexOf(key) >= 0;

  /**
   * Oyun sonucunu ekle. g: {key, mode:'cpu'|'tour'|'online', level, won, mars, points}
   * Dönüş: eklendiyse true, daha önce sayılmışsa false.
   */
  function recordGame(st, g) {
    if (!g || !g.key || isCounted(st, g.key)) return false;
    st.counted.push(g.key);
    if (st.counted.length > MAX_KEYS) st.counted.splice(0, st.counted.length - MAX_KEYS);
    st.games++;
    if (g.won) {
      st.won++;
      st.points += g.points || 1;
      if (g.mars) st.marsWon++;
      st.streak = st.streak > 0 ? st.streak + 1 : 1;
      st.bestStreak = Math.max(st.bestStreak, st.streak);
    } else {
      st.lost++;
      if (g.mars) st.marsLost++;
      st.streak = st.streak < 0 ? st.streak - 1 : -1;
    }
    if (g.mode === 'online') {
      if (g.won) st.online.won++; else st.online.lost++;
    } else if (g.level) {
      const b = st.byLevel[g.level] || (st.byLevel[g.level] = { won: 0, lost: 0 });
      if (g.won) b.won++; else b.lost++;
    }
    return true;
  }

  function recordRoll(st, a, b) {
    if (!(a >= 1 && a <= 6 && b >= 1 && b <= 6)) return;
    st.dice[a - 1]++;
    st.dice[b - 1]++;
    st.rolls++;
    if (a === b) st.doubles++;
  }

  const rate = (w, l) => (w + l ? Math.round((100 * w) / (w + l)) : 0);

  return { create, normalize, recordGame, recordRoll, isCounted, rate };
});
