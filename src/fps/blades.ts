// t214: what the first-person swordsman holds and wears, modelled in code from the knight's 2D art (line_watch_1.webp): longsword, heater
// shield, plate gauntlets and arms; and for the soldiers a coated short sword in a gloved hand. Every part is rigid on a bone (sleeves bend
// at the elbow) and everything merges into one skinned mesh per material, so a whole fighter is 3 to 5 draw calls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../assetUrl';

export type V3 = [number, number, number];
/** plate: armour and fittings; blade; hide: leather, gloves, polymer; cloth: sleeves; wood: back of the shield; face: its painted front */
export type Surf = 'plate' | 'blade' | 'hide' | 'cloth' | 'wood' | 'face';
/** Bones. The hand frame: origin in the middle of the fist, +Y along the blade, +X the leading edge (away from the forearm), back of the right hand +Z. */
export const BONE = { hand: 0, cuff: 1, fore: 2, upper: 3, left: 4, cuffL: 5, foreL: 6, upperL: 7 } as const;
export const N_BONES = 8;
/** wrist -> elbow and elbow -> shoulder (m); the wrist in the hand frame and which way the forearm leaves it when the wrist is straight */
export const ARM = { fore: 0.265, upper: 0.29, wrist: [-0.07, -0.032, 0.014] as V3, out: [-0.70, -0.71, 0.05] as V3 };
/** shield frame: x to the right as its bearer sees it, y up, z towards the bearer; where his elbow is */
export const SHIELD = { top: 0.30, bot: -0.40, half: 0.275, elbow: [-0.205, -0.085, 0.10] as V3 };

const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const sm = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// ------------------------------------------------------------------ textures drawn in code (no canvas: they also build without a page)
/** tiling value noise, `p` cells per tile */
function noise(p: number, seed: number) {
  const r = rng(seed), g = Float32Array.from({ length: p * p }, r);
  return (u: number, v: number) => { const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b), c = (m: number, n: number) => g[(((n % p) + p) % p) * p + (((m % p) + p) % p)];
    return (c(i, j) * (1 - s) + c(i + 1, j) * s) * (1 - t) + (c(i, j + 1) * (1 - s) + c(i + 1, j + 1) * s) * t; };
}
/** Stamps a line into a height field; `put` gets how deep (0..1) the pixel is in the cut. */
function cut(w: number, h: number, x0: number, y0: number, x1: number, y1: number, r: number, wrap: boolean, put: (i: number, d: number) => void) {
  const dx = x1 - x0, dy = y1 - y0, L = dx * dx + dy * dy || 1;
  for (let y = Math.floor(Math.min(y0, y1) - r); y <= Math.max(y0, y1) + r; y++) for (let x = Math.floor(Math.min(x0, x1) - r); x <= Math.max(x0, x1) + r; x++) {
    if (!wrap && (x < 0 || y < 0 || x >= w || y >= h)) continue;
    const t = clamp(((x - x0) * dx + (y - y0) * dy) / L), d = Math.hypot(x - x0 - dx * t, y - y0 - dy * t), taper = 1 - Math.pow(Math.abs(t * 2 - 1), 3) * 0.75;
    if (d < r * taper) put(((y % h) + h) % h * w + ((x % w) + w) % w, 1 - d / (r * taper));
  }
}
function dataTex(px: Uint8Array<ArrayBuffer>, w: number, h: number, srgb = false, repeat = true) {
  const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
interface Skins { detail: THREE.DataTexture; dents: THREE.DataTexture; face: THREE.DataTexture; wounds: THREE.DataTexture; cloth: THREE.DataTexture }
let made: Skins | null = null;
function skins(): Skins {
  if (made) return made;
  // steel: r = brightness (dull patches), g = roughness, b = scratches; and a normal map of the same dents and scratches
  const N = 256, n4 = noise(4, 11), n9 = noise(9, 23), n20 = noise(20, 31), n48 = noise(48, 47), n128 = noise(128, 53), scr = new Float32Array(N * N), r = rng(77);
  for (let i = 0; i < 230; i++) { const x = r() * N, y = r() * N, a = r() < 0.6 ? (r() - 0.5) * 0.7 : r() * Math.PI, L = 5 + r() * r() * 60, s = 0.25 + r() * 0.75; cut(N, N, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.8 + r() * 0.7, true, (k, d) => { scr[k] = Math.max(scr[k], d * s); }); }
  const H = new Float32Array(N * N), det = new Uint8Array(N * N * 4), nor = new Uint8Array(N * N * 4);
  for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const u = x / N, v = y / N, a = n4(u, v) * 0.4 + n9(u, v) * 0.35 + n20(u, v) * 0.25, f = n48(u, v), g = n128(u, v), pit = Math.max(0, g - 0.8) * 5 * sm(0.45, 0.62, n9(v, u));
    H[k] = n9(u, v) * 1.6 + n20(u, v) * 0.9 + f * 0.18 + g * 0.06 - scr[k] * 0.42 - pit * 0.55;
    det[k * 4] = 255 * clamp(0.28 + a * 0.72 + (f - 0.5) * 0.16 + scr[k] * 0.14 - pit * 0.35); det[k * 4 + 1] = 255 * clamp(0.62 - a * 0.42 + (f - 0.5) * 0.22 + (g - 0.5) * 0.1 + scr[k] * 0.16 + pit * 0.4); det[k * 4 + 2] = 255 * scr[k]; det[k * 4 + 3] = 255;
  }
  const relief = (h: Float32Array, out: Uint8Array) => { for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) {
    const dx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)], dy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x], l = 1 / Math.hypot(dx, dy, 1);
    out[k * 4] = 127.5 - dx * l * 127; out[k * 4 + 1] = 127.5 - dy * l * 127; out[k * 4 + 2] = 127.5 + l * 127; out[k * 4 + 3] = 255;
  } }; relief(H, nor);
  // ripstop cloth: rumpled, with a grid of thicker threads
  const F = new Float32Array(N * N), clo = new Uint8Array(N * N * 4); for (let y = 0, k = 0; y < N; y++) for (let x = 0; x < N; x++, k++) { const u = x / N, v = y / N, w = n4(u, v) * 0.22, a = 1 - Math.abs(n9(u + w, v + w) * 2 - 1), b = 1 - Math.abs(n20(u, v + w) * 2 - 1); F[k] = a * a * a * 1.7 + b * b * 0.7 + (x % 16 < 2 || y % 16 < 2 ? 0.32 : 0) + ((x + y) % 4 < 2 ? 0.07 : 0); } relief(F, clo);
  // the shield's face: blue with a pale stripe, handled and weathered. 0.60 x 0.76 m in the shield's own space
  const W = 300, T = 380, face = new Uint8Array(W * T * 4), scF = new Float32Array(W * T), rf = rng(5);
  for (let i = 0; i < 90; i++) { const x = rf() * W, y = rf() * T, a = -0.9 + (rf() - 0.5) * 1.5, L = 6 + rf() * rf() * 90, s = 0.35 + rf() * 0.65; cut(W, T, x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 0.7 + rf() * 0.8, false, (k, d) => { scF[k] = Math.max(scF[k], d * s); }); }
  for (let y = 0, k = 0; y < T; y++) for (let x = 0; x < W; x++, k++) {
    const u = x / W, v = y / T, mx = (u - 0.5) * 0.6, a = n4(u, v) * 0.45 + n9(u, v) * 0.35 + n20(u, v) * 0.2, f = n48(u, v), weave = 0.965 + 0.035 * Math.sin(x * 2.1) * Math.sin(y * 2.1), chip = sm(0.80, 0.86, n20(v, u) * 0.45 + f * 0.55), drip = sm(0.55, 0.95, n20(u * 1.0, v * 0.12)) * 0.18;
    const st = Math.abs(mx + (n20(v, 0.3) - 0.5) * 0.004) < 0.056 ? 1 : 0, line = Math.abs(Math.abs(mx) - 0.056) < 0.0022 ? 0.72 : 1; // stripe, a darker seam where the two paints meet
    const c = st ? [198, 184, 158] : [31, 48, 84], w = [122, 98, 70], k2 = (0.70 + a * 0.55 - drip) * weave * line; const sc = Math.max(scF[k] * 0.85, chip * 0.75);
    for (let i = 0; i < 3; i++) face[k * 4 + i] = 255 * clamp((c[i] / 255 * k2) * (1 - sc) + (w[i] / 255) * (0.75 + f * 0.5) * sc); face[k * 4 + 3] = 255;
  }
  // blows the shield has taken: r = how deep, g = how battered it must be before this one shows. Front and back share it, so cracks line up
  const D = 320, wd = new Uint8Array(D * D * 4), rw = rng(19), stamp = (x0: number, y0: number, x1: number, y1: number, w: number, th: number) => cut(D, D, x0, y0, x1, y1, w, false, (k, d) => { const q = 255 * Math.min(1, d * 1.25); if (q > wd[k * 4]) { wd[k * 4] = q; wd[k * 4 + 1] = th * 255; } });
  const jag = (x: number, y: number, a: number, L: number, w: number, th: number) => { const n = Math.max(2, Math.round(L / 14)); for (let i = 0; i < n; i++) { const b = a + (rw() - 0.5) * 0.7, x1 = x + Math.cos(b) * L / n, y1 = y + Math.sin(b) * L / n; stamp(x, y, x1, y1, w * (1.15 - 0.6 * i / n), th); x = x1; y = y1; } };
  for (let i = 0; i < 34; i++) { const th = 0.04 + (i / 34) * 0.86, x = D * (0.18 + rw() * 0.64), y = D * (0.20 + rw() * 0.72); // splits along the planks, slashes, dents
    if (i % 4 === 0) { jag(x, y, Math.PI / 2 + (rw() - 0.5) * 0.2, 60 + rw() * 130, 1.9 + th * 1.6, th); jag(x + 2, y + 30, Math.PI / 2 + (rw() - 0.5) * 0.5, 30, 1.4, th); } else if (i % 4 < 3) { const a = (rw() < 0.7 ? -0.75 : 0.7) + (rw() - 0.5) * 0.7, L = 16 + rw() * 46; stamp(x, y, x + Math.cos(a) * L, y + Math.sin(a) * L, 1.7 + rw() * 1.5, th); } else for (let q = 0; q < 5; q++) stamp(x + rw() * 9, y + rw() * 9, x + rw() * 11, y + rw() * 11, 2 + rw() * 2.5, th); }
  for (let k = 0; k < D * D; k++) wd[k * 4 + 3] = 255;
  return (made = { detail: dataTex(det, N, N), dents: dataTex(nor, N, N), face: dataTex(face, W, T, true, false), wounds: dataTex(wd, D, D, false, false), cloth: dataTex(clo, N, N) });
}
const files = new Map<string, THREE.Texture>();
/** A texture file of the game (none when there's no page, as in the unit test). */
function file(n: string, rep: number, srgb = false): THREE.Texture | null {
  if (typeof document === 'undefined') return null; const k = n + rep; let t = files.get(k); if (t) return t;
  t = new THREE.TextureLoader().load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; files.set(k, t); return t;
}

