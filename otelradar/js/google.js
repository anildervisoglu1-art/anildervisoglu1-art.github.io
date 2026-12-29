// Google Places erişimi. Hem sunucu hem de sunucusuz (anahtar cihazda) sürüm aynı kodu kullanır.
import { parking } from './core.js';
// Ücretler: 1.000 istek başına ABD doları (ilk kademe) ve aylık ücretsiz kota.
export const SKUS = {
  search: { label: 'Otel araması', free: 1000, usd: 35, env: 'CAP_SEARCH' },
  searchPlus: { label: 'Özellikli arama', free: 1000, usd: 40, env: 'CAP_SEARCH_PLUS' },
  detail: { label: 'Favori kartı', free: 1000, usd: 20, env: 'CAP_DETAIL' },
  detailPlus: { label: 'Otel detayı', free: 1000, usd: 25, env: 'CAP_DETAIL_PLUS' },
  photo: { label: 'Fotoğraf', free: 1000, usd: 7, env: 'CAP_PHOTO' },
  suggest: { label: 'Yer önerisi', free: 10000, usd: 2.83, env: 'CAP_SUGGEST' },
  region: { label: 'Bölge konumu', free: 10000, usd: 5, env: 'CAP_REGION' },
};

const CARD = ['id', 'displayName', 'location', 'rating', 'userRatingCount', 'types', 'primaryType',
  'primaryTypeDisplayName', 'addressComponents', 'photos', 'googleMapsUri', 'googleMapsLinks', 'businessStatus', 'attributions'];
const PLUS = ['goodForChildren', 'allowsDogs', 'parkingOptions'];
const DETAIL = [...CARD, ...PLUS, 'formattedAddress', 'nationalPhoneNumber', 'internationalPhoneNumber',
  'websiteUri', 'servesBreakfast', 'accessibilityOptions', 'reviews'];

// Google'ın günlük hakkı Pasifik saatiyle gece yarısı yenilenir. Türkiye saatine çevrilir (yaz saatine göre 10 ya da 11).
export function renewHour(d = new Date()) {
  const h = (tz) => Number(new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(d));
  return (h('Europe/Istanbul') - h('America/Los_Angeles') + 24) % 24;
}
export const quotaText = () => `Google'ın günlük ücretsiz hakkı büyük olasılıkla doldu. Genelde Türkiye saatiyle ${renewHour()}.00 civarında yenilenir.`;

