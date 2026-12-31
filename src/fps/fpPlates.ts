// The Anti-Tank Trooper's own arms in first person: the shell on each forearm and the plate on the back of each hand, as on his body and in Rafa's
// two pictures. Modelled and painted by art_src/topdown/heavy.py (bracer), one small file per tier; the light one goes to phones by itself.
import * as THREE from 'three';
import type { GunHands } from './gripHands';
import { solidScene } from './glbModels';

const sets = new Map<number, THREE.Group>();
/** Fetches a tier's plates. Without them he keeps bare gloves and sleeves. */
export async function loadPlates(tier: number): Promise<void> {
  if (sets.has(tier)) return; const p = solidScene(`fp_bracer_${tier}`); if (!p) return;
  try { const g = (await p).clone(true); g.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = false; m.frustumCulled = false; m.userData.lifted = true; }); sets.set(tier, g); } catch (e) { console.warn('arm plates', e); }
}
/** One part under a parent of its own, so that the hand can turn it without touching the scale the file stores. */
const part = (g: THREE.Group, name: string): THREE.Group | null => { const o = g.getObjectByName(name); if (!o) return null; const p = new THREE.Group(); p.name = 'fp_plate_' + name; p.add(o.clone(true)); return p; };
/** Straps a tier's plates onto both arms (once they are loaded). */
export function wearPlates(hands: GunHands | undefined, tier: number): void {
  const g = sets.get(tier); if (!hands || !g) return; for (const h of [hands.right, hands.left]) h?.wear(part(g, 'arm'), part(g, 'hand'));
}
