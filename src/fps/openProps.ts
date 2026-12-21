// =============================================================================
// Batch 1 open-source 3D props (scripts/fetch-open-assets.mjs, scripts/open-assets/batch1-morro-cabras.json).
//   El Morro (morro):      Poly Haven CC0 naval cannon on the upper battery + gun deck, a Dutch merchant ship at anchor
//                          in the bay, wooden lanterns / colonial crates / a treasure chest by the plaza and sally port.
//   Isla de Cabras (tropical): a wooden rowboat (0 A.D. art, CC BY-SA 3.0) moored off the south shore by El Cañuelo,
//                          Poly Haven CC0 anthurium + money-tree (pachira) tropical plants, crates, chest and lantern on the shore.
// Everything is decorative and static (no collision), seated on the terrain with standH / rawH so nothing floats.
// Credits: CREDITS_military.md → "Batch 1".
// =============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const cache = new Map<string, Promise<THREE.Group>>();
function load(name: string): Promise<THREE.Group> {
  let p = cache.get(name);
  if (!p) {
    p = loader.loadAsync(assetUrl(`assets/props/${name}.glb`)).then((g) => g.scene);
    cache.set(name, p);
  }
  return p;
}

export type Ground = {
  /** standing height (never below the water surface), map px */
  stand: (x: number, y: number) => number;
  /** raw terrain height (below water offshore), map px */
  raw: (x: number, y: number) => number;
  water: number;
  S: number;
};

type Place = {
  name: string;
  /** map px */
  x: number; y: number;
  /** yaw, radians (model forward is +Z) */
  ry?: number;
  /** uniform scale (models are in metres) */
  s?: number;
  /** 'ground' = seat on the terrain; 'water' = float with the waterline at `draft` m above the model origin */
  mode?: 'ground' | 'water';
  draft?: number;
  /** extra vertical offset (m) */
  dy?: number;
  /** tint for night readability of lantern glass */
  glow?: boolean;
};

const MORRO: Place[] = [
  // Santa Barbara battery (upper north-west terreplein, ~42.5 m), guns pointing out to the ocean
  { name: 'ph_cannon_01', x: 2290, y: 1175, ry: Math.PI + 0.1, s: 1.6 },
  { name: 'ph_cannon_01', x: 2350, y: 1160, ry: Math.PI + 0.3, s: 1.6 },
  { name: 'ph_cannon_01', x: 2405, y: 1170, ry: Math.PI + 0.5, s: 1.6 },
  { name: 'ph_wooden_crate_02', x: 2320, y: 1215, ry: 0.4 },
  { name: 'ph_treasure_chest', x: 2380, y: 1210, ry: -0.6 },
  { name: 'ph_wooden_lantern_01', x: 2262, y: 1212, ry: 0.3, s: 1.6 },
  // main plaza (~42 m), facing the bay to the west over the curtain wall
  { name: 'ph_cannon_01', x: 2425, y: 1500, ry: -Math.PI / 2, s: 1.6 },
  { name: 'ph_cannon_01', x: 2425, y: 1565, ry: -Math.PI / 2, s: 1.6 },
  { name: 'ph_wooden_crate_02', x: 2455, y: 1532, ry: 1.3 },
  // foot of the fort on the esplanade side (moat / glacis, ~32 m): lanterns, crates, chest
  { name: 'ph_wooden_lantern_01', x: 2255, y: 1560, ry: 0.3, s: 1.6 },
  { name: 'ph_wooden_crate_02', x: 2230, y: 1530, ry: 1.2 },
  { name: 'ph_wooden_crate_02', x: 2236, y: 1542, ry: 1.0, dy: 0.46 },
  { name: 'ph_treasure_chest', x: 2270, y: 1548, ry: 2.4 },
  { name: 'ph_wooden_lantern_01', x: 2200, y: 1562, ry: -0.4, s: 1.6 },
  // merchant ship at anchor in the bay, north of the fort
  { name: 'ph_dutch_ship_medium', x: 2950, y: 760, ry: 2.2, s: 1.0, mode: 'water', draft: 0.6 },
];

