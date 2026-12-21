// Combat-feel screenshots (AAA pass): firing into an El Morro wall (sparks + holes + barrel smoke), mid-reload,
// and a kill FOV punch. Also counts real wall-spark bursts from the game's own hitscan (not a synthetic burst).
// Usage: npm run build && node tests/shots_feel.mjs [--out dir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : path.join(ROOT, 'screenshots', 'feel'); mkdirSync(OUT, { recursive: true });
const port = 4800 + Math.floor(Math.random() * 500);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let fails = 0;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage(), errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
const E = (fn, a) => pg.evaluate(fn, a);
try {
  await pg.goto(`http://127.0.0.1:${port}/?fpq=high`); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-bots', '0'); await pg.click('#ov-solo');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
  const t0 = Date.now(); while (Date.now() - t0 < 60000 && !(await E(() => window.__overrun.state().phase === 'live' && window.__possess?.cur?.vm?.walls))) await pg.waitForTimeout(300);
  await E(() => window.__overrun.noSpawn(true));
  await E(() => window.__overrun.teleport(2260, 1830)); await pg.waitForTimeout(500);
  await E(() => { const c = window.__possess.cur; c.aimAt(2330, 1960, 40); c.pitch = 0.05; });
  await pg.waitForTimeout(2500);
  await E(() => window.__possess.cur.setFire(true));
  let s = 0; const t1 = Date.now(); while (Date.now() - t1 < 15000 && s < 8) { await pg.waitForTimeout(200); s = await E(() => window.__possess.cur.state().feel.sparks); }
  console.log(`wall sparks from real shots: ${s}, wall ${await E(() => window.__possess.cur.state().occl.wall)}`);
  if (!(s > 0)) { fails++; console.log('  ✗ no sparks from firing at the wall'); }
  // hold the live sparks / smoke still for the picture
  await E(() => { const c = window.__possess.cur; for (const x of c.sparks.live) x.t = x.life = 3; for (const q of c.smoke.pool) if (q.t > 0) { q.t = q.life = 3; q.v.multiplyScalar(0.05); } c.setFire(false); });
  await pg.screenshot({ path: path.join(OUT, 'wall_sparks.png') });
  await E(() => { const c = window.__possess.cur; c.perkKit.mag.left = 3; c.perkKit.reload(); });
  await pg.waitForTimeout(700);
  await pg.screenshot({ path: path.join(OUT, 'reload_mid.png') });
} catch (e) { fails++; console.error(e); }
if (errs.length) { fails++; console.log(errs.slice(0, 3)); }
console.log(fails ? `${fails} failed` : 'ok');
await browser.close(); srv.kill(); process.exit(fails ? 1 : 0);
