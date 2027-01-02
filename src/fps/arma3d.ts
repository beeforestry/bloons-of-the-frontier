// t269: the Boulder Armadillo in 3D: 26 stiff pieces on 26 bones, bent by the same pose the map draws from (src/game/armaPose.ts), so he curls into a real ball and
// rolls on it without slipping. His file (public/assets/solid/armadillo.glb, made by art_src/topdown/armadillo.py through solid.py) holds each piece laid out by
// itself, the paws and ears of one side only: here they are put on their bones, the other side is mirrored, and all of it becomes one mesh.
import { HEAD, LIMB_BIT, crawling, type Pt } from '../game/limbs';
import { bonePiece, shrink, type Own } from './limbs3d';
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game/Game';
import { ARMA_BONES, ARMA_UNIT, ArmaPose, NBONE } from '../game/armaPose';
import { ArmaMinds, BALL_M, type ArmaMind } from '../game/armaMind';
import type { Track } from './attackTrack';
import { solidScene } from './glbModels';
import { groundBounce } from './surfaceDetail';

/** Where solid.py laid piece i out, in the game's axes (as SPREAD in armadillo.py). */
const LAID = (i: number): [number, number, number] => [(i % 6) * 3.2 - 8, 1.5, -(Math.floor(i / 6) * 3.2 - 6)];
/** How tall he stands and how high the ball is, metres. */
export const ARMA_TOP = 3.15 * ARMA_UNIT, ARMA_BALL = 2.1 * ARMA_UNIT;
interface Body { root: THREE.Group; mesh: THREE.SkinnedMesh; sk: THREE.Skeleton }
/** Dust behind him: where, how big, which way he goes. */
export type ArmaDust = (x: number, y: number, z: number, r: number, ang: number) => void;
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 4), TINT = new THREE.Color(), DEAD = new THREE.Color(0x8a7a6c), P = new ArmaPose(), V = new THREE.Vector3();

