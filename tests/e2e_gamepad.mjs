// Controller e2e: drives a synthetic "standard" gamepad through window.__pad.pad.fake.
//   A. Main menu: the D-pad moves a focus ring between buttons, A presses (difficulty pick).
//   B. 2D map: RB picks a tower card, the stick moves the cursor, A places, X upgrades,
//      B deselects, LT/RT zoom, D-pad → changes speed, Start pauses (pause menu nav + resume).
//   C. Early wave call: Y starts wave 1; once it has finished spawning, Y again calls wave 2
//      early and pays the bonus; the button reads "Call Early".
//   D. View/Back opens HUD focus mode, B leaves it.
//   E. First person: E possesses a tower, right stick turns the camera, RT fires, B exits.
// Usage: npm run build && node tests/e2e_gamepad.mjs [--url http://localhost:4173/] [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright'); // the global install (CommonJS resolution finds it)
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const urlArg = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
const SHOTS = !argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'gamepad'); mkdirSync(OUT, { recursive: true });

let srv = null, base = urlArg;
if (!base) {
  const port = 4300 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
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
const idle = () => E(() => { window.__pad.pad.fake = { axes: [0, 0, 0, 0], buttons: new Array(17).fill(0) }; });
/** hold buttons / axes for `ms`, then release */
async function hold(buttons = [], axes = [0, 0, 0, 0], ms = 120) {
  await E(([b, a]) => { const bt = new Array(17).fill(0); for (const i of b) bt[i] = 1; window.__pad.pad.fake = { axes: a, buttons: bt }; }, [buttons, axes]);
  await pg.waitForTimeout(ms);
  await idle(); await pg.waitForTimeout(90);
}
const tap = (b) => hold([b]);
const B = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, BACK: 8, START: 9, L3: 10, R3: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn)) return true; await pg.waitForTimeout(100); } return false; };

