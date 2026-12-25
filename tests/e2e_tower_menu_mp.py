"""t193: a guest upgrades and sells its own survival tower from first person; the host decides and both screens agree.
(The guest's local tower ids differ from the host's, so Sync has to translate them.)
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_tower_menu_mp.py"""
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
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival'); host.click('#menu-survival'); host.click('#mp-host')
    until(host, "document.getElementById('room-code')?.textContent", 30000)
    cl.goto(host.evaluate("document.getElementById('room-link').value") + '&fpq=low')
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '3')
    until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')", 30000); pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(cl, "window.__overrun.inFP()", 40000)) and bool(until(host, "window.__overrun.inFP()", 40000)), 'both players in first person')
    # two software-rendered 3D views starve the network code (the guest lags ever further behind): the sim runs, nothing is drawn
    for pg in pages: pg.evaluate("() => { window.__possess.cur.renderer.render = () => {}; }")
    host.evaluate("() => { const H = window.__overrun; H.noSpawn(true); H.addPoints(2000, 1); H.setTime(170); }")
    until(cl, "window.__overrun.ov.me.points >= 2000")
    # the host builds two first, so the guest's ids cannot match by luck
    host.evaluate("""() => { const ov = window.__overrun.ov, u = ov.me.unit; ov.me.points = 1000; let n = 0;
      for (let r = 90; r < 400 && n < 2; r += 30) for (let a = 0; a < 6.28 && n < 2; a += 0.4) if (!ov.place(ov.me, 'dart_monkey', { x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r })) n++; }""")
    until(cl, "window.__game.g.towers.length === 2")
    put = cl.evaluate("""() => { const ov = window.__overrun.ov, u = ov.me.unit; const d0 = ov.px(5); let why = '';
      for (let r = d0; r < d0 * 1.5; r += 8) for (let a = 0; a < 6.28; a += 0.26) { const at = { x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r }; why = ov.placeCheck(ov.me, 'dart_monkey', at).why; if (!why) return 'sent' + (window.__overrun.place('dart_monkey', at.x, at.y) || ''); } return why; }""")
    check(put == 'sent', f'guest places a tower ({put})')
    mine = "window.__game.g.towers.find((t) => t.owner === 1)"
    check(bool(until(cl, f"!!{mine}")), "guest's tower stands on both screens")
    ids = cl.evaluate(f"{mine}.uid"), host.evaluate(f"{mine}.uid"); print('  ids guest/host', ids)
    cl.evaluate(f"() => {{ const t = {mine}, c = window.__possess.cur; c.aimAt(t.x, t.y, c.eye().y - 0.5); }}")
    check(bool(until(cl, f"window.__possess.cur.towerMenu.focus === {mine}")), 'guest looks at it: the panel opens')
    p0 = host.evaluate("window.__overrun.ov.player(1).points")
    cl.keyboard.press('u'); check(bool(until(cl, "window.__possess.cur.towerMenu.open")) and cl.evaluate(f"{mine}.tier") == 0, 'the first U only opens it')
    cl.keyboard.press('u'); check(bool(until(host, f"{mine}.tier === 1")) and bool(until(cl, f"{mine}.tier === 1")), 'U upgrades it on both')
    check(host.evaluate("window.__overrun.ov.player(1).points") == p0 - 140, 'the host charges the guest 140')
    cl.keyboard.press('i'); check(bool(until(host, f"{mine}.tier === 2 && {mine}.branch === 1")) and bool(until(cl, f"{mine}.tier === 2 && {mine}.branch === 1")), 'I takes branch 2 on both')
    cl.keyboard.press('x'); until(cl, "/again/i.test(document.querySelector('.ps-tower').innerText)"); cl.keyboard.press('x')
    check(bool(until(host, f"!{mine}")) and bool(until(cl, f"!{mine}")), 'X twice sells it on both')
    check(host.evaluate("window.__overrun.ov.player(1).points") == p0 - 460 + 290 and host.evaluate("window.__overrun.ov.player(1).towers") == 0, 'the guest gets 290 back and the slot is free')
    check(host.evaluate("window.__game.g.towers.length") == 2, "the host's own towers are untouched")
    for b in procs: b.close()
check(not errors, 'no page errors ' + ' '.join(errors[:2]))
print('FAILS:', len(fails)); raise SystemExit(1 if fails else 0)
