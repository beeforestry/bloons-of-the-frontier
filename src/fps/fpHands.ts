// First-person hands: one smooth, jointed hand in a glove, instead of a bundle of tubes. The shape is the WebXR generic hand (MIT); glove, sleeve
// and textures are made by art_src/fp_hands/glove.py, and how the fingers lie on each weapon is worked out by art_src/fp_hands/fit.py
// (handPoses.ts): every finger closes until it touches the real shape of that gun. A left hand is the right one mirrored.
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { loadGlbClone } from './glbModels';
import { AXES, JOINT, PARENT } from './handRig';

export type V3 = [number, number, number];
/** Wrist place and turn in the weapon's space; angles (rad): thumb [bend, spread, twist, bend, bend], then each finger [spread, bend, bend, bend]; where the elbow is. */
export interface HandPose { p: V3; q: [number, number, number, number]; a: number[]; e: V3 }
/** `tac`: soldiers' glove with knuckle guard; `plain`: leather, in any colour */
export interface HandLook { glove: 'tac' | 'plain'; tint?: number; sleeve: number; camo?: boolean }

const FOREARM = 20, ELBOW = 21, N = 22, SLEEVE = 0.346; // the sleeve as modelled ends this far from the wrist
interface Set { glove: THREE.BufferGeometry; plain: THREE.BufferGeometry; sleeve: THREE.BufferGeometry; tex: (n: string, srgb?: boolean) => THREE.Texture; lite: boolean }
let ready: Set | null = null, loading: Promise<boolean> | null = null, wantLite = false;
const cache = new Map<string, THREE.Texture>();
function tex(n: string, srgb = false) {
  let t = cache.get(n); if (t) return t; t = new THREE.TextureLoader().load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; cache.set(n, t); return t;
}
/** Fetches the hand (`lite`: a third of the triangles and half-size textures, for phones). False: not to be had, use the hands made of code. */
export function loadHands(lite = false): Promise<boolean> {
  const q = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('hands'); if (q === 'old') return Promise.resolve(false); if (q === 'full') lite = false; // comparison pictures
  if (loading && wantLite === lite) return loading; wantLite = lite;
  return (loading = loadGlbClone(lite ? 'fp_hand_lite' : 'fp_hand').then((g) => {
    const part = (n: string) => { let r: THREE.BufferGeometry | null = null; g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.name === n) r = m.geometry; }); if (!r) throw new Error('no ' + n); return r as THREE.BufferGeometry; };
    const glove = part('glove'), plain = glove.clone(); if (glove.attributes._plain) { plain.setAttribute('position', glove.attributes._plain); plain.deleteAttribute('_plain'); glove.deleteAttribute('_plain'); }
    ready = { glove, plain, sleeve: part('sleeve'), tex, lite }; for (const n of ['fp_sleeve_n']) tex(n); return true;
  }).catch((e) => { console.warn('hands', e); loading = null; return false; }));
}
export const handsReady = () => !!ready;

const Qa = new THREE.Quaternion(), Qb = new THREE.Quaternion(), Va = new THREE.Vector3(), Vb = new THREE.Vector3(), Eu = new THREE.Euler(), ZZ = new THREE.Vector3(0, 0, 1);
/** each joint at rest, relative to the one it hangs on */
const REST = JOINT.map((_, i) => { const w = (k: number) => { const a = AXES[k]; return new THREE.Matrix4().set(a[0], a[1], a[2], JOINT[k][0], a[3], a[4], a[5], JOINT[k][1], a[6], a[7], a[8], JOINT[k][2], 0, 0, 0, 1); }, m = PARENT[i] < 0 ? w(i) : w(PARENT[i]).invert().multiply(w(i)); return { w: w(i), p: new THREE.Vector3().setFromMatrixPosition(m), q: new THREE.Quaternion().setFromRotationMatrix(m) }; });
const INVERSE = [...REST.map((r) => r.w.clone().invert()), new THREE.Matrix4(), new THREE.Matrix4().makeTranslation(0, 0, -SLEEVE)];

