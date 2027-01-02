// Instagram reel tech systems (a) Effects: the particles of first person (an Effekseer-style pool on the GPU). Rewritten in t292:
//  - Everything that flies, burns or smokes is one list, kept in one pool and drawn from far to near in one or two draws (it was ten, and up to 190 with the bullet holes,
//    puffs, wisps and marks that had a mesh each). What is off screen, too small to see or lost in the fog is not sent to the graphics card at all.
//  - Fire, smoke and thrown earth are moving pictures from a gas simulation (vfxArt.ts), lit by the sun, the sky and the blasts themselves (vfxMat.ts).
//  - On High and Ultra they have a pass of their own (fxPass.ts): soft against everything they touch, and the light of a blast falls on what stands round it.
import * as THREE from 'three';
import { cosmeticRandom, hexColor, mixColor, popStyle, rgb } from '../core/combatFx';
import type { EnemyData } from '../core/types';
import { CELL, loadSheets, smallSheet } from './vfxArt';
import { FXU, FX_LIGHTS, FxBatch, fxMaterial } from './vfxMat';
import { FX_LAYER, FX_MIRROR_LAYER, type Wave } from './fxPass';

export type VfxTier = 'high' | 'medium' | 'low';
const CAPS: Record<VfxTier, number> = { high: 1400, medium: 800, low: 380 };
const MARKS: Record<VfxTier, number> = { high: 20, medium: 20, low: 8 }, HOLES: Record<VfxTier, number> = { high: 60, medium: 40, low: 20 };

// ------------------------------------------------------------------ particle kinds
const enum K { Fire, Glow, Tongue, Streak, Smoke, Drop, Dust, Ball, Dirt, Flame, Piece, Pop, Muzzle, Tracer, Wisp }
/** which moving picture (its number in the shader), 0 = the small sheet */
const ART: Record<K, number> = { [K.Fire]: 1, [K.Ball]: 1, [K.Smoke]: 2, [K.Dust]: 2, [K.Dirt]: 3, [K.Flame]: 4, [K.Tongue]: 4, [K.Wisp]: 5, [K.Glow]: 0, [K.Streak]: 0, [K.Drop]: 0, [K.Piece]: 0, [K.Pop]: 0, [K.Muzzle]: 0, [K.Tracer]: 0 };
const ZERO = { vx: 0, vy: 0, vz: 0, s0: 0.5, rot: 0, spin: 0, r: 1, g: 1, b: 1, a: 1, drag: 0, grav: 0, f0: 0, f1: 15, delay: 0, er: -1, eg: 0, eb: 0, follow: 0, /** height of the floor under it */ gy: -1e9, /** how much it keeps of its fall when it meets that floor (0: goes through) */ bounce: 0, /** one of several: may sit out when smoke covers the screen */ spare: 0, /** how hot it burns / how bright it shines; 0 = as its kind does */ hot: 0, /** carried about by eddies */ wob: 0, /** leaves smoke behind: seconds between puffs */ trail: 0 };
/** How many times over smoke and fire may cover the whole screen in one frame, counting what is really painted. Past that, fewer puffs are drawn and each is thicker: the cloud looks the same, and the worst moment of a big fight costs little more than the moment before. */
const FILL: Record<VfxTier, number> = { high: 3, medium: 1.1, low: 0.7 }, THIN: Partial<Record<K, boolean>> = { [K.Smoke]: true, [K.Dust]: true, [K.Wisp]: true };
type P = typeof ZERO & { k: K; x: number; y: number; z: number; t: number; life: number; s1: number; id: number; flip: number; next: number; d: number };
const KEYS = Object.keys(ZERO) as (keyof typeof ZERO)[];
type Born = Partial<Omit<P, 't' | 'id' | 'd' | 'next'>> & { k: K; x: number; y: number; z: number; life: number };

/** t257: ring = a wave of light, scorch = burnt ground, crack = broken ground, splash = something wet, wave = dust driven outward */
export type DecalKind = 'ring' | 'scorch' | 'crack' | 'splash';
interface Decal { x: number; y: number; z: number; rot: number; nx: number; ny: number; nz: number; r: number; g: number; b: number; t: number; life: number; r0: number; r1: number; kind: DecalKind | 'hole'; a: number }
export type VfxKind = 'fire' | 'glow' | 'tongue' | 'streak' | 'smoke' | 'drop' | 'dust' | 'stone' | 'wisp';
const KIND: Record<VfxKind, K> = { fire: K.Fire, glow: K.Glow, tongue: K.Tongue, streak: K.Streak, smoke: K.Smoke, drop: K.Drop, /** smoke, thick at once: thrown up by a blow */ dust: K.Dust, /** a tumbling stone (give f0: 2) */ stone: K.Piece, /** a thin thread, as from a hot barrel */ wisp: K.Wisp };
export type VfxPart = { x: number; y: number; z: number; life: number } & Partial<Omit<P, 'k' | 't' | 'd' | 'next' | 'id'>>;
interface Light { x: number; y: number; z: number; w: number; r: number; g: number; b: number; t: number; life: number }
interface Flame { x: number; y: number; z: number; s: number; seen: number; smoke: number; ember: number; cards: P[] }

const Q = Math.random, TAU = Math.PI * 2, BINS = 256, WIND = { x: 0.75, z: 0.35 }, COL = new THREE.Color();

