// The shapes pressed into the ground by game/tracks.ts, made once in code (nothing to download): one atlas, eight cells side by side, each a
// small height field. Along a cell (v, downwards) is the way one walks, backwards; treads and furrows meet their own ends. The map lights
// them with its own sun (tracksFx.ts), first person with the real one (fps/tracks3d.ts).
export const CELLS = 8;
/** One cell: how wide and long it is (m), and how deep the ground is pressed at x (m right of the middle), y (m from the front): > 0 in, < 0 thrown up. `loop` = it runs on into the next one. */
interface Shape { w: number; l: number; loop?: boolean; /** how deep 1 is, m */ m: number; h: (x: number, y: number) => number }
const sm = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (x: number, y: number) => { let t = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); t = Math.imul(t ^ (t >>> 13), 1103515245); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, y: number) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
/** Inside a slanted egg: 1 in the middle, 0 at the rim, below that outside (in shares of its size). */
const egg = (x: number, y: number, cx: number, cy: number, rx: number, ry: number, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), a = x - cx, b = y - cy; return 1 - Math.hypot((a * c + b * s) / rx, (b * c - a * s) / ry); };
/** Pressed in with a soft wall and a low lip of what was pushed aside. */
const press = (e: number, wall = 0.25, lip = 0.22) => (e > 0 ? sm(0, wall, e) : -lip * sm(-0.45, -0.12, e) * sm(0.02, -0.12, e));
/** A groove from a to b, r wide at a, pointed at b. */
const gouge = (x: number, y: number, ax: number, ay: number, bx: number, by: number, r: number) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return 1 - Math.hypot(x - ax - t * dx, y - ay - t * dy) / (r * (1 - 0.75 * t)); };
const both = (...v: number[]) => { let d = 0, u = 0; for (const q of v) { if (q > d) d = q; if (q < u) u = q; } return d > 0.02 ? d : u; };
const band = (x: number, half: number, wall: number) => press((half - Math.abs(x)) / half, wall / half, 0.3);

const claws = (x: number, y: number) => { const f = (cx: number, cy: number, side: number) => { const r = 0.2, out = [press(egg(x, y, cx, cy, r, r * 1.05), 0.4, 0.25)]; for (const t of [-0.55, 0, 0.55]) out.push(press(gouge(x, y, cx + Math.sin(t) * r * 0.7, cy - Math.cos(t) * r * 0.7, cx + Math.sin(t + side * 0.1) * 0.52, cy - Math.cos(t) * 0.56, 0.095), 0.5, 0.2)); return both(...out); };
  return both(f(-0.66, 0.72, -1), f(0.66, 1.72, 1), f(0.5, 0.78, 1) * 0.6, f(-0.5, 1.78, -1) * 0.6); };
const pits = (x: number, y: number) => both(...([[-0.86, 0.35], [0.8, 0.7], [-0.72, 1.02], [0.86, 1.36], [-0.8, 1.68], [0.7, 1.9]] as const).map(([cx, cy], i) => both(press(egg(x, y, cx, cy, 0.105, 0.13), 0.6, 0.35), 0.45 * press(gouge(x, y, cx, cy, cx * (0.93 + 0.02 * i), cy - 0.3, 0.07), 0.6, 0.2))));
const shoe = (x: number, y: number, side: number) => { // a boot's sole and heel, with its lugs
  const a = side * 0.1, sole = Math.max(egg(x, y, 0, -0.055, 0.058, 0.105, a), egg(x, y, side * 0.004, 0.02, 0.042, 0.09, a)), heel = egg(x, y, 0, 0.122, 0.046, 0.05, a), d = both(press(sole, 0.2, 0.2), press(heel, 0.25, 0.2) * 1.05); return d > 0.3 ? d * (0.78 + 0.22 * Math.cos(y * 200)) : d; };
