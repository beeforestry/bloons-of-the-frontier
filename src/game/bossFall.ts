// t282: every big boss dies its own way. Drawings only (the map and first person both ask here): the boss is dead and paid for the moment its health is gone, and nothing it does
// on the way down touches anybody. One function bends the body, `warp`: the map's pictures are made with it (art_src/topdown/fallen.py) and first person bends its model with it
// while you watch, so both show the same death. Points are in the units of art_src/topdown/foes.py: [ahead, left, up], the ground at 0.
import type { DeathEvent } from '../systems/Deaths';

export type P3 = [number, number, number];
export const ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const { sin, cos, abs, hypot, atan2, sign, min, max, exp, PI } = Math;

/** What happens on the way, at which part of the movement: thud = it hits the ground there, gas = let go, rip = torn open. */
export type BeatKind = 'thud' | 'bile' | 'fire' | 'sparks' | 'gas' | 'rip' | 'silk';
/** What a beat sounds like (src/audio/bank.ts). */
export const BEAT_VOICE = { thud: 'giantstep', bile: 'd_burst', fire: 'd_crack', sparks: 'd_crack', gas: 'd_letgo', rip: 'd_tear', silk: 'd_silk' } as const;
export interface Beat { q: number; k: BeatKind; /** units ahead and to the left */ x: number; y: number; /** how big, 1 = as big as the body */ r: number }
export interface FallKind {
  /** sprite of its pictures */ sprite: string; /** s it moves, s it lies there, the last `gone` of it sinking away */ move: number; lie: number;
  /** the living one from end to end, units: low corner, high corner */ box: [P3, P3]; /** a tear goes round it here (units ahead), `axis` high */ tear?: number; axis?: number;
  /** it hangs in the air and has to come down */ air?: boolean; /** it smokes where it lies, here (units ahead, left) */ smoke?: [number, number]; beats: Beat[]; warp: (p: P3, q: number) => void;
  /** Where its first-person body is built another way: its corners and how that bends. */ near?: { box: [P3, P3]; warp: (p: P3, q: number) => void; /** parts by this name bend so instead */ part?: RegExp; partWarp?: (p: P3, q: number) => void };
}

