"""Two-player day/night sync: a guest present at the start and a fresh guest joining mid-match follow the host's clock.
Uses the same test relay as tests/e2e_gmmg47_mp.py and e2e_join.py; --peer uses a real PeerJS connection instead.
Usage: python tests/e2e_daycycle_mp.py [--url URL] [--peer]
"""
import argparse, functools, os, sys, threading, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--url')
ap.add_argument('--peer', action='store_true', help='connect the players with real PeerJS instead of the test relay')
args = ap.parse_args()

class H(mp_relay.Q):
    def translate_path(self, path):
        if path.startswith('/bloons-of-the-frontier/'):
            path = path[len('/bloons-of-the-frontier'):]
        return super().translate_path(path)

srv = mp_relay.TS(('127.0.0.1', 0), functools.partial(H, directory=os.environ.get('DIST') or os.path.join(ROOT, 'dist')))
threading.Thread(target=srv.serve_forever, daemon=True).start()
RELAY = f'http://127.0.0.1:{srv.server_address[1]}/__relay'
URL = (args.url.rstrip('/') if args.url else f'http://127.0.0.1:{srv.server_address[1]}/bloons-of-the-frontier') + '/'
fails, errors = [], []
START = {'morning': 0.07, 'day': 0.25, 'sunset': 0.5, 'night': 0.75}
STATE = """() => { const g = window.__game.g, m = g.dayMix, net = window.__lobby && window.__lobby.net;
 return { time: g.time, u: m.u, n: m.n, phase: m.phase, mob: m.mob, boss: m.boss, light: g.light, dayTime: g.dayTime,
 map: g.map.id, net: g.net, hud: document.getElementById('clock-stat')?.dataset.ph || null,
 snaps: __game.mp()?.snaps || 0, peer: !!net?.peer }; }"""

def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)

def until(pg, js, ms=60000):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception:
            pass
        time.sleep(0.2)
    return None

def phase(u):
    return 'dawn' if u < 0.14 else 'day' if u < 0.42 else 'sunset' if u < 0.6 else 'night' if u < 0.92 else 'dawn'

def circ(a, b):
    d = abs(a - b) % 1
    return min(d, 1 - d)

def compare(host, cl, label, target=None):
    ok, hs, cs = False, None, None
    end = time.time() + 20
    while time.time() < end:
        before = host.evaluate(STATE); cs = cl.evaluate(STATE); after = host.evaluate(STATE); hs = after
        # The client is sampled between two host samples; allow for snapshot rounding and latency.
        tol = 3.0 / 300
        near = circ(hs['u'], cs['u']) <= tol or circ(before['u'], cs['u']) <= tol
        within = ((cs['u'] - before['u']) % 1) <= ((after['u'] - before['u']) % 1) + 0.000001
        if target is not None:
            moved = (hs['u'] - target) % 1
            near = near and (moved < 10 / 300 or 1 - moved < 0.001)
            if cs['phase'] != phase((target + 0.00001) % 1) and hs['phase'] == phase((target + 0.00001) % 1):
                near = False
        ok = (near or (within and target is None)) and (hs['phase'] == cs['phase'] or before['phase'] == cs['phase']) \
            and hs['light'] == cs['light'] and cs['hud'] == cs['phase'] and hs['hud'] == hs['phase']
        if ok: break
        time.sleep(0.3)
    check(ok, f"{label}: host {hs['phase']} u={hs['u']:.4f} HUD={hs['hud']} / guest {cs['phase']} u={cs['u']:.4f} HUD={cs['hud']}")
    return ok

