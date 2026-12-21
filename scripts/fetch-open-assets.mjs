#!/usr/bin/env node
// =============================================================================
// fetch-open-assets.mjs — reusable open-source 3D asset pipeline (0 credits).
//
//   node scripts/fetch-open-assets.mjs search <polyhaven|codepawl/<dataset>> <regex> [--license cc0]
//   node scripts/fetch-open-assets.mjs batch  scripts/open-assets/<batch>.json [--only name,...] [--dry]
//   node scripts/fetch-open-assets.mjs one    <source> <id> --out public/assets/<dir>/<name>.glb [--tris N] [--tex PX] ...
//
// Sources
//   polyhaven            https://api.polyhaven.com  — every model is CC0 1.0 (https://polyhaven.com/license)
//   codepawl/<dataset>   https://huggingface.co/codepawl — e.g. codepawl/0ad-art-glb, codepawl/objaverse-clean-glb,
//                        codepawl/google-poly-glb, codepawl/kenney-glb, codepawl/quaternius-glb, codepawl/smithsonian-3d-glb.
//                        Each dataset ships metadata.jsonl with the per-item licence; items that are not CC0 / CC-BY /
//                        CC-BY-SA (e.g. CC-BY-NC, ND) are refused. CodePawl "objects/" GLBs are meshopt + WebP (+ quantized);
//                        they are decoded here and re-exported, so the game needs no extra decoder.
//
// Optimisation (per asset): bake node transforms (and skin bind pose), drop rigs / animations unless "keepAnim",
// join primitives by material, weld, simplify to a triangle budget (MeshoptSimplifier), optional LOD1 node,
// prune unused data, resize textures to <= tex px and re-encode as WebP, meshopt-compress the geometry
// (EXT_meshopt_compression — every first-person GLTFLoader in src/fps already sets MeshoptDecoder).
//
// Batch manifest (JSON): { "batch": "...", "cache": "/workspace/.cache-open-assets", "assets": [ {
//     "name": "ph_cannon_01", "source": "polyhaven", "id": "cannon_01", "out": "public/assets/props",
//     "tris": 9000, "tex": 512, "drop": ["regex of node names to remove"], "keep": ["regex of node names to keep"],
//     "lod1": 0.3, "normal": false, "mr": false, "quality": 82, "tier": "web" } ] }
// Writes <out>/<name>.glb and <out>/<batch>.manifest.json (sizes, triangles, licence, authors, source URL) for CREDITS.
//
// Dependencies: @gltf-transform/{core,extensions,functions}, meshoptimizer, sharp. They are resolved from this repo's
// node_modules, then from $GLTF_TOOLS (a folder with those packages installed), then /workspace/t150/gt.
// =============================================================================
import fs from 'node:fs';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
function loadDeps() {
  const bases = [path.join(ROOT, 'package.json'), process.env.GLTF_TOOLS && path.join(process.env.GLTF_TOOLS, 'package.json'), '/workspace/t150/gt/package.json'].filter(Boolean);
  for (const b of bases) {
    try {
      const req = createRequire(b);
      return { core: req('@gltf-transform/core'), ext: req('@gltf-transform/extensions'), fn: req('@gltf-transform/functions'), mo: req('meshoptimizer'), sharp: req('sharp') };
    } catch { /* next */ }
  }
  throw new Error('Need @gltf-transform/{core,extensions,functions}, meshoptimizer and sharp. Install them in a folder and set GLTF_TOOLS=<folder>.');
}
const D = loadDeps();
const { NodeIO } = D.core;
const { ALL_EXTENSIONS } = D.ext;
const F = D.fn;
const { MeshoptSimplifier, MeshoptEncoder, MeshoptDecoder } = D.mo;
const sharp = D.sharp;
await MeshoptSimplifier.ready; await MeshoptEncoder.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });

