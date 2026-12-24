"""t212: medals, streak rewards and XP over the network (host + guest, each in its own browser, test relay). The host keeps the score; the
guest sees its own medals, calls its reward in, both see the gunship, and XP goes on each player's own record, once, also after a reload.
Usage: npm run build && CHROME=/path/to/chrome python tests/e2e_streaks_mp.py"""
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
PROF = "JSON.parse(localStorage.getItem('bof.profile') ?? '{}')"
KILL = """([n, pid]) => { const o = window.__overrun, g = window.__game.g, u = o.ov.player(pid).unit; for (let i = 0; i < n; i++) { const had = new Set(o.ov.mobs); o.spawnNear('scavenger', 1, 60, pid);
  const e = [...o.ov.mobs].find((m) => m.alive && !had.has(m)); e.lastUnitSrc = u; e.takeDamage(g, 1e6, 'sharp', undefined, { antiAir: true }); } }"""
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
    host.goto(BASE + '?fpq=low'); host.wait_for_selector('#menu-survival:not([disabled])'); host.click('#menu-survival'); host.click('#mp-host')
    until(host, "document.getElementById('room-code')?.textContent", 30000)
    link = host.evaluate("document.getElementById('room-link').value")
    cl.goto(link.replace('?', '?fpq=low&') if '?' in link else link + '?fpq=low')
    until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2", 30000)
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '5')
    until(cl, "!!document.getElementById('btn-ready')", 30000); cl.click('#btn-ready')
    until(host, "!document.getElementById('btn-mpstart').disabled", 30000); host.click('#btn-mpstart')
    for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')", 30000)
    until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3", 25000)
    for pg in pages: pg.click('.ov-pick[data-cls="marine"]')
    check(bool(until(host, "window.__overrun.inFP() && window.__overrun.state().phase === 'live'", 40000)) and bool(until(cl, "window.__overrun.inFP() && window.__possess.cur?.streak", 40000)), 'both in first person')
    host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noBrains(true); o.noEvents(true); o.killMobs(); }")
    host.evaluate(KILL, [7, 1])
    check(bool(until(cl, "window.__overrun.medals().streak === 7 && window.__overrun.medals().ready.join() === 'recon'")), "the guest's streak and reward reach its screen")
    check(bool(until(cl, "window.__possess.cur.streak.stats.shown >= 3")), 'its medals pop up there')
    check(host.evaluate("window.__overrun.medals(0).streak") == 0 and not host.evaluate("window.__possess.cur.streak.stats.shown"), "and not on the host's")
    got = until(cl, f"(() => {{ const p = {PROF}; return p.kills === 7 && p; }})()"); check(bool(got) and got['bestStreak'] == 7 and got['medals'].get('triple') == 1 and got['xp'] > 100, f"they go on the guest's own record ({got and got['xp']} XP)")
    check(not host.evaluate(PROF).get('kills'), 'not on the host\'s')
    host.evaluate("() => window.__overrun.giveReward('gunship', 1)"); until(cl, "window.__overrun.medals().ready.includes('gunship')")
    cl.keyboard.press('t')
    check(bool(until(host, "window.__possess.cur.air?.shown.ships === 1")), 'the guest calls a gunship: the host sees it'); check(bool(until(cl, "window.__possess.cur.air?.shown.ships === 1")), 'so does the guest')
    check(host.evaluate("window.__overrun.medals(1).ready.join()") == 'recon', 'the host took it off its list')
    until(host, "window.__overrun.medals().ships === 0", 40000); host.evaluate("() => window.__overrun.killMobs()")
    # leave and come back: the seven kills were paid already
    time.sleep(2); before = cl.evaluate(PROF); cl.reload(); until(cl, "!!document.querySelector('#menu-rejoin, #ov-hud')", 20000)
    if cl.query_selector('#menu-rejoin'): cl.click('#menu-rejoin')
    back = until(cl, "window.__overrun?.ov.medals.heard && window.__overrun.ov.me", 40000); time.sleep(3); after = cl.evaluate(PROF)
    if back: check(after['xp'] - before['xp'] < 30 and after['kills'] == before['kills'], f"a guest who reloads and comes back isn't paid again ({before['xp']} → {after['xp']})")
    else: check(after['xp'] == before['xp'], 'the record outlives a reload (this link has no rejoin button on this screen)')
    host.evaluate("() => window.__overrun.ov.end('survivors')")
    check(bool(until(host, "document.querySelector('#ov-screen .es-xp') && !document.getElementById('ov-replay')", 15000)), 'the host gets the end screen with its XP')
    if back: check(bool(until(cl, "document.querySelector('#ov-screen .es-xp')", 15000)), 'and so does the guest'); check(until(cl, f"{PROF}.matches === 1") is True, 'the match counts once')
    check(not errors, 'no page errors ' + ' | '.join(errors[:3]))
    for b in procs: b.close()
print(f'{"FAILED" if fails else "passed"}: {len(fails)} fail(s)'); os._exit(1 if fails else 0)
