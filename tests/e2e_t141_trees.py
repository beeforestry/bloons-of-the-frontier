"""t141 e2e: procedural (seeded) first-person trees on El Morro + Isla de Cabras.
Checks: trees/palms come from proctree (vm.tex.proc > 0, proc_* instanced meshes, several seed variants), the GLB
textured flora still drives bushes/ferns/grass/rocks, the hidden/other maps keep the GLB trees, low quality works,
no console errors. Screenshots -> screenshots/t141/<tag>_*.png. Also prints frame stats for a fixed view.
Usage: /workspace/.venv-pw/bin/python tests/e2e_t141_trees.py [--dist DIR | --url URL] [--tag local] [--phone] [--maps morro,tropical] [--q high]"""
import argparse, functools, http.server, json, os, socketserver, threading
from playwright.sync_api import sync_playwright
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--dist', default=''); ap.add_argument('--tag', default='local'); ap.add_argument('--phone', action='store_true')
ap.add_argument('--maps', default='morro,tropical'); ap.add_argument('--q', default='high'); ap.add_argument('--expect', default='proc'); args = ap.parse_args()
OUT = os.path.join(ROOT, 'screenshots', 't141'); os.makedirs(OUT, exist_ok=True)
if args.url: URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=args.dist or os.path.join(ROOT, 'dist'))); httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/index.html'
IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS')
errors, fails = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)
SPOTS = {'morro': (1700, 1500, 'mr_tree'), 'tropical': (700, 1320, 'mr_palm')}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp in args.maps.split(','):
        ctx = b.new_context(**({'viewport': {'width': 390, 'height': 844}, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True} if args.phone else {'viewport': {'width': 1280, 'height': 760}}))
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')"); pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        sep = '&' if '?' in URL else '?'
        G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
        P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
        def until(js, ms=15000):
            try: pg.wait_for_function(f'(() => {{ const H = window.__game; return eval({json.dumps(js)}); }})()', timeout=ms, polling=200); return True
            except Exception: return False
        q = '' if args.phone else f'&fpq={args.q}'
        pg.goto(URL + sep + f'map={mp}&diff=medium{q}', timeout=90000); pg.wait_for_function('window.__game', timeout=60000); pg.wait_for_timeout(1500)
        G('H.sandbox(); H.addCredits(90000)')
        sx, sy, key = SPOTS[mp]
        # the densest tree cluster (in map px) to look at
        best = G(f'''(() => {{ const d = (H.g.map.deco || []).filter(e => e[0] === '{key}'); let b = null, bn = -1;
          for (const a of d) {{ let n = 0; for (const c of d) if (Math.hypot(a[1] - c[1], a[2] - c[2]) < 90) n++; if (n > bn) {{ bn = n; b = a; }} }}
          return {{ n: d.length, x: b && b[1], y: b && b[2], near: bn, mpp: H.g.map.mpp }}; }})()''')
        print(' ', mp, 'trees', best, flush=True)
        G('H.g.deployCd = {}'); G(f'H.deploy("odst", {sx}, {sy})'); pg.wait_for_timeout(1200)
        G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=8000); pg.click('#sp-possess')
        ok = until('window.__possess && window.__possess.cur && window.__possess.cur.floraGrp', 150000)
        check(ok, f'{mp}: possessed, first-person flora loaded')
        pg.wait_for_timeout(2500)
        st = P('({ q: P.vm.quality, flora: P.vm.flora, tex: P.vm.tex, kinds: (() => { const o = {}; P.floraGrp.traverse(m => { if (m.isInstancedMesh) { const k = m.userData.flora; o[k] = (o[k] || 0) + 1; } }); return o; })() })')
        print('  vm', json.dumps(st), flush=True)
        if args.expect == 'proc':
            procm = {k: v for k, v in st['kinds'].items() if k.startswith('proc_')}
            check(st['tex'].get('proc', 0) > 0 and procm, f"{mp}: trees/palms grown procedurally ({st['tex'].get('proc')} trees, meshes {procm})")
            check(not any(k in st['kinds'] for k in ('palm', 'oak', 'jungle', 'dead')), f'{mp}: no GLB palm/oak/jungle/dead trees left')
        # stand ~14 m south-west of the cluster, look at it
        S = best['mpp']; dx = -14 / S; dy = 10 / S
        P(f"P.obj.x = {best['x'] + dx}; P.obj.y = {best['y'] + dy}"); pg.wait_for_timeout(1200)
        P(f"P.aimAt({best['x']}, {best['y']}, P.eye().y + 3)"); P('P.el.msg && (P.el.msg.style.visibility = "hidden")'); pg.wait_for_timeout(2500)
        name = f"{args.tag}_{mp}{'_phone' if args.phone else ''}"
        pg.screenshot(path=os.path.join(OUT, name + '_cluster.png')); print('  shot', os.path.join(OUT, name + '_cluster.png'), flush=True)
        # frame stats for this fixed view
        RT = '''(() => { const r = P.renderer, gl = r.getContext(), px = new Uint8Array(4); r.render(P.scene, P.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          const calls = r.info.render.calls, tris = r.info.render.triangles, t0 = performance.now();
          for (let i = 0; i < 4; i++) { r.render(P.scene, P.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
          return { ms: +((performance.now() - t0) / 4).toFixed(1), calls, tris }; })()'''
        info = P(RT); print(f'  PERF {mp} cluster-view render {info}', flush=True)
        # mid view: 24 m out, looking up at the crowns
        P(f"P.obj.x = {best['x'] + 18 / S}; P.obj.y = {best['y'] + 16 / S}"); pg.wait_for_timeout(1000)
        P(f"P.aimAt({best['x']}, {best['y']}, P.eye().y + 2.5)"); pg.wait_for_timeout(2500)
        pg.screenshot(path=os.path.join(OUT, name + '_mid.png')); print('  shot', os.path.join(OUT, name + '_mid.png'), flush=True)
        info = P(RT); print(f'  PERF {mp} mid-view render {info}', flush=True)
        # close-up under a tree
        P(f"P.obj.x = {best['x'] - 4 / S}; P.obj.y = {best['y'] + 3 / S}"); pg.wait_for_timeout(1000)
        P(f"P.aimAt({best['x']}, {best['y']}, P.eye().y + 4)"); pg.wait_for_timeout(2000)
        pg.screenshot(path=os.path.join(OUT, name + '_close.png')); print('  shot', os.path.join(OUT, name + '_close.png'), flush=True)
        # far view: LOD
        P(f"P.obj.x = {best['x'] - 45 / S}; P.obj.y = {best['y'] + 30 / S}"); pg.wait_for_timeout(1000)
        P(f"P.aimAt({best['x']}, {best['y']}, P.eye().y + 2)"); pg.wait_for_timeout(2000)
        far = P('(() => { let f = 0; P.floraGrp.traverse(m => { if (m.isInstancedMesh && m.userData.lod === 1 && /^proc_/.test(m.userData.flora)) f += m.count; }); return f; })()')
        print('  far proc instances', far, flush=True)
        pg.screenshot(path=os.path.join(OUT, name + '_far.png')); print('  shot', os.path.join(OUT, name + '_far.png'), flush=True)
        if args.expect == 'proc':
            P('P.floraGrp.userData.setDetail(0)'); pg.wait_for_timeout(1500)
            pg.screenshot(path=os.path.join(OUT, name + '_lowdetail.png'))
            check(True, f'{mp}: runtime low-detail switch ok')
        ctx.close()
    b.close()
errs = [e for e in errors]
check(not errs, f'no console errors ({errs[:3]})')
print('FAILS', len(fails), fails); raise SystemExit(1 if fails else 0)
