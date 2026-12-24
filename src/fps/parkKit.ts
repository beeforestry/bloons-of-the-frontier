// t213: the kit the real-world buildings are made of (park pavilions, ruins, El Cañuelo's parapet): one weathered material and a
// small geometry writer. Every surface is two layers — a body (concrete, wood, rusty steel, brick, coral rubble) under a coat
// (paint, lime plaster, zinc, sand) — and the coat is worn off by a noise mask with a per-vertex amount, so chipped corners, peeling
// plaster and blown-in sand all come from the same shader. The layers sit in one texture array (albedo + height), so a whole
// building is ONE draw call whatever it is made of. Textures: the repo's CC0 Poly Haven set, re-toned here, plus canvas drawings.
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { ntUniforms } from './antiTile';

export type V3 = [number, number, number];
/** Texture layers (index in the array). `sheet` = painted roofing with screw rows and laps, `sign` = the painted lettering. */
export const L = { concrete: 0, paint: 1, rust: 2, wood: 3, zinc: 4, slab: 5, sand: 6, brick: 7, rubble: 8, lime: 9, sheet: 10, sign: 11 } as const;
const N = 12;
/** metres one tile covers / relief depth (m, white to black) / how thick the layer is as a coat (m) / roughness */
const TILE_M = [1.7, 2.3, 1.3, 0.95, 1.8, 3.2, 1.9, 1.35, 2.7, 2.9, 1.8, 1];
const DEEP = [0.0022, 0.0012, 0.0016, 0.004, 0.0004, 0.005, 0.0022, 0.016, 0.036, 0.008, 0.0016, 0.0004];
const THICK = [0.004, 0.0024, 0, 0.002, 0.0004, 0.004, 0.003, 0, 0, 0.019, 0.001, 0.001];
const ROUGH = [0.93, 0.78, 0.92, 0.9, 0.5, 0.88, 1, 0.94, 0.96, 0.93, 0.62, 0.7];
/** average colour per layer (sRGB 0..255): what is drawn until the pictures are in */
const MEAN: V3[] = [[158, 152, 139], [238, 236, 230], [106, 68, 46], [122, 110, 96], [172, 176, 175], [146, 142, 132], [193, 178, 150], [134, 84, 62], [150, 138, 116], [206, 194, 170], [236, 236, 232], [230, 226, 214]];

/** sRGB hex -> linear rgb for vertex tints. */
export const lin = (hex: number): V3 => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

let seedN = 1;
/** Small seeded generator (each building looks the same every time you come back). */
export function rng(seed: number) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 7), 61 | t) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const h2 = (x: number, y: number, k: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(k, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise that wraps every `per` cells. */
function wrapNoise(x: number, y: number, px: number, py: number, k: number) {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), m = (q: number, p: number) => ((q % p) + p) % p;
  const f = (p: number, q: number) => h2(m(p, px), m(q, py), k);
  return (f(i, j) * (1 - a) + f(i + 1, j) * a) * (1 - b) + (f(i, j + 1) * (1 - a) + f(i + 1, j + 1) * a) * b;
}
/** Free (not wrapping) 1D / 2D noise 0..1 for shapes. */
export function noise2(x: number, y: number, k = 0) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return (h2(i, j, k) * (1 - a) + h2(i + 1, j, k) * a) * (1 - b) + (h2(i, j + 1, k) * (1 - a) + h2(i + 1, j + 1, k) * a) * b; }

