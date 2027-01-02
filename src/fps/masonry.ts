// t213: El Morro's walls up close (medium and high; low keeps the plain scan): squared sandstone in courses, each block its own shade of
// grey-brown or buff, recessed joints, black algae running down from the wall heads, bleached remains of the lime render, moss and small
// ferns in the joints and a damp, earth-splashed foot. One function for the lidar walls (morro3d), the rebuilt faces (morroWalls) and the
// built set pieces (morro93), so neighbouring walls are the same stone.
import * as THREE from 'three';
import { NT_GLSL, ntBumpChunk, ntUniforms } from './antiTile';
import { groundTier } from './groundDetail';
import { msGlsl, msUniforms } from './mapsynth';
import { assetUrl } from '../assetUrl';

/** t212: the walls are laid in rough courses of sandstone blocks, not poured rubble: x = this block's shade, y = mortar joint (fades out
 *  with distance). `p` = metres along and up the wall, `w` = 0..1 noise that keeps the lines from being ruler-straight. */
export const ASHLAR_GLSL = `
float ashH(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
vec2 ashCell = vec2(0.0);   // t213: which block (for its hue)
vec2 ashlarA(vec2 p, float w, float aa) {
  p += (w - 0.5) * vec2(0.10, 0.07);
  float r = floor(p.y / 0.44), fy = fract(p.y / 0.44), bw = 0.78 + 0.5 * ashH(vec2(r, 3.0)), x = p.x / bw + ashH(vec2(r, 7.0)) * 5.0, c = floor(x), fx = fract(x);
  float d = min(min(fx, 1.0 - fx) * bw, min(fy, 1.0 - fy) * 0.44) - 0.012 * w; ashCell = vec2(c, r);
  return vec2(0.88 + 0.24 * ashH(vec2(c, r)), (1.0 - smoothstep(0.004, 0.026 + aa, d)) / (1.0 + aa * 22.0));
}
vec2 ashlar(vec2 p, float w) { return ashlarA(p, w, max(fwidth(p.x), fwidth(p.y))); }
`;

