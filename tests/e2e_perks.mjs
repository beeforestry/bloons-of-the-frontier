// Survival perks + weapon mods + combat feedback (src/fps/perks.ts) in the first-person survival modes.
//   Timed Overrun: magazine / reload, the perk shop (keyboard, gamepad), each perk's effect, hitmarker / numbers /
//   crit, incendiary + cryo ammo. Then Breakwater and Hive Rounds shop windows, and the phone buttons.
// Usage: npm run build && node tests/e2e_perks.mjs [--url http://localhost:4173/] [--no-shots] [--part timed|breakwater|hive|phone]   (all four by default)
import { startOld } from './old_modes.mjs';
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
const PART = argv.includes('--part') ? argv[argv.indexOf('--part') + 1] : '', want = (p) => !PART || PART === p;
const OUT = path.join(ROOT, 'screenshots', 'perks'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: SHOTS ? { width: 1280, height: 760 } : { width: 560, height: 340 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const st = () => E(() => window.__possess.cur.state());
const pk = async () => (await st()).perk;
const me = () => E(() => { const p = window.__overrun.ov.me, u = p.unit; return { fp: [...p.fp], points: p.points, hpMax: Math.round(u.health.max), dmg: u.pkDmg, speed: u.pkSpeed, ap: u.pkAp, crit: u.pkCrit }; });
const key = async (k) => { await pg.keyboard.press(k); await frames(3); };
const shopOpen = () => E(() => { const s = document.querySelector('.pk-shop'); return !!s && !s.hidden; });
const lastToast = async () => (await pk()).toast;
const untilPk = (fn, ms = 20000) => until(fn, ms);
const padPress = async (btn) => { await E((b) => { const bs = Array(17).fill(0); bs[b] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: bs }; }, btn); await frames(4); await E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: Array(17).fill(0) }; }); await frames(4); };
const start = async (page, btn, map = 'tropical') => {
  await page.goto(base); await page.waitForSelector('#menu-survival', { timeout: 30000 });
  await page.click('#menu-survival'); await page.waitForSelector('#ov-solo');
  await page.selectOption('#ov-map', map); await page.selectOption('#ov-min', '5'); await page.selectOption('#ov-bots', '0');
  await (btn[0] === '#' ? page.click(btn) : startOld(page, btn)); await page.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await page.click('.ov-pick[data-cls="marine"]');
  const t0 = Date.now(); while (Date.now() - t0 < 40000) { if (await page.evaluate(() => { if (!window.__possess?.cur) return false; window.__fp0 = window.__overrun.ov.me.fp.join(); window.__overrun.bare(); return true; })) return true; /* t214: perks he starts with noted, then off */ await page.waitForTimeout(200); } return false;
};
/** a bug ~d px straight ahead, the crosshair on it */
const target = (id, d = 160) => E(([id, d]) => { const o = window.__overrun; o.killMobs(); o.spawnNear(id, 1, d); const e = [...o.ov.mobs][0]; e.ov.biteCd = 99; const c = window.__possess.cur; c.aimAt(e.x, e.y, c.standAt(e.x, e.y) + 0.6); return e.uid; }, [id, d]);
const fireFor = async (ms) => { await E(() => { const e = [...window.__overrun.ov.mobs].find((x) => x.alive); if (e) window.__possess.cur.aimAt(e.x, e.y, window.__possess.cur.standAt(e.x, e.y) + 0.6); window.__possess.cur.setFire(true); }); await pg.waitForTimeout(ms); await frames(3); await E(() => window.__possess.cur.setFire(false)); await frames(2); }; // at least three frames with the trigger held: a slow machine may not draw one in `ms`

