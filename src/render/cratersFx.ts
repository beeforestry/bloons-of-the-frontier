// DESTRUCTION step 2, on the map: craters seen from above. Each hole is a small height field (the same bowl the first-person ground
// gets), lit by the map's sun (tidebreakerArt.ts) with its own shadow, drawn once and kept. Which holes there are comes from the host.
import type { Game } from '../game/Game';
import { bowl, type Crater } from '../data/craters';

const hash = (x: number, y: number, s: number) => { let t = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); t = Math.imul(t ^ (t >>> 13), 1103515245); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const noise = (x: number, y: number, s: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v); return (hash(i, j, s) * (1 - p) + hash(i + 1, j, s) * p) * (1 - q) + (hash(i, j + 1, s) * (1 - p) + hash(i + 1, j + 1, s) * p) * q; };
/** Turned-up earth per map: dark and damp at the bottom, dry on the rim. */
export const SOIL: Record<string, [number, number, number]> = { morro: [118, 97, 72], tropical: [150, 129, 100] };
/** Towards the sun (map px, y down) and its height. */
const LX = -0.28, LY = -0.72, LZ = 0.63;

/** How far (bowl radii) the thrown-up earth reaches in the picture. */
export const REACH = 2.15;
/** One crater as an earth-coloured picture; k = pixels per metre. `flat` = without sun and shadow (the first-person ground has real light). */
export function craterArt(c: Crater, mapId: string, k: number, flat = false): HTMLCanvasElement { const s = craterSteps(c, mapId, k, flat); for (;;) { const r = s.next(); if (r.done) return r.value; } }
/** The same a few rows at a time, so first person doesn't stall while it is painted. */
export function* craterSteps(c: Crater, mapId: string, k: number, flat = false): Generator<void, HTMLCanvasElement> {
  const far = REACH, n = Math.ceil(c.r * far * k), W = n * 2 + 1, cv = document.createElement('canvas'); cv.width = cv.height = W;
  const q = cv.getContext('2d')!, im = q.createImageData(W, W), D = im.data, H = new Float32Array(W * W), soil = SOIL[mapId] ?? SOIL.morro, s = c.id * 7 + Math.round(c.x);
  const wob = Array.from({ length: 24 }, (_, i) => 0.93 + 0.14 * hash(i, 3, s)), ray = Array.from({ length: 48 }, (_, i) => 1.5 + 0.5 * hash(i, 9, s) ** 2);
  const ring = (t: number[], a: number) => { const f = ((a / 6.28319 + 1) % 1) * t.length, i = f | 0, u = f - i; return t[i % t.length] * (1 - u) + t[(i + 1) % t.length] * u; };
  const Q = new Float32Array(W * W), A = new Float32Array(W * W);
  for (let j = 0; j < W; j++) { if (j % 8 === 7) yield; for (let i = 0; i < W; i++) { const x = (i - n) / k, y = (j - n) / k, a = Math.atan2(y, x), d = Math.hypot(x, y) / c.r, m = j * W + i; Q[m] = d / ring(wob, a); A[m] = d / ring(ray, a);
    const lump = (noise(x * 2.1 + 40, y * 2.1 + 40, s) - 0.5) * 0.16 + (noise(x * 5 + 9, y * 5 + 9, s) - 0.5) * 0.09, near = Math.max(0, 1 - Math.max(0, d - 0.9) / 0.7); const b = bowl(Q[m], c.d); H[m] = -(b > 0 ? b * 1.45 : b * 2.4) + lump * near; } }
  for (let j = 1; j < W - 1; j++) { if (j % 8 === 7) yield; for (let i = 1; i < W - 1; i++) {
    const m = j * W + i, d = Q[m], al = A[m] < 0.6 ? 1 : Math.max(0, 1 - (A[m] - 0.6) / 0.46), grain = noise(i * 0.7, j * 0.7, s + 5), tuft = 0.5 * noise(i * 2.4 / k, j * 2.4 / k, s + 7) + 0.3 * noise(i * 6 / k, j * 6 / k, s + 8) + 0.2 * grain; let a = d < 0.98 ? 1 : Math.max(0, Math.min(1, (al * 1.55 - tuft * 1.05) * 1.7)); if (a <= 0.01) continue;
    const nx = (H[m - 1] - H[m + 1]) * k / 2, ny = (H[m - W] - H[m + W]) * k / 2, L = Math.hypot(nx, ny, 1); let lit = Math.max(0, (nx * LX + ny * LY + LZ) / L);
    let shade = 1; if (!flat) for (let t = 2; t < c.d * k * 1.6 + 3; t += 1.5) { const u = Math.round(i + LX * t * 1.3), v = Math.round(j + LY * t * 1.3); if (u < 0 || v < 0 || u >= W || v >= W) break; const over = H[v * W + u] - H[m] - (t * 1.02 * LZ) / k; if (over > 0) shade = Math.min(shade, 1 - Math.min(1, over * 9)); }
    lit = flat ? 0.92 : 0.36 + 1.0 * lit * (0.12 + 0.88 * shade); const deep = Math.max(0, 1 - d / 0.95), wet = 1 - (flat ? 0.26 : 0.42) * deep, burnt = 1 - 0.38 * Math.max(0, 1 - Math.abs(d - 0.32) / 0.55) * (0.5 + noise(i * 0.12, j * 0.12, s + 2)), e = lit * wet * burnt * (0.86 + 0.28 * grain);
    D[m * 4] = Math.min(255, soil[0] * e * 1.06); D[m * 4 + 1] = Math.min(255, soil[1] * e); D[m * 4 + 2] = Math.min(255, soil[2] * e * 0.96); D[m * 4 + 3] = 255 * a * (flat ? Math.min(1, Math.max(0, (1.82 - Math.hypot(i - n, j - n) / k / c.r) * 4)) : 1);
  } }
  q.putImageData(im, 0, 0); if (flat) return cv;
  // clods thrown out over the rim, each with its small shadow
  for (let i = 0, N = 14 + Math.round(c.r * 7); i < N; i++) { const a = hash(i, 1, s) * 6.283, d = c.r * (0.86 + 1.1 * hash(i, 2, s) ** 1.6), r = k * (0.05 + 0.17 * hash(i, 4, s) ** 2), x = n + Math.cos(a) * d * k, y = n + Math.sin(a) * d * k, t = 0.75 + 0.5 * hash(i, 5, s);
    q.fillStyle = 'rgba(18,12,6,0.42)'; q.beginPath(); q.ellipse(x + r * 0.35, y + r * 0.85, r * 1.05, r * 0.95, 0.3, 0, 7); q.fill(); q.fillStyle = `rgb(${soil.map((v, z) => Math.min(255, v * t * (z ? 0.94 : 1)) | 0).join()})`; q.beginPath(); q.ellipse(x, y, r, r * 0.8, a, 0, 7); q.fill(); q.fillStyle = `rgba(255,240,210,0.22)`; q.beginPath(); q.ellipse(x - r * 0.15, y - r * 0.25, r * 0.5, r * 0.4, a, 0, 7); q.fill(); }
  return cv;
}

