// El Morro Hive Rounds (zombies-style layout) e2e.
//   Start on the lighthouse bastion; three buyable gates (Bastion Stair, Sally Port, Main Ramp) with
//   timber barricades; bugs only come from the open zones' spawn points; a closed gate blocks you in
//   first person (and so does the slope rule around it), buying it opens the way for the team.
// Usage: npm run build && node tests/e2e_morro.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'morro'); mkdirSync(OUT, { recursive: true });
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
const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const me = () => E(() => window.__overrun.state().players[0].unit);
const walk = async (from, to, ms, stop) => {
  await E(([f, t]) => { window.__overrun.teleport(f[0], f[1]); window.__possess.cur.aimAt(t[0], t[1], 40); window.__possess.cur.pitch = 0; }, [from, to]);
  await pg.waitForTimeout(600); await E((t) => { window.__possess.cur.aimAt(t[0], t[1], 40); window.__possess.cur.pitch = 0; }, to);
  await pg.keyboard.down('w'); const ok = await until(stop, ms); await pg.keyboard.up('w'); return ok;
};

try {
  console.log('El Morro — Hive Rounds layout');
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-bots', '0');
  await startOld(pg, 'hive');
  await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => window.__overrun.state().phase === 'live' && window.__possess?.cur?.vm?.walls, 60000), 'match goes live in first person');
  await E(() => window.__overrun.noSpawn(true));
  const u0 = await me();
  check(u0 && Math.hypot(u0.x - 2330, u0.y - 1960) < 110 && u0.y > 1880 && u0.x < 2480, `the team starts on the lighthouse bastion (${u0?.x}, ${u0?.y})`);
  const gs = await E(() => window.__overrun.gates());
  check(gs.closed.length === 3 && gs.zones.join() === 'bastion', `three closed gates, only the bastion open (${gs.closed.map((g) => g.id)})`);
  const st = await E(() => window.__overrun.rounds().stations.map((s) => s.id));
  check(['quickhand', 'cache', 'ironhide', 'fleetfoot', 'forge', 'secondwind', 'g_stair', 'g_sally', 'g_ramp'].every((k) => st.includes(k)), 'perk stations at landmarks + the three gates');
  const sp = await E(() => { const ov = window.__overrun.ov, L = ov.layout, a = []; for (let i = 0; i < 40; i++) a.push(ov.spawnPoint()); const ok = L.spawns.bastion; return a.every((q) => ok.some(([x, y]) => Math.hypot(q.x - x, q.y - y) < 40)); });
  check(sp, 'bugs only spawn over the bastion walls while every gate is shut');
  check(await until(() => window.__possess.cur.scene.getObjectByName('ov-gates')?.children.length === 3, 10000), 'three timber barricades stand in 3D');

  // the stair gate: walk from the bastion deck at the barricade — you stop at it
  const blocked = await walk([2501, 1878], [2501, 1990], 9000, () => window.__overrun.state().players[0].unit.y > 1903);
  const u1 = await me();
  check(!blocked && u1.y < 1903, `the closed Bastion Stair gate stops you (y ${u1.y} < 1900 + pad)`);
  check(await E(() => window.__overrun.ov.myStation()?.id === 'g_stair'), 'standing at the barricade gives the open prompt');
  await E(() => window.__possess.cur.aimAt(2501, 1990, 38)); await pg.waitForTimeout(1500); await shot('gate_closed');
  // nor can you drop off the deck into the plaza beside it
  const dropped = await walk([2470, 1800], [2600, 1800], 6000, () => window.__overrun.state().players[0].unit.x > 2515);
  check(!dropped, 'no jumping off the bastion into the plaza (the wall face stops you)');

  // buy it
  await E(() => window.__overrun.addPoints(5000)); await E(() => window.__overrun.teleport(2501, 1886)); await pg.waitForTimeout(500);
  const p0 = await E(() => window.__overrun.state().players[0].points);
  await pg.keyboard.press('f');
  check(await until(() => window.__overrun.gates().open.includes('g_stair'), 4000), 'F at the barricade buys the gate');
  const g2 = await E(() => window.__overrun.gates());
  const p1 = await E(() => window.__overrun.state().players[0].points);
  check(p0 - p1 === 750 && g2.zones.includes('plaza'), `it cost 750 ★ and opened the plaza (${p0 - p1})`);
  check(await until(() => window.__possess.cur.scene.getObjectByName('ov-gates')?.children.filter((o) => o.name.startsWith('gate:')).length === 2, 6000), 'the barricade comes down');
  const through = await walk([2501, 1878], [2501, 1990], 40000, () => window.__overrun.state().players[0].unit.y > 1935);
  check(through, 'now you walk down the stair into the plaza');
  const sp2 = await E(() => { const ov = window.__overrun.ov, L = ov.layout, ok = [...L.spawns.bastion, ...L.spawns.plaza], a = []; for (let i = 0; i < 40; i++) a.push(ov.spawnPoint()); return a.every((q) => ok.some(([x, y]) => Math.hypot(q.x - x, q.y - y) < 40)); });
  check(sp2, 'bugs now also come down off the plaza roofs (and still nowhere else)');
  // the sally port: closed, then open
  const out1 = await walk([2470, 1608], [2250, 1609], 9000, () => window.__overrun.state().players[0].unit.x < 2412);
  check(!out1, 'the Sally Port gate holds the tunnel shut');
  await E(() => window.__possess.cur.aimAt(2300, 1608, 37)); await pg.waitForTimeout(1500); await shot('sally_closed');
  // the way in is clear as wide as its vault looks (1.25 m each side of an axis that runs a degree off; the map has a height every 0.5 m): no wall where none is seen
  const shut = await E(() => { const c = window.__possess.cur, bad = []; for (let x = 2320; x <= 2430; x += 4) for (const s of [-10, 0, 10]) { const y = 1610 - (x - 2316) * 0.0183 + s, h = c.groundAt(x, y); if (h > 36) bad.push(`${x},${y.toFixed(0)}@${h.toFixed(1)}`); } return bad; });
  check(!shut.length, `the tunnel's floor is as wide as its vault (${shut.slice(0, 4).join(' ') || 'clear'})`);
  // …but the deck over the tunnel passes above it: from the north deck onto the vault, west over the barricade to the back of the gate
  await E(() => window.__overrun.teleport(2455, 1560)); await pg.waitForTimeout(500);
  const over = await walk([2450, 1610], [2340, 1610], 20000, () => window.__overrun.state().players[0].unit.x < 2390), top = await E(() => window.__possess.cur.standAt(2395, 1610));
  check(over && top > 42, `the walk over the tunnel crosses above the closed barricade (${top.toFixed(1)} m)`);
  await E(() => window.__overrun.teleport(2530, 1600)); await pg.waitForTimeout(500);
  await E(() => window.__overrun.openGate('g_sally'));
  let out2 = await walk([2470, 1608], [2250, 1609], 40000, () => window.__overrun.state().players[0].unit.x < 2318);
  if (out2) { const u = await me(); out2 = await walk([u.x, u.y], [2150, 1680], 30000, () => window.__overrun.state().players[0].unit.x < 2290); }
  check(out2, 'opened, the tunnel leads out west onto the esplanade');
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { fails++; console.log('  ✗ crashed:', e); }
await browser.close(); srv?.kill();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
