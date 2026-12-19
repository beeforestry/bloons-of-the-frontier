// Rapier debris physics in first person (t139).
//   The static world becomes trimesh colliders; a killed bug breaks into rigid bodies that fall, collide with the
//   real deck/walls (never through them) and settle; ?phys=0 falls back to the old analytic bounce.
// Usage: npm run build && node tests/e2e_phys.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'phys'); mkdirSync(OUT, { recursive: true });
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
// kill a bug 5 m in front of the eye (in view, so it breaks apart) and return where its pieces are over time
const kill = async () => {
  await E(() => { const ov = window.__overrun; ov.killMobs(); ov.spawnNear('scavenger', 1, 40); const e = [...ov.ov.mobs].find((q) => q.alive), c = window.__possess.cur; c.aimAt(e.x, e.y, c.groundAt(e.x, e.y) + 0.5); window.__vic = e; });
  await frames(4);
  await E(() => { const e = window.__vic; e.takeDamage(window.__game.g, 1e9, 'ballistic', null, {}); });
  // every frame until the pieces are gone (headless runs ~1-2 fps), the same pieces in order
  return E(() => new Promise((r) => {
    const c = window.__possess.cur, d = c.deathParts, ps = d.live.slice(), track = []; let n = 0;
    const f = () => {
      // one entry per piece (null once it has expired), so piece i is the same piece in every frame
      track.push(ps.map((p) => { if (!d.live.includes(p)) return null; const q = p.m.position; return { x: q.x, y: q.y, z: q.z, g: c.groundAt(q.x / 0.125, q.z / 0.125), body: !!p.body }; }));
      if (++n > 40 || track[track.length - 1].every((q) => !q)) r(track.filter((t) => t.some(Boolean))); else requestAnimationFrame(f);
    };
    f();
  }));
};
try {
  console.log('Debris physics (Rapier, El Morro)');
  await start('?fpq=high');
  check(await until(() => window.__possess.cur.state().phys?.ready, 60000), 'Rapier loads (lazily, its own chunk)');
  await until(() => window.__possess.cur.state().occl.tris > 100000, 90000); // the fort is in the scene
  const t0 = Date.now(); await E(() => { const p = window.__possess.cur.phys; while (p.pending) p.pump(1e4); });
  const p0 = (await st()).phys;
  check(p0.statics > 50 && p0.tris > 100000, `the world is colliders (${p0.statics} trimeshes, ${(p0.tris / 1000).toFixed(0)}k tris, ${p0.buildMs} ms to build)`);
  const tr = await kill(), first = tr[0] ?? [];
  check(first.length >= 2 && first.every((q) => q?.body), `the dead bug breaks into ${first.length} rigid bodies`);
  let moved = 0; for (const f of tr) f.forEach((q, i) => { const a = first[i]; if (q && a) moved = Math.max(moved, Math.hypot(q.x - a.x, q.y - a.y, q.z - a.z)); });
  check(moved > 0.3, `…they fly and tumble (moved up to ${moved.toFixed(2)} m)`);
  const under = tr.flat().filter((q) => q && q.y < q.g - 0.5);
  check(!under.length, `…and never sink through the ground (${under.length} samples below it)`);
  await shot('debris');
  const s1 = (await st()).phys;
  check(s1.made >= first.length, `bodies made: ${s1.made}, alive: ${s1.bodies}`);
  // fallback: physics off
  await start('?fpq=high&phys=0');
  const s2 = await st();
  check(s2.phys === null, '?phys=0 turns it off');
  const tr2 = await kill(), f2 = tr2[0] ?? [];
  check(f2.length >= 2 && f2.every((q) => q && !q.body), `…and pieces use the old bounce (${f2.length})`);
} catch (e) { fails++; console.error('ERROR', e); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
