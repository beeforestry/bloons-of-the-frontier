// Anti-tiling ("no-tile") texture sampling for the first-person terrain, fort walls and other large tiled surfaces.
// Inspired by Repetitionless / MicroSplat-style shaders, all procedural (no new art, no extra samplers):
//  - cell variation: a triangle / hex cell grid over texture space; each cell samples the texture with its own random
//    offset, small scale jitter and (for organic textures) rotation, blended across the cell (3 taps, quality 2)
//    or a cheap 2-tap noise-indexed offset blend (quality 1, Inigo Quilez' "texture repetition" technique 3)
//  - distance blend: far away a second, sparser tap of the same texture is mixed in, so the grid stops reading at range
//  - macro / micro noise: ALU-only value noise that lightly modulates brightness over 2–30 m
//  - triplanar: X / Y / Z projections blended by the world normal (cliffs, steep faces), skipping near-zero axes
// Quality (uniform, no recompile): 0 = plain texture lookups (mobile low), 1 = 2 taps, 2 = 3 taps + variance-preserving blend.
//
// Use from a hand-written shader: put NT_GLSL in the fragment's globals (guarded, safe to include twice), call
// ntBegin(worldPos) once at the start of main's block, and replace texture2D(t, uv) with ntTex(t, uv, NT_ORGANIC) etc.
// Bind TILE's uniforms with Object.assign(shader.uniforms, ntUniforms()). For a plain material with a `map`, call antiTile(mat).
import * as THREE from 'three';

/** Shared uniforms (one object for every material, so a quality change applies everywhere without recompiling). */
export const TILE = {
  q: { value: 2 },        // 0 off, 1 two-tap index blend, 2 three-tap cell (hex) variation
  far: { value: 90 },     // metres at which the sparse far tap is fully mixed in (starts at half that)
  macro: { value: 0.09 }, // macro / micro brightness noise amplitude (0 = off)
  bump: { value: 0.018 }, // detail relief: metres of height per unit of relative luminance (0 = off; high quality only); see NT_BUMP
};
const bumpPin = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('bump'); // ?bump=0 / ?bump=0.02 (metres) for A/B
let pinned = false;
{ // ?tile=0|1|2 pins the quality for A/B comparisons (ignores the game's quality tiers and auto-downgrade)
  const p = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('tile');
  if (p === '0' || p === '1' || p === '2') { pinned = true; setTiles(+p, true); }
}
function setTiles(q: number, force = false) {
  if (pinned && !force) return;
  TILE.q.value = q; TILE.macro.value = q <= 0 ? 0 : 0.09; TILE.bump.value = bumpPin !== null && Number.isFinite(+bumpPin) ? +bumpPin : q >= 2 ? 0.018 : 0; // relief on high only (2-3 extra taps)
}
/** Map the first-person quality tier (2 high / 1 medium / 0 low) onto the anti-tiling quality. */
export function setAntiTileQuality(q: number) { setTiles(Math.max(0, Math.min(2, Math.round(q)))); }
export function antiTileQuality() { return TILE.q.value; }
export function ntUniforms() { return { uNtQ: TILE.q, uNtFar: TILE.far, uNtMacro: TILE.macro, uNtBump: TILE.bump }; }

/** Per-texture presets: vec2(rotation amount 0..1, blend sharpness). Rotation only for textures without a direction. */
export const NT_PRESETS = {
  NT_ORGANIC: 'vec2(1.0, 4.0)',   // grass, sand, dirt, rock, earth, concrete: any rotation, soft cell blend
  NT_STONES: 'vec2(1.0, 8.0)',    // irregular cobble / riprap: rotate, but keep stone edges crisp between cells
  NT_UPRIGHT: 'vec2(0.0, 8.0)',   // masonry, plaster, streaks: offset + scale only (courses stay horizontal)
} as const;

