// Oyun motoru: kurallar, botlar, toplantı ve oylama. Ekrandan bağımsız çalışır; internet maçında yalnızca oda sahibinde döner.
if(typeof module!=='undefined') Object.assign(globalThis,require('./harita.js'));
const SPEED=195,RAD=13,KILL_R=74,USE_R=66,REP_R=120,VENT_R=50;
// Görevler: [ad, zorluk 0 kolay / 1 orta / 2 zor, bağlı olduğu altyapı]
const TASKS={
 paraSay:['Para destesini say',1],deste:['Banknotları desteye hazırla',0],yipranmis:['Yıpranmış banknotları ayır',1],sahte:['Sahte banknotu bul',1],cekim:['Müşteriye para öde',1],doviz:['Dövizi doğru kurdan sat',1],mutabakat:['Kasa mutabakatını tuttur',1,'sistem'],makbuz:['Hatalı makbuzu bul',2],gunsonu:['Gün sonu kapanışını yap',2,'sistem'],sifre:['Kasa kadranını çevir',2],
 imza:['İmzayı karşılaştır',0],eksik:['Eksik belgeleri tespit et',1],hesapac:['Hesap açılış adımlarını sırala',1,'sistem'],eft:['EFT talimatını kontrol et',1,'sistem'],iban:['IBAN\'ı eksiksiz gir',1,'sistem'],tarama:['Belgeyi tara',0],tasnif:['Evrakları dosyala',1],
 mobilonay:['Mobil onayları sonuçlandır',1,'mobil'],qr:['QR kodu okut',0,'mobil'],sozlesme:['Dijital sözleşmeyi imzala',1,'mobil'],aktivasyon:['Mobil bankacılığı aktifleştir',1,'mobil'],yonlendir:['Müşterileri masalara yönlendir',2],
 kredi:['Kredi başvurularını sonuçlandır',2],randevu:['Müşteriye randevu ver',2],police:['Sigorta poliçesini birleştir',2],ozluk:['Personel kartlarını eşleştir',2],cagri:['Müşteri çağrısını yanıtla',1],
 kaset:['ATM\'ye para kaseti yerleştir',1,'atm'],rulo:['ATM makbuz rulosunu değiştir',1,'atm'],sikisma:['Kâğıt sıkışmasını gider',0],toner:['Yazıcı tonerini değiştir',1],disli:['Sıra ekranını onar',1],kablo:['Bilgisayar kablolarını bağla',1],ag:['Şube ağını yeniden kur',2,'sistem'],siramatik:['Sıradaki müşterileri çağır',1],
 kart:['Personel kartını okut',0],kimlik:['Kimlik doğrulamasından geç',1],zirhli:['Zırhlı araca çuval yükle',1]};
const LEVEL=['Kolay','Orta','Zor'], LSEC=[[3,6],[7,12],[13,20]];
// Sabotajlar: pts çözüm noktası sayısı, crit süreli, son: kendiliğinden düzelme süresi
const SAB={isik:{n:'Elektrik kesintisi',d:'Görüş daraldı. Sigortaları kaldırın',pts:1},sistem:{n:'Sistem çökmesi',d:'Bilgisayar görevleri durdu',pts:1,son:60},mobil:{n:'Mobil onay arızası',d:'Dijital görevler durdu',pts:1,son:60},atm:{n:'ATM arızası',d:'ATM görevleri durdu',pts:1,son:60},kamera:{n:'Kamera arızası',d:'Güvenlik kameraları kapandı',pts:1,son:60},iletisim:{n:'İletişim kesintisi',d:'Görev listesi kapandı',pts:1},
 kasa:{n:'Kasa farkı',d:'İki kişi iki panele aynı anda bassın',pts:2,crit:1},siber:{n:'Merkez sistem arızası',d:'İki panele de kod girilmeli',pts:2,crit:1}};
const rnd=(a,b)=>a+Math.random()*(b-a), pick=a=>a[Math.random()*a.length|0], hyp=Math.hypot;
const shuf=a=>{ a=[...a]; for(let i=a.length-1;i>0;i--){ const j=Math.random()*(i+1)|0; [a[i],a[j]]=[a[j],a[i]]; } return a; };
// kapalı kapılar: doors[n]>0 ise o kapı kilitli
const solidAt=(m,doors,x,y)=>{ const t=(y/T|0)*m.W+(x/T|0); return m.g[t]!==0||(m.d[t]>=0&&doors[m.d[t]]>0); };
const hitBox=(m,doors,x,y,r=RAD)=>solidAt(m,doors,x-r,y-r)||solidAt(m,doors,x+r,y-r)||solidAt(m,doors,x-r,y+r)||solidAt(m,doors,x+r,y+r);
function slide(m,doors,p,dx,dy){ const n=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))/8)); dx/=n; dy/=n; const inn=hitBox(m,doors,p.x,p.y);
  for(let i=0;i<n;i++){ if(inn||!hitBox(m,doors,p.x+dx,p.y)) p.x+=dx; if(inn||!hitBox(m,doors,p.x,p.y+dy)) p.y+=dy; } }