let noiseTex: THREE.DataTexture | null = null;
/** R broad blotches, G small flakes, B vertical rain streaks, A the peel field (levelled, so a wear of 0.3 bares about 30 %). */
function noiseMap() {
  if (noiseTex) return noiseTex;
  const n = 256, d = new Uint8Array(n * n * 4), peel = new Float32Array(n * n);
  const fbm = (x: number, y: number, p: number, k: number, oct: number) => { let s = 0, a = 0.5, t = 0; for (let o = 0; o < oct; o++) { s += a * wrapNoise((x / n) * p, (y / n) * p, p, p, k + o); t += a; a *= 0.55; p *= 2; } return s / t; };
  // flakes: distance to the nearest of a scatter of points (small cells = chips of paint coming off side by side)
  const cell = (x: number, y: number, p: number, k: number) => { const u = (x / n) * p, v = (y / n) * p, i = Math.floor(u), j = Math.floor(v); let b = 9; for (let q = -1; q <= 1; q++) for (let w = -1; w <= 1; w++) { const a = (((i + w) % p) + p) % p, c = (((j + q) % p) + p) % p; b = Math.min(b, Math.hypot(i + w + h2(a, c, k) - u, j + q + h2(a, c, k + 1) - v)); } return b; };
  const flake = new Float32Array(n * n), level = (f: Float32Array, ch: number) => { const idx = Array.from(f.keys()).sort((a, b) => f[a] - f[b]); idx.forEach((k, r) => { d[k * 4 + ch] = (r / idx.length) * 255; }); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, st = 0.6 * wrapNoise((x / n) * 40, (y / n) * 2, 40, 2, 31) + 0.4 * wrapNoise((x / n) * 90, (y / n) * 5, 90, 5, 37), wx = x + 9 * (fbm(x, y, 12, 71, 3) - 0.5), wy = y + 9 * (fbm(x, y, 12, 81, 3) - 0.5);
    d[i * 4] = 255 * fbm(x, y, 5, 3, 4); d[i * 4 + 2] = 255 * st;
    flake[i] = 0.55 * cell(wx, wy, 11, 61) + 0.25 * cell(wx, wy, 23, 67) + 0.45 * fbm(x, y, 18, 11, 4);
    peel[i] = 0.5 * fbm(x, y, 4, 21, 5) + 0.2 * cell(wx, wy, 14, 91) + 0.3 * fbm(x, y, 22, 51, 4);
  }
  level(flake, 1); level(peel, 3);
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return (noiseTex = t);
}