const bare = (x: number, y: number, side: number) => both(press(egg(x, y, 0, 0.04, 0.045, 0.105, side * 0.08), 0.35, 0.18), press(egg(x, y, side * 0.006, -0.05, 0.058, 0.05), 0.35, 0.15), press(egg(x, y, -side * 0.085, -0.035, 0.022, 0.05, -side * 0.7), 0.5, 0.1), ...[-0.045, -0.015, 0.016, 0.045].map((t) => press(egg(x, y, t, -0.122 + Math.abs(t) * 0.35, 0.015, 0.028), 0.6, 0.1)));
const feet = (f: typeof shoe) => (x: number, y: number) => both(f(x + 0.12, y - 0.42, -1), f(x - 0.12, y - 1.17, 1));
/** In the order of Cell. */
const SHAPES: Shape[] = [
  { w: 3.7, l: 1, loop: true, m: 0.12, h: (x, y) => { const a = Math.abs(x) - 1.36, b = band(a, 0.42, 0.09), q = (((y + Math.abs(a) * 0.12) * 6) % 1 + 1) % 1; return b > 0.3 ? b * (0.72 + 0.28 * sm(0.12, 0.34, q) * sm(0.98, 0.76, q)) * (Math.abs(Math.abs(a) - 0.13) < 0.03 ? 0.82 : 1) : b * 0.7; } },
  { w: 2.35, l: 1, loop: true, m: 0.07, h: (x, y) => { const a = Math.abs(x) - 0.9, b = band(a, 0.18, 0.05), q = (((y + (a > 0 ? a : -a) * 1.1 + (a > 0 ? 0.0833 : 0)) * 6) % 1 + 1) % 1; return b > 0.3 ? b * (0.62 + 0.38 * sm(0.2, 0.4, q) * sm(0.95, 0.75, q)) : b; } },
  { w: 0.62, l: 1.5, m: 0.045, h: feet(shoe) }, { w: 0.62, l: 1.5, m: 0.04, h: feet(bare) },
  { w: 2, l: 2, m: 0.12, h: claws }, { w: 2, l: 2, m: 0.14, h: pits },
  { w: 2, l: 1, loop: true, m: 0.13, h: (x, y) => { const e = (0.72 + 0.05 * Math.sin(y * 6.2832) - Math.abs(x)) / 0.72, d = press(e, 0.55, 0.42); return d > 0 ? d * (0.8 + 0.2 * Math.cos(y * 25.1327 - Math.abs(x) * 3)) : d; } },
  { w: 2, l: 2, m: 0.5, h: (x, y) => { const Y = y - 1, r = Math.hypot(x, Y), a = Math.atan2(Y, x), R = 0.56 + 0.05 * Math.sin(a * 3 + 1) + 0.03 * Math.sin(a * 7), d = press((R - r) / R, 0.35, 0.5), ray = Math.pow(Math.max(0, Math.cos(a * 4.5 + Math.sin(r * 9) * 0.35)), 24) * sm(0.98, 0.6, r) * sm(0.5, 0.6, r); return both(d * (0.8 + 0.2 * noise(x * 5 + 9, Y * 5 + 9)), ray * 0.22); } },
];
export interface TrackAtlas { /** px of a cell */ w: number; h: number; /** per texel: slope across and along (128 = level), how deep (0..255), how much of a mark it is (0..255) */ data: Uint8Array<ArrayBuffer> }
/** Phones get half the size. */
const SIZE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 64 : 128;
let made: TrackAtlas | null = null, work: Generator<void, TrackAtlas> | null = null;
function* build(w: number): Generator<void, TrackAtlas> {
  const h = w * 2, W = w * CELLS, data = new Uint8Array(W * h * 4), H = new Float32Array(w * h);
  for (let c = 0; c < CELLS; c++) {
    const s = SHAPES[c], kx = s.w / w, ky = s.l / h, f = 28 / w, wrap = (j: number) => (s.loop ? (j + h) % h : Math.max(0, Math.min(h - 1, j)));
    for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) { const v = s.h((i + 0.5) * kx - s.w / 2, (j + 0.5) * ky), g = v ? (noise(i * f + c * 50, (s.loop ? Math.min(j, h - j) : j) * f) - 0.5) * (c > 5 ? 0.09 : 0.2) * Math.abs(v) : 0; H[j * w + i] = v + g; } if (j % 4 === 3) yield; }
    for (let j = 0; j < h; j++) { for (let i = 0; i < w; i++) {
      const k = (j * W + c * w + i) * 4, d = H[j * w + i], l = H[j * w + Math.max(0, i - 1)], r = H[j * w + Math.min(w - 1, i + 1)], t = H[wrap(j - 1) * w + i], b = H[wrap(j + 1) * w + i], sx = ((r - l) * s.m) / (2 * kx), sy = ((b - t) * s.m) / (2 * ky);
      const e = sm(0, w * 0.04, i) * sm(0, w * 0.04, w - 1 - i) * (s.loop ? 1 : sm(0, w * 0.04, j) * sm(0, w * 0.04, h - 1 - j)); // (nothing of the neighbour's leaks in)
      data[k] = 128 + Math.max(-127, Math.min(127, sx * 90 * e)); data[k + 1] = 128 + Math.max(-127, Math.min(127, sy * 90 * e)); data[k + 2] = 255 * Math.max(0, Math.min(1, d)) * e; data[k + 3] = 255 * Math.min(1, (Math.abs(d) * 1.6 + Math.hypot(sx, sy) * 1.5) * e);
    } if (j % 16 === 15) yield; }
  }
  return { w, h, data };
}
/** The atlas, or null while it is being made: every call works on it for at most `ms`, so nobody sees a hitch. */
export function trackAtlas(ms = 2): TrackAtlas | null {
  if (made) return made; work ??= build(SIZE); const t0 = performance.now();
  do { const r = work.next(); if (r.done) { work = null; return (made = r.value); } } while (performance.now() - t0 < ms); return null;
}
