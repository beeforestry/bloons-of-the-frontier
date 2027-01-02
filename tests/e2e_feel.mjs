// First-person weapon feel + enemy reactions e2e (Hive Rounds, solo, Frontier Marine).
//   Weapon: raise on spawn, sway when you turn, spring recoil + camera punch that settles, sprint
//   (faster, gun lowered, can't fire, trigger drops the sprint), iron-sight ADS (FOV in, gun to the
//   centre, crosshair hidden), perk drink, dynamic crosshair + hit / kill markers.
//   Enemies: hit flinch + red flash, rising out of the ground, smooth turning.
// Usage: npm run build && node tests/e2e_feel.mjs [--url URL] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'feel'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 5300 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(80); } return false; };
const F = () => E(() => window.__possess.cur.state().feel);
const me = () => E(() => window.__overrun.state().players[0].unit);
/** max of a sampled value over `ms` */
const peak = async (fn, ms) => { let m = -Infinity; const t0 = Date.now(); while (Date.now() - t0 < ms) { m = Math.max(m, await E(fn)); await pg.waitForTimeout(40); } return m; };

try {
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-bots', '0');
  await startOld(pg, 'hive'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 30000), 'in first person');
  await E(() => window.__overrun.noSpawn(true));
  console.log('weapon (headless WebGL here runs ~1-2 FPS, so every check waits for frames)');
  const r0 = (await F()).raise;
  check(await until(() => window.__possess.cur.state().feel.raise === 0, 30000), `gun raises into view on spawn (raise ${r0} → 0)`);
  await shot('a_hip');
  // sway: keep turning, sample
  let sw = 0; for (let i = 0; i < 16 && sw <= 0.004; i++) { await E(() => window.__possess.cur.look(120, 0)); await pg.waitForTimeout(250); sw = Math.max(sw, Math.abs((await F()).sway)); }
  check(sw > 0.004, `the gun lags behind a fast turn (sway ${sw.toFixed(3)} m)`);
  check(await until(() => Math.abs(window.__possess.cur.state().feel.sway) < 0.003, 30000), 'sway settles when you stop turning');
  // recoil + punch while holding the trigger
  await E(() => window.__possess.cur.setFire(true));
  const rec = await peak(() => window.__possess.cur.state().feel.recoil, 8000);
  const spr = await peak(() => window.__possess.cur.state().feel.spread, 2000);
  await shot('b_firing');
  await E(() => window.__possess.cur.setFire(false));
  check(rec > 0.005, `firing kicks the gun back (recoil ${rec.toFixed(3)} m)`);
  check(spr > 6, `crosshair spreads while firing (${spr}px)`);
  check(await until(() => { const f = window.__possess.cur.state().feel; return Math.abs(f.recoil) < 0.004 && Math.abs(f.punch) < 0.004; }, 30000), 'recoil and camera punch settle back');
  // sprint speed straight from the sim: one step with and without the sprint flag, best of 8 directions (walls)
  const sp = await E(() => {
    const u = window.__overrun.ov.me.unit, g = window.__game.g, t = u.data.tiers[0], x0 = u.x, y0 = u.y, keep = u.manual;
    const step = (mx, my, sprint) => { u.x = x0; u.y = y0; u.manual = { aim: 0, fire: false, target: null, mx, my, sprint }; u.updateManual(g, 0.1, t, 120); return Math.hypot(u.x - x0, u.y - y0); };
    let best = { w: 0, s: 0 };
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, w = step(Math.cos(a), Math.sin(a), false), s = step(Math.cos(a), Math.sin(a), true); if (w > best.w) best = { w, s }; }
    u.x = x0; u.y = y0; u.manual = keep; return best;
  });
  check(sp.w > 0 && sp.s / sp.w > 1.35, `sprinting moves faster (×${(sp.s / Math.max(1e-6, sp.w)).toFixed(2)})`);
  // sprint pose (hold Shift + W)
  await pg.keyboard.down('Shift'); await pg.keyboard.down('w');
  check(await until(() => { const f = window.__possess.cur.state().feel; return f.sprint > 0.7 && f.fov > 72; }, 30000), 'Shift+W sprints: gun lowered, FOV widens');
  await shot('c_sprint');
  await E(() => window.__possess.cur.setFire(true));
  check(await until(() => !window.__possess.cur.state().feel.sprintOn, 15000), 'pulling the trigger ends the sprint');
  await E(() => window.__possess.cur.setFire(false)); await pg.keyboard.up('w'); await pg.keyboard.up('Shift');
  // ADS
  await E(() => window.__possess.cur.setAds(true));
  check(await until(() => { const f = window.__possess.cur.state().feel; return f.ads > 0.95 && f.fov < 58; }, 30000), 'right-click aims down sights (FOV in)');
  check(await until(() => Math.abs(window.__possess.cur.state().feel.gun[0]) < 0.03, 15000), `the gun moves to the centre (x ${(await F()).gun[0]})`);
  check(await E(() => document.getElementById('ps-cross').style.display === 'none'), 'crosshair hidden while aiming');
  await shot('d_ads');
  await E(() => window.__possess.cur.setAds(false));
  check(await until(() => window.__possess.cur.state().feel.fov > 68, 30000), 'releasing aim zooms back out');

  console.log('combat fx');
  await E(() => { const c = window.__possess.cur; c.pitch = -0.35; c.setFire(true); });
  check(await until(() => window.__possess.cur.casings?.shown + window.__possess.cur.casings?.mine.count > 0, 15000), 'firing ejects brass casings');
  check(await until(() => window.__possess.cur.impacts.liveHoles > 0, 15000), 'missed shots leave bullet holes + dust on the ground');
  check(await E(() => { const c = window.__possess.cur; return c.flash.children.length >= 4; }), 'layered muzzle flash (star, glow, two side blades)');
  check(await until(() => window.__possess.cur.state().feel.smoke > 0, 15000), 'a hot barrel sheds smoke wisps');
  const heat = (await F()).heat;
  await E(() => { const c = window.__possess.cur; c.setFire(false); c.pitch = -0.05; });
  check(heat > 0, `barrel heat builds while firing (${heat})`);
  // wall sparks: a burst on a stone face just ahead of the eye (also the reduced-flash path)
  const sp0 = await E(() => { const c = window.__possess.cur, T = c.camera.position.clone(), d = c.ray.ray.direction.clone(), p = T.clone().addScaledVector(d, 3), n = d.clone().negate();
    c.sparks.burst(p, n, d, 'high', false); const a = c.sparks.liveCount; window.__game.g.reduceFlash = true; c.sparks.burst(p, n, d, 'high', true); const b = c.sparks.liveCount - a; window.__game.g.reduceFlash = false; return { a, b }; });
  check(sp0.a >= 5 && sp0.b > 0 && sp0.b < sp0.a, `a wall hit throws sparks (${sp0.a}; ${sp0.b} with reduce flashing)`);
  await shot('g_sparks');
  check(await until(() => window.__possess.cur.state().feel.sparksLive === 0, 15000), 'sparks burn out');
  // reload motion: the gun rolls onto its side and dips, then settles back
  await E(() => window.__possess.cur.perkKit.reload());
  const roll = await peak(() => Math.abs(window.__possess.cur.state().feel.gunRz), 4000);
  await shot('h_reload');
  check(roll > 0.2, `reloading rolls the gun onto its side (roll ${roll.toFixed(2)} rad)`);
  check(await until(() => { const f = window.__possess.cur.state(); return f.perk.reloadT === 0 && Math.abs(f.feel.gunRz) < 0.08; }, 30000), 'the gun settles after the reload');
  check((await F()).cf.reloadFrames > 0, 'reload pose was driven from the magazine timer');
  check(await E(() => { let ok = false; window.__possess.cur.gun.traverse((o) => { if (o.isMesh && o.userData.lifted) ok = true; }); return ok; }), 'held gun materials are lifted out of pure black');
  // getting hurt: red edge vignette + a direction arc toward the attacker
  await E(() => { window.__overrun.spawnNear('charger', 1, 50); });
  await E(() => { const u = window.__overrun.ov.me.unit; u.health.hp = Math.max(30, u.health.hp - 1); });
  check(await until(() => window.__possess.cur.ddirs.length > 0 || +document.getElementById('ps-blood').style.opacity > 0.2, 30000), 'taking damage flashes the screen edges red / shows where it came from');
  await E(() => { for (const e of window.__overrun.ov.mobs) e.alive = false; const u = window.__overrun.ov.me.unit; u.health.heal(u.health.max); });

  console.log('enemies');
  await E(() => window.__overrun.spawnNear('hunter', 1, 90));
  check(await until(() => { for (const [e, a] of window.__possess.cur.eAnim) if (e.alive && e.data.id === 'hunter') return a.born > 0; return false; }, 15000), 'a freshly spawned bug rises out of the ground (with a dust burst)');
  const aim = () => E(() => { const c = window.__possess.cur, e = [...window.__overrun.ov.mobs].find((m) => m.alive && m.data.id === 'hunter'); if (e) { if (e.maxHp < 5000) e.hp = e.maxHp = 5000; e.x = c.obj.x + 60; e.y = c.obj.y; c.aimAt(e.x, e.y, c.standAt(e.x, e.y) + 0.6); } });
  // the strongest flinch of every frame drawn (looked at now and then, a slow machine misses the peak)
  await E(() => { window.__fl = 0; const f = () => { for (const [e, a] of window.__possess.cur?.eAnim ?? []) if (e.alive && e.data.id === 'hunter') window.__fl = Math.max(window.__fl, a.fl); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  await aim(); await E(() => window.__possess.cur.setFire(true));
  let fl = 0, hit = 0; const t0 = Date.now();
  while (Date.now() - t0 < 15000 && (fl < 0.3 || !hit)) { await aim(); await pg.waitForTimeout(150);
    fl = await E(() => window.__fl);
    hit = hit || (await E(() => window.__possess.cur.state().feel.cross.includes('hit') ? 1 : 0)); }
  await shot('e_flinch');
  check(fl > 0.3, `a hit bug flinches and flashes red (flinch ${fl.toFixed(2)})`);
  check(!!hit, 'X hitmarker shows on a hit');
  await E(() => { for (const e of window.__overrun.ov.mobs) if (e.alive) e.hp = 1; });
  let kill = 0; const t1 = Date.now();
  while (Date.now() - t1 < 15000 && !kill) { await aim(); await pg.waitForTimeout(120); kill = await E(() => (window.__possess.cur.state().feel.cross.includes('kill') ? 1 : 0)); }
  await E(() => window.__possess.cur.setFire(false));
  check(kill === 1, 'red X hitmarker on a kill');
  const cf = (await F()).cf;
  check(cf.kills > 0 && cf.hitstops > 0, `kill confirm beat: hitstop (${cf.hitstops})`);
  check(cf.maxFovPunch > 0.4, `kill confirm beat: FOV punch-in (${cf.maxFovPunch}°)`);
  check(await until(() => Math.abs(window.__possess.cur.state().feel.cf.fovPunch) < 0.05, 15000), 'FOV punch settles');

  console.log('perk drink');
  await E(() => window.__overrun.addPoints(5000));
  const st = await E(() => window.__overrun.ov.stations.find((s) => s.id === 'fleetfoot'));
  await E((s) => window.__overrun.teleport(s.x, s.y), st);
  await E(() => window.__overrun.buy('fleetfoot'));
  check(await until(() => window.__possess.cur.state().feel.bottle, 10000), 'buying a perk plays the drink (gun down, bottle up)');
  await shot('f_drink');
  check(await until(() => { const f = window.__possess.cur.state().feel; return !f.bottle && f.drink === 0; }, 30000), 'drink finishes and the gun comes back');
} catch (e) {
  fails++; console.error('ERROR', e);
} finally {
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext|pointer lock|PointerLock/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
  console.log(`\n${passes} passed, ${fails} failed`);
  await browser.close(); srv?.kill();
  process.exit(fails ? 1 : 0);
}
