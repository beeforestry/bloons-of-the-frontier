// t292: one material for every particle of first person, drawn from one list sorted far to near, so smoke, fire, sparks and blood lie over each other
// as they should and cost one or two draws in all. Colours leave multiplied by what they hide (premultiplied), so a light and a cloud share a draw.
//  - Smoke is lit: by the sun from where it stands, by the sky above and the ground below, and by the blasts and fires nearby.
//  - Everything fades into the fog, by corner and not by pixel; where it meets the ground it thins out instead of ending in a line.
//  - In the soft pass (fxPass.ts) it also thins out against whatever is behind it, and hides behind what is in front.
import * as THREE from 'three';
import { BOX, CORE } from './vfxBox';
import { REEL, REELS, SHEETS, smallSheet } from './vfxArt';

const BOXES = { value: BOX.map((b) => new THREE.Vector4(...b)) };
/** lights that reach the smoke */
export const FX_LIGHTS = 4;
export const STRIDE = 20;
/** Shared by every particle material: set once a frame. */
export const FXU = {
  uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uSky: { value: new THREE.Color(0.5, 0.6, 0.7) }, uEarth: { value: new THREE.Color(0.25, 0.22, 0.18) },
  uFog: { value: new THREE.Vector2(200, 1000) }, uFogCol: { value: new THREE.Color(0.7, 0.8, 0.9) }, uDim: { value: 1 },
  uLp: { value: Array.from({ length: FX_LIGHTS }, () => new THREE.Vector4(0, 0, 0, 1)) }, uLc: { value: Array.from({ length: FX_LIGHTS }, () => new THREE.Vector3()) }, uLn: { value: 0 },
};
const reels = REELS.map((k, i) => { const [r, c, cols, n, loop] = REEL[k]; return `  ${i ? 'else ' : ''}if (k < ${i + 1}.5) { o = vec2(${c}.0, ${r}.0); cols = ${cols}.0; n = ${n}.0; loop = ${loop}.0; }`; }).join('\n');

