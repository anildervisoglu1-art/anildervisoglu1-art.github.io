// Kadro ve çizim tekniği "Kafa Kafaya" oyunundan birebir alındı; banka kıyafetleri bu oyun için çizildi.
const PLAYERS=[
 {id:'burakcan',name:'BURAKCAN',nick:'Atom Karınca',col:'#ffc425',col2:'#8a5200'},
 {id:'zubeyir',name:'ZÜBEYİR',nick:'Dalgın Maestro',col:'#2f8dff',col2:'#0a2f7a'},
 {id:'taha',name:'TAHA',nick:'Dizel Panzer',col:'#ff3b2b',col2:'#7a0f08'},
 {id:'kerem',name:'KEREM',nick:'Yarım Depo',col:'#b04dff',col2:'#43107a'},
 {id:'burak',name:'BURAK',nick:'Turbo Ferrari',col:'#f2f5fb',col2:'#59657d'},
 {id:'cihad',name:'CİHAD',nick:'Dozer',col:'#35d83f',col2:'#0b5a16'},
 {id:'omer',name:'ÖMER',nick:'Beton Mikseri',col:'#7d8796',col2:'#39424f'},
 {id:'anil',name:'ANIL',nick:'Sadık Asker',col:'#ff8a1c',col2:'#7a3d00'},
 {id:'bilal',name:'BİLAL',nick:'Hedefsiz Füze',col:'#22d3ff',col2:'#0b4a78'},
 {id:'arda',name:'ARDA',nick:'Emekli Maestro',col:'#ff6ec7',col2:'#7a1457'},
];
// Eski telefonlar: yuvarlak köşeli kutu desteği yoksa ekle
if(typeof CanvasRenderingContext2D!=='undefined') for(const C of [CanvasRenderingContext2D,window.Path2D]) if(C&&!C.prototype.roundRect) C.prototype.roundRect=function(x,y,w,h,r){ r=Math.max(0,Math.min(Array.isArray(r)?r[0]:r||0,Math.abs(w)/2,Math.abs(h)/2)); this.moveTo(x+r,y); this.arcTo(x+w,y,x+w,y+h,r); this.arcTo(x+w,y+h,x,y+h,r); this.arcTo(x,y+h,x,y,r); this.arcTo(x,y,x+w,y,r); this.closePath(); };
const INK='#170d1c';
const mix=(a,b,t)=>{ const h=x=>[1,3,5].map(i=>parseInt(x.slice(i,i+2),16)), p=h(a),q=h(b); return '#'+p.map((v,i)=>Math.round(v+(q[i]-v)*t).toString(16).padStart(2,'0')).join(''); };
const dk=(c,t)=>mix(c,'#1a0b20',t), lt=(c,t)=>mix(c,'#ffffff',t);