const UA = { 'User-Agent': 'bloons-of-the-frontier-asset-pipeline/1.0 (beeforestry)' };
async function fetchBuf(url) { const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(`${r.status} ${url}`); return Buffer.from(await r.arrayBuffer()); }
async function cached(file, url) {
  if (fs.existsSync(file) && fs.statSync(file).size > 0) return file;
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, await fetchBuf(url)); return file;
}
const OK_LICENSE = /^(cc0|cc[ -]by([ -]sa)?([ -]\d(\.\d)?)?|public domain|pd)/i;
const BAD_LICENSE = /\bnc\b|noncommercial|non-commercial|\bnd\b|noderiv/i;
function licenseOk(l) { const s = String(l ?? '').trim(); return !!s && OK_LICENSE.test(s) && !BAD_LICENSE.test(s); }

// ---------------------------------------------------------------- catalogues
const metaCache = new Map();
async function codepawlMeta(ds, cache) {
  if (metaCache.has(ds)) return metaCache.get(ds);
  const f = await cached(path.join(cache, 'codepawl', ds, 'metadata.jsonl'), `https://huggingface.co/datasets/codepawl/${ds}/resolve/main/metadata.jsonl`);
  const rows = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  metaCache.set(ds, rows); return rows;
}
async function polyhavenList(cache) {
  const f = await cached(path.join(cache, 'polyhaven', 'models.json'), 'https://api.polyhaven.com/assets?t=models');
  return JSON.parse(fs.readFileSync(f, 'utf8'));
}

