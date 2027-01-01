// t288: the shape of a tunnel, in metres, shared by the rules, the map and the first-person ground. A straight bore under the grass: an open
// ramp cut at each end, and between them a timbered passage with the ground whole above it. One spot on the map then has two levels.
import type { MapDef } from './maps';

export interface Tunnel { id: number; /** the first mouth (map px) and the way it runs (radians) */ x: number; y: number; a: number; /** mouth to mouth (m) */ len: number }
export const TUNNEL = {
  /** half the width, how far the floor lies under the grass, headroom, and how long each open ramp is (m) */ w: 1.3, deep: 3.05, head: 2.4, ramp: 4.8,
  /** the lengths it tries, longest first */ lens: [30, 26, 22, 18, 16], /** how far it may turn from the way you look (rad) */ turn: [0, 0.12, -0.12, 0.26, -0.26, 0.42, -0.42],
  /** the least and the most ground over the passage's floor */ min: 2.85, max: 4.7, /** dry: the floor stays this far over the sea */ dry: 0.5,
  /** how many there can be, and the metres between two of them */ cap: 3, apart: 3.5,
  /** price in survival (stars) */ cost: 400, /** two holes this far apart (m) join under a really heavy blast */ join: [17, 34] as const, joinDmg: 900,
  /** a body wider than this (m) does not fit in; standing on one this long (s), it breaks through */ fit: 0.95, heavy: 2.2, /** share of full health a cave-in costs those inside */ bury: 0.3,
};
/** Along (t) and across (s) a tunnel, in metres. */
export function along(q: Tunnel, x: number, y: number, S: number): { t: number; s: number } { const dx = (x - q.x) * S, dy = (y - q.y) * S, c = Math.cos(q.a), n = Math.sin(q.a); return { t: dx * c + dy * n, s: dy * c - dx * n }; }
/** Map px of a spot t metres along and s across. */
export function spot(q: Tunnel, t: number, s: number, S: number) { const c = Math.cos(q.a), n = Math.sin(q.a); return { x: q.x + (t * c - s * n) / S, y: q.y + (t * n + s * c) / S }; }
/** How deep an open ramp is t metres along (0 = not in a ramp). */
export function rampAt(q: Tunnel, t: number): number { const d = t < TUNNEL.ramp ? t : q.len - t; return d <= 0 || d >= TUNNEL.ramp || (t >= TUNNEL.ramp && t <= q.len - TUNNEL.ramp) ? 0 : (d / TUNNEL.ramp) * TUNNEL.deep; }
export const covered = (q: Tunnel, t: number) => t >= TUNNEL.ramp && t <= q.len - TUNNEL.ramp;
/** The passage's floor t metres along: straight from one ramp's foot to the other's. `ground` = the height of the untouched ground. */
export function floorAt(q: Tunnel, t: number, S: number, ground: (x: number, y: number) => number): number {
  const a = spot(q, TUNNEL.ramp, 0, S), b = spot(q, q.len - TUNNEL.ramp, 0, S), k = Math.min(1, Math.max(0, (t - TUNNEL.ramp) / (q.len - 2 * TUNNEL.ramp))), h0 = ground(a.x, a.y), h1 = ground(b.x, b.y); return h0 + (h1 - h0) * k - TUNNEL.deep;
}
/** How far open ramps lower the ground here. */
export function trenchAt(list: readonly Tunnel[], x: number, y: number, S: number): number { for (const q of list) { const { t, s } = along(q, x, y, S); if (Math.abs(s) <= TUNNEL.w && t > 0 && t < q.len) return rampAt(q, t); } return 0; }
/** The tunnel whose covered part runs under this spot. */
export function over(list: readonly Tunnel[], x: number, y: number, S: number): { q: Tunnel; t: number } | null { for (const q of list) { const { t, s } = along(q, x, y, S); if (Math.abs(s) <= TUNNEL.w && covered(q, t)) return { q, t }; } return null; }
export const mppOf = (m: MapDef) => m.mpp ?? 0.05;
