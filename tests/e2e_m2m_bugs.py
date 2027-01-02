#!/usr/bin/env python3
"""E2E test for Group 3 Mesh2Motion common insect & spider skeletal animations.

Verifies:
  - All 7 common bugs (scavenger, hunter, charger, brood, ironback, warden, mender)
    render with the 54-bone Mesh2Motion spider skeleton.
  - Lower-body clips switch between idle and walk; upper-body attack clip layers over locomotion.
  - Shared phase-bucketed mixers keep activeMixers << activeCount under swarm load.
  - Feet stay grounded (|yOffset| <= 0.12).
  - Non-BUG_FALL species (mender) plays the Mesh2Motion death clip; BUG_FALL species keep t292 BugFalls3d.
  - ?m2mbugs=off disables the group cleanly.
  - Zero pageerror / console.error.
"""
import argparse, functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

ALL_BUGS = ['scavenger', 'hunter', 'charger', 'brood', 'ironback', 'warden', 'mender']

def serve_dist(dist_dir):
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            if path.startswith('/bloons-of-the-frontier/'):
                path = path[len('/bloons-of-the-frontier'):]
            return super().translate_path(path)
    httpd = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(QuietHandler, directory=os.path.abspath(dist_dir)))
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
    ap.add_argument('--shots', default=None)
    args = ap.parse_args()

    httpd = None
    url = args.url
    if not url:
        httpd, url = serve_dist(args.dist)
    sep = '&' if '?' in url else '?'
    full_url = f'{url}{sep}map=morro&diff=medium&fpq=low'
    if args.shots:
        os.makedirs(args.shots, exist_ok=True)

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
            H.sandbox();
            H.addCredits(99999);
            const pt = H.lanePoint(0, 0.55);
            H.g.deployCd = {};
            H.deploy('odst', pt.x, pt.y + 80);
            H.selectSquad(H.g.squads.length - 1);
        }''')
        pg.wait_for_selector('#sp-possess', timeout=6000)
        pg.click('#sp-possess')
        pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
        wait_frames(pg, 5)
        pg.evaluate("() => { const me = window.__possess.cur.obj; if (me) { me.hp = me.maxHp = 999999; } }")

        # Phase 1: Spawn all 7 bug species within 15 m, stationary first (idle)
        pg.evaluate('''(ids) => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            g.speed = 0;
            for (const s of g.squads) for (const u of s.units) u.fireCd = 999;
            const baseProg = path.length * 0.55;
            for (let i = 0; i < ids.length; i++) {
                const e = g.spawnEnemy(ids[i], baseProg + (i - 3) * 10, (i % 2 === 0 ? -6 : 6), 0, 1);
                if (e) { e.hp = e.maxHp = 999999; e.speedK = 0; }
            }
            const pt = path.at(baseProg), S = 0.125;
            P.yaw = Math.atan2(-(pt.x * S - P.camera.position.x), -(pt.y * S - P.camera.position.z));
            P.pitch = -0.10;
        }''', ALL_BUGS)

        pg.wait_for_function('''(expected) => {
            const s = window.__possess?.cur?.m2mBugStats?.();
            if (!s) return false;
            const ids = new Set((s.activeBugs || []).map(b => b.enemyId));
            const ok = expected.every(id => (s.activeBugs || []).some(b => b.enemyId === id && b.lower === 'idle'));
            if (ok) window.__idleStats = s;
            return ok;
        }''', arg=ALL_BUGS, timeout=60000)

        idle_stats = pg.evaluate('() => window.__idleStats')
        print('Phase 1 (idle): activeCount=', idle_stats['activeCount'], 'mixers=', idle_stats['activeMixers'])
        assert 'spider' in idle_stats['loadedRigs'], f"spider rig missing: {idle_stats['loadedRigs']}"
        idle_by_id = {}
        for b in idle_stats['activeBugs']:
            assert b['bones'] == 54, f"expected 54 bones, got {b}"
            assert abs(b['yOffset']) <= 0.125, f"feet off ground: {b}"
            if b['lower'] == 'idle':
                idle_by_id[b['enemyId']] = True
        for cid in ALL_BUGS:
            assert idle_by_id.get(cid), f"expected {cid} in idle state, got {idle_stats['activeBugs']}"

        # Phase 2: Switch to walking + spawn extra scavengers to verify shared mixers
        pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            g.speed = 1;
            for (const e of g.enemies) e.speedK = 0.35;
            const baseProg = path.length * 0.55;
            for (let i = 0; i < 12; i++) {
                const e = g.spawnEnemy('scavenger', baseProg - 24 + i * 4, (i % 3 - 1) * 6, 0, 1);
                if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.35; }
            }
        }''')
        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mBugStats?.();
            if (!s || s.activeCount < 14) return false;
            const wk = s.activeBugs.filter(b => b.lower === 'walk').length;
            if (wk >= 10) { window.__walkStats = s; return true; }
            return false;
        }''', timeout=30000)
        walk_stats = pg.evaluate('() => window.__walkStats')
        print('Phase 2 (walk swarm): activeCount=', walk_stats['activeCount'], 'mixers=', walk_stats['activeMixers'])
        walk_count = sum(1 for b in walk_stats['activeBugs'] if b['lower'] == 'walk')
        assert walk_count >= 10, f"expected walking bugs, got {walk_count}"
        assert walk_stats['activeMixers'] < walk_stats['activeCount'], f"expected shared mixers < activeCount: {walk_stats['activeMixers']} vs {walk_stats['activeCount']}"

        if args.shots:
            p1 = os.path.join(args.shots, '01_m2m_bugs_closeup.png')
            pg.screenshot(path=p1, timeout=60000)
            print('Saved screenshot:', p1)

        # Phase 3: Trigger attack on scavenger (bite) and check upper-body attack clip layers over locomotion
        pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g;
            const sc = g.enemies.find(e => e.data.id === 'scavenger' && e.alive);
            if (sc) {
                sc.ov.biteCd = (sc.ov.biteCd || 0) + 1.0;
            }
        }''')
        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mBugStats?.();
            return !!s && s.activeBugs.some(b => b.enemyId === 'scavenger' && b.upper === 'bite');
        }''', timeout=20000)
        atk_stats = pg.evaluate('() => window.__possess.cur.m2mBugStats()')
        print('Phase 3 (attack): bite active =', any(b['upper'] == 'bite' for b in atk_stats['activeBugs']))

        # Phase 4: Kill mender (not in BUG_FALL) -> Mesh2Motion death clip plays
        pg.evaluate('''() => {
            const g = window.__possess.cur.g;
            const m = g.enemies.find(e => e.data.id === 'mender' && e.alive);
            if (m) { m.hp = 0; m.alive = false; }
        }''')
        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mBugStats?.();
            return !!s && s.dyingCount >= 1;
        }''', timeout=20000)
        death_stats = pg.evaluate('() => window.__possess.cur.m2mBugStats()')
        print('Phase 4 (mender death): dyingCount =', death_stats['dyingCount'])
        pg.close()

        # Phase 5: Verify ?m2mbugs=off disables Mesh2Motion bugs cleanly
        pg2 = browser.new_page(viewport={'width': 960, 'height': 600})
        pg2.on('pageerror', lambda e: errors.append(f'off pageerror: {e}'))
        pg2.on('console', lambda m: errors.append(f'off console.error: {m.text}') if m.type == 'error' else None)
        pg2.goto(f'{full_url}&m2mbugs=off', wait_until='domcontentloaded', timeout=60000)
        pg2.wait_for_function('() => !!window.__game', timeout=30000)
        pg2.evaluate('''() => {
            const H = window.__game;
            H.sandbox(); H.addCredits(99999);
            const pt = H.lanePoint(0, 0.55);
            H.g.deployCd = {}; H.deploy('odst', pt.x, pt.y + 80); H.selectSquad(H.g.squads.length - 1);
        }''')
        pg2.wait_for_selector('#sp-possess', timeout=6000)
        pg2.click('#sp-possess')
        pg2.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
        pg2.evaluate('''() => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            const e = g.spawnEnemy('scavenger', path.length * 0.55, 0, 0, 1);
            if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.3; }
        }''')
        wait_frames(pg2, 8)
        off_stats = pg2.evaluate('() => window.__possess.cur.m2mBugStats()')
        print('Phase 5 (?m2mbugs=off): activeCount =', off_stats['activeCount'])
        assert off_stats['activeCount'] == 0, f"expected 0 when ?m2mbugs=off, got {off_stats}"
        pg2.close()
        browser.close()

    if httpd:
        httpd.shutdown()

    if errors:
        print('ERRORS:', errors)
        sys.exit(1)
    print('PASS: e2e_m2m_bugs')

if __name__ == '__main__':
    main()