const FACE='M-60,-34 C-62,-92 62,-98 68,-34 C71,-12 71,8 67,26 C62,56 42,88 12,90 C-18,90 -46,66 -56,30 Z';
const HEADS={
  // Kadro fotoğraflarına bakılarak çizildi. wide: yüz eni, long: yüz boyu, front: saç, fade: kısa yanlar, sakal: [tür, renk], bt: kaş kalınlığı
  burakcan:{ kare:1, skin:'#efc49a', hair:'#33231b', eye:'#4a3018', brow:'#241712', bt:1.25, nose:1.24, ear:.95, wide:.97, long:1.03, sakal:['dolgun','#2c1d16'], fade:1,
    front:'M66,-45 C80,-70 74,-103 47,-114 C16,-124 -24,-118 -46,-99 C-67,-80 -71,-42 -63,-12 L-52,-4 C-50,-24 -46,-40 -34,-55 C-10,-70 22,-74 44,-67 C54,-63 61,-57 66,-45Z',
    lines:['M58,-60 C54,-86 30,-102 -6,-102','M40,-68 C28,-90 0,-98 -32,-90','M18,-71 C2,-86 -22,-88 -46,-74','M-4,-68 C-20,-76 -38,-72 -54,-54'] },
  zubeyir:{ kare:1, skin:'#efb796', hair:'#35241d', eye:'#5a4632', brow:'#33221b', bt:.95, nose:1.1, eyes:.94, wide:1, long:1.02, jawW:1, sakal:['kirli','#6d5546'], fade:1, gulus:1,
    front:'M66,-46 C76,-66 76,-92 62,-106 C50,-116 34,-108 22,-114 C4,-120 -20,-116 -40,-101 C-66,-84 -71,-46 -63,-12 L-53,-6 C-50,-24 -46,-40 -36,-52 C-16,-64 14,-66 36,-65 C50,-63 60,-57 66,-46Z',
    lines:['M60,-64 C62,-84 52,-98 38,-104','M42,-66 C42,-84 28,-98 10,-106','M20,-66 C16,-84 -2,-96 -22,-100','M-4,-64 C-12,-78 -28,-84 -46,-78'] },
  taha:{ skin:'#f3bfa3', hair:'#241918', eye:'#4a3220', brow:'#1e1413', bt:1.25, nose:1.14, eyes:.94, wide:.99, long:1.02, sakal:['golgeli','#5a3f33'], gulus:1,
    front:'M69,-38 C78,-52 78,-70 68,-80 C70,-94 56,-104 44,-102 C36,-114 18,-114 8,-106 C-4,-116 -22,-112 -28,-102 C-42,-106 -56,-96 -56,-84 C-70,-78 -76,-62 -70,-50 C-78,-38 -74,-20 -66,-8 L-56,10 L-46,4 C-50,-14 -48,-30 -40,-42 C-30,-50 -20,-48 -12,-54 C0,-50 10,-58 20,-54 C32,-60 42,-52 50,-54 C60,-52 66,-46 69,-38Z',
    lines:['M54,-68 C48,-80 38,-84 28,-80','M22,-70 C12,-82 0,-84 -8,-76','M-16,-68 C-26,-78 -38,-76 -44,-66','M44,-90 C34,-96 24,-96 16,-90','M-6,-92 C-16,-98 -28,-94 -32,-88','M-52,-54 C-60,-48 -62,-38 -58,-28'] },
  kerem:{ skin:'#efc3a4', hair:'#1f191c', eye:'#3f2d20', brow:'#17110f', bt:1.1, gulus:1, nose:1.08, eyes:1, lid:.17, wide:1.02, long:.99, sakal:['duzgun','#43322e'], fade:1,
    front:'M67,-44 C75,-66 72,-92 50,-102 C28,-111 -12,-111 -36,-99 C-64,-84 -72,-48 -65,-12 L-55,6 L-46,2 C-48,-18 -46,-34 -37,-49 C-28,-62 -16,-68 -4,-66 C12,-62 30,-64 44,-68 C56,-66 63,-56 67,-44Z',
    lines:['M58,-66 C50,-84 28,-94 2,-92','M38,-70 C24,-84 -2,-88 -26,-80','M12,-68 C-4,-80 -28,-78 -46,-62'] },
  burak:{ skin:'#e2a073', hair:'#4a3426', eye:'#3f2a18', brow:'#33211a', bt:1.05, nose:1.14, ear:1.2, wide:.96, long:1.04, sakal:['kisa','#3d2a20'], fade:1, gulus:1,
front:'M66,-45 C76,-58 79,-76 70,-87 C71,-98 60,-105 51,-101 C46,-113 32,-116 25,-107 C16,-118 0,-117 -5,-108 C-16,-115 -32,-110 -35,-100 C-60,-90 -71,-48 -63,-12 L-53,-6 C-50,-26 -46,-40 -36,-52 C-28,-60 -18,-58 -10,-65 C2,-60 12,-68 22,-64 C34,-70 42,-62 50,-63 C58,-58 63,-53 66,-45Z',
    lines:['M54,-68 C54,-80 48,-88 40,-94','M32,-68 C32,-82 24,-92 14,-98','M8,-66 C6,-80 -4,-90 -14,-94','M-18,-62 C-24,-74 -34,-80 -44,-78'] },
  cihad:{ glass:['yuv','#2b2f3a',5], skin:'#edc2a2', hair:'#3a2c26', eye:'#4d3a28', brow:'#2c1f1a', bt:1.1, duz:1, nose:1.08, lid:.24, wide:.98, long:1.03, sakal:['ince','#4a372d'],
front:'M67,-42 C73,-38 80,-40 84,-34 C88,-62 78,-100 44,-111 C10,-121 -38,-116 -62,-90 C-80,-68 -80,-42 -74,-22 C-74,-14 -80,-10 -84,-2 C-74,2 -62,-2 -57,-8 C-50,-16 -49,-26 -45,-34 C-38,-52 -20,-66 10,-71 C38,-75 58,-64 67,-42Z',
    lines:['M62,-58 C56,-88 26,-104 -12,-100','M46,-69 C30,-90 -4,-98 -40,-86','M26,-72 C4,-86 -30,-84 -56,-62','M4,-70 C-20,-76 -46,-62 -62,-34','M-22,-60 C-40,-52 -52,-34 -60,-12'] },
  omer:{ glass:['yuv','#e8c15a',3.5], skin:'#dba27c', hair:'#17121a', eye:'#2e1d12', brow:'#120c0d', bt:1.35, nose:1.2, ear:1.18, wide:.9, long:1.07, sakal:['biyik','#3a2620'], fade:1, gulus:1,
    front:'M66,-44 C78,-52 86,-70 78,-84 C84,-98 68,-112 54,-108 C44,-122 20,-124 8,-114 C-8,-124 -34,-118 -42,-104 C-60,-102 -70,-84 -66,-70 C-72,-50 -68,-28 -62,-10 L-52,-2 C-50,-22 -47,-36 -38,-48 C-30,-58 -18,-54 -8,-62 C4,-56 12,-66 24,-60 C36,-66 48,-56 54,-58 C60,-54 64,-50 66,-44Z',
    lines:['M64,-66 C66,-82 54,-96 40,-98','M44,-66 C46,-84 30,-98 14,-100','M22,-68 C22,-86 2,-100 -18,-100','M0,-68 C-4,-84 -22,-92 -40,-86','M-24,-62 C-34,-72 -46,-70 -56,-60'] },
  anil:{ glass:['kare','#2b2f3a',5], skin:'#dea37b', hair:'#1b1516', eye:'#4a2f1a', brow:'#1a1212', bt:1.15, kemer:1, nose:1.12, ear:1.12, eyes:1.04, wide:.99, long:1.02, golge:'#8a6a58', gulus:1, gamze:1, dudak:'#b0604f',
    front:'M66,-46 C78,-58 80,-78 70,-90 C70,-103 57,-109 48,-103 C42,-118 26,-119 18,-109 C8,-121 -10,-119 -14,-107 C-26,-114 -42,-107 -43,-95 C-66,-84 -73,-46 -65,-12 L-55,4 L-46,0 C-49,-20 -47,-38 -38,-53 C-30,-65 -18,-63 -9,-72 C2,-66 12,-76 22,-71 C34,-77 43,-68 51,-67 C59,-61 63,-55 66,-46Z',
    lines:['M54,-68 C54,-80 48,-88 40,-94','M32,-68 C32,-82 24,-92 14,-98','M8,-66 C6,-80 -4,-90 -14,-94','M-18,-62 C-24,-74 -34,-80 -44,-78'] },
  bilal:{ skin:'#f3c3a4', hair:'#4b3024', eye:'#57402a', brow:'#3b261d', bt:.95, nose:1.06, eyes:.95, lid:.2, wide:.98, long:1, gulus:2, dudak:'#c9716a', yanak:1,
    front:'M70,-34 C82,-44 88,-62 78,-74 C86,-90 72,-108 56,-104 C48,-120 24,-122 14,-112 C2,-124 -24,-120 -32,-108 C-48,-114 -66,-100 -64,-86 C-80,-80 -84,-60 -74,-48 C-82,-34 -76,-16 -66,-8 L-55,6 L-46,0 C-50,-12 -48,-22 -42,-30 C-36,-22 -26,-22 -20,-32 C-14,-24 -2,-24 2,-36 C10,-28 22,-30 24,-42 C32,-34 42,-36 44,-46 C52,-42 62,-40 70,-34Z',
    lines:['M64,-62 C58,-78 42,-80 36,-68 C32,-58 40,-50 48,-54','M30,-62 C26,-82 6,-84 0,-70 C-4,-58 6,-48 14,-52','M-8,-58 C-12,-78 -34,-78 -38,-62 C-40,-50 -30,-42 -22,-46','M52,-92 C40,-102 26,-98 22,-88','M10,-96 C-2,-106 -18,-102 -20,-90','M-34,-94 C-48,-96 -56,-86 -52,-76','M-50,-52 C-62,-54 -68,-42 -62,-32'] },
  arda:{ glass:['yuv','#d9dde6',3.5], yuz:'M-59,-34 C-61,-92 62,-98 68,-34 C71,-12 71,8 68,26 C66,46 60,62 48,74 C40,83 28,86 13,86 C-6,85 -24,76 -37,62 C-48,50 -54,40 -57,28 Z', skin:'#f3cbb2', hair:'#6b4a36', eye:'#7a93a0', brow:'#6a4835', bt:.95, kemer:1, nose:1.04, ear:1, wide:1, long:.97, elmacik:1, gulus:1, sakal:['tuy','#a9795a'], fade:1, dudak:'#c98276',
    front:'M67,-46 C73,-66 70,-92 52,-101 C34,-111 -6,-112 -32,-101 C-62,-88 -71,-52 -64,-14 L-54,2 L-46,-2 C-48,-20 -46,-36 -36,-52 C-28,-62 -10,-66 8,-68 C26,-70 46,-68 56,-61 C62,-57 65,-52 67,-46Z',
    lines:['M58,-66 C46,-84 24,-92 0,-88','M40,-69 C26,-82 2,-86 -20,-76'], kisa:1 },
};

