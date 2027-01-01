// t80: El Morro (Castillo San Felipe del Morro, San Juan) as a real 3D fortress in first person.
// The walls are NOT a third-party model: they are extruded from the same public-domain data the map already uses —
// the USGS 3DEP 1 m lidar (sharpened so wall faces are ~vertical, parapets + gun embrasures cut every ~5.5 m) on a 0.5 m
// grid, with the NOAA 2017 aerial (CC0) on the decks / lawns and weathered ochre plaster (Poly Haven CC0 + procedural
// mould streaks) on the wall faces. Built by art_src/tools/morro_fort3d.py -> public/assets/maps/morro/fort3d.dat.
// Look references (HABS PR-48 drawings/photos, Wikimedia ground photos): garitas (round domed sentry boxes on corbels at the
// bastion salients), the yellow Plaza de Armas with white arches, the grey/black lighthouse, the three flags over the plaza.
import * as THREE from 'three';
import { msGlsl } from './mapsynth';
import { NT_GLSL, antiTile } from './antiTile';
import { groundTier, PAVING_GLSL } from './groundDetail';
import { groundScatter } from './groundScatter';
import { cliffWeights, displace, rocks } from './relief';
import { ASHLAR_GLSL, MASONRY_GLSL, wallLight } from './masonry';
import { assetUrl } from '../assetUrl';

/** Fort window on the 4416 x 2976 morro map (game px of sample (0,0), px per sample). Mirrors morro_fort3d.py. */
export const FORT = { x0: 1682, y0: 642, step: 4, cols: 540, rows: 500, off: -5 };
/** t99: a fine first-person heightfield window (El Morro's FORT, Isla de Cabras' CABRAS). */
export type FineWin = { x0: number; y0: number; step: number; cols: number; rows: number; off: number };
/** t99 fortMesh options: `ext` = the extra Isla de Cabras floor classes (3 sand .. 7 brick); `skipBelow` = drop chunks lying wholly under this height (open sea). */
export interface FortMeshOpts { win?: FineWin; ext?: boolean; skipBelow?: number; quadBelow?: number; /** t212: heights to draw, when they differ from the ones you walk on (behind the rebuilt walls) */ heights?: Float32Array; /** t249: broken cliffs / instanced rocks (0 none, 1 few, 2 many) */ displace?: boolean; rocks?: 0 | 1 | 2 }
export interface FortGrid { h: Float32Array; cls: Uint8Array }
/** Plaza de Armas outline (game px) — the long sunken court with the well, traced on the aerial. */
export const PLAZA: [number, number][] = [[2477, 1305], [2520, 1300], [2560, 1420], [2655, 1560], [2560, 1915], [2477, 1905]];
/** Garitas: the 4 garrisonable ones (map envs) + three more at real bastion salients seen on the aerial / HABS site plan. */
export const EXTRA_GARITAS: [number, number][] = [[2292, 2428], [3655, 1700], [2700, 1150]];
export { LIGHTHOUSE } from '../data/daytime';
import { LIGHTHOUSE } from '../data/daytime';
export const FLAGS: [number, number, string][] = [[2425, 1360, 'us'], [2425, 1420, 'pr'], [2425, 1480, 'burgundy']];

const FORT_WIN: FineWin = FORT;
let gridP: Promise<FortGrid> | null = null;
export function loadFort(): Promise<FortGrid> {
  return (gridP ??= fetch(assetUrl('assets/maps/morro/fort3d.dat')).then((r) => { if (!r.ok) throw new Error('fort3d ' + r.status); return r.arrayBuffer(); }).then(async (raw) => {
    const b = new Uint8Array(raw), gz = b[0] === 0x1f && b[1] === 0x8b; // gzip (unless a server already decoded it)
    const buf = gz ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : raw;
    const n = FORT.cols * FORT.rows, q = new Uint16Array(buf, 0, n), h = new Float32Array(n);
    for (let i = 0; i < n; i++) h[i] = q[i] / 100 + FORT.off;
    return { h, cls: new Uint8Array(buf, n * 2, n) };
  }));
}
/** Fine (0.5 m) height at map px, or null outside the fort window. */
export function fortH(f: FortGrid, x: number, y: number): number | null {
  const fx = (x - FORT.x0) / FORT.step, fy = (y - FORT.y0) / FORT.step;
  if (fx < 0 || fy < 0 || fx > FORT.cols - 1.001 || fy > FORT.rows - 1.001) return null;
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, c = FORT.cols, h = f.h;
  return (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
}
/** Highest fine height within r px (garita / flag seating on the parapet). */
function maxNear(f: FortGrid, x: number, y: number, r: number) {
  let best = -99, bx = x, by = y;
  for (let dy = -r; dy <= r; dy += 2) for (let dx = -r; dx <= r; dx += 2) { const h = fortH(f, x + dx, y + dy); if (h != null && h > best) { best = h; bx = x + dx; by = y + dy; } }
  return { h: best, x: bx, y: by };
}

// ---------------------------------------------------------------- textures (procedural, original)
function canvas(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, repeat = true) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
/** Weathering overlay tile (R = mould streak darkness, G = exposed-stone mask, B = mottling), tiled 6 m x 6 m on the walls. */
export function grimeTex() {
  return canvas(256, 256, (c) => {
    const img = c.createImageData(256, 256), d = img.data; let s = 9;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const cols = Array.from({ length: 256 }, () => 0); // vertical streak strength per column
    for (let k = 0; k < 46; k++) { const x = Math.floor(rnd() * 256), w = 1 + Math.floor(rnd() * 7), a = 0.25 + rnd() * 0.75; for (let i = -w; i <= w; i++) cols[(x + i + 256) % 256] = Math.max(cols[(x + i + 256) % 256], a * (1 - Math.abs(i) / (w + 1))); }
    const blobs = Array.from({ length: 22 }, () => [rnd() * 256, rnd() * 256, 10 + rnd() * 34]);
    for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
      const p = (y * 256 + x) * 4, fade = 0.55 + 0.45 * Math.sin((y / 256) * Math.PI * 2 + cols[x] * 3);
      let st = 0; for (const [bx, by, br] of blobs) { const dx = Math.min(Math.abs(x - bx), 256 - Math.abs(x - bx)), dy = Math.min(Math.abs(y - by), 256 - Math.abs(y - by)); st = Math.max(st, 1 - Math.hypot(dx, dy * 1.4) / br); }
      d[p] = Math.min(255, cols[x] * fade * 255); d[p + 1] = Math.min(255, Math.max(0, st * 2 - 0.35) * 255); d[p + 2] = 128 + (rnd() - 0.5) * 60; d[p + 3] = 255;
    }
    c.putImageData(img, 0, 0);
  });
}
/** One arcade bay of the Plaza de Armas (yellow plaster, white pilasters + archivolt, dark vaulted doorway). 4.5 m x 7 m. */
function arcadeTex() {
  return canvas(256, 400, (c) => {
    c.fillStyle = '#e2ad3e'; c.fillRect(0, 0, 256, 400);
    const g = c.createLinearGradient(0, 0, 0, 400); g.addColorStop(0, 'rgba(255,240,200,0.12)'); g.addColorStop(1, 'rgba(80,50,10,0.18)'); c.fillStyle = g; c.fillRect(0, 0, 256, 400);
    c.fillStyle = '#f4efe2'; c.fillRect(0, 18, 256, 16); c.fillRect(0, 0, 256, 6); // cornice + string course
    c.fillRect(0, 34, 26, 366); c.fillRect(230, 34, 26, 366);                     // pilasters
    c.fillRect(0, 384, 256, 16);                                                  // plinth
    const ax = 128, top = 150, w = 78;
    c.beginPath(); c.moveTo(ax - w - 14, 400); c.lineTo(ax - w - 14, top); c.arc(ax, top, w + 14, Math.PI, 0); c.lineTo(ax + w + 14, 400); c.closePath(); c.fill(); // white archivolt
    const dg = c.createLinearGradient(0, top - w, 0, 400); dg.addColorStop(0, '#1d1814'); dg.addColorStop(0.5, '#2c241d'); dg.addColorStop(1, '#3a3027');
    c.fillStyle = dg; c.beginPath(); c.moveTo(ax - w, 400); c.lineTo(ax - w, top); c.arc(ax, top, w, Math.PI, 0); c.lineTo(ax + w, 400); c.closePath(); c.fill();
    c.fillStyle = 'rgba(240,235,220,0.18)'; c.beginPath(); c.arc(ax, top + 40, w * 0.8, Math.PI, 0); c.fill(); // whitewashed vault glimpsed inside
    c.fillStyle = '#5a3a22'; c.fillRect(ax - 34, 250, 68, 134); c.fillStyle = '#3d2716'; for (let i = 0; i < 5; i++) c.fillRect(ax - 32 + i * 14, 252, 3, 130); // wooden door
  });
}
function flagTex(kind: string) {
  return canvas(192, 120, (c) => {
    if (kind === 'pr') {
      for (let i = 0; i < 5; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#e8262f'; c.fillRect(0, i * 24, 192, 24); }
      c.fillStyle = '#2a64b4'; c.beginPath(); c.moveTo(0, 0); c.lineTo(104, 60); c.lineTo(0, 120); c.closePath(); c.fill();
      c.fillStyle = '#fff'; star(c, 34, 60, 16);
    } else if (kind === 'us') {
      for (let i = 0; i < 13; i++) { c.fillStyle = i % 2 ? '#ffffff' : '#c8242f'; c.fillRect(0, (i * 120) / 13, 192, 120 / 13 + 1); }
      c.fillStyle = '#25336e'; c.fillRect(0, 0, 80, 65); c.fillStyle = '#fff'; for (let y = 0; y < 5; y++) for (let x = 0; x < 6; x++) c.fillRect(6 + x * 12 + (y % 2) * 6, 6 + y * 12, 3, 3);
    } else { // Cross of Burgundy (the Spanish garrison flag flown at El Morro)
      c.fillStyle = '#f6f2e6'; c.fillRect(0, 0, 192, 120); c.strokeStyle = '#c0242c'; c.lineWidth = 16; c.lineCap = 'round';
      c.beginPath(); c.moveTo(30, 12); c.lineTo(162, 108); c.moveTo(162, 12); c.lineTo(30, 108); c.stroke();
    }
  }, false);
}
function star(c: CanvasRenderingContext2D, x: number, y: number, r: number) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? r * 0.42 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); c.fill();
}

