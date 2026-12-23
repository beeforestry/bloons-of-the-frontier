// t199: random walkers (normal and very slow frames) push at every wall in first person and must never get through or up one, walk
// out to sea or reach the map's edge. Jumping down is allowed since t209 (tests/e2e_reach.mjs checks that you can get everywhere). Usage: npm run build && node tests/e2e_walls.mjs <morro|tropical> [marine|warthog] [seconds]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'); const [,, map='morro', kind='marine', secs='40']=process.argv, dist=process.env.DIST??path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))),'dist'); const port=7300+Math.floor(Math.random()*600);
const srv = spawn('python3',['-m','http.server',String(port),'-d',dist],{stdio:'ignore'}); await new Promise(r=>setTimeout(r,700));
const b = await chromium.launch(), pg = await b.newPage({viewport:{width:320,height:200}}); pg.on('pageerror',e=>console.log('ERR',e.message)); await pg.addInitScript(()=>localStorage.setItem('bof.tutorialDone','1'));
await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=low&phys=0`); await pg.waitForFunction(()=>window.__game);
await pg.evaluate((k)=>{const H=window.__game,g=H.g; g.res.add(9999);g.res.add(999,'scrap');g.techBonus=3;g.popBonus=60;g.deployCd={}; H.deploy(k,g.hq.x-120,g.hq.y+60); H.selectSquad(g.squads.length-1);},kind);
await pg.waitForSelector('#sp-possess',{timeout:9000}).catch(()=>{}); await pg.waitForTimeout(1200); await pg.evaluate(()=>document.querySelector('#sp-possess').click());
await pg.waitForFunction((m)=>{const c=window.__possess?.cur;return c&&(m!=='morro'||c.fort)&&c.occl&&!c.occl.pending;},map,{timeout:60000}); await pg.waitForTimeout(1500);
const r = await pg.evaluate((secs)=>{
 const g=window.__game.g,P=window.__possess.cur,o=P.obj,S=g.map.mpp,V=P.v2.constructor; window.requestAnimationFrame=()=>0; g.paused=true;
 P.occl.pump(1e5); const fh=(x,y)=>P.__h?P.__h(x,y):null; const out={wall:[],drop:[],edge:[],water:[],n:0,dist:0,blocked:0};
 let sd=7;const R=()=>((sd=(sd*16807)%2147483647)/2147483647);
 const H=(x,y)=>P.standAt(x,y); 
 const hit=(x0,y0,x1,y1,up)=>{const a=new V(x0*S,H(x0,y0)+up,y0*S),d=new V((x1-x0)*S,H(x1,y1)<H(x0,y0)-.55?0:H(x1,y1)-H(x0,y0),(y1-y0)*S),L=d.length();if(L<1e-4)return null;const h=P.occl.hit(a,d.divideScalar(L),L+.05);return h&&!h.back&&Math.abs(h.normal.y)<.5?h:null;}; // through its front: coming out of one from behind is allowed
 // t211: is the camera inside something solid? (most of what is around it is seen from behind)
 const inside=(x,y)=>{const h=H(x,y);let b=0,f=0;for(let i=0;i<8;i++){const an=i*Math.PI/4,q=P.occl.hit(new V(x*S,h+1.6,y*S),new V(Math.cos(an),0,Math.sin(an)),2.5);if(q){if(q.back)b++;else f++;}}return b>=5&&b>f;}; out.inside=[];
 const starts=[]; for(let y=60;y<g.map.height;y+=70)for(let x=60;x<g.map.width;x+=70)if(g.walkable(x,y)&&!g.isWaterAt(x,y)&&!inside(x,y))starts.push([x,y]);
 const T0=performance.now(); let w=0; const vm=o.t??o.squad.data.tiers[0], sp=(o.data.tiers[0].stats.speed);
 while(performance.now()-T0<secs*1000){ const st=starts[Math.floor(R()*starts.length)]; o.x=st[0];o.y=st[1]; o.manual={mx:0,my:0,aim:0,fire:false,sprint:R()<.6}; const dt=R()<.5?1/60:.1; let a=R()*6.28; w++; const s0=st; let far=0;
  for(let k=0,T=0;T<14;k++,T+=dt){ if(R()<dt*.5)a+= (R()-.5)*2.5; const px=o.x,py=o.y; const q=P.climbFilter(Math.cos(a),Math.sin(a)); o.manual.mx=q[0];o.manual.my=q[1]; let left=dt; while(left>1e-6){const d=Math.min(1/60,left);left-=d;o.updateManual(g,d,o.data.tiers[0],sp);}
   const m=Math.hypot(o.x-px,o.y-py)*S; out.n++; far=Math.max(far,Math.hypot(o.x-st[0],o.y-st[1])*S); out.dist+=m; if(m<1e-3){out.blocked++;if(R()<.15)a+=1.2;continue;}
   if(k%(dt>.05?3:18)===0&&inside(o.x,o.y))out.inside.push([Math.round(o.x),Math.round(o.y),0,0,w,dt>.05?'slow':'fast']); // every 0.3 s
   const dh=H(px,py)-H(o.x,o.y), c=[Math.round(px),Math.round(py),Math.round(o.x),Math.round(o.y),+dh.toFixed(1),dt>.05?'slow':'fast'];
   if(dh>1.0&&dh/m>1.6)out.drop.push(c); if(-dh>1.25&&-dh/m>1.6)(out.rise??=[]).push(c);
   if(hit(px,py,o.x,o.y,.9)&&hit(px,py,o.x,o.y,1.3)){const h=hit(px,py,o.x,o.y,.9);out.wall.push([...c,h.obj??'']);}
   if(g.isWaterAt(o.x,o.y)&&P.standAt(o.x,o.y,true)<g.map.terrain.water-.9&&P.standAt(st[0],st[1],true)>g.map.terrain.water){out.water.push(c);break;} if(o.x<16||o.y<16||o.x>g.map.width-16||o.y>g.map.height-16){out.edge.push(c);break;} } if(far<2)(out.stuck??=[]).push([st[0],st[1],0,0,0,dt>.05?'slow':'fast']); }
 return {...out,w}; },+secs);
const sum=(k)=>{const a=r[k]??[],m={};for(const c of a){const q=(Math.round(c[0]/50)*50)+','+(Math.round(c[1]/50)*50);m[q]=(m[q]||0)+1;}return `${k} ${a.length} (slow ${a.filter(c=>c[5]==='slow').length}) at `+Object.entries(m).sort((x,y)=>y[1]-x[1]).slice(0,14).map(([p,n])=>p+'×'+n).join('  ')+(a[0]?'\n    e.g. '+a.slice(0,5).map(c=>JSON.stringify(c)).join(' '):'');};
console.log(map,kind,'walks',r.w,'km',(r.dist/1000).toFixed(1),'steps',r.n,'blocked',r.blocked); for(const k of ['inside','wall','drop','rise','water','edge','stuck'])console.log(' ',sum(k)); await b.close();srv.kill();
const n=(k)=>(r[k]??[]).length, km=r.dist/1000, bad=[]; if(n('wall')>km*.6+1)bad.push('walls'); if(n('inside')>r.w*.05)bad.push('inside walls'); for(const k of ['water','edge'])if(n(k)>1)bad.push(k); if(n('rise')>km*.4+1)bad.push('climbs walls'); if(n('stuck')>r.w*.04)bad.push('stuck'); if(r.dist<3000)bad.push('hardly walked');
console.log(bad.length?'FAIL: '+bad.join(', '):'PASS'); process.exit(bad.length?1:0);
