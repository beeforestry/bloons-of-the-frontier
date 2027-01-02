"""First-open launcher routes, save preservation and actual game entry (no real online rooms)."""
import argparse, functools, http.server, json, os, pathlib, threading, time
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--url')
parser.add_argument('--shots', type=pathlib.Path)
args = parser.parse_args()
if not args.url:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *_): pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=__import__('os').environ.get('DIST') or root/'dist'))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f'http://127.0.0.1:{server.server_port}/'
else:
    url = args.url.rstrip('/') + '/'

def check(condition, label):
    assert condition, label
    print('PASS', label, flush=True)

def shot(pg, name):
    if args.shots:
        args.shots.mkdir(parents=True, exist_ok=True)
        pg.screenshot(path=args.shots/(name+'.png'))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True,
        args=['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for w,h in [(1440,900),(360,780),(780,360)]:
        ctx=browser.new_context(viewport={'width':w,'height':h}, has_touch=w<800)
        pg=ctx.new_page(); errors=[]; pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(url); pg.wait_for_function('window.__lobby')
        pg.wait_for_function("Array.from(document.querySelectorAll('.launcher-art img')).every(i => i.complete && i.naturalWidth > 0)")
        check(pg.is_visible('#menu-defense') and pg.is_visible('#menu-survival'), f'{w} launcher exposes two modes')
        check(not pg.is_visible('#maps') and not pg.is_visible('#mp-panel'), f'{w} setup hidden on first visit')
        check(pg.evaluate("document.querySelector('#layout').inert"), f'{w} game HUD not interactive during launcher')
        check(pg.evaluate("document.querySelector('#menu').scrollWidth <= innerWidth"), f'{w} no horizontal overflow')
        shot(pg, f'launcher-{w}')
        pg.click('#menu-defense')
        check(pg.is_visible('#diffs') and pg.locator('.map-pick').count()==2, f'{w} solo defense setup')
        pg.click('[data-diff=hard]')
        pg.click('[data-mode=coop]')
        check(pg.is_visible('#mp-host') and not pg.is_visible('#ov-solo'), f'{w} co-op separate from survival')
        pg.click('[data-mode=versus]')
        check('Versus' in pg.inner_text('#mp-host'), f'{w} versus setup')
        pg.click('[data-mode=solo]')
        check(pg.locator('.diff-pick.on').get_attribute('data-diff') == 'hard', f'{w} difficulty retained')
        shot(pg, f'defense-{w}')
        pg.click('#menu-back')
        pg.click('#menu-survival')
        check(all(pg.is_visible('#'+i) for i in ('ov-solo','mp-host')) and not pg.query_selector('#ov-hive, #ov-rounds'), f'{w} one survival game, alone or online')
        check(not pg.is_visible('#diffs') and not pg.is_visible('#modes'), f'{w} TD controls hidden')
        check(pg.locator('#ov-map option').count() == 2, f'{w} survival map choices preserved')
        shot(pg, f'survival-{w}')
        pg.keyboard.press('Escape')
        check(pg.is_visible('#menu-survival') and not pg.is_visible('#ov-solo'), f'{w} Escape returns home')
        # A valid, fictional save should remain on the launcher across mode switching.
        maps=json.loads((root/'src/data/maps.generated.json').read_text())
        m=next(x for x in maps if x['id']=='morro')
        save=dict(v=2,at=int(time.time()*1000),map='morro',mapW=m['width'],mapH=m['height'],diff='medium',wave=3,freeplay=False,credits=400,scrap=0,energy=0,hq=100,unitTiers={},armory=[],towers=[],buildings=[],squads=[])
        pg.evaluate("(s)=>localStorage.setItem('bof.save',JSON.stringify(s))",save)
        pg.reload(); pg.wait_for_selector('#btn-continue')
        pg.click('#menu-survival'); pg.click('#menu-back')
        check(pg.is_visible('#btn-continue') and pg.evaluate("JSON.parse(localStorage.getItem('bof.save')).wave")==3, f'{w} saved match preserved')
        pg.once('dialog',lambda d:d.dismiss()); pg.click('#btn-discard')
        check(pg.is_visible('#btn-continue'), f'{w} cancel discard keeps save')
        if w==1440:
            pg.click('#btn-continue')
            pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
            check(pg.evaluate('window.__game.g.waves.index')==3, 'Continue restores saved wave')
            pg.click('#btn-pause'); pg.wait_for_selector('#pm-menu'); pg.click('#pm-menu')
            pg.wait_for_selector('#menu-defense'); check(pg.is_visible('#menu-survival'), 'pause returns to launcher')
        check(not errors, f'{w} no uncaught JS errors: {errors}')
        ctx.close()
    for button, mode in [('#menu-defense','solo'),('#ov-solo','overrun')]:
        pg=browser.new_page(viewport={'width':1100,'height':800})
        pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg.goto(url); pg.wait_for_function('window.__lobby')
        if mode=='solo':
            pg.click(button); pg.click('.map-pick[data-map=morro]')
        else:
            pg.click('#menu-survival'); pg.select_option('#ov-map','morro'); pg.click(button)
        pg.wait_for_function("window.__game && window.__game.g", timeout=60000)
        check(pg.evaluate('window.__game.g.mode')==mode, f'{button} starts {mode}')
        check(pg.evaluate('window.__game.g.map.id')=='morro', f'{button} loads selected map')
        if mode=='overrun':
            pg.wait_for_selector('#ov-screen:not([hidden])', timeout=20000)
            check(pg.is_visible('#ov-screen'), f'{button} reaches class selection')
            variant = pg.evaluate('({breakwater: !!window.__overrun.ov.rounds, hive: window.__overrun.ov.hiveRounds})')
            check(variant == dict(breakwater=False, hive=False), f'{button} correct survival variant: {variant}')
        pg.close()
    pg=browser.new_page(); pg.goto(url+'?mission=last-signal&map=tropical')  # t302: links to the old mission open Overrun
    pg.wait_for_function('window.__overrun && window.__game.g',timeout=60000)
    check(pg.evaluate("!__overrun.ov.rounds && __overrun.ov.endless && __game.g.map.id == 'tropical'"), 'an old mission link opens Overrun on its map'); pg.close()
    pg=browser.new_page(); pg.goto(url+'?map=tropical')
    pg.wait_for_function('window.__game && window.__game.g',timeout=60000)
    check(pg.evaluate("window.__game.g.map.id")=='tropical', 'legacy direct map URL works')
    browser.close()
