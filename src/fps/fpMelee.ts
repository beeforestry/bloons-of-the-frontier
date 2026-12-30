// t214: sword fighting seen through the fighter's own eyes, after the weighty first-person blows of Chivalry: a long wind-up, a blade that really
// travels across the view edge first, follow-through that carries into the next cut. Everything shown is a function of MeleeState (data/melee.ts);
// what's kept here is only the pose we're leaving, so a combo's wind-up flows out of the last blow and a feint sinks back without a snap.
// Camera space: looks down -Z, +X right, +Y up, metres. The blade's bearing in a slash is exactly bladeAt(): what it crosses is what gets cut.
import * as THREE from 'three';
import { SWINGS, bladeAt, type MeleeState, type SwingKind } from '../data/melee';
import { matQuality } from './mats';
import { HandMats, handsReady, type Hand } from './fpHands';
import { gripHand, mirrored, relaxed } from './gripHands';
import { ARM, BONE, Forge, HAMMER, LONGSWORD, N_BONES, SHIELD, SHORTSWORD, cuff, gauntlet, glove, gloveCuff, heater, longsword, newLook, offHand, paladinShield, warhammer, rerebrace, shortsword, sleeve, vambrace, type V3 } from './blades';

/** t257: the paladin fights like the knight, with a warhammer and his own shield. */
export type BladeOwner = 'knight' | 'soldier' | 'paladin';
/** `sprint`: yes or no, or how much of it (0..1) */
interface Env { portrait: boolean; v: number; sprint: boolean | number; bob: number }
type Q = THREE.Quaternion; type V = THREE.Vector3;
const vec = (p: V3) => new THREE.Vector3(...p), clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const sm = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/** a hit that lands at once and dies away: x = 1 falling to 0 */
const knock = (x: number, at = 0.22) => { const t = 1 - x; return x <= 0 ? 0 : t < at ? Math.sin((t / at) * Math.PI / 2) : 0.5 + 0.5 * Math.cos(((t - at) / (1 - at)) * Math.PI); };

const M4 = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion();
/** Orientation with +Y along `y` and +X as near `x` as possible (the hand frame: blade, leading edge). */
function aimX(y: V, x: V, out: Q): Q { B.copy(y).normalize(); A.copy(x).addScaledVector(B, -x.dot(B)); if (A.lengthSq() < 1e-8) A.set(1, 0, 0).addScaledVector(B, -B.x); A.normalize(); C.crossVectors(A, B); return out.setFromRotationMatrix(M4.makeBasis(A, B, C)); }
/** ...and with +Z as near `z` as possible (arms: +Y towards the body). */
function aimZ(y: V, z: V, out: Q): Q { B.copy(y).normalize(); A.crossVectors(B, z); if (A.lengthSq() < 1e-8) A.set(1, 0, 0); A.normalize(); C.crossVectors(A, B); return out.setFromRotationMatrix(M4.makeBasis(A, B, C)); }

interface Pose { p: V; q: Q }
const pose = (): Pose => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() });
const pl = (p: V3, d: V3, e: V3): Pose => ({ p: vec(p), q: aimX(vec(d), vec(e), new THREE.Quaternion()) });
const blend = (a: Pose, b: Pose, t: number, out: Pose) => { out.p.lerpVectors(a.p, b.p, t); out.q.slerpQuaternions(a.q, b.q, t); return out; };

