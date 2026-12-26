// t236: survival has a visible way out: character screen, first person (desktop, phone upright and sideways), pause menu, tactical map.
// Usage: npm run build && node tests/e2e_exit.mjs [desktop|upright|sideways]   (OUT=dir saves pictures)
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 8000 + Math.floor(Math.random() * 300);
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST || path.join(ROOT, 'dist')], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0; const check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', m); };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const go = async (tag, viewport, phone) => {
  const ctx = await br.newContext({ viewport, hasTouch: phone, isMobile: phone }), pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  pg.setDefaultTimeout(60000); await pg.addInitScript(() => localStorage.setItem('bof.tutorialDone', '1'));
  const shot = async (n) => { if (process.env.OUT) await pg.screenshot({ path: path.join(process.env.OUT, `exit-${tag}-${n}.png`) }); };
  const hit = (sel) => pg.evaluate((sel) => { const b = document.querySelector(sel), r = b?.getBoundingClientRect(); if (!r?.width) return 'not shown'; const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.x >= 0 && r.y >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && (b === at || b.contains(at)) && r.width >= 40 && r.height >= 40 ? '' : `covered or off screen: ${at?.id || at?.className} ${JSON.stringify(r)}`; }, sel);
  const tap = (sel) => pg.evaluate((sel) => document.querySelector(sel).click(), sel);
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low&phys=0`); await pg.waitForSelector('#menu-survival:not([disabled])'); await tap('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-bots', '0'); await tap('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); let h = await hit('#ov-leave'); check(!h, `${tag}: exit on the character screen ${h}`); await shot('pick');
  await tap('.ov-pick[data-cls="marine"]'); await pg.waitForFunction(() => !!window.__possess?.cur); await pg.waitForFunction(() => { const c = document.querySelector('#ps-curtain'); return !c || getComputedStyle(c).opacity === '0' || getComputedStyle(c).display === 'none'; }).catch(() => {});
  const turn = tag === 'upright'; h = await hit(turn ? '.ps-rotout' : '#ps-leave'); check(!h, `${tag}: exit in first person ${h}`); const over = await pg.evaluate(() => { const b = [...document.querySelectorAll('.ps-btns button')].map((x) => x.getBoundingClientRect()); return b.some((r) => r.x < 0 || r.right > innerWidth) || (innerWidth > innerHeight && [...document.querySelectorAll('.ov-chip')].some((c) => { const r = c.getBoundingClientRect(); return r.width && r.right > b[0].x + 1; })); }); check(!over, `${tag}: the whole button row fits, clear of the counters`); await shot('fp');
  await tap(turn ? '.ps-rotout' : '#ps-leave'); check(await pg.evaluate(() => !!document.querySelector('#leave-ask') && window.__game.g.paused), `${tag}: it asks, and a solo match holds`); await shot('ask');
  await tap('#leave-no'); check(await pg.evaluate(() => !document.querySelector('#leave-ask') && !window.__game.g.paused), `${tag}: staying carries on`);
  await tap('#ps-pause'); await pg.waitForFunction(() => !document.querySelector('#ps-pause-ov').hidden); h = turn ? '' : await hit('#ps-pleave'); if (!turn) check(!h, `${tag}: exit in the pause menu ${h}`); await shot('pause'); await tap('#ps-resume');
  await tap('#ps-exit'); await pg.waitForFunction(() => !window.__possess?.cur); await pg.waitForTimeout(500); h = await hit('#ov-leave'); check(!h, `${tag}: exit on the tactical map ${h}`); await shot('map');
  await tap('#ov-leave'); await Promise.all([pg.waitForNavigation(), tap('#leave-yes')]); check(await pg.waitForSelector('#menu-survival').then(() => true, () => false), `${tag}: leaving lands on the main menu`);
  check(!errs.length, `${tag}: no page errors ${errs[0] ?? ''}`); await ctx.close();
};
const S = { desktop: [{ width: 1100, height: 640 }, false], upright: [{ width: 390, height: 844 }, true], sideways: [{ width: 844, height: 390 }, true] };
try { for (const k of process.argv[2] ? [process.argv[2]] : Object.keys(S)) await go(k, ...S[k]); } finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
