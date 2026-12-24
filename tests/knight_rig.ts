// t214: the knight's body checked in numbers. The blade must be where the rules say it is (bladeAt) while a blow lands, the fist on the grip, a planted
// sabaton must stay put while he walks, sidesteps or backs off, and no odd state may bend him into NaN.
// Usage: npx tsx tests/knight_rig.ts
import * as THREE from 'three';
import { Knight3D, type KnightPose } from '../src/fps/knight3d';
import { SWINGS, bladeAt, idleMelee, type MeleeState, type SwingKind } from '../src/data/melee';
let bad = 0; const check = (ok: boolean, n: string, d = '') => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', n, d); }, deg = (r: number) => (r * 57.3).toFixed(1) + '°', cm = (m: number) => (m * 100).toFixed(1) + ' cm', wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const bones = (k: Knight3D) => { let s!: THREE.SkinnedMesh; k.root.traverse((o) => { if ((o as THREE.SkinnedMesh).isSkinnedMesh) s = o as THREE.SkinnedMesh; }); return s.skeleton.bones; };
const finite = (k: Knight3D) => { k.root.updateMatrixWorld(true); return bones(k).every((b) => b.matrixWorld.elements.every((x) => Number.isFinite(x) && Math.abs(x) < 50)); };

for (const lod of [0, 1] as const) { const k = new Knight3D(lod), g = (k.root.children.find((o) => (o as THREE.SkinnedMesh).isSkinnedMesh) as THREE.SkinnedMesh).geometry, t = g.index!.count / 3; check(t < (lod ? 2500 : 16000) && g.groups.length <= 5, `lod ${lod}: ${t} triangles`, `${g.groups.length} draws, ${(g.boundingBox!.max.y).toFixed(2)} m tall`); }

// ---- the blade follows the rules, from rest, in a combo, at 60 and at 25 frames a second, walking too
const HAND = 12, FORE = 10;
for (const [seq, fps, v] of [[['slashR'], 60, 0], [['slashL'], 60, 0], [['over'], 60, 0], [['stab'], 60, 0], [['slashR', 'slashL', 'over', 'slashR', 'stab'], 60, 0], [['slashR', 'slashL', 'over', 'stab'], 25, 0], [['slashL', 'slashR', 'stab'], 60, 3]] as [SwingKind[], number, number][]) {
  const k = new Knight3D(0), m = idleMelee(1), dt = 1 / fps; k.root.rotation.y = 0.7; k.root.position.set(5, 1, -3); const step = () => { k.update({ v, dir: 0.3, dt, m }); k.root.updateMatrixWorld(true); }, tip = k.sword.getObjectByName('blade_tip')!, p = new THREE.Vector3(), q = new THREE.Vector3(), B = bones(k); for (let i = 0; i < 40; i++) step();
  let off = 0, grip = 0, wrist = 0, jump = 0, low = 9, high = 0; const dir = new THREE.Vector3(), last = new THREE.Vector3(), base = k.sword.getObjectByName('blade_base')!; let has = false;
  for (const id of seq) { const s = SWINGS[id]; m.swing = id; for (const ph of [0, 1] as const) { const T = ph ? s.release : s.windup, n = Math.round(T / dt); for (let i = ph; i <= n; i++) { m.phase = ph; m.k = i / n; step(); tip.getWorldPosition(p); base.getWorldPosition(q); dir.copy(p).sub(q).normalize(); if (has) jump = Math.max(jump, dir.angleTo(last) / dt); last.copy(dir); has = true; k.root.worldToLocal(p);
    if (ph === 1) { if (id !== 'over' || p.x > 0.5) off = Math.max(off, Math.abs(wrap(Math.atan2(p.z, p.x) - bladeAt(s, m.k)))); if (id === 'slashR' || id === 'slashL') { low = Math.min(low, p.y); high = Math.max(high, p.y); } }
    grip = Math.max(grip, B[HAND].position.distanceTo(k.sword.position)); q.set(0, -0.252, 0).applyQuaternion(B[FORE].quaternion).add(B[FORE].position); wrist = Math.max(wrist, q.distanceTo(B[HAND].position)); } } }
  check(off < 0.25 && grip < 1e-6 && wrist < 0.09 && jump < 45, seq.join(' > ') + ` @${fps}${v ? ` walking ${v} m/s` : ''}`, `blade off by ${deg(off)}, wrist to grip ${cm(wrist)}, fastest turn ${jump.toFixed(0)} rad/s` + (high ? `, tip ${low.toFixed(2)}-${high.toFixed(2)} m high` : ''));
}

