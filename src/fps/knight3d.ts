// t214: the knight as a third-person body. knightMesh.ts forges him; here he moves: legs solved back from planted feet (the soldiers' own foot path,
// trooper3d.ts), and sword, shield and torso from MeleeState alone, so what you see is where the blow is. Faces +X, +Z is his right, metres.
import * as THREE from 'three';
import { SWINGS, bladeAt, type MeleeState, type SwingKind } from '../data/melee';
import { footPath, stepLen } from './trooper3d';
import { B, BONES, BIND, J, SHIELD_GRIP, SHIELD_ARM, BLADE_TIP, HAMMER3D, knightGeometry, paladinGeometry, knightMats, bladeEnds } from './knightMesh';
export { longswordMesh, heaterShieldMesh } from './knightMesh';

export interface KnightPose { /** ground speed, m/s */ v: number; /** direction of travel relative to facing, rad, 0 = forward, + = right */ dir: number; dt: number; m: MeleeState; /** look up / down, rad */ pitch?: number; /** lies fallen */ down?: boolean | number }

const Q = THREE.Quaternion, V = THREE.Vector3, clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a: number, b: number, t: number) => a + (b - a) * t, sst = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); }, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ---------------------------------------------------------------------------------------------- poses
// A pose is a row of numbers. Hands are given in the hips' moving frame at standing height (the crouch py is added to both), turns are absolute.
//   p: hips x y z yaw lean roll    c: chest yaw lean roll    h: head yaw nod    r: right fist    b: blade    e: its true edge    q: where the right elbow points
//   l: left fist    n: the shield's face    u: where the left elbow points    R, L: feet x, z, heading
const KEYS = ['px', 'py', 'pz', 'pa', 'pp', 'pr', 'ca', 'cp', 'cr', 'ha', 'hp', 'rx', 'ry', 'rz', 'bx', 'by', 'bz', 'ex', 'ey', 'ez', 'qx', 'qy', 'qz', 'lx', 'ly', 'lz', 'nx', 'ny', 'nz', 'ux', 'uy', 'uz', 'Rx', 'Rz', 'Ra', 'Lx', 'Lz', 'La'] as const;
type Key = typeof KEYS[number]; type Pose = Float64Array; const I = Object.fromEntries(KEYS.map((k, i) => [k, i])) as Record<Key, number>, NK = KEYS.length;
type Def = { p?: number[]; c?: number[]; h?: number[]; r?: number[]; b?: number[]; e?: number[]; q?: number[]; l?: number[]; n?: number[]; u?: number[]; R?: number[]; L?: number[] };
const START: Record<keyof Def, Key> = { p: 'px', c: 'ca', h: 'ha', r: 'rx', b: 'bx', e: 'ex', q: 'qx', l: 'lx', n: 'nx', u: 'ux', R: 'Rx', L: 'Lx' };
const pose = (d: Def, from?: Pose): Pose => { const o = from ? from.slice() : new Float64Array(NK); for (const k of Object.keys(d) as (keyof Def)[]) d[k]!.forEach((x, i) => { o[I[START[k]] + i] = x; }); return o; };
/** Ready, as he stands in the painting: feet wide, left one leading, shield half up, the point low across the front. */
const CARRY = pose({ p: [0, -0.125, 0, 0.16, 0.1, 0], c: [0.22, 0.27, 0], h: [0, 0.12], r: [0.22, 1.0, 0.41], b: [0.72, -0.42, -0.5], e: [-0.25, -0.9, 0.3], q: [-0.75, -0.25, 0.62], l: [0.36, 1.13, -0.24], n: [0.8, 0.05, -0.6], u: [0.05, -0.75, -0.65], R: [-0.23, 0.215, 0.7], L: [0.25, -0.165, -0.12] });
const BLOCK = pose({ p: [-0.02, -0.16, 0, 0.12, 0.1, 0], c: [0.2, 0.2, 0], h: [0, 0.14], r: [-0.1, 1.33, 0.44], b: [-0.42, 0.86, 0.12], e: [0.88, 0.42, 0.1], q: [-0.6, -0.35, 0.75], l: [0.43, 1.37, 0.13], n: [1, 0.1, -0.02], u: [0.45, -0.7, -0.6] }, CARRY);
/** Shield arm hanging (the shield is broken): only the left arm's numbers are used. */
const SLACK = pose({ l: [0.12, 0.84, -0.37], n: [0.35, -0.05, -0.94], u: [-0.75, -0.2, -0.5] }, CARRY);
const FALLEN = pose({ p: [-0.12, -0.845, 0, 0.06, -1.5, 0.05], c: [0.1, -1.53, -0.06], h: [0.35, -1.45], r: [-0.12, 0.92, 0.63], b: [0.95, 0, 0.3], e: [0, 0.2, 1], q: [-0.6, 0.02, 0.7], l: [-0.6, 0.93, -0.72], n: [0.1, 1, 0], u: [0.7, 0.05, -0.6], R: [0.66, 0.2, 0.5], L: [0.7, -0.17, -0.35] }, CARRY);

