// Mesh2Motion (CC0) Group 4 layered skeletal animation system for remaining biped enemies:
//   - apiarist (Futuristic Beekeeper): bug_apiarist.glb on 23-bone human rig (worker style: idle_a / walk / run + work_action + death_a)
//   - rift_lancer (Rift Lancer): bug_lancer.glb on 23-bone human rig (rifle style: rifle_idle / rifle_walk / rifle_run + rifle_fire + death_b)
//   - mirror (Mirror Stalker): hunted player's unitGlb on 23-bone human rig (freezes when looked at, walks/runs when stalking)
// Reuses public/assets/m2m/human_anims.glb (0 KB added) and shared phase-bucketed AnimationMixers + DetachedBindMode SkinnedMeshes.
// Skipped / kept on custom gameplay-tied animations:
//   - armadillo (26-piece ArmaPose curling/rolling boulder physics + t293 bone dismemberment)
//   - chupacabra (29-bone ChupaPose leap/face-latch drain + head-tracked glowing eyes + t293 dismemberment)
//   - worm_swarm (real-time 3D Verlet physics heap of 20-36 climbing/splitting worms)
//   - bramble (legless, 3-armed hovering procedural vine-skull with custom vine-weaving bones)
//   - hive_nest (static structure)
import * as THREE from 'three';
import { sampleNewGround, soleClearance, solePose, type GroundSample } from './m2mRestGround';
import type { Enemy } from '../entities/Enemy';
import {
  HUMAN_TROOP_STYLES,
  STYLE_CLIPS,
  cloneBoneHierarchy,
  getReadyHumanBank,
  getReadyTroopTemplate,
  loadM2mHumanAnims,
  loadTroopTemplate,
  type M2mAnimBank,
  type M2mLocoState,
  type M2mStyle,
  type M2mUpperState,
  type TroopTemplate,
} from './m2mTroops';

export interface RestRigSpec {
  glbKey: string;
  style: M2mStyle;
  deathClip: 'death_a' | 'death_b';
}

export const REST_RIG_SPECS: Record<string, RestRigSpec> = {
  apiarist:    { glbKey: 'bug_apiarist', style: 'worker', deathClip: 'death_a' },
  rift_lancer: { glbKey: 'bug_lancer',   style: 'rifle',  deathClip: 'death_b' },
};

/** Per-creature allowlist behind `?m2mrest=off/all` for before/after visual checks. */
export const M2M_REST_ALLOW = new Set<string>(['apiarist', 'rift_lancer', 'mirror']);
const M2M_REST_Q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('m2mrest') : null;
export function m2mRestOn(id: string): boolean {
  if (M2M_REST_Q === 'off') return false;
  return M2M_REST_Q === 'all' || M2M_REST_ALLOW.has(id);
}
export function isM2mRest(id: string): boolean {
  return (id in REST_RIG_SPECS || id === 'mirror') && m2mRestOn(id);
}

export function mirrorStyleFor(unitId: string): M2mStyle {
  return HUMAN_TROOP_STYLES[unitId] ?? 'rifle';
}

export const M2M_REST_NEAR = 35; // meters
export const M2M_REST_MAX = 24;  // max simultaneous skinned Group 4 creatures

interface SharedHumanBucket {
  key: string;
  lower: M2mLocoState;
  upper: M2mUpperState;
  armature: THREE.Group;
  bones: THREE.Bone[];
  footL: THREE.Bone | null;
  footR: THREE.Bone | null;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  refMinFootY: number;
  yOffset: number;
  usedThisFrame: boolean;
  sole?: Float32Array;
}

interface RestVisual {
  enemyId: string;
  glbKey: string;
  style: M2mStyle;
  bones: number;
  mesh: THREE.SkinnedMesh;
  material: THREE.MeshStandardMaterial;
  bucketKey: string;
  lower: M2mLocoState;
  upper: M2mUpperState;
  yOffset: number;
  dist: number;
  lastSeenFrame: number;
  lastX: number;
  lastZ: number;
  speed: number;
  attackHold: number;
}

interface DyingRest {
  enemyId: string;
  root: THREE.Group;
  material: THREE.MeshStandardMaterial;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  elapsed: number;
  duration: number;
}

export interface M2mRestDiag {
  loaded: boolean;
  clips: string[];
  activeCount: number;
  activeMixers: number;
  maxRest: number;
  nearDist: number;
  dyingCount: number;
  activeCreatures: {
    enemyId: string;
    glbKey: string;
    style: M2mStyle;
    rig: 'human';
    bones: number;
    lower: M2mLocoState;
    upper: M2mUpperState;
    yOffset: number;
    dist: number;
  }[];
}