function los(m,doors,x0,y0,x1,y1){ const d=hyp(x1-x0,y1-y0),n=Math.ceil(d/13); for(let i=1;i<n;i++){ const x=x0+(x1-x0)*i/n,y=y0+(y1-y0)*i/n,t=(y/T|0)*m.W+(x/T|0); if(m.g[t]===1||(m.d[t]>=0&&doors[m.d[t]]>0)) return false; } return true; }
const NOD=[]; // yol ararken kapılar açık sayılır, bot kapıda bekler
function findPath(m,x0,y0,x1,y1){ const W=m.W,s=(y0/T|0)*W+(x0/T|0),e=(y1/T|0)*W+(x1/T|0); if(s===e) return [[x1,y1]];
  const from=new Int32Array(W*m.H).fill(-1),q=[e]; from[e]=e; const D=[1,-1,W,-W,W+1,W-1,-W+1,-W-1];
  for(let h=0;h<q.length&&from[s]<0;h++){ const t=q[h]; for(let k=0;k<8;k++){ const n=t+D[k]; if(from[n]>=0||(m.g[n]&&n!==s)) continue; if(k>3){ const dx=D[k]>0?(D[k]===W+1?1:-1):(D[k]===-W+1?1:-1),dy=D[k]>0?W:-W; if(m.g[t+dx]||m.g[t+dy]) continue; } from[n]=t; q.push(n); } }
  if(from[s]<0) return null; const pts=[]; let t=s; while(t!==e){ t=from[t]; pts.push([(t%W+.5)*T,((t/W|0)+.5)*T]); } pts[pts.length-1]=[x1,y1];
  const out=[]; let cx=x0,cy=y0,i=0; while(i<pts.length){ let j=Math.min(pts.length-1,i+9); while(j>i&&!clear(m,cx,cy,pts[j][0],pts[j][1])) j--; out.push(pts[j]); [cx,cy]=pts[j]; i=j+1; } return out; }
function clear(m,x0,y0,x1,y1){ const n=Math.ceil(hyp(x1-x0,y1-y0)/12); for(let i=1;i<=n;i++) if(hitBox(m,NOD,x0+(x1-x0)*i/n,y0+(y1-y0)*i/n,RAD+2)) return false; return true; }

