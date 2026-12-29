// The natural surfaces of El Morro and Isla de Cabras: lawn, sand, leaf litter, paving, dune limestone, mud, wet sand and the faces of the
// fort's blocks. Grown once with MapSynth (scripts/mapsynth/, credits in CREDITS_military.md); the game ships only the pictures.
//  - Two texture arrays hold everything, one layer per material: colour, and "surface" = slope x, slope y, roughness, height. The slopes are
//    worked out from the height here, so no normal maps are downloaded, and one sampler serves what took six.
//  - MS_GLSL gives the no-tile functions of antiTile.ts a second form that takes a layer number instead of a texture. `t_sand` and the others
//    become such numbers, so the ground, fort and masonry shaders read the new surfaces through the calls they already make. Each layer
//    is scaled to the mean of the photo it replaces, so what was tuned for that photo still holds.
//  - Every surface gets relief, a roughness-aware sun highlight and a finer second reading of its own relief right at your feet; with
//    "Terrain detail" on, near ground also shifts with the view as real depth would (parallax).
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { MAPSYNTH } from './mapsynthData';
import { TILE } from './antiTile';

export type TexQ = 256 | 512 | 1024;
/** Layer order. The first five take over the slots of the ground photos in groundTex.ts. */
export const MS_LAYERS = ['lawn', 'sand', 'litter', 'cobble', 'rock', 'mud', 'wetsand', 'wall'] as const;
type V3 = [number, number, number];
/** Linear means of the photos a layer stands in for (groundTex.ts MEAN; mr_coral for the wall). null: a new surface, shown in its own colour. */
const WAS: (V3 | null)[] = [[0.3187, 0.236, 0.1057], [0.2268, 0.1742, 0.1096], [0.1255, 0.0859, 0.049], [0.3016, 0.276, 0.2305], [0.1719, 0.1232, 0.0515], null, null, [0.3548, 0.3061, 0.2171]];
const N = MS_LAYERS.length, D = MS_LAYERS.map((n) => MAPSYNTH[n]);

/** Shared by every material that reads the layers. */
export const MS = { col: { value: null as THREE.DataArrayTexture | null }, surf: { value: null as THREE.DataArrayTexture | null }, par: { value: 0 }, /** relief on every tier but the plainest */ bump: { get value() { return TILE.q.value > 0 ? 0.018 : 0; } } };
const FIX = {
  msMean: { value: D.map((d) => new THREE.Vector3(...d[2])) }, msDim: { value: D.map((d) => new THREE.Vector2(d[0], d[1])) },
  msGain: { value: D.map((d, i) => { const w = WAS[i]; return w ? new THREE.Vector3(w[0] / d[2][0], w[1] / d[2][1], w[2] / d[2][2]) : new THREE.Vector3(1, 1, 1); }) },
};
export function msUniforms() { return { tMsC: MS.col, tMsS: MS.surf, uMsPar: MS.par, uNtBump: MS.bump, ...FIX }; }

function array(data: Uint8Array<ArrayBuffer>, w: number, srgb: boolean) {
  const t = new THREE.DataArrayTexture(data, w, w, N); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = w > 1 ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.generateMipmaps = w > 1; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  if (w > 1) t.onUpdate = () => { (t.image as { data: Uint8Array | null }).data = null; };   // on the graphics card now: give the memory back
  return t;
}
const enc = (c: number) => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
/** One texel per layer: the mean colour, flat. Stands in until the pictures are there (and for good if they never come). */
function flat() {
  const c = new Uint8Array(N * 4), s = new Uint8Array(N * 4); D.forEach((d, i) => { c.set([...d[2].map(enc), 255], i * 4); s.set([128, 128, d[3] * 255, 128], i * 4); });
  return [array(c, 1, true), array(s, 1, false)];
}
async function picture(url: string) { const im = new Image(); im.src = assetUrl(url); await im.decode(); return im; }
const rest = () => new Promise<void>((r) => setTimeout(r, 0));
let turn = 0;
export const msInfo = { size: 0 as TexQ | 0, wanted: 0 as TexQ | 0, failed: '' };

