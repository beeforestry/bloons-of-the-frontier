// Charmcap in survival (t190): a real tower turns bugs every 5 s, converts leave the hive, fight for you and are drawn.
// Usage: npm run build && node tests/e2e_charmcap.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5300 + Math.floor(Math.random() * 400);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const map of ['morro', 'tropical']) {
    console.log(map);
    const ctx = await br.newContext({ viewport: { width: 1000, height: 640 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    await pg.goto(`http://127.0.0.1:${port}/?fpq=medium`); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 });
    await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
    await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
    await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
    await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(2500);
    const r = await pg.evaluate(() => {
      const H = window.__overrun, ov = H.ov, g = window.__game.g; H.noSpawn(true); H.killMobs(); H.addPoints(5000);
      const u = ov.me.unit; let why = 'no spot';
      for (let d = 50; d < 400 && why; d += 25) for (let a = 0; a < 16 && why; a++) why = ov.place(ov.me, 'hypno_shroom', { x: u.x + Math.cos(a * 0.39) * d, y: u.y + Math.sin(a * 0.39) * d });
      if (why) return { why };
      const tw = g.towers.find((t) => t.data.id === 'hypno_shroom'), bugs = [], times = [];
      for (let i = 0; i < 12; i++) { const e = ov.spawnMob(i % 2 ? 'hunter' : 'scavenger', ov.landNear({ x: tw.x + Math.cos(i) * 60, y: tw.y + Math.sin(i) * 60 }), 1); bugs.push(e); }
      const brute = ov.spawnMob('ironback', ov.landNear({ x: tw.x + 40, y: tw.y }), 1);
      let last = g.stats.hypno, maxAllies = 0, t = 0;
      while (t < 32) { // pinned and unkillable, so only the fire rate is measured
        for (const e of bugs) if (!e.ally) { e.hp = e.maxHp; e.stunT = 1; } brute.stunT = 1; brute.hp = brute.maxHp; u.health.heal(999); tw.hp = tw.maxHp;
        g.update(0.05); t += 0.05;
        if (g.stats.hypno > last) { last = g.stats.hypno; times.push(+t.toFixed(2)); }
        const al = g.allies.filter((e) => e.alive); maxAllies = Math.max(maxAllies, al.length);
      }
      // clear the hive, drop one bug 200 px from a convert: it must close in and hurt it
      for (const e of g.enemies) e.alive = false; g.update(0.05);
      const pal = g.allies.find((e) => e.alive), prey = ov.spawnMob('scavenger', ov.landNear({ x: pal.x + 200, y: pal.y }), 1);
      g.towers = g.towers.filter((t) => t !== tw); prey.maxHp = prey.hp = 5000; const px = prey.x, py = prey.y, d0 = Math.hypot(pal.x - px, pal.y - py); let near = d0, hp0 = prey.hp;
      for (let i = 0; i < 500; i++) { prey.x = px; prey.y = py; prey.stunT = 1; pal.hp = pal.maxHp; u.health.heal(999); g.update(0.05); near = Math.min(near, Math.hypot(pal.x - px, pal.y - py)); }
      const chase = { d0: Math.round(d0), near: Math.round(near), dmg: Math.round(hp0 - prey.hp) }; prey.alive = false; pal.hp = pal.maxHp;
      return { why: '', chase, times, gaps: times.slice(1).map((x, i) => +(x - times[i]).toFixed(2)), maxAllies, bruteTurned: brute.ally, inMobs: [...ov.mobs].some((e) => e.ally), alive: g.allies.filter((e) => e.alive).length };
    });
    if (r.why) { check(false, 'Charmcap placed: ' + r.why); continue; }
    check(r.times.length >= 6 && r.gaps.every((x) => Math.abs(x - 5) < 0.15), `a spore every 5 s, also when full (gaps ${r.gaps.join(', ')})`);
    check(r.maxAllies >= 2 && r.maxAllies <= 3, `holds up to 3 converts (max ${r.maxAllies})`);
    check(r.chase.near < Math.max(45, r.chase.d0 * 0.4) && r.chase.dmg > 20, `a convert chases a bug and hurts it (${r.chase.d0} → ${r.chase.near} px, ${r.chase.dmg} damage)`);
    check(!r.bruteTurned, 'an Ironback is too big for the base tier'); check(!r.inMobs, 'converts no longer count towards the round');
    // t235: everything else, once it is weak enough: healthy = no, hurt = yes
    const big = await pg.evaluate(() => {
      const ov = window.__overrun.ov, g = window.__game.g, u = ov.me.unit; let why = 'x';
      for (const a of g.allies) a.alive = false;
      for (let d = 50; d < 400 && why; d += 25) for (let a = 0; a < 16 && why; a++) why = ov.place(ov.me, 'hypno_shroom', { x: u.x + Math.cos(a * 0.39) * d, y: u.y + Math.sin(a * 0.39) * d });
      if (why) return { why }; const tw = g.towers.find((t) => t.data.id === 'hypno_shroom'), h = tw.t.hypno, out = {};
      const run = (e, s, heal) => { for (let t = 0; t < s && !e.ally && e.alive; t += 0.05) { if (heal) e.hp = e.maxHp * heal; e.x = tw.x + 45; e.y = tw.y; e.stunT = 1; u.health.heal(9999); tw.hp = tw.maxHp; g.update(0.05); } };
      for (const id of ['ironback', 'red', 'moab', 'gargoyle', 'worm_swarm', 'apiarist', 'bile_titan', 'boss_weaver', 'brute']) {
        for (const x of g.enemies) x.alive = false; g.update(0.05);
        const e = ov.spawnMob(id === 'brute' ? 'charger' : id, ov.landNear({ x: tw.x + 45, y: tw.y }), 1); if (id === 'brute') { e.ov.brute = true; ov.brute = e; }
        const boss = !!e.data.boss || id === 'brute', small = !boss && e.data.hp <= h.maxHp; e.shield = 0; e.shieldDown = true;
        if (!small) run(e, 6, 1); const strong = e.ally; run(e, 14, (boss ? h.bossPct : h.weakPct) * 0.9); // held there: a Brute heals by itself
        const turned = e.ally, x0 = e.x; const prey = turned ? ov.spawnMob('scavenger', ov.landNear({ x: e.x + 90, y: e.y }), 1) : null; let dmg = 0;
        g.towers = g.towers.filter((t) => t !== tw); // or it would turn the prey too
        if (prey) { prey.maxHp = prey.hp = 1e5; for (let i = 0; i < 240; i++) { prey.stunT = 1; u.health.heal(9999); e.hp = e.maxHp; g.update(0.05); } dmg = Math.round(1e5 - prey.hp); prey.alive = false; }
        g.towers.push(tw); out[id] = { small, strong, turned, dmg, inMobs: ov.mobs.has(e), nan: !(e.x > 0) }; if (id !== 'boss_weaver' && id !== 'moab') e.alive = false; else { e.charmT = 999; e.hp = e.maxHp; }
      }
      for (const x of g.enemies) x.alive = false; g.update(0.05);
      for (const id of ['hunter', 'boss_weaver']) g.hypnotize(ov.spawnMob(id, ov.landNear({ x: tw.x + 60, y: tw.y }), 1), null, 1, 1); // fresh ones to look at
      return { why: '', out, bruteGone: !ov.brute };
    });
    check(!big.why, 'second Charmcap placed ' + big.why);
    for (const [id, q] of Object.entries(big.out ?? {})) check(!q.strong && q.turned && q.dmg > 0 && !q.inMobs && !q.nan, `${id}: ${q.small ? 'turns at any health' : 'resists while healthy, turns when weak'} and fights for you ${JSON.stringify(q)}`);
    check(big.bruteGone, 'a turned Brute no longer counts as the hive\'s');
    await pg.waitForTimeout(1500); if (process.env.OUT) await pg.screenshot({ path: path.join(process.env.OUT, `charm-${map}.png`) });
    const vis = await pg.evaluate(() => { const c = window.__possess.cur, al = window.__game.g.allies.filter((e) => e.alive); return { n: al.length, drawn: al.filter((e) => c.seen.has(e)).length }; });
    check(vis.n > 0 && vis.drawn === vis.n, `first person draws every convert (${vis.drawn}/${vis.n})`);
    check(errs.length === 0, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''));
    await ctx.close();
  }
} finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
