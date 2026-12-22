// =============================================================================
// Batch 1 open-source 3D props (scripts/fetch-open-assets.mjs, scripts/open-assets/batch1-morro-cabras.json).
//   El Morro (morro):      Poly Haven CC0 naval cannon on the upper battery + gun deck, a Dutch merchant ship at anchor
//                          in the bay, wooden lanterns / colonial crates / a treasure chest by the plaza and sally port.
//   Isla de Cabras (tropical): a wooden rowboat (0 A.D. art, CC BY-SA 3.0) moored off the south shore by El Cañuelo,
//                          Poly Haven CC0 anthurium + money-tree (pachira) tropical plants, crates, chest and lantern on the shore.
// Live first-person polish (2026-12-21):
//   - Wave-driven 4-point buoyancy (heave/pitch/roll + mooring yaw sway + procedural waterline foam ring) on Ocean.heightAt().
//   - Warm flickering colonial lantern glow (flame core + soft additive halo sprite, zero extra PointLights, reduceFlash-aware).
//   - Gentle coastal breeze sway on the tropical PBR plants (pachira, anthurium).
//   - Pause-safe animation (holds phase cleanly while paused) + openPropsInfo() telemetry hook.
// Batch 2 defenses & fortifications (scripts/open-assets/batch2-defenses.json): Poly Haven CC0 powder barrels / wine kegs
//   and a modular wooden pier, Google Poly sandbag walls (CC-BY-3.0), Objaverse wooden watchtower (CC-BY-4.0),
//   0 A.D. bamboo palisade (CC BY-SA 3.0). Batch 1 polish: the dark iron cannons are brightened (metalness cap + albedo lift).
// Batch 3 frontier props (scripts/open-assets/batch3-frontier.json): Google Poly royal palms (CC-BY-3.0) and a harbour
//   anchor (CC-BY-3.0), an Objaverse stone well with shingled roof (CC-BY-4.0), Poly Haven CC0 stone fire pit, wooden
//   step ladder and lifebuoy. Palms sway in the coastal breeze; the fire pit gets a flickering flame + warm glow.
// Credits: CREDITS_military.md → "Batch 1" and "Batch 2".
// =============================================================================
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../assetUrl';
import type { Ocean } from './ocean';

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
  /** extra pitch (rad), e.g. a lifebuoy leaning back against a crate */
  pitch?: number;
};