def set_host(host, u):
    host.evaluate("""(u) => { const g = __game.g; const d = ((u - g.dayMix.u) % 1 + 1) % 1; g.time += (d || 1) * 300; }""", u)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
                          args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
                         # Let the live HTTPS game reach this test's local relay.
                         '--disable-features=LocalNetworkAccessChecks,LocalNetworkAccessChecksWebRTC,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests',
                         '--allow-insecure-localhost'])
    def context(preference):
        c = b.new_context(viewport={'width': 960, 'height': 600})
        init = f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.time','{preference}');"
        if not args.peer:
            init += f"localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1');"
        c.add_init_script(init)
        pg = c.new_page(); pg.set_default_timeout(90000)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        return c, pg

    def join(pg, link, lobby=False):
        pg.goto(link)
        if lobby:
            check(bool(until(pg, "!!document.getElementById('btn-ready')")), 'guest reached the lobby')
            pg.click('#btn-ready')
        ok = until(pg, "!!window.__game?.g && !!__game.mp() && __game.mp().snaps > 3", 120000)
        check(bool(ok), 'guest received the match')
        if not ok: raise RuntimeError('guest did not enter the match')

    try:
        for start, mp, label in [('day', 'morro', 'day start'), ('night', 'tropical', 'night start')]:
            print(f'== {label}, {mp}, ' + ('PeerJS' if args.peer else 'test relay'), flush=True)
            opposite = 'night' if start == 'day' else 'day'
            hc, host = context(start)
            host.goto(URL + 'index.html?fpq=low')
            host.wait_for_selector('#menu-defense:not([disabled])')
            host.click('#menu-defense'); host.click('.mode-pick[data-mode="coop"]'); host.click('#mp-host')
            code = until(host, "document.getElementById('room-code')?.textContent")
            check(bool(code), 'host opened a room')
            host.evaluate("""([mp,t]) => { for (const [id,v] of [['set-map',mp],['set-time',t]]) { const e=document.getElementById(id); if(!e) throw new Error('missing '+id); e.value=v; e.dispatchEvent(new Event('change',{bubbles:true})); } }""", [mp, start])
            print('  settings selected', flush=True)
            link = URL + f'index.html?fpq=low&room={code}'
            gc = guest = None
            if start == 'day':
                gc, guest = context(opposite)
                guest.goto(link)
                until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2")
                until(guest, "!!document.getElementById('btn-ready')")
                if not until(guest, "!!document.getElementById('set-time')", 5000):
                    check(False, 'guest joined the lobby: ' + str(guest.evaluate("document.getElementById('mp-status')?.textContent || ''")))
                    raise SystemExit(1)
                check(guest.input_value('#set-time') == start and guest.is_disabled('#set-time'), 'guest sees the host starting time and cannot change it')
                guest.click('#btn-ready')
                until(host, "!document.getElementById('btn-mpstart').disabled")
            else:
                until(host, "!document.getElementById('btn-mpstart').disabled")
            host.click('#btn-mpstart')
            check(bool(until(host, "!!window.__game?.g", 120000)), 'host started the match')
            if guest:
                check(bool(until(guest, "!!window.__game?.g && !!__game.mp() && __game.mp().snaps > 3", 120000)), 'guest started with the host')
                compare(host, guest, 'initial guest', START[start])
                if args.peer:
                    check(host.evaluate(STATE)['peer'] and guest.evaluate(STATE)['peer'], 'both players use PeerJS')
                t0 = host.evaluate('__game.g.time'); c0 = guest.evaluate('__game.g.time')
                check(bool(until(guest, f"__game.g.time > {c0 + 0.5}", 30000)), 'the clock advances naturally for the guest')
                check(host.evaluate('__game.g.time') > t0, 'the clock advances naturally for the host')
                for u in (0.30, 0.52, 0.75):
                    set_host(host, u); time.sleep(0.8)
                    compare(host, guest, 'initial guest follows host', u)
                # A guest whose clock drifts must be corrected by the host.
                host_u = host.evaluate('__game.g.dayMix.u')
                guest.evaluate("() => { __game.g.time += 137; }")
                time.sleep(0.5)
                corrected = until(guest, f"(() => {{ const d = Math.abs(__game.g.dayMix.u - {host_u}) % 1; return Math.min(d, 1-d) < 0.04; }})()", 20000)
                check(bool(corrected), 'a drifting guest is corrected by the host')
                compare(host, guest, 'after guest drift')
                gc.close(); guest = None

                until(host, "__game.mp().players.length === 1", 20000)

            # Late arrival: a brand-new browser context joins after the match has moved on.
            late_phase = 0.96 if start == 'day' else 0.52
            set_host(host, late_phase); time.sleep(0.8)
            gc, guest = context(opposite)
            join(guest, link)
            check(guest.evaluate('__game.g.net') == 'client' and host.evaluate('__game.g.net') == 'host', 'roles are host and client')
            check(guest.evaluate(STATE)['light'] == start and guest.evaluate(STATE)['map'] == mp, f'late guest gets the host match settings ({start}, {mp})')
            if args.peer:
                check(host.evaluate(STATE)['peer'] and guest.evaluate(STATE)['peer'], 'host and late guest use PeerJS')
            compare(host, guest, 'late guest on arrival', late_phase)
            for u in (0.02, 0.25, 0.52, 0.75, 0.96):
                set_host(host, u); time.sleep(0.8)
                compare(host, guest, 'late guest follows host', u)
            hs, cs = host.evaluate(STATE), guest.evaluate(STATE)
            check(abs(hs['mob'] - cs['mob']) < 0.15 and abs(hs['boss'] - cs['boss']) < 0.25,
                  f"spawn multipliers agree ({hs['mob']:.2f}/{hs['boss']:.2f}, {cs['mob']:.2f}/{cs['boss']:.2f})")
            gc.close(); hc.close()
    finally:
        b.close()
        srv.shutdown()

check(not errors, f'no page errors {errors[:3]}')
print(f'{len(fails)} failed: {fails}' if fails else 'ALL OK')
os._exit(1 if fails else 0)
