"""e2e_m2m_troops: verify Mesh2Motion layered skeletal animations on human troops.
Checks: skeleton (23 bones), clips loaded, idle -> walk -> upper-body attack -> death transitions,
feet grounded (no floating), and zero fatal console errors.
Usage: /workspace/.venv-pw/bin/python tests/e2e_m2m_troops.py [--url URL] [--shots DIR] [--clip PATH]
"""
import time
import argparse, base64, functools, http.server, json, os, socketserver, subprocess, threading
from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser()
ap.add_argument('--url', default='')
ap.add_argument('--shots', default='')
ap.add_argument('--clip', default='')
args = ap.parse_args()

if args.url:
    URL = args.url
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            if path.startswith('/bloons-of-the-frontier/'):
                path = path[len('/bloons-of-the-frontier'):]
            return super().translate_path(path)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.join(ROOT, 'dist')))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'

IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', '404')
errors, fails = [], []

def check(cond, msg):
    print(('  PASS ' if cond else '  FAIL ') + msg)
    if not cond:
        fails.append(msg)

def snap(page, path):
    data_url = page.evaluate("""() => {
      const P = window.__possess.cur;
      P.renderer.render(P.scene, P.camera);
      return P.renderer.domElement.toDataURL('image/png');
    }""")
    with open(path, 'wb') as f:
        f.write(base64.b64decode(data_url.split(',')[1]))

