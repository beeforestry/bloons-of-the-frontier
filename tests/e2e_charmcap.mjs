// Charmcap in survival (t190): a real tower turns bugs every 5 s, converts leave the hive, fight for you and are drawn.
// Usage: npm run build && node tests/e2e_charmcap.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5300 + Math.floor(Math.random() * 400);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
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
    check(r.chase.near < r.chase.d0 * 0.4 && r.chase.dmg > 20, `a convert chases a bug and hurts it (${r.chase.d0} → ${r.chase.near} px, ${r.chase.dmg} damage)`);
    check(!r.bruteTurned, 'an Ironback is too big for the base tier'); check(!r.inMobs, 'converts no longer count towards the round');
    await pg.waitForTimeout(1500);
    const vis = await pg.evaluate(() => { const c = window.__possess.cur, al = window.__game.g.allies.filter((e) => e.alive); return { n: al.length, drawn: al.filter((e) => c.seen.has(e)).length }; });
    check(vis.n > 0 && vis.drawn === vis.n, `first person draws every convert (${vis.drawn}/${vis.n})`);
    check(errs.length === 0, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''));
    await ctx.close();
  }
} finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
