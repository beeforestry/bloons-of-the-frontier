// Big groups in the browser: a horde in first person led by Detour Crowd on the navmesh, on both maps.
// The rules themselves (posts, lanes, hordes, co-op) are in tests/crowd_unit.ts: npm run test:crowd.
// Usage: npm run build && node tests/e2e_crowd.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'crowd'); mkdirSync(OUT, { recursive: true });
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
const start = async (q, map) => {
  await pg.goto(base + q); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await until(() => !!window.__possess?.cur, 40000);
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
};
/** A pack of 40 comes from 22 m away; how deep do they stand in each other over the next `s` seconds? */
const siege = (s) => E(async (s) => {
  const g = window.__game.g, ov = g.overrun, S = g.map.mpp, u = window.__possess.cur.obj, seen = []; for (let i = 0; i < 40; i++) { const a = i * 0.157, d = (18 + (i % 4) * 3) / S, at = { x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d }; if (g.walkable(at.x, at.y)) ov.spawnMob(['scavenger', 'hunter', 'scavenger', 'charger'][i % 4], at, 500); }
  const t0 = performance.now(); while (performance.now() - t0 < s * 1000) { await new Promise((r) => setTimeout(r, 200)); u.health.hp = u.health.max; const L = g.enemies.filter((e) => e.alive && e.hunt); let w = 0; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) w = Math.max(w, 1 - (Math.hypot(L[i].x - L[j].x, L[i].y - L[j].y) * S) / (ov.bodyM(L[i]) + ov.bodyM(L[j]))); seen.push(w); }
  seen.sort((a, b) => a - b); return { mean: seen.reduce((a, b) => a + b, 0) / seen.length, p90: seen[Math.floor(seen.length * 0.9)], n: g.enemies.filter((e) => e.alive).length, detour: g.crowds.engine?.stats ?? null };
}, s);
try {
  for (const map of ['morro', 'tropical']) {
    console.log(map); await start('?fpq=medium', map); check(await until(() => !!window.__game.g.crowds.engine, 120000), 'the navmesh is in and Detour Crowd has taken over');
    const v = await siege(12); await shot(map + '-horde'); check(v.n > 15, `${v.n} of the pack still there`); check(v.detour?.agents > 10, `Detour leads ${v.detour?.agents}, ${v.detour?.ms.toFixed(2)} ms a step`); check(v.mean < 0.15 && v.p90 < 0.35, `deepest overlap ${(v.mean * 100).toFixed(0)}% on average, ${(v.p90 * 100).toFixed(0)}% nine times out of ten`);
  }
} catch (e) { fails++; console.log('  ✗', e); } finally { await browser.close(); srv?.kill(); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e)); if (bad.length) { fails++; console.log('  ✗ page errors:', bad.slice(0, 3).join(' | ')); }
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
