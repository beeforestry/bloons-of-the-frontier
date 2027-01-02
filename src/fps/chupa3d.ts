// t289: the Chupacabra in 3D: one skin on 29 bones, bent by the same pose the map draws from (src/game/chupaPose.ts). His file
// (public/assets/solid/chupacabra.glb, made by art_src/topdown/chupa.py through solid.py) is him as he was made; which bones a spot of skin follows is worked
// out here from where it is, once. His eyes glow by themselves, so you see them in the dark before you see him.
import { HEAD, crawling, type Pt } from '../game/limbs';
import { bonePiece, cutSkin, markSkin, type Own } from './limbs3d';
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import type { Game } from '../game/Game';
import { CBONES, CHUPA_BONES, CHUPA_UNIT, ChupaPose, chupaFrames, chupaSkin, chupaThick } from '../game/chupaPose';
import { ChupaMinds, type ChupaMind } from '../game/chupaMind';
import type { Track } from './attackTrack';
import { solidScene } from './glbModels';
import { groundBounce } from './surfaceDetail';

/** How tall he stands, metres (over his shoulders and head; his ears stand higher). */
export const CHUPA_TOP = 2.15 * CHUPA_UNIT;
/** His eyes, in his head's own axes: ahead, up, aside. */
const EYE = [0.36, 0.095, 0.175] as const;
interface Body { root: THREE.Group; mesh: THREE.SkinnedMesh; sk: THREE.Skeleton; eyes: THREE.Points; /** t293: where something came off */ raw?: THREE.SkinnedMesh }
let RAW: THREE.MeshStandardMaterial | undefined;
export type ChupaDust = (x: number, y: number, z: number, r: number, ang: number) => void;
const SPHERE = new THREE.Sphere(new THREE.Vector3(0, 1.2, 0), 4), TINT = new THREE.Color(), DEAD = new THREE.Color(0x8a7a6c), P = new ChupaPose(), V = new THREE.Vector3();

