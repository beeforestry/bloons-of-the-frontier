// First-person combat FX, part 2 (AAA polish pass), all procedural and pooled:
//   * Sparks: hot streaks that fly off stone / metal when a shot hits a wall, bounce once on gravity and fade.
//     With '⚡ Reduce flashing' they are fewer, dimmer and not additive.
//   * MuzzleSmoke: barrel heat builds up while you fire; hot barrels shed grey wisps that curl up from the muzzle,
//     and keep smoking for a moment after you let go of the trigger.
// Caps are lower on phones and on the low quality tier.
import * as THREE from 'three';

let wispTex: THREE.CanvasTexture | null = null;
function wisp() {
  if (wispTex) return wispTex;
  const s = 64, cv = document.createElement('canvas'); cv.width = cv.height = s; const c = cv.getContext('2d')!;
  for (let k = 0; k < 7; k++) {
    const x = s * (0.32 + Math.random() * 0.36), y = s * (0.25 + Math.random() * 0.5), r = s * (0.12 + Math.random() * 0.14), g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s);
  }
  wispTex = new THREE.CanvasTexture(cv); wispTex.colorSpace = THREE.SRGBColorSpace; return wispTex;
}

export type FxTier = 'high' | 'medium' | 'low';

// ---------------------------------------------------------------- sparks (world space line segments)
export class Sparks {
  readonly lines: THREE.LineSegments;
  private pos: Float32Array; private col: Float32Array;
  private live: { p: THREE.Vector3; v: THREE.Vector3; t: number; life: number; floor: number; c: THREE.Color }[] = [];
  private mat: THREE.LineBasicMaterial;
  spawned = 0;
  constructor(private cap = 64) {
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 6); this.col = new Float32Array(cap * 6);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true });
    this.lines = new THREE.LineSegments(geo, this.mat); this.lines.frustumCulled = false; geo.setDrawRange(0, 0);
  }
  /** A shot hit a hard surface at `p` with surface normal `n`. `dir` is the bullet direction. */
  burst(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, tier: FxTier, reduce: boolean) {
    const N = tier === 'low' ? 2 : reduce ? 3 : tier === 'medium' ? 5 : 7, r = Math.random;
    // reflect the bullet off the surface, then scatter
    const refl = dir.clone().addScaledVector(n, -2 * dir.dot(n)).normalize();
    for (let i = 0; i < N; i++) {
      if (this.live.length >= this.cap) this.live.shift();
      const v = refl.clone().multiplyScalar(0.5).addScaledVector(n, 0.6).add(new THREE.Vector3(r() - 0.5, r() - 0.2, r() - 0.5).multiplyScalar(1.1)).normalize().multiplyScalar(4 + r() * 6);
      const life = 0.18 + r() * 0.22, hot = r(), hdr = reduce ? 0.8 : 2.4; // > 1 so the bloom pass catches them
      this.live.push({ p: p.clone().addScaledVector(n, 0.04), v, t: life, life, floor: p.y - 3, c: new THREE.Color().setRGB(hdr, (0.55 + hot * 0.35) * hdr, (0.15 + hot * 0.25) * hdr) });
      this.spawned++;
    }
    this.mat.blending = reduce ? THREE.NormalBlending : THREE.AdditiveBlending; this.mat.opacity = reduce ? 0.55 : 1;
  }
  update(dt: number) {
    let n = 0;
    for (const s of this.live) {
      s.t -= dt; if (s.t <= 0) continue;
      s.v.y -= 14 * dt; s.v.multiplyScalar(1 - dt * 2.5); s.p.addScaledVector(s.v, dt);
      if (s.p.y < s.floor) { s.p.y = s.floor; s.v.y = Math.abs(s.v.y) * 0.3; }
      const k = s.t / s.life, len = 0.05 + Math.min(0.2, s.v.length() * 0.025), sp = s.v.length() || 1, o = n * 6;
      this.pos[o] = s.p.x; this.pos[o + 1] = s.p.y; this.pos[o + 2] = s.p.z;
      this.pos[o + 3] = s.p.x - (s.v.x / sp) * len; this.pos[o + 4] = s.p.y - (s.v.y / sp) * len; this.pos[o + 5] = s.p.z - (s.v.z / sp) * len;
      for (let j = 0; j < 2; j++) { const f = j ? k * 0.4 : k; this.col[o + j * 3] = s.c.r * f; this.col[o + j * 3 + 1] = s.c.g * f; this.col[o + j * 3 + 2] = s.c.b * f; }
      n++;
    }
    if (this.live.length && this.live[0].t <= 0) this.live = this.live.filter((s) => s.t > 0);
    const g = this.lines.geometry; g.setDrawRange(0, n * 2);
    if (n) { (g.attributes.position as THREE.BufferAttribute).needsUpdate = true; (g.attributes.color as THREE.BufferAttribute).needsUpdate = true; }
  }
  get liveCount() { return this.live.filter((s) => s.t > 0).length; }
}

