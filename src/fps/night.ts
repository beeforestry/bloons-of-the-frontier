// =============================================================================
// t132 NIGHT ON EL MORRO (Hive Rounds): moonlit sky with stars, low blue fog over the fort,
// a sweeping lighthouse beam, flickering torches at the buy stations, a hot orange glow at the
// Weapon Forge, and dried blood splatter where the hive comes over the walls.
// All procedural three.js (canvas textures), no new assets. Applied by Possess after buildSky.
// t215: also the night the player picks for any match on either map: `clear` = the same moon and stars with the view left open,
// a moonlit sea and clouds, lamps on the base, and on Isla de Cabras El Morro's beam sweeping the bay from across the water.
// =============================================================================
import * as THREE from 'three';

export const NIGHT = {
  hemi: [0x6f83b8, 0x14161c, 0.42] as const,
  moon: { color: 0xa9bde6, intensity: 0.75 },
  env: 0.12, exposure: 1.0,
  fog: { color: 0x121a27, near: 14, far: 230 },
  /** t215 a night picked for another match: you see farther and a little more */ clear: { near: 60, far: 1000, hemi: 1.3, moon: 1.8, exposure: 1.3 },
  sea: { deep: 0.1, hor: 0x1b2740, zen: 0x05080f, warm: 0x31405f, moon: 0x8fa6d6, foam: 0x5c6d8a },
  cloud: { lit: 0x4a5a7e, shade: 0x0d131f, hor: 0x1a2537 },
  lamp: { color: 0xffb765, intensity: 26, dist: 22 },
  sky: { zenith: 0x03050b, horizon: 0x1a2537, low: 0x0b111b },
  beam: { len: 260, r: 9, speed: 0.55, color: 0xfff1c8 },
  torch: { color: 0xff8a3a, intensity: 16, dist: 16 },
  forge: { color: 0xff6a12, intensity: 140, dist: 34 },
};

function radial(stops: [number, string][], size = 128) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d')!, g = c.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [t, col] of stops) g.addColorStop(t, col);
  c.fillStyle = g; c.fillRect(0, 0, size, size); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/** A dark dried-blood splat (main pool + droplets + smear), alpha in the texture. */