const CABRAS: Place[] = [
  // south shore by El Canuelo: rowboat moored in the shallows
  { name: 'oad_rowboat', x: 640, y: 1560, ry: 1.2, s: 1.25, mode: 'water', draft: 0.25 },
  // shore supplies
  { name: 'ph_wooden_crate_02', x: 610, y: 1470, ry: 0.5 },
  { name: 'ph_wooden_crate_02', x: 622, y: 1480, ry: 0.9 },
  { name: 'ph_treasure_chest', x: 590, y: 1486, ry: -0.8 },
  { name: 'ph_wooden_lantern_01', x: 600, y: 1458, ry: 0.2, s: 1.6 },
  // tropical PBR plants along the south shore and around the fort approach
  { name: 'ph_pachira_aquatica_01', x: 720, y: 1490, ry: 0.4, s: 2.2 },
  { name: 'ph_pachira_aquatica_01', x: 840, y: 1500, ry: 2.1, s: 2.6 },
  { name: 'ph_pachira_aquatica_01', x: 560, y: 1230, ry: 1.3, s: 2.4 },
  { name: 'ph_anthurium_botany_01', x: 700, y: 1512, ry: 0.9, s: 2.0 },
  { name: 'ph_anthurium_botany_01', x: 760, y: 1520, ry: 2.4, s: 2.2 },
  { name: 'ph_anthurium_botany_01', x: 880, y: 1525, ry: 1.7, s: 2.0 },
  { name: 'ph_anthurium_botany_01', x: 540, y: 1262, ry: 0.2, s: 2.2 },
  { name: 'ph_pachira_aquatica_01', x: 1010, y: 1500, ry: 3.0, s: 2.4 },
  { name: 'ph_anthurium_botany_01', x: 1060, y: 1520, ry: 1.1, s: 2.2 },
];

function prep(o: THREE.Object3D) {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    for (const mm of mats) {
      const st = mm as THREE.MeshStandardMaterial;
      if ('envMapIntensity' in st) st.envMapIntensity = 0.85;
      if (st.alphaMap || st.alphaTest > 0) st.side = THREE.DoubleSide;
    }
  });
}

/** Lowest terrain height under the footprint (so a prop on a slope does not hover on its downhill side). */
function seat(g: Ground, x: number, y: number, r: number) {
  let lo = Infinity;
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) lo = Math.min(lo, g.stand(x + dx, y + dy));
  return lo;
}

export async function placeOpenProps(mapId: string, scene: THREE.Scene, g: Ground, alive: () => boolean): Promise<THREE.Group | null> {
  const list = mapId === 'morro' ? MORRO : mapId === 'tropical' ? CABRAS : null;
  if (!list) return null;
  const group = new THREE.Group(); group.name = 'openProps';
  const names = [...new Set(list.map((p) => p.name))];
  const loaded = new Map<string, THREE.Group>();
  await Promise.all(names.map((n) => load(n).then((s) => loaded.set(n, s)).catch((e) => console.warn('open prop', n, e))));
  if (!alive()) return null;
  const placed: Record<string, number> = {};
  for (const p of list) {
    const src = loaded.get(p.name); if (!src) continue;
    const o = src.clone(true); prep(o);
    const s = p.s ?? 1; o.scale.setScalar(s); o.rotation.y = p.ry ?? 0;
    let y: number;
    if (p.mode === 'water') {
      // keep afloat where the sea is deep enough; otherwise rest on the bottom / shore
      const bottom = g.raw(p.x, p.y);
      y = Math.max(g.water - (p.draft ?? 0.3), bottom) + (p.dy ?? 0);
    } else {
      const box = new THREE.Box3().setFromObject(src), r = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.35 * s / g.S;
      y = seat(g, p.x, p.y, Math.min(r, 12)) - 0.03 + (p.dy ?? 0) - box.min.y * s;
    }
    o.position.set(p.x * g.S, y, p.y * g.S);
    o.name = `openprop_${p.name}`;
    group.add(o); placed[p.name] = (placed[p.name] ?? 0) + 1;
  }
  group.userData.placed = placed;
  scene.add(group);
  return group;
}
