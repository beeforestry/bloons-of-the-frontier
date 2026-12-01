// First-person combat FX (procedural, no new art): a layered muzzle flash with a light pop,
// ejected brass casings, bullet holes that fade on the ground and dust kicked up where a miss lands.
import * as THREE from 'three';

// ---------------------------------------------------------------- textures (canvas, built once)
let starTex: THREE.CanvasTexture | null = null, coreTex: THREE.CanvasTexture | null = null, holeTex: THREE.CanvasTexture | null = null, puffTex: THREE.CanvasTexture | null = null;
function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** 4–6 point flame star with a hot centre. */
function star() {
  return starTex ??= canvasTex(128, (c, s) => {
    const m = s / 2; c.translate(m, m);
    for (let k = 0; k < 6; k++) {
      c.save(); c.rotate((k / 6) * Math.PI * 2 + (k % 2) * 0.2);
      const L = m * (k % 2 ? 0.62 : 0.95), gr = c.createLinearGradient(0, 0, L, 0);
      gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.35, 'rgba(255,190,80,0.9)'); gr.addColorStop(1, 'rgba(255,90,10,0)');
      c.fillStyle = gr; c.beginPath(); c.moveTo(0, -m * 0.09); c.quadraticCurveTo(L * 0.55, -m * 0.05, L, 0); c.quadraticCurveTo(L * 0.55, m * 0.05, 0, m * 0.09); c.fill(); c.restore();
    }
    const g = c.createRadialGradient(0, 0, 0, 0, 0, m * 0.45); g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.4, 'rgba(255,210,120,0.8)'); g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, m * 0.45, 0, 7); c.fill();
  });
}
/** Soft round glow. */
function core() {
  return coreTex ??= canvasTex(64, (c, s) => {
    const m = s / 2, g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.3, 'rgba(255,200,110,0.75)'); g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
  });
}
/** Scorched bullet hole: dark centre, burnt ring, soft edge. */
function hole() {
  return holeTex ??= canvasTex(64, (c, s) => {
    const m = s / 2, g = c.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, 'rgba(8,6,5,1)'); g.addColorStop(0.22, 'rgba(15,12,10,0.95)'); g.addColorStop(0.45, 'rgba(40,32,24,0.55)'); g.addColorStop(1, 'rgba(60,50,40,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
    c.strokeStyle = 'rgba(20,16,12,0.6)'; c.lineWidth = 1.5;
    for (let k = 0; k < 7; k++) { const a = Math.random() * 6.28, r0 = m * 0.2, r1 = m * (0.45 + Math.random() * 0.35); c.beginPath(); c.moveTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0); c.lineTo(m + Math.cos(a) * r1, m + Math.sin(a) * r1); c.stroke(); }
  });
}
/** Cloudy dust / smoke puff. */
function puff() {
  return puffTex ??= canvasTex(64, (c, s) => {
    for (let k = 0; k < 9; k++) {
      const x = s * (0.3 + Math.random() * 0.4), y = s * (0.3 + Math.random() * 0.4), r = s * (0.16 + Math.random() * 0.16), g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, s, s);
    }
  });
}

// ---------------------------------------------------------------- muzzle flash
/** Layered flash for the viewmodel (camera space, layer 1): a front star, a hot core, and two crossed
 *  side blades along the barrel so it reads from the off-centre gun too. Randomised every shot. */
export class MuzzleFlash {
  readonly group = new THREE.Group();
  private front: THREE.Mesh; private glow: THREE.Mesh; private sides: THREE.Mesh[] = [];
  constructor() {
    const add = (map: THREE.Texture, op = 1) => new THREE.MeshBasicMaterial({ map, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    this.front = new THREE.Mesh(new THREE.PlaneGeometry(0.46, 0.46), add(star()));
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.75), add(core(), 0.6));
    for (let i = 0; i < 2; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.55), add(star(), 0.85)); b.rotation.set(Math.PI / 2, 0, i * Math.PI / 2); b.position.z = -0.17; this.sides.push(b); }
    // side blades lie along the barrel (-Z): rotate the plane's long side onto Z
    for (const [i, b] of this.sides.entries()) { b.rotation.set(0, 0, 0); b.rotateX(-Math.PI / 2); b.rotateY(i * Math.PI / 2); }
    this.group.add(this.glow, this.front, ...this.sides); this.group.visible = false;
  }
  /** Fire: new random shape; `k` scales it (cannons big, SMGs small). */
  pop(k: number) {
    const s = k * (0.8 + Math.random() * 0.5);
    this.front.rotation.z = Math.random() * Math.PI * 2; this.front.scale.setScalar(s);
    this.glow.scale.setScalar(s * (0.9 + Math.random() * 0.3));
    for (const b of this.sides) b.scale.set(s * (0.7 + Math.random() * 0.4), s * (0.8 + Math.random() * 0.6), 1);
    this.group.visible = true;
  }
  hide() { this.group.visible = false; }
}

