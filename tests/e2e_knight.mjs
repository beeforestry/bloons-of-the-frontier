// The Knight and the sword in first person (t214), one part per input: `keys` (mouse + keyboard), `touch` (phone), `pad` (controller).
//   keys:  the class screen (four classes on foot, starting perks, shield), a slash fells a pack, wheel = overhead / stab, right-click guards,
//          C bashes, the shield bar breaks and mends; a Marine draws a sword with C and gets his gun back with its rounds.
//   touch: SLASH / SHIELD / OVERHEAD / STAB / BASH buttons do what they say, none covers another; a Marine's SWORD button.
//   pad:   RT, RB, X, A, LT; D-pad left draws and holsters.
// Usage: npm run build && node tests/e2e_knight.mjs [keys|touch|pad ...]   (DIST=folder, --shots)
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), SHOTS = argv.includes('--shots');
const parts = argv.filter((a) => !a.startsWith('--')), want = (p) => !parts.length || parts.includes(p);
const OUT = path.join(ROOT, 'screenshots', 'knight'); mkdirSync(OUT, { recursive: true });
const port = 4300 + Math.floor(Math.random() * 700);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
const base = `http://127.0.0.1:${port}/?fpq=low`; await new Promise((r) => setTimeout(r, 800));
let fails = 0, passes = 0; const check = (ok, m) => { if (ok) { passes++; console.log('  ✓', m); } else { fails++; console.log('  ✗', m); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

async function open(opts, cls) {
  const ctx = await browser.newContext(opts); await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const E = (fn, a) => pg.evaluate(fn, a);
  const until = async (fn, ms = 20000, a) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, a)) return true; await pg.waitForTimeout(120); } return false; };
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 }); await pg.evaluate(() => document.getElementById('menu-survival').click()); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0'); await E(() => document.getElementById('ov-solo').click()); await pg.waitForSelector('.ov-pick');
  const cards = await E(() => [...document.querySelectorAll('.ov-pick')].map((b) => ({ id: b.dataset.cls, text: b.innerText, kit: b.querySelectorAll('.ov-kit i').length })));
  await E((c) => document.querySelector(`.ov-pick[data-cls="${c}"]`).click(), cls);
  if (!(await until(() => !!window.__possess?.cur?.vm && window.__possess.cur.vm.kind !== 'box', 60000))) throw new Error('no first person');
  await E(() => { const o = window.__overrun; o.noSpawn(true); o.noEvents(true); o.killMobs(); });
  const m = () => E(() => window.__possess.cur.melee.state());
  /** bugs that hold still, dm metres ahead, fanned out */
  const pack = (n, dm) => E(([n, dm]) => { const o = window.__overrun, P = window.__possess.cur, u = P.obj, g = window.__game.g, a = Math.atan2(-Math.cos(P.yaw), -Math.sin(P.yaw)), was = new Set(g.enemies);
    o.spawnNear('hunter', n, 60); g.enemies.filter((e) => e.alive && !was.has(e)).forEach((e, i) => { const b = a + (i - (n - 1) / 2) * 0.4, r = dm / g.map.mpp; e.x = u.x + Math.cos(b) * r; e.y = u.y + Math.sin(b) * r; e.speedK = 0; e.stunT = 60; }); }, [n, dm]);
  const alive = () => E(() => window.__game.g.enemies.filter((e) => e.alive).length);
  /** watches which blows really happen */
  await E(() => { window.__blows = []; let last = null; const f = () => { const s = window.__possess?.cur?.melee?.state(); if (s && s.swing !== last) { last = s.swing; if (last) window.__blows.push(last); } setTimeout(f, 8); }; f(); });
  const blows = () => E(() => window.__blows.splice(0)); const did = (k) => until((k) => window.__blows.includes(k), 15000, k);
  const calm = () => until(() => !window.__possess.cur.melee.state().swing, 15000);
  const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png'), timeout: 60000 }).catch(() => console.log('  (no picture: ' + n + ')')); };
  return { ctx, pg, E, until, errs, cards, m, pack, alive, blows, did, calm, shot };
}