function P(c,d,fill,stroke,w=6){ const p=new Path2D(d); if(fill){c.fillStyle=fill;c.fill(p);} if(stroke){c.strokeStyle=stroke;c.lineWidth=w;c.stroke(p);} return p; }
function vgrad(c,y0,y1,a,b){ const g=c.createLinearGradient(0,y0,0,y1); g.addColorStop(0,a); g.addColorStop(1,b); return g; }
// kıl dokusu: kısa çizgiler, her karakterde hep aynı yerde
function kil(c,n,x0,x1,y0,y1,col,w,l,eg=.2){ let s=7; const r=()=>(s=s*16807%2147483647)/2147483647; c.strokeStyle=col; c.lineWidth=w; c.beginPath(); for(let i=0;i<n;i++){ const x=x0+r()*(x1-x0),y=y0+r()*(y1-y0),k=l*(.6+r()*.7),a=eg+(r()-.5)*.7; c.moveTo(x,y); c.lineTo(x+Math.sin(a)*k,y+Math.cos(a)*k); } c.stroke(); }
// Sakal: yanaktan çeneye, dudağın çevresinden bıyığa. Dudak altı açık kalır
const SAKAL_D='M-62,-2 C-52,10 -46,26 -30,35 C-18,42 -8,42 0,37 C6,31 16,29 25,31 C34,27 44,28 50,33 C56,36 64,28 72,8 L76,100 L-64,100Z';
const SAKAL_I='M-62,0 C-54,20 -46,42 -26,56 C-14,62 -8,54 -2,42 C4,33 16,30 25,32 C34,28 46,30 53,38 C58,50 64,44 74,20 L76,100 L-64,100Z';
const BIYIK='M-4,46 C0,35 12,30 25,32 C36,29 48,32 54,41 C44,38 36,37 27,38 C16,38 6,40 -4,46Z', TOP='M2,60 C10,68 40,68 52,56 C58,70 50,92 24,94 C-2,92 -8,74 2,60Z';

