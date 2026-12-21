"""e2e_openprops_live.py (autopilot 2026-12-21): live Batch 1 coastal 3D props in Possess.
Verifies on both El Morro (morro) and Isla de Cabras (tropical):
  - Water vessels (ph_dutch_ship_medium, oad_rowboat) load with waterline foam rings and exhibit
    real wave-driven heave/pitch/roll over time when unpaused.
  - Pause safety: while paused, vessel kinematics, lantern flicker, plant sway, and ticks hold
    completely steady (zero jitter/drift), and resume cleanly on unpause.
  - Colonial lanterns (ph_wooden_lantern_01) have active warm flame core + halo glow meshes and flicker.
  - Tropical PBR plants (pachira, anthurium) sway gently in the coastal breeze on Isla de Cabras.
  - Zero console errors and zero uncaught page errors.
Usage: /workspace/.venv-pw/bin/python tests/e2e_openprops_live.py [--url URL]"""
import argparse, http.server, json, os, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--url')
args = ap.parse_args()

if args.url:
    URL = args.url.rstrip('/') + '/index.html'
else:
    DIST = os.path.join(ROOT, 'dist')
    PREFIX = '/bloons-of-the-frontier'
    class PrefixHandler(http.server.SimpleHTTPRequestHandler):
        def __init__(self, *a, **kw):
            super().__init__(*a, directory=DIST, **kw)
        def translate_path(self, path):
            clean = path.split('?', 1)[0].split('#', 1)[0]
            if clean == PREFIX or clean.startswith(PREFIX + '/'):
                rel = clean[len(PREFIX):] or '/'
                return super().translate_path(rel)
            return super().translate_path(path)
        def log_message(self, *a): pass
    httpd = socketserver.TCPServer(('127.0.0.1', 0), PrefixHandler)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}{PREFIX}/index.html'

IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS')
errors, fails = [], []

def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg, flush=True)
    if not cond:
        fails.append(msg)

def span(vals):
    return (max(vals) - min(vals)) if vals else 0.0

MAPS = (
    ('morro', 1700, 1500, 'fort', 'ph_dutch_ship_medium', 3, 0),
    ('tropical', 1460, 1500, 'cabras', 'oad_rowboat', 1, 9),
)