async function load(size: TexQ, mine: number) {
  const pics = await Promise.all(MS_LAYERS.flatMap((n) => [picture(`assets/tex/ms/${n}_c_${size}.webp`), picture(`assets/tex/ms/${n}_s_${size}.webp`)]));
  const px = size * size * 4, C = new Uint8Array(px * N), S = new Uint8Array(px * N), cv = document.createElement('canvas'); cv.width = size * 2; cv.height = size;
  const x = cv.getContext('2d', { willReadFrequently: true })!, m = size - 1;
  for (let l = 0; l < N; l++) {   // a layer at a time, so a running game keeps its frames
    await rest(); if (mine !== turn) return;
    x.drawImage(pics[l * 2], 0, 0, size, size); C.set(x.getImageData(0, 0, size, size).data, px * l);
    await rest(); if (mine !== turn) return;
    x.drawImage(pics[l * 2 + 1], 0, 0, size * 2, size); const g = x.getImageData(0, 0, size * 2, size).data, o = px * l, H = (i: number, j: number) => g[((j & m) * size * 2 + (i & m)) * 4], k = (D[l][1] / 255) * (size / D[l][0]) / 8;   // Sobel, metres per metre
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const a = H(i - 1, j - 1), b = H(i, j - 1), c = H(i + 1, j - 1), d = H(i - 1, j), e = H(i + 1, j), f = H(i - 1, j + 1), h = H(i, j + 1), q = H(i + 1, j + 1);
      const sx = (c + 2 * e + q - a - 2 * d - f) * k, sy = (f + 2 * h + q - a - 2 * b - c) * k, r = 127 / Math.sqrt(1 + sx * sx + sy * sy), p = o + (j * size + i) * 4;
      S[p] = 128 + sx * r; S[p + 1] = 128 + sy * r; S[p + 2] = g[(j * size * 2 + i + size) * 4]; S[p + 3] = g[(j * size * 2 + i) * 4];
    }
  }
  const old = [MS.col.value, MS.surf.value]; MS.col.value = array(C, size, true); await rest(); if (mine !== turn) return; MS.surf.value = array(S, size, false); msInfo.size = size;
  for (const t of old) t?.dispose();
}
/** Called as a first-person world is built. High starts with the small set and fetches the large one behind it. */
export function startMapSynth(size: TexQ, parallax: boolean) {
  const mine = ++turn; MS.col.value?.dispose(); MS.surf.value?.dispose(); [MS.col.value, MS.surf.value] = flat(); MS.par.value = parallax ? 1 : 0; msInfo.size = 0; msInfo.wanted = size; msInfo.failed = '';
  const go = (s: TexQ) => load(s, mine).catch((e) => { if (mine === turn) { msInfo.failed = String(e); console.warn('mapsynth textures', s, e); } });
  return size === 1024 ? go(256).then(() => { if (mine === turn) void go(1024); }) : go(size);
}
export const msTurn = () => turn;
/** Frees the pictures of the world that got `mine` from msTurn(), unless a newer world has taken over. */
export function stopMapSynth(mine: number) { if (mine !== turn) return; turn++; for (const t of [MS.col, MS.surf]) { t.value?.dispose(); t.value = null; } }