// ---------------------------------------------------------------- fort mesh
/**
 * The fort heightfield mesh. `ground` = the aerial photo already used for the lidar terrain (same UVs: map px / map size).
 * `step` = samples per vertex (1 = 0.5 m, 2 = 1 m). Wall faces get ochre plaster + mould streaks; decks/lawns keep the photo.
 */
export function fortMesh(f: FortGrid, ground: THREE.Texture, S: number, mapW: number, mapH: number, step: number, base: THREE.MeshLambertMaterial, fl?: Uint8Array, o: FortMeshOpts = {}): THREE.Group {
  const FORT = o.win ?? FORT_WIN, hts = o.heights ?? f.h;
  const cols = Math.floor((FORT.cols - 1) / step) + 1, rows = Math.floor((FORT.rows - 1) / step) + 1;
  const pos = new Float32Array(cols * rows * 3), uv = new Float32Array(cols * rows * 2), cls = new Float32Array(cols * rows), flo = new Float32Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = Math.min(FORT.cols - 1, c * step), j = Math.min(FORT.rows - 1, r * step), k = r * cols + c, s = j * FORT.cols + i;
    const px = FORT.x0 + i * FORT.step, py = FORT.y0 + j * FORT.step;
    // window border sinks 1.5 m (a skirt under the lidar terrain that surrounds it -> no cracks at the seam)
    const edge = r === 0 || c === 0 || r === rows - 1 || c === cols - 1;
    pos[k * 3] = px * S; pos[k * 3 + 1] = hts[s] - (edge ? 1.5 : 0); pos[k * 3 + 2] = py * S;
    uv[k * 2] = px / mapW; uv[k * 2 + 1] = 1 - py / mapH; cls[k] = f.cls[s]; flo[k] = fl ? fl[s] : 0;
  }
  // t134: packed-earth mask (floor class 1) blurred over ~1 m, thresholded in the shader -> smooth path / plaza outlines
  // instead of the 1 m stair-steps of the class grid
  // t134 / t172: soft per-class masks (box blur ~1 m, 2 passes, on the full grid, sampled per vertex). Interpolating the class
  // NUMBER between vertices passes through the classes in between (0 -> 5 drew sand / riprap / deck bands along a road edge)
  // and steps at the vertex grid; a blurred 0/1 mask per class, thresholded in the shader, gives a smooth, frayed border.
  const mask = (want: number) => { const out = new Float32Array(cols * rows); if (!fl) return out;
    const C = FORT.cols, R = FORT.rows, m = new Float32Array(C * R), t = new Float32Array(C * R), rad = 2;
    for (let k = 0; k < C * R; k++) m[k] = fl[k] === want ? 1 : 0;
    for (let pass = 0; pass < 2; pass++) {
      for (let r = 0; r < R; r++) { let acc = 0; for (let c = -rad; c <= rad; c++) acc += m[r * C + Math.max(0, Math.min(C - 1, c))];
        for (let c = 0; c < C; c++) { t[r * C + c] = acc / (2 * rad + 1); acc += m[r * C + Math.min(C - 1, c + rad + 1)] - m[r * C + Math.max(0, c - rad)]; } }
      for (let c = 0; c < C; c++) { let acc = 0; for (let r = -rad; r <= rad; r++) acc += t[Math.max(0, Math.min(R - 1, r)) * C + c];
        for (let r = 0; r < R; r++) { m[r * C + c] = acc / (2 * rad + 1); acc += t[Math.min(R - 1, r + rad + 1) * C + c] - t[Math.max(0, r - rad) * C + c]; } }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out[r * cols + c] = m[Math.min(R - 1, r * step) * C + Math.min(C - 1, c * step)];
    return out; };
  if (!o.ext && fl) { const dm = mask(2); for (let k = 0; k < flo.length; k++) flo[k] = dm[k]; } // t200: aFl = soft gun-deck mask (was the raw class: brick with 1 m stair-steps)
  const ea = mask(1); // packed earth (El Morro plaza / court / garita walks)
  // Isla de Cabras: 2 deck, 3 sand, 4 riprap, 5 asphalt -> aM1; 6 worn stone, 7 brick -> aM2.xy
  const xm = o.ext ? [2, 3, 4, 5, 6, 7].map(mask) : null;
  // t130: 3x3 median on the masonry heights — removes lidar speckle (the 'craggy cliff' look) but keeps wall edges and tops sharp
  { const y0 = new Float32Array(cols * rows); for (let k = 0; k < cols * rows; k++) y0[k] = pos[k * 3 + 1];
    const w = new Float32Array(9);
    for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) {
      const k = r * cols + c; if (cls[k] < 0.5) continue;
      let n = 0; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) w[n++] = y0[(r + dr) * cols + c + dc];
      w.sort(); pos[k * 3 + 1] = w[4];
    } }
  // t130: depth below the local wall top (max within ~3 m) and local relief -> the shader draws the cordon + parapet on tall walls
  const top = new Float32Array(cols * rows), low = new Float32Array(cols * rows), cell = FORT.step * step * S, rad = Math.max(1, Math.round(3 / cell));
  { const t1 = new Float32Array(cols * rows), l1 = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let mx = -1e9, mn = 1e9; for (let d = -rad; d <= rad; d++) { const cc = Math.max(0, Math.min(cols - 1, c + d)), y = pos[(r * cols + cc) * 3 + 1]; if (y > mx) mx = y; if (y < mn) mn = y; } t1[r * cols + c] = mx; l1[r * cols + c] = mn; }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let mx = -1e9, mn = 1e9; for (let d = -rad; d <= rad; d++) { const rr = Math.max(0, Math.min(rows - 1, r + d)), q = rr * cols + c; if (t1[q] > mx) mx = t1[q]; if (l1[q] < mn) mn = l1[q]; } const k = r * cols + c; top[k] = mx - pos[k * 3 + 1]; low[k] = mx - mn; } }
  // smooth normals over the whole grid (central differences), so chunk seams light identically
  const nrm = new Float32Array(cols * rows * 3), d = FORT.step * step * S;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const H = (cc: number, rr: number) => pos[(Math.max(0, Math.min(rows - 1, rr)) * cols + Math.max(0, Math.min(cols - 1, cc))) * 3 + 1];
    const nx = (H(c - 1, r) - H(c + 1, r)) / (2 * d), nz = (H(c, r - 1) - H(c, r + 1)) / (2 * d), L = Math.hypot(nx, 1, nz), k = (r * cols + c) * 3;
    nrm[k] = nx / L; nrm[k + 1] = 1 / L; nrm[k + 2] = nz / L;
  }
  // Estimate sky occlusion at two distances on the lidar grid before splitting
  // chunks. A packed vertex colour keeps both maps within mobile sampler limits.
  const shade = new Uint8Array(rows * cols);
  const far = Math.max(2, Math.round(4 / d));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const i = r*cols+c, y = pos[i*3+1];
    let cover = 0;
    if (r >= far && c >= far && r < rows-far && c < cols-far) {
      for (const offset of [1,-1,cols,-cols]) {
        const a = (pos[(i+offset)*3+1]-y)/d;
        const b = (pos[(i+far*offset)*3+1]-y)/(d*far);
        cover += Math.min(1,Math.max(0,a-.22,b-.22));
      }
    }
    shade[i] = 255 - Math.min(91,Math.round(cover*42));
  }
  const near = shadeMasks(FORT, f.h, f.cls, fl, S), gn = groundTier() ? groundNormals(pos, cls, nrm, cols, rows, d) : null;   // t213
  const wild = (k: number) => cls[k] < 0.5 && (fl ? fl[Math.min(FORT.rows - 1, ((k / cols) | 0) * step) * FORT.cols + Math.min(FORT.cols - 1, (k % cols) * step)] : 0) === 0, rip = (k: number) => !!o.ext && !!fl && fl[Math.min(FORT.rows - 1, ((k / cols) | 0) * step) * FORT.cols + Math.min(FORT.cols - 1, (k % cols) * step)] === 4;
  const cw = o.displace ? cliffWeights(pos, (k) => wild(k) || rip(k), cols, rows, d) : null; let moved = 0;   // t249
  const mat = fortMaterial(base, ground, !!o.ext);
  mat.vertexColors = true;
  // 64-vertex chunks: frustum culling (camera AND the tight sun-shadow box) skips most of the fort every frame
  const CH = 64, grp = new THREE.Group(); grp.name = 'fort3d'; let tris = 0;
  for (let r0 = 0; r0 < rows - 1; r0 += CH - 1) for (let c0 = 0; c0 < cols - 1; c0 += CH - 1) {
    const rN = Math.min(CH, rows - r0), cN = Math.min(CH, cols - c0);
    if (o.skipBelow != null) { let hi = -1e9; for (let r = 0; r < rN; r++) for (let c = 0; c < cN; c++) hi = Math.max(hi, pos[((r0 + r) * cols + c0 + c) * 3 + 1]); if (hi < o.skipBelow) continue; }
    const colors = new Uint8Array(rN*cN*3);
    const P = new Float32Array(rN * cN * 3), N = new Float32Array(rN * cN * 3), U = new Float32Array(rN * cN * 2), C = new Float32Array(rN * cN), F = new Float32Array(rN * cN), TP = new Float32Array(rN * cN * 2), GN = gn ? new Int8Array(rN * cN * 4) : null, EA = new Float32Array(rN * cN), M1 = xm ? new Float32Array(rN * cN * 4) : null, M2 = xm ? new Float32Array(rN * cN * 2) : null;
    for (let r = 0; r < rN; r++) for (let c = 0; c < cN; c++) {
      const src = (r0 + r) * cols + (c0 + c), dst = r * cN + c;
      { const q = Math.min(FORT.rows - 1, (r0 + r) * step) * FORT.cols + Math.min(FORT.cols - 1, (c0 + c) * step); colors[dst * 3] = shade[src]; colors[dst * 3 + 1] = near.foot[q]; colors[dst * 3 + 2] = near.rim[q]; }   // t213: r = sky occlusion (what colours the ground), g = close to a wall's foot, b = the rim of a drop
      if (gn && GN) GN.set(gn.subarray(src * 4, src * 4 + 4), dst * 4);
      P.set(pos.subarray(src * 3, src * 3 + 3), dst * 3); N.set(nrm.subarray(src * 3, src * 3 + 3), dst * 3); U.set(uv.subarray(src * 2, src * 2 + 2), dst * 2); C[dst] = cls[src]; F[dst] = flo[src]; TP[dst * 2] = top[src]; TP[dst * 2 + 1] = low[src]; EA[dst] = ea[src];
      if (xm && M1 && M2) { for (let q = 0; q < 4; q++) M1[dst * 4 + q] = xm[q][src]; M2[dst * 2] = xm[4][src]; M2[dst * 2 + 1] = xm[5][src]; }
    }
    const idx = new Uint16Array((rN - 1) * (cN - 1) * 6); let n = 0;
    for (let r = 0; r < rN - 1; r++) for (let c = 0; c < cN - 1; c++) {
      const a = r * cN + c, b = a + 1, e = a + cN, g = e + 1;
      // t99: deep sea-floor quads (all 4 corners under quadBelow) are dropped — the dark sea bed plane shows through the water
      if (o.quadBelow != null && Math.max(P[a * 3 + 1], P[b * 3 + 1], P[e * 3 + 1], P[g * 3 + 1]) < o.quadBelow) continue;
      // split each quad along the diagonal with the smaller height jump (keeps wall tops straight)
      if (Math.abs(P[a * 3 + 1] - P[g * 3 + 1]) <= Math.abs(P[b * 3 + 1] - P[e * 3 + 1])) idx.set([a, e, g, a, g, b], n); else idx.set([a, e, b, b, e, g], n);
      n += 6;
    }
    if (n === 0) continue;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('color', new THREE.BufferAttribute(colors,3,true));
    geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(U, 2)); geo.setAttribute('aCls', new THREE.BufferAttribute(C, 1)); geo.setAttribute('aFl', new THREE.BufferAttribute(F, 1)); geo.setAttribute('aTop', new THREE.BufferAttribute(TP, 2)); geo.setAttribute('aEa', new THREE.BufferAttribute(EA, 1));
    if (GN) geo.setAttribute('aGn', new THREE.BufferAttribute(GN, 4, true));
    if (M1 && M2) { geo.setAttribute('aM1', new THREE.BufferAttribute(M1, 4)); geo.setAttribute('aM2', new THREE.BufferAttribute(M2, 2)); }
    geo.setIndex(new THREE.BufferAttribute(n < idx.length ? idx.slice(0, n) : idx, 1));
    if (cw) { const w = new Float32Array(rN * cN); let any = false; for (let r = 0; r < rN; r++) for (let c = 0; c < cN; c++) if ((w[r * cN + c] = cw[(r0 + r) * cols + c0 + c]) > 0) any = true; if (any) { moved += displace(geo, w, step === 1 ? 0.42 : 0.95); n = geo.index!.count; } }
    geo.computeBoundingSphere(); geo.computeBoundingBox(); geo.userData.cols = cN; geo.userData.rows = rN; // t290: a grid, see groundLod.ts
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; m.castShadow = true; m.name = 'fort3d_chunk'; grp.add(m); tris += n / 3;
  }
  grp.userData.verts = cols * rows; grp.userData.tris = tris; grp.userData.chunks = grp.children.length;
  if (fl) grp.add(groundScatter(f.h, hts, f.cls, fl, FORT, S, 0.35, !!o.ext));   // t213: instanced, so neither the physics nor the line-of-sight list takes it in; 0.35 m = the sea on both maps
  if (o.rocks) { const rk = rocks(pos, wild, rip, cols, rows, d, 0.35, o.rocks > 1); grp.add(rk); grp.userData.rocks = (rk.userData.stats as { rocks: number }).rocks; }   // t249
  grp.userData.moved = moved;
  return grp;
}
/** t213: per grid cell, 0..255: how close the foot of a wall is (full at the wall, gone 2.5 m out) and whether the cell is the rim of a drop. Read
 *  from the heights you walk on: the drawn ones are sunk behind the rebuilt faces. */
