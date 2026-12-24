// t218: tower defense played from first person: build bar with faction tabs, credits, road barriers, upgrade / sell,
// start wave, next trooper when yours falls, and the same from a possessed tower and on a touch screen.
// Usage: DIST=<plain build> OUT=<dir> node tests/e2e_fp_defense.mjs [tropical|morro] [touch|tower|pad]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const [map = 'tropical', mode = 'desk'] = process.argv.slice(2), touch = mode === 'touch', tower = mode === 'tower';
const DIST = process.env.DIST ?? path.join(ROOT, 'dist'), OUT = process.env.OUT ?? path.join(ROOT, 'screenshots', 'fp_defense'); mkdirSync(OUT, { recursive: true });
const port = 4300 + Math.floor(Math.random() * 400), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', DIST], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 700));
let fails = 0; const check = (ok, m) => { console.log(ok ? '  ✓' : '  ✗', m); if (!ok) fails++; };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await br.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 660 } });
await ctx.addInitScript(() => { localStorage.setItem('bof.tutorialDone', '1'); });
const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => pg.screenshot({ path: path.join(OUT, `${map}_${mode}_${n}.png`) });
const until = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(120); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const press = async (k) => { await pg.keyboard.press(k); await frames(); };
const tap = async (sel) => { const b = await pg.locator(sel).boundingBox(); await pg.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await frames(); };
const S = () => E(() => { const g = window.__game.g, c = window.__possess.cur; return { n: g.towers.length, cash: g.res.credits, bar: g.barriers.length, fp: !!c, build: c?.build && { on: c.build.active, id: c.build.id, ok: c.build.ok, why: c.build.why, spots: c.build.spots.length, tab: c.build.ov.tab }, focus: c?.towerMenu?.focus?.data.id ?? null, uid: c?.obj?.uid }; });
/** Look at a buildable marker a few metres off, and wait until the ghost says yes. */
const aimSpot = async () => {
  await until(() => window.__possess.cur.build.spots.length > 0);
  await E(() => { const c = window.__possess.cur, o = c.obj, S = c.g.map.mpp ?? 0.05, q = [...c.build.spots].filter((p) => Math.hypot(p.x - o.x, p.y - o.y) * S < 20).sort((a, b) => Math.abs(Math.hypot(a.x - o.x, a.y - o.y) * S - 7) - Math.abs(Math.hypot(b.x - o.x, b.y - o.y) * S - 7))[0]; if (q) { window.__q = q; c.aimAt(q.x, q.y, c.groundAt(q.x, q.y)); } });
  return until(() => window.__possess.cur.build.ok, null, 6000);
};
try {
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-defense:not([disabled])'); await pg.click('#menu-defense'); await pg.click(`#maps [data-map=${map}]`);
  await pg.waitForFunction(() => window.__game?.freeCells);
  await E((tower) => {
    const T = window.__game, g = T.g, p = g.paths[0], q = p.at(p.length * 0.6); T.addCredits(5000);
    if (tower) { const c = T.freeCells().map((c) => ({ c, q: g.grid.cellCenter(c[0], c[1]) })).sort((a, b) => Math.hypot(a.q.x - q.x, a.q.y - q.y) - Math.hypot(b.q.x - q.x, b.q.y - q.y)); for (const x of c) { T.placeTower('dart_monkey', x.c[0], x.c[1]); if (g.towers.length) break; } window.__hud?.select?.(g.towers[0], null); T.selectTower?.(0); }
    else { g.deployCd = {}; T.deploy('marine', q.x, q.y + 30); T.selectSquad(g.squads.length - 1); }
  }, tower);
  await pg.waitForTimeout(900); await E(() => document.querySelector('#sp-possess')?.click());
  check(await until(() => !!window.__possess?.cur, null, 40000), 'in first person'); await pg.waitForTimeout(3500);

  // the wave button
  check(await until(() => /Start wave 1/.test(document.querySelector('#ps-go')?.textContent ?? '')), 'start-wave button names wave 1');
  await shot('0');
  // build
  if (touch) await tap('#ps-tbuild'); else await press('b');
  let s = await S(); check(s.build?.on, 'build bar opens');
  check(await E(() => document.querySelectorAll('.ps-build .ps-ft').length === 4 && [...document.querySelectorAll('.ps-build em')].every((e) => e.textContent.startsWith('¢'))), 'faction tabs, prices in credits');
  check(await aimSpot(), 'a green spot near you: ' + JSON.stringify((await S()).build)); await shot('build');
  s = await S(); if (touch) await tap('#ps-fire'); else await E(() => window.__possess.cur.build.confirm());
  check(await until((n) => window.__game.g.towers.length === n + 1, s.n), 'tower built');
  const a = await S(); check(a.cash < s.cash && !a.build.on, `paid ¢${s.cash - a.cash}, bar closed`);
  // upgrade it
  await E(() => { const c = window.__possess.cur, t = c.g.towers.at(-1); if (c.obj.data !== t.data || c.obj !== t) { if (!c.isTower) { c.obj.x = t.x + 5 / (c.g.map.mpp ?? 0.05); c.obj.y = t.y; } c.aimAt(t.x, t.y, c.groundAt(t.x, t.y) + 1.2); } });
  check(await until(() => !!window.__possess.cur.towerMenu.focus), 'tower panel shows'); await shot('panel');
  const t0 = await E(() => window.__possess.cur.towerMenu.focus.tier); if (touch) await tap('.ps-tower [data-a="0"]'); else await press('u');
  check(await until((t) => window.__possess.cur.towerMenu.focus?.tier === t + 1, t0), 'upgraded for credits');
  if (!tower) {
    const n = (await S()).n; if (touch) { await tap('.ps-tower [data-a="sell"]'); await tap('.ps-tower [data-a="sell"]'); } else { await press('x'); await press('x'); }
    check(await until((n) => window.__game.g.towers.length === n - 1, n), 'sold');
    // another faction, and a barrier on the road
    if (touch) { await tap('#ps-tbuild'); await tap('.ps-build .ps-ft[data-t="1"]'); } else { await press('b'); await press('Tab'); }
    s = await S(); check(s.build.on && s.build.tab === 1, 'second faction tab');
    await E(() => { const c = window.__possess.cur, b = c.build, g = c.g, S = g.map.mpp ?? 0.05, i = b.ov.shop.findIndex((x) => x.id === 'wallnut_barrier'), q = g.paths[0].at(g.paths[0].length * 0.6); c.obj.x = q.x + 9 / S; c.obj.y = q.y; b.select(i); });
    await frames(4); check(await aimSpot(), 'the road takes a barrier'); await shot('road');
    s = await S(); await E(() => window.__possess.cur.build.confirm()); check((await S()).bar === s.bar + 1, 'barrier built on the road');
  } else {
    await E(() => { const c = window.__possess.cur; c.aimAt(c.obj.x + 4000, c.obj.y, 900); }); await frames(4);
    check(await E(() => !!document.querySelector('.ps-tower.self:not([hidden])') && !document.querySelector('.ps-tower [data-a="sell"]')), 'looking at no tower: your own tower\'s upgrade, without a sell button'); await shot('self');
    await press('u'); check(await until(() => window.__possess.cur?.obj.tier === 1), 'you upgrade the tower you are playing');
  }
  if (mode === 'pad') { // the controller path, one press at a time (View 8, D-pad left 14 / right 15)
    const pad = (b) => E((b) => window.__possess.cur.padInput({ lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, pressed: (x) => x === b }, 0.016), b);
    await E(() => window.__possess.cur.build.toggle(false)); await pad(8); s = await S(); check(s.build.on, 'pad: View opens the build bar'); const t = s.build.tab;
    await pad(15); check((await S()).build.tab === (t + 1) % 4, 'pad: D-pad right turns the faction'); await pad(14); check((await S()).build.tab === t, 'pad: D-pad left turns it back');
    await pad(1); check(!(await S()).build.on && !(await E(() => window.__game.g.waves.active)), 'pad: B closes the bar, no wave called'); await frames(8);
    check(/Start wave/.test(await pad(-1)), 'pad: hint names the wave button'); await pad(14); check(await until(() => window.__game.g.waves.active), 'pad: D-pad left starts the wave');
  }
  // wave
  if (touch) await tap('#ps-go'); else if (mode !== 'pad') await press('g');
  check(await until(() => window.__game.g.waves.active), 'wave started from first person'); await until(() => document.querySelector('#ps-go').hidden, null, 4000);
  check(await E(() => document.querySelector('#ps-go').hidden), 'button gone while the wave comes in'); await shot('wave');
  if (!tower) {
    const u = (await S()).uid; await E(() => { const c = window.__possess.cur; c.obj.takeDamage(c.g, 1e9); });
    check(await until((u) => window.__possess.cur && window.__possess.cur.obj.alive && window.__possess.cur.obj.uid !== u, u), 'your trooper falls: you are the next one'); await frames(); await shot('next');
    check(await E(() => { const c = window.__possess.cur; return c.obj.manual === c.ctl || c.obj.possessedBy === c.g.localPid; }), 'and you control it');
    await E(() => { const c = window.__possess.cur; for (const u of [...c.obj.squad.units]) u.takeDamage(c.g, 1e9); });
    check(await until(() => !window.__possess.cur), 'squad gone: back to the map');
  }
  check(!errs.length, 'no page errors ' + errs.slice(0, 3).join(' | '));
} catch (e) { fails++; console.log('  ✗ crashed', String(e).slice(0, 400), errs.slice(0, 3)); await shot('crash').catch(() => {}); }
await br.close(); srv.kill(); console.log(fails ? `FAILED ${fails}` : 'ALL OK'); process.exit(fails ? 1 : 0);
