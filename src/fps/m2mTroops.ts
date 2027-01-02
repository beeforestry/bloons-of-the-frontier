// Mesh2Motion (CC0) layered skeletal animation system for human troops.
// Lower body (pelvis + legs) plays Mesh2Motion locomotion (idle / walk / run);
// upper body (spine, head, arms) layers troop-specific attack / fire / aim clips
// with smooth crossfades, and full-body death clips play when a troop falls.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import type { Unit } from '../entities/Unit';
import type { TrooperRig } from './trooper3d';
import { loadTrooperRawScene } from './glbModels';
import { spartanShield } from './troops3d';

export type M2mStyle = 'rifle' | 'melee' | 'bow' | 'worker';
export type M2mLocoState = 'idle' | 'walk' | 'run';
export type M2mUpperState = M2mLocoState | 'attack';

/** Human troop unit IDs supported by the Mesh2Motion human rig. */
export const HUMAN_TROOP_STYLES: Record<string, M2mStyle> = {
  marine: 'rifle',
  odst: 'rifle',
  spartan: 'rifle',
  antitank: 'rifle',
  line_watch: 'rifle',
  paladin: 'melee',
  ranger: 'bow',
  farmhand: 'worker',
};

/** `?m2mtroops=off` draws every human troop with its previous animation (before/after checks). */
const M2M_TROOPS_OFF = typeof location !== 'undefined' && new URLSearchParams(location.search).get('m2mtroops') === 'off';
export function humanTroopStyle(unitId: string): M2mStyle | null {
  if (M2M_TROOPS_OFF) return null;
  return HUMAN_TROOP_STYLES[unitId] ?? null;
}

const LOWER_BONES = new Set([
  'root', 'pelvis',
  'thigh_l', 'calf_l', 'foot_l', 'ball_l',
  'thigh_r', 'calf_r', 'foot_r', 'ball_r',
]);

const UPPER_BONES = new Set([
  'spine_01', 'spine_02', 'spine_03', 'neck_01', 'head',
  'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l',
  'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r',
]);

const M2M_HIP_Y = 0.932; // world hip height of Mesh2Motion human Armature
const M2M_NEAR_M = 40;   // switch to @lo instanced LOD beyond this distance (m)
const MAX_ACTIVE_SKINNED = 48;

interface StyleClips {
  idle: string;
  walk: string;
  run: string;
  attack: string;
}

export const STYLE_CLIPS: Record<M2mStyle, StyleClips> = {
  rifle:  { idle: 'rifle_idle', walk: 'rifle_walk', run: 'rifle_run', attack: 'rifle_fire' },
  melee:  { idle: 'idle_sword', walk: 'walk',       run: 'run',       attack: 'sword_attack' },
  bow:    { idle: 'idle_a',     walk: 'walk',       run: 'run',       attack: 'bow_release' },
  worker: { idle: 'idle_a',     walk: 'walk',       run: 'run',       attack: 'work_action' },
};

export interface M2mAnimBank {
  templateRoot: THREE.Object3D;
  boneNames: string[];
  lowerClips: Map<string, THREE.AnimationClip>;
  upperClips: Map<string, THREE.AnimationClip>;
  fullClips: Map<string, THREE.AnimationClip>;
  clipNames: string[];
}

export interface TroopTemplate {
  glbKey: string;
  style: M2mStyle;
  geometry: THREE.BufferGeometry;
  material: THREE.MeshStandardMaterial;
  hipScale: number;
  boneInverses: THREE.Matrix4[];
  refMinFootY: number;
  hasShield: boolean;
}

