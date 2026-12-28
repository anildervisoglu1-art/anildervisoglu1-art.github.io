/*
 * Türk Tavlası — tavla modelleri
 * Her modelin tahta görseli, taşları ve hane konumları js/boards.js
 * içindedir (tools/build_boards.py üretir). Burada yalnızca adları,
 * önizleme görselleri ve seçicideki renk örnekleri bulunur.
 */
(function (root) {
  'use strict';
  // dice: zar stili (css: body[data-dice]). İlk dört model kullanıcının
  // verdiği görsellerden, sonraki sekizi tools/build_original_boards.py ile
  // yordamsal olarak üretilmiş özgün modellerdir.
  root.TavlaThemes = [
    { id: 'ceviz', name: 'Klasik Ceviz', img: 'img/preview-ceviz.webp', swatch: ['#6e1420', '#2a2a2a'] },
    { id: 'yuzuk', name: 'Yüzüklü Açık Ahşap', img: 'img/preview-yuzuk.webp', swatch: ['#1f3554', '#d9a85e'] },
    { id: 'lacivert', name: 'Lacivert Keçe', img: 'img/preview-lacivert.webp', swatch: ['#1b2138', '#b4541f'] },
    { id: 'yildiz', name: 'Yıldız Kakmalı', img: 'img/preview-yildiz.webp', swatch: ['#a52a1e', '#e2c48c'] },
    { id: 'osmanli', name: 'Osmanlı Sedef', img: 'img/preview-osmanli.webp', dice: 'pearl' },
    { id: 'zumrut', name: 'Zümrüt Keçe', img: 'img/preview-zumrut.webp', dice: 'green' },
    { id: 'gece', name: 'Gece Siyahı', img: 'img/preview-gece.webp', dice: 'gold' },
    { id: 'bordo', name: 'Bordo Deri', img: 'img/preview-bordo.webp', dice: 'bone' },
    { id: 'mermer', name: 'Mermer', img: 'img/preview-mermer.webp', dice: 'marble' },
    { id: 'anadolu', name: 'Anadolu', img: 'img/preview-anadolu.webp', dice: 'red' },
    { id: 'turnuva', name: 'Turnuva', img: 'img/preview-turnuva.webp', dice: 'ivory' },
    { id: 'kahvehane', name: 'Kahvehane', img: 'img/preview-kahvehane.webp', dice: 'bone' },
  ];
})(typeof window !== 'undefined' ? window : globalThis);
