// t169: pad buildings (Supply / Reactor / Barracks) in first person + per-tier accents on the TRELLIS.2-ready towers.
//   Every built pad building has a 3D model at its tier, seated on the first-person ground (not floating, not sunk), that is
//   swapped when the building is built or upgraded (tiers 0 → 1 → 2); a construction grows out of the pad; tower accents
//   (tierFx.ts) appear per tier and every accent animation freezes while the game is paused. Runs on El Morro and Isla de Cabras.
// Usage: npm run build && node tests/e2e_pads3d.mjs [--url http://localhost:4173/] [--no-shots] [--map morro|tropical]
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
const MAPS = argv.includes('--map') ? [argv[argv.indexOf('--map') + 1]] : ['morro', 'tropical'];
const OUT = path.join(ROOT, 'screenshots', 'pads3d'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);

/** Per pad model: key, world-bounds bottom vs the ground under its centre and corners (metres), fx present. */
const padInfo = () => E(() => {
  const P = window.__possess.cur, out = [];
  for (const [b, m] of P.padModels) {
    if (b.isHQ) continue; // the HQ has a model of its own now, and keeps its tier here
    m.root.updateMatrixWorld(true);
    const S = m.root.position.x / b.x, box = new m.root.position.constructor(); void box;
    let minY = Infinity, fb = null; m.root.traverse((o) => { if (o.name === 'pad_foundation') { o.traverse((f) => { if (!f.geometry) return; f.geometry.computeBoundingBox(); fb = Math.min(fb ?? Infinity, f.geometry.boundingBox.clone().applyMatrix4(f.matrixWorld).min.y); }); return; } if (o.parent?.name === 'pad_foundation' || !o.isMesh || !o.geometry || o.name.startsWith('fx_') || o.parent?.name?.startsWith('tierfx')) return; o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); minY = Math.min(minY, bb.min.y); });
    const hs = [[0, 0], [1.5, 1.5], [-1.5, 1.5], [1.5, -1.5], [-1.5, -1.5]].map(([dx, dz]) => P.groundAt(b.x + dx / S, b.y + dz / S));
    out.push({ id: b.data.id, tier: b.tier, key: m.key, has: !!m.model, fx: !!m.fx, sy: +m.body.scale.y.toFixed(2), bottom: +(minY - hs[0]).toFixed(2), lo: +(minY - Math.max(...hs)).toFixed(2), hi: +(minY - Math.min(...hs)).toFixed(2), foot: +((fb ?? minY) - Math.min(...hs)).toFixed(2), x: b.x, y: b.y });
  }
  return out;
});
const fxSig = () => E(() => { const P = window.__possess.cur, a = []; const take = (r) => r.traverse((o) => { if (o.name === 'reactor_ring' || o.name === 'tesla_ring' || o.name === 'depot_beacon' || o.name === 'obelisk_shard' || o.name === 'hq_dish' || o.name === 'hq_gun') a.push(+(o.rotation.z + o.rotation.y).toFixed(4)); });
  for (const m of P.padModels.values()) take(m.root); for (const m of P.towerModels.values()) take(m.root); return a.join(','); });
const look = (x, y, d = 9, side = 1) => E(([x, y, d, side]) => { const P = window.__possess.cur, o = P.obj, S = P.padModels.size ? [...P.padModels].map(([b, m]) => m.root.position.x / b.x)[0] : 0.125;
  o.x = x + (d / S) * 0.75 * side; o.y = y + (d / S) * 0.65; P.aimAt(x, y, P.groundAt(x, y) + 1.4); }, [x, y, d, side]);

