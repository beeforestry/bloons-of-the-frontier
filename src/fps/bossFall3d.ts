// t282: a big boss's last moments in first person. The same `warp` that made the map's pictures (game/bossFall.ts) bends the model you were just fighting, on the
// processor: some 10,000 points (4,500 on phones), eleven times a second, a few of them each frame; the graphics card fills in between. What lies there afterwards costs nothing.
import * as THREE from 'three';
import { bossAt, type Beat, type BossAt, type BossFall, type FallKind, type P3 } from '../game/bossFall';
import type { Vfx3D } from './vfx3d';
import { leftIndex, lostNode } from './limbs3d';

/** One mesh of it: where its points were (units of the death) and the two directions along its skin. */
interface Skin { geo: THREE.BufferGeometry; mat: THREE.Material; rest: Float32Array; u: Float32Array; v: Float32Array; /** the next picture of it, being made: how far */ pos: Float32Array; nor: Float32Array; done: number; n: number; w: (p: P3, q: number) => void; shade: THREE.Material }
interface One { f: BossFall; g: THREE.Group; skins: Skin[]; /** model units per unit of the death: ahead, to the side, up */ s: P3; c: P3; at: number; f3: { value: number }; trail: number }
const EPS = 0.02, /** s between two pictures of the movement; it is shown this much late */ STEP = 0.09;
/** The body between two pictures of it. */
export function between(m: THREE.Material, f: { value: number }, key: string) {
  m.onBeforeCompile = (sh) => { sh.uniforms.uF3 = f; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uF3; attribute vec3 aP2; attribute vec3 aN2;').replace('#include <begin_vertex>', 'vec3 transformed = mix(position, aP2, uF3);').replace('#include <beginnormal_vertex>', 'vec3 objectNormal = mix(normal, aN2, uF3);'); }; m.customProgramCacheKey = () => key; return m;
}

/** Which side of the tear a point is on (as in art_src/topdown/fallen.py). */
const side = (K: FallKind, x: number, y: number, z: number) => x > K.tear! + 0.1 * Math.sin(Math.atan2(z - (K.axis ?? 0), y) * 7);

export class BossFalls3d {
  private live = new Map<number, One>();
  constructor(private scene: THREE.Scene, /** m per map px */ private S: number, private ground: (x: number, y: number) => number) {}
  /** False = nothing to bend (its model isn't here yet): it breaks as before. `k` = how large it is drawn; a blimp's `h` comes in as the height of its middle. */
  start(f: BossFall, tpl: THREE.Object3D, k: number): boolean {
    const box = new THREE.Box3(), K = f.kind, [lo, hi] = (K.near ?? K).box, ms: THREE.Mesh[] = [], v = new THREE.Vector3(); tpl.updateMatrixWorld(true); tpl.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.getAttribute('position') && !(f.gone && lostNode(m, tpl, f.gone))) ms.push(m); }); if (!ms.length) return false;
    for (const m of ms) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)); }
    const d = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), r: P3 = [(hi[0] - lo[0]) / d.x, (hi[1] - lo[1]) / d.z, (hi[2] - lo[2]) / d.y]; // the two models of it aren't cut to quite the same measure
    const mid = Math.cbrt(r[0] * r[1] * r[2]), R = r.map((q) => Math.max(mid * 0.87, Math.min(mid * 1.15, q))) as P3, C: P3 = [(lo[0] + hi[0]) / 2 - c.x * R[0], (lo[1] + hi[1]) / 2 + c.z * R[1], K.air ? (lo[2] + hi[2]) / 2 - c.y * R[2] : lo[2] - box.min.y * R[2]];
    const g = new THREE.Group(), skins: Skin[] = [], f3 = { value: 0 }, n = new THREE.Vector3(), N = new THREE.Matrix3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
    for (const m of ms) {
      const P = m.geometry.getAttribute('position'), Q = m.geometry.getAttribute('normal'), cnt = P.count, rest = new Float32Array(cnt * 3), U = new Float32Array(cnt * 3), V = new Float32Array(cnt * 3), pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3); N.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < cnt; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); rest[i * 3] = v.x * R[0] + C[0]; rest[i * 3 + 1] = -v.z * R[1] + C[1]; rest[i * 3 + 2] = v.y * R[2] + C[2];
        if (Q) n.fromBufferAttribute(Q, i).applyMatrix3(N).normalize(); else n.set(0, 1, 0); t1.set(Math.abs(n.y) > 0.8 ? 1 : 0, Math.abs(n.y) > 0.8 ? 0 : 1, 0).cross(n).normalize(); t2.crossVectors(n, t1); // t1 x t2 = n
        for (const [o, t] of [[U, t1], [V, t2]] as const) { o[i * 3] = t.x * R[0] * EPS; o[i * 3 + 1] = -t.z * R[1] * EPS; o[i * 3 + 2] = t.y * R[2] * EPS; } pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z; nor[i * 3] = n.x; nor[i * 3 + 1] = n.y; nor[i * 3 + 2] = n.z;
      }
      const geo = new THREE.BufferGeometry(); for (const a of ['uv', 'uv1', 'color']) { const q = m.geometry.getAttribute(a); if (q) geo.setAttribute(a, q.clone()); } geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aP2', new THREE.BufferAttribute(pos.slice(), 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute('aN2', new THREE.BufferAttribute(nor.slice(), 3).setUsage(THREE.DynamicDrawUsage));
      const ix = leftIndex(m.geometry, f.gone) ?? m.geometry.index; if (K.tear == null) geo.setIndex(ix ? ix.clone() : null); else { const out: number[] = [], L = ix ? ix.count : cnt, at = (i: number) => (ix ? ix.getX(i) : i), on = Uint8Array.from({ length: cnt }, (_, i) => (side(K, rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]) ? 1 : 0)); for (let i = 0; i < L; i += 3) { const a = at(i), b = at(i + 1), e = at(i + 2); if (on[a] === on[b] && on[b] === on[e]) out.push(a, b, e); } geo.setIndex(out); }
      const src = Array.isArray(m.material) ? m.material[0] : m.material, mat = between(src.clone(), f3, 'bossfall'), cut = (src as THREE.MeshStandardMaterial).alphaTest > 0, shade = between(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, ...(cut ? { map: (src as THREE.MeshStandardMaterial).map, alphaTest: src.alphaTest } : {}) }), f3, 'bossfall-shade'); if (K.tear != null || K.air) mat.side = THREE.DoubleSide; // (one sees into it)
      const o = new THREE.Mesh(geo, mat); o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.customDepthMaterial = shade; g.add(o); skins.push({ geo, mat, shade, rest, u: U, v: V, pos: new Float32Array(cnt * 3), nor: new Float32Array(cnt * 3), done: 0, n: cnt, w: K.near?.part?.test(m.name || m.parent?.name || '') ? K.near.partWarp! : (K.near ?? K).warp });
    }
    if (K.air) f.h -= (lo[2] + hi[2]) / 2 / R[2] * k; g.scale.setScalar(k); this.scene.add(g); const one: One = { f, g, skins, s: [1 / R[0], 1 / R[1], 1 / R[2]], c: C, at: 0, f3, trail: 0 }; this.live.set(f.seq, one); return true;
  }
  /** Points `from` to `to` of one skin as they are at `q`, into the picture being made. */
  private bend(o: One, s: Skin, q: number, from: number, to: number) {
    const w = s.w, a: P3 = [0, 0, 0], b: P3 = [0, 0, 0], c: P3 = [0, 0, 0], [sx, sy, sz] = o.s, C = o.c, { rest: r, u, v, pos, nor } = s;
    for (let i = from * 3; i < to * 3; i += 3) {
      a[0] = r[i]; a[1] = r[i + 1]; a[2] = r[i + 2]; w(a, q); pos[i] = (a[0] - C[0]) * sx; pos[i + 1] = (a[2] - C[2]) * sz; pos[i + 2] = -(a[1] - C[1]) * sy;
      b[0] = r[i] + u[i]; b[1] = r[i + 1] + u[i + 1]; b[2] = r[i + 2] + u[i + 2]; w(b, q); c[0] = r[i] + v[i]; c[1] = r[i + 1] + v[i + 1]; c[2] = r[i + 2] + v[i + 2]; w(c, q);
      const ux = (b[0] - a[0]) * sx, uy = (b[2] - a[2]) * sz, uz = -(b[1] - a[1]) * sy, vx = (c[0] - a[0]) * sx, vy = (c[2] - a[2]) * sz, vz = -(c[1] - a[1]) * sy, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, L = Math.hypot(x, y, z); if (L > 1e-9) { nor[i] = x / L; nor[i + 1] = y / L; nor[i + 2] = z / L; } else { nor[i] = 0; nor[i + 1] = 1; nor[i + 2] = 0; }
    }
  }
  /** Bring the skin to time `t` of the movement: between two pictures of it, while the next one is made bit by bit, so no frame has much to do. */
  private flow(o: One, t: number) {
    const end = o.f.kind.move, Q = (n: number) => Math.min(1, (n * STEP) / end), last = Math.ceil(end / STEP), s = Math.min(last, Math.floor(t / STEP)); o.f3.value = s >= last ? 1 : (t - s * STEP) / STEP;
    const turn = (n: number) => { for (const k of o.skins) { if (k.done < k.n) this.bend(o, k, Q(n), k.done, k.n); k.done = 0; const A = k.geo.getAttribute('position') as THREE.BufferAttribute, B = k.geo.getAttribute('aP2') as THREE.BufferAttribute, E = k.geo.getAttribute('normal') as THREE.BufferAttribute, F = k.geo.getAttribute('aN2') as THREE.BufferAttribute, p = A.array as Float32Array, q = E.array as Float32Array; A.array = B.array; E.array = F.array; B.array = k.pos; F.array = k.nor; k.pos = p; k.nor = q; A.needsUpdate = B.needsUpdate = E.needsUpdate = F.needsUpdate = true; } };
    if (s > o.at + 3) { for (const k of o.skins) k.done = 0; o.at = s - 2; } while (o.at < s && o.at < last) { o.at++; turn(o.at); } // (o.at = the picture it moves towards)
    if (o.at < last) for (const k of o.skins) { const to = Math.min(k.n, Math.ceil(k.n * Math.min(1, o.f3.value * 1.15 + 0.1))); if (to > k.done) { this.bend(o, k, Q(o.at + 1), k.done, to); k.done = to; } }
  }
  /** Where it is, in metres: the ground under it, how long a unit of the death is, and how high its middle is (a blimp's; else 0.5 units up). */
  private at(o: One): { p: BossAt; gh: number; u: number; mid: number } { const p = bossAt({ ...o.f, t: Math.max(0, o.f.t - STEP) }, this.S), u = o.g.scale.x * o.s[0], gh = this.ground(p.x, p.y), down = Math.max(0, Math.min(1, (p.q - 0.5) / 0.35)); return { p, gh, u, mid: gh + p.h + (o.f.kind.air ? (o.f.kind.axis ?? 0) * (1 - 0.8 * down) : 0.5) * u }; }
  sync(list: readonly BossFall[], dt: number, fx: Vfx3D, quiet: boolean) {
    for (const [id, o] of this.live) if (!list.includes(o.f)) { this.drop(o); this.live.delete(id); }
    for (const o of this.live.values()) {
      this.flow(o, o.f.t); const { p, gh, u, mid } = this.at(o), tall = (o.f.kind.box[1][2] - o.f.kind.box[0][2]) * u; o.g.rotation.order = 'YZX'; o.g.rotation.set(p.roll, -p.yaw, 0);
      // the axis of a blimp is its middle: it rolls round that
      const ax = o.f.kind.air ? (o.f.kind.axis ?? 0) * u * (1 - p.q) : 0; o.g.position.set(p.x * this.S, gh + p.h + o.c[2] * o.s[2] * o.g.scale.x + ax * (1 - Math.cos(p.roll)) - (1 - p.k) * tall * 0.75, p.y * this.S); if (dt <= 0 || quiet || (o.trail -= dt) > 0) continue;
      o.trail = 0.05; const r = Math.random, X = p.x * this.S, Z = p.y * this.S, id = o.f.id, ca = Math.cos(p.yaw), sa = Math.sin(p.yaw), left = 1 - Math.max(0, o.f.t - o.f.kind.move) / o.f.kind.lie;
      if (id === 'boss_zeppelin' && p.q < 0.68) { const b = -3 * u * (1 - 0.15 * p.q); fx.emit('smoke', { x: X + ca * b, y: mid, z: Z + sa * b, vx: -ca * 9 + (r() - 0.5) * 3, vy: (r() - 0.5) * 2, vz: -sa * 9 + (r() - 0.5) * 3, life: 0.5, s0: 0.5, s1: 1.9, a: 0.5, drag: 2, r: 0.91, g: 0.88, b: 0.83 }); }
      else if (id === 'bile_titan' && p.q > 0.5 && r() < 0.5 * left) { const a = r() * 6.283, d = (1 + r() * 1.8) * u; fx.emit('smoke', { x: X + Math.cos(a) * d, y: gh + 0.2, z: Z + Math.sin(a) * d, vx: 0, vy: 0.9, vz: 0, life: 1, s0: 0.3, s1: 1.3, a: 0.35, drag: 1, r: 0.66, g: 0.85, b: 0.35 }); }
      else if (o.f.kind.smoke && p.q > 0.6) { const sm = o.f.kind.smoke; if (r() < 0.6 * left) fx.emit('smoke', { x: X + (ca * sm[0] + sa * sm[1] + r() - 0.5) * u, y: mid + u * 0.3, z: Z + (sa * sm[0] - ca * sm[1] + r() - 0.5) * u, vx: 0.3, vy: 1.6, vz: 0, life: 2, s0: 0.5, s1: 2.2, a: 0.4, drag: 0.5, r: 0.18, g: 0.16, b: 0.16 }); }
    }
  }
  /** Where a beat of it happens: x, height, z (m), how wide it is, and the ground there. */
  spot(f: BossFall, b: Beat): { x: number; y: number; z: number; r: number; gh: number } | null {
    const o = this.live.get(f.seq); if (!o) return null; const { p, gh, u, mid } = this.at(o), ca = Math.cos(p.yaw), sa = Math.sin(p.yaw), X = p.x * this.S + (ca * b.x + sa * b.y) * u, Z = p.y * this.S + (sa * b.x - ca * b.y) * u; return { x: X, y: mid, z: Z, r: 2.3 * u * b.r, gh };
  }
  private drop(o: One) { this.scene.remove(o.g); for (const s of o.skins) { s.geo.dispose(); s.mat.dispose(); s.shade.dispose(); } }
  get n() { return this.live.size; }
  dispose() { for (const o of this.live.values()) this.drop(o); this.live.clear(); }
}
/** What flies off it at one of its moments. */
export function beat3d(fx: Vfx3D, b: Beat, s: { x: number; y: number; z: number; r: number; gh: number }, wet: boolean, burst: (x: number, y: number, z: number, c: number, n: number, sp?: number) => void) {
  const { x, y, z, r, gh } = s, q = Math.random, ring = (n: number, c: number, sp: number, a: number, size: number, up = 0.5) => { for (let i = 0, N = fx.many(n); i < N; i++) { const t = (i / N) * 6.283 + q() * 0.5, v = sp * (0.7 + q() * 0.6); fx.emit('smoke', { x: x + Math.cos(t) * r * 0.5, y: gh + 0.25, z: z + Math.sin(t) * r * 0.5, vx: Math.cos(t) * v, vy: up, vz: Math.sin(t) * v, life: 1.1 + q() * 0.8, s0: size * 0.4, s1: size * 1.5, a, drag: 2.2, r: (c >> 16) / 255, g: ((c >> 8) & 255) / 255, b: (c & 255) / 255 }); } };
  if (b.k === 'thud') { ring(b.r > 0.8 ? 26 : 12, wet ? 0xdff3ff : 0xa8916c, 3 + r * 1.5, 0.55, 0.8 + r * 0.3); burst(x, gh + 0.4, z, wet ? 0xdff3ff : 0x6e5a40, b.r > 0.8 ? 22 : 9, 1.3); if (!wet && b.r > 0.8) fx.mark('crack', x, gh, z, r * 0.6, r * 0.95, 14, 0.7); }
  else if (b.k === 'bile') { ring(b.r > 0.8 ? 22 : 8, 0xa8d85a, 2 + r, 0.5, 0.8 + r * 0.25, 2.4); for (let i = 0; i < (b.r > 0.8 ? 4 : 1); i++) burst(x + (q() - 0.5) * r * 0.5, y + 0.4 * r * q(), z + (q() - 0.5) * r * 0.5, i % 2 ? 0x8fd42c : 0xc8ff5a, b.r > 0.8 ? 16 : 8, 1.6); for (let i = 0, N = fx.many(b.r > 0.8 ? 90 : 26); i < N; i++) { const t = q() * 6.283, v = (0.6 + q() * 1.6) * r, h = (b.r > 0.8 ? 6 : 3.5) + q() * 6, k = 0.7 + q() * 0.5; fx.emit('drop', { x: x + Math.cos(t) * r * 0.35 * q(), y: y + 0.4, z: z + Math.sin(t) * r * 0.35 * q(), vx: Math.cos(t) * v, vy: h, vz: Math.sin(t) * v, life: h / 5.5, s0: 0.16 + q() * 0.3, s1: 0.12, grav: 12, r: 0.56 * k, g: 0.9 * k, b: 0.14, a: 0.95, delay: q() * 0.12 }); }
    if (!wet) fx.mark('splash', x, gh, z, r * 0.45, r * (b.r > 0.8 ? 1 : 0.7), 14, 0.9, 0x86d42a); }
  else if (b.k === 'fire') fx.explosion(x, y, z, Math.max(0.8, r * 0.7), true, 0.9, gh);
  else if (b.k === 'sparks' || b.k === 'rip') { fx.explosion(x, y, z, Math.max(0.6, r * 0.35), true, 0.8, gh); burst(x, y, z, 0xffc060, 12, 1.5); }
  else if (b.k === 'silk') for (let i = 0, N = fx.many(16); i < N; i++) { const t = (i / N) * 6.283, h = q() * 2; fx.emit('streak', { x: x + Math.cos(t) * r, y: y + h, z: z + Math.sin(t) * r, vx: -Math.cos(t) * r * 2.4, vy: (1 - h) * 0.8, vz: -Math.sin(t) * r * 2.4, life: 0.35, s0: 0.05, s1: 0.03, a: 0.9, r: 0.93, g: 0.95, b: 0.96 }); }
}
