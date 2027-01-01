"""P1b: conservative occlusion behind El Morro walls. Before = P1 camera culling; after = P1 plus wall occlusion.
Usage: /workspace/.venv-pw/bin/python tests/e2e_perf0101.py --url URL [--baseline] [--out DIR] [--json FILE]
Software rendering on this box: the timings are CPU update times, never phone/PC FPS."""
import argparse, base64, io, json, os, sys, time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--baseline', action='store_true')
ap.add_argument('--out', default='/tmp/bof_perf0101')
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
    pg.wait_for_selector('#menu-survival',state='attached',timeout=60000)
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
       g.cycleRate=0;g.cycleShift+=(.25-g.dayMix.u)*300;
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


    WALL = r"""(mode) => {
      const P=__possess.cur,B=__bench,S=.125,u=P.obj;
      const w=P.scene.getObjectByName('morro_wall_faces');
      const pos=w.geometry.attributes.position;
      const point=i=>P.camera.position.clone().fromBufferAttribute(pos,i).applyMatrix4(w.matrixWorld);
      const es=[...__overrun.ov.mobs].filter(e=>e.alive);
      // A tall wall on the outer side of the fort: find a standing point below it and put the crowd behind it.
      let chosen=B.wall;
      if(!chosen){
        let best=null;
        for(const s of w.userData.occluderQuads){
          const T0=point(s),B0=point(s+1),T1=point(s+2),B1=point(s+3);
          const top=T0.clone().add(T1).multiplyScalar(.5),bot=B0.clone().add(B1).multiplyScalar(.5);
          if(top.y-bot.y<8)continue;
          const d=T1.clone().sub(T0);d.y=0;d.normalize();
          const out=bot.clone().sub(top);out.y=0;if(out.length()<.1)continue;out.normalize();
          const eye=bot.clone().addScaledVector(out,8);
          const eh=P.standAt(eye.x/S,eye.z/S);
          if(Math.abs(eh-(bot.y+1))>3||P.g.isWater?.(eye.x/S,eye.z/S))continue;
          eye.y=eh+1.65;
          let blocked=0,water=0;
          for(const i of [0,6,11,54,60,65,108,114,119]){
            const row=Math.floor(i/12),col=i%12;
            const p=top.clone().addScaledVector(out,-(3+row*2)).addScaledVector(d,(col-5.5)*1.6);
            p.y=P.standAt(p.x/S,p.z/S)+.8;
            if(P.g.isWater?.(p.x/S,p.z/S))water++;
            const dir=p.clone().sub(eye),len=dir.length();dir.normalize();
            if(P.occl.hit(eye,dir,len-.1))blocked++;
          }
          const score=blocked-water*2+Math.min(20,T0.distanceTo(T1))/20;
          if(!best||score>best.score)best={s,score,blocked,eye:eye.toArray(),top:top.toArray(),bot:bot.toArray(),out:out.toArray(),d:d.toArray()};
        }
        if(!best)throw new Error('No wall scenario found');
        chosen=B.wall=best;
      }
      const V=P.camera.position.constructor;
      const eye=new V(...chosen.eye),top=new V(...chosen.top),out=new V(...chosen.out),d=new V(...chosen.d);
      __overrun.teleport(eye.x/S,eye.z/S);u.x=eye.x/S;u.y=eye.z/S;
      es.forEach((e,i)=>{
        const row=Math.floor(i/12),col=i%12;
        const p=top.clone().addScaledVector(out,-(3+row*2)).addScaledVector(d,(col-5.5)*1.6);
        e.x=p.x/S;e.y=p.z/S;
      });
      P.aimAt(top.x/S,top.z/S,(top.y+chosen.bot[1])/2);
      B.yaw=P.yaw;B.pitch=P.pitch;B.fixed=true;
      return chosen;
    }"""

    def setmode(on):
        E("(on)=>{__possess.cur.enemyCull.enabled=true;__possess.cur.enemyCull.walls.enabled=on;}",on)

    def compare(name, off=0):
        E("""off=>{const B=__bench,P=__possess.cur;P.enemyCull.enabled=true;B.yaw+=off;P.yaw=B.yaw;}""",off)
        wait_frames(pg,2)
        E("() => {__bench.frames.length=0;__bench.alternate=true;}")
        wait_frames(pg,6)
        for _ in range(8):
            fs=E("() => __bench.frames.filter(f=>f.calls>0&&!f.far)")
            if sum(not f['mode'] for f in fs) >=3 and sum(bool(f['mode']) for f in fs)>=3:break
            pg.wait_for_timeout(300)
        E("() => {__bench.alternate=false;}")
        def summary(xs):
            med=lambda k:sorted(f[k] for f in xs)[len(xs)//2]
            r={k:round(med(k),3) for k in ['calls','triangles','update','tick','cull']}
            r['stats']=xs[-1]['stats'];return r
        before=summary([f for f in fs if not f['mode']])
        after=summary([f for f in fs if f['mode']])
        print(name,'before',json.dumps(before),flush=True)
        print(name,'after ',json.dumps(after),flush=True)
        return before,after

    def images(name):
        pair=E(r"""() => new Promise(resolve=>{
          const P=__possess.cur,frame=P.frame;
          P.frame=function(now){
            P.frame=frame;
            try{
              P.enemyCull.enabled=false;frame(now);
              const off=P.renderer.domElement.toDataURL('image/png').split(',')[1];
              P.enemyCull.enabled=true;P.enemyCull.walls.enabled=true;frame(P.last);
              const on=P.renderer.domElement.toDataURL('image/png').split(',')[1];
              resolve([off,on]);
            }catch(e){resolve({error:String(e.stack||e)});}
          };
        })""")
        if not isinstance(pair,list):
            check(False,f'{name}: capture {pair}');return 1
        imgs=[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in pair]
        for mode,img in zip(['off','on'],imgs):img.save(os.path.join(args.out,f'{name}_{mode}.png'))
        diff=ImageChops.difference(imgs[0],imgs[1]).convert('L')
        changed=sum(diff.histogram()[25:])/(imgs[0].width*imgs[0].height)
        print(f'  {name}: changed pixels {changed*100:.3f}%',flush=True)
        check(changed<.005,f'{name}: image matches the unculled scene')
        setmode(True)
        return changed

    check(E("() => !!__possess.cur.enemyCull.walls"),'wall occlusion is present')
    result={'state':state,'before':{},'after':{},'diff':{}}
    for d in ['toward','walls','away']:
        if d=='walls':
            print('wall scenario',E(WALL,0),flush=True)
        else:
            E(ARRANGE,240)
            if d=='away':E("() => {__bench.yaw=__bench.base+Math.PI;__possess.cur.yaw=__bench.yaw;__bench.pitch=0;}")
        wait_frames(pg,2)
        result['before'][d],result['after'][d]=compare(d)
        result['diff'][d]=images(d)
        check(result['after'][d]['triangles']<=result['before'][d]['triangles'],f'{d}: no increase in triangles')

    check(result['after']['walls']['triangles']<result['before']['walls']['triangles'],
          'looking toward a wall draws fewer triangles')
    check(result['after']['walls']['stats']['walls']['enemies']>0,'enemies behind the wall are culled')

    if not args.quick:
        E(WALL,0)
        wait_frames(pg,2)
        E("() => {__bench.yaw+=.55;__possess.cur.yaw=__bench.yaw;}")
        wait_frames(pg,2)
        result['diff']['edge']=images('edge')
        E(WALL,0);wait_frames(pg,2)

        # Disable the actual wall object: nothing may use it as an occluder.
        r=E("""() => new Promise(resolve=>{
          const P=__possess.cur,w=P.scene.getObjectByName('morro_wall_faces'),frame=P.frame;
          P.frame=function(now){
            P.frame=frame;const vis=w.visible;w.visible=false;
            try{frame(now);resolve({...P.enemyCull.walls.stats,active:P.enemyCull.walls.active});}
            finally{w.visible=vis;}
          };
        })""")
        print('hidden wall',r,flush=True)
        check(r['enemies']==0 and r['scenery']==0 and not r['active'],'hidden wall no longer occludes anything')

        # Remove every main wall face triangle temporarily, then restore the index buffer.
        r=E("""() => new Promise(resolve=>{
          const P=__possess.cur,w=P.scene.getObjectByName('morro_wall_faces'),g=w.geometry,frame=P.frame;
          P.frame=function(now){
            P.frame=frame;const original=g.index;
            const idx=original.clone();
            const wanted=new Set(w.userData.occluderQuads);
            const kept=[];
            for(let i=0;i<idx.count;i+=3){
              const ids=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
              const m=Math.min(...ids);
              if(wanted.has(m)||wanted.has(m-1))continue;
              kept.push(...ids);
            }
            idx.array.set(original.array); idx.count=kept.length; idx.array.set(kept);
            g.setIndex(idx);
            try{frame(now);resolve({...P.enemyCull.walls.stats,removed:(original.count-kept.length)/3});}
            finally{g.setIndex(original);}
          };
        })""")
        print('removed geometry',r,flush=True)
        check(r['quads']==0 and r['enemies']==0,'removed wall triangles are never used as occluders')
        wait_frames(pg,2)
        check(E("() => __possess.cur.enemyCull.walls.stats.quads")==E("() => __possess.cur.scene.getObjectByName('morro_wall_faces').userData.occluderQuads.length"),
              'restored wall geometry becomes an occluder again')

        # A crater at the wall disables the affected faces.
        r=E("""() => new Promise(resolve=>{
          const P=__possess.cur,B=__bench,frame=P.frame;
          P.frame=function(now){
            P.frame=frame;const list=P.g.craters.list;
            const c={id:99999,x:B.wall.top[0]/.125,y:B.wall.top[2]/.125,r:5,d:1};
            list.push(c);
            try{frame(now);resolve({...P.enemyCull.walls.stats});}
            finally{list.splice(list.indexOf(c),1);}
          };
        })""")
        print('crater',r,flush=True)
        check(r['disabled']>0,'damaged area disables nearby wall occluders')

        # Return to the open crowd: visible enemies must be drawn again.
        E(ARRANGE,240)
        wait_frames(pg,2)
        result['diff']['uncovered']=images('uncovered')

    E(WALL,0);setmode(True);wait_frames(pg,3)
    restored=E("""() => {
      const P=__possess.cur;let n=0;
      for(const [id,s] of P.enemySets)for(const q of [s,s.far])if(q)n+=q.parts[0]?.count||0;
      return {n,active:P.enemyCull.walls.active,alive:[...__overrun.ov.mobs].filter(e=>e.alive).length,
        night:P.g.dayMix,glow:P.glow?P.glow.group?.visible:null};
    }""")
    print('restored',json.dumps(restored),flush=True)
    check(restored['n']==120 and restored['alive']==120,'original enemy instances and living simulation restored')

    if args.shot:
        pg.set_viewport_size({'width':1100,'height':700})
        E(ARRANGE,240)
        E("""() => {const b=document.getElementById('pm-resume');if(b)b.click();} """)
        wait_frames(pg,3)
        pg.wait_for_timeout(800)
        wait_frames(pg,2)
        pg.screenshot(path=args.shot,timeout=60000)
        print('screenshot',args.shot,flush=True)
    check(not errors,f'no browser errors {errors[:5]}')
    if args.json:
        with open(args.json,'w') as f:json.dump(result,f,indent=2)
    browser.close()

print('ALL OK' if not fails else f'FAILS: {len(fails)}')
sys.exit(1 if fails else 0)
