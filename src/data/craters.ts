// DESTRUCTION step 2: the shape of a crater, in metres, shared by the rules, the map and the first-person ground.
// A bowl with a low rim of thrown-up earth. It is shallow enough to walk through everywhere (never steeper than CLIMB in terrain.ts).
export interface Crater { id: number; /** map px */ x: number; y: number; /** the bowl's radius and depth (m) */ r: number; d: number }
export const CRATER = {
  /** a blast this wide (px) and this strong digs one */ minR: 66, minDmg: 45,
  /** bowl radius (m) = base + blast radius (m) * k */ base: 0.6, k: 0.24, small: 1.9, big: 5.2,
  /** depth = this share of the radius */ deep: 0.26, maxDeep: 1.35, /** no hole shallower than this, and its floor stays this far above the water */ shallow: 0.3, dry: 0.2,
  /** how many the ground keeps: the oldest is filled in first */ cap: 24,
  /** seconds between two new holes from ordinary shells */ every: 0.5,
  /** the rim's height (share of the depth), and where the ground is level again (bowl radii) */ rim: 0.17, edge: 1.5,
};
/** How far below the old ground you are, q bowl radii from the middle of a crater d deep (negative = up on the rim). */
export function bowl(q: number, d: number): number {
  if (q >= CRATER.edge) return 0; const u = (q - 1.06) / 0.17, end = Math.min(1, (CRATER.edge - q) / 0.2);
  return d * ((q < 1 ? 1 - Math.pow(q, 2.4) : 0) - CRATER.rim * Math.exp(-u * u) * end);
}
/** The dent (m) all craters together make at map px (x, y). */
export function dentAt(list: readonly Crater[], x: number, y: number, mpp: number): number {
  let s = 0; for (const c of list) { const dx = x - c.x, dy = y - c.y, R = (c.r * CRATER.edge) / mpp; if (dx > R || dx < -R || dy > R || dy < -R) continue; s += bowl((Math.hypot(dx, dy) * mpp) / c.r, c.d); }
  return s;
}
/** Radius (m) of the hole a blast of radius r (px) leaves, 0 = too weak for one. */
export function craterR(r: number, dmg: number, mpp: number): number {
  return r < CRATER.minR || dmg < CRATER.minDmg ? 0 : Math.min(CRATER.big * 0.86, CRATER.base + r * mpp * CRATER.k);
}
