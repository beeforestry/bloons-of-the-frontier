#!/usr/bin/env node
// =============================================================================
// trellis2-optimize.mjs - turn a raw TRELLIS.2 GLB (unit box, ~150-300k tris, 2 x 2048 PNG PBR maps, 10-25 MB)
// into a game-ready GLB for Balloons of the Frontier (<450 KB, meshopt + WebP, loads with GLTFLoader + MeshoptDecoder).
//
//   node scripts/trellis2-optimize.mjs RAW.glb OUT.glb [--height M] [--tris 12000] [--tex 512] [--quality 82]
//        [--yaw DEG] [--emissive HEX] [--emissive-gain 1.0] [--metal F] [--rough F] [--no-normal] [--error 0.01]
//
// Steps: flatten/join/weld, simplify to --tris (MeshoptSimplifier, Blender collapse fallback), rotate by --yaw around Y,
// uniformly scale so the model is --height metres tall, centre it on X/Z and put its base on Y=0,
// optional emissive map built from saturated pixels of the base colour (--emissive tints it; glowing runes/crystals),
// drop KHR material extras, resize textures to --tex and encode WebP, meshopt-compress geometry.
// Prints a JSON line with triangles and bytes before/after.
// Dependencies resolve like scripts/fetch-open-assets.mjs (repo node_modules, $GLTF_TOOLS, /workspace/t150/gt).
// =============================================================================
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
function loadDeps() {
  const bases = [path.join(ROOT, 'package.json'), process.env.GLTF_TOOLS && path.join(process.env.GLTF_TOOLS, 'package.json'), '/workspace/t150/gt/package.json'].filter(Boolean);
  for (const b of bases) { try { const req = createRequire(b); return { core: req('@gltf-transform/core'), ext: req('@gltf-transform/extensions'), fn: req('@gltf-transform/functions'), mo: req('meshoptimizer'), sharp: req('sharp') }; } catch { /* next */ } }
  throw new Error('Need @gltf-transform, meshoptimizer and sharp (set GLTF_TOOLS).');
}
const D = loadDeps();
const { NodeIO } = D.core; const { ALL_EXTENSIONS } = D.ext; const F = D.fn; const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = D.mo; const sharp = D.sharp;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const args = process.argv.slice(2);
const takesValue = new Set(['--height', '--tris', '--tex', '--quality', '--yaw', '--emissive', '--emissive-gain', '--error']);
const pos = args.filter((a, i) => !a.startsWith('--') && !(i > 0 && takesValue.has(args[i - 1])));
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const [src, dst] = pos;
if (!src || !dst) { console.error('usage: trellis2-optimize.mjs RAW.glb OUT.glb [--height M] [--tris N] [--tex PX] ...'); process.exit(2); }
const tris = +opt('tris', 12000), tex = +opt('tex', 512), quality = +opt('quality', 82), yaw = +opt('yaw', 0) * Math.PI / 180;
const height = opt('height', null) ? +opt('height') : null, emissive = opt('emissive', null), egain = +opt('emissive-gain', 1);

const trisOf = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((q, p) => q + (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3, 0), 0);

let doc = await io.read(src);
const bytesBefore = fs.statSync(src).size;
await doc.transform(F.dedup(), F.prune({ keepAttributes: false }), F.flatten(), F.join(), F.weld());
const before = trisOf(doc);
if (before > tris) await doc.transform(F.simplify({ simplifier: MeshoptSimplifier, ratio: tris / before, error: +opt('error', 0.01), lockBorder: false }));
let after = trisOf(doc);
if (after > tris * 1.05) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tr2-'));
  const plain = path.join(tmp, 'in.glb'), dec = path.join(tmp, 'out.glb');
  for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization/.test(e.extensionName)) e.dispose();
  await io.write(plain, doc);
  const bp = path.join(ROOT, 'scripts/open-assets/blender-decimate.py');
  if (fs.existsSync(bp)) { execFileSync(process.env.BLENDER ?? 'blender', ['-b', '-P', bp, '--', plain, dec, String(tris / after)], { stdio: 'ignore' }); doc = await io.read(dec); after = trisOf(doc); }
  fs.rmSync(tmp, { recursive: true, force: true });
}

await doc.transform(F.flatten());
const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
const b0 = F.getBounds(scene);
const h0 = b0.max[1] - b0.min[1];
const s = height ? height / h0 : 1;
const cx = (b0.min[0] + b0.max[0]) / 2, cz = (b0.min[2] + b0.max[2]) / 2;
const wrap = doc.createNode('trellis2').setRotation([0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)]).setScale([s, s, s]);
const inner = doc.createNode('trellis2_center').setTranslation([-cx, -b0.min[1], -cz]);
for (const n of [...scene.listChildren()]) inner.addChild(n);
wrap.addChild(inner); scene.addChild(wrap);

for (const m of doc.getRoot().listMaterials()) {
  if (args.includes('--no-normal')) m.setNormalTexture(null);
  if (opt('metal', null) !== null) m.setMetallicFactor(+opt('metal'));   // TRELLIS often bakes stone as semi-metal; lower = brighter, less dark in-game
  if (opt('rough', null) !== null) m.setRoughnessFactor(+opt('rough'));
  for (const e of m.listExtensions()) if (/^KHR_materials_(ior|specular|transmission|volume|clearcoat)$/.test(e.extensionName)) e.dispose();
  if (emissive && m.getBaseColorTexture()) {
    const hex = emissive.replace('#', ''); const tint = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
    const { data, info } = await sharp(Buffer.from(m.getBaseColorTexture().getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const out = Buffer.alloc(info.width * info.height * 3);
    for (let i = 0, j = 0; i < data.length; i += info.channels, j += 3) {
      const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
      const lum = 0.3 * r + 0.5 * g + 0.2 * b;
      const sat = Math.max(r, g, b) - Math.min(r, g, b);
      const hueMatch = (tint[2] >= tint[0] && tint[2] >= tint[1]) ? (b > g + 0.06 && b >= lum) : true;
      const k = hueMatch ? Math.min(1, Math.max(0, (sat - 0.12) / 0.35)) * Math.min(1, Math.max(r, g, b) * 1.6) * egain : 0;
      out[j] = Math.round(255 * Math.min(1, r * k * 1.2 + tint[0] * k * 0.3));
      out[j + 1] = Math.round(255 * Math.min(1, g * k * 1.2 + tint[1] * k * 0.3));
      out[j + 2] = Math.round(255 * Math.min(1, b * k * 1.2 + tint[2] * k * 0.3));
    }
    const png = await sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer();
    m.setEmissiveTexture(doc.createTexture('emissive').setImage(png).setMimeType('image/png')); m.setEmissiveFactor([1, 1, 1]);
  }
}
await doc.transform(F.dedup(), F.prune(), F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
fs.mkdirSync(path.dirname(path.resolve(dst)), { recursive: true });
await io.write(dst, doc);
const chk = await io.read(dst); const b1 = F.getBounds(chk.getRoot().getDefaultScene() ?? chk.getRoot().listScenes()[0]);
const kb = (n) => Math.round(n / 1024);
console.log(JSON.stringify({ src, dst, bytesBefore, bytes: fs.statSync(dst).size, kb: kb(fs.statSync(dst).size), trisBefore: Math.round(before), trisAfter: Math.round(trisOf(chk)), bounds: { min: b1.min.map((v) => +v.toFixed(3)), max: b1.max.map((v) => +v.toFixed(3)) }, textures: chk.getRoot().listTextures().map((t) => t.getMimeType() + ' ' + t.getSize() + ' ' + kb(t.getImage().length) + 'KB') }));