const deal=(st,n)=>{ const by=[0,1,2].map(l=>shuf(st.filter(s=>TASKS[s.i][1]===l))),out=[],seq=[1,0,2,1,1,2,0,1]; for(let i=0;out.length<Math.min(n,st.length);i++){ const l=seq[i%8],b=by[l].length?by[l]:by.find(b=>b.length); out.push(b.pop()); } return out; };
const CHAR=[{k:'dengeli',talk:1,acc:1,vote:0},{k:'şüpheci',talk:1,acc:1.35,vote:-6},{k:'sessiz',talk:.3,acc:.8,vote:4},{k:'agresif',talk:1.2,acc:1.6,vote:-12},{k:'manipülatif',talk:1.1,acc:1.2,vote:0}];
const DEF_OPT={imps:2,tasks:6,cd:25,diff:1,disc:45,vote:30,vis:1,sabCd:30,krit:45};
const inDoor=(p,d)=>p.x>d[0]*T-RAD&&p.x<(d[0]+d[2])*T+RAD&&p.y>d[1]*T-RAD&&p.y<(d[1]+d[3])*T+RAD;
class Sim{
  constructor(mapId,seats,opt){ this.o={...DEF_OPT,...opt}; if(!(opt&&opt.cd)&&this.o.imps>2) this.o.cd=45; /* 3 hainle oyun hemen bitmesin */ this.m=buildMap(mapId); this.mapId=mapId; this.t=0; this.ev=[]; this.evN=0; this.round=0;
    this.doors=new Float32Array(this.m.doors.length); this.p=seats.map((s,i)=>({i,def:s.def,name:s.name,human:!!s.human,alive:true,imp:false,x:0,y:0,dir:1,mv:0,vent:-1,scan:0,cd:0,em:1,tp:0,tasks:[],out:false,trail:[],wrong:0}));
    const imps=shuf(this.p.map(p=>p.i)).slice(0,Math.min(this.o.imps,Math.floor((this.p.length-1)/2)));
    if(this.o.role&&seats.filter(s=>s.human).length===1){ const h=this.p.findIndex(p=>p.human),k=imps.indexOf(h); if(this.o.role==='imp'&&k<0) imps[0]=h; if(this.o.role==='crew'&&k>=0) imps[k]=pick(this.p.filter(p=>!imps.includes(p.i))).i; }
    imps.forEach(i=>this.p[i].imp=true); const st=this.m.st.filter(s=>!/[!@]/.test(s.i));
    this.p.forEach(p=>{ p.tasks=deal(st,this.o.tasks).map(s=>({n:s.n,ok:0})); p.b=newBrain(this.p.length); p.b.c=pick(CHAR); });
    this.bodies=[]; this.sab=null; this.sabCd=15; this.emCd=15; this.phase='intro'; this.pt=4.5; this.spawnAll(); this.p.forEach(p=>p.cd=Math.min(15,this.o.cd)); }
  spawnAll(){ const [x,y]=this.m.sp,n=this.p.length; this.p.forEach((p,k)=>{ const a=k/n*6.283+Math.PI/2; p.x=x+Math.cos(a)*158; p.y=y+Math.sin(a)*104-(this.m.id==='kampus'?35:0); if(hitBox(this.m,NOD,p.x,p.y)){ p.x=x+(k%5-2)*46; p.y=y+30+(k/5|0)*34; } p.tp++; p.vent=-1; p.scan=0; p.mv=0; p.b.path=null; p.b.goal=null; p.b.wait=rnd(.2,1.5); p.b.hunt=-1; }); }
  emit(k,o={},to=null){ this.ev.push({n:++this.evN,k,to,...o}); if(this.ev.length>60) this.ev.shift(); }
  get alive(){ return this.p.filter(p=>p.alive); }
  prog(){ let a=0,b=0; this.p.forEach(p=>{ if(!p.imp&&!(p.out&&!p.human)){ b+=p.tasks.length; p.tasks.forEach(t=>a+=t.ok); } }); return b?a/b:0; }
  vis(p){ return (p.imp?430:this.sab&&this.sab.k==='isik'?130:380)*this.o.vis; }
  sees(a,b,r){ return hyp(a.x-b.x,a.y-b.y)<(r||this.vis(a))&&los(this.m,this.doors,a.x,a.y,b.x,b.y); }
  room(p){ return this.m.roomName(p.x,p.y); }
  // --- oyuncu komutları (ev sahibi her birini denetler)
  cmd(i,c){ const p=this.p[i]; if(!p||!c) return; const play=this.phase==='play'; switch(c.k){
    case 'mv': if(play&&c.tp===p.tp&&p.vent<0&&isFinite(c.x+c.y)){ const gec=this.t-(p.mt??this.t); if(hyp(c.x-p.x,c.y-p.y)>170+gec*SPEED*1.6){ p.tp++; break; } p.mt=this.t; p.x=+c.x; p.y=+c.y; p.dir=c.d<0?-1:1; p.mv=c.m?1:0; } break;
    case 'task': if(play&&!p.imp){ const t=p.tasks.find(t=>t.n===c.n&&!t.ok); if(t&&!this.off(t.n)&&this.near(p,this.m.st[t.n],USE_R*2)){ t.ok=1; this.emit('ok',{},[i]); this.check(); } } break;
    case 'scan': if(play&&!p.imp&&p.alive) p.scan=c.on?1:0; break;
    case 'kill': if(play) this.kill(p,this.p[c.j]); break;
    case 'rep': if(play&&p.alive&&p.vent<0){ const b=this.bodies.find(b=>hyp(b.x-p.x,b.y-p.y)<REP_R+30&&los(this.m,this.doors,p.x,p.y,b.x,b.y)); if(b) this.meet(p,b); } break;
    case 'em': if(play&&this.canEm(p)&&this.near(p,this.m.st.find(s=>s.i==='@acil'),USE_R*2)){ p.em--; this.meet(p,null); } break;
    case 'vent': if(play) this.vent(p,c.v); break;
    case 'sab': if(play&&p.imp) this.sabotage(c.s,c.r); break;
    case 'fix': if(play&&p.alive) this.fix(c.s,c.a|0,p); break;
    case 'vote': this.vote(p,c.j); break;
    case 'hazir': if(this.phase==='meet'&&this.mt.stage==='disc'&&p.alive){ p.rdy=this.round; if(this.alive.filter(q=>q.human).every(q=>q.rdy===this.round)) this.mt.t=0; } break;
    case 'say': if((this.phase==='meet')&&p.alive&&this.t-(p.lastSay||-9)>.6){ p.lastSay=this.t; this.say(p,String(c.t||'').slice(0,120),c.s||null); } break; } }
  near(p,s,r){ return s&&hyp(s.x-p.x,s.y-p.y)<r; }
  canEm(p){ return p.alive&&p.em>0&&this.emCd<=0&&!this.crit(); }
  crit(){ return !!(this.sab&&SAB[this.sab.k].crit); }
  off(n){ const g=TASKS[this.m.st[n].i]; return !!(g&&g[2]&&this.sab&&this.sab.k===g[2]); }
  kill(p,v){ if(!p.imp||!p.alive||p.cd>0||p.vent>=0||!v||!v.alive||v.imp||v.vent>=0||hyp(p.x-v.x,p.y-v.y)>KILL_R*(p.human?1.7:1.1)||!los(this.m,this.doors,p.x,p.y,v.x,v.y)) return false;
    v.alive=false; v.scan=0; p.cd=this.o.cd; this.bodies.push({i:v.i,x:v.x,y:v.y,t:this.t,by:p.i,room:this.room(v)}); if(!p.human){ p.x=v.x; p.y=v.y; } p.kills=(p.kills||0)+1;
    this.emit('kill',{by:p.i,v:v.i},[p.i,v.i]);
    this.p.forEach(q=>{ if(q!==p&&q!==v&&q.alive&&!q.imp&&!q.human&&this.sees(q,v)){ q.b.susp[p.i]=100; q.b.saw[p.i]={k:'kill',v:v.i,room:this.room(v)}; } });
    this.check(); return true; }
  vent(p,n){ if(!p.imp||!p.alive) return; const V=this.m.v; if(p.vent<0){ const v=V.find(v=>hyp(v.x-p.x,v.y-p.y)<VENT_R*1.8); if(!v) return; p.vent=v.n; p.x=v.x; p.y=v.y; p.tp++; this.sawVent(p); }
    else if(n==null||n===-1){ p.vent=-1; p.tp++; this.sawVent(p); }
    else { const v=V[n]; if(v&&v.g===V[p.vent].g){ p.vent=n; p.x=v.x; p.y=v.y; p.tp++; } } }
  sawVent(p){ this.emit('vent',{x:p.x,y:p.y}); this.p.forEach(q=>{ if(q!==p&&q.alive&&!q.imp&&!q.human&&this.sees(q,p)){ q.b.susp[p.i]=Math.max(q.b.susp[p.i],92); q.b.saw[p.i]=q.b.saw[p.i]||{k:'vent',room:this.room(p)}; } }); }
  sabotage(s,r){ if(this.sab||this.sabCd>0||this.phase!=='play') return false;
    if(s==='kapi'){ let any=0; this.m.doors.forEach((d,n)=>{ if(d[4]===r&&!this.p.some(p=>p.alive&&inDoor(p,d))){ this.doors[n]=10; any=1; } }); if(any){ this.sabCd=this.o.sabCd; this.emit('kapi',{r}); } return !!any; }
    if(!SAB[s]) return false; this.sab={k:s,t:SAB[s].crit?this.o.krit:SAB[s].son||0,ok:[0,0],h:[null,null]}; this.p.forEach(p=>p.b.job=null); this.emit('sab',{s}); return true; }
  fix(s,a,p){ const B=this.sab; if(!B||B.k!==s||p.vent>=0) return; const two=SAB[s].pts===2; a=two&&a?1:0; if(!this.near(p,this.m.st.find(x=>x.i==='!'+s+(two?a:'')),USE_R*1.6)) return;
    if(s==='kasa'){ B.h[a]={i:p.i,t:this.t}; const o=B.h[1-a]; if(!(o&&o.i!==p.i&&this.t-o.t<1.3&&this.p[o.i].alive)) return; }
    else if(s==='siber'){ if(!B.ok[a]){ B.ok[a]=1; if(!B.ok[1-a]) this.emit('yarim'); } if(!B.ok[1-a]) return; }
    this.sabEnd(); }
  sabEnd(){ this.sab=null; this.sabCd=this.o.sabCd; this.emit('fix'); }
  // --- toplantı
  meet(p,body){ this.phase='meet'; this.round++; this.sab=null; this.doors.fill(0); this.p.forEach(q=>{ q.vent=-1; q.scan=0; q.mv=0; q.vote=null; q.sus0=[...q.b.susp]; });
    this.mt={by:p.i,body:body?body.i:-1,room:body?this.m.roomName(body.x,body.y):null,stage:'disc',t:this.o.disc,chat:[],bodies:this.bodies.map(b=>b.i),q:[]};
    this.emit('meet',{by:p.i,body:this.mt.body}); botsTalk(this,p,body); }
  say(p,t,s){ this.mt.chat.push({i:p.i,t}); if(this.mt.chat.length>60) this.mt.chat.shift(); this.mt.cn=(this.mt.cn||0)+1; hear(this,p,t,s); }
  vote(p,j){ const M=this.mt; if(this.phase!=='meet'||M.stage!=='vote'||!p.alive||p.vote!=null) return; if(j!==-1&&!(this.p[j]&&this.p[j].alive)) return; p.vote=j; this.emit('oy'); if(this.alive.every(q=>q.vote!=null)) M.t=Math.min(M.t,.6); }
  stepMeet(dt){ const M=this.mt; M.t-=dt; for(const q of M.q) if(!q.done&&(q.at-=dt)<=0){ q.done=1; if(this.p[q.i].alive&&M.stage!=='res') q.f(); }
    if(M.t>0) return;
    if(M.stage==='disc'){ M.stage='vote'; M.t=this.o.vote; this.p.forEach(p=>{ if(p.alive&&!p.human) M.q.push({i:p.i,at:rnd(3,Math.min(16,this.o.vote*.6)),f:()=>this.vote(p,botVote(this,p))}); }); this.emit('oylama'); }
    else if(M.stage==='vote'){ const n={}; this.alive.forEach(p=>{ const v=p.vote==null?-1:p.vote; n[v]=(n[v]||0)+1; }); const s=Object.entries(n).sort((a,b)=>b[1]-a[1]); M.out=s.length&&(!s[1]||s[0][1]>s[1][1])?+s[0][0]:-1; M.tie=s[1]&&s[0][1]===s[1][1]; M.stage='res'; M.t=5; this.emit('sonuc'); }
    else { const o=M.out>=0?this.p[M.out]:null; if(o){ o.alive=false; o.out=true; this.p.forEach(p=>{ if(p.vote===o.i&&!o.imp) p.wrong++; }); } this.bodies=[];
      this.p.forEach(p=>p.b.susp=p.b.susp.map((s,j)=>s>=90?s:s*.65)); if(o&&!o.imp) this.p.forEach(p=>this.p.forEach(q=>{ if(q.vote===o.i&&q!==p) p.b.susp[q.i]+=6; }));
      this.phase='eject'; this.pt=5.5; this.ej={i:o?o.i:-1,imp:o?o.imp:false,tie:!!M.tie,left:this.p.filter(p=>p.imp&&p.alive).length}; this.mt=null; this.emit('eject'); } }
  check(){ if(this.phase==='end') return true; const I=this.p.filter(p=>p.imp&&p.alive).length,C=this.p.filter(p=>!p.imp&&p.alive).length; let w=null,why='';
    if(!I){ w='crew'; why='Bütün hainler görevden uzaklaştırıldı'; } else if(this.prog()>=1){ w='crew'; why='Bütün görevler tamamlandı'; } else if(I>=C){ w='imp'; why='Hain sayısı çalışan sayısına ulaştı'; }
    if(w) this.end(w,why); return !!w; }
  end(w,why){ this.phase='end'; this.win={w,why}; this.emit('end'); }
  step(dt){ this.t+=dt; if(this.phase==='meet') return this.stepMeet(dt);
    if(this.phase==='intro'||this.phase==='eject'){ if((this.pt-=dt)<=0){ if(this.phase==='eject'){ if(this.check()) return; this.spawnAll(); this.p.forEach(p=>p.cd=Math.max(10,this.o.cd*.7)); this.emCd=15; this.sabCd=15; } this.phase='play'; } return; }
    if(this.phase!=='play') return;
    if(!this.sab) this.sabCd-=dt; this.emCd-=dt; for(let i=0;i<this.doors.length;i++) if(this.doors[i]>0) this.doors[i]-=dt;
    if(this.sab&&this.sab.t>0&&(this.sab.t-=dt)<=0){ if(this.crit()) return this.end('imp',SAB[this.sab.k].n+' zamanında çözülemedi'); this.sabEnd(); }
    for(const p of this.p){ if(p.cd>0&&p.vent<0) p.cd-=dt; if(!p.human&&this.phase==='play') botStep(this,p,dt); if(this.phase!=='play') return; } }
  // --- i numaralı oyuncunun görebileceği dünya
  view(i){ const me=this.p[i],seeImp=me.imp||this.phase==='end',M=this.mt,ro=n=>Math.round(n*10)/10;
    return {f:this.phase,pt:ro(this.pt||0),map:this.mapId,i,round:this.round,tp:me.tp,cd:ro(Math.max(0,me.cd)),em:me.em,emCd:ro(Math.max(0,this.emCd)),vent:me.vent,imp:me.imp,tasks:me.tasks,prog:ro(this.prog()*100)/100,
      ps:this.p.map(p=>(p.alive||!me.alive||p===me||this.phase==='end')?{i:p.i,x:Math.round(p.x),y:Math.round(p.y),d:p.dir,m:p.mv,a:p.alive?1:0,v:p.vent>=0?1:0,s:p.scan,r:(seeImp||p===me)?(p.imp?1:0):undefined}:{i:p.i,a:this.known(p)?0:1,h:1}),
      nm:this.p.map(p=>[p.def,p.name,p.human?1:0]),bd:this.bodies.map(b=>[b.i,Math.round(b.x),Math.round(b.y)]),
      sab:this.sab?{k:this.sab.k,t:ro(this.sab.t),ok:this.sab.k==='kasa'?this.sab.h.map(h=>h&&this.t-h.t<1.3?1:0):this.sab.ok}:null,sabCd:ro(Math.max(0,this.sabCd)),dr:[...this.doors].map((d,n)=>d>0?n:-1).filter(n=>n>=0),
      mt:M?{by:M.by,body:M.body,room:M.room,st:M.stage,t:Math.ceil(Math.max(0,M.t)),chat:M.chat,cn:M.cn||0,voted:this.p.map(p=>p.vote!=null?1:0),rdy:me.rdy===this.round?1:0,mine:me.vote,votes:M.stage==='res'?this.p.map(p=>p.alive?(p.vote==null?-1:p.vote):null):null,out:M.out}:null,
      ej:this.phase==='eject'?this.ej:null,win:this.win||null,ev:this.ev.filter(e=>!e.to||e.to.includes(i)),vis:this.vis(me)}; }
  known(p){ return p.out||this.phase==='meet'||this.phase==='eject'||!this.bodies.some(b=>b.i===p.i); }
}

