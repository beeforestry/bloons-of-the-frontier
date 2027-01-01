// t210: playing as the monster. Insects outrun a survivor, giants run and their steps hurt, the Beekeeper smokes and sends bees, the
// blimp flies over everything, rams and bombs, every boss has two abilities, and the AI plays them too.
// Usage: npm run build && node tests/e2e_monster.mjs [insects|giants|boulder|scarab|keeper|blimp|dragon|dragonai|ai|weaver|weaverwall|weaverai|weavertd|touch ...] [--no-shots]   (DIST=dir to test another build)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), SHOTS = !argv.includes('--no-shots');
const OUT = process.env.OUT ?? path.join(ROOT, 'screenshots', 'monster'); mkdirSync(OUT, { recursive: true });
const port = 12000 + Math.floor(Math.random() * 900), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let fails = 0, passes = 0;

async function session(name, { map = 'tropical', bots = '1', touch = false } = {}, run) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 960, height: 540 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const out = [], check = (ok, msg) => { ok ? passes++ : fails++; out.push(`  ${ok ? '✓' : '✗'} ${msg}`); }, E = (f, a) => pg.evaluate(f, a);
  const until = async (f, ms = 9000, a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(100); } return false; };
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
  const start = async () => {
    await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-survival', { timeout: 30000 }); await pg.click('#menu-survival');
    await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', bots);
    await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
    check(await until(() => !!window.__possess?.cur, 50000), 'in first person');
    await E(() => { const o = window.__overrun; o.noBrains(true); o.noSpawn(true); o.noEvents(true); o.killMobs(); });
    await until(() => window.__overrun.state().players.every((p) => !p.unit || window.__overrun.ov.player(p.pid).unit.dropT <= 0), 5000);
  };
  /** Rise as monster `id` and stand in open ground with the survivor 20 m ahead (east). */
  const be = async (id) => {
    if (await E(() => window.__overrun.ov.me.role === 'survivor')) await E(() => { window.__overrun.setDowns(1); window.__overrun.killUnit(0); });
    else await E(() => { const e = window.__overrun.ov.me.enemy; e.hp = 0.5; e.takeDamage(window.__game.g, 1e5, 'bullet'); });
    await until(() => window.__overrun.screen().includes('turn')); await pg.click(`.ov-pick[data-mon="${id}"]`); await E(() => window.__overrun.skipRespawn());
    check(await until((id) => window.__overrun.ov.me.role === 'turned' && window.__possess.cur?.obj?.data?.id === id, 40000, id), `you are the ${id}`);
    await until((id) => window.__possess.cur.third || window.__possess.cur.vm.kind.startsWith('bug_'), 20000); await until(() => window.__possess.cur.curtainDone, 30000);
    await E(() => { const o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, at = window.__open; o.ov.powers.lobs = []; o.ov.powers.throws = []; e.ov.windup = undefined; /* what the AI began while the view loaded */ u.health.hp = u.health.max; u.manual = null; e.x = at.x; e.y = at.y; if (e.ov.alt != null) e.ov.alt = window.__possess.cur.standAt(at.x, at.y) + 9; o.teleport(at.x + 20 / o.ov.S, at.y, 10); });
  };
  /** Metres covered in `sec` s of game time holding a direction (1 = run). */
  const pace = (run, sec = 1.5) => E(([run, sec]) => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, x = e.x, y = e.y; g.paused = true; e.ov.dashT = 0; e.manual = { ...e.manual, aim: 0, fire: false, mx: 1, my: 0, mz: 0, sprint: run }; g.paused = false; for (let i = 0; i < 60; i++) g.update(1 / 60); const x1 = e.x, y1 = e.y; for (let i = 0; i < sec * 60; i++) g.update(1 / 60); const v = Math.hypot(e.x - x1, e.y - y1) * o.ov.S / sec; e.manual.mx = 0; e.x = x; e.y = y; if (e.ov.vel) e.ov.vel = [0, 0, 0]; return v; }, [run, sec]);
  /** The widest open spot near the middle of the map (map px). */
  const open = () => E(() => { const g = window.__game.g, S = window.__overrun.ov.S, P = window.__possess.cur, R = 32 / S; let best = null, bs = 1e9; for (let i = 0; i < 6000; i++) { const x = g.map.width * (0.12 + Math.random() * 0.76), y = g.map.height * (0.12 + Math.random() * 0.76); let h0 = P.standAt(x, y), ok = h0 > 1.2, lo = h0, hi = h0; for (let a = -2; a < 34 && ok; a += 1) for (const w of [-4, 0, 4]) { const qx = x + a / S, qy = y + w / S; if (!g.walkable(qx, qy)) { ok = false; break; } const h = P.standAt(qx, qy); lo = Math.min(lo, h); hi = Math.max(hi, h); } if (ok && hi - lo < bs) { bs = hi - lo; best = { x, y, bs }; } } window.__open = best; return best; });
  try { await run({ pg, E, until, shot, check, start, be, pace, open }); } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await browser.close(); console.log(`— ${name}\n${out.join('\n')}`);
}
/** Press a key, let the game see it, then run `sec` s of game time; returns what the survivor lost and the counters. */
const use = (E, key, sec, dist) => E(async ([key, sec, dist]) => {
  const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, c = window.__possess.cur, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  u.health.hp = u.health.max; u.health.armor = 0; o.teleport(e.x + dist / o.ov.S, e.y, 10); c.aimAt(u.x, u.y, c.standAt(u.x, u.y) + 1); await raf();
  e.ov.abilCd = 0; e.ov.abil2Cd = 0; const m0 = o.ov.mobs.size; window.dispatchEvent(new KeyboardEvent('keydown', { key, code: 'Key' + key.toUpperCase() })); await raf(); window.dispatchEvent(new KeyboardEvent('keyup', { key })); let hit = 0; u.takeDamage = (_, n) => { hit += n; return 1; }; // (a big blow kills outright)
  let lobs = 0, smoked = 0; for (let i = 0; i < sec * 60; i++) { g.update(1 / 60); lobs = Math.max(lobs, o.ov.powers.lobs.length); smoked = Math.max(smoked, u.smokedT > 0 ? u.smokeSlow : 0); }
  delete u.takeDamage; return { hit, mobs: o.ov.mobs.size - m0, lobs, smoked, cd: [e.ov.abilCd, e.ov.abil2Cd] };
}, [key, sec, dist]);
/** t211: bosses and the Beekeeper are played from behind: the camera hangs back, the whole body is on screen, and turning the view turns around it. */
const behind = async (E, check, pg, tall = 0.35) => {
  await E(() => { const c = window.__possess.cur; c.yaw = -Math.PI / 2; c.pitch = -0.12; }); await pg.waitForTimeout(700);
  const r = await E(() => { const c = window.__possess.cur, e = c.obj, S = window.__overrun.ov.S, p = c.camera.position, f = p.clone().set(e.x * S, 0, e.y * S), d = Math.hypot(p.x - f.x, p.z - f.z), top = f.clone(), foot = f.clone(), g = e.ov.alt ?? c.standAt(e.x, e.y); foot.y = g; top.y = g + c.body.h; for (const v of [top, foot]) v.project(c.camera); const q = c.camera.getWorldDirection(p.clone()); return { third: c.third, d, over: c.camera.position.y - c.standAt(p.x / S, p.z / S), top: top.y, foot: foot.y, x: (top.x + foot.x) / 2, ahead: q.x, shown: !c.hideMe, vm: c.vm.kind }; });
  check(r.third && r.shown && r.d > 2.5 && r.over > 0.4 && r.ahead > 0.9 && Math.abs(r.x) < 0.45 && r.top < 1.02 && r.top - r.foot > tall, `…seen from ${r.d.toFixed(1)} m behind, whole body in the picture (top ${r.top.toFixed(2)}, feet ${r.foot.toFixed(2)} of ±1)`);
};
const SPRINT = 5.1; // m/s, a Frontier Marine flat out (the fastest survivor on foot runs 6.2)

