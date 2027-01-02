// Walls and structures that come apart, in the browser: first person on El Morro (Jolt), with ?phys=0, and the 2D map.
// The rules themselves (what breaks, saves, co-op) are in tests/blocks_unit.ts: npm run test:blocks.
// Usage: npm run build && node tests/e2e_blocks.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'blocks'); mkdirSync(OUT, { recursive: true });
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
  await pg.goto(base + q); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await until(() => !!window.__possess?.cur, 40000);
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
};
const wreck = () => E(() => window.__possess.cur.wreck3?.info() ?? null);
/** Stand by the ruin and wait until its model has been cut into blocks. */
const settle = async () => { await E(() => { const g = window.__game.g, s = g.blocks.list.find((q) => q.kind === 'ring' && g.map.blocks[q.ref].kind === 'ruin'); window.__ruin = s; window.__overrun.teleport(s.x, s.y + 14 / g.map.mpp); }); return until(() => !!window.__possess.cur.wreck3.views.get(window.__ruin)?.ready, 60000); };
/** Stand 9 m off the middle of a ruin's longest side, look at it, blow it up; what is left there? */
const breach = () => E(async () => {
  const g = window.__game.g, c = window.__possess.cur, s = g.blocks.list.find((q) => q.kind === 'ring' && g.map.blocks[q.ref].kind === 'ruin'), S = g.map.mpp, low = s.layout.blocks.map((b, i) => ({ b, i })).filter((q) => q.b.y - q.b.hy < 0.2);
  const alone = (q) => Math.min(...low.filter((o) => Math.abs(Math.sin(o.b.a - q.b.a)) > 0.5).map((o) => Math.hypot(o.b.x - q.b.x, o.b.z - q.b.z))); const k = low.sort((p, q) => alone(q) - alone(p))[0], x = s.x + k.b.x / S, y = s.y + k.b.z / S, L = Math.hypot(k.b.x, k.b.z), ux = k.b.x / L, uy = k.b.z / L;
  window.__overrun.teleport(x + (ux * 9) / S, y + (uy * 9) / S); window.__hole = { x, y, ux, uy }; const v = (a) => new a.constructor(a.x, a.y, a.z), from = v(c.camera.position); from.set(x * S + ux * 4, c.groundAt(x, y) + 1.1, y * S + uy * 4); const dir = v(from).set(-ux, 0, -uy);
  const ray = () => c.occl.hit(from, dir, 6)?.dist ?? null; while (c.occl.pending) c.occl.pump(1000); const before = { walk: g.walkable(x, y), ray: ray() };
  for (let i = 0; i < 3; i++) g.splash(x, y, 72, 60, 'explosive'); window.__ray = ray; return { before, left: s.n, all: s.up.length };
});
const after = () => E(() => { const h = window.__hole, c = window.__possess.cur; while (c.occl.pending) c.occl.pump(1000); return { walk: window.__game.g.walkable(h.x, h.y), ray: window.__ray() }; });
try {
  for (const [name, q] of [['Jolt', '?fpq=high'], ['no Jolt', '?fpq=medium&phys=0']]) {
    console.log(`Walls in first person (${name})`); await start(q);
    check(await until(() => !!window.__possess.cur.wreck3, 90000), 'the collapse view loads (lazily, its own chunk)');
    if (name === 'Jolt') { check(await until(() => window.__possess.cur.state().phys?.ready, 60000), 'Jolt is ready'); await E(() => { const p = window.__possess.cur.phys; while (p.pending) p.pump(1e4); }); }
    await until(() => (window.__possess.cur.wreck3?.info().views ?? 0) > 20, 180000); const w0 = await wreck(); check(w0.views > 20 && w0.opened === 0, `${w0.views} structures known, none touched`);
    check(await until(() => window.__possess.cur.wreck3.info().ready > 0, 60000), 'models are cut into blocks ahead of time'); check(await settle(), 'the wall ahead is ready before it is hit');
    const b = await breach(); await E(() => { const h = window.__hole, c = window.__possess.cur; c.aimAt(h.x, h.y, c.groundAt(h.x, h.y) + 1); }); await frames(6); await shot(`${name === 'Jolt' ? 'jolt' : 'plain'}-falling`);
    check(!b.before.walk && b.before.ray != null, 'the whole wall stops people and shots'); check(b.left < b.all, `${b.all - b.left} of ${b.all} blocks came down`);
    check(await until(() => window.__possess.cur.wreck3.jobs.length === 0 && window.__possess.cur.wreck3.falls.length === 0, 20000), 'the collapse is spread over a few frames'); const w1 = await wreck(); check(w1.late === 0, 'nothing had to be cut at the moment it was hit'); check(w1.chunks > 5 && (name !== 'Jolt' || w1.bodies > 5), `${w1.chunks} pieces fell (${w1.bodies} rigid bodies), ${w1.ms.toFixed(0)} ms the longest turn in one frame`); check(w1.live <= 64, 'never more than 64 at a time');
    check(await until(() => window.__possess.cur.wreck3.info().damaged.includes('ring'), 20000), 'the opening is drawn'); const a = await after(); check(a.walk && a.ray == null, 'one can walk and shoot through it');
    await pg.waitForTimeout(4000); await shot(`${name === 'Jolt' ? 'jolt' : 'plain'}-settled`);
  }
  console.log('On the map'); await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  check(await E(() => { const g = window.__game?.g; if (!g) return true; const p = g.props[0]; g.splash(p.x, p.y, 90, 200, 'explosive'); return !!p.gone; }), 'a prop is gone after a blast');
} catch (e) { fails++; console.log('  ✗', e); } finally { await browser.close(); srv?.kill(); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e)); if (bad.length) { fails++; console.log('  ✗ page errors:', bad.slice(0, 3).join(' | ')); }
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
