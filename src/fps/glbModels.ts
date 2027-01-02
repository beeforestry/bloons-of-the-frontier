// t71: Blender-authored GLBs (painterly v3 look) for Possess — bloons, key towers, scavenger, viewmodel guns.
// Built by art_src/glb_t71/scripts/build_meshes.py (+ refine_sprite_towers.py). No ripped BTD/PvZ/Halo art.
// t72: tower_dart + gun_dart are the refined Dart Scout (art_src/glb_t72/scripts/build_dart_scout.py, matches dart_monkey_2.webp).
// t76: every first-person enemy (bloons, bugs, bosses) has its own GLB from art_src/glb_t76/scripts/build_enemies.py.
// t73: tower_sniper + gun_sniper are the refined Marksman Scout (art_src/glb_t73/scripts/build_marksman.py, matches sniper_monkey_2.webp).
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { weaverTemplate } from './weaver3d';
import { brambleTemplate } from './bramble3d';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';

import { detailSurface, groundBounce } from './surfaceDetail';
import { BUG_BUILD } from './bugs3d';
import { bloonModel, isBloonModel } from './bloons3d';
import { TROOP_BUILD, spartanShield } from './troops3d';
import { buildTrooper } from './trooper3d';
import { buildSolid, isTrooper, still } from './solid3d';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder); // t150: Tripo Marksman is meshopt + WebP
const sceneCache = new Map<string, Promise<THREE.Group>>();
const geoCache = new Map<string, Promise<THREE.BufferGeometry>>();

/** t201: bugs and Vanguard infantry are sculpted in code (bugs3d.ts / troops3d.ts); `<name>@lo` is the light version for far
 *  away and weak devices. `?creatures=old` brings the Blender GLBs back. */
const LOOKS = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('creatures') : null, OLD_CREATURES = LOOKS === 'old', SCULPTED = LOOKS === 'sculpt';
const base = (name: string) => name.replace(/@.*/, '');
export const isCreature = (name: string) => !OLD_CREATURES && (base(name) in BUG_BUILD || base(name) in TROOP_BUILD || (hasSolid(base(name)) && /^(unit|bug)_/.test(name) && base(name) !== 'bug_titan'));
/** t207: this creature's look is a file still on its way: draw `<name>@sc` (the sculpted model, there at once) until it arrives. */
export const skinPending = (name: string) => isCreature(name) && (base(name) in BUG_BUILD || base(name) in TROOP_BUILD) && (hasSkin(base(name)) || hasSolid(base(name))) && !skinReady.has(base(name));
const hasSkin = (id: string) => glbShipped(id + '_skin') && !SCULPTED, skinReady = new Set<string>();
/** t253: the first-person twins of the map pictures (art_src/topdown/solid.py): assets/solid/<look>.glb, and a light one in assets/solid/lite/
 *  for phones, weak computers and browsers that can't open AVIF. Units that walk hold both detail levels in one file. */
declare const __SOLID_FILES__: string[] | undefined;
const SOLIDS = new Set<string>(typeof __SOLID_FILES__ !== 'undefined' ? __SOLID_FILES__ : []);
const solidKey = (id: string) => id.replace(/^unit_/, '');
function hasSolid(id: string) { return !SCULPTED && !OLD_CREATURES && SOLIDS.has(solidKey(id)); }
/** The name that loads a look's twin, or undefined when it has none. */
export const solidGlb = (look: string): string | undefined => (hasSolid(look) ? 'solid/' + look : undefined);
export const isSolid = (name: string) => name.startsWith('solid/');
let lite = false;
/** Set once, when first person starts: light files only. */
export function setSolidLite(on: boolean) { lite = on; }
const solidFile = (key: string): Promise<THREE.Group> => { const get = (dir: string) => loader.loadAsync(assetUrl(`assets/solid/${dir}${key}.glb`)).then((g) => g.scene); return lite ? get('lite/') : get('').catch(() => get('lite/')); };
/** t207: soldiers and the Beekeeper wear their own 2D art on a TRELLIS body (`<id>_skin.glb`, both detail levels in one file).
 *  If the file is missing or fails to load, the sculpted model stands in. */
