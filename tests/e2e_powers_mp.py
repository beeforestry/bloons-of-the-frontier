"""t211: monsters' powers over the network (2 players + 1 AI, each in its own browser, test relay). The guest sees what a boss played by
someone else does (boulders, stomps, smoke), and a guest who plays the Zeppelin rams the host's survivor and stays where the host has it.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_powers_mp.py"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=20000, step=0.2):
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
        ctx = b.new_context(viewport={'width': 480, 'height': 300})
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = ctx.new_page(); name = f'P{i+1}'
        pg.on('pageerror', lambda e, n=name: errors.append(f'[{n}] {e}'))
        pages.append(pg)
    host, cl = pages
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
    until(host, "document.getElementById('room-code')?.textContent", 30000)
    link = host.evaluate("document.getElementById('room-link').value")
    cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link.replace('#', '?fpq=low#') if '#' in link else link + '?fpq=low')
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
    host.select_option('#set-bots', '1'); host.select_option('#set-match', '5')
    until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')", 30000)
    until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3", 25000)
    for pg in pages: pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(host, "window.__overrun.inFP() && window.__overrun.state().phase === 'live'", 40000)) and bool(until(cl, "window.__overrun.inFP()", 40000)), 'both in first person')
    host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noBrains(true); o.noEvents(true); o.killMobs(); o.setDowns(1, 10); o.killUnit(10); setInterval(() => { for (const m of o.ov.mobs) if (m.turnedBy < 0) m.ov.biteCd = 9; for (const n of [0, 1]) { const u = o.ov.player(n).unit; if (!u?.alive) continue; if (n === 0 && o.ov.powers.stats.rams) window.__hurt = Math.max(window.__hurt ?? 0, u.health.max - u.health.hp); u.health.hp = u.health.max; } }, 50); }")  # the survivors stand still here: keep them alive, or the match ends
    cl.evaluate("() => { const P = window.__overrun.ov.powers; window.__c = { lobs: 0, smoke: 0 }; const L = P.load; P.load = function (q) { L.call(this, q); window.__c.lobs = Math.max(window.__c.lobs, this.lobs.length); }; setInterval(() => { window.__c.lobs = Math.max(window.__c.lobs, P.lobs.length); window.__c.smoke = Math.max(window.__c.smoke, window.__game.g.smokeClouds.length); }, 20); }")
    turn = "(id) => { const o = window.__overrun; o.ov.action(10, 'turn', { id }); o.skipRespawn(); }"
    until(host, "['turning', 'turned'].includes(window.__overrun.ov.player(10).role)")
    # the AI is a giant: 14 m from the guest, who watches it
    host.evaluate("() => { for (const n of [0, 1]) window.__overrun.ov.player(n).unit.safeUntil = 1e9; }")  # t237: a boulder kills whoever stands under it
    host.evaluate(turn, 'boss_dreadnought'); check(bool(until(host, "window.__overrun.ov.player(10).enemy?.data.id === 'boss_dreadnought'")), 'an AI plays the Dreadnought')
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy, u = o.ov.player(1).unit; e.ov.biteCd = e.ov.abil3Cd = 99; e.ov.abilCd = 99; e.ov.abil2Cd = 99; e.x = u.x - 14 / o.ov.S; e.y = u.y; e.ang = 0; }"); time.sleep(1)
    check(bool(until(cl, "[...window.__game.g.enemies].some((e) => e.alive && e.data.id === 'boss_dreadnought' && e.maxHp >= 24000)")), 'the guest sees it, with its 24000 health')
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy; e.ang = 0; e.ov.abil2Cd = 0; o.ov.monsterAbility(window.__game.g, e, 2); e.ov.abil2Cd = 99; }")
    check(bool(until(cl, "window.__c.lobs > 0", 30000)), 'its boulder flies on the guest\'s screen'); check(bool(until(cl, "window.__overrun.ov.powers.stats.booms > 0", 20000)), '…and lands there')
    n = cl.evaluate("window.__overrun.ov.powers.stats.booms"); hb = host.evaluate("window.__overrun.ov.powers.stats.booms"); time.sleep(1); check(cl.evaluate("window.__overrun.ov.powers.stats.booms") == n == hb == 1, f'once on each screen ({hb} / {n})')
    host.evaluate("() => { for (const n of [0, 1]) window.__overrun.ov.player(n).unit.safeUntil = -1; }")
    s0 = cl.evaluate("window.__overrun.ov.powers.stats.stomps")
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy; let n = 0, k = 1, t = performance.now(); window.__w = setInterval(() => { const now = performance.now(), m = Math.min(1, (now - t) * 0.004); t = now; if ((n += m) > 5) { n = 0; k = -k; } e.x += k * m / o.ov.S; o.ov.powers.stomp(e, m, false); }, 33); }") # to and fro at 4 m/s, 5 m each way
    h0 = host.evaluate("window.__overrun.ov.powers.stats.stomps"); until(host, f"window.__overrun.ov.powers.stats.stomps >= {h0} + 6", 40000)  # as long as six steps take on this machine
    until(cl, f"window.__overrun.ov.powers.stats.stomps > {s0} + 1", 5000); host.evaluate('clearInterval(window.__w)')
    nh, nc = host.evaluate("window.__overrun.ov.powers.stats.stomps") - h0, cl.evaluate("window.__overrun.ov.powers.stats.stomps") - s0; check(nh >= 6 and nc >= 3, f"its steps shake the guest's ground too ({nh} on the host, {nc} on the guest)")
    # hurt on the host: the bar on the guest's screen goes down, then it heals
    host.evaluate("() => { const e = window.__overrun.ov.player(10).enemy; e.takeDamage(window.__game.g, 900, 'bullet'); }")
    hp = until(cl, "(() => { const e = window.__game.g.enemies.find((e) => e.alive && e.data.id === 'boss_dreadnought'); return e && e.hp < e.maxHp - 500 && e.hp; })()"); check(bool(hp) and bool(until(cl, f"(() => {{ const e = window.__game.g.enemies.find((e) => e.alive && e.data.id === 'boss_dreadnought'); return e && e.hp > {hp} + 60; }})()", 60000)), 'left alone it heals, on the guest\'s screen too')
    # Beekeeper
    host.evaluate("() => { const e = window.__overrun.ov.player(10).enemy; e.hp = 0.5; e.takeDamage(window.__game.g, 1e5, 'bullet'); }"); until(host, "window.__overrun.ov.player(10).role === 'turning'")
    host.evaluate(turn, 'apiarist'); until(host, "window.__overrun.ov.player(10).enemy?.data.id === 'apiarist'")
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy, u = o.ov.player(1).unit; e.ov.biteCd = e.ov.abil3Cd = 99; e.ov.abil2Cd = 99; e.x = u.x - 9 / o.ov.S; e.y = u.y; e.ang = 0; }"); time.sleep(1)
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy; e.ang = 0; e.ov.abilCd = 0; o.ov.monsterAbility(window.__game.g, e, 1); }"); check(bool(until(cl, "window.__c.smoke > 0", 8000)), 'the guest sees the Beekeeper\'s smoke')
    # t217: the Weaver hooks the guest: the web, the strand and the pull show on the guest's own screen, where its survivor is moved
    host.evaluate("() => { const e = window.__overrun.ov.player(10).enemy; e.hp = 0.5; e.takeDamage(window.__game.g, 1e5, 'bullet'); }"); until(host, "window.__overrun.ov.player(10).role === 'turning'")
    host.evaluate(turn, 'boss_weaver'); until(host, "window.__overrun.ov.player(10).enemy?.data.id === 'boss_weaver'")
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy, u = o.ov.player(1).unit; e.ov.biteCd = e.ov.abil3Cd = 99; e.ov.abil2Cd = 99; e.ov.abilCd = 99; e.x = u.x - 14 / o.ov.S; e.y = u.y; e.ang = 0; }"); time.sleep(1)
    cl.evaluate("() => { const w = window.__game.g.webs; window.__c.webs = 0; window.__c.ties = 0; const u = window.__overrun.ov.me.unit; window.__x0 = u.x; setInterval(() => { window.__c.webs = Math.max(window.__c.webs, w.shots.length); if (w.hold(window.__overrun.ov.me.unit ?? {})) window.__c.ties++; }, 10); }")
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(10).enemy, u = o.ov.player(1).unit; window.__game.g.webs.cast(e, Math.atan2(u.y - e.y, u.x - e.x)); }")
    check(bool(until(cl, "window.__c.ties > 3", 10000)), "the guest's screen shows the web that holds them"); check(bool(until(cl, "document.querySelector('#ps-web.on') && window.__possess.cur.webs3d.stats.strands > 0", 5000)), '…the strand, and how to get free')
    until(host, "window.__game.g.webs.ties.length === 0", 20000); time.sleep(1); d = cl.evaluate("(window.__x0 - window.__overrun.ov.me.unit.x) * window.__overrun.ov.S"); dh = host.evaluate("() => { const o = window.__overrun, u = o.ov.player(1).unit; return u.x; }") - cl.evaluate("window.__overrun.ov.me.unit.x")
    check(d > 1 and abs(dh) < 12, f'it was drawn {d:.1f} m closer, in the same place on both screens (off by {dh:.1f} px)'); check(bool(until(cl, "!window.__game.g.webs.ties.length && !document.querySelector('#ps-web.on')", 5000)), 'and it is gone from the guest too')
    # one player's boss at a time: the AI goes back to being the Beekeeper
    host.evaluate("() => { const e = window.__overrun.ov.player(10).enemy; e.hp = 0.5; e.takeDamage(window.__game.g, 1e5, 'bullet'); }"); until(host, "window.__overrun.ov.player(10).role === 'turning'"); host.evaluate(turn, 'apiarist'); until(host, "window.__overrun.ov.player(10).enemy?.data.id === 'apiarist'")
    # the guest is the Zeppelin
    host.evaluate("() => { const o = window.__overrun; o.setDowns(1, 1); o.killUnit(1); }"); until(cl, "window.__overrun.screen().includes('turn')", 20000); cl.click('.ov-pick[data-mon="boss_zeppelin"]'); time.sleep(0.5); host.evaluate("() => window.__overrun.skipRespawn()")
    check(bool(until(cl, "window.__possess.cur?.obj?.data?.id === 'boss_zeppelin' && window.__possess.cur.third", 40000)), 'the guest flies the Zeppelin, in third person')
    host.evaluate("() => { const o = window.__overrun, e = o.ov.player(1).enemy, u = o.ov.player(0).unit; window.__u = { x: u.x, y: u.y }; u.health.hp = u.health.max; e.x = u.x - 20 / o.ov.S; e.y = u.y; e.ov.alt = window.__possess.cur.standAt(e.x, e.y) + 3; e.ov.vel = [0, 0, 0]; }"); time.sleep(1.2)
    cl.evaluate("() => { const c = window.__possess.cur; c.yaw = -Math.PI / 2; c.pitch = -0.05; c.setMove(1, 0); }")
    ram = until(host, "(() => { return window.__hurt > 20 && [window.__overrun.ov.powers.stats.rams, Math.round(window.__hurt)]; })()", 25000); check(bool(ram), f'flying into the host\'s survivor hurts them {ram}')
    cl.evaluate("() => window.__possess.cur.setMove(0, 0)"); time.sleep(3)
    pos = "(() => { const o = window.__overrun, e = [...window.__game.g.enemies].find((q) => q.alive && q.data.id === 'boss_zeppelin'); return e && [e.x * o.ov.S, e.y * o.ov.S, e.ov.alt]; })()"
    for _ in range(12): # it eases over with every snapshot
        a, b = host.evaluate(pos), cl.evaluate(pos); d = sum((x - y) ** 2 for x, y in zip(a, b)) ** 0.5 if a and b else 99
        if d < 0.5: break
        time.sleep(1)
    check(d < 0.5, f'at rest both screens settle on the same place ({d:.2f} m apart)')
    for b in procs: b.close()
check(not errors, f'no page errors {errors[:3]}')
print('FAILS:', len(fails))
for f in fails: print('  -', f)
raise SystemExit(1 if fails else 0)
