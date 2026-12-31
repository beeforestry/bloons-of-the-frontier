// t169: per-tier procedural accents for first-person models (towers; the base buildings' moving parts are in buildings3d.ts).
// One base model per id (a TRELLIS.2 / Tripo GLB, or the procedural fallback), plus accents that grow with the tier so
// every upgrade reads in 3D: the same idea t168 used for the Arcane Obelisk's floating crystals, made reusable.
//
//   const fx = tierFx(id, tier, box);  // box = model bounds in the model's own space (metres, y up, stands on y=0)
//   if (fx) model.add(fx.group);       // ...then fx.update(dt) every frame; pass dt = 0 while paused so it all freezes
//
// Accents only add children to `fx.group`; they never touch the base model, colliders or game data.
import * as THREE from 'three';

export interface TierFx { group: THREE.Group; update(dt: number): void }
type Maker = (tier: number, box: THREE.Box3, twin?: boolean) => TierFx | null; // twin (t253): the model is its map picture's own, with this look's rings, hoops and masts already on it: only light and sparks are added

const G1 = 0x7fd3ff, G2 = 0xffd84a;
const glowMat = (color: number, k = 1.2, opacity = 0.92) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: k, roughness: 0.3, metalness: 0.05, transparent: opacity < 1, opacity });
const basicGlow = (color: number, opacity = 0.85) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, toneMapped: false });
const steel = () => new THREE.MeshStandardMaterial({ color: 0x5d6268, roughness: 0.45, metalness: 0.7 });
function mesh(g: THREE.BufferGeometry, m: THREE.Material, name: string) { const o = new THREE.Mesh(g, m); o.name = name; o.castShadow = false; return o; }
function ring(R: number, r: number, m: THREE.Material, name: string) { const o = mesh(new THREE.TorusGeometry(R, r, 6, 32), m, name); o.rotation.x = Math.PI / 2; return o; }
const top = (b: THREE.Box3) => b.max.y, cx = (b: THREE.Box3) => (b.min.x + b.max.x) / 2, cz = (b: THREE.Box3) => (b.min.z + b.max.z) / 2;
const halfW = (b: THREE.Box3) => Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2;

/** Jagged electric arcs: a LineSegments whose points are re-rolled a few times a second. */
function arcs(n: number, from: () => THREE.Vector3, to: (i: number) => THREE.Vector3, color: number, segs = 5) {
  const pos = new Float32Array(n * segs * 2 * 3), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const line = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.9, toneMapped: false })); line.name = 'fx_arcs'; line.frustumCulled = false;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3();
  const roll = () => {
    let k = 0;
    for (let i = 0; i < n; i++) {
      a.copy(from()); b.copy(to(i)); p.copy(a);
      for (let s = 1; s <= segs; s++) {
        q.lerpVectors(a, b, s / segs); if (s < segs) q.add(new THREE.Vector3((Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22, (Math.random() - 0.5) * 0.22));
        pos.set([p.x, p.y, p.z, q.x, q.y, q.z], k); k += 6; p.copy(q);
      }
    }
    g.attributes.position.needsUpdate = true;
  };
  roll(); return { line, roll };
}

/** Rising sparks/embers as Points recycled from a small disc. */
function embers(n: number, y0: number, r: number, rise: number, color: number, size: number) {
  const pos = new Float32Array(n * 3), life = new Float32Array(n), g = new THREE.BufferGeometry();
  const spawn = (i: number) => { const a = Math.random() * 6.283, d = Math.sqrt(Math.random()) * r; pos.set([Math.cos(a) * d, y0, Math.sin(a) * d], i * 3); life[i] = Math.random(); };
  for (let i = 0; i < n; i++) { spawn(i); pos[i * 3 + 1] = y0 + Math.random() * rise; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })); pts.name = 'fx_embers'; pts.frustumCulled = false;
  return { pts, update(dt: number) {
    for (let i = 0; i < n; i++) { pos[i * 3 + 1] += dt * (0.5 + life[i] * 0.6); pos[i * 3] += Math.sin(pos[i * 3 + 1] * 7 + i) * dt * 0.08; if (pos[i * 3 + 1] > y0 + rise) spawn(i); }
    g.attributes.position.needsUpdate = true;
  } };
}

