// t246: choosing the hive's side on survival's start screen. Usage: npm run build && node tests/e2e_teams.mjs [tropical|morro] [rounds]   (OUT=dir saves pictures)
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 18000 + Math.floor(Math.random() * 800), map = process.argv[2] ?? 'tropical', rounds = process.argv[3] === 'rounds';
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await (await b.newContext({ viewport: { width: 844, height: 390 } })).newPage(), errs = []; pg.setDefaultTimeout(80000); pg.on('pageerror', (e) => errs.push(e.message));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => process.env.OUT ? pg.screenshot({ path: path.join(process.env.OUT, `teams-${map}-${n}.png`), timeout: 60000 }) : null;
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await (rounds ? startOld(pg, 'hive') : pg.click('#ov-solo')); await pg.waitForSelector('.ov-sides .human.on');
check(await E(() => document.querySelectorAll('.ov-pick[data-cls]').length > 3 && !document.querySelector('.ov-pick[data-mon]')), 'it opens on the survivors');
await pg.click('[data-side="hive"]'); await pg.waitForSelector('.ov-pick[data-mon="hunter"]'); await pg.waitForTimeout(500); await shot('pick'); check(await E(() => !document.querySelector('.ov-pick[data-cls]') && document.querySelectorAll('.ov-pick[data-mon]').length >= 10), 'the hive tab offers every monster');
await pg.click('.ov-pick[data-mon="hunter"]'); await pg.waitForFunction(() => window.__overrun.ov.phase === 'live');
const s = await E(() => { const ov = window.__overrun.ov, m = ov.me; window.__overrun.noSpawn(true); window.__overrun.noBrains(true); return { role: m.role, unit: !!m.unit, falls: m.falls, prey: ov.survivors().length, res: ov.result }; });
check(['turning', 'turned'].includes(s.role) && !s.unit && s.falls === 0, `you start as a monster, never as a soldier: ${JSON.stringify(s)}`); check(s.prey === 3 && !s.res, 'three AI soldiers to hunt, though none were asked for');
await pg.waitForFunction(() => { const c = window.__possess?.cur; return c?.worldReady && c.curtainDone && c.obj.alive && c.obj.data.id === 'hunter'; }); await pg.waitForTimeout(800); await shot('hunter'); check(true, 'and you see through its eyes');
await E(() => { const o = window.__overrun.ov, g = window.__game.g; for (let i = 0; i < 5; i++) { if (o.me.role === 'turning') { o.action(o.me.pid, 'turn', { id: 'hunter' }); window.__overrun.skipRespawn(); g.update(1 / 60); } o.me.enemy.safeUntil = -1; o.me.enemy.alive = false; g.update(1 / 60); } });
check(await E(() => window.__overrun.ov.me.role === 'turning' && window.__overrun.ov.me.side === 'hive'), 'five deaths later you still play for the hive'); check(!errs.length, `no page errors ${errs.slice(0, 2)}`);
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
