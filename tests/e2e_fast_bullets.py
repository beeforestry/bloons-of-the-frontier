"""P3 fast bullets in the browser: El Morro first person, 120 enemies, high quality.
Usage: /workspace/.venv-pw/bin/python tests/e2e_fast_bullets.py --url URL [--baseline] [--shot FILE]
Software rendering: timings are not phone/PC FPS."""
import argparse, json, os, sys
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--baseline', action='store_true')
ap.add_argument('--shot', default='')
args = ap.parse_args()
fails, errors = [], []

def check(c, m):
    print(('  ok  ' if c else '  FAIL ') + m, flush=True)
    if not c:
        fails.append(m)

INSTALL = r"""() => {
 const P=__possess.cur, r=P.renderer, S=0.125;
 const B=window.__bench={frames:[],acc:null,yaw:0,base:0};
 const render=r.render.bind(r);
 r.render=(scene,cam)=>{
   const info=r.info, auto=info.autoReset;
   // Count every pass (shadows included) without changing the game's own reset behaviour.
   info.autoReset=false; info.reset();
   try { return render(scene,cam); }
   finally {
     if(B.acc){B.acc.calls+=info.render.calls;B.acc.triangles+=info.render.triangles;}
     info.autoReset=auto;
   }
 };
 const tick=P.tick.bind(P);
 let tickMs=0;
 P.tick=(dt)=>{
   if(B.fixed){P.yaw=B.yaw;P.pitch=B.pitch;}
   const t=performance.now();
   try{return tick(dt);}finally{tickMs+=performance.now()-t;}
 };
 const frame=P.frame.bind(P);
 P.frame=(now)=>{
   if(B.alternate&&P.enemyCull){B.next=!B.next;P.enemyCull.walls.enabled=B.next;}
   const mode=!!(P.enemyCull&&P.enemyCull.walls.enabled);
   const farBefore=P.farSh?P.farSh.stats.draws:0;
   B.acc={calls:0,triangles:0}; tickMs=0;
   try{return frame(now);}
   finally{
     const c=P.enemyCull;
     const cull=c&&c.enabled?c.stats.ms:0;
     B.frames.push({...B.acc,mode,far:!!(P.farSh&&P.farSh.stats.draws!==farBefore),update:tickMs+cull,tick:tickMs,cull,
       stats:c?{...c.stats,walls:c.walls?{...c.walls.stats}:null}:null});
     if(B.frames.length>200)B.frames.shift();
     B.acc=null;
   }
 };
}"""

ARRANGE = r"""(dist) => {
 const P=__possess.cur,g=P.g,B=__bench,S=.125,u=P.obj;
 g.paused=true;
 const es=[...__overrun.ov.mobs].filter(e=>e.alive);
 const place=(ux,uy,a,i)=>{
   const row=Math.floor(i/12),col=i%12;
   const f=dist+row*6,side=(col-5.5)*8;
   return [ux+Math.cos(a)*f-Math.sin(a)*side,uy+Math.sin(a)*f+Math.cos(a)*side];
 };
 // Search for a flat open stretch: the starting bastion is narrow and overlooks lower ground.
 let chosen=B.chosen;
 if(!chosen){
   const candidates=[[u.x,u.y],[1820,1520],[2208,1488],[2501,1990],[2600,1800]];
   for(let x=g.map.width*.2;x<=g.map.width*.8;x+=160)
     for(let y=g.map.height*.2;y<=g.map.height*.8;y+=160)candidates.push([x,y]);
   const scored=[];
   for(const [ux,uy] of candidates){
     const ground=P.standAt(ux,uy);
     if(g.map && g.isWater?.(ux,uy))continue;
     for(let k=0;k<16;k++){
       const a=k/16*Math.PI*2;
       let bad=0;
       for(const i of [0,6,11,60,66,71,108,114,119]){
         const [x,y]=place(ux,uy,a,i);
         if(Math.abs(P.standAt(x,y)-ground)>1)bad++;
       }
       for(let t=1;t<5;t++){
         if(Math.abs(P.standAt(ux+Math.cos(a)*dist*t/5,uy+Math.sin(a)*dist*t/5)-ground)>1)bad++;
       }
       if(bad<=1)scored.push({ux,uy,a,ground,bad});
     }
   }
   let best=null;
   // Prefer candidates already near the start, then check line of sight.
   scored.sort((x,y)=>x.bad-y.bad);
   for(const c of scored.slice(0,100)){
     const eye=P.eye().clone().set(c.ux*S,c.ground+1.65,c.uy*S);
     let clear=0;
     for(const i of [0,6,11,60,66,108,114,119]){
       const [x,y]=place(c.ux,c.uy,c.a,i);
       const d=eye.clone().set(x*S,P.standAt(x,y)+.8,y*S).sub(eye);
       const len=d.length();d.normalize();
       if(!P.occl.hit(eye,d,len-.3))clear++;
     }
     const score=clear-c.bad*2;
     if(!best||score>best.score)best={...c,score};
     if(score===8)break;
   }
   if(!best)throw new Error('No open ground found for the benchmark crowd');
   chosen=B.chosen=best;
 }
 __overrun.teleport(chosen.ux,chosen.uy);
 u.x=chosen.ux;u.y=chosen.uy;
 const a=chosen.a;
 es.forEach((e,i)=>{const [x,y]=place(u.x,u.y,a,i);e.x=x;e.y=y;});
 const tx=u.x+Math.cos(a)*(dist+24),ty=u.y+Math.sin(a)*(dist+24);
 P.aimAt(tx,ty,P.standAt(tx,ty)+.7);
 B.base=P.yaw;B.yaw=P.yaw;B.pitch=P.pitch;B.fixed=true;
 return {enemies:es.length,...chosen};
}"""

