"""t158 e2e: Tripo3D H2.5 FPS viewmodels (Marine/ODST rifle, Marksman sniper, Spartan/Apex heavy)
+ Frontier Dart Scout tower (tower_dart_tripo.glb).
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
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("tripo_")', 90000), 'desktop: Marine Tripo viewmodel loaded')
        pg.wait_for_timeout(1500)
        vm_m = P('({ kind: P.vm.kind, hands: P.vm.hands, gunCh: P.gun.children.length })')
        print('  marine vm:', vm_m, flush=True)
        check(vm_m['kind'] == 'tripo_vm_rifle_hands_tripo', f"desktop: Marine vm.kind == tripo_vm_rifle_hands_tripo ({vm_m})")
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        # Look out over El Morro battlefield for clean FPS shot
        P(f'P.aimAt({dx - 120}, {dy - 80}, P.eye().y - 0.1)')
        pg.wait_for_timeout(700)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}fps_marine_rifle.png'))

        # 2. Close-up of Dart Scout + Marksman Scout towers on El Morro
        check(until(f'(() => {{ const P = window.__possess.cur; const m1 = P.towerModels.get(H.g.towers[{di}]); const m2 = P.towerModels.get(H.g.towers[{si}]); return m1 && m1.model && m2 && m2.model; }})()', 60000), 'desktop: both Dart + Marksman tower models loaded')
        d_info = P(f'({TOWER_TRIS})({di})')
        print('  dart tower info:', d_info, flush=True)
        check(d_info and 'glb_tower_dart_tripo' in d_info['keys'], f'desktop: tower_dart_tripo used ({d_info})')
        check(d_info and 15000 <= d_info['tris'] <= 25000, f"desktop: dart tower tris {d_info and d_info['tris']}")
        # Aim both towers toward our camera spot
        cx, cy = (dx + sx) / 2, (dy + sy) / 2
        P(f'P.obj.x = {cx + 16}; P.obj.y = {cy + 26}')
        G(f'H.g.towers[{di}].aim = Math.atan2({cy + 26 - dy}, {cx + 16 - dx}); H.g.towers[{si}].aim = Math.atan2({cy + 26 - sy}, {cx + 16 - sx})')
        pg.wait_for_timeout(500)
        P(f'P.aimAt({cx}, {cy}, P.eye().y - 0.55)')
        pg.wait_for_timeout(800)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}tower_dart_close.png' if not pfx else f'{pfx}tower_dart.png'))

        # 3. Possess Marksman Scout (Bolt-Action Sniper Rifle + Olive Gloved Hands)
        P('P.exit()'); pg.wait_for_timeout(800)
        G(f'H.selectTower({si})'); pg.wait_for_timeout(400)
        pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("tripo_")', 90000), 'desktop: Sniper Tripo viewmodel loaded')
        pg.wait_for_timeout(1200)
        vm_s = P('({ kind: P.vm.kind, hands: P.vm.hands, canScope: P.canScope })')
        print('  sniper vm:', vm_s, flush=True)
        check(vm_s['kind'] == 'tripo_vm_sniper_hands_tripo', f"desktop: Sniper vm.kind == tripo_vm_sniper_hands_tripo ({vm_s})")
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        pg.wait_for_timeout(600)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}fps_sniper_rifle.png' if not pfx else f'{pfx}fps_sniper.png'))

        # 4. Deploy & possess Spartan / Aegis Operative (Heavy Tactical Bullpup DMR + Armored Gauntlets)
        P('P.exit()'); pg.wait_for_timeout(800)
        G('H.g.deployCd = {}')
        G(f'H.deploy("spartan", {dx + 60}, {dy + 40})')
        pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_selector('#sp-possess', timeout=8000)
        pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("tripo_")', 90000), 'desktop: Spartan Tripo viewmodel loaded')
        pg.wait_for_timeout(1200)
        vm_h = P('({ kind: P.vm.kind, hands: P.vm.hands })')
        print('  spartan vm:', vm_h, flush=True)
        check(vm_h['kind'] == 'tripo_vm_heavy_hands_tripo', f"desktop: Spartan vm.kind == tripo_vm_heavy_hands_tripo ({vm_h})")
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
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind.startsWith("tripo_")', 90000), 'phone: Marine Tripo viewmodel loaded')
        pg.wait_for_timeout(1400)
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        pg.wait_for_timeout(500)
        pg.screenshot(path=os.path.join(OUT, f'{pfx}phone_fps_marine.png' if not pfx else f'{pfx}phone_fps.png'))
        ctx.close()

    run_desktop()
    run_phone()

    for req in ('vm_rifle_hands_tripo.glb', 'vm_sniper_hands_tripo.glb', 'vm_heavy_hands_tripo.glb', 'tower_dart_tripo.glb'):
        check(glb_status.get(req) == 200, f'HTTP 200 for {req} (got {glb_status.get(req)})')
    check(not errors, f'no console/page errors ({errors[:5]})')

print('RESULT', 'PASS' if not fails else 'FAIL ' + '; '.join(fails), flush=True)
if fails:
    raise SystemExit(1)
