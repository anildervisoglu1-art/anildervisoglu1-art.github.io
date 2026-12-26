import { cluster, fmtRating, fmtCount } from './core.js';

let loading;
function loadGoogle(key) {
  loading ??= new Promise((ok, fail) => {
    window.__haritaHazir = ok;
    window.gm_authFailure = () => document.dispatchEvent(new Event('harita-yetki'));
    const s = document.createElement('script');
    const p = new URLSearchParams({ v: 'quarterly', language: 'tr', region: 'TR', loading: 'async', callback: '__haritaHazir' });
    if (key) p.set('key', key);
    s.src = `https://maps.googleapis.com/maps/api/js?${p}`;
    s.onerror = () => { loading = null; s.remove(); fail(new Error('Google Haritalar yüklenemedi. Bağlantını kontrol edip yeniden dene.')); };
    document.head.append(s);
  });
  return loading;
}

export async function createMap(el, key, { onIdle, onTap, onPoi, onSelect }) {
  await loadGoogle(key);
  const g = google.maps;
  const { Map: GMap, OverlayView } = await g.importLibrary('maps');
  const map = new GMap(el, {
    center: { lat: 38.9, lng: 34.6 }, zoom: 5, gestureHandling: 'greedy', disableDefaultUI: true,
    clickableIcons: true, minZoom: 4, maxZoom: 20, keyboardShortcuts: false,
  });
  let hotels = [], selected = null, layer = null, pin = null, me = null;

  const toBounds = (r) => ({ south: r.south, west: r.west, north: r.north, east: r.east });
  const pad = { top: 150, bottom: 190, left: 20, right: 60 };

  class Pins extends OverlayView {
    onAdd() { layer = document.createElement('div'); this.getPanes().overlayMouseTarget.append(layer); }
    onRemove() { layer.remove(); layer = null; }
    draw() {
      const pr = this.getProjection();
      if (!layer || !pr) return;
      const pt = (o) => pr.fromLatLngToDivPixel(new g.LatLng(o.lat, o.lng));
      const pts = hotels.filter((h) => h.lat != null && h.id !== selected?.id).map((h) => { const p = pt(h); return { x: p.x, y: p.y, h }; });
      const frag = document.createDocumentFragment();
      const add = (cls, p, text, label, fn) => {
        const b = document.createElement(fn ? 'button' : 'div');
        b.className = cls; b.style.left = `${p.x}px`; b.style.top = `${p.y}px`; b.textContent = text;
        if (label) b.setAttribute('aria-label', label);
        if (fn) { b.type = 'button'; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); OverlayView.preventMapHitsFrom(b); }
        frag.append(b);
      };
      for (const c of cluster(pts, map.getZoom() >= 17 ? 34 : 48)) {
        const hs = c.items.map((i) => i.h);
        if (hs.length === 1) {
          const h = hs[0], cls = !h.rating ? ' none' : h.count < 20 ? ' few' : h.rating >= 4.5 ? ' good' : '';
          add(`pin${cls}`, c, fmtRating(h.rating), `${h.name}, Google puanı ${fmtRating(h.rating)}, ${fmtCount(h.count)} değerlendirme`, () => onSelect(h.id));
        } else add('pin group', c, String(hs.length), `${hs.length} otel, yakınlaştır`, () => openGroup(hs));
      }
      if (selected?.lat != null) add('pin on', pt(selected), fmtRating(selected.rating), `Seçili: ${selected.name}`, () => onSelect(selected.id));
      if (pin) add('drop', pt(pin), '', '', null);
      if (me) add('me', pt(me), '', '', null);
      layer.replaceChildren(frag);
    }
  }
  // Kümeyi sokak düzeyinden öteye yakınlaştırmaz; oteller aynı noktadaysa kartlarını açar.
  const MAX = 17;
  function openGroup(hs) {
    const la = hs.map((h) => h.lat), ln = hs.map((h) => h.lng), px = 256 * 2 ** MAX / 360;
    const spread = Math.max((Math.max(...ln) - Math.min(...ln)) * px, (Math.max(...la) - Math.min(...la)) * px * 1.3);
    if (spread < 60 || map.getZoom() >= MAX) { onSelect(hs[0].id, hs.map((h) => h.id)); return; }
    const before = map.getZoom();
    map.setOptions({ maxZoom: MAX });
    map.fitBounds({ south: Math.min(...la), north: Math.max(...la), west: Math.min(...ln), east: Math.max(...ln) }, { top: 170, bottom: 220, left: 50, right: 80 });
    g.event.addListenerOnce(map, 'idle', () => { map.setOptions({ maxZoom: 20 }); if (map.getZoom() <= before) map.setZoom(Math.min(MAX, before + 2)); });
  }
  const pins = new Pins(); pins.setMap(map);

  const rect = () => {
    const b = map.getBounds(); if (!b) return null;
    const s = b.getSouthWest(), n = b.getNorthEast();
    return { south: s.lat(), west: s.lng(), north: n.lat(), east: n.lng() };
  };
  map.addListener('idle', () => onIdle(rect()));
  map.addListener('click', (e) => {
    if (e.placeId) { e.stop(); onPoi(e.placeId); return; }
    onTap({ lat: e.latLng.lat(), lng: e.latLng.lng() });
  });

  return {
    rect,
    setHotels(list) { hotels = list; pins.draw(); },
    select(h, pan = true) {
      selected = h; pins.draw();
      const r = rect();
      if (h?.lat == null || !pan || !r) return;
      // Yalnızca işaretçi görünür alanın dışındaysa haritayı kaydırır.
      const y = (r.north - h.lat) / (r.north - r.south), x = (h.lng - r.west) / (r.east - r.west);
      if (y < 0.3 || y > 0.62 || x < 0.1 || x > 0.82) map.panTo({ lat: h.lat - (r.north - r.south) * 0.06, lng: h.lng });
    },
    fit(r) { map.fitBounds(toBounds(r), pad); },
    center(p, zoom) { map.setCenter(p); if (zoom) map.setZoom(zoom); },
    zoom(d) { map.setZoom(map.getZoom() + d); },
    drop(p) { pin = p; pins.draw(); },
    me(p) { me = p; pins.draw(); },
  };
}
