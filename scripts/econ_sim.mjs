// Economy bench: plays whole tower-defense matches headless with tests/balance_bot.js and tracks where every credit comes from.
//   node scripts/econ_sim.mjs <map> <diff> <farms: 0 = none, n = keeps up to n farms, all upgraded> [--dist dir] [--waves n]
// Prints one JSON line per match (also appended to --out).
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { readFileSync, appendFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const A = process.argv.slice(2), opt = (k, d) => (A.includes(k) ? A[A.indexOf(k) + 1] : d), [map, diff, farms] = A, dist = opt('--dist', 'dist'), port = 7000 + Math.floor(Math.random() * 2000);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
const b = await chromium.launch(), pg = await b.newPage({ viewport: { width: 500, height: 340 } }); await pg.addInitScript(() => { localStorage.setItem('bof.tutorialDone', '1'); });
await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=${diff}`); await pg.waitForFunction(() => window.__game); await pg.evaluate(() => { window.requestAnimationFrame = () => 0; });
await pg.evaluate(readFileSync(new URL('../tests/balance_bot.js', import.meta.url), 'utf8'));
const total = Math.min(+opt('--waves', 999), await pg.evaluate(() => window.__game.diff().total));
await pg.evaluate((max) => {
  const H = window.__game, g = H.g, ids = ['unsc_depot', 'money_monkey', 'banana_drop'], E = (window.__econ = { farm: 0, wave: 0, all: 0 });
  const add = g.res.add.bind(g.res); g.res.add = (n, t) => { const c = g.res.credits, r = add(n, t); E.all += g.res.credits - c; return r; };
  const end = g.onWaveEnd.bind(g); g.onWaveEnd = () => { const a = E.all, s = g.stats.supplyIncome; end(); E.farm += E.all - a - (g.stats.supplyIncome - s); };
  g.bus.on?.('toast', (e) => { const m = /cleared! \+(\d+)(?:.*?early! \+(\d+))?/.exec(e.text ?? ''); if (m) E.wave += +m[1] + +(m[2] ?? 0); });
  let i = 0; const spots = []; for (let r = 0; r < g.grid.rows; r += 2) for (let c = 0; c < g.grid.cols; c += 2) if (g.grid.isFree(c, r)) spots.push(g.grid.cellCenter(c, r));
  spots.sort((p, q) => Math.hypot(p.x - g.hq.x, p.y - g.hq.y) - Math.hypot(q.x - g.hq.x, q.y - g.hq.y));
  window.__farm = () => { // farm first once six towers stand; whatever is left goes to the bot
    if (!max || g.towers.filter((t) => !t.t.farm).length < 6) return;
    for (let k = 0; k < 40; k++) {
      const F = g.towers.filter((t) => t.t.farm), up = F.filter((t) => t.nextTier).sort((p, q) => p.nextTier.cost - q.nextTier.cost)[0];
      if (up && g.res.credits >= up.nextTier.cost + 100) { up.upgrade(g, 0); continue; }
      const id = ids[i % 3]; if (F.length >= max || (up && F.length % 3 === 0 && F.length) || g.res.credits < H.towerCost(id) + 100) break;
      let ok = false; for (const p of spots) { const s = g.placementSpot(id, p); if (s && g.placeTower(id, s)) { ok = true; break; } } i++; if (!ok && i > 200) break;
    }
  };
}, +farms);
const curve = []; let last; const T0 = Date.now();
while (Date.now() - T0 < 400000) {
  last = await pg.evaluate(() => { window.__farm(); const r = window.__bot.runWave(), g = window.__game.g, E = window.__econ, pk = Object.values(g.stats.pickups).reduce((a, n) => a + n, 0);
    return { ...r, st: g.state, w: g.waves.index, cash: Math.floor(g.res.credits), all: Math.round(E.all), farm: Math.round(E.farm + pk), wave: E.wave, supply: Math.round(g.stats.supplyIncome), nf: g.towers.filter((t) => t.t.farm).length, sec: r.t }; });
  if (!last.started) break; curve.push([last.w, last.all, last.farm, last.wave, last.supply, last.cash, last.nf, last.towers, last.sec, last.hq]);
  if (last.st !== 'playing' || last.w >= total) break;
}
const at = [5, 10, 15, 20, 30, 40, 50, 60, 80, 100].map((n) => curve.find((c) => c[0] === n)).filter(Boolean);
const row = { map, diff, farms: +farms, won: last.st === 'won', state: last.st, reached: last.w, ms: Date.now() - T0, 'w,earned,farm+crates,waves,supply,cash,farms,towers,sec,hq': at, end: curve.at(-1) };
console.log(JSON.stringify(row)); if (opt('--out')) appendFileSync(opt('--out'), JSON.stringify(row) + '\n'); await b.close(); srv.kill();
