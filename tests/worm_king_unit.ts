// t266: the Worm King's body, as both views draw it (src/game/kingPose.ts): he comes up out of the ground, his heads come down when he strikes, he falls when he
// dies and is gone at the end, always in one piece; his files are there and fit what the code asks of them. Run: npm run test:wormking
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { KING_DIE, KING_RISE, KNODES, KRINGS, KingPose, STRANDS, kingAge, type KingBlow } from '../src/game/kingPose';
import type { Enemy } from '../src/entities/Enemy';

const necks = STRANDS.map((c, i) => (c.coil ? -1 : i)).filter((i) => i >= 0), at = (p: KingPose, i: number, j: number) => { const k = (i * KNODES + j) * 3; return [p.pos[k], p.pos[k + 1], p.pos[k + 2]] as const; };
const run = (p: KingPose, from: number, till: number, o: { dead?: boolean; blow?: (t: number) => KingBlow | null; wind?: number; hp?: number; mps?: number; still?: boolean; look?: (p: KingPose, t: number) => void } = {}) => { for (let t = from; t < till; t += 1 / 60) { p.step({ x: (o.mps ?? 0) * t, y: 0, yaw: 0, time: 50 + t, dt: 1 / 60, wind: o.wind ?? 0, hp: o.hp ?? 1, still: !!o.still, age: o.dead ? 99 : t, dead: o.dead ? t : -1, blow: o.blow?.(t) ?? null, bit: false }); whole(p); o.look?.(p, t); } return p; };
/** In one piece: no holes, no numbers gone wrong, backs square to the body. */
function whole(p: KingPose) {
  for (const a of [p.pos, p.rad, p.back, p.dir, p.open]) for (const v of a) assert(Number.isFinite(v));
  STRANDS.forEach((c, i) => { const most = ((c.h * p.size) / KRINGS) * 2.6; for (let j = 0; j < KNODES; j++) { const k = (i * KNODES + j) * 3; assert(p.rad[i * KNODES + j] > 0.05); assert(Math.abs(p.back[k] * p.dir[k] + p.back[k + 1] * p.dir[k + 1] + p.back[k + 2] * p.dir[k + 2]) < 1e-3); if (j) { const a = at(p, i, j - 1), b = at(p, i, j), d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); assert(d < most, `strand ${i} ring ${j}: ${d.toFixed(2)} m apart`); } } });
  for (const v of p.open) assert(v >= 0 && v <= 1);
}
const top = (p: KingPose, i: number) => Math.max(...Array.from({ length: KNODES }, (_, j) => at(p, i, j)[1])), head = (p: KingPose, i: number) => at(p, i, KRINGS);