/** A material per look; three materials at most are ever alive in one pair of hands. */
export class HandMats {
  readonly glove: THREE.MeshStandardMaterial; readonly sleeve: THREE.MeshStandardMaterial;
  constructor(readonly look: HandLook) {
    const s = ready!, lo = s.lite ? '_lite' : '', g = 'fp_glove_' + look.glove;
    this.glove = new THREE.MeshStandardMaterial({ color: look.glove === 'tac' ? look.tint ?? 0xffffff : look.tint ?? 0x8a6a48, map: s.tex(g + lo, true), normalMap: s.tex(g + '_n' + lo), roughness: s.lite ? 0.85 : 1, metalness: 0, normalScale: new THREE.Vector2(1, 1) });
    if (!s.lite) this.glove.roughnessMap = s.tex(g + '_r');
    this.sleeve = new THREE.MeshStandardMaterial({ color: look.sleeve, map: s.tex(look.camo ? 'fp_sleeve_camo' : 'fp_sleeve_plain', true), normalMap: s.tex('fp_sleeve_n'), roughness: 0.96, metalness: 0, normalScale: new THREE.Vector2(1, 1) });
  }
}

/** One hand. `group` goes into the weapon's own group; the pose is in that space. */
export class Hand {
  readonly group = new THREE.Group(); private bones: THREE.Bone[] = []; private flip = new THREE.Group(); private at: HandPose; private inv = new THREE.Matrix4(); private shell: THREE.Object3D | null = null;
  constructor(readonly side: 'R' | 'L', pose: HandPose, mats: HandMats) {
    const s = ready!; this.group.name = side === 'R' ? 'fp_right_hand' : 'fp_left_hand'; this.group.userData.glove = true; this.at = { p: [...pose.p], q: [...pose.q], a: [...pose.a], e: [...pose.e] };
    for (let i = 0; i < N; i++) { const b = new THREE.Bone(); this.bones.push(b); if (i < FOREARM && PARENT[i] >= 0) this.bones[PARENT[i]].add(b); else if (i === ELBOW) this.bones[FOREARM].add(b); else this.flip.add(b); }
    for (let i = 0; i < FOREARM; i++) { this.bones[i].position.copy(REST[i].p); this.bones[i].quaternion.copy(REST[i].q); }
    const sk = new THREE.Skeleton(this.bones, INVERSE); this.flip.scale.x = side === 'R' ? 1 : -1; this.group.add(this.flip);
    for (const [g, m, n] of [[mats.look.glove === 'tac' ? s.glove : s.plain, mats.glove, 'fp_glove'], [s.sleeve, mats.sleeve, 'fp_sleeve']] as const) { const o = new THREE.SkinnedMesh(g, m); o.name = n; o.bind(sk, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; o.userData.lifted = true; this.flip.add(o); }
    this.apply();
  }
  /** Moves to a pose, or part of the way from one to another; `sq` bends the trigger finger a little more. */
  set(a: HandPose, b: HandPose | null = null, t = 0, sq = 0): this {
    const o = this.at, k = b ? t : 0, B = b ?? a; for (let i = 0; i < 3; i++) { o.p[i] = a.p[i] + (B.p[i] - a.p[i]) * k; o.e[i] = a.e[i] + (B.e[i] - a.e[i]) * k; } Qa.set(...a.q).slerp(Qb.set(...B.q), k); o.q[0] = Qa.x; o.q[1] = Qa.y; o.q[2] = Qa.z; o.q[3] = Qa.w;
    for (let i = 0; i < a.a.length; i++) o.a[i] = a.a[i] + (B.a[i] - a.a[i]) * k; o.a[7] += sq * 0.28; o.a[8] += sq * 0.12; this.apply(); return this;
  }
  get pose(): HandPose { return this.at; }
  /** without the sleeve (the arm it's on has its own) */
  bare(): this { this.flip.traverse((o) => { if (o.name === 'fp_sleeve') o.visible = false; }); return this; }
  /** Armour: `arm` lies along the forearm (from the wrist, +Z to the elbow), `back` on the back of the hand. */
  wear(arm: THREE.Object3D | null, back: THREE.Object3D | null): this { if (arm) { this.bones[FOREARM].add(arm); this.shell = arm; } if (back) this.bones[0].add(back); this.apply(); return this; }
  private apply() {
    const o = this.at, a = o.a; this.group.position.set(...o.p); this.group.quaternion.set(...o.q);
    const bend = (i: number, f: number, s = 0, t = 0) => { Eu.set(-f, s, t, 'ZYX'); this.bones[i].quaternion.copy(REST[i].q).multiply(Qa.setFromEuler(Eu)); };
    bend(1, a[0], a[1], a[2]); bend(2, a[3]); bend(3, a[4]); for (let f = 0; f < 4; f++) { const k = 5 + f * 4, j = 5 + f * 4; bend(j, a[k + 1], a[k]); bend(j + 1, a[k + 2]); bend(j + 2, a[k + 3]); }
    // the forearm leaves the wrist towards the elbow; the sleeve stretches to it
    this.inv.compose(Va.set(...o.p), Qa.set(...o.q), Vb.set(1, 1, 1)).invert(); Va.set(...o.e).applyMatrix4(this.inv); Va.x *= this.flip.scale.x; const L = Va.length(); this.bones[FOREARM].quaternion.setFromUnitVectors(ZZ, Va.multiplyScalar(1 / Math.max(L, 1e-4))); this.bones[ELBOW].position.set(0, 0, L);
    if (this.shell) { // the shell shows its face to whoever looks down on the arm, however the wrist turns under it
      Va.set(this.side === 'R' ? 0.5 : -0.5, 1, 0.2).applyQuaternion(Qa.set(...o.q).invert()); Va.x *= this.flip.scale.x; Va.applyQuaternion(Qa.copy(this.bones[FOREARM].quaternion).invert()); this.shell.rotation.z = Math.atan2(-Va.x, Va.y);
    }
  }
}

/** The same hand made of code, for when the modelled one could not be fetched: where each finger's joints are in a pose, as chains from the wrist out. */
export function chains(o: HandPose): THREE.Vector3[][] {
  const b = JOINT.map(() => new THREE.Matrix4()), at = new THREE.Matrix4().compose(new THREE.Vector3(...o.p), new THREE.Quaternion(...o.q), new THREE.Vector3(1, 1, 1)), l = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), q = new THREE.Quaternion();
  const turn = (i: number): [number, number, number] => { if (i < 1 || (i > 3 && i % 4 === 0)) return [0, 0, 0]; if (i < 4) return i === 1 ? [o.a[0], o.a[1], o.a[2]] : [o.a[i + 1], 0, 0]; const f = (i - 4) >> 2, j = (i - 4) % 4, k = 5 + f * 4; return [o.a[k + j], j === 1 ? o.a[k] : 0, 0]; };
  for (let i = 0; i < JOINT.length; i++) { const [f, s, t] = turn(i); l.compose(REST[i].p, q.setFromEuler(new THREE.Euler(-f, s, t, 'ZYX')).premultiply(REST[i].q), one); b[i].multiplyMatrices(PARENT[i] < 0 ? at : b[PARENT[i]], l); }
  const P = b.map((m) => new THREE.Vector3().setFromMatrixPosition(m)), tip = (i: number) => new THREE.Vector3(0, 0, -0.02).applyMatrix4(b[i]);
  return [[P[0], P[1], P[2], P[3], tip(3)], ...[0, 1, 2, 3].map((f) => [P[0], P[5 + f * 4], P[6 + f * 4], P[7 + f * 4], tip(7 + f * 4)])];
}
