"""2026-12-22 autopilot: positional hull audio (timber creaks + water laps) of the moored vessels in first person.
Checks on El Morro (Dutch merchant ship) and Isla de Cabras (rowboat):
  - the rig requests creaks and laps over time, and the positional audio engine plays them (spInfo byName creak/lap)
  - paused: no new hull sounds requested
  - zero console / page errors
Usage: /workspace/.venv-pw/bin/python tests/e2e_hullsound.py [--url URL] [--out DIR]"""
from playwright.sync_api import sync_playwright

import argparse, functools, http.server, json, os, socketserver, threading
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

import sys
def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg, flush=True)
    if not cond: fails.append(msg)
OUT = os.path.join(ROOT, 'autopilot_shots'); os.makedirs(OUT, exist_ok=True)
VS = {'morro': (2950, 760 + 130), 'tropical': (640, 1560 - 260)}
MAPS = [('morro', 1700, 1500, 'fort', 'ph_dutch_ship_medium'), ('tropical', 1460, 1500, 'cabras', 'oad_rowboat')]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 720})
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(str(e)))
    G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await ({js}); }})()')
    P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return ({js}); }})()')
    def until(js, ms=30000):
        try: pg.wait_for_function(f'() => {{ const H = window.__game; return ({js}); }}', timeout=ms, polling=200); return True
        except Exception: return False
    for mp, dx, dy, cond, vessel in MAPS:
        print('===', mp, flush=True)
        pg.goto(URL + f'?map={mp}&diff=medium&fpq=medium', wait_until='load', timeout=90000)
        pg.wait_for_function('window.__game && window.__game.g', timeout=60000); pg.wait_for_timeout(800)
        pg.mouse.click(5, 5); pg.keyboard.press('Shift'); pg.wait_for_timeout(300)
        G('H.sandbox()'); G('H.addCredits(90000)'); G('H.g.deployCd = {}')
        G(f'H.deploy("odst", {dx}, {dy})'); pg.wait_for_timeout(1000)
        G('H.selectSquad(H.g.squads.length - 1)')
        pg.wait_for_selector('#sp-possess', timeout=10000); pg.click('#sp-possess')
        ok = until(f"window.__possess && window.__possess.cur && window.__possess.cur.vm.{cond} && window.__possess.cur.openPropsInfo && window.__possess.cur.openPropsInfo() && window.__possess.cur.openPropsInfo().hullSounds", 90000)
        check(ok, f'{mp}: Possess + openProps hull sound hook ready')
        if not ok: continue
        P('H.g.paused = false')
        check(until('H.sfx3d().on', 15000), f'{mp}: positional audio engine on')
        t0 = P('P.openPropsInfo().time')
        until(f'window.__possess.cur.openPropsInfo().time >= {t0} + 3', 120000)
        far = P('P.openPropsInfo()')['hullSounds']
        # move the player close to the moored vessel (shore side) and listen
        vx, vy = VS[mp]
        P(f'(P.obj.x = {vx}, P.obj.y = {vy}, P.obj.squad ? (P.obj.squad.x = {vx}, P.obj.squad.y = {vy}) : 0)')
        pos = P('[P.obj.x, P.obj.y, P.obj.constructor.name]')
        print('  obj', pos, 'mpp', G('H.g.map.mpp'))
        pg.wait_for_timeout(300)
        cam = P('[P.camera.position.x, P.camera.position.z]')
        sp0 = G('H.sfx3d()'); b0 = dict(sp0['byName']); c0 = sp0['culled']
        t0 = P('P.openPropsInfo().time')
        until(f'window.__possess.cur.openPropsInfo().time >= {t0} + 16', 180000)
        info = P('P.openPropsInfo()'); sp = G('H.sfx3d()')
        hs = info['hullSounds']; bn = sp['byName']
        played = {k: (bn.get(k) or 0) - (b0.get(k) or 0) for k in ('creak', 'lap')}
        print('  cam', [round(c, 1) for c in cam], 'far rig', far, 'rig', hs, 'played near', played, 'culled', c0, '->', sp['culled'], 'last', sp.get('last'), flush=True)
        check(hs['creaks'] >= 1, f'{mp}: rig requested timber creaks ({hs["creaks"]})')
        check(hs['laps'] >= 2, f'{mp}: rig requested water laps ({hs["laps"]})')
        check(played['creak'] >= 1, f'{mp}: creaks played positionally near the vessel ({played["creak"]})')
        check(played['lap'] >= 1, f'{mp}: laps played positionally near the vessel ({played["lap"]})')
        P('H.g.paused = true'); pg.wait_for_timeout(400)
        a = P('P.openPropsInfo()')['hullSounds']; pg.wait_for_timeout(2500); bb = P('P.openPropsInfo()')['hullSounds']
        check(a == bb, f'{mp}: paused holds hull sounds ({a} -> {bb})')
        P('H.g.paused = false')
        pg.screenshot(path=os.path.join(OUT, f'2026-12-23_local_hull_{mp}.png'))
        P('P.exit()'); pg.wait_for_timeout(500)
    check(not errors, f'zero console/page errors ({errors[:3]})')
    b.close()
print('PASS' if not fails else 'FAIL: ' + '; '.join(fails))
sys.exit(1 if fails else 0)
