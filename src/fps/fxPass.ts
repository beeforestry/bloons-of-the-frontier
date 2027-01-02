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
varying vec2 vUv; uniform sampler2D tDiffuse, tDepth, tSoft; uniform vec2 uHalf, uNF, uPx; uniform float uAspect, uSoft, uT; uniform vec3 uEye, uR0, uRx, uRy; uniform vec4 uLp[${FX_LIGHTS}]; uniform vec3 uLc[${FX_LIGHTS}]; uniform int uLn, uWn, uHn; uniform vec4 uWave[${FX_WAVES}], uHaze[${FX_WAVES}]; uniform vec2 uWaveK[${FX_WAVES}];
float dist(vec2 uv) { float z = texture2D(tDepth, uv).r * 2.0 - 1.0; return 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); }
vec3 place(vec2 uv, float z) { return uEye + (uR0 + uRx * uv.x + uRy * uv.y) * (2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (z * 2.0 - 1.0) * (uNF.y - uNF.x))); }
void main() {
  vec2 uv = vUv; float z0 = texture2D(tDepth, vUv).r, z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - (z0 * 2.0 - 1.0) * (uNF.y - uNF.x));
  for (int i = 0; i < ${FX_WAVES}; i ++) { if (i >= uWn) break; vec2 d = (vUv - uWave[i].xy) * vec2(uAspect, 1.0); float r = length(d), w = uWave[i].z * 0.3 + 0.004, x = (r - uWave[i].z) / w; // a thin shell, seen edge on
    if (abs(x) < 1.0 && z > uWaveK[i].x) { float q = 1.0 - abs(x); uv -= d / max(r, 1e-4) * vec2(1.0 / uAspect, 1.0) * q * q * uWave[i].w; } }
  for (int i = 0; i < ${FX_WAVES}; i ++) { if (i >= uHn) break; vec2 d = (vUv - uHaze[i].xy) * vec2(uAspect, 1.0) / uHaze[i].z; d.y *= d.y > 0.0 ? 0.4 : 1.6; float q = 1.0 - dot(d, d); // hot air rises
    if (q > 0.0 && z > uHaze[i].w) { vec2 p = d * 9.0 + vec2(0.0, -uT * 5.0); uv += vec2(sin(p.y * 2.1 + sin(p.x * 1.7 + uT * 3.0) * 1.5), cos(p.x * 2.3 + p.y)) * q * q * uHaze[i].z * 0.008; } }
  vec3 c = texture2D(tDiffuse, clamp(uv, 0.0, 1.0)).rgb;
  if (uLn > 0 && z0 < 0.99999) {
    vec3 P = uEye + (uR0 + uRx * vUv.x + uRy * vUv.y) * z; float near = 0.0; for (int i = 0; i < ${FX_LIGHTS}; i ++) { if (i >= uLn) break; vec3 d = uLp[i].xyz - P; near = max(near, 9.0 * uLp[i].w * uLp[i].w - dot(d, d)); }
    if (near > 0.0) { // within reach of one of them
      // which way a thing faces, from the depth round it: on each axis the neighbour that is nearer to it. Blades of grass and leaves face every way: where the depth is no plane, light it evenly
      vec2 ex = vec2(uPx.x, 0.0), ey = vec2(0.0, uPx.y); float a = texture2D(tDepth, vUv - ex).r, b = texture2D(tDepth, vUv + ex).r, d0 = texture2D(tDepth, vUv - ey).r, u0 = texture2D(tDepth, vUv + ey).r;
      vec3 X = abs(a - z0) < abs(b - z0) ? P - place(vUv - ex, a) : place(vUv + ex, b) - P, Y = abs(d0 - z0) < abs(u0 - z0) ? P - place(vUv - ey, d0) : place(vUv + ey, u0) - P, nn = cross(X, Y), N = nn / max(length(nn), 1e-9), sum = vec3(0.0);
      float plane = 1.0 - smoothstep(0.15, 0.8, (abs(a + b - 2.0 * z0) + abs(d0 + u0 - 2.0 * z0)) / (abs(a - b) + abs(d0 - u0) + 2e-6));
      for (int i = 0; i < ${FX_LIGHTS}; i ++) { if (i >= uLn) break; vec3 d = uLp[i].xyz - P; float r2 = dot(d, d), w = uLp[i].w, r = sqrt(r2) + 1e-4, e = 1.0 - smoothstep(0.55, 1.0, r / (w * 3.0)); if (e > 0.0) sum += uLc[i] * e / (1.0 + r2 / (w * w) * 6.0) * mix(0.45, 0.12 + 0.88 * max(0.0, dot(N, d / r)), plane); }
      float l = dot(c, vec3(0.3, 0.55, 0.15)); c += sum * (c + 0.004) / (l * 1.5 + 0.045) * 0.3; // (the colour of things, guessed from how they look: in the dark as much as by day)
    }
  }
  if (uSoft > 0.5) { vec4 m = texture2D(tSoft, vUv);
    if (m.a > 0.001 || m.r + m.g + m.b > 0.001) {
      vec2 o2 = uHalf * 0.75; float za = dist(vUv - o2), zb = dist(vUv + o2);
      if (abs(za - zb) > z * 0.05 || abs(za + zb - 2.0 * z) > z * 0.04) { // at an edge: the four nearest of the small picture, and those at this pixel's depth count most
        vec2 g = vUv / uHalf - 0.5, b = floor(g), f = g - b; m = vec4(0.0); float W = 1e-4;
        for (int i = 0; i < 4; i ++) { vec2 o = vec2(float(i - (i / 2) * 2), float(i / 2)), q = (b + o + 0.5) * uHalf, k = mix(1.0 - f, f, o); float w = (k.x * k.y + 0.001) / (0.03 + abs(dist(q) - z) / max(z, 0.1)); m += texture2D(tSoft, q) * w; W += w; }
        m /= W; }
      c = c * (1.0 - clamp(m.a, 0.0, 1.0)) + m.rgb; } }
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
    this.m = new THREE.ShaderMaterial({ name: 'FxOver', vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, tSoft: { value: this.half.texture }, uHalf: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2() }, uAspect: { value: 1 }, uSoft: { value: 0 }, uT: { value: 0 }, uEye: { value: new THREE.Vector3() }, uR0: { value: new THREE.Vector3() }, uRx: { value: new THREE.Vector3() }, uRy: { value: new THREE.Vector3() }, uLp: FXU.uLp, uLc: FXU.uLc, uLn: FXU.uLn, uWn: { value: 0 }, uHn: { value: 0 }, uWave: { value: v4() }, uWaveK: { value: Array.from({ length: FX_WAVES }, () => new THREE.Vector2()) }, uHaze: { value: v4() } } });
    this.quad = new FullScreenQuad(this.m);
  }
  /** Can it be used now? Only with the world's depth to look at. */
  get ready() { return !!this.depth(); }
  setSize(w: number, h: number) { const a = Math.max(1, w >> 1), b = Math.max(1, h >> 1); this.half.setSize(a, b); this.res.set(Math.max(1, w), Math.max(1, h)); (this.m.uniforms.uHalf.value as THREE.Vector2).set(1 / a, 1 / b); (this.m.uniforms.uPx.value as THREE.Vector2).set(1 / Math.max(1, w), 1 / Math.max(1, h)); this.info.w = a; this.info.h = b; }
  /** t297: prepared on the first frame, by the driver beside the game, not when the first blast is on screen. */
  private ready3 = false; private prep: { isReady(): boolean }[] | null = null;
  private warm(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, fx: Vfx3D): boolean {
    if (!this.prep) { this.prep = []; const was = r.getRenderTarget(), over = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m), eye = new THREE.OrthographicCamera(), mask = this.cam.layers.mask;
      const get = (m: THREE.Mesh, cam: THREE.Camera, to: THREE.WebGLRenderTarget) => { r.setRenderTarget(to); r.compile(m, cam); const p = (r.properties.get(m.material as THREE.Material) as { currentProgram?: { isReady(): boolean } }).currentProgram; if (p) this.prep!.push(p); };
      this.cam.layers.set(FX_LAYER); try { get(over, eye, write); for (const b of [...fx.more, fx.soft]) get(b.mesh, this.cam, this.half); get(fx.sharp.mesh, this.cam, write); } catch { /* made when they are drawn, as before */ } finally { this.cam.layers.mask = mask; r.setRenderTarget(was); over.geometry.dispose(); } }
    return (this.ready3 = this.prep.every((p) => p.isReady()) || performance.now() - this.t0 > 20000);
  }
  render(r: THREE.WebGLRenderer, write: THREE.WebGLRenderTarget, read: THREE.WebGLRenderTarget) {
    const fx = this.fx(), depth = this.depth(), U = this.m.uniforms, c = this.cam, I = this.info; this.needsSwap = false; I.on = false; if (!fx || !depth || !fx.inPass) return; if (!this.ready3 && !this.warm(r, write, fx)) return;
    let wn = 0, hn = 0; const k = c.projectionMatrix.elements[5] * 0.5;
    const place = (out: THREE.Vector4, x: number, y: number, z: number, size: number) => { const p = this.v.set(x, y, z).applyMatrix4(c.matrixWorldInverse), d = -p.z; if (d < 0.4) return 0; p.applyMatrix4(c.projectionMatrix); out.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, size / d * k, d); return d; };
    for (const w of fx.waves) if (wn < FX_WAVES && w.k > 0.01) { const o = (U.uWave.value as THREE.Vector4[])[wn], d = place(o, w.x, w.y, w.z, w.r); if (!d) continue; o.w = Math.min(0.05, w.k * o.z * 0.3); (U.uWaveK.value as THREE.Vector2[])[wn].set(Math.max(0, d - w.r), 0); wn++; }
    for (const q of fx.hazes) if (hn < FX_WAVES) { const o = (U.uHaze.value as THREE.Vector4[])[hn], d = place(o, q.x, q.y, q.z, q.r); if (d && o.z > 0.012) { o.z = Math.min(o.z, 0.6); hn++; } }
    const sharp = fx.sharp, lights = FXU.uLn.value, clouds = [...fx.more, fx.soft].filter((b) => b.n > 0), softN = clouds.reduce((a, b) => a + b.n, 0); Object.assign(I, { soft: softN, sharp: sharp.n, lights, waves: wn, haze: hn }); if (!softN && !sharp.n && !lights && !wn && !hn) return;
    const mask = c.layers.mask, ac = r.autoClear, al = r.getClearAlpha(); r.getClearColor(this.old); r.autoClear = false; c.layers.set(FX_LAYER); I.on = true; I.drawn++;
    const aim = (w: number, h: number) => { const u = fx.depthMat.uniforms; u.tDepth.value = depth; (u.uRes.value as THREE.Vector2).set(w, h); (u.uNF.value as THREE.Vector2).set(c.near, c.far); };
    try {
      if (softN) { aim(this.half.width, this.half.height); r.setRenderTarget(this.half); r.setClearColor(0, 0); r.clear(true, false, false); for (const b of clouds) r.render(b.mesh, c); }
      U.tDiffuse.value = read.texture; U.tDepth.value = depth; U.uSoft.value = softN ? 1 : 0; U.uAspect.value = c.aspect; U.uT.value = ((performance.now() - this.t0) / 1000) % 600; (U.uNF.value as THREE.Vector2).set(c.near, c.far); { // a pixel's place = eye + (R0 + Rx * u + Ry * v) * depth
        const e = c.matrixWorld.elements, p = c.projectionMatrix.elements, sx = 1 / p[0], sy = 1 / p[5], ox = p[8] * sx, oy = p[9] * sy, X = (U.uRx.value as THREE.Vector3).set(e[0], e[1], e[2]), Y = (U.uRy.value as THREE.Vector3).set(e[4], e[5], e[6]), O = (U.uR0.value as THREE.Vector3).set(-e[8], -e[9], -e[10]); O.addScaledVector(X, ox - sx).addScaledVector(Y, oy - sy); X.multiplyScalar(2 * sx); Y.multiplyScalar(2 * sy); (U.uEye.value as THREE.Vector3).setFromMatrixPosition(c.matrixWorld); } U.uWn.value = wn; U.uHn.value = hn;
      r.setRenderTarget(write); this.quad.render(r);
      if (sharp.n) { aim(this.res.x, this.res.y); r.setRenderTarget(write); r.render(sharp.mesh, c); }
    } finally { c.layers.mask = mask; r.autoClear = ac; r.setClearColor(this.old, al); }
    this.needsSwap = true;
  }
  dispose() { this.half.dispose(); this.m.dispose(); this.quad.dispose(); }
}
