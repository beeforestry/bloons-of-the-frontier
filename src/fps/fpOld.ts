// t221: the Rangers' bows and the musketeers' bayonet muskets as you hold them, modelled in code after each tier's own 2D art with the same
// kit as fpGuns.ts. They have moving parts: limbs that bend as the string comes back, an arrow that is fetched from the quiver, a cock that
// falls, a ramrod that goes down the barrel, a bayonet that is thrust. Barrel / arrow along -Z, top +Y, metres.
import * as THREE from 'three';
import { BOW, DART, MUSKET, STAB, drawn, type FpArm } from '../data/arms';
import { Kit, forearm, wrapHand, type FpGun, type Mat, type V2, type V3 } from './fpGuns';
import { ease, RUN_POSE } from './weaponFeel';
import { Hand, HandMats, chains, handsReady } from './fpHands';
import { between, gripHand } from './gripHands';
import { POSES } from './handPoses';

type Over = Partial<Record<Mat, THREE.MeshStandardMaterialParameters>>;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** Tint for the grey-brown wood texture so that its average comes out as this colour. */
const grain = (c: number) => { const k = new THREE.Color(c); return k.setRGB(k.r / 0.147, k.g / 0.122, k.b / 0.095, THREE.LinearSRGBColorSpace); };
/** 0..1 eased between a and b */
const ramp = (p: number, a: number, b: number) => ease(clamp((p - a) / (b - a)));
/** What the hands are asked to do this frame. */
export interface ArmIn { /** trigger held, and it can shoot right now */ pull: boolean; /** how fast this tier handles it */ pace: number; sprint: number; /** aiming, 0..1 */ aim: number; /** the sim's own clock, so a slow device's hands keep up: reload done 0..1, seconds of pulling */ sim?: { load: number; back: number } }

/** A weapon with moving parts. `fg` is what Possess mounts like any gun. */
export interface OldArm { readonly arm: FpArm; readonly fg: FpGun; /** where the flashlight is clamped on: a part that moves with the weapon, and the place on it (null = nothing in these hands could hold one) */ readonly torch: { on: THREE.Object3D; at: V3 } | null; shot(): void; thrust(): void; update(dt: number, o: ArmIn): void; /** string back 0..1 (crosshair) */ readonly draw: number; readonly busy: number; state(): Record<string, unknown> }
export const oldArm = (arm: FpArm, tier: number): OldArm => (arm === 'bow' ? new FpBow(tier) : arm === 'dart' ? new FpDart(tier) : new FpMusket(tier));

