"""P2: lighter far-distance balloons and bosses. Use --baseline for the build before P2.
Usage: /workspace/.venv-pw/bin/python tests/e2e_perf_p2.py --url URL [--baseline] [--out DIR] [--json FILE] [--shot FILE] [--quick]
Software rendering: update times are not phone/PC FPS."""
import argparse, base64, io, json, os, sys, time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--baseline', action='store_true')
ap.add_argument('--out', default='/tmp/bof_perf_p2')
ap.add_argument('--json', default='')
ap.add_argument('--shot', default='')
ap.add_argument('--profile', action='store_true')
ap.add_argument('--quick', action='store_true', help='live run: measure, compare one view and take a screenshot')
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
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

def measure(pg, direction, mode=None):
    pg.evaluate("""([direction,mode]) => {
      const B=__bench,P=__possess.cur;
      B.yaw=B.base+(direction==='away'?Math.PI:0);
      P.yaw=B.yaw;P.pitch=direction==='away'?0:B.pitch;
      if(mode!==null&&P.enemyCull)P.enemyCull.enabled=mode;
    }""", [direction, mode])
    wait_frames(pg, 1)
    wait_frames(pg, 3 if mode is None else 1, timeout=90)
    fs = pg.evaluate("() => __bench.frames.filter(f=>f.calls>0).slice(-3)")
    def med(k):
        v=sorted(f[k] for f in fs)
        return v[len(v)//2]
    res={k:round(med(k),3) for k in ['calls','triangles','update','tick','cull']}
    res['stats']=fs[-1]['stats']
    return res

def capture(pg):
    # Read the canvas immediately after a normal frame, before WebGL discards it.
    data=pg.evaluate(r"""() => new Promise(resolve=>{
      const P=__possess.cur,frame=P.frame;
      P.frame=function(now){
        try { return frame(now); }
        finally {
          if(P.drawn){
            P.frame=frame;
            resolve(P.renderer.domElement.toDataURL('image/png').split(',')[1]);
          }
        }
      };
    })""")
    return Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')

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
    state=E("() => ({map:__possess.cur.g.map.id,quality:__possess.cur.vm.quality,curtain:__possess.cur.curtainDone,day:__possess.cur.g.dayMix,mobs:[...__overrun.ov.mobs].filter(e=>e.alive).length})")
    print('state',json.dumps(state),flush=True)
    check(state['quality']=='high' and state['mobs']==120 and state['curtain'],'El Morro high quality with 120 enemies after loading')



    # Keep the simulation frozen; freeze the player's safety display for screenshots.
    E("() => {__possess.cur.g.paused=true;}")
    hide_pause = "() => { for (const el of document.querySelectorAll('#pm-resume')) { let p=el; while(p.parentElement && p.parentElement.id!=='possess-root' && !p.parentElement.classList.contains('show') && p.parentElement!==document.body) p=p.parentElement; if(p) p.style.visibility='hidden'; } }"

    result={'state':state,'views':{},'lod':{}}
    lod = """() => {
      const P=__possess.cur,t=g=>(g.index?g.index.count:g.attributes.position.count)/3,sets={},bosses=[];
      for(const [id,s] of P.enemySets){
        const n=s.parts[0]?.count||0,f=s.far?.parts[0]?.count||0;
        if(n||f)sets[id]={near:t(s.parts[0].geometry),n,far:s.far?t(s.far.parts[0].geometry):null,f,
          shadows:s.far?s.parts.every((m,i)=>m.castShadow===s.far.parts[i]?.castShadow):true};
      }
      for(const [e,m] of P.bossModels)if(e.alive){
        let tris=0,shadow=true;m.traverse(o=>{if(o.isMesh){tris+=t(o.geometry);shadow &&= o.castShadow;}});
        bosses.push({id:e.data.id,tris,shadow,far:!!(P.farWas&&P.farWas.has(e)),d:Math.round(Math.hypot(m.position.x-P.camera.position.x,m.position.z-P.camera.position.z)),
          size:m.userData.size?Math.round(Math.max(m.userData.size.x,m.userData.size.h)*Math.abs(m.scale.y)*10)/10:null,
          limbs:P.bossLimbs.get(e.data.id)?.length??null});
      }
      return {sets,bosses,cull:!!P.enemyCull?.enabled,walls:!!P.enemyCull?.walls?.enabled};
    }"""

    def view(name, away=False):
        E("""away=>{const B=__bench,P=__possess.cur;B.yaw=B.base+(away?Math.PI:0);P.yaw=B.yaw;B.away=away;if(away){B.keepPitch=B.keepPitch??B.pitch;B.pitch=0;}else if(B.keepPitch!==undefined&&B.keepPitch!==null){B.pitch=B.keepPitch;delete B.keepPitch;}}""", away)
        wait_frames(pg,2)
        wait_frames(pg,4)
        fs=E("() => __bench.frames.filter(f=>f.calls>0&&!f.far)")
        if not fs: fs=E("() => __bench.frames.filter(f=>f.calls>0)")
        med=lambda k: sorted(f[k] for f in fs)[len(fs)//2]
        r={k:round(med(k),3) for k in ['calls','triangles','update','tick','cull']}
        r['lod']=E(lod)
        result['views'][name]=r
        print(name,json.dumps({k:v for k,v in r.items() if k!='lod'}),flush=True)
        print('  lod',json.dumps(r['lod']),flush=True)
        return r

    def set_crowd(ids, dist):
        E("() => {__bench.frames.length=0;}")
        E("""() => {const B=__bench;if(B.keepPitch!==undefined&&B.keepPitch!==null){B.pitch=B.keepPitch;delete B.keepPitch;}}""")
        if ids:
            E("""ids=>{const o=__overrun;o.killMobs();for(const id of ids)o.spawnNear(id,1,240);for(const e of o.ov.mobs){e.hp=e.maxHp=1e9;}}""",ids)
        print('place',E(ARRANGE,dist),flush=True)
        pg.wait_for_timeout(1500)
        wait_frames(pg,2)

    view('bugs 30m toward')
    view('bugs 30m away',True)
    E(ARRANGE,480)
    E("() => {const B=__bench; if(B.keepPitch!==undefined) delete B.keepPitch;}")
    wait_frames(pg,2)
    view('bugs 60m toward')

    bloons=['red','blue','green','yellow','pink','lead','ceramic']
    ids=(bloons*17+['red'])
    set_crowd(ids,240)
    # 80 px/unit? previous test: 240 = 30 m, so 8 units per metre
    pg.wait_for_timeout(1500)
    view('balloons 30m toward')
    view('balloons 30m away',True)

    set_crowd(None,480)
    view('balloons 60m toward')

    set_crowd(None,32)
    near=view("balloons 4m toward")
    if not args.baseline:
        check(all(v['f']==0 for k,v in near['lod']['sets'].items() if k in bloons),'nearby balloons use their full models')
        farv=result['views']['balloons 30m toward']['lod']['sets']
        check(sum(v['f'] for k,v in farv.items() if k in bloons)>60,'distant balloons use lighter models')
        check(all(v['far'] is not None and v['far']<v['near'] for k,v in farv.items() if k in bloons),'each balloon type has a lighter far mesh')

    # 120 enemies again: six bosses plus 114 bugs.
    bosses=['moab','boss_scarab','boss_leviathan','boss_dreadnought','boss_zeppelin','bile_titan']
    mixed=bosses+(bloons*17+['red','blue'])[:114]
    set_crowd(mixed,400)
    try:
        pg.wait_for_function("""n=>{const P=__possess.cur;return [...P.bossModels].filter(([e,m])=>e.alive&&m.userData.glb).length>=n;}""",arg=6,timeout=60000)
    except Exception as ex:
        print('boss wait',str(ex)[:200],flush=True)
    pg.wait_for_timeout(3000)
    E(ARRANGE,400)
    wait_frames(pg,2)
    bv=view('bosses and balloons 50m toward')
    l=bv['lod']
    check(l['cull'] and l['walls'],'P1 camera culling and P1b wall occlusion remain enabled')
    check(all(v['shadows'] for v in l['sets'].values()),'far instances cast the same shadows as near ones')
    if not args.baseline:
        check(len(l['bosses'])==6,'all six bosses are present')
        check(any(b['far'] for b in l['bosses']),'distant bosses use lighter models')
        check(all(b['limbs'] is not None for b in l['bosses']),'boss limb data is preserved')
        # Hysteresis: a balloon that is far stays far at 18.5 m and returns to full detail below 17 m.
        h=E("""() => new Promise(resolve=>{
          const P=__possess.cur,B=__bench,u=P.obj,a=B.chosen.a;
          const e=[...__overrun.ov.mobs].find(e=>e.alive&&e.data.id==='red');
          const out=[],steps=[25,18.5,15,18.5,25];let i=0;
          const f=P.tick;
          const place=d=>{e.x=P.camera.position.x/.125+Math.cos(a)*d/.125;e.y=P.camera.position.z/.125+Math.sin(a)*d/.125;};
          P.tick=function(dt){if(i<steps.length)place(steps[i]);const r=f.call(this,dt);
            if(i<steps.length){out.push([steps[i],P.farWas.has(e)]);i++;}
            if(i>=steps.length){P.tick=f;resolve(out);} return r;};
        })""")
        print('hysteresis',h,flush=True)
        check([x[1] for x in h]==[True,True,False,False,True],'balloon LOD switches with hysteresis')

    if args.shot:
        pg.set_viewport_size({'width':1100,'height':700})
        E(ARRANGE,240)
        E("() => {const B=__bench;if(B.keepPitch!==undefined&&B.keepPitch!==null){B.pitch=B.keepPitch;delete B.keepPitch;} B.yaw=B.base;const b=document.getElementById('pm-resume');if(b)b.click(); __possess.cur.g.paused=true;}")
        wait_frames(pg,3)
        capture(pg).save(args.shot)
        print('screenshot',args.shot,flush=True)

    if not args.baseline and not args.quick:
        # Same frozen frame: compare actual images with the new far models on and with every model forced to full detail.
        E(ARRANGE,400)
        wait_frames(pg,2)
        pair=E(r"""() => new Promise(resolve=>{
          const P=__possess.cur,frame=P.frame,tick=P.tick;
          P.frame=function(now){
            P.frame=frame;
            try{
              frame(now);const on=P.renderer.domElement.toDataURL('image/png').split(',')[1];
              const saved=[];for(const [id,s] of P.enemySets)if(/^(red|blue|green|yellow|pink|lead|ceramic)$/.test(id)&&s.far){saved.push([id,s.far]);s.far=null;}
              const bs=[];for(const [id,g] of P.bossFar)bs.push([id,g]);
              P.tick=function(dt){const r=tick.call(this,dt);for(const [e,m] of P.bossModels)for(const [q,near,far] of (m.userData.lodPair||[]))q.geometry=near;return r;};
              frame(P.last);const off=P.renderer.domElement.toDataURL('image/png').split(',')[1];
              P.tick=tick;for(const [id,f] of saved)P.enemySets.get(id).far=f;
              // The full-detail frame wrote every balloon into the near arrays; rebuild the normal frame.
              frame(P.last);
              resolve([off,on]);
            }catch(e){P.tick=tick;resolve({error:String(e.stack||e)});}
          };
        })""")
        if not isinstance(pair,list):
            check(False,f'visual comparison: {pair}')
        else:
            imgs=[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in pair]
            for mode,img in zip(['full','far'],imgs):img.save(os.path.join(args.out,f'compare_{mode}.png'))
            diff=ImageChops.difference(imgs[0],imgs[1]).convert('L')
            changed=sum(diff.histogram()[25:])/(imgs[0].width*imgs[0].height)
            print(f'  visual difference {changed*100:.3f}%',flush=True)
            check(changed<.03,'far versions closely match the full-detail image')

    worst=[e for e in errors if 'Failed to load resource' not in e]
    check(not worst,f'no browser errors {worst[:5]}')
    if args.json:
        with open(args.json,'w') as f:json.dump(result,f,indent=2)
    browser.close()

print('ALL OK' if not fails else f'FAILS: {len(fails)}')
sys.exit(1 if fails else 0)