// ---------------------------------------------------------------- the texture array
const mix = (a: number, b: number, t: number) => a + (b - a) * t, cl = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
type Px = (lum: number, r: number, g: number, b: number, x: number, y: number) => [number, number, number, number];
/** Which picture each layer starts from and how it is re-toned: (relative luminance around 0, source rgb 0..1) -> rgb + height, 0..1. */
function recipes(n: number): [string | null, Px][] {
  const nz = (x: number, y: number, p: number, k: number) => wrapNoise((x / n) * p, (y / n) * p, p, p, k);
  const tone = (m: V3, l: number, k: number): V3 => [cl((m[0] / 255) * (1 + l * k)), cl((m[1] / 255) * (1 + l * k)), cl((m[2] / 255) * (1 + l * k * 1.05))];
  return [
    ['concrete', (l, _r, _g, _b, x, y) => { const p = nz(x, y, 90, 5) > 0.86 ? 1 : 0, c = tone(MEAN[0], l, 0.27); const k = 1 - 0.3 * p; return [c[0] * k, c[1] * k, c[2] * k, cl(0.6 + l * 0.35 - 0.55 * p)]; }],
    ['plaster', (l, _r, _g, _b, x, y) => { const s = 1 - 0.07 * nz(x, y, 6, 8) - 0.05 * nz(x, y, 60, 9); const c = tone(MEAN[1], l, 0.6); return [c[0] * s, c[1] * s, c[2] * s, cl(0.5 + l * 1.6 + 0.25 * (nz(x, y, 50, 12) - 0.5))]; }],
    ['rust', (l, r, _g, b) => { const k = cl(0.42 + l * 0.62), blue = cl((b - r) * 4 + 0.2) * 0.35; return [mix(mix(0.25, 0.54, k), 0.5, blue), mix(mix(0.175, 0.375, k), 0.42, blue), mix(mix(0.13, 0.26, k), 0.36, blue), cl(0.5 + l * 0.7)]; }],
    ['wood', (l) => { const c = tone(MEAN[3], l, 0.95); return [c[0], c[1], c[2], cl(0.55 + l * 1.1)]; }],
    [null, (_l, _r, _g, _b, x, y) => { const v = 0.86 + 0.16 * nz(x, y, 26, 14) + 0.1 * nz(x, y, 7, 15) - 0.1 * nz(x, y, 3, 16), w = cl(nz(x, y, 9, 17) * 1.7 - 1.05); return [cl(0.67 * v + 0.2 * w), cl(0.69 * v + 0.2 * w), cl(0.685 * v + 0.19 * w), 0.5 + 0.3 * w]; }],
    ['mr_deck', (l) => { const c = tone(MEAN[5], l, 0.55); return [c[0], c[1], c[2], cl(0.62 + l * 0.6)]; }],
    ['sand', (l, _r, _g, _b, x, y) => { const g = nz(x, y, 128, 19) - 0.5, c = tone(MEAN[6], l + g * 0.35, 0.36); return [c[0], c[1], c[2], cl(0.5 + l * 0.6 + g * 0.3)]; }],
    ['mr_brick', (l, r, g, b) => [r * 0.95, g * 0.95, b * 0.95, cl(0.52 + l * 0.75 + (r - b) * 0.5)]],
    ['mr_coral', (l, r, g, b) => { const m = (r + g + b) / 3; return [mix(m, r, 0.8), mix(m, g, 0.8), mix(m, b, 0.8), cl(0.5 + l * 0.75)]; }],
    ['mr_ochre', (l, _r, _g, _b, x, y) => { const s = 1 - 0.12 * cl(nz(x, y, 5, 23) * 2 - 0.9), c = tone(MEAN[9], l, 0.7); return [c[0] * s, c[1] * s, c[2] * (s - 0.02), cl(0.55 + l * 0.9 + 0.2 * (nz(x, y, 70, 24) - 0.5))]; }],
    ['plaster', (l, _r, _g, _b, x, y) => { // roofing sheet: 1.8 m tile, screw rows every 0.9 m with rust below them, a lap line, chalky paint
      const u = (x / n) * 1.8, v = 1.8 - (y / n) * 1.8, pit = 0.18, cu = ((u / pit + 0.5) % 1) - 0.5; let rust = 0, hd = 0;
      for (const [row, every, run] of [[0.24, 1, 0.16], [1.14, 2, 0.1]] as const) { const i = Math.floor(u / pit + 0.5), k = h2(((i % 10) + 10) % 10, Math.round(row * 9), 7); if (i % every) continue; const dv = row - v, du = cu * pit, r2 = du * du + dv * dv; if (r2 < 0.00009) hd = 1; const len = run * (0.4 + 1.4 * k); if (dv > 0 && dv < len) rust = Math.max(rust, cl(1 - Math.abs(du) / (0.012 * (1 - dv / len * 0.6))) * (1 - dv / len) * (0.35 + 0.65 * k)); if (r2 < 0.0003) rust = Math.max(rust, 0.7); }
      const lap = v < 0.012 ? 0.62 : v < 0.03 ? 0.86 : 1, ch = 0.93 + 0.1 * nz(x, y, 6, 27) - 0.1 * nz(x, y, 34, 28) + l * 0.4, q = lap * ch; if (hd) return [0.42, 0.38, 0.34, 1];
      return [cl(mix(0.93, 0.5, rust) * q), cl(mix(0.93, 0.27, rust) * q), cl(mix(0.91, 0.16, rust) * q), cl(0.55 - (v < 0.012 ? 0.5 : 0) + 0.1 * l)]; }],
    [null, () => [0.9, 0.88, 0.83, 0.5]],
  ];
}
/** The painted lettering: 4 x 4 cells of 0.25 m (uv origin bottom-left): numbers 1-6, then two wide notices. */
function signs(n: number) {
  const cv = document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d')!, q = n / 4;
  c.fillStyle = '#ece7da'; c.fillRect(0, 0, n, n); c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let i = 0; i < 8; i++) { const x = (i % 4) * q, y = Math.floor(i / 4) * q; c.fillStyle = '#25604f'; c.fillRect(x + q * 0.05, y + q * 0.05, q * 0.9, q * 0.9); c.fillStyle = '#ece7da'; c.font = `bold ${q * 0.62}px sans-serif`; c.fillText(String(i + 1), x + q / 2, y + q * 0.6); c.font = `bold ${q * 0.13}px sans-serif`; c.fillText('PABELLÓN', x + q / 2, y + q * 0.18); }
  const wide = (y: number, bg: string, fg: string, a: string, b: string) => { c.fillStyle = bg; c.fillRect(q * 0.05, y + q * 0.06, n - q * 0.1, q * 0.88); c.fillStyle = fg; c.font = `bold ${q * 0.36}px sans-serif`; c.fillText(a, n / 2, y + q * 0.37); c.font = `${q * 0.2}px sans-serif`; c.fillText(b, n / 2, y + q * 0.74); };
  wide(q * 2, '#f1eee4', '#8c2318', 'NO ENCENDER FUEGO', 'use solamente las parrillas'); wide(q * 3, '#25604f', '#ece7da', 'ISLA DE CABRAS', 'área recreativa · cierra al anochecer');
  return c.getImageData(0, 0, n, n).data;
}
/** Hairline and wide cracks for the floor slabs: darkens rgb and sinks the height along random walks (wrapping). */
function cracks(d: Uint8Array, at: number, n: number) {
  const r = rng(77), dab = (x: number, y: number, w: number, k: number) => { for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const px = Math.floor(x) + i, py = Math.floor(y) + j, f = cl(w + 0.5 - Math.hypot(px + 0.5 - x, py + 0.5 - y)) * k; if (f <= 0) continue; const p = at + (((py % n) + n) % n * n + ((px % n) + n) % n) * 4; for (let q = 0; q < 3; q++) d[p + q] *= 1 - 0.34 * f; d[p + 3] *= 1 - 0.6 * f; } };
  const run = (x: number, y: number, a: number, ln: number, w: number, depth: number) => { // straight stretches with kinks, forking now and then, thinning out
    let dir = a, next = 0; for (let s = 0; s < ln; s++) { if (s >= next) { dir = a + (r() - 0.5) * 1.5; next = s + (4 + 16 * r()) * (n / 512); if (depth < 2 && r() < 0.07) run(x, y, a + (r() < 0.5 ? -1 : 1) * (0.6 + 0.7 * r()), ln * 0.35, w * 0.7, depth + 1); } x += Math.cos(dir); y += Math.sin(dir); dab(x, y, w * (1 - 0.6 * s / ln), 1); } };
  for (let k = 0; k < 4; k++) run(r() * n, r() * n, r() * 6.28, n * (0.35 + 0.5 * r()), (k ? 0.45 : 0.9) * (n / 512), 0);
}
const arrTex = (d: Uint8Array<ArrayBuffer>, n: number, mips: boolean) => {
  const t = new THREE.DataArrayTexture(d, n, n, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = mips; t.anisotropy = mips ? 4 : 1; t.needsUpdate = true; return t;
};
const LAY: { value: THREE.DataArrayTexture | null } = { value: null }; let laySize = 0;
/** Start (or upgrade) the shared texture array: flat averages at once, the real layers when all pictures have loaded. */
function layers(size: number) {
  if (!LAY.value) { const d = new Uint8Array(N * 4); MEAN.forEach((m, i) => d.set([...m, 128], i * 4)); LAY.value = arrTex(d, 1, false); }
  if (size <= laySize) return LAY; laySize = size;
  const rec = recipes(size), names = [...new Set(rec.map((r) => r[0]).filter((s): s is string => !!s))];
  void Promise.all(names.map((nm) => new Promise<[string, HTMLImageElement | null]>((ok) => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => ok([nm, im]); im.onerror = () => ok([nm, null]); im.src = assetUrl(`assets/tex/${nm}.webp`); }))).then((im) => {
    if (laySize !== size) return; // a sharper set is on its way
    const pics = new Map(im), out = new Uint8Array(size * size * 4 * N), cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d', { willReadFrequently: true })!;
    rec.forEach(([nm, px], k) => {
      const at = k * size * size * 4, pic = nm ? pics.get(nm) : null; let s: Uint8ClampedArray | null = null, avg = 0.5;
      if (k === L.sign) { const g = signs(size); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { const a = (y * size + x) * 4, b = at + ((size - 1 - y) * size + x) * 4; out[b] = g[a]; out[b + 1] = g[a + 1]; out[b + 2] = g[a + 2]; out[b + 3] = 128; } return; }
      if (pic) { c.drawImage(pic, 0, 0, size, size); s = c.getImageData(0, 0, size, size).data; let t = 0; for (let i = 0; i < s.length; i += 16) t += 0.3 * s[i] + 0.59 * s[i + 1] + 0.11 * s[i + 2]; avg = t / (s.length / 16) / 255; }
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4, r = s ? s[i] / 255 : 0.5, g = s ? s[i + 1] / 255 : 0.5, b = s ? s[i + 2] / 255 : 0.5, l = (0.3 * r + 0.59 * g + 0.11 * b - avg) / avg, q = px(l, r, g, b, x, y), o = at + ((size - 1 - y) * size + x) * 4;
        out[o] = q[0] * 255; out[o + 1] = q[1] * 255; out[o + 2] = q[2] * 255; out[o + 3] = q[3] * 255;
      }
      if (k === L.slab) cracks(out, at, size);
    });
    LAY.value?.dispose(); LAY.value = arrTex(out, size, true);
  });
  return LAY;
}

