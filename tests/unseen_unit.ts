// t286: leaving out what cannot be seen must not leave out anything else. Usage: npx tsx tests/unseen_unit.ts
import * as THREE from 'three';
import { tiles, clusters, clusterLod } from '../src/fps/unseen';
let bad = 0; const ok = (c: boolean, m: string) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m); };
let sd = 5; const R = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
// a town of 120 houses east of the place you can be in
const pos: number[] = []; for (let i = 0; i < 120; i++) { const g = new THREE.BoxGeometry(4 + R() * 8, 3 + R() * 9, 4 + R() * 8).toNonIndexed(); g.translate(80 + R() * 400, 4, (R() - 0.5) * 500); pos.push(...(g.attributes.position.array as Float32Array)); }
const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2).map(R), 2)); const mat = new THREE.MeshBasicMaterial(), town = new THREE.Mesh(geo, mat); town.name = 'town';
const eyes = new THREE.Box3(new THREE.Vector3(-100, 0, -100), new THREE.Vector3(40, 60, 100)), all = tiles(town, 100), cut = tiles(town, 100, eyes);
ok(all.dropped === 0 && all.meshes.reduce((a, m) => a + m.geometry.index!.count, 0) === pos.length / 3, `all ${pos.length / 9} triangles are in the ${all.meshes.length} tiles`);
ok(cut.dropped > pos.length / 9 * 0.2, `${cut.dropped} face away from everywhere`);
const ray = new THREE.Raycaster(), hit = (o: THREE.Object3D[], a: THREE.Vector3, d: THREE.Vector3) => { ray.set(a, d); return ray.intersectObjects(o, false)[0]; }; town.updateMatrixWorld(); let same = 0, n = 0, uv = 0;
for (let i = 0; i < 4000; i++) { const a = new THREE.Vector3(-100 + 140 * R(), 60 * R(), -100 + 200 * R()), d = new THREE.Vector3(80 + 400 * R(), R() * 10, (R() - 0.5) * 500).sub(a).normalize(), p = hit([town], a, d), q = hit(cut.meshes, a, d); if (!p && !q) continue; n++; if (p && q && Math.abs(p.distance - q.distance) < 1e-3) { same++; if (p.uv!.distanceTo(q.uv!) < 1e-4) uv++; } }
ok(n > 1000 && same === n && uv === n, `${n} looks at the town from random places: each sees the same wall and the same spot of its paint (${same})`);
const im = new THREE.InstancedMesh(new THREE.BoxGeometry(), mat, 300), M = new THREE.Matrix4(), c = new THREE.Color(); for (let i = 0; i < 300; i++) { im.setMatrixAt(i, M.makeTranslation(R() * 200, 0, R() * 20)); im.setColorAt(i, c.setRGB(i / 300, 0, 0)); }
const cl = clusters(im, 20), seen = new Set<number>(); for (const o of cl) for (let i = 0; i < o.count; i++) { o.getColorAt(i, c); o.getMatrixAt(i, M); const k = Math.round(c.r * 300), W = new THREE.Matrix4(); im.getMatrixAt(k, W); if (W.equals(M)) seen.add(k); }
ok(seen.size === 300 && cl.every((o) => o.boundingSphere!.radius < 16), `300 boulders in ${cl.length} clusters, each where it was and in its colour`);
const g = new THREE.Group(), lo = new THREE.BoxGeometry(); for (const o of cl) { o.userData.lod = [im.geometry, lo]; g.add(o); } const cam = new THREE.PerspectiveCamera(70); cam.position.set(0, 2, 10); cam.updateMatrixWorld(); clusterLod(g, cam, 30); const near = cl.filter((o) => o.geometry !== lo).length; cam.fov = 12; clusterLod(g, cam, 30); ok(near > 0 && near < cl.length / 2 && cl.filter((o) => o.geometry !== lo).length > near, `${near} clusters near you in full, more of them through a scope`);
console.log(bad ? bad + ' FAILED' : 'ALL OK'); process.exit(bad ? 1 : 0);