/** Tube with an oval section that follows points; same vertex count whatever the points, so two of them can be morphed. */
function sweep(at: (t: number) => { p: V3; w: number; h: number }, n: number, m = 8): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [], P: THREE.Vector3[] = [], S = Array.from({ length: n + 1 }, (_, i) => at(i / n)); for (const s of S) P.push(new THREE.Vector3(...s.p));
  const X = new THREE.Vector3(1, 0, 0), T = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i <= n; i++) { T.subVectors(P[Math.min(n, i + 1)], P[Math.max(0, i - 1)]).normalize(); N.crossVectors(T, X).normalize();
    for (let j = 0; j < m; j++) { const a = (j / m) * Math.PI * 2, c = Math.cos(a) * S[i].w, s = Math.sin(a) * S[i].h; pos.push(P[i].x + X.x * c + N.x * s, P[i].y + N.y * s, P[i].z + N.z * s); uv.push(P[i].y, (j / m) * 0.09); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = i * m + j, b = i * m + (j + 1) % m; idx.push(a, a + m, b, b, a + m, b + m); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** A leaf-shaped blade pointing along -Z: length, half width, thickness. */
function leaf(k: Kit, m: Mat, z: number, len: number, w: number, th: number, y = 0, wide = 0.28) {
  for (const r of [0, Math.PI / 2]) { const g = new THREE.BufferGeometry(), a = -z, v = [[0, 0, a], [w, 0, a + len * wide], [0, th, a + len * wide], [-w, 0, a + len * wide], [0, -th, a + len * wide], [0, 0, a + len]], F = [[0, 2, 1], [0, 3, 2], [0, 4, 3], [0, 1, 4], [5, 1, 2], [5, 2, 3], [5, 3, 4], [5, 4, 1]], P: number[] = [];
    for (const f of F) for (const i of f) P.push(v[i][0], v[i][1], -v[i][2]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add(m, g.rotateZ(r).translate(0, y, 0), 1); if (th < 0.002) break; }
}
const rod = (k: Kit, m: Mat, a: V3, b: V3, r: number, r1 = r, seg = 7, shade = 1) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(r1, r, L, seg).translate(0, L / 2, 0); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(...a); k.add(m, g, 1, shade); };

// ------------------------------------------------------------------ the bow
interface BowLook { /** leather of the jointed gloves: greyer than the sleeve, so it never reads as a bare hand */ gloves: number; wood: number; rough: number; len: number; recurve: number; trim: Mat; over: Over; sleeve: number; string: number; shaft: number; feather: Mat; head: 'broad' | 'bodkin' | 'leaf'; glow: number }
/** Rangers: a plain yew longbow; Wardens: dark recurve with horn tips and bodkin points; Elven Marksmen: gilded, leafed, with a string of light. */
const BOWS: BowLook[] = [
  { gloves: 0x4b4339, wood: 0x80522c, rough: 0.6, len: 0.66, recurve: 0.02, trim: 'pad', over: { pad: { color: 0x3a2415, roughness: 0.85 }, glove: { color: 0x5a3b22 }, tan: { color: 0xe9e3d2 } }, sleeve: 0x6a4a2e, string: 0xd9cfb4, shaft: 0xa8804e, feather: 'tan', head: 'broad', glow: 0 },
  { gloves: 0x3f3a33, wood: 0x452b1b, rough: 0.42, len: 0.64, recurve: 0.075, trim: 'tan', over: { tan: { color: 0xd8c7a0, roughness: 0.4 }, pad: { color: 0x6a4322, roughness: 0.8 }, glove: { color: 0x4a3524 } }, sleeve: 0x666a60, string: 0xe8e0cc, shaft: 0x6a4a2a, feather: 'dark', head: 'bodkin', glow: 0 },
  { gloves: 0x3d6a45, wood: 0x2f6e3c, rough: 0.35, len: 0.68, recurve: 0.095, trim: 'brass', over: { brass: { color: 0xd8b04a, roughness: 0.26 }, pad: { color: 0x1f4a2a, roughness: 0.6 }, glove: { color: 0x2f5a36, roughness: 0.6 }, tan: { color: 0x9fe08a } }, sleeve: 0x2c6238, string: 0xd8ffc0, shaft: 0xd8c48a, feather: 'tan', head: 'leaf', glow: 0xb8ff7a },
];
const NOCK0 = 0.165, PULL = 0.36, REST_Y = 0.046, REST_X = -0.021, ARROW = 0.72;

/** how far the bow leans to the right, and the same as a turn */ const CANT = -0.42, RESTING = new THREE.Euler(0, 0.03, CANT), /** how far the bow arm's elbow sinks at a run (m, as you see it) */ ELBOW_RUN = new THREE.Vector3(-0.05, -0.12, 0);
class FpBow implements OldArm {
  readonly arm = 'bow'; readonly fg: FpGun; draw = 0; get busy() { return this.t < 1 ? 1 : 0; }
  private body = new THREE.Group(); private hand: THREE.Group; private arrow: THREE.Group; private strings: THREE.Mesh[] = []; private morphs: THREE.Mesh[] = []; private L: BowLook;
  /** seconds pulled, progress of nocking the next arrow (1 = on the string), string vibration */ private pullT = 0; private t = 1; private ring = 0; private from = 0; private clock = 0;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private Y = new THREE.Vector3(0, 1, 0); private nockAt = new THREE.Vector3();
  readonly torch = { on: this.body as THREE.Object3D, at: [0.002, -0.096, -0.034] as V3 };
  /** the bow arm: its elbow stays down at your side while the bow swings low to run */ private left: Hand | null = null; private ran = false; private q = new THREE.Quaternion(); private e = new THREE.Euler();
  constructor(tier: number) {
    const L = (this.L = BOWS[clamp(tier, 0, 2)]), over: Over = { wood: { color: grain(L.wood), roughness: L.rough }, ...L.over };
    const make = (d: number) => { const k = new Kit(); this.limbs(k, d); return k.build(L.sleeve, L.glow || 0xffffff, 0, over); };
    const g0 = make(0), g1 = make(1);
    g0.children.forEach((c, i) => { const m = c as THREE.Mesh, to = (g1.children[i] as THREE.Mesh).geometry; m.geometry.morphAttributes.position = [to.attributes.position as THREE.BufferAttribute]; m.geometry.morphAttributes.normal = [to.attributes.normal as THREE.BufferAttribute]; m.updateMorphTargets(); m.frustumCulled = false; this.morphs.push(m); });
    this.body.add(g0);
    // riser: wrapped grip, arrow shelf; the bow hand
    const k = new Kit(); for (let i = 0; i < 11; i++) k.add('pad', new THREE.TorusGeometry(0.0165, 0.0052, 6, 14).rotateX(Math.PI / 2).translate(0, -0.05 + i * 0.0088, 0), 1, i % 2 ? 1 : 0.8);
    k.box(L.trim, 0.012, 0.006, 0.03, -0.017, REST_Y - 0.008, 0.002, { wear: 1.4 });
    if (tier >= 1) for (const s of [-1, 1]) k.add(L.trim, new THREE.TorusGeometry(0.0185, 0.0036, 6, 18).rotateX(Math.PI / 2).translate(0, s > 0 ? 0.062 : -0.066, 0));
    if (!handsReady()) wrapHand(k, { plain: true, at: [0, -0.006, 0.002], axis: [0, 1, 0.06], from: [-1, 0, 0.1], r: 0.0215, sweep: 2.5, flip: -1, wrist: [-0.016, -0.02, 0.085], elbow: [-0.21, -0.32, 0.5], thumb: [-2.1, -3.0] });
    this.body.add(k.build(L.sleeve, 0xffffff, 0, over));
    const own = handsReady() ? new HandMats({ glove: 'plain', tint: L.gloves, sleeve: L.sleeve }) : null; if (own) { this.left = gripHand('bow.grip', 'L', own)!; this.body.add(this.left.group); }
    // string: two straight runs from the tips to the fingers
    const sm = L.glow ? new THREE.MeshBasicMaterial({ color: L.string }) : new THREE.MeshStandardMaterial({ color: L.string, roughness: 0.8 });
    for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.0016, 0.0016, 1, 5).translate(0, 0.5, 0), sm); m.userData.lifted = true; m.frustumCulled = false; this.strings.push(m); this.body.add(m); }
    // arrow: its nock is the origin
    const q = new Kit(); rod(q, 'wood', [0, 0, 0.004], [0, 0, -ARROW], 0.0042, 0.0042, 8); rod(q, L.trim === 'pad' ? 'dark' : L.trim, [0, 0, -0.012], [0, 0, 0.006], 0.0052);
    for (let i = 0; i < 3; i++) { const g = new THREE.BufferGeometry(), F = [[0, 0.004, -0.035], [0, 0.021, -0.05], [0, 0.0185, -0.12], [0, 0.004, -0.15]], P: number[] = []; for (const [a, b, c] of [[0, 1, 2], [0, 2, 3], [2, 1, 0], [3, 2, 0]]) P.push(...F[a], ...F[b], ...F[c]); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); q.add(i ? L.feather : L.trim === 'pad' ? 'bright' : L.trim, g.rotateZ((i * Math.PI * 2) / 3 + Math.PI / 2), 1, i ? 1 : 0.9); }
    const hz = -ARROW; if (L.head === 'broad') { leaf(q, 'bright', hz + 0.004, 0.062, 0.0125, 0.0026); rod(q, 'steel', [0, 0, hz + 0.02], [0, 0, hz - 0.012], 0.0058, 0.0044); }
    else if (L.head === 'bodkin') { q.add('bright', new THREE.ConeGeometry(0.0078, 0.092, 4).rotateX(-Math.PI / 2).translate(0, 0, hz - 0.044), 1); rod(q, 'steel', [0, 0, hz + 0.022], [0, 0, hz], 0.0062, 0.0056); }
    else { leaf(q, 'brass', hz + 0.004, 0.08, 0.0135, 0.004); leaf(q, 'glow', hz - 0.012, 0.05, 0.005, 0.0055); rod(q, 'brass', [0, 0, hz + 0.03], [0, 0, hz - 0.01], 0.006, 0.0045); }
    this.arrow = q.build(L.sleeve, L.glow || 0xffffff, 0, { ...over, wood: { color: L.shaft, roughness: 0.6, map: null } }); this.body.add(this.arrow);
    // the drawing hand: three fingers hooked on the string, seen from the string's middle
    const h = new Kit(); if (!handsReady()) wrapHand(h, { plain: true, at: [0, -0.012, 0], axis: [0, 1, 0], from: [1, 0, 0.25], r: 0.006, sweep: 2.2, gap: 0.0185, flip: 1, wrist: [0.036, -0.018, 0.085], elbow: [0.24, -0.1, 0.33], thumb: [-1.5, -2.3] });
    this.hand = h.build(L.sleeve, 0xffffff, 0, over); if (own) this.hand.add(gripHand('bow.draw', 'R', own)!.group); this.body.add(this.hand);
    this.body.rotation.z = CANT; // canted: the upper limb leans out of the way of what you're aiming at
    const group = new THREE.Group(); group.name = 'fpold_bow'; group.add(this.body);
    this.fg = { group, muzzle: new THREE.Vector3(REST_X, REST_Y + 0.01, -0.62), sight: 0, base: [0.115, -0.155, -0.74], phoneBase: [0.075, -0.185, -0.86], aim: [0.046, -0.112, -0.86] };
    this.pose(0, 1);
  }
  /** Half of the bow at `t` (0 grip .. 1 tip), string back by `d`. */
  private limb(t: number, d: number, s: number): { p: V3; w: number; h: number } {
    const L = this.L, u = Math.max(0, t - 0.1) / 0.9, bend = mix(0.15, 0.31, d) * u * u, rc = L.recurve * Math.pow(Math.max(0, (t - 0.72) / 0.28), 1.6);
    return { p: [0, s * (t * L.len * mix(1, 0.93, d * u) + 0.0), bend - rc * mix(1, 0.7, d)], w: mix(0.019, 0.0095, Math.pow(t, 0.8)), h: mix(0.0155, 0.0052, Math.pow(t, 0.9)) };
  }
  private limbs(k: Kit, d: number) {
    const L = this.L; for (const s of [-1, 1]) {
      const at = (t: number) => this.limb(t, d, s); k.add('wood', sweep((t) => at(t), 22, 10), 1, 1);
      const put = (g: THREE.BufferGeometry, t: number) => { const p = at(t).p, q = at(Math.min(1, t + 0.02)).p, e = at(Math.max(0, t - 0.02)).p, dir = new THREE.Vector3(q[0] - e[0], q[1] - e[1], q[2] - e[2]).normalize(); return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)).translate(...p); };
      // horn nock with a groove for the string
      const tip = at(1); k.add(L.trim, put(new THREE.CylinderGeometry(0.0042, 0.0082, 0.034, 8), 1), 1); k.add(L.trim, put(new THREE.TorusGeometry(0.0078, 0.0022, 5, 10).rotateX(Math.PI / 2), 0.975), 1); void tip;
      for (const t of L.trim === 'pad' ? [0.2, 0.225, 0.25] : L.trim === 'tan' ? [0.16, 0.19, 0.62, 0.65] : [0.17, 0.45, 0.72]) { const c = at(t); k.add(L.trim, put(new THREE.TorusGeometry(1, 0.18, 6, 14).rotateX(Math.PI / 2).scale(c.w + 0.0012, 0.013, c.h + 0.0012), t), 1); }
      if (L.trim === 'brass') { // gilded spine and leaves along both limbs
        k.add('brass', sweep((t) => { const c = at(0.12 + t * 0.85); return { p: [0, c.p[1], c.p[2] - c.h * 0.8], w: c.w * 0.45, h: 0.0028 }; }, 18, 6), 1);
        for (const [t, x, z] of [[0.24, 1, 0.05], [0.24, -1, 0.05], [0.5, 1, 0.04], [0.5, -1, 0.04], [0.76, 1, 0.034], [0.76, -1, 0.034]]) { const g = new THREE.SphereGeometry(1, 8, 6).scale(0.0075, z * 0.6, 0.0045).translate(0, z * 0.5, 0).rotateZ(-x * 0.26).translate(x * at(t).w, 0, -0.002); if (s < 0) g.rotateZ(0); k.add('brass', put(g, t), 1); }
      }
    }
  }
  private tipAt(d: number, s: number, out: THREE.Vector3) { const a = this.limb(0.975, 0, s).p, b = this.limb(0.975, 1, s).p; return out.set(0, mix(a[1], b[1], d), mix(a[2], b[2], d) + 0.004); }
  shot() { this.from = Math.max(0.3, this.draw); this.t = 0; this.pullT = 0; this.ring = 1; }
  thrust() { /* no blade on a bow */ }
  update(dt: number, o: ArmIn) {
    this.clock += dt; if (this.t < 1) this.t = Math.min(1, this.t + (dt * o.pace) / BOW.nock);
    if (this.t >= 1 && o.pull) this.pullT += dt * o.pace; else if (this.t < 1) this.pullT = 0; else this.pullT = Math.max(0, this.pullT - dt * 3);
    if (o.sim) { if (o.sim.load < 1 || this.t > 0.6) this.t = o.sim.load; if (o.pull) this.pullT = Math.max(this.pullT, o.sim.back); }
    this.ring = Math.max(0, this.ring - dt / 0.35); this.draw = drawn(this.pullT);
    this.pose(this.draw, this.t);
    // the whole bow comes up and steadies as it is drawn; run with it low across the body
    const tremble = this.draw > 0.97 ? Math.min(1, (this.pullT - BOW.full) * 0.5) * 0.0012 : 0, sp = o.sprint * (1 - this.draw);
    this.body.position.set(Math.sin(this.clock * 31) * tremble, Math.cos(this.clock * 27) * tremble + 0.018 * this.draw, 0.02 * this.draw); this.body.rotation.set(0, 0.03 * (1 - o.aim), CANT + 0.06 * this.draw);
    if (sp > 0.002) this.run(sp); else if (this.ran) { this.ran = false; this.left?.set(POSES['bow.grip']); }
  }
  /** At a run the bow hangs low and slanted in front of you. Possess turns whatever is held by RUN_POSE, which suits a gun: with a bow that swung the arm that
   *  holds it up over your head and across the view, so here that turn is taken out again, and the elbow is kept where a shoulder would let it be. */
  private run(k: number) {
    const R = RUN_POSE, B = this.body, turn = this.q.setFromEuler(this.e.set(R.rx * k, R.ry * k, R.rz * k)).invert(); this.ran = true;
    const rest = B.rotation, want = this.e.set(rest.x - 0.10 * k, rest.y + 0.20 * k, rest.z - 0.34 * k), at = this.a.copy(B.position).add(this.b.set(-0.10, -0.115, 0.03).multiplyScalar(k));
    B.quaternion.setFromEuler(want); const p = POSES['bow.grip'];
    if (this.left) { const el = this.b.set(...p.e).applyEuler(RESTING).add(ELBOW_RUN.clone().multiplyScalar(k)).sub(at).applyQuaternion(B.quaternion.clone().invert()); this.left.set({ ...p, e: [el.x, el.y, el.z] }); }
    B.position.copy(at.sub(this.b.set(R.x, R.y, R.z).multiplyScalar(k)).applyQuaternion(turn)); B.quaternion.premultiply(turn);
  }
  /** d = string back; n = the next arrow's way from the quiver to the string. */
  private pose(d: number, n: number) {
    const loose = n < 1, wob = this.ring > 0 ? Math.cos((1 - this.ring) * 46) * this.ring * this.ring * 0.12 : 0, bend = loose ? Math.max(-0.12, wob + this.from * Math.max(0, 1 - (1 - this.ring) * 14)) : d; // the string snaps home and hums
    for (const m of this.morphs) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = bend;
    const N = this.nockAt.set(REST_X * clamp(1 - d * 0.4), REST_Y, NOCK0 + PULL * (loose ? 0 : d)); const sx = loose ? wob * 0.12 : N.x * clamp(d * 4), sz = loose ? NOCK0 + PULL * bend : N.z;
    for (let i = 0; i < 2; i++) { const s = i ? 1 : -1, m = this.strings[i]; this.tipAt(bend, s, this.a); this.b.set(sx, loose ? 0 : REST_Y, sz).sub(this.a); const L = this.b.length(); m.position.copy(this.a); m.scale.set(1, L, 1); m.quaternion.setFromUnitVectors(this.Y, this.b.multiplyScalar(1 / L)); }
    const H = this.hand.position, R = this.hand.rotation, A = this.arrow;
    if (!loose) { H.copy(N); H.x = sx; R.set(0, 0, 0.12); A.visible = true; A.position.copy(N); this.along(A); return; }
    // follow-through past the cheek, down to the quiver at the hip, back up with an arrow whose point leads on to the rest
    const back = ramp(n, 0, 0.14), down = ramp(n, 0.12, 0.42), up = ramp(n, 0.46, 0.94), z0 = NOCK0 + PULL * this.from, qx = 0.26, qy = -0.36, qz = 0.30;
    H.set(mix(mix(0.01, qx, down), 0, up), mix(mix(REST_Y, qy, down), REST_Y, up) + Math.sin(up * Math.PI) * 0.03, mix(mix(z0 + 0.05 * back, qz, down), NOCK0, up)); R.set(-0.5 * down * (1 - up), 0.25 * down * (1 - up), 0.12 - 0.5 * down * (1 - up));
    A.visible = n > 0.45; A.position.copy(H); this.along(A); if (up < 1) { const w = 1 - ramp(n, 0.62, 0.96); A.rotation.x += 0.75 * w; A.rotation.y += 0.45 * w; }
  }
  /** The arrow lies on the shelf: from the string over the rest. */
  private along(A: THREE.Object3D) { const p = A.position, L = Math.max(0.05, p.z + 0.0); A.rotation.set(Math.atan2(REST_Y - p.y, L) * 0.9, Math.atan2(p.x - REST_X, L) * 0.9, 0); }
  state() { return { arm: 'bow', draw: +this.draw.toFixed(2), nock: +this.t.toFixed(2), arrow: this.arrow.visible, hand: this.hand.position.toArray().map((v) => +v.toFixed(3)) }; }
}

