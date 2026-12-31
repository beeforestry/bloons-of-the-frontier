// t267, without a browser: how the Hive Gargoyle flies and falls. Drawings only: nothing here may change a match. npm run test:wings
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { standH } from '../src/data/terrain';
import { Overrun } from '../src/overrun/Overrun';
import { Falls, WING, Wings, fallOver, fallPose, spins } from '../src/game/wings';

for (const map of ['tropical', 'morro']) {
  const M = resolveMap(map), S = M.mpp ?? 0.125;
  { // on a lane: it sways and leans, stays near where the game has it, and the game does not notice
    const g = new Game(M), g2 = new Game(M), at = g.paths[0].length * 0.3, e = g.spawnEnemy('gargoyle', at), e2 = g2.spawnEnemy('gargoyle', at), W = new Wings(); let bank = 0, side = 0, beat = 0, low = 9, high = 0, last = 0, jump = 0;
    for (let i = 0; i < 60 * 8 && e.alive; i++) { g.update(1 / 60); g2.update(1 / 60); const p = W.pose(e, g.time, S); assert([p.alt, p.side, p.bank, p.pitch, p.beat, p.sweep].every(Number.isFinite)); bank = Math.max(bank, Math.abs(p.bank)); side = Math.max(side, Math.abs(p.side)); low = Math.min(low, p.alt); high = Math.max(high, p.alt); if (i) jump = Math.max(jump, Math.abs(p.side - last)); last = p.side; assert(p.beat >= beat - 1e-9); beat = p.beat; assert.equal(p.sweep, 0); }
    assert(bank > 0.25 && bank < 0.9, `bank ${bank}`); assert(side > 0.4 && side <= WING.weave + 0.01, `side ${side}`); assert(jump < 0.08, `smooth ${jump}`); assert(low > 5 && high < 8); assert.deepEqual([e.x, e.y, e.hp], [e2.x, e2.y, e2.hp]);
    const q = W.pose(e, g.time, S); assert.deepEqual({ ...q }, { ...W.pose(e, g.time, S) }, 'paused: it holds still');
  }
  { // survival: wings swept back in a dive and open again after it
    const g = new Game(M); g.mode = 'overrun'; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, minutes: 10 } as never); ov.action(0, 'pick', { id: 'marine' }); for (let i = 0; i < 40; i++) g.update(1 / 20); (ov as unknown as { noSpawn: boolean }).noSpawn = false;
    const u = ov.me!.unit!, e = ov.spawnMob('gargoyle', { x: u.x + 9 / S, y: u.y }, 1, 1, 1); e.hp = e.maxHp = 1e9; const W = new Wings(), seen: Record<string, number> = {}; let dive = 0, open = 1;
    for (let i = 0; i < 60 * 14; i++) { u.health.hp = u.health.max; g.update(1 / 60); const p = W.pose(e, g.time, S, standH(M, e.x, e.y)), m = ov.wasps.mode(e); seen[m] = (seen[m] ?? 0) + 1; if (m === 'dive') dive = Math.max(dive, p.sweep); if (m === 'circle') open = Math.min(open, p.sweep); }
    assert(seen.dive > 0, JSON.stringify(seen)); assert(dive > 0.6, `swept ${dive}`); assert(open < 0.05);
  }
  { // shot: it reaches the ground, one wing short, and is gone after a while; blown up or frozen it breaks as before
    const g = new Game(M), F = new Falls(WING.max2d), gh = (x: number, y: number) => standH(M, x, y); F.take(g.deaths, g.deathSeq, gh, g.time);
    const kill = (t: string) => { const e = g.spawnEnemy('gargoyle', g.paths[0].length * 0.4); g.update(1 / 30); e.takeDamage(g, 1e9, t as never, { x: e.x - 40, y: e.y }, { antiAir: true }); assert(!e.alive); return g.deaths.at(-1)!; };
    const d = kill('bullet'); assert(spins(d)); assert.equal(F.take(g.deaths, g.deathSeq, gh, g.time).length, 1); let hits = 0, t = 0; const f = F.list[0]; let prev = fallPose(f, S), hop = 0;
    while (F.list.length) { F.step(1 / 60, () => hits++); t += 1 / 60; const p = fallPose(f, S); assert(p.h >= -1e-6 && p.wing.h >= 0); hop = Math.max(hop, Math.hypot(p.x - prev.x, p.y - prev.y) * S, Math.abs(p.h - prev.h)); prev = p; assert(t < 9); }
    assert.equal(hits, 1); assert(hop < 0.4, `no jumps ${hop}`); assert(fallOver(f) && prev.h < 0.01 && Math.hypot(prev.x - d.x, prev.y - d.y) * S < 9); assert.equal(spins({ ...d, cause: 'boom' }), false); assert.equal(spins({ ...d, cause: 'ice' }), false); assert.equal(spins({ ...d, id: 'hunter' }), false);
    for (let i = 0; i < 30; i++) kill('bullet'); F.take(g.deaths, g.deathSeq, gh, g.time); assert(F.list.length <= WING.max2d); g.deaths.length = 0; F.take([], 0, gh, 0); assert.equal(F.list.length, 0, 'a new match starts clean');
  }
  console.log(`  ${map}: ok`);
}
console.log('wings: ok'); process.exit(0);
