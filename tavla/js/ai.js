/*
 * Türk Tavlası — yapay zekâ
 * ---------------------------------------------------------------
 * Beş seviye vardır (Çaylak, Normal, Usta, Dahi, Ultra Dahi); hepsi
 * hamleleri YALNIZCA TavlaEngine.getValidTurns ile alır, yani insanla aynı
 * kurallara tabidir. Seviye zarı değiştirmez; yalnızca karar kalitesi değişir:
 *
 *  ÇAYLAK: Usta'nın basit riskli değerlendirmesi + büyük gürültü (σ = 22);
 *    çoğu zaman makul ama sık sık açık hata yapar.
 *  NORMAL: Usta'nın değerlendirmesi + belirgin gürültü (σ = 9).
 *  USTA: tam yapısal değerlendirme, ancak açık taş riski 21 zarla hesaplanmaz,
 *    basit bir cezayla tahmin edilir.
 *  DAHİ ve ULTRA DAHİ: aşağıda.
 *
 * Rakip karakterleri (saldırgan, savunmacı, kaçışçı, risk alan, dengeli,
 * mars odaklı) değerlendirmedeki terimlerin ağırlıklarını değiştirir;
 * kurallar ve zarlar aynıdır. Zarlar oyun yöneticisi
 * tarafından atılır; yapay zekâ yalnızca o anki zarları görür, gelecek
 * zarları bilmez ve hiçbir zar sonucunu değiştiremez.
 *
 *  DAHİ (1 kat): bütün yasal tur dizilerini üretir, her son konumu
 *    konumsal değerlendirme fonksiyonuyla puanlar: pip farkı, açık taşların
 *    rakibin 21 zar kombinasyonuna göre kırılma olasılığı ve bedeli,
 *    kapı (hane) kurma, blokaj/prime, arka taşların kaçışı, bar durumu,
 *    yığılma, yarış ve toplama aşamasında kazanma/mars olasılığı.
 *
 *  ULTRA DAHİ (expectiminimax, 2–3 kat): Dahi'nin en iyi 12 adayını alır;
 *    2. katta her aday için rakibin olası 21 zarının (36 olasılıkla
 *    ağırlıklı) her birinde rakibin EN İYİ cevabını bulur ve ortalamayı
 *    hesaplar. Süre kalırsa en iyi 4 aday için 3. kata iner: rakibin her
 *    cevabından sonra BİZİM 21 olası zarımızı ve en iyi devamımızı da
 *    ortalar. Böylece "bu hamleden sonra rakip ne atar, ben sonra ne
 *    atarım?" sorusunu gerçekten oynayarak yanıtlar. Hamle başına süre
 *    sınırı vardır (varsayılan 2,5 sn); süre dolarsa tamamlanmış en derin
 *    katın sonucu kullanılır. Hesaplama küçük dilimlere bölünür; arayüz
 *    donmaz.
 */
