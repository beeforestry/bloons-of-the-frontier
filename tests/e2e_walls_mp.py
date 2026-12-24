"""t199: a co-op guest who runs at El Morro's walls stays on the same spot on both screens: the host's copy of the guest must not drift
through a wall and drag the guest along. Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_walls_mp.py"""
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
        ctx = b.new_context(viewport={'width': 480, 'height': 300})
        ctx.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}')")
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pages.append(pg)
    host, cl = pages
    host.goto(BASE + 'index.html?fpq=low'); host.click('#menu-defense'); host.wait_for_selector('.mode-pick'); host.click('.mode-pick[data-mode="coop"]'); host.click('#mp-host')
    until(host, "document.getElementById('room-code')?.textContent", 30000)
    cl.goto(host.evaluate("document.getElementById('room-link').value") + '&fpq=low')
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
    host.evaluate("() => { const s = [...document.querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'morro')); if (s) { s.value = 'morro'; s.dispatchEvent(new Event('change')); } }")
    until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    until(cl, "window.__game && window.__game.mp() && window.__game.mp().snaps > 3")
    check(host.evaluate("window.__game.g.map.id") == 'morro', 'co-op on El Morro')
    cl.evaluate("() => { const G = window.__game, h = G.g.hq; G.deploy('marine', h.x + 40, h.y + 40); }")
    until(cl, "window.__game.g.squads.some(s => s.owner === 1 && s.data.id === 'marine' && s.units.some(u => u.alive && u.dropT <= 0))")
    cl.evaluate("() => { const g = window.__game.g; window.__game.selectSquad(g.squads.findIndex(s => s.owner === 1 && s.data.id === 'marine')); }"); cl.wait_for_timeout(1500)
    cl.wait_for_selector('#sp-possess', state='attached', timeout=9000); cl.evaluate("document.querySelector('#sp-possess').click()")
    check(bool(until(cl, "window.__possess?.cur?.fort", 60000)), 'guest in first person, walls loaded')
    cl.evaluate("() => { window.__possess.cur.renderer.render = () => {}; }")
    host.evaluate("() => { window.__game.g.hq.health.hp = window.__game.g.hq.health.max = 1e7; }")
    # t209: a wall top is no trap any more (you jump down), so being put elsewhere is only for real pits
    check(bool(until(cl, '(() => { const c = window.__possess.cur; return c.landed && !c.pit(c.obj.x, c.obj.y); })()', 15000)), 'wherever it landed, it can walk or jump away')
    P = "[window.__possess.cur.obj.x, window.__possess.cur.obj.y]"; HP = "(() => { const u = window.__game.g.units.find(u => u.alive && u.possessedBy === 1); return u ? [u.x, u.y] : null; })()"
    worst, jump, moved, last = 0, 0, 0, cl.evaluate(P)
    cl.keyboard.down('w')
    for k in range(int(os.environ.get('LEGS', '10'))):
        cl.evaluate(f"window.__possess.cur.yaw = {k * 2.4}")
        for _ in range(4):
            time.sleep(0.5); a = cl.evaluate(P); b = host.evaluate(HP)
            if not b: continue
            d = ((a[0]-b[0])**2 + (a[1]-b[1])**2) ** .5 * .125; worst = max(worst, d); s = ((a[0]-last[0])**2 + (a[1]-last[1])**2) ** .5 * .125; moved += s; jump = max(jump, s); last = a
    cl.keyboard.up('w'); time.sleep(1.5); a = cl.evaluate(P); b = host.evaluate(HP); d = ((a[0]-b[0])**2 + (a[1]-b[1])**2) ** .5 * .125
    check(moved > 15, f'the guest walked ({moved:.0f} m)')
    check(d < 0.5, f'at rest both screens agree on where the guest stands ({d:.2f} m apart; worst while moving {worst:.1f} m)')
    check(worst < 7, 'the two copies never drift far enough apart for the guest to be snapped somewhere else')
    check(not errors, f'no page errors {errors[:2]}')
    for x in procs: x.close()
print('FAILS:', fails or 'none'); sys.exit(1 if fails else 0)
