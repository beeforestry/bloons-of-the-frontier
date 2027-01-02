// t292, High and Ultra only: fire and smoke in a pass of their own, after the world, its shade and the camera's effects, and before the weapon in your hands.
//  - Fire, smoke and big lights are drawn at half the size (a quarter of the pixels: a cloud has no fine edges, and a blast in your face is where frames were lost), and
//    laid over the picture with the depth in mind, so the corner of a wall in front of them stays sharp.
//  - Sparks, tracers, drops and scraps are drawn at full size on top.
//  - Blasts, muzzle flashes and fires light the ground, walls and bodies round them: worked out from the depth picture, so no lamp has to be added to any material.
//  - The wave of pressure of a big blast bends what is behind it for a moment, and the air over a fire trembles.
// When nothing is burning, smoking or flying, the pass is off and costs nothing.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { FXU, FX_LIGHTS } from './vfxMat';
import type { Vfx3D } from './vfx3d';

export const FX_LAYER = 3, FX_MIRROR_LAYER = 4, FX_WAVES = 3;
const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
const FRAG = /* glsl */`
varying vec2 vUv; uniform sampler2D tDiffuse, tDepth, tSoft; uniform vec2 uHalf, uNF; uniform float uAspect, uSoft, uT; uniform mat4 uInv; uniform vec4 uLp[${FX_LIGHTS}]; uniform vec3 uLc[${FX_LIGHTS}]; uniform int uLn, uWn, uHn; uniform vec4 uWave[${FX_WAVES}], uHaze[${FX_WAVES}]; uniform vec2 uWaveK[${FX_WAVES}];
float dist(vec2 uv) { float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
void main() {
  vec2 uv = vUv; float z0 = texture2D(tDepth, vUv).r, z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (z0 * 2.0 - 1.0) * (uNF.y - uNF.x));
  for (int i = 0; i < ${FX_WAVES}; i ++) { if (i >= uWn) break; vec2 d = (vUv - uWave[i].xy) * vec2(uAspect, 1.0); float r = length(d), w = uWave[i].z * 0.3 + 0.004, x = (r - uWave[i].z) / w; // a thin shell, seen edge on
    if (abs(x) < 1.0 && z > uWaveK[i].x) { float q = 1.0 - abs(x); uv -= d / max(r, 1e-4) * vec2(1.0 / uAspect, 1.0) * q * q * uWave[i].w; } }
  for (int i = 0; i < ${FX_WAVES}; i ++) { if (i >= uHn) break; vec2 d = (vUv - uHaze[i].xy) * vec2(uAspect, 1.0) / uHaze[i].z; d.y *= d.y > 0.0 ? 0.4 : 1.6; float q = 1.0 - dot(d, d); // hot air rises
    if (q > 0.0 && z > uHaze[i].w) { vec2 p = d * 9.0 + vec2(0.0, -uT * 5.0); uv += vec2(sin(p.y * 2.1 + sin(p.x * 1.7 + uT * 3.0) * 1.5), cos(p.x * 2.3 + p.y)) * q * q * uHaze[i].z * 0.018; } }
  vec3 c = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
  if (uLn > 0 && z0 < 0.99999) {
    vec4 h = uInv * vec4(vUv * 2.0 - 1.0, z0 * 2.0 - 1.0, 1.0); vec3 P = h.xyz / h.w, nn = cross(dFdx(P), dFdy(P)), N = nn / max(length(nn), 1e-9), sum = vec3(0.0);
    for (int i = 0; i < ${FX_LIGHTS}; i ++) { if (i >= uLn) break; vec3 d = uLp[i].xyz - P; float r2 = dot(d, d), w = uLp[i].w, r = sqrt(r2) + 1e-4, e = 1.0 - smoothstep(0.55, 1.0, r / (w * 3.0)); if (e > 0.0) sum += uLc[i] * e / (1.0 + r2 / (w * w) * 6.0) * (0.12 + 0.88 * max(0.0, dot(N, d / r))); }
    float l = dot(c, vec3(0.3, 0.55, 0.15)); c += sum * (c + 0.004) / (l * 1.5 + 0.045) * 0.3; // (the colour of things, guessed from how they look: in the dark as much as by day)
  }
  if (uSoft > 0.5) { vec4 s = texture2D(tSoft, vUv);
    if (s.a > 0.001 || s.r + s.g + s.b > 0.001) { // the four nearest of the small picture; those at this pixel's depth count most
      vec2 g = vUv / uHalf - 0.5, b = floor(g), f = g - b; vec4 m = vec4(0.0); float W = 1e-4;
      for (int i = 0; i < 4; i ++) { vec2 o = vec2(float(i - (i / 2) * 2), float(i / 2)), q = (b + o + 0.5) * uHalf, k = mix(1.0 - f, f, o); float w = (k.x * k.y + 0.001) / (0.03 + abs(dist(q) - z) / max(z, 0.1)); m += texture2D(tSoft, q) * w; W += w; }
      m /= W; c = c * (1.0 - clamp(m.a, 0.0, 1.0)) + m.rgb; } }
  gl_FragColor = vec4(c, 1.0);
}`;
/** what the camera sees bent: where the blast was, how far its wave has come (m), how strong */
export interface Wave { x: number; y: number; z: number; r: number; k: number }

