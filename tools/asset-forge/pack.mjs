// Run offline. The original is never overwritten. All imports stay out of the Vite bundle.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {NodeIO, Logger, getBounds} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, weld, simplify, meshopt, textureCompress} from '@gltf-transform/functions';
import {MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier} from 'meshoptimizer';
import sharp from 'sharp';

const [src,dest,profile='prop']=process.argv.slice(2);
const limits={
  prop:[6000,1024,900000], enemy:[12000,1024,1500000],
  hero:[30000,2048,3500000], foliage:[4000,512,450000]
};
if(!src || !dest || !Object.hasOwn(limits,profile)) throw Error('node pack.mjs source.glb new.glb prop|enemy|hero|foliage');
const [faces,size,bytes]=limits[profile];
await Promise.all([MeshoptDecoder.ready,MeshoptEncoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .setLogger(new Logger(Logger.Verbosity.ERROR))
  .registerDependencies({'meshopt.decoder':MeshoptDecoder,'meshopt.encoder':MeshoptEncoder});
const hash=data=>createHash('sha256').update(data).digest('hex');
const srcBytes=await readFile(src);
const doc=await io.readBinary(srcBytes);
function inspect(d,data) {
  const r=d.getRoot(), scene=r.getDefaultScene()||r.listScenes()[0];
  if(!scene) throw Error('No default scene');
  const bounds=getBounds(scene);
  if(![...bounds.min,...bounds.max].every(Number.isFinite)) throw Error('Invalid bounds');
  let tris=0, draws=0, morph=false;
  scene.traverse(node=>{
    for(const p of node.getMesh()?.listPrimitives()||[]){
      if(p.getMode()!==4) throw Error('Triangles only');
      const pos=p.getAttribute('POSITION'), index=p.getIndices();
      if(!pos || !pos.getArray().every(Number.isFinite)) throw Error('Invalid positions');
      if(index && index.getArray().some(i=>i>=pos.getCount())) throw Error('Invalid indices');
      if(p.listTargets().length) morph=true;
      tris+=(index||pos).getCount()/3; draws++;
    }
  });
  if(!tris || !Number.isInteger(tris)) throw Error('Invalid triangle count');
  const textures=r.listTextures().map(t=>({type:t.getMimeType(),size:t.getSize()}));
  return {bytes:data.length,sha256:hash(data),tris,draws,bounds,textures,morph,
    skins:r.listSkins().length,clips:r.listAnimations().length,
    channels:r.listAnimations().reduce((n,a)=>n+a.listChannels().length,0),
    extensions:r.listExtensionsRequired().map(e=>e.extensionName)};
}
const before=inspect(doc,srcBytes);
const tooLarge=t=>!t.size || Math.max(...t.size)>size;
if(before.tris>faces) {
  if(before.skins || before.morph || before.clips) throw Error('Reduce the source mesh before rigging');
  await doc.transform(weld(),simplify({simplifier:MeshoptSimplifier,ratio:.97*faces/before.tris,error:.005}));
}
if(before.textures.some(t=>tooLarge(t)||t.type!=='image/webp')) {
  await doc.transform(textureCompress({encoder:sharp,targetFormat:'webp',resize:[size,size],quality:90,effort:70}));
}
await doc.transform(dedup(),meshopt({encoder:MeshoptEncoder,level:'medium',quantizePosition:15}));
let packed=await io.writeBinary(doc);
if(packed.length>=srcBytes.length && before.tris<=faces && !before.textures.some(tooLarge)
    && before.extensions.every(e=>e!=='KHR_draco_mesh_compression' && e!=='KHR_texture_basisu')) packed=srcBytes;
const after=inspect(await io.readBinary(packed),packed);
const extent=Math.max(...before.bounds.max.map((v,i)=>v-before.bounds.min[i]));
for(const axis of ['min','max']) if(after.bounds[axis].some((v,i)=>Math.abs(v-before.bounds[axis][i])>extent*.02+.0001)) throw Error('Bounds drift >2%');
for(const k of ['skins','clips','channels','morph']) if(after[k]!==before[k]) throw Error('Lost '+k);
if(after.tris>faces || after.bytes>bytes || after.textures.some(tooLarge)) throw Error('Over budget: '+JSON.stringify(after));
if(after.extensions.some(e=>['KHR_draco_mesh_compression','KHR_texture_basisu','EXT_texture_avif'].includes(e))) throw Error('Requires an additional runtime decoder');
await writeFile(dest,packed,{flag:'wx'});
console.log(JSON.stringify({profile,before,after,savedPercent:+(100*(1-after.bytes/before.bytes)).toFixed(1)},null,2));
