// t209: no invisible walls: from where you start you can get on foot to every deck, yard, moat and lawn of El Morro (you may jump down
// anything), and nothing but a gate, a wall or a building stops you. Floods the fort with the game's own walking rules.
// Usage: npm run build && node tests/e2e_reach.mjs [td|hive|cabras ...]   (DIST=dir to test another build)
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 9100 + Math.floor(Math.random() * 600);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 600));
let pass = 0, fail = 0;
// map px (0.125 m) of places people asked about or that used to be cut off
const SPOTS = { 'north deck': [2460, 1500], 'over the sally port': [2460, 1610], 'south deck': [2460, 1700], 'main plaza': [2600, 1600], 'lower bastion yard': [2386, 2022], 'east strip': [2960, 1900], 'moat side': [3200, 1700], 'the lawn': [3450, 1800], 'the bridge': [2160, 1610], 'moat north of the bridge': [2180, 1550], 'moat south of the bridge': [2070, 1660], 'lawn by the gate': [2260, 1690], 'the walk over the gate': [2350, 1610] };
async function run(mode) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 320, height: 200 } }), out = [], errs = []; pg.setDefaultTimeout(60000); pg.on('pageerror', (e) => errs.push(e.message)); const check = (ok, m) => { ok ? pass++ : fail++; out.push(`  ${ok ? '✓' : '✗'} ${m}`); };
  try {
    await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); const map = mode === 'cabras' ? 'tropical' : 'morro';
    if (mode === 'hive') { await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`); await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await startOld(pg, 'hive'); await pg.click('.ov-pick[data-cls="marine"]'); }
    else { await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=low&phys=0`); await pg.waitForFunction(() => window.__game); await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox?.(3, 400); g.waves.update = () => {}; g.res.load({ credits: 1e7, scrap: 1e6 }, true); H.deploy('marine', g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); }); await pg.waitForTimeout(700); await pg.evaluate(() => document.querySelector('#sp-possess').click()); }
    await pg.waitForFunction((m) => { const c = window.__possess?.cur; return c && (m !== 'morro' || c.fort) && c.occl && !c.occl.pending; }, map); await pg.waitForTimeout(1000);
    const r = await pg.evaluate(([mode, SPOTS]) => {
      const P = window.__possess.cur, g = P.g, o = P.obj, m = g.map, mpp = m.mpp ?? 0.05, morro = m.id === 'morro'; g.paused = true; window.requestAnimationFrame = () => 0; P.occl.pump(1e5);
      const c = (morro ? 0.75 : 1) / mpp, W = Math.floor(m.width / c), HH = Math.floor(m.height / c), N = W * HH, seen = new Uint8Array(N * 2), at = (i, j) => [(i + 0.5) * c, (j + 0.5) * c], BOX = morro ? [1850, 800, 3560, 2500] : [0, 0, 1e9, 1e9];
      // the vault over the sally port: two levels on the same spot
      const R = morro ? { x0: 2324, y0: 1591, x1: 2488, y1: 1629 } : null, inR = (x, y) => !!R && x > R.x0 && x < R.x1 && y > R.y0 && y < R.y1, lvl = (x, y, up) => { if (!R) return; if (inR(x, y)) P.level(up ? 2460 : 2300, up ? 1580 : 1610); else P.level(x, y); };
      const s = [Math.floor(o.x / c), Math.floor(o.y / c)], q = [s[1] * W + s[0]], T = performance.now(); seen[q[0]] = 1; let blocked = {};
      for (let n = 0; n < q.length; n++) { if (performance.now() - T > 50000) return { late: true, n };
        const k = q[n], kk = k % N, i = kk % W, j = (kk / W) | 0, [x0, y0] = at(i, j); lvl(x0, y0, k >= N);
        for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = i + a, v = j + b; if (u < 0 || v < 0 || u >= W || v >= HH) continue; const [x1, y1] = at(u, v); if (x1 < BOX[0] || y1 < BOX[1] || x1 > BOX[2] || y1 > BOX[3]) continue; const t = v * W + u + (inR(x1, y1) && P.standAt(x1, y1, true) > 39 ? N : 0); if (seen[t]) continue; if (g.walkable(x1, y1, x0, y0) && !P.footBlocked(x0, y0, x1, y1)) { seen[t] = 1; q.push(t); } else if (!g.isWaterAt(x1, y1)) { const V = P.v2.constructor, h0 = P.standAt(x0, y0), L = Math.hypot(x1 - x0, y1 - y0), why = !g.walkable(x1, y1, x0, y0) ? 'solid' : g.overrun?.gateBlocks?.(x0, y0, x1, y1) ? 'gate' : P.standAt(x1, y1) - h0 > -0.6 || Math.max(P.standAt((x0 + x1) / 2, (y0 + y1) / 2), P.standAt((3 * x0 + x1) / 4, (3 * y0 + y1) / 4)) > h0 + 0.3 || [0.9, 1.35].some((up) => P.occl.hit(new V(x0 * mpp, h0 + up, y0 * mpp), new V((x1 - x0) / L, 0, (y1 - y0) / L), 1.85)) || P.bump?.hit(new V(x0 * mpp, h0 + 0.5, y0 * mpp), new V((x1 - x0) / L, 0, (y1 - y0) / L), 1.4) ? 'wall' : 'drop'; blocked[why] = (blocked[why] ?? 0) + 1; } } }
      const S = (k) => seen[k] | seen[k + N], spot = {}; for (const [k, [x, y]] of Object.entries(SPOTS)) { let ok = false; for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) ok ||= !!S((Math.floor(y / c) + b) * W + Math.floor(x / c) + a); spot[k] = ok; }
      // land that can be stood on but not reached, in patches
      const land = (k) => { const [x, y] = at(k % W, (k / W) | 0); return x > BOX[0] && y > BOX[1] && x < BOX[2] && y < BOX[3] && x > 40 && y > 40 && x < m.width - 40 && y < m.height - 40 && !g.isWaterAt(x, y) && g.walkable(x, y); }, done = new Uint8Array(N), miss = []; let all = 0, got = 0;
      for (let k = 0; k < N; k++) if (land(k)) { all++; if (S(k)) got++; else if (!done[k]) { const p = [k]; done[k] = 1; for (let n = 0; n < p.length; n++) for (const d of [1, -1, W, -W]) { const t = p[n] + d; if (t >= 0 && t < N && !done[t] && land(t) && !S(t)) { done[t] = 1; p.push(t); } } const m2 = p.length * (c * mpp) ** 2; if (m2 > 12) miss.push([Math.round(m2), ...at(k % W, (k / W) | 0).map(Math.round)]); } }
      return { all, got, spot, miss: miss.sort((a, b) => b[0] - a[0]).slice(0, 6), blocked, ms: Math.round(performance.now() - T) };
    }, [mode, mode === 'cabras' ? {} : SPOTS]);
    check(!r.late, `flooded in ${r.ms} ms`); if (!r.late) { check(r.got / r.all > 0.965, /* t229: the inside of the lighthouse is no longer ground you can reach */ `${(100 * r.got / r.all).toFixed(1)}% of the ground is reachable; stopped by ${JSON.stringify(r.blocked)}; largest leftovers [m², x, y] ${JSON.stringify(r.miss)}`); check(!r.blocked.drop, `no drop stops you (${r.blocked.drop ?? 0})`); for (const [k, ok] of Object.entries(r.spot)) check(ok, k); }
  } catch (e) { check(false, 'crashed: ' + (e.stack ?? e)); }
  check(!errs.length, 'no page errors' + (errs.length ? ': ' + errs[0] : '')); await b.close(); console.log(`— ${mode}\n${out.join('\n')}`);
}
const q = process.argv.slice(2).filter((a) => ['td', 'hive', 'cabras'].includes(a)); if (!q.length) q.push('td', 'hive', 'cabras');
await Promise.all([0, 1].map(async () => { while (q.length) await run(q.shift()); })); srv.kill(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
