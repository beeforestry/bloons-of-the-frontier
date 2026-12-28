// t251 hive nests, without a browser: npx tsx tests/nests_unit.ts [map]      other dice: SEED=2
import assert from 'node:assert/strict';
import { Game } from '../src/game/Game';
import { resolveMap } from '../src/data/maps';
import { Overrun } from '../src/overrun/Overrun';
import { NEST } from '../src/overrun/nests';
let seed = +(process.env.SEED ?? 1); Math.random = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const D = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

for (const map of process.argv[2] ? [process.argv[2]] : ['morro', 'tropical']) {
  const match = (o: { minutes: number; hiveRounds?: boolean }) => { const g = new Game(resolveMap(map)); g.mode = 'overrun' as never; const ov = new Overrun(g, { humans: [0], localPid: 0, bots: 0, ...o }); assert.equal(ov.action(0, 'pick', { id: 'marine' }), ''); ov.pack = { update() {}, heading: () => null, size: 0, steered: 0 } as never; return ov; };
  const run = (ov: Overrun, s: number, stop?: () => boolean) => { const u = ov.me!.unit!; for (let t = 0; t < s; t += 1 / 30) { ov.g.update(1 / 30); u.health.hp = u.health.max; if (stop?.()) return true; } return false; };
  for (const [name, o] of [['timed', { minutes: 10 }], ['no limit', { minutes: -1 }]] as const) {
    const ov = match(o), g = ov.g, u = ov.me!.unit!, n = ov.nests; run(ov, 1); n.t = 0.01;
    assert(run(ov, 1, () => n.open.length > 0), `${name}: one opens`); const e = n.open[0], m = D(e, u) * ov.S;
    assert(m >= NEST.minM - 1 && m <= NEST.maxM + 1, `${name}: ${m} m off`); assert(g.walkable(e.x, e.y) && g.grid.isLandAt(e.x, e.y)); assert(!ov.charmable(e));
    // it stands still, whatever hits it, and hatches bugs that do not hold up the horde
    const at = { x: e.x, y: e.y }; e.takeDamage(g, 10, 'ballistic', u, { src: u as never, fp: true } as never); run(ov, NEST.open + 1); assert(D(e, at) < 0.01, 'stands still'); const brood = [...ov.mobs].filter((q) => q !== e && q.ov.mother === e.uid); assert(brood.length >= 2, `${name}: hatches ${brood.length}`);
    run(ov, 45); const own = [...ov.mobs].filter((q) => q.alive && q !== e && q.ov.mother === e.uid).length; assert(own <= NEST.own, `at most ${NEST.own}, has ${own}`);
    // explosives do more
    const h0 = e.hp; e.takeDamage(g, 40, 'ballistic', u, { src: u as never }); const gun = h0 - e.hp, h1 = e.hp; e.takeDamage(g, 40, 'explosive', u, { src: u as never }); assert(Math.abs((h1 - e.hp) / gun - NEST.boom) < 0.01);
    // blown up: it pays, takes the bugs beside it along, and the horde waits
    const near = ov.spawnMob('scavenger', { x: e.x + ov.px(2), y: e.y }, 1), pts = ov.me!.points; e.takeDamage(g, 1e6, 'ballistic', u, { src: u as never }); g.update(1 / 30); assert(!e.alive && !near.alive, 'the blast takes its neighbours'); assert(ov.me!.points - pts >= 200); assert.equal(n.open.length, 0);
    const wild = () => { let k = 0; for (const q of ov.mobs) if (q.ov.mother == null) k++; return k; }, w0 = wild(); if (!ov.surging) { run(ov, NEST.lull - 1); assert(wild() <= w0 + 5, 'the horde holds back'); }
    // never more than two, and none in the last minute
    for (let i = 0; i < 4; i++) { n.t = 0; run(ov, 0.2); } assert(n.open.length <= NEST.max); console.log(`  ${map} ${name}: ok (${Math.round(m)} m off, ${brood.length} hatched at once)`);
  }
  { const ov = match({ minutes: 10 }); run(ov, 1); ov.timeLeft = 50; run(ov, 0.2); ov.nests.t = 0; run(ov, 1); assert.equal(ov.nests.open.length, 0, 'none in the final surge'); }
  { const ov = match({ minutes: 0, hiveRounds: true }); run(ov, 90); assert.equal(ov.nests.stats.opened, 0, 'Hive Rounds counts its bugs: no nests there'); }
}
console.log('nests: all passed');
