#!/usr/bin/env node
// t272: the black dragon's hide, made from the colour TRELLIS painted: scales go near black with bronze edges, membranes stay blood red, and the
// painted relief becomes a normal map and a roughness map (scales shine, membranes don't).
//   node scripts/dragon-skin.mjs CLEAN.glb OUT.glb   (CLEAN = after trellis-clean.mjs; then trellis2-optimize.mjs)
import path from 'node:path'; import { createRequire } from 'node:module';
const req = createRequire(path.join(process.env.GLTF_TOOLS ?? process.cwd(), 'package.json'));
const { NodeIO } = req('@gltf-transform/core'), { ALL_EXTENSIONS } = req('@gltf-transform/extensions'), sharp = req('sharp');
const [src, dst] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(src), ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
for (const m of doc.getRoot().listMaterials()) {
  const t = m.getBaseColorTexture(); if (!t) continue; const { data: d, info } = await sharp(Buffer.from(t.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height, N = W * H;
  // which texels lie on the body (not the wings): its belly is bronze, not red
  const body = new Uint8Array(N); for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    const P = p.getAttribute('POSITION').getArray(), U = p.getAttribute('TEXCOORD_0').getArray(), I = p.getIndices().getArray();
    for (let t = 0; t < I.length; t += 3) { const q = [I[t], I[t + 1], I[t + 2]]; if (Math.max(...q.map((i) => Math.abs(P[i * 3]))) > 0.115) continue; const u = q.map((i) => U[i * 2] * W), v = q.map((i) => U[i * 2 + 1] * H);
      const x0 = Math.max(0, Math.floor(Math.min(...u)) - 1), x1 = Math.min(W - 1, Math.ceil(Math.max(...u)) + 1), y0 = Math.max(0, Math.floor(Math.min(...v)) - 1), y1 = Math.min(H - 1, Math.ceil(Math.max(...v)) + 1); if ((x1 - x0) * (y1 - y0) > 1e5) continue;
      const D = (v[1] - v[2]) * (u[0] - u[2]) + (u[2] - u[1]) * (v[0] - v[2]); if (!D) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const a = ((v[1] - v[2]) * (x - u[2]) + (u[2] - u[1]) * (y - v[2])) / D, b = ((v[2] - v[0]) * (x - u[2]) + (u[0] - u[2]) * (y - v[2])) / D; if (a > -0.1 && b > -0.1 && a + b < 1.1) body[y * W + x] = 1; } } }
  const lum = Buffer.alloc(N); for (let i = 0; i < N; i++) lum[i] = Math.round(0.35 * d[i * 3] + 0.5 * d[i * 3 + 1] + 0.15 * d[i * 3 + 2]);
  const blur = (s) => sharp(lum, { raw: { width: W, height: H, channels: 1 } }).blur(s).extractChannel(0).raw().toBuffer(), soft = await blur(1.1), wide = await blur(14);
  const col = Buffer.alloc(N * 3), orm = Buffer.alloc(N * 3), nor = Buffer.alloc(N * 3), h = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const r = d[i * 3] / 255, g = d[i * 3 + 1] / 255, b = d[i * 3 + 2] / 255, mx = Math.max(r, g, b), q = mx > 0.02 ? ss(0.26, 0.5, (r - Math.max(g, b)) / mx) * ss(0.02, 0.12, r - Math.max(g, b)) : 0;
    const e = (soft[i] - wide[i]) / 255, l = lum[i] / 255, edge = ss(0.02, 0.16, e), base = 0.085 + 0.26 * l * l + 0.08 * l, c = [base * 1.05 + edge * 0.46, base * 0.95 + edge * 0.27, base + edge * 0.12], w = body[i] ? [0.17 + l * 0.75, 0.10 + l * 0.44, 0.055 + l * 0.22] : [Math.min(0.66, 0.17 + r * 0.74), 0.012 + g * 0.14, 0.014 + b * 0.12];
    for (let k = 0; k < 3; k++) col[i * 3 + k] = Math.round(255 * Math.max(0, Math.min(1, c[k] * (1 - q) + w[k] * q)) ); h[i] = (soft[i] / 255) * (1 - 0.6 * q);
    orm[i * 3] = 255; orm[i * 3 + 1] = Math.round(255 * (q * 0.72 + (1 - q) * (0.56 - 0.2 * edge))); orm[i * 3 + 2] = Math.round(255 * (1 - q) * 0.32 * edge);
  }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = (h[y * W + Math.min(W - 1, x + 1)] - h[y * W + Math.max(0, x - 1)]) * -5, b = (h[Math.min(H - 1, y + 1) * W + x] - h[Math.max(0, y - 1) * W + x]) * 5, n = Math.hypot(a, b, 1); nor[i * 3] = 127.5 + 127.5 * a / n; nor[i * 3 + 1] = 127.5 + 127.5 * b / n; nor[i * 3 + 2] = 127.5 + 127.5 / n; }
  const png = (q) => sharp(q, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer(), tex = async (n, q) => doc.createTexture(n).setImage(await png(q)).setMimeType('image/png');
  t.setImage(await png(col)).setMimeType('image/png'); m.setNormalTexture(await tex('normal', nor)).setMetallicRoughnessTexture(await tex('orm', orm)).setMetallicFactor(1).setRoughnessFactor(1).setDoubleSided(true);
}
await io.write(dst, doc);
