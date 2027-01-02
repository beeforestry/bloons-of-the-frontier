// t295 the boulders along El Morro's sea front (the breakwater's 700, the shore's 2,000). They were drawn as 250 groups of neighbours, so a look along
// the coast cost 50 to 80 draws of a few stones each. Here every shape of boulder is one draw: the stones in view are packed together when the view has
// turned (viewCull.ts), close ones with the full shape and the rest with the light one, each judged by itself. Their shadows: near ones also count when
// they stand out of view but inside the sun's box; the wide shadow map (farShadow.ts) has a set of its own that is only there while it is drawn.
import * as THREE from 'three';
import { clusters } from './unseen';
import type { Sees, ViewList } from './viewCull';

/** One shape and everywhere it lies: `all` is the full list, handed over as an instanced mesh of the light shape. */
export interface RockKind { near: THREE.BufferGeometry | null; all: THREE.InstancedMesh }
interface Kind { m: Float32Array; c: Float32Array; ball: Float32Array; n: number; near: Near | null; far: THREE.InstancedMesh }
interface Near { mesh: THREE.InstancedMesh; seen: number; cast: number }
/** Within how many metres a boulder has its full shape: a small one (radius under a metre) about 33, the breakwater's biggest 60. */
const full = (r: number) => Math.min(60, 20 + 15 * r), SUN = 90;

export class RockField implements ViewList {
  readonly group = new THREE.Group(); /** for the wide shadow map only */ readonly wide = new THREE.Group(); readonly mesh = { count: 0 }; readonly n: number; kept = false; dirty = true;
  private kinds: Kind[] = []; private eye = new THREE.Vector3(); private box = new THREE.Matrix4();
  constructor(list: RockKind[], private sun: THREE.DirectionalLight | null, name = 'breakwater') {
    const nears = new Map<THREE.BufferGeometry, Near>(), size = new Map<THREE.BufferGeometry, number>(); for (const k of list) if (k.near) size.set(k.near, (size.get(k.near) ?? 0) + k.all.count);
    const inst = (g: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], cap: number, what: string) => { const o = new THREE.InstancedMesh(g, mat, cap); o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.instanceColor.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.raycast = () => {}; o.name = what; this.group.add(o); return o; };
    let n = 0; this.group.name = name; this.wide.name = name + '-wide'; this.wide.visible = false;
    for (const { near, all } of list) {
      const cap = all.count, m = all.instanceMatrix.array.slice() as Float32Array, c = all.instanceColor!.array.slice() as Float32Array, ball = new Float32Array(cap), g = all.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const reach = (g.boundingSphere!.center.length() + g.boundingSphere!.radius) * 1.05;
      for (let i = 0; i < cap; i++) { const k = i * 16; ball[i] = reach * Math.sqrt(Math.max(m[k] ** 2 + m[k + 1] ** 2 + m[k + 2] ** 2, m[k + 4] ** 2 + m[k + 5] ** 2 + m[k + 6] ** 2, m[k + 8] ** 2 + m[k + 9] ** 2 + m[k + 10] ** 2)); }
      let q: Near | null = null; if (near) { q = nears.get(near) ?? null; if (!q) { nears.set(near, (q = { mesh: inst(near, all.material, size.get(near)!, 'boulders_near'), seen: 0, cast: 0 })); this.shade(q); } }
      this.kinds.push({ m, c, ball, n: cap, near: q, far: inst(g, all.material, cap, 'boulders_far') }); n += cap;
      all.castShadow = true; all.receiveShadow = false; this.wide.add(...clusters(all, 80)); all.dispose();
    }
    this.n = n; this.group.userData.viewSrc = this;
  }
  /** Into the sun's own box go the near ones, seen or not. */
  private shade(q: Near) { q.mesh.castShadow = true; q.mesh.onBeforeShadow = () => { q.mesh.count = q.cast; }; q.mesh.onAfterShadow = () => { q.mesh.count = q.seen; }; }
  pack(see?: Sees, cam?: THREE.PerspectiveCamera) {
    this.dirty = false; if (!cam) return; cam.getWorldPosition(this.eye); const { x: X, y: Y, z: Z } = this.eye, zoom = Math.max(1, 0.7 / Math.tan((cam.fov * Math.PI) / 360)), sc = this.sun?.castShadow ? this.sun.shadow.camera : null, b = this.box, side = sc ? sc.right + 4 : 0; let seen = 0;
    if (sc) b.copy(sc.matrixWorldInverse); const e = b.elements, inBox = (x: number, y: number, z: number, r: number) => Math.abs(e[0] * x + e[4] * y + e[8] * z + e[12]) < side + r && Math.abs(e[1] * x + e[5] * y + e[9] * z + e[13]) < side + r;
    const put = (to: THREE.InstancedMesh, j: number, k: Kind, i: number) => { const M = to.instanceMatrix.array as Float32Array, C = to.instanceColor!.array as Float32Array, a = i * 16, q = j * 16; for (let s = 0; s < 16; s++) M[q + s] = k.m[a + s]; C[j * 3] = k.c[i * 3]; C[j * 3 + 1] = k.c[i * 3 + 1]; C[j * 3 + 2] = k.c[i * 3 + 2]; };
    for (const k of this.kinds) if (k.near) k.near.seen = k.near.cast = 0; const late: [Kind, number][] = [];
    for (const k of this.kinds) { let f = 0;
      for (let i = 0; i < k.n; i++) {
        const a = i * 16, x = k.m[a + 12], y = k.m[a + 13], z = k.m[a + 14], r = k.ball[i], d = (x - X) ** 2 + (y - Y) ** 2 + (z - Z) ** 2, shadow = !!sc && d < SUN * SUN && inBox(x, y, z, r), vis = !see || see(x, y, z, r);
        if (k.near && (d < (full(r) * zoom) ** 2 || shadow)) { if (vis) put(k.near.mesh, k.near.seen++, k, i); else if (shadow) late.push([k, i]); } else if (vis) put(k.far, f++, k, i);
      }
      k.far.count = f; this.send(k.far, f); seen += f;
    }
    for (const k of this.kinds) if (k.near) k.near.cast = k.near.seen; for (const [k, i] of late) put(k.near!.mesh, k.near!.cast++, k, i);
    for (const q of new Set(this.kinds.map((k) => k.near))) if (q) { q.mesh.count = q.seen; this.send(q.mesh, q.cast); seen += q.seen; }
    this.mesh.count = seen;
  }
  private send(o: THREE.InstancedMesh, n: number) { if (!n) return; const m = o.instanceMatrix, c = o.instanceColor!; m.clearUpdateRanges(); m.addUpdateRange(0, n * 16); m.needsUpdate = true; c.clearUpdateRanges(); c.addUpdateRange(0, n * 3); c.needsUpdate = true; }
}
