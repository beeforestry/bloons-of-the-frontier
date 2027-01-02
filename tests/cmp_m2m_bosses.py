#!/usr/bin/env python3
"""Before/after per creature: Mesh2Motion off (?m2mboss=off) vs on (?m2mboss=all), same spawn, same camera."""
import argparse, functools, http.server, json, os, socketserver, threading
from playwright.sync_api import sync_playwright

IDS = ['boss_dragon', 'wyrm_scout', 'wyrm_fire', 'wyrm_iron', 'boss_dreadnought', 'boss_scarab', 'boss_leviathan', 'bile_titan', 'gargoyle']
FLY = {'boss_dragon', 'wyrm_scout', 'wyrm_fire', 'wyrm_iron', 'gargoyle'}

def serve(dist):
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
        def translate_path(self, path):
            if path.startswith('/bloons-of-the-frontier/'): path = path[len('/bloons-of-the-frontier'):]
            return super().translate_path(path)
    h = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Q, directory=os.path.abspath(dist)))
    threading.Thread(target=h.serve_forever, daemon=True).start()
    return h, f'http://127.0.0.1:{h.server_address[1]}/bloons-of-the-frontier/index.html'

def shot(browser, url, cid, mode, out, back):
    pg = browser.new_page(viewport={'width': 1280, 'height': 720})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    sep = '&' if '?' in url else '?'
    pg.goto(f'{url}{sep}map=morro&diff=medium&fpq=low&m2mboss={mode}', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_function('() => !!window.__game', timeout=30000)
    pg.evaluate('''(back) => { const H = window.__game; H.sandbox(); H.addCredits(99999);
        const pt = H.lanePoint(0, 0.55); H.g.deployCd = {}; H.deploy('odst', pt.x, pt.y + back); H.selectSquad(H.g.squads.length - 1); }''', back)
    pg.wait_for_selector('#sp-possess', timeout=6000); pg.click('#sp-possess')
    pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
    pg.evaluate('''(cid) => {
        const P = window.__possess.cur, g = P.g, path = g.paths[0];
        const baseProg = path.length * 0.55;
        const e = g.spawnEnemy(cid, baseProg, 0, 0, 1);
        e.hp = e.maxHp = 999999; e.speedK = 0;
        if (cid === 'boss_dragon') e.hp = e.maxHp * 0.7;
        const pt = path.at(baseProg), S = 0.125;
        P.yaw = Math.atan2(-(pt.x * S - P.camera.position.x), -(pt.y * S - P.camera.position.z));
        P.pitch = ['boss_dragon','wyrm_scout','wyrm_fire','wyrm_iron','gargoyle'].includes(cid) ? 0.2 : -0.02;
        window.__cmpE = e;
    }''', cid)
    pg.wait_for_timeout(10000)
    st = pg.evaluate('''() => { const P = window.__possess.cur; const s = P.m2mBossStats ? P.m2mBossStats() : null; return s ? (s.activeBosses || []).map(b => b.enemyId + ':' + b.lower) : null; }''')
    pg.screenshot(path=out, timeout=60000)
    pg.close()
    return st, errs

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dist', default='dist'); ap.add_argument('--url', default=None)
    ap.add_argument('--out', default='/workspace/bof_shots/2027-01-02/m2m_boss_cmp')
    ap.add_argument('--ids', default=','.join(IDS)); ap.add_argument('--back', type=float, default=520)
    ap.add_argument('--modes', default='off,all'); ap.add_argument('--tag', default='')
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    h = None; url = a.url
    if not url: h, url = serve(a.dist)
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        for cid in a.ids.split(','):
            for mode in a.modes.split(','):
                st, errs = shot(b, url, cid, mode, os.path.join(a.out, f'{cid}_{mode}{a.tag}.png'), a.back)
                print(cid, mode, 'active=', st, 'errs=', errs[:2], flush=True)
        b.close()
    if h: h.shutdown()

if __name__ == '__main__':
    main()
