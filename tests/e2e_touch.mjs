// Phone controls in first person (t142): sprint, aim, use (vehicles / buy) and build buttons, plus the controller prompt.
//   Emulates a Pixel 7 in landscape (touch, coarse pointer): every action the keyboard has (Shift, right-click, F, B)
//   has an on-screen button that appears when it applies and does the same thing.
// Usage: npm run build && node tests/e2e_touch.mjs [--url http://localhost:4173/] [--no-shots]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const argv = process.argv.slice(2);
const urlArg = argv.includes('--url') ? argv[argv.indexOf('--url') + 1] : null;
const SHOTS = !argv.includes('--no-shots');
const OUT = path.join(ROOT, 'screenshots', 'touch'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 250); // stays below 5060 / 5061, which Chromium refuses
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const { devices } = createRequire(import.meta.url)('playwright');
const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 });
await ctx.addInitScript(() => { try { localStorage.setItem('bof.tutorialDone', '1'); } catch { /* */ } });
const pg = await ctx.newPage();
const errs = [];
pg.on('pageerror', (e) => errs.push(String(e)));
pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text()); });
const E = (fn, arg) => pg.evaluate(fn, arg);
const shot = async (n) => { if (SHOTS) await pg.screenshot({ path: path.join(OUT, n + '.png') }); };
const until = async (fn, ms = 8000, arg) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await E(fn, arg)) return true; await pg.waitForTimeout(150); } return false; };
const frames = (n = 3) => E((n) => new Promise((r) => { const f = () => (n-- <= 0 ? r() : requestAnimationFrame(f)); requestAnimationFrame(f); }), n);
const st = () => E(() => window.__possess.cur.state());
const vis = (id) => E((id) => { const b = document.getElementById(id); return !!b && !b.hidden && b.offsetWidth > 0; }, id);
const tap = async (id) => { const b = await pg.$('#' + id); const r = await b.boundingBox(); await pg.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await frames(2); };
// drive the move stick with pointer events (touchscreen.tap can't hold and drag)
const stick = (phase, dx = 0, dy = 0) => E(([phase, dx, dy]) => {
  const el = document.getElementById('ps-touch'), x0 = 110, y0 = innerHeight - 110;
  el.dispatchEvent(new PointerEvent('pointer' + phase, { pointerId: 41, pointerType: 'touch', clientX: x0 + dx, clientY: y0 + dy, bubbles: true }));
}, [phase, dx, dy]);

