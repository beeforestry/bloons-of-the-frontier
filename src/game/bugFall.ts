// t292: the hive's common bugs each go down their own way too. Drawings only, as with the bosses (bossFall.ts): a bug is dead and paid for the moment its health is gone. One function bends
// the body, `warp`: the map's pictures are made with it (art_src/topdown/fallen.py), and first person bends its model with the same one. Blown up or frozen, a bug still breaks apart.
// There can be hundreds of them, so a fall is cheap: a few pictures each, made once, and only so many at a time; past that they break apart as before.
import type { DeathEvent } from '../systems/Deaths';
export type { P3 } from './bossFall';
import { onGround, ss, type FallKind, type P3 } from './bossFall';

const { sin, cos, abs, hypot, sign, min, max, PI } = Math;
/** What happens on the way: thud = it hits the ground there, goo = its sac bursts, zap = the shield it carried goes off, smoke = what was in his tanks gets out. */
export type BugBeatKind = 'thud' | 'goo' | 'zap' | 'smoke';
export interface BugBeat { q: number; k: BugBeatKind; x: number; r: number }
export interface BugFallKind extends Omit<FallKind, 'beats'> { beats: BugBeat[]; /** units it slides on the way it was going */ run: number }

/** The legs of one on its back (or of one that is done for): they fold in over the belly. y0, z0 = where they join the body. */
function fold(y: number, z: number, w: number, a: number, y0: number, z0: number): [number, number] { const s = sign(y) || 1, r = abs(y) - y0, h = z - z0, A = a * w; return [s * (y0 + r * cos(A) + h * sin(A)), z0 + h * cos(A) - r * sin(A)]; }

