// t294: the battleship's Sunfall Nuke in first person. It climbs off the deck on a pillar of smoke, comes down glowing, and then:
//  - a light that outshines the sun and throws every shadow away from itself, then a red glow under a darkened sky while your eyes recover;
//  - a shell of mist and a wall of dust run out over the land and hit you a moment after the light does;
//  - a mushroom cloud 320 m tall, filmed from a gas simulation (tools/fxbake/nuke.py): lit by the day's own sun and sky, burning from inside, gliding
//    from one picture to the next along its own motion. One draw for all of it. It leans over you when you stand below, and the sea mirrors it;
//  - embers and ash that come down around you for a while.
import * as THREE from 'three';
import type { Strike } from '../game/Game';
import { NUKE } from '../data/abilities';
import { SCALE } from '../core/scale';
import { NUKE_ART as ART } from './nukeArt';
import { greys } from './vfxArt';
import { FXU } from './vfxMat';
import type { Vfx3D } from './vfx3d';

/** What the nuke needs from the picture it happens in. */
export interface NukeStage { vfx: Vfx3D; camera: THREE.Camera; /** weak machine or phone */ low: boolean; /** the camera is thrown about: how hard (0..1) */ jolt(k: number): void; renderer: THREE.WebGLRenderer }
/** Height of the finished cloud (m); seconds it climbs; seconds until it is gone. */
export const CLOUD = { h: 335, rise: 13, life: 28 }, /** after this picture its skirts hide the stem */ LAST = 42;
const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, R = Math.random, TAU = Math.PI * 2;

const TEX = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, m: { value: null as THREE.Texture | null }, n: { value: null as THREE.Texture | null } };
let coming: Promise<boolean> | null = null;
/** The pictures are fetched once somebody owns a nuke, not before. */
export function loadNuke(low: boolean, r?: THREE.WebGLRenderer): Promise<boolean> {
  return coming ??= Promise.all([greys(`nuke${low ? '_s' : ''}_a`, 3), greys(`nuke${low ? '_s' : ''}_b`, 3), greys('nuke_m', 2)]).then(([a, b, m]) => {
    Object.assign(TEX.a, { value: a }); TEX.b.value = b; TEX.m.value = m; TEX.n.value = lumps(); if (r) for (const t of [a, b, m, TEX.n.value]) { try { r.initTexture(t); } catch { /* the card is away: it is sent when it is drawn */ } } return true;
  }).catch((e) => { console.warn('[nuke] pictures', e); coming = null; return false; });
}
/** Round heads with creases between them, repeating: what the cloud's picture is too coarse to hold when it fills the sky. (The nearest of scattered points, three sizes of it.) */
function lumps() {
  const N = 256, im = new ImageData(N, N), lay = [[6, 0.5], [13, 0.32], [27, 0.18]].map(([c, a], k) => { let s = 771 + k * 97; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); return { c, a, v: Float32Array.from({ length: c * c * 2 }, r) }; }), far = (c: number, v: Float32Array, X: number, Y: number) => { const i = Math.floor(X), j = Math.floor(Y); let m = 9; for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) { const k = (((q + c) % c) * c + ((p + c) % c)) * 2, x = p + v[k] - X, y = q + v[k + 1] - Y; m = Math.min(m, x * x + y * y); } return Math.sqrt(m); };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let o = 0, bx = 0, by = 0; for (const { c, a, v } of lay) { const d = Math.min(1, far(c, v, (x / N + bx) * c, (y / N + by) * c)); o += a * (1 - d * d); bx += d * 0.02; by -= d * 0.02; } const k = (y * N + x) * 4; im.data[k] = im.data[k + 1] = im.data[k + 2] = Math.max(0, Math.min(1, (o - 0.35) / 0.6)) * 255; im.data[k + 3] = 255; }
  const c = document.createElement('canvas'); c.width = c.height = N; c.getContext('2d')!.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.name = 'nuke-lumps'; return t;
}

