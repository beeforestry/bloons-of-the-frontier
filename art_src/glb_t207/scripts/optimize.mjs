// raw_<name>.glb -> game GLB: adds the light mesh `lo`, quantises, meshopt-compresses, WebP texture.
// node optimize.mjs <module dir with @gltf-transform, meshoptimizer, sharp> <in dir> <out dir> <lo ratio> name...
import { createRequire } from 'node:module'; import path from 'node:path'; import { pathToFileURL } from 'node:url'; import fs from 'node:fs';
const [mods, inp, out, ratio, ...names] = process.argv.slice(2), req = createRequire(path.join(mods, 'x.js')), load = async (m) => import(pathToFileURL(req.resolve(m)).href);
const { NodeIO } = await load('@gltf-transform/core'), { ALL_EXTENSIONS, EXTMeshoptCompression } = await load('@gltf-transform/extensions'), { simplifyPrimitive, weldPrimitive, quantize, textureCompress, reorder, prune, dedup } = await load('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await load('meshoptimizer'), sharp = (await load('sharp')).default; await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
for (const n of names) {
  const doc = await io.read(`${inp}/raw_${n}.glb`), root = doc.getRoot(), near = root.listMeshes()[0], prim = near.listPrimitives()[0];
  const lp = prim.clone(); for (const s of lp.listSemantics()) lp.setAttribute(s, prim.getAttribute(s).clone()); lp.setIndices(prim.getIndices().clone());
  weldPrimitive(lp, {}); simplifyPrimitive(lp, { simplifier: MeshoptSimplifier, ratio: +ratio, error: 0.02, lockBorder: false });
  const lo = doc.createMesh('lo').addPrimitive(lp); root.listScenes()[0].addChild(doc.createNode('lo').setMesh(lo));
  await doc.transform(dedup(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 12, quantizeGeneric: 8, pattern: /^(POSITION|NORMAL|TEXCOORD_0|_ASK)$/ }), textureCompress({ encoder: sharp, targetFormat: 'webp', quality: 86, resize: [1024, 1024] }), prune({ keepAttributes: true, keepExtras: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
  await io.write(`${out}/${n === 'bug_apiarist' ? n + '_skin' : 'unit_' + n + '_skin'}.glb`, doc);
  console.log(n, (prim.getIndices().getCount() / 3) | 0, (lp.getIndices().getCount() / 3) | 0, (fs.statSync(`${out}/${n === 'bug_apiarist' ? n + '_skin' : 'unit_' + n + '_skin'}.glb`).size / 1024 | 0) + ' KB');
}
