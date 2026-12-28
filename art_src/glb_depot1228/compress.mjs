// Compress the Blender Supply Depot tiers without changing their geometry or attachment points.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
let req;
for (const b of [path.join(ROOT,'package.json'), process.env.GLTF_TOOLS && path.join(process.env.GLTF_TOOLS,'package.json'), '/workspace/t150/gt/package.json'].filter(Boolean)) {
 try { const r=createRequire(b); r('@gltf-transform/core'); r('meshoptimizer'); r('sharp'); req=r; break; } catch {}
}
if (!req) throw new Error('Need @gltf-transform, meshoptimizer and sharp (set GLTF_TOOLS).');
const { NodeIO }=req('@gltf-transform/core'), { ALL_EXTENSIONS }=req('@gltf-transform/extensions'), F=req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder }=req('meshoptimizer'), sharp=req('sharp');
await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const src=process.env.OUT || '/tmp/bof_depot_raw';
for (let t=0;t<3;t++) {
 const name=`tower_unsc_depot_${t}`;
 const doc=await io.read(path.join(src,`tower_unsc_depot_${t}.glb`));
 await doc.transform(F.dedup(),F.prune(),F.weld(),F.textureCompress({encoder:sharp,targetFormat:'webp',resize:[512,512],quality:88}),F.meshopt({encoder:MeshoptEncoder,level:'medium'}));
 const dst=path.join(ROOT,'public/assets/glb',name+'.glb');
 await io.write(dst,doc);
 const chk=await io.read(dst), root=chk.getRoot();
 const tris=root.listMeshes().reduce((s,m)=>s+m.listPrimitives().reduce((q,p)=>q+(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3,0),0);
 console.log(JSON.stringify({name,bytes:fs.statSync(dst).size,tris,bounds:F.getBounds(root.listScenes()[0]),textures:root.listTextures().map(x=>[x.getMimeType(),x.getSize()])}));
}
