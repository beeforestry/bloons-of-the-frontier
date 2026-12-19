// node tests/coastal-assets.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
let bytes=0;
for (const [name, width, depth, height, limit] of [
  ['coast_exhibit',1.375,3.07,1.096,3600],
  ['coast_case',1.66,1,.69,1100], ['coast_watch',7.73,7.73,13.24,2300], ['coast_faro',5.98,5.98,17.72,6100],
]) {
  const data=readFileSync('public/assets/glb/'+name+'.glb');
  bytes+=data.length;
  const {scene}=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(data).buffer,'');
  const size=new Box3().setFromObject(scene).getSize(new Vector3());
  assert(Math.abs(size.x-width)<.1 && Math.abs(size.z-depth)<.1,name+' footprint');
  assert(Math.abs(size.y-height)<.12,name+' height');
  let tris=0, draws=0;
  scene.traverse(m=>{
    if (!m.isMesh) return;
    draws++;
    tris+=m.geometry.index.count/3;
    assert(m.geometry.attributes.color && m.material.vertexColors);
    for(const attr of Object.values(m.geometry.attributes)) assert(attr.array.every(Number.isFinite));
  });
  assert(draws<=3 && tris>0 && tris<=limit);
  console.log(name, size.toArray().map(n=>n.toFixed(2)),tris,draws);
}
assert(bytes<500000);
