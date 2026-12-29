"""GMMG-47: survival tactical map on landscape phones.
The map canvas was 0 px wide on landscape phones (the map was never shown, so no tower could be placed), the centred
"Back to first person" button covered the supply-drop / nest chips and sat over the unit, and the hint only spoke of a mouse.
Checks phone landscape (touch), small landscape, portrait-size desktop and desktop: map visible, touch / mouse placement,
input-aware hint, back button clear of the HUD.
Usage: python tests/e2e_gmmg47_place.py [--url URL]
"""
import argparse, functools, http.server, os, socketserver, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); args = ap.parse_args()
if args.url: URL = args.url.rstrip('/') + '/'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            rel = path.split('?')[0]
            pre = '/bloons-of-the-frontier'
            if rel.startswith(pre): rel = rel[len(pre):]
            return os.path.join(os.environ.get('DIST') or os.path.join(ROOT, 'dist'), rel.lstrip('/'))
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), Q)
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/'
fails = []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)

SPOTS = """() => { const g = window.__game.g, u = window.__overrun.ov.me.unit, out = []; for (let r = 60; r < 900; r += 20) for (let a = 0; a < 6.28; a += 0.3) { const x = u.x + Math.cos(a) * r, y = u.y + Math.sin(a) * r; if (g.placementSpot('dart_monkey', { x, y })) { const sc = window.__overrun.toScreen(x, y); const el = document.elementFromPoint(sc.x, sc.y); out.push({ sx: sc.x, sy: sc.y, el: el ? (el.id || el.className) : null }); } } return out; }"""
OVERLAP = """() => { const b = document.getElementById('ov-fp').getBoundingClientRect(); const out = []; for (const sel of ['#ov-hud', '#ov-event', '#ov-banner', '#ov-safe', '#ov-feed', '#ov-leave', '#ov-shop', '#ov-round', '#ov-boss']) { const el = document.querySelector(sel); if (!el || el.hidden || el.closest('[hidden]')) continue; const cs = getComputedStyle(el); if (+cs.opacity < 0.05) continue; const r = el.getBoundingClientRect(); if (r.width < 2) continue; if (Math.min(b.right, r.right) - Math.max(b.left, r.left) > 0 && Math.min(b.bottom, r.bottom) - Math.max(b.top, r.top) > 0) out.push(sel); } return out; }"""
RUNS = [('phone landscape', 844, 390, True), ('small landscape', 740, 360, True), ('desktop', 1280, 720, False)]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for name, w, h, mob in RUNS:
        print('==', name, flush=True)
        ctx = b.new_context(viewport={'width': w, 'height': h}, has_touch=mob, is_mobile=mob)
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg = ctx.new_page(); pg.set_default_timeout(90000)
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(URL + 'index.html?fpq=low')
        pg.click('#menu-survival'); pg.select_option('#ov-map', 'morro'); pg.select_option('#ov-bots', '1'); pg.click('#ov-solo')
        pg.wait_for_selector('.ov-pick[data-cls="odst"]'); pg.click('.ov-pick[data-cls="odst"]')
        pg.wait_for_function("() => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone && window.__overrun.inFP(); }", timeout=120000)
        pg.evaluate("() => { const T = window.__overrun; T.noSpawn(true); T.killMobs(); T.addPoints(1500); const ov = T.ov, u = ov.me.unit; ov.drop = { x: u.x + 300, y: u.y, t: 37 }; }")
        if mob: pg.tap('#ps-exit')
        else: pg.keyboard.press('e')
        pg.wait_for_selector('#ov-shop:not([hidden])', timeout=20000); pg.wait_for_timeout(3500)
        st = pg.evaluate("() => { const s = document.getElementById('stage').getBoundingClientRect(); return [s.left, s.width, s.height]; }")
        check(st[1] > w * 0.9 and st[0] < 2, f'{name}: the tactical map fills the screen (stage left {st[0]:.0f}, width {st[1]:.0f} of {w})')
        check(pg.evaluate("() => { const c = document.getElementById('game'); const r = c.getBoundingClientRect(); const e = document.elementFromPoint(r.left + r.width / 2, r.top + 70); return !!e && (e.id === 'game' || !document.getElementById('ov-shop').contains(e)); }"), f'{name}: the map can be touched above the shop')
        ov = pg.evaluate(OVERLAP)
        check(not ov, f'{name}: "Back to first person" covers no HUD ({ov})')
        card = pg.locator('.ov-buy[data-id="dart_monkey"]')
        if mob: card.scroll_into_view_if_needed(); card.tap()
        else: card.click()
        pg.wait_for_timeout(1200)
        hint = pg.inner_text('.ov-shop-hint')
        if mob: check(hint.startswith('Tap'), f'{name}: touch hint "{hint}"')
        else: check(hint.startswith('Click'), f'{name}: mouse hint "{hint}"')
        spots = pg.evaluate(SPOTS); ok = [s for s in spots if s['el'] == 'game']
        check(len(ok) > 0, f'{name}: spots near the unit are on the map and not covered ({len(ok)} of {len(spots)})')
        if ok:
            s = ok[len(ok) // 2]
            if mob: pg.touchscreen.tap(s['sx'], s['sy'])
            else: pg.mouse.click(s['sx'], s['sy'])
            pg.wait_for_timeout(1200)
        tw = pg.evaluate("() => window.__game.g.towers.filter(t => t.owner === 0).map(t => t.data.id)")
        check(tw == ['dart_monkey'], f'{name}: tower placed from the tactical map ({tw}); still in tactical view: {not pg.evaluate("() => window.__overrun.inFP()")}')
        check(not pg.evaluate("() => window.__overrun.inFP()"), f'{name}: placing did not send the player back to first person')
        check(not errs, f'{name}: no page errors {errs[:2]}')
        ctx.close()
    b.close()
print(f'\n{len(fails)} failed'); raise SystemExit(1 if fails else 0)
