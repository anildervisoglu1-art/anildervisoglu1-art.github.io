// Her mini oyunu gerçek fare/dokunma hareketleriyle iki kez oynar. node test/gorevler.js
const {chromium}=require('playwright');const path='file://'+require('path').resolve(__dirname,'../index.html');
(async()=>{const br=await chromium.launch();const ilk=await br.newPage();await ilk.goto(path);const HEP=await ilk.evaluate(()=>[...Object.keys(TASKS),...Object.keys(SAB)]);await ilk.close();let iyi=0,kotu=[];
async function isci(){const p=await br.newPage({viewport:{width:844,height:390}});p.on('pageerror',e=>kotu.push('JS '+e.message));await p.goto(path);await p.evaluate(()=>{G.rolTest='crew';solo();G.sim.phase='play';gorus(G.sim.view(G.me));G.dur=true;});
 const R=()=>p.evaluate(()=>{const r=document.querySelector('.sahne').getBoundingClientRect();return[r.left,r.top,r.width/440]});
 let r;const at=(x,y)=>[r[0]+x*r[2],r[1]+y*r[2]];const mv=(x,y,s=6)=>p.mouse.move(...at(x,y),{steps:s});
 const tik=async(x,y)=>{await p.mouse.click(...at(x,y));};
 const cek=async(x,y,X,Y,s=6)=>{await mv(x,y,1);await p.mouse.down();await mv(X,Y,s);await p.mouse.up();};
 const q=f=>p.evaluate(f);const kutu=sel=>p.evaluate(sel=>[...document.querySelectorAll('.sahne '+sel)].map(e=>{const R=document.querySelector('.sahne').getBoundingClientRect(),b=e.getBoundingClientRect(),k=R.width/440;return{x:(b.left+b.width/2-R.left)/k,y:(b.top+b.height/2-R.top)/k,t:e.textContent,d:{...e.dataset},c:e.className}}),sel);
 const bk=async(sel,f)=>{const b=(await kutu(sel)).find(f);if(!b) throw Error('yok '+sel);await tik(b.x,b.y);};const w=ms=>p.waitForTimeout(ms);const n=s=>+String(s).replace(/\D/g,'');
 const C={
 async paraSay(){await q(()=>{window._n=0;new MutationObserver(L=>L.forEach(m=>m.addedNodes.forEach(x=>x.className==='ucan'&&_n++))).observe(document.querySelector('.g-makine'),{childList:true})});await p.waitForSelector('.sahne .ana',{timeout:9000});await w(100);const k=await q(()=>_n);await bk('.ana',b=>n(b.t)===k);},
 async deste(){for(let i=0;i<4;i++) for(let j=0;j<4;j++){const b=(await kutu('.dst'))[i];if(b.c.includes('tam')) break;await tik(b.x,b.y);await w(230);}await cek(360,130,120,130);},
 async yipranmis(){for(let i=0;i<7;i++){const b=(await kutu('.bnk'))[0];await cek(b.x,b.y,b.c.includes('yirt')?70:370,b.y);}},
 async sahte(){await mv(228,218,1);await p.mouse.down();const s=new Set();for(let i=0;i<6;i++){await mv(14+i%3*140+65,48+(i/3|0)*92+50,5);const o=await q(()=>[...document.querySelectorAll('.srt')].map(e=>+e.style.opacity));o.forEach((v,j)=>v&&s.add(j));}await mv(228,232);await p.mouse.up();const f=[0,1,2,3,4,5].find(i=>!s.has(i));await tik(14+f%3*140+20,48+(f/3|0)*92+12);},
 async cekim(){const h=n((await kutu('.g-fis div'))[0].t);let k=h;for(const v of [200,100,50,20,10,5]) while(k>=v){await bk('.para',b=>n(b.t)===v);k-=v;}},
 async doviz(){for(let i=0;i<3;i++){await q(()=>new Promise(r=>{const t=setInterval(()=>{const z=document.querySelector('.z').offsetLeft,m=document.querySelector('.sahne .m').offsetLeft;if(m>z+12&&m<z+48){clearInterval(t);document.querySelector('.sahne .ana').click();r();}},5)}));await w(60);}},
 async mutabakat(){const a=await kutu('.kyt');for(let i=0;i<4;i++){await tik(a[i].x,a[i].y);const b=a.slice(4).find(z=>z.t===a[i].t);await tik(b.x,b.y);}},
 async makbuz(){const v=await q(()=>[...document.querySelectorAll('.mkb')].map(m=>[...m.querySelectorAll('.sat')].reduce((a,x)=>a+ +x.textContent.replace(/\D/g,''),0)!== +m.querySelector('.top').textContent.replace(/\D/g,'')));const b=(await kutu('.mkb'))[v.indexOf(true)];await tik(b.x,b.y);},
 async gunsonu(){const t=await q(()=>{const s=[...document.querySelectorAll('.sahne .sat .b2')].map(e=>+e.textContent);return s.reduce((a,b)=>a+b)});for(const c of String(t)) await bk('.k',b=>b.t===c);await bk('.k',b=>b.t==='Kapat');},
 async sifre(){let a=0;for(let i=0;i<3;i++){const h=await q(()=>+document.querySelector('.hn.sr').textContent);const d=(h-a+150)%100-50,A=-d/100*6.2832;await mv(293+75,137,1);await p.mouse.down();for(let k=1;k<=12;k++) await mv(293+75*Math.cos(A*k/12),137+75*Math.sin(A*k/12),1);await p.mouse.up();a=h;await w(620);}},
 async imza(){const i=await q(()=>{const k=document.querySelector('.im path').getAttribute('d');return[...document.querySelectorAll('.imz path')].findIndex(e=>e.getAttribute('d')===k)});const b=(await kutu('.imz'))[i];await tik(b.x,b.y);},
 async eksik(){const y=(await kutu('.yp')).map(b=>b.t);for(const b of await kutu('.li')) if(!y.includes(b.t)) await tik(b.x,b.y);},
 async hesapac(){for(let i=0;i<5;i++) await bk('.kyt',b=>+b.d.n===i);},
 async eft(){for(let i=0;i<2;i++){const f=await q(()=>{const L=[...document.querySelectorAll('.g-kagit .eft .b2')].map(e=>e.textContent),R=[...document.querySelectorAll('.g-pc .eft .b2')].map(e=>e.textContent);return L.findIndex((x,i)=>x!==R[i])});const b=(await kutu('.g-pc .eft'))[f];await tik(b.x,b.y);await w(60);}},
 async iban(){const g=(await kutu('.g-ekran'))[0].t.split(' ');for(const t of g) await bk('.bilet',b=>b.t===t&&true);},
 async tarama(){await mv(47,120,1);await p.mouse.down();for(let x=47;x<=415;x+=12){await mv(x,120,1);await w(34);}await p.mouse.up();},
 async tasnif(){const M={İhtiyaç:0,Konut:0,Vadeli:1,Vadesiz:1};for(let i=0;i<6;i++){const t=(await kutu('.evr'))[0].t;const k=/kredi/i.test(t)?0:/hesap/i.test(t)?1:2;const b=(await kutu('.dosya'))[k];await tik(b.x,b.y);}},
 async mobilonay(){for(let i=0;i<5;i++){const b=(await kutu('.bild'))[0];await cek(b.x,b.y,b.x+(b.d.y==='1'?110:-110),b.y);}},
 async qr(){const v=await q(()=>{const t=document.querySelector('.sahne')._test;return[t.x,t.y]});await mv(68,150,1);await p.mouse.down();await mv(v[0]+60,v[1]+60);await w(1300);await p.mouse.up();},
 async sozlesme(){const P=await q(()=>document.querySelector('.sahne')._test.pts);await mv(...P[0],1);await p.mouse.down();for(const z of P) await mv(...z,2);await p.mouse.up();},
 async aktivasyon(){const k=(await kutu('.bk'))[0].t;for(const c of k) await bk('.k',b=>b.t===c);},
 async yonlendir(){for(let i=0;i<5;i++){const b=(await kutu('.g-mus'))[0];await cek(b.x,b.y,59+ +b.d.k*107,205);}},
 async kredi(){for(let i=0;i<3;i++){const v=(await kutu('.sat .b2')).map(b=>n(b.t));await bk('.ana',b=>b.t===(v[0]>=1300&&v[1]>=2*v[2]?'Onayla':'Reddet'));await w(620);}},
 async randevu(){const b=await kutu('.gz');for(let i=0;i<12;i++) if(b[i].t&&b[i+12].t) return tik(b[i].x,b[i].y);},
 async police(){for(let i=0;i<6;i++){const o=await q(()=>document.querySelector('.sahne')._test.o);if(o[i]===i) continue;const b=await kutu('.prc');await tik(b[i].x,b[i].y);const j=o.indexOf(i);await tik(b[j].x,b[j].y);}},
 async ozluk(){const im=await q(()=>[...document.querySelectorAll('.oz canvas')].map(c=>c.toDataURL().slice(-3000)));const b=await kutu('.oz');for(let i=0;i<8;i++){const j=im.indexOf(im[i],i+1);if(j>0){await tik(b[i].x,b[i].y);await tik(b[j].x,b[j].y);}}},
 async cagri(){const D=['hemen kapat','kimseyle','göndermeyin','İade','vermeyin','Mobil uyg'];for(let i=0;i<3;i++) await bk('.cvp',b=>D.some(x=>b.t.includes(x)));},
 async kaset(){const y=await kutu('.g-slot');for(const b of await kutu('.g-kaset')){const s=y.find(z=>z.t===b.t);await cek(b.x,b.y,s.x,s.y);}},
 async rulo(){await cek(220,93,220,215);await cek(68,127,220,93);await cek(220,148,220,235);},
 async sikisma(){for(let i=2;i>=0;i--){const b=(await kutu('.g-burus'))[i];await cek(b.x,b.y,i===1?400:40,b.y);}},
 async toner(){await mv(110,130,1);await p.mouse.down();for(let i=0;i<10;i++) await mv(i%2?80:190,130,6);await mv(342,140);await p.mouse.up();},
 async disli(){for(const r of [0,1,2]){const m=await q(()=>document.querySelector('.sahne')._test.mil),b=(await kutu('.g-disli')).find(z=>+z.d.r===r),t=m.find(z=>z[2]===r);await cek(b.x,b.y,t[0],t[1]+6);}},
 async kablo(){const L=await kutu('.uc'),R=(await kutu('.g-fis2')).filter(b=>!b.c.includes('uc'));for(const a of L){const b=R.find(z=>z.t===a.t);await cek(a.x,a.y,b.x,b.y);}},
 async ag(){const L=await q(()=>document.querySelector('.sahne')._test.coz()),b=await kutu('.boru');for(const [i,k] of L) for(let z=0;z<k;z++){if(await q(()=>!!document.querySelector('.bitti'))) return;await tik(b[i].x,b[i].y);}},
 async siramatik(){const b=(await kutu('.bilet')).sort((a,b)=>n(a.t)-n(b.t));for(const z of b) await tik(z.x,z.y);},
 async kart(){await mv(60,130,1);await p.mouse.down();for(let i=1;i<=12;i++){await mv(60+i*25,130,1);await w(50);}await p.mouse.up();},
 async kimlik(){const b=(await kutu('.g-yuz'))[0];await mv(b.x,b.y,1);await p.mouse.down();await mv(220,120,6);await p.waitForSelector('.bitti',{timeout:12000});await p.mouse.up();},
 async zirhli(){for(let i=0;i<4;i++){const b=(await kutu('.g-cuval'))[i];await cek(b.x,b.y,330,150);}},
 async isik(){for(let i=0;i<5;i++){const v=await q(()=>document.querySelector('.sahne')._test.v);if(!v[i]){const b=(await kutu('.sgr'))[i];await tik(b.x,b.y);}}},
 async mobil(){for(let i=0;i<5;i++) await bk('.baz',b=>+b.d.n===i);},
 async atm(){for(const b of await kutu('.dik')) await cek(b.x,b.y,b.x,b.y+100);},
 async kamera(){const x=await q(()=>document.querySelector('.sahne')._test.x),b=(await kutu('.g-topuz'))[0];await cek(b.x,b.y,x+25,b.y);await w(800);},
 async kasa(){await mv(220,124,1);await p.mouse.down();await w(700);await p.mouse.up();if(!await q(()=>window._press>0)) throw Error('basma yok');await q(()=>_bitir++);},
 async siber(){const k=(await kutu('.g-kagit b'))[0].t;for(const c of k) await bk('.k',b=>b.t===c);}};
 C.sistem=C.ag;C.iletisim=C.kamera;
 while(w_.length){const [k,tur]=w_.shift();try{await q(()=>{window._bitir=0;window._press=0;_hata=0;});await p.evaluate(k=>{kapat(true);gorevAc(k,k,'',()=>_bitir++,{press(){_press++},oteki:()=>false});const m=document.querySelector('#penI');new MutationObserver(()=>{if(m.classList.contains('salla'))_hata=1}).observe(m,{attributes:true})},k);await w(230);for(let o='';;){r=await R();if(o===String(r)) break;o=String(r);await w(60);}
   const tas=await q(()=>{const s=document.querySelector('.sahne').getBoundingClientRect(),k=s.width/440;return[...document.querySelectorAll('.sahne button')].filter(e=>{const b=e.getBoundingClientRect();return b.right>s.right+2||b.bottom>s.bottom+2||b.left<s.left-2||b.top<s.top-2}).length});if(tas) kotu.push(k+': '+tas+' düğme taşıyor');
   await C[k]();await w(120);const [b,h]=await q(()=>[_bitir,_hata]);if(b!==1||h) kotu.push(`${k} tur ${tur}: bitiş ${b}, hata ${h}`);else iyi++;}catch(e){kotu.push(`${k} tur ${tur}: ${e.message.split('\n')[0]}`);await p.mouse.up();}}
 await p.close();}
const w_=HEP.flatMap(k=>[[k,1],[k,2]]);const top=w_.length;await Promise.all([0,1,2,3].map(isci));console.log(`${iyi}/${top} tamam`);kotu.forEach(x=>console.log(' -',x));await br.close();})();
