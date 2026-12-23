// Tangent-space relief shared by meshes with the same surface. The tile wraps
// analytically and uses mipmaps so fine detail falls away with distance.
import * as THREE from 'three';

type Surface = 'shell' | 'metal' | 'hide' | 'cloth';
const tiles = new Map<Surface, THREE.DataTexture>();

function relief(kind: Surface) {
  const cached = tiles.get(kind);
  if (cached) return cached;
  const size = 64, data = new Uint8Array(size * size * 4);
  function height(x: number, y: number) {
    const u = x * 2 * Math.PI / size, v = y * 2 * Math.PI / size;
    switch (kind) {
      case 'cloth': return Math.sin(u * 8) * Math.cos(v * 8);
      case 'metal': return .45 * Math.sin(v * 11 + Math.sin(u)) + .2 * Math.cos(v * 17 + u);
      case 'shell': return Math.cos(u * 4 + Math.sin(v * 3)) * Math.cos(v * 3) + .18 * Math.sin(u * 11 + v);
      case 'hide': return .5 * Math.sin(u * 7 + Math.cos(v * 5)) * Math.cos(v * 8 + Math.sin(u * 3));
    }
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = height(x - 1, y) - height(x + 1, y);
    const dy = height(x, y - 1) - height(x, y + 1);
    const length = Math.hypot(dx, dy, 1), index = (y * size + x) * 4;
    data.set([dx / length, dy / length, 1 / length].map(n => Math.round(127.5 * (1 + n))), index);
    data[index + 3] = 255;
  }
  const tile = new THREE.DataTexture(data, size, size);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.repeat.set(4, 4);
  tile.generateMipmaps = true;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.magFilter = THREE.LinearFilter;
  tile.needsUpdate = true;
  tiles.set(kind, tile);
  return tile;
}

export function detailSurface(mat: THREE.MeshStandardMaterial) {
  if (!mat.isMeshStandardMaterial || mat.normalMap || mat.bumpMap) return;
  const name = mat.name;
  let kind: Surface;
  if (/chitin|plate|shell|carapace|scythe|claw/i.test(name) && !/steel|iron|rust|metal/i.test(name)) kind = 'shell';
  else if (/iron|steel|rust|metal|barrel|brass/i.test(name)) kind = 'metal';
  else if (/flesh|hide|pustule|leather|skin/i.test(name)) kind = 'hide';
  else if (/cloth|rag|fabric|canvas/i.test(name)) kind = 'cloth';
  else return;
  mat.normalMap = relief(kind);
  mat.normalScale.setScalar(kind === 'metal' ? .16 : .29);
}

/** t211: things that fly are seen from below, against the sky, where the sun never reaches: some light comes back up off the ground. */
export function groundBounce(mat: THREE.MeshStandardMaterial, k = 1.1) {
  const was = mat.onBeforeCompile.bind(mat), key = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => { was(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
#if NUM_HEMI_LIGHTS > 0
  totalEmissiveRadiance += diffuseColor.rgb * hemisphereLights[0].skyColor * ${k.toFixed(2)} * max(0.0, 0.35 - 0.65 * dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));
#endif`); };
  mat.customProgramCacheKey = () => key() + 'gb'; mat.needsUpdate = true;
}
