// t135 Part 2: Rapier physics in first person (Apache-2.0, @dimforge/rapier3d-compat). Cosmetic only: it never moves
// gameplay entities. Loaded lazily with the Possess chunk (dynamic import), skipped entirely on low quality.
//  - World: a ground heightfield around the player (rebuilt when the player moves far) + static boxes for the OSM
//    buildings, the HQ / pads and rocks.
//  - Ragdoll-style deaths: bugs / monsters that die nearby drop a jointed ragdoll (pelvis, torso, head, 2 arms, 2 legs)
//    tinted with the enemy colour, thrown by the killing hit; it tumbles, hits walls and settles. Extends the t107 parts.
//  - Debris: explosions and vehicle crashes throw physical chunks that bounce off the ground and structures.
//  - Vehicles: visual body lean from acceleration / turning (suspension feel) and crash detection when a driven
//    Raider / Scorpion hits a solid at speed (camera shake + debris burst).
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

export interface PhysHost {
  scene: THREE.Scene;
  /** ground height (m) at three.js x/z (metres) */
  ground(x: number, z: number): number;
  /** static boxes: centre x/z, half extents, height, yaw */
  solids(): { x: number; z: number; hx: number; hz: number; h: number; yaw: number }[];
  low: boolean;
}

type Body = RAPIER.RigidBody;
interface Rag { bodies: Body[]; meshes: THREE.Mesh[]; t: number; life: number }
interface Deb { b: Body; m: THREE.Mesh; t: number; life: number }

let rapierReady: Promise<void> | null = null;

export class FpPhysics {
  world!: RAPIER.World;
  ready = false;
  rags: Rag[] = [];
  debris: Deb[] = [];
  private terrain: RAPIER.Collider | null = null;
  private solidCols: RAPIER.Collider[] = [];
  private cx = NaN; private cz = NaN;
  private geo = { pelvis: new THREE.BoxGeometry(0.34, 0.2, 0.24), torso: new THREE.BoxGeometry(0.4, 0.42, 0.26), head: new THREE.SphereGeometry(0.15, 8, 6), arm: new THREE.CapsuleGeometry(0.06, 0.36, 3, 6), leg: new THREE.CapsuleGeometry(0.075, 0.42, 3, 6), chunk: new THREE.DodecahedronGeometry(0.16, 0) };
  stats = { ragdolls: 0, debris: 0, crashes: 0, steps: 0, initMs: 0 };
  ragCap = 4; debCap = 60;
  constructor(readonly host: PhysHost) {}

  async init() {
    const t0 = performance.now();
    await (rapierReady ??= RAPIER.init());
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = 1 / 60;
    this.ready = true; this.stats.initMs = Math.round(performance.now() - t0);
  }