export const NT_GLSL = `
#ifndef NT_INC
#define NT_INC
uniform float uNtQ, uNtFar, uNtMacro, uNtBump;
#define NT_ORGANIC ${NT_PRESETS.NT_ORGANIC}
#define NT_STONES ${NT_PRESETS.NT_STONES}
#define NT_UPRIGHT ${NT_PRESETS.NT_UPRIGHT}
float ntDist = 0.0;
// detail relief: the screen-space height gradient (luminance as height: darker crevices lower, lit stone faces higher).
// ntTexG remembers the dominant cell's transformed uv; ntSlope(t) then takes two forward-difference taps there
// (three's dHdxy_fwd), so the relief is per pixel and lines up with the varied albedo. Shaders add ntSlope * weight to ntDH.
vec2 ntDH = vec2(0.0), ntCu = vec2(0.0), ntCx = vec2(0.0), ntCy = vec2(0.0);
float ntLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// three's perturbNormalArb, but in world units: the screen gradients are not normalised, so the slope is
// dH / pixel footprint and the relief fades with distance by itself (no shimmering far bumps)
vec3 ntBumpN(vec3 surf_pos, vec3 n, vec2 dHdxy, float fd) {
  vec3 sx = dFdx(surf_pos), sy = dFdy(surf_pos), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * fd;
  return normalize(abs(det) * n - sign(det) * (dHdxy.x * r1 + dHdxy.y * r2));
}
void ntBegin(vec3 wp) { ntDist = distance(wp, cameraPosition); }
float ntH(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float ntN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ntH(i), ntH(i + vec2(1.0, 0.0)), f.x), mix(ntH(i + vec2(0.0, 1.0)), ntH(i + vec2(1.0)), f.x), f.y); }
// macro (~30 m) + mid (~9 m) + micro (~2 m) brightness factor around 1.0, world metres in
float ntMacro(vec2 p) { if (uNtMacro <= 0.0) return 1.0; float n = ntN(p / 29.0) * 0.55 + ntN(p / 9.0 + 7.3) * 0.3 + ntN(p / 2.3 + 1.7) * 0.15; return 1.0 + (n - 0.5) * 2.0 * uNtMacro; }
vec2 ntRot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
void ntXf(vec2 uv, vec2 dx, vec2 dy, vec2 cell, float rot, out vec2 u, out vec2 ux, out vec2 uy) {
  float h = ntH(cell), h2 = ntH(cell + 19.19), h3 = ntH(cell + 47.7);
  float a = (h - 0.5) * 6.2831853 * rot, k = 0.9 + 0.2 * h3;
  u = ntRot(uv, a) * k + vec2(h2, fract(h2 * 7.13 + h)); ux = ntRot(dx, a) * k; uy = ntRot(dy, a) * k;
}
/** No-tile lookup with explicit gradients (safe inside divergent branches). rc = (rotation 0..1, blend sharpness). */
vec4 ntTexG(sampler2D t, vec2 uv, vec2 dx, vec2 dy, vec2 rc) {
  ntCu = uv; ntCx = dx; ntCy = dy;
  if (uNtQ < 0.5) return textureGrad(t, uv, dx, dy);
  vec4 c;
  if (uNtQ < 1.5) {
    float k = ntN(uv * 0.45) * 7.0, ia = floor(k), f = fract(k);
    vec2 oa = sin(vec2(3.0, 7.0) * ia), ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
    vec4 ca = textureGrad(t, uv + oa, dx, dy), cb = textureGrad(t, uv + ob, dx, dy);
    vec3 d = ca.rgb - cb.rgb; float m = smoothstep(0.2, 0.8, f - 0.1 * (d.x + d.y + d.z));
    c = mix(ca, cb, m); ntCu = uv + (m < 0.5 ? oa : ob);
  } else {
    vec2 st = uv * 1.7, sk = vec2(st.x - 0.57735027 * st.y, 1.15470054 * st.y);   // skewed triangle grid (~0.6-tile cells)
    vec2 b = floor(sk); vec3 tq = vec3(fract(sk), 0.0); tq.z = 1.0 - tq.x - tq.y;
    float s = step(0.0, -tq.z), s2 = 2.0 * s - 1.0;
    vec3 w = vec3(-tq.z * s2, s - tq.y * s2, s - tq.x * s2);
    vec2 u1, x1, y1, u2, x2, y2, u3, x3, y3;
    ntXf(uv, dx, dy, b + vec2(s, s), rc.x, u1, x1, y1); ntXf(uv, dx, dy, b + vec2(s, 1.0 - s), rc.x, u2, x2, y2); ntXf(uv, dx, dy, b + vec2(1.0 - s, s), rc.x, u3, x3, y3);
    vec4 c1 = textureGrad(t, u1, x1, y1), c2 = textureGrad(t, u2, x2, y2), c3 = textureGrad(t, u3, x3, y3);
    w = pow(max(w, 0.0), vec3(rc.y)); w /= max(w.x + w.y + w.z, 1e-5);
    if (w.x >= w.y && w.x >= w.z) { ntCu = u1; ntCx = x1; ntCy = y1; } else if (w.y >= w.z) { ntCu = u2; ntCx = x2; ntCy = y2; } else { ntCu = u3; ntCx = x3; ntCy = y3; }
    c = c1 * w.x + c2 * w.y + c3 * w.z;
    vec4 mu = textureLod(t, uv, 12.0);   // the last mip = the texture's mean: keep the contrast where cells average out
    c = clamp(mu + (c - mu) * mix(1.0, inversesqrt(max(dot(w, w), 1e-3)), 0.8), 0.0, 1.0);
  }
  float far = smoothstep(uNtFar * 0.5, uNtFar, ntDist);
  if (far > 0.001) c = mix(c, textureGrad(t, uv * 0.43 + 0.29, dx * 0.43, dy * 0.43), far * 0.3);
  return c;
}
vec4 ntTex(sampler2D t, vec2 uv, vec2 rc) { return ntTexG(t, uv, dFdx(uv), dFdy(uv), rc); }
/** Height slope of the last ntTexG / ntTex lookup of t, relative to the texture's mean luminance (2 taps + the mean mip).
 *  Call it right after that lookup; returns 0 when relief is off (quality < 2). */
vec2 ntSlope(sampler2D t) {
  if (uNtBump <= 0.0 || uNtQ < 1.5) return vec2(0.0);
  float h0 = ntLum(textureGrad(t, ntCu, ntCx, ntCy).rgb), m = max(ntLum(textureLod(t, ntCu, 12.0).rgb), 0.02);
  return vec2(ntLum(textureGrad(t, ntCu + ntCx, ntCx, ntCy).rgb) - h0, ntLum(textureGrad(t, ntCu + ntCy, ntCx, ntCy).rgb) - h0) / m;
}
/** Triplanar no-tile lookup: p world position (m), n world normal, sc metres per tile. Axes under 3 % weight are skipped.
 *  Leaves the blended height slope in ntTS. */
vec2 ntTS = vec2(0.0);
vec3 ntTri(sampler2D t, vec3 p, vec3 n, float sc, vec2 rc) {
  vec3 px = dFdx(p) / sc, py = dFdy(p) / sc, q = p / sc;
  vec3 w = abs(n); w *= w; w *= w; w /= max(w.x + w.y + w.z, 1e-5);
  vec3 c = vec3(0.0); float tw = 0.0; ntTS = vec2(0.0);
  if (w.x > 0.03) { c += ntTexG(t, q.zy, px.zy, py.zy, rc).rgb * w.x; ntTS += ntSlope(t) * w.x; tw += w.x; }
  if (w.y > 0.03) { c += ntTexG(t, q.xz, px.xz, py.xz, rc).rgb * w.y; ntTS += ntSlope(t) * w.y; tw += w.y; }
  if (w.z > 0.03) { c += ntTexG(t, q.xy, px.xy, py.xy, rc).rgb * w.z; ntTS += ntSlope(t) * w.z; tw += w.z; }
  ntTS /= max(tw, 1e-4);
  return c / max(tw, 1e-4);
}
#endif
`;

