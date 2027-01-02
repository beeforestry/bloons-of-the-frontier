// t291 the fog of a Fog Hunt on the map (rules: game/fogRound.ts): a low-resolution sheet of drifting fog over everything, with a soft clearing round each of
// the team, the towers and the base, and out in it only the red eyes of whoever comes near. No download: the swirls are made here, once.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { HUNT_FOG, type FogRound } from '../game/fogRound';

const K = 6, N = 256; // one pixel of the sheet = this many on the screen; size of the swirl tile
let tile: HTMLCanvasElement | null = null, hole: HTMLCanvasElement | null = null, eye: HTMLCanvasElement | null = null;
const canvas = (w: number, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
function art() {
  tile = canvas(N); const c = tile.getContext('2d')!, im = c.createImageData(N, N), d = im.data; // soft noise that repeats, several sizes of it
  const grid = (n: number, s: number) => { const v: number[] = []; let q = s; for (let i = 0; i < n * n; i++) { q = (q * 1103515245 + 12345) & 0x7fffffff; v.push(q / 0x7fffffff); } const f = (t: number) => t * t * (3 - 2 * t); return (x: number, y: number) => { const X = x * n, Y = y * n, i = Math.floor(X), j = Math.floor(Y), a = f(X - i), b = f(Y - j), at = (p: number, r: number) => v[((r + n) % n) * n + ((p + n) % n)]; return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b; }; };
  const A = grid(4, 7), B = grid(9, 21), C = grid(19, 5), D = grid(40, 99);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, n = A(u, v) * 0.42 + B(u, v) * 0.3 + C(u, v) * 0.18 + D(u, v) * 0.1, i = (y * N + x) * 4, t = Math.max(0, Math.min(1, (n - 0.28) / 0.44)); d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = 255 * t; }
  c.putImageData(im, 0, 0);
  const soft = (stops: [number, string][], s = 128) => { const q = canvas(s), x = q.getContext('2d')!, g = x.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2); for (const [p, col] of stops) g.addColorStop(p, col); x.fillStyle = g; x.fillRect(0, 0, s, s); return q; };
  hole = soft([[0, 'rgba(0,0,0,1)'], [0.5, 'rgba(0,0,0,0.96)'], [0.72, 'rgba(0,0,0,0.66)'], [0.88, 'rgba(0,0,0,0.2)'], [1, 'rgba(0,0,0,0)']]);
  eye = soft([[0, 'rgba(255,238,210,1)'], [0.17, 'rgba(255,120,64,1)'], [0.3, 'rgba(240,28,10,0.95)'], [0.5, 'rgba(150,8,2,0.5)'], [1, 'rgba(60,0,0,0)']], 48); // (a dark rim, so that they also show on pale fog by day)
}

export class FogMap {
  private cv = canvas(8); private c = this.cv.getContext('2d')!; private t = 0;
  /** Draw it over the view rectangle (map px). `night` 0..1; `thin`: a player of the hive sees through most of it. */
  draw(c: CanvasRenderingContext2D, g: Game, f: FogRound, x0: number, y0: number, x1: number, y1: number, screenW: number, dt: number, night: number, thin: boolean) {
    if (!f.any) return; if (!tile) art(); this.t += dt;
    const W = x1 - x0, w = Math.max(48, Math.round(screenW / K)), h = Math.max(27, Math.round((w * (y1 - y0)) / Math.max(1, W))), q = this.c, k = w / Math.max(1, W), m = 1 / (g.map.mpp ?? 0.05);
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
    const mix = (a: number, b: number) => Math.round(a + (b - a) * night), e = f.k * f.k * (3 - 2 * f.k);
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.globalAlpha = 1; q.clearRect(0, 0, w, h); q.fillStyle = `rgb(${mix(150, 34)},${mix(158, 42)},${mix(164, 56)})`; q.fillRect(0, 0, w, h);
    for (const [size, vx, vy, a, L] of [[95, 2.6, 0.9, 0.55, 1], [42, -1.7, 1.5, 0.4, 1], [60, 1.2, -1.9, 0.45, 0]] as const) { // pale swirls and dark gaps, drifting past each other
      const s = size * m * k / N, ox = ((this.t * vx * m - x0) * k) / s, oy = ((this.t * vy * m - y0) * k) / s, p = q.createPattern(L ? tile! : dark(), 'repeat')!; q.globalAlpha = a * (L ? 1 - 0.72 * night : 1); q.setTransform(s, 0, 0, s, 0, 0); q.translate(ox % N, oy % N); q.fillStyle = p; q.fillRect(-N * 2, -N * 2, w / s + N * 4, h / s + N * 4);
    }
    q.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-out';
    const R = Math.min(f.sight, HUNT_FOG.sightM * 2 * m) * 1.28, cut = (x: number, y: number, r: number) => { r *= 1 + 0.03 * Math.sin(this.t * 0.9 + x * 0.01); if (x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1) q.drawImage(hole!, x - r, y - r, r * 2, r * 2); };
    for (const o of f.watchers()) cut(o.x, o.y, R); for (const b of g.buildings) cut(b.x, b.y, (b.isHQ ? 12 : 8) * m); // (the building itself: nobody keeps watch from it, so no bug shows there either)
    for (const s of g.overrun?.stations ?? []) cut(s.x, s.y, 7 * m);
    c.save(); c.globalAlpha = (thin ? 0.35 : 0.94) * e; c.imageSmoothingEnabled = true; c.drawImage(this.cv, x0, y0, W, y1 - y0); c.restore();
  }
  /** The eyes, over the fog. `r` = how big this kind is drawn (px). */
  eyes(c: CanvasRenderingContext2D, g: Game, f: FogRound, lost: Enemy[], time: number) {
    if (!lost.length || !eye) return; const L = f.watchers(), m = 1 / (g.map.mpp ?? 0.05); c.save();
    for (const e of lost) {
      const a = f.eyes(e, L); if (a < 0.03 || (time * 0.31 + e.uid * 0.37) % 1 > 0.965) continue; const d = Math.max(e.data.radius * 0.5, 0.45 * m), w = Math.max(3.2, 0.34 * m) * 2, gap = Math.max(2.4, 0.24 * m), dx = Math.cos(e.ang), dy = Math.sin(e.ang); c.globalAlpha = a;
      for (const s of [-1, 1]) c.drawImage(eye, e.x + dx * d - dy * gap * s - w, e.y + dy * d + dx * gap * s - w, w * 2, w * 2);
    }
    c.restore();
  }
}
let shade: HTMLCanvasElement | null = null;
/** The same swirls in the dark of the gaps. */
function dark() { if (shade) return shade; shade = canvas(N); const c = shade.getContext('2d')!; c.drawImage(tile!, 0, 0); c.globalCompositeOperation = 'source-in'; c.fillStyle = '#4a555e'; c.fillRect(0, 0, N, N); return shade; }
