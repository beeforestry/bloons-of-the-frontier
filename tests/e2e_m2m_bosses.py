#!/usr/bin/env python3
"""E2E test for Group 2 Mesh2Motion boss & wyvern skeletal animations.

Verifies all 4 Mesh2Motion animation banks (dragon, kaiju, spider, bird) and all 9 creatures:
  - dragon: boss_dragon (Cinderwyrm), wyrm_scout, wyrm_fire, wyrm_iron
  - kaiju:  boss_dreadnought (Zombie Dreadnought)
  - spider: boss_scarab (Heavy Scarab Walker), boss_leviathan (Hive Leviathan), bile_titan (Bile Titan)
  - bird:   gargoyle (Hive Gargoyle)
"""
import argparse, functools, http.server, json, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

EXPECTED_RIGS = {'dragon', 'kaiju', 'spider', 'bird'}
EXPECTED_GROUND = {'boss_dreadnought', 'boss_scarab', 'boss_leviathan', 'bile_titan', 'gargoyle'}
EXPECTED_DRAGONS = {'boss_dragon', 'wyrm_scout', 'wyrm_fire', 'wyrm_iron'}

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
            H.deploy('odst', pt.x, pt.y + 260);
            H.selectSquad(H.g.squads.length - 1);
        }''')
        pg.wait_for_selector('#sp-possess', timeout=6000)
        pg.click('#sp-possess')
        pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
        pg.wait_for_timeout(400)

        # Phase 1: Spawn the 5 ground + bird bosses spaced nicely along lane 0 (~32m ahead)
        spawned_ground = pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g;
            const path = g.paths[0];
            const baseProg = path.length * 0.55;
            const specs = [
                ['boss_dreadnought', -110, 0],
                ['boss_scarab', -45, 0],
                ['bile_titan', 20, 0],
                ['boss_leviathan', 105, -25],
                ['gargoyle', -10, 0],
            ];
            const out = [];
            for (const [id, offP, lat] of specs) {
                const e = g.spawnEnemy(id, baseProg + offP, lat, 0, 1);
                if (e) { e.hp = e.maxHp = 999999; e.speedK = 0.08; out.push(id); }
            }
            const pt = path.at(baseProg);
            const S = P.S || 0.125;
            const dx = pt.x * S - P.camera.position.x;
            const dz = pt.y * S - P.camera.position.z;
            P.yaw = Math.atan2(-dx, -dz);
            P.pitch = 0.04;
            return out;
        }''')
        print('Phase 1 spawned:', spawned_ground)

        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mBossStats?.();
            if (!s) return false;
            const rigs = new Set(s.loadedRigs || []);
            const ids = new Set((s.activeBosses || []).map(b => b.enemyId));
            return rigs.has('kaiju') && rigs.has('spider') && rigs.has('bird') &&
                   ids.has('boss_dreadnought') && ids.has('boss_scarab') &&
                   ids.has('boss_leviathan') && ids.has('bile_titan') && ids.has('gargoyle');
        }''', timeout=60000)
        pg.wait_for_timeout(1200)

        stats1 = pg.evaluate('() => window.__possess.cur.m2mBossStats()')
        print('Phase 1 stats:', json.dumps(stats1))
        if args.shots:
            p1 = os.path.join(args.shots, '01_bosses_ground_and_bird.png')
            pg.screenshot(path=p1, timeout=60000)
            print('Saved screenshot:', p1)

        # Phase 1b: Kill Dreadnought to verify Mesh2Motion death clip plays cleanly
        pg.evaluate('''() => {
            const g = window.__possess.cur.g;
            const e = g.enemies.find(x => x.data.id === 'boss_dreadnought' && x.alive);
            if (e) { e.hp = 0; e.alive = false; }
        }''')
        pg.wait_for_timeout(1200)
        stats_death = pg.evaluate('() => window.__possess.cur.m2mBossStats()')
        print('Phase 1b (after dreadnought death) dyingCount:', stats_death.get('dyingCount'))

        # Clear Phase 1 bosses so Phase 2 dragon/wyvern shot is completely unobstructed
        pg.evaluate('''() => {
            const g = window.__possess.cur.g;
            for (const e of g.enemies) { e.hp = 0; e.alive = false; }
            g.enemies.length = 0;
        }''')
        pg.wait_for_timeout(400)

        # Phase 2: Spawn Cinderwyrm + all 3 Wyverns cleanly in the sky ahead
        spawned_dragons = pg.evaluate('''() => {
            const P = window.__possess.cur, g = P.g;
            const path = g.paths[0];
            const baseProg = path.length * 0.55;
            const specs = [
                ['boss_dragon', 0, -40],
                ['wyrm_scout', -85, 10],
                ['wyrm_fire', 75, 15],
                ['wyrm_iron', -20, 45],
            ];
            const out = [];
            for (const [id, offP, lat] of specs) {
                const e = g.spawnEnemy(id, baseProg + offP, lat, 0, 1);
                if (e) {
                    e.hp = e.maxHp = 999999;
                    e.speedK = 0.08;
                    if (id === 'boss_dragon') e.hp = e.maxHp * 0.7; // skip intro letterbox camera
                    out.push(id);
                }
            }
            const pt = path.at(baseProg);
            const S = P.S || 0.125;
            const dx = pt.x * S - P.camera.position.x;
            const dz = pt.y * S - P.camera.position.z;
            P.yaw = Math.atan2(-dx, -dz);
            P.pitch = 0.24;
            return out;
        }''')
        print('Phase 2 spawned:', spawned_dragons)

        pg.wait_for_function('''() => {
            const s = window.__possess?.cur?.m2mBossStats?.();
            if (!s) return false;
            const rigs = new Set(s.loadedRigs || []);
            const ids = new Set((s.activeBosses || []).map(b => b.enemyId));
            return rigs.has('dragon') && ids.has('boss_dragon') &&
                   ids.has('wyrm_scout') && ids.has('wyrm_fire') && ids.has('wyrm_iron');
        }''', timeout=60000)
        pg.wait_for_timeout(1200)

        stats2 = pg.evaluate('() => window.__possess.cur.m2mBossStats()')
        print('Phase 2 stats:', json.dumps(stats2))
        if args.shots:
            p2 = os.path.join(args.shots, '02_dragons_and_wyverns.png')
            pg.screenshot(path=p2, timeout=60000)
            print('Saved screenshot:', p2)

        # Assertions
        loaded = set(stats2.get('loadedRigs', []))
        ids1 = {item['enemyId'] for item in stats1.get('activeBosses', [])}
        ids2 = {item['enemyId'] for item in stats2.get('activeBosses', [])}
        assert EXPECTED_RIGS.issubset(loaded), f'Missing loaded rigs: {EXPECTED_RIGS - loaded}'
        assert EXPECTED_GROUND.issubset(ids1), f'Missing Phase 1 bosses: {EXPECTED_GROUND - ids1}'
        assert EXPECTED_DRAGONS.issubset(ids2), f'Missing Phase 2 dragons: {EXPECTED_DRAGONS - ids2}'
        for item in stats1['activeBosses'] + stats2['activeBosses']:
            assert item['bones'] >= 20, f'Too few bones on {item}'
            assert item['lower'], f'No active clip on {item}'
        assert stats_death.get('dyingCount', 0) >= 1, f'Expected dyingCount >= 1 after dreadnought death, got {stats_death}'
        assert not errors, f'Console/page errors: {errors}'

        print('PASS: All 4 Mesh2Motion boss rigs & 9 creatures verified with zero errors!')
        browser.close()
    if httpd:
        httpd.shutdown()

if __name__ == '__main__':
    main()
