"""t234: players' names over their heads (soldier, tower, monster) and "Recently played with" on the friends list.
Usage: DIST=... python tests/e2e_names_mp.py [survival|coop]   (screenshots in $OUT)"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
import mp_relay
RELAY, BASE = mp_relay.serve(); part = sys.argv[1] if len(sys.argv) > 1 else 'survival'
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
TAG = "[...document.querySelectorAll('.ps-tags > div')].filter(e => e.style.visibility === 'visible')"
ONE = f"(() => {{ const e = {TAG}[0]; if (!e) return null; const r = e.getBoundingClientRect(); return {{ n: e.querySelector('b').textContent, foe: e.classList.contains('foe'), x: r.x + r.width / 2, y: r.bottom, o: +e.style.opacity, k: {TAG}.length }}; }})()"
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
    cl.goto(host.evaluate("document.getElementById('room-link').value") + '&fpq=low&phys=0')
    check(bool(until(cl, "document.querySelector('.lobby-players')?.textContent.includes('Ana')")), 'the lobby shows the host by name')
    cl.click('#lobby-name'); cl.keyboard.type('Beto <b>', delay=60)
    check(bool(until(host, "document.querySelector('.lobby-players').textContent.includes('Beto')")), 'a name typed in the lobby reaches the others'); check(cl.evaluate("document.activeElement.id") == 'lobby-name', 'and the box keeps the keyboard while the list redraws')
    cl.screenshot(path=OUT + '/nm_lobby.png')
    if part == 'survival': host.select_option('#set-bots', '1'); host.select_option('#set-match', '3')
    cl.click('#btn-ready'); until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
    if part == 'survival':
        for pg in pages: until(pg, "!!document.querySelector('.ov-pick[data-cls=\"marine\"]')"); pg.click('.ov-pick[data-cls="marine"]')
        check(bool(until(host, 'window.__overrun?.inFP()', 45000)) and bool(until(cl, 'window.__overrun?.inFP()', 45000)), 'both in first person')
        until(host, 'window.__possess.cur.curtainDone', 30000)  # nothing is drawn before
        cl.evaluate("() => { window.__possess.cur.renderer.render = () => {}; }")
        host.evaluate("""() => { const H = window.__overrun, a = H.ov.me.unit, b = H.ov.player(1).unit; H.noSpawn(true); H.setTime(170); for (const e of H.ov.g.enemies) e.hp = 0;
          window.__T = (d) => { const c = window.__possess.cur, p = window.__possess; const o = H.ov.player(1).enemy ?? H.ov.player(1).unit; const m = d / H.ov.S; o.x = a.x + m; o.y = a.y; c.aimAt(o.x, o.y, c.headTop(o) - 0.5); }; }""")
        for _ in range(6): host.evaluate('__T(6)'); time.sleep(0.3)
        t = host.evaluate(ONE); check(bool(t) and t['n'] == 'Beto b' and not t['foe'], f'the teammate has a name over their head: {t}'); check(bool(t) and t['k'] == 1, 'only players: the AI squadmate has none')
        check(bool(t) and abs(t['x'] - 320) < 60 and 40 < t['y'] < 185, 'right over the head'); host.evaluate('() => { window.__I = setInterval(() => __T(6), 30); }'); time.sleep(.5); host.screenshot(path=OUT + '/nm_ally.png'); host.evaluate('clearInterval(__I)')
        check(bool(until(cl, "document.querySelector('.ps-tags b')?.textContent === 'Ana'")), 'the guest sees the host\'s name too')
        host.evaluate("() => { const c = window.__possess.cur; c.space.__b = c.space.blocked; c.space.blocked = () => true; }"); time.sleep(1); t = host.evaluate(ONE); check(bool(t) and t['o'] < 1, 'behind a wall a teammate is faint, still there')
        # the friend falls for good and comes back as a monster
        host.evaluate("""() => { const c = window.__possess.cur, H = window.__overrun, p = H.ov.player(1); c.space.blocked = c.space.__b; p.role = 'turning'; p.unit.health.hp = 0; p.unit.alive = false; p.unit = null; p.respawnT = 0; window.__why = H.ov.action(1, 'turn', { id: 'hunter' }); }""")
        ok = until(host, "window.__overrun.ov.player(1).enemy?.alive", 15000); check(bool(ok), f"they are a monster now ({host.evaluate('window.__why')})")
        if ok:
            for _ in range(6): host.evaluate('__T(7)'); time.sleep(0.3)
            t = host.evaluate(ONE); check(t is None, f'nothing tells a survivor that this bug is a player: {t}'); host.evaluate('() => { window.__I = setInterval(() => { const e = window.__overrun.ov.player(1).enemy; if (e) { e.hp = e.maxHp; __T(7); } }, 30); }'); time.sleep(.5); host.screenshot(path=OUT + '/nm_foe.png'); host.evaluate('clearInterval(__I)')
            host.evaluate("() => { window.__possess.cur.space.blocked = () => true; }"); time.sleep(1); check(host.evaluate(ONE) is None, 'a player on the other side is never shown through a wall')
    else:
        until(host, "window.__game?.mp()?.net === 'host'"); until(cl, 'window.__game?.mp()?.snaps > 3', 60000)
        check(bool(until(cl, "document.body.textContent.includes('Ana ¢')")), 'the team bar uses names')
        host.evaluate("""(() => { const T = __game, g = T.g, p = g.paths[0], q = p.at(p.length * .6);
          for (const c of T.freeCells().map(c => ({c, q: g.grid.cellCenter(c[0], c[1])})).sort((a, b) => Math.hypot(a.q.x-q.x,a.q.y-q.y) - Math.hypot(b.q.x-q.x,b.q.y-q.y))) { if (g.towers.length) break; T.placeTower('dart_monkey', c.c[0], c.c[1]); }
          T.mpDonate(1, 200); })()""")
        for pg, o in ((cl, 1), (host, 0)):
            pg.evaluate("() => { const g = __game.g, p = g.paths[0], q = p.at(p.length * .6); g.deployCd = {}; __game.deploy('marine', q.x, q.y + 30); }")
            until(pg, f"""(() => {{ if (window.__possess?.cur) return true; const i = __game.g.squads.findIndex(s => s.owner === {o} && s.data.id === 'marine' && s.units.some(u => u.alive)); if (i < 0) return false; __game.selectSquad(i);
              (document.querySelector('#sp-possess') ?? document.querySelector('#btn-possess'))?.click(); return false; }})()""", 30000)
        cl.evaluate("() => { if (__possess.cur) __possess.cur.renderer.render = () => {}; }")
        U = "[...__game.g.units].find(u => u.possessedBy === 1)"
        check(bool(until(host, f"!!window.__possess?.cur && !!({U})", 40000)), 'both play a soldier')
        for _ in range(6): host.evaluate(f"(() => {{ const c = __possess.cur, u = {U}; u.x = c.obj.x + 6 / c.g.map.mpp; u.y = c.obj.y; c.aimAt(u.x, u.y, c.headTop(u) - .5); }})()"); time.sleep(.3)
        t = host.evaluate(ONE); check(bool(t) and t['n'] == 'Beto b' and not t['foe'] and t['k'] == 1, f"a teammate's soldier has their name, the other soldiers have none: {t}"); pass
        host.evaluate(f"(() => {{ const t = __game.g.towers[0]; {U}.possessedBy = -1; t.possessedBy = 1; const c = __possess.cur; c.obj.x = t.x - 9 / c.g.map.mpp; c.obj.y = t.y; }})()"); time.sleep(.5)
        for _ in range(4): host.evaluate("(() => { const t = __game.g.towers[0], c = __possess.cur; t.possessedBy = 1; c.aimAt(t.x, t.y, c.headTop(t) - .8); })()"); time.sleep(.3)
        t = host.evaluate(ONE); check(bool(t) and t['n'] == 'Beto b', f'and over the tower they play: {t}'); host.screenshot(path=OUT + '/nm_tower.png')
        host.evaluate("__possess.exit()"); host.set_viewport_size({'width': 1100, 'height': 700}); time.sleep(1.5)
        host.evaluate("(() => { const g = __game.g, t = g.towers[0], u = g.units.find(u => u.squad.owner === 1 && u.alive); __game.focus?.(t.x, t.y, 1.2); setInterval(() => { u.possessedBy = 1; u.x = t.x + 90; u.y = t.y; }, 20); })()"); time.sleep(.6); host.screenshot(path=OUT + '/nm_map.png')
    # afterwards
    if part == 'survival':
        for pg in pages: pg.goto(BASE); pg.wait_for_selector('#menu-friends'); 
        host.click('#menu-friends'); r = until(host, "[...document.querySelectorAll('#fr-list .fr-row')].map(e => e.textContent).join('|')"); check('Beto' in (r or '') and 'Add friend' in r and 'Isla de Cabras' in r, f'recently played with: {r}'); time.sleep(.3); host.screenshot(path=OUT + '/nm_recent.png')
        cl.click('#menu-friends'); UP = "!document.getElementById('fr-list').textContent.includes('Connecting')"; until(cl, UP); until(host, UP); host.click('[data-do=add]'); check(bool(until(cl, "document.querySelector('.fr-row.ask')?.textContent.includes('Ana')")), 'one tap sends the request'); check(cl.evaluate("document.querySelectorAll('[data-do=add]').length") == 0, 'who asked is not listed twice')
        cl.click('[data-do=yes]'); check(bool(until(host, "document.querySelector('.fr-row.on')?.textContent.includes('Beto')")), 'accepted: friends, and online')
    for b in procs: b.close()
check(not errors, f'no page errors {errors[:4]}'); print('FAILS:', len(fails)); raise SystemExit(1 if fails else 0)
