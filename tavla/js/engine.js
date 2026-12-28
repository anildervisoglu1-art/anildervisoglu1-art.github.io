/*
 * Türk Tavlası — kural motoru
 * ---------------------------------------------------------------
 * Bu dosya arayüzden tamamen bağımsızdır; hem tarayıcıda (window.TavlaEngine)
 * hem Node.js'te (require) çalışır. İnsan oyuncu, yapay zekâ ve testler
 * hamle üretmek için yalnızca buradaki getValidTurns / legalFirstMoves
 * fonksiyonlarını kullanır.
 *
 * Tahta gösterimi
 *   points[0..23] : işaretli sayı. Pozitif = BEYAZ (insan) taş sayısı,
 *                   negatif = SİYAH (bilgisayar) taş sayısı.
 *   points[i], beyazın kendi numaralandırmasıyla (i+1). haneye karşılık gelir.
 *   BEYAZ 24 → 1 yönünde ilerler, evi 1–6 (indeks 0–5).
 *   SİYAH 1 → 24 yönünde ilerler, evi beyaz numarasıyla 19–24 (indeks 18–23).
 *   bar[p] : kırılıp bara konmuş taş sayısı, off[p] : toplanmış taş sayısı.
 *
 * "Mesafe" (dist): bir taşın toplanmaya kalan uzaklığı, oyuncunun kendi
 * numaralandırmasındaki hane numarasıdır (1..24, bar = 25).
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavlaEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WHITE = 0;
  const BLACK = 1;
  const BAR = 'bar';
  const OFF = 'off';
  const CHECKERS = 15;

  /* ---------------- Durum yardımcıları ---------------- */

  function emptyState() {
    return { points: new Array(24).fill(0), bar: [0, 0], off: [0, 0] };
  }

  /** Standart başlangıç dizilimi (her oyuncu kendi numarasıyla):
   *  24'te 2, 13'te 5, 8'de 3, 6'da 5 taş. */
  function createInitialState() {
    return setupPosition({
      white: { 24: 2, 13: 5, 8: 3, 6: 5 },
      black: { 24: 2, 13: 5, 8: 3, 6: 5 },
    });
  }

  /**
   * Test ve senaryo kurulumu için: her renk kendi hane numarasıyla verilir.
   * spec = { white: {hane: adet}, black: {hane: adet}, bar: [b, s] }
   * Toplanan taş sayısı otomatik hesaplanır (15 - tahtadaki - bardaki).
   */
  function setupPosition(spec) {
    const s = emptyState();
    const bar = spec.bar || [0, 0];
    s.bar = [bar[0] || 0, bar[1] || 0];
    const place = (p, table) => {
      let n = 0;
      for (const key of Object.keys(table || {})) {
        const d = Number(key);
        const c = table[key];
        if (!(d >= 1 && d <= 24) || !(c >= 0)) throw new Error('Geçersiz hane: ' + key);
        const i = idxOf(p, d);
        if (c === 0) continue;
        if (s.points[i] !== 0) throw new Error('Aynı hanede iki renk olamaz: ' + i);
        s.points[i] = p === WHITE ? c : -c;
        n += c;
      }
      return n;
    };
    const w = place(WHITE, spec.white);
    const b = place(BLACK, spec.black);
    s.off = [CHECKERS - w - s.bar[0], CHECKERS - b - s.bar[1]];
    if (s.off[0] < 0 || s.off[1] < 0) throw new Error('15 taştan fazla taş yerleştirildi');
    return s;
  }

  function cloneState(s) {
    return { points: s.points.slice(), bar: s.bar.slice(), off: s.off.slice() };
  }

  function countAt(s, p, i) {
    const v = s.points[i];
    if (p === WHITE) return v > 0 ? v : 0;
    return v < 0 ? -v : 0;
  }

  /** İndeksin p oyuncusuna göre toplanma mesafesi (kendi hane numarası). */
  function distOf(p, i) {
    return p === WHITE ? i + 1 : 24 - i;
  }

  /** p oyuncusunun d numaralı hanesinin indeksi. */
  function idxOf(p, d) {
    return p === WHITE ? d - 1 : 24 - d;
  }

  function stateKey(s) {
    return s.points.join(',') + '|' + s.bar[0] + ',' + s.bar[1];
  }

  /** Bütün taşlar evde mi? (bar boş ve 7+ hanede taş yok) */
  function allHome(s, p) {
    if (s.bar[p] > 0) return false;
    for (let i = 0; i < 24; i++) {
      if (countAt(s, p, i) > 0 && distOf(p, i) > 6) return false;
    }
    return true;
  }

  function pipCount(s, p) {
    let pip = s.bar[p] * 25;
    for (let i = 0; i < 24; i++) pip += countAt(s, p, i) * distOf(p, i);
    return pip;
  }

  /* ---------------- Zar yardımcıları ---------------- */

  /** İki zardan oynanacak zar listesi: çift gelirse dört kez. */
  function expandDice(d1, d2) {
    return d1 === d2 ? [d1, d1, d1, d1] : [d1, d2];
  }

  function removeDie(dice, v) {
    const k = dice.indexOf(v);
    if (k < 0) return dice.slice();
    return dice.slice(0, k).concat(dice.slice(k + 1));
  }

  /* ---------------- Tek hamle üretimi ---------------- */

  /**
   * p oyuncusunun tek bir zar değeriyle yapabileceği tüm tekil hamleler.
   * - Barda taş varsa YALNIZCA bardan giriş üretilir (önce bara girme zorunluluğu).
   * - Rakibin 2+ taşı olan haneye gidilemez (kapalı hane).
   * - Rakibin tek taşı olan haneye gidilirse taş kırılır.
   * - Toplama yalnızca bütün taşlar evdeyken: tam zarla, ya da zar en
   *   uzaktaki taştan büyükse en uzaktaki taşla.
   */
  function generateMoves(s, p, die) {
    const out = [];
    const o = 1 - p;
    if (s.bar[p] > 0) {
      const ti = idxOf(p, 25 - die);
      const oc = countAt(s, o, ti);
      if (oc < 2) out.push({ from: BAR, to: ti, die, hit: oc === 1 });
      return out;
    }
    let canBear = true;
    let highest = 0;
    for (let i = 0; i < 24; i++) {
      if (countAt(s, p, i) > 0) {
        const d = distOf(p, i);
        if (d > 6) canBear = false;
        if (d > highest) highest = d;
      }
    }
    for (let i = 0; i < 24; i++) {
      if (countAt(s, p, i) === 0) continue;
      const d = distOf(p, i);
      const t = d - die;
      if (t >= 1) {
        const ti = idxOf(p, t);
        const oc = countAt(s, o, ti);
        if (oc < 2) out.push({ from: i, to: ti, die, hit: oc === 1 });
      } else if (canBear && (t === 0 || d === highest)) {
        out.push({ from: i, to: OFF, die, hit: false });
      }
    }
    return out;
  }

  /** Hamleyi uygular, YENİ durum döndürür (girdi değişmez). Kırma burada yeniden hesaplanır. */
  function applyMove(s, p, m) {
    const n = cloneState(s);
    const o = 1 - p;
    const sg = p === WHITE ? 1 : -1;
    if (m.from === BAR) {
      if (n.bar[p] <= 0) throw new Error('Barda taş yok');
      n.bar[p]--;
    } else {
      if (countAt(n, p, m.from) <= 0) throw new Error('Kaynak hanede taş yok: ' + m.from);
      n.points[m.from] -= sg;
    }
    if (m.to === OFF) {
      n.off[p]++;
    } else {
      const oc = countAt(n, o, m.to);
      if (oc >= 2) throw new Error('Kapalı haneye hamle: ' + m.to);
      if (oc === 1) {
        n.points[m.to] = 0;
        n.bar[o]++;
      }
      n.points[m.to] += sg;
    }
    return n;
  }

  /* ---------------- Tam tur üretimi (tek güvenilir kaynak) ---------------- */

  /**
   * Verilen zarlarla oynanabilecek TÜM yasal tam turları döndürür.
   * Her tur: { moves: [...], state: sonDurum, used: kullanılan zar sayısı }.
   *
   * Uygulanan kurallar:
   *  1) Mümkün olan en fazla sayıda zar kullanılmalıdır (sıra serbest).
   *  2) İki farklı zardan yalnızca biri oynanabiliyorsa ve büyük zar
   *     oynanabiliyorsa büyük zar oynanmalıdır.
   *  3) Tur içinde oyunu bitiren (15. taşı toplayan) dizi, kalan zarlar
   *     kullanılamasa da tam sayılır.
   *  4) Aynı son konuma ulaşan diziler tek kez döndürülür.
   * Oynanabilir hamle yoksa boş dizi döner (sıra geçer).
   */
  function getValidTurns(s, p, dice) {
    if (!dice || dice.length === 0) return [];
    if (s.off[p] >= CHECKERS || s.off[1 - p] >= CHECKERS) return []; // oyun bitmiş
    const total = dice.length;
    const results = [];
    const seen = new Set();
    let maxUsed = 0;

    const dfs = (st, rem, moves) => {
      let moved = false;
      if (st.off[p] < CHECKERS) {
        const tried = [];
        for (let k = 0; k < rem.length; k++) {
          const v = rem[k];
          if (tried.indexOf(v) >= 0) continue;
          tried.push(v);
          const ms = generateMoves(st, p, v);
          if (ms.length === 0) continue;
          const rem2 = rem.slice(0, k).concat(rem.slice(k + 1));
          const remKey = rem2.slice().sort().join('');
          for (const m of ms) {
            moved = true;
            const st2 = applyMove(st, p, m);
            const key = stateKey(st2) + '#' + remKey;
            if (seen.has(key)) continue; // aynı ara duruma başka sırayla gelindi
            seen.add(key);
            dfs(st2, rem2, moves.concat([m]));
          }
        }
      }
      if (!moved) {
        const used = st.off[p] === CHECKERS ? total : moves.length;
        results.push({ moves, state: st, used });
        if (used > maxUsed) maxUsed = used;
      }
    };
    dfs(cloneState(s), dice.slice(), []);

    if (maxUsed === 0) return [];
    let filtered = results.filter((r) => r.used === maxUsed);
    if (maxUsed === 1 && total === 2 && dice[0] !== dice[1]) {
      const big = Math.max(dice[0], dice[1]);
      const withBig = filtered.filter((r) => r.moves[0].die === big);
      if (withBig.length) filtered = withBig;
    }
    const out = [];
    const finals = new Set();
    for (const r of filtered) {
      const k = stateKey(r.state);
      if (finals.has(k)) continue;
      finals.add(k);
      out.push(r);
    }
    return out;
  }

  /**
   * Kalan zarlarla ŞU AN yapılabilecek yasal tekil hamleler.
   * Bir hamle, ancak onunla başlayan ve getValidTurns'ün izin verdiği
   * kadar zar kullanan bir devam mümkünse yasaldır. Böylece insan
   * oyuncu hamlelerini tek tek yaparken de aynı kurallar birebir geçerlidir.
   */
  function legalFirstMoves(s, p, dice) {
    const turns = getValidTurns(s, p, dice);
    if (turns.length === 0) return [];
    const maxUsed = turns[0].used;
    const nonDouble = dice.length === 2 && dice[0] !== dice[1];
    const big = Math.max.apply(null, dice);
    const restrictBig = maxUsed === 1 && nonDouble && turns.some((t) => t.moves[0].die === big);
    const out = [];
    const tried = [];
    for (const v of dice) {
      if (tried.indexOf(v) >= 0) continue;
      tried.push(v);
      if (restrictBig && v !== big) continue;
      for (const m of generateMoves(s, p, v)) {
        const s2 = applyMove(s, p, m);
        let used;
        if (s2.off[p] === CHECKERS) used = dice.length;
        else {
          const sub = getValidTurns(s2, p, removeDie(dice, v));
          used = 1 + (sub.length ? sub[0].used : 0);
        }
        if (used === maxUsed) out.push(m);
      }
    }
    return out;
  }

  /** Kalan zarla hiç yasal hamle var mı? */
  function hasAnyMove(s, p, dice) {
    return getValidTurns(s, p, dice).length > 0;
  }

  /* ---------------- Oyun sonu ---------------- */

  /** Oyun bittiyse { winner, mars, points } döndürür; bitmediyse null.
   *  Türk tavlasında: normal galibiyet 1, mars (rakip hiç taş toplayamadıysa) 2 puan. */
  function getResult(s) {
    for (const p of [WHITE, BLACK]) {
      if (s.off[p] === CHECKERS) {
        const mars = s.off[1 - p] === 0;
        return { winner: p, mars, points: mars ? 2 : 1 };
      }
    }
    return null;
  }

  /* ---------------- Doğrulama ve notasyon ---------------- */

  /** Durumun tutarlılığını denetler; sorun varsa açıklama dizisi döner. */
  function validateState(s) {
    const errors = [];
    const tot = [s.bar[0] + s.off[0], s.bar[1] + s.off[1]];
    for (let i = 0; i < 24; i++) {
      const v = s.points[i];
      if (!Number.isInteger(v)) errors.push('Tam sayı olmayan hane ' + i);
      if (v > 0) tot[0] += v;
      if (v < 0) tot[1] -= v;
    }
    if (tot[0] !== CHECKERS) errors.push('Beyaz taş sayısı ' + tot[0]);
    if (tot[1] !== CHECKERS) errors.push('Siyah taş sayısı ' + tot[1]);
    return errors;
  }

  function sameMove(a, b) {
    return a.from === b.from && a.to === b.to && a.die === b.die;
  }

  /** Hamlenin oyuncunun kendi numaralandırmasıyla yazımı, ör. "24/18", "bar/22*", "6/çık". */
  function formatMove(p, m) {
    const from = m.from === BAR ? 'bar' : String(distOf(p, m.from));
    const to = m.to === OFF ? 'çık' : String(distOf(p, m.to));
    return from + '/' + to + (m.hit ? '*' : '');
  }

  function formatMoves(p, moves) {
    return moves.map((m) => formatMove(p, m)).join(' ');
  }

  return {
    WHITE, BLACK, BAR, OFF, CHECKERS,
    emptyState, createInitialState, setupPosition, cloneState,
    countAt, distOf, idxOf, stateKey, allHome, pipCount,
    expandDice, removeDie,
    generateMoves, applyMove, getValidTurns, legalFirstMoves, hasAnyMove,
    getResult, validateState, sameMove, formatMove, formatMoves,
  };
});
