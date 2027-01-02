// npx tsx tests/fast_bullets_unit.ts [--report]
// Fast bullets. First-person travelling shots and 2D tactical shots share src/entities/Projectile.ts;
// hitscan weapons resolve at once with Game.beam(). --report prints the numbers without failing on tunnelling.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { Projectile, type ProjectileOpts } from '../src/entities/Projectile';
import { ROCKET } from '../src/data/units';
import type { Enemy } from '../src/entities/Enemy';
import type { ManualCtl } from '../src/core/types';

const report = process.argv.includes('--report');
let failures = 0;
function check(c: unknown, msg: string) {
  if (c) console.log('  ✓', msg);
  else { failures++; console.log('  ✗', msg); }
}

const g = new Game(resolveMap('morro'));
const K = Math.min(1, 0.05 / (g.map.mpp ?? 0.05));
const X = 1200, Y = 1000;
function enemy(dx: number, dy = 0, game = g): Enemy {
  const e = game.spawnEnemy('scavenger', 0, 0, 0);
  e.x = X + dx; e.y = Y + dy; e.hp = e.maxHp = 1e6;
  return e;
}
function opts(extra: Partial<ProjectileOpts> = {}): ProjectileOpts {
  return { kind: 'dart', x: X, y: Y, angle: 0, speed: 800, damage: 10, type: 'sharp', pierce: 1, ...extra };
}
const fp: Partial<ProjectileOpts> = { tight: K, live: [0, 100000] };

function trials(label: string, speed: number, dt: number, extra: Partial<ProjectileOpts> = {}, n = 20, off = 0) {
  let hits = 0;
  const damages = new Set<number>();
  // Spread the enemy across one step's length so every phase of the flight is represented.
  for (let i = 0; i < n; i++) {
    g.enemies = [];
    const e = enemy(40 + ((i + 0.5) / n) * Math.max(speed * dt, 1), off);
    const p = new Projectile(opts({ speed, ...extra }));
    p.life = 10;
    let travelled = 0;
    while (p.alive && travelled < e.x - X + 1500) {
      p.update(g, dt);
      travelled += speed * dt;
    }
    if (e.hp < 1e6) { hits++; damages.add(+(1e6 - e.hp).toFixed(3)); }
  }
  console.log(`${label}: speed ${speed} px/s, dt ${(dt * 1000).toFixed(2)} ms -> ${hits}/${n} hits, damage [${[...damages].join(', ')}]`);
  check(hits === n, `${label} hits every enemy directly in its path`);
  return { hits, damages };
}

console.log(`El Morro: scavenger radius ${enemy(0).data.radius} px, first-person factor ${K}`);
const cases: [string, number, number, Partial<ProjectileOpts>?, number?][] = [
  ['2D tactical', 600, 1 / 60],
  ['2D tactical low fps', 600, 0.1],
  ['2D tactical fast', 3000, 1 / 60],
  ['first person free shot', 800, 1 / 60, fp],
  ['first person off-centre shot', 800, 1 / 60, fp, 4],
  ['first person low fps', 800, 0.1, fp],
];
const damageSets = cases.map(([l, s, d, e, off]) => trials(l, s, d, e, 20, off));
const allDamage = new Set(damageSets.flatMap((d) => [...d.damages]));
check(allDamage.size <= 1, `same damage at every speed and timestep: [${[...allDamage]}]`);

// Hitscan and lobbed shots never sample a travelling position.
for (const dt of [1 / 60, 0.1, 0.25]) {
  g.enemies = [];
  const a = enemy(50), b = enemy(130);
  g.beam({ x: X, y: Y }, b, 10, 'ballistic', 6, '#ffe08a', 1.5);
  check(a.hp < 1e6 && b.hp < 1e6, `hitscan is independent of dt (${dt})`);
  g.enemies = [];
  const c = enemy(120);
  const p = new Projectile(opts({ kind: 'melon', lob: { tx: c.x, ty: c.y, dur: 0.5 }, splash: 40, type: 'energy' }));
  for (let i = 0; i < 100 && p.alive; i++) p.update(g, dt);
  check(c.hp < 1e6, `lobbed shell lands on its target (dt ${dt})`);
}

// The real full-game update, which splits frames into steps of at most 1/60 s.
g.paused = false; g.state = 'playing';
let fullHits = 0;
for (let i = 0; i < 10; i++) {
  g.enemies = []; g.projectiles = [];
  const e = enemy(20 + (i + 0.5) * (800 / 60));
  e.update = () => {};
  g.projectiles.push(new Projectile(opts(fp)));
  for (let f = 0; f < 2; f++) g.update(0.1);
  if (e.hp < 1e6) fullHits++;
}
console.log(`Game.update, first-person shot, 800 px/s, frame dt 100 ms -> ${fullHits}/10 hits`);
check(fullHits === 10, 'full game update registers fast first-person hits');