def wait_frames(pg, n=3, timeout=90):
    start = pg.evaluate("() => { __bench.mark=__bench.frames.length; __bench.seq=(__bench.seq||0); return 0; }")
    pg.evaluate("() => { __bench.frames.length=0; }")
    pg.wait_for_function("n => __bench.frames.filter(f=>f.calls>0).length>=n", arg=n, timeout=timeout*1000, polling=100)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'),headless=True,
        args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx=browser.new_context(viewport={'width':320,'height':200},device_scale_factor=1)
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg=ctx.new_page()
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('console',lambda m:errors.append(m.text) if m.type=='error' or 'Shader Error' in m.text else None)
    E=pg.evaluate
    base=args.url.split('?')[0].rstrip('/')
    pg.goto(base+'/index.html?fpq=high',timeout=60000)
    pg.wait_for_function("document.querySelector('#menu-survival') && !document.querySelector('#menu-survival').disabled",timeout=120000)
    E("() => document.querySelector('#menu-survival').click()")
    pg.wait_for_selector('#ov-map',state='attached')
    E("""() => {for(const [id,v] of [['ov-map','morro'],['ov-bots','0'],['ov-time','day']]){
       const s=document.getElementById(id);s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}));}
       document.querySelector('#ov-solo').click();}""")
    pg.wait_for_selector('.ov-pick[data-cls=marine]',state='attached')
    E("() => document.querySelector('.ov-pick[data-cls=marine]').click()")
    pg.wait_for_function('window.__possess?.cur?.worldReady && __possess.cur.curtainDone && __possess.cur.drawn',timeout=120000)
    E(INSTALL)
    E("""() => {const o=__overrun,P=__possess.cur,g=P.g;o.noSpawn(true);o.noEvents(true);o.killMobs();
       if(g.dayMix){g.cycleRate=0;g.cycleShift+=(.25-g.dayMix.u)*300;}
       for(const id of ['scavenger','hunter','charger'])o.spawnNear(id,40,240);
       for(const e of o.ov.mobs){e.hp=e.maxHp=1e9;}
       P.obj.safeUntil=1e9;
    }""")
    print('setup',E(ARRANGE,240),flush=True)
    pg.wait_for_function("""() => {const P=__possess.cur;let n=0;
       for(const id of ['scavenger','hunter','charger']){const s=P.enemySets.get(id);if(s)n+=s.parts[0]?.count? s.parts[0].count:0;if(s?.far)n+=s.far.parts[0]?.count||0;}
       return n>=120;}""",timeout=60000)
    pg.wait_for_timeout(2500)
    wait_frames(pg,2)
    state=E("() => ({map:__possess.cur.g.map.id,quality:__possess.cur.vm.quality,curtain:__possess.cur.curtainDone,mobs:[...__overrun.ov.mobs].filter(e=>e.alive).length,draws:__bench.frames.filter(f=>f.calls>0).length})")
    print('state',json.dumps(state),flush=True)
    check(state['map']=='morro' and state['quality']=='high' and state['mobs']==120 and state['curtain'] and state['draws']>0,'El Morro high quality rendered with 120 enemies')

    result=E(r"""() => {
      const P=__possess.cur,g=P.g,u=P.obj,B=__bench;
      g.paused=true;
      const a=B.chosen.a, K=Math.min(1,.05/(g.map.mpp??.05));
      const e=[...__overrun.ov.mobs].find(e=>e.alive&&e.data.id==='scavenger');
      const saved=g.enemies;
      const t=u.t(g);
      const manual=u.manual;
      const oldManual={...manual};
      const fire=()=>{
        g.projectiles.length=0;
        u.manual={...oldManual,aim:a,target:null,assist:0,reach:undefined,skim:[0,2000,2000]};
        g.manualUnitAttack(u,{...t,stats:{...t.stats,range:Math.max(t.stats.range,1000)},weapon:{...t.weapon,hitscan:false,projectile:'dart',splash:undefined}});
        u.manual=manual;
        return g.projectiles[0];
      };
      const first=fire();
      if(!first)throw new Error('Possessed trooper did not fire a projectile');
      const Proj=first.constructor;
      const out={};
      const place=(x,y)=>{e.x=x;e.y=y;e.hp=e.maxHp=1e9;e.shield=0;};
      for(const mode of ['first-person','tactical']){
        let hits=0;const damage=new Set();
        for(let i=0;i<10;i++){
          g.enemies=[e];
          const p=mode==='first-person'?fire():new Proj({kind:'dart',x:u.x,y:u.y,angle:a,speed:800,damage:10,type:'sharp',pierce:1});
          const x=p.x,y=p.y,step=p.o.speed*.1;
          const d=30+((i+.5)/10)*step;
          place(x+Math.cos(p.angle)*d,y+Math.sin(p.angle)*d);
          p.update(g,.1);
          if(e.hp<1e9){hits++;damage.add(+(1e9-e.hp).toFixed(3));}
        }
        out[mode]={hits,damage:[...damage]};
      }
      // A near miss must still miss.
      g.enemies=[e];
      place(u.x+Math.cos(a)*40-Math.sin(a)*40,u.y+Math.sin(a)*40+Math.cos(a)*40);
      const miss=new Proj({kind:'dart',x:u.x,y:u.y,angle:a,speed:800,damage:10,type:'sharp',pierce:1,tight:K,live:[0,2000]});
      miss.update(g,.1);out.miss=e.hp===1e9;
      // Hitscan remains immediate.
      place(u.x+Math.cos(a)*40,u.y+Math.sin(a)*40);
      g.beam({x:u.x,y:u.y},e,10,'ballistic',1,'#ffe08a',0);
      out.hitscan=e.hp<1e9;

      // CPU cost of projectile checks with 120 enemies and 30 projectiles.
      g.enemies=saved;
      g.projectiles.length=0;
      const ps=Array.from({length:30},(_,i)=>new Proj({kind:'dart',x:u.x,y:u.y,angle:a+Math.PI,speed:800,damage:1,type:'sharp',pierce:1,...(i%2?{tight:K,live:[0,100000]}:{})}));
      const times=[];
      for(let r=0;r<15;r++){
        const t0=performance.now();
        for(let k=0;k<10;k++)for(const p of ps){p.x=u.x+Math.cos(a)*20;p.y=u.y+Math.sin(a)*20;p.life=2;p.angle=a+Math.PI;p.update(g,1/60);}
        times.push((performance.now()-t0)/10);
      }
      times.sort((x,y)=>x-y);out.projectileMs=+times[7].toFixed(4);
      out.enemies=g.enemies.filter(e=>e.alive).length;
      g.projectiles.length=0;
      return out;
    }""")

    print('result',json.dumps(result),flush=True)
    if not args.baseline:
        for mode in ['first-person','tactical']:
            check(result[mode]['hits']==10,f"{mode}: fast shots hit {result[mode]['hits']}/10 enemies at dt 100 ms")
    check(result['miss'],'a shot beside the enemy still misses')
    check(result['hitscan'],'hitscan still hits immediately')
    check(result['enemies']==120,'120 enemies present during projectile timing')

    if args.shot:
        E(ARRANGE,80)
        E("() => {const b=document.getElementById('pm-resume');if(b){let p=b;while(p.parentElement&&p.parentElement.id!=='possess-root'&&!p.parentElement.classList.contains('show')&&p.parentElement!==document.body)p=p.parentElement;if(p)p.style.visibility='hidden';} }")
        pg.set_viewport_size({'width':1100,'height':700})
        wait_frames(pg,3)
        data=E(r"""() => new Promise(resolve=>{
          const P=__possess.cur,frame=P.frame;
          P.frame=function(now){
            try{return frame(now);}
            finally{if(P.drawn){P.frame=frame;resolve(P.renderer.domElement.toDataURL('image/png').split(',')[1]);}}
          };
        })""")
        import base64
        os.makedirs(os.path.dirname(os.path.abspath(args.shot)),exist_ok=True)
        with open(args.shot,'wb') as f:f.write(base64.b64decode(data))
        print('screenshot',args.shot,flush=True)

    worst=[e for e in errors if 'Failed to load resource' not in e]
    check(not worst,f'no browser errors {worst[:5]}')
    browser.close()

print('ALL OK' if not fails else f'FAILS: {len(fails)}')
sys.exit(1 if fails else 0)
