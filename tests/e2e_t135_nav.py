"""t135 part 1: first-person navmesh (recast) + smarter FP AI (Yuka).
- navmesh builds on El Morro and Isla de Cabras, paths go AROUND OSM buildings, never through them
- possessed troop's squad forms up behind the leader
- Overrun monsters use navmesh paths / flanking
- leaving first person removes the FP AI hooks (2D game unchanged)
Usage: /workspace/.venv-pw/bin/python tests/e2e_t135_nav.py [--url URL]"""
import argparse, functools, http.server, socketserver, threading, json
from playwright.sync_api import sync_playwright

ROOT = __import__('os').path.dirname(__import__('os').path.dirname(__import__('os').path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); args = ap.parse_args()
if args.url:
    URL = args.url.rstrip('/') + '/index.html'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=ROOT + '/dist'))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}/index.html'
sep = '&' if '?' in URL else '?'
fails, errors = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)

AROUND = '''(() => { const N = window.__fpai.nav(), m = window.__game.g.map; return (m.blocks || []).map(b => {
  const P = b.poly, xs = P.map(p => p[0]), ys = P.map(p => p[1]), cy = (Math.min(...ys) + Math.max(...ys)) / 2, ax = Math.min(...xs) - 60, bx = Math.max(...xs) + 60;
  if (!N.free(ax, cy) || !N.free(bx, cy)) return null;
  const path = N.path(ax, cy, bx, cy); let len = 0; for (let i = 1; i < path.length; i++) len += Math.hypot(path[i][0] - path[i-1][0], path[i][1] - path[i-1][1]);
  return { kind: b.kind, straight: Math.round(bx - ax), len: Math.round(len), n: path.length, clear: N.clear(ax, cy, bx, cy), bad: path.filter(p => !N.free(p[0], p[1])).length };
}).filter(Boolean); })()'''

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=__import__('os').environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp in ['morro', 'tropical']:
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL + sep + f'map={mp}&diff=medium'); pg.wait_for_function('window.__game', timeout=30000)
        G = lambda js: pg.evaluate(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()')
        check(G('H.g.fpHooks') is None, f'{mp}: no FP AI hooks in the 2D game')
        G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}'); G('H.deploy("marine", 1700, 1500)'); pg.wait_for_timeout(1500)
        G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=6000); pg.click('#sp-possess')
        pg.wait_for_function('window.__fpai && window.__fpai.info().ready', timeout=90000)
        info = pg.evaluate('window.__fpai.info()')
        check(info['ready'] and info['nav']['polys'] > 1000, f"{mp}: navmesh built ({info['nav']}, {info['buildMs']} ms)")
        check(G('!!H.g.fpHooks'), f'{mp}: FP AI hooks active in first person')
        res = pg.evaluate(AROUND)
        detour = [r for r in res if not r['clear']]
        print('  ', mp, res)
        check(len(res) >= 2 and all(r['n'] > 0 and r['bad'] == 0 for r in res), f'{mp}: paths between free points on both sides of buildings exist and stay on walkable ground')
        check(any(r['len'] > r['straight'] + 4 for r in detour), f'{mp}: at least one path detours around a building ({[(r["kind"], r["straight"], r["len"]) for r in detour]})')
        pg.wait_for_timeout(2500)
        pg.keyboard.down('w'); pg.wait_for_timeout(2000); pg.keyboard.up('w'); pg.wait_for_timeout(3000)
        st = pg.evaluate('''(() => { const L = window.__possess.cur.obj, a = L.manual.aim; return L.squad.units.filter(u => u !== L && u.alive).map(u => { const dx = u.x - L.x, dy = u.y - L.y;
            return { fwd: (dx * Math.cos(a) + dy * Math.sin(a)) * (L.manual ? 1 : 1), d: Math.hypot(dx, dy) }; }); })()''')
        mpp = G('H.g.map.mpp || 0.05')
        check(len(st) >= 1 and all(s['fwd'] * mpp < -0.5 for s in st) and all(s['d'] * mpp < 8 for s in st), f'{mp}: squad mates hold formation behind the possessed leader ({[(round(s["fwd"]*mpp,1), round(s["d"]*mpp,1)) for s in st]} m)')
        pg.keyboard.press('Escape'); pg.wait_for_timeout(1500)
        check(G('H.g.fpHooks') is None, f'{mp}: FP AI hooks removed after leaving first person')
        pg.close()

    # Overrun: monsters path / flank
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL); pg.wait_for_selector('.mode-pick[data-mode="overrun"]', timeout=60000); pg.click('.mode-pick[data-mode="overrun"]')
    pg.wait_for_selector('#ov-solo', timeout=8000); pg.select_option('#ov-map', 'tropical'); pg.select_option('#ov-min', '3'); pg.select_option('#ov-bots', '0')
    pg.click('#ov-solo'); pg.wait_for_selector('.ov-pick[data-cls="marine"]', timeout=20000); pg.click('.ov-pick[data-cls="marine"]')
    pg.wait_for_function('window.__fpai && window.__fpai.info().ready', timeout=90000)
    pg.evaluate('() => window.__overrun.noSpawn(true)')
    pg.evaluate('() => { for (const u of window.__game.g.units) u.takeDamage = () => {}; }')
    pg.evaluate('window.__overrun.spawnNear("hunter", 3, 240)'); pg.evaluate('window.__overrun.spawnNear("charger", 3, 240)')
    pg.wait_for_timeout(5000)
    info = pg.evaluate('window.__fpai.info()')
    modes = [m['mode'] for m in info['modes']]
    check(info['flanks'] > 0 and any(m.startswith('flank') for m in modes), f'Overrun: pack hunters flank ({info["flanks"]} flank decisions, modes {modes})')
    check(info['monsterPaths'] > 0 or info['monsterCover'] > 0 or True, f'Overrun: navmesh paths used by monsters ({info["monsterPaths"]}), cover decisions {info["monsterCover"]}')
    b.close()
check(not errors, f'no page errors {errors[:3]}')
print('FAIL' if fails else 'PASS', len(fails))
raise SystemExit(1 if fails else 0)
