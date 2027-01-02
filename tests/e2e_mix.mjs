// Audio mix graph e2e (aaa audio): buses + limiter exist, blasts duck the ambience, reverb wet follows the
// surroundings (Sally Port tunnel vs the open esplanade on El Morro), walls occlude positional sounds, low health
// muffles the world, mute still mutes, the low tier drops the reverb, and Isla de Cabras gets its island bed.
// Usage: npm run build && node tests/e2e_mix.mjs [--url URL]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const urlArg = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
let srv = null, base = urlArg;
if (!base) {
  const port = 5300 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(120); } return false; };
const M = () => E(() => window.__game.mix());
/** a point fwd / right metres from the ear, in map px */
const pt = (fwd, right) => E(([f, r]) => { const P = window.__possess.cur, S = window.__game.g.map.mpp, y = P.yaw;
  return [P.obj.x + (-Math.sin(y) * f + Math.cos(y) * r) / S, P.obj.y + (-Math.cos(y) * f - Math.sin(y) * r) / S]; }, [fwd, right]);
/** stand at (x, y) px and let the space probe settle */
const standAt = async (x, y) => {
  await E(([a, b]) => { window.__overrun.teleport(a, b); window.__possess.cur.pitch = 0; }, [x, y]);
  // headless frames are slow: wait for a few fresh probes and for the smoothed values to settle
  const p0 = await E(() => window.__possess.cur.space.probes); let prev = -1, m = null;
  for (let i = 0; i < 60; i++) { await pg.waitForTimeout(700); m = await M(); const p = await E(() => window.__possess.cur.space.probes);
    if (p - p0 >= 3 && Math.abs(m.walls - prev) < 0.015 && Math.abs(m.wet - m.roomWet) < 0.02) break; prev = m.walls; }
  const at = await E(() => { const u = window.__overrun.ov.me.unit, c = window.__possess.cur.camera.position; return [Math.round(u.x), Math.round(u.y), +c.x.toFixed(1), +c.y.toFixed(1), +c.z.toFixed(1)]; });
  console.log('   at', JSON.stringify(at), 'walls', m.walls);
  return m;
};
const enter = async (map) => {
  await pg.goto(base + '?fpq=medium'); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.mouse.click(5, 5); await pg.waitForTimeout(200);
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0');
  await startOld(pg, 'hive'); await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
  const ok = await until(() => window.__overrun?.state().phase === 'live' && !!window.__possess?.cur?.vm, 60000);
  await E(() => window.__overrun.noSpawn(true));
  return ok;
};

