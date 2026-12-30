// t214: the knight's body, forged in code after public/assets/v3/line_watch_1.webp: full plate harness, visored bascinet, blue gambeson skirt,
// longsword and heater shield. Everything is laid out standing straight with the arms hanging (x forward, y up, z to his right, metres) and
// every vertex names the bone it rides on (BIND = where that bone sits), so one skinned mesh is the whole man. knight3d.ts moves the bones.
import * as THREE from 'three';
import { matQuality } from './mats';

export type V3 = [number, number, number];
/** Bones; the ones in pairs are right first, left = right + 1. */
export const B = { pelvis: 0, belly: 1, chest: 2, head: 3, pad: 4, arm: 6, elb: 8, fore: 10, hand: 12, thigh: 14, knee: 16, shin: 18, foot: 20, toe: 22, tas: 24, flapF: 26, flapB: 27, sword: 28, shield: 29 } as const;
export const BONES = 30;
/** Joints of the right side in the bind pose (the left is its mirror image). */
export const J = { hipY: 0.94, hipZ: 0.105, kneeY: 0.5, ankY: 0.09, shX: -0.01, shY: 1.47, shZ: 0.218, elY: 1.182, wrY: 0.93, gripY: 0.857, belY: 1.08, cheY: 1.18, neckY: 1.585, toeX: 0.135, tasY: 0.965, tasZ: 0.12 };
export const BIND: V3[] = (() => {
  const o: V3[] = Array.from({ length: BONES }, () => [0, 0, 0] as V3), two = (b: number, x: number, y: number, z: number) => { o[b] = [x, y, z]; o[b + 1] = [x, y, -z]; };
  o[B.pelvis] = [0, 0.98, 0]; o[B.belly] = [0, J.belY, 0]; o[B.chest] = [0, J.cheY, 0]; o[B.head] = [0, J.neckY, 0]; o[B.flapF] = [0.1, 1.0, 0]; o[B.flapB] = [-0.1, 1.0, 0];
  two(B.pad, J.shX, J.shY, J.shZ); two(B.arm, J.shX, J.shY, J.shZ); two(B.elb, J.shX, J.elY, J.shZ); two(B.fore, J.shX, J.elY, J.shZ); two(B.hand, J.shX, J.gripY, J.shZ);
  two(B.thigh, 0, J.hipY, J.hipZ); two(B.knee, 0, J.kneeY, J.hipZ); two(B.shin, 0, J.kneeY, J.hipZ); two(B.foot, 0, J.ankY, J.hipZ); two(B.toe, J.toeX, 0.03, J.hipZ); two(B.tas, 0.06, J.tasY, J.tasZ); return o;
})();
/** Shield, own frame (centre, front +X, up +Y): where the left fist holds it and which way the forearm lies along its back. */
export const SHIELD_GRIP: V3 = [-0.066, 0.045, 0.13], SHIELD_ARM: V3 = [0, Math.sin(0.22), Math.cos(0.22)];
/** Sword, own frame (fist at the origin, blade along +Y, edges at +-X). */
export const BLADE_BASE = 0.075, BLADE_TIP = 1.125;