/** Fragment code applied after '#include <normal_fragment_maps>': bends the lighting normal by ntDH (height per pixel).
 *  Insert it once per program (ntBumpChunk does that). */
export const NT_BUMP = `
if (uNtBump > 0.0) normal = ntBumpN(-vViewPosition, normal, ntDH * uNtBump, faceDirection);`;
export function ntBumpChunk(frag: string) { return frag.includes('ntDH * uNtBump') ? frag : frag.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + NT_BUMP); }

/** Drop-in for any Lambert / Phong / Standard material with a tiled `map` (UVs as authored, incl. texture.repeat):
 *  swaps the map lookup for the no-tile one and adds the macro noise. Chains onto an existing onBeforeCompile. */
export function antiTile<M extends THREE.MeshLambertMaterial | THREE.MeshStandardMaterial | THREE.MeshPhongMaterial>(mat: M, preset: keyof typeof NT_PRESETS = 'NT_ORGANIC'): M {
  const prev = mat.onBeforeCompile.bind(mat), prevKey = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r);
    Object.assign(sh.uniforms, ntUniforms());
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vNtW;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvNtW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vNtW;' + NT_GLSL)
      .replace('#include <map_fragment>', '#ifdef USE_MAP\nntBegin(vNtW);\n#endif\n' + THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `ntTex( map, vMapUv, ${preset} ) * vec4(vec3(ntMacro(vNtW.xz + vNtW.y)), 1.0)`).replace('diffuseColor *= sampledDiffuseColor;', 'diffuseColor *= sampledDiffuseColor; ntDH += ntSlope(map);'));
    sh.fragmentShader = ntBumpChunk(sh.fragmentShader);
  };
  mat.customProgramCacheKey = () => prevKey() + '|ntb' + preset;
  mat.needsUpdate = true;
  return mat;
}
