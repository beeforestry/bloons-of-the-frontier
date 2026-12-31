// t269, without a browser: the Boulder Armadillo in every mode. npx tsx tests/armadillo_unit.ts      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { ROLL } from '../src/game/roller';
import { ArmaPose, NBONE, SHEET, armaRest, sheetPose } from '../src/game/armaPose';
import { resolveMap } from '../src/data/maps';
import { buildWaves, procWave } from '../src/data/waves';
import { CARDS, Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const DT = 1 / 30, run = (g: Game, s: number, each?: () => void) => { for (let t = 0; t < s; t += DT) { g.update(DT); each?.(); } };
const near = (a: number, b: number, e = 0.6) => assert(Math.abs(a - b) <= e, `${a} is not ${b}`);
for (const map of ['morro', 'tropical']) {
  console.log(map); const M = resolveMap(map);
  // a stretch of road that runs straight, away from both ends
  const P = new Game(M).path; let at = 0; for (let s = 260; s < P.length - 700 && !at; s += 20) { const a = P.at(s), b = P.at(s + 420), h = Math.atan2(b.y - a.y, b.x - a.x); let ok = a.x > 60 && a.y > 60 && a.x < M.width - 60 && a.y < M.height - 60; for (let d = 0; d <= 420; d += 30) { const q = P.at(s + d); if (Math.abs(-Math.sin(h) * (q.x - a.x) + Math.cos(h) * (q.y - a.y)) > 24) ok = false; } if (ok) at = s; } assert(at, 'a straight stretch');
  const shoot = (g: Game, e: Enemy, off: number, n = 10, type = 'kinetic') => { const h = e.hp; e.takeDamage(g, n, type as never, { x: e.x + Math.cos(e.ang + off) * 90, y: e.y + Math.sin(e.ang + off) * 90 }, { ap: true, antiAir: true }); return h - e.hp; };
  { // the shell: a fifth from the front, all of it from the side and behind, blasts whole; under fire from the front he ducks and shuffles, but not for ever
    const g = new Game(M), e = g.spawnEnemy('armadillo', at); e.rollT = 99; run(g, 0.3); const side = shoot(g, e, Math.PI / 2); assert(side > 5); near(shoot(g, e, Math.PI), side, 0.01); near(shoot(g, e, 0), side * ROLL.front, 0.01); near(shoot(g, e, 0.9), side * ROLL.front, 0.01); near(shoot(g, e, 0, 10, 'explosive'), shoot(g, e, Math.PI, 10, 'explosive'), 0.01);
    assert(g.rollers.ducked(e)); e.hp = e.maxHp; let down = 0, n = 0; const p0 = e.progress; run(g, 6, () => { shoot(g, e, 0, 0.1); n++; if (g.rollers.ducked(e)) down++; }); assert(down / n > 0.25 && down / n < 0.75, `down ${(down / n).toFixed(2)} of the time`); const slow = e.progress - p0; const f = g.spawnEnemy('armadillo', at); f.rollT = 99; const q0 = f.progress; run(g, 6); assert(slow < (f.progress - q0) * 0.85, 'he shuffles'); assert(slow > (f.progress - q0) * 0.4, 'but gets on'); run(g, 1); assert(!g.rollers.ducked(e));
  }
  { // the roll: the direction is final once he is curled up; a troop who steps aside then is missed, one who stands there is bowled over; straight as a ruler; afterwards back on his road and further along
    for (const dodge of [false, true]) {
      const g = new Game(M), e = g.spawnEnemy('armadillo', at), h = P.at(at).ang; g.towers.length = 0; const u = { alive: true, garrison: null, dropT: 0, isWorker: false, data: {}, x: 0, y: 0, hit: 0, takeDamage(_: Game, n: number) { this.hit += n; return n; } }; const p = P.at(at + 150); u.x = p.x - Math.sin(h) * 6; u.y = p.y + Math.cos(h) * 6; const roll = g.rollers as unknown as { run(e: Enemy, r: unknown, W: number): void };
      const real = g.units; let locked = NaN, off = 0, x0 = 0, y0 = 0, a = 0, far = 0, states = ''; e.rollT = 0.05; g.update(DT); const wrap = roll.run.bind(roll); roll.run = (q, r, W) => { g.units = [u as never]; wrap(q, r, W); g.units = real; };
      // (only the roll sees him: he is a stand-in, not a whole trooper)
      const choose = (g.rollers as unknown as { choose(e: Enemy): number | null }); choose.choose = (q) => (e.progress < at + 60 ? Math.atan2(u.y - q.y, u.x - q.x) : null); if (!e.roll) { e.rollT = 0; g.update(DT); } assert.equal(e.roll?.s, 'wind');
      const t0 = g.time; run(g, 9, () => { const r = e.roll; if (r && !states.endsWith(r.s)) states += ' ' + r.s; if (!r && states && !states.endsWith('-')) states += ' -'; if (r?.s === 'wind' && r.t >= r.dur * ROLL.lock) { if (Number.isNaN(locked)) { locked = r.a; if (dodge) { u.x -= Math.sin(h) * 80; u.y += Math.cos(h) * 80; } } assert.equal(r.a, locked, 'locked is locked'); } if (r?.s === 'roll') { if (!far) { x0 = r.x0; y0 = r.y0; a = r.a; } assert.equal(r.a, locked); off = Math.max(off, Math.abs(-Math.sin(a) * (e.x - x0) + Math.cos(a) * (e.y - y0))); far = Math.hypot(e.x - x0, e.y - y0); } });
      assert(/^wind roll daze (back )?-$/.test(states.trim()), states); // (back is over at once when the road is under him) assert(off < 0.01, `straight, off by ${off}`); assert(far > 330 && far <= ROLL.reach + 1, `${far.toFixed(0)} px`); assert.equal(u.hit > 0, !dodge, dodge ? 'stepped aside' : 'run over'); if (!dodge) assert.equal(u.hit, ROLL.troop); assert(e.progress > at + 280 && e.progress < at + 900, `then at ${e.progress.toFixed(0)}`); const q = P.at(e.progress); assert(Math.hypot(q.x - e.x, q.y - e.y) < 60, 'on his road'); void t0;
    }
  }
  { // a turret in his way: it is hit, he is stopped and dazed, and then everything hurts him more; as a ball he is hard from everywhere
    const g = new Game(M), e = g.spawnEnemy('armadillo', at), h = P.at(at); const far = P.at(at + 400), way = Math.atan2(far.y - h.y, far.x - h.x), c = Math.cos(way), s = Math.sin(way); const t = { alive: true, disabled: false, uid: 9, x: h.x + c * 200, y: h.y + s * 200, data: { id: 'dart_monkey' }, dmg: 0, update() {}, takeDamage(_: Game, n: number) { this.dmg += n; } }; e.rollT = 0; g.towers = [t as never]; g.rollers.start(e, way); let ball = 0, soft = 0; const f = g.spawnEnemy('armadillo', at - 60); f.rollT = 99; const one = shoot(g, f, Math.PI, 3); f.alive = false;
    for (let i = 0; i < 30 * 5; i++) { (g.rollers.lane(e, DT)); g.time += DT; if (e.roll?.s === 'roll' && !ball) ball = shoot(g, e, Math.PI, 3); if (e.roll?.s === 'daze' && !soft) { assert(e.roll.crash); soft = shoot(g, e, 0, 3); } } near(t.dmg, ROLL.tower); assert(g.rollers.stats.crashes === 1); near(ball / one, ROLL.ball, 0.02); near(soft / one, ROLL.dazed, 0.02);
  }
  { // charmed: no rolling into your own; Versus: the card sends two; the map's own HQ is hurt by leaks as ever
    const g = new Game(M), e = g.spawnEnemy('armadillo', at); g.rollers.start(e, 0); g.hypnotize(e, null as never, 1, 1); assert(e.ally); run(g, 1); assert.equal(e.roll, null);
    const v = new Game(M), vs = new Versus(300, 0, 1); v.versus = vs as never; vs.s.te = 100; assert(CARDS.some((k) => k.id === 'armadillo')); assert.equal(vs.playCard(v, 'armadillo', 1), null); run(v, 4); assert.equal(v.enemies.filter((q) => q.data.id === 'armadillo').length, 2);
  }
  { // host and guest: what the host tells is enough for the guest to see the same roll, and the guest hurts nobody
    const g = new Game(M), c = new Game(M); c.net = 'client' as never; const a = g.spawnEnemy('armadillo', at); c.syncing = true; const b = c.spawnEnemy('armadillo', at); c.syncing = false; const said: string[] = []; g.netHook.onRoll = (e) => { const r = e.roll; said.push(r?.s ?? '-'); c.rollers.told(b, r?.s ?? '', e.x, e.y, r?.a ?? 0, r?.dur ?? 0, r?.left ?? 0, !!r?.crash, e.progress); };
    a.rollT = 0; b.rollT = 0; let gap = 0; for (let i = 0; i < 30 * 8; i++) { g.update(DT); c.syncing = false; c.update(DT); if (a.roll && a.roll.s !== 'back') gap = Math.max(gap, Math.hypot(a.x - b.x, a.y - b.y)); } assert(said.join(' ').startsWith('wind roll daze back'), said.join(' ')); assert(gap < 14, `the guest's copy is ${gap.toFixed(1)} px off`); assert.equal(!!a.roll, !!b.roll);
  }
  for (const hiveRounds of [false, true]) { // survival and Hive Rounds: he rolls at a survivor from afar, hurts one who stands still, misses one who walks aside, bites up close
    const g = new Game(M); g.mode = 'overrun' as never; const ov = new Overrun(g, { minutes: hiveRounds ? 0 : 10, hiveRounds, bots: 0, humans: [0], localPid: 0 }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; ov.noSpawn = true; run(g, 1); const u = ov.me!.unit!, S = g.map.mpp!; for (const e of [...ov.mobs]) { e.alive = false; ov.mobs.delete(e); } g.enemies.length = 0; g.towers.length = 0;
    let hits = 0, tries = 0, rolls = 0, lost = 0; for (let k = 0; k < 8; k++) { let spot = null; for (let i = 0; i < 40 && !spot; i++) { const q = Math.random() * 6.28, z = ov.landNear({ x: u.x + Math.cos(q) * 16 / S, y: u.y + Math.sin(q) * 16 / S }); const d = Math.hypot(z.x - u.x, z.y - u.y) * S; if (d > 12 && d < 19) spot = z; } if (!spot) continue; const e = ov.spawnMob('armadillo', spot, 1); e.rollT = 0; if (!k) assert(e.maxHp >= 300, `${e.maxHp} health`); tries++; const n0 = g.rollers.stats.hits, r0 = g.rollers.stats.rolls; u.health.hp = u.health.max; let low = 999; run(g, 4.5, () => { for (const q of g.units) q.cooldown = 9; low = Math.min(low, u.health.hp); if (e.roll?.s === 'daze' && e.roll.t > 0.5) e.alive = false; }); hits += g.rollers.stats.hits - n0; rolls += g.rollers.stats.rolls - r0; lost = Math.max(lost, u.health.max - low); assert(u.health.max - low < u.health.max * 0.75, 'one roll never kills from full health'); e.alive = false; ov.mobs.delete(e); g.enemies = g.enemies.filter((q) => q !== e); }
    assert(rolls >= 3, `${rolls} rolls of ${tries}`); assert(hits >= 2, `${hits} hits`); console.log(`  ${hiveRounds ? 'hive rounds' : 'survival'}: ${tries} met, ${rolls} rolled, ${hits} hit, the worst took ${lost.toFixed(0)} of ${u.health.max}`);
  }
}
{ // waves: from wave 9 on, in the hand-made ones and in the endless ones
  const W = buildWaves(20), has = W.map((w, i) => (w.groups.some((q) => q.enemy === 'armadillo') ? i + 1 : 0)).filter(Boolean); assert.equal(has[0], 9); console.log('  waves with one:', has.join()); assert(procWave(25).groups.some((q) => q.enemy === 'armadillo'));
}
{ // how he stands: every pose of the sheet is whole (no NaN, no joint under the ground by more than a claw), the ball is round whichever way it is turned
  const A = new ArmaPose(); for (let i = 0; i < SHEET.count; i++) { A.set(sheetPose(i)); for (const v of A.m) assert(Number.isFinite(v)); for (let b = 0; b < NBONE; b++) assert(A.m[b * 16 + 13] > -0.12, `pose ${i} bone ${b} at ${A.m[b * 16 + 13]}`); }
  for (let k = 0; k < 24; k++) { const q = armaRest(); q.curl = 1; q.spin = k / 24 * Math.PI * 2; A.set(q); for (let b = 0; b < 6; b++) assert(Math.hypot(A.m[b * 16 + 12], A.m[b * 16 + 13] - 1.05) < 0.01, 'one centre'); }
}
console.log('armadillo: ok');