try {
  console.log('Phone controls (Pixel 7 landscape)');
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'morro'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]'); await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person');
  const cur0 = await E(() => { const c = document.getElementById('ps-curtain'); return c ? { pe: getComputedStyle(c).pointerEvents, z: +getComputedStyle(c).zIndex } : null; });
  check(!cur0 || (cur0.pe === 'none' && cur0.z > 3), `the deploy curtain covers the load without eating taps (${JSON.stringify(cur0)})`);
  check(await until(() => !document.getElementById('ps-curtain'), 30000), '…and lifts once the scene is in (or after its 9 s cap)');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  check((await st()).touch, 'touch controls are on');
  await frames(3);
  check(await vis('ps-fire') && await vis('ps-tsprint') && await vis('ps-tads') && await vis('ps-tbuild'), 'FIRE, SPRINT, AIM and BUILD buttons are on screen');
  check(!(await vis('ps-tuse')), 'USE is hidden with nothing in reach');
  await shot('buttons');

  // sprint: arm, move, it runs; let go, it ends
  await tap('ps-tsprint');
  check((await st()).feel.sprintOn, 'SPRINT arms a sprint');
  await stick('down'); await stick('move', 0, -30); await frames(6);
  const s1 = await st();
  check(s1.feel.sprintOn && s1.feel.sprint > 0.3, `…moving forward, you run (sprint pose ${s1.feel.sprint})`);
  await stick('up'); await frames(3);
  check(!(await st()).feel.sprintOn, '…letting go of the stick ends it');
  // the stick pushed to its top edge sprints on its own
  await stick('down'); await stick('move', 0, -60); await frames(3);
  check((await st()).feel.sprintOn, 'pushing the stick all the way forward sprints too');
  await stick('up'); await frames(3);

  // aim
  await tap('ps-tads'); await frames(4);
  const a1 = await st();
  check(a1.adsActive && await E(() => document.getElementById('ps-tads').classList.contains('on')), `AIM raises the sights (fov ${a1.fov})`);
  await tap('ps-tads'); await frames(2);
  check(!(await st()).adsActive, '…tap again to lower them');

  // vehicle: walk up to a parked buggy, USE enters, USE exits
  const pk = await E(() => { const p = window.__game.g.parked[0]; return p ? { x: p.x, y: p.y, kind: p.kind } : null; });
  check(!!pk, `a parked vehicle by the spawn (${pk?.kind})`);
  if (pk) {
    await E((p) => window.__overrun.teleport(p.x + 14, p.y), pk); await pg.waitForTimeout(600); await frames(3);
    const lab = await E(() => document.getElementById('ps-tuse').textContent);
    check(await vis('ps-tuse') && /Enter/.test(lab), `next to it, USE appears (“${lab}”)`);
    check(!(await vis('ps-veh')), '…in place of the keyboard prompt');
    const over = await E(() => { const u = document.getElementById('ps-tuse').getBoundingClientRect(); return ['ps-fire', 'ps-tsprint', 'ps-tads', 'ps-tbuild', 'ps-joy'].filter((id) => { const b = document.getElementById(id)?.getBoundingClientRect(); return b && b.width && !(b.right < u.left || b.left > u.right || b.bottom < u.top || b.top > u.bottom); }); });
    check(over.length === 0, `…without covering another button${over.length ? ': ' + over.join(', ') : ''}`);
    await shot('use_enter');
    await tap('ps-tuse'); await pg.waitForTimeout(600); await frames(3);
    const v1 = await st();
    check(v1.veh, `tapping USE gets you in (${v1.unitId})`);
    check(!(await vis('ps-tsprint')) && !(await vis('ps-tads')), '…no sprint / aim buttons while driving');
    const lab2 = await E(() => document.getElementById('ps-tuse').textContent);
    check(/Exit/.test(lab2), `…and USE now says “${lab2}”`);
    await tap('ps-tuse'); await pg.waitForTimeout(600); await frames(3);
    check(!(await st()).veh, '…tap it again to step out');
  }

  // FIRE: hold to shoot, drag the same thumb to aim (mobile-shooter style)
  { const fb = await (await pg.$('#ps-fire')).boundingBox(); const vh = await E(() => innerHeight);
    check(fb.y + fb.height < vh - 60, `FIRE sits up off the bottom edge (bottom at ${Math.round(fb.y + fb.height)} of ${vh})`);
    const cdp = await ctx.newCDPSession(pg); const x0 = fb.x + fb.width / 2, y0 = fb.y + fb.height / 2;
    const cur = () => E(() => ({ yaw: window.__possess.cur.yaw, firing: window.__possess.cur.firing }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 7 }] }); await frames(2);
    const h = await cur();
    for (let k = 1; k <= 8; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 - k * 12, y: y0, id: 7 }] }); await frames(1); }
    const d = await cur();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await frames(2);
    const u = await cur();
    check(h.firing && d.firing && Math.abs(d.yaw - h.yaw) > 0.1, `holding FIRE shoots and dragging it turns the view (yaw ${h.yaw.toFixed(2)} → ${d.yaw.toFixed(2)})`);
    check(!u.firing, '…letting go stops firing'); await cdp.detach(); }

  // build
  await E(() => window.__overrun.addPoints(5000));
  await tap('ps-tbuild'); await frames(3);
  const b1 = await st(), fl = await E(() => document.getElementById('ps-fire').textContent);
  if (!b1.build.active) console.log('    build', JSON.stringify(b1.build), 'unit', await E(() => { const m = window.__overrun.ov.me; return m ? { alive: m.unit?.alive, id: m.unit?.data?.id, pts: m.points } : null; }), 'veh', b1.veh, await E(() => [...document.querySelectorAll('.toast,#toast')].map((t) => t.textContent).join('|')));
  check(b1.build.active && fl === 'BUILD', `BUILD opens the build bar and FIRE becomes “${fl}”`);
  check(!(await vis('ps-tsprint')), '…sprint and aim step aside while building');
  const tip = await E(() => document.querySelector('.ps-build-tip')?.textContent ?? '');
  check(!/Right-click|wheel/.test(tip), `…and the tips talk taps, not mouse (“${tip.slice(0, 60)}”)`);
  const bov = await E(() => { const bar = document.querySelector('.ps-build').getBoundingClientRect(); return ['ps-fire', 'ps-tbuild', 'ps-joy', 'ps-tuse'].filter((id) => { const el = document.getElementById(id); if (!el || el.hidden) return false; const b = el.getBoundingClientRect(); return b.width && !(b.right < bar.left || b.left > bar.right || b.bottom < bar.top || b.top > bar.bottom); }); });
  check(bov.length === 0, `…the tower bar covers no control${bov.length ? ': ' + bov.join(', ') : ''}`);
  await shot('build');
  // tapping a tower card picks it (the look layer used to sit on top of the bar and swallow the tap)
  const card = await E(() => { const b = document.querySelectorAll('.ps-build [data-i]')[2]; if (!b) return null; const q = b.getBoundingClientRect(); const x = q.x + q.width / 2, y = q.y + q.height / 2; return { x, y, hit: !!document.elementFromPoint(x, y)?.closest('.ps-build') }; });
  const id0 = (await st()).build.id;
  if (card) { await pg.touchscreen.tap(card.x, card.y); await frames(3); }
  const id1 = (await st()).build.id;
  check(!!card && card.hit && id1 !== id0, `tapping a tower card picks it (${id0} → ${id1})`);
  const far = await E(() => { const r = document.querySelector('.ps-build .row'); r.scrollLeft = 9999; const b = [...r.querySelectorAll('[data-i]')].pop().getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, pan: getComputedStyle(r).touchAction }; });
  await pg.touchscreen.tap(far.x, far.y); await frames(3);
  check(far.pan === 'pan-x' && (await st()).build.id === 'langstrom_beebox', `the row swipes to the last tower and a tap picks it (${(await st()).build.id})`);
  // t192: the 22-tower bar on common phone sizes: one row, clear of every control, a real finger swipe brings each tower on screen
  const sw = await ctx.newCDPSession(pg), vp0 = pg.viewportSize();
  for (const [width, height] of [[844, 390], [667, 375]]) {
    await sw.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true }); await frames(3);
    const g0 = await E(() => { const r = document.querySelector('.ps-build .row'); r.scrollLeft = 0; const bar = document.querySelector('.ps-build').getBoundingClientRect(), q = r.getBoundingClientRect();
      const hit = ['ps-fire', 'ps-tbuild', 'ps-joy', 'ps-tuse'].filter((id) => { const el = document.getElementById(id); if (!el) return false; const h = el.hidden; el.hidden = false; const b = el.getBoundingClientRect(); el.hidden = h; return b.width && !(b.right < bar.left || b.left > bar.right || b.bottom < bar.top || b.top > bar.bottom); });
      return { hit, bottom: Math.round(bar.bottom), x: q.right - 30, y: q.top + q.height / 2, rows: new Set([...r.children].map((b) => b.offsetTop)).size }; });
    check(!g0.hit.length && g0.rows === 1 && g0.bottom < height / 2, `${width}x${height}: one row, above the crosshair, covers no control${g0.hit.length ? ': ' + g0.hit.join(', ') : ''}`);
    const seen = new Set(), note = async () => (await E(() => { const r = document.querySelector('.ps-build .row').getBoundingClientRect(); return [...document.querySelectorAll('.ps-build [data-i]')].filter((b) => { const q = b.getBoundingClientRect(); return q.left >= r.left - 1 && q.right <= r.right + 1; }).map((b) => +b.dataset.i); })).forEach((i) => seen.add(i));
    await note();
    for (let n = 0; n < 12 && seen.size < 22; n++) { const T = (type, x) => sw.send('Input.dispatchTouchEvent', { type, touchPoints: x == null ? [] : [{ x, y: g0.y, id: 9 }] });
      await T('touchStart', g0.x); for (let k = 1; k <= 8; k++) { await T('touchMove', g0.x - k * 25); await frames(1); } await T('touchEnd'); await pg.waitForTimeout(300); await note(); }
    check(seen.size === 22, `…swiping shows all 22 towers (${seen.size})`);
    await shot(`build_${width}`);
  }
  await sw.send('Emulation.setDeviceMetricsOverride', { ...vp0, deviceScaleFactor: 1, mobile: true }); await sw.detach(); await frames(3);
  await tap('ps-tbuild'); await frames(2);
  check(!(await st()).build.active && await E(() => document.getElementById('ps-fire').textContent) === 'FIRE', 'tap BUILD again to close it');

  // the controller: the vehicle prompt shows Ⓨ (not F) once a pad is in use
  const pad = await E(() => { document.body.classList.add('pad-on'); const k = document.createElement('div'); k.className = 'ps-veh'; k.innerHTML = '<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> enter X'; document.getElementById('possess-root')?.append(k); const kb = k.querySelectorAll('kbd'); const r = [getComputedStyle(kb[0]).display, getComputedStyle(kb[1]).display]; k.remove(); document.body.classList.remove('pad-on'); return r; });
  check(pad[0] === 'none' && pad[1] !== 'none', `with a controller the vehicle prompt reads Ⓨ (F ${pad[0]}, Ⓨ ${pad[1]})`);
} catch (e) { fails++; console.error('ERROR', e); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
