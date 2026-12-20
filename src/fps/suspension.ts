// t147: vehicle suspension in first person. Cosmetic and local, like the debris: the 2D sim still owns where every vehicle is
// and which way it faces, and co-op never sees any of this. Each wheel (or track road wheel) casts a Jolt ray down onto the
// real world colliders (deck paving, ramps, curbs, stairs) and a spring-damper per axis (heave, pitch, roll) carries the body
// over them: it pitches up the main ramp, leans across a camber, squats when it pulls away, dives when it brakes and leans
// out of a turn. Where Jolt isn't loaded (phones, low quality, ?phys=0) the rays fall back to the terrain height function.
import type * as THREE from 'three';

export interface SuspSpec {
  /** Wheel contact points in body space, metres: x forward, z to the side (+z = the driver's right). */
  wheels: [number, number][];
  /** Spring stiffness (1/s²) and damping (1/s) per axis; tracked vehicles are stiffer and better damped. */
  k: number; c: number;
  /** Pitch per m/s² of acceleration and roll per m/s² of sideways (centripetal) acceleration, radians. */
  squat: number; lean: number;
  /** Largest pitch / roll the body takes, radians. */
  max: number;
}
const box = (fx: number, rx: number, hw: number): [number, number][] => [[fx, hw], [fx, -hw], [rx, hw], [rx, -hw]];
const track = (fx: number, rx: number, hw: number, n: number): [number, number][] => {
  const out: [number, number][] = [];
  for (let i = 0; i < n; i++) { const x = fx + (rx - fx) * (i / (n - 1)); out.push([x, hw], [x, -hw]); }
  return out;
};
export const SUSP: Record<string, SuspSpec> = {
  // Raider buggy: soft long-travel springs, light body
  warthog: { wheels: box(1.45, -1.45, 1.0), k: 55, c: 8, squat: 0.01, lean: 0.008, max: 0.32 },
  // Bulwark Scorpion: five road wheels per track, stiff, heavy
  scorpion: { wheels: track(2.3, -2.3, 1.55, 5), k: 85, c: 15, squat: 0.005, lean: 0.004, max: 0.28 },
};
export const suspSpec = (id: string): SuspSpec => SUSP[id] ?? SUSP.warthog;

/** Ground height (m) under a world point (m), given a nearby reference height to search around. */
export type GroundFn = (x: number, z: number, near: number) => number;

export interface Rig {
  y: number; vy: number; pitch: number; vp: number; roll: number; vr: number;
  /** Last sampled pose, for speed / turn rate. */
  px: number; pz: number; ang: number; speed: number; init: boolean;
  /** Smoothed forward / sideways acceleration (m/s²) and whether a speed has been measured yet. */
  acc: number; lat: number; warm: boolean;
  /** Ground heights at each wheel last frame (tests / debug). */
  hits: number[];
}
export const newRig = (): Rig => ({ y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, px: 0, pz: 0, ang: 0, speed: 0, init: false, acc: 0, lat: 0, warm: false, hits: [] });

/** Step one rig. x/z in metres, `ang` = body heading (rad; body forward = (cos ang, sin ang) in x/z), `base` = terrain height
 *  at the centre (the reference the rays search around). Returns the rig (y = body ride height, pitch/roll in radians). */
export function stepRig(r: Rig, s: SuspSpec, x: number, z: number, ang: number, base: number, dt: number, ground: GroundFn): Rig {
  const ca = Math.cos(ang), sa = Math.sin(ang);
  // sample every wheel; fit heave / pitch / roll by least squares over the contact points
  let sh = 0, sxh = 0, szh = 0, sxx = 0, szz = 0; r.hits.length = 0;
  for (const [wx, wz] of s.wheels) {
    // body +z (driver's right) = (-sin, cos) in world x/z
    const h = ground(x + ca * wx - sa * wz, z + sa * wx + ca * wz, base);
    r.hits.push(h); sh += h; sxh += wx * h; szh += wz * h; sxx += wx * wx; szz += wz * wz;
  }
  const n = s.wheels.length, hy = sh / n;
  let tp = Math.atan(sxx ? (sxh - (sh / n) * s.wheels.reduce((a, w) => a + w[0], 0)) / sxx : 0);
  let tr = -Math.atan(szz ? (szh - (sh / n) * s.wheels.reduce((a, w) => a + w[1], 0)) / szz : 0);
  if (!r.init || dt <= 0) { Object.assign(r, { y: hy, vy: 0, pitch: tp, vp: 0, roll: tr, vr: 0, px: x, pz: z, ang, speed: 0, acc: 0, lat: 0, warm: false, init: true }); return r; }
  const h = Math.min(dt, 1 / 20);
  // driving loads (capped at ~1.2 g, so a sim unit stopping dead doesn't slam the nose down): squat / dive from forward acceleration, lean out of a turn from sideways acceleration. Both are smoothed
  // over ~0.1 s (positions come from the 2D sim in steps); the first measured speed only primes the estimate.
  const speed = ((x - r.px) * ca + (z - r.pz) * sa) / h;
  const yawRate = Math.atan2(Math.sin(ang - r.ang), Math.cos(ang - r.ang)) / h;
  const aRaw = r.warm ? Math.max(-12, Math.min(12, (speed - r.speed) / h)) : 0, lRaw = Math.max(-12, Math.min(12, speed * yawRate));
  const sm = Math.min(1, h * 10); r.acc += (aRaw - r.acc) * sm; r.lat += (lRaw - r.lat) * sm;
  r.speed = speed; r.warm = true; r.px = x; r.pz = z; r.ang = ang;
  tp += r.acc * s.squat; tr -= r.lat * s.lean;
  tp = Math.max(-s.max, Math.min(s.max, tp)); tr = Math.max(-s.max, Math.min(s.max, tr));
  // springs, semi-implicit Euler in a few small steps so stiff tracks stay stable at low frame rates
  const k = s.k, c = s.c, sub = Math.max(1, Math.ceil(h / (1 / 120))), d = h / sub;
  for (let i = 0; i < sub; i++) {
    r.vy += (k * (hy - r.y) - c * r.vy) * d; r.y += r.vy * d;
    r.vp += (k * (tp - r.pitch) - c * r.vp) * d; r.pitch += r.vp * d;
    r.vr += (k * (tr - r.roll) - c * r.vr) * d; r.roll += r.vr * d;
  }
  // never sink into the ground; never hang more than a hand's width above it
  r.y = Math.max(hy - 0.12, Math.min(hy + 0.25, r.y));
  return r;
}

/** Pose a vehicle group from its rig: position at the ride height, heading then pitch (about body z) then roll (body x). */
export function poseRig(o: THREE.Object3D, r: Rig, x: number, z: number, ang: number) {
  o.position.set(x, r.y, z); o.rotation.order = 'YZX'; o.rotation.set(r.roll, -ang, r.pitch);
}
