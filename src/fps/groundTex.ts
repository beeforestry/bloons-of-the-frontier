// t46: tiled CC0 detail textures (Poly Haven, see CREDITS_military.md) layered over the painted ground.
// The painted map image stays the macro colour + splat mask, so lanes stay exactly where the 2D route is;
// each pixel is classified (green→grass, warm bright→sand, warm dark→dirt path, grey→cobble, blue→water)
// and modulated by that material's tiled detail (texel / texture mean), so hue is kept but grain is added.
import * as THREE from 'three';
import { assetUrl } from '../assetUrl';
import { NT_GLSL, ntBumpChunk, ntUniforms } from './antiTile';
import { GROUND_GLSL, groundTier } from './groundDetail';
import { MS_DET, MS_LAND, MS_MUD, MS_SWASH, msGlsl, msHighlight, msUniforms } from './mapsynth';

const NAMES = ['grass', 'sand', 'dirt', 'cobble', 'rock'] as const;
// t50 warzone set (Poly Haven CC0): burned_ground_01, dry_ground_01 (cracked), brown_mud — swapped into the same slots
const WAR: Record<string, string> = { grass: 'burned', sand: 'dryground', dirt: 'burned', cobble: 'mud', rock: 'rock' };
// linear-space means of each texture (precomputed) -> detail = texel / mean keeps the painted colour on average
const MEAN: Record<string, [number, number, number]> = {
  grass: [0.3187, 0.236, 0.1057], sand: [0.2268, 0.1742, 0.1096], dirt: [0.1255, 0.0859, 0.049], cobble: [0.3016, 0.276, 0.2305], rock: [0.1719, 0.1232, 0.0515],
  burned: [0.1567, 0.1166, 0.0834], mud: [0.1152, 0.0963, 0.074], dryground: [0.2392, 0.2004, 0.1477],
};
let cache: Record<string, THREE.Texture> | null = null;
export const groundTime = { value: 0 };
/** 2026-11-25 wet shore: shared uniforms for the wet band / spray-soaked rock on detailGround(.., { wet: true }) meshes.
 *  Per-vertex aWet = (metres to open water, spray exposure 0..1) is baked by bakeWet() from the Ocean's shore grids. */
export const WET = {
  on: { value: 1 }, sea: { value: 0 }, time: { value: 0 }, reach: { value: 6 }, bandH: { value: 0.8 }, sprayH: { value: 5 }, algae: { value: 0 },
  sun: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xffe6c4) }, sky: { value: new THREE.Color(0xdde4df) }, gloss: { value: 1 },
  /** t300: how far dry sand by the water is bleached to a pale beach (Isla de Cabras) */ beach: { value: 0 },
};

/** t251 after the rain: puddles on level ground that mirror the photographed sky (`rain` 0..1 = how much is left standing), damp earth round them.
 *  `sky` is the sky photo, `rot` how far the dome is turned, `cover` how much of it shows over the plain gradient `hor` -> `zen`. */
