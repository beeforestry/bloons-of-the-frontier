// node --import tsx tests/troops_unit.ts
// t257 every troop on foot in every mode: who can be picked where, the Paladin's hammer, the bow, musket and darts in survival's hands,
// the Farmhand that mends towers, vehicles that stay parked, and that no class is a runt or a giant.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { HELPER, OV_UNITS, ovShield } from '../src/overrun/data';
import { UNITS, unitById } from '../src/data/units';
import { SWINGS } from '../src/data/melee';
import { BOW, fpArm } from '../src/data/arms';
import { HAMMER, isHammer, isKnight } from '../src/systems/Melee';
import { perkHands, perkText, FP_PERKS } from '../src/fps/perks';
import { keyRows } from '../src/fps/keyGuide';
import type { Enemy } from '../src/entities/Enemy';
import type { ManualCtl } from '../src/core/types';

let pass = 0; const ok = (c: unknown, m: string) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
const DT = 1 / 60, FOOT = OV_UNITS.filter((u) => !u.vehicle).map((u) => u.id);
type Mode = 'timed' | 'endless' | 'hive' | 'breakwater';
function match(cls: string, mode: Mode = 'timed', map = 'tropical') {
  const g = new Game(resolveMap(map)); g.mode = 'overrun';
  const ov = new Overrun(g, { humans: [0], localPid: 0, minutes: mode === 'timed' ? 3 : 0, bots: 0, rounds: mode === 'breakwater', hiveRounds: mode === 'hive', endless: mode === 'endless' } as ConstructorParameters<typeof Overrun>[1]);
  assert.equal(ov.action(0, 'pick', { id: cls }), '', `${cls} in ${mode}`); for (let i = 0; i < 90 && ov.phase !== 'live'; i++) ov.update(g, 0.1);
  ov.noSpawn = true; ov.noEvents = true; const u = ov.me!.unit!; u.dropT = 0; for (const e of g.enemies) e.alive = false;
  const m: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0, atk: 0, atkK: 0 }; u.manual = m; u.possessedBy = 0; u.squad.manual = true; ov.applyPerks(ov.me!);
  const px = (n: number) => ov.px(n);
  const run = (s: number, each?: (t: number) => void) => { for (let t = 0; t < s; t += DT) { each?.(t); g.time += DT; u.update(g, DT); for (const p of [...g.projectiles]) p.update(g, DT); } };
  const bug = (id: string, dm: number, a = 0, hp = 0): Enemy => { const e = ov.spawnMob(id, { x: u.x + Math.cos(a) * px(dm), y: u.y + Math.sin(a) * px(dm) }, 1)!; if (hp) e.hp = e.maxHp = hp; e.x = u.x + Math.cos(a) * px(dm); e.y = u.y + Math.sin(a) * px(dm); return e; };
  const blow = (k = 0) => { m.atk = (m.atk ?? 0) + 1; m.atkK = k; };
  run(DT * 2); return { g, ov, u, m, px, run, bug, blow };
}