// ---------------------------------------------------------------- the material
const VERT_PARS = `
attribute vec4 aTint; attribute vec4 aLay; attribute vec2 aEdge;
varying vec2 vPu; varying vec4 vPc; varying vec4 vPm; varying vec2 vPh; varying vec3 vPw;`;
const FRAG_PARS = `
precision highp sampler2DArray;
uniform sampler2DArray tPk; uniform sampler2D tNz; uniform float uNtQ;
varying vec2 vPu; varying vec4 vPc; varying vec4 vPm; varying vec2 vPh; varying vec3 vPw;
const float PK_S[${N}] = float[${N}](${TILE_M.map((v) => v.toFixed(3)).join(',')});
const float PK_D[${N}] = float[${N}](${DEEP.map((v) => v.toFixed(5)).join(',')});
const float PK_T[${N}] = float[${N}](${THICK.map((v) => v.toFixed(5)).join(',')});
const float PK_R[${N}] = float[${N}](${ROUGH.map((v) => v.toFixed(3)).join(',')});
vec3 pkN = vec3(0.0); float pkPeel = 0.0, pkRough = 1.0, pkMetal = 0.0; vec2 pkDH = vec2(0.0);
vec4 pkT(int i, vec2 uv, vec2 dx, vec2 dy) { float k = 1.0 / PK_S[i]; return textureGrad(tPk, vec3(uv * k, float(i)), dx * k, dy * k); }
// bare fraction at a point: the levelled peel field, frayed by small flakes, against the wear of this vertex. How the coat goes:
// paint and plaster flake off with a sharp edge, rust eats downhill in runs, sand thins out grain by grain
float pkBare(vec2 uv, vec2 dx, vec2 dy, float w, int a, int b, out float m) {
  if (w < 0.004) { m = 1.0; return 0.0; } if (w > 0.996) { m = 0.0; return 1.0; }
  vec2 k1 = a == ${L.rust} ? vec2(0.52, 0.14) : vec2(b == ${L.lime} ? 0.23 : 0.34), k2 = a == ${L.rust} ? vec2(2.6, 0.9) : vec2(b == ${L.sand} ? 5.7 : b == ${L.lime} ? 1.3 : 1.9); float f = b == ${L.sand} ? 0.36 : b == ${L.lime} ? 0.2 : 0.3;
  m = textureGrad(tNz, uv * k1, dx * k1, dy * k1).a * (1.0 - f) + textureGrad(tNz, uv * k2, dx * k2, dy * k2).g * f; m = (m - 0.5) * 1.22 + 0.5;
  float aa = (b == ${L.sand} ? 0.3 : a == ${L.rust} ? 0.03 : b == ${L.lime} ? 0.016 : 0.008) + length(dx + dy) * 0.7; return 1.0 - smoothstep(w - aa, w + aa, m);
}
float pkH(vec2 uv, vec2 dx, vec2 dy, int a, int b, float w) {
  float m, p = pkBare(uv, dx, dy, w, a, b, m); return mix(PK_T[b] + pkT(b, uv, dx, dy).a * PK_D[b], pkT(a, uv, dx, dy).a * PK_D[a], p);
}
// three's perturbNormalArb, but in world units (the slope is dH over the pixel's footprint)
vec3 pkBump(vec3 sp, vec3 n, vec2 dH, float fd) { vec3 sx = dFdx(sp), sy = dFdy(sp), r1 = cross(sy, n), r2 = cross(n, sx); float det = dot(sx, r1) * fd; return normalize(abs(det) * n - sign(det) * (dH.x * r1 + dH.y * r2)); }`;
const FRAG_MAP = `
{
  vec2 uv = vPu, dx = dFdx(vPu), dy = dFdy(vPu); int la = int(vPm.x * 255.0 / 16.0 + 0.25), lb = int(vPm.y * 255.0 / 16.0 + 0.25); float w = vPm.z, m;
  pkPeel = pkBare(uv, dx, dy, w, la, lb, m); pkN = textureGrad(tNz, vPw.xz / 7.0 + vPw.y / 11.0, dFdx(vPw.xz) / 7.0, dFdy(vPw.xz) / 7.0).rgb;
  vec4 A = vec4(0.0), B = vec4(0.0);
  if (pkPeel > 0.001) A = pkT(la, uv, dx, dy); if (pkPeel < 0.999) { B = pkT(lb, uv, dx, dy); B.rgb *= vPc.rgb; }
  // rust and damp creep out from under the coat; the bare side is shaded by the coat's edge
  float rim = 1.0 - smoothstep(0.0, 0.16, m - w), lip = 1.0 - smoothstep(0.0, 0.05, w - m);
  if (la == ${L.rust}) B.rgb = mix(B.rgb, B.rgb * vec3(0.66, 0.42, 0.26), rim * 0.75); else if (lb != ${L.sand} && lb != ${L.sign}) B.rgb *= 1.0 - 0.22 * rim * step(0.004, w);
  if (lb == ${L.zinc}) A.rgb = mix(A.rgb, B.rgb * vec3(0.8, 0.66, 0.55), 0.35); // bloom of rust on bare zinc: never a clean edge
  if (lb != ${L.sand}) A.rgb *= 1.0 - 0.3 * lip * step(w, 0.996);
  if (lb == ${L.lime}) { // two coats: round a hole the smooth top coat goes first and leaves a band of grey scratch coat before the stones show
    float k = (1.0 - smoothstep(0.05, 0.13, w - m)) * step(w, 0.996) * pkPeel; A.rgb = mix(A.rgb, vPc.rgb * vec3(0.37, 0.345, 0.3) * (0.7 + 0.6 * A.a), k * 0.85); A.a = mix(A.a, 0.62 + 0.2 * A.a, k * 0.7); }
  vec3 c = mix(B.rgb, A.rgb, pkPeel);
  float hh = mix(B.a, A.a, pkPeel); c *= 0.84 + 0.32 * hh;                                   // cavities stay dirty
  c *= 0.86 + 0.28 * pkN.r;                                                                  // broad patchiness
  // damp foot with algae, and black mould running down from the top edge
  float foot = 1.0 - smoothstep(0.05, 0.75, vPh.x + (pkN.r - 0.5) * 0.7); c *= mix(vec3(1.0), vec3(0.56, 0.59, 0.47), foot * 0.85);
  float run = textureGrad(tNz, vec2(uv.x / 3.1, vPw.y / 7.0), vec2(dx.x / 3.1, dFdx(vPw.y) / 7.0), vec2(dy.x / 3.1, dFdy(vPw.y) / 7.0)).b;
  c *= mix(vec3(1.0), vec3(0.36, 0.36, 0.33), smoothstep(0.46, 0.72, run) * exp(-max(0.0, vPh.y) * 0.95) * 0.85);
  if (vPm.w > 0.02) { float p = vPm.w * 1.2; c *= 1.0 + (lb == ${L.zinc} ? 0.42 : 0.24) * sin(6.2832 * uv.x / p) / (1.0 + pow(fwidth(uv.x) / p * 5.0, 2.0)); } // ribs: painted on the far sheets, and on the undersides, where no light rakes across them
  diffuseColor.rgb = c;
  pkRough = mix(PK_R[lb], PK_R[la], pkPeel); pkMetal = lb == ${L.zinc} ? 0.35 * (1.0 - pkPeel) : 0.0;
  if (uNtQ > 1.5) { float h0 = mix(PK_T[lb] + B.a * PK_D[lb], A.a * PK_D[la], pkPeel); pkDH = vec2(pkH(uv + dx, dx, dy, la, lb, w) - h0, pkH(uv + dy, dx, dy, la, lb, w) - h0); }
  else if (uNtQ > 0.5) { int l = pkPeel > 0.5 ? la : lb; float h0 = pkT(l, uv, dx, dy).a; pkDH = vec2(pkT(l, uv + dx, dx, dy).a - h0, pkT(l, uv + dy, dx, dy).a - h0) * PK_D[l]; } // relief of the upper layer only (screen derivatives came out in 2 x 2 blocks)
}`;
const FRAG_LIT = `
{
  // under a roof there is little sky; what lights the rafters is the sun on the ground around them
  float ao = vPc.a; reflectedLight.indirectDiffuse *= (uNtQ > 0.5 ? 0.72 : 1.2) * ao; reflectedLight.indirectSpecular *= ao * ao * 0.6;
  vec3 up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); float dn = 0.55 - 0.45 * dot(normal, up);
  #if NUM_DIR_LIGHTS > 0
    reflectedLight.indirectDiffuse += BRDF_Lambert(material.diffuseColor) * directionalLights[0].color * vec3(1.0, 0.93, 0.78) * max(0.0, dot(directionalLights[0].direction, up)) * dn * (0.1 + 0.62 * (1.0 - ao));
    #if NUM_DIR_LIGHT_SHADOWS == 0
      { float in0 = smoothstep(0.5, 0.86, ao); reflectedLight.directDiffuse *= 0.12 + 0.88 * in0; reflectedLight.directSpecular *= in0; } // phones draw no shadows: the shade under a roof is baked
    #endif
  #endif
}`;
const mats = new Map<string, THREE.Material>();
/** The one material (q: 0 phones on low, 1 medium, 2 high). */
export function parkMaterial(q: number) {
  const key = q > 0 ? 'std' : 'low', got = mats.get(key); layers(q >= 2 ? 512 : q >= 1 ? 384 : 192); if (got) return got;
  const m = q > 0 ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }) : new THREE.MeshLambertMaterial(); m.name = 'park_' + key;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tPk: LAY, tNz: { value: noiseMap() }, uNtQ: ntUniforms().uNtQ });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + VERT_PARS).replace('#include <begin_vertex>', `#include <begin_vertex>
 vPu = uv; vPc = aTint; vPc.rgb *= vPc.rgb; vPm = aLay; vPh = aEdge; vPw = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + FRAG_PARS).replace('#include <map_fragment>', FRAG_MAP)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n if (uNtQ > 0.5) normal = pkBump(-vViewPosition, normal, pkDH, faceDirection);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = pkRough;').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = pkMetal;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>' + FRAG_LIT);
  };
  m.customProgramCacheKey = () => 'park213|' + key; mats.set(key, m); return m;
}

// ---------------------------------------------------------------- geometry
/** What a piece is made of: body layer `a` under coat `b` (tinted `c`), worn off by `w` (0 = intact, 1 = gone). `ao` = open sky 0..1. */
export interface Skin { a: number; b: number; w: number; c: V3; ao?: number; rib?: number }
/** Collects quads into one indexed geometry. Positions are metres in the building's own frame; y = 0 is its average ground. */
export class Kit {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; tint: number[] = []; lay: number[] = []; edge: number[] = []; idx: number[] = [];
  skin: Skin = { a: 0, b: 0, w: 0, c: [1, 1, 1] };
  /** height of the ground / of the wall top here (for the damp foot and the mould runs); null = neither */
  ground: ((x: number, z: number) => number) | null = null; topY: number | null = null;
  private r = rng(seedN++);
  constructor(seed = 0) { if (seed) this.r = rng(seed); }
  get tris() { return this.idx.length / 3; }
  vert(p: V3, n: V3, u: number, v: number, s: Skin = this.skin, w = s.w, ao = s.ao ?? 1, top?: number) {
    this.pos.push(p[0], p[1], p[2]); this.nor.push(n[0], n[1], n[2]); this.uv.push(u, v); this.tint.push(Math.sqrt(Math.min(1, s.c[0])), Math.sqrt(Math.min(1, s.c[1])), Math.sqrt(Math.min(1, s.c[2])), ao); this.lay.push(s.a, s.b, w, (s.rib ?? 0) / 1.2);
    this.edge.push(this.ground ? p[1] - this.ground(p[0], p[2]) : 9, top ?? (this.topY == null ? 9 : this.topY - p[1])); return this.pos.length / 3 - 1;
  }
  /** Four corners, counter-clockwise from outside. uv: u along p0->p1 and v along p0->p3 in metres, or given (4 pairs). `ws` / `aos` = wear / sky per corner. */
  quad(p: [V3, V3, V3, V3], uv?: number[] | null, ws?: number[] | null, aos?: number[] | null, ns?: V3[] | null) {
    const [a, b, c, d] = p, e1 = sub(b, a), e2 = sub(d, a); let n = cross(e1, e2); if (len(n) < 1e-9) n = cross(sub(c, a), e2); n = norm(n);
    if (!uv) { const l1 = len(e1), o = this.r() * 7, q = this.r() * 7, ux = l1 > 1e-6 ? scale(e1, 1 / l1) : norm(sub(c, d)), vx = norm(cross(n, ux)); uv = []; for (const k of p) { const s = sub(k, a); uv.push(o + dot(s, ux), q + dot(s, vx)); } }
    const i = p.map((k, j) => this.vert(k, ns ? ns[j] : n, uv![j * 2], uv![j * 2 + 1], this.skin, ws ? ws[j] : undefined, aos ? aos[j] : undefined)); this.idx.push(i[0], i[1], i[2], i[0], i[2], i[3]);
  }
  tri(a: V3, b: V3, c: V3, ws?: number[]) { const n = norm(cross(sub(b, a), sub(c, a))), ux = norm(sub(b, a)), vx = norm(cross(n, ux)), o = this.r() * 7; const i = [a, b, c].map((k, j) => this.vert(k, n, o + dot(sub(k, a), ux), dot(sub(k, a), vx), this.skin, ws?.[j])); this.idx.push(i[0], i[1], i[2]); }
  /** Beam from p to q: `w` wide, `h` high (along `up`); the grain runs along it. `ends` false leaves the ends open. `bev` = chamfered edges. */
  bar(p: V3, q: V3, w: number, h: number, up: V3 = [0, 1, 0], ends = true, bev = 0) {
    const g = norm(sub(q, p)), L0 = len(sub(q, p)), sd = norm(cross(up, g)), u2 = norm(cross(g, sd)), o = this.r() * 9, a = w / 2, b = h / 2;
    const ring: [number, number][] = bev ? [[a - bev, -b], [a, -b + bev], [a, b - bev], [a - bev, b], [-a + bev, b], [-a, b - bev], [-a, -b + bev], [-a + bev, -b]] : [[a, -b], [a, b], [-a, b], [-a, -b]];
    const at = (k: [number, number], base: V3): V3 => [base[0] + sd[0] * k[0] + u2[0] * k[1], base[1] + sd[1] * k[0] + u2[1] * k[1], base[2] + sd[2] * k[0] + u2[2] * k[1]]; let run = 0;
    // seen along g (towards q) the ring is counter-clockwise with sd to the ... left, so walking it backwards faces out
    for (let i = 0; i < ring.length; i++) { const k0 = ring[i], k1 = ring[(i + 1) % ring.length], l = Math.hypot(k1[0] - k0[0], k1[1] - k0[1]); this.quad([at(k0, p), at(k1, p), at(k1, q), at(k0, q)], [o + run, o, o + run + l, o, o + run + l, o + L0, o + run, o + L0]); run += l; }
    if (ends) { const e = bev ? [[a - bev, -b], [a - bev, b], [-a + bev, b], [-a + bev, -b]] as [number, number][] : ring; this.quad([at(e[3], p), at(e[2], p), at(e[1], p), at(e[0], p)]); this.quad([at(e[0], q), at(e[1], q), at(e[2], q), at(e[3], q)]); }
  }
  /** Upright box: centre (x, z), y0..y1, size sx * sz, turned by `rot` (rad). */
  box(x: number, z: number, y0: number, y1: number, sx: number, sz: number, rot = 0, bev = 0) { this.bar([x, y0, z], [x, y1, z], sx, sz, [Math.sin(rot), 0, Math.cos(rot)], true, bev); }
  /** Rough stone: a box with its corners knocked about. */
  stone(c: V3, sx: number, sy: number, sz: number, rot: number, r: () => number) {
    const k = Math.cos(rot), s = Math.sin(rot), P: V3[] = [];
    for (const y of [-0.5, 0.5]) for (const [x, z] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { const f = y > 0 ? 0.72 + 0.24 * r() : 0.9 + 0.2 * r(), g = y > 0 ? 0.72 + 0.24 * r() : 0.9 + 0.2 * r(), a = x * sx * f, b = z * sz * g; P.push([c[0] + a * k + b * s, c[1] + (y + (r() - 0.5) * 0.22) * sy, c[2] - a * s + b * k]); }
    const o = this.r() * 9, q = (i: number, j: number, m: number, l: number, a: number, b: number) => this.quad([P[i], P[j], P[m], P[l]], [o, o, o + a, o, o + a, o + b, o, o + b]);
    q(4, 7, 6, 5, sz, sx); q(1, 0, 4, 5, sx, sy); q(2, 1, 5, 6, sz, sy); q(3, 2, 6, 7, sx, sy); q(0, 3, 7, 4, sz, sy);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), n = this.pos.length / 3; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.nor), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.uv), 2));
    const t = new Uint8Array(n * 4), l = new Uint8Array(n * 4); for (let i = 0; i < n * 4; i++) { t[i] = Math.max(0, Math.min(255, Math.round(this.tint[i] * 255))); l[i] = i % 4 < 2 ? this.lay[i] * 16 : Math.max(0, Math.min(255, Math.round(this.lay[i] * 255))); }
    g.setAttribute('aTint', new THREE.BufferAttribute(t, 4, true)); g.setAttribute('aLay', new THREE.BufferAttribute(l, 4, true)); g.setAttribute('aEdge', new THREE.BufferAttribute(new Float32Array(this.edge), 2));
    g.setIndex(new THREE.BufferAttribute(n > 65535 ? new Uint32Array(this.idx) : new Uint16Array(this.idx), 1)); g.computeBoundingSphere(); return g;
  }
  mesh(q: number, name: string) { const m = new THREE.Mesh(this.geometry(), parkMaterial(q)); m.name = name; m.castShadow = m.receiveShadow = true; return m; }
}
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
