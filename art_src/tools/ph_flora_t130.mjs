// t130: photo-scanned CC0 plants + rocks from Poly Haven -> public/assets/flora_tex/ph_<id>.glb
// Each output has node "lod0" (simplified to a target triangle budget) and "lod1" (~25 % of it) sharing one material,
// the leaf alpha merged into the base colour (alpha-masked leaf cards), textures 512 px WebP, meshopt-compressed —
// the same layout src/fps/flora.ts already loads for the Grab3D plants.
// Run from a dir with @gltf-transform/{core,extensions,functions}, meshoptimizer and sharp installed:
//   node ph_flora_t130.mjs <downloadDir> <outDir> [id ...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, dedup, prune, textureCompress, simplifyPrimitive, meshopt, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [DL, OUT, ...only] = process.argv.slice(2);
/** id -> triangle budget for LOD0 */
const ASSETS = { fern_02: 5000, shrub_02: 9000, shrub_04: 7000, calathea_orbifolia_01: 6000 };
await MeshoptSimplifier.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

async function get(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  const r = await fetch(url); if (!r.ok) throw new Error(`${r.status} ${url}`);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file;
}
const tris = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? 0) / 3, 0), 0);

for (const [id, budget] of Object.entries(ASSETS)) {
  if (only.length && !only.includes(id)) continue;
  const info = await (await fetch(`https://api.polyhaven.com/files/${id}`)).json();
  const g = info.gltf['1k'].gltf, dir = path.join(DL, id);
  const gl = await get(g.url, path.join(dir, path.basename(g.url)));
  for (const [rel, f] of Object.entries(g.include)) await get(f.url, path.join(dir, rel));
  const alphaUrl = info.Alpha?.['1k']?.png?.url ?? info.Alpha?.['1k']?.jpg?.url;
  const alpha = alphaUrl ? await get(alphaUrl, path.join(dir, 'alpha_' + path.basename(alphaUrl))) : null;

  const doc = await io.read(gl), root = doc.getRoot();
  await doc.transform(flatten(), join(), weld());
  const src = root.listNodes().find((n) => n.getMesh()); src.setName('lod0');
  const before = tris(doc);
  const ratio = Math.min(1, budget / Math.max(1, before));
  for (const p of src.getMesh().listPrimitives()) if (ratio < 0.98) await simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio, error: 0.02, lockBorder: false });
  const m1 = doc.createMesh('lod1');
  for (const p of src.getMesh().listPrimitives()) {
    const q = p.clone(); for (const s of q.listSemantics()) q.setAttribute(s, p.getAttribute(s).clone()); q.setIndices(p.getIndices().clone());
    await simplifyPrimitive(q, { simplifier: MeshoptSimplifier, ratio: 0.25, error: 0.08, lockBorder: false });
    m1.addPrimitive(q);
  }
  root.listScenes()[0].addChild(doc.createNode('lod1').setMesh(m1).setMatrix(src.getMatrix()));
  for (const m of root.listMaterials()) {
    m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); m.setMetallicFactor(0); m.setRoughnessFactor(0.9);
    if (alpha && m.getBaseColorTexture()) { // leaf cards: alpha into the base colour, alpha-masked
      const t = m.getBaseColorTexture(), rgb = await sharp(Buffer.from(t.getImage())).removeAlpha().toBuffer();
      const meta = await sharp(rgb).metadata(), a = await sharp(alpha).resize(meta.width, meta.height).greyscale().toBuffer();
      t.setImage(await sharp(rgb).joinChannel(a).png().toBuffer()).setMimeType('image/png');
      m.setAlphaMode('MASK').setAlphaCutoff(0.5); m.setDoubleSided(true);
    }
  }
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT, `ph_${id}.glb`);
  await io.write(out, doc);
  console.log(`${out}  ${Math.round(before)} -> ${Math.round(tris(doc))} tris (lod0+lod1)  ${(fs.statSync(out).size / 1024).toFixed(0)} kB${alpha ? '  alpha' : ''}`);
}