interface TroopRigInstance {
  glbKey: string;
  style: M2mStyle;
  root: THREE.Group;
  armature: THREE.Object3D;
  mesh: THREE.SkinnedMesh;
  skeleton: THREE.Skeleton;
  mixer: THREE.AnimationMixer;
  lowerActions: Map<M2mLocoState, THREE.AnimationAction>;
  upperActions: Map<M2mUpperState, THREE.AnimationAction>;
  deathActions: THREE.AnimationAction[];
  curLower: M2mLocoState;
  curUpper: M2mUpperState;
  dead: boolean;
  deathT: number;
  footL: THREE.Bone | null;
  footR: THREE.Bone | null;
  refMinFootY: number;
  lastSeenFrame: number;
  unitId: string;
  groundY: number;
  attackHold: number;
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
let bankPromise: Promise<M2mAnimBank> | null = null;
let bankReady: M2mAnimBank | null = null;
const templateCache = new Map<string, Promise<TroopTemplate | null>>();
const templateReady = new Map<string, TroopTemplate>();
export function getReadyHumanBank(): M2mAnimBank | null { return bankReady; }
export function getReadyTroopTemplate(glbKey: string): TroopTemplate | undefined { return templateReady.get(glbKey); }

function filterClip(clip: THREE.AnimationClip, allowed: Set<string>, suffix: string): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const tr of clip.tracks) {
    const bone = tr.name.split('.')[0];
    if (allowed.has(bone)) tracks.push(tr.clone());
  }
  return new THREE.AnimationClip(clip.name + suffix, clip.duration, tracks);
}

/** Lazily load the shared 227 KB Mesh2Motion human animation bundle once. */
export function loadM2mHumanAnims(): Promise<M2mAnimBank> {
  if (!bankPromise) {
    bankPromise = loader.loadAsync(assetUrl('assets/m2m/human_anims.glb')).then((gltf) => {
      const root = gltf.scene.getObjectByName('Armature') ?? gltf.scene.children[0];
      if (!root) throw new Error('human_anims.glb missing Armature');
      const boneNames: string[] = [];
      root.traverse((o) => { if (o !== root && o.name) boneNames.push(o.name); });
      const lowerClips = new Map<string, THREE.AnimationClip>();
      const upperClips = new Map<string, THREE.AnimationClip>();
      const fullClips = new Map<string, THREE.AnimationClip>();
      const clipNames: string[] = [];
      for (const c of gltf.animations) {
        clipNames.push(c.name);
        fullClips.set(c.name, c);
        lowerClips.set(c.name, filterClip(c, LOWER_BONES, ':lower'));
        upperClips.set(c.name, filterClip(c, UPPER_BONES, ':upper'));
      }
      const bank: M2mAnimBank = { templateRoot: root, boneNames, lowerClips, upperClips, fullClips, clipNames };
      bankReady = bank;
      return bank;
    });
  }
  return bankPromise;
}

