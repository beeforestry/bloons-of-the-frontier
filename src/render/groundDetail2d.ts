// The map's ground up close. The painted map has one pixel per 12.5 cm; zoomed in, plain lawn, sand and paths turn soft. Over every visible
// square of it goes a clear film with the grain and relief of the same MapSynth surfaces first person walks on, as light and shade only.
// It fades out over water and wherever the map has detail of its own (rocks, trees, road marks), so nothing gets blurred, moves or reads
// differently. A finished film is a picture like any other: drawing it costs what the map itself costs. At most one is made per frame.
import { assetUrl } from '../assetUrl';
import { MAPSYNTH } from '../fps/mapsynthData';
import { groundH } from '../data/terrain';
import type { MapDef } from '../data/maps';

const SQ = 128, K = 2, PAD = 2, T = 256;            // map px per square, picture px per map px, margin (map px), texture size
/** Layer, how many map px one tile covers (about three times life size, as the troops are), strength. */
const SET = [['lawn', 66, 0.42], ['sand', 78, 0.36], ['litter', 84, 0.17], ['wall', 92, 0.13]] as const;
let grain: Float32Array[] | null = null, asked = false;

/** Brightness round 1: the surface's own light and dark, and its relief lit from the upper left as everything on the map is. */
async function load() {
  const pic = async (u: string) => { const i = new Image(); i.src = assetUrl(u); await i.decode(); return i; }, cv = document.createElement('canvas'); cv.width = T * 2; cv.height = T; const x = cv.getContext('2d', { willReadFrequently: true })!;
  const out: Float32Array[] = [];
  for (const [n, , k] of SET) {
    const [c, s] = await Promise.all([pic(`assets/tex/ms/${n}_c_256.webp`), pic(`assets/tex/ms/${n}_s_256.webp`)]);
    x.drawImage(c, 0, 0, T, T); const a = x.getImageData(0, 0, T, T).data, g = new Float32Array(T * T); let mean = 0;
    for (let i = 0; i < g.length; i++) mean += g[i] = a[i * 4] * 0.3 + a[i * 4 + 1] * 0.59 + a[i * 4 + 2] * 0.11; mean /= g.length;
    x.drawImage(s, 0, 0, T * 2, T); const h = x.getImageData(0, 0, T, T).data, H = (i: number, j: number) => h[((j & 255) * T + (i & 255)) * 4], r = (MAPSYNTH[n][1] / MAPSYNTH[n][0]) * 0.55;
    for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) { const q = j * T + i, slope = (H(i + 1, j + 1) - H(i - 1, j - 1)) * r; g[q] = Math.max(-0.42, Math.min(0.42, ((g[q] / mean - 1) * 1.1 + Math.max(-0.35, Math.min(0.35, slope))) * k)); }
    out.push(g);
  }
  grain = out;
}

const hash = (x: number, y: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const sm = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
function noise(x: number, y: number) { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), v = sm(y - j), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; }
/** What the painted map shows at a pixel, as shares of SET: lawn, sand, earth, stone. All 0 on water. */
export function groundShares(r: number, g: number, b: number, w: Float32Array | number[]) {
  const mx = Math.max(r, g, b) + 1, mn = Math.min(r, g, b), sat = (mx - mn) / mx, water = sm((b - r + 6) / 22) * sm((sat - 0.12) / 0.15), land = 1 - water;
  const lawn = sm((g - r + 2) / 16) * sm((g - b - 6) / 20), grey = sm((0.3 - sat) / 0.16) * (1 - lawn), warm = (1 - lawn) * (1 - grey), pale = sm((mx - 135) / 45);
  w[0] = lawn * land; w[1] = warm * pale * land; w[2] = warm * (1 - pale) * land; w[3] = grey * land;
}

