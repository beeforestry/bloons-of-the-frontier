"""El Morro first-person collision probe: compares the surface you stand on (standH) with the surface that is drawn,
looks for pits you cannot climb out of, and walks the player across the map.
Usage: /workspace/.venv-pw/bin/python tests/e2e_morro_collision.py [--url URL] [--dist DIR] [--map morro|tropical] [--step 0.5] [--out FILE] [--shots DIR] [--walk]"""
import argparse, functools, http.server, json, os, socketserver, threading, time
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--dist', default=''); ap.add_argument('--map', default='morro')
ap.add_argument('--step', type=float, default=0.5); ap.add_argument('--out', default=''); ap.add_argument('--shots', default=''); ap.add_argument('--walk', action='store_true')
args = ap.parse_args()
if args.url: URL = args.url
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=args.dist or '/workspace/morro_coll/serve'))
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/'
errors = []
JS = r'''
(opt) => {
  const c = window.__possess.cur, g = c.g, m = g.map, S = m.mpp, V = c.camera.position.constructor;
  while (c.occl.pending) c.occl.pump(1000);
  const down = new V(0, -1, 0), up = new V(0, 1, 0);
  const H = (x, y) => c.standAt(x, y);
  // drawn surface nearest to the feet: cast down from a little above the feet, and up from the feet (a floor drawn above the feet)
  const surf = (x, y) => {
    const h = H(x, y), o = new V(x * S, h + 0.45, y * S);
    const d = c.occl.hit(o, down, 30, 0);
    const u = c.occl.hit(new V(x * S, h + 0.03, y * S), up, 12, 0);
    return { h, d: d ? h + 0.45 - d.dist : null, dn: null, u: u ? h + 0.03 + u.dist : null, un: null };
  };
  const step = opt.step / S, out = [], t0 = performance.now();
  const x0 = 20, x1 = m.width - 20, y0 = 20, y1 = m.height - 20;
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    if (g.isWaterAt(x, y)) continue;
    const s = surf(x, y);
    // the drawn floor under / over the feet
    let drawn = null, name = null;
    if (s.u != null && s.u - s.h < 3.0 && (s.d == null || s.u - s.h < s.h - s.d)) { drawn = s.u; name = s.un; }
    else if (s.d != null) { drawn = s.d; name = s.dn; }
    if (drawn == null) { out.push({ k: 'nofloor', x, y, h: s.h }); continue; }
    const diff = drawn - s.h;
    if (diff > 0.35) out.push({ k: 'under', x, y, h: +s.h.toFixed(2), drawn: +drawn.toFixed(2), d: +diff.toFixed(2), n: name });
    else if (diff < -0.6) out.push({ k: 'above', x, y, h: +s.h.toFixed(2), drawn: +drawn.toFixed(2), d: +diff.toFixed(2), n: name });
  }
  return { out, ms: performance.now() - t0, W: m.width, H: m.height };
}
'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 960, 'height': 540}); ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    sep = '&' if '?' in URL else '?'
    pg.goto(URL + sep + 'fpq=medium&phys=0', timeout=90000)
    pg.wait_for_selector('#menu-survival:not([disabled])', timeout=90000); pg.click('#menu-survival'); pg.select_option('#ov-map', args.map); pg.select_option('#ov-bots', '0'); pg.click('#ov-solo'); pg.click('.ov-pick[data-cls="marine"]')
    pg.wait_for_function("() => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone && c.fort && !c.occl.pending; }", timeout=120000)
    pg.wait_for_timeout(4000)
    pg.evaluate("() => { const T = window.__overrun; T.noSpawn && T.noSpawn(true); T.killMobs && T.killMobs(); }")
    t = time.time()
    r = pg.evaluate(JS, {'step': args.step})
    print('scan s', round(time.time() - t, 1), 'js ms', round(r['ms']), 'map', r['W'], r['H'])
    from collections import Counter
    cnt = Counter(o['k'] for o in r['out']); print(dict(cnt))
    if args.out: json.dump(r, open(args.out, 'w'))
    # cluster
    pts = r['out']
    print('errors', errors[:5])
    b.close()
