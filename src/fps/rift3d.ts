// t246: Rift Lancers and their dropship in first person. The shapes come from riftMesh.ts; geometry and materials are made once and shared
// by every trooper and ship, so a landing party is a handful of draw calls. Only a trooper's light has a material of its own (it flares
// when it winds up a shot).
import { ARMS, LEG_L, LEG_R } from '../game/limbs';
import { leftIndex, markParts } from './limbs3d';
import * as THREE from 'three';
import { RIFT, type Flight, type Rifts, type Wreck } from '../game/rift';
import { loadGlbParts, solidGlb, solidPart, type GlbPart } from './glbModels';
import { remakeCreature, type TrooperSkin } from './trooper3d';
import type { CreatureOpts } from './creature';
import { CARRIER, LANCER, carrierMesh, lancerMesh, type RiftPart } from './riftMesh';

interface Geo { solid: THREE.BufferGeometry; glow: THREE.BufferGeometry }
const c0 = new THREE.Color();
/** sRGB paint -> the linear colours three works in, a little brighter: black armour in shade must not turn into a hole. */
const paint = (a: number[], k: number) => { const out = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { c0.setRGB(a[i], a[i + 1], a[i + 2], THREE.SRGBColorSpace).multiplyScalar(k); c0.toArray(out, i); } return new THREE.BufferAttribute(out, 3); };
const f32 = (a: number[]) => new THREE.BufferAttribute(new Float32Array(a), 3);
function geo(p: RiftPart): Geo {
  const solid = new THREE.BufferGeometry(), glow = new THREE.BufferGeometry(); solid.setAttribute('position', f32(p.pos)); solid.setAttribute('normal', f32(p.nor)); solid.setAttribute('color', paint(p.col, 1.9));
  glow.setAttribute('position', f32(p.gpos)); glow.setAttribute('color', paint(p.gcol, 1)); return { solid, glow };
}
let armour: THREE.MeshStandardMaterial | null = null, light: THREE.MeshBasicMaterial | null = null;
const metal = () => (armour ??= new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.42, roughness: 0.4 }));
const shine = () => (light ??= new THREE.MeshBasicMaterial({ vertexColors: true }));
const kits = new Map<boolean, { body: Geo; arms: Geo; leg: Geo }>();
const kit = (warden: boolean) => { let k = kits.get(warden); if (!k) { const m = lancerMesh(warden); kits.set(warden, k = { body: geo(m.body), arms: geo(m.arms), leg: geo(m.leg) }); } return k; };
function draw(g: Geo, glow: THREE.Material): THREE.Group {
  const o = new THREE.Group(), a = new THREE.Mesh(g.solid, metal()); a.castShadow = a.receiveShadow = true; o.add(a); if (g.glow.getAttribute('position').count) o.add(new THREE.Mesh(g.glow, glow)); return o;
}