/** t293: the bones that go with each limb, its joint first. */
const SKULL = ['head', 'earL', 'earR'].map((n) => (ARMA_BONES as readonly string[]).indexOf(n)), LOSE = [['foreL', 'handL'], ['foreR', 'handR'], ['shinL', 'footL'], ['shinR', 'footR']].map((l) => l.map((n) => (ARMA_BONES as readonly string[]).indexOf(n)));
export class Armadillos {
  readonly minds = new ArmaMinds(); private bodies = new Map<ArmaMind, Body>(); private geo: THREE.BufferGeometry | null = null; private mat: THREE.MeshStandardMaterial | null = null; private asked = false; private dustT = 0;
  constructor(private scene: THREE.Scene, private low: boolean, private S: number, private ground: (x: number, y: number) => number, private dust: ArmaDust = () => {}) {}
  get count() { return this.bodies.size; }
  /** His model, asked for when he is first met. Without its file he is a rough one of plain pieces: he still curls and rolls. */
  load(): Promise<unknown> | void {
    if (this.asked) return; this.asked = true; const file = solidScene('armadillo'); if (!file) { this.plain(); return; }
    return file.then((sc) => {
      const got = new Map<string, THREE.Mesh>(); let src: THREE.MeshStandardMaterial | null = null; sc.updateMatrixWorld(true); sc.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const n = (m.name || m.parent?.name || '').replace(/^lo_/, ''); if ((ARMA_BONES as readonly string[]).includes(n)) got.set(n, m); src ??= m.material as THREE.MeshStandardMaterial; }); if (!got.has('chest') || !got.has('head') || !src) throw new Error('armadillo: a part is missing');
      this.geo = join(got); this.mat = (src as THREE.MeshStandardMaterial).clone(); for (const t of [this.mat.map, this.mat.normalMap, this.mat.roughnessMap]) if (t) t.anisotropy = 4; groundBounce(this.mat, 0.8);
    }).catch((err) => { console.warn('armadillo', err); this.plain(); });
  }
  private plain() { this.geo = rough(); this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); }
  private make(): Body {
    const sk = new THREE.Skeleton(Array.from({ length: NBONE }, () => new THREE.Bone())); sk.update = () => {}; // the bones are written straight into its matrices
    const mat = this.mat!.clone(); mat.onBeforeCompile = this.mat!.onBeforeCompile; mat.customProgramCacheKey = this.mat!.customProgramCacheKey; const mesh = new THREE.SkinnedMesh(this.geo!, mat); mesh.bindMode = 'detached'; mesh.bind(sk, new THREE.Matrix4()); mesh.boundingSphere = SPHERE; mesh.castShadow = !this.low; mesh.receiveShadow = true; mesh.name = 'armadillo';
    const root = new THREE.Group(); root.name = 'armadillo'; root.add(mesh); this.scene.add(root); return { root, mesh, sk };
  }
  /** Pose the one that is `e`, standing at x, y, z (m). */
  pose(g: Game, e: Enemy, x: number, y: number, z: number, yaw: number, dt: number, tint: number | null, tk: Track | null = null) {
    this.load(); const m = this.minds.of(e); m.step(g, dt, this.S, tk); m.a = yaw; if (!this.geo) return; this.draw(m, x, y, z, dt, e.ov?.brute ? 1.6 : 1, tint, e.hitFlash);
    if (m.q.curl > 0.9 && m.whirl > 6 && (this.dustT -= dt) <= 0) { this.dustT = this.low ? 0.09 : 0.035; this.dust(x - Math.cos(yaw) * BALL_M * 0.7, y + 0.1, z - Math.sin(yaw) * BALL_M * 0.7, e.roll?.s === 'roll' ? 0.75 : 0.45, yaw); }
  }
  private draw(m: ArmaMind, x: number, y: number, z: number, dt: number, big: number, tint: number | null, flash = 0) {
    let b = this.bodies.get(m); if (!b) this.bodies.set(m, (b = this.make())); const q = m.q, hop = m.e.roll?.s === 'roll' ? 0.05 * Math.abs(Math.sin(q.spin * 0.5)) : 0; b.root.visible = true; b.root.position.set(x, y + hop, z); b.root.rotation.set(0, -m.a, 0); b.root.scale.setScalar(ARMA_UNIT * big * (m.dead >= 0 ? 0.85 + 0.15 * m.left : 1)); void dt;
    const M = b.sk.boneMatrices as Float32Array, gone = m.e.gone, low = crawling(gone); M.set(P.set(low && q.curl < 0.3 && q.daze < 0.3 ? { ...q, brace: Math.max(q.brace, 0.75) } : q).m); if (gone & HEAD) for (const n of SKULL) shrink(M, n, SKULL[0]); if (gone) { for (let i = 0; i < 4; i++) if (gone & LIMB_BIT[i]) for (const n of LOSE[i]) shrink(M, n, LOSE[i][0]); if (low) b.root.position.y -= 0.16 * big * (1 - q.curl); } if (b.sk.boneTexture) b.sk.boneTexture.needsUpdate = true;
    TINT.setHex(tint ?? 0xffffff); if (flash > 0) { TINT.r += flash * 5; TINT.g += flash * 1.2; TINT.b += flash; } if (m.dead > 0) TINT.lerp(DEAD, Math.min(0.6, m.dead * 0.3)); (b.mesh.material as THREE.MeshStandardMaterial).color.copy(TINT);
  }
  /** Where bone `n` of `e` is, metres. */
  bone(e: Enemy, n: (typeof ARMA_BONES)[number], out: THREE.Vector3): THREE.Vector3 | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b) return null; const i = ARMA_BONES.indexOf(n) * 16, a = b.sk.boneMatrices as Float32Array; b.root.updateMatrixWorld(); return out.copy(V.set(a[i + 12], a[i + 13], a[i + 14]).applyMatrix4(b.root.matrixWorld));
  }
  /** t293: his head, arms and legs in the world, for the aim; null while he is no more than a shape. */
  own(e: Enemy): Own | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b || m.q.curl > 0.5) return null; b.root.updateMatrixWorld(); const a = b.sk.boneMatrices as Float32Array, k = b.root.scale.x, at = (n: string, r: number): Pt => { const i = (ARMA_BONES as readonly string[]).indexOf(n) * 16; V.set(a[i + 12], a[i + 13], a[i + 14]).applyMatrix4(b.root.matrixWorld); return [V.x, V.y, V.z, r * k]; };
    const arm = (s: string) => [at('arm' + s, 0.2), at('fore' + s, 0.2), at('hand' + s, 0.24)], leg = (s: string) => [at('thigh' + s, 0.26), at('shin' + s, 0.22), at('foot' + s, 0.2)]; const h = at('head', 0.42); { const i = 6 * 16; V.set(a[i] * 0.45 + a[i + 12], a[i + 1] * 0.45 + a[i + 13], a[i + 2] * 0.45 + a[i + 14]).applyMatrix4(b.root.matrixWorld); h[0] = V.x; h[1] = V.y; h[2] = V.z; }
    return { head: h, body: [at('chest', 0.95), at('hips', 0.95)], limbs: [arm('L'), arm('R'), leg('L'), leg('R')] };
  }
  /** t293: a piece of him by itself, and where it is: what has just been shot off. */
  piece(e: Enemy, i: number): { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4 } | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b || !this.geo) return null; const n = LOSE[i][1]; let q = this.bits.get(n); if (!q) this.bits.set(n, (q = bonePiece(this.geo, [n]))); b.root.updateMatrixWorld(); return { geo: q, mat: b.mesh.material as THREE.Material, at: new THREE.Matrix4().fromArray(P.set(m.q).m, n * 16).premultiply(b.root.matrixWorld) };
  }
  private bits = new Map<number, THREE.BufferGeometry>();
  /** 0..1 how far he is curled up. */
  curl(e: Enemy) { return this.minds.all.get(e)?.q.curl ?? 0; }
  hide(e: Enemy) { const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (b) b.root.visible = false; }
  /** Once a frame after all of them were posed: the dead go over on their backs, and whoever is gone is put away. */
  sweep(g: Game, dt: number) {
    const S = this.S; for (const m of this.minds.fallen(g)) { const t0 = m.dead; m.step(g, dt, 0); if (!this.geo) continue; const y = this.ground(m.x, m.y); this.draw(m, m.x * S, y - (1 - m.left) * 1.1, m.y * S, dt, 1, null); if (t0 < 0.35 && m.dead >= 0.35) for (let i = 0; i < 5; i++) this.dust(m.x * S + Math.cos(i * 1.26) * 0.7, y + 0.1, m.y * S + Math.sin(i * 1.26) * 0.7, 0.8, i * 1.26 + Math.PI); }
    for (const [m, b] of this.bodies) if (!this.minds.all.has(m.e) || this.minds.all.get(m.e) !== m) { this.drop(b); this.bodies.delete(m); }
  }
  private drop(b: Body) { this.scene.remove(b.root); b.sk.dispose(); (b.mesh.material as THREE.Material).dispose(); }
  dispose() { for (const b of this.bodies.values()) this.drop(b); this.bodies.clear(); this.minds.all.clear(); this.geo?.dispose(); this.mat?.dispose(); this.geo = null; this.mat = null; }
}

