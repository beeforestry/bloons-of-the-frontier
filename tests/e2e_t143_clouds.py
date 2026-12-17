"""t143 e2e: procedural drifting clouds in the first-person sky on El Morro + Isla de Cabras.
Checks: the 'clouds' dome exists inside the sky group (and follows the eye), its time uniform advances, the sky
pixels change over a few seconds (drift), hiding the clouds changes the sky (they are drawn), no shader/console errors.
Screenshots -> screenshots/t143/<tag>_*.png. Prints render time of a sky view (with / without clouds).
Usage: /workspace/.venv-pw/bin/python tests/e2e_t143_clouds.py [--dist DIR | --url URL] [--tag local] [--phone] [--q high] [--maps morro,tropical] [--expect none]"""
import argparse, functools, http.server, json, math, os, socketserver, threading
from playwright.sync_api import sync_playwright
from PIL import Image, ImageChops
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--url'); ap.add_argument('--dist', default=''); ap.add_argument('--tag', default='local'); ap.add_argument('--phone', action='store_true')
ap.add_argument('--maps', default='morro,tropical'); ap.add_argument('--q', default='high'); ap.add_argument('--expect', default='clouds'); args = ap.parse_args()
OUT = os.path.join(ROOT, 'screenshots', 't143'); os.makedirs(OUT, exist_ok=True)
if args.url: URL = args.url if args.url.endswith('/') or args.url.endswith('.html') else args.url + '/'
else:
    class Q(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a): pass
    httpd = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Q, directory=args.dist or os.path.join(ROOT, 'dist'))); httpd.daemon_threads = True
    threading.Thread(target=httpd.serve_forever, daemon=True).start(); URL = f'http://127.0.0.1:{httpd.server_address[1]}/index.html'
IGNORE = ('Failed to load resource', 'WebGL context lost', 'no image data found', 'GPU stall', 'peerjs', 'PeerJS', 'poly-decomp')
errors, fails = [], []
def check(c, msg):
    print(('  ok  ' if c else '  FAIL ') + msg, flush=True)
    if not c: fails.append(msg)
SPOTS = {'morro': (1700, 1500), 'tropical': (700, 1320)}
VIEW = {'morro': None, 'tropical': (1100, 2300)}  # Cabras: stand out by the shore for an open sky
RT = '''(() => { const r = P.renderer, gl = r.getContext(), px = new Uint8Array(4); r.render(P.scene, P.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  const calls = r.info.render.calls, t0 = performance.now();
  for (let i = 0; i < 6; i++) { r.render(P.scene, P.camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); }
  return { ms: +((performance.now() - t0) / 6).toFixed(1), calls }; })()'''