const MORRO: Place[] = [
  // Santa Barbara battery (upper north-west terreplein, ~42.5 m), guns pointing out to the ocean
  { name: 'ph_cannon_01', x: 2290, y: 1175, ry: Math.PI + 0.1, s: 1.6 },
  { name: 'ph_cannon_01', x: 2350, y: 1160, ry: Math.PI + 0.3, s: 1.6 },
  { name: 'ph_cannon_01', x: 2405, y: 1170, ry: Math.PI + 0.5, s: 1.6 },
  { name: 'ph_wooden_crate_02', x: 2320, y: 1215, ry: 0.4 },
  { name: 'ph_treasure_chest', x: 2380, y: 1210, ry: -0.6 },
  { name: 'ph_wooden_lantern_01', x: 2262, y: 1212, ry: 0.3, s: 1.6, glow: true },
  // main plaza (~42 m), facing the bay to the west over the curtain wall
  { name: 'ph_cannon_01', x: 2425, y: 1500, ry: -Math.PI / 2, s: 1.6 },
  { name: 'ph_cannon_01', x: 2425, y: 1565, ry: -Math.PI / 2, s: 1.6 },
  { name: 'ph_wooden_crate_02', x: 2455, y: 1532, ry: 1.3 },
  // foot of the fort on the esplanade side (moat / glacis, ~32 m): lanterns, crates, chest
  { name: 'ph_wooden_lantern_01', x: 2255, y: 1560, ry: 0.3, s: 1.6, glow: true },
  { name: 'ph_wooden_crate_02', x: 2230, y: 1530, ry: 1.2 },
  { name: 'ph_wooden_crate_02', x: 2236, y: 1542, ry: 1.0, dy: 0.46 },
  { name: 'ph_treasure_chest', x: 2270, y: 1548, ry: 2.4 },
  { name: 'ph_wooden_lantern_01', x: 2200, y: 1562, ry: -0.4, s: 1.6, glow: true },
  // merchant ship at anchor in the bay, north of the fort
  { name: 'ph_dutch_ship_medium', x: 2950, y: 760, ry: 2.2, s: 1.0, mode: 'water', draft: 0.6 },
  // ---- Batch 2 defenses & fortifications ----
  // Santa Barbara battery: powder barrels + keg behind the guns, sandbag traverses at both ends of the gun line
  { name: 'ph_wooden_barrels_01', x: 2300, y: 1232, ry: 0.15, s: 1.15 },
  { name: 'ph_wine_barrel_01', x: 2336, y: 1240, ry: 0.8, s: 1.2 },
  { name: 'ph_wine_barrel_01', x: 2346, y: 1244, ry: 2.1, s: 1.1 },
  { name: 'gp_sandbag_wall', x: 2248, y: 1186, ry: Math.PI + 0.1, s: 2.6 },
  { name: 'gp_sandbag_wall', x: 2412, y: 1192, ry: Math.PI + 0.4, s: 2.6 },
  // main plaza gun deck: powder kegs and barrels behind the two west-facing cannons, sandbags beside them
  { name: 'ph_wooden_barrels_01', x: 2472, y: 1532, ry: Math.PI / 2, s: 1.1 },
  { name: 'ph_wine_barrel_01', x: 2468, y: 1482, ry: 0.3, s: 1.2 },
  { name: 'gp_sandbag_wall', x: 2422, y: 1458, ry: -Math.PI / 2, s: 2.4 },
  { name: 'gp_sandbag_wall', x: 2430, y: 1578, ry: -Math.PI / 2, s: 2.4 },
  // land approach from the esplanade (west): wooden watchtower + bamboo palisade line + sandbags covering the road
  { name: 'ob_watch_tower', x: 2095, y: 1408, ry: 1.35, s: 6.5 },
  { name: 'oad_palisade_bamboo', x: 2138, y: 1362, ry: 1.25, s: 0.8, dy: -2.3 },
  { name: 'oad_palisade_bamboo', x: 2122, y: 1652, ry: 1.75, s: 0.8, dy: -2.3 },
  { name: 'gp_sandbag_wall', x: 2168, y: 1448, ry: 1.45, s: 2.6 },
  { name: 'gp_sandbag_wall', x: 2162, y: 1572, ry: 1.7, s: 2.6 },
  { name: 'ph_wine_barrel_01', x: 2186, y: 1452, ry: 1.0, s: 1.15 },
  // ---- Batch 3 frontier props ----
  // Santa Barbara battery: step ladder + harbour anchor by the powder stores behind the gun line
  { name: 'ph_wooden_ladder', x: 2268, y: 1262, ry: 0.35, s: 2.0 },
  { name: 'gp_anchor', x: 2384, y: 1240, ry: 2.9, s: 2.1 },
  // main plaza: stone well with shingle roof east of the gun deck, lifebuoy leaning by the plaza stores
  { name: 'ob_old_well', x: 2478, y: 1444, ry: -1.2, s: 3.0 },
  { name: 'ph_lifebuoy', x: 2484, y: 1500, ry: -1.4, s: 1.0, pitch: -0.2 },
  // land approach camp by the watchtower: stone fire pit with flickering flame
  { name: 'ph_stone_fire_pit', x: 2118, y: 1444, ry: 0.4, s: 1.6 },
  // royal palms on the grassy glacis north of the battery and on the esplanade side
  { name: 'gp_royal_palm', x: 2252, y: 1082, ry: 0.3, s: 9.5 },
  { name: 'gp_royal_palm', x: 2162, y: 1290, ry: 2.2, s: 8.5 },
  { name: 'gp_royal_palm', x: 2058, y: 1722, ry: 1.1, s: 9.0 },
];

