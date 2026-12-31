// t265: a Mender Beetle's pulse in first person: its glands flare up, a green wave runs over the ground (it follows stairs and slopes), beads
// of light fly to whoever it heals and sparks rise from them. One mesh per wave and one instanced mesh for all the lights. Rules: game/mender.ts.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import { MEND, type Pulse } from '../game/mender';
import type { Enemy } from '../entities/Enemy';

const SEG = 56, WAVES = 4, LIGHTS = 220, out = (v: number) => 1 - (1 - v) ** 3, GREEN = new THREE.Color(0x4dff86), PALE = new THREE.Color(0x8dffa8), PINK = new THREE.Color(0xff9ce8);
function dot(): THREE.CanvasTexture {
  const c = document.createElement('canvas'), x = (c.width = c.height = 64, c.getContext('2d')!), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.7)'); g.addColorStop(0.6, 'rgba(255,255,255,0.18)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
interface Wave { m: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; p: Pulse | null }
export class Mender3d {
  private waves: Wave[] = []; private lights: THREE.InstancedMesh; private mat: THREE.MeshBasicMaterial; private tex = dot(); private D = new THREE.Object3D(); private C = new THREE.Color(); private n = 0;
  constructor(private scene: THREE.Scene) {
    this.mat = new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, toneMapped: false, fog: false });
    // light that also covers what is behind it, so that it stays green in front of a bright sky
    this.mat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n float lum = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)); diffuseColor.rgb *= diffuseColor.a; diffuseColor.a *= min(1.0, lum) * 0.8;'); };
    this.lights = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, LIGHTS); this.lights.name = 'mender-lights'; this.lights.count = 0; this.lights.frustumCulled = false; this.lights.renderOrder = 5; this.lights.setColorAt(0, GREEN); scene.add(this.lights);
  }
  /** Lights drawn last frame, for tests. */
  get live() { return this.n; }
  private wave(i: number): Wave {
    let w = this.waves[i]; if (w) return w; const g = new THREE.BufferGeometry(), v = (SEG + 1) * 3, idx: number[] = [], col = new Float32Array(v * 3);
    for (let s = 0; s <= SEG; s++) for (let k = 0; k < 3; k++) col.fill(k === 1 ? 1 : 0, (s * 3 + k) * 3, (s * 3 + k) * 3 + 3); // bright in the middle of the band
    for (let s = 0; s < SEG; s++) for (let k = 0; k < 2; k++) { const a = s * 3 + k, b = a + 3; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(v * 3), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, color: GREEN, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false })); m.name = 'mender-wave'; m.frustumCulled = false; m.renderOrder = 4; m.visible = false; this.scene.add(m); return (this.waves[i] = { m, p: null });
  }
  private put(x: number, y: number, z: number, s: number, a: number, col: THREE.Color, cam: THREE.Camera) {
    if (this.n >= LIGHTS || a <= 0.01) return; const D = this.D; D.position.set(x, y, z); D.quaternion.copy(cam.quaternion); D.scale.setScalar(s); D.updateMatrix(); this.lights.setMatrixAt(this.n, D.matrix); this.lights.setColorAt(this.n++, this.C.copy(col).multiplyScalar(a));
  }
  /** Every frame. S = metres per map px, h = ground height. */
  sync(g: Game, S: number, cam: THREE.Camera, h: (x: number, y: number) => number, self: unknown) {
    this.n = 0; const calm = g.reduceFlash ? 0.45 : 1, cx = cam.position.x, cz = cam.position.z, far = (x: number, y: number, r: number) => (x * S - cx) ** 2 + (y * S - cz) ** 2 > (90 + r * S) ** 2;
    const mid = (o: { x: number; y: number }) => { const e = o as Partial<Enemy>; return e.ov?.alt != null ? e.ov.alt : h(o.x, o.y) + (e.data?.air ? 6.5 : e.data?.flying ? 1.3 : e.lateral != null ? Math.min(2.4, 0.35 + (e.data?.radius ?? 12) * 0.03) : 1.1); };
    for (const list of [g.enemies, g.allies]) for (const e of list) if (e.alive && e.data.mender && !far(e.x, e.y, 0) && e !== self) { // the glands
      const k = g.menders.swell(e), b = 0.5 + 0.5 * Math.sin(g.time * 3 + e.uid), back = 0.32, x = e.x * S - Math.cos(e.ang) * back, z = e.y * S - Math.sin(e.ang) * back; this.put(x, h(e.x, e.y) + 0.95, z, 1.1 + 0.15 * b + 2.2 * k, (0.16 + 0.05 * b + 0.75 * k) * calm, e.ally ? PINK : GREEN, cam);
    }
    let i = 0; for (const p of g.menders.pulses) {
      const t = g.time - p.at; if (t < 0 || t > MEND.show || far(p.x, p.y, p.r)) continue; const u = t / (MEND.show * 0.75);
      if (u < 1 && i < WAVES) {
        const w = this.wave(i++), R = p.r * S * out(u), wide = 0.35 + 1.5 * (1 - u), P = w.m.geometry.getAttribute('position') as THREE.BufferAttribute;
        for (let s = 0; s <= SEG; s++) { const a = (s / SEG) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a); for (let k = 0; k < 3; k++) { const r = Math.max(0, R - (2 - k) * wide * 0.5), x = p.x * S + c * r, z = p.y * S + q * r; P.setXYZ(s * 3 + k, x, h(x / S, z / S) + 0.12, z); } }
        P.needsUpdate = true; w.m.visible = true; w.m.material.color.copy(GREEN).multiplyScalar(0.95 * (1 - u) ** 0.8 * calm);
      }
      const y0 = h(p.x, p.y) + 1.1; for (const [j, o] of p.hits.entries()) {
        if (j > 24 || !o.o.alive || o.o === self) continue; const x1 = o.o.x * S, z1 = o.o.y * S, y1 = mid(o.o), dx = x1 - p.x * S, dz = z1 - p.y * S, side = ((j % 2) * 2 - 1) * 0.14, L = Math.hypot(dx, dz);
        for (let b = 0; b < 4; b++) { const v = (t - b * 0.045) / 0.4; if (v <= 0 || v >= 1) continue; const q = v * v * (3 - 2 * v), arc = Math.sin(q * Math.PI); this.put(p.x * S + dx * q - dz * side * arc, y0 + (y1 - y0) * q + arc * Math.min(1.6, L * 0.14), p.y * S + dz * q + dx * side * arc, 0.52 - b * 0.08, 0.95 - b * 0.2, PALE, cam); }
        const v = (t - 0.32) / (MEND.show - 0.32); if (v <= 0) continue; this.put(x1, y1, z1, (o.layer ? 2.6 : 2) * (0.7 + 0.5 * v), 0.5 * (1 - v) * calm, GREEN, cam);
        for (let b = 0; b < 5; b++) { const a = b * 2.4 + j, r = 0.35 + 0.12 * (b % 3); this.put(x1 + Math.cos(a) * r, y1 - 0.2 + v * (0.7 + 0.22 * b), z1 + Math.sin(a) * r, 0.2 * (1 - v * 0.5), 1 - v, PALE, cam); }
      }
    }
    for (; i < this.waves.length; i++) this.waves[i].m.visible = false;
    this.lights.count = this.n; this.lights.visible = this.n > 0; if (this.n) { this.lights.instanceMatrix.needsUpdate = true; if (this.lights.instanceColor) this.lights.instanceColor.needsUpdate = true; }
  }
  dispose() { for (const w of this.waves) { this.scene.remove(w.m); w.m.geometry.dispose(); w.m.material.dispose(); } this.scene.remove(this.lights); this.lights.geometry.dispose(); this.lights.dispose(); this.mat.dispose(); this.tex.dispose(); }
}
