"""t215 Day or night: the pick in tower defense, in survival and in an online room reaches the 2D map, first person, the save and the guest.
Usage: npm run build && python tests/e2e_daynight.py [solo] [fp] [room]   (DIST=<folder> to test another build)"""
import os, sys, time, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat
import mp_relay
RELAY, BASE = mp_relay.serve()
PARTS = sys.argv[1:] or ['solo', 'fp', 'room']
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
def light(pg, clip=None): return sum(ImageStat.Stat(Image.open(io.BytesIO(pg.screenshot(clip=clip))).convert('RGB')).mean) / 3
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
SURV = "(t) => { const s = document.getElementById('ov-time'); s.value = t; s.onchange(); }"
with sync_playwright() as p:
    def launch(w=960, h=600):
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        c = b.new_context(viewport={'width': w, 'height': h})
        c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); return b, pg
    def menu(pg, which, qs=''): pg.goto(BASE + qs); pg.wait_for_selector(f'#menu-{which}:not([disabled])'); pg.click(f'#menu-{which}')

    if 'solo' in PARTS:
        b, pg = launch(); lum = {}
        menu(pg, 'defense')
        check(pg.get_attribute('#times [data-time=day]', 'aria-pressed') == 'true', 'tower defense starts on Day')
        for t in ('morning', 'day', 'sunset', 'night'):   # t250: morning and sunset
            if t != 'morning': menu(pg, 'defense')
            pg.click(f'#times [data-time={t}]'); pg.click('#maps [data-map=morro]')
            check(until(pg, "window.__game?.g.light") == t, f'tower defense, {t}: the match is played by {t}')
            pg.evaluate("() => __game.camFocus(2000, 1500, 0.6)"); time.sleep(1.2); lum[t] = light(pg, {'x': 40, 'y': 120, 'width': 500, 'height': 330})
        check(lum['night'] < lum['sunset'] < lum['day'], f"sunset sits between day and night ({lum['sunset']:.0f})")
        check(lum['night'] < lum['day'] * 0.62, f"the map is darker at night ({lum['day']:.0f} -> {lum['night']:.0f})")
        check(lum['night'] > 14, 'and can still be read')
        fps = pg.evaluate("() => new Promise((r) => { let n = 0; const t = performance.now(); const f = () => { if (++n >= 40) r(40000 / (performance.now() - t)); else requestAnimationFrame(f); }; f(); })")
        print(f'  2D map at night: {fps:.0f} frames/s here')
        check(pg.evaluate("() => { const s = __game.save(); return s.time; }") == 'night', 'the save remembers the night')
        menu(pg, 'defense'); check(pg.get_attribute('#times [data-time=night]', 'aria-pressed') == 'true', 'the menu remembers the last pick')
        pg.click('#menu-back'); pg.click('#btn-continue'); check(until(pg, "window.__game?.g.light") == 'night', 'a continued match is still at night')
        # survival: every game's own light, and the pick over it
        for btn, t, want in (('#ov-solo', '', 'day'), ('#ov-hive', '', 'night'), ('#ov-rounds', '', 'dusk'), ('#ov-hive', 'day', 'day'), ('#ov-solo', 'sunset', 'sunset'), ('#ov-rounds', 'morning', 'morning'), ('#ov-solo', 'night', 'night'), ('#ov-rounds', 'night', 'night')):
            menu(pg, 'survival'); pg.select_option('#ov-map', 'morro'); pg.select_option('#ov-time', t); pg.click(btn)
            check(until(pg, "window.__game?.g.light") == want, f"survival {btn} with '{t or 'mode default'}' on El Morro: {want}")
        menu(pg, 'survival'); check(pg.input_value('#ov-time') == 'night', 'survival remembers its own pick')
        b.close()

    if 'fp' in PARTS:
        b, pg = launch(640, 400)
        for m, t in (('tropical', 'sunset'), ('tropical', 'morning'), ('tropical', 'night'), ('tropical', 'day')):
            menu(pg, 'survival', '?fpq=low'); pg.select_option('#ov-map', m); pg.select_option('#ov-bots', '0'); pg.select_option('#ov-time', t); pg.click('#ov-solo'); pg.click('.ov-pick[data-cls=marine]')
            until(pg, "window.__possess?.cur?.worldReady", 60000); pg.evaluate("() => { __overrun.noSpawn(true); __overrun.killMobs(); }"); time.sleep(3)
            n = pg.evaluate("() => { const c = __possess.cur, s = c.scene; return { night: !!c.night, stars: !!s.getObjectByName('stars')?.visible, lamps: !!s.getObjectByName('lamps') && (c.glow ? c.glow.stats.k > 0.9 : c.baseLamps ? (s.getObjectByName('lamps').material.emissiveIntensity > 0.9) : true), sun: c.sun.color.getHexString(), undead: c.vm.undead ?? 0, amb: 1 }; }"); L = light(pg)
            warm = pg.evaluate("() => { const s = __possess.cur.sun, d = __possess.cur.sunDir; return { warm: s.color.r / Math.max(0.01, s.color.b), high: d.y, east: d.x > 0 }; }")
            if t in ('sunset', 'morning'): check(warm['warm'] > 1.3 and warm['high'] < 0.45 and warm['east'] == (t == 'morning'), f'{t}: a low warm sun, {"east" if warm["east"] else "west"} ({warm})')
            check(n['night'] == (t == 'night') and n['stars'] == n['night'] and n['lamps'] == n['night'], f'first person on {m}, {t}: {n} brightness {L:.0f}')
            lum = {**locals().get('lum', {}), t + 'fp': L}
        check(all(lum[k] > lum['nightfp'] for k in ('sunsetfp', 'morningfp')), f"morning {lum['morningfp']:.0f} and sunset {lum['sunsetfp']:.0f} are daylight")
        check(lum['nightfp'] < lum['dayfp'] * 0.55 and lum['nightfp'] > 12, f"night is dark but playable ({lum['dayfp']:.0f} -> {lum['nightfp']:.0f})")
        b.close()

    if 'room' in PARTS:
        (b1, host), (b2, cl) = launch(), launch()
        menu(host, 'defense'); host.click('.mode-pick[data-mode=coop]'); host.click('#mp-host')
        until(host, "document.getElementById('room-code')?.textContent"); cl.goto(host.evaluate("document.getElementById('room-link').value"))
        check(bool(until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2")), 'a friend joins the room')
        host.select_option('#set-time', 'night'); check(bool(until(cl, "document.getElementById('set-time')?.value === 'night'")), 'the guest sees the host pick the night'); check(cl.is_disabled('#set-time'), '...and cannot change it')
        until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready'); until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
        check(until(host, "window.__game?.g.light") == 'night' and until(cl, "window.__game?.g.light") == 'night', 'both play the same night')
        b1.close(); b2.close()
check(not errors, f'no page errors {errors[:3]}')
print('ALL OK' if not fails else f'FAILS: {len(fails)}\n  - ' + '\n  - '.join(fails)); os._exit(1 if fails else 0)
