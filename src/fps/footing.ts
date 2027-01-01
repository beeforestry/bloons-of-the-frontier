// t284 standing on the real ground: how steep it is under every body near you. Beasts lean with it as a whole (`tilt`); whoever walks on two
// legs stays upright and gets the slope into the leg solver instead (aStep.zw in trooper3d.ts), so each boot lands on the hill under it.
import * as THREE from 'three';

export const FOOT = { /** metres from the eye */ far: 45, farPhone: 24, /** steepest lean (rise per metre): about 35 degrees */ max: 0.7, /** how fast a body settles, per second */ rate: 9 };
export interface Slope { /** rise per metre along world x and z */ x: number; z: number }
interface Seen extends Slope { at: THREE.Vector2; r: number; tx: number; tz: number }

/** Rise per metre at a point from four heights `r` metres out. A side that jumps (a wall, a ledge, a moat) doesn't count. */
export function slopeAt(h: (x: number, z: number) => number, x: number, z: number, r: number): Slope {
  const h0 = h(x, z), one = (a: number, b: number) => { const p = (a - h0) / r, q = (h0 - b) / r, ok = (v: number) => Math.abs(v) < 1.3; const s = ok(p) && ok(q) ? (p + q) / 2 : ok(p) ? p / 2 : ok(q) ? q / 2 : 0; return Math.min(FOOT.max, Math.max(-FOOT.max, s)); };
  return { x: one(h(x + r, z), h(x - r, z)), z: one(h(x, z + r), h(x, z - r)) };
}

const FLAT: Slope = { x: 0, z: 0 }, UP = new THREE.Vector3(0, 1, 0), N = new THREE.Vector3(), Q = new THREE.Quaternion();
export class Footing {
  private seen = new WeakMap<object, Seen>(); stats = { asked: 0, measured: 0 };
  /** `h` takes metres. */
  constructor(private h: (x: number, z: number) => number, private far: number) {}
  /** The smoothed slope under `who`, who reaches `r` metres around x, z. */
  of(who: object, x: number, z: number, r: number, eye: THREE.Vector3, dt: number): Slope {
    if ((x - eye.x) ** 2 + (z - eye.z) ** 2 > this.far ** 2) return FLAT; this.stats.asked++;
    let s = this.seen.get(who); const first = !s; if (!s) this.seen.set(who, s = { x: 0, z: 0, tx: 0, tz: 0, r: 0, at: new THREE.Vector2(1e9, 0) });
    if ((s.at.x - x) ** 2 + (s.at.y - z) ** 2 > (r * 0.15) ** 2 || s.r !== r) { const n = slopeAt(this.h, x, z, r); s.tx = n.x; s.tz = n.z; s.at.set(x, z); s.r = r; this.stats.measured++; } // (only after a move)
    const k = first ? 1 : Math.min(1, dt * FOOT.rate); s.x += (s.tx - s.x) * k; s.z += (s.tz - s.z) * k; return s;
  }
}
/** Lean a posed body with the ground, by `share` of the slope. */
export function tilt(o: THREE.Object3D, s: Slope, share: number) {
  if (!s.x && !s.z) return; o.quaternion.premultiply(Q.setFromUnitVectors(UP, N.set(-s.x * share, 1, -s.z * share).normalize()));
}
/** The slope as a body sees it: along its own front (+x) and right (+z). */
export function ownSlope(s: Slope, m: THREE.Matrix4): [number, number] {
  const e = m.elements, a = Math.hypot(e[0], e[2]) || 1, b = Math.hypot(e[8], e[10]) || 1; return [(s.x * e[0] + s.z * e[2]) / a, (s.x * e[8] + s.z * e[10]) / b];
}