const skins = new Map<string, Promise<THREE.Object3D>>();
function loadSkin(id: string, lo: boolean): Promise<THREE.Group> {
  let p = skins.get(id); if (!p) skins.set(id, p = loader.loadAsync(assetUrl(`assets/glb/${id}_skin.glb`)).then((g) => g.scene));
  return p.then((sc) => { const g = buildTrooper(sc, lo); if (id === 'unit_spartan_1') g.add(spartanShield(lo ? 0.5 : 0.86)); return g; });
}
/** Shared raw GLB scene for runtime skeletal skinning (m2mTroops.ts), reusing the exact same cached promise as loadSolid/loadSkin. */
export function loadTrooperRawScene(id: string): Promise<THREE.Object3D> | null {
  if (!hasSolid(id) && !hasSkin(id)) return null;
  let p = skins.get(id);
  if (!p) skins.set(id, p = hasSolid(id) ? solidFile(solidKey(id)) : loader.loadAsync(assetUrl(`assets/glb/${id}_skin.glb`)).then((g) => g.scene));
  return p;
}
function loadSolid(id: string, lo: boolean): Promise<THREE.Group> {
  let p = skins.get(id); if (!p) skins.set(id, p = solidFile(solidKey(id)));
  return p.then((sc) => { const g = isTrooper(sc) ? buildTrooper(sc, lo) : buildSolid(sc, lo); if (id === 'unit_spartan_1') g.add(spartanShield(lo ? 0.5 : 0.86)); return g; });
}
/** Things seen from below get the light the ground throws back. */
function bounced(g: THREE.Group): THREE.Group { g.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.isMeshStandardMaterial) groundBounce(m); }); return g; }
/** t253: a look's own scene, shared: clone it. Undefined when it has no twin. */
export const solidScene = (look: string): Promise<THREE.Group> | undefined => { const n = solidGlb(look); return n ? loadScene(n) : undefined; };
/** t274: always the light file: for things that are small and many. */
const lights = new Map<string, Promise<THREE.Group>>();
export function lightSolid(key: string): Promise<THREE.Group> | undefined {
  if (!hasSolid(key)) return undefined; if (lite) { const p = sceneCache.get('solid/' + key); if (p) return p; } // (already the one in use)
  let p = lights.get(key); if (!p) { lights.set(key, p = loader.loadAsync(assetUrl(`assets/solid/lite/${key}.glb`)).then((g) => g.scene)); p.catch(() => lights.delete(key)); } return p;
}
function loadScene(name: string): Promise<THREE.Group> {
  let p = sceneCache.get(name);
  if (!p && isCreature(name)) {
    const id = base(name), sculpt = () => { const f = BUG_BUILD[id] ?? TROOP_BUILD[id]; if (!f) throw new Error('no stand-in for ' + id); return f(name === id ? 0.86 : 0.5); };
    const shade = (g: THREE.Group) => { g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.castShadow = (m.material as THREE.Material).name === 'creature'; m.receiveShadow = m.castShadow; } }); return g; };
    p = (hasSkin(id) || hasSolid(id)) && !name.endsWith('@sc') ? (hasSolid(id) ? loadSolid : loadSkin)(id, name !== id).catch((err) => { console.warn('skin', id, err); return sculpt(); }).then((g) => { skinReady.add(id); return shade(g); }) : Promise.resolve(shade(sculpt()));
    sceneCache.set(name, p);
  }
  if (!p && isBloonModel(name) && hasSolid(name)) sceneCache.set(name, p = solidFile(name).then(still).then((g) => (name === 'bloon_moab' ? bounced(g) : g)).catch(() => bloonModel(name))); // t253: riveted lead, cracked glaze and the blimp's painted plates
  if (!p && !OLD_CREATURES && isBloonModel(name)) { const m = bloonModel(name); if (name === 'bloon_moab') groundBounce((m.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial); sceneCache.set(name, p = Promise.resolve(m)); } // t249, t251
  if (!p && name === 'bramble') sceneCache.set(name, p = brambleTemplate());
  if (!p && name === 'weaver') sceneCache.set(name, p = weaverTemplate());
  if (!p && isSolid(name)) sceneCache.set(name, p = solidFile(name.slice(6)).then(still).then((g) => (/zeppelin/.test(name) ? bounced(g) : g)));
  if (!p) {
    p = loader.loadAsync(assetUrl(`assets/glb/${name}.glb`)).then((g) => {
      const root = g.scene;
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        m.castShadow = true;
        m.receiveShadow = true;
        const mat = m.material as THREE.MeshStandardMaterial;
        if (mat && m.geometry.hasAttribute('uv')) detailSurface(mat);
        if (mat && 'envMapIntensity' in mat) mat.envMapIntensity = 0.85;
        if (mat?.isMeshStandardMaterial && /zeppelin|moab|gargoyle/.test(name)) groundBounce(mat);
      });
      return root;
    });
    sceneCache.set(name, p);
  }
  return p;
}