function splatTex(seed: number) {
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d')!;
  const blob = (x: number, y: number, rad: number, a: number) => { c.globalAlpha = a; c.beginPath(); for (let i = 0; i <= 18; i++) { const t = (i / 18) * Math.PI * 2, k = rad * (0.7 + r() * 0.5); c.lineTo(x + Math.cos(t) * k, y + Math.sin(t) * k); } c.fill(); };
  c.fillStyle = '#3a0606'; blob(128, 128, 46 + r() * 20, 0.85);
  c.fillStyle = '#521010'; blob(120 + r() * 16, 124 + r() * 16, 26, 0.7);
  const dir = r() * Math.PI * 2;
  for (let i = 0; i < 26; i++) { const d = 50 + r() * 70, a = dir + (r() - 0.5) * 1.6; c.fillStyle = r() < 0.5 ? '#3a0606' : '#4a0b0b'; blob(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 2 + r() * 7, 0.8); }
  c.globalAlpha = 0.35; c.strokeStyle = '#3a0606'; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(128, 128); c.lineTo(128 + Math.cos(dir + Math.PI) * 100, 128 + Math.sin(dir + Math.PI) * 100); c.stroke();
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/** A bullet strike in stone: a dark hole, a chipped pale ring and a few radial cracks (alpha in the texture). */
function holeTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 30);
  g.addColorStop(0, 'rgba(8,7,6,1)'); g.addColorStop(0.16, 'rgba(20,17,14,1)'); g.addColorStop(0.24, 'rgba(70,62,52,0.9)'); g.addColorStop(0.42, 'rgba(225,215,195,0.55)'); g.addColorStop(0.7, 'rgba(200,190,170,0.15)'); g.addColorStop(1, 'rgba(200,190,170,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  c.strokeStyle = 'rgba(30,26,22,0.7)'; c.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + i, l = 12 + (i * 7) % 14; c.beginPath(); c.moveTo(32 + Math.cos(a) * 6, 32 + Math.sin(a) * 6); c.lineTo(32 + Math.cos(a + 0.2) * l, 32 + Math.sin(a + 0.2) * l); c.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export interface NightCtx {
  scene: THREE.Scene; renderer: THREE.WebGLRenderer; sun: THREE.DirectionalLight; sky: THREE.Group | null; sunDir: THREE.Vector3;
  /** stand height (m) at a map point (px) */ h: (x: number, y: number) => number; S: number; low: boolean;
  /** its lantern, metres (null height = on the ground there) */ lighthouse: [number, number | null, number] | null; /** seen from across the bay */ far?: boolean;
  /** an open night instead of Hive Rounds' fog */ clear?: boolean;
  clouds?: THREE.Object3D | null; ocean?: { mat: THREE.ShaderMaterial } | null; spray?: { points: THREE.Points } | null;
}
/** The lighthouse's lantern and its slow sweeping beam (two additive cones back to back). Turn it with rotation.y. */
export function lighthouseBeam(c: Pick<NightCtx, 'h' | 'S' | 'lighthouse' | 'far'>): THREE.Group {
  const beam = new THREE.Group(); if (!c.lighthouse) return beam;
  const [lx, lh, lz] = c.lighthouse, top = lh ?? c.h(lx / c.S, lz / c.S) + 9.9, len = NIGHT.beam.len * (c.far ? 4 : 1), rad = NIGHT.beam.r * (c.far ? 3 : 1);
  beam.position.set(lx, top, lz);
  // t271: soft along its edges too (bright where you look through the thick of it), so it reads as lit haze and not as a paper cone
  const bm = new THREE.ShaderMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, uniforms: { uCol: { value: new THREE.Color(NIGHT.beam.color).multiplyScalar(0.1) } },
    vertexShader: 'attribute vec3 color; varying float vL; varying vec3 vN, vV; void main() { vL = color.r; vec4 p = modelViewMatrix * vec4( position, 1. ); vN = normalMatrix * normal; vV = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform vec3 uCol; varying float vL; varying vec3 vN, vV; void main() { gl_FragColor = vec4( uCol * vL * pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 1.6 ), 1. );
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`,
  });
  for (const sgn of [1, -1]) { // the light thins out along the beam (additive: black = nothing), so it has no end disc
    const g = new THREE.ConeGeometry(rad, len, 24, 10, true).translate(0, -len / 2, 0), p = g.getAttribute('position'), cl = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) cl.fill(Math.pow(Math.max(0, 1 + p.getY(i) / len), 1.6), i * 3, i * 3 + 3);
    g.setAttribute('color', new THREE.BufferAttribute(cl, 3)); beam.add(new THREE.Mesh(g.rotateZ(sgn * Math.PI / 2 + sgn * (c.far ? 0.012 : 0.035)), bm));
  }
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, 'rgba(255,245,210,1)'], [0.25, 'rgba(255,220,150,0.6)'], [1, 'rgba(255,200,120,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
  glow.scale.setScalar(c.far ? 34 : 9); beam.add(glow);
  return beam;
}
export class Night {
  readonly group = new THREE.Group();
  private beam: THREE.Group; private lantern: THREE.PointLight | null = null;
  private torches = new Map<string, { light: THREE.PointLight | null; flame: THREE.Sprite; base: number; ph: number }>();
  private flameTex = radial([[0, 'rgba(255,250,220,1)'], [0.18, 'rgba(255,190,90,0.95)'], [0.45, 'rgba(255,110,30,0.45)'], [1, 'rgba(255,60,10,0)']]);
  private splatted = false; private t = 0; private walls: THREE.Object3D[] | null = null; private holed = false;
  constructor(private c: NightCtx) {
    const { scene, renderer, sun } = c;
    this.group.name = 'night'; scene.add(this.group);
    renderer.toneMappingExposure = NIGHT.exposure * (c.low ? 1.2 : c.clear ? NIGHT.clear.exposure : 1);
    scene.traverse((o) => { const h = o as THREE.HemisphereLight; if (h.isHemisphereLight) { h.color.set(NIGHT.hemi[0]); h.groundColor.set(NIGHT.hemi[1]); h.intensity = c.clear ? (c.low ? 1.35 : NIGHT.clear.hemi) : NIGHT.hemi[2] * (c.low ? 2 : 1); } }); // phones: no env light / torch lights, so more moonlit fill
    sun.color.set(NIGHT.moon.color); sun.intensity = c.clear ? (c.low ? 1.3 : NIGHT.clear.moon) : NIGHT.moon.intensity;
    if (scene.environment) scene.environmentIntensity = NIGHT.env;
    scene.background = new THREE.Color(NIGHT.fog.color);
    scene.fog = c.clear ? new THREE.Fog(NIGHT.fog.color, NIGHT.clear.near, NIGHT.clear.far * (c.far ? 3 : 1)) : new THREE.Fog(NIGHT.fog.color, NIGHT.fog.near, NIGHT.fog.far);
    this.nightSky(); this.nightSea();
    // lighthouse: warm lantern + a slow sweeping beam (two additive cones back to back)
    this.beam = lighthouseBeam(c); if (!c.lighthouse) return;
    this.group.add(this.beam);
    if (!c.low && !c.far) { this.lantern = new THREE.PointLight(0xffe2a8, 30, 40, 1.6); this.lantern.position.copy(this.beam.position); this.group.add(this.lantern); }
  }
  /** The fort's wall meshes (bullet holes are shot into them once the stations are known). */
  setWalls(objs: THREE.Object3D[]) { this.walls = objs; }
  /** Bursts of bullet holes on the walls around each station / gate: where the last garrison made its stands. */
  private shootWalls(list: { id: string; x: number; y: number }[]) {
    const c = this.c, objs = this.walls!; this.holed = true;
    for (const o of objs) o.updateMatrixWorld(true);
    let sd = 9; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
    const mat = new THREE.MeshStandardMaterial({ map: holeTex(), transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    const geo = new THREE.PlaneGeometry(1, 1), ray = new THREE.Raycaster(), q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), nrm = new THREE.Matrix3();
    const holes: THREE.Matrix4[] = [];
    for (const st of list) {
      const o = new THREE.Vector3(st.x * c.S, c.h(st.x, st.y) + 1.5, st.y * c.S);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2 + r() * 0.5, d = new THREE.Vector3(Math.cos(a), (r() - 0.4) * 0.25, Math.sin(a)).normalize();
        ray.set(o, d); ray.far = 14;
        const hit = ray.intersectObjects(objs, true)[0]; if (!hit?.face) continue;
        const n = hit.face.normal.clone().applyMatrix3(nrm.getNormalMatrix(hit.object.matrixWorld)).normalize(); if (Math.abs(n.y) > 0.6) continue; // walls, not floors
        if (n.dot(d) > 0) n.negate();
        const t1 = new THREE.Vector3(-n.z, 0, n.x).normalize(), up = new THREE.Vector3().crossVectors(n, t1);
        q.setFromUnitVectors(Z, n);
        for (let i = 0, m = 5 + Math.floor(r() * 9); i < m; i++) { // a burst: tight group with a few strays
          const sp = i < 3 ? 0.35 : 1.3, p = hit.point.clone().addScaledVector(t1, (r() - 0.5) * sp * 2).addScaledVector(up, (r() - 0.5) * sp).addScaledVector(n, 0.015), sz = 0.07 + r() * 0.09;
          const qq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(Z, r() * 6.28));
          holes.push(new THREE.Matrix4().compose(p, qq, new THREE.Vector3(sz, sz, sz)));
        }
      }
    }
    if (!holes.length) return;
    const im = new THREE.InstancedMesh(geo, mat, holes.length); holes.forEach((m, i) => im.setMatrixAt(i, m)); im.name = 'bullet-holes'; im.renderOrder = 1; im.frustumCulled = false;
    this.group.add(im);
  }
  /** t215: moonlight on the sea, its spray and the clouds (their shaders carry their own daylight colours). */
  private nightSea() {
    const c = this.c, N = NIGHT.sea, set = (u: Record<string, THREE.IUniform>, k: string, hex: number) => { (u[k]?.value as THREE.Color | undefined)?.setHex(hex); };
    const o = c.ocean?.mat.uniforms;
    if (o) { for (const k of ['uDeep', 'uMid', 'uShallow']) (o[k].value as THREE.Color).multiplyScalar(N.deep); set(o, 'uHor', N.hor); set(o, 'uZen', N.zen); set(o, 'uWarm', N.warm); set(o, 'uSunCol', N.moon); set(o, 'uFoamCol', N.foam); }
    const s = (c.spray?.points.material as THREE.ShaderMaterial | undefined)?.uniforms; if (s) { set(s, 'uCol', 0x6f80a0); set(s, 'uShade', 0x2c374c); }
    const k = ((c.clouds as THREE.Mesh | undefined)?.material as THREE.ShaderMaterial | undefined)?.uniforms; if (k) { set(k, 'uLit', NIGHT.cloud.lit); set(k, 'uShade', NIGHT.cloud.shade); set(k, 'uHor', NIGHT.cloud.hor); }
  }
  /** Height (m) of the lighthouse's lantern, once its model is in. */
  setLantern(y: number) { this.beam.position.y = y; if (this.lantern) this.lantern.position.y = y; }
  /** t215: lamp posts by the base (px). `lit` of them carry a real light, the rest only glow. */
  addLamps(at: [number, number][], lit = 2) {
    const c = this.c, wood = new THREE.MeshStandardMaterial({ color: 0x2a211a, roughness: 0.9 }), glass = new THREE.MeshBasicMaterial({ color: 0xffd79a, toneMapped: false });
    const post = new THREE.CylinderGeometry(0.045, 0.06, 2.5, 8).translate(0, 1.25, 0), arm = new THREE.BoxGeometry(0.05, 0.05, 0.5).translate(0, 2.42, 0.2), box = new THREE.CylinderGeometry(0.1, 0.13, 0.26, 6).translate(0, 2.2, 0.4), cap = new THREE.ConeGeometry(0.19, 0.12, 6).translate(0, 2.39, 0.4);
    const n = at.length, bodies = [post, arm, cap].map((g) => new THREE.InstancedMesh(g, wood, n)), glow = new THREE.InstancedMesh(box, glass, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
    const halo = new THREE.SpriteMaterial({ map: radial([[0, 'rgba(255,214,140,0.95)'], [0.2, 'rgba(255,176,84,0.4)'], [1, 'rgba(255,140,40,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    at.forEach(([x, y], i) => {
      const p = new THREE.Vector3(x * c.S, c.h(x, y), y * c.S), a = i * 2.4; m.compose(p, q.setFromAxisAngle(up, a), one); for (const b of [...bodies, glow]) b.setMatrixAt(i, m);
      const g = new THREE.Vector3(Math.sin(a) * 0.4, 2.2, Math.cos(a) * 0.4).add(p), sp = new THREE.Sprite(halo); sp.position.copy(g); sp.scale.setScalar(2.2); this.group.add(sp);
      if (i < lit) { const l = new THREE.PointLight(NIGHT.lamp.color, NIGHT.lamp.intensity, NIGHT.lamp.dist, 1.7); l.position.copy(g); this.group.add(l); }
    });
    glow.name = 'lamps'; for (const b of [...bodies, glow]) { b.computeBoundingSphere(); this.group.add(b); }
  }
  /** Re-assert night lighting after async loads (the HDR environment sets its own intensity). */
  private keen = false;
  /** t241: whoever plays a monster has no lamp on a gun: its eyes take in more of the dark. */
  eyes(on: boolean) {
    if (on === this.keen) return; this.keen = on; const k = on ? 1 : -1;
    this.c.renderer.toneMappingExposure *= 1.6 ** k; this.c.scene.traverse((o) => { const h = o as THREE.HemisphereLight; if (h.isHemisphereLight) h.intensity *= 1.9 ** k; });
  }
  envLoaded() { this.c.scene.environmentIntensity = NIGHT.env; }
  private nightSky() {
    const sky = this.c.sky; if (!sky) return;
    for (const n of ['skyphoto', 'sunglow']) { const o = sky.getObjectByName(n); if (o) o.visible = false; }
    const dome = sky.children.find((o) => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('color')) as THREE.Mesh | undefined;
    if (dome) {
      const pos = dome.geometry.getAttribute('position'), col = dome.geometry.getAttribute('color') as THREE.BufferAttribute, n = new THREE.Vector3(), cc = new THREE.Color();
      const Z = new THREE.Color(NIGHT.sky.zenith), H = new THREE.Color(NIGHT.sky.horizon), L = new THREE.Color(NIGHT.sky.low), M = new THREE.Color(0x2a3550);
      for (let i = 0; i < pos.count; i++) {
        n.fromBufferAttribute(pos, i).normalize();
        if (n.y < 0) cc.copy(H).lerp(L, Math.min(1, -n.y * 4)); else cc.copy(H).lerp(Z, Math.pow(n.y, 0.45));
        cc.lerp(M, Math.pow(Math.max(0, n.dot(this.c.sunDir)), 8) * 0.8); // moon halo
        col.setXYZ(i, cc.r, cc.g, cc.b);
      }
      col.needsUpdate = true;
    }
    // stars (fixed seed), brighter toward the zenith
    let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const N = 1400, p = new Float32Array(N * 3), cl = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = r() * Math.PI * 2, v = Math.asin(0.08 + r() * 0.92), R = 340;
      p.set([Math.cos(u) * Math.cos(v) * R, Math.sin(v) * R, Math.sin(u) * Math.cos(v) * R], i * 3);
      const b = (0.35 + r() * 0.65) * (0.5 + 0.5 * Math.sin(v)); cl.set([b * 0.9, b * 0.95, b], i * 3);
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(p, 3)); sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ size: 2.6, map: radial([[0, 'rgba(255,255,255,1)'], [0.35, 'rgba(255,255,255,0.8)'], [1, 'rgba(255,255,255,0)']], 32), sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true }));
    stars.renderOrder = -1; stars.name = 'stars'; sky.add(stars);
    // the moon where the light comes from: a pale disc with a soft halo
    const moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, 'rgba(240,244,255,1)'], [0.16, 'rgba(226,232,248,1)'], [0.19, 'rgba(160,180,230,0.35)'], [0.5, 'rgba(110,130,190,0.12)'], [1, 'rgba(80,100,160,0)']], 256), depthWrite: false, fog: false, transparent: true, blending: THREE.AdditiveBlending }));
    moon.position.copy(this.c.sunDir).multiplyScalar(330); moon.scale.setScalar(110); moon.name = 'moon'; sky.add(moon);
  }
  /** Torches at the stations (a strong orange one at the forge); splatter near the spawn points once known. */
  syncStations(list: { id: string; x: number; y: number }[], spawns: [number, number][]) {
    const c = this.c;
    for (const st of list) {
      if (this.torches.has(st.id)) continue;
      const forge = st.id === 'forge', gate = st.id.startsWith('g_');
      const base = c.h(st.x, st.y) + (forge ? 1.6 : gate ? 3.4 : 2.6);
      const flame = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flameTex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      flame.scale.setScalar(forge ? 2.6 : 0.9); flame.position.set(st.x * c.S + (forge || gate ? 0 : 0.9), base, st.y * c.S); this.group.add(flame);
      let light: THREE.PointLight | null = null;
      if (!c.low || forge) { const T = forge ? NIGHT.forge : NIGHT.torch; light = new THREE.PointLight(T.color, T.intensity, T.dist, 1.8); light.position.copy(flame.position); light.position.y += 0.3; this.group.add(light); }
      if (forge) { // the forge burns: a wide orange halo you can find from across the fort, and a heat column
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: radial([[0, 'rgba(255,170,60,0.9)'], [0.3, 'rgba(255,110,20,0.35)'], [1, 'rgba(255,70,0,0)']]), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false }));
        halo.scale.setScalar(9); halo.position.copy(flame.position); halo.position.y += 0.4; this.group.add(halo);
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.6, 26, 20, 1, true).translate(0, 13, 0), new THREE.MeshBasicMaterial({ color: 0xff7a1e, transparent: true, opacity: 0.09, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
        col.position.set(st.x * c.S, c.h(st.x, st.y), st.y * c.S); this.group.add(col);
      }
      this.torches.set(st.id, { light, flame, base: forge ? NIGHT.forge.intensity : NIGHT.torch.intensity, ph: Math.random() * 10 });
    }
    for (const [id, tq] of this.torches) if (!list.some((s) => s.id === id) && id.startsWith('g_')) { this.group.remove(tq.flame); if (tq.light) this.group.remove(tq.light); this.torches.delete(id); } // an opened gate's torch goes with it
    if (!this.holed && this.walls && list.length) this.shootWalls(list);
    if (!this.splatted && spawns.length) {
      this.splatted = true; let sd = 5; const r = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
      const tex = [splatTex(3), splatTex(17), splatTex(29)];
      const mats = tex.map((t) => new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      for (const [x, y] of spawns) for (let k = 0; k < 4; k++) {
        const px = x + (r() - 0.5) * 50, py = y + (r() - 0.5) * 50, sz = 1.2 + r() * 2.2, hh = c.h(px, py);
        // only on flat ground (a splat across a wall edge would float)
        const sl = Math.max(...[[3, 0], [-3, 0], [0, 3], [0, -3]].map(([dx, dy]) => Math.abs(c.h(px + dx * sz / c.S / 3, py + dy * sz / c.S / 3) - hh)));
        if (sl > 0.25) continue;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz).rotateX(-Math.PI / 2).rotateY(r() * 6.28), mats[k % 3]);
        m.position.set(px * c.S, hh + 0.03, py * c.S); m.receiveShadow = true; m.renderOrder = 1; this.group.add(m);
      }
    }
  }
  /** t296: how far the lights of the night are up (0..1), between day and dark. */
  private k = 1; private own = new WeakMap<object, number>();
  level(k: number) {
    if (Math.abs(k - this.k) < 1e-3 && (k === this.k || (k > 0 && k < 1))) return; this.k = k; const base = (o: object, v: number) => { let b = this.own.get(o); if (b == null) this.own.set(o, (b = v)); return b; }, done = new Set<THREE.Material>();
    this.group.traverse((o) => { const l = o as THREE.PointLight; if (l.isLight) { l.intensity = base(l, l.intensity) * k; return; }
      const m = (o as THREE.Mesh).material as THREE.Material & { uniforms?: { uCol?: { value: THREE.Color } } } | undefined; if (!m || m.blending !== THREE.AdditiveBlending || done.has(m)) return; done.add(m); // (a colour is scaled by its own length, so it has to start from the full one)
      if (m.uniforms?.uCol) { const c = m.uniforms.uCol.value, b = base(c, Math.max(c.r, c.g, c.b)), now = Math.max(c.r, c.g, c.b); c.multiplyScalar((b * Math.max(k, 1e-4)) / now); } else m.opacity = base(m, m.opacity) * k; });
  }
  update(dt: number) {
    this.t += dt;
    this.beam.rotation.y = this.t * NIGHT.beam.speed;
    for (const tq of this.torches.values()) {
      const f = 0.82 + 0.12 * Math.sin(this.t * 9 + tq.ph) + 0.08 * Math.sin(this.t * 23 + tq.ph * 2);
      if (tq.light) tq.light.intensity = tq.base * f * this.k;
      const s = tq.flame.scale.x; tq.flame.scale.set(s, s * (0.95 + 0.1 * f), 1); (tq.flame.material as THREE.SpriteMaterial).opacity = (0.75 + 0.25 * f) * this.k;
    }
  }
}
