// t209: in first person you have to aim: a shot only hits what the crosshair is on (plus a hair of aim assist, more for a thumb than a
// mouse), never someone beside it, below it or beyond the ground it points at. Nothing fires unless you hold the trigger.
// Usage: npm run build && node tests/e2e_aim.mjs [marine|odst|spartan|scorpion|paladin|dart_monkey|sniper_monkey|unsc_autoturret|tesla_coil|langstrom_beebox ...]   (DIST=dir to test another build)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'); const dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 8300 + Math.floor(Math.random() * 600);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
let pass = 0, fail = 0; const kinds = process.argv.slice(2).filter((a) => !a.startsWith('--')), list = kinds.length ? kinds : ['marine', 'odst', 'spartan', 'scorpion', 'paladin', 'dart_monkey', 'sniper_monkey', 'unsc_autoturret', 'tesla_coil', 'langstrom_beebox'];
const TROOPS = ['marine', 'odst', 'spartan', 'scorpion', 'warthog', 'paladin', 'line_watch'], NEAR = { paladin: 2.4, line_watch: 2.2, tesla_coil: 5, boomerang_monkey: 5 }, AREA = ['scorpion', 'tesla_coil', 'boomerang_monkey']; // how far away the bug stands (default 9 m) · blasts, lightning and a curving glaive spread by design
async function one(kind) {
  const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 480, height: 300 } }), out = [], errs = []; pg.on('pageerror', (e) => errs.push(e.message)); const check = (ok, m) => { ok ? pass++ : fail++; out.push(`  ${ok ? '✓' : '✗'} ${m}`); };
  try {
    await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=tropical&diff=medium&fpq=low&phys=0`); await pg.waitForFunction(() => window.__game);
    const made = await pg.evaluate(([kind, troop]) => {
      const H = window.__game, g = H.g; H.sandbox?.(3, 400); g.waves.update = () => {}; for (const b of g.buildings) b.update = () => {}; /* the HQ's own gun */ g.res.load({ credits: 1e7, scrap: 1e6 }, true); g.techBonus = 9; g.popBonus = 90; g.deployCd = {};
      if (troop) { H.deploy(kind, g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); return 'troop'; }
      for (let r = 60; r < 900; r += 24) for (let a = 0; a < 6.28; a += 0.3) { const x = g.hq.x + Math.cos(a) * r, y = g.hq.y + Math.sin(a) * r, n = g.towers.length; g.placeTower(kind, { x, y }); if (g.towers.length > n) { H.selectTower(n); return 'tower'; } } return 'none';
    }, [kind, TROOPS.includes(kind)]);
    await pg.waitForTimeout(700); await pg.evaluate(() => document.querySelector('#sp-possess').click());
    await pg.waitForFunction(() => { const c = window.__possess?.cur; return c?.occl && !c.occl.pending; }, null, { timeout: 40000 }); await pg.waitForTimeout(900);
    /** Fire for `sec` s of game time at a bug `m` metres away, with the crosshair `side` / `up` metres off its middle. */
    const shoot = (m, side, up, { touch = false, hold = true, sec = 2.2, also = null } = {}) => pg.evaluate(async ([m, side, up, touch, hold, sec, also]) => {
      const P = window.__possess.cur, g = P.g, o = P.obj, S = g.map.mpp ?? 0.05, raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); P.touch = touch; P.setFire(false);
      for (const e of g.enemies) e.alive = false; g.enemies = []; g.projectiles.length = 0; for (const u of g.units) if (u !== o) u.alive = false; for (const t of g.towers) if (t !== o) t.alive = false; g.units = g.units.filter((u) => u.alive); g.towers = g.towers.filter((t) => t.alive);
      // the clearest direction
      if (window.__dir == null) { let best = -1; for (let a = 0; a < 6.28; a += 0.2) { let d = 1; for (; d < 24; d++) { const x = o.x + Math.cos(a) * d / S, y = o.y + Math.sin(a) * d / S; if (P.standAt(x, y) > P.standAt(o.x, o.y) + 0.5 || P.standAt(x, y) < P.standAt(o.x, o.y) - 1.2) break; if (d > 2) { const V = P.v2.constructor, eye = P.camera.position, to = new V(x * S - eye.x, P.standAt(x, y) + 0.6 - eye.y, y * S - eye.z), L = to.length(); if (P.occl.hit(eye.clone(), to.divideScalar(L), L)) break; } } if (d > best) { best = d; window.__dir = a; } } window.__far = best; }
      const a = window.__dir, e = g.spawnEnemy('charger', 0, 0, 0, 1); e.maxHp = e.hp = 1e6; e.shield = 0; const pin = () => { e.x = o.x + Math.cos(a) * m / S; e.y = o.y + Math.sin(a) * m / S; e.stunT = 9; e.ang = a + Math.PI; if (e2) { e2.x = o.x + (Math.cos(a) * also[0] - Math.sin(a) * also[1]) / S; e2.y = o.y + (Math.sin(a) * also[0] + Math.cos(a) * also[1]) / S; e2.stunT = 9; } }; let e2 = null; if (also) { e2 = g.spawnEnemy('charger', 0, 0, 0, 1); e2.maxHp = e2.hp = 1e6; e2.shield = 0; } pin(); await raf(); pin();
      const c = P.camera.position, y = P.standAt(e.x, e.y) + 0.7, tx = e.x * S - Math.sin(a) * side, tz = e.y * S + Math.cos(a) * side; const look = () => { P.yaw = Math.atan2(-(tx - c.x), -(tz - c.z)); P.pitch = Math.atan2(y + up - c.y, Math.hypot(tx - c.x, tz - c.z)); }; look(); await raf(); look(); await raf(); pin();
      if (hold) P.setFire(true); await raf(); const n0 = g.stats.manualShots, h0 = e.hp, fire = o.manual?.fire;
      for (let i = 0; i < sec * 60; i++) { pin(); if (o.manual && hold) { o.manual.fire = true; } g.update(1 / 60); if (i % 40 === 39) { pin(); look(); await raf(); } } P.setFire(false); for (let i = 0; i < 60; i++) { pin(); if (o.manual) o.manual.fire = false; g.update(1 / 60); }
      return { shots: g.stats.manualShots - n0, dmg: h0 - e.hp, dmg2: e2 ? 1e6 - e2.hp : 0, far: window.__far, fire };
    }, [m, side, up, touch, hold, sec, also]);
    const D = NEAR[kind] ?? 9, on = await shoot(D, 0, 0); check(on.shots > 0 && on.dmg > 0, `aimed at it: hits (${on.shots} shots, −${on.dmg.toFixed(0)}, clear for ${on.far} m)`);
    const W = { scorpion: 8, boomerang_monkey: 6 }[kind] ?? 3.4, side = await shoot(D, W, 0); check(side.shots > 0 && side.dmg === 0, `${W} m beside it: ${side.shots} shots, no damage (−${side.dmg.toFixed(0)})`);
    const over = await shoot(D, 0, D < 3 ? 6 : 3.4); check(over.shots > 0 && over.dmg === 0, `over its head: no damage (−${over.dmg.toFixed(0)})`);
    const sky = await shoot(Math.min(D, 6), 0, 9); check(sky.dmg === 0, `at the sky above it: no damage (−${sky.dmg.toFixed(0)})`);
    const by = await shoot(D, 0, 0, { also: D < 3 ? [-1.4, 0] : [D * 0.5, 2.1] }); if (!AREA.includes(kind)) check(by.dmg > 0 && by.dmg2 === 0, `another one ${D < 3 ? 'right behind you' : '2 m beside the line of fire'} is left alone (−${by.dmg2.toFixed(0)}; the aimed one −${by.dmg.toFixed(0)})`);
    const back = await shoot(D, 0, 9, { also: [-1.5, 0] }); check(back.dmg2 === 0, `nothing behind you gets hit (−${back.dmg2.toFixed(0)})`);
    const idle = await shoot(D, 0, 0, { hold: false }); check(idle.shots === 0 && idle.dmg === 0, 'on target without pulling the trigger: no shot');
    // the edge: a mouse gets next to nothing, a thumb a little
    const edge = async (touch) => { for (let s = 0.6; s < 4; s += 0.15) if ((await pg.evaluate(async ([s, touch]) => { const P = window.__possess.cur, g = P.g, o = P.obj, S = g.map.mpp ?? 0.05, a = window.__dir, e = g.enemies.at(-1), raf = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); P.touch = touch; e.alive = true; e.x = o.x + Math.cos(a) * 9 / S; e.y = o.y + Math.sin(a) * 9 / S; g.paused = true; const c = P.camera.position, tx = e.x * S - Math.sin(a) * s, tz = e.y * S + Math.cos(a) * s; P.yaw = Math.atan2(-(tx - c.x), -(tz - c.z)); P.pitch = Math.atan2(P.standAt(e.x, e.y) + 0.7 - c.y, Math.hypot(tx - c.x, tz - c.z)); await raf(); const t = P.ctl.target === e; g.paused = false; return t; }, [s, touch])) === false) return s; return 9; };
    const em = await edge(false), et = await edge(true); check(em < 2 && et >= em && et - em < 0.7, `the crosshair takes it up to ${em.toFixed(2)} m from its middle with a mouse, ${et.toFixed(2)} with a thumb (at 9 m)`);
    if (kind === 'marine') { const f = await pg.evaluate(() => { const P = window.__possess.cur; P.setFire(true); window.dispatchEvent(new Event('blur')); return P.firing; }); check(!f, 'losing the window lets go of the trigger'); }
  } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs[0] : '')); await b.close(); console.log(`— ${kind}\n${out.join('\n')}`);
}
await Promise.all([0, 1].map(async () => { while (list.length) await one(list.shift()); })); srv.kill(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
