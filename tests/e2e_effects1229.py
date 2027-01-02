"""Pooled effects (a): map and first-person explosions, lightning, burning enemies,
mobile caps and Reduce flashing.
Usage: /workspace/.venv-pw/bin/python tests/e2e_effects1229.py --url URL [--out DIR] [--mobile]"""
import argparse, base64, json, os, sys, time
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('--url', required=True)
ap.add_argument('--out', default='/tmp/bof_effects1229')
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
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    opts = dict(viewport={'width': 412, 'height': 860}, is_mobile=True, has_touch=True, device_scale_factor=1) if mobile else dict(viewport={'width': 1100, 'height': 700})
    ctx = b.new_context(**opts)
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
    E("""pt => {
      const H=__game,g=H.g,c=H.cam();
      window.__pt={x:c.x+c.vw/c.zoom/2,y:c.y+c.vh/c.zoom/2};
      const q=window.__pt;
      g.fx({kind:'boom_fire',x:q.x-100,y:q.y,r:48,dur:2});
      g.fx({kind:'blast',x:q.x+100,y:q.y+30,r:55,dur:2});
      g.fx({kind:'beam',x:q.x-120,y:q.y-100,x2:q.x+100,y2:q.y-90,width:2,dur:2,jag:1,color:'#9fe7ff'});
      const id=H.spawn('red',0,0.5,100);
      const e=g.enemies.find(e=>e.uid===id);
      if(e){e.x=q.x;e.y=q.y+100;e.el.burn=20;window.__fireEnemy=e;}
    }""", pt)
    pg.wait_for_function("__game.fx2d().explosions >= 2", timeout=20000)
    frames(pg, 2)
    initial = E("() => __game.fx2d()")
    print('  map', json.dumps(initial), flush=True)
    check(initial['explosions'] == 2 and initial['live'] > 0, prefix + ': map explosions create pooled effects')
    E("() => { __game.g.paused=true; }")
    frames(pg, 2)
    a = E("() => __game.fx2d()")
    frames(pg, 2)
    check(a == E("() => __game.fx2d()"), prefix + ': map effects pause')
    capture(pg, prefix + '_map')

    E("() => { __game.g.paused=false; __game.g.reduceFlash=true; }")
    frames(pg, 2)
    check(E("() => __game.fx2d().reduceFlash"), prefix + ': map follows Reduce flashing')
    E("""() => {
      const g=__game.g,q=window.__pt;
      for(let i=0;i<45;i++)g.fx({kind:'boom',x:q.x+(i%5)*8,y:q.y,r:30,dur:1});
    }""")
    frames(pg, 2)
    stress = E("() => __game.fx2d()")
    print('  map stress', json.dumps(stress), flush=True)
    check(stress['explosions'] > 2 and stress['particles'] <= stress['cap'], prefix + ': map stress stays under particle cap')
    if mobile:
        check(stress['cap'] <= 260, 'mobile map cap')
    E("""() => {
      const g=__game.g;g.reduceFlash=false;g.enemies.length=0;g.effects.length=0;
      g.deployCd={};
    }""")
    lane = E("() => __game.lanePoint(0, 0.55)")
    deployed = False
    for dx, dy in [(0,70),(40,40),(-40,40),(0,-70),(100,0),(-100,100),(0,0)]:
        deployed = E("""([x,y]) => { __game.g.deployCd={}; return !!__game.deploy('odst',x,y); }""", [lane['x']+dx, lane['y']+dy])
        if deployed:
            break
    check(deployed, prefix + ': trooper deployed')
    pg.wait_for_timeout(700)
    E("() => __game.selectSquad(__game.g.squads.length-1)")
    pg.wait_for_selector('#sp-possess', state='attached', timeout=10000)
    E("() => document.querySelector('#sp-possess').click()")
    pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.vfx', timeout=60000)
    pg.wait_for_function('window.__possess.cur.worldReady && window.__possess.cur.curtainDone', timeout=60000)
    frames(pg, 2)

    target = E("""() => {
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
      g.fx({kind:'boom_fire',x:best.x,y:best.y,r:30,dur:2});
      g.fx({kind:'beam',x:best.x-25,y:best.y,x2:best.x+25,y2:best.y+10,width:2,dur:2,jag:1});
      const id=__game.spawn('red',0,0.5,100),e=g.enemies.find(e=>e.uid===id);
      if(e){e.x=best.x+20;e.y=best.y;e.el.burn=20;window.__fireEnemy=e;}
      // Freeze the rendered effect at a visible moment for inspection.
      const V=P.vfx,update=V.update.bind(V);
      window.__vfxUpdate=update;
      window.__freeze={age:0,on:false};
      V.update=(dt,cam)=>{
        const F=window.__freeze;
        if(F.on){update(0,cam);return;}
        update(dt,cam);
        if(V.stats.explosions>0)F.age+=dt;
        if(F.age>=0.18 && V.stats.flames>0)F.on=true;
      };
      return best;
    }""")
    pg.wait_for_function("window.__freeze && window.__freeze.on", timeout=20000)
    frames(pg, 2)
    info = E("""() => {
      const P=__possess.cur,V=P.vfx;
      return {stats:V.stats,live:V.live,decals:V.liveDecals,tier:V.tier,cap:V.cap,
        batches:V.group.children.filter(m=>m.geometry && m.geometry.isInstancedBufferGeometry)
          .map(m=>({n:m.geometry.instanceCount,visible:m.visible}))};
    }""")
    print('  first person', json.dumps(info), target, flush=True)
    check(info['stats']['explosions'] >= 1 and info['live'] > 0 and info['decals'] > 0, prefix + ': first-person explosion and ground decals')
    check(info['stats']['arcs'] >= 1, prefix + ': first-person electric arc')
    check(info['stats']['flames'] > 0, prefix + ': first-person burning enemy')
    check(any(x['n'] > 0 and x['visible'] for x in info['batches']), prefix + ': instanced particles uploaded')
    capture(pg, prefix + '_fp', True)

    E("() => { __game.g.reduceFlash=true; }")
    pg.wait_for_function("__possess.cur.vfx.reduceFlash === true", timeout=15000)
    reduced = E("""() => {
      const P=__possess.cur,V=P.vfx,g=__game.g;
      window.__vfxUpdate(0,P.camera);
      const dims=[V.soft,V.sharp,V.ground].map(b=>b.mesh.material.uniforms.uDim.value); // t292: every glowing thing is dimmed in the one shader
      const a=P.camera.position.clone();a.y-=0.5;
      V.sparks(a,a.clone().set(0,1,0),a.clone().set(0,-0.2,-1).normalize(),0.5);
      return {dims,sparks:V.stats.sparks};
    }""")
    print('  reduced', reduced, flush=True)
    check(all(0 < d < 1 for d in reduced['dims']), prefix + ': first-person effects dim with Reduce flashing')
    check(reduced['sparks'] > 0, prefix + ': impact sparks')

    lim = E("""() => {
      const P=__possess.cur,V=P.vfx,g=__game.g,q=window.__target,S=g.map.mpp||0.05;
      for(let i=0;i<60;i++)V.explosion(q.x*S,q.h+0.2,q.y*S,2,true,0.45,q.h);
      V.update(0,P.camera);
      const result={live:V.live,cap:V.cap,decals:V.liveDecals,tier:V.tier};
      return result;
    }""")
    check(lim['live'] <= lim['cap'] and lim['decals'] <= (8 if lim['tier']=='low' else 20), prefix + ': first-person stress caps ' + str(lim))
    if mobile:
        check(lim['tier'] == 'low' and lim['cap'] <= 380, 'mobile first-person low tier')

    end = E("""() => {
      const P=__possess.cur,V=P.vfx;
      V.flames.clear();
      for(const e of __game.g.enemies)e.el.burn=0;
      for(let i=0;i<140;i++)window.__vfxUpdate(0.1,P.camera); // (a burnt patch stays 12 s)
      return {live:V.live,decals:V.liveDecals};
    }""")
    check(end['live']==0 and end['decals']==0, prefix + ': effects expire ' + str(end))
    E("() => { __possess.cur.exit(); }")
    frames(pg, 2)
    check(E("() => !window.__possess.cur || !window.__possess.cur.alive"), prefix + ': returned to map')
    relevant = [e for e in errors if 'peerjs' not in e.lower() and 'PeerJS' not in e]
    print('  errors', relevant[:10], flush=True)
    check(not relevant, prefix + ': no browser or shader errors')
    b.close()

print('FAILS:', fails or 'none')
sys.exit(1 if fails else 0)