async function search(source, re, opts) {
  const rx = new RegExp(re, 'i');
  if (source === 'polyhaven') {
    const list = await polyhavenList(opts.cache);
    for (const [id, v] of Object.entries(list)) {
      const hay = `${id} ${v.name ?? ''} ${(v.categories ?? []).join(' ')} ${(v.tags ?? []).join(' ')}`;
      if (rx.test(hay)) console.log([id, v.name, 'CC0', `${v.polycount} tris`, (v.categories ?? []).join(',')].join(' | '));
    }
    return;
  }
  const ds = source.replace(/^codepawl\//, '');
  for (const r of await codepawlMeta(ds, opts.cache)) {
    const hay = `${r.id} ${r.title ?? ''} ${r.kind ?? ''} ${r.kit ?? ''}`;
    if (!rx.test(hay)) continue;
    if (opts.license && !new RegExp(opts.license, 'i').test(r.license ?? '')) continue;
    console.log([r.id, r.title, r.license, `${r.triangles} tris`, `${Math.round((r.web_bytes ?? 0) / 1024)} KB web`, licenseOk(r.license) ? '' : 'NOT-ALLOWED'].join(' | '));
  }
}

// ---------------------------------------------------------------- download
async function downloadPolyhaven(id, cache, res = '1k') {
  const dir = path.join(cache, 'polyhaven', id);
  const infoF = await cached(path.join(dir, 'files.json'), `https://api.polyhaven.com/files/${id}`);
  const info = JSON.parse(fs.readFileSync(infoF, 'utf8'));
  const g = (info.gltf[res] ?? info.gltf['1k']).gltf;
  const gl = await cached(path.join(dir, path.basename(g.url)), g.url);
  for (const [rel, f] of Object.entries(g.include ?? {})) await cached(path.join(dir, rel), f.url);
  let alpha = null;
  const a = info.Alpha?.[res] ?? info.Alpha?.['1k'];
  const au = a?.png?.url ?? a?.jpg?.url; if (au) alpha = await cached(path.join(dir, 'alpha_' + path.basename(au)), au);
  const list = await polyhavenList(cache), meta = list[id] ?? {};
  return { file: gl, alpha, license: 'CC0-1.0', authors: Object.keys(meta.authors ?? {}).join(', ') || 'Poly Haven', url: `https://polyhaven.com/a/${id}`, title: meta.name ?? id };
}
async function downloadCodepawl(ds, id, cache, tier = 'web') {
  const rows = await codepawlMeta(ds, cache);
  const r = rows.find((x) => x.id === id); if (!r) throw new Error(`codepawl/${ds}: no item "${id}"`);
  if (!licenseOk(r.license)) throw new Error(`codepawl/${ds}/${id}: licence "${r.license}" is not CC0 / CC-BY / CC-BY-SA`);
  const rel = r.files?.[tier] ?? r.files?.web ?? r.file_name;
  const file = await cached(path.join(cache, 'codepawl', ds, rel), `https://huggingface.co/datasets/codepawl/${ds}/resolve/main/${rel}`);
  return { file, alpha: null, license: r.license, authors: r.authors ?? '', url: `https://huggingface.co/datasets/codepawl/${ds}/tree/main/${path.dirname(rel)}`, title: r.title ?? id, sourceUrl: r.source_url };
}

// ---------------------------------------------------------------- optimise
const trisOf = (doc) => doc.getRoot().listMeshes().reduce((s, m) => s + m.listPrimitives().reduce((t, p) => t + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0), 0);

/** Bake each mesh node's world transform (skin bind pose ignored: meshes are taken in their node pose) into its vertices. */
function bakeStatic(doc, a) {
  const root = doc.getRoot(), scene = root.getDefaultScene() ?? root.listScenes()[0];
  const drop = (a.drop ?? []).map((s) => new RegExp(s, 'i')), keep = (a.keep ?? []).map((s) => new RegExp(s, 'i'));
  const baked = [];
  const visit = (node, parentM) => {
    const m = mul(parentM, node.getMatrix());
    const mesh = node.getMesh();
    const nm = node.getName();
    if (mesh && !(drop.some((r) => r.test(nm))) && (!keep.length || keep.some((r) => r.test(nm)))) baked.push({ node, mesh, m });
    for (const c of node.listChildren()) visit(c, m);
  };
  for (const n of scene.listChildren()) visit(n, ident());
  // detach everything, re-add baked meshes as plain nodes at the origin with transformed vertices
  for (const n of scene.listChildren()) n.dispose();
  for (const s of root.listSkins()) s.dispose();
  if (!a.keepAnim) for (const an of root.listAnimations()) an.dispose();
  for (const { node, mesh, m } of baked) {
    const nm = doc.createMesh(node.getName() || mesh.getName());
    for (const p of mesh.listPrimitives()) {
      const q = doc.createPrimitive().setMaterial(p.getMaterial()).setMode(p.getMode());
      for (const sem of p.listSemantics()) {
        if (/^(JOINTS|WEIGHTS)_/.test(sem)) continue;
        const src = p.getAttribute(sem), acc = src.clone();
        if (sem === 'POSITION') transformAcc(acc, m, false);
        else if (sem === 'NORMAL' || sem === 'TANGENT') transformAcc(acc, m, true);
        q.setAttribute(sem, acc);
      }
      if (p.getIndices()) q.setIndices(p.getIndices().clone());
      nm.addPrimitive(q);
    }
    scene.addChild(doc.createNode(node.getName() || mesh.getName()).setMesh(nm));
  }
}
const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; }
function transformAcc(acc, m, dir) {
  const n = acc.getCount(), size = acc.getElementSize(), e = [], o = [];
  // quantized / normalized sources (CodePawl web tier: KHR_mesh_quantization): decode to float first, otherwise
  // setElement would re-normalize the transformed values and squash the model into [-1, 1]
  if (acc.getComponentType() !== 5126) { const arr = new Float32Array(n * size); for (let k = 0; k < n; k++) { acc.getElement(k, e); arr.set(e, k * size); } acc.setArray(arr).setNormalized(false); }
  // normal matrix = inverse transpose of the upper 3x3
  let N = m;
  if (dir) {
    const a = m[0], b = m[1], c = m[2], d = m[4], ee = m[5], f = m[6], g = m[8], h = m[9], i = m[10];
    const A = ee * i - f * h, B = f * g - d * i, C = d * h - ee * g, det = a * A + b * B + c * C || 1;
    const inv = [A / det, (c * h - b * i) / det, (b * f - c * ee) / det, B / det, (a * i - c * g) / det, (c * d - a * f) / det, C / det, (b * g - a * h) / det, (a * ee - b * d) / det];
    // inverse-transpose applied below
    N = inv;
  }
  for (let k = 0; k < n; k++) {
    acc.getElement(k, e);
    let x = e[0], y = e[1], z = e[2];
    if (!dir) o[0] = m[0] * x + m[4] * y + m[8] * z + m[12], o[1] = m[1] * x + m[5] * y + m[9] * z + m[13], o[2] = m[2] * x + m[6] * y + m[10] * z + m[14];
    else { // N holds inverse (column-major 3x3 as [c0r0,c0r1,c0r2, c1r0,...]); inverse-transpose * v = rows of inverse
      o[0] = N[0] * x + N[1] * y + N[2] * z; o[1] = N[3] * x + N[4] * y + N[5] * z; o[2] = N[6] * x + N[7] * y + N[8] * z;
      const L = Math.hypot(o[0], o[1], o[2]) || 1; o[0] /= L; o[1] /= L; o[2] /= L;
    }
    const out = e.slice(); out[0] = o[0]; out[1] = o[1]; out[2] = o[2];
    acc.setElement(k, out);
  }
  // baked attributes must be float
  if (acc.getComponentType() !== 5126) { const arr = new Float32Array(n * size); for (let k = 0; k < n; k++) { acc.getElement(k, e); arr.set(e, k * size); } acc.setArray(arr).setNormalized(false); }
}

