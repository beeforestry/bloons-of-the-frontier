// Line of sight in first person (t137, three-mesh-bvh): walls stop shots.
//   The static world gets BVHs; a bug pinned behind a fort wall can't be picked by the crosshair or hit by the sim's
//   hitscan; the same bug in the open can; misses leave holes on the wall itself.
// Usage: npm run build && node tests/e2e_los.mjs [--url http://localhost:4173/] [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const urlArg = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
const SHOTS = !argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'los'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const st = () => E(() => window.__possess.cur.state());

try {
  console.log('Line of sight (El Morro, Overrun)');
  await pg.goto(base); await pg.waitForSelector('.mode-pick[data-mode="overrun"]', { timeout: 30000 });
  await pg.click('.mode-pick[data-mode="overrun"]'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  check(await until(() => { const o = window.__possess.cur.state().occl; return o.tris > 100000 && o.pending === 0; }, 90000), 'world meshes get BVHs, the fort included (built a few per frame)');
  const o0 = (await st()).occl;
  check(o0.tris > 100000, `the fort and terrain are indexed (${o0.meshes} meshes, ${(o0.tris / 1000).toFixed(0)}k tris, ${o0.buildMs} ms total)`);

  // find a wall 3-15 m away at eye height
  let wallDir = null, openDir = null;
  for (let i = 0; i < 24; i++) {
    await E((i) => { const c = window.__possess.cur; c.yaw = i * Math.PI / 12; c.pitch = 0.02; }, i); await frames(2);
    const w = (await st()).occl.wall;
    // a real cover wall: the bug 6 m past it must be hidden from the eye at its middle AND its top
    const vis = (yaw, m) => E(([yaw, m]) => { // [blocked, clear] for the segments eye -> a bug's middle and top at m metres
      const c = window.__possess.cur, eye = c.eye(), S = 0.125, x = (eye.x - Math.sin(yaw) * m) / S, y = (eye.z - Math.cos(yaw) * m) / S, gh = c.groundAt(x, y);
      const r = [0.6, 1.8].map((up) => { const to = { x: x * S - eye.x, y: gh + up - eye.y, z: y * S - eye.z }, len = Math.hypot(to.x, to.y, to.z);
        const d = new eye.constructor(to.x / len, to.y / len, to.z / len), h = c.occl.hit(eye, d, len); return h ? h.dist / len : 1; });
      return [r.every((k) => k < 0.8), r.every((k) => k > 0.97)];
    }, [yaw, m]);
    const hidden = w != null && w > 3 && w < 15 && (await vis(i * Math.PI / 12, w + 6))[0];
    if (!wallDir && hidden) wallDir = { yaw: i * Math.PI / 12, d: w };
    if (!openDir && (w == null || w > 25) && (await vis(i * Math.PI / 12, 8))[1]) openDir = { yaw: i * Math.PI / 12 };
  }
  check(!!wallDir, `a wall found along the crosshair${wallDir ? ` (${wallDir.d.toFixed(1)} m)` : ''}`);
  // a tough bug pinned 6 m behind that wall
  const put = async (yaw, m) => E(([yaw, m]) => {
    const c = window.__possess.cur, eye = c.eye(), S = 0.125, x = (eye.x - Math.sin(yaw) * m) / S, y = (eye.z - Math.cos(yaw) * m) / S;
    window.__overrun.killMobs(); window.__overrun.spawnNear('charger', 1, 40);
    const e = [...window.__overrun.ov.mobs].find((q) => q.alive); e.hp = e.maxHp = 1e6; window.__pin = { e, x, y };
    clearInterval(window.__pinT); window.__pinT = setInterval(() => { const p = window.__pin; p.e.x = p.x; p.e.y = p.y; }, 16);
    return { x, y };
  }, [yaw, m]);
  if (wallDir) {
    await put(wallDir.yaw, wallDir.d + 6); await frames(3);
    await E(() => { const c = window.__possess.cur, e = window.__pin.e; c.aimAt(e.x, e.y, c.groundAt(e.x, e.y) + 0.6); }); await frames(3);
    const s1 = await st();
    check(!s1.target && s1.occl.wall != null, `a bug behind the wall can't be picked by the crosshair (wall at ${s1.occl.wall} m)`);
    const hp0 = await E(() => window.__pin.e.hp);
    await E(() => window.__possess.cur.setFire(true)); await pg.waitForTimeout(2500); await frames(2); await E(() => window.__possess.cur.setFire(false));
    const hp1 = await E(() => window.__pin.e.hp), s2 = await st();
    check(hp1 === hp0, `shooting at it through the wall does no damage (${hp0} → ${hp1})`);
    check(s2.occl.blocks > 0, `the wall blocked ${s2.occl.blocks} crosshair picks`);
    await shot('wall_blocks');
  }
  check(!!openDir, 'an open direction found');
  if (openDir) {
    await put(openDir.yaw, 8); await frames(3);
    await E(() => { const c = window.__possess.cur, e = window.__pin.e; c.aimAt(e.x, e.y, c.groundAt(e.x, e.y) + 0.6); }); await frames(3);
    const s3 = await st();
    const hp0 = await E(() => window.__pin.e.hp);
    await E(() => window.__possess.cur.setFire(true)); await pg.waitForTimeout(2500); await frames(2); await E(() => window.__possess.cur.setFire(false));
    const hp1 = await E(() => window.__pin.e.hp);
    check(s3.target && hp1 < hp0, `the same bug in the open is picked and takes damage (${hp0} → ${Math.round(hp1)})`);
    await shot('open_hits');
  }
  await E(() => { clearInterval(window.__pinT); window.__overrun.killMobs(); });
} catch (e) {
  fails++; console.error('ERROR', e);
} finally {
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); srv?.kill();
  process.exit(fails ? 1 : 0);
}
