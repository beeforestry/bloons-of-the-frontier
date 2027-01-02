// t177: mob weakspots (head / core crit, destructible legs -> cripple) in Timed Overrun, El Morro, touch viewport.
// Usage: node tests/e2e_t177.mjs [--url https://beeforestry.github.io/bloons-of-the-frontier/] [--out dir]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright-core');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const arg = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
const OUT = arg('--out', path.join(ROOT, 'screenshots', 't177')); mkdirSync(OUT, { recursive: true });
let srv = null, base = arg('--url', null);
if (!base) { const port = 4800 + Math.floor(Math.random() * 500); srv = spawn('python3', ['-m', 'http.server', String(port), '-d', '/tmp/bof_t177_serve'], { stdio: 'ignore' }); base = 'http://127.0.0.1:' + port + '/bloons-of-the-frontier/'; await new Promise((r) => setTimeout(r, 800)); }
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
const res = { base };
try {
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  res.bundle = await E(() => [...document.scripts].map((s) => s.src).filter((s) => /index-.*\.js/.test(s)));
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); try { await pg.selectOption('#ov-bots', '0'); } catch { /* */ }
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 40000 });
  await pg.waitForTimeout(2500);
  await E(() => { const o = window.__overrun; o.noSpawn(true); o.noEvents?.(true); o.killMobs(); });
  const lane = await E(() => { const c = window.__possess.cur, u = window.__overrun.ov.me.unit; return { fx: -Math.sin(c.yaw), fy: -Math.cos(c.yaw), ux: u.x, uy: u.y }; });
  const place = (dd, id = 'hunter') => E(([l, dd, id]) => { const o = window.__overrun; o.killMobs(); o.spawnNear(id, 1, 10); const e = window.__game.g.enemies.find((e) => e.alive && e.hunt); e.x = l.ux + l.fx * dd; e.y = l.uy + l.fy * dd; e.ov.dashT = 0; e.stunT = 0; return e.uid; }, [lane, dd, id]);
  const info = () => E(() => window.__possess.cur.weakInfo());
  const one = (uid) => info().then((w) => w.mobs.find((m) => m.uid === uid));
  const fb = await (await pg.$('#ps-fire')).boundingBox();
  const cdp = await ctx.newCDPSession(pg);
  const fire = async (ms) => { if (fb) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: fb.x + fb.width / 2, y: fb.y + fb.height / 2, id: 7 }] }); else await pg.mouse.down(); await pg.waitForTimeout(ms); if (fb) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await pg.mouse.up(); };
  // aim at a body fraction and keep tracking the mob while it walks
  const track = async (uid, frac, ms, shot) => {
    const t0 = Date.now(); const log = [];
    while (Date.now() - t0 < ms) { await E(([u, f]) => window.__possess.cur.aimWeak(u, f), [uid, frac]); await pg.waitForTimeout(shot); const m = await one(uid); const w = await info(); log.push({ m, zone: w.zone, target: w.target }); if (!m) break; }
    return log;
  };
  await place(110); await pg.waitForTimeout(200);
  // record every damage application on mobs: player shots carry hit.zone; squadmates' auto fire does not
  await E(() => { const g = window.__game.g; window.__hits = []; const proto = Object.getPrototypeOf(g.enemies[0]); const td = proto.takeDamage; proto.takeDamage = function (gg, amount, type, from, hit) { const hp0 = this.hp, seq0 = this.wsSeq; const r = td.call(this, gg, amount, type, from, hit); window.__hits.push({ uid: this.uid, player: hit?.zone != null && hit?.zoneUid === this.uid, zone: hit?.zone ?? null, dealt: +(hp0 - Math.max(0, this.hp)).toFixed(2), kind: this.wsSeq !== seq0 ? this.wsKind : '', legHp: +this.legHp.toFixed(1), legsBroken: this.legsBroken, hp: +this.hp.toFixed(1), alive: this.alive }); return r; }; });
  const hits = () => E(() => window.__hits);
  const playerHits = async (uid) => (await hits()).filter((h) => h.uid === uid && h.player);
  const shootZone = async (uid, frac, want, maxShots = 10) => {
    const n0 = (await playerHits(uid)).length;
    for (let i = 0; i < maxShots; i++) {
      await E(([u, f]) => (f > 1 ? window.__possess.cur.aimLimb(u) : window.__possess.cur.aimWeak(u, f)), [uid, frac]); await pg.waitForTimeout(70);
      await fire(40); await pg.waitForTimeout(260);
      const ph = await playerHits(uid);
      if (ph.length > n0 && (!want || (want === 'legs' ? /^leg|^core/ : want === 'head' ? /^head|^core/ : /^body/).test(ph[ph.length - 1].zone))) return ph.slice(n0);
      if (!(await one(uid))) return ph.slice(n0);
    }
    return (await playerHits(uid)).slice(n0);
  };
  // ---- A) body shot (normal damage)
  let uid = await place(110); await pg.waitForTimeout(400);
  let w = await info(); res.initial = w.mobs[0]; res.cores = w.cores;
  res.bodyHits = await shootZone(uid, 0.52, 'body');
  // ---- B) head / core crit
  res.beforeHead = await one(uid);
  res.headHits = await shootZone(uid, 2, 'head');
  res.allHitsA = (await hits()).filter((h) => h.uid === uid);
  await E(([u]) => window.__possess.cur.aimWeak(u, 0.9), [uid]); await pg.waitForTimeout(40);
  res.afterHead = await E(() => { const w = window.__possess.cur.weakInfo(); return { stats: w.stats, call: w.call, hm: document.querySelector('#pk-hm')?.className }; });
  await pg.screenshot({ path: path.join(OUT, 'crit_head.png') });
  // ---- C) legs: fresh mob, measure closing speed, break its legs, measure again
  uid = await place(230); await pg.waitForTimeout(400);
  const speedOf = async (uid, ms) => { const u0 = await E(() => { const u = window.__overrun.ov.me.unit; return { x: u.x, y: u.y }; }); const a = await one(uid); if (!a) return null; const t0 = Date.now(); const fr = []; while (Date.now() - t0 < ms) { await pg.waitForTimeout(100); const b = await one(uid); if (!b) break; fr.push(b); } const b = fr[fr.length - 1]; const dt = (Date.now() - t0) / 1000; const da = Math.hypot(a.x - u0.x, a.y - u0.y), db = Math.hypot(b.x - u0.x, b.y - u0.y); const walked = fr.reduce((s, p, i) => s + (i ? Math.hypot(p.x - fr[i - 1].x, p.y - fr[i - 1].y) : Math.hypot(p.x - a.x, p.y - a.y)), 0); return { closingMps: +(((da - db) * 0.125) / dt).toFixed(2), walkedMps: +((walked * 0.125) / dt).toFixed(2), secs: +dt.toFixed(2), hp: b.hp, legsBroken: b.legsBroken }; };
  { // control: a second fresh mob walking the same stretch, never shot
    const uidC = await place(230); await pg.waitForTimeout(400); res.speedControlUnshot = await speedOf(uidC, 1800);
    uid = await place(230); await pg.waitForTimeout(400);
  }
  res.speedBefore = await speedOf(uid, 1500);
  const legHits = [];
  for (let i = 0; i < 8; i++) { const h = await shootZone(uid, 0.14, 'legs', 6); legHits.push(...h); const m = await one(uid); if (!m || m.legsBroken) break; }
  res.legHits = legHits;
  await pg.waitForTimeout(300);
  res.speedAfter = await speedOf(uid, 1800);
  res.afterLegs = await one(uid);
  res.legStats = (await info()).stats;
  res.callAfterBreak = await E(() => window.__possess.cur.weakInfo().call);
  await pg.screenshot({ path: path.join(OUT, 'legs_broken_close.png') });
  // close-up of a fresh mob (weakspot glow) and of a crippled one
  const uidS = await place(64); await pg.waitForTimeout(500);
  await E(([u]) => window.__possess.cur.aimWeak(u, 0.55), [uidS]); await pg.waitForTimeout(120);
  res.closeIntact = await one(uidS);
  await pg.screenshot({ path: path.join(OUT, 'weakspot_close.png') });
  for (let i = 0; i < 4; i++) { const m = await one(uidS); if (!m || m.legsBroken) break; await shootZone(uidS, 0.14, 'legs', 6); }
  res.closeBroken = await one(uidS);
  await E(([u]) => window.__possess.cur.aimWeak(u, 0.45), [uidS]); await pg.waitForTimeout(60);
  res.closeCall = await E(() => window.__possess.cur.weakInfo().call);
  await pg.screenshot({ path: path.join(OUT, 'legs_broken_closeup.png') });
  // pause freeze check: crippled mob doesn't move while paused
  res.pause = await E(async (uid) => { const g = window.__game.g, e = g.enemies.find((e) => e.uid === uid); if (!e) return null; g.paused = true; const x0 = e.x, y0 = e.y; await new Promise((r) => setTimeout(r, 400)); const moved = Math.hypot(e.x - x0, e.y - y0); g.paused = false; return { movedWhilePaused: +moved.toFixed(3) }; }, uid);
} catch (e) { res.error = String(e && e.stack || e); }
res.errors = errs; res.badRequests = bad;
console.log(JSON.stringify(res, null, 1));
await browser.close(); srv?.kill();
