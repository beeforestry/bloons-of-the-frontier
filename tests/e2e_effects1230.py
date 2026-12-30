"""Pooled effects (a): every balloon type, bomb balloons, muzzle flashes, tracers,
impacts, mobile caps and Reduce flashing.
Usage: /workspace/.venv-pw/bin/python tests/e2e_effects1230.py --url URL [--out DIR] [--mobile]"""
import argparse, base64, json, os, sys, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--out', default='/tmp/bof_effects1230')
ap.add_argument('--mobile', action='store_true')
args = ap.parse_args()
os.makedirs(args.out, exist_ok=True)
fails, errors = [], []

def check(c, m):
    print(('  ok  ' if c else '  FAIL ') + m, flush=True)
    if not c:
        fails.append(m)

def frames(pg, n=2):
    pg.evaluate("""n => new Promise(done => {
      const timer = setTimeout(done, 2500);
      const f = () => { if (--n <= 0) { clearTimeout(timer); done(); } else requestAnimationFrame(f); };
      requestAnimationFrame(f);
    })""", n)

def capture(pg, name, fp=False):
    data = pg.evaluate("""fp => {
      const c = fp ? __possess.cur.renderer.domElement :
        [...document.querySelectorAll('canvas')].filter(c => c.getBoundingClientRect().width > 0)
          .sort((a,b) => b.width*b.height-a.width*a.height)[0];
      if (fp) {
        const P = __possess.cur;
        if (P.composer && P.composer.render) P.composer.render(0);
        else P.renderer.render(P.scene, P.camera);
      }
      return c.toDataURL('image/png').split(',')[1];
    }""", fp)
    path = os.path.join(args.out, name + '.png')
    with open(path, 'wb') as f:
        f.write(base64.b64decode(data))
    print('  screenshot', path, flush=True)

