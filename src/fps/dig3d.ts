// t300: the Changa in first person: the ridge of earth it pushes up as it comes for you, the clods that fly where it goes in and out, and how its body tips into the ground or lies on its
// back. One instanced heap for all the earth, whatever number of them dig. Rules: game/digger.ts. The cracks where it will come up are drawn with the other warnings (Danger3D).
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { buried, DIG } from '../game/digger';
import { assetUrl } from '../assetUrl';
import { HEAP } from './heapMesh';
import type { Vfx3D } from './vfx3d';

/** A heap of broken earth, 2 m wide and 0.5 high: modelled and painted by art_src/topdown/heap3d.py (580 faces, 4 KB and a 9 KB picture). */
function heapGeo(): THREE.BufferGeometry {
  const raw = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer, q = new Int16Array(raw(HEAP.pos)), n = q.length / 3, P = new Float32Array(n * 3), U = new Float32Array(n * 2), g = new THREE.BufferGeometry();
  for (let i = 0; i < n; i++) { const [x, y, z] = [0, 1, 2].map((k) => (q[i * 3 + k] * 1.5) / 32767); P.set([x, z, -y], i * 3); U.set([x / HEAP.wide + 0.5, y / HEAP.wide + 0.5], i * 2); }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw(HEAP.face)), 1)); g.computeVertexNormals(); return g;
}
const Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0), smooth = (t: number) => t * t * (3 - 2 * t);
export class Dig3d {
  private heaps: THREE.InstancedMesh; private D = new THREE.Object3D(); private C = new THREE.Color(); private n = 0; private was = new WeakMap<Enemy, string>(); private tex = new THREE.TextureLoader().load(assetUrl('assets/fx/dig_heap.webp'));
  constructor(private scene: THREE.Scene, private low: boolean) {
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4; this.heaps = new THREE.InstancedMesh(heapGeo(), new THREE.MeshLambertMaterial({ map: this.tex }), DIG.heaps + 24); this.heaps.name = 'dig-heaps'; this.heaps.count = 0; this.heaps.frustumCulled = false; this.heaps.receiveShadow = true; this.heaps.setColorAt(0, this.C); scene.add(this.heaps);
  }
  /** Heaps drawn last frame, for tests. */
  get live() { return this.n; }
  private put(x: number, y: number, z: number, w: number, h: number, turn: number, dark: number) {
    if (this.n >= DIG.heaps + 24) return; const D = this.D; D.position.set(x, y, z); D.rotation.set(0, turn, 0); D.scale.set(w * 0.56, h, w * 0.52); D.updateMatrix(); this.heaps.setMatrixAt(this.n, D.matrix); this.heaps.setColorAt(this.n++, this.C.setRGB(dark, dark, dark));
  }
  /** Its body, once it stands where it stands: nose down into the hole, out of it again, on its back. `tall` = how high it is drawn. */
  static pose(g: Game, e: Enemy, D: THREE.Object3D, tall: number, long: number) {
    const d = e.dig; if (!d) return; const z = g.diggers.depth(e);
    if (d.s === 'dive' || d.s === 'up') { D.rotateOnAxis(Z, -0.62 * Math.sin(Math.min(1, z * 1.4) * 1.57) * (d.s === 'up' ? -1 : 1)); D.position.y -= z * (tall * 1.25 + long * 0.3); D.position.x += Math.sin(g.time * 47) * 0.02 * (1 - z); }
    else if (d.s === 'flung') { const t = d.t, left = d.dur - t, up = Math.min(1, t / 0.45), over = left < 0.35 ? smooth(Math.max(0, left / 0.35)) : smooth(up); D.position.y += Math.sin(up * Math.PI) * 1.3 * (t < 0.45 ? 1 : 0) + over * tall * 0.92; D.rotateOnAxis(X, Math.PI * over + (t > 0.45 && left > 0.35 ? Math.sin(t * 15) * 0.09 : 0)); }
  }
  private clods(fx: Vfx3D, x: number, y: number, z: number, n: number, k: number) {
    const R = Math.random; for (let i = 0, N = fx.many(n); i < N; i++) { const a = R() * 6.283, v = (0.6 + R() * 2.2) * k, h = (2 + R() * 3) * k, c = 0.7 + R() * 0.5; fx.emit('drop', { x: x + Math.cos(a) * 0.3, y: y + 0.1, z: z + Math.sin(a) * 0.3, vx: Math.cos(a) * v, vy: h, vz: Math.sin(a) * v, life: h / 5.2, s0: 0.05 + R() * 0.12, s1: 0.05, grav: 11, r: 0.34 * c, g: 0.23 * c, b: 0.13 * c, a: 1 }); }
    for (let i = 0, N = fx.many(n * 0.4); i < N; i++) { const a = R() * 6.283, v = 0.5 + R() * 1.4 * k; fx.emit('smoke', { x, y: y + 0.2, z, vx: Math.cos(a) * v, vy: 0.5 + R(), vz: Math.sin(a) * v, life: 0.6 + R() * 0.7, s0: 0.3 * k, s1: 1.1 * k, a: 0.42, drag: 2, r: 0.62, g: 0.5, b: 0.35 }); }
  }
  /** Every frame. S = metres per map px, h = ground height. */
  sync(g: Game, S: number, cam: THREE.Camera, h: (x: number, y: number) => number, fx: Vfx3D, dt: number) {
    this.n = 0; const cx = cam.position.x, cz = cam.position.z, far = this.low ? 45 : 80, L = g.diggers.heaps;
    for (const q of L) { const x = q.x * S, z = q.y * S; if ((x - cx) ** 2 + (z - cz) ** 2 > far * far) continue; const t = g.time - q.at, k = q.k * Math.min(1, 0.35 + t * 4) * Math.min(1, Math.max(0, (DIG.last - t) / 2)); if (k > 0.02) this.put(x, h(q.x, q.y) - 0.05, z, 0.95 * (0.6 + 0.4 * q.k), 0.75 * k, q.n * 2.4, 0.86 + 0.28 * ((q.n * 0.618) % 1)); }
    for (const list of [g.enemies, g.allies]) for (const e of list) {
      if (!e.dig || !e.alive) { if (e.data.digger) this.was.delete(e); continue; } const x = e.x * S, z = e.y * S; if ((x - cx) ** 2 + (z - cz) ** 2 > far * far) continue; const y = h(e.x, e.y), s = e.dig.s;
      if (this.was.get(e) !== s) { this.was.set(e, s); if (s === 'dive') this.clods(fx, x, y, z, 12, 0.7); else if (s === 'up' || s === 'flung') this.clods(fx, x, y, z, 34, 1.25); else if (s === 'under') this.clods(fx, x, y, z, 14, 0.8); }
      if (s === 'dive' && dt > 0 && Math.random() < dt * 22) this.clods(fx, x + Math.cos(e.ang) * 0.5, y, z + Math.sin(e.ang) * 0.5, 2, 0.8);
      if (!buried(e)) continue; const shake = s === 'crack' ? 0.08 : 0.03, b = s === 'crack' ? 0.95 + 0.25 * (e.dig.t / e.dig.dur) : 1; // the earth over it, alive
      for (let i = 0; i < 4; i++) { const a = e.ang + Math.PI, o = i * 0.42, j = Math.sin(g.time * 38 + i * 2 + e.uid) * shake; this.put(x + Math.cos(a) * o + j, y - 0.04, z + Math.sin(a) * o - j, (1.5 - i * 0.16) * b, (1.25 - i * 0.18 + Math.sin(g.time * 27 + i) * 0.14) * b, e.uid + i * 1.3 + Math.floor(g.time * 9) * 0.4, 1.05); }
      if (dt > 0 && Math.random() < dt * (s === 'crack' ? 30 : 12)) this.clods(fx, x, y + 0.2, z, 1, s === 'crack' ? 0.8 : 0.5);
    }
    this.heaps.count = this.n; this.heaps.visible = this.n > 0; if (this.n) { this.heaps.instanceMatrix.needsUpdate = true; if (this.heaps.instanceColor) this.heaps.instanceColor.needsUpdate = true; }
  }
  dispose() { this.scene.remove(this.heaps); this.heaps.geometry.dispose(); (this.heaps.material as THREE.Material).dispose(); this.tex.dispose(); this.heaps.dispose(); }
}
