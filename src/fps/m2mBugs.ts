// Mesh2Motion (CC0) layered skeletal animation system for common insect & spider enemies.
// Reuses the lazy-loaded spider rig (public/assets/m2m/spider_anims.glb, 54 bones) shared with Group 2 bosses.
// Performance: uses phase-bucketed shared AnimationMixers + DetachedBindMode SkinnedMeshes (up to 4 walk phases
// per active species instead of 1 mixer per bug) within M2M_BUG_NEAR (25 m) and capped at M2M_BUG_MAX; distant
// or excess bugs seamlessly fall back to the existing instanced enemySets / @lo LOD.
// Claude's per-bug death effects (t292 BugFalls3d) are preserved for BUG_FALL species; non-BUG_FALL species
// (e.g. mender) play the Mesh2Motion death clip.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { solidScene } from './glbModels';
import { loadBossAnimBank, type BossRigKind } from './m2mBosses';

export type BugRigKind = 'spider';

export interface BugRigSpec {
  rig: BugRigKind;
  solidKey: string;
  refClip: string;
  idleClip: string;
  moveClip: string;
  attackClip: string;
  deathClip: string;
}

export const BUG_RIG_SPECS: Record<string, BugRigSpec> = {
  scavenger: {
    rig: 'spider', solidKey: 'bug_scavenger',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'bite', deathClip: 'death',
  },
  hunter: {
    rig: 'spider', solidKey: 'bug_hunter',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'attack', deathClip: 'death',
  },
  charger: {
    rig: 'spider', solidKey: 'bug_charger',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'attack', deathClip: 'death',
  },
  brood: {
    rig: 'spider', solidKey: 'bug_brood',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'threat_display', deathClip: 'death',
  },
  ironback: {
    rig: 'spider', solidKey: 'bug_ironback',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'attack', deathClip: 'death',
  },
  warden: {
    rig: 'spider', solidKey: 'bug_warden',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'threat_display', deathClip: 'death',
  },
  mender: {
    rig: 'spider', solidKey: 'bug_mender',
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'threat_display', deathClip: 'death',
  },
};

/** Per-creature allowlist: only these ids use Mesh2Motion; the rest stay on their previous animation.
 *  `?m2mbugs=off` turns the whole group off, `?m2mbugs=all` turns every rigged bug on (for before/after checks). */
export const M2M_BUG_ALLOW = new Set<string>([
  'scavenger', 'hunter', 'charger', 'brood', 'ironback', 'warden', 'mender',
]);
const M2M_BUG_Q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('m2mbugs') : null;
export function m2mBugOn(id: string): boolean {
  if (M2M_BUG_Q === 'off') return false;
  return M2M_BUG_Q === 'all' || M2M_BUG_ALLOW.has(id);
}
export function isM2mBug(id: string): boolean {
  return id in BUG_RIG_SPECS && m2mBugOn(id);
}

export const M2M_BUG_NEAR = 25; // meters: beyond this, existing instanced enemySets / @lo LOD draws the bug
export const M2M_BUG_MAX = 24;  // max simultaneous skinned bugs (closest within M2M_BUG_NEAR)

interface AnimBank {
  rig: BossRigKind;
  templateRoot: THREE.Object3D;
  boneCount: number;
  lowerClips: Map<string, THREE.AnimationClip>;
  upperClips: Map<string, THREE.AnimationClip>;
  fullClips: Map<string, THREE.AnimationClip>;
  clipNames: string[];
}

interface SkinnedBugTemplate {
  key: string;
  rig: BugRigKind;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  armScale: THREE.Vector3;
  armOffset: THREE.Vector3;
  boneInverses: THREE.Matrix4[];
  refMinY: number;
  boundsRadius: number;
}

const bankReady = new Map<BugRigKind, AnimBank>();
const bankLoading = new Set<BugRigKind>();
const tplReady = new Map<string, SkinnedBugTemplate>();
const tplPromises = new Map<string, Promise<SkinnedBugTemplate | null>>();