try {
  // ---------------------------------------------------------------- A. menu
  console.log('A. main menu navigation');
  await pg.goto(base); await pg.waitForFunction(() => window.__pad && document.querySelector('.map-pick'), null, { timeout: 30000 });
  await idle(); await tap(B.DOWN);
  check(await E(() => window.__pad.pad.active), 'pad becomes the active device on first input');
  const f0 = await E(() => window.__pad.focused());
  check(!!f0, `a menu button gets the focus ring (${f0})`);
  await E(() => document.querySelector('#menu-defense')?.click()); await pg.waitForTimeout(300); // launcher: open the Tower Defense panel
  await tap(B.UP); await tap(B.UP);
  const f1 = await E(() => window.__pad.focused());
  check(f1 && f1 !== f0, `D-pad moves the focus (${f1})`);
  // focus the Hard difficulty with the stick + A
  const target = await E(() => { const b = document.querySelector('[data-diff="hard"]'); const r = b.getBoundingClientRect(); return { x: r.x, y: r.y }; });
  for (let i = 0; i < 12; i++) {
    const cur = await E(() => { const f = document.querySelector('.pad-focus'); if (!f) return null; const r = f.getBoundingClientRect(); return { x: r.x, y: r.y, d: f.dataset.diff }; });
    if (cur?.d === 'hard') break;
    if (!cur) { await tap(B.DOWN); continue; }
    if (Math.abs(cur.y - target.y) > 10) await tap(cur.y < target.y ? B.DOWN : B.UP); else await tap(cur.x < target.x ? B.RIGHT : B.LEFT);
  }
  await tap(B.A);
  check(await E(() => document.querySelector('[data-diff="hard"]').classList.contains('on')), 'A presses the focused button (Hard difficulty picked)');
  check((await E(() => window.__pad.hint())).includes('Select'), 'button hint bar shows in menus');
  await shot('a_menu_focus');
  // put the difficulty back so the next part is a normal Medium match
  await E(() => document.querySelector('[data-diff="medium"]').click());

  // ---------------------------------------------------------------- B. 2D map
  console.log('B. battlefield cursor, build, upgrade, zoom, speed, pause');
  await pg.goto(base + '?map=morro&diff=medium'); await pg.waitForFunction(() => window.__game && window.__padGame, null, { timeout: 30000 });
  await pg.waitForTimeout(600);
  await E(() => window.__game.addCredits(20000));
  await idle(); await hold([], [0.6, 0, 0, 0], 300);
  const c0 = await E(() => window.__padGame.at());
  check(c0.x > 0 && !(await E(() => window.__padGame.el.hidden)), `stick shows and moves the virtual cursor (x=${Math.round(c0.x)})`);
  await tap(B.RB);
  const placing = await E(() => window.__padGame.view.placing);
  check(!!placing, `RB picks a tower card (${placing})`);
  await tap(B.RB);
  const placing2 = await E(() => window.__padGame.view.placing);
  check(placing2 && placing2 !== placing, `RB again moves to the next card (${placing2})`);
  // find a free spot for that tower and put the cursor on it
  const spot = await E(() => {
    const H = window.__game, g = H.g, id = window.__padGame.view.placing;
    const cv = document.getElementById('game').getBoundingClientRect();
    for (const [c, r] of H.freeCells()) {
      const w = g.grid.cellCenter(c, r);
      const sp = g.placementSpot(id, w); if (!sp) continue;
      H.camFocus(sp.x, sp.y, 1);
      const s = H.worldToScreen(sp.x, sp.y);
      if (s.x > 40 && s.y > 40 && s.x < cv.width - 40 && s.y < cv.height - 40) return { x: s.x, y: s.y };
    }
    return null;
  });
  check(!!spot, 'found a valid build spot on screen');
  const n0 = await E(() => window.__game.g.towers.length);
  if (spot) { await E((p) => window.__padGame.cursor(p.x, p.y), spot); await pg.waitForTimeout(150); await shot('b_place_ghost'); await tap(B.A); }
  const n1 = await E(() => window.__game.g.towers.length);
  check(n1 === n0 + 1, `A places the tower at the cursor (${n0} → ${n1})`);
  // select it and upgrade with X
  const tw = await E(() => { const t = window.__game.g.towers.at(-1); return { ...window.__game.worldToScreen(t.x, t.y), lvl: t.level ?? t.tier }; });
  await E((p) => window.__padGame.cursor(p.x, p.y), tw); await tap(B.A);
  check(await E(() => !!window.__padGame.view.selTower), 'A on a tower selects it');
  const lv0 = await E(() => { const t = window.__padGame.view.selTower; return t.tier ?? t.level; });
  await tap(B.X);
  const lv1 = await E(() => { const t = window.__padGame.view.selTower; return t.tier ?? t.level; });
  check(lv1 > lv0, `X upgrades the selected tower (${lv0} → ${lv1})`);
  check((await E(() => window.__pad.hint())).includes('Upgrade') || (await E(() => window.__pad.hint())).includes('branch'), 'context hint shows tower actions');
  await shot('b_tower_selected');
  await tap(B.B);
  check(await E(() => !window.__padGame.view.selTower), 'B deselects');
  const z0 = await E(() => window.__game.cam().zoom);
  await hold([B.RT], [0, 0, 0, 0], 400);
  const z1 = await E(() => window.__game.cam().zoom);
  await E(() => { window.__pad.pad.fake.buttons[6] = 0; });
  check(z1 > z0, `RT zooms in (${z0.toFixed(2)} → ${z1.toFixed(2)})`);
  // the fake pad's trigger value: hold() writes 1 for LT/RT, which read() treats as fully pressed
  await hold([B.LT], [0, 0, 0, 0], 400);
  const z2 = await E(() => window.__game.cam().zoom);
  check(z2 < z1, `LT zooms out (${z1.toFixed(2)} → ${z2.toFixed(2)})`);
  const sp0 = await E(() => window.__game.g.speed);
  await tap(B.RIGHT);
  const sp1 = await E(() => window.__game.g.speed);
  check(sp1 > sp0, `D-pad → raises game speed (${sp0}× → ${sp1}×)`);
  await tap(B.LEFT);
  await tap(B.START);
  check(await E(() => window.__game.g.paused && !document.getElementById('pause-menu').hidden), 'Start opens the pause menu');
  check(!!(await E(() => window.__pad.focused())), 'pause menu has a focused button');
  await shot('b_pause_menu');
  await tap(B.START);
  check(await E(() => !window.__game.g.paused), 'Start again resumes');

  // ---------------------------------------------------------------- C. early call
  console.log('C. Y starts waves, calls the next one early');
  await tap(B.Y);
  check(await E(() => window.__game.g.waves.active), 'Y starts wave 1');
  await E(() => { window.__game.g.speed = 4; });
  const spawned = await until(() => window.__game.g.waves.canCallEarly, 40000);
  check(spawned, 'wave 1 finishes spawning while enemies remain (early call available)');
  if (spawned) {
    await E(() => { window.__game.g.paused = true; });
    await pg.waitForTimeout(250);
    const before = await E(() => ({ cash: Math.floor(window.__game.g.res.credits), idx: window.__game.g.waves.index, early: window.__game.g.waves.earlyBonus(window.__game.g), btn: document.getElementById('btn-start').textContent, alive: window.__game.g.enemies.filter((e) => e.alive).length }));
    check(before.btn.includes('Call Early'), `start button offers the early call ("${before.btn}")`);
    await shot('c_call_early_button');
    await E(() => { window.__game.g.paused = false; window.__game.g.speed = 1; });
    await pg.waitForTimeout(250); // let the pause menu close first (Y on an open menu is menu input)
    await tap(B.Y);
    const after = await E(() => ({ cash: Math.floor(window.__game.g.res.credits), idx: window.__game.g.waves.index, active: window.__game.g.waves.active, calls: window.__game.g.stats.earlyCalls }));
    check(after.idx === before.idx + 1 && after.active, `Y calls wave ${after.idx + 1} early (wave index ${before.idx} → ${after.idx})`);
    check(after.cash >= before.cash + before.early, `early call pays the clear bonus + ¢${before.early} (¢${before.cash} → ¢${after.cash})`);
    check(after.calls === 1, 'stats count the early call');
  }

  // ---------------------------------------------------------------- D. HUD focus
  console.log('D. HUD focus mode');
  await tap(B.BACK);
  check(await E(() => window.__pad.pad.hud && !!window.__pad.focused()), `View/Back enters HUD focus mode (${await E(() => window.__pad.focused())})`);
  await tap(B.RIGHT); await tap(B.DOWN);
  await shot('d_hud_focus');
  await tap(B.B);
  check(await E(() => !window.__pad.pad.hud), 'B leaves HUD focus mode');

  // ---------------------------------------------------------------- E. first person
  console.log('E. first person');
  await E(() => { window.__game.selectTower(0); });
  await pg.waitForTimeout(100);
  await pg.keyboard.press('e');
  const inFp = await until(() => document.body.classList.contains('possess-on') && window.__possess?.cur, 30000);
  check(inFp, 'possessed the tower (first person loaded)');
  if (inFp) {
    await pg.waitForTimeout(1500);
    const y0 = await E(() => window.__possess.cur.yaw);
    await hold([], [0, 0, 1, 0], 500);
    const y1 = await E(() => window.__possess.cur.yaw);
    check(Math.abs(y1 - y0) > 0.2, `right stick turns the camera (yaw ${y0.toFixed(2)} → ${y1.toFixed(2)})`);
    const s0 = await E(() => window.__possess.cur.shots ?? 0);
    await hold([B.RT], [0, 0, 0, 0], 1500);
    const s1 = await E(() => window.__possess.cur.shots ?? 0);
    check(s1 > s0, `RT fires (${s0} → ${s1} shots)`);
    check((await E(() => window.__pad.hint())).includes('Fire'), 'first-person hint bar');
    await shot('e_first_person');
    await tap(B.B);
    check(await until(() => !document.body.classList.contains('possess-on'), 5000), 'B exits first person');
  }
  // ---------------------------------------------------------------- mouse takes over
  await pg.mouse.move(400, 300); await pg.mouse.move(600, 400);
  check(await E(() => !window.__pad.pad.active && window.__padGame.el.hidden), 'moving the mouse hands control back (pad cursor hidden)');
} catch (e) {
  fails++; console.error('ERROR', e);
} finally {
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); srv?.kill();
  process.exit(fails ? 1 : 0);
}