const FACE_K='M-60,-34 C-62,-92 62,-98 68,-34 C71,-12 71,10 68,34 C65,66 46,91 14,92 C-20,92 -50,74 -57,34 Z';
function drawHead(c,def,ex){ // ex: n normal, g diş sıkma, h sevinç, s sersem
  const h=HEADS[def.id], skin=h.skin, sh=dk(skin,.17), sh2=dk(skin,.34), [st,sc]=h.sakal||[];
  c.save(); c.lineJoin='round'; c.lineCap='round'; c.scale(h.wide||1,h.long||1);
  const hair=vgrad(c,-118,50,lt(h.hair,.17),dk(h.hair,.3));
  // kulak
  const er=h.ear||1; c.save(); c.translate(-54,6); c.scale(er,er); c.beginPath(); c.ellipse(-4,0,14,21,-.15,0,7); c.fillStyle=vgrad(c,-20,20,skin,sh); c.fill(); c.lineWidth=6/er; c.strokeStyle=INK; c.stroke(); c.beginPath(); c.ellipse(-3,1,7,12,-.15,.5,5); c.lineWidth=3.6; c.strokeStyle=sh2; c.stroke(); c.restore();
  // yüz
  const face=new Path2D(h.yuz||(h.kare?FACE_K:FACE)); c.fillStyle=skin; c.fill(face); c.save(); c.clip(face);
  let g=c.createRadialGradient(36,-30,8,12,0,116); g.addColorStop(0,lt(skin,.3)); g.addColorStop(.5,skin); g.addColorStop(1,dk(skin,.28)); c.fillStyle=g; c.fillRect(-110,-110,220,220);
  P(c,'M-60,-30 C-46,20 -32,66 20,92 L-70,100 Z',sh+'80');
  c.fillStyle=h.yanak?'#ff5a4a3a':'#ff6a4a26'; c.beginPath(); c.ellipse(-10,27,18,12,0,0,7); c.fill(); c.beginPath(); c.ellipse(60,25,9,11,0,0,7); c.fill();
  if(h.golge){ c.globalAlpha=.28; P(c,SAKAL_I,h.golge); c.globalAlpha=1; }
  if(st==='dolgun'){ P(c,SAKAL_D,vgrad(c,0,92,lt(sc,.1),dk(sc,.35))); c.save(); c.clip(new Path2D(SAKAL_D)); kil(c,170,-60,72,8,92,lt(sc,.13),1.8,8); c.restore(); }
  else if(st==='kisa'){ c.globalAlpha=.9; P(c,SAKAL_I,vgrad(c,0,92,lt(sc,.16),sc)); c.globalAlpha=1; c.save(); c.clip(new Path2D(SAKAL_I)); kil(c,170,-60,72,8,92,lt(sc,.17),1.6,6); c.restore(); }
  else if(st==='ince'){ const d='M-62,0 C-56,28 -44,54 -20,70 C-8,76 -4,64 2,58 C12,66 40,66 52,54 C58,62 66,44 74,22 L76,100 L-64,100Z'; c.globalAlpha=.85; P(c,d,vgrad(c,0,92,lt(sc,.14),sc)); P(c,BIYIK,sc); c.globalAlpha=1; c.save(); c.clip(new Path2D(d)); kil(c,120,-60,72,20,92,lt(sc,.15),1.6,6); c.restore(); }
  else if(st==='kirli'){ c.globalAlpha=.5; P(c,SAKAL_I,sc); P(c,BIYIK,sc); c.globalAlpha=.55; c.save(); c.clip(new Path2D(SAKAL_I)); kil(c,260,-60,72,2,92,dk(sc,.12),1.7,3.5); c.restore(); c.globalAlpha=1; }
  else if(st==='hafif'){ const d='M-62,2 C-56,28 -44,50 -24,63 C-10,70 -4,60 2,54 C12,62 40,62 52,50 C58,60 66,44 74,22 L76,100 L-64,100Z'; c.globalAlpha=.5; P(c,d,sc); c.globalAlpha=.62; P(c,BIYIK,sc); c.globalAlpha=.5; c.save(); c.clip(new Path2D(d)); kil(c,240,-60,72,8,92,dk(sc,.2),1.6,4); c.restore(); c.globalAlpha=1; }
  else if(st==='duzgun'){ const d='M-62,-2 C-55,22 -45,42 -27,54 C-15,61 -6,56 0,49 C3,60 14,65 27,64 C40,63 50,57 54,46 C60,50 66,38 73,18 L76,100 L-64,100Z'; c.globalAlpha=.74; P(c,d,vgrad(c,0,92,lt(sc,.12),sc)); P(c,BIYIK,sc); c.globalAlpha=1; }
  else if(st==='golgeli'){ c.globalAlpha=.2; P(c,SAKAL_I,sc); c.globalAlpha=.6; P(c,BIYIK,sc); c.globalAlpha=1; }
  else if(st==='top'){ c.globalAlpha=.2; P(c,SAKAL_I,sc); c.globalAlpha=.72; P(c,BIYIK,sc); P(c,TOP,vgrad(c,56,94,lt(sc,.1),sc)); c.globalAlpha=.8; c.save(); c.clip(new Path2D(TOP)); kil(c,70,-6,56,56,92,dk(sc,.2),1.6,5); c.restore(); c.globalAlpha=1; }
  else if(st==='biyik'){ c.globalAlpha=.16; P(c,SAKAL_I,sc); c.globalAlpha=.9; P(c,BIYIK,sc); c.globalAlpha=.45; P(c,'M16,68 C24,72 36,72 42,66 C44,80 36,90 26,90 C16,90 12,80 16,68Z',sc); c.globalAlpha=1; }
  else if(st==='tuy'){ c.globalAlpha=.42; P(c,BIYIK,sc); c.globalAlpha=.3; P(c,'M18,70 C26,73 36,72 42,68 C42,80 34,88 27,88 C20,88 16,80 18,70Z',sc); c.globalAlpha=1; }
  if(h.fade){ const f='M-66,-62 C-70,-24 -66,2 -58,16 L-45,10 C-48,-10 -46,-32 -34,-56Z'; c.globalAlpha=.8; P(c,f,vgrad(c,-60,16,h.hair,h.hair+'88')); c.globalAlpha=1; }
  c.restore(); c.lineWidth=7; c.strokeStyle=INK; c.stroke(face);
  if(h.elmacik){ c.save(); c.clip(face); P(c,'M-50,22 C-34,34 -22,48 -14,70 C-28,62 -44,46 -52,30Z',sh2+'55'); c.restore(); }
  mouth(c,h,ex,skin);
  if(h.gamze&&ex!=='h'){ const g2=c.createRadialGradient(27,75,0,27,75,7); g2.addColorStop(0,dk(skin,.42)); g2.addColorStop(1,dk(skin,.42)+'00'); c.fillStyle=g2; c.beginPath(); c.ellipse(27,75,3.4,6.5,0,0,7); c.fill(); }
  // gözler
  const ez=h.eyes||1, sok=ex==='k'||ex==='l',lid=ex==='h'||sok?0:(h.lid??.14);
  for(const [x,y,r] of [[2,-6,17],[46,-6,14]]){
    c.save(); c.translate(x,y);
    if(ex==='s'){ c.lineWidth=6; c.strokeStyle=INK; c.beginPath(); c.moveTo(-9,-9); c.lineTo(9,9); c.moveTo(9,-9); c.lineTo(-9,9); c.stroke(); c.restore(); continue; }
    if(ex==='h'){ c.lineWidth=7; c.strokeStyle=INK; c.beginPath(); c.arc(0,6,r*.8,Math.PI*1.08,Math.PI*1.92); c.stroke(); c.restore(); continue; }
    c.scale(ez,ez); const e=new Path2D(); e.ellipse(0,sok?-2:0,sok?r*1.16:r,r*(ex==='g'?.62:sok?1.22:.78),0,0,7); c.fillStyle='#fff'; c.fill(e); c.save(); c.clip(e);
    c.fillStyle='#b9c6dd88'; c.fillRect(-30,-22,60,12);
    const ix=4; c.fillStyle=h.eye; c.beginPath(); c.arc(sok?-1:ix,1,r*(sok?.4:.6),0,7); c.fill(); c.lineWidth=2.5; c.strokeStyle=dk(h.eye,.6); c.stroke(); c.fillStyle='#0c0710'; c.beginPath(); c.arc(sok?-1:ix+1,1,r*(sok?.2:.31),0,7); c.fill(); c.fillStyle='#fff'; c.beginPath(); c.arc(ix+4,-4,r*.18,0,7); c.fill();
    if(lid){ c.fillStyle=sh; c.fillRect(-30,-30,60,30-r*.78+r*1.56*lid); c.fillStyle=INK; c.fillRect(-30,-r*.78+r*1.56*lid-2,60,4.5); }
    c.restore(); c.lineWidth=4.6/ez; c.strokeStyle=INK; c.stroke(e); c.restore();
  }
  // burun
  { const n=h.nose; c.save(); c.translate(31,5); c.scale(n,n); P(c,'M2,-15 C6,0 14,8 13,16 C10,24 -6,23 -9,16 C-10,11 -6,9 -3,10',lt(skin,.1)); P(c,'M4,-13 C7,0 15,8 13,16 C10,24 -6,23 -9,16',null,INK,4.4); c.fillStyle='#ffffff66'; c.beginPath(); c.ellipse(5,8,3,5,0,0,7); c.fill(); c.restore(); }
  // kaşlar: sakinken fotoğraftaki gibi, vururken çatık
  const br=h.brow, t=(h.bt||1); const kas=(a,b,w)=>{ c.fillStyle=br; for(const [x0,y0,cx,cy,x1,y1] of [a,b]){ const k=w*t; c.beginPath(); c.moveTo(x0,y0); c.quadraticCurveTo(cx,cy-k*.5,x1,y1-k*.2); c.lineTo(x1,y1+k*.35); c.quadraticCurveTo(cx,cy+k*.62,x0,y0+k*.3); c.closePath(); c.fill(); c.lineWidth=2.6; c.strokeStyle=dk(br,.35); c.stroke(); } };
  if(ex==='h') kas([-22,-28,-2,-46,22,-32],[34,-32,48,-46,64,-28],10);
  else if(ex==='s') kas([-22,-20,-4,-36,20,-34],[34,-34,48,-34,62,-18],10);
  else if(sok) kas([-25,-36,-2,-58,23,-42],[34,-42,49,-58,65,-37],10);
  else if(ex==='g') kas([-27,-32,0,-36,25,-14],[34,-13,48,-32,67,-31],11);
  else if(h.duz) kas([-25,-25,0,-35,23,-28],[34,-28,48,-34,65,-25],11.5);
  else if(h.kemer) kas([-26,-22,-3,-44,23,-30],[34,-30,49,-42,65,-22],10.5);
  else kas([-26,-24,-2,-41,23,-28],[34,-28,49,-40,65,-24],11);
  // gözlük: sapı saçın altında kalır, camı hafif parlar
  if(h.glass){ const [k,col,w]=h.glass; const L=k==='yuv'?[[1,-4,24,22],[48,-4,17,20]]:[[0,-4,26,18],[49,-4,18,17]], q=new Path2D();
    for(const [x,y,a,b] of L){ const e=new Path2D(); if(k==='yuv') e.ellipse(x,y,a,b,0,0,7); else e.roundRect(x-a,y-b,a*2,b*2,8); c.fillStyle='#dff3ff2e'; c.fill(e); c.save(); c.clip(e); c.strokeStyle='#ffffff8c'; c.lineWidth=4; c.beginPath(); c.moveTo(x-a*.75,y+b*.1); c.lineTo(x-a*.15,y-b*.85); c.stroke(); c.restore(); q.addPath(e); }
    q.addPath(new Path2D('M25,-8 C28,-12 30,-11 '+(k==='yuv'?31:31)+',-7 M-'+(k==='yuv'?23:26)+',-7 L-56,-10')); c.lineWidth=w+4.5; c.strokeStyle=INK; c.stroke(q); c.lineWidth=w; c.strokeStyle=col; c.stroke(q); }
  // saç
  { const p=P(c,h.front,hair,INK,7); c.save(); c.clip(p); if(h.kisa){ kil(c,300,-70,68,-100,0,lt(h.hair,.15),1.7,6,.5); }
    c.strokeStyle=lt(h.hair,.34); c.globalAlpha=.4; c.lineWidth=10; c.beginPath(); c.arc(8,-22,72,Math.PI*1.22,Math.PI*1.66); c.stroke(); c.globalAlpha=1; for(const l of h.lines){ const q=new Path2D(l); c.strokeStyle=dk(h.hair,.55); c.lineWidth=4; c.stroke(q); c.save(); c.translate(-2,-4); c.strokeStyle=lt(h.hair,.26); c.lineWidth=2.4; c.stroke(q); c.restore(); } c.restore(); }
  c.restore();
}
function mouth(c,h,ex,skin){
  const lip=h.dudak||'#b5655a';
  c.save(); c.translate(0,2);
  if(ex==='h'){ const p=P(c,'M-2,40 C14,48 40,46 56,38 C56,62 40,76 24,75 C10,74 0,60 -2,40Z','#5b0f1c',INK,5); c.save(); c.clip(p); c.fillStyle='#fff'; c.fillRect(-10,34,80,17); c.fillStyle='#f0607a'; c.beginPath(); c.ellipse(26,76,18,11,0,0,7); c.fill(); c.restore(); }
  else if(ex==='s'){ P(c,'M4,56 C12,46 20,62 28,52 C36,44 42,58 50,50',null,INK,6); }
  else if(ex==='k'||ex==='l'){ const b=ex==='k'?1:.55; c.fillStyle='#5b0f1c'; c.strokeStyle=INK; c.lineWidth=5; c.beginPath(); c.ellipse(28,56,14+2*b,18*b,0,0,7); c.fill(); c.stroke(); c.save(); c.clip(); c.fillStyle='#f0607a'; c.beginPath(); c.ellipse(28,56+16*b,11,8*b,0,0,7); c.fill(); c.fillStyle='#fff'; c.fillRect(12,56-19*b,32,7*b); c.restore(); }
  else if(ex==='g'){ const p=P(c,'M-2,46 C10,38 42,36 55,42 C60,52 56,64 48,66 C34,70 14,70 4,66 C-4,62 -6,54 -2,46Z','#fff',INK,5.5); c.save(); c.clip(p); c.strokeStyle='#9aa3b8'; c.lineWidth=3; for(let x=6;x<56;x+=10){ c.beginPath(); c.moveTo(x,34); c.lineTo(x,72); c.stroke(); } c.beginPath(); c.moveTo(-8,54); c.lineTo(62,53); c.stroke(); c.restore(); }
  else { const y=h.gulus===2?6:h.gulus?4:1, m=`M4,${49-y*.4} C16,${49+y} 38,${48+y} 52,${46-y*.6}`; P(c,`M6,${49-y*.3} C14,45 22,44 28,46 C34,43 44,43 50,${46-y*.4} C44,${57+y} 16,${59+y} 6,${49-y*.3}Z`,lip); P(c,m,null,INK,4.6); if(h.gulus) P(c,`M52,${41-y*.5} C56,${44-y*.5} 57,${47-y*.5} 55,${50-y*.5}`,null,INK,3.4); }
  c.restore();
}

