#!/usr/bin/env node
// t194: tidy a raw TRELLIS GLB before trellis2-optimize.mjs: drop floating specks, smooth the normals, brighten the baked colour.
//   node scripts/trellis-clean.mjs RAW.glb OUT.glb [--gamma 0.6] [--sat 1.15] [--keep 0.01] [--crease 60]
// --keep: loose parts with less than this share of the triangles are removed. Tools resolve from $GLTF_TOOLS (see trellis2-optimize.mjs).
import path from 'node:path'; import { createRequire } from 'node:module';
const req = createRequire(path.join(process.env.GLTF_TOOLS ?? process.cwd(), 'package.json'));
const { NodeIO } = req('@gltf-transform/core'), { ALL_EXTENSIONS } = req('@gltf-transform/extensions'), sharp = req('sharp');
const a = process.argv.slice(2), [src, dst] = a, opt = (k, d) => { const i = a.indexOf('--' + k); return i > 0 ? +a[i + 1] : d; };
const G = opt('gamma', 0.6), SAT = opt('sat', 1.15), KEEP = opt('keep', 0.01), CREASE = Math.cos(opt('crease', 60) * Math.PI / 180);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src); let dropped = 0;
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  const pos = p.getAttribute('POSITION').getArray(), n = pos.length / 3, idx = p.getIndices().getArray(), T = idx.length / 3;
  // vertices at the same place (UV seams) count as one
  const key = new Map(), rep = new Uint32Array(n); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(pos[i * 3 + c] * 1e5)).join(); if (!key.has(k)) key.set(k, i); rep[i] = key.get(k); }
  const up = Uint32Array.from({ length: n }, (_, i) => i), find = (x) => { while (up[x] !== x) x = up[x] = up[up[x]]; return x; };
  for (let t = 0; t < T; t++) { const [x, y, z] = [0, 1, 2].map((c) => find(rep[idx[t * 3 + c]])); up[y] = x; up[find(z)] = x; }
  const size = new Map(); for (let t = 0; t < T; t++) { const r = find(rep[idx[t * 3]]); size.set(r, (size.get(r) ?? 0) + 1); }
  const keep = []; for (let t = 0; t < T; t++) if (size.get(find(rep[idx[t * 3]])) >= T * KEEP) keep.push(idx[t * 3], idx[t * 3 + 1], idx[t * 3 + 2]); dropped += T - keep.length / 3;
  // smooth normals: area-weighted over neighbouring faces within the crease angle of the vertex's own faces
  const fn = [], at = new Map(), V = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], own = new Float32Array(n * 3);
  for (let t = 0; t < keep.length; t += 3) { const [A, B, C] = [V(keep[t]), V(keep[t + 1]), V(keep[t + 2])], u = B.map((v, i) => v - A[i]), w = C.map((v, i) => v - A[i]), f = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; fn.push(f);
    for (let c = 0; c < 3; c++) { const i = keep[t + c], r = rep[i]; if (!at.has(r)) at.set(r, []); at.get(r).push(t / 3); for (let k = 0; k < 3; k++) own[i * 3 + k] += f[k]; } }
  const nor = new Float32Array(n * 3), len = (v) => Math.hypot(...v) || 1;
  for (let i = 0; i < n; i++) { const o = [own[i * 3], own[i * 3 + 1], own[i * 3 + 2]], lo = len(o), s = [0, 0, 0]; for (const t of at.get(rep[i]) ?? []) { const f = fn[t]; if ((f[0] * o[0] + f[1] * o[1] + f[2] * o[2]) / (len(f) * lo) >= CREASE) for (let k = 0; k < 3; k++) s[k] += f[k]; } const l = len(s); for (let k = 0; k < 3; k++) nor[i * 3 + k] = s[k] / l || (k === 1 ? 1 : 0); }
  p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(doc.getRoot().listBuffers()[0]));
  p.setAttribute('NORMAL', doc.createAccessor().setType('VEC3').setArray(nor).setBuffer(doc.getRoot().listBuffers()[0]));
}
for (const m of doc.getRoot().listMaterials()) { m.setMetallicFactor(0).setRoughnessFactor(0.8).setDoubleSided(true); const t = m.getBaseColorTexture(); if (!t) continue;
  const { data, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let i = 0; i < data.length; i += 3) { const c = [0, 1, 2].map((k) => (data[i + k] / 255) ** G), l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, Math.round((l + (c[k] - l) * SAT) * 255))); }
  t.setImage(await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } }).png().toBuffer()).setMimeType('image/png'); }
await io.write(dst, doc); console.log(JSON.stringify({ dst, droppedTris: dropped }));