/* ---------- Botlar ---------- */
const newBrain=n=>({susp:new Array(n).fill(0).map(()=>rnd(0,6)),saw:{},seen:{},path:null,goal:null,wait:rnd(0,2),think:rnd(0,.3),hunt:-1,job:null,stuck:0,sabT:rnd(22,45),rep:null});
function go(S,p,x,y,then){ const b=p.b; b.path=findPath(S.m,p.x,p.y,x,y); b.goal=b.path?{x,y,then}:null; b.stuck=0; if(!b.path) b.wait=1; }
function follow(S,p,dt,sp=1){ const b=p.b; if(!b.path||!b.path.length) return true; let d=SPEED*sp*dt; const [tx,ty]=b.path[0],dx=tx-p.x,dy=ty-p.y,l=hyp(dx,dy);
  if(l<d+2){ b.path.shift(); p.x=tx; p.y=ty; if(!b.path.length){ p.mv=0; return true; } return false; }
  const ox=p.x,oy=p.y; if(p.alive) slide(S.m,S.doors,p,dx/l*d,dy/l*d); else { p.x+=dx/l*d; p.y+=dy/l*d; } if(Math.abs(dx)>4) p.dir=dx<0?-1:1; p.mv=1;
  if(hyp(p.x-ox,p.y-oy)<d*.3){ p.mv=0; b.stuck+=dt; if(b.stuck>1.2){ b.stuck=0; const g=b.goal; if(g) go(S,p,g.x,g.y,g.then); } } return false; }