const FX: Record<string, Maker> = {
  /** Tier 1: a floating crystal over the tip. Tier 2: + four shards orbiting it. (arcane_obelisk_1/2.webp) */
  arcane_obelisk(tier, box, twin) {
    if (tier < 1 || twin) return null;
    const group = new THREE.Group(), y = top(box) + 0.32, x = cx(box), z = cz(box);
    const crystal = (r: number, h: number, c: number, name: string) => { const m = mesh(new THREE.OctahedronGeometry(1, 0), glowMat(c, 1.1 + tier * 0.35), name); m.scale.set(r, h, r); return m; };
    const head = crystal(0.2, 0.42, 0xb98cff, 'obelisk_crystal'); head.position.set(x, y, z); group.add(head);
    const orbit = new THREE.Group(); orbit.position.set(x, y - 0.2, z); group.add(orbit);
    if (tier >= 2) for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, c = crystal(0.1, 0.24, 0xd0a8ff, 'obelisk_shard'); c.position.set(Math.cos(a) * 0.85, (i % 2) * 0.18, Math.sin(a) * 0.85); orbit.add(c); }
    let t = 0;
    return { group, update(dt) { t += dt; head.rotation.y += dt * 0.9; head.position.y = y + Math.sin(t * 1.6) * 0.06; orbit.rotation.y -= dt * 0.6; for (const c of orbit.children) c.rotation.y += dt * 2; } };
  },
  /** Tesla Coil. Tier 1: a charged ring circling the crown + arcs to it. Tier 2: + a second, counter-rotating gold ring and more arcs. */
  tesla_coil(tier, box, twin) {
    if (twin) { // from the ball at the top down to the rings
      const line = new THREE.Vector3(cx(box), top(box) - 0.2, cz(box)), R = halfW(box) * 0.62, n = 2 + tier * 2, arc = arcs(n, () => line, (i) => { const a = (i / n) * 6.283 + Math.random() * 0.8; return new THREE.Vector3(line.x + Math.cos(a) * R, line.y - 0.35 - Math.random() * 0.5, line.z + Math.sin(a) * R); }, 0xc8f4ff);
      let k = 0; return { group: new THREE.Group().add(arc.line), update(dt) { if (!dt || (k -= dt) > 0) return; k = 0.07 + Math.random() * 0.06; arc.roll(); (arc.line.material as THREE.LineBasicMaterial).opacity = 0.5 + Math.random() * 0.5; } };
    }
    if (tier < 1) return null;
    const group = new THREE.Group(), y = top(box) - 0.25, x = cx(box), z = cz(box), R = Math.max(0.55, halfW(box) * 0.55);
    const r1 = ring(R, 0.035, glowMat(0xa0e8ff, 1.6), 'tesla_ring'); r1.position.set(x, y - 0.35, z); group.add(r1);
    const rings = [r1];
    if (tier >= 2) { const r2 = ring(R * 0.75, 0.03, glowMat(G2, 1.4), 'tesla_ring'); r2.position.set(x, y - 0.75, z); r2.rotation.y = 0.4; group.add(r2); rings.push(r2); }
    const n = 2 + tier * 2, src = new THREE.Vector3(x, y, z);
    const arc = arcs(n, () => src, (i) => { const a = (i / n) * 6.283 + Math.random() * 0.6, r = rings[i % rings.length]; return new THREE.Vector3(x + Math.cos(a) * R * (i % rings.length ? 0.75 : 1), r.position.y, z + Math.sin(a) * R * (i % rings.length ? 0.75 : 1)); }, 0xc8f4ff);
    group.add(arc.line);
    let t = 0, k = 0;
    return { group, update(dt) {
      if (!dt) return; t += dt; k -= dt;
      rings[0].rotation.z += dt * 1.4; rings[0].position.y = y - 0.35 + Math.sin(t * 2.2) * 0.05; if (rings[1]) rings[1].rotation.z -= dt * 2.1;
      if (k <= 0) { k = 0.07 + Math.random() * 0.06; arc.roll(); (arc.line.material as THREE.LineBasicMaterial).opacity = 0.5 + Math.random() * 0.5; }
    } };
  },
  /** Sunflower (t194). Tier 1: golden pollen drifting up. Tier 2: + more of it and three little suns circling the bloom. */
  sunflower(tier, box, twin) {
    if (tier < 1) return null;
    const group = new THREE.Group(), h = top(box), em = embers(tier >= 2 ? 26 : 12, h * 0.55, halfW(box) * 0.8, h * 0.7, 0xffe27a, 0.07); group.add(em.pts);
    const orbit = new THREE.Group(); orbit.position.set(cx(box), h * 0.78, cz(box)); group.add(orbit);
    if (tier >= 2 && !twin) for (let i = 0; i < 3; i++) { const a = i * 2.094, o = mesh(new THREE.SphereGeometry(0.09, 12, 8), basicGlow(G2, 0.95), 'sun_orb'); o.position.set(Math.cos(a) * halfW(box) * 1.15, Math.sin(a) * 0.12, Math.sin(a) * halfW(box) * 1.15); orbit.add(o); }
    return { group, update(dt) { if (!dt) return; em.update(dt); orbit.rotation.y += dt * 0.8; } };
  },
  /** Flame Melon Mortar. Tier 1: an iron reinforcing hoop + warm ember glow. Tier 2: a second hoop and a column of rising embers. */
  flame_melon_mortar(tier, box, twin) {
    if (tier < 1) return null;
    const group = new THREE.Group(), x = cx(box), z = cz(box), w = halfW(box), iron = steel();
    const hoop = ring(Math.min(1.05, w * 0.95), 0.05, iron, 'mortar_hoop'); hoop.position.set(x, 0.32, z); if (!twin) group.add(hoop);
    if (tier >= 2 && !twin) { const h2 = ring(Math.min(0.85, w * 0.8), 0.045, iron, 'mortar_hoop'); h2.position.set(x, 0.62, z); group.add(h2); }
    const glow = mesh(new THREE.SphereGeometry(0.32, 12, 8), basicGlow(tier >= 2 ? 0x60c8ff : 0xff7a20, 0.35), 'mortar_glow'); glow.position.set(x, top(box) - 0.25, z); group.add(glow);
    const em = embers(tier >= 2 ? 40 : 18, top(box) - 0.3, 0.25, 1.4, tier >= 2 ? 0x9adfff : 0xffa040, 0.07); em.pts.position.set(x, 0, z); group.add(em.pts);
    let t = 0;
    return { group, update(dt) { if (!dt) return; t += dt; glow.scale.setScalar(1 + Math.sin(t * 6) * 0.12 + Math.sin(t * 13.7) * 0.05); em.update(dt); } };
  },
  /** Firebase Bunker. Tier 1: a radio mast with a blinking light. Tier 2: + a scanning turret dome and a faint energy shield. */
  unsc_firebase(tier, box, twin) {
    if (tier < 1 || twin) return null;
    const group = new THREE.Group(), y = top(box), x = cx(box), z = cz(box), w = halfW(box);
    const mast = mesh(new THREE.CylinderGeometry(0.025, 0.035, 1.4, 6), steel(), 'fb_mast'); mast.position.set(box.max.x - 0.25, y + 0.55, box.min.z + 0.25); group.add(mast);
    const lamp = mesh(new THREE.SphereGeometry(0.06, 8, 6), basicGlow(0xff3030, 1), 'fb_lamp'); lamp.position.set(mast.position.x, y + 1.27, mast.position.z); group.add(lamp);
    let dome: THREE.Object3D | null = null, shield: THREE.Mesh | null = null;
    if (tier >= 2) {
      dome = new THREE.Group(); dome.name = 'fb_turret'; dome.position.set(x - 0.2, y + 0.05, z);
      const cap = mesh(new THREE.SphereGeometry(0.32, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), steel(), 'fb_dome'); dome.add(cap);
      const gun = mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 6), steel(), 'fb_gun'); gun.rotation.z = Math.PI / 2; gun.position.set(0.45, 0.15, 0); dome.add(gun);
      group.add(dome);
      shield = mesh(new THREE.SphereGeometry(w * 1.05, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: G1, transparent: true, opacity: 0.08, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }), 'fb_shield');
      shield.position.set(x, 0, z); group.add(shield);
    }
    let t = 0;
    return { group, update(dt) { if (!dt) return; t += dt; lamp.visible = (t % 1.2) < 0.25; if (dome) dome.rotation.y = Math.sin(t * 0.5) * 1.4; if (shield) (shield.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.sin(t * 2) * 0.025; } };
  },
  /** Supply Depot (tower). Tier 1: a rotating amber beacon. Tier 2: + a radar dish sweeping over the yard. */
  unsc_depot(tier, box, twin) {
    if (tier < 1 || twin) return null;
    const group = new THREE.Group(), y = top(box);
    const beacon = new THREE.Group(); beacon.name = 'depot_beacon'; beacon.position.set(box.min.x + 0.2, y + 0.1, box.max.z - 0.2);
    beacon.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), basicGlow(0xffa030, 0.95), 'depot_lamp'));
    const beam = mesh(new THREE.ConeGeometry(0.18, 0.9, 10, 1, true), basicGlow(0xffb050, 0.18), 'depot_beam'); beam.rotation.z = -Math.PI / 2; beam.position.x = 0.45; beacon.add(beam); group.add(beacon);
    let dish: THREE.Object3D | null = null;
    if (tier >= 2) {
      dish = new THREE.Group(); dish.name = 'depot_radar'; dish.position.set(cx(box), y + 0.35, cz(box));
      const plate = mesh(new THREE.SphereGeometry(0.35, 14, 6, 0, Math.PI * 2, 0, Math.PI / 3), steel(), 'depot_dish'); plate.rotation.z = Math.PI / 2 + 0.4; plate.position.x = 0.1; dish.add(plate);
      dish.add(mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.4, 6), steel(), 'depot_post')).position.y = -0.2; group.add(dish);
    }
    return { group, update(dt) { beacon.rotation.y += dt * 4; if (dish) dish.rotation.y += dt * 0.8; } };
  },
};

