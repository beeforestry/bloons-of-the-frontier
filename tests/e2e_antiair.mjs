// t235: which towers bring a Hive Gargoyle (the one aircraft) down, on both maps. Usage: npm run build && node tests/e2e_antiair.mjs
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5800 + Math.floor(Math.random() * 400);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const YES = ['langstrom_beebox', 'solar_pea_fusion', 'gatling_cherry_bomber', 'star_emperor', 'frost_wallnut_bastion', 'repeater_gatling', 'unsc_autoturret', 'unsc_rail', 'wizard_monkey', 'arcane_obelisk', 'unsc_flak', 'super_monkey', 'sniper_monkey', 'tesla_coil'];
const NO = ['dart_monkey', 'flame_melon_mortar', 'glue_slinger', 'chomper'];
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
try {
  for (const map of ['morro', 'tropical']) {
    console.log(map); const ctx = await br.newContext({ viewport: { width: 1000, height: 640 } });
    await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
    const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
    await pg.goto(`http://127.0.0.1:${port}/?map=${map}&play=1`); await pg.waitForFunction(() => !!window.__game?.g?.map, null, { timeout: 60000 }); await pg.waitForTimeout(1500);
    const r = await pg.evaluate((ids) => {
      const H = window.__game, g = H.g, out = {}, cells = []; g.paused = true;
      const gr = g.grid, free = H.freeCells().map(([c, r]) => ({ c, r, ...gr.cellCenter(c, r) })); let p, at = 0;
      for (let f = 0.1; f < 0.95 && !cells.length; f += 0.04) { // the first stretch of road with room beside it for a tower
        at = g.path.length * f; p = g.path.at(at); cells.length = 0;
        for (const q of free) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < 140 && ids.every((id) => g.spotValid(id, { c: q.c, r: q.r }))) cells.push([d, q.c, q.r]); }
      }
      cells.sort((a, b) => a[0] - b[0]);
      for (const id of ids) {
        g.res.add(9000); g.towers = []; g.projectiles = []; let tw = null;
        for (const [, x, y] of cells) if (H.placeTower(id, x, y)) { tw = g.towers[g.towers.length - 1]; break; } if (!tw) { out[id] = { none: true }; continue; }
        if (tw.fixedAim !== null) tw.fixedAim = Math.atan2(p.y - tw.y, p.x - tw.x);
        const e = g.spawnEnemy('gargoyle', 60, 0, 0); e.maxHp = e.hp = 1e5; g.paused = false;
        for (let i = 0; i < 240; i++) { e.progress = at; e.x = p.x; e.y = p.y; tw.hp = tw.maxHp; g.update(0.05); }
        g.paused = true; out[id] = { dmg: Math.round(1e5 - e.hp) }; e.alive = false; gr.releaseOwner(tw); tw.alive = false; g.update(0);
      }
      return out;
    }, [...YES, ...NO]);
    for (const id of YES) check(r[id].dmg > 0, `${id} hits aircraft ${JSON.stringify(r[id])}`);
    for (const id of NO) check(r[id].dmg === 0, `${id} does not ${JSON.stringify(r[id])}`);
    check(!errs.length, 'no page errors ' + (errs[0] ?? '')); await ctx.close();
  }
} finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