// ------------------------------------------------------------------ the musket
interface MusketLook { gloves: number; wood: number; barrel: Mat; band: Mat; over: Over; sleeve: number; ornate: boolean }
/** Musketeers: walnut and dark steel, buff cuffs over a blue coat; the Elite Line Watch: a gilded, engraved barrel and a navy coat with gold. */
const MUSKETS: MusketLook[] = [
  { gloves: 0xcdbf9c, wood: 0x6b4224, barrel: 'steel', band: 'brass', over: { brass: { color: 0xa8894e, roughness: 0.4 }, glove: { color: 0x8a6238 }, pad: { color: 0xb08a52, roughness: 0.8 } }, sleeve: 0x35598f, ornate: false },
  { gloves: 0xe6e0d0, wood: 0x642f1a, barrel: 'brass', band: 'bright', over: { brass: { color: 0xd9a93c, roughness: 0.26 }, glove: { color: 0x3a2a1c }, pad: { color: 0xc9a044, metalness: 0.7, roughness: 0.4 } }, sleeve: 0x2a3d70, ornate: true },
];
const BORE = 0.036, BREECH = -0.06, MUZZLE = -0.8;

class FpMusket implements OldArm {
  readonly arm = 'musket'; readonly fg: FpGun; readonly draw = 0; get busy() { return this.t < 1 || this.st >= 0 ? 1 : 0; }
  private body = new THREE.Group(); private hand: THREE.Group; private grip: Hand | null = null; private cock: THREE.Group; private frizzen: THREE.Group; private ram: THREE.Group;
  /** progress of the reload (1 = loaded), seconds into a thrust (-1 = none) */ private t = 1; private st = -1; private pace = 1; /** 1 = held at the hip */ private hip = 1;
  /** beside the barrel, behind the last band */ readonly torch = { on: this.body as THREE.Object3D, at: [-0.0265, BORE + 0.008, -0.56] as V3 };
  constructor(tier: number) {
    const L = MUSKETS[tier >= 3 ? 1 : 0], over: Over = { wood: { color: grain(L.wood), roughness: 0.42 }, ...L.over }, k = new Kit(), W = 0.036;
    // stock in one piece: butt with a comb, wrist, lock flats, slim fore-end up to the last band
    const wood: V2[] = [[0.40, -0.005], [0.40, -0.125], [0.36, -0.128], [0.2, -0.078], [0.12, -0.043], [0.06, -0.026], [0.015, -0.02], [-0.03, -0.016], [-0.12, -0.012], [-0.2, 0.002], [-0.5, 0.008], [MUZZLE + 0.1, 0.012], [MUZZLE + 0.095, 0.03], [-0.5, 0.034], [-0.1, 0.036], [-0.03, 0.038], [0.01, 0.036], [0.05, 0.022], [0.1, 0.009], [0.16, 0.013], [0.24, 0.013]];
    k.side('wood', wood, W, { bevel: 0.009, wear: 1.25 }); k.side('wood', [[0.03, 0.032], [0.03, -0.012], [-0.11, -0.008], [-0.13, 0.012], [-0.11, 0.034]], W + 0.009, { bevel: 0.005, wear: 1.3 });
    k.side(L.band, [[0.41, -0.002], [0.41, -0.13], [0.398, -0.13], [0.398, -0.002]], W + 0.002, { bevel: 0.002 });
    // barrel: eight flats at the breech, round beyond, flared a little at the gilded one's mouth
    k.add(L.barrel, new THREE.CylinderGeometry(0.0145, 0.0165, 0.24, 8).rotateY(Math.PI / 8).rotateX(-Math.PI / 2).translate(0, BORE, BREECH - 0.12), 1); k.ring(L.barrel, 0.0165, 0.013, BREECH - 0.24, BREECH - 0.252, BORE); k.tube(L.barrel, 0.0136, 0.0112, BREECH - 0.24, MUZZLE + 0.01, BORE, 0, 20);
    k.ring(L.barrel, L.ornate ? 0.0165 : 0.0128, 0.0075, MUZZLE + 0.016, MUZZLE, BORE); k.tube('dark', 0.0078, 0.0078, MUZZLE + 0.02, MUZZLE + 0.0015, BORE); k.box(L.barrel, 0.013, 0.012, 0.04, 0, BORE + 0.004, BREECH + 0.018, { wear: 1.4 }); // tang
    if (L.ornate) { for (let i = 0; i < 9; i++) k.ring(i % 3 ? 'brass' : 'bright', 0.0162 - i * 0.0002, 0.012, BREECH - 0.27 - i * 0.05, BREECH - 0.277 - i * 0.05, BORE); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) k.add('brass', new THREE.SphereGeometry(1, 8, 6).scale(0.003, 0.0075, 0.02).rotateX(i % 2 ? 0.5 : -0.5).translate(s * (W / 2 - 0.0005), 0.018, -0.17 - i * 0.07), 1); }
    for (const z of [-0.25, -0.45, -0.64]) { k.side(L.band, [[z + 0.011, -0.006], [z - 0.011, -0.006], [z - 0.011, BORE + 0.004], [z + 0.011, BORE + 0.004]], W + 0.004, { bevel: 0.004 }); k.ring(L.band, 0.0178, 0.0135, z + 0.011, z - 0.011, BORE); }
    // sights: a notch at the breech, a blade near the mouth
    const sight = BORE + 0.0262; k.box('steel', 0.022, 0.005, 0.012, 0, BORE + 0.0155, -0.15); for (const s of [-1, 1]) k.box('steel', 0.0065, 0.0085, 0.006, s * 0.0062, BORE + 0.0215, -0.15); k.box(L.ornate ? 'bright' : 'brass', 0.0028, 0.0142, 0.014, 0, sight - 0.0071, MUZZLE + 0.075);
    // lock on the right: plate, pan, trigger, guard
    const X = W / 2 + 0.0045; k.side('steel', [[0.028, 0.018], [0.018, 0.004], [-0.03, 0.0], [-0.085, 0.006], [-0.104, 0.018], [-0.085, 0.029], [0.01, 0.031]], 0.005, { x: X + 0.001, bevel: 0.0012 }); for (const z of [-0.082, 0.012]) k.pin('bright', 0.0035, X, X + 0.005, 0.017, z);
    k.box('brass', 0.013, 0.006, 0.026, X + 0.008, 0.031, -0.044); k.side('bright', [[0.012, -0.018], [0.006, -0.018], [0.0, -0.036], [0.004, -0.044], [0.007, -0.042], [0.006, -0.034]], 0.007, { bevel: 0.001 });
    k.add(L.band, new THREE.TorusGeometry(0.026, 0.0028, 7, 20, Math.PI).rotateX(Math.PI).rotateY(Math.PI / 2).scale(2.4, 1.15, 1.5).translate(0, -0.018, 0.004)); k.box(L.band, 0.012, 0.003, 0.13, 0, -0.0205, 0.02, { rx: -0.05 });
    // socket bayonet: collar, elbow, three-sided blade beside the muzzle's axis
    const bx = 0.0235, by = BORE - 0.012; k.ring('bright', 0.0168, 0.0122, MUZZLE + 0.062, MUZZLE + 0.004, BORE); k.ring('bright', 0.0182, 0.0122, MUZZLE + 0.066, MUZZLE + 0.058, BORE); rod(k, 'bright', [0.013, BORE - 0.004, MUZZLE + 0.024], [bx, by, MUZZLE - 0.03], 0.006, 0.0066); rod(k, 'bright', [bx, by, MUZZLE - 0.028], [bx * 0.9, by, MUZZLE - 0.075], 0.0076, 0.021, 3); rod(k, 'bright', [bx * 0.9, by, MUZZLE - 0.075], [bx * 0.6, by + 0.003, MUZZLE - 0.56], 0.0215, 0.0008, 3, 1.4);
    // the hand under the fore-end
    const lz = -0.33; if (!handsReady()) wrapHand(k, { plain: true, at: [0, 0.016, lz], axis: [0, 0, -1], from: [-0.35, -1, 0], r: 0.0225, sweep: 2.0, gap: 0.021, flip: -1, wrist: [-0.05, -0.055, lz + 0.075], elbow: [-0.3, -0.42, lz + 0.56], thumb: [-1.25, -1.3], forwardThumb: true });
    this.body.add(k.build(L.sleeve, 0xffffff, 0, over));
    // moving parts
    const part = (f: (k: Kit) => unknown) => { const q = new Kit(); f(q); const g = q.build(L.sleeve, 0xffffff, 0, over); this.body.add(g); return g; }, px = X + 0.007;
    this.cock = part((q) => { q.side('steel', [[0.008, -0.004], [-0.004, -0.007], [-0.007, 0.002], [0.004, 0.016], [0.004, 0.03], [-0.008, 0.038], [-0.022, 0.038], [-0.022, 0.044], [-0.002, 0.046], [0.013, 0.036], [0.014, 0.014], [0.009, 0.004]], 0.0065, { bevel: 0.0012 }); q.side('steel', [[-0.004, 0.047], [-0.022, 0.049], [-0.022, 0.053], [-0.002, 0.052]], 0.009, { bevel: 0.001 }); q.side('dark', [[-0.012, 0.0435], [-0.031, 0.045], [-0.0285, 0.0485], [-0.012, 0.0485]], 0.0075, { bevel: 0.001, shade: 4 }); rod(q, 'bright', [0, 0.05, -0.012], [0, 0.063, -0.012], 0.0024, 0.0032); q.pin('bright', 0.0048, -0.005, 0.005, 0, 0); }); this.cock.position.set(px, 0.017, 0.004);
    this.frizzen = part((q) => { q.side('steel', [[0.0, 0.0], [-0.012, 0.0], [-0.0125, 0.006], [-0.002, 0.012], [0.004, 0.03], [0.008, 0.03], [0.006, 0.008]], 0.0105, { bevel: 0.0012 }); }); this.frizzen.position.set(px, 0.034, -0.052);
    this.ram = part((q) => { rod(q, L.ornate ? 'brass' : 'bright', [0, 0, -0.18], [0, 0, MUZZLE - 0.01], 0.0034); rod(q, L.ornate ? 'brass' : 'bright', [0, 0, MUZZLE + 0.012], [0, 0, MUZZLE - 0.012], 0.0036, 0.0064); }); this.ram.position.set(0, 0.0055, 0);
    this.hand = part((q) => handsReady() || wrapHand(q, { plain: true, at: [0, -0.012, 0.062], axis: [0, 0.42, -0.9], from: [1, 0.05, 0], r: 0.0235, sweep: 2.5, flip: 1, wrist: [0.03, -0.055, 0.135], elbow: [0.27, -0.5, 0.95], trigger: [0.012, -0.026, 0.0], thumb: [-1.9, -2.7] }));
    if (handsReady()) { const own = new HandMats({ glove: 'plain', tint: L.gloves, sleeve: L.sleeve }); this.grip = gripHand('musket.grip', 'R', own)!; this.hand.add(this.grip.group); this.body.add(gripHand('musket.fore', 'L', own)!.group); }
    const group = new THREE.Group(); group.name = 'fpold_musket'; group.add(this.body);
    this.fg = { group, muzzle: new THREE.Vector3(0, BORE, MUZZLE - 0.02), sight, base: [0.165, -0.165, -0.25], phoneBase: [0.1, -0.185, -0.4], aim: [0, -sight, -0.27] };
    this.pose();
  }
  shot() { this.t = 0; }
  thrust() { if (this.st < 0) this.st = 0; }
  update(dt: number, o: ArmIn) { this.pace = o.pace; this.hip = 1 - ease(clamp(o.aim)); if (this.st >= 0 && (this.st += dt) > STAB.windup + STAB.release + STAB.recover) this.st = -1; if (this.t < 1) this.t = Math.min(1, this.t + (dt * o.pace) / MUSKET.period); if (o.sim && (o.sim.load < 1 || this.t > 0.6)) this.t = o.sim.load; this.pose(); }
  private pose() {
    const p = this.t, B = this.body, s = this.st;
    // thrust: elbows back, the whole length goes out along the crosshair, and home
    const wind = s < 0 ? 0 : s < STAB.windup ? ease(s / STAB.windup) : 1 - ramp(s, STAB.windup, STAB.windup + STAB.release * 0.55), out = s < 0 ? 0 : ramp(s, STAB.windup, STAB.windup + STAB.release * 0.55) * (1 - ramp(s, STAB.windup + STAB.release, STAB.windup + STAB.release + STAB.recover)), calm = 1 - Math.max(wind, out);
    // reload: the butt goes down, the mouth comes up in front of you
    const up = ramp(p, 0.06, 0.26) * (1 - ramp(p, 0.78, 0.98)) * calm;
    B.position.set(-0.17 * up + this.hip * 0.045 * (1 - up) * (1 - out) - 0.02 * out + 0.02 * wind, -0.60 * up - 0.15 * out - this.hip * 0.125 * (1 - up) * (1 - out) + 0.012 * wind, -0.02 * up + 0.12 * wind - 0.16 * out); B.rotation.set(1.08 * up + this.hip * 0.20 * (1 - out) * (1 - up) + 0.33 * out - 0.05 * wind, 0.12 * up + this.hip * 0.17 * (1 - out) + 0.24 * out, -0.06 * up - 0.3 * out - 0.12 * wind + this.hip * 0.02);
    // the ramrod: out of its pipes, over to the mouth, down on the ball twice, back under the barrel
    const pull = ramp(p, 0.25, 0.34) * (1 - ramp(p, 0.72, 0.8)), over = ramp(p, 0.33, 0.38) * (1 - ramp(p, 0.68, 0.73)), down = ramp(p, 0.38, 0.48) - 0.45 * ramp(p, 0.49, 0.53) + 0.45 * ramp(p, 0.54, 0.58) - ramp(p, 0.6, 0.69);
    const rz = -0.3 * pull * (1 - 0.93 * clamp(down) * (over > 0.5 ? 1 : 0)); this.ram.position.set(0, mix(0.0055, BORE, over), rz);
    // right hand: wrist of the stock, rod, cock (thumb), stock
    const H = this.hand, go = ramp(p, 0.13, 0.25) * (1 - ramp(p, 0.79, 0.88)), th = ramp(p, 0.86, 0.9) * (1 - ramp(p, 0.93, 0.98)); H.position.set(0.012 * go + 0.014 * th, mix(0, this.ram.position.y + 0.03, go) + 0.03 * th, mix(0, MUZZLE + rz + 0.0, go) - 0.012 * th); H.rotation.set(0.25 * go, 0, 0.35 * th); between(this.grip, 'musket.grip', 'musket.rod', go);
    // the cock snaps down with the shot and is drawn back at the end; the steel flies open, is closed again
    const fell = (p < 0.02 ? p / 0.02 : 1) * (1 - ramp(p, 0.9, 0.95)); this.cock.rotation.x = p >= 1 ? 0.42 : 0.42 - 1.12 * fell; this.frizzen.rotation.x = p >= 1 ? 0 : -1.15 * fell;
  }
  state() { return { arm: 'musket', load: +this.t.toFixed(2), stab: +this.st.toFixed(2), rod: +this.ram.position.z.toFixed(3), hand: this.hand.position.toArray().map((v) => +v.toFixed(3)), pace: +this.pace.toFixed(2) }; }
}

