// node pack.mjs worm_dir(as json + pictures) public/assets/solid : worm_king2.glb (sharp AVIF pictures) and lite/worm_king2.glb (light meshes, small WebP) from what model.py made. (packages as ../topdown/packsolid.mjs)
import fs from 'node:fs'; import path from 'node:path'; import { Document, NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTTextureAVIF, EXTTextureWebP } from '@gltf-transform/extensions'; import { meshopt } from '@gltf-transform/functions'; import sharp from 'sharp'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; const [dir, out] = process.argv.slice(2), J = JSON.parse(fs.readFileSync(path.join(dir, 'worm.json')));
for (const lite of [false, true]) {
  const d = new Document(), b = d.createBuffer(), sc = d.createScene(); d.createExtension(lite ? EXTTextureWebP : EXTTextureAVIF).setRequired(true);
  const pic = async (n, w, h, q) => { const s = sharp(path.join(dir, n + '.png')).resize(w, h, { kernel: 'lanczos3' }); return d.createTexture(n).setMimeType(lite ? 'image/webp' : 'image/avif').setImage(new Uint8Array(await (lite ? s.webp({ quality: q, effort: 6 }) : s.avif({ quality: q, effort: 5 })).toBuffer())); };
  const mat = async (k, W, H) => { const m = d.createMaterial(k).setRoughnessFactor(1).setMetallicFactor(0).setBaseColorTexture(await pic(k + '_col', W, H, lite ? 76 : 58)); m.setNormalTexture(await pic(k + '_nrm', lite ? W / 2 : k === 'head' ? 768 : W, lite ? H / 2 : k === 'head' ? 768 : H, lite ? 72 : k === 'head' ? 40 : 48)); m.setMetallicRoughnessTexture(await pic(k + '_orm', W / 2, H / 2, lite ? 50 : 50)); return m; };
  const L = lite ? 0.5 : 1, skin = await mat('skin', 1024 * L, 256 * L), head = await mat('head', 1024 * L, 1024 * L);
  for (const k of ['skin', 'head', 'spines', 'crown']) {
    const g = J[k + (lite ? '_lo' : '')], A = (n, t, a) => d.createAccessor(n).setType(t).setArray(a).setBuffer(b), p = d.createPrimitive().setMaterial(k === 'skin' ? skin : head).setIndices(A('i', 'SCALAR', new Uint16Array(g.f)));
    p.setAttribute('POSITION', A('p', 'VEC3', new Float32Array(g.p))).setAttribute('NORMAL', A('n', 'VEC3', new Float32Array(g.n))).setAttribute('TEXCOORD_0', A('u', 'VEC2', new Float32Array(g.u))).setAttribute('JOINTS_0', A('j', 'VEC4', new Uint8Array(g.j))).setAttribute('WEIGHTS_0', A('w', 'VEC4', new Float32Array(g.w)));
    sc.addChild(d.createNode((lite ? 'lo_' : '') + k).setMesh(d.createMesh(k).addPrimitive(p)));
  }
  await d.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' })); const f = path.join(out, lite ? 'lite' : '', 'worm_king2.glb'); await new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).write(f, d); console.log(f, (fs.statSync(f).size / 1024) | 0, 'KB', d.getRoot().listTextures().map((t) => t.getName() + ' ' + ((t.getImage().length / 1024) | 0)).join(', '));
}
