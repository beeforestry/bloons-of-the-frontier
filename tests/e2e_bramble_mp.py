"""t244: Bramblehead online: guests see and are stopped by its barriers, see its paths and balloon bombs (survival); the Versus invader plays its cards.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_bramble_mp.py [survival|versus]"""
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
PART = sys.argv[1] if len(sys.argv) > 1 else 'survival'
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
    if PART == 'survival':
      host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
      until(host, "document.getElementById('room-code')?.textContent", 30000)
      link = host.evaluate("document.getElementById('room-link').value")
      cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link.replace('#', '?fpq=low#') if '#' in link else link + '?fpq=low')
      until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
      host.select_option('#set-bots', '0'); host.select_option('#set-match', '5')
      until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
      until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
      for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')", 30000)
      until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3", 25000)
      for pg in pages: pg.click('.ov-pick[data-cls="marine"]')
      check(bool(until(host, "window.__overrun.inFP() && window.__overrun.state().phase === 'live'", 40000)) and bool(until(cl, "window.__overrun.inFP()", 40000)), 'both in first person')
      host.evaluate("() => { const o = window.__overrun, ov = o.ov, g = window.__game.g, m = 1 / ov.S; o.noSpawn(true); o.noEvents(true); o.killMobs(); for (const p of ov.players) if (p.unit) p.unit.takeDamage = () => 0; const u = ov.me.unit, e = ov.spawnMob('bramble', ov.landNear({ x: u.x + 20 * m, y: u.y }), 1); e.takeDamage = () => 0; g.vines.road(u.x, u.y, 0, e); g.vines.raise(e, u.x + 8 * m, u.y, 0, 9); g.vines.toss(e); }")
      G = "window.__game.g"
      v = until(cl, f"(() => {{ const e = {G}.enemies.filter((o) => o.alive), n = (id) => e.filter((o) => o.data.id === id).length; return n('bramble') && n('vine_wall') >= 2 && n('vine_bomb') && [n('vine_wall'), n('vine_bomb')]; }})()", 25000)
      check(bool(v), f'the guest sees it, its barrier and its balloons {v}')
      check(bool(until(cl, f"{G}.vines.roads.length >= 1", 8000)), 'and its path')
      v = cl.evaluate(f"(() => {{ const g = {G}, w = g.enemies.find((o) => o.data.id === 'vine_wall' && o.alive), m = 1 / window.__overrun.ov.S; return w && [g.vines.blocks(w.x, w.y, w.x - Math.cos(w.ang) * 2 * m, w.y - Math.sin(w.ang) * 2 * m), Math.abs(w.ang) < 0.2]; }})()")
      check(v == [True, True], f'the barrier stops a guest too, standing the right way round {v}')
      n = host.evaluate(f"{G}.enemies.filter((o) => o.alive && o.data.id === 'vine_wall').length"); host.evaluate(f"() => {{ for (const o of {G}.enemies) if (o.data.id === 'vine_wall') o.takeDamage({G}, 1e6, 'energy'); }}")
      check(bool(until(cl, f"{G}.enemies.filter((o) => o.alive && o.data.id === 'vine_wall').length === 0", 8000)), f'shot down, all {n} bays go on the guest as well')
    else:
      host.goto(BASE + '?fpq=low'); host.click('#menu-defense'); host.click('.mode-pick[data-mode="versus"]'); host.click('#mp-host')
      until(host, "document.getElementById('room-code')?.textContent", 30000)
      link = host.evaluate("document.getElementById('room-link').value")
      cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link.replace('#', '?fpq=low#') if '#' in link else link + '?fpq=low')
      until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
      until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
      until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
      check(bool(until(cl, "window.__game && __game.mp() && __game.mp().role === 'invader' && document.querySelectorAll('.vs-card').length === 9", 40000)), 'the invader holds the three new cards')
      G = "window.__game.g"; te = lambda n: until(host, f'__game.mp().vs.te >= {n}', 40000)
      host.evaluate("() => { window.__game.g.speed = 3; }")
      te(34); cl.evaluate('__game.mpCard("bramble", 0)'); check(bool(until(cl, f"{G}.enemies.some((e) => e.data.id === 'bramble')", 9000)), 'Bramblehead comes down the lane on both screens')
      te(14); cl.evaluate('__game.mpCard("vinewall", 0)'); check(bool(until(cl, f"{G}.enemies.some((e) => e.data.id === 'vine_wall')", 9000)), 'a barrier goes up where the invader plays it')
      te(22); cl.evaluate('__game.mpCard("vinepath", 1)'); check(bool(until(host, f"{G}.vines.stats.detours >= 1", 9000)), 'and the lane is redirected'); check(bool(until(cl, f"{G}.vines.detours.length >= 1", 9000)), 'which the invader sees')
    check(not errors, f'no page errors {errors[:2]}')
    for b in procs: b.close()
print('FAILS:', len(fails)); sys.exit(1 if fails else 0)
