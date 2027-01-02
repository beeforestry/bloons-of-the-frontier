// t300: a Changa's digging on the map: the earth that heaves up over it and sinks again, the cracks where it will come up, and the clods that fly when it does. Rules: game/digger.ts.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { buried, DIG } from '../game/digger';
import { LIFT } from './tidebreakerArt';
import { lazyImg } from './sprites';

const TAU = Math.PI * 2, KINDS = 4, PX = 168, { sin, cos, min, max } = Math;
type See = (x: number, y: number, pad?: number) => boolean;
function dice(n: number) { let s = n * 9301 + 49297; return () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff); }
/** Heaps of broken earth, each with its shadow (art_src/topdown/heap.py): four in one picture, fetched when the first Changa shows up. The sun stays where it is: they are mirrored or swapped, never turned. */
function heap(c: CanvasRenderingContext2D, n: number, s: number) { const im = lazyImg('top/dig_heaps'); if (!im) return; c.drawImage(im, ((n % KINDS) + KINDS) % KINDS * PX, 0, PX, PX, -s, -s, s * 2, s * 2); }
/** Under everybody's feet: old heaps, and where the ground opens. `k` = how large things stand on the map. */
export function digGround(c: CanvasRenderingContext2D, g: Game, see: See, k: number) {
  for (const h of g.diggers.heaps) {
    const t = g.time - h.at; if (t < 0 || !see(h.x, h.y, 40)) continue; const up = min(1, t / 0.16), left = min(1, (DIG.last - t) / 1.6), s = (30 * h.k * k * (0.55 + 0.45 * up) * (1 - 0.12 * min(1, t / DIG.last))); c.save(); c.globalAlpha = max(0, left) * 0.96; c.translate(h.x, h.y); c.rotate(((h.n * 2.4) % 0.7) - 0.35); heap(c, h.n * 3 + (h.n >> 2), s * 1.25); c.restore();
  }
  for (const e of g.enemies) { if (e.data.digger) lazyImg('top/dig_heaps'); const m = e.alive ? g.diggers.mark(e) : null; if (m && see(m.x, m.y, 90)) cracks(c, g, e, m, k); }
}
function cracks(c: CanvasRenderingContext2D, g: Game, e: Enemy, m: { x: number; y: number; r: number; k: number; now: boolean }, k: number) {
  const r = max(30 * k, m.r), q = m.now ? 0.45 + 0.55 * m.k : 0.4, n = 9, shake = m.now && !g.reduceFlash ? 1.3 * m.k : 0; c.save(); c.translate(m.x + sin(g.time * 61) * shake, m.y + cos(g.time * 53) * shake); c.scale(1, 0.94); c.lineJoin = c.lineCap = 'round';
  const col = m.now ? '255,64,40' : '255,184,70', gr = c.createRadialGradient(0, 0, 0, 0, 0, r); gr.addColorStop(0, `rgba(${col},${m.now ? 0.14 + 0.26 * m.k : 0.1})`); gr.addColorStop(1, `rgba(${col},0.05)`); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
  for (const pass of [0, 1]) for (let i = 0, S = dice(e.uid + 7); i < n; i++) { const a0 = (i / n) * TAU + S() * 0.5; let a = a0, x = 0, y = 0; c.beginPath(); c.moveTo(0, 0); const len = r * q * (0.7 + 0.35 * S()); for (let j = 1; j <= 4; j++) { a += (S() - 0.5) * 0.9; x += (cos(a) * len) / 4; y += (sin(a) * len) / 4; c.lineTo(x, y); } c.strokeStyle = pass ? 'rgba(30,18,10,0.92)' : 'rgba(190,160,118,0.34)'; c.lineWidth = (pass ? 3.2 : 5.4) * k * (0.7 + 0.5 * m.k); c.stroke(); }
  c.setLineDash(m.now ? [] : [9, 8]); c.lineDashOffset = -g.time * 10; c.strokeStyle = `rgba(${col},0.9)`; c.lineWidth = 2.6 * k; c.beginPath(); c.arc(0, 0, r * (m.now ? 1 : 0.94), 0, TAU); c.stroke(); c.setLineDash([]); if (m.now) { c.lineWidth = 2 * k; c.globalAlpha = 0.9; c.beginPath(); c.arc(0, 0, r * (1.55 - 0.55 * m.k), 0, TAU); c.stroke(); } c.restore();
}
/** One that is down there, or nearly: the earth heaves over it. Drawn where it would stand; `w` = how wide it is. */
export function digMound(c: CanvasRenderingContext2D, g: Game, e: Enemy, w: number) {
  const d = e.dig!, z = g.diggers.depth(e), low = buried(e), t = g.time + e.uid, big = low ? (d.s === 'crack' ? 0.86 + 0.12 * sin(t * 40) * (d.t / d.dur) : 1.12 + 0.07 * sin(t * 17)) : 0.55 + 0.7 * z, s = w * 0.62 * big; c.save(); c.globalAlpha *= low ? 1 : min(1, z * 1.6);
  const a = e.ang; c.translate(e.x, e.y - 3 * LIFT); c.rotate(sin(t * 23) * 0.05); heap(c, e.uid + Math.floor(t * 4), s * 1.2); c.translate(cos(a) * s * 0.3, sin(a) * s * 0.3); heap(c, e.uid + 2 + Math.floor(t * 5), s * 0.8); c.restore();
}
