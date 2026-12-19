"""Soak test: runs each mode for a while and reports page errors / console errors / stuck states.
  * Overrun solo + 3 AI squadmates on each map (picks the Marines, lets the director spawn, turns into a monster if killed)
  * Single player on each map at 4x with Auto waves for N real seconds
Usage: python3 tests/soak_modes.py [--secs 90]   (serves dist/; build first)"""
import argparse, functools, http.server, os, socketserver, threading, time
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--secs', type=int, default=90); ap.add_argument('--only', default='')
args = ap.parse_args()

class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(ROOT, 'dist')))
URL = f'http://127.0.0.1:{httpd.server_address[1]}/'
threading.Thread(target=httpd.serve_forever, daemon=True).start()
SHOTS = os.path.join(ROOT, 'screenshots', 'soak'); os.makedirs(SHOTS, exist_ok=True)

problems = []
def run(p, name, fn):
    if args.only and args.only not in name: return
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 1280, 'height': 800})
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page(); errs = []
    pg.on('console', lambda m: errs.append('console.' + m.type + ': ' + m.text[:400]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)[:400] + ' | ' + (e.stack or '')[:600].replace('\n', ' / ')))
    t0 = time.time()
    try:
        info = fn(pg)
    except Exception as e:
        info = f'EXCEPTION {e!r}'[:400]
    pg.screenshot(path=f'{SHOTS}/{name}.png')
    uniq = list(dict.fromkeys(errs))
    print(f'== {name}: {time.time() - t0:.0f}s  {info}\n   errors: {len(errs)} ({len(uniq)} unique)', flush=True)
    for e in uniq[:8]: print('   -', e)
    if uniq or str(info).startswith('EXCEPTION'): problems.append(name)
    b.close()

def overrun(map_id):
    def fn(pg):
        pg.goto(URL + 'index.html', timeout=60000)
        pg.wait_for_selector('.mode-pick[data-mode="overrun"]', timeout=60000)
        pg.click('.mode-pick[data-mode="overrun"]'); pg.wait_for_selector('#ov-solo', timeout=10000)
        pg.select_option('#ov-map', map_id); pg.select_option('#ov-min', pg.eval_on_selector('#ov-min', 'e => e.options[0].value')); pg.select_option('#ov-bots', '3')
        pg.click('#ov-solo'); pg.wait_for_function('window.__overrun && window.__overrun.state', timeout=60000)
        pg.wait_for_selector('.ov-pick[data-cls="marine"]', timeout=20000); pg.click('.ov-pick[data-cls="marine"]')
        end = time.time() + args.secs; seen = set(); last = None
        while time.time() < end:
            pg.wait_for_timeout(3000)
            st = pg.evaluate('() => window.__overrun.state()')
            me = next((q for q in st['players'] if q['pid'] == 0), {})
            seen.add(me.get('role')); last = st
            if me.get('role') == 'turning':  # killed: pick a monster when the card appears
                c = pg.query_selector('.ov-pick[data-mon], .ov-mon')
                if c: c.click()
            if st['phase'] in ('over', 'end', 'done'): break
        return f"phase={last['phase']} timeLeft={last.get('timeLeft')} mobs={last.get('mobs')} roles={sorted(r for r in seen if r)} result={last.get('result')}"
    return fn

def single(map_id):
    def fn(pg):
        pg.goto(URL + f'index.html?map={map_id}&diff=medium', timeout=60000)
        pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
        pg.evaluate('() => { const H = window.__game; H.g.speed = 4; H.addCredits && H.addCredits(6000); }')
        # a few towers near the path so waves get fought, then auto waves
        pg.evaluate('''() => { const H = window.__game, g = H.g;
            const cells = H.freeCells().map(([c, r]) => [c, r, g.nearestLane(g.grid.cellCenter(c, r)).dist]).filter(x => x[2] < 110).sort((a, b) => a[2] - b[2]);
            const ids = ['dart_monkey', 'unsc_autoturret', 'flame_melon_mortar', 'tesla_coil', 'ninja_monkey', 'unsc_rail'];
            for (let i = 0; i < 12 && i * 7 < cells.length; i++) H.placeTower(ids[i % ids.length], cells[i * 7][0], cells[i * 7][1]); }''')
        pg.keyboard.press('Space')
        pg.evaluate('() => { const b = document.querySelector("#btn-auto, [data-act=auto], .btn-auto"); if (b) b.click(); }')
        end = time.time() + args.secs; st = None
        while time.time() < end:
            pg.wait_for_timeout(3000); st = pg.evaluate('() => window.__game.state()')
            if not st['waveActive'] and st['state'] == 'playing': pg.keyboard.press('Space')
            if st['state'] != 'playing': break
        return f"state={st['state']} wave={st['wave']} lives={st.get('lives')} towers={st['towers']} kills={st['kills']}"
    return fn

with sync_playwright() as p:
    for m in ('tropical', 'morro'): run(p, f'overrun_{m}', overrun(m))
    for m in ('tropical', 'morro'): run(p, f'single_{m}', single(m))
print('RESULT:', 'FAIL ' + ', '.join(problems) if problems else 'PASS')
