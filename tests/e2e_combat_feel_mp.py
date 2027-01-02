"""t301 in co-op: each player's ears and music follow their own surroundings, and a guest sees hits push a monster too.
Usage: DIST=<plain build> CHROME=<chromium> python3 tests/e2e_combat_feel_mp.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=40000, step=0.25):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            v = pg.evaluate(js)
            if v: return v
        except Exception: pass
        time.sleep(step)
    return None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
    pages = []
    for i in range(2):
        ctx = b.new_context(viewport={'width': 480, 'height': 300})
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = ctx.new_page(); pg.on('pageerror', lambda e, n=i: errors.append(f'[P{n}] {e}')); pages.append(pg)
    host, cl = pages
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
    check(bool(until(host, "(() => { const e = document.getElementById('room-code'); return e && e.textContent })()")), 'host opened a room')
    link = host.evaluate("document.getElementById('room-link').value")
    cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link.replace('#', '?fpq=low#') if '#' in link else link + '?fpq=low')
    check(bool(until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2")), 'guest joined')
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '-1')
    until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready'); until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')"); pg.click('.ov-pick[data-cls="marine"]')
    for pg, n in ((host, 'host'), (cl, 'guest')): check(bool(until(pg, "window.__overrun?.inFP() && !!window.__possess.cur?.vm", 90000)), n + ' in first person')
    host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); }")
    # the two stand 150 m apart, and fourteen hunters circle the host
    host.evaluate("""() => { const g = window.__game.g, S = g.map.mpp, o = window.__overrun.ov, a = o.player(0).unit, b = o.player(1).unit, gx = b.x, gy = b.y; window.__at = null;
      const far = g.paths.flatMap((p) => [0.1, 0.3, 0.5, 0.7, 0.9].map((f) => p.at(p.length * f))).sort((p, q) => Math.hypot(q.x - a.x, q.y - a.y) - Math.hypot(p.x - a.x, p.y - a.y))[0]; b.x = far.x; b.y = far.y; window.__d = Math.hypot(far.x - a.x, far.y - a.y) * S;
      for (let i = 0; i < 14; i++) window.__overrun.spawnNear('hunter', 1, 90); window.__pack = setInterval(() => { let i = 0; a.safeUntil = b.safeUntil = 1e9; for (const e of o.mobs) if (e.alive && e !== window.__lone) { const q = (i++ / 14) * 6.283; e.x = a.x + Math.cos(q) * 9 / S; e.y = a.y + Math.sin(q) * 9 / S; e.hp = e.maxHp; } }, 15); }""")
    d = host.evaluate("window.__d"); check(d > 60, f'the guest stands {d:.0f} m away'); check(bool(until(host, "window.__possess.cur.sense.now > 0.6", 60000)), f'the host is in danger ({host.evaluate("window.__possess.cur.sense.now"):.2f})')
    check(bool(until(cl, "window.__game.g.enemies.filter((e) => e.alive).length >= 10")), 'the guest has the pack in its match too'); time.sleep(3)
    check(cl.evaluate("window.__possess.cur.sense.now") < 0.3, 'but its own surroundings are calm'); check(cl.evaluate("window.__game.music().fight?.starts ?? 0") == 0, "and no fight music starts for a friend's fight")
    # a blast that hurts the host
    host.evaluate("() => { const u = window.__overrun.ov.me.unit, c = window.__possess.cur, L = c.ear, go = () => window.__game.g.fpAudio.listener(L); u.safeUntil = 1e9; L.who = u; L.hp = 1; go(); window.__game.sfx3dAt('explosion', u.x + 20, u.y, 1); L.hp = 0.6; go(); u.health.hp = u.health.max * 0.6; }")
    time.sleep(3); check(host.evaluate("window.__game.mix().hearing.hits") == 1 and cl.evaluate("window.__game.mix().hearing.hits") == 0, "the host's ears are hit, the guest's are not")
    # one hunter in front of the guest: a blow only the host works out, and the guest's own shots
    host.evaluate("""() => { const S = window.__game.g.map.mpp, b = window.__overrun.ov.player(1).unit; const e = [...window.__overrun.ov.mobs].find((m) => m.alive); window.__lone = e; e.maxHp = e.hp = 2000; window.__hold = setInterval(() => { e.x = b.x + 7 / S; e.y = b.y; }, 15); }""")
    near = '''window.__game.g.enemies.find((e) => e.alive && Math.hypot(e.x - window.__possess.cur.obj.x, e.y - window.__possess.cur.obj.y) * window.__game.g.map.mpp < 20)''' # (a guest numbers its monsters its own way)
    check(bool(until(cl, f"(() => {{ const e = {near}; return e && window.__possess.cur.eAnim.get(e)?.r; }})()")), 'the guest sees one come close'); time.sleep(1.5)
    n = cl.evaluate("window.__possess.cur.react.stats.hits"); host.evaluate("window.__lone.takeDamage(window.__game.g, 300, 'sharp', { x: window.__lone.x - 50, y: window.__lone.y })")
    check(bool(until(cl, f"window.__possess.cur.react.stats.hits > {n}")), 'a blow the host works out shows on the guest')
    cl.evaluate(f"() => {{ const c = window.__possess.cur; window.__aim = setInterval(() => {{ const e = {near}; if (e) c.aimAt(e.x, e.y, c.standAt(e.x, e.y) + 0.6); }}, 15); window.__blow = 0; }}"); time.sleep(1); cl.evaluate("window.__possess.cur.setFire(true)")
    own = until(cl, f"(() => {{ const e = {near}; return e && e.blow.n > 2 && Math.hypot(e.blow.x - e.x, e.blow.y - e.y) > 20 && e.blowSeen > 0; }})()"); cl.evaluate("window.__possess.cur.setFire(false)")
    check(bool(own), "the guest's own shots push it from where the guest stands")
    check(not errors, f'no page errors {errors[:3]}'); b.close()
print('FAIL (%d)' % len(fails) if fails else 'PASS'); sys.exit(1 if fails else 0)
