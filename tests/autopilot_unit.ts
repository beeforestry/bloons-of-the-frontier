// The autopilot that defends a player's survivor while they are on the tactical map, without a browser. npx tsx tests/autopilot_unit.ts      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { GUARD, guardLine } from '../src/overrun/autopilot';
import { BotBrains } from '../src/overrun/bots';
import type { ManualCtl } from '../src/core/types';
import type { Enemy } from '../src/entities/Enemy';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
type P = { x: number; y: number };
const D = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y), DT = 1 / 30;
const ctl = (o: Partial<ManualCtl> = {}): ManualCtl => ({ aim: 0, fire: false, target: null, mx: 0, my: 0, ...o });
const match = (cls: string, o: { map?: string; minutes?: number; humans?: number[]; bots?: number; hiveRounds?: boolean; rounds?: boolean; spawn?: boolean } = {}) => {
  const g = new Game(resolveMap(o.map ?? 'tropical')); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: o.humans ?? [0], localPid: 0, bots: o.bots ?? 0, minutes: o.minutes ?? 10, hiveRounds: o.hiveRounds, rounds: o.rounds });
  for (const pid of o.humans ?? [0]) assert.equal(ov.action(pid, 'pick', { id: cls }), ''); if (!o.spawn) { ov.noSpawn = true; ov.noEvents = true; } run(ov, 1.5); return ov;
};
const run = (ov: Overrun, s: number, each?: () => boolean | void) => { for (let t = 0; t < s; t += DT) { ov.g.update(DT); if (each?.()) return t; } return Infinity; };
const as = (ov: Overrun, pid: number, c: ManualCtl | null) => { const g = ov.g as unknown as { actingPid: number | null }, was = g.actingPid; g.actingPid = pid; try { return ov.g.possessCtl(ov.player(pid)!.unit!, c); } finally { g.actingPid = was; } };
/** In first person for a moment, then out to the map. */
const toMap = (ov: Overrun, pid = 0, c = ctl()) => { as(ov, pid, c); run(ov, 0.2); as(ov, pid, null); };
const pack = (ov: Overrun, id: string, n: number, m: number, pid = 0): Enemy[] => { const u = ov.player(pid)!.unit!; return Array.from({ length: n }, (_, i) => { const a = i * 2.1, e = ov.spawnMob(id, ov.landNear({ x: u.x + Math.cos(a) * ov.px(m), y: u.y + Math.sin(a) * ov.px(m) }), 1); u.safeUntil = -1; return e; }); };

