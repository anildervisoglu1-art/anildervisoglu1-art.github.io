/*
 * Türk Tavlası — tahta görünümü
 * ---------------------------------------------------------------
 * Yalnızca çizim, animasyon, boyutlandırma ve dokunma/sürükleme girdisi.
 * Kural bilgisi içermez: hangi taşın oynanabileceğini ve nereye
 * gidebileceğini oyun yöneticisi (game.js) motordan alıp bildirir.
 *
 * Tahta, seçilen modelin gerçek görselidir (img/board-*.webp); taşlar da
 * aynı görselden kesilmiş gerçek taşlardır. Hane, bar ve toplama bölmesi
 * konumları js/boards.js içindeki görsel piksellerinden hesaplanır ve
 * tek bir ölçek değişkeniyle (--k) ekrana uyarlanır.
 *
 * Anahtarlar: hane indeksleri '0'..'23', sıradaki oyuncunun barı 'bar',
 * toplama bölmesi 'off'. Tahta her zaman yatay durur (döndürülmez).
 */
(function (root) {
  'use strict';

  const E = root.TavlaEngine;
  const WHITE = E.WHITE;
  const BLACK = E.BLACK;

  const PIP_LAYOUT = {
    1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8],
  };
  // Zarların geleneksel Türkçe adları (büyük zar önce)
  const NUM = ['', 'yek', 'dü', 'se', 'cihar', 'penç', 'şeş'];
  const DOUBLE_NAMES = ['', 'Hepyek', 'Dubara', 'Düse', 'Dörtcihar', 'Dübeş', 'Düşeş'];
  function diceName(a, b) {
    if (a === b) return DOUBLE_NAMES[a];
    const hi = Math.max(a, b);
    const lo = Math.min(a, b);
    if (hi === 6 && lo === 5) return 'Şeşbeş';
    const w = NUM[hi] + ' ' + NUM[lo];
    return w.charAt(0).toLocaleUpperCase('tr') + w.slice(1);
  }
  const TRI_H = 0.425; // üçgen yüksekliği / keçe yüksekliği (tools/build_boards.py ile aynı)

  function div(cls, attrs) {
    const d = document.createElement('div');
    if (cls) d.className = cls;
    if (attrs) for (const k of Object.keys(attrs)) d.setAttribute(k, attrs[k]);
    return d;
  }
  const px = (v) => 'calc(var(--k) * ' + (+v).toFixed(2) + 'px)';
  // Dikey ölçü: dik telefonda keçe alanı dikeyde uzatılır (--ky, --ty);
  // diğer ekranlarda --ky = --k, --ty = 0.
  const pxy = (v) => 'calc(var(--ky, var(--k)) * ' + (+v).toFixed(2) + 'px)';
  function place(el, x, y, w, h) {
    el.style.left = px(x);
    el.style.top = 'calc(var(--ty, 0px) + var(--ky, var(--k)) * ' + (+y).toFixed(2) + 'px)';
    if (w != null) el.style.width = px(w);
    if (h != null) el.style.height = pxy(h);
  }
  const feltHOf = (geo) => geo.halves[0].y1 - geo.halves[0].y0;
  /** Ucu hafifçe yuvarlatılmış üçgen (ince üçgenlerin göz titretmesini kırar). */
  function triSvg(color, top) {
    const d = top ? 'M0 0H100L54 96Q50 100 46 96Z' : 'M0 100H100L54 4Q50 0 46 4Z';
    const svg = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100' preserveAspectRatio='none'>" +
      "<path d='" + d + "' fill='" + color + "'/></svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  const colorOf = (p) => (p === WHITE ? 'white' : 'black');
  /** Zar canlandırmasının hız eğrisi (cubic-bezier) ve ilerlemenin zamana çevrilmesi. */
  const DICE_EASE = [0.2, 0.6, 0.35, 1];
  function easeTime(e, progress) {
    // y(s) = progress olan s'yi bul; x(s) zaman oranıdır
    const bz = (a, b, s) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
    let lo = 0, hi = 1;
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (bz(e[1], e[3], m) < progress) lo = m; else hi = m; }
    return bz(e[0], e[2], (lo + hi) / 2);
  }
  const reduceMotion = () => root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class BoardView {
    constructor(wrap, el, handlers) {
      this.wrap = wrap;
      this.el = el;
      this.h = handlers;
      this.vm = { player: WHITE, sources: new Set(), selected: null, dests: new Map(), recent: new Set() };
      this.drag = null;
      this.geo = null;
      this.k = 1;
      this.inFlight = new Set();
      this.diceAnims = null;
      this.state = null;
      this.arrowSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      this.arrowSvg.setAttribute('class', 'move-arrows');
      this.arrowSvg.setAttribute('aria-hidden', 'true');
      this.wrap.appendChild(this.arrowSvg);
      this.flyLayer = div('fly-layer');
      document.body.appendChild(this.flyLayer);
      this.bindInput();
      const relayout = () => this.layout();
      root.addEventListener('resize', relayout);
      root.addEventListener('orientationchange', () => { this.cancelAnimations(); setTimeout(relayout, 150); });
      // Uygulama arka plana geçince ya da pencere odağı kaybolunca yarım kalan
      // sürükleme ve uçuşlar bitirilir: görünmez / hayalet taş kalmaz.
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.cancelAnimations(); });
      root.addEventListener('blur', () => this.cancelDrag());
      root.addEventListener('pagehide', () => this.cancelAnimations());
      if (root.ResizeObserver) {
        this.ro = new ResizeObserver(relayout);
        this.ro.observe(this.wrap.parentElement);
      }
    }

    /* ---------------- Model (görsel ve geometri) ---------------- */

    setGeometry(geo) {
      this.geo = geo;
      const el = this.el;
      this.preload(geo);
      el.innerHTML = '';
      el.style.backgroundImage = 'url("' + geo.board + '")';
      this.bands = [div('bg-band'), div('bg-band'), div('bg-band')];
      for (const b of this.bands) el.appendChild(b);
      // Mutlak adres: değişken css/style.css içinde kullanıldığı için göreli
      // yol stil dosyasının klasörüne göre çözülürdü.
      const abs = (u) => 'url("' + new URL(u, document.baseURI).href + '")';
      el.style.setProperty('--checker-white', abs(geo.white));
      el.style.setProperty('--checker-black', abs(geo.black));
      // Toplama bölmesindeki yatık taş renkleri modele göre
      const slab = geo.slab || { white: ['#fffaf0', '#e2d6bf'], black: ['#4a4a4a', '#141414'] };
      el.style.setProperty('--slab-w1', slab.white[0]);
      el.style.setProperty('--slab-w2', slab.white[1]);
      el.style.setProperty('--slab-b1', slab.black[0]);
      el.style.setProperty('--slab-b2', slab.black[1]);
      el.style.setProperty('--tri', pxy(feltHOf(geo) * TRI_H));
      this.pointEls = new Array(24);
      this.stackEls = new Array(24);

      const d = geo.checker;
      const H = geo.halves;
      const feltH = H[0].y1 - H[0].y0;
      const triH = feltH * TRI_H;
      const halfCol = feltH / 2;
      // Sol yarım: üst 12..17, alt 11..6 ; sağ yarım: üst 18..23, alt 5..0
      const layoutIdx = [
        { half: 0, top: [12, 13, 14, 15, 16, 17], bottom: [11, 10, 9, 8, 7, 6] },
        { half: 1, top: [18, 19, 20, 21, 22, 23], bottom: [5, 4, 3, 2, 1, 0] },
      ];
      for (const L of layoutIdx) {
        const h = H[L.half];
        for (const row of ['top', 'bottom']) {
          L[row].forEach((i, k) => {
            const x = h.x0 + h.margin + h.colw * k;
            const y = row === 'top' ? h.y0 : h.y1 - halfCol;
            const p = div('point ' + row, { 'data-key': String(i), 'aria-label': (i + 1) + '. hane' });
            place(p, x, y, h.colw, halfCol);
            // Dik ekranda üçgen kodla çizilir (keçe görselinde üçgen yok)
            const tri = div('tri-draw');
            if (geo.tri && geo.tri[i]) tri.style.backgroundImage = triSvg(geo.tri[i], row === 'top');
            p.appendChild(tri);
            const hl = div('tri-hl');
            p.appendChild(hl);
            const st = div('stack');
            p.appendChild(st);
            const ring = div('dest-ring');
            p.appendChild(ring);
            el.appendChild(p);
            this.pointEls[i] = p;
            this.stackEls[i] = st;
          });
        }
      }

      // Bar: menteşe sütunu. Siyahın kırık taşları üst, beyazınki alt yarıda.
      const midY = (H[0].y0 + H[0].y1) / 2;
      const barW = d + 8;
      this.barBlack = div('bar-slot bar-black', { 'data-key': 'bar', 'aria-label': 'Siyahın barı' });
      this.barWhite = div('bar-slot bar-white', { 'data-key': 'bar', 'aria-label': 'Beyazın barı' });
      place(this.barBlack, geo.barX - barW / 2, H[0].y0 + 20, barW, midY - 12 - (H[0].y0 + 20));
      place(this.barWhite, geo.barX - barW / 2, midY + 12, barW, H[0].y1 - 20 - (midY + 12));
      el.appendChild(this.barBlack);
      el.appendChild(this.barWhite);

      // Toplama bölmeleri
      const o = geo.off;
      this.offBlack = div('off-slot off-black', { 'data-key': 'off', 'aria-label': 'Siyahın topladığı taşlar' });
      this.offWhite = div('off-slot off-white', { 'data-key': 'off', 'aria-label': 'Beyazın topladığı taşlar' });
      place(this.offBlack, o.black[0], o.black[1], o.black[2] - o.black[0], o.black[3] - o.black[1]);
      place(this.offWhite, o.white[0], o.white[1], o.white[2] - o.white[0], o.white[3] - o.white[1]);
      el.appendChild(this.offBlack);
      el.appendChild(this.offWhite);
      this.offSlabH = Math.min(o.white[3] - o.white[1], o.black[3] - o.black[1]) / 15.6;

      // Zarlar: yeri layout() belirler (sağ yarımın ortası ya da alttaki şerit)
      if (this.diceEl && this.diceEl.parentElement) this.diceEl.remove();
      if (this.diceElL && this.diceElL.parentElement) this.diceElL.remove();
      this.diceEl = div('dice');
      el.appendChild(this.diceEl);
      // Açılış atışında karşı tarafın zarı sol yarıma düşer
      this.diceElL = div('dice dice-left');
      el.appendChild(this.diceElL);
      this.nameEl = div('dice-name', { 'aria-hidden': 'true' });
      el.appendChild(this.nameEl);

      this.layout();
      if (this.state) this.render(this.state);
    }

    /**
     * Modelin resimlerini hemen indir ve çöz. Tahta başlangıç ekranında gizli
     * olduğu için tarayıcı arka plan resmini ancak oyun açılınca indiriyordu;
     * tahta bir an resimsiz (yalnızca taş ve üçgen) görünüyordu. Resimler
     * hazır olana kadar tahta görünmez (en çok 4 sn).
     */
    preload(geo) {
      const gen = (this.geoGen = (this.geoGen || 0) + 1);
      const mq = (q) => !!(root.matchMedia && root.matchMedia(q).matches);
      const wantFelt = geo.felt && (mq('(orientation: portrait) and (max-width: 760px)') || /felt-(gece|zumrut)\./.test(geo.felt));
      const srcs = [geo.board, wantFelt ? geo.felt : null, geo.white, geo.black].filter(Boolean);
      this.wrap.classList.add('img-wait');
      const done = () => { if (gen === this.geoGen) this.wrap.classList.remove('img-wait'); };
      this.preloaded = srcs.map((u) => { const im = new Image(); im.decoding = 'async'; im.fetchPriority = 'high'; im.src = u; return im; });
      Promise.all(this.preloaded.map((im) => (im.decode ? im.decode() : new Promise((r) => { im.onload = im.onerror = r; })).catch(() => {})))
        .then(done);
      setTimeout(done, 4000);
    }

    /** Tahtayı siyah oyuncunun bakışına çevir (true) ya da normale döndür. */
    setFlip(on) {
      this.flipped = !!on;
      this.layout();
    }

    /**
     * Ekrana göre ölçek. Tahta her zaman görseldeki gibi yatay durur.
     * Yan çevrilmiş telefonda (alçak yatay ekran) düğmeler tahtanın sağına
     * geçer ve tahta ekran yüksekliğini doldurur.
     */
    layout() {
      const geo = this.geo;
      if (!geo) return;
      const vh = root.innerHeight;
      const col = this.wrap.parentElement;
      const cs = getComputedStyle(col);
      let W = col.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      if (W <= 0) return; // ekran gizli; gösterilince yeniden hesaplanır
      const bar = document.querySelector('.topbar');
      const top = (bar ? bar.getBoundingClientRect().height : 0) + parseFloat(cs.paddingTop);
      const mq = (q) => !!(root.matchMedia && root.matchMedia(q).matches);
      const side = mq('(orientation: landscape) and (max-height: 560px)');
      // Telefon dik: tahta yine yatay (sağdan sola) oynanır ama ekranı doldurur:
      // genişlik ekranın %96'sı, yükseklik iki çubuk arasındaki alanın %92'si.
      // Çerçevenin üst/alt şeridi ölçeklenmez; yalnızca keçe alanı dikeyde uzar,
      // taşlar yine tam yuvarlak çizilir. Toplama bölmesi yalnızca toplama
      // aşamasında sağda ince bir sütun olarak açılır.
      const portrait = !side && mq('(orientation: portrait) and (max-width: 760px)');
      this.compact = portrait;
      let H;
      if (side) {
        const ab = col.querySelector('.actionbar');
        W -= (ab ? ab.getBoundingClientRect().width : 150) + parseFloat(cs.columnGap || cs.gap || 8);
        H = vh - top - parseFloat(cs.paddingBottom);
      } else {
        const ab = col.querySelector('.actionbar');
        const abH = ab && ab.offsetParent ? ab.getBoundingClientRect().height : 48;
        H = vh - top - abH - parseFloat(cs.rowGap || cs.gap || 12) - parseFloat(cs.paddingBottom) - 2;
      }
      // Dik ekran: kasalar ayara göre ya baştan görünür ya da toplama aşamasında açılır
      const crop = portrait ? this.cropBox(this.traysAlways !== false || !!this.traysNeeded) : null;
      const cx0 = crop ? crop[0] : 0;
      const cw = crop ? crop[1] - crop[0] : geo.w;
      let k;
      let ky;
      let ty = 0;
      let bh;
      const Y0 = Math.min(...geo.halves.map((h) => h.y0));
      const Y1 = Math.max(...geo.halves.map((h) => h.y1));
      if (portrait) {
        k = Math.min(W, root.innerWidth * 0.96) / cw;
        const target = Math.max(150, H * 0.84); // iki çubuk arası alanın ~%84'ü: üstte/altta nefes payı
        const frame = (Y0 + geo.h - Y1) * k;
        const sy = Math.max(1, Math.min(3, (target - frame) / ((Y1 - Y0) * k)));
        ky = k * sy;
        ty = Y0 * k - Y0 * ky;
        bh = frame + (Y1 - Y0) * ky;
      } else {
        k = Math.min(W / geo.w, Math.max(H, 150) / geo.h);
        ky = k;
        bh = geo.h * k;
      }
      this.k = k;
      this.ky = ky;
      this.stretch = portrait && ky > k * 1.02;
      this.halfS = ((geo.halves[0].y1 - geo.halves[0].y0) / 2) * ky;
      // Taş: hane genişliğine göre en büyük tam daire; dikeyde 5 taş yarım haneye sığmalı.
      const colw = Math.min(...geo.halves.map((h) => h.colw));
      this.dk = portrait ? Math.min(colw * 0.86 * k, this.halfS * 0.95 / 5) : geo.checker * k;
      const bw = geo.w * k;
      for (const t of [this.el, this.wrap]) {
        t.style.setProperty('--k', String(k));
        t.style.setProperty('--ky', String(ky));
        t.style.setProperty('--ty', ty + 'px');
        t.style.setProperty('--d', this.dk + 'px');
      }
      this.wrap.style.width = cw * k + 'px';
      this.wrap.style.height = bh + 'px';
      this.wrap.classList.toggle('cropped', !!crop);
      this.wrap.style.setProperty('--bh', bh + 'px');
      this.el.style.width = bw + 'px';
      this.el.style.height = bh + 'px';
      this.el.style.left = -cx0 * k + 'px';
      this.el.style.clipPath = crop
        ? `inset(0 ${(geo.w - crop[1]) * k}px 0 ${cx0 * k}px round ${Math.max(6, 18 * k)}px)` : '';
      // Arka plan: dik ekranda üç şerit (üst çerçeve, uzatılmış keçe, alt çerçeve)
      this.el.classList.toggle('banded', portrait);
      // Üçgensiz keçe görseli varsa üçgenler kodla çizilir; yüksekliği yarım
      // keçenin %36'sı (uzatılmış tahtada jilet gibi incelmesin).
      // Üçgen/keçe ayrımı zayıf modellerde (gece, zümrüt) yatay ekranda da
      // üçgenler daha belirgin renkle kodla çizilir.
      const lowContrast = /felt-(gece|zumrut)\./.test(geo.felt || '');
      const drawn = (portrait || lowContrast) && !!(geo.felt && geo.tri);
      this.el.classList.toggle('drawn', drawn);
      this.el.style.backgroundImage = 'url("' + (drawn && !portrait ? geo.felt : geo.board) + '")';
      this.el.style.setProperty('--tri', drawn && portrait ? this.halfS * 0.36 + 'px' : pxy(feltHOf(geo) * TRI_H));
      if (this.bands) {
        const img = 'url("' + (drawn ? geo.felt : geo.board) + '")';
        const [bt, bm, bb] = this.bands;
        for (const b of this.bands) { b.style.backgroundImage = portrait ? img : ''; b.style.width = bw + 'px'; }
        bt.style.top = '0px'; bt.style.height = Y0 * k + 'px';
        bt.style.backgroundSize = bw + 'px ' + geo.h * k + 'px';
        bt.style.backgroundPosition = '0 0';
        bm.style.top = Y0 * k + 'px'; bm.style.height = (Y1 - Y0) * ky + 'px';
        bm.style.backgroundSize = bw + 'px ' + geo.h * ky + 'px';
        bm.style.backgroundPosition = '0 ' + (-Y0 * ky) + 'px';
        // Keskin dik görünüm: keçe/ahşap uzatılmaz, ekran pikselinde aynalanarak doldurulur
        if (portrait && ky > k * 1.05) this.paintBand(bm, drawn ? geo.felt : geo.board, geo, k, ky, Y0, Y1, bw);
        else this.clearBand(bm);
        bb.style.top = Y0 * k + (Y1 - Y0) * ky + 'px'; bb.style.height = (geo.h - Y1) * k + 'px';
        bb.style.backgroundSize = bw + 'px ' + geo.h * k + 'px';
        bb.style.backgroundPosition = '0 ' + (-Y1 * k) + 'px';
      }
      // Zarlar: sağ yarımın ortasındaki koridorda (üst ve alt hanelerin uçları arası)
      if (this.diceEl) {
        const d = geo.checker;
        const R = geo.halves[1];
        const midY = (geo.halves[0].y0 + geo.halves[0].y1) / 2;
        place(this.diceEl, R.x0, midY - (this.dk * 0.55) / ky, R.x1 - R.x0, (this.dk * 1.1) / ky);
        // Zarın adı: sol yarımın ortasındaki boş koridorda
        const Lh = geo.halves[0];
        if (this.nameEl) place(this.nameEl, Lh.x0, midY - (this.dk * 0.55) / ky, Lh.x1 - Lh.x0, (this.dk * 1.1) / ky);
        if (this.diceElL) {
          place(this.diceElL, Lh.x0, midY - (this.dk * 0.55) / ky, Lh.x1 - Lh.x0, (this.dk * 1.1) / ky);
          this.diceElL.classList.toggle('dice-soft', portrait);
        }
        this.diceEl.classList.toggle('dice-soft', portrait);
      }
      // Siyahla oynayan çevrim içi oyuncu için tahta dikey aynalanır:
      // kendi evi (19–24) beyazınki gibi sağ altta görünür.
      this.el.classList.toggle('flip', !!this.flipped);
      this.el.style.transform = this.flipped ? `translateY(${bh}px) scaleY(-1)` : '';
      if (!this.wrap.classList.contains('tray-anim')) this.drawArrows();
    }

    clearBand(bm) {
      const cv = bm.querySelector('canvas');
      if (cv) cv.remove();
    }

    /** Keçe yarımlarında (ahşap hariç) yatay çizgisi en az olan şerit [S0,S1], görsel biriminde. */
    quietStrip(im, geo, Y0, Y1) {
      this.strips = this.strips || {};
      if (this.strips[im.src]) return this.strips[im.src];
      const F = Y1 - Y0;
      const h = Math.max(8, Math.round(F * 0.2));
      let best = [Math.round((Y0 + Y1 - h) / 2), Math.round((Y0 + Y1 + h) / 2)];
      try {
        const sx = im.naturalWidth / geo.w;
        const sy = im.naturalHeight / geo.h;
        const cols = [];
        const c = document.createElement('canvas');
        const cw = 240;
        c.width = cw; c.height = Math.round(F * sy);
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, Y0 * sy, im.naturalWidth, F * sy, 0, 0, cw, c.height);
        for (const hv of geo.halves) for (let q = Math.ceil((hv.x0 / geo.w) * cw) + 1; q < Math.floor((hv.x1 / geo.w) * cw) - 1; q++) cols.push(q);
        const d = x.getImageData(0, 0, cw, c.height).data;
        const rows = c.height;
        const L = (r, q) => { const i = (r * cw + q) * 4; return d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; };
        const e = new Float32Array(rows);
        for (let r = 1; r < rows; r++) { let t = 0; for (const q of cols) t += Math.abs(L(r, q) - L(r - 1, q)); e[r] = t; }
        const hh = Math.round(h * sy);
        let bestE = Infinity;
        for (let a = Math.round(rows * 0.2); a + hh < rows * 0.8; a++) {
          let t = 0;
          for (let r = a - 2; r <= a + hh + 2; r++) t += e[r] || 0;
          if (t < bestE) { bestE = t; best = [Y0 + a / sy, Y0 + (a + hh) / sy]; }
        }
      } catch (err) { /* okunamadıysa ortadaki şerit */ }
      this.strips[im.src] = best;
      return best;
    }

    /**
     * Dik ekranda keçe bandını tuvale çizer. Ahşap kısımlar (kasalar, orta bar) eskisi
     * gibi dikeyde uzatılır; düz keçe ise uzatılmaz: üst ve alt kısmı gerçek ölçekte,
     * aradaki boşluk sakin bir şeridin aynalanmış tekrarlarıyla dolar (ek yeri görünmez).
     */
    paintBand(bm, src, geo, k, ky, Y0, Y1, bw) {
      const want = new URL(src, document.baseURI).href;
      let im = (this.preloaded || []).find((x) => x.src === want);
      if (!im) { im = new Image(); im.src = want; (this.preloaded = this.preloaded || []).push(im); }
      if (!im.complete || !im.naturalWidth) {
        im.decode().then(() => this.layout()).catch(() => {});
        return;
      }
      const dpr = Math.min(root.devicePixelRatio || 1, 3);
      const CW = Math.round(bw * dpr);
      const CH = Math.round((Y1 - Y0) * ky * dpr);
      let cv = bm.querySelector('canvas');
      if (!cv) {
        cv = document.createElement('canvas');
        cv.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;display:block';
        bm.appendChild(cv);
      }
      if (cv.width !== CW) cv.width = CW;
      if (cv.height !== CH) cv.height = CH;
      const x = cv.getContext('2d');
      x.imageSmoothingQuality = 'high';
      const sx = im.naturalWidth / geo.w;
      const sy = im.naturalHeight / geo.h;
      const s = k * dpr;
      x.clearRect(0, 0, CW, CH);
      x.drawImage(im, 0, Y0 * sy, im.naturalWidth, (Y1 - Y0) * sy, 0, 0, CW, CH); // ahşap: eskisi gibi
      const [S0, S1] = this.quietStrip(im, geo, Y0, Y1);
      const topH = Math.round((S0 - Y0) * s);
      const botH = Math.round((Y1 - S1) * s);
      const fill = CH - topH - botH;
      if (fill <= 0) return;
      let n = Math.max(1, Math.round(fill / ((S1 - S0) * s)));
      if (n % 2 === 0) n += 1;
      for (const hv of geo.halves) {
        const X0 = hv.x0 + 1;
        const Wd = hv.x1 - hv.x0 - 2;
        const dx = Math.round(X0 * s);
        const dw = Math.round((X0 + Wd) * s) - dx;
        const part = (y, hgt, dy, dh, flip) => {
          if (!flip) { x.drawImage(im, X0 * sx, y * sy, Wd * sx, hgt * sy, dx, dy, dw, dh); return; }
          x.save(); x.translate(0, dy + dh); x.scale(1, -1);
          x.drawImage(im, X0 * sx, y * sy, Wd * sx, hgt * sy, dx, 0, dw, dh);
          x.restore();
        };
        part(Y0, S0 - Y0, 0, topH, false);
        part(S1, Y1 - S1, CH - botH, botH, false);
        for (let i = 0; i < n; i++) {
          const y0 = topH + Math.round((fill * i) / n);
          const y1 = topH + Math.round((fill * (i + 1)) / n);
          part(S0, S1 - S0, y0, y1 - y0, i % 2 === 1);
        }
      }
    }

    /** Oyun alanı (iki yarım + orta bar) ve ince bir çerçeve payı, görsel biriminde. */
    cropBox(withTrays) {
      const g = this.geo;
      const x0 = Math.min(...g.halves.map((h) => h.x0));
      let x1 = Math.max(...g.halves.map((h) => h.x1));
      // Bölmeler isteniyorsa tahta kırpılmaz: soldaki ve sağdaki kasalar tam görünür
      if (withTrays) return [0, g.w];
      return [Math.max(0, x0 - 14), Math.min(g.w, x1 + 14)];
    }

    /** Toplama bölmeleri gerekli mi: biri taş topladıysa ya da toplamaya geçebiliyorsa. */
    needTrays(s) {
      if (s.off[0] + s.off[1] > 0) return true;
      const whiteHome = s.bar[0] === 0 && s.points.every((v, i) => i < 6 || v <= 0);
      const blackHome = s.bar[1] === 0 && s.points.every((v, i) => i >= 18 || v >= 0);
      return whiteHome || blackHome;
    }

    /* ---------------- Çizim ---------------- */

    fillStack(stackEl, n, player, room) {
      stackEl.textContent = '';
      if (n <= 0) return;
      // Ekran pikseliyle: taş her zaman tam yuvarlak (dk × dk).
      const d = this.dk;
      let roomS = room * this.ky;
      if (this.stretch) roomS = Math.min(roomS, this.halfS - d * 0.8); // ortadaki zar koridoru boş kalır
      let step = n <= 5 ? d : Math.min(d, (roomS - d) / (n - 1));
      // Uzatılmış tahtada yer varsa taşlar arasında küçük bir boşluk
      if (this.stretch && n > 1 && n <= 5 && (n - 1) * d * 1.08 + d <= roomS) step = d * 1.08;
      stackEl.style.setProperty('--ovl', (step - d).toFixed(2) + 'px');
      for (let j = 0; j < n; j++) {
        const c = div('checker ' + colorOf(player));
        if (j === n - 1 && n > 5) c.setAttribute('data-n', String(n));
        stackEl.appendChild(c);
      }
    }

    fillTray(slot, n, player) {
      slot.textContent = '';
      for (let j = 0; j < n; j++) {
        const s = div('slab ' + colorOf(player));
        s.style.height = pxy(this.offSlabH - 2);
        slot.appendChild(s);
      }
    }

    barSlot(p) { return p === WHITE ? this.barWhite : this.barBlack; }
    offSlot(p) { return p === WHITE ? this.offWhite : this.offBlack; }

    render(state, vm) {
      if (vm) this.vm = vm;
      this.state = state;
      if (!this.geo) return;
      const trays = this.needTrays(state);
      if (trays !== this.traysNeeded) {
        this.traysNeeded = trays;
        if (this.compact && this.traysAlways === false) {
          // Toplama sütunu açılırken tahta yumuşakça küçülür (ani zıplama yok)
          if (this.state && !reduceMotion()) {
            this.wrap.classList.add('tray-anim');
            clearTimeout(this.trayT);
            this.trayT = setTimeout(() => { this.wrap.classList.remove('tray-anim'); this.drawArrows(); }, 520);
          }
          this.layout();
        }
      }
      const v = this.vm;
      const geo = this.geo;
      const stackRoom = geo.stack;
      for (let i = 0; i < 24; i++) {
        const val = state.points[i];
        this.fillStack(this.stackEls[i], Math.abs(val), val > 0 ? WHITE : BLACK, stackRoom);
        const key = String(i);
        const p = this.pointEls[i];
        p.classList.toggle('movable', v.sources.has(key));
        p.classList.toggle('selected', v.selected === key);
        p.classList.toggle('dest', v.dests.has(key));
        p.classList.toggle('recent', v.recent.has(key));
      }
      const barRoom = (geo.halves[0].y1 - geo.halves[0].y0) / 2 - 32;
      this.fillStack(this.barWhite, state.bar[WHITE], WHITE, barRoom);
      this.fillStack(this.barBlack, state.bar[BLACK], BLACK, barRoom);
      for (const p of [WHITE, BLACK]) {
        const mine = p === v.player;
        this.barSlot(p).classList.toggle('movable', mine && v.sources.has('bar'));
        this.barSlot(p).classList.toggle('selected', mine && v.selected === 'bar');
        this.offSlot(p).classList.toggle('dest', mine && v.dests.has('off'));
      }
      this.fillTray(this.offWhite, state.off[WHITE], WHITE);
      this.fillTray(this.offBlack, state.off[BLACK], BLACK);
      this.applyHidden();
      this.drawArrows();
    }

    /** Bir anahtarın (hane / bar / toplama) ekrandaki noktası, tahta kutusuna göre. */
    anchorOf(key, player, wr, isFrom) {
      let r;
      if (key === 'bar' || key === 'off') {
        const el = key === 'bar' ? this.barSlot(player) : this.offSlot(player);
        r = el.getBoundingClientRect();
        return [r.left + r.width / 2 - wr.left, r.top + r.height / 2 - wr.top];
      }
      const top = this.stackEls[Number(key)].lastElementChild;
      if (top) {
        r = top.getBoundingClientRect();
        return [r.left + r.width / 2 - wr.left, r.top + r.height / 2 - wr.top];
      }
      // Boş hane: taşın durduğu dip noktası
      const pe = this.pointEls[Number(key)];
      r = pe.getBoundingClientRect();
      const upper = pe.classList.contains('top') !== !!this.flipped;
      const y = upper ? r.top + this.dk * 0.55 : r.bottom - this.dk * 0.55;
      return [r.left + r.width / 2 - wr.left, y - wr.top];
    }

    /** Rakibin son elini oklarla gösterir (vm.arrows = { p, moves }). */
    drawArrows() {
      const svg = this.arrowSvg;
      if (!svg) return;
      const a = this.vm && this.vm.arrows;
      svg.textContent = '';
      if (!a || !a.moves.length || !this.geo || this.wrap.classList.contains('tray-anim')) return;
      const wr = this.wrap.getBoundingClientRect();
      if (!wr.width) return;
      const NS = 'http://www.w3.org/2000/svg';
      const mk = (tag, at) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
      svg.setAttribute('viewBox', '0 0 ' + wr.width + ' ' + wr.height);
      const w = Math.max(2.2, this.dk * 0.11);
      const head = Math.max(7, this.dk * 0.36);
      const seen = new Set();
      for (const m of a.moves) {
        const from = String(m.from);
        const to = m.to === E.OFF || m.to === 'off' ? 'off' : String(m.to);
        const id = from + '>' + to;
        const dup = seen.has(id);
        seen.add(id);
        const [x1, y1] = this.anchorOf(from, a.p, wr, true);
        const [x2, y2] = this.anchorOf(to, a.p, wr, false);
        const dx = x2 - x1; const dy = y2 - y1;
        const len = Math.hypot(dx, dy);
        if (len < 4) continue;
        // Hafif yay: taşların üstünden geçen bir eğri; aynı hamle tekrarında yay büyür
        const bend = Math.min(len * 0.22, this.dk * 2.2) * (dup ? 1.8 : 1);
        const nx = -dy / len; const ny = dx / len;
        const sgn = (y1 + y2) / 2 < wr.height / 2 ? 1 : -1;
        const cx = (x1 + x2) / 2 + nx * bend * sgn * Math.sign(dx || 1);
        const cy = (y1 + y2) / 2 + ny * bend * sgn * Math.sign(dx || 1);
        // Ok ucu hedef taşın kenarında dursun
        const tx = x2 - cx; const ty2 = y2 - cy; const tl = Math.hypot(tx, ty2) || 1;
        const ex = x2 - (tx / tl) * this.dk * 0.42; const ey = y2 - (ty2 / tl) * this.dk * 0.42;
        const d = 'M' + x1.toFixed(1) + ' ' + y1.toFixed(1) + ' Q' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ' ' + ex.toFixed(1) + ' ' + ey.toFixed(1);
        const g = mk('g', { class: 'arrow ' + (a.p === WHITE ? 'aw' : 'ab') });
        g.appendChild(mk('path', { d, class: 'arrow-shadow', 'stroke-width': (w + 2.4).toFixed(1) }));
        g.appendChild(mk('path', { d, class: 'arrow-line', 'stroke-width': w.toFixed(1) }));
        // Ok başı
        const ux = (ex - cx); const uy = (ey - cy); const ul = Math.hypot(ux, uy) || 1;
        const bx = ux / ul; const by = uy / ul;
        const p1 = [ex + bx * head * 0.35, ey + by * head * 0.35];
        const p2 = [ex - bx * head * 0.65 - by * head * 0.5, ey - by * head * 0.65 + bx * head * 0.5];
        const p3 = [ex - bx * head * 0.65 + by * head * 0.5, ey - by * head * 0.65 - bx * head * 0.5];
        g.appendChild(mk('polygon', { points: [p1, p2, p3].map((q) => q[0].toFixed(1) + ',' + q[1].toFixed(1)).join(' '), class: 'arrow-head' }));
        g.appendChild(mk('circle', { cx: x1.toFixed(1), cy: y1.toFixed(1), r: (w * 1.3).toFixed(1), class: 'arrow-dot' }));
        svg.appendChild(g);
      }
    }

    topEl(key, player) {
      let c;
      if (key === 'bar') c = this.barSlot(player);
      else if (key === 'off') c = this.offSlot(player);
      else c = this.stackEls[Number(key)];
      return c ? c.lastElementChild : null;
    }

    /** Uçuşu süren taşların varacağı yerdeki taşı gizli tut (yeniden çizimde de). */
    applyHidden() {
      if (!this.inFlight) return;
      for (const f of this.inFlight) {
        const t = this.topEl(f.key, f.player);
        if (t) t.style.visibility = 'hidden';
      }
    }

    /* ---------------- Animasyon ---------------- */

    /**
     * Taşı fromRect'ten (key, player) hedefine uçurur. Taş uçuş boyunca
     * aynı boyda kalır (küçülmez, büyümez), yumuşak hızlanıp yavaşlar ve
     * diğer taşların üstünden geçecek kadar alçak bir yay çizer.
     */
    flyChecker(fromRect, key, player, ms, onStart) {
      const dstEl = this.topEl(key, player);
      if (!fromRect || !dstEl || ms <= 0 || reduceMotion()) {
        if (onStart) onStart(0);
        return Promise.resolve();
      }
      if (onStart) onStart(ms);
      const to = dstEl.getBoundingClientRect();
      const size = this.dk;
      const fly = div('checker flying ' + colorOf(player));
      fly.style.backgroundImage = getComputedStyle(this.el).getPropertyValue('--checker-' + colorOf(player));
      fly.style.width = size + 'px';
      fly.style.height = size + 'px';
      const sx = fromRect.left + fromRect.width / 2 - size / 2;
      const sy = fromRect.top + fromRect.height / 2 - size / 2;
      fly.style.left = sx + 'px';
      fly.style.top = sy + 'px';
      this.flyLayer.appendChild(fly);
      const job = { key, player, fly };
      this.inFlight.add(job);
      this.applyHidden();
      const toOff = key === 'off';
      // Toplama kasasında taş yatık durur: hedef kasanın ortası, varınca yavaşça kaybolur.
      const dx = to.left + to.width / 2 - (sx + size / 2);
      const dy = to.top + to.height / 2 - (sy + size / 2);
      const dist = Math.hypot(dx, dy);
      const lift = Math.min(size * 0.6, dist * 0.18);
      const frames = [
        { transform: 'translate(0px,0px)', opacity: 1 },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - lift}px)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px, ${dy}px)`, opacity: toOff ? 0 : 1 },
      ];
      const anim = fly.animate(frames, { duration: ms, easing: 'cubic-bezier(.45,.05,.35,1)' });
      job.anim = anim;
      return new Promise((resolve) => {
        const done = () => {
          fly.remove();
          this.inFlight.delete(job);
          const t = this.topEl(key, player);
          if (t) t.style.visibility = '';
          this.applyHidden();
          resolve();
        };
        anim.onfinish = done;
        anim.oncancel = done;
      });
    }

    /** Süren bütün uçuşları hemen bitir (yeni oyun, arka plana geçme, ekran dönmesi). */
    cancelAnimations() {
      this.cancelGen = (this.cancelGen || 0) + 1;
      if (this.inFlight) {
        for (const f of [...this.inFlight]) { try { f.anim.finish(); } catch (e) { /* */ } }
        for (const f of [...this.inFlight]) {
          this.inFlight.delete(f);
          if (f.fly) f.fly.remove();
          const t = this.topEl(f.key, f.player);
          if (t) t.style.visibility = '';
        }
        if (this.flyLayer) this.flyLayer.querySelectorAll('.hit-hold').forEach((n) => n.remove());
      }
      if (this.diceAnims) for (const a of [...this.diceAnims]) { try { a.finish(); } catch (e) { /* */ } }
      this.cancelDrag();
    }

    /**
     * Bir hamleyi canlandırır. Vuruşta önce hamle yapan taş hedefe iner,
     * ardından kırılan taş bara uçar. opts.onLand(): taş indiğinde (ses).
     */
    async animateMove(prev, next, move, player, vm, opts) {
      opts = opts || {};
      const ms = opts.ms == null ? 320 : opts.ms;
      const srcKey = String(move.from);
      const dstKey = move.to === E.OFF ? 'off' : String(move.to);
      const srcEl = this.topEl(srcKey, player);
      const fromRect = opts.fromRect || (srcEl ? srcEl.getBoundingClientRect() : null);
      let hitRect = null;
      if (move.hit) {
        const blot = this.topEl(dstKey, 1 - player);
        if (blot) hitRect = blot.getBoundingClientRect();
      }
      let holdEl = null;
      if (hitRect) {
        // Kırılan taş, hamle yapan taş inene kadar yerinde görünsün; bardaki kopyası gizli.
        this.inFlight.add({ key: 'bar', player: 1 - player, anim: { finish() {} }, hold: true });
        holdEl = div('checker flying hit-hold ' + colorOf(1 - player));
        holdEl.style.backgroundImage = getComputedStyle(this.el).getPropertyValue('--checker-' + colorOf(1 - player));
        const sz = this.dk;
        holdEl.style.width = sz + 'px';
        holdEl.style.height = sz + 'px';
        holdEl.style.left = hitRect.left + hitRect.width / 2 - sz / 2 + 'px';
        holdEl.style.top = hitRect.top + hitRect.height / 2 - sz / 2 + 'px';
        this.flyLayer.appendChild(holdEl);
      }
      this.render(next, vm);
      const gen = this.cancelGen;
      const barMs = Math.max(220, ms * 0.9);
      // Ses, uçuş başlarken iniş anına yerleştirilir (ses saatiyle; gecikme olmasın).
      await this.flyChecker(fromRect, dstKey, player, ms, (flyMs) => {
        if (opts.onFly) opts.onFly(flyMs / 1000, hitRect && flyMs > 0 ? (flyMs + barMs) / 1000 : null);
      });
      if (opts.onLand) opts.onLand();
      if (hitRect && gen !== this.cancelGen) {
        // İptal edildi: ikinci uçuş eski konumdan başlamasın, her şey yerinde kalsın.
        if (holdEl) holdEl.remove();
        for (const f of [...this.inFlight]) if (f.hold) this.inFlight.delete(f);
        this.applyHidden && this.applyHidden();
        const t = this.topEl('bar', 1 - player);
        if (t) t.style.visibility = '';
        return;
      }
      if (hitRect) {
        if (holdEl) holdEl.remove();
        for (const f of [...this.inFlight]) if (f.hold) this.inFlight.delete(f);
        // Kırılan taşın geçici kopyası, vurulduğu yerden bara uçar
        await this.flyChecker(hitRect, 'bar', 1 - player, barMs);
      }
    }

    /* ---------------- Zarlar ---------------- */

    dieEl(value, player, used) {
      const d = div('die ' + (player === WHITE ? 'die-white' : 'die-black') + (used ? ' used' : ''));
      d.setAttribute('aria-label', String(value));
      this.setFace(d, value);
      return d;
    }

    setFace(d, value) {
      d.textContent = '';
      const on = PIP_LAYOUT[value] || [];
      for (let k = 0; k < 9; k++) d.appendChild(div('pip' + (on.indexOf(k) >= 0 ? ' on' : '')));
      d.classList.toggle('red-pips', value === 1 || value === 4); // geleneksel tavla zarı
      d.setAttribute('aria-label', String(value));
    }

    setDice(values, used, players, left) {
      const box = left ? this.diceElL : this.diceEl;
      // Aynı zarlar: yalnızca "kullanıldı" durumu değişir, böylece solma geçişi görünür.
      const cur = [...box.children];
      if (!box.classList.contains('rolling') && cur.length === values.length && cur.length &&
          cur.every((d, k) => d.getAttribute('aria-label') === String(values[k]) &&
            d.classList.contains(players[k] === WHITE ? 'die-white' : 'die-black'))) {
        cur.forEach((d, k) => d.classList.toggle('used', !!(used && used[k])));
        return;
      }
      box.textContent = '';
      box.classList.remove('rolling');
      values.forEach((v, k) => {
        const d = this.dieEl(v, players[k], used && used[k]);
        d.style.setProperty('--tilt', this.tiltOf(k + (left ? 2 : 0)) + 'deg');
        box.appendChild(d);
      });
      box.classList.toggle('four', values.length === 4);
      if (values.length === 4) box.setAttribute('data-double', '×4');
      else box.removeAttribute('data-double');
    }

    /** Her zarın kendi hafif açısı (-12° … +15°); her atışta yeniden seçilir. */
    tiltOf(k) {
      if (!this.tilts) this.tilts = [];
      if (this.tilts[k] == null) this.tilts[k] = Math.round(-12 + Math.random() * 27);
      return this.tilts[k];
    }

    clearDice() {
      this.tilts = null;
      for (const box of [this.diceEl, this.diceElL]) {
        if (!box) continue;
        box.textContent = '';
        box.removeAttribute('data-double');
        box.classList.remove('rolling');
      }
    }

    /**
     * Zar atma canlandırması. Sonuç (finals) önceden belirlenmiştir ve
     * canlandırma onu değiştirmez; yalnızca gösterir. İki zar farklı
     * hızlarla atılır, birbirine hafifçe değer, sekip durur.
     */
    rollAnimation(finals, players, ms, opts) {
      const toLeft = !!(opts && opts.left);
      const box = toLeft ? this.diceElL : this.diceEl;
      return new Promise((resolve) => {
        if (!(opts && opts.keepTilt)) this.tilts = null; // yeni atış: zarlar yeni açılarla düşer
        if (ms <= 0 || reduceMotion() || !box.animate) {
          if (this.onDiceSound) this.onDiceSound(finals.map((v, k) => ({ at: k * 0.04, die: k, power: 1 })));
          this.setDice(finals, null, players, toLeft);
          this.announceDice(finals, players);
          resolve();
          return;
        }
        box.textContent = '';
        box.classList.add('rolling');
        box.classList.remove('four');
        box.removeAttribute('data-double');
        const d = this.dk;
        const dir = this.flipped ? -1 : 1;
        const side = toLeft ? -1 : 1; // sol yarıma atılan zar soldan gelir
        const els = finals.map((v, k) => {
          const el = this.dieEl(1 + Math.floor(Math.random() * 6), players[k], false);
          el.style.setProperty('--tilt', this.tiltOf(k + (toLeft ? 2 : 0)) + 'deg');
          box.appendChild(el);
          return el;
        });
        this.diceAnims = new Set();
        // Zar sesi: her zarın tahtaya değdiği ve sektiği anlar (kare zamanlarından hesaplanır).
        if (this.onDiceSound) {
          const hits = [];
          els.forEach((el, k) => {
            const dur = ms * (k === 0 ? 0.82 : 1) / 1000;
            [[0.62, 1], [0.8, 0.45], [0.9, 0.22], [1, 0.1]].forEach(([off, power]) => {
              hits.push({ at: dur * easeTime(DICE_EASE, off), die: k, power });
            });
          });
          this.onDiceSound(hits);
        }
        let left = els.length;
        const finishOne = (el, k) => {
          this.setFace(el, finals[k]);
          if (--left === 0) {
            this.diceAnims = null;
            this.setDice(finals, null, players, toLeft);
            this.announceDice(finals, players);
            resolve();
          }
        };
        els.forEach((el, k) => {
          // İkinci zar biraz daha yavaş ve farklı bir açıyla gelir; ortada ilkine değer.
          const dur = ms * (k === 0 ? 0.82 : 1);
          const fromX = (k === 0 ? 1.9 : 2.6) * d * side;
          const fromY = (k === 0 ? -0.55 : 0.45) * d * dir;
          const spin = (k === 0 ? 540 : -630) + Math.round(Math.random() * 60);
          const touch = (k === 0 ? -0.06 * d : 0.08 * d) * side; // değme anındaki küçük itiş
          const anim = el.animate([
            { transform: `translate(${fromX}px, ${fromY}px) rotate(0deg) scale(1.08)`, opacity: 0.2, offset: 0 },
            { transform: `translate(${fromX * 0.35}px, ${fromY * 0.3}px) rotate(${spin * 0.55}deg) scale(1.04)`, opacity: 1, offset: 0.35 },
            { transform: `translate(${touch}px, ${-0.12 * d * dir}px) rotate(${spin * 0.85}deg) scale(1.02)`, offset: 0.62 },
            { transform: `translate(${touch * 0.4}px, ${0.03 * d * dir}px) rotate(${spin * 0.96}deg) scale(1)`, offset: 0.8 },
            { transform: `translate(0px, ${-0.04 * d * dir}px) rotate(${spin}deg) scale(1)`, offset: 0.9 },
            { transform: `translate(0px, 0px) rotate(${spin}deg) scale(1)`, offset: 1 },
          ], { duration: dur, easing: 'cubic-bezier(' + DICE_EASE.join(',') + ')' });
          this.diceAnims.add(anim);
          // Yuvarlanırken yüzler değişir, yavaşlayarak; son yüz önceden bellidir.
          let t = 0;
          let step = 55;
          const flip = () => {
            if (!this.diceAnims || !this.diceAnims.has(anim)) return;
            t += step;
            if (t < dur * 0.78) {
              this.setFace(el, 1 + Math.floor(Math.random() * 6));
              step *= 1.18;
              setTimeout(flip, step);
            } else {
              this.setFace(el, finals[k]);
            }
          };
          setTimeout(flip, step);
          const done = () => { if (this.diceAnims) this.diceAnims.delete(anim); finishOne(el, k); };
          anim.onfinish = done;
          anim.oncancel = done;
        });
      });
    }

    /** Atılan zarın adı kısa süre zarların üstünde görünür; isteğe bağlı titreşim. */
    announceDice(finals, players) {
      if (!finals || finals.length !== 2 || players[0] !== players[1]) return; // açılış atışı değil
      const [a, b] = finals;
      if (this.nameEl && this.showNames) { // zar adı yazısı kullanıcı isteğiyle kapalı
        const n = this.nameEl;
        n.textContent = diceName(a, b) + (a === b ? '!' : '');
        n.classList.toggle('double', a === b);
        n.classList.remove('show');
        void n.offsetWidth; // animasyonu yeniden başlat
        n.classList.add('show');
      }
      if (this.vibrate && root.navigator && typeof root.navigator.vibrate === 'function') {
        try { root.navigator.vibrate(a === b ? [16, 50, 16] : 14); } catch (e) { /* desteklenmiyor */ }
      }
    }

    /* ---------------- Girdi: dokunma, tıklama, sürükleme ---------------- */

    keyAt(x, y) {
      const hit = document.elementFromPoint(x, y);
      const k = hit && hit.closest ? hit.closest('[data-key]') : null;
      return k && this.el.contains(k) ? k.getAttribute('data-key') : null;
    }

    /** Dar hanelerde parmak ıskalarsa: dokunulan noktaya en yakın etkin haneyi bul
     *  (yatayda en fazla ~22 px, dikeyde hanenin içinde). */
    snapKey(x, y, keys) {
      let best = null;
      let bd = 22;
      for (const key of keys) {
        const n = this.el.querySelector('[data-key="' + key + '"]');
        if (!n) continue;
        const r = n.getBoundingClientRect();
        if (y < r.top - 8 || y > r.bottom + 8) continue;
        const dx = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
        if (dx < bd) { bd = dx; best = key; }
      }
      return best;
    }

    clearDropOver() {
      this.el.querySelectorAll('.drop-over').forEach((n) => n.classList.remove('drop-over'));
    }

    /** Yarım kalmış sürüklemeyi iptal et: hayalet taş kaldırılır, gizlenen taş geri görünür. */
    cancelDrag() {
      const d = this.drag;
      this.drag = null;
      this.clearDropOver && this.el && this.clearDropOver();
      if (d && d.ghost) d.ghost.remove();
      if (d && d.hidden) d.hidden.style.visibility = '';
      // Ne olursa olsun katmanda sahipsiz sürükleme hayaleti kalmasın.
      if (this.flyLayer) this.flyLayer.querySelectorAll('.dragging').forEach((n) => n.remove());
      this.applyHidden();
    }

    bindInput() {
      this.el.addEventListener('pointerdown', (ev) => {
        if (ev.button !== undefined && ev.button !== 0) return;
        // Çoklu dokunma: bir parmak taşı tutarken ikinci dokunuş yok sayılır.
        if (this.drag || ev.isPrimary === false) { ev.preventDefault(); return; }
        const target = ev.target.closest('[data-key]');
        let key = target ? target.getAttribute('data-key') : null;
        const v = this.vm;
        if (!(key && (v.sources.has(key) || (v.selected && v.dests.has(key))))) {
          const pool = v.selected ? [...v.dests.keys(), ...v.sources] : [...v.sources];
          key = this.snapKey(ev.clientX, ev.clientY, pool) || key;
        }
        if (key && v.selected && v.dests.has(key) && key !== v.selected) {
          ev.preventDefault();
          this.h.onMove(key, null);
          return;
        }
        if (key && v.sources.has(key)) {
          ev.preventDefault();
          const wasSelected = v.selected === key;
          if (!wasSelected) this.h.onSelect(key);
          this.drag = { key, wasSelected, id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, started: false };
          return;
        }
        this.h.onSelect(null);
      });

      const move = (ev) => {
        const d = this.drag;
        if (!d || ev.pointerId !== d.id) return;
        const dx = ev.clientX - d.x0;
        const dy = ev.clientY - d.y0;
        if (!d.started) {
          if (dx * dx + dy * dy < 49) return;
          const top = this.topEl(d.key, this.vm.player);
          if (!top) return;
          d.started = true;
          // Seçili taş biraz büyütülmüş olabilir; gerçek taş boyu kullanılır.
          d.size = this.dk;
          const g = div('checker flying dragging ' + colorOf(this.vm.player));
          g.style.backgroundImage = getComputedStyle(this.el).getPropertyValue('--checker-' + colorOf(this.vm.player));
          g.style.width = d.size + 'px';
          g.style.height = d.size + 'px';
          this.flyLayer.appendChild(g);
          d.ghost = g;
          d.hidden = top;
          d.player = this.vm.player;
          top.style.visibility = 'hidden';
        }
        ev.preventDefault();
        // Parmağın altında kalmasın diye dokunmatikte taş biraz yukarıda taşınır
        const lift = ev.pointerType === 'touch' ? d.size * 0.7 : 0;
        d.lift = lift;
        d.ghost.style.left = (ev.clientX - d.size / 2) + 'px';
        d.ghost.style.top = (ev.clientY - d.size / 2 - lift) + 'px';
        const over = this.keyAt(ev.clientX, ev.clientY - lift);
        this.clearDropOver();
        if (over && this.vm.dests.has(over)) {
          const n = over === 'off' ? this.offSlot(this.vm.player) : this.pointEls[Number(over)];
          if (n) n.classList.add('drop-over');
        }
      };

      const end = (ev, cancelled) => {
        const d = this.drag;
        if (!d || ev.pointerId !== d.id) return;
        this.drag = null;
        this.clearDropOver();
        if (d.started) {
          const rect = d.ghost.getBoundingClientRect();
          d.ghost.remove();
          if (d.hidden) d.hidden.style.visibility = '';
          const over = cancelled ? null : this.keyAt(ev.clientX, ev.clientY - (d.lift || 0));
          if (over && this.vm.dests.has(over)) this.h.onMove(over, rect);
        } else if (d.wasSelected && !cancelled) {
          this.h.onSelect(null);
        }
      };

      root.addEventListener('pointermove', move, { passive: false });
      root.addEventListener('lostpointercapture', (ev) => end(ev, true));
      root.addEventListener('pointerup', (ev) => end(ev, false));
      root.addEventListener('pointercancel', (ev) => end(ev, true));
    }
  }

  root.TavlaDiceName = diceName;
  root.TavlaBoardView = BoardView;
})(typeof window !== 'undefined' ? window : globalThis);