export const PUD = {
  /** t281: how much of a puddle a pixel is goes into the picture's alpha, for the camera pass to mirror the world in it (cinePass.ts) */ ssr: false,
  on: false, rain: { value: 0 }, sky: { value: null as THREE.Texture | null }, rot: { value: 0 }, crop: { value: 0.5 }, cover: { value: 0 },
  tint: { value: new THREE.Color(1, 1, 1) }, hor: { value: new THREE.Color(0xdde4df) }, zen: { value: new THREE.Color(0x5f97cf) },
};
const PUD_GLSL = `
#ifdef GPUD
{
  float hP = vGW.y - uSea, flatK = smoothstep(0.955, 0.988, vGNy) * smoothstep(0.5, 1.0, hP) * smoothstep(0.72, 0.9, uRain + 0.62);
  if (flatK > 0.002) {
    vec2 pq = vGW.xz; float n = ntN(pq / 3.7) * 0.62 + ntN(pq / 1.25 + 7.3) * 0.27 + ntN(pq / 0.34) * 0.11, lvl = mix(0.86, 0.6, uRain);
    float lp = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)), lawn = smoothstep(0.0, 0.03, diffuseColor.g - diffuseColor.r);   // turf drinks it
    n -= lawn * 0.12; float p = smoothstep(lvl, lvl + 0.035, n) * flatK, damp = smoothstep(lvl - 0.2, lvl + 0.01, n) * flatK * (0.35 + 0.65 * uRain);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(lp), diffuseColor.rgb, 1.25) * 0.55, damp);
//#mud
    if (p > 0.002) {
      vec2 rw = (texture2D(t_wn, pq / 1.9 + uTime * vec2(0.021, 0.014)).xy - 0.5) * 0.035; vec3 V = normalize(cameraPosition - vGW), N = normalize(vec3(rw.x, 1.0, rw.y)), R = reflect(-V, N); R.y = abs(R.y);
      float c = cos(uSkyRot), s = sin(uSkyRot); vec2 h = vec2(c * R.x - s * R.z, s * R.x + c * R.z);   // into the dome's own frame
      vec2 suv = vec2(atan(h.y, -h.x) / 6.2831853, 1.0 - acos(clamp(R.y, 0.0, 1.0)) / (3.14159265 * uSkyCrop)); suv.x = fract(suv.x + 1.0);
      vec3 sky = mix(uSkyHor, uSkyZen, pow(R.y, 0.55)); sky = mix(sky, textureLod(tSkyP, suv, 1.0).rgb * uSkyTint, uSkyCover * step(0.0, suv.y));
      float F = 0.03 + 0.77 * pow(1.0 - max(dot(N, V), 0.0), 4.0);
      diffuseColor.rgb *= mix(1.0, 0.5, p); totalEmissiveRadiance += sky * F * p; ntDH *= 1.0 - p; gPud = p;
    }
  }
}
#endif`;

/** `only`: just these. The real maps read MapSynth's surfaces instead of the photos (mapsynth.ts), so there a photo loads only if some prop asks for it. */
function load(war = false, only?: readonly string[]): Record<string, THREE.Texture> {
  const L = new THREE.TextureLoader(), out: Record<string, THREE.Texture> = cache ?? {};
  for (const n of only ?? [...NAMES, 'water_n', ...(war ? ['burned', 'mud', 'dryground'] : [])]) {
    if (out[n]) continue;
    const t = L.load(assetUrl(`assets/tex/${n}.webp`));
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    if (n !== 'water_n') t.colorSpace = THREE.SRGBColorSpace;
    out[n] = t;
  }
  return (cache = out);
}

export function waterNormal(): THREE.Texture { return load(false, ['water_n']).water_n; }

/** t213: bare earth and lawn as two surfaces with a ragged edge, instead of the photo's soft smear between them (medium / high).
 *  gdFoot, gdDamp, gdSkip, gdEdge come from the fort's shader; the plain terrain leaves them at 0. */
