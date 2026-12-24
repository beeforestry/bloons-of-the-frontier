"""t72: the Dart Scout's refined hero GLB loads in Possess: in your own view from behind (t216: no gun_dart viewmodel any more) and in a neighbour's."""
import argparse, functools, http.server, os, socketserver, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'screenshots', 't72'); os.makedirs(OUT, exist_ok=True)
ap = argparse.ArgumentParser(); ap.add_argument('--url'); args = ap.parse_args()
if args.url: URL = args.url.rstrip('/') + '/'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(ROOT, 'dist')))
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/'
fails=[]
def check(c,msg):
    print(('  ok  ' if c else '  FAIL ')+msg, flush=True)
    if not c: fails.append(msg)
def shot(pg, name):
    path=os.path.join(OUT, name+'.png'); pg.screenshot(path=path, full_page=False); print('  shot', path, flush=True)

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME','/usr/bin/google-chrome'), headless=True,
        args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    ctx = browser.new_context(viewport={'width':1600,'height':960})
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page(); pg.on('console', lambda m: print('CONSOLE', m.type, m.text[:300], flush=True) if m.type in ('warning','error') else None)
    pg.goto(URL+'index.html?map=tropical', timeout=60000)
    pg.wait_for_function('window.__game && window.__game.g', timeout=60000); pg.wait_for_timeout(800)

    placed = pg.evaluate("""() => {
      const g = window.__game.g; g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.paused = false;
      const tryPlace = (id, x0, y0) => {
        for (let r=0;r<300;r+=12) for (let a=0;a<16;a++) {
          const x=x0+Math.cos(a/16*Math.PI*2)*r, y=y0+Math.sin(a/16*Math.PI*2)*r;
          if (g.isWaterAt(x,y)) continue;
          const s=g.placementSpot(id,{x,y}); if(!s) continue;
          const t=g.placeTower(id,s); if(t) return g.towers.indexOf(t);
        } return -1;
      };
      let ax=200, ay=200, best=1e9;
      for (let y=80;y<g.map.height;y+=20) for (let x=80;x<g.map.width;x+=20) {
        if (g.isWaterAt(x,y)||!g.grid.isLandAt(x,y)) continue;
        const nl=g.nearestLane({x,y});
        if (nl.dist>40 && nl.dist<140 && nl.dist<best) { best=nl.dist; ax=x; ay=y; }
      }
      const dart=tryPlace('dart_monkey', ax, ay);
      const ninja=tryPlace('ninja_monkey', ax+40, ay);
      const wizard=tryPlace('wizard_monkey', ax-40, ay+30);
      const sniper=tryPlace('sniper_monkey', ax+20, ay-40);
      const apex=tryPlace('super_monkey', ax-60, ay-20);
      const glue=tryPlace('glue_slinger', ax+70, ay+20);
      for (const t of g.towers) { t.upgrade(g); t.upgrade(g); }
      const railTw = g.towers[dart>=0?dart:0];
      const nl = railTw ? g.nearestLane(railTw) : {lane:0,d:g.paths[0].length*0.3};
      const kinds=['red','blue','green','yellow','pink','lead','ceramic','red','blue','green'];
      for (let i=0;i<kinds.length;i++) {
        const e=g.spawnEnemy(kinds[i], Math.max(20, nl.d - 40 + i*16), (i%3-1)*10, nl.lane, 5000);
        e.speedK=0.05;
      }
      for (const id of ['scavenger','hunter']) {
        const e=g.spawnEnemy(id, Math.max(20, nl.d+10), 20, nl.lane, 5000); e.speedK=0.04;
      }
      if (railTw) window.__game.focus(railTw.x, railTw.y, 1.4);
      return {dart,ninja,wizard,sniper,apex,glue,n:g.towers.length,enemies:g.enemies.length};
    }""")
    print('placed', placed, flush=True)
    check(placed['dart']>=0, 'dart placed')
    check(placed['enemies']>=8, 'enemies placed')
    pg.wait_for_timeout(1500)

    def possess(idx):
        pg.evaluate(f"() => window.__game.selectTower({idx})")
        pg.wait_for_timeout(200)
        pg.click('#sp-possess'); pg.wait_for_timeout(2800)
    def exit_fp():
        pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
        pg.evaluate("() => { try{window.__possess&&window.__possess.exit&&window.__possess.exit()}catch(e){} }")
        pg.wait_for_timeout(400)

    possess(placed['dart'])
    for _ in range(40):  # t216: third person: wait for its own model, and for the camera to ease back from it
        k = pg.evaluate("() => { const c=window.__possess.cur; return c ? [!!c.bodyOf, c.specD, !!(c.obj&&c.obj.t&&c.obj.t.combat), c.alive] : null }")
        if k and k[0] and k[1] > 3: break
        pg.wait_for_timeout(500)
    print('seat poll', k, flush=True)
    pg.evaluate("() => window.__possess.cur && window.__possess.cur.aimNearest()"); pg.wait_for_timeout(900)  # the camera swings round behind it
    info = pg.evaluate("""() => { const cur = window.__possess.cur; if (!cur) return {ok:false};
      const o = cur.obj, S = cur.g.map.mpp ?? 0.05, m = cur.towerModels.get(o), cam = cur.camera; let gun = 0; cur.gun.traverse((x) => { if (x.isMesh) gun++; });
      return {ok:true, third: cur.third, shown: !!m && !!m.model && m.root.visible, gun, back: +((cam.position.x - o.x*S) * Math.sin(cur.yaw) + (cam.position.z - o.y*S) * Math.cos(cur.yaw)).toFixed(1), towers3d: cur.vm.towers3d, size: cur.vm.size}; }""")
    print('dart fp', info, flush=True)
    check(info.get('ok'), 'possess dart')
    check(info.get('third') and info.get('shown') and any(n.startswith('glb_tower_dart') for n in info['towers3d']), f"your own Dart Scout's hero GLB is in view ({[n for n in info.get('towers3d', {}) if 'dart' in n]})")
    check(info.get('back', 0) > 2 and info.get('gun') == 0, f"the camera stands {info.get('back')} m behind it, no dart gun in the view ({info.get('gun')} meshes)")
    pg.evaluate("""() => { const cur=window.__possess.cur; const g=window.__game.g; const e=g.enemies.find(x=>x.alive&&x.data.family==='bloon'); if(e&&cur) cur.aimAt(e.x,e.y,1.5); }""")
    pg.wait_for_timeout(600)
    shot(pg, '02_dart_third')
    exit_fp()
    # view the world-space Dart Scout hero from a neighbouring tower
    for key in ('ninja','sniper','wizard','glue','apex'):
        if placed[key] < 0: continue
        possess(placed[key])
        pg.wait_for_timeout(1500)
        r = pg.evaluate(f"""() => {{ const cur=window.__possess.cur; const g=window.__game.g; const t=g.towers[{placed['dart']}];
          if(!cur||!t) return {{}}; cur.aimAt(t.x,t.y,2.3); return {{towers3d: cur.vm.towers3d, size: cur.vm.size}}; }}""")
        pg.wait_for_timeout(900)
        # turn the Dart Scout hero to face the viewer so the front (face, sun emblem) is readable
        pg.evaluate(f"""() => {{ const cur=window.__possess.cur; const g=window.__game.g; const t=g.towers[{placed['dart']}];
          const mm=cur.towerModels.get(t); if(!mm||!mm.model) return; cur.camera.fov=36; g.paused=false; const ov=document.getElementById('ps-pause-ov'); if(ov) ov.hidden=true; cur.camera.updateProjectionMatrix();
          const T=window.__THREE_V||null; const mw=mm.model.matrixWorld.elements; const fx=mw[0], fz=mw[2];
          const p=mm.root.position, c=cur.camera.getWorldPosition(mm.root.position.clone());
          const want=Math.atan2(-(c.z-p.z), c.x-p.x), have=Math.atan2(-fz, fx); mm.root.rotation.y += want-have; cur.aimAt(t.x,t.y,mm.root.position.y+2.25); }}""")
        pg.wait_for_timeout(300)
        print('hero view from', key, r, flush=True)
        check((r.get('towers3d') or {}).get('glb_tower_dart',0) >= 1, 'world Dart Scout hero uses tower_dart.glb')
        check(abs(((r.get('size') or {}).get('tower_dart') or [0,0,0])[1] - 1.96) < 0.4, f"hero size sane {(r.get('size') or {}).get('tower_dart')}")
        shot(pg, '03_fp_world_dart_hero')
        exit_fp(); break
    browser.close()

print('\\n'+('PASS' if not fails else 'FAIL ('+str(len(fails))+')'))
for f in fails: print(' -', f)
raise SystemExit(1 if fails else 0)
