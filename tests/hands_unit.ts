// Unit checks for the jointed first-person hands: the holds in src/fps/handPoses.ts and what the hands do in a reload.
// Usage: npm run test:hands
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { POSES } from '../src/fps/handPoses';
import { AXES, JOINT, PARENT } from '../src/fps/handRig';
import { chains } from '../src/fps/fpHands';
import { reloadPath, handReloadPose } from '../src/fps/gripHands';
import { reloadPose, type VmPose } from '../src/fps/viewmodelAnim';

let fails = 0, n = 0; const check = (ok: boolean, m: string) => { n++; if (!ok) fails++; console.log(ok ? '  ✓' : '  ✗', m); };
const need = ['carbine', 'marksman', 'heavy'].flatMap((g) => [g + '.grip', g + '.fore', g + '.mag']).concat(['rifle', 'sniper', 'smg', 'shotgun'].flatMap((g) => [g + '.grip', g + '.fore']), ['pistol.grip', 'dart.pinch', 'dart.open', 'dart.spares', 'bow.grip', 'bow.draw', 'musket.grip', 'musket.fore', 'musket.rod', 'sword.grip']);
check(need.every((k) => POSES[k]), 'every weapon has its holds: ' + (need.filter((k) => !POSES[k]).join(', ') || need.length));
check(JOINT.length === 20 && AXES.length === 20 && PARENT.length === 20 && PARENT.every((p, i) => p < i), 'the rig hangs together');
for (const [k, p] of Object.entries(POSES)) {
  const q = Math.hypot(...p.q), sane = [...p.p, ...p.q, ...p.a, ...p.e].every(Number.isFinite) && p.a.length === 21 && Math.abs(q - 1) < 1e-3, bends = [6, 7, 8, 10, 11, 12, 14, 15, 16, 18, 19, 20].every((i) => p.a[i] > -0.5 && p.a[i] < 2);
  const back = new THREE.Vector3(0, 0, 1).applyQuaternion(new THREE.Quaternion(...p.q)), arm = new THREE.Vector3(...p.e).sub(new THREE.Vector3(...p.p)), wrist = THREE.MathUtils.radToDeg(back.angleTo(arm));
  check(sane && bends && wrist < 50 && arm.length() > 0.2, `${k}: fingers bend the way fingers do, wrist ${wrist.toFixed(0)}°`);
}
{ // a dart along -Z through the origin: thumb under it on the left, two fingertips on top, ahead of the hand; the tail over the base of the first finger
  const [thumb, first, second, third] = chains(POSES['dart.pinch']), off = (p: THREE.Vector3) => Math.hypot(p.x, p.y), end = (c: THREE.Vector3[]) => c[c.length - 1];
  check([thumb, first, second].every((c) => off(end(c)) < 0.024 && Math.abs(end(c).z) < 0.045) && end(thumb).y < 0 && end(thumb).x < 0 && end(first).y > 0 && end(second).y > 0, 'a dart is held between the thumb below and two fingertips above');
  check(first[1].x > 0.012 && first[1].z > 0.04 && first[0].y < -0.08 && off(end(third)) > 0.025, 'the hand is raised beside it, palm ahead, the other fingers out of its way');
}
for (const g of ['carbine', 'marksman', 'heavy']) { // nothing jumps while the magazine is changed
  let far = 0, turn = 0, a = reloadPath(g, 0.001)!; const first = a; let low = 0, m0 = a.mag; let magStep = 0;
  for (let i = 1; i <= 400; i++) { const p = i === 400 ? 0.9999 : i / 400, b = reloadPath(g, p)!; far = Math.max(far, Math.hypot(...b.hand.p.map((v, j) => v - a.hand.p[j]))); turn = Math.max(turn, new THREE.Quaternion(...a.hand.q).angleTo(new THREE.Quaternion(...b.hand.q))); magStep = Math.max(magStep, Math.hypot(...b.mag.map((v, j) => v - m0[j]))); m0 = b.mag; low = Math.min(low, b.mag[1]); a = b; }
  check(far < 0.02 && turn < 0.2 && magStep < 0.02, `${g}: the left hand moves without a jump (${(far * 1000).toFixed(1)} mm a step)`); check(low < -0.2, `${g}: the magazine really comes out (${(low * 100).toFixed(0)} cm)`);
  check(Math.hypot(...a.hand.p.map((v, j) => v - first.hand.p[j])) < 0.002, `${g}: and the hand is back where it was`);
}
{ const z = (): VmPose => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 }), len = (o: VmPose) => Math.hypot(o.x, o.y, o.z) + Math.hypot(o.rx, o.ry, o.rz); check(len(handReloadPose(0, z())) === 0 && len(handReloadPose(1, z())) === 0 && len(handReloadPose(0.004, z())) < 0.02 && len(handReloadPose(0.996, z())) < 0.02 && len(reloadPose(0.5, z())) > 0.1, 'the gun leaves and comes back smoothly'); }
for (const [f, max] of [['fp_hand', 14000], ['fp_hand_lite', 4000]] as const) {
  const d = readFileSync(new URL(`../public/assets/glb/${f}.glb`, import.meta.url)), j = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString()); const tri = j.meshes.reduce((s: number, m: { primitives: { indices: number }[] }) => s + j.accessors[m.primitives[0].indices].count / 3, 0);
  check(j.meshes.map((m: { name: string }) => m.name).join() === 'glove,sleeve' && tri < max && j.meshes[0].primitives[0].attributes._PLAIN != null, `${f}: glove and sleeve, ${tri} triangles, ${(d.length / 1024).toFixed(0)} KB`);
}
console.log(`${n - fails}/${n} passed`); if (fails) process.exit(1);