/** t253: a one-piece twin as geometry + material, for things drawn by the dozen; null when there is none (or it can't be had). */
export async function solidPart(look: string): Promise<GlbPart | null> {
  const n = solidGlb(look); if (!n) return null; const p = await loadGlbParts(n).catch(() => [] as GlbPart[]); return p[0] ?? null;
}
/** First mesh geometry from a GLB (merged world-baked), suitable for InstancedMesh. */
export function loadGlbGeometry(name: string): Promise<THREE.BufferGeometry> {
  let p = geoCache.get(name);
  if (!p) {
    p = loadScene(name).then((root) => {
      root.updateMatrixWorld(true);
      const geos: THREE.BufferGeometry[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const g = m.geometry.clone();
        g.applyMatrix4(m.matrixWorld);
        geos.push(g);
      });
      if (!geos.length) return new THREE.SphereGeometry(0.5, 12, 8);
      // Prefer single geo; if multiple, merge via BufferGeometryUtils-less simple path: use largest
      geos.sort((a, b) => (b.getAttribute('position')?.count ?? 0) - (a.getAttribute('position')?.count ?? 0));
      const geo = geos[0];
      geo.computeVertexNormals();
      return geo;
    });
    geoCache.set(name, p);
  }
  return p;
}

/** t76: every mesh primitive of a GLB as world-baked {geometry, material} parts — one InstancedMesh each. */
export type GlbPart = { geometry: THREE.BufferGeometry; material: THREE.Material };
const partsCache = new Map<string, Promise<GlbPart[]>>();
export function loadGlbParts(name: string): Promise<GlbPart[]> {
  let p = partsCache.get(name);
  if (!p) {
    p = loadScene(name).then((root) => {
      root.updateMatrixWorld(true);
      const parts: GlbPart[] = [];
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh || !m.geometry) return;
        const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld);
        parts.push({ geometry: g, material: Array.isArray(m.material) ? m.material[0] : m.material });
      });
      return parts;
    });
    partsCache.set(name, p);
  }
  return p;
}

/** t236: a tower built of a dozen plain-coloured pieces is a dozen draws, and there is no cap on towers now: the still, untextured pieces
 *  become one mesh that carries each piece's colour, roughness, metal and glow per vertex. It looks the same. */
