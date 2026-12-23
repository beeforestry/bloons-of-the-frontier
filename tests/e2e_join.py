"""t205: getting into a match that already started. Each player has its own browser (test relay).
  coop     page dies and comes back at once (the host still sees the old link) -> same seat, wallet and towers; a dropped link
           mends itself without a reload; a friend joins late with a seat, wallet and Farmhand of their own; menu "Rejoin" button.
  survival the host starts alone with 7 AI squadmates (8 in all); a friend joins the running match, takes a bot's place, picks a
           unit and lands beside the team; a dropped link mends itself.
Usage: python tests/e2e_join.py [coop|survival]   (needs dist/)"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
if os.environ.get('DIST'): mp_relay.ROOT = os.path.dirname(os.path.abspath(os.environ['DIST']))
RELAY, BASE = mp_relay.serve()
part = sys.argv[1] if len(sys.argv) > 1 else 'coop'
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=30000, step=0.2):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
MP = 'window.__game && __game.mp() && __game.mp().snaps > 3'
WATCH = "window.__same = 1; window.__box = 0; new MutationObserver(() => { if (document.getElementById('net-box')) window.__box++; }).observe(document.body, { childList: true })"
with sync_playwright() as p:
    bs = []
    def ctx():
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); bs.append(b)
        c = b.new_context(viewport={'width': 700, 'height': 420})
        c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')"); return c
    def page(c, n):
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(f'[{n}] {e}')); return pg
    host = page(ctx(), 'P1'); H = host.evaluate
    if part == 'coop':
        host.goto(BASE); host.click('#menu-defense'); host.click('.mode-pick[data-mode="coop"]'); host.click('#mp-host')
        code = until(host, "document.getElementById('room-code')?.textContent")
        c2 = ctx(); cl = page(c2, 'P2'); cl.goto(BASE + f'?room={code}'); until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready')
        until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2 && !document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
        check(bool(until(cl, MP)), 'match running with two players')
        cells = H('__game.freeCells().filter(([c,r]) => { const g = __game.g, q = g.grid.cellCenter(c,r), d = g.nearestLane(q).dist; return d > 70 && d < 120; })')
        H('__game.addCredits(3000)'); cl.evaluate(f'__game.placeTower("dart_monkey",{cells[0][0]},{cells[0][1]})')
        check(bool(until(host, '__game.mp().towers.some(t => t.owner === 1)')), 'P2 has a tower'); until(cl, '__game.mp().credits > 1500'); money = cl.evaluate('__game.mp().credits')
        cl.close(); t = time.time(); cl = page(c2, 'P2b')  # no goodbye: the host still thinks P2 is there
        check(H('__game.mp().players.includes(1)'), 'the host has not noticed the drop yet')
        cl.goto(BASE); check(code in (until(cl, "document.getElementById('menu-rejoin')?.textContent") or ''), 'the main menu offers the way back'); cl.click('#menu-rejoin')
        check(bool(until(cl, MP)) and time.time() - t < 14, f'P2 is back in {time.time() - t:.1f} s, before the old link timed out')
        check(cl.evaluate('__game.mp().pid') == 1 and H('__game.mp().players').count(1) == 1, 'same seat, listed once')
        now = cl.evaluate('__game.mp().credits'); check(money - 5 <= now < money + 60 and bool(until(cl, '__game.mp().towers.some(t => t.owner === 1)')), f'same money, plus what came in meanwhile, and tower ({money} -> {now})')
        time.sleep(1); check(H('__game.mp().players.includes(1)'), 'the old link closing does not throw P2 out')
        # the link breaks while playing: no reload needed
        cl.evaluate(WATCH); H('window.__lobby.net.conns.get(1).close()')
        check(bool(until(cl, "window.__box > 0", 8000)), 'the player is told the connection dropped')
        check(bool(until(cl, "window.__same && !document.getElementById('net-box') && window.__lobby.net.conns.size === 1")), 'reconnected on its own, same page')
        n = cl.evaluate('__game.mp().snaps'); check(bool(until(cl, f'__game.mp().snaps > {n + 5}')) and H('__game.mp().players.includes(1)'), 'the match goes on')
        # a friend who was not there at the start
        c3 = page(ctx(), 'P3'); c3.goto(BASE + f'?room={code}'); check(bool(until(c3, MP)), 'a third friend enters the running match')
        check(c3.evaluate('__game.mp().pid') == 2 and bool(until(cl, '__game.mp().players.join() === "0,1,2"')), 'a seat of their own, and everyone sees them')
        cr = c3.evaluate('__game.mp().credits'); check(cr >= 600, f'starts with money ({cr})')
        check(bool(until(host, "__game.g.squads.some(s => s.owner === 2 && s.data.id === 'farmhand')")), 'and a Farmhand')
        c3.evaluate(f'__game.placeTower("dart_monkey",{cells[-1][0]},{cells[-1][1]})'); check(bool(until(host, '__game.mp().towers.some(t => t.owner === 2)')), 'the late player can build')
        c4 = page(ctx(), 'P4'); c4.goto(BASE + f'?room={code}'); until(c4, MP); c5 = page(ctx(), 'P5'); c5.goto(BASE + f'?room={code}')
        check(bool(until(c5, "document.querySelector('[data-fail=\"full\"]')")) and c4.evaluate('__game.mp().pid') == 3, 'co-op holds four; the fifth is told the room is full')
    else:
        host.goto(BASE + '?fpq=low'); host.click('#menu-survival'); host.click('#mp-host'); code = until(host, "document.getElementById('room-code')?.textContent")
        check(H("document.querySelectorAll('#set-bots option').length") == 8, 'up to 7 AI squadmates beside the host'); host.select_option('#set-bots', '7'); host.select_option('#set-match', '5')
        check(not H("document.getElementById('btn-mpstart').disabled"), 'the host can start alone'); host.click('#btn-mpstart')
        until(host, "!!document.querySelector('.ov-pick')"); H("window.__overrun.pick('marine')")
        check(bool(until(host, "window.__overrun.state().phase === 'live' && window.__overrun.inFP()")), 'live'); H("window.__overrun.noSpawn(true); window.__overrun.addPoints(400, 0)")
        T = 'window.__overrun.ov.players'
        check(H(f'{T}.length') == 8 and H(f"{T}.filter(p => p.unit && p.unit.alive).length") == 8, 'a team of eight on the field')
        time.sleep(3); print('  AI squadmates cost', H('window.__overrun.ov.brains.ms.toFixed(2)'), 'ms per step', flush=True)
        cl = page(ctx(), 'P2'); cl.goto(BASE + f'?fpq=low&room={code}')
        check(bool(until(cl, "window.__overrun && window.__overrun.screen().includes('pick')")), 'the late friend gets the unit picker')
        check(H(f'{T}.length') == 8 and H(f'{T}.filter(p => p.bot).length') == 6, 'a bot made room: still eight'); check(H("window.__overrun.ov.player(1).points") > 0, 'some ★ to start with')
        check(bool(until(cl, f'{T}.length === 8 && {T}.filter(p => p.bot).length === 6')), 'the same team on the friend\'s screen')
        cl.click('.ov-pick[data-cls="odst"]'); check(bool(until(cl, "window.__overrun.inFP() && window.__overrun.ov.me.role === 'survivor'")), 'in first person')
        d = H(f"(() => {{ const u = window.__overrun.ov.player(1).unit, o = window.__overrun.ov, S = o.S; return Math.min(...o.players.filter(p => p.pid !== 1 && p.unit).map(p => Math.hypot(p.unit.x - u.x, p.unit.y - u.y) * S)); }})()"); check(d < 12, f'beside the team ({d:.1f} m)')
        cl.evaluate(WATCH); H('window.__lobby.net.conns.get(1).close()')
        check(bool(until(cl, "window.__box > 0", 8000)), 'told about the dropped link in first person'); check(bool(until(cl, "window.__same && !document.getElementById('net-box') && window.__overrun.inFP()")), 'back on its own, still in first person')
        x = H('window.__overrun.ov.player(1).unit.x'); y = H('window.__overrun.ov.player(1).unit.y'); cl.evaluate('window.__possess.cur.setMove(0, 1)')
        check(bool(until(host, f'Math.hypot(window.__overrun.ov.player(1).unit.x - {x}, window.__overrun.ov.player(1).unit.y - {y}) > 8')), 'and in control of its survivor')
    for b in bs: b.close()
check(not errors, f'no page errors {errors[:4]}'); print('FAILS:', len(fails)); raise SystemExit(1 if fails else 0)