/** The relief of a tree's bark as a normal map, from its height picture; flat until that has loaded. */
export function barkRelief(): THREE.Texture {
  const n = 512, cv = document.createElement('canvas'); cv.width = cv.height = 1; const t = new THREE.CanvasTexture(cv), c0 = cv.getContext('2d')!; c0.fillStyle = 'rgb(128,128,255)'; c0.fillRect(0, 0, 1, 1);
  void picture(`assets/tex/ms/bark_s_${n}.webp`).then((im) => {
    const w = document.createElement('canvas'); w.width = n * 2; w.height = n; const x = w.getContext('2d', { willReadFrequently: true })!; x.drawImage(im, 0, 0); const g = x.getImageData(0, 0, n, n).data, out = new ImageData(n, n), o = out.data, k = (MAPSYNTH.bark[1] / 255) * (n / MAPSYNTH.bark[0]) / 2, H = (i: number, j: number) => g[((j & (n - 1)) * n + (i & (n - 1))) * 4];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const sx = (H(i + 1, j) - H(i - 1, j)) * k, sy = (H(i, j + 1) - H(i, j - 1)) * k, r = 127 / Math.sqrt(1 + sx * sx + sy * sy), p = (j * n + i) * 4; o[p] = 128 - sx * r; o[p + 1] = 128 + sy * r; o[p + 2] = 128 + r; o[p + 3] = 255; }
    t.dispose(); cv.width = cv.height = n; cv.getContext('2d')!.putImageData(out, 0, 0); t.needsUpdate = true;
  }).catch((e) => console.warn('bark relief', e));
  return t;
}