async function keys() {
  console.log('Mouse and keyboard');
  let P = await open({ viewport: { width: 1000, height: 620 } }, 'knight'); const { pg, E, until } = P;
  check(P.cards.map((c) => c.id).join() === 'marine,odst,spartan,knight', `on foot only: ${P.cards.map((c) => c.id).join(', ')}`);
  const k = Object.fromEntries(P.cards.map((c) => [c.id, c])); check(k.marine.kit === 3 && k.odst.kit === 2 && k.spartan.kit === 1 && k.knight.kit === 0, 'the lighter the soldier, the more perks on the card');
  check(/780/.test(k.knight.text) && /320/.test(k.knight.text), 'the knight\'s card shows health 780 and a shield of 320');
  let s = await P.m(); check(s.on && s.knight && s.arms && s.hp === 320, 'sword and shield in hand'); check(await E(() => !!document.querySelector('.ps-me .ps-shield')), 'the shield has a bar under the health');
  await pg.mouse.move(500, 310); await P.pack(3, 2.4); await P.blows(); await pg.mouse.down(); await pg.waitForTimeout(60); await pg.mouse.up();
  check(await P.did('slashR'), 'left click slashes'); check(await until(() => window.__game.g.enemies.every((e) => !e.alive)), 'and one slash fells all three'); await P.shot('slash');
  await P.calm(); await P.blows(); await pg.mouse.wheel(0, -100); check(await P.did('over'), 'wheel up: overhead'); await P.calm(); await pg.waitForTimeout(200); await pg.mouse.wheel(0, 100); check(await P.did('stab'), 'wheel down: stab');
  await P.calm(); await pg.keyboard.press('c'); check(await P.did('bash'), 'C: shield bash'); await P.calm();
  await pg.mouse.down({ button: 'right' }); check(await until(() => window.__possess.cur.melee.state().block > 0.9), 'right button held: the shield is up'); await P.shot('guard');
  check(await E(() => { const c = window.__possess.cur, u = c.obj, g = window.__game.g, a = u.manual.aim, h = u.health.hp; g.bitten; const e = { x: u.x + Math.cos(a) * 12, y: u.y + Math.sin(a) * 12, ov: {}, stunT: 0, data: {} }; u.takeDamage(g, 90, { x: e.x, y: e.y, k: 'bite' }); return u.health.hp === h && u.mel.hp < 320; }), 'it takes the blow instead of you');
  await pg.mouse.up({ button: 'right' }); check(await until(() => window.__possess.cur.melee.state().block < 0.1), 'let go: down again');
  await E(() => { const u = window.__possess.cur.obj; u.mel.hp = 0; u.mel.broken = true; }); check(await until(() => /Broken/.test(document.querySelector('.ps-shield')?.textContent ?? '')), 'a broken shield says so');
  await P.pack(4, 2.4); await pg.mouse.click(500, 310); check(await until(() => !window.__possess.cur.obj.mel.broken), 'and kills mend it');
  check(!P.errs.length, 'no page errors ' + P.errs.slice(0, 2).join(' | ')); await P.ctx.close();

  P = await open({ viewport: { width: 1000, height: 620 } }, 'marine');
  await P.E(() => { window.__possess.cur.perkKit.mag.left = 17; }); const gun = await P.E(() => window.__possess.cur.vm.kind);
  await P.pg.keyboard.press('c'); check(await P.until(() => window.__possess.cur.vm.kind === 'melee_soldier' && window.__possess.cur.melee.state().on), 'a Marine draws a sword with C'); await P.shot('marine_sword');
  await P.pack(3, 2.4); await P.pg.mouse.click(500, 310); check(await P.until(() => window.__game.g.enemies.every((e) => !e.alive)), 'and cuts down a pack with it');
  await P.pg.keyboard.press('c'); check(await P.until((g) => window.__possess.cur.vm.kind === g, 20000, gun), 'C again: the rifle is back'); await P.pg.waitForTimeout(400);
  const left = await P.E(() => window.__possess.cur.perkKit.mag.left); check(left === 17, `with the rounds it had (${left})`); check(!P.errs.length, 'no page errors ' + P.errs.slice(0, 2).join(' | ')); await P.ctx.close();
}

