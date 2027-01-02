// t230: balloons in survival: they rise over walls instead of passing through them, lose a layer at a time when shot, burst on a survivor,
// come in flocks from the normal spawner, and a balloon raid / Sky Colossus works. Usage: npm run build && node tests/e2e_balloons.mjs [hive|timed ...]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), OUT = process.env.OUT, port = 10500 + Math.floor(Math.random() * 600);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let fail = 0; const modes = process.argv.slice(2).filter((a) => /^(hive|timed)$/.test(a)); if (!modes.length) modes.push('hive', 'timed');
async function run(mode) {
  const out = [], check = (ok, m) => { if (!ok) fail++; out.push(`  ${ok ? '✓' : '✗'} ${m}`); }, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 900, height: 520 } }); pg.setDefaultTimeout(60000); pg.on('pageerror', (e) => check(false, 'page error ' + e.message));
  try {
    const map = mode === 'hive' ? 'morro' : 'tropical'; await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
    await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await (mode === 'hive' ? startOld(pg, 'hive') : pg.click('#ov-solo')); await pg.click('.ov-pick[data-cls="marine"]');
    await pg.waitForFunction((m) => { const c = window.__possess?.cur; return c && (m !== 'morro' || c.fort) && !c.occl.pending; }, map); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => {
      const T = window.__overrun, P = window.__possess.cur, g = P.g, ov = g.overrun, o = P.obj, S = ov.S, res = {}; T.noSpawn?.(true); T.noEvents(true); T.killMobs(); window.__raf = window.requestAnimationFrame; g.paused = true;
      const step = (e, secs, f) => { for (let i = 0; i < secs * 30 && e.alive; i++) { g.time += 1 / 30; ov.balloons.step(e, 1 / 30); f?.(e); } }, H = (x, y) => P.standAt(x, y, true), heal = () => { o.health.hp = o.health.max; };
      // over the walls: from every side, 90 m out
      let low = 99, arrived = 0; const n = 12; for (let i = 0; i < n; i++) { const a = i / n * 6.283, x = Math.min(g.map.width - 20, Math.max(20, o.x + Math.cos(a) * 90 / S)), y = Math.min(g.map.height - 20, Math.max(20, o.y + Math.sin(a) * 90 / S)), e = ov.balloons.spawn('pink', { x, y }, 1); heal(); step(e, 60, (q) => { low = Math.min(low, q.ov.alt - H(q.x, q.y)); }); if (!e.alive) arrived++; else ov.recycleMob(e); }
      res.fly = { low: +low.toFixed(2), arrived, n, bursts: ov.balloons.stats.bursts };
      // a burst hurts a little
      heal(); const hp0 = o.health.hp, e1 = ov.balloons.spawn('red', { x: o.x + 5 / S, y: o.y }, 1); step(e1, 20); res.burst = +(hp0 - o.health.hp).toFixed(1); heal();
      // layers
      const me = ov.me, pts = me.points, e2 = ov.balloons.spawn('lead', { x: o.x + 20 / S, y: o.y }, 1); ov.mobs.add(e2); const seq = [], before = ov.mobs.size; for (let i = 0; i < 400 && e2.alive; i++) { if (seq[seq.length - 1] !== e2.data.id) seq.push(e2.data.id); e2.takeDamage(g, 20, 'ballistic', { x: o.x, y: o.y }, { src: o, antiAir: true }); } res.layers = seq.join('>'); res.sibling = ov.mobs.size - before; for (const m of ov.mobs) if (m.alive) ov.recycleMob(m); g.paused = false; ov.update(g, 1 / 30); g.paused = true; res.points = me.points - pts;
      // the Colossus rams, falls and spills
      const e3 = ov.balloons.spawn('moab', { x: o.x + 12 / S, y: o.y }, 1); heal(); step(e3, 14); res.ram = +(o.health.max - o.health.hp).toFixed(1); res.moabAlive = e3.alive; heal(); e3.takeDamage(g, 1e5, 'explosive', { x: o.x, y: o.y }, { src: o, antiAir: true }); T.noSpawn?.(true); ov.update(g, 1 / 30); res.spill = [...ov.mobs].filter((m) => m.alive).map((m) => m.data.id); T.killMobs(); ov.update(g, 1 / 30);
      return res;
    });
    check(r.fly.low > 0.2 && r.fly.arrived === r.fly.n, `fly over everything to you: ${JSON.stringify(r.fly)}`); check(r.burst > 10 && r.burst < 40, `a red one bursts for ${r.burst}`);
    check(r.layers === 'lead>pink>yellow>green>blue>red' && r.sibling === 1, `layers ${r.layers}, +${r.sibling} beside it`); check(r.points >= 50, `layers pay ${r.points}`);
    check(r.ram > 15 && r.moabAlive && r.spill.length === 6, `Sky Colossus rams for ${r.ram}, spills ${r.spill}`);
    // the real spawner
    const s = await pg.evaluate((mode) => { const T = window.__overrun, P = window.__possess.cur, g = P.g, ov = g.overrun, ids = {}; T.noSpawn?.(false); if (mode === 'hive') T.nextRound(8); const f = ov.spawnMob.bind(ov); ov.spawnMob = (id, at, h) => { ids[id] = (ids[id] ?? 0) + 1; return f(id, at, h); }; for (let i = 0; i < 60 * 30; i++) { P.obj.health.hp = P.obj.health.max; ov.update(g, 1 / 30); if (i % 60 === 0) for (const m of ov.mobs) ov.recycleMob(m); } return { ids, raid: ov.raid, round: ov.round }; }, mode);
    const N = ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic'].reduce((a, k) => a + (s.ids[k] ?? 0), 0); check(N >= (mode === 'hive' ? 15 : 5) && (mode === 'hive' || s.ids.scavenger > 0), `spawned ${JSON.stringify(s)}`);
    if (OUT) { // a look at them, live
      await pg.evaluate(() => { const T = window.__overrun, P = window.__possess.cur, g = P.g, ov = g.overrun, o = P.obj; T.noSpawn?.(true); T.killMobs(); g.paused = false; const S = ov.S; let best = 0, bd = -1; for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283, h = P.occl.hit(new P.v2.constructor(o.x * S, P.standAt(o.x, o.y) + 1.6, o.y * S), new P.v2.constructor(Math.cos(a), 0.1, Math.sin(a)), 60), d = h ? h.dist : 60; if (d > bd) { bd = d; best = a; } } P.yaw = Math.atan2(-Math.cos(best), -Math.sin(best)); P.pitch = 0.12; ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic', 'moab'].forEach((id, i) => { const d = id === 'moab' ? 17 : 11, a = best + (i % 7 - 3) * 0.14, e = ov.balloons.spawn(id, { x: o.x + Math.cos(a) * d / S, y: o.y + Math.sin(a) * d / S }, 1, P.standAt(o.x, o.y) + (id === 'moab' ? 7 : 1.8 + (i % 3) * 0.9)); }); const st = ov.balloons.step; ov.balloons.step = () => {}; });
      await pg.waitForTimeout(2500); await pg.screenshot({ path: path.join(OUT, `balloons-${mode}.png`) });
    }
  } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  await b.close(); console.log(`— ${mode}\n${out.join('\n')}`);
}
await Promise.all(modes.map(run)); console.log(fail ? `FAIL ${fail}` : 'PASS'); process.exit(fail ? 1 : 0);
