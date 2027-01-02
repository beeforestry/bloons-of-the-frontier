// Old coats on El Morro's built walls (Jan 2027, after Rafa's photo of the ramp): lime plaster flaking off in sheets, with ochre rust runs and
// black stains, and the pale grey, shuttered concrete in front of the lighthouse. One program for all of them, on the masonry's own lighting.
import * as THREE from 'three';
import { ASHLAR_GLSL, masonrySkin } from './masonry';
import { tex, weathered } from './morro93';

/** uPk: 0 = battery parapet, 1 = rough grey render over an ochre foot, 2 = pale flakes between black stains, 3 = concrete.
 *  uPf: the foot of the wall as a line along x: x0, height there, x1, height there (m). */
const PLASTER_GLSL = ASHLAR_GLSL + `
uniform float uPk; uniform vec4 uPf;
vec2 ntWS = vec2(0.0);
vec3 oldCoat(vec3 wp, vec3 wdx, vec3 wdy, vec3 n) {
  bool flat_ = abs(n.y) > 0.7; vec2 t = flat_ ? vec2(1.0, 0.0) : normalize(vec2(n.z, -n.x) + 1e-5);
  vec2 p = flat_ ? wp.xz : vec2(dot(wp.xz, t), wp.y), dx = flat_ ? wdx.xz : vec2(dot(wdx.xz, t), wdx.y), dy = flat_ ? wdy.xz : vec2(dot(wdy.xz, t), wdy.y);
  float up = wp.y - mix(uPf.y, uPf.w, clamp((wp.x - uPf.x) / (uPf.z - uPf.x), 0.0, 1.0)), aa = max(abs(dx.x) + abs(dy.x), abs(dx.y) + abs(dy.y)), far = smoothstep(0.02, 0.10, aa);
  float n1 = ntN(p / vec2(1.9, 1.5) + 3.3), n2 = ntN(p / vec2(0.62, 0.55) + 8.1), n3 = ntN(p * 5.3 + 1.7), n4 = ntN(p * 17.0), n5 = mix(ntN(p * 46.0), 0.5, far);
  float r1 = ntN(vec2(p.x * 1.5 + n3 * 0.3, p.y * 0.22 + 4.0)), r2 = ntN(vec2(p.x * 4.6, p.y * 0.5 + 9.0)), r3 = ntN(vec2(p.x * 13.0, p.y * 0.9));
  vec3 st = ntTexG(t_st, p / 2.1, dx / 2.1, dy / 2.1, NT_UPRIGHT).rgb; vec2 sl2 = ntSlope(t_st); float sl = ntLum(st);
  vec3 stone = vec3(0.21, 0.205, 0.185) * (0.45 + 1.1 * sl) * (0.72 + 0.56 * n4); stone = mix(stone, vec3(0.045, 0.045, 0.04), smoothstep(0.52, 0.74, n2 * 0.5 + n3 * 0.5) * 0.7);
  if (flat_) { ntWS = sl2 * 0.6; vec3 top = stone * (uPk > 2.5 ? 1.45 : 1.0); return mix(top, vec3(0.05, 0.05, 0.042), smoothstep(0.45, 0.7, n2 * 0.6 + n3 * 0.4) * 0.6); }
  if (uPk > 2.5) {   // ---- concrete: poured in lifts, white lime along the seams, damp rising, runs from the top
    vec3 c = mix(vec3(0.262, 0.245, 0.212), vec3(0.375, 0.352, 0.310), smoothstep(0.3, 0.7, n1 * 0.6 + n2 * 0.4)) * (0.84 + 0.20 * n4 + 0.14 * n5) * (0.90 + 0.2 * n3);
    c *= 1.0 - 0.38 * smoothstep(0.46, 0.72, r1 * 0.5 + r2 * 0.3 + r3 * 0.2) ; c *= 1.0 - 0.30 * smoothstep(0.52, 0.66, n1 * 0.55 + n3 * 0.45);
    float wob = (n2 - 0.5) * 0.045 + (n3 - 0.5) * 0.030 + (n4 - 0.5) * 0.012, id = floor(up / 0.52 + 0.5), lift = (up + wob + 0.10 * sin(id * 2.4)) / 0.52, k = floor(lift + 0.5), ln = abs(lift - k) * 0.52, on = step(0.5, k) * smoothstep(0.54, 0.62, ntN(vec2(p.x * 0.75 + k * 7.3, k * 3.1)) * 0.7 + n3 * 0.3);
    c = mix(c, c * 0.55, smoothstep(0.030, 0.006, ln) * step(0.5, k) * 0.35); c = mix(c, vec3(0.60, 0.58, 0.53), smoothstep(0.004 + 0.022 * n4 * n3, 0.0, ln - 0.003) * on * 0.9); c = mix(c, vec3(0.52, 0.46, 0.36), smoothstep(0.60, 0.68, n2 * 0.5 + n1 * 0.5) * 0.35);
    c *= mix(1.0, 0.62, smoothstep(0.55, 0.0, up + (n2 - 0.5) * 0.5)); c *= mix(1.0, 0.70, smoothstep(0.35, 0.0, 1.95 - up + (n3 - 0.5) * 0.3));
    ntWS = sl2 * 0.18; return c; }
  // ---- plaster. f = how well the coat still holds: sharp, ragged edges, torn in the direction the water runs
  float f = n1 * 0.26 + n2 * 0.20 + r1 * 0.14 + r2 * 0.18 + n3 * 0.14 + n4 * 0.08, hold = uPk < 0.5 ? 0.47 : uPk < 1.5 ? 0.62 : 0.505, e = f - hold, w = 0.012 + aa * 0.25, coat = smoothstep(-w, w, e);
  vec3 pl = mix(vec3(0.56, 0.435, 0.320), vec3(0.66, 0.575, 0.470), smoothstep(0.35, 0.65, r2 * 0.5 + n3 * 0.5)) * (0.86 + 0.22 * n4) * (0.95 + 0.1 * n5);
  float och = smoothstep(0.50, 0.68, r1 * 0.45 + r2 * 0.40 + r3 * 0.15 + (uPk > 1.5 ? 0.03 : 0.0)); pl = mix(pl, vec3(0.52, 0.275, 0.095) * (0.7 + 0.5 * n3), och * 0.72);
  vec3 under = stone; if (uPk < 0.5) under = mix(stone * 1.45, vec3(0.34, 0.16, 0.075) * (0.6 + 0.8 * n3), smoothstep(0.52, 0.62, n2 * 0.6 + n1 * 0.4) * 0.55);
  if (uPk > 0.5 && uPk < 1.5) {   // the rough pebbled render of the seaward ramp wall, an ochre band at its foot
    float peb = ntN(p * 24.0) * 0.5 + ntN(p * 11.0 + 4.0) * 0.5; under = vec3(0.245, 0.245, 0.225) * (0.35 + 1.25 * smoothstep(0.25, 0.75, mix(peb, 0.5, far * 0.7))) * (0.75 + 0.5 * n1);
    float band = smoothstep(0.06, -0.06, up - 0.62 - (n1 - 0.5) * 0.5 - (n3 - 0.5) * 0.22); pl = mix(pl, vec3(0.50, 0.325, 0.130) * (0.75 + 0.5 * n3), 0.75); coat = max(coat * 0.0, band * smoothstep(0.36, 0.40, n2 * 0.55 + n3 * 0.45)); e = coat > 0.5 ? 0.02 : -0.05; }
  vec3 c = mix(under, pl, coat); c *= 1.0 - 0.45 * smoothstep(0.045, 0.0, -e) * step(e, 0.0) * (1.0 - far); c *= 1.0 + 0.16 * smoothstep(0.02, 0.0, e) * step(0.0, e);
  // black: algae where the water runs, heavy on the landward ramp wall
  float amt = uPk < 0.5 ? 0.0 : uPk < 1.5 ? -0.02 : 0.075, b = r1 * 0.24 + r2 * 0.34 + r3 * 0.18 + n2 * 0.10 + n3 * 0.14 + amt;
  c = mix(c, vec3(0.032, 0.031, 0.027) * (0.6 + 0.9 * n4), smoothstep(0.575, 0.625 + aa * 0.2, b) * (uPk > 1.5 ? 0.96 : 0.85));
  c *= mix(1.0, 0.55, smoothstep(0.30, 0.0, up + (n3 - 0.5) * 0.25)); c *= mix(1.0, 0.6, smoothstep(0.16, 0.0, 1.1 - up + (n3 - 0.5) * 0.14) * (uPk < 0.5 ? 1.0 : 0.0));
  ntWS = sl2 * mix(0.75, 0.16, coat); return c;
}
`;
const made = new Map<string, THREE.MeshStandardMaterial>();
/** `foot` in metres along x, see uPf above. */
export function oldCoat(kind: 'battery' | 'rough' | 'stained' | 'concrete', foot: [number, number, number, number]): THREE.MeshStandardMaterial {
  const k = ['battery', 'rough', 'stained', 'concrete'].indexOf(kind), key = kind + foot.map((v) => v.toFixed(2)).join(), had = made.get(key); if (had) return had;
  const base = weathered([0xe6dac6, 0x9c9b93, 0xa39a8a, 0xc6c4ba][k], tex('mr_coral'), [0.6, 0.45, 0.95, 0.3][k], [0.5, 0.25, 0.45, 0.02][k]); // (what the plainest tier shows)
  const m = masonrySkin(base, { world: true, own: { key: 'coat', glsl: PLASTER_GLSL, call: 'oldCoat(vMsW, wx, wy, n)', uniforms: { uPk: { value: k }, uPf: { value: new THREE.Vector4(...foot) } } } });
  made.set(key, m); return m;
}
