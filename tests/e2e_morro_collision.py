"""El Morro first-person collision probe (reduced grid): a coarse grid over the map plus dense samples around walls, the gate and
bridge, the sally port, the lighthouse ramp and previously found pockets. Checks that the player cannot step into the inside of a wall,
and that a player left inside a wall or boxed in is moved to a valid standing spot. Walking uses the game's own movement code.
Usage: /workspace/.venv-pw/bin/python tests/e2e_morro_collision.py [--url URL] [--map morro|tropical] [--out FILE] [--report]
  --report  print flagged spots without failing (for a baseline build). Local build must use BASE=/bloons-of-the-frontier/."""
import argparse, functools, http.server, json, os, sys, tempfile, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--map', default='morro'); ap.add_argument('--out', default=''); ap.add_argument('--report', action='store_true')
args = ap.parse_args()
if args.url: URL = args.url
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    tmp = tempfile.mkdtemp(prefix='morro-collision-'); os.symlink(os.path.join(ROOT, 'dist'), os.path.join(tmp, 'bloons-of-the-frontier'))
    httpd = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Q, directory=tmp))
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'
errors = []
JS = r'''
(map) => {
  const c = window.__possess.cur, g = c.g, m = g.map, S = m.mpp, V = c.camera.position.constructor;
  while (c.occl.pending) c.occl.pump(1000);
  window.requestAnimationFrame = () => 0;
  const me = window.__overrun.ov.me.unit, spawn = [me.x, me.y];
  const tier = me.t ? me.t(g) : me.squad.data.tiers[0], speed = tier.stats.speed;
  const up = new V(0, 1, 0);
  const set = (x, y) => { me.x = x; me.y = y; c.level(x, y); };
  const inside = (x, y) => { set(x, y); const h = c.standAt(x, y); const u = c.occl.hit(new V(x * S, h + 1.5, y * S), up, 30, 0); return !!u && !!u.back; };
  const pts = [];
  const add = (x, y) => { if (x > 24 && y > 24 && x < m.width - 24 && y < m.height - 24 && !g.isWaterAt(x, y)) pts.push([x, y]); };
  for (let y = 40; y < m.height - 40; y += 120) for (let x = 40; x < m.width - 40; x += 120) add(x, y); // whole map, 15 m on El Morro
  if (map === 'morro') {
    // gate and bridge, sally port, lighthouse ramp
    for (let x = 2080; x <= 2560; x += 24) for (let y = 1560; y <= 1656; y += 24) add(x, y);
    for (let y = 1860; y <= 1970; y += 16) for (let x = 2480; x <= 2528; x += 16) add(x, y);
    // previously found places inside walls and pockets along the fort walls and cliffs
    const known = [[2016,1672],[2224,1400],[2152,1400],[1920,1872],[2816,1352],[2864,1344],[2928,1376],[3160,1616],[3216,1640],[2736,1192],[2160,1848],[2144,1040],[2080,1864],[3400,1736],[3416,1816],[3376,1880],[2328,800],[2368,824],[2128,904],[2873,2063],[2396,2283],[2726,1634],[2658,1673],[2479,1007],[2200,834],[1848,2032]];
    for (const [x, y] of known) for (let dy = -8; dy <= 8; dy += 8) for (let dx = -8; dx <= 8; dx += 8) add(x + dx, y + dy);
    // lines along the fort walls
    for (let x = 1900; x <= 3400; x += 40) for (const y of [1000, 1400, 1880, 2200]) add(x, y);
  }
  const flags = []; let insideN = 0, traps = 0, entries = 0, stuckN = 0;
  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
  const step = 0.5 / S;
  for (const [x, y] of pts) {
    const bad = inside(x, y);
    if (map === 'morro' && bad) {
      insideN++;
      // can the player step in from a neighbouring good spot?
      let canEnter = [];
      for (const [a, b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]) {
        const L = Math.hypot(a, b), nx = x - a / L * step, ny = y - b / L * step;
        if (inside(nx, ny)) continue;
        set(nx, ny);
        if (g.walkable(x, y, nx, ny) && !c.footBlocked(nx, ny, x, y)) canEnter.push([Math.round(nx), Math.round(ny)]);
      }
      if (canEnter.length) { entries++; flags.push({ k: 'enter_wall', x, y }); }
      // left there, does the game move the player out?
      set(x, y); const r0 = c.rescues;
      if (c.watchInside) for (let i = 0; i < 15; i++) c.watchInside(0.1);
      if (!(c.rescues > r0) || inside(me.x, me.y)) flags.push({ k: 'remain_inside', x, y });
    }
    // pockets without a way out
    set(x, y);
    let free = 0;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, nx = x + Math.cos(a) * step, ny = y + Math.sin(a) * step; if (g.walkable(nx, ny, x, y) && !c.footBlocked(x, y, nx, ny)) free++; }
    if (free === 0) {
      stuckN++;
      set(x, y); const r0 = c.rescues; c.landed = true; c.pushT = 0; c.pushX = x; c.pushY = y;
      const paused = g.paused; g.paused = false;
      for (let i = 0; i < 15; i++) c.watchStuck(0.1, true);
      g.paused = paused;
      if (!(c.rescues > r0)) flags.push({ k: 'boxed_in', x, y });
    }
  }
  // normal walking must still work from the starting point, and the sally port must stay passable
  set(spawn[0], spawn[1]);
  let walked = 0;
  for (let k = 0; k < 4; k++) { set(spawn[0], spawn[1]); const a = k * Math.PI / 2;
    for (let i = 0; i < 30; i++) { const q = c.climbFilter(Math.cos(a), Math.sin(a)); me.manual = { ...(me.manual || {}), mx: q[0], my: q[1], aim: a, fire: false }; me.updateManual(g, 1 / 60, tier, speed); }
    walked = Math.max(walked, Math.hypot(me.x - spawn[0], me.y - spawn[1]) * S); }
  return { samples: pts.length, inside: insideN, boxed: stuckN, walked: +walked.toFixed(2), flags };
}
'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 640, 'height': 360}); ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    sep = '&' if '?' in URL else '?'
    pg.goto(URL + sep + 'fpq=low&phys=0', timeout=90000)
    pg.wait_for_selector('#menu-survival:not([disabled])', timeout=90000); pg.click('#menu-survival'); pg.select_option('#ov-map', args.map); pg.select_option('#ov-bots', '0'); pg.click('#ov-solo'); pg.click('.ov-pick[data-cls="marine"]')
    pg.wait_for_function("() => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone && c.fort && !c.occl.pending; }", timeout=120000)
    pg.wait_for_timeout(1500)
    pg.evaluate("() => { const T = window.__overrun; T.noSpawn && T.noSpawn(true); T.killMobs && T.killMobs(); }")
    t = time.time()
    r = pg.evaluate(JS, args.map)
    from collections import Counter
    print('samples', r['samples'], 'inside walls', r['inside'], 'boxed in', r['boxed'], 'walked from start', r['walked'], 'm', 'scan s', round(time.time() - t, 1))
    print('flagged', len(r['flags']), dict(Counter(f['k'] for f in r['flags'])))
    print('first flags', r['flags'][:20])
    if args.out: json.dump(r, open(args.out, 'w'))
    print('errors', errors[:5])
    b.close()
fail = bool(r['flags'] or errors or r['walked'] < 1)
print('FAIL' if fail else 'PASS')
sys.exit(0 if args.report or not fail else 1)
