// 2026-12-19 autopilot: first-person gun juice for the possessed weapons (procedural, no assets).
//  - star-shaped muzzle flash (crossed quads, random roll / size every shot) + a short warm muzzle light that
//    lights the world around the shooter and the viewmodel
//  - ejected brass casings from the right-side port, tumbling under gravity, bouncing / settling on the ground
//  - wisps of muzzle smoke that drift up and fade
// Everything is pooled (fixed instance counts), visual only; no sim / balance change.
import * as THREE from 'three';

export interface GunFxOpts {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  flash: THREE.Mesh;
  touch: boolean;
  ground: (wx: number, wz: number) => number;
}
export interface GunFxStats { flashes: number; casings: number; smoke: number; liveCasings: number; liveSmoke: number; light: number; lightPeak: number; kind: string; skipped: number }

const FLASH_LIFE = 0.075, LIGHT_LIFE = 0.12;
/** per weapon-sound kind: flash size, light strength, casing size (m; 0 = no brass: cannon), smoke amount. */
const KIND: Record<string, { flash: number; light: number; casing: number; smoke: number }> = {
  rifle: { flash: 1.0, light: 1.0, casing: 1.0, smoke: 1 },
  smg: { flash: 0.8, light: 0.8, casing: 0.7, smoke: 0.7 },
  marksman: { flash: 1.45, light: 1.5, casing: 1.6, smoke: 1.6 },
  chaingun: { flash: 1.25, light: 1.3, casing: 1.3, smoke: 1.2 },
  cannon: { flash: 1.9, light: 2.2, casing: 0, smoke: 3 },
};

function starTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(64, 64, 2, 64, 64, 34);
  g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.35, 'rgba(255,220,130,0.85)'); g.addColorStop(1, 'rgba(255,140,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.3, len = 40 + ((i * 37) % 22), w = 5 + (i % 3) * 2;
    x.save(); x.translate(64, 64); x.rotate(a);
    const lg = x.createLinearGradient(0, 0, len, 0);
    lg.addColorStop(0, 'rgba(255,240,190,0.95)'); lg.addColorStop(0.5, 'rgba(255,170,60,0.55)'); lg.addColorStop(1, 'rgba(255,90,20,0)');
    x.fillStyle = lg; x.beginPath(); x.moveTo(0, -w); x.lineTo(len, 0); x.lineTo(0, w); x.closePath(); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function smokeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!;
  const g = x.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, 'rgba(225,220,210,0.7)'); g.addColorStop(0.5, 'rgba(190,185,175,0.35)'); g.addColorStop(1, 'rgba(170,165,155,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

interface Casing { life: number; age: number; p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: number; rest: boolean; bounces: number }
interface Puff { life: number; max: number; p: THREE.Vector3; v: THREE.Vector3; s: number; rot: number }

export class GunFx {
  stats: GunFxStats = { flashes: 0, casings: 0, smoke: 0, liveCasings: 0, liveSmoke: 0, light: 0, lightPeak: 0, kind: '', skipped: 0 };
  private flashA: THREE.Mesh; private flashB: THREE.Mesh;
  private light: THREE.PointLight; private flashT = 0; private lightT = 0; private lightI = 0; private flashK = 1;
  private flashMat: THREE.MeshBasicMaterial;
  private casings: Casing[] = []; private caseMesh: THREE.InstancedMesh;
  private puffs: Puff[] = []; private smoke: THREE.Sprite[] = [];
  private D = new THREE.Object3D(); private q = new THREE.Quaternion();
  private reduced = false; private flashFrames = 0; private lightFrames = 0;
  /** test hook: keep the flash + light lit (screenshots) */
  hold = false;
  /** false after a non-gunshot (dart, beam, arrow...): Possess keeps its old plain flash for those */
  owns = false;
  get flashOn() { return this.flashT > 0; }

  constructor(private o: GunFxOpts) {
    // star flash: the existing plane gets the star texture; two extra crossed quads add volume
    this.flashMat = o.flash.material as THREE.MeshBasicMaterial;
    this.flashMat.map = starTexture(); this.flashMat.color.setHex(0xffffff); this.flashMat.needsUpdate = true;
    const mk = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), this.flashMat); m.layers.set(1); m.visible = false; m.renderOrder = 5; return m; };
    this.flashA = mk(); this.flashA.rotation.z = Math.PI / 4; o.flash.add(this.flashA);
    this.flashB = mk(); this.flashB.rotation.y = Math.PI / 2; o.flash.add(this.flashB);
    // muzzle light: always in the scene (intensity 0 when idle) so the light count never changes -> no shader recompiles
    this.light = new THREE.PointLight(0xffb050, 0, 7, 1.6); this.light.layers.enable(1); this.light.castShadow = false;
    o.camera.add(this.light);
    // brass casings (world layer), pooled
    const cap = o.touch ? 14 : 28;
    const geo = new THREE.CylinderGeometry(0.0049, 0.0044, 0.045, 7); // 5.56-size rifle case (4.5 cm), scaled per weapon
    const mat = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.85, roughness: 0.32, emissive: 0x3a2508 });
    this.caseMesh = new THREE.InstancedMesh(geo, mat, cap); this.caseMesh.count = 0; this.caseMesh.frustumCulled = false;
    o.scene.add(this.caseMesh);
    for (let i = 0; i < cap; i++) this.casings.push({ life: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: 1, rest: false, bounces: 0 });
    // muzzle smoke sprites, pooled
    const sm = smokeTexture(), nS = o.touch ? 6 : 12;
    for (let i = 0; i < nS; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: sm, transparent: true, depthWrite: false, opacity: 0 }));
      s.visible = false; s.frustumCulled = false; o.scene.add(s); this.smoke.push(s);
      this.puffs.push({ life: 0, max: 1, p: new THREE.Vector3(), v: new THREE.Vector3(), s: 1, rot: 0 });
    }
  }

  setReduced(on: boolean) { this.reduced = on; }

  /** Called once per shot the possessed entity fires. kind = weaponSfx() name; other kinds (dart, beam, bite...) do nothing. */
  onShot(kind: string, adsK = 0) {
    const K = KIND[kind];
    if (!K) { this.stats.skipped++; this.owns = false; return; }
    this.owns = true;
    const flash = this.o.flash, cam = this.o.camera;
    this.stats.kind = kind; this.stats.flashes++;
    const soft = this.reduced ? 0.55 : 1;
    this.flashFrames = 2; this.lightFrames = 3;
    this.flashT = FLASH_LIFE; this.flashK = K.flash * (0.85 + Math.random() * 0.3) * (adsK > 0.5 ? 0.8 : 1);
    flash.rotation.z = Math.random() * Math.PI * 2;
    this.flashA.rotation.z = Math.PI / 4 + Math.random() * 0.6; this.flashB.rotation.z = Math.random() * Math.PI;
    this.flashA.visible = this.flashB.visible = true;
    this.lightT = LIGHT_LIFE; this.lightI = 9 * K.light * soft; this.stats.lightPeak = Math.max(this.stats.lightPeak, this.lightI);
    cam.updateMatrixWorld(); flash.updateWorldMatrix(true, false);
    const mp = flash.getWorldPosition(new THREE.Vector3());
    const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0), up = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1);
    const fwd = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 2).negate();
    // brass: out of the right-side ejection port (behind the muzzle, to the right), thrown up and right, tumbling
    if (K.casing > 0) {
      const c = this.casings.find((x) => x.life <= 0) ?? this.casings.reduce((a, b) => (a.age > b.age ? a : b));
      c.life = 2.6; c.age = 0; c.rest = false; c.bounces = 0; c.s = K.casing;
      c.p.copy(mp).addScaledVector(fwd, -0.42).addScaledVector(right, 0.06).addScaledVector(up, -0.01);
      c.v.copy(right).multiplyScalar(1.6 + Math.random() * 1.0).addScaledVector(up, 1.3 + Math.random() * 0.8).addScaledVector(fwd, -0.3 + Math.random() * 0.5);
      c.q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), fwd).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28));
      c.w.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 20, 14 + Math.random() * 16);
      this.stats.casings++;
    }
    // smoke: 1-3 wisps just past the muzzle
    const n = Math.max(1, Math.round(K.smoke * (this.o.touch ? 1 : 2) * (0.6 + Math.random() * 0.6)));
    for (let i = 0; i < n; i++) {
      const j = this.puffs.findIndex((x) => x.life <= 0); if (j < 0) break;
      const pf = this.puffs[j];
      pf.max = pf.life = 0.45 + Math.random() * 0.35 + K.smoke * 0.08; pf.s = 0.07 + 0.05 * K.smoke; pf.rot = Math.random() * 6.28;
      pf.p.copy(mp).addScaledVector(fwd, 0.08 + Math.random() * 0.12).addScaledVector(right, (Math.random() - 0.5) * 0.04);
      pf.v.copy(fwd).multiplyScalar(0.5 + Math.random() * 0.6).addScaledVector(up, 0.25 + Math.random() * 0.3).addScaledVector(right, (Math.random() - 0.5) * 0.3);
      this.stats.smoke++;
    }
  }

  update(dt: number) {
    const flash = this.o.flash;
    // flash: shrinks and fades over ~55 ms
    if (this.flashFrames > 0) this.flashFrames--; else this.flashT = Math.max(0, this.flashT - dt);
    if (this.hold) { this.flashT = FLASH_LIFE * 0.8; this.lightT = LIGHT_LIFE * 0.8; }
    const on = this.flashT > 0, k = this.flashT / FLASH_LIFE;
    flash.visible = on; this.flashA.visible = this.flashB.visible = on;
    if (on) { const s = this.flashK * (0.75 + 0.35 * k); flash.scale.setScalar(s); this.flashMat.opacity = (this.reduced ? 0.6 : 1) * (0.55 + 0.45 * k); }
    // light: fast decay
    if (this.lightFrames > 0) this.lightFrames--; else this.lightT = Math.max(0, this.lightT - dt);
    const li = this.lightT > 0 ? this.lightI * Math.pow(this.lightT / LIGHT_LIFE, 1.5) : 0;
    this.light.intensity = li; this.stats.light = +li.toFixed(2);
    if (li > 0) { flash.updateWorldMatrix(true, false); const wp = flash.getWorldPosition(new THREE.Vector3()); this.o.camera.worldToLocal(wp); this.light.position.copy(wp).add(new THREE.Vector3(0, 0.05, -0.1)); }
    // casings
    const D = this.D; let n = 0, live = 0;
    for (const c of this.casings) {
      if (c.life <= 0) continue;
      c.life -= dt; c.age += dt; if (c.life <= 0) continue;
      if (!c.rest) {
        c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt);
        const ax = new THREE.Vector3(c.w.x, c.w.y, c.w.z); const wl = ax.length();
        if (wl > 1e-4) { this.q.setFromAxisAngle(ax.divideScalar(wl), wl * dt); c.q.premultiply(this.q); }
        const fl = this.o.ground(c.p.x, c.p.z) + 0.012 * c.s;
        if (c.p.y < fl) {
          c.p.y = fl;
          if (c.v.y < -0.6 && c.bounces < 2) { c.v.y = -c.v.y * 0.32; c.v.x *= 0.6; c.v.z *= 0.6; c.w.multiplyScalar(0.45); c.bounces++; }
          else { c.rest = true; c.v.set(0, 0, 0); }
        }
      }
      const fade = c.life < 0.5 ? c.life / 0.5 : 1;
      D.position.copy(c.p); D.quaternion.copy(c.q); D.scale.setScalar(c.s * fade); D.updateMatrix();
      this.caseMesh.setMatrixAt(n++, D.matrix); live++;
    }
    this.caseMesh.count = n; this.caseMesh.instanceMatrix.needsUpdate = true; this.stats.liveCasings = live;
    // smoke
    let ls = 0;
    this.puffs.forEach((pf, i) => {
      const s = this.smoke[i];
      if (pf.life <= 0) { s.visible = false; return; }
      pf.life -= dt; if (pf.life <= 0) { s.visible = false; return; }
      const t = 1 - pf.life / pf.max;
      pf.v.multiplyScalar(Math.max(0, 1 - dt * 2.2)); pf.v.y += dt * 0.35;
      pf.p.addScaledVector(pf.v, dt);
      s.visible = true; s.position.copy(pf.p);
      const sc = pf.s * (0.6 + 2.6 * t); s.scale.set(sc, sc, 1);
      s.material.rotation = pf.rot + t * 0.8; s.material.opacity = 0.42 * (1 - t) * (t < 0.1 ? t / 0.1 : 1);
      ls++;
    });
    this.stats.liveSmoke = ls;
  }

  /** Test hook: world positions of live casings (+ rest flag). */
  casingPositions() { return this.casings.filter((c) => c.life > 0).map((c) => [+c.p.x.toFixed(3), +c.p.y.toFixed(3), +c.p.z.toFixed(3), c.rest ? 1 : 0]); }
}
