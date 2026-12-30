"""t150 e2e: Tripo3D Marksman Scout (sniper_monkey) in first person.
Places a Marksman Scout on El Morro / Isla de Cabras, possesses a nearby trooper, checks the Tripo GLB loaded
(towers3d key glb_tower_sniper_tripo), that the model turns with the tower aim, that tiers scale up, that possessing
the Marksman itself still works (viewmodel), zero console errors. Screenshots -> screenshots/t150/.
Usage: /workspace/.venv-pw/bin/python tests/e2e_t150_sniper_tripo.py [--dist DIR | --url URL] [--tag local]"""
import argparse, functools, http.server, json, math, os, socketserver, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--dist', default=''); ap.add_argument('--tag', default='local'); args = ap.parse_args()
OUT = os.path.join(ROOT, 'screenshots', 't150'); os.makedirs(OUT, exist_ok=True)
if args.url: URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=args.dist or os.path.join(ROOT, 'dist'))); httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/index.html'
IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', 'poly-decomp')
errors, fails = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)
PLACE = """(() => { const g = H.g; g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.paused = false;
  let ax = 0, ay = 0, best = 1e9;
  for (let y = 80; y < g.map.height; y += 24) for (let x = 80; x < g.map.width; x += 24) {
    if (g.isWaterAt(x, y) || !g.grid.isLandAt(x, y)) continue; const nl = g.nearestLane({ x, y });
    if (nl.dist > 50 && nl.dist < 130 && nl.dist < best) { best = nl.dist; ax = x; ay = y; } }
  let t = null; for (let r = 0; r < 300 && !t; r += 12) for (let a = 0; a < 16 && !t; a++) { const x = ax + Math.cos(a / 8 * Math.PI) * r, y = ay + Math.sin(a / 8 * Math.PI) * r;
    if (g.isWaterAt(x, y)) continue; const s = g.placementSpot('sniper_monkey', { x, y }); if (s) t = g.placeTower('sniper_monkey', s); }
  if (!t) return null; return { i: g.towers.indexOf(t), x: t.x, y: t.y }; })()"""
