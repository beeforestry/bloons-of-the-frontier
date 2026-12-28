// t246 dropships, without a browser: npx tsx tests/rift_unit.ts
// Every mode gets its ship; shot down early nobody lands; shot down late the wreck falls on whatever is below; the counts stay right.
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { RIFT } from '../src/game/rift';
import { resolveMap } from '../src/data/maps';
import { buildWaves, procWave } from '../src/data/waves';
import { CARDS, Versus } from '../src/net/Versus';
import { Overrun } from '../src/overrun/Overrun';
import type { Enemy } from '../src/entities/Enemy';

const run = (g: Game, s: number, each?: () => boolean | void) => { for (let t = 0; t < s; t += 1 / 30) { g.update(1 / 30); if (each?.()) return true; } return false; };
const kinds = (g: Game, id: string) => g.enemies.filter((e) => e.alive && e.data.id === id).length;
const kill = (g: Game, e: Enemy) => { for (let i = 0; i < 50 && e.alive; i++) e.takeDamage(g, 1e5, 'ballistic', { x: e.x, y: e.y + 50 }, { antiAir: true, ap: true }); };

// the same dice every run; another set: SEED=2 npx tsx tests/rift_unit.ts
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

for (const map of ['morro', 'tropical']) {
  console.log(map);
  { // lanes: it flies in from outside, hovers, lands four on the road and leaves; the towers' own targeting may reach it, ground guns may not
    for (let lane = 0; lane < new Game(resolveMap(map)).paths.length; lane++) {
      const g = new Game(resolveMap(map)), e = g.spawnEnemy(RIFT.ship, 0, 0, lane, 2), hp = g.hq.health.hp;
      run(g, 0.1); const f = g.rifts.of(e)!; assert(f, 'a flight'); assert(Math.hypot(e.x - f.x, e.y - f.y) > 500, 'starts far off');
      assert.equal(e.takeDamage(g, 50, 'sharp', undefined, {}), 0, 'aircraft: no ground weapon'); run(g, RIFT.inS + 0.5); assert(Math.hypot(e.x - f.x, e.y - f.y) < 1, 'hovers over its ring');
      const lead = e.predict(g, 0.5); assert(Math.hypot(lead.x - e.x, lead.y - e.y) < 1);
      run(g, RIFT.dropS - RIFT.inS); assert.equal(kinds(g, RIFT.troop), RIFT.td.load, 'four land'); for (const l of g.enemies.filter((q) => q.data.id === RIFT.troop)) { assert.equal(l.lane, g.rifts.road(lane)); assert.equal(l.maxHp, 112); }
      run(g, 4); assert(!e.alive && !g.rifts.flights.length, 'gone'); assert.equal(g.hq.health.hp, hp, 'a ship never costs lives'); assert.equal(g.rifts.stats.downed, 0);
    }
  }
  { // t248: never at the base: the ship, its lancers and its way out keep their distance on every road, also in a planned wave and from the Versus card
    const g = new Game(resolveMap(map)), S = g.map.mpp!, hq = (q: { x: number; y: number }) => Math.hypot(q.x - g.hq.x, q.y - g.hq.y) * S; let near = Infinity, pads = Infinity;
    for (let lane = 0; lane < g.paths.length; lane++) for (let i = 0; i < 60; i++) {
      const e = g.spawnEnemy(RIFT.ship, 0, 0, lane, 1); g.rifts.fly(e, 0.001); const f = g.rifts.of(e)!;
      for (const q of [f, ...f.sites]) { near = Math.min(near, hq(q)); for (const [x, y] of g.map.pads) pads = Math.min(pads, Math.hypot(q.x - x, q.y - y) * S); assert(q.x > 0 && q.y > 0 && q.x < g.map.width && q.y < g.map.height, 'on the map'); }
      for (let t = 0; t < f.end; t += 0.2) assert(hq(g.rifts.pose(f, t)) >= RIFT.td.hqM - 2, `the ship passes the base at ${t.toFixed(1)} s`); g.rifts.dismiss(e);
    }
    assert(near >= RIFT.td.hqM && pads >= RIFT.td.padM, `lands ${near.toFixed(0)} m from the HQ, ${pads.toFixed(0)} m from a pad`); console.log(`  lands at least ${near.toFixed(0)} m from the HQ and ${pads.toFixed(0)} m from its pads`);
    for (let w = 0; w < 18; w++) for (const q of g.waves.plan(g, w)?.queue ?? []) if (q.id === RIFT.ship) assert.equal(q.lane, g.rifts.road(q.lane), 'the brief shows the road it takes');
  }
  { // shot down with everyone aboard: nobody lands, all of them pay, and the wreck hurts the road
    const g = new Game(resolveMap(map)), e = g.spawnEnemy(RIFT.ship, 0, 0, 0, 1); run(g, RIFT.inS + 0.6); const f = g.rifts.of(e)!, res = g.res.credits, kills = g.stats.kills;
    const under = g.spawnEnemy('charger', f.d, 0, 0, 1), away = g.spawnEnemy('charger', f.d + 700, 0, 0, 1); kill(g, e);
    assert.equal(g.stats.kills - kills, 1 + RIFT.td.load); assert(g.res.credits - res >= (30 + 9 * RIFT.td.load) * g.bountyMul - 1); assert.equal(g.rifts.wrecks.length, 1); assert(under.alive, 'the wreck is still falling');
    run(g, 2); assert(!under.alive, 'crushed'); assert(away.alive); run(g, 6); assert.equal(g.rifts.wrecks.length, 0); assert.equal(g.rifts.stats.landed, 0);
  }
  { // shot down after they jumped: it comes down on them
    const g = new Game(resolveMap(map)), e = g.spawnEnemy(RIFT.ship, 0, 0, 0, 1); run(g, RIFT.dropS + 0.15); assert.equal(kinds(g, RIFT.troop), 4); kill(g, e); run(g, 2); console.log('  late kill: lancers left', kinds(g, RIFT.troop)); assert(kinds(g, RIFT.troop) < 4);
  }
  { // Versus
    const g = new Game(resolveMap(map)), vs = new Versus(300, 0, 1); g.versus = vs as never; vs.s.te = 100; assert(CARDS.some((c) => c.id === 'dropship')); assert.equal(vs.playCard(g, 'dropship', 1), null); assert(run(g, 8, () => kinds(g, RIFT.troop) === 4), 'the card lands four');
  }
  { // a guest: the flight travels as a row and the clocks agree
    const h = new Game(resolveMap(map)), c = new Game(resolveMap(map)), e = h.spawnEnemy(RIFT.ship, 0, 0, 0, 1); run(h, 1.5); const row = JSON.parse(JSON.stringify(h.rifts.snap()));
    c.net = 'client' as never; c.syncing = true; const m = c.spawnEnemy(RIFT.ship, 0, 0, 0, 1); c.syncing = false; c.rifts.load(row, (u) => (u === e.uid ? m : undefined)); assert(Math.hypot(m.x - e.x, m.y - e.y) < 25); run(h, 1); run(c, 1); assert(Math.hypot(m.x - e.x, m.y - e.y) < 25);
    c.emitDeath({ uid: m.uid, id: RIFT.ship, x: m.x, y: m.y, dx: 1, dy: 0, ang: 0, cause: 'boom', boss: false, layer: false, shatter: false }); m.alive = false; assert.equal(c.rifts.wrecks.length, 1); run(c, 2); assert(c.rifts.wrecks[0].down);
  }
  const match = (o: { minutes: number; rounds?: boolean; hiveRounds?: boolean }) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; return ov; };
  for (const [name, o] of [['timed survival', { minutes: 10 }], ['survival without a limit', { minutes: -1 }], ['Hive Rounds', { minutes: 0, hiveRounds: true }]] as const) {
    const ov = match(o), g = ov.g, u = ov.me!.unit!; u.hpMul = 1; ov.noEvents = true; const keep = () => { u.health.hp = u.health.max; u.dropT = 0; };
    ov.noSpawn = true; run(g, 1, keep); const e = ov.sendShip(3)!; assert(e, name); assert(!e.hunt && !ov.mobs.has(e)); const f = g.rifts.of(e)!, m = Math.hypot(f.x - u.x, f.y - u.y) * ov.S; assert(m < 70, `${name}: lands ${m} m off`);
    run(g, RIFT.dropS + 0.3, keep); let n = 0; for (const q of ov.mobs) if (q.data.id === RIFT.troop) { n++; assert(q.maxHp === RIFT.ov.troopHp); } assert.equal(n, 3, name);
    const e2 = ov.sendShip(3)!, pts = ov.me!.points; run(g, RIFT.inS + 0.5, keep); e2.lastUnitSrc = u as never; e2.takeDamage(g, 1e5, 'ballistic', u, { antiAir: true, src: u as never }); assert(!e2.alive); assert(ov.me!.points - pts >= 150 + 3 * 40, name); assert.equal(g.rifts.aboard, 0); run(g, 2, keep); console.log('  ' + name + ': ok');
  }
  { // the directors send them by themselves, and a round still ends
    const ov = match({ minutes: 0, hiveRounds: true }), g = ov.g, u = ov.me!.unit!; (u as { takeDamage: unknown }).takeDamage = () => 0; let ships = 0; const seen = new Set<number>();
    for (let t = 0; t < 420 && ov.round < 9; t += 1 / 20) { g.update(1 / 20); for (const q of g.enemies) { if (q.data.id === RIFT.ship && !seen.has(q.uid)) { seen.add(q.uid); ships++; } else if (q.data.id !== RIFT.ship && q.alive && Math.random() < 0.02) q.takeDamage(g, 1e6, 'explosive', undefined, { antiAir: true }); } }
    console.log('  Hive Rounds by itself: round', ov.round, 'ships', ships, 'landed', g.rifts.stats.landed); assert(u.alive, 'the stand-in survivor must live'); assert(ov.round >= 9, 'rounds keep ending'); assert(ships > 0);
  }
  { // Last Signal: the carrier itself can go down now
    const ov = match({ minutes: 0, rounds: true }), g = ov.g, R = ov.rounds!, u = ov.me!.unit!; let shot = 0, carriers = 0; R.begin();
    for (let t = 0; t < 900 && ov.phase === 'live' && shot < 2; t += 1 / 20) { g.update(1 / 20); u.health.hp = u.health.max; for (const q of [...ov.mobs]) q.takeDamage(g, 1e6, 'explosive', undefined, { antiAir: true });
      if (R.ship?.alive && R.arrival && R.arrival.elapsed > 2) { carriers++; const left = R.remaining, sz = R.arrival.size; R.ship.takeDamage(g, 1e5, 'ballistic', u, { antiAir: true, src: u as never }); g.update(1 / 20); assert(!R.ship && R.arrival!.aborted); assert(R.remaining <= left - sz + 1, 'they count as beaten'); shot++; } }
    assert(shot === 2, 'two carriers in a mission'); console.log('  Last Signal: carriers shot down', shot);
  }
}
{ const w = buildWaves(40), at = w.flatMap((q, i) => (q.groups.some((x) => x.enemy === RIFT.ship) ? [i + 1] : [])); console.log('waves with a dropship', at.join(' ')); assert(at[0] === 8 && at.length >= 8); assert(procWave(102).groups.some((x) => x.enemy === RIFT.ship)); }
console.log('rift: all passed');
