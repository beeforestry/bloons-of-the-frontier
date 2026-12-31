// t243, t266: The Worm King in 3D: giant ringed worms that rear up out of his heap, spiked all along, the great one with a crown of horns, and two bends of body that roll through
// the broken ground behind them. The heap itself is the fluid one of wormSwarm.ts, several lobes of it (see `lobesOf`): when a piece tears off, its lobe is gone
// and the new swarm carries the very same worms away.
// The model (public/assets/solid/worm_king2.glb, made by art_src/worm_king) is one straight worm of radius 1 with a bone for every ring and two for each of its
// four jaws. The bones follow src/game/kingPose.ts, which the map view draws from too.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { KNODES, KRINGS, KING_DIE, STRANDS, type KingPose } from '../game/kingPose';
import type { Track } from './attackTrack';
import { KingMind, type KingWord } from './kingBlow';
import { solidScene } from './glbModels';
import { groundBounce } from './surfaceDetail';
import { assetUrl } from '../assetUrl';

export const KING_TOP = 3.6;
/** The model at rest: rings this far apart, the jaws' hinge and second joint (out from the axis, along it), in body radii. As in art_src/worm_king/model.py. */
const PITCH = 9.2 / KRINGS, HINGE = [0.96, 9.2 + 0.6] as const, KNUCKLE = [0.68, 9.2 + 0.6 + 2.3 * 0.72] as const, BONES = KNODES + 8;

/** How many lobes of worms the heap still has (by health), and where they sit. */
export function lobesOf(e: Enemy, max: number): number { return Math.max(1, Math.ceil((max * Math.max(0, e.hp)) / Math.max(1, e.maxHp))); }
/** One lobe: the boss itself as far as the swarm drawing cares (hits, stuns, frost), at its own place and with its own worms. */
export function lobe(e: Enemy, i: number): Enemy { return Object.assign(Object.create(e) as Enemy, { uid: e.uid * 16 + i, scaleMul: i ? 1.35 : 1.75, isSplitChild: false }); }
export function placeLobe(l: Enemy, e: Enemy, i: number, t: number, S: number) {
  const a = i * 2.4 + Math.sin(t * 0.35 + i) * 0.5, r = i ? 1.45 + 0.2 * Math.sin(t * 0.8 + i * 2) : 0;
  l.x = e.x + (Math.cos(a) * r) / S; l.y = e.y + (Math.sin(a) * r) / S; l.ang = e.ang; l.alive = e.alive;
}

interface Piece { g: THREE.BufferGeometry; m: THREE.MeshStandardMaterial }
interface Worm { meshes: THREE.SkinnedMesh[]; sk: THREE.Skeleton }
interface King { mind: KingMind; root: THREE.Group; worms: Worm[]; soil: Mound; yaw: number }
/** What he throws about when he comes and goes (attackFx.ts): earth at a spot with a radius, metres. */
export type KingFx = (kind: KingWord, x: number, y: number, z: number, r: number) => void;
const M = new THREE.Matrix4(), J1 = new THREE.Matrix4(), J2 = new THREE.Matrix4(), Q = new THREE.Matrix4(), AX = new THREE.Vector3(), SPHERE = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 7.5), DEAD = new THREE.Color(0x5a4640), TINT = new THREE.Color();
/** Matrix that turns by `a` about the axis `ax` through the point `m` round the body, r out and z along. */
function hinge(out: THREE.Matrix4, m: number, r: number, z: number, a: number) { const c = Math.cos(m), s = Math.sin(m), x = c * r, y = s * r; out.makeRotationAxis(AX.set(-s, c, 0), a); const e = out.elements; e[12] = x - (e[0] * x + e[4] * y + e[8] * z); e[13] = y - (e[1] * x + e[5] * y + e[9] * z); e[14] = z - (e[2] * x + e[6] * y + e[10] * z); return out; }