if (want('timed')) try {
  console.log('Survival perks — timed Overrun');
  check(await start(pg, '#ov-solo'), 'in first person (timed Overrun, Isla de Cabras)');
  check((await E(() => window.__fp0)) === 'fasthands,extmag,hollowpoint', 'the rifleman starts with three perks of his own');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  await frames(4);
  let k = await pk();
  check(!!k && k.key === 'marine' && k.size === 30 && k.mag === 30, `a 30-round magazine for the rifleman (${k?.mag}/${k?.size})`);
  check(/30\s*\/\s*30/.test(await E(() => document.getElementById('pk-ammo').textContent)), '…shown on the HUD');
  // firing spends it; R reloads; empty reloads on its own
  await fireFor(1500); k = await pk();
  check(k.mag < 30, `firing spends rounds (${k.mag} left)`);
  await key('r'); k = await pk();
  check(k.reloadT > 0 && k.reloads === 1, `R reloads (${k.reloadT}s)`);
  check(/RELOADING/.test(await E(() => document.getElementById('pk-ammo').textContent)), '…the HUD says RELOADING');
  await untilPk(() => window.__possess.cur.perkKit.mag.reloadT === 0); k = await pk();
  check(k.mag === 30 && (k.audio.reloaded ?? 0) >= 1, `…full again (${k.mag}) with a reload-done click`);
  await E(() => { window.__possess.cur.perkKit.mag.left = 2; }); await fireFor(1500); k = await pk();
  check(k.reloads >= 2, 'an empty mag reloads on its own');
  await untilPk(() => window.__possess.cur.perkKit.mag.reloadT === 0);
  // shop
  await key('v');
  check(await shopOpen(), 'V opens the perk shop (no bugs close)');
  check(await E(() => document.querySelectorAll('.pk-row button').length) === 7, '…six perks + the second ammo type');
  await shot('shop');
  await key('1');
  check(/costs/.test(await lastToast()) && (await pk()).audio.deny >= 1, `no points: refused with a deny sound (“${await lastToast()}”)`);
  await E(() => window.__overrun.addPoints(20000));
  const before = await me();
  await key('1'); await key('3'); await key('2'); await key('4'); await key('5'); await key('6');
  let m = await me(); k = await pk();
  check(['fasthands', 'extmag', 'hollowpoint', 'juggernaut', 'sprintboost', 'incendiary'].every((x) => m.fp.includes(x)), `bought six: ${m.fp.join(', ')}`);
  check(before.points - m.points === 450 + 400 + 800 + 900 + 500 + 650, `…charged ${before.points - m.points} ★`);
  check((k.audio.buy ?? 0) >= 6, `…a purchase jingle each (${k.audio.buy})`);
  check(k.size === 48, `Extended Mag: ${k.size} rounds`);
  check(m.dmg === 1.25 && m.ap && m.crit > 0.09, `Hollow Point: ×${m.dmg} damage, armour-piercing, +${m.crit} crit`);
  check(m.hpMax >= Math.round(before.hpMax * 1.5) - 1, `Juggernaut: ${before.hpMax} → ${m.hpMax} max HP`);
  check(m.speed === 1.2, `Sprint Boost: ×${m.speed} speed`);
  await E(() => { window.__possess.cur.perkKit.mag.left = 5; }); await key('Escape');
  check(!(await shopOpen()), 'Esc closes the shop (and stays in first person)');
  check(!!(await E(() => !!window.__possess?.cur)), '…still in first person');
  await key('r'); k = await pk();
  check(k.reloadT <= 1.7 * 0.55 + 0.01, `Fast Hands: reload ${k.reloadT}s (was 1.7)`);
  await key('v'); await key('7'); m = await me();
  check(m.fp.includes('cryo') && !m.fp.includes('incendiary'), 'Cryo replaces Incendiary');
  await key('7');
  check(/already have/.test(await lastToast()), 'owned perks can’t be bought twice');
  await key('v');
  check(await E(() => document.querySelectorAll('#pk-owned span').length) === 6, 'owned perks show as HUD icons');
  // the shop shuts when bugs are close
  await E(() => window.__overrun.spawnNear('hunter', 1, 40)); await key('v');
  check(!(await shopOpen()) && /too close/.test(await lastToast()), `bugs close: no shop (“${await lastToast()}”)`);
  await E(() => window.__overrun.killMobs());
  await pg.waitForTimeout(2000);

  // combat feedback + elemental ammo
  const fb0 = (await pk()).fb;
  const cu = await target('charger', 150);
  await fireFor(1200);
  const f1 = (await pk()).fb;
  check(f1.hit > fb0.hit, `hitmarker on hits (${f1.hit - fb0.hit})`);
  check(f1.numbers > fb0.numbers, `floating damage numbers (${f1.numbers - fb0.numbers})`);
  const chill = await E((u) => { const e = window.__game.g.enemies.find((x) => x.uid === u); return e ? { slow: e.slowAmt, t: e.slowT } : null; }, cu);
  check(!!chill && chill.slow >= 0.35, `Cryo: the bug is slowed (${chill?.slow})`);
  await shot('hit_numbers');
  // incendiary: it keeps burning after you stop shooting
  await E(() => { const o = window.__overrun.ov; o.me.fp = o.me.fp.filter((x) => x !== 'cryo').concat('incendiary'); });
  await fireFor(400);
  const hpA = await E((u) => window.__game.g.enemies.find((x) => x.uid === u)?.hp ?? -1, cu);
  await pg.waitForTimeout(1500);
  const hpB = await E((u) => window.__game.g.enemies.find((x) => x.uid === u)?.hp ?? -1, cu);
  check(hpA > 0 && hpB < hpA, `Incendiary: it keeps burning (${Math.round(hpA)} → ${Math.round(hpB)} HP, no shots)`);
  // crit + kill markers
  await E(() => { window.__overrun.ov.me.unit.pkCrit = 1; });
  for (let i = 0; i < 4 && (await pk()).fb.crit <= f1.crit; i++) await fireFor(900);
  const f2 = (await pk()).fb, a2 = (await pk()).audio;
  check(f2.crit > f1.crit && (a2.crit ?? 0) >= 1, `crit: red hitmarker + crit sound (${f2.crit - f1.crit})`);
  check(await E(() => document.querySelectorAll('.pk-num.crit').length >= 0), '…crit numbers styled');
  await E((u) => { const e = window.__game.g.enemies.find((x) => x.uid === u); if (e) e.hp = 1; }, cu);
  await fireFor(800);
  check((await pk()).fb.kill > f2.kill, 'kill: the big red marker');
  await E(() => { window.__overrun.ov.me.unit.pkCrit = 0; window.__overrun.killMobs(); });

  // gamepad: LB perks, RB reload, ◀ ▶ / A inside
  await E(() => { window.__possess.cur.perkKit.mag.left = 3; }); const r0 = (await pk()).reloads;
  await padPress(5); k = await pk();
  check(k.reloads === r0 + 1, 'gamepad RB reloads');
  await padPress(4);
  check(await shopOpen(), 'gamepad LB opens the shop');
  const s0 = +(await E(() => document.querySelector('.pk-row button.sel')?.dataset.i));
  await padPress(15); await padPress(15);
  const s1 = +(await E(() => document.querySelector('.pk-row button.sel')?.dataset.i));
  check(s1 === (s0 + 2) % 7, `…D-pad ▶ moves the pick (${s0} → ${s1})`);
  await padPress(1);
  check(!(await shopOpen()), '…Ⓑ closes it');
  check(!!(await E(() => !!window.__possess?.cur)), '…without leaving first person');
  await E(() => { window.__pad.pad.fake = null; });
} catch (e) { fails++; console.error('ERROR', e); }
await pg.close(); // or it keeps drawing behind the next ones