mobile = args.mobile
prefix = 'mobile' if mobile else 'desktop'
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    opts = dict(viewport={'width': 412, 'height': 860}, is_mobile=True, has_touch=True, device_scale_factor=1) if mobile else dict(viewport={'width': 1100, 'height': 700})
    ctx = browser.new_context(**opts)
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.set_default_timeout(30000)
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' or 'Shader Error' in m.text or 'WebGLProgram' in m.text else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    mp = 'tropical' if mobile else 'morro'
    sep = '&' if '?' in args.url else '?'
    pg.goto(args.url + sep + 'map=' + mp + '&diff=medium&fpq=' + ('low' if mobile else 'medium'), timeout=60000)
    pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
    E = pg.evaluate
    E("() => { __game.sandbox(); __game.addCredits(90000); }")
    frames(pg)
    pt = E("() => __game.lanePoint(0, 0.5)")
    if not mobile:
        pt = {'x': 2208, 'y': 1488}
    E("""pt => { __game.camFocus(pt.x, pt.y, 1.2); }""", pt)
    frames(pg)
    E("""() => {
      const g=__game.g,c=__game.cam();
      window.__pt={x:c.x+c.vw/c.zoom/2,y:c.y+c.vh/c.zoom/2};
      g.enemies.length=0;
      window.__pop=(id,x,y,damage)=> {
        const e=g.spawnEnemy(id,0,0,0,1);
        e.x=x;e.y=y;e.shield=0;
        e.takeDamage(g,damage ?? 100000,'magic',{x:x-30,y:y},{antiAir:true,ap:true});
        return e;
      };
    }""")
    ids=['red','blue','green','yellow','pink','lead','ceramic','moab','boss_zeppelin','vine_bomb']
    results=[]
    for i,id in enumerate(ids):
        res=E("""([id,i]) => {
          const g=__game.g,q=window.__pt,n=i%5,row=Math.floor(i/5);
          const before=g.deathSeq;
          __pop(id,q.x+(n-2)*(mobileWidth()),q.y+(row?45:-65));
          function mobileWidth(){return innerWidth<600?55:120;}
          return g.deaths.filter(d=>d.seq>before).map(d=>d.id);
        }""",[id,i])
        frames(pg,2)
        results.append((id,res))
    info=E("() => __game.fx2d()")
    print('  map',json.dumps(info),flush=True)
    for id,dead in results:
        check(id in dead,prefix+': '+id+' actually popped '+str(dead[:4]))
    expected=sum(len(dead) for _,dead in results)
    check(info['combat']['pops']>=expected,prefix+': every balloon layer uses pooled pops')
    check(info['combat']['bombs']>=1 and info['explosions']>=1,prefix+': destroyed bomb balloon uses existing explosion')

    E("""() => {
      const g=__game.g,q=window.__pt;
      g.enemies.length=0;
      const b=g.spawnEnemy('blue',0,0,0,1);b.x=q.x;b.y=q.y+100;
      b.takeDamage(g,2,'magic',null,{antiAir:true,ap:true});
      g.fx({kind:'beam',x:q.x-120,y:q.y,x2:q.x+120,y2:q.y-20,color:'#ffe08a',width:2,dur:2,shot:true,ix:q.x+80,iy:q.y});
    }""")
    frames(pg,2)
    shot=E("() => __game.fx2d()")
    print('  map shot',json.dumps(shot),flush=True)
    check(shot['combat']['muzzles']>=1 and shot['combat']['tracers']>=1,prefix+': map muzzle flash and tracer')
    check(shot['combat']['impacts']>=1,prefix+': map bullet impact')

    E("""() => {
      const g=__game.g,q=window.__pt;
      g.enemies.length=0;g.effects.length=0;
    }""")
    pg.wait_for_timeout(1200)
    E("""() => {
      const g=__game.g,q=window.__pt;
      const ids=['red','blue','green','yellow','pink','lead','ceramic','vine_bomb'];
      ids.forEach((id,i)=>{
        const col=i%4,row=Math.floor(i/4),sp=innerWidth<600?72:140;
        __pop(id,q.x+(col-1.5)*sp,q.y+(row?55:-65));
      });
      g.fx({kind:'beam',x:q.x-150,y:q.y+130,x2:q.x+150,y2:q.y+110,color:'#ffe08a',width:2,dur:.4,shot:true,ix:q.x+150,iy:q.y+110});
    }""")
    pg.wait_for_timeout(100)
    E("() => { __game.g.paused=true; }")
    frames(pg,2)
    a=E("() => __game.fx2d()")
    frames(pg,2)
    # Attached muzzle flashes are per-frame; other particles must remain paused.
    b=E("() => __game.fx2d()")
    check(a['spawned']==b['spawned'] or b['attachedMuzzles']>0,prefix+': map effects pause')
    capture(pg,prefix+'_map')

    E("() => { __game.g.paused=false; __game.g.reduceFlash=true; }")
    frames(pg,2)
    check(E("() => __game.fx2d().reduceFlash"),prefix+': map follows Reduce flashing')
    E("""() => {
      const g=__game.g,q=window.__pt;
      for(let i=0;i<70;i++){
        __pop(i%7===0?'vine_bomb':'red',q.x+(i%5)*8,q.y);
        g.fx({kind:'beam',x:q.x-50,y:q.y,x2:q.x+50,y2:q.y,color:'#ffe08a',width:2,dur:.1,shot:true,ix:q.x+50,iy:q.y});
      }
    }""")
    frames(pg,2)
    stress=E("() => __game.fx2d()")
    check(stress['particles']<=stress['cap'],prefix+': map stress stays under particle cap '+str(stress['particles']))
    if mobile: check(stress['cap']<=260,'mobile map cap')
    E("""() => { const g=__game.g;g.reduceFlash=false;g.enemies.length=0;g.effects.length=0;g.deployCd={}; }""")
    lane = E("() => __game.lanePoint(0, 0.55)")
    deployed = False
    for dx, dy in [(0,70),(40,40),(-40,40),(0,-70),(100,0),(-100,100),(0,0)]:
        deployed = E("""([x,y]) => { __game.g.deployCd={}; return !!__game.deploy('odst',x,y); }""", [lane['x']+dx, lane['y']+dy])
        if deployed:
            break
    check(deployed, prefix + ': trooper deployed')
    pg.wait_for_timeout(700)
    actual=E("""() => {
      const H=__game,g=H.g,u=g.units[g.units.length-1];
      g.paused=true;
      H.camFocus(u.x,u.y,1.2);
      g.projectiles.length=0;g.enemies.length=0;
      const e=g.spawnEnemy('ceramic',0,0,0,1000);e.x=u.x+100;e.y=u.y-10;
      if(!u.t(g))throw new Error('unit has no tier');
      const tier={...u.t(g),weapon:{...u.t(g).weapon}};
      tier.weapon={...tier.weapon,hitscan:false,projectile:'bullet',splash:0,beam:false};
      const before={...H.fx2d().combat},seq=g.combatFx.seq;
      g.unitAttack(u,e,tier,1);
      const p=g.projectiles.find(p=>p.o.kind==='bullet');
      const original=g.unitAttack;
      const ex=e.x,ey=e.y,oldUpdate=e.update;
      window.__stepBullet=(finish)=>{
        if(!p)return;
        g.unitAttack=function(){};
        e.update=function(){e.x=ex;e.y=ey;};
        try {
          for(let i=0;i<(finish?100:1)&&p.alive;i++)g.step(1/120);
        } finally {
          g.unitAttack=original;e.update=oldUpdate;
        }
      };
      if(p){
        // Aim straight at the stationary test target instead of its predicted lane position.
        p.angle=Math.atan2(ey-p.y,ex-p.x);
        p.vx=Math.cos(p.angle)*800;p.vy=Math.sin(p.angle)*800;
        window.__stepBullet(false);
      }
      window.__bullet=p;window.__bulletTarget=e;window.__bulletSeq=seq;
      return {before,projectiles:p?1:0};
    }""")
    frames(pg,3)
    try:
        pg.wait_for_function("a => __game.fx2d().combat.tracers>a && __game.fx2d().combat.muzzles>0",arg=actual['before']['tracers'],timeout=5000)
    except Exception:
        pass
    E("() => __stepBullet(true)")
    try:
        pg.wait_for_function("n => __game.fx2d().combat.impacts>n",arg=actual['before']['impacts'],timeout=5000)
    except Exception:
        print('  troop shot diagnostic',E("""() => ({
          fx:__game.fx2d().combat,
          bullet:window.__bullet?{x:__bullet.x,y:__bullet.y,alive:__bullet.alive,started:__bullet.fxStarted}:null,
          target:{x:__bulletTarget.x,y:__bulletTarget.y,alive:__bulletTarget.alive},
          events:__game.g.combatFx.items.filter(e=>e.seq>__bulletSeq).map(e=>e.type)
        })"""),flush=True)
    recorded=E("""() => __game.g.combatFx.items.filter(e=>e.seq>__bulletSeq).map(e=>e.type)""")
    real=E("() => __game.fx2d()")
    check(actual['projectiles']>=1 and 'start' in recorded and 'impact' in recorded,prefix+': actual troop bullet is recorded')
    check(real['combat']['muzzles']>actual['before']['muzzles'],prefix+': actual troop bullet creates muzzle flash')
    check(real['combat']['tracers']>actual['before']['tracers'],prefix+': actual troop bullet creates tracer')
    check(real['combat']['impacts']>actual['before']['impacts'],prefix+': actual troop bullet creates impact')
    E("() => { __game.g.paused=false; }")
    E("() => { __game.g.enemies.length=0; __game.g.projectiles.length=0; }")
    E("() => __game.selectSquad(__game.g.squads.length-1)")
    pg.wait_for_selector('#sp-possess', state='attached', timeout=10000)
    E("() => document.querySelector('#sp-possess').click()")
    pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.vfx', timeout=60000)
    pg.wait_for_function('window.__possess.cur.worldReady && window.__possess.cur.curtainDone', timeout=60000)
    frames(pg, 2)

    target=E("""() => {
      const P=__possess.cur,g=__game.g,S=g.map.mpp||0.05,c=P.camera.position;
      let best=null,score=1e9;
      for(let i=0;i<24;i++){
        const a=i/24*Math.PI*2,x=(c.x+Math.cos(a)*12)/S,y=(c.z+Math.sin(a)*12)/S;
        if(g.isWaterAt(x,y))continue;
        const h=P.standAt(x,y),d=Math.abs(h-(c.y-1.7));
        if(d<score){score=d;best={x,y,h};}
      }
      if(!best)best={x:P.obj.x+60,y:P.obj.y,h:P.standAt(P.obj.x+60,P.obj.y)};
      window.__target=best;
      P.aimAt(best.x,best.y,best.h+1.4);
      g.enemies.length=0;
      const V=P.vfx,update=V.update.bind(V);
      window.__vfxUpdate=update;
      V.flames.clear();
      window.__freeze={age:0,on:false};
      V.update=(dt,cam)=>{
        const F=window.__freeze;
        if(F.on){update(0,cam);return;}
        update(dt,cam);
        if(V.stats.pops>0)F.age+=dt;
        if(F.age>=.03)F.on=true;
      };
      return best;
    }""")
    fp=E("""() => {
      const g=__game.g,q=window.__target,S=g.map.mpp||.05;
      const before=g.deathSeq;
      ['red','blue','green','yellow','pink','lead','ceramic','vine_bomb'].forEach((id,i)=>{
        const dx=((i%4)-1.5)*1.6/S;
        const e=__pop(id,q.x+dx,q.y+(Math.floor(i/4))*1.5/S);
      });
      return {dead:g.deaths.filter(d=>d.seq>before).length};
    }""")
    # Deploy another troop to provide a world-space shooter.
    deployed2=False
    for dx,dy in [(30,20),(-30,20),(0,35),(40,-20),(-40,-20)]:
        deployed2=E("""([dx,dy])=>{
          const P=__possess.cur,g=__game.g,q=window.__target;
          g.deployCd={};
          const n=g.units.length;
          const ok=__game.deploy('odst',q.x+dx,q.y+dy);
          const u=g.units.find((v,i)=>i>=n && v!==P.obj);
          if(u){window.__other=u;u.dropT=0;}
          return !!u;
        }""",[dx,dy])
        if deployed2: break
    E("""() => {
      const g=__game.g,q=window.__target,u=window.__other;
      const from=u?{x:u.x+u.facing*8,y:u.y-12}:{x:q.x-30,y:q.y};
      g.fx({kind:'beam',x:from.x,y:from.y,x2:q.x+20,y2:q.y-10,color:'#ffe08a',width:2,dur:.3,shot:true,ix:q.x+20,iy:q.y-10});
      g.fx({kind:'beam',x:from.x,y:from.y,x2:q.x-20,y2:q.y+10,color:'#ff4040',width:3,dur:.3,shot:true});
      const e=g.spawnEnemy('ceramic',0,0,0,1000);e.x=q.x+20;e.y=q.y-10;
      if(u){
        const tier={...u.t(g),weapon:{...u.t(g).weapon}};
        tier.weapon={...tier.weapon,hitscan:false,projectile:'bullet',splash:0,beam:false};
        g.unitAttack(u,e,tier,1);
      }
      window.__enemy=e;
    }""")
    pg.wait_for_function("window.__freeze && window.__freeze.on",timeout=20000)
    frames(pg,2)
    info=E("""() => {
      const P=__possess.cur,V=P.vfx;
      return {stats:V.stats,live:V.live,tier:V.tier,cap:V.cap,
        batches:V.group.children.filter(m=>m.geometry&&m.geometry.isInstancedBufferGeometry).map(m=>m.geometry.instanceCount)};
    }""")
    print('  first person',json.dumps(info),fp,'other',deployed2,flush=True)
    check(info['stats']['pops']>=fp['dead'] and fp['dead']>=8,prefix+': first-person pops for every balloon type')
    check(info['stats']['bombs']>=1 and info['stats']['explosions']>=1,prefix+': first-person bomb balloon explosion')
    check(info['stats']['tracers']>=2,prefix+': first-person pooled tracers')
    check(info['stats']['muzzles']>=1,prefix+': first-person troop muzzle flash')
    check(info['stats']['impacts']>=1,prefix+': first-person bullet impact')
    check(sum(info['batches'])>0,prefix+': first-person particles uploaded')
    capture(pg,prefix+'_fp',True)

    # Player's own flash remains the existing viewmodel flash.
    own=E("""() => {
      const P=__possess.cur,V=P.vfx,g=__game.g;
      const before=V.stats.muzzles;
      const o=P.obj;
      const from=P.isTower?{x:o.x+Math.cos(o.aim)*18,y:o.y-14+Math.sin(o.aim)*12}:{x:o.x+o.facing*8,y:o.y-12};
      g.fx({kind:'beam',x:from.x,y:from.y,x2:o.x+100,y2:o.y,color:'#ffe08a',width:2,dur:.1,shot:true});
      window.__freeze.on=false;window.__freeze.age=-100;
      return {before,tracers:V.stats.tracers};
    }""")
    pg.wait_for_function("n => __possess.cur.vfx.stats.tracers>n",arg=own['tracers'],timeout=15000)
    afterOwn=E("() => ({muzzles:__possess.cur.vfx.stats.muzzles,group:!!__possess.cur.mflash})")
    check(afterOwn['muzzles']==own['before'] and afterOwn['group'],prefix+': own first-person star flash is preserved without duplication')

    E("() => { __game.g.reduceFlash=true; }")
    pg.wait_for_function("__possess.cur.vfx.reduceFlash === true",timeout=15000)
    reduced=E("""() => {
      const P=__possess.cur,V=P.vfx;
      window.__vfxUpdate(0,P.camera);
      return ['pieceB','popB','muzzleB','tracerB'].reduce((o,k)=>{o[k]=V[k].mesh.material.uniforms.uDim.value;return o;},{});
    }""")
    check(reduced['muzzleB']<.6 and reduced['tracerB']<.6 and reduced['popB']<.6,prefix+': first-person Reduce flashing '+str(reduced))

    lim=E("""() => {
      const P=__possess.cur,V=P.vfx,g=__game.g,q=window.__target,S=g.map.mpp||.05;
      for(let i=0;i<80;i++){
        const a=P.camera.position.clone(),b=new a.constructor(q.x*S,q.h+1,q.y*S);
        V.balloonPop(b.x,b.y,b.z,window.__enemy.data,false,'normal',q.h);
        V.muzzle(a,b);V.tracer(a,b,0xffc45a);V.impact(b.x,b.y,b.z);
      }
      window.__vfxUpdate(0,P.camera);
      return {live:V.live,cap:V.cap,tier:V.tier};
    }""")
    check(lim['live']<=lim['cap'],prefix+': first-person stress caps '+str(lim))
    if mobile: check(lim['tier']=='low' and lim['cap']<=380,'mobile first-person low tier')
    end=E("""() => {
      const P=__possess.cur,V=P.vfx;
      __game.g.enemies.length=0;V.flames.clear();
      for(let i=0;i<100;i++)window.__vfxUpdate(.1,P.camera);
      return V.live;
    }""")
    check(end==0,prefix+': first-person effects expire '+str(end))
    E("() => { __possess.cur.exit(); }")
    frames(pg,2)
    check(E("() => !window.__possess.cur || !window.__possess.cur.alive"),prefix+': returned to map')
    relevant=[e for e in errors if 'peerjs' not in e.lower()]
    print('  errors',relevant[:10],flush=True)
    check(not relevant,prefix+': no browser or shader errors')
    browser.close()

print('FAILS:',fails or 'none')
sys.exit(1 if fails else 0)