interface Blow { /** wind-up keys: [when, pose], between where he was and the first release pose */ wind: [number, Pose][]; /** the release, evenly along the blade's own progress */ cut: Pose[]; /** where the momentum ends before he gathers himself */ follow: Pose; at: number }
const BLOWS: Record<SwingKind, Blow> = (() => {
  // over the right shoulder, then a flat cut from right to left as the left foot strides out
  const sR = [
    pose({ p: [-0.05, -0.11, 0.03, 0.42, 0.06, 0], c: [0.82, 0.12, 0.04], h: [0.05, 0.1], r: [0.05, 1.46, 0.5], b: [0, 0.4, 1], q: [-0.35, 0.05, 0.9], l: [0.32, 1.12, -0.18], n: [0.8, 0.05, -0.6], u: [0, -0.7, -0.7], L: [0.46, -0.17, -0.1] }, CARRY),
    pose({ p: [0.02, -0.12, 0, 0.18, 0.08, 0], c: [0.46, 0.16, 0.02], h: [0.02, 0.1], r: [0.38, 1.4, 0.44], b: [0, 0.12, 1], q: [-0.2, -0.25, 0.95], l: [0.22, 1.06, -0.3], n: [0.6, 0.05, -0.8], u: [-0.3, -0.7, -0.7], L: [0.46, -0.17, -0.1] }, CARRY),
    pose({ p: [0.12, -0.16, -0.01, -0.02, 0.12, 0], c: [0.02, 0.22, 0], h: [0, 0.1], r: [0.56, 1.34, 0.1], b: [1, 0.02, 0], q: [-0.1, -0.5, 0.85], l: [0.1, 1.01, -0.38], n: [0.42, 0.05, -0.9], u: [-0.6, -0.6, -0.5], L: [0.46, -0.17, -0.1] }, CARRY),
    pose({ p: [0.16, -0.17, -0.02, -0.18, 0.12, 0], c: [-0.42, 0.22, -0.03], h: [-0.02, 0.1], r: [0.49, 1.33, -0.14], b: [0, 0.02, -1], q: [0.2, -0.6, 0.75], l: [0.04, 0.99, -0.42], n: [0.35, 0.05, -0.94], u: [-0.7, -0.5, -0.5], L: [0.46, -0.17, -0.1] }, CARRY),
    pose({ p: [0.17, -0.165, -0.03, -0.3, 0.12, 0], c: [-0.68, 0.2, -0.05], h: [-0.05, 0.1], r: [0.33, 1.33, -0.24], b: [0, 0.06, -1], q: [0.5, -0.5, 0.6], l: [0, 0.99, -0.43], n: [0.3, 0.05, -0.95], u: [-0.75, -0.45, -0.5], L: [0.46, -0.17, -0.1] }, CARRY)];
  const cR = pose({ p: [-0.09, -0.12, 0.05, 0.5, 0.03, 0], c: [1.0, 0.02, 0.08], h: [0.1, 0.08], r: [-0.12, 1.52, 0.46], b: [-0.74, 0.6, 0.28], e: [0.55, 0.72, 0.1], q: [-0.55, 0.2, 0.8], l: [0.36, 1.16, -0.08], n: [0.9, 0.05, -0.4] }, CARRY);
  const mR = pose({ p: [-0.05, -0.11, 0.03, 0.34, 0.05, 0], c: [0.66, 0.1, 0.04], r: [0.1, 1.24, 0.52], b: [0.5, 0.78, 0.36], e: [0.8, -0.3, -0.4], q: [-0.7, -0.15, 0.7], l: [0.37, 1.14, -0.1] }, CARRY);
  // from the left shoulder, back-handed, opening the chest
  const sL = [
    pose({ p: [0.0, -0.11, -0.03, -0.3, 0.08, 0], c: [-0.8, 0.14, -0.05], h: [-0.05, 0.1], r: [0.22, 1.47, -0.24], b: [0, 0.4, -1], q: [0.75, -0.25, 0.55], l: [0.04, 1.0, -0.42], n: [0.3, 0.05, -0.95], u: [-0.7, -0.5, -0.5], L: [0.44, -0.165, -0.1] }, CARRY),
    pose({ p: [0.04, -0.12, -0.02, -0.16, 0.09, 0], c: [-0.42, 0.17, -0.02], h: [-0.02, 0.1], r: [0.46, 1.4, -0.1], b: [0, 0.12, -1], q: [0.4, -0.45, 0.8], l: [0.0, 1.0, -0.43], n: [0.2, 0.05, -0.98], u: [-0.7, -0.5, -0.5], L: [0.44, -0.165, -0.1] }, CARRY),
    pose({ p: [0.12, -0.155, 0, 0.06, 0.11, 0], c: [0.04, 0.18, 0], h: [0, 0.1], r: [0.56, 1.34, 0.16], b: [1, 0.02, 0], q: [0, -0.55, 0.8], l: [-0.04, 1.01, -0.43], n: [0.15, 0.05, -0.98], u: [-0.75, -0.4, -0.5], L: [0.44, -0.165, -0.1] }, CARRY),
    pose({ p: [0.14, -0.16, 0.02, 0.24, 0.1, 0], c: [0.44, 0.16, 0.03], h: [0.02, 0.1], r: [0.42, 1.31, 0.46], b: [0, 0.02, 1], q: [-0.3, -0.6, 0.7], l: [0.02, 1.03, -0.42], n: [0.25, 0.05, -0.95], u: [-0.7, -0.5, -0.5], L: [0.44, -0.165, -0.1] }, CARRY),
    pose({ p: [0.13, -0.155, 0.03, 0.36, 0.09, 0], c: [0.7, 0.14, 0.05], h: [0.05, 0.1], r: [0.16, 1.3, 0.58], b: [0, 0.05, 1], q: [-0.6, -0.5, 0.6], l: [0.1, 1.06, -0.36], n: [0.45, 0.05, -0.88], u: [-0.5, -0.6, -0.6], L: [0.44, -0.165, -0.1] }, CARRY)];
  const cL = pose({ p: [-0.06, -0.12, -0.04, -0.34, 0.04, 0], c: [-0.95, 0.06, -0.08], h: [-0.1, 0.08], r: [0.1, 1.52, -0.22], b: [-0.62, 0.68, -0.4], e: [0.65, 0.72, 0.2], q: [0.85, -0.05, 0.5], l: [0.1, 1.0, -0.4], n: [0.4, 0.05, -0.9], u: [-0.6, -0.6, -0.5] }, CARRY);
  const mL = pose({ p: [-0.03, -0.11, -0.02, -0.1, 0.06, 0], c: [-0.45, 0.12, -0.04], r: [0.32, 1.3, -0.08], b: [0.15, 0.42, -0.9], e: [0.8, 0.5, 0.35], q: [0.4, -0.5, 0.75], l: [0.2, 1.04, -0.32], n: [0.6, 0.05, -0.75] }, CARRY);
  // straight down from behind the head, the whole body dropping with it
  const oR: Def = { L: [0.52, -0.16, -0.05] }, sO = [
    pose({ p: [-0.05, -0.05, 0.01, 0.12, -0.02, 0], c: [0.22, -0.1, 0], h: [0, 0.1], r: [-0.04, 1.86, 0.14], q: [0.45, 0.45, 0.8], l: [0.34, 1.2, -0.1], ...oR }, CARRY),
    pose({ p: [0.02, -0.06, 0.0, 0.08, 0.02, 0], c: [0.12, 0.02, 0], h: [0, 0.12], r: [0.24, 1.88, 0.11], q: [0.35, 0.25, 0.9], l: [0.28, 1.14, -0.2], n: [0.75, 0.05, -0.65], u: [-0.2, -0.7, -0.6], ...oR }, CARRY),
    pose({ p: [0.1, -0.1, 0.0, 0.0, 0.1, 0], c: [-0.06, 0.2, 0], h: [0, 0.16], r: [0.5, 1.6, 0.06], q: [0.1, -0.3, 0.95], l: [0.18, 1.06, -0.32], n: [0.5, 0.05, -0.85], u: [-0.5, -0.6, -0.6], ...oR }, CARRY),
    pose({ p: [0.16, -0.18, 0.0, -0.08, 0.2, 0], c: [-0.22, 0.42, 0], h: [0, 0.22], r: [0.6, 1.22, 0.03], q: [-0.15, -0.35, 0.95], l: [0.06, 1.02, -0.4], n: [0.35, 0.05, -0.93], u: [-0.7, -0.5, -0.5], ...oR }, CARRY),
    pose({ p: [0.19, -0.24, 0.0, -0.12, 0.28, 0], c: [-0.3, 0.6, 0], h: [0, 0.26], r: [0.52, 0.93, 0.02], q: [-0.4, -0.1, 0.95], l: [0.0, 1.0, -0.42], n: [0.3, 0.05, -0.95], u: [-0.75, -0.45, -0.5], ...oR }, CARRY)];
  const cO = pose({ p: [-0.09, -0.04, 0.02, 0.18, -0.05, 0], c: [0.3, -0.2, 0], h: [0, 0.08], r: [-0.1, 1.82, 0.18], b: [-0.96, -0.12, -0.08], e: [0, 1, 0], q: [0.5, 0.55, 0.7], l: [0.38, 1.24, 0], n: [0.98, 0.1, -0.2] }, CARRY);
  const mO = pose({ p: [-0.05, -0.07, 0.02, 0.18, 0.02, 0], c: [0.28, 0.04, 0], r: [0.24, 1.52, 0.3], b: [0.3, 0.92, 0.12], e: [0.94, -0.3, 0], q: [0, -0.2, 0.95], l: [0.38, 1.18, -0.06] }, CARRY);
  // elbow drawn back, blade level, then everything goes into a long lunge
  const tR: Def = { L: [0.62, -0.13, 0] }, sT = [
    pose({ p: [-0.09, -0.13, 0.03, 0.4, 0.04, 0], c: [0.85, 0.08, 0.02], h: [0, 0.1], r: [-0.14, 1.27, 0.42], b: [1, 0.03, 0], e: [0, -1, 0.1], q: [-0.95, 0.25, 0.35], l: [0.4, 1.16, -0.06], n: [0.95, 0.05, -0.3], ...tR }, CARRY),
    pose({ p: [0.08, -0.15, 0.0, 0.1, 0.12, 0], c: [0.25, 0.14, 0], h: [0, 0.1], r: [0.26, 1.32, 0.25], b: [1, 0.02, 0], e: [0, -1, 0], q: [-0.5, -0.4, 0.75], l: [0.24, 1.08, -0.26], n: [0.65, 0.05, -0.75], u: [-0.3, -0.7, -0.6], ...tR }, CARRY),
    pose({ p: [0.27, -0.19, -0.01, -0.22, 0.2, 0], c: [-0.52, 0.24, 0], h: [0, 0.1], r: [0.64, 1.37, 0.05], b: [1, 0.01, 0], e: [0, -1, 0], q: [0, -0.7, 0.7], l: [0, 1.0, -0.42], n: [0.3, 0.05, -0.95], u: [-0.75, -0.45, -0.5], ...tR }, CARRY)];
  const cT = pose({ p: [-0.11, -0.13, 0.04, 0.44, 0.02, 0], c: [0.95, 0.04, 0.03], h: [0, 0.1], r: [-0.2, 1.25, 0.43], b: [0.99, 0.06, -0.08], e: [0, -1, 0.1], q: [-0.95, 0.3, 0.35], l: [0.42, 1.18, -0.02] }, CARRY);
  // the shield as a fist
  const bs: Def = { r: [-0.12, 1.2, 0.46], b: [-0.3, 0.8, 0.4], e: [0.8, 0.5, 0.1], q: [-0.7, -0.3, 0.6], L: [0.42, -0.13, 0] }, sB = [
    pose({ p: [-0.05, -0.13, 0, 0.0, 0.06, 0], c: [-0.35, 0.08, 0], l: [0.24, 1.32, -0.1], n: [1, 0.05, -0.1], u: [0, -0.5, -0.85], ...bs }, CARRY), pose({ p: [0.1, -0.15, 0, 0.2, 0.12, 0], c: [0.2, 0.16, 0], l: [0.48, 1.37, 0.03], n: [1, 0.08, 0], u: [0.35, -0.4, -0.8], ...bs }, CARRY), pose({ p: [0.2, -0.16, 0.01, 0.34, 0.16, 0], c: [0.6, 0.22, 0], l: [0.63, 1.39, 0.08], n: [1, 0.1, 0.06], u: [0.4, -0.4, -0.8], ...bs }, CARRY)];
  const cB = pose({ p: [-0.07, -0.14, 0, -0.04, 0.04, 0], c: [-0.45, 0.05, 0], l: [0.2, 1.3, -0.12], n: [1, 0.05, -0.15], u: [-0.1, -0.5, -0.85], ...bs, L: [0.2, -0.145, -0.1] }, CARRY);
  const past = (p: Pose, d: Def) => pose(d, p);
  return {
    slashR: { wind: [[0.3, mR], [0.64, cR]], cut: sR, follow: past(sR[4], { p: [0.16, -0.16, -0.03, -0.34, 0.12, 0], c: [-0.8, 0.18, -0.06], r: [0.24, 1.26, -0.25], b: [-0.32, 0.02, -0.95], e: [-0.95, -0.2, 0.3] }), at: 0.24 },
    slashL: { wind: [[0.32, mL], [0.64, cL]], cut: sL, follow: past(sL[4], { p: [0.12, -0.15, 0.03, 0.42, 0.08, 0], c: [0.84, 0.12, 0.06], r: [0.03, 1.22, 0.58], b: [-0.34, -0.05, 0.94], e: [-0.94, -0.2, -0.3] }), at: 0.24 },
    over: { wind: [[0.32, mO], [0.66, cO]], cut: sO, follow: past(sO[4], { r: [0.48, 0.9, 0.03] }), at: 0.22 },
    stab: { wind: [[0.7, cT]], cut: sT, follow: past(sT[2], { r: [0.62, 1.35, 0.05] }), at: 0.2 },
    bash: { wind: [[0.6, cB]], cut: sB, follow: past(sB[2], { l: [0.6, 1.38, 0.07] }), at: 0.25 },
  };
})();
/** Smooth run through the keys (Catmull-Rom in time). */
function track(P: Pose[], T: number[], t: number, o: Pose) {
  const n = P.length - 1; let i = 0; while (i < n - 1 && t > T[i + 1]) i++; const a = P[i], b = P[i + 1], h = T[i + 1] - T[i], f = clamp((t - T[i]) / h), p = P[i - 1], q = P[i + 2], f2 = f * f, f3 = f2 * f;
  for (let k = 0; k < NK; k++) { const m0 = p ? (b[k] - p[k]) / (T[i + 1] - T[i - 1]) * h : 0, m1 = q ? (q[k] - a[k]) / (T[i + 2] - T[i]) * h : 0; o[k] = (2 * f3 - 3 * f2 + 1) * a[k] + (f3 - 2 * f2 + f) * m0 + (3 * f2 - 2 * f3) * b[k] + (f3 - f2) * m1; }
  return o;
}
const DIRS = [I.bx, I.ex, I.nx], EVEN5 = [0, 0.25, 0.5, 0.75, 1], EVEN3 = [0, 0.5, 1];
/** Between two poses; blade, edge and shield face turn along the arc instead of shrinking through the middle. */
function mixPose(a: Pose, b: Pose, t: number, o: Pose) {
  for (let k = 0; k < NK; k++) TMP[k] = mix(a[k], b[k], t);
  for (const d of DIRS) { const la = Math.hypot(a[d], a[d + 1], a[d + 2]) || 1, lb = Math.hypot(b[d], b[d + 1], b[d + 2]) || 1, c = clamp((a[d] * b[d] + a[d + 1] * b[d + 1] + a[d + 2] * b[d + 2]) / la / lb, -1, 1), w = Math.acos(c), s = Math.sin(w); if (s < 0.05) continue; const x = Math.sin((1 - t) * w) / s / la, y = Math.sin(t * w) / s / lb; for (let k = d; k < d + 3; k++) TMP[k] = a[k] * x + b[k] * y; }
  o.set(TMP); return o;
}
const TMP = new Float64Array(NK), KP: Pose[] = [], KT: number[] = [];
/** Point the blade so that its tip lies exactly at `th` from the knight's middle, keeping its rise. */
function aim(o: Pose, th: number) {
  const n = Math.hypot(o[I.bx], o[I.by], o[I.bz]) || 1, y = clamp(o[I.by] / n, -0.98, 0.98), h = BLADE_TIP * Math.sqrt(1 - y * y), x = o[I.rx] + o[I.px], z = o[I.rz] + o[I.pz], c = Math.cos(th), s = Math.sin(th), d = c * x + s * z, R = d + Math.sqrt(Math.max(0, h * h - x * x - z * z + d * d));
  o[I.bx] = (R * c - x) / BLADE_TIP; o[I.by] = y; o[I.bz] = (R * s - z) / BLADE_TIP;
}
/** Where a blow has the body at (phase, k). `rest` = what he comes back to, `start` = where the wind-up set out from (a combo starts at the end of the last cut). */
function blowPose(kind: SwingKind, phase: number, k: number, rest: Pose, start: Pose, o: Pose): Pose {
  const bl = BLOWS[kind], sp = SWINGS[kind];
  if (phase === 1) {
    const th = bladeAt(sp, k), s = sp.from !== sp.to ? (th - sp.from) / (sp.to - sp.from) : k * k * (3 - 2 * k) * 0.55 + k * 0.45; track(bl.cut, bl.cut.length === 5 ? EVEN5 : EVEN3, s, o);
    if (kind === 'slashR' || kind === 'slashL') { aim(o, th); const g = Math.sign(sp.to - sp.from); o[I.ex] = -Math.sin(th) * g; o[I.ey] = -0.12; o[I.ez] = Math.cos(th) * g; }
    else if (kind === 'stab') aim(o, th);
    else if (kind === 'over') { const a = mix(2.55, -0.6, s), f = sst(0.05, 0.6, Math.cos(a)), z0 = -(o[I.rz] + o[I.pz]) / BLADE_TIP * 0.8; o[I.bx] = Math.cos(a); o[I.by] = Math.sin(a); o[I.bz] = 0; if (f > 0) { aim(o, th); } o[I.bz] = mix(z0, o[I.bz], f); o[I.ex] = Math.sin(a); o[I.ey] = -Math.cos(a); o[I.ez] = 0; }
    return o;
  }
  KP.length = KT.length = 0;
  if (phase === 0) { const s0 = blowPose(kind, 1, 0, rest, start, new Float64Array(NK)); for (const r of ['Rx', 'Rz', 'Ra', 'Lx', 'Lz', 'La'] as const) s0[I[r]] = rest[I[r]]; KP.push(start); KT.push(0); for (const [t, q] of bl.wind) { KP.push(q); KT.push(t); } KP.push(s0); KT.push(1); return track(KP, KT, k, o); }
  const s1 = blowPose(kind, 1, 1, rest, start, new Float64Array(NK)), fo = bl.follow.slice(); if (kind === 'over' || kind === 'stab') for (const x of [I.bx, I.by, I.bz, I.ex, I.ey, I.ez]) fo[x] = s1[x]; if (kind === 'over') { fo[I.by] -= 0.06; }
  if (k > 0.45) for (const r of ['Rx', 'Rz', 'Ra', 'Lx', 'Lz', 'La'] as const) fo[I[r]] = s1[I[r]] = rest[I[r]];
  if (k < bl.at) return mixPose(s1, fo, 1 - (1 - k / bl.at) ** 2, o); return mixPose(fo, rest, sst(bl.at, 1, k), o);
}