const DIFF=[{notice:.6,tell:.7,vote:40,look:.7},{notice:.85,tell:.9,vote:29,look:1},{notice:1,tell:1,vote:23,look:1}];
function botStep(S,p,dt){ const b=p.b,D=DIFF[S.o.diff];
  if(p.vent>=0){ if((b.vt-=dt)<=0){ const V=S.m.v,sib=V.filter(v=>v.g===V[p.vent].g&&v.n!==p.vent); if(!b.hop){ b.hop=1; S.vent(p,pick(sib).n); b.vt=rnd(.8,2); } else if(!S.alive.some(q=>q!==p&&!q.imp&&S.sees(q,p))||(b.hop++>4)){ S.vent(p,-1); b.wait=.3; b.goal=null; } else b.vt=1.5; } return; }
  if(p.alive&&(b.think-=dt)<=0){ b.think=rnd(.18,.3); think(S,p,D); if(S.phase!=='play') return; }
  if(b.rep){ p.mv=0; if((b.rep.t-=dt)<=0){ const bd=b.rep.b; b.rep=null; if(S.bodies.includes(bd)){ if(hyp(bd.x-p.x,bd.y-p.y)<REP_R) S.meet(p,bd); else { go(S,p,bd.x,bd.y,()=>{ if(S.bodies.includes(bd)) S.meet(p,bd); }); } } } return; }
  if(b.hunt>=0){ const v=S.p[b.hunt]; b.huntT-=dt; if(!v.alive||b.huntT<=0||p.cd>0){ b.hunt=-1; b.path=null; b.goal=null; return; } if(hyp(v.x-p.x,v.y-p.y)<KILL_R*.8&&los(S.m,S.doors,p.x,p.y,v.x,v.y)){ if(safe(S,p,v)||b.huntT<1.5&&S.o.diff<2){ if(S.kill(p,v)) flee(S,p); b.hunt=-1; } else b.hunt=-1; return; }
    if((b.rp-=dt)<=0||!b.path||!b.path.length){ b.rp=.5; b.path=findPath(S.m,p.x,p.y,v.x,v.y); } follow(S,p,dt); return; }
  if(b.wait>0){ b.wait-=dt; p.mv=0; if(b.wait<=0&&b.act){ const a=b.act; b.act=null; p.scan=0; a(); } return; }
  if(b.goal){ if(follow(S,p,dt)){ const g=b.goal; b.goal=null; b.path=null; if(g.then) g.then(); } return; }
  decide(S,p); }