const VERT = /* glsl */`
attribute vec4 iPos; attribute vec4 iSize; attribute vec4 iCol; attribute vec4 iArt; attribute vec4 iVel;
uniform vec3 uSun, uSunCol, uSky, uEarth; uniform vec2 uFog; uniform vec4 uLp[${FX_LIGHTS}]; uniform vec3 uLc[${FX_LIGHTS}]; uniform int uLn; uniform vec4 uBox[${REELS.length * 8}]; uniform float uFlat;
varying vec2 vUv; varying vec4 vCol; varying vec4 vK; varying vec4 vM; varying vec3 vFr; varying vec3 vR, vL, vU, vF, vB;
// what comes in from one side of a sprite: sky and ground, by how far that side looks up
vec3 amb(float up) { return mix(uEarth, uSky, up * 0.5 + 0.5); }
void main() {
  float mode = iSize.w, art = iArt.x; vCol = iCol; vFr = vec3(0.0); vR = vL = vU = vF = vB = vec3(0.0);
  vec3 mv; float soft = abs(iSize.x), f = 0.0, cols = 8.0, n = 1.0, loop = 0.0; vec2 o = vec2(0.0), at2 = uv;
  if (art > 0.5) { float k = art;
${reels}
    f = loop > 0.5 ? mod(iArt.y, n) : clamp(iArt.y, 0.0, n - 1.001); // most of a picture is empty, above all when the cloud is young: the square is cut down to what is in it
    vec4 bx = uBox[int(art - 0.5) * 8 + int(min(7.0, f * 8.0 / n))]; if (uFlat < 0.5) at2 = mix(bx.xz, bx.yw, uv);
  }
  if (mode > 2.5) { // a mark lying on the ground, which faces iVel
    vec3 n = normalize(iVel.xyz), t = normalize(cross(n, vec3(sin(iSize.z), 0.001, cos(iSize.z)))), b = cross(n, t); mv = (viewMatrix * vec4(iPos.xyz + t * position.x * iSize.x + b * position.y * iSize.y, 1.0)).xyz;
    vM = vec4(1.0, 99.0, 0.05, 0.0); vCol.rgb *= mix(vec3(1.0), uSky * 0.75 + uEarth * 0.1 + uSunCol * max(0.0, dot(n, uSun)), iVel.w);
  } else if (mode > 1.5) { // a ribbon from its tail (iVel) to its head (iPos), cut in front of the eye
    vec3 a = (viewMatrix * vec4(iVel.xyz, 1.0)).xyz, b = (viewMatrix * vec4(iPos.xyz, 1.0)).xyz; float nz = -0.15;
    if (a.z > nz && b.z > nz) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vK = vM = vec4(0.0); return; }
    if (a.z > nz) a = mix(a, b, (nz - a.z) / (b.z - a.z)); if (b.z > nz) b = mix(b, a, (nz - b.z) / (a.z - b.z));
    mv = mix(a, b, uv.y); vec3 side = cross(b - a, mv); float sl = length(side); side = sl > 1e-5 ? side / sl : vec3(1.0, 0.0, 0.0);
    mv += side * position.x * max(iSize.x, -mv.z * iSize.z); vM = vec4(1.0, max(-mv.z, 1.2), 0.05, 0.0);
  } else {
    mv = (viewMatrix * vec4(iPos.xyz, 1.0)).xyz; vec2 q = (at2 - 0.5) * iSize.xy; float rot = iSize.z;
    if (mode > 0.5) { vec3 vv = (viewMatrix * vec4(iVel.xyz, 0.0)).xyz; rot = atan(-vv.x, vv.y); q.y += iSize.y * 0.35; } // a streak lies along its flight, head first
    float c = cos(rot), s = sin(rot); vec2 off = vec2(q.x * c - q.y * s, q.x * s + q.y * c);
    vec3 up = viewMatrix[1].xyz; // the world's up, as the eye sees it
    vec3 L = (viewMatrix * vec4(uSun, 0.0)).xyz, at = mv; mv.xy += off;
    // x: how far over the ground this corner stands, in parts of the height it takes to become solid
    vM = vec4((iPos.w < -1e8 ? 1.0 : (iPos.y + dot(up.xy, off) - iPos.w) / max(0.04, iArt.w * soft)), -mv.z, max(0.05, soft * 0.22), smoothstep(0.25, 0.9 + min(soft, 8.0) * 0.28, -at.z));
    if (art > 0.5) {
      vec3 ax = vec3(c, s, 0.0) * sign(iSize.x), ay = vec3(-s, c, 0.0); float upx = dot(up, ax), upy = dot(up, ay), upz = up.z;
      vR = amb(upx); vL = amb(-upx); vU = amb(upy); vF = amb(upz); vB = amb(-upy);
      vec3 l = vec3(dot(L, ax), dot(L, ay), L.z), w = l * l; vR += uSunCol * (l.x > 0.0 ? w.x : 0.0); vL += uSunCol * (l.x < 0.0 ? w.x : 0.0); vU += uSunCol * (l.y > 0.0 ? w.y : 0.0); vF += uSunCol * (l.z > 0.0 ? w.z : 0.0);
      vB += uSunCol * ((l.y < 0.0 ? w.y : 0.0) + (l.z < 0.0 ? w.z * 1.3 : 0.0));
      // blasts and fires nearby (fire itself is hardly lit by its own flash)
      for (int i = 0; i < ${FX_LIGHTS}; i ++) { if (i >= uLn) break; vec3 d = (viewMatrix * vec4(uLp[i].xyz, 1.0)).xyz - mv; float r2 = dot(d, d) + 0.02; l = d / sqrt(r2); l = vec3(dot(l, ax), dot(l, ay), l.z); w = l * l; vec3 e = uLc[i] / (1.0 + r2 / (uLp[i].w * uLp[i].w) * 6.0);
        e *= (1.0 - smoothstep(0.6, 1.0, sqrt(r2) / (uLp[i].w * 3.0))) * (iArt.z > 0.0 ? 0.1 : 0.45); vR += e * (l.x > 0.0 ? w.x : 0.0); vL += e * (l.x < 0.0 ? w.x : 0.0); vU += e * (l.y > 0.0 ? w.y : 0.0); vF += e * (l.z > 0.0 ? w.z : 0.0); vB += e * ((l.y < 0.0 ? w.y : 0.0) + (l.z < 0.0 ? w.z : 0.0)); }
      float f0 = floor(f), f1 = loop > 0.5 ? mod(f0 + 1.0, n) : min(f0 + 1.0, n - 1.0);
      vFr = vec3(o.x + mod(f0, cols) + (o.y + floor(f0 / cols)) * 16.0, o.x + mod(f1, cols) + (o.y + floor(f1 / cols)) * 16.0, f - f0);
      #ifdef FX_SNAP
      if (art < 1.5 || (art > 2.5 && art < 4.5)) vFr.z = 0.0; // fire runs at 30 pictures a second and more: no need to blend from one to the next
      #endif
    } else if (iVel.w > 0.0) vCol.rgb *= mix(vec3(1.0), (uSky * 0.75 + uEarth * 0.25 + uSunCol * 0.55), iVel.w); // scraps and drops are only as bright as the day
  }
  vUv = at2; vK = vec4(art, iArt.y, iArt.z, smoothstep(uFog.x, uFog.y, length(mv)));
  gl_Position = projectionMatrix * vec4(mv, 1.0);
}`;
const FRAG = /* glsl */`
uniform sampler2D tSmall, tA, tB; uniform float uFlat, uDim; uniform vec3 uFogCol;
#ifdef FX_DEPTH
uniform sampler2D tDepth; uniform vec2 uRes; uniform vec2 uNF;
#endif
varying vec2 vUv; varying vec4 vCol; varying vec4 vK; varying vec4 vM; varying vec3 vFr; varying vec3 vR, vL, vU, vF, vB;
vec2 cell(float i) { i = floor(i + 0.5); vec2 c = vec2(mod(i, 16.0), floor(i / 16.0)); return uFlat > 0.5 ? vUv : vec2(c.x + vUv.x, 15.0 - c.y + vUv.y) / 16.0; }
// how burning soot glows: deep red, orange, yellow, white
vec3 glow(float h) { float a = h * h, b = a * a; return vec3(9.5 * pow(h, 3.3), 4.6 * pow(h, 4.3), 1.4 * b * a); }
void main() {
  // how much of it there is here at all: near the lens, near the ground, before the world. Most of a puff's square is empty: the cheapest questions first
  float k = vM.z < 0.051 ? min(1.0, vCol.a) * smoothstep(0.25, 1.1, vM.y) : min(1.0, vCol.a) * vM.w; float fl = clamp(vM.x, 0.0, 1.0); k *= fl * fl * (3.0 - 2.0 * fl); if (k < 0.003) discard;
  float a, hide; vec3 rgb;
  if (vK.x > 0.5) {
    vec2 p = cell(vFr.x); vec3 B = texture2D(tB, p).rgb, A = vec3(0.4);
    #ifndef FX_LITE
    vec2 q = cell(vFr.y); if (vFr.z > 0.0) B = mix(B, texture2D(tB, q).rgb, vFr.z);
    #endif
    a = B.g; if (a * k < 0.004 && B.b * k < 0.004) discard;
    #ifdef FX_DEPTH
    { float z = texture2D(tDepth, gl_FragCoord.xy / uRes).r * 2.0 - 1.0; z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); k *= clamp((z - vM.y) / vM.z, 0.0, 1.0); if (k < 0.003) discard; }
    #endif
    if (vK.x < 3.5 || vK.x > 4.5) { A = texture2D(tA, p).rgb; // (a flame gives light, it takes none)
      #ifndef FX_LITE
      #ifndef FX_SNAP
      if (vFr.z > 0.0) A = mix(A, texture2D(tA, q).rgb, vFr.z); // (drawn straight to the screen the shape alone is blended: the light on it changes too little to see)
      #endif
      #endif
    } else { float y = vUv.y; B.b *= 0.5 + 0.5 * smoothstep(0.02, 0.5, y); B.b *= smoothstep(0.0, 0.16, y - abs(vUv.x - 0.5) * 0.12); } // a flame starts as a dim, thin veil over what burns
    if (vK.z <= 0.0) { A *= A * 1.55; B.r *= B.r * 1.5; } // smoke: deeper folds
    vec3 lit = (vR * A.r + vL * A.g + vU * A.b + vF * B.r + vB * (B.r * 0.42 + a * (1.0 - a) * 0.9)) * 0.62;
    vec3 heat = glow(B.b) * vK.z * uDim; // vK.z: how hot it burns
    if (vK.x < 1.5) heat *= max(0.25, 1.75 - 1.9 * B.r); // soot cools on the outside first: what still glows is in the folds
    lit *= vK.z > 0.0 ? vec3(0.13, 0.108, 0.09) : vCol.rgb; if (vK.z > 0.0) heat *= vCol.rgb;
    rgb = mix(lit, uFogCol * a, vK.w) + heat * (1.0 - vK.w); hide = a; a = 1.0; // (both already carry what they hide)
  } else {
    float i = floor(vK.y + 0.5); vec4 t = texture2D(tSmall, (vec2(mod(i, 4.0), 3.0 - floor(i / 4.0)) + clamp(vUv, 0.01, 0.99)) / 4.0);
    a = t.a; rgb = t.rgb * vCol.rgb; bool light = vK.z > 0.0; rgb = light ? rgb * vK.z * uDim * (1.0 - vK.w) : mix(rgb, uFogCol, vK.w); hide = light ? 0.0 : 1.0;
    #ifdef FX_DEPTH
    { float z = texture2D(tDepth, gl_FragCoord.xy / uRes).r * 2.0 - 1.0; z = 2.0 * uNF.x * uNF.y / (uNF.y + uNF.x - z * (uNF.y - uNF.x)); k *= clamp((z - vM.y) / vM.z + 0.5, 0.0, 1.0); }
    #endif
  }
  a *= k; if (a < 0.003) discard;
  float w = vK.x > 0.5 ? max(hide, min(1.0, max(rgb.r, max(rgb.g, rgb.b)))) : 1.0; // (where the picture goes straight to the screen, its curve belongs on the colour and not on colour times cover)
  gl_FragColor = vec4(rgb / max(w, 1e-3), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  #ifdef FX_MIRROR
  hide = max(hide, w);
  #endif
  gl_FragColor = vec4(gl_FragColor.rgb * a * w, hide * a);
}`;

