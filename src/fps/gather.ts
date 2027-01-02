// t295 fewer, bigger draws. A sandbag nest was 113 separate things to hand to the graphics card, one per bag, all with the same cloth on them; the
// cemetery's chapel 39. What never moves on its own and wears the same material is baked into one mesh here. Nothing looks different: the same
// corners in the same places. `geometry.userData.pieces` remembers which triangles were one thing, so that a nest still bursts bag by bag (blocks3d.ts).
import * as THREE from 'three';

/** One thing inside a gathered mesh: its triangles [from, to) and its middle, in the mesh's own space. */
export interface Gathered { from: number; to: number; at: THREE.Vector3 }
const SMALL = 0.75, plain = new THREE.Mesh(), M = new THREE.Matrix4(), V = new THREE.Vector3(), N3 = new THREE.Matrix3();

const fits = (m: THREE.Mesh) => m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && !m.children.length && m.visible && !Array.isArray(m.material) && !m.material.transparent
  && !!m.geometry.getAttribute('position') && !Object.keys(m.geometry.morphAttributes).length && !Object.keys(m.userData).length && m.onBeforeRender === plain.onBeforeRender && m.onBeforeShadow === plain.onBeforeShadow && m.geometry.drawRange.count === Infinity; // (groups of triangles mean nothing with a single material)

/** Bake the unmoving parts under `root` that share a material into one mesh each. Parts with something of their own (userData, hooks, children, see-through or mirrored) stay as they are. */
export function gather<T extends THREE.Object3D>(root: T): T {
  root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(root.matrixWorld).invert(), sets = new Map<string, { m: THREE.Mesh; x: THREE.Matrix4 }[]>();
  root.traverse((o) => {
    const m = o as THREE.Mesh; if (o === root || !m.isMesh || !fits(m)) return; const x = new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld); if (x.determinant() <= 0) return; const g = m.geometry; if (!g.boundingSphere) g.computeBoundingSphere();
    const k = [(m.material as THREE.Material).uuid, m.castShadow, m.receiveShadow, m.renderOrder, m.layers.mask, m.frustumCulled, g.boundingSphere!.radius * x.getMaxScaleOnAxis() < SMALL, Object.entries(g.attributes).map(([n, a]) => n + a.itemSize).sort()].join('|'); let l = sets.get(k); if (!l) sets.set(k, (l = [])); l.push({ m, x });
  });
  for (const l of sets.values()) { if (l.length < 2) continue; const a = l[0].m, o = new THREE.Mesh(merge(l), a.material); o.name = a.name; o.castShadow = a.castShadow; o.receiveShadow = a.receiveShadow; o.renderOrder = a.renderOrder; o.layers.mask = a.layers.mask; o.frustumCulled = a.frustumCulled; root.add(o); for (const q of l) q.m.removeFromParent(); }
  return root;
}
function merge(l: { m: THREE.Mesh; x: THREE.Matrix4 }[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), G = l.map((q) => q.m.geometry), count = (g: THREE.BufferGeometry) => g.getAttribute('position').count, tris = (g: THREE.BufferGeometry) => Math.floor((g.index ? g.index.count : count(g)) / 3), total = G.reduce((s, g) => s + count(g), 0);
  for (const name of Object.keys(G[0].attributes)) {
    const A = G.map((g) => g.getAttribute(name) as THREE.BufferAttribute), s = A[0].itemSize, place = name === 'position', turn = name === 'normal' || name === 'tangent', same = !place && !turn && A.every((a) => !(a as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute && a.normalized === A[0].normalized && a.array.constructor === A[0].array.constructor);
    const d = same ? new (A[0].array.constructor as Float32ArrayConstructor)(total * s) : new Float32Array(total * s); let at = 0;
    A.forEach((a, i) => {
      if (same) { d.set((a.array as Float32Array).subarray(0, a.count * s), at); at += a.count * s; return; }
      M.copy(l[i].x); N3.getNormalMatrix(M);
      for (let v = 0; v < a.count; v++, at += s) { if (place || turn) { V.fromBufferAttribute(a, v); if (place) V.applyMatrix4(M); else if (name === 'normal') V.applyMatrix3(N3).normalize(); else V.transformDirection(M); d[at] = V.x; d[at + 1] = V.y; d[at + 2] = V.z; if (s > 3) d[at + 3] = a.getW(v); } else for (let c = 0; c < s; c++) d[at + c] = a.getComponent(v, c); }
    });
    out.setAttribute(name, new THREE.BufferAttribute(d, s, same && A[0].normalized));
  }
  const nt = G.reduce((s, g) => s + tris(g), 0), ix = total < 65536 ? new Uint16Array(nt * 3) : new Uint32Array(nt * 3), pieces: Gathered[] = []; let t = 0, base = 0;
  G.forEach((g, i) => { const n = tris(g); for (let k = 0; k < n * 3; k++) ix[t * 3 + k] = base + (g.index ? g.index.getX(k) : k); pieces.push({ from: t, to: t + n, at: g.boundingSphere!.center.clone().applyMatrix4(l[i].x) }); t += n; base += count(g); });
  out.setIndex(new THREE.BufferAttribute(ix, 1)); out.computeBoundingSphere(); if (G[0].boundingSphere!.radius * l[0].x.getMaxScaleOnAxis() < SMALL) out.userData.pieces = pieces; return out;
}
