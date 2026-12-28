// t243: the Worm King: you turn into it, wounds tear pieces off that hunt by themselves (survivors and towers), it bursts when it falls, its three attacks, the AI's one.
// Usage: npm run build && node tests/e2e_wormking.mjs [tropical|morro]   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 16000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));;

let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = []; pg.setDefaultTimeout(90000); pg.on('pageerror', (e) => errs.push(e.message));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => process.env.OUT ? pg.screenshot({ path: path.join(process.env.OUT, `king-${n}.png`), timeout: 90000 }) : null;
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
const map = process.argv[2] ?? 'tropical', ready = (id) => pg.waitForFunction((id) => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone && c.obj.alive && c.obj.data.id === id; }, id);
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '2'); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="odst"]'); await ready('odst');
await E(() => { const T = window.__overrun; T.noSpawn(true); T.noEvents(true); T.noBrains(true); T.killMobs(); T.setDowns(1); T.killUnit(); }); await pg.waitForFunction(() => window.__overrun.ov.me.role === 'turning');
await pg.waitForSelector('.ov-pick[data-mon="boss_worms"]'); check(await E(async () => { const i = document.querySelector('.ov-pick[data-mon="boss_worms"] img'); await i.decode(); return i.naturalWidth > 100; }), 'its card with a portrait'); await E(() => document.querySelector('.ov-pick[data-mon="boss_worms"]').scrollIntoView()); await shot(map + '-card');
await pg.click('.ov-pick[data-mon="boss_worms"]'); await E(() => window.__overrun.skipRespawn()); await ready('boss_worms'); await pg.waitForTimeout(600);
const r = await E(() => {
  const T = window.__overrun, ov = T.ov, g = window.__game.g, e = ov.me.enemy, m = 1 / ov.S, r = {}, run = (n) => { for (let i = 0; i < n; i++) g.update(1 / 60); }, a = ov.player(10), b = ov.player(11), kids = () => [...ov.mobs].filter((o) => o.alive && o.ov.mother === e.uid);
  r.hp = e.maxHp; r.third = window.__possess.cur.third; r.kings = window.__possess.cur.wormKings.count; r.lobes = window.__possess.cur.lobes.get(e)?.length; e.safeUntil = -1; e.manual.fire = false; a.unit.takeDamage = b.unit.takeDamage = () => 0;
  const hurt = (k) => { e.takeDamage(g, e.maxHp * k, 'energy', { x: e.x + 40, y: e.y }); run(2); };
  run(2); hurt(0.05); r.scratch = kids().length; hurt(0.12); r.wound = kids().length; for (let i = 0; i < 3; i++) hurt(0.22); r.more = kids().length; r.left = +(e.hp / e.maxHp).toFixed(2);
  // the pieces go for whoever is closest
  const k = kids(); k.slice(4).forEach((o) => { o.alive = false; }); const c = k[0]; const q = ov.landNear({ x: c.x + 9 * m, y: c.y }); a.unit.x = q.x; a.unit.y = q.y; b.unit.x = c.x - 40 * m; b.unit.y = c.y; const d0 = Math.hypot(c.x - a.unit.x, c.y - a.unit.y); let hit = 0; a.unit.takeDamage = (g2, n, by) => { if (by?.e?.ov.mother === e.uid) hit++; return 0; }; let cl = 99; r.path = []; for (let i = 0; i < 480; i++) { a.unit.x = q.x; a.unit.y = q.y; g.update(1 / 60); const d = Math.hypot(c.x - a.unit.x, c.y - a.unit.y) * ov.S; cl = Math.min(cl, d); if (i % 60 === 0) r.path.push(+d.toFixed(1)); } r.chase = [Math.round(d0 * ov.S), +cl.toFixed(1)]; r.pieceHits = hit; r.others = [c.manual, c.turnedBy];
  // half dead, a piece splits again; its children still belong to the king
  for (const o of kids()) if (o !== c) o.alive = false; run(1); c.takeDamage(g, c.maxHp * 0.8, 'energy', { x: c.x + 20, y: c.y }); run(1); r.split = kids().length; for (const o of kids()) o.alive = false; run(2);
  // attacks
  e.hp = e.maxHp; e.ov.shedHp = e.hp; const hits = (n, dist) => { let h = 0; a.unit.takeDamage = (g2, v, by) => { if (by?.e === e) h += by.slay ? 100 : 1; return 0; }; a.unit.x = e.x + Math.cos(e.ang) * dist * m; a.unit.y = e.y + Math.sin(e.ang) * dist * m; e.manual.far = dist; e.ov.abilCd = e.ov.abil2Cd = e.ov.abil3Cd = 0; e.manual.mx = e.manual.my = 0; ov.monsterAbility(g, e, n); for (let i = 0; i < 100; i++) { a.unit.x = e.x + Math.cos(e.ang) * dist * m; a.unit.y = e.y + Math.sin(e.ang) * dist * m; e.manual.far = dist; g.update(1 / 60); } return h; };
  r.lash = [hits(1, 9), hits(1, 20)]; r.erupt = hits(3, 20); const before = kids().length; e.ov.abil2Cd = 0; ov.monsterAbility(g, e, 2); r.shed = kids().length - before;
  for (const o of kids()) o.alive = false; run(1); e.takeDamage(g, 1e7, 'energy', { x: e.x + 40, y: e.y }); r.dead = !e.alive; run(2); r.burst = kids().length; r.pay = kids()[0]?.ov.pay; for (const o of kids()) o.alive = false; run(1);
  // the hive's own
  delete a.unit.takeDamage; delete b.unit.takeDamage; const w = ov.spawnWild('boss_worms', 0.3); w.x = a.unit.x + 7 * m; w.y = a.unit.y; a.unit.safeUntil = b.unit.safeUntil = -1; w.ov.abilCd = 0; let warned = false; for (let i = 0; i < 240; i++) { g.update(1 / 60); if (ov.powers.warns.some((q) => q.e === w)) warned = true; } r.wild = [warned, a.role, w.alive]; w.takeDamage(g, w.maxHp * 0.3, 'energy', { x: w.x + 9, y: w.y }); g.update(1 / 60); r.wildKids = [...ov.mobs].filter((o) => o.ov.mother === w.uid).length; return r;
});
console.log(JSON.stringify(r)); await pg.waitForTimeout(800); await shot(map + '-wild');
check(r.hp === 21000 && r.third && r.kings === 1 && r.lobes >= 5, `you are the Worm King: ${r.hp} health, seen from behind, ${r.lobes} lobes of worms`);
check(r.scratch === 0 && r.wound >= 1, `a scratch tears nothing off, a real wound does (${r.wound})`); check(r.more >= 8 && r.more <= 14, `torn to ${Math.round(r.left * 100)} % it has shed ${r.more} pieces`);
check(r.chase[1] < 3 && r.pieceHits > 0 && !r.others[0] && r.others[1] === -1, `a piece hunts the closest by itself: ${r.chase[0]} m to ${r.chase[1]} m, ${r.pieceHits} bites`); check(r.split === 2, 'and splits in two again when it is nearly dead');
check(r.lash[0] >= 100 && r.lash[1] === 0, `the lash kills at 9 m, not at 20 (${r.lash})`); check(r.erupt > 0, `the ground erupts where you point, 20 m off (${r.erupt} hits)`); check(r.shed === 2, 'it sheds two swarms at will');
check(r.dead && r.burst === 5 && r.pay < 1, `dying it bursts into ${r.burst}`); check(r.wild[0] && r.wild[2] && r.wildKids > 0, `the AI's one warns, strikes and falls apart too (${r.wild}, ${r.wildKids} pieces)`);
check(!errs.length, 'no page errors ' + errs.slice(0, 2)); console.log(`${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0);
