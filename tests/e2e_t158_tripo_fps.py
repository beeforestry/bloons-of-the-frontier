"""t158 e2e: Tripo3D H2.5 FPS viewmodels (Marine/ODST rifle, Spartan/Apex heavy) + Frontier Dart Scout tower
(solid/dart_monkey_0.glb, t253) + the Marksman tower, played from behind with its own model in view (t216: towers hold no gun of their own).
Captures desktop (1280x720) + phone (390x844) screenshots in screenshots/t158/.
Usage: /workspace/.venv-pw/bin/python tests/e2e_t158_tripo_fps.py [--dist DIR | --url URL] [--prefix ""]"""
import argparse, functools, http.server, json, os, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--url')
ap.add_argument('--dist', default='')
ap.add_argument('--prefix', default='')
args = ap.parse_args()

OUT = os.path.join(ROOT, 'screenshots', 't158')
os.makedirs(OUT, exist_ok=True)

if args.url:
    URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    DIST_DIR = args.dist or os.path.join(ROOT, 'dist')
    class PrefixHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            p = path.split('?', 1)[0]
            if p.startswith('/bloons-of-the-frontier/'):
                p = '/' + p[len('/bloons-of-the-frontier/'):]
            return super().translate_path(p)
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(PrefixHandler, directory=DIST_DIR))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'

IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', 'poly-decomp')
errors, fails = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)

PLACE_PAIR = """(() => {
  const g = H.g; g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.paused = false;
  let ax = 0, ay = 0, best = 1e9;
  for (let y = 80; y < g.map.height; y += 24) for (let x = 80; x < g.map.width; x += 24) {
    if (g.isWaterAt(x, y) || !g.grid.isLandAt(x, y)) continue;
    const nl = g.nearestLane({ x, y });
    if (nl.dist > 55 && nl.dist < 130 && nl.dist < best) { best = nl.dist; ax = x; ay = y; }
  }
  const place = (id, ox, oy) => {
    for (let r = 0; r < 260; r += 10) for (let a = 0; a < 16; a++) {
      const x = ax + ox + Math.cos(a / 8 * Math.PI) * r, y = ay + oy + Math.sin(a / 8 * Math.PI) * r;
      if (g.isWaterAt(x, y)) continue;
      const s = g.placementSpot(id, { x, y });
      if (s) { const t = g.placeTower(id, s); if (t) return { i: g.towers.indexOf(t), x: t.x, y: t.y }; }
    }
    return null;
  };
  const dart = place('dart_monkey', 0, 0);
  const sniper = dart ? place('sniper_monkey', 22, 0) : null;
  return { dart, sniper };
})()"""

TOWER_TRIS = """((idx) => {
  const t = H.g.towers[idx]; const m = P.towerModels.get(t);
  if (!m || !m.model) return null;
  let tris = 0;
  m.model.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; } });
  return { tris, keys: Object.keys(P.vm.towers3d) };
})"""

# t216: a possessed tower is seen from behind: where the camera stands, what is drawn of the tower and that nothing is in your hands
SEAT = """((() => {
  const o = P.obj, S = H.g.map.mpp ?? 0.05, m = P.towerModels.get(o), cam = P.camera, v = m.root.position.clone(); v.y += P.body.h / 2;
  const back = (cam.position.x - o.x * S) * Math.sin(P.yaw) + (cam.position.z - o.y * S) * Math.cos(P.yaw); v.project(cam);
  let gun = 0; P.gun.traverse(x => { if (x.isMesh) gun++; });
  return { third: P.third, shown: !!m.model && m.root.visible, glb: Object.keys(P.vm.towers3d).filter(k => /^glb_(tower_sniper|solid.sniper_monkey)/.test(k)), back: +back.toFixed(1), h: +P.body.h.toFixed(2), x: +v.x.toFixed(2), y: +v.y.toFixed(2), gun, hands: P.vm.hands, canScope: P.canScope };
})())"""

