"""t216 Beebox: bees keep coming out with no enemy near, wait inside its radius and swarm the first ones who come.
Usage: npm run build && python tests/e2e_beebox.py [map] [first] [coop]   (DIST=<folder> to test another build, SHOTS=<prefix> to keep pictures)"""
import os, sys, time
HERE = os.path.dirname(os.path.abspath(__file__)); PARTS = sys.argv[1:] or ['map', 'first', 'coop']; PIC = os.environ.get('SHOTS')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
from playwright.sync_api import sync_playwright
sys.argv = [sys.argv[0]]
exec(compile(open(os.path.join(HERE, 'e2e_mp.py')).read().split('\ndef coop(')[0].replace("os.path.join(ROOT, 'dist')", "os.environ.get('DIST') or os.path.join(ROOT, 'dist')"), 'e2e_mp_helpers', 'exec'))  # local relay + server, check(), until(), lobby()

PLACE = """(id) => { const T = __game, g = T.g; T.addCredits(1e5); const q0 = g.paths[0], mid = q0.at(q0.length * .5);
    const cl = T.freeCells().map(([c, r]) => { const q = g.grid.cellCenter(c, r); return [c, r, Math.abs(Math.hypot(q.x - mid.x, q.y - mid.y) - 110)]; }).sort((a, b) => a[2] - b[2]);
    for (const c of cl.slice(0, 600)) if (T.placeTower(id, c[0], c[1])) return g.towers.length - 1; return -1; }"""
HIVE = """() => { const g = (window.__possess?.cur?.g) ?? __game.g, t = g.towers.find((o) => o.data.id === 'langstrom_beebox'); if (!t) return null; const R = t.range(t.t.combat.range), bees = g.projectiles.filter((p) => p.alive && p.o.kind === 'bee'), w = bees.filter((p) => p.waiting);
    const d = w.map((p) => Math.hypot(p.x - t.x, p.y - t.y)); return { wait: w.length, all: bees.length, far: Math.round(Math.max(0, ...d)), near: Math.round(Math.min(1e9, ...d)), R: Math.round(R), tier: t.tier, time: +g.time.toFixed(1), enemies: g.enemies.length }; }"""
FR = "const fr = (n) => new Promise((r) => { let k = 0; const f = () => (++k >= n ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); });"