async function optimize(src, a, dst) {
  let doc = await io.read(src.file), root = doc.getRoot();
  bakeStatic(doc, a);
  await doc.transform(F.dedup(), F.prune({ keepAttributes: false }), F.flatten(), F.join(), F.weld());
  const before = trisOf(doc);
  const budget = a.tris ?? 12000;
  if (before > budget) await doc.transform(F.simplify({ simplifier: MeshoptSimplifier, ratio: budget / before, error: a.error ?? 0.01, lockBorder: false }));
  let after = trisOf(doc);
  if (a.blenderDecimate && after > budget * 1.05) { // meshoptimizer keeps UV / normal seams, so textured scans can stop early; Blender's collapse decimate goes further
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'oa-'));
    const plain = path.join(tmp, 'in.glb'), dec = path.join(tmp, 'out.glb');
    for (const e of root.listExtensionsUsed()) if (/meshopt|quantization/.test(e.extensionName)) e.dispose();
    await io.write(plain, doc);
    execFileSync(process.env.BLENDER ?? 'blender', ['-b', '-P', path.join(ROOT, 'scripts/open-assets/blender-decimate.py'), '--', plain, dec, String(budget / after)], { stdio: 'ignore' });
    doc = await io.read(dec); root = doc.getRoot(); after = trisOf(doc);
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  if (a.lod1) { // add a "lod1" node (same layout as flora_tex plants)
    const scene = root.getDefaultScene() ?? root.listScenes()[0];
    for (const n of scene.listChildren().filter((n) => n.getMesh())) {
      n.setName(n.getName() === 'lod1' ? n.getName() : 'lod0');
      const m1 = doc.createMesh('lod1');
      for (const p of n.getMesh().listPrimitives()) {
        const q = p.clone(); for (const s of q.listSemantics()) q.setAttribute(s, p.getAttribute(s).clone()); if (p.getIndices()) q.setIndices(p.getIndices().clone());
        for (const prim of [q]) await F.simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: a.lod1, error: 0.06, lockBorder: false });
        m1.addPrimitive(q);
      }
      scene.addChild(doc.createNode('lod1').setMesh(m1));
    }
  }
  for (const m of root.listMaterials()) {
    if (a.normal === false) m.setNormalTexture(null);
    if (a.mr === false) { m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
    if (src.alpha && m.getBaseColorTexture() && m.getAlphaMode() === 'OPAQUE') { // leaf cards with a separate alpha map
      const t = m.getBaseColorTexture(), rgb = await sharp(Buffer.from(t.getImage())).removeAlpha().toBuffer();
      const meta = await sharp(rgb).metadata(), al = await sharp(src.alpha).resize(meta.width, meta.height).greyscale().toBuffer();
      t.setImage(await sharp(rgb).joinChannel(al).png().toBuffer()).setMimeType('image/png');
      m.setAlphaMode('MASK').setAlphaCutoff(0.5);
    }
    for (const ext of m.listExtensions()) if (/^KHR_materials_(ior|specular|transmission|volume|clearcoat)$/.test(ext.extensionName)) ext.dispose();
  }
  const tex = a.tex ?? 512;
  await doc.transform(F.dedup(), F.prune(), F.textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [tex, tex], quality: a.quality ?? 82 }), F.meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  await io.write(dst, doc);
  return { trisBefore: Math.round(before), trisAfter: Math.round(after), bytes: fs.statSync(dst).size };
}

