// t199: the Threat Brief can be hidden, stays hidden, folds itself during waves and comes back from its tab.
// Usage: npm run build && node tests/e2e_brief_hide.mjs   (SHOT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = 6900 + Math.floor(Math.random() * 90), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
let fails = 0; const check = (ok, m) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };
const b = await chromium.launch();
try {
  for (const map of ['tropical', 'morro']) {
    console.log(map); const c = await b.newContext({ viewport: { width: 1366, height: 768 } }), pg = await c.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
    const load = async () => { await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=hard`); await pg.waitForFunction(() => window.__game); await pg.evaluate(() => window.__game.skipTo(28)); await pg.waitForTimeout(700); };
    const head = pg.locator('#threat-brief .tb-head'), tab = pg.locator('#threat-brief .tb-tab'), x = pg.locator('#threat-brief .tb-x'), shot = (n) => (process.env.SHOT ? pg.screenshot({ path: `${process.env.SHOT}/brief_${map}_${n}.png` }) : null);
    await load(); check(await head.isVisible() && await x.isVisible(), 'open between waves, with an ✕'); await shot('open');
    await pg.evaluate(() => { window.__game.g.hq.health.hp = window.__game.g.hq.health.max = 1e6; window.__game.startWave(); }); await pg.waitForTimeout(700);
    const box = await tab.boundingBox(); check(!(await head.isVisible()) && box && box.height <= 32 && box.width < 200, `folds to a small tab during a wave (${Math.round(box?.width)}×${Math.round(box?.height)})`); await shot('wave');
    await tab.click(); await pg.waitForTimeout(400); check(await head.isVisible(), 'the tab opens it mid-wave');
    await x.click(); await pg.waitForTimeout(400); check(!(await head.isVisible()) && await tab.isVisible(), '✕ hides it');
    await load(); check(!(await head.isVisible()) && await tab.isVisible(), 'still hidden after a reload, between waves too');
    await tab.click(); await pg.waitForTimeout(400); check(await head.isVisible(), 'the tab brings it back');
    await pg.locator('[data-ct="plate"], [data-ct]').first().click(); await pg.waitForTimeout(300); check(await pg.evaluate(() => window.__game.g.contract !== 'neutral'), 'contracts still work');
    check(!errs.length, 'no page errors ' + errs.slice(0, 2)); await c.close();
  }
  console.log('phone'); const c = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }), pg = await c.newPage(); await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  await pg.goto(`http://127.0.0.1:${port}/index.html?map=tropical&diff=hard`); await pg.waitForFunction(() => window.__game); await pg.evaluate(() => window.__game.skipTo(28)); await pg.waitForTimeout(700);
  const chip = pg.locator('#tb-chip'), head = pg.locator('#threat-brief .tb-head'); await chip.tap(); await pg.waitForTimeout(400); check(await head.isVisible(), '📋 opens it');
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/brief_phone.png` });
  await pg.locator('#threat-brief .tb-x').tap(); await pg.waitForTimeout(400); check(!(await head.isVisible()), '✕ closes it');
} finally { await b.close(); srv.kill(); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
