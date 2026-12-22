// A phone held upright can swipe through every tower (t196): the tower defense strip and the survival tactical map,
//   also while points come in. A sideways swipe never picks a tower; dragging a tower defense card up still does.
// Usage: npm run build && node tests/e2e_portrait.mjs [screenshot dir]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5900 + Math.floor(Math.random() * 90), OUT = process.argv[2];
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--window-size=600,1000', /* touch scrolling only works inside the real window */ '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const open = async (q) => { const ctx = await br.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } }); await pg.goto(`http://127.0.0.1:${port}/?${q}`);
  const cdp = await ctx.newCDPSession(pg), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y, id: 5 }] });
  const swipe = async (x, y, dx, dy, each) => { await T('touchStart', x, y); for (let k = 1; k <= 8; k++) { await T('touchMove', x + dx * k, y + dy * k); if (each) await pg.evaluate(each); await pg.waitForTimeout(30); } await T('touchEnd'); await pg.waitForTimeout(350); };
  const box = (sel) => pg.evaluate((sel) => { const r = document.querySelector(sel), q = r.getBoundingClientRect(), y = q.top + Math.min(q.height, innerHeight - q.top) / 2; return { x: Math.min(q.right, innerWidth) - 50, y, left: r.scrollLeft, max: r.scrollWidth - r.clientWidth, n: r.querySelectorAll('button').length }; }, sel);
  const all = async (sel, each) => { const seen = new Set(); let b = await box(sel); for (let i = 0; i < 30; i++) { (await pg.evaluate((sel) => { const r = document.querySelector(sel); return [...r.querySelectorAll('button')].map((c, i) => [i, c.getBoundingClientRect()]).filter(([, c]) => c.width > 0 && c.left >= -2 && c.right <= innerWidth + 2).map(([i]) => i); }, sel)).forEach((i) => seen.add(i)); b = await box(sel); if (b.left >= b.max - 2) break; await swipe(b.x, b.y, -28, 0, each); } return { seen: seen.size, n: b.n, end: b.max > 0 && b.left >= b.max - 2 }; };
  return { ctx, pg, errs, swipe, box, all }; };
const defense = async () => { const { pg, errs, swipe, box, all } = await open('map=morro&diff=medium'); await pg.waitForFunction(() => window.__game?.g, null, { timeout: 40000 }); await pg.waitForTimeout(1000); await pg.evaluate(() => document.body.classList.remove('dock-collapsed')); await pg.waitForTimeout(300);
  const placing = () => pg.evaluate(() => document.body.classList.contains('dragging-tower') || !!document.querySelector('#tower-cards .card.on'));
  for (const f of await pg.evaluate(() => [...document.querySelectorAll('#faction-tabs .tab')].map((b) => b.dataset.faction))) { await pg.evaluate((f) => document.querySelector(`#faction-tabs .tab[data-faction="${f}"]`).click(), f); await pg.waitForTimeout(150);
    const r = await all('#tower-cards'); check(r.end && r.seen === r.n && !(await placing()), `tower defense, ${f}: swiping shows all ${r.n} towers and picks none (${r.seen})`); }
  check(await pg.evaluate(() => !!document.querySelector('#tower-cards [data-tower="langstrom_beebox"]')) , 'the Langstrom Beebox is in the Frontier tab');
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'port_td.png') });
  await pg.evaluate(() => { document.querySelector('#tower-cards').scrollLeft = 0; }); const b = await box('#tower-cards'); let dragged = false;
  await swipe(120, b.y, 0, -30, () => { if (document.body.classList.contains('dragging-tower')) window.__dragged = true; }); dragged = await pg.evaluate(() => !!window.__dragged);
  check(dragged, 'dragging a card up onto the map still picks it'); check(!errs.length, 'no page errors ' + (errs[0] ?? '')); };
const survival = async () => { const { pg, errs, all } = await open('fpq=low'); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 }); const clk = (s) => pg.evaluate((s) => document.querySelector(s).click(), s);
  await clk('#menu-survival'); await pg.waitForSelector('#ov-solo', { state: 'attached' }); await pg.evaluate(() => { document.querySelector('#ov-map').value = 'tropical'; document.querySelector('#ov-map').dispatchEvent(new Event('change')); document.querySelector('#ov-bots').value = '0'; }); await clk('#ov-solo'); await clk('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(1000); await pg.evaluate(() => { window.__overrun.noSpawn(true); dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true })); }); await pg.waitForTimeout(1000);
  const r = await all('.ov-shop-row', () => { window.__overrun.addPoints(10); }); check(r.n === 22 && r.seen === 22 && r.end, `survival map: swiping shows all ${r.n} towers while points come in (${r.seen})`);
  if (OUT) await pg.screenshot({ path: path.join(OUT, 'port_map.png') }); check(!errs.length, 'no page errors ' + (errs[0] ?? '')); };
try { await Promise.all([defense(), survival()]); } catch (e) { check(false, String(e)); } finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
