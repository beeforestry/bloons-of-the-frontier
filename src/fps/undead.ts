// =============================================================================
// t133 THE HOLLOW GARRISON: on the El Morro night map the hive comes as undead soldiers.
// Each bug type keeps its stats (speed, HP, bite, points) but is drawn as a dead soldier built
// from the game's own infantry GLBs: corpse-grey skin and filthy, blood-spattered uniforms (the
// model's texture re-painted on a canvas), a hunched stagger (the biped leg warp + a forward lean),
// human height, and glowing yellow eyes (a second instanced mesh, bloomed).
// =============================================================================
import * as THREE from 'three';
import type { GlbPart } from './glbModels';
import type { CreatureOpts } from './creature';
import { remakeCreature, type TrooperRig } from './trooper3d';

export interface UndeadSkin { glb: string; /** standing height (m) */ h: number; /** forward hunch (rad) */ lean: number; /** girth (x/z scale on top of h) */ wide?: number; name: string }
export const UNDEAD: Record<string, UndeadSkin> = {
  scavenger: { glb: 'unit_farmhand_0', h: 1.62, lean: 0.42, name: 'Crawler' },
  hunter: { glb: 'unit_marine_0', h: 1.78, lean: 0.22, name: 'Dead Rifleman' },
  charger: { glb: 'unit_marine_2', h: 2.2, lean: 0.14, wide: 1.25, name: 'Brute' },
  brood: { glb: 'unit_farmhand_1', h: 1.72, lean: 0.18, wide: 1.45, name: 'Bloater' },
  ironback: { glb: 'unit_marine_2', h: 1.95, lean: 0.1, wide: 1.1, name: 'Armoured Dead' },
  apiarist: { glb: 'bug_apiarist', h: 1.95, lean: 0.12, name: 'Dead Beekeeper' },
  warden: { glb: 'unit_marine_1', h: 1.85, lean: 0.16, name: 'Dead Sergeant' },
};
export const EYE_COLOR = new THREE.Color(3.2, 2.5, 0.45); // > 1: blooms

/** Re-paint a soldier texture as a corpse's: desaturate, sickly grey-green, grime, rot patches, blood. */
function corpseImage(img: CanvasImageSource & { width: number; height: number }, seed: number): HTMLCanvasElement {
  const w = Math.min(1024, img.width || 512), h = Math.min(1024, img.height || 512);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d')!;
  c.drawImage(img, 0, 0, w, h);
  const d = c.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const L = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
    p[i] = (L * 0.78 + p[i] * 0.22) * 0.95; p[i + 1] = (L * 0.84 + p[i + 1] * 0.16) * 1.0; p[i + 2] = (L * 0.7 + p[i + 2] * 0.3) * 0.86;
  }
  c.putImageData(d, 0, 0);
  let s = seed; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const blot = (col: string, n: number, rmin: number, rmax: number, a: number) => {
    for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, rad = (rmin + r() * (rmax - rmin)) * w, g = c.createRadialGradient(x, y, 0, x, y, rad); g.addColorStop(0, col.replace('A', String(a))); g.addColorStop(1, col.replace('A', '0')); c.fillStyle = g; c.fillRect(x - rad, y - rad, rad * 2, rad * 2); }
  };
  blot('rgba(30,26,18,A)', 40, 0.02, 0.09, 0.55);   // grime
  blot('rgba(70,84,52,A)', 18, 0.02, 0.06, 0.45);   // rot
  blot('rgba(96,10,10,A)', 26, 0.008, 0.04, 0.85); // blood
  c.globalAlpha = 0.7; c.fillStyle = '#5a0909';
  for (let i = 0; i < 60; i++) { const x = r() * w, y = r() * h; c.fillRect(x, y, 1 + r() * 2.5, 4 + r() * 22); } // drips
  c.globalAlpha = 1;
  return cv;
}

/** Corpse versions of a soldier GLB's parts (own geometry + material copies; the troop GLB stays untouched). */
export function undeadParts(parts: GlbPart[], skin: UndeadSkin): { parts: GlbPart[]; scale: number; eyes: THREE.BufferGeometry } {
  const out = parts.map((p, i) => {
    if (p.material.userData.creature) return { geometry: p.geometry.clone(), material: remakeCreature(p.material.userData.creature as CreatureOpts, true) as THREE.Material }; // t201
    const m = (p.material as THREE.MeshStandardMaterial).clone();
    if (m.map?.image) { const t = new THREE.CanvasTexture(corpseImage(m.map.image as HTMLImageElement, 7 + i * 13)); t.colorSpace = THREE.SRGBColorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; m.map = t; }
    else if (m.color) { const L = m.color.r * 0.3 + m.color.g * 0.59 + m.color.b * 0.11; m.color.setRGB(L * 0.8, L * 0.86, L * 0.7); }
    if ((m as THREE.MeshStandardMaterial).emissive) { (m as THREE.MeshStandardMaterial).emissive.set(0); (m as THREE.MeshStandardMaterial).emissiveMap = null; } // no glowing visors: only the eyes glow
    if (m.vertexColors) m.color?.setRGB(0.82, 0.9, 0.76);
    if ('roughness' in m) m.roughness = Math.max(m.roughness ?? 0.8, 0.85);
    if ('metalness' in m) m.metalness = Math.min(m.metalness ?? 0, 0.2);
    return { geometry: p.geometry.clone(), material: m as THREE.Material };
  });
  // native height + the head: the most forward point among the top 12 % of vertices = the face
  let top = 0; for (const p of out) { p.geometry.computeBoundingBox(); top = Math.max(top, p.geometry.boundingBox!.max.y); }
  let fx = -1e9, fy = top * 0.9, n = 0, zs = 0;
  for (const p of out) { const a = p.geometry.getAttribute('position'); for (let i = 0; i < a.count; i++) { const y = a.getY(i); if (y > top * 0.86 && y < top * 0.96) { const x = a.getX(i); if (x > fx) { fx = x; fy = y; } zs += a.getZ(i); n++; } } }
  const eye = (out[0]?.geometry.userData.rig as TrooperRig | undefined)?.eye; if (eye) { fx = eye[0]; fy = eye[1] + top * 0.015; zs = eye[2]; n = 1; } // the rifle's sight is further forward than the face
  const zc = n ? zs / n : 0, scale = skin.h / Math.max(0.1, top), er = 0.013 / scale, sep = 0.03 / scale;
  const eyes = new THREE.BufferGeometry();
  { const a = new THREE.SphereGeometry(er, 8, 6).translate(fx - er * 0.4, fy - top * 0.015, zc - sep), b = new THREE.SphereGeometry(er, 8, 6).translate(fx - er * 0.4, fy - top * 0.015, zc + sep);
    const pa = [...(a.getAttribute('position').array as Float32Array), ...(b.getAttribute('position').array as Float32Array)], ia = Array.from(a.index!.array as ArrayLike<number>), na = a.getAttribute('position').count;
    const ib = Array.from(b.index!.array as ArrayLike<number>).map((k) => k + na);
    eyes.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); eyes.setIndex([...ia, ...ib]); }
  return { parts: out, scale, eyes };
}
export const eyeMaterial = () => new THREE.MeshBasicMaterial({ color: EYE_COLOR, toneMapped: false, fog: false });
