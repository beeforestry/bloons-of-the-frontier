// Map definitions. Composited procedurally (painted textures + cut-out props laid
// along exact lane polylines) by art_src/tools/compose_maps.py, so lane data, the
// buildable grid, the HQ and its build pads are exact. Re-run it after editing.
import raw from './maps.generated.json';
import osmRaw from './osm.generated.json';
import type { Vec } from '../core/types';
export interface MapDef {
  id: string; name: string; image: string; width: number; height: number; pathWidth: number;
  /** Lane 0 (legacy single-path accessor). */
  waypoints: [number, number][];
  /** Every enemy lane: entry -> HQ gate. Branching roads are overlapping lanes. */
  lanes: [number, number][][];
  hq: [number, number];
  pads: [number, number][];
  /** Default rally point for trained squads. */
  rally: [number, number];
  /** Fixed garrisonable structures [kind, x, y] (El Morro's garitas). */
  envs?: [string, number, number][];
  /** Theme tag ('morro' = coastal fortress). */
  flavor?: string;
  /** t50: painted decoration spots [spriteKey, x, y, sizePx] (3D plants/rocks in first person). */
  deco?: [string, number, number, number][];
  /** t53: metres per map pixel for first person / LOS (default 0.05; El Morro is true scale 0.25). */
  mpp?: number;
  /** t53: extra line-of-sight blockers [x, y, radiusPx, heightM] (El Morro's real wall faces from lidar). */
  walls?: [number, number, number, number][];
  /** t80: world vehicles parked on the grounds [unitId ('warthog' | 'scorpion'), x, y, angle rad] — enter / exit with F. */
  parked?: [string, number, number, number][];
  /** t100: water placement rules. `shoals` = rubble breakwaters the lidar reads as water (polylines, `shoalW` px half-width):
   *  never open water (no ships), but shoreline for amphibious towers. `shore` = amphibious towers may also stand on the
   *  unbuildable beach / riprap band next to open water (not on lanes, the fort, the HQ or obstacles). */
  water?: { shore?: boolean; shoals?: [number, number][][]; shoalW?: number };
  /** 3D heightfield + prop billboards for Possess (Tropical Island, El Morro). */
  terrain?: TerrainDef;
  /** t123: real buildings from OpenStreetMap footprints (tools/osm) — drawn in first person, solid for possessed troops, unbuildable. */
  blocks?: OsmBlock[];
  /** t123: set when lanes / buildings come from OpenStreetMap (attribution shown on the minimap); `lanes[i]` = lane i follows OSM ways. */
  osm?: { attribution: string; lanes: boolean[] };
  grid: { cell: number; originX: number; originY: number; cols: number; rows: number; buildable: string[]; land?: string; landRes?: number };
}
/** t123: an OSM building footprint in map px (© OpenStreetMap contributors, ODbL). `rect` = its minimum rotated rectangle
 *  (roof frame), `core` = where the walls stand (hall: under the roof overhang; magazine: the vaulted block inside its enclosure). */
export interface OsmBlock {
  id: number; name?: string | null; kind: 'magazine' | 'ruin' | 'battery' | 'pavilion' | 'hall';
  poly: [number, number][]; rect: [number, number][]; core?: [number, number][];
  /** ground metres from the lidar heightfield (min under the outline); first person re-seats on the fine surface */
  base: number; h: number; roof?: number; wall?: number;
}
export interface TerrainDef {
  cols: number; rows: number; off: number; scale: number; water: number;
  /** base64 uint8 heights: metres = off + byte * scale. */
  data: string;
  /** Prop-free ground image for the 3D mesh. */
  ground: string;
  /** [spriteKey, x, y, sizePx] — same spots as the painted 2D decorations. */
  props: [string, number, number, number][];
}
/** Player-facing labels (internal ids stay as authored in maps.generated.json). */
const LABELS: Record<string, string> = { tropical: 'Isla de Cabras' };
const OSM = (osmRaw as unknown as { maps: Record<string, { buildings: OsmBlock[] }> }).maps;
/** t213: build pads moved off the bugs' road, out of real buildings and away from drops, now that a base building is 7.6 m wide
 *  (it was a 3.4 m toy). Index = pad index of the generated map, so saves keep their buildings. */
const PADS: Record<string, Record<number, [number, number]>> = {
  morro: { 1: [2170, 1950], 2: [2390, 1230], 3: [2570, 2080], 4: [3000, 1770], 5: [3260, 1750] },
  tropical: { 1: [1530, 1320], 2: [2590, 1250], 3: [2570, 1440], 5: [2980, 1240] },
};
export const MAPS: MapDef[] = (raw as unknown as MapDef[]).map((m) => {
  const blocks = OSM[m.id]?.buildings, moved = PADS[m.id];
  return { ...m, ...(moved ? { pads: m.pads.map((p, i) => moved[i] ?? p) } : {}), ...(LABELS[m.id] ? { name: LABELS[m.id] } : {}), ...(blocks?.length ? { blocks } : {}) };
});
/** t123: OpenStreetMap attribution for maps built with OSM layout data (shown in credits). */
export const OSM_ATTRIBUTION = (osmRaw as unknown as { attribution: string }).attribution;
export const toVec = ([x, y]: [number, number]): Vec => ({ x, y });
/** t97 / t56: only these maps are selectable or loadable (others stay in MAPS for tests/balance tools). */
export const AVAILABLE_MAPS = ['morro', 'tropical'] as const;
export type AvailableMapId = typeof AVAILABLE_MAPS[number];
/** t56 alias of AVAILABLE_MAPS */
export const PLAYABLE_IDS: readonly string[] = AVAILABLE_MAPS;
export const PLAYABLE_MAPS: MapDef[] = MAPS.filter((m) => (AVAILABLE_MAPS as readonly string[]).includes(m.id));
export const DEFAULT_MAP: AvailableMapId = 'tropical';
/** Used when a URL, save, lobby or start request names a hidden/unknown map. */
export const FALLBACK_MAP: AvailableMapId = 'morro';
export const isAvailableMap = (id: string | null | undefined): id is AvailableMapId =>
  !!id && (AVAILABLE_MAPS as readonly string[]).includes(id);
export function resolveMapId(id: string | null | undefined): AvailableMapId {
  return isAvailableMap(id) ? id : FALLBACK_MAP;
}
export function resolveMap(id: string | null | undefined): MapDef {
  const want = resolveMapId(id);
  return PLAYABLE_MAPS.find((m) => m.id === want) ?? PLAYABLE_MAPS.find((m) => m.id === FALLBACK_MAP)!;
}
