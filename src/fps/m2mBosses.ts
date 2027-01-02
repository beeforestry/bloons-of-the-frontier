// Mesh2Motion (CC0) layered skeletal animation system for Wyverns, Dragons, and Bosses.
// Supported rigs (each lazy-loaded only when needed):
//   - dragon (59 bones): Cinderwyrm (boss_dragon) + all Wyverns / Dragonlings (WYRMS)
//   - kaiju  (31 bones): Zombie Dreadnought (boss_dreadnought)
//   - spider (54 bones): Heavy Scarab Walker (boss_scarab), Hive Leviathan (boss_leviathan), Bile Titan (bile_titan)
//   - bird   (32 bones): Hive Gargoyle (gargoyle)
// Each mesh is runtime-skinned onto its matching Mesh2Motion skeleton at reference idle/fly frame 0
// so meshes, PBR materials, and scale remain identical with zero bind-pose deformation.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import type { Enemy } from '../entities/Enemy';
import { solidScene } from './glbModels';

export type BossRigKind = 'dragon' | 'kaiju' | 'spider' | 'bird';

export interface BossRigSpec {
  rig: BossRigKind;
  solidKey: string;
  flies: boolean;
  refClip: string;
  idleClip: string;
  moveClip: string;
  glideClip?: string;
  attackClip: string;
  roarClip?: string;
  deathClip: string;
}

export const BOSS_RIG_SPECS: Record<string, BossRigSpec> = {
  boss_dreadnought: {
    rig: 'kaiju', solidKey: 'boss_dreadnought', flies: false,
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'attack', roarClip: 'roar', deathClip: 'death',
  },
  boss_scarab: {
    rig: 'spider', solidKey: 'boss_scarab', flies: false,
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'attack', roarClip: 'threat_display', deathClip: 'death',
  },
  boss_leviathan: {
    rig: 'spider', solidKey: 'boss_leviathan', flies: false,
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'threat_display', roarClip: 'attack', deathClip: 'death',
  },
  bile_titan: {
    rig: 'spider', solidKey: 'bug_titan', flies: false,
    refClip: 'idle', idleClip: 'idle', moveClip: 'walk', attackClip: 'bite', roarClip: 'attack', deathClip: 'death',
  },
  gargoyle: {
    rig: 'bird', solidKey: 'bug_gargoyle', flies: true,
    refClip: 'flap', idleClip: 'flap', moveClip: 'flap', glideClip: 'glide', attackClip: 'glide', deathClip: 'death',
  },
};

/** Per-creature allowlist: only these ids are drawn with their Mesh2Motion rig; the rest keep their previous animation.
 *  `?m2mboss=off` turns the whole group off, `?m2mboss=all` turns every rigged creature on (for before/after checks). */
// Cinderwyrm + the 3 wyverns are left out: the dragon-rig skinning crumpled their wings/bodies (see AUTOPILOT_LOG).
export const M2M_BOSS_ALLOW = new Set<string>(['boss_dreadnought', 'boss_scarab', 'boss_leviathan', 'bile_titan', 'gargoyle']);
const M2M_BOSS_Q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('m2mboss') : null;
export function m2mBossOn(id: string): boolean {
  if (M2M_BOSS_Q === 'off') return false;
  return M2M_BOSS_Q === 'all' || M2M_BOSS_ALLOW.has(id);
}
export function isM2mBoss(id: string): boolean {
  return id in BOSS_RIG_SPECS && m2mBossOn(id);
}

const RIG_URLS: Record<BossRigKind, string> = {
  dragon: 'assets/m2m/dragon_anims.glb',
  kaiju:  'assets/m2m/kaiju_anims.glb',
  spider: 'assets/m2m/spider_anims.glb',
  bird:   'assets/m2m/bird_anims.glb',
};

/** Upper-body / head / weapon bone predicates per rig for layered attack blending over locomotion. */
function isUpperBone(rig: BossRigKind, name: string): boolean {
  if (rig === 'dragon') return /^(spine_[234]|head|mouth_)/.test(name);
  if (rig === 'kaiju')  return /^(spine_|front_leg_|hand_|head|mouth)/.test(name);
  if (rig === 'spider') return /^(spine_2|head|teeth_|leg_a_)/.test(name);
  if (rig === 'bird')   return /^(spine_[23]|head|mouth_|wing_)/.test(name);
  return false;
}

