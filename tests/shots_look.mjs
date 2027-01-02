// AAA look A/B (src/fps/grade.ts): El Morro day (survival), night (Hive Rounds) and dusk (Breakwater), each at
// ?grade=0 (old look) and with the grade + aerial perspective + lens pass, on high and medium. Fails on shader errors or
// when the look is not installed as expected. Usage: npm run build && node tests/shots_look.mjs [--quick] [--out dir]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const OUT = argv.includes('--out') ? argv[argv.indexOf('--out') + 1] : path.join(ROOT, 'screenshots', 'look'); mkdirSync(OUT, { recursive: true });
const port = 4800 + Math.floor(Math.random() * 500);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const MORRO = [
  { n: 'far', at: [1500, 1300], look: [2400, 1900], pitch: -0.06 },
  { n: 'walls', at: [2000, 1650], look: [2330, 1900], pitch: 0.02 },
  { n: 'sun', at: [1800, 1500], look: [1200, 1000], pitch: 0.04 },
];
const RUNS = [
  { n: 'day', map: 'morro', btn: '#ov-solo', views: MORRO },
  { n: 'night', map: 'morro', old: 'hive', views: MORRO.slice(0, 2) },
  { n: 'dusk', map: 'morro', old: 'breakwater', views: null },
];
const quick = argv.includes('--quick');
let fails = 0;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const run of quick ? RUNS.slice(0, 1) : process.env.ONLY ? RUNS.filter((r) => r.n === process.env.ONLY) : RUNS) for (const fpq of quick ? ['high'] : ['high', 'medium']) for (const g of ['0', '1']) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error' || /Shader Error|ERROR: 0:/.test(m.text())) errs.push(m.text()); });
  const E = (fn, a) => pg.evaluate(fn, a);
  await pg.goto(`http://127.0.0.1:${port}/?fpq=${fpq}&grade=${g}${process.env.QS ?? ''}`); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', run.map); await pg.selectOption('#ov-bots', '0'); await (run.old ? startOld(pg, run.old) : pg.click(run.btn));
  if (await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }).then(() => true, () => false)) await pg.click('.ov-pick[data-cls="marine"]');
  const t0 = Date.now(); while (Date.now() - t0 < 60000 && !(await E(() => !!window.__possess?.cur && (window.__overrun.state().phase === 'live' || !!window.__overrun.rounds?.())))) await pg.waitForTimeout(300);
  await pg.waitForTimeout(6000);
  await E(() => window.__overrun.noSpawn?.(true));
  const info = await E(() => { const c = window.__possess.cur; return { look: c.fpLook?.info ?? null, q: c.vm.quality, post: !!c.composer }; });
  const want = g === '1';
  if (!!info.look?.on !== want || (want && fpq === 'high' && info.look.vignette !== 'pass') || (want && fpq === 'medium' && info.look.vignette !== 'css')) { console.log('  unexpected look state', JSON.stringify(info)); fails++; }
  for (const v of run.views ?? [{ n: 'spawn' }]) {
    if (v.at) { await E((v) => { window.__overrun.teleport(v.at[0], v.at[1]); }, v); await pg.waitForTimeout(500);
      await E((v) => { const c = window.__possess.cur; c.aimAt(v.look[0], v.look[1], 40); c.pitch = v.pitch; }, v); }
    await pg.waitForTimeout(2500);
    await pg.screenshot({ path: path.join(OUT, `${run.n}_${v.n}_${fpq}_g${g}.png`) });
  }
  const se = await E(() => window.__possess.cur.vm.shaderErrors);
  const bad = errs.filter((e) => /Shader|WebGLProgram|ERROR: 0:/.test(e));
  console.log(`${run.n} fpq=${fpq} grade=${g}: look=${JSON.stringify(info.look)} shaderErrors=${se} glErrors=${bad.length}`, bad.slice(0, 2).map((e) => e.slice(0, 600)));
  if (se || bad.length) fails++;
  await ctx.close();
}
await browser.close(); srv.kill();
console.log(fails ? `FAIL ${fails}` : 'OK'); process.exit(fails ? 1 : 0);
