"""GMMG-47: multiplayer (host + client) survival: vehicles and tactical-map tower placement.
Before the fix, multiplayer survival refused 'toggleVehicle' for everyone ("Not available in Overrun"), so neither the host
nor a client could climb into a parked Raider Buggy / Scorpion. Also checks that a client on a landscape phone can place a
tower from the tactical map and that the host sees it.
Usage: python tests/e2e_gmmg47_mp.py [--url URL]   (without --url it serves ./dist itself)
"""
import argparse, functools, http.server, json, os, queue, socketserver, sys, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); args = ap.parse_args()
QS = {}; QL = threading.Lock()
class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    def log_message(self, *a): pass
    def translate_path(self, path):
        rel = path.split('?')[0]; pre = '/bloons-of-the-frontier'
        if rel.startswith(pre): rel = rel[len(pre):]
        return os.path.join(os.environ.get('DIST') or os.path.join(ROOT, 'dist'), rel.lstrip('/'))
    def end_headers(self):
        self.send_header('Access-Control-Allow-Origin', '*'); super().end_headers()
    def do_OPTIONS(self):
        self.send_response(204); self.send_header('Access-Control-Allow-Headers', '*'); self.send_header('Content-Length', '0'); self.end_headers()
    def do_POST(self):
        if not self.path.startswith('/__relay/send'): self.send_error(404); return
        n = int(self.headers.get('Content-Length', 0))
        for line in self.rfile.read(n).split(b'\n'):
            m = json.loads(line)
            with QL: q = QS.get(m['to'])
            if q: q.put({'from': m['from'], 'kind': m['kind'], 'm': m.get('m')})
            else:
                with QL: back = QS.get(m['from'])
                if back and m['kind'] == 'hello': back.put({'from': m['to'], 'kind': 'nopeer'})
        self.send_response(204); self.send_header('Content-Length', '0'); self.end_headers()
    def do_GET(self):
        if not self.path.startswith('/__relay/sse'): return super().do_GET()
        from urllib.parse import urlparse, parse_qs
        pid = parse_qs(urlparse(self.path).query)['id'][0]
        self.send_response(200); self.send_header('Content-Type', 'text/event-stream'); self.send_header('Cache-Control', 'no-cache'); self.end_headers()
        with QL:
            taken = pid in QS
            if not taken: QS[pid] = q = queue.Queue()
        try:
            if taken: self.wfile.write(b'event: taken\ndata: x\n\n'); self.wfile.flush(); return
            self.wfile.write(b'event: ready\ndata: x\n\n'); self.wfile.flush()
            while True:
                try: m = q.get(timeout=10)
                except queue.Empty: self.wfile.write(b': ka\n\n'); self.wfile.flush(); continue
                self.wfile.write(b'data: ' + json.dumps(m).encode() + b'\n\n'); self.wfile.flush()
        except (BrokenPipeError, ConnectionResetError): pass
        finally:
            with QL:
                if not taken and QS.get(pid) is q: del QS[pid]
class TS(socketserver.ThreadingTCPServer): daemon_threads = True; allow_reuse_address = True
srv = TS(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
RELAY = f'http://127.0.0.1:{srv.server_address[1]}/__relay'
URL = args.url.rstrip('/') + '/' if args.url else f'http://127.0.0.1:{srv.server_address[1]}/bloons-of-the-frontier/'
fails = []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)
def until(pg, js, ms=30000, step=0.25):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
def withq(link):
    return link.replace('?', '?fpq=low&', 1) if '?' in link else link + '?fpq=low'
ST = """() => { const ov = window.__overrun.ov, g = window.__game.g; return { pl: ov.players.map(p => p.unit ? { pid: p.pid, id: p.unit.data.id, veh: !!p.unit.data.vehicle, x: Math.round(p.unit.x), y: Math.round(p.unit.y) } : { pid: p.pid }), parked: g.parked.map(p => p.id) }; }"""
def who(st, pid): return next(p for p in st['pl'] if p['pid'] == pid)
def both(host, cl): return host.evaluate(ST), cl.evaluate(ST)
SPOT = """(pid) => { const g = window.__game.g, u = window.__overrun.ov.player(pid).unit, out = []; for (let r = 60; r < 900; r += 20) for (let a = 0; a < 6.28; a += 0.3) { const x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r; if (g.placementSpot('dart_monkey', { x, y })) { const sc = window.__overrun.toScreen(x, y); const el = document.elementFromPoint(sc.x, sc.y); if (el && el.id === 'game') out.push({ sx: sc.x, sy: sc.y }); } } return out; }"""
TOWERS = "() => window.__game.g.towers.map(t => [t.data.id, t.owner])"