pfx = args.prefix

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
        headless=True,
        args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    )
    glb_status = {}

    def run_desktop():
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.on('response', lambda r: glb_status.__setitem__(r.url.split('/')[-1].split('?')[0], r.status) if '.glb' in r.url else None)
        G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
        P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
        def until(js, ms=60000):
            try:
                pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=150)
                return True
            except Exception:
                return False

        sep = '&' if '?' in URL else '?'
        pg.goto(URL + sep + 'map=morro&diff=medium&fpq=high', timeout=90000)
        pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
        pg.wait_for_timeout(1500)

        pair = G(PLACE_PAIR)
        check(pair and pair['dart'] and pair['sniper'], f'desktop: placed dart+sniper towers {pair}')
        di, dx, dy = pair['dart']['i'], pair['dart']['x'], pair['dart']['y']
        si, sx, sy = pair['sniper']['i'], pair['sniper']['x'], pair['sniper']['y']

        # 1. Deploy & possess Marine (M4 Carbine + Multicam Gloved Hands)
        G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}')
        G(f'H.deploy("marine", {dx + 45}, {dy + 25})')
        pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_selector('#sp-possess', timeout=8000)
        pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("own_")', 90000), 'desktop: Marine viewmodel loaded')
        pg.wait_for_timeout(1500)
        vm_m = P('({ kind: P.vm.kind, hands: P.vm.hands, gunCh: P.gun.children.length })')
        print('  marine vm:', vm_m, flush=True)
        check(vm_m['kind'] == 'own_carbine', f"desktop: Marine vm.kind == own_carbine ({vm_m})")
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        # Look out over El Morro battlefield for clean FPS shot
        P(f'P.aimAt({dx - 120}, {dy - 80}, P.eye().y - 0.1)')
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}fps_marine_rifle.png'))

        # 2. Close-up of Dart Scout + Marksman Scout towers on El Morro
        check(until(f'(() => {{ const P = window.__possess.cur; const m1 = P.towerModels.get(H.g.towers[{di}]); const m2 = P.towerModels.get(H.g.towers[{si}]); return m1 && m1.model && m2 && m2.model; }})()', 60000), 'desktop: both Dart + Marksman tower models loaded')
        d_info = P(f'({TOWER_TRIS})({di})')
        print('  dart tower info:', d_info, flush=True)
        check(d_info and any(k.startswith('glb_solid/dart_monkey') for k in d_info['keys']), f'desktop: the map art\'s own Dart Scout used ({d_info})')
        check(d_info and 4000 <= d_info['tris'] <= 25000, f"desktop: dart tower tris {d_info and d_info['tris']}")
        # Aim both towers toward our camera spot
        cx, cy = (dx + sx) / 2, (dy + sy) / 2
        P(f'P.obj.x = {cx + 16}; P.obj.y = {cy + 26}')
        G(f'H.g.towers[{di}].aim = Math.atan2({cy + 26 - dy}, {cx + 16 - dx}); H.g.towers[{si}].aim = Math.atan2({cy + 26 - sy}, {cx + 16 - sx})')
        pg.wait_for_timeout(500)
        P(f'P.aimAt({cx}, {cy}, P.eye().y - 0.55)')
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}tower_dart_close.png' if not pfx else f'{pfx}tower_dart.png'))

        # 3. Possess the Marksman Scout tower (t216: third person, its own model in view, scope kept)
        P('P.exit()'); pg.wait_for_timeout(800)
        G(f'H.selectTower({si})'); pg.wait_for_timeout(400)
        pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.isTower && !!window.__possess.cur.bodyOf', 90000), 'desktop: Marksman tower possessed, its own model loaded')
        pg.wait_for_timeout(1200)
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        until('window.__possess.cur.specD > 3', 20000)  # the camera eases back from it
        vm_s = P(SEAT)
        print('  sniper seat:', vm_s, flush=True)
        check(vm_s['third'] and vm_s['shown'] and vm_s['glb'], f"desktop: the Marksman's own model is in view ({vm_s})")
        check(vm_s['back'] > 2 and abs(vm_s['x']) < 0.1 and -1 < vm_s['y'] < 0, f"desktop: seen from {vm_s['back']} m behind, under the crosshair")
        check(vm_s['gun'] == 0 and vm_s['hands'] == 0, 'desktop: no gun or hands float in the view')
        check(vm_s['canScope'], 'desktop: the Marksman can still aim down the scope')
        pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}tower_sniper_third.png' if not pfx else f'{pfx}tower_sniper.png'))

        # 4. Deploy & possess Spartan / Aegis Operative (Heavy Tactical Bullpup DMR + Armored Gauntlets)
        P('P.exit()'); pg.wait_for_timeout(800)
        G('H.g.deployCd = {}')
        G(f'H.deploy("spartan", {dx + 60}, {dy + 40})')
        pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_selector('#sp-possess', timeout=8000)
        pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("own_")', 90000), 'desktop: Spartan viewmodel loaded')
        pg.wait_for_timeout(1200)
        vm_h = P('({ kind: P.vm.kind, hands: P.vm.hands })')
        print('  spartan vm:', vm_h, flush=True)
        check(vm_h['kind'] == 'own_heavy', f"desktop: Spartan vm.kind == own_heavy ({vm_h})")
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}fps_spartan_heavy.png' if not pfx else f'{pfx}fps_spartan.png'))

        ctx.close()

    def run_phone():
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
        P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
        def until(js, ms=60000):
            try:
                pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=150)
                return True
            except Exception:
                return False

        sep = '&' if '?' in URL else '?'
        pg.goto(URL + sep + 'map=morro&diff=medium&fpq=medium', timeout=90000)
        pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
        pg.wait_for_timeout(1500)
        G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}; H.g.paused = false;')
        G('H.deploy("marine", 760, 1580)')
        pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_timeout(400)
        try:
            pg.click('#btn-possess', timeout=5000)
        except Exception:
            pg.click('#sp-possess', timeout=5000)
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("own_")', 90000), 'phone: Marine viewmodel loaded')
        pg.wait_for_timeout(1400)
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}phone_fps_marine.png' if not pfx else f'{pfx}phone_fps.png'))
        ctx.close()

    run_desktop()
    run_phone()

    for req in ('dart_monkey_0.glb',):
        check(glb_status.get(req) == 200, f'HTTP 200 for {req} (got {glb_status.get(req)})')
    check(not errors, f'no console/page errors ({errors[:5]})')

print('RESULT', 'PASS' if not fails else 'FAIL ' + '; '.join(fails), flush=True)
if fails:
    raise SystemExit(1)
