// t252/t253: units as light 3D copies of their own map pictures' models. art_src/topdown/solid.py paints the detailed model (every bristle,
// hair and rivet) onto a light mesh with four pictures (colour, relief, roughness + metal, glow) and marks what moves: a bug's legs and wings
// (_RIG, creature.ts), a walker's legs and arms (_ASK, trooper3d.ts), and for everything else named meshes: `foot` stands, `head` aims,
// `rotor*` / `tail*` spin, `spin*` turn slowly, `float*` hang in the air.
import * as THREE from 'three';
import { creatureMaterial } from './creature';

/** Walks on two legs: the file carries its joints. */
export const isTrooper = (scene: THREE.Object3D) => { let r = false; scene.traverse((o) => { r ||= !!o.userData.rig; }); return r; };
/** Turn a loaded bug (meshes `head` and `lo_head`) into the group the game instances. */
export function buildSolid(scene: THREE.Object3D, lo: boolean): THREE.Group {
  let near: THREE.Mesh | null = null, far: THREE.Mesh | null = null; scene.updateMatrixWorld(true);
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.name.startsWith('lo') || m.parent?.name.startsWith('lo')) far = m; else near = m; } });
  const src = ((lo ? far : near) ?? near ?? far) as THREE.Mesh | null; if (!src) throw new Error('solid GLB without a mesh');
  const q = src.geometry, mat = src.material as THREE.MeshStandardMaterial, map = mat.map; if (!map || !q.getAttribute('_rig')) throw new Error('solid GLB without paint or marks');
  const n = q.getAttribute('position').count, geo = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; map.anisotropy = 4;
  const plain = (name: string, size: number) => { const a = q.getAttribute(name), out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new F(out, size); }; // small integers in the file
  geo.setAttribute('position', plain('position', 3)); geo.setAttribute('normal', plain('normal', 3)); geo.setAttribute('uv', plain('uv', 2)); geo.setIndex(q.index); geo.applyMatrix4(src.matrixWorld);
  geo.setAttribute('aRig', plain('_rig', 4)); geo.setAttribute('aRig2', plain('_rigb', 4)); geo.setAttribute('color', new F(new Float32Array(n * 3).fill(1), 3));
  geo.setAttribute('aMat', new F(new Float32Array(n * 4).map((_, i) => (i % 4 === 0 ? 0.46 : 0)), 4)); geo.computeBoundingBox(); geo.computeBoundingSphere(); // (roughness, metal, glow and camouflage for bugs made in code)
  const m = new THREE.Mesh(geo, creatureMaterial({ map, relief: mat.normalMap ?? undefined, orm: mat.roughnessMap ?? undefined, shine: mat.emissiveMap ?? undefined, both: mat.side === THREE.DoubleSide })), g = new THREE.Group(); m.name = 'creature'; g.add(m); g.userData.tris = (geo.index?.count ?? n) / 3; return g;
}
/** What stands, drives or flies: the file's own meshes and paint, ready to be copied. The light file's meshes answer to the same names. */
export function still(scene: THREE.Group): THREE.Group {
  scene.traverse((o) => {
    if (o.name.startsWith('lo_')) o.name = o.name.slice(3);
    const m = o as THREE.Mesh; if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const mat = m.material as THREE.MeshStandardMaterial; mat.envMapIntensity = 0.85; if (mat.map) mat.map.anisotropy = 4; mat.name = 'solid';
  });
  return scene;
}
/** The parts that move by themselves: call every frame with the time gone by. */
export function solidParts(model: THREE.Object3D): ((dt: number) => void) | null {
  const spin: THREE.Object3D[] = [], hang: { o: THREE.Object3D; y: number }[] = []; let t = Math.random() * 6;
  model.traverse((o) => { if (o.name.startsWith('spin')) spin.push(o); else if (o.name.startsWith('float')) hang.push({ o, y: o.position.y }); });
  if (!spin.length && !hang.length) return null;
  return (dt) => { if (!dt) return; t += dt; for (const o of spin) o.rotation.y += dt * 0.8; for (const h of hang) { h.o.rotation.y -= dt * 0.6; h.o.position.y = h.y + Math.sin(t * 1.6) * 0.06; } };
}
/** A base building's moving parts: its gun (`head`) follows the target, dishes turn. */
export function twinFx(model: THREE.Object3D, own: ((dt: number) => void) | null) {
  const head = model.getObjectByName('head'); if (!head && !own) return null;
  return { group: new THREE.Group(), update: (dt: number) => own?.(dt), gun: head ? (aim: number, _recoil: number) => { const d = Math.atan2(Math.sin(-aim - head.rotation.y), Math.cos(-aim - head.rotation.y)); head.rotation.y += d * 0.25; } : undefined };
}
