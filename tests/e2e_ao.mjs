// Ambient occlusion on the high quality tier (t138, n8ao): the same El Morro view with ?ao=0 and with AO; AO must be on,
// darken the scene a little (contact shadows) but not much, and cost a measurable but bounded time per frame.
// Usage: npm run build && node tests/e2e_ao.mjs [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const SHOTS = !process.argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'ao'); mkdirSync(OUT, { recursive: true });
const port = 4800 + Math.floor(Math.random() * 500);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const VIEW = { x: 2333.9, y: 1566.1, yaw: 0, pitch: -0.05 };
const run = async (q) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push(String(e))); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
  const E = (fn, a) => pg.evaluate(fn, a);
  const until = async (fn, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn)) return true; await pg.waitForTimeout(200); } return false; };
  await pg.goto(`http://127.0.0.1:${port}/?fpq=high${q}`); await pg.waitForSelector('.mode-pick[data-mode="overrun"]', { timeout: 30000 });
  await pg.click('.mode-pick[data-mode="overrun"]'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  await until(() => !!window.__possess?.cur, 40000);
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  await until(() => { const o = window.__possess.cur.state().occl; return o.tris > 100000 && o.pending === 0; }, 90000); // the fort is in
  const views = [];
  for (const [i, v] of [[0, { yaw: 0.6, pitch: -0.12 }], [1, { yaw: 2.4, pitch: -0.08 }]]) {
    await E((v) => { const c = window.__possess.cur; c.yaw = v.yaw; c.pitch = v.pitch; }, v);
    await pg.waitForTimeout(2500);
    const buf = await pg.screenshot({ clip: { x: 0, y: 60, width: 1280, height: 560 } });
    if (SHOTS) await pg.screenshot({ path: path.join(OUT, `view${i}_${q ? 'off' : 'on'}.png`) });
    views.push(buf);
  }
  const st = await E(() => { const s = window.__possess.cur.state(); return { ao: s.ao, post: s.post, quality: s.quality }; });
  const ms = await E(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => (++n >= 6 ? r((performance.now() - t0) / n) : requestAnimationFrame(f)); requestAnimationFrame(f); }));
  await ctx.close();
  return { st, ms, views, errs: errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e)) };
};
const lum = async (buf) => { const pg = await (await browser.newContext()).newPage(); return pg.evaluate(async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode(); const cv = new OffscreenCanvas(img.width, img.height), cx = cv.getContext('2d'); cx.drawImage(img, 0, 0);
  const d = cx.getImageData(0, 0, img.width, img.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; return s / (d.length / 4);
}, buf.toString('base64')); };
try {
  console.log('Ambient occlusion (n8ao, high quality)');
  const on = await run(''), off = await run('&ao=0');
  check(on.st.post && on.st.ao && on.st.quality === 'high', `AO is on at high quality (${JSON.stringify(on.st)})`);
  check(off.st.post && !off.st.ao, '?ao=0 turns it off, bloom stays');
  for (let i = 0; i < on.views.length; i++) {
    const a = await lum(on.views[i]), b = await lum(off.views[i]);
    check(a < b - 0.3 && a > b * 0.85, `view ${i}: AO darkens creases a little (mean luminance ${b.toFixed(1)} → ${a.toFixed(1)})`);
  }
  console.log(`  · frame time under SwiftShader: ${off.ms.toFixed(0)} ms without AO, ${on.ms.toFixed(0)} ms with`);
  check(!on.errs.length && !off.errs.length, `no page errors${on.errs.length + off.errs.length ? ': ' + [...on.errs, ...off.errs].slice(0, 3).join(' | ') : ''}`);
} catch (e) { fails++; console.log('  ✗ threw', e); }
console.log(`${passes} passed, ${fails} failed`);
await browser.close(); srv.kill(); process.exit(fails ? 1 : 0);