// ---------------------------------------------------------------------------------------------- bones
const L1 = J.hipY - J.kneeY, L2 = J.kneeY - J.ankY, REACH = (L1 + L2) * 0.997, A1 = J.shY - J.elY, A2 = J.elY - J.wrY, WR = J.wrY - J.gripY, FT = { ha: J.ankY, ball: J.toeX, heel: 0.07 };
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), m4 = new THREE.Matrix4(), t0 = new V(), t1 = new V(), t2 = new V(), t3 = new V(), q0 = new Q(), q1 = new Q(), NOQ = new Q();
/** Turn: yaw to the right, lean forward, tip to the right. */
const turn = (o: THREE.Quaternion, yaw: number, lean: number, roll: number) => o.setFromAxisAngle(Y, -yaw).multiply(q0.setFromAxisAngle(Z, -lean)).multiply(q0.setFromAxisAngle(X, roll));
/** Frame from its y axis and roughly its x axis. */
const frame = (o: THREE.Quaternion, y: THREE.Vector3, x: THREE.Vector3) => { t0.copy(x).addScaledVector(y, -x.dot(y)); if (t0.lengthSq() < 1e-8) t0.set(y.y, -y.x, 0.01).addScaledVector(y, 0); t0.normalize(); t1.crossVectors(t0, y); return o.setFromRotationMatrix(m4.makeBasis(t0, y, t1)); };
/** Two bones from s towards t, the middle joint towards `pole`. Writes the joint into `e`, pulls t in if it is out of reach. */
function ik(s: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, e: THREE.Vector3) {
  t2.subVectors(t, s); let d = t2.length() || 1e-3; t2.divideScalar(d); const m = (l1 + l2) * 0.998, lo = Math.abs(l1 - l2) + 0.03; if (d > m || d < lo) { d = clamp(d, lo, m); t.copy(s).addScaledVector(t2, d); }
  t3.copy(pole).addScaledVector(t2, -pole.dot(t2)); if (t3.lengthSq() < 1e-6) t3.set(-t2.y, t2.x, 0.01); t3.normalize(); const c = (l1 * l1 - l2 * l2 + d * d) / (2 * d); return e.copy(s).addScaledVector(t2, c).addScaledVector(t3, Math.sqrt(Math.max(0, l1 * l1 - c * c)));
}
interface Foot { /** where the sole stands when flat, heading, pitch (toe up > 0), height off the ground */ X: number; Z: number; a: number; p: number; h: number; /** the ankle that follows from these (body frame) */ x: number; y: number; z: number; /** a step under way */ t: number; T: number; x0: number; z0: number; a0: number; p0: number; h0: number; /** walking: how far position, heading, height and pitch are from the ideal path */ cx: number; cz: number; ca: number; cy: number; cp: number; /** setting off: stays down until its own next step */ hold: boolean }
/** The sole rolls over the ball or the heel, so a pitched foot still touches where it stood. */
function roll(f: Foot) { const pv = f.p < 0 ? FT.ball : -FT.heel, c = Math.cos(f.p), s = Math.sin(f.p), r = pv * (1 - c) - FT.ha * s; f.x = f.X + Math.cos(f.a) * r; f.z = f.Z + Math.sin(f.a) * r; f.y = FT.ha * c - pv * s + f.h; }