const IDENTITY = new THREE.Matrix4();
const TMP_WP = new THREE.Vector3();

export class M2mRestManager {
  private active = new Map<Enemy, RestVisual>();
  hasActiveUid(uid: number): boolean { for (const e of this.active.keys()) if (e.uid === uid) return true; return false; }
  private pool = new Map<string, RestVisual[]>();
  private buckets = new Map<string, SharedHumanBucket>();
  private dying: DyingRest[] = [];
  private framePoses = new Map<SharedHumanBucket, Float32Array>();
  private frame = 0;
  private activeThisFrame = 0;
  private activeMixersLast = 0;
  private maxRest: number;

  constructor(private scene: THREE.Scene, maxRest = M2M_REST_MAX) {
    this.maxRest = maxRest;
  }

  beginFrame(): void {
    this.frame++;
    this.activeThisFrame = 0;
    for (const b of this.buckets.values()) b.usedThisFrame = false;
  }

  private getOrCreateBucket(
    glbKey: string,
    style: M2mStyle,
    bucketKey: string,
    lower: M2mLocoState,
    upper: M2mUpperState,
    phaseFrac: number,
    tpl: TroopTemplate,
    bank: M2mAnimBank,
  ): SharedHumanBucket {
    const fullKey = glbKey + ':' + style + ':' + bucketKey;
    let b = this.buckets.get(fullKey);
    if (b) return b;

    const { armature, bones, byName } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.setScalar(tpl.hipScale);
    armature.updateMatrixWorld(true);

    const skeleton = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
    const mixer = new THREE.AnimationMixer(armature);
    const clips = STYLE_CLIPS[style];
    const lName = clips[lower];
    const uName = clips[upper];
    const lc = bank.lowerClips.get(lName);
    const uc = bank.upperClips.get(uName);
    const lAct = lc ? mixer.clipAction(lc) : null;
    const uAct = uc ? mixer.clipAction(uc) : null;
    if (lAct) {
      lAct.play();
      if (phaseFrac > 0 && lc && lc.duration > 0) lAct.time = phaseFrac * lc.duration;
    }
    if (uAct) {
      uAct.play();
      if (phaseFrac > 0 && uc && uc.duration > 0) uAct.time = phaseFrac * uc.duration;
    }
    mixer.update(0);
    armature.updateMatrixWorld(true);

    b = {
      key: bucketKey,
      lower,
      upper,
      armature,
      bones,
      footL: byName.get('foot_l') ?? null,
      footR: byName.get('foot_r') ?? null,
      skeleton,
      mixer,
      refMinFootY: tpl.refMinFootY,
      yOffset: 0,
      usedThisFrame: false,
    };
    this.buckets.set(fullKey, b);
    return b;
  }

