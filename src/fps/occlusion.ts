// t137: line of sight against the static world in first person, accelerated with three-mesh-bvh (MIT, Garrett Johnson,
// github.com/gkjohnson/three-mesh-bvh). The fort alone is ~half a million triangles; a BVH per mesh makes a crosshair ray
// against all of it cost microseconds, so shots, the build ghost and bullet holes can stop at the wall you actually see.
// BVHs are built a few meshes per frame (pump) so entering first person doesn't hitch.
import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';

export interface WallHit { dist: number; point: THREE.Vector3; normal: THREE.Vector3; /** hit from behind (you are inside it) */ back?: boolean }

export class Occluders {
  /** meshes with a BVH, ready to ray */
  ready: THREE.Mesh[] = []; tris = 0; buildMs = 0; queued = 0;
  private queue: THREE.Mesh[] = []; private seen = new WeakSet<THREE.Object3D>();
  private rc = new THREE.Raycaster(); private hits: THREE.Intersection[] = [];
  /** `local`: only ever asked for short rays, so meshes that are not close by are passed over cheaply (they may sway up to a metre) */
  constructor(private local = false) { (this.rc as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true; }

  /** Register a static world object (walls, fort decks, buildings, terrain). Instanced, skinned, transparent and tiny
   *  meshes are skipped: they're clutter or decals you should be able to shoot past. */
  add(root: THREE.Object3D | null | undefined) {
    if (!root) return;
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || this.seen.has(m)) return;
      const mat = m.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat) ? mat.every((x) => x.transparent) : mat.transparent || mat.colorWrite === false) return;
      const pos = m.geometry?.attributes.position; if (!pos || pos.count < 12) return;
      this.seen.add(m); this.queue.push(m); this.queued++;
    });
  }
  /** t229: instanced statics (tombs, cannons) baked into one mesh each that is never drawn, so rays meet them too. */
  addInstanced(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const im = o as THREE.InstancedMesh; if (!im.isInstancedMesh || !im.count || this.seen.has(im)) return;
      const p = im.geometry.attributes.position, ix = im.geometry.index, n = ix ? ix.count : p.count, out = new Float32Array(n * 3 * im.count), m = new THREE.Matrix4(), v = new THREE.Vector3();
      for (let i = 0, k = 0; i < im.count; i++) { im.getMatrixAt(i, m); m.premultiply(im.matrixWorld); for (let j = 0; j < n; j++) { v.fromBufferAttribute(p, ix ? ix.getX(j) : j).applyMatrix4(m); out[k++] = v.x; out[k++] = v.y; out[k++] = v.z; } }
      const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(out, 3)), im.material); mesh.name = im.name || 'instanced';
      this.baked.add(mesh); this.seen.add(im); this.queue.push(mesh); this.queued++;
    });
  }
  /** t229: something of your own making to bump into (a tree trunk) that is never drawn. */
  addHidden(mesh: THREE.Mesh) { this.baked.add(mesh); mesh.updateMatrixWorld(true); this.queue.push(mesh); this.queued++; }
  private baked = new THREE.Group();
  /** t213: a static that goes away again (a base building replaced by its next level, or lost). */
  drop(root: THREE.Object3D) { const s = new Set<THREE.Object3D>(); root.traverse((o) => { s.add(o); this.seen.delete(o); }); this.ready = this.ready.filter((m) => !s.has(m)); this.queue = this.queue.filter((m) => !s.has(m)); }
  /** Build BVHs for up to `budgetMs` this frame. */
  pump(budgetMs = 6) {
    const t0 = performance.now();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const m = this.queue.shift()!, g = m.geometry as THREE.BufferGeometry & { boundsTree?: MeshBVH };
      if (!m.parent) continue; // removed meanwhile
      if (!g.boundsTree) { g.boundsTree = new MeshBVH(g, { maxLeafTris: 8 }); this.tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
      m.raycast = acceleratedRaycast; this.ready.push(m);
    }
    this.buildMs += performance.now() - t0;
  }
  private balls = new WeakMap<THREE.Mesh, THREE.Sphere>(); private around: THREE.Mesh[] = []; private mid = new THREE.Vector3(1e9, 0, 0); private had = 0;
  /** The meshes within reach of `o`, looked up again every 2 m. */
  private close(o: THREE.Vector3, far: number) {
    if (far > 3) return this.ready;
    if (this.had === this.ready.length && this.mid.distanceToSquared(o) < 4) return this.around;
    this.had = this.ready.length; this.mid.copy(o);
    return (this.around = this.ready.filter((m) => {
      let b = this.balls.get(m); if (!b) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); this.balls.set(m, (b = m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld))); }
      return b.center.distanceTo(o) < b.radius + 6;
    }));
  }
  get count() { return this.ready.length; }
  get pending() { return this.queue.length; }
  /** First world surface along the ray within `far` m (null = clear). */
  hit(origin: THREE.Vector3, dir: THREE.Vector3, far: number, near = 0.05): WallHit | null {
    if (!this.ready.length) return null;
    this.rc.set(origin, dir); this.rc.near = near; this.rc.far = far;
    this.hits.length = 0;
    let best: THREE.Intersection | null = null;
    for (const m of this.local ? this.close(origin, far) : this.ready) if (m.visible && m.parent) m.raycast(this.rc, this.hits);
    for (const h of this.hits) if (!best || h.distance < best.distance) best = h;
    if (!best) return null;
    const n = best.face ? best.face.normal.clone().transformDirection(best.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    const back = n.dot(dir) > 0; if (back) n.negate(); // double-sided walls: face the shooter
    return { dist: best.distance, point: best.point.clone(), normal: n, back };
  }
}
