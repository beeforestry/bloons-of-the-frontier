// Spent cartridge cases on the map (t272), seen from above: one small sheet made in code, every kind lying in 16 directions, lit by the map's sun, its
// shadow beside it. What lies still is stamped under everything that stands; what flies is drawn over it, its shadow below it on the ground.
import type { Game } from '../game/Game';
import { CASES, Case, fallOf, flyAt, type Fall } from '../game/casings';
import { SCALE } from '../core/scale';
import { LIFT, SUN, TIDE } from './tidebreakerArt';

/** Towards the sun (map px, y down) and its height, as for the tracks and craters. */
const LX = -0.28, LY = -0.72, LZ = 0.63, DIRS = 16, TAU = Math.PI * 2;
/** px of a cell of the sheet, and how long a case is in it; the far sheet is a quarter of that, for cases a few pixels long. */
const W = 80, LEN = 44, FAR = 4;
/** How many are drawn at most: normal, a slowed down game, a phone or a very slow one. */
const MOST = [700, 300, 160];
/** Brass; the AK's are lacquered steel. */
const METAL: Record<number, [number, number, number]> = { [Case.Steel]: [0.5, 0.36, 0.2] }, YELLOW: [number, number, number] = [0.88, 0.7, 0.34];

interface Sheet { near: HTMLCanvasElement; far: HTMLCanvasElement }
const sheets: (Sheet | null)[] = CASES.map(() => null);
/** After a GPU reset the sheets come back blank. */
export function clearCaseArt() { sheets.fill(null); }
/** How wide the case is (1 = its body) at `s` along it, 0 = its foot, 1 = its mouth. */
const girth = (s: number, neck: number) => (s < 0.045 ? 1.06 : s < 0.085 ? 0.84 : neck > 0.95 || s < 0.66 ? 1 : s < 0.76 ? 1 - ((s - 0.66) / 0.1) * (1 - neck) : neck);

/** Pictures of one kind, in every direction; `flying` has no shadow (it is far below). Exported for the check. */
export function paintCase(c: Case): { w: number; h: number; lying: Uint8ClampedArray; flying: Uint8ClampedArray } {
  const C = CASES[c], w = W * DIRS, lying = new Uint8ClampedArray(w * W * 4), flying = new Uint8ClampedArray(w * W * 4), L = LEN, R = Math.min(9, Math.max(5.2, (C.r / C.len) * L * 1.3)), [mr, mg, mb] = METAL[c] ?? YELLOW, SS = 2, hl = Math.hypot(LX, LY, LZ), lx = LX / hl, ly = LY / hl, lz = LZ / hl, hh = Math.hypot(lx, ly, lz + 1);
  for (let d = 0; d < DIRS; d++) { const a = (d / DIRS) * TAU, ux = Math.cos(a), uy = Math.sin(a), sx = SUN.x * R * 1.25, sy = SUN.y * R * 1.25;
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { let r = 0, g = 0, b = 0, al = 0, sh = 0;
      for (let v = 0; v < SS; v++) for (let u = 0; u < SS; u++) { const px = i + (u + 0.5) / SS - W / 2, py = j + (v + 0.5) / SS - W / 2;
        const along = px * ux + py * uy, s = along / L + 0.5, q = -px * uy + py * ux, rad = R * girth(s, C.neck);
        if (s >= 0 && s <= 1 && Math.abs(q) < rad) { const n = q / rad, nz = Math.sqrt(1 - n * n), nx = -uy * n, ny = ux * n, dif = Math.max(0, nx * lx + ny * ly + nz * lz), sp = Math.max(0, (nx * lx + ny * ly + nz * (lz + 1)) / hh) ** 46;
          const rz = 2 * nz * nz - 1, sky = rz > 0.15 ? 0.55 + 0.3 * rz : rz > -0.1 ? 0.95 : 0.16, groove = s > 0.045 && s < 0.085 ? 0.42 : 1, mouth = s > 0.97 ? 0.35 : 1, k = (0.16 + 0.5 * dif + 0.55 * sky) * groove * mouth; // what it mirrors: sky above, a bright horizon, the dark ground below
          r += Math.min(1, mr * k + sp * 0.95); g += Math.min(1, mg * k + sp * 0.88); b += Math.min(1, mb * k + sp * 0.66); al++; }
        const qx = px - sx, qy = py - sy, e = Math.max(-L / 2 + R * 0.6, Math.min(L / 2 - R * 0.6, qx * ux + qy * uy)), dist = Math.hypot(qx - e * ux, qy - e * uy); sh += Math.max(0, Math.min(1, (R * 1.25 - dist) / (R * 0.75))); }
      const N = SS * SS, k = (j * w + d * W + i) * 4, A = al / N, H = (sh / N) * 0.52; if (A > 0) { flying[k] = (r / al) * 255; flying[k + 1] = (g / al) * 255; flying[k + 2] = (b / al) * 255; flying[k + 3] = A * 255; }
      const o = A + H * (1 - A); if (o > 0) { const f = A / o; lying[k] = al ? (r / al) * 255 * f : 0; lying[k + 1] = al ? (g / al) * 255 * f : 0; lying[k + 2] = al ? (b / al) * 255 * f : 0; lying[k + 3] = o * 255; } } }
  return { w, h: W, lying, flying };
}
function sheet(c: Case): Sheet {
  const got = sheets[c]; if (got) return got; const p = paintCase(c), near = document.createElement('canvas'), far = document.createElement('canvas'); near.width = p.w; near.height = W * 2; const q = near.getContext('2d')!;
  for (const [i, px] of [p.lying, p.flying].entries()) { const im = q.createImageData(p.w, W); im.data.set(px); q.putImageData(im, 0, i * W); }
  const half = document.createElement('canvas'); half.width = p.w / 2; half.height = W; const h = half.getContext('2d')!; h.drawImage(near, 0, 0, half.width, half.height); far.width = p.w / FAR; far.height = (W * 2) / FAR; far.getContext('2d')!.drawImage(half, 0, 0, far.width, far.height); // (in two steps, so nothing flickers when it is small)
  return (sheets[c] = { near, far });
}