/** Animated accents for the Blender Supply Depot, attached to the mounting pads built into each tier. */
export function depotTierFx(tier: number): TierFx | null {
  if (tier < 1) return null;
  const group = new THREE.Group(); group.name = 'tierfx_unsc_depot_' + Math.min(2, tier);
  const dark = new THREE.MeshStandardMaterial({ color: 0x4b4e45, roughness: 0.7, metalness: 0.2 });
  const light = new THREE.MeshStandardMaterial({ color: 0xb8b5a0, roughness: 0.5, metalness: 0.25, side: THREE.DoubleSide });
  const add = (parent: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, name: string, x = 0, y = 0, z = 0) => {
    const o = mesh(g, m, name); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; parent.add(o); return o;
  };
  if (tier === 1) {
    const base = new THREE.Group(); base.position.set(0.83, 0.39, -0.57); group.add(base);
    add(base, new THREE.CylinderGeometry(0.10, 0.11, 0.04, 16), dark, 'depot_beacon_base', 0, 0.02, 0);
    const beacon = new THREE.Group(); beacon.name = 'depot_beacon'; beacon.position.y = 0.04; base.add(beacon);
    add(beacon, new THREE.CylinderGeometry(0.07, 0.08, 0.15, 16), glowMat(0xffa030, 1.4), 'depot_lamp', 0, 0.075, 0);
    add(beacon, new THREE.CylinderGeometry(0.085, 0.10, 0.035, 16), dark, 'depot_beacon_cap', 0, 0.165, 0);
    for (const side of [-1, 1]) add(beacon, new THREE.BoxGeometry(0.018, 0.15, 0.025), dark, 'depot_beacon_guard', side * 0.085, 0.075, 0);
    return { group, update(dt) { beacon.rotation.y += dt * 4; } };
  }
  const base = new THREE.Group(); base.position.set(0.85, 0.39, 0.78); group.add(base);
  add(base, new THREE.CylinderGeometry(0.045, 0.075, 0.38, 12), dark, 'depot_post', 0, 0.19, 0);
  const dish = new THREE.Group(); dish.name = 'depot_radar'; dish.position.y = 0.38; base.add(dish);
  add(dish, new THREE.SphereGeometry(0.065, 12, 8), dark, 'depot_radar_joint');
  const tilt = new THREE.Group(); tilt.rotation.z = -0.95; tilt.position.y = 0.10; dish.add(tilt);
  const profile = [new THREE.Vector2(0, 0), new THREE.Vector2(0.10, 0.015), new THREE.Vector2(0.20, 0.055), new THREE.Vector2(0.29, 0.12)];
  add(tilt, new THREE.LatheGeometry(profile, 24), light, 'depot_dish');
  const rim = add(tilt, new THREE.TorusGeometry(0.29, 0.014, 6, 24), dark, 'depot_dish_rim', 0, 0.12, 0); rim.rotation.x = Math.PI / 2;
  add(tilt, new THREE.CylinderGeometry(0.014, 0.018, 0.25, 8), dark, 'depot_feed', 0, 0.125, 0);
  add(tilt, new THREE.SphereGeometry(0.035, 10, 8), glowMat(0xffb83d, 1.2), 'depot_feed_tip', 0, 0.25, 0);
  add(dish, new THREE.CylinderGeometry(0.035, 0.035, 0.12, 8), dark, 'depot_radar_neck', 0, 0.05, 0);
  const beacon = new THREE.Group(); beacon.name = 'depot_beacon'; dish.add(beacon);
  return { group, update(dt) { dish.rotation.y += dt * 0.8; beacon.rotation.y += dt * 4; } };
}

/** Accents for model `id` at `tier`, sized from `box` (the model's bounds in its own space), or null if it has none at that tier. */
export function tierFx(id: string, tier: number, box: THREE.Box3, twin = false): TierFx | null {
  const mk = FX[id]; if (!mk || box.isEmpty()) return null;
  const fx = mk(Math.max(0, Math.min(2, tier)), box, twin); if (fx) fx.group.name = 'tierfx_' + id + '_' + tier;
  return fx;
}
/** Model bounds in its own space (ignores the model's own transform and its parents). */
export function localBox(model: THREE.Object3D): THREE.Box3 {
  const p = model.parent, pos = model.position.clone(), q = model.quaternion.clone(), sc = model.scale.clone();
  if (p) p.remove(model);
  model.position.set(0, 0, 0); model.quaternion.identity(); model.scale.setScalar(1); model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model);
  model.position.copy(pos); model.quaternion.copy(q); model.scale.copy(sc); model.updateMatrixWorld(true);
  if (p) p.add(model);
  return box;
}
export const TIER_FX_IDS = Object.keys(FX);
