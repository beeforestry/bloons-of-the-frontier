"""t126 mobile pass: phone HUD checks at 390x844 / 844x390 / 360x740 / 740x360 / 1920x1080.
Checks: no horizontal overflow, key HUD parts on-screen, Possess FAB appears when a troop is selected on phones,
tapping it enters first person and exiting returns; desktop keeps the original layout (no hud-compact, no FAB).
Usage: /workspace/.venv-pw/bin/python tests/e2e_t126.py [--out t126] [--tag after]"""
import argparse, functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--out', default='t126'); ap.add_argument('--tag', default='after'); ap.add_argument('--dist', default=os.path.join(ROOT, 'dist')); args = ap.parse_args()
OUT = os.path.join(ROOT, 'screenshots', args.out); os.makedirs(OUT, exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=args.dist)); threading.Thread(target=httpd.serve_forever, daemon=True).start()
URL = f'http://127.0.0.1:{httpd.server_address[1]}/index.html'
fails, errors = [], []
def check(c, m):
    print(('  ok  ' if c else '  FAIL ') + m, flush=True)
    if not c: fails.append(m)
VIEWS = [(390, 844, True, 'portrait_390x844'), (360, 740, True, 'portrait_360x740'), (844, 390, True, 'landscape_844x390'), (740, 360, True, 'landscape_740x360'), (1920, 1080, False, 'desktop_1920x1080')]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for vw, vh, mob, name in VIEWS:
        print('==', name, flush=True)
        ctx = b.new_context(viewport={'width': vw, 'height': vh}, is_mobile=mob, has_touch=mob, device_scale_factor=2 if mob else 1)
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        pg.goto(f'{URL}?map=tropical&diff=medium', timeout=60000); pg.wait_for_function('window.__game', timeout=30000); pg.wait_for_timeout(1500)
        G = lambda js: pg.evaluate(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()')
        cls = pg.evaluate('document.body.className'); compact = 'hud-compact' in cls; land = 'hud-land' in cls
        check(compact == mob, f'{name}: hud-compact={compact} (expected {mob})')
        check(land == (mob and vw > vh), f'{name}: hud-land={land}')
        check(pg.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), f'{name}: no horizontal overflow')
        for sel in ['#topbar', '#credits', '#lives', '#minimap', '#game'] + (['#btn-more', '#btn-start'] if mob else []):
            r = pg.evaluate(f'(() => {{ const e = document.querySelector("{sel}"); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom, getComputedStyle(e).display]; }})()')
            ok = r is not None and (r[4] == 'none' or (r[0] >= -1 and r[1] >= -1 and r[2] <= vw + 1 and r[3] <= vh + 1))
            check(ok, f'{name}: {sel} on-screen {r}')
        if mob:
            pg.tap('#btn-more'); pg.wait_for_timeout(300)
            r = pg.evaluate('(() => { const e = document.getElementById("hud-more"); const r = e.getBoundingClientRect(); return [e.hidden, r.left, r.top, r.right, r.bottom, e.children.length]; })()')
            check(not r[0] and r[1] >= 0 and r[3] <= vw + 1 and r[4] <= vh and r[5] >= 6, f'{name}: overflow menu opens on-screen {r}')
            pg.tap('#btn-more'); pg.wait_for_timeout(200)
        G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}'); G('H.camReset()')
        G('H.deploy("odst", 2560, 1180)'); pg.wait_for_timeout(1000)
        G('H.camFocus(2560,1180)'); pg.wait_for_timeout(500)
        pg.screenshot(path=f'{OUT}/{args.tag}_{name}.png')
        G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_timeout(500)
        fab = pg.evaluate('(() => { const e = document.getElementById("btn-possess"); if (!e) return null; const r = e.getBoundingClientRect(); return { hidden: e.hidden || getComputedStyle(e).display === "none", r: [r.left, r.top, r.right, r.bottom] }; })()')
        if mob:
            check(fab and not fab['hidden'] and fab['r'][0] >= 0 and fab['r'][2] <= vw and fab['r'][3] <= vh and fab['r'][2] - fab['r'][0] >= 40, f'{name}: possess button visible & >=40px {fab}')
            pg.screenshot(path=f'{OUT}/{args.tag}_{name}_possess_btn.png')
            pg.tap('#btn-possess')
            try:
                pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.scene', timeout=60000); pg.wait_for_timeout(5000)
                check(pg.evaluate('document.body.classList.contains("possess-on")'), f'{name}: possess button entered first person')
                pg.screenshot(path=f'{OUT}/{args.tag}_{name}_fp.png')
                pg.evaluate('window.__possess.exit()'); pg.wait_for_timeout(1200)
                check(not pg.evaluate('document.body.classList.contains("possess-on")'), f'{name}: exited first person')
            except Exception as e: check(False, f'{name}: possess enter failed {e}')
        else:
            check(fab is None or fab['hidden'], f'{name}: desktop has no possess FAB (unchanged)')
            check(pg.evaluate('!!document.getElementById("sp-possess")'), f'{name}: desktop panel Possess button still present')
            pg.click('#sp-possess')
            try:
                pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.scene', timeout=60000); pg.wait_for_timeout(3000)
                check(True, f'{name}: desktop possess enters FP'); pg.evaluate('window.__possess.exit()'); pg.wait_for_timeout(800)
            except Exception as e: check(False, f'{name}: desktop possess failed {e}')
        ctx.close()
    b.close()
print('errors:', errors[:5])
print('FAILS:', fails if fails else 'none'); sys.exit(1 if fails else 0)
