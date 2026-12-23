// t202: the Futuristic Beekeeper, sculpted after its reference art: a quilted off-white hazmat suit, brass-rimmed helmet with a wire-mesh
// veil, and a smoker furnace on the back with ribbed hoses and a chimney. Walks on the soldier leg rig, arms swinging.
import * as THREE from 'three';
import { Sculpt, creatureMaterial, clamp01, mixN, noise3, type V3, type Surf } from './creature';

const SUIT: Surf = { c: 0x5f5543, c2: 0xcdc2a6, rough: 0.92 }, PLATE: Surf = { c: 0x7d7462, c2: 0xd2c8b0, rough: 0.5, metal: 0.1 }, BRASS: Surf = { c: 0x5e4522, c2: 0xb08a4c, rough: 0.38, metal: 0.65 }, STEEL: Surf = { c: 0x4c4d48, c2: 0x9a988c, rough: 0.45, metal: 0.5 }, HIDE: Surf = { c: 0x33241a, c2: 0x7a5c42, rough: 0.75 }, MESH: Surf = { c: 0x0d0c0a, c2: 0x76643f, rough: 0.45, metal: 0.5 };
/** Where the chimney smokes (model space, metres). */
export const CHIMNEY: V3 = [-0.36, 1.74, 0.07];

export function apiarist(d: number): THREE.Group {
  const k = new Sculpt(d), near = d > 0.8;
  /** ribbed hose along a curve */
  const hose = (pts: V3[], r: number, ribs: number, s = BRASS) => { const cv = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n = near ? ribs * 3 : pts.length * 2, P: V3[] = [], R: number[] = []; for (let i = 0; i <= n; i++) { const p = cv.getPoint(i / n); P.push([p.x, p.y, p.z]); R.push(near ? r * (i % 3 === 0 ? 0.8 : 1.08) : r); } if (near) k.grid(n + 1, 7, (i, j) => { const T = cv.getTangent(i / n), U = new THREE.Vector3(0, 0, 1).cross(T).normalize(), V = new THREE.Vector3().crossVectors(T, U), a = j / 7 * Math.PI * 2; return { p: [P[i][0] + (U.x * Math.cos(a) + V.x * Math.sin(a)) * R[i], P[i][1] + (U.y * Math.cos(a) + V.y * Math.sin(a)) * R[i], P[i][2] + (U.z * Math.cos(a) + V.z * Math.sin(a)) * R[i]], shade: i % 3 === 0 ? 0.35 : 1, mix: i % 3 === 0 ? 0 : 0.45 }; }, s, true, true); else k.tube(P, R, s, { seg: 6 }); };
  for (const sd of [-1, 1]) { // ---- legs: baggy trousers into strapped boots
    const z = 0.105 * sd; k.rig = { hip: [0, 0.95, z], knee: [0.01, 0.51, z], code: sd < 0 ? 3 : 3.5 };
    k.loft([[1.02, 0, 0.11, 0.1], [0.9, 0.005, 0.122, 0.108], [0.74, 0.012, 0.108, 0.098], [0.6, 0.008, 0.094, 0.088], [0.5, 0.004, 0.086, 0.082], [0.43, -0.006, 0.09, 0.084]], SUIT, { z, fold: 0.24, rows: 15, seg: 16, knee: (y) => clamp01((0.545 - y) / 0.07) });
    k.loft([[0.49, -0.004, 0.086, 0.082], [0.38, -0.012, 0.096, 0.088], [0.28, -0.006, 0.094, 0.088], [0.225, 0, 0.076, 0.072]], SUIT, { z, fold: 0.26, rows: 9, seg: 16, knee: () => 1 });
    k.slab([0.078, 0.52, z], [0.034, 0.085, 0.06], PLATE, { pow: 5.5, knee: 0.5, rot: [0, 0, 0.04] }); k.slab([0.066, 0.52, z], [0.034, 0.098, 0.07], BRASS, { pow: 5.5, knee: 0.5, seg: 12, rings: 6, shade: 0.7 }); // knee armour in a brass frame
    k.loft([[0.26, -0.004, 0.08, 0.074, 2.4, 1.1], [0.2, -0.004, 0.07, 0.064], [0.12, 0.008, 0.078, 0.064], [0.06, 0.05, 0.13, 0.064, 3], [0.03, 0.055, 0.14, 0.066, 3.4]], HIDE, { z, knee: () => 1, rows: 10, fold: 0.06 });
    for (const y of [0.235, 0.165]) k.loft([[y + 0.012, -0.002, 0.08, 0.073], [y - 0.012, -0.002, 0.08, 0.073]], BRASS, { z, knee: () => 1, rows: 2, seg: 12 });
    k.slab([0.14, 0.07, z], [0.056, 0.034, 0.056], { ...HIDE, c: 0x75695a, c2: 0xb0a48e }, { pow: 3, knee: 1, seg: 12, rings: 6 }); k.brick([0.052, 0.014, z], [0.135, 0.014, 0.058], { c: 0x15110e, rough: 0.95 }, { knee: 1, b: 0.004 }); if (near) for (let i = 0; i < 6; i++) k.brick([-0.06 + i * 0.045, 0.012, z], [0.012, 0.013, 0.064], { c: 0x0e0b09, rough: 0.95 }, { knee: 1, b: 0.003 }); // lugged sole
  }
  { const z = 0.17; k.rig = { hip: [0, 0.95, 0.105], knee: [0.01, 0.51, 0.105], code: 3.5 }; k.loft([[0.785, 0.01, 0.128, 0.117], [0.745, 0.012, 0.127, 0.116]], HIDE, { z: 0.105, rows: 2 }); k.brick([0.035, 0.76, z + 0.045], [0.04, 0.085, 0.028], STEEL, { b: 0.012 }); k.brick([-0.05, 0.78, z + 0.035], [0.034, 0.07, 0.026], BRASS, { b: 0.01, shade: 0.7 }); k.brick([0.035, 0.83, z + 0.047], [0.042, 0.016, 0.031], BRASS); } // thigh canisters
  k.rig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };
  // ---- body: quilted suit, belt, harness, chest instruments
  k.loft([[0.9, 0, 0.11, 0.13], [0.98, 0, 0.135, 0.18], [1.1, 0.004, 0.135, 0.175], [1.26, 0.008, 0.15, 0.195], [1.42, -0.004, 0.142, 0.198], [1.51, -0.01, 0.1, 0.135], [1.55, 0, 0.085, 0.095]], SUIT, { fold: 0.2, seg: 24, rows: 22 });
  k.loft([[1.075, 0.002, 0.147, 0.19, 2.6], [1.02, 0.002, 0.147, 0.19, 2.6]], HIDE, { rows: 2, seg: 20 }); k.brick([0.148, 1.048, 0], [0.012, 0.03, 0.036], BRASS);
  for (const a of near ? [-1.9, -1.35, -0.75, 0.75, 1.35, 1.9] : [-1.35, -0.75, 0.75, 1.35]) k.brick([Math.cos(a) * 0.165, 1.03, Math.sin(a) * 0.21], [0.026, 0.05, 0.04], a > 0 ? STEEL : HIDE, { rot: [0, -a, 0], b: 0.009, shade: 1.1 });
  for (const sd of [-1, 1]) k.tube([[-0.15, 1.42, 0.13 * sd], [-0.03, 1.535, 0.14 * sd], [0.12, 1.46, 0.13 * sd], [0.16, 1.3, 0.12 * sd], [0.145, 1.08, 0.13 * sd]], [0.022, 0.022, 0.022, 0.022, 0.022], HIDE, { seg: 6, flat: 1.5 });
  k.brick([0.168, 1.36, 0.02], [0.03, 0.06, 0.058], PLATE, { b: 0.012 }); k.brick([0.2, 1.365, 0.02], [0.004, 0.034, 0.034], STEEL, { shade: 0.6 }); for (let i = 0; i < (near ? 4 : 0); i++) k.brick([0.204, 1.342 + i * 0.015, 0.02], [0.004, 0.003, 0.028], { c: 0x0d0d0c, rough: 0.9 }, { b: 0.001 }); k.brick([0.165, 1.25, 0.03], [0.02, 0.028, 0.045], BRASS, { shade: 0.8 }); k.brick([0.13, 1.37, -0.13], [0.03, 0.045, 0.03], BRASS, { b: 0.008, rot: [0, 0.4, 0] });
  // ---- smoker furnace on the back
  k.brick([-0.27, 1.3, 0], [0.095, 0.21, 0.14], STEEL, { b: 0.028, shade: 0.75 }); k.brick([-0.28, 1.47, 0], [0.105, 0.075, 0.15], { ...PLATE, c: 0x77746a, c2: 0xb0aa98 }, { b: 0.024 }); k.brick([-0.27, 1.14, 0], [0.1, 0.022, 0.15], BRASS); k.brick([-0.27, 1.37, 0], [0.102, 0.014, 0.147], BRASS, { shade: 0.8 });
  for (const sd of [-1, 1]) { k.tube([[-0.28, 1.27, 0.13 * sd], [-0.28, 1.27, 0.172 * sd]], [0.05, 0.05], BRASS, { seg: 14 }); k.ball([-0.28, 1.27, 0.172 * sd], [0.036, 0.036, 0.014], { c: 0xffb040, c2: 0xfff0c0, rough: 0.12, glow: 1.3 }, 12, 7, { mix: (n) => Math.abs(n[2]) ** 4 }); k.brick([-0.28, 1.47, 0.152 * sd], [0.045, 0.036, 0.006], STEEL, { shade: 0.7 }); }
  { const [x, y, z] = CHIMNEY; k.tube([[x + 0.03, 1.52, z], [x + 0.03, 1.6, z]], [0.034, 0.034], BRASS, { seg: 12 }); k.tube([[x + 0.03, 1.58, z], [x + 0.03, 1.68, z], [x + 0.015, 1.72, z], [x - 0.03, y, z]], [0.025, 0.025, 0.026, 0.028], STEEL, { seg: 11 }); k.ball([x - 0.036, y + 0.004, z], [0.012, 0.02, 0.02], { c: 0x140c08, c2: 0xff7a20, rough: 0.9, glow: 0.4 }, 8, 6); }
  hose([[-0.34, 1.25, 0.12], [-0.46, 1.12, 0.17], [-0.4, 0.98, 0.21], [-0.2, 0.98, 0.215], [0.02, 1.08, 0.215], [0.14, 1.2, 0.13], [0.175, 1.31, 0.05]], 0.026, 26);
  hose([[-0.22, 1.54, -0.06], [-0.2, 1.66, -0.07], [-0.12, 1.69, -0.06], [-0.06, 1.66, -0.05]], 0.021, 11); hose([[0.17, 1.4, 0.05], [0.2, 1.47, 0.09], [0.17, 1.54, 0.1], [0.13, 1.58, 0.08]], 0.019, 9);
  // ---- arms hanging, swinging with the walk
  for (const sd of [-1, 1]) {
    const s: V3 = [-0.01, 1.44, 0.205 * sd], e: V3 = [-0.03, 1.17, 0.29 * sd], w: V3 = [0.06, 0.93, 0.3 * sd]; k.rig = { hip: s, knee: [0, 0, 0], code: sd < 0 ? 5.5 : 5.0001 };
    const P = (a: V3, b: V3, t: number): V3 => [mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t)], f = (t: number, a: number) => (noise3(t * 11 + sd * 5, Math.cos(a) * 2, Math.sin(a) * 2) - 0.5) * 0.3, pts = [s, P(s, e, 0.2), P(s, e, 0.4), P(s, e, 0.6), P(s, e, 0.8), e, P(e, w, 0.2), P(e, w, 0.4), P(e, w, 0.6), P(e, w, 0.8)];
    k.tube(pts, [0.082, 0.084, 0.08, 0.077, 0.074, 0.075, 0.074, 0.07, 0.066, 0.055], SUIT, { seg: 13, disp: f, shade: (t, a) => 1 + f(t, a) * 1.5, mix: () => 0.3 });
    k.slab([s[0], s[1] + 0.005, s[2] + 0.03 * sd], [0.098, 0.085, 0.064], PLATE, { pow: 3.4, rot: [-0.3 * sd, 0, 0] }); k.slab([s[0], s[1] - 0.06, s[2] + 0.055 * sd], [0.09, 0.012, 0.05], BRASS, { pow: 5, rot: [-0.3 * sd, 0, 0], seg: 12, rings: 5 });
    k.brick([-0.02, 1.32, 0.323 * sd], [0.034, 0.04, 0.012], STEEL, { rot: [-0.3 * sd, 0, 0] }); k.slab([e[0] - 0.05, e[1], e[2] + 0.02 * sd], [0.045, 0.062, 0.05], STEEL, { pow: 4, seg: 12, rings: 6, shade: 0.9 }); k.brick([0.02, 1.05, 0.367 * sd], [0.03, 0.045, 0.01], PLATE);
    k.tube([P(e, w, 0.74), P(e, w, 0.8), P(e, w, 0.86), P(e, w, 0.92), P(e, w, 1)], [0.062, 0.068, 0.058, 0.064, 0.05], BRASS, { seg: 12, shade: (t) => 0.75 + 0.3 * Math.sin(t * 20) });
    k.slab([w[0] + 0.012, w[1] - 0.055, w[2]], [0.046, 0.055, 0.028], HIDE, { pow: 3, seg: 12, rings: 7, rot: [0, 0, 0.2], shade: 1.1 }); if (near) for (let i = 0; i < 4; i++) { const x = w[0] - 0.012 + i * 0.019; k.tube([[x, w[1] - 0.09, w[2]], [x + 0.016, w[1] - 0.125, w[2] - 0.004 * sd], [x + 0.022, w[1] - 0.152, w[2] - 0.022 * sd]], [0.0125, 0.012, 0.009], HIDE, { seg: 6 }); } k.tube([[w[0] + 0.045, w[1] - 0.03, w[2] - 0.012 * sd], [w[0] + 0.075, w[1] - 0.07, w[2] - 0.022 * sd], [w[0] + 0.075, w[1] - 0.1, w[2] - 0.028 * sd]], [0.015, 0.013, 0.009], HIDE, { seg: 6 });
  }
  k.rig = { hip: [0, 0, 0], knee: [0, 0, 0], code: 0 };
  // ---- helmet: riveted dome, ear drums, bowed wire veil in a brass frame
  k.loft([[1.52, 0.0, 0.115, 0.125], [1.555, 0.005, 0.118, 0.128], [1.59, 0.012, 0.105, 0.112]], STEEL, { rows: 5, seg: 18, edge: true }); // neck ring
  const c: V3 = [0.03, 1.73, 0], R = 0.158;
  k.ball(c, [R * 1.02, R, R * 0.96], PLATE, 26, 18, { shade: (n) => (Math.abs(Math.sin(Math.atan2(n[2], n[0]) * 3)) < 0.07 || Math.abs(n[1] - 0.45) < 0.03 ? 0.4 : 0.9 + 0.2 * n[1]), mix: (n) => 0.35 + 0.3 * noise3(n[0] * 6, n[1] * 6, n[2] * 6) });
  const VR = near ? 21 : 7, VC = near ? 35 : 11, veil = (r0: number, a0: number, a1: number, wd: number, s: Surf, rows: number, cols: number, net: boolean) => k.grid(rows, cols, (r, q) => { const t = r / (rows - 1), u = q / (cols - 1) * 2 - 1, la = mixN(a0, a1, t), lo = u * wd, out = r0 + 0.36 * (0.35 + 0.65 * ((la + 1) / 1.5)) * (1 - u * u) ** 0.7, cl = Math.cos(la); return { p: [c[0] + Math.cos(lo) * cl * R * out, c[1] + Math.sin(la) * R * out, Math.sin(lo) * cl * R * out * 0.98], shade: net ? (r % 2 === 0 || q % 2 === 0 ? 1.3 : 0.25) : 1, mix: net ? (near ? (r % 2 === 0 || q % 2 === 0 ? 0.55 : 0) : 0.22) : 0.4 }; }, s);
  veil(1.05, -0.92, 0.42, 1.2, MESH, VR, VC, true);
  for (const [a, b] of [[0.38, 0.52], [-0.06, 0.03], [-1.0, -0.88]]) veil(1.1, a, b, 1.24, BRASS, 3, near ? 17 : 9, false); // brow, cross bar and chin bands
  for (const sd of [-1, 1]) { k.tube([[c[0] - 0.02, c[1] + 0.005, R * 0.86 * sd], [c[0] - 0.02, c[1] + 0.005, R * 1.13 * sd]], [0.056, 0.05], BRASS, { seg: 16 }); k.tube([[c[0] - 0.02, c[1] + 0.005, R * 1.1 * sd], [c[0] - 0.02, c[1] + 0.005, R * 1.2 * sd]], [0.03, 0.026], STEEL, { seg: 12 }); }
  if (near) for (let i = 0; i < 9; i++) { const a = 1.25 + i * 0.473; k.ball([c[0] + Math.cos(a) * R * 0.9, c[1] + R * 0.47, Math.sin(a) * R * 0.85], 0.009, BRASS, 6, 5); }
  k.tube([[-0.07, 1.84, -0.05], [-0.075, 1.89, -0.05]], [0.02, 0.014], BRASS, { seg: 8 }); k.tube([[-0.075, 1.88, -0.05], [-0.08, 2.02, -0.05]], [0.006, 0.004], BRASS, { seg: 5 }); k.ball([-0.08, 2.025, -0.05], 0.011, BRASS, 7, 5);
  const g = new THREE.Group(), m = new THREE.Mesh(k.geometry(), creatureMaterial({ grain: 40 })); m.name = 'creature'; g.add(m); g.userData.tris = k.tris; return g;
}