async function runAsset(a, cache, dry) {
  const src = a.source === 'polyhaven' ? await downloadPolyhaven(a.id, cache, a.res ?? '1k') : await downloadCodepawl(a.source.replace(/^codepawl\//, ''), a.id, cache, a.tier ?? 'web');
  if (!licenseOk(src.license)) throw new Error(`${a.name}: licence ${src.license} not allowed`);
  const dst = path.resolve(ROOT, a.out ?? 'public/assets/props', `${a.name}.glb`);
  if (dry) { console.log('would write', dst, src.license); return null; }
  const r = await optimize(src, a, dst);
  const kb = +(r.bytes / 1024).toFixed(0);
  console.log(`${path.relative(ROOT, dst)}  ${kb} KB  ${r.trisBefore} -> ${r.trisAfter} tris  ${src.license}  ${src.authors}`);
  if (kb > (a.maxKB ?? 450)) console.warn(`  WARNING ${a.name} is over ${a.maxKB ?? 450} KB — lower "tris"/"tex" or drop normal/mr maps`);
  return { name: a.name, file: path.relative(ROOT, dst), kb, ...r, source: a.source, id: a.id, title: src.title, license: src.license, authors: src.authors, url: src.url, sourceUrl: src.sourceUrl };
}

// ---------------------------------------------------------------- CLI
const argv = process.argv.slice(2);
const flag = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const cache = flag('--cache', process.env.OPEN_ASSETS_CACHE ?? path.join(ROOT, '.cache-open-assets'));
const cmd = argv[0];
if (cmd === 'search') {
  await search(argv[1], argv[2] ?? '.', { cache, license: flag('--license') });
} else if (cmd === 'batch') {
  const man = JSON.parse(fs.readFileSync(argv[1], 'utf8'));
  const only = flag('--only')?.split(',');
  const results = [];
  for (const a of man.assets) { if (only && !only.includes(a.name)) continue; const r = await runAsset({ out: man.out, ...a }, man.cache ?? cache, argv.includes('--dry')); if (r) results.push(r); }
  if (results.length) {
    const mf = path.resolve(ROOT, man.out ?? 'public/assets/props', `${man.batch ?? 'batch'}.manifest.json`);
    const prev = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : [];
    const merged = man.assets.map((a) => results.find((r) => r.name === a.name) ?? prev.find((r) => r.name === a.name)).filter(Boolean);
    fs.writeFileSync(mf, JSON.stringify(merged, null, 2)); console.log('manifest', path.relative(ROOT, mf));
  }
} else if (cmd === 'one') {
  const out = flag('--out'); if (!out) throw new Error('--out required');
  const a = { source: argv[1], id: argv[2], name: path.basename(out, '.glb'), out: path.dirname(out), tris: +flag('--tris', 12000), tex: +flag('--tex', 512) };
  await runAsset(a, cache, false);
} else {
  console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter((l) => l.startsWith('//')).slice(0, 30).map((l) => l.slice(3)).join('\n'));
}