/** The Scavenger was running: it goes head over heels and lies on its back with its legs drawn in. */
function scavenger(p: P3, q: number) {
  let [x, y, z] = p; const r = abs(y) - 0.42, w = ss(0, 0.22, r), c = ss(0.3, 0.9, q), trail = ss(0, 0.3, q) * (1 - c);
  if (w > 0) { [y, z] = fold(y, z, w, 0.5 * trail + c * (1.25 + 0.85 * max(0, r - 0.35) + 0.14 * sin(x * 7 + y)), 0.42, 0.55); x -= w * x * 0.35 * c; }
  const t = ss(0.04, 0.62, q), a = PI * t + 0.16 * sin((q - 0.62) * 24) * ss(0.6, 0.66, q) * (1 - ss(0.68, 1, q)), zc = 0.66, X = x + 0.1, Z = z - zc, up = 0.6 * sin(PI * t);
  p[0] = -0.1 + X * cos(a) + Z * sin(a); p[1] = y * (1 + 0.05 * sin(a)); p[2] = zc + up - 0.16 * t + Z * cos(a) - X * sin(a);
}
/** The Hunter stands up straight, its neck gives, and it keels over on its side round its own scythes. */
function hunter(p: P3, q: number, tall = 1) {
  let [x, y, z] = p; const s = sign(y) || 1, up = ss(0.15, 0.7, x) * ss(0.9 * tall, 1.35 * tall, z), arm = ss(0.3, 0.55, abs(y)) * ss(1.2 * tall, 1.5 * tall, z), leg = ss(0.26, 0.5, abs(y)) * (1 - arm), rear = ss(0, 0.28, q) * (1 - ss(0.34, 0.6, q)), d = ss(0.3, 0.72, q), c = ss(0.45, 0.95, q);
  if (arm > 0) { const b = arm * 1.15 * c, dx = x - 0.72, dy = abs(y) - 0.3; x = 0.72 + dx * cos(b) + dy * sin(b) * 0.5; y = s * (0.3 + dy * (1 - 0.6 * c * arm)); z -= arm * (0.55 * c + 0.15 * max(0, dx) * c) * tall; } // drawn in, and hanging
  if (leg > 0) { [y, z] = fold(y, z, leg, c * (1.05 + 0.7 * max(0, abs(y) - 0.9) + 0.15 * sin(x * 6 + s)), 0.26, 0.9); }
  const n = up * (0.95 * d - 0.5 * rear); if (up > 0) { const dx = x - 0.35, dz = z - 1.1; x = 0.35 + dx * cos(n) + dz * sin(n); z = 1.1 + dz * cos(n) - dx * sin(n); }
  const tip = -0.42 * rear; if (tip) { const dx = x + 0.9, dz = z - 0.4, k = ss(0, 0.5, z); const nx = dx * cos(tip) + dz * sin(tip), nz = dz * cos(tip) - dx * sin(tip); x += (nx - dx) * k; z += (nz - dz) * k; }
  const t = ss(0.4, 0.74, q), a = 1.5 * t * t + 0.12 * sin((q - 0.74) * 26) * ss(0.72, 0.77, q) * (1 - ss(0.78, 1, q)), y0 = 0.3, Y = y - y0, zc = 0.9; z -= 0.25 * ss(0.3, 0.5, q); p[0] = x; p[1] = y0 + Y * cos(a) + z * sin(a) * 0.95; p[2] = z * cos(a) - Y * sin(a) + 0.3 * sin(a) * (zc > 0 ? 1 : 0);
}
/** The Charger drives its own shield into the dirt: the front legs are gone first, the tail comes up behind, then all of it drops and its amber sac runs out. */
function charger(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, leg = ss(0.62, 0.9, abs(y)) * ss(1.15, 0.8, z), f = ss(0, 0.26, q), k = ss(0.18, 0.42, q) * (1 - ss(0.5, 0.72, q)), d = ss(0.5, 0.74, q), sac = ss(-0.15, -0.6, x) * (1 - leg), run = ss(0.72, 1, q);
  if (leg > 0) { const front = ss(0.2, 0.6, x), g = front * f + (1 - front) * d; x -= leg * front * 0.75 * f; y += s * leg * 0.34 * g; z *= 1 - 0.5 * leg * g; }
  const a = 0.34 * f * (1 - 0.75 * d) + 0.3 * k, dx = x - 1.3, dz = z - 0.25, W = 1 - leg * (1 - k); const nx = 1.3 + dx * cos(a) + dz * sin(a), nz = 0.25 + dz * cos(a) - dx * sin(a); x += (nx - x) * W; z += (nz - z) * W; z -= (0.3 * f * (1 - k) + 0.22 * d) * (1 - leg);
  if (sac > 0) { z = z * (1 - 0.5 * run * sac) ; y *= 1 + 0.16 * run * sac; } const r = 0.34 * d, Y = y * cos(r) + (z - 0.3) * sin(r), Z = 0.3 + (z - 0.3) * cos(r) - y * sin(r) * (1 - 0.6 * leg); p[0] = x; p[1] = Y; p[2] = Z;
}
/** The Brood Sac's load gives way: it bulges, splits, and the empty skin and the plates over it cave in. */
function brood(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, leg = ss(0.72, 0.98, abs(y)) * ss(1.0, 0.7, z), sac = ss(0.35, -0.15, x) * (1 - leg), full = ss(0, 0.28, q) * (1 - ss(0.32, 0.4, q)), flat = ss(0.33, 0.62, q), d = ss(0.25, 0.7, q);
  const g = 0.3 * full * sac * (1 + 0.25 * sin(x * 6) * sin(y * 7)); y *= 1 + g; z = 0.9 + (z - 0.9) * (1 + g); if (leg > 0) { y += s * leg * 0.4 * d; z *= 1 - 0.45 * leg * d; }
  const thin = 0.76 * flat * sac; z = z * (1 - thin) + flat * sac * (0.05 * sin(x * 9 + y * 4) + 0.04 * sin(y * 11 - x * 5)); y *= 1 + 0.3 * flat * sac * (1 + 0.3 * sin(x * 5)); x -= 0.12 * flat * sac; z -= 0.38 * d * (1 - leg) * (1 - sac);
  const head = ss(0.9, 1.3, x) * (1 - leg) * d * 0.6; if (head > 0) { const dx = x - 0.9, dz = z - 0.5; x = 0.9 + dx * cos(head) + dz * sin(head); z = 0.5 + dz * cos(head) - dx * sin(head); } p[0] = x; p[1] = y; p[2] = z;
}
/** The Ironback is too heavy for the legs it has left: it rolls over on its dome, rocks there, and its legs close. */
function ironback(p: P3, q: number) {
  let [x, y, z] = p; const r = abs(y) - 0.8, w = ss(0.02, 0.25, r) * ss(1.25, 1.0, z), late = y < 0 ? ss(0, 0.2, q) : 0, c = ss(0.6, 1, q), kick = ss(0.34, 0.5, q) * (1 - ss(0.72, 0.94, q));
  if (w > 0) { [y, z] = fold(y, z, w, 0.6 * late * (1 - c) + kick * 0.45 * sin(q * 46 + x * 4 + (y > 0 ? 2 : 0)) + c * (1.2 + 0.8 * max(0, r - 0.4) + 0.12 * sin(x * 6)), 0.8, 0.62); x -= w * x * 0.2 * c; }
  const t = ss(0.06, 0.48, q), rock = 0.34 * sin((q - 0.48) * 19) * ss(0.46, 0.52, q) * (1 - ss(0.55, 0.98, q)), a = PI * 0.97 * t * t * (1.7 - 0.7 * t) + rock, zc = 0.85, Z = z - zc, up = 0.4 * sin(PI * t) - 0.13 * t - 0.25 * late * (1 - t);
  p[0] = x; p[1] = y * cos(a) + Z * sin(a) - 1.35 * t - 0.6 * rock; p[2] = zc + up + Z * cos(a) - y * sin(a);
}
/** The Shield Warden shorts out: it cramps up round the gland that made its shield, head to tail, and drops on its side. */
function warden(p: P3, q: number) {
  let [x, y, z] = p; const r = abs(y) - 0.8, w = ss(0.02, 0.25, r) * ss(1.25, 1.0, z), jerk = ss(0, 0.05, q) * (1 - ss(0.2, 0.34, q)), c = ss(0.18, 0.66, q), K = max(1e-3, 0.78 * c + 0.1 * jerk * sin(q * 90));
  if (w > 0) { [y, z] = fold(y, z, w, -0.35 * jerk + c * (1.3 + 0.9 * max(0, r - 0.35)), 0.8, 0.62); x -= w * x * 0.3 * c; }
  const R = 1 / K, h = max(0.12 * R, R + (z - 0.95)), X = x + 0.1; x = -0.1 + h * sin(K * X); z = 0.95 - R + h * cos(K * X) + 0.35 * c; z += 0.12 * jerk * abs(sin(q * 70)) * (abs(y) < 0.9 ? 1 : 0); z -= 0.15 * c;
  const t = ss(0.58, 0.84, q), a = 1.0 * t * t + 0.1 * sin((q - 0.84) * 30) * ss(0.82, 0.87, q) * (1 - ss(0.88, 1, q)), y0 = 0.35, Y = y - y0; p[0] = x; p[1] = y0 + Y * cos(a) + z * sin(a); p[2] = z * cos(a) - Y * sin(a) - 0.32 * sin(a);
}