function boneSide(name: string): -1 | 0 | 1 {
  if (/_[lL]$/.test(name)) return -1;
  if (/_[rR]$/.test(name)) return 1;
  return 0;
}

function isWingBone(name: string): boolean {
  return /^wing_|^shoulder_/.test(name);
}

interface BossAnimBank {
  rig: BossRigKind;
  templateRoot: THREE.Object3D;
  boneCount: number;
  lowerClips: Map<string, THREE.AnimationClip>;
  upperClips: Map<string, THREE.AnimationClip>;
  fullClips: Map<string, THREE.AnimationClip>;
  clipNames: string[];
}

interface SkinnedBossTemplate {
  key: string;
  rig: BossRigKind;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  armScale: THREE.Vector3;
  armOffset: THREE.Vector3;
  boneInverses: THREE.Matrix4[];
  refMinY: number;
  boundsRadius: number;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const bankPromises = new Map<BossRigKind, Promise<BossAnimBank>>();
const bankReady = new Map<BossRigKind, BossAnimBank>();
const tplPromises = new Map<string, Promise<SkinnedBossTemplate | null>>();
const tplReady = new Map<string, SkinnedBossTemplate>();

function filterClip(clip: THREE.AnimationClip, keep: (bone: string) => boolean, suffix: string): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const tr of clip.tracks) {
    const bone = tr.name.split('.')[0];
    if (keep(bone)) tracks.push(tr.clone());
  }
  return new THREE.AnimationClip(clip.name + suffix, clip.duration, tracks);
}

export function loadBossAnimBank(rig: BossRigKind): Promise<BossAnimBank> {
  let p = bankPromises.get(rig);
  if (!p) {
    p = loader.loadAsync(assetUrl(RIG_URLS[rig])).then((gltf) => {
      const root = gltf.scene.getObjectByName('Armature') ?? gltf.scene.children[0];
      if (!root) throw new Error(RIG_URLS[rig] + ' missing Armature');
      let boneCount = 0;
      root.traverse((o) => { if (o !== root && o.name) boneCount++; });
      const lowerClips = new Map<string, THREE.AnimationClip>();
      const upperClips = new Map<string, THREE.AnimationClip>();
      const fullClips = new Map<string, THREE.AnimationClip>();
      const clipNames: string[] = [];
      for (const c of gltf.animations) {
        clipNames.push(c.name);
        fullClips.set(c.name, c);
        lowerClips.set(c.name, filterClip(c, (b) => !isUpperBone(rig, b), ':lower'));
        upperClips.set(c.name, filterClip(c, (b) => isUpperBone(rig, b), ':upper'));
      }
      const bank: BossAnimBank = { rig, templateRoot: root, boneCount, lowerClips, upperClips, fullClips, clipNames };
      bankReady.set(rig, bank);
      return bank;
    });
    bankPromises.set(rig, p);
  }
  return p;
}

function cloneBoneHierarchy(src: THREE.Object3D): { armature: THREE.Group; bones: THREE.Bone[]; byName: Map<string, THREE.Bone> } {
  const bones: THREE.Bone[] = [];
  const byName = new Map<string, THREE.Bone>();
  const build = (o: THREE.Object3D, isRoot: boolean): THREE.Object3D => {
    const node = isRoot ? new THREE.Group() : new THREE.Bone();
    node.name = o.name;
    node.position.copy(o.position);
    node.quaternion.copy(o.quaternion);
    node.scale.copy(o.scale);
    if (!isRoot) {
      bones.push(node as THREE.Bone);
      byName.set(node.name, node as THREE.Bone);
    }
    for (const c of o.children) node.add(build(c, false));
    return node;
  };
  const armature = build(src, true) as THREE.Group;
  return { armature, bones, byName };
}

/**
 * Compute smooth, side-locked distance-weighted skinIndex + skinWeight attributes binding a static mesh
 * onto a posed Mesh2Motion skeleton fitted into the mesh's exact bounding box.
 */
