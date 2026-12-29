// t248: normal and roughness / metalness maps off for every material at once. The maps stay loaded; the shaders just stop reading them
// (three's chunks are swapped before anything compiles and put back when first person goes, as grade.ts does with fog and tone mapping).
import * as THREE from 'three';
const C = THREE.ShaderChunk as unknown as Record<string, string>;
let was: Record<string, string> | null = null;
export function gfxChunks(on: { normals: boolean; rough: boolean }) {
  freeChunks(); const put: Record<string, string> = {};
  if (!on.normals) put.normal_fragment_maps = '';
  if (!on.rough) { put.roughnessmap_fragment = 'float roughnessFactor = roughness;\n'; put.metalnessmap_fragment = 'float metalnessFactor = metalness;\n'; }
  was = Object.fromEntries(Object.keys(put).map((k) => [k, C[k]])); Object.assign(C, put);
}
export function freeChunks() { if (was) Object.assign(C, was); was = null; }
