// node packsolid.mjs raw_dir out_dir key[=file name] ... : the files the game loads, from what solid.py made.
// <name>.glb = everything (sharp AVIF pictures; units that crowd also carry their far-away copy, `lo_*`); lite/<name>.glb = the far-away copy alone with small WebP pictures, for phones, weak computers and old browsers.
import fs from 'node:fs'; import path from 'node:path'; import { NodeIO } from '@gltf-transform/core'; import { ALL_EXTENSIONS, EXTTextureAVIF } from '@gltf-transform/extensions'; import { dedup, prune, weld, meshopt } from '@gltf-transform/functions'; import sharp from 'sharp'; import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
await MeshoptEncoder.ready; const [raw, out, ...keys] = process.argv.slice(2); fs.mkdirSync(path.join(out, 'lite'), { recursive: true }); let A = 0, B = 0;
for (const k0 of keys) {
  const [key, name = key] = k0.split('='), pic = (n) => path.join(raw, `${key}_${n}.png`);
  for (const lite of [false, true]) {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }), d = await io.read(path.join(raw, `raw_${key}.glb`)), R = d.getRoot(), crowd = R.listNodes().some((n) => n.getExtras().rig || n.getMesh()?.listPrimitives().some((p) => p.getAttribute('_RIG')));
    let rig; for (const n of R.listNodes()) rig ??= n.getExtras().rig;
    for (const n of R.listNodes()) { const far = n.getName().startsWith('lo_'); if (n.getMesh() && (lite ? !far : far && !crowd)) n.dispose(); }
    if (rig) { const n = R.listNodes().find((q) => q.getMesh()); n.setExtras({ rig }); }
    for (const m of R.listMeshes()) for (const p of m.listPrimitives()) for (const s of ['COLOR_0', 'TEXCOORD_1']) if (p.getAttribute(s)) p.setAttribute(s, null);
    const webp = async (n, px, q) => new Uint8Array(await sharp(pic(n)).resize(px, px, { kernel: 'lanczos3' }).webp({ quality: q, effort: 6 }).toBuffer()), avif = async (n, px, q) => new Uint8Array(await sharp(pic(n)).resize(px, px, { kernel: 'lanczos3' }).avif({ quality: q, effort: 4 }).toBuffer());
    const M = R.listMaterials()[0], T = (n, im, mime) => d.createTexture(n).setImage(im).setMimeType(mime), big = (await sharp(pic('col')).metadata()).width, S = lite ? big / 2 : big; for (const t of R.listTextures()) t.dispose();
    if (lite) { M.setBaseColorTexture(T('col', await webp('col', S, 74), 'image/webp')); M.setNormalTexture(null); M.setMetallicRoughnessTexture(T('orm', await webp('orm', 64, 70), 'image/webp')); if (fs.existsSync(pic('emi'))) M.setEmissiveTexture(T('emi', await webp('emi', 128, 70), 'image/webp')); }
    else { d.createExtension(EXTTextureAVIF).setRequired(true); M.setBaseColorTexture(T('col', await avif('col', S, 56), 'image/avif')); M.setNormalTexture(T('nrm', await avif('nrm', S / 2, 52), 'image/avif')); M.setMetallicRoughnessTexture(T('orm', await avif('orm', S / 4, 50), 'image/avif')); if (fs.existsSync(pic('emi'))) M.setEmissiveTexture(T('emi', await avif('emi', S / 4, 52), 'image/avif')); }
    M.setMetallicFactor(1).setRoughnessFactor(1); await d.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), weld(), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizeGeneric: 14 }));
    const f = path.join(out, lite ? 'lite' : '', `${name}.glb`); await io.write(f, d); const kb = fs.statSync(f).size / 1024; lite ? (B += kb) : (A += kb); let pics = 0; for (const t of R.listTextures()) pics += t.getImage().length; console.log(f.slice(out.length + 1), kb | 0, 'KB, pictures', (pics / 1024) | 0, R.listMeshes().map((m) => m.listPrimitives().map((p) => p.getIndices().getCount() / 3)).flat().join('+'));
  }
}
console.log('all', A | 0, 'KB, lite', B | 0, 'KB');
