// t202: Futuristic Beekeeper. His smoke cuts towers' and troops' fire rate by 30 %, refreshes while they stay in it and wears off; the
// clouds draw in 2D and first person. Usage: node tests/e2e_apiarist.mjs [morro|tropical] [high|medium|low] [outDir|-] [part: rules|fp, default both]   (needs dist/, or DIST=)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const map = process.argv[2] ?? 'tropical', q = process.argv[3] ?? 'high', out = !process.argv[4] || process.argv[4] === '-' ? '' : process.argv[4], part = process.argv[5] ?? 'all', port = 4700 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 1100, height: 620 } }); pg.setDefaultTimeout(100000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)); };
pg.on('console', (m) => { if (m.type() === 'error' || /THREE.*(shader|error)/i.test(m.text())) errs.push(m.text().slice(0, 400)); }); pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.deployCd = {}; H.deploy('marine', g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); });
await pg.waitForTimeout(1500);
if (part !== 'rules') {
// ---- first person
await pg.evaluate(() => document.querySelector('#sp-possess')?.click()); await pg.waitForFunction(() => window.__possess?.cur); await pg.waitForTimeout(3000);
if (out) await pg.addStyleTag({ content: '#possess-hud,[id^=ps-],[class*=ps-],.pk{opacity:0!important}' });
await pg.evaluate(() => { const P = window.__possess.cur, g = window.__game.g, me = P.obj, S = g.map.mpp ?? 0.05, f = [-Math.sin(P.yaw), -Math.cos(P.yaw)], r = [-f[1], f[0]]; P.pitch = -0.1; me.maxHp = me.hp = 1e7; window.__e = [[3.6, -0.9, 0.7], [5.2, 1.3, 2.4]].map(([a, s, o]) => { const e = g.spawnEnemy('apiarist', 5); e.maxHp = e.hp = 1e7; e.update = () => {}; e.targetable = false; const x = me.x + (f[0] * a + r[0] * s) / S, y = me.y + (f[1] * a + r[1] * s) / S, an = Math.atan2(-f[1], -f[0]) + o; e.x = x; e.y = y; e.ang = an; setInterval(() => { e.x = x; e.y = y; e.ang = an; e.hitFlash = 0; }, 8); return e; }); });
await pg.waitForTimeout(2200); if (out) await pg.screenshot({ path: `${out}/ap_${map}_${q}_model.png` });
const f = await pg.evaluate(() => { const P = window.__possess.cur, g = window.__game.g, e = window.__e[1]; const trail = P.fumes?.live ?? 0; g.smokeCloud(e.x, e.y, 230, 4.5, 4.5, 0.3); return { set: [...P.enemySets.keys()], trail }; });
await pg.waitForTimeout(1500); if (out) await pg.screenshot({ path: `${out}/ap_${map}_${q}_smoke.png` });
const f2 = await pg.evaluate(() => { const P = window.__possess.cur, me = P.obj, v = P.enemySets.get('apiarist'); return { live: P.fumes.live, parts: v?.parts.length, near: (v?.parts[0].count ?? 0) + (v?.far?.parts[0].count ?? 0), smoked: me.smokedT }; });
check(f.set.includes('apiarist') && f2.parts === 1 && f2.near === 2, 'sculpted model on stage', f2); check(f.trail > 0 && f2.live > f.trail, 'chimney trail and cloud drawn', { trail: f.trail, cloud: f2.live });
await pg.evaluate(() => { const g = window.__game.g; for (const e of window.__e) { e.hp = 1; e.takeDamage(g, 1e9, 'explosive'); } }); await pg.waitForTimeout(400); check(await pg.evaluate(() => window.__e.every((e) => !e.alive)), 'he can be killed');
}
if (part !== 'fp') { // (after the first-person part this reuses the same game)
// ---- rules, stepped by hand
const r = await pg.evaluate(() => {
  const g = window.__game.g, u = g.units[0]; g.paused = true; const e = g.spawnEnemy('apiarist', 300); e.maxHp = e.hp = 1e6; g.smokeClouds.length = 0; u.smokedT = 0; const base = u.rateMul, step = (o, s) => { let n = 0; for (let t = 0; t < s; t += 0.05) { const a = g.smokeClouds.length; e.update(0.05, g); g.tickSmoke(0.05); if (g.smokeClouds.length > a) n++; if (o) { o.x = e.x; o.y = e.y; } } return n; };
  let args = e.update.length; const p0 = e.progress; let made = 0; const orig = g.smokeCloud.bind(g); let info = null; g.smokeCloud = (...a) => { made++; info = a; orig(...a); };
  const run = (s, follow) => { for (let t = 0; t < s; t += 0.05) { e.update.call(e, ...(window.__updArgs ?? [g, 0.05])); g.tickSmoke(0.05); if (follow) { u.x = e.x + 20; u.y = e.y; } } };
  run(12, true); const inSmoke = u.rateMul / base, moved = e.progress - p0, clouds = made; u.x = e.x + 3000; run(0.2); const lingers = u.smokedT > 0; e.fumeT = 99; run(4.6); const after = u.rateMul / base, gone = g.smokeClouds.length;
  g.smokeCloud = orig; e.alive = false; return { args, moved, clouds, info, inSmoke, lingers, after, gone };
});
check(r.moved > 100, 'he walks the lane', String(Math.round(r.moved))); check(r.clouds === 2, 'a cloud every 5.5 s', r); check(Math.abs(r.inSmoke - 0.7) < 0.001, 'troops in the smoke fire 30 % slower', String(r.inSmoke)); check(r.lingers && r.after === 1, 'wears off after they leave');
// ---- a real tower, live shots
const tw = await pg.evaluate(() => {
  const g = window.__game.g; let t = null; for (let y = 40; y < g.map.height && !t; y += 40) for (let x = 40; x < g.map.width && !t; x += 40) { const s = g.placementSpot('dart_monkey', { x, y }); if (s) t = g.placeTower('dart_monkey', s); }
  if (!t) t = g.towers.find((x) => x.combat); if (!t) return null; const m = (s) => { t.smokedT = s ? 5 : 0; t.smokeSlow = 0.3; t.combat.cooldown = 0; const c = t.t.combat; const e = g.spawnEnemy('apiarist', 200); e.x = t.x + 30; e.y = t.y; e.hp = 1e6; t.dropT = 0; t.combat.update(t, g, 0.001); e.alive = false; return t.combat.period * (c.fireRate); };
  return { id: t.data.id, clear: m(false), smoked: m(true) };
});
check(tw && Math.abs(tw.smoked / tw.clear - 1 / 0.7) < 0.01, 'a smoked tower reloads 1/0.7 slower', tw);
// ---- 2D look
await pg.evaluate(() => { const g = window.__game.g; g.enemies.length = 0; g.paused = false; for (let i = 0; i < 3; i++) { const e = g.spawnEnemy('apiarist', 520 + i * 130); e.maxHp = e.hp = 1e6; e.fumeT = 0.6 + i * 0.4; } });
await pg.evaluate(() => { const e = window.__game.g.enemies[1]; window.__game.camFocus(e.x + 40, e.y, 1.7); });
await pg.waitForTimeout(2300); check(await pg.evaluate(() => window.__game.g.smokeClouds.length >= 1), 'clouds in play'); if (out) await pg.screenshot({ path: `${out}/ap_${map}_2d.png` });
}
check(errs.length === 0, 'no page or shader errors', errs.slice(0, 3)); await b.close(); srv.kill(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
