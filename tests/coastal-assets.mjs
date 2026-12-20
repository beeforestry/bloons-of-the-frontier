// node tests/coastal-assets.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Box3, Raycaster, Vector3 } from 'three';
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


const garita = readFileSync('public/assets/glb/coast_garita.glb');
assert(garita.length <= 250_000);
const {scene} = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(Uint8Array.from(garita).buffer, '');
scene.updateMatrixWorld(true);
const box = new Box3().setFromObject(scene);
assert(Math.abs(box.min.y + 1.66) < .01);
assert(Math.abs(box.max.y - 3.851) < .01);
let triangles = 0, primitives = 0;
scene.traverse(mesh => {
  if (!mesh.isMesh) return;
  primitives++;
  assert(mesh.geometry.attributes.uv && mesh.material.vertexColors);
  triangles += (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
  for (const attribute of Object.values(mesh.geometry.attributes)) assert(attribute.array.every(Number.isFinite));
});
assert(triangles > 0 && triangles <= 5200 && primitives === 2);
const ray = (origin, direction, far) =>
  new Raycaster(origin, direction, .01, far).intersectObject(scene, true).length;
const eye = new Vector3(0, 1.61, 0);
for (const angle of [.20, 1.20, 5.21]) {
  assert.equal(ray(eye, new Vector3(Math.sin(angle), 0, Math.cos(angle)), 1.3), 0, 'Open sightline');
}
assert(ray(eye, new Vector3(0, 0, 1), 1.3) > 0, 'Masonry blocks adjacent sightline');
assert.equal(ray(new Vector3(0, 1.61, -1.7), new Vector3(0, 0, 1), 1.69), 0, 'Door reaches chamber');
assert(ray(new Vector3(.46, 1.61, -1.7), new Vector3(0, 0, 1), 1.69) > 0, 'Door jamb remains solid');
console.log('coast_garita', garita.length, triangles, primitives);
