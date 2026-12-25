"""t226: a match survives its host's page. Each player has their own browser (test relay, as in e2e_join.py).
  coop     the host's page reloads in the middle of a match (no goodbye) -> the same room opens by itself with towers, owners, wallets
           and wave; the guest gets back in on their own; then the host is gone for good: the guest carries on with their copy, and
           the old host comes back as a guest with what was theirs.
  hive     the same reload in Hive Rounds: round, perks, ★, gates and towers.
  menu     a guest whose page reloaded while the host is away waits and gets in; the host reopens from the main menu.
Usage: python tests/e2e_room.py [coop|hive|menu]   (needs dist/, or DIST=...)"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
part = sys.argv[1] if len(sys.argv) > 1 else 'coop'
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=40000, step=0.2):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
RUN = 'window.__game && __game.mp() && __game.mp().snaps > 3'
with sync_playwright() as p:
    bs = []
    def ctx():
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']); bs.append(b)
        c = b.new_context(viewport={'width': 700, 'height': 420})
        c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')"); return c
    def page(c, n):
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(f'[{n}] {e}')); return pg
    hc, gc = ctx(), ctx(); host, cl = page(hc, 'P1'), page(gc, 'P2')
    quiet = "window.addEventListener('beforeunload', (e) => e.stopImmediatePropagation(), true)"  # a phone dropping the page says no goodbye
    if part != 'hive':
        host.goto(BASE); host.click('#menu-defense'); host.click('.mode-pick[data-mode="coop"]'); host.click('#mp-host')
    else:
        host.goto(BASE + '?fpq=low'); host.click('#menu-survival'); host.click('#mp-host'); until(host, "!!document.querySelector('#set-match')"); host.select_option('#set-map', 'morro'); host.select_option('#set-bots', '1'); host.select_option('#set-match', '0')
    code = until(host, "document.getElementById('room-code')?.textContent")
    check('1234' not in (cl.goto(BASE) and (cl.evaluate("(() => { document.querySelector('#menu-defense').click(); document.querySelector('.mode-pick[data-mode=\"coop\"]').click(); return document.getElementById('mp-code').placeholder; })()"))), 'the empty code box shows no made-up code')
    cl.goto(BASE + f'?fpq=low&room={code}'); until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready')
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2 && !document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    if part != 'hive':
        check(bool(until(cl, RUN)), 'match running with two players')
        cells = host.evaluate('__game.freeCells().filter(([c,r]) => { const g = __game.g, q = g.grid.cellCenter(c,r), d = g.nearestLane(q).dist; return d > 70 && d < 120; })')
        host.evaluate('__game.addCredits(3000)'); host.evaluate('__game.g.paused = true')
        host.evaluate(f'__game.placeTower("dart_monkey",{cells[0][0]},{cells[0][1]})'); cl.evaluate(f'__game.placeTower("dart_monkey",{cells[-1][0]},{cells[-1][1]})'); until(host, '__game.mp().towers.length === 2')
        host.evaluate('__game.g.waves.index = 4; const g = __game.g; for (const t of g.towers) t.owner === 0 && t.upgrade(g); window.__lobby && 0')
        own = "JSON.stringify(__game.mp().towers.map(t => [t.id, t.owner, t.tier]).sort())"; was = host.evaluate(own); all_ = host.evaluate('__game.mp().all.map(Math.floor)')
        host.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); time.sleep(9)
        check(bool(cl.evaluate("JSON.parse(localStorage.getItem('bof.room.guest') ?? 'null')?.code") == code), 'the guest holds a copy'); check('tok' not in cl.evaluate("Object.keys(JSON.parse(localStorage.getItem('bof.room.guest'))).join()"), 'without the key to the room')
    if part == 'coop':
        cl.evaluate('window.__old = 1'); host.evaluate(quiet); t = time.time(); host.reload()
        check(bool(until(host, 'window.__game && __game.mp() && __game.mp().role && __game.mp().towers.length === 2')), f'the host\'s page opens the match again on its own ({time.time() - t:.0f} s)')
        check(host.evaluate('__game.mp().code') == code, 'same room code'); check(host.evaluate(own) == was, f'towers, owners and tiers as they were ({was})')
        check(host.evaluate('__game.g.waves.index') == 4, 'still at wave 5'); now = host.evaluate('__game.mp().all.map(Math.floor)')
        check(bool(until(cl, RUN + ' && !window.__old && __game.mp().towers.length === 2')), 'the guest gets back in on their own'); check(cl.evaluate('__game.mp().pid') == 1, 'in their own seat')
        now = host.evaluate('__game.mp().all.map(Math.floor)'); check(len(now) == 2 and all(abs(a - b) < 80 for a, b in zip(now, all_)), f'same money ({all_} -> {now})')
        until(cl, "!!localStorage.getItem('bof.room.guest')", 30000)
        # gone for good
        host.evaluate(quiet); host.close()
        check(bool(until(cl, "!!document.getElementById('mp-take')", 60000)), 'after a while the guest may carry on without the host'); time.sleep(0.5); cl.screenshot(path=os.environ.get('OUT', '/tmp') + '/take.png'); cl.click('#mp-take')
        check(bool(until(cl, "window.__game && __game.mp() && __game.mp().net === 'host' && __game.mp().towers.length === 2", 60000)), 'the guest is the host now, with the match')
        check(cl.evaluate('__game.mp().code') == code and cl.evaluate('__game.g.waves.index') == 4, 'same code, same wave')
        mine = cl.evaluate("__game.mp().towers.filter(t => t.owner === 0).map(t => t.tier).join()"); check(mine == '0', f'their own tower is still theirs ({mine})')
        host = page(hc, 'P1b'); host.goto(BASE); txt = until(host, "document.getElementById('menu-reopen')?.textContent"); check(code in (txt or '') and 'wave 5' in (txt or ''), f'the first host\'s menu: "{txt}"'); host.click('#menu-reopen')
        check(bool(until(host, RUN, 60000)) and host.evaluate('__game.mp().net') == 'client', 'the room is taken, so they join their friend')
        check(bool(until(host, "__game.mp().towers.some(t => t.owner === __game.mp().pid && t.tier === 1)")), 'and get their own tower back')
        n = host.evaluate('__game.mp().snaps'); check(bool(until(host, f'__game.mp().snaps > {n + 5}')), 'the match goes on')
    elif part == 'menu':
        host.evaluate(quiet); host.close(); cl.evaluate(quiet); cl.close(); time.sleep(11)
        cl = page(gc, 'P2b'); cl.goto(BASE); cl.click('#menu-rejoin'); check(bool(until(cl, "!!document.querySelector('.mp-wait #mp-take')")), 'the guest is told to wait, and may carry on'); cl.screenshot(path=os.environ.get('OUT', '/tmp') + '/wait.png')
        host = page(hc, 'P1b'); host.goto(BASE); host.click('#menu-reopen'); check(bool(until(host, "window.__game && __game.mp()?.net === 'host' && __game.mp().towers.length === 2")), 'the host reopens from the menu')
        check(bool(until(cl, RUN)) and cl.evaluate('__game.mp().pid') == 1, 'the waiting guest gets in without touching anything')
        # a stranger's wrong code still says so plainly
        c3 = page(ctx(), 'P3'); c3.goto(BASE + '?room=1000'); check(bool(until(c3, "!!document.querySelector('[data-fail=\"not-found\"]') && !document.querySelector('.mp-wait')")), 'a wrong code: not found'); c3.screenshot(path=os.environ.get('OUT', '/tmp') + '/wrong.png')
        host.evaluate("__game.g.hq.health.hp = 0; __game.g.state = 'lost'; __game.g.bus.emit('gameover', { won: false })"); check(host.evaluate("localStorage.getItem('bof.room.host')") is None, 'a finished match leaves nothing to reopen')
    else:
        for pg, cls in ((host, 'marine'), (cl, 'odst')): until(pg, f"!!document.querySelector('.ov-pick[data-cls=\"{cls}\"]')"); pg.click(f'.ov-pick[data-cls="{cls}"]')
        check(bool(until(host, "window.__overrun.state().phase === 'live' && window.__overrun.inFP()")), 'live')
        host.evaluate("(() => { const o = window.__overrun; o.noSpawn(true); o.nextRound(5); o.addPoints(5000, 0); o.addPoints(777, 1); o.ov.player(1).perks.push('ironhide'); o.ov.player(0).forge = 1; o.openGate(o.gates().closed[0].id); })()")
        ok = host.evaluate("(() => { const o = window.__overrun.ov, u = o.me.unit; for (let r = 40; r < 200; r += 20) for (let a = 0; a < 6.3; a += 0.5) if (!o.action(0, 'place', { id: 'dart_monkey', x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r })) return 1; return 0; })()")
        S = "(() => { const o = window.__overrun.ov; return JSON.stringify([o.players.map(p => [p.pid, p.cls, p.bot ? 0 : p.points, p.perks, p.forge]), o.gatesOpen, o.g.towers.map(t => [t.data.id, t.owner])]); })()"; was = host.evaluate(S); check(ok == 1, 'a tower stands')
        until(cl, "!!localStorage.getItem('bof.room.guest')"); time.sleep(9); host.evaluate(quiet); host.reload()
        check(bool(until(host, "window.__overrun?.state().phase === 'live'", 60000)), 'the match is back'); now = host.evaluate(S); check(now == was, f'team, ★, perks, gate, tower\n     {was}\n     {now}')
        check(host.evaluate('window.__overrun.rounds().round') == 4 and host.evaluate('window.__overrun.rounds().rest') > 0, 'round 5 is about to start over')
        check(bool(until(host, 'window.__overrun.inFP()')), 'the host is in first person'); check(bool(until(cl, "window.__overrun?.ov.me?.role === 'survivor' && window.__overrun.inFP() && window.__overrun.ov.me.pid === 1", 60000)), 'the guest too, as themselves')
        check(bool(until(host, 'window.__overrun.rounds().round === 5', 60000)), 'round 5 starts'); host.screenshot(path=os.environ.get('OUT', '/tmp') + '/hive.png')
    for b in bs: b.close()
check(not errors, f'no page errors {errors[:4]}'); print('FAILS:', len(fails)); raise SystemExit(1 if fails else 0)
