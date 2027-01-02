// Survival events in timed Overrun (t143): supply drops, hive surges, the Hive Brute, the Final Surge.
//   Drives the event clock through test hooks (landDrop / surgeNow / setTime) and checks the sim, the HUD and the
//   first-person crate, and that the end screen counts surges held and drops opened.
// Usage: npm run build && node tests/e2e_survival.mjs [--url http://localhost:4173/] [--no-shots]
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
const OUT = path.join(ROOT, 'screenshots', 'survival'); mkdirSync(OUT, { recursive: true });
let srv = null, base = urlArg;
if (!base) {
  const port = 4800 + Math.floor(Math.random() * 500);
  srv = spawn('python3', ['-m', 'http.server', String(port), '-d', process.env.DIST ?? path.join(ROOT, 'dist')], { stdio: 'ignore' });
  base = `http://127.0.0.1:${port}/`;
  await new Promise((r) => setTimeout(r, 800));
}
let fails = 0, passes = 0;
const check = (ok, msg) => { if (ok) { passes++; console.log('  ✓', msg); } else { fails++; console.log('  ✗', msg); } };
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 }, deviceScaleFactor: 1 });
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
const ev = () => E(() => window.__overrun.events());
const me = () => E(() => window.__overrun.state().players.find((p) => !p.bot));
const feedHas = (re) => E((src) => window.__overrun.ov.feed.some(([, t]) => new RegExp(src).test(t)), re.source); // the last six lines said (on screen they fade after a few seconds, sooner than a slow machine looks)
// every banner since the last look: on a slow machine one can come and go, or give way to the next, between two looks
const watchBanners = () => E(() => { const b = document.getElementById('ov-banner'), L = (window.__banners = []), add = () => { if (!b.hidden && L.at(-1) !== b.textContent) L.push(b.textContent); }; add(); new MutationObserver(add).observe(b, { childList: true, subtree: true, characterData: true, attributes: true }); });
const bannerHas = (re) => until((src) => { const L = window.__banners, i = L.findIndex((t) => new RegExp(src).test(t)); if (i >= 0) L.splice(0, i + 1); return i >= 0; }, 12000, re.source);
/** open the drop with Math.random pinned so the boon is `b` (fury / strike / medic / turret) */
const openWith = (b) => E((b) => { const k = ['fury', 'strike', 'medic', 'turret'].indexOf(b), r0 = Math.random; Math.random = () => (k + 0.5) / 4; try { return window.__overrun.buy('drop'); } finally { Math.random = r0; } }, b);
const toDrop = async () => { const d = (await ev()).drop; await E((d) => window.__overrun.teleport(d.x + 12, d.y), d); await frames(3); return d; };