const VERT = /* glsl */`
uniform vec3 uSun, uSunCol, uSky, uEarth, uGlow; uniform vec2 uFog; uniform vec3 uLean; uniform float uH, uSpan;
varying vec2 vP, vSun; varying vec3 vR, vL, vU, vF, vB; varying vec3 vK;
vec3 amb(float up) { return mix(uEarth, uSky, up * 0.5 + 0.5); }
void main() {
  vec3 at = modelMatrix[3].xyz, to = cameraPosition - at; to.y = 0.0; to = normalize(to + vec3(1e-4, 0.0, 0.0)); vec3 right = vec3(to.z, 0.0, -to.x), up = normalize(vec3(0.0, 1.0, 0.0) + to * uLean.x); // it turns to you, and its head comes out over you
  vP = vec2((uv.x - 0.5) * uSpan, uv.y * uSpan); vec3 w = at + (right * vP.x + up * vP.y) * uH; vec4 mv = viewMatrix * vec4(w, 1.0);
  vec3 l = vec3(dot(uSun, right), dot(uSun, up), dot(uSun, to)), q = l * l; vSun = l.xy; vR = amb(0.0); vL = vR; vU = amb(1.0); vF = amb(0.1); vB = amb(-0.8);
  vR += uSunCol * (l.x > 0.0 ? q.x : 0.0); vL += uSunCol * (l.x < 0.0 ? q.x : 0.0); vU += uSunCol * q.y; vF += uSunCol * (l.z > 0.0 ? q.z : 0.0); vB += uSunCol * (l.z < 0.0 ? q.z * 0.8 : 0.0);
  float far = length(at.xz - cameraPosition.xz); vK = vec3(smoothstep(uFog.x, uFog.y, length(mv.xyz)) * 0.55, smoothstep(6.0, 40.0, -mv.z), mix(1.0, 0.4, smoothstep(90.0, 260.0, far))); // (the folds are for when it fills the sky)
  gl_Position = projectionMatrix * mv;
}`;
const FRAG = /* glsl */`
uniform sampler2D tA, tB, tM, tN; uniform vec3 uFogCol, uGlow, uHead; uniform vec4 uF0, uF1; uniform vec2 uStep; uniform float uMix, uHot, uGone, uT, uAge, uAge2, uMir;
varying vec2 vP, vSun; varying vec3 vR, vL, vU, vF, vB; varying vec3 vK;
const vec2 GRID = vec2(${ART.cols}.0, ${ART.rows}.0);
vec2 cell(vec4 f, vec2 uv) { return (vec2(f.x, GRID.y - 1.0 - f.y) + clamp(uv, 0.004, 0.996)) / GRID; }
vec2 inside(vec2 uv) { return step(vec2(0.0), uv) * step(uv, vec2(1.0)); }
float bumps(vec2 q) { return texture2D(tN, q).r * 0.62 + texture2D(tN, mat2(1.9, 1.5, -1.5, 1.9) * q + vec2(0.37, uT * 0.03)).r * 0.38; }
vec3 glow(float h) { float a = h * h, b = a * a; return vec3(9.5 * pow(h, 3.3), 4.2 * pow(h, 4.5), 1.3 * b * a); }
void main() {
  // each picture shows its own piece of the world; between two of them everything is pushed along the way it was going
  vec2 u0 = vec2(vP.x / uF0.z + 0.5, vP.y / uF0.z), u1 = vec2(vP.x / uF1.z + 0.5, vP.y / uF1.z), m0 = texture2D(tM, cell(uF0, u0)).rg * 2.0 - 1.004, m1 = texture2D(tM, cell(uF1, u1)).rg * 2.0 - 1.004;
  u0 -= m0 * uStep.x * uMix / uF0.z; u1 += m1 * uStep.x * (1.0 - uMix) / uF1.z;
  vec2 i0 = inside(u0), i1 = inside(u1); vec2 c0 = cell(uF0, u0), c1 = cell(uF1, u1); vec3 B = mix(texture2D(tB, c0).rgb * i0.x * i0.y, texture2D(tB, c1).rgb * i1.x * i1.y, uMix); B.g = 1.0 - pow(1.0 - min(B.g, 1.0), mix(1.15, 1.7, smoothstep(uHead.x - uHead.y * 1.4, uHead.x - uHead.y * 0.3, vP.y))); float a = B.g; if (a < 0.006 && B.b < 0.02) discard;
  vec3 A = mix(texture2D(tA, c0).rgb, texture2D(tA, c1).rgb, uMix);
  #ifndef NUKE_LITE
  // from afar the great billows count, not the small ones
  float big = mix(0.85, 0.25, vK.z) * uAge2; A = mix(A, mix(texture2D(tA, c0, 2.6).rgb, texture2D(tA, c1, 2.6).rgb, uMix), big); B.r = mix(B.r, mix(texture2D(tB, c0, 2.6).r, texture2D(tB, c1, 2.6).r, uMix), big);
  A *= mix(vec3(1.0), 0.5 + 1.0 * smoothstep(0.12, 0.7, A), big);
  #endif
  // finer folds than the pictures hold; they roll outward with the head
  vec2 q = vP * 2.6 - vec2(0.0, uT * 0.02); float n = bumps(q), edge = 4.0 * a * (1.0 - a), rel = 0.0;
  #ifndef NUKE_LITE
  float fine = texture2D(tN, q * 6.3 + vec2(0.11, 0.53)).r - 0.55; n = mix(0.55, clamp(n + fine * 0.3, 0.0, 1.0), 0.25 + 0.75 * vK.z); float patchy = mix(0.25, 1.35, smoothstep(0.3, 0.8, texture2D(tN, q * 0.31 + 0.2).r)) * vK.z; rel = clamp((bumps(q) - bumps(q + vSun * 0.035)) * 1.7 + fine * 0.3, -0.5, 0.5) * patchy; // the side of each fold that faces the sun
  #endif
  float d = clamp(a - edge * (0.62 - n) * 0.9, 0.0, 1.0), thin = smoothstep(0.0, 0.9, (1.0 - uGone) * 1.55 - (1.0 - n) * 0.5); // at last it thins out, between the folds first
  float keep = d / max(a, 1e-3) * thin; a = d * thin;
  float fold = (0.5 + 0.9 * n) * (1.0 + rel), front = B.r; A *= A * 1.6 * fold; B.r *= B.r * 1.5 * fold;
  float y = vP.y; vec3 body = mix(vec3(0.25, 0.19, 0.14), mix(vec3(0.10, 0.07, 0.052), vec3(0.78, 0.73, 0.68), uAge), smoothstep(uHead.x - uHead.y * 1.25, uHead.x - uHead.y * 0.2, y)); // earth in the stem; the head is foul at first and pales as it climbs
  body *= 0.5 + 0.5 * smoothstep(uHead.x - uHead.y * 1.3, uHead.x + uHead.y * 0.25, y + (front - 0.7) * 0.2) + 0.28 * (1.0 - smoothstep(0.0, 0.22, y)); // it stands in its own shade below the head
  vec3 lit = (vR * A.r + vL * A.g + vU * A.b + vF * B.r + vB * (B.r * 0.42 + a * (1.0 - a) * 0.9)) * 0.62 * body;
  vec2 h = (vP - vec2(0.0, uHead.x - uHead.y * 0.35)) / uHead.y; float near = exp(-dot(h, h) * 0.9); lit += uGlow * near * (B.r * 0.55 + A.b * 0.12) * body; lit += uGlow * 0.5 * exp(-y * 9.0) * B.r * body; // the fire inside lights its own smoke
  vec3 heat = glow(clamp(B.b * uHot * (1.35 - 1.25 * n * uAge2) * mix(1.35, 0.62, smoothstep(0.45, 0.85, front) * uAge2), 0.0, 1.0)) * keep;
  float low = smoothstep(0.0, 0.035, y); a *= low * vK.y; lit *= low * vK.y * keep; heat *= low * vK.y;
  vec3 rgb = mix(lit, uFogCol * a, vK.x) + heat * (1.0 - vK.x * 0.6); float w = max(a, min(1.0, max(rgb.r, max(rgb.g, rgb.b)))); if (w < 0.004) discard;
  gl_FragColor = vec4(rgb / max(w, 1e-3), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * w, mix(max(a, w * 0.7), w, uMir));
}`;
const SHELL_V = 'varying float vE; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal), e = normalize(cameraPosition - w.xyz); vE = abs(dot(n, e)); vY = position.y; gl_Position = projectionMatrix * viewMatrix * w; }';
const SHELL_F = 'varying float vE; varying float vY; uniform float uK; uniform vec3 uC; void main() { float rim = pow(1.0 - vE, 3.0) * smoothstep(0.02, 0.25, vY) * uK; if (rim < 0.004) discard; gl_FragColor = vec4(uC, 1.0);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\ngl_FragColor.a = rim; }';