/** plain: drawn with the world. soft: in the soft pass, which knows how far away the world behind each pixel is. mirror: in the sea's picture of the world, where alpha says what is there. ground: lies on it. */
export type FxUse = 'plain' | 'soft' | 'mirror' | 'ground';
export function fxMaterial(use: FxUse, lite = false): THREE.ShaderMaterial {
  const depth = use === 'soft', defines: Record<string, number> = {}; if (depth) defines.FX_DEPTH = 1; if (use === 'mirror') defines.FX_MIRROR = 1; if (lite || use === 'mirror') defines.FX_LITE = 1; if (use === 'plain') defines.FX_SNAP = 1;
  return new THREE.ShaderMaterial({
    name: 'Fx-' + use, defines, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, depthTest: !depth, side: THREE.DoubleSide,
    uniforms: { ...FXU, uBox: BOXES, tSmall: { value: smallSheet() }, tA: SHEETS.a, tB: SHEETS.b, uFlat: SHEETS.flat, ...(depth ? { tDepth: { value: null }, uRes: { value: new THREE.Vector2(1, 1) }, uNF: { value: new THREE.Vector2(0.1, 1000) } } : {}) },
    // drawn with the world, the picture's own alpha stays as it was: puddles are written there
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: use === 'mirror' || depth ? THREE.OneFactor : THREE.ZeroFactor, blendDstAlpha: use === 'mirror' || depth ? THREE.OneMinusSrcAlphaFactor : THREE.OneFactor,
    ...(use === 'ground' ? { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 } : {}),
  });
}

