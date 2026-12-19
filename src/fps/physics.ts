// t139: rigid-body physics for first-person debris, with Rapier (Apache-2.0, Dimforge, rapier.rs). It is purely cosmetic and
// local to this screen: the 2D sim, co-op sync and damage never see it. When a bug dies, its broken-off pieces are dynamic
// bodies that tumble down the fort's stairs, bounce off walls and settle on the real deck geometry. Before, they fell to
// one ground height and slid straight through walls.
// The static world is the same mesh set the line-of-sight index uses (occlusion.ts). Trimesh colliders are built a few per
// frame (pump), so entering first person doesn't hitch. Rapier's ~4 MB wasm loads lazily, in its own chunk, only on
// desktop medium/high quality.
import * as THREE from 'three';
import type RAPIER_NS from '@dimforge/rapier3d-compat';
type R = typeof RAPIER_NS;

export interface Body { readonly h: number }
export class FpPhysics {
  ready = false; statics = 0; tris = 0; buildMs = 0; bodies = 0; contacts = 0;
  private R: R | null = null; private world: RAPIER_NS.World | null = null;
  private queue: THREE.Mesh[] = []; private seen = new WeakSet<THREE.Object3D>(); private dead = false;
  private live = new Map<number, RAPIER_NS.RigidBody>(); private next = 1;
  constructor() {
    void import('@dimforge/rapier3d-compat').then(async (m) => {
      const r = (m as unknown as { default?: R }).default ?? (m as unknown as R);
      await r.init(); if (this.dead) return;
      this.R = r; this.world = new r.World({ x: 0, y: -15.5, z: 0 }); this.ready = true;
    }).catch((e) => console.warn('[physics] rapier failed to load', e));
  }
  /** Queue a static world object (same filter as the line-of-sight index: opaque, non-instanced, non-skinned meshes). */
  add(root: THREE.Object3D | null | undefined) {
    if (!root) return;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || this.seen.has(m)) return;
      const mat = m.material as THREE.Material | THREE.Material[];
      if (Array.isArray(mat) ? mat.every((x) => x.transparent) : mat.transparent || mat.colorWrite === false) return;
      const pos = m.geometry?.attributes.position; if (!pos || pos.count < 12) return;
      this.seen.add(m); this.queue.push(m);
    });
  }
  get pending() { return this.queue.length; }
  /** Build trimesh colliders for up to `budgetMs` this frame (world-space vertices, so later moves of a static are ignored). */
  pump(budgetMs = 3) {
    const R = this.R, w = this.world; if (!R || !w) return;
    const t0 = performance.now(), v = new THREE.Vector3();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const m = this.queue.shift()!; if (!m.parent) continue;
      m.updateWorldMatrix(true, false);
      const g = m.geometry as THREE.BufferGeometry, pos = g.attributes.position as THREE.BufferAttribute, n = pos.count;
      const vs = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); vs[i * 3] = v.x; vs[i * 3 + 1] = v.y; vs[i * 3 + 2] = v.z; }
      const idx = g.index ? Uint32Array.from(g.index.array as ArrayLike<number>) : Uint32Array.from({ length: n - (n % 3) }, (_, i) => i);
      const desc = R.ColliderDesc.trimesh(vs, idx); if (!desc) continue;
      w.createCollider(desc.setFriction(0.8).setRestitution(0.25));
      this.statics++; this.tris += idx.length / 3;
    }
    this.buildMs += performance.now() - t0;
  }
  /** A tumbling box (half extents in m) at pos/rot with a launch velocity and spin. null until Rapier is loaded. */
  spawnBox(pos: THREE.Vector3, rot: THREE.Quaternion, half: THREE.Vector3, vel: THREE.Vector3, spin: THREE.Vector3): Body | null {
    const R = this.R, w = this.world; if (!R || !w || !this.statics) return null;
    const b = w.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation({ x: rot.x, y: rot.y, z: rot.z, w: rot.w })
      .setLinvel(vel.x, vel.y, vel.z).setAngvel({ x: spin.x, y: spin.y, z: spin.z }).setLinearDamping(0.15).setAngularDamping(0.6).setCcdEnabled(true));
    w.createCollider(R.ColliderDesc.cuboid(Math.max(0.03, half.x), Math.max(0.03, half.y), Math.max(0.03, half.z)).setDensity(400).setFriction(0.9).setRestitution(0.3), b);
    const h = this.next++; this.live.set(h, b); this.bodies++;
    return { h };
  }
  /** Copy a body's pose into an object. false = the body is gone. */
  read(b: Body, o: THREE.Object3D): boolean {
    const rb = this.live.get(b.h); if (!rb) return false;
    const t = rb.translation(), q = rb.rotation(); o.position.set(t.x, t.y, t.z); o.quaternion.set(q.x, q.y, q.z, q.w);
    return true;
  }
  sleeping(b: Body) { return this.live.get(b.h)?.isSleeping() ?? true; }
  remove(b: Body) { const rb = this.live.get(b.h); if (rb && this.world) { this.world.removeRigidBody(rb); this.live.delete(b.h); } }
  step(dt: number) {
    const w = this.world; if (!w || !this.live.size) return;
    // fixed-ish 1/60 s substeps (up to 4 per frame), so debris keeps real time down to ~15 fps instead of going slow-motion
    const n = Math.min(4, Math.max(1, Math.ceil(dt * 60))); w.timestep = Math.min(1 / 30, Math.max(1 / 240, dt / n));
    for (let i = 0; i < n; i++) w.step();
  }
  get count() { return this.live.size; }
  dispose() { this.dead = true; this.world?.free(); this.world = null; this.live.clear(); this.ready = false; }
}
