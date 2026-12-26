// t213: what El Morro's and Isla de Cabras' ground is made of up close, for the medium and high tiers (low keeps the plain photo + one detail
// tap). The aerial photo has 25 cm pixels: it knows WHERE grass, bare earth and paving are, not what they look like from 1.7 m up. So it
// only steers here, and the surface itself is built in the shader: sandy earth with grit, gravel and stones, a ragged edge where the lawn
// begins, worn brick paving with joints that stay sharp close by and melt into a mean tone far away instead of shimmering.
// All procedural or from the CC0 tiles the ground already samples (no new textures or samplers). Needs NT_GLSL and t_sand.
import { antiTileQuality } from './antiTile';

/** 0 = plain ground (low), 1 = medium, 2 = high: which version of the ground / masonry shaders to build (part of their cache keys). */
export function groundTier(on: unknown = true): 0 | 1 | 2 { return on ? (Math.max(0, Math.min(2, antiTileQuality())) as 0 | 1 | 2) : 0; }

export const GROUND_GLSL = `
#ifndef GD_INC
#define GD_INC
vec3 gdA = vec3(0.0);                      // the aerial's own colour here, before any detail
vec2 gdGx = vec2(0.0), gdGy = vec2(0.0);   // metres of ground (world xz) from this pixel to its neighbours
float gdFoot = 0.0, gdDamp = 0.0, gdSkip = 0.0;          // 0..1 close to the foot of a wall / how damp the ground is there / covered by a floor of its own (the fort's shader fills these in)
float gdEdge = 0.0;                        // 0..1 on the verge of a paved floor: grey in the photo there is only the road's blurred outline, not paving
float gdPx = 0.01, gdAmb = 0.0;            // pixel footprint (m); how much of this pixel is bare ground / paving (takes more sky light, below)
vec2 gdS = vec2(0.0); float gdR = 0.0;     // slope (m per m, world xz) of the last stone, and where on it we are (0 middle .. 1 rim)
void gdBegin(vec2 p) { gdGx = dFdx(p); gdGy = dFdy(p); gdPx = max(length(gdGx), length(gdGy)) * 0.6 + min(length(gdGx), length(gdGy)) * 0.4; }
vec2 gdH(vec2 s) { return vec2(dot(s, gdGx), dot(s, gdGy)) / max(uNtBump, 1e-3); }   // slope -> the height step per pixel that ntBumpN wants
/** Loose stones: at most one per cell and wholly inside it, so one lookup. x = covered, y = which stone (0..1), z = the dark ring where it sits. */
vec3 gdStones(vec2 p, float cell, float dens, float rot) {
  gdS = vec2(0.0); float far = smoothstep(0.28, 0.1, gdPx / cell); if (far <= 0.0) return vec3(0.0);
  vec2 q = ntRot(p, rot) / cell, id = floor(q), f = fract(q) - 0.5; float h1 = ntH(id + 3.7); if (h1 > dens) return vec3(0.0);
  float h2 = ntH(id + 71.3), h3 = ntH(id + 131.1), r = mix(0.11, 0.3, h2 * h2);
  f -= (vec2(h3, fract(h1 * 37.1 + h2)) - 0.5) * 2.0 * (0.48 - r * 1.35);
  vec2 e = ntRot(f, h3 * 6.283); e.y *= 1.0 + 0.6 * fract(h3 * 17.0); vec2 b = abs(e);
  float d = mix(length(e), max(b.x * 0.87 + b.y * 0.5, b.y), 0.6), aa = gdPx / cell, c = smoothstep(r + aa * 0.6, r - aa * 0.6 - 0.012, d) * far;
  gdS = ntRot(-f / max(length(f), 1e-3) * smoothstep(0.15, 1.0, d / r) * 1.5, -rot) * c;
  gdR = d / r; return vec3(c, fract(h2 * 17.3 + h3), smoothstep(r * 1.75, r * 0.9, d) * far);
}
vec3 gdStoneCol(float h) { return h > 0.965 ? vec3(0.25, 0.145, 0.10) : mix(vec3(0.235, 0.215, 0.18), vec3(0.50, 0.45, 0.36), h * h); }
void gdStoneOn(inout vec3 c, inout vec2 dh, vec3 s, float l, vec2 p) {
  if (s.z <= 0.0) return; c *= 1.0 - 0.5 * s.z * (1.0 - s.x);
  c = mix(c, gdStoneCol(s.y) * (0.6 + 1.3 * l) * (1.12 - 0.5 * gdR * gdR) * (0.68 + 0.4 * ntN(p * 34.0) + 0.24 * ntN(p * 95.0)), s.x); dh = mix(dh, gdH(gdS), s.x); }
/** Bare sandy earth. a = the photo's colour (its light and dark patches carry over, its orange cast mostly doesn't), foot = 0..1 close to a wall. */
vec3 gdEarth(vec2 p, vec3 a, float damp, float foot, out vec2 dh) {
  float l = ntLum(a), L = mix(l, 0.235, 0.5);
  float g = ntLum(ntTexG(t_sand, p / 2.1, gdGx / 2.1, gdGy / 2.1, NT_ORGANIC).rgb) / 0.181; dh = ntSlope(t_sand) * 0.9;
  float n1 = ntN(p / 6.1 + 2.1), n2 = ntN(p / 1.4 + 9.3), n3 = ntN(p * 3.3 + 4.7), loose = smoothstep(0.40, 0.72, n1 * 0.4 + n2 * 0.35 + n3 * 0.25 + foot * 0.22);
  vec3 tone = mix(vec3(1.21, 0.975, 0.68), vec3(1.09, 1.0, 0.83), smoothstep(0.3, 0.7, n1 * 0.55 + n2 * 0.45));
  tone = mix(tone, clamp(a / max(l, 0.02), 0.5, 1.7), 0.22);
  vec3 c = tone * L * mix(1.0, clamp(g * g, 0.3, 2.2), 0.72) * (0.84 + 0.3 * n2) * mix(1.06, 0.88, loose);   // trodden pale crust / darker loose gravel
  c *= 1.0 + (ntH(floor(p * 120.0)) - 0.5) * 0.4 * smoothstep(0.011, 0.004, gdPx);                             // sand grains right at your feet
#if GRICH > 1
  gdStoneOn(c, dh, gdStones(p, 0.075, 0.18 + 0.55 * loose, 0.4), L, p);
#endif
  gdStoneOn(c, dh, gdStones(p + 5.3, 0.2, 0.08 + 0.42 * loose * loose, 1.1), L, p);
  gdStoneOn(c, dh, gdStones(p + 1.7, 0.47, 0.02 + 0.2 * loose * loose, 2.3), L, p);
  return c * mix(vec3(1.0), vec3(0.56, 0.53, 0.50), damp);
}
/** Where the lawn wins over bare earth: the photo's soft green edge, broken up into clumps and single tufts. x = grass, y = the dark lip around it. */
vec2 gdTurf(vec2 p, float veg, float bias) {
  float n = ntN(p / 1.6 + 3.1) * 0.30 + ntN(p * 2.7) * 0.32 + ntN(p * 9.0 + 7.7) * 0.22 + ntN(p * 31.0) * 0.16, w = 0.03 + min(0.25, gdPx * 2.0), v = veg + (n - 0.5) * 1.5 + bias;
  return vec2(smoothstep(0.5 - w, 0.5 + w, v), smoothstep(0.3, 0.5, v));
}
#endif
`;
/** The fort's gun decks (needs `t_dk`, so only its own shader has it; goes in after GROUND_GLSL). */
export const PAVING_GLSL = `
/** Worn brick paving in running bond, bald patches of lime concrete in between. l = the photo's brightness (old stains), foot = 0..1 close to a wall. */
vec3 gdPaving(vec2 p, float l, float foot, out vec2 dh) {
  const vec2 B = vec2(0.29, 0.145); vec2 w = abs(gdGx) + abs(gdGy);          // footprint along and across the courses: each set of joints fades on its own
  float n1 = ntN(p / 4.7 + 3.0), n2 = ntN(p / 1.7 + 8.0), n3 = ntN(p * 3.1), n4 = ntN(p * 17.0);
  vec2 wob = (vec2(ntN(p * 0.55), ntN(p * 0.55 + 31.0)) - 0.5) * 0.05, q = (p + wob) / B; float row = floor(q.y); q.x += 0.5 * mod(row, 2.0) + 0.14 * ntH(vec2(row, 5.0));
  vec2 id = floor(q), f = fract(q) - 0.5, e = (0.5 - abs(f)) * B; float h = ntH(id), h2 = ntH(id + 41.7);
  float jw = 0.0045 + 0.007 * n4 * h2, far = smoothstep(0.35, 1.1, max(w.x / B.x, w.y / B.y));
  vec2 j = (1.0 - smoothstep(vec2(jw), jw + 0.004 + w, e)) * (jw + 0.002) / (jw + 0.002 + w * 0.42); float joint = 1.0 - (1.0 - j.x) * (1.0 - j.y);
  vec3 td = ntTexG(t_dk, p / 2.9, gdGx / 2.9, gdGy / 2.9, NT_ORGANIC).rgb; float g = ntLum(td) / 0.27; dh = ntSlope(t_dk) * 0.8;
  vec3 brick = mix(vec3(0.205, 0.122, 0.088), vec3(0.315, 0.205, 0.147), h);
  brick = h2 > 0.94 ? vec3(0.33, 0.265, 0.20) : h2 < 0.07 ? vec3(0.155, 0.108, 0.088) : brick;                  // a few paler and burnt ones
  brick = mix(brick, vec3(0.258, 0.165, 0.121), far) * mix(1.0, clamp(g, 0.4, 1.7), 0.7) * (0.86 + 0.28 * n4 * (1.0 - far));
  vec3 mort = vec3(0.30, 0.265, 0.205) * (0.75 + 0.5 * n3); mort = mix(mort, vec3(0.105, 0.135, 0.045), smoothstep(0.56, 0.7, n2 * 0.6 + n3 * 0.4 + foot * 0.12) * 0.85);   // sand in the joints, weeds here and there
  vec3 c = mix(brick, mort, joint);
  c = mix(c, vec3(0.29, 0.25, 0.195) * (0.7 + 0.45 * g), smoothstep(0.30, 0.75, n1 * 0.4 + n2 * 0.4 + n4 * 0.2) * 0.62);   // trodden dust over the bricks
  vec2 js = -sign(f) * (1.0 - smoothstep(vec2(0.0), vec2(0.022), e)) * (0.9 - far * 0.9); dh = mix(dh, gdH(js), 0.75 * max(1.0 - smoothstep(0.0, 0.03, min(e.x, e.y)), 0.0));
  float lm = n1 * 0.52 + n2 * 0.3 + n3 * 0.13 + n4 * 0.05, lime = smoothstep(0.555, 0.575 + gdPx * 0.1, lm);   // what is left of the lime concrete, with a broken lip
  vec3 lc = vec3(0.325, 0.30, 0.245) * clamp(g, 0.35, 1.5) * (0.82 + 0.3 * n3); lc *= 1.0 - 0.45 * smoothstep(0.02, 0.0, abs(lm - 0.572)) * (1.0 - far);
  c = mix(c * (1.0 - 0.35 * smoothstep(0.53, 0.56, lm) * (1.0 - lime)), lc, lime); if (lime > 0.5) dh = ntSlope(t_dk);
  c *= clamp(0.72 + l * 1.15, 0.7, 1.15) * (0.88 + 0.24 * n1);
  float dirt = smoothstep(0.42, 0.8, foot + (n2 - 0.5) * 0.7 + (n4 - 0.5) * 0.3);                              // soil and moss washed up against the walls
  return mix(c, mix(vec3(0.165, 0.135, 0.092), vec3(0.085, 0.10, 0.042), smoothstep(0.45, 0.65, n3)) * (0.6 + 0.6 * g), dirt * 0.8);
}
`;
