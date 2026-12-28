// node --import tsx tests/pvp_push.ts
// t248: bullets shove a monster another person plays much less; AI monsters, the horde and the other modes are as before.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { OV_MONSTERS } from '../src/overrun/data';
import { PVP_PUSH, type Enemy } from '../src/entities/Enemy';
import type { Unit } from '../src/entities/Unit';

Math.random = () => 0.5; // no lucky criticals
let pass = 0; const ok = (c: boolean, m: string) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
const DT = 1 / 60, near = (a: number, b: number) => Math.abs(a - b) < 0.02 * Math.max(1, Math.abs(b));
type Who = 'person' | 'ai' | 'horde';
/** `n` survivors of one class and one monster, `m` metres to their east on open ground. */
function duel(cls: string, mon: string, who: Who, n: number, m: number) {
  const g = new Game(resolveMap('tropical')); g.mode = 'overrun';
  const ov = new Overrun(g, { humans: [...Array(n + 1).keys()], localPid: 0, minutes: 0, bots: 0 }); ov.noSpawn = true;
  for (let i = 0; i < n; i++) assert.equal(ov.action(i, 'pick', { id: cls }), '');
  assert.equal(ov.action(n, 'pick', { id: mon, side: 'hive' }), ''); const p = ov.player(n)!; p.respawnT = 0; ov.update(g, DT);
  const S = g.map.mpp ?? 0.05, L = 40 / S; let at: { x: number; y: number } | null = null;
  for (let y = 60; y < g.map.height - 60 && !at; y += 20) for (let x = 60; x < g.map.width - 60 - L && !at; x += 20) { let free = true; for (let k = 0; k <= L && free; k += 8) for (const dy of [-20, 0, 20]) if (!g.walkable(x + k, y + dy, x, y)) free = false; if (free) at = { x, y }; }
  assert.ok(at, 'open ground'); const us = Array.from({ length: n }, (_, i) => ov.player(i)!.unit!), x0 = at!.x + 10, y0 = at!.y;
  const e = who === 'horde' ? ov.spawnMob(mon, { x: 0, y: 0 }, 1) : p.enemy!; if (who === 'ai') p.bot = true;
  for (const u of us) { u.x = x0; u.y = y0; u.dropT = 0; } e.x = x0 + m / S; e.y = y0; e.hp = e.maxHp = 1e9; e.safeUntil = -1;
  return { g, ov, e, us, S, p };
}
/** One bullet: how far the monster slides (metres). */
function one(cls: string, who: Who, mon = 'hunter') {
  const { g, ov, e, us, S } = duel(cls, mon, who, 1, 4), x = e.x, y = e.y;
  e.takeDamage(g, 1, 'sharp', us[0], { src: us[0], fp: true }); for (let i = 0; i < 120; i++) ov.pushStep(g, e, DT);
  return Math.hypot(e.x - x, e.y - y) * S;
}
/** Seconds a person's monster takes to walk `m` metres into constant fire (Infinity: held off). */
function charge(cls: string, mon: string, n: number, m = 8) {
  const { g, ov, e, us, S, p } = duel(cls, mon, 'person', n, m); let hits = 0, hp = e.hp;
  e.manual = { aim: Math.PI, fire: false, target: null, mx: -1, my: 0, pid: p.pid }; e.possessedBy = p.pid;
  for (let i = 0; i < 12 * 60; i++) {
    g.time += DT; us.forEach((u: Unit, pid) => { u.health.hp = u.health.max; u.manual = { aim: 0, fire: true, target: e, mx: 0, my: 0, pid }; u.possessedBy = pid; u.update(g, DT); });
    for (const q of g.projectiles) if (q.alive) q.update(g, DT); g.projectiles = g.projectiles.filter((q) => q.alive); ov.stepMonster(g, e, DT);
    if (e.hp < hp) { hits++; hp = e.hp; } if ((e.x - us[0].x) * S < 1.6) { assert.ok(hits > 2, 'it was under fire'); return i * DT; }
  }
  return Infinity;
}

console.log('One bullet, how far it slides the monster');
for (const cls of ['marine', 'odst', 'spartan']) {
  const h = one(cls, 'horde'), a = one(cls, 'ai'), v = one(cls, 'person'); console.log(`    ${cls}: horde ${h.toFixed(2)} m · AI's monster ${a.toFixed(2)} m · a person's ${v.toFixed(2)} m`);
  ok(near(v / h, PVP_PUSH.k), `${cls}: a person's monster takes ${Math.round(PVP_PUSH.k * 100)}% of the shove`); ok(near(a, h) && h > 0.4, `${cls}: AI monsters and the horde take all of it`);
}
ok(one('marine', 'person') > 0.1, 'a hit still nudges it');

console.log('Walking 8 m into constant fire');
ok(PVP_PUSH.capMps < Math.min(...OV_MONSTERS.map((m) => m.mps)), 'shots never slide a monster faster than the slowest one walks');
for (const [mon, n] of [['hunter', 1], ['hunter', 4], ['brood', 4], ['bile_titan', 4]] as const) { const t = charge('spartan', mon, n); console.log(`    ${mon} into ${n} Aegis Operative${n > 1 ? 's' : ''}: ${t.toFixed(2)} s`); ok(t < 5, `${mon} gets to ${n} of them`); }

console.log('Everything else as before');
{
  const { g, ov, e, us, S } = duel('marine', 'hunter', 'person', 1, 4); void ov; e.pushX = 7 / S; e.takeDamage(g, 1, 'sharp', us[0], { src: us[0], fp: true });
  ok(Math.hypot(e.pushX, e.pushY) * S > 6.9, 'a sword shove under way is not cut short by a bullet');
  const v = new Game(resolveMap('tropical')); v.mode = 'versus'; const b: Enemy = v.spawnEnemy('hunter', 200); b.hp = b.maxHp = 1e6; const at = b.progress; b.takeDamage(v, 1, 'sharp', { x: b.x - 50, y: b.y }, { src: us[0], fp: true });
  ok(!b.pushX && !b.pushY && b.progress === at, '1v1 Versus: bullets push nobody on the lanes, as ever');
}
console.log(`${pass} passed, 0 failed`);
