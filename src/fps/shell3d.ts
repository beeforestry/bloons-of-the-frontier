// t255: Shield Wardens' shields in first person (shellMesh.ts has the shape). One instanced mesh per look, so a crowd of them costs six draw calls at
// most, and one more for the plates that fly off when a shield breaks.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { SHELL, shellMesh, shellPlates, shellStage } from './shellMesh';

const MOST = 40, BITS = 180, UP = new THREE.Vector3(0, 0, 1);
interface Bit { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Quaternion; t: number; s: number; floor: number }
interface Mem { sh: number; lit: number; stage: number; m: THREE.Matrix4; k: number; floor: number; used: boolean }
export class Shells3d {
  private mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  private bitMat = new THREE.MeshBasicMaterial({ color: 0x8ff0ff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  private looks: THREE.InstancedMesh[] = []; private bits: THREE.InstancedMesh; private live: Bit[] = []; private mem = new Map<Enemy, Mem>();
  private M = new THREE.Matrix4(); private S = new THREE.Vector3(); private C = new THREE.Color(); private P = new THREE.Vector3(); private Q = new THREE.Quaternion();
  constructor(private scene: THREE.Scene) {
    for (let s = 0; s < SHELL.stages; s++) {
      const m = shellMesh(s), g = new THREE.BufferGeometry(), c = new Float32Array(m.col.length), k = new THREE.Color(); for (let i = 0; i < c.length; i += 4) { k.setRGB(m.col[i], m.col[i + 1], m.col[i + 2], THREE.SRGBColorSpace).toArray(c, i); c[i + 3] = m.col[i + 3]; }
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 4));
      const im = new THREE.InstancedMesh(g, this.mat, MOST); im.name = 'warden-shield-' + s; im.count = 0; im.visible = false; im.frustumCulled = false; im.renderOrder = 4; this.looks.push(im); scene.add(im);
    }
    const hex = new THREE.CircleGeometry(0.15, 6); this.bits = new THREE.InstancedMesh(hex, this.bitMat, BITS); this.bits.name = 'warden-shards'; this.bits.count = 0; this.bits.visible = false; this.bits.frustumCulled = false; this.bits.renderOrder = 4; scene.add(this.bits);
  }
  get busy() { return this.mem.size > 0 || this.live.length > 0; }
  begin() { for (const im of this.looks) im.count = 0; for (const m of this.mem.values()) m.used = false; }
  /** A warden, drawn with `at`: its model's matrix. */
  put(e: Enemy, at: THREE.Matrix4, k: number, floor: number) {
    let m = this.mem.get(e); if (!m) { if (e.shield <= 0) return; this.mem.set(e, (m = { sh: e.shield, lit: 0, stage: 0, m: new THREE.Matrix4(), k, floor, used: true })); }
    m.used = true; m.m.copy(at); m.k = k; m.floor = floor; const stage = shellStage(e.shield / Math.max(1, e.maxShield));
    if (e.shield < m.sh - 0.01) m.lit = 1; if (e.shield > 0 && stage > m.stage) this.fly(m, 5); m.stage = stage; m.sh = e.shield; if (e.shield <= 0) return;
    const im = this.looks[stage]; if (im.count >= MOST) return; const g = 1 + 1.3 * m.lit; im.setMatrixAt(im.count, at); im.setColorAt(im.count, this.C.setRGB(g, g, g)); im.count++;
  }
  /** Plates off it: a few when it cracks further, all that is left when it breaks. */
  private fly(m: Mem, n: number) {
    const L = shellPlates(); for (let i = 0; i < n && this.live.length < BITS; i++) {
      const p = L[Math.floor(Math.random() * L.length)], out = this.P.set(p.mid[0] - SHELL.at[0], (p.mid[1] - SHELL.at[1]) * 1.2, p.mid[2]).transformDirection(m.m), pos = new THREE.Vector3(...p.mid).applyMatrix4(m.m), s = 1.6 + Math.random() * 2.8;
      this.live.push({ p: pos, v: new THREE.Vector3(out.x * s, out.y * s + 1.6 + Math.random() * 1.6, out.z * s), q: new THREE.Quaternion().setFromUnitVectors(UP, out), w: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), 0.12 + Math.random() * 0.2), t: 0.7 + Math.random() * 0.6, s: m.k * (0.7 + Math.random() * 0.6), floor: m.floor });
    }
  }
  /** After the last `put` of a frame. */
  end(dt: number) {
    for (const [e, m] of this.mem) { m.lit = Math.max(0, m.lit - dt * 7); const broke = m.used ? e.shield <= 0 : !e.alive && m.sh > 0; if (broke) this.fly(m, 34); if (broke || !m.used) this.mem.delete(e); }
    for (const im of this.looks) { im.visible = im.count > 0; if (!im.count) continue; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; }
    let n = 0; for (let i = this.live.length - 1; i >= 0; i--) { const b = this.live[i]; if ((b.t -= dt) <= 0) { this.live.splice(i, 1); continue; }
      if (dt > 0) { b.v.y -= 9.8 * dt; b.p.addScaledVector(b.v, dt); this.Q.identity().slerp(b.w, Math.min(1, dt * 60)); b.q.premultiply(this.Q); if (b.p.y < b.floor + 0.03) { b.p.y = b.floor + 0.03; b.v.multiplyScalar(0.3); b.v.y = Math.abs(b.v.y); } }
      this.bits.setMatrixAt(n++, this.M.compose(b.p, b.q, this.S.setScalar(b.s * Math.min(1, b.t * 3)))); }
    this.bits.count = n; this.bits.visible = n > 0; if (n) this.bits.instanceMatrix.needsUpdate = true;
  }
  dispose() { for (const im of [...this.looks, this.bits]) { this.scene.remove(im); im.geometry.dispose(); im.dispose(); } this.mat.dispose(); this.bitMat.dispose(); this.mem.clear(); this.live.length = 0; }
}
