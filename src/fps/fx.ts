// First-person combat FX (procedural, no new art): a layered muzzle flash with a light pop,
// bullet holes that fade on the ground and dust kicked up where a miss lands.
import * as THREE from 'three';
import { muzzleStarCanvas } from '../core/combatFx';
import type { Vfx3D } from './vfx3d';

// ---------------------------------------------------------------- textures (canvas, built once)
let starTex: THREE.CanvasTexture | null = null, coreTex: THREE.CanvasTexture | null = null;
function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** 4–6 point flame star with a hot centre, shared with the pooled tower and troop muzzle flashes. */
function star() {
  if (!starTex) { starTex = new THREE.CanvasTexture(muzzleStarCanvas()); starTex.colorSpace = THREE.SRGBColorSpace; }
  return starTex;
}
/** Soft round glow. */
function core() {
  return coreTex ??= canvasTex(64, (c, s) => {
    const m = s / 2, g = c.createRadialGradient(m, m, 0, m, m, m); g.addColorStop(0, 'rgba(255,248,225,1)'); g.addColorStop(0.3, 'rgba(255,200,110,0.75)'); g.addColorStop(1, 'rgba(255,120,30,0)');
    c.fillStyle = g; c.fillRect(0, 0, s, s);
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

// ---------------------------------------------------------------- bullet holes + dust (world space; drawn by the particle pool, vfx3d.ts)
const UP = new THREE.Vector3(0, 1, 0);
export class Impacts {
  fx: Vfx3D | null = null;
  /** A miss hit the ground here: bullet hole + a puff of dust in the ground's colour. */
  ground(p: THREE.Vector3, dust = 0xb9a37e, size = 0.16, normal?: THREE.Vector3) {
    this.fx?.hole(p, normal ?? UP, size); for (let i = 0; i < 2; i++) this.puff(p, dust, 0.25 + Math.random() * 0.2, 0.5 + Math.random() * 0.3);
  }
  /** Generic puff (dust, ichor mist, smoke). */
  puff(p: THREE.Vector3, color: number, size: number, life: number, rise = 0.8) { this.fx?.puff(p.x, p.y, p.z, color, size, life, rise); }
  get liveHoles() { return this.fx?.liveHoles ?? 0; }
}
