"""12-25 e2e: the Reactor pad building in first person on El Morro and Isla de Cabras (t231: our own model from buildings3d.ts again).
Checks tiers 0/1/2 use that model, sit on the ground, grow with each upgrade, and keep their tier accents on the model.
Usage: /workspace/.venv-pw/bin/python tests/e2e_reactor1225.py URL [OUT] [morro,tropical]"""
import os, sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1]; OUT = sys.argv[2]; os.makedirs(OUT, exist_ok=True)
MAPS = sys.argv[3].split(',') if len(sys.argv) > 3 else ['morro', 'tropical']
fails, errors, glb_reqs = [], [], []
def check(c, m):
    print(('  ok  ' if c else '  FAIL ') + m, flush=True)
    if not c: fails.append(m)
INFO = '''(() => { const P = window.__possess.cur, out = [];
 for (const [b, m] of P.padModels) { m.root.updateMatrixWorld(true);
  const S = m.root.position.x / b.x; let minY = Infinity, maxY = -Infinity, names = [], glbMesh = 0, tris = 0, emis = false;
  m.root.traverse((o) => { if (o.name === 'pad_foundation') return; if (!o.isMesh || !o.geometry) return;
   if (o.name.startsWith('fx_') || o.parent?.name?.startsWith('tierfx')) return;
   o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); minY = Math.min(minY, bb.min.y); maxY = Math.max(maxY, bb.max.y);
   names.push(o.name || o.parent?.name || '?'); if (o.material && o.material.isMeshStandardMaterial && o.material.map) { glbMesh++; const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; if (o.material.emissiveMap) emis = true; } });
  const gy = P.groundAt(b.x, b.y);
  let mn = [1e9, 1e9], mx = [-1e9, -1e9];
  out.push({ id: b.data.id, tier: b.tier, key: m.key, bottom: +(minY - gy).toFixed(2), top: +(maxY - gy).toFixed(2), textured: glbMesh, tris: Math.round(tris), emis, fx: !!m.fx, fxTop: (() => { let t = -Infinity; m.root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isLineSegments) && /^(reactor_core|reactor_ring|fx_core_glow|fx_steam|fx_arcs)$/.test(o.name)) { o.geometry.computeBoundingBox(); t = Math.max(t, o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).max.y - P.groundAt(b.x, b.y)); } }); return +t.toFixed(2); })(), x: b.x, y: b.y, S }); }
 return { pads: out, pads3d: P.vm.pads3d }; })()'''
