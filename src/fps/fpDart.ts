// t254: the Monkey Soldiers' darts as you throw them: the next one held by its shaft beside your eye, the spare ones in the other fist.
// Same kit as the bow (fpOld.ts). The dart points along -Z, top +Y, metres.
import * as THREE from 'three';
import { Kit, wrapHand, type FpGun, type Mat, type V3 } from './fpGuns';
import { ease } from './weaponFeel';
import type { ArmIn, OldArm } from './fpOld';

type Over = Partial<Record<Mat, THREE.MeshStandardMaterialParameters>>;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ramp = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));
/** Slinger: wood and red feathers; Ranger: a razor head and blue feathers; Commando: a round bomb behind the point, its fuse lit. */
const LOOKS: { shaft: number; feather: number; head: 'point' | 'razor' | 'bomb'; sleeve: number }[] = [
  { shaft: 0xb08550, feather: 0xc23a2c, head: 'point', sleeve: 0x55613a },
  { shaft: 0x6f5436, feather: 0x2f6fae, head: 'razor', sleeve: 0x46563a },
  { shaft: 0x4a4038, feather: 0xe0a52c, head: 'bomb', sleeve: 0x33402f },
];
const FUR = 0x8f5f38, LEN = 0.30;

/** One dart, point first: its grip is the origin. */
function dart(k: Kit, tier: number, at: V3 = [0, 0, 0], tilt = 0) {
  const L = LOOKS[tier], M = new THREE.Matrix4().makeRotationX(tilt).setPosition(...at), add = (m: Mat, g: THREE.BufferGeometry, wear = 1, shade = 1) => k.add(m, g.applyMatrix4(M), wear, shade);
  add('wood', new THREE.CylinderGeometry(0.0052, 0.0064, LEN * 0.72, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.01), 1);
  add('brass', new THREE.CylinderGeometry(0.0078, 0.0088, 0.055, 10).rotateX(-Math.PI / 2).translate(0, 0, -0.085), 1); for (const z of [-0.068, -0.085, -0.102]) add('brass', new THREE.TorusGeometry(0.0084, 0.0011, 5, 12).translate(0, 0, z), 1, 1.2);
  if (L.head === 'razor') for (let i = 0; i < 3; i++) add('bright', new THREE.ConeGeometry(0.019, 0.085, 4).scale(1, 1, 0.09).rotateX(-Math.PI / 2).rotateZ((i * Math.PI) / 3).translate(0, 0, -0.155), 1);
  else add('bright', new THREE.ConeGeometry(0.0068, 0.085, 8).rotateX(-Math.PI / 2).translate(0, 0, L.head === 'bomb' ? -0.185 : -0.155), 1);
  if (L.head === 'bomb') { add('dark', new THREE.SphereGeometry(0.031, 16, 12).translate(0, 0, -0.128), 1); add('brass', new THREE.TorusGeometry(0.0312, 0.0028, 6, 20).translate(0, 0, -0.128), 1); add('tan', new THREE.CylinderGeometry(0.003, 0.003, 0.03, 6).rotateX(0.5).translate(0, 0.041, -0.118), 1); add('glow', new THREE.SphereGeometry(0.0055, 8, 6).translate(0, 0.055, -0.111), 1); }
  for (let i = 0; i < 4; i++) { const F: V3[] = [[0, 0.004, 0.035], [0, 0.026, 0.062], [0, 0.027, 0.108], [0, 0.004, 0.094]], P: number[] = []; for (const f of [[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]]) for (const j of f) P.push(...F[j]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); add('pad', g.rotateZ((i * Math.PI) / 2 + Math.PI / 4), 1, i % 2 ? 0.86 : 1); }
}

