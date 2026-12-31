// t266: the Worm King on the map. No finished pictures of him: rings of his body and his heads, each seen from above in 16 headings and every slope, strung along the
// spines of src/game/kingPose.ts from the back to the front, so he sways, strikes, rises and dies exactly as he does in first person.
// The sheet (assets/v3/worm_king_top.webp, kingTop.json) is made by art_src/worm_king/sheet.py under the same light as every other unit.
import DATA from './kingTop.json';
import { KNODES, STRANDS, type KingPose } from '../game/kingPose';
import { lazyImg, type Img } from './sprites';
import { LIFT, SUN, TIDE } from './tidebreakerArt';

/** Map px a metre of him is drawn at (all units are drawn larger than they stand). */
export const KING_PPM = 15;
interface Sheet { u: number; n: number; ring: number[]; head: number[]; crown: number[]; soil: number[] }
const S = DATA as Sheet, STEP = 22.5, LOW = -67.5, RINGP = 9, HEADP = 8, TURN = (Math.PI * 2) / S.n;
let pink: HTMLCanvasElement | null = null;
const SM = 28, FAT = 40 / 32; // the small ring's picture, px, and how much of it is margin (a body two units thick, 16 px a unit)
export function clearKing() { pink = null; }
/** The ring all small worms wear, his heap's and the swarms': 16 headings in one little picture. */
export const wormRing = (): Img | null => lazyImg('worm_ring') ?? null;
/** The sheet, once it is here. */
export const kingSheet = (): Img | null => lazyImg('worm_king_top') ?? null;
interface Bit { d: number; i: number; j: number; /** a ring between two that look different ways, so a sharp bend shows no gap: how far on to the next */ f: number }
const bits: Bit[] = [], P = new Float32Array(24);

