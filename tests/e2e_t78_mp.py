"""t78 Overrun over the network (2 players, each in its own browser, test relay): lobby -> both pick ->
both spawn in first person -> client falls -> client picks a monster on its own screen -> client plays the
turned monster -> host-side points + client tower placement (host-authoritative) -> timer win on both screens.
Usage: python tests/e2e_t78_mp.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=20000, step=0.25):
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
    procs = [p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']) for _ in range(2)]
    pages = []
    for i, b in enumerate(procs):
        ctx = b.new_context(viewport={'width': 640, 'height': 400})
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = ctx.new_page(); name = f'P{i+1}'
        pg.on('console', lambda m, n=name: errors.append(f'[{n}] {m.text}') if m.type == 'error' and 'peerjs' not in m.text.lower() and 'favicon' not in m.text else None)
        pg.on('pageerror', lambda e, n=name: errors.append(f'[{n}] PAGEERROR {e}'))
        pages.append(pg)
    host, cl = pages
    # t197: light rendering, two full-quality software renderers starve the relay
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
    code = until(host, "(() => { const e = document.getElementById('room-code'); return e && e.textContent })()", 30000)
    check(bool(code), f'host opened an Overrun room {code}')
    check('Overrun' in host.inner_text('.lobby-code'), 'lobby labelled Overrun')
    link = host.evaluate("document.getElementById('room-link').value")
    cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link.replace('#', '?fpq=low#') if '#' in link else link + '?fpq=low')
    check(bool(until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)), 'client joined')
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '3')
    until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
    check(bool(until(host, "!document.getElementById('btn-mpstart').disabled", 30000)), 'ready -> start enabled')
    host.click('#btn-mpstart')
    for pg in pages: check(bool(until(pg, "!!document.querySelector('.ov-pick[data-cls=\"knight\"]')", 30000)), 'class select on both screens')
    check(bool(until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3", 25000)), 'client receives snapshots')
    host.click('.ov-pick[data-cls="marine"]')
    check(bool(until(cl, "document.querySelector('.ov-roster') && document.querySelector('.ov-roster').innerText.includes('Frontier Marines')", 30000)), "client sees the host's pick in the roster")
    check(host.evaluate("window.__overrun.state().phase") == 'pick', 'match waits until every player picked')
    cl.click('.ov-pick[data-cls="knight"]')
    check(bool(until(host, "window.__overrun.state().phase === 'live'", 30000)), 'both picked -> match live')
    check(bool(until(host, "window.__overrun.inFP()", 30000)), 'host spawned in first person')
    check(bool(until(cl, "window.__overrun.inFP() && window.__possess.cur.state().id === 'knight'", 30000)), 'client spawned in first person as the Knight')
    st = host.evaluate("window.__overrun.state()")
    pl = {q['pid']: q for q in st['players']}
    check(pl[0]['unit']['id'] == 'marine' and pl[1]['unit']['id'] == 'knight', 'host sim has both survivors')
    # client walks its knight (predicted locally, host authoritative)
    x0 = pl[1]['unit']['x']
    cl.evaluate("() => window.__possess.cur.setMove(1, 0)"); time.sleep(3); cl.evaluate("() => window.__possess.cur.setMove(0, 0)")
    until(host, f"(() => {{ const u = window.__overrun.ov.player(1).unit; return u && Math.hypot(u.x - {x0}, u.y - {pl[1]['unit']['y']}) > 10; }})()", 20000)
    x1 = host.evaluate("window.__overrun.state().players.find((p) => p.pid === 1).unit")
    check(x1 and (abs(x1['x'] - x0) + abs(x1['y'] - pl[1]['unit']['y'])) > 10, 'client movement reaches the host')
    # monsters show up on the client too
    host.evaluate("() => { window.__overrun.noSpawn(true); window.__overrun.spawnNear('hunter', 2, 200, 1); }")
    check(bool(until(cl, "window.__overrun.state().monsters >= 2", 30000)), 'client mirrors the hive monsters')
    # t230: a balloon floats at the same height on both screens, and a popped layer changes its colour there too
    host.evaluate("() => { const ov = window.__overrun.ov, u = ov.player(1).unit; ov.balloons.step = () => {}; window.__b = ov.balloons.spawn('blue', { x: u.x + 120, y: u.y }, 1); }")
    check(bool(until(cl, "window.__game.g.enemies.some((e) => e.alive && e.data.id === 'blue' && e.ov.alt != null)", 30000)), 'client sees the balloon')
    d = [pg.evaluate("window.__game.g.enemies.filter((e) => e.alive && (e.data.id === 'blue')).map((e) => e.ov.alt)[0]") for pg in pages]
    check(abs(d[0] - d[1]) < 0.3, f'...at the same height {d}')
    host.evaluate("() => { const e = window.__b; e.takeDamage(window.__game.g, e.hp + 1, 'ballistic', undefined, { antiAir: true }); }")
    check(bool(until(cl, "window.__game.g.enemies.some((e) => e.alive && e.data.id === 'red') && !window.__game.g.enemies.some((e) => e.alive && e.data.id === 'blue')", 20000)), '...and it turns red when it pops')
    # t214: the client's sword — one slash of its own clears what stands in front of it, on the host; its raised shield is seen there too
    here = "(() => { const u = window.__overrun.ov.player(1).unit; return [u.x, u.y]; })()"  # on a slow machine the host can still be catching up with where the client stands
    t_same = time.time()
    while time.time() - t_same < 30 and max(abs(p - q) for p, q in zip(host.evaluate(here), cl.evaluate(here))) > 3: time.sleep(0.3)
    host.evaluate('''() => { const o = window.__overrun, g = window.__game.g, u = o.ov.player(1).unit; o.killMobs(); o.spawnNear('hunter', 3, 60, 1);
      [...o.ov.mobs].filter((e) => e.alive).forEach((e, i) => { e.x = u.x + 20; e.y = u.y + (i - 1) * 9; e.speedK = 0; e.stunT = 60; }); }''')
    until(cl, "window.__game.g.enemies.filter((e) => e.alive).length >= 3", 20000)
    k0 = host.evaluate("window.__overrun.ov.player(1).kills")
    cl.evaluate("() => { const P = window.__possess.cur, u = P.obj; P.aimAt(u.x + 20, u.y, P.groundAt(u.x + 20, u.y) + 1); P.melee.blow(0); }")
    check(bool(until(host, f"window.__overrun.ov.player(1).kills >= {k0} + 3", 30000)), "one slash of the client's knight fells the three bugs in front of it (host)")
    print('  slash', host.evaluate("JSON.stringify({ u: (({ x, y }) => [x, y])(window.__overrun.ov.player(1).unit), bugs: [...window.__overrun.ov.mobs].filter((e) => e.alive).map((e) => [e.x, e.y]), swings: window.__game.g.melee.stats })"), cl.evaluate(here), flush=True)
    check(bool(until(cl, "window.__possess.cur.melee.state().kills >= 3", 20000)), '...and the client is told what it cut')
    cl.evaluate("() => window.__possess.cur.melee.guard('t', true)")
    check(bool(until(host, "(window.__overrun.ov.player(1).unit.mel?.block ?? 0) > 0.9", 20000)), 'the raised shield reaches the host'); cl.evaluate("() => window.__possess.cur.melee.guard('t', false)")
    # client points + tower placement through the host
    host.evaluate("() => window.__overrun.addPoints(300, 1)")
    check(bool(until(cl, "window.__overrun.ov.me.points >= 300", 30000)), 'client sees its points')
    cl.keyboard.press('e'); check(bool(until(cl, "!window.__overrun.inFP()", 30000)), 'client opens the tactical map')
    u = cl.evaluate("window.__overrun.ov.me.unit && { x: window.__overrun.ov.me.unit.x, y: window.__overrun.ov.me.unit.y }")
    spot = cl.evaluate("""([ux, uy]) => { const g = window.__game.g; for (let r = 90; r < 400; r += 20) for (let a = 0; a < 6.28; a += 0.4) { const x = ux + Math.cos(a) * r, y = uy + Math.sin(a) * r; const s = g.placementSpot('dart_monkey', { x, y }); if (s && g.canPlace('dart_monkey', s)) return { x, y }; } return null; }""", [u['x'], u['y']])
    host.evaluate("() => { const p = window.__overrun.ov.player(1); p.points = 300; }"); until(cl, "window.__overrun.ov.me.points === 300", 20000)  # (without what the sword earned)
    cl.evaluate("([x, y]) => window.__overrun.place('dart_monkey', x, y)", [spot['x'], spot['y']])
    check(bool(until(host, "window.__overrun.state().towers.some((t) => t.owner === 1 && t.id === 'dart_monkey')", 30000)), "client's tower placed on the host (owner P2)")
    check(bool(until(cl, "window.__game.g.towers.some((t) => t.owner === 1)", 30000)), 'tower mirrored on the client')
    check(bool(until(cl, "window.__overrun.ov.me.points === 180", 30000)), 'client points spent (300 -> 180)')
    cl.click('#ov-fp', no_wait_after=True, timeout=90000); until(cl, "window.__overrun.inFP()", 30000)
    # t197: first fall -> the client watches the host until the host revives them
    host.evaluate("() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); window.__overrun.setTime(170); }")  # a slow machine can use up the match before this point
    host.evaluate("() => window.__overrun.killUnit(1)")
    print('  state', host.evaluate("JSON.stringify({ ph: window.__overrun.state().phase, left: window.__overrun.ov.timeLeft, pl: window.__overrun.state().players.map((p) => [p.pid, p.role, !!p.unit]), net: window.__game.mp().players })"), flush=True)
    check(bool(until(cl, "window.__overrun.ov.me.role === 'down' && window.__possess.cur && window.__possess.cur.spec", 30000)), 'first fall: the client is down and watching')
    check(bool(until(cl, "window.__possess.cur.obj === window.__overrun.ov.player(0).unit", 30000)), '...the host, over their shoulder')
    check(bool(until(host, "/P2 is down/.test(document.getElementById('ov-down').textContent)", 30000)), 'the host is told who is down')
    host.evaluate("() => { const o = window.__overrun, p = o.ov.player(1); o.teleport(p.bodyX - 14, p.bodyY); }")
    host.evaluate("() => { window.__hold = setInterval(() => { const p = window.__overrun.ov.player(1); if (p.reviver >= 0) p.reviveK = Math.min(p.reviveK, 0.5); }, 20); }")  # half-way until the guest has drawn it: a slow machine may not draw one frame in the 3.5 s a revive takes
    check(bool(until(host, "/revive/.test(document.getElementById('ov-prompt').textContent)", 30000)), 'the host gets the revive prompt'); host.keyboard.press('f')
    check(bool(until(cl, "/P1 is reviving you/.test(document.querySelector('.ps-spec')?.innerText ?? '')", 40000)), 'the client sees who is reviving them'); host.evaluate("() => clearInterval(window.__hold)")
    check(bool(until(cl, "window.__overrun.ov.me.role === 'survivor' && !window.__possess.cur.spec && window.__possess.cur.state().id === 'knight'", 30000)), 'the client is back in its own armour')
    # the other way round: the client revives the host
    host.evaluate("() => window.__overrun.killUnit(0)")
    check(bool(until(host, "window.__overrun.ov.me.role === 'down' && window.__possess.cur && window.__possess.cur.spec", 30000)), 'the host can go down too and watch the client')
    host.evaluate("() => { const o = window.__overrun, p = o.ov.player(0); o.teleport(p.bodyX - 14, p.bodyY, 1); }")
    check(bool(until(cl, "!!window.__overrun.ov.myDowned()", 30000)), 'the client stands over the host'); cl.keyboard.press('f')
    check(bool(until(host, "window.__overrun.ov.me.role === 'survivor' && !window.__possess.cur.spec", 30000)), 'the client revives the host over the network')
    # second fall -> its own monster picker (the host stays on its feet from here: the client's charger lands right beside it)
    host.evaluate("() => { setInterval(() => { const u = window.__overrun.ov.me.unit; if (u) u.health.hp = u.health.max; }, 100); }")
    host.evaluate("() => window.__overrun.killUnit(1)")
    check(bool(until(cl, "window.__overrun.screen().includes('turn')", 30000)), 'fallen client gets the monster picker')
    check(host.evaluate("window.__overrun.screen()") == '', 'host keeps playing (no picker on the host)')
    cl.click('.ov-pick[data-mon="charger"]')
    check(bool(until(host, "window.__overrun.state().players.find((p) => p.pid === 1).mon === 'charger'", 30000)), 'client monster choice reaches the host')
    check(bool(until(host, "(() => { const p = window.__overrun.state().players.find((p) => p.pid === 1); return p.role === 'turned' && p.enemy && p.enemy.id === 'charger'; })()", 30000)), 'client respawned as a Charger')
    check(bool(until(cl, "window.__overrun.inFP() && window.__possess.cur.state().kind === 'bug'", 30000)), 'client in first person as its turned monster')
    e0 = host.evaluate("window.__overrun.state().players.find((p) => p.pid === 1).enemy")
    cl.evaluate("() => window.__possess.cur.setMove(1, 0)"); time.sleep(1.5)
    until(host, f"(() => {{ const e = window.__overrun.ov.player(1).enemy; return e && Math.abs(e.x - {e0['x']}) + Math.abs(e.y - {e0['y']}) > 10; }})()", 30000); cl.evaluate("() => window.__possess.cur.setMove(0, 0)")
    e1 = host.evaluate("window.__overrun.state().players.find((p) => p.pid === 1).enemy")
    check(e1 and abs(e1['x'] - e0['x']) + abs(e1['y'] - e0['y']) > 8, f"turned monster moves on the host ({e0['x']},{e0['y']} -> {e1['x']},{e1['y']})")
    check(bool(until(host, "(() => { const e = window.__overrun.ov.player(1).enemy; return e && e.manual && e.possessedBy === 1; })()", 30000)), 'host sees the client driving its monster')
    # timer win -> both screens
    host.evaluate("() => window.__overrun.setTime(1)")
    check(bool(until(host, "window.__overrun.state().phase === 'done'", 30000)), 'match ends on the timer')
    check(bool(until(cl, "window.__overrun.screen().includes('end')", 30000)), 'client shows the end screen')
    ht, ct = host.inner_text('#ov-screen'), cl.inner_text('#ov-screen')
    print('host:', ht.split('\n')[0], '| client:', ct.split('\n')[0], flush=True)
    check('You survived' in ht and 'survivors held out' in ct, 'end screen per player (survivor won / turned lost)')
    for b in procs: b.close()
print('errors:', errors[:5])
check(not [e for e in errors if 'WebGL' not in e], 'no page errors')
print('FAILS:', len(fails))
for f in fails: print('  -', f)
raise SystemExit(1 if fails else 0)