// ------------------------------------------------------------------ materials
/** x of uGlint = strength, y = where the gleam is along the part (m); uFake = 1 without an environment map; uCurl closes the soldier's left hand */
export interface Look { uDmg: { value: number }; uGlint: { value: THREE.Vector2 }; uFake: { value: number }; uCurl: { value: number } }
export const newLook = (): Look => ({ uDmg: { value: 0 }, uGlint: { value: new THREE.Vector2() }, uFake: { value: 0 }, uCurl: { value: 0 } });

/** The vertices carry colour, metalness and roughness (aMr); the textures only vary them. `uFake`: at low quality there is no environment to
 *  mirror, so steel reflects a made-up sky, horizon and ground, as bright as the hemisphere light is. */
function surface(s: Surf, look: Look): THREE.Material {
  const T = skins(), steel = s === 'plate' || s === 'blade', board = s === 'wood' || s === 'face', n = (v: number) => new THREE.Vector2(v, v);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 1, roughness: 1, side: s === 'plate' || s === 'cloth' || s === 'hide' ? THREE.DoubleSide : THREE.FrontSide });
  if (steel) { m.normalMap = T.dents; m.normalScale = n(s === 'plate' ? 0.34 : 0.2); }
  else if (s === 'hide') { m.normalMap = file('leather_n', 1); m.normalScale = n(1.1); }
  else if (s === 'cloth') { m.normalMap = T.cloth; m.normalScale = n(0.75); }
  else if (s === 'wood') { m.map = file('wood', 1, true); m.normalMap = file('wood_n', 1); m.normalScale = n(0.7); }
  const u: Record<string, THREE.IUniform> = { ...look, uDetail: { value: T.detail }, uFace: { value: T.face }, uWound: { value: T.wounds } };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aMr; varying vec2 vMr; varying vec3 vAt; varying vec2 vDt;${s === 'hide' ? ' attribute vec3 aCurl, aCurlN; uniform float uCurl;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvMr = aMr; vAt = position; vDt = uv;${s === 'hide' ? ' transformed += aCurl * uCurl;' : ''}`);
    if (s === 'hide') sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(objectNormal + aCurlN * uCurl);');
    const col = steel ? `vec4 dt = texture2D(uDetail, vDt); diffuseColor.rgb *= ${s === 'plate' ? '0.66 + dt.r * 0.58' : '0.74 + dt.r * 0.42'};
      float grime = ${s === 'plate' ? 'smoothstep(0.52, 0.36, dt.r) * 0.45 + smoothstep(0.20, 0.06, vColor.r) * 0.4' : '0.0'}; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.055, 0.040, 0.028), grime * vMr.x); ${s === 'plate' ? 'if (!gl_FrontFacing) diffuseColor.rgb *= 0.16;' : ''}`
      : s === 'face' ? 'diffuseColor.rgb *= texture2D(uFace, (vAt.xy + vec2(0.30, 0.42)) / vec2(0.60, 0.76)).rgb;'
      : s === 'wood' ? `float pl = vAt.x * 9.2 + 0.5, pi = floor(pl), pg = abs(fract(pl) - 0.5); diffuseColor.rgb *= (0.8 + 0.36 * fract(sin(pi * 12.99) * 43758.5)) * (1.0 - 0.8 * smoothstep(0.455, 0.492, pg));` // planks with dark gaps
      : 'if (!gl_FrontFacing) diffuseColor.rgb *= 0.35;';
    const hurt = board ? `vec2 wd = texture2D(uWound, (vAt.xy + vec2(0.31, 0.42)) / vec2(0.62, 0.76)).rg; float hit = wd.r * smoothstep(wd.g, wd.g + 0.07, uDmg) * (0.55 + 0.75 * texture2D(uDetail, vAt.xy * 7.0).g); // ragged edges
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.44, 0.31, 0.18), smoothstep(0.10, 0.40, hit) * ${s === 'face' ? '0.85' : '0.42'}); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.018, 0.012, 0.008), smoothstep(0.38, 0.70, hit)); diffuseColor.rgb *= 1.0 - 0.35 * uDmg * (0.6 + 0.8 * texture2D(uDetail, vAt.xy * 2.3).r);` : '';
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMr; varying vec3 vAt; varying vec2 vDt; uniform sampler2D uDetail, uFace, uWound; uniform float uDmg, uFake; uniform vec2 uGlint;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n${col}\n${hurt}`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(vMr.y${steel ? ` * (0.45 + dt.g * 1.1) + ${s === 'plate' ? 'grime * 0.3' : '0.0'}` : ''}, 0.06, 1.0);`)
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = min(1.0, vMr.x)${s === 'plate' ? ' * (1.0 - grime * 0.45)' : ''};`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        if (uFake > 0.5) { vec3 rr = reflect(-geometryViewDir, normal); float ro = roughnessFactor, sky = smoothstep(-0.22 - ro * 0.5, 0.34 + ro * 0.6, rr.y), hz = exp(-pow((rr.y - 0.16) * (5.5 - ro * 3.0), 2.0)) * (1.0 - ro * 0.55);
          reflectedLight.indirectSpecular += (mix(vec3(0.17, 0.155, 0.135), vec3(0.62, 0.72, 0.85), sky) + vec3(0.72, 0.68, 0.6) * hz) * material.specularColor * irradiance * 0.62; }
        ${steel ? `else reflectedLight.indirectSpecular *= ${s === 'plate' ? '1.75' : '1.6'};` : ''}`) // the sky's reflection is dimmed for the landscape; polished steel should still read as steel
      .replace('#include <opaque_fragment>', `${steel ? `if (uGlint.x > 0.001) { float gd = (vAt.y + vAt.x * 0.35 - uGlint.y) * 15.0; outgoingLight += vec3(1.0, 0.95, 0.84) * uGlint.x * exp(-gd * gd) * (1.0 - roughnessFactor * 0.8)${s === 'plate' ? ' * step(1.005, vMr.x)' : ''}; }` : ''}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'melee_' + s; m.name = 'melee_' + s; return m;
}

// ------------------------------------------------------------------ geometry
type Row = [number, number, number?]; // along (m), radius, shade
const v3 = (p: V3) => new THREE.Vector3(...p);
/** A frame at `o` with +Y along `y` and +Z as near `z` as possible. */
export function frame(o: THREE.Vector3, y: THREE.Vector3, z: THREE.Vector3, out = new THREE.Matrix4()) {
  const Y = y.clone().normalize(), X = new THREE.Vector3().crossVectors(Y, z).normalize(), Z = new THREE.Vector3().crossVectors(X, Y); return out.makeBasis(X, Y, Z).setPosition(o);
}
/** A smooth sheet through (nu+1) x (nv+1) points; f returns x, y, z and how bright the vertex is. Its outside faces away from its middle (or along `out`). */
function sheet(nu: number, nv: number, f: (i: number, j: number) => [number, number, number, number?], o: { closed?: boolean; out?: V3; uv?: [number, number] } = {}) {
  const n = (nu + 1) * (nv + 1), p = new Float32Array(n * 3), sh = new Float32Array(n), uv = new Float32Array(n * 2), ix: number[] = [], c = [0, 0, 0], S = o.uv ?? [1, 1];
  for (let i = 0, k = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k++) { const [x, y, z, s] = f(i, o.closed && j === nv ? 0 : j); p.set([x, y, z], k * 3); c[0] += x / n; c[1] += y / n; c[2] += z / n; sh[k] = s ?? 1; }
  for (let i = 0, k = 0; i <= nu; i++) for (let j = 0; j <= nv; j++, k++) { // uv in metres along the sheet
    const at = (m: number) => p.subarray(m * 3, m * 3 + 3), d = (a: Float32Array, b: Float32Array) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    uv[k * 2] = j ? uv[k * 2 - 2] + d(at(k), at(k - 1)) * S[0] : 0; uv[k * 2 + 1] = i ? uv[(k - nv - 1) * 2 + 1] + d(at(i * (nv + 1) + (nv >> 1)), at((i - 1) * (nv + 1) + (nv >> 1))) * S[1] : 0;
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('shade', new THREE.BufferAttribute(sh, 1)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal as THREE.BufferAttribute; let s = 0;
  if (o.closed) for (let i = 0; i <= nu; i++) { const a = i * (nv + 1), b = a + nv, x = N.getX(a) + N.getX(b), y = N.getY(a) + N.getY(b), z = N.getZ(a) + N.getZ(b), l = 1 / (Math.hypot(x, y, z) || 1); N.setXYZ(a, x * l, y * l, z * l); N.setXYZ(b, x * l, y * l, z * l); }
  for (let k = 0; k < n; k++) s += o.out ? N.getX(k) * o.out[0] + N.getY(k) * o.out[1] + N.getZ(k) * o.out[2] : N.getX(k) * (p[k * 3] - c[0]) + N.getY(k) * (p[k * 3 + 1] - c[1]) + N.getZ(k) * (p[k * 3 + 2] - c[2]);
  if (s < 0) { for (let k = 0; k < n; k++) N.setXYZ(k, -N.getX(k), -N.getY(k), -N.getZ(k)); for (let k = 0; k < ix.length; k += 3) { const t = ix[k]; ix[k] = ix[k + 1]; ix[k + 1] = t; } g.setIndex(ix); }
  return g;
}
interface TubeOpt { sx?: number; sz?: number; keel?: number; point?: number; from?: number; uv?: [number, number]; warp?: (a: number, y: number) => number }
/** A lathe along +Y: oval (sx, sz), with a keel along +Z and, for the last rows from `from`, a rim that runs out to a point there. */
function tube(rows: Row[], seg: number, o: TubeOpt = {}) {
  return sheet(rows.length - 1, seg, (i, j) => { const [y, r, s] = rows[i], a = (j / seg) * Math.PI * 2, c = Math.max(0, Math.cos(a)), R = r * (1 + (o.keel ?? 0) * Math.pow(c, 10)) * (o.warp ? o.warp(a, y) : 1);
    return [Math.sin(a) * R * (o.sx ?? 1), y + (o.point && i >= (o.from ?? 0) ? o.point * c * c * c : 0), Math.cos(a) * R * (o.sz ?? 1), s]; }, { closed: true, uv: o.uv });
}
/** Tapered capsule from a to b, as [geometry, matrix]. `part`: 0 both ends round, 1 its root is buried in the limb before it, 2 its end too. */
function limb(a: V3, b: V3, ra: number, rb: number, seg = 8, part = 0): [THREE.BufferGeometry, THREE.Matrix4] {
  const A = v3(a), d = v3(b).sub(A), L = d.length(), z = Math.abs(d.y) > Math.abs(d.x) + Math.abs(d.z) ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  return [tube([...(part ? [[-ra * 0.5, ra * 0.84, 0.9]] : [[-ra * 0.95, ra * 0.05, 0.9], [-ra * 0.62, ra * 0.76, 0.95]]) as Row[], [0, ra], [L, rb], ...(part > 1 ? [[L + rb * 0.5, rb * 0.84]] : [[L + rb * 0.62, rb * 0.76], [L + rb * 0.95, rb * 0.05]]) as Row[]], seg), frame(A, d, z)];
}
/** An arched plate over the outside of a finger or limb running a -> b, `half` radians to each side of `out`, with a turned-in lip at its free end. */
function lame(a: V3, b: V3, out: V3, ra: number, rb: number, half: number, o: { nv?: number; tip?: boolean; flat?: number; dark?: number } = {}) {
  const A = v3(a), D = v3(b).sub(A), L = D.length(), d = D.clone().normalize(), O = v3(out).addScaledVector(d, -v3(out).dot(d)).normalize(), S = new THREE.Vector3().crossVectors(d, O), nv = o.nv ?? 7;
  const R: [number, number, number][] = [[-0.002, ra * 0.98, o.dark ?? 0.5], [L * 0.7, rb, 1], [L, rb * 1.035, 1.35], ...(o.tip ? [[L + rb * 0.42, rb * 0.8, 1.05], [L + rb * 0.72, rb * 0.12, 1]] : [[L + 0.0012, rb * 0.94, 0.7]]) as [number, number, number][]];
  return sheet(R.length - 1, nv, (i, j) => { const [t, r, s] = R[i], an = ((j / nv) * 2 - 1) * half, e = j === 0 || j === nv ? 0.95 : 1, p = A.clone().addScaledVector(d, t).addScaledVector(O, Math.cos(an) * r * e * (o.flat ?? 1)).addScaledVector(S, Math.sin(an) * r * e); return [p.x, p.y, p.z, (s ?? 1) * (e < 1 ? 1.12 : 1)]; }, { uv: [6, 6] });
}

interface PutOpt { m?: THREE.Matrix4; tint?: number; metal?: number; rough?: number; shade?: number; uv?: number; skin?: (y: number) => [number, number, number]; flip?: boolean }
/** Collects parts per material, each on its bone. */
export class Forge {
  private parts = new Map<Surf, THREE.BufferGeometry[]>(); tris = 0;
  put(s: Surf, g: THREE.BufferGeometry, bone: number, o: PutOpt = {}) {
    if (o.m) g.applyMatrix4(o.m); if (!g.index) g.setIndex(Array.from({ length: g.attributes.position.count }, (_, i) => i));
    if (o.flip) { const P = g.attributes.position as THREE.BufferAttribute, N = g.attributes.normal as THREE.BufferAttribute, I = g.index!; for (let i = 0; i < P.count; i++) { P.setZ(i, -P.getZ(i)); N.setZ(i, -N.getZ(i)); } for (let i = 0; i < I.count; i += 3) { const t = I.getX(i); I.setX(i, I.getX(i + 1)); I.setX(i + 1, t); } }
    const n = g.attributes.position.count, c = new Float32Array(n * 3), mr = new Float32Array(n * 2), si = new Uint8Array(n * 4), sw = new Float32Array(n * 4), sh = g.attributes.shade, t = new THREE.Color(o.tint ?? 0xffffff), uv = g.attributes.uv as THREE.BufferAttribute | undefined, Y = g.attributes.position;
    for (let i = 0; i < n; i++) { const k = (sh ? sh.getX(i) : 1) * (o.shade ?? 1); c[i * 3] = t.r * k; c[i * 3 + 1] = t.g * k; c[i * 3 + 2] = t.b * k; mr[i * 2] = o.metal ?? 0; mr[i * 2 + 1] = o.rough ?? 0.8;
      if (o.skin) { const [a, b, w] = o.skin(Y.getY(i)); si[i * 4] = a; si[i * 4 + 1] = b; sw[i * 4] = 1 - w; sw[i * 4 + 1] = w; } else { si[i * 4] = bone; sw[i * 4] = 1; }
      if (uv && o.uv) uv.setXY(i, uv.getX(i) * o.uv, uv.getY(i) * o.uv); }
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.setAttribute('aMr', new THREE.BufferAttribute(mr, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    if (s === 'hide') for (const k of ['aCurl', 'aCurlN']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.tris += g.index!.count / 3; (this.parts.get(s) ?? this.parts.set(s, []).get(s)!).push(g); return this;
  }
  limb(s: Surf, a: V3, b: V3, ra: number, rb: number, bone: number, o: PutOpt = {}, seg = 8) { const [g, m] = limb(a, b, ra, rb, seg); if (o.m) m.premultiply(o.m); return this.put(s, g, bone, { ...o, m }); }
  /** Parts put after `n` hide parts were in: they can curl into the same parts of another Forge (an open hand closing). */
  count() { return this.parts.get('hide')?.length ?? 0; }
  curl(n: number, to: Forge) { const a = this.parts.get('hide')!, b = to.parts.get('hide')!; for (let i = n; i < a.length; i++) for (const [from, name] of [['position', 'aCurl'], ['normal', 'aCurlN']]) { const p = a[i].attributes[from].array, q = b[i - n].attributes[from].array, d = a[i].attributes[name].array; for (let k = 0; k < d.length; k++) d[k] = q[k] - p[k]; } for (const g of b) g.dispose(); }
  /** One skinned mesh per material. The skeleton lives outside the scene in the viewmodel's own space (no world coordinates in the bone matrices: no jitter far from the origin). */
  build(sk: THREE.Skeleton, look: Look): THREE.SkinnedMesh[] {
    return [...this.parts].map(([s, gs]) => { const g = mergeGeometries(gs)!, m = new THREE.SkinnedMesh(g, surface(s, look)); for (const x of gs) x.dispose(); m.bindMode = THREE.DetachedBindMode; m.bind(sk, new THREE.Matrix4()); m.name = 'melee_' + s; m.frustumCulled = false; m.castShadow = m.receiveShadow = false; m.userData.lifted = true; return m; });
  }
}

const STEEL = 0x8c8275, DARKSTEEL = 0x7a7165, LEATHER = 0x2c1c12, STRAP = 0x3d2615, BRASS = 0x86683a;
const steel = (o: PutOpt = {}): PutOpt => ({ tint: STEEL, metal: 1, rough: 0.46, uv: 1, ...o });
const TAU = Math.PI * 2;

/** Double-edged fullered longsword. Cross-section strips keep hard lines between ground edge, flat and fuller. */
export function longsword(f: Forge) {
  const B = BONE.hand, y0 = 0.066, L = 0.995, r = rng(41), nicks = [0.27, 0.41, 0.46, 0.63, 0.74, 0.86].map((t, i) => ({ y: y0 + t * L, d: 0.0016 + r() * 0.0022, s: i % 2 ? -1 : 1 }));
  const st: { y: number; n: [number, number] }[] = []; for (const t of [0, 0.12, 0.25, 0.38, 0.5, 0.57, 0.62, 0.67, 0.78, 0.86, 0.9, 0.935, 0.965, 1]) st.push({ y: y0 + L * t, n: [0, 0] }); for (const n of nicks) { st.push({ y: n.y - 0.0045, n: [0, 0] }, { y: n.y, n: n.s > 0 ? [n.d, 0] : [0, n.d] }, { y: n.y + 0.0035, n: [0, 0] }); } st.push({ y: y0 + L * 0.985, n: [0, 0] }); st.sort((a, b) => a.y - b.y);
  const half = (y: number) => { const t = (y - y0) / L; return (0.0262 - 0.0092 * t) * (t > 0.86 ? Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.86) / 0.14, 1.7))) * 0.985 + 0.015 : 1); };
  const thick = (y: number) => { const t = (y - y0) / L; return (0.0036 - 0.0015 * t) * (t > 0.9 ? 1 - (t - 0.9) * 6 : 1); }, full = (y: number) => 1 - sm(0.56, 0.66, (y - y0) / L); // the fuller fades out two thirds up, then the blade has a ridge
  for (const z of [1, -1]) for (const [a, b, seg, tint, rough, shade] of [[-1, -0.8, 1, 0xf4f4f2, 0.16, 1], [-0.8, -0.34, 1, 0xc6c2b8, 0.3, 1], [-0.34, 0.34, 4, 0xada99f, 0.36, 1], [0.34, 0.8, 1, 0xc6c2b8, 0.3, 1], [0.8, 1, 1, 0xf4f4f2, 0.16, 1]] as [number, number, number, number, number, number][])
    f.put('blade', sheet(st.length - 1, seg, (i, j) => {
      const { y, n } = st[i], u = a + (b - a) * (j / seg), h = half(y), k = full(y), au = Math.abs(u); let x = u * h; if (au === 1) x -= Math.sign(u) * (u > 0 ? n[0] : n[1]);
      const e = au >= 0.8 ? (1 - au) / 0.2 * 0.52 : 0.52 + 0.48 * sm(0, 1, (0.8 - au) / 0.46), ridge = au < 0.34 ? 1 + (0.34 - au) * 0.25 * (1 - k) : 1, dip = au < 0.34 ? k * 0.62 * Math.pow(Math.cos((au / 0.34) * Math.PI / 2), 0.7) : 0;
      return [x, y, z * thick(y) * e * (ridge - dip), shade * (1 - dip * 0.55) * (0.94 + 0.06 * Math.sin(y * 31))];
    }, { out: [0, 0, z], uv: [9, 0.8] }), B, { tint, metal: 1, rough });
  // crossguard: a bar bowed towards the blade, thin beside the hand, flaring at the ends
  const gx = 0.112; for (const s of [1, -1]) f.put('plate', sheet(8, 8, (i, j) => { const t = Math.min(1, i / 7), a = (j / 8) * TAU + Math.PI / 8, w = i === 8 ? 0.35 : 0.72 + 0.62 * Math.pow(t, 2.4), x = s * (gx * t + (i === 8 ? 0.003 : 0)); return [x, 0.0575 + 0.017 * t * t + Math.cos(a) * 0.0078 * w * 1.1, Math.sin(a) * 0.0085 * w * 1.1, i === 0 ? 0.7 : i === 7 ? 1.35 : 0.95]; }, { closed: true, uv: [6, 6] }), B, steel({ rough: 0.42 }));
  f.put('plate', tube([[0.0475, 0.006, 0.5], [0.048, 0.0135, 0.7], [0.0500, 0.0152, 1.2], [0.0650, 0.0148, 1.15], [0.0675, 0.0125, 1], [0.0676, 0.004, 0.6]], 8, { sx: 1.15, sz: 0.88 }), B, steel({ rough: 0.42 }));
  // grip: leather wound over cord, swelling in the middle; wheel pommel with a raised boss and a peened rivet
  const gr: Row[] = []; for (let i = 0; i <= 20; i++) { const t = i / 20; gr.push([0.048 - t * 0.148, 0.0128 + 0.0026 * Math.sin(Math.min(1, t * 1.15) * Math.PI) + (i % 2 ? 0.0007 : -0.0004), i % 2 ? 1.15 : 0.6]); }
  f.put('hide', tube(gr, 9, { sx: 1.12, sz: 0.9 }), B, { tint: 0x2f1c11, rough: 0.62, uv: 9 });
  const pm = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(0, -0.124, 0); f.put('plate', tube([[-0.0125, 0.0008, 1], [-0.0125, 0.0095, 1.05], [-0.0100, 0.0125, 0.7], [-0.0092, 0.0215, 1.1], [-0.0062, 0.0262, 1.3], [0.0062, 0.0262, 1.3], [0.0092, 0.0215, 1.1], [0.0100, 0.0125, 0.7], [0.0125, 0.0095, 1.05], [0.0125, 0.0008, 1]], 15), B, steel({ m: pm, rough: 0.4 }));
  f.put('plate', tube([[-0.1545, 0.0008, 1], [-0.1540, 0.0046, 1.2], [-0.1460, 0.0058, 0.8]], 7), B, steel());
  f.put('plate', tube([[-0.1025, 0.0160, 0.7], [-0.0995, 0.0168, 1.25], [-0.0955, 0.0154, 0.8]], 10, { sx: 1.05, sz: 0.88 }), B, steel()); // collar
}
export const LONGSWORD = { base: 0.09, tip: 1.061 };

/** Soldier's sword: coated body, one bare ground edge, angled point, polymer grip with a finger guard and a striking cap. */
export function shortsword(f: Forge) {
  const B = BONE.hand, y0 = 0.058, L = 0.70, r = rng(9), COAT = 0x1b1d1c, BARE = 0xd9dbda;
  const nick = [0.22, 0.38, 0.55, 0.67].map((t) => ({ y: y0 + t * L, d: 0.0014 + r() * 0.0018 })), st: { y: number; n: number }[] = []; for (let i = 0; i <= 20; i++) st.push({ y: y0 + L * i / 20, n: 0 }); for (const n of nick) st.push({ y: n.y - 0.004, n: 0 }, { y: n.y, n: n.d }, { y: n.y + 0.003, n: 0 }); st.push({ y: y0 + L * 0.835, n: 0 }, { y: y0 + L * 0.845, n: 0 }); st.sort((a, b) => a.y - b.y);
  // leading edge (+X) swells a little towards the point like a machete, then meets the straight back at an angle
  const ed = (y: number) => { const t = (y - y0) / L; return t < 0.84 ? 0.0215 + 0.0045 * sm(0.2, 0.75, t) - 0.003 * sm(0, 0.12, 0.12 - t) : 0.026 - (0.026 + 0.0172) * Math.pow((t - 0.84) / 0.16, 1.15); }, bk = (y: number) => { const t = (y - y0) / L; return -0.0205 + 0.0035 * sm(0.72, 1, t); }, th = (y: number) => 0.0031 * (1 - 0.35 * (y - y0) / L);
  const X = (y: number, u: number, n: number) => { const a = bk(y), b = Math.max(a + 0.0002, ed(y)); return a + (b - a) * u - (u === 1 ? n : 0); };
  for (const z of [1, -1]) for (const [a, b, za, zb, tint, metal, rough, sh] of [[0, 0.07, 0.72, 1, COAT, 0.55, 0.5, 2.2], [0.07, 0.28, 1, 1, COAT, 0.5, 0.52, 1], [0.28, 0.34, 1, 0.5, COAT, 0.4, 0.7, 0.55], [0.34, 0.46, 0.5, 0.5, COAT, 0.4, 0.7, 0.62], [0.46, 0.52, 0.5, 1, COAT, 0.4, 0.6, 1.5], [0.52, 0.62, 1, 1, COAT, 0.5, 0.52, 1], [0.62, 0.86, 1, 0.42, COAT, 0.62, 0.44, 1.5], [0.86, 1, 0.42, 0, BARE, 1, 0.2, 1]] as number[][])
    f.put('blade', sheet(st.length - 1, 1, (i, j) => { const { y, n } = st[i], t = (y - y0) / L, u = j ? b : a, k = j ? zb : za, groove = k === 0.5 ? 1 - sm(0.60, 0.64, t) * 1 : 0; return [X(y, u, n), y, z * th(y) * (k === 0.5 ? 1 - 0.5 * groove : k), sh * (0.92 + 0.16 * Math.abs(Math.sin(y * 47 + u * 3)))]; }, { out: [0, 0, z], uv: [9, 1.4] }), B, { tint, metal, rough });
  f.put('blade', sheet(st.length - 1, 1, (i, j) => { const y = st[i].y; return [bk(y), y, (j ? 1 : -1) * th(y) * 0.72, 1.3]; }, { out: [-1, 0, 0], uv: [9, 1.4] }), B, { tint: COAT, metal: 0.6, rough: 0.45 });
  // guard: a flat steel plate with a quillon turned over the knuckles
  f.put('plate', sheet(14, 8, (i, j) => { const t = i / 14, a = (j / 8) * TAU + Math.PI / 8, cap = i === 0 || i === 14 ? 0.3 : 1, x = -0.034 + t * 0.085, b = Math.max(0, t - 0.62) / 0.38; return [x + Math.cos(a) * 0.004 * cap * b, 0.0505 - 0.020 * b * b + Math.cos(a) * 0.0045 * cap, Math.sin(a) * (0.0165 - 0.004 * b) * cap, i === 1 || i === 13 ? 1.5 : 1]; }, { closed: true, uv: [6, 6] }), B, { tint: 0x45474a, metal: 0.85, rough: 0.46, uv: 1 });
  // grip: moulded polymer with rounded ribs, wider at both ends; steel cap with a blunt stud, and a lanyard
  const gr: Row[] = []; for (let i = 0; i <= 24; i++) { const t = i / 24, rib = t > 0.1 && t < 0.86 ? (i % 2 ? 0.0009 : -0.0007) : 0; gr.push([0.047 - t * 0.127, 0.0143 + 0.0022 * Math.pow(Math.abs(t * 2 - 1), 3) + 0.0012 * Math.sin(t * Math.PI) + rib, rib < 0 ? 0.62 : 1.1]); }
  f.put('hide', tube(gr, 12, { sx: 1.18, sz: 0.88 }), B, { tint: 0x1f201f, rough: 0.6, uv: 14 });
  f.put('plate', tube([[-0.0775, 0.0168, 0.7], [-0.0800, 0.0182, 1.4], [-0.0920, 0.0176, 1], [-0.0950, 0.0150, 1.5], [-0.0955, 0.0075, 0.9], [-0.1050, 0.0062, 1.5], [-0.1055, 0.0005, 1.3]], 12, { sx: 1.12, sz: 0.88 }), B, { tint: 0x4a4c4e, metal: 0.9, rough: 0.42, uv: 1 });
  const lp: V3[] = [[0.004, -0.088, 0.016], [0.012, -0.108, 0.026], [0.006, -0.135, 0.030], [-0.006, -0.150, 0.024], [-0.012, -0.134, 0.014], [-0.008, -0.108, 0.012], [-0.002, -0.090, 0.014]]; for (let i = 0; i < lp.length - 1; i++) f.limb('hide', lp[i], lp[i + 1], 0.0021, 0.0021, B, { tint: 0x5c5a45, rough: 0.95, uv: 20 }, 5);
}
export const SHORTSWORD = { base: 0.075, tip: 0.757 };

/** Where the fingers of a closed fist run: angle from the back of the hand (+Z) towards the leading edge (+X), radius from the grip's axis. */
const ring = (t: number, r: number, y: number): V3 => [Math.sin(t) * r, y, Math.cos(t) * r];
const FIST = { gap: 0.0212, t: [0.04, 1.10, 2.16, 2.98], reach: [0.97, 1, 0.98, 0.93] };

/** Plate gauntlet closed around a grip: leather glove inside, overlapping lames on every finger, a ridged back plate and the wrist. `mir` = left hand. */
export function gauntlet(f: Forge, bone: number, mir: boolean, m?: THREE.Matrix4) { // the left one lies against the shield: only its fingers, thumb and palm are ever seen
  const o = (x: PutOpt = {}): PutOpt => ({ m: undefined, flip: mir, ...x }), hide = (x: PutOpt = {}) => o({ tint: LEATHER, rough: 0.8, uv: 9, ...x });
  const put = (s: Surf, g: THREE.BufferGeometry, x: PutOpt) => { f.put(s, g, bone, x); if (m) g.applyMatrix4(m); }, lim = (a: V3, b: V3, ra: number, rb: number, part = 0) => { const [g, M] = limb(a, b, ra, rb, part ? 6 : 8, part); put('hide', g.applyMatrix4(M), hide()); };
  for (let i = 0; i < 4; i++) {
    const y = (1.5 - i) * FIST.gap, k = FIST.reach[i], fr = [0.96, 1, 0.98, 0.88][i], R = [0.0405, 0.0365, 0.0310, 0.0262], p = FIST.t.map((t, j) => ring(t * (j ? k : 1), R[j] + (j < 2 && (i === 1 || i === 2) ? 0.0015 : 0), y - j * 0.0012)), mid = (a: V3, b: V3): V3 => [a[0] + b[0], 0, a[2] + b[2]];
    for (let j = 0; j < 3; j++) lim(p[j], p[j + 1], 0.0092 * fr, 0.0086 * fr, j < 2 ? 2 : 1);
    for (let j = 0; j < 3; j++) { // each finger bone carries two lames, the one nearer the knuckle lying over the next
      const a = p[j], b = p[j + 1], h: V3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], out = mid(a, b), r0 = (0.0122 - j * 0.0008) * fr;
      if (j < 2 && !mir) { put('plate', lame(h, b, out, r0 * 0.985, r0 * 0.97, 1.5, { nv: 6 }), o(steel())); put('plate', lame(a, h, out, r0 * 1.06, r0 * 1.06, 1.5, { nv: 6 }), o(steel())); } else if (j || !mir) put('plate', lame(a, b, out, r0 * 1.02, r0 * (j < 2 ? 1 : 0.94), 1.5, { nv: 6, tip: j === 2 }), o(steel()));
    }
  }
  const W = ARM.wrist;
  if (!mir) { // knuckle plate: one band across the hand with a boss over each knuckle
  const kw = FIST.gap * 2 + 0.004; put('plate', sheet(5, 16, (i, j) => { const v = (j / 16) * 2 - 1, y = -v * kw, t = [-0.46, -0.40, -0.06, 0.26, 0.40, 0.42][i], bump = Math.pow(Math.abs(Math.cos((y / FIST.gap) * Math.PI )), 0.8), r = 0.0510 + [-0.001, 0, 0.0042, 0.0022, 0, -0.0016][i] * (0.35 + bump) - Math.pow(Math.abs(v), 5) * 0.0065; const q = ring(t, r, y); return [q[0], q[1], q[2], [0.6, 1.35, 1.05 + bump * 0.2, 0.95, 1.4, 0.6][i]]; }, { uv: [6, 6] }), o(steel()));
  // back of the hand: fluted plate narrowing to the wrist
  const K: V3 = [-0.012, 0.0005, 0.0485], E: V3 = [W[0] + 0.004, W[1] + 0.004, W[2] + 0.0275];
  put('plate', sheet(6, 14, (i, j) => { const t = i / 6, v = (j / 14) * 2 - 1, a = v * 1.5, hw = 0.0455 - 0.0115 * sm(0, 1, t), h = 0.0235 + 0.003 * t, fl = (0.5 + 0.5 * Math.cos(v * Math.PI * 4)) * 0.0022 * (1 - t * 0.8) * (Math.abs(v) < 0.8 ? 1 : 0), cx = K[0] + (E[0] - K[0]) * t, cy = K[1] + (E[1] - K[1]) * t, cz = K[2] + (E[2] - K[2]) * t, dx = 0.18, x = cx - Math.sin(a) * hw * dx * t * 1.6;
    return [x, cy + Math.sin(a) * hw, cz - h + Math.cos(a) * (h + fl), i === 0 ? 0.45 : i === 6 ? 1.3 : j === 0 || j === 14 ? 1.2 : 0.95 + fl * 60]; }, { uv: [6, 6] }), o(steel())); }
  // palm, ball of the thumb, wrist
  lim([-0.022, 0.031, 0.017], [-0.026, -0.036, 0.015], 0.0175, 0.0170); lim([-0.034, 0.012, 0.014], W, 0.0225, 0.0255); lim([-0.030, 0.030, 0.006], [-0.050, 0.002, 0.004], 0.0165, 0.0190);
  const T: V3[] = [[-0.056, 0.006, 0.002], [-0.036, 0.041, -0.017], [-0.006, 0.0465, -0.0385], [0.0175, 0.0405, -0.0400]];
  lim(T[0], T[1], 0.0150, 0.0118, 2); lim(T[1], T[2], 0.0112, 0.0100, 2); lim(T[2], T[3], 0.0098, 0.0088, 1);
  put('plate', lame(T[0], T[1], [-0.6, 0.35, -0.72], 0.0188, 0.0150, 1.5, { nv: 7 }), o(steel())); put('plate', lame([-0.030, 0.0425, -0.0215], T[2], [-0.35, 0.5, -0.8], 0.0136, 0.0126, 1.55, { nv: 7 }), o(steel())); put('plate', lame(T[2], T[3], [0.1, 0.45, -0.9], 0.0128, 0.0110, 1.5, { nv: 6, tip: true }), o(steel()));
}
/** The gauntlet's wrist lames and flared, pointed cuff, on their own bone between hand and forearm. +Y up the arm, +Z the back of the hand. */
export function cuff(f: Forge, bone: number, m?: THREE.Matrix4) {
  const put = (s: Surf, g: THREE.BufferGeometry, x: PutOpt) => f.put(s, g, bone, { m, ...x }), q = { sx: 1.07, sz: 0.94 };
  put('hide', tube([[-0.030, 0.012, 0.6], [-0.020, 0.0265, 0.7], [0.012, 0.0295, 0.7], [0.050, 0.0300, 0.5]], 10, q), { tint: 0x1a1512, rough: 0.95, uv: 9 });
  put('plate', tube([[-0.0230, 0.0325, 0.5], [-0.0215, 0.0342, 1.35], [-0.0060, 0.0340, 0.95], [0.0060, 0.0335, 0.45]], 18, { ...q, uv: [6, 6] }), steel());
  put('plate', tube([[-0.0040, 0.0348, 0.55], [-0.0025, 0.0364, 1.35], [0.0120, 0.0360, 0.95], [0.0240, 0.0352, 0.45]], 18, { ...q, uv: [6, 6] }), steel());
  put('plate', tube([[0.0130, 0.0372, 0.55], [0.0145, 0.0388, 1.4], [0.0300, 0.0390, 1], [0.0500, 0.0418, 1], [0.0720, 0.0468, 0.98], [0.0920, 0.0520, 1], [0.0975, 0.0533, 1.25], [0.1005, 0.0556, 1.45], [0.1035, 0.0548, 1.2], [0.1020, 0.0522, 0.5]], 22, { ...q, keel: 0.07, point: 0.026, from: 5, uv: [6, 6] }), steel());
  for (const a of [0.95, -0.95, 2.5, -2.5]) { const R = 0.0392; put('plate', new THREE.SphereGeometry(0.0034, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).rotateY(a).translate(Math.sin(a) * R * q.sx, 0.022, Math.cos(a) * R * q.sz), steel({ tint: BRASS, rough: 0.4 })); } // rivets that let the lames slide
}
/** Vambrace and elbow cop on the forearm bone (origin at the wrist, +Y to the elbow). */
export function vambrace(f: Forge, bone: number, m?: THREE.Matrix4) {
  const put = (s: Surf, g: THREE.BufferGeometry, x: PutOpt) => f.put(s, g, bone, { m, ...x }), q = { sx: 1.06, sz: 0.94 };
  put('hide', tube([[-0.005, 0.0250, 0.6], [0.040, 0.0280, 0.55], [0.225, 0.0400, 0.55], [0.300, 0.0410, 0.5]], 9, q), { tint: 0x1a1512, rough: 0.95, uv: 9 });
  put('plate', tube([[0.0340, 0.0285, 0.5], [0.0325, 0.0305, 1.2], [0.0355, 0.0316, 1.2], [0.0395, 0.0308, 0.85], [0.0750, 0.0334, 0.8], [0.1200, 0.0412, 1], [0.1650, 0.0464, 1], [0.2060, 0.0458, 0.85], [0.2110, 0.0480, 1.4], [0.2150, 0.0482, 1.3]], 20, { ...q, keel: 0.055, uv: [6, 6] }), steel());
  for (const [y, r] of [[0.128, 0.0424], [0.183, 0.0464]]) { // two straps buckled on the inside
    put('hide', tube([[y - 0.0075, r, 0.7], [y - 0.0068, r + 0.0022, 1.1], [y + 0.0068, r + 0.0024, 1.1], [y + 0.0075, r, 0.7]], 16, q), { tint: STRAP, rough: 0.7, uv: 9 });
    const b = new THREE.TorusGeometry(0.0098, 0.0017, 4, 8).scale(1, 1.15, 1).translate(0, 0, r + 0.0036), a = -2.2; put('plate', b.rotateY(a).scale(q.sx, 1, q.sz).translate(0, y, 0), steel({ tint: BRASS, rough: 0.36 })); }
  put('plate', tube([[0.2020, 0.0440, 0.4], [0.2035, 0.0500, 1.3], [0.2150, 0.0540, 1], [0.2400, 0.0585, 1], [0.2650, 0.0592, 1.05], [0.2900, 0.0555, 1], [0.3120, 0.0440, 1], [0.3250, 0.0270, 1.05], [0.3300, 0.0015, 1]], 18, { ...q, keel: 0.12, uv: [6, 6] }), steel());
}
/** Upper arm: three lames running up from the elbow (origin) to the shoulder. */
export function rerebrace(f: Forge, bone: number) {
  const q = { sx: 1.04, sz: 0.98, uv: [6, 6] as [number, number] };
  f.put('hide', tube([[-0.02, 0.040, 0.5], [0.10, 0.046, 0.5], [0.50, 0.054, 0.5]], 8, q), bone, { tint: 0x1a1512, rough: 0.95, uv: 9 });
  for (let i = 0; i < 4; i++) { const y = 0.022 + i * 0.080 + (i > 2 ? 0.01 : 0), r = 0.0505 + i * 0.0030; f.put('plate', tube([[y, r - 0.002, 0.5], [y + 0.002, r + 0.0018, 1.35], [y + 0.040, r + 0.0008, 1], [y + (i > 2 ? 0.2 : 0.092), r - 0.0006, 0.6]], 16, { ...q, keel: 0.03 }), bone, steel()); }
}

/** Heater shield with the bearer's armoured left forearm and fist in its straps; everything in the shield's frame. */
export function heater(f: Forge) {
  const B = BONE.left, { top, bot, half } = SHIELD, H = top - bot;
  const hw = (y: number) => { const t = clamp((y - bot) / 0.43); return half * (1 - Math.pow(1 - t, 1.72)) * (y > 0.12 ? 1 - (y - 0.12) * 0.05 : 1); }, crest = (x: number) => 0.020 * (1 - Math.abs(x) / half), bow = (x: number, y: number) => 0.062 * (x / half) ** 2 + 0.014 * (y / 0.35) ** 2;
  const at = (u: number, v: number, z: number, s: number): [number, number, number, number] => { const y0 = bot + H * v, x = u * hw(y0), y = y0 + crest(x) * Math.pow(v, 7); return [x, y, bow(x, y) + z, s]; };
  f.put('face', sheet(12, 10, (i, j) => at((j / 10) * 2 - 1, Math.pow(i / 12, 1.25), -0.004, 1), { out: [0, 0, -1] }), B, { rough: 0.68 });
  f.put('wood', sheet(12, 10, (i, j) => { const u = (j / 10) * 2 - 1, v = Math.pow(i / 12, 1.25); return at(u, v, 0.010, 0.95 - 0.35 * sm(0.7, 1, Math.abs(u)) - 0.25 * sm(0.9, 1, v)); }, { out: [0, 0, 1], uv: [2.3, 2.3] }), B, { tint: 0xc09468, rough: 0.86 });
  // rim: a folded steel strip all the way round
  const pts: [number, number][] = []; for (let i = 0; i <= 14; i++) { const v = Math.pow(i / 14, 1.35); pts.push([hw(bot + H * v), bot + H * v]); } for (let i = 1; i <= 4; i++) pts.push([hw(top) * (1 - i / 4), top + crest(hw(top) * (1 - i / 4))]); const all = [...pts, ...pts.slice(1, -1).reverse().map(([x, y]) => [-x, y] as [number, number])], n = all.length;
  const inn = all.map((p, i) => { const a = all[(i + n - 1) % n], b = all[(i + 1) % n], l1 = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, l2 = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, x = -((p[1] - a[1]) / l1 + (b[1] - p[1]) / l2), y = (p[0] - a[0]) / l1 + (b[0] - p[0]) / l2, d = Math.hypot(x, y) || 1, mit = Math.min(1.7, 2 / d); return [x / d * mit, y / d * mit]; });
  const prof: [number, number, number][] = [[0.0265, -0.0045, 0.55], [0.0250, -0.0072, 1.25], [0.0060, -0.0085, 1], [-0.0012, -0.0040, 1.4], [-0.0016, 0.0100, 1.3], [0.0050, 0.0150, 1], [0.0165, 0.0142, 1.25], [0.0175, 0.0105, 0.5]];
  f.put('plate', sheet(n, prof.length - 1, (i, j) => { const p = all[i % n], q = inn[i % n], [d, z, s] = prof[j], x = p[0] + q[0] * d, y = p[1] + q[1] * d; return [x, y, bow(x, y) + z, s]; }, { uv: [6, 6] }), B, steel({ tint: DARKSTEEL, rough: 0.5, metal: 1.01 })); // (metal over 1 = catches a parry's gleam)
  for (let i = 0; i < n; i += 2) { const p = all[i], q = inn[i], x = p[0] + q[0] * 0.0145, y = p[1] + q[1] * 0.0145; f.put('plate', new THREE.SphereGeometry(0.0046, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(x, y, bow(x, y) - 0.0078), B, steel({ shade: 1.2, rough: 0.38 })); if (i % 4 === 0) f.put('plate', new THREE.SphereGeometry(0.0036, 5, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(p[0] + q[0] * 0.0105, p[1] + q[1] * 0.0105, bow(x, y) + 0.0145), B, steel({ shade: 1.2, rough: 0.38 })); }
  strapArm(f, bow);
}

/** The bearer's left arm on the back of a shield whose board bows by `bow`. */
function strapArm(f: Forge, bow: (x: number, y: number) => number) {
  const B = BONE.left;
  // left arm: fist round the hand strap, forearm through a wide one, over a stuffed pad
  const fist = new THREE.Vector3(0.112, 0.052, 0.088), fx = frame(fist, new THREE.Vector3(0.12, 1, 0.06), new THREE.Vector3(0.12, 0, 1)); gauntlet(f, B, true, fx);
  const wrist = v3([ARM.wrist[0], ARM.wrist[1], -ARM.wrist[2]]).applyMatrix4(fx), el = v3(SHIELD.elbow), dir = el.clone().sub(wrist).normalize(), arm = frame(wrist, dir, new THREE.Vector3(0, 0.25, -1)); cuff(f, B, arm); vambrace(f, B, arm);
  const band = (p: V3[], w: number, tint: number) => { const c = new THREE.CatmullRomCurve3(p.map(v3)), N = 16; f.put('hide', sheet(N, 3, (i, j) => { const q = c.getPoint(i / N), t = c.getTangent(i / N), s = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 0, 1)); if (s.lengthSq() < 0.02) s.set(1, 0, 0); s.normalize(); const u = (j / 3) * 2 - 1; return [q.x + s.x * w * u, q.y + s.y * w * u, q.z + s.z * w * u + (1 - u * u) * 0.0015, Math.abs(u) === 1 ? 0.7 : 1.05]; }), B, { tint, rough: 0.72, uv: 9 }); };
  const zb = (x: number, y: number, h = 0.013) => bow(x, y) + h;
  band([[0.126, 0.205, zb(0.126, 0.205)], [0.124, 0.180, zb(0.124, 0.18, 0.015)], [0.121, 0.155, zb(0.121, 0.155, 0.026)], [0.117, 0.112, 0.074], [0.112, 0.052, 0.088], [0.106, -0.008, 0.074], [0.102, -0.050, zb(0.102, -0.05, 0.026)], [0.100, -0.074, zb(0.1, -0.074, 0.015)], [0.098, -0.098, zb(0.098, -0.098)]], 0.0125, STRAP);
  { const c = wrist.clone().lerp(el, 0.60), nx = new THREE.Vector3(-dir.y, dir.x, 0).normalize(), P = (a: number, r: number, z: number): V3 => [c.x + nx.x * a * r, c.y + nx.y * a * r, z]; const zc = c.z; band([P(1, 0.125, zb(c.x, c.y + 0.12)), P(1, 0.100, zb(c.x, c.y + 0.1, 0.018)), P(1, 0.068, zc - 0.006), P(1, 0.048, zc + 0.034), P(0, 0.05, zc + 0.054), P(-1, 0.048, zc + 0.034), P(-1, 0.068, zc - 0.006), P(-1, 0.100, zb(c.x, c.y - 0.1, 0.018)), P(-1, 0.125, zb(c.x, c.y - 0.12))], 0.019, STRAP);
    for (const s of [1, -1]) for (const e of [-0.010, 0.010]) { const q = P(s, 0.114, 0); f.put('plate', new THREE.SphereGeometry(0.0045, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(q[0] + dir.x * e, q[1] + dir.y * e, zb(q[0], q[1], 0.0155)), B, steel({ tint: BRASS, rough: 0.4 })); } }
  for (const [x, y] of [[0.126, 0.200], [0.124, 0.184], [0.100, -0.078], [0.098, -0.092]]) f.put('plate', new THREE.SphereGeometry(0.005, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(Math.PI / 2).translate(x, y, zb(x, y, 0.0155)), B, steel({ tint: BRASS, rough: 0.4 }));
  f.put('hide', sheet(6, 8, (i, j) => { const u = (j / 8) * 2 - 1, v = (i / 6) * 2 - 1, q = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 4)) * Math.max(0, 1 - Math.pow(Math.abs(v), 4)), 0.5), c = wrist.clone().lerp(el, 0.42), x = c.x + dir.x * u * 0.115 - dir.y * v * 0.062, y = c.y + dir.y * u * 0.115 + dir.x * v * 0.062; return [x, y, bow(x, y) + 0.010 + q * 0.020, 0.6 + q * 0.5]; }, { out: [0, 0, 1] }), B, { tint: 0x2e1e13, rough: 0.8, uv: 9 });
}

// ------------------------------------------------------------------ t257: the Paladin's hammer and shields (paladin_0..2.webp)
/** What each rank carries: hammer head and its mounts, haft leather, the board's face and rim, the sun on it. */
interface PalLook { head: number; mount: number; wrap: number; rough: number; face: number; rim: number; sun: number }
export const PALADIN: PalLook[] = [
  { head: 0x74726f, mount: 0x5c5955, wrap: 0x2a1a11, rough: 0.42, face: 0xc08a58, rim: 0x8d8a86, sun: 0 },
  { head: 0x7b7d82, mount: 0xb98a3a, wrap: 0x4a2a16, rough: 0.36, face: 0x23407e, rim: 0xb98a3a, sun: 0xd8a640 },
  { head: 0xf0b848, mount: 0xe2a838, wrap: 0x5a2f18, rough: 0.24, face: 0xe8e2d2, rim: 0xd8a640, sun: 0xf2b83c },
];
/** A bar along X with eight flats, hard edges between them: rows of [x, half height, half depth, shade]; `ch`: how much of each corner is cut off. */
function bar8(f: Forge, rows: [number, number, number, number?][], at: V3, ch: number, o: PutOpt, K = 1.22) {
  rows = rows.map(([x, h, d, s]) => [x * K, h * K, d * K, s]);
  const oct = (h: number, d: number): [number, number][] => { const c = ch * Math.min(h, d); return [[h, -d + c], [h, d - c], [h - c, d], [-h + c, d], [-h, d - c], [-h, -d + c], [-h + c, -d], [h - c, -d]]; }, B = BONE.hand;
  for (let k = 0; k < 8; k++) { const mid = oct(1, 1), a = mid[k], b = mid[(k + 1) % 8]; f.put('plate', sheet(rows.length - 1, 1, (i, j) => { const [x, h, d, s] = rows[i], p = oct(h, d)[(k + j) % 8]; return [at[0] + x, at[1] + p[0], at[2] + p[1], (s ?? 1) * (k % 2 ? 1.2 : 1)]; }, { out: [0, a[0] + b[0], a[1] + b[1]], uv: [5, 5] }), B, o); }
  for (const e of [0, rows.length - 1]) { const [x, h, d, s] = rows[e], P = oct(h, d); f.put('plate', sheet(1, 8, (i, j) => [at[0] + x, at[1] + (i ? P[j % 8][0] : 0), at[2] + (i ? P[j % 8][1] : 0), (s ?? 1) * 1.05], { out: [e ? 1 : -1, 0, 0], uv: [5, 5] }), B, o); }
}
/** Warhammer in the hand frame: haft along +Y, both striking faces along X, so the leading edge of a blow is a flat of steel. */
export function warhammer(f: Forge, rank = 0) {
  const L = PALADIN[clamp(rank, 0, 2)], B = BONE.hand, st = steel({ tint: L.head, rough: L.rough, metal: 1.01 }), mt = steel({ tint: L.mount, rough: L.rough + 0.02 }), y = HAMMER.head;
  // haft: dark iron core, a long leather grip, rings, a pommel to pull against
  f.put('plate', tube([[-0.215, 0.0118, 0.8], [y - 0.05, 0.0125, 0.95]], 10, { sz: 0.9 }), B, steel({ tint: rank ? 0x5a4632 : 0x5c5852, rough: 0.5 }));
  const gr: Row[] = []; for (let i = 0; i <= 26; i++) { const t = i / 26; gr.push([-0.185 + t * 0.29, 0.0146 + 0.0012 * Math.sin(t * Math.PI) + (i % 2 ? 0.0009 : -0.0004), i % 2 ? 1.15 : 0.6]); } f.put('hide', tube(gr, 9, { sx: 1.05, sz: 0.92 }), B, { tint: L.wrap, rough: 0.66, uv: 9 });
  for (const [c, r] of [[-0.192, 0.0185], [0.112, 0.0185], [0.27, 0.016], [0.42, 0.016]] as const) f.put('plate', tube([[c - 0.009, r * 0.72, 0.6], [c - 0.006, r, 1.2], [c + 0.006, r, 1.2], [c + 0.009, r * 0.72, 0.7]], 10), B, mt);
  f.put('plate', tube([[-0.252, 0.001, 1], [-0.249, 0.011, 1.2], [-0.236, 0.0195, 1.2], [-0.222, 0.0205, 1], [-0.206, 0.0135, 0.7]], 9), B, mt);
  // head: waisted block, two raised collars, broad striking faces
  bar8(f, [[-0.138, 0.063, 0.055, 1.25], [-0.131, 0.071, 0.062, 1.25], [-0.094, 0.071, 0.062, 0.95], [-0.086, 0.058, 0.050, 0.6], [-0.068, 0.056, 0.048, 0.75], [-0.061, 0.066, 0.058, 1.2], [-0.048, 0.066, 0.058, 1], [-0.042, 0.060, 0.053, 0.7], [0.042, 0.060, 0.053, 0.7], [0.048, 0.066, 0.058, 1], [0.061, 0.066, 0.058, 1.2], [0.068, 0.056, 0.048, 0.75], [0.086, 0.058, 0.050, 0.6], [0.094, 0.071, 0.062, 0.95], [0.131, 0.071, 0.062, 1.25], [0.138, 0.063, 0.055, 1.25]], [0, y, 0], 0.32, st);
  // the socket it is wedged on, long straps down the haft, a cap on top, a sun boss on both cheeks
  f.put('plate', tube([[y - 0.135, 0.0165, 0.7], [y - 0.13, 0.0205, 1.2], [y - 0.092, 0.0225, 1], [y - 0.078, 0.033, 1.1], [y - 0.066, 0.034, 0.8]], 8), B, mt); f.put('plate', tube([[y + 0.066, 0.034, 0.8], [y + 0.080, 0.031, 1.2], [y + 0.092, 0.015, 1.1], [y + 0.102, 0.001, 1.2]], 8), B, mt);
  for (const s of [1, -1]) { const m = new THREE.Matrix4().makeRotationX(s * Math.PI / 2).setPosition(0, y, s * 0.0635); f.put('plate', tube([[0, 0.040, 0.6], [0.005, 0.040, 1.2], [0.007, 0.034, 0.7], [0.006, 0.022, 0.75], [0.014, 0.019, 1.2], [0.019, 0.010, 1.1], [0.020, 0.0005, 1.2]], 12), B, { ...mt, m });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = 0.0305; f.put('plate', new THREE.SphereGeometry(0.0038, 5, 2, 0, TAU, 0, Math.PI / 2).rotateX(s * Math.PI / 2).translate(Math.cos(a) * r, y + Math.sin(a) * r, s * 0.0705), B, steel({ tint: L.mount, shade: 1.3, rough: 0.3 })); }
    f.put('plate', sheet(1, 2, (i, j) => [(j - 1) * 0.0085, y - 0.13 - i * 0.17, s * (0.0142 + (j === 1 ? 0.0022 : 0)), i ? 0.85 : 1.05], { out: [0, 0, s] }), B, mt); }
}
export const HAMMER = { head: 0.63, base: 0.44, tip: 0.72 };
/** The sun of the order in relief: sixteen rays, long and short, round a raised disc. `z`: how far in front (towards the enemy is -Z). */
function sun(f: Forge, x: number, y: number, r: number, z: (x: number, y: number) => number, tint: number) {
  const o = steel({ tint, rough: 0.34 }); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU + Math.PI / 2, R = r * (i % 4 === 0 ? 1 : i % 2 ? 0.52 : 0.74), w = 0.17, p = (ang: number, d: number, h: number): [number, number, number] => { const X = x + Math.cos(ang) * d, Y = y + Math.sin(ang) * d; return [X, Y, z(X, Y) - h]; };
    f.put('plate', sheet(1, 2, (k, j) => [...p(k ? a : a + (j - 1) * w, k ? R : r * 0.27, k ? 0.0005 : j === 1 ? 0.0055 : 0.0005), j === 1 ? 1.15 : 0.8] as [number, number, number, number], { out: [0, 0, -1] }), BONE.left, o); }
  f.put('plate', sheet(4, 16, (i, j) => { const a = (j / 16) * TAU, t = 1 - i / 4, d = r * 0.29 * t, X = x + Math.cos(a) * d, Y = y + Math.sin(a) * d; return [X, Y, z(X, Y) - 0.001 - 0.011 * Math.sqrt(Math.max(0, 1 - t * t)), 0.9 + 0.3 * (1 - t)]; }, { closed: true, out: [0, 0, -1] }), BONE.left, o);
}
/** Rank 0: a round board of planks with an iron boss and rim. Higher ranks: a tall kite with the sun of the order. */
export function paladinShield(f: Forge, rank = 0) {
  const L = PALADIN[clamp(rank, 0, 2)], B = BONE.left, rim = steel({ tint: L.rim, rough: 0.46, metal: 1.01 });
  if (rank <= 0) {
    const R = 0.318, cy = -0.045, bow = (x: number, y: number) => 0.045 * (x * x + (y - cy) ** 2) / (R * R), ring = (a: number, r: number): [number, number] => [Math.sin(a) * r, cy + Math.cos(a) * r], N = 40;
    for (const [z, out, s0] of [[-0.006, -1, 1], [0.012, 1, 0.8]] as const) f.put('wood', sheet(8, N, (i, j) => { const [x, y] = ring((j / N) * TAU, R * i / 8), e = sm(0.75, 1, i / 8); return [x, y, bow(x, y) + z, s0 * (1 - 0.4 * e) * (i < 3 ? 0.8 : 1)]; }, { closed: true, out: [0, 0, out], uv: [2.3, 2.3] }), B, { tint: L.face, rough: 0.8 });
    const prof: [number, number, number][] = [[-0.036, -0.0065, 0.5], [-0.034, -0.0105, 1.25], [-0.006, -0.0115, 1], [0.0025, -0.005, 1.35], [0.0025, 0.0105, 1.2], [-0.006, 0.016, 1], [-0.024, 0.015, 1.2], [-0.026, 0.011, 0.5]];
    f.put('plate', sheet(N, prof.length - 1, (i, j) => { const [d, z, s] = prof[j], [x, y] = ring((i / N) * TAU, R + d); return [x, y, bow(x, y) + z, s]; }, { uv: [6, 6] }), B, rim);
    for (let i = 0; i < 20; i++) { const [x, y] = ring((i / 20) * TAU, R - 0.018); f.put('plate', new THREE.SphereGeometry(0.0055, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(x, y, bow(x, y) - 0.0108), B, steel({ shade: 1.25, rough: 0.36 })); }
    const bm = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, cy, -0.004); f.put('plate', tube([[0, 0.098, 0.5], [0.006, 0.098, 1.25], [0.0085, 0.092, 1], [0.0085, 0.066, 0.6], [0.026, 0.060, 1.1], [0.047, 0.043, 1.1], [0.058, 0.022, 1.15], [0.062, 0.013, 0.8], [0.071, 0.011, 1.2], [0.076, 0.0005, 1.2]], 24, { uv: [5, 5] }), B, { ...rim, m: bm });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, x = Math.sin(a) * 0.081, y = cy + Math.cos(a) * 0.081; f.put('plate', new THREE.SphereGeometry(0.0055, 6, 2, 0, TAU, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(x, y, -0.0125), B, steel({ shade: 1.3, rough: 0.36 })); }
    strapArm(f, bow); return;
  }
  const { top, bot, half } = SHIELD, hw = (y: number) => { const t = clamp((y - bot) / 0.5); return half * (1 - Math.pow(1 - t, 1.8)); }, crest = (x: number) => 0.034 * (1 - Math.abs(x) / half), bow = (x: number, y: number) => 0.075 * (x / half) ** 2 + 0.014 * (y / 0.35) ** 2;
  const at = (u: number, v: number, z: number, s: number): [number, number, number, number] => { const y0 = bot + (top - bot) * v, x = u * hw(y0), y = y0 + crest(x) * Math.pow(v, 7); return [x, y, bow(x, y) + z, s]; };
  f.put('hide', sheet(12, 12, (i, j) => at((j / 12) * 2 - 1, Math.pow(i / 12, 1.25), -0.005, 1 - 0.3 * sm(0.8, 1, Math.abs((j / 12) * 2 - 1))), { out: [0, 0, -1], uv: [4, 4] }), B, { tint: L.face, rough: rank > 1 ? 0.42 : 0.5 });
  f.put('wood', sheet(12, 10, (i, j) => { const u = (j / 10) * 2 - 1; return at(u, Math.pow(i / 12, 1.25), 0.011, 0.95 - 0.35 * sm(0.7, 1, Math.abs(u))); }, { out: [0, 0, 1], uv: [2.3, 2.3] }), B, { tint: 0xa87848, rough: 0.86 });
  for (const s of [1, -1]) f.put('plate', sheet(18, 5, (i, j) => { const v = Math.pow(i / 18, 1.35), [d, z, k] = ([[0.90, -0.0062, 0.6], [0.905, -0.0105, 1.25], [0.99, -0.0115, 1.05], [1.012, -0.003, 1.35], [1.012, 0.012, 1.2], [0.93, 0.016, 0.9]] as const)[j], y0 = bot + (top - bot) * v, w = hw(y0), x = s * Math.max(0, w - (1 - d) * half), y = y0 + crest(x) * Math.pow(v, 7) - (i === 0 ? (d - 0.9) * 0.12 : 0); return [x, y, bow(x, y) + z, k]; }, { uv: [6, 6] }), B, rim);
  f.put('plate', sheet(14, 5, (i, j) => { const x = ((i / 14) * 2 - 1) * hw(top), [d, z, k] = ([[-0.028, -0.0062, 0.6], [-0.026, -0.0105, 1.25], [-0.003, -0.0115, 1.05], [0.0035, -0.003, 1.35], [0.0035, 0.012, 1.2], [-0.02, 0.016, 0.9]] as const)[j], y = top + crest(x) + d; return [x, y, bow(x, y) + z, k]; }, { uv: [6, 6] }), B, rim);
  sun(f, 0, 0.055, 0.215, (x, y) => bow(x, y) - 0.0055, L.sun); f.put('plate', sheet(8, 2, (i, j) => { const y = -0.16 - i * 0.026, x = (j - 1) * 0.007 * (1 - i / 10); return [x, y, bow(x, y) - 0.0055 - (j === 1 ? 0.0045 : 0), j === 1 ? 1.15 : 0.85]; }, { out: [0, 0, -1] }), B, steel({ tint: L.sun, rough: 0.34 }));
  strapArm(f, bow);
}

/** Soldier's gloved fist (the gloves of fpGuns.ts): moulded knuckles, rolled cuff with a strap. `open` = a flat hand braced on the back of the blade. */
export function glove(f: Forge, bone: number, mir: boolean, open = false) {
  const G = 0x4b4a3f, P = 0x17181a, o = (tint: number, x: PutOpt = {}): PutOpt => ({ tint, rough: tint === P ? 0.6 : 0.88, uv: 12, flip: mir, ...x }), W = ARM.wrist, L = (a: V3, b: V3, ra: number, rb: number, tint = G, seg = 9, part = 0) => { const [g, M] = limb(a, b, ra, rb, seg, part); f.put('hide', g.applyMatrix4(M), bone, o(tint)); };
  for (let i = 0; i < 4; i++) {
    const y = (1.5 - i) * 0.0200, k = FIST.reach[i], fr = [0.98, 1.03, 1, 0.9][i], R = open ? [0.036, 0.036, 0.034, 0.034] : [0.0365, 0.0335, 0.0290, 0.0245];
    const p: V3[] = open ? [[0.004, y, 0.034], [0.043 * k, y * 1.03, 0.031], [0.066 * k, y * 1.05, 0.024], [0.083 * k, y * 1.03, 0.015]] : FIST.t.map((t, j) => ring(t * (j ? k : 1), R[j], y - j * 0.001));
    for (let j = 0; j < 3; j++) L(p[j], p[j + 1], (0.0114 - j * 0.0006) * fr, (0.0109 - j * 0.0006) * fr, G, 8, j < 2 ? 2 : 1);
    const b: V3 = [W[0] * 0.86 + p[0][0] * 0.14, W[1] * 0.8 + y * 0.32, W[2] + 0.012]; L(p[0], b, 0.0128, 0.0140, G, 8, 1); // bones of the hand under its padded back
    const d = v3(b).sub(v3(p[0])).normalize(), n = v3([0, 0, 1]).addScaledVector(d, -d.z).normalize(), q = (t: number, h: number): V3 => { const v = v3(p[0]).addScaledVector(d, t).addScaledVector(n, h); return [v.x, v.y, v.z]; }; L(q(-0.005, 0.0068), q(0.013, 0.0074), 0.0082, 0.0076, P, 8); // moulded knuckle
    { const a = p[1], c = p[2], s = open ? 1 : 1.14, u = open ? 0.0065 : 0; L([(a[0] * 0.8 + c[0] * 0.2) * s, a[1], (a[2] * 0.8 + c[2] * 0.2) * s + u], [(a[0] * 0.35 + c[0] * 0.65) * s, c[1], (a[2] * 0.35 + c[2] * 0.65) * s + u], 0.0066, 0.0060, P, 6); }
  }
  const K: V3 = [0.002, 0.000, 0.0475], E: V3 = [W[0] + 0.002, W[1] + 0.003, W[2] + 0.0255], back = (nu: number, nv: number, t0: number, t1: number, w: number, lift: number) => sheet(nu, nv, (i, j) => { const e = i === 0 || i === nu || j === 0 || j === nv, t = t0 + (t1 - t0) * (i / nu), v = (j / nv) * 2 - 1, a = v * 1.45 * w, hw = 0.0435 - 0.013 * sm(0, 1, t), h = 0.022 + 0.004 * t, r = e ? 0 : lift; return [K[0] + (E[0] - K[0]) * t, K[1] + (E[1] - K[1]) * t + Math.sin(a) * (hw + r), K[2] + (E[2] - K[2]) * t - h + Math.cos(a) * (h + r) + 0.0012 * Math.sin(t * 9 + v * 2), e && lift ? 0.65 : 0.92 + 0.12 * Math.cos(v * 3)]; });
  f.put('hide', back(6, 10, 0.02, 1.0, 1, 0), bone, o(G)); f.put('hide', back(5, 8, 0.26, 0.80, 0.52, 0.0032), bone, o(0x34342c)); // the glove's back and the pad sewn on it
  L([-0.020, 0.030, 0.016], [-0.024, -0.034, 0.014], 0.0185, 0.0180); L([-0.032, 0.010, 0.014], W, 0.0220, 0.0250); L([-0.028, 0.026, 0.004], [-0.052, 0.000, 0.004], 0.0165, 0.0195);
  const T: V3[] = open ? [[-0.052, 0.008, 0.002], [-0.022, 0.044, -0.002], [0.008, 0.062, 0.004], [0.030, 0.068, 0.008]] : [[-0.054, 0.006, 0.002], [-0.034, 0.039, -0.015], [-0.006, 0.0440, -0.0350], [0.0165, 0.0385, -0.0365]];
  L(T[0], T[1], 0.0150, 0.0126, G, 9, 2); L(T[1], T[2], 0.0122, 0.0110, G, 9, 2); L(T[2], T[3], 0.0109, 0.0098, G, 9, 1);
}
/** A left hand that opens and closes (Look.uCurl). */
export function offHand(f: Forge, bone: number) { const n = f.count(), shut = new Forge(); glove(f, bone, true, true); glove(shut, bone, true); f.curl(n, shut); }
/** Glove cuff on the bone between hand and forearm. */
export function gloveCuff(f: Forge, bone: number) {
  const q = { sx: 1.07, sz: 0.93 }; f.put('hide', tube([[-0.024, 0.018, 0.85], [-0.012, 0.0268, 0.95], [0.006, 0.0284, 1], [0.030, 0.0292, 1], [0.050, 0.0316, 1.1], [0.054, 0.0300, 0.6]], 18, q), bone, { tint: 0x4b4a3f, rough: 0.88, uv: 12 });
  f.put('hide', tube([[0.012, 0.0288, 0.8], [0.0128, 0.0310, 1.2], [0.0275, 0.0314, 1.2], [0.0283, 0.0292, 0.8]], 18, q), bone, { tint: 0x17181a, rough: 0.6, uv: 12 });
  f.put('hide', new THREE.BoxGeometry(0.016, 0.0125, 0.003).translate(0, 0.020, 0.0312 * 0.93).rotateY(0.6), bone, { tint: 0x2a2b2c, rough: 0.5, uv: 1 });
}
/** Folded sleeve from the cuff over the elbow to the shoulder, camouflaged like the guns' sleeves; it bends at the elbow. */
export function sleeve(f: Forge, fore: number, upper: number, tint: number, seg = 26) {
  const rows: Row[] = [[0.040, 0.0285, 0.5], [0.0405, 0.0345, 0.9], [0.046, 0.0368, 1.1], [0.060, 0.0368, 1], [0.0635, 0.0346, 0.7]], L = ARM.fore + ARM.upper; for (let i = 0; i <= 40; i++) { const t = i / 40, y = 0.067 + t * (L - 0.067); rows.push([y, 0.0352 + 0.020 * Math.sin(Math.min(1, t * 1.9) * Math.PI / 2) + 0.006 * t, 0]); }
  const fold = (a: number, y: number) => y < 0.064 ? 1 : 1 - 0.07 * Math.pow(Math.abs(Math.sin(y * 36 + Math.sin(a + 0.6) * 1.5 + Math.sin(a * 2 + 1) * 0.6)), 7) + 0.05 * (Math.sin(y * 95 + Math.sin(a * 2 + y * 20) * 1.7) * 0.6 + Math.sin(a * 3 + y * 46) * 0.4) * (1 + 0.5 * Math.exp(-Math.pow((y - ARM.fore) * 14, 2)));
  const g = sheet(rows.length - 1, seg, (i, j) => { const [y, r, s] = rows[i], a = (j / seg) * TAU, k = r * fold(a, y), x = Math.sin(a) * k * 1.07, z = Math.cos(a) * k * 0.95, X = x * 40, Y = y * 26, Z = z * 40, v = Math.sin(X + Math.sin(Y * 1.3 + Z)) + Math.sin(Y * 1.7 + Z * 0.8 + 2) + 0.6 * Math.sin(Z * 1.9 - Y * 0.6); // soft blotches, darker in the folds
    return [x, y, z, s || (v > 0.75 ? 0.42 : v < -0.7 ? 1.25 : 0.8) * (0.72 + 0.28 * clamp((fold(a, y) - 0.93) * 11))]; }, { closed: true });
  f.put('cloth', g, fore, { tint, rough: 0.94, uv: 7, skin: (y) => [fore, upper, sm(ARM.fore - 0.055, ARM.fore + 0.055, y)] });
}
