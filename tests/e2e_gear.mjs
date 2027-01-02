// t224: the gear station: near the start, F / USE / Ⓨ opens the menu, you change on the spot and keep ★, bought perks and your share of health.
// Usage: DIST=<plain build> node tests/e2e_gear.mjs [tropical|morro] [desk|touch|pad] [overrun|hive|mission] [outDir]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const [map = 'tropical', dev = 'desk', mode = 'overrun', out = ''] = process.argv.slice(2), touch = dev === 'touch', port = 4200 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await b.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 960, height: 540 } }), pg = await ctx.newPage(); pg.setDefaultTimeout(60000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? '  ok  ' : '  FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)); };
pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await pg.addInitScript((pad) => { localStorage.setItem('bof.tutorialDone', '1'); if (pad) { const P = window.__tpad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })), connected: true, id: 'Xbox test', index: 0, mapping: 'standard', timestamp: 1 }; navigator.getGamepads = () => { P.timestamp++; return [P, null, null, null]; }; } }, dev === 'pad');
const E = (f, a) => pg.evaluate(f, a), until = async (f, ms = 12000, a) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(100); } return false; };
const btn = async (i) => { await E((i) => { const q = window.__tpad.buttons[i]; q.pressed = true; q.value = 1; }, i); await pg.waitForTimeout(260); await E((i) => { const q = window.__tpad.buttons[i]; q.pressed = false; q.value = 0; }, i); await pg.waitForTimeout(260); };
await pg.goto(`http://127.0.0.1:${port}/?fpq=${out ? 'high' : 'low'}`); await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0');
await (mode === 'overrun' ? pg.click('#ov-solo') : startOld(pg, mode));
if (mode === 'mission') { await pg.waitForSelector('#ov-screen button'); await E(() => window.__overrun.pick('marine')); } else await pg.click('.ov-pick[data-cls="marine"]');
check(await until(() => window.__overrun.state().phase === 'live' && !!window.__possess?.cur, 60000), `${map} ${dev} ${mode}: in first person`);
await E(() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); });
const g0 = await E(() => { const o = window.__overrun.ov, s = o.stations.find((x) => x.id === 'gear'), u = o.me.unit; return s && { m: Math.hypot(s.x - u.x, s.y - u.y) * o.S, walk: o.clearWalk(u, s) }; });
check(g0 && g0.m < 16 && g0.walk, 'a gear station a few steps from the start, with a clear way to it', g0);
const near = () => E(() => { const o = window.__overrun, s = o.ov.stations.find((x) => x.id === 'gear'), u = o.ov.me.unit, d = Math.hypot(s.x - u.x, s.y - u.y), k = o.ov.px(2.2) / d; o.teleport(s.x + (u.x - s.x) * k, s.y + (u.y - s.y) * k); window.__possess.cur.aimAt(s.x, s.y, 1.6); });
await near(); check(await until(() => !document.getElementById('ov-prompt').hidden && /Gear Station/.test(document.getElementById('ov-prompt').textContent)), 'the prompt says so', await E(() => document.getElementById('ov-prompt').textContent));
await pg.waitForTimeout(700); if (out) { await pg.screenshot({ path: `${out}/gear_${map}_${dev}_${mode}_station.png` }); }
const isOpen = () => !document.getElementById('gr-menu').hidden;
const open = async () => { if (dev === 'desk') await pg.keyboard.press('f'); else if (dev === 'pad') await btn(3); else await pg.tap('.ps-tuse'); return until(isOpen, 5000); };
check(await open(), 'it opens the character menu'); await pg.waitForTimeout(300); if (out) await pg.screenshot({ path: `${out}/gear_${map}_${dev}_${mode}_menu.png` });
const n = await E(() => document.querySelectorAll('#gr-menu [data-gear]').length); check(n === (mode === 'mission' ? 2 : 4), `${n} characters to choose from`);
const S = () => E(() => { const p = window.__overrun.state().players[0], u = window.__overrun.ov.me.unit; return { cls: p.cls, id: p.unit.id, hp: p.unit.hp, max: p.unit.max, pts: p.points, fp: p.fp, uid: u.uid, shield: u.mel?.max ? u.mel.hp / u.mel.max : null, fpv: window.__possess.cur.obj === u }; });
await E(() => { const o = window.__overrun, u = o.ov.me.unit; o.addPoints(5000); if (!o.ov.rounds) o.ov.action(0, 'perk', { id: 'juggernaut' }); u.resyncTier(window.__game.g); u.health.hp = u.health.max / 2; });
const a = await S(), pick = async (id) => { if (!(await E(isOpen))) await open(); const i = await E((id) => [...document.querySelectorAll('#gr-menu [data-gear]')].findIndex((x) => x.dataset.gear === id), id);
  if (dev === 'desk') await pg.keyboard.press(String(i + 1)); else if (dev === 'touch') await pg.tap(`#gr-menu [data-gear="${id}"]`); else { const at = await E(() => [...document.querySelectorAll('#gr-menu [data-gear]')].findIndex((x) => x.classList.contains('sel'))); for (let k = at; k < i; k++) await btn(15); for (let k = at; k > i; k--) await btn(14); await btn(0); }
  const ok = await until((id) => window.__overrun.ov.me.unit.data.id === id && !(!document.getElementById('gr-menu').hidden), 8000, id); await pg.waitForTimeout(1300); return ok; };