function hold(p,s,f){ p.b.wait=s; p.b.act=f||null; }
function safe(S,k,v){ return !S.alive.some(q=>q!==k&&q!==v&&!q.imp&&q.vent<0&&(S.sees(q,v)||S.sees(q,k))); }
function flee(S,p){ const V=S.m.v.find(v=>hyp(v.x-p.x,v.y-p.y)<230&&los(S.m,S.doors,p.x,p.y,v.x,v.y)); if(V&&Math.random()<.65){ go(S,p,V.x,V.y,()=>{ if(!S.alive.some(q=>q!==p&&!q.imp&&S.sees(q,p))){ p.b.hop=0; p.b.vt=rnd(.6,1.2); S.vent(p); } }); return; } const far=S.m.st.filter(s=>hyp(s.x-p.x,s.y-p.y)>600); const s=pick(far.length?far:S.m.st); go(S,p,s.x,s.y,()=>hold(p,rnd(2,5))); }
function think(S,p,D){ const b=p.b,r=S.room(p); if(!p.trail.length||p.trail[p.trail.length-1].r!==r) p.trail.push({r,t:S.t}); if(p.trail.length>12) p.trail.shift();
  let crew=[]; for(const q of S.p){ if(q===p||!q.alive||q.vent>=0) continue; if(Math.random()<D.look&&S.sees(p,q)){ b.seen[q.i]={t:S.t,r:S.room(q),x:q.x,y:q.y,w:b.seen[q.i]&&S.t-b.seen[q.i].t<1?b.seen[q.i].w+.25:0}; if(!q.imp) crew.push(q); if(q.scan&&!p.imp) b.susp[q.i]=-60; } }
  for(const bd of S.bodies){ if(b.rep||b.known===bd) continue; if(!S.sees(p,bd,S.vis(p)*.85)) continue; b.known=bd;
    if(p.imp){ if(Math.random()<(bd.by===p.i?.12:.3)&&S.t-bd.t>2) b.rep={t:rnd(.5,1.5),b:bd}; continue; }
    if(Math.random()>D.notice&&S.t-bd.t<1) { b.known=null; continue; }
    for(const q of S.p) if(q!==p&&q.alive&&q.vent<0&&hyp(q.x-bd.x,q.y-bd.y)<260&&S.sees(p,q)&&b.susp[q.i]<90){ b.susp[q.i]+=rnd(22,34); b.saw[q.i]=b.saw[q.i]||{k:'near',v:bd.i,room:bd.room}; }
    b.hunt=-1; b.act=null; b.wait=0; p.scan=0; b.rep={t:rnd(.4,1.3),b:bd}; return; }
  if(!p.imp){ // tehlike: birinin suçunu gördüyse düğmeye koşar
    const sure=S.p.find(q=>q.alive&&b.susp[q.i]>=90); if(sure&&!b.run&&S.canEm(p)&&!S.bodies.length&&Math.random()<D.tell){ b.run=1; const e=S.m.st.find(s=>s.i==='@acil'); b.wait=0; b.act=null; go(S,p,e.x+rnd(-20,20),e.y,()=>{ b.run=0; if(S.canEm(p)){ p.em--; S.meet(p,null); } }); return; }
    if(S.sab&&!b.job){ const k=S.sab.k,two=SAB[k].pts===2,minor=!!SAB[k].son; const need=minor&&!S.p.some(q=>q.alive&&!q.imp&&q.tasks.some(t=>!t.ok&&S.off(t.n)))&&k!=='kamera'?0:k==='siber'?2:1;
      const took=new Set(); for(const s of S.m.st.filter(s=>s.i.startsWith('!'+k)&&!(k==='siber'&&S.sab.ok[+s.i.slice(-1)]))){ const ord=S.alive.filter(q=>!q.imp&&!q.human&&!took.has(q)).sort((a,c)=>hyp(a.x-s.x,a.y-s.y)-hyp(c.x-s.x,c.y-s.y)).slice(0,need||0); ord.forEach(q=>took.add(q));
        if(ord.includes(p)){ const a=two?+s.i.slice(-1):0,B=S.sab; b.job=k; b.wait=0; b.act=null; p.scan=0; const press=()=>{ if(S.sab!==B) return; S.fix(k,a,p); if(S.sab===B&&k==='kasa') hold(p,.5,press); else b.job=null; };
          hold(p,rnd(.4,1.6),()=>go(S,p,s.x+rnd(-10,10),s.y,()=>hold(p,k==='kasa'?.4:rnd(3,6),press))); return; } } }
    if(!S.sab) b.job=null; return; }
  // hain
  b.sabT-=.24; if(b.sabT<=0){ b.sabT=rnd(24,52)-S.o.diff*6; const z=Math.random(); if(z<.2){ const c=pick(S.alive.filter(q=>!q.imp)); if(c) S.sabotage('kapi',S.room(c)); } else S.sabotage(pick(['isik','isik','siber','siber','kasa','kasa','iletisim','sistem','mobil','atm','kamera'])); }
  if(p.cd<=0&&b.hunt<0&&crew.length){ const v=crew.sort((a,c)=>hyp(a.x-p.x,a.y-p.y)-hyp(c.x-p.x,c.y-p.y))[0]; if(safe(S,p,v)&&Math.random()<[.045,.065,.09][S.o.diff]){ b.hunt=v.i; b.huntT=rnd(4,8); b.rp=0; b.wait=0; b.act=null; b.goal=null; } } }