  private acquireVisual(
    enemyId: string,
    glbKey: string,
    style: M2mStyle,
    tpl: TroopTemplate,
    bank: M2mAnimBank,
    bucket: SharedHumanBucket,
  ): RestVisual {
    const list = this.pool.get(glbKey);
    if (list && list.length > 0) {
      const v = list.pop()!;
      v.enemyId = enemyId;
      v.style = style;
      v.mesh.visible = true;
      v.mesh.skeleton = bucket.skeleton;
      v.bucketKey = bucket.key;
      v.lower = bucket.lower;
      v.upper = bucket.upper;
      v.speed = 0;
      v.attackHold = 0;
      return v;
    }
    const material = tpl.material.clone();
    const mesh = new THREE.SkinnedMesh(tpl.geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(bucket.skeleton, IDENTITY);
    this.scene.add(mesh);
    return {
      enemyId,
      glbKey,
      style,
      bones: bank.boneNames.length,
      mesh,
      material,
      bucketKey: bucket.key,
      lower: bucket.lower,
      upper: bucket.upper,
      yOffset: 0,
      dist: 0,
      lastSeenFrame: this.frame,
      lastX: 0,
      lastZ: 0,
      speed: 0,
      attackHold: 0,
    };
  }

  updateRest(
    e: Enemy,
    enemyId: string,
    glbKey: string,
    style: M2mStyle,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    scale: THREE.Vector3,
    colorHex: number,
    attacking: boolean,
    frozenStill: boolean,
    camPos: THREE.Vector3,
    dt: number,
    paused: boolean,
  ): boolean {
    if (!isM2mRest(enemyId)) return false;

    const dx = pos.x - camPos.x, dz = pos.z - camPos.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > M2M_REST_NEAR * M2M_REST_NEAR) return false;
    if (this.activeThisFrame >= this.maxRest) return false;

    const bank = getReadyHumanBank();
    if (!bank) {
      void loadM2mHumanAnims();
      return false;
    }
    const tpl = getReadyTroopTemplate(glbKey);
    if (!tpl) {
      void loadTroopTemplate(glbKey, style, bank);
      return false;
    }

    let v = this.active.get(e);
    if (v && v.glbKey !== glbKey) {
      // Mirror switched class/tier; release old visual cleanly
      v.mesh.visible = false;
      let list = this.pool.get(v.glbKey);
      if (!list) { list = []; this.pool.set(v.glbKey, list); }
      list.push(v);
      this.active.delete(e);
      v = undefined;
    }

    let speed = v ? v.speed : 0;
    if (v && !paused && dt > 1e-4) {
      const moved = this.metresPerPixel > 0 ? Math.hypot(e.x - v.lastX, e.y - v.lastZ) * this.metresPerPixel : Math.hypot(pos.x - v.lastX, pos.z - v.lastZ);
      const instV = Math.min(20, moved / dt);
      speed += (instV - speed) * Math.min(1, dt * 8);
      v.speed = speed;
      v.lastX = this.metresPerPixel > 0 ? e.x : pos.x;
      v.lastZ = this.metresPerPixel > 0 ? e.y : pos.z;
    }

    const attackHold = attacking ? 0.45 : (v ? Math.max(0, v.attackHold - (paused ? 0 : dt)) : 0);
    const wantLower: M2mLocoState = frozenStill ? 'idle' : speed > 4.2 ? 'run' : speed > 0.25 ? 'walk' : 'idle';
    const wantUpper: M2mUpperState = !frozenStill && attackHold > 0 ? 'attack' : wantLower;

    let bucketKey: string;
    let phaseFrac: number;
    if (wantLower === 'idle') {
      bucketKey = wantUpper === 'attack' ? 'idle_atk_0' : 'idle_0';
      phaseFrac = 0;
    } else if (wantUpper === 'attack') {
      const slot = e.uid & 1;
      bucketKey = wantLower + '_atk_' + slot;
      phaseFrac = slot * 0.5;
    } else {
      const slot = e.uid & 3;
      bucketKey = wantLower + '_' + slot;
      phaseFrac = slot * 0.25;
    }

    const bucket = this.getOrCreateBucket(glbKey, style, bucketKey, wantLower, wantUpper, phaseFrac, tpl, bank);
    bucket.usedThisFrame = true;

    if (!v) {
      v = this.acquireVisual(enemyId, glbKey, style, tpl, bank, bucket);
      v.lastX = this.metresPerPixel > 0 ? e.x : pos.x;
      v.lastZ = this.metresPerPixel > 0 ? e.y : pos.z;
      this.active.set(e, v);
    } else if (v.bucketKey !== bucketKey) {
      v.mesh.skeleton = bucket.skeleton;
      v.bucketKey = bucketKey;
      v.lower = bucket.lower;
      v.upper = bucket.upper;
    }

    v.attackHold = attackHold;
    v.lastSeenFrame = this.frame;
    v.yOffset = bucket.yOffset;
    v.dist = Math.sqrt(d2);

    v.mesh.visible = true;
    v.mesh.position.set(pos.x, pos.y + bucket.yOffset * scale.y, pos.z);
    v.mesh.quaternion.copy(quat);
    v.mesh.scale.copy(scale);
    v.material.color.setHex(colorHex);

    this.activeThisFrame++;
    return true;
  }