export type Ground = (x: number, y: number) => number;
export class Nuke3D {
  t: number; readonly root = new THREE.Group(); private cloud: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private shell: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private flash: THREE.Sprite; private jet: THREE.Mesh; private aim: THREE.Mesh;
  private v = new THREE.Vector3(); private v1 = new THREE.Vector3(); private gone = -1; private hit = false; private ash = 0; private puffs = 0; private done = false; /** for tests */ readonly info = { frame: 0, hit: 0, light: 0, alpha: 0 };
  constructor(readonly s: Strike, private st: NukeStage, private S: number, private h: Ground, private rocket: THREE.Mesh) {
    this.t = s.t; const r = this.root; r.name = 'nuke'; r.userData.arcade = true; rocket.visible = false; r.add(rocket); void loadNuke(st.low, st.renderer);
    const lit = (c: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false });
    this.jet = new THREE.Mesh(new THREE.ConeGeometry(0.6, 5, 12, 1, true).rotateX(Math.PI).translate(0, -4.6, 0), lit(0xffa040)); this.aim = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2), lit(0xff4a2a));
    const g = new THREE.PlaneGeometry(1, 1); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, CLOUD.h * 0.5, 0), CLOUD.h * 0.85);
    this.cloud = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'NukeCloud', vertexShader: VERT, fragmentShader: FRAG, defines: st.low ? { NUKE_LITE: 1 } : {}, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      uniforms: { uSun: FXU.uSun, uSunCol: FXU.uSunCol, uSky: FXU.uSky, uEarth: FXU.uEarth, uFog: FXU.uFog, uFogCol: FXU.uFogCol, tA: TEX.a, tB: TEX.b, tM: TEX.m, tN: TEX.n, uH: { value: CLOUD.h }, uSpan: { value: 1 }, uLean: { value: new THREE.Vector3() }, uF0: { value: new THREE.Vector4() }, uF1: { value: new THREE.Vector4() }, uStep: { value: new THREE.Vector2() }, uMix: { value: 0 }, uHot: { value: 1 }, uGone: { value: 0 }, uT: { value: 0 }, uAge: { value: 0 }, uAge2: { value: 0 }, uMir: { value: 0 }, uGlow: { value: new THREE.Color() }, uHead: { value: new THREE.Vector3() } } }));
    this.cloud.name = 'nuke-cloud'; this.cloud.renderOrder = 5;
    this.cloud.onBeforeRender = (gl) => { const m = this.cloud.material, on = gl.getRenderTarget()?.texture.name === 'sea-mirror'; m.uniforms.uMir.value = on ? 1 : 0; m.uniformsNeedUpdate = true; m.blendSrcAlpha = on ? THREE.OneFactor : THREE.ZeroFactor; m.blendDstAlpha = on ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor; }; // in the sea's picture of the world alpha says what is there; on the screen it belongs to the puddles
    this.shell = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, Math.PI / 2), new THREE.ShaderMaterial({ name: 'NukeShell', vertexShader: SHELL_V, fragmentShader: SHELL_F, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uK: { value: 0 }, uC: { value: new THREE.Color(0xf3efe6) } } })); this.shell.renderOrder = 6;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, q = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (const [o, a] of [[0, 1], [0.1, 0.95], [0.25, 0.5], [0.5, 0.16], [0.75, 0.04], [1, 0]]) q.addColorStop(o, `rgba(255,255,255,${a})`); x.fillStyle = q; x.fillRect(0, 0, 128, 128);
    this.flash = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: 0xfff0d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false, fog: false })); this.flash.renderOrder = 7;
    for (const o of [this.jet, this.aim, this.cloud, this.shell, this.flash]) { o.visible = false; if (o !== this.cloud) o.frustumCulled = false; r.add(o); }
  }
  /** where the missile is, `q` seconds after the press */
  private way(q: number, o: THREE.Vector3) {
    const { s, S, h } = this, n = s.nuke!; if (q < NUKE.up) { const u = q / NUKE.up; return o.set(n.x * S + u * u * 6, h(n.x, n.y) + 5 + (0.12 * u + 0.88 * u ** 2.6) * 130, n.y * S); }
    const u = Math.min(1, (q - NUKE.up) / (NUKE.fall - NUKE.up)); return o.set(s.x * S - (1 - u) * 26, h(s.x, s.y) + (1 - u ** 1.7) * 140, s.y * S);
  }
  /** One step. False: it is over. */
  step(dt: number, dim: boolean): boolean {
    const { s, S, h } = this; if (this.done) return false; this.t += dt; if (s.t < 90) this.t = Math.max(this.t, s.t); const t = this.t, V = this.st.vfx;
    if (t < NUKE.fall) { this.fly(t, dt, V); this.cloud.visible = !!TEX.b.value; this.shell.visible = true; this.shell.scale.setScalar(1e-3); this.cloud.material.uniforms.uSpan.value = 0; return true; } // (both go through the card once while it flies, or the blast would wait for them)
    this.rocket.visible = this.jet.visible = this.aim.visible = false; const e = t - NUKE.fall; if (e > CLOUD.life) { this.done = true; return false; }
    const x = s.x * S, z = s.y * S, gy = Math.max(h(s.x, s.y), V.sea), eye = this.st.camera.getWorldPosition(this.v), far = Math.hypot(eye.x - x, eye.z - z);
    if (this.gone < 0) { this.gone = 1; if (e < 0.6) { V.explosion(x, gy + 0.6, z, 7, true, dim ? 0.4 : 1, gy); this.skirt(x, gy, z, V); } }
    // the flash
    { const k = e < 0.08 ? e / 0.08 : Math.max(0, 1 - (e - 0.08) / 1.5) ** 2.6, m = this.flash.material; this.flash.position.set(x, gy + 14 + e * 12, z); this.flash.scale.setScalar(CLOUD.h * (1.3 + 1.6 * Math.exp(-e * 2.5))); m.opacity = k * (dim ? 0.25 : 1); this.flash.visible = m.opacity > 0.01; const q = Math.max(sm(0.2, 1.2, e), 1 - sm(0.05, 0.5, FXU.uSky.value.g)); m.color.setRGB(1, 0.93 - 0.3 * q, 0.8 - 0.5 * q); }
    // the mist the wave leaves, and the wave itself when it gets to you
    { const r = Math.max(1, e * NUKE.speed * S * 0.62), k = sm(0, 0.05, e) * Math.max(0, 1 - e / 1.15) ** 1.4; this.shell.position.set(x, gy - 2, z); this.shell.scale.set(r, r * 0.86, r); this.shell.material.uniforms.uK.value = k * (dim ? 0.3 : 0.75); this.shell.visible = k > 0.01; (this.shell.material.uniforms.uC.value as THREE.Color).copy(FXU.uSky.value).multiplyScalar(0.9).add(this.tint.setRGB(1.6, 1, 0.55).multiplyScalar(Math.exp(-e * 2))); }
    if (!this.hit && e * NUKE.speed * S > far) { this.hit = true; if (e < 3) this.gust(eye, x, z, far, V); }
    if (this.hit && e < 4) this.st.jolt((e < 0.1 ? 1 : 0.35) * Math.exp(-e * 1.1) * Math.max(0.25, 1.2 - far / 420) * dt * 9);
    this.film(e, x, gy, z, eye, far, dim); this.fallout(e, dt, eye, far, V);
    return true;
  }
  private tint = new THREE.Color();
  /** The cloud: which two pictures, how far between them, how hot, how far gone. */
  private film(e: number, x: number, gy: number, z: number, eye: THREE.Vector3, far: number, dim: boolean) {
    const m = this.cloud.material.uniforms, N = LAST; this.cloud.visible = !!TEX.b.value; if (!this.cloud.visible) return;
    const f = Math.min(N - 1e-3, N * Math.min(1, e / CLOUD.rise) ** (1 / ART.pow)), i = Math.floor(f), j = i + 1, w = f - i, late = Math.max(0, e - CLOUD.rise), put = (v: THREE.Vector4, k: number) => v.set(k % ART.cols, Math.floor(k / ART.cols), ART.size[k], 0), mix = (a: readonly number[]) => a[i] + (a[j] - a[i]) * w;
    put(m.uF0.value, i); put(m.uF1.value, j); m.uMix.value = w; m.uStep.value.x = Math.max(1, ART.at[j] - ART.at[i]) * ART.motion;
    const grow = 1 + 0.13 * (1 - Math.exp(-late / 9)), y = mix(ART.head), r = mix(ART.wide); m.uSpan.value = Math.max(ART.size[i], ART.size[j]) * 1.01; m.uH.value = CLOUD.h * grow; m.uHead.value.set(y, r, 0); m.uT.value = e; this.info.frame = f;
    m.uHot.value = HOT.reduce((v, [t, h], k) => (k && e >= HOT[k - 1][0] ? HOT[k - 1][1] + (h - HOT[k - 1][1]) * Math.min(1, (e - HOT[k - 1][0]) / (t - HOT[k - 1][0])) : v), HOT[0][1]) * (dim ? 0.8 : 1); m.uAge.value = sm(4.5, 15, e); m.uAge2.value = sm(0.6, 2.6, e); m.uGone.value = sm(CLOUD.life - 9.5, CLOUD.life, e);
    const g = (dim ? 0.5 : 1) * (4 * Math.exp(-e * 1.1) + 0.9 * (1 - sm(4, 14, e))); (m.uGlow.value as THREE.Color).setRGB(g, g * 0.3, g * 0.06);
    this.cloud.position.set(x + late * 0.7, gy - 1.5, z + late * 0.3); // and goes off with the wind
    const top = Math.atan2(CLOUD.h * y - (eye.y - gy), Math.max(10, far)); m.uLean.value.x = 0.42 * sm(0.45, 1.15, top);
  }
  /** Dust that really stands round the foot of it, so the picture has a front and a back. */
  private skirt(x: number, gy: number, z: number, V: Vfx3D) {
    const wet = gy <= V.sea + 0.1, D = wet ? [0.85, 0.92, 0.96] : [0.55, 0.46, 0.35], n = V.many(22);
    for (let i = 0; i < n; i++) { const a = ((i + R() * 0.6) / n) * TAU, c = Math.cos(a), q = Math.sin(a), v = 42 + R() * 22, d = 9 + R() * 6, X = x + c * d, Z = z + q * d; V.emit('dust', { spare: i % 3 ? 1 : 0, x: X, y: gy + 3, z: Z, vx: c * v, vy: 1.5 + R() * 2, vz: q * v, drag: 1.05, life: 4.5 + R() * 3, s0: 9, s1: 26 + R() * 14, rot: R() * TAU, spin: (R() - 0.5) * 0.35, a: 0.8, r: D[0], g: D[1], b: D[2], delay: R() * 0.25, gy }); }
  }
  /** The wave goes over you: dust and grit from where it came. */
  private gust(eye: THREE.Vector3, x: number, z: number, far: number, V: Vfx3D) {
    const k = Math.max(0.3, 1.25 - far / 420), dx = (eye.x - x) / Math.max(1, far), dz = (eye.z - z) / Math.max(1, far), S = this.S; this.info.hit = k; this.st.jolt(k);
    for (let i = V.many(Math.round(16 * k)); i > 0; i--) { const s = (R() - 0.5) * 26, b = -7 - R() * 9, X = eye.x + dx * b - dz * s, Z = eye.z + dz * b + dx * s, g = this.h(X / S, Z / S), v = 15 + R() * 12; V.emit('dust', { spare: 1, x: X, y: g + 0.5 + R() * 1.5, z: Z, vx: dx * v, vy: 0.6 + R(), vz: dz * v, drag: 1.2, life: 1.2 + R() * 1.1, s0: 1.4, s1: 5 + R() * 4, rot: R() * TAU, spin: (R() - 0.5), a: 0.42 * k, r: 0.56, g: 0.48, b: 0.37, gy: g, delay: R() * 0.18 }); }
    for (let i = V.many(Math.round(26 * k)); i > 0; i--) { const s = (R() - 0.5) * 14, b = -3 - R() * 8, X = eye.x + dx * b - dz * s, Z = eye.z + dz * b + dx * s, g = this.h(X / S, Z / S), v = 13 + R() * 14; V.emit('stone', { x: X, y: g + 0.2 + R() * 2.2, z: Z, vx: dx * v, vy: 1 + R() * 3, vz: dz * v, life: 0.8 + R() * 0.8, s0: 0.05 + R() * 0.07, s1: 0.04, f0: 2, rot: R() * TAU, spin: (R() - 0.5) * 20, grav: 9, r: 0.22, g: 0.19, b: 0.15, gy: g, bounce: 0.3 }); }
  }
  /** Embers, then ash, over a wide stretch of land. */
  private fallout(e: number, dt: number, eye: THREE.Vector3, far: number, V: Vfx3D) {
    if (e < 2.2 || e > CLOUD.life - 6 || far > 420) return; this.ash += dt * (this.st.low ? 5 : 13) * (1 - sm(12, CLOUD.life - 6, e));
    while (this.ash > 1) { this.ash--; const a = R() * TAU, d = 2 + R() * 13, x = eye.x + Math.cos(a) * d, z = eye.z + Math.sin(a) * d, y = eye.y + 2 + R() * 6, hot = R() < 0.55 - e * 0.045; if (hot) V.emit('glow', { x, y, z, vx: 1.2 + R(), vy: -0.5, vz: 0.5, life: 2.4 + R() * 2, s0: 0.05 + R() * 0.03, s1: 0.015, grav: 0.35, drag: 0.6, wob: 5, r: 1, g: 0.5, b: 0.14, er: 0.6, eg: 0.08, eb: 0.02 }); else V.emit('stone', { x, y, z, vx: 0.9 + R(), vy: -0.7, vz: 0.4, life: 3.5 + R() * 2, s0: 0.035 + R() * 0.035, s1: 0.03, f0: 2, rot: R() * TAU, spin: (R() - 0.5) * 5, grav: 0.3, drag: 0.5, wob: 4, r: 0.42, g: 0.4, b: 0.38 }); }
  }
  private fly(t: number, dt: number, V: Vfx3D) {
    const { s, S, h } = this, p = this.way(t, this.v), q = this.way(t + 0.02, this.v1), up = t < NUKE.up, dir = q.sub(p); this.rocket.visible = true; this.rocket.position.copy(p); if (dir.length() > 1e-3) this.rocket.quaternion.setFromUnitVectors(UP, dir.normalize());
    const j = this.jet; j.visible = true; j.position.copy(p); j.quaternion.copy(this.rocket.quaternion); j.scale.set(1, (up ? 1.3 : 0.6) + Math.sin(t * 90) * 0.25, 1); (j.material as THREE.MeshBasicMaterial).opacity = 0.85;
    const w = NUKE.core * SCALE.range * S; this.aim.visible = true; this.aim.position.set(s.x * S, Math.max(h(s.x, s.y), V.sea) + 0.6, s.y * S); this.aim.scale.setScalar(w * (1.2 - 0.2 * Math.min(1, t))); (this.aim.material as THREE.MeshBasicMaterial).opacity = 0.5 + 0.4 * Math.sin(t * 13);
    if (dt <= 0) return; const tail = this.v1.set(0, -3, 0).applyQuaternion(this.rocket.quaternion).add(p); V.torch(-7300, tail.x, tail.y, tail.z, up ? 14 : 9, 12, 6.2, 2);
    V.emit('glow', { x: tail.x, y: tail.y, z: tail.z, life: 0.06, s0: up ? 7 : 5, s1: 6, r: 1, g: 0.72, b: 0.36, a: 0.8, hot: 4 });
    if (up && t < 0.35 && this.puffs < 1) { this.puffs = 1; const n = this.s.nuke!, gy = Math.max(h(n.x, n.y), V.sea); for (let i = V.many(20); i > 0; i--) { const a = R() * TAU, c = Math.cos(a), k = Math.sin(a), v = 12 + R() * 16; V.emit('dust', { x: n.x * S + c * 2, y: gy + 4.5, z: n.y * S + k * 2, vx: c * v, vy: 0.5 + R() * 1.5, vz: k * v, drag: 1.4, life: 3.5 + R() * 2.5, s0: 3.5, s1: 14 + R() * 7, rot: R() * TAU, spin: (R() - 0.5) * 0.5, a: 0.75, r: 0.9, g: 0.89, b: 0.87, gy }); } }
    // the pillar it climbs on: a puff every few metres of the way, however fast it goes
    const step = up ? 2 : 3.5, from = this.way(Math.max(0, t - dt), this.v1).clone(), L = from.distanceTo(p); this.trail += L; while (this.trail > step) { this.trail -= step; const k = Math.min(1, this.trail / Math.max(L, 1e-3)), X = p.x + (from.x - p.x) * k, Y = p.y + (from.y - p.y) * k - (up ? 3 : 0), Z = p.z + (from.z - p.z) * k;
      V.emit('fire', { x: X, y: Y, z: Z, life: 0.3, s0: 3.2, s1: 4.4, rot: R() * TAU, a: 0.8 }); V.emit('smoke', { x: X + R() - 0.5, y: Y, z: Z + R() - 0.5, vx: (R() - 0.5) * 1.6, vy: up ? -2.5 : 1, vz: (R() - 0.5) * 1.6, drag: 1, life: up ? 6 + R() * 2.5 : 0.7 + R() * 0.5, s0: 3.2, s1: up ? 13 : 8, rot: R() * TAU, spin: (R() - 0.5) * 0.4, a: 0.85, delay: 0.06, r: 0.86, g: 0.85, b: 0.83 }); }
  }
  private trail = 0;
  /** The light of it on the world, in place of the sun's while it is brighter. Returns what puts everything back once the frame is drawn. */
  glare(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight | null | undefined, eye: THREE.Vector3, dim: boolean): GlareSun | null {
    const e = this.t - NUKE.fall; if (this.done || e < 0) return null; const x = this.s.x * this.S, z = this.s.y * this.S, m = this.cloud.material.uniforms, hy = (m.uHead.value as THREE.Vector3).x * CLOUD.h, far = Math.hypot(eye.x - x, eye.z - z), near = Math.max(0.35, 1.15 - far / 650), k = dim ? 0.3 : 1;
    const d = this.v1.set(x - eye.x, Math.max(18, this.cloud.position.y + hy - eye.y), z - eye.z).normalize(); if (d.y < 0.16) { d.y = 0.16; d.normalize(); }
    const blast = 26 * k * near * sm(0, 0.06, e) * Math.exp(-e * 2.3), own = e < 1.35 && blast > 0.4 && !dim, back = dim ? 1 : 0.12 + 0.88 * sm(1.35, 4.2, e), red = k * near * (3.4 * Math.exp(-e * 0.75) + 0.55 * (1 - sm(5, 13, e)));
    // later the cloud stands in the sun's way
    const c = this.tint2.set(x, this.cloud.position.y + hy, z).sub(eye), along = c.dot(FXU.uSun.value), off = Math.sqrt(Math.max(0, c.lengthSq() - along * along)), shade = along > 0 ? (1 - sm(0.75, 1.2, off / Math.max(1, (m.uHead.value as THREE.Vector3).y * CLOUD.h))) * 0.72 * sm(1, 5, e) * (1 - (m.uGone.value as number)) : 0;
    this.info.light = blast; const i0 = sun.intensity, hi = hemi?.intensity ?? 0;
    return { dir: own ? d.clone() : null, on: () => { const c0 = sun.color.clone(), h0 = hemi?.color.clone(), g0 = hemi?.groundColor.clone(); if (own) { sun.color.setRGB(1, 0.86 - 0.3 * sm(0, 1.2, e), 0.64 - 0.42 * sm(0, 1.2, e)); sun.intensity = blast; } else sun.intensity = i0 * back * (1 - shade);
      if (hemi && h0) { const w = Math.min(0.9, red / (red + hi * 0.5 + 0.05)); hemi.color.lerp(EMBER, w); hemi.groundColor.lerp(EMBER, w * 0.6); hemi.intensity = hi * (1 - 0.3 * shade) * (dim ? 1 : 0.55 + 0.45 * sm(1, 4, e)) + red; }
      return () => { sun.color.copy(c0); sun.intensity = i0; if (hemi && h0 && g0) { hemi.color.copy(h0); hemi.groundColor.copy(g0); hemi.intensity = hi; } }; } };
  }
  private tint2 = new THREE.Vector3();
  dispose() { for (const o of [this.jet, this.aim, this.cloud, this.shell]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } this.rocket.geometry.dispose(); this.flash.material.map?.dispose(); this.flash.material.dispose(); this.root.removeFromParent(); }
}
/** `dir`: where the strongest light stands now, if not the sun; `on` sets the lights and returns what puts them back. */
export interface GlareSun { dir: THREE.Vector3 | null; on: () => () => void }
/** how brightly the fire in it shows, by the second */ const HOT = [[0, 1.5], [1.2, 1.35], [2.2, 1.7], [4, 2.9], [6.5, 5], [10, 7], [14, 5], [19, 0]];
const UP = new THREE.Vector3(0, 1, 0), EMBER = new THREE.Color(1, 0.42, 0.14);
