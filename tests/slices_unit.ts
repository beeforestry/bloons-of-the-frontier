// What keeps collapses and craters from stalling a frame (src/fps/slices.ts, src/fps/groundBins.ts), without a browser: npm run test:slices
// Cutting a model finer must not change its surface, and the sorted ground must find exactly the triangles a full search finds.
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { finerSteps, finish, slice } from '../src/fps/slices';
import { GroundBins } from '../src/fps/groundBins';

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
const tri = (g: THREE.BufferGeometry, t: number) => { const P = g.getAttribute('position'), I = g.index, i = (k: number) => (I ? I.getX(t * 3 + k) : t * 3 + k); a.fromBufferAttribute(P, i(0)); b.fromBufferAttribute(P, i(1)); c.fromBufferAttribute(P, i(2)); };
const count = (g: THREE.BufferGeometry) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
/** Area times normal, summed by group: the same surface facing the same way. */
const area = (g: THREE.BufferGeometry, from = 0, to = count(g)) => { const s = new THREE.Vector3(); let n = 0; for (let t = from; t < to; t++) { tri(g, t); b.sub(a); c.sub(a); b.cross(c); n += b.length() / 2; s.add(b.multiply(new THREE.Vector3(1, 2, 3))); } return [n, s.x, s.y, s.z]; };
const close = (p: number[], q: number[], m: string) => p.forEach((v, i) => assert.ok(Math.abs(v - q[i]) < 1e-3 * (1 + Math.abs(v)), `${m}: ${v} / ${q[i]}`));

for (const plain of [false, true]) {
  let g: THREE.BufferGeometry = new THREE.BoxGeometry(6, 3, 0.5); if (plain) { g = g.toNonIndexed(); g.clearGroups(); } const n = g.getAttribute('position').count; g.setAttribute('aTint', new THREE.BufferAttribute(new Uint8Array(n * 4).fill(200), 4, true));
  const m = new THREE.Matrix4().makeScale(1.5, 1, 1), lim = 0.6, f = finish(finerSteps(g, m, lim));
  assert.notEqual(f, g); close(area(g), area(f), 'surface'); assert.equal(f.groups.length, g.groups.length); g.groups.forEach((q, i) => close(area(g, q.start / 3, (q.start + q.count) / 3), area(f, f.groups[i].start / 3, (f.groups[i].start + f.groups[i].count) / 3), 'group ' + i));
  for (let t = 0; t < count(f); t++) { tri(f, t); for (const v of [a, b, c]) v.applyMatrix4(m); assert.ok(Math.max(a.distanceTo(b), b.distanceTo(c), c.distanceTo(a)) <= lim + 1e-5); }
  const T = f.getAttribute('aTint') as THREE.BufferAttribute; assert.ok(T.array instanceof Uint8Array && T.normalized && T.array.every((v) => v === 200)); assert.ok(f.getAttribute('position').count < count(f) * 1.2, 'corners are shared');
}
const small = new THREE.BoxGeometry(0.3, 0.3, 0.3); assert.equal(finish(finerSteps(small, new THREE.Matrix4(), 0.6)), small);
assert.ok(count(finish(finerSteps(new THREE.PlaneGeometry(50, 50, 4, 4), new THREE.Matrix4(), 0.2, 2000))) < 2200, 'never many more than asked for');
console.log('✓ cut finer, same surface');

const ground = new THREE.PlaneGeometry(300, 220, 110, 90).rotateX(-Math.PI / 2).translate(37, 0, -11), I = [...ground.index!.array]; I.push(0, 110, 111 * 91 - 1); ground.setIndex(I); const ix = ground.index!.array; ix[31] = ix[32] = ix[30]; // one long triangle, one already cut away
const steps = GroundBins.make(ground, 24); let turns = 0; while (!slice(steps, 0)) turns++; assert.ok(turns > 2); const bins = finish(GroundBins.make(ground, 24)), P = ground.getAttribute('position');
const touches = (o: number, s: { x: number; z: number; r: number }) => { const x = [0, 1, 2].map((k) => P.getX(ix[o + k])), z = [0, 1, 2].map((k) => P.getZ(ix[o + k])), dx = Math.max(Math.min(...x) - s.x, 0, s.x - Math.max(...x)), dz = Math.max(Math.min(...z) - s.z, 0, s.z - Math.max(...z)); return dx * dx + dz * dz < s.r * s.r; };
for (const spots of [[{ x: 0, z: 0, r: 8 }], [{ x: 180, z: 95, r: 9 }, { x: 176, z: 90, r: 5 }], [{ x: -113, z: -121, r: 3 }], [{ x: 900, z: 0, r: 5 }]]) {
  const got: number[] = []; let seen = 0; bins.near(spots, (o) => { seen++; if (ix[o] !== ix[o + 1] && spots.some((s) => touches(o, s))) got.push(o); }); const want: number[] = []; for (let o = 0; o < ix.length; o += 3) if (ix[o] !== ix[o + 1] && spots.some((s) => touches(o, s))) want.push(o);
  assert.deepEqual(got.sort((p, q) => p - q), want); assert.ok(seen < ix.length / 3 / 4, 'looks at a small part only');
}
const all = bins.tiles(24).flatMap((k) => { const [i, j] = k.split(',').map(Number), t = bins.tile(i, j, 24); for (const o of t) { assert.equal(Math.floor(P.getX(ix[o]) / 24), i); assert.equal(Math.floor(P.getZ(ix[o]) / 24), j); } return t; });
assert.equal(new Set(all).size, all.length); assert.equal(all.length, ix.length / 3); let cutAway = false; bins.near([{ x: 0, z: 0, r: 1 }], (o) => { cutAway ||= o === 30; }); assert.ok(cutAway, 'what is cut out just now is always looked at');
console.log('✓ sorted ground finds the same triangles'); console.log('slices: all good');