const SLOT = ['t_grass', 't_sand', 't_dirt', 't_cobble', 't_rock', 't_mud', 't_wet'];
/** Goes right after NT_GLSL. `wall`: also hand the masonry its layer (as t_st). */
export const msGlsl = (wall: boolean) => `
#ifndef MSYN
#define MSYN
uniform highp sampler2DArray tMsC, tMsS; uniform vec3 msMean[${N}], msGain[${N}]; uniform vec2 msDim[${N}]; uniform float uMsPar;
${SLOT.map((s, i) => `const int ${s} = ${i};`).join(' ')}${wall ? ' const int t_st = 7;' : ''}
vec2 msPar = vec2(0.0);                 // how far depth shifts what you see: along the surface, metres per metre of depth
float msLR = 0.9, msLH = 0.5;           // roughness and height under the last lookup
float msRo = 0.92, msMud = 0.0;         // this pixel's roughness (for the highlight), and how muddy it is
void msLook(vec3 along, float up) { msPar = along.xy / max(up, 0.4); }
vec4 ntTexG(int l, vec2 uv, vec2 dx, vec2 dy, vec2 rc) {
  float z = float(l); ntCu = uv; ntCx = dx; ntCy = dy; vec3 c = vec3(0.0), mu = msMean[l];
  if (uNtQ < 0.5) return vec4(textureGrad(tMsC, vec3(uv, z), dx, dy).rgb * msGain[l], 1.0);
  // which cells of the pattern this pixel lies in, and how much of each: three on high, two on medium
  vec3 w; vec2 b = vec2(0.0); float s = 0.0, k0 = 0.0; bool hex = uNtQ > 1.5;
  if (hex) {
    vec2 st = uv * 1.7, sk = vec2(st.x - 0.57735027 * st.y, 1.15470054 * st.y); b = floor(sk); vec3 tq = vec3(fract(sk), 0.0); tq.z = 1.0 - tq.x - tq.y;
    s = step(0.0, -tq.z); float s2 = 2.0 * s - 1.0; w = pow(max(vec3(-tq.z * s2, s - tq.y * s2, s - tq.x * s2), 0.0), vec3(rc.y)); w /= max(w.x + w.y + w.z, 1e-5);
  } else { float k = ntN(uv * 0.45) * 7.0; k0 = floor(k); float m = smoothstep(0.25, 0.75, k - k0); w = vec3(1.0 - m, m, 0.0); }
  vec2 par = hex ? msPar * (msDim[l].y / msDim[l].x * uMsPar * smoothstep(11.0, 5.0, ntDist)) : vec2(0.0); bool deep = dot(par, par) > 1e-9; float best = -1.0, tw = 0.0;
  for (int i = 0; i < 3; i++) {
    float wi = i == 0 ? w.x : i == 1 ? w.y : w.z; if (wi < (hex ? 0.04 : 0.12)) continue;   // cells that hardly show are not read
    vec2 u, ux = dx, uy = dy, p = par;
    if (hex) { vec2 cell = b + (i == 0 ? vec2(s) : i == 1 ? vec2(s, 1.0 - s) : vec2(1.0 - s, s)); float h = ntH(cell), h2 = ntH(cell + 19.19), a = (h - 0.5) * 6.2831853 * rc.x, k = 0.9 + 0.2 * ntH(cell + 47.7);
      mat2 R = mat2(cos(a), sin(a), -sin(a), cos(a)) * k; u = R * uv + vec2(h2, fract(h2 * 7.13 + h)); ux = R * dx; uy = R * dy; p = R * par; }
    else u = uv + sin(vec2(3.0, 7.0) * (k0 + float(i)));
    if (deep) { vec2 u0 = u; float d = 0.0; for (int j = 0; j < 2; j++) { d = mix(1.0 - textureGrad(tMsS, vec3(u, z), ux, uy).a, d, float(j) * 0.4); u = u0 - p * d; } }   // to where the line of sight meets the relief
    c += textureGrad(tMsC, vec3(u, z), ux, uy).rgb * wi; tw += wi; if (wi > best) { best = wi; ntCu = u; ntCx = ux; ntCy = uy; }
  }
  c /= max(tw, 1e-3); if (hex) c = clamp(mu + (c - mu) * mix(1.0, inversesqrt(max(dot(w, w), 1e-3)), 0.8), 0.0, 1.0);
  float far = smoothstep(uNtFar * 0.5, uNtFar, ntDist);
  if (far > 0.001 && hex) c = mix(c, textureGrad(tMsC, vec3(uv * 0.43 + 0.29, z), dx * 0.43, dy * 0.43).rgb, far * 0.3);
  return vec4(c * msGain[l], 1.0);
}
vec4 ntTex(int l, vec2 uv, vec2 rc) { return ntTexG(l, uv, dFdx(uv), dFdy(uv), rc); }
/** Real slopes where the photos had to guess them from brightness; plus, on high, the same relief five times finer close to the eye. */
vec2 ntSlope(int l) {
  vec4 s = textureGrad(tMsS, vec3(ntCu, float(l)), ntCx, ntCy); msLR = s.b; msLH = s.a; if (uNtBump <= 0.0) return vec2(0.0);
  vec2 g = (s.xy - 0.50196) * 2.008; g *= msDim[l].x / sqrt(max(1.0 - dot(g, g), 0.05)); float n = smoothstep(6.0, 1.5, ntDist);
  if (n > 0.0 && uNtQ > 1.5) { vec4 f = textureGrad(tMsS, vec3(ntCu * 5.3 + 0.37, float(l)), ntCx * 5.3, ntCy * 5.3); g += (f.xy - 0.50196) * 2.008 * msDim[l].x * 0.4 * n; msLR = clamp(msLR + (0.5 - f.a) * 0.16 * n, 0.05, 1.0); }
  return vec2(dot(g, ntCx), dot(g, ntCy)) / uNtBump;
}
vec3 ntTri(int l, vec3 p, vec3 n, float sc, vec2 rc) {
  vec3 px = dFdx(p) / sc, py = dFdy(p) / sc, q = p / sc, V = normalize(cameraPosition - p), w = abs(n); vec2 keep = msPar;
  w *= w; w *= w; w /= max(w.x + w.y + w.z, 1e-5); vec3 c = vec3(0.0); float tw = 0.0, ro = 0.0; ntTS = vec2(0.0);
  for (int i = 0; i < 3; i++) {
    float wi = i == 0 ? w.x : i == 1 ? w.y : w.z; if (wi < 0.06) continue; vec2 u, ux, uy;
    if (i == 0) { u = q.zy; ux = px.zy; uy = py.zy; msPar = V.zy / max(abs(V.x), 0.4); } else if (i == 1) { u = q.xz; ux = px.xz; uy = py.xz; msPar = V.xz / max(abs(V.y), 0.4); } else { u = q.xy; ux = px.xy; uy = py.xy; msPar = V.xy / max(abs(V.z), 0.4); }
    c += ntTexG(l, u, ux, uy, rc).rgb * wi; ntTS += ntSlope(l) * wi; ro += msLR * wi; tw += wi;
  }
  msPar = keep; tw = max(tw, 1e-4); ntTS /= tw; msLR = ro / tw; return c / tw;
}
/** A layer in its own colour, not the old photo's. */
vec3 msOwn(int l, vec2 p, vec2 gx, vec2 gy) { float t = msDim[l].x; return ntTexG(l, p / t, gx / t, gy / t, NT_ORGANIC).rgb / msGain[l]; }
#endif
`;

