// t237: everything the lanes send also hunts in survival: wasps circle, spit, dive and sting; each boss reaches you, winds up and uses its powers.
// Usage: npm run build && node tests/e2e_wild.mjs [morro|tropical ...]   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), dist = process.env.DIST ?? path.join(path.dirname(path.dirname(fileURLToPath(import.meta.url))), 'dist'), port = 14000 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', dist], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 600));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(`  ${ok ? '✓' : '✗'} ${m}`); }, maps = process.argv.slice(2).filter((a) => /^(morro|tropical)$/.test(a)); if (!maps.length) maps.push('tropical', 'morro');
for (const map of maps) {
  console.log(map); const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 960, height: 540 } }); pg.setDefaultTimeout(90000); pg.on('pageerror', (e) => check(false, 'page error ' + e.message));
  await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?fpq=low&phys=0`); await pg.click('#menu-survival'); await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-bots', '0'); await pg.click('#ov-solo'); await pg.click('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => { const c = window.__possess?.cur; return c && !c.occl.pending && (window.__game.g.map.id !== 'morro' || c.fort); });
  await pg.evaluate(() => { const T = window.__overrun, g = window.__game.g, ov = T.ov; g.paused = true; T.noSpawn(true); T.noEvents(true); T.killMobs(); window.__sim = (sec, each) => { const u = ov.me.unit, f = u.takeDamage; let slain = 0; u.takeDamage = function (...a) { if (a[a.length - 1]?.slay) { slain = 5000; return 0; } return f.apply(this, a); }; g.paused = false; for (let i = 0; i < sec * 30; i++) { u.health.hp = u.health.max; ov.me.hurtT = 9; slain = 0; const h0 = u.health.hp; g.update(1 / 30); each?.(h0 - u.health.hp + slain); } g.paused = true; u.takeDamage = f; }; window.__at = (m) => { const u = ov.me.unit; ov.spawnPoint = () => ov.landNear({ x: u.x + ov.px(m), y: u.y }); }; });
  const w = await pg.evaluate(() => {
    const ov = window.__overrun.ov, u = ov.me.unit; window.__at(24); const es = [0, 1, 2].map(() => ov.spawnMob('gargoyle', ov.spawnPoint(), 1)), r = { hits: [], low: 99, far: 0, n: 0, air: 0, bad: 0, modes: {} }, h = es[0].ov.alt;
    window.__sim(40, (d) => { if (d > 0.5) r.hits.push(Math.round(d)); for (const e of es) { r.n++; const a = e.ov.alt - window.__possess.cur.ctl.hz * 0; r.low = Math.min(r.low, a); r.modes[ov.wasps.mode(e)] = (r.modes[ov.wasps.mode(e)] ?? 0) + 1; if (![e.x, e.y, e.ov.alt].every(Number.isFinite)) r.bad++; if (Math.hypot(e.x - u.x, e.y - u.y) * ov.S > 26) r.far++; } });
    const e = es[0], hp = e.maxHp; e.takeDamage(window.__game.g, 1e4, 'ballistic', u, { src: u, antiAir: true }); window.__sim(0.1); return { ...r, st: ov.wasps.stats, hp, dead: !e.alive, pts: ov.me.points };
  });
  check(!w.bad && w.st.dives > 5 && w.st.stings > 2 && w.st.spits > 5, `three wasps in 40 s: ${JSON.stringify(w.st)}, time per mode ${JSON.stringify(w.modes)}`);
  check(w.hits.length > 3 && Math.max(...w.hits) < 120, `they hurt, but no single hit is a killer: ${w.hits.slice(0, 14)}`); check(w.far < w.n * 0.35, `they stay on you (${w.far}/${w.n} steps further than 26 m)`); check(w.dead && w.pts > 0, `a wasp has ${w.hp} health and pays`);
  await pg.evaluate(() => { const P = window.__possess.cur, ov = window.__overrun.ov, es = [...ov.mobs].filter((e) => e.data.id === 'gargoyle'), u = ov.me.unit; es.forEach((e, i) => { e.x = u.x + ov.px(5); e.y = u.y + ov.px(i * 2 - 1); e.ov.alt += 0; e.ang = Math.PI * 0.8; }); P.yaw = -Math.PI / 2; P.pitch = 0.15; }); await pg.addStyleTag({ content: '.ps-pause{display:none!important}' }); await pg.waitForTimeout(2500); if (process.env.OUT) await pg.screenshot({ path: path.join(process.env.OUT, `wild-${map}-wasps.png`), timeout: 90000 });
  for (const id of ['bile_titan', 'boss_scarab', 'boss_dreadnought', 'boss_zeppelin', 'boss_leviathan', 'boss_weaver']) {
    const r = await pg.evaluate((id) => {
      const T = window.__overrun, ov = T.ov, g = window.__game.g, u = ov.me.unit; T.killMobs(); window.__sim(0.1); window.__at(24); const used = { 1: 0, 2: 0 }, f = ov.powers.use; ov.powers.use = (e, n) => { if (e.data.id === id) used[n]++; return f.call(ov.powers, e, n); };
      const e = id === 'boss_weaver' ? ov.spawnWeaver(0.5) : ov.spawnWild(id, 0.5), r = { hp: e.maxHp, near: 99, dmg: 0, top: 0, wind: 0, kids: 0 }; let red = 0; window.__sim(35, (d) => { if (ov.powers.warns.length) red++; r.near = Math.min(r.near, Math.hypot(e.x - u.x, e.y - u.y) * ov.S); r.dmg += Math.max(0, d); r.top = Math.max(r.top, d); if (e.ov.windup != null) r.wind++; r.kids = Math.max(r.kids, ov.mobs.size - 1); });
      ov.powers.use = f; const p0 = ov.me.points; e.takeDamage(g, 1e6, 'ballistic', u, { src: u, ap: true, antiAir: true }); window.__sim(0.1); return { ...r, red, near: +r.near.toFixed(1), dmg: Math.round(r.dmg), top: Math.round(r.top), used, dead: !e.alive, pay: ov.me.points - p0, bad: !Number.isFinite(e.x) };
    }, id);
    check(!r.bad && r.hp > 5000 && r.near < 13 && r.dmg > 0 && r.used[1] > 0 && r.dead && r.pay >= 400 && (['boss_zeppelin', 'boss_weaver'].includes(id) || (r.wind > 10 && r.red > 10)), `${id}: ${JSON.stringify(r)}`);
  }
  // t237: a boss's big blow kills a survivor or a tower outright; standing clear of the red ground saves both
  const k = await pg.evaluate(() => {
    const T = window.__overrun, ov = T.ov, g = window.__game.g, u = ov.me.unit, out = {}; ov.me.points = 1e5; T.killMobs(); window.__sim(0.1); const base = { x: u.x, y: u.y };
    const blow = (dist, tower) => { const at = ov.landNear({ x: base.x, y: base.y }); u.x = at.x; u.y = at.y; const e = ov.spawnMob('bile_titan', { x: u.x + ov.px(3), y: u.y }, 1); e.ang = Math.PI; const f = u.takeDamage, seen = []; u.takeDamage = function (...a) { seen.push([a[1], !!a[a.length - 1]?.slay]); return 0; }; let t = null;
      if (tower) { t = g.towers.find((q) => q.alive); if (t) { e.x = t.x + ov.px(3); e.y = t.y; } } if (dist) { u.x = e.x + ov.px(30); }
      ov.powers.use(e, 1); g.paused = false; for (let i = 0; i < 60; i++) { const s = e.x; g.update(1 / 60); } g.paused = true; u.takeDamage = f; e.hp = 0; T.killMobs(); return { hits: seen.filter((q) => q[1]).length, tower: t ? t.alive : null }; };
    out.near = blow(0); out.far = blow(1); u.x = base.x; u.y = base.y;
    for (let a = 0; a < 40 && !g.towers.some((q) => q.alive); a++) ov.place(ov.me, 'dart_monkey', { x: base.x + Math.cos(a) * ov.px(3 + a / 5), y: base.y + Math.sin(a) * ov.px(3 + a / 5) });
    out.t = blow(1, true); return out;
  });
  check(k.near.hits > 0 && k.far.hits === 0 && k.t.tower === false, `the big blow slays what stands in it, tower included, and nothing outside: ${JSON.stringify(k)}`);
  const n = await pg.evaluate(() => { const ov = window.__overrun.ov, f = ov.spawnBoss, r = {}; let c = 0; ov.spawnBoss = () => { c++; return { data: { name: 'x', id: 'bile_titan' } }; }; for (const q of [1, 2, 3, 9]) { c = 0; ov.spawnBosses(q, 0.5); r[q] = c; } ov.spawnBoss = f; return r; });
  check(n[1] === 1 && n[2] === 2 && n[3] === 3 && n[9] === 5, `several bosses at once, five at most: ${JSON.stringify(n)}`);
  if (map === 'morro') { const l = await pg.evaluate(() => { const T = window.__overrun, ov = T.ov; T.killMobs(); window.__at(20); ov.spawnWild('boss_leviathan', 0.5); const P = window.__possess.cur; P.yaw = -Math.PI / 2; P.pitch = 0.1; return true; }); await pg.waitForTimeout(3500); if (l && process.env.OUT) await pg.screenshot({ path: path.join(process.env.OUT, 'wild-leviathan.png'), timeout: 90000 }); }
  const o = await pg.evaluate(() => { const T = window.__overrun, ov = T.ov, seen = []; T.killMobs(); const w = ov.spawnWeaver, x = ov.spawnWild; ov.spawnWeaver = () => seen.push('boss_weaver'); ov.spawnWild = (id) => seen.push(id); for (let i = 0; i < 24; i++) ov.spawnBoss(0.5); ov.spawnWeaver = w; ov.spawnWild = x; return seen; });
  { const k = o.indexOf(o[0], 1); check(k >= 7 && new Set(o.slice(0, k)).size === k && o.slice(0, k).includes('boss_dragon') && o.every((b, i) => b === o[i % k]), `the bosses take turns: ${o.slice(0, k).join(', ')}`); }
  const m = await pg.evaluate(() => { const T = window.__overrun, ov = T.ov, n = {}; T.setTime(330); T.noSpawn(false); T.noEvents(true); const f = ov.spawnMob; ov.spawnMob = (...a) => { n[a[0]] = (n[a[0]] ?? 0) + 1; return f.apply(ov, a); }; window.__at(30); let peak = 0; window.__sim(90, () => { peak = Math.max(peak, [...ov.mobs].filter((e) => e.data.id === 'gargoyle').length); if (ov.mobs.size > 15) T.killMobs(); }); ov.spawnMob = f; return { n, peak }; });
  check(m.n.gargoyle > 3 && m.peak <= 9 && ['scavenger', 'hunter', 'worm_swarm', 'charger'].every((k) => m.n[k]), `the mix halfway: ${JSON.stringify(m)}`);
  await b.close();
}
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