const CABRAS: Place[] = [
  // south shore by El Canuelo: rowboat moored in the shallows
  { name: 'oad_rowboat', x: 640, y: 1560, ry: 1.2, s: 1.25, mode: 'water', draft: 0.25 },
  // shore supplies
  { name: 'ph_wooden_crate_02', x: 610, y: 1470, ry: 0.5 },
  { name: 'ph_wooden_crate_02', x: 622, y: 1480, ry: 0.9 },
  { name: 'ph_treasure_chest', x: 590, y: 1486, ry: -0.8 },
  { name: 'ph_wooden_lantern_01', x: 600, y: 1458, ry: 0.2, s: 1.6, glow: true },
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
  // ---- Batch 2 defenses & fortifications ----
  // coastal defense perimeter on the south shore by El Canuelo: sandbag posts + bamboo palisade line facing the sea
  { name: 'gp_sandbag_wall', x: 668, y: 1524, ry: 0.1, s: 2.6 },
  { name: 'gp_sandbag_wall', x: 694, y: 1526, ry: 0.1, s: 2.6 },
  { name: 'oad_palisade_bamboo', x: 830, y: 1462, ry: 0.05, s: 0.8, dy: -2.3 },
  { name: 'oad_palisade_bamboo', x: 874, y: 1464, ry: 0.05, s: 0.8, dy: -2.3 },
  { name: 'gp_sandbag_wall', x: 905, y: 1532, ry: -0.05, s: 2.6 },
  // supply / ammo cluster by the shore stores
  { name: 'ph_wooden_barrels_01', x: 636, y: 1448, ry: 0.6, s: 1.15 },
  { name: 'ph_wine_barrel_01', x: 652, y: 1462, ry: 1.9, s: 1.2 },
  { name: 'ph_wine_barrel_01', x: 578, y: 1444, ry: 0.4, s: 1.1 },
  // wooden watchtower guarding the fort approach
  { name: 'ob_watch_tower', x: 520, y: 1330, ry: 2.6, s: 6.5 },
  { name: 'gp_sandbag_wall', x: 556, y: 1362, ry: 1.2, s: 2.4 },
  // harbor pier running out from the south shore into the bay (deck above the water, piles below)
  { name: 'ph_modular_wooden_pier', x: 960, y: 1612, ry: 0.0, s: 1.0, dy: -1.2 },
  // ---- Batch 3 frontier props ----
  // royal palms behind the south-shore supply cluster and by the fort approach
  { name: 'gp_royal_palm', x: 590, y: 1418, ry: 0.8, s: 9.5 },
  { name: 'gp_royal_palm', x: 770, y: 1432, ry: 2.6, s: 8.5 },
  { name: 'gp_royal_palm', x: 470, y: 1290, ry: 1.7, s: 9.0 },
  // shore camp: stone well, fire pit with flickering flame, step ladder by the stores
  { name: 'ob_old_well', x: 676, y: 1418, ry: 2.9, s: 3.0 },
  { name: 'ph_stone_fire_pit', x: 612, y: 1404, ry: 0.2, s: 1.6 },
  { name: 'ph_wooden_ladder', x: 566, y: 1456, ry: 1.1, s: 2.0 },
  // harbour gear by the pier and the moored rowboat: anchor on the sand, lifebuoy leaning by the pier head
  { name: 'gp_anchor', x: 926, y: 1538, ry: 0.3, s: 2.1 },
  { name: 'ph_lifebuoy', x: 944, y: 1552, ry: 0.2, s: 1.0, pitch: -0.22 },
];

const SWAY_PLANTS = new Set(['ph_pachira_aquatica_01', 'ph_anthurium_botany_01', 'gp_royal_palm']);

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/** Props whose (near-)black metal read too dark in daylight: cap metalness and lift the albedo a little. */
const BRIGHTEN: Record<string, { metalMax: number; roughMin: number; lift: number }> = {
  ph_cannon_01: { metalMax: 0.45, roughMin: 0.5, lift: 1.45 },
  gp_anchor: { metalMax: 0.45, roughMin: 0.5, lift: 1.3 },
};

