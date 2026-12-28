// t242: AI players on the hive's side: chosen in the menu, they rise, hunt, fall, rise again, never turn human, and leave the boss place to people.
// Usage: npm run build && node tests/e2e_hiveai.mjs [morro|tropical]   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 16000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));;

let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = []; pg.setDefaultTimeout(90000); pg.on('pageerror', (e) => errs.push(e.message));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => process.env.OUT ? pg.screenshot({ path: path.join(process.env.OUT, `foes-${n}.png`), timeout: 90000 }) : null;
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
const map = process.argv[2] ?? 'tropical';
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '1'); await pg.selectOption('#ov-foes', '3'); await pg.selectOption('#ov-foes', '3'); await shot(map + '-menu'); await pg.click('#ov-solo');
await pg.waitForSelector('.ov-pick[data-cls="odst"]'); const roster = await E(() => document.querySelector('.ov-roster')?.textContent ?? ''); check((roster.match(/hive/g) ?? []).length === 3, `the squad screen lists them: ${roster}`); await shot(map + '-pick');
await pg.click('.ov-pick[data-cls="odst"]'); await pg.waitForFunction(() => window.__possess?.cur?.worldReady && window.__possess.cur.curtainDone);
const r = await E(() => {
  const T = window.__overrun, ov = T.ov, g = window.__game.g, m = 1 / ov.S, r = {}, foes = ov.players.filter((p) => p.hive), run = (s) => { for (let i = 0; i < s * 60 && ov.phase === 'live'; i++) g.update(1 / 60); };
  T.noEvents(true); T.noBrains(true); T.killMobs(); const wild = ov.spawnMob; ov.spawnMob = function (...a) { const e = wild.apply(this, a); if (!r.noWild) return e; e.alive = false; return e; };
  const team = ov.players.filter((p) => !p.hive); const god = () => { for (const p of team) if (p.unit) { p.unit.takeDamage = () => 0; } }; god(); T.noBrains(true);
  r.start = foes.map((p) => [p.role, p.mon, +p.respawnT.toFixed(1)]); for (const p of foes) { p.mon = 'hunter'; p.respawnT = Math.min(p.respawnT, 2 + foes.indexOf(p)); }
  run(6); r.up = foes.map((p) => [p.role, p.enemy?.data.id, p.enemy?.maxHp]); const d = (p) => Math.hypot(p.enemy.x - team[0].unit.x, p.enemy.y - team[0].unit.y) * ov.S; r.from = foes.map((p) => Math.round(d(p)));
  r.safe = foes.map((p) => +ov.safeLeft(p).toFixed(1)); run(4); r.safe2 = foes.map((p) => ov.safeLeft(p));
  let bites = 0; for (const p of team) p.unit.takeDamage = (g2, n, by) => { if (by?.e?.turnedBy >= 20) bites++; return 0; }; run(25); r.bites = bites; r.near = foes.map((p) => p.enemy ? Math.round(Math.min(...team.filter((q) => q.unit).map((q) => Math.hypot(p.enemy.x - q.unit.x, p.enemy.y - q.unit.y) * ov.S))) : -1);
  // fall again and again: always back as a monster
  const f = foes[0]; r.roles = []; for (let i = 0; i < 6; i++) { if (f.enemy) f.enemy.alive = false; g.update(1 / 60); r.roles.push(f.role); if (!i) { r.wait = +f.respawnT.toFixed(1); r.waitMon = f.mon; } f.mon = 'hunter'; f.respawnT = 0; g.update(1 / 60); } r.falls = f.falls;
  // a person may be the boss although an AI of the hive is one
  foes[1].mon = 'bile_titan'; r.boss = [ov.bossesBut(foes[2])[0]?.pid, ov.bossesBut(team[0])[0]?.pid ?? null];
  // a kill earns its medal again
  const k0 = ov.medals.row(team[0]).run ?? ov.medals.row(team[0]).best, u = team[0].unit; for (let i = 0; i < 3; i++) { const e = wild.call(ov, 'scavenger', { x: u.x + 6 * m, y: u.y }, 1); g.update(1 / 60); e.safeUntil = -1; e.takeDamage(g, 1e6, 'bullet', u, { src: u }); g.update(1 / 60); } r.best = ov.medals.row(team[0]).best; r.names = foes.map((p) => ov.nameOf(p)); r.crew = ov.survivors().length; ov.elapsed = 320; if (f.enemy) f.enemy.alive = false; g.update(1 / 60); f.mon = 'hunter'; f.respawnT = 0; g.update(1 / 60); r.full = f.enemy?.maxHp;
  for (const p of team) if (p.unit) delete p.unit.takeDamage; return r;
});
console.log(JSON.stringify(r));
check(r.start.every((x) => x[0] === 'turning' && x[1] && !x[1].startsWith('boss') && x[1] !== 'bile_titan') && r.start.every((x) => x[2] >= 5), 'they wait in the hive while you find your feet, a monster each');
check(r.up.every((x) => x[0] === 'turned' && x[2] >= 750 && x[2] < 1500), `they rise tough, but not yet at full strength (${r.up.map((x) => x[1] + ' ' + x[2]).join(', ')})`);
check(r.safe.every((x) => x <= 3) && r.safe2.every((x) => x === 0), 'nothing hurts them for three seconds at most');
check(r.bites > 0, `they get to the team and hurt it (${r.bites} blows; ${r.near} m away)`);
check(r.roles.every((x) => x === 'turning') && r.falls >= 6, `after ${r.falls} falls still the hive's (${r.wait} s until the next ${r.waitMon})`);
check(r.full === 3200, `at full strength after five minutes (${r.full})`);
check(r.boss[0] === 21 && r.boss[1] === null, 'one boss among them, and a person may be a boss as well');
check(r.best >= 3, `kills count for medals and streaks (${r.best})`); check(r.crew === 2, 'the hive sizes itself for the survivors only');
await E(() => { const T = window.__overrun; T.killMobs?.(); T.ov.end('turned'); }); await pg.waitForSelector('.ov-table'); const tbl = await E(() => document.querySelector('.ov-table').innerText); check(/Gnash \(AI\)/.test(tbl), 'they are on the end screen'); await shot(map + '-end');
await pg.click('#ov-replay'); await pg.waitForFunction(() => window.__overrun?.ov?.phase === 'pick'); check(await E(() => { const p = window.__overrun.ov.players; return p.length === 5 && p.filter((q) => q.hive).length === 3; }), '"Play again" keeps both teams');
check(!errs.length, 'no page errors ' + errs.slice(0, 2)); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
