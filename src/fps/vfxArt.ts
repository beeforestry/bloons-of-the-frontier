// t292: the pictures the particles are made of.
//  - Small ones (glow, spark, drop, scraps, flashes) and the marks left on the ground are painted here into one sheet of 4 x 4 squares.
//  - Fire, smoke and thrown earth are moving pictures from a small gas simulation (tools/fxbake): 16 x 16 frames in a sheet. Each holds, in grey, the light
//    reaching the smoke from the right, the left and above (A) and from the eye's side, how much it hides, and its heat (B), so the game can light it itself.
import * as THREE from 'three';
import { muzzleStarCanvas, paintPiece } from '../core/combatFx';
import { assetUrl } from '../assetUrl';

/** places in the small sheet */
export const CELL = { glow: 0, star: 1, pop: 2, streak: 3, drop: 4, tracer: 5, piece: 6, /* 7, 8: the other scraps */ flash: 9, ember: 10, ring: 11, scorch: 12, crack: 13, splash: 14, hole: 15 } as const;
/** the moving pictures: first row, first column, columns, frames, turns round for ever */
export const REEL = { ball: [0, 0, 8, 64, 0], puff: [0, 8, 8, 64, 0], dirt: [8, 0, 8, 64, 0], flame: [8, 8, 8, 32, 1], wisp: [12, 8, 8, 32, 0] } as const;
export type Reel = keyof typeof REEL;
export const REELS = Object.keys(REEL) as Reel[];