// Kıyafetler: t takim / gomlek / bogazli / kazak
const KIYAFET={ anil:{t:'takim',c:'#23232b',g:'#ffffff',k:'#111118'}, zubeyir:{t:'gomlek',c:'#24242c'}, cihad:{t:'takim',c:'#4a4d57',g:'#ffffff',k:'#2b2d35'}, burakcan:{t:'gomlek',c:'#f2f5fa'}, taha:{t:'gomlek',c:'#1f2a4a'}, burak:{t:'takim',c:'#5a5c74',g:'#f6cfae',k:null}, arda:{t:'gomlek',c:'#e3e8f7',k:'#2f3345'}, omer:{t:'bogazli',c:'#20222b',g:'#6b7079'}, bilal:{t:'kazak',c:'#c9a06c'}, kerem:{t:'takim',c:'#26406e',g:'#ffffff',k:'#7c2236'} };

function srnd(seed){ return ()=>{ seed=(seed*16807)%2147483647; return (seed-1)/2147483646; }; }
const sprites={};
// Şapkalı kafanın kutusu 58 birim daha yüksektir; scene.js ve ui.js boyu resimden okur
const HAT_UP=58;
function headSprite(def,ex,hat=0){
  const k=def.id+ex+(hat?'h'+hat:''); if(sprites[k]) return sprites[k];
  const u=440/264,cv=document.createElement('canvas'); cv.width=440; cv.height=Math.round((264+(hat?HAT_UP:0))*u); const c=cv.getContext('2d'); c.scale(u,u); c.translate(132,132+8+(hat?HAT_UP:0));
  c.save(); if(hat&&!HAT_OPEN.has(hat)){ c.beginPath(); c.moveTo(-140,-34); c.lineTo(-76,-44); c.lineTo(84,-66); c.lineTo(140,-66); c.lineTo(140,140); c.lineTo(-140,140); c.clip(); } // saç şapkanın altında kalır
  if(def.img&&def._im){ const R=88; c.beginPath(); c.arc(0,0,R,0,7); c.lineWidth=8; c.strokeStyle=INK; c.stroke(); c.save(); c.clip(); c.drawImage(def._im,-R,-R,2*R,2*R); c.restore(); }
  else drawHead(c,def,ex);
  c.restore(); if(hat) drawHat(c,hat,def);
  return sprites[k]=cv;
}
const HAT_OPEN=new Set([7,10]); // taç ve parti külahı saçı kapatmaz
function drawHat(c,k,def){
  c.save(); c.lineJoin=c.lineCap='round'; c.translate(2,-52); c.rotate(-.11); const L=(d,col,w=4)=>P(c,d,null,col,w), D='M-84,6 C-90,-70 -44,-92 4,-92 C54,-92 90,-66 84,4 C40,-8 -40,-8 -84,6Z'; // D: başı saran kubbe
  const dome=(a,b)=>{ const p=P(c,D,vgrad(c,-92,8,a,b),INK,7); c.save(); c.clip(p); c.strokeStyle='#ffffff55'; c.lineWidth=9; c.beginPath(); c.arc(0,-10,68,3.6,4.5); c.stroke(); c.restore(); return p; };
  if(k===1){ dome(lt(def.col,.12),dk(def.col,.25)); L('M2,-92 C16,-60 18,-30 14,-6',dk(def.col,.4)); L('M2,-92 C-40,-70 -48,-36 -46,-5',dk(def.col,.4)); P(c,'M10,-14 C60,-22 112,-12 124,6 C126,16 116,18 104,14 C74,4 40,4 14,8Z',dk(def.col,.3),INK,7); c.beginPath(); c.arc(4,-93,6,0,7); c.fillStyle=dk(def.col,.3); c.fill(); c.lineWidth=4; c.strokeStyle=INK; c.stroke(); }
  else if(k===2){ dome('#3f4658','#1d2130'); L('M2,-92 C-14,-60 -16,-30 -12,-6','#0f121c'); L('M2,-92 C40,-70 50,-36 48,-5','#0f121c'); P(c,'M-72,-16 C-104,-14 -128,4 -128,20 C-126,28 -116,26 -104,20 C-92,12 -80,8 -66,8Z','#e8442e',INK,7); P(c,'M34,-26 C48,-44 74,-38 80,-14 L70,-12 C64,-26 50,-28 42,-16Z',dk('#dca077',.05),INK,4); }
  else if(k===3){ const p=dome('#ff6a4d','#b32a1c'); c.save(); c.clip(p); for(let x=-80;x<90;x+=16) L(`M${x},-96 L${x*1.05},10`,'#7d1a10',3); c.restore(); P(c,'M-90,-8 C-40,-24 40,-24 90,-10 C96,2 94,14 88,18 C40,4 -40,4 -86,20 C-94,14 -96,2 -90,-8Z',vgrad(c,-20,18,'#fff','#d5d9e6'),INK,6); for(let x=-70;x<80;x+=20) L(`M${x},-12 L${x-2},6`,'#aab2c8',3); c.beginPath(); c.arc(4,-102,19,0,7); c.fillStyle=vgrad(c,-120,-84,'#fff','#cfd5e6'); c.fill(); c.lineWidth=6; c.strokeStyle=INK; c.stroke(); }
  else if(k===4){ dome('#ffd83a','#e29a08'); P(c,'M-14,-94 C-16,-60 -16,-30 -14,-6 L18,-6 C20,-34 20,-62 20,-93Z','#ffe98a',INK,5); P(c,'M-98,2 C-50,-16 60,-18 112,-4 C118,4 114,12 106,12 C60,0 -46,0 -90,16 C-100,14 -104,8 -98,2Z',vgrad(c,-14,14,'#ffcf2a','#d28a00'),INK,6); }
  else if(k===5){ P(c,'M-64,-2 C-66,-50 -56,-96 -30,-96 C-14,-96 -6,-84 4,-84 C16,-84 24,-98 40,-96 C64,-92 68,-46 66,-4Z',vgrad(c,-96,0,'#b9713a','#6f3c18'),INK,7); P(c,'M-66,-22 C-30,-34 34,-34 67,-24 L67,-6 C30,-14 -30,-14 -66,-4Z','#3a1d0c',INK,4); P(c,'M-124,-22 C-104,-2 -60,-14 0,-14 C62,-14 104,-6 126,-28 C132,0 98,20 60,14 C20,6 -30,6 -64,16 C-100,22 -132,4 -124,-22Z',vgrad(c,-24,18,'#c98045','#7f471f'),INK,7); L('M-18,-84 C-12,-70 14,-70 24,-84','#5b2f12'); }
  else if(k===6){ P(c,'M-58,-4 C-60,-50 -66,-90 -68,-120 C-30,-134 40,-134 72,-122 C68,-90 62,-50 62,-6Z',vgrad(c,-130,0,'#3c3a52','#15131f'),INK,7); P(c,'M-61,-34 C-20,-44 26,-44 64,-36 L62,-10 C24,-18 -20,-18 -58,-8Z','#d32f2f',INK,4); P(c,'M-104,-4 C-60,-20 60,-22 108,-10 C116,2 106,12 94,10 C50,0 -46,0 -88,14 C-104,14 -112,4 -104,-4Z',vgrad(c,-16,12,'#403e58','#15131f'),INK,7); L('M-48,-112 C-46,-84 -44,-66 -42,-50','#ffffff44',8); }
  else if(k===7){ c.translate(0,-22); P(c,'M-66,14 L-78,-56 L-40,-22 L-20,-74 L4,-26 L30,-76 L46,-24 L84,-58 L70,12 C28,0 -26,0 -66,14Z',vgrad(c,-76,14,'#fff0a0','#f0a010'),INK,7); L('M-64,0 C-26,-12 28,-12 70,-2','#c47500',5); for(const [x,y,q] of [[-36,-6,'#ff4b5c'],[2,-10,'#3aa0ff'],[40,-8,'#41d15a'],[-20,-74,'#ff4b5c'],[30,-76,'#ff4b5c'],[-78,-56,'#3aa0ff'],[84,-58,'#3aa0ff']]){ c.beginPath(); c.arc(x,y,7,0,7); c.fillStyle=q; c.fill(); c.lineWidth=4; c.strokeStyle=INK; c.stroke(); } }
  else if(k===8){ P(c,'M-96,2 C-104,-30 -76,-60 -44,-64 C-30,-100 34,-104 52,-66 C84,-64 108,-34 98,-2 C60,2 40,-2 0,-2 C-40,-2 -62,4 -96,2Z',vgrad(c,-100,0,'#35324a','#100e1a'),INK,7); L('M-88,-9 C-56,-18 56,-20 90,-12','#ffd447',5); c.fillStyle='#fff'; c.strokeStyle=INK; c.lineWidth=3; c.beginPath(); c.arc(4,-60,15,0,7); c.fill(); c.fillRect(-4,-48,16,10); c.fillStyle=INK; c.beginPath(); c.arc(-2,-60,4,0,7); c.arc(10,-60,4,0,7); c.fill(); L('M-14,-40 L22,-28 M22,-40 L-14,-28','#fff',5); }
  else if(k===9){ P(c,'M-66,0 C-62,-40 -56,-76 -50,-100 C-20,-110 24,-110 52,-102 C58,-76 66,-40 70,-4 C26,-16 -24,-14 -66,0Z',vgrad(c,-106,0,'#d9332b','#861410'),INK,7); L('M2,-106 C-30,-112 -62,-104 -72,-74','#15131f',5); P(c,'M-78,-78 L-66,-76 L-64,-40 L-86,-42Z','#15131f',INK,3); L('M-48,-86 C-52,-60 -54,-40 -56,-20','#ffffff44',8); }
  else if(k===10){ c.translate(-4,-30); P(c,'M-46,8 L10,-112 L52,2 C24,-8 -16,-6 -46,8Z',vgrad(c,-110,8,'#ff5bb8','#8a3cff'),INK,7); for(const [x,y,q] of [[-12,-14,'#ffe04a'],[14,-34,'#5af0ff'],[4,-66,'#ffe04a'],[30,-12,'#fff'],[-22,-2,'#5af0ff']]){ c.beginPath(); c.arc(x,y,7,0,7); c.fillStyle=q; c.fill(); } for(let i=0;i<8;i++){ const a=i*.785; L(`M10,-112 L${10+Math.cos(a)*17},${-112+Math.sin(a)*17}`,i%2?'#ffe04a':'#5af0ff',6); } }
  c.restore();
}
// Gerçek resim gelirse data.js'te img alanına yazmak yeterli
PLAYERS.forEach(p=>{ if(p.img){ const im=new Image(); im.onload=()=>{ p._im=im; Object.keys(sprites).forEach(k=>k.startsWith(p.id)&&delete sprites[k]); }; im.src=p.img; } });