function decide(S,p){ const b=p.b,M=S.m; const left=b.idle&&p.alive?[]:p.tasks.filter(t=>!t.ok&&!S.off(t.n)); b.idle=0;
  if(!p.imp&&left.length){ left.sort((a,c)=>hyp(M.st[a.n].x-p.x,M.st[a.n].y-p.y)-hyp(M.st[c.n].x-p.x,M.st[c.n].y-p.y)); const t=Math.random()<.7?left[0]:pick(left),s=M.st[t.n]; go(S,p,s.x+rnd(-14,14),s.y+rnd(-3,6),()=>{ const sc=s.i==='kimlik'&&p.alive; if(sc) p.scan=1; const L=LSEC[TASKS[s.i][1]]; hold(p,(rnd(L[0],L[1])+rnd(2,4))*(p.alive?1:1.8),()=>{ if(S.off(t.n)) return; t.ok=1; b.idle=Math.random()<.2; S.check(); b.wait=rnd(.4,2); }); }); return; }
  if(!p.alive){ b.wait=3; return; }
  if(p.imp&&p.cd<8&&Math.random()<.55){ const c=S.alive.filter(q=>!q.imp); const v=pick(c); if(v){ go(S,p,v.x,v.y,()=>hold(p,rnd(.5,2))); return; } }
  const s=pick(M.st.filter(s=>s.i[0]!=='!')); go(S,p,s.x+rnd(-14,14),s.y+rnd(-3,6),()=>hold(p,rnd(3,8))); }

/* ---------- Toplantı konuşmaları ---------- */
const N=(S,i)=>S.p[i].name;
function lastRoom(p,S){ const t=[...p.trail].reverse().find(t=>t.r!=='Koridor'); return t?t.r:'Koridor'; }
function lie(S,p,M){ const o=S.m.named.map(r=>r[0]).filter(r=>r!==M.room); return pick(o); }
function botsTalk(S,by,body){ const M=S.mt,D=DIFF[S.o.diff],add=(p,at,f)=>M.q.push({i:p.i,at,f:()=>{ const r=f(); if(r) S.say(p,r[0],r[1]); }});
  if(!by.human){ add(by,rnd(.8,1.6),()=>body?[pick([`Yer: ${M.room}. ${N(S,body.i)} yerde ölü yatıyordu.`,`${N(S,body.i)} ölmüş! Buldum yeri söylüyorum: ${M.room}.`,`${M.room} tarafında ${N(S,body.i)} ölü yatıyor.`]),{k:'body'}]:(()=>{ const j=by.b.susp.findIndex((s,j)=>s>=90&&S.p[j].alive&&!by.imp); return j>=0?accuse(S,by,j):['Düğmeye ben bastım. Kimse yalnız dolaşmasın.',null]; })()); }
  let n=0; for(const p of shuf(S.alive.filter(q=>!q.human&&q!==by))){ const at=rnd(1.8,Math.min(16,S.o.disc*.9))+n++*.25;
    add(p,at,()=>{ const b=p.b; if(b.c.k==='sessiz'&&Math.random()<.55&&!(Math.max(...b.susp)>=90)) return null; if(p.imp){ if(Math.random()<(b.c.k==='manipülatif'?.7:b.c.k==='agresif'?.5:.28)){ const c=S.alive.filter(q=>!q.imp&&q!==p); const v=pick(c); if(v&&b.susp) return [pick([`${N(S,v.i)} bana şüpheli geldi, ortalıkta dolaşıyordu.`,`En son ${N(S,v.i)} oradan geliyordu.`]),{k:'acc',j:v.i,w:14}]; } const r=lie(S,p,M); return [pick([`Ben ${r} tarafındaydım, görev yapıyordum.`,`${r} tarafındaydım, bir şey görmedim.`]),{k:'at',r}]; }
      const best=b.susp.map((s,j)=>[s,j]).filter(([s,j])=>j!==p.i&&S.p[j].alive).sort((a,c)=>c[0]-a[0])[0];
      if(best&&best[0]>=22/b.c.acc&&b.saw[best[1]]&&Math.random()<D.tell) return accuse(S,p,best[1]);
      if(body){ const ls=b.seen[body.i]; const w=S.alive.find(q=>q!==p&&b.seen[q.i]&&ls&&Math.abs(b.seen[q.i].t-ls.t)<2&&S.t-ls.t<25&&hyp(b.seen[q.i].x-ls.x,b.seen[q.i].y-ls.y)<220); if(w&&Math.random()<.85*D.notice){ b.susp[w.i]+=20; return [`${N(S,body.i)} en son ${N(S,w.i)} ile yan yanaydı. Yer: ${ls.r}.`,{k:'acc',j:w.i,w:22}]; } }
      const pal=S.alive.find(q=>q!==p&&b.seen[q.i]&&b.seen[q.i].w>6&&S.t-b.seen[q.i].t<4); if(pal&&Math.random()<.6){ b.susp[pal.i]-=8; return [`${N(S,pal.i)} ile birlikteydik, o temiz.`,{k:'ok',j:pal.i}]; }
      const r=lastRoom(p,S); return Math.random()<.2?[pick(['Ben kimseyi görmedim.','Bir şey görmedim, pas geçelim derim.','Kanıt yoksa kimseyi göndermeyelim.']),null]:[pick([`Ben ${r} tarafındaydım.`,`${r} tarafında görev yapıyordum.`]),{k:'at',r}]; }); } }
