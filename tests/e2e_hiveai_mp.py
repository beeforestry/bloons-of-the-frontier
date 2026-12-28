"""t242: AI players on the hive's side in an online room: the host picks them in the lobby, the guest sees who they are and what they play.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_hiveai_mp.py"""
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
    host.select_option('#set-bots', '1'); host.select_option('#set-foes', '2');
    check(until(cl, "document.getElementById('set-foes')?.value === '2'"), 'the guest sees the choice in the lobby'); host.select_option('#set-match', '5')
    until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')", 30000)
    until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3", 25000)
    for pg in pages: pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(host, "window.__overrun.inFP() && window.__overrun.state().phase === 'live'", 40000)) and bool(until(cl, "window.__overrun.inFP()", 40000)), 'both in first person')
    host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); for (const p of o.ov.players) if (p.hive) { p.mon = 'charger'; p.respawnT = 1; } for (const p of o.ov.players) if (p.unit) p.unit.takeDamage = () => 0; }")
    v = until(cl, "(() => { const f = window.__overrun.ov.players.filter((p) => p.hive); return f.length === 2 && f.every((p) => p.bot && p.role === 'turned' && p.enemy?.data.id === 'charger') && f.map((p) => [window.__overrun.ov.nameOf(p), p.enemy.maxHp]); })()", 40000)
    check(bool(v), f'the guest has both of them, with their names and bodies {v}')
    check(cl.evaluate("window.__overrun.ov.players.filter((p) => p.bot && !p.hive).length") == 1, 'and the AI squadmate is still a squadmate')
    host.evaluate("() => { const o = window.__overrun, f = o.ov.players.find((p) => p.hive); o.noSpawn(true); f.enemy.alive = false; o.killMobs(); setTimeout(() => { f.mon = 'boss_worms'; f.respawnT = 0; }, 300); }")
    v = until(cl, "(() => { const e = window.__overrun.ov.g.enemies.find((q) => q.data.id === 'boss_worms'); return e && window.__possess.cur && window.__possess.cur.wormKings.count === 1 && e.maxHp; })()", 30000)
    check(bool(v), f'the guest sees the Worm King ({v})')
    host.evaluate("() => { const o = window.__overrun, e = o.ov.players.find((p) => p.hive).enemy; e.safeUntil = -1; e.takeDamage(window.__game.g, e.maxHp * 0.3, 'energy', { x: e.x + 20, y: e.y }); }")
    v = until(cl, "window.__overrun.ov.g.enemies.filter((q) => q.data.id === 'worm_swarm').length >= 2", 20000)
    check(bool(v), 'and the pieces it loses')
    check(not errors, f'no page errors {errors[:2]}')
    for b in procs: b.close()
print('FAILS:', len(fails)); sys.exit(1 if fails else 0)