/** The pose we're leaving, fading into the one we're in: an offset with its own momentum that dies out along a minimum-jerk curve. */
class Carry {
  private x = new THREE.Vector3(); private v = new THREE.Vector3(); private r = new THREE.Vector3(); private w = new THREE.Vector3(); private s = 1; private T = 1; private even = 0;
  private lp = new THREE.Vector3(); private lq = new THREE.Quaternion(); private vel = new THREE.Vector3(); private spin = new THREE.Vector3(); private live = false;
  /** we were showing `last` (with its momentum) and now head for `to`, there in T seconds */
  start(to: Pose, T: number, push: number, len = 0) {
    if (!this.live) return; this.even = len ? clamp((this.way(to, len) / T / 32 - 0.20) / 0.10) : 0; push *= 1 - 0.75 * this.even; /* a long way in little time: an even pull instead of a whip */
    this.x.subVectors(this.lp, to.p); QA.copy(to.q).invert().premultiply(this.lq); this.log(QA, this.r); this.T = T; this.s = 0;
    this.v.copy(this.vel).clampLength(0, 2.6).multiplyScalar(push * T); this.w.copy(this.spin).clampLength(0, 11).multiplyScalar(push * T);
  }
  /** how far the point of a blade `len` long travels from what we were showing to `to` */
  way(to: Pose, len: number) { return this.live ? len * this.lq.angleTo(to.q) + this.lp.distanceTo(to.p) : 0; }
  /** `at`: progress 0..1 when the fight's own clock drives it, otherwise real time does */
  apply(o: Pose, dt: number, at = -1) {
    const s = this.s = at >= 0 ? Math.max(this.s, Math.min(1, at)) : Math.min(1, this.s + dt / this.T);
    if (s < 1) { const s3 = s * s * s, a0 = 0.15, u = Math.min(s, 1 - s), ev = u < a0 ? u * u / (2 * a0 * (1 - a0)) : (u - a0 / 2) / (1 - a0), h0 = 1 - mix(s3 * (10 - 15 * s + 6 * s * s), s < 0.5 ? ev : 1 - ev, this.even), h1 = s - s3 * (6 - 8 * s + 3 * s * s); o.p.addScaledVector(this.x, h0).addScaledVector(this.v, h1); A.copy(this.r).multiplyScalar(h0).addScaledVector(this.w, h1); const a = A.length(); if (a > 1e-6) o.q.premultiply(QA.setFromAxisAngle(A.multiplyScalar(1 / a), a)); }
    if (dt > 1e-5) { if (this.live) { this.vel.subVectors(o.p, this.lp).multiplyScalar(1 / dt); QA.copy(this.lq).invert().premultiply(o.q); this.log(QA, this.spin).multiplyScalar(1 / dt); } this.lp.copy(o.p); this.lq.copy(o.q); this.live = true; }
  }
  private log(q: Q, out: V) { const f = q.w < 0 ? -1 : 1, s = Math.hypot(q.x, q.y, q.z); return out.set(q.x, q.y, q.z).multiplyScalar(s < 1e-7 ? 2 * f : f * 2 * Math.atan2(s, Math.abs(q.w)) / s); }
}

// ------------------------------------------------------------------ poses [landscape, portrait]: grip, blade direction, leading edge
type Two<T> = [T, T];
const REST: Record<'knight' | 'soldier' | 'paladin', Two<Pose>> = {
  paladin: [pl([0.250, -0.300, -0.50], [-0.10, 0.74, -0.67], [-0.93, -0.10, 0.03]), pl([0.135, -0.330, -0.60], [-0.10, 0.76, -0.64], [-0.93, -0.10, 0.03])],
  knight: [pl([0.235, -0.235, -0.50], [0.02, 0.80, -0.62], [-0.86, -0.10, -0.42]), pl([0.128, -0.265, -0.60], [-0.06, 0.82, -0.58], [-0.86, -0.10, -0.42])],
  soldier: [pl([0.225, -0.215, -0.47], [-0.10, 0.78, -0.62], [-0.84, -0.12, -0.44]), pl([0.125, -0.25, -0.57], [-0.14, 0.80, -0.58], [-0.84, -0.12, -0.44])],
};
const RUN: Two<Pose> = [pl([0.27, -0.27, -0.43], [-0.36, 0.13, -0.92], [-0.62, -0.72, 0.14]), pl([0.135, -0.31, -0.56], [-0.22, 0.18, -0.95], [-0.62, -0.72, 0.0])];
/** the knight's sword held clear of his shield while that is up */
const TUCK: Two<Pose> = [pl([0.285, -0.255, -0.47], [0.12, 0.86, -0.48], [-0.86, -0.02, -0.40]), pl([0.142, -0.262, -0.43], [0.10, 0.97, -0.16], [-0.88, 0.05, -0.42])];
/** soldier's guard: the blade across the view under the crosshair, edge up, flat towards the enemy */
const WARD: Two<Pose> = [pl([0.300, -0.135, -0.50], [-0.985, 0.17, -0.04], [0.15, 0.96, -0.22]), pl([0.165, -0.165, -0.60], [-0.985, 0.14, -0.10], [0.15, 0.96, -0.22])];
/** the pommel strike: drawn back by the shoulder, blade up and behind, then the steel cap goes out in front */
const PUNCH: Two<[Pose, Pose]> = [[pl([0.25, -0.03, -0.34], [0.25, 0.72, 0.62], [-0.75, 0.45, -0.45]), pl([0.055, -0.095, -0.66], [0.46, 0.36, 0.81], [-0.55, 0.83, -0.05])], [pl([0.13, -0.05, -0.44], [0.20, 0.74, 0.62], [-0.75, 0.45, -0.45]), pl([0.03, -0.11, -0.70], [0.34, 0.42, 0.84], [-0.55, 0.83, -0.05])]];