/** The photo's grass, sand, earth and paving: only the two strongest are looked up (weights and `gx`, `gy` from groundTex.ts). */
export const MS_DET = `
  { vec4 w4 = vec4(wG, wSa, wD, wS), used = vec4(0.0);
    for (int i = 0; i < 2; i++) { float m = max(max(w4.x, w4.y), max(w4.z, w4.w)); if (m < (uNtQ > 1.5 ? 0.03 : 0.2)) break; int l = m == w4.x ? 0 : m == w4.y ? 1 : m == w4.z ? 2 : 3; vec4 pick = vec4(l == 0, l == 1, l == 2, l == 3); float sc = dot(pick, vec4(2.6, 3.2, 2.8, 2.4));
      det += gdet(l, m_grass * pick.x + m_sand * pick.y + m_dirt * pick.z + m_cobble * pick.w, uv / sc, gx / sc, gy / sc, l == 3 ? NT_STONES : NT_ORGANIC, m) * m; used += pick * m; w4 *= 1.0 - pick; }
    wG = used.x; wSa = used.y; wD = used.z; wS = used.w; }`;
/** What the two maps' ground gains on top of the photo's grass, sand, earth and paving (medium and up; goes in at the end of the ground block).
 *  The shore turns to sand and, where the last wave ran, to packed wet sand; inland, fallen leaves gather under the trees and where the lawn
 *  thins out; standing water leaves mud round it; rock shows on every steep bank. New surfaces win where they stand higher, not by a soft fade. */
