// t237: the Zombie Dreadnought's arms. Its model is one solid mesh without bones, so the arms are bent in the vertex shader: the free
// (+z) arm scoops a boulder off the ground, swings it overhead and hurls it; the club (-z) arm winds up and comes down for the smash
// and swings for a plain hit. The same angles on the CPU say where the hand is, so the boulder sits in it.
import * as THREE from 'three';
import { THROW } from '../overrun/data';

const SX = -0.35, SY = 2.55, EX = -0.45, EY = 2.05, HAND = [0.02, 1.12, 1.2] as const; // shoulder, elbow, palm in model metres (facing +x, feet at y 0)
const GLSL = `uniform vec4 uArm;
void gRot(inout vec2 p, vec2 c, float a) { float s = sin(a), k = cos(a); p -= c; p = vec2(k * p.x - s * p.y, s * p.x + k * p.y) + c; }
void giantArm(inout vec3 p, inout vec3 n) {
  float y = p.y, az = abs(p.z), zi = y < 1.5 ? mix(0.96, 0.88, clamp((y - 1.0) * 2.0, 0.0, 1.0)) : mix(0.88, 0.61, clamp((y - 1.5) * 2.0, 0.0, 1.0));
  float w = smoothstep(zi - 0.04, zi + 0.05, az);
  if (y < 0.95) w = p.z > 0.0 ? w * step(0.84, y) : step(0.7, az) * step(0.14, p.x);
  w *= 1.0 - 0.7 * smoothstep(2.4, 2.95, y); if (w <= 0.0) return;
  vec2 a = p.z > 0.0 ? uArm.xy : uArm.zw; float el = a.y * w * (1.0 - smoothstep(1.9, 2.2, y)), sh = a.x * w;
  vec2 q = p.xy; gRot(q, vec2(${EX}, ${EY}), el); gRot(q, vec2(${SX}, ${SY}), sh); p.xy = q; vec2 m = n.xy; gRot(m, vec2(0.0), el + sh); n.xy = m;
}`;
/** Adds the arm bend to one of the giant's (already walking) materials; returns the angles' uniform: free arm shoulder, elbow, club arm shoulder, elbow. */
export function giantArms(m: THREE.Material, v: THREE.Vector4): { value: THREE.Vector4 } {
  const u = { value: v }, prev = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r); sh.uniforms.uArm = u;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + GLSL).replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n{ vec3 gp = position; giantArm(gp, objectNormal); }').replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 gn = vec3(0.0); giantArm(transformed, gn); }');
  };
  m.customProgramCacheKey = () => key() + ':giant'; return u;
}
export interface GiantPose { /** radians */ sh: number; el: number; csh: number; cel: number; /** whole body, + = leaning back */ lean: number }
type Key = [t: number, sh: number, el: number, csh: number, cel: number, lean: number];
const D = Math.PI / 180, L = THROW.at;
const THROWS: Key[] = [[0, 0, 0, 0, 0, 0], [0.24, 52, 8, -18, 10, -0.55], [0.38, 48, 14, -22, 10, -0.58], [0.6, 165, 34, -30, 20, 0.16], [L - 0.12, 196, 46, -34, 24, 0.24], [L, 118, 4, 8, 20, -0.2], [L + 0.18, 42, 8, 26, 16, -0.42], [L + 0.34, 26, 6, 18, 10, -0.3], [THROW.dur, 0, 0, 0, 0, 0]];
/** by share of the wind-up; past 1 it is the time after the blow, in seconds */
const SMASH: Key[] = [[0, 0, 0, 0, 0, 0], [0.55, 26, 12, 168, 24, 0.2], [0.84, 30, 14, 178, 34, 0.26], [1, -20, 10, 44, 0, -0.5], [1.3, -18, 8, 40, 0, -0.46], [1.75, 0, 0, 0, 0, 0]];
/** t257: a plain blow, seconds after the press: the club flies up and comes down beside him, the free arm balancing; it starts from raised if he is still hitting (`coil`). */
const CLUB: Key[] = [[0, 0, 0, 0, 0, 0], [0.05, 20, 14, 122, 34, 0.12], [0.11, -26, 8, 34, 0, -0.44], [0.2, -30, 6, 22, 0, -0.5], [0.34, -20, 6, 30, 4, -0.36], [0.62, 6, 6, -10, 8, 0.04], [0.85, 0, 0, 0, 0, 0]];
export function clubPose(t: number, coil: number): GiantPose { const p = at(CLUB, t), k = coil; return { sh: p.sh + 0.25 * k, el: p.el + 0.2 * k, csh: p.csh * (1 - k) + 1.9 * k, cel: p.cel * (1 - k) + 0.55 * k, lean: p.lean * (1 - k) + 0.12 * k }; }
function at(K: Key[], t: number): GiantPose {
  let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[i], b = K[i + 1], q = Math.max(0, Math.min(1, (t - a[0]) / (b[0] - a[0]))), k = q * q * (3 - 2 * q), m = (n: number) => a[n] + (b[n] - a[n]) * k;
  return { sh: m(1) * D, el: m(2) * D, csh: m(3) * D, cel: m(4) * D, lean: m(5) };
}
/** `thr` = seconds into the throw, `blow` = progress of the smash (see SMASH), `hit` = 0..1 of a plain club swing. Negative = not doing it. */
export function giantPose(thr: number, blow: number, hit: number): GiantPose {
  if (thr >= 0 && thr < THROW.dur) return at(THROWS, thr); if (blow >= 0 && blow < 1.75) return at(SMASH, blow);
  return { sh: -10 * D * hit, el: 0, csh: 104 * D * hit, cel: 12 * D * hit, lean: -0.1 * hit };
}
const turn = (x: number, y: number, cx: number, cy: number, a: number) => [cx + (x - cx) * Math.cos(a) - (y - cy) * Math.sin(a), cy + (x - cx) * Math.sin(a) + (y - cy) * Math.cos(a)];
/** The middle of a boulder of radius `r` (model metres) in the free hand: ahead, up, to the side. */
export function giantHand(p: GiantPose, r: number): [number, number, number] {
  let [x, y] = turn(HAND[0], HAND[1] - r * 0.8, EX, EY, p.el); [x, y] = turn(x, y, SX, SY, p.sh); [x, y] = turn(x, y, 0, 0, p.lean); return [x, y, HAND[2]];
}
/** The shader's weight of a point: 1 = goes with the arm on its side. */
export function giantWeight(x: number, y: number, z: number): number {
  const st = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t)), az = Math.abs(z), zi = y < 1.5 ? mix(0.96, 0.88, (y - 1) * 2) : mix(0.88, 0.61, (y - 1.5) * 2);
  let w = st(zi - 0.04, zi + 0.05, az); if (y < 0.95) w = z > 0 ? (y >= 0.84 ? w : 0) : az >= 0.7 && x >= 0.14 ? 1 : 0;
  return w * (1 - 0.7 * st(2.4, 2.95, y));
}
/** Where a point of the model is once the arms are bent (what the shader does, for things stuck to it). */
export function giantBend(p: THREE.Vector3, arm: THREE.Vector4): THREE.Vector3 {
  const w = giantWeight(p.x, p.y, p.z); if (w <= 0) return p; const t = Math.max(0, Math.min(1, (p.y - 1.9) / 0.3)), [sh, el] = p.z > 0 ? [arm.x, arm.y] : [arm.z, arm.w];
  let [x, y] = turn(p.x, p.y, EX, EY, el * w * (1 - t * t * (3 - 2 * t))); [x, y] = turn(x, y, SX, SY, sh * w); p.x = x; p.y = y; return p;
}
/** The mesh is welded where the club and the hand touch the legs: cut there, or those faces stretch across when an arm lifts (t257: higher on the club's side, whose shreds flew overhead with it). */
export function giantCut(g: THREE.BufferGeometry) {
  const P = g.attributes.position, I = g.index; if (!I) return; const keep: number[] = [], w = new Float32Array(P.count); for (let i = 0; i < P.count; i++) w[i] = giantWeight(P.getX(i), P.getY(i), P.getZ(i));
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2), lo = Math.min(w[a], w[b], w[c]), hi = Math.max(w[a], w[b], w[c]); if (hi - lo > 0.5 && Math.min(P.getY(a), P.getY(b), P.getY(c)) < (P.getZ(a) + P.getZ(b) + P.getZ(c) < 0 ? 2.25 : 1.45)) continue; keep.push(a, b, c); }
  g.setIndex(keep);
}