const parts = {
  insects: () => session('the insects', {}, async ({ pg, E, shot, check, start, be, pace, open }) => {
    await start(); const at = await open(); check(!!at, `an open spot (${at?.bs.toFixed(1)} m of relief)`);
    for (const [id, walk, run] of [['scavenger', 7, 9], ['hunter', 5.8, 8], ['charger', 4.8, 6.6], ['brood', 4.4, 6]]) {
      await be(id); await behind(E, check, pg, 0.15); { const hp = await E(() => window.__overrun.ov.me.enemy.maxHp); check(hp >= 2400, `${id}: ${hp} health, more than any trooper`); } const a = await pace(false), b = await pace(true); check(a > walk && b > run && b > SPRINT, `…${a.toFixed(1)} m/s walking, ${b.toFixed(1)} running (a marine sprints ${SPRINT})`);
      if (id === 'hunter') {
        await pg.keyboard.down('Shift'); await pg.keyboard.down('w'); await pg.waitForTimeout(500); const v = await E(() => [window.__possess.cur.ctl.sprint, window.__possess.cur.sprintK, document.querySelectorAll('.ps-abil button').length]); await shot('hunter_run'); await pg.keyboard.up('w'); await pg.keyboard.up('Shift');
        check(v[0] && v[1] > 0.4, 'Shift + W runs');
        const q = await use(E, 'q', 0.6, 9); check(q.cd[0] > 0, 'Q pounces');
      }
    }
  }),
  giants: () => session('the giants', {}, async ({ E, shot, check, start, be, pace, open, pg }) => {
    await start(); await open();
    for (const id of ['boss_dreadnought', 'bile_titan']) {
      await be(id); await behind(E, check, pg); await shot(id + '_3p'); const a = await pace(false), b = await pace(true); check(a > 4 && b > 6.5 && b < 9, `…${a.toFixed(1)} m/s walking, ${b.toFixed(1)} running`);
      const s = await E((id) => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, P = o.ov.powers, res = []; for (const run of [false, true]) { u.health.hp = u.health.max; const h = u.health.hp, n0 = P.stats.stomps; for (let i = 0; i < 150; i++) { o.teleport(e.x + (o.ov.bodyM(e) + 0.9) / o.ov.S, e.y, 10); e.manual = { ...e.manual, fire: false, mx: 1, my: 0, sprint: run }; e.ov.biteCd = 9; g.update(1 / 60); if (u.health.hp < h && !res[+run]) res[+run] = { dmg: h - u.health.hp }; } res[+run] = { ...(res[+run] ?? { dmg: 0 }), steps: P.stats.stomps - n0 }; e.x = window.__open.x; } e.manual.mx = 0; return res; }, id);
      check(s[0].dmg > 0 && s[1].dmg > s[0].dmg && s[1].steps > s[0].steps, `its steps hurt whoever is underfoot (−${s[0].dmg.toFixed(0)} a step walking, −${s[1].dmg.toFixed(0)} running, ${s[0].steps} / ${s[1].steps} steps in 2.5 s)`);
      const q = await use(E, 'q', 0.9, id === 'bile_titan' ? 9 : 6); check(q.hit > 10, `Q: ${id === 'bile_titan' ? 'acid' : 'smash'} (−${q.hit.toFixed(0)})`); await shot(id);
      const r = await use(E, 'r', 2.2, id === 'bile_titan' ? 18 : 21); check(id === 'bile_titan' ? r.mobs === 4 : r.lobs === 1 && r.hit > 15, id === 'bile_titan' ? `R: hatches ${r.mobs} Scavengers` : `R: throws a boulder (−${r.hit.toFixed(0)} at 21 m)`);
      await E(() => window.__overrun.killMobs());
    }
  }),
  boulder: () => session('the Dreadnought again: boulders, healing, the map', {}, async ({ E, check, start, be, open, pg, until }) => {
    await start(); await open();
    // a boulder goes to whoever is in front of it, near or far
    await be('boss_dreadnought'); const far = []; for (const d of [11, 27]) far.push(await use(E, 'r', 3, d)); check(far.every((q) => q.lobs === 1 && q.hit > 15), `the boulder reaches 11 m and 27 m (${far.map((q) => '−' + q.hit.toFixed(0)).join(', ')})`);
    // left alone it heals, under fire it doesn't
    const heal = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, go = (s, hurt) => { const h = e.hp; for (let i = 0; i < s * 60; i++) { if (hurt && i % 60 === 0) e.takeDamage(g, 5, 'bullet'); g.update(1 / 60); } return e.hp - h; }; o.teleport(e.x + 60 / o.ov.S, e.y, 10); e.manual = { ...e.manual, mx: 0, my: 0, fire: false }; e.hp = e.maxHp * 0.5; go(0.1); e.takeDamage(g, 5, 'bullet'); const wait = go(4.5), rest = go(5.5), fire = go(6, true); go(6); go(45); return { max: e.maxHp, wait, rest, fire, full: e.hp === e.maxHp }; });
    check(heal.max >= 4000 && heal.wait <= 0 && heal.rest > heal.max * 0.08 && heal.fire < 0 && heal.full, `${heal.max} health; it heals once it has been left alone for 5 s (+${heal.rest.toFixed(0)} in 5 s, all of it in the end), not under fire (${heal.fire.toFixed(0)})`);
    // out to the map and back in: nothing goes off by itself
    const n = await E(() => { const e = window.__overrun.ov.me.enemy; for (const u of window.__game.g.units) u.dropT = 99; /* no prey: the AI has it meanwhile */ e.ov.abilCd = e.ov.abil2Cd = 0; window.__possess.exit?.(); return e.manual == null; }); await pg.waitForTimeout(300);
    const again = await E(() => { return !document.querySelector('#ov-fp').hidden; }); await E(() => document.querySelector('#ov-fp').click()); await until(() => !!window.__possess.cur?.obj, 15000); await pg.waitForTimeout(700);
    const cd = await E(() => { const e = window.__overrun.ov.me.enemy; return [e.ov.abilCd, e.ov.abil2Cd]; }); check(n && again && cd.every((v) => v <= 0), `leaving to the map and coming back sets off no ability (${n}, ${again}, ${cd})`);
  }),
  scarab: () => session('the Scarab Walker', {}, async ({ E, shot, check, start, be, pace, open, pg }) => {
    await start(); await open(); await be('boss_scarab'); await behind(E, check, pg); await shot('scarab_3p'); const b = await pace(true); check(b > 6.3, `…runs at ${b.toFixed(1)} m/s`);
    const q = await use(E, 'q', 0.9, 20); check(q.hit > 15, `Q: laser at 20 m (−${q.hit.toFixed(0)})`); const r = await use(E, 'r', 0.5, 18); check(r.mobs === 2, `R: releases ${r.mobs} Hunters`); await shot('scarab');
  }),
  keeper: () => session('the Beekeeper', {}, async ({ E, shot, check, start, be, pace, open, pg }) => {
    await start(); await open(); await be('apiarist'); await behind(E, check, pg); const a = await pace(false), b = await pace(true); check(a > 4.6 && b > 6.4, `…${a.toFixed(1)} m/s walking, ${b.toFixed(1)} running`);
    await pg.waitForTimeout(800); await shot('keeper');
    const q = await use(E, 'q', 1, 8); check(q.smoked >= 0.5, `Q: the smoke slows a survivor's shots by ${(q.smoked * 100).toFixed(0)}%`); await pg.waitForTimeout(500); await shot('keeper_smoke');
    const r = await use(E, 'r', 0.35, 16); await pg.waitForTimeout(150); await shot('keeper_bees'); const h = await E(() => { const g = window.__game.g, u = window.__overrun.ov.player(10).unit; for (let i = 0; i < 300; i++) g.update(1 / 60); return [window.__overrun.ov.powers.stats.stings, u.health.max - u.health.hp]; });
    check(r.lobs === 6 && h[0] >= 5 && h[1] > 15, `R: ${r.lobs} bees chase and sting it ${h[0]} times (−${h[1].toFixed(0)})`);
    check(await E(() => { const g = window.__game.g, e = window.__overrun.ov.me.enemy; e.ov.abilCd = 9; g.smokeClouds.length = 0; for (let i = 0; i < 480; i++) g.update(1 / 60); return g.smokeClouds.length === 0; }), 'no smoke on its own: it is yours to use');
  }),
  blimp: () => session('the Zeppelin (El Morro)', { map: 'morro' }, async ({ E, shot, check, start, be, pace, open, pg, until }) => {
    await start(); await open(); await be('boss_zeppelin'); await behind(E, check, pg); await shot('blimp');
    const a = await pace(false), b = await pace(true); check(a > 6.5 && b > 10.5, `…${a.toFixed(1)} m/s, ${b.toFixed(1)} flat out`);
    // real keys: look up and hold W
    await E(() => { const c = window.__possess.cur; c.pitch = 0.7; }); const z0 = await E(() => window.__overrun.ov.me.enemy.ov.alt); await pg.keyboard.down('w'); check(await until((z) => window.__overrun.ov.me.enemy.ov.alt > z + 4, 15000, z0), 'looking up and flying forward climbs'); await pg.keyboard.up('w'); await shot('blimp_up');
    const z1 = await E(() => window.__overrun.ov.me.enemy.ov.alt); await pg.keyboard.down('c'); check(await until((z) => window.__overrun.ov.me.enemy.ov.alt < z - 3, 15000, z1), 'C sinks'); await pg.keyboard.up('c');
    // anywhere: straight across the fort, walls, buildings and the sea included
    const f = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, m = g.map, P = window.__possess.cur, out = []; for (const [x0, y0, x1, y1] of [[1900, 1500, 3300, 1900], [2600, 2300, 2600, 900], [m.width - 200, 300, 200, m.height - 300]]) { e.x = x0; e.y = y0; e.ov.alt = P.standAt(x0, y0) + 3; e.ov.vel = [0, 0, 0]; const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0); let low = 99, t = 0; for (; t < 60 * 90 && (e.x - x0) * Math.cos(a) + (e.y - y0) * Math.sin(a) < L - 60; t++) { e.manual = { ...e.manual, aim: a, fire: false, mx: Math.cos(a), my: Math.sin(a), mz: -0.15, sprint: true }; e.stepped = 0; o.ov.powers.fly(e, 1 / 60, Math.cos(a), Math.sin(a), -0.15, true); low = Math.min(low, e.ov.alt - P.standAt(e.x, e.y)); } out.push({ t: t / 60, low, L: L * o.ov.S, done: t < 60 * 90 }); } return out; });
    check(f.every((q) => q.done && q.low > 0.8), `crosses the whole map, over walls and water (${f.map((q) => `${q.L.toFixed(0)} m in ${q.t.toFixed(0)} s, never under ${q.low.toFixed(1)} m`).join('; ')})`);
    // ramming
    const r = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, P = window.__possess.cur, res = []; for (const [run, back] of [[false, 8], [true, 22]]) { u.health.hp = u.health.max; const at = window.__open; o.teleport(at.x + 24 / o.ov.S, at.y, 10); e.x = u.x - back / o.ov.S; e.y = u.y; e.ov.alt = P.standAt(e.x, e.y) + 3; e.ov.vel = [0, 0, 0]; const n0 = o.ov.powers.stats.rams; let hit = 0; u.takeDamage = (_, n) => { hit += n; return 1; }; for (let i = 0; i < 240 && o.ov.powers.stats.rams === n0; i++) { o.teleport(at.x + 24 / o.ov.S, at.y, 10); e.manual = { ...e.manual, aim: 0, fire: false, mx: 1, my: 0, mz: -0.1, sprint: run }; g.update(1 / 60); } delete u.takeDamage; res.push({ hit, n: o.ov.powers.stats.rams - n0, back: e.ov.vel[0] }); } return res; });
    check(r.every((q) => q.n === 1 && q.back < 0) && r[1].hit > r[0].hit + 8, `ramming hurts, the faster the harder (−${r[0].hit.toFixed(0)}, −${r[1].hit.toFixed(0)}), and it bounces off`);
    const hi = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit; u.health.hp = u.health.max; e.x = u.x - 40; e.y = u.y; e.ov.alt = window.__possess.cur.standAt(u.x, u.y) + 14; e.ov.vel = [8, 0, 0]; for (let i = 0; i < 90; i++) { e.manual = { ...e.manual, fire: false, mx: 1, my: 0, mz: 0 }; g.update(1 / 60); } return u.health.max - u.health.hp; }); check(hi === 0, 'passing 14 m overhead does not');
    // bombs
    const bomb = await E(async () => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, c = window.__possess.cur; u.health.hp = u.health.max; e.x = u.x; e.y = u.y; e.ov.alt = c.standAt(u.x, u.y) + 9; e.ov.vel = [0, 0, 0]; e.ov.biteCd = 0; const n = e.ov.bites; c.setFire(true); await new Promise((r) => setTimeout(r, 350)); c.setFire(false); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); e.manual.mx = 0; for (let i = 0; i < 150; i++) g.update(1 / 60); return [e.ov.bites - n, u.health.max - u.health.hp, o.ov.powers.stats.booms]; });
    check(bomb[0] >= 1 && bomb[1] > 8, `a click drops a bomb (−${bomb[1].toFixed(0)})`);
    const q = await use(E, 'q', 2.4, 2); check(q.lobs >= 2 && q.hit > 10, `Q: carpet bombs (−${q.hit.toFixed(0)})`); const s = await use(E, 'r', 0.5, 12); check(s.mobs === 4, `R: drops ${s.mobs} Scavengers`);
    const dead = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy; o.killMobs(); e.hp = 0.5; e.takeDamage(g, 1e5, 'bullet'); for (let i = 0; i < 30; i++) g.update(1 / 60); return [e.alive, g.enemies.filter((q) => q.alive).map((q) => q.data.id)]; }); check(!dead[0] && !dead[1].length, `shot down it is gone, no smaller balloon flies on (${dead[1]})`);
  }),
  // t275
  dragon: () => session('Cinderwyrm (El Morro)', { map: 'morro' }, async ({ E, shot, check, start, be, pace, open, pg, until }) => {
    await start(); await open(); await be('boss_dragon'); check(await until(() => window.__possess.cur.drakes3d?.ready, 20000), 'its model is there'); await behind(E, check, pg, 0.12); await shot('dragon');
    const a = await pace(false), b = await pace(true); check(a > 6.8 && b > 11, `…${a.toFixed(1)} m/s, ${b.toFixed(1)} flat out`);
    await E(() => { window.__overrun.ov.player(10).unit.safeUntil = 1e9; }); // (it outlives the test: what it is dealt is counted)
    const q = await use(E, 'q', 0.9, 16); await E(() => { window.__game.g.paused = true; }); await pg.waitForTimeout(300); await E(() => { window.__game.g.paused = false; }); await pg.waitForTimeout(500); await shot('dragon_fire'); const q2 = await E(() => { const g = window.__game.g; for (let i = 0; i < 120; i++) g.update(1 / 60); g.drakes.flames.length = 0; return window.__overrun.ov.dragons.stats; }); check(q2.streams === 1 && (q.hit > 30 || q2.burnt > 0), `Q: a stream of fire burns what lies along it (${q.hit.toFixed(0)}, ${q2.burnt})`);
    const r = await use(E, 'r', 0.9, 14); check(r.mobs === 3, `R: it roars and ${r.mobs} of its young come`);
    await E(() => { const o = window.__overrun, e = o.ov.me.enemy; for (const q of o.ov.mobs) if (q.data.wyrm) q.alive = false; for (let i = 0; i < 90; i++) window.__game.g.update(1 / 60); e.ov.abil3Cd = 0; }); const f = await use(E, 'f', 1.25, 20); await pg.waitForTimeout(500); await shot('dragon_land'); check(f.hit > 40, `F: a crash landing crushes who stands there (${f.hit.toFixed(0)})`);
    const n = await E(async () => { const g = window.__game.g, o = window.__overrun, c = window.__possess.cur; for (let i = 0; i < 180; i++) g.update(1 / 60); const s0 = o.ov.dragons.stats.balls; o.ov.me.enemy.ov.biteCd = 0; c.setFire(true); await new Promise((r) => setTimeout(r, 400)); c.setFire(false); return o.ov.dragons.stats.balls - s0; }); await shot('dragon_ball'); check(n >= 1, 'a click throws a fireball');
  }),
  dragonai: () => session('hunted by Cinderwyrm', { map: 'tropical' }, async ({ E, shot, check, start, open, pg, until }) => {
    await start(); await open(); await E(() => { const o = window.__overrun, u = o.ov.me.unit, at = window.__open; o.teleport(at.x, at.y, 0); u.takeDamage = () => 0; const e = window.__d = o.ov.spawnWild('boss_dragon', 0.5, { x: at.x + 24 / o.ov.S, y: at.y }); e.ov.side = 1; window.__look = () => { const c = window.__possess.cur, q = window.__d; c.aimAt(q.x, q.y, q.ov.alt); }; window.__look(); });
    check(await until(() => window.__possess.cur.drakes3d?.ready, 20000), 'its model is there'); const go = (s, d = '') => E(([s, d]) => { const g = window.__game.g, e = window.__d; g.paused = true; for (let i = 0; i < 1500 && !(e.drg?.s === s && e.drg.t > +d); i++) { g.paused = false; g.update(1 / 30); } window.__look(); const ok = e.drg?.s === s; g.paused = true; return ok; }, [s, d]);
    const see = async (n) => { await E(() => { window.__game.g.paused = false; window.__look(); }); await pg.waitForTimeout(450); await E(() => window.__look()); await pg.waitForTimeout(250); await shot(n); };
    await E(() => { window.__d.drgT = 0; window.__d.ov.abilCd = 0; window.__d.ov.abil3Cd = 99; }); check(await go('run', '0.15'), 'it burns a strip'); await see('dragonai_fire'); await E(() => { window.__d.ov.abil3Cd = 0; window.__d.drgT = 0; }); check(await go('breath', '0.2'), 'lands and sweeps its fire'); await see('dragonai_ground');
    const end = await E(() => { const g = window.__game.g, o = window.__overrun, e = window.__d; g.paused = false; e.hp = 0.5; e.takeDamage(g, 1e5, 'bullet'); for (let i = 0; i < 30; i++) g.update(1 / 60); return [e.alive, o.ov.me.points ?? 0]; }); check(!end[0], `shot, it falls (${end[1]} points)`); await see('dragonai_dead');
  }),
  ai: () => session('the AI plays them', { bots: '2' }, async ({ E, shot, check, start, until, open }) => {
    await start(); await open();
    for (const id of ['boss_zeppelin', 'boss_dreadnought', 'apiarist']) {
      const r = await E((id) => { const g = window.__game.g, o = window.__overrun, ov = o.ov, p = ov.player(10), at = window.__open; ov.setDowns; if (p.role === 'survivor') { o.setDowns(1, 10); o.killUnit(10); } else { p.enemy.hp = 0.5; p.enemy.takeDamage(g, 1e5, 'bullet'); } g.update(1 / 60); ov.action(10, 'turn', { id }); o.skipRespawn(); g.update(1 / 60); const e = p.enemy; if (!e || e.data.id !== id) return { id: e?.data.id ?? p.role };
        e.x = at.x; e.y = at.y; if (e.ov.alt != null) e.ov.alt += 0; let lost = 0, low = 1e9, near = 1e9; o.teleport(at.x + 24 / ov.S, at.y); const u = ov.me.unit; u.manual = null; u.takeDamage = (_, n) => { lost += n; return 1; }; for (const b of ov.players) if (b.pid === 11 && b.unit) { b.unit.x = at.x + 200 / ov.S; }
        for (let i = 0; i < 900; i++) { const h = u.health.hp; g.update(1 / 60); lost += Math.max(0, h - u.health.hp); u.health.hp = u.health.max; o.teleport(at.x + 24 / ov.S, at.y); near = Math.min(near, Math.hypot(e.x - u.x, e.y - u.y) * ov.S); if (!e.alive) break; }
        return { id, lost, near, rams: ov.powers.stats.rams, booms: ov.powers.stats.booms, stomps: ov.powers.stats.stompHits, stings: ov.powers.stats.stings }; }, id);
      check(r.lost > 30, `${id}: reaches the survivor (${r.near?.toFixed(1)} m) and takes ${r.lost?.toFixed(0)} health in 15 s ${JSON.stringify(id === 'boss_zeppelin' ? { rams: r.rams, bombs: r.booms } : id === 'apiarist' ? { stings: r.stings } : { steps: r.stomps })}`);
      if (id === 'boss_zeppelin') { await E(() => { const o = window.__overrun, e = o.ov.player(10).enemy, u = o.ov.me.unit, c = window.__possess.cur; if (e && c) { e.x = u.x + 14 / o.ov.S; e.y = u.y; e.ov.alt = c.standAt(e.x, e.y) + 7; c.aimAt(e.x, e.y, e.ov.alt); } }); await new Promise((r) => setTimeout(r, 400)); await shot('ai_blimp'); }
    }
  }),
  // t217: the Weaver: webs that hook from afar, slow and draw the prey in, and a meal at the end
  weaver: () => session('the Weaver', {}, async ({ E, shot, check, start, be, pace, open, pg, until }) => {
    await start(); await open(); await be('boss_weaver'); await behind(E, check, pg); await shot('weaver_3p'); const a = await pace(false), b = await pace(true); check(a > 4.6 && b > 6.6, `…${a.toFixed(1)} m/s walking, ${b.toFixed(1)} running`);
    for (const d of [20, 44]) { // a real key press, aimed at them
      const q = await E(async (d) => {
        const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, c = window.__possess.cur, S = o.ov.S, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), at = window.__open; g.webs.ties = []; u.webFreeT = 0; u.health.hp = u.health.max; u.health.armor = 0;
        e.x = at.x - (d > 30 ? 12 : 0) / S; e.y = at.y; o.teleport(e.x + d / S, e.y, 10); u.holdFire = true; c.aimAt(u.x, u.y, c.standAt(u.x, u.y) + 1); await raf(); e.ov.abilCd = 0; const h0 = u.health.hp, r0 = u.rateMul; window.dispatchEvent(new KeyboardEvent('keydown', { key: 'q', code: 'KeyQ' })); await raf(); window.dispatchEvent(new KeyboardEvent('keyup', { key: 'q' }));
        let i = 0; for (; i < 120 && !g.webs.hold(u); i++) g.update(1 / 60); const on = !!g.webs.hold(u), x0 = u.x, h1 = u.health.hp; g.update(1 / 60); const rate = u.rateMul / r0; for (let k = 0; k < 120; k++) g.update(1 / 60); const pulled = (x0 - u.x) * S; let t = 2; while (g.webs.hold(u) && t < 9) { g.update(1 / 60); t += 1 / 60; }
        return { on, fly: i / 60, rate, pulled, hurt: h0 - u.health.hp, max: u.health.max, t, again: u.webFreeT };
      }, d);
      check(q.on && q.rate < 0.7, `Q hooks a survivor ${d} m away (${q.fly.toFixed(2)} s in the air); they shoot at ${(q.rate * 100).toFixed(0)}%`);
      check(q.pulled > 1.5 && q.pulled < 6 && q.hurt > 1 && q.hurt < q.max * 0.2, `…it draws them ${q.pulled.toFixed(1)} m closer in 2 s and hardly hurts (−${q.hurt.toFixed(0)} of ${q.max})`); check(q.t > 4 && q.t < 6 && q.again > 1, `…lets go after ${q.t.toFixed(1)} s, and can't hook them again at once`);
    }
    // no aimbot: aimed 12 degrees off it misses; a wall in between stops it
    const miss = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit; u.webFreeT = 0; o.teleport(e.x + 20 / o.ov.S, e.y, 10); g.webs.cast(e, 0.21); for (let i = 0; i < 120; i++) g.update(1 / 60); return !g.webs.hold(u) && !g.webs.shots.length; }); check(miss, 'aimed beside them it misses');
    const eat = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, S = o.ov.S, bite = (web) => { u.webFreeT = 0; g.webs.ties = []; u.health.hp = u.health.max; u.health.armor = 0; o.teleport(e.x + (o.ov.bodyM(e) + 1) / S, e.y, 10); if (web) g.webs.hook(e, u); e.hp = e.maxHp * 0.5; e.ov.biteCd = 0; e.ov.healT = 9; let h = 0; u.takeDamage = (_, n) => { h += n; return 1; }; const H = e.hp; for (let i = 0; i < 20; i++) { e.manual = { ...e.manual, aim: 0, fire: i < 3, mx: 0, my: 0 }; g.update(1 / 60); } e.manual = { ...e.manual, fire: false }; delete u.takeDamage; return [h, e.hp - H]; }; return [bite(false), bite(true)]; });
    check(eat[0][0] > 5 && eat[1][0] > eat[0][0] * 1.4 && eat[1][1] > 40, `a bite takes ${eat[0][0].toFixed(0)}, in the web ${eat[1][0].toFixed(0)}, and that feeds it (+${eat[1][1].toFixed(0)})`);
    const dash = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy; e.ov.abil2Cd = 0; const x = e.x; o.teleport(e.x, e.y + 30 / o.ov.S, 10); e.manual = { ...e.manual, mx: 1, my: 0, aim: 0, sprint: true, fire: false }; o.ov.monsterAbility(g, e, 2); for (let i = 0; i < 54; i++) g.update(1 / 60); e.manual.mx = 0; return (e.x - x) * o.ov.S; }); check(dash > 8, `R skitters ${dash.toFixed(1)} m in 0.9 s`);
    const snap = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit; u.webFreeT = 0; g.webs.ties = []; e.hp = e.maxHp; g.webs.hook(e, u); g.update(1 / 60); const a = !!g.webs.hold(u); e.takeDamage(g, e.maxHp * 0.12, 'bullet'); g.update(1 / 60); return a && !g.webs.hold(u); }); check(snap, 'hurting it snaps the web');
    const cut = await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, was = u.mel; u.webFreeT = 0; g.webs.ties = []; g.webs.hook(e, u); const a = !!g.webs.hold(u); u.mel = { swing: {}, phase: 1 }; g.webs.step(1 / 60); u.mel = was; return a && !g.webs.hold(u); }); check(cut, 'the swing of a sword cuts it');
    await E(() => { const g = window.__game.g, o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(10).unit, c = window.__possess.cur; u.webFreeT = 0; e.x = window.__open.x; e.y = window.__open.y; o.teleport(e.x + 9 / o.ov.S, e.y, 10); c.aimAt(u.x, u.y, c.standAt(u.x, u.y) + 1); g.webs.cast(e, 0); }); check(await until(() => window.__game.g.webs.ties.length > 0 && window.__possess.cur.webs3d?.stats.strands > 0, 6000), 'the strand shows in 3D'); await shot('weaver_web');
  }),
  weaverwall: () => session('the Weaver and the walls (El Morro)', { map: 'morro' }, async ({ E, check, start }) => {
    await start();
    const r = await E(() => { const g = window.__game.g, o = window.__overrun, ov = o.ov, S = ov.S, u = ov.me.unit, e = ov.spawnMob('boss_weaver', { x: u.x, y: u.y }, 1); u.health.max = u.health.hp = 1e5; e.stunT = 1e4; let clear = 0, hit = 0, blocked = 0, through = 0; const P = window.__possess.cur;
      for (let i = 0; i < 40000 && clear + blocked < 60; i++) { const x = g.map.width * (0.1 + 0.8 * Math.random()), y = g.map.height * (0.1 + 0.8 * Math.random()), a = Math.random() * 6.28, X = x + Math.cos(a) * 14 / S, Y = y + Math.sin(a) * 14 / S; if (!g.walkable(x, y) || !g.walkable(X, Y)) continue; let top = -9; const h0 = P.standAt(x, y), h1 = P.standAt(X, Y); if (Math.abs(h0 - h1) > 1) continue; for (let k = 1; k < 14; k += 0.25) top = Math.max(top, P.standAt(x + Math.cos(a) * k / S, y + Math.sin(a) * k / S)); const wall = top > Math.max(h0, h1) + 3, open = top < Math.max(h0, h1) + 0.6; if (wall ? blocked >= 30 : !open || clear >= 30) continue; e.x = x; e.y = y; o.teleport(X, Y); u.webFreeT = 0; g.webs.ties = []; g.webs.shots = []; g.webs.cast(e, a); for (let k = 0; k < 40; k++) g.webs.step(1 / 60); const on = !!g.webs.hold(u); if (wall) { blocked++; through += +on; } else { clear++; hit += +on; } }
      return { clear, hit, blocked, through }; });
    check(r.clear >= 10 && r.hit >= r.clear * 0.9 && r.blocked >= 10 && r.through === 0, `in the open ${r.hit} of ${r.clear} webs hook, across a wall ${r.through} of ${r.blocked}`);
  }),
  weaverai: () => session('the Weaver on its own', { bots: '2' }, async ({ E, shot, check, start, open, pg, until }) => {
    await start(); await open();
    const r = await E(() => { const g = window.__game.g, o = window.__overrun, ov = o.ov, S = ov.S, u = ov.me.unit, at = window.__open; o.noBrains(false); for (const p of ov.players) if (p.pid !== 0 && p.unit) { p.unit.x = at.x + 300 / S; p.unit.health.max = p.unit.health.hp = 1e5; } const e = ov.spawnMob('boss_weaver', { x: at.x, y: at.y }, 1); let first = 0, slowed = 0, near = 99, lost = 0, held = 0; u.manual = null; const s0 = { ...g.webs.stats }; u.takeDamage = (_, n) => { lost += n; return 1; }; // a webbed bite kills outright
      for (let i = 0; i < 1200; i++) { o.teleport(at.x + 30 / S, at.y); g.update(1 / 60); u.manual = null; if (g.webs.tied(e, u)) { first ||= i / 60; held++; } near = Math.min(near, Math.hypot(e.x - u.x, e.y - u.y) * S); e.hp = e.maxHp; } delete u.takeDamage;
      return { first, held: held / 60, near, lost, thrown: g.webs.stats.thrown - s0.thrown, meals: g.webs.stats.meals - s0.meals, max: u.health.max }; });
    check(r.first > 0 && r.thrown >= 2 && r.meals >= 1 && r.near < 5 && r.lost > 60, `it hooks you after ${r.first.toFixed(1)} s, comes over (${r.near.toFixed(1)} m) and eats: ${JSON.stringify({ ...r, held: +r.held.toFixed(1), lost: Math.round(r.lost) })}`);
    const n = await E(() => { const o = window.__overrun, ov = o.ov; o.killMobs(); o.noEvents(false); const e = ov.spawnWeaver(0.5); return [e.maxHp, e.turnedBy]; }); check(n[0] > 5000 && n[0] < 20000 && n[1] === -1, `the one that comes by itself has ${n[0].toFixed(0)} health`);
    check(await until(() => !!document.body.textContent.includes('THE WEAVER is hunting'), 6000), 'and it is announced');
  }),
  weavertd: () => session('the Weaver on the lanes', {}, async ({ E, shot, check, pg, until }) => {
    await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-defense:not([disabled])'); await pg.click('#menu-defense'); await pg.click('#maps [data-map=tropical]'); await pg.waitForFunction(() => window.__game?.freeCells);
    const r = await E(() => { const T = window.__game, g = T.g; T.addCredits(1e5); const p = g.paths[0], free = T.freeCells(400).map((c) => g.grid.cellCenter(c[0], c[1])), near = (k) => Math.min(...free.map((q) => Math.hypot(q.x - p.at(p.length * k).x, q.y - p.at(p.length * k).y))), K = [0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.65].sort((a, b) => near(a) - near(b))[0], at = p.at(p.length * K); let n = 0; for (const c of T.freeCells(400).map((c) => ({ c, d: Math.hypot(g.grid.cellCenter(c[0], c[1]).x - at.x, g.grid.cellCenter(c[0], c[1]).y - at.y) })).sort((a, b) => a.d - b.d)) { if (n >= 2) break; if (T.placeTower('dart_monkey', c.c[0], c.c[1])) n++; } const sq = g.deploySquad('marine', { x: at.x + 30, y: at.y + 30 });
      const e = g.spawnEnemy('boss_weaver', Math.max(0, p.length * K - 330), 0, 0); e.maxHp = e.hp = 1e5; let slow = 1, rate = 1, side = 0, stop = 0; const s0 = { ...g.webs.stats }, tot = () => g.towers.reduce((a, t) => a + t.health.hp, 0) + g.units.reduce((a, u) => a + Math.max(0, u.health.hp), 0); const h0 = tot(); let firstHook = 0, hAt = 0, pr = e.progress;
      for (let i = 0; i < 1500 && e.alive; i++) { g.update(1 / 60); if (g.webs.ties.length && !firstHook) { firstHook = i / 60; hAt = tot(); window.__e = e; } for (const t of g.towers) if (t.webbedT > 0) rate = Math.min(rate, t.smokeK); side = Math.max(side, Math.abs(e.divert)); if (e.progress === pr) stop++; pr = e.progress; }
      return { towers: n, squad: !!sq, firstHook, rate, side, stop: stop / 60, thrown: g.webs.stats.thrown - s0.thrown, hooked: g.webs.stats.hooked - s0.hooked, meals: g.webs.stats.meals - s0.meals, lost: h0 - tot(), at: e.progress / p.length }; });
    check(r.towers === 2 && r.firstHook > 0 && r.hooked >= 2 && r.rate < 0.7, `it hooks towers and troops from afar; a webbed tower works at ${(r.rate * 100).toFixed(0)}%`); check(r.meals >= 2 && r.side > 15 && r.stop > 1 && r.lost > 60, `it leaves its lane (${r.side.toFixed(0)} px), stops and eats: ${JSON.stringify(r)}`);
    await E(() => { const g = window.__game.g, p = g.paths[0]; for (const e of g.enemies) e.alive = false; g.webs.ties = []; for (const o of [...g.towers, ...g.units]) o.webFreeT = 0; g.deploySquad('marine', p.at(p.length * 0.5)); const e = g.spawnEnemy('boss_weaver', p.length * 0.5 - 150, 0, 0); e.webT = 0.2; const v = window.__view; if (v) { v.zoom = 1.6; v.x = e.x; v.y = e.y; } }); await until(() => window.__game.g.webs.ties.length > 0, 8000); await pg.waitForTimeout(300); await shot('weaver_td');
  }),
  touch: () => session('on a phone', { touch: true }, async ({ E, shot, check, start, be, open, pg, until }) => {
    await start(); await open(); await be('boss_dreadnought');
    const vis = await E(() => { const r = (id) => { const b = document.querySelector(id), q = b?.getBoundingClientRect(); return b && !b.hidden && q.width > 20 ? [q.x + q.width / 2, q.y + q.height / 2] : null; }; return { run: r('#ps-tsprint'), a1: r('[data-bug="1"]'), a2: r('[data-bug="2"]'), fire: r('#ps-fire') }; });
    check(Object.values(vis).every(Boolean), `buttons for running, biting and both abilities ${JSON.stringify(vis)}`); await shot('touch');
    if (vis.run) { await pg.touchscreen.tap(...vis.run); check(await E(() => window.__possess.cur.sprint), 'RUN runs'); }
    if (vis.a2) { await E(() => { window.__overrun.ov.me.enemy.ov.abil2Cd = 0; }); await pg.waitForTimeout(200); await pg.touchscreen.tap(...vis.a2); check(await until(() => (window.__overrun.ov.me.enemy.ov.abil2Cd ?? 0) > 0), 'the second ability works by tap'); }
  }),
};
const want = argv.filter((a) => parts[a]), q = want.length ? [...want] : Object.keys(parts);
await Promise.all([0, 1].map(async () => { while (q.length) await parts[q.shift()](); }));
srv.kill(); console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
