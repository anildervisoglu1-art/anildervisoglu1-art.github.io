// node test/denge.js [maç] : yalnız botlarla oynatıp dengeyi ölçer
const {Sim}=require('../js/motor.js'); const n=+process.argv[2]||60;
for(const [map,pl,imps] of [[0,10,2],[0,8,2],[0,6,1],[1,10,2]]) for(const diff of [0,1,2]){ const r={},w={crew:0,imp:0}; let T=0,mt=0,long=0,err=0,ejI=0,ejC=0;
  for(let g=0;g<n;g++){ const S=new Sim(map,Array.from({length:pl},(_,i)=>({def:i,name:'P'+i})),{imps,diff,disc:18,...(process.argv[3]?JSON.parse(process.argv[3]):{})}); let last=S.p.map(p=>[p.x,p.y,0]),t=0; const ph={};
    while(S.phase!=='end'&&S.t<1500){ const a=S.phase; S.step(1/30); if(a==='meet'&&S.phase==='eject'&&S.ej.i>=0) S.ej.imp?ejI++:ejC++;
      for(const p of S.p) if(!isFinite(p.x+p.y)) throw 'NaN'; }
    if(S.phase!=='end'){ long++; continue; } w[S.win.w]++; r[S.win.why]=(r[S.win.why]||0)+1; T+=S.t; mt+=S.round; }
  console.log(['merkez','kampüs'][map],pl+' kişi',imps+' hain','zorluk',diff,'banka %'+Math.round(100*w.crew/n),'süre',Math.round(T/n)+'sn','toplantı',(mt/n).toFixed(1),'atılan S/B',ejI,ejC,'bitmeyen',long,JSON.stringify(r)); }
