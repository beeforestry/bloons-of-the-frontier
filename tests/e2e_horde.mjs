// ROUND=n starts the played match at that round.
// t231: survival numbers: gun troops have 1500-1800 health, towers x6, both mend with the damage they deal; bugs keep their early-game health while
// the horde grows. Then AI squadmates play Hive Rounds at speed. Usage: npm run build && node tests/e2e_horde.mjs [rules|play ...]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 13000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let fail = 0; const want = process.argv.slice(2).filter((a) => /^(rules|play)$/.test(a)); if (!want.length) want.push('rules', 'play');
async function session(name, bots, fn) {
  const out = [], check = (ok, m) => { if (!ok) fail++; out.push(`  ${ok ? '✓' : '✗'} ${m}`); }, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 640, height: 400 } }); pg.setDefaultTimeout(70000); pg.on('pageerror', (e) => check(false, 'page error ' + e.message));
  try {
    await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`);
    await pg.click('#menu-survival'); await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-bots', String(bots)); await startOld(pg, 'hive'); await pg.click('.ov-pick[data-cls="marine"]');
    await pg.waitForFunction(() => { const c = window.__possess?.cur; return c && c.fort && !c.occl.pending; }); await fn(pg, check, out);
  } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  await b.close(); console.log(`— ${name}\n${out.join('\n')}`);
}
const parts = {
  rules: () => session('the rules', 0, async (pg, check) => {
    const r = await pg.evaluate(() => {
      const T = window.__overrun, P = window.__possess.cur, g = P.g, ov = g.overrun, u = P.obj, res = {}; g.paused = true; T.noSpawn(true); T.noEvents(true); T.killMobs(); res.hp = u.health.max;
      const near = (id, hp) => { const e = ov.spawnMob(id, { x: u.x + 40, y: u.y }, 1); if (hp) e.maxHp = e.hp = hp; return e; };
      u.health.hp = 500; near('scavenger', 1000).takeDamage(g, 200, 'ballistic', u, { src: u }); res.gun = u.health.hp - 500; u.health.hp = 500; near('scavenger', 1000).takeDamage(g, 200, 'melee', u, { src: u }); res.blade = u.health.hp - 500;
      u.health.hp = 500; near('scavenger', 50).takeDamage(g, 5000, 'ballistic', u, { src: u }); res.over = u.health.hp - 500; u.health.hp = u.health.max;
      const h0 = u.health.hp, sc = near('scavenger'); ov.bite(g, sc, u, 20); res.bug = h0 - u.health.hp; u.health.hp = h0; const br = near('charger'); br.ov.brute = true; ov.bite(g, br, u, 20); res.brute = h0 - u.health.hp; u.health.hp = h0;
      T.addPoints(99999); let tw = null; for (let a = 0; a < 40 && !tw; a++) { const s = g.placementSpot('dart_monkey', { x: u.x + Math.cos(a) * (60 + a * 6), y: u.y + Math.sin(a) * (60 + a * 6) }); if (s && g.canPlace('dart_monkey', s)) { T.place('dart_monkey', s.x, s.y); tw = g.towers.at(-1); } }
      if (tw) { res.tower = tw.health.max; tw.health.hp = 100; near('scavenger', 1000).takeDamage(g, 100, 'sharp', tw, { src: tw, tower: true }); res.towerHeal = tw.health.hp - 100; }
      T.killMobs(); T.noSpawn(false); res.rounds = {}; for (const n of [1, 6, 12, 18]) { T.nextRound(n); const hp = {}, total = ov.roundTotal, f = ov.spawnMob; let peak = 0; ov.spawnMob = (...a) => { const e = f.apply(ov, a); if (!e.data.boss) hp[e.data.id] = Math.max(hp[e.data.id] ?? 0, e.maxHp); return e; }; for (let i = 0; i < 40 * 60; i++) { ov.roundDirector(1 / 60); peak = Math.max(peak, ov.mobs.size); } ov.spawnMob = f; res.rounds[n] = { total, peak, scav: hp.scavenger, hunter: hp.hunter }; T.killMobs(); ov.mobs.clear(); }
      return res; });
    check(r.hp >= 1500 && r.hp <= 1800, `a rifleman has ${r.hp} health`); check(Math.abs(r.gun - 20) < 1 && Math.abs(r.blade - 50) < 1, `200 damage gives back ${r.gun} (gun) / ${r.blade} (blade)`); check(r.over <= 5.5, `overkill gives nothing extra (${r.over})`);
    check(r.bug < 21 && r.brute > 100, `a bug's bite of 20 takes ${r.bug}, a Brute's ${r.brute}`); check(r.tower === 720 && Math.abs(r.towerHeal - 15) < 1, `a dart tower has ${r.tower} health and mends ${r.towerHeal} per 100 damage`);
    const R = r.rounds; check(R[1].scav === R[12].scav && (R[18].scav ?? 0) <= R[1].scav, `same bugs all match: ${JSON.stringify(R)}`); check(R[6].total > R[1].total * 3 && R[12].total > R[6].total * 2 && R[18].total > R[12].total && R[12].peak > R[1].peak * 3, 'the horde grows'); check(Math.max(...Object.values(R).map((x) => x.peak)) <= 62, 'never more than 60 at once');
  }),
  play: () => session('four AI squadmates play', 4, async (pg, check, out) => {
    await pg.evaluate((r0) => { const T = window.__overrun, P = window.__possess.cur, g = P.g, ov = g.overrun; g.paused = true; T.nextRound(r0); window.__log = []; window.__st = { t: 0, r: ov.round, peak: 0, ms: 0, n: 0, low: 1, downs: 0 }; }, Number(process.env.ROUND ?? 1));
    const t0 = Date.now(); let st;
    do { st = await pg.evaluate(() => { const g = window.__game.g, ov = g.overrun, s = window.__st, a = performance.now(); g.paused = false; while (performance.now() - a < 2500 && ov.phase === 'live') { const q = performance.now(); g.update(1 / 30); if (ov.mobs.size > 40) { s.ms += performance.now() - q; s.n++; } s.t += 1 / 30; s.peak = Math.max(s.peak, ov.mobs.size); for (const p of ov.players) if (p.unit?.alive) s.low = Math.min(s.low, p.unit.health.frac); if (ov.round !== s.r) { window.__log.push({ r: s.r, s: Math.round(s.t), peak: s.peak, up: ov.survivors().length, low: Math.round(s.low * 100) + '%', falls: ov.players.map((p) => p.downs).join('/') }); s.low = 1; s.r = ov.round; s.t = 0; s.peak = 0; } } g.paused = true; return { phase: ov.phase, round: ov.round, log: window.__log, now: [Math.round(s.t), ov.mobs.size, ov.survivors().length], step: +(s.ms / Math.max(1, s.n)).toFixed(1) }; }); } while (Date.now() - t0 < 60000 && st.phase === 'live');
    for (const l of st.log) out.push('    ' + JSON.stringify(l)); check(st.round >= 4 || st.phase === 'done', `reached round ${st.round} (${st.phase}, now ${st.now}); ${st.step} ms a step with 40+ bugs`);
  }),
};
await Promise.all(want.map((k) => parts[k]())); console.log(fail ? `FAIL ${fail}` : 'PASS'); process.exit(fail ? 1 : 0);
