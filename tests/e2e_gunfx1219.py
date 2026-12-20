"""2026-12-19 autopilot e2e: first-person gun juice (src/fps/gunfx.ts) - star muzzle flash + muzzle light,
ejected brass casings that fall / bounce / settle, muzzle smoke. Desktop + phone landscape, El Morro.
Screenshots -> --out (default screenshots/gunfx1219).
Usage: /workspace/.venv-pw/bin/python tests/e2e_gunfx1219.py [--dist DIR | --url URL] [--out DIR]"""
import argparse, functools, http.server, json, os, socketserver, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--dist', default=''); ap.add_argument('--out', default='')
args = ap.parse_args()
OUT = args.out or os.path.join(ROOT, 'screenshots', 'gunfx1219'); os.makedirs(OUT, exist_ok=True)
if args.url:
    URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            p = path.split('?', 1)[0]
            if p.startswith('/bloons-of-the-frontier/'): p = '/' + p[len('/bloons-of-the-frontier/'):]
            return super().translate_path(p)
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=args.dist or os.path.join(ROOT, 'dist')))
    httpd.daemon_threads = True; threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'
IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', 'poly-decomp')
errors, fails = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)

def run(b, tag, vp, mobile):
    kw = dict(viewport=vp)
    if mobile: kw.update(has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx = b.new_context(**kw); ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.on('console', lambda m: errors.append(f'[{tag}] ' + m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(f'[{tag}] ' + str(e)))
    G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
    P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
    def until(js, ms=60000):
        try: pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=50); return True
        except Exception: return False
    sep = '&' if '?' in URL else '?'
    pg.goto(URL + sep + 'map=morro&diff=medium&fpq=high', timeout=90000)
    pg.wait_for_function('window.__game && window.__game.g', timeout=60000); pg.wait_for_timeout(1500)
    G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}')
    pt = G('H.lanePoint(0, 0.55)')
    G(f'H.deploy("marine", {pt["x"]}, {pt["y"] + 70})'); pg.wait_for_timeout(1200)
    G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=8000)
    if mobile: pg.evaluate('document.querySelector("#sp-possess").click()')
    else: pg.click('#sp-possess')
    check(until('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind !== "box"', 90000), f'{tag}: possessed Marine, viewmodel loaded')
    pg.wait_for_timeout(2500)
    P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
    info0 = P('P.gunFxInfo()')
    check(info0 is not None, f'{tag}: gun fx installed ({info0})')
    print('  vm', P('P.vm.kind'), 'sfx', P('P.weaponSfx()'), flush=True)
    # look slightly down the lane / ahead and fire a short burst
    P('P.aimNearest()')
    pg.screenshot(path=os.path.join(OUT, f'{tag}_before.png'))
    P('P.setFire(true)')
    got = until('window.__possess.cur.gunFxInfo() && window.__possess.cur.gunFxInfo().casings >= 1', 15000)
    pg.wait_for_timeout(700)
    P('P.setFire(false)')
    # held flash + light for a deterministic screenshot of the star flash, brass in the air and smoke
    P('P.holdGunFx(true)'); P('P.setFire(true)')
    until('window.__possess.cur.gunFxInfo().light > 0.5', 8000)
    P('P.setFire(false)'); pg.wait_for_timeout(120)
    pg.screenshot(path=os.path.join(OUT, f'{tag}_fire.png'))
    P('P.holdGunFx(false)')
    info = P('P.gunFxInfo()')
    print('  fx', info, flush=True)
    check(got and info['flashes'] >= 1, f"{tag}: shots drove the star flash ({info['flashes']})")
    check(info['casings'] >= 1 and info['casings'] == info['flashes'], f"{tag}: one brass casing per shot ({info['casings']} / {info['flashes']})")
    check(info['smoke'] >= 1, f"{tag}: muzzle smoke puffs ({info['smoke']})")
    check(info['lightPeak'] > 3, f"{tag}: muzzle light flashed (peak {info['lightPeak']})")
    check(info['kind'] in ('rifle', 'smg'), f"{tag}: Marine counted as a gun ({info['kind']})")
    # casings fall and settle on the ground
    settled = until('window.__possess.cur.gunFxInfo().casingPos.some(c => c[3] === 1)', 30000)
    pos = P('P.gunFxInfo().casingPos')
    print('  casings', pos, flush=True)
    check(settled, f'{tag}: casings fall and settle on the ground')
    pg.wait_for_timeout(2500)
    gone = until('window.__possess.cur.gunFxInfo().liveCasings === 0 && window.__possess.cur.gunFxInfo().liveSmoke === 0', 90000)
    check(gone, f'{tag}: casings + smoke expire (pooled, nothing leaks)')
    check(P('P.gunFxInfo().light') == 0, f'{tag}: muzzle light back to 0 when idle')
    # Marksman sniper: bigger flash + casing
    if not mobile:
        P('P.exit()'); pg.wait_for_timeout(800)
        pair = G("""(() => { const g = H.g; for (let y = 80; y < g.map.height; y += 24) for (let x = 80; x < g.map.width; x += 24) {
            if (g.isWaterAt(x, y) || !g.grid.isLandAt(x, y)) continue; const s = g.placementSpot('sniper_monkey', { x, y });
            if (s) { const t = g.placeTower('sniper_monkey', s); if (t) return { i: g.towers.indexOf(t) }; } } return null; })()""")
        if pair:
            G(f'H.selectTower({pair["i"]})'); pg.wait_for_selector('#sp-possess', timeout=8000); pg.click('#sp-possess')
            check(until('window.__possess && window.__possess.cur && window.__possess.cur.gunFxInfo()', 90000), f'{tag}: possessed Marksman Scout')
            pg.wait_for_timeout(2000); P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
            P('P.aimNearest()'); P('P.setFire(true)')
            until('window.__possess.cur.gunFxInfo().flashes >= 1', 15000)
            pg.wait_for_timeout(500); P('P.setFire(false)')
            P('P.holdGunFx(true)'); P('P.setFire(true)')
            until('window.__possess.cur.gunFxInfo().light > 0.5', 8000)
            P('P.setFire(false)'); pg.wait_for_timeout(150)
            pg.screenshot(path=os.path.join(OUT, f'{tag}_sniper_fire.png'))
            P('P.holdGunFx(false)')
            si = P('P.gunFxInfo()'); print('  sniper fx', si, 'sfx', P('P.weaponSfx()'), flush=True)
            check(si['kind'] == 'marksman' and si['casings'] >= 1, f"{tag}: Marksman sniper ejects brass ({si['kind']}, {si['casings']})")
    P('P.exit()'); pg.wait_for_timeout(800)
    ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    run(b, 'desktop', {'width': 1280, 'height': 720}, False)
    run(b, 'phone_land', {'width': 844, 'height': 390}, True)
    b.close()
check(not errors, f'no console errors {errors[:5]}')
print('RESULT', 'PASS' if not fails else 'FAIL', fails, flush=True)
