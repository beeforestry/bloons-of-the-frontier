// t293: the limbs an enemy has lost (game/limbs.ts) are cut out of its map pictures while the game runs, so there is nothing more to download. The pictures were made from joints that are
// known to the last decimal (art_src/topdown: foes.py, human.py, troops.py), and so is the camera they were seen with: the same joints are worked out here, laid over a picture and rubbed
// out along their length, the body and the other limbs kept. Shadows likewise, down the sun's way, and the pictures of a fall with the game's own bend (game/bugFall.ts, bossFall.ts).
// What comes off is the same strip of the same picture: it flies, turns over and lies there, `LimbFx`.
import { ARMA_UNIT, ArmaPose, SHEET, sheetPose } from '../game/armaPose';
import { BUG_FALL } from '../game/bugFall';
import { FALL, type FallKind, type P3 } from '../game/bossFall';
import { CSHEET, ChupaPose, chupaSheet } from '../game/chupaPose';
import { HEAD, LIMB_BIT } from '../game/limbs';
import { LIFT, SUN } from './tidebreakerArt';
import { SMALL, TOP_SHADE, topFrame, type TopArt } from './topArt';
import type { Img } from './sprites';
void ARMA_UNIT;

const { sin, cos, max, min, hypot, PI } = Math, TAU = PI * 2, SQ = 0.94;
/** A joint: units ahead, to its left, up; how thick. */
type J = [x: number, y: number, z: number, r: number]; type Ball = [x: number, y: number, z: number, rx: number, ry: number, rz: number];
/** arm left, arm right, legs left, legs right: each a few lines of joints. */
interface Plan { limbs: [J[][], J[][], J[][], J[][]]; body: Ball[]; head?: Ball; /** thin things that stay: wings, a tail */ keep?: J[][]; /** what else goes with the head: feelers, a crest */ tips?: P3[]; /** how far its belly drops when it crawls */ drop?: number; /** somebody on two legs: he lies down */ man?: boolean }
type Hip = [x: number, y: number, z: number, fan: number, reach: number];

/** foes.py, walk(): hips and feet of a bug, neighbours step in turn; the first `arms` pairs count as arms. */
function walk(k: number, n: number, hips: Hip[], r: number, knee: number, sw: number, lift: number, arms = 1): Plan['limbs'] {
  const out: Plan['limbs'] = [[], [], [], []];
  hips.forEach(([x, y, z, fan, reach], i) => { for (const s of [1, -1]) {
    const ph = (k / n + ((i + (s > 0 ? 1 : 0)) % 2 ? 0.5 : 0)) % 1, q = cos(ph * TAU) * sw, up = max(0, sin(ph * TAU)) * lift, h = [x, s * y, z], f = [x + fan + q, s * reach, up], at = (t: number, dz: number, w: number): J => [h[0] + (f[0] - h[0]) * t, h[1] + (f[1] - h[1]) * t, h[2] + (f[2] - h[2]) * t + dz, w];
    out[(i < arms ? 0 : 2) + (s > 0 ? 0 : 1)].push([at(0, 0, r), at(0.42, knee + up * 0.3, r * 1.15), at(0.8, knee * 0.42 + up * 0.1, r * 0.8), at(1, 0, r * 0.5)]);
  } }); return out;
}
const mirror = (l: J[]): J[] => l.map(([x, y, z, r]) => [x, -y, z, r]), pair = (ls: J[][]): [J[][], J[][]] => [ls, ls.map(mirror)];
const beetle = (k: number): Plan => ({ drop: 0.3, tips: [[1.7, 0.1, 0.5], [1.7, -0.1, 0.5]], limbs: walk(k, 6, [[0.70, 0.40, 0.6, 0.75, 1.40], [0.20, 0.50, 0.6, 0.15, 1.72], [-0.35, 0.50, 0.6, -0.45, 1.70], [-0.80, 0.42, 0.6, -0.95, 1.42]], 0.125, 0.62, 0.22, 0.2), body: [[-0.55, 0, 0.85, 1.08, 0.9, 0.64], [0.45, 0, 0.8, 0.62, 0.74, 0.52], [-0.3, 0, 0.92, 0.45, 1.1, 0.1]], head: [1.2, 0, 0.68, 0.48, 0.42, 0.3] });
/** human.py: somebody on two legs. C = a point of the chest. */
function man(pose: number, tw: number, lean: number, w: number, stride: number, swing: number, hands: (C: (x: number, y: number, z: number) => P3, s: number) => [right: P3, left: P3]): Plan & { C: (x: number, y: number, z: number) => P3 } {
  const ph = pose / 6 * TAU, s = sin(ph), bob = 0.035 * cos(2 * ph), a = tw + swing * s, hip: P3 = [-0.08, 0, 1.62 + bob], C = (x: number, y: number, z: number): P3 => [hip[0] + lean + 0.02 + x * w * cos(a) - y * w * sin(a), x * w * sin(a) + y * w * cos(a), hip[2] + 0.72 + z], n = C(0.08, 0, 0.44), limbs: Plan['limbs'] = [[], [], [], []], [r, l] = hands(C, s), L = 0.62 * (1 + (w - 1) * 0.6);
  for (const k of [1, -1]) { const i = k > 0 ? 0 : 1, up = 0.34 * max(0, cos(ph) * k), ft: P3 = [s * k * stride - 0.02, k * 0.24 * w, 0.16 + up], hj: P3 = [hip[0], k * 0.17 * w, hip[2] - 0.1], kn = ik(hj, [ft[0] - 0.05, ft[1], ft[2] + 0.06], 0.78, 0.8, [1, k * 0.25, 0]);
    limbs[2 + i].push([[...hj, 0.25 * w], [...kn, 0.2 * w], [ft[0] - 0.05, ft[1], ft[2] + 0.1, 0.17 * w], [ft[0] + 0.28, ft[1], ft[2] - 0.05, 0.13]]);
    const sh = C(0.02, k * 0.47, 0.24), h = k > 0 ? l : r, e = ik(sh, h, L, L, [-0.3, k, -0.8]); limbs[i].push([[...sh, 0.2 * w], [...e, 0.17 * w], [...h, 0.15 * w]]); }
  const c = C(0, 0, 0.12), pl = (k: number): Ball => [...C(0, k * 0.5, 0.3), 0.3 * w, 0.25 * w, 0.22]; return { C, drop: 1.0, man: true, limbs, body: [[...c, 0.42 * w, 0.52 * w, 0.4], [hip[0], 0, hip[2], 0.32 * w, 0.36 * w, 0.3], [hip[0] + lean * 0.5, 0, hip[2] + 0.4, 0.36 * w, 0.4 * w, 0.36], pl(1), pl(-1)], head: [n[0] + 0.12, n[1] + 0.02, n[2] + 0.27, 0.33, 0.32, 0.34] };
}
function ik(a: P3, b: P3, l1: number, l2: number, hint: P3): P3 {
  let d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; const D = hypot(...d) || 1e-6, L = min(D, (l1 + l2) * 0.995); d = d.map((v) => v / D); const x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(max(0, l1 * l1 - x * x)), t = hint[0] * d[0] + hint[1] * d[1] + hint[2] * d[2], n = hint.map((v, i) => v - d[i] * t), N = hypot(...n) || 1; return [0, 1, 2].map((i) => a[i] + d[i] * x + n[i] / N * h) as P3;
}
const to = (a: P3, d: P3, k: number, r: number): J => [a[0] + d[0] * k, a[1] + d[1] * k, a[2] + d[2] * k, r];