/** t301: the Mender Beetle throws its wing cases wide, its glands swell one last time and burst, and the cases drop beside it, open like a book. */
function mender(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, back = ss(0.5, 0.3, x), u = abs(y), lid = back * ss(-0.08, 0.08, z + u * (3.04 - 1.53 * u + 0.54 * x) - x * (0.68 + 0.15 * x) - 2.4), sac = back * ss(0.78, 0.98, z) * (1 - lid), leg = ss(0.42, 0.62, abs(y)) * ss(0.36, 0.5, abs(y)) * ss(1.3, 1.1, z) * (1 - lid), open = ss(0, 0.24, q), full = ss(0.05, 0.32, q) * (1 - ss(0.36, 0.44, q)), flat = ss(0.38, 0.62, q), d = ss(0.34, 0.72, q), drop = ss(0.44, 0.8, q);
  if (sac > 0) { const g = 0.34 * full * (1 + 0.25 * sin(x * 7) * sin(y * 9)); x = -0.55 + (x + 0.55) * (1 + g * sac); y *= 1 + g * sac; z = 0.9 + (z - 0.9) * (1 + g * sac * 1.6) * (1 - 0.86 * flat * sac) - 0.16 * flat * sac; y *= 1 + 0.18 * flat * sac; }
  if (lid > 0) { const a = lid * (0.5 * open * (1 - drop) - 1.02 * drop - 0.16 * sin((q - 0.8) * 30) * ss(0.78, 0.83, q) * (1 - ss(0.84, 1, q))), r = abs(y) - 0.4, h = z - 0.95; y = s * (0.4 + r * cos(a) - h * sin(a) + 0.16 * open * lid); z = 0.95 + h * cos(a) + r * sin(a) - 0.34 * drop * lid; x -= 0.1 * drop * lid; }
  if (leg > 0) { const out = 0.34 * d * leg; y += s * out; z *= 1 - 0.5 * d * leg; x *= 1 + 0.15 * d * leg; }
  const nod = 0.2 * ss(0.3, 0.55, q) * ss(0.3, 1.1, x) * (1 - leg); z -= 0.4 * d * (1 - leg) * (lid > 0.5 ? 0.3 : 1) + nod * (x - 0.3); const t = 0.13 * d; p[0] = x; p[1] = y; p[2] = z + y * sin(t) * (1 - leg) * 0.6;
}
/** The Beekeeper's knees give way; he kneels there a moment, then goes down on his face, and his tanks let go of their smoke. */
function keeper(p: P3, q: number) {
  let [x, y, z] = p; const K = 0.86, k = ss(0, 0.3, q), f = ss(0.4, 0.72, q), low = ss(K + 0.12, K - 0.1, z), arm = ss(0.42, 0.62, abs(y)) * ss(1.2, 1.5, z), head = ss(2.85, 3.0, z), s = sign(y) || 1;
  if (arm > 0) { const h = 1.45 * ss(0.05, 0.3, q) * (1 - f) * 0.4; z -= arm * h * max(0, x + 0.2); x -= arm * 0.25 * k * (1 - f) * max(0, x); y += s * arm * 0.34 * f; z += arm * 0.5 * f; } // they hang, then go out in front of him
  if (head > 0) { const a = head * 0.42 * k * (1 - f), dx = x - 0.1, dz = z - 2.85; x = 0.1 + dx * cos(a) + dz * sin(a); z = 2.85 + dz * cos(a) - dx * sin(a); }
  const a = -PI / 2 * k * low, dz = z - K, dx = x; x = dx * cos(a) + dz * sin(a) * -1 * -1; z = K + dz * cos(a) - dx * sin(a); z -= (K - 0.16) * k; // the shins fold back under him
  const sway = 0.07 * sin(q * 16) * k * (1 - f) * max(0, z - 0.3); y += sway; const b = (PI / 2 - 0.05) * f * f * (1 - low * k) + 0.07 * sin((q - 0.72) * 26) * ss(0.7, 0.75, q) * (1 - ss(0.76, 1, q)) * (1 - low), zc = 0.16, X = x - 0.02, Z = z - zc; p[0] = 0.02 + X * cos(b) + Z * sin(b); p[1] = y; p[2] = zc + Z * cos(b) - X * sin(b) + 0.34 * f * (1 - low); 
}
/** The Rift Lancer is thrown round by the last hit, drops on one knee on his lance, and keels over on his side; the lance stays beside him. */
function lancerFall(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, jolt = ss(0, 0.09, q) * (1 - ss(0.12, 0.34, q)), f = ss(0.46, 0.78, q), k = ss(0.1, 0.38, q) * (1 - 0.65 * f), leg = ss(1.5, 1.1, z) * ss(0.95, 0.7, abs(x)), up = ss(1.0, 1.9, z), pole = max(ss(0.75, 1.1, x), ss(-0.75, -1.1, x)) * ss(2.1, 1.8, z), R = leg * (s < 0 ? 1 : 0.55);
  x -= 0.34 * jolt * up; if (pole > 0) z -= pole * (0.34 * max(0, x) * k * (1 - f)); const K = 0.86, low = ss(K + 0.15, K - 0.1, z) * leg; if (s < 0 && low > 0) { const a = -1.35 * k * low, dz = z - K, dx = x; x = dx * cos(a) + dz * sin(a); z = K + dz * cos(a) - dx * sin(a); } else if (low > 0) x += 0.34 * k * (1 - f) * low * 0.6;
  z -= 0.62 * k * (1 - low * (s < 0 ? 0 : 1)) * (1 - 0.35 * R); const nod = 0.3 * k * (1 - f) * up, dx = x, dz = z - 1.1; if (nod) { x = dx * cos(nod) + dz * sin(nod); z = 1.1 + dz * cos(nod) - dx * sin(nod); }
  const b = 1.5 * f * f + 0.08 * sin((q - 0.78) * 28) * ss(0.76, 0.81, q) * (1 - ss(0.82, 1, q)), y0 = -0.28, Y = y - y0, Z = z; y = Y * cos(b) - Z * sin(b); z = Z * cos(b) + Y * sin(b) + 0.42 * sin(b); const c = 0.3 * f; p[0] = x * cos(c) + y * sin(c); p[1] = y0 + y * cos(c) - x * sin(c); p[2] = z; // onto the side he holds the lance on
}
/** t300: the Changa is thrown on its back, its spades dig at the air, slower and slower, and close over its chest. An explosion over its tunnel leaves it so too, only it gets up again. */
function changa(p: P3, q: number) {
  let [x, y, z] = p; const s = sign(y) || 1, arm = ss(0.34, 0.6, x) * ss(0.36, 0.62, abs(y)), leg = ss(0.44, 0.62, abs(y)) * (1 - arm) * ss(1.0, 0.8, z), c = ss(0.55, 1, q), kick = ss(0.2, 0.34, q) * (1 - ss(0.62, 0.92, q));
  if (arm > 0) { const a = arm * (0.55 * kick * sin(q * 34 + (s > 0 ? 0 : PI)) + 0.62 * c), dx = x - 0.6, dy = abs(y) - 0.45; x = 0.6 + dx * cos(a) + dy * sin(a) * 0.4; y = s * (0.45 + dy * cos(a * 0.9) - dx * sin(a) * 0.72); z -= arm * (0.38 * c + 0.1 * kick) * hypot(dx, dy); }
  if (leg > 0) { [y, z] = fold(y, z, leg, kick * 0.5 * sin(q * 40 + x * 4 + (s > 0 ? 2 : 0)) + c * (1.25 + 0.7 * max(0, abs(y) - 0.9)), 0.44, 0.55); x -= leg * x * 0.25 * c; }
  const tail = ss(-1.1, -2.2, x) * (1 - leg); z += tail * 0.34 * c * (x + 1.1) * -0.5;
  const t = ss(0.02, 0.42, q), rock = 0.22 * sin((q - 0.42) * 20) * ss(0.4, 0.46, q) * (1 - ss(0.5, 0.95, q)), a = PI * 0.98 * t + rock, zc = 0.62, Z = z - zc; p[0] = x; p[1] = y * cos(a) + Z * sin(a) - 0.5 * t - 0.4 * rock; p[2] = zc + 0.62 * sin(PI * t) - 0.1 * t + Z * cos(a) - y * sin(a);
}