const boxes = (E) => E(() => [...document.querySelectorAll('#ps-touch button, .pk-tb, .sk-r, .ps-me, .ps-btns button')].filter((b) => b.offsetWidth && getComputedStyle(b).visibility !== 'hidden' && getComputedStyle(b).display !== 'none').map((b) => { const r = b.getBoundingClientRect(); return [b.id || b.className, r.left, r.top, r.right, r.bottom]; }));
const clash = (L) => { const out = []; for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], w = Math.min(a[3], b[3]) - Math.max(a[1], b[1]), h = Math.min(a[4], b[4]) - Math.max(a[2], b[2]); if (w > 6 && h > 6) out.push(`${a[0]} × ${b[0]} (${w | 0}×${h | 0})`); } return out; };
async function touch() {
  for (const [name, dev] of [['landscape', 'Pixel 7 landscape'], ['portrait', 'Pixel 7']]) {
    console.log('Phone, ' + name); const P = await open({ ...devices[dev], deviceScaleFactor: 1 }, name === 'landscape' ? 'knight' : 'marine'), { pg, E, until } = P;
    const vis = (id) => E((id) => { const b = document.getElementById(id); return !!b && !b.hidden && b.offsetWidth > 0; }, id), text = (id) => E((id) => document.getElementById(id).innerText, id);
    const press = (id, t) => E(([id, t]) => { const b = document.getElementById(id), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, bubbles: true })); }, [id, t]);
    const tap = async (id) => { const r = await (await pg.$('#' + id)).boundingBox(); await pg.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); };
    if (name === 'portrait') { check((await vis('ps-tsword')) && /SWORD/.test(await text('ps-tsword')) && !(await vis('ps-tover')), 'a Marine has a SWORD button'); check(!clash(await boxes(E)).length, 'no button covers another with the gun: ' + clash(await boxes(E)).join(', ')); await tap('ps-tsword'); check(await until(() => window.__possess.cur.vm.kind === 'melee_soldier'), 'tapping it draws the sword'); await pg.waitForTimeout(500); check(/GUN/.test(await text('ps-tsword')), 'and the button now reads GUN'); }
    await until(() => document.getElementById('ps-tover')?.offsetWidth > 0); check((await vis('ps-tover')) && (await vis('ps-tstab')) && (await vis('ps-tads')) && (await vis('ps-tsword')), 'overhead, stab, guard and bash / gun buttons are there');
    const c = clash(await boxes(E)); check(!c.length, 'no button covers another ' + c.join(', ')); await P.shot('touch_' + name);
    check(/SLASH/.test(await E(() => document.querySelector('.ps-fire').innerText)), 'the big button reads SLASH');
    await P.pack(3, 2.4); await P.blows(); await E(() => { const b = document.querySelector('.ps-fire'), r = b.getBoundingClientRect(), o = { pointerId: 8, pointerType: 'touch', clientX: r.x + 30, clientY: r.y + 30, bubbles: true }; b.dispatchEvent(new PointerEvent('pointerdown', o)); setTimeout(() => b.dispatchEvent(new PointerEvent('pointerup', o)), 120); });
    check((await P.did('slashR')) && (await until(() => window.__game.g.enemies.every((e) => !e.alive))), 'SLASH fells the pack'); await P.calm();
    await tap('ps-tover'); check(await P.did('over'), 'OVERHEAD'); await P.calm(); await tap('ps-tstab'); check(await P.did('stab'), 'STAB'); await P.calm();
    if (name === 'landscape') { await tap('ps-tsword'); check(await P.did('bash'), 'BASH'); await P.calm(); }
    await press('ps-tads', 'pointerdown'); check(await until(() => window.__possess.cur.melee.state().block > 0.9), 'holding the guard button raises it'); await press('ps-tads', 'pointerup'); check(await until(() => window.__possess.cur.melee.state().block < 0.1), 'lifting the thumb lowers it');
    check(!P.errs.length, 'no page errors ' + P.errs.slice(0, 2).join(' | ')); await P.ctx.close();
  }
}
async function pad() {
  console.log('Controller'); const P = await open({ viewport: { width: 1000, height: 620 } }, 'knight'), { E, until } = P;
  const set = (b = []) => E((b) => { const bt = new Array(17).fill(0); for (const i of b) bt[i] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: bt }; }, b), frame = () => E(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
  const tap = async (b) => { await set([b]); await frame(); await set(); await frame(); };
  await set(); await frame(); await P.blows(); await tap(7); check(await P.did('slashR'), 'RT slashes'); await P.calm(); await tap(5); check(await P.did('over'), 'RB: overhead'); await P.calm(); await tap(2); check(await P.did('stab'), 'X: stab'); await P.calm(); await tap(0); check(await P.did('bash'), 'A: bash'); await P.calm();
  await set([6]); check(await until(() => window.__possess.cur.melee.state().block > 0.9), 'LT holds the shield up'); await set(); check(await until(() => window.__possess.cur.melee.state().block < 0.1), 'and lets it down');
  check(/Slash/.test(await E(() => document.querySelector('.ps-help, .ps-pad, .pad-hint')?.textContent ?? document.body.innerText)), 'the hints speak of the sword'); check(!P.errs.length, 'no page errors ' + P.errs.slice(0, 2).join(' | ')); await P.ctx.close();
  const Q = await open({ viewport: { width: 1000, height: 620 } }, 'odst'), setQ = (b = []) => Q.E((b) => { const bt = new Array(17).fill(0); for (const i of b) bt[i] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: bt }; }, b);
  await setQ(); await Q.pg.waitForTimeout(300); await setQ([14]); check(await Q.until(() => window.__possess.cur.vm.kind === 'melee_soldier'), 'D-pad left draws the sword'); await setQ(); await Q.pg.waitForTimeout(500); await setQ([14]); check(await Q.until(() => !window.__possess.cur.melee.state().on), 'and puts it away'); await setQ();
  check(!Q.errs.length, 'no page errors ' + Q.errs.slice(0, 2).join(' | ')); await Q.ctx.close();
}
try { if (want('keys')) await keys(); if (want('touch')) await touch(); if (want('pad')) await pad(); } catch (e) { fails++; console.log('  ✗ stopped:', e.message); }
await browser.close(); srv.kill(); console.log(fails ? `FAILED ${fails}, ${passes} ok` : `ALL OK (${passes})`); process.exit(fails ? 1 : 0);