/** Needs NT_GLSL, msGlsl(true) for `t_st` (MapSynth's stone face), ASHLAR_GLSL and `t_pl` (mr_ochre). Leaves the relief in ntWS (height slope per pixel). */
export const MASONRY_GLSL = `
#ifndef MS_INC
#define MS_INC
uniform float uAge;      // 1 = El Morro's sea-blackened walls, 0 = as quarried
vec2 ntWS = vec2(0.0);   // height slope of the last masonry() / wallCol()
/** p = metres along / up the wall (dx, dy its screen steps), up = metres above the ground in front, dn = metres below the wall head */
vec3 masonry(vec2 p, vec2 dx, vec2 dy, float up, float dn) {
  float aa = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y));
  float n1 = ntN(p / vec2(7.0, 5.0) + 1.3), n2 = ntN(p / vec2(1.9, 1.5) + 5.1), n3 = ntN(p * 5.3 + 2.2), n4 = ntN(p * 21.0);
  vec3 st = ntTexG(t_st, p / 3.4, dx / 3.4, dy / 3.4, NT_UPRIGHT).rgb; ntWS = ntSlope(t_st) * 0.75;
  float wv = n2 * 0.6 + n3 * 0.4; vec2 bl = ashlarA(p, wv, aa); float hb = ashH(ashCell + 11.0), hc = ashH(ashCell + 57.0), sl = ntLum(st);
  // grey-brown weathered sandstone; every block keeps a little of its own colour, some are clearly buffer
  vec3 c = mix(vec3(sl), st, 0.42) * 0.62 + vec3(0.126, 0.115, 0.093);
  c *= mix(vec3(0.97, 0.975, 0.96), vec3(1.10, 1.0, 0.80), smoothstep(0.45, 0.95, hb * 0.7 + n1 * 0.45)) * mix(1.0, bl.x + (hc - 0.5) * 0.2, 0.9) * (0.80 + 0.36 * n1) * (0.88 + 0.24 * n4);
  // what is left of the lime render: thin bleached sheets that broke off along ragged edges
  float rn = n1 * 0.46 + n2 * 0.27 + n3 * 0.17 + n4 * 0.05 + (sl - 0.3) * 0.22, lime = smoothstep(0.605, 0.618 + aa, rn) * smoothstep(0.25, 0.9, up);
  if (lime > 0.0) { float pl = ntLum(ntTexG(t_pl, p / 2.6, dx / 2.6, dy / 2.6, NT_UPRIGHT).rgb); c = mix(c, vec3(0.47, 0.435, 0.355) * (0.55 + pl * 1.9), lime * 0.86); }
  c *= 1.0 - 0.3 * smoothstep(0.014, 0.0, abs(rn - 0.602)) * step(0.25, up);
  float jt = bl.y * (1.0 - lime * 0.9), jd = jt * (0.7 + 0.6 * n3);
  c = mix(c, vec3(0.085, 0.078, 0.062), clamp(jd, 0.0, 1.0) * 0.62);
#if GRICH > 1
  if (uNtBump > 0.0 && aa < 0.05) { vec2 h2 = vec2(ashlarA(p + dx, wv, aa).y, ashlarA(p + dy, wv, aa).y); ntWS -= (h2 - bl.y) * (1.0 - lime) * 0.011 / uNtBump; }   // joints sit ~1 cm back
#endif
  // black algae: starts at the wall head and under ledges, runs down in tongues of uneven length
  float col = ntN(vec2(p.x * 1.25, p.y * 0.07 + 3.0)) * 0.55 + ntN(vec2(p.x * 5.1, p.y * 0.16)) * 0.45, len = 0.9 + 6.5 * ntN(vec2(p.x * 0.42 + 9.0, 1.5));
  float run = smoothstep(0.42, 0.72, col + 0.10 * (n3 - 0.5)) * exp(-max(dn, 0.0) / len) + 0.5 * exp(-max(dn, 0.0) * 2.2) * n2;
  c = mix(c, c * 0.2 + vec3(0.012, 0.0135, 0.011), clamp(run, 0.0, 1.0) * 0.74);
  // Jan 2027, after the photos: three centuries of salt and rain. Most of the face is near black, streaked from top to bottom; between the
  // streaks the old ochre and bone-coloured render still shows, more of it lower down and in the lee
  if (uAge > 0.0) { float s1 = ntN(vec2(p.x * 0.62 + 4.0, p.y * 0.05)), s2 = ntN(vec2(p.x * 2.3, p.y * 0.13 + 6.0)), s3 = ntN(vec2(p.x * 7.0, p.y * 0.5)), bg = ntN(p / vec2(9.0, 5.5) + 17.0) * 0.62 + ntN(p / vec2(2.6, 1.9) + 31.0) * 0.38;
    float k = s1 * 0.22 + s2 * 0.18 + s3 * 0.10 + bg * 0.50 + 0.10 * exp(-max(dn, 0.0) / 5.0), blk = smoothstep(0.33, 0.58, k), och = smoothstep(0.50, 0.36, k) * smoothstep(0.42, 0.62, n2 * 0.5 + bg * 0.5);
    vec3 old = mix(mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))), 0.45) * vec3(0.84, 0.77, 0.68), vec3(0.46, 0.33, 0.19) * (0.55 + 0.75 * n3) * (0.7 + 0.6 * sl), och * 0.55);
    c = mix(c, mix(old, c * vec3(0.27, 0.265, 0.25) + vec3(0.010, 0.0105, 0.009), blk), uAge); }
  // the foot: damp, stained by splashed earth, moss creeping up the joints
  float ft = smoothstep(1.7, 0.0, up + (n2 - 0.5) * 1.5); c *= mix(vec3(1.0), vec3(0.62, 0.61, 0.55), ft);
  c = mix(c, vec3(0.20, 0.155, 0.10) * (0.7 + 0.5 * n4), smoothstep(0.34, 0.0, up + (n3 - 0.5) * 0.3) * 0.7);
  float ms = clamp(ft * 0.75 + 0.42 * smoothstep(0.55, 0.75, n1), 0.0, 1.0) * smoothstep(0.42, 0.66, n3 * 0.5 + n2 * 0.25 + jt * 0.35);
  c = mix(c, mix(vec3(0.055, 0.068, 0.022), vec3(0.12, 0.15, 0.045), n4), ms * 0.62);
  // ferns and weeds rooted in the bed joints
  { vec2 q = vec2(p.x / 1.15, p.y / 0.44 + (wv - 0.5) * 0.16), id = floor(vec2(q.x, q.y + 0.5)); float h = ashH(id + 23.0);
    if (up < 30.0 && h > 0.915 - 0.13 * ft) { vec2 f = vec2(fract(q.x) - 0.3 - 0.4 * ashH(id + 5.0), q.y - id.y) * vec2(1.15, 0.44); float r = 0.07 + 0.11 * ashH(id + 91.0), a = atan(f.x, f.y + 0.02), d = length(f * vec2(1.0, f.y > 0.0 ? 0.85 : 1.35)) / r;
      float leaf = smoothstep(0.0, 0.25, 1.05 - d - 0.5 * abs(sin(a * 6.0 + h * 40.0)) * smoothstep(0.2, 1.0, d)) * smoothstep(0.09, 0.03, aa);
      c = mix(c * (1.0 - 0.35 * smoothstep(1.5, 0.7, d) * smoothstep(0.09, 0.03, aa)), mix(vec3(0.030, 0.046, 0.014), vec3(0.095, 0.125, 0.038), clamp(1.0 - d * 0.7 + (n4 - 0.5), 0.0, 1.0)), leaf * 0.85); } }
  return c * ntMacro(p * vec2(1.0, 1.6));
}
/** A wall somewhere in the world: laid out along the nearest of 16 compass directions, so a face gets ONE set of blocks (two blended
 *  projections drew every diagonal wall double). n = the wall's direction, wdx / wdy = screen steps of the world position. */
vec3 masonryAt(vec3 wp, vec3 wdx, vec3 wdy, vec2 n, float up, float dn) {
  float a = atan(n.x, n.y) * 2.5464791, k = floor(a + 0.5), f = a - k, w = smoothstep(0.40, 0.5, abs(f)) * 0.5;
  vec3 c = vec3(0.0), V = normalize(cameraPosition - wp); vec2 s0 = vec2(0.0);
  for (int i = 0; i < 2; i++) {   // (a loop, so the wall is in the program once: it is the longest part of it)
    float kk = i == 0 ? k : k + sign(f), wi = i == 0 ? 1.0 - w : w; if (i == 1 && w <= 0.02) { c /= 1.0 - w; s0 /= 1.0 - w; break; }
    float t = kk / 2.5464791; vec2 u = vec2(cos(t), -sin(t)); msPar = vec2(dot(V.xz, u), V.y) / max(abs(dot(V.xz, vec2(u.y, -u.x))), 0.4);   // depth in the stone (mapsynth.ts)
    c += masonry(vec2(dot(wp.xz, u) + mod(kk, 16.0) * 3.7, wp.y), vec2(dot(wdx.xz, u), wdx.y), vec2(dot(wdy.xz, u), wdy.y), up, dn) * wi; s0 += ntWS * wi;
  }
  ntWS = s0;
  return c;
}
#endif
`;

