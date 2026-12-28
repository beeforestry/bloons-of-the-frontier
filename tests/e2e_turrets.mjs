// Gun towers of the survival shop (t192): each one is really bought near the survivor, fires, and hurts survival bugs.
//   Pinned bugs give a steady damage rate; then 12 free-roaming bugs with their real HP (no lane, e.hunt) attack.
// Usage: npm run build && node tests/e2e_turrets.mjs [morro|tropical]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5700 + Math.floor(Math.random() * 290);
/** id -> [price, least pinned dps on one Hunter, least damage to the free-roaming pack in 30 s] (about half of what was measured) */
const NEW = { solar_pea_fusion: [140, 1, 15], star_emperor: [260, 2, 150], unsc_rail: [340, 2.5, 180], gatling_cherry_bomber: [380, 3.5, 450], super_monkey: [700, 7, 220], langstrom_beebox: [520, 6, 110], unsc_beacon: [550, 11, 150] };
const maps = process.argv[2] ? [process.argv[2]] : ['morro', 'tropical'];
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const map of maps) {
    console.log(map);
    const ctx = await br.newContext({ viewport: { width: 1000, height: 640 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 });
    await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
    await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
    await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
    await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(2500);
    const dps = {};
    for (const [id, [price, minDps, minFree]] of Object.entries(NEW)) {
      const r = await pg.evaluate((id) => {
        const H = window.__overrun, ov = H.ov, g = window.__game.g; H.noSpawn(true); H.killMobs(); ov.timeLeft = 250;
        g.towers = g.towers.filter((t) => t.owner !== ov.me.pid); ov.me.towers = 0; H.addPoints(1000);
        const u = ov.me.unit, p0 = ov.me.points; let why = 'no spot';
        for (let d = 50; d < 400 && why; d += 25) for (let a = 0; a < 16 && why; a++) why = ov.place(ov.me, id, { x: u.x + Math.cos(a * 0.39) * d, y: u.y + Math.sin(a * 0.39) * d });
        if (why) return { why };
        const tw = g.towers.find((t) => t.data.id === id), paid = p0 - ov.me.points;
        // count only what this tower's own shots take off a bug
        const track = (e, acc) => { const f = e.takeDamage.bind(e); e.takeDamage = (gg, n, ty, from, hit) => { const b = e.hp + e.shield, v = f(gg, n, ty, from, hit); if (hit?.src === tw) { acc.dmg += Math.max(0, b - Math.max(0, e.hp) - e.shield); acc.hits++; if (!e.alive) acc.kills++; } return v; }; return e; };
        const step = () => { ov.timeLeft = 250; u.health.heal(999); tw.health.heal(9999); g.update(0.05); };
        const clear = () => { for (const e of g.enemies) e.alive = false; g.projectiles.length = 0; step(); };
        const pinned = (kind, n) => { clear(); const acc = { dmg: 0, hits: 0, kills: 0 }, L = [];
          for (let i = 0; i < n; i++) { const x = tw.x + Math.cos(i * 0.8) * 110 + (i % 3) * 10, y = tw.y + Math.sin(i * 0.8) * 110, e = track(ov.spawnMob(kind, { x, y }, 1), acc); e.maxHp = e.hp = 1e6; L.push([e, x, y]); }
          for (let t = 0; t < 12; t += 0.05) { for (const [e, x, y] of L) { e.stunT = 1; e.x = x; e.y = y; } step(); }
          return +(acc.dmg / 12).toFixed(1); };
        const one = pinned('hunter', 1), pack = pinned('hunter', 8), charger = pinned('charger', 1);
        clear(); const free = { dmg: 0, hits: 0, kills: 0 }, bugs = [], s0 = tw.combat.shotCount;
        for (let i = 0; i < 12; i++) bugs.push(track(ov.spawnMob(['scavenger', 'hunter', 'scavenger', 'charger'][i % 4], ov.landNear({ x: tw.x + Math.cos(i * 0.52) * 170, y: tw.y + Math.sin(i * 0.52) * 170 }), 1), free));
        const hunt = bugs.every((e) => e.hunt), hp = bugs.slice(0, 4).map((e) => e.maxHp);
        for (let t = 0; t < 30; t += 0.05) step();
        ov.me.towers = 80; const full = ov.placeCheck(ov.me, id, tw).why; ov.me.towers = 1; clear();
        return { why: '', paid, one, pack, charger, free, shots: tw.combat.shotCount - s0, hunt, hp, full };
      }, id);
      if (r.why) { check(false, `${id} placed: ${r.why}`); continue; }
      dps[id] = r.one;
      check(r.paid === price, `${id}: bought near the survivor for ${r.paid} ★`);
      check(r.one >= minDps && r.pack >= minDps && r.charger >= minDps, `  fires and hurts pinned bugs: ${r.one} dps on a Hunter, ${r.pack} on 8 Hunters, ${r.charger} on a Charger`);
      check(r.hunt && r.shots > 5 && r.free.dmg >= minFree, `  12 free-roaming bugs (HP ${r.hp.join('/')}) in 30 s: ${r.shots} shots, ${r.free.hits} hits, ${Math.round(r.free.dmg)} damage, ${r.free.kills} kills`);
      check(!/limit/.test(r.full), `  no cap on towers (${r.full})`);
    }
    check(Object.entries(dps).every(([id, v]) => id === 'super_monkey' || id === 'langstrom_beebox' || id === 'unsc_beacon' || v < dps.super_monkey), 'the priciest (Apex Laser) has the highest single-target damage of the t192 towers (the Beebox and the lighthouse match or beat it on one bug, not on a pack)');
    check(errs.length === 0, 'no page errors' + (errs[0] ? ': ' + errs[0] : ''));
    await ctx.close();
  }
} finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