/** What is where in a picture: sprite, pose. */
const PLANS: Record<string, (pose: number) => Plan | null> = {
  bug_scavenger: (k) => ({ drop: 0.32, tips: [[1.46, 0.52, 0.6], [1.46, -0.52, 0.6]], body: [[-0.62, 0, 0.66, 0.74, 0.58, 0.42], [-0.95, 0, 0.64, 0.48, 0.44, 0.34], [0.1, 0, 0.64, 0.44, 0.42, 0.32], [0.45, 0, 0.58, 0.3, 0.32, 0.24]], head: [0.86, 0, 0.55, 0.36, 0.28, 0.24], limbs: (() => {
    const out: Plan['limbs'] = [[], [], [], []]; for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const x0 = 0.46 - i * 0.24, fan = [1.05, 0.36, -0.36, -1.05][i], ph = (k / 6 + ((i + (s > 0 ? 1 : 0)) % 2 ? 0.5 : 0)) % 1, up = max(0, sin(ph * TAU)) * 0.26, h = [x0, s * 0.3, 0.52], f = [x0 + fan * 0.86 + cos(ph * TAU) * 0.28, s * [1.5, 1.72, 1.72, 1.52][i], up], at = (t: number, dz: number, r: number): J => [h[0] + (f[0] - h[0]) * t, h[1] + (f[1] - h[1]) * t, h[2] + (f[2] - h[2]) * t + dz, r];
      out[(i ? 2 : 0) + (s > 0 ? 0 : 1)].push([at(0, 0, 0.1), [h[0] + fan * 0.1, h[1] + s * 0.2, h[2] + 0.1, 0.11], at(0.42, 0.72 + up * 0.3, 0.1), at(0.8, 0.3 + up * 0.1, 0.065), at(1, 0, 0.03)]); } return out; })() }),
  bug_hunter: (k) => { const a = 0.12 * sin(k / 6 * TAU), z = 0.95, L = walk(k, 6, [[0.10, 0.16, 0.9, 0.55, 1.35], [-0.25, 0.16, 0.9, -0.55, 1.45]], 0.09, 0.8, 0.32, 0.26, 0); [1, -1].forEach((s, i) => { const wx = 1.1 + a * s, wy = 1.02, wz = z + 0.9; L[i].push([[0.6, s * 0.18, z + 0.58, 0.1], [0.72 + a * s, s * 0.78, z + 0.62, 0.11], [wx, s * wy, wz, 0.12], [wx + 0.4, s * (wy + 0.1), wz + 0.12, 0.22], [wx + 0.88, s * (wy - 0.06), wz + 0.05, 0.24], [wx + 1.24, s * (wy - 0.38), wz - 0.12, 0.2], [wx + 1.4, s * (wy - 0.72), wz - 0.3, 0.08]]); });
    return { drop: 0.55, tips: [[1.45, 0, 1.45], [0.3, 0, 2.2], [0.42, 0.36, 1.95], [0.42, -0.36, 1.95]], limbs: L, body: [[-0.55, 0, 0.9, 0.44, 0.26, 0.22], [-1.05, 0, 0.83, 0.55, 0.3, 0.25], [-1.55, 0, 0.71, 0.36, 0.2, 0.17], [-0.1, 0, 1, 0.36, 0.24, 0.22], [0.3, 0, 1.23, 0.3, 0.22, 0.3], [0.6, 0, 1.55, 0.26, 0.24, 0.24]], head: [0.95, 0, 1.75, 0.5, 0.33, 0.3] }; },
  bug_charger: (k) => { const z = 0.8, L = walk(k, 6, [[0.75, 0.38, 0.6, 0.65, 1.25], [0.25, 0.45, 0.6, 0.18, 1.48], [-0.25, 0.45, 0.6, -0.25, 1.48], [-0.70, 0.40, 0.6, -0.70, 1.28]], 0.135, 0.55, 0.22, 0.2, 0), A = pair([[[1.1, 0.32, z + 0.05, 0.13], [1.45, 0.58, z + 0.15, 0.13], [1.85, 0.52, z + 0.25, 0.1], [2.1, 0.3, z + 0.32, 0.05]]]); L[0] = A[0]; L[1] = A[1];
    return { drop: 0.3, tips: [[1.82, 0, z + 0.5]], limbs: L, body: [[-0.95, 0, z + 0.1, 0.9, 0.8, 0.68], [0.1, 0, z + 0.12, 0.64, 0.78, 0.66], [0.65, 0, z + 0.04, 0.6, 0.66, 0.52], [0.2, 0, z + 0.3, 0.6, 1.05, 0.1]], head: [1.28, 0, z - 0.08, 0.5, 0.42, 0.34] }; },
  bug_brood: (k) => ({ drop: 0.26, tips: [[1.94, 0.54, 0.73], [1.94, -0.54, 0.73]], limbs: walk(k, 6, [[0.95, 0.30, 0.6, 0.55, 1.05], [0.60, 0.36, 0.6, 0.15, 1.28], [0.15, 0.40, 0.6, -0.15, 1.38], [-0.75, 0.50, 0.5, -0.55, 1.35]], 0.11, 0.5, 0.18, 0.18), body: [[-0.65, 0, 0.96, 1.05, 0.93, 0.83], [0.55, 0, 0.83, 0.52, 0.54, 0.44], [0.92, 0, 0.76, 0.3, 0.42, 0.34]], head: [1.38, 0, 0.66, 0.42, 0.34, 0.26] }),
  bug_ironback: beetle, bug_warden: beetle,
  bug_changa: (k) => { const q = k / 6 * TAU, L = walk(k, 6, [[-0.02, 0.36, 0.55, 0.3, 1.22], [-0.62, 0.4, 0.55, -0.62, 1.42]], 0.105, 0.52, 0.24, 0.18, 0), z = 0.66; [1, -1].forEach((s, i) => { const w = 0.16 * sin(q + (i ? Math.PI : 0)), h = [1.26 + w, s * 1.02, z + 0.02]; L[i].push([[0.58, s * 0.42, z, 0.22], [0.82 + w * 0.5, s * 0.78, z + 0.16, 0.25], [h[0], h[1], h[2], 0.36], [h[0] + 0.34, h[1] - s * 0.1, h[2], 0.46], [h[0] + 0.66, h[1] - s * 0.12, h[2] - 0.05, 0.3]], [[h[0], h[1], h[2], 0.3], [h[0] + 0.3, h[1] + s * 0.36, h[2], 0.22], [h[0] + 0.44, h[1] + s * 0.6, h[2] - 0.08, 0.1]]); });
    return { drop: 0.22, tips: [[1.66, 0.1, 0.4], [1.66, -0.1, 0.4]], limbs: L, body: [[-1.2, 0, z - 0.04, 0.8, 0.5, 0.42], [-0.5, 0, z + 0.05, 0.6, 0.5, 0.44], [0.32, 0, z + 0.1, 0.68, 0.62, 0.52]], keep: [[[-1.98, 0.14, z, 0.07], [-2.86, 0.48, z, 0.05]], [[-1.98, -0.14, z, 0.07], [-2.86, -0.48, z, 0.05]]], head: [1.14, 0, z - 0.04, 0.4, 0.36, 0.32] }; },
  bug_mender: (k) => ({ drop: 0.35, tips: [[1.9, 1.0, 1.1], [1.9, -1.0, 1.1]], limbs: walk(k, 6, [[0.62, 0.36, 0.6, 0.72, 1.30], [0.12, 0.44, 0.6, 0.10, 1.52], [-0.45, 0.42, 0.6, -0.62, 1.40]], 0.105, 0.62, 0.24, 0.2), body: [[-0.62, 0, 0.9, 1, 0.7, 0.5], [0.42, 0, 0.82, 0.48, 0.64, 0.48], [-0.7, 0.86, 1.18, 1.02, 0.5, 0.3], [-0.7, -0.86, 1.18, 1.02, 0.5, 0.3]], head: [1.0, 0, 0.74, 0.44, 0.4, 0.3] }),
  bug_titan: () => { const z = 1.15, f = [0, 1, 2].map((j): J[] => [[2.25 - 0.16 * j, 0.18 + 0.1 * j, z - 0.28, 0.1], [2.52 - 0.12 * j, 0.3 + 0.14 * j, z - 0.42, 0.1], [2.68 - 0.18 * j, 0.14 + 0.16 * j, z - 0.62, 0.05]]), A = pair([...f, [[1.35, 0.52, z + 0.25, 0.14], [1.3, 0.9, z + 0.38, 0.12], [1.65, 1.15, z + 0.4, 0.05]]]); return { limbs: [A[0], A[1], [], []], body: [[-0.95, 0, z + 0.05, 1.2, 1, 0.75], [0.25, 0, z + 0.1, 1.1, 1, 0.8], [1.15, 0, z, 0.62, 0.66, 0.55]], head: [1.85, 0, z, 0.66, 0.55, 0.4] }; },
  boss_scarab: () => { const z = 1.15, A = pair([[[1.85, 0.22, z - 0.35, 0.13], [2.25, 0.48, z - 0.4, 0.12], [2.6, 0.2, z - 0.45, 0.06]], [[1.55, 0.48, z + 0.1, 0.12], [1.85, 0.8, z + 0.12, 0.11], [2.25, 0.85, z + 0.05, 0.05]]]); return { limbs: [A[0], A[1], [], []], body: [[-0.7, 0, z + 0.05, 1.5, 1.15, 0.9], [0.7, 0, z, 0.9, 0.96, 0.7], [0.6, 0, z + 1.3, 0.9, 0.4, 0.3]], head: [1.6, 0, z - 0.18, 0.5, 0.54, 0.4] }; },
  boss_leviathan: () => { const z = 1.25, A = pair([[[2.1, 0.3, z - 0.35, 0.17], [2.6, 0.65, z - 0.42, 0.15], [3.05, 0.28, z - 0.48, 0.06]], [[1.9, 0.45, z - 0.25, 0.12], [2.25, 0.95, z - 0.3, 0.11], [2.75, 0.9, z - 0.4, 0.05]]]); return { limbs: [A[0], A[1], [], []], body: [[-0.7, 0, z + 0.08, 1.7, 1.4, 1], [0.85, 0, z, 1, 1.05, 0.7]], head: [1.95, 0, z, 0.66, 0.58, 0.44] }; },
  boss_dreadnought: (k) => { const P = man(k * 1.5, -0.18, 0.42, 1.72, 0.7, 0.06, (C, s) => { const r = C(0.75, -0.95, -0.35), l = C(0.75, 0.95, -0.55); r[0] += 0.18 * s; l[0] -= 0.18 * s; return [r, l]; }), h = P.limbs[1][0][2], r: P3 = [h[0], h[1], h[2]], N = hypot(0.75, 0.42, 0.1), d: P3 = [0.75 / N, -0.42 / N, 0.1 / N]; P.limbs[1].push([to(r, d, -0.45, 0.09), to(r, d, 1.4, 0.1)], [to(r, d, 1.7, 0.72), to(r, d, 1.76, 0.72)]); P.limbs[2] = []; P.limbs[3] = []; P.body[0][3] = 0.95; P.body[0][4] = 0.9; return P; },
  /** the Silk Weaver and the Bramblehead lose what is past the elbow, as their first-person bodies do */
  boss_weaver: (k) => { const P = man(k * 1.5, -0.05, 0.1, 0.86, 0.55, 0.06, (_C, s) => [[0.62 + 0.15 * s, -0.95, 1.55], [0.62 - 0.15 * s, 0.95, 1.55]]); for (const i of [0, 1]) { const [, e, w] = P.limbs[i][0], d: P3 = [0.42, 0, -0.08]; P.limbs[i] = [[e, w, to([w[0], w[1], w[2]], d, 1, 0.24)]]; } P.limbs[2] = []; P.limbs[3] = []; P.body.length = 3; P.keep = []; for (let i = 0; i < 4; i++) for (const s of [1, -1]) { const ph = k / 4 * TAU + i * 1.3 + (s > 0 ? 1.6 : 0), fx = [1.25, 0.35, -0.65, -1.55][i], ry = [1.75, 2.45, 2.35, 1.6][i]; P.keep.push([[...P.C(-0.25, s * 0.16, 0.25 - 0.08 * i), 0.1], [fx * 0.45 - 0.2, s * ry * 0.55, 3.35 - 0.15 * i + 0.08 * sin(ph), 0.1], [fx * 0.85 - 0.1, s * ry * 0.92, 2.75 - 0.2 * i + 0.1 * sin(ph), 0.08], [fx * 1.15 + 0.1 * cos(ph), s * ry * 1.05, 1.75 - 0.1 * i + 0.12 * sin(ph), 0.06]]); } return P; },
  bug_bramble: (k) => { const sw = k ? -0.1 : 0.1; return { limbs: [[[[0.35, 1.45, 1.75, 0.2], [1.15 + sw, 1.45, 1.75, 0.22], [1.62 + sw, 1.45, 1.7, 0.24]]], [k ? [[0.15, -1.6, 2.4, 0.2], [0.75, -1.25, 3.1, 0.26], [0.95, -1.25, 3.55, 0.5]] : [[0.35, -1.45, 1.75, 0.2], [1.15 - sw, -1.45, 1.75, 0.22], [1.62 - sw, -1.45, 1.7, 0.24]]], [], []], body: [[0.05, 0, 2.55, 1.02, 0.98, 1]], head: undefined }; },
  /** his smoker is in his right hand */
  bug_apiarist: (k) => { const P = man(k % 6, -0.12, 0.16, 1.04, 0.62, 0.16, (_C, s) => [[0.55 - 0.36 * s, -0.62, 1.7], [0.4 + 0.36 * s, 0.62, 1.62]]), [x, y, z] = P.limbs[1][0][2]; P.limbs[1].push([[x + 0.05, y, z, 0.16], [x + 0.5, y, z + 0.04, 0.16], [x + 0.72, y, z + 0.1, 0.1]]); return P; },
  /** his lance goes with the right arm */
  bug_lancer: (k) => { const P = man(k, -0.45, 0.3, 1.02, 0.62, 0.06, (C) => { const r = C(0.42, -0.42, -0.18), d = [0.992, 0.119, 0.02]; return [r, [r[0] + d[0] * 0.85, r[1] + d[1] * 0.85 + 0.02, r[2] + d[2] * 0.85 + 0.02]]; }), h = P.limbs[1][0][2], r: P3 = [h[0], h[1], h[2]], d: P3 = [0.992, 0.119, 0.02]; P.limbs[1].push([to(r, d, -1.97, 0.1), to(r, d, -1.5, 0.2), to(r, d, -1.2, 0.07), to(r, d, 1.6, 0.07), to(r, d, 1.95, 0.27), to(r, d, 2.77, 0.06)]); P.keep = [1, -1].flatMap((s): J[][] => [[[...P.C(-0.22, s * 0.14, 0.4), 0.1], [...P.C(-0.66, s * 0.3, 0.64), 0.16], [...P.C(-1.25, s * 0.7, 1.02), 0.05]], [[...P.C(-0.24, s * 0.1, 0.2), 0.08], [...P.C(-0.64, s * 0.22, 0.32), 0.12], [...P.C(-1.15, s * 0.42, 0.46), 0.04]], [[...P.C(0.2, s * 0.5, 0.46), 0.12], [...P.C(-0.32, s * 0.68, 0.5), 0.16]]]); return P; },
  bug_armadillo: (i) => (i >= SHEET.curl && i < SHEET.roll + SHEET.rolls ? null : bones((arma ??= new ArmaPose()).set(sheetPose(i)).m, [9, 12, 15, 18], 6, [[0, 1, 0.9], [3, 5, 0.92]], [0.27, 0.21, 0.17, 0.12], 0, [21, 22, 23, 24, 25])),
  bug_chupacabra: (i) => bones((chupa ??= new ChupaPose()).set(chupaSheet(i)).m, [10, 13, 16, 20], 6, [[0, 2, 0.34], [2, 3, 0.42], [3, 4, 0.3], [4, 5, 0.22], [5, 6, 0.2]], [0.17, 0.13, 0.11, 0.09], 1, [24, 25, 26, 27, 28]),
};
let arma: ArmaPose | undefined, chupa: ChupaPose | undefined; void CSHEET;
/** The two whose bones are known: limbs from the first bone of each, the trunk as balls along a few of them. */
function bones(m: Float32Array, roots: number[], head: number, trunk: [number, number, number][], R: number[], foot: number, tail: number[]): Plan {
  const at = (b: number, x = 0, y = 0): P3 => { const q = b * 16; return [m[q + 12] + m[q] * x + m[q + 4] * y, -(m[q + 14] + m[q + 2] * x + m[q + 6] * y), m[q + 13] + m[q + 1] * x + m[q + 5] * y]; };
  const limbs = roots.map((b, i) => { const n = i > 1 && foot ? 4 : 3, l: J[] = []; for (let j = 0; j < n; j++) l.push([...at(b + j), R[min(3, j)]]); l.push([...at(b + n - 1, 0.34), R[3]]); return [l]; }) as Plan['limbs'], body: Ball[] = [];
  for (const [a, b, r] of trunk) { const A = at(a), B = at(b); for (const t of [0, 0.5, 1]) body.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t, r, r, r]); } const h = at(head, foot ? 0.16 : 0.34, foot ? 0.04 : 0); return { drop: foot ? 1.15 : 0.7, limbs, body, keep: [tail.map((b): J => [...at(b), 0.13]).concat([[...at(tail[4], 0.46), 0.08]])], head: [...h, foot ? 0.34 : 0.5, foot ? 0.24 : 0.34, foot ? 0.28 : 0.34] };
}
/** Every Hive bug that can lose something has one. */
export const limbPlan = (sprite: string, pose: number): Plan | null => PLANS[sprite]?.(pose) ?? null;