// ---------------------------------------------------------------- muzzle smoke (world space sprites)
export class MuzzleSmoke {
  readonly group = new THREE.Group();
  /** barrel heat 0..1 (+ per shot, cools over ~2 s) */
  heat = 0; emitted = 0;
  private pool: { m: THREE.Mesh; t: number; life: number; v: THREE.Vector3; s0: number; spin: number }[] = [];
  private geo = new THREE.PlaneGeometry(1, 1);
  private idleT = 0;
  constructor(private cap = 24) {}
  /** One shot left the barrel at world position `at`. */
  shot(at: THREE.Vector3, weaponK = 1) {
    this.heat = Math.min(1, this.heat + 0.07 * weaponK);
    if (Math.random() < 0.25 + this.heat * 0.6) this.emit(at, 0.06 + this.heat * 0.07, 0.6 + this.heat * 0.5, 0.18 + this.heat * 0.12);
  }
  /** Per frame: `at` = muzzle world position, `firing` = trigger held, `fwd` = camera forward (smoke drifts with the barrel). */
  update(dt: number, cam: THREE.Camera, at: THREE.Vector3 | null, firing: boolean, tier: FxTier) {
    const cap = tier === 'low' ? 8 : tier === 'medium' ? 16 : this.cap;
    this.heat = Math.max(0, this.heat - dt * (firing ? 0.12 : 0.45));
    // a hot barrel keeps smoking after you stop
    if (at && !firing && this.heat > 0.18) { this.idleT -= dt; if (this.idleT <= 0) { this.idleT = 0.07 + (1 - this.heat) * 0.12; this.emit(at, 0.035 + this.heat * 0.03, 0.9 + this.heat * 0.6, 0.12 + this.heat * 0.1, cap); } }
    for (const q of this.pool) {
      if (q.t <= 0) continue;
      q.t -= dt; if (q.t <= 0) { q.m.visible = false; continue; }
      const k = q.t / q.life; q.m.position.addScaledVector(q.v, dt); q.v.y += dt * 0.35; q.v.x *= 1 - dt * 1.2; q.v.z *= 1 - dt * 1.2;
      q.m.quaternion.copy(cam.quaternion); q.m.rotateZ(q.spin * (1 - k));
      q.m.scale.setScalar(q.s0 * (1 + (1 - k) * 3));
      (q.m.material as THREE.MeshBasicMaterial).opacity = Math.min(1, (1 - k) * 6) * k * 0.5;
    }
  }
  private emit(at: THREE.Vector3, size: number, life: number, rise: number, cap = this.cap) {
    let slot = this.pool.find((q) => q.t <= 0);
    if (!slot) {
      if (this.pool.length >= cap) return;
      const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ map: wisp(), color: 0xc8c4bc, transparent: true, opacity: 0, depthWrite: false, fog: true }));
      m.renderOrder = 3; this.group.add(m); slot = { m, t: 0, life: 1, v: new THREE.Vector3(), s0: 0.1, spin: 0 }; this.pool.push(slot);
    }
    const r = Math.random;
    slot.m.position.copy(at); slot.m.visible = true; slot.t = slot.life = life; slot.s0 = size; slot.spin = (r() - 0.5) * 2.5;
    slot.v.set((r() - 0.5) * 0.25, rise, (r() - 0.5) * 0.25);
    this.emitted++;
  }
  get live() { return this.pool.filter((q) => q.t > 0).length; }
}