/** Shield poses: middle of the board, where its face looks, and its up. */
const sh = (p: V3, face: V3, up: V3): Pose => ({ p: vec(p), q: aimZ(vec(up), vec(face).negate(), new THREE.Quaternion()) });
const SH: Record<'rest' | 'run' | 'guard' | 'open' | 'drop' | 'cock' | 'punch' | 'broken', Two<Pose>> = {
  rest: [sh([-0.43, -0.315, -0.67], [0.34, 0.86, -0.38], [0.42, 0.28, 0.86]), sh([-0.255, -0.37, -0.80], [0.34, 0.86, -0.38], [0.42, 0.28, 0.86])],
  run: [sh([-0.40, -0.40, -0.56], [-0.42, 0.42, -0.80], [0.30, 0.86, 0.32]), sh([-0.24, -0.50, -0.72], [-0.42, 0.42, -0.80], [0.30, 0.86, 0.32])],
  guard: [sh([-0.20, -0.300, -0.53], [0.06, 0.12, -1], [0.16, 0.98, 0.12]), sh([-0.085, -0.375, -0.62], [0.06, 0.12, -1], [0.14, 0.98, 0.12])],
  open: [sh([-0.50, -0.40, -0.56], [-0.55, 0.38, -0.72], [0.10, 0.90, 0.40]), sh([-0.32, -0.50, -0.70], [-0.50, 0.40, -0.74], [0.10, 0.90, 0.40])],
  drop: [sh([-0.56, -0.66, -0.44], [-0.72, 0.30, -0.62], [0.10, 0.90, 0.40]), sh([-0.42, -0.78, -0.56], [-0.70, 0.30, -0.64], [0.10, 0.90, 0.40])],
  cock: [sh([-0.33, -0.23, -0.42], [-0.50, 0.12, -0.85], [-0.10, 0.98, 0.14]), sh([-0.17, -0.27, -0.54], [-0.42, 0.12, -0.88], [-0.10, 0.98, 0.14])],
  punch: [sh([-0.05, -0.185, -0.76], [0.20, 0.10, -0.97], [-0.26, 0.96, 0.05]), sh([-0.03, -0.215, -0.90], [0.18, 0.10, -0.97], [-0.22, 0.97, 0.05])],
  broken: [sh([-0.43, -0.50, -0.58], [-0.50, -0.16, -0.84], [0.56, 0.80, -0.24]), sh([-0.27, -0.60, -0.72], [-0.44, -0.16, -0.87], [0.56, 0.80, -0.24])],
};
/** soldier's left hand when it's away, and the shoulders the arms hang from */
const AWAY: Two<Pose> = [pl([-0.30, -0.52, -0.34], [0.2, 0.9, -0.3], [0.3, 0.2, -0.9]), pl([-0.24, -0.62, -0.44], [0.2, 0.9, -0.3], [0.3, 0.2, -0.9])];

export class FpMelee {
  readonly group = new THREE.Group(); readonly tip = new THREE.Object3D(); readonly base = new THREE.Object3D();
  /** triangles drawn (tests, tuning) */ readonly tris: number;
  private bones = Array.from({ length: N_BONES }, () => new THREE.Bone()); private skeleton: THREE.Skeleton; private look = newLook();
  private knight: boolean; private len: { base: number; tip: number };
  private t = 0; private key = ''; private lastK = 0; private k0 = 0; private run = 0; private walk = 0; private jolt = 0; private parry = 0; private guard = 0; /** the guard as the arms manage it: never faster than an arm */ private lift = 0; private brk = 0; private hold = 0; private brace = 0;
  private sword = pose(); private board = pose(); private hand2 = pose(); private cs = new Carry(); private cb = new Carry();
  private fist: Hand | null = null; private off: Hand | null = null;
  private wrist = new THREE.Vector3(); private elbow = new THREE.Vector3(); private qF = new THREE.Quaternion();