export const MS_LAND = `
{
  float hS = vGW.y - uSea, lA = ntLum(gdA), level = smoothstep(0.80, 0.93, vGNy) * (1.0 - wW) * (1.0 - gdSkip) * (1.0 - gdEdge), grn = smoothstep(-0.03, 0.05, gdA.g - gdA.r);
  vec2 q = vGW.xz, dh; vec3 c; float n = ntN(q / 5.1 + 11.0) * 0.55 + ntN(q / 1.4 + 4.0) * 0.30 + ntN(q * 2.9) * 0.15, k;
  // rock on steep banks and cliffs outside the fort, in its own warm grey with the photo's light and shade
  k = smoothstep(0.80, 0.58, vGNy) * (1.0 - wW);
  if (k > 0.002) { c = ntTri(t_rock, vGW, normalize(vGN), 3.1, NT_UPRIGHT) / msGain[4];   // (its beds stay level)
    k = smoothstep(0.0, 0.35, k * 1.35 - (1.0 - msLH) * 0.35); k *= 1.0 - 0.45 * grn * smoothstep(0.5, 0.75, vGNy);
    diffuseColor.rgb = mix(diffuseColor.rgb, c * mix(vec3(1.0), clamp(gdA / max(lA, 0.03), 0.6, 1.5), 0.45) * clamp(0.62 + lA * 1.7, 0.6, 1.25) * ntMacro(q + vGW.y), k); ntDH = mix(ntDH, ntTS, k); msRo = mix(msRo, msLR, k); gdAmb *= 1.0 - k; }
  // shore sand, or leaves inland: whichever is stronger here (one lookup)
  float shore = 1.0 - smoothstep(5.0, 13.0, vWet.x + (n - 0.5) * 8.0), sa = shore * smoothstep(3.4, 1.8, hS) * smoothstep(-0.9, -0.1, hS) * level * (1.0 - 0.75 * grn),
    lf = level * smoothstep(1.6, 3.2, hS) * (1.0 - shore) * smoothstep(0.50, 0.66, n + 0.34 * smoothstep(0.075, 0.03, lA) + 0.10 * (1.0 - abs(grn * 2.0 - 1.0)) - 0.13 * smoothstep(0.7, 1.0, grn) * smoothstep(0.05, 0.10, lA)) * (1.0 - smoothstep(0.03, 0.14, (gdA.g - gdA.r) / max(lA, 0.01)) * smoothstep(0.015, 0.03, lA)) * (1.0 - dryLawn(gdA));   // (a mown lawn has none, a parched one neither)
  k = max(sa, lf);
  if (k > 0.02) { bool sand = sa >= lf; int l = sand ? t_sand : t_dirt; c = msOwn(l, q, gx, gy); dh = ntSlope(l);
    k = sand ? smoothstep(0.1, 0.45, k * 1.2 - (1.0 - msLH) * 0.2) : smoothstep(0.25, 0.42, k * 1.1 - (1.0 - msLH) * 0.45) * 0.95;
    diffuseColor.rgb = mix(diffuseColor.rgb, c * (sand ? vec3(0.80 * clamp(0.7 + lA, 0.75, 1.15) * ntMacro(q)) : vec3(0.80, 0.92, 0.95) * clamp(0.75 + lA * 1.5, 0.75, 1.2)), k); ntDH = mix(ntDH, dh, k); msRo = mix(msRo, msLR, k); }
}`;
/** After the puddles: how much mud lies round them. `damp`, `p` and `lawn` are theirs. */
export const MS_MUD = ' msMud = smoothstep(0.3, 0.7, damp * (1.0 - lawn) * (1.0 - gdSkip) * (1.0 - gdEdge)); msRo = mix(msRo, 0.42, damp * 0.7);';
/** Where the swash wets level ground, packed wet sand; elsewhere the mud (one lookup). Goes in ahead of the wet shore's own darkening; `near` and `wet` are its. */
export const MS_SWASH = `
  { float wk = wet * smoothstep(0.86, 0.95, vGNy) * smoothstep(0.4, 0.9, near) * smoothstep(-0.01, 0.04, diffuseColor.r - diffuseColor.b), mk = max(wk, msMud); msRo = mix(msRo, 0.34, wet * 0.8);
    if (mk > 0.02) { bool ws = wk >= msMud; int l = ws ? t_wet : t_mud; vec3 mc = msOwn(l, vGW.xz, dFdx(vGW.xz), dFdy(vGW.xz)); vec2 md = ntSlope(l);
      diffuseColor.rgb = mix(diffuseColor.rgb, mc * (ws ? 1.15 : 0.85), mk * 0.85); ntDH = mix(ntDH, md, mk); msRo = mix(msRo, msLR * (ws ? 1.0 : 0.8), mk); } }`;

/** Sun highlight by roughness on the ground's Lambert light, shadows included (the light's colour already carries them). A few operations, no texture. */
const SPEC = `
void RE_Direct_Ms( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
  RE_Direct_Lambert( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  float nl = saturate( dot( geometryNormal, directLight.direction ) ), r = clamp( msRo, 0.12, 1.0 ), a2 = r * r * r * r; vec3 h = normalize( directLight.direction + geometryViewDir );
  float nh = saturate( dot( geometryNormal, h ) ), lh = saturate( dot( directLight.direction, h ) ), d = nh * nh * ( a2 - 1.0 ) + 1.00001;
  reflectedLight.directDiffuse += directLight.color * ( nl * 0.04 * RECIPROCAL_PI * min( a2 / ( d * d * max( 0.1, lh * lh ) * ( r * 4.0 + 2.0 ) ), 24.0 ) );
}
#undef RE_Direct
#define RE_Direct RE_Direct_Ms
`;
export function msHighlight(frag: string) { return frag.includes('RE_Direct_Ms') ? frag : frag.replace('#include <lights_lambert_pars_fragment>', '#include <lights_lambert_pars_fragment>' + SPEC); }