const LAND_GLSL = `
  {
    float grey = 1.0 - gdEdge, land = (1.0 - wW * grey) * (1.0 - wS * grey) * (1.0 - smoothstep(0.22, 0.12, sat) * smoothstep(0.24, 0.14, ntLum(gdA)) * grey) * smoothstep(0.55, 0.8, max(vGNy, abs(normalize(cross(dFdx(vGW), dFdy(vGW))).y))) * (1.0 - gdSkip);
    if (land > 0.002) {
      // how green the photo is here, from its hue: 0 on red earth and sand, about a third on the pale paths, 1 on any lawn (green or parched)
      float dry = dryLawn(gdA), veg = smoothstep(-0.42, 0.02, (s.g - s.r) / (mx - mn + 0.02)) * smoothstep(0.08, 0.2, sat); vec2 tf = gdTurf(vGW.xz, veg, gdFoot * 0.14 - 0.02); vec2 dh = vec2(0.0); vec3 e = vec3(0.0);
      vec3 turf = diffuseColor.rgb; float full = smoothstep(0.8, 1.0, veg), gm = 0.9 + 0.25 * ntN(vGW.xz / 5.0);   // towards its edge the turf keeps the lawn's own green: the photo is already bleached by the sand there
      turf = mix(lawnGreen(mix(0.105, dot(turf, vec3(0.2126, 0.7152, 0.0722)), 0.25) * ntLum(det)) * gm, mix(turf, lawnGreen(dot(turf, vec3(0.2126, 0.7152, 0.0722))) * gm, dry * 0.75), full);
      if (tf.x < 0.998) { e = gdEarth(vGW.xz, gdA, gdDamp, gdFoot, dh) * (1.0 - 0.38 * tf.y); }   // darker where the turf's edge stands over it
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(e, turf, tf.x), land); ntDH = mix(ntDH, mix(dh, ntDH, tf.x), land); gdAmb = land * (1.0 - tf.x);
    }
  }`;
/** t213: bare ground in the shade of a wall was close to black next to the wall itself (t212 gave the walls their share of the photo sky): give it some too. */
const GROUND_SKY = 'reflectedLight.indirectDiffuse *= 1.0 + 0.95 * gdAmb;';