function shadeMasks(W: FineWin, h: Float32Array, cls: Uint8Array, fl: Uint8Array | undefined, S: number) {
  const C = W.cols, R = W.rows, n = C * R, foot = new Uint8Array(n), rim = new Uint8Array(n), cell = W.step * S, t = new Float32Array(n), m = new Float32Array(n);
  const grow = (rad: number, sign: number) => { // separable local max of sign * h
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let M = -1e9; for (let d = Math.max(0, c - rad), e = Math.min(C - 1, c + rad); d <= e; d++) { const v = sign * h[r * C + d]; if (v > M) M = v; } t[r * C + c] = M; }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let M = -1e9; for (let d = Math.max(0, r - rad), e = Math.min(R - 1, r + rad); d <= e; d++) { const v = t[d * C + c]; if (v > M) M = v; } m[r * C + c] = M; } };
  for (const [metres, v] of [[2.5, 70], [1.6, 150], [0.8, 255]]) { grow(Math.max(1, Math.round(metres / cell)), 1); for (let k = 0; k < n; k++) if (m[k] - h[k] > 1.1 + metres * 0.5) foot[k] = v; }
  grow(1, -1); for (let k = 0; k < n; k++) if (h[k] + m[k] > 0.9 && (cls[k] >= 1 || fl?.[k] === 2)) rim[k] = 255;
  grow(Math.max(1, Math.round(1 / cell)), 1); for (let k = 0; k < n; k++) if (m[k] - h[k] > 0.45) rim[k] = 0;   // the head of the drop, not the slope below it
  return { foot, rim };
}
/** t213: two directions per vertex, packed to bytes (xz of each). First the ground's: level ground stays level right up to a wall or a drop (the
 *  smooth normals tilt there, which shaded every wall foot and deck edge in saw teeth). Then the wall's: averaged over ~1.5 m, so the grid's
 *  half-metre steps no longer flute the diagonal walls. */
