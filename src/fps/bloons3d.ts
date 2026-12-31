// t249: the balloons of bloonMesh.ts as three.js models, one mesh and one draw call each. glbModels.ts loads them in place of the old files.
import * as THREE from 'three';
import { RUBBER, bloonMesh } from './bloonMesh';
import { blimpMesh } from './blimpMesh';
import { letLightThrough } from './subsurface';

/** rubber shines, iron is worn metal, clay is dull */
const SKIN = { rubber: [0.18, 0], bloon_lead: [0.44, 0.55], bloon_ceramic: [0.72, 0], /** t251: riveted iron, painted */ bloon_moab: [0.46, 0.5] } as const;
export const isBloonModel = (name: string) => name in RUBBER || name === 'bloon_lead' || name === 'bloon_ceramic' || name === 'bloon_moab';
/** Rubber balloons keep the window of light on their skin turned to you, as on the map. */
export const facesYou = (name: string) => name in RUBBER;
export function bloonModel(name: string): THREE.Group {
  const m = name === 'bloon_moab' ? blimpMesh() : bloonMesh(name)!, g = new THREE.BufferGeometry(), c = new THREE.Color(), col = new Float32Array(m.col.length), [roughness, metalness] = name in RUBBER ? SKIN.rubber : SKIN[name as 'bloon_lead'];
  for (let i = 0; i < col.length; i += 3) c.setRGB(m.col[i], m.col[i + 1], m.col[i + 2], THREE.SRGBColorSpace).toArray(col, i);
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(m.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(m.nor), 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness, metalness, envMapIntensity: 0.85 });
  if (name in RUBBER) { mat.onBeforeCompile = (sh) => letLightThrough(sh, { own: true, weight: '0.42' }); mat.customProgramCacheKey = () => 'rubber'; } // t260
  const mesh = new THREE.Mesh(g, mat), out = new THREE.Group(); mesh.name = name; mesh.castShadow = mesh.receiveShadow = true; out.add(mesh); return out;
}