function accuse(S,p,j){ const s=p.b.saw[j],n=N(S,j); if(s&&s.k==='kill') return [`${n} yaptı! Gözümle gördüm. Yer: ${s.room}.`,{k:'acc',j,w:70,sure:1}]; if(s&&s.k==='vent') return [`${n} gizli geçide girdi, gördüm! Yer: ${s.room}.`,{k:'acc',j,w:65,sure:1}]; if(s) return [`Geldiğimde ${n} oradaydı. Yer: ${s.room}.`,{k:'acc',j,w:24}]; return [`${n} bana şüpheli geliyor.`,{k:'acc',j,w:14}]; }
const plain=s=>s.toLocaleLowerCase('tr').replace(/[ıİ]/g,'i').replace(/ş/g,'s').replace(/ğ/g,'g').replace(/ç/g,'c').replace(/ö/g,'o').replace(/ü/g,'u').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
// Yazılan serbest cümleden ne dendiğini çıkarır
function parse(S,p,t){ const s=plain(t),j=S.p.findIndex(q=>q!==p&&s.includes(plain(q.name))),r=S.m.named.find(r=>s.includes(plain(r[0]))||s.includes(plain(r[0]).split(' ')[0]));
  if(j>=0&&/nerede/.test(s)) return {k:'q',j}; if(j>=0&&/(temiz|masum|birlikte|degil)/.test(s)) return {k:'ok',j}; if(j>=0&&/(gordum|havaland|gecit|gecid|bayilt|oldur|yapti)/.test(s)) return {k:'acc',j,w:45}; if(j>=0) return {k:'acc',j,w:18}; if(r) return {k:'at',r:r[0]}; if(/nerede/.test(s)) return {k:'q',j:-1}; return null; }
function hear(S,p,t,s){ const M=S.mt; if(!s&&p.human) s=parse(S,p,t); if(!s) return; if(p.human&&s.k==='acc') s.w=Math.min(45,s.w||18); if(s.j!=null&&s.j>=0&&!S.p[s.j]) return;
  const later=(q,f)=>M.q.push({i:q.i,at:rnd(1.2,3),f:()=>{ const r=f(); if(r) S.say(q,r[0],r[1]); }});
  if(s.k==='acc'){ for(const q of S.alive){ if(q===p||q.human||q.i===s.j) continue; const cred=Math.max(.15,1-Math.max(0,q.b.susp[p.i])/80-p.wrong*.3); if(q.b.susp[s.j]<90&&q.b.susp[s.j]>-40) q.b.susp[s.j]+=(s.w||14)*cred*rnd(.6,1)*(q.b.c.k==='şüpheci'?1.3:q.b.c.k==='agresif'?1.15:1); }
    const v=S.p[s.j]; if(v.alive&&!v.human&&(M.def=M.def||{},(M.def[v.i]=(M.def[v.i]||0)+1)<=1)){ v.b.susp[p.i]+=v.imp?0:14; later(v,()=>{ const r=v.imp?lie(S,v,M):lastRoom(v,S); return Math.random()<.5?[`Ben değilim! ${r} tarafındaydım.`,{k:'at',r}]:[`Asıl ${p.name} şüpheli, suçu bana atıyor.`,v.imp||v.b.susp[p.i]>15?{k:'acc',j:p.i,w:10}:null]; }); } }
  else if(s.k==='ok'){ for(const q of S.alive) if(q!==p&&!q.human&&q.b.susp[s.j]<90&&q.b.susp[p.i]<25) q.b.susp[s.j]-=9; }
  else if(s.k==='q'){ const L=s.j>=0?[S.p[s.j]]:shuf(S.alive.filter(q=>!q.human&&q!==p)).slice(0,3); L.forEach(v=>{ if(v.alive&&!v.human) later(v,()=>{ const r=v.imp?lie(S,v,M):lastRoom(v,S); return [`${r} tarafındaydım.`,{k:'at',r}]; }); }); }
  else if(s.k==='at'){ if(p.b.said&&p.b.said.n===S.round&&p.b.said.r!==s.r) S.alive.forEach(q=>{ if(!q.human&&q!==p) q.b.susp[p.i]+=8; }); p.b.said={n:S.round,r:s.r};
    const w=S.alive.find(q=>q!==p&&!q.human&&!q.imp&&q.b.seen[p.i]&&S.t-q.b.seen[p.i].t<14+(S.mt?S.o.disc:0)&&q.b.seen[p.i].r!==s.r&&q.b.seen[p.i].r!=='Koridor'&&!p.trail.slice(-3).some(t=>t.r===s.r));
    if(w&&Math.random()<DIFF[S.o.diff].notice&&!(M.catch)){ M.catch=1; const r=w.b.seen[p.i].r; w.b.susp[p.i]+=18; later(w,()=>[`${p.name}, az önce seni gördüm. Yer: ${r}. Neden yalan söylüyorsun?`,{k:'acc',j:p.i,w:20}]); } } }
function botVote(S,p){ const b=p.b,A=S.alive,D=DIFF[S.o.diff],I=A.filter(q=>q.imp).length,C=A.length-I;
  if(p.imp){ const o=A.filter(q=>!q.imp&&q!==p),cr=A.filter(q=>!q.imp&&!q.human); const av=o.map(q=>[cr.reduce((t,c)=>t+(c===q?0:c.b.susp[q.i]),0)/Math.max(1,cr.length),q.i]).sort((a,c)=>c[0]-a[0])[0]; return av&&(av[0]>16||C-I<=2)?av[1]:-1; }
  const best=A.filter(q=>q!==p).map(q=>[b.susp[q.i],q.i]).sort((a,c)=>c[0]-a[0])[0]; const need=A.length<=4?10:D.vote+b.c.vote; return best&&best[0]>=need?best[1]:-1; }
if(typeof module!=='undefined') module.exports={Sim,SAB,TASKS,LSEC,findPath,los,solidAt,slide,hitBox,plain};
