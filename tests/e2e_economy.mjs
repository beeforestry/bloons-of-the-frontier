// t198: tower-defense income rules and the ✕ on the selection panel: each extra farm pays less, farms stop paying after PAY_SECONDS of a wave, kill rewards taper late.
// Usage: npm run build && node tests/e2e_economy.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const port = 6400 + Math.floor(Math.random() * 500), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
let fails = 0; const check = (ok, m) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };
const b = await chromium.launch();
for (const map of ['tropical', 'morro']) {
  console.log(map); const pg = await b.newPage({ viewport: { width: 1280, height: 720 } }), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium`); await pg.waitForFunction(() => window.__game);
  const r = await pg.evaluate(() => {
    const g = window.__game.g; g.res.add(50000); const F = [];
    for (let y = 40; y < g.map.height && F.length < 7; y += 40) for (let x = 40; x < g.map.width && F.length < 7; x += 40) { const s = g.placementSpot('unsc_depot', { x, y }); if (s) { const t = g.placeTower('unsc_depot', s); if (t) F.push(t); } }
    const share = F.map((t) => g.farmShare(t)), sorted = g.towers.filter((t) => t.t.farm).map((t) => g.farmShare(t)).sort((a, c) => c - a);
    F[6].upgrade(g, 0); const upgraded = g.farmShare(F[6]), first = g.farmShare(F[0]); F[6].owner = 1; const other = [g.farmShare(F[6]), g.farmShare(F[0])]; F[6].owner = F[0].owner;
    const w = g.waves, pay = []; w.start(g); for (const t of [1, 119, 121, 300]) { w.t = t; pay.push(g.payTime()); }
    const mul = [1, 25, 35, 50, 80].map((n) => { const i = w.index; w.index = n; const m = g.bountyMul; w.index = i; return +m.toFixed(2); });
    const early = [1, 10, 13, 16, 40].map((n) => { const i = w.index; w.index = n - 1; const m = g.waveBonusMul(); w.index = i; return +m.toFixed(2); });
    window.__sel = F[0].uid; return { early, n: F.length, share, sorted, upgraded, first, other, pay, mul };
  });
  check(r.n === 7 && r.sorted[0] === 1 && r.sorted.every((v, i, a) => !i || v <= a[i - 1]) && r.sorted[6] <= 0.25, `seven farms pay ${r.sorted.map((v) => Math.round(v * 100) + '%').join(' ')}`);
  check(r.upgraded === 1 && r.first < 1, 'the best farm always pays in full');
  check(r.other[0] === 1 && r.other[1] === 1, "another player's farms don't count against yours");
  check(r.pay.join() === 'true,true,false,false', 'farms and Supply Pads stop paying 120 s into a wave');
  check(r.mul[0] === 1 && r.mul[1] === 1 && r.mul[2] < 0.85 && r.mul[2] > 0.7 && r.mul[3] === 0.5 && r.mul[4] === 0.5, `kill rewards by wave 1/25/35/50/80: ×${r.mul.join(' ×')}`);
  check(r.early[0] === 1.75 && r.early[1] === 1.75 && r.early[2] > 1.3 && r.early[2] < 1.5 && r.early[3] === 1 && r.early[4] === 1, `wave bonus by wave 1/10/13/16/40: ×${r.early.join(' ×')}`);
  const p = await pg.evaluate(() => { const g = window.__game.g, t = g.towers.find((q) => q.uid === window.__sel); return window.__game.selectTower ? (window.__game.selectTower(g.towers.indexOf(t)), true) : false; });
  if (p) { await pg.waitForTimeout(700); const tx = await pg.evaluate(() => document.querySelector('.sp-share')?.textContent ?? ''); check(/Pays \d+% · about ¢\d+ a wave/.test(tx), `the panel says what it pays (“${tx}”)`); await pg.screenshot({ path: `/tmp/econ_${map}.png` }); } else console.log('  (no select hook)');
  check(!errs.length, 'no page errors ' + errs.slice(0, 2)); await pg.close();
}
for (const [name, width, height] of [['portrait phone', 390, 844], ['landscape phone', 844, 390], ['desktop', 1280, 720]]) {
  console.log('closing the tower panel: ' + name); const phone = name !== 'desktop', c = await b.newContext({ viewport: { width, height }, hasTouch: phone, isMobile: phone }), pg = await c.newPage(); await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  await pg.goto(`http://127.0.0.1:${port}/index.html?map=tropical&diff=medium`); await pg.waitForFunction(() => window.__game);
  await pg.evaluate(() => { const g = window.__game.g; g.res.add(5000); for (let y = 40; y < g.map.height && !g.towers.length; y += 40) for (let x = 40; x < g.map.width && !g.towers.length; x += 40) { const s = g.placementSpot('dart_monkey', { x, y }); if (s) g.placeTower('dart_monkey', s); } window.__game.selectTower(0); });
  const x = pg.locator('#sel-panel .sp-x'), cards = pg.locator('#tower-cards'); await x.waitFor({ state: 'visible', timeout: 5000 });
  const box = await x.boundingBox(); await pg.evaluate(() => { const p = document.querySelector('#sel-panel'); p.scrollTop = p.scrollHeight; }); const low = await x.boundingBox();
  check(box.width >= 44 && box.height >= 44 && Math.abs(low.y - box.y) < 14, 'the ✕ is thumb-sized and stays put while the panel scrolls');
  if (process.env.SHOT) await pg.screenshot({ path: `${process.env.SHOT}/x_${name.replace(' ', '_')}.png` });
  if (phone) await x.tap(); else await x.click(); await pg.waitForTimeout(400);
  check(!(await pg.locator('#sel-panel').isVisible()) && (await cards.isVisible()), 'closes, and the tower list is back');
  for (const [what, pick] of [['troop', () => { const g = window.__game.g, q = g.deploySquad('marine', { x: g.hq.x - 60, y: g.hq.y + 40 }); window.__game.selectSquad(g.squads.indexOf(q)); }], ['HQ', () => window.__game.selectHQ()]]) {
    await pg.evaluate(pick); await x.waitFor({ state: 'visible', timeout: 5000 }); if (phone) await x.tap(); else await x.click(); await pg.waitForTimeout(400);
    check(!(await pg.locator('#sel-panel').isVisible()), `the ${what} panel closes too`);
  }
  await c.close();
}
await b.close(); srv.kill(); console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
