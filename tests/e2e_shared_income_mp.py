"""t222: income is shared equally, two players in their own browsers (test relay).
  coop     a kill by P2's tower, a wave P2 calls early and scrap P2 picks up pay both the same; selling pays back only P2
  survival a kill by one survivor pays both the same (also while one is down)
Usage: DIST=<plain build> python tests/e2e_shared_income_mp.py [coop|survival]"""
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
with sync_playwright() as p:
    pages = []
    for i in range(2):
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        c = b.new_context(viewport={'width': 640, 'height': 400}); c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = c.new_page(); pg.on('pageerror', lambda e, n=i: errors.append(f'[P{n + 1}] {e}')); pages.append(pg)
    host, cl = pages; H, C = host.evaluate, cl.evaluate
    host.goto(BASE + '?fpq=low')
    if part == 'coop': host.click('#menu-defense'); host.click('.mode-pick[data-mode="coop"]')
    else: host.click('#menu-survival')
    host.click('#mp-host'); code = until(host, "document.getElementById('room-code')?.textContent")
    cl.goto(BASE + f'?fpq=low&room={code}'); until(cl, "!!document.getElementById('btn-ready')")
    if part == 'survival': host.select_option('#set-bots', '0')
    cl.click('#btn-ready'); until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2 && !document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    if part == 'coop':
        check(bool(until(cl, 'window.__game && __game.mp() && __game.mp().snaps > 3')), 'match running')
        ALL = '__game.mp().all'
        def gain(js, who=host):
            a = H(ALL); who.evaluate(js); time.sleep(1.5); b = H(ALL); return [b[0] - a[0], b[1] - a[1]]
        g = gain("(() => { const g = __game.g; g.curOwner = 1; g.res.add(101); g.curOwner = -1; g.res.add(101); })()"); check(g == [101, 101], f'202 earned, by P2 and by nobody: 101 each {g}')
        cell = H('__game.freeCells().find(([c,r]) => { const g = __game.g, d = g.nearestLane(g.grid.cellCenter(c,r)).dist; return d > 70 && d < 120; })')
        g = gain(f'__game.placeTower("dart_monkey",{cell[0]},{cell[1]})', cl); check(g[0] == 0 and g[1] < 0, f'P2 pays for its own tower {g}'); price = -g[1]
        # its real kills: a few weak enemies in front of it
        k = gain("(() => { const g = __game.g, t = g.towers.find((t) => t.owner === 1); for (let i = 0; i < 4; i++) { const e = g.spawnEnemy('scavenger', 0), q = g.nearestLane(t); e.progress = Math.max(0, (q.s ?? q.progress ?? 0) - 20); e.hp = 1; g.curOwner = 1; e.takeDamage(g, 999, 'pierce', { x: t.x, y: t.y }, { src: t }); g.curOwner = -1; } })()")
        until(host, "__game.g.stats.kills > 0", 15000); check(H('__game.g.stats.kills') > 0 and k[0] > 0 and abs(k[0] - k[1]) <= 1, f"kills by P2's tower pay both {k}")
        g = gain("(() => { const g = __game.g; g.res.add(3, 'scrap'); g.res.add(3, 'scrap'); })()"); check(H('__game.g.res.scrap') >= 3 and bool(until(cl, '__game.g.res.scrap >= 3', 8000)), 'scrap is shared too, to the last piece')
        # P2 sells
        uid = C("__game.g.towers.find((t) => t.owner === 1).uid"); g = gain(f"(() => {{ const g = __game.g; g.sellTower(g.towers.find((t) => t.uid === {uid})); }})()", cl)
        check(g[0] == 0 and 0 < g[1] <= price, f'selling pays back only P2 {g} (paid {price})')
        # P2 calls the next wave early: clear bonus + early bonus for both
        H("__game.g.waves.start(__game.g)"); until(host, '__game.g.waves.active'); until(host, '__game.g.waves.canCallEarly', 60000)
        a = H(ALL); C("__game.g.waves.start(__game.g)"); check(bool(until(host, '__game.g.stats.earlyCalls > 0')), 'P2 calls a wave early'); b = H(ALL); d = [b[0] - a[0], b[1] - a[1]]
        check(d[0] > 20 and abs(d[0] - d[1]) <= 1, f'its bonus goes to both {d}')
    else:
        for pg, u in ((host, 'marine'), (cl, 'knight')): until(pg, f"!!document.querySelector('.ov-pick[data-cls=\"{u}\"]')"); pg.click(f'.ov-pick[data-cls="{u}"]')
        check(bool(until(host, "window.__overrun.state().phase === 'live' && window.__overrun.inFP()")), 'live'); H('window.__overrun.noSpawn(true); window.__overrun.killMobs()'); time.sleep(1)
        P = "window.__overrun.state().players.map((p) => [p.points, p.earned, p.kills])"
        KILL = "((pid, n) => { const o = window.__overrun, g = window.__game.g, u = o.ov.player(pid).unit; o.spawnNear('hunter', n, 200, pid); for (const e of [...o.ov.mobs]) if (e.alive) { e.lastUnitSrc = u; o.ov.credit(e, 51); } o.killMobs(); })"
        for pid in (0, 1):
            a = H(P); H(f'{KILL}({pid}, 2)'); b = H(P); d = [[y - x for x, y in zip(a[i], b[i])] for i in (0, 1)]
            check(d[0][0] == d[1][0] and d[0][0] >= 50 and d[pid][2] >= 2 and d[1 - pid][2] == 0, f'two kills by P{pid + 1}: the same ★ for both, the kills are its own {d}')
        H("window.__overrun.killUnit(1)"); check(H("window.__overrun.ov.player(1).role") == 'down', 'P2 falls')
        a = H(P); H(f'{KILL}(0, 2)'); b = H(P); check(b[0][0] - a[0][0] == b[1][0] - a[1][0] > 0, 'a fallen teammate still gets a share')
        check(bool(until(cl, f"window.__overrun.state().players.find((p) => p.pid === 1).points === {b[1][0]}", 10000)), 'and sees it on its own screen')
    check(not errors, f'no page errors {errors[:2]}')
print('FAILS', len(fails), fails); sys.exit(bool(fails))
