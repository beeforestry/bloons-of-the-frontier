// t286 not drawing what cannot be seen. Scenery made in one piece (the old city, the breakwater's 700 boulders) was drawn whole, into the shadow
// map and the sea's mirror as well, as soon as any corner of it might be in view. Cut into tiles, each part is judged by itself; and a city across
// the bay loses the walls that face away from every place you can stand. The picture stays the same, pixel for pixel.
import * as THREE from 'three';

const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), E = new THREE.Vector3();
const corners = (b: THREE.Box3) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z));

/** A one-sided, unmoving mesh as tiles of about `size` metres, each with its own bounds. `eyes`: every place a camera can be, in the mesh's own
 *  space; a triangle that turns its back on all of it is left out for good (not for things that cast shadows: those are drawn by their backs). */
export function tiles(mesh: THREE.Mesh, size: number, eyes?: THREE.Box3): { meshes: THREE.Mesh[]; kept: number; dropped: number } {
  const g = mesh.geometry, p = g.getAttribute('position'), ix = g.index, n = (ix ? ix.count : p.count) / 3, cells = new Map<string, number[]>(), pts = eyes ? corners(eyes) : []; let dropped = 0;
  for (let t = 0; t < n; t++) {
    const a = ix ? ix.getX(t * 3) : t * 3, b = ix ? ix.getX(t * 3 + 1) : t * 3 + 1, c = ix ? ix.getX(t * 3 + 2) : t * 3 + 2; A.fromBufferAttribute(p, a); B.fromBufferAttribute(p, b); C.fromBufferAttribute(p, c);
    if (pts.length) { N.subVectors(B, A).cross(E.subVectors(C, A)); if (pts.every((e) => E.subVectors(e, A).dot(N) <= 0)) { dropped++; continue; } } // (a box is convex: if no corner sees the face, no place inside does)
    const k = Math.floor((A.x + B.x + C.x) / 3 / size) + ',' + Math.floor((A.z + B.z + C.z) / 3 / size); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(a, b, c);
  }
  const meshes = [...cells.values()].map((l) => {
    // its own corners only, so that a tile holds no memory it doesn't use
    const at = new Map<number, number>(), idx = new Uint32Array(l.length), from: number[] = []; l.forEach((v, i) => { let q = at.get(v); if (q === undefined) { at.set(v, (q = from.length)); from.push(v); } idx[i] = q; });
    const o = new THREE.BufferGeometry(); for (const [name, attr] of Object.entries(g.attributes)) { const s = attr.itemSize, src = attr.array as Float32Array, d = new (src.constructor as Float32ArrayConstructor)(from.length * s); from.forEach((v, i) => { for (let k = 0; k < s; k++) d[i * s + k] = src[v * s + k]; }); o.setAttribute(name, new THREE.BufferAttribute(d, s, attr.normalized)); }
    o.setIndex(new THREE.BufferAttribute(from.length < 65536 ? new Uint16Array(idx) : idx, 1)); o.computeBoundingSphere();
    const m = new THREE.Mesh(o, mesh.material); m.name = mesh.name; m.castShadow = mesh.castShadow; m.receiveShadow = mesh.receiveShadow; return m;
  });
  return { meshes, kept: n - dropped, dropped };
}

/** Instances that never move, as groups of neighbours about `size` metres across. */
export function clusters(im: THREE.InstancedMesh, size: number): THREE.InstancedMesh[] {
  const M = new THREE.Matrix4(), col = new THREE.Color(), cells = new Map<string, number[]>();
  for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, M); const k = Math.floor(M.elements[12] / size) + ',' + Math.floor(M.elements[14] / size); let l = cells.get(k); if (!l) cells.set(k, (l = [])); l.push(i); }
  return [...cells.values()].map((l) => {
    const o = new THREE.InstancedMesh(im.geometry, im.material, l.length); o.name = im.name; o.castShadow = im.castShadow; o.receiveShadow = im.receiveShadow;
    l.forEach((i, k) => { im.getMatrixAt(i, M); o.setMatrixAt(k, M); if (im.instanceColor) { im.getColorAt(i, col); o.setColorAt(k, col); } }); o.computeBoundingSphere(); return o;
  });
}
/** Clusters far from the eye take the light mesh (`userData.lod` = [full, light], `near` metres; a scope counts as being nearer). */
export function clusterLod(grp: THREE.Object3D, cam: THREE.PerspectiveCamera, near: number) {
  const zoom = Math.max(1, 0.7 / Math.tan((cam.fov * Math.PI) / 360)); cam.getWorldPosition(E);
  for (const o of grp.children as THREE.InstancedMesh[]) { const l = o.userData.lod as THREE.BufferGeometry[] | undefined, b = o.boundingSphere; if (!l || !b) continue; const d = E.distanceTo(b.center) - b.radius, hi = o.geometry === l[0]; o.geometry = d < near * zoom * (hi ? 1.1 : 1) ? l[0] : l[1]; }
}