const packed = new Map<string, Promise<THREE.Group>>();
let packMat: THREE.MeshStandardMaterial | null = null;
function packMaterial() {
  if (packMat) return packMat;
  const m = packMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, side: THREE.DoubleSide }); m.name = 'packed';
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aRM; attribute vec3 aGlow; varying vec2 vRM; varying vec3 vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = aRM; vGlow = aGlow;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRM; varying vec3 vGlow;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vGlow;');
  };
  m.customProgramCacheKey = () => 'packed'; return m;
}
export function loadTowerGlb(name: string): Promise<THREE.Group> {
  let p = packed.get(name);
  if (!p) packed.set(name, p = loadScene(name).then((src) => {
    const root = src.clone(true); root.updateMatrixWorld(true); const inv = root.matrixWorld.clone().invert(), take: THREE.Mesh[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh, q = m.material as THREE.MeshStandardMaterial; if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || Array.isArray(m.material) || !q.isMeshStandardMaterial || m.morphTargetInfluences?.length) return;
      if (q.map || q.normalMap || q.roughnessMap || q.metalnessMap || q.emissiveMap || q.aoMap || q.transparent || q.alphaTest > 0 || q.vertexColors || q.flatShading || (q as THREE.MeshPhysicalMaterial).isMeshPhysicalMaterial || !m.geometry.getAttribute('normal')) return;
      take.push(m);
    });
    if (take.length < 3) return root;
    const geos = take.map((m) => {
      const q = m.material as THREE.MeshStandardMaterial, src2 = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry, g = new THREE.BufferGeometry(), n = src2.getAttribute('position').count;
      const plain = (a: THREE.BufferAttribute | THREE.InterleavedBufferAttribute) => { const f = new Float32Array(n * 3); for (let i = 0; i < n; i++) { f[i * 3] = a.getX(i); f[i * 3 + 1] = a.getY(i); f[i * 3 + 2] = a.getZ(i); } return new THREE.BufferAttribute(f, 3); }; // meshopt files hold small integers
      const fill = (v: number[]) => { const f = new Float32Array(n * v.length); for (let i = 0; i < f.length; i++) f[i] = v[i % v.length]; return new THREE.BufferAttribute(f, v.length); };
      g.setAttribute('position', plain(src2.getAttribute('position') as THREE.BufferAttribute)); g.setAttribute('normal', plain(src2.getAttribute('normal') as THREE.BufferAttribute)); g.applyMatrix4(inv.clone().multiply(m.matrixWorld));
      g.setAttribute('color', fill([q.color.r, q.color.g, q.color.b])); g.setAttribute('aRM', fill([q.roughness, q.metalness])); const k = q.emissiveIntensity; g.setAttribute('aGlow', fill([q.emissive.r * k, q.emissive.g * k, q.emissive.b * k])); return g;
    });
    const mesh = new THREE.Mesh(mergeGeometries(geos)!, packMaterial()); mesh.name = 'packed'; mesh.castShadow = take[0].castShadow; mesh.receiveShadow = take[0].receiveShadow;
    for (const m of take) { m.removeFromParent(); for (const c of [...m.children]) root.attach(c); } root.add(mesh); return root;
  }));
  return p.then((s) => s.clone(true));
}
export function loadGlbClone(name: string): Promise<THREE.Group> {
  return loadScene(name).then((s) => s.clone(true));
}

/** t169: GLB names (no extension) present in public/assets/glb at build time (vite.config.ts `__GLB_FILES__`). */
declare const __GLB_FILES__: string[] | undefined;
const SHIPPED = new Set<string>(typeof __GLB_FILES__ !== 'undefined' ? __GLB_FILES__ : []);
export const glbShipped = (name: string) => SHIPPED.has(name);

/** Tower id → Blender hero GLB (max-tier silhouette / sprite-projected). */
export const TOWER_GLB: Record<string, string> = {
  dart_monkey: 'tower_dart_tripo',
  sniper_monkey: 'tower_sniper_tripo', // t150: Tripo3D Marksman (Sebastian's account), decimated 502k -> 20k tris, 1024 WebP, meshopt
  glue_slinger: 'tower_glue_slinger_trellis', // t187: Microsoft TRELLIS image-to-3D (trellis-community/TRELLIS) from our own sprite glue_slinger_2.webp; replaces the old tower_glue.glb
  arcane_obelisk: 'tower_arcane_obelisk_trellis',
  unsc_autoturret: 'tower_unsc_autoturret', // t189: Blender hard-surface Frontier Autoturret (art_src/glb_t189/build_autoturret.py) after our own sprites turret_base_* / unsc_autoturret_head_*; 9.6k tris, meshopt, base on y=0, barrels +X // t168: TRELLIS.2 image-to-3D from our own 2D sprite arcane_obelisk_0.webp, 12k tris, 512 WebP, meshopt, 328 KB
};

export const BLOON_GLB_IDS = ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic'] as const;

/** t77: Vanguard deployable troops -> one Blender GLB per (unit, tier), modelled on public/assets/v3/<id>_<tier>.webp.
 *  Code ids stay unsc-era (marine/odst/spartan/warthog/scorpion); display names are Frontier Marines, Orbital Drop
 *  Troopers, Aegis Operative, Raider Buggy, Bulwark Scorpion. Infantry are instanced; the two vehicles are clones. */
