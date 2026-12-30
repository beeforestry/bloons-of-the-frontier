// node --import tsx tests/melee_sim.ts
// t214 sword fighting: phases, sweeps that clear a pack, "absolute" damage, bosses, walls, the shield (blocks, breaks, mends with kills),
// perfect parries, projectiles thrown back, feints, combos, soldiers with a sword, AI knights, and what a guest's screen gets.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { OV_UNITS } from '../src/overrun/data';
import { SWINGS } from '../src/data/melee';
import { MELEE } from '../src/systems/Melee';
import type { Enemy } from '../src/entities/Enemy';
import type { ManualCtl } from '../src/core/types';

let pass = 0; const ok = (c: boolean, m: string) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
const DT = 1 / 60;
function match(cls = 'knight', o: { rounds?: boolean; bots?: number; map?: string } = {}) {
  const g = new Game(resolveMap(o.map ?? 'tropical')); g.mode = 'overrun';
  const ov = new Overrun(g, { humans: [0], localPid: 0, minutes: o.rounds ? 0 : 3, bots: o.bots ?? 0, rounds: o.rounds });
  assert.equal(ov.action(0, 'pick', { id: cls }), ''); for (let i = 0; i < 90 && ov.phase !== 'live'; i++) ov.update(g, 0.1);
  ov.noSpawn = true; ov.noEvents = true; const u = ov.me!.unit!; u.dropT = 0; for (const e of g.enemies) e.alive = false;
  const m: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0, atk: 0, atkK: 0 }; u.manual = m; u.possessedBy = 0; u.squad.manual = true; ov.applyPerks(ov.me!);
  const px = (n: number) => ov.px(n);
  /** only the troops move: the bugs hold still, or bite when asked */
  const run = (s: number, each?: (t: number) => void) => { for (let t = 0; t < s; t += DT) { each?.(t); g.time += DT; u.update(g, DT); } };
  const bug = (id: string, dm: number, a: number, hp = 0) => { const e = ov.spawnMob(id, { x: u.x + Math.cos(a) * px(dm), y: u.y + Math.sin(a) * px(dm) }, 1)!; if (hp) e.hp = e.maxHp = hp; e.x = u.x + Math.cos(a) * px(dm); e.y = u.y + Math.sin(a) * px(dm); e.speedK = 0; return e; };
  const blow = (k = 0) => { m.atk = (m.atk ?? 0) + 1; m.atkK = k; };
  run(DT * 2); return { g, ov, u, m, px, run, bug, blow, f: () => u.mel! };
}
const HUNT = ['hunter', 'scavenger', 'charger', 'ironback', 'brood', 'warden'];