function prep(o: THREE.Object3D, name = '') {
  const br = BRIGHTEN[name];
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const out = mats.map((mm) => {
      let st = mm as THREE.MeshStandardMaterial;
      if (br && st.isMeshStandardMaterial && !st.userData.brightened) {
        st = st.clone(); st.userData.brightened = true;
        st.metalness = Math.min(st.metalness, br.metalMax);
        st.roughness = Math.max(st.roughness, br.roughMin);
        st.color.multiplyScalar(br.lift);
      }
      if ('envMapIntensity' in st) st.envMapIntensity = 0.85;
      if (st.alphaMap || st.alphaTest > 0) st.side = THREE.DoubleSide;
      return st;
    });
    m.material = Array.isArray(m.material) ? out : out[0];
  });
}

/** Lowest terrain height under the footprint (so a prop on a slope does not hover on its downhill side). */
function seat(g: Ground, x: number, y: number, r: number) {
  let lo = Infinity;
  for (const [dx, dy] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) lo = Math.min(lo, g.stand(x + dx, y + dy));
  return lo;
}

/** Soft warm radial glow sprite texture for colonial lanterns (no extra PointLights). */
function makeLanternHaloTex(): THREE.CanvasTexture | null {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0.0, 'rgba(255, 248, 210, 1.0)');
  g.addColorStop(0.22, 'rgba(255, 206, 108, 0.78)');
  g.addColorStop(0.55, 'rgba(255, 146, 46, 0.28)');
  g.addColorStop(1.0, 'rgba(255, 100, 15, 0.0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** Procedural waterline foam / ripple ring texture for floating vessels. */
function makeFoamRingTex(): THREE.CanvasTexture | null {
  const n = 128;
  const c = document.createElement('canvas'); c.width = n; c.height = n;
  const ctx = c.getContext('2d'); if (!ctx) return null;
  const img = ctx.createImageData(n, n);
  const d = img.data;
  for (let py = 0; py < n; py++) {
    const ny = (py + 0.5) / n * 2 - 1;
    for (let px = 0; px < n; px++) {
      const nx = (px + 0.5) / n * 2 - 1;
      const r = Math.hypot(nx, ny);
      const ang = Math.atan2(ny, nx);
      const wisp = 0.78 + 0.14 * Math.sin(ang * 5 + 0.7) + 0.08 * Math.sin(ang * 11 - 1.3);
      const r1 = Math.exp(-(((r - 0.76) / 0.11) ** 2)) * wisp;
      const r2 = Math.exp(-(((r - 0.54) / 0.09) ** 2)) * (0.65 + 0.25 * Math.cos(ang * 7 + 1.9)) * 0.65;
      const a = clamp((r1 + r2) * (r < 0.98 ? 1 : 0), 0, 1);
      const k = (py * n + px) * 4;
      d[k] = 236; d[k + 1] = 248; d[k + 2] = 252; d[k + 3] = Math.round(a * 215);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

type VesselState = {
  name: string;
  obj: THREE.Object3D;
  foam: THREE.Mesh;
  foamMat: THREE.MeshBasicMaterial;
  wx: number; wz: number;
  baseY: number;
  bottom: number;
  draft: number;
  dy: number;
  baseRy: number;
  halfX: number; halfZ: number;
  heavy: boolean;
  heaveRate: number;
  tiltRate: number;
  tiltGain: number;
  maxTilt: number;
  yawAmp: number;
  yawFreq: number;
  phase: number;
  y: number;
  waveY: number;
  pitch: number;
  roll: number;
  yaw: number;
  foamScale: number;
};

type LanternState = {
  flame: THREE.Mesh;
  flameMat: THREE.MeshBasicMaterial;
  halo: THREE.Sprite;
  haloMat: THREE.SpriteMaterial;
  flameBase: THREE.Vector3;
  haloBase: number;
  phase: number;
  intensity: number;
};

type PlantState = {
  obj: THREE.Object3D;
  wx: number; wz: number;
  baseRy: number;
  amp: number;
  phase: number;
  tilt: number;
};

export type OpenPropsInfo = {
  mapId: string;
  ready: boolean;
  ticks: number;
  time: number;
  vessels: {
    name: string;
    x: number;
    z: number;
    y: number;
    baseY: number;
    waveY: number;
    pitch: number;
    roll: number;
    yaw: number;
    foamScale: number;
  }[];
  lanterns: {
    count: number;
    avgIntensity: number;
    intensities: number[];
  };
  plants: {
    count: number;
    maxTilt: number;
    tilts: number[];
  };
};

export class OpenPropsRig {
  private t = 0;
  private ticks = 0;
  constructor(
    readonly mapId: string,
    readonly group: THREE.Group,
    private readonly water: number,
    private readonly vessels: VesselState[],
    private readonly lanterns: LanternState[],
    private readonly plants: PlantState[],
    private readonly textures: THREE.Texture[],
  ) {}

  update(dt: number, paused: boolean, reduceFlash: boolean, ocean: Ocean | null) {
    if (paused) return;
    const step = Math.min(0.1, Math.max(0, dt));
    this.t += step;
    this.ticks++;

    // 1. Wave-driven 4-point buoyancy for water vessels + procedural waterline foam ring
    const sample = (x: number, z: number) => (ocean ? ocean.heightAt(x, z) : this.water);
    for (const v of this.vessels) {
      const yaw = v.baseRy + Math.sin(this.t * v.yawFreq + v.phase) * v.yawAmp;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      // Sample bow (+Z), stern (-Z), port (+X), starboard (-X) in hull-aligned world coords
      const hBow = sample(v.wx + sy * v.halfZ, v.wz + cy * v.halfZ);
      const hStern = sample(v.wx - sy * v.halfZ, v.wz - cy * v.halfZ);
      const hPort = sample(v.wx + cy * v.halfX, v.wz - sy * v.halfX);
      const hStbd = sample(v.wx - cy * v.halfX, v.wz + sy * v.halfX);
      const waveY = (hBow + hStern + hPort + hStbd) * 0.25;
      const targetY = Math.max(waveY - v.draft, v.bottom) + v.dy;
      const targetPitch = clamp(-Math.atan2(hBow - hStern, 2 * v.halfZ) * v.tiltGain, -v.maxTilt, v.maxTilt);
      const targetRoll = clamp(Math.atan2(hPort - hStbd, 2 * v.halfX) * v.tiltGain, -v.maxTilt, v.maxTilt);
      const kh = 1 - Math.exp(-step * v.heaveRate);
      const kt = 1 - Math.exp(-step * v.tiltRate);
      v.y += (targetY - v.y) * kh;
      v.pitch += (targetPitch - v.pitch) * kt;
      v.roll += (targetRoll - v.roll) * kt;
      v.yaw = yaw;
      v.waveY = waveY;
      v.obj.position.y = v.y;
      v.obj.rotation.set(v.pitch, v.yaw, v.roll, 'YXZ');

      const ripple = Math.sin(this.t * (v.heavy ? 1.15 : 2.1) + v.phase);
      v.foamScale = 1 + 0.045 * ripple;
      v.foam.position.set(v.wx, Math.max(waveY, v.bottom) + 0.04, v.wz);
      v.foam.rotation.set(-Math.PI / 2, 0, yaw);
      v.foam.scale.set(v.foamScale, v.foamScale, 1);
      v.foamMat.opacity = (v.heavy ? 0.42 : 0.36) + 0.09 * ripple;
    }

    // 2. Warm flickering colonial lantern glow (steady/subtle if reduceFlash is enabled)
    for (const l of this.lanterns) {
      const intensity = reduceFlash
        ? 0.92 + 0.015 * Math.sin(this.t * 1.2 + l.phase)
        : 0.86 + 0.14 * (
            0.55 * Math.sin(this.t * 7.3 + l.phase)
          + 0.30 * Math.sin(this.t * 13.7 + l.phase * 1.7)
          + 0.15 * Math.sin(this.t * 21.1 + l.phase * 0.6)
        );
      l.intensity = intensity;
      const fs = 0.88 + intensity * 0.22;
      l.flame.scale.set(l.flameBase.x * fs, l.flameBase.y * (0.85 + intensity * 0.28), l.flameBase.z * fs);
      l.flameMat.opacity = clamp(0.75 + intensity * 0.24, 0.6, 1.0);
      const hs = l.haloBase * (0.88 + intensity * 0.22);
      l.halo.scale.set(hs, hs, 1);
      l.haloMat.opacity = clamp((reduceFlash ? 0.62 : 0.56) * intensity + 0.14, 0.35, 0.92);
    }

    // 3. Gentle coastal breeze sway on tropical PBR plants (in phase with breeze.ts coastGust)
    for (const pl of this.plants) {
      const swell = Math.sin(pl.wx * 0.11 + pl.wz * 0.055 - this.t * 1.15);
      const ripple = Math.sin(pl.wx * 0.37 + pl.wz * 0.18 - this.t * 2.18);
      const gust = 0.48 + 0.33 * swell + 0.19 * ripple;
      const cross = Math.sin(this.t * 1.65 + pl.phase) * 0.28;
      // Project world wind dir (0.895, 0.446) into plant local frame
      const c = Math.cos(pl.baseRy), s = Math.sin(pl.baseRy);
      const localWindX = 0.895 * c - 0.446 * s;
      const localWindZ = 0.895 * s + 0.446 * c;
      const rx = (localWindZ * gust + cross * 0.35) * pl.amp;
      const rz = -(localWindX * gust - cross * 0.35) * pl.amp;
      pl.obj.rotation.set(rx, pl.baseRy, rz, 'YXZ');
      pl.tilt = Math.hypot(rx, rz);
    }
  }

  info(): OpenPropsInfo {
    const lInts = this.lanterns.map((l) => +l.intensity.toFixed(4));
    const avgInt = lInts.length ? +(lInts.reduce((a, b) => a + b, 0) / lInts.length).toFixed(4) : 0;
    const pTilts = this.plants.map((p) => +p.tilt.toFixed(5));
    const maxTilt = pTilts.length ? +Math.max(...pTilts).toFixed(5) : 0;
    return {
      mapId: this.mapId,
      ready: true,
      ticks: this.ticks,
      time: +this.t.toFixed(3),
      vessels: this.vessels.map((v) => ({
        name: v.name,
        x: +v.wx.toFixed(2),
        z: +v.wz.toFixed(2),
        y: +v.y.toFixed(4),
        baseY: +v.baseY.toFixed(4),
        waveY: +v.waveY.toFixed(4),
        pitch: +v.pitch.toFixed(5),
        roll: +v.roll.toFixed(5),
        yaw: +v.yaw.toFixed(5),
        foamScale: +v.foamScale.toFixed(4),
      })),
      lanterns: {
        count: this.lanterns.length,
        avgIntensity: avgInt,
        intensities: lInts,
      },
      plants: {
        count: this.plants.length,
        maxTilt,
        tilts: pTilts,
      },
    };
  }

  dispose() {
    for (const tex of this.textures) tex.dispose();
    this.textures.length = 0;
  }
}

export async function placeOpenProps(mapId: string, scene: THREE.Scene, g: Ground, alive: () => boolean): Promise<OpenPropsRig | null> {
  const list = mapId === 'morro' ? MORRO : mapId === 'tropical' ? CABRAS : null;
  if (!list) return null;
  const group = new THREE.Group(); group.name = 'openProps';
  const names = [...new Set(list.map((p) => p.name))];
  const loaded = new Map<string, THREE.Group>();
  await Promise.all(names.map((n) => load(n).then((s) => loaded.set(n, s)).catch((e) => console.warn('open prop', n, e))));
  if (!alive()) return null;

  const placed: Record<string, number> = {};
  const vessels: VesselState[] = [];
  const lanterns: LanternState[] = [];
  const plants: PlantState[] = [];
  const textures: THREE.Texture[] = [];
  let haloTex: THREE.CanvasTexture | null = null;
  let foamTex: THREE.CanvasTexture | null = null;

  for (let idx = 0; idx < list.length; idx++) {
    const p = list[idx];
    const src = loaded.get(p.name); if (!src) continue;
    const o = src.clone(true); prep(o, p.name);
    const s = p.s ?? 1; o.scale.setScalar(s); o.rotation.order = 'YXZ'; o.rotation.y = p.ry ?? 0;
    if (p.pitch) o.rotation.x = p.pitch;
    const box = new THREE.Box3().setFromObject(src);
    const wx = p.x * g.S, wz = p.y * g.S;
    let y: number;

    if (p.mode === 'water') {
      const bottom = g.raw(p.x, p.y);
      const draft = p.draft ?? 0.3;
      const dy = p.dy ?? 0;
      y = Math.max(g.water - draft, bottom) + dy;
      o.position.set(wx, y, wz);

      const lenX = Math.max(0.8, (box.max.x - box.min.x) * s);
      const lenZ = Math.max(0.8, (box.max.z - box.min.z) * s);
      const halfX = Math.max(0.5, lenX * 0.42);
      const halfZ = Math.max(0.5, lenZ * 0.42);
      const heavy = Math.max(lenX, lenZ) > 8;

      if (!foamTex) {
        foamTex = makeFoamRingTex();
        if (foamTex) textures.push(foamTex);
      }
      const foamGeo = new THREE.PlaneGeometry(lenX * 1.55, lenZ * 1.45);
      const foamMat = new THREE.MeshBasicMaterial({
        map: foamTex ?? undefined,
        color: 0xffffff,
        transparent: true,
        opacity: heavy ? 0.42 : 0.36,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      });
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.name = `openprop_foam_${p.name}`;
      foam.rotation.set(-Math.PI / 2, 0, p.ry ?? 0);
      foam.position.set(wx, Math.max(g.water, bottom) + 0.04, wz);
      foam.renderOrder = 1;
      group.add(foam);

      vessels.push({
        name: p.name,
        obj: o,
        foam,
        foamMat,
        wx, wz,
        baseY: y,
        bottom,
        draft,
        dy,
        baseRy: p.ry ?? 0,
        halfX, halfZ,
        heavy,
        heaveRate: heavy ? 1.6 : 4.6,
        tiltRate: heavy ? 1.15 : 3.8,
        tiltGain: heavy ? 1.0 : 1.3,
        maxTilt: heavy ? 0.16 : 0.25,
        yawAmp: heavy ? 0.032 : 0.07,
        yawFreq: heavy ? 0.36 : 0.78,
        phase: idx * 1.37 + (heavy ? 0.4 : 1.1),
        y,
        waveY: g.water,
        pitch: 0,
        roll: 0,
        yaw: p.ry ?? 0,
        foamScale: 1,
      });
    } else {
      const r = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.35 * s / g.S;
      y = seat(g, p.x, p.y, Math.min(r, 12)) - 0.03 + (p.dy ?? 0) - box.min.y * s;
      o.position.set(wx, y, wz);

      if (p.name === 'ph_wooden_lantern_01') {
        if (!haloTex) {
          haloTex = makeLanternHaloTex();
          if (haloTex) textures.push(haloTex);
        }
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const h = Math.max(0.2, box.max.y - box.min.y);
        const cy = box.min.y + h * 0.46;

        const flameMat = new THREE.MeshBasicMaterial({
          color: 0xffebb3,
          transparent: true,
          opacity: 0.95,
          depthWrite: false,
        });
        const flame = new THREE.Mesh(new THREE.SphereGeometry(h * 0.085, 8, 8), flameMat);
        flame.name = 'lantern_flame';
        flame.position.set(cx, cy, cz);
        const flameBase = new THREE.Vector3(0.85, 1.45, 0.85);
        flame.scale.copy(flameBase);
        o.add(flame);

        const haloMat = new THREE.SpriteMaterial({
          map: haloTex ?? undefined,
          color: 0xffb347,
          transparent: true,
          opacity: 0.72,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const halo = new THREE.Sprite(haloMat);
        halo.name = 'lantern_halo';
        halo.position.set(cx, cy, cz);
        const haloBase = h * 1.1;
        halo.scale.set(haloBase, haloBase, 1);
        o.add(halo);

        lanterns.push({
          flame,
          flameMat,
          halo,
          haloMat,
          flameBase,
          haloBase,
          phase: idx * 2.13 + (p.x * 0.013 + p.y * 0.017) % 6.283,
          intensity: 0.9,
        });
      } else if (p.name === 'ph_stone_fire_pit') {
        // Batch 3: warm campfire glow inside the stone ring (flame tongues + additive halo, no PointLight, reduceFlash-aware)
        if (!haloTex) {
          haloTex = makeLanternHaloTex();
          if (haloTex) textures.push(haloTex);
        }
        const cx = (box.min.x + box.max.x) * 0.5;
        const cz = (box.min.z + box.max.z) * 0.5;
        const top = box.max.y;
        const flameMat = new THREE.MeshBasicMaterial({
          color: 0xffa13a, transparent: true, opacity: 0.88, depthWrite: false, blending: THREE.AdditiveBlending,
        });
        const flame = new THREE.Group() as unknown as THREE.Mesh;
        const mk = (r: number, h: number, dx: number, dz: number, col: number) => {
          const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7), flameMat);
          m.position.set(cx + dx, top * 0.55 + h * 0.5, cz + dz);
          m.name = 'firepit_tongue';
          void col;
          return m;
        };
        flame.add(mk(0.2, 0.62, 0, 0, 0));
        flame.add(mk(0.12, 0.42, 0.14, 0.06, 0));
        flame.add(mk(0.11, 0.36, -0.12, -0.08, 0));
        flame.name = 'firepit_flame';
        flame.position.set(0, 0, 0);
        const flameBase = new THREE.Vector3(1, 1, 1);
        o.add(flame);

        const haloMat = new THREE.SpriteMaterial({
          map: haloTex ?? undefined, color: 0xff8a2a, transparent: true, opacity: 0.7,
          blending: THREE.AdditiveBlending, depthWrite: false,
        });
        const halo = new THREE.Sprite(haloMat);
        halo.name = 'firepit_halo';
        halo.position.set(cx, top * 0.55 + 0.3, cz);
        const haloBase = 1.9;
        halo.scale.set(haloBase, haloBase, 1);
        o.add(halo);

        lanterns.push({
          flame, flameMat, halo, haloMat, flameBase, haloBase,
          phase: idx * 2.13 + (p.x * 0.013 + p.y * 0.017) % 6.283,
          intensity: 0.9,
        });
      } else if (SWAY_PLANTS.has(p.name)) {
        plants.push({
          obj: o,
          wx, wz,
          baseRy: p.ry ?? 0,
          amp: p.name === 'ph_anthurium_botany_01' ? 0.055 : p.name === 'gp_royal_palm' ? 0.022 : 0.042,
          phase: idx * 1.73 + (p.x * 0.019) % 6.283,
          tilt: 0,
        });
      }
    }

    o.name = `openprop_${p.name}`;
    group.add(o); placed[p.name] = (placed[p.name] ?? 0) + 1;
  }
  group.userData.placed = placed;
  scene.add(group);
  return new OpenPropsRig(mapId, group, g.water, vessels, lanterns, plants, textures);
}
