/*
 * Türk Tavlası — oyun kaydı, yeniden oynatma ve doğrulama
 * ---------------------------------------------------------------
 * Bir oyun, açılış zarları ve sırayla oynanmış elden (zar + hamleler)
 * oluşan bir kayıtla (log) tam olarak tanımlanır. Bu dosya kaydı
 * başlangıç dizilişinden itibaren kural motoruyla (TavlaEngine) yeniden
 * oynatır; her hamle o anki yasal hamleler arasında olmalı, her el
 * kurallara göre tamamlanmış olmalıdır. Ortaya çıkan konum, gönderilen
 * konumla birebir aynı değilse görüntü reddedilir.
 *
 * Kullanıldığı yerler:
 *  - Çevrim içi oyunda rakipten gelen her görüntü (oyun içi doğrulama),
 *  - isteğe bağlı bağımsız sunucu (server/server.js) aynı denetimi yapar,
 *  - kaydedilmiş oyunu sayfa yeniden açıldığında geri yükleme.
 *
 * Görüntü (snapshot) biçimi:
 *  { v:2, rid, gid, seq, phase:'opening'|'roll'|'move'|'over', turn,
 *    opening:[beyaz,siyah], log:[{p, d:[a,b], m:[[from,to,die],…]}],
 *    dice:[a,b]|null, moves:[[from,to,die],…], state:{points,bar,off} }
 *  phase 'move': sıradaki oyuncu zarı atmış, moves o elde şimdiye dek
 *  oynananlar. phase 'roll': sıradaki oyuncu henüz zar atmadı.
 *  phase 'over': oyun bitti; sonuç YALNIZCA motorun hesabıdır.
 */
