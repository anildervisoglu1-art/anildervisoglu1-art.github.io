// Haritalarda her karo, görev, onarım noktası ve gizli geçit başlangıçtan yürüyerek ulaşılır mı; her sabotajın çözüm noktası var mı?
const {MAPS,buildMap,T}=require('../js/harita.js'),{SAB,TASKS,hitBox,findPath}=require('../js/motor.js'); let bad=0; const no=(...a)=>{ bad++; console.log('HATA',...a); };
MAPS.forEach((_,k)=>{ const m=buildMap(k),s=new Set(),q=[(m.sp[1]/T|0)*m.W+(m.sp[0]/T|0)]; s.add(q[0]); while(q.length){ const t=q.pop(); for(const d of [1,-1,m.W,-m.W]) if(m.g[t+d]===0&&!s.has(t+d)){ s.add(t+d); q.push(t+d); } }
  for(const p of [...m.st,...m.v]){ if(!s.has((p.y/T|0)*m.W+(p.x/T|0))) no(m.ad,'ulaşılmaz',p.i||'geçit',p.q||[p.x/T,p.y/T]); if(hitBox(m,[],p.x,p.y)) no(m.ad,'sıkışık',p.i||'geçit',p.q||''); if(!findPath(m,...m.sp,p.x,p.y)) no('yol yok',p.i); if(p.i&&p.i[0]!=='!'&&p.i[0]!=='@'&&!TASKS[p.i]) no('bilinmeyen görev',p.i); }
  let u=0; m.g.forEach((v,i)=>{ if(!v&&!s.has(i)) u++; }); if(u) no(m.ad,'kopuk karo',u); for(const x in SAB) for(let a=0;a<SAB[x].pts;a++) if(!m.st.some(z=>z.i==='!'+x+(SAB[x].pts===2?a:''))) no(m.ad,'çözüm noktası yok',x,a);
  const tr=m.st.filter(x=>TASKS[x.i]); console.log(m.ad,'| bölüm',new Set(m.rooms.map(r=>r[0])).size,'| görev',tr.length,'| zorluk',[0,1,2].map(l=>tr.filter(x=>TASKS[x.i][1]===l).length).join('/'));
  if(process.argv[2]) for(let y=0;y<m.H;y++) console.log([...m.g.slice(y*m.W,(y+1)*m.W)].map((v,x)=>v?(v==1?'#':'o'):(m.d[y*m.W+x]>=0?'+':'.')).join('')); });
console.log(bad?bad+' hata':'TAMAM'); process.exit(bad?1:0);