/** Patch a Lambert ground material with splat-classified detail. opts.stone boosts grey→cobble (El Morro); opts.slope adds rock on steep terrain. */
export function detailGround(mat: THREE.MeshLambertMaterial, opts: { stone?: number; slope?: boolean; war?: boolean; wet?: boolean; lawn?: boolean; /** MapSynth's surfaces (always on the two real maps) */ ms?: boolean } = {}) {
  const ms = opts.ms || (!!opts.wet && !opts.war), tx = load(!!opts.war, ms ? ['water_n'] : undefined);
  mat.userData.detail = true; mat.userData.ms = ms; if (opts.wet) mat.userData.wet = true;
  if (opts.wet && !opts.war) mat.userData.land = true;   // t213: the real places (El Morro, Isla de Cabras): built-up ground on medium / high (groundDetail.ts)
  mat.onBeforeCompile = (sh) => {
    const tier = groundTier(mat.userData.land);
    if (ms) Object.assign(sh.uniforms, ntUniforms(), msUniforms());
    for (const n of NAMES) { const src = opts.war ? WAR[n] : n; if (!ms) sh.uniforms['t_' + n] = { value: tx[src] }; sh.uniforms['m_' + n] = { value: new THREE.Vector3(...MEAN[src]) }; }
    if (!ms) Object.assign(sh.uniforms, ntUniforms()); sh.uniforms.t_wn = { value: tx.water_n }; sh.uniforms.uTime = groundTime; sh.uniforms.uStone = { value: opts.stone ?? 0.6 };
    if (opts.wet) {
      Object.assign(sh.uniforms, { uWetOn: WET.on, uSea: WET.sea, uWetT: WET.time, uWetReach: WET.reach, uWetBand: WET.bandH, uWetSpray: WET.sprayH, uWetAlgae: WET.algae, uWetSun: WET.sun, uWetSunCol: WET.sunCol, uWetSky: WET.sky, uWetGloss: WET.gloss, uBeach: WET.beach });
      sh.defines = { ...(sh.defines ?? {}), GWET: 1, ...(PUD.on ? { GPUD: 1 } : {}), ...(PUD.on && PUD.ssr ? { GPUDA: 1 } : {}) };
      if (PUD.on) Object.assign(sh.uniforms, { uRain: PUD.rain, tSkyP: PUD.sky, uSkyRot: PUD.rot, uSkyCrop: PUD.crop, uSkyCover: PUD.cover, uSkyTint: PUD.tint, uSkyHor: PUD.hor, uSkyZen: PUD.zen });
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vGW; varying float vGNy; varying vec3 vGN;' + (opts.wet ? '\nattribute vec2 aWet; varying vec2 vWet;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGW = (modelMatrix * vec4(transformed, 1.0)).xyz; vGN = normalize(mat3(modelMatrix) * objectNormal); vGNy = vGN.y;' + (opts.wet ? ' vWet = aWet;' : ''));
    const decl = NAMES.map(n => `${ms ? '' : `uniform sampler2D t_${n}; `}uniform vec3 m_${n};`).join('\n');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vGW; varying float vGNy; varying vec3 vGN; ${decl}${tier ? `\n#define GRICH ${tier}` : ''}${NT_GLSL}${ms ? msGlsl(false) : ''}${tier ? GROUND_GLSL : ''}\nuniform sampler2D t_wn; uniform float uTime; uniform float uStone;
#ifdef GWET
varying vec2 vWet; uniform float uWetOn, uSea, uWetT, uWetReach, uWetBand, uWetSpray, uWetAlgae, uWetGloss, uBeach; uniform vec3 uWetSun, uWetSunCol, uWetSky;
#endif
#ifdef GPUD
float gPud = 0.0; uniform sampler2D tSkyP; uniform float uRain, uSkyRot, uSkyCrop, uSkyCover; uniform vec3 uSkyTint, uSkyHor, uSkyZen;
#endif
// t130: dull yellow-brown pixels of the aerial = dry grass (0..1)
float dryLawn(vec3 a) { float l = dot(a, vec3(0.2126, 0.7152, 0.0722)); return smoothstep(0.015, 0.07, a.r - a.b) * smoothstep(0.5, 0.25, l) * smoothstep(0.02, 0.05, l) * smoothstep(0.08, 0.02, a.r - a.g * 1.15); }
vec3 lawnGreen(float l) { return vec3(l * 0.72, l * 1.2, l * 0.5); }
// anti-tiling (antiTile.ts): cell-varied lookup with explicit gradients (gx, gy = world xz derivatives / metres per tile)
vec3 gnorm(vec3 c, vec3 m) { vec3 r = c / m; float l = dot(c, vec3(.2126,.7152,.0722)) / dot(m, vec3(.2126,.7152,.0722)); return clamp(mix(vec3(l), r, 0.35), 0.25, 2.2); }
vec3 gdet(${ms ? 'int' : 'sampler2D'} t, vec3 m, vec2 uv, vec2 gx, vec2 gy, vec2 rc, float w) { vec3 c = ntTexG(t, uv, gx, gy, rc).rgb; ntDH += ntSlope(t) * w;${ms ? ' msRo += (msLR - 0.92) * w;' : ''} return gnorm(c, m); }
//#gdet_fn
`)
      .replace('#include <map_fragment>', `#include <map_fragment>
{
${tier ? '  gdA = diffuseColor.rgb; gdBegin(vGW.xz);\n' : ''}  vec3 s = sqrt(max(diffuseColor.rgb, 0.0));
  float mx = max(s.r, max(s.g, s.b)), mn = min(s.r, min(s.g, s.b)), sat = (mx - mn) / (mx + 1e-3);
  float wG = smoothstep(0.0, 0.05, s.g - s.r) * smoothstep(-0.02, 0.05, s.g - s.b);
  float wW = smoothstep(0.02, 0.10, s.b - max(s.r, s.g) + 0.04) * (1.0 - wG);
  float wS = (1.0 - smoothstep(0.10, 0.24, sat)) * uStone * (1.0 - wW);
  float lawnK = 0.0;${tier ? ' float wG0 = wG;' : ''}
//#gdet_lawn
  wG = max(wG, lawnK * (1.0 - wW)); wS *= 1.0 - lawnK;   // t208: lawns the fort shader greens later get grass grain, not dirt
  float warm = (1.0 - wG) * (1.0 - wW) * (1.0 - wS);
  float bright = smoothstep(0.55, 0.72, mx);
  float wSa = warm * bright, wD = warm * (1.0 - bright);${ms && tier ? ' { float g = smoothstep(-0.46, -0.24, (s.g - s.r) / (mx - mn + 0.02)) * smoothstep(0.08, 0.2, sat); wG += wD * g; wD *= 1.0 - g; }' : ''}   // MapSynth: a parched lawn still is lawn, not a bed of leaves
  float wR = ${opts.slope && !(ms && tier && opts.wet) ? 'smoothstep(0.86, 0.62, vGNy) * (1.0 - wW)' : '0.0'};
  vec2 uv = vGW.xz, gx = dFdx(uv), gy = dFdy(uv);
  ntBegin(vGW);${ms ? ' { vec3 V = normalize(cameraPosition - vGW); msLook(V.xzy, V.y); }' : ''}
  // only layers with weight are sampled (explicit gradients keep the mips right inside the branches)
  vec3 det = vec3(0.0);
${ms ? MS_DET : `  if (wG > 0.002) det += gdet(t_grass, m_grass, uv / 2.6, gx / 2.6, gy / 2.6, NT_ORGANIC, wG) * wG;
  if (wSa > 0.002) det += gdet(t_sand, m_sand, uv / 3.2, gx / 3.2, gy / 3.2, NT_ORGANIC, wSa) * wSa;
  if (wD > 0.002) det += gdet(t_dirt, m_dirt, uv / 2.8, gx / 2.8, gy / 2.8, NT_ORGANIC, wD) * wD;
  if (wS > 0.002) det += gdet(t_cobble, m_cobble, uv / 2.4, gx / 2.4, gy / 2.4, NT_STONES, wS) * wS;`}
  det = (wG + wSa + wD + wS) > 0.002 ? det / (wG + wSa + wD + wS) : vec3(1.0);
  // steep ground: triplanar rock (no stretching down cliffs / banks)
  if (wR > 0.002) det = mix(det, gnorm(ntTri(t_rock, vGW, normalize(vGN), 4.0, NT_ORGANIC), m_rock), wR);
  det *= mix(ntMacro(vGW.xz), 1.0, wW);   // macro / micro brightness breakup (not on water)
  vec2 wn = texture2D(t_wn, uv / 7.0 + vec2(uTime * 0.018, uTime * 0.011)).xy * 2.0 - 1.0;
  det = mix(det, vec3(1.0 + 0.22 * (wn.x + wn.y)), wW);
  diffuseColor.rgb *= mix(vec3(1.0), det, 0.9);
  ntDH *= (1.0 - wW) / max(wG + wSa + wD + wS, 1e-3);   // relief from the detail only (not the painted map's lane edges), flat on water${tier ? LAND_GLSL : ''}${tier && ms && opts.wet ? MS_LAND : ''}
}
// fixed anchor (own line, nothing after it): morro3d.ts fortMaterial inserts the fort / Cabras floor + wall shading here
//#gdet_end
${ms && tier ? PUD_GLSL.replace('//#mud', MS_MUD) : PUD_GLSL}
#ifdef GWET
{
  // 2026-11-25 wet shore: the swash band above the waterline and the cliff faces the spray soaks are darker,
  // more saturated and glossy (sun glint + sky sheen); El Morro's wave-washed foot gets a dark algae film.
  float hS = vGW.y - uSea;
  vec2 wq = texture2D(t_wn, vGW.xz / 3.3 + vec2(0.0, vGW.y * 0.21)).xy; float nzw = 0.5 + 0.9 * (wq.x - 0.5) + 0.6 * (wq.y - 0.5);
  float near = 1.0 - smoothstep(uWetReach * 0.45, uWetReach, vWet.x + nzw * 1.6);
  float swash = 0.5 + 0.5 * sin(uWetT * 0.75 + nzw * 5.0);
  float band = near * (1.0 - smoothstep(uWetBand * 0.55, uWetBand * (0.85 + 0.45 * nzw) + 0.12 * swash, hS));
  float streak = 0.75 + 0.5 * nzw;  // drip streaks: uneven top edge of the soaked rock
  float spr = vWet.y * (1.0 - smoothstep(uWetSpray * 0.3, uWetSpray * streak, hS)) * smoothstep(-1.2, -0.2, hS);
  float wet = clamp(max(band, smoothstep(0.05, 0.6, spr)), 0.0, 1.0) * uWetOn;
${ms && tier ? MS_SWASH : ''}
  if (uBeach > 0.0) { float sand = smoothstep(0.02, 0.09, diffuseColor.r - diffuseColor.b) * smoothstep(0.0, 0.03, diffuseColor.r - diffuseColor.g) * smoothstep(0.8, 0.94, vGNy) * (1.0 - smoothstep(7.0, 15.0, vWet.x + nzw * 4.0)) * uBeach, lb = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, lb * vec3(1.17, 0.98, 0.72), 0.6) * 1.75 + 0.02, sand); }
  if (wet > 0.002) {
    float lw = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
    vec3 wc = mix(vec3(lw), diffuseColor.rgb, 1.3) * 0.46;
    float alg = uWetAlgae * near * (1.0 - smoothstep(0.15, 0.55 + 0.35 * nzw, hS)) * smoothstep(-1.5, -0.4, hS);
    wc = mix(wc, vec3(0.045, 0.05, 0.032), alg * 0.7);
    diffuseColor.rgb = mix(diffuseColor.rgb, max(wc, 0.0), wet);
    vec3 fn = normalize(cross(dFdx(vGW), dFdy(vGW))); fn *= sign(fn.y + 1e-4);
    vec3 V = normalize(cameraPosition - vGW), R = reflect(-V, fn);
    float fresh = near * (1.0 - smoothstep(0.0, 0.28 + 0.3 * swash, hS)); // the strip the last wave just ran up glistens most
    float gl = wet * uWetGloss * (0.55 + 0.45 * fresh) * (0.6 + 0.4 * nzw) * smoothstep(-0.2, 0.05, hS); // under the water the sea surface does the reflecting
    totalEmissiveRadiance += gl * (uWetSunCol * pow(max(dot(R, uWetSun), 0.0), 48.0) * 0.55 + uWetSky * pow(1.0 - max(dot(fn, V), 0.0), 4.0) * 0.1);
  }
}
#endif`);
    if (opts.wet) sh.fragmentShader = sh.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n#if defined( GPUD ) && defined( GPUDA )\n  gl_FragColor.a = 1.0 - 0.5 * gPud;\n#endif');
    if (tier) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + GROUND_SKY);
    if (opts.lawn && !tier) sh.fragmentShader = sh.fragmentShader.replace('//#gdet_lawn', '  lawnK = dryLawn(diffuseColor.rgb) * smoothstep(0.72, 0.9, vGNy);')   // t208: the coarse terrain around the fort: same green lawn as the fort's own mesh
      .replace('//#gdet_end', '{ float l = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb = mix(diffuseColor.rgb, lawnGreen(l) * (0.9 + 0.25 * ntN(vGW.xz / 5.0)), dryLawn(diffuseColor.rgb) * smoothstep(0.72, 0.9, vGNy) * 0.75); }');
    sh.fragmentShader = ntBumpChunk(sh.fragmentShader); if (ms) sh.fragmentShader = msHighlight(sh.fragmentShader);
  };
  mat.customProgramCacheKey = () => 'gdetntb' + (ms ? 'M' : '') + (opts.slope ? 's' : '') + (opts.war ? 'w' : '') + (opts.wet ? 'W' : '') + (opts.wet && PUD.on ? (PUD.ssr ? 'Q' : 'P') : '') + (opts.lawn ? 'L' : '') + (opts.stone ?? 0.6) + 'g' + groundTier(mat.userData.land);
  mat.needsUpdate = true;
  return mat;
}
export function groundTex(n: string): THREE.Texture { return load(false, [n])[n]; }