try {
  for (const map of MAPS) {
    console.log(`Pad buildings + tier accents in first person (${map})`);
    errs.length = 0;
    await pg.goto(`${base}?map=${map}&diff=medium&fpq=high`); await pg.waitForFunction(() => window.__game, null, { timeout: 30000 }); await pg.waitForTimeout(800);
    await E(() => { const H = window.__game; H.sandbox(); H.addCredits(90000); });
    const pads = await E(() => window.__game.pads());
    check(pads.length >= 3, `${map}: ${pads.length} build pads`);
    const kinds = ['reactor', 'supply', 'barracks'];
    for (let i = 0; i < 3; i++) check(await E(([i, k]) => window.__game.build(i, k), [i, kinds[i]]), `${map}: build ${kinds[i]} on pad ${i}`);
    // a tesla coil, mortar, firebase and depot near the pads for the tier accents
    const placed = await E((pads) => { const H = window.__game, free = H.freeCells(), out = [];
      const gr = H.g.grid;
      const by = free.map(([c, r]) => { const q = gr.cellCenter(c, r); return [c, r, (q.x - pads[0].x) ** 2 + (q.y - pads[0].y) ** 2]; }).filter((a) => a[2] > 60 * 60).sort((a, b) => a[2] - b[2]);
      for (const id of ['tesla_coil', 'flame_melon_mortar', 'unsc_firebase', 'unsc_depot', 'arcane_obelisk']) { for (const [c, r] of by) { if (H.placeTower(id, c, r)) { out.push(id); break; } } }
      return out; }, pads);
    check(placed.length >= 4, `${map}: placed ${placed.join(', ')}`);
    // possess a trooper next to the first pad
    await E(() => { window.__game.g.deployCd = {}; });
    const dep = await E((p) => { const H = window.__game; for (const [dx, dy] of [[0, 90], [90, 0], [-90, 0], [0, -90], [120, 120]]) if (H.deploy('odst', p.x + dx, p.y + dy)) return true; return false; }, pads[0]);
    check(dep, `${map}: deployed a trooper by the pads`);
    await pg.waitForTimeout(1200);
    await E(() => window.__game.selectSquad(window.__game.g.squads.length - 1)); await pg.waitForSelector('#sp-possess', { timeout: 6000 }); await pg.click('#sp-possess');
    check(await until(() => !!window.__possess?.cur?.scene, 40000), `${map}: in first person`);
    await until(() => window.__possess.cur.vm.kind.startsWith('gun_'), 20000); await pg.waitForTimeout(3000);
    await E(() => { const P = window.__possess.cur; if (P.el?.msg) P.el.msg.style.visibility = 'hidden'; });

    // construction grows out of the pad
    await frames(3);
    let info = await padInfo();
    check(info.length === 3 && info.every((p) => p.tier < 0 && p.sy < 1), `${map}: constructions shown growing (${info.map((p) => p.id + '×' + p.sy).join(' ')})`);
    for (const tier of [0, 1, 2]) {
      if (tier === 0) await E(() => window.__game.finishBuilds());
      else { await E(() => { const H = window.__game; H.g.buildings.forEach((b, i) => { if (!b.isHQ) H.upgradeBuilding(i); }); H.finishBuilds(); H.g.towers.forEach((t) => t.upgrade(H.g)); }); }
      await until((tier) => [...window.__possess.cur.padModels.keys()].every((b) => b.isHQ || b.tier === tier), 15000, tier);
      await until(() => [...window.__possess.cur.padModels.values()].every((m) => !!m.model), 15000); await frames(4);
      info = await padInfo();
      check(info.length === 3 && info.every((p) => p.key === p.id + ':' + tier && p.has), `${map}: tier ${tier} models for ${info.map((p) => p.key).join(', ')}`);
      // seated: bottom at the ground under the centre (at most 0.25 m over it; posts and slabs go up to 0.35 m into it), not above the highest corner, and (with its foundation on a
      // slope) reaching down to the lowest corner, so nothing floats or overhangs a drop
      check(info.every((p) => p.bottom < 0.25 && p.bottom > -0.35 && p.lo < 0.12 && p.foot < 0.12), `${map}: tier ${tier} seated on the ground ${JSON.stringify(info.map((p) => [p.id, p.bottom, p.lo, p.foot]))}`);
      check(info.find((p) => p.id === 'reactor').fx && (tier === 0 || info.every((p) => p.fx)), `${map}: tier ${tier} accents present`);
      const tfx = await E(() => [...window.__possess.cur.towerModels].filter(([t]) => ['tesla_coil', 'flame_melon_mortar', 'unsc_firebase', 'unsc_depot', 'arcane_obelisk'].includes(t.data.id)).map(([t, m]) => t.data.id + ':' + t.tier + (m.fx ? '+fx' : '')));
      if (tier) check(tfx.length >= 4 && tfx.every((s) => s.endsWith('+fx')), `${map}: tower accents at tier ${tier}: ${tfx.join(' ')}`);
      for (const p of info) for (const side of [1, -1]) { await look(p.x, p.y, p.id === 'reactor' ? 10 : 9, side); await frames(3); await pg.waitForTimeout(400); await shot(`${map}_${p.id}_t${tier}${side < 0 ? '_b' : ''}`); }
      if (tier === 2) { const tw = await E(() => window.__game.g.towers.filter((t) => t.data.id === 'tesla_coil' || t.data.id === 'unsc_firebase').map((t) => ({ x: t.x, y: t.y, id: t.data.id }))); for (const t of tw) { await look(t.x, t.y, 6, -1); await frames(3); await pg.waitForTimeout(400); await shot(`${map}_${t.id}_t2`); } }
    }
    // accents animate, and freeze while paused
    const a0 = await fxSig(); await frames(6); await pg.waitForTimeout(300); const a1 = await fxSig();
    check(a0 && a0 !== a1, `${map}: accents animate`);
    await E(() => { window.__game.g.paused = true; }); await frames(3); const p0 = await fxSig(); await frames(8); await pg.waitForTimeout(400); const p1 = await fxSig();
    check(p0 === p1, `${map}: accents frozen while paused`);
    await E(() => { window.__game.g.paused = false; });
    // demolishing a pad building removes its model
    await E(() => { const g = window.__game.g, b = g.buildings.find((x) => x.data.id === 'supply'); g.demolish(b); });
    check(await until(() => ![...window.__possess.cur.padModels.keys()].some((b) => b.data.id === 'supply'), 6000), `${map}: demolished building leaves the pad empty in 3D`);
    const bad = errs.filter((e) => !/favicon|WebGL|GPU stall|swiftshader/i.test(e));
    check(!bad.length, `${map}: no page errors ${bad.slice(0, 3).join(' | ')}`);
  }
} catch (e) { fails++; console.log('  ✗ threw', e); }
await browser.close(); srv?.kill();
console.log(`${passes} passed, ${fails} failed`);
process.exit(fails ? 1 : 0);
