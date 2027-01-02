// t293: the battleship's Sunfall Nuke, played for real: place the ship, buy the nuke, step into it, launch it with the key, and watch.
// Usage: npm run build && node tests/e2e_nuke.mjs [high|low|map] [--no-shots]   (DIST=dir another build, OUT=dir for the pictures, MAP, TIME=day|night)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process'; import { mkdirSync, writeFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), SHOTS = !argv.includes('--no-shots'), OUT = process.env.OUT ?? path.join(ROOT, 'screenshots', 'nuke'); mkdirSync(OUT, { recursive: true });
const port = 14000 + Math.floor(Math.random() * 900), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' }); process.on('exit', () => srv.kill()); await new Promise((r) => setTimeout(r, 700)); let fails = 0, passes = 0;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), check = (ok, t) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`); if (ok) passes++; else fails++; };
const MAP = process.env.MAP ?? 'tropical', TIME = process.env.TIME ?? 'day';
/** A match with a battleship that owns the nuke, and something to throw it at. */
async function open(query) {
  const pg = await (await browser.newContext({ viewport: { width: +(process.env.W ?? 960), height: Math.round(+(process.env.W ?? 960) * 9 / 16) } })).newPage(), errs = [], got = []; pg.setDefaultTimeout(60000); pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error' || /shader|nuke\]/i.test(m.text())) errs.push(m.text()); }); pg.on('request', (q) => { const u = /nuke\w*\.webp|fx_mushroom\w*\.webp/.exec(q.url()); if (u) got.push(u[0]); });
  await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/?${query}&time=${TIME}`); await pg.waitForSelector('#menu-defense:not([disabled])'); await pg.click('#menu-defense'); await pg.click(`#maps [data-map=${MAP}]`); await pg.waitForFunction(() => window.__game?.freeCells);
  const r = await pg.evaluate(() => {
    const T = window.__game, g = T.g, p = g.paths[0]; T.addCredits(1e9); g.res.load({ credits: 1e9, scrap: 1e7 }, true); const m = p.at(p.length * 0.55); let best = null;
    for (let y = 60; y < g.map.height; y += 24) for (let x = 60; x < g.map.width; x += 24) { if (!g.spotOk('unsc_destroyer', x, y)) continue; const d = Math.abs(Math.hypot(x - m.x, y - m.y) - 1500); if (!best || d < best.d) best = { d, x, y }; }
    const t = best && g.placeTower('unsc_destroyer', best); if (!t) return null; for (let k = 0; k < 3; k++) t.upgrade(g, 1);
    t.health.max *= 1e3; t.health.hp = t.health.max; t.abilityCd = 0; const e = (window.__e = g.spawnEnemy('bile_titan', p.length * 0.55, 0, 0) ?? g.enemies[g.enemies.length - 1]); window.__t = t; T.selectTower(g.towers.indexOf(t)); return { nuke: t.t.combat?.nuke, ab: t.ability, e: !!e, far: Math.hypot(e.x - t.x, e.y - t.y) / 8 };
  });
  return { pg, errs, got, r };
}
const snap = async (pg, name) => { const u = await pg.evaluate(() => window.__c.renderer.domElement.toDataURL('image/png')); if (SHOTS) writeFileSync(`${OUT}/${name}.png`, Buffer.from(u.split(',')[1], 'base64')); };
/** In first person, the frame and the match moved on by hand. */
async function launch(q) {
  const o = await open(q), { pg } = o; check(o.r?.nuke > 0 && o.r.ab === 'nuke', `a battleship with the nuke ${JSON.stringify(o.r)}`); await pg.keyboard.press('e'); await pg.waitForFunction(() => { const c = window.__possess?.cur; return c && c.worldReady && c.curtainDone; });
  await pg.evaluate(async () => { const c = (window.__c = window.__possess.cur), g = window.__game.g, up = g.update.bind(g); c.loop = () => {}; cancelAnimationFrame(c.raf); g.update = () => {}; document.querySelectorAll('#possess-root > :not(canvas)').forEach((e) => (e.style.display = 'none'));
    const e = window.__e, t = window.__t; window.__go = (s, draw = true) => { const n = Math.max(1, Math.round(s * 30)); for (let i = 0; i < n; i++) { if (e.alive) { e.hp = e.maxHp; } up(1 / 30); const d = Math.atan2(e.y - t.y, e.x - t.x); c.yaw = -d - Math.PI / 2; c.pitch = window.__pitch ?? 0.1; c.last0 = performance.now() - 33; if (i === n - 1 && draw) c.frame(performance.now()); else { c.tick(1 / 30); c.spray?.update(1 / 30, c.camera, 720); } } };
    window.__sun = () => ({ i: c.sun.intensity, r: c.sun.color.r, b: c.sun.color.b, h: c.hemi3?.intensity }); window.__go(0.2); });
  return o;
}
const look = (pg, s) => pg.evaluate((s) => { if (s) window.__go(s); const c = window.__c, K = c.calls3d, n = K?.nuke, r = c.renderer.info.render; return n ? { t: +n.t.toFixed(2), f: +n.info.frame.toFixed(1), light: +n.info.light.toFixed(2), hit: +n.info.hit.toFixed(2), cloud: n.cloud.visible, strikes: window.__game.g.strikes.length, live: c.vfx.live, calls: r.calls, own: !!c.glareNow?.dir } : { none: true, calls: r.calls, strikes: window.__game.g.strikes.length }; }, s);
/** How much of the picture the cloud changes: the same moment with it and without it. */
const shows = (pg) => pg.evaluate(() => { const c = window.__c, m = c.calls3d.nuke.cloud, r = c.renderer, cv = document.createElement('canvas'), W = (cv.width = 96), H = (cv.height = 54), x = cv.getContext('2d', { willReadFrequently: true }), fr = (on) => { m.scale.setScalar(1); m.visible = on; r.setRenderTarget(null); r.render(c.scene, c.camera); x.drawImage(r.domElement, 0, 0, W, H); return x.getImageData(0, 0, W, H).data; }, a = fr(false), b = fr(true); let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 40) n++; return +(n / (W * H)).toFixed(3); });
const parts = {
  async high() {
    const { pg, errs, got } = await launch('fpq=high'), sun0 = await pg.evaluate(() => window.__sun()); await pg.waitForFunction(() => { window.__go(0.03); return window.__c.calls3d; }, null, { polling: 300 }); await pg.waitForTimeout(1500);
    check(['nuke_a.webp', 'nuke_b.webp', 'nuke_m.webp'].every((f) => got.includes(f)), `its pictures are fetched before it is launched: ${[...new Set(got)].join(' ')}`);
    const deck = () => pg.evaluate(() => { const r = window.__c.towerModels.get(window.__t).model.userData.rocket; return r && { on: r.visible, y: +r.position.y.toFixed(2), n: r.children.length }; }), d0 = await deck(); check(d0?.on && d0.y > 1.7 && d0.n > 0, `the rocket stands on deck ${JSON.stringify(d0)}`); await look(pg, 0.03); await snap(pg, `${MAP}_${TIME}_0_deck`);
    await pg.keyboard.press('1'); const r = [], at = async (s, name, pitch) => { await pg.evaluate((p) => (window.__pitch = p), pitch); const q = await look(pg, s); r.push(q); await snap(pg, `${MAP}_${TIME}_${name}`); return q; };
    const up = await at(0.9, '1_up', 0.5); await pg.evaluate(() => (window.__pitch = 0.05)); check(up.t > 0.7 && up.live > 8, `it climbs on a pillar of smoke ${JSON.stringify(up)}`); const d1 = await deck(); check(d1 && !d1.on, `and it has left the ship ${JSON.stringify(d1)}`); await look(pg, 2);
    const flash = await at(0.1, '2_flash', 0.05); check(flash.light > 4 && flash.own && flash.cloud, `the flash lights the world ${JSON.stringify(flash)}`); const s1 = await pg.evaluate(() => window.__sun()); check(Math.abs(s1.i - sun0.i) < 1e-3 && Math.abs(s1.r - sun0.r) < 1e-3, `and the sun is itself again after every frame ${JSON.stringify([sun0, s1])}`);
    await at(0.9, '3_ball', 0.1); const a = await at(3.3, '4_fire', 0.25); check(a.f > 15 && a.cloud && a.hit > 0, `the wave has gone over you, the cloud climbs ${JSON.stringify(a)}`); const seen = await shows(pg); check(seen > 0.04, `and it is there to see: ${(seen * 100).toFixed(1)} % of the picture`); await at(2.8, '5_rise', 0.35); const b = await at(5, '6_tall', 0.4); check(b.cloud && b.f > 36 && b.strikes === 0, `it still stands when the strike is over ${JSON.stringify(b)}`);
    await at(8.5, '7_late', 0.4); const c = await look(pg, 9); check(c.none, `and then it is gone ${JSON.stringify(c)}`); const s2 = await pg.evaluate(() => window.__sun()); check(Math.abs(s2.i - sun0.i) < 0.02 * sun0.i + 1e-3, `the light is the day's again ${JSON.stringify(s2)}`);
    await pg.evaluate(() => (window.__t.abilityCd = 3.4)); await look(pg, 0.2); const d2 = await deck(); await snap(pg, `${MAP}_${TIME}_8_reload`); await look(pg, 3.6); const d3 = await deck(); check(d2.on && d2.y < 1.5 && d3.y > 1.7, `the next one comes up out of the silo ${JSON.stringify([d2, d3])}`);
    check(!errs.length, `no errors ${errs.slice(0, 3).join(' | ').slice(0, 700)}`); await pg.close();
  },
  async low() {
    const { pg, errs, got } = await launch('fpq=low'); await pg.evaluate(() => (window.__game.g.reduceFlash = true)); await pg.waitForFunction(() => { window.__go(0.03); return window.__c.calls3d; }, null, { polling: 300 }); await pg.waitForTimeout(1200); const before = (await look(pg, 0.03)).calls; await pg.keyboard.press('1'); await look(pg, 3);
    const a = await look(pg, 0.1); check(got.includes('nuke_s_a.webp') && !got.includes('nuke_a.webp'), `a weak machine gets the small pictures: ${[...new Set(got)].join(' ')}`); check(!a.own && a.light < 9, `"reduce flashes" keeps the sun where it is ${JSON.stringify(a)}`);
    const b = await look(pg, 4); await snap(pg, `${MAP}_${TIME}_low`); const seen = await shows(pg); check(seen > 0.04, `it is there to see: ${(seen * 100).toFixed(1)} % of the picture`); check(b.cloud && b.calls - before < 12, `the cloud costs a few draws, not fifty (${before} -> ${b.calls}) ${JSON.stringify(b)}`); check(!errs.length, `no errors ${errs.slice(0, 3).join(' | ').slice(0, 700)}`); await pg.close();
  },
  async map() {
    const { pg, errs } = await open('fpq=low'); await pg.evaluate(() => { const g = window.__game.g, e = window.__e, up = g.update.bind(g); g.update = () => {}; window.__go = (s) => { for (let i = 0; i < s * 30; i++) { e.hp = e.maxHp; up(1 / 30); } }; window.__game.camFocus(e.x, e.y - 60, 0.62); window.__t.useAbility(g); window.__go(0.8); });
    await pg.waitForTimeout(1500); const n = await pg.evaluate(() => window.__game.g.strikes.length); check(n === 1, 'launched on the map'); for (const [s, name] of [[2.5, 'a'], [0.8, 'b'], [1.1, 'c'], [1.8, 'd']]) { await pg.evaluate((s) => window.__go(s), s); await pg.waitForTimeout(500); if (SHOTS) await pg.screenshot({ path: `${OUT}/map_${MAP}_${TIME}_${name}.png` }); }
    check(!errs.length, `the map draws it ${errs.slice(0, 2).join(' | ')}`); await pg.close();
  },
};
for (const [k, f] of Object.entries(parts)) if (!argv.filter((a) => !a.startsWith('--')).length || argv.includes(k)) await f();
console.log(`${passes} ok, ${fails} failed`); await browser.close(); process.exit(fails ? 1 : 0);
