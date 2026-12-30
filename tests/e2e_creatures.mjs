// t201: code-sculpted bugs and Vanguard infantry in first person: every type loads as one draw, walks, casts a shadow, swaps to the
// light mesh far away, and dies into chunks. Usage: node tests/e2e_creatures.mjs [morro|tropical] [high|medium|low] [outDir] [part: bugs|troops|far, default all]   (needs dist/)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const map = process.argv[2] ?? 'tropical', q = process.argv[3] ?? 'high', out = process.argv[4] === '-' ? '' : process.argv[4], part = process.argv[5] ?? 'all', on = (p) => part === 'all' || part === p, port = 4700 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 960, height: 540 } }); pg.setDefaultTimeout(100000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, typeof d === 'string' ? d : JSON.stringify(d)); };
pg.on('console', (m) => { if (m.type() === 'error' || /THREE.*(shader|error)/i.test(m.text())) errs.push(m.text().slice(0, 500)); }); pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.unitTiers = {}; window.__d = {}; for (const id of ['odst', 'spartan', 'marine']) { g.deployCd = {}; H.deploy(id, g.hq.x - 120, g.hq.y + 60); const s = g.squads.find((s) => s.data.id === id); if (s) window.__d[id] = s.data; } H.selectSquad(g.squads.length - 1); });
await pg.waitForTimeout(1200); await pg.evaluate(() => document.querySelector('#sp-possess').click()); await pg.waitForFunction(() => window.__possess?.cur); await pg.waitForTimeout(3500);
const BUGS = ['scavenger', 'hunter', 'charger', 'brood', 'ironback', 'warden'], bugs = [...BUGS, 'gargoyle'];
/** put enemies / squads in rows ahead of the camera and hold them there; v = px walked per frame sideways */
const stage = (en, tr, fwd, gap, tier = 0, v = 0) => pg.evaluate(([en, tr, fwd, gap, tier, v]) => {
  const P = window.__possess.cur, g = window.__game.g, me = P.obj, S = g.map.mpp ?? 0.125, f = [-Math.sin(P.yaw), -Math.cos(P.yaw)], r = [-f[1], f[0]];
  g.crowds.step = () => {}; /* they are held in place here, not pushed apart */ for (const e of g.enemies) e.alive = false; g.enemies.length = 0; for (const s of g.squads) for (const u of s.units) if (u !== me) u.alive = false; g.squads = g.squads.filter((s) => s.units.includes(me)); g.units = g.units.filter((u) => u.alive);
  g.unitTier = (id) => (id === 'farmhand' ? 0 : tier); const hold = [], at = (i, n) => [me.x + (f[0] * fwd + r[0] * ((i - (n - 1) / 2) * gap - 0.7)) / S, me.y + (f[1] * fwd + r[1] * ((i - (n - 1) / 2) * gap - 0.7)) / S];
  en.forEach((id, i) => { const e = g.spawnEnemy(id, 5), [x, y] = at(i, en.length); e.maxHp = e.hp = 1e7; e.update = () => {}; e.takeDamage0 = e.takeDamage; e.takeDamage = () => 0; hold.push([e, x, y, Math.atan2(-f[1], -f[0]) + 0.55]); });
  tr.forEach((id, i) => { const [x, y] = at(i, tr.length), s = g.spawnSquad(window.__d[id], { x, y }, false); s.field = true; s.units.forEach((u, j) => { if (j) u.alive = false; else { u.maxHp = u.hp = 1e7; hold.push([u, x, y, Math.atan2(-f[1], -f[0]) + 0.6]); } }); }); g.units = g.units.filter((u) => u.alive);
  P.unitYaw = () => Math.atan2(-f[1], -f[0]) + 0.6; let t = 0; const id = (window.__h = (window.__h ?? 0) + 1), loop = () => { if (window.__h !== id) return; t += v; for (const [o, x, y, a] of hold) if (o.alive) { o.x = x + Math.cos(a) * Math.sin(t / 60) * 8; o.y = y + Math.sin(a) * Math.sin(t / 60) * 8; o.ang = a; o.aim = a; o.stun = 1; } requestAnimationFrame(loop); }; loop(); window.__hold = hold;
}, [en, tr, fwd, gap, tier, v]);
/** a wait, and at least `n` drawn frames of it: a computer without a graphics card draws one in seconds */
const wait = async (ms, n = 3) => { await pg.waitForTimeout(ms); await pg.evaluate((n) => new Promise((f) => { const t = () => (n-- > 0 ? requestAnimationFrame(t) : f()); t(); }), n); };
const shot = async (n) => { if (out) await pg.screenshot({ path: `${out}/cr_${map}_${q}_${n}.png` }); };
const info = () => pg.evaluate(() => { const P = window.__possess.cur, I = P.renderer.info.render, s = (m) => Object.fromEntries([...m].map(([k, v]) => [k, { near: v.parts[0].count, far: v.far?.parts[0].count ?? 0, draws: v.parts.length, tris: v.parts.reduce((a, p) => a + (p.geometry.index ?? p.geometry.attributes.position).count / 3, 0), farTris: v.far ? v.far.parts.reduce((a, p) => a + (p.geometry.index ?? p.geometry.attributes.position).count / 3, 0) : 0, shadow: v.parts[0].castShadow, made: v.parts[0].material.name, depth: !!v.parts[0].customDepthMaterial, ph: v.walk?.getX(0), gait: v.gait?.getX(0) }])); return { calls: I.calls, tris: I.triangles, en: s(P.enemySets), tr: s(P.troopSets)}; });
if (out) await pg.addStyleTag({ content: '#possess-hud,[id^=ps-],[class*=ps-],.pk{opacity:0!important}' }); await pg.evaluate(() => { const P = window.__possess.cur; P.pitch = -0.12; });
if (on('bugs')) {
await stage(BUGS.slice(0, 3), [], 4.2, 2.3, 0, 0); await wait(1500); await shot('bugs1'); let i1 = await info();
await stage(BUGS.slice(3), [], 4.2, 2.3); await wait(1200); await shot('bugs2'); let i2 = await info();
for (const id of BUGS) { const a = i1.en[id]; check(a && a.made === 'creature' && a.draws === 1, `${id} is one sculpted mesh`, a && { tris: a.tris, far: a.farTris }); check(a && a.shadow && a.depth, `${id} casts a walking shadow`); check(a.tris < (q === 'high' ? 11000 : 5200), `${id} triangle budget`, String(a.tris)); }
check(BUGS.slice(3).every((k) => i2.en[k].near === 1), 'the three bugs in front use the near mesh');
await stage(['gargoyle'], [], 3.5, 2); await wait(1200); await shot('gargoyle');
}
if (on('troops')) {
for (const tier of [0, 1, 2]) { await stage([], ['marine', 'odst', 'spartan'], 3.6, 1.6, tier); await pg.waitForFunction((t) => ['marine', 'odst', 'spartan'].every((k) => window.__possess.cur.troopSets.has(`unit_${k}_${t}`)), tier, { timeout: 30000 }).catch(() => {}); await wait(1200); await shot('troops' + tier); }
await pg.waitForFunction(() => Math.abs(window.__possess.cur.troopSets.get('unit_odst_2')?.gait?.getX(0) ?? 0) < 0.05, null, { timeout: 15000 }).catch(() => {}); // they stood somewhere else a moment ago
const t = await info(); check(Object.keys(t.tr).filter((k) => /marine|odst|spartan/.test(k)).length >= 9, 'all nine infantry models built', Object.fromEntries(Object.entries(t.tr).map(([k, v]) => [k, v.tris])));
check(Math.abs(t.tr.unit_odst_2?.gait ?? 1) < 0.05, 'standing soldiers keep their legs still', String(t.tr.unit_odst_2?.gait));
await stage(['ironback'], ['odst'], 3.6, 1.6, 1, 6); await wait(900); const w1 = await info(); await shot('walk1'); await wait(700); const w2 = await info(); await shot('walk2');
check(w2.tr.unit_odst_1.gait > 0.3 && w1.tr.unit_odst_1.ph !== w2.tr.unit_odst_1.ph, 'walking soldiers step', { g: w2.tr.unit_odst_1.gait, a: w1.tr.unit_odst_1.ph, b: w2.tr.unit_odst_1.ph }); check(w1.en.ironback.ph !== w2.en.ironback.ph, 'walking bugs step');
}
if (on('far')) {
await stage(BUGS, ['marine', 'spartan'], 26, 3); await wait(1200); const f = await info(); await shot('far'); if (q === 'high') check(BUGS.every((k) => f.en[k].far === 1 && f.en[k].near === 0) && f.tr.unit_marine_0.far >= 1, 'light meshes beyond 16 m', { far: BUGS.map((k) => f.en[k].far) });
await stage(['charger', 'warden'], [], 4.5, 2.4); await wait(900); const d0 = await pg.evaluate(() => window.__possess.cur.deathParts.stats.parts);
await pg.evaluate(() => { const g = window.__game.g; for (const [e] of window.__hold) { e.hp = 1; e.takeDamage0(g, 1e9, 'explosive', null); } }); await wait(350); await shot('death'); const d1 = await pg.evaluate(() => window.__possess.cur.deathParts.stats.parts); check(d1 > d0, 'killed bugs break into pieces', `${d0} -> ${d1}`);
}
check(errs.filter((e) => !/peerjs/.test(e)).length === 0, 'no page or shader errors', errs.slice(0, 3)); await b.close(); srv.kill(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