INFO = """(() => { const t = H.g.towers[%d]; const m = P.towerModels.get(t); if (!m || !m.model) return null;
  const box = new P.camera.constructor ? null : null; let tris = 0, tex = [];
  m.model.traverse(o => { if (o.isMesh) { const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
    const mt = o.material; tex.push([!!(mt.map && mt.map.image), mt.map && mt.map.image ? mt.map.image.width : 0, !!mt.normalMap, mt.type]); } });
  m.model.updateMatrixWorld(true);
  return { tris, tex, keys: Object.keys(P.vm.towers3d), size: P.vm.size, headYaw: m.head.rotation.y, aim: t.aim, tier: t.tier,
    scale: m.root.scale.x, pos: m.root.position.toArray(), visible: m.root.visible }; })()"""
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp, phone, q in [('morro', False, 'high'), ('morro', True, 'low'), ('tropical', False, 'high')]:
        vp = {'width': 390, 'height': 844} if phone else {'width': 1280, 'height': 760}
        ctx = b.new_context(**({'viewport': vp, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True} if phone else {'viewport': vp}))
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')"); pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        glb_status = []
        pg.on('response', lambda r: glb_status.append((r.url.split('/')[-1], r.status)) if r.url.endswith('.glb') and 'sniper' in r.url else None)
        G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
        P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
        def until(js, ms=30000):
            try: pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=150); return True
            except Exception: return False
        tag = f"{args.tag}_{mp}{'_phone' if phone else ''}"
        sep = '&' if '?' in URL else '?'
        pg.goto(URL + sep + f'map={mp}&diff=medium&fpq={q}', timeout=90000); pg.wait_for_function('window.__game && window.__game.g', timeout=60000); pg.wait_for_timeout(1500)
        placed = G(PLACE); check(placed is not None, f'{tag}: Marksman Scout placed'); print('  sniper', placed)
        i = placed['i']; tx, ty = placed['x'], placed['y']
        # nearby trooper to look at the tower from outside
        G('H.sandbox(); H.addCredits(90000)'); G('H.g.deployCd = {}')
        G(f'H.deploy("odst", {tx + 90}, {ty + 60})'); pg.wait_for_timeout(1200)
        G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=8000); pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.scene', 120000), f'{tag}: entered first person as trooper')
        pg.wait_for_timeout(3000)
        check(until(f'(() => {{ const t = H.g.towers[{i}]; const P = window.__possess.cur; const m = P.towerModels.get(t); return m && m.model; }})()', 60000), f'{tag}: tower model loaded')
        info = P(INFO % i); print('  info', json.dumps(info))
        check(info and any(k.startswith('glb_solid/sniper_monkey') for k in info['keys']), f'{tag}: the map art\'s own model used for Marksman Scout')
        check(info and info['tris'] >= 15000 and info['tris'] <= 25000, f"{tag}: triangle count {info and info['tris']}")
        check(info and info['tex'] and info['tex'][0][0] and info['tex'][0][1] == 1024, f"{tag}: PBR base colour texture 1024 ({info and info['tex']})")
        check(any(n.startswith('sniper_monkey_') and s == 200 for n, s in glb_status), f'{tag}: sniper_monkey fetched 200 {glb_status}')
        # stand a few metres from the tower, look at it; aim the tower away from us and toward us
        views = {'front': (34, 0), 'side': (0, 34), 'back': (-34, 0), 'otherside': (0, -34)}
        for vn, (ox, oy) in views.items():
            G(f'H.g.towers[{i}].aim = 0')
            P(f'P.obj.x = {tx + ox}; P.obj.y = {ty + oy}'); pg.wait_for_timeout(400)
            P(f'P.aimAt({tx}, {ty}, P.eye().y - 0.6)'); P('P.el.msg && (P.el.msg.style.visibility = "hidden")'); pg.wait_for_timeout(900)
            pg.screenshot(path=f'{OUT}/{tag}_view_{vn}.png')
        # aim rotation: hold each aim for a few frames (no enemies yet, so nothing else turns the tower), head yaw must be -aim
        res = []
        for a in [0, math.pi / 2, math.pi, -math.pi / 2]:
            for k in range(6): G(f'H.g.towers[{i}].aim = {a}'); pg.wait_for_timeout(60)
            pg.wait_for_timeout(300)
            inf = P(INFO % i); res.append((round(inf['aim'], 2), round(inf['headYaw'], 2)))
            P(f'P.obj.x = {tx}; P.obj.y = {ty + 34}'); pg.wait_for_timeout(300); P(f'P.aimAt({tx}, {ty}, P.eye().y - 0.6)'); pg.wait_for_timeout(500)
            pg.screenshot(path=f'{OUT}/{tag}_aim_{round(math.degrees(a))}.png')
        print('  aim->headYaw', res)
        check(len(set(r[0] for r in res)) == 4 and all(abs(((hy + a + math.pi) % (2 * math.pi)) - math.pi) < 0.05 for a, hy in res), f'{tag}: model turns with the tower aim, head yaw = -aim {res}')
        # tiers
        scales = []
        for tier in range(3):
            pass
            P(f'P.obj.x = {tx + 24}; P.obj.y = {ty + 24}'); pg.wait_for_timeout(300); P(f'P.aimAt({tx}, {ty}, P.eye().y - 0.6)'); P('P.el.msg && (P.el.msg.style.visibility = "hidden")'); pg.wait_for_timeout(900); inf = P(INFO % i); scales.append((inf['tier'], round(inf['scale'], 3), inf['tris']))
            pg.screenshot(path=f'{OUT}/{tag}_tier{tier}.png')
            if tier < 2: print('   upgrade', G(f'H.g.towers[{i}].upgrade(H.g)'), G('H.g.res.credits')); pg.wait_for_timeout(1500); until(f'(() => {{ const m = window.__possess.cur.towerModels.get(H.g.towers[{i}]); return m && m.model; }})()', 30000)
        print('  tiers', scales)
        check(len(scales) == 3 and scales[0][0] == 0 and scales[2][0] == 2 and scales[0][1] < scales[1][1] < scales[2][1], f'{tag}: tiers scale up {scales}')
        check(all(s[2] >= 15000 for s in scales), f'{tag}: Tripo model kept across tiers')
        P('P.exit()'); pg.wait_for_timeout(1000)
        # possess the Marksman itself
        G(f'H.selectTower({i})'); pg.wait_for_timeout(400)
        btn = '#btn-possess' if phone else '#sp-possess'
        try:
            pg.click(btn, timeout=5000)
        except Exception:
            G(f'H.selectTower({i})'); pg.click('#sp-possess')
        check(until('window.__possess && window.__possess.cur && window.__possess.cur.scene', 60000), f'{tag}: possessed the Marksman Scout')
        pg.wait_for_timeout(2500)
        st = P('({ me: P.obj && P.obj.data && P.obj.data.id, gun: P.gun && P.gun.children.length, weapon: P.state().weaponSfx })'); print('  possessed', st)
        check(st['me'] == 'sniper_monkey', f'{tag}: first person is the Marksman')
        pg.screenshot(path=f'{OUT}/{tag}_possessed.png')
        pg.keyboard.down('Shift'); pg.wait_for_timeout(800); pg.screenshot(path=f'{OUT}/{tag}_possessed_scope.png'); pg.keyboard.up('Shift')
        ft = P("""(() => { const r = P.renderer; const t = []; for (let k = 0; k < 30; k++) { const t0 = performance.now(); r.render(P.scene, P.camera); t.push(performance.now() - t0); } t.sort((a, b) => a - b); return { med: +t[15].toFixed(2), calls: r.info.render.calls, tris: r.info.render.triangles }; })()""")
        print('  RENDER', tag, ft)
        ctx.close()
    check(not errors, f'no console errors {errors[:5]}')
print('RESULT', 'PASS' if not fails else 'FAIL ' + '; '.join(fails))