// ------------------------------------------------------------------ t257: darts, thrown
interface DartLook { over: Over; fur: number; /** of the bare hands, or their gloves */ skin: number; shaft: Mat; fletch: number; bomb: boolean; brace: boolean }
/** Monkey Soldiers: bare furry hands and feathered darts; Monkey Rangers: leather wraps; Commandos: armoured gloves and dark bomb darts. */
const DARTS: DartLook[] = [
  { over: { glove: { color: 0x442c1e, roughness: 0.92 }, pad: { color: 0x4f3424, roughness: 0.9 }, tan: { color: 0x55702a, roughness: 0.8 }, dark: { color: 0x39471c, roughness: 0.85 } }, fur: 0x4a2f1c, skin: 0x50382a, shaft: 'wood', fletch: 0.045, bomb: false, brace: false },
  { over: { glove: { color: 0x442c1e, roughness: 0.92 }, pad: { color: 0x3a2416, roughness: 0.75 }, tan: { color: 0x4c6626, roughness: 0.8 }, dark: { color: 0x3f4f1e, roughness: 0.85 } }, fur: 0x4a2f1c, skin: 0x50382a, shaft: 'wood', fletch: 0.048, bomb: false, brace: true },
  { over: { glove: { color: 0x25262a, roughness: 0.7 }, pad: { color: 0x6a5a34, roughness: 0.45, metalness: 0.6 }, tan: { color: 0x8a6a34, roughness: 0.4, metalness: 0.7 }, dark: { color: 0x2a2620, roughness: 0.45, metalness: 0.5 } }, fur: 0x2b2c30, skin: 0x3a3c42, shaft: 'steel', fletch: 0.04, bomb: true, brace: true },
];
/** A dart along -Z, held at its middle. */
function dart(k: Kit, L: DartLook) {
  rod(k, L.shaft, [0, 0, 0.13], [0, 0, -0.13], 0.0062, 0.0074, 8); rod(k, 'dark', [0, 0, 0.142], [0, 0, 0.126], 0.0072); for (const z of [0.045, -0.07]) rod(k, L.bomb ? 'tan' : 'dark', [0, 0, z], [0, 0, z - 0.016], 0.0084, 0.0084, 8);
  for (let i = 0; i < 3; i++) { const w = L.fletch, g = new THREE.BufferGeometry(), F = [[0, 0.006, 0.05], [0, w * 0.8, 0.085], [0, w, 0.15], [0, w * 0.55, 0.142], [0, 0.006, 0.12]], P: number[] = []; for (const t of [[0, 1, 2], [0, 2, 3], [0, 3, 4]]) { for (const j of t) P.push(...F[j]); for (const j of [...t].reverse()) P.push(...F[j]); } g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add('tan', g.rotateZ((i * Math.PI * 2) / 3 + 0.4), 1, i ? 1 : 0.8); }
  if (L.bomb) { rod(k, 'dark', [0, 0, -0.105], [0, 0, -0.165], 0.0125, 0.0125, 10); rod(k, 'tan', [0, 0, -0.125], [0, 0, -0.14], 0.0136, 0.0136, 10); }
  leaf(k, 'bright', L.bomb ? -0.162 : -0.126, L.bomb ? 0.075 : 0.082, 0.0125, 0.0045, 0, 0.3);
}
/** how far along the dart the fingers hold it, ahead of its middle */ const HELD = 0.036, /** ready, the dart lies a little across your view, so you see how it is held */ TURN = 0.55;
class FpDart implements OldArm {
  readonly arm = 'dart'; readonly fg: FpGun; readonly draw = 0; get busy() { return this.t < 1 ? 1 : 0; }
  private body = new THREE.Group(); private hand = new THREE.Group(); private flying: THREE.Group; private left: THREE.Group; private fingers: Hand | null = null;
  /** 0 = just thrown, 1 = the next one is up */ private t = 1; private cock = 0; private clock = 0;
  /** both hands are full of darts: a torch would hang in the air ahead of them */ readonly torch = null;
  constructor(tier: number) {
    const L = DARTS[clamp(tier, 0, 2)], over: Over = { wood: { color: grain(0x8a6236), roughness: 0.6 }, ...L.over }, make = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.build(L.fur, 0xffffff, 0, over); };
    const wraps = (k: Kit, a: V3, b: V3) => { if (L.brace) for (let i = 0; i < 7; i++) { const t = 0.16 + i * 0.075, p = a.map((v, j) => mix(v, b[j], t)) as V3, q = a.map((v, j) => mix(v, b[j], t + 0.062)) as V3; rod(k, 'pad', p, q, 0.0435 + i * 0.0018, 0.0445 + i * 0.0018, 14, i % 2 ? 1 : 0.78); } };
    // fur: tufts that lie towards the hand, over the forearm and the back of the wrist (not under the commandos' plates)
    const fur = (k: Kit, a: V3, b: V3, seed: number) => {
      if (L.bomb) return; let r0 = seed; const rnd = () => ((r0 = (r0 * 16807) % 2147483647) / 2147483647), A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), X = new THREE.Vector3(1, 0, 0).cross(D).normalize(), Y = D.clone().normalize().cross(X), P: number[] = [], sh: number[] = [];
      for (let i = 0; i < 620; i++) { const t = (L.brace ? 0.5 : 0.0) + rnd() * (L.brace ? 0.5 : 1.0), an = rnd() * 6.283, R = (0.0345 + 0.0175 * Math.sin(Math.min(1, t * 1.25) * 1.571)) * Math.min(1, 0.8 + t * 2.5), n = X.clone().multiplyScalar(Math.cos(an)).addScaledVector(Y, Math.sin(an)), c = A.clone().addScaledVector(D, t).addScaledVector(n, R), s = n.clone().cross(D).normalize().multiplyScalar(0.0022 + rnd() * 0.002), tip = c.clone().addScaledVector(D, -(0.045 + rnd() * 0.05)).addScaledVector(n, 0.003 + rnd() * 0.006).addScaledVector(s, (rnd() - 0.5) * 3), q = 0.6 + rnd() * 0.75;
        for (const v of [c.clone().add(s), tip, c.clone().sub(s), c.clone().sub(s), tip, c.clone().add(s)]) P.push(v.x, v.y, v.z); for (let j = 0; j < 6; j++) sh.push(q); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add('cloth', g); const col = k.parts.get('cloth')!.slice(-1)[0].attributes.color as THREE.BufferAttribute; for (let i = 0; i < col.count; i++) { const v = sh[i]; col.setXYZ(i, v, v, v); }
    };
    // right hand, raised, the way you throw a dart: thumb under it against the tips of the first two fingers, the tail over the base of the first
    const back = () => make((k) => { let r0 = 31; const rnd = () => ((r0 = (r0 * 16807) % 2147483647) / 2147483647), P: number[] = [], sh: number[] = [];
      for (let i = 0; i < 300; i++) { const x = rnd() * 2 - 1, z = rnd(), h = mix(0.0165, 0.0125, z) * Math.sqrt(1 - x * x * 0.75) - 0.0015, c = new THREE.Vector3(x * mix(0.024, 0.033, z) + 0.004, h, 0.012 - z * 0.088), s = new THREE.Vector3(0.0016 + rnd() * 0.0012, 0, (rnd() - 0.5) * 0.001), tip = c.clone().add(new THREE.Vector3((rnd() - 0.5) * 0.012 + x * 0.004, 0.0015 + rnd() * 0.0035, -(0.014 + rnd() * 0.016))), q = 0.6 + rnd() * 0.75;
        for (const v of [c.clone().add(s), tip, c.clone().sub(s), c.clone().sub(s), tip, c.clone().add(s)]) P.push(v.x, v.y, v.z); for (let j = 0; j < 6; j++) sh.push(q); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.computeVertexNormals(); k.add('cloth', g); const col = k.parts.get('cloth')![0].attributes.color as THREE.BufferAttribute; for (let i = 0; i < col.count; i++) col.setXYZ(i, sh[i], sh[i], sh[i]); });
    const mats = handsReady() ? new HandMats({ glove: 'plain', tint: L.skin, sleeve: L.fur }) : null, P = POSES['dart.pinch'], S = POSES['dart.spares'], far = (h: { p: V3; e: V3 }, n: number) => h.p.map((v, i) => v + (h.e[i] - v) * n) as V3, Pe = far(P, 1.5), Se = far(S, 1.2); // long enough that the end of the arm never shows
    if (mats && !L.bomb) { mats.glove.map = null; mats.glove.normalScale.set(0.3, 0.3); } // bare skin: the seams of the glove are only creases
    this.hand.add(make((k) => { forearm(k, P.p, Pe, true, !L.bomb); wraps(k, P.p, P.e); fur(k, P.p, Pe, 71); if (!mats) chains(P).forEach((c, f) => { for (let i = 0; i < 4; i++) k.capsule('glove', c[i], c[i + 1], (i ? [0.0108, 0.0094, 0.0098, 0.0094, 0.0084][f] : 0.0135) * (1.06 - i * 0.05)); }); }));
    if (mats) { this.fingers = gripHand('dart.pinch', 'R', mats)!.bare().wear(null, L.bomb ? null : back()); this.hand.add(this.fingers.group); }
    this.flying = make((k) => dart(k, L)); this.hand.add(this.flying); this.body.add(this.hand);
    // left hand: a fistful of spares, points down and out
    this.left = make((k) => { if (mats) forearm(k, S.p, Se, true, !L.bomb); else wrapHand(k, { plain: true, at: [0, 0, 0], axis: [0.15, 0.75, -0.6], from: [-1, 0, 0.2], r: 0.017, sweep: 2.5, gap: 0.0185, flip: -1, wrist: S.p, elbow: S.e, thumb: [-1.9, -2.7] }); wraps(k, S.p, S.e); fur(k, S.p, Se, 137); });
    if (mats) this.left.add(gripHand('dart.spares', 'L', mats)!.bare().wear(null, L.bomb ? null : back()).group);
    for (const [x, z, a, b] of [[0, 0, 0, 0], [0.013, 0.006, 0.12, -0.1], [-0.012, 0.004, -0.1, 0.12]]) { const d = make((k) => dart(k, L)); const ax = new THREE.Vector3(0.15 + a, 0.75, -0.6 + b).normalize(); d.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax); d.position.set(x, 0, z).addScaledVector(ax, 0.027); this.left.add(d); }
    this.body.add(this.left);
    const group = new THREE.Group(); group.name = 'fpold_dart'; group.add(this.body);
    this.fg = { group, muzzle: new THREE.Vector3(-0.05, 0.0, -0.33), sight: 0, base: [0.20, -0.075, -0.50], phoneBase: [0.07, -0.12, -0.62], aim: [0.16, -0.07, -0.50] }; this.pose(0);
  }
  shot() { this.t = 0; }
  thrust() { /* no blade on a dart */ }
  update(dt: number, o: ArmIn) {
    this.clock += dt; if (this.t < 1) this.t = Math.min(1, this.t + (dt * o.pace) / DART.period); if (o.sim && (o.sim.load < 1 || this.t > 0.6)) this.t = o.sim.load;
    this.cock += ((o.pull ? 1 : 0) - this.cock) * (1 - Math.exp(-14 * dt)); this.pose(o.sprint);
  }
  private pose(sprint: number) {
    const p = this.t, H = this.hand, br = Math.sin(this.clock * 1.7) * 0.0025;
    // the raised hand goes out along the crosshair and turns over at the wrist as it lets go, drops to the spares in the other hand, pulls one out, comes back up
    const go = p < 1 ? 1 - Math.pow(1 - clamp(p / 0.12), 2) : 0, sink = ramp(p, 0.14, 0.40), up = ramp(p, 0.48, 0.90), out = go * (1 - sink), low = p < 1 ? sink * (1 - up) : 0, back = (p < 1 ? up * ramp(p, 0.82, 1) : 1) * this.cock, rest = (1 - out) * (1 - low) * (1 - 0.6 * back);
    H.position.set(-0.10 * out - 0.24 * low + 0.01 * back, 0.01 * out - 0.135 * low + 0.045 * back + br, -0.215 * out + 0.0 * low + 0.085 * back);
    H.rotation.set(-0.95 * out - 0.55 * low + 0.20 * back + 0.06, TURN * rest + 0.10 * out + 0.75 * low + 0.06, 0.10 * out + 0.35 * low);
    this.fingers?.set(POSES['dart.pinch'], POSES['dart.open'], p < 1 ? ramp(p, 0.0, 0.05) * (1 - ramp(p, 0.36, 0.47)) : 0);
    this.flying.visible = p >= 0.46; const pullOut = p < 1 ? 1 - ramp(p, 0.44, 0.60) : 0; this.flying.position.set(0, 0, HELD + 0.05 * pullOut);
    const give = p < 1 ? ramp(p, 0.26, 0.42) * (1 - ramp(p, 0.52, 0.8)) : 0; this.left.position.set(-0.36 + 0.055 * give, -0.085 + 0.03 * give - br, 0.02 - 0.02 * give); this.left.rotation.set(0.05 - 0.2 * give, -0.15, 0.10 * give);
    this.body.position.set(0, 0, 0); this.body.rotation.set(0, 0, 0); if (sprint > 0.002) this.run(sprint);
  }
  /** At a run both hands stay where they belong, a little lower, and pump with the stride. Possess turns whatever is held by RUN_POSE, which suits a gun:
   *  here it swung the left arm up across the view, so that turn is taken out again. */
  private run(k: number) {
    const R = RUN_POSE, B = this.body, s = Math.sin(this.clock * 9.5) * k; B.rotation.set(-R.rx * k, -R.ry * k, -R.rz * k, 'ZYX'); // the turn backwards
    B.position.set(-R.x * k, -0.055 * k - R.y * k, -R.z * k).applyQuaternion(B.quaternion); this.hand.position.y += 0.012 * s; this.hand.position.z -= 0.035 * s; this.left.position.y -= 0.012 * s; this.left.position.z += 0.035 * s;
  }
  state() { return { arm: 'dart', load: +this.t.toFixed(2), dart: this.flying.visible, hand: this.hand.position.toArray().map((v) => +v.toFixed(3)) }; }
}