function bindMeshToSkeleton(
  geo: THREE.BufferGeometry,
  bones: THREE.Bone[],
  rig: BossRigKind,
  meshBox: THREE.Box3,
): void {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const idxArr = new Uint16Array(n * 4);
  const wArr = new Float32Array(n * 4);

  const bPos = bones.map((b) => { const v = new THREE.Vector3(); b.getWorldPosition(v); return v; });
  const bSide = bones.map((b) => boneSide(b.name));
  const bWing = bones.map((b) => isWingBone(b.name));
  const bSkip = bones.map((b) => b.name === 'root');

  const size = new THREE.Vector3();
  meshBox.getSize(size);
  const maxDim = Math.max(size.x, size.y, size.z, 0.5);
  // Smooth continuous falloff based on maxDim so adjacent vertices never snap across bone boundaries
  const sigma = Math.max(0.24, maxDim * 0.22);
  const inv2s2 = 1 / (2 * sigma * sigma);
  const sideSpan = Math.max(0.15, size.z * 0.25);

  // Pick top 4 nearest eligible bones per vertex with soft continuous side & wing affinity
  const bestIdx = [0, 0, 0, 0];
  const bestD2 = [1e9, 1e9, 1e9, 1e9];

  for (let i = 0; i < n; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    bestD2[0] = bestD2[1] = bestD2[2] = bestD2[3] = 1e9;
    bestIdx[0] = bestIdx[1] = bestIdx[2] = bestIdx[3] = 1;
    // Continuous side factor in [-1, 1] (0 at centerline, smoothly ramps to +/-1 on outer limbs/wings)
    const sideT = Math.max(-1, Math.min(1, vz / sideSpan));

    for (let b = 0; b < bones.length; b++) {
      if (bSkip[b]) continue;
      const bp = bPos[b];
      const dx = vx - bp.x, dy = vy - bp.y, dz = vz - bp.z;
      let d2 = dx * dx + dy * dy + dz * dz;
      // Soft continuous cross-side penalty (zero discontinuity at centerline, strong separation on outer limbs/wings)
      if (bSide[b] !== 0 && sideT * bSide[b] < 0) {
        const pen = Math.abs(sideT) * size.z * 0.85;
        d2 += pen * pen;
      }
      // On flyers, gently discourage core torso vertices from grabbing outer wing tips without any hard seam
      if ((rig === 'dragon' || rig === 'bird') && bWing[b]) {
        const coreT = Math.max(0, 1 - Math.abs(vz) / Math.max(0.1, size.z * 0.22));
        if (coreT > 0) {
          const pen = coreT * size.z * 0.45;
          d2 += pen * pen;
        }
      }
      if (d2 < bestD2[3]) {
        let k = 3;
        while (k > 0 && d2 < bestD2[k - 1]) {
          bestD2[k] = bestD2[k - 1];
          bestIdx[k] = bestIdx[k - 1];
          k--;
        }
        bestD2[k] = d2;
        bestIdx[k] = b;
      }
    }

    const minD2 = bestD2[0];
    let sum = 0;
    const ws = [0, 0, 0, 0];
    for (let k = 0; k < 4; k++) {
      if (bestD2[k] >= 1e8) continue;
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

function buildSkinnedTemplate(
  key: string,
  rig: BossRigKind,
  refClipName: string,
  seatGround: boolean,
  rawScene: THREE.Group,
  bank: BossAnimBank,
): SkinnedBossTemplate | null {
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
  if (seatGround && geo.boundingBox && Math.abs(geo.boundingBox.min.y) > 1e-4) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
    geo.computeBoundingBox();
  }
  const meshBox = geo.boundingBox!.clone();
  const meshSize = new THREE.Vector3(), meshCenter = new THREE.Vector3();
  meshBox.getSize(meshSize);
  meshBox.getCenter(meshCenter);

  // Copy exact PBR material from solid/*.glb (identical look, standard hardware GPU skinning)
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

  // Pose Mesh2Motion skeleton at reference frame 0, then fit it uniformly/proportionally into meshBox!
  const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
  armature.rotation.y = Math.PI / 2; // M2M +Z forward -> game +X forward
  const refClip = bank.fullClips.get(refClipName);
  if (refClip) {
    const tmpMixer = new THREE.AnimationMixer(armature);
    const act = tmpMixer.clipAction(refClip);
    act.play();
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

  // Uniform scale preserves exact Mesh2Motion bone proportions & rotation angles (no shear!)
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

  // Compute bone weights & exact reference-pose boneInverses (zero deformation at frame 0!)
  bindMeshToSkeleton(geo, bones, rig, meshBox);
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

async function getBossTemplate(key: string, rig: BossRigKind, solidKey: string, refClip: string, seatGround: boolean): Promise<SkinnedBossTemplate | null> {
  const ready = tplReady.get(key);
  if (ready) return ready;
  let p = tplPromises.get(key);
  if (!p) {
    p = (async () => {
      const bank = await loadBossAnimBank(rig);
      const scP = solidScene(solidKey);
      if (!scP) return null;
      const raw = await scP;
      const tpl = buildSkinnedTemplate(key, rig, refClip, seatGround, raw, bank);
      if (tpl) tplReady.set(key, tpl);
      return tpl;
    })().catch((err) => { console.warn('m2m boss tpl', key, err); return null; });
    tplPromises.set(key, p);
  }
  return p;
}

// =============================================================================
// 1. M2mDragonRig: used by Dragons3d for Cinderwyrm (boss_dragon) & all Wyverns
// =============================================================================
export type DragonLoco = 'fly_flap' | 'fly_glide' | 'idle' | 'walk' | 'take_off' | 'land';
export type DragonUpper = DragonLoco | 'fire_breath' | 'roar' | 'attack';

export class M2mDragonRig {
  readonly root = new THREE.Group();
  private flyGroup = new THREE.Group();
  private standGroup = new THREE.Group();
  private flyMixer: THREE.AnimationMixer;
  private standMixer: THREE.AnimationMixer | null = null;
  private flyLower = new Map<string, THREE.AnimationAction>();
  private flyUpper = new Map<string, THREE.AnimationAction>();
  private flyDeath: THREE.AnimationAction | null = null;
  private standLower = new Map<string, THREE.AnimationAction>();
  private standUpper = new Map<string, THREE.AnimationAction>();
  private standDeath: THREE.AnimationAction | null = null;
  private curLower: DragonLoco = 'fly_flap';
  private curUpper: DragonUpper = 'fly_flap';
  private landed = false;
  private dead = false;
  private mats: THREE.MeshStandardMaterial[] = [];
  private baseCol = new THREE.Color(0xffffff);
  readonly boneCount: number;

  constructor(
    bank: BossAnimBank,
    flyTpl: SkinnedBossTemplate,
    standTpl: SkinnedBossTemplate | null,
    tintHex?: number,
  ) {
    this.boneCount = bank.boneCount;
    if (tintHex != null) this.baseCol.setHex(tintHex);

    const buildOne = (tpl: SkinnedBossTemplate, grp: THREE.Group) => {
      const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
      armature.rotation.y = Math.PI / 2;
      armature.scale.copy(tpl.armScale);
      armature.position.copy(tpl.armOffset);
      grp.add(armature);
      const mat = tpl.material.clone();
      mat.color.copy(this.baseCol);
      this.mats.push(mat);
      const mesh = new THREE.SkinnedMesh(tpl.geometry, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.frustumCulled = true;
      const skel = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
      mesh.bind(skel, new THREE.Matrix4());
      grp.add(mesh);
      const mixer = new THREE.AnimationMixer(armature);
      const lower = new Map<string, THREE.AnimationAction>();
      const upper = new Map<string, THREE.AnimationAction>();
      for (const name of ['fly_flap', 'fly_glide', 'idle', 'walk', 'take_off', 'land']) {
        const lc = bank.lowerClips.get(name);
        if (lc) lower.set(name, mixer.clipAction(lc));
        const uc = bank.upperClips.get(name);
        if (uc) upper.set(name, mixer.clipAction(uc));
      }
      for (const name of ['fire_breath', 'roar', 'attack']) {
        const uc = bank.upperClips.get(name);
        if (uc) upper.set(name, mixer.clipAction(uc));
      }
      const dc = bank.fullClips.get('death');
      const death = dc ? mixer.clipAction(dc) : null;
      return { mixer, lower, upper, death };
    };

    const f = buildOne(flyTpl, this.flyGroup);
    this.flyMixer = f.mixer; this.flyLower = f.lower; this.flyUpper = f.upper; this.flyDeath = f.death;
    this.flyLower.get('fly_flap')?.play();
    this.flyUpper.get('fly_flap')?.play();
    this.root.add(this.flyGroup);

    if (standTpl) {
      const s = buildOne(standTpl, this.standGroup);
      this.standMixer = s.mixer; this.standLower = s.lower; this.standUpper = s.upper; this.standDeath = s.death;
      this.standLower.get('idle')?.play();
      this.standUpper.get('idle')?.play();
      this.standGroup.visible = false;
      this.root.add(this.standGroup);
    }
  }

  get state(): { lower: DragonLoco; upper: DragonUpper; dead: boolean; landed: boolean } {
    return { lower: this.curLower, upper: this.curUpper, dead: this.dead, landed: this.landed };
  }

  setTint(hex: number | null): void {
    for (const m of this.mats) {
      if (hex == null) m.color.copy(this.baseCol);
      else m.color.copy(this.baseCol).lerp(new THREE.Color(hex), 0.45);
    }
  }

  update(dt: number, landed: boolean, lower: DragonLoco, upper: DragonUpper, dead: boolean): void {
    const useStand = landed && !!this.standMixer;
    this.landed = useStand;
    this.flyGroup.visible = !useStand;
    if (this.standMixer) this.standGroup.visible = useStand;

    const mixer = useStand ? this.standMixer! : this.flyMixer;
    const lMap = useStand ? this.standLower : this.flyLower;
    const uMap = useStand ? this.standUpper : this.flyUpper;
    const dAct = useStand ? this.standDeath : this.flyDeath;

    if (dead && !this.dead) {
      this.dead = true;
      for (const a of lMap.values()) a.fadeOut(0.15);
      for (const a of uMap.values()) a.fadeOut(0.15);
      if (dAct) {
        dAct.reset().setEffectiveWeight(1).setLoop(THREE.LoopOnce, 1);
        dAct.clampWhenFinished = true;
        dAct.fadeIn(0.15).play();
      }
    } else if (!dead) {
      if (this.dead) {
        this.dead = false;
        dAct?.stop();
        lMap.get(lower)?.reset().setEffectiveWeight(1).play();
        uMap.get(upper)?.reset().setEffectiveWeight(1).play();
        this.curLower = lower;
        this.curUpper = upper;
      } else {
        if (lower !== this.curLower) {
          const prev = lMap.get(this.curLower);
          const next = lMap.get(lower);
          if (next) {
            next.reset().setEffectiveWeight(1).play();
            if (prev && prev !== next) prev.crossFadeTo(next, 0.22, false);
          }
          this.curLower = lower;
        }
        if (upper !== this.curUpper) {
          const prev = uMap.get(this.curUpper);
          const next = uMap.get(upper);
          if (next) {
            next.reset().setEffectiveWeight(1).play();
            if (prev && prev !== next) prev.crossFadeTo(next, 0.14, false);
          }
          this.curUpper = upper;
        }
      }
    }

    if (dt > 0) mixer.update(Math.min(0.05, dt));
  }

  dispose(): void {
    this.root.removeFromParent();
    for (const m of this.mats) m.dispose();
  }
}

let dragonPreloadStarted = false;
export function requestM2mDragonRig(forStand: boolean, tintHex?: number, id = 'wyrm'): M2mDragonRig | null {
  if (!m2mBossOn(forStand ? 'boss_dragon' : id)) return null;
  if (!dragonPreloadStarted) {
    dragonPreloadStarted = true;
    void loadBossAnimBank('dragon').catch((e) => console.warn('m2m dragon bank', e));
    void getBossTemplate('dragon_fly', 'dragon', 'boss_dragon_fly', 'fly_flap', false);
    void getBossTemplate('dragon_stand', 'dragon', 'boss_dragon_stand', 'idle', true);
  }
  const bank = bankReady.get('dragon');
  const flyTpl = tplReady.get('dragon_fly');
  if (!bank || !flyTpl) return null;
  const standTpl = forStand ? (tplReady.get('dragon_stand') ?? null) : null;
  return new M2mDragonRig(bank, flyTpl, standTpl, tintHex);
}

// =============================================================================
// 2. M2mBossManager: manages Dreadnought, Scarab, Leviathan, Bile Titan, Gargoyle
// =============================================================================
const M2M_BOSS_NEAR = 95; // metres; beyond this, fall back to Possess.ts @lo far LOD

interface BossInstance {
  enemyId: string;
  spec: BossRigSpec;
  root: THREE.Group;
  armature: THREE.Group;
  mesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  lowerActions: Map<string, THREE.AnimationAction>;
  upperActions: Map<string, THREE.AnimationAction>;
  deathAction: THREE.AnimationAction | null;
  curLower: string;
  curUpper: string;
  dead: boolean;
  deathT: number;
  lastSeenFrame: number;
  lastX: number;
  lastZ: number;
  speed: number;
  groundY: number;
  attackHold: number;
}

export interface M2mBossDiag {
  loadedRigs: BossRigKind[];
  clipsByRig: Record<string, string[]>;
  activeBosses: {
    enemyId: string;
    rig: BossRigKind;
    bones: number;
    lower: string;
    upper: string;
    dead: boolean;
    yOffset: number;
  }[];
  dyingCount: number;
}

export class M2mBossManager {
  private active = new Map<Enemy, BossInstance>();
  private dying: BossInstance[] = [];
  private frame = 0;

  constructor(private scene: THREE.Scene) {}

  beginFrame(): void {
    this.frame++;
  }

  /**
   * Try to render and animate a boss using its Mesh2Motion rig.
   * Returns true if handled here (caller hides the fallback bossModel); false to use fallback / far LOD.
   */
  /** t303: lean of the next body, rad */ tiltX = 0; tiltZ = 0;
  updateBoss(
    e: Enemy,
    wx: number,
    wy: number,
    wz: number,
    yaw: number,
    scale: number,
    attacking: boolean,
    roaring: boolean,
    gliding: boolean,
    camPos: THREE.Vector3,
    dt: number,
    paused: boolean,
  ): boolean {
    const id = e.data.id;
    const spec = BOSS_RIG_SPECS[id];
    if (!spec) return false;

    // Far-distance LOD: beyond M2M_BOSS_NEAR, let Possess.ts bossLod show the light far mesh
    const dx = wx - camPos.x, dz = wz - camPos.z;
    if (dx * dx + dz * dz > M2M_BOSS_NEAR * M2M_BOSS_NEAR) return false;

    // Trigger lazy-load of this boss's Mesh2Motion animation bank & skinned template
    let bank = bankReady.get(spec.rig);
    if (!bank) {
      void loadBossAnimBank(spec.rig);
      return false;
    }
    const tpl = tplReady.get(id);
    if (!tpl) {
      void getBossTemplate(id, spec.rig, spec.solidKey, spec.refClip, !spec.flies);
      return false;
    }

    let inst = this.active.get(e);
    if (!inst) {
      inst = this.createInstance(id, spec, tpl, bank);
      inst.lastX = wx; inst.lastZ = wz;
      this.active.set(e, inst);
    }

    inst.lastSeenFrame = this.frame;
    inst.groundY = wy;
    inst.root.visible = true;
    inst.root.position.set(wx, wy, wz);
    inst.root.rotation.set(this.tiltX, -yaw, this.tiltZ, 'YXZ'); // t303: it rocks when it is hit
    inst.root.scale.setScalar(scale);

    // Estimate ground speed (m/s)
    if (!paused && dt > 1e-4) {
      const dist = Math.hypot(wx - inst.lastX, wz - inst.lastZ);
      const v = Math.min(25, dist / dt);
      inst.speed += (v - inst.speed) * Math.min(1, dt * 6);
      inst.lastX = wx; inst.lastZ = wz;
    }

    // Choose lower-body locomotion clip
    let wantLower = spec.idleClip;
    if (spec.flies) {
      wantLower = gliding && spec.glideClip ? spec.glideClip : spec.moveClip;
    } else if (inst.speed > 0.25) {
      wantLower = spec.moveClip;
    }

    if (wantLower !== inst.curLower) {
      const prev = inst.lowerActions.get(inst.curLower);
      const next = inst.lowerActions.get(wantLower);
      if (next) {
        next.reset().setEffectiveWeight(1).play();
        if (prev && prev !== next) prev.crossFadeTo(next, 0.22, false);
      }
      inst.curLower = wantLower;
    }

    if (attacking || roaring) inst.attackHold = 0.45;
    else if (!paused) inst.attackHold = Math.max(0, inst.attackHold - dt);

    const wantUpper = inst.attackHold > 0
      ? (roaring && spec.roarClip ? spec.roarClip : spec.attackClip)
      : wantLower;

    if (wantUpper !== inst.curUpper) {
      const prev = inst.upperActions.get(inst.curUpper);
      const next = inst.upperActions.get(wantUpper);
      if (next) {
        next.reset().setEffectiveWeight(1).play();
        if (prev && prev !== next) prev.crossFadeTo(next, 0.14, false);
      }
      inst.curUpper = wantUpper;
    }

    if (!paused && dt > 0) {
      inst.mixer.update(Math.min(0.05, dt));
    }
    return true;
  }

  endFrame(dt: number, paused: boolean): void {
    for (const [e, inst] of this.active) {
      if (inst.lastSeenFrame === this.frame) continue;
      this.active.delete(e);
      if (!e.alive && inst.deathAction) {
        inst.dead = true;
        inst.deathT = 0;
        for (const a of inst.lowerActions.values()) a.fadeOut(0.15);
        for (const a of inst.upperActions.values()) a.fadeOut(0.15);
        inst.deathAction.reset().setEffectiveWeight(1).setLoop(THREE.LoopOnce, 1);
        inst.deathAction.clampWhenFinished = true;
        inst.deathAction.fadeIn(0.15).play();
        this.dying.push(inst);
      } else {
        this.scene.remove(inst.root);
      }
    }

    for (let i = this.dying.length - 1; i >= 0; i--) {
      const inst = this.dying[i];
      if (!paused && dt > 0) {
        inst.deathT += dt;
        inst.mixer.update(Math.min(0.05, dt));
      }
      if (inst.deathT > 4.5) {
        this.dying.splice(i, 1);
        this.scene.remove(inst.root);
      }
    }
  }

  private createInstance(enemyId: string, spec: BossRigSpec, tpl: SkinnedBossTemplate, bank: BossAnimBank): BossInstance {
    const root = new THREE.Group();
    root.name = 'm2m_boss_' + enemyId;
    const { armature, bones } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.copy(tpl.armScale);
    armature.position.copy(tpl.armOffset);
    root.add(armature);

    const mesh = new THREE.SkinnedMesh(tpl.geometry, tpl.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    const skeleton = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh);

    const mixer = new THREE.AnimationMixer(armature);
    const lowerActions = new Map<string, THREE.AnimationAction>();
    const upperActions = new Map<string, THREE.AnimationAction>();
    for (const name of bank.clipNames) {
      const lc = bank.lowerClips.get(name);
      if (lc) lowerActions.set(name, mixer.clipAction(lc));
      const uc = bank.upperClips.get(name);
      if (uc) upperActions.set(name, mixer.clipAction(uc));
    }
    const dc = bank.fullClips.get(spec.deathClip);
    const deathAction = dc ? mixer.clipAction(dc) : null;

    lowerActions.get(spec.idleClip)?.play();
    upperActions.get(spec.idleClip)?.play();
    this.scene.add(root);

    return {
      enemyId, spec, root, armature, mesh, skeleton, mixer,
      lowerActions, upperActions, deathAction,
      curLower: spec.idleClip, curUpper: spec.idleClip,
      dead: false, deathT: 0, lastSeenFrame: this.frame,
      lastX: 0, lastZ: 0, speed: 0, groundY: 0, attackHold: 0,
    };
  }

  stats(extraDragons?: M2mBossDiag['activeBosses']): M2mBossDiag {
    const loadedRigs = [...bankReady.keys()];
    const clipsByRig: Record<string, string[]> = {};
    for (const [k, b] of bankReady) clipsByRig[k] = [...b.clipNames];
    const activeBosses: M2mBossDiag['activeBosses'] = [...(extraDragons ?? [])];
    for (const inst of this.active.values()) {
      activeBosses.push({
        enemyId: inst.enemyId,
        rig: inst.spec.rig,
        bones: inst.skeleton.bones.length,
        lower: inst.curLower,
        upper: inst.curUpper,
        dead: inst.dead,
        yOffset: +(inst.root.position.y - inst.groundY).toFixed(3),
      });
    }
    for (const inst of this.dying) {
      activeBosses.push({
        enemyId: inst.enemyId,
        rig: inst.spec.rig,
        bones: inst.skeleton.bones.length,
        lower: inst.curLower,
        upper: inst.curUpper,
        dead: true,
        yOffset: +(inst.root.position.y - inst.groundY).toFixed(3),
      });
    }
    return { loadedRigs, clipsByRig, activeBosses, dyingCount: this.dying.length };
  }

  dispose(): void {
    for (const inst of this.active.values()) this.scene.remove(inst.root);
    for (const inst of this.dying) this.scene.remove(inst.root);
    this.active.clear();
    this.dying.length = 0;
  }
}