const BOOTS=[null,['#3a3d4d','#12131c'],['#ffffff','#b9c2d6'],['#ffe680','#c98400'],['#d6ff3a','#57b000'],['#ff9ad6','#e02a8a'],['#ffb52a','#e0301a'],['#ffffff','#dfe4f0'],['#ffffff','#e6e6ee'],['#b9793f','#6a3c17'],['#4db4ff','#1a62c8']];
function bootSprite(def,k=0){
  const id='boot'+def.id+k; if(sprites[id]) return sprites[id];
  const cv=document.createElement('canvas'); cv.width=260; cv.height=180; const c=cv.getContext('2d'); c.scale(2,2); c.lineJoin='round'; c.lineCap='round'; const [hi,lo]=BOOTS[k]||[lt(def.col,.3),dk(def.col,.35)];
  if(k===10){ // terlik: çoraplı
    P(c,'M22,6 L56,6 L58,40 C80,46 104,50 108,62 L104,70 L24,70 C18,56 22,40 22,6Z',vgrad(c,4,70,'#ffffff','#c9cfdd'),INK,5); c.fillStyle=def.col; c.fillRect(25,12,29,7);
    P(c,'M14,70 L116,66 C122,72 120,80 112,81 L20,82 C12,82 10,74 14,70Z',vgrad(c,66,82,hi,lo),INK,5); P(c,'M56,68 C58,50 74,42 92,48 C102,52 108,60 108,67Z',vgrad(c,44,68,hi,lo),INK,5); P(c,'M66,62 C72,54 84,52 96,56',null,'#fff',5); return sprites[id]=cv; }
  // 1. katman: dişler (tabanın altında) · 2. çorap · 3. gövde · 4. vurgular
  if(k===9) P(c,'M14,68 L114,68 L114,82 L78,82 L74,77 L50,77 L46,82 L14,82Z','#2a1c12',INK,4);
  else { c.fillStyle='#eef1f7'; c.strokeStyle=INK; c.lineWidth=4; for(const x of [23,42,74,93]){ c.beginPath(); c.roundRect(x,68,11,15,2.5); c.fill(); c.stroke(); } }
  P(c,'M22,6 L56,6 L58,34 L22,36Z',vgrad(c,4,36,'#ffffff','#c9cfdd'),INK,5); c.fillStyle=def.col; c.fillRect(25,12,29,7);
  const body=P(c,k===9?'M18,18 C30,24 46,24 58,18 L60,32 C78,40 98,42 110,52 C118,60 116,72 108,73 L20,73 C10,70 14,44 18,18Z':'M18,30 C30,38 46,34 58,28 C74,40 98,44 110,54 C118,62 116,72 108,73 L20,73 C10,70 12,44 18,30Z',vgrad(c,28,74,hi,lo),INK,5.5);
  if(k>=6&&k<=8){ c.save(); c.clip(body);
    if(k===6) P(c,'M8,74 L8,50 C20,34 26,56 34,44 C44,30 48,58 58,48 C68,40 70,62 80,56 C88,52 90,66 98,66 L100,74Z','#ffe04a','#fff3b0',3);
    else if(k===7) ['#ff4040','#ff9d1c','#ffe04a','#3fce4a','#2f8dff','#a24dff'].forEach((q,i)=>{ c.fillStyle=q; c.beginPath(); c.moveTo(8+i*18,20); c.lineTo(27+i*18,20); c.lineTo(20+i*18,80); c.lineTo(1+i*18,80); c.fill(); });
    else for(let i=0;i<7;i++) P(c,`M${14+i*16},24 C${20+i*16},40 ${8+i*16},54 ${16+i*16},76 L${23+i*16},76 C${17+i*16},54 ${28+i*16},42 ${21+i*16},24Z`,'#17151f');
    c.restore(); c.lineWidth=5.5; c.strokeStyle=INK; c.stroke(body); }
  const li=k===2||k===8?'#1b1d2c':'#ffffffcc'; P(c,'M20,62 C50,66 90,60 113,64',null,li,4); P(c,'M62,34 L54,46 M72,39 L64,51 M82,43 L75,55',null,k===2||k===8?'#e8442e':'#fff',4);
  P(c,'M22,38 C24,48 24,54 22,60',null,'#ffffff66',5);
  return sprites[id]=cv;
}
// Toplar: 0 klasik, 1 kıvrım, 2 şimşek, 3 sarı, 4 kırmızı (karda iyi görünür)
/* Takım elbiseli gövde: kutu 120x96, ceket karakterin renginde */
function suitSprite(def){
  const id='suit'+def.id; if(sprites[id]) return sprites[id]; const cv=document.createElement('canvas'); cv.width=240; cv.height=192; const c=cv.getContext('2d'); c.scale(2,2); c.translate(60,6); c.lineJoin=c.lineCap='round'; const K=KIYAFET[def.id],kr=mix(K.c,'#170d1c',.45),acik=parseInt(K.c.slice(1,3),16)>150;
  const B='M-30,4 Q0,-6 32,4 C40,24 40,52 35,74 Q2,84 -32,74 C-38,52 -38,24 -30,4Z';
  const p=P(c,B,vgrad(c,0,80,lt(K.c,.12),dk(K.c,.12)),INK,6); c.save(); c.clip(p); P(c,'M-34,0 L-20,0 L-16,84 L-40,84Z','#00000022');
  const kravat=q=>P(c,'M8,0 L19,0 L16,10 L20,33 L14,41 L8,33 L11,10Z',q,INK,2.5), dugme=(a,x=16)=>{ c.fillStyle=acik?'#8a93a6':'#ffffff88'; for(const y of a){ c.beginPath(); c.arc(x,y,2.3,0,7); c.fill(); } };
  if(K.t==='takim'||K.t==='bogazli'){ P(c,'M-6,-4 L30,-4 L14,44Z',K.g,INK,3); if(K.t==='bogazli'){ P(c,'M-7,-8 L30,-8 L29,6 C20,11 4,11 -6,6Z',lt(K.g,.12),INK,3); } else if(K.k) kravat(K.k); else { P(c,'M6,-6 L22,-6 L14,16Z',HEADS[def.id].skin,INK,2.5); dugme([24,33],14); }
    P(c,'M-8,-6 L-19,8 L-10,14 L-15,20 L14,48',null,INK,4); P(c,'M32,-6 L38,10 L32,16 L35,20 L14,48 L14,84',null,INK,4); P(c,'M-12,2 L10,42',null,lt(K.c,.3),2); dugme([57,68],20); }
  else if(K.t==='gomlek'){ P(c,'M14,14 L14,84',null,kr,3); if(K.k) kravat(K.k); else P(c,'M4,-6 L24,-6 L14,14Z',HEADS[def.id].skin,INK,2.5); P(c,'M4,-7 L-8,-1 L2,17 L13,8Z M24,-7 L36,-1 L26,17 L15,8Z',lt(K.c,.16),INK,3); dugme([28,42,56,70],K.k?22:14); }
  else { P(c,'M-6,-7 C2,2 26,2 34,-7 L32,10 C22,17 4,17 -5,10Z',lt(K.c,.14),INK,3); P(c,'M14,4 L14,36',null,kr,4); c.fillStyle='#e9edf4'; c.fillRect(11,33,6,8); c.strokeStyle=kr+'88'; c.lineWidth=2; for(let x=-26;x<34;x+=7){ c.beginPath(); c.moveTo(x,66); c.lineTo(x,80); c.stroke(); } }
  P(c,'M-16,-4 L-13,40',null,INK,7); P(c,'M-16,-4 L-13,40',null,def.col,4); c.restore();
  c.save(); c.translate(-13,46); c.rotate(.08); c.fillStyle='#fff'; c.strokeStyle=INK; c.lineWidth=3; c.beginPath(); c.roundRect(-10,-7,20,23,2); c.fill(); c.stroke(); c.fillStyle=def.col; c.fillRect(-7,-4,14,9); c.fillStyle='#8a93a6'; c.fillRect(-7,8,14,2.5); c.restore();
  c.lineWidth=6; c.strokeStyle=INK; c.stroke(p); return sprites[id]=cv;
}
function shoeSprite(){ if(sprites.shoe) return sprites.shoe; const cv=document.createElement('canvas'); cv.width=88; cv.height=64; const c=cv.getContext('2d'); c.scale(2,2); c.lineJoin='round'; P(c,'M6,3 L20,3 L21,14 C32,15 40,19 40,27 L5,27 Z',vgrad(c,2,28,'#4a4258','#1c1626'),INK,4); return sprites.shoe=cv; }
/* Oyundaki adam: (x,y) ayak ucu. o: dir, mv(adım fazı ya da 0), ex, ghost, t */
// Çizimler ekrandaki boyuna bir kez özenle küçültülür: hem daha keskin hem hızlı. OLC.k: bir birimin kaç piksel olduğu
const OLC={k:2}; const kucukler=new Map();
function kucuk(src,w){ const px=Math.max(8,Math.ceil(w*OLC.k/8)*8); if(src.width<px*1.25) return src; let m=kucukler.get(src); if(!m) kucukler.set(src,m=new Map()); let q=m.get(px); if(q) return q; if(m.size>5) m.clear(); let a=src,aw=src.width,ah=src.height; const son=px,sh=Math.round(src.height*px/src.width); for(;;){ const bit=aw/2<=son,nw=bit?son:Math.round(aw/2),nh=bit?sh:Math.round(ah/2),cv=document.createElement('canvas'); cv.width=nw; cv.height=nh; const g=cv.getContext('2d'); g.imageSmoothingEnabled=true; g.imageSmoothingQuality='high'; g.drawImage(a,0,0,nw,nh); a=cv; aw=nw; ah=nh; if(bit) break; } m.set(px,a); return a; }
const adlar=new Map();
function adYaz(c,t,x,y,s,f){ const k=OLC.k,id=t+f+s+'|'+Math.round(k*20); let q=adlar.get(id); if(!q){ if(adlar.size>80) adlar.clear(); q=document.createElement('canvas'); const g=q.getContext('2d'); g.font=`italic 800 ${s}px "Barlow Condensed","Arial Narrow",sans-serif`; q.w=g.measureText(t).width+s*.8; q.h=s*1.6; q.width=Math.ceil(q.w*k); q.height=Math.ceil(q.h*k); g.scale(k,k); txt(g,t,q.w/2,q.h/2,s,f,'center',INK); adlar.set(id,q); } c.drawImage(q,x-q.w/2,y-q.h/2,q.w,q.h); }
// Hayalet tek parça resim olarak hazırlanır, sonra saydam basılır: katmanlar birbirinin içinden görünmez
const hayaletler=new Map();
function hayalet(def,up,s){ const k=Math.max(1,OLC.k*s),id=def.id+up+Math.round(k*20); let q=hayaletler.get(id); if(q) return q; if(hayaletler.size>40) hayaletler.clear(); q=document.createElement('canvas'); q.width=Math.ceil(100*k); q.height=Math.ceil(130*k); const c=q.getContext('2d'); c.scale(q.width/100,q.height/130); c.translate(50,112);
  c.fillStyle=mix(def.col,'#ffffff',.35); c.strokeStyle=INK; c.lineWidth=3; c.beginPath(); c.moveTo(-17,-34); c.lineTo(-19,-2); for(let i=0;i<4;i++) c.quadraticCurveTo(-15+i*9.5,8,-9.5+i*9.5,-3); c.lineTo(18,-34); c.fill(); c.stroke();
  c.drawImage(kucuk(suitSprite(def),60*s),-30,-50,60,48); c.drawImage(kucuk(up?backHead(def):headSprite(def,'n'),74*s),-36,-103,74,74); hayaletler.set(id,q); return q; }