try {
  console.log('Survival events (timed Overrun)');
  await pg.goto(base); await pg.waitForSelector('#menu-survival', { timeout: 30000 });
  await pg.click('#menu-survival'); await pg.waitForSelector('#ov-solo');
  await pg.selectOption('#ov-map', 'tropical'); await pg.selectOption('#ov-min', '5'); await pg.selectOption('#ov-bots', '0');
  await pg.click('#ov-solo'); await pg.waitForSelector('.ov-pick[data-cls="marine"]');
  check(/supply drops/.test(await E(() => document.getElementById('ov-screen').textContent)), 'the class screen mentions supply drops and surges');
  await pg.click('.ov-pick[data-cls="marine"]');
  check(await until(() => !!window.__possess?.cur, 40000), 'in first person'); await watchBanners();
  await E(() => { window.__overrun.noEvents(true); window.__overrun.killMobs(); });
  const e0 = await ev();
  check(!e0.drop && !e0.surging && e0.dropT > 30 && e0.surgeT > 60, `a calm start: first drop in ${Math.round(e0.dropT)}s, first surge in ${Math.round(e0.surgeT)}s`);

  // ---- supply drop
  const [m0, d, m1] = await E(() => { const o = window.__overrun, a = o.state().mobs, d = o.landDrop(); return [a, d, o.state().mobs]; }); // in one go: the hive keeps coming meanwhile
  const u0 = await me(), dm = Math.hypot(d.x - u0.unit.x, d.y - u0.unit.y) * (await E(() => window.__overrun.ov.S));
  check(!!d && dm >= 17 && dm <= 41, `a supply drop lands ${dm.toFixed(0)} m away`);
  check(m1 - m0 >= 4 && m1 - m0 <= 8, `…with bugs on it (${m1 - m0})`);
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); });
  check(await feedHas(/Supply drop — \d+ m/), '…the feed says how far and which way');
  check(await bannerHas(/SUPPLY DROP/), '…and a banner calls it');
  await frames(3);
  check(await until(() => /📦 \d+ m · \d+s/.test(document.getElementById('ov-event').textContent)), `…the event chip tracks it (“${await E(() => document.getElementById('ov-event').textContent)}”)`);
  const crate = await E(() => { const g = window.__possess.cur.scene.getObjectByName('ov-stations'); let beam = 0; g?.traverse((o) => { if (o.name === 'beam') beam = o.geometry.parameters.height; }); return { n: g?.children.length ?? 0, beam }; });
  check(crate.n === 8 && crate.beam >= 30, `in first person: ${crate.n} stations (six to buy at, the gear station and the crate), the crate under a ${crate.beam} m beam`);
  await E((d) => { window.__overrun.teleport(d.x - 220, d.y + 40); }, d); await pg.waitForTimeout(400);
  await E((d) => { const c = window.__possess.cur; c.aimAt(d.x, d.y, 0); c.pitch = 0.12; }, d); await frames(4); await shot('drop_beam');
  // walk up and press F
  await toDrop();
  check(await until(() => /open the .*Supply Drop/.test(document.getElementById('ov-prompt').textContent) && !document.getElementById('ov-prompt').hidden), 'at the crate: “F open the Supply Drop”');
  await shot('drop_prompt');
  const p0 = (await me()).points;
  await pg.keyboard.press('f'); await frames(3);
  const e1 = await ev(), p1 = (await me()).points;
  check(!e1.drop && e1.dropsOpened === 1 && p1 >= p0 + 100, `F opens it: drop gone, +${p1 - p0} ★`);
  check(await feedHas(/opened the supply drop/), '…the feed says what was inside');

  // ---- each boon
  await E(() => window.__overrun.landDrop()); await toDrop();
  await E(() => window.__overrun.bare()); // (without the rifleman's own Hollow Point)
  check(await openWith('fury') === '', 'boon: Fury');
  const pk = await E(() => window.__overrun.perks());
  check(pk.furyT > 25 && pk.dmg === 2, `…double damage for ${Math.round(pk.furyT)}s (×${pk.dmg})`);
  check(await until(() => /💢/.test(document.getElementById('ov-perks').textContent)), '…and the HUD shows the Fury timer');
  await E(() => window.__overrun.landDrop()); const ds = await toDrop();
  await E(() => window.__overrun.spawnNear('hunter', 4, 90));
  check(await openWith('strike') === '', 'boon: airstrike');
  await frames(2);
  const left = await E(() => window.__overrun.state().mobs);
  check(left === 0, `…it wipes the bugs on the crate (${left} left)`);
  await E(() => window.__overrun.landDrop()); await toDrop();
  await E(() => { const u = window.__overrun.ov.me.unit; u.health.hp = 20; });
  check(await openWith('medic') === '', 'boon: field medic');
  const hm = await me();
  check(hm.unit.hp >= hm.unit.max - 1, `…full health (${hm.unit.hp}/${hm.unit.max})`);
  const t0 = (await me()).towers; let opened = false;
  for (let i = 0; i < 5 && (await me()).towers === t0; i++) { await E(() => window.__overrun.landDrop()); await toDrop(); opened = await openWith('turret') === ''; } // about 1 crate in 10 lands where no turret fits (it gives Fury instead)
  check(opened, 'boon: auto MG');
  const tw = await E(() => window.__overrun.state().towers);
  check((await me()).towers === t0 + 1 && tw.some((t) => t.id === 'unsc_autoturret'), '…a free Auto MG on the spot');
  // left alone, the hive takes it
  await E(() => { window.__overrun.landDrop(); window.__overrun.noEvents(false); window.__overrun.ov.drop.t = 0.2; });
  await pg.waitForFunction(() => !window.__overrun.ov.drop, null, { timeout: 15000 }).catch(() => {}); await E(() => window.__overrun.noEvents(true));
  check(!(await ev()).drop && await feedHas(/hive took the supply drop/), 'an unopened drop is lost after a while');

  // ---- surge with a Brute
  await E(() => { window.__overrun.noSpawn(false); window.__overrun.noEvents(false); window.__overrun.surgeNow(2); });
  check(await until(() => window.__overrun.events().surging), 'a hive surge starts');
  await E(() => window.__overrun.noSpawn(true));
  const s1 = await ev();
  check(s1.surgeN === 2 && !!s1.brute && s1.brute.max >= 340 * 6, `…surge 2 is led by a Hive Brute (${s1.brute?.id}, ${s1.brute?.max} HP)`);
  check(await bannerHas(/HIVE SURGE/), '…banner: HIVE SURGE');
  check(await until(() => !document.getElementById('ov-boss').hidden), '…and the Brute gets a health bar');
  check(/SURGE \d+s/.test(await E(() => document.getElementById('ov-event').textContent)), '…the chip counts the surge down');
  await E((b) => { window.__overrun.teleport(b.x + 160, b.y); }, s1.brute); await pg.waitForTimeout(500);
  await E(() => { const c = window.__possess.cur, b = window.__overrun.ov.brute; c.aimAt(b.x, b.y, 0); c.pitch = 0.05; window.__overrun.ov.brute.ov.biteCd = 99; }); await frames(4); await shot('brute');
  const pb = (await me()).points;
  await E(() => { const b = window.__overrun.ov.brute, u = window.__overrun.ov.me.unit; b.lastUnitSrc = u; b.takeDamage(window.__game.g, 1e7, 'sharp', null, { src: u }); });
  check(await until(() => !window.__overrun.events().brute), 'the Brute goes down');
  const pa = (await me()).points;
  check(pa - pb >= 400, `…for a +${pa - pb} ★ bounty`);
  check(await feedHas(/Hive Brute is down/), '…the feed calls it');
  await E(() => { window.__overrun.killMobs(); window.__overrun.ov.surgeLeft = 0.1; });
  check(await until(() => window.__overrun.events().surgesHeld === 1), 'the surge ends: held');
  check(await bannerHas(/SURGE HELD/), '…banner: SURGE HELD');
  check(!(await ev()).surging, '…and the spawns calm down again');

  // ---- the Final Surge, then the win screen
  await E(() => { window.__overrun.noSpawn(false); window.__overrun.setTime(58); });
  check(await until(() => window.__overrun.events().final), 'the last minute is the Final Surge');
  check(await bannerHas(/FINAL SURGE/), '…banner: FINAL SURGE');
  check(!!(await ev()).brute, '…with a Brute of its own');
  await E(() => { window.__overrun.noSpawn(true); window.__overrun.killMobs(); window.__overrun.setTime(0); });
  check(await until(() => /surge held/.test(document.getElementById('ov-screen').textContent ?? ''), 8000), `the end screen counts it (“${(await E(() => document.querySelector('#ov-screen .ov-sub')?.textContent ?? '')).trim()}”)`);
  await shot('end');
} catch (e) { fails++; console.error('ERROR', e); }
const bad = errs.filter((e) => !/WebGL|GPU|favicon|net::|Failed to load resource|AudioContext/i.test(e));
check(bad.length === 0, `no page errors${bad.length ? ': ' + bad.slice(0, 3).join(' | ') : ''}`);
console.log(`\n${passes} passed, ${fails} failed`);
await browser.close(); srv?.kill(); process.exit(fails ? 1 : 0);