for (const cls of ['marine', 'odst', 'spartan', 'knight']) { // it fights off a pack, near the spot where you left it, and goes back there
  const ov = match(cls), u = ov.me!.unit!, at = { x: u.x, y: u.y }; toMap(ov); assert(u.holdFire && u.alive); const L = pack(ov, 'scavenger', 6, 15), pts = ov.me!.points; let far = 0;
  const t = run(ov, 40, () => { far = Math.max(far, D(u, at) * ov.S); return !L.some((e) => e.alive); });
  assert(t < 40, `${cls}: ${L.filter((e) => e.alive).length} of 6 left`); assert(u.alive && u.health.frac > 0.5, `${cls} health ${u.health.frac}`); assert(far < GUARD.tether + 1.5, `${cls} strayed ${far.toFixed(1)} m`);
  run(ov, 8); assert(ov.me!.kills >= 6 && ov.me!.points > pts, `${cls}: kills count as yours (${ov.me!.kills})`); assert(D(u, at) * ov.S < 3.6, `${cls} came back to ${(D(u, at) * ov.S).toFixed(1)} m`); assert(!u.manual!.fire, 'and stops shooting');
  console.log(`  ${cls}: 6 bugs in ${t.toFixed(0)} s, never more than ${far.toFixed(1)} m away, ${Math.round(u.health.frac * 100)}% health`);
}
{ // the same pack before: it only stood there
  const ov = match('marine'), u = ov.me!.unit!; (ov.brains ??= new BotBrains(ov)).off = true; toMap(ov); const L = pack(ov, 'scavenger', 6, 15); run(ov, 10); assert(L.every((e) => e.alive) && !u.manual); console.log(`  without it: 6 bugs left after 10 s, ${Math.round(u.health.frac * 100)}% health`);
}
{ // defence only: quiet bugs far away are left alone, nothing is bought, built or used
  const ov = match('spartan'), u = ov.me!.unit!, p = ov.me!; p.points = 9000; const had = [...p.fp]; toMap(ov); const [e] = pack(ov, 'ironback', 1, 28), spot = { x: e.x, y: e.y }, shots = ov.g.stats.manualShots;
  run(ov, 6, () => { e.x = spot.x; e.y = spot.y; }); assert.equal(ov.g.stats.manualShots, shots, 'no shot at a bug 28 m off'); assert.match(guardLine(ov, p)!.text, /all quiet/);
  u.takeDamage(ov.g, 5, { x: e.x, y: e.y, k: 'bite', e }); assert.match(guardLine(ov, p)!.text, /fighting 1 bug /); run(ov, 3, () => { e.x = spot.x; e.y = spot.y; }); assert(D(u, e) < u.range(ov.g) * 1.1); assert(ov.g.stats.manualShots > shots, 'but it answers whoever hurts it');
  assert(p.points >= 9000); assert.equal(ov.g.towers.length, 0); assert.deepEqual(p.fp, had); u.health.hp = u.health.max * 0.2; assert(guardLine(ov, p)!.bad);
}
{ // not through a wall, and it reloads
  const ov = match('marine'), u = ov.me!.unit!; toMap(ov); const see = ov.canSee; ov.canSee = () => false; pack(ov, 'scavenger', 3, 12); const s0 = ov.g.stats.manualShots; run(ov, 2); assert.equal(ov.g.stats.manualShots, s0, 'behind a wall: no shot'); ov.canSee = see;
  const [b] = pack(ov, 'ironback', 1, 10); b.maxHp = b.hp = 1e7; const h = ov.guards.of(0)!; run(ov, 40, () => { u.health.hp = u.health.max; return h.mag.reloads > 0; }); assert(h.mag.reloads > 0, `reloads by itself (${h.shots} shots, ${h.mag.left} left)`);
}
for (const cls of ['marine', 'knight']) { // you are back: it is yours at once, and nothing of the autopilot's is still going on
  const ov = match(cls), g = ov.g, u = ov.me!.unit!; toMap(ov); pack(ov, 'ironback', 3, 5).forEach((e) => { e.maxHp = e.hp = 1e6; }); run(ov, 3, () => { u.health.hp = u.health.max; }); const n = g.stats.possessions;
  assert(u.manual?.auto); assert(as(ov, 0, ctl({ atk: 0 }))); assert(!u.manual!.auto && !u.holdFire && !u.manual!.fire); assert.equal(g.stats.possessions, n + 1); const at = { x: u.x, y: u.y }, s = g.stats.manualShots, w = g.melee.stats.swings; u.smokedT = 0;
  run(ov, 1, () => { u.health.hp = u.health.max; }); assert.equal(g.stats.manualShots, s, `${cls}: no shot of its own`); assert.equal(g.melee.stats.swings, w, `${cls}: no blow of its own`); assert(D(u, at) * ov.S < 0.6, `${cls}: stays where you are (${D(u, at) * ov.S})`); assert(!ov.guards.busy);
  // holding the trigger and running while you leave: neither goes on by itself
  for (const e of ov.mobs) e.alive = false; as(ov, 0, ctl({ fire: true, mx: 1, sprint: true, lamp: false, aim: 2 })); run(ov, 0.3); as(ov, 0, null); const q = { x: u.x, y: u.y }, s1 = g.stats.manualShots; run(ov, 2); assert.equal(g.stats.manualShots, s1); assert(D(u, q) * ov.S < 0.5); assert(u.manual!.lamp === false && Math.abs(u.manual!.aim - 2) < 0.1, 'faces the same way, flashlight as it was');
}
{ // online: the host looks after a guest's survivor too, and leaves alone who is in first person
  const ov = match('odst', { humans: [0, 1] }), a = ov.player(0)!.unit!, b = ov.player(1)!.unit!; as(ov, 0, ctl()); toMap(ov, 1); const L = pack(ov, 'scavenger', 4, 14, 1); const t = run(ov, 30, () => { a.health.hp = a.health.max; return !L.some((e) => e.alive); });
  assert(t < 30 && b.alive && ov.player(1)!.kills > 0, 'the guest\'s fights'); assert(a.manual && !a.manual.auto && ov.player(0)!.kills === 0, 'the host\'s own is the host\'s'); assert.equal(b.possessedBy, 1); assert(as(ov, 1, ctl({ at: [b.x + 5, b.y] })), 'the guest takes over'); assert(!b.manual!.auto);
  as(ov, 1, null); run(ov, 0.5); assert(b.manual?.auto); ov.playerLeft(1); run(ov, 0.5); assert(!b.manual, 'a guest who left is nobody\'s to steer');
  // on the guest's own machine nothing pulls the body back to where it was left: the host moves it
  const c = new Game(resolveMap('tropical')); (c as unknown as { net: string }).net = 'client'; assert(c.isClient); b.holdFire = true; b.manual = null; b.squad.rally = { x: b.x + 300, y: b.y }; const x = b.x; b.update(c, DT); assert.equal(b.x, x);
}
{ // a revive you began goes on
  const ov = match('marine', { bots: 1 }), p = ov.me!, u = p.unit!, q = ov.players.find((o) => o.bot)!; q.unit!.x = u.x + ov.px(1); q.unit!.y = u.y; q.unit!.kill(ov.g); run(ov, 0.1); assert.equal(q.role, 'down'); toMap(ov); assert.equal(ov.startRevive(p, q.pid), ''); pack(ov, 'scavenger', 2, 9); assert(run(ov, 12, () => q.role === 'survivor') < 12, 'revived');
}
{ // a monster player on the map: the hive's AI plays it, as before
  const ov = match('marine', { humans: [0, 1] }); const p = ov.player(1)!; p.downs = 1; p.unit!.kill(ov.g); run(ov, 0.1); assert.equal(p.role, 'turning'); p.respawnT = 0; p.mon = 'hunter'; run(ov, 0.3); assert.equal(p.role, 'turned'); const e = p.enemy!; e.x = ov.me!.unit!.x + ov.px(20); e.y = ov.me!.unit!.y; const d = D(e, ov.me!.unit!); run(ov, 2); assert(D(e, ov.me!.unit!) < d, 'it hunts by itself');
}
{ // El Morro without its first-person walls: it holds the spot, and still shoots
  const ov = match('marine', { map: 'morro', minutes: 0, hiveRounds: true }), u = ov.me!.unit!, at = { x: u.x, y: u.y }; toMap(ov); const s = ov.g.stats.manualShots; pack(ov, 'scavenger', 4, 8); run(ov, 12); assert(D(u, at) * ov.S < 0.5, 'stays put'); assert(ov.g.stats.manualShots > s, 'shoots');
}
{ // Breakwater too
  const ov = match('marine', { map: 'breakwater', rounds: true, spawn: true }), u = ov.me!.unit!; toMap(ov); run(ov, 5); assert(u.manual?.auto || !u.alive);
}
// a real minute and a half of survival, alone, without a tower: how much it helps
const real = (on: boolean) => { let kills = 0, life = 0; const N = 5; for (let k = 0; k < N; k++) { seed = 100 + k; const ov = match('odst', { spawn: true }), p = ov.me!; if (!on) ov.guards.step = () => { if (p.unit) p.unit.manual = null; }; toMap(ov); p.unit!.safeUntil = -1; const t = run(ov, 90, () => p.role !== 'survivor'); kills += p.kills; life += Math.min(90, t); } return { kills: kills / N, life: life / N }; };
const off = real(false), auto = real(true); console.log(`  90 s alone on the map: ${off.life.toFixed(0)} s alive and ${off.kills.toFixed(1)} kills holding fire, ${auto.life.toFixed(0)} s and ${auto.kills.toFixed(1)} with the autopilot`);
assert(auto.life > off.life * 1.25, 'it helps you live');
console.log('autopilot: all ok');
process.exit(0);
