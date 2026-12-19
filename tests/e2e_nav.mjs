// El Morro navmesh for hunting bugs (t141, recast-navigation).
//   The navmesh is built in a worker from the carved fort heights; a bug outside the fort hunting a survivor inside
//   takes the walkable route (the sally port) instead of climbing the wall, with no wall-height jumps along its track.
// Usage: npm run build && node tests/e2e_nav.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'nav'); mkdirSync(OUT, { recursive: true });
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
  console.log('El Morro navmesh (recast)');
  await pg.goto(base); await pg.waitForSelector('.mode-pick[data-mode="overrun"]', { timeout: 30000 });
  await pg.click('.mode-pick[data-mode="overrun"]'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  check(await until(() => !!window.__possess.cur.state().nav, 120000), 'the navmesh is built (in a worker, after the fort)');
  const n0 = (await st()).nav;
  console.log(`  · ${n0.tris} input triangles, ${n0.ms} ms in the worker`);

  // survivor inside the fort (by the sally port's inner end), a bug out on the esplanade to the west
  const IN = [2470, 1608], OUT = [2150, 1680];
  const hostile = await E(([IN, OUT]) => {
    const ov = window.__overrun; ov.teleport(IN[0], IN[1]);
    ov.killMobs(); ov.spawnNear('scavenger', 1, 40); const e = [...ov.ov.mobs].find((q) => q.alive); e.x = OUT[0]; e.y = OUT[1]; e.hp = e.maxHp = 1e6;
    window.__navBug = e; return true;
  }, [IN, OUT]);
  if (process.env.DBG) console.log('  · plan', JSON.stringify(await E(([IN, OUT]) => { const c = window.__possess.cur, P = window.__overrun.navPath(OUT[0], OUT[1], IN[0], IN[1]), h = []; for (let x = 2340; x <= 2480; x += 10) h.push(x + ':' + c.groundAt(x, 1600).toFixed(1)); return { P: P?.map((q) => [Math.round(q.x), Math.round(q.y), c.groundAt(q.x, q.y).toFixed(1)]), h, hIn: c.groundAt(IN[0], IN[1]) }; }, [IN, OUT])));
  const track = [];
  for (let i = 0; i < 160; i++) {
    await pg.waitForTimeout(250);
    const p = await E(() => { const e = window.__navBug, c = window.__possess.cur, u = window.__overrun.state().players[0].unit; return { x: e.x, y: e.y, h: c.groundAt(e.x, e.y), d: Math.hypot(e.x - u.x, e.y - u.y) * 0.125 }; });
    track.push(p); if (p.d < 3) break;
  }
  const last = track[track.length - 1], ov = await E(() => ({ nav: window.__overrun.ov.navSteps, q: window.__possess.cur.state().nav }));
  console.log('  · track', track.filter((_, i) => i % 6 === 0).map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}@${p.h.toFixed(1)}`).join(' '));
  check(hostile && ov.nav > 0 && ov.q.found > 0, `the bug follows navmesh routes (${ov.nav} routed steps, ${ov.q.found}/${ov.q.queries} plans reached the survivor)`);
  check(last.d < 3, `it reaches the survivor (${last.d.toFixed(1)} m)`);
  let worst = 0; for (let i = 1; i < track.length; i++) { const a = track[i - 1], b = track[i], dd = Math.hypot(b.x - a.x, b.y - a.y) * 0.125; if (dd > 0.2) worst = Math.max(worst, Math.abs(b.h - a.h) / dd); }
  { let wi = 0, w = 0; for (let i = 1; i < track.length; i++) { const a = track[i - 1], b = track[i], dd = Math.hypot(b.x - a.x, b.y - a.y) * 0.125; if (dd > 0.2 && Math.abs(b.h - a.h) / dd > w) { w = Math.abs(b.h - a.h) / dd; wi = i; } } if (process.env.DBG) console.log('  · worst at', JSON.stringify(track.slice(Math.max(0, wi - 2), wi + 2))); }
  check(worst < 1.6, `…without climbing walls (steepest step along its track ${worst.toFixed(2)} m/m)`);
  check(track.some((p) => p.x > 2260 && p.x < 2410 && Math.abs(p.y - 1609) < 28), '…by way of the sally port');
} catch (e) { fails++; console.error('ERROR', e); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
