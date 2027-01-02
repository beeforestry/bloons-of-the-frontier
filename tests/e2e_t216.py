"""t216 Towers from behind, flashlights at night, thin health bars on the 2D map.
Usage: npm run build && python tests/e2e_t216.py [dart] [sniper] [lamp] [phone] [guest] [bars]   (DIST=<folder> to test another build)"""
import os, sys, time, io
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from playwright.sync_api import sync_playwright
from PIL import Image, ImageStat
import mp_relay
RELAY, BASE = mp_relay.serve()
PARTS = sys.argv[1:] or ['dart', 'sniper', 'lamp', 'phone', 'guest', 'bars']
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
def light(pg, clip): return sum(ImageStat.Stat(Image.open(io.BytesIO(pg.screenshot(clip=clip))).convert('RGB')).mean) / 3
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
FR = """const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });
    const until = async (g, s, f) => { const t = g.time, w = performance.now(); while (!f?.() && g.time - t < s && performance.now() - w < 40000) await fr(1); };""" # until: at most s seconds of game time, whatever the frame rate
# puts the middle of the picture on __foe, the way a player does by eye
AIM = """const aim = async () => { const c = __possess.cur, e = __foe, S = c.g.map.mpp; for (let i = 0; i < 3; i++) { await fr(3); const v = c.camera.position.clone().set(e.x * S, c.ey(e), e.y * S).project(c.camera), t = Math.tan(c.camera.fov * Math.PI / 360); c.yaw -= Math.atan(v.x * t * c.camera.aspect); c.pitch += Math.atan(v.y * t); } await fr(3); };"""
with sync_playwright() as p:
    def launch(w=640, h=400, touch=False):
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        c = b.new_context(viewport={'width': w, 'height': h}, has_touch=touch, is_mobile=touch)
        c.add_init_script(f"localStorage.setItem('bof.tutorialDone','1');localStorage.setItem('bof.relay','{RELAY}');localStorage.setItem('bof.relayBatch','1')")
        pg = c.new_page(); pg.on('pageerror', lambda e: errors.append(str(e))); return b, pg
    def menu(pg, which, qs=''): pg.goto(BASE + qs); pg.wait_for_selector(f'#menu-{which}:not([disabled])'); pg.click(f'#menu-{which}')
    def defense(pg, t='day', m='tropical'):
        menu(pg, 'defense', '?fpq=low'); pg.click(f'#times [data-time={t}]'); pg.click(f'#maps [data-map={m}]'); until(pg, "!!window.__game?.g")
    PLACE = """(id) => { const T = __game, g = T.g; T.addCredits(1e6); const L = T.pathPoint(0, .5), cs = g.map.grid.cell ?? g.map.grid.size ?? g.grid.cell;
        const cl = T.freeCells().map(([c, r]) => [c, r, Math.abs(Math.hypot(g.map.grid.originX + (c + .5) * cs - L.x, g.map.grid.originY + (r + .5) * cs - L.y) - 130)]).sort((a, b) => a[2] - b[2]);
        for (const c of cl.slice(0, 600)) if (T.placeTower(id, c[0], c[1])) { const i = g.towers.length - 1; T.selectTower(i); return i; } return -1; }"""
    def survival(pg, t, bots='1', cls='marine', m='tropical'):
        menu(pg, 'survival', '?fpq=low'); pg.select_option('#ov-map', m); pg.select_option('#ov-bots', bots); pg.select_option('#ov-time', t); pg.click('#ov-solo'); pg.click(f'.ov-pick[data-cls={cls}]')
        until(pg, "window.__possess?.cur?.worldReady", 60000); pg.evaluate("() => { __overrun.noSpawn(true); __overrun.noEvents(true); __overrun.killMobs(); }")

    if 'dart' in PARTS or 'sniper' in PARTS:
        b, pg = launch(); defense(pg)
        for tid in [t for t in ('dart_monkey', 'sniper_monkey') if t.split('_')[0] in PARTS]:
            check(pg.evaluate(PLACE, tid) >= 0, f'{tid}: placed'); pg.keyboard.press('e'); until(pg, "window.__possess?.cur?.worldReady && __possess.cur.bodyOf", 60000)
            r = pg.evaluate("""async () => { """ + FR + """ const c = __possess.cur, S = c.g.map.mpp, o = c.obj; await fr(10); const m = c.towerModels.get(o), v = m.root.position.clone(); v.y += c.body.h * .5; const cam = c.camera, d = cam.position.distanceTo(v); v.project(cam);
                const f = [-Math.sin(c.yaw), -Math.cos(c.yaw)], back = (cam.position.x - o.x * S) * f[0] + (cam.position.z - o.y * S) * f[1]; return { shown: m.root.visible, x: +v.x.toFixed(2), y: +v.y.toFixed(2), back: +back.toFixed(1), d: +d.toFixed(1), h: +c.body.h.toFixed(2), gun: c.gun.children.reduce((n, g) => n + g.children.length, 0) }; }""")
            check(r['shown'] and abs(r['x']) < 0.1 and -1 < r['y'] < 0, f"{tid}: you see the tower itself, under the crosshair: {r}")
            check(r['back'] < -2 and r['d'] < 12, f"{tid}: the camera stands {-r['back']} m behind it"); check(r['gun'] == 0, f'{tid}: no gun floats in the view')
            # a stunned bug 9 m ahead (a walking one is put back on its lane every step), and only hits by this tower count: the base has a gun of its own
            s = pg.evaluate("""async () => { """ + FR + AIM + """ const c = __possess.cur, g = c.g, o = c.obj, S = g.map.mpp; __game.spawn(__game.enemyIds().find((e) => !e.flying && !e.boss && e.hp >= 3).id, 0, .5, 100); const e = window.__foe = g.enemies.at(-1), y0 = c.yaw, td = e.takeDamage; await fr(2);
                window.__own = 0; e.takeDamage = function (G, n, type, from, hit) { if (hit?.src === o) window.__own++; return td.apply(this, arguments); }; e.stunT = 1e9; e.x = o.x - Math.sin(y0) * 9 / S; e.y = o.y - Math.cos(y0) * 9 / S;
                const shoot = async (n) => { const s0 = c.shots, h0 = window.__own; c.firing = true; await until(g, 9, () => c.shots - s0 >= n); c.firing = false; const s1 = c.shots - s0; await until(g, 1.5, () => window.__own - h0 >= s1); return [s1, window.__own - h0]; };
                c.aimAt(e.x, e.y, c.ey(e)); await aim(); const on = await shoot(3), f = c.flash.position, dx = f.x - o.x * S, dz = f.z - o.y * S, r = { on, from: +Math.hypot(dx, dz).toFixed(2), up: +(f.y - c.standAt(o.x, o.y)).toFixed(2), ahead: dx * Math.cos(o.aim) + dz * Math.sin(o.aim) > 0, h: +c.body.h.toFixed(2), len: +c.body.len.toFixed(2) };
                c.yaw += .4; await fr(3); r.beside = await shoot(2); return r; }""")
            check(s['on'][0] >= 3 and s['on'][1] == s['on'][0], f"{tid}: what the crosshair is on gets hit, every shot: {s['on']}"); check(s['beside'][0] >= 2 and s['beside'][1] == 0, f"{tid}: aimed beside it, none hits: {s['beside']}")
            check(s['ahead'] and 0 < s['from'] < s['len'] / 2 + 0.3 and 0 < s['up'] < s['h'] + 0.1, f"{tid}: shots leave its own muzzle, {s['from']} m from its middle and {s['up']} m up: {s}")
            if tid == 'sniper_monkey': # with the real right mouse button
                pg.mouse.move(320, 230); pg.mouse.down(button='right')
                z = pg.evaluate("async () => { " + FR + AIM + " const c = __possess.cur, g = c.g, E = document.getElementById('ps-scope'); await until(g, 3, () => c.adsK >= 1 && c.specD < .1); await aim(); const s0 = c.shots, h0 = window.__own; c.firing = true; await until(g, 5, () => c.shots > s0); c.firing = false; await fr(2); return { ads: +c.adsK.toFixed(2), d: +c.specD.toFixed(2), hide: c.hideMe, fov: Math.round(c.camera.fov), glass: !E.hidden, shot: [c.shots - s0, window.__own - h0] }; }")
                pg.mouse.up(button='right'); z['back'] = pg.evaluate("async () => { " + FR + " const c = __possess.cur; await until(c.g, 4, () => c.specD > 3 && !c.hideMe); return [+c.specD.toFixed(1), c.hideMe, Math.round(c.camera.fov)]; }")
                check(z['ads'] > 0.95 and z['d'] < 0.8 and z['hide'] and z['fov'] < 35 and z['glass'], f'right mouse: the scope looks through its eyes: {z}'); check(z['shot'][0] >= 1 and z['shot'][1] == z['shot'][0], f"a shot through the scope hits: {z['shot']}")
                check(z['back'][0] > 3 and not z['back'][1] and z['back'][2] > 60, f"and let go, it comes back out: {z['back']}")
            pg.keyboard.press('e'); check(bool(until(pg, "!window.__possess?.cur")), f'{tid}: back to the map')
            pg.evaluate("() => { for (const e of __game.g.enemies) e.alive = false; for (const t of [...__game.g.towers]) t.alive = false; }") ; time.sleep(0.5)
        b.close()

    if 'lamp' in PARTS:
        b, pg = launch(); survival(pg, 'night'); clip = {'x': 220, 'y': 205, 'width': 100, 'height': 60}
        pg.evaluate("() => { const c = __possess.cur; const f = () => { if (!c.alive) return; c.pitch = -.12; for (const u of c.g.units) if (u !== c.obj && u.possessedBy >= 0) { u.x = c.obj.x + Math.sin(c.yaw) * 160; u.y = c.obj.y + Math.cos(c.yaw) * 160; } requestAnimationFrame(f); }; f(); }"); time.sleep(3)
        st = lambda: pg.evaluate("() => ({ ...__possess.cur.lamps.stats })")
        a, la = st(), light(pg, clip); check(a['on'] and a['power'] > 5, f'at night your flashlight is on from the start: {a}'); check(a['mates'] == 1, "and so is your AI squadmate's")
        pg.keyboard.press('l'); time.sleep(2.5); z, lz = st(), light(pg, clip)
        check(not z['on'] and z['power'] == 0, f'L switches it off: {z}'); check(la > lz * 1.35, f'it really lights the ground ahead ({lz:.0f} -> {la:.0f})')
        r = pg.evaluate("() => { const o = __overrun.ov, u = o.me.unit, m = o.snapshot().ml.find((r) => r[0] === u.uid); return { row: m ?? null, sword: !!u.sword }; }"); check(r['row'] and r['row'][1] == 2 and not r['sword'], f'the others are told it is off, without a sword in your hand: {r}')
        c2 = pg.evaluate("() => { const o = __overrun.ov, bot = o.players.find((p) => p !== o.me).unit, s = o.snapshot(); s.ml = [[bot.uid, 2]]; const man = bot.manual; o.applySnap(s, (id) => o.g.units.find((u) => u.uid === id)); const off = bot.lampOff, sw = !!bot.sword; s.ml = []; o.applySnap(s, (id) => o.g.units.find((u) => u.uid === id)); return { off, sw, back: bot.lampOff }; }")
        check(c2 == {'off': True, 'sw': False, 'back': False}, f'a guest reads it off, and on again: {c2}')
        MATE = "(on) => { const o = __overrun.ov; o.players.find((p) => p !== o.me).unit.manual.lamp = on ? undefined : false; }"
        pg.evaluate(MATE, False); time.sleep(1); m0 = st()['mates']; pg.evaluate(MATE, True); time.sleep(1); check(m0 == 0 and st()['mates'] == 1, "a squadmate's light goes off and on with their own switch")
        pg.keyboard.press('l'); time.sleep(1.5); check(st()['on'], 'L switches it on again'); check(pg.locator('#ps-lamp').count() == 1, 'the key is on the screen')
        # the tactical map: brightness of the ground 8 m in front of the squadmate, with the light on and off
        pg.evaluate("() => { __overrun.noBrains(true); }"); pg.keyboard.press('e'); check(bool(until(pg, "!window.__possess?.cur")), 'out to the tactical map'); time.sleep(1)
        w = pg.evaluate("async () => { " + FR + """ const o = __overrun.ov, u = o.players.find((p) => p !== o.me).unit, m = u.manual, cv = document.getElementById('game'), X = u.x, Y = u.y, S = o.g.map.mpp; let run = true; const f = () => { u.x = X; u.y = Y; m.aim = 0; if (run) requestAnimationFrame(f); }; f();
            const look = async (on, dx) => { m.lamp = on ? undefined : false; __game.camFocus(X + dx / S, Y, 2); await fr(4); const d = cv.getContext('2d').getImageData(cv.width / 2 - 8, cv.height / 2 - 8, 16, 16).data; let s = 0; for (let i = 0; i < d.length; i++) if (i % 4 < 3) s += d[i]; return Math.round(s / 768); };
            const r = { front: [await look(false, 8), await look(true, 8)], back: [await look(false, -8), await look(true, -8)] }; run = false; return r; }""")
        check(w['front'][1] > w['front'][0] * 1.2 and abs(w['back'][1] - w['back'][0]) <= 3, f"on the night map a squadmate's beam lights the ground in front of them, not behind (off, on): {w}"); b.close()
    if 'phone' in PARTS:
        b, pg = launch(844, 390, True); survival(pg, 'night', '0', 'marine', 'morro'); pg.evaluate("() => { __overrun.ov.me.perks = ['ironhide', 'quickhand', 'fleetfoot', 'secondwind']; }"); time.sleep(2) # with every perk chip on the screen
        # everything that is drawn over or under the button, except the full-screen layers
        BOX = """() => { const R = (e) => e.getBoundingClientRect(), L = document.getElementById('ps-tlamp'), t = R(L), hit = [...document.querySelectorAll('body *')].filter((e) => { if (e.contains(L) || L.contains(e) || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
            const r = R(e); return r.width && r.height && !(r.width >= innerWidth && r.height >= innerHeight) && r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top; }).map((e) => e.id || e.className || e.tagName); return { w: t.width, l: t.left, t: t.top, in: t.left >= 0 && t.top >= 0 && t.right <= innerWidth && t.bottom <= innerHeight, hit: [...new Set(hit)] }; }"""
        for w, h in ((667, 375), (1180, 820), (844, 390)):
            pg.set_viewport_size({'width': w, 'height': h}); time.sleep(1); box = pg.evaluate(BOX); check(box['w'] >= 44 and box['in'] and not box['hit'], f'phone {w}x{h}: the flashlight button is big enough and covers nothing: {box}')
        tap = lambda: pg.touchscreen.tap(box['l'] + box['w'] / 2, box['t'] + box['w'] / 2); LIT = "(on) => __possess.cur.lamps.stats.on === on && document.getElementById('ps-tlamp').classList.contains('on') === on"
        tap(); check(bool(until(pg, f"({LIT})(false)", 8000)), 'phone: tapping it switches the light off'); tap(); check(bool(until(pg, f"({LIT})(true)", 8000)), 'phone: and on again'); b.close()
        b, pg = launch(); survival(pg, 'day', '0'); pg.keyboard.press('l'); time.sleep(0.5); check(pg.evaluate("() => { const c = __possess.cur, shown = (id) => !!document.getElementById(id)?.checkVisibility(); return !(c.lamps?.spot.intensity > 0.01) && !shown('ps-lamp') && !shown('ps-tlamp'); }"), 'by day nobody has one lit'); b.close()

    if 'guest' in PARTS: # two real players online: what the guest sees of the host's light
        ARC = "const A = CanvasRenderingContext2D.prototype.arc; window.__arcs = []; CanvasRenderingContext2D.prototype.arc = function (x, y, r, a, b) { if (Math.abs((b - a) - .72) < .001) window.__arcs.push(+((a + b) / 2).toFixed(2)); return A.apply(this, arguments); };"
        b1, host = launch(480, 300); b2, cl = launch(480, 300); cl.context.add_init_script(ARC); FP = "window.__overrun.inFP() && window.__possess.cur?.worldReady"
        menu(host, 'survival', '?fpq=low'); host.click('#mp-host'); until(host, "document.getElementById('room-code')?.textContent"); link = host.evaluate("document.getElementById('room-link').value"); cl.goto(link.replace('?', '?fpq=low&'))
        until(host, "document.querySelectorAll('.lobby-players li:not(.empty)').length === 2"); host.select_option('#set-bots', '0'); host.select_option('#set-time', 'night')
        until(cl, "!!document.getElementById('btn-ready')"); cl.click('#btn-ready'); until(host, "!document.getElementById('btn-mpstart').disabled"); host.click('#btn-mpstart')
        for q in (host, cl): until(q, "!!document.querySelector('.ov-pick[data-cls=marine]')")
        until(cl, "window.__game && __game.mp() && __game.mp().snaps > 3")
        for q in (host, cl): q.click('.ov-pick[data-cls=marine]')
        check(bool(until(host, FP, 60000)) and bool(until(cl, FP, 60000)), 'host and guest are both in first person'); host.evaluate("() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); }")
        host.evaluate("() => { __possess.cur.yaw += 1.5; }"); aim = "__possess.cur.obj.manual.aim"; time.sleep(3); a = host.evaluate(aim); near = lambda x, y: x is not None and abs((x - y + 3.14159) % 6.28318 - 3.14159) < 0.12
        YAW = "() => { const c = __possess.cur, u = c.g.units.find((o) => o.possessedBy === 0); return u ? { aim: u.netAim, body: +(c.yaws.get(u)?.a ?? 9).toFixed(2), mates: c.lamps.stats.mates } : null; }"; v = cl.evaluate(YAW)
        check(v and v['mates'] == 1 and near(v['aim'], a) and near(v['body'], a), f'the host turns on the spot (to {a:.2f}): the guest sees body and beam turn too: {v}')
        cl.keyboard.press('e'); until(cl, "!window.__possess?.cur"); W = "async () => { await new Promise((r) => setTimeout(r, 1500)); window.__arcs.length = 0; await new Promise((r) => setTimeout(r, 1200)); return window.__arcs.slice(-2); }"
        m = cl.evaluate(W); check(any(near(x, host.evaluate(aim)) for x in m), f"and on the guest's night map the host's beam points the same way: {m}")
        host.keyboard.press('l'); time.sleep(2); u0 = cl.evaluate("__game.g.units.find((o) => o.possessedBy === 0)?.lampOff"); m = cl.evaluate(W); check(u0 is True and not any(near(x, a) for x in m), f'the host switches it off: gone for the guest too: {m}'); b1.close(); b2.close()

    if 'bars' in PARTS:
        b, pg = launch(1000, 640); defense(pg, 'day', 'morro'); check(pg.evaluate(PLACE, 'dart_monkey') >= 0, 'a tower on the map')
        # the tower's own bar as it is painted (the base's bar is always there, and wider), in screen px with its dark edge of 1 px
        pg.evaluate("() => { const F = CanvasRenderingContext2D.prototype.fillRect, dpr = devicePixelRatio; CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) { const t = __game.g.towers[0], k = this.getTransform().a / dpr; if (this.fillStyle === 'rgba(8, 10, 14, 0.7)' && t && Math.abs(x + w / 2 - t.x) * k < 2 && Math.abs(y - t.y) < 120) (window.__bars ??= []).push([Math.round(w * k), Math.round(h * k), Math.round((t.y - y - h) * k)]); return F.apply(this, arguments); }; }")
        for z in (0.5, 1, 2):
            n = pg.evaluate("async (z) => { " + FR + " const t = __game.g.towers[0], see = async (k) => { t.health.hp = t.health.max * k; await fr(4); window.__bars = []; await fr(3); return window.__bars; }; __game.camFocus(t.x, t.y, z); return { full: (await see(1)).length, hurt: (await see(.5)).at(-1) ?? null, all: __game.barSeen(true) }; }", z)
            check(n['full'] == 0 and n['hurt'] and n['hurt'][0] <= 42 and n['hurt'][1] <= 5 and n['hurt'][2] > 0, f'zoom {z}: a tower shows a thin bar above its feet, only once hurt [width, height, up]: {n}'); check(n['all']['w'] <= 86 and n['all']['h'] <= 4.01, f"zoom {z}: no bar on the map is thicker: {n['all']}")
        b.close()
check(not errors, f'no page errors {errors[:2]}'); print('FAILED ' + '; '.join(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
