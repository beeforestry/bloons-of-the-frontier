// Hive Rounds + BTD6-style placement e2e.
//   A. Tower defense: drag a tower card onto the map builds it there; dragging back onto the panel
//      cancels; a plain card click still arms placement; the tower panel counts pops after a wave.
//   B. Hive Rounds (Overrun, match length "Rounds"): spawn in first person, the round counter / banner,
//      a round of N bugs that ends when they're all dead, points for hits and kills, the breather,
//      buy stations (3D markers + prompt), perks change the unit, the forge, Second Wind, Skitter Swarm
//      every 5th round, and the game-over screen with the round reached.
// Usage: npm run build && node tests/e2e_rounds.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'rounds'); mkdirSync(OUT, { recursive: true });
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
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); localStorage.removeItem('bof.hiveBest'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(100); } return false; };

try {
  // ---------------------------------------------------------------- A. drag-to-place
  console.log('A. BTD6-style drag-to-place + pops');
  await pg.goto(base + '?map=morro&diff=medium'); await pg.waitForFunction(() => window.__game && window.__padGame, null, { timeout: 30000 });
  await pg.waitForTimeout(500);
  await E(() => window.__game.addCredits(20000));
  // a free spot on screen for the Dart Scout
  const spot = await E(() => {
    const H = window.__game, g = H.g, cv = document.getElementById('game').getBoundingClientRect();
    for (const [c, r] of H.freeCells()) {
      const w = g.grid.cellCenter(c, r), sp = g.placementSpot('dart_monkey', w); if (!sp) continue;
      H.camFocus(sp.x, sp.y, 1);
      const s = H.worldToScreen(sp.x, sp.y);
      if (s.x > 60 && s.y > 60 && s.x < cv.width - 60 && s.y < cv.height - 60) return { x: s.x + cv.left, y: s.y + cv.top };
    }
    return null;
  });
  check(!!spot, 'found a build spot on screen');
  const card = await E(() => { const c = document.querySelector('#tower-cards .card[data-tower="dart_monkey"]'); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
  const n0 = await E(() => window.__game.g.towers.length);
  await pg.mouse.move(card.x, card.y); await pg.mouse.down();
  await pg.mouse.move(card.x - 40, card.y, { steps: 4 });
  check(await E(() => window.__padGame.view.placing === 'dart_monkey' && document.body.classList.contains('dragging-tower')), 'dragging a card arms placement (ghost follows)');
  await pg.mouse.move(spot.x, spot.y, { steps: 12 });
  check(await E(() => !!window.__padGame.view.hoverCell && !window.__padGame.view.hoverCell.bad), 'ghost is green over open ground');
  await shot('a_drag_ghost');
  await pg.mouse.up();
  const n1 = await E(() => window.__game.g.towers.length);
  check(n1 === n0 + 1 && await E(() => !window.__padGame.view.placing), `releasing on the map builds the tower (${n0} → ${n1}) and ends placement`);
  // drag out and back onto the panel = cancel
  await pg.mouse.move(card.x, card.y); await pg.mouse.down();
  await pg.mouse.move(card.x - 200, card.y, { steps: 6 });
  await pg.mouse.move(card.x, card.y, { steps: 6 }); await pg.mouse.up();
  await pg.waitForTimeout(100);
  check(await E(() => !window.__padGame.view.placing) && (await E(() => window.__game.g.towers.length)) === n1, 'dragging back onto the panel cancels (no tower, not left armed)');
  // plain click still arms
  await pg.mouse.click(card.x, card.y);
  check(await E(() => window.__padGame.view.placing === 'dart_monkey'), 'a plain click on a card still arms placement');
  await pg.keyboard.press('Escape');
  // pops
  await E(() => { const g = window.__game.g; g.speed = 4; window.__game.startWave(); });
  const popped = await until(() => (window.__game.g.towers.at(-1)?.pops ?? 0) > 0, 40000);
  check(popped, `the tower counts its pops (${await E(() => window.__game.g.towers.at(-1).pops)})`);
  await E(() => { window.__game.selectTower(window.__game.g.towers.length - 1); window.__game.g.speed = 1; });
  await pg.waitForTimeout(400);
  check((await E(() => document.querySelector('#sel-panel .pops')?.textContent ?? '')).includes('pops'), 'the tower panel shows "💥 N pops"');
  await shot('a_pops_panel');

  // ---------------------------------------------------------------- B. Hive Rounds
  console.log('B. Hive Rounds');
  await pg.goto(base); await pg.waitForSelector('.mode-pick[data-mode="overrun"]', { timeout: 30000 });
  await pg.click('.mode-pick[data-mode="overrun"]'); await pg.waitForSelector('#ov-solo');
  check(await E(() => [...document.querySelectorAll('#ov-min option')].some((o) => o.value === '0' && /Hive Rounds/.test(o.textContent))), 'the match-length picker offers ♾ Hive Rounds');
  await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-min', '0'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo');
  await pg.waitForFunction(() => window.__overrun?.rounds, null, { timeout: 30000 });
  await pg.waitForSelector('.ov-pick[data-cls="odst"]');
  check((await pg.innerText('#ov-screen')).includes('Hive Rounds'), 'class select explains Hive Rounds');
  await pg.click('.ov-pick[data-cls="odst"]');
  check(await until(() => window.__overrun.state().phase === 'live', 5000), 'match goes live');
  const R = () => E(() => window.__overrun.rounds());
  const r0 = await R();
  check(r0.on && r0.stations.length === 6, `6 buy stations placed around the spawn (${r0.stations.map((s) => s.id).join(', ')})`);
  check(await until(() => window.__overrun.rounds().round === 1, 45000), 'round 1 starts after the short breather'); // headless 3D runs the sim slowly
  const r1 = await R();
  check(r1.total >= 6 && r1.left > 0, `round 1 sends a fixed number of bugs (${r1.total})`);
  check(await until(() => !document.getElementById('ov-round').hidden && document.getElementById('ov-round').textContent.startsWith('1'), 3000), 'round counter shows 1');
  check(await until(() => !document.getElementById('ov-banner').hidden && /ROUND 1/.test(document.getElementById('ov-banner').textContent), 3000), '"ROUND 1" banner');
  check(await until(() => !!(window.__possess && window.__possess.cur), 30000), 'in first person');
  await pg.waitForTimeout(1200);
  check(await E(() => !!window.__possess.cur.scene.getObjectByName('ov-stations')), 'stations are built in the 3D scene');
  await shot('b_round1_fp');
  // points per hit: spawn a bug next to me and shoot it (aim helper + trigger)
  await E(() => window.__overrun.noSpawn(true));
  const pts0 = await E(() => window.__overrun.state().players[0].points);
  await E(() => { window.__overrun.spawnNear('charger', 1, 70); });
  await pg.waitForTimeout(300);
  await E(() => { const c = window.__possess.cur, ov = window.__overrun.ov, e = [...ov.mobs].find((m) => m.alive && m.data.id === 'charger'); if (e) c.aimAt(e.x, e.y, 0.8); });
  await E(() => window.__possess.cur.setFire(true)); await pg.waitForTimeout(2500); await E(() => window.__possess.cur.setFire(false));
  const pts1 = await E(() => window.__overrun.state().players[0].points);
  check(pts1 > pts0, `hits / kills pay points (${pts0} → ${pts1} ★)`);
  // clear the round -> breather
  await E(() => window.__overrun.noSpawn(false));
  await E(() => window.__overrun.killMobs()); await E(() => { const ov = window.__overrun.ov; ov.toSpawn = 0; });
  check(await until(() => window.__overrun.rounds().rest > 0 && window.__overrun.rounds().round === 1, 4000), 'killing every bug ends the round (breather starts)');
  check(await until(() => /CLEARED/.test(document.getElementById('ov-banner').textContent), 3000), '"ROUND 1 CLEARED" banner');
  // stations: walk up, prompt, buy
  await E(() => window.__overrun.addPoints(20000));
  const qh = r0.stations.find((s) => s.id === 'quickhand');
  await E((s) => window.__overrun.teleport(s.x + 8, s.y), qh);
  check(await until(() => !document.getElementById('ov-prompt').hidden && /Quickhand/.test(document.getElementById('ov-prompt').textContent), 3000), 'standing at a station shows the buy prompt');
  await pg.waitForTimeout(400); await shot('b_station_prompt');
  const rate0 = (await E(() => window.__overrun.perks())).rate;
  await pg.keyboard.press('f');
  const pk = await E(() => window.__overrun.perks());
  check(pk.perks.includes('quickhand') && pk.rate > rate0, `F buys Quickhand Brew (fire rate ×${pk.rate})`);
  check(await E(() => !!document.querySelector('#ov-perks span')), 'owned perk icon shows in the HUD');
  check((await E(() => window.__overrun.buy('quickhand'))).includes('already'), 'a perk can only be bought once');
  const hp0 = (await E(() => window.__overrun.perks())).hpMax;
  const ih = r0.stations.find((s) => s.id === 'ironhide'); await E((s) => window.__overrun.teleport(s.x, s.y), ih);
  check((await E(() => window.__overrun.buy('ironhide'))) === '', 'Ironhide Tonic bought');
  await pg.waitForTimeout(300);
  const hp1 = (await E(() => window.__overrun.perks())).hpMax;
  check(hp1 > hp0 * 1.4, `Ironhide raises max health (${hp0} → ${hp1})`);
  const fg = r0.stations.find((s) => s.id === 'forge'); await E((s) => window.__overrun.teleport(s.x, s.y), fg);
  await E(() => window.__overrun.buy('forge'));
  check((await E(() => window.__overrun.perks())).dmg >= 1.8, 'the Weapon Forge multiplies damage');
  const far = await E(() => { const ov = window.__overrun.ov, s = ov.stations.find((x) => x.id === 'fleetfoot'); window.__overrun.teleport(s.x + 600, s.y + 600); return window.__overrun.buy('fleetfoot'); });
  check(far.includes('Walk up'), 'buying needs you to stand at the station');
  // Second Wind
  const sw = r0.stations.find((s) => s.id === 'secondwind'); await E((s) => window.__overrun.teleport(s.x, s.y), sw);
  await E(() => window.__overrun.buy('secondwind'));
  await E(() => window.__overrun.killUnit());
  await pg.waitForTimeout(500);
  const me = await E(() => window.__overrun.state().players[0]);
  check(me.role === 'survivor' && me.unit && me.unit.hp > 0 && !(await E(() => window.__overrun.perks())).perks.includes('secondwind'), 'Second Wind gets you back up once (perk used up)');
  check(await E(() => window.__overrun.state().phase === 'live'), 'match keeps going');
  // swarm round
  await E(() => window.__overrun.noSpawn(true)); await E(() => window.__overrun.nextRound(5));
  const r5 = await R();
  check(r5.round === 5 && r5.swarm, 'round 5 is a Skitter Swarm');
  check(await until(() => /SWARM|Swarm/.test(document.getElementById('ov-banner').textContent), 3000), 'swarm banner');
  await shot('b_swarm_banner');
  // game over
  await E(() => { window.__overrun.killUnit(); });
  check(await until(() => window.__overrun.state().phase === 'done', 6000), 'last survivor down ends the run');
  check(await until(() => /round 5/i.test(document.getElementById('ov-screen').textContent), 5000), 'end screen shows the round reached');
  check(await E(() => localStorage.getItem('bof.hiveBest') === '5'), 'best round saved');
  await shot('b_game_over');
} catch (e) {
  fails++; console.error('ERROR', e);
} finally {
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); srv?.kill();
  process.exit(fails ? 1 : 0);
}
