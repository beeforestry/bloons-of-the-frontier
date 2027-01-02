// t197: going down in survival. First fall: watch the team until an ally (person or AI) revives you. Second fall: rise as a
// mob or a boss. The AI squadmates revive, buy and build on their own.
// Usage: npm run build && node tests/e2e_revive.mjs [desk|rescue|turn|bots|team|hive|touch|pad ...] [--no-shots]   (no names = all, in parallel pairs)
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), SHOTS = !argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'revive'); mkdirSync(OUT, { recursive: true });
const port = 5300 + Math.floor(Math.random() * 600), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
const base = `http://127.0.0.1:${port}/`;
let fails = 0, passes = 0;

async function session(name, { map = 'tropical', bots = '2', hive = false, touch = false } = {}, run) {
  const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await browser.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: bots === '3' ? { width: 560, height: 340 } : { width: 960, height: 560 } });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const out = [], check = (ok, msg) => { ok ? passes++ : fails++; out.push(`  ${ok ? '✓' : '✗'} ${msg}`); };
  const E = (f, a) => pg.evaluate(f, a);
  const until = async (f, ms = 9000, a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(120); } return false; };
  /** Run the match forward in game time (a software renderer is far slower than a real screen) until `f` holds. */
  const sim = async (f, sec = 20, a) => { for (let t = 0; t < sec; t += 2) { if (await E(`(() => { const f = ${f}, a = ${JSON.stringify(a ?? null)}, g = window.__game.g; for (let i = 0; i < 120; i++) { if (f(a)) return true; g.update(1 / 60); } return !!f(a); })()`)) { await frames(2); return true; } await frames(1); } return false; };
  const frames = (n = 2) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
  const P = (pid = 0) => E((pid) => window.__overrun.state().players.find((p) => p.pid === pid), pid);
  const start = async () => {
    await pg.goto(base + '?fpq=low'); await pg.waitForSelector('#menu-survival', { timeout: 30000 }); await pg.click('#menu-survival');
    await pg.selectOption('#ov-map', map); if (!hive) await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', bots);
    await (hive ? startOld(pg, 'hive') : pg.click('#ov-solo')); await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
    check(await until(() => !!window.__possess?.cur, 50000), 'in first person');
    await E((hive) => { const o = window.__overrun; o.noBrains(true); o.noSpawn(true); if (!hive) o.noEvents(true); o.killMobs(); window.__cur0 = window.__possess.cur; }, hive);
    await until(() => window.__overrun.state().players.every((p) => !p.unit || window.__overrun.ov.player(p.pid).unit.dropT <= 0), 5000);
  };
  try { await run({ frames, sim, pg, E, until, shot, P, check, start }); } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 2).join(' | ') : ''));
  await browser.close(); console.log(`— ${name}\n${out.join('\n')}`);
}
const V = () => { const c = window.__possess.cur; return { spec: c.spec, same: c === window.__cur0, obj: window.__overrun.ov.players.find((p) => p.unit === c.obj)?.pid ?? null, gun: c.gun.visible, bar: !!document.querySelector('.ps-spec:not([hidden])'), text: document.querySelector('.ps-spec')?.innerText ?? '', marks: c.downed?.count ?? 0, cam: Math.hypot(c.camera.position.x - c.obj.x * window.__overrun.ov.S, c.camera.position.z - c.obj.y * window.__overrun.ov.S) }; };