/** The Bile Titan can't hold it in any more: its legs give way, it swells, bursts, and only the hide is left. */
function titan(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, leg = ss(0.66, 1.0, abs(y)) * ss(1.3, 0.8, z), skull = ss(1.35, 1.75, x), buckle = ss(0, 0.3, q), full = ss(0.06, 0.4, q) * (1 - ss(0.44, 0.54, q)), flat = ss(0.44, 0.74, q), body = 1 - leg;
  const g = 0.42 * full * body * (1 - 0.8 * skull) * (1 + 0.22 * sin(x * 3.3 + 1) + 0.16 * sin(y * 4.2 + x * 2)) * (1 - 0.5 * ss(-1.5, -2.5, x)); y *= 1 + g; z = 1.0 + (z - 1.0) * (1 + g * 1.05); x *= 1 + 0.1 * full * body;
  z -= 0.46 * buckle * body * (1 - 0.35 * full); y += s * leg * (0.34 * buckle + 0.3 * flat); x += leg * sign(x) * 0.22 * flat; z = z > 0 ? z * (1 - leg * 0.4 * buckle) : z;
  const thin = 0.74 * flat * (1 - 0.62 * skull); z = z * (1 - thin) + flat * body * (1 - skull) * (0.05 * sin(x * 7 + y * 3) + 0.04 * sin(y * 9 - x * 4)); y *= 1 + 0.26 * flat * body * (1 - skull) * (1 + 0.25 * sin(x * 4.1)); x *= 1 + 0.07 * flat;
  if (skull > 0) { const a = 0.5 * flat * skull, dx = x - 1.35; x = 1.35 + dx * cos(a) - y * sin(a); y = y * cos(a) + dx * sin(a); z -= 0.12 * flat * skull; } p[0] = x; p[1] = y; p[2] = z;
}
/** The Scarab Walker loses the legs of one side, rolls over onto its back and folds the rest up. */
function scarab(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, r = abs(y) - 0.72, leg = r > 0 ? ss(1.0, 1.32, abs(y)) : 0, late = y < 0 ? ss(0.0, 0.3, q) : 0, curl = ss(0.5, 0.98, q);
  if (leg > 0) { const a = leg * (late * 0.5 * (1 - curl) + curl * (1.15 + 0.55 * max(0, r - 0.5) + 0.12 * sin(x * 5 + s))), h = z - 1.1, R = r; y = s * (0.72 + R * cos(a) + h * sin(a)); z = 1.1 + h * cos(a) - R * sin(a); }
  const t = ss(0.18, 0.66, q), roll = 2.86 * t * t * (1.6 - 0.6 * t) + 0.3 * late * 0.5 * (1 - t) + 0.16 * sin((q - 0.66) * 26) * ss(0.64, 0.7, q) * (1 - ss(0.72, 1, q)), c = 1.15 + 0.28 * sin(PI * min(1, t)) - 0.16 * t - 0.3 * late * (1 - t), Y = y, Z = z - 1.15;
  p[0] = x; p[1] = Y * cos(roll) + Z * sin(roll) - 1.9 * t; p[2] = Z * cos(roll) - Y * sin(roll) + c; // over its right side: the left comes up
}
/** The Dreadnought goes down on its knees, then flat on its face, the mace out of its hand. */
function dread(p: P3, q: number, near = false) {
  let [x, y, z] = p; const out = near ? ss(0.72, 0.92, abs(y)) : 0; // (its first-person body holds the mace beside its leg: that, and the other arm, go with the shoulders)
  const kn = 0.86, k = ss(0, 0.28, q), b = 1.42 * k, mace = near ? 0 : ss(-1.2, -1.75, y), shin = max(0, kn - z) * (1 - out), up = max(ss(0.55, 1.0, z), out), h = kn * cos(b) + 0.16 * k, t = ss(0.4, 0.7, q), P = 1.5 * t * t - 0.1 * sin(PI * ss(0.7, 0.84, q)) + 0.06 * sin(PI * 2 * ss(0.3, 0.42, q)), x0 = -0.05;
  const arm = near ? 0 : ss(0.6, 0.95, x) * ss(1.2, 1.6, z) * (1 - mace), A = 1.4 * t * arm; if (A > 0) { const ax = x - 0.7, az = z - 2.1; x = 0.7 + ax * cos(A) - az * sin(A); z = 2.1 + az * cos(A) + ax * sin(A); } // the arm it held out is thrown up over its head
  if (near) { const hd = ss(2.42, 2.6, z) * ss(0.52, 0.36, abs(y)) * 1.05 * t; if (hd > 0) { const ax = x - 0.3, az = z - 2.5; x = 0.3 + ax * cos(hd) - az * sin(hd); z = 2.5 + az * cos(hd) + ax * sin(hd); } } // chin on the ground
  if (shin > 0 && mace < 0.5) { x -= shin * sin(b); z += shin * (1 - cos(b)); } const X = x - x0, Z = z - kn, w = up * (1 - mace);
  let nx = x0 + X * cos(P * w) + Z * sin(P * w), nz = h + Z * cos(P * w) - X * sin(P * w) + (near ? 0.78 : 0.42) * sin(P * w); nx += 0.25 * t * w; if (mace > 0) { nx = nx * (1 - mace) + mace * (x + 1.2 * ss(0.38, 0.66, q)); nz = nz * (1 - mace) + mace * (z - (kn - h) - 0.35 * ss(0.38, 0.6, q)); }
  if (w > 0) y *= 1 + 0.16 * t * w * ss(0.55, 0.9, abs(y)); p[0] = nx; p[1] = y; p[2] = nz;
}
/** The Weaver sinks to its knees, its eight limbs draw in round it as a dead spider's do, and it tips over on its side. */
function weaver(p: P3, q: number, limb?: boolean) {
  let [x, y, z] = p; const k = ss(0, 0.34, q), c = ss(0.12, 0.82, q), ox = -0.25, oz = 2.35, dx = x - ox, rho = hypot(dx, y), lw = limb == null ? ss(0.45, 0.85, rho) * ss(1.25, 1.55, z) : limb ? ss(0.1, 0.4, rho) : 0; let X = x, Y = y, Z = z;
  if (lw > 0) { const d = z - oz, L = hypot(rho, d), e = atan2(d, rho), K = max(1e-3, 1.25 * c + 0.05 * sin(x * 3 + y * 5) * c), r1 = (sin(e) - sin(e - K * L)) / K, z1 = (cos(e - K * L) - cos(e)) / K; X = ox + (dx / rho) * r1 * (1 - 0.1 * c); Y = (y / rho) * r1; Z = oz + z1; X = x + (X - x) * lw; Y = y + (Y - y) * lw; Z = z + (Z - z) * lw; }
  const low = 0.95 * k; Z = z < 1.3 && lw < 0.5 ? Z * (1 - low / 1.3) : Z - low; if (z < 1.1) { Y *= 1 + 0.22 * k; X = X * (1 + 0.15 * k) - 0.2 * k; }
  const bow = 0.55 * ss(0.15, 0.6, q) * ss(0.4, 1.3, Z), zb = Z - 0.4, xb = X; X = xb * cos(bow) + zb * sin(bow); Z = 0.4 + zb * cos(bow) - xb * sin(bow);
  const t = ss(0.62, 0.86, q), a = 1.38 * t * t + 0.1 * sin((q - 0.86) * 24) * ss(0.84, 0.88, q) * (1 - ss(0.88, 1, q)), y0 = 0.35, yb = Y - y0; Y = y0 + yb * cos(a) + Z * sin(a); Z = Z * cos(a) - yb * sin(a) + (limb == null ? 0.38 : 0.14) * sin(a) * sin(a); p[0] = X; p[1] = Y; p[2] = Z;
}
/** The Leviathan falls one corner at a time: a front leg, the other side, then the whole shell comes down between its feet. */
function leviathan(p: P3, q: number, tall = 1) {
  let [x, y, z] = p; const s = sign(y) || 1, leg = ss(1.05, 1.9, abs(y)), a = ss(0, 0.2, q), b = ss(0.24, 0.42, q), c = ss(0.5, 0.68, q), jolt = 0.07 * sin(PI * ss(0.68, 0.78, q)), side = (u: number) => max(0, min(1, 0.5 + u / 3.4));
  const drop = (1 - c) * (0.62 * a * (1 - 0.35 * b) * side(x * 0.7 + y) ** 1.5 + 0.66 * b * side(-y * 1.2 - x * 0.3) ** 1.3) + 0.86 * c - jolt; z -= drop * tall * (1 - leg) * (z > 0.2 ? 1 : max(0, z) * 5);
  y += s * leg * (0.1 * a + 0.75 * c); if (leg > 0) { const kn = ss(0.6, 1.6, z) * leg; z -= (tall > 1 ? 1.25 : 0.55) * c * kn; y += s * (tall > 1 ? 0.55 : 0.25) * c * kn; } z -= 0.22 * ss(0.62, 0.9, q) * ss(1.3, 2.2, x) * (z > 0.3 ? 1 : 0); z = z > 1 ? 1 + (z - 1) * (1 - 0.12 * c) : z; x += leg * 0.2 * c * sign(x + 0.3);
  const on = (1 - leg) * ss(0.1, 0.7, p[2]), yaw = on * (0.13 * a - 0.3 * b + 0.1 * c), lx = on * (0.3 * a - 0.12 * b), ly = on * (0.34 * a - 0.78 * b + 0.3 * c), head = 0.34 * ss(0.66, 0.9, q) * ss(1.25, 1.9, x) * ss(1.25, 0.95, abs(y)); // it lurches over whichever leg has gone
  if (head > 0) { const dx = x - 1.25; x = 1.25 + dx * cos(head) - y * sin(head); y = y * cos(head) + dx * sin(head); } p[0] = x * cos(yaw) - y * sin(yaw) + lx; p[1] = y * cos(yaw) + x * sin(yaw) + ly; p[2] = z;
}
/** The Zeppelin is let go like a party balloon: it shrinks as it shoots about, and the empty skin flops down. */
function zeppelin(p: P3, q: number) {
  let [x, y, z] = p; const Z = z - 2.5, s = ss(0, 0.66, q), f = ss(0.66, 0.9, q), th = atan2(Z, y), r = hypot(y, Z), k = (1 - 0.5 * s) * (1 + s * (1 - 0.5 * f) * (0.13 * sin(x * 5.5 + q * 40) + 0.08 * sin(th * 5 + x * 3))) * (r > 1.5 ? 1 + 0.3 * s : 1);
  y = cos(th) * r * k * (1 + 0.85 * f); z = sin(th) * r * k * (1 - 0.86 * f); x *= 1 - 0.16 * s + 0.1 * f; y += (0.3 * s * sin(x * 1.4 + q * 22) * (1 - f) + 0.55 * f * sin(x * 1.25 + 0.6)) * ss(0.1, 1.5, abs(x) + 0.6); z += f * 0.07 * sin(x * 6 + y * 4); p[0] = x; p[1] = y; p[2] = 2.5 * (1 - f) + 0.2 * f + z;
}
/** The Sky Colossus breaks its back: it sags in the middle, tears round, and both halves come down by themselves. */
function colossus(p: P3, q: number) {
  let [x, y, z] = p; const x0 = 0.1, half = x > x0 + 0.1 * sin(atan2(z - 1.9, y) * 7) ? 1 : -1, d = x - x0, sag = ss(0, 0.32, q), g = ss(0.32, 0.82, q), lip = exp(-abs(d) * 1.7), Z = z - 1.9;
  const r = 1 - 0.3 * sag * lip - 0.25 * g * lip + 0.1 * g * lip * sin(atan2(Z, y) * 6); let Y = y * r * (1 + 0.38 * g), W = Z * r * (1 - 0.64 * g); const a = half * (0.42 * sag - 0.5 * g); // ends up first, then the torn ends
  let X = d * cos(a) - W * sin(a); W = W * cos(a) + d * sin(a); W -= 0.34 * sag * (1 - g); const yaw = half * 0.62 * g, c = half * (0.55 + 0.5 * g) * g; const nx = X * cos(yaw) - Y * sin(yaw) * half, ny = Y * cos(yaw) + X * sin(yaw) * half; p[0] = x0 + nx + c; p[1] = ny - 0.35 * g; p[2] = 1.9 - 1.3 * ss(0.5, 0.82, q) + W;
}