  constructor(readonly owner: BladeOwner, o: { sleeve?: number; rank?: number } = {}) {
    const f = new Forge(), pal = owner === 'paladin', rank = o.rank ?? 0; this.knight = owner !== 'soldier'; this.group.name = 'fpmelee_' + owner;
    if (this.knight) { if (pal) warhammer(f, rank); else longsword(f); gauntlet(f, BONE.hand, false); cuff(f, BONE.cuff); vambrace(f, BONE.fore); rerebrace(f, BONE.upper); if (pal) paladinShield(f, rank); else heater(f); rerebrace(f, BONE.upperL); this.len = pal ? HAMMER : LONGSWORD; }
    else { shortsword(f); if (!handsReady()) { glove(f, BONE.hand, false); gloveCuff(f, BONE.cuff); offHand(f, BONE.left); gloveCuff(f, BONE.cuffL); } sleeve(f, BONE.fore, BONE.upper, o.sleeve ?? 0x474b34); sleeve(f, BONE.foreL, BONE.upperL, o.sleeve ?? 0x474b34, 20); this.len = SHORTSWORD; }
    // sleeves are modelled on a straight arm, so the upper arm's bone starts at the elbow of that; armour is modelled on each bone
    const inv = this.bones.map((_, i) => !this.knight && (i === BONE.upper || i === BONE.upperL) ? new THREE.Matrix4().makeTranslation(0, -ARM.fore, 0) : new THREE.Matrix4());
    this.skeleton = new THREE.Skeleton(this.bones, inv); this.tris = f.tris; for (const m of f.build(this.skeleton, this.look)) this.group.add(m); this.group.add(this.tip, this.base);
    for (const b of this.bones) b.matrixAutoUpdate = false;
    if (!this.knight && handsReady()) { const m = new HandMats({ glove: 'tac', sleeve: 0xffffff }); this.fist = gripHand('sword.grip', 'R', m); this.off = gripHand('sword.grip', 'L', m); for (const h of [this.fist, this.off]) if (h) { const g = new THREE.Group(); g.matrixAutoUpdate = false; h.bare(); g.add(h.group); this.group.add(g); } } // the arm's own sleeve bends at the elbow
  }