console.log('The Knight');
{
  const M = match(), tank = Math.max(...OV_UNITS.filter((q) => !q.vehicle && q.shield == null).map((q) => q.hp)), k = OV_UNITS.find((q) => q.id === 'knight')!;
  ok(k.hp >= tank * 1.5 && Math.round(M.u.health.max) === k.hp, `has far more health than the toughest gunner (${M.u.health.max} vs ${tank})`);
  ok(M.g.melee.armed(M.u) && M.f().max === MELEE.shield, 'holds a sword and a whole shield');
  ok(M.ov.action(0, 'pick', { id: 'scorpion' }) !== '', 'nobody starts in a vehicle');
}
console.log('One slash');
{
  const M = match(), es = HUNT.map((id, i) => M.bug(id, 2.4 + (i % 2) * 0.5, -1.1 + i * 0.44)), behind = M.bug('hunter', 2.4, Math.PI), far = M.bug('hunter', 6.5, 0);
  M.blow(); M.run(SWINGS.slashR.windup * 0.9); ok(es.every((e) => e.alive), 'nothing is hurt while the blow winds up');
  M.run(SWINGS.slashR.release + 0.1); ok(es.every((e) => !e.alive), `kills all ${es.length} bugs in front, armour and size no matter`);
  ok(behind.alive && far.alive && behind.hp === behind.maxHp, 'but not what is behind or out of reach'); ok(M.g.melee.stats.best >= es.length, 'and counts as one blow');
}
{
  const M = match(), e = M.bug('hunter', 2.6, -1.0), late = M.bug('hunter', 2.6, 1.0); M.blow(); let first = 0, second = 0;
  M.run(0.9, (t) => { if (!e.alive && !first) first = t; if (!late.alive && !second) second = t; }); ok(second > 0 && second < first, `the blade travels: right side at ${second.toFixed(2)} s, left side at ${first.toFixed(2)} s`);
}
{
  const M = match(), back = M.bug('hunter', 2.6, -2.6); M.blow(); M.run(SWINGS.slashR.windup + 0.02); M.run(SWINGS.slashR.release, () => { M.m.aim -= 1.6 * DT / SWINGS.slashR.release; });
  ok(!back.alive, 'turning with the swing drags the blade further round');
}
{
  const M = match(), a = M.bug('hunter', 4.1, 0), b = M.bug('hunter', 4.1, 0.9); M.blow(2); M.run(0.75); ok(!a.alive && b.alive, 'a stab reaches further, straight ahead only');
  const N = match(), c = N.bug('hunter', 3.4, 0.1), d = N.bug('hunter', 3.4, 1.2); N.blow(1); N.run(0.8); ok(!c.alive && d.alive, 'an overhead splits what stands in front');
}
console.log('Chaining, feints');
{
  const M = match(); M.m.fire = true; const kinds: string[] = []; M.run(2.6, () => { const s = M.f().swing; if (s && M.f().phase === 1 && kinds[kinds.length - 1] !== s) kinds.push(s); }); M.m.fire = false;
  ok(kinds.length >= 4 && kinds.every((s, i) => s === (i % 2 ? 'slashL' : 'slashR')), `holding keeps swinging from side to side (${kinds.length} blows in 2.6 s)`);
  const N = match(), e = N.bug('hunter', 2, 0); N.blow(); N.run(0.12); N.m.guard = true; N.run(0.6); ok(e.alive && N.g.melee.stats.feints === 1, 'raising the guard in the wind-up calls the blow off');
}
console.log('Bosses and walls');
{
  const M = match(), t = M.bug('bile_titan', 2.8, 0), hp = t.hp; M.blow(); M.run(0.7); const one = hp - t.hp; ok(t.alive && one >= 200 && one < hp * 0.9, `a boss takes a big fixed cut (${Math.round(one)} of ${Math.round(hp)})`);
  M.run(0.5); const h1 = t.hp; M.blow(1); M.run(0.9); ok(h1 - t.hp > one * 1.3, `an overhead cuts deeper (${Math.round(h1 - t.hp)})`);
}
{ const M = match(); const e = M.bug('hunter', 2.6, 0), see = M.ov.canSee; M.ov.canSee = () => false; M.blow(); M.run(0.7); ok(e.alive, 'a wall in between stops the blade'); M.ov.canSee = see; }
console.log('The shield');
{
  const M = match(), e = M.bug('hunter', 1.5, 0); M.m.guard = true; M.run(0.6); const hp = M.u.health.hp, sh = M.f().hp; M.u.bitten(M.g, 40, e); ok(M.u.health.hp === hp && M.f().hp === sh - 40, 'takes a bite from the front');
  const b = M.bug('hunter', 1.5, Math.PI); M.u.bitten(M.g, 40, b); ok(M.u.health.hp < hp, 'but nothing from behind');
  for (let i = 0; i < 12; i++) M.u.bitten(M.g, 60, e); ok(M.f().broken && M.f().hp === 0, 'breaks when it is spent'); const hp2 = M.u.health.hp; M.u.bitten(M.g, 40, e); ok(M.u.health.hp < hp2, 'and then protects nothing');
  M.m.guard = false; let n = 0; while (M.f().broken && n < 12) { M.bug('hunter', 2, 0); M.blow(); M.run(0.75); n++; } ok(!M.f().broken && n >= 1 && n <= 4, `kills mend it (${n} swings and it holds again)`);
  const s0 = M.f().hp; M.bug('scavenger', 2, 0.2); M.blow(); M.run(0.8); ok(M.f().hp > s0, 'and every kill after that adds to it');
}
{
  const M = match(), e = M.bug('hunter', 1.4, 0); M.run(0.5); M.m.guard = true; M.run(0.2); const hp = M.u.health.hp, sh = M.f().hp; M.u.bitten(M.g, 40, e);
  ok(M.u.health.hp === hp && M.f().hp === sh && M.g.melee.stats.parries === 1 && e.ov.biteCd >= 1, 'raised just in time it is a perfect parry: free, and the bug reels');
  M.m.guard = false; M.blow(); let t0 = 0; M.run(0.6, (t) => { if (!e.alive && !t0) t0 = t; }); ok(t0 > 0 && t0 < SWINGS.slashR.windup, `the riposte lands sooner (${t0.toFixed(2)} s)`);
}
console.log('What is thrown at him');
{
  const { standH } = await import('../src/data/terrain'), lob = (M: ReturnType<typeof match>, id: number) => ({ id, k: 'bomb', x: M.u.x + M.px(1.5), y: M.u.y, z: standH(M.g.map, M.u.x, M.u.y) + 1.4, vx: -M.px(6), vy: 0, vz: 0, t: 3 }) as never;
  const M = match(), at = M.bug('hunter', 9, 0); M.m.guard = true; M.run(0.6); M.ov.powers.lobs.push(lob(M, 9001)); const hp = M.u.health.hp;
  for (let i = 0; i < 180; i++) { M.g.time += DT; M.ov.powers.step(DT); } ok(M.g.melee.stats.deflects === 1 && M.u.health.hp === hp, 'the raised shield throws a bomb back without a scratch'); ok(!at.alive || at.hp < at.maxHp || M.ov.powers.stats.booms > 0, 'and it goes off among the hive');
  const N = match(); N.m.guard = false; N.run(0.4); N.ov.powers.lobs.push(lob(N, 9002)); const h0 = N.u.health.hp; for (let i = 0; i < 180; i++) { N.g.time += DT; N.ov.powers.step(DT); } ok(N.u.health.hp < h0, 'with the shield down it hurts');
}
{
  const M = match('knight', { rounds: true }), w = M.bug('warden', 8, 0, 900) as Enemy; w.ov.reinforcement = 'warden'; M.m.guard = true; M.run(0.6); const hp = M.u.health.hp; w.ov.windup = 0.01; (M.ov as unknown as { rounds: { clearFire(): boolean } }).rounds.clearFire = () => true;
  (M.ov as unknown as { stepWarden(g: Game, e: Enemy, u: unknown, d: number, dt: number): boolean }).stepWarden(M.g, w, M.u, M.px(8), 0.02); ok(M.u.health.hp === hp && w.hp < 900, `a Warden's beam goes back into the Warden (${900 - Math.round(w.hp)} damage)`);
  ok(M.ov.rounds!.active(M.u) === false && M.u.t(M.g).weapon.type === 'melee', 'Breakwater: he keeps his sword instead of the rifle racks');
}
console.log('The others');
{
  const M = match('marine'), p = M.ov.me!; ok(p.fp.length === 3 && match('odst').ov.me!.fp.length === 2, 'the less health, the more perks to start with'); M.run(0.2); const e = M.bug('ironback', 2.4, 0), e2 = M.bug('hunter', 2.4, 0.7);
  M.m.sword = true; M.run(0.1); ok(M.g.melee.armed(M.u) && M.f().max === 0, 'a Marine can draw a sword (no shield)'); M.blow(); M.run(0.8); ok(!e.alive && !e2.alive, 'and it is just as deadly to the pack');
  const f = M.bug('hunter', 1.4, 0); M.m.guard = true; M.run(0.6); const hp = M.u.health.hp; M.u.bitten(M.g, 40, f); const took = hp - M.u.health.hp; ok(took > 0 && took < 40 * 0.5, `his blade only softens a bite (${took.toFixed(0)} of 40)`);
  M.m.guard = false; M.m.sword = false; M.run(0.2); ok(!M.g.melee.armed(M.u) && !M.u.mel, 'and puts it away again');
}
console.log('AI knight');
{
  const M = match('marine', { bots: 2 }), bot = M.ov.survivors().find((p) => p.cls === 'knight')!; ok(!!bot?.unit, 'one of the squadmates is a knight'); const b = bot.unit!; b.dropT = 0; M.m.pid = 0;
  const near: Enemy[] = []; for (let i = 0; i < 7; i++) { const e = M.ov.spawnMob('hunter', { x: b.x + M.px(9) * Math.cos(i), y: b.y + M.px(9) * Math.sin(i) }, 1)!; near.push(e); }
  let t = 0; for (; t < 30 && near.some((e) => e.alive); t += DT) { M.g.time += DT; M.ov.update(M.g, DT); for (const u of M.g.units) if (u.alive) u.update(M.g, DT); for (const e of M.g.enemies) if (e.alive) e.update(M.g, DT); }
  ok(near.filter((e) => !e.alive).length >= 5, `he goes in and clears the pack (${near.filter((e) => !e.alive).length}/7 down in ${t.toFixed(1)} s, health ${Math.round(b.health.hp)}/${Math.round(b.health.max)}, ${M.g.melee.stats.swings} swings)`); ok(b.alive, 'and lives to tell');
}
console.log('On a guest\'s screen');
{
  const M = match(); M.blow(); M.run(0.4); const s = M.g.melee.snap(M.u)!, N = match(); N.g.net = 'client'; N.u.manual = null; N.g.melee.load(N.u, s, false); const f = N.f();
  ok(f.swing === 'slashR' && f.phase === 1 && Math.abs(f.k - M.f().k) < 0.02, 'the blow arrives as it is'); const k = f.k; N.u.update(N.g, DT); ok(N.f().k > k, 'and carries on between two snapshots');
  const P = match(), e = P.bug('hunter', 2, 0); P.g.net = 'client'; P.blow(); P.run(0.7); ok(e.alive && P.g.melee.stats.swings === 1, 'his own swing plays at once, the host decides who dies');
}
console.log(`melee: ${pass} checks passed`);