type XY = [number, number]; interface Shape { /** px lines, r px */ lines: [number, number, number][][][]; body: XY[][]; head: XY[] | null; /** lies over the body, not under it */ over: boolean[]; neck: XY | null; keep: [number, number, number][][] }
const DIRS: P3[] = []; for (let i = 0; i < 26; i++) { const z = 1 - (i + 0.5) / 13, r = Math.sqrt(1 - z * z), a = i * 2.39996; DIRS.push([r * cos(a), r * sin(a), z]); }
/** The outline of a cloud of points. */
function hull(P: XY[]): XY[] { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const half = (Q: XY[]) => { const h: XY[] = []; for (const p of Q) { while (h.length > 1) { const a = h[h.length - 2], b = h[h.length - 1]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break; h.pop(); } h.push(p); } h.pop(); return h; }; return [...half(P), ...half(P.slice().reverse())]; }
/** Where everything of `sprite` is in one cell of its sheet, px of the cell's own canvas. */
function shape(t: TopArt, pose: number, head: number, sh: boolean, z: number, r: number[], o: number): Shape | null {
  const fall = t.key.replace(/#.*$/, '').endsWith('_fall'), sprite = t.key.replace(/#.*$/, '').replace(/_fall$/, ''), K: FallKind | undefined = fall ? (Object.values(BUG_FALL).find((k) => k.sprite === sprite) as unknown as FallKind | undefined) ?? Object.values(FALL).find((k) => k.sprite === sprite) : undefined, P = limbPlan(sprite, fall ? 0 : pose); if (!P || (fall && !K)) return null;
  const q = pose / max(1, t.s.c - 1), ca = cos(head), sa = sin(head), u = t.s.u, m = sh ? z / 2 : z, v: P3 = [0, 0, 0], zs = (x: number, y: number, h: number) => { v[0] = x; v[1] = y; v[2] = h; if (K) K.warp(v, q); return v[2]; };
  const put = (x: number, y: number, h: number): XY => { zs(x, y, h); const X = v[0] * ca + v[1] * sa, Y = (v[0] * sa - v[1] * ca) * SQ; return [((X + (sh ? SUN.x * v[2] : 0)) * u - r[o + 4]) * m, ((Y + (sh ? SUN.y * v[2] : -LIFT * v[2])) * u - r[o + 5]) * m]; };
  const round = (b: Ball, k = 1) => hull(DIRS.map(([x, y, h]) => put(b[0] + x * b[3] * k, b[1] + y * b[4] * k, b[2] + h * b[5] * k))), mid = P.body.reduce((n, b) => n + zs(b[0], b[1], b[2]), 0) / P.body.length, over: boolean[] = [];
  const lines = P.limbs.map((ls, i) => { let up = 0, n = 0; const out = ls.map((l) => { const px: [number, number, number][] = []; for (let j = 0; j < l.length - 1; j++) { const a = l[j], b = l[j + 1], N = K ? 4 : 1; for (let s = 0; s < N + (j === l.length - 2 ? 1 : 0); s++) { const f = s / N, p = put(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f); px.push([...p, (a[3] + (b[3] - a[3]) * f) * u * m]); up += v[2]; n++; } } return px; }); over[i] = !!K && n > 0 && up / n > mid + 0.1; return out; });
  const H = P.head; return { keep: (P.keep ?? []).map((l) => l.map(([x, y, h, w]) => [...put(x, y, h), w * u * m])), lines, body: P.body.map((b) => round(b)), head: H ? hull([...round(H, 1.12), ...(P.tips ?? []).map((p) => put(...p))]) : null, over, neck: H ? put(H[0] - H[3] * 0.75, H[1], H[2] + H[5] * 0.3) : null };
}
const poly = (c: CanvasRenderingContext2D, P: XY[]) => { P.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); };
function stroke(c: CanvasRenderingContext2D, ls: [number, number, number][][], k: number, more: number) {
  c.lineCap = c.lineJoin = 'round'; for (const l of ls) for (let i = 0; i < l.length - 1; i++) { const a = l[i], b = l[i + 1]; c.lineWidth = (a[2] + b[2]) * k + more * 2; c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); }
}
const pad = (w: number, h: number) => { const b = document.createElement('canvas'); b.width = max(1, Math.ceil(w)); b.height = max(1, Math.ceil(h)); return b; };
const GORE: Record<string, [string, string]> = { bug_changa: ['#4a2c0c', '#d89a3c'], bug_mender: ['#1d5a34', '#58d08a'], bug_ironback: ['#173a48', '#4f9ab0'], bug_warden: ['#232c60', '#7f92ff'], bug_lancer: ['#2c1656', '#b070ff'], bug_titan: ['#36480c', '#a8d830'], boss_scarab: ['#2c1444', '#9a5ae0'], bug_charger: ['#54240a', '#e08a2c'], bug_brood: ['#5a3a08', '#f0b030'], bug_bramble: ['#2c3610', '#8aa040'], boss_dreadnought: ['#26360e', '#7aa038'] };
const gore = (key: string) => GORE[key.replace(/#.*$/, '').replace(/_fall$/, '')] ?? ['#4a0c08', '#c83a22'];

/** A sheet without some limbs: `gone` as in Enemy.gone. Used like any other (Renderer.putCell looks the cells up here). */
export interface CutArt extends TopArt { base: TopArt; gone: number }
const cuts = new WeakMap<TopArt, Map<number, CutArt>>();
export function without(t: TopArt, gone: number): TopArt {
  gone &= 31; if (!gone || !(t.key.replace(/#.*$/, '').replace(/_fall$/, '') in PLANS)) return t; let m = cuts.get(t); if (!m) cuts.set(t, m = new Map()); let q = m.get(gone); if (!q) m.set(gone, q = { ...t, tints: undefined, base: t, gone }); return q;
}
/** How a mob without legs lies: units its belly is lower, and whether it is somebody who now lies on his front. */
export function crawlPose(sprite: string): { drop: number; man: boolean } { let q = lie.get(sprite); if (!q) { const P = limbPlan(sprite, 0); lie.set(sprite, q = { drop: P?.drop ?? 0, man: !!P?.man }); } return q; }
const lie = new Map<string, { drop: number; man: boolean }>();
export const isCut = (t: TopArt): t is CutArt => 'gone' in t;
/** How many cut pictures are kept: each is small, and the oldest go first. */
const KEEP = 700, cells = new Map<string, HTMLCanvasElement>();
export const clearLimbArt = () => cells.clear(); export const limbCells = () => cells.size;
/** One picture of a cut sheet; `z` = px here per px of the sheet. */
export function cutCell(t: CutArt, f: number, sh: boolean, im: Img, z: number): HTMLCanvasElement | null {
  const id = `${t.key}|${t.gone}|${f}|${sh ? 1 : 0}|${z}`, got = cells.get(id); if (got) return got; const o = ((sh ? t.s.c * t.s.n : 0) + f) * 6, r = t.s.r, W = r[o + 2] * z, H = r[o + 3] * z; if (!(W > 0)) return null;
  const pose = Math.floor(f / t.s.n), S = shape(t, pose, f % t.s.n / t.s.n * TAU, sh, z, r, o), b = pad(W, H), c = b.getContext('2d')!; c.drawImage(im, r[o] * z, r[o + 1] * z, W, H, 0, 0, W, H);
  if (S) {
    const px = (sh ? 0.5 : 1) * z * t.s.u, mask = pad(W, H), q = mask.getContext('2d')!; q.strokeStyle = q.fillStyle = '#000'; const lost = [0, 1, 2, 3].filter((i) => t.gone & LIMB_BIT[i]);
    for (const i of lost) stroke(q, S.lines[i], sh ? 1.6 : 1.35, (sh ? 0.15 : 0.07) * px); if (t.gone & HEAD && S.head) { q.beginPath(); poly(q, S.head); q.fill(); }
    const on = lost.filter((i) => S.over[i]); if (on.length && !sh) { // it lies on top of the body (on its back): what is under it was never painted, so the colour around it is drawn over it
      const s = pad(W / 7, H / 7), d = s.getContext('2d')!; d.imageSmoothingQuality = 'high'; d.drawImage(b, 0, 0, s.width, s.height); const w = pad(W, H), e = w.getContext('2d')!; e.strokeStyle = '#000'; for (const i of on) stroke(e, S.lines[i], 1.3, 0.04 * px); e.globalCompositeOperation = 'destination-in'; e.beginPath(); for (const p of S.body) poly(e, p); e.fill('nonzero'); e.globalCompositeOperation = 'source-in'; e.drawImage(s, 0, 0, W, H); c.globalCompositeOperation = 'source-atop'; c.drawImage(w, 0, 0); c.globalCompositeOperation = 'source-over';
    }
    q.globalCompositeOperation = 'destination-out'; for (const p of S.body) { q.beginPath(); poly(q, p); q.fill(); } for (let i = 0; i < 4; i++) if (!lost.includes(i)) stroke(q, S.lines[i], 1.05, 0); stroke(q, S.keep, 1.2, 0); if (S.head && !(t.gone & HEAD)) { q.beginPath(); poly(q, S.head); q.fill(); }
    c.globalCompositeOperation = 'destination-out'; c.drawImage(mask, 0, 0); c.globalCompositeOperation = 'source-atop';
    if (!sh) { const [dark, wet] = gore(t.key), spot = (x: number, y: number, R: number) => { R = min(R, 0.13 * px + R * 0.15); c.fillStyle = dark; c.beginPath(); c.ellipse(x, y, R * 1.05, R * 0.85, 0, 0, 7); c.ellipse(x + R * 0.5, y + R * 0.7, R * 0.45, R * 0.75, 0, 0, 7); c.ellipse(x - R * 0.7, y + R * 0.35, R * 0.4, R * 0.5, 0, 0, 7); c.fill(); c.globalAlpha = 0.75; c.fillStyle = wet; c.beginPath(); c.ellipse(x, y - R * 0.1, R * 0.6, R * 0.42, 0, 0, 7); c.fill(); c.globalAlpha = 1; };
      const inside = (x: number, y: number) => S.body.some((P) => { let w = true; for (let i = 0; i < P.length && w; i++) { const a = P[i], d = P[(i + 1) % P.length]; w = (d[0] - a[0]) * (y - a[1]) - (d[1] - a[1]) * (x - a[0]) >= 0; } return w; });
      for (const i of lost) for (const l of S.lines[i]) { let p = l[0]; if (!inside(p[0], p[1]) && !S.over[i]) { spot(p[0], p[1], p[2] * 1.05); continue; } let out_ = false; out: for (let j = 0; j < l.length - 1; j++) for (let s = 1; s <= 8; s++) { const k = s / 8, x = l[j][0] + (l[j + 1][0] - l[j][0]) * k, y = l[j][1] + (l[j + 1][1] - l[j][1]) * k; if (!inside(x, y)) { out_ = true; break out; } p = [x, y, l[j][2]]; } if (out_ || S.over[i]) spot(p[0], p[1], p[2] * 1.1); }
      if (t.gone & HEAD && S.neck) spot(S.neck[0], S.neck[1], 0.2 * px); }
    c.globalCompositeOperation = 'source-over';
  }
  if (cells.size >= KEEP) { let n = KEEP / 4; for (const k of cells.keys()) { if (n-- <= 0) break; cells.delete(k); } } cells.set(id, Object.assign(b, { src: `cut:${id}` })); return b;
}
/** A limb (or the head) by itself, out of the same picture: im, and where its middle is from the unit's spot, units. */
export function limbPic(t: TopArt, pose: number, heading: number, bit: number): { im: HTMLCanvasElement; x: number; y: number; /** units per px */ px: number } | null {
  const { i, turn } = topFrame(t.s, pose, heading), o = i * 6, r = t.s.r, z = SMALL, W = r[o + 2] * z, H = r[o + 3] * z; void turn; if (!(W > 0)) return null; const S = shape(t, Math.floor(i / t.s.n), i % t.s.n / t.s.n * TAU, false, z, r, o); if (!S) return null;
  const k = LIMB_BIT.indexOf(bit as 2), b = pad(W, H), c = b.getContext('2d')!; c.strokeStyle = c.fillStyle = '#000'; if (k >= 0) stroke(c, S.lines[k], 1.25, 0.05 * t.s.u * z); else if (S.head) { c.beginPath(); poly(c, S.head); c.fill(); } else return null;
  c.globalCompositeOperation = 'destination-out'; for (const p of S.body) { c.beginPath(); poly(c, p); c.fill(); } c.globalCompositeOperation = 'source-in'; c.drawImage(t.im, r[o] * z, r[o + 1] * z, W, H, 0, 0, W, H);
  const P: [number, number, number][] = k >= 0 ? S.lines[k].flat() : S.head!.map(([x, y]) => [x, y, 0]), e = (p: [number, number, number]) => p[2] * 1.25 + 3, x0 = max(0, Math.floor(min(...P.map((p) => p[0] - e(p))))), x1 = min(W, Math.ceil(max(...P.map((p) => p[0] + e(p))))), y0 = max(0, Math.floor(min(...P.map((p) => p[1] - e(p))))), y1 = min(H, Math.ceil(max(...P.map((p) => p[1] + e(p))))); if (!(x1 - x0 > 2 && y1 - y0 > 2)) return null;
  const one = pad(x1 - x0, y1 - y0); one.getContext('2d')!.drawImage(b, -x0, -y0); return { im: one, x: ((x0 + x1) / 2 / z + r[o + 4]) / t.s.u, y: ((y0 + y1) / 2 / z + r[o + 5]) / t.s.u, px: 1 / z / t.s.u };
}

interface Bit { im: HTMLCanvasElement; dark: HTMLCanvasElement; x: number; y: number; z: number; vx: number; vy: number; vz: number; a: number; va: number; w: number; h: number; t: number; life: number; col: string; wet: number }
interface Smear { x: number; y: number; a: number; l: number; w: number; t: number; life: number; col: string }
/** Limbs on their way to the ground and lying there, and the blood that is left where somebody crawled. */
export class LimbFx {
  readonly bits: Bit[] = []; readonly smears: Smear[] = [];
  /** `k` = map px per unit; (dx, dy) = the way the shot went. */
  toss(t: TopArt, pose: number, heading: number, bit: number, x: number, y: number, k: number, dx: number, dy: number, up: number) {
    const q = limbPic(t, pose, heading, bit); if (!q) return; const R = Math.random, l = hypot(q.x, q.y) || 1, dark = pad(q.im.width, q.im.height), c = dark.getContext('2d')!; c.drawImage(q.im, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#000'; c.fillRect(0, 0, dark.width, dark.height); if (this.bits.length > 50) this.bits.shift();
    this.bits.push({ im: q.im, dark, x: x + q.x * k, y: y + q.y * k + up, z: up / LIFT + 6, vx: q.x / l * (30 + R() * 30) + dx * (40 + R() * 40), vy: (q.y / l * (30 + R() * 30) + dy * (40 + R() * 40)) * 0.9, vz: 120 + R() * 70, a: 0, va: (R() < 0.5 ? -1 : 1) * (4 + R() * 6), w: q.im.width * q.px * k, h: q.im.height * q.px * k, t: 0, life: 7 + R() * 2, col: gore(t.key)[0], wet: 0 });
  }
  /** The head goes in pieces: its own picture, torn in four, and drops of what was in it. */
  burst(t: TopArt, pose: number, heading: number, x: number, y: number, k: number, dx: number, dy: number, up: number, few: boolean) {
    const q = limbPic(t, pose, heading, HEAD), R = Math.random, [dark, wet] = gore(t.key); if (!q) return 0; const X = x + q.x * k, Y = y + q.y * k + up, w = q.im.width, h = q.im.height, z = up / LIFT + 10;
    const add = (im: HTMLCanvasElement, W: number, H: number, ox: number, oy: number, f: number, life: number) => { const b = pad(im.width, im.height), c = b.getContext('2d')!; c.drawImage(im, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#000'; c.fillRect(0, 0, b.width, b.height); if (this.bits.length > 90) this.bits.shift(); const a = R() * TAU, v = (18 + R() * 42) * f; this.bits.push({ im, dark: b, x: X + ox, y: Y + oy, z, vx: cos(a) * v + dx * 45, vy: (sin(a) * v + dy * 45) * 0.9, vz: 70 + R() * 130, a: R() * 6, va: (R() - 0.5) * 24, w: W, h: H, t: 0, life, col: dark, wet: 0 }); };
    for (let i = 0; i < (few ? 2 : 4); i++) { const p = pad(w / 2 + 2, h / 2 + 2), c = p.getContext('2d')!; c.beginPath(); for (let j = 0; j < 7; j++) { const g = j / 7 * TAU, e = 0.55 + R() * 0.45; c.lineTo(p.width / 2 * (1 + cos(g) * e), p.height / 2 * (1 + sin(g) * e)); } c.closePath(); c.clip(); c.drawImage(q.im, -(i % 2) * (w / 2 - 1), -(i >> 1) * (h / 2 - 1)); add(p, p.width * q.px * k, p.height * q.px * k, (i % 2 - 0.5) * w * q.px * k * 0.4, ((i >> 1) - 0.5) * h * q.px * k * 0.4, 1, 3 + R() * 2); }
    const size = (w + h) * 0.5 * q.px * k; for (let i = 0; i < (few ? 3 : 9); i++) { const s = 7, p = pad(s, s), c = p.getContext('2d')!; c.fillStyle = i % 3 ? wet : dark; c.beginPath(); c.ellipse(s / 2, s / 2, 3.2, 1.6 + R() * 1.5, 0, 0, 7); c.fill(); add(p, size * (0.1 + R() * 0.14), size * (0.1 + R() * 0.14), 0, 0, 1.5, 1.6 + R()); } return size;
  }
  smear(x: number, y: number, a: number, l: number, w: number, key: string) { if (this.smears.length > 220) this.smears.shift(); this.smears.push({ x, y, a, l, w, t: 0, life: 6 + Math.random() * 3, col: gore(key)[0] }); }
  step(dt: number) {
    for (const s of this.smears) s.t += dt; while (this.smears.length && this.smears[0].t > this.smears[0].life) this.smears.shift();
    for (let i = this.bits.length - 1; i >= 0; i--) { const b = this.bits[i]; b.t += dt; if (b.t > b.life) { this.bits.splice(i, 1); continue; } if (b.z <= 0 && !b.vz) continue; b.vz -= 420 * dt; b.z += b.vz * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.a += b.va * dt; if (b.z <= 0) { b.z = 0; b.wet = 1; if (b.vz < -70) { b.vz *= -0.32; b.vx *= 0.45; b.vy *= 0.45; b.va *= 0.45; } else b.vz = b.vx = b.vy = b.va = 0; } }
  }
  ground(c: CanvasRenderingContext2D, see: (x: number, y: number, r: number) => boolean) {
    for (const s of this.smears) { if (!see(s.x, s.y, 20)) continue; c.globalAlpha = 0.5 * min(1, (s.life - s.t) / 2); c.fillStyle = s.col; c.beginPath(); c.ellipse(s.x, s.y, s.l, s.w, s.a, 0, 7); c.fill(); } c.globalAlpha = 1;
    for (const b of this.bits) if (b.wet && see(b.x, b.y, 40)) { const k = min(1, b.t * 0.5) * min(1, (b.life - b.t) / 1.2), R = (b.w + b.h) * 0.1, q = b.life * 9; c.globalAlpha = 0.5 * k; c.fillStyle = b.col; c.beginPath(); for (let i = 0; i < 4; i++) { const g = q + i * 1.9, d = i ? R * 0.9 : 0, e = R * [1, 0.7, 0.5, 0.35][i]; c.moveTo(b.x + cos(g) * d + e, b.y + 1 + sin(g) * d * 0.8); c.ellipse(b.x + cos(g) * d, b.y + 1 + sin(g) * d * 0.8, e, e * 0.8, 0, 0, TAU); } c.fill(); c.globalAlpha = 1; }
  }
  draw(c: CanvasRenderingContext2D, see: (x: number, y: number, r: number) => boolean) {
    for (const b of this.bits) { if (!see(b.x, b.y, 60)) continue; const k = min(1, (b.life - b.t) / 1.2), one = (im: HTMLCanvasElement, x: number, y: number, a: number) => { c.globalAlpha = a * k; c.save(); c.translate(x, y); c.rotate(b.a); c.drawImage(im, -b.w / 2, -b.h / 2, b.w, b.h); c.restore(); }; one(b.dark, b.x + SUN.x * b.z + 1, b.y + SUN.y * b.z + 1.5, TOP_SHADE); one(b.im, b.x, b.y - b.z * LIFT, 1); } c.globalAlpha = 1;
  }
}
