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
  constructor() { (this.rc as THREE.Raycaster & { firstHitOnly?: boolean }).firstHitOnly = true; }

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
  get pending() { return this.queue.length; }
  /** First world surface along the ray within `far` m (null = clear). */
  hit(origin: THREE.Vector3, dir: THREE.Vector3, far: number): WallHit | null {
    if (!this.ready.length) return null;
    this.rc.set(origin, dir); this.rc.near = 0.05; this.rc.far = far;
    this.hits.length = 0;
    let best: THREE.Intersection | null = null;
    for (const m of this.ready) {
      if (!m.visible || !m.parent) continue;
      m.raycast(this.rc, this.hits);
    }
    for (const h of this.hits) if (!best || h.distance < best.distance) best = h;
    if (!best) return null;
    const n = best.face ? best.face.normal.clone().transformDirection(best.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
    const back = n.dot(dir) > 0; if (back) n.negate(); // double-sided walls: face the shooter
    return { dist: best.distance, point: best.point.clone(), normal: n, back };
  }
}
