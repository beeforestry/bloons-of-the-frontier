// The mobs' shadows on phones in first person (src/fps/mobShade.ts), without a browser: npx tsx tests/mob_shade_unit.ts
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { MobShade } from '../src/fps/mobShade';
const scene = new THREE.Scene(), sh = new MobShade(scene), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(), sun = new THREE.Vector3(-0.5, 0.36, -0.79).normalize();
const at = (i: number) => { sh.mesh.getMatrixAt(i, m); m.decompose(p, q, s); return { p: p.clone(), s: s.clone(), n: new THREE.Vector3(0, 1, 0).applyQuaternion(q), f: new THREE.Vector3(1, 0, 0).applyQuaternion(q) }; };
sh.begin(sun); sh.put({ x: 10, z: 20, up: 0, ang: 0.7, hl: 1, hw: 0.5 }, () => 3); sh.put({ x: 10, z: 20, up: 2, ang: 0, hl: 0.6, hw: 0.6 }, () => 3); sh.put({ x: 10, z: 20, up: 0, ang: 0, hl: 1, hw: 1 }, (x) => x * 0.5); sh.put({ x: 0, z: 0, up: 0, ang: 0, hl: 1, hw: 1 }, (x) => (x > 0.2 ? 40 : 0)); sh.end();
assert.equal(sh.mesh.count, 4); assert(sh.mesh.visible);
const a = at(0); assert(a.p.y > 3 && a.p.y < 3.2 && Math.hypot(a.p.x - 10, a.p.z - 20) < 0.3, 'under the walker'); assert(a.s.x > a.s.z * 1.8, 'long like its body'); assert(Math.abs(a.f.x - Math.cos(0.7)) < 1e-6 && Math.abs(a.f.z - Math.sin(0.7)) < 1e-6, 'turned with it');
const b = at(1); assert((b.p.x - 10) > 0.8 && (b.p.z - 20) > 1.2, 'a flyer: away from the sun'); assert(Math.hypot(b.p.x - 10, b.p.z - 20) < 2.6);
const c = at(2); assert(c.n.x < -0.4 && c.n.y > 0.85, 'lies on the slope'); assert(Math.abs(c.p.y - c.p.x * 0.5) < 0.1); assert(at(3).n.y > 0.6, 'a wall does not stand it on edge');
sh.begin(sun); for (let i = 0; i < 1000; i++) sh.put({ x: i, z: 0, up: 0, ang: 0, hl: 1, hw: 1 }, () => 0); sh.end(); assert(sh.mesh.count < 1000); sh.begin(sun); sh.end(); assert(!sh.mesh.visible);
const mat = sh.mesh.material as THREE.MeshBasicMaterial, d = (mat.map as THREE.DataTexture).image.data as Uint8Array; assert(!mat.depthWrite && d[(32 * 64 + 32) * 4 + 3] === 255 && d[3] === 0, 'dark in the middle, nothing at the corner'); console.log('✓ a shadow under every mob');