  private spawnDeath(v: RestVisual): void {
    const spec = REST_RIG_SPECS[v.enemyId];
    if (!spec) return; // mirror shatters into glass shards, no corpse
    const bank = getReadyHumanBank();
    const tpl = getReadyTroopTemplate(v.glbKey);
    const deathClip = bank?.fullClips.get(spec.deathClip);
    if (!bank || !tpl || !deathClip) return;

    const root = new THREE.Group();
    root.position.copy(v.mesh.position);
    root.quaternion.copy(v.mesh.quaternion);
    root.scale.copy(v.mesh.scale);

    const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.setScalar(tpl.hipScale);
    root.add(armature);

    const material = tpl.material.clone();
    material.color.copy(v.material.color);
    const mesh = new THREE.SkinnedMesh(tpl.geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    const skel = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
    mesh.bind(skel, IDENTITY);
    root.add(mesh);

    const mixer = new THREE.AnimationMixer(armature);
    const act = mixer.clipAction(deathClip);
    act.setLoop(THREE.LoopOnce, 1);
    act.clampWhenFinished = true;
    act.play();

    while (this.dying.length >= 8) {
      const old = this.dying.shift()!;
      old.mixer.stopAllAction();
      old.root.removeFromParent();
      old.skeleton.dispose();
      old.material.dispose();
    }
    this.scene.add(root);
    this.dying.push({
      enemyId: v.enemyId,
      root,
      material,
      skeleton: skel,
      mixer,
      elapsed: 0,
      duration: Math.max(0.7, deathClip.duration) + 0.6,
    });
  }

  private metresPerPixel = 0;
  setMetresPerPixel(value: number): void { this.metresPerPixel = value; }

  endFrame(dt: number, paused: boolean, groundAt?: (x: number, z: number) => number): void {
    const step = paused ? 0 : Math.min(0.05, Math.max(0, dt));

    let activeMixers = 0;
    for (const b of this.buckets.values()) {
      if (!b.usedThisFrame) continue;
      activeMixers++;
      if (step > 0) b.mixer.update(step);
      b.armature.updateMatrixWorld(true);
      if (b.footL && b.footR) {
        b.footL.getWorldPosition(TMP_WP); const yL = TMP_WP.y;
        b.footR.getWorldPosition(TMP_WP); const yR = TMP_WP.y;
        b.yOffset = Math.max(-0.18, Math.min(0.18, b.refMinFootY - Math.min(yL, yR)));
      }
    }
    this.activeMixersLast = activeMixers;

    // Put the actual soles of the pose just animated on the terrain, in this same frame.
    // Ankle bones alone do not account for the toes or heel rolling during a stride.
    if (groundAt) {
      const poses = this.framePoses;
      poses.clear();
      for (const v of this.active.values()) {
        if (v.lastSeenFrame !== this.frame || !v.mesh.visible) continue;
        if (v.dist > 22 && (this.frame & 1) === 1) continue;
        const b = this.buckets.get(v.glbKey + ':' + v.style + ':' + v.bucketKey);
        if (!b) continue;
        let pose = poses.get(b);
        if (!pose) {
          pose = solePose(v.mesh, b.sole);
          b.sole = pose;
          poses.set(b, pose);
        }
        const clearance = soleClearance(v.mesh, pose, groundAt);
        if (Number.isFinite(clearance) && Math.abs(clearance) > 1e-4) {
          v.mesh.position.y -= clearance;
          v.yOffset -= clearance / Math.max(1e-5, v.mesh.scale.y);
          v.mesh.updateMatrixWorld(true);
        }
      }
    }

    for (const [e, v] of this.active) {
      if (v.lastSeenFrame === this.frame) continue;
      this.active.delete(e);
      if (!e.alive) this.spawnDeath(v);
      v.mesh.visible = false;
      let list = this.pool.get(v.glbKey);
      if (!list) { list = []; this.pool.set(v.glbKey, list); }
      list.push(v);
    }

    for (let i = this.dying.length - 1; i >= 0; i--) {
      const d = this.dying[i];
      if (!paused) {
        d.elapsed += step;
        if (step > 0) d.mixer.update(step);
      }
      if (d.elapsed >= d.duration) {
        d.mixer.stopAllAction();
        d.root.removeFromParent();
        d.skeleton.dispose();
        d.material.dispose();
        this.dying.splice(i, 1);
      }
    }
  }

  groundSample(e: Enemy, terrain: number, groundAt: (x: number, z: number) => number): GroundSample | null {
    const v = this.active.get(e);
    return v && v.mesh.visible ? sampleNewGround(v.mesh, v.lower, v.yOffset, terrain, groundAt) : null;
  }

  stats(): M2mRestDiag {
    const bank = getReadyHumanBank();
    const activeCreatures = Array.from(this.active.values()).map((v) => ({
      enemyId: v.enemyId,
      glbKey: v.glbKey,
      style: v.style,
      rig: 'human' as const,
      bones: v.bones,
      lower: v.lower,
      upper: v.upper,
      yOffset: +v.yOffset.toFixed(4),
      dist: +v.dist.toFixed(2),
    }));
    return {
      loaded: !!bank,
      clips: bank ? bank.clipNames.slice() : [],
      activeCount: activeCreatures.length,
      activeMixers: this.activeMixersLast,
      maxRest: this.maxRest,
      nearDist: M2M_REST_NEAR,
      dyingCount: this.dying.length,
      activeCreatures,
    };
  }

  dispose(): void {
    for (const v of this.active.values()) {
      v.mesh.removeFromParent();
      v.material.dispose();
    }
    this.active.clear();
    for (const list of this.pool.values()) {
      for (const v of list) {
        v.mesh.removeFromParent();
        v.material.dispose();
      }
    }
    this.pool.clear();
    for (const b of this.buckets.values()) {
      b.skeleton.dispose();
    }
    this.buckets.clear();
    for (const d of this.dying) {
      d.mixer.stopAllAction();
      d.root.removeFromParent();
      d.skeleton.dispose();
      d.material.dispose();
    }
    this.dying.length = 0;
  }
}
