// t253: the Harbor Beacon's first-person model, made from its map picture's own model. military.ts keeps the plain one for when the file can't be had.
// (The gunship is a troop now, with a model of its own: public/assets/military/skyranger_*.glb.)
import type * as THREE from 'three';
import { loadGlbClone, solidGlb } from './glbModels';

/** The Harbor Beacon from its map picture's model. */
export async function beaconSolid(look: number): Promise<THREE.Group | null> {
  const name = solidGlb('unsc_beacon_' + Math.max(0, Math.min(2, look))), g = name ? await loadGlbClone(name).catch(() => null) : null; if (g) Object.assign(g.userData, { kind: 'beacon', textured: true }); return g;
}
