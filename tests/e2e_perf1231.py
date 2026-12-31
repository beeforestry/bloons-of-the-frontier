"""P1 benchmark: El Morro first person, 120 enemies, high quality, looking toward and away from the crowd.
Usage: /workspace/.venv-pw/bin/python tests/e2e_perf1231.py --url URL [--baseline] [--out DIR] [--json FILE]
Software rendering on this box: the timings are CPU update times, never phone/PC FPS."""
import argparse, base64, io, json, os, sys, time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--baseline', action='store_true')
ap.add_argument('--out', default='/tmp/bof_perf1231')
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
   if(B.alternate&&P.enemyCull){B.next=!B.next;P.enemyCull.enabled=B.next;}
   const mode=!!(P.enemyCull&&P.enemyCull.enabled);
   const farBefore=P.farSh?P.farSh.stats.draws:0;
   B.acc={calls:0,triangles:0}; tickMs=0;
   try{return frame(now);}
   finally{
     const c=P.enemyCull;
     const cull=c&&c.enabled?c.stats.ms:0;
     B.frames.push({...B.acc,mode,far:!!(P.farSh&&P.farSh.stats.draws!==farBefore),update:tickMs+cull,tick:tickMs,cull,
       stats:c?{...c.stats}:null});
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

    result={'state':state}
    if args.baseline:
        for d in ['toward','away']:
            result[d]=measure(pg,d)
            capture(pg).save(os.path.join(args.out,'before_'+d+'.png'))
            print(d,json.dumps(result[d]),flush=True)
    else:
        check(E("() => !!__possess.cur.enemyCull"),'culling is present')
        before,after={},{}
        def summary(fs):
            med=lambda k:sorted(f[k] for f in fs)[len(fs)//2]
            out={k:round(med(k),3) for k in ['calls','triangles','update','tick','cull']}
            out['stats']=fs[-1]['stats']
            return out
        for d in ['toward','away']:
            measure(pg,d,False)
            if args.profile:
                cdp=ctx.new_cdp_session(pg)
                cdp.send('Profiler.enable');cdp.send('Profiler.setSamplingInterval',{'interval':500});cdp.send('Profiler.start')
            E("() => {__bench.frames.length=0;__bench.alternate=true;}")
            wait_frames(pg,6)
            wait=0
            while wait<8:
                fs=E("() => __bench.frames.filter(f=>f.calls>0&&!f.far)")
                if sum(not f['mode'] for f in fs)>=3 and sum(bool(f['mode']) for f in fs)>=3:break
                pg.wait_for_timeout(500);wait+=1
            E("() => {__bench.alternate=false;}")
            # Periodic wide shadow-map refreshes are independent of enemy culling; compare ordinary frames.
            print(d,'samples',[(int(f['mode']),f['calls'],f['triangles'],round(f['update'],1)) for f in fs],flush=True)
            before[d]=summary([f for f in fs if not f['mode']])
            after[d]=summary([f for f in fs if f['mode']])
            print(d,'before',json.dumps(before[d]),flush=True)
            print(d,'after ',json.dumps(after[d]),flush=True)
            if args.profile:
                prof=cdp.send('Profiler.stop')['profile'];cdp.detach()
                import collections
                counts=collections.Counter()
                samples=prof.get('samples',[]);deltas=prof.get('timeDeltas',[])
                nodes={n['id']:n for n in prof['nodes']}
                for sid,dt in zip(samples,deltas):
                    cf=nodes[sid]['callFrame'];counts[(cf['functionName'],cf['url'].split('/')[-1],cf['lineNumber'])]+=dt
                print('profile',d,[(k,round(v/1000,1)) for k,v in counts.most_common(25)],flush=True)
                print('frames',[(f['mode'],round(f['tick'],1),round(f['cull'],1)) for f in fs],flush=True)
        result.update(before=before,after=after)
        check(after['away']['triangles']<before['away']['triangles']*.95 and after['away']['stats']['culled']>=60,
          'looking away draws fewer triangles and culls off-screen enemies')
        check(after['toward']['triangles']<=before['toward']['triangles'],'looking toward the crowd draws no more triangles')

        # Compare the same frozen scene with culling on and off, including a view with the crowd at the screen edge.
        E("""() => {
          const P=__possess.cur;
          // Capture the compacted data at draw time and compare restored data after the frame.
          const original=P.drawView.bind(P);
          window.__probe=null;
          P.drawView=(dt)=>{
            if(window.__probeWant){
              const list=[];
              for(const [id,s] of P.enemySets)for(const q of [s,s.far])if(q)for(const m of q.parts){
                if(m.parent&&(m.count>0||m.visible))list.push({id,count:m.count,visible:m.visible,
                  walk:m.geometry.attributes.aWalk?Array.from(m.geometry.attributes.aWalk.array.slice(0,m.count)):[],
                  matrix:Array.from(m.instanceMatrix.array.slice(0,m.count*16)),
                  color:m.instanceColor?Array.from(m.instanceColor.array.slice(0,m.count*3)):[]});
              }
              window.__probe=list;
            }
            return original(dt);
          };
        }""")
        views=[('toward',0),('edge',.62),('away',3.141592653589793)]
        if args.quick: views=views[1:2]
        for name,off in views:
            pg.evaluate("""off=>{const B=__bench,P=__possess.cur;B.yaw=B.base+off;P.yaw=B.yaw;}""",off)
            wait_frames(pg,1)
            # Draw both versions in one callback, so ambient animation cannot differ between them.
            pair=E(r"""() => new Promise(resolve=>{
              const P=__possess.cur,frame=P.frame;
              P.frame=function(now){
                P.frame=frame;
                try{
                  P.enemyCull.enabled=false;frame(now);
                  const off=P.renderer.domElement.toDataURL('image/png').split(',')[1];
                  P.enemyCull.enabled=true;frame(P.last);
                  const on=P.renderer.domElement.toDataURL('image/png').split(',')[1];
                  resolve([off,on]);
                }catch(e){resolve({error:String(e)});}
              };
            })""")
            check(isinstance(pair,list),f'{name}: captured both versions')
            imgs=[Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in pair]
            for mode,img in zip(['off','on'],imgs):
                img.save(os.path.join(args.out,f'{name}_{mode}.png'))
            diff=ImageChops.difference(imgs[0],imgs[1]).convert('L')
            hist=diff.histogram()
            changed=sum(hist[25:])/(imgs[0].width*imgs[0].height)
            print(f'  {name}: changed pixels {changed*100:.3f}%',flush=True)
            check(changed<.005,f'{name}: image matches the unculled scene')
            result['diff_'+name]=round(changed,5)

        # Shadow caster behind the camera but inside the sun's shadow region must remain drawn.
        E("""() => {
          const P=__possess.cur,B=__bench,u=P.obj,S=.125;
          B.yaw=B.base;P.yaw=B.yaw;
          const fx=-Math.sin(B.yaw),fz=-Math.cos(B.yaw);
          const es=[...__overrun.ov.mobs].filter(e=>e.alive);
          es.forEach((e,i)=>{e.x=u.x-fx*(i<12?8:80)/S+fz*((i%12)-5.5)*1.2/S;
                           e.y=u.y-fz*(i<12?8:80)/S-fx*((i%12)-5.5)*1.2/S;});
          P.enemyCull.enabled=true;
        }""")
        wait_frames(pg,3)
        sh=E("() => ({...__possess.cur.enemyCull.stats})")
        print('shadow test',json.dumps(sh),flush=True)
        check(sh['drawn']>=12 and sh['culled']>0,'off-screen enemies inside the shadow region remain, distant ones are culled')

        # Bring five enemies into view as well, so the main pass has packed instances to verify.
        E("""() => {
          const P=__possess.cur,B=__bench,u=P.obj,S=.125;
          const fx=-Math.sin(B.yaw),fz=-Math.cos(B.yaw);
          const es=[...__overrun.ov.mobs].filter(e=>e.alive);
          es.slice(12,27).forEach((e,i)=>{e.x=u.x+fx*(30+Math.floor(i/5))/S+fz*((i%5)-2)/S;
                                      e.y=u.y+fz*(30+Math.floor(i/5))/S-fx*((i%5)-2)/S;});
        }""")
        wait_frames(pg,1)
        E("() => {window.__probeWant=true;}")
        wait_frames(pg,1)
        packed=E("""() => {
          window.__probeWant=false;
          const P=__possess.cur;let restored=0,drawn=0,consistent=true;
          for(const [id,s] of P.enemySets)for(const q of [s,s.far])if(q){
            restored+=q.parts[0]?.count||0;
            for(let pi=0;pi<q.parts.length;pi++){
              const m=q.parts[pi];
              const rec=(window.__probe||[]).filter(x=>x.id===id);
            }
          }
          // Every compacted instance must retain its original colour and walking phase.
          const orig=[];
          for(const [id,s] of P.enemySets)for(const q of [s,s.far])if(q)for(const m of q.parts){
            for(let i=0;i<m.count;i++)orig.push({m:id,key:Array.from(m.instanceMatrix.array.slice(i*16,i*16+16)).join(','),
              color:m.instanceColor?Array.from(m.instanceColor.array.slice(i*3,i*3+3)).join(','):'',
              walk:m.geometry.attributes.aWalk?m.geometry.attributes.aWalk.array[i]:null});
          }
          const map=new Map();
          for(const o of orig){const k=o.m+'|'+o.key;if(!map.has(k))map.set(k,[]);map.get(k).push(o);}
          for(const d of window.__probe||[])for(let i=0;i<d.count;i++){
            drawn++;
            const k=d.id+'|'+d.matrix.slice(i*16,i*16+16).join(',');
            const color=d.color.length?d.color.slice(i*3,i*3+3).join(','):'';
            const walk=d.walk.length?d.walk[i]:null;
            if(!(map.get(k)||[]).some(o=>o.color===color&&o.walk===walk))consistent=false;
          }
          return {restored,drawn,consistent};
        }""")
        print('attributes',json.dumps(packed),flush=True)
        check(packed['restored']==120,'original enemy instances restored after drawing')
        check(packed['drawn']>0 and packed['consistent'],'compacted instances keep their colours and animation data')
        check(E("() => [...__overrun.ov.mobs].filter(e=>e.alive).length")==120,'all 120 enemies remain alive in the simulation')

        E(ARRANGE,240)
        E("() => {__possess.cur.enemyCull.enabled=true;}")
        wait_frames(pg,2)

    if args.shot:
        pg.set_viewport_size({'width':1100,'height':700})
        # Resume so the screenshot shows the game rather than the pause menu.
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