def skydiff(a, b, w, h):
    ia = Image.open(a).convert('RGB').crop((0, int(h * 0.08), int(w * 0.75), int(h * 0.45)))
    ib = Image.open(b).convert('RGB').crop((0, int(h * 0.08), int(w * 0.75), int(h * 0.45)))
    d = ImageChops.difference(ia, ib).convert('L'); px = list(d.getdata())
    return sum(px) / len(px), sum(1 for v in px if v > 6) / len(px)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp in args.maps.split(','):
        vp = {'width': 390, 'height': 844} if args.phone else {'width': 1280, 'height': 760}
        ctx = b.new_context(**({'viewport': vp, 'device_scale_factor': 2, 'is_mobile': True, 'has_touch': True} if args.phone else {'viewport': vp}))
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')"); pg = ctx.new_page()
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in IGNORE) else None)
        pg.on('console', lambda m: errors.append('shader: ' + m.text) if 'shader' in m.text.lower() and ('error' in m.text.lower() or 'failed' in m.text.lower()) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        G = lambda js: pg.evaluate(f'(async () => {{ const H = window.__game; return await eval({json.dumps(js)}); }})()')
        P = lambda js: pg.evaluate(f'(() => {{ const P = window.__possess.cur, H = window.__game; return eval({json.dumps(js)}); }})()')
        sep = '&' if '?' in URL else '?'
        pg.goto(URL + sep + f'map={mp}&diff=medium' + ('' if args.phone else f'&fpq={args.q}'), timeout=90000); pg.wait_for_function('window.__game', timeout=60000); pg.wait_for_timeout(1500)
        G('H.sandbox(); H.addCredits(90000)'); sx, sy = SPOTS[mp]
        G('H.g.deployCd = {}'); G(f'H.deploy("odst", {sx}, {sy})'); pg.wait_for_timeout(1200)
        G('H.selectSquad(H.g.squads.length - 1)'); pg.wait_for_selector('#sp-possess', timeout=8000); pg.click('#sp-possess')
        pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.floraGrp', timeout=180000, polling=200); pg.wait_for_timeout(2500)
        if VIEW[mp]: P(f'P.obj.x = {VIEW[mp][0]}; P.obj.y = {VIEW[mp][1]}'); pg.wait_for_timeout(1000)
        P('P.el.msg && (P.el.msg.style.visibility = "hidden")')
        sd = P('P.sunDir.toArray()'); yaw_away = math.atan2(-sd[0], -sd[2]) + math.pi * 0.8
        P(f'P.yaw = {yaw_away}; P.pitch = {0.42 if args.phone else 0.5}'); pg.wait_for_timeout(1200)
        has = P('!!P.sky.getObjectByName("clouds")')
        tag = f"{args.tag}_{mp}{'_phone' if args.phone else ('' if args.q == 'high' else '_' + args.q)}"
        if args.expect == 'none':
            check(not has, f'{mp}: no cloud dome in this build'); pg.screenshot(path=f'{OUT}/{tag}_away.png'); print('  PERF', mp, P(RT)); ctx.close(); continue
        check(has, f'{mp}: cloud dome present in the sky group (quality {P("P.vm.quality")})')
        anch = P('P.sky.position.distanceTo(P.camera.position)')
        check(anch < 0.01, f'{mp}: sky stays anchored to the eye (dist {anch:.3f})')
        t0 = P('P.sky.getObjectByName("clouds").userData.time()')
        s1 = f'{OUT}/{tag}_away.png'; pg.screenshot(path=s1)
        pg.wait_for_timeout(6000)
        t1 = P('P.sky.getObjectByName("clouds").userData.time()')
        s2 = f'{OUT}/{tag}_away_later.png'; pg.screenshot(path=s2)
        check(t1 > t0, f'{mp}: cloud time advances ({t0:.1f} -> {t1:.1f} s)')
        mean, frac = skydiff(s1, s2, *Image.open(s1).size)
        check(frac > 0.01, f'{mp}: clouds drift (sky pixels changed over 6 s: {frac*100:.1f}% of sky, mean diff {mean:.2f})')
        perf_on = P(RT)
        P('P.sky.getObjectByName("clouds").visible = false'); pg.wait_for_timeout(500)
        s3 = f'{OUT}/{tag}_noclouds.png'; pg.screenshot(path=s3); perf_off = P(RT)
        P('P.sky.getObjectByName("clouds").visible = true')
        mean2, frac2 = skydiff(s1, s3, *Image.open(s1).size)
        check(frac2 > 0.02, f'{mp}: clouds are drawn (sky differs with clouds hidden: {frac2*100:.1f}% of sky)')
        print(f'  PERF {mp} sky-view render with clouds {perf_on} | clouds hidden {perf_off}', flush=True)
        # looking toward the sun, slightly up
        P(f'P.yaw = {math.atan2(-sd[0], -sd[2])}; P.pitch = {0.5 if args.phone else 0.42}'); pg.wait_for_timeout(1200)
        pg.screenshot(path=f'{OUT}/{tag}_sun.png'); print('  shot', f'{OUT}/{tag}_sun.png', s1, flush=True)
        check(P('P.vm.shaderErrors') == 0, f'{mp}: no shader errors')
        ctx.close()
    b.close()
check(not errors, f'no console errors ({errors[:3]})')
print('FAILS', len(fails), fails); raise SystemExit(1 if fails else 0)
