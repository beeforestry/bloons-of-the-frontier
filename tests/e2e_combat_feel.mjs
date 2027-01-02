// t303 in the real game: a hit pushes a bug the way the shot went, a blast that hurts you dulls the world (one that doesn't, doesn't), a heartbeat
// near death, and a pack around you brings the fight music while the tune waits, which then goes on from the same place.
// Usage: npm run build && node tests/e2e_combat_feel.mjs [--url URL] [--shots DIR]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { startOld } from './old_modes.mjs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), argv = process.argv.slice(2), arg = (n) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : null);
let srv = null, base = arg('--url'); const OUT = arg('--shots');
if (!base) { const port = 5300 + Math.floor(Math.random() * 500); srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' }); base = `http://127.0.0.1:${port}/`; await new Promise((r) => setTimeout(r, 800)); }
let fails = 0; const check = (ok, m) => { if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 960, height: 560 } }); await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
const E = (fn, a) => pg.evaluate(fn, a), until = async (fn, ms, a) => { const t = Date.now(); while (Date.now() - t < ms) { const v = await E(fn, a); if (v) return v; await pg.waitForTimeout(100); } return false; };
const shot = async (n) => { if (OUT) await pg.screenshot({ path: path.join(OUT, n + '.png'), timeout: 120000 }).catch(() => console.log('    (no picture ' + n + ')')); };
try {
  await pg.goto(base + '?fpq=medium'); await pg.waitForSelector('#menu-survival', { timeout: 60000 }); await pg.mouse.click(5, 5); await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-bots', '0'); await startOld(pg, 'hive'); await pg.waitForSelector('.ov-pick[data-cls="marine"]', { timeout: 30000 }); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => window.__overrun?.state().phase === 'live' && !!window.__possess?.cur?.vm, 90000), 'in first person'); await E(() => window.__overrun.noSpawn(true));

  console.log('taking a hit');
  await E(() => { // a hunter five metres ahead, side-on to you, held still
    const c = window.__possess.cur, S = window.__game.g.map.mpp; window.__overrun.spawnNear('hunter', 1, 90); const e = [...window.__overrun.ov.mobs].find((m) => m.alive && m.data.id === 'hunter'); window.__e = e; e.hp = e.maxHp = 400;
    const x = c.obj.x + 5 / S, y = c.obj.y; window.__rec = null; window.__hold = setInterval(() => { if (!e.alive) return; e.x = x; e.y = y; e.ang = Math.PI / 2; c.obj.safeUntil = 1e9; c.aimAt(e.x, e.y, c.standAt(e.x, e.y) + 0.5); }, 15);
    const f = () => { const a = c.eAnim.get(e), r = a?.r, q = window.__rec; if (r && q) { const m = Math.hypot(r.f, r.s); if (m > q.m) { q.m = m; q.x = Math.cos(a.yaw) * r.f + Math.sin(a.yaw) * r.s; q.y = -Math.sin(a.yaw) * r.f + Math.cos(a.yaw) * r.s; } } requestAnimationFrame(f); }; requestAnimationFrame(f);
  });
  check(await until(() => window.__possess.cur.eAnim.get(window.__e)?.r, 30000), 'the hunter is drawn'); await pg.waitForTimeout(2500); await shot('1_before');
  const hit = async (dx, dy, dmg, n) => { await E(([dx, dy, dmg]) => { const e = window.__e; window.__rec = { m: 0, x: 0, y: 0 }; e.takeDamage(window.__game.g, dmg, 'sharp', { x: e.x + dx, y: e.y + dy }); }, [dx, dy, dmg]); if (n) await shot(n); await until(() => window.__rec.m > 0.02, 15000); await pg.waitForTimeout(1500); return E(() => window.__rec); };
  // whichever way it happens to face, over the ground it gives way along the shot
  const l = await hit(-100, 0, 60), r = await hit(100, 0, 60), f = await hit(0, 100, 60);
  check(l.x > 0.03 && Math.abs(l.y) < l.x * 0.5 && r.x < -0.03 && f.y < -0.03 && Math.abs(f.x) < -f.y * 0.5, `it gives way along the shot: from the west ${l.x.toFixed(2)}, ${l.y.toFixed(2)}; the east ${r.x.toFixed(2)}, ${r.y.toFixed(2)}; the south ${f.x.toFixed(2)}, ${f.y.toFixed(2)}`);
  await E(() => window.__e.takeDamage(window.__game.g, 190, 'explosive', { x: window.__e.x - 60, y: window.__e.y })); await pg.waitForTimeout(150); await shot('2_stagger');
  check(await until(() => window.__possess.cur.react.stats.staggers > 0 && window.__possess.cur.react.stats.cries > 0, 10000), 'a heavy blow staggers it and it cries out');
  await E(() => { clearInterval(window.__hold); for (const e of window.__overrun.ov.mobs) e.alive = false; });

  console.log('your ears');
  check(await until(() => window.__game.mix()?.ctx === 'running', 20000), 'audio runs');
  // (a frame can take a second here, longer than the ears stay shut: so blast, wound and listening happen in one go)
  const ear = (hurt) => E((hurt) => { const c = window.__possess.cur, u = window.__overrun.ov.me.unit, n = window.__game.mix().hearing.hits, L = c.ear, go = () => window.__game.g.fpAudio.listener(L); u.safeUntil = 1e9; L.who = u; L.hp = 1; go(); window.__game.sfx3dAt('explosion', u.x + 20, u.y, 1); if (hurt) { L.hp = 0.6; go(); } const t = performance.now(); while (performance.now() - t < 250); const m = window.__game.mix(); return { hits: m.hearing.hits - n, lo: m.dull }; }, hurt);
  const calm = await ear(false); check(calm.hits === 0 && calm.lo > 19000, 'a blast beside you that does no harm changes nothing'); const hurt = await ear(true); check(hurt.hits === 1 && hurt.lo < 6000, `one that hurts dulls the world (down to ${hurt.lo} Hz)`);
  check(await until(() => window.__game.mix().dull > 17000, 15000), 'and it opens again'); check((await E(() => window.__game.mix().hearing.beats)) === 0, 'no heartbeat yet');
  await E(() => { window.__low = setInterval(() => { const u = window.__overrun.ov.me.unit; u.safeUntil = 1e9; u.health.hp = u.health.max * 0.15; }, 15); }); check(await until(() => window.__game.mix().hearing.beats > 2, 20000), 'a heartbeat near death');
  await E(() => { clearInterval(window.__low); const u = window.__overrun.ov.me.unit; u.health.heal(u.health.max); });

  console.log('the music');
  check(await until(() => window.__game.music().bar > 0 || window.__game.music().song?.time > 0, 60000), 'the tune plays'); check((await E(() => window.__game.music().fight.starts)) === 0, 'no fight music in the quiet');
  await E(() => { const c = window.__possess.cur, S = window.__game.g.map.mpp; for (let i = 0; i < 14; i++) window.__overrun.spawnNear('hunter', 1, 90); window.__pack = setInterval(() => { let i = 0; c.obj.safeUntil = 1e9; for (const e of window.__overrun.ov.mobs) if (e.alive) { const a = (i++ / 14) * 6.283; e.x = c.obj.x + Math.cos(a) * 9 / S; e.y = c.obj.y + Math.sin(a) * 9 / S; e.hp = e.maxHp; } }, 15); });
  check(await until(() => { const m = window.__game.music(); return m.fight.on && m.held && m.main < 0.05; }, 60000), 'a pack around you: the fight music plays and the tune waits'); const a = await E(() => window.__game.music()); console.log('   ', JSON.stringify(a.fight), 'danger', await E(() => window.__possess.cur.sense.now.toFixed(2)));
  await pg.waitForTimeout(6000); const b = await E(() => window.__game.music()); check(b.fight.bars > a.fight.bars && b.bar === a.bar && (b.song?.time ?? 0) === (a.song?.time ?? 0), `it goes on (${b.fight.bars} bars, level ${b.fight.level}) and the tune stands still`); await shot('3_pack');
  await E(() => { clearInterval(window.__pack); for (const e of window.__overrun.ov.mobs) e.alive = false; });
  check(await until(() => { const m = window.__game.music(); return !m.fight.on && !m.held && m.main > 0.8; }, 60000), 'they are gone: it lets go and the tune is back'); const c = await E(() => window.__game.music()); check(await until(([x, y]) => { const m = window.__game.music(); return m.bar > x || (m.song?.time ?? 0) > y; }, 15000, [c.bar, c.song?.time ?? 0]), 'and goes on from where it stood');
} catch (e) { fails++; console.error('ERROR', e); } finally {
  check(!errs.length, `no page errors ${errs.slice(0, 3).join(' | ')}`); console.log(fails ? `FAIL (${fails})` : 'PASS'); await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
}
