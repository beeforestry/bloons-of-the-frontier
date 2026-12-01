// t130: photo-scanned CC0 military props from Poly Haven -> public/assets/military/ph_<id>.glb
// One joined mesh per material, simplified to a triangle budget, 512 px WebP PBR textures, meshopt-compressed.
// Run from a dir with @gltf-transform/{core,extensions,functions}, meshoptimizer and sharp installed:
//   node ph_props_t130.mjs <downloadDir> <outDir> [id ...]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, dedup, prune, textureCompress, simplify, meshopt, flatten, join } from '@gltf-transform/functions';
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import fs from 'node:fs';
import path from 'node:path';

const [DL, OUT, ...only] = process.argv.slice(2);
const ASSETS = { ammo_box: 2500, metal_jerrycan_green: 3000, Barrel_01: 2500, wooden_crate_01: 3000, concrete_road_barrier: 5000 };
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
  const doc = await io.read(gl);
  await doc.transform(flatten(), join(), weld());
  const before = tris(doc);
  if (before > budget) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: 0.004 }));
  await doc.transform(dedup(), prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [512, 512], quality: 82 }), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const out = path.join(OUT, `ph_${id.toLowerCase()}.glb`);
  await io.write(out, doc);
  console.log(`${out}  ${Math.round(before)} -> ${Math.round(tris(doc))} tris  ${(fs.statSync(out).size / 1024).toFixed(0)} kB`);
}
