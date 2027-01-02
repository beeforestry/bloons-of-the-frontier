#!/usr/bin/env python3
"""E2E test for Group 4 Mesh2Motion biped enemies (apiarist, rift_lancer, mirror).

Verifies:
  - apiarist, rift_lancer, and mirror render with the 23-bone Mesh2Motion human skeleton.
  - Locomotion clips switch (idle <-> walk/run) and upper-body attack layers over locomotion.
  - Mirror Stalker freezes in idle while watched.
  - Shared phase-bucketed mixers keep activeMixers < activeCount under multi-enemy load.
  - Feet stay grounded: deformed sole vertices are within 5 cm of the terrain.
  - Killed apiarist / rift_lancer plays full-body Mesh2Motion death clip (dyingCount >= 1).
  - ?m2mrest=off disables Group 4 cleanly (activeCount == 0).
  - Zero pageerror / console.error.
"""
import argparse, functools, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

def serve_dist(dist_dir):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            if path.startswith('/bloons-of-the-frontier/'):
                path = path[len('/bloons-of-the-frontier'):]
            return super().translate_path(path)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(dist_dir)))
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f'http://127.0.0.1:{httpd.server_address[1]}/bloons-of-the-frontier/index.html'

def wait_frames(pg, n=6):
    pg.evaluate(f'''() => new Promise(res => {{
        let left = {n};
        const step = () => {{ if (--left <= 0) res(); else requestAnimationFrame(step); }};
        requestAnimationFrame(step);
    }})''')

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default=None)
    ap.add_argument('--dist', default='dist')
    args = ap.parse_args()

    httpd = None
    url = args.url
    if not url:
        httpd, url = serve_dist(args.dist)
    sep = '&' if '?' in url else '?'
    full_url = f'{url}{sep}map=morro&diff=medium&fpq=low'

    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        pg = browser.new_page(viewport={'width': 1280, 'height': 720})
        pg.on('pageerror', lambda e: errors.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errors.append(f'console.error: {m.text}') if m.type == 'error' else None)

        pg.goto(full_url, wait_until='domcontentloaded', timeout=60000)
        pg.wait_for_function('() => !!window.__game', timeout=30000)
        pg.evaluate('''() => {
            const H = window.__game;
            H.sandbox(); H.addCredits(99999);
            const pt = H.lanePoint(0, 0.55);
            H.g.deployCd = {}; H.deploy('odst', pt.x, pt.y + 72); H.selectSquad(H.g.squads.length - 1);
        }''')
        pg.wait_for_selector('#sp-possess', timeout=6000)
        pg.click('#sp-possess')
        pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
        wait_frames(pg, 5)
        pg.evaluate("() => { const me = window.__possess.cur.obj; if (me) { me.hp = me.maxHp = 999999; } }")

        # Phase 1: Spawn apiarist, rift_lancer, and watched mirror
        pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            const bp = path.length * 0.55;
            const e1 = g.spawnEnemy('apiarist', bp - 12, -6, 0, 1);
            const e2 = g.spawnEnemy('rift_lancer', bp, 6, 0, 1);
            const e3 = g.spawnEnemy('mirror', bp + 12, 0, 0, 1);
            for (const e of [e1, e2, e3]) { if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.35; } }
            if (e3) {
                e3.mir = { pid: g.localPid, solid: true, met: true, stage: 10, out: 0, gap: 0, look: 1, run: 0, hops: 0, mine: true };
                if (g.mirrors) g.mirrors.double = (en) => en === e3 ? P.obj : null;
            }
            const pt = path.at(bp), S = 0.125;
            P.yaw = Math.atan2(-(pt.x * S - P.camera.position.x), -(pt.y * S - P.camera.position.z));
            P.pitch = -0.05;
        }''')

        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mRestStats?.();
            if (!s || !s.loaded) return false;
            const ids = new Set((s.activeCreatures || []).map(c => c.enemyId));
            const ok = ids.has('apiarist') && ids.has('rift_lancer') && ids.has('mirror') &&
                       s.activeCreatures.some(c => c.enemyId === 'rift_lancer' && (c.lower === 'walk' || c.lower === 'run'));
            if (ok) window.__restP1 = s;
            return ok;
        }''', timeout=60000)
        s1 = pg.evaluate('() => window.__restP1')
        print('Phase 1 (all 3 active): activeCount=', s1['activeCount'], 'mixers=', s1['activeMixers'])
        for c in s1['activeCreatures']:
            assert c['bones'] == 23, f"expected 23 human bones, got {c}"
            assert abs(c['yOffset']) <= 1.0, f"feet off ground: {c}"
            if c['enemyId'] == 'mirror':
                assert c['lower'] == 'idle', f"watched mirror should stay idle, got {c}"

        grounded = pg.evaluate("""() => {
            const P = window.__possess.cur;
            return P.g.enemies.filter(e => ['apiarist','rift_lancer','mirror'].includes(e.data.id))
              .map(e => ({id:e.data.id, sample:P.m2mRestGround(e)}));
        }""")
        print('Sole clearance:', [(c['id'], c['sample'] and round(c['sample']['foot'],4)) for c in grounded])
        assert len(grounded) == 3
        for c in grounded:
            assert c['sample'] and abs(c['sample']['foot']) < 0.05, f"feet off ground: {c}"

        # Phase 2: Trigger rift_lancer attack + spawn 10 extra rift_lancers to verify shared mixers
        pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            const bp = path.length * 0.55;
            const rl = g.enemies.find(e => e.data.id === 'rift_lancer' && e.alive);
            if (rl) rl.ov.windup = 0.5;
            for (let i = 0; i < 10; i++) {
                const e = g.spawnEnemy('rift_lancer', bp - 25 + i * 5, (i % 3 - 1) * 6, 0, 1);
                if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.35; }
            }
        }''')
        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mRestStats?.();
            if (!s || s.activeCount < 10) return false;
            const hasAtk = s.activeCreatures.some(c => c.enemyId === 'rift_lancer' && c.upper === 'attack');
            if (hasAtk) { window.__restP2 = s; return true; }
            return false;
        }''', timeout=30000)
        s2 = pg.evaluate('() => window.__restP2')
        print('Phase 2 (attack + swarm): activeCount=', s2['activeCount'], 'mixers=', s2['activeMixers'])
        assert s2['activeMixers'] < s2['activeCount'], f"expected shared mixers < activeCount: {s2['activeMixers']} vs {s2['activeCount']}"

        # Phase 3: Kill apiarist -> Mesh2Motion death_a clip plays
        pg.evaluate('''() => {
            const g = window.__possess.cur.g;
            const a = g.enemies.find(e => e.data.id === 'apiarist' && e.alive);
            if (a) { a.hp = 0; a.alive = false; }
        }''')
        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mRestStats?.();
            return !!s && s.dyingCount >= 1;
        }''', timeout=20000)
        s3 = pg.evaluate('() => window.__possess.cur.m2mRestStats()')
        print('Phase 3 (apiarist death): dyingCount=', s3['dyingCount'])
        pg.close()

        # Phase 4: Verify ?m2mrest=off disables Group 4 cleanly
        pg2 = browser.new_page(viewport={'width': 960, 'height': 600})
        pg2.on('pageerror', lambda e: errors.append(f'off pageerror: {e}'))
        pg2.on('console', lambda m: errors.append(f'off console.error: {m.text}') if m.type == 'error' else None)
        pg2.goto(f'{full_url}&m2mrest=off', wait_until='domcontentloaded', timeout=60000)
        pg2.wait_for_function('() => !!window.__game', timeout=30000)
        pg2.evaluate('''() => {
            const H = window.__game;
            H.sandbox(); H.addCredits(99999);
            const pt = H.lanePoint(0, 0.55);
            H.g.deployCd = {}; H.deploy('odst', pt.x, pt.y + 72); H.selectSquad(H.g.squads.length - 1);
        }''')
        pg2.wait_for_selector('#sp-possess', timeout=6000)
        pg2.click('#sp-possess')
        pg2.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
        pg2.evaluate('''() => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            for (const cid of ['apiarist', 'rift_lancer']) {
                const e = g.spawnEnemy(cid, path.length * 0.55, 0, 0, 1);
                if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.3; }
            }
        }''')
        wait_frames(pg2, 8)
        off_stats = pg2.evaluate('() => window.__possess.cur.m2mRestStats()')
        print('Phase 4 (?m2mrest=off): activeCount=', off_stats['activeCount'])
        assert off_stats['activeCount'] == 0, f"expected 0 when ?m2mrest=off, got {off_stats}"
        pg2.close()
        browser.close()

    if httpd:
        httpd.shutdown()
    if errors:
        print('ERRORS:', errors)
        sys.exit(1)
    print('PASS: e2e_m2m_rest')

if __name__ == '__main__':
    main()