export const BUG_FALL: Record<string, BugFallKind> = {
  scavenger: { sprite: 'bug_scavenger', move: 0.72, lie: 2.1, run: 1.9, box: [[-1.55, -1.8, 0], [1.69, 1.78, 1.36]], warp: onGround(scavenger), beats: [{ q: 0.62, k: 'thud', x: 0, r: 0.5 }] },
  hunter: { sprite: 'bug_hunter', move: 1.05, lie: 2.2, run: 0.8, box: [[-1.88, -1.46, 0], [2.54, 1.46, 2.15]], warp: onGround((p, q) => hunter(p, q)), near: { box: [[-1.8, -1.48, 0], [2.3, 1.48, 2.95]], warp: onGround((p, q) => hunter(p, q, 1.35)) }, beats: [{ q: 0.72, k: 'thud', x: -0.3, r: 0.6 }] },
  charger: { sprite: 'bug_charger', move: 1.15, lie: 2.5, run: 1.6, box: [[-1.79, -1.56, 0], [2.1, 1.56, 1.8]], warp: onGround(charger), beats: [{ q: 0.24, k: 'thud', x: 1.5, r: 0.8 }, { q: 0.72, k: 'thud', x: -0.6, r: 0.9 }, { q: 0.84, k: 'goo', x: -1.2, r: 0.5 }] },
  brood: { sprite: 'bug_brood', move: 1.2, lie: 2.6, run: 0.3, box: [[-1.66, -1.46, 0], [1.9, 1.45, 1.82]], warp: onGround(brood), beats: [{ q: 0.33, k: 'goo', x: -0.6, r: 1 }, { q: 0.62, k: 'thud', x: 0.5, r: 0.5 }] },
  ironback: { sprite: 'bug_ironback', move: 1.7, lie: 2.3, run: 0.4, box: [[-1.99, -1.78, 0], [1.75, 1.79, 1.76]], warp: onGround(ironback), beats: [{ q: 0.46, k: 'thud', x: -0.2, r: 1 }] },
  warden: { sprite: 'bug_warden', move: 1.25, lie: 2.3, run: 0.2, box: [[-1.99, -1.78, 0], [1.75, 1.79, 1.76]], warp: onGround(warden), beats: [{ q: 0.02, k: 'zap', x: -0.5, r: 1 }, { q: 0.3, k: 'zap', x: 0, r: 0.6 }, { q: 0.84, k: 'thud', x: 0, r: 0.7 }] },
  mender: { sprite: 'bug_mender', move: 1.3, lie: 2.4, run: 0.3, box: [[-1.68, -1.53, 0], [1.9, 1.6, 1.5]], warp: onGround(mender), beats: [{ q: 0.38, k: 'goo', x: -0.55, r: 1 }, { q: 0.66, k: 'thud', x: 0.1, r: 0.6 }, { q: 0.82, k: 'thud', x: -0.7, r: 0.7 }] },
  apiarist: { sprite: 'bug_apiarist', move: 1.5, lie: 2.6, run: 0.2, box: [[-0.59, -1.01, 0], [1.21, 1.05, 3.41]], warp: onGround(keeper), beats: [{ q: 0.28, k: 'thud', x: 0, r: 0.4 }, { q: 0.73, k: 'thud', x: 1.5, r: 0.7 }, { q: 0.8, k: 'smoke', x: 1.2, r: 1 }] },
  rift_lancer: { sprite: 'bug_lancer', move: 1.35, lie: 2.5, run: -0.2, box: [[-1.52, -1.07, 0], [3.19, 1.21, 3.7]], warp: onGround(lancerFall), beats: [{ q: 0.02, k: 'zap', x: 0.3, r: 0.5 }, { q: 0.36, k: 'thud', x: 0, r: 0.4 }, { q: 0.78, k: 'thud', x: 0.2, r: 0.8 }] },
  changa: { sprite: 'bug_changa', move: 1.5, lie: 2.3, run: 0.4, box: [[-2.87, -1.88, 0], [2.28, 1.88, 1.27]], warp: onGround(changa), beats: [{ q: 0.42, k: 'thud', x: -0.2, r: 0.9 }] },
};
/** Pictures of each on the map; first person bends its model to as many. */
export const BUG_FRAMES = 10;
export const BUG_GONE = 0.6;
/** How many lie there at once: the map (by quality), first person, first person on phones. Past that a bug breaks apart as before. */
export const BUG_MAX = { map: [90, 60, 36], near: 22, phone: 9 } as const;
/** It falls in one piece. */
export const fallsOver = (d: { id: string; layer?: boolean; cause?: string; reinforcement?: string }) => d.id in BUG_FALL && !d.layer && !d.reinforcement && d.cause !== 'boom' && d.cause !== 'ice';