export class FxPass extends Pass {
  /** test hooks */ readonly info = { on: false, soft: 0, sharp: 0, lights: 0, waves: 0, haze: 0, w: 0, h: 0, drawn: 0 };
  private half = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false }); private res = new THREE.Vector2(1, 1); private quad: FullScreenQuad; private m: THREE.ShaderMaterial; private v = new THREE.Vector3(); private old = new THREE.Color(); private t0 = performance.now();
  constructor(private cam: THREE.PerspectiveCamera, private fx: () => Vfx3D | undefined, private depth: () => THREE.Texture | null) {
    super(); this.half.texture.name = 'fx-half';
    const v4 = () => Array.from({ length: FX_WAVES }, () => new THREE.Vector4());
    this.m = new THREE.ShaderMaterial({ name: 'FxOver', vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tSoft: { value: this.half.texture }, uHalf: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uSoft: { value: 0 }, uT: { value: 0 }, uInv: { value: new THREE.Matrix4() }, uLp: FXU.uLp, uLc: FXU.uLc, uLn: FXU.uLn, uWn: { value: 0 }, uHn: { value: 0 }, uWave: { value: v4() }, uWaveK: { value: Array.from({ length: FX_WAVES }, () => new THREE.Vector2()) }, uHaze: { value: v4() } } });
    this.quad = new FullScreenQuad(this.m);
  }
  /** Can it be used now? Only with the world's depth to look at. */
  get ready() { return !!this.depth(); }
  setSize(w: number, h: number) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.res.set(Math.max(1, w), Math.max(1, h)); (this.m.uniforms.uHalf.value as THREE.Vector2).set(1 / a, 1 / b); this.info.w = a; this.info.h = b; }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const fx = this.fx(), depth = this.depth(), U = this.m.uniforms, c = this.cam, I = this.info; this.needsSwap = false; I.on = false; if (!fx || !depth || !fx.inPass) return;
    let wn = 0, hn = 0; const k = c.projectionMatrix.elements[5] * 0.5;
    const place = (out: THREE.Vector4, x: number, y: number, z: number, size: number) => { const p = this.v.set(x, y, z).applyMatrix4(c.matrixWorldInverse), d = -p.z; if (d < 0.4) return 0; p.applyMatrix4(c.projectionMatrix); out.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, size / d * k, d); return d; };
    for (const w of fx.waves) if (wn < FX_WAVES && w.k > 0.01) { const o = (U.uWave.value as THREE.Vector4[])[wn], d = place(o, w.x, w.y, w.z, w.r); if (!d) continue; o.w = Math.min(0.05, w.k * o.z * 0.3); (U.uWaveK.value as THREE.Vector2[])[wn].set(Math.max(0, d - w.r), 0); wn++; }
    for (const q of fx.hazes) if (hn < FX_WAVES) { const o = (U.uHaze.value as THREE.Vector4[])[hn], d = place(o, q.x, q.y, q.z, q.r); if (d && o.z > 0.012) { o.z = Math.min(o.z, 0.6); hn++; } }
    const sharp = fx.sharp, lights = FXU.uLn.value, clouds = [...fx.more, fx.soft].filter((b) => b.n > 0), softN = clouds.reduce((a, b) => a + b.n, 0); Object.assign(I, { soft: softN, sharp: sharp.n, lights, waves: wn, haze: hn }); if (!softN && !sharp.n && !lights && !wn && !hn) return;
    const mask = c.layers.mask, ac = r.autoClear, al = r.getClearAlpha(); r.getClearColor(this.old); r.autoClear = false; c.layers.set(FX_LAYER); I.on = true; I.drawn++;
    const aim = (w: number, h: number) => { const u = fx.depthMat.uniforms; u.tDepth.value = depth; (u.uRes.value as THREE.Vector2).set(w, h); (u.uNF.value as THREE.Vector2).set(c.near, c.far); };
    try {
      if (softN) { aim(this.half.width, this.half.height); r.setRenderTarget(this.half); r.setClearColor(0, 0); r.clear(true, false, false); for (const b of clouds) r.render(b.mesh, c); }
      U.tDiffuse.value = read.texture; U.tDepth.value = depth; U.uSoft.value = softN ? 1 : 0; U.uAspect.value = c.aspect; U.uT.value = ((performance.now() - this.t0) / 1000) % 600; (U.uNF.value as THREE.Vector2).set(c.near, c.far); (U.uInv.value as THREE.Matrix4).copy(c.matrixWorld).multiply(c.projectionMatrixInverse); U.uWn.value = wn; U.uHn.value = hn;
      r.setRenderTarget(write); this.quad.render(r);
      if (sharp.n) { aim(this.res.x, this.res.y); r.setRenderTarget(write); r.render(sharp.mesh, c); }
    } finally { c.layers.mask = mask; r.autoClear = ac; r.setClearColor(this.old, al); }
    this.needsSwap = true;
  }
  dispose() { this.half.dispose(); this.m.dispose(); this.quad.dispose(); }
}
