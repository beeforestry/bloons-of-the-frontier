// t255 + t256, without a browser: the landing spot that ends a match against the clock, and the Shield Warden's shield. npx tsx tests/uplink_unit.ts [map]      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { UPLINK } from '../src/overrun/uplink';
import { SHIELD_OV } from '../src/overrun/data';
import { SHELL, plateState, shellMesh, shellPlates, shellStage } from '../src/fps/shellMesh';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const D = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

{ // the shell: 92 plates less those under the ground; every look has fewer than the one before; no broken numbers
  const P = shellPlates(), left = Array.from({ length: SHELL.stages }, (_, s) => P.filter((p) => plateState(p, s) !== 'gone').length);
  assert(P.length > 60 && P.length <= 92 && P.every((p) => p.rim.length === 5 || p.rim.length === 6), `${P.length} plates`); assert.equal(left[0], P.length); assert(left.every((n, i) => !i || n <= left[i - 1]) && left[SHELL.stages - 1] < P.length * 0.6 && left[SHELL.stages - 1] > P.length * 0.25, left.join());
  assert.equal(P.filter((p) => plateState(p, 0) === 'cracked').length, 0, 'whole when it is full'); assert(P.some((p) => plateState(p, 1) === 'cracked'));
  assert.deepEqual([1, 0.9, 0.5, 0.01, 0].map(shellStage), [0, 0, 3, 5, 5]);
  for (let s = 0; s < SHELL.stages; s++) { const m = shellMesh(s); assert(m.pos.every(Number.isFinite) && m.col.every((v) => v >= 0 && v <= 1)); assert.equal(m.pos.length / 3, m.col.length / 4); assert(m.pos.length / 9 < 4000, 'light enough'); }
  console.log(`  shell: ok (${left.join(' > ')} plates)`);
}
for (const map of process.argv[2] ? [process.argv[2]] : ['morro', 'tropical']) {
  const match = (o: { minutes: number; hiveRounds?: boolean; bots?: number; rounds?: boolean }) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); return ov; };
  const run = (ov: Overrun, s: number, stop?: () => boolean) => { for (let t = 0; t < s; t += 1 / 30) { ov.g.update(1 / 30); for (const p of ov.players) if (p.unit) p.unit.health.hp = p.unit.health.max; if (stop?.()) return t; } return Infinity; };
  const go = (ov: Overrun, p: { x: number; y: number }) => { const u = ov.me!.unit!; u.x = p.x; u.y = p.y; u.squad.rally = { x: p.x, y: p.y }; };
  { // it opens with a minute and a half left, somewhere you can walk to, near you
    const ov = match({ minutes: 10 }), g = ov.g, up = ov.uplink; ov.noSpawn = true; run(ov, 1); assert.equal(up.at, null); ov.timeLeft = UPLINK.len + 0.5; const t0 = run(ov, 3, () => !!up.at); assert(t0 < 1.2, 'opens on time');
    const at = up.at!, u = ov.me!.unit!, m = D(at, u) * ov.S; assert(m <= UPLINK.maxM + 1, `${m} m off`); assert(g.walkable(at.x, at.y) && g.grid.isLandAt(at.x, at.y)); assert(ov.feed.some((f) => f[1].includes('rescue flight')));
    let ok = 0; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8, r = ov.px(UPLINK.radiusM * 0.8); if (g.walkable(at.x + Math.cos(a) * r, at.y + Math.sin(a) * r)) ok++; } assert(ok >= 9, `${ok} of 16 ways free in the circle`);
    // nobody in it: the clock crawls; somebody: it runs
    go(ov, { x: at.x + ov.px(UPLINK.radiusM + 6), y: at.y }); let a = ov.timeLeft; run(ov, 4); assert(Math.abs(a - ov.timeLeft - 4 * UPLINK.crawl) < 0.2, `empty: ${(a - ov.timeLeft).toFixed(2)} s in 4`); assert.equal(up.held, 0);
    go(ov, at); a = ov.timeLeft; run(ov, 4); assert(Math.abs(a - ov.timeLeft - 4) < 0.2, `held: ${(a - ov.timeLeft).toFixed(2)} s in 4`); assert.equal(up.held, 1);
    // a guest sees the same
    const guest = new Overrun(new Game(resolveMap(map)), { humans: [0, 1], localPid: 1, bots: 0, minutes: 10 }); guest.applySnap(JSON.parse(JSON.stringify(ov.snapshot())), () => undefined); assert(guest.uplink.at && D(guest.uplink.at, at) < 1 && guest.uplink.held === 1 && Math.abs(guest.uplink.done - up.done) < 0.01);
    // the flight clears what is next to the circle, and lands: that wins the match
    ov.timeLeft = UPLINK.cover - 1; assert(up.flight > 0 && up.flight < 1); const e = ov.spawnMob('charger', ov.landNear({ x: at.x + ov.px(9), y: at.y }), 1); run(ov, 6); assert(up.stats.shots > 0 && !e.alive, 'the flight shoots'); go(ov, at); run(ov, UPLINK.cover + 1, () => ov.phase === 'done'); assert.equal(ov.result, 'survivors'); assert.equal(up.flight, 1);
    console.log(`  ${map} landing spot: ok (${Math.round(m)} m off, ${ok}/16 free)`);
  }
  { const ov = match({ minutes: 3 }); ov.noSpawn = true; run(ov, 1); assert.equal(ov.uplink.opens, 72, 'a short match: a shorter stand'); }
  for (const o of [{ minutes: -1 }, { minutes: 0, hiveRounds: true }, { minutes: 3, rounds: true }]) { const ov = match(o); ov.noSpawn = true; ov.timeLeft = 20; run(ov, 1); assert.equal(ov.uplink.at, null, 'only matches with a clock'); }
  { // AI squadmates hold it by themselves while you wander off
    const ov = match({ minutes: 10, bots: 3 }); ov.noSpawn = true; run(ov, 2); ov.timeLeft = UPLINK.len; run(ov, 0.2); const home = { x: ov.me!.unit!.x, y: ov.me!.unit!.y }, t = run(ov, 40, () => (go(ov, home), ov.uplink.held > 0)); assert(t < 40, 'the squad gets there'); run(ov, 5, () => (go(ov, home), false)); const h: number[] = []; run(ov, 10, () => (go(ov, home), h.push(ov.uplink.held), false)); assert(h.filter((n) => n > 0).length > h.length * 0.9, 'and stays'); console.log(`  ${map} squad: in the circle after ${t.toFixed(0)} s`);
  }
  { // the warden's shield stands up to more than three shots, and comes back if you leave it alone
    const ov = match({ minutes: 10 }), g = ov.g; ov.noSpawn = true; run(ov, 1); const u = ov.me!.unit!, w = ov.spawnMob('warden', ov.landNear({ x: u.x + ov.px(30), y: u.y }), 1), hp = w.hp; assert.equal(w.shield, SHIELD_OV.warden); w.takeDamage(g, 100, 'ballistic', u, { src: u as never }); assert.equal(w.hp, hp, 'health is safe behind it'); assert(Math.abs(w.shield - SHIELD_OV.warden + 100) < 1); w.takeDamage(g, 400, 'ballistic', u, { src: u as never }); assert(w.shieldDown && w.shield <= 0);
  }
}
console.log('landing spot and shield: all passed');
