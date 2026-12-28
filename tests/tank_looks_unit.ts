// The Bulwark Battle Tank's ten looks, without a browser: npm run test:tank
// Every build wears its own picture and model, the files are there and hold the moving parts, and the hull, turret and gun move as they should.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { PATHS, allBuilds, artLook, leadPath, bestStep, lookTier, upKey } from '../src/data/paths';
import '../src/data/upgrades';
import { TOWERS } from '../src/data/towers';
import { BULWARK_FOOT, BULWARK_MUZZLE } from '../src/render/bulwarkArt';
import MANIFEST from '../src/render/art.manifest.json';
import { driveBulwark, type BulwarkRig } from '../src/fps/bulwark3d';

const looks = new Map<number, string[]>();
for (const u of allBuilds()) { const k = artLook('unsc_tank', u); assert(k >= 0 && k <= 9, upKey(u)); (looks.get(k) ?? looks.set(k, []).get(k)!).push(upKey(u)); const p = leadPath(u); assert.equal(k, p == null ? 0 : p * 3 + bestStep(u), upKey(u)); }
assert.equal(looks.size, 10); assert.deepEqual([artLook('unsc_tank', [3, 2, 0]), artLook('unsc_tank', [2, 3, 0]), artLook('unsc_tank', [0, 2, 3]), artLook('unsc_tank', [0, 0, 1])], [3, 6, 9, 7]);
for (const t of TOWERS) if (t.id !== 'unsc_tank' && t.id !== 'unsc_destroyer' && PATHS[t.id]) for (const u of allBuilds()) assert.equal(artLook(t.id, u), lookTier(u), `${t.id} keeps its three pictures`);
console.log('✓ ten looks, one per step; every other tower as before');

const man = MANIFEST as Record<string, number[]>;
for (let i = 0; i < 10; i++) {
  assert(existsSync(`public/assets/v3/bulwark_${i}.webp`), `map picture ${i}`); assert.deepEqual(man[`bulwark_${i}`], man.bulwark_0, 'one canvas for all'); const m = BULWARK_MUZZLE[i]; assert(m && m[0] > BULWARK_FOOT[0] + 0.2 && m[0] < 1 && m[1] > 0 && m[1] < BULWARK_FOOT[1], `gun end ${i}`);
  const f = readFileSync(`public/assets/glb/bulwark_${i}.glb`), j = JSON.parse(f.subarray(20, 20 + f.readUInt32LE(12)).toString()), names = j.nodes.map((n: { name?: string }) => n.name);
  for (const n of ['hull', 'turret', 'gun', 'muzzle']) assert(names.includes(n), `model ${i} has ${n}`); assert.equal(names.includes('mg'), i === 6, `roof gunner only on look 6 (${i})`); assert(f.length < 1.1e6, `model ${i}: ${f.length} bytes`);
  const tris = j.meshes.flatMap((m: { primitives: { indices: number }[] }) => m.primitives).reduce((a: number, p: { indices: number }) => a + j.accessors[p.indices].count / 3, 0); assert(tris < 20000, `model ${i}: ${tris} triangles`);
}
for (let i = 0; i < 3; i++) assert(existsSync(`public/assets/v3/unsc_tank_${i}.webp`), 'the Scorpion keeps its pictures');
console.log('✓ files, moving parts, sizes');

const node = () => ({ rotation: { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; } }, position: { x: 1.5 } });
const root = node(), rig = { turret: node(), gun: node(), mg: node(), muzzle: node(), gunX: 1.5, yaw: null, x: 0, y: 0 } as unknown as BulwarkRig, st = { x: 0, y: 0, aim: 0.5, recoil: 0, engaged: true, moving: false };
const go = (s: number, f: () => void = () => {}) => { for (let t = 0; t < s; t += 1 / 60) { f(); driveBulwark(root as never, rig, st, 1 / 60, t); } }, facing = () => { const a = -(root.rotation.y + (rig.turret.rotation as unknown as { y: number }).y); return Math.atan2(Math.sin(a - st.aim), Math.cos(a - st.aim)); };
go(0.1); assert(Math.abs(facing()) < 1e-6 && Math.abs(rig.yaw! - 0.5) < 1e-6);
st.aim = 1.9; go(1); assert(Math.abs(rig.yaw! - 0.5) < 1e-6, 'the hull stays while the turret turns'); assert(Math.abs(facing()) < 1e-6);
st.aim = -2.6; go(4); assert(Math.abs(facing()) < 1e-6); assert(Math.abs(rig.yaw! - 0.5) > 0.3, 'it comes round when the turret looks behind');
st.moving = true; go(3, () => { st.x += 1; }); assert(Math.abs(rig.yaw!) < 0.02, 'it drives the way it faces'); assert(Math.abs(facing()) < 1e-6); st.moving = false;
st.recoil = 1; go(0.02); assert(rig.gun.position.x < 1.2, 'the gun slides back'); st.recoil = 0; go(0.02); assert.equal(rig.gun.position.x, 1.5);
console.log('✓ hull, turret and gun\nbulwark: all good');