export const UNIT_GLB_IDS = ['marine', 'odst', 'spartan', 'warthog', 'scorpion', 'farmhand', 'monkey_soldier', 'ranger', 'paladin', 'line_watch', 'antitank'] as const;
/** t108: the free Sprout Farmhand collector (farmhand_0 Farmhand / farmhand_1 Foreman sprites) has 2 tiers. */
const UNIT_GLB_TIERS: Record<string, number> = { farmhand: 2, line_watch: 4 };
export const UNIT_GLB_VEHICLES = new Set<string>(['warthog', 'scorpion']);
/** The Scorpion is the tank's own model, a size smaller, as on the map (Renderer's SCORPION). */
const SCORPION_LOOK = [0, 4, 6];
export function unitGlb(id: string, tier: number): string | undefined {
  const t3 = Math.max(0, Math.min(2, tier)), twin = id === 'scorpion' ? solidGlb('bulwark_' + SCORPION_LOOK[t3]) : UNIT_GLB_VEHICLES.has(id) ? solidGlb(`${id}_${t3}`) : undefined; if (twin) return twin; // t253
  return (UNIT_GLB_IDS as readonly string[]).includes(id) ? `unit_${id}_${Math.max(0, Math.min((UNIT_GLB_TIERS[id] ?? 3) - 1, tier))}` : undefined;
}

/** t77: first-person viewmodel guns for the Vanguard troops, built from the same Blender parts as their world models.
 *  Exported along +X with the butt / mount pivot at the origin. tip = muzzle distance, barrel = muzzle height (m). */
export const UNIT_VM: Record<string, { tip: number; barrel: number }> = {
  gun_vg_rifle: { tip: 0.9, barrel: 0.022 }, gun_vg_rifle_scope: { tip: 0.9, barrel: 0.022 }, gun_vg_smg: { tip: 0.67, barrel: 0.02 },
  gun_vg_br: { tip: 0.96, barrel: 0.022 }, gun_aegis_beam: { tip: 0.98, barrel: 0.02 },
  gun_raider_mg: { tip: 2.05, barrel: 0.1 }, gun_raider_rotary: { tip: 1.16, barrel: 0 }, gun_raider_rotary_cyan: { tip: 1.16, barrel: 0 },
  gun_scorpion_cannon: { tip: 4.73, barrel: 0 }, gun_scorpion_cannon_blue: { tip: 4.62, barrel: 0 },
};
export function unitVmGlb(id: string, tier: number): string | undefined {
  const t = Math.max(0, Math.min(2, tier));
  switch (id) {
    case 'marine': return t ? 'gun_vg_rifle_scope' : 'gun_vg_rifle';
    case 'odst': return t ? 'gun_vg_br' : 'gun_vg_smg';
    case 'spartan': return t === 2 ? 'gun_aegis_beam' : 'gun_vg_rifle_scope';
    case 'skyranger': return ['gun_raider_rotary', 'gun_raider_rotary', 'gun_raider_rotary_cyan'][t];
    case 'warthog': return ['gun_raider_mg', 'gun_raider_rotary', 'gun_raider_rotary_cyan'][t];
    case 'scorpion': return t === 2 ? 'gun_scorpion_cannon_blue' : 'gun_scorpion_cannon';
    default: return undefined;
  }
}

/** t158: Tripo3D H2.5 first-person weapon + gloved hands viewmodels (barrel along -Z, top +Y). */
export interface TripoVmSpec {
  glb: string;
  base: [number, number, number];
  phoneBase: [number, number, number];
  rot: [number, number, number];
  scale: number;
  muzzle: [number, number, number];
  flashK: number;
}
export const TRIPO_VM: Record<string, TripoVmSpec> = {
  marine: {
    glb: 'vm_rifle_hands_tripo',
    base: [0.22, -0.26, -0.50],
    phoneBase: [0.14, -0.27, -0.58],
    rot: [0.02, 0.08, 0.0],
    scale: 1.0,
    muzzle: [-0.13, 0.135, -0.45],
    flashK: 0.75,
  },
  odst: {
    glb: 'vm_rifle_hands_tripo',
    base: [0.22, -0.26, -0.50],
    phoneBase: [0.14, -0.27, -0.58],
    rot: [0.02, 0.08, 0.0],
    scale: 1.0,
    muzzle: [-0.13, 0.135, -0.45],
    flashK: 0.75,
  },
  sniper_monkey: {
    glb: 'vm_sniper_hands_tripo',
    base: [0.15, -0.20, -0.52],
    phoneBase: [0.09, -0.20, -0.58],
    rot: [0.01, 0.03, 0.0],
    scale: 1.05,
    muzzle: [0.048, 0.145, -0.54],
    flashK: 1.2,
  },
  spartan: {
    glb: 'vm_heavy_hands_tripo',
    base: [0.22, -0.34, -0.56],
    phoneBase: [0.13, -0.34, -0.62],
    rot: [0.02, 0.09, 0.0],
    scale: 0.92,
    muzzle: [0.0, 0.14, -0.40],
    flashK: 1.25,
  },
  super_monkey: {
    glb: 'vm_heavy_hands_tripo',
    base: [0.22, -0.34, -0.56],
    phoneBase: [0.13, -0.34, -0.62],
    rot: [0.02, 0.09, 0.0],
    scale: 0.92,
    muzzle: [0.0, 0.14, -0.40],
    flashK: 1.35,
  },
};

