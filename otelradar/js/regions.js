// Popüler bölgelerin yaklaşık arama çerçeveleri [güney, batı, kuzey, doğu]. Uygulamanın kendi verisidir.
const R = (name, sub, s, w, n, e, lat, lng) => ({ name, sub, rect: { south: s, west: w, north: n, east: e }, ...(lat && { at: { lat, lng } }) });
export const REGIONS = [
  R('Antalya', 'Merkez', 36.84, 30.58, 36.95, 30.80, 36.8866, 30.7030),
  R('Bodrum', 'Muğla', 36.96, 27.22, 37.16, 27.60),
  R('Belek', 'Antalya', 36.83, 30.96, 36.90, 31.13, 36.8633, 31.0578),
  R('Fethiye', 'Muğla', 36.53, 29.05, 36.68, 29.20),
  R('Alanya', 'Antalya', 36.48, 31.90, 36.62, 32.12),
  R('Marmaris', 'Muğla', 36.76, 28.18, 36.88, 28.34),
  R('Sapanca', 'Sakarya', 40.63, 30.17, 40.73, 30.36),
  R('Kapadokya', 'Nevşehir', 38.56, 34.70, 38.76, 34.95, 38.6421, 34.8296),
  R('Çeşme', 'İzmir', 38.22, 26.25, 38.37, 26.45),
  R('İstanbul', 'Tarihi Yarımada ve Beyoğlu', 40.99, 28.92, 41.08, 29.05, 41.0041, 28.9769),
  R('Lara', 'Antalya', 36.83, 30.74, 36.89, 30.92, 36.8523, 30.7997),
  R('Side', 'Antalya', 36.73, 31.30, 36.85, 31.48, 36.7664, 31.3892),
  R('Kemer', 'Antalya', 36.52, 30.48, 36.68, 30.60),
  R('Kaş', 'Antalya', 36.17, 29.58, 36.24, 29.70),
  R('Datça', 'Muğla', 36.66, 27.60, 36.79, 27.80),
  R('Kuşadası', 'Aydın', 37.78, 27.20, 37.92, 27.32),
  R('Bozcaada', 'Çanakkale', 39.79, 25.96, 39.86, 26.09),
  R('Kartepe', 'Kocaeli', 40.62, 29.98, 40.78, 30.18),
  R('İzmit', 'Kocaeli', 40.72, 29.85, 40.82, 30.02),
  R('Abant', 'Bolu', 40.56, 31.23, 40.66, 31.36, 40.6052, 31.2799),
  R('Uludağ', 'Bursa', 40.07, 29.08, 40.15, 29.24),
  R('Ayder', 'Rize', 40.93, 41.06, 40.98, 41.15, 40.9525, 41.1020),
];
export const PROVINCES = 'Adana,Adıyaman,Afyonkarahisar,Ağrı,Aksaray,Amasya,Ankara,Antalya,Ardahan,Artvin,Aydın,Balıkesir,Bartın,Batman,Bayburt,Bilecik,Bingöl,Bitlis,Bolu,Burdur,Bursa,Çanakkale,Çankırı,Çorum,Denizli,Diyarbakır,Düzce,Edirne,Elazığ,Erzincan,Erzurum,Eskişehir,Gaziantep,Giresun,Gümüşhane,Hakkâri,Hatay,Iğdır,Isparta,İstanbul,İzmir,Kahramanmaraş,Karabük,Karaman,Kars,Kastamonu,Kayseri,Kilis,Kırıkkale,Kırklareli,Kırşehir,Kocaeli,Konya,Kütahya,Malatya,Manisa,Mardin,Mersin,Muğla,Muş,Nevşehir,Niğde,Ordu,Osmaniye,Rize,Sakarya,Samsun,Siirt,Sinop,Sivas,Şanlıurfa,Şırnak,Tekirdağ,Tokat,Trabzon,Tunceli,Uşak,Van,Yalova,Yozgat,Zonguldak'.split(',');
