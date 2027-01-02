// Craters in the browser: first person on El Morro and Isla de Cabras (Jolt), and with ?phys=0; the hole is really in the ground.
// The rules themselves (where, how big, saves, co-op) are in tests/craters_unit.ts: npm run test:craters.
// Usage: npm run build && node tests/e2e_craters.mjs [morro|tropical] [--url http://localhost:4173/] [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const urlArg = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
const only = ['morro', 'tropical'].find((m) => argv.includes(m)); // one map, so both can run side by side
const SHOTS = !argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'craters'); mkdirSync(OUT, { recursive: true });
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
/** Dig a hole 7 m in front of the player on open ground; how deep is it for feet, rays and the eye? */
const dig = () => E(() => {
  const g = window.__game.g, S = g.map.mpp, cr = g.craters; let at = null; for (let i = 0; i < 40000 && !at; i++) { const x = Math.random() * g.map.width, y = Math.random() * g.map.height; if (cr.free(x, y, 4) && g.walkable(x, y + 9 / S)) at = { x, y }; } if (!at) return null;
  window.__overrun.teleport(at.x, at.y + 8 / S); const c = window.__possess.cur, h0 = c.groundAt(at.x, at.y); window.__at = { ...at, h0 }; g.splash(at.x, at.y, 110, 300, 'explosive'); const k = cr.list.at(-1); window.__at.x = k.x; window.__at.y = k.y; return { r: k.r, d: k.d };
});
const seen = () => E(() => { const c = window.__possess.cur, S = window.__game.g.map.mpp, a = window.__at, V = c.camera.position.constructor; while (c.occl.pending) c.occl.pump(1000); const y = c.groundAt(a.x, a.y), h = c.occl.hit(new V(a.x * S, a.h0 + 3, a.y * S), new V(0, -1, 0), 9); return { feet: a.h0 - y, ray: h ? a.h0 - h.point.y : null, info: c.holes3?.info() }; });
/** The ground as it is drawn: every mesh's triangles, and the patches lying in the holes. */
const land = () => E(() => { const h = window.__possess.cur.holes3; let n = 7; const eat = (v) => { n = (Math.imul(n, 31) + v) | 0; }; const ground = h.meshes().map((m) => { n = 7; for (const v of m.geometry.index.array) eat(v); return n; }); const patches = h.group.children.filter((o) => o.name === 'crater_ground').map((o) => { n = 7; for (const v of o.geometry.attributes.position.array) eat(Math.round(v * 1000)); return n; }).sort(); return JSON.stringify([ground, patches]); });
/** Go on with the craters until they are done, without waiting for (slow) frames. */
const settled = () => E(() => { const c = window.__possess.cur, h = c.holes3; for (let i = 0; i < 20000; i++) { while (c.occl.pending) c.occl.pump(1000); if (!h.job && h.ver === window.__game.g.craters.ver) return true; h.update(); } return false; });
/** Put these craters there, then the next ones while the ground is still being worked out for the last, `n` steps into it. How often that was so. */
const quick = (lists, n) => E(([lists, n]) => { const c = window.__possess.cur, h = c.holes3, g = window.__game.g, S = g.map.mpp, a = window.__at; let busy = 0; h.dig = 0; for (const L of lists) { g.craters.load(L && L.map(([id, dx, r, d]) => [id, Math.round(a.x + dx / S), a.y, r, d])); const ver = h.ver; let k = 0; for (let i = 0; i < 5000 && k < n && h.ver === ver; i++) { while (c.occl.pending) c.occl.pump(1000); h.update(); if (h.job) k++; } if (h.job) busy++; } h.dig = 5; return busy; }, [lists, n]);
try {
  for (const [name, q, map] of [['El Morro, Jolt', '?fpq=high', 'morro'], ['Isla de Cabras, no Jolt', '?fpq=medium&phys=0', 'tropical']]) {
    if (only && only !== map) continue;
    console.log(name); await start(q, map); check(await until(() => !!window.__possess.cur.holes3, 90000), 'the crater view loads (lazily, its own chunk)'); await until(() => !window.__possess.cur.occl.pending, 240000); await frames(4);
    await settled(); const land0 = await land();
    const k = await dig(); check(!!k, `a hole ${k?.r.toFixed(1)} m wide and ${k?.d.toFixed(1)} m deep`); await E(() => { const a = window.__at, c = window.__possess.cur; c.aimAt(a.x, a.y, c.groundAt(a.x, a.y)); }); check(await until(() => (window.__possess.cur.holes3.info().cutMeshes ?? 0) > 0, 90000), 'the ground is opened'); await frames(6); await shot(map + '-fresh');
    const v = await seen(); check(v.feet > k.d * 0.6, `feet stand ${v.feet.toFixed(2)} m lower`); check(v.ray != null && Math.abs(v.ray - v.feet) < 0.15, `and shots land there too (${v.ray?.toFixed(2)} m)`); check(v.info.ms < 400, `${v.info.ms} ms for the slowest change`);
    await pg.waitForTimeout(3000); await shot(map + '-later'); const p0 = await st(); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyW'); await shot(map + '-inside'); check(!!p0, 'one can walk into it');
    const A = [[900, 0, 300, 70]], B = [[900, 0, 360, 80], [901, 6.5, 200, 50]], C = [[900, 0, 360, 80], [902, -6, 220, 55]];
    await quick([C], 0); await settled(); const calm = await land(); await quick([A], 1); await settled(); const busy = await quick([B, null, A, C, B, C], 9); await settled(); check(busy > 2 && (await land()) === calm, `blasts while the ground is being opened (${busy} times) leave the same ground as one after the other`);
    await E(() => { window.__game.g.craters.load(null); }); check(await until(() => window.__possess.cur.holes3.info().cutMeshes === 0, 20000), 'filled in again'); const w = await seen(); check(Math.abs(w.feet) < 0.02 && Math.abs(w.ray) < 0.12, 'the old ground is back'); await settled(); check((await land()) === land0, 'to the last triangle');
  }
} catch (e) { fails++; console.log('  ✗', e); } finally { await browser.close(); srv?.kill(); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e)); if (bad.length) { fails++; console.log('  ✗ page errors:', bad.slice(0, 3).join(' | ')); }
console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