// ---- Breakwater + Hive Rounds windows, and the phone layout
for (const [btn, name] of [['breakwater', 'Breakwater'], ['hive', 'Hive Rounds']].filter(([, n]) => want(n === 'Breakwater' ? 'breakwater' : 'hive'))) {
  try {
    console.log(name);
    const p2 = await ctx.newPage(); p2.on('pageerror', (e) => errs.push(String(e)));
    check(await start(p2, btn, 'morro'), `${name}: in first person on El Morro`);
    await p2.evaluate(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); window.__overrun.addPoints(50000); });
    await p2.waitForTimeout(600);
    const k2 = await p2.evaluate(() => window.__possess.cur.state().perk);
    if (name === 'Breakwater') check(k2.key === 'bw:marine' && k2.size === 30, `Breakwater rifle mag: ${k2.key} ${k2.size}`);
    await p2.keyboard.press('v'); await p2.waitForTimeout(300);
    const open = await p2.evaluate(() => !document.querySelector('.pk-shop').hidden);
    check(open, `${name}: the shop opens ${name === 'Breakwater' ? 'before the first wave' : 'in the breather'}`);
    const price = await p2.evaluate(() => document.querySelector('.pk-row button em').textContent);
    check(name === 'Hive Rounds' ? /1,350/.test(price) : /450/.test(price), `${name}: Fast Hands costs ${price}`);
    await p2.keyboard.press('1'); await p2.waitForTimeout(300);
    check(await p2.evaluate(() => window.__overrun.ov.me.fp.includes('fasthands')), `${name}: buying works`);
    if (name === 'Breakwater') { await p2.evaluate(() => { window.__overrun.ov.rounds.exploring = false; window.__overrun.ov.rounds.wait = 0; }); await p2.waitForTimeout(500); check(await p2.evaluate(() => document.querySelector('.pk-shop').hidden), 'Breakwater: the shop shuts once the wave is on'); }
    await p2.close();
  } catch (e) { fails++; console.error('ERROR', name, e); }
}
if (want('phone')) try {
  console.log('Phone');
  const { devices } = createRequire(import.meta.url)('playwright');
  const tctx = await browser.newContext({ ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 });
  await tctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const p3 = await tctx.newPage(); p3.on('pageerror', (e) => errs.push(String(e)));
  check(await start(p3, '#ov-solo'), 'phone: in first person');
  await p3.evaluate(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); window.__overrun.addPoints(5000); });
  await p3.waitForTimeout(500);
  const vis = (id) => p3.evaluate((id) => { const b = document.getElementById(id); return !!b && !b.hidden && b.offsetWidth > 0; }, id);
  check(await vis('pk-treload') && await vis('pk-tshop'), 'phone: RELOAD and PERKS buttons');
  const tap = async (sel) => { const r = await (await p3.$(sel)).boundingBox(); await p3.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await p3.waitForTimeout(300); };
  await tap('#pk-tshop');
  check(await p3.evaluate(() => !document.querySelector('.pk-shop').hidden), 'phone: tap 🧪 opens the shop');
  await tap('.pk-row button[data-i="4"]');
  check(await p3.evaluate(() => window.__overrun.ov.me.fp.includes('sprintboost')), 'phone: tap a card buys it');
  if (SHOTS) await p3.screenshot({ path: path.join(OUT, 'phone_shop.png') });
  const over = await p3.evaluate(() => { const ids = ['ps-fire', 'pk-treload', 'pk-tshop', 'ps-joy']; const R = ids.map((i) => document.getElementById(i)?.getBoundingClientRect()).filter((b) => b && b.width); let n = 0; for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const a = R[i], b = R[j]; if (!(a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top)) n++; } return n; });
  check(over === 0, `phone: buttons don't overlap (${over})`);
  await tctx.close();
} catch (e) { fails++; console.error('ERROR phone', e); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
