// t169: per-tier procedural accents for first-person models (towers and pad buildings).
// One base model per id (a TRELLIS.2 / Tripo GLB, or the procedural fallback), plus accents that grow with the tier so
// every upgrade reads in 3D: the same idea t168 used for the Arcane Obelisk's floating crystals, made reusable.
//
//   const fx = tierFx(id, tier, box);  // box = model bounds in the model's own space (metres, y up, stands on y=0)
//   if (fx) model.add(fx.group);       // ...then fx.update(dt) every frame; pass dt = 0 while paused so it all freezes
//
// Accents only add children to `fx.group`; they never touch the base model, colliders or game data.
import * as THREE from 'three';

export interface TierFx { group: THREE.Group; update(dt: number): void }
type Maker = (tier: number, box: THREE.Box3) => TierFx | null;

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
  arcane_obelisk(tier, box) {
    if (tier < 1) return null;
    const group = new THREE.Group(), y = top(box) + 0.32, x = cx(box), z = cz(box);
    const crystal = (r: number, h: number, c: number, name: string) => { const m = mesh(new THREE.OctahedronGeometry(1, 0), glowMat(c, 1.1 + tier * 0.35), name); m.scale.set(r, h, r); return m; };
    const head = crystal(0.2, 0.42, 0xb98cff, 'obelisk_crystal'); head.position.set(x, y, z); group.add(head);
    const orbit = new THREE.Group(); orbit.position.set(x, y - 0.2, z); group.add(orbit);
    if (tier >= 2) for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4, c = crystal(0.1, 0.24, 0xd0a8ff, 'obelisk_shard'); c.position.set(Math.cos(a) * 0.85, (i % 2) * 0.18, Math.sin(a) * 0.85); orbit.add(c); }
    let t = 0;
    return { group, update(dt) { t += dt; head.rotation.y += dt * 0.9; head.position.y = y + Math.sin(t * 1.6) * 0.06; orbit.rotation.y -= dt * 0.6; for (const c of orbit.children) c.rotation.y += dt * 2; } };
  },
  /** Tesla Coil. Tier 1: a charged ring circling the crown + arcs to it. Tier 2: + a second, counter-rotating gold ring and more arcs. */
  tesla_coil(tier, box) {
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
  /** Flame Melon Mortar. Tier 1: an iron reinforcing hoop + warm ember glow. Tier 2: a second hoop and a column of rising embers. */
  flame_melon_mortar(tier, box) {
    if (tier < 1) return null;
    const group = new THREE.Group(), x = cx(box), z = cz(box), w = halfW(box), iron = steel();
    const hoop = ring(Math.min(1.05, w * 0.95), 0.05, iron, 'mortar_hoop'); hoop.position.set(x, 0.32, z); group.add(hoop);
    if (tier >= 2) { const h2 = ring(Math.min(0.85, w * 0.8), 0.045, iron, 'mortar_hoop'); h2.position.set(x, 0.62, z); group.add(h2); }
    const glow = mesh(new THREE.SphereGeometry(0.32, 12, 8), basicGlow(tier >= 2 ? 0x60c8ff : 0xff7a20, 0.35), 'mortar_glow'); glow.position.set(x, top(box) - 0.25, z); group.add(glow);
    const em = embers(tier >= 2 ? 40 : 18, top(box) - 0.3, 0.25, 1.4, tier >= 2 ? 0x9adfff : 0xffa040, 0.07); em.pts.position.set(x, 0, z); group.add(em.pts);
    let t = 0;
    return { group, update(dt) { if (!dt) return; t += dt; glow.scale.setScalar(1 + Math.sin(t * 6) * 0.12 + Math.sin(t * 13.7) * 0.05); em.update(dt); } };
  },
  /** Firebase Bunker. Tier 1: a radio mast with a blinking light. Tier 2: + a scanning turret dome and a faint energy shield. */
  unsc_firebase(tier, box) {
    if (tier < 1) return null;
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
  unsc_depot(tier, box) {
    if (tier < 1) return null;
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

  // ---------------------------------------------------------------- pad buildings (ids from src/data/buildings.ts)
  /** Reactor. Tier 0: a slowly breathing core light. Tier 1: + a containment ring floating round the vessel. Tier 2: + two more rings and a gold ion halo. */
  reactor(tier, box) {
    const group = new THREE.Group(), x = cx(box), z = cz(box), y = top(box), col = tier === 2 ? G2 : G1;
    const core = mesh(new THREE.SphereGeometry(0.22 + tier * 0.05, 14, 10), basicGlow(col, 0.9), 'reactor_core'); core.position.set(x, y + 0.2 + tier * 0.15, z); group.add(core);
    const rings: THREE.Mesh[] = [];
    for (let i = 0; i < (tier === 0 ? 0 : tier === 1 ? 1 : 3); i++) { const r = ring(Math.max(1.05, halfW(box) * 1.04) + i * 0.12, 0.035, glowMat(i ? G2 : G1, 1.5), 'reactor_ring'); r.position.set(x, y * (0.45 + i * 0.18), z); r.rotation.y = i * 1.1; group.add(r); rings.push(r); }
    let t = 0;
    return { group, update(dt) {
      if (!dt) return; t += dt; core.scale.setScalar(1 + Math.sin(t * (2 + tier)) * 0.12);
      rings.forEach((r, i) => { r.rotation.z += dt * (0.8 + i * 0.5) * (i % 2 ? -1 : 1); r.rotation.x = Math.PI / 2 + Math.sin(t * 0.7 + i) * 0.18; });
    } };
  },
  /** Supply Pad. Tier 1: a rotating amber beacon on the crane. Tier 2: + the freight lift platform rides up and down. */
  supply(tier, box) {
    if (tier < 1) return null;
    const group = new THREE.Group();
    const beacon = new THREE.Group(); beacon.name = 'supply_beacon'; beacon.position.set(-1.4, 3.1, 1.3);
    beacon.add(mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.14, 10), basicGlow(0xffa030, 0.95), 'supply_lamp'));
    const beam = mesh(new THREE.ConeGeometry(0.2, 1.1, 10, 1, true), basicGlow(0xffb050, 0.16), 'supply_beam'); beam.rotation.z = -Math.PI / 2; beam.position.x = 0.55; beacon.add(beam); group.add(beacon);
    let crate: THREE.Mesh | null = null;
    if (tier >= 2) { crate = mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), new THREE.MeshStandardMaterial({ color: 0x5a6040, roughness: 0.8 }), 'supply_freight'); crate.castShadow = true; crate.position.set(0.58, 0.5, -1.1); group.add(crate); }
    void box; let t = 0;
    return { group, update(dt) { if (!dt) return; t += dt; beacon.rotation.y += dt * 4; if (crate) crate.position.y = 0.5 + (0.5 - 0.5 * Math.cos(t * 0.9)) * 2.4; } };
  },
  /** Freestanding field marker, upgraded to a signal mast and finally an armoured beacon. */
  barracks(tier, box) {
    const group = new THREE.Group();
    // Stand just inside the front corner of the pad, independent of the roof silhouette.
    group.position.set(box.max.x - 0.58, box.min.y, box.max.z - 0.14);
    const iron = steel();
    const postHeight = tier === 0 ? 0.92 : Math.max(1.7, (box.max.y - box.min.y) * 0.83);
    function plate(name: string, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) {
      const part = mesh(new THREE.BoxGeometry(w, h, d), mat, name);
      part.position.set(x, y, z);
      group.add(part);
      return part;
    }
    plate('barracks_post', 0.075, postHeight, 0.075, 0, postHeight / 2, 0, iron);
    plate('barracks_sign', 0.45, 0.27, 0.06, 0, 0.76, 0.05, iron);
    const paint = new THREE.MeshStandardMaterial({ color: 0xffcf70, roughness: 0.85 });
    for (const side of [-1, 1]) {
      const stripe = plate('barracks_chevron', 0.16, 0.045, 0.012, side * 0.07, 0.76, 0.085, paint);
      stripe.rotation.z = -side * 0.42;
    }
    if (tier === 0) return { group, update() {} };

    const lens = basicGlow(0xffeac1, 0.96);
    for (const side of [-1, 1]) {
      plate('barracks_floodlight', 0.17, 0.14, 0.11, side * 0.105, postHeight - 0.09, 0, iron);
      plate('barracks_lens', 0.14, 0.10, 0.015, side * 0.105, postHeight - 0.09, 0.06, lens);
    }
    const cloth = new THREE.PlaneGeometry(0.57, 0.25, 8, 2);
    cloth.translate(-0.285, -0.125, 0);
    const flag = mesh(cloth, new THREE.MeshBasicMaterial({ color: tier === 1 ? 0xbf7627 : 0x426db2, side: THREE.DoubleSide }), 'barracks_flag');
    flag.position.set(-0.036, postHeight - 0.20, 0);
    group.add(flag);
    const vertices = cloth.getAttribute('position') as THREE.BufferAttribute;
    vertices.setUsage(THREE.DynamicDrawUsage);
    let beacon: THREE.Mesh | undefined;
    if (tier === 2) {
      for (const side of [-1, 1]) {
        const guard = plate('barracks_armour', 0.10, 0.68, 0.20, side * 0.13, 0.35, 0, iron);
        guard.rotation.z = side * 0.18;
      }
      const panel = new THREE.MeshStandardMaterial({ color: 0x405568, metalness: 0.22, roughness: 0.75 });
      const shieldLight = basicGlow(0x78cfff, 0.88);
      for (const side of [-1, 1]) {
        const x = cx(box) - group.position.x + side * (box.max.x - box.min.x) * 0.30;
        const wall = plate('barracks_blast_shield', 0.64, 0.72, 0.16, x, 0.54, -0.04, panel);
        wall.rotation.x = -0.12;
        plate('barracks_shield_strip', 0.40, 0.035, 0.022, x, 0.65, 0.035, shieldLight);
      }
      beacon = mesh(new THREE.OctahedronGeometry(0.15), basicGlow(0x80ddff, 0.95), 'barracks_beacon');
      beacon.position.y = postHeight + 0.14;
      group.add(beacon);
    }
    let seconds = 0;
    return { group, update(dt) {
      if (dt <= 0) return;
      seconds += dt;
      for (let i = 0; i < vertices.count; i++) {
        const x = vertices.getX(i);
        vertices.setZ(i, x * (0.18 * Math.sin(9 * x - 4 * seconds) + 0.06 * Math.sin(17 * x - 6 * seconds)));
      }
      vertices.needsUpdate = true;
      if (beacon) {
        beacon.rotation.y = seconds * 1.4;
        beacon.scale.setScalar(1 + 0.12 * Math.sin(seconds * 3));
      }
    } };
  },
};

/** Accents for model `id` at `tier`, sized from `box` (the model's bounds in its own space), or null if it has none at that tier. */
export function tierFx(id: string, tier: number, box: THREE.Box3): TierFx | null {
  const mk = FX[id]; if (!mk || box.isEmpty()) return null;
  const fx = mk(Math.max(0, Math.min(2, tier)), box); if (fx) fx.group.name = 'tierfx_' + id + '_' + tier;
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
