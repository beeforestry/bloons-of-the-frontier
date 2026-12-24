// t200: first-person graphics pass. Own weapon models (carbine / marksman / heavy) in every quality, red dot on the crosshair when
// aiming, wide sun shadows on desktop only, thick lit grass on high, no brick on the El Morro glacis but brick kept on the gun decks.
// Usage: node tests/e2e_graphics.mjs [--dist dist] [--map morro|tropical] [--q high|medium|low] [--phone] [--shot DIR]
import { spawn } from 'node:child_process'; import { createRequire } from 'node:module'; const { chromium } = createRequire(import.meta.url)('playwright');
const A = process.argv, arg = (n, d) => { const i = A.indexOf('--' + n); return i > 0 ? A[i + 1] : d; }, phone = A.includes('--phone');
const map = arg('map', 'morro'), q = arg('q', 'medium'), shot = arg('shot', ''), port = 6300 + (process.pid % 500); let bad = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) bad++; };
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', arg('dist', 'dist')], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await (await b.newContext(phone ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 960, height: 540 } })).newPage(); pg.setDefaultTimeout(100000);
const errs = []; pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error' && /shader|program|far shadows/i.test(m.text())) errs.push(m.text().slice(0, 300)); });
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
const enter = async (id) => {
  await pg.evaluate((u) => { const H = window.__game, g = H.g; g.money = 9e4; g.gold = 9e4; g.deployCd = {}; H.deploy(u, g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); }, id);
  await pg.waitForTimeout(800); await pg.evaluate(() => document.querySelector('#sp-possess').click());
  await pg.waitForFunction((m) => window.__possess?.cur?.vm.kind.startsWith('own_') && (m !== 'morro' || window.__possess.cur.fort?.t93), map); await pg.waitForTimeout(3500);
};
await enter('marine');
const r = await pg.evaluate(() => { const P = window.__possess.cur; let tris = 0; P.sightGrp.traverse((o) => { if (o.geometry) tris += o.geometry.attributes.position.count / 3; });
  const t = P.fort?.t93, at = (x, y) => t ? t.fl[Math.round((y - 642) / 4) * 540 + Math.round((x - 1682) / 4)] : -1;
  return { kind: P.vm.kind, tris, parts: P.sightGrp.children.length, far: P.farSh?.stats.draws ?? -1, grass: P.grass?.mesh.count ?? 0, lawn: [at(1700, 1500), at(1720, 1560)], deck: [at(2200, 1200), at(2300, 1200), at(2150, 1900)], sam: P.samplerAudit() }; });
console.log(JSON.stringify(r));
ok(r.kind === 'own_carbine', `marine carries the carbine (${r.kind})`); ok(r.tris < 31000 && r.parts <= 10, `weapon stays light: ${r.tris} triangles, ${r.parts} draws`);
if (q === 'low' || phone) ok(r.far <= 0, 'no wide shadow map on low / phones'); else ok(r.far > 0, `wide shadow map drawn (${r.far})`);
if (q === 'high') { // stand on the lawn and let it grow
  if (map === 'morro') await pg.evaluate(() => { const P = window.__possess.cur; P.obj.x = 1800; P.obj.y = 1700; });
  const n = await pg.waitForFunction((m) => { const c = window.__possess.cur.grass?.mesh.count ?? 0; return c > (m === 'morro' ? 6000 : 1200) && c; }, map, { timeout: 40000 }).then((h) => h.jsonValue(), () => 0); ok(n > 0, `thick grass (${n} tufts)`);
}
if (map === 'morro') { ok(r.lawn.every((v) => v !== 2), 'glacis is lawn, not brick'); ok(r.deck.every((v) => v === 2), 'gun decks keep their brick'); }
ok(r.sam.max <= 16 && r.sam.errors === 0, `texture units ${r.sam.max} of 16`);
if (shot) await pg.screenshot({ path: `${shot}/v_${map}_${q}${phone ? '_phone' : ''}.png` });
await pg.evaluate(() => window.__possess.cur.setAds(true)); await pg.waitForFunction(() => window.__possess.cur.adsK === 1 && !(window.__possess.cur.raiseK > 0)); await pg.waitForTimeout(1500);
// the glass sight's reticle: its uv is metres from the aiming point, so the point with uv 0 has to sit on the crosshair
const dot = await pg.evaluate(() => { const P = window.__possess.cur; let o = null; P.sightGrp.traverse((x) => { if (x.name === 'fpgun_holo') o = x; }); if (!o) return [999, 999]; const p = o.geometry.attributes.position, uv = o.geometry.attributes.uv, V = P.camera.position.constructor; 
  const s = [0, 0, 0, 0, 0], n = p.count; for (let i = 0; i < n; i++) { const u = uv.getX(i), v = uv.getY(i); s[0] += p.getX(i); s[1] += p.getY(i); s[2] += p.getZ(i); s[3] += u; s[4] += v; } const m = s.map((x) => x / n); let su = 0, sv = 0; const ax = [0, 0, 0], ay = [0, 0, 0];
  for (let i = 0; i < n; i++) { const u = uv.getX(i) - m[3], v = uv.getY(i) - m[4], d = [p.getX(i) - m[0], p.getY(i) - m[1], p.getZ(i) - m[2]]; su += u * u; sv += v * v; for (let k = 0; k < 3; k++) { ax[k] += u * d[k]; ay[k] += v * d[k]; } }
  const c = new V(...[0, 1, 2].map((k) => m[k] - m[3] * ax[k] / su - m[4] * ay[k] / sv)); o.updateWorldMatrix(true, false); c.applyMatrix4(o.matrixWorld).project(P.camera); return [c.x * innerWidth / 2, c.y * innerHeight / 2]; });
ok(Math.hypot(...dot) < 14, `reticle on the crosshair (${dot.map((v) => v.toFixed(1))} px off)`);
if (shot) await pg.screenshot({ path: `${shot}/v_${map}_${q}${phone ? '_phone' : ''}_ads.png` });
// the other classes: put their weapon in your hands the way a survival class does
for (const [w, kind] of [['sniper_monkey', 'own_marksman'], ['spartan', 'own_heavy']]) {
  await pg.evaluate((id) => { const P = window.__possess.cur; P.setAds(false); Object.defineProperty(P, 'kit', { configurable: true, get: () => ({ weapon: id }) }); void P.loadViewmodel(); }, w);
  const got = await pg.waitForFunction((k) => window.__possess.cur.vm.kind === k, kind, { timeout: 40000 }).then(() => true, () => false); ok(got, `${w} -> ${kind}`);
  await pg.waitForTimeout(1500); if (shot) await pg.screenshot({ path: `${shot}/v_${map}_${q}${phone ? '_phone' : ''}_${kind}.png` });
}
ok(!errs.length, 'no page or shader errors ' + errs.slice(0, 2).join(' | '));
await b.close(); srv.kill(); console.log(bad ? `${bad} failed` : 'all ok'); process.exit(bad ? 1 : 0);