function boneSide(name: string): -1 | 0 | 1 {
  if (/_[lL]$/.test(name)) return -1;
  if (/_[rR]$/.test(name)) return 1;
  return 0;
}

function cloneBoneHierarchy(src: THREE.Object3D): { armature: THREE.Group; bones: THREE.Bone[] } {
  const bones: THREE.Bone[] = [];
  const build = (o: THREE.Object3D, isRoot: boolean): THREE.Object3D => {
    const node = isRoot ? new THREE.Group() : new THREE.Bone();
    node.name = o.name;
    node.position.copy(o.position);
    node.quaternion.copy(o.quaternion);
    node.scale.copy(o.scale);
    if (!isRoot) bones.push(node as THREE.Bone);
    for (const c of o.children) node.add(build(c, false));
    return node;
  };
  const armature = build(src, true) as THREE.Group;
  return { armature, bones };
}

/** Side-locked distance-weighted skinning onto the posed spider skeleton fitted into meshBox. */
function bindBugMeshToSkeleton(
  geo: THREE.BufferGeometry,
  bones: THREE.Bone[],
  meshBox: THREE.Box3,
): void {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const idxArr = new Uint16Array(n * 4);
  const wArr = new Float32Array(n * 4);

  const bPos: THREE.Vector3[] = [];
  const bParent: THREE.Vector3[] = [];
  const bSide: number[] = [];
  const bEligible: boolean[] = [];

  const wp = new THREE.Vector3();
  const pp = new THREE.Vector3();
  for (let bi = 0; bi < bones.length; bi++) {
    const b = bones[bi];
    b.getWorldPosition(wp);
    bPos.push(wp.clone());
    if (b.parent && (b.parent as THREE.Bone).isBone) {
      b.parent.getWorldPosition(pp);
      bParent.push(pp.clone());
    } else {
      bParent.push(wp.clone());
    }
    bSide.push(boneSide(b.name));
    bEligible.push(b.name !== 'root');
  }

  const size = new THREE.Vector3();
  meshBox.getSize(size);
  const center = new THREE.Vector3();
  meshBox.getCenter(center);
  const sigma = Math.max(0.05, size.length() * 0.085);
  const inv2s2 = 1 / (2 * sigma * sigma);
  const sideMargin = Math.max(0.02, size.z * 0.04);

  const bestIdx = [0, 0, 0, 0];
  const bestD2 = [Infinity, Infinity, Infinity, Infinity];
  const ws = [0, 0, 0, 0];

  for (let i = 0; i < n; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const vzRel = vz - center.z;
    const vSide = vzRel < -sideMargin ? -1 : vzRel > sideMargin ? 1 : 0;

    bestD2[0] = bestD2[1] = bestD2[2] = bestD2[3] = Infinity;
    bestIdx[0] = bestIdx[1] = bestIdx[2] = bestIdx[3] = 0;

    for (let bi = 0; bi < bones.length; bi++) {
      if (!bEligible[bi]) continue;
      const bs = bSide[bi];
      if (vSide !== 0 && bs !== 0 && bs !== vSide) continue;

      const a = bParent[bi], b = bPos[bi];
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
      const abLen2 = abx * abx + aby * aby + abz * abz;
      let t = 0;
      if (abLen2 > 1e-8) {
        t = ((vx - a.x) * abx + (vy - a.y) * aby + (vz - a.z) * abz) / abLen2;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
      }
      const dx = vx - (a.x + abx * t);
      const dy = vy - (a.y + aby * t);
      const dz = vz - (a.z + abz * t);
      const d2 = dx * dx + dy * dy + dz * dz;

      if (d2 < bestD2[3]) {
        let slot = 3;
        while (slot > 0 && d2 < bestD2[slot - 1]) {
          bestD2[slot] = bestD2[slot - 1];
          bestIdx[slot] = bestIdx[slot - 1];
          slot--;
        }
        bestD2[slot] = d2;
        bestIdx[slot] = bi;
      }
    }

    const minD2 = bestD2[0];
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      if (!Number.isFinite(bestD2[k])) { ws[k] = 0; continue; }
      const w = Math.exp(-(bestD2[k] - minD2) * inv2s2);
      ws[k] = w;
      sum += w;
    }
    const inv = sum > 1e-6 ? 1 / sum : 1;
    const o = i * 4;
    for (let k = 0; k < 4; k++) {
      idxArr[o + k] = bestIdx[k];
      wArr[o + k] = sum > 1e-6 ? ws[k] * inv : (k === 0 ? 1 : 0);
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idxArr, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wArr, 4));
}

