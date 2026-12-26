// Towers can stand close to the lanes on every listed map (t144), and the HQ gun reaches bugs mauling the gate (t145).
//   Walks each lane, steps out perpendicular from its edge and records the first spot a dart monkey may stand.
//   The median gap must stay small; El Morro's coarse land grid used to leave a ~85 px dead strip on both sides.
// Usage: npm run build && node tests/e2e_lane_place.mjs [--url http://localhost:4173/]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
let srv = null, base = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pg = await browser.newPage();
await pg.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
try {
  for (const mp of ['morro', 'tropical']) {
    await pg.goto(`${base}index.html?map=${mp}`); await pg.waitForFunction(() => window.__game?.g, null, { timeout: 60000 }); await pg.waitForTimeout(1000);
    const r = await pg.evaluate(() => {
      const g = window.__game.g, id = 'dart_monkey', pw = g.map.pathWidth, gaps = [], onLane = [], atEdge = [];
      for (const P of g.paths) for (let d = 80; d < P.length - 150; d += 40) {
        const a = P.at(d), c = P.at(d + 2), n = Math.hypot(c.x - a.x, c.y - a.y) || 1, nx = -(c.y - a.y) / n, ny = (c.x - a.x) / n;
        for (const s of [1, -1]) {
          onLane.push(!g.spotWhy(id, Math.round(a.x + nx * pw * 0.3 * s), Math.round(a.y + ny * pw * 0.3 * s)));
          for (let o = pw / 2; o < pw / 2 + 120; o += 2) if (!g.spotWhy(id, Math.round(a.x + nx * o * s), Math.round(a.y + ny * o * s))) { gaps.push(o - pw / 2); break; }
        }
      }
      gaps.sort((p, q) => p - q);
      return { n: gaps.length, median: gaps[gaps.length >> 1], onLane: onLane.filter(Boolean).length };
    });
    check(r.n > 100 && r.median <= 20, `${mp}: towers stand within ${r.median} px of the lane edge (median over ${r.n} probes)`);
    check(r.onLane === 0, `${mp}: still no tower on the lane itself`);
  }
  // t145: two scavengers parked at the gate with no tower in range get shot by the HQ gun
  await pg.goto(`${base}index.html?map=morro`); await pg.waitForFunction(() => window.__game?.g, null, { timeout: 60000 }); await pg.waitForTimeout(800);
  const uids = await pg.evaluate(() => { const H = window.__game; H.g.state = 'playing'; H.setSpeed(3); return [H.spawn('scavenger', 1, 0.995), H.spawn('scavenger', 1, 0.995)]; });
  const gone = await pg.waitForFunction((u) => !window.__game.g.enemies.some((e) => u.includes(e.uid) && e.alive), uids, { timeout: 90000, polling: 300 }).then(() => true, () => false);
  const hq = await pg.evaluate(() => [Math.round(window.__game.g.hq.health.hp), window.__game.g.hq.health.max]);
  check(gone, 'the HQ gun kills bugs mauling the gate');
  check(hq[0] >= hq[1] * 0.9, `the HQ barely scratched (${hq[0]}/${hq[1]})`);
  check(errs.length === 0, 'no page errors' + (errs.length ? ': ' + errs[0] : ''));
} finally { await browser.close(); srv?.kill(); }
console.log(`\n${passes} passed, ${fails} failed`); process.exit(fails ? 1 : 0);
