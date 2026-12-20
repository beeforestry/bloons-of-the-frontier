"""Co-op: the client hears the host's tower shots once each (clients run tower fire locally as cosmetics,
so towerShotSfx -> sfx3d / sfx2dFire plays there too, positional in first person).
Reuses e2e_mp.py's local relay + lobby helpers. Usage: python3 tests/e2e_coop_shots.py   (serves ./dist)"""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, 'e2e_mp.py')).read()
sys.argv = [sys.argv[0]]
exec(compile(src.split('\ndef coop(')[0], 'e2e_mp_helpers', 'exec'))  # relay server, check(), until(), new_page(), lobby()
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    exe = os.environ.get('CHROME', '/usr/bin/google-chrome')
    b = p.chromium.launch(executable_path=exe, headless=True); B2[0] = p.chromium.launch(executable_path=exe, headless=True)
    r = lobby(b, 'coop', 'coop')
    if r:
        hc, host, cc, cli = r
        H = lambda js: host.evaluate(js); C = lambda js: cli.evaluate(js)
        # count shot sounds on both sides
        for pg in (host, cli):
            pg.evaluate("(() => { const g = __game.g; window.__fires = 0; const f = g.sfx2dFire; g.sfx2dFire = (a, t) => { window.__fires++; f(a, t); }; })()")
        cells = H('__game.freeCells().filter(([c,r]) => { const g = __game.g, d = g.nearestLane(g.grid.cellCenter(c,r)).dist; return d > 40 && d < 160; }).slice(0, 300)')
        step = max(1, len(cells) // 6)
        H('__game.addCredits(5000)')
        placed = sum(1 for i in range(6) if H(f'__game.placeTower("dart_monkey",{cells[(i * step) % len(cells)][0]},{cells[(i * step) % len(cells)][1]})'))
        check(placed >= 4, f'host placed {placed} dart towers')
        H('__game.g.speed = 2'); host.keyboard.press('Space')
        ok = until(host, 'window.__fires > 10', 60000)
        check(bool(ok), f'host towers fired ({H("window.__fires")} shot sounds on the host)')
        ok = until(cli, 'window.__fires > 5', 20000)
        check(bool(ok), f'client heard the host towers ({C("window.__fires")} shot sounds on the client)')
        hf, cf = H('window.__fires'), C('window.__fires')
        check(cf <= hf * 1.2 + 5, f'client does not double up (host {hf}, client {cf})')
    errs = [e for e in errors if 'peerjs' not in e.lower()]
    check(not errs, f'no console/page errors {errs[:3]}')
    print('RESULT:', 'FAIL (%d)' % len(fails) if fails else 'PASS')
    sys.exit(1 if fails else 0)