function cvs(w: number, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
const sm = (x: number) => { const t = Math.max(0, Math.min(1, x)); return t * t * (3 - 2 * t); };
function rng(seed: number) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** soft lumps, 0..1: four octaves of value noise */
function lumps(seed: number) { const r = rng(seed), N = 32, g = Float32Array.from({ length: N * N }, r), at = (x: number, y: number) => g[(y & 31) * N + (x & 31)]; return (x: number, y: number) => { let v = 0, a = 0.5, n = 0; for (let o = 0; o < 4; o++) { const i = Math.floor(x), j = Math.floor(y), u = sm(x - i), w = sm(y - j); v += a * ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w); n += a; a *= 0.5; x = x * 2 + 7.3; y = y * 2 + 3.1; } return v / n; }; }
let small: THREE.CanvasTexture | null = null;
/** The small sheet. Every square keeps a clear rim, so its neighbours never show. */
export function smallSheet(lite = true): THREE.CanvasTexture {
  if (small) return small; const C = lite ? 128 : 256;
  const c = cvs(C * 4), x = c.getContext('2d')!, at = (k: number): [number, number] => [(k % 4) * C, (k >> 2) * C];
  const px = (k: number, f: (u: number, v: number) => [number, number, number, number]) => {
    const im = x.createImageData(C, C); for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) { const u = (i + 0.5) / C * 2 - 1, v = (j + 0.5) / C * 2 - 1, q = f(u, v), rim = sm((1 - Math.max(Math.abs(u), Math.abs(v))) / 0.06), n = (j * C + i) * 4; im.data[n] = q[0] * 255; im.data[n + 1] = q[1] * 255; im.data[n + 2] = q[2] * 255; im.data[n + 3] = Math.min(1, q[3]) * rim * 255; }
    x.putImageData(im, ...at(k));
  };
  // a light: a small hard heart in a wide, very soft halo
  px(CELL.glow, (u, v) => { const r = Math.hypot(u, v), a = Math.max(0, 1 - r); return [1, 1, 1, a * a * (0.35 + 0.65 * a) + 0.55 * Math.exp(-r * r * 26)]; });
  px(CELL.ember, (u, v) => { const r = Math.hypot(u, v); return [1, 1, 1, Math.exp(-r * r * 9) * 0.5 + sm((0.42 - r) / 0.2)]; });
  // a spark: bright head, cooling tail (head on top)
  px(CELL.streak, (u, v) => { const t = (v + 1) / 2, w = 0.16 + 0.5 * (1 - t) ** 0.7, a = Math.max(0, 1 - Math.abs(u) / w) ** 1.6 * (1 - t) ** 1.3 * sm(t / 0.05), k = Math.max(0, 1 - Math.abs(u) / (w * 0.4)) * (1 - t); return [1, 0.78 + 0.22 * k, 0.45 + 0.55 * k, a]; });
  // a drop of something wet: round head, thin tail, a glint
  px(CELL.drop, (u, v) => { const t = (v + 1) / 2, w = (t < 0.3 ? Math.sqrt(Math.max(0, 1 - ((0.3 - t) / 0.3) ** 2)) : (1 - (t - 0.3) / 0.7) ** 0.8) * 0.8, a = Math.max(0, Math.min(1, (w - Math.abs(u)) / 0.22)), g = Math.max(0, 1 - Math.hypot((u + 0.25) * 2.6, (t - 0.22) * 9)), s = Math.min(1, 0.62 + 0.38 * (1 - Math.abs(u) / Math.max(0.05, w)) + g * 0.6); return [s, s, s, a]; });
  px(CELL.pop, (u, v) => { const r = Math.hypot(u, v); return [1, 1, 1, sm((r - 0.62) / 0.2) * sm((1 - r) / 0.18) * 0.95]; });
  px(CELL.tracer, (u, v) => { const t = (v + 1) / 2, a = (t < 0.04 ? 0.3 + t * 17 : t < 0.55 ? 1 - (t - 0.04) * 0.69 : 0.65 * (1 - t) / 0.45) * Math.exp(-u * u * 9); return [1, 1, 1, a]; });
  // gun fire: uneven tongues of burning gas round a white heart
  { const n = lumps(211), T = [[0.15, 1, 0.24], [1.2, 0.5, 0.4], [2.15, 0.78, 0.2], [3.3, 0.42, 0.45], [4.25, 0.9, 0.26], [5.35, 0.58, 0.3]]; px(CELL.flash, (u, v) => {
    const wu = u + (n(u * 3 + 5, v * 3 + 2) - 0.5) * 0.34, wv = v + (n(u * 3 + 9, v * 3 + 7) - 0.5) * 0.34, r = Math.hypot(wu, wv), q = Math.atan2(wv, wu); let L = 0; for (const [a, len, w] of T) { const d = Math.atan2(Math.sin(q - a), Math.cos(q - a)); L = Math.max(L, len * Math.exp(-((d / w) ** 2))); }
    const far = (0.24 + 0.66 * L) * (0.72 + 0.56 * n(u * 7 + 3, v * 7 + 4)), gas = sm((far - r) / (0.1 + 0.42 * r)), h = Math.exp(-(u * u + v * v) * 16), k = Math.min(1, h * 1.25 + gas * Math.max(0, 1 - r / (far + 0.01)) * 0.75);
    return [1, 0.46 + 0.54 * k, 0.1 + 0.9 * k ** 2.2, Math.min(1, gas * (0.3 + 0.7 * k) + h)]; }); }
  x.drawImage(muzzleStarCanvas(), at(CELL.star)[0] + 2, at(CELL.star)[1] + 2, C - 4, C - 4);
  const p = cvs(192, 64), q = p.getContext('2d')!; for (const k of [0, 1, 2] as const) { paintPiece(q, 64, k, k * 64); const [X, Y] = at(CELL.piece + k); x.drawImage(p, k * 64, 0, 64, 64, X + 4, Y + 4, C - 8, C - 8); }
  // what is left on the ground. White = coloured by whoever lays it
  px(CELL.ring, (u, v) => { const r = Math.hypot(u, v); return [1, 0.9, 0.72, sm((r - 0.55) / 0.33) ** 2 * sm((0.98 - r) / 0.1)]; });
  { const n = lumps(307); px(CELL.scorch, (u, v) => { const d = Math.hypot(u, v), q = Math.atan2(v, u), ray = n(Math.cos(q) * 3.4 + 9, Math.sin(q) * 3.4 + 9), e = d + (n(u * 2.5 + 5, v * 2.5 + 5) - 0.5) * 0.5 + (ray - 0.5) * 0.55 * d, k = Math.min(1, d * 1.1), ash = Math.max(0, n(u * 6 + 3, v * 6 + 8) - 0.55) * 0.25 * k; return [0.035 + 0.1 * k + ash, 0.028 + 0.075 * k + ash, 0.022 + 0.055 * k + ash, sm((0.95 - e) / 0.5) * (0.62 + 0.38 * (1 - d))]; }); }
  { const n = lumps(401), r = rng(77), D = Array.from({ length: 26 }, () => { const a = r() * 6.28, d = 0.5 + r() * 0.42; return [Math.cos(a) * d, Math.sin(a) * d, 0.03 + r() * 0.06]; }); px(CELL.splash, (u, v) => { let a = Math.max(0, Math.min(1, (0.6 - Math.hypot(u, v) - (n(u * 2.4 + 5, v * 2.4 + 5) - 0.5) * 0.9) / 0.07)); for (const q of D) a = Math.max(a, Math.min(1, (q[2] - Math.hypot(u - q[0], v - q[1])) / 0.02)); const l = 0.8 + 0.2 * n(u * 5, v * 5); return [l, l, l, a]; }); }
  // ground broken by a blow: a crushed middle and cracks that fork as they run out; and a bullet's hole
  const cell = (k: number, f: (q: CanvasRenderingContext2D) => void) => { const t = cvs(256), q = t.getContext('2d')!; q.lineCap = 'round'; f(q); x.drawImage(t, ...at(k), C, C); };
  const shade = (q: CanvasRenderingContext2D, r: number, stops: [number, string][]) => { const g = q.createRadialGradient(128, 128, 0, 128, 128, r); for (const [o, c] of stops) g.addColorStop(o, c); q.fillStyle = g; q.fillRect(0, 0, 256, 256); };
  cell(CELL.crack, (q) => { const r = rng(41); shade(q, 70, [[0, 'rgba(255,255,255,0.8)'], [0.5, 'rgba(255,255,255,0.35)'], [1, 'rgba(255,255,255,0)']]); q.strokeStyle = '#fff'; const run = (X: number, Y: number, a: number, w: number, left: number) => { while (left > 0 && w > 0.35) { const L = 5 + r() * 8; a += (r() - 0.5) * 0.9; const X2 = X + Math.cos(a) * L, Y2 = Y + Math.sin(a) * L; if (Math.hypot(X2 - 128, Y2 - 128) > 118) return; q.globalAlpha = Math.min(1, 0.4 + left / 14); q.lineWidth = w; q.beginPath(); q.moveTo(X, Y); q.lineTo(X2, Y2); q.stroke(); X = X2; Y = Y2; w *= 0.9; left--; if (r() < 0.16) run(X, Y, a + (r() < 0.5 ? 0.8 : -0.8), w * 0.7, left * 0.6); } }; for (let k = 0; k < 17; k++) { const a = (k / 17) * 6.28 + r() * 0.4; run(128 + Math.cos(a) * 14, 128 + Math.sin(a) * 14, a, 2.6 + r() * 1.8, 16); } });
  cell(CELL.hole, (q) => { const r = rng(9); shade(q, 120, [[0, 'rgba(8,6,5,1)'], [0.22, 'rgba(15,12,10,0.95)'], [0.45, 'rgba(40,32,24,0.55)'], [1, 'rgba(60,50,40,0)']]); q.strokeStyle = 'rgba(20,16,12,0.6)'; q.lineWidth = 6; for (let k = 0; k < 7; k++) { const a = r() * 6.28, b = 128 * (0.45 + r() * 0.35); q.beginPath(); q.moveTo(128 + Math.cos(a) * 25, 128 + Math.sin(a) * 25); q.lineTo(128 + Math.cos(a) * b, 128 + Math.sin(a) * b); q.stroke(); } });
  small = new THREE.CanvasTexture(c); small.colorSpace = THREE.SRGBColorSpace; small.name = 'fx-small'; return small;
}