with sync_playwright() as p:
    GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
    def page(b, w=900, h=560):
        pg = b.new_context(viewport={'width': w, 'height': h}).new_page(); pg.add_init_script("localStorage.setItem('bof.tutorialDone','1')"); pg.on('pageerror', lambda e: errors.append(str(e))); return pg
    if 'map' in PARTS:
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=GL); pg = page(b); J = lambda js, *a: pg.evaluate(js, *a)
        pg.goto(BASE + '?fpq=low'); pg.wait_for_selector('#menu-defense:not([disabled])'); pg.click('#menu-defense'); pg.click('#times [data-time=day]'); pg.click('#maps [data-map=tropical]'); until(pg, '!!window.__game?.g')
        check(J(PLACE, 'langstrom_beebox') >= 0, 'beebox placed next to the lane'); J('() => { __game.g.speed = 4; }')
        base = J('async () => { ' + FR + ' let m = 0; for (let i = 0; i < 12; i++) { await fr(1); m = Math.max(m, __game.glows()); } return m; }') # the map's own sparks
        until(pg, f"({HIVE})().wait >= 5", 20000); a = J(HIVE); check(a['wait'] >= 5 and a['enemies'] == 0, f'with nobody around the bees keep coming: {a}')
        until(pg, f"({HIVE})().wait >= 10", 30000); t0 = J(HIVE)['time']; until(pg, f"({HIVE})().time > {t0} + 6", 20000); a = J(HIVE)
        check(a['wait'] == 10 and a['all'] == 10, f'the cloud stops at 10 for a single hive and nobody tires out: {a}'); check(a['far'] < a['R'] and a['near'] > 5, f'they all wait inside its radius ({a["near"]}–{a["far"]} of {a["R"]} px)')
        if PIC: pg.screenshot(path=PIC + '_wait2d.png')
        n = J('__game.glows()'); check(n <= base + 1, f'waiting bees leave no trail on the map ({n} glowing particles, {base} without bees)')
        r = J("""async () => { """ + FR + """ const g = __game.g, t = g.towers[0], R = t.range(t.t.combat.range), id = __game.enemyIds().find((e) => !e.flying && !e.boss && e.hp >= 3).id; g.speed = 1;
            const es = []; for (let i = 0; i < 5; i++) { const u = __game.spawn(id, 0, .5 - i * .01, 12); es.push(g.enemies.find((e) => (e.uid ?? 0) === (u?.uid ?? u) ) ?? g.enemies[g.enemies.length - 1]); }
            const hp = es.map((e) => e.hp), n = g.stats.projHits; let most = 0, trail = 0, on = new Set(), t0 = g.time; for (let i = 0; i < 400 && g.time < t0 + 1.2; i++) { await fr(1); const go = g.projectiles.filter((q) => q.alive && q.o.kind === 'bee' && !q.waiting && q.o.homing?.alive); most = Math.max(most, go.length); if (g.stats.projHits === n) trail = Math.max(trail, __game.glows()); go.forEach((q) => on.add(q.o.homing)); }
            window.__es = es; return { hp, most, trail, on: on.size, dt: +(g.time - t0).toFixed(2) }; }""")
        if PIC: pg.screenshot(path=PIC + '_swarm2d.png')
        check(r['most'] >= 8, f'the first ones to come get the whole cloud at once: {r}'); check(r['trail'] <= base + 1, f"nor do the ones that attack ({r['trail']})"); check(r['on'] >= 2, f'spread over {r["on"]} of them')
        J('() => { __game.g.speed = 3; }'); until(pg, 'window.__es.every((e) => !e.alive || e.hp < e.maxHp)', 15000); h = J('() => window.__es.map((e) => [e.alive, +e.hp.toFixed(1), e.maxHp])'); check(sum(1 for e in h if not e[0] or e[1] < e[2]) >= 3, f'and they get stung: {h}')
        J('() => { for (const e of __game.g.enemies) e.alive = false; }'); until(pg, f"({HIVE})().wait >= 10", 30000); a = J(HIVE); check(a['wait'] == 10, f'with them gone the cloud fills up again: {a}')
        J('() => { const g = __game.g; g.upgradeTower ? g.upgradeTower(g.towers[0]) : g.towers[0].upgrade(g); }'); until(pg, f"({HIVE})().wait >= 16", 30000); a = J(HIVE); check(a['tier'] == 1 and a['wait'] == 16, f'two hives hold 16: {a}')
        J('() => { const g = __game.g; g.sellTower(g.towers[0]); window.__t = g.time; }'); until(pg, '__game.g.time > window.__t + 4', 15000); n = J("() => __game.g.projectiles.filter((q) => q.alive && q.o.kind === 'bee').length"); check(n == 0, f'sold: its bees leave too ({n} left)'); b.close()
    if 'first' in PARTS:
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=GL); pg = page(b, 640, 400); J = lambda js, *a: pg.evaluate(js, *a)
        pg.goto(BASE + '?fpq=low'); pg.wait_for_selector('#menu-defense:not([disabled])'); pg.click('#menu-defense'); pg.click('#times [data-time=day]'); pg.click('#maps [data-map=tropical]'); until(pg, '!!window.__game?.g')
        i = J(PLACE, 'langstrom_beebox'); J('(i) => { __game.selectTower(i); __game.g.speed = 4; }', i); until(pg, f"({HIVE})().wait >= 10", 30000); pg.keyboard.press('e'); until(pg, 'window.__possess?.cur?.worldReady && __possess.cur.bodyOf', 60000)
        r = J("""async () => { """ + FR + """ const c = __possess.cur, g = c.g, S = g.map.mpp, t = c.obj; await fr(12); const ps = g.projectiles.filter((q) => q.waiting), up = ps.map((q) => { const a = c.shotFx.at(q); return a ? +(a.y - c.shotWorld.h(q.x, q.y)).toFixed(2) : null; });
            return { drawn: c.beeBodyMesh.count, wait: ps.length, low: Math.min(...up), high: Math.max(...up) }; }""")
        check(r['wait'] >= 10 and r['drawn'] >= 10, f'in first person you see them all hovering: {r}'); check(r['low'] > 0.3 and r['high'] < 6, f'at {r["low"]}–{r["high"]} m over the ground')
        # yours to aim: the cloud holds with a bug in reach until you hit it, then all of it goes for that one
        r = J("""async () => { """ + FR + """ const c = __possess.cur, g = c.g, S = g.map.mpp, t = c.obj, id = __game.enemyIds().find((e) => !e.flying && !e.boss && e.hp >= 3).id; g.speed = 1; const was = new Set(g.enemies); __game.spawn(id, 0, .5, 40); const e = g.enemies.find((x) => !was.has(x)); e.stunT = 60;
            const wait = () => g.projectiles.filter((q) => q.waiting).length, until = async (s, f) => { const t0 = g.time; while (g.time < t0 + s && !f()) { e.stunT = 60; await fr(1); } };
            const put = () => { e.x = t.x - Math.sin(c.yaw) * 10 / S; e.y = t.y - Math.cos(c.yaw) * 10 / S; e.stunT = 60; }; put();
            const aim = async () => { for (let i = 0; i < 3; i++) { await fr(3); const v = c.camera.position.clone().set(e.x * S, c.ey(e), e.y * S).project(c.camera), k = Math.tan(c.camera.fov * Math.PI / 360); c.yaw -= Math.atan(v.x * k * c.camera.aspect); c.pitch += Math.atan(v.y * k); } await fr(3); };
            await aim(); await until(2.5, () => 0); const held = wait(), hp0 = e.hp, d = Math.hypot(e.x - t.x, e.y - t.y) * S; let go = 0; c.firing = true;
            await until(4, () => { go = Math.max(go, g.projectiles.filter((q) => !q.waiting && q.o.kind === 'bee' && q.o.homing === e).length); return go >= 8; }); c.firing = false; await until(4, () => !e.alive || e.hp < hp0 - 40);
            return { d: +d.toFixed(1), held, untouched: hp0 === e.maxHp, go, hp: [+e.hp.toFixed(0), e.maxHp] }; }""")
        check(r['held'] >= 10 and r['untouched'], f'possessed: the cloud waits for your shot, even with a bug {r["d"]} m away: {r}'); check(r['go'] >= 8 and r['hp'][0] < r['hp'][1], f'your shot sends all of it: {r["go"]} bees, {r["hp"]} left')
        if PIC: J("() => { __possess.cur.pitch = -0.05; }"); time.sleep(1); pg.screenshot(path=PIC + '_wait3d.png')
        b.close()
    if 'coop' in PARTS:
        b = p.chromium.launch(executable_path=CHROME, headless=True, args=GL); B2[0] = p.chromium.launch(executable_path=CHROME, headless=True, args=GL); r = lobby(b, 'coop', 'coop')
        if r:
            hc, host, cc, cli = r; check(host.evaluate(PLACE, 'langstrom_beebox') >= 0, 'host placed a beebox'); until(cli, "__game.g.towers.length > 0", 15000)
            until(host, f"({HIVE})().wait >= 6", 40000); until(cli, f"({HIVE})()?.wait >= 6", 40000); a, c = host.evaluate(HIVE), cli.evaluate(HIVE); check(a['wait'] >= 6 and c and c['wait'] >= 6, f'both players see the cloud (host {a}, guest {c})')
        b.close()
    errs = [e for e in errors if 'peerjs' not in e.lower()]; check(not errs, f'no page errors {errs[:3]}')
    print('RESULT:', 'FAIL (%d)' % len(fails) if fails else 'ALL OK'); sys.exit(1 if fails else 0)
