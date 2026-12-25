"""t218: a co-op guest plays tower defense from first person: builds, upgrades and sells its own tower with its own credits
and starts the wave; the host decides and both screens agree. The guest can't work the host's tower.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_fp_defense_mp.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=30000):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(0.2)
    return None
with sync_playwright() as p:
    procs = [p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']) for _ in range(2)]
    pages = []
    for b in procs:
        ctx = b.new_context(viewport={'width': 900, 'height': 560})
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pages.append(pg)
    host, cl = pages
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-defense:not([disabled])'); host.click('#menu-defense'); host.wait_for_selector('.mode-pick')
    host.click('.mode-pick[data-mode="coop"]'); host.click('#mp-host')
    code = until(host, "document.getElementById('room-code')?.textContent"); check(bool(code), f'room {code}')
    cl.goto(BASE + f'?fpq=low&room={code}'); until(cl, "!!document.getElementById('btn-ready')"); cl.evaluate("document.getElementById('btn-ready').click()")
    check(bool(until(host, "!document.getElementById('btn-mpstart').disabled")), 'guest ready'); host.evaluate("document.getElementById('btn-mpstart').click()")
    check(bool(until(cl, "window.__game?.mp?.()?.snaps > 3")), 'guest in the match')
    host.evaluate("""(() => { const T = __game, g = T.g, p = g.paths[0], q = p.at(p.length * .6);
      for (const c of T.freeCells().map(c => ({c, q: g.grid.cellCenter(c[0], c[1])})).sort((a, b) => Math.hypot(a.q.x-q.x,a.q.y-q.y) - Math.hypot(b.q.x-q.x,b.q.y-q.y))) { if (g.towers.length) break; T.placeTower('dart_monkey', c.c[0], c.c[1]); }
      T.mpDonate(1, 200); })()""")
    cl.evaluate("(() => { const g = __game.g, p = g.paths[0], q = p.at(p.length * .6); g.deployCd = {}; __game.deploy('marine', q.x, q.y + 30); })()")
    check(bool(until(cl, "__game.g.squads.some(s => s.owner === 1 && s.data.id === 'marine' && s.units.some(u => u.alive))")), 'guest has a squad')
    until(cl, """(() => { if (window.__possess?.cur) return true; const i = __game.g.squads.findIndex(s => s.owner === 1 && s.data.id === 'marine'); __game.selectSquad(i);
      (document.querySelector('#sp-possess') ?? document.querySelector('#btn-possess'))?.click(); return false; })()""", 15000)
    check(bool(until(cl, "!!window.__possess?.cur", 60000)), 'guest in first person'); time.sleep(3)
    cash = cl.evaluate("Math.floor(__game.g.res.credits)")
    cl.evaluate("__possess.cur.build.toggle(true)"); until(cl, "__possess.cur.build.spots.length > 0")
    cl.evaluate("""(() => { const c = __possess.cur, o = c.obj, S = c.g.map.mpp, q = [...c.build.spots].sort((a, b) => Math.abs(Math.hypot(a.x-o.x,a.y-o.y)*S-7) - Math.abs(Math.hypot(b.x-o.x,b.y-o.y)*S-7))[0]; c.aimAt(q.x, q.y, c.groundAt(q.x, q.y)); })()""")
    check(bool(until(cl, "__possess.cur.build.ok")), f'green spot, guest has {cash}')
    cl.evaluate("__possess.cur.build.confirm()")
    check(bool(until(host, "__game.g.towers.some(t => t.owner === 1)")), "host has the guest's tower")
    check(bool(until(cl, f"__game.g.towers.some(t => t.owner === 1) && __game.g.res.credits <= {cash} - 150")), 'guest sees it and paid from its own credits')
    look = lambda o: cl.evaluate(f"(() => {{ const c = __possess.cur, t = __game.g.towers.find(t => t.owner === {o}); c.aimAt(t.x, t.y, c.groundAt(t.x, t.y) + 1.2); }})()")
    look(1); check(bool(until(cl, "__possess.cur.towerMenu.focus?.owner === 1", 10000)), "panel on the guest's tower")
    host.evaluate("__game.mpDonate(1, 300)"); time.sleep(1); look(1)
    until(cl, "__possess.cur.towerMenu.focus?.owner === 1", 10000); cl.evaluate("__possess.cur.towerMenu.toggle(true); __possess.cur.towerMenu.upgrade(0)")
    check(bool(until(host, "__game.g.towers.find(t => t.owner === 1)?.tier === 1")), 'guest upgrade reaches the host')
    check(bool(until(cl, "__game.g.towers.find(t => t.owner === 1)?.tier === 1")), 'and shows for the guest')
    cl.evaluate("__possess.cur.towerMenu.toggle(true); __possess.cur.towerMenu.sell(); __possess.cur.towerMenu.sell()")
    check(bool(until(host, "!__game.g.towers.some(t => t.owner === 1)")), 'guest sells it')
    look(0); time.sleep(1.5); check(not cl.evaluate("!!__possess.cur.towerMenu.focus"), "no panel on the host's tower")
    cl.keyboard.press('g'); check(bool(until(host, "__game.g.waves.active")), 'guest starts the wave')
    check(bool(cl.evaluate("!!__possess.cur")), 'guest still in first person')
    # t219: the guest's troops and leader powers
    host.evaluate("__game.mpDonate(1, 400)"); until(cl, "__game.g.energy >= 60 && __game.g.canDeploy('monkey_soldier')")
    cl.evaluate("(() => { const c = __possess.cur, b = c.build, o = c.obj, S = c.g.map.mpp, x = o.x - 9 / S; b.open(4, b.ov.lists[4].findIndex(i => i.id === 'monkey_soldier')); c.aimAt(x, o.y, c.groundAt(x, o.y)); })()")
    check(bool(until(cl, "__possess.cur.build.ok")), f'guest can drop troops {cl.evaluate("__possess.cur.build.why")}'); cl.evaluate("__possess.cur.build.confirm()")
    check(bool(until(host, "__game.g.squads.some(s => s.owner === 1 && s.data.id === 'monkey_soldier')")), 'the host fields the guest squad')
    cl.keyboard.press('m'); check(bool(until(cl, "__possess.cur.build.id === 'mac' && __possess.cur.build.ok")), 'guest aims the barrage')
    host_e = host.evaluate("__game.g.energy"); cl.evaluate("(() => { window.__mac = 0; const f = () => { if (__possess.cur?.calls3d?.live.some(d => d.kind === 'mac')) window.__mac = 1; else requestAnimationFrame(f); }; f(); })()"); said = cl.evaluate("__possess.cur.build.confirm()")
    check(bool(until(host, "__game.g.stats.powers === 1")), f'the host fires it, once {[said, host.evaluate("[__game.g.stats.powers, __game.g.energy, __game.g.powerCd.mac, __game.g.state, __game.g.paused]")]}')
    check(bool(until(cl, "window.__mac === 1")), 'and the guest sees it')
    check(bool(until(cl, "__game.g.energy < 60 || __game.g.powerCd.mac > 0")) and host.evaluate("__game.g.energy") >= host_e, "paid with the guest's own energy")
    for b in procs: b.close()
check(not errors, f'no page errors {errors[:3]}')
print(f'FAILS {len(fails)}', fails); sys.exit(1 if fails else 0)
