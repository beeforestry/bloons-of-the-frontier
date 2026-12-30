// t257: the Skyranger Gunship is a troop that flies, no longer a tower. npx tsx tests/skyranger_unit.ts [map]
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { applySave, snapshot, type SaveData } from '../src/game/Save';
import { resolveMap } from '../src/data/maps';
import { TOWERS, towerById } from '../src/data/towers';
import { FLIGHT, UNITS, unitById } from '../src/data/units';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const D = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
assert(!TOWERS.some((t) => /heli|skyranger/i.test(t.id + t.name)), 'not among the towers'); assert.throws(() => towerById('unsc_heli'));
const d = unitById('skyranger'); assert(UNITS.includes(d) && d.flies && d.vehicle && d.tiers.length === 3);

for (const map of process.argv[2] ? [process.argv[2]] : ['morro', 'tropical']) {
  const fresh = () => { const g = new Game(resolveMap(map)); g.state = 'playing' as never; g.res.load({ credits: 1e6, scrap: 1e6 }, true); Object.defineProperty(g, 'tech', { value: 3 }); Object.defineProperty(g, 'popCap', { value: 99 }); return g; };
  const run = (g: Game, s: number, f?: () => void) => { for (let t = 0; t < s; t += 1 / 30) { g.update(1 / 30); f?.(); } };
  /** A big bug that stands where it is put. */
  const post = (g: Game, x: number, y: number) => { const e = g.spawnEnemy('charger', 0, 0, 0, 1); e.maxHp = e.hp = 1e6; e.x = x; e.y = y; e.update = () => {}; return e; };
  const lane = (g: Game, k = 0.5) => g.paths[0].at(g.paths[0].length * k);
  { // it comes in from the edge of the map, and flies where it is told: over water, walls, towers and the HQ
    const g = fresh(), at = lane(g);
    const s = g.deploySquad('skyranger', at)!; assert(s, 'can be fielded'); const u = s.units[0]; assert(u.dropT <= 0, 'no drop pod'); assert(Math.min(u.x, u.y, g.map.width - u.x, g.map.height - u.y) < 20, 'from the edge'); const far = D(u, at), v = u.t(g).stats.speed;
    let top = 0; let last = { x: u.x, y: u.y }; run(g, far / v + 6, () => { top = Math.max(top, D(u, last) * 30); last = { x: u.x, y: u.y }; }); assert(D(u, at) < 14, `at its post (${D(u, at).toFixed(0)} px off)`); assert(top <= v * 1.35, `no jumps (${top.toFixed(0)} px/s)`); assert(s.arrived());
    let sea: { x: number; y: number } | null = null; for (let y = 60; y < g.map.height - 60 && !sea; y += 90) for (let x = 60; x < g.map.width - 60; x += 90) if (g.isWaterAt(x, y)) { sea = { x, y }; break; }
    for (const to of [sea!, { x: g.hq.x, y: g.hq.y }]) { g.moveSquad(s, to); run(g, D(u, to) / v + 6); assert(D(u, to) < 14, 'there'); }
    // Shift-click points in a row, and a patrol
    const a = lane(g, 0.3), b = lane(g, 0.7); g.moveSquad(s, a); g.moveSquad(s, b, true); run(g, (D(u, a) + D(a, b)) / v + 12); assert(D(u, b) < 20, 'both points');
  }
  { // it hunts near its post, stops short, comes home; on Hold it stays
    const g = fresh(), at = lane(g), s = g.spawnSquad(d, at, false), u = s.units[0]; run(g, 1); const R = u.range(g), e = post(g, at.x + R + 120, at.y);
    run(g, 5); assert(D(u, at) > 60 && D(u, e) < R && D(u, e) > R * 0.3, `goes for it (${D(u, at) | 0} from home, ${D(u, e) | 0} from it)`); assert(e.hp < 1e6, 'and hits it'); e.hp = 0; e.alive = false; g.enemies.length = 0; run(g, 6); assert(D(u, at) < 14, 'home again');
    s.stance = 'hold'; post(g, at.x + R + 120, at.y); run(g, 3); assert(D(u, at) < 14, 'Hold');
  }
  { // nothing on the ground blocks, bites or steps on it; a marine in the same place is
    for (const id of ['skyranger', 'marine']) {
      const g = fresh(), at = lane(g, 0.4), s = g.spawnSquad(unitById(id), at, false); s.stance = 'hold'; for (const u of s.units) { u.cooldown = 1e9; u.specialT = 1e9; } const e = g.spawnEnemy('charger', g.paths[0].length * 0.4 - 60, 0, 0, 1); e.maxHp = e.hp = 1e6; const d0 = e.progress, h = s.units[0].health.max;
      run(g, 5, () => { for (const u of s.units) { u.cooldown = 1e9; } }); const flew = id === 'skyranger'; if (flew) { assert.equal(g.findBlocker(e), null); assert(e.progress - d0 > 80, `walks on under it (${(e.progress - d0) | 0})`); assert.equal(s.units[0].health.hp, h, 'unhurt'); g.stompUnits(e, 500); assert.equal(s.units[0].health.hp, h); assert.equal(g.nearestTroop(at, 200), null); assert.equal(s.units[0].takeDamage(g, 50) > 0, true, 'but it can be shot'); }
      else assert(s.units.some((u) => !u.alive || u.health.frac < 1) || e.blockedBy, 'a marine stands in the way');
    }
  }
  { // stronger with each rank; rockets from the second
    const dps: number[] = []; for (const t of [0, 1, 2]) { const g = fresh(), at = lane(g), s = g.spawnSquad(d, at, false); g.unitTiers.skyranger = t; run(g, 0.5); const e = post(g, at.x + 60, at.y); run(g, 12); dps.push((1e6 - e.hp) / 12); void s; } assert(dps[1] > dps[0] * 1.3 && dps[2] > dps[1] * 1.3, dps.map((n) => n.toFixed(1)).join()); console.log(`  ${map} damage a second: ${dps.map((n) => n.toFixed(1)).join(', ')}`);
  }
  { // played in first person: it goes where you steer, over what stops people
    const g = fresh(), s = g.spawnSquad(d, { x: g.hq.x, y: g.hq.y + 260 }, false), u = s.units[0]; assert(g.possessCtl(u, { mx: 0, my: -1, aim: -Math.PI / 2, fire: true } as never)); const y0 = u.y; run(g, 6); assert(u.y < y0 - 200, `over the HQ (${(y0 - u.y) | 0} px)`); g.possessCtl(u, null);
  }
  { // a save from when it was a tower: it comes back as a troop at the same spot, with the rank its upgrades were worth; and a new save keeps it
    const g = fresh(), at = lane(g, 0.6), old: SaveData = { ...snapshot(g, 'easy' as never), towers: [{ id: 'unsc_heli', c: 5, r: 5, x: at.x, y: at.y, tier: 0, tg: 'first' as never, up: '320' }, { id: 'unsc_heli', c: 9, r: 9, tier: 1, tg: 'first' as never }] };
    const h = fresh(); applySave(h, old); const sky = h.squads.filter((q) => q.data.id === 'skyranger'); assert.equal(sky.length, 2); assert(D(sky[0].units[0], at) < 1); assert.equal(h.unitTier('skyranger'), 2); assert(!h.towers.length);
    const again = JSON.parse(JSON.stringify(snapshot(h, 'easy' as never))) as SaveData, k = fresh(); applySave(k, again); assert.equal(k.squads.filter((q) => q.data.id === 'skyranger').length, 2); assert.equal(k.unitTier('skyranger'), 2);
  }
  console.log(`  ${map}: ok`);
}
assert(FLIGHT.m > 4); console.log('gunship: all passed');