/** t293: the bones that go with each limb, its joint first. */
const LOSE = [['foreL', 'handL'], ['foreR', 'handR'], ['shinL', 'metaL', 'footL'], ['shinR', 'metaR', 'footR'], ['head', 'jaw', 'earL', 'earR']].map((l) => l.map((n) => (CHUPA_BONES as readonly string[]).indexOf(n)));
export class Chupas3d {
  readonly minds = new ChupaMinds(); private bodies = new Map<ChupaMind, Body>(); private geo: THREE.BufferGeometry | null = null; private mat: THREE.MeshStandardMaterial | null = null; private eye: THREE.PointsMaterial | null = null; private asked = false;
  constructor(private scene: THREE.Scene, private low: boolean, private S: number, private ground: (x: number, y: number) => number, private dust: ChupaDust = () => {}) {}
  get count() { return this.bodies.size; }
  /** His model, asked for when he is first met. Without its file he is a rough one of plain pieces: he still moves like himself. */
  load(): Promise<unknown> | void {
    if (this.asked) return; this.asked = true; const file = solidScene('chupacabra'); if (!file) { this.plain(); return; }
    return file.then((sc) => {
      let src: THREE.Mesh | null = null; sc.updateMatrixWorld(true); sc.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) src ??= m; }); if (!src) throw new Error('chupacabra: nothing in the file'); const m = src as THREE.Mesh;
      const g = m.geometry.clone(), A = g.getAttribute('position'), N = g.getAttribute('normal'), n = A.count, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), bi = new Uint8Array(n * 4), bw = new Float32Array(n * 4), M = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < n; i++) { V.fromBufferAttribute(A, i).applyMatrix4(m.matrixWorld); const [b, w] = chupaSkin(V.x, V.y, V.z); for (let k = 0; k < 4; k++) { bi[i * 4 + k] = b[k]; bw[i * 4 + k] = w[k]; } V.toArray(pos, i * 3); V.fromBufferAttribute(N, i).applyMatrix3(M).normalize().toArray(nor, i * 3); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.deleteAttribute('tangent'); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4));
      markSkin(g, 'chupacabra', LOSE); this.geo = g; this.mat = (m.material as THREE.MeshStandardMaterial).clone(); for (const t of [this.mat.map, this.mat.normalMap, this.mat.roughnessMap]) if (t) t.anisotropy = 4; groundBounce(this.mat, 0.8);
    }).catch((err) => { console.warn('chupacabra', err); this.plain(); });
  }
  private plain() { this.geo = rough(); markSkin(this.geo, 'chupacabra', LOSE); this.mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }); }
  private make(): Body {
    const sk = new THREE.Skeleton(Array.from({ length: CBONES }, () => new THREE.Bone())); sk.update = () => {}; // the bones are written straight into its matrices
    const mat = this.mat!.clone(); mat.onBeforeCompile = this.mat!.onBeforeCompile; mat.customProgramCacheKey = this.mat!.customProgramCacheKey; const mesh = new THREE.SkinnedMesh(this.geo!, mat); mesh.bindMode = 'detached'; mesh.bind(sk, new THREE.Matrix4()); mesh.boundingSphere = SPHERE; mesh.castShadow = !this.low; mesh.receiveShadow = true; mesh.name = 'chupacabra';
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)); this.eye ??= new THREE.PointsMaterial({ map: spark(), color: 0xff5a1c, size: 0.34, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }); const eyes = new THREE.Points(g, this.eye.clone()); eyes.frustumCulled = false; eyes.name = 'eyes';
    const root = new THREE.Group(); root.name = 'chupacabra'; root.add(mesh, eyes); this.scene.add(root); return { root, mesh, sk, eyes };
  }
  /** Pose the one that is `e`, standing at x, y, z (m). */
  pose(g: Game, e: Enemy, x: number, y: number, z: number, yaw: number, dt: number, tint: number | null, tk: Track | null = null, /** 0..1: it is you he drinks from, seen with your own eyes: his face stays up in yours */ mine = 0) {
    this.load(); const m = this.minds.of(e), was = m.q.leap; m.step(g, dt, this.S, tk); m.a = yaw; if (!this.geo) return; const s = e.chu?.s, up = g.chupas.lift(e), flare = s === 'coil' ? 1 + 1.6 * m.q.coil : s === 'shy' ? 1.7 : s === 'drain' ? 1.3 : 1; this.draw(m, x, y + up, z, e.ov?.brute ? 1.6 : 1, tint, e.hitFlash, flare * (0.55 + 0.45 * g.dayMix.n), mine);
    if ((was < 0 && m.q.leap >= 0) || (was >= 0 && m.q.leap < 0)) for (let i = 0; i < 4; i++) this.dust(x + Math.cos(i * 1.57) * 0.3, y + 0.1, z + Math.sin(i * 1.57) * 0.3, 0.55, i * 1.57 + Math.PI);
  }
  private draw(m: ChupaMind, x: number, y: number, z: number, big: number, tint: number | null, flash = 0, glow = 1, mine = 0) {
    let b = this.bodies.get(m); if (!b) this.bodies.set(m, (b = this.make())); b.root.visible = true; b.root.position.set(x, y, z); b.root.rotation.set(0, -m.a, 0); b.root.scale.setScalar(CHUPA_UNIT * big * (m.dead >= 0 ? 0.85 + 0.15 * m.left : 1));
    const M = b.sk.boneMatrices as Float32Array, gone = m.e.gone; M.set(P.set(mine ? { ...m.q, drain: m.q.drain * (1 - 0.8 * mine), hiss: 0.85 * mine } : crawling(gone) ? { ...m.q, run: 0 } : m.q).s); const shape = cutSkin(this.geo!, gone & 31); if (b.mesh.geometry !== shape.body) b.mesh.geometry = shape.body; if (shape.flesh) { if (!b.raw) { b.raw = new THREE.SkinnedMesh(shape.flesh, (RAW ??= new THREE.MeshStandardMaterial({ color: 0x8a1016, roughness: 0.35, side: THREE.DoubleSide }))); b.raw.bindMode = 'detached'; b.raw.bind(b.sk, new THREE.Matrix4()); b.raw.boundingSphere = SPHERE; b.raw.receiveShadow = true; b.root.add(b.raw); } b.raw.geometry = shape.flesh; } if (b.raw) b.raw.visible = !!shape.flesh; if (gone) { if (crawling(gone) && m.dead < 0) { b.root.rotation.order = 'YXZ'; b.root.rotation.z = 0.42; b.root.position.y -= 0.3 * big; } } if (b.sk.boneTexture) b.sk.boneTexture.needsUpdate = true;
    TINT.setHex(tint ?? 0xffffff).multiplyScalar(0.7); /* (a torch makes him glaring white otherwise) */ if (flash > 0) { TINT.r += flash * 5; TINT.g += flash * 1.2; TINT.b += flash; } if (m.dead > 0) TINT.lerp(DEAD, Math.min(0.6, m.dead * 0.3)); (b.mesh.material as THREE.MeshStandardMaterial).color.copy(TINT);
    const E = b.eyes.geometry.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < 2; i++) E.setXYZ(i, ...P.at(6, EYE[0], EYE[1], i ? EYE[2] : -EYE[2])); E.needsUpdate = true; const em = b.eyes.material as THREE.PointsMaterial; em.size = 0.2 * big * (0.7 + 0.3 * glow); em.opacity = Math.min(1, 0.62 * glow) * (m.dead >= 0 ? Math.max(0, 1 - m.dead * 1.4) : 1); b.eyes.visible = em.opacity > 0.01 && !(gone & HEAD);
  }
  /** Where bone `n` of `e` is, metres. */
  bone(e: Enemy, n: (typeof CHUPA_BONES)[number], out: THREE.Vector3): THREE.Vector3 | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b) return null; P.set(m.q); b.root.updateMatrixWorld(); return out.set(...P.at(CHUPA_BONES.indexOf(n), 0, 0, 0)).applyMatrix4(b.root.matrixWorld);
  }
  /** t293: his head, arms and legs in the world, for the aim; null while he is no more than a shape. */
  own(e: Enemy): Own | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b) return null; P.set(m.q); b.root.updateMatrixWorld(); const k = b.root.scale.x, at = (n: string, r: number, x = 0): Pt => { V.set(...P.at((CHUPA_BONES as readonly string[]).indexOf(n), x, 0, 0)).applyMatrix4(b.root.matrixWorld); return [V.x, V.y, V.z, r * k]; };
    const arm = (s: string) => [at('arm' + s, 0.17), at('fore' + s, 0.15), at('hand' + s, 0.15)], leg = (s: string) => [at('thigh' + s, 0.22), at('shin' + s, 0.17), at('meta' + s, 0.14), at('foot' + s, 0.14)];
    return { head: at('head', 0.3, 0.18), body: [at('pelvis', 0.3), at('spine2', 0.32), at('chest', 0.34), at('neck2', 0.18)], limbs: [arm('L'), arm('R'), leg('L'), leg('R')] };
  }
  /** t293: a piece of him by itself, and where it is: what has just been shot off. */
  piece(e: Enemy, i: number): { geo: THREE.BufferGeometry; mat: THREE.Material; at: THREE.Matrix4 } | null {
    const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (!b || !this.geo) return null; let q = this.bits.get(i); if (!q) this.bits.set(i, (q = bonePiece(this.geo, LOSE[i]))); b.root.updateMatrixWorld(); return { geo: q, mat: b.mesh.material as THREE.Material, at: new THREE.Matrix4().fromArray(P.set(m.q).s, LOSE[i][0] * 16).premultiply(b.root.matrixWorld) };
  }
  private bits = new Map<number, THREE.BufferGeometry>();
  hide(e: Enemy) { const m = this.minds.all.get(e), b = m && this.bodies.get(m); if (b) b.root.visible = false; }
  /** Once a frame after all of them were posed: the dead go over, and whoever is gone is put away. */
  sweep(g: Game, dt: number) {
    const S = this.S; for (const m of this.minds.fallen(g)) { const t0 = m.dead; m.step(g, dt, 0); if (!this.geo) continue; const y = this.ground(m.x, m.y); this.draw(m, m.x * S, y - (1 - m.left) * 0.9, m.y * S, 1, null); if (t0 < 0.4 && m.dead >= 0.4) for (let i = 0; i < 4; i++) this.dust(m.x * S + Math.cos(i * 1.57) * 0.5, y + 0.1, m.y * S + Math.sin(i * 1.57) * 0.5, 0.6, i * 1.57 + Math.PI); }
    for (const [m, b] of this.bodies) if (this.minds.all.get(m.e) !== m) { this.drop(b); this.bodies.delete(m); }
  }
  private drop(b: Body) { this.scene.remove(b.root); b.sk.dispose(); (b.mesh.material as THREE.Material).dispose(); b.eyes.geometry.dispose(); (b.eyes.material as THREE.Material).dispose(); }
  dispose() { for (const b of this.bodies.values()) this.drop(b); this.bodies.clear(); this.minds.all.clear(); this.geo?.dispose(); this.mat?.dispose(); this.eye?.map?.dispose(); this.eye?.dispose(); this.geo = null; this.mat = null; this.eye = null; }
}
/** A soft round glow. */
function spark() { const n = 32, d = new Uint8Array(n * n * 4); for (let i = 0; i < n * n; i++) { const r = Math.hypot((i % n) - 15.5, Math.floor(i / n) - 15.5) / 15.5, a = Math.max(0, 1 - r), v = a * a * 0.75 + (r < 0.22 ? 0.4 : 0); d.set([255, 255, 255, Math.min(255, v * 255)], i * 4); } const t = new THREE.DataTexture(d, n, n); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; }
/** The stand-in when his file can't be had: a capsule along every bone, big ears, as he was made. */
function rough(): THREE.BufferGeometry {
  const pos: number[] = [], bone: number[] = [], ix: number[] = [], col: number[] = [], C = new THREE.Color(), F = chupaFrames(), M = new THREE.Matrix4();
  for (let b = 0; b < CBONES; b++) { const [len, r] = chupaThick(b), n = CHUPA_BONES[b], ear = n.startsWith('ear'), g = new THREE.CapsuleGeometry(ear ? 0.13 : r, Math.max(0.02, len - r), 3, 7).rotateZ(-Math.PI / 2).translate(len / 2, 0, 0); if (ear) g.scale(1, 0.3, 1); g.applyMatrix4(M.fromArray(F, b * 16)); const A = g.getAttribute('position'), at = pos.length / 3; C.setHex(ear ? 0x9a5a50 : 0x6f6358); for (let i = 0; i < A.count; i++) { pos.push(A.getX(i), A.getY(i), A.getZ(i)); bone.push(b, 0, 0, 0); col.push(C.r, C.g, C.b); } const I = g.index!; for (let i = 0; i < I.count; i++) ix.push(at + I.getX(i)); g.dispose(); }
  const g = new THREE.BufferGeometry(), w = new Float32Array(bone.length); for (let i = 0; i < w.length; i += 4) w[i] = 1; g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(bone, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); g.setIndex(ix); g.computeVertexNormals(); return g;
}