function buildSkinnedBugTemplate(
  key: string,
  rig: BugRigKind,
  refClipName: string,
  rawScene: THREE.Group,
  bank: AnimBank,
): SkinnedBugTemplate | null {
  rawScene.updateMatrixWorld(true);
  let src: THREE.Mesh | null = null;
  rawScene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && !m.name.startsWith('lo') && !m.parent?.name.startsWith('lo') && !src) src = m;
  });
  if (!src) return null;
  const mesh = src as THREE.Mesh;
  const q = mesh.geometry;
  const posAttr = q.getAttribute('position');
  const normAttr = q.getAttribute('normal');
  const uvAttr = q.getAttribute('uv');
  if (!posAttr || !normAttr) return null;

  const n = posAttr.count;
  const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, size: number) => {
    const out = new Float32Array(n * size);
    for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
    return new THREE.Float32BufferAttribute(out, size);
  };
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', plain(posAttr, 3));
  geo.setAttribute('normal', plain(normAttr, 3));
  if (uvAttr) geo.setAttribute('uv', plain(uvAttr, 2));
  if (q.index) geo.setIndex(q.index.clone());
  geo.applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingBox();

  // Seat ground walkers so min.y === 0 (matches Possess.ts seat(tpl) exactly)
  if (geo.boundingBox && Math.abs(geo.boundingBox.min.y) > 1e-4) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
    geo.computeBoundingBox();
  }
  const meshBox = geo.boundingBox!.clone();
  const meshSize = new THREE.Vector3(), meshCenter = new THREE.Vector3();
  meshBox.getSize(meshSize);
  meshBox.getCenter(meshCenter);

  const sm = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
  if (sm.map) sm.map.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: sm.map ?? null,
    normalMap: sm.normalMap ?? null,
    roughnessMap: sm.roughnessMap ?? null,
    metalnessMap: sm.metalnessMap ?? null,
    emissiveMap: sm.emissiveMap ?? null,
    emissive: sm.emissiveMap ? new THREE.Color(0xffffff) : (sm.emissive?.clone() ?? new THREE.Color(0x000000)),
    emissiveIntensity: sm.emissiveMap ? 1.2 : (sm.emissiveIntensity ?? 1),
    roughness: sm.roughnessMap ? 1 : (sm.roughness ?? 0.65),
    metalness: sm.metalnessMap ? 1 : (sm.metalness ?? 0.1),
    side: sm.side,
    envMapIntensity: 0.85,
  });

  const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
  armature.rotation.y = Math.PI / 2; // M2M +Z forward -> game +X forward
  const refClip = bank.fullClips.get(refClipName);
  if (refClip) {
    const tmpMixer = new THREE.AnimationMixer(armature);
    tmpMixer.clipAction(refClip).play();
    tmpMixer.setTime(0);
    tmpMixer.stopAllAction();
  }
  armature.updateMatrixWorld(true);

  const skelBox = new THREE.Box3();
  const wp = new THREE.Vector3();
  for (const b of bones) {
    if (b.name === 'root') continue;
    b.getWorldPosition(wp);
    skelBox.expandByPoint(wp);
  }
  const skelSize = new THREE.Vector3(), skelCenter = new THREE.Vector3();
  skelBox.getSize(skelSize);
  skelBox.getCenter(skelCenter);

  // Uniform scale preserves exact Mesh2Motion bone proportions & rotation angles (zero shear)
  const s = Math.max(
    0.05,
    Math.min(
      meshSize.x / Math.max(0.1, skelSize.x),
      meshSize.y / Math.max(0.1, skelSize.y),
      meshSize.z / Math.max(0.1, skelSize.z),
    ) * 0.92,
  );
  const armScale = new THREE.Vector3(s, s, s);
  const armOffset = new THREE.Vector3(
    meshCenter.x - skelCenter.x * s,
    meshCenter.y - skelCenter.y * s,
    meshCenter.z - skelCenter.z * s,
  );
  armature.scale.copy(armScale);
  armature.position.copy(armOffset);
  armature.updateMatrixWorld(true);

  bindBugMeshToSkeleton(geo, bones, meshBox);
  const boneInverses = bones.map((b) => b.matrixWorld.clone().invert());

  let refMinY = Infinity;
  for (const b of bones) {
    if (b.name === 'root') continue;
    b.getWorldPosition(wp);
    if (wp.y < refMinY) refMinY = wp.y;
  }
  const boundsRadius = meshSize.length() * 0.65;
  geo.boundingSphere = new THREE.Sphere(meshCenter.clone(), boundsRadius);

  return { key, rig, geometry: geo, material: mat, armScale, armOffset, boneInverses, refMinY, boundsRadius };
}

