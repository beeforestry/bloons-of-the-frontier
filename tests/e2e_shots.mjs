// t206: what towers throw, in first person. Each tower fires at a line of tough bloons and bugs while the player stands next to it: its shot must be
// drawn (own model or beam), leave the tower's muzzle, and burst.   Usage: node tests/e2e_shots.mjs [low|medium|high] [a|b|all|id,id] [shots dir]   (dist/ or DIST=)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const q = process.argv[2] ?? 'low', which = process.argv[3] ?? 'all', dir = process.argv[4], port = 5600 + Math.floor(Math.random() * 900);
const A = { flame_melon_mortar: 'melon', dart_monkey: 'dart', ninja_monkey: 'shuriken', wizard_monkey: 'magic', solar_pea_fusion: 'pea', star_emperor: 'star', boomerang_monkey: 'boomerang', gatling_cherry_bomber: 'gpea' };
const B = { repeater_gatling: 'seed', frost_wallnut_bastion: 'ice', unsc_flak: 'flak', unsc_autoturret: 'bullet', unsc_tank: 'shell', arcane_obelisk: 'magic', langstrom_beebox: 'bee', glue_slinger: 'acid_vial', super_monkey: 0, unsc_rail: 0, tesla_coil: 0, sniper_monkey: 0 };
const list = Object.entries({ ...A, ...B }).filter(([id]) => which === 'all' || (which === 'a' ? id in A : which === 'b' ? id in B : which.split(',').includes(id)));
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await b.newPage({ viewport: { width: 960, height: 540 } }); pg.setDefaultTimeout(40000);
const { writeFileSync } = await import('node:fs');
// a camera of its own beside the shot (the player's view would be behind the pause menu)
const photo = async (name, kind, blast = 0) => { if (!dir) return; const u = await pg.evaluate(([kind, blast]) => { const P = window.__possess.cur, g = window.__game.g, F = P.shotFx, S = g.map.mpp ?? 0.05, t = window.__t, c = P.camera.clone(); P.gun.visible = false;
    const T = { x: t.x * S, z: t.y * S }, l = F.beams.at(-1), ps = g.projectiles.filter((q) => q.alive && q.o.kind === kind && F.at(q)).map((q) => F.at(q)).sort((a, b) => Math.hypot(a.x - T.x, a.z - T.z) - Math.hypot(b.x - T.x, b.z - T.z)), f = F.puffs[0];
    const m = blast && f ? f : ps.find((q) => Math.hypot(q.x - T.x, q.z - T.z) > 1.6) ?? (l ? { x: l.a.x * 0.7 + l.b.x * 0.3, y: l.a.y * 0.7 + l.b.y * 0.3, z: l.a.z * 0.7 + l.b.z * 0.3 } : { ...T, y: P.camera.position.y }), dx = Math.cos(t.aim), dz = Math.sin(t.aim), d = blast || !kind ? 6 : 3;
    c.fov = 60; c.updateProjectionMatrix(); c.position.set(m.x - dz * d + dx * d * 0.7, m.y + d * 0.12, m.z + dx * d + dz * d * 0.7); c.lookAt(m.x, m.y, m.z); c.updateMatrixWorld(); P.renderer.render(P.scene, c); P.gun.visible = true; return P.renderer.domElement.toDataURL('image/jpeg', 0.9); }, [kind, blast]); writeFileSync(`${dir}/${name}.jpg`, Buffer.from(u.split(',')[1], 'base64')); };
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, JSON.stringify(d)); }; pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
await pg.goto(`http://127.0.0.1:${port}/index.html?map=tropical&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e7, scrap: 1e6 }, true); g.waves.update = () => {};
  // the player's post: a Marksman beside the lane that never fires; the tower under test goes a few metres in front
  const ps = g.paths[0]; let best = null;
  for (let s = 200; s < ps.length - 400; s += 20) { const p = ps.at(s), n = ps.at(s + 10), a = Math.atan2(n.y - p.y, n.x - p.x) + Math.PI / 2;
    for (const k of [1, -1]) { const at = (d, o = 0) => g.grid.worldToCell({ x: p.x + Math.cos(a) * d * k + Math.cos(a + 1.57) * o, y: p.y + Math.sin(a) * d * k + Math.sin(a + 1.57) * o }); const c = at(250, 60), t = at(130); if (c && t && g.canPlace('unsc_tank', t) && g.canPlace('sniper_monkey', c)) best ??= { s, c, t }; } if (best) break; }
  window.__spot = best; const me = g.placeTower('sniper_monkey', best.c); me.hp = 1e9; g.towerSee = me; H.selectTower(g.towers.indexOf(me)); document.querySelector('#sp-possess').click(); });
await pg.waitForFunction(() => window.__possess?.cur?.shotFx);
for (const [id, kind] of list) {
  await pg.evaluate((id) => { const g = window.__game.g, F = window.__possess.cur.shotFx, B = window.__spot; g.paused = false; g.towers = g.towers.filter((t) => t === g.towerSee); for (const e of g.enemies) e.alive = false; g.projectiles.length = 0;
    for (let i = 0; i < 7; i++) for (const k of ['ceramic', 'hunter']) { const e = g.spawnEnemy(k, B.s - 90 + i * 30, 0); e.hp = e.maxHp = 1e7; e.speedK = 0.02; }
    F.beams.length = 0; F.seen = {}; F.bursts = F.blasts = 0; window.__t = g.placeTower(id, B.t); }, id).catch(async (e) => { console.log('setup', e.message.split('\n')[0], await pg.evaluate(() => 0)); });
  await pg.waitForTimeout(1200); // its model
  const aim = () => pg.evaluate(() => { const P = window.__possess.cur, t = window.__t; P.aimAt(t.x, t.y, 2); });
  await aim(); if (!kind) { await pg.evaluate(() => { const g = window.__game.g, F = window.__possess.cur.shotFx, was = F.beam; g.fxTap = []; F.beams.length = 0; window.__bm = null; F.beam = function (...a) { was.apply(this, a); window.__bm = { a: a[0].clone(), col: a[2].toString(16), mode: a[5] ?? 'beam', n: this.beams.length }; this.beams.at(-1).life = this.beams.at(-1).dur = 1; if (!g.towers.at(-1).data.id.includes('beacon')) g.paused = true; F.beam = was; }; }); }
  const r = await pg.waitForFunction((kind) => { const g = window.__game.g, F = window.__possess.cur.shotFx, t = window.__t, S = g.map.mpp ?? 0.05; if (!t) return { none: true };
    if (kind) for (const p of g.projectiles) { const at = F.at(p); if (p.alive && p.o.kind === kind && at && Math.hypot(at.x - t.x * S, at.z - t.y * S) > 1.6) { g.paused = true; return { kinds: Object.keys(F.seen), y: +at.y.toFixed(2) }; } }
    if (!kind && window.__bm) { const l = window.__bm; return { from: +Math.hypot(l.a.x - t.x * S, l.a.z - t.y * S).toFixed(1), up: +l.a.y.toFixed(1), col: l.col, mode: l.mode }; } }, kind, { timeout: 12000 }).then((h) => h.jsonValue(), () => null);
  if (!r) console.log(JSON.stringify(await pg.evaluate(() => { const g = window.__game.g, t = window.__t, F = window.__possess.cur.shotFx; return { hp: t.hp, tier: t.tier, aim: t.aim, shots: t.combat?.shotCount, near: Math.min(...g.enemies.map((e) => Math.hypot(e.x - t.x, e.y - t.y))), shown: F.shown, seen: F.seen, proj: g.projectiles.length }; })));
  check(r && !r.none && (kind || r.from < 2.5), `${id}: ${kind || 'beam'}`, r);
  await photo(id, kind);
  await pg.evaluate(() => { window.__game.g.paused = false; });
  if (id === 'flame_melon_mortar') { const x = await pg.waitForFunction(() => { const c = window.__possess.cur; return c.shotFx.blasts + (c.vfx?.stats.explosions ?? 0) > 0; }, null, { timeout: 15000 }).then(() => true, () => false); check(x, 'the melon explodes'); await pg.evaluate(() => { window.__game.g.paused = true; }); await photo('melon_blast', 'melon', 1); }
}
check(!errs.length, 'no page errors', errs.slice(0, 3)); console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