(function (root, factory) {
  const api = factory(typeof module === 'object' && module.exports ? require('./engine.js') : root.TavlaEngine);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavlaSync = api;
})(typeof window !== 'undefined' ? window : globalThis, function (E) {
  'use strict';

  const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  const isDie = (v) => isInt(v, 1, 6);
  const okPos = (v) => v === E.BAR || v === E.OFF || isInt(v, 0, 23);
  const MAX_TURNS = 600;

  /** Hamle → kısa kayıt biçimi [from,to,die] */
  const packMove = (m) => [m.from, m.to, m.die];
  const packMoves = (ms) => ms.map(packMove);

  function unpackMove(a) {
    if (!Array.isArray(a) || a.length !== 3 || !okPos(a[0]) || !okPos(a[1]) || !isDie(a[2])) return null;
    return { from: a[0], to: a[1], die: a[2] };
  }

  function sameState(a, b) {
    if (!a || !b) return false;
    for (let i = 0; i < 24; i++) if (a.points[i] !== b.points[i]) return false;
    return a.bar[0] === b.bar[0] && a.bar[1] === b.bar[1] && a.off[0] === b.off[0] && a.off[1] === b.off[1];
  }

  const sameDice = (a, b) => (!a && !b) || (!!a && !!b && a[0] === b[0] && a[1] === b[1]);
  /**
   * Türk kuralı (çevrim içi): açılışı kazanan ilk elini açılış zarlarıyla oynar.
   * Bu kural yalnızca bu kimlikten (zaman damgası) sonra kurulan oyunlarda aranır;
   * daha önce başlamış oyunlar eski kuralla (ilk elde yeni zar) sürebilir.
   */
  const OPENING_RULE_GID = 1797420000000;
  function openingDiceOf(op) {
    return op[0] > op[1] ? [op[0], op[1]] : [op[1], op[0]];
  }
  /** İlk el (ya da süren ilk elin zarı) açılış zarlarıyla mı? */
  function openingFirstOk(snap) {
    if (!snap || !(snap.gid >= OPENING_RULE_GID) || !Array.isArray(snap.opening)) return true;
    const want = openingDiceOf(snap.opening);
    const same = (d) => Array.isArray(d) && ((d[0] === want[0] && d[1] === want[1]) || (d[0] === want[1] && d[1] === want[0]));
    const log = snap.log || [];
    if (log.length) return same(log[0].d);
    if (snap.phase === 'move' && snap.dice) return same(snap.dice);
    return true;
  }
  const sameMoveList = (a, b) => a.length === b.length && a.every((m, i) => m[0] === b[i][0] && m[1] === b[i][1] && m[2] === b[i][2]);
  const sameEntry = (a, b) => a.p === b.p && sameDice(a.d, b.d) && sameMoveList(a.m, b.m);

  /**
   * Hamleleri sırayla, her biri o anki yasal hamlelerden biri olacak
   * şekilde uygular. Dönüş: {ok, state, remaining, moves(tam hamle nesneleri)}
   */
  function playMoves(state, p, dice, packed) {
    let s = state;
    let rem = E.expandDice(dice[0], dice[1]);
    const moves = [];
    for (const a of packed) {
      const m = unpackMove(a);
      if (!m) return { ok: false, reason: 'hamle biçimi bozuk' };
      const legal = E.legalFirstMoves(s, p, rem).find((x) => E.sameMove(x, m));
      if (!legal) return { ok: false, reason: 'kurala aykırı hamle: ' + E.formatMove(p, m) };
      s = E.applyMove(s, p, legal);
      rem = E.removeDie(rem, legal.die);
      moves.push(legal);
    }
    return { ok: true, state: s, remaining: rem, moves };
  }

  /**
   * Görüntüyü baştan yeniden oynatır. Başarılıysa motorun hesapladığı
   * konum, sıra, kalan zarlar ve (bittiyse) sonuç döner.
   */
  /** Pes etme sonucu (kural motoruna dokunmadan): kazanan rakiptir; pes eden
   *  hiç taş toplamamışsa mars (2 puan), topladıysa 1 puan. */
  function resignResult(state, loser) {
    const mars = state.off[loser] === 0;
    return { winner: 1 - loser, mars, points: mars ? 2 : 1, resigned: loser };
  }

  function replay(snap) {
    const fail = (reason) => ({ ok: false, reason });
    if (!snap || typeof snap !== 'object') return fail('görüntü yok');
    if (!['opening', 'roll', 'move', 'over'].includes(snap.phase)) return fail('aşama bilinmiyor');
    const op = snap.opening;
    if (!Array.isArray(op) || op.length !== 2 || !op.every(isDie) || op[0] === op[1]) return fail('açılış zarı geçersiz');
    const log = Array.isArray(snap.log) ? snap.log : null;
    if (!log || log.length > MAX_TURNS) return fail('kayıt geçersiz');
    let s = E.createInitialState();
    let turn = op[0] > op[1] ? E.WHITE : E.BLACK;
    const starter = turn;
    let result = null;
    const turns = [];
    for (let k = 0; k < log.length; k++) {
      const e = log[k];
      if (result) return fail('oyun bittikten sonra hamle');
      if (!e || e.p !== turn) return fail('sıra karışık (' + k + '. el)');
      if (!Array.isArray(e.d) || e.d.length !== 2 || !e.d.every(isDie)) return fail('zar geçersiz (' + k + '. el)');
      if (!Array.isArray(e.m) || e.m.length > 4) return fail('hamle listesi geçersiz');
      const r = playMoves(s, turn, e.d, e.m);
      if (!r.ok) return fail(r.reason + ' (' + (k + 1) + '. el)');
      // El tamamlanmış olmalı: kurala göre oynanabilecek zar kalmamalı.
      if (!E.getResult(r.state) && E.legalFirstMoves(r.state, turn, r.remaining).length) {
        return fail('el yarım bırakılmış (' + (k + 1) + '. el)');
      }
      turns.push({ p: turn, dice: e.d.slice(), moves: r.moves, before: s });
      s = r.state;
      result = E.getResult(s);
      if (!result) turn = 1 - turn;
    }

    const out = { ok: true, state: s, turn, starter, result: null, dice: null, remaining: [], moves: [], turnStart: s, turns };
    if (result) {
      if (snap.phase !== 'over') return fail('oyun bitmiş ama aşama "' + snap.phase + '"');
      out.result = result;
      out.turn = result.winner;
    } else if (snap.phase === 'over') {
      // Bitmemiş oyun yalnızca pes edilerek "bitti" olabilir; süren el geçersiz sayılır.
      if (snap.resign !== 0 && snap.resign !== 1) return fail('oyun bitmedi');
      if (snap.dice || (snap.moves && snap.moves.length)) return fail('pes edilen elde hamle olamaz');
      out.result = resignResult(s, snap.resign);
      out.turn = out.result.winner;
    } else if (snap.resign != null) {
      return fail('pes etme yalnızca oyun sonunda');
    } else if (snap.phase === 'opening') {
      if (log.length) return fail('açılıştan sonra hamle var');
      if (snap.dice || (snap.moves && snap.moves.length)) return fail('açılışta zar/hamle olamaz');
    } else if (snap.phase === 'roll') {
      if (snap.dice || (snap.moves && snap.moves.length)) return fail('zar atılmadan hamle olamaz');
    } else {
      // phase 'move'
      const d = snap.dice;
      if (!Array.isArray(d) || d.length !== 2 || !d.every(isDie)) return fail('zar geçersiz');
      const mv = Array.isArray(snap.moves) ? snap.moves : [];
      if (mv.length > 4) return fail('hamle listesi geçersiz');
      const r = playMoves(s, turn, d, mv);
      if (!r.ok) return fail(r.reason);
      out.state = r.state;
      out.dice = d.slice();
      out.remaining = r.remaining;
      out.moves = r.moves;
      if (E.getResult(r.state)) {
        // Son taş çıkarıldı ama görüntü henüz "over" değil: sonuç yine motordan.
        out.result = E.getResult(r.state);
      }
    }
    if (result && snap.resign != null) return fail('biten oyunda pes edilemez');
    if (snap.turn !== out.turn && !out.result) return fail('sıra bilgisi tutmuyor');
    if (snap.state && !sameState(snap.state, out.state)) return fail('konum kayıtla uyuşmuyor');
    return out;
  }

  /**
   * Rakipten gelen görüntü, daha önce kabul edilmiş görüntünün devamı mı?
   * - Geçmiş (açılış ve bitmiş eller) değiştirilemez.
   * - Görülmüş bir elin zarı sonradan değiştirilemez (zarı yeniden atma yok).
   * - Rakip yalnızca kendi elini oynayabilir; bizim elimizi oynayamaz.
   * prev: önceki kabul edilmiş görüntü (aynı oyun) ya da null.
   * opponent: rakibin rengi.
   */
  function continues(prev, snap, opponent) {
    const fail = (reason) => ({ ok: false, reason });
    if (!openingFirstOk(snap)) return fail('ilk el açılış zarıyla oynanmamış');
    if (prev) {
      // Biten oyun aynı kimlikle sürdürülemez (sonuç ikinci kez sayılmasın).
      if (prev.phase === 'over' && snap.gid === prev.gid) return fail('oyun zaten bitti');
      if (!sameDice(prev.opening, snap.opening)) return fail('açılış değiştirilmiş');
      if (snap.resign != null && snap.resign !== opponent) return fail('rakip bizim adımıza pes etmiş');
      const resigning = snap.resign === opponent && snap.phase === 'over';
      const a = prev.log || [];
      const b = snap.log || [];
      if (b.length < a.length) return fail('kayıt geri alınmış');
      for (let k = 0; k < a.length; k++) if (!sameEntry(a[k], b[k])) return fail('geçmiş el değiştirilmiş');
      if (prev.phase === 'move' && prev.dice) {
        // O elin zarı artık sabittir.
        const d = b.length === a.length ? snap.dice : b[a.length].d;
        if (b.length === a.length && snap.phase !== 'move' && !resigning) return fail('el yarıda kalmış');
        if (!(resigning && b.length === a.length) && !sameDice(d, prev.dice)) return fail('zar değiştirilmiş');
      }
      // Yeni eklenen eller ve süren el rakibe ait olmalı.
      for (let k = a.length; k < b.length; k++) if (b[k].p !== opponent) return fail('rakip bizim elimizi oynamış');
      // Bizim elimizdeyken (zarı biz atacakken ya da oynarken) rakip zar atamaz.
      if (snap.phase === 'move' && snap.turn !== opponent) return fail('sıra rakipte değil');
      if (prev.phase === 'move' && prev.turn !== opponent && b.length === a.length && !resigning) return fail('bizim elimiz değiştirilmiş');
    } else {
      if (snap.resign != null && snap.resign !== opponent) return fail('rakip bizim adımıza pes etmiş');
      if ((snap.log || []).some((e) => e.p !== opponent) && (snap.log || []).length) {
        // Hiç görmediğimiz bir oyunda bizim adımıza oynanmış el olamaz.
        return fail('rakip bizim elimizi oynamış');
      }
      if (snap.phase === 'move' && snap.turn !== opponent) return fail('sıra rakipte değil');
    }
    return { ok: true };
  }

  /** Kayıttan okunabilir hamle geçmişi satırları (en yeni en üstte değil, sırayla). */
  function describe(rep, names) {
    const lines = [];
    for (const t of rep.turns) {
      const head = names[t.p] + ' ' + t.dice[0] + '-' + t.dice[1] + ': ';
      lines.push({ p: t.p, text: head + (t.moves.length ? E.formatMoves(t.p, t.moves) : 'oynanacak hamle yok') });
    }
    return lines;
  }

  return { OPENING_RULE_GID, openingFirstOk, openingDiceOf, replay, resignResult, continues, playMoves, packMove, packMoves, unpackMove, sameState, sameDice, sameEntry, describe };
});