/** Clone the Mesh2Motion node tree as real THREE.Bone objects so THREE.Skeleton binds natively. */
export function cloneBoneHierarchy(src: THREE.Object3D): { armature: THREE.Group; bones: THREE.Bone[]; byName: Map<string, THREE.Bone> } {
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

function clamp01(x: number): number { return x < 0 ? 0 : x > 1 ? 1 : x; }

/** Build skinIndex + skinWeight attributes mapping each vertex of a solid/*.glb troop onto the 23-bone Mesh2Motion skeleton. */
function computeSkinWeights(
  geo: THREE.BufferGeometry,
  ask: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  rig: TrooperRig,
  style: M2mStyle,
  boneIndex: Map<string, number>,
): void {
  const pos = geo.getAttribute('position');
  const n = pos.count;
  const idxArr = new Uint16Array(n * 4);
  const wArr = new Float32Array(n * 4);

  const bi = (name: string) => boneIndex.get(name) ?? 0;
  const iPelvis = bi('pelvis'), iSp1 = bi('spine_01'), iSp2 = bi('spine_02'), iSp3 = bi('spine_03');
  const iNeck = bi('neck_01'), iHead = bi('head');
  const iThL = bi('thigh_l'), iCaL = bi('calf_l'), iFtL = bi('foot_l'), iBaL = bi('ball_l');
  const iThR = bi('thigh_r'), iCaR = bi('calf_r'), iFtR = bi('foot_r'), iBaR = bi('ball_r');
  const iUaL = bi('upperarm_l'), iLaL = bi('lowerarm_l'), iHaL = bi('hand_l');
  const iUaR = bi('upperarm_r'), iLaR = bi('lowerarm_r'), iHaR = bi('hand_r');

  const hipY = (rig.H[0][1] + rig.H[1][1]) * 0.5;
  const eyeY = rig.eye ? rig.eye[1] : hipY * 1.75;
  const torsoH = Math.max(0.35, eyeY - hipY);
  const ankleXR = rig.A[0][0], ankleXL = rig.A[1][0];

  const set4 = (v: number, b0: number, w0: number, b1 = 0, w1 = 0, b2 = 0, w2 = 0, b3 = 0, w3 = 0) => {
    const s = w0 + w1 + w2 + w3;
    const inv = s > 1e-5 ? 1 / s : 1;
    const o = v * 4;
    idxArr[o] = b0; idxArr[o + 1] = b1; idxArr[o + 2] = b2; idxArr[o + 3] = b3;
    wArr[o] = s > 1e-5 ? w0 * inv : 1; wArr[o + 1] = w1 * inv; wArr[o + 2] = w2 * inv; wArr[o + 3] = w3 * inv;
  };

  for (let i = 0; i < n; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const skx = ask.getX(i), sky = ask.getY(i), skz = ask.getZ(i), skw = ask.getW(i);
    const aw = Math.abs(skw);

    if (aw > 0.5 && aw < 1.5) {
      // Leg vertex: right (+z) when skw > 0, left (-z) when skw < 0
      const right = skw > 0;
      const iTh = right ? iThR : iThL;
      const iCa = right ? iCaR : iCaL;
      const iFt = right ? iFtR : iFtL;
      const iBa = right ? iBaR : iBaL;
      const wTh = Math.max(0, skx);
      const wCa = Math.max(0, sky);
      const wFtRaw = Math.max(0, skz);
      const wPel = Math.max(0, 1 - wTh - wCa - wFtRaw);
      const ax = right ? ankleXR : ankleXL;
      if (wFtRaw > 0.1 && x > ax + 0.06) {
        set4(i, iTh, wTh, iCa, wCa, iFt, wFtRaw * 0.6, iBa, wFtRaw * 0.4);
      } else {
        set4(i, iPelvis, wPel, iTh, wTh, iCa, wCa, iFt, wFtRaw);
      }
      continue;
    }

    if (aw > 1.5) {
      // Explicit arm vertex
      const right = skw > 0;
      const wU = Math.max(0, skx), wL = Math.max(0, sky);
      const wS = Math.max(0, 1 - wU - wL);
      set4(i, iSp3, wS, right ? iUaR : iUaL, wU, right ? iLaR : iLaL, wL * 0.7, right ? iHaR : iHaL, wL * 0.3);
      continue;
    }

    // Torso, head, and weapon/arm vertices
    const u = clamp01((y - hipY) / torsoH);
    // For melee/bow/worker troops, blend side-extended arms smoothly to upperarm/lowerarm so swings articulate cleanly
    if (style !== 'rifle' && u >= 0.32 && u <= 0.84 && Math.abs(z) > 0.22) {
      const right = z > 0;
      const armT = clamp01((Math.abs(z) - 0.22) / 0.22);
      const foreT = clamp01((Math.abs(z) - 0.34) / 0.20 + (x > 0.15 ? 0.3 : 0));
      const wArm = armT * 0.75;
      set4(
        i,
        iSp3, 1 - wArm,
        right ? iUaR : iUaL, wArm * (1 - foreT * 0.6),
        right ? iLaR : iLaL, wArm * foreT * 0.45,
        right ? iHaR : iHaL, wArm * foreT * 0.15,
      );
      continue;
    }

    if (u < 0.15) {
      const t = u / 0.15;
      set4(i, iPelvis, 1 - t, iSp1, t);
    } else if (u < 0.40) {
      const t = (u - 0.15) / 0.25;
      set4(i, iSp1, 1 - t, iSp2, t);
    } else if (u < 0.72) {
      const t = (u - 0.40) / 0.32;
      set4(i, iSp2, 1 - t, iSp3, t);
    } else if (u < 0.88) {
      const t = (u - 0.72) / 0.16;
      set4(i, iSp3, 1 - t, iNeck, t);
    } else {
      const t = (u - 0.88) / 0.12;
      set4(i, iNeck, 1 - t, iHead, t);
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idxArr, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wArr, 4));
}

export async function loadTroopTemplate(glbKey: string, style: M2mStyle, bank: M2mAnimBank): Promise<TroopTemplate | null> {
  const existing = templateReady.get(glbKey);
  if (existing) return existing;
  let p = templateCache.get(glbKey);
  if (!p) {
    p = (async () => {
      const rawP = loadTrooperRawScene(glbKey);
      if (!rawP) return null;
      const scene = await rawP;
      scene.updateMatrixWorld(true);
      let near: THREE.Mesh | null = null;
      let fallback: THREE.Mesh | null = null;
      let rig: TrooperRig | null = null;
      scene.traverse((o) => {
        if (o.userData?.rig && !rig) rig = o.userData.rig as TrooperRig;
        const m = o as THREE.Mesh;
        if (m.isMesh) {
          if (!fallback) fallback = m;
          if (!m.name.startsWith('lo') && !m.parent?.name.startsWith('lo')) near = m;
        }
      });
      if (!near) near = fallback;
      if (!near || !rig) return null;
      const src = near as THREE.Mesh;
      const r = rig as TrooperRig;
      const q = src.geometry;
      const ask = q.getAttribute('_ask');
      if (!ask) return null;

      const n = q.getAttribute('position').count;
      const plain = (name: string, size: number) => {
        const a = q.getAttribute(name);
        const out = new Float32Array(n * size);
        for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k);
        return new THREE.Float32BufferAttribute(out, size);
      };
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', plain('position', 3));
      geo.setAttribute('normal', plain('normal', 3));
      geo.setAttribute('uv', plain('uv', 2));
      if (q.index) geo.setIndex(q.index.clone());
      geo.applyMatrix4(src.matrixWorld);

      // Copy exact PBR material from solid/*.glb (identical look, standard Three.js skinning)
      const sm = src.material as THREE.MeshStandardMaterial;
      if (sm.map) sm.map.anisotropy = 4;
      const mat = new THREE.MeshStandardMaterial({
        map: sm.map ?? null,
        normalMap: sm.normalMap ?? null,
        roughnessMap: sm.roughnessMap ?? null,
        metalnessMap: sm.metalnessMap ?? null,
        emissiveMap: sm.emissiveMap ?? null,
        emissive: sm.emissiveMap ? new THREE.Color(0xffffff) : (sm.emissive?.clone() ?? new THREE.Color(0x000000)),
        emissiveIntensity: sm.emissiveMap ? 1.4 : (sm.emissiveIntensity ?? 1),
        roughness: sm.roughnessMap ? 1 : (sm.roughness ?? 0.6),
        metalness: sm.metalnessMap ? 1 : (sm.metalness ?? 0.1),
        side: sm.side,
        envMapIntensity: 0.85,
      });

      // Pose a temporary skeleton at frame 0 of this style's idle clip so boneInverses match the troop's sculpted bind pose!
      const hipY = (r.H[0][1] + r.H[1][1]) * 0.5;
      const hipScale = hipY / M2M_HIP_Y;
      const { armature, bones, byName } = cloneBoneHierarchy(bank.templateRoot);
      armature.rotation.y = Math.PI / 2; // M2M +Z forward -> troop +X forward
      armature.scale.setScalar(hipScale);

      const boneIndex = new Map<string, number>();
      bones.forEach((b, i) => boneIndex.set(b.name, i));
      computeSkinWeights(geo, ask, r, style, boneIndex);
      geo.computeBoundingBox();
      geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, hipY, 0), Math.max(1.5, hipY * 1.6));

      const refClipName = STYLE_CLIPS[style].idle;
      const refClip = bank.fullClips.get(refClipName);
      if (refClip) {
        const tmpMixer = new THREE.AnimationMixer(armature);
        const act = tmpMixer.clipAction(refClip);
        act.play();
        tmpMixer.setTime(0);
        tmpMixer.stopAllAction();
      }
      armature.updateMatrixWorld(true);
      const boneInverses = bones.map((b) => b.matrixWorld.clone().invert());
      const wp = new THREE.Vector3();
      const fL = byName.get('foot_l'), fR = byName.get('foot_r');
      let refMinFootY = 0.09 * hipScale;
      if (fL && fR) {
        fL.getWorldPosition(wp); const yL = wp.y;
        fR.getWorldPosition(wp); const yR = wp.y;
        refMinFootY = Math.min(yL, yR);
      }

      const tpl: TroopTemplate = {
        glbKey, style, geometry: geo, material: mat, hipScale, boneInverses, refMinFootY,
        hasShield: glbKey === 'unit_spartan_1',
      };
      templateReady.set(glbKey, tpl);
      return tpl;
    })().catch((err) => { console.warn('m2m template', glbKey, err); return null; });
    templateCache.set(glbKey, p);
  }
  return p;
}

