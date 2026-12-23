// t203: the red weak spot sits on a limb (not the centre), follows it, and is what scores the critical hit.
// Usage: node tests/e2e_weaklimb.mjs [morro|tropical] [high|medium|low] [outDir|-] [ids, comma separated]   (needs dist/, or DIST=)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)('playwright');
const map = process.argv[2] ?? 'tropical', q = process.argv[3] ?? 'high', out = !process.argv[4] || process.argv[4] === '-' ? '' : process.argv[4], port = 4700 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), pg = await b.newPage({ viewport: { width: 900, height: 500 } }); pg.setDefaultTimeout(100000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, JSON.stringify(d)); };
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); }); pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); await pg.goto(`http://127.0.0.1:${port}/index.html?map=${map}&diff=medium&fpq=${q}`); await pg.waitForFunction(() => window.__game);
await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e7, scrap: 1e5 }, true); g.deployCd = {}; H.deploy('marine', g.hq.x - 120, g.hq.y + 60); H.selectSquad(g.squads.length - 1); });
await pg.waitForFunction(() => document.querySelector('#sp-possess')); await pg.evaluate(() => document.querySelector('#sp-possess').click()); await pg.waitForFunction(() => window.__possess?.cur); await pg.waitForTimeout(3000);
if (out) await pg.addStyleTag({ content: '#possess-hud,[id^=ps-],[class*=ps-],.pk{opacity:0!important}' });
const frames = (n) => pg.evaluate((n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }), n);
for (const id of (process.argv[5] ?? 'scavenger,hunter,charger,brood,ironback,warden,apiarist,bile_titan,boss_scarab').split(',')) {
  const boss = /titan|boss/.test(id);
  const uid = await pg.evaluate(([id, d]) => { const P = window.__possess.cur, g = window.__game.g, me = P.obj, S = g.map.mpp ?? 0.05; for (const e of g.enemies) e.alive = false; g.enemies.length = 0; me.maxHp = me.hp = 1e7; P.yaw = window.__yaw ??= P.yaw; const f = [-Math.sin(P.yaw), -Math.cos(P.yaw)]; const e = g.spawnEnemy(id, 5); e.maxHp = e.hp = 1e7; e.shield = 0; const x = me.x + f[0] * d / S, y = me.y + f[1] * d / S, a = Math.atan2(-f[1], -f[0]) + 0.4; e.update = () => { e.x = x; e.y = y; e.ang = a; e.hitFlash = 0; }; e.takeDamage0 = e.takeDamage; e.takeDamage = function (g, n, t, f, h) { return h?.zone ? this.takeDamage0(g, n, t, f, h) : 0; }; e.update(); return e.uid; }, [id, boss ? 9 : 3.6]);
  await pg.waitForFunction((u) => window.__possess.cur.aimLimb(u), uid, { timeout: 20000 }).catch(() => {}); await frames(4);
  await pg.evaluate((u) => { window.__possess.cur.aimWeak(u, 0.6); }, uid); await frames(4); const mid = await pg.evaluate(() => window.__possess.cur.aimZone); if (out) await pg.screenshot({ path: `${out}/wl_${map}_${id}.png` });
  const l = await pg.evaluate((u) => window.__possess.cur.aimLimb(u), uid); await frames(4); const z = await pg.evaluate(() => ({ zone: window.__possess.cur.aimZone, target: !!window.__possess.cur.ctl.target }));
  check(l && l.off > 0.12, `${id}: the spot is on a limb`, l && { off: +l.off.toFixed(2), height: +l.frac.toFixed(2), limbs: l.limbs }); check(z.zone === 'head' && z.target, `${id}: aiming at it is a weak-spot hit`, z); check(mid !== 'head', `${id}: the centre is not`, mid);
}
const shot = await pg.evaluate(async () => { const P = window.__possess.cur, g = window.__game.g, e = g.enemies[0], s0 = P.weakStats.crits; for (let i = 0; i < 40 && P.weakStats.crits === s0; i++) { P.aimLimb(e.uid); P.setFire(true); await new Promise((r) => setTimeout(r, 100)); } P.setFire(false); return { crits: P.weakStats.crits - s0, kind: e.wsKind }; });
check(shot.crits > 0, 'shooting it scores a critical', shot);
check(errs.length === 0, 'no page errors', errs.slice(0, 3)); await b.close(); srv.kill(); console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