export class WormKings {
  private kings = new Map<Enemy, King>(); private parts: { skin: Piece; head: Piece; spines: Piece; crown: Piece } | null = null; private asked = false; private soilMat: THREE.MeshStandardMaterial | null = null; /** For the effects, set by the view. */ fx: KingFx = () => {};
  constructor(private scene: THREE.Scene, private low: boolean, private S = 0.05, /** ground height at a spot, metres */ private ground: (x: number, z: number) => number = () => 0) {}
  get count() { return this.kings.size; }
  /** His model, asked for when he is first met. Without its file he is a plain ringed tube: still there, still where he strikes. */
  load() {
    if (this.asked) return; this.asked = true; const file = solidScene('worm_king2');
    if (!file) { this.parts = plain(); return; }
    void file.then((sc) => { const got = new Map<string, Piece>(); sc.updateMatrixWorld(true); sc.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) got.set((m.name || m.parent?.name || '').replace(/^lo_/, ''), { g: bare(m), m: this.wet(m.material as THREE.MeshStandardMaterial) }); }); const skin = got.get('skin'), head = got.get('head'), spines = got.get('spines'), crown = got.get('crown'); if (!skin || !head || !spines || !crown) throw new Error('worm_king: a part is missing'); this.parts = { skin, head, spines, crown }; })
      .catch((err) => { console.warn('worm king', err); this.parts = plain(); });
  }
  /** Wet hide: a film of slime over it where the device can afford one, blood shining through at the rim, and the light the ground throws back on his belly. */
  private wet(src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
    const o = { map: src.map, normalMap: src.normalMap, roughnessMap: src.roughnessMap, aoMap: this.low ? null : src.roughnessMap, metalness: 0, roughness: 1, envMapIntensity: 1 }, m = this.low ? new THREE.MeshStandardMaterial(o) : new THREE.MeshPhysicalMaterial({ ...o, clearcoat: 0.55, clearcoatRoughness: 0.22 }); m.side = THREE.DoubleSide;
    for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; } if (m.normalMap) m.normalScale.set(1.1, 1.1); groundBounce(m, 0.9); const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
    m.onBeforeCompile = (sh, r) => { was(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
      { float kRim = pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 2.5); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.4, 0.3) * kRim * dot(reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, vec3(0.45)); }`); };
    m.customProgramCacheKey = () => key() + 'king'; return m;
  }
  private make(e: Enemy): King {
    const root = new THREE.Group(), P = this.parts!; root.name = 'worm-king'; this.soilMat ??= soilMaterial(this.low);
    const worms = STRANDS.map((c) => {
      const sk = new THREE.Skeleton(Array.from({ length: BONES }, () => new THREE.Bone())); sk.update = () => {}; // the bones are written straight into its matrices
      const meshes = (c.coil ? [P.skin, P.spines] : c.king ? [P.skin, P.spines, P.head, P.crown] : [P.skin, P.spines, P.head]).map((p) => { const m = new THREE.SkinnedMesh(p.g, p.m.clone()); m.material.onBeforeCompile = p.m.onBeforeCompile; m.material.customProgramCacheKey = p.m.customProgramCacheKey; m.bindMode = 'detached'; m.bind(sk, new THREE.Matrix4()); m.boundingSphere = SPHERE; m.castShadow = !this.low; m.receiveShadow = true; m.name = 'king'; root.add(m); return m; });
      return { meshes, sk };
    });
    const soil = new Mound(this.soilMat, this.low); this.scene.add(root, soil.mesh); return { mind: new KingMind(e, this.S), root, worms, soil, yaw: 0 };
  }
  /** Pose the giants of `e` standing at x, y, z (m). wind: 0..1 while it rears back for a blow. */
  pose(e: Enemy, x: number, y: number, z: number, yaw: number, t: number, dt: number, wind: number, tint: number | null, tk: Track | null = null) {
    this.load(); if (!this.parts) return; let k = this.kings.get(e); if (!k) this.kings.set(e, (k = this.make(e))); k.yaw = yaw; this.draw(k, x, y, z, t, dt, wind, tint, tk);
  }
  private draw(k: King, x: number, y: number, z: number, t: number, dt: number, wind: number, tint: number | null, tk: Track | null) {
    const mind = k.mind, y0 = mind.pose.yaw, cs = Math.cos(y0), sn = Math.sin(y0), p = mind.step(t, dt, k.yaw, wind, tk, false, (a, b) => this.ground(x + cs * a - sn * b, z + sn * a + cs * b) - y), low = this.low;
    k.root.visible = true; k.root.position.set(x, y, z); k.root.rotation.y = -p.yaw; k.root.updateMatrixWorld(true); mind.tell((kind, a, b, r) => { const c = Math.cos(p.yaw), q = Math.sin(p.yaw); this.fx(kind, x + c * a - q * b, y, z + q * a + c * b, r); });
    TINT.setHex(tint ?? 0xffffff); TINT.multiplyScalar(low ? 1 : 0.86); if (p.pale > 0) TINT.lerp(DEAD, p.pale * 0.75);
    k.worms.forEach((w, i) => { const on = p.shown[i] > 0; for (const m of w.meshes) { m.visible = on; (m.material as THREE.MeshStandardMaterial).color.copy(TINT); if (!low) (m.material as THREE.MeshPhysicalMaterial).clearcoat = 0.55 * (1 - 0.6 * p.pale); } if (!on) return; bend(w.sk.boneMatrices as Float32Array, p, i); /* (three swaps the array when it makes the texture) */ if (w.sk.boneTexture) w.sk.boneTexture.needsUpdate = true; });
    k.soil.sync(x, y, z, p.mound * (0.75 + 0.25 * p.size), this.ground);
  }
  hide(e: Enemy) { const k = this.kings.get(e); if (k) k.root.visible = k.soil.mesh.visible = false; }
  /** Whoever is gone: the ones that were killed die here first. */
  sweep(live: Set<Enemy>, t = 0, dt = 0, killed: (e: Enemy) => boolean = () => false) {
    for (const [e, k] of this.kings) if (!live.has(e)) {
      if (k.mind.dead < 0) { if (!k.root.visible || !killed(e)) { this.drop(k); this.kings.delete(e); continue; } k.mind.die(); }
      if (k.mind.dead >= KING_DIE) { this.drop(k); this.kings.delete(e); continue; } const x = k.mind.x, z = k.mind.y; this.draw(k, x, this.ground(x, z), z, t, dt, 0, null, null);
    }
  }
  private drop(k: King) { this.scene.remove(k.root, k.soil.mesh); k.soil.mesh.geometry.dispose(); for (const w of k.worms) { w.sk.dispose(); for (const m of w.meshes) (m.material as THREE.Material).dispose(); } }
  dispose() { for (const k of this.kings.values()) this.drop(k); this.kings.clear(); if (this.parts) for (const q of Object.values(this.parts)) { q.g.dispose(); q.m.dispose(); } this.soilMat?.dispose(); this.parts = null; }
}

/** Strand `i` of the pose as bone matrices: columns = its back, its side, the way it runs, each as long as it is thick there. */
function bend(out: Float32Array, p: KingPose, i: number) {
  const o = i * KNODES, { pos, dir, back, rad } = p;
  for (let j = 0; j < KNODES; j++) {
    const k = (o + j) * 3, r = rad[o + j], Tx = dir[k], Ty = dir[k + 1], Tz = dir[k + 2], Nx = back[k], Ny = back[k + 1], Nz = back[k + 2], z = j * PITCH, m = j * 16;
    out[m] = Nx * r; out[m + 1] = Ny * r; out[m + 2] = Nz * r; out[m + 3] = 0; out[m + 4] = (Ty * Nz - Tz * Ny) * r; out[m + 5] = (Tz * Nx - Tx * Nz) * r; out[m + 6] = (Tx * Ny - Ty * Nx) * r; out[m + 7] = 0; out[m + 8] = Tx * r; out[m + 9] = Ty * r; out[m + 10] = Tz * r; out[m + 11] = 0;
    out[m + 12] = pos[k] - Tx * r * z; out[m + 13] = pos[k + 1] - Ty * r * z; out[m + 14] = pos[k + 2] - Tz * r * z; out[m + 15] = 1;
  }
  if (STRANDS[i].coil) return; M.fromArray(out, KRINGS * 16); const a = p.open[i];
  for (let k = 0; k < 4; k++) { const q = Math.PI / 4 + (k * Math.PI) / 2, w = Math.max(0, Math.min(1, a + 0.05 * Math.sin(p.walked * 2 + k * 1.7 + a * 9))); J1.multiplyMatrices(M, hinge(Q, q, HINGE[0], HINGE[1], -0.1 + w * 1.55)); J1.toArray(out, (KNODES + k * 2) * 16); J2.multiplyMatrices(J1, hinge(Q, q, KNUCKLE[0], KNUCKLE[1], -0.05 - w * 0.55)); J2.toArray(out, (KNODES + k * 2 + 1) * 16); }
}
/** A mesh of the file as plain numbers in the model's own space (the file packs them as small integers under a node's scale). */
function bare(m: THREE.Mesh): THREE.BufferGeometry {
  const q = m.geometry, g = new THREE.BufferGeometry(), n = q.getAttribute('position').count, un = (name: string, size: number, A: Float32ArrayConstructor | Uint8ArrayConstructor = Float32Array) => { const a = q.getAttribute(name), out = new A(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new THREE.BufferAttribute(out, size); };
  g.setAttribute('position', un('position', 3)); g.setAttribute('normal', un('normal', 3)); g.setAttribute('uv', un('uv', 2)); g.setAttribute('skinIndex', un('skinIndex', 4, Uint8Array)); g.setAttribute('skinWeight', un('skinWeight', 4)); g.setIndex(q.index); g.applyMatrix4(m.matrixWorld); return g;
}
/** The stand-in when his file can't be had. */
function plain(): { skin: Piece; head: Piece; spines: Piece; crown: Piece } {
  const tube = (z0: number, z1: number, rows: number, rad: (t: number) => number, jaw: boolean) => { const g = new THREE.CylinderGeometry(1, 1, 1, 14, rows, true).rotateX(Math.PI / 2), p = g.attributes.position, si = new Uint8Array(p.count * 4), sw = new Float32Array(p.count * 4); for (let i = 0; i < p.count; i++) { const t = p.getZ(i) + 0.5, z = z0 + (z1 - z0) * t, r = rad(t), b = Math.min(KRINGS, z / PITCH), j = Math.min(KRINGS - 1, Math.floor(b)); p.setXYZ(i, p.getX(i) * r, p.getY(i) * r, z); si[i * 4] = jaw ? KRINGS : j; si[i * 4 + 1] = jaw ? 0 : j + 1; sw[i * 4] = jaw ? 1 : 1 - (b - j); sw[i * 4 + 1] = jaw ? 0 : b - j; } g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.computeVertexNormals(); return g; };
  const m = new THREE.MeshStandardMaterial({ color: 0x7c0a11, roughness: 0.34, side: THREE.DoubleSide }), c = m.clone(); c.color.setHex(0xb89d6e);
  const spikes = () => { const p: number[] = [], si: number[] = [], sw: number[] = []; for (let j = 1; j < KRINGS; j += 2) for (const a of [0, 0.65, -0.65, 1.3, -1.3]) { const z = (j + 0.5) * PITCH, c = Math.cos(a), s = Math.sin(a), l = a ? 1.85 : 2.1; for (const [x, y, d] of [[c - 0.17 * s, s + 0.17 * c, 0], [c + 0.17 * s, s - 0.17 * c, 0], [c * l, s * l, -0.35], [c, s, 0.2], [c, s, -0.2], [c * l, s * l, -0.35]]) { p.push(x, y, z + d); si.push(j, 0, 0, 0); sw.push(1, 0, 0, 0); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.computeVertexNormals(); return g; };
  return { skin: { g: tube(0, 9.2, KRINGS * 2, (t) => 1 + 0.05 * Math.cos(t * KRINGS * 6.2832), false), m }, head: { g: tube(9.2, 11.4, 6, (t) => 1.05 + 0.3 * Math.sin(t * 3) - 0.75 * t * t, true), m: m.clone() }, spines: { g: spikes(), m: c }, crown: { g: tube(9.5, 9.7, 1, (t) => 1.45 + 0.3 * t, true), m: c } };
}

// ------------------------------------------------------------------ the ground he breaks
const MR = 3.7, MG = 7; // radius (m), and how finely the ground under it is felt (MG x MG)
/** Earth heaved up round his bodies. Its lumps belong to the place, not to him: as he moves the ground rises in front of him and settles behind. */
class Mound {
  readonly mesh: THREE.Mesh; private h: THREE.BufferAttribute; private at = [NaN, NaN]; private hs = new Float32Array(MG * MG); private up = { value: 0 };
  constructor(mat: THREE.Material, low: boolean) {
    const A = low ? 26 : 44, R = low ? 9 : 16, p: number[] = [], ix: number[] = []; for (let i = 0; i <= R; i++) for (let j = 0; j < A; j++) { const r = Math.pow(i / R, 0.85) * MR, a = (j / A) * Math.PI * 2 + (i % 2) * (Math.PI / A); p.push(Math.cos(a) * r, 0, Math.sin(a) * r); if (i < R) { const k = i * A + j, l = i * A + ((j + 1) % A); ix.push(k, l, k + A, l, l + A, k + A); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); this.h = new THREE.BufferAttribute(new Float32Array(p.length / 3), 1).setUsage(THREE.DynamicDrawUsage); g.setAttribute('aH', this.h); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.name = 'king-soil'; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.onBeforeRender = () => { const u = mat.userData.up as { value: number } | undefined; if (u) { u.value = this.up.value; (mat as THREE.ShaderMaterial).uniformsNeedUpdate = true; } };
  }
  sync(x: number, y: number, z: number, up: number, ground: (x: number, z: number) => number) {
    this.up.value = up; this.mesh.visible = up > 0.01; this.mesh.position.set(x, y, z); this.mesh.updateMatrixWorld(true); if (Math.hypot(x - this.at[0], z - this.at[1]) < 0.12) return; this.at = [x, z]; const q = this.hs, st = (MR * 2) / (MG - 1), p = this.mesh.geometry.attributes.position, h = this.h.array as Float32Array;
    for (let i = 0; i < MG; i++) for (let j = 0; j < MG; j++) q[i * MG + j] = ground(x - MR + j * st, z - MR + i * st) - y;
    for (let i = 0; i < p.count; i++) { const u = Math.min(MG - 1.001, (p.getX(i) + MR) / st), v = Math.min(MG - 1.001, (p.getZ(i) + MR) / st), a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b, k = b * MG + a; h[i] = (q[k] * (1 - f) + q[k + 1] * f) * (1 - g) + (q[k + MG] * (1 - f) + q[k + MG + 1] * f) * g; } this.h.needsUpdate = true;
  }
}
const NOISE = /* glsl */`
float kHash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float kN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0); return mix(mix(kHash(i), kHash(i + vec2(1, 0)), f.x), mix(kHash(i + vec2(0, 1)), kHash(i + vec2(1, 1)), f.x), f.y); }
const mat2 kR = mat2(0.8, 0.6, -0.6, 0.8);
float kSoil(vec2 w, float r) { vec2 q = kR * w, s = kR * q; float n = kN(w * 1.5) * 0.55 + kN(q * 3.7 + 7.0) * 0.32 + kN(s * 8.3 + 3.0) * 0.16, ring = smoothstep(${MR.toFixed(2)}, 2.5, r) * (0.3 + 0.7 * smoothstep(1.3, 2.4, r)); return ring * (0.04 + 0.6 * n * n * (0.6 + n)); }`;
function soilMaterial(low: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), up = { value: 0 }, tx = new THREE.TextureLoader().load(assetUrl('assets/tex/mud.webp')); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4; m.userData.up = up; m.addEventListener('dispose', () => tx.dispose());
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uUp = up; sh.uniforms.uMud = { value: tx }; sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute float aH; uniform float uUp; varying vec4 vSoil;${NOISE}`).replace('#include <beginnormal_vertex>', `vec2 kw = (modelMatrix * vec4(position, 1.0)).xz; float kr = length(position.xz), k0 = kSoil(kw, kr), kd = 0.09; vec2 kx = position.xz + vec2(kd, 0.0), kz = position.xz + vec2(0.0, kd);
      vec3 objectNormal = normalize(vec3((k0 - kSoil(kw + vec2(kd, 0.0), length(kx))) * uUp / kd, 1.0, (k0 - kSoil(kw + vec2(0.0, kd), length(kz))) * uUp / kd)); vSoil = vec4(kw, kr, k0);`).replace('#include <begin_vertex>', 'vec3 transformed = vec3(position.x, aH + 0.02 + k0 * uUp, position.z);');
    // earth from below, darker and damper than the ground it came through: the mud of the maps at two sizes, dark in the hollows
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uUp; uniform sampler2D uMud; varying vec4 vSoil;${NOISE}\nfloat kLump(vec2 w) { return dot(texture2D(uMud, w * 0.42).rgb + 0.6 * texture2D(uMud, kR * w * 1.13).rgb, vec3(0.7)); }`).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 kq = kR * vSoil.xy; float kA = kN(vSoil.xy * 2.3), kB = kN(kq * 7.0 + 5.0); vec3 kM = texture2D(uMud, vSoil.xy * 0.42).rgb * (0.55 + 3.2 * texture2D(uMud, kR * vSoil.xy * 1.13).g); diffuseColor.rgb = kM * vec3(1.0, 0.74, 0.52) * (0.2 + 0.62 * smoothstep(0.02, 0.36, vSoil.w)) * (0.75 + 0.5 * kA);
      diffuseColor.a = smoothstep(0.0, 0.2, uUp * (1.0 - smoothstep(1.7, ${MR.toFixed(2)}, vSoil.z + (kA - 0.5) * 1.7 + (kB - 0.5) * 0.8)) - 0.12); if (diffuseColor.a < 0.02) discard;`)
      .replace('#include <normal_fragment_maps>', low ? '#include <normal_fragment_maps>' : `#include <normal_fragment_maps>
      { float a0 = kLump(vSoil.xy); vec2 kg = vec2(kLump(vSoil.xy + vec2(0.012, 0.0)) - a0, kLump(vSoil.xy + vec2(0.0, 0.012)) - a0); normal = normalize(normal - (viewMatrix * vec4(kg.x, 0.0, kg.y, 0.0)).xyz * 4.0); }`);
  }; return m;
}