def lobby(p, client_mobile):
    procs = [p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']) for _ in range(2)]
    pages, errs = [], []
    for i, b in enumerate(procs):
        mob = client_mobile and i == 1
        ctx = b.new_context(viewport={'width': 844, 'height': 390} if mob else {'width': 1280, 'height': 720}, has_touch=mob, is_mobile=mob)
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = ctx.new_page(); pg.set_default_timeout(90000)
        pg.on('pageerror', lambda e, i=i: errs.append((i, str(e))))
        pages.append(pg)
    host, cl = pages
    host.goto(URL + 'index.html?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
    until(host, "(() => { const e = document.getElementById('room-code'); return e && e.textContent })()")
    cl.goto(withq(host.evaluate("document.getElementById('room-link').value")))
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2")
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '3')
    until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"knight\"]')", 60000)
    host.click('.ov-pick[data-cls="marine"]'); cl.click('.ov-pick[data-cls="knight"]')
    for pg in pages: until(pg, "window.__possess?.cur?.worldReady && window.__overrun.inFP()", 150000)
    time.sleep(3)
    host.evaluate("() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); }")
    return procs, host, cl, errs

with sync_playwright() as p:
    print('== vehicles', flush=True)
    procs, host, cl, errs = lobby(p, False)
    # host and client stand on either side of the same parked vehicle and both press F
    host.evaluate("() => { const g = window.__game.g, pv = g.parked[0]; const a = window.__overrun.ov.player(0).unit, b = window.__overrun.ov.player(1).unit; a.x = pv.x - 20; a.y = pv.y; b.x = pv.x + 20; b.y = pv.y; }")
    time.sleep(1.5)
    n0 = len(host.evaluate(ST)['parked'])
    host.keyboard.press('f'); cl.keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    drivers = [q['pid'] for q in hs['pl'] if q['veh']]
    check(len(drivers) == 1, f'both pressed F at the same vehicle: exactly one driver on the host ({[(q["pid"], q["id"]) for q in hs["pl"]]})')
    check([q['veh'] for q in cs['pl']] == [q['veh'] for q in hs['pl']], f'the client sees the same driver ({[(q["pid"], q["id"]) for q in cs["pl"]]})')
    check(len(hs['parked']) == n0 - 1, f'the vehicle left the parked list once ({n0} -> {len(hs["parked"])})')
    d = drivers[0] if drivers else 0
    other = 1 - d
    # the other player presses F next to the driven vehicle: cannot take it
    (cl if other == 1 else host).keyboard.press('f'); time.sleep(2)
    hs, cs = both(host, cl)
    check(who(hs, d)['veh'] and not who(hs, other)['veh'], f'player {other} cannot take the vehicle player {d} drives ({[(q["pid"], q["id"]) for q in hs["pl"]]})')
    # the driver exits
    (host if d == 0 else cl).keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    check(not who(hs, d)['veh'] and not who(cs, d)['veh'], f'player {d} stepped out, both screens agree ({who(hs, d)["id"]} / {who(cs, d)["id"]})')
    check(len(hs['parked']) == n0, f'the vehicle is parked again ({len(hs["parked"])})')
    # the client enters a parked vehicle
    host.evaluate("() => { const g = window.__game.g, pv = g.parked[1]; const b = window.__overrun.ov.player(1).unit; b.x = pv.x - 20; b.y = pv.y + 10; const a = window.__overrun.ov.player(0).unit; a.x = pv.x + 600; a.y = pv.y + 300; }")
    time.sleep(1.5)
    cl.keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    check(who(hs, 1)['veh'], f'the client climbed into a parked vehicle (host sees {who(hs, 1)["id"]})')
    check(who(cs, 1)['veh'], f'the client sees itself in the vehicle ({who(cs, 1)["id"]})')
    # the client drives; the host sees it move
    x0, y0 = who(hs, 1)['x'], who(hs, 1)['y']
    cl.mouse.click(640, 360); cl.keyboard.down('w')
    for _ in range(24):  # headless swiftshader can take several seconds before the first input is simulated
        time.sleep(0.5)
        q = who(host.evaluate(ST), 1)
        if ((q['x'] - x0) ** 2 + (q['y'] - y0) ** 2) ** 0.5 > 40: break
    cl.keyboard.up('w'); time.sleep(1)
    hs, cs = both(host, cl)
    moved = ((who(hs, 1)['x'] - x0) ** 2 + (who(hs, 1)['y'] - y0) ** 2) ** 0.5
    check(moved > 40 and who(hs, 1)['veh'], f'the client drove the vehicle, the host sees it move ({moved:.0f} px)')
    # the host walks up to the client's vehicle and tries to take it
    host.evaluate("() => { const a = window.__overrun.ov.player(0).unit, c = window.__overrun.ov.player(1).unit; a.x = c.x + 25; a.y = c.y; }"); time.sleep(1)
    host.keyboard.press('f'); time.sleep(2)
    hs, cs = both(host, cl)
    check(who(hs, 1)['veh'] and not who(hs, 0)['veh'], f'the host cannot take the vehicle the client drives ({[(q["pid"], q["id"]) for q in hs["pl"]]})')
    # the client steps out
    cl.keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    check(not who(hs, 1)['veh'] and not who(cs, 1)['veh'], f'the client stepped out, both screens agree ({who(hs, 1)["id"]} / {who(cs, 1)["id"]})')
    # the host enters and exits too
    host.evaluate("() => { const g = window.__game.g, pv = g.parked[0]; const a = window.__overrun.ov.player(0).unit; a.x = pv.x - 20; a.y = pv.y; const b = window.__overrun.ov.player(1).unit; b.x = pv.x + 700; b.y = pv.y; }"); time.sleep(1.5)
    host.keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    check(who(hs, 0)['veh'] and who(cs, 0)['veh'], f'the host climbed in, the client sees the host driving ({who(hs, 0)["id"]} / {who(cs, 0)["id"]})')
    host.keyboard.press('f'); time.sleep(2.5)
    hs, cs = both(host, cl)
    check(not who(hs, 0)['veh'] and not who(cs, 0)['veh'], f'the host stepped out ({who(hs, 0)["id"]} / {who(cs, 0)["id"]})')
    check(not errs, f'no page errors {errs[:2]}')
    for b in procs: b.close()

    print('== placement (client on a landscape phone)', flush=True)
    procs, host, cl, errs = lobby(p, True)
    host.evaluate("() => { window.__overrun.addPoints(1500, 0); window.__overrun.addPoints(1500, 1); }"); time.sleep(2)
    host.keyboard.press('e'); host.wait_for_selector('#ov-shop:not([hidden])'); time.sleep(1.5)
    host.click('.ov-buy[data-id="dart_monkey"]'); time.sleep(1)
    sp = host.evaluate(SPOT, 0)
    if sp: host.mouse.click(sp[0]['sx'], sp[0]['sy'])
    time.sleep(2)
    check(['dart_monkey', 0] in host.evaluate(TOWERS), f'the host placed a tower from the tactical map with the mouse ({host.evaluate(TOWERS)})')
    cl.evaluate("() => window.__possess.cur.exit()"); cl.wait_for_selector('#ov-shop:not([hidden])'); time.sleep(2)
    w = cl.evaluate("() => document.getElementById('stage').getBoundingClientRect().width")
    check(w > 800, f'the client landscape map is shown (stage width {w:.0f})')
    card = cl.locator('.ov-buy[data-id="dart_monkey"]'); card.scroll_into_view_if_needed(); card.tap(); time.sleep(1.2)
    sp = cl.evaluate(SPOT, 1)
    check(len(sp) > 0, f'the client has open map spots near its unit ({len(sp)})')
    if sp: s = sp[len(sp) // 2]; cl.touchscreen.tap(s['sx'], s['sy'])
    time.sleep(3)
    ht, ct = host.evaluate(TOWERS), cl.evaluate(TOWERS)
    check(['dart_monkey', 1] in ht, f'the client placed a tower by touch, the host has it ({ht})')
    check(['dart_monkey', 1] in ct, f'the client sees its tower ({ct})')
    check(not cl.evaluate("() => window.__overrun.inFP()"), 'placing kept the client on the tactical map')
    check(not errs, f'no page errors {errs[:2]}')
    for b in procs: b.close()
print(f'\n{len(fails)} failed'); sys.exit(1 if fails else 0)
