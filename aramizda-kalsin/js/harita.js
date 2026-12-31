// Haritalar: oda, kapı, eşya ve görev noktaları kare (40 birim) cinsinden yazılır. Eşya: [tür,x,y,en,boy,iş]
// iş: görev adı ya da "!isik" gibi (onarım), "@kamera" "@yoklama" "@acil"
const T=40;
const MAPS=[
{id:'merkez',ad:'Merkez Şube',acik:'20 bölümlü modern banka şubesi.',W:64,H:41,spawn:[30.5,26.6],
 rooms:[
  ['Kasa Dairesi',2,2,11,8,'celik'],['Operasyon',14,2,12,8,'hali1'],['Yazıcı Alanı',27,2,7,8,'karo'],['Toplantı Odası',35,2,11,8,'parke'],['Müdür Odası',47,2,8,8,'hali2'],['Arşiv',56,2,6,8,'beton'],
  ['Koridor',2,11,60,3,'mermer'],['Koridor',14,14,3,25,'mermer'],['Koridor',45,14,3,25,'mermer'],
  ['Sistem Odası',2,15,11,7,'teknik'],['Elektrik Odası',2,23,11,6,'beton'],['Kamera Odası',2,30,11,9,'teknik'],
  ['Gişeler',18,15,26,6,'hali3'],['Sıramatik',38,21,6,4,'karo'],['Bekleme Alanı',18,21,26,9,'mermer2'],
  ['ATM Alanı',18,31,7,8,'celik'],['Banka Girişi',26,31,10,8,'meydan'],['Güvenlik Noktası',37,31,7,8,'teknik'],
  ['Bireysel Bankacılık',49,15,13,7,'hali1'],['Ticari Bankacılık',49,23,13,7,'hali2'],['Dinlenme Odası',49,31,7,8,'parke'],['Çay Ocağı',57,31,5,8,'karo']],
 doors:[[6,10,2,1,'Kasa Dairesi'],[13,5,1,2,'Kasa Dairesi'],[16,10,2,1,'Operasyon'],[22,10,2,1,'Operasyon'],[26,5,1,2,'Yazıcı Alanı'],[30,10,2,1,'Yazıcı Alanı'],[39,10,2,1,'Toplantı Odası'],[46,5,1,2,'Müdür Odası'],[50,10,2,1,'Müdür Odası'],[58,10,2,1,'Arşiv'],
  [21,14,2,1,'Gişeler'],[40,14,2,1,'Gişeler'],[17,17,1,2,'Gişeler'],[17,24,1,3,'Bekleme Alanı'],[44,24,1,3,'Bekleme Alanı'],
  [9,14,2,1,'Sistem Odası'],[13,18,1,2,'Sistem Odası'],[5,22,2,1,'Elektrik Odası'],[13,25,1,2,'Elektrik Odası'],[13,33,1,2,'Kamera Odası'],
  [54,14,2,1,'Bireysel Bankacılık'],[48,17,1,2,'Bireysel Bankacılık'],[57,22,2,1,'Ticari Bankacılık'],[48,26,1,2,'Ticari Bankacılık'],[53,30,2,1,'Dinlenme Odası'],[48,34,1,2,'Dinlenme Odası'],[56,35,1,2,'Çay Ocağı'],[60,30,2,1,'Çay Ocağı'],
  [20,30,2,1,'ATM Alanı'],[17,34,1,2,'ATM Alanı'],[25,34,1,2,'ATM Alanı'],[28,30,6,1],[36,34,1,2,'Güvenlik Noktası'],[40,30,2,1,'Güvenlik Noktası'],[44,34,1,2,'Güvenlik Noktası']],
 items:[['kasakapi',5,2,3,1,'sifre'],['kulce',2,2,2,1],['kulce',9,2,2,1],['panel',12,2,1,1,'!kasa1'],['para',2,5,2,2],['masa',6,6,3,1,'deste'],['sayac',10,6,2,1,'paraSay'],
  ['masa',15,3,3,1,'imza'],['raf',19,2,1,1],['masa',21,3,3,1,'eft'],['masa',15,7,3,1,'hesapac'],['masa',20,7,3,1,'iban'],['bitki',25,9,1,1],
  ['yazici',27,2,2,2,'sikisma'],['yazici',30,2,2,2,'tarama'],['raf',33,2,1,1],['yazici',29,7,2,2,'toner'],
  ['konsol',35,2,2,1,'sozlesme'],['ekran',38,2,5,1],['toplanti',37,5,7,3],['bitki',45,2,1,1],
  ['raf',47,2,2,1,'ozluk'],['koltuk',50,2,3,1],['bitki',54,2,1,1],['masa',49,5,4,2,'kredi'],['raf',56,2,6,1,'tasnif'],['raf',57,5,4,1,'eksik'],['raf',57,7,4,1],
  ['sunucu',2,15,2,2],['sunucu',5,15,2,2],['sunucu',2,19,2,2],['panel',12,15,1,1,'!siber0'],['konsol',7,17,2,1,'ag'],['konsol',9,20,2,1,'!sistem'],
  ['trafo',2,23,2,2],['trafo',8,23,2,2],['sigorta',11,23,1,1,'!isik'],['jenerator',5,26,3,2],
  ['kamera',4,30,4,1,'@kamera'],['konsol',9,30,2,1,'!kamera'],['panel',12,30,1,1,'!siber1'],['masa',5,34,3,1,'kablo'],['koltuk',2,37,3,1],
  ['konsol',24,15,2,1,'mutabakat'],['panel',28,15,1,1,'!kasa0'],['sayac',31,15,2,1,'sahte'],['konsol',36,15,2,1,'gunsonu'],['raf',42,15,2,1],
  ['gise',22,18,6,1,'cekim'],['gise',28,18,6,1,'yipranmis'],['gise',34,18,6,1,'doviz'],
  ['bitki',18,21,1,1],['konsol',24,22,2,1,'yonlendir'],['koltuk',19,24,4,1],['koltuk',19,27,4,1],['acil',29,24,3,2,'@acil'],['koltuk',35,28,4,1],['cam',34,22,1,4],['siramatik',39,21,1,1,'disli'],['siraekran',42,21,2,1,'siramatik'],['bitki',43,29,1,1],
  ['atm',18,31,2,1,'kaset'],['atm',22,31,2,1,'rulo'],['konsol',20,36,2,1,'!atm'],
  ['bitki',26,31,1,1],['bitki',35,31,1,1],['konsol',30,34,2,1,'qr'],['donerkapi',29,38,4,1],
  ['okuyucu',37,31,1,1,'kart'],['masa',42,31,2,1],['tarayici',40,34,2,2,'kimlik'],['cam',38,37,3,1],
  ['masa',50,16,3,1,'aktivasyon'],['masa',57,16,3,1,'randevu'],['cam',54,18,1,3],['masa',50,20,3,1,'cagri'],['bitki',61,21,1,1],
  ['masa',50,24,3,1,'police'],['masa',55,25,4,2,'makbuz'],['santral',60,23,2,1,'!iletisim'],['raf',49,29,2,1],
  ['koltuk',49,31,3,1],['panel',55,31,1,1,'!mobil'],['yuvarlak',51,35,2,2],['bitki',49,38,1,1],
  ['tezgah',57,31,3,1],['tezgah',57,33,2,1],['yuvarlak',59,36,2,2,'mobilonay']],
 vents:[[[2,9],[12,21],[2,28]],[[27,9],[18,15],[18,38]],[[54,9],[61,20],[61,38]],[[12,38],[43,38]],[[35,9],[61,9],[52,29]]],
 cams:[['Batı koridoru',15.5,24],['Bekleme alanı',30.5,23],['Doğu koridoru',46.5,24],['Üst koridor',31,12.5]]},
{id:'kampus',ad:'Genel Müdürlük Kampüsü',acik:'14 bölüm, meydan ve otopark. Kalabalık kadroya göre.',W:73,H:47,spawn:[35.5,24.6],
 rooms:[
  ['Veri Merkezi',2,3,12,9,'teknik'],['Hazine',17,3,14,9,'hali2'],['Yönetim Kurulu',34,3,14,9,'parke'],['Çağrı Merkezi',51,3,19,9,'hali1'],
  ['Koridor',2,13,23,3,'mermer'],['Koridor',46,13,25,3,'mermer'],['Koridor',2,29,23,3,'mermer'],['Koridor',46,29,25,3,'mermer'],['Koridor',12,16,3,13,'mermer'],['Koridor',59,16,3,13,'mermer'],
  ['Güvenlik',2,17,9,11,'teknik'],['Kasa Dairesi',16,17,9,11,'celik'],['Kampüs Meydanı',26,13,19,19,'meydan',1],['Kredi Tahsis',46,17,12,11,'hali3'],['Arşiv',63,17,8,11,'beton'],
  ['Trafo Odası',2,33,10,10,'beton'],['Şube Salonu',14,33,17,12,'mermer2'],['Yemekhane',33,33,14,12,'karo'],['İnsan Kaynakları',49,33,10,12,'parke'],['Otopark',61,33,10,12,'asfalt',1]],
 doors:[[7,12,2,1,'Veri Merkezi'],[23,12,2,1,'Hazine'],[40,12,2,1,'Yönetim Kurulu'],[60,12,2,1,'Çağrı Merkezi'],[31,7,3,2,'Hazine'],[6,16,2,1,'Güvenlik'],[11,21,1,2,'Güvenlik'],[15,21,1,2,'Kasa Dairesi'],[20,28,2,1,'Kasa Dairesi'],
  [25,13,1,3],[45,13,1,3],[25,29,1,3],[45,29,1,3],[45,22,1,2,'Kredi Tahsis'],[51,16,2,1,'Kredi Tahsis'],[51,28,2,1,'Kredi Tahsis'],[62,21,1,2,'Arşiv'],[66,28,2,1,'Arşiv'],
  [5,32,2,1,'Trafo Odası'],[12,38,2,2,'Trafo Odası'],[19,32,3,1,'Şube Salonu'],[27,32,3,1,'Şube Salonu'],[31,38,2,2,'Şube Salonu'],[38,32,3,1,'Yemekhane'],[53,32,2,1,'İnsan Kaynakları'],[59,38,2,2,'İnsan Kaynakları'],[65,32,2,1]],
 items:[['sunucu',3,3,2,2],['sunucu',6,3,2,2],['sunucu',9,3,2,2],['sunucu',3,7,2,2],['sunucu',9,7,2,2],['konsol',6,7,2,1,'ag'],['konsol',6,9,2,1,'!sistem'],['panel',12,3,1,1,'!siber0'],
  ['bitki',17,3,1,1],['ekran',19,3,8,1],['konsol',28,3,2,1,'iban'],['masa',19,6,4,2,'doviz'],['masa',25,6,4,2,'eft'],
  ['yoklama',35,3,2,1,'@yoklama'],['ekran',39,3,4,1],['toplanti',37,6,7,3],['konsol',45,3,2,1,'imza'],['bitki',47,10,1,1],
  ['masa',53,5,3,1,'cagri'],['masa',58,5,3,1,'kablo'],['masa',63,5,3,1,'aktivasyon'],['masa',53,9,3,1],['masa',58,9,3,1],['masa',63,9,3,1,'randevu'],['panel',65,3,1,1,'!mobil'],['santral',67,3,2,1,'!iletisim'],
  ['panel',2,17,1,1,'!siber1'],['kamera',4,17,4,1,'@kamera'],['okuyucu',9,17,1,1,'kart'],['tarayici',5,23,2,2,'kimlik'],['koltuk',2,26,3,1],['konsol',8,20,2,1,'!kamera'],
  ['kasakapi',19,17,3,1,'sifre'],['panel',24,17,1,1,'!kasa0'],['kulce',16,19,2,1],['kulce',23,19,2,1],['konsol',17,24,2,1,'mutabakat'],['masa',21,24,3,1,'sahte'],
  ['atm',28,13,2,1,'kaset'],['atm',42,13,2,1,'rulo'],['konsol',36,13,2,1,'!atm'],['agac',26,17,2,2],['agac',43,17,2,2],['agac',27,26,2,2],['agac',42,26,2,2],['acil',34,21,3,2,'@acil'],['havuz',33,16,5,3],['bank',30,20,1,2],['bank',40,20,1,2],
  ['masa',47,19,3,1,'kredi'],['masa',53,19,3,1,'police'],['raf',46,17,3,1],['bitki',57,17,1,1],['konsol',47,24,2,1,'sozlesme'],['koltuk',53,24,3,1],
  ['raf',64,18,6,1],['raf',64,21,6,1,'tasnif'],['raf',64,24,6,1],
  ['trafo',2,33,2,2],['trafo',8,33,2,2],['sigorta',10,33,1,1,'!isik'],['jenerator',3,38,3,2],
  ['gise',17,36,11,1,'cekim'],['konsol',17,33,2,1,'gunsonu'],['panel',30,33,1,1,'!kasa1'],['masa',24,33,3,1,'yonlendir'],['masa',17,41,3,1,'hesapac'],['koltuk',23,41,4,1],['siramatik',29,41,1,1,'siramatik'],['bitki',14,43,1,1],
  ['tezgah',34,33,4,1],['tezgah',42,33,4,1],['yuvarlak',35,37,2,2,'mobilonay'],['yuvarlak',41,37,2,2],['yuvarlak',37,41,2,2],['yuvarlak',43,41,2,2],
  ['raf',50,33,3,1],['bitki',58,33,1,1],['yazici',50,37,2,2,'tarama'],['masa',54,41,3,1,'eksik'],['okuyucu',56,33,1,1,'ozluk'],
  ['araba',62,34,2,3],['araba',68,34,2,3],['araba',62,40,2,3],['zirhli',67,39,3,4,'zirhli']],
 vents:[[[2,10],[9,27],[10,41]],[[17,11],[47,8]],[[16,27],[30,44],[44,30]],[[51,11],[57,27],[70,27]],[[46,44],[49,44],[61,44]]],
 cams:[['Batı koridoru',13.5,15],['Kampüs Meydanı',35.5,20],['Doğu koridoru',60.5,15],['Şube önü',18,31]]}
];
const FLAT=new Set(['tarayici']); // üstüne basılan eşya
function buildMap(k){ const m=MAPS[k]; if(m.g) return m;
  const {W,H}=m,g=m.g=new Uint8Array(W*H).fill(1),R=m.r=new Int16Array(W*H).fill(-1),D=m.d=new Int16Array(W*H).fill(-1),O=m.o=new Uint8Array(W*H);
  const each=(x,y,w,h,f)=>{ for(let j=y;j<y+h;j++) for(let i=x;i<x+w;i++) f(j*W+i); };
  m.rooms.forEach((r,n)=>each(r[1],r[2],r[3],r[4],t=>{ g[t]=0; if(R[t]<0) R[t]=n; O[t]=r[6]||0; }));
  m.doors.forEach((d,n)=>each(d[0],d[1],d[2],d[3],t=>{ g[t]=0; if(d[4]){ D[t]=n; R[t]=m.rooms.findIndex(r=>r[0]===d[4]); } else R[t]=m.rooms.findIndex(r=>r[0]==='Koridor'); }));
  m.st=[];
  m.items.forEach(q=>{ const [k,x,y,w,h,i]=q; if(!FLAT.has(k)) each(x,y,w,h,t=>g[t]=2); if(i){ const flat=FLAT.has(k); m.st.push({i,x:(x+w/2)*T,y:flat?(y+h/2)*T:(y+h)*T+16,q}); } });
  m.st.forEach((s,n)=>{ s.n=n; s.room=m.r[(s.y/T|0)*W+(s.x/T|0)]; }); m.v=[]; m.vents.forEach((a,n)=>a.forEach(([x,y])=>m.v.push({g:n,x:(x+.5)*T,y:(y+.5)*T}))); m.v.forEach((v,n)=>v.n=n);
  m.roomName=(x,y)=>{ const r=R[(y/T|0)*W+(x/T|0)]; return r<0?'Koridor':m.rooms[r][0]; };
  m.sp=[m.spawn[0]*T,m.spawn[1]*T]; m.named=m.rooms.filter(r=>r[0]!=='Koridor');
  return m; }
if(typeof module!=='undefined') module.exports={T,MAPS,buildMap};
