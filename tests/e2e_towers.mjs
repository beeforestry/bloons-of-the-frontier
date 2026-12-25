// t229: the watch towers on both maps: walk up the stairs with W, stand in the cabin, stay behind its walls, come down again, walk under it.
// Usage: npm run build && node tests/e2e_towers.mjs [morro|tropical]   (DIST=dir to test another build, OUT=dir for screenshots)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 9800 + Math.floor(Math.random() * 600);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let fail = 0; const maps = process.argv.slice(2).filter((a) => /^(morro|tropical)$/.test(a)); if (!maps.length) maps.push('morro', 'tropical');
async function run(map) {
  const out = [], check = (ok, m) => { if (!ok) fail++; out.push(`  ${ok ? '✓' : '✗'} ${m}`); }, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 640, height: 400 } }); pg.setDefaultTimeout(60000); pg.on('pageerror', (e) => check(false, 'page error ' + e.message));
  try {
    await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=low&phys=0`); await pg.waitForFunction(() => window.__game);
    await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox?.(3, 400); g.waves.update = () => {}; g.res.load({ credits: 1e7, scrap: 1e6 }, true); H.deploy('marine', g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); }); await pg.waitForTimeout(700); await pg.evaluate(() => document.querySelector('#sp-possess').click());
    await pg.waitForFunction((m) => { const c = window.__possess?.cur; return c && (m !== 'morro' || c.fort) && !c.occl.pending && c.openProps && c.bump.count && !c.bump.pending; }, map); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => {
      const P = window.__possess.cur, g = P.g, o = P.obj, S = g.map.mpp, V = P.v2.constructor; window.requestAnimationFrame = () => 0; g.paused = true;
      const t = P.openProps.group.children.find((x) => x.name === 'openprop_ob_watch_tower'), k = t.scale.x, base = t.position.y; t.updateMatrixWorld(true);
      const world = (x, z) => { const p = new V(x / k, 0, z / k).applyMatrix4(t.matrixWorld); return [p.x / S, p.z / S]; }, inv = t.matrixWorld.clone().invert(), loc = () => { const p = new V(o.x * S, base, o.y * S).applyMatrix4(inv); return [+(p.x * k).toFixed(2), +(p.z * k).toFixed(2)]; };
      const H = () => { P.level(o.x, o.y); return +(P.standAt(o.x, o.y) - base).toFixed(2); }, put = (x, z) => { [o.x, o.y] = world(x, z); P.level(-1e4, -1e4); P.level(o.x, o.y); };
      const walk = (x, z, secs = 5) => { const [tx, ty] = world(x, z); for (let i = 0; i < secs * 60; i++) { P.level(o.x, o.y); const L = Math.hypot(tx - o.x, ty - o.y); if (L * S < 0.12) return true; const q = P.climbFilter((tx - o.x) / L, (ty - o.y) / L); o.manual = { mx: q[0], my: q[1], aim: 0, fire: false, sprint: false }; o.updateManual(g, 1 / 60, o.data.tiers[0], o.data.tiers[0].stats.speed); } return false; };
      const res = {}; const off = (x, z) => { const [a, b] = world(x, z); return P.standAt(a, b) - base; }; res.ground = [off(0.7, 3.6), off(0, -1.2)];
      put(0.7, 3.8); res.up = walk(0.7, 1.5); res.mid = H(); res.door = walk(0.7, -0.6); res.atDoor = [H(), loc()]; res.in = walk(-0.6, -1.6); res.cabin = [H(), loc()]; const eye = [o.x, o.y];
      res.held = [[-3, -1.6], [-0.6, -4], [3, -1.6], [-0.9, 2]].map(([x, z]) => { [o.x, o.y] = eye; H(); walk(x, z, 3); return [H(), loc()]; });
      [o.x, o.y] = eye; H(); res.back = walk(0.7, -0.6) && walk(0.7, 3.6); res.down = [H(), loc()];
      put(-0.6, -4); res.under = walk(-0.6, 1); res.low = [H(), loc()];
      put(-1.5, 1.2); walk(2.2, 1.2, 3); res.side = [H(), loc()];
      [o.x, o.y] = eye; return res;
    });
    check(r.up && r.mid > 1.3 && r.mid < 2.4, `half way up the stairs: ${r.mid} m`); check(r.door && r.in && Math.abs(r.cabin[0] - 3.5) < 0.1, `through the door into the cabin: ${JSON.stringify([r.atDoor, r.cabin])}`);
    check(r.held.every((h) => h[0] > 3.3), `its walls hold you: ${JSON.stringify(r.held)}`); check(r.back && r.down[0] < 0.8, `down the stairs again: ${JSON.stringify(r.down)}`);
    check(r.under && r.low[0] < 1, `and under it: ${JSON.stringify(r.low)}`); check(r.side[1][0] < 0.4, `not through the side of the stairs: ${JSON.stringify(r.side)}`);
  } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  await b.close(); console.log(`— ${map}\n${out.join('\n')}`);
}
await Promise.all(maps.map(run)); console.log(fail ? `FAIL ${fail}` : 'PASS'); process.exit(fail ? 1 : 0);