/** Nothing of it goes into the ground: what would is pressed flat there. */
export const onGround = (w: (p: P3, q: number) => void) => (p: P3, q: number) => { w(p, q); if (p[2] < 0.1) p[2] += (0.1 * exp((p[2] - 0.1) * 2.5) - p[2]) * ss(0, 0.15, q); };
export const FALL: Record<string, FallKind> = {
  bile_titan: { sprite: 'bug_titan', move: 2.5, lie: 4, box: [[-2.54, -1.63, 0], [2.68, 1.63, 2.3]], warp: onGround(titan), beats: [{ q: 0.26, k: 'thud', x: 0, y: 0, r: 0.5 }, { q: 0.47, k: 'bile', x: -0.2, y: 0, r: 1 }, { q: 0.56, k: 'bile', x: -0.9, y: 0.6, r: 0.5 }, { q: 0.72, k: 'bile', x: 0.5, y: -0.6, r: 0.35 }] },
  boss_scarab: { smoke: [-0.3, -1.9], sprite: 'boss_scarab', move: 2.7, lie: 4.2, box: [[-2.62, -2.33, 0], [2.6, 2.33, 2.77]], warp: onGround(scarab), beats: [{ q: 0.1, k: 'sparks', x: 0.5, y: -1.6, r: 0.4 }, { q: 0.24, k: 'thud', x: 0, y: -1.7, r: 0.5 }, { q: 0.62, k: 'thud', x: 0, y: -1.9, r: 1 }, { q: 0.66, k: 'sparks', x: -0.3, y: -2, r: 0.7 }, { q: 0.9, k: 'fire', x: -0.4, y: -1.9, r: 0.35 }] },
  boss_zeppelin: { sprite: 'boss_zeppelin', move: 3.2, lie: 3.6, air: true, axis: 2.5, box: [[-3.69, -1.72, 0.39], [3.49, 1.72, 4.32]], warp: zeppelin, near: { box: [[-3.69, -1.22, 0.62], [3.49, 1.22, 4.08]], warp: zeppelin }, beats: [{ q: 0.01, k: 'gas', x: -2.6, y: 0, r: 0.4 }, { q: 0.86, k: 'thud', x: 0, y: 0, r: 0.5 }] },
  moab: { smoke: [0, 0], sprite: 'bloon_moab', move: 2.3, lie: 3.4, air: true, axis: 1.9, tear: 0.1, box: [[-2.98, -1.25, 0.55], [2.8, 1.25, 3.15]], warp: colossus, beats: [{ q: 0.02, k: 'sparks', x: 0.1, y: 0, r: 0.5 }, { q: 0.32, k: 'rip', x: 0.1, y: 0, r: 1 }, { q: 0.8, k: 'thud', x: 1.6, y: 0.6, r: 0.6 }, { q: 0.84, k: 'thud', x: -1.6, y: 0.6, r: 0.6 }] },
  boss_dreadnought: { smoke: [1.3, 0], sprite: 'boss_dreadnought', move: 2.8, lie: 4.2, box: [[-1, -3.29, 0], [3.49, 1.64, 3.37]], warp: onGround(dread), near: { box: [[-1, -1.57, 0], [1.4, 1.57, 3.37]], warp: onGround((p, q) => dread(p, q, true)) }, beats: [{ q: 0.04, k: 'fire', x: -0.5, y: 0, r: 0.35 }, { q: 0.26, k: 'thud', x: 0, y: 0, r: 0.5 }, { q: 0.34, k: 'sparks', x: -0.6, y: 0.2, r: 0.5 }, { q: 0.64, k: 'thud', x: 2.9, y: -2.4, r: 0.45 }, { q: 0.7, k: 'thud', x: 1.5, y: 0, r: 1 }, { q: 0.74, k: 'fire', x: 1.2, y: 0, r: 0.5 }] },
  boss_weaver: { sprite: 'boss_weaver', move: 3, lie: 4, box: [[-1.89, -2.64, 0], [1.62, 2.62, 3.96]], warp: onGround(weaver), near: { box: [[-0.77, -1.5, 0], [0.77, 1.37, 3.96]], warp: onGround((p, q) => weaver(p, q, false)), part: /^s\d_\d$/, partWarp: onGround((p, q) => weaver(p, q, true)) }, beats: [{ q: 0.05, k: 'silk', x: 0.4, y: 0, r: 0.8 }, { q: 0.32, k: 'thud', x: 0, y: 0, r: 0.35 }, { q: 0.55, k: 'silk', x: 0, y: 0, r: 1 }, { q: 0.84, k: 'thud', x: 0.3, y: 0.9, r: 0.5 }] },
  boss_leviathan: { sprite: 'boss_leviathan', move: 4.2, lie: 6.5, box: [[-2.79, -2.83, 0], [3.05, 2.83, 2.76]], warp: onGround((p, q) => leviathan(p, q)), near: { box: [[-2.79, -2.83, 0], [3.05, 2.83, 3.5]], warp: onGround((p, q) => leviathan(p, q, 1.5)) }, beats: [{ q: 0.18, k: 'thud', x: 1.2, y: 1.6, r: 0.5 }, { q: 0.4, k: 'thud', x: -0.3, y: -1.8, r: 0.6 }, { q: 0.66, k: 'thud', x: 0, y: 0, r: 1.25 }, { q: 0.7, k: 'fire', x: -1.2, y: 0, r: 0.4 }, { q: 0.86, k: 'thud', x: 2, y: 0, r: 0.35 }] },
};
/** Pictures of each on the map, and how long the end of it takes to sink away (s). */
export const FALL_FRAMES = 14, FALL_GONE = 1.1;
/** About how many metres a unit of the blimps' models is: how far they fly goes by how big they are drawn. */
export const FALL_M = 1.8;
/** It dies by this file instead of breaking into pieces (in Tower Defense a blimp that bursts only loses a layer: what was inside it goes on). */
export const ownDeath = (d: { id: string; layer?: boolean }) => d.id in FALL && (!d.layer || !!FALL[d.id].air);
/** The pictures of it on the map. */
export const fallArt = (sprite: string) => sprite + '_fall';