function groundNormals(pos: Float32Array, cls: Float32Array, nrm: Float32Array, cols: number, rows: number, d: number) {
  const out = new Int8Array(cols * rows * 4), Y = (c: number, r: number) => pos[(Math.max(0, Math.min(rows - 1, r)) * cols + Math.max(0, Math.min(cols - 1, c))) * 3 + 1];
  const least = (a: number, b: number) => (Math.abs(a) < 0.45 && Math.abs(b) < 0.45 ? (a + b) / 2 : Math.abs(a) < Math.abs(b) ? a : b), rad = Math.max(1, Math.round(1.4 / d));
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const k = r * cols + c, y = Y(c, r), gx = least((Y(c - 1, r) - y) / d, (y - Y(c + 1, r)) / d), gz = least((Y(c, r - 1) - y) / d, (y - Y(c, r + 1)) / d), L = Math.hypot(gx, 1, gz);
    let wx = nrm[k * 3], wz = nrm[k * 3 + 2];
    if (cls[k] >= 0.3 || nrm[k * 3 + 1] < 0.85) { let sx = 0, sz = 0;
      for (let q = -rad; q <= rad; q++) for (let p = -rad; p <= rad; p++) { const rr = r + q, cc = c + p; if (rr < 0 || cc < 0 || rr >= rows || cc >= cols) continue; const j = (rr * cols + cc) * 3; sx += nrm[j]; sz += nrm[j + 2]; }
      if (Math.hypot(sx, sz) > 0.3) { wx = sx; wz = sz; } }
    const w = Math.hypot(wx, wz) || 1; out[k * 4] = (gx / L) * 127; out[k * 4 + 1] = (gz / L) * 127; out[k * 4 + 2] = (wx / w) * 127; out[k * 4 + 3] = (wz / w) * 127;
  }
  return out;
}
/** Lidar-terrain detail material + the t80 wall-face shader (triplanar ochre plaster, exposed rubble stone, mould streaks, courses). */
function fortMaterial(mat: THREE.MeshLambertMaterial, ground: THREE.Texture, ext = false) {
  mat.map = ground;
  // t130: Poly Haven CC0 scans — coral_fort_wall_02 (coral-stone rubble masonry, like El Morro's) and yellow_plaster (the ochre lime wash)
  const L = new THREE.TextureLoader(), pl = L.load(assetUrl('assets/tex/mr_ochre.webp')), pr = L.load(assetUrl('assets/tex/mr_coral.webp'));
  // t93: floors — Poly Haven CC0 red laterite soil (plazas / lower court / garita walks) and dirty concrete (pale gun decks)
  const te = L.load(assetUrl('assets/tex/mr_earth.webp')), td = L.load(assetUrl('assets/tex/mr_deck.webp'));
  for (const t of [pl, pr, te, td]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; }
  const grime = grimeTex(); grime.colorSpace = THREE.NoColorSpace;
  const prev = mat.onBeforeCompile.bind(mat), prevKey = mat.customProgramCacheKey.bind(mat);
  const tierOf = () => groundTier(mat.userData.land);   // t213: 0 on low: nothing below marked `rich` is compiled in
  mat.onBeforeCompile = (sh, r) => {
    prev(sh, r); const rich = tierOf() > 0;
    if (ext) { sh.uniforms.t_br = { value: extTex('mr_brick') }; sh.uniforms.t_as = { value: extTex('concrete') }; }
    else sh.uniforms.t_bk = { value: extTex('mr_brick') }; // t130: El Morro gun decks are worn red brick (reference photos) // t108: sand / rock / cobble re-use detailGround's t_sand / t_rock / t_cobble (same textures) -> 15 samplers, under the 16 most GPUs allow
    sh.uniforms.t_pl = { value: pl }; if (!rich) sh.uniforms.t_st = { value: pr }; sh.uniforms.t_gr = { value: grime }; sh.uniforms.t_ea = { value: te }; sh.uniforms.t_dk = { value: td };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCls; attribute float aFl; attribute vec2 aTop; attribute float aEa; varying float vCls; varying float vFl; varying vec2 vTop; varying float vEa;' + (rich ? ' attribute vec4 aGn; varying vec4 vGn;' : '') + (ext ? '\nattribute vec4 aM1; attribute vec2 aM2; varying vec4 vM1; varying vec2 vM2;' : ''))
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCls = aCls; vFl = aFl; vTop = aTop; vEa = aEa;' + (rich ? ' vGn = aGn;' : '') + (ext ? ' vM1 = aM1; vM2 = aM2;' : ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n#define vFN vGN\nfloat fortWall = 0.0; varying float vCls; varying float vFl; varying vec2 vTop; varying float vEa;' + (rich ? `\n#ifndef GRICH\n#define GRICH ${tierOf()}\n#endif\nvarying vec4 vGn; vec3 gdN = vec3(0.0, 1.0, 0.0); float gdDk = 0.0, gdEw = 0.0;` : '') + (ext ? ' varying vec4 vM1; varying vec2 vM2;' : '') + ' uniform sampler2D t_pl;' + (rich ? '' : ' uniform sampler2D t_st;') + ' uniform sampler2D t_gr; uniform sampler2D t_ea; uniform sampler2D t_dk;' + (ext ? '' : ' uniform sampler2D t_bk;') + '\n' + (ext ? 'uniform sampler2D t_br; uniform sampler2D t_as;\n' : '') + NT_GLSL + (mat.userData.ms ? msGlsl(rich) : '') + (rich ? ASHLAR_GLSL + MASONRY_GLSL : WALL_GLSL))
      .replace('//#gdet_fn', rich ? PAVING_GLSL : '')
      .replace('//#gdet_lawn', `  lawnK = dryLawn(diffuseColor.rgb) * smoothstep(0.72, 0.9, vGNy) * (1.0 - smoothstep(0.4, 0.6, vEa))${ext ? ' * (1.0 - smoothstep(0.3, 0.6, vM1.y + vM1.z + vM1.w + vM2.x + vM2.y))' : ''} * (1.0 - smoothstep(0.44, 0.56, ${ext ? 'vM1.x' : 'vFl'}));${rich ? richMasks(ext) : ''}`)
      .replace('//#gdet_end', rich ? richFort(ext) : `{
  // t80: wall faces of the fort -> weathered ochre plaster / rubble stone with black mould streaks (El Morro ground photos)
  vec3 nW = normalize(vFN); float nY = vFN.y;${ext ? `
  nW = normalize(cross(dFdx(vGW), dFdy(vGW))); nW *= sign(nW.y + 1e-4); nY = nW.y;   // t99: faceted normal -> crisp wall/floor split on the 0.5 m steps` : ''}
  float wall = smoothstep(0.9, 0.62, nY) * smoothstep(0.2, 0.8, vCls); // t130: smoothed normals make battered walls read shallow -> any steep-ish masonry is stone (no brown aerial bleed)
  if (wall > 0.001) {
    vec3 n = nW; vec2 w = abs(n.xz) + 0.001; w /= (w.x + w.y);
    vec3 c = wallCol(vec2(vGW.z, vGW.y)) * w.x; vec2 wsl = ntWS * w.x;
    c += wallCol(vec2(vGW.x, vGW.y)) * w.y; wsl += ntWS * w.y;
    c *= 0.8 + 0.2 * smoothstep(-2.0, 6.0, vGW.y);           // damp, darker foot of the wall
    // t130: HABS elevations — sloped scarp, a rounded cordon ~2 m below the top, the parapet above (tall walls only)
    float tall = smoothstep(4.5, 7.0, vTop.y), dTop = vTop.x;
    float cord = smoothstep(1.72, 1.82, dTop) * smoothstep(2.25, 2.15, dTop), sh = clamp((dTop - 1.8) / 0.42, 0.0, 1.0);
    c = mix(c, c * mix(1.3, 0.6, sh) * vec3(1.03, 1.0, 0.95), cord * tall);
    c *= 1.0 - 0.38 * smoothstep(2.2, 2.28, dTop) * smoothstep(2.75, 2.35, dTop) * tall;   // shadow under the roll
    c *= mix(1.0, 1.08, smoothstep(1.7, 0.4, dTop) * tall);                                 // parapet a little paler (newer render)
    diffuseColor.rgb = mix(diffuseColor.rgb, c, wall); ntDH = mix(ntDH, wsl, wall);   // masonry relief
    fortWall = wall;
  }
  // t134: steep faces NOT classed as masonry (dry-moat sides, the shore under the sea bastions) were the aerial photo smeared
  // down a cliff (green 'grass walls', vertical wood-grain stripes). El Morro's moat is faced in masonry on both sides and the
  // sea fronts rise off grey eolianite rock: triplanar natural rock near the waterline, rubble masonry above it.
  float cliff = smoothstep(0.78, 0.5, nY) * (1.0 - smoothstep(0.2, 0.8, vCls)) * (1.0 - wall);
  if (cliff > 0.001) {
    vec3 n = nW; vec2 w = abs(n.xz) + 0.001; w /= (w.x + w.y);
    vec3 m = wallCol(vec2(vGW.z, vGW.y)) * w.x; vec2 msl = ntWS * w.x;
    m += wallCol(vec2(vGW.x, vGW.y)) * w.y; msl += ntWS * w.y;
    vec3 rk = ntTri(t_rock, vGW, n, 2.4, NT_ORGANIC);   // anti-tiling triplanar (antiTile.ts)
    float rl = dot(rk, vec3(0.2126, 0.7152, 0.0722)) / 0.13, bgc = texture2D(t_gr, vec2(vGW.x + vGW.z, vGW.y) / 19.0).b;
    vec3 rock = vec3(0.34, 0.32, 0.28) * clamp(rl, 0.35, 1.9) * (0.8 + 0.35 * bgc) * ntMacro(vGW.xz + vGW.y);
    rock *= mix(0.55, 1.0, smoothstep(0.3, 2.2, vGW.y));                          // wet, dark tide band
    float mas = smoothstep(2.5, 5.5, vGW.y + (bgc - 0.5) * 3.0);
    vec3 c = mix(rock, m * 0.9, mas) * (0.8 + 0.2 * smoothstep(-2.0, 6.0, vGW.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, c, cliff); ntDH = mix(ntDH, mix(ntTS * 1.4, msl, mas), cliff);
    fortWall = max(fortWall, cliff * max(mas, smoothstep(0.02, 0.3, -vCls)));
  }
  // t93: floors (flat faces only). 1 = reddish packed earth / aggregate (Plaza de Armas, lower court, garita walks),
  // 2 = pale worn lime-concrete gun deck (terreplein); the aerial keeps the large-scale stains on the decks.
  float flt93 = smoothstep(0.72, 0.9, nY);
  float bg93 = texture2D(t_gr, vGW.xz / 23.0 + 0.11).b;
  float ew93 = smoothstep(0.4, 0.6, vEa + (texture2D(t_gr, vGW.xz / 1.7 + 0.2).g - 0.3) * 0.14); // t134: smooth, slightly frayed edge
  float dk93 = ${ext ? 'smoothstep(0.46, 0.54, vM1.x + (texture2D(t_gr, vGW.xz / 1.7 + 0.2).g - 0.3) * 0.06)' : 'smoothstep(0.44, 0.56, vFl + (texture2D(t_gr, vGW.xz / 1.7 + 0.2).g - 0.3) * 0.1)'};   // t172: deck weight
  if (dk93 < 0.5 && flt93 > 0.0) {
    if (wall < 0.5) {
      // t130: the 2017 aerial was flown right after Hurricane Maria (dead, brown grass): green the lawns back up.
      // Only dull yellow-brown pixels change (dry grass); bright sand / pale stone / dark rock keep their colour.
      vec3 a = diffuseColor.rgb; float l = dot(a, vec3(0.2126, 0.7152, 0.0722));
      float dry = dryLawn(a);
      vec3 green = lawnGreen(l) * (0.9 + 0.25 * bg93);
      diffuseColor.rgb = mix(a, green, dry * flt93 * 0.75 * (1.0 - ew93)${ext ? ' * (1.0 - smoothstep(0.3, 0.6, vM1.y + vM1.z + vM1.w + vM2.x + vM2.y))' : ''});   // t172: Cabras floors keep their own colour
    }
    if (ew93 > 0.0) {
      vec3 tx = ntTex(t_ea, vGW.xz / 2.7, NT_ORGANIC).rgb; vec2 esl = ntSlope(t_ea); float tl = dot(tx, vec3(0.2126, 0.7152, 0.0722)) / 0.0655;
      vec3 e = vec3(0.46, 0.22, 0.13) * mix(vec3(1.0), clamp(tx / vec3(0.1306, 0.0499, 0.0279), 0.3, 3.0), 0.25) * mix(1.0, clamp(tl, 0.2, 2.5), 0.75) * (0.82 + 0.36 * bg93);
      e = mix(e, e * vec3(1.12, 1.02, 0.9), smoothstep(0.55, 0.8, texture2D(t_gr, vGW.xz / 9.0).b));  // paler trodden patches
      diffuseColor.rgb = mix(diffuseColor.rgb, e, flt93 * 0.94 * ew93); ntDH = mix(ntDH, esl, flt93 * ew93);
    }
  }
  if (dk93 > 0.0 && flt93 > 0.0) {
    vec3 a = diffuseColor.rgb; float al = dot(a, vec3(0.2126, 0.7152, 0.0722));
    vec3 d = ntTex(t_dk, vGW.xz / 3.6, NT_ORGANIC).rgb * vec3(1.0, 0.95, 0.86) * clamp(0.62 + al * 1.6, 0.55, 1.2) * (0.88 + 0.2 * bg93); vec2 dsl = ntSlope(t_dk);${ext ? '' : `
    // t130: worn red brick paving with grey lime-concrete patches (Commons: 'Second Level East View', 'Top Level South View')
    vec3 bk = texture2D(t_bk, vGW.xz / 1.7).rgb; bk = mix(vec3(dot(bk, vec3(0.2126, 0.7152, 0.0722))), bk, 0.55) * vec3(0.86, 0.72, 0.66) * clamp(0.7 + al * 1.3, 0.6, 1.2) * (0.85 + 0.25 * bg93);
    d = mix(bk, d, smoothstep(0.5, 0.72, texture2D(t_gr, vGW.xz / 13.0 + 0.6).b));`}
    diffuseColor.rgb = mix(a, d * ntMacro(vGW.xz), flt93 * 0.82 * dk93); ntDH = mix(ntDH, dsl, flt93 * dk93);
  }${ext ? EXT_GLSL : ''}
}`);
    // t212: walls in the shade get about as much sky as everything lit by the photo sky does (this material only knows the hemisphere light: they were almost black)
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + wallLight('fortWall'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '\n#ifdef USE_COLOR\ndiffuseColor.rgb *= vColor.r;\n#endif');   // t213: r only, g and b are masks
    if (rich) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize((viewMatrix * vec4(gdN, 0.0)).xyz);');
    if (!sh.fragmentShader.includes('t80: wall faces')) console.warn('fort shader: //#gdet_end anchor missing, fort floors / walls fall back to plain ground'); // t172
  };
  mat.customProgramCacheKey = () => prevKey() + '|fort93nth' + (ext ? 'x172' : '') + 'g' + tierOf();
  mat.needsUpdate = true;
  return mat;
}
/** t213: where the fort's floor classes lie, worked out before the ground is built up (the lawn / earth layer skips what they cover). */
const richMasks = (ext: boolean) => `
  { vec2 q = vGW.xz; float fr = ntN(q * 2.7 + 3.3) * 0.6 + ntN(q * 9.0) * 0.4 - 0.5;
    gdFoot = vColor.g; gdDamp = smoothstep(0.45, 1.05, vColor.g + (ntN(q / 1.3) - 0.5) * 0.8) * 0.75;
    gdEw = smoothstep(0.46, 0.54, vEa + fr * 0.3); gdDk = smoothstep(0.47, 0.53, ${ext ? 'vM1.x' : 'vFl'} + fr * 0.22) * smoothstep(0.80, 0.90, sqrt(max(1.0 - dot(vGn.xy, vGn.xy), 0.0))) * (1.0 - gdEw);
    gdSkip = max(gdEw, gdDk);${ext ? `
    // the verge of asphalt, worn stone and brick: earth and turf run right up to them (the photo's soft grey rim was left bare)
    float pv = vM1.w + vM2.x + vM2.y; gdEdge = smoothstep(0.0, 0.06, pv) * (1.0 - smoothstep(0.6, 0.75, pv));` : ''} }`;
/** t213: the fort / Cabras floors and walls for medium and high. Same layers as the plain version below it (t80: wall faces, t134 cliffs, t93 floors),
 *  but every split between wall and floor follows the real facet, walls are one masonry skin, floors are built-up earth and brick paving. */
const richFort = (ext: boolean) => `{
  vec3 wx = dFdx(vGW), wy = dFdy(vGW), nW = normalize(cross(wx, wy)); nW *= sign(dot(nW, vFN) + 1e-4); float nY = nW.y;   // (by the vertex normal: t249 cliffs overhang, and rock seen from below is not a floor)
 
  vec2 wd = vGn.zw / max(length(vGn.zw), 1e-3); gdN = normalize(vec3(vGn.x, sqrt(max(1.0 - dot(vGn.xy, vGn.xy), 0.01)), vGn.y));
  float up = max(vTop.y - vTop.x, 0.0), wall = max(smoothstep(0.78, 0.62, nY), smoothstep(0.7, 1.2, min(up, vTop.x)) * smoothstep(0.86, 0.72, vFN.y)) * smoothstep(0.2, 0.8, vCls),   // (a stray level facet half-way up a wall is still wall)
    sy = clamp(nY, 0.06, 0.8); vec3 wN = normalize(vec3(wd.x, sy / sqrt(1.0 - sy * sy), wd.y));
  // the cliff below, worked out here so that the masonry is in the program once
  float cliff = smoothstep(0.78, 0.5, max(nY, vFN.y)) * (1.0 - smoothstep(0.2, 0.8, vCls)) * (1.0 - wall), bgc = 0.0, mas = 0.0; vec3 wc = vec3(0.0); vec2 wsl = vec2(0.0); float wro = 0.85;
  if (cliff > 0.001) { bgc = ntN(vec2(vGW.x + vGW.z, vGW.y) / 2.3); mas = smoothstep(2.5, 5.5, vGW.y + (bgc - 0.5) * 3.0) * (1.0 - smoothstep(0.02, 0.3, -vCls)); }   // t249: displaced cliff (class below 0) is bare rock to the top
  if (wall > 0.001 || cliff * mas > 0.001) { wc = masonryAt(vGW, wx, wy, wd, up, vTop.x); wsl = ntWS; wro = msLR; }
  if (wall > 0.001) {   // t80: wall faces
    vec3 c = wc;
    float tall = smoothstep(4.5, 7.0, vTop.y), dTop = vTop.x;   // t130: the cordon and the parapet above it
    float cord = smoothstep(1.72, 1.82, dTop) * smoothstep(2.25, 2.15, dTop), sh = clamp((dTop - 1.8) / 0.42, 0.0, 1.0);
    c = mix(c, c * mix(1.3, 0.6, sh) * vec3(1.03, 1.0, 0.95), cord * tall); c *= 1.0 - 0.38 * smoothstep(2.2, 2.28, dTop) * smoothstep(2.75, 2.35, dTop) * tall;
    diffuseColor.rgb = mix(diffuseColor.rgb, c, wall); ntDH = mix(ntDH, wsl, wall); msRo = mix(msRo, wro, wall); fortWall = wall; gdN = mix(gdN, wN, wall);
  }
  if (cliff > 0.001) {   // t134: natural rock by the water, masonry above it
    vec3 rock = vec3(0.0); vec2 rs = vec2(0.0);
    if (mas < 0.99) { vec3 rk = ntTri(t_rock, vGW, normalize(vFN), 2.8, NT_UPRIGHT); rs = ntTS * 1.2; msRo = mix(msRo, msLR, cliff);
      rock = mix(vec3(0.34, 0.32, 0.28), vec3(0.40, 0.33, 0.24) * clamp(rk / max(ntLum(rk), 0.01) * vec3(0.85, 1.0, 1.6), 0.7, 1.3), 0.6) * clamp(ntLum(rk) / 0.13, 0.35, 1.9) * (0.7 + 0.5 * bgc) * ntMacro(vGW.xz + vGW.y) * mix(0.55, 1.0, smoothstep(0.3, 2.2, vGW.y)); rock = mix(rock, rock * vec3(1.62, 1.5, 1.3), smoothstep(0.02, 0.3, -vCls) * smoothstep(1.0, 4.0, vGW.y)); }
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(rock, wc, mas), cliff); ntDH = mix(ntDH, mix(rs, wsl, mas), cliff); fortWall = max(fortWall, cliff * mas); gdN = mix(gdN, mix(normalize(vFN), wN, mas), cliff);
  }
  // t93: floors (level facets only)
  float flt93 = smoothstep(0.70, 0.84, nY) * (1.0 - fortWall), al0 = ntLum(gdA), rim = vColor.b * step(0.2, vCls); vec2 fs = vec2(0.0);
  if (gdEw > 0.002 && flt93 > 0.0) {   // t93: packed reddish earth of the plaza, the lower court and the garita walks
    vec3 e = gdEarth(vGW.xz, vec3(0.30, 0.205, 0.135) * (0.8 + 0.8 * al0), gdDamp, gdFoot, fs) * vec3(1.10, 0.93, 0.80);
    diffuseColor.rgb = mix(diffuseColor.rgb, e, flt93 * gdEw); ntDH = mix(ntDH, fs, flt93 * gdEw);
  }
  if (gdDk > 0.002 && flt93 > 0.0) {   // t130: worn brick with lime concrete patches (Commons: 'Second Level East View', 'Top Level South View')
    vec3 e = gdPaving(vGW.xz, al0, gdFoot, fs) * ntMacro(vGW.xz);
    diffuseColor.rgb = mix(diffuseColor.rgb, e, flt93 * gdDk); ntDH = mix(ntDH, fs, flt93 * gdDk);
  }
  rim = smoothstep(0.42, 0.42 + 0.03 + gdPx, rim + (ntN(vGW.xz * 2.3) - 0.5) * 0.14) * flt93;
  if (rim > 0.002) {   // the stone kerb along every drop
    float u = dot(vGW.xz, vec2(wd.y, -wd.x)) / 0.84, h = ntH(vec2(floor(u), 3.0)), jt = smoothstep(0.02 + gdPx, 0.004, min(fract(u), 1.0 - fract(u)) * 0.84) * smoothstep(0.12, 0.03, gdPx);
    float g = ntLum(ntTexG(t_st, vGW.xz / 2.2, gdGx / 2.2, gdGy / 2.2, NT_ORGANIC).rgb) / 0.32;
    vec3 k = vec3(0.315, 0.285, 0.225) * (0.8 + 0.4 * h) * mix(1.0, clamp(g, 0.4, 1.8), 0.7) * (1.0 - 0.6 * jt) * (0.75 + 0.5 * ntN(vGW.xz * 1.3));
    diffuseColor.rgb = mix(diffuseColor.rgb, k, rim); ntDH = mix(ntDH, ntSlope(t_st), rim);
  }
  float dk93 = gdDk;
  gdAmb = flt93 * max(gdAmb * (1.0 - gdSkip), max(gdSkip, rim));${ext ? EXT_GLSL.replace('vec3 a = diffuseColor.rgb;', 'vec3 a = gdA;') + '\n  gdAmb = max(gdAmb, flt93 * clamp(vM1.y + vM1.z + vM1.w + vM2.x + vM2.y, 0.0, 1.0));' : ''}
}`;
const EXT_TEX = new Map<string, THREE.Texture>();
function extTex(n: string) { let t = EXT_TEX.get(n); if (!t) { t = new THREE.TextureLoader().load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; EXT_TEX.set(n, t); } return t; }
/** t99 Isla de Cabras floors (flat-ish faces; the aerial keeps the large-scale colour): 3 beach sand, 4 riprap / breakwater rock,
 *  5 park asphalt, 6 worn stone (El Canuelo's entrance + stair), 7 brick promenade. Detail = CC0 texture / its mean (hue from the photo). */
const EXT_GLSL = `
  {
    // t172: each class has its own blurred mask (vM1 = deck, sand, riprap, asphalt; vM2 = worn stone, brick), thresholded with a
    // slightly frayed edge and layered -> smooth borders, no bands of the classes 'between' two numbers
    float fx = smoothstep(0.55, 0.85, nY) * (1.0 - wall); vec2 q = vGW.xz;
    float fr = (texture2D(t_gr, q / 1.7 + 0.2).g - 0.3) * 0.14;
    vec3 a = diffuseColor.rgb; float al = dot(a, vec3(0.2126, 0.7152, 0.0722));
    float w3 = smoothstep(0.4, 0.6, vM1.y + fr), w4 = smoothstep(0.4, 0.6, vM1.z + fr), w5 = smoothstep(0.47, 0.53, vM1.w + fr * 0.4), w6 = smoothstep(0.46, 0.54, vM2.x + fr * 0.6), w7 = smoothstep(0.47, 0.53, vM2.y + fr * 0.4);   // paved: crisp kerb-like edge
    float w346 = max(w3, max(w4, w6 * (1.0 - wall)));
    if (w346 > 0.002) {   // sand, riprap or worn stone (mapsynth.ts): one lookup for whichever it is
      bool isS = w346 == w3, isR = !isS && w346 == w4; int l = isS ? t_sand : isR ? t_rock : t_cobble; vec2 u = q / (isS ? 2.4 : 1.9);
      vec3 t = ntTex(l, u, isS ? NT_ORGANIC : NT_STONES).rgb, so = t / msGain[l]; vec2 sd = ntSlope(l); float k = isS ? fx * 0.92 * w3 : isR ? 0.8 * smoothstep(0.15, 0.5, nY) * (1.0 - wall) * w4 : (1.0 - wall) * w6;
      vec3 c;
      if (isS) { t /= vec3(0.2268, 0.1742, 0.1096); c = mix(a * clamp(mix(vec3(dot(t, vec3(0.33))), t, 0.3), 0.55, 1.6) * vec3(1.04, 1.0, 0.94), so * clamp(0.5 + al, 0.6, 1.05), 0.5); }
      else if (isR) c = vec3(0.30, 0.29, 0.27) * clamp(ntLum(t) / 0.128, 0.35, 1.9) * (0.75 + al * 1.1);
      else c = vec3(0.36, 0.33, 0.28) * clamp(t / vec3(0.3016, 0.276, 0.2305), 0.4, 1.7);
      diffuseColor.rgb = mix(diffuseColor.rgb, c, k); ntDH = mix(ntDH, sd, k); msRo = mix(msRo, msLR, k); }
    if (w5 > 0.002) { vec3 t = ntTex(t_as, q / 3.0, NT_ORGANIC).rgb; float tl = dot(t, vec3(0.2126, 0.7152, 0.0722));
      float wn = texture2D(t_gr, q / 14.0 + 0.4).b, ag = ntH(floor(q * 90.0));   // t208: sun-bleached park asphalt: grey, trodden paler patches, light stone chips up close
      vec3 c = vec3(0.168, 0.164, 0.156) * (0.55 + tl * 1.7) * (0.8 + 0.45 * wn) * (0.85 + al * 0.8) * (1.0 + (ag - 0.45) * 0.55 * smoothstep(16.0, 5.0, ntDist));
      diffuseColor.rgb = mix(diffuseColor.rgb, c, fx * 0.92 * w5); }
    if (w7 > 0.002) { vec3 t = texture2D(t_br, q / 1.6).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, t * vec3(1.05, 0.95, 0.9) * (0.75 + al * 1.2), fx * 0.85 * w7); }
  }`;
const WALL_GLSL = ASHLAR_GLSL + `
vec2 ntWS = vec2(0.0);   // height slope of the last wallCol() (masonry relief)
vec3 wallCol(vec2 p) {
  // t130: the scanned textures carry the colour (was flat colours x texture brightness, which smeared into a cliff-like look)
  vec3 st = ntTex(t_st, p / 3.4, NT_UPRIGHT).rgb; ntWS = ntSlope(t_st) * 1.3;
  vec3 st2 = texture2D(t_st, p / 9.5 + 0.31).rgb, pl = ntTex(t_pl, p / 2.6, NT_UPRIGHT).rgb;
  vec4 gm = texture2D(t_gr, p / vec2(11.0, 16.0)); float big = texture2D(t_gr, p / 31.0 + 0.37).b;
  // reference photos: weathered grey-brown stone, darker and greyer than the scan, with buff / ochre patches
  vec3 sc = mix(mix(st, st2, 0.35), vec3(0.33, 0.30, 0.235), 0.42); float sl = dot(sc, vec3(0.2126, 0.7152, 0.0722));
  float buff = smoothstep(0.5, 0.78, big);                                                // occasional buff / ochre patches
  vec3 stone = mix(vec3(sl) * vec3(0.98, 0.97, 0.94), sc, 0.3 + 0.45 * buff) * (0.8 + 0.34 * big);   // grey weathered stone (reference photos)
  float pll = dot(pl, vec3(0.2126, 0.7152, 0.0722));
  vec3 ochre = mix(vec3(pll), pl, 0.35) * vec3(1.12, 1.07, 0.95) * (0.95 + big * 0.25);      // remains of the pale lime render (cream, reference photos)
  float plaster = smoothstep(0.86, 0.97, big * 0.75 + (1.0 - gm.g) * 0.3);                   // scattered patches only, mostly fallen off
  vec2 bl = ashlar(p, gm.g); stone *= bl.x * (1.0 - 0.5 * bl.y) * vec3(1.03, 0.985, 0.92);
  vec3 c = mix(stone, ochre, plaster * 0.85);
  return c * (1.0 - gm.r * 0.32) * 1.08 * ntMacro(p * vec2(1.0, 1.6));                    // anti-tiling macro breakup                                                    // soft rain / mould streaks (was 0.7: read as wood grain)
}`;

// ---------------------------------------------------------------- set pieces
/** A garita: round sentry box on a stepped corbel, domed top with a finial, three slit windows, door toward the rampart. */
let garitaStone: THREE.MeshStandardMaterial | null = null;
function stoneMat() {
  if (garitaStone) return garitaStone;
  const t = new THREE.TextureLoader().load(assetUrl('assets/tex/mr_coral.webp')); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(2, 1.2); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = new THREE.MeshStandardMaterial({ map: t, color: 0xc9c6bd, roughness: 0.93, metalness: 0 });
  m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGy = (modelMatrix * vec4(transformed, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGy;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= 1.0 - 0.28 * smoothstep(0.035, 0.0, abs(fract(vGy / 0.42) - 0.5) - 0.465);'); };
  m.customProgramCacheKey = () => 'garitaStone';
  return (garitaStone = antiTile(m, 'NT_UPRIGHT'));
}
export function garita(): THREE.Group {
  const g = new THREE.Group(), m = stoneMat(), dark = new THREE.MeshBasicMaterial({ color: 0x17130e }), trim = new THREE.MeshStandardMaterial({ color: 0xbdb8ad, roughness: 0.92 });
  const corbel = new THREE.LatheGeometry([new THREE.Vector2(0.05, -1.7), new THREE.Vector2(0.35, -1.55), new THREE.Vector2(0.62, -1.15), new THREE.Vector2(0.82, -0.6), new THREE.Vector2(0.98, -0.1), new THREE.Vector2(1.02, 0)], 18);
  const body = new THREE.CylinderGeometry(0.9, 0.95, 2.3, 18), ring = new THREE.CylinderGeometry(1.05, 1.05, 0.14, 18);
  const dome = new THREE.SphereGeometry(0.98, 18, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, sy = 1) => { const o = new THREE.Mesh(geo, mat); o.position.y = y; o.scale.y = sy; o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
  add(corbel, m, 0); add(ring, trim, 0.05); add(body, m, 1.2); add(ring, trim, 2.38); add(dome, m, 2.42, 0.8);
  add(new THREE.CylinderGeometry(0.06, 0.12, 0.45, 8), trim, 3.4); add(new THREE.SphereGeometry(0.11, 8, 6), trim, 3.66);
  for (const a of [-1.2, 0, 1.2]) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.06), dark); s.position.set(Math.sin(a) * 0.93, 1.6, Math.cos(a) * 0.93); s.rotation.y = a; g.add(s); }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.5), dark); door.position.set(0, 0.85, -0.955); door.rotation.y = Math.PI; g.add(door);
  g.userData.garita = true; return g;
}
/** El Morro's lighthouse (1908 tower), after the HABS PR-48-A north elevation (sheet 2 of 5) and ground photos (Wikimedia Commons):
 *  an octagonal slate-grey tower, white string course and arched window surrounds, a white corbelled cornice with a crenellated
 *  parapet and four small corner turrets with pointed caps; a black lantern (diagonal-lattice glass) under an onion dome + weathervane. */
export function lighthouse(): THREE.Group {
  const g = new THREE.Group();
  const slate = new THREE.MeshStandardMaterial({ color: 0x7f878c, roughness: 0.92 }), white = new THREE.MeshStandardMaterial({ color: 0xf0ece2, roughness: 0.85 });
  const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.45, metalness: 0.5 }), dark = new THREE.MeshBasicMaterial({ color: 0x14110d });
  const lat = canvas(128, 128, (c) => { c.fillStyle = '#f6e8b0'; c.fillRect(0, 0, 128, 128); c.strokeStyle = '#1b1d20'; c.lineWidth = 5; for (let k = -128; k < 256; k += 32) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 128, 128); c.stroke(); c.beginPath(); c.moveTo(k + 128, 0); c.lineTo(k, 128); c.stroke(); } }, true);
  lat.repeat.set(4, 1);
  const glass = new THREE.MeshStandardMaterial({ map: lat, emissive: 0xffd98a, emissiveMap: lat, emissiveIntensity: 0.55, roughness: 0.2 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const oct = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, 8, 1).rotateY(Math.PI / 8);
  const R = 2.9, H = 7.4;
  add(new THREE.CylinderGeometry(R, R * 1.08, H, 8, 1).rotateY(Math.PI / 8), slate, 0, H / 2, 0);   // body, a slight batter at the foot
  add(oct(R * 1.09, 0.28), white, 0, 2.6, 0);                                                         // string course
  for (let i = 0; i < 8; i++) {                                                                       // arched windows on alternate faces
    if (i % 2) continue;
    const a = (i / 8) * Math.PI * 2, n = R * Math.cos(Math.PI / 8) + 0.02, x = Math.sin(a) * n, z = Math.cos(a) * n;
    const sh = new THREE.Shape(); sh.moveTo(-0.38, 0); sh.lineTo(-0.38, 1.2); sh.absarc(0, 1.2, 0.38, Math.PI, 0, true); sh.lineTo(0.38, 0); sh.closePath();
    const win = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10), dark); win.position.set(x, 3.9, z); win.rotation.y = a; g.add(win);
    const fr = new THREE.Shape(); fr.moveTo(-0.56, -0.12); fr.lineTo(-0.56, 1.2); fr.absarc(0, 1.2, 0.56, Math.PI, 0, true); fr.lineTo(0.56, -0.12); fr.closePath(); fr.holes.push(sh);
    const surround = new THREE.Mesh(new THREE.ExtrudeGeometry(fr, { depth: 0.07, bevelEnabled: false, curveSegments: 10 }), white); surround.position.set(x, 3.9, z); surround.rotation.y = a; g.add(surround);
  }
  add(oct(R * 1.04, 0.3), white, 0, H - 0.45, 0);                                                     // frieze
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; add(new THREE.BoxGeometry(0.22, 0.28, 0.25), white, Math.sin(a) * R * 1.07, H - 0.12, Math.cos(a) * R * 1.07).rotation.y = a; } // corbels
  add(oct(R * 1.16, 0.32), white, 0, H + 0.16, 0);                                                    // cornice slab
  const wall = add(new THREE.CylinderGeometry(R * 1.12, R * 1.12, 0.5, 8, 1, true).rotateY(Math.PI / 8), white, 0, H + 0.57, 0); (wall.material as THREE.Material).side = THREE.DoubleSide;
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; add(new THREE.BoxGeometry(0.42, 0.32, 0.22), white, Math.sin(a) * R * 1.1, H + 0.98, Math.cos(a) * R * 1.1).rotation.y = a; } // merlons
  for (let i = 0; i < 4; i++) {                                                                       // corner turrets with pointed caps
    const a = (i / 4) * Math.PI * 2 + Math.PI / 8, x = Math.sin(a) * R * 1.13, z = Math.cos(a) * R * 1.13;
    add(new THREE.CylinderGeometry(0.34, 0.3, 1.0, 10), white, x, H + 0.82, z);
    add(new THREE.ConeGeometry(0.36, 0.7, 10), white, x, H + 1.67, z); add(new THREE.SphereGeometry(0.09, 8, 6), white, x, H + 2.06, z);
  }
  // lantern: black drum, gallery, lattice glass, onion dome, finial + weathervane
  add(oct(1.15, 1.5), black, 0, H + 1.05, 0);
  add(new THREE.CylinderGeometry(1.55, 1.55, 0.14, 16), black, 0, H + 1.85, 0);
  add(new THREE.CylinderGeometry(0.95, 0.95, 1.35, 8, 1).rotateY(Math.PI / 8), glass, 0, H + 2.6, 0);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + Math.PI / 8; add(new THREE.BoxGeometry(0.07, 1.35, 0.07), black, Math.sin(a) * 0.97, H + 2.6, Math.cos(a) * 0.97); }
  const onion = new THREE.LatheGeometry([[0, 0], [1.0, 0], [1.12, 0.25], [1.05, 0.55], [0.75, 0.95], [0.38, 1.25], [0.15, 1.5], [0.06, 1.7], [0, 1.75]].map(([x, y]) => new THREE.Vector2(x, y)), 16);
  add(onion, black, 0, H + 3.27, 0);
  add(new THREE.SphereGeometry(0.17, 10, 8), black, 0, H + 5.15, 0);
  add(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), black, 0, H + 5.65, 0);
  add(new THREE.BoxGeometry(0.7, 0.03, 0.03), black, 0, H + 5.85, 0); add(new THREE.BoxGeometry(0.03, 0.03, 0.7), black, 0, H + 5.85, 0);
  add(new THREE.BoxGeometry(0.5, 0.18, 0.02), black, 0.15, H + 6.05, 0);                              // vane
  g.userData.lighthouse = true; return g;
}
function flagpole(kind: string, t: number): THREE.Group {
  const g = new THREE.Group(), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 11, 8), new THREE.MeshStandardMaterial({ color: 0xdedbd3, roughness: 0.6, metalness: 0.3 }));
  pole.position.y = 5.5; pole.castShadow = true; g.add(pole);
  const geo = new THREE.PlaneGeometry(2.4, 1.5, 16, 4); geo.translate(1.2, 0, 0);
  const flag = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTex(kind), side: THREE.DoubleSide, roughness: 0.9 }));
  flag.position.y = 10.1; flag.userData.wave = t; g.add(flag); g.userData.flag = flag; return g;
}

export interface MorroSet { group: THREE.Group; garitas: number; arcades: number; update(dt: number): void }
/** A garita seat: salient tip (map px), outward unit dir, parapet top + the gun deck behind it (m). */
export interface GaritaSpot { x: number; y: number; ca: number; sa: number; top: number; deck: number }
/** t80 placement (salient tip, facing downhill/out) + t93 the gun-deck level behind it, for the walk-in approach. */
export function garitaSpots(f: FortGrid, envs: [number, number][]): GaritaSpot[] {
  const out: GaritaSpot[] = [];
  for (const [x, y] of [...envs, ...EXTRA_GARITAS]) {
    const top = maxNear(f, x, y, 90); if (top.h < -50) continue;
    // face outward = downhill from the salient; then walk out to the parapet edge (where the wall face drops away)
    let gx = 0, gy = 0; for (let a = 0; a < 24; a++) { const ca = Math.cos(a / 24 * Math.PI * 2), sa = Math.sin(a / 24 * Math.PI * 2), h = fortH(f, top.x + ca * 80, top.y + sa * 80); if (h != null) { gx -= ca * (h - top.h); gy -= sa * (h - top.h); } }
    const ang = Math.atan2(gy, gx), ca = Math.cos(ang), sa = Math.sin(ang);
    let ex = top.x, ey = top.y, deck = top.h;
    for (let d = 0; d < 120; d += 2) { const h = fortH(f, top.x + ca * d, top.y + sa * d); if (h == null || h < top.h - 2.5) break; ex = top.x + ca * d; ey = top.y + sa * d; deck = Math.max(deck - 0.05, h); }
    // gun deck behind the salient (median 5-9 m inward), never more than 2.2 m under the parapet top
    const hs: number[] = []; for (let d = 40; d <= 72; d += 4) { const h = fortH(f, ex - ca * d, ey - sa * d); if (h != null) hs.push(h); }
    hs.sort((p, q) => p - q); const inner = hs.length ? hs[hs.length >> 1] : deck;
    out.push({ x: ex + ca * 4, y: ey + sa * 4, ca, sa, top: deck, deck: Math.min(deck, Math.max(inner, deck - 2.2)) });
  }
  return out;
}
/** Garitas, lighthouse, plaza arcade facades and flags, all seated on the fine heights. envs = the map's garrisonable garitas.
 *  t93: with `t93` the garitas / arcades / plaza floor come from morro93 instead (weathered walk-in garitas, 3D arcade). */
export function morroSet(f: FortGrid, S: number, envs: [number, number][], t93 = false): MorroSet {
  const group = new THREE.Group(); group.name = 'morro_set';
  let garitas = 0;
  if (!t93) for (const sp of garitaSpots(f, envs)) {
    const o = garita();
    o.position.set(sp.x * S, sp.top + 0.1, sp.y * S);
    o.rotation.y = Math.atan2(sp.ca, sp.sa); group.add(o); garitas++;
  }
  // lighthouse on the upper level
  { const b = maxNear(f, LIGHTHOUSE[0], LIGHTHOUSE[1], 12), lh = lighthouse(); lh.position.set(LIGHTHOUSE[0] * S, b.h - 0.3, LIGHTHOUSE[1] * S); lh.rotation.y = 0.21; group.add(lh); }
  // Plaza de Armas: yellow arcade facades on the inside of every plaza wall, floor to the deck above
  const tex = arcadeTex(); let arcades = 0;
  if (!t93) {
  const cx = PLAZA.reduce((s, p) => s + p[0], 0) / PLAZA.length, cy = PLAZA.reduce((s, p) => s + p[1], 0) / PLAZA.length;
  const floor = fortH(f, cx, cy) ?? 0;
  for (let i = 0; i < PLAZA.length; i++) {
    const [ax, ay] = PLAZA[i], [bx, by] = PLAZA[(i + 1) % PLAZA.length];
    const len = Math.hypot(bx - ax, by - ay) * S; if (len < 3) continue;
    // deck height just outside this edge (median of a few probes)
    const nx = (by - ay), ny = -(bx - ax), nl = Math.hypot(nx, ny), ox = nx / nl, oy = ny / nl;
    const sgn = ((cx - ax) * ox + (cy - ay) * oy) > 0 ? -1 : 1; // outward normal
    const hs: number[] = []; for (let k = 1; k < 6; k++) { const t = k / 6, h = fortH(f, ax + (bx - ax) * t + ox * sgn * 40, ay + (by - ay) * t + oy * sgn * 40); if (h != null) hs.push(h); }
    hs.sort((p, q) => p - q); const deck = hs.length ? hs[hs.length >> 1] : floor + 6;
    const H = Math.max(4.5, Math.min(11, deck - floor + 0.4));
    const t = tex.clone(); t.needsUpdate = true; t.repeat.set(Math.max(1, Math.round(len / 4.5)), 1);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(len, H), new THREE.MeshStandardMaterial({ map: t, roughness: 0.92 }));
    const mx = (ax + bx) / 2 + ox * sgn * -5, my = (ay + by) / 2 + oy * sgn * -5; // 0.6 m in front of the lidar wall face
    pl.position.set(mx * S, floor - 0.2 + H / 2, my * S);
    pl.rotation.y = Math.atan2(-(ox * -sgn), -(oy * -sgn)) + Math.PI; // face into the plaza
    pl.receiveShadow = true; pl.userData.arcade = true; group.add(pl); arcades++;
  }
  // flat paved floor + the well in the middle
  { const shape = new THREE.Shape(PLAZA.map(([x, y]) => new THREE.Vector2(x * S, y * S))); const geo = new THREE.ShapeGeometry(shape).rotateX(Math.PI / 2);
    const fl = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: 0x9c8b72, roughness: 1, side: THREE.DoubleSide })); fl.position.y = floor + 0.05; fl.receiveShadow = true; fl.name = 'plaza_floor'; group.add(fl);
    const well = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.2, 0.9, 16), new THREE.MeshStandardMaterial({ color: 0xe6dccb, roughness: 0.9 })); well.position.set(2508 * S, floor + 0.45, 1645 * S); well.castShadow = true; group.add(well); }
  }
  const flags: THREE.Mesh[] = [];
  FLAGS.forEach(([x, y, k], i) => { const b = maxNear(f, x, y, 10), p = flagpole(k, i * 1.3); p.position.set(b.x * S, b.h, b.y * S); group.add(p); flags.push(p.userData.flag as THREE.Mesh); });
  let time = 0;
  const update = (dt: number) => {
    time += dt;
    for (const flag of flags) {
      const geo = flag.geometry, pos = geo.getAttribute('position'), uv = geo.getAttribute('uv');
      const phase = flag.userData.wave as number;
      for (let i = 0; i < pos.count; i++) {
        const u = uv.getX(i), v = uv.getY(i), wave = u * 6.1 - time * 4.4 + phase;
        const gust = .65 + .3 * Math.sin(time * 1.15 + phase * .24);
        pos.setY(i, (v - .5) * 1.5 - u * u * (.19 - .13 * gust) + .038 * u * Math.sin(wave));
        pos.setZ(i, u * gust * (.22 * Math.sin(wave + .7*v) + .06 * Math.sin(2*wave - v)));
      }
      pos.needsUpdate = true;
      geo.computeVertexNormals();
    }
  };
  return { group, garitas, arcades, update };
}
