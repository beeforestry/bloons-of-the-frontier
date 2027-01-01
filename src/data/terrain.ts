// Heightfield terrain (t40, Tropical Island). Shared height function: the 3D Possess view uses it
// for the ground mesh AND for every unit, enemy, tower, prop and the camera, so all of them sit on
// the same surface. The 2D sim is unaffected (balloons follow the same lane polyline).
import type { MapDef, TerrainDef } from './maps';
import { TUNNEL, along, covered, floorAt, over, trenchAt, type Tunnel } from './tunnels';

const cache = new WeakMap<TerrainDef, Float32Array>();
/** Decoded heights (metres), row-major cols x rows over [0,width] x [0,height] map px. */
export function heights(t: TerrainDef): Float32Array {
  let h = cache.get(t); if (h) return h;
  const bin = atob(t.data); h = new Float32Array(bin.length);
  for (let i = 0; i < bin.length; i++) h[i] = t.off + bin.charCodeAt(i) * t.scale;
  cache.set(t, h); return h;
}
/** Ground height in metres at map pixel (x, y). 0 on flat maps. */
export function groundH(map: MapDef, x: number, y: number): number {
  const t = map.terrain; if (!t) return 0;
  const h = heights(t), fx = Math.min(t.cols - 1.001, Math.max(0, (x / map.width) * (t.cols - 1))), fy = Math.min(t.rows - 1.001, Math.max(0, (y / map.height) * (t.rows - 1)));
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, c = t.cols;
  return (h[j * c + i] * (1 - u) + h[j * c + i + 1] * u) * (1 - v) + (h[(j + 1) * c + i] * (1 - u) + h[(j + 1) * c + i + 1] * u) * v;
}
/** t80: optional finer 3D-only surface (El Morro's 0.5 m fort heights) consulted by standH — first person only;
 *  the 2D sim / LOS keep using groundH so co-op peers stay deterministic. */
let fine: { id: string; at: (x: number, y: number) => number | null } | null = null;
export function setFineHeights(id: string | null, at?: (x: number, y: number) => number | null) { fine = id && at ? { id, at } : null; }
/** Craters (src/data/craters.ts): how far (m) the ground in first person lies lower than it was. The 2D rules never see it, like the fine heights. */
let dents: { id: string; at: (x: number, y: number) => number } | null = null;
export function setDents(id: string | null, at?: (x: number, y: number) => number) { dents = id && at ? { id, at } : null; }
/** t288: tunnels (data/tunnels.ts). Their open ramps are part of the ground; the passage between them is a second level. `bodies` are those on or
 *  under one now, each with its own level; `on` holds the tunnels the person at this screen is in (or stands outside of, looking in). */
let bores: { id: string; S: number; list: () => readonly Tunnel[]; bodies: readonly { o: { x: number; y: number }; below: boolean }[]; on: Set<number> } | null = null;
export function setBores(id: string | null, S = 0.05, list?: () => readonly Tunnel[], bodies: readonly { o: { x: number; y: number }; below: boolean }[] = []) { bores = id && list ? { id, S, list, bodies, on: new Set() } : null; }
/** The ground as it was before any hole: no craters, no ramps. */
export const bareH = (map: MapDef, x: number, y: number): number => (fine && fine.id === map.id ? fine.at(x, y) : null) ?? groundH(map, x, y);
const boreAt = (map: MapDef, x: number, y: number): number | null => {
  const b = bores; if (!b || b.id !== map.id) return null; const L = b.list(); if (!L.length) return null; const c = over(L, x, y, b.S); if (!c) return null;
  let below = b.on.has(c.q.id), bd = 0.45 / b.S; for (const q of b.bodies) { const d = Math.hypot(q.o.x - x, q.o.y - y); if (d < bd) { bd = d; below = q.below; } }
  return below ? floorAt(c.q, c.t, b.S, (px, py) => bareH(map, px, py)) : null;
};
/** El Morro's slope rule for survivors in first person (and their AI squadmates): look this far ahead (m), steepest climb / drop (m per m). */
export const CLIMB = { ahead: 0.45, maxSlope: 1.3, maxDrop: 1.3, /** t209: a trooper on foot hops up onto anything this low (m), if it is level on top */ vault: 1.15 };
/** t209: a roof you can walk on over a passage you can walk through (El Morro's sally port). The heights hold one level per spot, so
 *  `on` says which one the person at this screen is on: the roof while they came from the deck, else the floor of the tunnel. */
