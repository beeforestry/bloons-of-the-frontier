// First-person tower placement (Overrun) e2e.
//   B opens the build bar; number keys pick a tower; a ghost of it follows the crosshair on the ground with its range
//   ring; it is green where the host would accept the spot and red (with the reason) where it wouldn't; building
//   spends the points, adds the tower and closes the bar; no shots while building; Esc closes the bar first.
// Usage: npm run build && node tests/e2e_build.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'build'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 250); // stays below 5060 / 5061, which Chromium refuses
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(100); } return false; };
const B = () => E(() => window.__possess.cur.state().build);
// headless SwiftShader can run first person at 1-2 fps: wait for real frames after changing the view
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const me = () => E(() => window.__overrun.state().players[0]);

try {
  console.log('First-person build mode (El Morro, Overrun)');
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs?.(); });
  await pg.waitForTimeout(4000);
  check(!!(await B()), 'a survivor on foot has the build tool');
  check(await E(() => /BBuild towers/.test(document.querySelector('.ps-help')?.textContent ?? '')), 'the controls panel lists B Build towers');
  await E(() => { window.aimG = (x, y) => { const c = window.__possess.cur; c.aimAt(x, y, c.groundAt(x, y)); }; window.__overrun.addPoints(5000); });
  const p0 = await me(), n0 = p0.towers;

  // open, pick, aim at the ground ahead
  await pg.keyboard.press('b');
  check((await B()).active, 'B opens build mode');
  check(await E(() => !document.querySelector('.ps-build').hidden && document.querySelectorAll('.ps-build button').length === 22), 'the build bar lists the 22 shop towers');
  await pg.keyboard.press('0'); check((await B()).id === 'frost_wallnut_bastion', 'key 0 picks the 10th tower (Frost Bastion)');
  await pg.keyboard.press('Shift+Digit6'); check((await B()).id === 'arcane_obelisk', 'Shift+6 picks the 16th tower (Arcane Obelisk)');
  await pg.keyboard.press('Shift+Digit0'); check((await B()).id === 'gatling_cherry_bomber', 'Shift+0 picks the 20th tower (Gatling Berry Bomber)');
  await frames(); await pg.mouse.move(683, 410); for (let i = 0; i < 2; i++) { await pg.mouse.wheel(0, 120); await pg.waitForTimeout(150); } await frames();
  const last = await E(() => { const r = document.querySelector('.ps-build .row').getBoundingClientRect(), c = [...document.querySelectorAll('.ps-build button')], b = c[21].getBoundingClientRect(); return { on: c[21].classList.contains('on'), seen: b.left >= r.left - 1 && b.right <= r.right + 1, keys: c.map((q) => q.querySelector('i').textContent).join(' '), hd: document.querySelector('.ps-build .hd').textContent }; });
  check((await B()).id === 'langstrom_beebox' && last.on && last.seen, 'the wheel reaches the 22nd tower (Langstrom Beebox) and the bar scrolls it into view');
  check(last.keys === '1 2 3 4 5 6 7 8 9 0 ⇧1 ⇧2 ⇧3 ⇧4 ⇧5 ⇧6 ⇧7 ⇧8 ⇧9 ⇧0  ' && /1-9 0⇧1-9 0\/wheel/.test(last.hd), `the cards and the header name the right keys (${last.keys}| ${last.hd})`);
  await shot('bar_last');
  await pg.keyboard.press('2');
  check((await B()).id === 'dart_monkey', 'number key 2 picks the Dart sentry');
  await frames();
  const bs = await B();
  check(bs.spots > 0, `green markers show the buildable ground around you (${bs.spots} spots, sampled in ${bs.spotMs} ms)`);
  check(await E(() => { const m = window.__possess.cur.scene.getObjectByName('fp_build_spots'); return !!m && m.visible && m.count > 0; }), 'the markers are drawn on the ground');
  // aim at a marker ~8-14 m away: the ghost goes green there
  // (t236: markers also lie behind walls and on other levels: take one the crosshair reaches)
  const near = await E((u) => window.__possess.cur.build.spots.map((q) => ({ x: q.x, y: q.y, d: Math.hypot(q.x - u.x, q.y - u.y) * 0.125 })).filter((q) => q.d > 7 && q.d < 15).sort((a, b) => Math.abs(a.d - 10) - Math.abs(b.d - 10)), p0.unit);
  let target = near[0]; for (let i = 0; i < near.length; i += Math.ceil(near.length / 14)) { await E((t) => window.aimG(t.x, t.y), near[i]); await frames(2); const q = await B(); if (q.ok && Math.hypot(q.at.x - near[i].x, q.at.y - near[i].y) < 8) { target = near[i]; break; } }
  await E((t) => window.aimG(t.x, t.y), target); await frames();
  check((await B()).ok, 'aiming at a marker turns the ghost green');
  // magnet: aim a metre off the patch edge, it still snaps onto buildable ground
  const off = await E((t) => { const g = window.__game.g; for (let a = 0; a < 16; a++) { const x = t.x + Math.cos(a * 0.39) * 9, y = t.y + Math.sin(a * 0.39) * 9; if (g.spotWhy('dart_monkey', Math.round(x), Math.round(y))) return { x, y }; } return null; }, target);
  if (off) { await E((t) => window.aimG(t.x, t.y), off); await frames(); const bm = await B(); check(bm.ok && Math.hypot(bm.at.x - off.x, bm.at.y - off.y) < 2.7 / 0.125, 'just off a patch, the ghost snaps onto the nearest marker'); }
  await E((t) => window.aimG(t.x, t.y), target); await frames();
  const b1 = await B(), u = p0.unit;
  const d = Math.hypot(b1.at.x - u.x, b1.at.y - u.y) * 0.125;
  check(d >= 4 && d < 30, `the ghost sits on the ground where you aim, not at your feet (${d.toFixed(1)} m)`);
  check(await E(() => { const s = window.__possess.cur.scene, g = s.getObjectByName('fp_build_ghost'); return !!g && g.visible && g.children.length >= 2; }), 'ghost model + footprint are in the scene');
  check(await E(() => /build/.test(document.querySelector('.ps-build-tip').textContent) && document.querySelector('.ps-build-tip').classList.contains('ok')), 'tip under the crosshair says how to build');
  await pg.waitForTimeout(1500); await shot('ghost_ok');

  // no shots while building
  const sh0 = await E(() => window.__possess.cur.state().shots);
  await E(() => window.__possess.cur.setFire(true)); await pg.waitForTimeout(900); await E(() => window.__possess.cur.setFire(false));
  check((await E(() => window.__possess.cur.state().shots)) === sh0, 'holding fire while building shoots nothing');

  // the wheel cycles
  await pg.mouse.move(683, 410); await pg.mouse.wheel(0, 120); await pg.waitForTimeout(150);
  check((await B()).id === 'glue_slinger', 'mouse wheel cycles to the next tower');
  await pg.keyboard.press('2'); await frames();
  // a refusal on unbuildable ground says so and points at the markers
  let bad = await E((u) => { const g = window.__game.g; const no = (x, y) => /buildable|path/.test(g.spotWhy('dart_monkey', Math.round(x), Math.round(y))); for (const r of [60, 80, 100, 130, 160, 200]) for (let a = 0; a < 24; a++) { const x = u.x + Math.cos(a * 0.26) * r, y = u.y + Math.sin(a * 0.26) * r; if (no(x, y) && [[14, 0], [-14, 0], [0, 14], [0, -14]].every(([i, j]) => no(x + i, y + j)) /* not on the edge of a wall, where a hair decides the reason */ && !window.__possess.cur.build.spots.some((q) => Math.hypot(q.x - x, q.y - y) < 24)) return { x, y }; } return null; }, p0.unit);
  if (bad) { await E((t) => window.aimG(t.x, t.y), bad); await frames(); let bb = await B(); if (bb.ok) { bad = null; console.log('    (that patch is out of sight, skipped)'); }
    if (bad) check(!bb.ok && /isn't buildable|path|fort wall/.test(bb.why) && /green markers/.test(await E(() => document.querySelector('.ps-build-tip').textContent)), `off the build patches: "${bb.why}" + a pointer to the markers`);
    await pg.waitForTimeout(600); await shot('ghost_bad'); }
  await E((t) => window.aimG(t.x, t.y), target); await frames();

  // build it
  const why = await E(() => window.__possess.cur.build.confirm());
  check(why === '', `build accepted${why ? ' — ' + why : ''}`);
  const p1 = await me();
  check(p1.towers === n0 + 1, `tower count ${n0} → ${p1.towers}`);
  check(p0.points - p1.points === 120, `the Dart sentry's price is spent (${p0.points} → ${p1.points} ★)`);
  const tw = (await E(() => window.__overrun.state().towers)).find((t) => t.id === 'dart_monkey');
  check(!!tw && Math.hypot(tw.x - b1.at.x, tw.y - b1.at.y) < 20, 'the tower stands where the ghost was');
  check(!(await B()).active, 'building closes the bar');
  await pg.waitForTimeout(1500); await shot('built');

  // the same spot is now taken: red with a reason
  await pg.keyboard.press('b'); await pg.keyboard.press('2');
  await E((a) => { window.aimG(a.x, a.y); }, b1.at);
  await frames();
  const b2 = await B();
  check(!b2.ok ? /Too close to the/.test(b2.why) : Math.hypot(b2.at.x - b1.at.x, b2.at.y - b1.at.y) > 5, `an occupied spot is refused by name or nudged aside (${b2.why || 'nudged'})`);

  // too poor: red, reason, no tower
  await E(() => window.__overrun.addPoints(-window.__overrun.state().players[0].points));
  await pg.keyboard.press('7'); await E((t) => window.aimG(t.x + 30, t.y), target); await frames();
  const b3 = await B();
  check(!b3.ok && /Need/.test(b3.why), `unaffordable tower shows red with "${b3.why}"`);
  check(await E(() => document.querySelector('.ps-build-tip').classList.contains('no') && document.querySelector('.ps-build button.on').classList.contains('poor')), 'the tip and the card show it is out of reach');
  await pg.waitForTimeout(800); await shot('ghost_poor');
  const r = await E(() => window.__possess.cur.build.confirm());
  check(!!r && (await me()).towers === n0 + 1, 'confirming a refused spot builds nothing');
  check((await B()).active, 'a refusal keeps the bar open');

  // Esc closes the bar first, without leaving first person
  await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
  check(!(await B()).active && (await E(() => !!window.__possess.cur)), 'Esc closes build mode and stays in first person');
  check(await E(() => !window.__possess.cur.scene.getObjectByName('fp_build_ghost').visible), 'the ghost is hidden again');

  // controller: View opens, RB / LB pick, Ⓑ cancels (held long enough for a 1-2 fps headless frame to see it)
  const PB = { A: 0, B: 1, LB: 4, RB: 5, RT: 7, BACK: 8 };
  const tap = async (b) => { await E((b) => { const bt = new Array(17).fill(0); bt[b] = 1; window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: bt }; }, b); await frames(2); await pg.waitForTimeout(150);
    await E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: new Array(17).fill(0) }; }); await frames(2); };
  if (await E(() => !!window.__pad?.pad)) {
    await tap(PB.BACK);
    check((await B()).active, 'gamepad View opens build mode');
    const i0 = (await B()).id; await tap(PB.RB);
    check((await B()).id !== i0, `gamepad RB picks the next tower (${i0} → ${(await B()).id})`);
    await tap(PB.B);
    check(!(await B()).active && (await E(() => !!window.__possess.cur)), 'gamepad Ⓑ cancels building and stays in first person');
  } else check(false, 'gamepad hook available');
} catch (e) {
  fails++; console.error('ERROR', e);
} finally {
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); srv?.kill();
  process.exit(fails ? 1 : 0);
}
