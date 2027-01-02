// t292: common bugs going down in first person. The `warp` that made the map's pictures (game/bugFall.ts) bends the model itself, but only once for each kind: ten pictures of the movement,
// made bit by bit while the match runs. After that a falling bug is one plain mesh between two of them, so many can fall at a time.
import * as THREE from 'three';
import { BUG_FALL, BUG_FRAMES, bugAt, type BugBeat, type BugFall, type P3 } from '../game/bugFall';
import { between } from './bossFall3d';
import type { Vfx3D } from './vfx3d';
import { leftIndex } from './limbs3d';

interface Kind { /** the pictures: one geometry from each to the next */ geos: THREE.BufferGeometry[]; /** t293: the same without what was shot off: gone x 16 + which */ bare: Map<number, THREE.BufferGeometry>; rest: Float32Array; u: Float32Array; v: Float32Array; n: number; pos: Float32Array[]; nor: Float32Array[]; /** points done, all pictures together */ done: number; s: P3; c: P3; src: THREE.BufferGeometry; mat: THREE.Material; tall: number; free: Body[] }
interface Body { m: THREE.Mesh; f: { value: number }; id: string }
const EPS = 0.02;

export class BugFalls3d {
  private kinds = new Map<string, Kind>(); private live = new Map<number, { f: BugFall; b: Body }>();
  constructor(private scene: THREE.Scene, /** m per map px */ private S: number, private ground: (x: number, y: number) => number, private shadows: boolean) {}
  /** How it looks alive: `geo` as it stands on the ground, and its skin. Without painted skin (its file isn't here yet) there is nothing to bend. */
  learn(id: string, geo: THREE.BufferGeometry, skin: THREE.Material) {
    const K = BUG_FALL[id], u = skin.userData.creature as { map?: THREE.Texture; relief?: THREE.Texture; orm?: THREE.Texture; shine?: THREE.Texture; both?: boolean } | undefined, old = this.kinds.get(id); if (!K || !u?.map || old?.src === geo) return; if (old) this.forget(old);
    const P = geo.getAttribute('position'), Q = geo.getAttribute('normal'), n = P.count, [lo, hi] = (K.near ?? K).box; geo.computeBoundingBox(); const B = geo.boundingBox!, d = B.getSize(new THREE.Vector3()), c = B.getCenter(new THREE.Vector3());
    const r: P3 = [(hi[0] - lo[0]) / d.x, (hi[1] - lo[1]) / d.z, (hi[2] - lo[2]) / d.y], mid = Math.cbrt(r[0] * r[1] * r[2]), R = r.map((q) => Math.max(mid * 0.87, Math.min(mid * 1.15, q))) as P3, C: P3 = [(lo[0] + hi[0]) / 2 - c.x * R[0], (lo[1] + hi[1]) / 2 + c.z * R[1], lo[2] - B.min.y * R[2]];
    const rest = new Float32Array(n * 3), U = new Float32Array(n * 3), V = new Float32Array(n * 3), N = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      rest[i * 3] = P.getX(i) * R[0] + C[0]; rest[i * 3 + 1] = -P.getZ(i) * R[1] + C[1]; rest[i * 3 + 2] = P.getY(i) * R[2] + C[2]; N.fromBufferAttribute(Q, i).normalize(); t1.set(Math.abs(N.y) > 0.8 ? 1 : 0, Math.abs(N.y) > 0.8 ? 0 : 1, 0).cross(N).normalize(); t2.crossVectors(N, t1);
      for (const [o, t] of [[U, t1], [V, t2]] as const) { o[i * 3] = t.x * R[0] * EPS; o[i * 3 + 1] = -t.z * R[1] * EPS; o[i * 3 + 2] = t.y * R[2] * EPS; }
    }
    const mat = new THREE.MeshStandardMaterial({ map: u.map, normalMap: u.relief ?? null, roughnessMap: u.orm ?? null, metalnessMap: u.orm ?? null, emissiveMap: null, roughness: u.orm ? 1 : 0.55, metalness: u.orm ? 1 : 0, side: u.both ? THREE.DoubleSide : THREE.FrontSide }); mat.envMapIntensity = 0.85; mat.name = 'bugfall'; // (whatever glowed on it has gone out)
    this.kinds.set(id, { geos: [], bare: new Map(), rest, u: U, v: V, n, pos: Array.from({ length: BUG_FRAMES }, () => new Float32Array(n * 3)), nor: Array.from({ length: BUG_FRAMES }, () => new Float32Array(n * 3)), done: 0, s: [1 / R[0], 1 / R[1], 1 / R[2]], c: C, src: geo, mat, tall: d.y, free: [] });
  }
  /** Some more of the pictures, `ms` milliseconds at most. */
  prepare(ms: number) {
    for (const [id, K] of this.kinds) {
      const all = K.n * BUG_FRAMES; if (K.done >= all) continue; const w = (BUG_FALL[id].near ?? BUG_FALL[id]).warp, [sx, sy, sz] = K.s, C = K.c, { rest: r, u, v } = K, a: P3 = [0, 0, 0], b: P3 = [0, 0, 0], e: P3 = [0, 0, 0], t0 = performance.now();
      while (K.done < all) {
        const k = Math.floor(K.done / K.n), q = k / (BUG_FRAMES - 1), pos = K.pos[k], nor = K.nor[k], from = K.done % K.n, to = Math.min(K.n, from + 400);
        for (let i = from * 3; i < to * 3; i += 3) {
          a[0] = r[i]; a[1] = r[i + 1]; a[2] = r[i + 2]; w(a, q); pos[i] = (a[0] - C[0]) * sx; pos[i + 1] = (a[2] - C[2]) * sz; pos[i + 2] = -(a[1] - C[1]) * sy;
          b[0] = r[i] + u[i]; b[1] = r[i + 1] + u[i + 1]; b[2] = r[i + 2] + u[i + 2]; w(b, q); e[0] = r[i] + v[i]; e[1] = r[i + 1] + v[i + 1]; e[2] = r[i + 2] + v[i + 2]; w(e, q);
          const ux = (b[0] - a[0]) * sx, uy = (b[2] - a[2]) * sz, uz = -(b[1] - a[1]) * sy, vx = (e[0] - a[0]) * sx, vy = (e[2] - a[2]) * sz, vz = -(e[1] - a[1]) * sy, x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, L = Math.hypot(x, y, z); if (L > 1e-9) { nor[i] = x / L; nor[i + 1] = y / L; nor[i + 2] = z / L; } else nor[i + 1] = 1;
        }
        K.done += to - from; if (performance.now() - t0 > ms) break;
      }
      if (K.done >= all) { // from each picture to the next: they share what they can
        const A = K.pos.map((p) => new THREE.BufferAttribute(p, 3)), N = K.nor.map((p) => new THREE.BufferAttribute(p, 3)), uv = K.src.getAttribute('uv').clone(), ix = K.src.index?.clone() ?? null; K.rest = K.u = K.v = new Float32Array(0);
        for (let i = 0; i < BUG_FRAMES - 1; i++) { const g = new THREE.BufferGeometry(); g.setAttribute('position', A[i]); g.setAttribute('normal', N[i]); g.setAttribute('aP2', A[i + 1]); g.setAttribute('aN2', N[i + 1]); g.setAttribute('uv', uv); g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, K.tall / 2, 0), 2.2); K.geos.push(g); }
      }
      return;
    }
  }
  ready(id: string) { return !!this.kinds.get(id)?.geos.length; }
  /** False = it breaks as before. `k` = how large it is drawn. */
  start(f: BugFall, k: number): boolean {
    const K = this.kinds.get(f.id); if (!K?.geos.length) return false; let b = K.free.pop();
    if (!b) { const v = { value: 0 }, mat = between(K.mat.clone(), v, 'bossfall'), m = new THREE.Mesh(K.geos[0], mat); m.name = 'bugfall'; m.castShadow = this.shadows; m.receiveShadow = true; m.rotation.order = 'YZX'; if (this.shadows) m.customDepthMaterial = between(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), v, 'bossfall-shade'); b = { m, f: v, id: f.id }; }
    b.m.scale.setScalar(k); (b.m.material as THREE.MeshStandardMaterial).color.setHex(f.burn ? 0x4a3a30 : 0xffffff); this.scene.add(b.m); this.live.set(f.seq, { f, b }); this.place(f, b); return true;
  }
  private bare(K: Kind, i: number, gone: number): THREE.BufferGeometry {
    const ix = leftIndex(K.src, gone); if (!ix) return K.geos[i]; const key = gone * 16 + i, old = K.bare.get(key); if (old) return old; const s = K.geos[i], g = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(s.attributes)) g.setAttribute(k, a); g.setIndex(ix); g.boundingSphere = s.boundingSphere; K.bare.set(key, g); return g;
  }
  private place(f: BugFall, b: Body) {
    const K = this.kinds.get(f.id)!, p = bugAt(f), q = Math.max(0, p.q) * (BUG_FRAMES - 1), i = Math.min(BUG_FRAMES - 2, Math.floor(q)), u = b.m.scale.x * K.s[0], d = p.run * u, x = f.x * this.S + Math.cos(f.a) * d + f.dx * d * 0.3, z = f.y * this.S + Math.sin(f.a) * d + f.dy * d * 0.3;
    b.m.geometry = f.gone ? this.bare(K, i, f.gone) : K.geos[i]; b.f.value = q - i; b.m.rotation.set(0, -f.a, 0); b.m.position.set(x, this.ground(x / this.S, z / this.S) + K.c[2] * K.s[2] * b.m.scale.x - (1 - p.k) * K.tall * b.m.scale.x * 0.8, z);
  }
  sync(list: readonly BugFall[]) { for (const [id, o] of this.live) if (!list.includes(o.f)) { this.scene.remove(o.b.m); this.kinds.get(o.b.id)?.free.push(o.b); this.live.delete(id); } else this.place(o.f, o.b); }
  /** Where a beat of it happens, and how wide it is (m). */
  spot(f: BugFall, b: BugBeat): { x: number; y: number; z: number; r: number } | null { const o = this.live.get(f.seq); if (!o) return null; const K = this.kinds.get(f.id)!, u = o.b.m.scale.x * K.s[0], p = o.b.m.position; return { x: p.x + Math.cos(f.a) * b.x * u, y: p.y, z: p.z + Math.sin(f.a) * b.x * u, r: 1.5 * u * b.r }; }
  get n() { return this.live.size; }
  /** For the patches of dark under them on phones (mobShade.ts): where, which way, how long and wide (m). */
  *shades(): Iterable<{ x: number; z: number; ang: number; hl: number; hw: number }> { for (const { f, b } of this.live.values()) { const p = b.m.position, k = b.m.scale.x * bugAt(f).k; if (k > 0.1) yield { x: p.x, z: p.z, ang: f.a, hl: 0.72 * k, hw: 0.6 * k }; } }
  private forget(K: Kind) { for (const [id, o] of this.live) if (this.kinds.get(o.b.id) === K) { this.scene.remove(o.b.m); K.free.push(o.b); this.live.delete(id); } for (const g of [...K.geos, ...K.bare.values()]) g.dispose(); for (const b of K.free) { (b.m.material as THREE.Material).dispose(); b.m.customDepthMaterial?.dispose(); } K.mat.dispose(); }
  dispose() { for (const K of [...this.kinds.values()]) this.forget(K); this.kinds.clear(); }
}
/** What flies off it at one of its moments. */
export function bugBeat3d(fx: Vfx3D, id: string, b: BugBeat, s: { x: number; y: number; z: number; r: number }, wet: boolean, burst: (x: number, y: number, z: number, c: number, n: number, sp?: number) => void) {
  const { x, y, z, r } = s, R = Math.random;
  if (b.k === 'thud') { for (let i = 0, N = fx.many(7); i < N; i++) { const a = (i / N) * 6.283 + R() * 0.6, v = 1 + r; fx.emit('smoke', { x: x + Math.cos(a) * r * 0.5, y: y + 0.1, z: z + Math.sin(a) * r * 0.5, vx: Math.cos(a) * v, vy: 0.4, vz: Math.sin(a) * v, life: 0.6 + R() * 0.5, s0: 0.15 + r * 0.15, s1: 0.5 + r * 0.5, a: 0.4, drag: 2.4, ...(wet ? { r: 0.87, g: 0.95, b: 1 } : { r: 0.66, g: 0.57, b: 0.42 }) }); } }
  else if (b.k === 'goo') {
    const c = id === 'brood' ? [0.88, 0.62, 0.14] : id === 'mender' ? [0.2, 0.9, 0.34] : [0.85, 0.4, 0.1]; burst(x, y + r * 0.5, z, id === 'brood' ? 0xe0a52c : id === 'mender' ? 0x4dff86 : 0xd8681c, Math.ceil(12 * b.r), 1.2);
    for (let i = 0, N = fx.many(34 * b.r); i < N; i++) { const a = R() * 6.283, v = (0.8 + R() * 1.8) * r, h = 2 + R() * 2.6, k = 0.7 + R() * 0.4; fx.emit('drop', { x, y: y + r * 0.5, z, vx: Math.cos(a) * v, vy: h, vz: Math.sin(a) * v, life: h / 5, s0: 0.05 + R() * 0.1, s1: 0.04, grav: 11, r: c[0] * k, g: c[1] * k, b: c[2] * k, a: 0.95 }); }
  } else if (b.k === 'smoke') { for (let i = 0, N = fx.many(16); i < N; i++) { const a = R() * 6.283, v = 0.4 + R() * 0.8; fx.emit('smoke', { x: x + Math.cos(a) * 0.3, y: y + 0.3, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: 0.5 + R() * 0.8, vz: Math.sin(a) * v, life: 1.4 + R() * 1.4, s0: 0.3, s1: 1.5 + R(), a: 0.34, drag: 1.4, r: 0.8, g: 0.78, b: 0.72 }); } }
  else { const c = id === 'rift_lancer' ? 0xb98aff : 0x9ff4ff; burst(x, y + r * 0.5, z, c, Math.ceil(12 * b.r), 1.4); burst(x, y + r * 0.6, z, 0xffffff, 4, 1.8); }
}
