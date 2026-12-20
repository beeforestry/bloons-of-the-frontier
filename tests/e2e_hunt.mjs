// Hunting bugs and the city wall (t137).
//   A pack of bugs fans out and closes from several sides (yuka pursuit/separation + flanking slots), the hunting flow field covers the map and
//   steers around solids, and the city wall is solid in first person: the lane in front of it is walkable at its foot.
// Usage: npm run build && node tests/e2e_hunt.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'hunt'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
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
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const me = () => E(() => window.__overrun.state().players[0].unit);

try {
  console.log('Hunting bugs + city wall (El Morro, Overrun)');
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });

  // ---- the flow field
  check(await until(() => { const f = window.__overrun.ov.flow; return !!f?.ready && f.dist.some((d) => d > 50); }, 30000), 'the hunting flow field is classified and flooded from the survivor');
  const fl = await E(() => { const f = window.__overrun.ov.flow; let reach = 0, solid = 0; for (let k = 0; k < f.dist.length; k++) { if (f.dist[k] >= 0) reach++; if (!f.pass[k]) solid++; } return { reach, solid, n: f.dist.length }; });
  check(fl.reach > fl.n * 0.2 && fl.solid > fl.n * 0.2, `it reaches ${(100 * fl.reach / fl.n).toFixed(0)}% of the map; ${(100 * fl.solid / fl.n).toFixed(0)}% is solid (sea, buildings)`);
  // a bug across a building/water gap follows the field: from cells whose straight line to the survivor is blocked, the
  // field's next step is always an open cell that is closer
  const fd = await E(() => {
    const f = window.__overrun.ov.flow, u = window.__overrun.state().players[0].unit; let tried = 0, good = 0;
    for (let k = 0; k < f.dist.length && tried < 400; k += 37) {
      if (f.dist[k] <= 2) continue; const i = k % f.cols, j = (k / f.cols) | 0, x = (i + 0.5) * f.cell, y = (j + 0.5) * f.cell;
      if (f.clear(x, y, u.x, u.y)) continue; tried++;
      const a = f.dir(x, y); if (a == null) continue;
      const nx = x + Math.cos(a) * f.cell, ny = y + Math.sin(a) * f.cell, nk = Math.floor(ny / f.cell) * f.cols + Math.floor(nx / f.cell);
      if (f.pass[nk] && f.dist[nk] >= 0 && f.dist[nk] < f.dist[k]) good++;
    }
    return { tried, good };
  });
  check(fd.tried > 50 && fd.good === fd.tried, `around obstacles the field always steps closer (${fd.good}/${fd.tried} blocked cells)`);

  // ---- a pack fans out
  const u0 = await me();
  const pack = await E((u) => {
    const ov = window.__overrun; ov.killMobs(); ov.spawnNear('scavenger', 8, 40);
    const mobs = [...ov.ov.mobs].filter((q) => q.alive);
    // bunch them 28 m east of the survivor, 1 m apart, on open ground found by landNear
    const c = ov.ov.landNear({ x: u.x + 224, y: u.y });
    mobs.forEach((e, i) => { e.x = c.x + (i % 3) * 8; e.y = c.y + Math.floor(i / 3) * 8; e.hp = e.maxHp = 1e5; });
    window.__packC = c; return mobs.length;
  }, u0);
  const spread = (u) => E((u) => {
    const mobs = [...window.__overrun.ov.mobs].filter((q) => q.alive), a = mobs.map((e) => Math.atan2(e.y - u.y, e.x - u.x)), m = Math.atan2(a.reduce((s, v) => s + Math.sin(v), 0), a.reduce((s, v) => s + Math.cos(v), 0));
    const sd = Math.sqrt(a.reduce((s, v) => s + Math.atan2(Math.sin(v - m), Math.cos(v - m)) ** 2, 0) / a.length);
    return { sd, d: mobs.reduce((s, e) => s + Math.hypot(e.x - u.x, e.y - u.y), 0) / mobs.length / 8, n: mobs.length };
  }, u);
  const s0 = await spread(u0);
  // by game time, not wall time: on a slow software-GL runner the heavier El Morro scene runs well under 60 fps (dt is capped)
  const gt0 = await E(() => window.__game.g.time);
  let s1 = s0; for (let t = 0; t < 160; t++) { await pg.waitForTimeout(250); s1 = await spread(u0); if (s1.d < Math.min(13, s0.d - 6.5) || (await E(() => window.__game.g.time)) - gt0 > 12) break; }
  check(pack === 8 && s1.d < s0.d - 6, `the pack closes in (${s0.d.toFixed(1)} → ${s1.d.toFixed(1)} m)`);
  check(s1.sd > s0.sd + 0.2, `…and fans out around the survivor (bearing spread ${(s0.sd * 57.3).toFixed(0)}° → ${(s1.sd * 57.3).toFixed(0)}°)`);
  const ps = await E(() => { const p = window.__overrun.ov.pack; return { steered: p.steered, size: p.size }; });
  check(ps.steered > 20 && ps.size >= 1, `yuka pack steering drives them (${ps.steered} headings, ${ps.size} vehicles)`);
  await shot('pack');
  await E(() => window.__overrun.killMobs());

  // ---- the city wall: the lane at its foot is walkable, the wall isn't
  const W = { y: 2443.2 }, lane = [300, W.y + 28];
  await E((p) => window.__overrun.teleport(p[0], p[1]), lane); await pg.waitForTimeout(800); await frames(3);
  const hl = await E((p) => { const c = window.__possess.cur; return { stand: c.groundAt(p[0], p[1]), y: c.eye().y }; }, lane);
  check(hl.y - hl.stand > 1.2 && hl.y - hl.stand < 2.2, `standing in the lane at the wall's foot (eye ${(hl.y - hl.stand).toFixed(2)} m over the ground)`);
  const top = await E(() => window.__possess.cur.groundAt(300, 2443.2 - 10));
  check(top - hl.stand > 3, `the rampart is ${(top - hl.stand).toFixed(1)} m above the lane`);
  await E(() => { const c = window.__possess.cur; c.aimAt(300, 2300, 40); c.pitch = 0; }); await frames(2);
  await pg.keyboard.down('w'); await pg.waitForTimeout(3500); await pg.keyboard.up('w');
  const after = await me();
  check(after.y > W.y + 4, `walking at the wall stops at its face (y ${after.y}, face at ${(W.y + 4.8).toFixed(0)})`);
  await E(() => { const c = window.__possess.cur; c.aimAt(300, 2600, 40); c.pitch = 0.15; }); await frames(3); await shot('city_wall_lane');
  await E((p) => window.__overrun.teleport(p[0], p[1] + 30), lane); await pg.waitForTimeout(600);
  await E(() => { const c = window.__possess.cur; c.aimAt(330, 2300, 40); c.pitch = 0.22; }); await frames(4); await shot('city_wall_face');
  const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
  check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
} catch (e) { fails++; console.log('  ✗ threw', e); }
console.log(`${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill();
process.exit(fails ? 1 : 0);
