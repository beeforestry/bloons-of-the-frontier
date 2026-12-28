// t193: upgrade and sell survival towers from first person, with real keys on desktop and real taps on a phone.
// Usage: npm run build && node tests/e2e_tower_menu.mjs [--shots dir]
import { createRequire } from 'node:module'; import { spawn } from 'node:child_process';
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), port = 5700 + Math.floor(Math.random() * 280);
const si = process.argv.indexOf('--shots'), shots = si > 0 ? process.argv[si + 1] : '';
const srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 800));
let pass = 0, fail = 0;
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
async function run(map, w, h, touch) {
  const tag = `${map} ${touch ? 'phone' : 'desktop'} ${w}`, check = (ok, m) => { ok ? pass++ : fail++; console.log(ok ? '  ✓' : '  ✗', `[${tag}]`, m); };
  const ctx = await br.newContext({ viewport: { width: w, height: h }, ...(touch ? { hasTouch: true, isMobile: true } : {}) });
  await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
  const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-survival:not([disabled])', { timeout: 60000 });
  const press = (s) => touch ? pg.tap(s) : pg.click(s);
  await press('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', map); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await press('#ov-solo'); await press('.ov-pick[data-cls="marine"]');
  await pg.waitForFunction(() => !!window.__possess?.cur, null, { timeout: 90000 }); await pg.waitForTimeout(1500);
  // a real tower about 5 m away, aimed at; `look` also reports what the panel shows
  const put = (id) => pg.evaluate((id) => {
    const H = window.__overrun, ov = H.ov, g = window.__game.g, c = window.__possess.cur, u = ov.me.unit; H.noSpawn(true); H.killMobs();
    ov.me.points = 5000; let why = 'no spot'; const d0 = ov.px(5);
    for (let d = d0; d < d0 * 1.5 && why; d += 8) for (let a = 0; a < 24 && why; a++) why = ov.place(ov.me, id, { x: u.x + Math.cos(a * 0.262) * d, y: u.y + Math.sin(a * 0.262) * d });
    if (why) return { why }; const t = g.towers[g.towers.length - 1]; c.aimAt(t.x, t.y, c.eye().y - 0.5); return { why: '', uid: t.uid, pts: ov.me.points, towers: ov.me.towers };
  }, id);
  const st = (uid) => pg.evaluate((uid) => { const ov = window.__overrun.ov, t = window.__game.g.towers.find((x) => x.uid === uid), m = window.__possess.cur.towerMenu, el = document.querySelector('.ps-tower');
    return { focus: m.focus?.uid === uid, shown: !el.hidden, text: el.innerText.replace(/\s+/g, ' '), n: el.querySelectorAll('button').length, pts: ov.me.points, towers: ov.me.towers, tier: t?.tier ?? -1, ups: t?.up.join('') ?? '', name: t?.t.name, dmg: t?.t.combat?.damage, up: t ? ov.towerUpCost(t, 0) : 0, up1: t ? ov.towerUpCost(t, 1) : 0, sell: t ? ov.towerSell(t) : 0 }; }, uid);
  const act = async (a) => { if (touch) { const q = await pg.evaluate((a) => { const r = document.querySelector(`.ps-tower [data-a="${a}"]`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, a); await pg.touchscreen.tap(q.x, q.y); } else await pg.keyboard.press({ 0: 'u', 1: 'i', sell: 'x', open: 'u', close: 'o' }[a]); await pg.waitForTimeout(350); };
  const until = (uid) => pg.waitForFunction((uid) => window.__possess.cur.towerMenu.focus?.uid === uid, uid, { timeout: 20000 }).then(() => true, () => false);
  const a = await put('dart_monkey'); if (a.why) { check(false, 'tower placed: ' + a.why); await ctx.close(); return; }
  check(await until(a.uid), 'looking at your tower shows its button'); await pg.waitForTimeout(200);
  const box = () => pg.evaluate(() => { const r = document.querySelector('.ps-tower').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  let q = await st(a.uid); const b0 = await box(); check(q.n === 1 && q.tier === 0 && b0[1] <= 40, `only a small button at first (${b0.join('×')}, ${q.text})`); if (shots) await pg.screenshot({ path: `${shots}/tm_${map}_${w}_shut.png` });
  if (!touch) { await act('sell'); await act('sell'); check((await st(a.uid)).tier === 0, 'X sells nothing while it is closed'); }
  const pts0 = q.pts; await act('open'); q = await st(a.uid); check(q.n === 5 && q.tier === 0 && q.pts === pts0, `it opens the panel and buys nothing (${(await box()).join('×')})`);
  await act('close'); q = await st(a.uid); check(q.n === 1 && q.shown, 'the X closes it again'); await act('open');
  let s = await st(a.uid), p0 = s.pts, c0 = s.up; const t0 = s; check(s.shown && s.n === 5 && c0 === 60, `three paths and sell are offered (${s.text.slice(0, 90)})`);
  if (shots) await pg.screenshot({ path: `${shots}/tm_${map}_${w}.png` });
  const clear = async (what) => {
    if (!touch) return;
    const hit = await pg.evaluate(() => { const r = document.querySelector('.ps-tower').getBoundingClientRect(); return ['ps-fire', 'ps-tbuild', 'ps-tuse', 'ps-joy', 'ps-tads', 'ps-tsprint'].filter((id) => { const q = document.getElementById(id)?.getBoundingClientRect(); return q && q.width && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }); });
    const mid = await pg.evaluate(() => { const r = document.querySelector('.ps-tower').getBoundingClientRect(); return r.right < innerWidth / 2 - 12; });
    check(!hit.length && mid, `${what} covers no control nor the crosshair` + (hit.length ? ': ' + hit : ''));
  }; await clear('the panel');
  await act('0'); s = await st(a.uid); check(s.tier === 1 && s.pts === p0 - c0, `the first step of path 1 costs ${c0} ★ (${p0} → ${s.pts})`);
  await clear('the panel after an upgrade'); if (shots) await pg.screenshot({ path: `${shots}/tm_${map}_${w}_branch.png` });
  p0 = s.pts; c0 = s.up1; await act('1'); s = await st(a.uid);
  check(s.ups === '110' && s.pts === p0 - c0, `path 2 is taken for ${c0} ★ (${s.name})`);
  check(s.dmg >= t0.dmg && s.n === 4 && /already follows two paths/.test(s.text), `it hits harder (${t0.dmg} → ${s.dmg}) and the third path is shut`);
  p0 = s.pts; await act('sell'); let s2 = await st(a.uid); check(s2.tier === 1 && s2.pts === p0 && /again/i.test(s2.text), 'one sell press only asks');
  await act('sell'); s2 = await st(a.uid); check(s2.tier === -1 && s2.pts === p0 + s.sell && s2.towers === s.towers - 1 && !s2.shown, `the second sells it for ${s.sell} ★ and frees a slot`);
  if (!touch) {
    const b = await put('stone_wall'); await until(b.uid); await act('open');
    await pg.evaluate(() => { window.__overrun.ov.me.points = 5; }); await act('0'); s = await st(b.uid); check(s.tier === 0 && s.pts === 5, 'no points: refused, nothing is spent');
    const x = await pg.evaluate((uid) => { const ov = window.__overrun.ov, t = window.__game.g.towers.find((q) => q.uid === uid), u = ov.me.unit, ox = u.x; ov.me.points = 5000; const own = t.owner; t.owner = 7; const other = ov.action(ov.me.pid, 'sell', { uid }); t.owner = own; u.x += ov.px(40); const far = ov.action(ov.me.pid, 'upgrade', { uid, b: 0 }); u.x = ox; return { other, far, bad: ov.action(ov.me.pid, 'sell', { uid: -1 }), tier: t.tier }; }, b.uid);
    check(!!x.other && !!x.far && !!x.bad && x.tier === 0, `host refuses other players' towers, far ones and unknown ids (${x.other} / ${x.far} / ${x.bad})`);
    const pd = await pg.evaluate((uid) => { // controller: Y upgrades, D-pad down twice sells (standard mapping: 3 = Y, 13 = down)
      const c = window.__possess.cur, g = window.__game.g, on = (b) => c.padInput({ lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, pressed: (x) => x === b }, 0.016), t = g.towers.find((q) => q.uid === uid);
      window.__possess.cur.towerMenu.toggle(false); on(13); on(3); const t0 = t.tier; on(1); const shut = !c.towerMenu.open && !!window.__possess.cur; on(3); on(3); const tier = t.tier; on(13); const still = g.towers.includes(t); on(13); return { t0, shut, tier, still, gone: !g.towers.includes(t) }; }, b.uid);
    check(pd.t0 === 0 && pd.shut && pd.tier === 1 && pd.still && pd.gone, `controller: Y opens, B closes, Y upgrades, D-pad down twice sells (${JSON.stringify(pd)})`);
    const e = await put('stone_wall'); await until(e.uid);
    await pg.evaluate(() => { const c = window.__possess.cur; c.yaw += Math.PI; }); check(await pg.waitForFunction(() => document.querySelector('.ps-tower').hidden, null, { timeout: 15000 }).then(() => true, () => false), 'looking away closes the panel ' + JSON.stringify(await pg.evaluate(() => { const m = window.__possess.cur.towerMenu.focus, u = window.__overrun.ov.me.unit; return m && { id: m.data.id, d: Math.hypot(m.x - u.x, m.y - u.y) }; })));
  }
  check(!errs.length, 'no page errors' + (errs[0] ? ': ' + errs[0] : '')); await ctx.close();
}
try { await Promise.all([run('morro', 1100, 680, false), run('tropical', 667, 375, true)]); await Promise.all([run('tropical', 1100, 680, false), run('morro', 844, 390, true)]); }
catch (e) { fail++; console.log('  ✗', String(e).slice(0, 400)); } finally { await br.close(); srv.kill(); }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