  /** Ground heightfield + structure colliders around (x, z). */
  private ensureArea(x: number, z: number) {
    if (Math.hypot(x - this.cx, z - this.cz) < 25 && this.terrain) return;
    this.cx = x; this.cz = z;
    if (this.terrain) this.world.removeCollider(this.terrain, true);
    for (const c of this.solidCols) this.world.removeCollider(c, true);
    this.solidCols = [];
    const N = 32, size = 120, step = size / N;
    const hs = new Float32Array((N + 1) * (N + 1));
    // rapier heightfield: column-major, nrows+1 along z, ncols+1 along x
    for (let ix = 0; ix <= N; ix++) for (let iz = 0; iz <= N; iz++) hs[ix * (N + 1) + iz] = this.host.ground(x - size / 2 + ix * step, z - size / 2 + iz * step);
    const desc = RAPIER.ColliderDesc.heightfield(N, N, hs, { x: size, y: 1, z: size }).setTranslation(x, 0, z).setFriction(0.9);
    this.terrain = this.world.createCollider(desc);
    for (const s of this.host.solids()) {
      if (Math.hypot(s.x - x, s.z - z) > 80) continue;
      const gy = this.host.ground(s.x, s.z);
      const d = RAPIER.ColliderDesc.cuboid(s.hx, s.h / 2, s.hz).setTranslation(s.x, gy + s.h / 2, s.z).setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) });
      this.solidCols.push(this.world.createCollider(d));
    }
  }

  private mat(color: number) { return new THREE.MeshLambertMaterial({ color }); }

  /** Ragdoll for a killed bug at (x, y=feet, z), hit direction (dx, dz). */
  ragdoll(x: number, y: number, z: number, dx: number, dz: number, color: number, scale = 1, boom = false) {
    if (!this.ready || this.host.low) return;
    this.ensureArea(x, z);
    if (this.rags.length >= this.ragCap) this.dropRag(0);
    const W = this.world, s = scale;
    const mk = (px: number, py: number, pz: number, geo: THREE.BufferGeometry) => {
      const b = W.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(px, py, pz).setLinearDamping(0.25).setAngularDamping(0.9).setCcdEnabled(true));
      const m = new THREE.Mesh(geo, this.mat(color)); m.scale.setScalar(s); m.castShadow = true; this.host.scene.add(m);
      return { b, m };
    };
    const pelvis = mk(x, y + 0.62 * s, z, this.geo.pelvis);
    W.createCollider(RAPIER.ColliderDesc.cuboid(0.17 * s, 0.1 * s, 0.12 * s).setMass(3), pelvis.b);
    const torso = mk(x, y + 0.95 * s, z, this.geo.torso);
    W.createCollider(RAPIER.ColliderDesc.cuboid(0.2 * s, 0.21 * s, 0.13 * s).setMass(6), torso.b);
    const head = mk(x, y + 1.32 * s, z, this.geo.head);
    W.createCollider(RAPIER.ColliderDesc.ball(0.15 * s).setMass(1.2), head.b);
    const parts = [pelvis, torso, head];
    const limbs: typeof parts = [];
    for (const side of [-1, 1]) {
      const arm = mk(x + side * 0.27 * s, y + 0.9 * s, z, this.geo.arm); W.createCollider(RAPIER.ColliderDesc.capsule(0.18 * s, 0.06 * s).setMass(0.8), arm.b); limbs.push(arm);
      const leg = mk(x + side * 0.1 * s, y + 0.3 * s, z, this.geo.leg); W.createCollider(RAPIER.ColliderDesc.capsule(0.21 * s, 0.075 * s).setMass(1.5), leg.b); limbs.push(leg);
      W.createImpulseJoint(RAPIER.JointData.spherical({ x: side * 0.2 * s, y: 0.2 * s, z: 0 }, { x: 0, y: 0.22 * s, z: 0 }), torso.b, arm.b, true);
      W.createImpulseJoint(RAPIER.JointData.spherical({ x: side * 0.1 * s, y: -0.1 * s, z: 0 }, { x: 0, y: 0.26 * s, z: 0 }), pelvis.b, leg.b, true);
    }
    W.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0.1 * s, z: 0 }, { x: 0, y: -0.21 * s, z: 0 }), pelvis.b, torso.b, true);
    W.createImpulseJoint(RAPIER.JointData.spherical({ x: 0, y: 0.21 * s, z: 0 }, { x: 0, y: -0.15 * s, z: 0 }), torso.b, head.b, true);
    // ragdoll parts don't collide with each other (overlapping limbs otherwise prop the body up like a statue)
    const cols = parts.concat(limbs).flatMap((p) => { const out: RAPIER.Collider[] = []; for (let i = 0; i < p.b.numColliders(); i++) out.push(p.b.collider(i)); return out; });
    for (const c of cols) c.setCollisionGroups(((0x0002 << 16) | 0xfffd) >>> 0);
    const k = boom ? 7 : 3.2;
    torso.b.applyImpulse({ x: dx * k * 6, y: (boom ? 5 : 2.2) * 6, z: dz * k * 6 }, true);
    // tip over: spin around the axis perpendicular to the hit so the body topples backwards / sideways
    const L = Math.hypot(dx, dz) || 1, ux = dx / L, uz = dz / L, spin = (boom ? 7 : 4.5) + Math.random() * 2, side = Math.random() < 0.5 ? -1 : 1;
    torso.b.setAngvel({ x: uz * spin, y: side * 1.5, z: -ux * spin }, true);
    head.b.setAngvel({ x: uz * spin * 1.2, y: 0, z: -ux * spin * 1.2 }, true);
    for (const l of limbs) l.b.setAngvel({ x: (Math.random() - 0.5) * 8, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 8 }, true);
    const all = parts.concat(limbs);
    this.rags.push({ bodies: all.map((p) => p.b), meshes: all.map((p) => p.m), t: 0, life: 5 });
    this.stats.ragdolls++;
  }
  private dropRag(i: number) { const r = this.rags[i]; for (const b of r.bodies) this.world.removeRigidBody(b); for (const m of r.meshes) { this.host.scene.remove(m); (m.material as THREE.Material).dispose(); } this.rags.splice(i, 1); }

  /** Physical debris chunks. */
  burst(x: number, y: number, z: number, n: number, color: number, power = 1) {
    if (!this.ready || this.host.low) return;
    this.ensureArea(x, z);
    for (let i = 0; i < n; i++) {
      if (this.debris.length >= this.debCap) { const d = this.debris.shift()!; this.world.removeRigidBody(d.b); this.host.scene.remove(d.m); }
      const b = this.world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y + 0.3, z).setCcdEnabled(true).setAngularDamping(0.3));
      const sc = 0.5 + Math.random() * 1.1;
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.12 * sc, 0.1 * sc, 0.12 * sc).setMass(0.6).setRestitution(0.35).setFriction(0.8), b);
      const a = Math.random() * 6.283, sp = (2 + Math.random() * 4) * power;
      b.setLinvel({ x: Math.cos(a) * sp, y: (2.5 + Math.random() * 3.5) * power, z: Math.sin(a) * sp }, true);
      b.setAngvel({ x: Math.random() * 10 - 5, y: Math.random() * 10 - 5, z: Math.random() * 10 - 5 }, true);
      const m = new THREE.Mesh(this.geo.chunk, this.mat(color)); m.scale.setScalar(sc); m.castShadow = true; this.host.scene.add(m);
      this.debris.push({ b, m, t: 0, life: 3.5 + Math.random() * 1.5 }); this.stats.debris++;
    }
  }

  private acc = 0;
  update(dt: number, px: number, pz: number) {
    if (!this.ready) return;
    if (!this.terrain) this.ensureArea(px, pz);
    this.acc += Math.min(dt, 0.1);
    let n = 0;
    while (this.acc >= 1 / 60 && n < 3) { this.world.step(); this.acc -= 1 / 60; n++; this.stats.steps++; }
    if (n === 3) this.acc = 0;
    const sync = (b: Body, m: THREE.Object3D, fade: number) => { const p = b.translation(), q = b.rotation(); m.position.set(p.x, p.y, p.z); m.quaternion.set(q.x, q.y, q.z, q.w); if (fade < 1) m.scale.setScalar(Math.max(0.01, fade) * (m.userData.s ?? 1)); };
    for (let i = 0; i < this.rags.length;) {
      const r = this.rags[i]; r.t += dt;
      if (r.t >= r.life) { this.dropRag(i); continue; }
      const f = r.t / r.life, k = f < 0.75 ? 1 : 1 - (f - 0.75) / 0.25;
      r.bodies.forEach((b, j) => { const m = r.meshes[j]; m.userData.s ??= m.scale.x; sync(b, m, k); });
      i++;
    }
    for (let i = 0; i < this.debris.length;) {
      const d = this.debris[i]; d.t += dt;
      if (d.t >= d.life) { this.world.removeRigidBody(d.b); this.host.scene.remove(d.m); (d.m.material as THREE.Material).dispose(); this.debris.splice(i, 1); continue; }
      const f = d.t / d.life; d.m.userData.s ??= d.m.scale.x; sync(d.b, d.m, f < 0.7 ? 1 : 1 - (f - 0.7) / 0.3);
      i++;
    }
  }

  dispose() {
    if (!this.ready) return;
    while (this.rags.length) this.dropRag(0);
    for (const d of this.debris) { this.host.scene.remove(d.m); (d.m.material as THREE.Material).dispose(); }
    this.debris = []; this.world.free(); this.ready = false;
  }
}