export class Knight3D {
  readonly root = new THREE.Group(); readonly sword: THREE.Object3D;
  private bones: THREE.Bone[] = []; private skel: THREE.Skeleton; private mesh: THREE.SkinnedMesh;
  private cur: Pose = CARRY.slice(); private from: Pose = CARRY.slice(); private tgt: Pose = CARRY.slice(); private rest: Pose = CARRY.slice(); private bl = 1; private blT = 0.2; private sw: SwingKind | null = null; private ph = 0; private k = 0;
  private t = Math.random() * 9; private cyc = 0; private g = 0; private sv = 0; private back = 1; private T = 0; private yaw = NaN; private blk = 0; private low = 0; private dn = 0; private run = 0;
  private feet = [0, 1].map((i) => ({ X: CARRY[i ? I.Lx : I.Rx], Z: CARRY[i ? I.Lz : I.Rz], a: CARRY[i ? I.La : I.Ra], p: 0, h: 0, x: CARRY[i ? I.Lx : I.Rx], y: J.ankY, z: CARRY[i ? I.Lz : I.Rz], t: 1, T: 0.2, x0: 0, z0: 0, a0: 0, p0: 0, h0: 0, cx: 0, cz: 0, ca: 0, cy: 0, cp: 0, hold: false })) as [Foot, Foot];
  private heel = [[0, 0, 0], [0, 0, 0]]; // of a planted foot behind him: pitch, forward and up at the ankle
  private sway = new Float64Array(8); // tassets R, L, skirt front, back: angle, speed
  private qp = new Q(); private qb = new Q(); private qc = new Q(); private qh = new Q(); private S = new V(); private E = new V(); private W = new V(); private G = new V(); private dU = new V(); private dF = new V(); private bd = new V(); private ed = new V(); private pl = new V(); private H = new V(); private hipP = new V(); private off = new V();
  constructor(readonly lod: 0 | 1 = 0, readonly kind: 'knight' | 'paladin' = 'knight') {
    for (let i = 0; i < BONES; i++) { const b = new THREE.Bone(); b.position.set(...BIND[i]); this.bones.push(b); this.root.add(b); }
    this.skel = new THREE.Skeleton(this.bones, BIND.map(([x, y, z]) => new THREE.Matrix4().makeTranslation(-x, -y, -z)));
    this.mesh = new THREE.SkinnedMesh(kind === 'paladin' ? paladinGeometry(lod) : knightGeometry(lod), knightMats()); this.mesh.name = 'knight'; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.boundingSphere = new THREE.Sphere(new V(0.2, 0.95, 0), 2.2); // the sword at full stretch included
    this.root.add(this.mesh); this.mesh.bind(this.skel, new THREE.Matrix4()); this.root.name = 'knight'; this.sword = this.bones[B.sword]; this.sword.name = 'sword'; this.sword.add(...(kind === 'paladin' ? bladeEnds(HAMMER3D.tip, HAMMER3D.base) : bladeEnds())); this.bones[B.shield].name = 'shield';
    this.update({ v: 0, dir: 0, dt: 0, m: { swing: null, phase: 0, k: 0, block: 0, shield: 1, jolt: 0, parry: 0 } });
  }
  dispose() { this.root.removeFromParent(); this.skel.dispose(); }

