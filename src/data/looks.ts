// t212: how the gun in your hands can look: paints, reticles and sight colours. Data only (the menu shows them, src/fps/fpGuns.ts draws them).
/** Shapes drawn on the sight's glass (order = the shader's `uKind`). */
export const RETICLES = ['ring', 'dot', 'cross', 'chevron', 'horseshoe'] as const;
export type ReticleId = typeof RETICLES[number];
export type CamoId = 'none' | 'sand' | 'mangrove' | 'flamboyan' | 'ice' | 'carbon' | 'hive' | 'gold';
export interface Camo { name: string; c: [number, number, number]; kind: 'blotch' | 'hex' | 'stripe' | 'solid'; scale: number; metal?: number; rough?: number }
export const CAMOS: Record<Exclude<CamoId, 'none'>, Camo> = {
  sand: { name: 'Desert Sand', c: [0xb79a6a, 0x8f7348, 0xd2bc8d], kind: 'blotch', scale: 34 },
  mangrove: { name: 'Mangrove', c: [0x4a5a34, 0x2c3a24, 0x7c7a4a], kind: 'blotch', scale: 40 },
  flamboyan: { name: 'Flamboyán', c: [0xb8301c, 0x7a1a14, 0xe8642a], kind: 'blotch', scale: 46 },
  ice: { name: 'Winter Swell', c: [0xc9d6dd, 0x86a5b8, 0x4c6f8a], kind: 'blotch', scale: 28 },
  carbon: { name: 'Carbon Weave', c: [0x1b1d20, 0x34383d, 0x0e0f11], kind: 'stripe', scale: 230, metal: 0.35, rough: 0.35 },
  hive: { name: 'Hive Gold', c: [0xd99a1e, 0x2a1c0c, 0xf4c44a], kind: 'hex', scale: 62, metal: 0.3, rough: 0.42 },
  gold: { name: 'Morro Gold', c: [0xe0ac38, 0xb8811f, 0xffdc7a], kind: 'solid', scale: 90, metal: 0.95, rough: 0.24 },
};
export type SightId = 'red' | 'green' | 'cyan' | 'amber' | 'violet';
export const SIGHTS: Record<SightId, { name: string; hex: number }> = {
  red: { name: 'Red', hex: 0xff3b28 }, green: { name: 'Green', hex: 0x4dff6a }, cyan: { name: 'Cyan', hex: 0x55e0ff }, amber: { name: 'Amber', hex: 0xffb02e }, violet: { name: 'Violet', hex: 0xc07bff },
};
/** What each rank opens. Looks only: nothing here makes you stronger. */
export interface Unlock { level: number; kind: 'camo' | 'reticle' | 'sight'; id: string; name: string }
export const UNLOCKS: Unlock[] = [
  { level: 1, kind: 'camo', id: 'none', name: 'Service Black' }, { level: 1, kind: 'reticle', id: 'ring', name: 'Ring + dot' }, { level: 1, kind: 'sight', id: 'red', name: 'Red' },
  { level: 2, kind: 'reticle', id: 'dot', name: 'Single dot' }, { level: 3, kind: 'camo', id: 'sand', name: CAMOS.sand.name }, { level: 5, kind: 'sight', id: 'green', name: 'Green' },
  { level: 7, kind: 'camo', id: 'mangrove', name: CAMOS.mangrove.name }, { level: 9, kind: 'reticle', id: 'cross', name: 'Crosshair' }, { level: 12, kind: 'camo', id: 'flamboyan', name: CAMOS.flamboyan.name },
  { level: 15, kind: 'sight', id: 'cyan', name: 'Cyan' }, { level: 18, kind: 'reticle', id: 'chevron', name: 'Chevron' }, { level: 22, kind: 'camo', id: 'ice', name: CAMOS.ice.name },
  { level: 26, kind: 'sight', id: 'amber', name: 'Amber' }, { level: 30, kind: 'camo', id: 'carbon', name: CAMOS.carbon.name }, { level: 34, kind: 'reticle', id: 'horseshoe', name: 'Horseshoe' },
  { level: 38, kind: 'sight', id: 'violet', name: 'Violet' }, { level: 42, kind: 'camo', id: 'hive', name: CAMOS.hive.name }, { level: 50, kind: 'camo', id: 'gold', name: CAMOS.gold.name },
];