export interface M2mTroopDiag {
  ready: boolean;
  clips: string[];
  activeCount: number;
  dyingCount: number;
  troops: {
    unitId: string;
    glbKey: string;
    bones: number;
    lower: M2mLocoState;
    upper: M2mUpperState;
    dead: boolean;
    yOffset: number;
  }[];
}

/** Manages pooled Mesh2Motion-animated SkinnedMesh instances for nearby human troops. */
export class M2mTroopManager {
  private active = new Map<Unit, TroopRigInstance>();
  private dying: TroopRigInstance[] = [];
  private pool = new Map<string, TroopRigInstance[]>();
  private frame = 0;
  private tmpV = new THREE.Vector3();
  private startedLoad = false;

  constructor(private scene: THREE.Scene) {}

  beginFrame(): void {
    this.frame++;
  }

  /**
   * Try to render and animate one human troop with Mesh2Motion skeletal animation.
   * Returns true if handled here (skip instanced rendering); returns false to fall back to instanced LOD.
   */
  updateUnit(
    u: Unit,
    unitId: string,
    glbKey: string,
    wx: number,
    wy: number,
    wz: number,
    yaw: number,
    speedMps: number,
    attacking: boolean,
    camPos: THREE.Vector3,
    dt: number,
    paused: boolean,
  ): boolean {
    const style = humanTroopStyle(unitId);
    if (!style) return false;

    // Far-distance LOD: beyond M2M_NEAR_M, fall back to instanced @lo mesh
    const dx = wx - camPos.x, dz = wz - camPos.z;
    if (dx * dx + dz * dz > M2M_NEAR_M * M2M_NEAR_M) return false;

    // Trigger lazy-load of shared Mesh2Motion animation bundle
    if (!this.startedLoad) {
      this.startedLoad = true;
      void loadM2mHumanAnims().catch((e) => console.warn('m2m anims', e));
    }
    const bank = bankReady;
    if (!bank) return false;

    // Trigger lazy-load of troop skinned template (reuses cached solid/*.glb)
    let tpl = templateReady.get(glbKey);
    if (!tpl) {
      void loadTroopTemplate(glbKey, style, bank);
      return false;
    }

    let inst = this.active.get(u);
    if (inst && inst.glbKey !== glbKey) {
      // Tier upgrade while alive: release old tier mesh and grab new tier mesh
      this.releaseToPool(inst);
      this.active.delete(u);
      inst = undefined;
    }
    if (!inst) {
      if (this.active.size >= MAX_ACTIVE_SKINNED) return false;
      inst = this.acquire(tpl, bank, unitId);
      this.active.set(u, inst);
    }

    inst.lastSeenFrame = this.frame;
    inst.groundY = wy;
    inst.root.visible = true;
    inst.root.position.set(wx, wy, wz);
    inst.root.rotation.set(0, -yaw, 0);

    // Choose lower-body locomotion state from ground speed
    const wantLower: M2mLocoState = speedMps >= 3.6 ? 'run' : speedMps >= 0.25 ? 'walk' : 'idle';
    if (wantLower !== inst.curLower) {
      const prev = inst.lowerActions.get(inst.curLower)!;
      const next = inst.lowerActions.get(wantLower)!;
      next.reset().setEffectiveWeight(1).play();
      prev.crossFadeTo(next, 0.18, false);
      inst.curLower = wantLower;
    }

    // Smooth attack hold so rapid shots don't flicker between idle and attack
    if (attacking) inst.attackHold = 0.35;
    else if (!paused) inst.attackHold = Math.max(0, inst.attackHold - dt);

    const wantUpper: M2mUpperState = inst.attackHold > 0 ? 'attack' : wantLower;
    if (wantUpper !== inst.curUpper) {
      const prev = inst.upperActions.get(inst.curUpper)!;
      const next = inst.upperActions.get(wantUpper)!;
      const fade = wantUpper === 'attack' ? 0.10 : 0.16;
      next.reset().setEffectiveWeight(1).play();
      prev.crossFadeTo(next, fade, false);
      inst.curUpper = wantUpper;
    }

    // Scale walk/run playback speed subtly with actual movement speed
    const locoAct = inst.lowerActions.get(inst.curLower)!;
    if (inst.curLower === 'walk') locoAct.timeScale = Math.max(0.65, Math.min(1.6, speedMps / 2.2));
    else if (inst.curLower === 'run') locoAct.timeScale = Math.max(0.75, Math.min(1.5, speedMps / 4.8));
    else locoAct.timeScale = 1;

    if (!paused && dt > 0) {
      inst.mixer.update(Math.min(0.05, dt));
      // Keep planted foot on the ground (no floating or sinking)
      if (inst.footL && inst.footR) {
        inst.armature.updateMatrixWorld(true);
        inst.footL.getWorldPosition(this.tmpV); const yL = this.tmpV.y - wy;
        inst.footR.getWorldPosition(this.tmpV); const yR = this.tmpV.y - wy;
        const delta = Math.min(yL, yR) - inst.refMinFootY;
        // Gently counter-offset pelvis dip/lift so feet stay grounded
        if (Math.abs(delta) > 0.005) {
          inst.root.position.y = wy - Math.max(-0.12, Math.min(0.18, delta));
        }
      }
    }
    return true;
  }