function ensureBank(rig: BugRigKind): AnimBank | null {
  const ready = bankReady.get(rig);
  if (ready) return ready;
  if (!bankLoading.has(rig)) {
    bankLoading.add(rig);
    void loadBossAnimBank(rig).then((b) => {
      bankReady.set(rig, b);
    }).catch((err) => {
      bankLoading.delete(rig);
      console.warn('m2m bug bank', rig, err);
    });
  }
  return null;
}

function ensureTemplate(id: string, spec: BugRigSpec, bank: AnimBank): SkinnedBugTemplate | null {
  const ready = tplReady.get(id);
  if (ready) return ready;
  if (!tplPromises.has(id)) {
    const p = (async () => {
      const scP = solidScene(spec.solidKey);
      if (!scP) return null;
      const raw = await scP;
      const tpl = buildSkinnedBugTemplate(id, spec.rig, spec.refClip, raw, bank);
      if (tpl) tplReady.set(id, tpl);
      return tpl;
    })().catch((err) => {
      console.warn('m2m bug tpl', id, err);
      return null;
    });
    tplPromises.set(id, p);
  }
  return null;
}

/** Shared phase-bucketed rig: one AnimationMixer + Skeleton drives all bugs of a species in the same state/phase. */
interface SharedRigBucket {
  species: string;
  key: string;
  lower: string;
  upper: string;
  armature: THREE.Group;
  bones: THREE.Bone[];
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  refMinY: number;
  yOffset: number;
  usedThisFrame: boolean;
}

interface BugVisual {
  id: string;
  rig: BugRigKind;
  bones: number;
  mesh: THREE.SkinnedMesh;
  material: THREE.MeshStandardMaterial;
  bucketKey: string;
  lower: string;
  upper: string;
  yOffset: number;
  dist: number;
  lastSeenFrame: number;
  lastX: number;
  lastZ: number;
  speed: number;
  attackHold: number;
}

interface DyingBug {
  id: string;
  root: THREE.Group;
  material: THREE.MeshStandardMaterial;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  elapsed: number;
  duration: number;
}

export interface M2mBugDiag {
  loadedRigs: BugRigKind[];
  clipsByRig: Record<string, string[]>;
  activeCount: number;
  activeMixers: number;
  maxBugs: number;
  nearDist: number;
  dyingCount: number;
  activeBugs: {
    enemyId: string;
    rig: BugRigKind;
    bones: number;
    lower: string;
    upper: string;
    yOffset: number;
    dist: number;
  }[];
}

