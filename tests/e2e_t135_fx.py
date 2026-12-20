"""t135 part 2: cosmetic physics + effects.
- 2D: Matter.js pop shards spawn on deaths and bounce off structures; structure chip/scorch marks appear
- FP: Rapier physics loads lazily (ragdoll deaths, debris); low quality skips it
- exiting first person leaves the 2D game running
Usage: /workspace/.venv-pw/bin/python tests/e2e_t135_fx.py [--url URL]"""
import argparse, functools, http.server, socketserver, threading, json, os
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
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

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp in ['morro', 'tropical']:
        pg = b.new_page(viewport={'width': 1280, 'height': 720})
        pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL + sep + f'map={mp}&diff=medium'); pg.wait_for_function('window.__game', timeout=30000)
        G = lambda js: pg.evaluate(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()')
        G('H.sandbox(); H.addCredits(90000)')
        pg.wait_for_timeout(800)
        st = G('H.popfx()')
        check(st['ready'] and st['engine'], f'{mp}: Matter.js pop-fx engine ready {st}')
        rocks = G('H.g.obstacles.filter(o=>o.alive).map(o=>[Math.round(o.x),Math.round(o.y)])')
        rx, ry = rocks[0] if rocks else (1500, 1500)
        s0 = st['shards']
        for i in range(4):
            G(f'H.g.emitDeath({{uid:{700+i}, id:"red", x:{rx + 30 + i*8}, y:{ry - 30}, dx:1, dy:0, ang:0, cause:"normal", boss:false, layer:true, shatter:false}})')
        pg.wait_for_timeout(900)
        st = G('H.popfx()')
        check(st['shards'] > s0, f'{mp}: pop shards spawned on deaths ({s0} -> {st["shards"]})')
        m0 = st['marks']
        for i in range(3):
            G(f'H.g.emitDeath({{uid:{800+i}, id:"charger", x:{rx + 10}, y:{ry + 16}, dx:0, dy:-1, ang:0, cause:"boom", boss:false, layer:false, shatter:false}})')
        pg.wait_for_timeout(900)
        st = G('H.popfx()')
        check(st['marks'] > m0, f'{mp}: structure chip/scorch marks ({m0} -> {st["marks"]})')
        check(st['live'] <= 90, f'{mp}: shards capped ({st["live"]} live)')
        pg.close()

    # FP physics
    pg = b.new_page(viewport={'width': 1280, 'height': 720})
    pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.goto(URL + sep + 'map=morro&diff=medium'); pg.wait_for_function('window.__game', timeout=30000)
    G = lambda js: pg.evaluate(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()')
    G('H.sandbox(); H.addCredits(90000); H.g.deployCd = {}'); G('H.deploy("marine", 1700, 1500)'); pg.wait_for_timeout(1500)
    G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=6000); pg.click('#sp-possess')
    pg.wait_for_function('window.__possess && window.__possess.cur', timeout=60000)
    try:
        pg.wait_for_function('window.__possess.cur.physInfo() && window.__possess.cur.physInfo().ready', timeout=60000)
    except Exception:
        pass
    info = pg.evaluate('window.__possess.cur.physInfo()')
    check(bool(info and info['ready']), f'FP: Rapier physics loaded {info}')
    pg.evaluate('''(() => { const P = window.__possess.cur, g = P.g, L = P.obj; const a = L.manual ? L.manual.aim : 0;
      for (let i = 0; i < 2; i++) { const x = L.x + Math.cos(a) * (60 + i*20), y = L.y + Math.sin(a) * (60 + i*20) + (i?14:-14);
        g.emitDeath({uid: 500+i, id: 'hunter', x, y, dx: Math.cos(a), dy: Math.sin(a), ang: a + Math.PI, cause: i ? 'boom' : 'normal', boss: false, layer: false, shatter: false}); } })()''')
    pg.wait_for_timeout(1200)
    info = pg.evaluate('window.__possess.cur.physInfo()')
    check(bool(info and (info['ragdolls'] > 0 or info['debris'] > 0)), f'FP: ragdoll / debris on deaths {info}')
    pg.keyboard.press('Escape'); pg.wait_for_timeout(1500)
    check(G('!!H.g && !H.g.gameOver'), 'after exit: 2D game still running')
    pg.close()
    b.close()

check(not errors, f'no page errors {errors[:3]}')
print('PASS' if not fails else 'FAIL: ' + '; '.join(fails))
raise SystemExit(1 if fails else 0)