export class FpDart implements OldArm {
  readonly arm = 'dart'; readonly fg: FpGun; readonly draw = 0; get busy() { return this.t < 1 ? 1 : 0; }
  private body = new THREE.Group(); private hand = new THREE.Group(); private held: THREE.Group; private left: THREE.Group; private t = 1; private clock = 0; private flick = 1;
  constructor(tier: number) {
    const T = clamp(tier, 0, 2), L = LOOKS[T], over: Over = { wood: { color: L.shaft, roughness: 0.6, map: null }, glove: { color: FUR, roughness: 0.95 }, pad: { color: L.feather, roughness: 0.8 }, brass: { color: 0xb08a46, roughness: 0.35 }, tan: { color: 0xd8c7a0 } };
    const d = new Kit(); dart(d, T); this.held = d.build(L.sleeve, T === 2 ? 0xffb040 : 0xffffff, 0, over);
    // thumb and fingers pinch the shaft; the arm comes up from below right
    const h = new Kit(); wrapHand(h, { plain: true, at: [0, -0.004, 0.004], axis: [0, 0.25, 1], from: [1, -0.1, 0], r: 0.0075, sweep: 2.4, gap: 0.0185, flip: 1, wrist: [0.045, -0.055, 0.055], elbow: [0.17, -0.34, 0.25], thumb: [-1.4, -2.3] });
    this.hand.add(this.held, h.build(L.sleeve, 0xffffff, 0, over)); this.body.add(this.hand);
    const s = new Kit(); for (const [x, y, r] of [[-0.012, 0.004, 0.10], [0.011, 0.007, 0.02], [0, -0.012, -0.06]]) dart(s, T, [x, y, 0.01], r);
    wrapHand(s, { plain: true, at: [0, 0, 0.0], axis: [0, 0.1, 1], from: [-1, 0, 0], r: 0.019, sweep: 2.6, flip: -1, wrist: [-0.03, -0.06, 0.06], elbow: [-0.13, -0.33, 0.27], thumb: [-2.0, -3.0] });
    this.left = s.build(L.sleeve, T === 2 ? 0xffb040 : 0xffffff, 0, over); this.body.add(this.left);
    const group = new THREE.Group(); group.name = 'fpold_dart'; group.add(this.body);
    this.fg = { group, muzzle: new THREE.Vector3(0, 0.03, -0.3), sight: 0, base: [0.15, -0.115, -0.44], phoneBase: [0.1, -0.15, -0.55], aim: [0.09, -0.1, -0.5] };
    this.pose(1);
  }
  shot() { this.t = 0; this.flick = 0; }
  thrust() { /* nothing to stab with */ }
  update(dt: number, o: ArmIn) {
    this.clock += dt; this.t = Math.min(1, this.t + dt * o.pace); this.flick = Math.min(1, this.flick + dt / 0.16); if (o.sim && (o.sim.load < 1 || this.t > 0.6)) this.t = o.sim.load;
    this.pose(this.t); const sp = o.sprint; this.body.position.set(-0.03 * sp, Math.sin(this.clock * 1.7) * 0.0025 - 0.07 * sp, 0.03 * sp); this.body.rotation.set(-0.3 * sp, 0.1 * sp, 0);
  }
  /** t = 0 as it leaves the hand .. 1 with the next one ready. */
  private pose(t: number) {
    const H = this.hand, L = this.left, out = t < 1 ? 1 - ramp(t, 0.12, 0.42) : 0, get = t < 1 ? Math.sin(clamp((t - 0.2) / 0.62) * Math.PI) : 0, push = Math.sin(Math.min(1, this.flick) * Math.PI) * 0.5 + (t < 1 ? out * 0.5 : 0);
    // the arm whips forward past the eye, then the hand crosses to the other fist for the next dart
    H.position.set(mix(0, -0.13, get), mix(0.03, -0.09, get) - 0.03 * out, mix(0, -0.02, get) - 0.15 * push); H.rotation.set(0.10 - 0.34 * push - 0.2 * get, 0.10 + 0.35 * get, -0.08);
    L.position.set(mix(-0.33, -0.27, get), mix(-0.085, -0.075, get), 0.0); L.rotation.set(0.22, -0.22, 0.1 + 0.15 * get);
    this.held.visible = t >= 0.5;
  }
  state() { return { arm: 'dart', ready: +this.t.toFixed(2), dart: this.held.visible, hand: this.hand.position.toArray().map((v) => +v.toFixed(3)) }; }
}
