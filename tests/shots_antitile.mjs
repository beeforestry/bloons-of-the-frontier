// Anti-tiling A/B: El Morro in first person at ?tile=0 (plain lookups) and ?tile=2 (cell variation + far blend + macro noise),
// same viewpoints. Fails on shader compile errors. Usage: npm run build && node tests/shots_antitile.mjs [--out dir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : path.join(ROOT, 'screenshots', 'antitile'); mkdirSync(OUT, { recursive: true });
const port = 4800 + Math.floor(Math.random() * 500);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const VIEWS = [
  { n: 'lawn', at: [1700, 1500], look: [2300, 1700], pitch: -0.18 },
  { n: 'walls', at: [2000, 1650], look: [2330, 1900], pitch: 0.02 },
  { n: 'bastion', at: [2330, 1960], look: [2100, 1800], pitch: -0.3 },
  { n: 'wallnear', at: [2260, 1830], look: [2330, 1960], pitch: 0.05 },
  { n: 'far', at: [1500, 1300], look: [2400, 1900], pitch: -0.06 },
];
let fails = 0;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const q of (argv.includes('--quick') ? ['0', '2'] : ['0', '1', '2'])) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error' || /Shader Error|ERROR: 0:/.test(m.text())) errs.push(m.text()); });
  const E = (fn, a) => pg.evaluate(fn, a);
  await pg.goto(`http://127.0.0.1:${port}/?fpq=high&tile=${q}${process.env.QS ?? ''}`); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-bots', '0'); await pg.click('#ov-solo');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
  const t0 = Date.now(); while (Date.now() - t0 < 60000 && !(await E(() => window.__overrun.state().phase === 'live' && window.__possess?.cur?.vm?.walls))) await pg.waitForTimeout(300);
  await E(() => window.__overrun.noSpawn(true));
  for (const v of VIEWS) {
    await E((v) => { window.__overrun.teleport(v.at[0], v.at[1]); }, v); await pg.waitForTimeout(500);
    await E((v) => { const c = window.__possess.cur; c.aimAt(v.look[0], v.look[1], 40); c.pitch = v.pitch; }, v);
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: path.join(OUT, `${v.n}_q${q}.png`) });
  }
  const se = await E(() => window.__possess.cur.vm.shaderErrors);
  const bad = errs.filter((e) => /Shader|WebGLProgram|ERROR: 0:/.test(e));
  console.log(`tile=${q}: shaderErrors=${se} glErrors=${bad.length}`, bad.slice(0, 2).map((e) => e.slice(0, 600)));
  if (se || bad.length) fails++;
  await ctx.close();
}
await browser.close(); srv.kill();
console.log(fails ? `FAIL ${fails}` : 'OK'); process.exit(fails ? 1 : 0);