function drawMan(c,def,x,y,o={}){
  if(o.ghost){ const s=o.s||1,faz=def.id.length*1.7+def.id.charCodeAt(0); c.save(); c.globalAlpha*=.6; c.translate(x,y+(-10+Math.sin((o.t||0)*2.4+faz)*3)*s); c.scale((o.dir<0?-1:1)*s,s); c.drawImage(hayalet(def,!!o.up,s),-50,-112,100,130); c.restore(); return; }
  const d=o.dir<0?-1:1,s=o.s||1,ph=o.mv?Math.sin(o.mv):0,bob=o.mv?Math.abs(Math.cos(o.mv))*3:Math.sin((o.t||0)*2.6+def.id.charCodeAt(0))*.8;
  c.save(); c.translate(x,y); c.scale(s,s);
  { c.fillStyle='#0a051466'; c.beginPath(); c.ellipse(0,1,25,8,0,0,7); c.fill(); c.strokeStyle=def.col; c.lineWidth=3; c.beginPath(); c.ellipse(0,1,23,7,0,0,7); c.stroke(); }
  c.scale(d,1);
  { const f=kucuk(shoeSprite(),22*s); c.drawImage(f,-15+ph*7,-14-Math.max(0,ph)*5,22,16); c.drawImage(f,0-ph*7,-14-Math.max(0,-ph)*5,22,16); }
  const up=o.up; c.drawImage(kucuk(up?backSuit(def):suitSprite(def),60*s),-30,-50-bob*.5,60,48);
  c.translate(1,-65-bob); c.rotate(ph*.04); c.drawImage(kucuk(up?backHead(def):headSprite(def,o.ex||'n'),74*s),-37,-38,74,74); c.restore();
}
/* Ölen kişi: yerde yatar */
function drawBody(c,def,x,y,t,golsuz){
  c.save(); c.translate(x,y); if(!golsuz){ c.fillStyle='#7d0810'; c.beginPath(); c.ellipse(-14,3,37,11,0,0,7); c.fill(); c.fillStyle='#c3121c'; c.beginPath(); c.ellipse(-14,2,33,8.5,0,0,7); c.fill(); c.beginPath(); c.ellipse(30,7,6,2.6,0,0,7); c.fill(); c.fillStyle='#ff7a7a77'; c.beginPath(); c.ellipse(-36,8,13,2,0,0,7); c.fill(); }
  c.save(); c.translate(14,-14); c.rotate(-1.45); c.drawImage(suitSprite(def),-27,-30,54,43); const f=shoeSprite(); c.drawImage(f,-16,6,20,15); c.drawImage(f,2,6,20,15); c.restore();
  c.save(); c.translate(-24,-20); c.rotate(-1.25); c.drawImage(headSprite(def,'s'),-32,-32,64,64); c.restore();
  c.fillStyle='#c3121c'; c.beginPath(); c.arc(3,-15,5,0,7); c.arc(8,-11,3,0,7); c.fill();
  c.restore();
}
