// t253: the Skyranger Gunship's first-person model, made from its map picture's own model (art_src/topdown/vehicles.py): body, big rotor and tail
// rotor are meshes of their own. military.ts keeps the plain one for when the file can't be had.
import * as THREE from 'three';
import { loadGlbClone, solidGlb } from './glbModels';

export async function heliSolid(look: number): Promise<THREE.Group | null> {
  const name = solidGlb('heli_' + Math.max(0, Math.min(2, look))); if (!name) return null;
  const g = await loadGlbClone(name).catch(() => null), rotor = g?.getObjectByName('rotor'), tail = g?.getObjectByName('tail'); if (!g || !rotor || !tail) return null;
  const R = new THREE.Box3().setFromObject(rotor).getSize(new THREE.Vector3()).x / 2, disc = new THREE.Mesh(new THREE.CircleGeometry(R, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
  rotor.add(disc); Object.assign(g.userData, { rotor, tail, kind: 'heli', textured: true }); return g;
}
/** The Harbor Beacon from its map picture's model. */
export async function beaconSolid(look: number): Promise<THREE.Group | null> {
  const name = solidGlb('unsc_beacon_' + Math.max(0, Math.min(2, look))), g = name ? await loadGlbClone(name).catch(() => null) : null; if (g) Object.assign(g.userData, { kind: 'beacon', textured: true }); return g;
}