/** Until the simulated sheets are here (or if they never come): one soft ball in every frame. */
function plain(b: boolean) { const c = cvs(64), x = c.getContext('2d')!; const g = x.createRadialGradient(32, 32, 2, 32, 32, 30); g.addColorStop(0, b ? '#a8ff40' : '#c0c0e0'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.NoColorSpace; return t; }
/** What the shaders read: swapped in place once the sheets have loaded. `flat` = 1 while they haven't. */
export const SHEETS = { a: { value: null as THREE.Texture | null }, b: { value: null as THREE.Texture | null }, flat: { value: 1 } };
let coming: Promise<void> | null = null;
/** Up to three grey pictures, one over the other, become the red, green and blue of one. */
export async function greys(name: string, parts = 3): Promise<THREE.Texture> {
  const im = new Image(); im.decoding = 'async'; im.src = assetUrl(`assets/fx/${name}.webp`); await im.decode();
  const W = im.naturalWidth, H = im.naturalHeight / parts, out = cvs(W, H), o = out.getContext('2d')!, part = cvs(W, H), p = part.getContext('2d')!;
  o.fillStyle = '#000'; o.fillRect(0, 0, W, H); o.globalCompositeOperation = 'lighter';
  ['#f00', '#0f0', '#00f'].slice(0, parts).forEach((c, k) => { p.globalCompositeOperation = 'copy'; p.drawImage(im, 0, k * H, W, H, 0, 0, W, H); p.globalCompositeOperation = 'multiply'; p.fillStyle = c; p.fillRect(0, 0, W, H); o.drawImage(part, 0, 0); });
  const t = new THREE.CanvasTexture(out); t.colorSpace = THREE.NoColorSpace; t.name = name; t.anisotropy = 1; part.width = part.height = 0; return t;
}
/** Call while the world is loading. `lite`: half the size, for phones and weak machines. */
export function loadSheets(lite: boolean): Promise<void> {
  SHEETS.a.value ??= plain(false); SHEETS.b.value ??= plain(true);
  return coming ??= Promise.all([greys(lite ? 'fx_s_a' : 'fx_a'), greys(lite ? 'fx_s_b' : 'fx_b')]).then(([a, b]) => { SHEETS.a.value = a; SHEETS.b.value = b; SHEETS.flat.value = 0; }).catch(() => { coming = null; });
}