/** t169: the next TRELLIS.2 tower models (scripts/trellis2-generate.py + trellis2-optimize.mjs). Each one is used as soon as
 *  public/assets/glb/<name>.glb is committed (no code change); until then the tower keeps its procedural towers3d.ts model.
 *  Either way Possess adds the per-tier accents from tierFx.ts on top. */
export const TOWER_GLB_NEXT: Record<string, string> = {
  tesla_coil: 'tower_tesla_coil_trellis',
  flame_melon_mortar: 'tower_flame_melon_mortar_trellis',
  unsc_firebase: 'tower_unsc_firebase_trellis',
  money_monkey: 'tower_money_monkey_trellis', // t187: Microsoft TRELLIS image-to-3D (trellis-community/TRELLIS) from our own sprite money_monkey_1.webp
  // t194: sunflower ships; the others switch over as soon as their file is committed (TRELLIS, then scripts/trellis-clean.mjs)
  sunflower: 'tower_sunflower_trellis',
  repeater_gatling: 'tower_repeater_gatling_trellis',
  chomper: 'tower_chomper_trellis',
  hypno_shroom: 'tower_hypno_shroom_trellis',
  solar_pea_fusion: 'tower_solar_pea_fusion_trellis',
  gatling_cherry_bomber: 'tower_gatling_cherry_bomber_trellis',
  banana_drop: 'tower_banana_drop_trellis',
};
/** Per-tier tower GLBs (Tier 0 / 1 / 2 swap models on upgrade in FPS). */
export const TOWER_TIER_GLB: Record<string, readonly string[]> = {
  langstrom_beebox: ['tower_langstrom_beebox_0', 'tower_langstrom_beebox_1', 'tower_langstrom_beebox_2'],
  // Supply Depot: original Blender models after our own unsc_depot_{0,1,2}.webp (art_src/glb_depot1228)
  unsc_depot: ['tower_unsc_depot_0', 'tower_unsc_depot_1', 'tower_unsc_depot_2'],
};
/** Tower id (+ optional tier) → GLB to load, or undefined for the procedural model. */
export function towerGlb(id: string, tier = 0): string | undefined {
  const twin = solidGlb(`${id}_${Math.max(0, Math.min(2, tier))}`) ?? (solidGlb(id + '_1') ? undefined : solidGlb(id + '_0')); if (twin) return twin; // t253: a single look serves every step; a step left out on purpose keeps its older, better model
  const tiered = TOWER_TIER_GLB[id];
  if (tiered) return tiered[Math.max(0, Math.min(tier, tiered.length - 1))];
  const n = TOWER_GLB[id] ?? TOWER_GLB_NEXT[id];
  return n && (id in TOWER_GLB || glbShipped(n)) ? n : undefined;
}

/** t169: pad building id (src/data/buildings.ts) → GLB, same pattern as TOWER_GLB (GLTFLoader + MeshoptDecoder, base on y=0,
 *  centred, fits the 3.4 m pad). Loaded automatically once public/assets/glb/<name>.glb exists; until then Possess draws
 *  buildingMesh3d() in buildings3d.ts. The tier accents in tierFx.ts go on top of either. */
export const BUILDING_GLB: Record<string, string> = {
  // reactor: our own model from buildings3d.ts (the generated bldg_reactor_trellis.glb looked muddy up close and never changed with the tier)
  supply: 'bldg_supply_trellis',
  barracks: 'bldg_barracks_trellis',
};
export function buildingGlb(id: string, tier = 0): string | undefined {
  const twin = solidGlb(`${id}_${Math.max(0, Math.min(2, tier))}`); if (twin) return twin; // t253
  const n = BUILDING_GLB[id]; return n && glbShipped(n) ? n : undefined;
}