  /** The blade in the release of a blow (k 0..1; a little beyond 1 it carries on): grip, direction, leading edge. */
  private blow(kind: SwingKind, k: number, P: number, out: Pose): Pose {
    const S = SWINGS[kind], L = this.len.tip, over = Math.max(0, k - 1), k1 = Math.min(1, Math.max(0, k)), aim = (x: number) => (x <= 1 ? bladeAt(S, Math.max(0, x)) : S.to + (S.to - S.from) * 0.45 * (x - 1)) + (x < 0 ? (S.to - S.from) * 0.45 * x : 0);
    if (kind === 'slashR' || kind === 'slashL') {
      const R = kind === 'slashR', D = [new THREE.Vector3(), new THREE.Vector3()];
      for (let i = 0; i < 2; i++) { // twice, a hair apart: the edge leads along the path
        const x = k + (i ? 0.012 : 0), th = aim(x), s = th / 1.45, w0 = clamp(aim(x + 0.18) / 1.45, -1, 1), w = w0 * (1.45 - 0.45 * w0 * w0), reach = 0.40 + 0.17 * Math.cos(clamp(w, -1, 1) * 1.3) + (P ? 0.09 : 0); // the hand leads, the blade trails it
        const ph = (R ? w * (w > 0 ? 0.86 : 0.70) : w * (w < 0 ? 0.62 : 0.84)) * (P ? 0.40 : 1), y = mix(-0.225, -0.045, R ? (s + 1) / 2 : (1 - s) / 2) - 0.05 * (1 - s * s) - (P ? 0.03 : 0), el = mix(-0.16, 0.44, R ? (s + 1) / 2 : (1 - s) / 2);
        const gx = Math.sin(ph) * reach, gz = -Math.cos(ph) * reach, gr = Math.hypot(gx, gz), gp = Math.atan2(gx, -gz), h = L * Math.cos(el), yaw = th + Math.asin(clamp(gr * Math.sin(th - gp) / h, -0.95, 0.95));
        D[i].set(Math.sin(yaw) * h, y * 0 + Math.sin(el) * L, -Math.cos(yaw) * h); if (!i) out.p.set(gx, y, gz); else D[1].add(A.set(gx, y, gz)).sub(out.p);
      }
      const e = D[1].sub(D[0]).normalize(); e.y += mix(R ? 0.62 : mix(-0.6, 0.62, sm(0.02, 0.2, k)), R ? -0.1 : -0.55, sm(R ? 0.45 : 0.40, 0.72, k)); aimX(D[0], e, out.q); return out; // the wrist rolls through the cut: seen from here a dead true edge would be a needle, so its flat turns to the eye
    }
    if (kind === 'over') {
      const e = k1 * k1 * (3 - 2 * k1) * 0.6 + k1 * 0.4 + over * 0.4, th = aim(k), el = mix(2.30, -0.42, e), lead = clamp(e * 1.12), y = mix(0.245, -0.30, sm(0, 1, lead) * 0.6 + lead * 0.4), z = -0.31 - 0.31 * Math.sin(clamp(e) * Math.PI * 0.62), x = mix(0.135, 0.035, lead) * (P ? 0.6 : 1);
      out.p.set(x, y - (P ? 0.03 : 0), z - (P ? 0.10 : 0)); const yaw = th - x * 0.5; return this.dir(out, Math.cos(el) * Math.sin(yaw), Math.sin(el), -Math.cos(el) * Math.cos(yaw), Math.sin(el) * Math.sin(yaw) - 1.0, -Math.cos(el), -Math.sin(el) * Math.cos(yaw));
    }
    if (kind === 'stab') {
      const e = 1 - Math.pow(1 - k1, 2.4) + over * 0.05, x = mix(P ? 0.125 : 0.215, P ? 0.080 : 0.125, e), y = mix(-0.095, -0.220, e), z = mix(P ? -0.33 : -0.245, -0.70, e), el = mix(0.015, 0.165, e), h = L * Math.cos(el), yaw = Math.asin(clamp(-x / h, -0.9, 0.9)), roll = mix(0.12, 1.25, sm(0.0, 0.6, e)); // knuckles turn over as the arm goes out
      out.p.set(x, y, z); return this.dir(out, Math.sin(yaw), Math.sin(el), -Math.cos(yaw), Math.sin(roll), -Math.cos(roll), 0);
    }
    const [a, b] = PUNCH[P], e = 1 - Math.pow(1 - k1, 2.2); blend(a, b, e, out); return out;
  }
  private dir(o: Pose, x: number, y: number, z: number, ex: number, ey: number, ez: number) { aimX(new THREE.Vector3(x, y, z), new THREE.Vector3(ex, ey, ez), o.q); return o; }