const rad = Math.PI / 180, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * t;
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a: V3, b: V3) => add(a, b, -1), dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V3) => Math.hypot(...a), norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const rng = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------------------------------------------------------------------------------------------- surfaces (made here, no files)
type Mt = 0 | 1 | 2 | 3; const STEEL: Mt = 0, SOFT: Mt = 1, MAIL: Mt = 2, PAINT: Mt = 3;
/** Metres one tile covers. */
const TILE = [0.34, 0.12, 0.052, 1];
function noise(n: number, seed: number) { // tiling value noise, n cells across
  const r = rng(seed), g = Float32Array.from({ length: n * n }, r), s = (t: number) => t * t * (3 - 2 * t);
  return (u: number, v: number) => { const x = (((u % 1) + 1) % 1) * n, y = (((v % 1) + 1) % 1) * n, i = x | 0, j = y | 0, a = s(x - i), b = s(y - j), i1 = (i + 1) % n, j1 = (j + 1) % n;
    return (g[j * n + i] * (1 - a) + g[j * n + i1] * a) * (1 - b) + (g[j1 * n + i] * (1 - a) + g[j1 * n + i1] * a) * b; };
}
// DataTextures, not canvases: the same code runs headless in tests/knight_rig.ts
function tex(px: Uint8Array<ArrayBuffer>, w: number, h: number, srgb: boolean) { const t = new THREE.DataTexture(px, w, h, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; }
function normalTex(H: Float32Array, w: number, h: number, k: number) {
  const px = new Uint8Array(w * h * 4); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const dx = (H[j * w + (i + 1) % w] - H[j * w + (i + w - 1) % w]) * k, dy = (H[((j + 1) % h) * w + i] - H[((j + h - 1) % h) * w + i]) * k, l = Math.hypot(dx, dy, 1), o = (j * w + i) * 4; px[o] = (-dx / l * 0.5 + 0.5) * 255; px[o + 1] = (-dy / l * 0.5 + 0.5) * 255; px[o + 2] = (1 / l * 0.5 + 0.5) * 255; px[o + 3] = 255; }
  return tex(px, w, h, false);
}
interface Maps { map: THREE.Texture; normalMap?: THREE.Texture; roughnessMap?: THREE.Texture }
/** Hand-polished plate: hammer marks under the polish, scratches both ways, brown grime that stayed in the low spots. */
function steelMaps(q: number): Maps {
  const N = q >= 2 ? 512 : 256, H = new Float32Array(N * N), S = new Float32Array(N * N), r = rng(41), n1 = noise(6, 1), n2 = noise(15, 2), n3 = noise(37, 3), n4 = noise(120, 4), px = new Uint8Array(N * N * 4), rp = new Uint8Array(N * N * 4);
  for (let k = 0; k < (q ? 260 : 60); k++) { const a = (r() < 0.6 ? 0.25 : 1.9) + (r() - 0.5) * 1.1, L = (0.03 + r() * r() * 0.34) * N, d = 0.25 + r() * 0.75, x0 = r() * N, y0 = r() * N, bow = (r() - 0.5) * 0.004; for (let s = 0; s < L; s++) { const x = (x0 + Math.cos(a + bow * s) * s + N * 4) % N | 0, y = (y0 + Math.sin(a + bow * s) * s + N * 4) % N | 0, f = d * Math.sin(Math.PI * s / L); S[y * N + x] = Math.max(S[y * N + x], f); } }
  for (let k = 0; k < 46; k++) { const x0 = r() * N, y0 = r() * N, R = (0.006 + r() * 0.016) * N, d = 0.3 + r() * 0.7; for (let y = -R | 0; y <= R; y++) for (let x = -R | 0; x <= R; x++) { const e = 1 - (x * x + y * y) / (R * R); if (e > 0) H[((y0 + y + N) % N | 0) * N + ((x0 + x + N) % N | 0)] -= e * e * d * 0.9; } } // dings
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N, k = j * N + i, a = n1(u, v), b = n2(u, v), c = n3(u, v), f = n4(u, v), grime = clamp((0.6 - b * 0.4 - c * 0.35 - f * 0.25) * 1.9) * (0.25 + 0.75 * (1 - a)), pit = f > 0.9 && c > 0.55 ? 1 : 0, sc = S[k];
    H[k] += b * 1.5 + c * 0.5 + f * 0.05 - sc * 0.28 - pit * 0.3; const t = (0.9 + 0.1 * (c - 0.5) + 0.1 * (a - 0.5) + 0.1 * sc - 0.3 * grime - 0.25 * pit) * 255, o = k * 4;
    px[o] = clamp(t, 0, 255); px[o + 1] = clamp(t * (1 - 0.1 * grime), 0, 255); px[o + 2] = clamp(t * (0.99 - 0.28 * grime), 0, 255); px[o + 3] = 255; rp[o] = 0; rp[o + 1] = clamp(0.2 + 0.12 * a + 0.08 * c + 0.05 * f + 0.2 * sc + 0.22 * grime + 0.2 * pit) * 255; rp[o + 2] = 255 * clamp(1 - 0.12 * grime - 0.2 * pit); rp[o + 3] = 255;
  }
  return { map: tex(px, N, N, true), ...(q >= 1 ? { roughnessMap: tex(rp, N, N, false) } : {}), ...(q >= 2 ? { normalMap: normalTex(H, N, N, 0.42) } : {}) };
}
/** Coarse weave with creases: cloth, and by its colour leather and wood too. */
function softMaps(q: number): Maps {
  const N = 128, H = new Float32Array(N * N), px = new Uint8Array(N * N * 4), n1 = noise(5, 11), n2 = noise(23, 12), n3 = noise(64, 13);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = i / N, v = j / N, k = j * N + i, w = ((i >> 1) + (j >> 1)) % 2, a = n1(u, v), b = n2(u, v), c = n3(u, v), t = clamp(0.66 + 0.1 * w + 0.22 * a + 0.12 * b + 0.12 * c - 0.1) * 255; px.set([t, t, t, 255], k * 4); H[k] = w * 0.35 + b * 1.6 + c * 0.7; }
  return { map: tex(px, N, N, true), ...(q >= 2 ? { normalMap: normalTex(H, N, N, 0.5) } : {}) };
}
/** Riveted mail: rows of rings, every other row leaning the other way. One tile = 6 x 6 rings. */
function mailMaps(q: number): Maps {
  const N = 192, n = 6, H = new Float32Array(N * N), px = new Uint8Array(N * N * 4), c = N / n;
  for (let j = 0; j < n * 2; j++) for (let i = 0; i < n; i++) { const cx = (i + (j % 2) / 2) * c, cy = j * c / 2, tilt = j % 2 ? 0.35 : -0.35, R = c * 0.4, W = c * 0.125; for (let y = -c; y < c; y++) for (let x = -c * 0.7; x < c * 0.7; x++) { const d = Math.abs(Math.hypot(x, y * 1.05) - R); if (d < W) { const h = Math.sqrt(1 - (d / W) ** 2) * 0.5 + 0.55 + tilt * y / c, k = (((cy + y + N * 2) | 0) % N) * N + (((cx + x + N * 2) | 0) % N); H[k] = Math.max(H[k], h); } } }
  for (let k = 0; k < N * N; k++) { const t = clamp(0.1 + H[k] * 0.95) * 235; px.set([t, t * 0.98, t * 0.94, 255], k * 4); }
  return { map: tex(px, N, N, true), ...(q >= 2 ? { normalMap: normalTex(H, N, N, 3.2) } : {}) };
}
/** The shield's face: weathered blue with the pale stripe, scuffed to the gesso and the wood along the rim and where blows landed. */
function paintMaps(q: number): Maps {
  const W = 256, HH = 384, H = new Float32Array(W * HH), px = new Uint8Array(W * HH * 4), n1 = noise(5, 31), n2 = noise(17, 32), n3 = noise(71, 33), n4 = noise(128, 34), r = rng(77), S = new Float32Array(W * HH);
  for (let k = 0; k < 34; k++) { const a = (r() < 0.5 ? 0.9 : -0.8) + (r() - 0.5) * 0.9, L = (0.03 + r() * r() * 0.32) * W, w = r() < 0.18 ? 2 : 1, x0 = r() * W, y0 = r() * HH; for (let s = 0; s < L; s++) for (let e = 0; e < w; e++) { const x = x0 + Math.cos(a) * s + e | 0, y = y0 + Math.sin(a) * s | 0; if (x >= 0 && y >= 0 && x < W && y < HH) S[y * W + x] = Math.max(S[y * W + x], 0.45 + 0.55 * Math.sin(Math.PI * s / L)); } }
  for (let j = 0; j < HH; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / HH, k = j * W + i, a = n1(u, v), b = n2(u, v), c = n3(u, v), f = n4(u, v), s = Math.abs(u - 0.5) + (b - 0.5) * 0.004, stripe = 1 - sst(0.094, 0.104, s), edge = 1 - 4 * (0.5 - Math.abs(u - 0.5)) , wear = clamp((b * 0.55 + c * 0.45 + 0.17 * sst(0.55, 1, edge) + 0.1 * sst(0.85, 1, 1 - v) - 0.8) * 8), chip = Math.max(wear * (0.4 + 0.6 * c), S[k] * 0.55);
    const g = 0.78 + 0.34 * a + 0.16 * (c - 0.5) + 0.1 * (f - 0.5), col: V3 = [mix(54, 192, stripe) * g, mix(67, 180, stripe) * g, mix(85, 157, stripe) * g], raw: V3 = f > 0.42 ? [156, 146, 124] : [98, 74, 48], line = 0.35 * (sst(0.09, 0.098, s) - sst(0.1, 0.108, s));
    for (let e = 0; e < 3; e++) px[k * 4 + e] = clamp(mix(col[e] * (1 - line), raw[e] * (0.75 + 0.4 * c), chip) * (1 - 0.3 * clamp((0.45 - a) * 2)), 0, 255); px[k * 4 + 3] = 255; H[k] = b * 1.2 + c * 0.6 - chip * 0.9 + stripe * 0.4;
  }
  const o: Maps = { map: tex(px, W, HH, true), ...(q >= 2 ? { normalMap: normalTex(H, W, HH, 0.5) } : {}) }; for (const t of [o.map, o.normalMap]) if (t) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return o;
}
const MATS = new Map<number, THREE.Material[]>();
/** The four surfaces, shared by every knight, sword and shield (one set per quality). */
export function knightMats(): THREE.Material[] {
  const q = matQuality(), had = MATS.get(q); if (had) return had;
  const maps = [steelMaps(q), softMaps(q), mailMaps(q), paintMaps(q)], names = ['steel', 'soft', 'mail', 'paint'], out = maps.map((mp, i) => {
    const metal = i === STEEL || i === MAIL, m: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial = q <= 0 ? new THREE.MeshLambertMaterial({ map: mp.map, vertexColors: true, side: THREE.DoubleSide })
      : new THREE.MeshStandardMaterial({ map: mp.map, normalMap: mp.normalMap ?? null, roughnessMap: mp.roughnessMap ?? null, metalnessMap: mp.roughnessMap ?? null, vertexColors: true, metalness: [0.96, 0, 0.8, 0][i], roughness: [1, 0.88, 0.5, 0.62][i], side: THREE.DoubleSide });
    m.onBeforeCompile = (sh) => {
      let f = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n  if (!gl_FrontFacing) diffuseColor.rgb *= 0.16; // the unlit inside of a plate');
      // t214: weak devices have no environment light, so steel gets the sky, a dark horizon and the ground painted by its reflection vector (it still follows the scene's lights, day or night)
      if (q <= 0 && metal) f = f.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
  { vec3 kR = reflect(-normalize(vViewPosition), normal), kU = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float kY = dot(kR, kU), kF = pow(1.0 - max(0.0, dot(normal, normalize(vViewPosition))), 3.0);
    float kS = 0.0;
    #if NUM_DIR_LIGHTS > 0
    float kG = max(0.0, dot(kR, directionalLights[0].direction)); kS = pow(kG, 5.0) * 0.4 + pow(kG, 40.0) * 2.2;
    #endif
    diffuseColor.rgb *= vec3(0.92, 0.98, 1.09) * (${i === STEEL ? '0.36 + 0.2 * smoothstep(-0.95, -0.2, kY) - 0.14 * smoothstep(0.3, 0.0, abs(kY - 0.03)) + 0.42 * smoothstep(0.12, 0.6, kY) + 0.3 * smoothstep(0.8, 0.97, kY) + 0.35 * kF + kS' : '0.55 + 0.5 * smoothstep(0.0, 0.8, kY) + 0.3 * kS'}); }`);
      sh.fragmentShader = f;
    };
    m.customProgramCacheKey = () => `knight${q <= 0 ? (metal ? 'L' + i : 'l') : 's'}`; m.name = 'knight_' + names[i]; return m as THREE.Material;
  });
  MATS.set(q, out); return out;
}
const lin = (h: number) => { const c = new THREE.Color(h); return [c.r, c.g, c.b] as V3; };
/** Steel as reflectance (linear), slightly warm like the painting; the rest as colours. */
const C = { steel: [0.52, 0.462, 0.385] as V3, blade: [0.62, 0.61, 0.59] as V3, rim: [0.54, 0.485, 0.4] as V3, dark: [0.1, 0.09, 0.08] as V3, mail: [0.13, 0.115, 0.098] as V3, leather: lin(0x4a2f1e), belt: lin(0x4d3222), blue: lin(0x3b4555), hose: lin(0x3a2f26), wood: lin(0x94734c), skin: lin(0x9c6a48), sole: lin(0x33261c), white: [1, 1, 1] as V3, iron: [0.3, 0.28, 0.25] as V3, gold: [0.68, 0.47, 0.16] as V3 };

// ---------------------------------------------------------------------------------------------- the forge
type S2 = (u: number, v: number) => V3;
/** A rim in (outward, normal) steps from the plate's edge: [o, n, shade, normal o, normal n]. */
type Prof = [number, number, number, number, number][];
const cut = (t: number): Prof => [[0, 0, 1.3, 0.15, 1], [0.7 * t, -0.4 * t, 1.45, 0.75, 0.65], [0.7 * t, -1.5 * t, 0.35, 1, -0.2]];
const roll = (h: number): Prof => [[-1.5 * h, -0.1 * h, 0.5, -0.7, 0.7], [-0.15 * h, h, 1.12, -0.1, 1], [1.2 * h, 0.05 * h, 0.95, 1, 0.25], [0.5 * h, -1.8 * h, 0.3, 0.5, -0.8]];
const band = (w: number, h: number): Prof => [[-w, -0.2 * h, 0.5, -0.8, 0.6], [-w + 0.3 * h, h, 1.25, -0.3, 1], [0.35 * w, 0.8 * h, 1.2, 0.6, 0.8], [0.45 * w, -2.6 * h, 0.6, 1, -0.3], [-0.6 * w, -3 * h, 0.4, -0.1, -1]];
interface PO { m?: Mt; c?: V3; /** second colour and where */ c2?: V3; mixC?: (u: number, v: number) => number; closed?: boolean; /** rim profile and the sides it runs along: t(op, v = 0), b(ottom), l(eft, u = 0), r(ight), a(ll round) */ rim?: Prof; on?: string; shade?: (u: number, v: number) => number; /** how dark the top is, under the plate above it */ under?: number; mid?: V3; uv?: S2; /** keep the rim on the far model */ far?: boolean; /** cells as given on the far model too */ exact?: boolean }
class Forge {
  private d = [0, 1, 2, 3].map(() => ({ p: [] as number[], n: [] as number[], t: [] as number[], c: [] as number[], si: [] as number[], sw: [] as number[], ix: [] as number[] }));
  side = 1; private b0 = 0; private b1 = 0; private w: ((p: V3) => number) | null = null; private r = rng(5);
  constructor(readonly lo: boolean) {}
  /** Following parts ride on bone a; or on a and b, w(p) = share of b. Paired bones follow `side`. */
  on(a: number, b = a, w: ((p: V3) => number) | null = null) { const s = (k: number) => (this.side < 0 && k >= 4 && k < 26 ? k + 1 : k); this.b0 = s(a); this.b1 = s(b); this.w = w; return this; }
  private vert(m: Mt, p: V3, n: V3, u: number, v: number, c: V3, sh: number) {
    const d = this.d[m], w = this.w ? clamp(this.w(p)) : 0, k = this.side; d.p.push(p[0], p[1], p[2] * k); d.n.push(n[0], n[1], n[2] * k); d.t.push(u, v); d.c.push(c[0] * sh, c[1] * sh, c[2] * sh); d.si.push(this.b0, this.b1, 0, 0); d.sw.push(1 - w, w, 0, 0); return d.p.length / 3 - 1;
  }
  private quad(m: Mt, a: number, b: number, c: number, e: number, flip: boolean) { const f = flip !== this.side < 0, ix = this.d[m].ix; if (f) ix.push(a, c, b, b, c, e); else ix.push(a, b, c, b, e, c); }
  /** A sheet S(u, v), u across and v down, `nu` x `vs` cells (or the stops themselves), with its rims. */
  plate(S: S2, nu: number | number[], vs: number | number[], o: PO = {}) {
    if (this.lo && !o.exact && typeof nu === 'number') nu = Math.max(o.closed ? 5 : 3, Math.round(nu * 0.42)); if (this.lo && !o.exact) { if (typeof vs === 'number') vs = Math.max(1, Math.round(vs * 0.5)); else if (vs.length > 4) vs = vs.filter((_, i) => i % 2 === 0 || i === (vs as number[]).length - 1); }
    const U = typeof nu === 'number' ? Array.from({ length: nu + 1 }, (_, i) => i / (nu as number)) : nu, V = typeof vs === 'number' ? Array.from({ length: vs + 1 }, (_, i) => i / (vs as number)) : vs, nc = U.length, nr = V.length, m = o.m ?? STEEL, P = V.map((v) => U.map((u) => S(u, v)));
    // smooth normals over the sheet, welded across the seam and the poles
    const id = new Map<string, number>(), key = P.map((r) => r.map((p) => { const k = p.map((x) => Math.round(x * 5000)).join(); let i = id.get(k); if (i === undefined) id.set(k, i = id.size); return i; })), acc: V3[] = Array.from({ length: id.size }, () => [0, 0, 0] as V3); let mid = o.mid ?? null; if (!mid) { mid = [0, 0, 0]; for (const r of P) for (const p of r) mid = add(mid, p, 1 / (nr * nc)); }
    let out = 0; for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) { const a = P[r][c], b = P[r][c + 1], d = P[r + 1][c], e = P[r + 1][c + 1], n = cross(sub(e, a), sub(d, b)); for (const k of [key[r][c], key[r][c + 1], key[r + 1][c], key[r + 1][c + 1]]) acc[k] = add(acc[k], n); out += dot(n, sub(add(a, e, 1), [mid[0] * 2, mid[1] * 2, mid[2] * 2])); }
    const sg = out < 0 ? -1 : 1, N = key.map((r) => r.map((k) => { const n = norm(acc[k]); return [n[0] * sg, n[1] * sg, n[2] * sg] as V3; }));
    const mr = nr >> 1, mc = nc >> 1, du = [0], dv = [0]; for (let c = 1; c < nc; c++) du.push(du[c - 1] + len(sub(P[mr][c], P[mr][c - 1]))); for (let r = 1; r < nr; r++) dv.push(dv[r - 1] + len(sub(P[r][mc], P[r - 1][mc])));
    const tl = TILE[m], ou = this.r(), ov = this.r(), tone = 0.94 + this.r() * 0.12, col = o.c ?? C.steel, at = V.map((v, r) => U.map((u, c) => { const sh = (o.shade?.(u, v) ?? 1) * tone * (o.under ? mix(1 - o.under, 1, sst(0, 0.45, v)) : 1), t = o.uv ? o.uv(u, v) : null, k = o.mixC?.(u, v) ?? 0, cc: V3 = k && o.c2 ? [mix(col[0], o.c2[0], k), mix(col[1], o.c2[1], k), mix(col[2], o.c2[2], k)] : col; return this.vert(m, P[r][c], N[r][c], t ? t[0] : ou + du[c] / tl, t ? t[1] : ov + dv[r] / tl, cc, sh); }));
    for (let r = 0; r < nr - 1; r++) for (let c = 0; c < nc - 1; c++) this.quad(m, at[r][c], at[r][c + 1], at[r + 1][c], at[r + 1][c + 1], sg < 0);
    if (!o.rim || (this.lo && !o.far)) return this;
    const pf = o.rim, on = o.on ?? 'b', row = (r: number, q: number) => U.map((_, c) => [P[r][c], N[r][c], sub(P[r][c], P[q][c])] as [V3, V3, V3]), side = (c: number, q: number) => V.map((_, r) => [P[r][c], N[r][c], sub(P[r][c], P[r][q])] as [V3, V3, V3]);
    if (on === 'a') { const t = row(0, 1), b = row(nr - 1, nr - 2).reverse(), l = side(0, 1).reverse(), rr = side(nc - 1, nc - 2), loop: [V3, V3, V3][] = []; for (const s of [t, rr, b, l]) for (const [i, x] of s.entries()) { const last = loop[loop.length - 1]; if (i === 0 && last) last[2] = add(norm(last[2]), norm(x[2])); else loop.push([x[0], x[1], x[2]]); } const z = loop.pop()!; loop[0][2] = add(norm(loop[0][2]), norm(z[2])); loop.push(loop[0]); this.strip(m, loop, pf, col, tone, true); }
    else for (const s of on) this.strip(m, s === 't' ? row(0, 1) : s === 'b' ? row(nr - 1, nr - 2) : s === 'l' ? side(0, 1) : side(nc - 1, nc - 2), pf, col, tone, !!o.closed);
    return this;
  }
  /** Sweep a rim profile along points with their normal and outward direction. */
  strip(m: Mt, L: [V3, V3, V3][], pf: Prof, col: V3, tone: number, closed: boolean) {
    const n = L.length, tl = TILE[m]; let s = this.r(); const rows: number[][] = []; let sum = 0; const pts: V3[][] = [];
    for (let i = 0; i < n; i++) {
      const [p, N, o0] = L[i], a = L[closed ? (i + n - 2) % (n - 1) : Math.max(0, i - 1)][0], b = L[closed ? (i + 1) % (n - 1) : Math.min(n - 1, i + 1)][0], T = norm(sub(b, a)); let O = add(o0, N, -dot(o0, N)); const sq = add(O, T, -dot(O, T)); if (len(sq) > 1e-6) O = sq; O = norm(O); if (i) s += len(sub(p, L[i - 1][0])) / tl;
      const q = pf.map(([a2, b2]) => add(add(p, O, a2), N, b2)); pts.push(q); rows.push(q.map((x, k) => this.vert(m, x, norm(add([O[0] * pf[k][3], O[1] * pf[k][3], O[2] * pf[k][3]], N, pf[k][4])), s, k * 0.02, col, pf[k][2] * tone)));
      if (i) for (let k = 0; k < pf.length - 1; k++) { const w = cross(sub(pts[i][k + 1], pts[i - 1][k]), sub(pts[i][k], pts[i - 1][k + 1])), e = add([O[0] * -(pf[k + 1][1] - pf[k][1]), O[1] * -(pf[k + 1][1] - pf[k][1]), O[2] * -(pf[k + 1][1] - pf[k][1])], N, pf[k + 1][0] - pf[k][0]); sum += dot(w, e); }
    }
    for (let i = 1; i < n; i++) for (let k = 0; k < pf.length - 1; k++) this.quad(m, rows[i - 1][k], rows[i - 1][k + 1], rows[i][k], rows[i][k + 1], sum < 0);
  }
  /** A bowl (polar cap) about `axis`: radii along the axis, along `fwd` and across; opening angle by azimuth. */
  bowl(c: V3, axis: V3, fwd: V3, R: V3, open: number | ((a: number) => number), nu: number, vs: number | number[], o: PO & { from?: number; bump?: (a: number, t: number) => number } = {}) {
    const A = norm(axis), F = norm(add(fwd, A, -dot(fwd, A))), Z = cross(A, F), sd = c[0] * 9 + c[1] * 5;
    return this.plate((u, v) => { const a = u * Math.PI * 2, mx = (typeof open === 'number' ? open : open(a)) * rad, f = (o.from ?? 0) * rad, t = f + (mx - f) * v, k = 1 + (o.bump?.(a, t) ?? 0), s = Math.sin(t) * k; return add(add(add(c, A, Math.cos(t) * R[0] * k), F, s * Math.cos(a) * R[1]), Z, s * Math.sin(a) * R[2]); }, nu, vs, { ...o, closed: true, mid: o.mid ?? add(c, A, -0.02), uv: (u, v) => { const mx = typeof open === 'number' ? open : open(u * Math.PI * 2), r = mix(o.from ?? 0, mx, v) * rad * R[1] / TILE[0]; return [sd + Math.cos(u * Math.PI * 2) * r, sd * 7 + Math.sin(u * Math.PI * 2) * r, 0]; } });
  }
  /** Round bar through points. */
  tube(pts: V3[], r: number[], seg: number, o: PO = {}, flat = 1, up: V3 = [0, 1, 0]) {
    const n = pts.length, T = pts.map((_, i) => norm(sub(pts[Math.min(n - 1, i + 1)], pts[Math.max(0, i - 1)]))); let U = up; const F = T.map((t) => { U = norm(add(U, t, -dot(U, t))); return [U, cross(t, U)] as const; });
    const stops = [0, ...pts.map((_, i) => i / (n - 1)), 1].map((x, i, a) => (i === 0 ? -1e-4 : i === a.length - 1 ? 1 + 1e-4 : x)), S: S2 = (u, v) => { const end = v < 0 || v > 1, i = Math.round(clamp(v) * (n - 1)), a = u * Math.PI * 2, k = end ? 0 : r[i]; return add(add(pts[i], F[i][0], Math.cos(a) * k), F[i][1], Math.sin(a) * k * flat); };
    if (this.lo) return this.plate(S, Math.max(4, Math.round(seg * 0.6)), stops.filter((_, i) => i < 2 || i > stops.length - 3 || i % 2 === 0), { ...o, rim: undefined, closed: true, exact: true });
    return this.plate(S, seg, stops, { ...o, closed: true });
  }
  rivet(p: V3, n: V3, r = 0.0045, c: V3 = C.steel) { if (this.lo) return this; n = norm(n); const a = norm(cross(n, Math.abs(n[1]) > 0.8 ? [1, 0, 0] : [0, 1, 0])), b = cross(n, a), q: number[] = [], t = this.vert(STEEL, add(p, n, r * 0.7), n, 0, 0, c, 1.5); for (let i = 0; i <= 5; i++) { const g = i / 5 * Math.PI * 2, d = add([a[0] * Math.cos(g), a[1] * Math.cos(g), a[2] * Math.cos(g)], b, Math.sin(g)); q.push(this.vert(STEEL, add(p, d, r), norm(add(d, n, 0.5)), g, 0, c, 0.8)); } const ix = this.d[STEEL].ix; for (let i = 0; i < 5; i++) if (this.side > 0) ix.push(t, q[i], q[i + 1]); else ix.push(t, q[i + 1], q[i]); return this; }
  geometry(skin: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute, all = { p: [] as number[], n: [] as number[], t: [] as number[], c: [] as number[], si: [] as number[], sw: [] as number[], ix: [] as number[] }; let base = 0;
    this.d.forEach((d, m) => { if (!d.ix.length) return; g.addGroup(all.ix.length, d.ix.length, m); for (const i of d.ix) all.ix.push(i + base); for (const k of ['p', 'n', 't', 'c', 'si', 'sw'] as const) for (const x of d[k]) all[k].push(x); base += d.p.length / 3; });
    g.setAttribute('position', new F(all.p, 3)); g.setAttribute('normal', new F(all.n, 3)); g.setAttribute('uv', new F(all.t, 2)); g.setAttribute('color', new F(all.c, 3)); g.setIndex(all.ix);
    if (skin) { g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(all.si, 4)); g.setAttribute('skinWeight', new F(all.sw, 4)); }
    g.computeBoundingBox(); g.computeBoundingSphere(); g.userData.tris = all.ix.length / 3; return g;
  }
}
/** Piecewise-linear table lookup by its first column. */
const tab = (T: number[][], y: number) => { let i = 0; while (i < T.length - 2 && y > T[i + 1][0]) i++; const a = T[i], b = T[i + 1], f = clamp((y - a[0]) / (b[0] - a[0])); return a.map((x, k) => mix(x, b[k], f)); };
/** Limb section: rows [y, rx, rz, cx, cz] from top to bottom, smooth; angles in degrees, 0 = front, 90 = outside. */
const limb = (R: number[][], a0 = 0, a1 = 360, mod?: (a: number, v: number) => number): S2 => (u, v) => { const n = R.length - 1, x = Math.min(0.99999, v) * n, i = x | 0, f = x - i, g = (k: number) => { const p = R[Math.max(0, i - 1)][k] ?? 0, q = R[i][k] ?? 0, r = R[i + 1][k] ?? 0, s = R[Math.min(n, i + 2)][k] ?? 0; return q + 0.5 * f * (r - p + f * (2 * p - 5 * q + 4 * r - s + f * (3 * (q - r) + s - p))); }, a = (a0 + (a1 - a0) * u) * rad, k = mod?.(a0 + (a1 - a0) * u, v) ?? 0; return [g(3) + Math.cos(a) * (g(1) + k), g(0), g(4) + Math.sin(a) * (g(2) + k)]; };
const wrap = (d: number) => ((d + 540) % 360) - 180;

// ---------------------------------------------------------------------------------------------- body sections
/** y, half depth in front, behind, half width */
const TORSO = [[0.86, 0.15, 0.158, 0.2], [0.94, 0.144, 0.15, 0.194], [1.0, 0.135, 0.136, 0.18], [1.06, 0.126, 0.118, 0.158], [1.1, 0.124, 0.112, 0.15], [1.16, 0.146, 0.12, 0.161], [1.23, 0.166, 0.132, 0.178], [1.31, 0.172, 0.14, 0.19], [1.39, 0.158, 0.138, 0.188], [1.45, 0.128, 0.122, 0.168], [1.5, 0.098, 0.102, 0.13], [1.54, 0.084, 0.09, 0.1]];
const pw = (c: number, e: number) => Math.sign(c) * Math.abs(c) ** e;
const torso = (y: number, deg: number, off = 0): V3 => { const [, f, b, w] = tab(TORSO, y), a = deg * rad, c = Math.cos(a), s = Math.sin(a); return [pw(c, 0.88) * ((c > 0 ? f : b) + off), y, pw(s, 0.88) * (w + off)]; };
const HEAD = [[1.555, 0.092, 0.106, 0.09], [1.6, 0.103, 0.118, 0.103], [1.65, 0.117, 0.133, 0.115], [1.7, 0.125, 0.142, 0.12], [1.75, 0.123, 0.14, 0.117], [1.79, 0.111, 0.129, 0.106], [1.825, 0.09, 0.107, 0.086], [1.85, 0.061, 0.074, 0.058], [1.864, 0.029, 0.036, 0.028], [1.87, 0, 0, 0]];
/** The helmet's skin; drawn a touch small and blown up to the painting's big one, which sits low on the collar. */
const skull = (y: number, deg: number, off = 0): V3 => { const [, f, b, w] = tab(HEAD, y), a = deg * rad, c = Math.cos(a), s = Math.sin(a), k = Math.min(1, (1.87 - y) / 0.02), comb = 0.006 * Math.max(0, 1 - Math.abs(s) * 7) * sst(1.6, 1.7, y); return [-0.004 - 0.022 * sst(1.74, 1.87, y) + c * ((c > 0 ? f : b) + (off + comb) * k) * 1.03, 1.545 + (y - 1.555) * 1.0, s * (w + off * k) * 1.02]; };

function helmet(k: Forge) {
  k.side = 1; k.on(B.head); const ys = [1.87, 1.864, 1.85, 1.825, 1.79, 1.75, 1.7, 1.65, 1.6, 1.558], span = 1.87 - 1.558;
  k.plate((u, v) => skull(1.87 - v * span, u * 360), 20, ys.map((y) => (1.87 - y) / span), { closed: true, rim: roll(0.0045), on: 'b', uv: (u, v) => { const r = 0.6 * v; return [Math.cos(u * Math.PI * 2) * r, Math.sin(u * Math.PI * 2) * r, 0]; }, shade: (u, v) => (Math.abs(wrap(u * 360)) < 75 && v > 0.5 ? 0.16 : 1) * mix(1, 0.72, sst(0.6, 1, v)) });
  // the man inside: skin in the sight, dark eyes
  k.plate((u, v) => skull(mix(1.722, 1.672, v), mix(-66, 66, u), 0.0022), k.lo ? 4 : 14, 2, { m: SOFT, c: C.skin, c2: lin(0x120c0a), mixC: (u) => { const z = Math.abs(u - 0.5); return z > 0.08 && z < 0.19 ? 0.8 : z > 0.4 ? 0.9 : 0; }, shade: (_, v) => mix(0.6, 1.25, v) });
  // visor: a brow band, two cheeks that carry the hinges, and the ribbed beak below the sight
  const prow = (y: number, d: number, off: number): V3 => { const p = skull(y, d, off), t = Math.abs(d), b = mix(0.62, 1, sst(1.555, 1.6, y)) * (1 - sst(1.63, 1.735, y) * 0.62); p[0] += 0.046 * b * Math.max(0, 1 - t / 66) ** 1.1; return p; };
  k.plate((u, v) => prow(mix(1.752, 1.704, v), mix(-104, 104, u), 0.0075 + 0.011 * sst(0.25, 0.95, v) * (1 - sst(60, 100, Math.abs(mix(-104, 104, u))))), 18, [0, 0.4, 0.85, 1], { rim: roll(0.0035), on: 'tb', far: true });
  for (const s of [1, -1]) { k.side = s; k.on(B.head); k.plate((u, v) => prow(mix(1.71, 1.67, v), mix(63, 104, u), 0.0085), 5, 1, { rim: cut(0.003), on: 'l' }); k.bowl([-0.018, 1.688, 0.128], [0, 0, 1], [1, 0, 0], [0.007, 0.0165, 0.0165], 90, 10, 2, { c: C.rim, rim: cut(0.002) }); k.rivet([-0.018, 1.688, 0.1355], [0, 0, 1], 0.006, C.blade); }
  // the breaths: narrow slots side by side across the beak
  k.side = 1; k.on(B.head); const slot = (d: number) => (Math.abs(d) < 57 ? sst(-0.4, 0.45, -Math.cos(d / 12.667 * Math.PI * 2)) : 0), cols = k.lo ? 9 : [-104, -88, -72, ...Array.from({ length: 28 }, (_, i) => -57 + i * 4.222), 72, 88, 104].map((d) => (d + 104) / 208);
  k.plate((u, v) => { const d = mix(-104, 104, u), w = sst(0.16, 0.26, v) * (1 - sst(0.62, 0.72, v)); return prow(mix(1.676, 1.553, v), d, 0.0085 - (k.lo ? 0 : 0.0045 * slot(d) * w) + 0.004 * sst(0.8, 1, v)); }, cols, k.lo ? 3 : [0, 0.17, 0.25, 0.63, 0.71, 1],
    { rim: roll(0.0042), on: 'b', far: true, shade: (u, v) => { const w = sst(0.17, 0.24, v) * (1 - sst(0.63, 0.7, v)); return (k.lo ? 1 - 0.3 * w : 1 - 0.86 * w * slot(mix(-104, 104, u))) * mix(1.15, 1, sst(0, 0.1, v)); } });
  if (!k.lo) k.plate((u, v) => prow(mix(1.6815, 1.6725, v), mix(-100, 100, u), 0.0115), 18, 1, { rim: roll(0.003), on: 'tb' });
  if (!k.lo) for (const d of [-92, -70, -44, -16, 16, 44, 70, 92]) { const p = prow(1.7385, d, 0.0095), q = prow(1.7385, d, 0.05); k.rivet(p, sub(q, p), 0.0042); }
  // mail aventail from under the helmet down over the collar
  k.on(B.head, B.chest, (p) => sst(1.57, 1.48, p[1]));
  k.plate(limb([[1.6, 0.088, 0.088], [1.555, 0.098, 0.1], [1.515, 0.112, 0.128], [1.48, 0.13, 0.168, 0.002], [1.44, 0.148, 0.2, 0.002]]), 16, k.lo ? 2 : 4, { m: MAIL, c: C.mail, closed: true, shade: (_, v) => mix(0.3, 0.8, sst(0.1, 0.6, v)) });
}
function trunk(k: Forge) {
  k.side = 1; k.on(B.chest);
  // breastplate: globose, keeled, low at the throat, cut round for the arms; backplate; both with rolled borders
  const neck = (d: number) => { const t = Math.abs(d); return 1.438 + 0.066 * (Math.min(t, 62) / 62) ** 1.7 - 0.2 * sst(64, 94, t); }, keel = (d: number, y: number) => 0.01 * Math.max(0, 1 - Math.abs(d) / 20) * sst(1.09, 1.18, y) * (1 - sst(1.36, 1.44, y));
  k.plate((u, v) => { const d = mix(-96, 96, u), y = mix(neck(d), 1.092, v); return torso(y, d, 0.012 + keel(d, y)); }, k.lo ? 9 : 22, [0, 0.1, 0.3, 0.52, 0.76, 1], { rim: roll(0.0062), on: 'a', shade: (u, v) => mix(1, 0.72, sst(0.72, 1, v)) * mix(0.62, 1, sst(0, 0.12, Math.min(u, 1 - u))) });
  k.plate((u, v) => { const d = mix(84, 276, u), t = Math.abs(wrap(d - 180)), y = mix(t < 50 ? 1.5 : 1.5 - 0.2 * sst(56, 92, t), 1.092, v); return torso(y, d, 0.008 + 0.006 * Math.max(0, 1 - t / 14)); }, k.lo ? 7 : 16, [0, 0.15, 0.4, 0.7, 1], { rim: cut(0.0055), on: 'a', shade: (_, v) => mix(1, 0.7, sst(0.7, 1, v)) });
  k.plate((u, v) => torso(mix(1.5, 1.08, v), u * 360, -0.004), 12, 3, { m: MAIL, c: C.mail, closed: true, shade: () => 0.5 });
  for (const s of [1, -1]) { k.side = s; k.on(B.chest); if (!k.lo) for (const y of [1.17, 1.26]) { k.plate((u, v) => { const p = torso(y + (v - 0.5) * 0.024, mix(72, 118, u), 0.021); return p; }, 5, 1, { m: SOFT, c: C.leather }); const b = torso(y, 88, 0.024); k.plate((u, v) => [b[0] + mix(-0.013, 0.013, u), b[1] + mix(0.015, -0.015, v), b[2]], 1, 1, { c: C.rim, rim: roll(0.0026), on: 'a', mid: [0, y, 0], shade: () => 0.4 }); }
    for (const [d, y] of [[60, 1.44], [68, 1.38], [80, 1.31]] as const) { const p = torso(y, d, 0.0125), q = torso(y, d, 0.05); k.rivet(p, sub(q, p), 0.005); } }
  // belt
  k.side = 1; k.on(B.belly); const bl = (y: number, d: number, off: number): V3 => { const p = torso(1.09, d, off); p[1] = y + 0.008 * Math.cos(d * rad) * -1; return p; };
  k.plate((u, v) => bl(mix(1.107, 1.071, v), u * 360, 0.021 + 0.003 * Math.sin(v * Math.PI)), 22, 2, { m: SOFT, c: C.belt, closed: true, rim: cut(0.003), on: 'tb', shade: (_, v) => 0.72 + 0.5 * Math.sin(v * Math.PI) });
  if (!k.lo) { const x = torso(1.09, 0, 0.0295)[0]; k.tube(Array.from({ length: 13 }, (_, i): V3 => [x + 0.002, 1.081 + Math.sin(i / 6 * Math.PI) * 0.025, Math.cos(i / 6 * Math.PI) * 0.025]), Array(13).fill(0.0048), 5, { c: C.rim }, 1, [1, 0, 0]); k.tube([[x + 0.007, 1.081, -0.024], [x + 0.008, 1.081, 0.022]], [0.003, 0.003], 5, { c: C.rim }, 1, [1, 0, 0]);
    k.tube([[x - 0.003, 1.066, 0.05], [x + 0.004, 1.04, 0.058], [x + 0.008, 0.99, 0.062], [x + 0.012, 0.945, 0.064]], [0.013, 0.013, 0.013, 0.011], 6, { m: SOFT, c: C.belt }, 0.2, [0, 0, 1]); }
  // mail shirt and the blue skirt of the gambeson, open between the plates in front
  k.on(B.pelvis); const cl = k.lo ? 12 : 26;
  for (const s of [1, -1]) { k.side = s; k.on(B.pelvis, B.thigh, (p) => sst(1.0, 0.8, p[1]) * 0.85 * sst(0.0, 0.07, p[2])); k.plate((u, v) => { const d = mix(0, 180, u), y = mix(1.09, 0.815, v), p = torso(Math.max(0.9, y), d, 0.002 - 0.004 * v), g = sst(0.25, 1, v), wv = Math.sin(d * rad * 11 + 0.6) * 0.6 + Math.sin(d * rad * 17 + 2) * 0.4; p[1] = y - 0.012 * Math.cos(d * rad * 2) * v; p[0] += Math.cos(d * rad) * g * (d > 90 ? 0.004 + 0.008 * wv : 0.018 + 0.016 * wv); p[2] += Math.sin(d * rad) * g * (d < 50 ? 0.012 + 0.014 * wv : -0.004 + 0.003 * wv); return p; }, cl / 2, k.lo ? 2 : 4, { m: SOFT, c: C.blue, mid: [0, 0.95, 0], rim: cut(0.005), on: 'b', shade: (u, v) => { const d = mix(0, 180, u); return (0.72 + 0.42 * (Math.sin(d * rad * 11 + 0.6) * 0.6 + Math.sin(d * rad * 17 + 2) * 0.4) * v) * mix(0.55, 1, sst(0.05, 0.4, v)) * mix(1, 0.8, sst(0.85, 1, v)); } });
    k.on(B.pelvis, B.thigh, (p) => sst(0.96, 0.84, p[1])); k.plate(limb([[1.0, 0.1, 0.092, 0, 0.075], [0.92, 0.104, 0.098, 0, 0.09], [0.84, 0.097, 0.09, 0.002, 0.103], [0.765, 0.09, 0.083, 0.004, J.hipZ]]), 10, 3, { m: MAIL, c: C.mail, closed: true, shade: () => 0.6 }); }
}
function skirt(k: Forge) {
  // the skirt's front and back panels swing on their own
  for (const [b, d0, x] of [[B.flapF, 0, 1], [B.flapB, 180, -1]] as const) { if (k.lo && x < 0) continue; k.side = 1; k.on(B.pelvis, b, (p) => sst(1.01, 0.96, p[1])); k.plate((u, v) => { const d = d0 + mix(-30, 30, u) * (1 - 0.1 * v), y = mix(1.05, x > 0 ? 0.82 : 0.8, v), p = torso(Math.max(0.9, y), d, x > 0 ? 0.012 : 0.002), wv = Math.cos(u * Math.PI * 5) * 0.011 * sst(0.15, 0.8, v); return [p[0] + x * (x > 0 ? 0.03 * sst(0, 0.7, v) + wv : 0.006 * v + wv * 0.7 * sst(0.6, 0.9, v)), y - 0.02 * Math.sin(Math.PI * u), p[2]]; }, 14, 4, { m: SOFT, c: C.blue, mid: [0, 0.95, 0], rim: cut(0.005), on: 'blr', shade: (u, v) => mix(0.5, 1.05, sst(0.05, 0.45, v)) * (0.86 + 0.24 * Math.cos(u * Math.PI * 5) * v) }); }
  // faulds: three hoops that open at the front, and the tassets that hang from the last one
  k.side = 1; const L = [[1.074, 1.022, 9, B.belly], [1.034, 0.982, 13, B.pelvis], [0.994, 0.94, 18, B.pelvis]] as const;
  L.forEach(([y0, y1, gap, b], i) => { k.on(b); k.plate((u, v) => { const g = gap + v * 4, d = mix(g, 360 - g, u), y = mix(y0, y1, v); return torso(y, d, 0.017 + i * 0.0035 + v * 0.006 + 0.003 * Math.sin(v * Math.PI)); }, k.lo ? 12 : 20, 2, { rim: cut(0.0045), on: 'blr', under: 0.6 }); if (!k.lo) for (const d of [gap + 9, 66, 294, 351 - gap]) { const p = torso(y1 + 0.013, d, 0.0225 + i * 0.0035), q = torso(y1 + 0.013, d, 0.08); k.rivet(p, sub(q, p), 0.0042); } });
  for (const s of [1, -1]) { k.side = s; k.on(B.tas);
    // front tasset in three lames and a smaller one at the hip
    const pan = (y: number, d: number, off: number): V3 => { const p = torso(Math.max(0.9, y), d, off), f = sst(0.96, 0.8, y); return [p[0] + 0.014 * f, y, p[2] + 0.01 * f]; };
    for (const [i, [y0, y1]] of ([[0.965, 0.905], [0.914, 0.856], [0.866, 0.795]] as const).entries()) k.plate((u, v) => { const d = mix(17 + v * 2 + i * 1.5, 66 - i * 1.5, u), sag = i === 2 ? 0.024 * Math.sin(Math.PI * u) * v : 0; return pan(mix(y0, y1, v) - sag, d, 0.0275 + i * 0.002 + v * 0.007 + 0.004 * Math.sin(Math.PI * v) + 0.004 * Math.sin(Math.PI * u)); }, 6, 2, { rim: i === 2 ? roll(0.004) : cut(0.0045), on: 'blr', under: 0.55, far: i === 2 });
    for (const [i, [y0, y1]] of ([[0.965, 0.905], [0.914, 0.84]] as const).entries()) k.plate((u, v) => pan(mix(y0, y1, v) - (i ? 0.018 * Math.sin(Math.PI * u) * v : 0), mix(71, 121, u), 0.024 + i * 0.002 + v * 0.006 + 0.004 * Math.sin(Math.PI * v)), 5, 2, { rim: i ? roll(0.004) : cut(0.0045), on: 'blr', under: 0.55 });
    if (!k.lo) { for (const [y, d] of [[0.918, 27], [0.918, 62], [0.87, 29], [0.87, 60], [0.918, 78], [0.918, 114]] as const) { const p = pan(y, d, 0.037), q = pan(y, d, 0.1); k.rivet(p, sub(q, p), 0.0042); } } }
  k.side = 1; k.on(B.pelvis); for (const [i, [y0, y1]] of ([[0.95, 0.895], [0.905, 0.84]] as const).entries()) k.plate((u, v) => { const y = mix(y0, y1, v); return torso(y, mix(128, 232, u), 0.024 + i * 0.002 + v * 0.007 + 0.003 * Math.sin(Math.PI * v)); }, 10, 2, { rim: i ? roll(0.004) : cut(0.0045), on: 'blr', under: 0.55 });
}
function limbs(k: Forge) {
  for (const s of [1, -1]) {
    k.side = s; const zs = J.shZ, x0 = J.shX, zl = J.hipZ;
    // ---- arm: mail sleeve, rerebrace lames, couter, vambrace, gauntlet
    k.on(B.arm, B.fore, (p) => sst(J.elY + 0.045, J.elY - 0.045, p[1])); k.plate(limb([[1.5, 0.05, 0.05, x0, zs - 0.03], [1.42, 0.058, 0.057, x0, zs], [1.3, 0.05, 0.049, x0, zs], [1.182, 0.044, 0.043, x0, zs], [1.07, 0.041, 0.04, x0, zs], [0.96, 0.033, 0.033, x0, zs]]), 8, k.lo ? 3 : 6, { m: MAIL, c: C.mail, closed: true, shade: () => 0.62 });
    k.on(B.chest, B.arm, (p) => sst(0.1, 0.2, p[2])); if (!k.lo) k.plate((u, v) => { const a = u * Math.PI * 2, t = v; return [x0 + Math.cos(a) * mix(0.085, 0.062, t), 1.405 + Math.sin(a) * mix(0.085, 0.06, t), mix(0.115, 0.225, t)]; }, 10, 2, { m: MAIL, c: C.mail, closed: true, shade: () => 0.42 });
    k.on(B.arm); for (const [i, [y0, y1, r]] of ([[1.362, 1.306, 0.076], [1.32, 1.279, 0.069], [1.291, 1.252, 0.0635]] as const).entries()) k.plate((u, v) => limb([[y0, r, r, x0, zs], [y1, r + 0.004, r + 0.004, x0, zs]], -150, 210, (a) => 0.004 * Math.max(0, 1 - Math.abs(a - 90) / 60))(u, v), 12, 1, { closed: true, rim: cut(0.0045), under: i ? 0.55 : 0.3 });
    k.plate(limb([[1.275, 0.0575, 0.057, x0, zs], [1.25, 0.0555, 0.055, x0, zs], [1.222, 0.058, 0.057, x0, zs]]), 12, 2, { closed: true, rim: roll(0.0036), under: 0.55 });
    // pauldron: a big dome, its lames, the standing haute-piece by the neck and a rim that covers the armpit in front
    k.on(B.pad); const pc: V3 = [x0 + 0.008, 1.402, zs - 0.004], ax: V3 = [0.02, 0.8, 0.6], open = (a: number) => { const c = Math.cos(a), sn = Math.sin(a); return 84 + 20 * Math.max(0, c) + 12 * Math.max(0, -c) - 14 * Math.max(0, -sn) + 5 * Math.max(0, sn); }; // a: 0 = front, sin > 0 = down the arm
    const R: V3 = [0.128, 0.148, 0.136];
    k.bowl(pc, ax, [1, 0, 0], R, open, 20, [0, 0.2, 0.46, 0.7, 0.76, 0.88, 1], { rim: roll(0.005), far: true, bump: (_, t) => 0.024 * sst(66 * rad, 71 * rad, t), shade: (_, v) => 1 - 0.42 * Math.exp(-(((v - 0.755) / 0.05) ** 2)) - 0.12 * v });
    k.on(B.pad, B.arm, () => 0.5); k.plate((u, v) => limb([[1.385, 0.096, 0.098, x0 + 0.002, zs + 0.004], [1.345, 0.093, 0.094, x0, zs + 0.002], [1.322, 0.093, 0.094, x0, zs + 0.002]], -34, 214, (a) => 0.005 * Math.max(0, 1 - Math.abs(a - 90) / 60))(u, v), 13, [0, 0.5, 1], { rim: cut(0.0048), on: 'blr', under: 0.6 });
    k.on(B.pad); k.plate((u, v) => { const a = mix(212, 318, u) * rad, A = norm(ax), F: V3 = norm(add([1, 0, 0], A, -A[0])), Z = cross(A, F), t = (open(a) - 7) * rad, q = add(add(add(pc, A, Math.cos(t) * R[0] * 1.03), F, Math.sin(t) * Math.cos(a) * R[1] * 1.03), Z, Math.sin(t) * Math.sin(a) * R[2] * 1.03), h = 0.034 * Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.6; return [q[0], q[1] + h * (1 - v), q[2] + 0.01 * (1 - v) * (1 - v)]; }, 8, [0, 0.45, 1], { rim: roll(0.004), on: 't', mid: [x0, 1.45, 0], shade: (_, v) => mix(1.05, 0.6, v) });
    if (!k.lo) for (const a of [-40, 0, 45, 90, 135, 180]) { const t = (open(a * rad) - 9) * rad, A = norm(ax), F: V3 = norm(add([1, 0, 0], A, -A[0])), Z = cross(A, F), d = add(add([A[0] * Math.cos(t), A[1] * Math.cos(t), A[2] * Math.cos(t)], F, Math.sin(t) * Math.cos(a * rad)), Z, Math.sin(t) * Math.sin(a * rad)); if (a > -50) k.rivet([pc[0] + (A[0] * Math.cos(t) * R[0] + F[0] * Math.sin(t) * Math.cos(a * rad) * R[1] + Z[0] * Math.sin(t) * Math.sin(a * rad) * R[2]) * 1.026, pc[1] + (A[1] * Math.cos(t) * R[0] + F[1] * Math.sin(t) * Math.cos(a * rad) * R[1] + Z[1] * Math.sin(t) * Math.sin(a * rad) * R[2]) * 1.026, pc[2] + (A[2] * Math.cos(t) * R[0] + F[2] * Math.sin(t) * Math.cos(a * rad) * R[1] + Z[2] * Math.sin(t) * Math.sin(a * rad) * R[2]) * 1.026], d, 0.0046); }
    // couter: cup over the point of the elbow, a heart-shaped wing outside, a lame above and below, and the strap across the crook
    k.on(B.elb); const ec: V3 = [x0 - 0.004, J.elY, zs + 0.002]; k.bowl(ec, [-0.78, 0.02, 0.62], [0, 1, 0], [0.071, 0.069, 0.065], 93, 14, [0, 0.3, 0.7, 1], { rim: roll(0.0036), far: true, bump: (a, t) => 0.07 * Math.max(0, 1 - Math.abs(Math.cos(a)) * 5) * Math.sin(t) });
    k.bowl([x0 + 0.012, J.elY, zs + 0.054], [0.12, 0, 1], [1, 0, 0], [0.012, 0.062, 0.052], 90, 16, [0, 0.55, 1], { rim: roll(0.0034), bump: (a, t) => (Math.abs(a) > 5.6 || Math.abs(a) < 0.68 ? -0.16 * (1 - Math.min(a, Math.PI * 2 - a) / 0.68) * Math.sin(t) : 0.05 * Math.sin(t)), shade: (_, v) => 0.8 + 0.25 * v });
    if (!k.lo) { k.rivet([x0 + 0.012, J.elY, zs + 0.066], [0, 0, 1], 0.007, C.rim); for (const g of [1, -1]) k.plate(limb([[J.elY + g * 0.062, 0.0545, 0.0545, x0, zs], [J.elY + g * 0.03, 0.0565, 0.0565, x0, zs]], 60, 262), 9, 1, { rim: cut(0.004), on: 'tlr', under: 0 }); k.plate(limb([[J.elY + 0.013, 0.053, 0.052, x0, zs], [J.elY - 0.013, 0.053, 0.052, x0, zs]], -84, 74), 7, 1, { m: SOFT, c: C.leather, rim: cut(0.003), on: 'tb' }); }
    k.on(B.fore); const va = [[1.145, 0.053, 0.052, x0, zs], [1.1, 0.0535, 0.052, x0, zs], [1.03, 0.045, 0.044, x0, zs], [0.955, 0.0375, 0.0365, x0, zs]]; k.plate(limb(va, 0, 360, (a) => 0.003 * Math.max(0, 1 - Math.abs(wrap(a - 90)) / 30)), 12, k.lo ? 2 : 3, { closed: true, rim: roll(0.0036), on: 't', shade: (_, v) => mix(0.95, 0.6, sst(0.6, 1, v)) });
    if (!k.lo) for (const y of [1.11, 1.045]) { const r = tab([[0.955, 0.037], [1.03, 0.0445], [1.1, 0.053], [1.145, 0.053]], y)[1] + 0.0018; k.plate(limb([[y + 0.008, r, r, x0, zs], [y - 0.008, r - 0.0015, r - 0.0015, x0, zs]], 200, 340), 6, 1, { m: SOFT, c: C.leather }); }
    k.plate(limb([[1.035, 0.061, 0.06, x0, zs], [1.005, 0.052, 0.051, x0, zs], [0.965, 0.0415, 0.041, x0, zs], [0.93, 0.0375, 0.038, x0 , zs]], 0, 360, (a, v) => 0.005 * (1 - v) * Math.max(0, 1 - Math.abs(wrap(a - 90)) / 70)), 14, k.lo ? 2 : 3, { closed: true, rim: roll(0.0038), on: 't', far: true, shade: (_, v) => mix(1.02, 0.75, sst(0.75, 1, v)) });
    fist(k, s);
    // ---- leg: hose, cuisse, poleyn, greave, sabaton
    k.on(B.thigh, B.shin, (p) => sst(J.kneeY + 0.05, J.kneeY - 0.05, p[1])); k.plate(limb([[0.86, 0.079, 0.075, 0, zl], [0.68, 0.068, 0.066, 0, zl], [0.5, 0.052, 0.052, -0.004, zl], [0.4, 0.056, 0.05, -0.014, zl], [0.12, 0.034, 0.034, -0.002, zl]]), 8, k.lo ? 4 : 6, { m: SOFT, c: C.hose, closed: true });
    k.on(B.thigh); const ridge = (w: number, h: number) => (a: number) => h * Math.max(0, 1 - Math.abs(wrap(a - 14)) / w); k.plate(limb([[0.862, 0.094, 0.0895, 0.004, zl + 0.002], [0.79, 0.0935, 0.088, 0.005, zl + 0.002], [0.7, 0.085, 0.08, 0.007, zl], [0.6, 0.0725, 0.069, 0.007, zl]], -124, 138, ridge(20, 0.007)), k.lo ? 7 : 14, k.lo ? 2 : 3, { rim: roll(0.0045), on: 'a', shade: (u, v) => mix(0.62, 1, sst(0, 0.3, v)) * mix(0.75, 1, sst(0, 0.16, Math.min(u, 1 - u))) });
    if (!k.lo) for (const y of [0.78, 0.67]) { const r = mix(0.074, 0.085, (y - 0.67) / 0.11); k.plate(limb([[y + 0.011, r, r, 0.003, zl], [y - 0.011, r - 0.002, r - 0.002, 0.003, zl]], 130, 244), 5, 1, { m: SOFT, c: C.leather, rim: cut(0.003), on: 'tb' }); }
    for (const [i, [y0, y1, b, r]] of ([[0.612, 0.566, B.thigh, 0.075], [0.578, 0.535, B.knee, 0.0755], [0.462, 0.42, B.knee, 0.0715]] as const).entries()) { if (k.lo && i === 1) continue; k.on(b); k.plate(limb([[y0, r, r - 0.003, 0.005, zl], [y1, r + 0.003, r, 0.006, zl]], -108, 118, ridge(18, 0.006)), 10, 1, { rim: cut(0.0048), on: 'blr', under: 0.4 }); }
    k.on(B.knee); k.bowl([0.006, J.kneeY, zl + 0.001], [1, 0.06, 0.12], [0, 1, 0], [0.088, 0.066, 0.079], 92, 16, [0, 0.25, 0.6, 1], { rim: roll(0.0042), far: true, bump: (a, t) => 0.075 * Math.max(0, 1 - Math.abs(Math.sin(a)) * 4) * Math.sin(t) });
    k.bowl([-0.004, J.kneeY, zl + 0.069], [0.05, 0, 1], [1, 0, 0], [0.012, 0.058, 0.055], 90, 14, [0, 0.55, 1], { rim: roll(0.0036), bump: (a, t) => (Math.abs(a - Math.PI) < 0.7 ? -0.2 * (1 - Math.abs(a - Math.PI) / 0.7) * Math.sin(t) : 0.04 * Math.sin(t)), shade: (_, v) => 0.8 + 0.25 * v }); k.rivet([-0.004, J.kneeY, zl + 0.081], [0, 0, 1], 0.007, C.rim);
    if (!k.lo) k.plate(limb([[J.kneeY + 0.012, 0.06, 0.06, 0, zl], [J.kneeY - 0.012, 0.06, 0.06, 0, zl]], 105, 262), 6, 1, { m: SOFT, c: C.leather, rim: cut(0.003), on: 'tb' });
    k.on(B.shin); k.plate(limb([[0.448, 0.0665, 0.063, 0.001, zl], [0.4, 0.066, 0.063, -0.004, zl], [0.33, 0.066, 0.061, -0.013, zl + 0.001], [0.25, 0.056, 0.053, -0.011, zl], [0.17, 0.0445, 0.043, -0.005, zl], [0.108, 0.047, 0.045, 0.002, zl]], 0, 360, (a) => 0.006 * Math.max(0, 1 - Math.abs(wrap(a - 6)) / 24) - 0.0022 * Math.max(0, 1 - Math.abs(Math.abs(wrap(a - 6)) - 96) / 8)), k.lo ? 7 : 18, k.lo ? 3 : 5, { closed: true, rim: roll(0.0042), on: 'tb', shade: (u, v) => mix(0.55, 1, sst(0, 0.18, v)) * (1 - 0.45 * Math.max(0, 1 - Math.abs(Math.abs(wrap(u * 360 - 6)) - 96) / 9)) });
    if (!k.lo) for (const y of [0.37, 0.2]) k.plate(limb([[y + 0.009, 0.066, 0.063, -0.012, zl], [y - 0.009, 0.0655, 0.0625, -0.012, zl]].map((r) => (y < 0.3 ? [r[0], 0.0505, 0.048, -0.006, zl] : r)), 70, 200), 6, 1, { m: SOFT, c: C.leather });
    shoe(k);
  }
}
/** The gauntlet closed round a grip that runs along x through the hand bone: back of the hand outside, fingers curled under it, thumb over them. */
function fist(k: Forge, s: number) {
  k.on(B.hand); const g: V3 = [J.shX, J.gripY, J.shZ], P = (x: number, y: number, z: number): V3 => [g[0] + x, g[1] + y, g[2] + z];
  k.plate(limb([[0.945, 0.031, 0.03, g[0] - 0.004, g[2] + 0.004], [0.915, 0.036, 0.028, g[0], g[2] + 0.008], [0.885, 0.044, 0.026, g[0] + 0.001, g[2] + 0.012]]), k.lo ? 8 : 10, k.lo ? 1 : 2, { m: k.lo ? STEEL : MAIL, c: k.lo ? C.iron : C.mail, closed: true, shade: () => 0.6 });
  // two lames over the back of the hand and the knuckle bar
  for (const [i, [y0, y1, z0, z1]] of ([[0.928, 0.892, 0.04, 0.0445], [0.9, 0.862, 0.0415, 0.045]] as const).entries()) k.plate((u, v) => { const x = mix(-1, 1, u) * mix(0.037, 0.047, v + i * 0.4 > 1 ? 1 : v), t = Math.abs(mix(-1, 1, u)) ** 3; return [g[0] + x, mix(y0, y1, v), g[2] + mix(z0, z1, v) - 0.013 * t]; }, 8, 1, { rim: cut(0.0036), on: 'blr', under: 0.35, mid: [g[0], g[1] + 0.03, g[2]] });
  if (k.lo) { k.tube([-30, 40, 110, 180].map((a) => P(0, -Math.sin(a * rad) * 0.028 + 0.002, Math.cos(a * rad) * 0.028 + 0.004)), [0.013, 0.014, 0.014, 0.012], 8, { shade: () => 0.8 }, 3.2, [0, 1, 0]); return; }
  for (let f = 0; f < 4; f++) { const x = 0.0335 - f * 0.0222, an = [-22, 14, 50, 92, 132, 172, 205], R = 0.0285 - (f === 3 ? 0.002 : 0); k.plate((u, v) => { const n = an.length - 1, i = Math.min(n - 1, v * n | 0), a = mix(an[i], an[i + 1], v * n - i) * rad, w = (u - 0.5) * 2, kn = 0.0025 * (Math.abs(((v * 3) % 1) - 0.5) < 0.2 ? 0 : 1), r = R + 0.0105 * Math.sqrt(Math.max(0, 1 - w * w * 0.92)) + kn; return P(x + w * 0.0102, -Math.sin(a) * r + 0.003, Math.cos(a) * r + 0.006); }, s > 0 ? 4 : 2, s > 0 ? [0, 0.2, 0.31, 0.35, 0.63, 0.67, 1] : [0, 0.2, 0.5, 0.75, 1], { mid: P(x, 0.003, 0.006), shade: (u, v) => (Math.min(Math.abs(v - 0.32), Math.abs(v - 0.65)) < 0.03 ? 0.42 : 1) * (Math.abs(u - 0.5) > 0.45 ? 0.35 : 1) }); }
  k.tube([P(0.03, 0.05, -0.004), P(0.043, 0.028, -0.026), P(0.037, 0.004, -0.04), P(0.02, -0.012, -0.043)], [0.0135, 0.0145, 0.0135, 0.0105], 6);
}
/** Sabaton: heel cup, five lames over the instep that turn over the toes, a blunt point, a leather sole. */
function shoe(k: Forge) {
  const zl = J.hipZ, F = [[-0.082, 0.024, 0.052], [-0.066, 0.038, 0.09], [-0.03, 0.045, 0.108], [0.02, 0.0475, 0.112], [0.06, 0.05, 0.094], [0.1, 0.0525, 0.076], [0.14, 0.0515, 0.061], [0.175, 0.045, 0.05], [0.205, 0.031, 0.04], [0.222, 0.017, 0.03], [0.23, 0.001, 0.013]], arc = (x: number, u: number, off: number): V3 => { const [, w, h] = tab(F, x), a = Math.PI * u, c = Math.cos(a), s = Math.sin(a), r = 0.007 * Math.max(0, 1 - Math.abs(c) * 3); return [x, 0.012 + pw(s, 0.8) * (h - 0.012 + off + r), zl + 0.002 * (x / 0.1) + pw(c, 0.8) * (w + off)]; };
  k.on(B.foot); k.plate((u, v) => arc(mix(-0.082, 0.045, v), u, 0), 10, [0, 0.12, 0.4, 1], { mid: [0, 0.03, zl], rim: cut(0.004), on: 'lr', shade: (_, v) => mix(1, 0.6, sst(0.6, 1, v)) });
  const L = [[0.03, 0.068, B.foot], [0.058, 0.096, B.foot], [0.086, 0.124, B.foot], [0.113, 0.152, B.toe], [0.141, 0.23, B.toe]] as const;
  for (const [i, [a, b, bn]] of L.entries()) { if (k.lo && (i === 1 || i === 3)) continue; k.on(bn); k.plate((u, v) => arc(k.lo ? mix(a, L[Math.min(4, i + 1)][1], v) : mix(a, b, v), u, 0.0035 + (i < 4 ? 0.0025 * (1 - v) : 0.001)), 10, i === 4 ? [0, 0.38, 0.72, 0.91, 1] : 1, { mid: [mix(a, b, 0.4), 0.02, zl], rim: cut(0.0042), on: 't', shade: (_, v) => (i === 4 ? 1 : mix(1, 0.5, sst(0.55, 1, v))) }); }
  for (const [a, b, bn] of [[-0.084, 0.13, B.foot], [0.125, 0.229, B.toe]] as const) { k.on(bn); k.plate((u, v) => { const x = mix(a, b, v), w = tab(F, clamp(x, -0.082, 0.222))[1]; return [x, 0.0015 + 0.011 * (Math.abs(u - 0.5) > 0.45 ? 1 : 0), zl + 0.002 * (x / 0.1) + (u - 0.5) * 2 * (w + 0.003)]; }, k.lo ? [0, 1] : [0, 0.03, 0.97, 1], k.lo ? 1 : 3, { m: SOFT, c: C.sole, mid: [0, 0.2, zl] }); }
}

// ---------------------------------------------------------------------------------------------- sword and shield, each in its own frame
function sword(k: Forge) {
  const L = BLADE_TIP - BLADE_BASE, hw = (t: number) => (t > 0.9 ? mix(0.0172, 0.0004, ((t - 0.9) / 0.1) ** 1.35) : mix(0.0262, 0.0172, t / 0.9)), ft = (t: number) => 1 - sst(0.62, 0.72, t), stops = k.lo ? [0, 0.6, 0.9, 1] : [0, 0.6, 0.67, 0.74, 0.9, 0.95, 0.98, 1];
  // each flat in separate strips so the grind lines stay crisp: edge bevel, shoulder, fuller
  const X = [1, 0.62, 0.3, 0.14, -0.14, -0.3, -0.62, -1], T = (i: number, t: number) => { const f = ft(t), e = Math.abs(X[i]); return e === 1 ? 0.0003 : e === 0.62 ? 0.0024 : e === 0.3 ? 0.0033 : mix(0.0036, 0.0011, f); };
  for (const z of [1, -1]) for (let i = 0; i < 7; i++) { if (k.lo && i % 2) continue; const j = k.lo ? Math.min(7, i + 2) : i + 1, bev = i === 0 || i === 6, ful = i === 3; k.plate((u, v) => { const y = BLADE_BASE + v * L, a = X[i] * hw(v), b = X[j] * hw(v), p = v > 0.9 ? 1 - (v - 0.9) / 0.1 : 1; return [mix(a, b, u), y, z * mix(T(i, v), T(j, v), u) * p]; }, [0, 1], stops, { c: C.blade, mid: [0, 0.6, 0], shade: (_, v) => (bev ? 1.22 : ful ? mix(0.98, 0.6, ft(v)) : 0.98) }); }
  // straight cross with swelling ends, bound grip, pear pommel
  const cy = BLADE_BASE - 0.009; k.tube([-0.108, -0.098, -0.05, -0.016, 0.016, 0.05, 0.098, 0.108].map((x): V3 => [x, cy + 0.014 * Math.abs(x / 0.108) ** 2, 0]), [0.0072, 0.0094, 0.0072, 0.0098, 0.0098, 0.0072, 0.0094, 0.0072], 8, { c: C.steel }, 0.85, [0, 1, 0]);
  const gr = k.lo ? 3 : 11; k.tube(Array.from({ length: gr }, (_, i): V3 => [0, mix(BLADE_BASE - 0.014, -0.128, i / (gr - 1)), 0]), Array.from({ length: gr }, (_, i) => 0.0128 + 0.0022 * Math.sin(i / (gr - 1) * Math.PI) + (i % 2 ? 0.0012 : 0)), 7, { m: SOFT, c: lin(0x4a2c1b), shade: (_, v) => (Math.round(v * (gr - 1)) % 2 ? 1.25 : 0.6) }, 0.85, [1, 0, 0]);
  k.tube([[0, -0.126, 0], [0, -0.138, 0], [0, -0.155, 0], [0, -0.172, 0], [0, -0.187, 0]], [0.0125, 0.018, 0.0235, 0.021, 0.009], 9, { c: C.steel }, 0.72, [1, 0, 0]);
}
/** t257: the Paladin's warhammer in the sword's frame: haft along +Y, a striking face on either side along X. */
export const HAMMER3D = { head: 0.72, base: 0.5, tip: 0.82 };
function hammer(k: Forge) {
  const y = HAMMER3D.head, D = 0.062, N = k.lo ? 1 : 2; k.tube([[0, -0.26, 0], [0, -0.1, 0], [0, 0.2, 0], [0, y - 0.05, 0]], [0.013, 0.0135, 0.0135, 0.0135], 7, { c: C.iron }, 0.9, [1, 0, 0]);
  const gr = k.lo ? 3 : 13; k.tube(Array.from({ length: gr }, (_, i): V3 => [0, mix(-0.225, 0.12, i / (gr - 1)), 0]), Array.from({ length: gr }, (_, i) => 0.0155 + (i % 2 ? 0.0012 : 0)), 7, { m: SOFT, c: lin(0x3a2416), shade: (_, v) => (Math.round(v * (gr - 1)) % 2 ? 1.25 : 0.6) }, 0.9, [1, 0, 0]);
  k.tube([[0, -0.285, 0], [0, -0.272, 0], [0, -0.252, 0], [0, -0.235, 0]], [0.012, 0.022, 0.023, 0.013], 8, { c: C.steel }, 1, [1, 0, 0]); k.tube([[0, y - 0.15, 0], [0, y - 0.13, 0], [0, y - 0.085, 0], [0, y - 0.06, 0]], [0.018, 0.022, 0.026, 0.036], 8, { c: C.steel }, 1, [1, 0, 0]);
  // the head: a waisted block with eight flats
  const rows = k.lo ? [[0, 0.8], [0.62, 0.8], [0.68, 1], [1, 1]] : [[0, 0.84], [0.3, 0.84], [0.33, 0.95], [0.44, 0.95], [0.49, 0.78], [0.62, 0.78], [0.68, 1], [0.95, 1], [1, 0.9]], oct = (i: number): [number, number] => { const a = (i + 0.5) * Math.PI / 4, q = 1 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); return [Math.cos(a) * Math.min(q, 1.12), Math.sin(a) * Math.min(q, 1.12)]; }, L = 0.17, H = 0.086;
  for (const s of [1, -1]) { for (let i = 0; i < 8; i++) { const a = oct(i), b = oct(i + 1); k.plate((u, v) => { const n = rows.length - 1, j = Math.min(n - 1, v * n | 0), f = v * n - j, x = mix(rows[j][0], rows[j + 1][0], f) * L, r = mix(rows[j][1], rows[j + 1][1], f) * H; return [s * x, y + mix(a[0], b[0], u) * r, mix(a[1], b[1], u) * r * (D / 0.07)]; }, [0, 1], rows.map((_, j) => j / (rows.length - 1)), { c: C.steel, exact: true, mid: [s * L * 0.5, y, 0], shade: (_, v) => (i % 2 ? 0.86 : 0.98) * (v > 0.95 ? 1.25 : v > 0.42 && v < 0.6 ? 0.7 : 1) }); }
    k.plate((u, v) => { const i = Math.round(u * 8), a = oct(i % 8), r = H * 0.9 * v; return [s * L, y + a[0] * r, a[1] * r * (D / 0.07)]; }, Array.from({ length: 9 }, (_, i) => i / 8), N, { c: C.steel, exact: true, mid: [0, y, 0], shade: () => 1.12 });
    k.bowl([0, y, s * 0.058], [0, 0, s], [1, 0, 0], [0.016, 0.042, 0.042], 90, 10, 2, { c: C.gold }); }
  k.tube([[0, y + 0.06, 0], [0, y + 0.082, 0], [0, y + 0.1, 0]], [0.036, 0.032, 0.012], 8, { c: C.steel }, 1, [1, 0, 0]);
}
/** ...his round shield, in the shield's frame (+X = away from him), as wide as an arm is long. */
function roundShield(k: Forge) {
  const R = 0.335, y0 = -0.02, nu = k.lo ? 12 : 28, S = (u: number, r: number, off = 0): V3 => { const a = u * Math.PI * 2; return [0.045 - 0.05 * r * r + off, y0 + Math.cos(a) * r * R, Math.sin(a) * r * R]; };
  k.plate((u, v) => S(u, v), nu, k.lo ? [0, 0.6, 1] : [0, 0.3, 0.6, 0.85, 1], { m: SOFT, c: lin(0x8a5a34), c2: lin(0x5c3a20), mixC: (u, v) => { const z = Math.sin(u * Math.PI * 2) * v; return 0.5 + 0.5 * Math.sin(Math.floor(z * 4.5 + 9) * 2.4); }, closed: true, exact: true, mid: [-1, y0, 0], shade: (_, v) => 1 - 0.3 * sst(0.8, 1, v) });
  k.plate((u, v) => S(u, 1 - v, -0.016), nu, 2, { m: SOFT, c: C.wood, closed: true, exact: true, mid: [1, y0, 0], shade: () => 0.6 });
  k.plate((u, v) => { const t = v * 4 | 0, f = v * 4 - t, P = [[0.885, 0.004], [0.89, 0.009], [1.0, 0.009], [1.012, 0], [1.0, -0.02]], a = P[t], b = P[Math.min(4, t + 1)]; return S(u, mix(a[0], b[0], f), mix(a[1], b[1], f)); }, nu, [0, 0.25, 0.5, 0.75, 1], { c: C.rim, closed: true, exact: true, mid: [-0.2, y0, 0] });
  k.bowl([0.05, y0, 0], [1, 0, 0], [0, 1, 0], [0.075, 0.105, 0.105], 90, k.lo ? 8 : 18, k.lo ? 2 : 5, { c: C.steel, rim: roll(0.004) });
  if (!k.lo) for (let i = 0; i < 18; i++) { const p = S(i / 18, 0.945, 0.0095); k.rivet(p, [1, 0, 0], 0.007, C.rim); }
}
/** ...and the blue tabard over his breastplate, with the sun of the order. */
function tabard(k: Forge) {
  k.side = 1; k.on(B.chest, B.belly, (p) => sst(1.2, 1.1, p[1])); const w = (v: number) => mix(33, 40, v), y = (v: number) => mix(1.44, 1.105, v), at = (d: number, h: number, off: number): V3 => torso(h, d, off + 0.01 * Math.max(0, 1 - Math.abs(d) / 20) * sst(1.09, 1.18, h) * (1 - sst(1.36, 1.44, h)));
  k.plate((u, v) => at(mix(-1, 1, u) * w(v), y(v) + 0.012 * (Math.abs(u - 0.5) * 2) ** 2 * (1 - v), 0.0195 + 0.002 * Math.sin(u * 9) * v), k.lo ? 5 : 12, k.lo ? 3 : 7, { m: SOFT, c: C.blue, mid: [0, 1.25, 0], rim: cut(0.004), on: 'a', shade: (u, v) => mix(1.12, 0.8, v) * (1 - 0.18 * Math.abs(Math.sin(u * 9))) });
  const cy = 1.285, ray = (a: number, r: number, off: number): V3 => at(Math.sin(a) * r / 0.165 / rad, cy + Math.cos(a) * r, off);
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, R = 0.092 * (i % 4 === 0 ? 1 : i % 2 ? 0.55 : 0.76); k.plate((u, v) => ray(a + (u - 0.5) * 0.36 * (1 - v), mix(0.022, R, v), 0.023 + 0.003 * (1 - Math.abs(u - 0.5) * 2) * (1 - v)), [0, 0.5, 1], [0, 0.98], { c: C.gold, exact: true, mid: [-1, cy, 0], shade: () => 1.1 }); }
  k.plate((u, v) => ray(u * Math.PI * 2, 0.029 * v, 0.024 + 0.008 * Math.sqrt(1 - v * v * 0.98)), k.lo ? 8 : 14, k.lo ? 1 : 3, { c: C.gold, closed: true, exact: true, mid: [-1, cy, 0] });
}
const shieldAt = (z: number, v: number, off = 0): V3 => { const w = v < 0.26 ? 0.3 : 0.3 * (1 - ((v - 0.26) / 0.74) ** 2.15), x = z * w, n = norm([1, 0, x * 1.9]); return [0.045 - 0.95 * x * x - 0.05 * (v - 0.35) ** 2 + n[0] * off, 0.375 - 0.85 * v, x + n[2] * off]; };
function shield(k: Forge) {
  const nu = k.lo ? 4 : 8, vs = k.lo ? [0, 0.26, 0.55, 0.8, 1] : [0, 0.26, 0.4, 0.54, 0.67, 0.78, 0.87, 0.94, 0.98, 1], S: S2 = (u, v) => shieldAt(u * 2 - 1, v);
  k.plate(S, nu, vs, { m: PAINT, c: C.white, uv: (u, v) => { const p = shieldAt(u * 2 - 1, v); return [0.5 + p[2] / 0.6, 1 - v, 0]; }, mid: [-1, 0, 0] });
  // steel rim all round: along the top, then down both sides to the point
  const edge = (zz: number) => vs.map((v) => { const p = shieldAt(zz, v), q = shieldAt(zz * 0.9, v); return [p, norm(sub(shieldAt(zz, v, 1), p)), v > 0.995 ? ([0, -1, 0] as V3) : v < 0.01 ? norm(add(norm(sub(p, q)), [0, 1, 0])) : add(norm(sub(p, q)), [0, -1, 0], sst(0.3, 1, v) * 0.9)] as [V3, V3, V3]; }), pf = k.lo ? ([[-0.016, 0.002, 1, 0, 1], [0.006, 0.002, 1.2, 0.7, 0.7], [0.006, -0.014, 0.5, 1, 0]] as Prof) : band(0.017, 0.0045);
  const loop: [V3, V3, V3][] = [...edge(1).slice(0, -1), ...edge(-1).reverse(), ...Array.from({ length: nu - 1 }, (_, i) => { const z = -1 + (i + 1) * 2 / nu, p = shieldAt(z, 0); return [p, norm(sub(shieldAt(z, 0, 1), p)), [0, 1, 0]] as [V3, V3, V3]; })]; loop.push(loop[0]); k.strip(STEEL, loop, pf, C.rim, 1, true);
  if (!k.lo) { for (const s of [1, -1]) for (const v of [0.05, 0.2, 0.35, 0.5, 0.64, 0.77, 0.88]) { const p = shieldAt(s, v), q = shieldAt(s * 0.97, v), o = norm(sub(p, q)), n = norm(sub(shieldAt(s, v, 1), p)); k.rivet(add(add(p, o, -0.006), n, 0.0046), n, 0.0044, C.iron); } for (const z of [-0.6, -0.2, 0.2, 0.6]) { const p = shieldAt(z, 0); k.rivet([p[0] + 0.0046, p[1] - 0.006, p[2]], [1, 0, 0], 0.0044, C.iron); } }
  // the back: planks, a leather pad, two straps for the forearm and the grip
  const pl = 5; for (let i = 0; i < (k.lo ? 1 : pl); i++) { const a = k.lo ? -1 : -1 + i * 2 / pl, b = k.lo ? 1 : a + 2 / pl; k.plate((u, v) => shieldAt(mix(a + 0.008, b - 0.008, u), mix(0.006, 0.99, v), -0.0115), k.lo ? 3 : [0, 0.06, 0.94, 1], k.lo ? vs : [0, 0.26, 0.54, 0.78, 0.94, 1], { m: SOFT, c: C.wood, mid: [3, 0, 0], shade: (u) => (0.72 + (i * 37 % 5) * 0.07) * (Math.abs(u - 0.5) > 0.45 ? 0.35 : 1) }); }
  if (k.lo) return;
  const ar = SHIELD_ARM, up: V3 = [0, ar[2], -ar[1]], C0: V3 = [SHIELD_GRIP[0], SHIELD_GRIP[1], SHIELD_GRIP[2]], onBack = (t: number, h: number): V3 => { const y = C0[1] + ar[1] * t + up[1] * h, z = C0[2] + ar[2] * t + up[2] * h; return [0.045 - 0.95 * z * z - 0.05 * ((0.375 - y) / 0.85 - 0.35) ** 2 - 0.0125, y, z]; };
  k.plate((u, v) => add(onBack(mix(-0.33, -0.08, u), mix(0.055, -0.055, v)), [-0.006 * Math.sin(Math.PI * clamp(u, 0.02, 0.98)) ** 0.3 * Math.sin(Math.PI * clamp(v, 0.02, 0.98)) ** 0.3, 0, 0]), 5, 4, { m: SOFT, c: C.leather, mid: [3, 0, 0], shade: () => 0.8 });
  for (const [t, w, h, d] of [[-0.1, 0.014, 0.062, 0.09], [-0.25, 0.017, 0.068, 0.108], [0, 0.011, 0.052, 0.052]] as const) k.plate((u, v) => { const a = Math.PI * u, q = onBack(t + mix(-w, w, v), Math.cos(a) * h); return [q[0] - pw(Math.sin(a), 0.75) * d, q[1], q[2]]; }, 9, 1, { m: SOFT, c: C.belt, mid: onBack(t, 0), rim: cut(0.0035), on: 'tb' });
}
const GEO = new Map<string, THREE.BufferGeometry>();
const cached = (key: string, skin: boolean, lo: boolean, f: (k: Forge) => void) => { let g = GEO.get(key); if (!g) { const k = new Forge(lo); f(k); GEO.set(key, g = k.geometry(skin)); g.name = key; } return g; };
/** The whole man with sword and shield, one geometry (groups = knightMats()). Sword and shield vertices are in their own frames: their bones' bind is the origin. */
export const knightGeometry = (lod: 0 | 1) => cached('knight' + lod, true, lod === 1, (k) => { helmet(k); trunk(k); skirt(k); limbs(k); k.side = 1; k.on(B.sword); sword(k); k.on(B.shield); shield(k); });
/** t257: the Paladin: the same plate in a royal blue tabard, with the hammer and the round shield. */
export const paladinGeometry = (lod: 0 | 1) => cached('paladin' + lod, true, lod === 1, (k) => { const was = C.blue; C.blue = lin(0x2a4478); helmet(k); trunk(k); tabard(k); skirt(k); limbs(k); C.blue = was; k.side = 1; k.on(B.sword); hammer(k); k.on(B.shield); roundShield(k); });
export function longswordMesh(): THREE.Group {
  const g = new THREE.Group(), m = new THREE.Mesh(cached('longsword', false, false, (k) => sword(k)), knightMats()); m.castShadow = m.receiveShadow = true; g.add(m, ...bladeEnds()); g.name = 'longsword'; return g;
}
export function heaterShieldMesh(): THREE.Group {
  const g = new THREE.Group(), m = new THREE.Mesh(cached('heater', false, false, (k) => shield(k)), knightMats()); m.castShadow = m.receiveShadow = true; g.add(m); g.name = 'heater_shield'; return g;
}
/** Empties at the tip and the base of the blade, for a trail. */
export const bladeEnds = (tip = BLADE_TIP, base = BLADE_BASE) => ([['blade_tip', tip], ['blade_base', base]] as const).map(([n, y]) => { const o = new THREE.Object3D(); o.name = n; o.position.y = y; return o; });
