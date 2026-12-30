// t254: the Paladin swings a warhammer behind a shield and the Monkey Soldiers throw darts, seen through their own eyes.
// Usage: DIST=<plain build> OUT=<dir> node tests/e2e_hammer_dart.mjs [tropical|morro] [desk|touch|pad]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), [map = 'tropical', mode = 'desk'] = process.argv.slice(2), touch = mode === 'touch', pad = mode === 'pad';
const DIST = process.env.DIST ?? path.join(ROOT, 'dist'), OUT = process.env.OUT ?? path.join(ROOT, 'screenshots', 'hammer_dart'); mkdirSync(OUT, { recursive: true });
const port = 4300 + Math.floor(Math.random() * 400), srv = spawn('python3', ['-m', 'http.server', String(port), '-d', DIST], { stdio: 'ignore' }); await new Promise((r) => setTimeout(r, 700));
let fails = 0; const check = (ok, m) => { console.log(ok ? '  ✓' : '  ✗', m); if (!ok) fails++; };
const br = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await br.newContext(touch ? { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true } : { viewport: { width: 800, height: 460 } });
await ctx.addInitScript((pad) => { localStorage.setItem('bof.tutorialDone', '1'); if (!pad) return; const b = Array.from({ length: 17 }, () => ({ pressed: false, value: 0, touched: false })); window.__testPad = { id: 'test (STANDARD GAMEPAD)', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: b, timestamp: 1 }; navigator.getGamepads = () => [window.__testPad]; }, pad);
const pg = await ctx.newPage(), errs = []; pg.on('pageerror', (e) => errs.push(String(e)));
const E = (f, a) => pg.evaluate(f, a), shot = (n) => pg.screenshot({ path: path.join(OUT, `${map}_${mode}_${n}.png`) });
const until = async (f, a, ms = 12000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await E(f, a)) return true; await pg.waitForTimeout(60); } return false; };
const btn = (i, on) => E(([i, on]) => { const b = window.__testPad.buttons[i]; b.pressed = b.touched = on; b.value = +on; window.__testPad.timestamp++; }, [i, on]);
const fire = async (down) => { if (pad) return btn(7, down); if (touch) return E((t) => { const b = document.getElementById('ps-fire'), r = b.getBoundingClientRect(); b.dispatchEvent(new PointerEvent(t, { pointerId: 7, pointerType: 'touch', clientX: r.x + 20, clientY: r.y + 20, bubbles: true, cancelable: true })); }, down ? 'pointerdown' : 'pointerup'); return down ? pg.mouse.down() : pg.mouse.up(); };
/** The trigger alone, without a mouse event: headless Chrome jerks a locked pointer on every press and release. */
const trig = (on) => (mode === 'desk' ? E((on) => { window.__possess.cur.firing = on; }, on) : fire(on));
const W = () => E(() => { const c = window.__possess.cur, u = c.obj; return { kind: c.vm.kind, shots: c.shots, cd: u.cooldown, bowT: u.bowT, ...(c.old?.state() ?? {}) }; });
/** Possess a fresh squad of `id` at `tier`. */
const enter = async (id, tier) => {
  await E(([id, tier]) => { const T = window.__game, g = T.g, p = g.paths[0], q = p.at(p.length * 0.6); window.__possess?.cur?.exit(); T.addCredits(9000); g.techBonus = 9; const o = g.unitTier.bind(g); (window.__tiers ??= {})[id] = tier; if (!g.__t) { g.__t = 1; g.unitTier = (x) => window.__tiers[x] ?? o(x); } g.deployCd = {}; T.deploy(id, q.x, q.y + 30); T.selectSquad(g.squads.length - 1); }, [id, tier]);
  await until(() => window.__game.g.squads.at(-1).units.every((u) => u.dropT <= 0)); await pg.waitForTimeout(300); await E(() => document.querySelector('#sp-possess')?.click());
  const ok = await until((id) => window.__possess?.cur?.obj?.data?.id === id && /^(melee_|own_)/.test(window.__possess.cur.vm.kind), id, 40000); await until(() => window.__possess.cur.curtainDone, null, 12000);
  await E(() => { const c = window.__possess.cur, u = c.obj; for (const q of c.g.squads) for (const x of q.units) x.holdFire = x !== u; u.health.setBase(9999, 0); u.health.hp = 9999; }); return ok;
};
/** One still target `m` metres down the crosshair; everything else goes. */
const target = (m, hp = 1e6) => E(([m, hp]) => { const c = window.__possess.cur, g = c.g, o = c.obj, S = g.map.mpp ?? 0.05; for (const e of g.enemies) e.alive = false; const e = window.__mk(); const a = window.__aim ?? 0; e.x = o.x + Math.cos(a) * m / S; e.y = o.y + Math.sin(a) * m / S; e.hp = e.maxHp = hp; e.stunT = 1e4; e.speedK = 0; window.__e = e; window.__look = () => c.aimAt(e.x, e.y, c.ey(e)); window.__look(); }, [m, hp]);
const look = () => E(() => window.__look()); // (a headless mouse press can jerk a locked pointer)
const lost = () => E(() => window.__e.maxHp - window.__e.hp);
try {
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-defense:not([disabled])'); await pg.click('#menu-defense'); await pg.click(`#maps [data-map=${map}]`); await pg.waitForFunction(() => window.__game?.freeCells);
  await E(() => { window.__mk = () => { const g = window.__game.g; g.spawnEnemy('scavenger', 0); return g.enemies.at(-1); }; });
  if (touch || pad) await E(() => document.body.dispatchEvent(new Event('x'))); else await pg.mouse.move(400, 230);
  for (const tier of [0, 2]) {
    check(await enter('paladin', tier), `a paladin of step ${tier + 1} stands ready`); const w = await W(); check(w.kind === 'melee_paladin', 'with the warhammer and a shield in hand: ' + w.kind);
    await target(1.6); await look(); await trig(true); const hit = await until(() => window.__e.maxHp - window.__e.hp > 0, null, 20000); await shot(`hammer${tier}`); await trig(false); check(hit, `the hammer hits what stands in front (${Math.round(await lost())} damage)`);
    await E(() => window.__possess.cur.melee.guard('test', true)); check(await until(() => (window.__possess.cur.obj.mel?.block ?? 0) > 0.9, null, 15000), 'the shield comes up'); await shot(`shield${tier}`); await E(() => window.__possess.cur.melee.guard('test', false));
  }
  for (const tier of [0, 1, 2]) {
    check(await enter('monkey_soldier', tier), `a monkey soldier of step ${tier + 1} stands ready`); const w = await W(); check(w.kind === 'own_dart' && w.arm === 'dart' && w.dart, 'with a dart in the throwing hand: ' + w.kind); await shot(`dart${tier}`);
    await target(12); await look(); const n = w.shots; await trig(true); const thrown = await until((n) => window.__possess.cur.shots > n, n, 20000); await shot(`throw${tier}`); await trig(false); check(thrown, 'it is thrown'); check(await until(() => window.__e.maxHp - window.__e.hp > 0, null, 20000), 'and hits'); check(await until(() => window.__possess.cur.old?.state().dart, null, 15000), 'the next one is in hand');
  }
  check(!errs.length, 'no page errors ' + errs.slice(0, 2).join(' | '));
} catch (e) { console.log('  ✗', String(e).slice(0, 400)); fails++; await shot('error').catch(() => {}); } finally { await br.close(); srv.kill(); }
console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