// he rises
let p = new KingPose(); run(p, 0, 0.35); assert(necks.every((i) => !p.shown[i] || top(p, i) < 0.1), 'nothing but heaving earth at first'); assert(p.mound > 0.5);
let high = 0; run(p, 0.35, KING_RISE + 1, { look: (q) => { high = Math.max(high, top(q, 0)); } }); assert(high > 3 && high < 6.5, `the great one stands ${high.toFixed(1)} m high`); assert(necks.every((i) => top(p, i) > 1.4), 'all three are up'); assert(head(p, 0)[0] > 1, 'and look ahead');
// he idles and walks
run(p, 3, 20); let lo = 9; run(p, 20, 30, { mps: 5, look: (q) => { lo = Math.min(lo, top(q, 0)); } }); assert(lo > 2, 'upright while he moves'); assert(p.walked > 40, 'and his body slides on with the way he goes');
// he strikes: every head is on the ground ahead when the blow lands, and up again after
const lash = (t: number): KingBlow => { const d = t < 0.1 ? t * 12 : t < 0.3 ? 1.2 : Math.max(0, 1.2 - (t - 0.3) * 4); return { act: null, down: [d, d, d], wild: 0, coil: 0 }; }; p = run(new KingPose(), 3, 6); const was = head(p, 0)[1]; for (let t = 0; t < 0.25; t += 1 / 60) p.step({ x: 0, y: 0, yaw: 0, time: 56 + t, dt: 1 / 60, wind: 0, hp: 1, still: false, age: 9, dead: -1, blow: lash(t), bit: false }); assert(head(p, 0)[1] < was - 1 && head(p, 0)[1] < 1.2, 'the lash brings the head down'); assert(head(p, 0)[1] > 0, 'on the ground, not through it'); assert(p.open[0] > 0.6, 'jaws open');
// hurt, he is smaller; frozen, he hardly moves
assert(run(new KingPose(), 3, 8, { hp: 0.1 }).size < 0.8); const f = run(new KingPose(), 3, 5, { still: true }), a0 = head(f, 0), b0 = head(run(f, 5, 5.5, { still: true }), 0); assert(Math.hypot(a0[0] - b0[0], a0[1] - b0[1]) < 0.25, 'frozen');
// he dies: a scream, down on the ground, then under it
p = run(new KingPose(), 3, 6); run(p, 0, 0.4, { dead: true }); assert(p.open[0] > 0.9 && top(p, 0) > 3, 'he screams'); run(p, 0.4, 2.4, { dead: true }); for (const i of necks) { assert(top(p, i) < 1.3, `strand ${i} lies: ${top(p, i).toFixed(2)}`); assert(head(p, i)[1] > 0.05, 'on the ground'); } run(p, 2.4, KING_DIE, { dead: true }); assert(STRANDS.every((_, i) => top(p, i) + 0.45 < 0.5), 'and is gone'); assert(p.pale > 0.95);
// changing the view does not bring him up twice; a picture that comes late does not make him miss his entrance
const e = {} as Enemy; assert.equal(kingAge(e, 10), 0); assert.equal(kingAge(e, 14), 4); assert.equal(kingAge(e, 14, true), 4); const e2 = {} as Enemy; kingAge(e2, 10, true); assert.equal(kingAge(e2, 11, true), 0); assert.equal(kingAge(e2, 11.5), 0.5);

// his files
const D = JSON.parse(readFileSync('src/render/kingTop.json', 'utf8')) as { u: number; n: number; ring: number[]; spur: number[]; head: number[]; crown: number[]; soil: number[] }, webp = (f: string) => { const b = readFileSync(f), k = b.toString('latin1', 12, 16); assert.equal(k, 'VP8X', f); return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)] as const; }, [w, h] = webp('public/assets/v3/worm_king_top2.webp');
assert.equal(D.ring.length, 9 * D.n * 6); assert.equal(D.spur.length, 9 * D.n * 6); assert.equal(D.head.length, 3 * 8 * D.n * 6); assert.equal(D.crown.length, 8 * D.n * 6); assert.equal(D.soil.length, 6);
for (const r of [D.ring, D.spur, D.head, D.crown, D.soil]) for (let i = 0; i < r.length; i += 6) { assert(r[i] + r[i + 2] <= w && r[i + 1] + r[i + 3] <= h, 'inside the sheet'); if (r !== D.crown) assert(r[i + 2] > 4 && r[i + 3] > 4, 'nothing missing'); }
const kb = (f: string) => statSync(f).size / 1024; assert(kb('public/assets/v3/worm_king_top2.webp') < 800);
for (const f of ['public/assets/solid/worm_king2.glb', 'public/assets/solid/lite/worm_king2.glb']) { const b = readFileSync(f), g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as { nodes: { name: string }[]; meshes: { primitives: { attributes: Record<string, number> }[] }[] }; for (const n of ['skin', 'head', 'spines', 'crown']) assert(g.nodes.some((q) => q.name === n || q.name === 'lo_' + n), `${f}: ${n}`); assert(g.meshes.every((m) => m.primitives.every((q) => 'JOINTS_0' in q.attributes && 'WEIGHTS_0' in q.attributes))); }
console.log(`worm king: rises to ${high.toFixed(1)} m, strikes, dies and is gone; map sheet ${w}x${h}, ${kb('public/assets/v3/worm_king_top2.webp') | 0} KB; model ${kb('public/assets/solid/worm_king2.glb') | 0} KB, light ${kb('public/assets/solid/lite/worm_king2.glb') | 0} KB`);
