// t257: what an attack throws about: blood where teeth meet a soldier and sparks where they meet steel, claw marks in the air, dust behind a
// charge, acid, ichor, silk, furnace smoke, broken ground. Built on the particle pools of vfx3d.ts, so the number of pieces, the lighter
// look on weak devices and Reduce flashing all follow the settings the game already has. Nothing here is a rule: it hurts no one.
import * as THREE from 'three';
import type { Track } from './attackTrack';
import type { Vfx3D } from './vfx3d';

/** Where a monster's body is, metres. */
export interface Body { x: number; /** ground under it */ y: number; z: number; /** heading, radians on the map */ a: number; /** half length, height */ L: number; H: number; /** the one you are */ mine: boolean }
export interface Prey { x: number; y: number; z: number; /** steel, not flesh */ metal: boolean; /** ground under it */ gy: number; /** it is you, seen from inside */ self: boolean }
type C3 = readonly [number, number, number];
const BLOOD: C3 = [0.3, 0.008, 0.012], ACID: C3 = [0.34, 0.72, 0.02], ICHOR: C3 = [0.72, 0.36, 0.03], SILK: C3 = [0.8, 0.84, 0.92], SLIME: C3 = [0.34, 0.012, 0.03], EARTH: C3 = [0.16, 0.11, 0.065], DUST: C3 = [1, 0.88, 0.7], SOIL: C3 = [0.62, 0.48, 0.33], LEAF: C3 = [0.1, 0.24, 0.03];
const R = Math.random, TAU = Math.PI * 2;