export class CratersFx {
  /** smaller pictures on phones / low quality */ light = false;
  private art = new Map<number, { key: string; cv: HTMLCanvasElement; c: Crater; a: number; old?: HTMLCanvasElement }>(); private g: Game | null = null;
  drawn = 0;
  draw(q: CanvasRenderingContext2D, g: Game, dt: number, seen: (x: number, y: number, m: number) => boolean) {
    if (this.g !== g) { this.g = g; this.art.clear(); } const list = g.craters.list; if (!list.length && !this.art.size) return;
    const S = g.map.mpp ?? 0.05, k = this.light ? 9 : 15, here = new Set<number>(); this.drawn = 0; let made = 0;
    for (const c of list) { here.add(c.id); const key = c.r.toFixed(2) + ',' + c.x + ',' + c.y; let e = this.art.get(c.id);
      if ((!e || e.key !== key) && seen(c.x, c.y, 120) && made++ < 2) { const cv = craterArt(c, g.map.id, k); e = { key, cv, c: { ...c }, a: e ? 0.4 : 0 }; this.art.set(c.id, e); } }
    for (const [id, e] of this.art) { const on = here.has(id); e.a = on ? Math.min(1, e.a + dt * 5) : e.a - dt / 3; if (e.a <= 0 && !on) { this.art.delete(id); continue; } // grass grows back over a filled one
      if (!seen(e.c.x, e.c.y, 120)) continue; const w = (e.cv.width / k) / S; q.globalAlpha = Math.max(0, e.a); q.drawImage(e.cv, e.c.x - w / 2, e.c.y - w / 2, w, w); this.drawn++; }
    q.globalAlpha = 1;
  }
}