with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'),
        headless=True,
        args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
    )
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))

    G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
    P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')

    def until(js, ms=30000):
        try:
            pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=200)
            return True
        except Exception:
            return False

    for mp, dx, dy, cond, vessel_name, exp_lanterns, exp_plants in MAPS:
        print(f'=== {mp} ===', flush=True)
        pg.goto(URL + f'?map={mp}&diff=medium&fpq=medium', timeout=90000)
        pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
        pg.wait_for_timeout(800)
        pg.mouse.click(5, 5)
        pg.keyboard.press('Shift')
        pg.wait_for_timeout(300)

        G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}')
        G(f'H.deploy("odst", {dx}, {dy})')
        pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_selector('#sp-possess', timeout=10000)
        pg.click('#sp-possess')

        ready = until(
            f'window.__possess && window.__possess.cur && window.__possess.cur.vm.{cond}'
            ' && window.__possess.cur.openPropsInfo && window.__possess.cur.openPropsInfo()'
            ' && window.__possess.cur.openPropsInfo().ticks >= 4',
            90000,
        )
        check(ready, f'{mp}: Possess + openPropsInfo ready')
        if not ready:
            continue

        # Ensure unpaused
        P('H.g.paused = false')

        # Inspect scene meshes for glow + foam ring
        scene_counts = P("""(() => {
            const grp = P.scene.getObjectByName('openProps');
            let flames = 0, halos = 0, foams = 0;
            if (grp) grp.traverse(o => {
                if (o.name === 'lantern_flame') flames++;
                if (o.name === 'lantern_halo') halos++;
                if (o.name && o.name.startsWith('openprop_foam_')) foams++;
            });
            return { hasGrp: !!grp, flames, halos, foams, oceanMode: P.vm.ocean ? P.vm.ocean.mode : null };
        })()""")
        print('  scene:', scene_counts, flush=True)
        check(scene_counts['hasGrp'], f'{mp}: openProps group present in scene')
        check(scene_counts['flames'] == exp_lanterns and scene_counts['halos'] == exp_lanterns,
              f'{mp}: lantern glow meshes ({scene_counts["flames"]} flames, {scene_counts["halos"]} halos, expected {exp_lanterns})')
        check(scene_counts['foams'] == 1, f'{mp}: waterline foam ring present ({scene_counts["foams"]})')

        # Sample kinematics across real advancing frames (~2.5s of sim time)
        samples = [P('P.openPropsInfo()')]
        for _ in range(7):
            prev_t = samples[-1]['time']
            until(f'window.__possess.cur.openPropsInfo().time >= {prev_t} + 0.35', 25000)
            samples.append(P('P.openPropsInfo()'))

        s0 = samples[0]
        check(len(s0['vessels']) == 1 and s0['vessels'][0]['name'] == vessel_name,
              f'{mp}: vessel {vessel_name} tracked ({[v["name"] for v in s0["vessels"]]})')
        check(s0['lanterns']['count'] == exp_lanterns, f'{mp}: lantern count == {exp_lanterns}')
        check(s0['plants']['count'] == exp_plants, f'{mp}: plant count == {exp_plants}')

        ys = [s['vessels'][0]['y'] for s in samples]
        wy = [s['vessels'][0]['waveY'] for s in samples]
        ps = [s['vessels'][0]['pitch'] for s in samples]
        rs = [s['vessels'][0]['roll'] for s in samples]
        li = [s['lanterns']['avgIntensity'] for s in samples]
        print(f'  kinematics: ticks {samples[0]["ticks"]}->{samples[-1]["ticks"]}, time {samples[0]["time"]}->{samples[-1]["time"]}, '
              f'waveY span={span(wy):.4f}, y span={span(ys):.4f}, pitch span={span(ps):.5f}, roll span={span(rs):.5f}, lantern span={span(li):.4f}', flush=True)
        check(span(wy) > 0.004, f'{mp}: ocean waveY varies ({span(wy):.4f} m)')
        check(span(ys) > 0.001, f'{mp}: vessel heave y varies ({span(ys):.4f} m)')
        check(span(ps) > 0.0003 or span(rs) > 0.0003,
              f'{mp}: vessel pitch/roll varies (pitch span {span(ps):.5f}, roll span {span(rs):.5f})')
        check(min(li) > 0.5 and span(li) > 0.008,
              f'{mp}: lantern glow active & flickers (min={min(li):.3f}, span={span(li):.4f})')

        if exp_plants > 0:
            max_tilts = [s['plants']['maxTilt'] for s in samples]
            p0_tilts = [s['plants']['tilts'][0] for s in samples]
            check(max(max_tilts) > 0.005, f'{mp}: tropical plants tilted by breeze (maxTilt={max(max_tilts):.4f})')
            check(span(p0_tilts) > 0.0005, f'{mp}: tropical plant sway animates (span={span(p0_tilts):.5f})')

        # Pause safety: freeze completely while paused
        P('P.setPause(true)')
        # Wait for at least 1 rAF to render while paused, then verify ocean keeps running while openProps stays frozen
        pg.wait_for_timeout(400)
        pa = P('P.openPropsInfo()')
        ot0 = P('P.vm.ocean ? P.vm.ocean.time : 0')
        until(f'(window.__possess.cur.vm.ocean ? window.__possess.cur.vm.ocean.time : 0) >= {ot0} + 0.3', 15000)
        pb = P('P.openPropsInfo()')
        check(pa['ticks'] == pb['ticks'] and pa['time'] == pb['time'],
              f'{mp}: paused holds ticks/time steady ({pa["ticks"]} -> {pb["ticks"]})')
        check(pa['vessels'] == pb['vessels'], f'{mp}: paused holds vessel heave/pitch/roll/yaw steady')
        check(pa['lanterns'] == pb['lanterns'], f'{mp}: paused holds lantern flicker steady')
        check(pa['plants'] == pb['plants'], f'{mp}: paused holds plant sway steady')

        # Resume cleanly on unpause
        P('P.setPause(false)')
        resumed = until(f'window.__possess.cur.openPropsInfo().ticks > {pb["ticks"]}', 15000)
        pc = P('P.openPropsInfo()')
        check(resumed and pc['ticks'] > pb['ticks'], f'{mp}: unpause resumes ticking ({pb["ticks"]} -> {pc["ticks"]})')

        P('P.exit()')
        pg.wait_for_timeout(500)

    check(not errors, f'zero console/page errors ({errors[:3]})')
    b.close()

print('PASS' if not fails else f'FAIL ({len(fails)})', fails)
raise SystemExit(1 if fails else 0)