/** How weathered the built masonry is: set when a map's walls go up (El Morro 1, Isla de Cabras 0). */
export const AGE = { value: 0 };
let skins: Record<string, THREE.Texture> | null = null;
function skinTex(n: string) {
  skins ??= {}; if (skins[n]) return skins[n];
  const t = new THREE.TextureLoader().load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (skins[n] = t);
}
/** How a masonry pixel takes light, on the lidar walls' Lambert material and on standard ones alike: sky from the hemisphere light, lifted to
 *  about what the photo sky gives everything else (t212), and a touch less sun. Goes after '#include <lights_fragment_end>'; k = how much of the pixel is wall. */
export const wallLight = (k: string) => `reflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(3.4, 3.25, 3.05), ${k}); reflectedLight.directDiffuse *= 1.0 - 0.13 * ${k};`;
/** Give a standard material the masonry skin on medium / high; on low it keeps the look it was made with.
 *  Default: laid out by the mesh's uv (1 = 3.4 m) with a vec2 `aUD` attribute (metres above the ground, below the wall head).
 *  `world`: laid out by world position and normal, for merged boxes and slabs.
 *  t213: lit exactly like the lidar walls. As plain standard materials they took the photo sky instead of the hemisphere light, and at night the
 *  rebuilt faces stood out yellow between blue walls. */