/** The pieces of the file as one mesh, every corner on its bone. */
function join(got: Map<string, THREE.Mesh>): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], bone: number[] = [], ix: number[] = [], p = new THREE.Vector3(), n = new THREE.Vector3(), N = new THREE.Matrix3();
  ARMA_BONES.forEach((name, b) => {
    const left = name.endsWith('L'), from = left ? name.slice(0, -1) + 'R' : name, m = got.get(from); if (!m) return; const [ox, oy, oz] = LAID((ARMA_BONES as readonly string[]).indexOf(from)), g = m.geometry, P = g.getAttribute('position'), Q = g.getAttribute('normal'), U = g.getAttribute('uv'), at = pos.length / 3, z = left ? -1 : 1; N.getNormalMatrix(m.matrixWorld);
    for (let i = 0; i < P.count; i++) { p.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); n.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); pos.push(p.x - ox, p.y - oy, (p.z - oz) * z); nor.push(n.x, n.y, n.z * z); uv.push(U.getX(i), U.getY(i)); bone.push(b, 0, 0, 0); }
    const I = g.index, c = I ? I.count : P.count; for (let i = 0; i < c; i += 3) { const a = I ? I.getX(i) : i, d = I ? I.getX(i + 1) : i + 1, e = I ? I.getX(i + 2) : i + 2; ix.push(at + a, at + (left ? e : d), at + (left ? d : e)); }
  });
  return put(pos, nor, uv, bone, ix);
}
function put(pos: number[], nor: number[] | null, uv: number[] | null, bone: number[], ix: number[]) {
  const g = new THREE.BufferGeometry(), w = new Float32Array(bone.length); for (let i = 0; i < w.length; i += 4) w[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); g.setIndex(ix); if (nor) g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); return g;
}
/** The stand-in when his file can't be had: shells, head, limbs and tail as plain bodies. */
function rough(): THREE.BufferGeometry {
  const pos: number[] = [], bone: number[] = [], ix: number[] = [], col: number[] = [], C = new THREE.Color(), M = new THREE.Matrix4();
  const add = (b: number, g: THREE.BufferGeometry, m: THREE.Matrix4, c: number) => { g.applyMatrix4(m); const P = g.getAttribute('position'), at = pos.length / 3; C.setHex(c); for (let i = 0; i < P.count; i++) { pos.push(P.getX(i), P.getY(i), P.getZ(i)); bone.push(b, 0, 0, 0); col.push(C.r, C.g, C.b); } const I = g.index!; for (let i = 0; i < I.count; i++) ix.push(at + I.getX(i)); g.dispose(); };
  ARMA_BONES.forEach((n, b) => {
    if (b < 6) { const big = b === 0 || b === 5, w = big ? 0.55 : 0.24; add(b, new THREE.SphereGeometry(1, 12, 8, Math.PI / 2 - w, w * 2, 0.35, Math.PI - 0.7).rotateX(Math.PI / 2).rotateZ(0), M.makeRotationZ(Math.PI / 2).scale(new THREE.Vector3(1, 1, 0.92)), big ? 0x4a3f3a : b % 2 ? 0x8a5a34 : 0x5a4a40); }
    else if (n === 'head') add(b, new THREE.ConeGeometry(0.36, 1.05, 8), M.makeRotationZ(-Math.PI / 2).setPosition(0.45, 0, 0), 0x6a5444); else if (n[0] === 'e') add(b, new THREE.SphereGeometry(0.2, 8, 6), M.makeScale(1.5, 0.4, 0.8).setPosition(0.25, 0, 0), 0x9a7466);
    else if (n[0] === 't' && n[1] === 'a') add(b, new THREE.CylinderGeometry(0.2 - 0.03 * (b - 21), 0.23 - 0.03 * (b - 21), 0.5, 7), M.makeRotationZ(-Math.PI / 2).setPosition(0.23, 0, 0), 0x5a4a40); else add(b, new THREE.CapsuleGeometry(0.17, /hand|foot/.test(n) ? 0.2 : 0.5, 3, 7), M.makeRotationZ(-Math.PI / 2).setPosition(/hand|foot/.test(n) ? 0.18 : 0.32, 0, 0), 0x55443a);
  });
  const g = put(pos, null, null, bone, ix); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
