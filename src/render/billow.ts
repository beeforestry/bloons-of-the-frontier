// t285: billows of thick smoke, made in code (no download): a heap of round heads, lit from one side, with an edge that frays. Used for the
// heart of the Beekeeper's cloud on the map (lit by the map's sun) and in first person (lit from above).
type RGB = [number, number, number];
const rnd = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** One billow, n px wide. `to` = where the light comes from (right, down, out of the picture); `dark`, `mid`, `lit` its colours. */
export function billow(n: number, seed: number, to: RGB, dark: RGB, mid: RGB, lit: RGB, soft = 1): HTMLCanvasElement {
  const r = rnd(seed * 7919 + 13), heads: [number, number, number, number][] = [[0, 0, 0.62, 0]];
  for (let i = 0; i < 64; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * 0.74, s = (0.13 + 0.2 * r()) * (1.05 - 0.45 * d); heads.push([Math.cos(a) * d, Math.sin(a) * d, s, 0.52 * Math.sqrt(Math.max(0, 1 - d * d * 1.5))]); }
  const gr = new Float32Array(33 * 33); for (let i = 0; i < gr.length; i++) gr[i] = r();
  const sm = (t: number) => t * t * (3 - 2 * t), vn = (u: number, v: number) => { const i = Math.floor(u), j = Math.floor(v), a = sm(u - i), b = sm(v - j), q = (x: number, y: number) => gr[(y & 31) * 33 + (x & 31)]; return (q(i, j) * (1 - a) + q(i + 1, j) * a) * (1 - b) + (q(i, j + 1) * (1 - a) + q(i + 1, j + 1) * a) * b; };
  const fbm = (u: number, v: number) => vn(u * 4, v * 4) * 0.5 + vn(u * 9 + 7, v * 9 + 3) * 0.28 + vn(u * 19 + 1, v * 19 + 11) * 0.15 + vn(u * 37, v * 37 + 5) * 0.07;
  const H = new Float32Array(n * n);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const wx = (fbm(i / n + 3, j / n) - 0.5) * 0.16, wy = (fbm(i / n, j / n + 5) - 0.5) * 0.16, x = ((i + 0.5) / n) * 2 - 1 + wx, y = ((j + 0.5) / n) * 2 - 1 + wy; let h = 0, w = 0;
    for (const [hx, hy, s, z] of heads) { const q = s * s - (x - hx) ** 2 - (y - hy) ** 2; if (q > 0) { const t = z + Math.sqrt(q), k = Math.exp(t * 9); h += t * k; w += k; } }
    H[j * n + i] = w ? h / w : 0;
  }
  const B = Math.max(1, Math.round(n / 80)), T = new Float32Array(n * n); for (let p = 0; p < 2; p++) for (const [dx, dy] of [[1, 0], [0, 1]]) { // smoke has no creases
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let a = 0, m = 0; for (let q = -B; q <= B; q++) { const x = i + dx * q, y = j + dy * q; if (x >= 0 && y >= 0 && x < n && y < n) { a += H[y * n + x]; m++; } } T[j * n + i] = a / m; } H.set(T);
  }
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d')!, im = g.createImageData(n, n), at = (i: number, j: number) => H[Math.max(0, Math.min(n - 1, j)) * n + Math.max(0, Math.min(n - 1, i))], L = Math.hypot(...to);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const gx = ((at(i + 1, j) - at(i - 1, j)) * n) / 4, gy = ((at(i, j + 1) - at(i, j - 1)) * n) / 4, q = Math.sqrt(1 + gx * gx * 0.4 + gy * gy * 0.4), d = (-gx * 0.63 * to[0] - gy * 0.63 * to[1] + to[2]) / (q * L), h = H[j * n + i], v = Math.max(0, Math.min(1, 0.1 + 0.68 * d + (h - 0.5) * 0.45 + (fbm(i / n + 2, j / n) - 0.5) * 0.22)), k = (j * n + i) * 4;
    const [a, b, t] = v < 0.5 ? [dark, mid, sm(v * 2)] : [mid, lit, sm(v * 2 - 1)], e = Math.hypot(((i + 0.5) / n) * 2 - 1, ((j + 0.5) / n) * 2 - 1);
    for (let o = 0; o < 3; o++) im.data[k + o] = a[o] + (b[o] - a[o]) * t;
    im.data[k + 3] = 255 * sm(Math.max(0, Math.min(1, (1.02 - e - (1 - fbm(i / n + 1.3, j / n + 2.1)) * 0.62 + 0.12) * 1.7 / soft))) * sm(Math.max(0, Math.min(1, (1 - e) * 4)));
  }
  g.putImageData(im, 0, 0); return c;
}
