// Vehicle suspension in first person (t147).
//   Parked and driven vehicles sit on Jolt wheel rays cast onto the world colliders; on a slope the body pitches / rolls
//   to match it, and the driver's camera rides the body. ?phys=0 falls back to the terrain height under each wheel.
// Usage: npm run build && node tests/e2e_susp.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'susp'); mkdirSync(OUT, { recursive: true });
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
const start = async (q) => {
  await pg.goto(base + q); await pg.waitForSelector('.mode-pick[data-mode="overrun"]', { timeout: 30000 });
  await pg.click('.mode-pick[data-mode="overrun"]'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await until(() => !!window.__possess?.cur, 40000);
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
};
const sus = () => E(() => window.__possess.cur.suspState());
const deg = (r) => +(r * 180 / Math.PI).toFixed(1);
try {
  console.log('Vehicle suspension (Jolt, El Morro)');
  await start('?fpq=high');
  check(await until(() => { const p = window.__possess.cur.state().phys; return p?.ready && p.statics > 50 && p.pending === 0; }, 120000), 'Jolt world colliders built');
  await frames(4);
  const s0 = await sus();
  check(s0.jolt && s0.rays > 0, `wheels cast Jolt rays (${s0.rays} so far)`);
  check(s0.parked.length > 0 && s0.parked.every((p) => p.hits.length >= 4 && p.hits.every(Number.isFinite)), `${s0.parked.length} parked vehicles sit on their wheels (${s0.parked.map((p) => p.hits.length).join(', ')} contacts)`);
  check(s0.parked.every((p) => Math.abs(p.pitch) < 0.3 && Math.abs(p.roll) < 0.3), `…at sane angles (${s0.parked.map((p) => deg(p.pitch) + '°/' + deg(p.roll) + '°').join(', ')})`);
  // the body rests on what the wheels touch: ride height = mean contact height
  check(s0.parked.every((p) => Math.abs(p.y - p.hits.reduce((a, b) => a + b, 0) / p.hits.length) < 0.05), '…at the height of their wheel contacts');

  // a slope on the grounds: steepest smooth spot where Jolt and the terrain agree (no stair edges / wall tops)
  const slope = await E(() => {
    const c = window.__possess.cur, g = window.__game.g, S = 0.125, d = 1.6, best = { s: 0 };
    for (let y = 60; y < g.map.height - 60; y += 10) for (let x = 60; x < g.map.width - 60; x += 10) {
      if (g.isWaterAt?.(x, y)) continue;
      const t = c.groundAt(x, y), X = x * S, Z = y * S;
      const pts = [[X + d, Z], [X - d, Z], [X, Z + d], [X, Z - d]].map(([px, pz]) => [c.wheelGround(px, pz, t), c.groundAt(px / S, pz / S)]);
      if (pts.some(([a, b]) => Math.abs(a - b) > 0.06)) continue;
      const gx = (pts[0][0] - pts[1][0]) / (2 * d), gz = (pts[2][0] - pts[3][0]) / (2 * d), s = Math.hypot(gx, gz);
      if (s > Math.tan(4 * Math.PI / 180) && s < Math.tan(14 * Math.PI / 180) && s > best.s) Object.assign(best, { s, x, y, up: Math.atan2(gz, gx) });
    }
    return best.s ? { ...best, deg: +(Math.atan(best.s) * 180 / Math.PI).toFixed(1) } : null;
  });
  check(!!slope, `found a ${slope?.deg}° slope on the grounds at (${slope?.x}, ${slope?.y})`);

  // board the nearest parked vehicle
  const pk = await E(() => { const p = window.__game.g.parked[0]; return p ? { x: p.x, y: p.y, kind: p.kind } : null; });
  await E((p) => window.__overrun.teleport(p.x + 14, p.y), pk); await pg.waitForTimeout(600); await frames(3);
  await pg.keyboard.press('f');
  check(await until(() => window.__possess.cur.state().veh, 8000), `climbed into the ${pk?.kind}`);
  await frames(3);
  const flat = await sus();
  check(!!flat.me, 'the vehicle you drive has a suspension rig');

  if (slope) {
    // drive up the slope: start a few metres downhill, look uphill, hold W
    const S = 0.125, back = 3 / S, sx = slope.x - Math.cos(slope.up) * back, sy = slope.y - Math.sin(slope.up) * back;
    await E(([x, y]) => window.__overrun.teleport(x, y), [sx, sy]); await frames(3);
    await E((s) => { const c = window.__possess.cur; c.aimAt(s.x + Math.cos(s.up) * 80, s.y + Math.sin(s.up) * 80, c.groundAt(s.x, s.y) + 2); c.pitch = 0; }, slope);
    await pg.keyboard.down('w'); await pg.waitForTimeout(2500); await pg.keyboard.up('w');
    await frames(30);
    const on = await sus(), c = await E(() => ({ p: window.__possess.cur.pitch }));
    const tilt = Math.hypot(on.me.pitch, on.me.roll);
    check(tilt > (slope.deg * Math.PI / 180) * 0.35, `on the slope the body tilts ${deg(tilt)}° (pitch ${deg(on.me.pitch)}°, roll ${deg(on.me.roll)}°; ground ${slope.deg}°)`);
    check(on.me.pitch > 0.01, `…nose up, driving uphill (${deg(on.me.pitch)}°)`);
    check(Math.abs(on.cam.pitch - c.p) > 0.005, `…and the driver's view tips with it (${deg(on.cam.pitch - c.p)}° on top of your aim)`);
    await shot('uphill');
  }
  await pg.keyboard.press('f'); await until(() => !window.__possess.cur.state().veh, 6000);

  // ?phys=0: the same rigs on the terrain heights
  await start('?fpq=high&phys=0'); await frames(6);
  const s2 = await sus();
  check(!s2.jolt && s2.rays === 0 && s2.parked.length > 0 && s2.parked.every((p) => p.hits.every(Number.isFinite)), `?phys=0: parked vehicles still sit on their wheels, on terrain heights (${s2.parked.length})`);
} catch (e) { fails++; console.log('  ✗ threw:', e); }
await browser.close(); srv?.kill();
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