// ------------------------------------------------------------------ a stroke through the air
const SV = `varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SF = `varying vec2 vUv; uniform vec3 uCol; uniform float uK, uA, uN;
void main() {
  float head = uK * 1.5, d = head - vUv.x, tail = smoothstep(0.0, 0.05, d) * (1.0 - smoothstep(0.1, 0.62, d));
  float n = uN > 1.5 ? abs(fract(vUv.y * uN) - 0.5) * 2.0 : abs(vUv.y - 0.5) * 2.0, thin = 1.0 - smoothstep(0.3, 1.0, n), ends = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.78, 1.0, vUv.x));
  float a = tail * thin * ends * uA; if (a < 0.01) discard; gl_FragColor = vec4(uCol * (0.8 + 0.6 * tail), a);
  #include <colorspace_fragment>
}`;
let arcGeo: THREE.BufferGeometry | null = null;
/** A crescent around +x, radius 1, about 140 degrees, widest in its middle. */
function arc() {
  if (arcGeo) return arcGeo; const N = 24, p: number[] = [], uv: number[] = [], ix: number[] = [];
  for (let i = 0; i <= N; i++) { const u = i / N, a = (u - 0.5) * 2.45, w = 0.05 + 0.3 * Math.sin(u * Math.PI); for (const v of [0, 1]) { const r = 1 - w * (1 - v); p.push(Math.cos(a) * r, 0, Math.sin(a) * r); uv.push(u, v); } if (i < N) { const k = i * 2; ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } }
  arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); arcGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); arcGeo.setIndex(ix); return arcGeo;
}
interface Stroke { m: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; t: number; life: number; a: number; wait: number }
class Strokes {
  private list: Stroke[] = []; /** One is made at once, unseen, so its shader is ready behind the loading curtain and not at the first blow. */ constructor(private scene: THREE.Object3D, private max: number) { this.add(0, 0, 0, 0, 1, 0, false, [1, 1, 1], 1, 0); }
  /** At x, y, z heading `a`; tilt = lean of the stroke (0 flat, 1.57 upright); back = right to left. */
  add(x: number, y: number, z: number, a: number, r: number, tilt: number, back: boolean, col: C3, n = 1, life = 0.2, al = 0.8, wait = 0) {
    let s = this.list.find((q) => q.t >= q.life);
    if (!s) { if (this.list.length >= this.max) return; const m = new THREE.Mesh(arc(), new THREE.ShaderMaterial({ vertexShader: SV, fragmentShader: SF, uniforms: { uCol: { value: new THREE.Color() }, uK: { value: 0 }, uA: { value: 1 }, uN: { value: 1 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide })); m.renderOrder = 8; m.frustumCulled = false; m.name = 'stroke'; this.scene.add(m); this.list.push(s = { m, t: 0, life, a: al, wait }); }
    s.t = 0; s.life = life; s.a = al; s.wait = wait; const u = s.m.material.uniforms; (u.uCol.value as THREE.Color).setRGB(col[0], col[1], col[2]); u.uN.value = n; s.m.position.set(x, y, z); s.m.rotation.set(tilt, -a, 0, 'YXZ'); s.m.scale.set(r, r, back ? -r : r); s.m.visible = false;
  }
  update(dt: number) { for (const s of this.list) { if (s.t >= s.life) { s.m.visible = false; continue; } if (s.wait > 0) { s.wait -= dt; continue; } s.t += dt; const k = Math.min(1, s.t / s.life); s.m.visible = k < 1; s.m.material.uniforms.uK.value = k; s.m.material.uniforms.uA.value = s.a; } }
}

export class AttackFx {
  private st: Strokes; private tokens = 10;
  /** For tests: how often each kind of thing was thrown. */
  stats = { hits: 0, blood: 0, sparks: 0, earth: 0, acid: 0 };
  constructor(private v: Vfx3D, private chips: (x: number, y: number, z: number, c: number, n: number, s?: number) => void, private ground: (x: number, z: number) => number, /** metres per map px */ private S: number) { this.st = new Strokes(v.group, v.tier === 'low' ? 6 : 14); }
  update(dt: number) { this.tokens = Math.min(10, this.tokens + dt * 26); this.st.update(dt); }

  // -------------------------------------------------------- pieces
  private drops(x: number, y: number, z: number, n: number, c: C3, vx: number, vy: number, vz: number, spread: number, size = 0.07, life = 0.7, grav = 11, delay = 0) {
    for (let i = this.v.many(n); i > 0; i--) { const k = 0.7 + R() * 0.6, q = 0.8 + R() * 0.5; this.v.emit('drop', { x: x + (R() - 0.5) * 0.15, y: y + (R() - 0.5) * 0.15, z: z + (R() - 0.5) * 0.15, vx: vx * q + (R() - 0.5) * spread, vy: vy * q + (R() - 0.35) * spread, vz: vz * q + (R() - 0.5) * spread, life: life * k, s0: size * (0.6 + R()), s1: size * 0.5, grav, drag: 0.5, r: c[0] * k, g: c[1] * k, b: c[2] * k, a: 0.95, delay: delay * R() }); }
  }
  private puff(x: number, y: number, z: number, c: C3, s0: number, s1: number, life: number, a: number, vx = 0, vy = 0.5, vz = 0, delay = 0, drag = 2) {
    const k = 0.85 + R() * 0.3; this.v.emit('dust', { x, y, z, vx, vy, vz, life: life * (0.8 + R() * 0.4), s0: s0 * 1.5, s1: s1 * 1.35, rot: R() * TAU, spin: (R() - 0.5) * 0.9, drag, /* the smoke picture is thin */ a: a * 3.4, f0: 2, f1: 5.5 /* later pictures reach the edge of their tile */, r: c[0] * k, g: c[1] * k, b: c[2] * k, delay });
  }
  private glow(x: number, y: number, z: number, c: C3, s0: number, s1: number, life: number, a = 0.7, vx = 0, vy = 0, vz = 0, delay = 0) { this.v.emit('glow', { x, y, z, vx, vy, vz, life, s0, s1, r: c[0], g: c[1], b: c[2], a, delay }); }
  /** Dust driven outward along the ground. */
  private ringDust(x: number, y: number, z: number, r: number, n: number, a = 0.42, c: C3 = DUST) { const N = this.v.many(n); for (let i = 0; i < N; i++) { const q = (i / N) * TAU + R() * 0.5, cs = Math.cos(q), sn = Math.sin(q); this.puff(x + cs * r * 0.35, y + 0.15 + r * 0.05, z + sn * r * 0.35, c, r * 0.3, r * 0.85, 0.75 + r * 0.06, a, cs * r * 2.2, 0.35 + r * 0.05, sn * r * 2.2, 0, 2.8); } }
  /** Teeth, claws or horns meet a body. (dx, dz) = the way the blow goes. */
  private wound(q: Prey, dx: number, dz: number, up: number, k: number, stain: boolean) {
    const a = 1 - (q.self ? 0.55 : 0), s = q.self ? 0.6 : 1;
    if (q.metal) { this.stats.sparks++; this.v.sparks(TP.set(q.x - dx * 0.5, q.y, q.z - dz * 0.5), TN.set(-dx, 0.35, -dz).normalize(), TD.set(dx, -0.2, dz), this.v.reduceFlash ? 0.5 : 1); this.puff(q.x - dx * 0.4, q.y, q.z - dz * 0.4, [0.3, 0.3, 0.32], 0.2, 0.7, 0.5, 0.3); return; }
    this.stats.blood++; this.drops(q.x - dx * 0.2, q.y, q.z - dz * 0.2, 12 * k * a, BLOOD, dx * 2.4, 1.6 + up, dz * 2.4, 3.2, 0.065 * s, 0.75); this.drops(q.x, q.y, q.z, 5 * k * a, BLOOD, -dx * 1.6, 1.2, -dz * 1.6, 2.4, 0.045, 0.6);
    this.puff(q.x, q.y, q.z, [0.34, 0.03, 0.03], 0.22 * s, 0.85 * k * s, 0.42, 0.42 * a, dx * 1.2, 0.3, dz * 1.2);
    if (stain) this.v.mark('splash', q.x + dx * 0.7, q.gy, q.z + dz * 0.7, 0.3, 0.9 + 0.5 * k, 9, 0.85, 0x7c0a0c);
  }

  // -------------------------------------------------------- blows told by the rules (Game.fx), at the spot they land on
  /** Broken ground, earth and stones: a stamp, a boulder, the Dreadnought's club. r = metres. */
  earth(x: number, y: number, z: number, r: number) {
    this.stats.earth++; const v = this.v, q = Math.min(9, r); v.mark('crack', x, y, z, q * 0.9, Math.min(7, q * 1.45), 7, 0.62, 0x3a2a1a); this.ringDust(x, y, z, q, 13, 0.5);
    for (let i = v.many(6 + q); i > 0; i--) { const a = R() * TAU, d = R() * q * 0.6, c = Math.cos(a), s = Math.sin(a); this.puff(x + c * d, y + 0.2, z + s * d, SOIL, q * 0.22, q * 0.6, 1, 0.6, c * 1.2, 2 + R() * q * 0.7, s * 1.2, R() * 0.05, 1.8); }
    for (let i = v.many(10 + q * 2); i > 0; i--) { const a = R() * TAU, d = R() * q * 0.5, c = Math.cos(a), s = Math.sin(a), h = 3 + R() * 5; v.emit('drop', { x: x + c * d, y: y + 0.2, z: z + s * d, vx: c * (1 + R() * 3.5), vy: h, vz: s * (1 + R() * 3.5), life: h / 6.5 + 0.1, s0: 0.1 + R() * 0.16, s1: 0.09, grav: 13, r: EARTH[0], g: EARTH[1], b: EARTH[2] }); }
    if (q > 2) { // a big blow: the ground stands up in a ring round it, with clods as big as a head, and the dust hangs
      const N = v.many(12), up = 3.2 + q * 0.95; for (let i = 0; i < N; i++) { const a = (i / N) * TAU + R() * 0.4, d = q * (0.35 + R() * 0.35), c = Math.cos(a), s = Math.sin(a), w = R() * 0.06;
        this.puff(x + c * d, y + 0.3, z + s * d, SOIL, q * 0.16, q * 0.5, 0.95, 0.85, c * q * 0.35, up * (0.8 + R() * 0.5), s * q * 0.35, w, 2.1); this.puff(x + c * d, y + q * 0.1, z + s * d, DUST, q * 0.26, q * 0.72, 1.7, 0.4, c * q * 0.55, up * 0.45, s * q * 0.55, 0.08 + w, 1.9); }
      for (let i = v.many(12 + q * 2); i > 0; i--) { const a = R() * TAU, d = q * (0.2 + R() * 0.5), c = Math.cos(a), s = Math.sin(a), h = 4.5 + R() * (2.5 + q * 0.7), k = 0.6 + R() * 0.7, o = 1.5 + R() * q * 0.7; v.emit('stone', { x: x + c * d, y: y + 0.3, z: z + s * d, vx: c * o, vy: h, vz: s * o, life: h / 6.5 + 0.15, s0: q * (0.05 + R() * 0.08), s1: q * 0.05, rot: R() * TAU, spin: (R() - 0.5) * 12, f0: 2, grav: 13, r: EARTH[0] * k, g: EARTH[1] * k, b: EARTH[2] * k }); }
    }
    this.chips(x, y + 0.3, z, 0x6a5a44, Math.round(4 + q), 1.1);
  }
  /** t266: the Worm King breaks out of the ground, falls on it, goes back under it, or only churns it as he moves. */
  king(k: 'dust' | 'break' | 'fall' | 'sink', x: number, y: number, z: number, r: number) {
    if (k === 'dust') { this.ringDust(x, y, z, r, r > 1.5 ? 9 : 3, 0.34, SOIL); this.drops(x, y + 0.15, z, r > 1.5 ? 10 : 3, EARTH, 0, 2.6, 0, 2.6, 0.1, 0.6, 12); return; }
    if (k === 'break') { this.earth(x, y, z, r); this.drops(x, y + 0.6, z, 9 * r, EARTH, 0, 6.5, 0, 3.2, 0.17, 1.2, 12); this.drops(x, y + 1, z, 7, SLIME, 0, 4, 0, 3.5, 0.08, 0.9); return; }
    this.ringDust(x, y, z, r * 1.2, k === 'fall' ? 14 : 10, 0.5, k === 'fall' ? DUST : SOIL); if (k === 'fall') { this.v.mark('crack', x, y, z, r * 0.6, r, 5, 0.6, 0x3a2a1a); this.drops(x, y + 0.5, z, 12, SLIME, 0, 2.2, 0, 4.5, 0.1, 0.8); } else this.v.mark('splash', x, y, z, r * 0.6, r, 9, 0.7, 0x5a0a0c);
  }
  step(x: number, y: number, z: number, r: number) { this.ringDust(x, y, z, Math.min(3.4, r * 0.8), 7, 0.36); if (r > 2) this.v.mark('crack', x, y, z, r * 0.4, r * 0.6, 4, 0.5, 0x3a2a1a); }
  /** Acid comes down: a crown of drops, a pool that steams. */
  acid(x: number, y: number, z: number, r: number) {
    this.stats.acid++; const v = this.v, q = Math.min(8, r), big = q > 2.5; v.mark('splash', x, y, z, q * 0.7, q * 1.75, big ? 6 : 3, 0.9, 0x7fc81c);
    const N = v.many(big ? 26 : 9); for (let i = 0; i < N; i++) { const a = R() * TAU, d = Math.sqrt(R()) * q * 0.8, c = Math.cos(a), s = Math.sin(a), k = 0.7 + R() * 0.5; v.emit('drop', { x: x + c * d, y: y + 0.1, z: z + s * d, vx: c * (0.6 + R() * 2.2), vy: 2.2 + R() * (big ? 5 : 2.4), vz: s * (0.6 + R() * 2.2), life: 0.75, s0: 0.07 + R() * 0.1, s1: 0.05, grav: 12, r: ACID[0] * k, g: ACID[1] * k, b: ACID[2] }); }
    if (big) { // a crown: ropes of it thrown up and out, and a green burst
      const M = v.many(24); for (let i = 0; i < M; i++) { const a = (i / M) * TAU + R() * 0.3, c = Math.cos(a), s = Math.sin(a), o = q * (0.55 + R() * 0.5), k = 0.75 + R() * 0.45, d = q * (0.1 + R() * 0.4); v.emit('drop', { x: x + c * d, y: y + 0.2, z: z + s * d, vx: c * o, vy: 4.5 + R() * 4.5, vz: s * o, life: 1.05, s0: 0.2 + R() * 0.26, s1: 0.12, grav: 12, r: ACID[0] * k, g: ACID[1] * k, b: ACID[2], delay: R() * 0.05 }); }
      for (let i = v.many(10); i > 0; i--) { const a = R() * TAU, d = Math.sqrt(R()) * q * 0.6, c = Math.cos(a), s = Math.sin(a); this.puff(x + c * d, y + 0.4, z + s * d, [0.36, 0.66, 0.08], q * 0.16, q * 0.42, 0.7, 0.62, c * 1.5, 3 + R() * 2.5, s * 1.5, R() * 0.05, 2); }
    }
    for (let i = v.many(big ? 15 : 3); i > 0; i--) { const a = R() * TAU, d = Math.sqrt(R()) * q * 0.85; this.puff(x + Math.cos(a) * d, y + 0.25, z + Math.sin(a) * d, i % 3 ? [0.42, 0.6, 0.2] : [0.62, 0.72, 0.5], 0.3, big ? 2 : 0.8, big ? 1.7 : 0.7, 0.3, 0, 0.7 + R() * 0.8, 0, big ? R() * 1.6 : 0, 0.6); }
    this.glow(x, y + 0.4, z, [0.4, 0.9, 0.1], q * 0.7, q * 1.4, 0.35, 0.3);
  }
  /** The Scarab's beam meets something: fire, sparks and a burn. */
  burn(x: number, y: number, z: number, dx: number, dz: number, k: number) {
    const v = this.v; v.emit('fire', { x, y: y + 0.3, z, vy: 0.8, life: 0.5, s0: 0.9 * k, s1: 2 * k, rot: R() * TAU, a: 0.9 }); v.mark('scorch', x, y, z, 1.2 * k, 1.9 * k, 7, 0.8);
    v.sparks(TP.set(x, y + 0.4, z), TN.set(-dx * 0.5, 0.86, -dz * 0.5), TD.set(dx, -0.4, dz), v.reduceFlash ? 0.5 : 1); for (let i = v.many(3 * k); i > 0; i--) v.emit('tongue', { x: x + (R() - 0.5) * 1.4 * k, y, z: z + (R() - 0.5) * 1.4 * k, vy: 0.4, life: 0.6 + R() * 0.7, s0: 0.5 + R() * 0.4, s1: 0.15, a: 0.8, delay: R() * 0.25 });
    this.puff(x, y + 0.6, z, [0.1, 0.09, 0.085], 0.5, 1.8 * k, 1.3, 0.5, 0, 1.6, 0);
  }

  // -------------------------------------------------------- the attack itself, frame by frame
  /** `s.p0` to `s.p` of one monster's attack has just gone by. */
  run(b: Body, s: Track, prey: () => Prey | null, far: number) {
    const p0 = s.p0, p = s.p; if (p <= p0 || far > (b.L > 1.6 ? 90 : 46)) return; const near = far < 26;
    const on = (t: number) => p0 < t && p >= t, rate = (n: number, from: number, till: number) => { const m = near ? n * (this.v.tier === 'low' ? 0.45 : this.v.tier === 'medium' ? 0.7 : 1) : n * 0.3, lo = Math.max(p0, from), hi = Math.min(p, till); return hi > lo ? Math.min(12, Math.floor((hi - from) * m) - Math.floor((lo - from) * m)) : 0; };
    const ca = Math.cos(b.a), sa = Math.sin(b.a), X = (f: number, q = 0) => b.x + ca * f - sa * q, Z = (f: number, q = 0) => b.z + sa * f + ca * q, L = b.L, H = b.H, sd = s.side, back = sd < 0;
    const hit = (t: number, k: number, up = 0.6) => { if (!on(t)) return false; if (!b.mine && t < 0.2) { if (this.tokens < 1) return false; this.tokens--; } this.stats.hits++; const q = prey(); if (q) { const dx = q.x - b.x, dz = q.z - b.z, d = Math.hypot(dx, dz) || 1; this.wound(q, dx / d, dz / d, up, b.mine ? k : k * 0.7, near && (b.mine || R() < 0.3)); } return true; };
    const cut = (f: number, y: number, r: number, tilt: number, bk: boolean, c: C3 = [0.9, 0.92, 0.95], n = 1, al = 0.62, life = 0.19) => { if (near) this.st.add(X(f), b.y + y, Z(f), b.a, r, tilt, bk, c, n, life, al); };
    const kick = (f: number, r: number, n: number, a = 0.4) => this.ringDust(X(f), b.y, Z(f), r, n, a);
    switch (s.k) {
      case 'bite': if (hit(0.045, 0.9)) { cut(L * 0.35, H * 0.62, L * 0.62, -0.9 * sd, back, undefined, 1, 0.5, 0.15); cut(L * 0.35, H * 0.4, L * 0.55, 0.8 * sd, !back, undefined, 1, 0.4, 0.15); } break;
      case 'claws': if (hit(0.04, 1.1)) cut(L * 0.1, H * 0.62, L * 1.25, 0.62 * sd, back, [0.95, 0.9, 0.85], 3, 0.8, 0.2); if (hit(0.28, 0.6)) cut(L * 0.1, H * 0.55, L * 1.15, -0.55 * sd, !back, [0.95, 0.9, 0.85], 3, 0.65, 0.18); break;
      case 'gore': if (hit(0.05, 1.2, 2.6)) { cut(L * 0.3, H * 0.75, L * 1.0, 1.35, back, [0.95, 0.9, 0.82], 2, 0.6, 0.2); kick(-L * 0.4, L * 0.6, 4, 0.34); } if (on(0.42)) kick(L * 0.4, L * 0.6, 5, 0.3); break;
      case 'punch': if (hit(0.05, 0.9)) { cut(0.1, H * 0.7, 1.05, 0.2 * sd, back, [0.95, 0.8, 0.5], 1, 0.55); const q = prey(); if (q) this.glow(q.x, q.y, q.z, [1, 0.72, 0.3], 0.25, 0.8, 0.1, 0.45); } break;
      case 'maul': if (hit(0.07, 1.5, 1.2)) { cut(L * 0.4, H * 0.55, L * 0.72, -0.8 * sd, back, [0.8, 0.95, 0.6], 1, 0.6, 0.22); this.drops(X(L * 0.9), b.y + H * 0.4, Z(L * 0.9), 9, ACID, ca * 2, 1.4, sa * 2, 3, 0.07); } if (on(0.24)) this.drops(X(L * 0.9), b.y + H * 0.42, Z(L * 0.9), 6, ACID, 0, 0.4, 0, 2, 0.06); break;
      case 'stab': for (const t of [0.12, 0.31]) if (hit(t, 1.1, 1)) { const q = t < 0.2 ? sd : -sd; cut(L * 0.3, H * 0.45, L * 0.75, 1.1 * q, q < 0, [0.95, 0.86, 0.7], 1, 0.6, 0.16); const x = X(L * 0.95, q * L * 0.3), z = Z(L * 0.95, q * L * 0.3), y = this.ground(x, z); this.ringDust(x, y, z, 0.9, 6, 0.4); this.v.mark('crack', x, y, z, 0.8, 1.3, 5, 0.8, 0x3a2a1a); } break;
      case 'club': if (hit(0.07, 1.7, 1.6)) { cut(L * 0.2, H * 0.42, Math.max(2, L * 1.7), 0.35, false, [0.9, 0.84, 0.72], 1, 0.75, 0.26); const x = X(L * 1.5, -L * 0.5), z = Z(L * 1.5, -L * 0.5), y = this.ground(x, z); this.ringDust(x, y, z, 1.6, 9, 0.5); this.v.mark('crack', x, y, z, 1.4, 2.4, 6, 0.85, 0x3a2a1a); this.drops(x, y + 0.2, z, 12, EARTH, 0, 4.4, 0, 3.4, 0.12, 0.8, 13); } break;
      case 'arms': if (hit(0.06, 1.3)) { cut(L * 0.2, H * 0.6, Math.max(1.6, L * 1.5), 0.55 * sd, back, [0.45, 0.75, 0.25], 2, 0.75, 0.24); cut(L * 0.2, H * 0.55, Math.max(1.5, L * 1.35), -0.6 * sd, !back, [0.5, 0.7, 0.25], 1, 0.6, 0.22); this.drops(X(L * 1.2), b.y + H * 0.55, Z(L * 1.2), 9, LEAF, ca * 1.5, 1.2, sa * 1.5, 4, 0.1, 1, 4); } break;
      case 'feed': if (hit(0.06, 1.4, 1)) { cut(L * 0.3, H * 0.62, Math.max(1.3, L * 1.1), 0.75 * sd, back, SILK, 2, 0.65); cut(L * 0.3, H * 0.52, Math.max(1.2, L), -0.7 * sd, !back, SILK, 2, 0.5); } break;
      case 'fangs': if (hit(0.1, 1.8, 1.4)) { this.drops(X(3), b.y + 1.6, Z(3), 14, SLIME, ca * 2, 1.6, sa * 2, 4.5, 0.09); kick(2.6, 1.6, 7, 0.4); } break;
      case 'bomb': if (on(0.01)) { this.bay(b, 5); } break;
      case 'ram': if (on(0.01)) { const x = X(L * 0.9), z = Z(L * 0.9), y = b.y; this.v.sparks(TP.set(x, y, z), TN.set(-ca, 0.4, -sa).normalize(), TD.set(ca, 0, sa), this.v.reduceFlash ? 0.5 : 1); this.ringDust(x, y - 0.4, z, 2, 10, 0.5); this.glow(x, y, z, [1, 0.8, 0.5], 0.8, 2.4, 0.12, 0.5); const q = prey(); if (q) this.wound(q, ca, sa, 2.4, 1.8, true); } break;

      case 'skitter': if (on(0.05)) { kick(-L * 0.5, Math.max(0.9, L), 9, 0.42); this.drops(X(-L * 0.6), b.y + 0.15, Z(-L * 0.6), 7, EARTH, -ca * 3, 2.4, -sa * 3, 2, 0.08, 0.6, 12); } for (let i = rate(26, 0.08, 1.05); i > 0; i--) { const q = (R() - 0.5) * L * 1.5; this.puff(X(-L * (0.5 + R() * 0.5), q), b.y + 0.15, Z(-L * (0.5 + R() * 0.5), q), DUST, 0.2 + L * 0.1, 0.7 + L * 0.45, 0.7, 0.38, -ca * 1.4, 0.55, -sa * 1.4); } if (on(1.1)) kick(L * 0.4, Math.max(0.8, L * 0.8), 7, 0.36); break;
      case 'pounce': if (on(0.05)) { kick(-L * 0.4, 1.3, 11, 0.46); this.drops(X(-L * 0.5), b.y + 0.1, Z(-L * 0.5), 9, EARTH, -ca * 3, 3, -sa * 3, 2.4, 0.09, 0.7, 12); } for (let i = rate(38, 0.1, 0.36); i > 0; i--) this.puff(X(-L * 0.6, (R() - 0.5) * L), b.y + 0.7 + R() * 0.8, Z(-L * 0.6, (R() - 0.5) * L), DUST, 0.12, 0.42, 0.4, 0.2, 0, -0.3, 0); if (on(0.2)) cut(-L * 0.1, H + 0.6, L * 1.2, 1.2 * sd, back, [0.95, 0.9, 0.85], 3, 0.5, 0.24);
        if (on(0.4)) { kick(L * 0.3, 1.8, 14, 0.52); cut(L * 0.2, H * 0.5, L * 1.35, 0.4 * sd, back, [0.95, 0.9, 0.85], 3, 0.8); this.v.mark('crack', X(L * 0.6), b.y, Z(L * 0.6), 1.2, 2.1, 5, 0.75, 0x3a2a1a); this.drops(X(L * 0.6), b.y + 0.1, Z(L * 0.6), 9, EARTH, ca, 3.4, sa, 3.4, 0.1, 0.7, 13); const q = prey(); if (q) this.wound(q, ca, sa, 1.2, 1.3, near); } break;
      case 'charge': if (on(0.1)) kick(-L * 0.6, L, 8, 0.4); for (let i = rate(40, 0.14, 1.42); i > 0; i--) { const q = (R() < 0.5 ? -1 : 1) * L * (0.35 + R() * 0.3), f = -L * (0.4 + R() * 0.6); this.puff(X(f, q), b.y + 0.2, Z(f, q), i % 3 ? DUST : SOIL, 0.35, 1.5, 0.95, 0.46, -ca * 1.8 - sa * q * 0.6, 0.9, -sa * 1.8 + ca * q * 0.6); if (R() < 0.6) this.drops(X(f, q), b.y + 0.15, Z(f, q), 1, EARTH, -ca * 3.4, 3.2, -sa * 3.4, 2, 0.11, 0.7, 12); }
        for (let i = rate(20, 0.22, 1.35); i > 0; i--) { const q = (R() - 0.5) * L * 1.7; this.v.emit('smoke', { x: X(L * 1.1, q), y: b.y + H * (0.2 + R() * 0.7), z: Z(L * 1.1, q), vx: -ca * 5, vz: -sa * 5, vy: 0.2, life: 0.24, s0: 0.1, s1: 0.3, a: 0.7, r: 0.85, g: 0.82, b: 0.76, drag: 0.5 }); } if (on(1.5)) kick(L * 0.7, L * 1.3, 12, 0.5); break;

      case 'lay': if (on(0.2)) { const x = X(-L * 1.05), z = Z(-L * 1.05), y = this.ground(x, z); this.v.mark('splash', x, y, z, 0.5, 1.9, 7, 0.9, 0xa8641a); this.drops(x, y + H * 0.35, z, 18, ICHOR, -ca * 1.6, 2, -sa * 1.6, 3.4, 0.09, 0.8); for (let i = this.v.many(6); i > 0; i--) this.puff(x + (R() - 0.5), y + 0.3, z + (R() - 0.5), [0.7, 0.6, 0.42], 0.3, 1.2, 1.1, 0.34, 0, 0.7, 0, R() * 0.4); this.glow(x, y + 0.4, z, [1, 0.62, 0.15], 0.5, 1.6, 0.35, 0.35); } for (let i = rate(10, 0.25, 0.9); i > 0; i--) this.drops(X(-L), b.y + H * 0.35, Z(-L), 1, ICHOR, 0, 0, 0, 0.6, 0.06); break;
      case 'hatch': for (let i = rate(16, -0.8, 0); i > 0; i--) { const a = R() * TAU; this.glow(b.x + Math.cos(a) * L * 0.6, b.y + H * 0.4, b.z + Math.sin(a) * L * 0.6, [1, 0.6, 0.15], 0.1, 0.5, 0.3, 0.4); }
        if (on(0.12)) { const N = 5; for (let i = 0; i < N; i++) { const a = (i / N) * TAU + 0.4, d = L * 1.1, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d, y = this.ground(x, z); this.drops(b.x + Math.cos(a) * L * 0.5, b.y + H * 0.4, b.z + Math.sin(a) * L * 0.5, 7, ICHOR, Math.cos(a) * 3.4, 3, Math.sin(a) * 3.4, 2.4, 0.09, 0.8); this.puff(x, y + 0.35, z, [0.72, 0.62, 0.44], 0.4, 1.7, 1.1, 0.4, Math.cos(a), 0.7, Math.sin(a), 0.06); if (i < 3) this.v.mark('splash', x, y, z, 0.4, 1.7, 6, 0.85, 0xa8641a); } this.glow(b.x, b.y + H * 0.5, b.z, [1, 0.62, 0.15], L * 0.8, L * 2.2, 0.3, 0.35); } break;
      case 'smoke': { const hx = X(0.95, -0.35), hz = Z(0.95, -0.35), hy = b.y + H * 0.66; if (on(0.2) || on(0.5)) { this.glow(hx, hy, hz, [1, 0.6, 0.2], 0.3, 1.1, 0.16, 0.5); for (let i = this.v.many(5); i > 0; i--) this.v.emit('tongue', { x: hx + ca * R() * 0.6, y: hy - 0.15, z: hz + sa * R() * 0.6, vx: ca * 2.6, vy: 0.4, vz: sa * 2.6, life: 0.26, s0: 0.35 + R() * 0.25, s1: 0.1, a: 0.85 }); }
        for (let i = rate(46, 0.2, 0.85); i > 0; i--) { const w = (R() - 0.5) * 0.5; this.puff(hx, hy, hz, i % 4 ? [0.72, 0.64, 0.5] : [0.5, 0.44, 0.35], 0.25, 1.9, 1.15, 0.5, (ca - sa * w) * (7 + R() * 3), 0.4 + (R() - 0.5), (sa + ca * w) * (7 + R() * 3), 0, 1.6); if (R() < 0.35) this.v.emit('glow', { x: hx, y: hy, z: hz, vx: ca * 5 + (R() - 0.5) * 3, vy: 1.4 + R(), vz: sa * 5 + (R() - 0.5) * 3, life: 0.8, s0: 0.07, s1: 0.03, r: 1, g: 0.55, b: 0.15, er: 0.6, eg: 0.1, eb: 0.02, drag: 1.4 }); } break; }
      case 'bees': { const hx = X(0.5, -0.45), hz = Z(0.5, -0.45), hy = b.y + H * 0.98; if (on(0.18)) { this.glow(hx, hy, hz, [1, 0.75, 0.2], 0.4, 1.9, 0.22, 0.5); this.v.mark('ring', b.x, b.y, b.z, 0.6, 2.6, 0.4, 0.3, 0xffc040); this.drops(hx, hy, hz, 10, ICHOR, ca * 1.4, 1, sa * 1.4, 3.6, 0.05, 0.9, 5); } for (let i = rate(46, 0.16, 0.8); i > 0; i--) { const a = R() * TAU; this.v.emit('drop', { x: hx + Math.cos(a) * 0.35, y: hy + (R() - 0.5) * 0.4, z: hz + Math.sin(a) * 0.35, vx: ca * 3 - Math.sin(a) * 3, vy: 0.7 + R(), vz: sa * 3 + Math.cos(a) * 3, life: 0.75, s0: 0.085, s1: 0.06, drag: 1.2, ...(i % 2 ? { r: 0.85, g: 0.5, b: 0.03 } : { r: 0.06, g: 0.04, b: 0.02 }) }); } break; }

      case 'wall': if (on(0.02)) { const a = s.act, x0 = a.x == null ? X(6) : a.x * this.S, z0 = a.y == null ? Z(6) : a.y * this.S, dir = Math.atan2(z0 - b.z, x0 - b.x), W = 9; for (let i = 0; i < W; i++) { const o = (i / (W - 1) - 0.5) * 6, x = x0 - Math.sin(dir) * o, z = z0 + Math.cos(dir) * o, y = this.ground(x, z), d = 0.06 + Math.abs(o) * 0.05; for (let j = this.v.many(2); j > 0; j--) this.puff(x + (R() - 0.5) * 0.6, y + 0.2, z + (R() - 0.5) * 0.6, SOIL, 0.35, 1.5, 0.95, 0.55, 0, 1.8, 0, d); this.drops(x, y + 0.1, z, 4, i % 2 ? EARTH : LEAF, 0, 4, 0, 2.6, 0.12, 0.85, 12, d * 2); if (i % 4 === 0) this.v.mark('crack', x, y, z, 1, 2.4, 8, 0.8, 0x3a2a1a); } } if (on(0.02)) this.hands(b, 0.45); break;
      case 'road': if (on(0.02)) { this.hands(b, 0.45); for (let i = 0; i < 12; i++) { const f = L + 1 + i * 1.5, w = (i % 2 ? 1 : -1) * 0.9, x = X(f, w), z = Z(f, w), y = this.ground(x, z); this.puff(x, y + 0.2, z, DUST, 0.35, 1.4, 0.8, 0.45, -sa * w, 1, ca * w, 0.05 + i * 0.035); this.drops(x, y + 0.1, z, 3, i % 3 ? LEAF : EARTH, -sa * w * 2, 2.8, ca * w * 2, 2, 0.1, 0.8, 10, i * 0.07); } } break;

      case 'acid': { const mx = X(L * 0.95), mz = Z(L * 0.95), my = b.y + H * 0.46; for (let i = rate(34, -0.7, 0); i > 0; i--) { const a = R() * TAU, d = 1.2 + R() * 0.8; this.v.emit('drop', { x: mx + Math.cos(a) * d, y: my + Math.sin(a) * d, z: mz + (R() - 0.5), vx: -Math.cos(a) * d * 3, vy: -Math.sin(a) * d * 3, vz: 0, life: 0.32, s0: 0.05, s1: 0.13, r: ACID[0], g: ACID[1], b: ACID[2] }); } for (let i = rate(8, -0.7, 0.1); i > 0; i--) this.glow(mx, my, mz, [0.45, 1, 0.12], 0.4, 1.4, 0.24, 0.4);
        for (let i = rate(120, 0, 0.42); i > 0; i--) { const w = (R() - 0.5) * 0.55, v = 10 + R() * 5, k = 0.7 + R() * 0.6; this.v.emit('drop', { x: mx, y: my, z: mz, vx: (ca - sa * w) * v, vy: 1.6 + R() * 2.4, vz: (sa + ca * w) * v, life: 0.85, s0: 0.13 + R() * 0.15, s1: 0.1, grav: 9, r: ACID[0] * k, g: ACID[1] * k, b: ACID[2] }); if (i % 3 === 0) this.puff(mx, my, mz, [0.45, 0.66, 0.2], 0.4, 1.9, 0.8, 0.34, (ca - sa * w) * v * 0.8, 1, (sa + ca * w) * v * 0.8, 0, 1); } for (let i = rate(12, 0.45, 1.1); i > 0; i--) this.drops(mx, my - 0.1, mz, 1, ACID, 0, 0, 0, 0.8, 0.08); break; }
      case 'rain': { const mx = X(L * 0.6), mz = Z(L * 0.6), my = b.y + H * 0.95; for (let i = rate(18, -0.6, 0); i > 0; i--) this.glow(mx, my, mz, [0.45, 1, 0.12], 0.3, 1.2, 0.22, 0.35); for (let i = rate(90, 0.02, 0.72); i > 0; i--) { const w = (R() - 0.5) * 5, w2 = (R() - 0.5) * 5, k = 0.7 + R() * 0.6; this.v.emit('drop', { x: mx, y: my, z: mz, vx: ca * 5 + w, vy: 13 + R() * 6, vz: sa * 5 + w2, life: 1.2, s0: 0.12 + R() * 0.15, s1: 0.08, grav: 11, r: ACID[0] * k, g: ACID[1] * k, b: ACID[2] }); if (i % 4 === 0) this.puff(mx, my, mz, [0.45, 0.64, 0.22], 0.5, 2.2, 1.1, 0.3, ca * 3 + w * 0.5, 7, sa * 3 + w2 * 0.5); } break; }
      case 'laser': case 'sweep': { const mx = X(L * 0.86), mz = Z(L * 0.86), my = b.y + H * 0.745, w = s.act.wind || 0.25; for (let i = rate(46, -w, 0); i > 0; i--) { const a = R() * TAU, d = 1.6; this.v.emit('streak', { x: mx - sa * Math.cos(a) * d, y: my + Math.sin(a) * d, z: mz + ca * Math.cos(a) * d, vx: sa * Math.cos(a) * d * 4, vy: -Math.sin(a) * d * 4, vz: -ca * Math.cos(a) * d * 4, life: 0.24, s0: 0.05, s1: 0.03, r: 1, g: 0.35, b: 0.15 }); } for (let i = rate(16, -w, 0); i > 0; i--) { const k = Math.min(1, 1 + p / w); this.glow(mx, my, mz, [1, 0.26, 0.1], 0.3 + k * 0.5, 0.5 + k * 1.3, 0.14, 0.3 + 0.35 * k); }
        const till = s.k === 'sweep' ? 1.05 : 0.02; if (on(0.005)) { this.glow(mx, my, mz, [1, 0.6, 0.35], 1.2, 3, 0.18, 0.6); kick(-L * 0.4, L, 9, 0.42); this.v.mark('scorch', X(L * 1.6), this.ground(X(L * 1.6), Z(L * 1.6)), Z(L * 1.6), 1.4, 1.9, 6, 0.6); } for (let i = rate(26, 0, till); i > 0; i--) { this.glow(mx, my, mz, [1, 0.45, 0.2], 0.9, 1.5, 0.1, 0.5); this.v.emit('streak', { x: mx, y: my, z: mz, vx: ca * 6 + (R() - 0.5) * 8, vy: R() * 5, vz: sa * 6 + (R() - 0.5) * 8, life: 0.35, s0: 0.05, s1: 0.02, grav: 9, r: 1, g: 0.55, b: 0.25 }); } for (let i = rate(9, till + 0.1, till + 0.9); i > 0; i--) this.puff(mx, my, mz, [0.3, 0.28, 0.27], 0.2, 0.9, 1, 0.34, 0, 1.2, 0); break; }

      case 'smash': for (let i = rate(14, -0.35, 0); i > 0; i--) this.drops(X(L, -L * 0.6), b.y + H * 1.05, Z(L, -L * 0.6), 1, EARTH, 0, 0, 0, 1, 0.08, 0.7); if (on(0)) cut(L * 0.3, H * 0.62, H * 0.62, 1.4, true, [0.9, 0.84, 0.72], 1, 0.7, 0.2); break;
      case 'rings': for (const t of [0.01, 0.36, 0.71]) if (on(t)) this.ringDust(b.x, b.y, b.z, 5 + t * 5, 16, 0.5); break;
      case 'split': if (on(0)) kick(L, 2.4, 10, 0.5); break;
      case 'throw': { const hx = X(L * 0.7, L * 0.8), hz = Z(L * 0.7, L * 0.8), gy = this.ground(hx, hz); if (on(0.2)) { this.ringDust(hx, gy, hz, 1.7, 9, 0.5); this.v.mark('crack', hx, gy, hz, 1.2, 2.6, 8, 0.85, 0x3a2a1a); this.drops(hx, gy + 0.1, hz, 14, EARTH, 0, 4, 0, 3.4, 0.13, 0.9, 12); this.chips(hx, gy + 0.3, hz, 0x6a5a44, 6, 0.9); } for (let i = rate(22, 0.3, 0.8); i > 0; i--) this.drops(hx, b.y + 1 + (p - 0.3) * 6, hz, 1, EARTH, 0, 0, 0, 1.4, 0.08, 0.8, 12); if (on(0.86)) { cut(L * 0.1, H * 0.85, H * 0.6, 1.35, true, [0.9, 0.84, 0.72], 1, 0.7, 0.22); for (let i = this.v.many(6); i > 0; i--) this.puff(X(L * 0.6, L * 0.6), b.y + H * 1.05, Z(L * 0.6, L * 0.6), DUST, 0.5, 1.6, 0.8, 0.4, ca * 5 + (R() - 0.5) * 2, 0.6, sa * 5 + (R() - 0.5) * 2); kick(0, L * 0.9, 7, 0.36); } break; }
      case 'web': if (on(0.05)) { const hx = X(L * 0.9, -0.5), hz = Z(L * 0.9, -0.5), hy = b.y + H * 0.68; this.silk(hx, hy, hz, ca, sa, 16, 9); this.glow(hx, hy, hz, SILK, 0.3, 1.1, 0.13, 0.3); this.puff(hx, hy, hz, SILK, 0.3, 1.2, 0.5, 0.35, ca * 2, 0.2, sa * 2); } break;
      case 'storm': for (let i = rate(20, -0.45, 0); i > 0; i--) { const a = R() * TAU; this.puff(b.x + Math.cos(a) * 1.4, b.y + 0.3 + R() * H * 0.6, b.z + Math.sin(a) * 1.4, SILK, 0.2, 0.6, 0.4, 0.3, -Math.sin(a) * 4, 0.6, Math.cos(a) * 4); } if (on(0.01)) { for (let i = 0; i < 9; i++) { const a = b.a + (i / 9) * TAU; this.silk(b.x + Math.cos(a), b.y + H * 0.6, b.z + Math.sin(a), Math.cos(a), Math.sin(a), 5, 10); } this.v.mark('ring', b.x, b.y, b.z, 1, 7, 0.45, 0.35, 0xdfe8ff); kick(0, 2.4, 10, 0.4); }
        for (let i = rate(34, 0, 0.6); i > 0; i--) { const a = R() * TAU, h = R() * H; this.puff(b.x + Math.cos(a) * 1.8, b.y + h, b.z + Math.sin(a) * 1.8, SILK, 0.25, 0.9, 0.55, 0.3, -Math.sin(a) * 6, 1, Math.cos(a) * 6); } if (on(0.62)) kick(0, 2.6, 12, 0.46); break;

      case 'lash': if (on(0.02)) { cut(1, 2.4, 4.6, 1.35, true, [0.7, 0.3, 0.28], 1, 0.6, 0.24); for (const f of [4, 8, 12]) this.drops(X(f, R() - 0.5), this.ground(X(f), Z(f)) + 0.4, Z(f, R() - 0.5), 8, SLIME, ca * 2, 3, sa * 2, 4, 0.09); this.v.mark('splash', X(7), this.ground(X(7), Z(7)), Z(7), 1, 3, 7, 0.85, 0x7c0a0c); } break;
      case 'shed': if (on(0.02)) { const N = 6; for (let i = 0; i < N; i++) { const a = (i / N) * TAU + R(), c = Math.cos(a), z = Math.sin(a); this.drops(b.x + c, b.y + 0.9, b.z + z, 8, SLIME, c * 3.4, 3, z * 3.4, 2.6, 0.1); this.puff(b.x + c * 1.8, b.y + 0.4, b.z + z * 1.8, [0.36, 0.05, 0.05], 0.4, 1.7, 0.7, 0.42, c * 2, 0.7, z * 2); if (i % 2) this.v.mark('splash', b.x + c * 2, this.ground(b.x + c * 2, b.z + z * 2), b.z + z * 2, 0.7, 2.2, 7, 0.85, 0x7c0a0c); } } break;
      case 'erupt': for (let i = rate(24, -0.8, 0); i > 0; i--) { const a = R() * TAU, d = 1 + R() * 1.6; this.puff(b.x + Math.cos(a) * d, b.y + 0.15, b.z + Math.sin(a) * d, DUST, 0.3, 1, 0.6, 0.36, 0, 0.9, 0); this.drops(b.x + Math.cos(a) * d, b.y + 0.1, b.z + Math.sin(a) * d, 1, EARTH, 0, 2.2, 0, 1.4, 0.09, 0.5, 12); } if (on(0)) { kick(0, 3, 12, 0.5); this.drops(b.x, b.y + 1, b.z, 16, SLIME, 0, 5, 0, 5, 0.1, 0.9); } break;
      case 'carpet': for (let i = 0; i < 6; i++) if (on(i * 0.24 + 0.01)) this.bay(b, 4); break;
      case 'bombs': for (let i = 0; i < 16; i += 2) if (on(i * 0.09 + 0.01)) this.bay(b, 3); break;
      case 'drop': if (on(0.06)) { this.bay(b, 5); this.drops(b.x, b.y - H * 0.4, b.z, 16, ICHOR, 0, -1.5, 0, 4, 0.1, 1, 9); for (let i = this.v.many(6); i > 0; i--) this.puff(b.x + (R() - 0.5) * 1.6, b.y - H * 0.5, b.z + (R() - 0.5) * 1.6, [0.7, 0.6, 0.42], 0.4, 1.7, 1.1, 0.4, 0, -1.8, 0); this.glow(b.x, b.y - H * 0.4, b.z, [1, 0.62, 0.15], 0.8, 2.4, 0.3, 0.35); } break;
    }
  }
  /** Leaves and green light off raised vine arms. */
  private hands(b: Body, w: number) { const ca = Math.cos(b.a), sa = Math.sin(b.a); for (const q of [-1, 1]) { const x = b.x + ca * 0.4 - sa * q * Math.max(1, b.L * w * 2), z = b.z + sa * 0.4 + ca * q * Math.max(1, b.L * w * 2), y = b.y + b.H * 0.85; this.glow(x, y, z, [0.5, 1, 0.25], 0.4, 1.4, 0.3, 0.35); this.drops(x, y, z, 8, LEAF, 0, 0.6, 0, 3, 0.1, 1.2, 3); } }
  private silk(x: number, y: number, z: number, dx: number, dz: number, n: number, v: number) { for (let i = this.v.many(n); i > 0; i--) { const w = (R() - 0.5) * 0.6, k = v * (0.6 + R() * 0.7); this.v.emit('drop', { x, y, z, vx: (dx - dz * w) * k, vy: (R() - 0.3) * 2.2, vz: (dz + dx * w) * k, life: 0.45 + R() * 0.25, s0: 0.05 + R() * 0.05, s1: 0.03, grav: 4, drag: 1.4, r: SILK[0], g: SILK[1], b: SILK[2], a: 0.9 }); } }
  /** The blimp's bomb bay lets something go. b.y = its middle. */
  private bay(b: Body, n: number) { const y = b.y - b.H * 0.5, k = Math.max(1, b.L * 0.3); for (let i = this.v.many(n + 3); i > 0; i--) { const a = R() * TAU, c = Math.cos(a), s = Math.sin(a); this.puff(b.x + c * 0.4 * k, y, b.z + s * 0.4 * k, [0.8, 0.78, 0.74], 0.4 * k, 1.5 * k, 0.9, 0.5, c * 2 * k, -1.2, s * 2 * k); } this.glow(b.x, y, b.z, [1, 0.7, 0.35], 0.5 * k, 1.6 * k, 0.12, 0.45); }

  /** What something thrown leaves behind it in the air: `n` = pieces a second. */
  trail(k: 'rock' | 'bomb' | 'spit' | 'shell' | 'bee' | 'fire', x: number, y: number, z: number, dt: number) {
    if (k === 'bee' || k === 'shell') return;
    if (k === 'fire') { const low = this.v.tier === 'low', one = (x1: number, y1: number, z1: number) => this.v.emit('fire', { x: x1, y: y1, z: z1, vx: (R() - 0.5) * 1.5, vy: 0.6 + R(), vz: (R() - 0.5) * 1.5, life: 0.28 + R() * 0.2, s0: 1.3, s1: 0.5, rot: R() * TAU, spin: (R() - 0.5) * 6, a: 0.9 }); for (let i = this.v.many(Math.min(6, Math.ceil(dt * (low ? 40 : 90)))); i > 0; i--) one(x + (R() - 0.5) * 0.7, y + (R() - 0.5) * 0.7, z + (R() - 0.5) * 0.7); return; } // t275
    if (R() > dt * (k === 'rock' ? 40 : 26) * (this.v.tier === 'low' ? 0.4 : 1)) return;
    if (k === 'rock') { this.puff(x + (R() - 0.5), y + (R() - 0.5), z + (R() - 0.5), DUST, 0.6, 1.5, 0.75, 0.34, 0, 0, 0); this.drops(x, y, z, 1, EARTH, 0, 0, 0, 2.4, 0.1, 0.8, 12); }
    else if (k === 'bomb') this.puff(x, y + 0.3, z, [0.3, 0.29, 0.29], 0.16, 0.6, 0.6, 0.4, 0, 0.2, 0);
    else this.drops(x, y, z, 1, ACID, 0, 0, 0, 0.8, 0.07, 0.6);
  }
}
const TP = new THREE.Vector3(), TN = new THREE.Vector3(), TD = new THREE.Vector3();