export interface Roof { x0: number; y0: number; x1: number; y1: number; h: number }
let roof: (Roof & { id: string; on: boolean }) | null = null;
let was: { id: string; on: boolean } | null = null; // t211: back from the tactical map you stand on the level you left
export function setRoof(id: string | null, r?: Roof) { if (roof) was = { id: roof.id, on: roof.on }; roof = id && r ? { ...r, id, on: was?.id === id && was.on } : null; }
/** Which level is the player at (x, y) on? Decided by the ground they walk up from, kept while on / under the roof. */
export function roofLevel(map: MapDef, x: number, y: number) {
  if (lofts && lofts.id === map.id) for (const l of lofts.all) if (!near(l, x, y)) l.on = false; else if (!l.floor(x, y)) l.on = floorH(map, x, y) > l.h - 1.2;
  if (bores && bores.id === map.id) for (const q of bores.list()) { const p = along(q, x, y, bores.S); if (!covered(q, p.t)) bores.on.add(q.id); else if (Math.abs(p.s) > TUNNEL.w) bores.on.delete(q.id); }
  const r = roof; if (!r || r.id !== map.id || inRoof(r, x, y)) return;
  r.on = floorH(map, x, y) > r.h - 2;
}
/** t229: a floor up a flight of stairs with open ground under it (the watch towers). `on`: the person at this screen is up there. */
export interface Loft { x: number; y: number; r: number; h: number; on: boolean; floor: (x: number, y: number) => boolean; /** the height of the stairs here, or null */ stair: (x: number, y: number) => number | null }
let lofts: { id: string; all: Loft[] } | null = null;
export function setLofts(id: string | null, all: Loft[] = []) { lofts = id && all.length ? { id, all } : null; }
const near = (l: Loft, x: number, y: number) => Math.abs(x - l.x) < l.r && Math.abs(y - l.y) < l.r;
const loftAt = (map: MapDef, x: number, y: number): number | null => { if (lofts && lofts.id === map.id) for (const l of lofts.all) if (l.on && near(l, x, y) && l.floor(x, y)) return l.h; return null; };
const stairAt = (map: MapDef, x: number, y: number): number | null => { if (lofts && lofts.id === map.id) for (const l of lofts.all) if (near(l, x, y)) return l.stair(x, y); return null; };
/** On a flight of stairs? (steeper than the ground you can walk up) */
export const onStairs = (map: MapDef, x: number, y: number) => stairAt(map, x, y) != null;
export const inRoof = (r: Roof, x: number, y: number) => x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1;
/** This map's roof, if it is loaded (AI squadmates plan over and under it). */
export const roofOf = (map: MapDef): Roof | null => (roof && roof.id === map.id ? roof : null);
const onRoof = (map: MapDef, x: number, y: number) => !!roof && roof.on && roof.id === map.id && inRoof(roof, x, y);
/** Is the person at this screen up on the roof at (x, y), with the passage below them? */
export const overRoof = onRoof;
/** Is the fine first-person surface loaded for this map? */
export const hasFine = (map: MapDef) => !!fine && fine.id === map.id;
/** Bare ground height (fine first-person surface if present, else the shared heightfield) — no water clamp. */
export function rawH(map: MapDef, x: number, y: number): number { return loftAt(map, x, y) ?? boreAt(map, x, y) ?? (onRoof(map, x, y) ? roof!.h : floorH(map, x, y)); }
/** The same without the roof: the lowest level you can stand on. */
export function floorH(map: MapDef, x: number, y: number): number {
  const f = fine && fine.id === map.id ? fine.at(x, y) : null, g = (f ?? groundH(map, x, y)) - (dents && dents.id === map.id ? dents.at(x, y) : 0) - (bores && bores.id === map.id ? trenchAt(bores.list(), x, y, bores.S) : 0), s = lofts ? stairAt(map, x, y) : null; return s != null && s > g ? s : g;
}
/** Standing height: never below the water surface (docks / shallows). */
export function standH(map: MapDef, x: number, y: number): number {
  const g = rawH(map, x, y); return map.terrain ? Math.max(map.terrain.water + 0.05, g) : g;
}
