// t286: billows of thick smoke, made in code (no download): a heap of round heads, lit from one side, with an edge that frays. Used for the
// heart of the Beekeeper's cloud on the map (lit by the map's sun) and in first person (lit from above).
import type { Game } from '../game/Game';
type RGB = [number, number, number];
const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Layered noise, worked out once: 128 x 128, tiles. */
let NZ: Float32Array | null = null; const M = 128;
function noise(): Float32Array {
  if (NZ) return NZ; const r = rnd(4711), sm = (t: number) => t * t * (3 - 2 * t); NZ = new Float32Array(M * M);
  for (const [cells, amp] of [[4, 0.5], [9, 0.28], [19, 0.15], [37, 0.07]]) {
    const gr = Float32Array.from({ length: cells * cells }, r);
    for (let j = 0; j < M; j++) { const v = (j / M) * cells, y = Math.floor(v), b = sm(v - y), y1 = (y + 1) % cells; for (let i = 0; i < M; i++) { const u = (i / M) * cells, x = Math.floor(u), a = sm(u - x), x1 = (x + 1) % cells; NZ[j * M + i] += amp * ((gr[y * cells + x] * (1 - a) + gr[y * cells + x1] * a) * (1 - b) + (gr[y1 * cells + x] * (1 - a) + gr[y1 * cells + x1] * a) * b); } }
  }
  return NZ;
}
/** One billow, n px wide, about 10 ms of work. `to` = where the light comes from (right, down, out of the picture); `dark`, `mid`, `lit` its colours. */
export function billow(n: number, seed: number, to: RGB, dark: RGB, mid: RGB, lit: RGB, soft = 1): HTMLCanvasElement {
  const r = rnd(seed * 7919 + 13), heads: [number, number, number, number][] = [[0, 0, 0.62 * 0.62, 0]], Z = noise(), ox = Math.floor(r() * M), oy = Math.floor(r() * M);
  for (let i = 0; i < 64; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.74, s = (0.13 + 0.2 * r()) * (1.05 - 0.45 * d); heads.push([Math.cos(a) * d, Math.sin(a) * d, s * s, 0.52 * Math.sqrt(Math.max(0, 1 - d * d * 1.5))]); }
  const sm = (t: number) => t * t * (3 - 2 * t), nz = (u: number, v: number, o: number) => Z[((Math.floor(v * M) + oy + o * 29) & 127) * M + ((Math.floor(u * M) + ox + o * 53) & 127)];
  const m = Math.ceil(n / 2), H = new Float32Array(m * m), T = new Float32Array(m * m); // the shape at half size: smoke has no fine lines
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) {
    const u = (i + 0.5) / m, v = (j + 0.5) / m, x = u * 2 - 1 + (nz(u, v, 1) - 0.5) * 0.16, y = v * 2 - 1 + (nz(u, v, 2) - 0.5) * 0.16; let h = 0, w = 0; if (x * x + y * y > 1.2) continue;
    for (const [hx, hy, s2, z] of heads) { const dx = x - hx, dy = y - hy, q = s2 - dx * dx - dy * dy; if (q > 0) { const t = z + Math.sqrt(q); let k = 1 + t * 1.3; k *= k; k *= k; k *= k; h += t * k; w += k; } }
    H[j * m + i] = w ? h / w : 0;
  }
  for (let p = 0; p < 4; p++) { const s = p & 1 ? m : 1; for (let k = 0; k < m * m; k++) T[k] = (H[Math.max(0, k - s)] + H[k] + H[Math.min(m * m - 1, k + s)]) / 3; H.set(T); }
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, im = g.createImageData(n, n), D = im.data, L = Math.hypot(...to), cl = (i: number) => (i < 0 ? 0 : i > m - 1 ? m - 1 : i);
  const at = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, i0 = cl(i), i1 = cl(i + 1), j0 = cl(j) * m, j1 = cl(j + 1) * m; return (H[j0 + i0] * (1 - a) + H[j0 + i1] * a) * (1 - b) + (H[j1 + i0] * (1 - a) + H[j1 + i1] * a) * b; };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const u = (i + 0.5) / n, v = (j + 0.5) / n, e = Math.hypot(u * 2 - 1, v * 2 - 1); if (e >= 1) continue; const X = i / 2 - 0.25, Y = j / 2 - 0.25, h = at(X, Y);
    const gx = ((at(X + 1, Y) - at(X - 1, Y)) * m) / 4, gy = ((at(X, Y + 1) - at(X, Y - 1)) * m) / 4, q = Math.sqrt(1 + gx * gx * 0.4 + gy * gy * 0.4), d = (-gx * 0.63 * to[0] - gy * 0.63 * to[1] + to[2]) / (q * L), f = Math.max(0, Math.min(1, 0.1 + 0.68 * d + (h - 0.5) * 0.45 + (nz(u, v, 3) - 0.5) * 0.22)), k = (j * n + i) * 4;
    const A = f < 0.5 ? dark : mid, B = f < 0.5 ? mid : lit, t = sm(f < 0.5 ? f * 2 : f * 2 - 1); D[k] = A[0] + (B[0] - A[0]) * t; D[k + 1] = A[1] + (B[1] - A[1]) * t; D[k + 2] = A[2] + (B[2] - A[2]) * t;
    D[k + 3] = 255 * sm(Math.max(0, Math.min(1, ((1.02 - e - (1 - nz(u, v, 0)) * 0.62 + 0.12) * 1.7) / soft))) * sm(Math.max(0, Math.min(1, (1 - e) * 4)));
  }
  g.putImageData(im, 0, 0); return c;
}
/** Is somebody about who will let out smoke? Then the pictures are made ahead, one a frame, so the first puff doesn't make the game stutter. */
export const smokeSoon = (g: Game) => g.veils.list.length > 0 || g.enemies.some((e) => e.data.smoker);