  update(p: KnightPose) {
    const num = (x: number | undefined, d = 0) => (Number.isFinite(x) ? x as number : d), dt = clamp(num(p.dt), 0, 0.1), v = p.down ? 0 : clamp(num(p.v), 0, 12), dir = wrap(num(p.dir)), m = p.m, look = clamp(num(p.pitch), -1.2, 1.2); this.t += dt;
    this.dn = clamp(this.dn + (p.down ? dt / 0.62 : -dt / 0.8)); const dn = p.down ? this.dn * this.dn * (1.6 - 0.6 * this.dn) : sst(0, 1, this.dn);
    this.upper(m, dt); this.legs(v, dir, dt, m.swing != null && m.phase >= 1);
    this.solve(m, dt, look, dn);
  }
  /** Which pose the hands and the trunk are in: guard and carry underneath, the blow over it, blended from wherever they were when something new starts. */
  private upper(m: MeleeState, dt: number) {
    const f = (x: number, d = 0) => (Number.isFinite(x) ? x : d), sh = f(m.shield, 1), e = (r: number) => 1 - Math.exp(-dt * r); this.low += ((sh < 0 ? 0 : 1 - sst(0.02, 0.2, sh)) - this.low) * e(9); this.blk += (clamp(f(m.block)) - this.blk) * e(20);
    const swing = m.swing && BLOWS[m.swing] ? m.swing : null, ph = swing ? clamp(f(m.phase), 0, 2) | 0 : 0, k = swing ? clamp(f(m.k)) : 0;
    mixPose(CARRY, BLOCK, this.blk * (1 - this.low * 0.8), this.rest); if (this.low > 0.01) for (let i = I.lx; i <= I.uz; i++) this.rest[i] = mix(this.rest[i], SLACK[i], this.low);
    const jump = swing !== this.sw || ph < this.ph || (ph === this.ph && k < this.k - 0.05) || (ph > this.ph && (this.k < 0.7 || ph > this.ph + 1));
    if (jump) { this.from.set(this.cur); this.bl = swing && ph === 0 && k < 0.25 ? 1 : 0; this.blT = !swing ? 0.24 : ph === 1 ? 0.05 : 0.12; }
    this.sw = swing; this.ph = ph; this.k = k; this.bl = Math.min(1, this.bl + dt / this.blT);
    if (swing) { blowPose(swing, ph, k, this.rest, this.from, this.tgt); if (this.low > 0.01 && swing !== 'bash') for (let i = I.lx; i <= I.uz; i++) this.tgt[i] = mix(this.tgt[i], SLACK[i], this.low); } else this.tgt.set(this.rest);
    if (this.bl < 1) mixPose(this.from, this.tgt, sst(0, 1, this.bl), this.cur); else this.cur.set(this.tgt);
  }
  /** Feet: the soldiers' foot path while he travels, planted feet and real steps while he stands, fights or turns on the spot. */
  private legs(v: number, dir: number, dt: number, blow: boolean) {
    const F = this.feet, y = Number.isFinite(this.root.rotation.y) ? this.root.rotation.y : 0; let dy = wrap(y - this.yaw); if (!Number.isFinite(dy) || Math.abs(dy) > 1) dy = 0; this.yaw = y;
    const go = v > 0.2, c = Math.cos(dy), s = Math.sin(dy), mx = v * dt * Math.cos(dir), mz = v * dt * Math.sin(dir); for (const f of F) { f.a = wrap(f.a + dy); const u = f.x0 - mx, w = f.z0 - mz; f.x0 = u * c - w * s; f.z0 = u * s + w * c; const q = f.X - mx, r = f.Z - mz; f.X = q * c - r * s; f.Z = q * s + r * c; } // what stands on the ground stays there
    this.sv = this.sv < 0.2 ? v : this.sv + (v - this.sv) * (1 - Math.exp(-dt * 7));
    // backwards is the same path run in reverse; the hips turn part of the way towards a sidestep
    const cd = Math.cos(dir); if (go && (this.back > 0 ? cd < -0.3 : cd > 0.3 || (this.g === 0 && cd > -0.05))) this.back = -this.back; const T = wrap(this.back > 0 ? dir : dir + Math.PI), side = Math.abs(Math.sin(T)), D = Math.max(0.8, stepLen(this.sv) * mix(0.86, 1, sst(2, 4, this.sv)) * (1 - 0.34 * side) * (this.back > 0 ? 1 : 0.84)), st = clamp(0.8 / D, 0.19, 0.6);
    if (go) {
      const first = this.g === 0; let rear = 0; if (first) { this.T = T; const ax = Math.cos(T), az = Math.sin(T); rear = (F[0].x * ax + F[0].z * az < F[1].x * ax + F[1].z * az) === this.back > 0 ? 0 : 1; this.cyc = (this.back > 0 ? st - 0.02 : 0.02) - rear * 0.5; } // the foot that is behind goes first
      this.T += wrap(T - this.T) * (1 - Math.exp(-dt * 9)); this.g = Math.min(1, this.g + dt * Math.max(3.4, v * 1.6)); this.cyc = (this.cyc + this.back * v * dt / D) % 1; this.run = clamp((0.6 - st) / 0.3);
      const hy = this.T * 0.5, ax = Math.cos(this.T), az = Math.sin(this.T), wd = 0.085 + 0.06 * side;
      for (const i of [0, 1] as const) {
        const f = F[i], sd = i ? -1 : 1, t = ((this.cyc + i * 0.5) % 1 + 1) % 1, g = footPath(FT, t, D), x0 = g.x - (g.pitch < 0 ? FT.ball * (1 - Math.cos(g.pitch)) : -FT.heel * (1 - Math.cos(g.pitch))) + FT.ha * Math.sin(g.pitch), a = hy + sd * 0.1, lift = g.y - (FT.ha * Math.cos(g.pitch) - (g.pitch < 0 ? FT.ball : -FT.heel) * Math.sin(g.pitch));
        if (first) f.hold = i !== rear && f.h < 0.02; if (t < st) f.hold = false; const sw = t >= st && !f.hold, u = (t - st) / (1 - st), left = 1 - sst(0, 0.85, this.back > 0 ? u : 1 - u), fx = -Math.sin(hy) * wd * sd + ax * (x0 + 0.02), fz = Math.cos(hy) * wd * sd + az * (x0 + 0.02);
        // a planted sole stays where it is in the world, whatever the path says (turning, speeding up, changing direction); the next swing makes up the difference
        if (first || !sw) { f.cx = f.X - fx; f.cz = f.Z - fz; f.ca = wrap(f.a - a); } if (sw) { f.X = fx + f.cx * left; f.Z = fz + f.cz * left; f.a = a + f.ca * left; }
        const pi = f.hold ? 0 : g.pitch * Math.max(0.25, Math.cos(this.T - f.a)), up = f.hold ? 0 : lift * (1 - 0.35 * side), e = Math.exp(-dt * 16); if (first) { f.cy = f.h - up; f.cp = f.p - pi; }
        f.cy *= e; f.cp *= e; f.p = pi + f.cp; f.h = Math.max(0, up + f.cy); f.t = 1; roll(f);
      }
    } else {
      if (this.g > 0) { this.g = 0; for (const f of F) f.t = 1; } this.T *= Math.exp(-dt * 9); this.run *= Math.exp(-dt * 9);
      const c0 = this.cur, need = F.map((f, i) => { const X1 = c0[i ? I.Lx : I.Rx], Z1 = c0[i ? I.Lz : I.Rz], A = c0[i ? I.La : I.Ra]; return Math.hypot(f.X - X1, f.Z - Z1) + 0.12 * Math.abs(wrap(f.a - A)) + (f.h > 0.012 ? 1 : 0); });
      for (const i of [0, 1] as const) {
        const f = F[i], o = F[1 - i], tx = c0[i ? I.Lx : I.Rx], tz = c0[i ? I.Lz : I.Rz], ta = c0[i ? I.La : I.Ra];
        if (f.t >= 1 && need[i] > (blow ? 0.06 : 0.085) && need[i] >= need[1 - i] - (o.t < 1 ? 9 : 0) && (o.t > 0.75 || f.h > 0.03)) { f.t = 0; f.x0 = f.X; f.z0 = f.Z; f.a0 = f.a; f.p0 = f.p; f.h0 = f.h; f.T = blow ? 0.19 : clamp(0.18 + 0.3 * Math.hypot(f.X - tx, f.Z - tz), 0.2, 0.34); }
        if (f.t < 1) { f.t = Math.min(1, f.t + dt / f.T); const u = f.t, w = sst(0, 1, u), d = Math.hypot(f.x0 - tx, f.z0 - tz), fw = Math.sign(tx - f.x0) * clamp(d / 0.3); f.X = mix(f.x0, tx, w); f.Z = mix(f.z0, tz, w); f.a = f.a0 + wrap(ta - f.a0) * w; f.p = f.p0 * (1 - sst(0, 0.5, u)) + fw * (-0.35 * Math.sin(Math.PI * clamp(u / 0.6)) + 0.2 * Math.sin(Math.PI * clamp((u - 0.5) / 0.5))); f.h = f.h0 * (1 - w) + (0.03 + 0.11 * Math.min(0.6, d)) * Math.sin(Math.PI * u); }
        else { f.h *= Math.exp(-dt * 20); f.p *= Math.exp(-dt * 16); } roll(f);
      }
    }
  }
  private put(b: number, p: THREE.Vector3, q: THREE.Quaternion) { const o = this.bones[b]; o.position.copy(p); o.quaternion.copy(q); }
  /** From the numbers to the bones. */
  private solve(m: MeleeState, dt: number, look: number, dn: number) {
    const c = this.cur, up = 1 - dn, { qp, qb, qc, qh, S, E, W, G, dU, dF, bd, ed, pl, H } = this, w = this.g * up, st = clamp(0.8 / stepLen(this.sv), 0.19, 0.6), tr = this.cyc * Math.PI * 2, run = this.run, jl = clamp(Number.isFinite(m.jolt) ? m.jolt : 0), pr = clamp(Number.isFinite(m.parry) ? m.parry : 0), still = up * (1 - 0.7 * w);
    const f = (k: Key) => mix(c[I[k]], FALLEN[I[k]], dn), br = Math.sin(this.t * 1.9), ws = Math.sin(this.t * 0.62) + 0.4 * Math.sin(this.t * 1.13 + 1), swing = Math.cos(tr) * w, fwd = Math.cos(this.T) * this.back, bob = mix(0.014, -0.03, run) * Math.cos((this.cyc - st / 2) * Math.PI * 4) * w;
    // trunk. The gait turns the hips with the leading leg and the shoulders against it; he leans into where he goes
    const ca = f('ca') + swing * (0.07 + 0.07 * run) * Math.cos(this.T) + ws * 0.018 * still, cp = f('cp') + (0.03 + 0.13 * run) * fwd * w - look * 0.22 * up - 0.13 * jl + br * 0.012 * still, cr = f('cr') + (0.05 + 0.05 * run) * Math.sin(this.T) * this.back * w;
    turn(qp, mix(f('pa'), this.T * 0.5 + f('pa') * 0.3, w) - swing * (0.09 + 0.06 * run) * Math.cos(this.T), f('pp') + 0.05 * run * fwd * w, f('pr') + 0.045 * Math.sin(tr - 0.6) * w + ws * 0.012 * still); turn(qc, ca, cp, cr); qb.copy(qp).slerp(qc, 0.5);
    const P = this.hipP.set(f('px') * (1 - 0.6 * w) - 0.04 * jl * up, 0.98 + f('py') * mix(1, this.sw ? 0.75 : mix(0.42, 0.7, run), w) + bob - 0.02 * run * w + br * 0.002 * still, f('pz') + 0.022 * Math.cos((this.cyc - st / 2) * Math.PI * 2) * w + ws * 0.012 * still);
    const F = this.feet, lie = sst(0, 0.85, dn); for (const i of [0, 1] as const) { // hips never rise further than the planted legs allow
      const k = F[i], h = t2.set(0, J.hipY - 0.98, i ? -J.hipZ : J.hipZ).applyQuaternion(qp).add(P), hl = this.heel[i], up2 = (1 - w) * up * 0.75 * sst(0.3, 0.62, (h.x - k.x) * Math.cos(k.a) + (h.z - k.z) * Math.sin(k.a) + 0.12) * (k.y < J.ankY + 0.02 ? 1 : 0); hl[0] += (up2 - hl[0]) * (1 - Math.exp(-dt * 22)); hl[1] = FT.ball * (1 - Math.cos(hl[0])) + FT.ha * Math.sin(hl[0]); hl[2] = FT.ha * (Math.cos(hl[0]) - 1) + FT.ball * Math.sin(hl[0]); // the driving foot comes up on its ball
      const d = Math.hypot(h.x - k.x - Math.cos(k.a) * hl[1], h.z - k.z - Math.sin(k.a) * hl[1]), top = k.y + hl[2] + Math.sqrt(Math.max(0.09, REACH * REACH - d * d)); if (h.y > top && dn < 0.4) P.y -= h.y - top; }
    this.put(B.pelvis, P, qp); const bel = t2.set(0, J.belY - 0.98, 0).applyQuaternion(qp).add(P); this.put(B.belly, bel, qb); const che = this.bones[B.chest].position.set(0, J.cheY - J.belY, 0).applyQuaternion(qb).add(bel); this.bones[B.chest].quaternion.copy(qc);
    turn(qh, f('ha') + ca * 0.12 * up, f('hp') - look * 0.7 * up + 0.05 * jl + br * 0.006 * still, cr * 0.3); this.bones[B.head].position.set(0, J.neckY - J.cheY, 0).applyQuaternion(qc).add(che); this.bones[B.head].quaternion.copy(qh);
    // ---- right arm: the fist goes where the blow has it and the arm follows
    const off = this.off.set(P.x, P.y - 0.98, P.z); H.set(f('rx'), f('ry'), f('rz')).add(off); H.x -= swing * 0.05 * (1 + run); H.y += (br * 0.004 + ws * 0.003) * still; bd.set(f('bx'), f('by'), f('bz')).normalize(); if (still > 0.01 && !this.sw) { bd.y += ws * 0.02 * still; bd.z += br * 0.012 * still; bd.normalize(); }
    ed.set(f('ex'), f('ey'), f('ez')); ed.addScaledVector(bd, -ed.dot(bd)).normalize(); this.arm(0, H, bd, ed, pl.set(f('qx'), f('qy'), f('qz')), qc, che, dn);
    const sb = this.bones[B.sword]; frame(sb.quaternion, bd, ed); sb.position.copy(H); if (dn > 0) { const o = sst(0.35, 1, dn); sb.position.lerp(t2.set(0.02, 0.035, 0.78), o); frame(q1, t3.set(0.93, 0, 0.36).normalize(), t2.set(-0.36, 0, 0.93)); sb.quaternion.slerp(q1, o); }
    // ---- left arm: fist and elbow first, then the shield is strapped along that forearm
    const L = G.set(f('lx') - 0.13 * jl + 0.1 * pr, f('ly') + 0.03 * jl + 0.05 * pr, f('lz') - 0.14 * pr).add(off); L.x += swing * 0.03 * (1 + run); L.y += (br * 0.004) * still; pl.set(f('ux'), f('uy'), f('uz')); this.sh(1, L, qc, che, S); W.copy(L); ik(S, W, A1, A2 + WR, pl, E); L.copy(W); dF.subVectors(W, E).normalize(); W.addScaledVector(dF, -WR);
    const n = t2.set(f('nx'), f('ny') + 0.25 * jl, f('nz') - 0.5 * pr).normalize(), q = n.dot(dF); n.addScaledVector(dF, -q * 0.65).normalize(); // mostly square to the forearm, partly as asked: straps give
    const ax = ed.copy(dF).addScaledVector(n, -dF.dot(n)).normalize(), bk = this.bones[B.shield], ny = dU.crossVectors(ax, n); { const a = Math.atan2(t0.crossVectors(ny, t1.set(0, 1, 0).addScaledVector(n, -n.y)).dot(n), t1.dot(ny)) * 0.75 * (1 - this.low) * up; ny.applyAxisAngle(n, a); ax.applyAxisAngle(n, a); } // point down, whatever the forearm does // forearm across the back, tilted by the straps' angle
    pl.set(0, 0, 0).addScaledVector(ny, SHIELD_ARM[2]).addScaledVector(ax, SHIELD_ARM[1]).normalize(); frame(bk.quaternion, pl, n); bk.position.set(...SHIELD_GRIP).applyQuaternion(bk.quaternion).multiplyScalar(-1).add(L); bd.copy(ny);
    this.limb2(1, S, E, W, qc); frame(q1, t3.copy(dF).negate(), bd); const hb = this.bones[B.hand + 1]; hb.position.copy(L); hb.quaternion.copy(q1);
    if (dn > 0) { const o = sst(0.4, 1, dn); bk.position.lerp(t2.set(0.12, 0.07, -0.86), o); frame(q1, t3.set(0.86, 0.05, -0.5).normalize(), t2.set(0.03, 1, 0.12)); bk.quaternion.slerp(q1, o); }
    // ---- legs
    const thp = [0, 0]; for (const i of [0, 1] as const) {
      const k = F[i], sd = i ? -1 : 1, hip = S.set(0, J.hipY - 0.98, sd * J.hipZ).applyQuaternion(qp).add(P), hl = this.heel[i], A = W.set(k.x + Math.cos(k.a) * hl[1], k.y + hl[2], k.z + Math.sin(k.a) * hl[1]), a = k.a; let pi = k.p - hl[0], yw = a; if (dn > 0) { A.lerp(t2.set(FALLEN[i ? I.Lx : I.Rx], 0.075, FALLEN[i ? I.Lz : I.Rz]), lie); A.y += 0.22 * Math.sin(Math.PI * lie) * (i ? 1 : 0.4); pi = mix(pi, 1.25, lie); yw = mix(a, sd * 0.5, lie); }
      const kh = mix(yw, this.T * 0.5 * w, 0.4) + sd * 0.1; pl.set(Math.cos(kh) * (1 - lie), lie * 1.2 + 0.05, Math.sin(kh) + sd * lie * 0.45); ik(hip, A, L1, L2, pl, E); dU.subVectors(E, hip).normalize(); dF.subVectors(A, E).normalize();
      const kx = t3.copy(pl).addScaledVector(dU, -pl.dot(dU)); if (kx.lengthSq() < 1e-5) kx.set(1, 0, 0); G.copy(kx).normalize(); const th = this.bones[B.thigh + i], sn = this.bones[B.shin + i], kn = this.bones[B.knee + i]; th.position.copy(hip); frame(th.quaternion, t2.copy(dU).negate(), G); sn.position.copy(E); G.copy(pl).addScaledVector(dF, -pl.dot(dF)); if (G.lengthSq() < 1e-5) G.set(1, 0, 0); frame(sn.quaternion, t2.copy(dF).negate(), G); kn.position.copy(E); kn.quaternion.copy(th.quaternion).slerp(sn.quaternion, 0.5);
      const ft = this.bones[B.foot + i], to = this.bones[B.toe + i]; turn(ft.quaternion, yw, -pi, 0); ft.position.copy(A); to.position.set(J.toeX, 0.03 - J.ankY, 0).applyQuaternion(ft.quaternion).add(A); turn(to.quaternion, yw, -(pi < 0 ? pi * mix(hl[0] > 0.02 ? 0 : 0.12, 0.55, sst(J.ankY + 0.06, J.ankY + 0.2, k.y)) : pi), 0);
      t2.copy(dU).applyQuaternion(q1.copy(qp).invert()); thp[i] = Math.atan2(t2.x, -t2.y);
    }
    // ---- what hangs: tassets lie on the thighs, the skirt and they swing after the body
    const W0 = this.sway, spring = (i: number, to: number, kk: number, dd: number) => { const n2 = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n2; for (let j = 0; j < n2; j++) { W0[i + 1] += ((to - W0[i]) * kk - W0[i + 1] * dd) * h; W0[i] += W0[i + 1] * h; } if (!Number.isFinite(W0[i])) W0[i] = W0[i + 1] = 0; return W0[i]; };
    for (const i of [0, 1] as const) { const a = spring(i * 2, Math.max(-0.06, thp[i] * 0.8 - 0.1), 420, 17), b = this.bones[B.tas + i]; b.position.set(BIND[B.tas][0], J.tasY - 0.98, i ? -J.tasZ : J.tasZ).applyQuaternion(qp).add(P); b.quaternion.copy(qp).multiply(q0.setFromAxisAngle(Z, a)).multiply(q1.setFromAxisAngle(X, (i ? 1 : -1) * 0.1 * Math.max(0, a))); }
    for (const [b, i, sg] of [[B.flapF, 4, 1], [B.flapB, 6, -1]] as const) { spring(i, 0, 160, 9); this.bones[b].position.set(BIND[b][0], BIND[b][1] - 0.98, 0).applyQuaternion(qp).add(P); this.bones[b].quaternion.copy(qp).multiply(q0.setFromAxisAngle(Z, sg * W0[i])); }
  }
  /** Shoulder joint of arm i, drawn a little towards where the hand reaches. */
  private sh(i: 0 | 1, to: THREE.Vector3, qc: THREE.Quaternion, che: THREE.Vector3, o: THREE.Vector3) { o.set(J.shX, J.shY - J.cheY, i ? -J.shZ : J.shZ).applyQuaternion(qc).add(che); t2.subVectors(to, o); const d = t2.length() || 1; return o.addScaledVector(t2, clamp(d - 0.4, 0, 0.12) * 0.42 / d); }
  private arm(i: 0 | 1, H: THREE.Vector3, bd: THREE.Vector3, ed: THREE.Vector3, pole: THREE.Vector3, qc: THREE.Quaternion, che: THREE.Vector3, dn: number) {
    const { S, E, W, dF, G } = this, hb = this.bones[B.hand + i]; this.sh(i, H, qc, che, S); dF.subVectors(H, S).normalize();
    for (let k = 0; k < 3; k++) { // the fist turns between the blade's edge and the forearm; the wrist sits behind it
      G.copy(ed).multiplyScalar(0.62 - 0.4 * dn).addScaledVector(dF, 0.62); G.addScaledVector(bd, -G.dot(bd)); if (G.lengthSq() < 1e-4) G.copy(ed); G.normalize(); W.copy(H).addScaledVector(G, -WR * 0.8).addScaledVector(dF, -WR * 0.25); const w0 = t1.copy(W); ik(S, W, A1, A2, pole, E); if (k === 2) H.add(W).sub(w0); dF.subVectors(W, E).normalize(); }
    this.limb2(i, S, E, W, qc); hb.position.copy(H); t2.copy(G).negate(); frame(hb.quaternion, t2, bd);
  }
  /** Upper arm, elbow, forearm and the pauldron that half follows. */
  private limb2(i: 0 | 1, S: THREE.Vector3, E: THREE.Vector3, W: THREE.Vector3, qc: THREE.Quaternion) {
    const { dU, dF } = this; dU.subVectors(E, S).normalize(); dF.subVectors(W, E).normalize(); const bend = this.pl.copy(dF).addScaledVector(dU, -dF.dot(dU)); if (bend.lengthSq() < 1e-4) bend.set(1, 0, 0).applyQuaternion(qc); bend.normalize();
    const u = this.bones[B.arm + i], f = this.bones[B.fore + i], e = this.bones[B.elb + i], p = this.bones[B.pad + i]; u.position.copy(S); frame(u.quaternion, t2.copy(dU).negate(), bend); f.position.copy(E); frame(f.quaternion, t2.copy(dF).negate(), t3.copy(bend).addScaledVector(dU, -0.6)); e.position.copy(E); e.quaternion.copy(u.quaternion).slerp(f.quaternion, 0.5);
    t2.set(0, -1, 0).applyQuaternion(qc); q1.setFromUnitVectors(t2, dU); p.position.copy(S); p.quaternion.copy(NOQ).slerp(q1, 0.52).multiply(qc);
  }
}
