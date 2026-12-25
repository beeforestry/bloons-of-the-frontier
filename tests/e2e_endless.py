"""t223: survival without a time limit (the default).
  solo    default choice, clock counts up, never ends by itself, the hive grows, surges and the Weaver come back, best time and "Play again"
  online  default in a room too; the guest sees the same clock; ends when the whole team has fallen
Usage: DIST=<plain build> python tests/e2e_endless.py [solo|online]"""
import os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve()
part = sys.argv[1] if len(sys.argv) > 1 else 'solo'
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
O = 'window.__overrun'
def st(pg): return pg.evaluate(f'{O}.state()')
with sync_playwright() as p:
    n = 2 if part == 'online' else 1; pages = []
    for i in range(n):
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        c = b.new_context(viewport={'width': 640, 'height': 400}); c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = c.new_page(); pg.on('pageerror', lambda e, n=i: errors.append(f'[P{n + 1}] {e}')); pages.append(pg)
    host = pages[0]; H = host.evaluate
    host.goto(BASE + '?fpq=low'); host.click('#menu-survival'); host.wait_for_selector('#ov-min')
    check(H("document.getElementById('ov-min').selectedOptions[0].textContent").endswith('No time limit'), 'no time limit is the default')
    check(H("[...document.querySelectorAll('#ov-min option')].map((o) => o.value).join()") == '-1,3,5,8,15', 'time limits can still be chosen')
    if part == 'online':
        cl = pages[1]; host.click('#mp-host'); code = until(host, "document.getElementById('room-code')?.textContent")
        cl.goto(BASE + f'?fpq=low&room={code}'); until(cl, "!!document.getElementById('btn-ready')")
        check(H("document.getElementById('set-match').value") == '-1', 'and in an online room'); host.select_option('#set-bots', '0')
        cl.click('#btn-ready'); until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2 && !document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    else: host.select_option('#ov-bots', '0'); host.click('#ov-solo')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')"); 
    check('No time limit' in H("document.getElementById('ov-screen').textContent"), 'the class screen says so')
    for pg in pages: pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(host, f"{O}.state().phase === 'live' && {O}.inFP()", 45000)), 'live'); H(f'{O}.noSpawn(true); {O}.noEvents(true); {O}.killMobs()')
    s = st(host); check(s['endless'] and s['elapsed'] < 60, f"clock counts up: {s['elapsed']:.1f}s"); time.sleep(2); check(st(host)['elapsed'] > s['elapsed'] and st(host)['phase'] == 'live', 'and the match does not end')
    if part == 'solo':
        hp = "(() => { const o = window.__overrun, ov = o.ov; const h = (t) => { o.setTime(t); return +(ov.late * (1 + 0.5 * ov.prog)).toFixed(2); }; return [h(0), h(300), h(600), h(1200), h(1e6)]; })()"
        v = H(hp); check(v == [1, 1.25, 1.5, 2.7, 9], f'bug health x at 0, 5, 10, 20 minutes and at most: {v}')
        # events late in the match
        H(f'{O}.setTime(3000); {O}.ov.weaverCame = true; {O}.ov.weaverT = 0.2; {O}.ov.surgeT = 0.5; {O}.ov.dropT = 0.5; {O}.noSpawn(false); {O}.noEvents(false); {O}.ov.me.unit.health.max = {O}.ov.me.unit.health.hp = 1e7')
        check(bool(until(host, f'{O}.events().surging && !!{O}.events().drop', 15000)), 'after 50 minutes: a surge and a supply drop')
        check(bool(until(host, f"[...{O}.ov.mobs].some((e) => e.alive && e.data.id === 'boss_weaver')", 15000)), 'the Weaver comes back')
        check(not H(f'{O}.events().final'), 'no Final Surge')
        H(f'{O}.noSpawn(true); {O}.noEvents(true); {O}.killMobs(); {O}.setTime(754)'); time.sleep(.6)
        t = H("document.querySelector('#ov-hud #ov-time').textContent"); check(t in ('12:34', '12:35', '12:36'), f'HUD clock {t}')
        H(f'{O}.ov.me.unit.health.max = 100; {O}.ov.me.downs = 9; {O}.killUnit()')
    else:
        H(f'{O}.setTime(754)'); check(bool(until(cl, "/^12:3[4-9]$/.test(document.querySelector('#ov-hud #ov-time').textContent)", 6000)), 'the guest sees the same clock')
        for pid in (0, 1): H(f'{O}.ov.player({pid}).downs = 9; {O}.killUnit({pid})')
    if not until(host, f"{O}.state().phase === 'done'", 25000): print('  state', H(f'JSON.stringify({O}.state().players)'))
    for pg in pages:
        check(bool(until(pg, "/held out for 1[23]:\\d\\d/.test(document.getElementById('ov-screen').textContent) && /New best time/.test(document.getElementById('ov-screen').textContent)", 10000)), 'end screen: time held and new best')
    pages[-1].screenshot(path=os.path.join(os.environ.get('OUT', '/tmp'), f'endless_{part}.png'))
    if part == 'solo':
        host.click('#ov-replay'); check(bool(until(host, "/Best so far: 1[23]:/.test(document.getElementById('ov-screen')?.textContent ?? '')", 40000)), 'Play again: no limit once more, and the best time to beat')
    check(not errors, f'no page errors {errors[:2]}')
print('FAILS', len(fails), fails); sys.exit(bool(fails))
