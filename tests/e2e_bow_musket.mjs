// t221: Rangers draw and loose a bow, musketeers fire one ball, ram the next and thrust the bayonet; by mouse and keys, thumb or pad.
// Usage: DIST=<plain build> OUT=<dir> node tests/e2e_bow_musket.mjs [tropical|morro] [desk|touch|pad] [bow|musket]
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright');
const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url))), [map = 'tropical', mode = 'desk', only = ''] = process.argv.slice(2), touch = mode === 'touch', pad = mode === 'pad';
const DIST = process.env.DIST ?? path.join(ROOT, 'dist'), OUT = process.env.OUT ?? path.join(ROOT, 'screenshots', 'bow_musket'); mkdirSync(OUT, { recursive: true });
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
const stab = async () => { if (pad) { await btn(5, true); await pg.waitForTimeout(250); return btn(5, false); } if (touch) return E(() => document.getElementById('ps-tsword').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))); return pg.keyboard.press('c'); };
const W = () => E(() => { const c = window.__possess.cur, u = c.obj; return { kind: c.vm.kind, shots: c.shots, cd: u.cooldown, bowT: u.bowT, ...(c.old?.state() ?? {}) }; });
/** Possess a fresh squad of `id` at `tier`. */
const enter = async (id, tier) => {
  await E(([id, tier]) => { const T = window.__game, g = T.g, p = g.paths[0], q = p.at(p.length * 0.6); window.__possess?.cur?.exit(); T.addCredits(9000); g.techBonus = 9; const o = g.unitTier.bind(g); (window.__tiers ??= {})[id] = tier; if (!g.__t) { g.__t = 1; g.unitTier = (x) => window.__tiers[x] ?? o(x); } g.deployCd = {}; T.deploy(id, q.x, q.y + 30); T.selectSquad(g.squads.length - 1); }, [id, tier]);
  await until(() => window.__game.g.squads.at(-1).units.every((u) => u.dropT <= 0)); await pg.waitForTimeout(300); await E(() => document.querySelector('#sp-possess')?.click());
  const ok = await until((id) => window.__possess?.cur?.obj?.data?.id === id && !!window.__possess.cur.old, id, 40000); await until(() => window.__possess.cur.curtainDone, null, 12000);
  await E(() => { const c = window.__possess.cur, u = c.obj; for (const q of c.g.squads) for (const x of q.units) x.holdFire = x !== u; u.health.setBase(9999, 0); u.health.hp = 9999; }); return ok;
};
/** One still target `m` metres down the crosshair; everything else goes. */
const target = (m, hp = 1e6) => E(([m, hp]) => { const c = window.__possess.cur, g = c.g, o = c.obj, S = g.map.mpp ?? 0.05; for (const e of g.enemies) e.alive = false; const e = window.__mk(); const a = window.__aim ?? 0; e.x = o.x + Math.cos(a) * m / S; e.y = o.y + Math.sin(a) * m / S; e.hp = e.maxHp = hp; e.stunT = 1e4; e.speedK = 0; window.__e = e; window.__look = () => c.aimAt(e.x, e.y, c.ey(e)); window.__look(); }, [m, hp]);
const look = () => E(() => window.__look()); // (a headless mouse press can jerk a locked pointer)
const lost = () => E(() => window.__e.maxHp - window.__e.hp);
try {
  await pg.goto(`http://127.0.0.1:${port}/?fpq=low`); await pg.waitForSelector('#menu-defense:not([disabled])'); await pg.click('#menu-defense'); await pg.click(`#maps [data-map=${map}]`); await pg.waitForFunction(() => window.__game?.freeCells);
  await E(() => { const T = window.__game.g, mu = T.manualUnitAttack.bind(T); window.__arrows = 0; T.manualUnitAttack = (u, t) => { mu(u, t); if (T.projectiles.at(-1)?.o.kind === 'arrow') window.__arrows++; }; window.__mk = () => { const g = window.__game.g; g.spawnEnemy('scavenger', 0); return g.enemies.at(-1); }; });
  if (touch || pad) await E(() => document.body.dispatchEvent(new Event('x'))); else await pg.mouse.move(400, 230);

  if (only !== 'musket') for (const tier of pad || touch ? [1] : [0, 2]) {
    check(await enter('ranger', tier), `ranger tier ${tier + 1} holds a bow`); check((await W()).kind === 'own_bow', 'the view model is the bow'); await shot('bow' + tier + '_idle');
    const n0 = (await W()).shots; await fire(true); check(await until(() => window.__possess.cur.old.state().draw > 0.97), 'holding fire draws it to the cheek'); await pg.waitForTimeout(400); const h = await W(); check(h.shots === n0 && h.arrow, 'and holds it there: nothing is shot yet'); await shot('bow' + tier + '_full');
    await fire(false); check(await until((n) => window.__possess.cur.shots === n + 1, n0), 'letting go looses one arrow'); check(await until(() => window.__arrows > 0), 'an arrow flies');
    check(await until(() => window.__possess.cur.old.state().nock >= 1 && window.__possess.cur.old.state().arrow), 'the next arrow is on the string');
    if (tier === (pad || touch ? 1 : 0)) {
      const hit = async (full) => { await target(9); const s = (await W()).shots; await until(() => window.__possess.cur.obj.cooldown <= 0); await E(() => { Math.random = () => 0.5; }); /* no lucky crits */ if (full) { await trig(true); await until(() => window.__possess.cur.old.state().draw > 0.99); await look(); await trig(false); } else { // a tap: let go after a single step of the game, however long this machine's frames are
          await E(() => { const u = window.__possess.cur.obj, f = u.updateManual; let done = false; u.updateManual = function (...a) { if ((done ||= this.bowT > 0)) this.manual = { ...this.manual, fire: false }; return f.apply(this, a); }; });
          await trig(true); await until((n) => window.__possess.cur.shots > n, s); await trig(false); await E(() => { delete window.__possess.cur.obj.updateManual; });
        } await until((n) => window.__possess.cur.shots > n, s); await until(() => window.__e.hp < window.__e.maxHp, null, 5000); await pg.waitForTimeout(150); if (process.env.DBG) console.log(await E(() => { const c = window.__possess.cur, u = c.obj, e = window.__e; return JSON.stringify({ locked: c.locked, shots: c.shots, yaw: c.yaw, pitch: c.pitch, alive: e.alive, d: Math.hypot(e.x - u.x, e.y - u.y), man: { ...u.manual, target: u.manual?.target?.data?.id }, proj: c.g.projectiles.length, paused: c.g.paused, wb: c.wallBlocks }); })); return lost(); };
      const snap = await hit(false), full = await hit(true); check(snap > 0 && full > snap * 1.5, `a full draw hits much harder than a snap shot (${full.toFixed(1)} / ${snap.toFixed(1)})`);
      await E(() => { for (const e of window.__game.g.enemies) e.alive = false; const c = window.__possess.cur; c.pitch = -0.35; }); await trig(true); await E(() => { window.__possess.cur.pitch = -0.35; }); await until(() => window.__possess.cur.old.state().draw > 0.6); await trig(false); check(await until(() => window.__possess.cur.shotFx.stuck?.count > 0), 'a miss stays stuck in the ground');
    }
  }
  if (only !== 'bow') for (const tier of pad || touch ? [2] : [2, 3]) {
    check(await enter('line_watch', tier), `line watch tier ${tier + 1} holds a musket`); check((await W()).kind === 'own_musket', 'the view model is the bayonet musket'); await shot('musket' + tier + '_idle');
    if (touch) check(await E(() => { const b = document.getElementById('ps-tsword'); return !b.hidden && b.offsetWidth > 0 && /STAB/.test(b.innerText); }), 'the STAB button is there');
    await target(9); const s0 = (await W()).shots; await trig(true); await look(); check(await until((n) => window.__possess.cur.shots > n, s0), 'a ball'); check(await until(() => window.__e.hp < window.__e.maxHp, null, 5000), `it hits (${(await lost()).toFixed(1)})`);
    check(await until(() => { const l = window.__possess.cur.old.state().load; return l > 0.36 && l < 0.7; }), 'then the ramrod'); await shot('musket' + tier + '_ram');
    const gap = await E(async () => { const c = window.__possess.cur, u = c.obj; let game = 0, last = c.shots, t = [], cd = u.cooldown; const f = u.updateManual; u.updateManual = function (...a) { game += a[1]; const r = f.apply(this, a); if (this.cooldown > cd + 0.5) t.push(game); cd = this.cooldown; return r; }; const t0 = performance.now(); while (t.length < 2 && performance.now() - t0 < 25000) await new Promise((r) => setTimeout(r, 50)); delete u.updateManual; void last; return t.length < 2 ? 0 : t[1] - t[0]; });
    check(gap > 1.2 && gap < 2.2, `held down, it fires again only once it is loaded (${gap.toFixed(2)} s)`); await trig(false);
    await target(2.2); const hp0 = await lost(); await stab(); check(await until(() => window.__possess.cur.old.state().stab > 0.12), 'the bayonet goes out'); await shot('musket' + tier + '_stab'); check(await until((h) => window.__e.maxHp - window.__e.hp > h, hp0, 5000), `and runs it through (${((await lost()) - hp0).toFixed(1)})`);
    check(await until(() => window.__possess.cur.old.state().stab < 0), 'and comes back');
    await target(12); const h1 = await lost(); await stab(); await pg.waitForTimeout(900); check((await lost()) === h1, 'out of reach it hits nothing');
  }
  if (mode === 'desk' && only !== 'bow') { // upgraded while you hold it: longsword and shield become a musket
    await E(() => window.__possess.cur.exit()); await E(() => { window.__tiers.line_watch = 1; }); const T = await E(() => { const T = window.__game, g = T.g, p = g.paths[0], q = p.at(p.length * 0.6); g.deployCd = {}; T.deploy('line_watch', q.x, q.y + 30); T.selectSquad(g.squads.length - 1); return 1; }); void T; await pg.waitForTimeout(700); await E(() => document.querySelector('#sp-possess')?.click());
    check(await until(() => /^melee/.test(window.__possess?.cur?.vm?.kind ?? ''), null, 30000), 'a knight of the watch has sword and shield'); await E(() => { window.__tiers.line_watch = 2; }); check(await until(() => window.__possess.cur.vm.kind === 'own_musket'), 'upgraded to Musketeer, the musket comes up at once');
  }
  check(!errs.length, 'no page errors ' + errs.slice(0, 2).join(' | '));
} catch (e) { console.log('  ✗', String(e).slice(0, 400)); fails++; await shot('error').catch(() => {}); } finally { await br.close(); srv.kill(); }
console.log(fails ? `${fails} FAILED` : 'ALL OK'); process.exit(fails ? 1 : 0);
