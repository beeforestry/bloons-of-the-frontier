#!/usr/bin/env python3
"""Before/after human troops: Mesh2Motion off (?m2mtroops=off) vs on, same lineup and camera."""
import argparse, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from cmp_m2m_bosses import serve
from playwright.sync_api import sync_playwright

def shot(browser, url, mode, out):
    pg = browser.new_page(viewport={'width': 1280, 'height': 720})
    errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    sep = '&' if '?' in url else '?'
    pg.goto(f'{url}{sep}map=morro&diff=medium&fpq=low&m2mtroops={mode}', wait_until='domcontentloaded', timeout=60000)
    pg.wait_for_function('() => !!window.__game', timeout=30000)
    pg.evaluate("""() => {
      const H = window.__game; H.sandbox(); H.addCredits(99999);
      const pt = H.lanePoint(0, 0.55); const cx = pt.x, cy = pt.y + 70;
      for (const c of ['marine', 'odst', 'spartan', 'antitank', 'line_watch', 'paladin', 'ranger', 'farmhand']) {
        H.g.deployCd = {}; try { H.deploy(c, cx, cy + 48); } catch (e) {}
      }
      H.g.deployCd = {}; H.deploy('odst', cx, cy); H.selectSquad(H.g.squads.length - 1);
    }""")
    pg.wait_for_selector('#sp-possess', timeout=6000); pg.click('#sp-possess')
    pg.wait_for_function('() => !!window.__possess?.cur?.curtainDone', timeout=45000)
    pg.evaluate("""() => {
      const P = window.__possess.cur, g = P.g, me = P.obj;
      if (P.el && P.el.msg) P.el.msg.style.visibility = 'hidden';
      let idx = 0;
      for (const u of g.units) {
        if (u === me || !u.alive) continue;
        u.dropT = 0;
        const col = idx % 4, row = Math.floor(idx / 4);
        u.x = me.x + (col - 1.5) * 12; u.y = me.y + 30 + row * 16;
        u.squad.rally.x = u.x; u.squad.rally.y = u.y; idx++;
      }
      P.aimAt(me.x, me.y + 40, 0.9); P.pitch = -0.06;
    }""")
    pg.wait_for_timeout(9000)
    st = pg.evaluate("() => { const s = window.__possess?.cur?.m2mStats?.(); return s ? { ready: s.ready, active: s.activeCount } : null; }")
    pg.screenshot(path=out, timeout=60000)
    pg.close()
    return st, errs

ap = argparse.ArgumentParser()
ap.add_argument('--dist', default='dist'); ap.add_argument('--url', default=None)
ap.add_argument('--out', default='/workspace/bof_shots/2027-01-02/m2m_troop_cmp')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
h = None; url = a.url
if not url: h, url = serve(a.dist)
with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mode in ['off', 'on']:
        st, errs = shot(b, url, mode, os.path.join(a.out, f'troops_{mode}.png'))
        print(mode, st, errs[:2], flush=True)
    b.close()
if h: h.shutdown()
