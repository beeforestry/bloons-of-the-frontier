// t291 the fog of a Fog Hunt, seen from inside (rules: game/fogRound.ts). The scene's own haze closes in to `far` metres and turns grey; a big ball round the eye,
// drawn in that same haze, takes the place of the sky and of everything beyond it (clouds, sun, far shore); less sun gets through; and out where a bug is no
// more than a shadow its eyes glow red. Everything it touches goes back to what it was when the fog lifts: the day cycle and the night keep writing their
// own values underneath, so each of them is remembered apart from what the fog made of it.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { HUNT_FOG, type FogRound } from '../game/fogRound';

export const FOG3 = { near: 1, far: 26, ball: 46, /** share of the sunlight that is lost */ dim: 0.72, fill: 0.15, grey: 0.8, eyes: 48 } as const;
/** A number somebody else sets too: `put` keeps their last word apart from ours. */
class Held { private base = NaN; private own = NaN; constructor(private get: () => number, private set: (v: number) => void) {} put(f: (base: number) => number) { const v = this.get(); if (v !== this.own) this.base = v; this.own = f(this.base); this.set(this.own); this.own = this.get(); } free() { if (!Number.isNaN(this.own) && this.get() === this.own) this.set(this.base); this.own = NaN; } }

let eyeArt: THREE.Texture | null = null;
const eyeTex = () => { if (eyeArt) return eyeArt; const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!, g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,240,215,1)'); g.addColorStop(0.12, 'rgba(255,120,70,1)'); g.addColorStop(0.24, 'rgba(255,36,14,0.9)'); g.addColorStop(0.5, 'rgba(190,14,4,0.34)'); g.addColorStop(1, 'rgba(120,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); eyeArt = new THREE.CanvasTexture(cv); eyeArt.colorSpace = THREE.SRGBColorSpace; return eyeArt; };
/** where a kind's eyes are: metres ahead of its middle, above the ground, and apart */
const HEAD: Record<string, [number, number, number]> = { hunter: [0.5, 0.98, 0.17], chupacabra: [0.55, 1.15, 0.15], armadillo: [0.85, 0.52, 0.3] };

