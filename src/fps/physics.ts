// t139: rigid-body physics for first-person debris. It is purely cosmetic and local to this screen: the 2D sim, co-op sync
// and damage never see it. When a bug dies, its broken-off pieces are dynamic bodies that tumble down the fort's stairs,
// bounce off walls and settle on the real deck geometry. Before, they fell to one ground height and slid through walls.
// t146: the engine is Jolt Physics (MIT, Jorrit Rouwe; JoltPhysics.js by the same project) instead of Rapier. Its wasm is
// ~2 MB (~0.75 MB gzipped), about half of Rapier's inlined build, and is fetched as a separate file only when needed.
// The static world is the same mesh set the line-of-sight index uses (occlusion.ts). Mesh colliders are built a few per
// frame (pump), with vertices and triangles written straight into Jolt's heap, so entering first person doesn't hitch.
// Loaded lazily, in its own chunk, only on desktop medium/high quality.
import * as THREE from 'three';
import type JoltNS from 'jolt-physics/wasm';
type J = typeof JoltNS;

const L_STATIC = 0, L_MOVING = 1;
export interface Body { readonly h: number }
export class FpPhysics {
  ready = false; statics = 0; tris = 0; buildMs = 0; bodies = 0; contacts = 0;
  /** Which engine is running (tests / debug overlay). */
  readonly engine = 'jolt';
  private J: J | null = null; private jolt: JoltNS.JoltInterface | null = null; private bi: JoltNS.BodyInterface | null = null;
  private queue: THREE.Mesh[] = []; private seen = new WeakSet<THREE.Object3D>(); private dead = false;
  private live = new Map<number, JoltNS.Body>(); private next = 1;
  /** t213: which static body stands for which mesh (so a replaced building can take its collider along) */
  private fixed = new Map<THREE.Mesh, JoltNS.Body>();
  private tv: JoltNS.Vec3 | null = null; private trv: JoltNS.RVec3 | null = null; private tq: JoltNS.Quat | null = null;
  constructor() {
    void Promise.all([import('jolt-physics/wasm'), import('jolt-physics/jolt-physics.wasm.wasm?url')]).then(async ([m, u]) => {
      const init = (m as unknown as { default: (o?: object) => Promise<J> }).default;
      const url = (u as unknown as { default: string }).default;
      const Jt = await init({ locateFile: () => url }); if (this.dead) return;
      const st = new Jt.JoltSettings();
      const pairs = new Jt.ObjectLayerPairFilterTable(2); pairs.EnableCollision(L_STATIC, L_MOVING); pairs.EnableCollision(L_MOVING, L_MOVING);
      const bp = new Jt.BroadPhaseLayerInterfaceTable(2, 2);
      bp.MapObjectToBroadPhaseLayer(L_STATIC, new Jt.BroadPhaseLayer(0)); bp.MapObjectToBroadPhaseLayer(L_MOVING, new Jt.BroadPhaseLayer(1));
      st.mObjectLayerPairFilter = pairs; st.mBroadPhaseLayerInterface = bp;
      st.mObjectVsBroadPhaseLayerFilter = new Jt.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pairs, 2);
      st.mMaxBodies = 4096; st.mMaxBodyPairs = 8192; st.mMaxContactConstraints = 4096;
      const jolt = new Jt.JoltInterface(st); Jt.destroy(st);
      const sys = jolt.GetPhysicsSystem(); this.tv = new Jt.Vec3(0, -15.5, 0); sys.SetGravity(this.tv);
      this.trv = new Jt.RVec3(0, 0, 0); this.tq = new Jt.Quat(0, 0, 0, 1);
      this.J = Jt; this.jolt = jolt; this.bi = sys.GetBodyInterface(); this.ready = true;
    }).catch((e) => console.warn('[physics] jolt failed to load', e));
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
  /** t213: take a static away again (a base building replaced by its next level, or lost). */
  drop(root: THREE.Object3D) {
    root.traverse((o) => { const m = o as THREE.Mesh, b = this.fixed.get(m), i = this.queue.indexOf(m); this.seen.delete(m); if (i >= 0) this.queue.splice(i, 1);
      if (b && this.bi) { this.bi.RemoveBody(b.GetID()); this.bi.DestroyBody(b.GetID()); this.fixed.delete(m); this.statics--; } });
  }
  get pending() { return this.queue.length; }
  /** Build mesh colliders for up to `budgetMs` this frame (world-space vertices, so later moves of a static are ignored). */
  pump(budgetMs = 3) {
    const Jt = this.J, bi = this.bi; if (!Jt || !bi) return;
    const t0 = performance.now(), v = new THREE.Vector3();
    while (this.queue.length && performance.now() - t0 < budgetMs) {
      const m = this.queue.shift()!; if (!m.parent) continue;
      m.updateWorldMatrix(true, false);
      const g = m.geometry as THREE.BufferGeometry, pos = g.attributes.position as THREE.BufferAttribute, n = pos.count;
      const ix = g.index ? (g.index.array as ArrayLike<number>) : null, nt = Math.floor((ix ? ix.length : n) / 3);
      if (!nt) continue;
      const vl = new Jt.VertexList(), tl = new Jt.IndexedTriangleList(), ml = new Jt.PhysicsMaterialList();
      vl.resize(n); tl.resize(nt);
      // Float3 = 3 packed floats; IndexedTriangle = 3 indices + material + user data (5 × uint32). Read the heap views after
      // resize, since growing wasm memory replaces them.
      const vp = Jt.getPointer(vl.at(0)) >> 2, tp = Jt.getPointer(tl.at(0)) >> 2, F = Jt.HEAPF32, U = Jt.HEAPU32;
      for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); F[vp + i * 3] = v.x; F[vp + i * 3 + 1] = v.y; F[vp + i * 3 + 2] = v.z; }
      for (let t = 0; t < nt; t++) { const o = tp + t * 5; U[o] = ix ? ix[t * 3] : t * 3; U[o + 1] = ix ? ix[t * 3 + 1] : t * 3 + 1; U[o + 2] = ix ? ix[t * 3 + 2] : t * 3 + 2; U[o + 3] = 0; U[o + 4] = 0; }
      const ss = new Jt.MeshShapeSettings(vl, tl, ml); Jt.destroy(vl); Jt.destroy(tl); Jt.destroy(ml);
      const res = ss.Create();
      if (res.IsValid()) {
        this.trv!.Set(0, 0, 0); this.tq!.Set(0, 0, 0, 1);
        const cs = new Jt.BodyCreationSettings(res.Get(), this.trv!, this.tq!, Jt.EMotionType_Static, L_STATIC);
        cs.mFriction = 0.8; cs.mRestitution = 0.25;
        const b = bi.CreateBody(cs); Jt.destroy(cs); bi.AddBody(b.GetID(), Jt.EActivation_DontActivate); this.fixed.set(m, b);
        this.statics++; this.tris += nt;
      }
      Jt.destroy(ss);
    }
    this.buildMs += performance.now() - t0;
  }
  /** A tumbling box (half extents in m) at pos/rot with a launch velocity and spin. null until Jolt is loaded. */
  spawnBox(pos: THREE.Vector3, rot: THREE.Quaternion, half: THREE.Vector3, vel: THREE.Vector3, spin: THREE.Vector3): Body | null {
    const Jt = this.J, bi = this.bi; if (!Jt || !bi || !this.statics) return null;
    const hx = Math.max(0.03, half.x), hy = Math.max(0.03, half.y), hz = Math.max(0.03, half.z);
    this.tv!.Set(hx, hy, hz);
    const shape = new Jt.BoxShape(this.tv!, Math.min(0.02, hx * 0.5, hy * 0.5, hz * 0.5)); shape.SetDensity(400);
    this.trv!.Set(pos.x, pos.y, pos.z); this.tq!.Set(rot.x, rot.y, rot.z, rot.w);
    const cs = new Jt.BodyCreationSettings(shape, this.trv!, this.tq!, Jt.EMotionType_Dynamic, L_MOVING);
    cs.mFriction = 0.9; cs.mRestitution = 0.3; cs.mLinearDamping = 0.15; cs.mAngularDamping = 0.6; cs.mMotionQuality = Jt.EMotionQuality_LinearCast;
    const b = bi.CreateBody(cs); Jt.destroy(cs);
    const id = b.GetID(); bi.AddBody(id, Jt.EActivation_Activate);
    this.tv!.Set(vel.x, vel.y, vel.z); bi.SetLinearVelocity(id, this.tv!);
    this.tv!.Set(spin.x, spin.y, spin.z); bi.SetAngularVelocity(id, this.tv!);
    const h = this.next++; this.live.set(h, b); this.bodies++;
    return { h };
  }
  /** Copy a body's pose into an object. false = the body is gone. */
  read(b: Body, o: THREE.Object3D): boolean {
    const rb = this.live.get(b.h); if (!rb) return false;
    const t = rb.GetPosition(), q = rb.GetRotation();
    o.position.set(t.GetX(), t.GetY(), t.GetZ()); o.quaternion.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
    return true;
  }
  sleeping(b: Body) { const rb = this.live.get(b.h); return rb ? !rb.IsActive() : true; }
  remove(b: Body) {
    const rb = this.live.get(b.h), bi = this.bi; if (!rb || !bi) return;
    const id = rb.GetID(); bi.RemoveBody(id); bi.DestroyBody(id); this.live.delete(b.h);
  }
  step(dt: number) {
    const j = this.jolt; if (!j || !this.live.size) return;
    // Jolt substeps internally: up to 4 collision steps per frame at ~1/60 s, so debris keeps real time down to ~15 fps
    const n = Math.min(4, Math.max(1, Math.ceil(dt * 60)));
    j.Step(Math.min(n / 30, Math.max(1 / 240, dt)), n);
  }
  /** t147: height of the world colliders under (x, z), searching from `top` down `depth` metres; null = no hit or not loaded.
   *  Hits static geometry only (never debris), ignoring back faces, so a ray starting inside a wall finds the floor below. */
  groundY(x: number, z: number, top: number, depth: number): number | null {
    const Jt = this.J, j = this.jolt; if (!Jt || !j || !this.statics) return null;
    if (!this.ray) {
      this.ray = { r: new Jt.RRayCast(), set: new Jt.RayCastSettings(), bp: new Jt.SpecifiedBroadPhaseLayerFilter(new Jt.BroadPhaseLayer(0)), ol: new Jt.SpecifiedObjectLayerFilter(L_STATIC), bf: new Jt.BodyFilter(), sf: new Jt.ShapeFilter() };
    }
    const q = this.ray, col = new Jt.CastRayClosestHitCollisionCollector();
    this.trv!.Set(x, top, z); this.tv!.Set(0, -depth, 0); q.r.mOrigin = this.trv!; q.r.mDirection = this.tv!;
    j.GetPhysicsSystem().GetNarrowPhaseQuery().CastRay(q.r, q.set, col, q.bp, q.ol, q.bf, q.sf);
    const y = col.HadHit() ? top - depth * col.mHit.mFraction : null; Jt.destroy(col); this.rays++;
    return y;
  }
  rays = 0;
  private ray: { r: JoltNS.RRayCast; set: JoltNS.RayCastSettings; bp: JoltNS.BroadPhaseLayerFilter; ol: JoltNS.ObjectLayerFilter; bf: JoltNS.BodyFilter; sf: JoltNS.ShapeFilter } | null = null;
  get count() { return this.live.size; }
  dispose() {
    this.dead = true; this.ready = false;
    const Jt = this.J; if (Jt && this.jolt) { for (const v of [this.tv, this.trv, this.tq]) if (v) Jt.destroy(v); if (this.ray) for (const v of Object.values(this.ray)) Jt.destroy(v); Jt.destroy(this.jolt); }
    this.jolt = null; this.bi = null; this.live.clear();
  }
}
