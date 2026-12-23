// t204: sculpted towers. In first person every one draws its sculpted model at all three tiers, aims, and stands on the ground.
// Usage: node tests/e2e_towers.mjs [morro|tropical] [high|medium|low] [outDir|-] [tiers, e.g. 0,1]   (needs dist/, or DIST=)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const map = process.argv[2] ?? 'tropical', q = process.argv[3] ?? 'high', out = !process.argv[4] || process.argv[4] === '-' ? '' : process.argv[4], port = 4700 + Math.floor(Math.random() * 900);
const IDS = ['ninja_monkey', 'wizard_monkey', 'super_monkey', 'boomerang_monkey', 'repeater_gatling', 'gatling_cherry_bomber', 'solar_pea_fusion', 'star_emperor', 'frost_wallnut_bastion', 'hypno_shroom', 'chomper'];
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1100, height: 520 } }); pg.setDefaultTimeout(100000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)); };
pg.on('console', (m) => { if (m.type() === 'error' || /THREE.*(shader|error|NaN)/i.test(m.text())) errs.push(m.text().slice(0, 300)); }); pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
// one real tower of each kind, placed wherever the map allows
const placed = await pg.evaluate((IDS) => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e8, scrap: 1e6 }, true); g.deployCd = {}; H.deploy('marine', g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); const out = {}; window.__t = {};
  for (const id of IDS) for (let i = 0; i < 1500 && !out[id]; i++) { const a = i * 2.4, r = 60 + i * 1.1, c = g.grid.worldToCell({ x: g.hq.x + Math.cos(a) * r, y: g.hq.y + Math.sin(a) * r }); if (!c) continue; const t = g.placeTower(id, c); if (t) { out[id] = 1; window.__t[id] = t; } } return Object.keys(out).length; }, IDS);
check(placed === IDS.length, 'all placed', `${placed}/${IDS.length}`);
await pg.waitForTimeout(800); await pg.evaluate(() => document.querySelector('#sp-possess')?.click()); await pg.waitForFunction(() => window.__possess?.cur); await pg.waitForTimeout(2500);
if (out) await pg.addStyleTag({ content: '#possess-hud,[id^=ps-],[class*=ps-],.pk{opacity:0!important}' });
const frames = (n) => pg.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
for (const t of (process.argv[5] ?? '0,1,2').split(',').map(Number)) for (let row = 0; row < 2; row++) {
  await pg.evaluate(([IDS, t, row]) => { const P = window.__possess.cur, g = window.__game.g, me = P.obj, S = g.map.mpp ?? 0.05, f = [-Math.sin(P.yaw), -Math.cos(P.yaw)], r = [-f[1], f[0]]; P.pitch = -0.09; me.maxHp = me.hp = 1e7; const l = row ? IDS.slice(6) : IDS.slice(0, 6);
    for (const id of IDS) { const T = window.__t[id], i = l.indexOf(id); T.tier = t; T.update = () => {}; const a = i < 0 ? -40 : 6.2, s = i < 0 ? 0 : (i - (l.length - 1) / 2) * 2.35; T.x = me.x + (f[0] * a + r[0] * s) / S; T.y = me.y + (f[1] * a + r[1] * s) / S; T.aim = Math.atan2(-f[1], -f[0]) + 0.45; } }, [IDS, t, row]);
  await frames(5); if (out) await pg.screenshot({ path: `${out}/tw_${map}_${q}_${t}_${row}.png` });
  if (row) continue;
  const r = await pg.evaluate((IDS) => { const P = window.__possess.cur, o = {}; for (const id of IDS) { const T = window.__t[id], m = P.towerModels.get(T); let tris = 0, nan = false, n = 0; m?.root.traverse((x) => { if (x.name === 'sculpt') { n++; tris += x.geometry.index.count / 3; nan ||= !Number.isFinite(x.geometry.boundingSphere.radius); } }); o[id] = { key: m?.root.userData.tower3d, n, tris, nan, aim: Math.abs(m.head.rotation.y + T.aim) < 1e-6 }; } return o; }, IDS);
  for (const id of IDS) check(r[id].key === `${id}:${t}` && r[id].n > 0 && !r[id].nan && r[id].aim && r[id].tris < 22000, `${id} tier ${t + 1}`, r[id]);
}
check(!errs.length, 'no page errors', errs.slice(0, 4)); console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
