// t257, without a browser: how the hive's attacks are told and posed. npx tsx tests/acts_unit.ts
import assert from 'node:assert/strict';
import { POWER, act, actHit, hitKind, type ActKind } from '../src/game/acts';
import { COIL_S, REST, attackPose, coilPose, moveLen, restPose, type Pose } from '../src/fps/attackMoves';
import { AttackTrack } from '../src/fps/attackTrack';
import { OV_MONSTERS } from '../src/overrun/data';
import type { Enemy } from '../src/entities/Enemy';

const K = Object.keys(REST) as (keyof Pose)[], far = (p: Pose, q: Readonly<Pose> = REST) => Math.max(...K.map((k) => Math.abs(p[k] - q[k])));
const mob = (id: string) => ({ data: { id }, act: null, biteN: 0, ang: 0 }) as unknown as Enemy;
{ // every ability of every monster a person can play has a name of its own to draw, and a movement
  let n = 0; const kinds = new Set<ActKind>(['ram']);
  for (const m of OV_MONSTERS) { kinds.add(hitKind(m.id)); n++; for (const [i, a] of [m.ability, m.ability2, m.ability3].entries()) if (a) { const k = POWER[m.id + (i + 1)]; assert(k, `${m.id} ability ${i + 1}`); kinds.add(k); n++; } }
  const p = restPose();
  for (const k of kinds) for (const wind of [0, 0.45, 0.8]) {
    const own = k === 'fangs' || k === 'lash' || k === 'shed' || k === 'erupt' || k === 'throw' || k === 'split' || k === 'smash'; // the Worm King's necks and the giant's throwing arm move by themselves (wormKing.ts, giant.ts)
    let top = 0; for (let t = 0; t <= wind + moveLen(k) + 0.2; t += 1 / 60) for (const s of [1, -1]) { attackPose(p, k, t, wind, REST, s); assert(K.every((q) => Number.isFinite(p[q])), k); assert(p.sx > 0.6 && p.sx < 1.4 && p.sy > 0.55 && p.sy < 1.4, `${k} squash`); assert(Math.abs(p.front) < 0.8 && Math.abs(p.lean) < 0.7, `${k} bends too far`); if (t - wind < 0.16) top = Math.max(top, far(p)); }
    assert(own || top > 0.1, `${k} strikes at once (${top.toFixed(2)})`); attackPose(p, k, wind + moveLen(k) + 0.01, wind, REST); p.yaw = Math.atan2(Math.sin(p.yaw), Math.cos(p.yaw)); assert(far(p) < 0.01, `${k} settles`);
  }
  console.log(`  ${n} attacks, ${kinds.size} movements: ok`);
}
{ // no pose jumps between two frames, a blow that follows a blow included
  const e = mob('hunter'), T = new AttackTrack(), was = restPose(); let big = 0; for (let i = 0; i < 240; i++) { const t = i / 60; if (i % 42 === 0) actHit(e, t); const s = T.step(e, t, 1 / 60), p = s?.pose ?? REST; big = Math.max(big, far(p as Pose, was)); Object.assign(was, p); } assert(big < 1.1 /* a scythe coming down */, `jumps ${big.toFixed(2)}`); assert.equal(e.biteN, 6);
}
{ // it draws back for the next bite while it keeps biting, and stands easy after the last one
  const e = mob('scavenger'), T = new AttackTrack(); let coil = 0; for (let i = 0; i < 200; i++) { const t = i / 60; if (i === 0 || i === 36 || i === 72) actHit(e, t); const s = T.step(e, t, 1 / 60); if (i > 60 && i < 72) coil = Math.max(coil, s?.coil ?? 0); if (i > 160) assert.equal(s, null, 'at ease'); } assert(coil > 0.8, `coil ${coil}`); assert(coilPose(restPose(), 'bite', 1).lean < 0 && COIL_S < 0.3);
}
{ // the same attack told twice is one; a slow device still sees the blow go by; news that comes late is not played from the start
  const e = mob('boss_scarab'); act(e, 'laser', 1, 0.45); act(e, 'laser', 1.5); assert.equal(e.act!.n, 1); act(e, 'laser', 4); assert.equal(e.act!.n, 2);
  const T = new AttackTrack(), h = mob('charger'); act(h, 'charge', 0); let hit = 0; for (let t = 0; t < 2.4; t += 0.2) { const s = T.step(h, t, 0.2); if (s && s.p0 < 0.1 && s.p >= 0.1) hit++; } assert.equal(hit, 1);
  const l = mob('hunter'); act(l, 'pounce', 0); assert.equal(new AttackTrack().step(l, 30, 1 / 60), null);
}
console.log('attacks: all passed');
