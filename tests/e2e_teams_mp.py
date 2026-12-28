"""t246: online, one friend starts on the hive's side and the other as a survivor.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_teams_mp.py"""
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
    host.select_option('#set-bots', '0'); until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
    for pg in pages: check(until(pg, "!!document.querySelector('.ov-sides .hive')", 60000), 'the start screen offers both sides')
    cl.evaluate("document.querySelector('.ov-pick[data-cls=\"marine\"]').click()"); check(until(cl, "!!document.querySelector('.ov-screen.wait .ov-back')"), 'waiting for the other')
    cl.evaluate("document.querySelector('.ov-back').click()"); check(until(cl, "!!document.querySelector('.ov-screen.pick')"), 'a guest who changes their mind goes back to choosing')
    cl.evaluate("document.querySelector('[data-side=\"hive\"]').click()"); until(cl, "!!document.querySelector('.ov-pick[data-mon=\"charger\"]')"); cl.evaluate("document.querySelector('.ov-pick[data-mon=\"charger\"]').click()")
    check(until(host, "/hive’s side/.test(document.querySelector('.ov-roster')?.textContent ?? '')"), 'the host sees who plays for the hive')
    host.evaluate("document.querySelector('.ov-pick[data-cls=\"odst\"]').click()"); check(until(host, "window.__overrun?.ov.phase === 'live'"), 'the match starts')
    host.evaluate("(window.__overrun.noSpawn(true), window.__overrun.noEvents(true))")
    st = host.evaluate("window.__overrun.ov.players.map((p) => [p.pid, p.bot, p.role, !!p.unit])"); check(len(st) == 2 and st[0][2] == 'survivor' and st[1][2] in ('turning', 'turned') and not st[1][3], f'one on each side, no AI added: {st}')
    host.evaluate("(() => { const g = window.__game.g; for (let i = 0; i < 300; i++) g.update(1 / 60); })()") # software rendering is slow: five seconds at once
    check(until(cl, "window.__overrun?.ov.me.role === 'turned' && window.__overrun.ov.me.enemy?.data.id === 'charger'", 150000), 'the guest rises as the charger they chose')
    check(host.evaluate("window.__overrun.ov.result") == '', 'and the match goes on')
    check(not errors, f'no page errors {errors[:2]}'); [b.close() for b in procs]
print('FAILS:', len(fails)); sys.exit(1 if fails else 0)
