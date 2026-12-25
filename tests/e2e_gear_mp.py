"""t224: a guest changes character at the gear station; the host decides, both screens agree.
Usage: DIST=<plain build> python3 tests/e2e_gear_mp.py"""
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
    host.select_option('#set-bots', '0'); host.select_option('#set-match', '-1')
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
    # t224: the guest changes at the gear station; the host decides and both see it
    st = "window.__overrun.ov.stations.find((s) => s.id === 'gear')"
    host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); }")
    a, b = host.evaluate(f"(() => {{ const s = {st}; return [s.x, s.y]; }})()"), until(cl, f"(() => {{ const s = {st}; return s && [s.x, s.y]; }})()")
    check(bool(b) and abs(a[0] - b[0]) < 1 and abs(a[1] - b[1]) < 1, f'the station stands at the same place on both screens {a} {b}')
    cid = 1
    refused = cl.evaluate("window.__overrun.ov.gearWhy(window.__overrun.ov.me)"); print('    from the start:', refused or 'in reach')
    host.evaluate("(() => { const o = window.__overrun.ov, s = o.stations.find((x) => x.id === 'gear'), u = o.player(%d).unit; u.x = s.x + o.px(1.5); u.y = s.y; u.health.hp = u.health.max * 0.5; })()" % cid)
    check(bool(until(cl, "window.__overrun.ov.myStation()?.id === 'gear'")), 'the guest walks up to it')
    cl.keyboard.press('f'); check(bool(until(cl, "!document.getElementById('gr-menu').hidden")), 'the menu opens for the guest')
    uid = host.evaluate("window.__overrun.ov.player(%d).unit.uid" % cid)
    cl.keyboard.press('2')
    check(bool(until(host, "window.__overrun.ov.player(%d).unit.data.id === 'odst'" % cid)), 'the host makes him a Drop Trooper')
    check(host.evaluate("window.__overrun.ov.player(%d).unit.uid" % cid) == uid, 'the same body')
    check(bool(until(cl, "window.__overrun.ov.me.unit.data.id === 'odst' && window.__overrun.ov.me.cls === 'odst' && !!window.__possess.cur && !window.__possess.cur.melee.on")), 'the guest holds a gun now, still in first person')
    check(bool(until(cl, "window.__overrun.ov.me.fp.join() === 'fasthands,sprintboost'")), 'with the perks of his new character')
    cl.keyboard.press('f'); until(cl, "!document.getElementById('gr-menu').hidden"); cl.keyboard.press('4')
    check(bool(until(cl, "window.__overrun.ov.me.unit.data.id === 'knight' && window.__possess.cur.melee.knight && window.__possess.cur.melee.on")), 'and back to the Knight, sword in hand')
    check(host.evaluate("window.__overrun.ov.action(%d, 'gear', { id: 'spartan' })" % cid) == '' and bool(until(cl, "window.__overrun.ov.me.unit.data.id === 'spartan'")), 'and a Spartan')
    print('errors', errors[:4]); check(not errors, 'no page errors')
    for b in procs: b.close()
print('FAILS', len(fails), fails); sys.exit(1 if fails else 0)