export class Fog3d {
  private held: Held[] = []; private tone = new THREE.Color(); private was = new THREE.Color(); private mine = new THREE.Color(-1, -1, -1); private col: THREE.Color | null = null;
  private ball: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>; private eyes: THREE.InstancedMesh; private on = false; private m = new THREE.Matrix4(); private p = new THREE.Vector3(); private s = new THREE.Vector3();
  /** test hook */ shown = 0;
  constructor(private scene: THREE.Scene, private sun: THREE.DirectionalLight, private fill: THREE.HemisphereLight | null) {
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(FOG3.ball, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0, fog: true })); this.ball.name = 'huntfog'; this.ball.frustumCulled = false; this.ball.renderOrder = -10; this.ball.visible = false; scene.add(this.ball);
    this.eyes = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: eyeTex(), transparent: true, depthWrite: false, fog: false }), FOG3.eyes * 2);
    this.eyes.name = 'hunteyes'; this.eyes.count = 0; this.eyes.frustumCulled = false; this.eyes.renderOrder = 6; this.eyes.setColorAt(0, this.tone.setScalar(1)); scene.add(this.eyes);
  }
  /** After the day cycle and the night have had their say. `thin` = a player on the hive's side, who sees through most of it. `h` = the ground, m; `tall` = how high this one's eyes are (null = the usual). */
  update(f: FogRound, g: Game, cam: THREE.Camera, S: number, h: (x: number, y: number) => number, thin: boolean, me: unknown, tall: (e: Enemy) => number | null) {
    const k = f.k * f.k * (3 - 2 * f.k) * (thin ? 0.55 : 1), fog = this.scene.fog as THREE.Fog | null;
    if (k <= 0.002 || !fog) { this.lift(); return; }
    if (!this.on) { this.on = true; this.held = [new Held(() => fog.near, (v) => { fog.near = v; }), new Held(() => fog.far, (v) => { fog.far = v; }), new Held(() => this.sun.intensity, (v) => { this.sun.intensity = v; }), ...(this.fill ? [new Held(() => this.fill!.intensity, (v) => { this.fill!.intensity = v; })] : [])]; this.col = fog.color; this.mine.setRGB(-1, -1, -1); this.ball.visible = true; }
    const far = thin ? 90 : FOG3.far, q = 1 - Math.pow(1 - k, 0.35); // (the last of the far view goes first, as real fog takes it)
    this.held[0].put((v) => v + (Math.min(v, FOG3.near) - v) * q); this.held[1].put((v) => (v <= far ? v : Math.exp(Math.log(v) + (Math.log(far) - Math.log(v)) * k))); this.held[2].put((v) => v * (1 - FOG3.dim * k)); this.held[3]?.put((v) => v * (1 + FOG3.fill * k));
    if (!fog.color.equals(this.mine)) this.was.copy(fog.color); // grey with a trace of the hour in it, darker by night
    const L = this.was.r * 0.3 + this.was.g * 0.55 + this.was.b * 0.15, lum = Math.min(0.36, Math.max(0.035, L * 0.6)); this.tone.setRGB(lum * 0.96, lum * 1.0, lum * 1.03); this.mine.copy(this.was).lerp(this.tone, FOG3.grey * k); fog.color.copy(this.mine);
    this.ball.position.copy(cam.position); this.ball.material.color.copy(this.mine); this.ball.material.opacity = Math.min(1, k * 1.15); this.ball.material.depthWrite = k > 0.9;
    // ---- eyes
    let n = 0; const C = cam.position, a = HUNT_FOG.sightM * 0.62, b = HUNT_FOG.sightM * 0.95, c0 = HUNT_FOG.eyesM, im = this.eyes;
    if (!thin) for (const e of g.enemies) {
      const H = HEAD[e.data.id]; if (!H || !e.alive || e === me || e.ally || e.manual || e.roll?.s === 'roll' || n >= FOG3.eyes) continue; const x = e.x * S, z = e.y * S, d = Math.hypot(x - C.x, z - C.z); if (d < a || d > c0) continue;
      const dx = Math.cos(e.ang), dz = Math.sin(e.ang), look = (dx * (C.x - x) + dz * (C.z - z)) / d; if (look < -0.05) continue; // it has to look your way
      const y = h(e.x, e.y) + (tall(e) ?? H[1]), v = k * Math.min(1, (d - a) / (b - a)) * Math.min(1, (c0 - d) / 9) * Math.min(1, (look + 0.05) * 2.5) * ((g.time * 0.31 + e.uid * 0.37) % 1 > 0.965 ? 0.1 : 1); if (v < 0.02) continue; // (they blink)
      const w = (0.24 + d * 0.017) * Math.sqrt(v); for (const q2 of [-1, 1]) { this.p.set(x + dx * H[0] - dz * H[2] * 0.5 * q2, y, z + dz * H[0] + dx * H[2] * 0.5 * q2); this.m.compose(this.p, cam.quaternion, this.s.setScalar(w)); im.setMatrixAt(n, this.m); im.setColorAt(n++, this.tone.setScalar(1.25)); }
    }
    im.count = this.shown = n; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
  private lift() { if (!this.on) return; this.on = false; for (const q of this.held) q.free(); if (this.col?.equals(this.mine)) this.col.copy(this.was); this.ball.visible = false; this.eyes.count = this.shown = 0; }
  dispose() { this.lift(); this.scene.remove(this.ball, this.eyes); this.ball.geometry.dispose(); this.ball.material.dispose(); this.eyes.geometry.dispose(); (this.eyes.material as THREE.Material).dispose(); this.eyes.dispose(); }
}
