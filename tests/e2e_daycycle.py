"""GMMG-48 day/night cycle: the chosen time is only the start; the clock runs day -> sunset -> night -> dawn -> day
(one turn every 5 min of play), the HUD shows the hour, and spawns lean to mobs by day and bosses at night.
Usage: python tests/e2e_daycycle.py --url URL   (URL = the built game, e.g. http://localhost:PORT/bloons-of-the-frontier/)"""
import argparse, sys, time
from playwright.sync_api import sync_playwright
ap = argparse.ArgumentParser(); ap.add_argument('--url', required=True); a = ap.parse_args()
fails, errors = [], []
def check(ok, msg):
    print(('  ok  ' if ok else '  FAIL ') + msg, flush=True)
    if not ok: fails.append(msg)
def until(pg, js, ms=30000):
    t = time.time()
    while time.time() - t < ms / 1000:
        try:
            if pg.evaluate(js): return True
        except Exception: pass
        time.sleep(0.2)
    return False
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    c = b.new_context(viewport={'width': 1280, 'height': 800}); c.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e)))
    # ---- tower defense, starting at night
    pg.goto(a.url); pg.wait_for_selector('#menu-defense:not([disabled])'); pg.click('#menu-defense')
    pg.click('#times [data-time=night]'); pg.click('#maps [data-map=morro]')
    check(until(pg, "!!window.__game?.g"), 'tower defense started')
    pg.evaluate("() => { const g = __game.g; g.cycleRate = 0; }")
    t0 = pg.evaluate("() => __game.g.time")
    seq = []
    for shift in range(0, 301, 15):
        pg.evaluate(f"() => {{ const g = __game.g; g.cycleShift = {shift} - g.time; }}")
        seq.append(pg.evaluate("() => [Math.round(__game.g.dayMix.u * 1000) / 1000, __game.g.dayMix.phase]"))
    phases = [s[1] for s in seq]
    order = []
    for ph in phases:
        if not order or order[-1] != ph: order.append(ph)
    print('  phases:', ' -> '.join(order))
    check(order[:5] == ['night', 'dawn', 'day', 'sunset', 'night'], 'starting at night, the clock goes night -> dawn -> day -> sunset -> night')
    check(pg.evaluate("() => __game.g.light") == 'night', 'g.light still reports the chosen start (night)')
    # accelerated clock: phases advance on their own
    pg.evaluate("() => { const g = __game.g; g.cycleShift = 0; g.cycleRate = 60; }")
    seen = []
    t = time.time()
    while time.time() - t < 12:
        ph = pg.evaluate("() => __game.g.dayMix.phase")
        if not seen or seen[-1] != ph: seen.append(ph)
        if len(seen) >= 5: break
        time.sleep(0.1)
    print('  accelerated:', ' -> '.join(seen))
    check(len(seen) >= 4, 'with an accelerated clock the hour moves through the phases by itself')
    pg.evaluate("() => { __game.g.cycleRate = 0; }")
    time.sleep(0.5)
    hud = pg.evaluate("() => document.getElementById('clock-stat')?.dataset.ph")
    check(hud == pg.evaluate("() => __game.g.dayMix.phase"), f'the HUD clock shows the hour ({hud})')
    # ---- spawn mix in tower defense: same wave, day vs night
    def wave_mix(u_shift_from_start):
        pg.evaluate(f"() => {{ const g = __game.g; g.cycleShift = {u_shift_from_start} * 300 - (g.time * 0) ; }}")
    res = {}
    for label, u in (('day', 0.25), ('night', 0.75)):
        pg.evaluate(f"() => {{ const g = __game.g; g.cycleShift = ({u} - 0.75) * 300 - g.time; }}")
        rows = []
        for w in range(1, 21):
            rows.append(pg.evaluate(f"""() => {{ const g = __game.g; g.waves.index = {w} - 1; g.waves.active = false; g.state = 'playing';
              __game.startWave(); const q = g.waves.testQueue(); g.waves.active = false; g.enemies.length = 0;
              return [q.filter((id) => id.boss).length, q.filter((id) => !id.boss).length]; }}"""))
        res[label] = rows
    for label in res: print('  ', label, 'bosses/mobs per wave:', res[label])
    bd, bn = sum(r[0] for r in res['day']), sum(r[0] for r in res['night'])
    md, mn = sum(r[1] for r in res['day']), sum(r[1] for r in res['night'])
    check(md > mn * 1.3, f'tower defense: more regular mobs by day than at night ({md} vs {mn})')
    check(bn > bd * 1.5, f'tower defense: more bosses at night than by day ({bn} vs {bd})')
    b.close()
print('errors', errors)
print('FAILS', fails)
sys.exit(1 if fails or errors else 0)
