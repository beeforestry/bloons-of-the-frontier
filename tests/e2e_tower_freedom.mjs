// t236: no cap on towers, close together, and on all the ground you can walk. Both maps, survival, first person.
// Usage: npm run build && node tests/e2e_tower_freedom.mjs   [morro|tropical]  (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 6800 + Math.floor(Math.random() * 400);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const run = async (map) => {
  const pg = await br.newPage({ viewport: { width: 900, height: 560 } }), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low&phys=0`); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 }); await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(2500);
  const info = () => pg.evaluate(() => { const c = window.__possess.cur, r = c.renderer.info; return { calls: r.render.calls, tris: r.render.triangles, geo: r.memory.geometries, tex: r.memory.textures }; });
  const before = await info();
  const r = await pg.evaluate(() => {
    const H = window.__overrun, ov = H.ov, g = window.__game.g, me = ov.me, u = me.unit; H.noSpawn(true); H.killMobs(); H.addPoints(200000);
    const ids = ['unsc_autoturret', 'sniper_monkey', 'solar_pea_fusion', 'langstrom_beebox', 'star_emperor'], S = g.map.mpp; let n = 0;
    for (let rad = 4; rad < 45 && n < 60; rad += 1) for (let a = 0; a < 6.28 && n < 60; a += 1.6 / rad) if (!ov.place(me, ids[n % 5], { x: u.x + Math.cos(a) * rad / S, y: u.y + Math.sin(a) * rad / S })) n++;
    const T = g.towers; let min = 1e9; for (const a of T) for (const b of T) if (a !== b) min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y) * S);
    return { n, count: me.towers, min: +min.toFixed(2) };
  });
  await pg.waitForTimeout(4000); const after = await info();
  check(r.n === 60 && r.count === 60, `${map}: 60 towers for one player ${JSON.stringify(r)}`); check(r.min < 3, `${map}: ${r.min} m between neighbours (was 4.4)`);
  console.log('   ', map, 'before', JSON.stringify(before), 'after', JSON.stringify(after)); if (process.env.OUT) await pg.screenshot({ path: path.join(process.env.OUT, `freedom-${map}.png`), timeout: 90000 });
  const w = await pg.evaluate(() => { // a closed ring of towers round the player: whoever is inside can be got at, and nobody is stuck in a tower
    const H = window.__overrun, ov = H.ov, g = window.__game.g, me = ov.me, u = me.unit, S = g.map.mpp; for (const t of [...g.towers]) { g.grid.releaseOwner(t); t.remove?.(); } g.towers = []; me.towers = 0;
    let n = 0; for (let a = 0; a < 6.28; a += 0.12) if (!ov.place(me, 'unsc_autoturret', { x: u.x + Math.cos(a) * 5 / S, y: u.y + Math.sin(a) * 5 / S })) n++;
    const hp0 = g.towers.reduce((s, t) => s + t.health.hp, 0), y0 = u.health.hp;
    for (let i = 0; i < 10; i++) { const e = ov.spawnMob('hunter', ov.landNear({ x: u.x + Math.cos(i) * 18 / S, y: u.y + Math.sin(i) * 18 / S }), 1); e.maxHp = e.hp = 1e6; }
    let low = hp0; for (let i = 0; i < 900; i++) { g.update(0.05); low = Math.min(low, g.towers.reduce((s, t) => s + (t.alive ? t.health.hp : 0), 0)); }
    const bit = low, left = g.towers.length; H.killMobs();
    const t = g.towers[0] ?? null; let out = true; if (t) { const x = t.x + 2, y = t.y; out = g.walkable(x + 3, y, x, y) && !g.walkable(x - 1, y, x, y); }
    return { n, left, hurt: Math.round(hp0 - bit), you: Math.round(y0 - u.health.hp), out };
  });
  check(w.hurt > 0 || w.you > 0, `${map}: bugs get through a ring of ${w.n} towers ${JSON.stringify(w)}`); check(w.out, `${map}: someone standing where a tower goes up can walk out of it`);
  const c = await pg.evaluate(() => { // share of the dry, walkable ground that takes a tower
    const g = window.__game.g, m = g.map; let dry = 0, ok = 0; g.towers = [];
    for (let y = 8; y < m.height; y += 24) for (let x = 8; x < m.width; x += 24) if (g.walkable(x, y)) { dry++; if (!g.spotWhy('dart_monkey', x, y)) ok++; }
    return { pct: Math.round(100 * ok / dry), fort: m.id === 'morro' ? !!g.placementSpot('unsc_autoturret', { x: 2900, y: 1660 }) : null };
  });
  check(c.pct >= 60, `${map}: ${c.pct}% of the dry ground takes a tower (was ${map === 'morro' ? 47 : 39})`); if (c.fort !== null) check(c.fort, 'inside the fort too');
  check(!errs.length, `${map}: no page errors ${errs[0] ?? ''}`); await pg.close();
};
const maps = process.argv[2] ? [process.argv[2]] : ['morro', 'tropical'];
try { for (const m of maps) await run(m); } finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
