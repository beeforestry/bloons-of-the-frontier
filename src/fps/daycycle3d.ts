// GMMG-48 DAY/NIGHT CYCLE IN FIRST PERSON: moves the existing sun, sky, fog, sea, clouds and sky light through the day
// (the same looks the morning / sunset / night picks already use, blended), instead of a second lighting system.
// Updated a few times a second at most; the sky dome's colours are only rewritten when the hour moved enough to see.
import * as THREE from 'three';
import { goldenness, evening, type Mix } from '../data/daycycle';
import { sunLook, type SunLook } from './sunLook';
import { NIGHT } from './night';
import { PUD, WET } from './groundTex';
import { CITY_LIGHTS } from './oldsj';

export interface CycleCtx {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; sun: THREE.DirectionalLight; sky: THREE.Group | null; sunDir: THREE.Vector3;
  ocean: { mat: THREE.ShaderMaterial } | null; spray: { points: THREE.Points } | null; clouds: THREE.Mesh | null;
  env: () => THREE.WebGLRenderTarget | null; nightGroup: THREE.Object3D | null; startedNight: boolean; low: boolean; clearNight: boolean;
  lamps: THREE.Object3D[]; hemiBoost: number;
}
interface Look {
  dir: THREE.Vector3; sun: THREE.Color; power: number; hemi: THREE.Color; ground: THREE.Color; fill: number; env: number;
  hor: THREE.Color; zen: THREE.Color; warm: THREE.Color; low: THREE.Color; photo: THREE.Color; cover: number;
  cloud: THREE.Color; shade: THREE.Color; glint: THREE.Color; city: number; foam: THREE.Color; mist: THREE.Color; exposure: number;
}
const C = (h: number) => new THREE.Color(h);
const fromSun = (l: SunLook, exposure = 1.15): Look => ({
  dir: new THREE.Vector3(...l.dir).normalize(), sun: C(l.sun), power: l.power, hemi: C(l.hemi), ground: C(l.ground), fill: l.fill, env: l.env,
  hor: C(l.hor), zen: C(l.zen), warm: C(l.warm), low: C(l.low), photo: C(l.photo), cover: l.cover,
  cloud: C(l.cloud), shade: C(l.shade), glint: C(l.glint), city: l.city, foam: C(l.foam), mist: C(l.mist), exposure,
});
const lerpLook = (a: Look, b: Look, t: number): Look => {
  const o = {} as Look;
  for (const k of Object.keys(a) as (keyof Look)[]) {
    const va = a[k], vb = b[k];
    (o as unknown as Record<string, unknown>)[k] = typeof va === 'number' ? va + ((vb as number) - va) * t : (va as THREE.Color | THREE.Vector3).clone().lerp(vb as never, t);
  }
  o.dir.normalize(); return o;
};

