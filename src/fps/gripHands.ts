// The hands on the guns: which gloves, where they lie, and what they do when the trigger is pulled and the magazine is changed. The timing of a
// reload is the one viewmodelAnim.ts has always had (magazine out at 0.3, in at 0.58, bolt at 0.76): here the left hand does those things.
import * as THREE from 'three';
import { Hand, HandMats, handsReady, type HandLook, type HandPose, type V3 } from './fpHands';
import { POSES } from './handPoses';
import { reloadPose, type VmPose } from './viewmodelAnim';

const clamp = (v: number) => Math.max(0, Math.min(1, v)), ramp = (p: number, a: number, b: number) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };
const mixV = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const moved = (h: HandPose, d: V3, elbow = 0.7): HandPose => ({ ...h, p: [h.p[0] + d[0], h.p[1] + d[1], h.p[2] + d[2]], e: [h.e[0] + d[0] * elbow, h.e[1] + d[1] * elbow, h.e[2] + d[2] * elbow] });

/** A fitted hand, ready to go into a weapon's group. */
export const gripHand = (name: string, side: 'R' | 'L', m: HandMats): Hand | null => (handsReady() && POSES[name] ? new Hand(side, POSES[name], m) : null);

/** A gun with its hands on: what Possess moves every frame. */
export class GunHands {
  readonly right: Hand | null; readonly left: Hand | null; private squeeze = 0; private home: V3 = [0, 0, 0];
  constructor(readonly gun: string, look: HandLook, into: THREE.Object3D, private mag: THREE.Object3D | null = null) {
    const m = new HandMats(look); this.right = gripHand(gun + '.grip', 'R', m); this.left = gripHand(gun + '.fore', 'L', m); for (const h of [this.right, this.left]) if (h) into.add(h.group); if (mag) this.home = mag.position.toArray() as V3;
  }
  /** `kick` 0..1: just fired; `p`: progress of the reload (0 = none). */
  update(dt: number, kick: number, p: number) {
    this.squeeze += (Math.min(1, kick * 1.6) - this.squeeze) * (1 - Math.exp(-(kick > this.squeeze ? 60 : 16) * dt)); const g = POSES[this.gun + '.grip'], f = POSES[this.gun + '.fore'], m = POSES[this.gun + '.mag'];
    if (g) this.right?.set(g, null, 0, this.squeeze); if (!f || !this.left) return;
    if (!m || !this.mag || p <= 0 || p >= 1) { this.left.set(f); if (this.mag) { this.mag.position.set(...this.home); } return; }
    const r = reloadPath(this.gun, p)!; this.left.set(r.hand); this.mag.position.set(this.home[0] + r.mag[0], this.home[1] + r.mag[1], this.home[2] + r.mag[2]);
  }
}
const lerpPose = (a: HandPose, b: HandPose, t: number): HandPose => { const q = new THREE.Quaternion(...a.q).slerp(new THREE.Quaternion(...b.q), t); return { p: mixV(a.p, b.p, t), q: [q.x, q.y, q.z, q.w], a: a.a.map((v, i) => v + (b.a[i] - v) * t), e: mixV(a.e, b.e, t) }; };
/** the flat of the hand on the bolt catch, left side of the receiver */
const slapPose = (m: HandPose, hit: number): HandPose => { const h = moved(m, [-0.034 + 0.016 * hit, 0.098, 0.022]); h.a = m.a.map((v, i) => (i < 5 ? v * 0.3 : (i - 5) % 4 === 0 ? v : v * 0.35)); return h; };
/** The left hand and the magazine (how far it is from its well) at `p` of a reload: down and out, away, the next one up into the well, a slap on the bolt catch, back to the fore-end. */
export function reloadPath(gun: string, p: number): { hand: HandPose; mag: V3 } | null {
  const f = POSES[gun + '.fore'], m = POSES[gun + '.mag']; if (!f || !m) return null;
  const out = ramp(p, 0.24, 0.37) * (1 - ramp(p, 0.43, 0.575)), mag: V3 = [-0.05 * out * out, -0.25 * out, 0.05 * out * out], hit = ramp(p, 0.70, 0.75) * (1 - ramp(p, 0.76, 0.82)), palm = slapPose(m, hit); let hand: HandPose;
  if (p < 0.24) { const on = ramp(p, 0.05, 0.2), arc = Math.sin(on * Math.PI); hand = moved(lerpPose(f, m, on), [-0.045 * arc, -0.03 * arc, 0]); }
  else if (p < 0.6) hand = moved(m, mag);
  else if (p < 0.8) { const t = ramp(p, 0.6, 0.69); hand = moved(lerpPose(m, palm, t), [-0.02 * Math.sin(t * Math.PI), 0, 0]); }
  else { const t = ramp(p, 0.8, 0.95), arc = Math.sin(t * Math.PI); hand = moved(lerpPose(palm, f, t), [-0.04 * arc, -0.015 * arc, 0]); }
  return { hand, mag };
}

/** The gun during a magazine change when there are hands to see at work: it comes up and leans over, so that you look down on the magazine well. */
export function handReloadPose(p: number, out: VmPose): VmPose {
  reloadPose(p, out); if (!(p > 0 && p < 1)) return out; const k = ramp(p, 0, 0.16) * (1 - ramp(p, 0.82, 1)), jerk = out.z - 0.02 * k;
  const j = Math.sin(clamp((p - 0.24) / 0.1) * Math.PI) * 0.012, in1 = Math.sin(clamp((p - 0.545) / 0.09) * Math.PI) * 0.02; // tugged down as it leaves, pushed up as the next one seats
  out.rx = 0.36 * k + in1 * 1.6 - j; out.ry = 0.30 * k; out.rz = -0.62 * k + in1 * 0.8; out.x = -0.085 * k; out.y = 0.052 * k - j + in1; out.z = -0.09 * k + jerk; return out;
}

/** A right hand's pose as the left hand's, in a frame mirrored front to back (the sword's off hand). */
export function mirrored(name: string): HandPose { const h = POSES[name], q = new THREE.Quaternion(...h.q), m = new THREE.Matrix4().makeRotationFromQuaternion(q), z = new THREE.Matrix4().makeScale(1, 1, -1), x = new THREE.Matrix4().makeScale(-1, 1, 1); q.setFromRotationMatrix(z.multiply(m).multiply(x)); return { p: [h.p[0], h.p[1], -h.p[2]], q: [q.x, q.y, q.z, q.w], a: [...h.a], e: [h.e[0], h.e[1], -h.e[2]] }; }
/** The same hand laid flat, fingers together. */
export const relaxed = (h: HandPose): HandPose => ({ ...h, a: h.a.map((v, i) => (i < 5 ? [0.1, 0.25, 0, 0.1, 0.1][i] : [0, 0.12, 0.16, 0.12][(i - 5) % 4])) });
/** Is there a fitted hold for this gun? (the others keep the hands made of code) */
export const fitted = (gun: string) => handsReady() && !!POSES[gun + '.grip'];
/** Moves a hand between two named holds. */
export const between = (h: Hand | null, a: string, b: string, t: number) => { if (h) h.set(POSES[a], POSES[b], t); };
