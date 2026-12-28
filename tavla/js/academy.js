/*
 * Türk Tavlası — Tavla Akademisi dersleri
 * ---------------------------------------------------------------
 * Her ders gerçek bir oyun konumudur: taşlar oyuncunun kendi hane
 * numaralarıyla (beyaz: 1–24, 24 en uzak) verilir. Oyuncu beyazla
 * oynar; hamlesi bittiğinde yapay zekâ bütün yasal hamleleri sıralar
 * (TavlaAI.analyze) ve oyuncunun hamlesini en iyisiyle karşılaştırır.
 * "Uzman notu" metinleri, tests/academy.test.js ile yapay zekânın en iyi
 * bulduğu hamleyle tutarlı olduğu denetlenen açıklamalardır.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.TavlaAcademy = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const START = { white: { 24: 2, 13: 5, 8: 3, 6: 5 }, black: { 24: 2, 13: 5, 8: 3, 6: 5 } };

  return [
    {
      id: 'acilis-31', title: 'Açılış: 3-1', dice: [3, 1], spec: START, best: '8/5 6/5',
      task: 'Oyunun ilk zarı 3-1. Bu zarla en değerli haneyi kapatabilir misiniz?',
      note: '8/5 6/5 ile 5. haneyi (altın hane) kapatmak en güçlü açılıştır: rakibin kırık taşının gireceği yerleri azaltır ve ileride kapı kurmanın temelini atar.',
    },
    {
      id: 'acilis-42', title: 'Açılış: 4-2', dice: [4, 2], spec: START, best: '8/4 6/4',
      accept: ['13/9 13/11', '24/20 13/11', '24/22 13/9'],
      task: 'İlk zar 4-2. İç tahtanızda yeni bir kapı yapın.',
      note: '8/4 6/4 ile 4. haneyi kapatmak, 3-1’deki 5. hane kadar olmasa da çok güçlüdür; tek başına açık taş bırakmaz.',
    },
    {
      id: 'acilis-61', title: 'Açılış: 6-1', dice: [6, 1], spec: START, best: '13/7 8/7',
      task: 'İlk zar 6-1. Rakibin arka taşlarının önünü kesin.',
      note: '13/7 8/7 ile 7. haneyi (bar kapısı) kapatırsınız; 6. haneyle birlikte rakibin arka taşlarının önünde iki kapılık bir duvar oluşur.',
    },
    {
      id: 'acilis-65', title: 'Açılış: 6-5 (kaçış)', dice: [6, 5], spec: START, best: '24/18 18/13',
      bad: ['13/8 8/2', '8/2 8/3'],
      badNote: '6-5 ile bir taşı 2. haneye gömmek açılışta açık bir hatadır: arka taş kaçmaz, ileride işe yaramayacak derin bir haneye taş harcanır.',
      task: 'İlk zar 6-5. Arka taşlarınızdan birini güvenliğe taşıyın.',
      note: '24/18 18/13 ile en arkadaki taşlardan biri tek hamlede orta hanedeki (13) yığına kaçar ve orada güvendedir. Geride 24. hanede tek taş kalır; ama rakibin evinin en derinindeki bu taş, onu vurmak rakibe az kazandırdığı için en az riskli açık taştır.',
    },
    {
      id: 'vur-61', title: 'Vur ve kapat: 6-1', dice: [6, 1],
      spec: { white: { 24: 2, 13: 5, 8: 3, 6: 5 }, black: { 24: 1, 18: 1, 13: 5, 8: 3, 6: 5 } }, best: '13/7* 8/7',
      task: 'Rakip bir taşını 7. hanenize açık bıraktı. En iyi hamle nedir?',
      note: '13/7* 8/7 hem rakip taşını kırar hem de vurduğunuz haneyi kapatır: rakip bardan girmeye uğraşırken siz güçlü bir kapı kazanırsınız.',
    },
    {
      id: 'vur-42', title: 'Evde vurmak: 4-2', dice: [4, 2],
      spec: { white: { 24: 2, 13: 5, 8: 3, 6: 5 }, black: { 24: 1, 21: 1, 13: 5, 8: 3, 6: 5 } }, best: '8/4* 6/4',
      task: 'Rakibin bir taşı 4. hanenizde tek başına duruyor.',
      note: '8/4* 6/4 ile vurup aynı anda haneyi kapatırsınız (“vur-kapat”). Yalnızca vurup açık bırakmak, rakibin geri vuruşuna fırsat verir.',
    },
    {
      id: 'bar-43', title: 'Kırık taşı sokmak: 4-3', dice: [4, 3],
      spec: { white: { 24: 1, 13: 5, 8: 3, 6: 5 }, black: { 24: 2, 13: 4, 8: 2, 6: 3, 5: 2, 3: 2 }, bar: [1, 0] },
      best: 'bar/21 24/21',
      task: 'Bir taşınız kırık. Bardan girmek zorunlu; girdikten sonra kalan zarı en iyi nasıl oynarsınız?',
      note: 'bar/21 24/21 ile girdiğiniz taşı arkadaki diğer taşla birleştirip rakibin evinde sağlam bir kapı (çapa) kurarsınız; iki açık taş yerine tek kapı olur.',
    },
    {
      id: 'topla-64', title: 'Güvenli toplama: 6-4', dice: [6, 4],
      spec: { white: { 6: 3, 5: 3, 4: 3, 3: 3, 2: 3 }, black: { 24: 2, 13: 5, 8: 3, 6: 5 } }, best: '6/çık 4/çık',
      task: 'Bütün taşlarınız evde, toplamaya başladınız. 6-4 ile en çok ilerlemeyi yapın.',
      note: 'İki taşı birden toplamak (6/çık 4/çık) en hızlısıdır ve hiç açık taş bırakmaz. Rakibin iki taşı hâlâ evinizin 1. hanesinde beklediği için bu önemlidir: açık bırakılan bir taş vurulabilirdi.',
    },
  ];
});
