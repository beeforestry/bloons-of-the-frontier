#!/usr/bin/env python3
"""Before/after visual comparison for Group 3 Mesh2Motion common bugs (?m2mbugs=off vs ?m2mbugs=all)."""
import argparse, functools, http.server, os, socketserver, threading
from playwright.sync_api import sync_playwright

IDS = ['scavenger', 'hunter', 'charger', 'brood', 'ironback', 'warden', 'mender']

def serve(dist_dir):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            if path.startswith('/bloons-of-the-frontier/'):
                path = path[len('/bloons-of-the-frontier'):]
            return super().translate_path(path)
    h = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(dist_dir)))
    threading.Thread(target=h.serve_forever, daemon=True).start()
    return h, f'http://127.0.0.1:{h.server_address[1]}/bloons-of-the-frontier/index.html'

def wait_frames(pg, n=6):
    pg.evaluate(f'''() => new Promise(res => {{
        let left = {n};
        const step = () => {{ if (--left <= 0) res(); else requestAnimationFrame(step); }};
        requestAnimationFrame(step);
    }})''')

def run_mode(browser, base_url, ids, mode, out_dir):
    pg = browser.new_page(viewport={'width': 960, 'height': 600})
    errs = []
    pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
    pg.on('console', lambda m: errs.append(f'console.error: {m.text}') if m.type == 'error' else None)
    sep = '&' if '?' in base_url else '?'
    pg.goto(f'{base_url}{sep}map=morro&diff=medium&fpq=low&m2mbugs={mode}', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_function('() => !!window.__game', timeout=30000)
    pg.evaluate('''() => {
        const H = window.__game;
        H.sandbox();
        H.addCredits(99999);
        const pt = H.lanePoint(0, 0.55);
        H.g.deployCd = {};
        H.deploy('odst', pt.x, pt.y + 52);
        H.selectSquad(H.g.squads.length - 1);
    }''')
    pg.wait_for_selector('#sp-possess', timeout=6000)
    pg.click('#sp-possess')
    pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
    wait_frames(pg, 5)
    pg.evaluate("() => { const me = window.__possess.cur.obj; if (me) { me.hp = me.maxHp = 999999; } }")

    for cid in ids:
        pg.evaluate('''(cid) => {
            const P = window.__possess.cur, g = P.g, path = g.paths[0];
            for (const old of g.enemies) { old.hp = 0; old.alive = false; }
            g.enemies.length = 0;
            const baseProg = path.length * 0.55 - 12;
            const e = g.spawnEnemy(cid, baseProg, 0, 0, 1);
            e.hp = e.maxHp = 999999;
            e.speedK = 0.25;
            window.__cmpE = e;
            const S = 0.125;
            P.yaw = Math.atan2(-(e.x * S - P.camera.position.x), -(e.y * S - P.camera.position.z));
            P.pitch = -0.14;
        }''', cid)
        if mode == 'all':
            pg.wait_for_function('''(cid) => {
                const s = window.__possess?.cur?.m2mBugStats?.();
                return !!s && (s.activeBugs || []).some(b => b.enemyId === cid);
            }''', arg=cid, timeout=30000)
        wait_frames(pg, 6)
        # Re-aim dead center at the bug's live position, then render 2 frames
        pg.evaluate('''() => {
            const P = window.__possess.cur, e = window.__cmpE, S = 0.125;
            if (!e) return;
            P.yaw = Math.atan2(-(e.x * S - P.camera.position.x), -(e.y * S - P.camera.position.z));
            P.pitch = -0.12;
        }''')
        wait_frames(pg, 2)
        st = pg.evaluate('''() => {
            const s = window.__possess?.cur?.m2mBugStats?.();
            return s ? { active: s.activeBugs, mixers: s.activeMixers } : null;
        }''')
        out_path = os.path.join(out_dir, f'{cid}_{mode}.png')
        pg.screenshot(path=out_path, timeout=60000)
        print(cid, mode, 'stats=', st, 'errs=', errs[:2], flush=True)
    pg.close()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='dist')
    ap.add_argument('--out', default='/workspace/bof_shots/2027-01-02/m2m_bugs_cmp')
    ap.add_argument('--ids', default=','.join(IDS))
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    h, url = serve(a.dist)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        ids = a.ids.split(',')
        run_mode(b, url, ids, 'off', a.out)
        run_mode(b, url, ids, 'all', a.out)
        b.close()
    h.shutdown()

if __name__ == '__main__':
    main()