const fall = {} as Fall, at = { d: 0, z: 0 };
export class CasingsFx {
  /** 0 normal, 1 slowed down, 2 phone or very slow */ level = 0; /** how many were drawn lying, and flying */ drawn = 0; flying = 0;
  private air: number[] = [];
  /** Those that lie still; the others are kept for `over`. `px` = screen px per map px. */
  ground(c: CanvasRenderingContext2D, g: Game, px: number, x0: number, y0: number, x1: number, y1: number) {
    const B = g.brass; this.drawn = 0; this.air.length = 0; if (!B.n) return; let left = MOST[this.level], fresh = false; const ga = c.globalAlpha, sm = c.imageSmoothingEnabled; c.imageSmoothingEnabled = true;
    for (let i = B.n - 1, end = Math.max(0, B.n - B.cap); i >= end && left > 0; i--) { const j = i % B.cap; if (!B.big[j]) continue; const x = B.mx[j], y = B.my[j], k = B.k[j], m = k * 5; if (x < x0 - m || x > x1 + m || y < y0 - m || y > y1 + m) continue;
      const kind = B.kind[j] as Case, C = CASES[kind], len = C.px * SCALE.sprite, on = len * px; if (on < 1.3) continue; const f = B.fade(i); if (f < 0.03) continue;
      const t = B.time - B.at[j]; fallOf(B.up[j], B.v[j], B.vz[j], C.hop, fall); left--; if (t < fall.rest) { this.air.push(i); continue; }
      const X = x + Math.cos(B.way[j]) * fall.far * k, Y = y + Math.sin(B.way[j]) * fall.far * k * TIDE.squash; if (B.sinks(j, X, Y)) continue;
      if (!sheets[kind]) { if (fresh) continue; fresh = true; } const s = sheet(kind), cell = (len / LEN) * W, n = ((Math.round((B.ang[j] / TAU) * DIRS) % DIRS) + DIRS) % DIRS, far = cell * px < W / 2.5, w = far ? W / FAR : W;
      c.globalAlpha = ga * f; c.drawImage(far ? s.far : s.near, n * w, 0, w, w, X - cell / 2, Y - cell / 2, cell, cell); this.drawn++; }
    c.globalAlpha = ga; c.imageSmoothingEnabled = sm;
  }
  /** Those in the air, over whatever stands there; `night` = how dark it is, 0..1 (the dark is laid under them). */
  over(c: CanvasRenderingContext2D, g: Game, night = 0) {
    const B = g.brass; this.flying = this.air.length; if (!this.flying) return; const ga = c.globalAlpha;
    for (const i of this.air) { const j = i % B.cap, kind = B.kind[j] as Case, C = CASES[kind], k = B.k[j], t = B.time - B.at[j]; fallOf(B.up[j], B.v[j], B.vz[j], C.hop, fall); flyAt(fall, t, B.up[j], B.v[j], B.vz[j], C.hop, at);
      const X = B.mx[j] + Math.cos(B.way[j]) * at.d * k, Y = B.my[j] + Math.sin(B.way[j]) * at.d * k * TIDE.squash, H = at.z * k, len = C.px * SCALE.sprite, r = len * 0.17, a = B.ang[j] + B.spin[j] * (fall.rest - t), tip = Math.max(0.35, Math.abs(Math.cos(a * 0.7 - B.ang[j] * 0.7))); // end over end: now longer, now shorter
      if ((t > fall.t1 && B.sinks(j, X, Y)) || (B.up[j] > 5 && at.z > B.up[j] - 1.4)) continue; // (still under the helicopter)
      const s = sheet(kind), cell = (len / LEN) * W; c.globalAlpha = ga * 0.34; c.fillStyle = '#0c0a08'; c.beginPath(); c.ellipse(X + SUN.x * H * LIFT, Y + SUN.y * H * LIFT, (len / 2) * tip, r, a, 0, TAU); c.fill();
      c.save(); c.globalAlpha = ga * (1 - 0.45 * night); c.translate(X, Y - H * LIFT); c.rotate(a); c.scale(tip, 1); c.drawImage(s.near, 0, W, W, W, -cell / 2, -cell / 2, cell, cell); c.restore(); }
    c.globalAlpha = ga;
  }
}