export interface KingLook { /** 0..1 of his health: the heap thins out */ hp: number; time: number; seed: number; /** 0 best .. 3 */ quality: number; ally: boolean; flash: number; /** the heap is gone when he dies: 1 = whole */ heap: number }
/** Draw him standing at x, y (map px). */
export function drawKing(c: CanvasRenderingContext2D, im: Img, p: KingPose, x: number, y: number, look: KingLook, shade: number) {
  const K = KING_PPM, ca = Math.cos(p.yaw), sa = Math.sin(p.yaw), sheet = look.ally ? (pink ??= dyed(im)) : im, ga = c.globalAlpha, sq = TIDE.squash, low = look.quality >= 2;
  const put = (r: number[], n: number, X: number, Y: number, k: number, turn: number) => { const q = n * 6, w = r[q + 2]; if (!w) return; c.save(); c.translate(X, Y); if (Math.abs(turn) > 0.02) c.rotate(turn); c.drawImage(sheet, r[q], r[q + 1], w, r[q + 3], r[q + 4] * k, r[q + 5] * k, w * k, r[q + 3] * k); c.restore(); };
  if (p.mound > 0.02) { const k = (K * 0.56 / S.u) * (0.62 + 0.2 * p.size) * (0.7 + 0.3 * p.mound); c.globalAlpha = ga * Math.min(1, p.mound * 1.6); put(S.soil, 0, x, y, k, 0); c.globalAlpha = ga; }
  // everything that stands out of the ground, once as a shadow (one shape, so overlaps are no darker) and then from the far side to the near
  const dark = new Path2D(); bits.length = 0;
  for (let i = 0; i < STRANDS.length; i++) {
    if (!p.shown[i]) continue; const o = i * KNODES;
    for (let j = 0; j < KNODES; j++) { const k = (o + j) * 3, h = p.pos[k + 1], r = p.rad[o + j]; if (h < -0.55 * r) continue; const a = p.pos[k], b = p.pos[k + 2], mx = a * ca - b * sa, my = a * sa + b * ca, X = x + (mx + SUN.x * Math.max(0, h)) * K, Y = y + (my * sq + SUN.y * Math.max(0, h)) * K, R = r * K * (j === KNODES - 1 && !STRANDS[i].coil ? 1.3 : 1); dark.moveTo(X + R, Y); dark.arc(X, Y, R, 0, 7); bits.push({ d: my * 0.342 + h * 0.94, i, j, f: 0 }); if (low || j > KNODES - 2) continue; const n = k + 3, turn = p.dir[k] * p.dir[n] + p.dir[k + 1] * p.dir[n + 1] + p.dir[k + 2] * p.dir[n + 2]; const m = turn < 0.95 ? 3 : turn < 0.988 ? 2 : 1, my2 = p.pos[n] * sa + p.pos[n + 2] * ca; for (let q = 1; q < m; q++) { const f = q / m; bits.push({ d: (my + (my2 - my) * f) * 0.342 + (h + (p.pos[n + 1] - h) * f) * 0.94, i, j, f }); } }
  }
  const heap = Math.round((low ? 20 : 34) * (0.35 + 0.65 * look.hp) * look.heap), T = look.time, M = wormRing();
  for (let n = 0; n < heap; n++) { const u = (n + 0.5) / heap, q = look.seed + n * 2.39996, R = 0.6 + 1.75 * Math.sqrt(u); bits.push({ d: Math.sin(q + p.yaw) * R * 0.342 * 0.8 + 0.12, i: -1, j: n, f: 0 }); }
  c.globalAlpha = ga * shade; c.fillStyle = '#000'; c.fill(dark); c.globalAlpha = ga; bits.sort((a, b) => a.d - b.d);
  const draw = (light: boolean) => {
    for (const { i, j, f } of bits) {
      if (i < 0) { if (!light) worm(c, look.ally ? null : M, x, y, j, heap, T, look.seed, p.size, low); continue; }
      const o = i * KNODES + j, k = o * 3, on = (v: Float32Array, q: number) => (f ? v[k + q] + (v[k + 3 + q] - v[k + q]) * f : v[k + q]), a = on(p.pos, 0), h = on(p.pos, 1), b = on(p.pos, 2), dx = on(p.dir, 0), dz = on(p.dir, 2), nx = on(p.back, 0), nz = on(p.back, 2), Tx = dx * ca - dz * sa, Ty = on(p.dir, 1), Tz = dx * sa + dz * ca, Ny = on(p.back, 1), Nx = nx * ca - nz * sa, Nz = nx * sa + nz * ca;
      const hx = Tx * Ny - Nx * Ty, hz = Tz * Ny - Nz * Ty, head = Math.atan2(hz, hx), slope = (Math.atan2(Ty, Ny) * 180) / Math.PI, H = head / TURN, hi = Math.round(H), hn = ((hi % S.n) + S.n) % S.n, r = p.rad[o], s = (r * K) / S.u, X = x + (a * ca - b * sa) * K, Y = y + ((a * sa + b * ca) * sq - h * LIFT) * K;
      if (!light && !low) { c.fillStyle = 'rgba(12,2,4,0.13)'; c.beginPath(); c.arc(X + SUN.x * r * K * 0.55, Y + SUN.y * r * K * 0.55, r * K * 1.08, 0, 7); c.fill(); } // it darkens what lies under it
      if (j === KNODES - 1 && !STRANDS[i].coil) {
        const pi = Math.max(0, Math.min(HEADP - 1, Math.round((slope - LOW) / STEP))), op = p.open[i], oi = op < 0.31 ? 0 : op < 0.75 ? 1 : 2, X2 = X + Tx * r * 0.9 * K, Y2 = Y + (Tz * sq - Ty * LIFT) * r * 0.9 * K;
        put(S.head, (oi * HEADP + pi) * S.n + hn, X2, Y2, s, (H - hi) * TURN); if (STRANDS[i].king) put(S.crown, pi * S.n + hn, X2, Y2, s, (H - hi) * TURN); continue;
      }
      put(S.ring, Math.max(0, Math.min(RINGP - 1, Math.round((slope - LOW) / STEP))) * S.n + hn, X, Y, s, (H - hi) * TURN);
    }
  };
  if (p.pale > 0) c.globalAlpha = ga * (1 - 0.25 * p.pale); draw(false); if (look.flash > 0 && !low) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = ga * Math.min(0.16, look.flash); draw(true); c.globalCompositeOperation = 'source-over'; } c.globalAlpha = ga;
}
/** One small worm of the heap, going round the giants' feet. */
function worm(c: CanvasRenderingContext2D, M: Img | null, x: number, y: number, n: number, of: number, t: number, seed: number, size: number, low: boolean) {
  const u = (n + 0.5) / of, k = ((n * 37) % 100) / 100, dir = n % 2 ? 1 : -1, q = seed + n * 2.39996 + t * (0.25 + k * 0.35) * dir, R = (0.6 + 1.75 * Math.sqrt(u)) * (1 + 0.07 * Math.sin(t * 2.4 + n)) * KING_PPM * size, N = low ? 7 : 11, len = (17 + k * 8) * size, a0 = q + dir * 1.5 + 0.6 * Math.sin(t * 1.3 + n), bend = (n % 5 === 4 ? dir : -dir) * (1.4 + ((n * 53) % 100) / 80), w = (4.4 + k * 1.5) * size;
  let px = 0, py = 0, mx = 0, my = 0; for (let j = 0; j < N; j++) { P[j * 2] = px; P[j * 2 + 1] = py; mx += px / N; my += py / N; const a = a0 + bend * (j / N - 0.5) + 0.5 * Math.sin(t * (6 + k * 3) + n - j * 8 / N); px += (Math.cos(a) * len) / N; py += (Math.sin(a) * len * 0.86) / N; }
  const cx = x + Math.cos(q) * R - mx, cy = y + Math.sin(q) * R * 0.86 - (1 - u) * 5 - my; for (let j = 0; j < N; j++) { P[j * 2] += cx; P[j * 2 + 1] += cy; }
  c.fillStyle = 'rgba(16,2,4,0.5)'; for (let j = 0; j < N; j += 2) { c.beginPath(); c.arc(P[j * 2] + 1.6, P[j * 2 + 1] + 3, w * 0.55, 0, 7); c.fill(); } string(c, M, P, N, w);
}
/** Rings along the points of a small worm, tail to head: x0, y0, x1 ... w = how thick it is in the middle. */
export function string(c: CanvasRenderingContext2D, M: Img | null, p: Float32Array, N: number, w: number) {
  for (let j = 0; j < N; j++) {
    const f = j / (N - 1), s = w * (f < 0.55 ? 0.42 + 1.05 * f : 1 - 0.45 * ((f - 0.55) / 0.45) ** 2) * FAT, i = Math.min(N - 2, j), X = p[j * 2], Y = p[j * 2 + 1];
    if (M) { const h = ((Math.round(Math.atan2(p[i * 2 + 3] - p[i * 2 + 1], p[i * 2 + 2] - p[i * 2]) / TURN) % S.n) + S.n) % S.n; c.drawImage(M, h * SM, 0, SM, SM, X - s / 2, Y - s / 2, s, s); } else { c.fillStyle = '#c934c4'; c.beginPath(); c.arc(X, Y, s * 0.4, 0, 7); c.fill(); }
  }
}
/** Hypnotized: the same pictures under the pink of every charmed unit. */
function dyed(im: Img): HTMLCanvasElement { const b = document.createElement('canvas'); b.width = im.width; b.height = im.height; const x = b.getContext('2d')!; x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-atop'; x.globalAlpha = 0.55; x.fillStyle = '#ff3fd2'; x.fillRect(0, 0, b.width, b.height); return b; }
