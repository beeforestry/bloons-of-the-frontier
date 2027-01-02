// t205: the Marksman's scope. Aiming zooms (FOV 14) behind a real reticle, and the scope's black surround stays under the touch
// buttons, so FIRE and AIM can be seen while scoped.   Usage: node tests/e2e_scope.mjs [tower|breakwater] [phone|desktop]   (dist/ or DIST=)
import { startOld } from './old_modes.mjs';
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
const { chromium, devices } = createRequire(import.meta.url)('playwright');
const mode = process.argv[2] ?? 'tower', phone = (process.argv[3] ?? 'phone') === 'phone', port = 5600 + Math.floor(Math.random() * 900);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? 'dist'], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const pg = await (await b.newContext(phone ? devices['Pixel 5 landscape'] : { viewport: { width: 960, height: 540 } })).newPage(); pg.setDefaultTimeout(60000);
let bad = 0; const errs = [], check = (ok, n, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, JSON.stringify(d)); }; pg.on('pageerror', (e) => errs.push(e.message));
await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1')); const base = `http://127.0.0.1:${port}/index.html`;
if (mode === 'tower') {
  await pg.goto(base + '?map=tropical&diff=medium&fpq=low'); await pg.waitForFunction(() => window.__game);
  await pg.evaluate(() => { const H = window.__game, g = H.g; H.sandbox(3, 400); g.res.load({ credits: 1e6, scrap: 1e5 }, true); for (let i = 0; i < 900; i++) { const a = i * 2.4, r = 60 + i, c = g.grid.worldToCell({ x: g.hq.x + Math.cos(a) * r, y: g.hq.y + Math.sin(a) * r }), t = c && g.placeTower('sniper_monkey', c); if (t) { H.selectTower(g.towers.indexOf(t)); break; } } document.querySelector('#sp-possess').click(); });
} else { await pg.goto(base + '?fpq=low'); await pg.click('#menu-survival'); await startOld(pg, 'breakwater'); await pg.waitForFunction(() => window.__overrun); await pg.evaluate(() => window.__overrun.pick('marine')); }
await pg.waitForFunction(() => window.__possess?.cur); if (mode !== 'tower') await pg.evaluate(() => { const P = window.__possess.cur; P.kit.weapon = 'sniper_monkey'; return P.loadViewmodel(); });
const rest = () => pg.waitForFunction(() => Math.round(window.__possess.cur.camera.fov) === 70); await rest(); await pg.waitForTimeout(1500); await rest();
const st = () => pg.evaluate(() => { const P = window.__possess.cur, s = document.querySelector('#ps-scope'), z = (q) => +getComputedStyle(document.querySelector(q)).zIndex; return { fov: Math.round(P.camera.fov), scope: !s.hidden, lens: Math.round(s.querySelector('svg').getBoundingClientRect().width / Math.min(innerWidth, innerHeight) * 100), under: z('#ps-scope') < z('#ps-touch') && z('#ps-scope') < z('.ps-hud') }; });
const tap = async () => { const r = await pg.evaluate(() => { const e = document.querySelector('#ps-tads').getBoundingClientRect(); return [e.x + e.width / 2, e.y + e.height / 2]; }); await pg.touchscreen.tap(...r); };
let s = await st(); check(s.fov === 70 && !s.scope, 'hip fire', s);
if (phone) await tap(); else { await pg.mouse.click(480, 270); await pg.waitForTimeout(400); await pg.mouse.down({ button: 'right' }); }
await pg.waitForFunction(() => window.__possess.cur.adsK === 1); s = await st(); check(s.fov === 14 && s.scope && s.lens > 80, 'aiming: ×5 behind the reticle', s); check(s.under, 'buttons and HUD stay above the scope');
if (process.argv[4]) await pg.screenshot({ path: process.argv[4] });
if (phone) await tap(); else await pg.mouse.up({ button: 'right' }); await pg.waitForFunction(() => window.__possess.cur.adsK === 0); s = await st(); check(!s.scope && s.fov === 70, 'and back', s);
check(!errs.length, 'no page errors', errs); console.log(bad ? `${bad} FAILED` : 'ALL OK'); await b.close(); srv.kill(); process.exit(bad ? 1 : 0);