LOOK = '''([x, y, d, side]) => { const P = window.__possess.cur; const S = P.S ?? 1;
  // stand d metres away on the given side, facing the pad
  const px = x + side * d / (P.scaleM ?? 1), py = y + d * 0.6 / (P.scaleM ?? 1);
  return null; }'''
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
    for mp in MAPS:
        print('===', mp, flush=True)
        ctx = b.new_context(viewport={'width': 1280, 'height': 720})
        ctx.add_init_script("localStorage.setItem('bof.tutorialDone','1')")
        pg = ctx.new_page()
        pg.on('request', lambda r: glb_reqs.append(r.url) if 'bldg_reactor' in r.url else None)
        pg.on('response', lambda r: print('   glb response', r.status, r.url.split('/')[-1]) if 'bldg_reactor' in r.url else None)
        pg.on('console', lambda m: errors.append(m.text) if m.type == 'error' and not any(k in m.text for k in ('favicon', 'WebGL', 'GPU stall', 'swiftshader')) else None)
        pg.on('pageerror', lambda e: errors.append(str(e)))
        pg.goto(URL + f'?map={mp}&diff=medium&fpq=high', wait_until='load', timeout=90000)
        pg.wait_for_function('window.__game', timeout=60000); pg.wait_for_timeout(800)
        E = lambda js: pg.evaluate(js)
        E("(() => { const H = window.__game; H.sandbox(); H.addCredits(90000); })()")
        pads = E("window.__game.pads()")
        check(E(f"window.__game.build(0, 'reactor')"), f'{mp}: build reactor on pad 0')
        E("window.__game.build(1, 'supply')")
        E("window.__game.g.deployCd = {}")
        dep = E(f"(() => {{ const H = window.__game, p = window.__game.pads()[0]; for (const [dx, dy] of [[0, 90], [90, 0], [-90, 0], [0, -90], [120, 120], [0, 140]]) if (H.deploy('odst', p.x + dx, p.y + dy)) return true; return false; }})()")
        check(dep, f'{mp}: deployed a trooper')
        pg.wait_for_timeout(1200)
        E("window.__game.selectSquad(window.__game.g.squads.length - 1)"); pg.wait_for_selector('#sp-possess', timeout=6000); pg.click('#sp-possess')
        pg.wait_for_function('window.__possess && window.__possess.cur && window.__possess.cur.scene', timeout=60000)
        pg.wait_for_timeout(3000)
        E("window.__game.finishBuilds()")
        for tier in [0, 1, 2]:
            if tier:
                E("(() => { const H = window.__game; H.g.buildings.forEach((b, i) => { if (!b.isHQ) H.upgradeBuilding(i); }); H.finishBuilds(); })()")
            try:
                pg.wait_for_function(f"() => [...window.__possess.cur.padModels].some(([b, m]) => b.data.id === 'reactor' && b.tier === {tier} && m.key === 'reactor:' + {tier} && m.model)", timeout=30000)
            except Exception as e:
                print('   wait failed', e)
            pg.wait_for_timeout(1500)
            info = E(INFO)
            r = [q for q in info['pads'] if q['id'] == 'reactor']
            print('   ', json.dumps(r), json.dumps(info['pads3d']))
            check(bool(r) and r[0]['tier'] == tier, f'{mp}: reactor at tier {tier}')
            check(bool(r) and info['pads3d'].get(f'proc:reactor:{tier}'), f'{mp}: tier {tier} reactor uses our own model ({r[0]["tris"] if r else 0} tris)')
            check(bool(r) and abs(r[0]['bottom']) < 0.25, f'{mp}: tier {tier} reactor seated on the ground (bottom {r[0]["bottom"] if r else "?"} m)')
            check(bool(r) and r[0]['fx'], f'{mp}: tier {tier} reactor accents present')
            check(bool(r) and r[0]['fxTop'] < r[0]['top'] + 0.6, f'{mp}: tier {tier} reactor accents seated on the model, not floating above it (accent top {r[0]["fxTop"] if r else "?"} m, model top {r[0]["top"] if r else "?"} m)')
            if tier: check(bool(r) and r[0]['top'] > prev_top + 0.05, f'{mp}: tier {tier} reactor taller than tier {tier-1} ({prev_top if tier else 0} -> {r[0]["top"] if r else "?"})')
            if r: prev_top = r[0]['top']
            side = 1 if tier != 1 else -1
            E(f"""(() => {{ const P = window.__possess.cur, H = window.__game, o = P.obj; const b = H.g.buildings.find((x) => x.data.id === 'reactor');
              const S = [...P.padModels].map(([bb, m]) => m.root.position.x / bb.x)[0]; const d = 9;
              o.x = b.x + (d / S) * 0.75 * {side}; o.y = b.y + (d / S) * 0.65; P.aimAt(b.x, b.y, P.groundAt(b.x, b.y) + 1.6); }})()""")
            pg.wait_for_timeout(1200)
            try:
                pg.screenshot(path=os.path.join(OUT, f'{mp}_reactor_t{tier}.png'), timeout=15000)
            except Exception:
                import base64
                d = pg.evaluate("document.querySelector('canvas').toDataURL('image/png')")
                open(os.path.join(OUT, f'{mp}_reactor_t{tier}.png'), 'wb').write(base64.b64decode(d.split(',')[1])); print('   canvas capture used')
        ctx.close()
    b.close()
check(not glb_reqs, f'the generated reactor is not downloaded ({len(glb_reqs)})')
check(not errors, f'no console errors {errors[:3]}')
print('FAILS', len(fails))
sys.exit(1 if fails else 0)