export class ApiError extends Error {
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

const ID = /^[\w-]{10,400}$/;
// Aramada işe yarayan yer türleri; market, durak gibi işletmeler önerilmez.
const AREA = /^(locality|sublocality.*|neighborhood|administrative_area_.*|postal_town|natural_feature|colloquial_area|island|archipelago|beach|lake|mountain_peak|ski_resort|national_park|park|tourist_attraction|historical_landmark|airport|marina|geocode)$/;
const PHOTO = /^places\/[\w-]{10,400}\/photos\/[\w-]{10,2000}$/;

function component(p, type, key = 'longText') {
  return p.addressComponents?.find((c) => c.types?.includes(type))?.[key] ?? null;
}

// Eksik alanlar null kalır; hiçbir değer tahmin edilmez.
export function toCard(p) {
  const bool = (v) => (typeof v === 'boolean' ? v : null);
  return {
    id: p.id,
    name: p.displayName?.text ?? 'Adı bilinmiyor',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    rating: p.rating ?? null,
    count: p.userRatingCount ?? (p.rating ? null : 0),
    types: p.types ?? [],
    primary: p.primaryType ?? null,
    kind: p.primaryTypeDisplayName?.text ?? null,
    il: component(p, 'administrative_area_level_1'),
    ilce: component(p, 'administrative_area_level_2') ?? component(p, 'locality'),
    country: component(p, 'country', 'shortText'),
    photos: (p.photos ?? []).map((f) => ({
      name: f.name,
      uri: f.googleMapsUri ?? null,
      by: (f.authorAttributions ?? []).map((a) => ({ name: a.displayName, uri: a.uri })),
    })),
    mapsUri: p.googleMapsUri ?? null,
    reviewsUri: p.googleMapsLinks?.reviewsUri ?? null,
    photosUri: p.googleMapsLinks?.photosUri ?? null,
    status: p.businessStatus ?? null,
    attributions: (p.attributions ?? []).map((a) => ({ name: a.provider, uri: a.providerUri })),
    child: bool(p.goodForChildren),
    dogs: bool(p.allowsDogs),
    park: parking(p.parkingOptions, p.reviews),
    freeParking: bool(p.parkingOptions?.freeParkingLot || p.parkingOptions?.freeGarageParking || (p.parkingOptions?.freeParkingLot ?? p.parkingOptions?.freeGarageParking)),
  };
}

export function toDetail(p) {
  return {
    ...toCard(p),
    address: p.formattedAddress ?? null,
    phone: p.nationalPhoneNumber ?? null,
    phoneIntl: p.internationalPhoneNumber ?? null,
    website: p.websiteUri ?? null,
    breakfast: typeof p.servesBreakfast === 'boolean' ? p.servesBreakfast : null,
    wheelchair: p.accessibilityOptions?.wheelchairAccessibleEntrance ?? null,
    reviews: (p.reviews ?? []).map((r) => ({
      rating: r.rating ?? null,
      text: r.originalText?.text ?? r.text?.text ?? '',
      when: r.relativePublishTimeDescription ?? '',
      author: r.authorAttribution?.displayName ?? 'Google kullanıcısı',
      authorUri: r.authorAttribution?.uri ?? null,
      photo: r.authorAttribution?.photoUri ?? null,
      uri: r.googleMapsUri ?? null,
    })),
  };
}

export function validRect(r) {
  const n = [r?.south, r?.west, r?.north, r?.east];
  return n.every(Number.isFinite) && r.south >= -90 && r.north <= 90 && r.south < r.north
    && r.west >= -180 && r.east <= 180 && r.west < r.east && r.north - r.south <= 8 && r.east - r.west <= 12;
}

export function createApi({ getKey, isDemo, take, usage, config, fetchImpl = (...a) => fetch(...a), base = 'https://places.googleapis.com' }) {
  const inflight = new Map(); let noLinks = false, noPlus = false;
  // Google'ın kartsız deneme anahtarı fotoğraf ve yorum vermez, bu alanlar hiç istenmez.
  const fields = (list) => list.filter((f) => !(isDemo() && (f === 'photos' || f === 'reviews')) && !(noLinks && f === 'googleMapsLinks'));
  // Anahtar yorum bağlantısı alanını desteklemezse istek o alan olmadan bir kez yinelenir.
  const withLinks = (ask) => ask().catch((e) => { if (noLinks || !['BAD', 'KEY'].includes(e.code)) throw e; noLinks = true; return ask(); });

  // Google'da anlık sorun olursa istek kendiliğinden bir kez yinelenir.
  const google = (...a) => once(...a).catch(async (e) => { if (e.code !== 'UPSTREAM') throw e; await new Promise((ok) => setTimeout(ok, 700)); return once(...a); });
  async function once(sku, url, { method = 'GET', mask, body } = {}) {
    const key = getKey();
    if (!key) throw new ApiError(503, 'SETUP', 'Google Places anahtarı henüz tanımlanmadı.');
    // Aynı anda gelen birebir aynı istekler tek istek olarak gider. Yanıt saklanmaz.
    const same = `${method} ${url} ${mask} ${JSON.stringify(body ?? null)}`;
    if (inflight.has(same)) return inflight.get(same);
    take(sku);
    const p = (async () => {
      let res;
      try {
        res = await fetchImpl(base + url, {
          method,
          headers: { 'X-Goog-Api-Key': key, ...(mask && { 'X-Goog-FieldMask': mask }), ...(body && { 'Content-Type': 'application/json' }) },
          body: body && JSON.stringify(body),
          signal: AbortSignal.timeout(12000),
        });
      } catch (e) {
        throw new ApiError(504, 'NETWORK', e.name === 'TimeoutError' ? 'Google zamanında yanıt vermedi. Yeniden dene.' : 'Google servisine ulaşılamadı.');
      }
      const data = await res.json().catch(() => ({}));
      if (res.ok) return data;
      const reason = data.error?.details?.find((d) => d.reason)?.reason;
      console.error('Google API hatası', res.status, data.error?.status, reason ?? '', data.error?.message ?? '');
      if (res.status === 404) throw new ApiError(404, 'NOT_FOUND', 'Bu yer Google Haritalar\'da artık bulunamıyor.');
      if (res.status === 429) throw new ApiError(429, 'QUOTA', isDemo() ? quotaText() : 'Google Cloud kotası doldu. Daha sonra yeniden dene.');
      if (reason === 'API_KEY_INVALID') throw new ApiError(502, 'KEY', 'Google anahtarı geçersiz. Anahtarı yeniden kopyalayıp yapıştır.');
      if (res.status === 401 || res.status === 403 || /API_KEY/.test(reason ?? '')) throw new ApiError(502, 'KEY', isDemo() ? 'Google bu anahtara izin vermedi. Yeni bir deneme anahtarı alıp ekleyebilirsin.' : 'Google anahtarı reddetti. Anahtarın "Places API (New)" iznini ve faturalandırmayı kontrol et.');
      if (res.status === 400) throw new ApiError(400, 'BAD', 'Google bu aramayı kabul etmedi.');
      throw new ApiError(502, 'UPSTREAM', 'Google servisinde geçici bir sorun var.');
    })().finally(() => inflight.delete(same));
    inflight.set(same, p);
    return p;
  }

  return {
    'GET /api/config': async () => config(),
    'GET /api/usage': async () => usage(),

    'POST /api/search': async (_u, b) => {
      if (!validRect(b.rect)) throw new ApiError(400, 'AREA', 'Arama alanı çok geniş. Haritayı biraz yakınlaştır.');
      const q = String(b.q || 'otel').slice(0, 120);
      const { south, west, north, east } = b.rect;
      // Otopark ve aile bilgisi her aramada istenir. Anahtar bunları desteklemezse arama onlarsız yinelenir.
      const has = () => !!b.plus || !noPlus;
      const ask = () => { const plus = has(); return google(plus ? 'searchPlus' : 'search', '/v1/places:searchText', {
        method: 'POST',
        mask: fields([...CARD, ...(plus ? [...PLUS, 'reviews'] : [])]).map((f) => `places.${f}`).join(',') + ',nextPageToken',
        body: {
          // minRating ve strictTypeFiltering otel sorgularında Google tarafından uygulanmaz: puan uygulamada süzülür.
          textQuery: q, includedType: 'lodging', languageCode: 'tr', regionCode: 'TR', pageSize: 20,
          locationRestriction: { rectangle: { low: { latitude: south, longitude: west }, high: { latitude: north, longitude: east } } },
          ...(b.pageToken && { pageToken: String(b.pageToken) }),
        },
      }); };
      const data = await (b.pageToken ? ask() : withLinks(ask).catch((e) => { if (b.plus || noPlus || e.code !== 'BAD') throw e; noPlus = true; return ask(); }));
      const all = data.places ?? [];
      return { raw: all.length, places: all.filter((p) => p.types?.includes('lodging')).map(toCard), next: data.nextPageToken ?? null, plus: has() };
    },

    'POST /api/suggest': async (_u, b) => {
      const input = String(b.q ?? '').trim().slice(0, 100);
      if (input.length < 2) return { items: [] };
      const data = await google('suggest', '/v1/places:autocomplete', {
        method: 'POST',
        mask: ['placeId', 'structuredFormat', 'types'].map((f) => `suggestions.placePrediction.${f}`).join(','),
        body: { input, languageCode: 'tr', regionCode: 'TR', includedRegionCodes: ['tr'] },
      });
      return {
        items: (data.suggestions ?? []).filter((s) => s.placePrediction).map(({ placePrediction: p }) => ({
          id: p.placeId, title: p.structuredFormat?.mainText?.text ?? '', sub: p.structuredFormat?.secondaryText?.text ?? '',
          hotel: (p.types ?? []).includes('lodging'), area: (p.types ?? []).some((t) => AREA.test(t)),
        })).filter((x) => x.hotel || x.area),
      };
    },

    'GET /api/region': async (u) => {
      const id = u.searchParams.get('id') ?? '';
      if (!ID.test(id)) throw new ApiError(400, 'BAD', 'Geçersiz yer kimliği.');
      const d = await google('region', `/v1/places/${id}?languageCode=tr`, { mask: 'id,location,viewport' });
      const v = d.viewport;
      return {
        id: d.id, lat: d.location?.latitude, lng: d.location?.longitude,
        rect: v && { south: v.low.latitude, west: v.low.longitude, north: v.high.latitude, east: v.high.longitude },
      };
    },

    'GET /api/place': async (u) => {
      const id = u.searchParams.get('id') ?? '';
      if (!ID.test(id)) throw new ApiError(400, 'BAD', 'Geçersiz yer kimliği.');
      const full = u.searchParams.get('full') === '1';
      const ask = () => google(full ? 'detailPlus' : 'detail', `/v1/places/${id}?languageCode=tr&regionCode=TR`, { mask: fields(full ? DETAIL : isDemo() ? [...CARD, 'parkingOptions'] : CARD).join(',') });
      const d = await withLinks(ask);
      return full ? toDetail(d) : toCard(d);
    },

    'GET /api/photo': async (u) => {
      const name = u.searchParams.get('name') ?? '';
      if (!PHOTO.test(name)) throw new ApiError(400, 'BAD', 'Geçersiz fotoğraf.');
      const d = await google('photo', `/v1/${name}/media?maxWidthPx=1000&skipHttpRedirect=true`);
      return { uri: d.photoUri };
    },
  };
}