  /** Where the blade belongs right now, before the pose we're leaving is added. */
  private want(m: MeleeState, P: number, out: Pose): Pose {
    const own = this.owner, idle = pose(); blend(REST[own][P], RUN[P], this.run, idle); if (!this.knight && this.guard > 0) blend(idle, WARD[P], this.guard, idle);
    const k = m.swing; if (!k || (this.knight && k === 'bash')) { if (this.knight) { const e = k === 'bash' ? (m.phase < 2 ? 1 : 1 - sm(0.2, 1, m.k)) : 0; blend(idle, TUCK[P], Math.max(this.guard, e), idle); idle.p.z += 0.045 * e; idle.p.y -= 0.02 * e; } out.p.copy(idle.p); out.q.copy(idle.q); return out; }
    if (m.phase === 0) { // held back a touch further just before it goes
      this.blow(k, 0, P, out); const e = Math.sin(clamp((m.k - 0.5) * 2) * Math.PI) * 0.05; out.p.z += e * 0.35; out.p.y += e * 0.25; return out;
    }
    if (m.phase === 1) return this.blow(k, clamp(m.k), P, out);
    // recovery: the blow's own momentum runs out past the end, sinks, and the guard comes back up
    const S = SWINGS[k], a = 0.24, over = a * (1 - Math.exp(-(S.recover / S.release) * m.k / a)), w = sm(0.10, 1, m.k); this.blow(k, 1 + over, P, out); const dip = Math.sin(Math.PI * Math.pow(w, 0.8)); blend(out, idle, w, out); out.p.y -= dip * (k === 'over' ? 0.02 : 0.055); return out;
  }
  private wantShield(m: MeleeState, P: number, out: Pose): Pose {
    blend(SH.rest[P], SH.run[P], this.run, out); let open = 0; const k = m.swing;
    if (k && k !== 'bash') { const e = m.phase === 0 ? sm(0, 0.8, m.k) : m.phase === 1 ? 1 : 1 - sm(0.2, 1, m.k); open = e * (k === 'over' || k === 'stab' ? 0.45 : 1); } // out of the sword's way, a counterweight to the cut
    blend(out, k === 'slashR' ? SH.drop[P] : SH.open[P], open, out); blend(out, SH.guard[P], this.guard, out); blend(out, SH.broken[P], this.brk, out);
    if (k === 'bash') { const c = SH.cock[P], h = SH.punch[P]; if (m.phase === 0) blend(out, c, sm(0, 0.95, m.k), out); else if (m.phase === 1) blend(c, h, 1 - Math.pow(1 - m.k, 2.3), out); else { const o = pose(); blend(h, out, sm(0.12, 1, m.k), o); out.p.copy(o.p); out.q.copy(o.q); } }
    return out;
  }
  /** Two-bone arm from the wrist back to a shoulder that leans after it; the elbow prefers hanging out and down, and the line the hand wants. */
  private arm(w: V, hand: Q, mir: number, sx: number, b: [number, number, number]) {
    const S = new THREE.Vector3(sx * mir, mir > 0 ? -0.235 : -0.30, 0.10), d = new THREE.Vector3().subVectors(S, w); let L = d.length(); const max = (ARM.fore + ARM.upper) * 0.985; if (L > max) { S.addScaledVector(d, -(L - max) / L); d.subVectors(S, w); L = max; } d.multiplyScalar(1 / L);
    const out = vec(ARM.out); out.z *= mir; out.applyQuaternion(hand); const x = (L * L + ARM.fore ** 2 - ARM.upper ** 2) / (2 * L), h = Math.sqrt(Math.max(0, ARM.fore ** 2 - x * x)), pole = new THREE.Vector3(0.62 * mir, -0.78, 0.05).multiplyScalar(mir > 0 ? 0.8 : 1.9).add(out); pole.addScaledVector(d, -pole.dot(d)).normalize();
    this.elbow.copy(w).addScaledVector(d, x).addScaledVector(pole, h); const back = new THREE.Vector3(0, 0, mir).applyQuaternion(hand), dir = new THREE.Vector3().subVectors(this.elbow, w);
    aimZ(dir, back, this.qF); aimZ(out, back, QB); const bend = this.qF.angleTo(QB); QB.slerp(this.qF, 1 - Math.min(0.5, 0.09 / Math.max(bend, 1e-3))); const one = new THREE.Vector3(1, 1, 1); // the cuff rides on the forearm, giving only a little
    this.bones[b[0]].matrixWorld.compose(w, QB, one); this.bones[b[1]].matrixWorld.compose(w, this.qF, one); QB.setFromUnitVectors(dir.normalize(), C.subVectors(S, this.elbow).normalize()).multiply(this.qF); /* bends at the elbow without wringing the sleeve */ this.bones[b[2]].matrixWorld.compose(this.elbow, QB, one);
  }

