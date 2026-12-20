"""E2E verification & screenshots for the Worm Swarm enemy (3D Verlet + 2D cluster + SAS 4 split + all modes).
Usage: /workspace/.venv-pw/bin/python tests/e2e_worm_swarm.py [--dist DIR | --url URL] [--out DIR]"""
import argparse, functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--url', default='')
ap.add_argument('--dist', default='')
ap.add_argument('--out', default='')
args = ap.parse_args()

OUT = args.out or os.path.join(ROOT, 'screenshots', 't162')
os.makedirs(OUT, exist_ok=True)

if args.url:
    URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            p = path.split('?', 1)[0]
            if p.startswith('/bloons-of-the-frontier/'):
                p = '/' + p[len('/bloons-of-the-frontier/'):]
            return super().translate_path(p)
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(H, directory=args.dist or os.path.join(ROOT, 'dist')))
    httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'

IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', 'poly-decomp')
errors, fails = [], []

def check(cond, msg):
    print(('  ok  ' if cond else '  FAIL ') + msg, flush=True)
    if not cond:
        fails.append(msg)

def attach_err_hooks(pg, tag):
    pg.on('console', lambda m: errors.append(f'[{tag}] ' + m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
    pg.on('pageerror', lambda e: errors.append(f'[{tag}] ' + str(e)))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist', '--no-sandbox',
    ])

    # ---- 1. Map selector check + TD Mode (Desktop 1280x800) ----
    ctx = browser.new_context(viewport={'width': 1280, 'height': 800})
    ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    attach_err_hooks(pg, 'desktop-td')

    resp = pg.goto(URL, timeout=90000)
    check(resp is not None and resp.status == 200, f'HTTP 200 on {URL}')
    pg.click('#menu-defense')
    pg.wait_for_selector('[data-map]', timeout=30000)
    map_ids = pg.evaluate("Array.from(document.querySelectorAll('[data-map]')).filter(e => e.offsetParent !== null).map(e => e.getAttribute('data-map'))")
    check(set(map_ids) == {'morro', 'tropical'}, f'Map selector shows only morro & tropical ({map_ids})')

    sep = '&' if '?' in URL else '?'
    pg.goto(URL + sep + 'map=morro&diff=medium', timeout=90000)
    pg.wait_for_function('window.__game && window.__game.g', timeout=60000)
    pg.wait_for_timeout(1200)

    # Verify worm_swarm exists in enemy data & wave 10
    td_info = pg.evaluate("""() => {
      const H = window.__game, g = H.g;
      const ids = H.enemyIds().map(e => e.id);
      const w10 = g.waves.wave(9);
      const w10HasWorm = !!w10?.groups.some(gr => gr.enemy === 'worm_swarm');
      return { hasWorm: ids.includes('worm_swarm'), w10HasWorm };
    }""")
    check(td_info['hasWorm'], 'worm_swarm registered in ENEMIES')
    check(td_info['w10HasWorm'], 'worm_swarm scheduled in TD wave 10')

    # Spawn a worm_swarm on lane 0, let it crawl along the lane, screenshot 2D TD lane
    lane_res = pg.evaluate("""() => {
      const H = window.__game, g = H.g;
      g.enemies = [];
      const e = g.spawnEnemy('worm_swarm', 180, 0, 0, 1);
      const e2 = g.spawnEnemy('worm_swarm', 250, -8, 0, 1);
      H.focus(e.x + 25, e.y, 1.35);
      return { x: e.x, y: e.y, p0: e.progress, uid: e.uid, uid2: e2.uid };
    }""")
    pg.wait_for_timeout(900)
    p1 = pg.evaluate("window.__game.g.enemies[0]?.progress ?? 0")
    check(p1 > lane_res['p0'], f'TD worm_swarm advances along lane ({lane_res["p0"]:.1f} -> {p1:.1f})')
    pg.screenshot(path=os.path.join(OUT, 'worm_td_lane.png'))

    # Test SAS 4 split on lethal overkill shot + no re-split + wave clear
    split_td = pg.evaluate("""() => {
      const H = window.__game, g = H.g;
      g.enemies = [];
      const parent = g.spawnEnemy('worm_swarm', 220, 0, 0, 1);
      // Single lethal overkill hit (sniper-like 999 dmg) must STILL trigger the split!
      parent.takeDamage(g, 999, 'sharp');
      const liveAfterSplit = g.enemies.filter(e => e.alive);
      const childrenOk = liveAfterSplit.length === 2 && liveAfterSplit.every(c => c.isSplitChild && c.scaleMul < 1 && c.hp > 0);
      // Kill both children -> must NOT split again
      for (const c of liveAfterSplit) c.takeDamage(g, 999, 'sharp');
      const liveAfterKill = g.enemies.filter(e => e.alive).length;
      return { parentDead: !parent.alive, splitCount: liveAfterSplit.length, childrenOk, liveAfterKill };
    }""")
    check(split_td['parentDead'] and split_td['childrenOk'], f'TD overkill hit triggers SAS 4 split into 2 children ({split_td})')
    check(split_td['liveAfterKill'] == 0, f'TD split children die cleanly without re-splitting ({split_td["liveAfterKill"]} left)')
    ctx.close()

    # ---- 2. Survival FPS Mode: Overrun / Breakwater on El Morro (Desktop 1280x800) ----
    ctx2 = browser.new_context(viewport={'width': 1280, 'height': 800})
    ctx2.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg2 = ctx2.new_page()
    attach_err_hooks(pg2, 'desktop-fps')

    pg2.goto(URL, timeout=90000)
    pg2.wait_for_function('window.__lobby', timeout=45000)
    pg2.wait_for_timeout(800)
    # Start Overrun on El Morro via real Lobby UI (daytime for crystal-clear crimson Verlet worm screenshots)
    pg2.click('#menu-survival')
    pg2.wait_for_selector('#ov-solo', timeout=15000)
    pg2.evaluate("const s = document.querySelector('#mp-panel select'); if (s) { s.value = 'morro'; s.dispatchEvent(new Event('change')); }")
    pg2.click('#ov-solo')
    pg2.wait_for_function('window.__overrun && window.__game', timeout=60000)
    pg2.wait_for_timeout(800)
    pg2.evaluate("window.__overrun.pick('marine')")
    pg2.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.vm.kind !== "box"', timeout=90000)
    pg2.wait_for_timeout(2200)

    # Clear random mobs, pause director spawning, spawn a Worm Swarm 5.5m directly in front of player
    spawn_fps = pg2.evaluate("""() => {
      const g = window.__game.g, ov = window.__overrun, P = window.__possess.cur;
      ov.noSpawn(true);
      for (const e of g.enemies) e.alive = false;
      const u = P.obj;
      // Move player onto the flat open El Morro esplanade lawn facing the fort/kites
      ov.teleport(1820, 1520);
      const mpp = g.map.mpp || 0.05;
      const dpx = 7.2 / mpp;
      ov.spawnNear('worm_swarm', 1, dpx);
      const w = g.enemies.filter(e => e.alive && e.data.id === 'worm_swarm')[0];
      w.x = u.x + dpx; w.y = u.y + 10;
      P.aimAt(w.x, w.y, P.ey(w) + 0.15);
      if (P.el.msg) P.el.msg.style.visibility = 'hidden';
      return { mobs: ov.state().mobs, hp: w.hp, maxHp: w.maxHp, wy: P.ey(w), eyeY: P.eye().y };
    }""")
    pg2.wait_for_timeout(1200)
    # Re-aim right onto the writhing worm swarm as it chases closer
    pg2.evaluate("""() => {
      const g = window.__game.g, P = window.__possess.cur;
      const w = g.enemies.find(e => e.alive && e.data.id === 'worm_swarm');
      if (w) P.aimAt(w.x, w.y, P.ey(w));
    }""")
    pg2.wait_for_timeout(200)
    pg2.screenshot(path=os.path.join(OUT, 'worm_fps_swarm.png'))
    check(spawn_fps['mobs'] == 1, f'FPS Overrun spawned 1 Worm Swarm ({spawn_fps})')

    # Now deal heavy damage below 28% HP -> trigger SAS 4 split into 2 sub-swarms!
    split_fps = pg2.evaluate("""() => {
      const g = window.__game.g, ov = window.__overrun, P = window.__possess.cur;
      const w = g.enemies.find(e => e.alive && e.data.id === 'worm_swarm');
      const u = P.obj;
      // Hit from player position so scatter & split burst away naturally
      w.takeDamage(g, w.maxHp * 0.85, 'explosive', { x: u.x, y: u.y });
      const live = g.enemies.filter(e => e.alive && e.data.id === 'worm_swarm');
      const mx = live.reduce((s, e) => s + e.x, 0) / Math.max(1, live.length);
      const my = live.reduce((s, e) => s + e.y, 0) / Math.max(1, live.length);
      P.aimAt(mx, my, live.length ? P.ey(live[0]) : P.eye().y - 1.1);
      return { liveCount: live.length, ovMobs: ov.state().mobs, allChildren: live.every(e => e.isSplitChild) };
    }""")
    pg2.wait_for_timeout(350)
    # Re-aim at midpoint between the two split sub-swarms so both are clearly framed
    pg2.evaluate("""() => {
      const g = window.__game.g, P = window.__possess.cur;
      const live = g.enemies.filter(e => e.alive && e.data.id === 'worm_swarm');
      if (live.length >= 2) {
        const mx = (live[0].x + live[1].x) * 0.5, my = (live[0].y + live[1].y) * 0.5;
        P.aimAt(mx, my, (P.ey(live[0]) + P.ey(live[1])) * 0.5);
      }
    }""")
    pg2.wait_for_timeout(150)
    pg2.screenshot(path=os.path.join(OUT, 'worm_fps_split.png'))
    check(split_fps['liveCount'] == 2 and split_fps['ovMobs'] == 2 and split_fps['allChildren'], f'FPS SAS 4 split -> 2 tracked mobs in Overrun ({split_fps})')

    # Verify killing both split children drops Overrun mobs to 0 cleanly
    after_kill = pg2.evaluate("""() => {
      const g = window.__game.g, ov = window.__overrun;
      for (const e of g.enemies) if (e.alive) e.takeDamage(g, 9999, 'sharp');
      return { liveEnemies: g.enemies.filter(e => e.alive).length };
    }""")
    pg2.wait_for_timeout(250)
    mobs_zero = pg2.evaluate("window.__overrun.state().mobs")
    check(after_kill['liveEnemies'] == 0 and mobs_zero == 0, f'FPS split children killed -> Overrun mobs=0 (no soft-lock)')
    ctx2.close()

    # ---- 3. Mobile check (390x844) ----
    ctx3 = browser.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=2)
    ctx3.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg3 = ctx3.new_page()
    attach_err_hooks(pg3, 'mobile')

    pg3.goto(URL + sep + 'map=morro&diff=medium', timeout=90000)
    pg3.wait_for_function('window.__game && window.__game.g', timeout=60000)
    pg3.wait_for_timeout(1000)
    mob_ok = pg3.evaluate("""() => {
      const g = window.__game.g;
      const e = g.spawnEnemy('worm_swarm', 150, 0, 0, 1);
      e.takeDamage(g, e.maxHp * 0.9, 'sharp');
      return g.enemies.filter(x => x.alive && x.isSplitChild).length;
    }""")
    check(mob_ok == 2, f'Mobile 390x844 worm_swarm spawn + split works ({mob_ok} children)')
    ctx3.close()

    browser.close()

print(f'\nConsole/page errors: {len(errors)}')
for err in errors:
    print('  ERR:', err)
print(f'Failed checks: {len(fails)}')
for f in fails:
    print('  FAIL:', f)

sys.exit(1 if (errors or fails) else 0)