with sync_playwright() as p:
    browser = p.chromium.launch(
        headless=True,
        args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
    )
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720})
    page = ctx.new_page()
    page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
    page.on('console', lambda m: errors.append('console: ' + m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)

    sep = '&' if '?' in URL else '?'
    page.goto(f'{URL}{sep}map=morro&diff=medium&fpq=high', wait_until='domcontentloaded', timeout=60000)
    page.wait_for_function('() => !!window.__game', timeout=30000)
    page.wait_for_timeout(800)

    # Deploy all human troop classes on the El Morro lawn + an observer troop to possess
    pt = page.evaluate("""() => {
      const H = window.__game;
      H.sandbox(); H.addCredits(99999);
      const pt = H.lanePoint(0, 0.55);
      const cx = pt.x, cy = pt.y + 70;
      const classes = ['marine', 'odst', 'spartan', 'antitank', 'line_watch', 'paladin', 'farmhand'];
      const spawned = [];
      for (let i = 0; i < classes.length; i++) {
        H.g.deployCd = {};
        try {
          if (H.deploy(classes[i], cx + (i - 3) * 16, cy + 48)) spawned.push(classes[i]);
        } catch (e) {}
      }
      H.g.deployCd = {};
      H.deploy('odst', cx, cy);
      H.selectSquad(H.g.squads.length - 1);
      return { cx, cy, spawned, units: H.g.units.length };
    }""")
    print('Setup:', pt)
    page.wait_for_selector('#sp-possess', timeout=6000)
    page.click('#sp-possess')
    page.wait_for_function('() => !!(window.__possess && window.__possess.cur && window.__possess.cur.scene)', timeout=30000)
    # Wait for loading curtain to lift!
    page.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=60000)
    page.wait_for_timeout(800)

    # Line up the deployed human troops cleanly in front of the camera on the El Morro lawn
    page.evaluate("""() => {
      const P = window.__possess.cur, g = P.g, me = P.obj;
      if (P.el && P.el.msg) P.el.msg.style.visibility = 'hidden';
      let idx = 0;
      for (const u of g.units) {
        if (u === me || !u.alive) continue;
        u.dropT = 0;
        const col = idx % 6, row = Math.floor(idx / 6);
        u.x = me.x + (col - 2.5) * 14;
        u.y = me.y + 38 + row * 18;
        u.squad.rally.x = u.x;
        u.squad.rally.y = u.y;
        idx++;
      }
      P.aimAt(me.x, me.y + 46, 0.9);
      P.pitch = -0.04;
    }""")

    # Wait for Mesh2Motion animation bundle + troop skinned templates to lazy-load
    page.wait_for_function("""() => {
      const st = window.__possess?.cur?.m2mStats?.();
      return st && st.ready && st.activeCount >= 5;
    }""", timeout=30000)

    # 1. Idle state check
    page.wait_for_timeout(500)
    idle_stats = page.evaluate('() => window.__possess.cur.m2mStats()')
    print('Idle:', json.dumps({k: v for k, v in idle_stats.items() if k != 'troops'}), 'sample:', idle_stats['troops'][:5])
    check(idle_stats['ready'] is True, 'm2m animation bank loaded')
    for req in ('idle_a', 'rifle_idle', 'walk', 'rifle_walk', 'rifle_run', 'death_a', 'death_b', 'rifle_fire', 'sword_attack', 'bow_release', 'work_action'):
        check(req in idle_stats['clips'], f'clip present: {req}')
    check(idle_stats['activeCount'] >= 5, f'active skinned troops >= 5 (got {idle_stats["activeCount"]})')
    check(all(t['bones'] == 23 for t in idle_stats['troops']), 'all active troops have 23-bone Mesh2Motion skeleton')
    check(all(abs(t['yOffset']) <= 0.25 for t in idle_stats['troops']), 'all idle troops grounded (|yOffset| <= 0.25m)')

    # 2. Walk state check
    walk_seen = False
    clip_frames = []
    frame_dir = ''
    if args.clip:
        os.makedirs(os.path.dirname(args.clip), exist_ok=True)
        frame_dir = os.path.join(os.path.dirname(args.clip), '_frames')
        os.makedirs(frame_dir, exist_ok=True)

    for step in range(14):
        page.evaluate("""() => {
          const P = window.__possess.cur, g = P.g, me = P.obj;
          for (const u of g.units) {
            if (u === me || !u.alive) continue;
            u.x += 2.6;
            u.moving = true;
          }
        }""")
        page.wait_for_timeout(60)
        st = page.evaluate('() => window.__possess.cur.m2mStats()')
        if any(t['lower'] in ('walk', 'run') for t in st['troops']):
            walk_seen = True
        if step == 9 and args.shots:
            os.makedirs(args.shots, exist_ok=True)
            snap(page, os.path.join(args.shots, 'm2m_troops_walk.png'))
        if args.clip:
            fp = os.path.join(frame_dir, f'f_{len(clip_frames):03d}.png')
            snap(page, fp)
            clip_frames.append(fp)

    walk_stats = page.evaluate('() => window.__possess.cur.m2mStats()')
    print('Walk sample:', walk_stats['troops'][:5])
    check(walk_seen, 'troops switch to walk/run locomotion when moving')
    check(all(abs(t['yOffset']) <= 0.25 for t in walk_stats['troops']), 'walking troops stay grounded (|yOffset| <= 0.25m)')

    # 3. Layered upper-body attack over lower-body walk/run!
    attack_over_walk_seen = False
    for step in range(14):
        page.evaluate("""() => {
          const P = window.__possess.cur, g = P.g, me = P.obj;
          for (const u of g.units) {
            if (u === me || !u.alive) continue;
            u.x -= 2.4;
            u.moving = true;
            u.attackAnim = 0.25;
            u.aimedT = g.time;
          }
        }""")
        page.wait_for_timeout(60)
        st = page.evaluate('() => window.__possess.cur.m2mStats()')
        if any(t['upper'] == 'attack' and t['lower'] in ('walk', 'run') for t in st['troops']):
            attack_over_walk_seen = True
        if step == 9 and args.shots:
            os.makedirs(args.shots, exist_ok=True)
            snap(page, os.path.join(args.shots, 'm2m_troops_attack.png'))
        if args.clip:
            fp = os.path.join(frame_dir, f'f_{len(clip_frames):03d}.png')
            snap(page, fp)
            clip_frames.append(fp)

    # Software rendering can take several seconds per frame; keep the attack active
    # until a rendered frame shows it (or the timeout expires).
    deadline = time.monotonic() + 30
    extra = 0
    while not attack_over_walk_seen and time.monotonic() < deadline:
        atk_stats = page.evaluate("""(direction) => {
          const P = window.__possess.cur, g = P.g, me = P.obj;
          for (const u of g.units) {
            if (u === me || !u.alive) continue;
            u.x += direction;
            u.moving = true;
            u.attackAnim = 0.25;
            u.aimedT = g.time;
          }
          return P.m2mStats();
        }""", 1 if extra % 2 else -1)
        extra += 1
        if any(t['upper'] == 'attack' and t['lower'] in ('walk', 'run') for t in atk_stats['troops']):
            attack_over_walk_seen = True
            break
        page.wait_for_timeout(250)

    atk_stats = page.evaluate('() => window.__possess.cur.m2mStats()')
    print('Attack+Walk sample:', atk_stats['troops'][:5])
    check(attack_over_walk_seen, 'upper-body attack layered over lower-body walk/run')

    # 4. Death clip check
    page.evaluate("""() => {
      const P = window.__possess.cur, g = P.g, me = P.obj;
      const victim = g.units.find(u => u !== me && u.alive);
      if (victim) victim.alive = false;
    }""")
    page.wait_for_timeout(350)
    try:
        page.wait_for_function("() => (window.__possess.cur?.m2mStats()?.dyingCount ?? 0) >= 1", timeout=30000, polling=250)
    except PlaywrightTimeoutError:
        pass  # The assertion below reports the failure.
    death_stats = page.evaluate('() => window.__possess.cur.m2mStats()')
    print('Death stats: dyingCount =', death_stats['dyingCount'])
    check(death_stats['dyingCount'] >= 1, 'killed troop plays full-body Mesh2Motion death clip')

    if args.clip and clip_frames:
        subprocess.run([
            'ffmpeg', '-y', '-framerate', '10', '-i', os.path.join(frame_dir, 'f_%03d.png'),
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', args.clip
        ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        print('Saved clip:', args.clip)

    check(len(errors) == 0, f'zero console/page errors (got {len(errors)}: {errors[:2]})')
    browser.close()

print(f'RESULT: {len(fails)} failures')
raise SystemExit(1 if fails else 0)