export function masonrySkin<M extends THREE.MeshStandardMaterial>(m: M, o: { gain?: number; world?: boolean; /** a stone of its own on the same lighting (world layout only): GLSL that leaves its relief in ntWS, and the call that returns the colour */ own?: { key: string; glsl: string; call: string; uniforms: Record<string, THREE.IUniform> } } = {}): M {
  const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m), gain = (o.gain ?? 1).toFixed(3);
  m.onBeforeCompile = (sh, r) => {
    const tier = groundTier(); if (!tier) { prev.call(m, sh, r); return; }
    Object.assign(sh.uniforms, ntUniforms(), msUniforms()); if (o.own) Object.assign(sh.uniforms, o.own.uniforms); else { sh.uniforms.t_pl = { value: skinTex('mr_ochre') }; sh.uniforms.uAge = AGE; }
    const io = o.world ? 'varying vec3 vMsN; varying vec3 vMsW;' : 'varying vec3 vMsW; varying vec2 vUD;';
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + io + (o.world ? '' : ' attribute vec2 aUD;'))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvMsW = (modelMatrix * vec4(transformed, 1.0)).xyz; ' + (o.world ? 'vMsN = mat3(modelMatrix) * objectNormal;' : 'vUD = aUD;'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n#define GRICH ${tier}\n${io}\n${o.own ? '' : 'uniform sampler2D t_pl;'}` + NT_GLSL + msGlsl(true) + (o.own ? o.own.glsl : ASHLAR_GLSL + MASONRY_GLSL))
      .replace('#include <lights_fragment_maps>', '').replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${wallLight('1.0')} reflectedLight.directSpecular *= 0.0;`)
      .replace('#include <map_fragment>', `ntBegin(vMsW);\n{\n vec3 wx = dFdx(vMsW), wy = dFdy(vMsW);` + (o.own ? `
  vec3 n = normalize(vMsN);
  diffuseColor.rgb = ${o.own.call};` : o.world ? `
  vec3 n = normalize(vMsN); float ld = 2.5 + 5.0 * ntN(vMsW.xz / 2.7);
  diffuseColor.rgb = (abs(n.y) > 0.7 ? masonry(vMsW.xz, wx.xz, wy.xz, 40.0, 5.0) : masonryAt(vMsW, wx, wy, n.xz, 40.0, ld)) * ${gain};` : `
  diffuseColor.rgb = masonry(vMapUv * 3.4, dFdx(vMapUv) * 3.4, dFdy(vMapUv) * 3.4, vUD.x, vUD.y) * ${gain};`) + `\n ntDH += ntWS;\n}`);
    sh.fragmentShader = ntBumpChunk(sh.fragmentShader);
  };
  m.customProgramCacheKey = () => { const t = groundTier(); return t ? `masonry${t}|${o.own?.key ?? (o.world ? 'w' : 'u')}|${gain}` : key(); };
  m.needsUpdate = true; return m;
}
