"""t236: online survival: the guest builds more than 8 towers, sees which enemies were charmed, and sees the charmed Beekeeper's smoke.
Usage: DIST=... python tests/e2e_freedom_mp.py"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve(); part = 'survival'
OUT = os.environ.get('OUT', '/tmp'); fails, errors = [], []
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
    procs = [p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']) for _ in range(2)]; pages = []
    for b, nm in zip(procs, ('Ana', '')):
        ctx = b.new_context(viewport={'width': 640, 'height': 360}); init = f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}')"
        if nm: init += ";if(!localStorage.getItem('bof.friends'))localStorage.setItem('bof.friends','" + json.dumps({'code': 'ABC234', 'name': nm}) + "')"
        ctx.add_init_script(init); pg = ctx.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); pages.append(pg)
    host, cl = pages
    host.goto(BASE + '?fpq=low&phys=0'); host.wait_for_selector('#menu-survival')
    if part == 'survival': host.click('#menu-survival')
    else: host.click('#menu-defense'); host.click('.mode-pick[data-mode="coop"]')
    host.click('#mp-host'); until(host, "document.getElementById('room-code')?.textContent")
    cl.goto(host.evaluate("document.getElementById('room-link').value") + '&fpq=low&phys=0'); until(cl, "document.querySelector('.lobby-players')?.textContent.includes('Ana')")
    host.select_option('#set-bots', '0'); cl.click('#btn-ready'); until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')"); pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(host, 'window.__overrun?.inFP()', 45000)) and bool(until(cl, 'window.__overrun?.inFP()', 45000)), 'both in first person')
    cl.evaluate("() => { window.__possess.cur.renderer.render = () => {}; }"); host.evaluate("() => { window.__possess.cur.renderer.render = () => {}; const H = window.__overrun; H.noSpawn(true); H.killMobs(); H.ov.player(1).points = 50000; }")
    until(cl, "window.__overrun.ov.me.points > 10000")
    r = cl.evaluate("""async () => { const ov = window.__overrun.ov, g = ov.g, u = ov.me.unit, S = g.map.mpp, why = {}; let asked = 0;
      for (let rad = 5; rad < 30 && asked < 14; rad += 2.6) for (let a = 0; a < 6.28 && asked < 14; a += 2.8 / rad) { const at = { x: Math.round(u.x + Math.cos(a) * rad / S), y: Math.round(u.y + Math.sin(a) * rad / S) };
        const c = ov.placeCheck(ov.me, 'dart_monkey', at); if (c.why) { why[c.why] = 1; continue; } ov.actLocal('place', { id: 'dart_monkey', ...at }); asked++; await new Promise((q) => setTimeout(q, 250)); }
      return { asked, why }; }""")
    until(cl, "window.__overrun.ov.g.towers.length >= 14", 15000); n = [pg.evaluate("window.__overrun.ov.g.towers.length") for pg in pages]
    check(n[0] == n[1] == 14, f'the guest built 14 towers, both screens agree: {n} {r}')
    host.evaluate("""() => { const ov = window.__overrun.ov, g = ov.g, u = ov.me.unit, S = g.map.mpp, at = (m) => ov.landNear({ x: u.x + m / S, y: u.y }); g.towers.forEach((t) => { t.disabledT = 999; });
      const e = ov.spawnMob('apiarist', at(8), 1); e.maxHp = e.hp = 1e5; g.hypnotize(e, null, 1, 1); for (let i = 0; i < 3; i++) { const q = ov.spawnMob('ironback', at(18 + i), 1); q.hp = 1e5; } }""")
    check(bool(until(cl, "window.__overrun.ov.g.allies.some((e) => e.alive && e.data.id === 'apiarist')")), 'the guest sees that it was charmed')
    check(bool(until(cl, "window.__overrun.ov.g.smokeClouds.some((c) => c.mine)", 30000)), 'and its friendly smoke'); check(not cl.evaluate("window.__overrun.ov.g.smokeClouds.some((c) => !c.mine)"), 'never as hostile smoke')
    check(bool(until(host, "window.__overrun.ov.g.enemies.some((e) => e.fogT > 0 && e.slowAmt >= 0.5)")), 'the hive in it is slowed')
    d = cl.evaluate("""() => { const e = window.__overrun.ov.g.allies.find((e) => e.data.id === 'apiarist'); return e ? [e.x, e.y] : null; }"""); h = host.evaluate("""() => { const e = window.__overrun.ov.g.allies.find((e) => e.data.id === 'apiarist'); return e ? [e.x, e.y] : null; }""")
    check(bool(d and h) and abs(d[0] - h[0]) + abs(d[1] - h[1]) < 60, f'it stands where the host has it: {d} {h}')
    for b in procs: b.close()
check(not errors, f'no page errors {errors[:2]}'); print('FAILS', len(fails)); sys.exit(1 if fails else 0)
