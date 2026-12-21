// node --import tsx tests/manual_weapons.ts
// Player-aimed weapon profiles (MANUAL_KIT): the tank's HE shell out-hits every gun and blasts a pack, the vehicle MG
// hits harder than a rifle, the Marksman's round passes through bodies, and a shell that misses still detonates.
import assert from 'node:assert/strict';
import { Game, MANUAL_KIT } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';

let pass = 0; const ok = (c: boolean, m: string) => { assert.ok(c, m); pass++; console.log('  ✓', m); };
function match(cls: string, rounds = false) {
  const g = new Game(resolveMap('morro')); g.mode = 'overrun';
  const ov = new Overrun(g, { humans: [0], localPid: 0, minutes: rounds ? 0 : 3, bots: 0, rounds });
  assert.equal(ov.action(0, 'pick', { id: cls }), '');
  return ov;
}
function pack(g: Game, x: number, y: number, n: number, dx = 0, dy = 14): Enemy[] {
  const out: Enemy[] = [];
  for (let i = 0; i < n; i++) { const e = g.spawnEnemy('hunter', 0); e.x = x + dx * i; e.y = y + (i - (n - 1) / 2) * dy; e.hp = e.maxHp = 1e6; e.speedK = 0; out.push(e); }
  return out;
}
const lost = (es: Enemy[]) => es.map((e) => 1e6 - e.hp);
function fire(cls: string, opts: { target?: boolean; reach?: number; n?: number; line?: boolean } = {}) {
  const ov = match(cls), g = ov.g, u = ov.me!.unit!;
  for (const e of g.enemies) e.alive = false;
  const d = opts.reach ? opts.reach : 120, es = opts.line ? pack(g, u.x + d, u.y, opts.n ?? 3, 18, 0) : pack(g, u.x + d, u.y, opts.n ?? 5);
  u.manual = { aim: 0, fire: false, target: opts.target === false ? null : es[0], reach: opts.reach } as never;
  g.manualUnitAttack(u, u.t(g));
  for (let i = 0; i < 90; i++) for (const p of g.projectiles) if (p.alive) p.update(g, 1 / 60); // bugs stay put (no path stepping)
  return lost(es);
}
console.log('Tank (Bulwark Scorpion) vs guns, one trigger pull');
const tank = fire('scorpion'), rifle = fire('marine'), mg = fire('warthog');
const sum = (a: number[]) => a.reduce((s, v) => s + v, 0), hitN = (a: number[]) => a.filter((v) => v > 0).length;
console.log(`    tank ${tank.map((v) => v.toFixed(1))} · rifle ${rifle.map((v) => v.toFixed(1))} · MG ${mg.map((v) => v.toFixed(1))}`);
ok(Math.max(...tank) > 8 * Math.max(...rifle), 'a tank shell hits far harder than a rifle round');
ok(Math.max(...tank) > 8 * Math.max(...mg), 'a tank shell hits far harder than a vehicle MG round');
ok(hitN(tank) >= 4, `the HE blast hurts the whole pack (${hitN(tank)}/5)`);
ok(hitN(rifle) <= 2 && hitN(mg) <= 2, 'rifle and MG rounds stop in the first bug or two');
ok(Math.max(...mg) > Math.max(...rifle), 'the vehicle MG round hits harder than the rifle');
const miss = fire('scorpion', { target: false, reach: 90 });
ok(hitN(miss) >= 3, `a shell with no bug under the crosshair still detonates where it lands (${hitN(miss)} hurt)`);
ok(MANUAL_KIT.sniper_monkey.pierce! >= 2, 'the Marksman tower round over-penetrates when you aim it');

console.log('Breakwater Marksman rack: the round passes through a line of bugs');
{
  const ov = match('marine', true), g = ov.g, run = ov.rounds!, u = ov.me!.unit!, rack = run.racks[0];
  u.x = rack.x; u.y = rack.y; u.manual = { aim: 0, fire: false, target: null } as never; run.swap(u);
  assert.equal(run.weapon, 'sniper_monkey');
  for (const e of g.enemies) e.alive = false;
  const es = pack(g, u.x + 120, u.y, 3, 22, 0);
  u.manual = { aim: 0, fire: false, target: es[0] } as never;
  g.manualUnitAttack(u, u.t(g));
  const l = lost(es); console.log(`    ${l.map((v) => v.toFixed(0))}`);
  ok(hitN(l) === 3, 'all three bugs in line are hit');
}
console.log(`${pass} passed, 0 failed`);
