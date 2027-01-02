// t176: monster speed, player bullet damage and bullet pushback in Overrun (first person), touch viewport.
// Usage: node tests/e2e_t176.mjs --url https://beeforestry.github.io/bloons-of-the-frontier/ [--mode hive|solo] [--out dir]
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium, devices } = createRequire(import.meta.url)('playwright-core');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const OUT = arg('--out', path.join(ROOT, 'screenshots', 't176')); mkdirSync(OUT, { recursive: true });
const MODE = arg('--mode', 'solo');
let srv = null, base = arg('--url', null);
if (!base) { const port = 4800 + Math.floor(Math.random() * 500); srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' }); base = 'http://127.0.0.1:' + port + '/'; await new Promise((r) => setTimeout(r, 800)); }
const browser = await chromium.launch({ executablePath: '/opt/google/chrome/chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [], bad = [];
pg.on('pageerror', (e) => errs.push('page: ' + String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
pg.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
pg.on('requestfailed', (r) => bad.push('failed ' + r.url()));
const E = (fn, a) => pg.evaluate(fn, a);
const res = { base, mode: MODE };
try {
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  res.bundle = await E(() => [...document.scripts].map((s) => s.src).filter((s) => /index-.*\.js/.test(s)));
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await (MODE === 'hive' ? startOld(pg, 'hive') : pg.click('#ov-solo')); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 40000 });
  await pg.waitForTimeout(1500);
  await E(() => { const o = window.__overrun; o.noSpawn(true); o.noEvents?.(true); o.killMobs(); });
  const lane = await E(() => { const c = window.__possess.cur, u = window.__overrun.ov.me.unit; return { fx: -Math.sin(c.yaw), fy: -Math.cos(c.yaw), ux: u.x, uy: u.y }; });
  const mob = () => E(() => { const e = window.__game.g.enemies.find((e) => e.alive && e.hunt); const u = window.__overrun.ov.me.unit; return e ? { x: e.x, y: e.y, hp: e.hp, max: e.maxHp, d: Math.hypot(e.x - u.x, e.y - u.y), id: e.data.id, push: Math.hypot(e.pushX ?? 0, e.pushY ?? 0) } : null; });
  const place = (dd) => E(([l, dd]) => { const o = window.__overrun; o.killMobs(); o.spawnNear('hunter', 1, 10); const e = window.__game.g.enemies.find((e) => e.alive && e.hunt); e.x = l.ux + l.fx * dd; e.y = l.uy + l.fy * dd; e.ov.dashT = 0; }, [lane, dd]);
  const aim = () => E((l) => { const e = window.__game.g.enemies.find((e) => e.alive && e.hunt), u = window.__overrun.ov.me.unit; if (e) l = { a: Math.atan2(e.y - u.y, e.x - u.x) }; const c = window.__possess.cur; c.yaw = Math.atan2(-Math.cos(l.a), -Math.sin(l.a)); c.pitch = -0.1; if (c.ctl) c.ctl.aim = l.a; }, lane);
  await place(140); await pg.waitForTimeout(300);
  const s0 = await mob(), t0 = Date.now(); await pg.waitForTimeout(2000); const s1 = await mob(), t1 = Date.now();
  res.speed = { id: s0?.id, closedPx: +(s0.d - s1.d).toFixed(1), secs: +((t1 - t0) / 1000).toFixed(2), pxPerS: +((s0.d - s1.d) / ((t1 - t0) / 1000)).toFixed(2), mps: +(((s0.d - s1.d) / ((t1 - t0) / 1000)) * 0.125).toFixed(2) };
  await place(90); await pg.waitForTimeout(200); 
  const log = [];
  const fb = await (await pg.$('#ps-fire')).boundingBox();
  const cdp = await ctx.newCDPSession(pg);
  const useTouch = !!fb;
  res.fireButton = useTouch;
  if (useTouch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fb.x + fb.width / 2, y: fb.y + fb.height / 2, id: 7 }] }); else await pg.mouse.down();
  await E((l) => { window.__log = []; window.__t0 = performance.now(); const u = window.__overrun.ov.me.unit; const tick = () => { const e = window.__game.g.enemies.filter((e) => e.hunt).pop(); window.__log.push({ t: Math.round(performance.now() - window.__t0), hp: e ? e.hp : 0, alive: !!e && e.alive, along: e ? +(((e.x - l.ux) * l.fx + (e.y - l.uy) * l.fy)).toFixed(2) : null, push: e ? +Math.hypot(e.pushX, e.pushY).toFixed(1) : 0, shots: window.__game.g.stats.manualShots, paused: window.__game.g.paused }); if (window.__rec) requestAnimationFrame(tick); }; window.__rec = true; requestAnimationFrame(tick); }, lane);
  const tf = Date.now(); let shot = false;
  while (Date.now() - tf < 2600) {  const m = await mob(); log.push({ t: Date.now() - tf, ...(m ?? { dead: true }) }); if (!shot && m && m.hp < m.max) { shot = true; shot = 'pending'; } if (!m) break; await pg.waitForTimeout(40); }
  if (useTouch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await pg.mouse.up();
  const L = await E(() => { window.__rec = false; return window.__log; });
  res.frames = L.length; res.shotsFired = L.length ? L[L.length - 1].shots - L[0].shots : 0;
  const fh = []; for (let i = 1; i < L.length; i++) { if (L[i - 1].alive && (!L[i].alive || L[i].hp < L[i - 1].hp - 0.01)) { let mx = L[i].along ?? L[i - 1].along; for (let j = i; j < L.length && L[j].t - L[i].t < 300 && L[j].alive; j++) mx = Math.max(mx, L[j].along); fh.push({ t: L[i].t, hpBefore: +L[i - 1].hp.toFixed(1), hpAfter: L[i].alive ? +L[i].hp.toFixed(1) : 0, dmg: +(L[i - 1].hp - (L[i].alive ? L[i].hp : 0)).toFixed(2), distBeforeM: +(L[i - 1].along * 0.125).toFixed(2), distPeakAfterM: +(mx * 0.125).toFixed(2), pushM: +((mx - L[i - 1].along) * 0.125).toFixed(2) }); } }
  res.frameHits = fh; res.killed = L.length ? !L[L.length - 1].alive : null; res.firstHp = L[0]?.hp;
  await pg.screenshot({ path: path.join(OUT, MODE + '_combat_touch.png') }); if (false) await pg.screenshot({ path: path.join(OUT, MODE + '_combat_touch.png') });
  const hits = [];
  for (let i = 1; i < log.length; i++) if (log[i].dead || (log[i - 1].hp != null && log[i].hp < log[i - 1].hp - 0.01)) hits.push({ t: log[i].t, dmg: log[i].dead ? +log[i - 1].hp.toFixed(1) : +(log[i - 1].hp - log[i].hp).toFixed(2), dBefore: +log[i - 1].d?.toFixed(1) });
  const pushes = [];
  for (let i = 1; i < log.length; i++) if (!log[i].dead && log[i].hp < log[i - 1].hp - 0.01) { let mx = log[i].d; for (let j = i; j < log.length && log[j].t - log[i].t < 260 && !log[j].dead; j++) mx = Math.max(mx, log[j].d); pushes.push(+((mx - log[i - 1].d) * 0.125).toFixed(2)); }
  res.mobMaxHp = log[0]?.max; res.hits = hits.slice(0, 12); res.hitsToKill = log.some((l) => l.dead) ? hits.length : null; res.pushbackM = pushes;
  res.trace = log.map((l) => l.dead ? 'dead' : l.t + ':' + l.hp.toFixed(0) + 'hp:' + l.d.toFixed(0) + 'px');
  await place(90); await pg.waitForTimeout(200);
  res.pause = await E(async () => { const g = window.__game.g, e = g.enemies.find((e) => e.alive && e.hunt); e.pushX = 40; e.pushY = 0; g.paused = true; const x0 = e.x, y0 = e.y; await new Promise((r) => setTimeout(r, 400)); const moved = Math.hypot(e.x - x0, e.y - y0); g.paused = false; await new Promise((r) => setTimeout(r, 300)); return { movedWhilePaused: +moved.toFixed(2), pushLeftAfterResume: +Math.hypot(e.pushX, e.pushY).toFixed(2) }; });
  await pg.screenshot({ path: path.join(OUT, MODE + '_after_touch.png') });
} catch (e) { res.error = String(e); }
res.errors = errs; res.badRequests = bad;
console.log(JSON.stringify(res, null, 1));
await browser.close(); srv?.kill();