export interface BossFall { seq: number; uid: number; id: string; kind: FallKind; /** map px */ x: number; y: number; a: number; /** m above the ground at first */ h: number; t: number; said: number; /** which way it goes round */ turn: 1 | -1; /** t293: what it died without */ gone: number }
export interface BossAt { /** map px */ x: number; y: number; /** m above the ground, on top of what the body's own points say */ h: number; yaw: number; roll: number; /** how far through the movement, 0..1 */ q: number; /** 1, then 0 as it goes */ k: number }
/** Where it is now. `mpp` = metres per map px. */
export function bossAt(f: BossFall, mpp: number): BossAt {
  const K = f.kind, q = min(1, f.t / K.move), left = K.move + K.lie - f.t, k = max(0, min(1, left / FALL_GONE)), o: BossAt = { x: f.x, y: f.y, h: 0, yaw: f.a, roll: 0, q, k }; if (!K.air) return o;
  if (f.id === 'moab') { o.h = f.h * (1 - ss(0.3, 0.82, q)); return o; }
  const u = min(1, q / 0.72), run = ss(0, 1, u), a = f.turn * (9.5 * u * u + 1.1 * sin(u * 17)), R = 7.5 * sin(PI * min(1, u * 0.98)) ** 0.8; // loops that open and close, nose ahead
  o.x = f.x + (cos(f.a + a * 0.8) * R + cos(f.a) * 5 * run) / mpp; o.y = f.y + (sin(f.a + a * 0.8) * R + sin(f.a) * 5 * run) / mpp; o.yaw = f.a + a * 0.8 + f.turn * 1.35 * sin(PI * u) ** 0.5; o.h = max(0, f.h * (1 - run) + 3.2 * sin(u * PI) * (0.6 + 0.4 * sin(u * 15))); o.roll = f.turn * 0.5 * sin(u * 23) * (1 - run); return o;
}
/** Those going down in one view. It reads the deaths by itself; `say` is called once for every beat. */
export class BossFalls {
  list: BossFall[] = []; private cur = -1; stats = { fell: 0 };
  take(deaths: DeathEvent[], seq: number, height: (d: DeathEvent) => number, now: number): BossFall[] {
    if (this.cur < 0 || this.cur > seq) { this.cur = seq; this.list.length = 0; return []; } const out: BossFall[] = [];
    for (const d of deaths) if (d.seq > this.cur && ownDeath(d) && (d.time == null || now - d.time < 1.5)) { const f: BossFall = { seq: d.seq, uid: d.uid, id: d.id, kind: FALL[d.id], x: d.x, y: d.y, a: d.ang, h: height(d), t: 0, said: 0, turn: d.uid % 2 ? 1 : -1, gone: d.gone ?? 0 }; this.list.push(f); out.push(f); this.stats.fell++; while (this.list.length > 6) this.list.shift(); }
    this.cur = seq; return out;
  }
  step(dt: number, say: (f: BossFall, b: Beat) => void) { for (const f of this.list) { f.t += dt; const q = f.t / f.kind.move, B = f.kind.beats; while (f.said < B.length && q >= B[f.said].q) say(f, B[f.said++]); } if (this.list.some((f) => f.t > f.kind.move + f.kind.lie)) this.list = this.list.filter((f) => f.t <= f.kind.move + f.kind.lie); }
}
