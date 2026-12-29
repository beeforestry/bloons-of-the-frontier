// t252: bugs as light 3D copies of their own map pictures' models. art_src/topdown/solid.py paints the detailed model (every bristle and
// seam) onto one light mesh and marks which corner belongs to which leg or wing; here it gets the same walking shader as the bugs made in code.
import * as THREE from 'three';
import { creatureMaterial } from './creature';

/** Shell, legs, wings: how rough and how metallic (glow and camouflage are for bugs made in code). */
const FEEL = [0.46, 0.02, 0, 0];
/** Turn a loaded file (meshes `near` and `lo`) into the group the game instances. */
export function buildSolid(scene: THREE.Object3D, lo: boolean): THREE.Group {
  let near: THREE.Mesh | null = null, far: THREE.Mesh | null = null; scene.updateMatrixWorld(true);
  scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.name.startsWith('lo')) far = m; else near = m; } });
  const src = ((lo ? far : near) ?? near ?? far) as THREE.Mesh | null; if (!src) throw new Error('solid GLB without a mesh');
  const q = src.geometry, mat = src.material as THREE.MeshStandardMaterial, map = mat.map; if (!map || !q.getAttribute('_rig')) throw new Error('solid GLB without paint or marks');
  const n = q.getAttribute('position').count, geo = new THREE.BufferGeometry(), F = THREE.Float32BufferAttribute; map.anisotropy = 4;
  const plain = (name: string, size: number) => { const a = q.getAttribute(name), out = new Float32Array(n * size); for (let i = 0; i < n; i++) for (let k = 0; k < size; k++) out[i * size + k] = a.getComponent(i, k); return new F(out, size); };
  geo.setAttribute('position', plain('position', 3)); geo.setAttribute('normal', plain('normal', 3)); geo.setAttribute('uv', plain('uv', 2)); geo.setIndex(q.index); geo.applyMatrix4(src.matrixWorld);
  geo.setAttribute('aRig', plain('_rig', 4)); geo.setAttribute('aRig2', plain('_rigb', 4)); geo.setAttribute('color', new F(new Float32Array(n * 3).fill(1), 3));
  const feel = new Float32Array(n * 4); for (let i = 0; i < n; i++) feel.set(FEEL, i * 4); geo.setAttribute('aMat', new F(feel, 4)); geo.computeBoundingBox(); geo.computeBoundingSphere();
  const m = new THREE.Mesh(geo, creatureMaterial({ map, relief: mat.normalMap ?? undefined })), g = new THREE.Group(); m.name = 'creature'; g.add(m); g.userData.tris = (geo.index?.count ?? n) / 3; return g;
}
