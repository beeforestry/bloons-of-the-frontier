// TARGETING SYSTEM: BTD-style priorities shared by towers, troops and garrisons.
import { TargetingMode, type Vec } from '../core/types';
import { dist2 } from '../core/math';
import type { Enemy } from '../entities/Enemy';

/** HQ position for 'Closest to HQ' targeting (set by Game on construction). */
let HQ_POS: Vec = { x: 0, y: 0 };
export function setHQ(p: Vec) { HQ_POS = { x: p.x, y: p.y }; }

export interface TargetFilter { hitsAir: boolean; hitsGround: boolean; antiAir?: boolean; exclude?: Set<Enemy>; see?: (e: Enemy) => boolean }
/** Can this source hit e at all? Aircraft (air) need anti-air; other flyers need hitsAir. */
export function canHit(e: Enemy, f: { hitsAir?: boolean; hitsGround?: boolean; antiAir?: boolean }): boolean {
  if (e.data.air) return !!f.antiAir;
  return e.data.flying ? f.hitsAir !== false : f.hitsGround !== false;
}

/** t285: false = a Beekeeper's smoke is between them: in it a bug is only seen from close by (game/veil.ts). */
export const seen = (e: Enemy, from: Vec) => !e.veil || dist2(e, from) <= e.veil;

export function inRange(enemies: Enemy[], origin: Vec, range: number, f: TargetFilter): Enemy[] {
  // An enemy counts as in range when any part of its body is inside the circle.
  return enemies.filter((e) => e.alive && e.targetable && canHit(e, f) &&
    !f.exclude?.has(e) && dist2(e, origin) <= (range + e.data.radius) ** 2 && seen(e, origin) && (!f.see || f.see(e)));
}

export function pickTarget(enemies: Enemy[], origin: Vec, range: number, mode: TargetingMode, f: TargetFilter): Enemy | null {
  let best: Enemy | null = null, score = -Infinity;
  for (const e of enemies) { // t258: the same test as inRange, distance first and without a list for every shot of every tower
    const dx = e.x - origin.x, dy = e.y - origin.y, R = range + e.data.radius;
    if (!(dx * dx + dy * dy <= R * R) || !e.alive || !e.targetable || (e.veil && dx * dx + dy * dy > e.veil) || !canHit(e, f) || f.exclude?.has(e)) continue;
    let s: number;
    switch (mode) {
      case TargetingMode.First: s = -e.remaining; break;
      case TargetingMode.Last: s = e.remaining; break;
      case TargetingMode.Strong: s = e.strength * 1e4 - e.remaining; break;
      case TargetingMode.Weak: s = -(e.hp + e.shield) * 1e4 - e.remaining; break;
      case TargetingMode.Close: s = -dist2(e, origin); break;
      case TargetingMode.HQ: s = -dist2(e, HQ_POS); break;
      default: s = -e.remaining;
    }
    if (s > score && (!f.see || f.see(e))) { score = s; best = e; }
  }
  return best;
}

/** Up to n distinct targets in priority order (multishot / garrisons). */
export function pickTargets(enemies: Enemy[], origin: Vec, range: number, mode: TargetingMode, f: TargetFilter, n: number): Enemy[] {
  const out: Enemy[] = [], ex = new Set<Enemy>(f.exclude ?? []);
  for (let i = 0; i < n; i++) {
    const t = pickTarget(enemies, origin, range, mode, { ...f, exclude: ex });
    if (!t) break;
    out.push(t); ex.add(t);
  }
  return out;
}