// Near misses, backwards targets, filtering and first-person height limits.
{
  g.enemies = []; g.projectiles = [];
  const r = 10 + 6;
  const side = enemy(40, r + 1), behind = enemy(-40), ahead = enemy(180);
  const p = new Projectile(opts({ speed: 1200 }));
  p.update(g, 0.1); // moves 120 px
  check(side.hp === 1e6 && behind.hp === 1e6 && ahead.hp === 1e6 && p.alive, 'no hit beside, behind, or beyond this step');

  g.enemies = [];
  const early = enemy(20), late = enemy(100);
  const q = new Projectile(opts({ ...fp, kind: 'dart', speed: 1200, live: [40, 80] }));
  const mid = enemy(60); // enemies order: early, late, mid
  q.update(g, 0.1);
  check(early.hp === 1e6 && late.hp === 1e6 && mid.hp < 1e6, 'first-person free shot only hits inside its live distance range');

  g.enemies = [];
  const excl = enemy(30), marked = enemy(90), other = enemy(60);
  const m = new Projectile(opts({ tight: K, mark: marked, speed: 1200 }));
  m.update(g, 0.1);
  check(marked.hp < 1e6 && excl.hp === 1e6 && other.hp === 1e6, 'marked target remains the only target of an aimed shot');

  g.enemies = [];
  const src = enemy(30), next = enemy(90);
  const f = new Projectile(opts({ not: src, speed: 1200 }));
  f.update(g, 0.1);
  check(src.hp === 1e6 && next.hp < 1e6, 'splinter still skips the body it came from');
}

// Piercing: several enemies in one long step, in the order the shot meets them.
{
  g.enemies = [];
  const near = enemy(30), middle = enemy(65), far = enemy(100);
  const p = new Projectile(opts({ speed: 1200, pierce: 2, track: true }));
  const before = g.stats.projHits;
  p.update(g, 0.1);
  check([near, middle, far].filter((e) => e.hp < 1e6).length === 2 && !p.alive, 'piercing shot hits exactly its pierce limit in one long step');
  check(g.stats.projHits === before + 1 && [near, middle, far].every((e) => e.hp === 1e6 || e.hp === 1e6 - 10), 'tracked projectile counts as one hit and each body takes normal damage');

  g.enemies = [];
  const one = enemy(30);
  const q = new Projectile(opts({ speed: 60, pierce: 3 }));
  for (let i = 0; i < 5; i++) { one.x = q.x + 0.2; q.update(g, 1 / 60); }
  check(Math.abs((1e6 - one.hp) - [...allDamage][0]) < 1e-6, 'a piercing shot does not damage the same enemy twice');
}

// Explosive shots burst at the enemy, not at the far end of the step.
{
  g.enemies = [];
  const e = enemy(30);
  const p = new Projectile(opts({ kind: 'shell', speed: 3000, splash: 30, type: 'energy', ...fp }));
  p.update(g, 0.1);
  check(e.hp < 1e6 && !p.alive, 'fast explosive shot bursts on the enemy it crossed');
}

// Actual first-person possession path in survival.
{
  const G = new Game(resolveMap('morro')); G.mode = 'overrun';
  const ov = new Overrun(G, { humans: [0], localPid: 0, minutes: 3, bots: 0 } as ConstructorParameters<typeof Overrun>[1]);
  assert.equal(ov.action(0, 'pick', { id: 'antitank' }), '');
  for (let i = 0; i < 90 && ov.phase !== 'live'; i++) ov.update(G, 0.1);
  ov.noSpawn = true; ov.noEvents = true;
  const u = ov.me!.unit!; u.dropT = 0; G.enemies = [];
  const m: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: 0, atk: 0, atkK: 0, assist: 0, skim: [0, 2000, 2000] };
  u.manual = m; u.possessedBy = 0; u.squad.manual = true;
  const t = u.t(G);
  for (const dt of [1 / 600, 1 / 60, 0.1]) {
    let hits = 0;
    for (let i = 0; i < 10; i++) {
      G.enemies = []; G.projectiles = [];
      const at = { x: u.x + 14 + 30 + (i + 0.5) * (800 / 60), y: u.y };
      const e = ov.spawnMob('scavenger', at, 1)!;
      Object.assign(e, at); e.hp = e.maxHp = 1e6;
      G.manualUnitAttack(u, { ...t, stats: { ...t.stats, range: Math.max(t.stats.range, 1000) }, weapon: { ...t.weapon, hitscan: false, projectile: 'dart', splash: undefined } });
      const shots = [...G.projectiles];
      for (let time = 0; time < 0.5; time += dt) { for (const p of shots) if (p.alive) p.update(G, Math.min(dt, 0.5 - time + 1e-9)); }
      if (e.hp < 1e6) hits++;
    }
    console.log(`Possessed trooper free shot, dt ${(dt * 1000).toFixed(2)} ms -> ${hits}/10 hits`);
    check(hits === 10, `possessed trooper free shots hit (dt ${dt})`);
  }
  // Fast rocket-like projectile with a homing target.
  let rocketHits = 0;
  for (let i = 0; i < 10; i++) {
    g.enemies = [];
    const e = enemy(20 + (i + 0.5) * ROCKET.speed * 0.1);
    const p = new Projectile(opts({ kind: 'rocket', speed: ROCKET.speed, splash: 20, type: 'energy', homing: e, tight: K, mark: null }));
    for (let j = 0; j < 20 && p.alive; j++) p.update(g, 0.1);
    if (e.hp < 1e6) rocketHits++;
  }
  console.log(`Homing rocket: speed ${ROCKET.speed} px/s, dt 100 ms -> ${rocketHits}/10 hits`);
  check(rocketHits === 10, 'homing rockets hit at low frame rate');
}

// Co-op guests must not apply authoritative damage.
{
  g.enemies = []; g.projectiles = [];
  const e = enemy(30);
  const net = g.net;
  g.net = 'client';
  const p = new Projectile(opts({ speed: 1200 }));
  p.update(g, 0.1);
  g.net = net;
  check(e.hp === 1e6, 'co-op guest does not change enemy health; the host remains authoritative');
}

if (failures && !report) { console.error(`${failures} fast-bullet checks failed`); process.exit(1); }
console.log(failures ? `${failures} checks failed (report only)` : 'All fast-bullet checks passed');