(function (root, factory) {
  const engine = (typeof module === 'object' && module.exports)
    ? require('./engine.js')
    : root.TavlaEngine;
  const api = factory(engine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavlaAI = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (E) {
  'use strict';

  const now = (typeof performance !== 'undefined' && performance.now)
    ? () => performance.now()
    : () => Date.now();

  /** 21 farklı zar sonucu ve 36 üzerinden ağırlıkları. */
  const ROLLS = [];
  for (let a = 1; a <= 6; a++) {
    for (let b = a; b <= 6; b++) ROLLS.push([a, b, a === b ? 1 : 2]);
  }

  /* ---------------- Değerlendirme ağırlıkları ---------------- */

  // Kendi hane numarasına göre yapılmış kapının (2+ taş) değeri.
  const POINT_W = [0,
    2, 3, 5, 8, 10, 9,      // 1–6  ev
    7, 4, 2, 1, 1, 0.5,     // 7–12 dış saha (7 = bar kapısı)
    1, 0.5, 0.5, 0.5, 0.5, 3, // 13–18
    4, 7, 6, 4, 2, 1,       // 19–24 rakibin evindeki çapa (anchor)
  ];
  // Ardışık kapı (prime/blokaj) uzunluğuna göre değer.
  const PRIME_W = [0, 0, 1, 5, 12, 24, 42];
  const PIP_W = 1.6;
  const WIN = 100;
  const CLAMP = 190;

  /**
   * Rakip karakterleri: değerlendirme terimlerinin çarpanları.
   *  points: kapı yapma   attack: rakip arkadayken ev kapısı   prime: blokaj
   *  safety: kendi barımızdaki taşın cezası   hit: rakibin barındaki taşın değeri
   *  escape: arka taşların kaçışı   anchor: rakip evinde çapa
   *  risk: açık taş riskinin cezası   pip: pip farkı   mars: mars olasılığı
   */
  const STYLES = {
    dengeli:   { label: 'Dengeli' },
    saldirgan: { label: 'Saldırgan', attack: 1.5, hit: 1.7, risk: 0.75, prime: 1.15 },
    savunmaci: { label: 'Savunmacı', risk: 1.6, anchor: 1.7, safety: 1.3, attack: 0.85 },
    kacisci:   { label: 'Kaçışçı', escape: 2.0, pip: 1.3, anchor: 0.7, risk: 1.1 },
    riskci:    { label: 'Risk alan', risk: 0.5, points: 1.25, prime: 1.2 },
    mars:      { label: 'Mars odaklı', mars: 2.6, attack: 1.4, hit: 1.5, risk: 0.9, prime: 1.2 },
  };
  const DEFAULT_W = { points: 1, attack: 1, prime: 1, safety: 1, hit: 1, escape: 1, anchor: 1, risk: 1, pip: 1, mars: 1 };
  function weightsFor(style) {
    const st = STYLES[style] || STYLES.dengeli;
    return Object.assign({}, DEFAULT_W, st);
  }
  const NEUTRAL = weightsFor('dengeli');
  const ONE = { points: 1, attack: 1, prime: 1, bar: 1, escape: 1, anchor: 1 };

  /** state → p ve rakip için kendi mesafe koordinatlarında taş dizileri. */
  function relArrays(s, p) {
    const A = new Array(26).fill(0);
    const B = new Array(26).fill(0);
    const pts = s.points;
    for (let i = 0; i < 24; i++) {
      const v = pts[i];
      if (v > 0) {
        // beyaz: mesafe i+1 ; siyah: 24-i
        if (p === E.WHITE) A[i + 1] = v; else B[i + 1] = v;
      } else if (v < 0) {
        if (p === E.BLACK) A[24 - i] = -v; else B[24 - i] = -v;
      }
    }
    A[25] = s.bar[p];
    B[25] = s.bar[1 - p];
    return [A, B];
  }

  function homeMade(X) {
    let n = 0;
    for (let r = 1; r <= 6; r++) if (X[r] >= 2) n++;
    return n;
  }

  /** X tarafının yapısal puanı (Y rakip). Koordinatlar X'e göre. */
  function structure(X, Y, f) {
    f = f || ONE;
    let s = 0;
    const homeY = homeMade(Y);
    const homeX = homeMade(X);

    // Kapılar
    for (let r = 1; r <= 24; r++) {
      if (X[r] >= 2) s += POINT_W[r] * (r >= 19 ? f.anchor : f.points);
    }

    // Rakip barda / arkada sıkışmışken ev kapıları daha değerli
    let oppBack = Y[25];
    for (let q = 19; q <= 24; q++) oppBack += Y[q]; // Y'nin X evindeki taşları
    s += homeX * Math.min(oppBack, 4) * 1.2 * f.attack;

    // En uzun blokaj (prime) ve arkasında sıkışan rakip taşı
    let run = 0;
    for (let r = 1; r <= 25; r++) {
      if (r <= 24 && X[r] >= 2) { run++; continue; }
      if (run >= 3) {
        const lo = r - run; // blokajın en düşük hanesi
        let trapped = 0;
        for (let q = 26 - lo; q <= 25; q++) trapped += Y[q];
        s += PRIME_W[Math.min(run, 6)] * (trapped > 0 ? 1 : 0.25) * f.prime;
      }
      run = 0;
    }

    // Barda bekleyen taş: rakibin evi ne kadar kapalıysa o kadar kötü
    s -= X[25] * (6 + 4 * homeY + (homeY >= 5 ? 10 : 0)) * f.bar;

    // Arka taşların kaçışı: önündeki 6 hanede rakip kapısı
    for (let r = 13; r <= 25; r++) {
      if (X[r] === 0) continue;
      let blocks = 0;
      for (let t = r - 6; t <= r - 1; t++) {
        if (t >= 1 && Y[25 - t] >= 2) blocks++;
      }
      s -= X[r] * blocks * 1.2 * f.escape;
    }

    // Aşırı yığılma
    for (let r = 1; r <= 24; r++) if (X[r] > 3) s -= (X[r] - 3) * 1.0;

    return s;
  }

  /**
   * A'nın açık taşlarının (blot), sırası gelen B tarafından kırılma
   * riskinin beklenen bedeli. 21 zar kombinasyonu tek tek incelenir;
   * her zarda B'nin kırabileceği en pahalı taş sayılır.
   */
  function blotRisk(A, B) {
    const homeB = homeMade(B);
    const hit = new Array(26).fill(0); // B mesafesine göre
    let any = false;
    for (let r = 1; r <= 24; r++) {
      if (A[r] === 1) {
        hit[25 - r] = PIP_W * (25 - r) + 6 + 4 * homeB;
        any = true;
      }
    }
    if (!any) return 0;
    const blocked = new Array(26).fill(false);
    for (let q = 1; q <= 24; q++) blocked[q] = A[25 - q] >= 2;

    const sources = [];
    let combo = true;
    if (B[25] > 0) {
      sources.push(25);
      combo = B[25] === 1;
    } else {
      for (let q = 1; q <= 24; q++) if (B[q] > 0) sources.push(q);
    }

    let total = 0;
    for (const [d1, d2, w] of ROLLS) {
      let best = 0;
      for (const q of sources) {
        if (d1 === d2) {
          let t = q;
          const steps = (q === 25 && !combo) ? 1 : 4;
          for (let k = 0; k < steps; k++) {
            t -= d1;
            if (t < 1 || blocked[t]) break;
            if (hit[t] > best) best = hit[t];
          }
        } else {
          const t1 = q - d1;
          const t2 = q - d2;
          const ok1 = t1 >= 1 && !blocked[t1];
          const ok2 = t2 >= 1 && !blocked[t2];
          if (ok1 && hit[t1] > best) best = hit[t1];
          if (ok2 && hit[t2] > best) best = hit[t2];
          if ((ok1 || ok2) && (q !== 25 || combo)) {
            const t3 = q - d1 - d2;
            if (t3 >= 1 && !blocked[t3] && hit[t3] > best) best = hit[t3];
          }
        }
      }
      total += w * best;
    }
    return total / 36;
  }

  /** Usta/Normal için basit risk: 21 zara bakmadan açık taş başına sabit bedel. */
  function simpleBlots(A, B) {
    let anyB = B[25] > 0;
    if (!anyB) for (let r = 1; r <= 24; r++) if (B[r] > 0) { anyB = true; break; }
    if (!anyB) return 0;
    let cost = 0;
    for (let r = 1; r <= 24; r++) {
      if (A[r] === 1) {
        // rakibin önündeyse (yani rakip bu taşa ulaşabilir) bedel uzaklıkla büyür
        cost += 4 + (25 - r) * 0.35;
      }
    }
    return cost;
  }

  /** Çaylak: kaba değerlendirme — pip farkı ve açık taş sayısı. */
  function crudeEval(s, p) {
    const o = 1 - p;
    if (s.off[p] === E.CHECKERS) return 100;
    const pip = E.pipCount(s, o) - E.pipCount(s, p);
    let blots = 0;
    for (let i = 0; i < 24; i++) {
      const v = s.points[i];
      if ((p === E.WHITE && v === 1) || (p === E.BLACK && v === -1)) blots++;
    }
    return pip * 1.2 - blots * 5 + s.off[p] * 3 + s.bar[o] * 8;
  }

  function sigmoid(x) {
    return 1 / (1 + Math.exp(-x));
  }

  /** Temassız (yarış/toplama) konum: kazanma ve mars olasılığı tahmini. */
  function raceEval(A, B, offA, offB, pipA, pipB, marsW) {
    marsW = marsW || 1;
    // Sıra B'de: B'ye yaklaşık 4 pip avantaj.
    const deficit = pipA - pipB + 4;
    const avg = Math.max((pipA + pipB) / 2, 4);
    const sd = 0.6 * Math.sqrt(avg) + 0.5;
    const pWin = sigmoid(-deficit / sd);
    let v = WIN * (2 * pWin - 1);

    // Toplamada boşa giden pip: evde boşluk varken yüksek hanelerde yığılma
    let wasteA = 0;
    let wasteB = 0;
    for (let r = 1; r <= 2; r++) {
      if (A[r] > 2) wasteA += (A[r] - 2) * 0.5;
      if (B[r] > 2) wasteB += (B[r] - 2) * 0.5;
    }
    v -= wasteA - wasteB;

    // Mars: hiç taş toplamamış tarafın, rakip bitirmeden bir taş toplayabilmesi
    const cntA = 15 - offA;
    const cntB = 15 - offB;
    if (offA === 0) {
      let need = 0;
      for (let r = 7; r <= 25; r++) need += A[r] * (r - 6);
      const tA = need / 8.17 + 0.5;
      const tB = pipB / 8.17 + cntB * 0.08;
      v -= WIN * sigmoid((tA - tB + 1) / 0.6);
    }
    if (offB === 0) {
      let need = 0;
      for (let r = 7; r <= 25; r++) need += B[r] * (r - 6);
      const tB = need / 8.17 + 0.5;
      const tA = pipA / 8.17 + cntA * 0.08;
      v += WIN * marsW * sigmoid((tB - tA) / 0.6);
    }
    return v;
  }

  /**
   * Konum değerlendirmesi: p az önce oynadı, sıra rakipte.
   * Pozitif = p için iyi. Kazanılmış oyun ±100 (mars ±200).
   */
  function evaluate(s, p, W, simpleRisk) {
    W = W || NEUTRAL;
    const o = 1 - p;
    if (s.off[p] === E.CHECKERS) return s.off[o] === 0 ? 2 * WIN * Math.max(1, W.mars * 0.6) : WIN;
    if (s.off[o] === E.CHECKERS) return s.off[p] === 0 ? -2 * WIN : -WIN;

    const [A, B] = relArrays(s, p);
    let pipA = 0;
    let pipB = 0;
    let maxA = 0;
    let maxB = 0;
    for (let r = 1; r <= 25; r++) {
      if (A[r]) { pipA += A[r] * r; maxA = r; }
      if (B[r]) { pipB += B[r] * r; maxB = r; }
    }

    if (maxA + maxB <= 25) {
      return raceEval(A, B, s.off[p], s.off[o], pipA, pipB, W.mars);
    }

    let v = PIP_W * W.pip * (pipB - pipA) - 5;
    v += structure(A, B, { points: W.points, attack: W.attack, prime: W.prime, bar: W.safety, escape: W.escape, anchor: W.anchor })
      - structure(B, A, { points: 1, attack: 1, prime: 1, bar: W.hit, escape: 1, anchor: 1 });
    v -= W.risk * (simpleRisk ? simpleBlots(A, B) : blotRisk(A, B));
    // Mars odaklı: rakip hiç toplamamışken onun arkada kalan taşları ek değer.
    if (W.mars !== 1 && s.off[o] === 0) {
      let back = B[25];
      for (let r = 19; r <= 24; r++) back += B[r];
      v += (W.mars - 1) * back * 4;
    }
    // Yumuşak doygunluk: kazanılmış oyunun (±100/±200) çok üstüne çıkmaz ama
    // sıralamayı korur; büyük üstünlükte de dikkatli oynamaya devam eder.
    return CLAMP * Math.tanh(v / CLAMP);
  }

  /* ---------------- Arama ---------------- */

  function pack(turn, info) {
    return { moves: turn.moves, state: turn.state, info: info || {} };
  }

  /** Standart normal dağılımlı gürültü (Box–Muller). */
  function gauss(rand) {
    let u = 0;
    while (u === 0) u = rand();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
  }

  /** Seviyeye göre karar gürültüsü (değerlendirme birimi; 1 pip ≈ 1,6). */
  const NOISE = { caylak: 22, normal: 9, usta: 3.5 };
  if (typeof process !== 'undefined' && process.env && process.env.TAVLA_NOISE) {
    Object.assign(NOISE, JSON.parse(process.env.TAVLA_NOISE)); // yalnızca ayar denemeleri için
  }

  /** ÇAYLAK, NORMAL, USTA: tek kat, seviyeye göre değerlendirme ve gürültü. */
  function* simpleSearch(s, p, dice, level, W, rand) {
    const turns = E.getValidTurns(s, p, dice);
    if (turns.length === 0) return null;
    let best = null;
    let bestV = -Infinity;
    let n = 0;
    for (const t of turns) {
      let v;
      const sd = NOISE[level];
      v = evaluate(t.state, p, W, true) + (sd ? sd * gauss(rand) : 0);
      if (v > bestV) { bestV = v; best = t; }
      if (++n % 200 === 0) yield;
    }
    return pack(best, { level, candidates: turns.length, score: bestV });
  }

  /** DAHİ: bütün yasal turlar, 1 kat tam değerlendirme (21 zarla açık taş riski). */
  function* dahiSearch(s, p, dice, W) {
    const turns = E.getValidTurns(s, p, dice);
    if (turns.length === 0) return null;
    let best = null;
    let bestV = -Infinity;
    let n = 0;
    for (const t of turns) {
      const v = evaluate(t.state, p, W);
      if (v > bestV) { bestV = v; best = t; }
      if (++n % 200 === 0) yield;
    }
    return pack(best, { level: 'dahi', candidates: turns.length, score: bestV });
  }

  /**
   * ULTRA DAHİ: expectiminimax.
   * 2 kat: değer(aday) = Σ_zar P(zar) · ( − max_{rakip cevabı} değerlendir(rakip) )
   * 3 kat: değer(aday) = Σ_zar P(zar) · Σ_zar' P(zar') · max_{bizim devam} değerlendir(biz)
   *        (rakibin cevabı 2. kattaki en iyi cevaptır)
   * opts.deadline (ms, now() cinsinden), opts.maxCandidates, opts.deepCandidates
   */
  function* ultraSearch(s, p, dice, opts) {
    const o = 1 - p;
    const turns = E.getValidTurns(s, p, dice);
    if (turns.length === 0) return null;
    if (turns.length === 1) return pack(turns[0], { level: 'ultra', candidates: 1, depth: 0 });

    const scored = [];
    let n = 0;
    const W = opts.W || NEUTRAL;
    const styled = W !== NEUTRAL;
    for (const t of turns) {
      const s1 = evaluate(t.state, p, W);
      // Karakter düzeltmesi: derin hesap tarafsız yapılır, karakterin
      // tercihi adayın kendi konumundaki farkla eklenir.
      const bias = styled ? s1 - evaluate(t.state, p) : 0;
      scored.push({ t, s1, bias, s2: null });
      if (++n % 200 === 0) yield;
    }
    scored.sort((a, b) => b.s1 - a.s1);
    if (scored[0].t.state.off[p] === E.CHECKERS) {
      return pack(scored[0].t, { level: 'ultra', candidates: turns.length, depth: 1 });
    }

    const K = Math.min(opts.maxCandidates || 12, scored.length);
    const deadline = opts.deadline || Infinity;
    const timeUp = () => now() > deadline;
    let ops = 0;

    // ---- 2. kat: her aday için rakibin 21 zarı ve en iyi cevabı ----
    const done = [];
    outer:
    for (let ci = 0; ci < K; ci++) {
      const c = scored[ci];
      let total = 0;
      const replyStates = [];
      for (const [d1, d2, w] of ROLLS) {
        const replies = E.getValidTurns(c.t.state, o, E.expandDice(d1, d2));
        let v;
        let bestState = c.t.state; // rakip oynayamazsa konum aynı kalır
        if (replies.length > 0) {
          let bo = -Infinity;
          for (const r of replies) {
            const e = evaluate(r.state, o);
            if (e > bo) { bo = e; bestState = r.state; }
          }
          v = -bo;
          ops += replies.length;
        } else {
          v = -evaluate(c.t.state, o);
        }
        replyStates.push(bestState);
        total += w * v;
        if (ops > 150) {
          ops = 0;
          yield;
          // İlk aday her zaman tamamlanır; süre dolarsa yarım aday atılır.
          if (ci > 0 && timeUp()) break outer;
        }
      }
      c.s2 = total / 36 + c.s1 * 0.02 + c.bias * 0.5; // eşitlikte 1 kat sırası belirleyici
      c.replyStates = replyStates;
      done.push(c);
      if (ci > 0 && timeUp()) break;
    }
    done.sort((a, b) => b.s2 - a.s2);
    let best = done[0];
    let depth = 2;

    // ---- 3. kat: en iyi birkaç aday için rakibin cevabından sonra
    //      BİZİM 21 zarımız ve en iyi devamımız. Süre yetmezse 2 kat sonucu kalır.
    const M = Math.min(opts.deepCandidates == null ? 4 : opts.deepCandidates, done.length);
    if (M >= 2 && !timeUp()) {
      let complete = true;
      deep:
      for (let ci = 0; ci < M; ci++) {
        const c = done[ci];
        let total = 0;
        for (let ri = 0; ri < ROLLS.length; ri++) {
          const st = c.replyStates[ri];
          let v;
          if (E.getResult(st)) {
            v = evaluate(st, p);
          } else {
            let inner = 0;
            for (const [e1, e2, w2] of ROLLS) {
              const mine = E.getValidTurns(st, p, E.expandDice(e1, e2));
              let bm;
              if (mine.length === 0) bm = evaluate(st, p);
              else {
                bm = -Infinity;
                for (const t of mine) {
                  const e = evaluate(t.state, p);
                  if (e > bm) bm = e;
                }
                ops += mine.length;
              }
              inner += w2 * bm;
              if (ops > 150) {
                ops = 0;
                yield;
                if (timeUp()) { complete = false; break deep; }
              }
            }
            v = inner / 36;
          }
          total += ROLLS[ri][2] * v;
        }
        c.s3 = total / 36 + c.s2 * 0.02 + c.bias * 0.5; // karakter 3. katta da korunur
      }
      if (complete) {
        best = done.slice(0, M).reduce((a, b) => (b.s3 > a.s3 ? b : a));
        depth = 3;
      }
    }
    return pack(best.t, {
      level: 'ultra', candidates: turns.length, examined: done.length, depth,
      score: depth === 3 ? best.s3 : best.s2,
    });
  }

  const LEVELS = ['caylak', 'normal', 'usta', 'dahi', 'ultra'];
  const LEVEL_NAMES = { caylak: 'Çaylak', normal: 'Normal', usta: 'Usta', dahi: 'Dahi', ultra: 'Ultra Dahi' };

  function makeSearch(s, p, dice, level, opts) {
    opts = opts || {};
    const W = weightsFor(opts.style);
    const Wn = (opts.style && opts.style !== 'dengeli') ? W : NEUTRAL;
    if (level === 'ultra') {
      const limit = opts.timeLimitMs == null ? 2500 : opts.timeLimitMs;
      return ultraSearch(s, p, dice, {
        deadline: limit === Infinity ? Infinity : now() + limit,
        maxCandidates: opts.maxCandidates,
        deepCandidates: opts.deepCandidates,
        W: Wn,
      });
    }
    if (level === 'caylak' || level === 'normal' || level === 'usta') {
      return simpleSearch(s, p, dice, level, Wn, opts.rand || Math.random);
    }
    return dahiSearch(s, p, dice, Wn);
  }

  /** Senkron seçim (testler, kıyaslama). */
  function chooseTurn(s, p, dice, level, opts) {
    const gen = makeSearch(s, p, dice, level, opts);
    let r = gen.next();
    while (!r.done) r = gen.next();
    return r.value;
  }

  /**
   * Asenkron seçim: hesaplama ~12 ms'lik dilimlere bölünür, aralarda
   * tarayıcıya nefes aldırılır; böylece arayüz ve animasyonlar akar.
   * opts.signal = { cancelled: bool } ile iptal edilebilir (yeni oyun vb.).
   */
  function chooseTurnAsync(s, p, dice, level, opts) {
    opts = opts || {};
    const gen = makeSearch(s, p, dice, level, opts);
    const signal = opts.signal;
    return new Promise((resolve, reject) => {
      const step = () => {
        if (signal && signal.cancelled) { resolve(null); return; }
        const t0 = now();
        let r;
        try {
          do { r = gen.next(); } while (!r.done && now() - t0 < 12);
        } catch (err) {
          reject(err);
          return;
        }
        if (r.done) resolve(r.value);
        else setTimeout(step, 0);
      };
      setTimeout(step, 0);
    });
  }

  /**
   * AKADEMİ: bir konumdaki bütün farklı yasal turları sıralar.
   * Her aday 1 kat değerlendirilir; en iyi `top` aday ile `include`
   * (oyuncunun oynadığı konum anahtarı) 2 kat (rakibin 21 zarı ve en iyi
   * cevabı) ile yeniden puanlanır. Dönüş: [{moves, state, key, value, depth}]
   * en iyiden kötüye. value: oyuncu açısından beklenen değer.
   */
  function analyze(s, p, dice, opts) {
    opts = opts || {};
    const o = 1 - p;
    const seen = new Map();
    for (const t of E.getValidTurns(s, p, dice)) {
      const key = E.stateKey(t.state) + '|' + t.state.off.join(',');
      if (!seen.has(key)) seen.set(key, { moves: t.moves, state: t.state, key, value: evaluate(t.state, p), depth: 1 });
    }
    const list = [...seen.values()].sort((a, b) => b.value - a.value);
    const top = Math.min(opts.top == null ? 6 : opts.top, list.length);
    const deep = list.slice(0, top);
    if (opts.include && !deep.some((c) => c.key === opts.include)) {
      const c = list.find((x) => x.key === opts.include);
      if (c) deep.push(c);
    }
    for (const c of deep) {
      if (E.getResult(c.state)) { c.depth = 2; continue; }
      let total = 0;
      for (const [d1, d2, w] of ROLLS) {
        const replies = E.getValidTurns(c.state, o, E.expandDice(d1, d2));
        let bo = -Infinity;
        for (const r of replies) { const e = evaluate(r.state, o); if (e > bo) bo = e; }
        total += w * (replies.length ? -bo : -evaluate(c.state, o));
      }
      c.value = total / 36;
      c.depth = 2;
    }
    // 2 kat puanlananlar önde, kendi aralarında değere göre.
    list.sort((a, b) => (b.depth - a.depth) || (b.value - a.value));
    return list;
  }

  return {
    ROLLS, evaluate, chooseTurn, chooseTurnAsync, analyze, LEVELS, LEVEL_NAMES, STYLES, WIN,
    _internal: { relArrays, structure, blotRisk, raceEval, crudeEval, simpleBlots, weightsFor },
  };
});