  update(dt: number, m: MeleeState, e: Env): void {
    dt = clamp(dt, 0, 0.1); this.t += dt; const P = e.portrait ? 1 : 0, ap = (r: number) => 1 - Math.exp(-r * dt), k = m.swing;
    // slow states: sprint and walk weigh in and out, the guard comes up fast and heavy
    this.run += ((!k && m.block < 0.05 ? clamp(+e.sprint) : 0) - this.run) * ap(9); this.walk += (clamp(e.v / 4.5) - this.walk) * ap(8); this.lift += clamp(m.block - this.lift, -dt / 0.24, dt / 0.17); this.guard = sm(0, 1, this.lift); const broken = this.knight && m.shield >= 0 && m.shield < 0.06 ? 1 : 0; this.brk += (broken - this.brk) * ap(broken ? 9 : 5); this.guard *= 1 - this.brk * 0.75;
    this.jolt += (knock(m.jolt) - this.jolt) * ap(70); this.parry += (knock(m.parry, 0.16) - this.parry) * ap(70);
    // the poses, and the offset from whatever we were doing before
    const key = k ? k + m.phase : '', turn = key !== this.key || (!!k && m.k < this.lastK - 0.02), S = k ? SWINGS[k] : null, was = this.key; this.want(m, P, this.sword); if (this.knight) this.wantShield(m, P, this.board);
    if (turn) {
      const smooth = !!k && was === k + (m.phase - 1); // the next phase of the same blow simply runs on
      const T = !k ? 0.30 : m.phase === 0 ? S!.windup * 0.99 : m.phase === 1 ? 0.07 : 0.14, push = !k || m.phase === 0 ? 0.8 : 0; if (!smooth || m.phase !== 1) { const far = this.cs.way(this.sword, this.len.tip) / 9.5; /* a punch is quicker than the way back from a cut: the arm takes the time it needs */ if (k !== 'bash') this.cs.start(this.sword, T, smooth ? 0 : push, this.len.tip); else if (!smooth) this.cs.start(this.sword, Math.max(T, far), push, this.len.tip); if (this.knight) this.cb.start(this.board, k ? Math.min(T, 0.2) : 0.26, smooth ? 0 : push * 0.6); } this.k0 = k ? m.k : 0;
    }
    this.key = key; this.lastK = k ? m.k : 0;
    const sw = this.sword, bd = this.board; this.cs.apply(sw, dt, k && m.phase === 0 && k !== 'bash' ? (m.k - this.k0) / Math.max(0.05, 0.99 - this.k0) : -1); if (this.knight) this.cb.apply(bd, dt);
    // life on top: breathing, steps, running arms, blows caught on the guard
    const t = this.t, still = 1 - (k && m.phase === 1 ? 1 : k ? 0.6 : 0), br = Math.sin(t * 1.7), b2 = Math.sin(t * 1.13 + 1), wk = this.walk * still * (1 - 0.5 * this.guard), s = Math.sin(e.bob), c = Math.cos(e.bob), up = Math.abs(s), rn = this.run, jl = this.jolt, pr = this.parry, nar = P ? 0.55 : 1;
    const vp = pose(), wob = (o: Pose, x: number, y: number, z: number, rx: number, ry: number, rz: number) => { o.p.x += x; o.p.y += y; o.p.z += z; o.q.premultiply(QA.setFromEuler(EU.set(rx, ry, rz))); };
    vp.p.copy(sw.p); vp.q.copy(sw.q); const g = this.guard * (this.knight ? 0 : 1);
    wob(vp, (c * 0.010 * wk + c * 0.030 * rn) * nar + b2 * 0.0015 * still, br * 0.0035 * still - up * 0.012 * wk - (up * 0.022 + s * 0.018) * rn, (s * 0.008 * wk + s * 0.055 * rn) * nar + (jl * 0.075 - pr * 0.13) * g, br * 0.010 * still + s * 0.018 * wk + s * 0.16 * rn + jl * 0.16 * g - pr * 0.10 * g, c * 0.014 * wk + b2 * 0.008 * still + c * 0.05 * rn, c * 0.022 * wk + b2 * 0.010 * still + (jl * 0.10 + pr * 0.16) * g);
    if (this.knight) wob(vp, 0, -0.02 * jl, 0.03 * jl - 0.035 * pr, 0.05 * jl - 0.12 * pr, 0, 0.06 * pr);
    const hand = this.bones[BONE.hand].matrixWorld.compose(vp.p, vp.q, A.set(1, 1, 1)); this.tip.position.set(0, this.len.tip, 0).applyMatrix4(hand); this.base.position.set(0, this.len.base, 0).applyMatrix4(hand); this.tip.quaternion.copy(vp.q); this.base.quaternion.copy(vp.q);
    this.arm(this.wrist.set(...ARM.wrist).applyMatrix4(hand), vp.q, 1, P ? 0.16 : 0.20, [BONE.cuff, BONE.fore, BONE.upper]); this.glove(this.fist, hand, 0);
    if (this.knight) {
      const o = pose(); o.p.copy(bd.p); o.q.copy(bd.q); const G = this.guard, sag = this.brk;
      wob(o, (-c * 0.008 * wk - c * 0.02 * rn) * nar, br * 0.004 * still * (1 - G * 0.5) - (1 - up) * 0.012 * wk - (1 - up) * 0.02 * rn - jl * 0.022, jl * 0.105 - pr * 0.16 * G - s * 0.05 * rn, br * 0.008 + jl * 0.17 - pr * 0.10 * G, -c * 0.015 * wk + jl * 0.10, -c * 0.014 * wk + b2 * 0.006 + jl * 0.045 + sag * 0.05 * Math.sin(t * 2.3) + pr * 0.05);
      const lm = this.bones[BONE.left].matrixWorld.compose(o.p, o.q, A.set(1, 1, 1)), el = this.elbow.set(...SHIELD.elbow).applyMatrix4(lm), sh = B.set(P ? -0.18 : -0.24, -0.27, 0.14).sub(el).clone(); aimZ(sh, new THREE.Vector3(-1, 0.3, 0), QB); this.bones[BONE.upperL].matrixWorld.compose(el, QB, A.set(1, 1, 1));
      this.look.uDmg.value = m.shield < 0 ? 0 : clamp(1 - m.shield); for (const i of [BONE.cuffL, BONE.foreL]) this.bones[i].matrixWorld.identity();
    } else this.second(m, P, hand, dt);
    // a parry's gleam runs up the steel; no environment light at low quality: a made-up sky instead
    this.look.uGlint.value.set(m.parry > 0 ? sm(1, 0.92, m.parry) * sm(0, 0.35, m.parry) * 1.25 : 0, mix(this.knight ? -0.30 : 0.05, this.knight ? 1.0 : 0.85, clamp((1 - m.parry) * 1.5))); this.look.uFake.value = matQuality() <= 0 ? 1 : 0;
  }
  /** The soldier's left hand: braced flat behind the blade in a guard, on the pommel of an overhead blow, otherwise out of sight. */
  private second(m: MeleeState, P: number, hand: THREE.Matrix4, dt: number) {
    const k = m.swing, ov = k === 'over' ? (m.phase === 0 ? 0.35 * sm(0.3, 1, m.k) : m.phase === 1 ? mix(0.35, 1, sm(0, 0.4, m.k)) /* the second hand joins on the way down: any earlier and its sleeve hides the target */ : 1 - sm(0.15, 0.7, m.k)) : 0; this.hold += (ov - this.hold) * (1 - Math.exp(-30 * dt)); this.brace += (sm(0.15, 0.9, this.guard) * (k ? 0 : 1) - this.brace) * (1 - Math.exp(-26 * dt));
    const o = this.hand2, a = AWAY[P]; o.p.copy(a.p); o.q.copy(a.q);
    if (this.brace > 0.001) { const w = pose(); w.p.set(-0.004, P ? 0.30 : 0.47, -0.004).applyMatrix4(hand); w.q.setFromRotationMatrix(hand).multiply(QB.setFromEuler(EU.set(Math.PI, 0, 0.22))); blend(o, w, this.brace, o); }
    if (this.hold > 0.001) { const w = pose(); QA.setFromRotationMatrix(hand); this.look.uCurl.value = sm(0.2, 0.95, this.hold); w.p.set(-0.002, -0.088, 0).applyMatrix4(hand); w.q.copy(QA).multiply(QB.setFromEuler(EU.set(0.06, 0.35, 0.05))); blend(o, w, this.hold, o); }
    const lm = this.bones[BONE.left].matrixWorld.compose(o.p, o.q, A.set(1, 1, 1)); this.arm(this.wrist.set(ARM.wrist[0], ARM.wrist[1], -ARM.wrist[2]).applyMatrix4(lm), o.q, -1, P ? 0.16 : 0.20, [BONE.cuffL, BONE.foreL, BONE.upperL]); this.glove(this.off, lm, this.look.uCurl.value);
  }
  /** The jointed hand goes where the fist is; `shut`: how far the left one is closed. */
  private glove(h: Hand | null, at: THREE.Matrix4, shut: number) {
    if (!h) return; const g = h.group.parent!; g.matrix.copy(at); g.matrixWorldNeedsUpdate = true; M4.copy(at).invert(); A.copy(this.elbow).applyMatrix4(M4); const e: V3 = [A.x, A.y, A.z];
    if (h.side === 'R') { const p = h.pose; p.e = e; h.set(p); } else { const c = mirrored('sword.grip'); h.set({ ...relaxed(c), e }, { ...c, e }, shut); }
  }
  dispose(): void { this.group.traverse((o) => { const m = o as THREE.SkinnedMesh; if (m.isSkinnedMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); this.skeleton.dispose(); this.group.removeFromParent(); }
}
const EU = new THREE.Euler();
