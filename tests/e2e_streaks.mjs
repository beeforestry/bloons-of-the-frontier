// t212: medals, kill streaks and their rewards in survival (src/overrun/medals.ts, src/fps/streakHud.ts, airSupport.ts).
//   play: kills build the streak, medals pop, rewards are earned at 7 / 14 / 24 and called in with T and the pad's right stick, falling
//   ends the streak, tower and reward kills don't count, an AI squadmate uses its own. phone: the meter is tappable and clear of the buttons.
// Usage: npm run build && node tests/e2e_streaks.mjs [--url http://localhost:4173/] [--part play|phone]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), opt = (k) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : '');
let srv = null, base = opt('--url'); const PART = opt('--part');
if (!base) { const port = 4800 + Math.floor(Math.random() * 500); srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' }); base = `http://127.0.0.1:${port}/`; await new Promise((r) => setTimeout(r, 800)); }
let fails = 0, passes = 0; const check = (ok, msg) => { ok ? passes++ : fails++; console.log(ok ? '  ✓' : '  ✗', msg); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
async function open(phone, bots) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true } : { viewport: { width: 560, height: 340 } }); await ctx.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  await pg.goto(base + '?fpq=low'); await pg.waitForSelector('#menu-survival:not([disabled])'); await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo'); await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-bots', String(bots)); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => window.__possess?.cur?.streak); 
  await pg.evaluate(() => { const o = window.__overrun; o.noSpawn(true); o.noBrains(true); o.noEvents(true); o.killMobs(); window.__kill = (n, pid = 0, id = 'scavenger') => { const g = window.__game.g, u = o.ov.player(pid).unit; for (let i = 0; i < n; i++) { const had = new Set(o.ov.mobs); o.spawnNear(id, 1, 60, pid); const e = [...o.ov.mobs].find((m) => m.alive && !had.has(m)); e.lastUnitSrc = u; e.takeDamage(g, 1e6, 'sharp', undefined, { antiAir: true }); } }; });
  const E = (f, a) => pg.evaluate(f, a), until = async (f, ms = 12000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(120); } return false; };
  return { pg, ctx, errs, E, until, m: (pid = 0) => E((p) => window.__overrun.medals(p), pid) };
}
if (!PART || PART === 'play') {
  console.log('— play'); const { pg, ctx, errs, E, until, m } = await open(false, 1), kills = (n, pid, id) => E(([a, b, c]) => window.__kill(a, b, c), [n, pid ?? 0, id ?? 'scavenger']);
  let r = await m(); check(r.streak === 0 && !r.ready.length, 'starts at zero with nothing earned');
  await pg.keyboard.press('t'); check((await E(() => window.__possess.cur.streak.stats.calls)) === 0, 'T with nothing earned does nothing');
  await kills(3); await until(() => window.__overrun.medals().streak === 3); r = await m(); check(r.streak === 3 && r.got.double === 1 && r.got.triple === 1, `three quick kills: a double and a triple (${JSON.stringify(r.got)})`);
  check(await until(() => window.__possess.cur.streak.stats.shown >= 2), 'their medals pop up on screen');
  await kills(4); await until(() => window.__overrun.medals().streak === 7); r = await m(); check(r.ready.join() === 'recon' && r.got.st5 === 1 && r.got.frenzy >= 1, `7 without falling: recon earned (${r.ready})`);
  const d0 = await E(() => window.__overrun.ov.me.unit.pkDmg); await pg.keyboard.press('t'); check(await until(() => window.__overrun.medals().recon > 0), 'T calls it in'); const d1 = await E(() => window.__overrun.ov.me.unit.pkDmg); check(Math.abs(d1 / d0 - 1.2) < 0.01, `the team hits 20% harder (${d0} → ${d1})`); check((await m()).ready.length === 0, 'and it is used up');
  check(await E(() => { let n = 0; window.__possess.cur.scene.traverse((o) => { if (o.name === 'recon_marks') n++; }); return n; }) === 0, 'and draws no brackets round the monsters'); await E(() => { window.__overrun.spawnNear('hunter', 3, 260); for (const e of window.__overrun.ov.mobs) e.ov.biteCd = 99; }); await pg.waitForTimeout(500); await E(() => window.__overrun.killMobs());
  await kills(7); await until(() => window.__overrun.medals().streak === 14); check((await m()).ready.join() === 'mortar', '14: a mortar barrage');
  await E(() => { const o = window.__overrun; o.spawnNear('charger', 4, 160); const c = window.__possess.cur, u = o.ov.me.unit, es = [...o.ov.mobs].filter((e) => e.alive); es.forEach((e, i) => { e.x = u.x - Math.sin(c.yaw) * 200 + i * 6; e.y = u.y - Math.cos(c.yaw) * 200; e.ov.biteCd = 99; e.hp = e.maxHp = 200; }); window.__k0 = o.ov.me.kills; window.__s0 = o.medals().streak; o.act('streak', { id: 'mortar', x: es[0].x, y: es[0].y }); });
  check(await until(() => window.__possess.cur.air?.shown.ring), 'a ring warns where it will land'); check(await until(() => window.__overrun.ov.me.kills >= window.__k0 + 3, 20000), 'the shells kill what is under them'); check((await m()).streak === 14, "kills by a reward count for you but don't build the streak"); await E(() => window.__overrun.killMobs());
  await kills(10); await until(() => window.__overrun.medals().streak === 24); r = await m(); check(r.ready.join() === 'gunship' && r.got.st10 === 1 && r.got.st15 === 1, '24: the gunship');
  await E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) }; }); await pg.waitForTimeout(600); await E(() => { const b = Array(17).fill(0); b[11] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: b }; });
  check(await until(() => window.__overrun.medals().ships === 1), 'the right stick button calls it in'); await E(() => { window.__pad.pad.fake = null; }); check(await until(() => window.__possess.cur.air?.shown.ships === 1), 'it circles above you');
  await E(() => { window.__overrun.spawnNear('hunter', 4, 140); for (const e of window.__overrun.ov.mobs) e.ov.biteCd = 99; window.__k1 = window.__overrun.ov.me.kills; }); check(await until(() => window.__overrun.ov.me.kills >= window.__k1 + 4, 25000), 'and shoots what comes near');
  await kills(7); check((await m()).ready.join() === 'recon' && (await m()).streak === 31, 'after the gunship the rewards start over');
  await E(() => { const u = window.__overrun.ov.me.unit; const s = window.__overrun.ov.player(10).unit; window.__xp0 = window.__overrun.medals().xp; window.__overrun.killUnit(0); void u; void s; }); check(await until(() => window.__overrun.ov.me.role === 'down'), 'you fall'); r = await m(); check(r.streak === 0 && r.best === 31 && r.ready.join() === 'recon', `falling ends the streak (best ${r.best}), what you earned stays`);
  await E(() => { const o = window.__overrun; o.giveReward('mortar', 10); o.killMobs(); o.spawnNear('charger', 6, 160, 10); const u = o.ov.player(10).unit; let i = 0; for (const e of o.ov.mobs) if (e.alive) { e.x = u.x + 170 + (i % 3) * 8; e.y = u.y + (i++ >> 1) * 8; e.ov.biteCd = 99; e.hp = e.maxHp = 5000; } }); check(await until(() => window.__overrun.medals(10).ready.length === 0, 20000), 'an AI squadmate calls its own reward in on a crowd');
  check(errs.length === 0, 'no errors ' + errs.slice(0, 2).join(' | ')); await ctx.close();
}
if (!PART || PART === 'phone') {
  console.log('— phone'); const { pg, ctx, errs, E, until } = await open(true, 0);
  await E(() => window.__overrun.giveReward('recon')); check(await until(() => document.querySelector('.sk-r[data-id=recon].on')), 'the earned reward lights up');
  const hit = await E(() => { const all = [...document.querySelectorAll('#ps-touch button, #ps-touch .ps-btn, #ps-touch [data-act]')].filter((e) => !e.closest('.sk') && e.offsetParent && !e.querySelector('button')).map((e) => [e.id || e.className, e.getBoundingClientRect()]), out = []; for (const s of document.querySelectorAll('.sk-r')) { const a = s.getBoundingClientRect(); if (a.width < 40 || a.right > innerWidth || a.bottom > innerHeight) out.push('size ' + s.dataset.id); for (const [n, b] of all) if (b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top) out.push(`${s.dataset.id}×${n}`); } return out; });
  check(!hit.length, `the three buttons are finger-sized and clear of the others ${hit}`);
  const b = await pg.locator('.sk-r[data-id=recon]').boundingBox(); await pg.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); check(await until(() => window.__overrun.medals().recon > 0), 'a tap calls it in'); check(errs.length === 0, 'no errors ' + errs.slice(0, 2).join(' | ')); await ctx.close();
}
await browser.close(); srv?.kill(); console.log(`${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