export class Vfx3D {
  readonly group = new THREE.Group();
  /** Fire and smoke (or everything, where there is no soft pass); then what is small and sharp; then what lies on the ground. */
  readonly soft: FxBatch; readonly sharp: FxBatch; readonly ground: FxBatch; readonly depthMat: THREE.ShaderMaterial; private plain: THREE.ShaderMaterial; private twins: THREE.Mesh[] = [];
  /** lists kept elsewhere (the Beekeeper's smoke), drawn with the fire and smoke */ readonly more: FxBatch[] = [];
  private ps: P[] = []; private pool: P[] = []; private decals: Decal[] = []; private holes: Decal[] = []; private hi = 0;
  readonly cap: number; private lowK: number; private bins = new Uint16Array(BINS + 1); private bin: Uint8Array; private order: Uint16Array;
  /** Follows the Reduce flashing setting, including changes made while effects are alive. */
  reduceFlash = false;
  /** the soft pass, when there is one; the sea's height (m); how the land lies */
  pass: { readonly ready: boolean } | null = null; inPass = false; sea = -1e9; floor: ((x: number, z: number) => number) | null = null; /** the sea's mirror wants what it can see too */ mirror = false;
  /** for the soft pass: pressure waves on their way, and hot air */ readonly waves: Wave[] = []; readonly hazes: { x: number; y: number; z: number; r: number }[] = [];
  private lights: Light[] = []; private lampPool: Light[] = []; private eye = new THREE.Vector3(0, -1e6, 0); private clock = 0;
  private flames = new Map<number, Flame>();
  /** 0.15..1: the share of the puffs that is drawn (see FILL) */ private keep = 1; /** painted by the lists kept elsewhere (screens) */ extra = 0;
  /** Counters for tests. */
  stats = { explosions: 0, sparks: 0, arcs: 0, flames: 0, spawned: 0, pops: 0, bombs: 0, muzzles: 0, tracers: 0, impacts: 0, /** of the last frame: sent to the card, left out, draws, milliseconds */ drawn: 0, hidden: 0, draws: 0, ms: 0, /** screens covered by smoke and fire, all told */ fill: 0 };
  tier: VfxTier;
  constructor(scene: THREE.Scene, tier: VfxTier, touch: boolean) {
    this.tier = touch && tier === 'high' ? 'medium' : tier; const lite = touch || this.tier === 'low'; smallSheet(lite); this.sheets = loadSheets(lite);
    this.cap = CAPS[this.tier]; this.lowK = this.tier === 'low' ? 0.45 : this.tier === 'medium' ? 0.7 : 1; this.bin = new Uint8Array(this.cap); this.order = new Uint16Array(this.cap);
    this.plain = fxMaterial('plain', lite); this.depthMat = fxMaterial('soft');
    this.soft = new FxBatch(this.cap * 2, this.plain, 'fx-soft'); this.sharp = new FxBatch(this.cap * 2, this.plain, 'fx-sharp'); this.ground = new FxBatch(MARKS[this.tier] + HOLES[this.tier], fxMaterial('ground'), 'fx-ground'); this.ground.mesh.renderOrder = 2; this.sharp.mesh.renderOrder = 9;
    this.group.name = 'vfx3d'; this.group.add(this.ground.mesh, this.soft.mesh, this.sharp.mesh); scene.add(this.group);
    if (this.tier === 'high') { const m = fxMaterial('mirror'); for (const b of [this.soft, this.sharp]) { const t = b.twin(m, b.mesh.name + '-mirror'); t.layers.set(FX_MIRROR_LAYER); t.userData.mirror = true; t.visible = false; this.twins.push(t); scene.add(t); } }
  }
  /** The simulated pictures are on their way; done when they are here. */
  readonly sheets: Promise<void>;
  /** A list of its own for something big that isn't made of particles. */
  cloud(cap: number, name: string) { const b = new FxBatch(cap, this.plain, name); b.mesh.renderOrder = 4; this.group.add(b.mesh); this.more.push(b); return b; }
  /** towards the sun (or the moon) */ get sunDir(): THREE.Vector3 { return FXU.uSun.value; }
  /** The light of the moment: sun (or moon), sky, ground, fog. */
  sky(sun: THREE.DirectionalLight, dir: THREE.Vector3, hemi: THREE.HemisphereLight | undefined, fog: THREE.Fog | null, env: number) {
    const U = FXU, k = (hemi?.intensity ?? 0.8) / Math.PI; U.uSun.value.copy(dir); U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI); if (hemi) { U.uSky.value.copy(hemi.color).multiplyScalar(k + env * 0.35); U.uEarth.value.copy(hemi.groundColor).multiplyScalar(k + env * 0.3); }
    if (fog) { U.uFog.value.set(fog.near, fog.far); U.uFogCol.value.copy(fog.color); }
  }
  get live() { return this.ps.length; }
  /** t296: all of it gone at once (you were away; what was in the air then is long over). Holes and burnt patches stay. */
  clear() {
    for (const p of this.ps) { p.id = -1; p.follow = 0; this.pool.push(p); } this.ps.length = 0; this.lampPool.push(...this.lights); this.lights.length = this.waves.length = this.hazes.length = 0; this.torches.clear(); this.flames.clear(); this.decals = this.decals.filter((d) => d.kind !== 'ring'); FXU.uLn.value = 0;
  }
  get liveDecals() { return this.decals.length; }
  get liveHoles() { let n = 0; for (const h of this.holes) if (h.t < h.life) n++; return n; }

  private spawn(p: Born): P {
    let q: P; if (this.ps.length >= this.cap) { // full: whatever is nearest its end among the oldest makes room, smoke first
      let worst = -1; q = this.ps[0]; const n = Math.min(this.ps.length, 96); for (let i = 0; i < n; i++) { const o = this.ps[i], w = o.follow || o.k === K.Flame ? -2 : o.t / o.life + (ART[o.k] === 2 ? 0.5 : 0); if (w > worst) { worst = w; q = o; } }
    } else { q = this.pool.pop() ?? ({} as P); this.ps.push(q); }
    for (const k of KEYS) q[k] = p[k] ?? ZERO[k];
    q.k = p.k; q.x = p.x; q.y = p.y; q.z = p.z; q.t = 0; q.life = p.life; q.s1 = p.s1 ?? q.s0; q.id = ++this.stats.spawned; q.flip = p.flip ?? (Q() < 0.5 ? -1 : 1); q.next = q.trail; return q;
  }
  /** t257: for effects put together elsewhere (attackFx.ts). `many` = how many this device draws of `n`. */
  many(n: number) { return Math.max(1, Math.round(n * this.lowK)); }
  emit(kind: VfxKind, p: VfxPart) { this.spawn({ ...p, k: KIND[kind] }); }
  mark(kind: DecalKind, x: number, y: number, z: number, r0: number, r1: number, life: number, a: number, color = 0xffffff) { this.decal(kind, x, y, z, r0, r1, life, a, color); }
  private decal(kind: Decal['kind'], x: number, y: number, z: number, r0: number, r1: number, life: number, a: number, color = 0xffffff) {
    if (kind === 'scorch') { const o = this.decals.find((q) => q.kind === 'scorch' && (q.x - x) ** 2 + (q.z - z) ** 2 < (0.45 * Math.max(r1, q.r1)) ** 2 && Math.abs(q.y - y) < 1); if (o) { if (o.r1 < r1) { o.r1 = r1; o.r0 = Math.max(o.r0, r1 * 0.85); } o.t = Math.min(o.t, 0.5); o.life = Math.max(o.life, life); return; } } // burnt already: it is not burnt twice
    const d = this.decals.length >= MARKS[this.tier] ? this.decals.shift()! : ({} as Decal); COL.setHex(color); let nx = 0, ny = 1, nz = 0;
    if (this.floor && r1 > 0.5) { const e = Math.min(1.5, r1 * 0.35), f = this.floor; nx = f(x - e, z) - f(x + e, z); nz = f(x, z - e) - f(x, z + e); ny = 2 * e; const l = Math.hypot(nx, ny, nz), m = f(x, z); nx /= l; ny /= l; nz /= l; if (ny < 0.8 || Math.abs(f(x - e, z) + f(x + e, z) - 2 * m) + Math.abs(f(x, z - e) + f(x, z + e) - 2 * m) > e * 0.3) { nx = nz = 0; ny = 1; } } // (on a slope it leans with the slope; at the edge of a cliff or wall it lies flat)
    Object.assign(d, { x, y: y + (kind === 'ring' ? 0.07 : 0.04), z, rot: Q() * TAU, nx, ny, nz, r: COL.r, g: COL.g, b: COL.b, t: 0, life, r0, r1, kind, a }); this.decals.push(d);
  }
  /** A bullet's hole in ground or wall. */
  hole(p: THREE.Vector3, n: THREE.Vector3, size: number, life = 9) { // (lifted a little: the drawn triangles don't match the height function exactly)
    const s = size * (0.8 + Q() * 0.5), d = this.holes[this.hi] ?? ({} as Decal); this.holes[this.hi] = d; this.hi = (this.hi + 1) % HOLES[this.tier]; Object.assign(d, { x: p.x + n.x * 0.05, y: p.y + n.y * 0.05, z: p.z + n.z * 0.05, rot: Q() * TAU, nx: n.x, ny: n.y, nz: n.z, r: 1, g: 1, b: 1, t: 0, life, r0: s, r1: s, kind: 'hole', a: 0.9 });
  }
  /** Light thrown on smoke, and on High on everything round it. `w` = how far it is still strong (m). */
  light(x: number, y: number, z: number, w: number, r: number, g: number, b: number, life: number) {
    const l = this.lights.length >= 14 ? this.lights.shift()! : this.lampPool.pop() ?? ({} as Light); l.x = x; l.y = y; l.z = z; l.w = w; l.r = r; l.g = g; l.b = b; l.t = 0; l.life = life; this.lights.push(l);
  }
  /** A light that burns for as long as it is asked for, every frame, under the same number. */
  torch(id: number, x: number, y: number, z: number, w: number, r: number, g: number, b: number) {
    let l = this.torches.get(id); if (!l || l.t >= l.life || !this.lights.includes(l)) { this.light(x, y, z, w, r, g, b, 0.12); l = this.lights[this.lights.length - 1]; if (this.torches.size > 40) this.torches.clear(); this.torches.set(id, l); } l.x = x; l.y = y; l.z = z; l.w = w; l.r = r; l.g = g; l.b = b; l.t = 0; l.life = 0.12;
  }
  private torches = new Map<number, Light>();
  /** For clouds kept elsewhere: how thick puff `i` of a cloud is drawn when smoke covers the screen (0: it sits out). A cloud keeps at least a third (a quarter on weak phones). */
  share(i: number, a: number) { const k = Math.max(this.tier === 'low' ? 0.25 : 0.35, this.keep), h = (i * 0.618034) % 1; return k > 0.995 ? a : h > k ? 0 : (1 - (1 - Math.min(0.98, a)) ** (1 / k)) * Math.min(1, (k - h) * 12); }
  /** 0.35..1: how much of a thing is worth making, by how far away it is and how much is going on */
  private worth(x: number, y: number, z: number) { const d = Math.hypot(x - this.eye.x, y - this.eye.y, z - this.eye.z), f = this.ps.length / this.cap; return Math.max(0.35, Math.min(1, 1.25 - d / 130)) * (f > 0.75 ? 0.45 : f > 0.5 ? 0.75 : 1); }

  /** Explosion: white flash, a fireball that rolls up into dark smoke, earth (or water) thrown up in a crown, dust driven outward, sparks that bounce,
   *  lumps that trail smoke, a wave of pressure, a burnt patch. r in metres; gy = ground height under it. */
  explosion(x: number, y: number, z: number, r: number, fire: boolean, dim = 1, gy = y - 0.2) {
    this.stats.explosions++;
    const R = Math.min(7, Math.max(0.6, r)), K0 = this.lowK * this.worth(x, y, z), n = (k: number) => Math.max(1, Math.round(k * K0)), lowGy = Math.max(gy, this.sea), wet = gy < this.sea + 0.1, low = y - lowGy < Math.max(1.2, R * 0.9), yc = Math.max(y, lowGy + R * 0.3), big = R > 1.5;
    const white = dim < 1 ? 0.5 : 1; gy = lowGy;
    this.light(x, yc + R * 0.5, z, 1.6 + R * 1.7, 17 * white, 9.5 * white, 4 * white, 0.35 + R * 0.06); if (fire) this.light(x, yc + R * 0.7, z, 1.2 + R * 1.3, 7 * white, 2.6 * white, 0.7 * white, 0.9 + R * 0.12);
    this.spawn({ k: K.Glow, x, y: yc, z, life: 0.11, s0: R * 2.6, s1: R * 4.2, r: 1, g: 0.86, b: 0.62, a: 0.75 * white, hot: 5 });
    this.spawn({ k: K.Muzzle, x, y: yc, z, life: 0.07, s0: R * 2.2, s1: R * 3, rot: Q() * TAU, hot: 7, a: white, f0: 1 });
    // the fireball: one that does the work, and smaller ones out of step with it, so no two blasts look the same
    const life = (fire ? 1.6 : 1.15) + R * 0.16; this.spawn({ k: K.Ball, x, y: yc + R * 0.35, z, life, s0: R * 2.4, s1: R * 2.9, rot: (Q() - 0.5) * 0.7, spin: (Q() - 0.5) * 0.25, vy: R * 0.34, drag: 0.4, hot: white, gy });
    const lobes = n(fire ? 4 : 2); for (let i = 0, a = Q() * TAU; i < lobes; i++, a += TAU / lobes) { const c = Math.cos(a), s = Math.sin(a), d = R * (0.35 + Q() * 0.3); this.spawn({ k: K.Ball, spare: 1, x: x + c * d, y: yc + R * (0.1 + Q() * 0.55), z: z + s * d, vx: c * R * 0.55, vy: R * (0.25 + Q() * 0.45), vz: s * R * 0.55, drag: 1.3, life: life * (0.6 + Q() * 0.3), s0: R * (1.3 + Q() * 0.6), s1: R * (1.7 + Q() * 0.7), rot: (Q() - 0.5) * 1.6, spin: (Q() - 0.5) * 0.5, delay: Q() * 0.07, hot: white, gy }); }
    // what stays hanging: dark smoke that climbs, pales and goes with the wind
    for (let i = n(fire ? 6 : 4); i > 0; i--) { const a = Q() * TAU, d = R * Q() * 0.5, l = 0.75 + Q() * 0.5; this.spawn({ k: K.Smoke, x: x + Math.cos(a) * d, y: yc + R * (0.5 + Q() * 0.7), z: z + Math.sin(a) * d, vx: Math.cos(a) * R * 0.22, vy: R * (0.35 + Q() * 0.4), vz: Math.sin(a) * R * 0.22, life: 1.5 + Q() * 1.3 + R * 0.2, s0: R * 1.3, s1: R * (2.5 + Q()), rot: Q() * TAU, spin: (Q() - 0.5) * 0.35, drag: 0.7, delay: 0.45 + Q() * 0.5, a: 0.5, r: 0.11 * l, g: 0.1 * l, b: 0.095 * l, er: 0.3, eg: 0.29, eb: 0.28, gy }); }
    if (low) { // the ground answers
      const E = wet ? [0.8, 0.9, 0.95] : [0.3, 0.235, 0.16], D = wet ? [0.85, 0.93, 0.97] : [0.5, 0.42, 0.31], h = R * (wet ? 4.6 : 4.2) * (this.tier === 'low' ? 0.78 : this.tier === 'medium' ? 0.9 : 1);
      this.spawn({ k: K.Dirt, spare: this.tier === 'high' ? 0 : 1, x, y: gy + h * 0.47, z, life: 1.5 + R * 0.12, s0: h, s1: h * 1.12, grav: R * 0.16, r: E[0], g: E[1], b: E[2], gy });
      if (big && this.tier === 'high') this.spawn({ k: K.Dirt, spare: 1, x: x + (Q() - 0.5) * R * 0.5, y: gy + h * 0.33, z: z + (Q() - 0.5) * R * 0.5, life: 1.2 + R * 0.1, s0: h * 0.62, s1: h * 0.75, grav: R * 0.14, r: E[0] * 1.25, g: E[1] * 1.25, b: E[2] * 1.25, delay: 0.05, flip: Q() < 0.5 ? 1 : -1, gy });
      const N = n(9), a0 = Q() * TAU; for (let i = 0; i < N; i++) { const a = a0 + (i / N) * TAU, c = Math.cos(a), s = Math.sin(a), v = R * (2.4 + Q() * 1.1); this.spawn({ k: K.Dust, x: x + c * R * 0.4, y: gy + R * 0.16, z: z + s * R * 0.4, vx: c * v, vy: 0.25 + Q() * 0.3, vz: s * v, life: 1.1 + Q() * 0.7 + R * 0.08, s0: R * 0.5, s1: R * (1.5 + Q() * 0.5), rot: Q() * TAU, spin: (Q() - 0.5) * 0.7, drag: 2.7, a: 0.55, r: D[0], g: D[1], b: D[2], gy }); }
      for (let i = n(wet ? 22 : 12); i > 0; i--) { const a = Q() * TAU, o = R * (0.5 + Q() * 1.5), up = R * (1.5 + Q() * 1.6) + 2; this.spawn({ k: K.Drop, x: x + Math.cos(a) * R * 0.2, y: gy + 0.2, z: z + Math.sin(a) * R * 0.2, vx: Math.cos(a) * o, vy: up, vz: Math.sin(a) * o, life: up / 5 + 0.2, s0: 0.05 + Q() * 0.03 * R, s1: 0.04, grav: 11, r: E[0], g: E[1], b: E[2], gy, bounce: wet ? 0 : 0.25 }); }
      this.decal('ring', x, gy, z, R * 0.5, R * 2.1, 0.38, 0.55 * dim); if (R >= 0.9 && !wet) this.decal('scorch', x, gy, z, R * 1.6, R * 1.9, 12, 0.9);
    }
    // sparks that bounce, embers that float, lumps on fire that leave a trail
    for (let i = n(22); i > 0; i--) { const a = Q() * TAU, e = Q() * 1.25 + 0.12, v = R * (2.2 + Q() * 4) + 2; this.spawn({ k: K.Streak, x, y: yc, z, vx: Math.cos(a) * Math.cos(e) * v, vy: Math.sin(e) * v + R, vz: Math.sin(a) * Math.cos(e) * v, life: 0.5 + Q() * 0.8, s0: 0.045 + R * 0.014, s1: 0.015, grav: 9.8, drag: 0.8, r: 1, g: 0.66, b: 0.3, a: white, gy, bounce: 0.38 }); }
    if (fire) for (let i = n(12); i > 0; i--) { const a = Q() * TAU, v = R * (0.5 + Q() * 1.1); this.spawn({ k: K.Glow, x, y: yc + R * 0.4, z, vx: Math.cos(a) * v, vy: R * (0.8 + Q()) + 0.6, vz: Math.sin(a) * v, life: 1.4 + Q() * 1.6, s0: 0.05 + R * 0.016, s1: 0.02, grav: 0.5, drag: 0.9, wob: 5, r: 1, g: 0.5, b: 0.14, er: 0.7, eg: 0.1, eb: 0.02, a: white, gy }); }
    if (big && this.tier !== 'low') for (let i = n(4); i > 0; i--) { const a = Q() * TAU, o = R * (0.9 + Q() * 1.3), up = R * (1.1 + Q() * 0.9) + 3; this.spawn({ k: K.Piece, x, y: yc, z, vx: Math.cos(a) * o, vy: up, vz: Math.sin(a) * o, life: 1 + Q() * 0.5, s0: 0.1 + R * 0.035, s1: 0.08, f0: 2, rot: Q() * TAU, spin: (Q() - 0.5) * 14, grav: 9.8, r: 0.07, g: 0.06, b: 0.055, trail: 0.065, hot: fire ? 1 : 0, gy, bounce: 0.3 }); }
    if (big && this.waves.length < 6) this.waves.push({ x, y: yc, z, r: R * 0.3, k: Math.min(1, 0.35 + R * 0.12) * dim });
  }

  /** Bullet / metal hit: hot impact flash, ricochet sparks as streaks that bounce, a little dust. */
  sparks(p: THREE.Vector3, n: THREE.Vector3, dir: THREE.Vector3, dim = 1) {
    this.stats.sparks++; const f = this.worth(p.x, p.y, p.z), N = Math.max(3, Math.round((this.tier === 'low' ? 5 : this.tier === 'medium' ? 9 : 15) * f)), k = -2 * (dir.x * n.x + dir.y * n.y + dir.z * n.z), rx = dir.x + n.x * k, ry = dir.y + n.y * k, rz = dir.z + n.z * k, gy = n.y > 0.5 ? p.y : this.floor?.(p.x, p.z) ?? p.y - 3;
    const x = p.x + n.x * 0.05, y = p.y + n.y * 0.05, z = p.z + n.z * 0.05;
    this.spawn({ k: K.Glow, x, y, z, life: 0.07, s0: 0.3, s1: 0.6, r: 1, g: 0.78, b: 0.42, a: 0.8 * dim, hot: 3 }); this.spawn({ k: K.Muzzle, x, y, z, life: 0.05, s0: 0.2, s1: 0.34, rot: Q() * TAU, a: dim, hot: 4, f0: 1 }); this.light(x + n.x * 0.15, y + n.y * 0.15, z + n.z * 0.15, 0.55, 3.2 * dim, 1.9 * dim, 0.8 * dim, 0.09);
    for (let i = 0; i < N; i++) { let vx = rx * 0.45 + n.x * 0.7 + (Q() - 0.5) * 1.2, vy = ry * 0.45 + n.y * 0.7 + (Q() - 0.3) * 1.2, vz = rz * 0.45 + n.z * 0.7 + (Q() - 0.5) * 1.2; const v = (3 + Q() * Q() * 11) / (Math.hypot(vx, vy, vz) || 1); vx *= v; vy *= v; vz *= v; this.spawn({ k: K.Streak, x, y, z, vx, vy, vz, life: 0.2 + Q() * Q() * 0.7, s0: 0.026, s1: 0.009, grav: 12, drag: 1.5, r: 1, g: 0.72, b: 0.34, a: dim, gy, bounce: 0.4 }); }
    for (let i = this.tier === 'low' ? 1 : 2; i > 0; i--) { const v = 0.5 + Q() * 1.1; this.spawn({ k: K.Dust, x: x + n.x * 0.06, y: y + n.y * 0.06, z: z + n.z * 0.06, vx: n.x * v + (Q() - 0.5) * 0.4, vy: n.y * v + 0.2, vz: n.z * v + (Q() - 0.5) * 0.4, life: 0.7 + Q() * 0.5, s0: 0.16, s1: 0.75, rot: Q() * TAU, spin: Q() - 0.5, drag: 2.2, a: 0.42, r: 0.55, g: 0.5, b: 0.42 }); }
  }

  private followed = new WeakMap<object, { p: P; id: number }>();

  /** Balloon burst at its actual 3D position. Balloon bombs reuse the existing explosion. */
  balloonPop(x: number, y: number, z: number, d: EnemyData, layer = false, cause = 'normal', gy = y - 1.3, shredsOnly = false) {
    const q = cosmeticRandom, style = popStyle(d);
    const R = style === 'blimp' ? Math.min(3.2, Math.max(1.6, d.radius / 16)) : Math.max(0.55, d.radius / 14 * 0.72);
    this.stats.pops++;
    if (style === 'bomb' && !shredsOnly) {
      this.stats.bombs++;
      this.explosion(x, y, z, 1.6, true, this.reduceFlash ? 0.45 : 1, gy);
    }
    const col = hexColor(d.color), light = mixColor(col, '#ffffff', 0.55);
    const [cr, cg, cb] = rgb(col), [lr, lg, lb] = rgb(light);
    if (!shredsOnly) {
      this.spawn({ k: K.Pop, x, y, z, life: style === 'blimp' ? 0.38 : 0.25, s0: R * 1.2, s1: R * 3.2, r: lr, g: lg, b: lb, a: 0.9 });
      this.spawn({ k: K.Glow, x, y, z, life: 0.1, s0: R * 1.4, s1: R * 2.3, r: cr, g: cg, b: cb, a: 0.55 });
      if (style !== 'bomb' && this.tier !== 'low') this.spawn({ k: K.Dust, x, y, z, vy: 0.5, life: style === 'blimp' ? 1.3 : 0.6, s0: R * 1.1, s1: R * 2.6, rot: q() * TAU, a: 0.28, r: lr * 0.6, g: lg * 0.6, b: lb * 0.6 }); // the breath that was in it
    }
    const load = this.ps.length / this.cap;
    const base = style === 'blimp' ? 22 : layer ? 7 : 12;
    const n = Math.max(2, Math.round(base * this.lowK * (load > 0.8 ? 0.35 : load > 0.55 ? 0.65 : 1)));
    const hard = style === 'metal' || style === 'ceramic';
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + q() * 0.6, up = -0.3 + q() * 1.2, sp = R * (3 + q() * 3.5);
      const confetti = !hard && style !== 'bomb' && i % 3 === 2;
      let c: [number, number, number] = confetti ? [lr, lg, lb] : [cr, cg, cb];
      if (!confetti && cause === 'ice') c = [0.75, 0.93, 1];
      else if (!confetti && cause === 'burn' && i % 2) c = [0.28, 0.23, 0.2];
      const size = R * (confetti ? 0.32 : 0.45) * (0.75 + q() * 0.5);
      this.spawn({ k: K.Piece, x: x + Math.cos(a) * R * 0.2, y, z: z + Math.sin(a) * R * 0.2,
        vx: Math.cos(a) * sp, vy: up * sp + 0.8, vz: Math.sin(a) * sp,
        life: (hard ? 0.5 : 0.7) + q() * 0.35, s0: size, s1: size * 0.7,
        rot: q() * 6.28, spin: (q() - 0.5) * 12, r: c[0], g: c[1], b: c[2], a: 1,
        drag: 2.6, grav: hard ? 7 : 2.6, wob: hard ? 0 : 9, f0: hard ? 2 : confetti ? 1 : 0, gy, bounce: 0.15 });
    }
    if (!shredsOnly && load < 0.8 && (style === 'metal' || cause === 'shock' || cause === 'ice' || cause === 'burn')) {
      const c = rgb(cause === 'ice' ? '#bfefff' : cause === 'burn' ? '#ff8a2a' : cause === 'shock' ? '#fff27a' : '#dce6f2');
      for (let i = 0; i < Math.max(2, Math.round(4 * this.lowK)); i++)
        this.spawn({ k: K.Streak, x, y, z, vx: (q() - 0.5) * 6, vy: q() * 4, vz: (q() - 0.5) * 6, life: 0.25 + q() * 0.2, s0: 0.035, s1: 0.012, grav: 6, r: c[0], g: c[1], b: c[2] });
    } else if (!shredsOnly && load < 0.8 && style === 'ceramic') {
      this.spawn({ k: K.Smoke, x, y, z, life: 0.6, s0: R * 0.5, s1: R * 1.5, a: 0.3, r: 0.8, g: 0.76, b: 0.68 });
    }
  }

  /** Tower / troop muzzle flash in the world: burning gas at the barrel, a puff, and its light on what stands near. */
  muzzle(a: THREE.Vector3, b: THREE.Vector3, col = '#ffd784', heavy = false) {
    this.stats.muzzles++; const energy = !/^#(ffd784|ffe08a|fff6d0|ffb35a|ffe9a0|ffc45a|ffb84a)$/i.test(col), [r, g, bl] = rgb(col), size = (heavy ? 1.9 : 1) * (0.85 + cosmeticRandom() * 0.3), dim = this.reduceFlash ? 0.5 : 1;
    this.spawn({ k: K.Muzzle, x: a.x, y: a.y, z: a.z, life: heavy ? 0.1 : 0.06, s0: size, s1: size * 0.7, rot: cosmeticRandom() * TAU, r: energy ? r : 1, g: energy ? g : 1, b: energy ? bl : 1, hot: 5, f0: energy ? 0 : 1 });
    const L = a.distanceTo(b) || 1, dx = (b.x - a.x) / L, dy = (b.y - a.y) / L, dz = (b.z - a.z) / L; // the burning gas shoots on ahead of the barrel: from the side it is long, from the front a star
    if (!energy && this.tier !== 'low' && this.ps.length < this.cap * 0.75) for (let i = 1; i <= (heavy ? 3 : 2); i++) this.spawn({ k: K.Muzzle, x: a.x + dx * size * i * 0.17, y: a.y + dy * size * i * 0.17, z: a.z + dz * size * i * 0.17, life: (heavy ? 0.09 : 0.05) - i * 0.006, s0: size * (0.9 - i * 0.16), s1: size * (0.7 - i * 0.13), rot: cosmeticRandom() * TAU, hot: 4, f0: 1 });
    this.spawn({ k: K.Glow, x: a.x, y: a.y, z: a.z, life: 0.08, s0: size * 1.1, s1: size * 1.6, r, g, b: bl, a: 0.5, hot: 2.4 }); if (this.worth(a.x, a.y, a.z) > 0.6) this.light(a.x, a.y, a.z, heavy ? 2.6 : 1.3, r * 5 * dim, g * 4 * dim, bl * 2.6 * dim, 0.08);
    if (energy || this.ps.length > this.cap * 0.75 || (!heavy && (this.tier === 'low' || cosmeticRandom() < 0.5))) return;
    for (let i = heavy ? this.many(4) : 1; i > 0; i--) { const v = heavy ? 1.5 + cosmeticRandom() * 4 : 1.2; this.spawn({ k: K.Smoke, x: a.x + dx * 0.3, y: a.y + dy * 0.3, z: a.z + dz * 0.3, vx: dx * v, vy: dy * v + 0.4, vz: dz * v, drag: 2, life: heavy ? 1.3 : 0.8, s0: heavy ? 0.5 : 0.25, s1: heavy ? 2 : 0.9, rot: cosmeticRandom() * TAU, a: heavy ? 0.5 : 0.28, r: 0.55, g: 0.53, b: 0.5 }); }
  }

  /** Hitscan tracer or energy shot between two points. Stored as a ribbon: position = head, velocity = tail (not integrated). */
  tracer(a: THREE.Vector3, b: THREE.Vector3, col: number, width = 0.08, life = 0.12, travelling = true) {
    this.stats.tracers++; if (a.distanceTo(b) < 0.05) return;
    // f0 = 1: a short round racing along the line; 0: a whole energy beam.
    this.spawn({ k: K.Tracer, x: b.x, y: b.y, z: b.z, vx: a.x, vy: a.y, vz: a.z, life, s0: width, s1: width * 0.65, r: ((col >> 16) & 255) / 255, g: ((col >> 8) & 255) / 255, b: (col & 255) / 255, a: 0.95, f0: travelling ? 1 : 0 });
    if (!travelling) { const k = this.reduceFlash ? 1 : 2.4; this.light(b.x, b.y + 0.15, b.z, 1.2, ((col >> 16) & 255) / 255 * k, ((col >> 8) & 255) / 255 * k, (col & 255) / 255 * k, life); }
  }

  /** Travelling projectile tracer, refreshed in place while the projectile flies. */
  flightTracer(key: object, x: number, y: number, z: number, tx: number, ty: number, tz: number, col: number, width: number, alpha: number) {
    const old = this.followed.get(key); if (old && old.p.id === old.id && old.p.follow !== 0) { const p = old.p; p.x = x; p.y = y; p.z = z; p.vx = tx; p.vy = ty; p.vz = tz; p.follow = 1; p.t = 0; return; }
    this.stats.tracers++; const p = this.spawn({ k: K.Tracer, x, y, z, vx: tx, vy: ty, vz: tz, life: 1, s0: width, s1: width, r: ((col >> 16) & 255) / 255, g: ((col >> 8) & 255) / 255, b: (col & 255) / 255, a: alpha, f0: 2, follow: 1 }); this.followed.set(key, { p, id: p.id });
  }

  /** Light impact for towers and troops: a few sparks / chips and a small dust puff. */
  impact(x: number, y: number, z: number, col = '#ffe0a0', dust = false) {
    this.stats.impacts++; const q = cosmeticRandom, c = rgb(col), full = this.ps.length > this.cap * 0.75, far = this.worth(x, y, z) < 0.6;
    this.spawn({ k: K.Glow, x, y, z, life: 0.07, s0: 0.24, s1: 0.45, r: c[0], g: c[1], b: c[2], a: 0.7, hot: 2.5 });
    for (let i = full || far ? 1 : this.tier === 'low' ? 2 : 5; i > 0; i--) this.spawn({ k: dust ? K.Drop : K.Streak, x, y, z, vx: (q() - 0.5) * 5, vy: 1 + q() * 3, vz: (q() - 0.5) * 5, life: 0.18 + q() * 0.25, s0: dust ? 0.045 : 0.026, s1: 0.01, grav: 10, r: dust ? 0.5 : 1, g: dust ? 0.43 : 0.74, b: dust ? 0.32 : 0.4 });
    if (this.ps.length < this.cap * 0.65) this.spawn({ k: K.Dust, x, y: y + 0.08, z, vy: dust ? 1.1 : 0.7, drag: 1.5, life: dust ? 0.75 : 0.45, s0: 0.18, s1: dust ? 1 : 0.5, rot: q() * TAU, a: dust ? 0.5 : 0.25, r: dust ? 0.52 : c[0] * 0.5 + 0.15, g: dust ? 0.45 : c[1] * 0.5 + 0.15, b: dust ? 0.34 : c[2] * 0.5 + 0.15 });
  }
  /** A puff of one colour: dust, spray, ichor, breath. */
  puff(x: number, y: number, z: number, color: number, size: number, life: number, rise = 0.8) {
    COL.setHex(color); const k = 0.8; this.spawn({ k: K.Dust, x, y, z, vx: (Q() - 0.5) * 0.8, vy: rise * (0.6 + Q() * 0.6), vz: (Q() - 0.5) * 0.8, drag: 1.5, life: life * 1.25, s0: size * 1.3, s1: size * 3.9, rot: Q() * TAU, spin: (Q() - 0.5) * 0.8, a: 0.55, r: COL.r * k, g: COL.g * k, b: COL.b * k });
  }

  /** Electric arc from a to b: a bright flickering core with a glow sheath, side branches, and crackle sparks at the target. */
  arc(a: THREE.Vector3, b: THREE.Vector3, dim = 1) {
    this.stats.arcs++;
    const L = a.distanceTo(b), segs = Math.max(4, Math.min(14, Math.round(L / 0.7))), q = () => Math.random();
    const pts: THREE.Vector3[] = [a.clone()];
    const dir = b.clone().sub(a).normalize(), side = new THREE.Vector3(0, 1, 0).cross(dir); if (side.lengthSq() < 1e-4) side.set(1, 0, 0); side.normalize();
    const up = dir.clone().cross(side).normalize();
    const jit = Math.min(0.6, 0.12 + L * 0.06);
    for (let i = 1; i < segs; i++) { const t = i / segs; pts.push(a.clone().lerp(b, t).addScaledVector(side, (q() - 0.5) * 2 * jit).addScaledVector(up, (q() - 0.5) * 2 * jit)); }
    pts.push(b.clone());
    const life = 0.16;
    for (let i = 1; i < pts.length; i++) {
      const p0 = pts[i - 1], p1 = pts[i], len = p0.distanceTo(p1), m = p0.clone().add(p1).multiplyScalar(0.5);
      // store segment orientation later via velocity? Use rot computed in update from camera: keep world dir in vel fields.
      this.spawn({ k: K.Glow, x: m.x, y: m.y, z: m.z, life, s0: len * 1.15, s1: len * 1.15, r: 0.45, g: 0.75, b: 1, a: 0.55 * dim, vx: p1.x - p0.x, vy: p1.y - p0.y, vz: p1.z - p0.z, f0: -2 });
      this.spawn({ k: K.Glow, x: m.x, y: m.y, z: m.z, life: life * 0.8, s0: len * 1.05, s1: len * 1.05, r: 1, g: 1, b: 1, a: 0.95 * dim, vx: p1.x - p0.x, vy: p1.y - p0.y, vz: p1.z - p0.z, f0: -3 });
      if (i < pts.length - 1 && q() < 0.45 * this.lowK + 0.1) { // side branch
        const bl = 0.4 + q() * 0.9, bd = side.clone().multiplyScalar(q() < 0.5 ? 1 : -1).addScaledVector(up, (q() - 0.5) * 1.2).addScaledVector(dir, 0.4).normalize();
        const e = p1.clone().addScaledVector(bd, bl), mm = p1.clone().addScaledVector(bd, bl * 0.5);
        this.spawn({ k: K.Glow, x: mm.x, y: mm.y, z: mm.z, life: life * 0.7, s0: bl * 1.1, s1: bl * 1.1, r: 0.6, g: 0.85, b: 1, a: 0.6 * dim, vx: e.x - p1.x, vy: e.y - p1.y, vz: e.z - p1.z, f0: -2 });
      }
    }
    this.spawn({ k: K.Glow, x: b.x, y: b.y, z: b.z, life: 0.14, s0: 0.5, s1: 1.1, r: 0.7, g: 0.9, b: 1, a: 0.9 * dim, hot: 3 });
    this.light(b.x, b.y + 0.2, b.z, 1.6, 2.4 * dim, 4.2 * dim, 7 * dim, 0.16); this.light(pts[segs >> 1].x, pts[segs >> 1].y, pts[segs >> 1].z, 1.3, 1.2 * dim, 2.2 * dim, 4 * dim, 0.14);
    this.spawn({ k: K.Glow, x: a.x, y: a.y, z: a.z, life: 0.12, s0: 0.35, s1: 0.7, r: 0.7, g: 0.9, b: 1, a: 0.7 * dim, hot: 3 });
    const N = this.tier === 'low' ? 3 : 6;
    for (let i = 0; i < N; i++) this.spawn({ k: K.Streak, x: b.x, y: b.y, z: b.z, vx: (q() - 0.5) * 7, vy: q() * 4, vz: (q() - 0.5) * 7, life: 0.25 + q() * 0.35, s0: 0.026, s1: 0.01, grav: 9, r: 0.7, g: 0.9, b: 1, gy: b.y - 0.6, bounce: 0.4 });
  }

  /** Continuous fire on a burning body (keyed by uid). Call every frame while it burns; it dies down when not refreshed. */
  burning(id: number, x: number, y: number, z: number, s: number) {
    let f = this.flames.get(id); if (!f) { f = { x, y, z, s, seen: 0, smoke: Q(), ember: 0, cards: [] }; this.flames.set(id, f); } f.x = x; f.y = y; f.z = z; f.s = s; f.seen = this.clock;
  }
  /** Bodies and ground on fire: a few sheets of flame that stay with them and turn with the eye, a thread of smoke, embers, and light. */
  private burn(dt: number) {
    const max = this.tier === 'low' ? 6 : this.tier === 'medium' ? 12 : 24, per = this.tier === 'low' ? 1 : this.tier === 'medium' ? 2 : 3; let n = 0, l1 = 0, l2 = 0, a1: Flame | null = null, a2: Flame | null = null; this.hazes.length = 0;
    for (const [id, f] of this.flames) {
      if (f.seen < this.clock - dt - 1e-6) { this.flames.delete(id); continue; } if (n >= max) continue; n++;
      const d2 = (f.x - this.eye.x) ** 2 + (f.y - this.eye.y) ** 2 + (f.z - this.eye.z) ** 2, w = f.s / (d2 + 4); if (w > l1) { l2 = l1; a2 = a1; l1 = w; a1 = f; } else if (w > l2) { l2 = w; a2 = f; }
      const want = d2 > 1600 ? 1 : per; for (let i = 0; i < want; i++) {
        let p = f.cards[i]; if (!p || p.k !== K.Flame || p.rot !== id + i * 0.01 || p.t >= p.life) { p = f.cards[i] = this.spawn({ k: K.Flame, x: f.x, y: f.y, z: f.z, life: 0.3, rot: id + i * 0.01, f0: Q() * 32, s0: 1, a: 0 }); this.stats.flames++; }
        const q = i * 2.4 + id, h = f.s * (i ? 1.5 - i * 0.12 : 2); p.t = 0; p.a = Math.min(1, p.a + dt * 4); p.s0 = p.s1 = h; p.x = f.x + (i ? Math.cos(q) * f.s * 0.34 : 0); p.z = f.z + (i ? Math.sin(q) * f.s * 0.34 : 0); p.y = f.y + h * 0.42; p.f0 += dt * (26 + i * 3);
      }
      f.smoke += dt * (this.tier === 'low' ? 1.2 : 2.2); if (f.smoke >= 1) { f.smoke -= 1; this.spawn({ k: K.Smoke, x: f.x, y: f.y + f.s * 1.3, z: f.z, vx: (Q() - 0.5) * 0.3, vy: 1.1 + Q() * 0.5, vz: (Q() - 0.5) * 0.3, life: 1.8 + Q(), s0: f.s * 0.6, s1: f.s * 2.2, rot: Q() * TAU, spin: (Q() - 0.5) * 0.5, a: 0.34, r: 0.1, g: 0.095, b: 0.09, er: 0.26, eg: 0.25, eb: 0.24 }); }
      f.ember += dt * 7 * this.lowK; if (f.ember >= 1) { f.ember -= 1; this.spawn({ k: K.Glow, x: f.x + (Q() - 0.5) * f.s * 0.6, y: f.y + f.s * 0.5, z: f.z + (Q() - 0.5) * f.s * 0.6, vx: (Q() - 0.5) * 0.6, vy: 1.3 + Q(), vz: (Q() - 0.5) * 0.6, life: 0.7 + Q() * 0.9, s0: 0.05, s1: 0.015, wob: 5, r: 1, g: 0.5, b: 0.15 }); }
      if (this.hazes.length < 3 && d2 < 900) this.hazes.push({ x: f.x, y: f.y + f.s * 1.3, z: f.z, r: f.s * 1.1 });
    }
    const k = this.reduceFlash ? 0.7 : 0.85 + 0.15 * Math.sin(this.clock * 17) * Math.sin(this.clock * 23.7 + 1); if (a1) this.lamp(a1.x, a1.y + a1.s * 0.8, a1.z, 1 + a1.s * 1.3, 3 * k, 1.25 * k, 0.35 * k); if (a2) this.lamp(a2.x, a2.y + a2.s * 0.8, a2.z, 1 + a2.s * 1.3, 3 * k, 1.25 * k, 0.35 * k);
  }
  private lamp(x: number, y: number, z: number, w: number, r: number, g: number, b: number) {
    const i = FXU.uLn.value; if (i >= FX_LIGHTS) return; FXU.uLp.value[i].set(x, y, z, w); FXU.uLc.value[i].set(r, g, b); FXU.uLn.value = i + 1;
  }
  /** The strongest lights as seen from here; they die down as they age. */
  private shine(dt: number) {
    let w = 0; for (const l of this.lights) { l.t += dt; if (l.t >= l.life) this.lampPool.push(l); else this.lights[w++] = l; } this.lights.length = w; FXU.uLn.value = 0;
    for (let n = 0; n < FX_LIGHTS; n++) { let best: Light | null = null, top = 0.002; for (const l of this.lights) { if (l.t < 0) continue; const k = (1 - l.t / l.life) ** 2, v = (k * (l.r + l.g) * l.w * l.w) / (8 + (l.x - this.eye.x) ** 2 + (l.y - this.eye.y) ** 2 + (l.z - this.eye.z) ** 2); if (v > top && !this.taken.includes(l)) { top = v; best = l; } } if (!best) break; this.taken.push(best); const k = (1 - best.t / best.life) ** 2; this.lamp(best.x, best.y, best.z, best.w, best.r * k, best.g * k, best.b * k); } this.taken.length = 0;
  }
  private taken: Light[] = []; private get all() { return [...this.more, this.soft, this.sharp]; }

  update(dt: number, cam: THREE.Camera) {
    const t0 = performance.now(); this.clock += dt; this.eye.setFromMatrixPosition(cam.matrixWorld); this.shine(dt); this.burn(dt); this.move(dt); this.draw(cam as THREE.PerspectiveCamera); this.marks(dt);
    FXU.uDim.value = this.reduceFlash ? 0.5 : 1; for (let i = this.waves.length - 1; i >= 0; i--) { const w = this.waves[i]; w.r += dt * 26; w.k *= Math.exp(-dt * 7); if (w.k < 0.02) this.waves.splice(i, 1); } if (this.reduceFlash) this.waves.length = 0;
    this.stats.ms = performance.now() - t0;
  }
  private move(dt: number) {
    let w = 0; const ps = this.ps, n0 = ps.length;
    for (let i = 0; i < n0; i++) {
      const p = ps[i];
      if (p.follow) { if (p.follow < 0) { p.follow = 0; p.id = -1; this.pool.push(p); continue; } p.follow = -1; ps[w++] = p; continue; }
      if (p.delay > 0) { p.delay -= dt; ps[w++] = p; continue; }
      p.t += dt; if (p.t >= p.life) { p.id = -1; this.pool.push(p); continue; } ps[w++] = p; if (p.k === K.Tracer || p.k === K.Flame) continue;
      if (p.drag) { const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy *= k; p.vz *= k; }
      if (ART[p.k] && p.k !== K.Dirt) { const k = Math.min(1, dt * 0.45); p.vx += (WIND.x - p.vx) * k; p.vz += (WIND.z - p.vz) * k; } // the wind takes it
      if (p.wob) { p.vx += Math.sin(p.t * 6.1 + p.id) * p.wob * dt; p.vz += Math.cos(p.t * 5.3 + p.id * 1.7) * p.wob * dt; p.vy += Math.sin(p.t * 4.7 + p.id * 2.3) * p.wob * 0.4 * dt; }
      p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      if (p.bounce && p.y < p.gy + 0.02 && p.vy < 0) { p.y = p.gy + 0.02; p.vy *= -p.bounce; p.vx *= 0.6; p.vz *= 0.6; p.spin *= 0.5; if (p.vy < 0.4) { p.vy = 0; p.grav = 0; p.vx *= 0.3; p.vz *= 0.3; } }
      if (p.trail && (p.next -= dt) <= 0) { p.next = p.trail; if (ps.length < this.cap * 0.85) { const h = p.hot * Math.max(0, 1 - p.t * 2.2); this.spawn({ k: h > 0.15 ? K.Fire : K.Smoke, x: p.x, y: p.y, z: p.z, vy: 0.3, life: h > 0.15 ? 0.7 : 1, s0: p.s0 * 1.6, s1: p.s0 * 5, rot: Q() * TAU, a: 0.5, hot: h, r: 0.14, g: 0.13, b: 0.12, er: 0.3, eg: 0.29, eb: 0.28 }); } }
    }
    for (let i = n0; i < ps.length; i++) ps[w++] = ps[i]; ps.length = w; // (what the trails left)
  }
  /** Who is seen, sorted from far to near, written out for the graphics card. */
  private draw(cam: THREE.PerspectiveCamera) {
    const ps = this.ps, e = cam.matrixWorld.elements, P = cam.projectionMatrix.elements, ex = this.eye.x, ey = this.eye.y, ez = this.eye.z, crx = e[0], cry = e[1], crz = e[2], cux = e[4], cuy = e[5], cuz = e[6], fx = -e[8], fy = -e[9], fz = -e[10], tx = Math.hypot(1, 1 / P[0]), ty = Math.hypot(1, 1 / P[5]), ix = 1 / P[0], iy = 1 / P[5];
    const pass = (this.inPass = !!this.pass?.ready), far = FXU.uFog.value.y, tiny = 0.0011 * iy, bins = this.bins.fill(0), mir = this.mirror && this.twins.length > 0, sea = this.sea; let hid = 0; const keep = this.keep;
    const seen = (x: number, y: number, z: number, r: number) => { const d = x * fx + y * fy + z * fz; if (d < -r) return false; const a = Math.abs(x * crx + y * cry + z * crz), b = Math.abs(x * cux + y * cuy + z * cuz); return a - d * ix < r * tx && b - d * iy < r * ty; };
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; this.bin[i] = 255; if (p.delay > 0) continue; const x = p.x - ex, y = p.y - ey, z = p.z - ez; let d2 = x * x + y * y + z * z;
      if (p.k === K.Tracer) { // a long thing: any part of it
        const hx = p.vx - ex, hy = p.vy - ey, hz = p.vz - ez; d2 = Math.min(d2, hx * hx + hy * hy + hz * hz); const m = Math.hypot(p.x - p.vx, p.y - p.vy, p.z - p.vz) / 2 + 0.2; if (!seen((x + hx) / 2, (y + hy) / 2, (z + hz) / 2, m)) { hid++; continue; }
      } else {
        const r = Math.max(p.s0, p.s1) * 0.75, d = Math.sqrt(d2), art = ART[p.k]; if (p.k === K.Dirt) d2 = (d + r * 0.5) ** 2; /* the fire stands before the earth it throws up */ if (d - r > far || r * 2 < d * tiny || !(seen(x, y, z, r) || (mir && seen(x, 2 * sea - p.y - ey, z, r)))) { hid++; continue; }
        if (art && (((THIN[p.k] || p.spare) && (p.id * 0.618034) % 1 > keep) || (THIN[p.k] && d < r * 0.35))) { hid++; continue; } // (right at the lens a puff is only a grey veil over everything)
      }
      const b = BINS - 2 - Math.min(BINS - 2, (Math.log2(1 + Math.sqrt(d2)) * 26) | 0); this.bin[i] = b; bins[b + 1]++;
    }
    for (let i = 0; i < BINS; i++) bins[i + 1] += bins[i]; const more = 1 / keep, thick = (a: number, id: number, whole = 0) => (keep > 0.995 ? a + whole : (whole || 1 - (1 - Math.min(0.98, a)) ** more) * Math.min(1, (keep - (id * 0.618034) % 1) * 12));
    const lens = (p: P, s: number) => Math.min(1, Math.max(0, Math.hypot(p.x - ex, p.y - ey, p.z - ez) / (s * 0.4) - 0.66)); const n = bins[BINS - 1]; for (let i = 0; i < ps.length; i++) { const b = this.bin[i]; if (b !== 255) this.order[bins[b]++] = i; }
    const S = this.soft, H = pass ? this.sharp : S; S.n = H.n = this.sharp.n = 0;
    for (let i = 0; i < n; i++) {
      const p = ps[this.order[i]], u = p.t / p.life, s = p.s0 + (p.s1 - p.s0) * u, f = p.flip; let r = p.r, g = p.g, b = p.b; if (p.er >= 0) { r += (p.er - r) * u; g += (p.eg - g) * u; b += (p.eb - b) * u; }
      switch (p.k) {
        case K.Ball: { const v = s * (0.86 + 0.14 * Math.min(1, u * 6)); S.put(p.x, p.y, p.z, p.gy, v * f, v, p.rot, 0, 1, 1, 1, (p.spare ? thick(0, p.id, 1) : 1) * p.a * Math.min(1, (1 - u) * 2.1) ** 1.3, 1, 63 * u ** 1.3, p.hot || 1, 0.05, 0, 0, 0, 0); break; }
        case K.Fire: { const v = Math.hypot(p.vx, p.vy, p.vz), jet = v > 6 ? Math.min(1.5, v * 0.04) : 0; // thrown hard it is drawn out along its way
          S.put(p.x, p.y, p.z, p.gy, s * 1.3 * f, s * (1.3 + jet), jet ? 0 : p.rot, jet ? 1 : 0, r, g, b, p.a * Math.min(1, u * 14) * Math.min(1, (1 - u) * 2.2), 1, (jet ? p.id % 4 : 1.5) + 12.5 * u ** 1.25, p.hot || (jet ? 1.6 : 1.2), 0.1, p.vx, p.vy, p.vz, 0); break; }
        case K.Smoke: S.put(p.x, p.y, p.z, p.gy, s * 1.3 * f, s * 1.3, p.rot, 0, r, g, b, thick(p.a * 1.15 * Math.min(1, u * 6) * (1 - u) ** 0.8, p.id) * lens(p, s), 2, 8 + 50 * u, 0, 0.16, 0, 0, 0, 0); break;
        case K.Dust: S.put(p.x, p.y, p.z, p.gy, s * 1.25 * f, s * 1.25, p.rot, 0, r, g, b, thick(Math.min(1, p.a) * Math.min(1, u * 16) * (1 - u) ** 0.9, p.id) * lens(p, s), 2, 3 + 48 * u, 0, 0.14, 0, 0, 0, 0); break;
        case K.Dirt: S.put(p.x, p.y, p.z, -1e9, s * f, s, 0, 0, r, g, b, (p.spare ? thick(0, p.id, 1) : 1) * p.a * Math.min(1, (1 - u) * 1.8), 3, 52 * u ** 0.7, 0, 0.1, 0, 0, 0, 0); break;
        case K.Flame: S.put(p.x, p.y, p.z, -1e9, s * 0.8 * f, s, 0, 0, 1, 1, 1, p.a * (1 - u), 4, p.f0, 0.5, 0.1, 0, 0, 0, 0); break;
        case K.Tongue: S.put(p.x, p.y + s * 0.8, p.z, -1e9, s * 1.5 * f, s * 2.2, 0, 0, r, g, b, p.a * Math.min(1, u * 8) * (1 - u * u), 4, p.id * 7.3 + p.t * 28, p.hot || 1, 0.1, 0, 0, 0, 0); break;
        case K.Wisp: S.put(p.x, p.y + s * 0.3, p.z, -1e9, s * f, s * 1.6, p.rot, 0, r, g, b, p.a * Math.min(1, u * 5) * (1 - u), 5, 31 * u ** 0.8, 0, 0.1, 0, 0, 0, 0); break;
        case K.Streak: H.put(p.x, p.y, p.z, -1e9, s * 1.6, Math.max(s * 3, Math.min(1.2, Math.hypot(p.vx, p.vy, p.vz) * 0.055)), 0, 1, r, g, b, p.a * (1 - u), 0, CELL.streak, p.hot || 6, 0, p.vx, p.vy, p.vz, 0); break;
        case K.Drop: H.put(p.x, p.y, p.z, -1e9, s, Math.max(s * 1.25, Math.min(s * 5, s + Math.hypot(p.vx, p.vy, p.vz) * 0.045)), 0, 1, r, g, b, p.a * (u < 0.75 ? 1 : (1 - u) * 4), 0, CELL.drop, 0, 0, p.vx, p.vy, p.vz, 1); break;
        case K.Piece: H.put(p.x, p.y, p.z, -1e9, s, s * (0.3 + 0.7 * Math.abs(Math.cos(p.t * 11 + p.rot * 0.3))), p.rot, 0, r, g, b, p.a * (u < 0.65 ? 1 : (1 - u) / 0.35), 0, CELL.piece + p.f0, 0, 0, 0, 0, 0, 0.85); break;
        case K.Pop: H.put(p.x, p.y, p.z, -1e9, s, s, 0, 0, r, g, b, p.a * (1 - u), 0, CELL.pop, 0, 0, 0, 0, 0, 0.4); break;
        case K.Muzzle: H.put(p.x, p.y, p.z, -1e9, s, s, p.rot, 0, r, g, b, p.a * (1 - u * u), 0, p.f0 ? CELL.flash : CELL.star, p.hot || 4, 0, 0, 0, 0, 0); break;
        case K.Tracer: {
          const dx = p.x - p.vx, dy = p.y - p.vy, dz = p.z - p.vz; let h = 1, t = 0; if (p.f0 === 1) { const L = Math.hypot(dx, dy, dz); h = Math.min(1, u * 1.25 + 0.3); t = Math.max(0, h - Math.min(1, Math.max(0.25, 9 / Math.max(1, L)))); }
          const X = p.vx + dx * h, Y = p.vy + dy * h, Z = p.vz + dz * h, x = p.vx + dx * t, y = p.vy + dy * t, z = p.vz + dz * t, al = p.a * (p.follow ? 1 : 1 - u * u);
          H.put(X, Y, Z, -1e9, s * 2.8, s, 0.0022, 2, r, g, b, al * 0.55, 0, CELL.tracer, 1.8, 0, x, y, z, 0); H.put(X, Y, Z, -1e9, s * 0.85, s, 0.0008, 2, r + (1 - r) * 0.65, g + (1 - g) * 0.65, b + (1 - b) * 0.65, al, 0, CELL.tracer, 4, 0, x, y, z, 0); break;
        }
        case K.Glow: {
          if (p.f0 <= -2) { // a piece of lightning: laid along its direction as it looks from here
            const rot = Math.atan2(p.vx * cux + p.vy * cuy + p.vz * cuz, p.vx * crx + p.vy * cry + p.vz * crz), fl = this.reduceFlash ? 0.85 : 0.75 + 0.25 * Math.sin(this.clock * 90 + p.x * 7), wide = p.f0 === -2; H.put(p.x, p.y, p.z, -1e9, s, wide ? 0.3 : 0.08, rot, 0, r, g, b, p.a * (1 - u) * fl, 0, CELL.glow, wide ? 1.6 : 6, 0, 0, 0, 0, 0);
          } else if (s > 0.7) S.put(p.x, p.y, p.z, -1e9, s, s, 0, 0, r, g, b, p.a * (1 - u), 0, CELL.glow, p.hot || 1.6, 0, 0, 0, 0, 0); else H.put(p.x, p.y, p.z, -1e9, s, s, 0, 0, r, g, b, p.a * (1 - u), 0, p.hot ? CELL.glow : CELL.ember, p.hot || (s < 0.2 ? 5 : 1.8), 0, 0, 0, 0, 0);
          break;
        }
      }
    }
    { const b = S.n, fill = S.cull(cam) + this.extra; hid += b - S.n; this.extra = 0; this.stats.fill = fill; this.keep += (Math.max(0.15, Math.min(1, (keep * FILL[this.tier]) / Math.max(0.01, fill))) - keep) * 0.12; }
    S.flush(); this.sharp.flush(); for (const q of this.all) { const m = q.mesh; m.material = pass ? this.depthMat : this.plain; m.layers.set(pass ? FX_LAYER : 0); }
    for (let i = 0; i < this.twins.length; i++) this.twins[i].visible = mir && (i ? this.sharp : S).n > 0;
    Object.assign(this.stats, { drawn: n, hidden: hid, draws: 0 }); for (const q of this.all) if (q.n > 0) this.stats.draws++;
  }
  private marks(dt: number) {
    const G = this.ground; G.n = 0; const lay = (d: Decal, cell: number, s: number, a: number, hot: number) => G.put(d.x, d.y, d.z, -1e9, s, s, d.rot, 3, d.r, d.g, d.b, a, 0, cell, hot, 0, d.nx, d.ny, d.nz, 1);
    for (const h of this.holes) if (h.t < h.life) { h.t += dt; lay(h, CELL.hole, h.r0, h.a * Math.min(1, (h.life - h.t) / 2), 0); }
    for (let i = this.decals.length - 1; i >= 0; i--) { const d = this.decals[i]; d.t += dt; if (d.t >= d.life) { this.decals.splice(i, 1); continue; } const u = d.t / d.life, ring = d.kind === 'ring', s = d.r0 + (d.r1 - d.r0) * (ring ? 1 - (1 - u) ** 2 : Math.min(1, u * 8)); lay(d, CELL[d.kind], s, d.a * (ring ? (1 - u) ** 1.5 : u < 0.7 ? 1 : (1 - u) / 0.3), ring ? 2.2 : 0); }
    G.flush(); if (G.n) this.stats.draws++;
  }
  dispose() { for (const b of [...this.all, this.ground]) b.dispose(); this.plain.dispose(); this.depthMat.dispose(); for (const t of this.twins) (t.material as THREE.Material).dispose(); }
}