// ------------------------------------------------------------------ the trooper
export const TROOPER = 'rift-trooper';
/** Where its core sits (the weak spot), in its own metres. */
export const CORE = { x: 0.24, y: 1.47 } as const;
export interface Trooper { eye: THREE.Material & { color: THREE.Color }; arms: THREE.Object3D; legs: [THREE.Object3D, THREE.Object3D] | null; /** t253: the map picture's own Lancer: one mesh that walks in its shader */ twin?: { mat: THREE.MeshStandardMaterial; go: THREE.InstancedBufferAttribute } }
let lancer: Promise<GlbPart | null> | null = null, ready: GlbPart | null = null;
/** Ask for the painted Lancer; until it is here (and for the Warden's guards, who have no map picture) the plated one walks. */
const wantLancer = () => (lancer ??= solidGlb('bug_lancer') ? loadGlbParts('bug_lancer').then((p) => (ready = p[0] ?? null)).catch(() => null) : Promise.resolve(null));
/** Is his painted model here? */
export const lancerHere = () => !!ready;
function paintedTrooper(p: GlbPart): THREE.Group {
  markParts(p.geometry, 'rift_lancer'); // t293
  const geo = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(p.geometry.attributes)) geo.setAttribute(k, a); geo.setIndex(p.geometry.index); geo.userData.rig = p.geometry.userData.rig; geo.boundingBox = p.geometry.boundingBox; geo.boundingSphere = p.geometry.boundingSphere;
  const go = new THREE.InstancedBufferAttribute(new Float32Array(1), 1); geo.setAttribute('aGait', go); const mat = remakeCreature(p.material.userData.creature as CreatureOpts & { skin?: TrooperSkin }), m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, new THREE.Matrix4()); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  const root = new THREE.Group(); root.name = TROOPER; root.add(m); root.userData.trooper = { eye: mat, arms: m, legs: null, twin: { mat, go } } satisfies Trooper; root.userData.src = p.geometry; return root;
}
export function riftTrooper(warden = false): THREE.Group {
  if (!warden) { void wantLancer(); if (ready) return paintedTrooper(ready); }
  const k = kit(warden), root = new THREE.Group(), eye = shine().clone(), arms = draw(k.arms, eye), leg = (s: number) => { const l = draw(k.leg, eye); l.position.set(0, LANCER.hipY, LANCER.hipZ * s); return l; }, legs: [THREE.Object3D, THREE.Object3D] = [leg(1), leg(-1)];
  root.name = TROOPER; root.add(draw(k.body, eye), arms, ...legs); root.userData.trooper = { eye, arms, legs } satisfies Trooper; return root;
}
/** t293: without what has been shot off him (bits, game/limbs.ts). */
export function stripTrooper(o: THREE.Object3D, gone: number) {
  if ((o.userData.gone ?? 0) === gone) return; o.userData.gone = gone; const t = o.userData.trooper as Trooper, src = o.userData.src as THREE.BufferGeometry | undefined;
  if (src) (t.arms as THREE.Mesh).geometry.setIndex(leftIndex(src, gone) ?? src.index); else if (t.legs) { t.legs[0].visible = !(gone & LEG_R); t.legs[1].visible = !(gone & LEG_L); t.arms.visible = (gone & ARMS) !== ARMS; }
}
/** `ph` walking phase, `go` 0 standing .. 1 striding, `stab` 0..1 the lance going out, `charge` 0..1 light gathering for a shot. */
export function poseTrooper(o: THREE.Object3D, ph: number, go: number, stab: number, charge: number) {
  const t = o.userData.trooper as Trooper;
  if (t.twin || !t.legs) { const w = t.twin!; (w.mat.userData.walkU as { value: number }).value = ph; w.go.setX(0, go); w.go.needsUpdate = true; t.arms.position.set(stab * 0.5, 0, 0); t.arms.rotation.z = -stab * 0.22; w.mat.emissiveIntensity = 1.5 * (1 + charge * 1.6); return; }
  const s = Math.sin(ph) * 0.62 * go; t.legs[0].rotation.z = s; t.legs[1].rotation.z = -s; t.arms.position.set(stab * 0.42, -stab * 0.05 + Math.abs(Math.cos(ph)) * 0.02 * go, 0); t.arms.rotation.z = -stab * 0.12; t.eye.color.setScalar(1 + charge * 1.6);
}
/** For the pieces it breaks into (deathParts). */
export const trooperParts = () => { const k = kit(false); return [k.body, k.arms, k.leg].map((g) => ({ geometry: g.solid, material: metal() as THREE.Material })); };