  /** Called at end of each frame: transition killed troops into Mesh2Motion death clip and recycle unseen/far troops. */
  endFrame(dt: number, paused: boolean): void {
    for (const [u, inst] of this.active) {
      if (inst.lastSeenFrame === this.frame) continue;
      this.active.delete(u);
      if (!u.alive && inst.deathActions.length > 0) {
        // Trigger full-body Mesh2Motion death clip!
        inst.dead = true;
        inst.deathT = 0;
        inst.root.position.y = inst.groundY;
        const pick = inst.deathActions[u.uid % inst.deathActions.length];
        for (const a of inst.lowerActions.values()) a.fadeOut(0.12);
        for (const a of inst.upperActions.values()) a.fadeOut(0.12);
        pick.reset().setEffectiveWeight(1).setLoop(THREE.LoopOnce, 1);
        pick.clampWhenFinished = true;
        pick.fadeIn(0.12).play();
        this.dying.push(inst);
      } else {
        this.releaseToPool(inst);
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
        this.releaseToPool(inst);
      }
    }
  }

  private acquire(tpl: TroopTemplate, bank: M2mAnimBank, unitId: string): TroopRigInstance {
    const bucket = this.pool.get(tpl.glbKey);
    let inst = bucket?.pop();
    if (inst) {
      inst.dead = false;
      inst.deathT = 0;
      inst.attackHold = 0;
      inst.unitId = unitId;
      inst.mixer.stopAllAction();
      inst.curLower = 'idle';
      inst.curUpper = 'idle';
      inst.lowerActions.get('idle')!.reset().setEffectiveWeight(1).play();
      inst.upperActions.get('idle')!.reset().setEffectiveWeight(1).play();
      inst.root.visible = true;
      return inst;
    }

    const root = new THREE.Group();
    root.name = 'm2m_' + tpl.glbKey;
    const { armature, bones, byName } = cloneBoneHierarchy(bank.templateRoot);
    armature.rotation.y = Math.PI / 2;
    armature.scale.setScalar(tpl.hipScale);
    root.add(armature);

    const mesh = new THREE.SkinnedMesh(tpl.geometry, tpl.material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = true;
    const skeleton = new THREE.Skeleton(bones, tpl.boneInverses.map((m) => m.clone()));
    mesh.bind(skeleton, new THREE.Matrix4());
    root.add(mesh);

    if (tpl.hasShield) {
      const sh = spartanShield(0.86);
      const sp3 = byName.get('spine_03');
      if (sp3) sp3.add(sh); else root.add(sh);
    }

    const mixer = new THREE.AnimationMixer(armature);
    const sc = STYLE_CLIPS[tpl.style];
    const lowerActions = new Map<M2mLocoState, THREE.AnimationAction>();
    const upperActions = new Map<M2mUpperState, THREE.AnimationAction>();

    const mkLower = (st: M2mLocoState, name: string) => {
      const c = bank.lowerClips.get(name) ?? bank.lowerClips.get('idle_a')!;
      lowerActions.set(st, mixer.clipAction(c));
    };
    const mkUpper = (st: M2mUpperState, name: string) => {
      const c = bank.upperClips.get(name) ?? bank.upperClips.get('idle_a')!;
      upperActions.set(st, mixer.clipAction(c));
    };

    mkLower('idle', sc.idle);
    mkLower('walk', sc.walk);
    mkLower('run', sc.run);
    mkUpper('idle', sc.idle);
    mkUpper('walk', sc.walk);
    mkUpper('run', sc.run);
    mkUpper('attack', sc.attack);

    const deathActions: THREE.AnimationAction[] = [];
    for (const dn of ['death_a', 'death_b']) {
      const dc = bank.fullClips.get(dn);
      if (dc) deathActions.push(mixer.clipAction(dc));
    }

    lowerActions.get('idle')!.play();
    upperActions.get('idle')!.play();
    this.scene.add(root);

    return {
      glbKey: tpl.glbKey,
      style: tpl.style,
      root,
      armature,
      mesh,
      skeleton,
      mixer,
      lowerActions,
      upperActions,
      deathActions,
      curLower: 'idle',
      curUpper: 'idle',
      dead: false,
      deathT: 0,
      footL: byName.get('foot_l') ?? null,
      footR: byName.get('foot_r') ?? null,
      refMinFootY: tpl.refMinFootY,
      lastSeenFrame: this.frame,
      unitId,
      groundY: 0,
      attackHold: 0,
    };
  }

  private releaseToPool(inst: TroopRigInstance): void {
    inst.root.visible = false;
    inst.mixer.stopAllAction();
    let bucket = this.pool.get(inst.glbKey);
    if (!bucket) this.pool.set(inst.glbKey, bucket = []);
    bucket.push(inst);
  }

  /** Diagnostic snapshot for Playwright verification. */
  stats(): M2mTroopDiag {
    const troops: M2mTroopDiag['troops'] = [];
    for (const inst of this.active.values()) {
      troops.push({
        unitId: inst.unitId,
        glbKey: inst.glbKey,
        bones: inst.skeleton.bones.length,
        lower: inst.curLower,
        upper: inst.curUpper,
        dead: inst.dead,
        yOffset: +(inst.root.position.y - inst.groundY).toFixed(3),
      });
    }
    for (const inst of this.dying) {
      troops.push({
        unitId: inst.unitId,
        glbKey: inst.glbKey,
        bones: inst.skeleton.bones.length,
        lower: inst.curLower,
        upper: inst.curUpper,
        dead: true,
        yOffset: +(inst.root.position.y - inst.groundY).toFixed(3),
      });
    }
    return {
      ready: !!bankReady,
      clips: bankReady ? [...bankReady.clipNames] : [],
      activeCount: this.active.size,
      dyingCount: this.dying.length,
      troops,
    };
  }

  dispose(): void {
    for (const inst of this.active.values()) this.scene.remove(inst.root);
    for (const inst of this.dying) this.scene.remove(inst.root);
    for (const bucket of this.pool.values()) for (const inst of bucket) this.scene.remove(inst.root);
    this.active.clear();
    this.dying.length = 0;
    this.pool.clear();
  }
}