/** Visual vehicle feel: lean from acceleration and turning; returns crash strength when speed drops suddenly next to a solid. */
export class VehicleFeel {
  private vx = 0; private vz = 0; private px = NaN; private pz = NaN; private speed = 0;
  pitch = 0; roll = 0; crashCd = 0;
  update(x: number, z: number, yaw: number, dt: number, nearSolid: boolean) {
    if (!isFinite(this.px) || dt <= 0) { this.px = x; this.pz = z; return { crash: 0 }; }
    const nvx = (x - this.px) / dt, nvz = (z - this.pz) / dt; this.px = x; this.pz = z;
    const sp = Math.hypot(nvx, nvz), prev = this.speed; this.speed = sp;
    const fx = Math.sin(yaw), fz = Math.cos(yaw); // vehicle forward (group rotation.y = -ang, model forward +z?)
    const acc = ((nvx - this.vx) * fx + (nvz - this.vz) * fz) / dt;
    const lat = ((nvx - this.vx) * fz - (nvz - this.vz) * fx) / dt;
    this.vx = nvx; this.vz = nvz;
    const tp = Math.max(-0.09, Math.min(0.09, -acc * 0.004)), tr = Math.max(-0.12, Math.min(0.12, lat * 0.004));
    const k = 1 - Math.exp(-8 * dt); this.pitch += (tp - this.pitch) * k; this.roll += (tr - this.roll) * k;
    this.crashCd -= dt;
    if (nearSolid && prev > 4 && sp < prev * 0.45 && this.crashCd <= 0) { this.crashCd = 0.8; return { crash: Math.min(1, prev / 12) }; }
    return { crash: 0 };
  }
}