// ---------------------------------------------------------------- brass casings (camera space)
export class Casings {
  readonly mesh: THREE.InstancedMesh;
  private live: { p: THREE.Vector3; v: THREE.Vector3; r: THREE.Euler; w: THREE.Vector3; t: number }[] = [];
  private d = new THREE.Object3D();
  constructor(cap = 24) {
    const geo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.028, 8).rotateZ(Math.PI / 2);
    this.mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xd8a64a, metalness: 0.9, roughness: 0.28, emissive: 0x3a2508 }), cap);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.layers.set(1);
  }
  /** Eject from the gun's port (camera space): up-right and a little back, spinning. */
  eject(at: THREE.Vector3) {
    if (this.live.length >= this.mesh.instanceMatrix.count) this.live.shift();
    const r = Math.random;
    this.live.push({ p: at.clone(), v: new THREE.Vector3(1.4 + r() * 0.8, 1.2 + r() * 0.6, 0.3 + r() * 0.4), r: new THREE.Euler(r() * 6, r() * 6, r() * 6), w: new THREE.Vector3(r() * 30 - 15, r() * 30 - 15, r() * 30 - 15), t: 0.55 });
  }
  update(dt: number) {
    let n = 0;
    for (const c of this.live) {
      c.t -= dt; if (c.t <= 0) continue;
      c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt);
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      this.d.position.copy(c.p); this.d.rotation.copy(c.r); this.d.updateMatrix(); this.mesh.setMatrixAt(n++, this.d.matrix);
    }
    this.live = this.live.filter((c) => c.t > 0);
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true;
  }
}

// ---------------------------------------------------------------- bullet holes + dust (world space)
const UP = new THREE.Vector3(0, 1, 0);
export class Impacts {
  readonly group = new THREE.Group();
  private holes: { m: THREE.Mesh; t: number }[] = []; private hi = 0;
  private puffs: { m: THREE.Mesh; t: number; life: number; v: THREE.Vector3; g: number }[] = [];
  private holeMat: THREE.MeshBasicMaterial; private puffGeo = new THREE.PlaneGeometry(1, 1);
  static HOLE_LIFE = 9;
  constructor(cap = 60) {
    this.holeMat = new THREE.MeshBasicMaterial({ map: hole(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    for (let i = 0; i < cap; i++) { const m = new THREE.Mesh(geo, this.holeMat.clone()); m.visible = false; m.renderOrder = 2; this.group.add(m); this.holes.push({ m, t: 0 }); }
  }
  /** A miss hit the ground here: bullet hole + a puff of dust in the ground's colour. */
  ground(p: THREE.Vector3, dust = 0xb9a37e, size = 0.16, normal?: THREE.Vector3) {
    const h = this.holes[this.hi++ % this.holes.length], n = normal ?? UP;
    // lift a little off the rendered ground (its triangles don't match the height function exactly) and lie flat on the slope
    h.m.position.set(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05);
    h.m.quaternion.setFromUnitVectors(UP, n); h.m.rotateY(Math.random() * 6.28);
    h.m.scale.setScalar(size * (0.8 + Math.random() * 0.5)); h.m.visible = true; h.t = Impacts.HOLE_LIFE;
    (h.m.material as THREE.MeshBasicMaterial).opacity = 0.9;
    for (let i = 0; i < 2; i++) this.puff(p, dust, 0.25 + Math.random() * 0.2, 0.5 + Math.random() * 0.3);
  }
  /** Generic puff (dust, ichor mist, smoke). */
  puff(p: THREE.Vector3, color: number, size: number, life: number, rise = 0.8) {
    let slot = this.puffs.find((q) => q.t <= 0);
    if (!slot) {
      if (this.puffs.length >= 48) return;
      const m = new THREE.Mesh(this.puffGeo, new THREE.MeshBasicMaterial({ map: puff(), transparent: true, depthWrite: false, fog: true }));
      this.group.add(m); slot = { m, t: 0, life: 1, v: new THREE.Vector3(), g: 0 }; this.puffs.push(slot);
    }
    const r = Math.random;
    slot.m.position.copy(p); slot.m.scale.setScalar(size); slot.m.visible = true; slot.t = slot.life = life; slot.g = size;
    slot.v.set((r() - 0.5) * 0.8, rise * (0.6 + r() * 0.6), (r() - 0.5) * 0.8);
    (slot.m.material as THREE.MeshBasicMaterial).color.setHex(color);
  }
  update(dt: number, cam: THREE.Camera) {
    for (const h of this.holes) if (h.t > 0) { h.t -= dt; const k = Math.min(1, h.t / 2); (h.m.material as THREE.MeshBasicMaterial).opacity = 0.9 * k; if (h.t <= 0) h.m.visible = false; }
    for (const q of this.puffs) {
      if (q.t <= 0) continue;
      q.t -= dt; if (q.t <= 0) { q.m.visible = false; continue; }
      const k = q.t / q.life; q.m.position.addScaledVector(q.v, dt); q.v.multiplyScalar(1 - dt * 1.5);
      q.m.scale.setScalar(q.g * (1 + (1 - k) * 2.2)); q.m.quaternion.copy(cam.quaternion);
      (q.m.material as THREE.MeshBasicMaterial).opacity = 0.55 * k;
    }
  }
  get liveHoles() { return this.holes.filter((h) => h.t > 0).length; }
}