/** the screen in cells: how much of what is behind still comes through */ const GX = 32, GY = 18, SEEN = new Float32Array(GX * GY);
/** The list one draw works through: 20 numbers a particle, sent in one piece. */
export class FxBatch {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; n = 0; readonly data: Float32Array; private buf: THREE.InstancedInterleavedBuffer;
  constructor(readonly cap: number, mat: THREE.ShaderMaterial, name: string) {
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
    this.data = new Float32Array(cap * STRIDE); this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    ['iPos', 'iSize', 'iCol', 'iArt', 'iVel'].forEach((k, i) => g.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, i * 4))); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 8;
  }
  /** One more: where (fl = the height of the floor under it, or -1e9); size, turn, mode (1 along its flight, 2 a ribbon, 3 on the ground); colour; picture, frame, glow, how high over the floor it gets solid; flight, daylight */
  put(x: number, y: number, z: number, fl: number, sx: number, sy: number, rot: number, mode: number, r: number, g: number, b: number, a: number, art: number, frame: number, hot: number, soft: number, vx: number, vy: number, vz: number, lit: number) {
    if (this.n >= this.cap) return; const d = this.data; let i = this.n++ * STRIDE;
    d[i++] = x; d[i++] = y; d[i++] = z; d[i++] = fl; d[i++] = sx; d[i++] = sy; d[i++] = rot; d[i++] = mode; d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a; d[i++] = art; d[i++] = frame; d[i++] = hot; d[i++] = soft; d[i++] = vx; d[i++] = vy; d[i++] = vz; d[i] = lit;
  }
  /** Leaves out what stands behind smoke you can't see through (the list goes from far to near). Returns how much is left to paint, in screens. */
  cull(cam: THREE.PerspectiveCamera) {
    const e = cam.matrixWorld.elements, P = cam.projectionMatrix.elements, d = this.data, T = SEEN.fill(1), n = this.n; let out = n, area = 0;
    for (let i = n - 1; i >= 0; i--) {
      const o = i * STRIDE, mode = d[o + 7]; let seen = true;
      if (mode < 1.5) {
        const x = d[o] - e[12], y = d[o + 1] - e[13], z = d[o + 2] - e[14], w = -(x * e[8] + y * e[9] + z * e[10]), art = d[o + 12] | 0, sx = Math.abs(d[o + 4]), sy = d[o + 5];
        if (w > 0.3) {
          const kx = P[0] / w, ky = P[5] / w; let X = (x * e[0] + y * e[1] + z * e[2]) * kx, Y = (x * e[4] + y * e[5] + z * e[6]) * ky; const R = Math.max(sx, sy) * (mode > 0.5 ? 0.9 : 0.68);
          const x0 = Math.max(0, Math.floor((X - R * kx + 1) * 0.5 * GX)), x1 = Math.min(GX - 1, Math.floor((X + R * kx + 1) * 0.5 * GX)), y0 = Math.max(0, Math.floor((Y - R * ky + 1) * 0.5 * GY)), y1 = Math.min(GY - 1, Math.floor((Y + R * ky + 1) * 0.5 * GY));
          const clear = d[o + 14] > 0 ? 0.012 : 0.04; /* (fire shines through more than smoke does) */ seen = false; for (let v = y0; v <= y1 && !seen; v++) for (let u = x0; u <= x1; u++) if (T[v * GX + u] > clear) { seen = true; break; }
          if (seen && art) {
            const N = REEL[REELS[art - 1]][3], f = art === 4 ? d[o + 13] % N : Math.min(N - 1, d[o + 13]), s = (art - 1) * 8 + Math.min(7, (f * 8 / N) | 0), b = BOX[s], c = CORE[s], hw = (b[1] - b[0]) * sx * 0.5 * kx, hh = (b[3] - b[2]) * sy * 0.5 * ky;
            area += Math.max(0, Math.min(1, X + hw) - Math.max(-1, X - hw)) * Math.max(0, Math.min(1, Y + hh) - Math.max(-1, Y - hh)) * 0.25;
            if (w > 1.3 && mode < 0.5 && c[2] > 0) { // what it hides: the cells that lie whole in its thick middle
              const q = d[o + 6], co = Math.cos(q), si = Math.sin(q), mx = (c[0] - 0.5) * d[o + 4], my = (c[1] - 0.5) * sy, r = c[2] * Math.min(sx, sy), hide = 1 - Math.min(1, d[o + 11]) * c[3]; X += (mx * co - my * si) * kx; Y += (mx * si + my * co) * ky;
              const rx = r * kx - 1 / GX, ry = r * ky - 1 / GY; if (rx > 0 && ry > 0) for (let v = Math.max(0, Math.ceil((Y - ry + 1) * 0.5 * GY - 0.5)); v < GY; v++) { const a = ((v + 0.5) * 2 / GY - 1 - Y) / ry; if (a > 1) break; const h = rx * Math.sqrt(Math.max(0, 1 - a * a)); for (let u = Math.max(0, Math.ceil((X - h + 1) * 0.5 * GX - 0.5)); u < GX && (u + 0.5) * 2 / GX - 1 <= X + h; u++) T[v * GX + u] *= hide; }
            }
          } else if (seen) area += Math.min(1, sx * kx * 0.5) * Math.min(1, sy * ky * 0.5);
        }
      }
      if (seen && --out !== i) d.copyWithin(out * STRIDE, o, o + STRIDE);
    }
    if (out) { d.copyWithin(0, out * STRIDE, n * STRIDE); this.n = n - out; } return area;
  }
  /** From far to near, for lists that weren't put in that way. */
  sortFar(ex: number, ey: number, ez: number) {
    const n = this.n, d = this.data, c = (this.copy ??= new Float32Array(d.length)), B = 256, at = new Uint16Array(B + 1), b = new Uint8Array(n); if (n < 2) return;
    for (let i = 0; i < n; i++) { const o = i * STRIDE; b[i] = B - 1 - Math.min(B - 1, (Math.log2(1 + Math.hypot(d[o] - ex, d[o + 1] - ey, d[o + 2] - ez)) * 28) | 0); at[b[i] + 1]++; } for (let i = 0; i < B; i++) at[i + 1] += at[i];
    for (let i = 0; i < n; i++) { const to = at[b[i]]++ * STRIDE, o = i * STRIDE; for (let k = 0; k < STRIDE; k++) c[to + k] = d[o + k]; } d.set(n * STRIDE === c.length ? c : c.subarray(0, n * STRIDE));
  }
  private copy: Float32Array | null = null;
  /** The same list, drawn another way (into the sea's mirror). */
  twin(mat: THREE.ShaderMaterial, name: string) { const m = new THREE.Mesh(this.mesh.geometry, mat); m.name = name; m.frustumCulled = false; m.renderOrder = this.mesh.renderOrder; return m; }
  flush() { this.mesh.geometry.instanceCount = this.n; this.mesh.visible = this.n > 0; if (!this.n) return; this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
