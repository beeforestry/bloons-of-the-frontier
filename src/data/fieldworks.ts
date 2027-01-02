// DESTRUCTION step 1: the field defences first person draws from src/fps/openProps.ts that blasts can knock down (sandbag walls,
// bamboo palisades, lookouts, kegs, crates, wells). Same spots and turns as that list: tests/blocks_unit.ts checks they match.
export type WorkKind = 'bagwall' | 'palisade' | 'lookout' | 'keg' | 'kegs' | 'crate' | 'well' | /** El Morro's three extra sentry boxes, only drawn in first person */ 'sentry';
export interface Work { kind: WorkKind; x: number; y: number; a: number; s: number }
/** Model name in openProps → what it is made of. */
export const WORK_OF: Record<string, WorkKind> = { gp_sandbag_wall: 'bagwall', oad_palisade_bamboo: 'palisade', ob_watch_tower: 'lookout', ph_wine_barrel_01: 'keg', ph_wooden_barrels_01: 'kegs', ph_wooden_crate_02: 'crate', ob_old_well: 'well' };
export const FIELDWORKS: Record<string, Work[]> = {
  morro: [
    { kind: 'crate', x: 2320, y: 1215, a: 0.4, s: 1 }, { kind: 'crate', x: 2455, y: 1532, a: 1.3, s: 1 }, { kind: 'crate', x: 2230, y: 1530, a: 1.2, s: 1 },
    { kind: 'crate', x: 2237, y: 1543, a: 1.0, s: 1 }, { kind: 'kegs', x: 2300, y: 1232, a: 0.15, s: 1.15 }, { kind: 'keg', x: 2336, y: 1240, a: 0.8, s: 1.2 },
    { kind: 'keg', x: 2346, y: 1244, a: 2.1, s: 1.1 }, { kind: 'bagwall', x: 2248, y: 1186, a: 3.2416, s: 2.6 }, { kind: 'bagwall', x: 2412, y: 1192, a: 3.5416, s: 2.6 },
    { kind: 'kegs', x: 2472, y: 1532, a: 1.5708, s: 1.1 }, { kind: 'keg', x: 2468, y: 1482, a: 0.3, s: 1.2 }, { kind: 'bagwall', x: 2422, y: 1458, a: -1.5708, s: 2.4 },
    { kind: 'bagwall', x: 2430, y: 1578, a: -1.5708, s: 2.4 }, { kind: 'lookout', x: 2095, y: 1408, a: 1.35, s: 6.5 }, { kind: 'palisade', x: 2112, y: 1388, a: 1.25, s: 0.8 },
    { kind: 'palisade', x: 2090, y: 1634, a: 1.75, s: 0.8 }, { kind: 'bagwall', x: 2168, y: 1448, a: 1.45, s: 2.6 }, { kind: 'bagwall', x: 2162, y: 1572, a: 1.7, s: 2.6 },
    { kind: 'keg', x: 2186, y: 1452, a: 1.0, s: 1.15 }, { kind: 'well', x: 2478, y: 1444, a: -1.2, s: 3.0 }, { kind: 'sentry', x: 2321, y: 2307, a: 0, s: 1 },
    { kind: 'sentry', x: 3345, y: 1652, a: 0, s: 1 }, { kind: 'sentry', x: 2906, y: 1319, a: 0, s: 1 },
  ],
  tropical: [
    { kind: 'crate', x: 610, y: 1470, a: 0.5, s: 1 }, { kind: 'crate', x: 622, y: 1480, a: 0.9, s: 1 }, { kind: 'bagwall', x: 668, y: 1524, a: 0.1, s: 2.6 },
    { kind: 'bagwall', x: 694, y: 1526, a: 0.1, s: 2.6 }, { kind: 'palisade', x: 830, y: 1462, a: 0.05, s: 0.8 }, { kind: 'palisade', x: 874, y: 1464, a: 0.05, s: 0.8 },
    { kind: 'bagwall', x: 905, y: 1532, a: -0.05, s: 2.6 }, { kind: 'kegs', x: 636, y: 1448, a: 0.6, s: 1.15 }, { kind: 'keg', x: 652, y: 1462, a: 1.9, s: 1.2 },
    { kind: 'keg', x: 578, y: 1444, a: 0.4, s: 1.1 }, { kind: 'lookout', x: 520, y: 1330, a: 2.6, s: 6.5 }, { kind: 'bagwall', x: 556, y: 1362, a: 1.2, s: 2.4 },
    { kind: 'well', x: 676, y: 1418, a: 2.9, s: 3.0 },
  ],
};
/** Where first person really seats El Morro's garrisonable sentry boxes (garitaSpots in morro3d.ts moves them out onto the bastion
 *  corners, metres from their map spot). A blast at either place hits them. Same order as the map's `envs`. */
export const GARITA_SEAT: Record<string, [number, number][]> = { morro: [[2031, 1076], [1961, 2148], [3514, 1870], [3003, 1184]] };
/** El Morro's sentry boxes on the real bastion salients (traced off the aerial): the corner and the unit vector it looks along, which splits the
 *  corner in two. The first two belong to the map's `envs` 0 and 1, the other three are the 'sentry' ones above, in that order. */
export const SALIENTS: { x: number; y: number; ca: number; sa: number }[] = [
  { x: 2031, y: 1076, ca: -0.876, sa: -0.482 }, { x: 1961, y: 2148, ca: -0.836, sa: 0.549 },
  { x: 2321, y: 2307, ca: -0.312, sa: 0.95 }, { x: 3345, y: 1652, ca: 0.519, sa: -0.854 }, { x: 2906, y: 1319, ca: 0.267, sa: -0.964 },
];