const parts = {
  desk: () => session('down, watch, get up, fall for good (Isla de Cabras)', {}, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start();
    await E(() => { const o = window.__overrun, m = o.ov.me.unit; o.teleport(m.x + 300, m.y, 10); o.teleport(m.x + 340, m.y + 120, 11); o.killUnit(0); });
    check(await until(() => window.__overrun.ov.me.role === 'down' && window.__possess.cur?.spec), 'the first fall leaves you down, not turned');
    await pg.waitForTimeout(1500); let v = await E(V);
    check(v.same && v.obj === 10 && !v.gun, 'the view moves to an ally without leaving first person');
    check(v.cam > 1 && v.cam < 5, `…from over their shoulder (${v.cam.toFixed(1)} m)`);
    check(v.bar && /You're down/.test(v.text) && /Closest ally is \d+ m/.test(v.text), `…with a bar saying so (“${v.text.replace(/\s+/g, ' ')}”)`);
    check(v.marks === 1, 'your body is marked on the ground');
    check(await E(() => window.__overrun.screen()) === '' && await E(() => getComputedStyle(document.getElementById('ps-cross')).display) === 'none', 'no monster picker, no crosshair');
    await shot('watching');
    await pg.keyboard.press('d'); await pg.waitForTimeout(300); check((await E(V)).obj === 11, 'D switches to the next ally');
    await pg.keyboard.press('a'); await pg.waitForTimeout(300); check((await E(V)).obj === 10, 'A switches back');
    await pg.keyboard.press('e'); check(await until(() => !window.__overrun.inFP()), 'E opens the tactical map');
    await pg.waitForTimeout(600); check(!(await E(() => window.__overrun.inFP())) && /Watch the team/.test(await pg.innerText('#ov-fp')), '…and stays there, with a “Watch the team” button'); await shot('map_down');
    await pg.click('#ov-fp'); check(await until(() => window.__overrun.inFP() && window.__possess.cur?.spec, 30000), '…which goes back to watching');
    // an AI squadmate comes over
    const b0 = await P(10), c0 = await P(11); await E(() => window.__overrun.noBrains(false));
    check(await sim(() => window.__overrun.ov.me.reviver >= 10, 25), 'an AI squadmate runs over and starts reviving'); await sim(() => window.__overrun.ov.me.reviveK > 0.45); await pg.waitForTimeout(300); await shot('being_revived');
    check(/is reviving you/.test((await E(V)).text), '…and the bar says who');
    check(await sim(() => window.__overrun.ov.me.role === 'survivor', 15), 'you are back on your feet');
    const m = await P(); v = await E(V); await E(() => window.__overrun.noBrains(true));
    check(m.unit.hp >= m.unit.max * 0.45 && m.unit.hp <= m.unit.max * 0.75, `…with half your health (${Math.round(m.unit.hp)}/${m.unit.max})`);
    check(v.obj === 0 && v.gun && !v.bar && v.marks === 0, '…in your own shoes, gun up, marks gone');
    const b1 = await P(10), c1 = await P(11); check(b1.earned - b0.earned + c1.earned - c0.earned >= 100, 'the reviver earns ★');
    const s0 = await E(() => window.__game.g.stats.manualShots); await E(() => window.__possess.cur.setFire(true)); check(await until((s) => window.__game.g.stats.manualShots > s, 6000, s0), 'your gun fires again'); await E(() => window.__possess.cur.setFire(false));
  }),
  rescue: () => session('you get an AI squadmate up (Isla de Cabras)', {}, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start();
    // you revive an ally
    await E(() => { const o = window.__overrun, u = o.ov.me.unit; o.teleport(u.x + 110, u.y, 10); o.killUnit(10); }); check(await until(() => window.__overrun.ov.player(10).role === 'down'), 'an AI squadmate can go down too');
    check(await until(() => /is down · \d+ m/.test(document.getElementById('ov-down').textContent)), `…and the HUD says where (“${await E(() => document.getElementById('ov-down').textContent)}”)`);
    await E(() => { const o = window.__overrun, p = o.ov.player(10); o.teleport(p.bodyX - 16, p.bodyY); const c = window.__possess.cur; c.aimAt(p.bodyX, p.bodyY, 0.3); });
    check(await until(() => /revive/.test(document.getElementById('ov-prompt').textContent) && !document.getElementById('ov-prompt').hidden), 'standing over them offers a revive'); await shot('revive_prompt');
    await pg.keyboard.press('f'); check(await sim(() => window.__overrun.ov.player(10).reviveK > 0.2), 'F starts it'); await shot('reviving');
    await E(() => { const o = window.__overrun, p = o.ov.player(10); o.teleport(p.bodyX - 160, p.bodyY); }); await pg.waitForTimeout(400);
    check(await E(() => { const p = window.__overrun.ov.player(10); return p.reviveK === 0 && p.reviver < 0; }), 'walking off cancels it');
    await E(() => { const o = window.__overrun, p = o.ov.player(10); o.teleport(p.bodyX - 16, p.bodyY); }); await pg.waitForTimeout(200); const p0 = await P(); await pg.keyboard.press('f');
    check(await sim(() => window.__overrun.ov.player(10).role === 'survivor', 15) && (await P()).points - p0.points >= 100, 'staying close gets them up, for 100 ★');
  }),
  turn: () => session('the second fall: a mob or a boss (Isla de Cabras)', {}, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start(); await E(() => { const o = window.__overrun; o.setDowns(1); o.killUnit(0); }); check(await until(() => window.__overrun.screen().includes('turn')), 'the second fall opens the picker');
    const cards = await E(() => [...document.querySelectorAll('.ov-pick[data-mon]')].map((b) => [b.dataset.mon, b.classList.contains('boss')]));
    check(cards.length === 15 && cards.filter((c) => c[1]).length === 7, `eight mobs and seven bosses to choose from (${cards.map((c) => c[0]).join(', ')})`);
    await pg.waitForFunction(() => [...document.querySelectorAll('.ov-pick img')].every((i) => i.complete && i.naturalWidth > 0), null, { timeout: 15000 }); await shot('picker');
    for (const [id, dmg] of [['bile_titan', 'acid'], ['boss_scarab', 'laser'], ['boss_dreadnought', 'smash']]) {
      if (id !== 'bile_titan') { await E(() => { window.__overrun.ov.me.enemy.hp = 0.5; window.__overrun.ov.me.enemy.takeDamage(window.__game.g, 50, 'bullet'); }); await until(() => window.__overrun.screen().includes('turn')); }
      await pg.click(`.ov-pick[data-mon="${id}"]`); const wait = (await P()).respawnT; check(wait > 2.5, `${id}: a boss takes its time (${wait.toFixed(0)} s)`);
      await E(() => window.__overrun.skipRespawn()); check(await until((id) => window.__overrun.ov.me.role === 'turned' && window.__possess.cur?.obj?.data?.id === id, 40000, id), '…you see through its eyes');
      await until((id) => window.__possess.cur.vm.kind.includes(id.replace('boss_', '')), 20000, id);
      await E(() => { const o = window.__overrun, e = o.ov.me.enemy, u = o.ov.player(11).unit; u.health.hp = u.health.max; o.teleport(e.x + { bile_titan: 80, boss_scarab: 150, boss_dreadnought: 55 }[e.data.id], e.y, 11); }); await frames(3);
      const q = await E(async () => { const o = window.__overrun, g = window.__game.g, e = o.ov.me.enemy, c = window.__possess.cur, u = o.ov.player(11).unit, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))), go = (n) => { for (let i = 0; i < n; i++) g.update(1 / 60); };
        c.aimAt(u.x, u.y, 1); await raf(); const d = Math.hypot(u.x - e.x, u.y - e.y) * o.ov.S; let hit = 0; u.takeDamage = (_, n) => { hit += n; return 1; }; e.ov.abilCd = 0; c.bugAbility(); await raf(); go(45); delete u.takeDamage;
        c.setMove(-1, 0); await raf(); const x0 = e.x, y0 = e.y; go(60); c.setMove(0, 0); return { hp: e.maxHp, hit, d, eye: c.camera.position.y, ms: Math.hypot(e.x - x0, e.y - y0) * o.ov.S }; });
      check(q.hp >= 1500 && q.hit > 5, `…its ${dmg} hurts a survivor ${q.d.toFixed(1)} m away (−${q.hit.toFixed(0)})`); check(q.ms > 3.5 && q.ms < 5.5, `…and it walks at ${q.ms.toFixed(1)} m/s`); await shot('as_' + id);
    }
    const left = await E(() => { const ov = window.__overrun.ov, p = ov.player(11), held = !!ov.bossFull(p); ov.playerLeft(0); const r = [held, !ov.bossFull(p), !ov.me.enemy.manual]; ov.playerBack(0); return r; });
    check(left.every(Boolean), 'a boss who disconnects goes to the AI and frees the boss slot');
    await E(() => { window.__overrun.killUnit(10); window.__overrun.killUnit(11); }); await until(() => window.__overrun.state().phase === 'done');
    check((await E(() => window.__overrun.state())).result === 'turned', 'when the last survivor falls the hive wins, downed or not'); await pg.waitForTimeout(400); await shot('end');
  }),
  bots: () => session('AI squadmates on their own (Isla de Cabras)', { bots: '3' }, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start();
    await E(() => { const o = window.__overrun; o.bare(); o.noBrains(false); for (const p of [10, 11, 12]) o.addPoints(1500, p); });
    check(await sim(() => [10, 11, 12].every((id) => window.__overrun.state().players.find((p) => p.pid === id).fp.length > 0), 20), 'each buys a perk with its own ★');
    check(await sim(() => window.__game.g.towers.filter((t) => t.owner >= 10).length >= 3, 25), 'they build towers');
    await E(() => { for (const p of [10, 11, 12]) window.__overrun.addPoints(6000, p); });
    check(await sim(() => window.__overrun.brains().some((b) => b.bought.some((x) => x.startsWith('up:'))), 30), `…and raise them (${await E(() => window.__overrun.brains().map((b) => b.bought.join(' ')).join(' / '))})`);
    const d = await E(() => { const q = window.__overrun.landDrop(); window.__overrun.ov.drop.t = 30; return q; }); /* the clock of events stands still here: it has waited its 10 s */  check(await sim(() => window.__overrun.brains().some((b) => b.bought.includes('drop')), 40), `one goes and opens the supply drop (${!!d})`);
    await E(() => { const o = window.__overrun; for (const p of [10, 11, 12]) { const k = o.ov.player(p); k.kills = 0; } o.spawnNear('scavenger', 4, 300); o.spawnNear('hunter', 3, 340); });
    check(await sim(() => window.__overrun.state().monsters === 0, 40), 'they clear a pack'); check((await E(() => window.__overrun.state().players.filter((p) => p.bot).reduce((a, p) => a + p.kills, 0))) > 0, '…and get the kills');
  }),
  team: () => session('AI squadmates look after each other (Isla de Cabras)', { bots: '3' }, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start(); await E(() => window.__overrun.noBrains(false));
    // two down at once: the last one standing gets both up
    await E(() => { window.__overrun.killUnit(10); window.__overrun.killUnit(11); }); await until(() => window.__overrun.ov.downed().length === 2);
    check(await sim(() => window.__overrun.ov.downed().length === 0, 45) && (await P(12)).revives >= 1 && await E(() => window.__overrun.ov.players.reduce((n, p) => n + (p.revives ?? 0), 0)) === 2, `the last AI squadmate gets the others up (the first may help with the second) (still down ${await E(() => window.__overrun.ov.downed().length)}, revives ${await E(() => window.__overrun.ov.players.map((p) => `${p.pid}:${p.revives ?? 0}`).join(' '))})`);
    // second fall: it turns by itself and hunts
    await E(() => { window.__overrun.noBrains(true); window.__overrun.killUnit(10); }); check(await sim(() => window.__overrun.ov.player(10).role === 'turned', 16), `on its second fall one rises as a ${(await P(10)).mon}`);
    const go = await E(async () => { const o = window.__overrun, e = o.ov.player(10).enemy, near = () => Math.min(...o.ov.survivors().map((p) => Math.hypot(p.unit.x - e.x, p.unit.y - e.y))), a = near(); for (let i = 0; i < 240; i++) window.__game.g.update(1 / 60); return [a, near(), e.alive]; });
    check(go[1] < go[0] - 10 || go[1] < 90, `…and comes for the team (${go[0].toFixed(0)} → ${go[1].toFixed(0)} px)`); await shot('bots');
    const ms = await E(() => window.__overrun.brains()[0].ms); check(ms < 2, `their thinking costs ${ms} ms a step`);
  }),
  hive: () => session('El Morro, Hive Rounds', { map: 'morro', hive: true }, async ({ frames, sim, pg, E, until, shot, P, check, start }) => {
    await start(); await until(() => window.__overrun.nav?.()?.ready ?? !!window.__possess.cur.fort, 60000); await pg.waitForTimeout(5000);
    await E(() => { const o = window.__overrun; o.addPoints(9000, 10); o.addPoints(9000, 11); o.ov.restT = 60; o.noBrains(false); });
    check(await sim(() => window.__overrun.state().players.filter((p) => p.bot).every((p) => p.perks.length + p.fp.length >= 2), 45), `AI squadmates buy at the stations (${await E(() => window.__overrun.brains().map((b) => b.bought.join(' ')).join(' / '))})`);
    // fall on the other side of the bastion: they walk there on the ramps
    const far = await E(() => { const o = window.__overrun, m = o.ov.me.unit; o.teleport(2204, 1948); o.teleport(2470, 1905, 10); o.teleport(2470, 1890, 11); const d = Math.hypot(2470 - 2298, 1905 - 2010) * o.ov.S; o.killUnit(0); return d; });
    check(await until(() => window.__overrun.ov.me.role === 'down' && window.__possess.cur?.spec), 'down on El Morro'); await pg.waitForTimeout(1200); await shot('morro_watching');
    check(await sim(() => window.__overrun.ov.me.role === 'survivor', 45), `revived from ${far.toFixed(0)} m away, across the bastion`);
    check(await until(() => !window.__possess.cur.spec && window.__possess.cur.obj === window.__overrun.ov.me.unit), 'back in your own shoes');
    await E(() => { window.__overrun.noBrains(true); window.__overrun.buy; window.__overrun.killUnit(0); }); check(await until(() => window.__overrun.screen().includes('turn')), 'the second fall opens the picker here too');
    await pg.click('.ov-pick[data-mon="boss_dreadnought"]'); await E(() => window.__overrun.skipRespawn()); check(await until(() => window.__overrun.ov.me.role === 'turned' && window.__possess.cur?.isBug, 60000), 'rising as the Dreadnought on El Morro'); await pg.waitForTimeout(3000); await shot('morro_dreadnought');
  }),
  touch: () => session('phone, landscape', { touch: true }, async ({ frames, sim, pg, E, until, shot, check, start }) => {
    await start(); await E(() => { const o = window.__overrun, m = o.ov.me.unit; o.teleport(m.x + 200, m.y, 10); o.killUnit(0); });
    await until(() => window.__possess.cur?.spec); await pg.waitForTimeout(700); await shot('touch_watching');
    const b = await E(() => { const r = document.querySelector('.ps-spec [data-d="1"]').getBoundingClientRect(), k = document.querySelector('.ps-spec').getBoundingClientRect(), f = document.getElementById('ps-fire'); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, in: k.left >= 0 && k.right <= innerWidth && k.bottom <= innerHeight, hit: document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.dataset.d, fire: getComputedStyle(f).display }; });
    check(b.in && b.w >= 44 && b.h >= 44 && b.hit === '1' && b.fire === 'none', `the bar fits, its buttons are ${b.w}×${b.h} and on top; FIRE is gone`);
    const o0 = (await E(V)).obj; await pg.touchscreen.tap(b.x, b.y); await pg.waitForTimeout(300); check((await E(V)).obj !== o0, 'a tap switches ally');
    await E(() => { const o = window.__overrun; const m = o.ov.me; o.teleport(m.bodyX + 14, m.bodyY, 11); o.revive(0, 11); }); check(await sim(() => window.__overrun.ov.me.role === 'survivor', 12), 'revived');
    await E(() => { const o = window.__overrun, u = o.ov.me.unit; o.teleport(u.x + 15, u.y, 10); o.killUnit(10); }); check(await until(() => { const u = document.getElementById('ps-tuse'); return !u.hidden && /Revive/.test(u.textContent); }), 'the USE button turns into Revive'); await pg.waitForTimeout(400); await shot('touch_revive');
    const u = await E(() => { const r = document.getElementById('ps-tuse').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await pg.touchscreen.tap(...u);
    check(await sim(() => window.__overrun.ov.player(10).role === 'survivor', 12), 'one tap and staying close revives them');
  }),
  pad: () => session('controller', {}, async ({ frames, sim, pg, E, until, check, start }) => {
    await start(); const press = async (b) => { await E((b) => { const p = window.__pad.pad; p.fake = { ...(p.fake ?? { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) }), buttons: Array.from({ length: 17 }, (_, i) => (i === b ? 1 : 0)) }; }, b); await pg.waitForTimeout(250); await E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) }; }); await pg.waitForTimeout(250); };
    await press(0); await E(() => window.__overrun.killUnit(0)); await until(() => window.__possess.cur?.spec); await pg.waitForTimeout(500);
    const o0 = (await E(V)).obj; await press(5); check((await E(V)).obj !== o0, 'RB switches ally'); await press(4); check((await E(V)).obj === o0, 'LB switches back');
    await E(() => { const o = window.__overrun, m = o.ov.me; o.teleport(m.bodyX + 14, m.bodyY, 11); o.revive(0, 11); }); await until(() => window.__overrun.ov.me.role === 'survivor' && !window.__possess.cur.spec, 12000);
    await E(() => { const o = window.__overrun, u = o.ov.me.unit; o.teleport(u.x + 15, u.y, 10); o.killUnit(10); }); await until(() => !document.getElementById('ov-prompt').hidden); await press(3);
    check(await sim(() => window.__overrun.ov.player(10).role === 'survivor', 12), 'Ⓨ revives');
  }),
};
const want = argv.filter((a) => parts[a]), list = want.length ? want : Object.keys(parts);
const q = [...list]; await Promise.all([0, 1].map(async () => { while (q.length) await parts[q.shift()](); }));
srv.kill(); console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