console.log('Who can be played where');
{
  const troops = UNITS.filter((u) => u.role === 'troop' && !u.vehicle).map((u) => u.id), has = (id: string) => (id === 'line_watch' ? FOOT.includes('knight') && FOOT.includes('musketeer') : FOOT.includes(id));
  ok(troops.every(has), `every troop on foot has a survival class (${troops.join(', ')})`);
  for (const mode of ['timed', 'endless', 'hive', 'breakwater'] as Mode[]) for (const id of FOOT) assert.equal(match(id, mode).u.data.id, id); ok(true, `${FOOT.length} classes start in timed, unlimited, Hive Rounds and Breakwater`);
  const M = match('ranger'); ok(M.ov.gearChoices().length === FOOT.length && M.ov.gearChoices().every((u) => !u.vehicle), 'the Gear Station offers all of them and no vehicle');
  const g = new Game(resolveMap('tropical')), ov = new Overrun(g, { humans: [0], localPid: 0, minutes: 3, bots: 7 }); ok(OV_UNITS.filter((u) => u.vehicle).every((u) => ov.action(0, 'pick', { id: u.id }) !== ''), 'nobody starts in a vehicle: those are parked on the map');
  ov.action(0, 'pick', { id: 'marine' }); const seen = new Set(ov.players.filter((p) => p.bot).map((p) => p.cls)); ok(seen.size >= 6, `AI squadmates come as ${seen.size} different troops`);
  const k = FOOT.map((id) => OV_UNITS.find((u) => u.id === id)!); for (const u of k) assert.ok(u.hp >= 1200 && u.blurb && unitById(u.id)); ok(true, 'each has its own health and card');
}
console.log("The Paladin's hammer");
{
  const M = match('paladin'); ok(isHammer(M.u) && isKnight(M.u) && ovShield('paladin') && M.u.mel!.max > 0 && M.u.mel!.shield === 1, 'a hammer in his right hand, a whole shield on his left');
  const pack = [0, 1, 2, 3, 4, 5].map((i) => M.bug('hunter', 2.4 + Math.abs(i - 2.5) * 0.35, -0.9 + i * 0.36)); M.blow(1); let first = -1; M.run(SWINGS.over.windup / HAMMER.pace + SWINGS.over.release / HAMMER.pace + 0.12, (t) => { if (first < 0 && pack.some((e) => !e.alive)) first = t; });
  ok(pack.every((e) => !e.alive), `the overhead slam floors all ${pack.length} around the spot it hits (${first.toFixed(2)} s after the click)`); ok(M.g.melee.ev.some((e) => e.t === 'slam'), 'and is felt: one slam event');
  const N = match('paladin'), near = N.bug('hunter', 2.4, 0), by = N.bug('hunter', 3.8, 0.1, 5000), far = N.bug('hunter', 8, 0, 5000); N.blow(0); N.run(1.1); ok(!near.alive && by.hp < 5000 && far.hp === 5000, 'a plain blow also hurts whoever stands beside its victim, not the rest');
  const S = match('knight'), T = match('paladin'), time = (Q: typeof S) => { let n = 0, w = 0; Q.m.fire = true; Q.run(6, () => { const f = Q.u.mel!; if (f.phase === 1 && f.swing && !w) { n++; w = 1; } if (f.phase !== 1) w = 0; }); return n; }, a = time(S), b = time(T); ok(b < a && b > a * 0.6, `slower than the sword (${b} blows to ${a} in 6 s)`);
  const boss = (id: string) => { const Q = match(id), e = Q.bug('boss_scarab', 3.4, 0, 1e7); Q.m.fire = true; Q.run(8); return 1e7 - e.hp; }, sk = boss('knight'), sp = boss('paladin'); ok(sp > sk && sp < sk * 1.4, `harder on a boss than the sword, by ${Math.round((sp / sk - 1) * 100)}%`);
}
{
  const g = new Game(resolveMap('tropical')), sq = g.spawnSquad(unitById('paladin'), { x: g.map.hq[0] - 300, y: g.map.hq[1] }, false), u = sq.units[0]; u.dropT = 0; for (const e of g.enemies) e.alive = false;
  const m: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0, atk: 0, atkK: 0 }; u.manual = m; u.possessedBy = 0; sq.manual = true; const M = 1 / (g.map.mpp ?? 0.05);
  const es = [0, 1, 2].map((i) => { const e = g.spawnEnemy('hunter', 0, 0, 1)!; e.hp = e.maxHp = 1e5; e.x = u.x + (2.2 + i * 0.4) * M; e.y = u.y + (i - 1) * 0.9 * M; return e; });
  u.update(g, DT); m.atk = 1; m.atkK = 1; for (let t = 0; t < 1.2; t += DT) { g.time += DT; u.update(g, DT); } ok(es.every((e) => e.hp < 1e5), 'Tower Defense: a possessed paladin slams too, and hits all around the spot');
}
console.log('Bow, musket and darts');
{
  for (const [id, arm] of [['ranger', 'bow'], ['musketeer', 'musket'], ['monkey_soldier', 'dart']] as const) {
    ok(fpArm(unitById(id).tiers[0]) === arm, `${id} holds a ${arm}`);
    for (const mode of ['timed', 'breakwater'] as Mode[]) { const M = match(id, mode), e = M.bug('boss_scarab', 8, 0, 1e6); M.m.target = e; M.run(8, () => { M.m.fire = arm !== 'bow' || M.u.bowT < BOW.full; }); const dps = (1e6 - e.hp) / 8, k = id === 'musketeer' ? (mode === 'timed' ? [90, 300] : [270, 900]) : mode === 'timed' ? [35, 170] : [120, 420]; /* t299 */ ok(dps > k[0] && dps < k[1], `${mode}: ${Math.round(dps)} damage a second to a boss`); }
  }
  const M = match('monkey_soldier'); let n = 0, was = 0; M.m.fire = true; M.run(5, () => { if (M.u.cooldown > was + 0.01) n++; was = M.u.cooldown; }); ok(n >= 7 && n <= 13, `${n} darts thrown in 5 s`);
  const P = match('ranger'); P.ov.me!.fp.push('extmag'); P.ov.applyPerks(P.ov.me!); ok(P.u.pkPierce === 1, 'Extended Mag, with no magazine to extend, sends the arrow through one more'); P.ov.me!.fp.length = 0; P.ov.applyPerks(P.ov.me!); ok(P.u.pkPierce === 0, 'and only while you own it');
  const em = FP_PERKS.find((p) => p.id === 'extmag')!; ok(perkText(em, perkHands('ranger'))[0] === 'Piercing Shot' && perkText(em, perkHands('paladin'))[0] === 'Reinforced Shield' && perkText(em, perkHands('marine'))[0] === em.name, 'the shop says so');
  const rows = (arm: 'dart' | 'gun', o = {}) => keyRows({ who: 'trooper', survival: true, sword: false, knight: false, canSword: true, arm, scope: false, night: false, breakwater: false, powers: [], ...o }).flatMap(([, r]) => r.map((q) => q[1])).join('|');
  ok(/Throw/.test(rows('dart')) && !/Reload/.test(rows('dart')) && /Reload/.test(rows('gun')) && /Slam the ground/.test(rows('gun', { sword: true, knight: true, hammer: true })), 'the key list names what the hands do');
}
console.log('The Farmhand');
{
  const M = match('marine'), h = M.ov.helper!; ok(h?.isWorker && h.alive && Math.hypot(h.x - M.u.x, h.y - M.u.y) < M.px(8), 'one comes with the team'); ok(!M.g.prey.includes(h) && M.g.prey.includes(M.u), 'the hive has no eyes for it');
  h.takeDamage(M.g, 500); ok(h.health.frac === 1, 'and cannot hurt it'); const n = M.g.units.filter((u) => u.isWorker).length; ok(n === 1, 'only one');
  const step = (s: number) => { for (let t = 0; t < s; t += 1 / 30) M.g.update(1 / 30); };
  M.u.x += M.px(HELPER.hopM + 12); step(3); ok(Math.hypot(h.x - M.u.x, h.y - M.u.y) < M.px(12), 'left far behind it catches up');
  M.ov.me!.points = 9e5; let t = null as (typeof M.g.towers)[number] | null; for (let i = 0; i < 24 && !t; i++) { const a = i * 0.7, r = 6 + i * 0.4; M.ov.action(0, 'place', { id: 'unsc_autoturret', x: M.u.x + Math.cos(a) * M.px(r), y: M.u.y + Math.sin(a) * M.px(r) }); t = M.g.towers.find((q) => q.alive) ?? null; }
  if (t) { t.health.hp = t.health.max * 0.4; const was = t.health.frac; step(12); ok(t.health.frac > was + 0.05, `a damaged tower is mended (${Math.round(was * 100)}% to ${Math.round(t.health.frac * 100)}% in 12 s)`); } else ok(false, 'a tower to mend');
  ok((['endless', 'hive', 'breakwater'] as Mode[]).every((m) => match('marine', m).ov.helper?.alive), 'in unlimited, Hive Rounds and Breakwater too');
}
console.log(`\n${pass} checks passed`);