export class DayCycle3D {
  private day: Look; private morn: Look; private set: Look; private duskLook: Look;
  private dome: THREE.Mesh | null = null; private photo: THREE.Mesh | null = null; private glow: THREE.Sprite | null = null;
  private stars: THREE.Points | null = null; private moon: THREE.Sprite | null = null;
  private hemi: THREE.HemisphereLight | null = null;
  private sea0: Record<string, THREE.Color> = {}; private spray0: Record<string, THREE.Color> = {};
  private lastU = -1; private acc = 1; private skyU = -1;
  constructor(private c: CycleCtx) {
    const az = Math.atan2(-0.79, -0.5), e = (48 * Math.PI) / 180;
    this.day = {
      dir: new THREE.Vector3(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).normalize(), sun: C(0xfff0dc), power: 3.0,
      hemi: C(0xe9eef4), ground: C(0x5d6440), fill: 1.0 * c.hemiBoost, env: 0.6,
      hor: C(0xa3aab8), zen: C(0x5f97cf), warm: C(0xffe2b8), low: C(0xa9b5a6), photo: C(0xffffff), cover: 1,
      cloud: C(0xfff8ee), shade: C(0x9fb0c2), glint: C(0xffe6c4), city: 0, foam: C(0xeef3f2), mist: C(0xb9c8cc), exposure: 1.15,
    };
    this.morn = fromSun(sunLook('morning')!); this.set = fromSun(sunLook('sunset')!); this.duskLook = fromSun(sunLook('dusk')!);
    for (const l of [this.morn, this.set, this.duskLook]) l.fill *= c.hemiBoost;
    c.scene.traverse((o) => { const h = o as THREE.HemisphereLight; if (h.isHemisphereLight && !this.hemi) this.hemi = h; });
    const sky = c.sky;
    if (sky) {
      this.dome = (sky.children.find((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('color')) as THREE.Mesh | undefined) ?? null;
      this.photo = (sky.getObjectByName('skyphoto') as THREE.Mesh | undefined) ?? null;
      this.glow = (sky.getObjectByName('sunglow') as THREE.Sprite | undefined) ?? null;
      this.stars = (sky.getObjectByName('stars') as THREE.Points | undefined) ?? null;
      this.moon = (sky.getObjectByName('moon') as THREE.Sprite | undefined) ?? null;
      if (!this.stars) this.makeStars(sky);
    }
    const keep = (u: Record<string, THREE.IUniform> | undefined, keys: string[], into: Record<string, THREE.Color>) => { if (!u) return; for (const k of keys) if (u[k]?.value instanceof THREE.Color) into[k] = (u[k].value as THREE.Color).clone(); };
    if (c.startedNight) this.restoreDay(); // the night already painted the sea, spray and clouds: get the daylight colours back as the base
    keep(c.ocean?.mat.uniforms, ['uDeep', 'uMid', 'uShallow', 'uHor', 'uZen', 'uWarm', 'uSunCol', 'uFoamCol'], this.sea0);
    keep((c.spray?.points.material as THREE.ShaderMaterial | undefined)?.uniforms, ['uCol', 'uShade'], this.spray0);
    if (this.photo) { const m = this.photo.material as THREE.MeshBasicMaterial; m.transparent = true; }
    for (const s of [this.stars, this.moon]) if (s) (s.material as THREE.Material).transparent = true;
  }
  private restoreDay() {
    const { c } = this, o = c.ocean?.mat.uniforms;
    if (o) { for (const k of ['uDeep', 'uMid', 'uShallow']) (o[k].value as THREE.Color).multiplyScalar(1 / NIGHT.sea.deep); (o.uHor.value as THREE.Color).setHex(0xdde4df); (o.uZen.value as THREE.Color).setHex(0x5f97cf); (o.uWarm.value as THREE.Color).setHex(0xffe2b8); (o.uSunCol.value as THREE.Color).setHex(0xffe6c4); (o.uFoamCol.value as THREE.Color).setHex(0xeef3f2); }
    const s = (c.spray?.points.material as THREE.ShaderMaterial | undefined)?.uniforms; if (s) { (s.uCol?.value as THREE.Color)?.setHex(0xeef3f2); }
    const k = (c.clouds?.material as THREE.ShaderMaterial | undefined)?.uniforms; if (k) { (k.uLit.value as THREE.Color).setHex(0xfff8ee); (k.uShade.value as THREE.Color).setHex(0x9fb0c2); (k.uHor.value as THREE.Color).setHex(0xdde4df); }
  }
  private makeStars(sky: THREE.Group) {
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const N = 1400, p = new Float32Array(N * 3), cl = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = r() * Math.PI * 2, v = Math.asin(0.08 + r() * 0.92), R = 340;
      p.set([Math.cos(u) * Math.cos(v) * R, Math.sin(v) * R, Math.sin(u) * Math.cos(v) * R], i * 3);
      const b = (0.35 + r() * 0.65) * (0.5 + 0.5 * Math.sin(v)); cl.set([b * 0.9, b * 0.95, b], i * 3);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const x = cv.getContext('2d')!, g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.8)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 32, 32);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.6, map: new THREE.CanvasTexture(cv), sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0 }));
    stars.renderOrder = -1; stars.name = 'stars'; stars.visible = false; sky.add(stars); this.stars = stars;
    const mc = document.createElement('canvas'); mc.width = mc.height = 128; const y = mc.getContext('2d')!, mg = y.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [t, col] of [[0, 'rgba(240,244,255,1)'], [0.16, 'rgba(226,232,248,1)'], [0.19, 'rgba(160,180,230,0.35)'], [0.5, 'rgba(110,130,190,0.12)'], [1, 'rgba(80,100,160,0)']] as [number, string][]) mg.addColorStop(t, col);
    y.fillStyle = mg; y.fillRect(0, 0, 128, 128);
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(mc), depthWrite: false, fog: false, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }));
    moon.scale.setScalar(110); moon.name = 'moon'; moon.visible = false; sky.add(moon); this.moon = moon;
  }
  /** Day look for this clock position, before the night is mixed in. */
  private dayLook(u: number): Look {
    const g = goldenness(u);
    if (u < 0.27) return lerpLook(this.day, this.morn, g);
    return lerpLook(this.day, evening(u) ? this.set : this.duskLook, g);
  }
  private nightLit = true; private nightSeen = false; private dimmed = new Map<THREE.Light, number>();
  /** Show or hide the night props without hiding the lights under them (groups stay visible, their meshes / sprites don't). */
  private showNight(on: boolean) {
    const g = this.c.nightGroup; if (!g) return;
    g.visible = true;
    g.traverse((o) => { if (o === g || (o as THREE.Light).isLight) return; if ((o as THREE.Group).isGroup && !(o as THREE.Sprite).isSprite) { o.visible = true; return; } o.visible = on; });
  }
  /** Every frame: by day the night lights give no light (intensity 0) but still count, so the programs stay the same. */
  tick() {
    const g = this.c.nightGroup; if (!g || !this.nightSeen) return;
    g.traverse((o) => {
      const l = o as THREE.Light; if (!l.isLight) return;
      l.visible = true;
      if (this.nightLit) { const was = this.dimmed.get(l); if (was !== undefined) { l.intensity = was; this.dimmed.delete(l); } }
      else if (l.intensity !== 0) { this.dimmed.set(l, l.intensity); l.intensity = 0; }
    });
  }
  update(dt: number, m: Mix) {
    this.acc += dt;
    if (this.acc < 0.2 && this.lastU >= 0) return;
    this.acc = 0;
    if (Math.abs(m.u - this.lastU) < 1e-5 && this.lastU >= 0) return;
    this.lastU = m.u;
    const { c } = this, n = m.n, L = this.dayLook(m.u);
    // sun by day, moon by night: the moon rides opposite the sun, high in the sky
    const sunD = L.dir.clone();
    const moonD = new THREE.Vector3(-sunD.x, Math.max(0.35, Math.abs(sunD.y) + 0.25), -sunD.z).normalize();
    const dir = sunD.clone().lerp(moonD, n).normalize();
    if (dir.y < 0.08) dir.y = 0.08; dir.normalize();
    c.sunDir.copy(dir);
    const nightSun = C(NIGHT.moon.color), nightPow = c.clearNight ? (c.low ? 1.3 : NIGHT.clear.moon) : NIGHT.moon.intensity;
    c.sun.color.copy(L.sun).lerp(nightSun, n); c.sun.intensity = L.power + (nightPow - L.power) * n;
    if (this.hemi) {
      const nh = C(NIGHT.hemi[0]), ng = C(NIGHT.hemi[1]), nf = c.clearNight ? (c.low ? 1.35 : NIGHT.clear.hemi) : NIGHT.hemi[2] * (c.low ? 2 : 1);
      this.hemi.color.copy(L.hemi).lerp(nh, n); this.hemi.groundColor.copy(L.ground).lerp(ng, n); this.hemi.intensity = L.fill + (nf - L.fill) * n;
    }
    const env = c.env(); if (env && c.scene.environment) c.scene.environmentIntensity = L.env + (NIGHT.env - L.env) * n;
    c.renderer.toneMappingExposure = L.exposure + ((c.clearNight ? NIGHT.clear.exposure : NIGHT.exposure) * (c.low ? 1.2 : 1) - L.exposure) * n;
    const hor = L.hor.clone().lerp(C(NIGHT.fog.color), n);
    if (c.scene.background instanceof THREE.Color) c.scene.background.copy(hor);
    const fog = c.scene.fog as THREE.Fog | null; if (fog) fog.color.copy(hor);
    CITY_LIGHTS.value = Math.max(L.city * (1 - n), n);
    // sky dome
    if (this.dome && (this.skyU < 0 || Math.abs(m.u - this.skyU) > 0.0008)) {
      this.skyU = m.u;
      const pos = this.dome.geometry.getAttribute('position'), col = this.dome.geometry.getAttribute('color') as THREE.BufferAttribute, v = new THREE.Vector3(), cc = new THREE.Color();
      const Z = L.zen.clone().lerp(C(NIGHT.sky.zenith), n), H = L.hor.clone().lerp(C(NIGHT.sky.horizon), n), Lo = L.low.clone().lerp(C(NIGHT.sky.low), n);
      const W = L.warm.clone().lerp(C(0x2a3550), n);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).normalize();
        if (v.y < 0) cc.copy(H).lerp(Lo, Math.min(1, -v.y * 4)); else cc.copy(H).lerp(Z, Math.pow(v.y, 0.55 - 0.1 * n));
        cc.lerp(W, Math.pow(Math.max(0, v.dot(dir)), 5 + 3 * n) * 0.75);
        col.setXYZ(i, cc.r, cc.g, cc.b);
      }
      col.needsUpdate = true;
    }
    if (this.photo) {
      const pm = this.photo.material as THREE.MeshBasicMaterial, base = L.cover;
      pm.opacity = base * (1 - n); pm.color.copy(L.photo); this.photo.visible = n < 0.98;
      const phi = 0.5952 * Math.PI * 2, azLocal = Math.atan2(Math.sin(phi), -Math.cos(phi));
      this.photo.rotation.y = azLocal - Math.atan2(dir.z, dir.x);
      PUD.rot.value = this.photo.rotation.y; PUD.cover.value = pm.opacity; PUD.tint.value.copy(L.photo);
    }
    PUD.hor.value.copy(L.hor).lerp(C(0x26344f), n); PUD.zen.value.copy(L.zen).lerp(C(0x0c1426), n);
    if (this.glow) { this.glow.position.copy(dir).multiplyScalar(330); (this.glow.material as THREE.SpriteMaterial).opacity = 1 - n; this.glow.visible = n < 0.98; }
    if (this.stars) { (this.stars.material as THREE.PointsMaterial).opacity = Math.max(0, (n - 0.35) / 0.65); this.stars.visible = n > 0.36; }
    if (this.moon) { this.moon.position.copy(dir).multiplyScalar(330); (this.moon.material as THREE.SpriteMaterial).opacity = Math.max(0, (n - 0.45) / 0.55); this.moon.visible = n > 0.46; }
    // GMMG-49: the night props still come and go at n = 0.3, but their lights stay in the scene (a hidden light changes the light
    // count, and three then rebuilds every lit material's program mid-match). By day the lights are only dimmed to 0, in tick().
    const lit = n > 0.3;
    if (lit !== this.nightLit || !this.nightSeen || !lit) { this.nightLit = lit; this.nightSeen = true; this.showNight(lit); } // (props added later by day are hidden too)
    for (const l of c.lamps) l.visible = lit;
    // sea, spray, clouds, wet shore
    const o = c.ocean?.mat.uniforms;
    if (o && this.sea0.uHor) {
      const set = (k: string, day: THREE.Color, night: number) => { (o[k].value as THREE.Color).copy(this.sea0[k]).lerp(day, 1).lerp(C(night), n); };
      (o.uHor.value as THREE.Color).copy(L.hor).lerp(C(NIGHT.sea.hor), n); (o.uZen.value as THREE.Color).copy(L.zen).lerp(C(NIGHT.sea.zen), n);
      (o.uWarm.value as THREE.Color).copy(L.warm).lerp(C(NIGHT.sea.warm), n); (o.uSunCol.value as THREE.Color).copy(L.glint).lerp(C(NIGHT.sea.moon), n);
      (o.uFoamCol.value as THREE.Color).copy(L.foam).lerp(C(NIGHT.sea.foam), n);
      for (const k of ['uDeep', 'uMid', 'uShallow']) (o[k].value as THREE.Color).copy(this.sea0[k]).multiplyScalar(1 + (NIGHT.sea.deep - 1) * n);
      void set;
      if (o.uSun) (o.uSun.value as THREE.Vector3).copy(dir);
    }
    const s = (c.spray?.points.material as THREE.ShaderMaterial | undefined)?.uniforms;
    if (s && this.spray0.uCol) { (s.uCol.value as THREE.Color).copy(L.foam).lerp(C(0x6f80a0), n); (s.uShade.value as THREE.Color).copy(L.mist).lerp(C(0x2c374c), n); }
    const k = (c.clouds?.material as THREE.ShaderMaterial | undefined)?.uniforms;
    if (k) { (k.uLit.value as THREE.Color).copy(L.cloud).lerp(C(NIGHT.cloud.lit), n); (k.uShade.value as THREE.Color).copy(L.shade).lerp(C(NIGHT.cloud.shade), n); (k.uHor.value as THREE.Color).copy(L.hor).lerp(C(NIGHT.cloud.hor), n); if (k.uSun) (k.uSun.value as THREE.Vector3).copy(dir); }
    WET.sun.value.copy(dir); WET.sunCol.value.copy(L.glint).lerp(C(0x8fa6d8), n); WET.sky.value.copy(L.hor).lerp(C(0x26344f), n);
  }
}