const IDENTITY = new THREE.Matrix4();
const TMP_WP = new THREE.Vector3();

export class M2mBugManager {
  private active = new Map<Enemy, BugVisual>();
  private pool = new Map<string, BugVisual[]>();
  private buckets = new Map<string, SharedRigBucket>();
  private dying: DyingBug[] = [];
  private frame = 0;
  private activeThisFrame = 0;
  private activeMixersLast = 0;
  private maxBugs: number;

  constructor(private scene: THREE.Scene, maxBugs = M2M_BUG_MAX) {
    this.maxBugs = maxBugs;
  }

  beginFrame(): void {
    this.frame++;
    this.activeThisFrame = 0;
    for (const b of this.buckets.values()) b.usedThisFrame = false;
  }

  private getOrCreateBucket(
    id: string,
    bucketKey: string,
    lower: string,
    upper: string,
    phaseFrac: number,
    tpl: SkinnedBugTemplate,
    bank: AnimBank,
  ): SharedRigBucket {
    const fullKey = id + ':' + bucketKey;
    let b = this.buckets.get(fullKey);
    if (b) return b;

    const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.copy(tpl.armScale);
    armature.position.copy(tpl.armOffset);
    armature.updateMatrixWorld(true);

    const skeleton = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
    const mixer = new THREE.AnimationMixer(armature);

    const lc = bank.lowerClips.get(lower);
    const uc = bank.upperClips.get(upper);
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
      species: id,
      key: bucketKey,
      lower,
      upper,
      armature,
      bones,
      skeleton,
      mixer,
      refMinY: tpl.refMinY,
      yOffset: 0,
      usedThisFrame: false,
    };
    this.buckets.set(fullKey, b);
    return b;
  }

  private acquireVisual(id: string, spec: BugRigSpec, tpl: SkinnedBugTemplate, bank: AnimBank, bucket: SharedRigBucket): BugVisual {
    const list = this.pool.get(id);
    if (list && list.length > 0) {
      const v = list.pop()!;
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
      id,
      rig: spec.rig,
      bones: bank.boneCount,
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

  /**
   * Try to render and animate a common bug with Mesh2Motion.
   * Returns true if handled here (caller skips instancing into enemySets); false to use fallback / far LOD.
   */
  updateBug(
    e: Enemy,
    pos: THREE.Vector3,
    quat: THREE.Quaternion,
    scale: THREE.Vector3,
    colorHex: number,
    attacking: boolean,
    camPos: THREE.Vector3,
    dt: number,
    paused: boolean,
  ): boolean {
    const id = e.data.id;
    const spec = BUG_RIG_SPECS[id];
    if (!spec || !m2mBugOn(id)) return false;

    const dx = pos.x - camPos.x, dz = pos.z - camPos.z;
    const d2 = dx * dx + dz * dz;
    if (d2 > M2M_BUG_NEAR * M2M_BUG_NEAR) return false;

    if (this.activeThisFrame >= this.maxBugs) return false;
    const existing = this.active.get(e);

    const bank = ensureBank(spec.rig);
    if (!bank) return false;
    const tpl = ensureTemplate(id, spec, bank);
    if (!tpl) return false;

    let v = existing;
    let speed = v ? v.speed : 0;
    if (v && !paused && dt > 1e-4) {
      const moved = Math.hypot(pos.x - v.lastX, pos.z - v.lastZ);
      const instV = Math.min(25, moved / dt);
      speed += (instV - speed) * Math.min(1, dt * 8);
      v.speed = speed;
      v.lastX = pos.x;
      v.lastZ = pos.z;
    }

    const attackHold = attacking ? 0.45 : (v ? Math.max(0, v.attackHold - (paused ? 0 : dt)) : 0);
    const wantLower = speed > 0.25 ? spec.moveClip : spec.idleClip;
    const wantUpper = attackHold > 0 ? spec.attackClip : wantLower;

    let bucketKey: string;
    let phaseFrac: number;
    if (wantLower === spec.moveClip) {
      if (attackHold > 0) {
        const slot = e.uid & 1;
        bucketKey = 'walk_atk_' + slot;
        phaseFrac = slot * 0.5;
      } else {
        const slot = e.uid & 3;
        bucketKey = 'walk_' + slot;
        phaseFrac = slot * 0.25;
      }
    } else {
      bucketKey = attackHold > 0 ? 'idle_atk_0' : 'idle_0';
      phaseFrac = 0;
    }

    const bucket = this.getOrCreateBucket(id, bucketKey, wantLower, wantUpper, phaseFrac, tpl, bank);
    bucket.usedThisFrame = true;

    if (!v) {
      v = this.acquireVisual(id, spec, tpl, bank, bucket);
      v.lastX = pos.x;
      v.lastZ = pos.z;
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

  private spawnDeath(v: BugVisual): void {
    const spec = BUG_RIG_SPECS[v.id];
    const bank = spec ? bankReady.get(spec.rig) : undefined;
    const tpl = tplReady.get(v.id);
    const deathClip = spec && bank ? bank.fullClips.get(spec.deathClip) : undefined;
    if (!spec || !bank || !tpl || !deathClip) return;

    const root = new THREE.Group();
    root.position.copy(v.mesh.position);
    root.quaternion.copy(v.mesh.quaternion);
    root.scale.copy(v.mesh.scale);

    const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.copy(tpl.armScale);
    armature.position.copy(tpl.armOffset);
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
      id: v.id,
      root,
      material,
      skeleton: skel,
      mixer,
      elapsed: 0,
      duration: Math.max(0.6, deathClip.duration) + 0.6,
    });
  }

  endFrame(dt: number, paused: boolean, hasCustomDeath: (id: string) => boolean): void {
    const step = paused ? 0 : Math.min(0.05, Math.max(0, dt));

    // Advance only shared buckets that actually had at least one visible bug this frame
    let activeMixers = 0;
    for (const b of this.buckets.values()) {
      if (!b.usedThisFrame) continue;
      activeMixers++;
      if (step > 0) b.mixer.update(step);
      b.armature.updateMatrixWorld(true);
      let minY = Infinity;
      for (const bone of b.bones) {
        if (bone.name === 'root') continue;
        bone.getWorldPosition(TMP_WP);
        if (TMP_WP.y < minY) minY = TMP_WP.y;
      }
      if (Number.isFinite(minY) && Number.isFinite(b.refMinY)) {
        b.yOffset = Math.max(-0.12, Math.min(0.12, b.refMinY - minY));
      }
    }
    this.activeMixersLast = activeMixers;

    // Release visuals not seen this frame; play M2M death clip only for species without t292 BugFalls3d
    for (const [e, v] of this.active) {
      if (v.lastSeenFrame === this.frame) continue;
      this.active.delete(e);
      if (!e.alive && !hasCustomDeath(v.id)) {
        this.spawnDeath(v);
      }
      v.mesh.visible = false;
      let list = this.pool.get(v.id);
      if (!list) { list = []; this.pool.set(v.id, list); }
      list.push(v);
    }

    // Advance dying bugs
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

  stats(): M2mBugDiag {
    const loadedRigs = Array.from(bankReady.keys());
    const clipsByRig: Record<string, string[]> = {};
    for (const [r, b] of bankReady) clipsByRig[r] = b.clipNames.slice();
    const activeBugs = Array.from(this.active.values()).map((v) => ({
      enemyId: v.id,
      rig: v.rig,
      bones: v.bones,
      lower: v.lower,
      upper: v.upper,
      yOffset: +v.yOffset.toFixed(4),
      dist: +v.dist.toFixed(2),
    }));
    return {
      loadedRigs,
      clipsByRig,
      activeCount: activeBugs.length,
      activeMixers: this.activeMixersLast,
      maxBugs: this.maxBugs,
      nearDist: M2M_BUG_NEAR,
      dyingCount: this.dying.length,
      activeBugs,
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