// ------------------------------------------------------------------ the ship
interface Ship { root: THREE.Group; doors: THREE.Object3D[]; flames: THREE.Mesh[]; bay: THREE.Mesh; ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>; fall: THREE.Group[]; used: boolean }
export interface RiftFx { puff(x: number, y: number, z: number, color: number, size: number, life: number, rise: number): void; burst(x: number, y: number, z: number, color: number, n: number, size: number): void }
export class Rift3d {
  private hull: Geo; private door: Geo; private flameG = new THREE.ConeGeometry(0.5, 2.1, 8, 1, true).rotateX(Math.PI).translate(0, -1.05, 0); private bayG = new THREE.CylinderGeometry(0.9, 2.6, 1, 14, 1, true).translate(0, -0.5, 0); private ringG = new THREE.RingGeometry(3.1, 3.4, 48).rotateX(-Math.PI / 2);
  private fire = new THREE.MeshBasicMaterial({ color: 0xb46bff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); private beam = new THREE.MeshBasicMaterial({ color: 0xa86cff, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  private ships = new Map<object, Ship>(); private pool: Ship[] = []; private smoke = 0; private dead = new Set<number>();
  private falls: { root: THREE.Group; warden: boolean; x: number; y: number; z: number; yaw: number; dir: number; t: number; dur: number; lie: number }[] = [];
  private fallPool: Record<string, THREE.Group[]> = { l: [], w: [] };
  private twin: GlbPart | null = null;
  constructor(private scene: THREE.Scene) { const m = carrierMesh(); this.hull = geo(m.hull); this.door = geo(m.door); void wantLancer(); void solidPart('rift_carrier').then((q) => { this.twin = q; for (const s of [...this.ships.values(), ...this.pool]) this.dress(s); }); }
  /** t253: the hull from its map picture, its engines and bay where that one has them. */
  private dress(s: Ship) {
    const q = this.twin; if (!q || s.root.userData.twin) return; s.root.userData.twin = true; const h = new THREE.Mesh(q.geometry, q.material); h.castShadow = h.receiveShadow = true; s.root.remove(s.root.children[0]); s.root.add(h);
    [[0.63, -0.17, 1.73], [0.63, -0.17, -1.73], [-4.54, -0.17, 1.9], [-4.54, -0.17, -1.9]].forEach(([x, y, z], i) => s.flames[i]?.position.set(x, y - 0.35, z)); s.bay.position.set(-1.8, -0.55, 0); s.doors.forEach((d, i) => d.position.set(-1.8, -0.5, (i ? -1 : 1) * 0.72));
  }
  private make(): Ship {
    const root = new THREE.Group(); root.name = 'rift-carrier'; root.rotation.order = 'YXZ'; root.add(draw(this.hull, shine()));
    const doors = [1, -1].map((s) => { const h = new THREE.Group(), leaf = draw(this.door, shine()); leaf.scale.z = s; h.position.set(CARRIER.doorX, CARRIER.doorY, CARRIER.doorZ * s); h.add(leaf); root.add(h); return h; });
    const flames = CARRIER.engines.map(([x, y, z]) => { const f = new THREE.Mesh(this.flameG, this.fire); f.position.set(x, y, z); root.add(f); return f; });
    const bay = new THREE.Mesh(this.bayG, this.beam); bay.position.set(CARRIER.doorX, CARRIER.doorY, 0); root.add(bay);
    const ring = new THREE.Mesh(this.ringG, new THREE.MeshBasicMaterial({ color: 0xc79aff, transparent: true, opacity: 0.7, depthWrite: false, side: THREE.DoubleSide })); this.scene.add(root, ring); const s: Ship = { root, doors, flames, bay, ring, fall: [], used: true }; this.dress(s); return s;
  }
  private ship(key: object): Ship { let s = this.ships.get(key); if (!s) { s = this.pool.pop() ?? this.make(); this.ships.set(key, s); s.root.visible = true; s.root.scale.setScalar(1); } s.used = true; return s; }
  /** S = metres per map px; h = ground height. */
  /** Dedicated collapse death animation for dropship aliens (wardens, or lancers when m2mRest is not active). */
  fallTrooper(x: number, y: number, z: number, yaw: number, dx: number, dy: number, warden: boolean) {
    if (this.falls.length >= 16) {
      const old = this.falls.shift()!;
      old.root.visible = false;
      (old.warden ? this.fallPool.w : this.fallPool.l).push(old.root);
    }
    const pool = warden ? this.fallPool.w : this.fallPool.l;
    let root = pool.pop();
    if (!root) { root = riftTrooper(warden); this.scene.add(root); }
    root.visible = true;
    root.rotation.order = 'YXZ';
    root.position.set(x, y, z);
    root.rotation.set(0, yaw, 0);
    poseTrooper(root, 0, 0, 0, 0);
    const hitYaw = Math.atan2(-dy, dx);
    const rel = Math.atan2(Math.sin(hitYaw - yaw), Math.cos(hitYaw - yaw));
    const dir = Math.cos(rel) >= 0 ? -1 : 1;
    this.falls.push({ root, warden, x, y, z, yaw, dir, t: 0, dur: 0.58, lie: 2.0 });
  }
  private stepFalls(dt: number) {
    for (let i = this.falls.length - 1; i >= 0; i--) {
      const f = this.falls[i];
      f.t += dt;
      const total = f.dur + f.lie + 0.5;
      if (f.t >= total) {
        f.root.visible = false;
        (f.warden ? this.fallPool.w : this.fallPool.l).push(f.root);
        this.falls.splice(i, 1);
        continue;
      }
      const u = Math.min(1, f.t / f.dur);
      const e = 1 - (1 - u) * (1 - u) * (1 - u);
      const sink = Math.max(0, (f.t - (f.dur + f.lie)) / 0.5);
      const bounce = u > 0.78 ? Math.sin((u - 0.78) / 0.22 * Math.PI) * 0.08 : 0;
      f.root.rotation.set(f.dir * (e * 1.48 - bounce), f.yaw, f.dir * e * 0.26);
      f.root.position.set(f.x - Math.cos(f.yaw) * f.dir * e * 0.55, f.y + 0.16 * e - sink * 0.9, f.z + Math.sin(f.yaw) * f.dir * e * 0.55);
      const tr = f.root.userData.trooper as Trooper | undefined;
      if (tr) {
        if (tr.legs) { tr.legs[0].rotation.z = e * 0.35; tr.legs[1].rotation.z = -e * 0.25; }
        if (tr.eye && 'color' in tr.eye) tr.eye.color.setScalar(Math.max(0.05, 1 - u * 0.95));
      }
    }
  }
  sync(r: Rifts, S: number, h: (x: number, y: number) => number, time: number, dt: number, fx: RiftFx) {
    if (dt > 0) this.stepFalls(dt);
    for (const s of this.ships.values()) s.used = false; this.smoke -= dt; const puffs = this.smoke <= 0 && dt > 0; if (puffs) this.smoke = 0.09;
    for (const f of r.flights) if (f.ship.alive) this.fly(f, r, S, h, time, puffs, fx);
    for (const w of r.wrecks) this.wreck(w, S, h, puffs, fx);
    for (const [k, s] of this.ships) if (!s.used) { s.root.visible = s.ring.visible = false; for (const t of s.fall) t.visible = false; this.ships.delete(k); this.pool.push(s); }
    for (const id of this.dead) if (!r.wrecks.some((w) => w.id === id)) this.dead.delete(id);
  }
  private fly(f: Flight, r: Rifts, S: number, h: (x: number, y: number) => number, time: number, puffs: boolean, fx: RiftFx) {
    const s = this.ship(f.ship), p = r.pose(f), g0 = h(f.x, f.y), y = g0 + p.up + Math.sin(time * 1.7) * 0.14, open = r.doors(f), left = Math.max(0, 1 - f.t / f.drop), hurt = 1 - f.ship.hp / f.ship.maxHp;
    s.root.position.set(p.x * S, y, p.y * S); s.root.rotation.set(Math.sin(time * 1.1) * 0.02, -p.ang, p.lean * 0.2 + Math.sin(time * 0.9) * 0.012); if (hurt > 0.5) s.root.rotation.x += Math.sin(time * 13) * 0.03 * hurt;
    s.doors.forEach((d, i) => { d.rotation.x = (i ? 1 : -1) * open * 1.35; }); s.bay.visible = open > 0.02; s.bay.scale.set(1, Math.max(0.1, p.up - 1), open);
    s.flames.forEach((q, i) => { q.visible = true; q.scale.set(1, 0.75 + 0.25 * Math.sin(time * 41 + i * 2) + Math.abs(p.lean) * 0.5, 1); });
    s.ring.visible = f.t < f.drop + 0.4; s.ring.position.set(f.x * S, g0 + 0.14, f.y * S); s.ring.scale.setScalar(0.55 + 0.45 * left + 0.04 * Math.sin(time * 8)); s.ring.material.color.setHex(left < 0.3 ? 0xff6b8a : 0xc79aff);
    // the last half second: down they come
    const k = (f.t - (f.drop - 0.55)) / 0.55, n = f.aboard && k > 0 ? Math.min(4, f.aboard) : 0;
    for (let i = 0; i < Math.max(n, s.fall.length); i++) {
      if (i >= n) { s.fall[i].visible = false; continue; } let t = s.fall[i]; if (!t) { t = s.fall[i] = riftTrooper(); this.scene.add(t); }
      const at = f.sites[i % Math.max(1, f.sites.length)] ?? f, z = THREE.MathUtils.clamp(k * 1.2 - i * 0.06, 0, 1), gy = h(at.x, at.y); t.visible = z > 0; t.position.set(THREE.MathUtils.lerp(p.x, at.x, z) * S, THREE.MathUtils.lerp(y - 2.6, gy, z * z), THREE.MathUtils.lerp(p.y, at.y, z) * S); t.rotation.y = -p.ang + i; poseTrooper(t, 1.2, 0.8, 0, 0.6);
    }
    if (puffs && hurt > 0.35) { const a = Math.random() * 6.28; fx.puff(p.x * S + Math.cos(a) * 2.4, y + 0.4, p.y * S + Math.sin(a) * 2.4, hurt > 0.7 ? 0x2c2630 : 0x6a626e, 1.2 + hurt * 1.4, 1.1, 1.6); if (hurt > 0.7) fx.burst(p.x * S, y, p.y * S, 0xffa24a, 2, 0.8); }
  }
  /** It goes down nose first, burning, and lies there smoking. */
  private wreck(w: Wreck, S: number, h: (x: number, y: number) => number, puffs: boolean, fx: RiftFx) {
    const s = this.ship(w), k = Math.min(1, w.t / w.dur), x = w.x * S, z = w.y * S, gone = THREE.MathUtils.smoothstep(w.t - w.dur, RIFT.wreckS - 1.6, RIFT.wreckS), side = w.id % 2 ? 1 : -1;
    s.ring.visible = s.bay.visible = false; for (const t of s.fall) t.visible = false; s.flames.forEach((q, i) => { q.visible = !w.down && i === 0; });
    s.root.position.set(x, w.down ? h(w.x, w.y) + 0.55 - gone * 3.2 : w.alt + 0.5, z); s.root.rotation.set(side * (w.down ? 0.34 : k * k * 0.9 + Math.sin(w.t * 11) * 0.05), -w.ang + side * k * 0.7, -(w.down ? 0.2 : 0.12 + k * 0.42));
    if (w.down && !this.dead.has(w.id)) { this.dead.add(w.id); fx.burst(x, w.alt + 0.8, z, 0xffa040, 40, 2.4); fx.burst(x, w.alt + 0.6, z, 0x2a2630, 30, 2); for (let i = 0; i < 7; i++) { const a = i * 0.9; fx.puff(x + Math.cos(a) * 3, w.alt + 1 + (i % 3), z + Math.sin(a) * 3, i % 2 ? 0x3a333e : 0xff9a4a, 3.4, 1.5, 1.4); } }
    if (puffs && gone < 0.5) { const a = Math.random() * 6.28, y = s.root.position.y + 0.6; fx.puff(x + Math.cos(a) * 1.8, y, z + Math.sin(a) * 1.8, 0x2c2630, w.down ? 1.8 : 2.2, 1.6, 2.2); if (!w.down || Math.random() < 0.4) fx.burst(x + Math.cos(a) * 1.5, y, z + Math.sin(a) * 1.5, 0xff8a3a, w.down ? 2 : 5, 1); }
  }
  dispose() { for (const f of this.falls) this.scene.remove(f.root); this.falls.length = 0; for (const arr of [this.fallPool.l, this.fallPool.w]) { for (const r of arr) this.scene.remove(r); arr.length = 0; } for (const s of [...this.ships.values(), ...this.pool]) { this.scene.remove(s.root, s.ring, ...s.fall); s.ring.material.dispose(); for (const t of s.fall) (t.userData.trooper as Trooper).eye.dispose(); } this.ships.clear(); this.pool.length = 0; for (const g of [this.hull, this.door]) { g.solid.dispose(); g.glow.dispose(); } for (const g of [this.flameG, this.bayG, this.ringG]) g.dispose(); this.fire.dispose(); this.beam.dispose(); }
}