export interface BugFall { seq: number; uid: number; id: string; kind: BugFallKind; /** map px */ x: number; y: number; a: number; /** the way the last hit pushed it */ dx: number; dy: number; t: number; said: number; burn: boolean; /** t293: what it died without */ gone: number }
/** How far through the movement it is (the last of it once more, now and then: it twitches), how far it has slid (units of its model), and 1, then 0 as it goes. */
export function bugAt(f: BugFall): { q: number; run: number; k: number } {
  const K = f.kind, u = min(1, f.t / K.move), after = f.t - K.move, kick = after > 0 ? max(0, 1 - abs(after - 0.35 - (f.uid % 5) * 0.06) / 0.1) + 0.7 * max(0, 1 - abs(after - 0.95 - (f.uid % 3) * 0.1) / 0.1) : 0, left = K.move + K.lie - f.t;
  return { q: u - 0.07 * min(1, kick), run: K.run * (1 - (1 - min(1, u * 1.25)) ** 2), k: max(0, min(1, left / BUG_GONE)) };
}
/** Those lying in one view. It reads the deaths by itself; `say` is called once for every beat. */
export class BugFalls {
  list: BugFall[] = []; private cur = -1; /** those of this frame that fell: everybody else breaks apart */ readonly now = new Set<number>(); stats = { fell: 0, full: 0 };
  take(deaths: DeathEvent[], seq: number, room: number, now: number, near?: (d: DeathEvent) => boolean): BugFall[] {
    this.now.clear(); if (this.cur < 0 || this.cur > seq) { this.cur = seq; this.list.length = 0; return []; } const out: BugFall[] = [];
    for (const d of deaths) {
      if (d.seq <= this.cur || !fallsOver(d) || (d.time != null && now - d.time > 0.75) || (near && !near(d))) continue;
      if (this.list.length >= room) { const old = this.list[0], left = old.kind.move + old.kind.lie - old.t; if (old.t < old.kind.move + 0.5) { this.stats.full++; continue; } if (left > BUG_GONE) old.t = old.kind.move + old.kind.lie - BUG_GONE; if (this.list.length >= room * 1.35) { this.stats.full++; continue; } } // the oldest makes room
      const f: BugFall = { seq: d.seq, uid: abs(d.uid), id: d.id, kind: BUG_FALL[d.id], x: d.x, y: d.y, a: d.ang, dx: d.dx, dy: d.dy, t: 0, said: 0, burn: d.cause === 'burn', gone: d.gone ?? 0 }; this.list.push(f); out.push(f); this.now.add(d.seq); this.stats.fell++;
    }
    this.cur = seq; return out;
  }
  step(dt: number, say: (f: BugFall, b: BugBeat) => void) { let old = false; for (const f of this.list) { f.t += dt; const q = f.t / f.kind.move, B = f.kind.beats; while (f.said < B.length && q >= B[f.said].q) say(f, B[f.said++]); if (f.t > f.kind.move + f.kind.lie) old = true; } if (old) this.list = this.list.filter((f) => f.t <= f.kind.move + f.kind.lie); }
}
void hypot;