try {
  console.log('El Morro — mix graph');
  check(await enter('morro'), 'in first person on El Morro');
  check(await until(() => window.__game.mix()?.ctx === 'running' && window.__game.mix().space, 15000), 'audio running, space (reverb) active on the medium tier');
  let m = await M(); console.log('  ', JSON.stringify(m));
  check(m.trim > 0.8 && m.trim < 0.95 && Math.abs(m.master - 0.35) < 0.02, `limiter trim ${m.trim} cancels makeup, master = volume ${m.master}`);
  check(m.irSec >= 1, `room impulse generated (${m.irSec} s)`);

  // BVHs are queued in waves as the fort streams in: wait until the ready count stops growing
  let nPrev = -1, nNow = 0;
  for (let i = 0; i < 40; i++) { nNow = await E(() => window.__possess.cur.occl.pending === 0 ? window.__possess.cur.occl.ready.length : -1); if (nNow > 0 && nNow === nPrev) break; nPrev = nNow; await pg.waitForTimeout(3000); }
  check(nNow > 100, `wall BVHs ready (${nNow} meshes)`);
  // space: Sally Port tunnel (inside the walls, vaulted) vs the open esplanade west of the fort
  const inside = await standAt(2380, 1608);
  const outside = await standAt(2150, 1690);
  console.log('   tunnel', JSON.stringify({ walls: inside.walls, roof: inside.roof, inside: inside.inside, wet: inside.wet, slap: inside.slap, ambLp: inside.ambLp }));
  console.log('   esplanade', JSON.stringify({ walls: outside.walls, roof: outside.roof, inside: outside.inside, wet: outside.wet, slap: outside.slap, ambLp: outside.ambLp }));
  check(inside.wet > outside.wet + 0.1, `reverb wet: tunnel ${inside.wet} > esplanade ${outside.wet}`);
  check(outside.slap > inside.slap, `outdoor echo: esplanade ${outside.slap} > tunnel ${inside.slap}`);
  check(inside.ambLp < outside.ambLp, `ambience dulled inside (${inside.ambLp} Hz vs ${outside.ambLp} Hz)`);
  check(Math.abs(outside.roomWet - outside.wet) < 0.03, `room wet gain on the graph follows the target (${outside.roomWet} ≈ ${outside.wet})`);

  // ducking: a close explosion and an own cannon shot
  await standAt(2150, 1690);
  const d0 = (await M()).ducks;
  const [ex, ey] = await pt(6, 0);
  // (headless frames take ~1 s, so sample with a busy-wait inside one evaluate instead of timers)
  const duck = await E(([x, y]) => { const t = performance.now(); window.__game.sfx3dAt('explosion', x, y, 1.2); while (performance.now() - t < 70); return window.__game.mix(); }, [ex, ey]);
  check(duck.ducks > d0 && duck.ambDuck < 0.85, `close blast ducks the ambience (gain ${duck.ambDuck}, depth ${duck.duckDepth})`);
  check(await until(() => window.__game.mix().ambDuck > 0.97, 4000), 'ambience recovers after the blast');
  const o0 = (await M()).ownDucks;
  await E(() => window.__game.g.fpAudio.shot('cannon'));
  check((await M()).ownDucks === o0 + 1, 'own cannon report ducks too');

  // limiter: 12 stacked close blasts
  // limiter: at the loudest volume step, 12 stacked close blasts
  while (Math.abs((await E(() => window.__game.g.fpAudio.volume())) - 0.7) > 0.01) await E(() => window.__game.g.fpAudio.cycleVolume());
  await pg.waitForTimeout(300);
  await E(() => window.__game.mixPeaks());
  const lim = await E(([x, y]) => { const H = window.__game; for (let i = 0; i < 12; i++) H.sfx3dAt(i % 2 ? 'explosion' : 'mac', x + (i % 4) * 9, y + ((i / 4) | 0) * 9, 1); let r = 0, pre = 0, post = 0;
    for (let i = 0; i < 25; i++) { const t = performance.now(); while (performance.now() - t < 30); const p = H.mixPeaks(); pre = Math.max(pre, p.pre); post = Math.max(post, p.post); r = Math.min(r, H.mix().limiterReduction); } return { r, pre, post }; }, [ex, ey]);
  console.log('   stacked blasts', JSON.stringify(lim));
  check(lim.post < 0.98 && (lim.pre < 0.8 || lim.r < -0.5), `limiter holds / no clipping at the output under 12 stacked blasts at 70% volume (pre-limiter peak ${lim.pre}, out ${lim.post}, reduction ${lim.r} dB)`);
  while (Math.abs((await E(() => window.__game.g.fpAudio.volume())) - 0.35) > 0.01) await E(() => window.__game.g.fpAudio.cycleVolume());

  // occlusion: in the tunnel, a shot 25 m to the side is behind solid wall; on the esplanade one 10 m ahead is clear
  await standAt(2150, 1690);
  let clear = null;
  for (const [f, r] of [[10, 0], [0, 10], [-10, 0], [0, -10]]) {
    const [ax, ay] = await pt(f, r); await pg.waitForTimeout(120);
    clear = await E(([x, y]) => { window.__game.sfx3dAt('rifle', x, y, 1.5); return window.__game.sfx3d().last; }, [ax, ay]);
    if (clear && !clear.occ) break;
  }
  check(clear && clear.occ === false && clear.lp > 5000, `open shot on the esplanade is not occluded (${JSON.stringify(clear)})`);
  await standAt(2380, 1608);
  let occ = null;
  for (const [f, r] of [[0, 25], [0, -25], [25, 0], [-25, 0]]) {
    const [bx, by] = await pt(f, r); await pg.waitForTimeout(120);
    occ = await E(([x, y]) => { window.__game.sfx3dAt('rifle', x, y, 1.5); return window.__game.sfx3d().last; }, [bx, by]);
    if (occ?.occ) break;
  }
  check(occ && occ.occ === true && occ.lp <= 750, `shot behind the tunnel wall is occluded + dulled (${JSON.stringify(occ)})`);

  // low health muffle
  await E(() => { const u = window.__overrun.ov.me.unit; u.health.hp = u.health.max * 0.1; });
  check(await until(() => window.__game.mix().muffleHz < 3000, 6000), `low health muffles the world (${(await M()).muffleHz} Hz)`);
  await E(() => { const u = window.__overrun.ov.me.unit; u.health.hp = u.health.max; });
  check(await until(() => window.__game.mix().muffleHz === 20000, 6000), 'full health: muffle off');

  // mute / volume still work through the new master
  const vols = [];
  for (let i = 0; i < 4; i++) { const v = await E(() => window.__game.g.fpAudio.cycleVolume()); await pg.waitForTimeout(150); vols.push([v, (await M()).master]); }
  console.log('   volume steps', JSON.stringify(vols));
  check(vols.every(([v, mm]) => Math.abs(v - mm) < 0.02), 'every volume step lands on the mix master (incl. mute = 0)');

  // low tier: no reverb / echo
  await E(() => { window.__possess.cur.vm.quality = 'low'; });
  check(await until(() => !window.__game.mix().space && window.__game.mix().lowCost, 6000), 'low quality tier: reverb + echo disconnected');
  await E(() => { window.__possess.cur.vm.quality = 'medium'; });
  check(await until(() => window.__game.mix().space, 6000), 'back on medium: space on again');
  const t = await E(() => { const P = window.__possess.cur, c = P.camera.position, n0 = P.space.losN, t0 = performance.now(); for (let i = 0; i < 200; i++) P.space.blocked(P.occl, c, c.x + 30 * Math.cos(i), c.y, c.z + 30 * Math.sin(i)); return (performance.now() - t0) / Math.max(1, P.space.losN - n0); });
  check(t < 1, `wall-occlusion ray cost ${t.toFixed(3)} ms (budget: 4 rays per 100 ms)`);
  console.log('Isla de Cabras — island ambience');
  check(await enter('tropical'), 'in first person on Isla de Cabras');
  check(await until(() => { const x = window.__game.mix(); return x && x.insects >= 1 && x.coqui >= 1; }, 30000), 'insect bed + coquí calls in the island ambience');
  m = await M(); console.log('   ', JSON.stringify({ insects: m.insects, coqui: m.coqui, birds: m.birds }));
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 3).join(' | ') : ''));
} catch (e) { fails++; console.log('  ✗ crashed:', e); }
await browser.close(); srv?.kill();
console.log(`\n${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
