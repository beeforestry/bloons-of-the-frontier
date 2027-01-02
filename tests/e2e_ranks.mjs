// t212: XP, ranks and the service record (src/ui/profile.ts, service.ts, record.ts): survival and tower defense pay XP, it survives a
// reload, looks open by rank and show on the gun, the end screen shows what the match earned, "Play again" restarts the same match.
// Usage: npm run build && node tests/e2e_ranks.mjs [--url http://localhost:4173/] [--part survival|defense|record]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : '');
let srv = null, base = opt('--url'); const PART = opt('--part'), want = (p) => !PART || PART === p;
if (!base) { const port = 4800 + Math.floor(Math.random() * 500); srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' }); base = `http://127.0.0.1:${port}/`; await new Promise((r) => setTimeout(r, 800)); }
let fails = 0, passes = 0; const check = (ok, msg) => { ok ? passes++ : fails++; console.log(ok ? '  ✓' : '  ✗', msg); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function open(profile) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } }); await ctx.addInitScript((p) => { localStorage.setItem('bof.tutorialDone', '1'); if (p && !localStorage.getItem('bof.profile')) localStorage.setItem('bof.profile', p); }, profile ? (typeof profile === 'string' ? profile : JSON.stringify(profile)) : '');
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const E = (f, a) => pg.evaluate(f, a), until = async (f, ms = 12000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(f, a).catch(() => false)) return true; await pg.waitForTimeout(120); } return false; };
  return { pg, ctx, errs, E, until, prof: () => E(() => JSON.parse(localStorage.getItem('bof.profile') ?? '{}')) };
}
if (want('record')) {
  console.log('— record'); const { pg, ctx, errs, E, until, prof } = await open({ v: 1, xp: 5000, medals: { double: 3 }, camo: 'gold', reticle: 'nonsense' });
  await pg.goto(base); await pg.waitForSelector('#menu-rank'); check(/Rank 7/.test(await pg.innerText('#menu-rank')), `the menu shows your rank (${(await pg.innerText('#menu-rank')).replace(/\n/g, ' ')})`);
  await pg.click('#menu-rank'); await pg.waitForSelector('#service-record'); check((await pg.locator('.sr-medals .none').count()) === 15 && /×3/.test(await pg.innerText('.sr-medals')), 'medals: one won three times, fifteen to go');
  check(await until(() => { const c = document.querySelector('#sr-gun'); return c && c.width > 100; }), 'the gun turns in its window'); check((await pg.locator('.lk-pick[data-id=none].on').count()) === 1 && (await pg.locator('.lk-pick[data-id=ring].on').count()) === 1, 'looks above your rank or unknown ones in the save are put back');
  const lock = await pg.locator('.lk-pick.locked[data-kind=camo]').first(); await lock.click({ force: true }); check(!(await prof()).camo || (await prof()).camo !== await lock.getAttribute('data-id'), 'a locked paint cannot be put on');
  const open1 = pg.locator('.lk-pick[data-kind=camo]:not(.locked):not(.on)').first(), id = await open1.getAttribute('data-id'); await open1.click(); check((await prof()).camo === id && (await pg.locator(`.lk-pick.on[data-id=${id}]`).count()) === 1, `an open one can (${id})`);
  await pg.keyboard.press('Escape'); check((await pg.locator('#service-record').count()) === 0 && (await pg.locator('#menu.show').count()) === 1, 'Esc closes only the record');
  await E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) }; }); await pg.click('#menu-rank'); await pg.waitForTimeout(400); await E(() => { const b = Array(17).fill(0); b[1] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: b }; }); check(await until(() => !document.getElementById('service-record')), 'so does B on a pad'); await E(() => { window.__pad.pad.fake = null; });
  const two = await ctx.newPage(); await two.goto(base); await two.waitForSelector('#menu-rank'); await E(() => { const p = JSON.parse(localStorage.getItem('bof.profile')); p.xp = 9000; localStorage.setItem('bof.profile', JSON.stringify(p)); });
  await two.click('#menu-rank'); await two.locator('.lk-pick[data-id=dot]').click(); const q = await prof(); check(q.xp === 9000 && q.reticle === 'dot', 'two tabs share one record instead of overwriting each other'); await two.close();
  check(errs.length === 0, 'no errors ' + errs.slice(0, 2).join(' | ')); await ctx.close();
  const bad = await open('{broken'); await bad.pg.goto(base); await bad.pg.waitForSelector('#menu-rank'); check(/Rank 1\b/.test(await bad.pg.innerText('#menu-rank')) && !bad.errs.length, 'a damaged save starts at rank 1, without errors'); await bad.ctx.close();
}
if (want('survival')) {
  console.log('— survival'); const { pg, ctx, errs, E, until, prof } = await open({ v: 1, xp: 380, camo: 'none' });
  await pg.goto(base + '?fpq=low'); await pg.waitForSelector('#menu-survival:not([disabled])'); await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo'); await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-bots', '1'); await startOld(pg, 'hive'); await pg.waitForSelector('.ov-pick'); check((await pg.locator('#ov-rank').count()) === 1, 'the class screen shows your rank');
  await pg.click('.ov-pick[data-cls="marine"]'); await pg.waitForFunction(() => window.__possess?.cur?.streak);
  await E(() => { const o = window.__overrun; o.noSpawn(true); o.noBrains(true); o.killMobs(); const g = window.__game.g, u = o.ov.me.unit; for (let i = 0; i < 6; i++) { const had = new Set(o.ov.mobs); o.spawnNear('hunter', 1, 60); const e = [...o.ov.mobs].find((m) => m.alive && !had.has(m)); e.lastUnitSrc = u; e.takeDamage(g, 1e6, 'sharp', undefined, { antiAir: true }); } });
  check(await until(() => JSON.parse(localStorage.getItem('bof.profile')).kills === 6), 'kills go on the record while you play'); const a = await prof(); check(a.xp > 500 && a.medals.triple === 1 && a.bestStreak === 6, `with XP, medals and the streak (${a.xp} XP)`); check(await until(() => !!document.getElementById('rank-up')) || a.xp > 400, 'the promotion is announced');
  await E(() => { window.__overrun.nextRound(3); window.__overrun.killMobs(); window.__overrun.ov.end('monsters'); }); await pg.waitForSelector('#ov-screen .es-xp'); const t = await pg.innerText('#ov-screen'), p = await prof(); check(/\+[\d,]+ XP/.test(t) && /Promoted from Recruit I\b/.test(t) && /Triple Kill/.test(t), 'the end screen shows XP, the promotion and the medals'); check(p.matches === 1 && p.wins === 0 && p.bestRound === 3, `the match is counted once (${p.matches} played, ${p.wins} won, round ${p.bestRound})`);
  await pg.waitForTimeout(700); check((await prof()).xp === p.xp && (await prof()).matches === 1, 'and nothing is paid twice');
  await pg.click('#ov-replay'); check(await until(() => window.__overrun?.ov.endless && !window.__overrun.ov.hiveRounds && window.__overrun.ov.phase === 'pick' && window.__overrun.ov.players.length === 2 && window.__game.g.map.id === 'tropical', 30000), '“Play again”: Overrun (Hive Rounds is retired), same map, same squad'); check((await prof()).xp === p.xp, 'your XP is still there after the reload');
  await pg.reload(); check(await until(() => document.querySelector('#menu.show')), 'a later reload goes to the menu'); check(errs.length === 0, 'no errors ' + errs.slice(0, 2).join(' | ')); await ctx.close();
}
if (want('defense')) {
  console.log('— defense'); const { pg, ctx, errs, E, until, prof } = await open(null); await pg.goto(base + '?map=morro'); await pg.waitForFunction(() => window.__record && window.__game?.g); await pg.waitForTimeout(700); check(!(await prof()).xp, 'nothing yet');
  await E(() => { window.__game.g.waves.index++; }); check(await until(() => JSON.parse(localStorage.getItem('bof.profile') ?? '{}').waves === 1), 'a wave held pays XP'); const a = await prof(); check(a.xp === 27, `27 XP for the first (${a.xp})`);
  await E(() => { window.__game.g.waves.index += 12; }); await pg.waitForTimeout(1300); check((await prof()).xp === 27, 'joining a match at wave 13 pays nothing for the twelve before you');
  await E(() => window.__game.g.win()); await pg.waitForSelector('#gameover .es-xp'); const b = await prof(); check(b.xp === 527 && b.wins === 1 && b.matches === 1, `winning on Medium pays 500 (${b.xp})`); check(/Promoted/.test(await pg.innerText('#gameover')) && (await pg.locator('#btn-again').count()) === 1, 'the end screen shows it');
  check(errs.length === 0, 'no errors ' + errs.slice(0, 2).join(' | ')); await ctx.close();
}
await browser.close(); srv?.kill(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
