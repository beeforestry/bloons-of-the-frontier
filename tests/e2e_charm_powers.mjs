// t236: whatever a Charmcap turned uses its powers on the hive, in survival and on the lanes. Prey stands too far away to be brawled.
// Usage: npm run build && node tests/e2e_charm_powers.mjs   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 7600 + Math.floor(Math.random() * 300);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const IDS = ['hunter', 'charger', 'scavenger', 'brood', 'apiarist', 'gargoyle', 'bile_titan', 'boss_scarab', 'boss_dreadnought', 'boss_weaver', 'boss_zeppelin'];
const probe = (IDS) => { // runs in the page
  const g = window.__game.g, H = window.__overrun, ov = g.overrun && H?.ov, S = g.map.mpp, out = {};
  g.towers = []; if (ov) { H.noSpawn(true); H.killMobs(); } else g.state = 'playing';
  for (const id of IDS) {
    for (const x of [...g.enemies, ...g.allies]) x.alive = false; g.smokeClouds = []; g.acidPools = []; if (ov) ov.powers.lobs = []; g.update(0.02);
    const u = ov?.me.unit, dash = ['hunter', 'charger', 'scavenger'].includes(id), far = id === 'boss_dreadnought' ? 7 : 11; let e, prey;
    if (ov) { u.health.hp = u.health.max; const c = ov.landNear({ x: u.x, y: u.y }); e = ov.spawnMob(id, c, 1); let q = null; for (let a = 0; a < 6.28 && !q; a += 0.2) { const p = { x: c.x + Math.cos(a) * far / S, y: c.y + Math.sin(a) * far / S }; if (g.walkable(p.x, p.y) && ov.canSee(c, p)) q = p; } prey = ov.spawnMob('ironback', q ?? { x: c.x + far / S, y: c.y }, 1); }
    else { e = g.spawnEnemy(id, 900, 0, 0, 5); prey = g.spawnEnemy('ironback', 900 - far / S, 0, 0, 5); e.update(g, 0.01); prey.update(g, 0.01); }
    prey.hp = 1e6; prey.armor = 0; g.hypnotize(e, null, 1, 1); const x0 = e.x, y0 = e.y, px = prey.x, py = prey.y, pp = prey.progress, ep = e.progress; let slow = 0, kids = 0, mine = 0, bad = 0, friendly = 0;
    for (let i = 0; i < 260; i++) {
      if (!dash) { e.x = x0; e.y = y0; e.progress = ep; } prey.x = px; prey.y = py; prey.progress = pp; prey.stunT = 0.1; e.hp = e.maxHp; if (u) { u.x = x0 - 60; u.y = y0; }
      g.update(0.05); slow = Math.max(slow, prey.slowAmt); kids = Math.max(kids, g.allies.filter((q) => q !== e && q.alive).length); mine += g.smokeClouds.some((c) => c.mine) ? 1 : 0; bad += g.smokeClouds.some((c) => !c.mine) ? 1 : 0; if (u?.smokedT > 0) friendly++;
    }
    out[id] = { dmg: Math.round(1e6 - prey.hp), slow: +slow.toFixed(2), kids, mine, bad, friendly, inHive: g.enemies.filter((q) => q !== prey).length };
  }
  return out;
};
const judge = (tag, r) => {
  for (const [id, q] of Object.entries(r)) {
    const ok = id === 'brood' ? q.kids >= 3 : id === 'apiarist' ? q.mine > 0 && q.bad === 0 && q.friendly === 0 && q.slow >= 0.5 && q.dmg > 0 : id === 'boss_weaver' ? q.slow > 0 && q.dmg > 0 : q.dmg > 0;
    check(ok && q.inHive === 0, `${tag}: a charmed ${id} uses its power on the hive ${JSON.stringify(q)}`);
  }
};
try {
  for (const map of process.argv[2] ? [process.argv[2]] : ['morro', 'tropical']) {
    const pg = await br.newPage({ viewport: { width: 900, height: 560 } }), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
    await pg.goto(`http://127.0.0.1:${port}/?map=${map}&play=1`); await pg.waitForFunction(() => window.__game?.g, null, { timeout: 60000 }); await pg.waitForTimeout(800);
    judge(`${map} lanes`, await pg.evaluate(probe, IDS));
    await pg.goto(`http://127.0.0.1:${port}/?fpq=low&phys=0`); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 }); await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
    await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
    await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(1500);
    judge(`${map} survival`, await pg.evaluate(probe, IDS));
    if (process.env.OUT) { // a charmed Beekeeper smoking a pack in front of you
      await pg.evaluate(() => { const ov = window.__overrun.ov, g = window.__game.g, u = ov.me.unit, S = g.map.mpp; for (const x of [...g.enemies, ...g.allies]) x.alive = false; const f = window.__possess.cur.camera.matrixWorld.elements, a = Math.atan2(-f[10], -f[8]), at = (m, b) => ov.landNear({ x: u.x + Math.cos(a + b) * m / S, y: u.y + Math.sin(a + b) * m / S }); const e = ov.spawnMob('apiarist', at(7, 0.2), 1); g.hypnotize(e, null, 1, 1); for (let i = 0; i < 5; i++) { const q = ov.spawnMob('hunter', at(17, (i - 2) * 0.12), 1); q.maxHp = q.hp = 1e5; q.stunT = 9; } });
      await pg.waitForFunction(() => window.__game.g.smokeClouds.some((c) => c.mine && c.t > 1.2), null, { timeout: 60000 }).catch(() => {}); await pg.screenshot({ path: path.join(process.env.OUT, `charmpow-${map}.png`), timeout: 90000 }); }
    check(!errs.length, `${map}: no page errors ${errs[0] ?? ''}`); await pg.close();
  }
} finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
