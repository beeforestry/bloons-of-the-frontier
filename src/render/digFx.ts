// t300: a Changa's digging on the map: the earth that heaves up over it and sinks again, the cracks where it will come up, and the clods that fly when it does. Rules: game/digger.ts.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { buried, DIG } from '../game/digger';
import { LIFT, SUN } from './tidebreakerArt';

const TAU = Math.PI * 2, KINDS = 6, PX = 96, { sin, cos, min, max, PI } = Math;
type See = (x: number, y: number, pad?: number) => boolean;
let mounds: HTMLCanvasElement[] | null = null;
function dice(n: number) { let s = n * 9301 + 49297; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }
/** A few heaps of broken earth from above, made once: a shadow down the sun's way, a dark bed, and clods with a lit and a dark side. */
function make(): HTMLCanvasElement[] {
  const L = Math.atan2(SUN.y, SUN.x); return Array.from({ length: KINDS }, (_, n) => {
    const c = document.createElement('canvas'), x = (c.width = c.height = PX, c.getContext('2d')!), R = dice(n + 3), m = PX / 2; x.translate(m, m);
    const blob = (r: number, rough: number, k = 14) => { x.beginPath(); for (let i = 0; i <= k; i++) { const a = (i / k) * TAU, q = r * (1 - rough * R()); x[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q * 0.94); } x.closePath(); };
    x.save(); x.translate(cos(L) * 6, sin(L) * 6); x.fillStyle = 'rgba(20,14,8,0.34)'; blob(34, 0.2); x.fill(); x.restore();
    const g = x.createRadialGradient(-cos(L) * 12, -sin(L) * 12, 2, 0, 0, 34); g.addColorStop(0, '#9a7448'); g.addColorStop(0.55, '#74512f'); g.addColorStop(1, '#4c321c'); x.fillStyle = g; blob(32, 0.24); x.fill();
    const clods = Array.from({ length: 30 }, () => { const a = R() * TAU, d = 35 * Math.sqrt(R()); return { X: cos(a) * d, Y: sin(a) * d * 0.94, r: 2.4 + R() * (d < 20 ? 7 : 4.4), t: R() }; }).sort((p, q) => q.X * cos(L) + q.Y * sin(L) - p.X * cos(L) - p.Y * sin(L));
    for (const q of clods) {
      const k = 5 + Math.floor(R() * 3), P = Array.from({ length: k }, (_, i) => { const a = ((i + R() * 0.6) / k) * TAU, d = q.r * (0.75 + 0.35 * R()); return [cos(a) * d, sin(a) * d] as const; }), path = (dx: number, dy: number) => { x.beginPath(); P.forEach(([X, Y], i) => x[i ? 'lineTo' : 'moveTo'](q.X + X + dx, q.Y + Y + dy)); x.closePath(); }, l = 96 + q.t * 52;
      path(cos(L) * q.r * 0.45, sin(L) * q.r * 0.45); x.fillStyle = 'rgba(24,15,8,0.5)'; x.fill(); path(0, 0); x.fillStyle = `rgb(${l * 0.86 | 0},${l * 0.62 | 0},${l * 0.38 | 0})`; x.fill();
      x.save(); path(0, 0); x.clip(); path(-cos(L) * q.r * 0.5, -sin(L) * q.r * 0.5); x.fillStyle = `rgba(${l + 62 | 0},${l * 0.95 + 30 | 0},${l * 0.62 + 18 | 0},0.62)`; x.fill(); x.restore();
    }
    return c;
  });
}
const pic = (n: number) => (mounds ??= make())[((n % KINDS) + KINDS) % KINDS];
/** Under everybody's feet: old heaps, and where the ground opens. `k` = how large things stand on the map. */
export function digGround(c: CanvasRenderingContext2D, g: Game, see: See, k: number) {
  for (const h of g.diggers.heaps) {
    const t = g.time - h.at; if (t < 0 || !see(h.x, h.y, 40)) continue; const up = min(1, t / 0.16), left = min(1, (DIG.last - t) / 1.6), s = (30 * h.k * k * (0.55 + 0.45 * up) * (1 - 0.12 * min(1, t / DIG.last))); c.save(); c.globalAlpha = max(0, left) * 0.96; c.translate(h.x, h.y); c.rotate(((h.n * 2.4) % 1.2) - 0.6); if (h.n & 1) c.scale(-1, 1); c.drawImage(pic(h.n), -s, -s, s * 2, s * 2); c.restore();
  }
  for (const e of g.enemies) { const m = e.alive ? g.diggers.mark(e) : null; if (m && see(m.x, m.y, 90)) cracks(c, g, e, m, k); }
}
function cracks(c: CanvasRenderingContext2D, g: Game, e: Enemy, m: { x: number; y: number; r: number; k: number; now: boolean }, k: number) {
  const R = dice(e.uid), r = max(30 * k, m.r), q = m.now ? 0.45 + 0.55 * m.k : 0.4, n = 9, shake = m.now && !g.reduceFlash ? 1.3 * m.k : 0; c.save(); c.translate(m.x + sin(g.time * 61) * shake, m.y + cos(g.time * 53) * shake); c.scale(1, 0.94); c.lineJoin = c.lineCap = 'round';
  const col = m.now ? '255,64,40' : '255,184,70', gr = c.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(${col},${m.now ? 0.14 + 0.26 * m.k : 0.1})`); gr.addColorStop(1, `rgba(${col},0.05)`); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  for (const pass of [0, 1]) for (let i = 0, S = dice(e.uid + 7); i < n; i++) { const a0 = (i / n) * TAU + S() * 0.5; let a = a0, x = 0, y = 0; c.beginPath(); c.moveTo(0, 0); const len = r * q * (0.7 + 0.35 * S()); for (let j = 1; j <= 4; j++) { a += (S() - 0.5) * 0.9; x += (cos(a) * len) / 4; y += (sin(a) * len) / 4; c.lineTo(x, y); } c.strokeStyle = pass ? 'rgba(30,18,10,0.92)' : 'rgba(232,206,160,0.5)'; c.lineWidth = (pass ? 3.2 : 5.4) * k * (0.7 + 0.5 * m.k); c.stroke(); } void R;
  c.setLineDash(m.now ? [] : [9, 8]); c.lineDashOffset = -g.time * 10; c.strokeStyle = `rgba(${col},0.9)`; c.lineWidth = 2.6 * k; c.beginPath(); c.arc(0, 0, r * (m.now ? 1 : 0.94), 0, TAU); c.stroke(); c.setLineDash([]); if (m.now) { c.lineWidth = 2 * k; c.globalAlpha = 0.9; c.beginPath(); c.arc(0, 0, r * (1.55 - 0.55 * m.k), 0, TAU); c.stroke(); } c.restore();
}
/** One that is down there, or nearly: the earth heaves over it. Drawn where it would stand; `w` = how wide it is. */
export function digMound(c: CanvasRenderingContext2D, g: Game, e: Enemy, w: number) {
  const d = e.dig!, z = g.diggers.depth(e), low = buried(e), t = g.time + e.uid, big = low ? (d.s === 'crack' ? 1.25 + 0.3 * sin(t * 40) * (d.t / d.dur) : 1.12 + 0.07 * sin(t * 17)) : 0.55 + 0.7 * z, s = w * 0.62 * big; c.save(); c.globalAlpha *= low ? 1 : min(1, z * 1.6);
  const a = e.ang; c.translate(e.x, e.y - 3 * LIFT); c.rotate(a * 0.0 + sin(t * 23) * 0.05); c.drawImage(pic(Math.floor(t * (low ? 7 : 10))), -s, -s, s * 2, s * 2); c.globalAlpha *= 0.95; c.drawImage(pic(Math.floor(t * 5) + 2), -s * 0.62 + cos(a) * s * 0.3, -s * 0.62 + sin(a) * s * 0.3, s * 1.24, s * 1.24); c.restore();
  if (e.maxHp > 1 && low && e.hp < e.maxHp) { /* (how hurt it is shows again once it is up) */ } void PI;
}