// ---- feet: whichever end of the sole is on the ground stays there
const BALL = new THREE.Vector3(0.135, -0.09, 0), HEEL = new THREE.Vector3(-0.07, -0.09, 0);
const slide = (f: (t: number) => Partial<KnightPose> & { yaw?: number }, T: number, from: number) => {
  const k = new Knight3D(0), m = idleMelee(1), dt = 1 / 120, B = bones(k), was: (THREE.Vector3 | null)[] = [null, null, null, null], p = new THREE.Vector3(); let s = 0, sink = 0, air = 0;
  for (let t = 0; t < T; t += dt) { const o = f(t), v = o.v ?? 0, d = o.dir ?? 0, a = k.root.rotation.y; if (o.yaw !== undefined) k.root.rotation.y = o.yaw; k.root.position.x += v * dt * Math.cos(d - a); k.root.position.z += v * dt * Math.sin(d - a); k.update({ v, dir: d, dt, m, ...o }); k.root.updateMatrixWorld(true); let down = 9;
    for (let i = 0; i < 4; i++) { p.copy(i % 2 ? HEEL : BALL).applyMatrix4(B[20 + (i >> 1)].matrixWorld); down = Math.min(down, p.y); if (t < from) continue; sink = Math.max(sink, -p.y); if (p.y < 0.006) { if (was[i]) s = Math.max(s, Math.hypot(p.x - was[i]!.x, p.z - was[i]!.z)); else was[i] = p.clone(); } else was[i] = null; } if (t >= from) air = Math.max(air, down); }
  return { s, sink, air }; };
for (const [n, dir] of [['forward', 0], ['right', Math.PI / 2], ['left', -Math.PI / 2], ['backwards', Math.PI], ['forward right', Math.PI / 4], ['back left', -2.4]] as const) for (const v of [1, 2, 4.5]) { const r = slide(() => ({ v, dir }), 5, 1); check(r.s < 0.03 && r.sink < 0.02 && (v > 2 || r.air < 0.03), `${n} at ${v} m/s`, `slides ${cm(r.s)}, sinks ${cm(r.sink)}, off the ground ${cm(r.air)}`); }
{ const a = slide(() => ({}), 4, 1); check(a.s < 0.002, 'standing', `slides ${cm(a.s)}`); const b = slide((t) => ({ yaw: t * 1.2 }), 5, 0.5); check(b.s < 0.03, 'turning on the spot', `slides ${cm(b.s)}, sinks ${cm(b.sink)}`); const c = slide((t) => ({ v: t % 2 < 1 ? 3 : 0 }), 6, 0.5); check(c.s < 0.03, 'stop and go', `slides ${cm(c.s)}`); const d = slide((t) => ({ v: 3, dir: Math.floor(t * 1.4) * 2.1, yaw: Math.sin(t * 2) }), 8, 0.5); check(d.s < 0.03, 'dodging about, turning as he goes', `slides ${cm(d.s)}, sinks ${cm(d.sink)}`); }

// ---- nothing breaks him
{ let seed = 7; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647), k = new Knight3D(1), odd = [NaN, Infinity, -1, 0, 0.5, 1, 7, undefined as unknown as number], pick = () => odd[Math.floor(r() * odd.length)], kinds = [null, 'slashR', 'slashL', 'over', 'stab', 'bash', 'nonsense']; let ok = true;
  for (let i = 0; i < 4000 && ok; i++) { const m = { swing: kinds[Math.floor(r() * kinds.length)], phase: Math.floor(r() * 3), k: r() < 0.2 ? pick() : r(), block: r() < 0.2 ? pick() : r(), shield: r() < 0.3 ? pick() : r(), jolt: r() < 0.2 ? pick() : r(), parry: r() < 0.2 ? pick() : r() } as unknown as MeleeState; k.root.rotation.y = r() * 40 - 20; k.update({ v: r() < 0.2 ? pick() : r() * 8, dir: r() < 0.2 ? pick() : r() * 12 - 6, dt: r() < 0.2 ? pick() : r() * 0.05, m, pitch: r() < 0.2 ? pick() : r() * 3 - 1.5, down: r() < 0.1 }); ok = finite(k); if (!ok) console.log('broke at', i, JSON.stringify(m)); }
  check(ok, 'four thousand odd states without a NaN'); const m = idleMelee(1); for (let i = 0; i < 200; i++) k.update({ v: 0, dir: 0, dt: 1 / 60, m }); k.root.updateMatrixWorld(true); const h = bones(k)[3].position.y; check(h > 1.35 && h < 1.6, 'and he stands again afterwards', `neck at ${h.toFixed(2)} m`);
  for (let i = 0; i < 120; i++) k.update({ v: 0, dir: 0, dt: 1 / 60, m, down: true }); const top = Math.max(...bones(k).map((b) => b.position.y)); check(top < 0.62, 'fallen, he lies flat', `highest joint ${top.toFixed(2)} m`); k.dispose(); }
console.log(bad ? `${bad} FAILED` : 'ALL OK'); process.exit(bad ? 1 : 0);
