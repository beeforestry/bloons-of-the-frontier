// t240: five deaths as a monster make you human again; the Beekeeper's smoke: twice as wide, slows, burns, and nothing heals in it.
// Usage: npm run build && node tests/e2e_return.mjs [desk|touch ...]   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 16000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); }, runs = process.argv.slice(2).filter((a) => /^(desk|touch)$/.test(a)); if (!runs.length) runs.push('desk', 'touch');
for (const kind of runs) {
  console.log(kind); const touch = kind === 'touch', b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pg = await (await b.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 960, height: 540 } })).newPage(), errs = []; pg.setDefaultTimeout(90000); pg.on('pageerror', (e) => errs.push(e.message));
  const shot = (n) => process.env.OUT ? pg.screenshot({ path: path.join(process.env.OUT, `return-${kind}-${n}.png`), timeout: 90000 }) : null, E = (f, a) => pg.evaluate(f, a);
  await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
  await pg.click('#menu-survival'); await pg.selectOption('#ov-map', touch ? 'morro' : 'tropical'); await pg.selectOption('#ov-bots', '1'); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="odst"]');
  const ready = (id) => pg.waitForFunction((id) => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone && c.obj.alive && c.obj.data.id === id; }, id);
  await ready('odst'); await E(() => { const T = window.__overrun; T.noSpawn(true); T.noEvents(true); T.noBrains(true); T.killMobs(); });

  // ---- the smoke (stepped by hand: exact times)
  const s = await E(() => {
    const T = window.__overrun, ov = T.ov, g = window.__game.g, u = ov.me.unit, m = 1 / ov.S, run = (n) => { for (let i = 0; i < n * 60; i++) g.update(1 / 60); }, r = {}; u.safeUntil = -1; T.setDowns(5);
    const e = ov.spawnMob('apiarist', { x: u.x, y: u.y }, 1); e.turnedBy = 10; e.fumeT = 1e9; e.maxHp = e.hp = 1e6; e.ov.biteCd = e.ov.abilCd = e.ov.abil2Cd = 1e9; e.x = u.x + 30 * m; e.ang = Math.PI; g.smokeClouds.length = 0;
    const walk = () => { u.manual.mx = 1; u.manual.my = 0; const x = u.x; g.update(1 / 60); const d = u.x - x; u.manual.mx = 0; u.x = x; return d; }; const base = walk();
    ov.powers.use(e, 1); r.radius = g.smokeClouds[0].r * ov.S; run(2.2); r.reach = u.smokedT > 0; r.walk = walk() / base; const a = u.health.hp; r.healed = u.health.heal(500); run(4); r.burn = (a - u.health.hp) / u.health.max / 4; r.regen = u.health.hp < a;
    for (let i = 0; i < 6; i++) { ov.powers.use(e, 1); run(0.2); } r.clouds = g.smokeClouds.length; const c = u.health.hp; run(2); r.burnMany = (c - u.health.hp) / u.health.max / 2;
    e.alive = false; u.manual.mx = 0; return r;
  });
  check(Math.abs(s.radius - 28) < 0.1 && s.reach, `the smoke is 28 m wide around its middle and reaches a survivor: ${JSON.stringify(s)}`); check(Math.abs(s.walk - 0.5) < 0.02, `in it you walk at half speed (${s.walk.toFixed(2)})`);
  check(s.healed === 0 && s.regen, 'nothing heals you in it'); check(s.burn > 0.03 && s.burn < 0.04, `it burns ${(s.burn * 100).toFixed(1)} % of your health a second`); check(s.clouds <= 2 && s.burnMany < 0.045, `laying it again feeds the same cloud, the burn does not add up (${s.clouds}, ${(s.burnMany * 100).toFixed(1)} %)`);
  await pg.waitForTimeout(500); const chip = await E(() => ({ t: document.querySelector('#ov-safe').textContent, on: !document.querySelector('#ov-safe').hidden })); check(chip.on && /no healing/.test(chip.t), `the screen says so: ${chip.t}`); await shot('smoke');
  const after = await E(() => { const g = window.__game.g, u = window.__overrun.ov.me.unit; g.smokeClouds.length = 0; for (let i = 0; i < 300; i++) g.update(1 / 60); const h = u.health.hp; return { t: u.smokedT, healed: u.health.heal(50), h }; }); check(after.t <= 0 && after.healed === 50, 'out of it you heal again');
  const tw = await E(() => { const g = window.__game.g, ov = window.__overrun.ov, T = window.__overrun; T.addPoints(20000); const u = ov.me.unit; let t = null; for (let i = 0; i < 60 && !t; i++) { const a = i * 0.7, d = (2 + i * 0.1) / ov.S; ov.action(ov.me.pid, 'place', { id: 'dart_monkey', x: u.x + Math.cos(a) * d, y: u.y + Math.sin(a) * d }); t = g.towers[0]; } if (!t) return null; const h = t.health.hp; g.smokeCloud(t.x, t.y, 200, 8, 4.5, 0.5); for (let i = 0; i < 180; i++) g.update(1 / 60); return { lost: h - t.health.hp, heal: t.health.heal(100), k: t.smokeK }; });
  if (tw) check(tw.lost > 0 && tw.heal === 0 && tw.k === 0.5, `towers burn, shoot slower and cannot be mended in it: ${JSON.stringify(tw)}`); else console.log('  · no tower placed here');

  // ---- five deaths as a monster
  await E(() => { const T = window.__overrun; window.__game.g.smokeClouds.length = 0; T.ov.me.perks.push('juggernaut'); T.setDowns(1); T.killUnit(); }); await pg.waitForFunction(() => window.__overrun.ov.me.role === 'turning');
  for (let i = 0; i < 5; i++) {
    const L = await pg.waitForSelector('.ov-lives').then((h) => h.evaluate((x) => ({ n: x.querySelectorAll('i.on').length, t: x.textContent }))); if (i === 0 || i === 4) { check(L.n === i, `${i} deaths shown: ${L.t}`); await shot(`turn${i}`); }
    await E(() => { const T = window.__overrun, ov = T.ov; ov.action(ov.me.pid, 'turn', { id: 'hunter' }); T.skipRespawn(); }); await pg.waitForFunction(() => window.__overrun.ov.me.role === 'turned'); if (i === 3) { await ready('hunter'); await pg.waitForTimeout(400); await shot('hunter'); }
    await E(() => { const e = window.__overrun.ov.me.enemy; e.safeUntil = -1; e.hp = 0; e.alive = false; }); await pg.waitForFunction(() => ['turning', 'back'].includes(window.__overrun.ov.me.role));
  }
  await E(() => window.__overrun.noSpawn(false)); check(await E(() => window.__overrun.ov.me.role === 'back'), 'the fifth death sets you free'); await pg.waitForSelector('.ov-card.human'); await shot('back');
  const live = await E(() => { const ov = window.__overrun.ov, g = window.__game.g, q = ov.player(10), keep = q.role; q.role = 'out'; g.update(1 / 60); const on = ov.phase === 'live'; q.role = keep; return on; }); check(live, 'the match goes on while the only one left is on the way back');
  if (await E(() => window.__overrun.ov.me.role === 'back')) await pg.click('.ov-card.human .ov-pick[data-cls="marine"]').catch(() => {}); await ready('marine'); const h = await E(() => { const ov = window.__overrun.ov, me = ov.me, u = me.unit, v = ov.player(10).unit; return { role: me.role, downs: me.downs, falls: me.falls, hp: u.health.frac, safe: ov.safeLeft(me), perks: me.perks, near: v ? Math.hypot(u.x - v.x, u.y - v.y) * ov.S : -1, bug: window.__possess.cur.isBug }; });
  check(h.role === 'survivor' && h.downs === 0 && h.falls === 0 && h.hp > 0.99 && h.safe > 5 && h.perks.includes('juggernaut') && !h.bug, `human again as the class picked, with full health, both falls and the perks: ${JSON.stringify(h)}`); check(h.near >= 0 && h.near < 12, `beside the team (${h.near.toFixed(1)} m)`); await shot('human');
  check(!errs.length, `no page errors ${errs.slice(0, 2)}`); await b.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
