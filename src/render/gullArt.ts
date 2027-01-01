// Pictures of a gull, drawn in code from the same little model as in first person (game/gullPose.ts): eight moments of a wing beat and one
// gliding, each heading eight ways, lit by the map's sun. Made one a frame in the first second; nothing is downloaded.
import { bend, gullMesh, plume, wingsAt, type GullWings } from '../game/gullPose';
import { LIFT, TIDE } from './tidebreakerArt';

/** BEATS moments of a beat, then gliding. */
export const BEATS = 8, POSES = BEATS + 1, DIRS = 8;
const TAU = Math.PI * 2, LX = -0.28, LY = -0.72, LZ = 0.63; // towards the map's sun (y down the picture) and its height, as for the tracks and craters
/** How much of a cell (1 = all of it) a metre is: a gull is 1.4 m from tip to tip. */
export const CELL_M = 1.62;
let mesh: ReturnType<typeof gullMesh> | null = null;
/** One picture of n x n px, heading `ang`. `flat` = straight from above, as its shadow lies. Exported for first person and the check. */
export function paintGull(n: number, pose: number, ang: number, flat = false): Uint8ClampedArray {
  const m = (mesh ??= gullMesh(true)), SS = 2, N = n * SS, k = N / CELL_M, ca = Math.cos(ang), sa = Math.sin(ang), w: GullWings = pose < BEATS ? wingsAt((pose / BEATS) * TAU, 1, { a1: 0, a2: 0, fold: 0 }) : wingsAt(0, 0, { a1: 0, a2: 0, fold: 0 }), V = m.side.length, X = new Float32Array(V), Y = new Float32Array(V), Z = new Float32Array(V), L = new Float32Array(V), sq = flat ? 1 : TIDE.squash, up = flat ? 0 : LIFT, hl = Math.hypot(LX, LY, LZ);
  const p: [number, number, number] = [0, 0, 0], q: [number, number, number] = [0, 0, 0];
  for (let i = 0; i < V; i++) { for (let a = 0; a < 3; a++) { p[a] = m.pos[i * 3 + a]; q[a] = m.nor[i * 3 + a]; } bend(p, q, m.side[i], w); const mx = p[0] * ca - p[2] * sa, my = p[0] * sa + p[2] * ca, nx = q[0] * ca - q[2] * sa, ny = q[0] * sa + q[2] * ca; X[i] = N / 2 + mx * k; Y[i] = N / 2 + (my * sq - p[1] * up) * k; Z[i] = p[1] + my * up; L[i] = 0.5 + 0.14 * q[1] + 0.52 * Math.max(0, (nx * LX + ny * LY + q[1] * LZ) / hl); }
  const col = new Float32Array(N * N * 3), z = new Float32Array(N * N).fill(-1e9);
  for (let t = 0; t < m.idx.length; t += 3) { const a = m.idx[t], b = m.idx[t + 1], c = m.idx[t + 2], D = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (Math.abs(D) < 1e-6) continue; const P = m.part[a];
    for (let y = Math.max(0, Math.floor(Math.min(Y[a], Y[b], Y[c]))), y1 = Math.min(N - 1, Math.ceil(Math.max(Y[a], Y[b], Y[c]))); y <= y1; y++) for (let x = Math.max(0, Math.floor(Math.min(X[a], X[b], X[c]))), x1 = Math.min(N - 1, Math.ceil(Math.max(X[a], X[b], X[c]))); x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5, wb = ((px - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (py - Y[a])) / D, wc = ((X[b] - X[a]) * (py - Y[a]) - (px - X[a]) * (Y[b] - Y[a])) / D, wa = 1 - wb - wc; if (wa < 0 || wb < 0 || wc < 0) continue;
      const d = Z[a] * wa + Z[b] * wb + Z[c] * wc, o = y * N + x; if (d <= z[o]) continue; z[o] = d; const s = plume(P, m.uv[a * 2] * wa + m.uv[b * 2] * wb + m.uv[c * 2] * wc, m.uv[a * 2 + 1] * wa + m.uv[b * 2 + 1] * wb + m.uv[c * 2 + 1] * wc), l = L[a] * wa + L[b] * wb + L[c] * wc; col[o * 3] = s[0] * l; col[o * 3 + 1] = s[1] * l; col[o * 3 + 2] = s[2] * l; } }
  const out = new Uint8ClampedArray(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let r = 0, g = 0, b = 0, h = 0; for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const o = (y * SS + v) * N + x * SS + u; if (z[o] > -1e8) { h++; r += col[o * 3]; g += col[o * 3 + 1]; b += col[o * 3 + 2]; } } if (h) { const o = (y * n + x) * 4; out[o] = (r / h) * 255; out[o + 1] = (g / h) * 255; out[o + 2] = (b / h) * 255; out[o + 3] = (h / SS / SS) * 255; } }
  return out;
}

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
/** px of a cell of each sheet: close, half, a quarter; and of the shadows. */
export interface GullSheet { size: number; mips: HTMLCanvasElement[]; shade: HTMLCanvasElement; shadePx: number; done: number }
let sheet: GullSheet | null = null;
/** After a GPU reset the sheets come back blank. */
export function clearGullArt() { sheet = null; }
/** The sheets, or null while they are still being drawn (a cell or so a call). `light` = smaller, for phones. */
export function gullSheet(light: boolean, each = 1): GullSheet | null {
  const s = (sheet ??= { size: light ? 80 : 128, mips: [1, 2, 4].map((d) => canvas(((light ? 80 : 128) / d) * DIRS, ((light ? 80 : 128) / d) * POSES)), shade: canvas(32 * DIRS, 32 * POSES), shadePx: 32, done: 0 }), all = DIRS * POSES; if (s.done >= all) return s;
  for (let k = 0; k < each && s.done < all; k++, s.done++) { const d = s.done % DIRS, p = Math.floor(s.done / DIRS), n = s.size, im = new ImageData(n, n); im.data.set(paintGull(n, p, (d / DIRS) * TAU)); s.mips[0].getContext('2d')!.putImageData(im, d * n, p * n);
    for (let i = 1; i < 3; i++) { const a = n >> (i - 1), b = n >> i, q = s.mips[i].getContext('2d')!; q.imageSmoothingEnabled = true; q.drawImage(s.mips[i - 1], d * a, p * a, a, a, d * b, p * b, b, b); }
    softShade(s.shade.getContext('2d')!, paintGull(64, p, (d / DIRS) * TAU, true), 64, d * 32, p * 32, 32); }
  return null;
}
/** Its shadow: soft at the edges, as of something high up. */
export function softShade(c: CanvasRenderingContext2D, px: Uint8ClampedArray, n: number, x0: number, y0: number, m: number) {
  const im = c.createImageData(m, m), q = n / m, R = q * 0.9; for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { let a = 0, w = 0; const cx = (x + 0.5) * q, cy = (y + 0.5) * q; for (let j = Math.floor(cy - R * 2); j <= cy + R * 2; j++) for (let i = Math.floor(cx - R * 2); i <= cx + R * 2; i++) { const g = Math.exp(-((i + 0.5 - cx) ** 2 + (j + 0.5 - cy) ** 2) / (R * R)); w += g; if (i >= 0 && j >= 0 && i < n && j < n) a += g * px[(j * n + i) * 4 + 3]; } const o = (y * m + x) * 4; im.data[o] = 6; im.data[o + 1] = 12; im.data[o + 2] = 16; im.data[o + 3] = Math.min(255, (a / w) * 1.12); } c.putImageData(im, x0, y0);
}