check(await pick('knight'), 'you become the Knight and the menu closes'); const k = await S(); if (out) await pg.screenshot({ path: `${out}/gear_${map}_${dev}_${mode}_knight.png` });
check(k.uid === a.uid && k.fpv && k.cls === 'knight', 'same body, still in first person'); const h = await E(() => { const ov = window.__overrun.ov, u = ov.me.unit, was = [u.health.hp, u.health.max], M = 'marine', f = (id, k) => { if (k) u.health.hp = u.health.max * k; ov.action(0, 'gear', { id }); return [u.health.frac, u.health.max]; }; const m = f(M, 0.4), kn = f('knight'); u.health.hp = was[0]; return { m, kn }; }); // in one instant: Hive Rounds heals you while you wait
check(Math.abs(h.m[0] - 0.4) < 0.01 && Math.abs(h.kn[0] - 0.4) < 0.01 && h.kn[1] > h.m[1] * 2, 'his health, the same share of it', h);
check(k.pts === a.pts, 'your ★ stay'); check(await E(() => window.__possess.cur.melee.on && window.__possess.cur.melee.knight), 'sword and shield in hand'); check(k.shield > 0.9, 'a whole shield the first time');
if (mode !== 'mission') check(k.fp.join() === 'juggernaut', 'the bought perk stays, the marine\'s own perks go', k.fp);
await E(() => { const f = window.__overrun.ov.me.unit.mel; f.hp = f.max * 0.3; f.shield = 0.3; });
if (mode === 'mission') { check(await pick('marine'), 'and back to the rifleman'); }
else {
  check(await pick('odst'), 'then a Drop Trooper'); const o = await S(); check(o.fp.join() === 'juggernaut,fasthands,sprintboost', 'with the perks that come with him', o.fp); check(await E(() => !window.__possess.cur.melee.on && window.__possess.cur.perkKit.mag.on), 'a gun in hand, loaded');
}
await pick('knight'); check(Math.abs((await S()).shield - 0.3) < 0.15, 'no new shield by changing twice', String((await S()).shield));
await near(); check(await open(), 'open again'); await E(() => { const o = window.__overrun, s = o.ov.stations.find((x) => x.id === 'gear'); o.ov.me.unit.x = s.x + o.ov.px(9); }); check(await until(() => document.getElementById('gr-menu').hidden, 5000), 'the menu shuts when you walk off');
check(await E(() => /Walk up/.test(window.__overrun.ov.action(0, 'gear', { id: 'marine' }))), 'and nobody can change from afar');
if (mode === 'overrun') { await E(() => window.__overrun.landDrop()); check(await E(() => { const s = window.__overrun.ov.stations.map((x) => x.id); return s.includes('gear') && s.includes('drop'); }), 'a supply drop leaves the station where it is'); }
check(!errs.length, 'no page errors', errs.slice(0, 2)); await b.close(); srv.kill(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