export class GroundDetail2D {
  private made = new Map<number, HTMLCanvasElement>(); private src: unknown = null; private free: HTMLCanvasElement[] = []; private born = new WeakMap<HTMLCanvasElement, number>(); private one: CanvasRenderingContext2D | null = null; private wait = 0;
  readonly info = { squares: 0, ms: 0 }; /** t297: everything in view is made and faded in: drawn again it would look the same */ still = true;
  constructor(private cap: number) {}
  /** Draws the squares in view over the map. `z` = screen px per map px. `make` = there is time to make one more. */
  draw(c: CanvasRenderingContext2D, img: CanvasImageSource, map: MapDef, z: number, x0: number, y0: number, x1: number, y1: number, make: boolean) {
    const k = sm((z - 1.0) / 0.45), W = map.width, H = map.height; this.still = true; if (k <= 0) return;
    if (!grain) { this.still = false; if (!asked) { asked = true; load().catch((e) => console.warn('ground detail', e)); } return; }
    if (this.src !== img) { this.free.push(...this.made.values()); this.made.clear(); this.src = img; }
    const a0 = Math.max(0, Math.floor(x0 / SQ)), b0 = Math.max(0, Math.floor(y0 / SQ)), a1 = Math.min(Math.ceil(W / SQ) - 1, Math.floor(x1 / SQ)), b1 = Math.min(Math.ceil(H / SQ) - 1, Math.floor(y1 / SQ));
    if ((a1 - a0 + 1) * (b1 - b0 + 1) > this.cap) return;
    if (!make && ++this.wait > 6) make = true;   // a slow device gets there too, a few frames apart
    const was = c.globalAlpha, now = performance.now();
    for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) {
      const id = b * 1000 + a; let cv = this.made.get(id);
      if (cv) { this.made.delete(id); this.made.set(id, cv); }   // most recently seen last
      else { this.still = false; if (!make) continue; make = false; this.wait = 0; cv = this.square(img, map, a * SQ, b * SQ); this.born.set(cv, now); this.made.set(id, cv); if (this.made.size > this.cap) { const [old, o] = this.made.entries().next().value!; this.made.delete(old); this.free.push(o); } }
      if (now - this.born.get(cv)! < 260) this.still = false; c.globalAlpha = was * k * Math.min(1, 0.1 + (now - this.born.get(cv)!) / 260);   // a new one fades in
      c.drawImage(cv, PAD * K, PAD * K, SQ * K, SQ * K, a * SQ, b * SQ, SQ, SQ);   // edge to edge: a clear film may not overlap, or the seam shows
    }
    c.globalAlpha = was; this.info.squares = this.made.size;
  }
  private square(img: CanvasImageSource, map: MapDef, x0: number, y0: number) {
    const t = performance.now(), n = (SQ + PAD * 2) * K, s = SQ + PAD * 2; if (!this.one) { const o = document.createElement('canvas'); o.width = o.height = s; this.one = o.getContext('2d', { willReadFrequently: true })!; }
    const cv = this.free.pop() ?? document.createElement('canvas'); cv.width = cv.height = n; const c = cv.getContext('2d')!, fx = ((img as HTMLImageElement).naturalWidth || (img as HTMLCanvasElement).width) / map.width, fy = ((img as HTMLImageElement).naturalHeight || (img as HTMLCanvasElement).height) / map.height, o = this.one;
    o.clearRect(0, 0, s, s); o.drawImage(img, (x0 - PAD) * fx, (y0 - PAD) * fy, s * fx, s * fy, 0, 0, s, s); const lo = o.getImageData(0, 0, s, s).data, px = c.createImageData(n, n), d = px.data, G = grain!, w = [0, 0, 0, 0], sea = map.terrain?.water ?? -1e9;
    const scale = SET.map((q) => T / q[1] / K), L = (i: number, j: number) => { const e = (Math.max(0, Math.min(s - 1, j)) * s + Math.max(0, Math.min(s - 1, i))) * 4; return lo[e] * 0.3 + lo[e + 1] * 0.59 + lo[e + 2] * 0.11; };
    // per map pixel: dry land, and how plain the map is around it (1) or how much it shows by itself (0)
    const keep = new Float32Array(s * s), cell = 6; for (let j = 0; j < s; j += cell) for (let i = 0; i < s; i += cell) { const dry = sm((groundH(map, x0 - PAD + i, y0 - PAD + j) - sea - 0.15) / 0.5);
      let mn = 1e9, mx = -1e9, sum = 0; for (let q = -3; q <= 9; q += 3) for (let p = -3; p <= 9; p += 3) { const v = L(i + p, j + q); mn = Math.min(mn, v); mx = Math.max(mx, v); sum += v; } const v = dry * (1 - 0.92 * sm(((mx - mn) / (sum / 25 + 20) - 0.10) / 0.28));
      for (let q = j; q < Math.min(s, j + cell); q++) for (let p = i; p < Math.min(s, i + cell); p++) keep[q * s + p] = v; }
    const soft = new Float32Array(s * s), r = 4; for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { let a = 0; for (let p = -r; p <= r; p += 2) a += keep[j * s + Math.max(0, Math.min(s - 1, i + p))]; soft[j * s + i] = a / 5; }
    for (let i = 0; i < s; i++) for (let j = 0; j < s; j++) { let a = 0; for (let p = -r; p <= r; p += 2) a += soft[Math.max(0, Math.min(s - 1, j + p)) * s + i]; keep[j * s + i] = a / 5; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const at = (j >> 1) * s + (i >> 1), kp = keep[at]; if (kp < 0.04) continue; if ((i & 1) === 0) groundShares(lo[at * 4], lo[at * 4 + 1], lo[at * 4 + 2], w);
      const X = (x0 - PAD) * K + i, Y = (y0 - PAD) * K + j; if ((X & 7) === 0 || i === 0) this.mix = sm((noise(X / 190, Y / 190) * 0.65 + noise(X / 61 + 9, Y / 61) * 0.35 - 0.36) / 0.28); const m = this.mix; let v = 0;
      for (let q = 0; q < 4; q++) { if (w[q] < 0.03) continue; const f = scale[q], g = G[q], u = X * f, y = Y * f;   // two readings, the second turned: the tile never shows
        const p1 = (((y | 0) & 255) << 8) | ((u | 0) & 255), u2 = u * 0.79 + y * 0.52 + 71, y2 = y * 0.79 - u * 0.52 + 2e5, p2 = (((y2 | 0) & 255) << 8) | ((u2 | 0) & 255); v += w[q] * (g[p1] * (1 - m) + g[p2] * m); }
      v *= kp; const e = (j * n + i) * 4; if (v > 0) { d[e] = 255; d[e + 1] = 246; d[e + 2] = 222; d[e + 3] = v * 150; } else { d[e] = 12; d[e + 1] = 14; d[e + 2] = 10; d[e + 3] = -v * 255; }   // sunlight or shade
    }
    c.putImageData(px, 0, 0); this.info.ms = performance.now() - t; return cv;
  }
  private mix = 0;
}
