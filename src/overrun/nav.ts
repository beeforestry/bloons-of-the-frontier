// t141: El Morro's navigation mesh for Overrun's hunting bugs (recast-navigation, MIT). Built once from the carved fort
// heights in a worker (navWorker.ts), when the first-person fort is ready. The 2D sim used to let bugs walk straight through
// the fort; drawn on the real heights, that meant sliding up 20 m bastion walls. With the navmesh they take the real
// routes: ramps, stairs, the sally port.
// A bug follows a path only when the path really reaches its prey (within 2.5 m). Otherwise (a survivor perched where no
// walkable route leads) it falls back to the old climb-anything behaviour, so nobody can hide out of reach.
import { init, importNavMesh, NavMeshQuery } from '@recast-navigation/core';
import type { NavJob } from './navWorker';

export interface PathPt { x: number; y: number }
export class MorroNav {
  constructor(private q: NavMeshQuery, private S: number, readonly buildMs: number, readonly tris: number) {}
  queries = 0; found = 0;
  /** corner points (map px) from a to b (heights in m), or null if no walkable route gets within 2.5 m of b */
  path(ax: number, ay: number, ah: number, bx: number, by: number, bh: number): PathPt[] | null {
    const S = this.S; this.queries++;
    const r = this.q.computePath({ x: ax * S, y: ah, z: ay * S }, { x: bx * S, y: bh, z: by * S }, { halfExtents: { x: 2, y: 4, z: 2 } });
    if (!r.success || r.path.length < 2) return null;
    const e = r.path[r.path.length - 1]; if (Math.hypot(e.x - bx * S, e.z - by * S) > 2.5) return null;
    const s = r.path[0]; if (Math.hypot(s.x - ax * S, s.z - ay * S) > 2.5) return null; // the bug isn't on the navmesh
    this.found++;
    return r.path.slice(1).map((p) => ({ x: p.x / S, y: p.z / S }));
  }
}

let cur: MorroNav | null = null, building: Promise<MorroNav | null> | null = null;
/** The navmesh, once built (null before / elsewhere). */
export const morroNav = () => cur;
export function dropMorroNav() { cur = null; building = null; }
/** Build it from the carved fort heights (idempotent; resolves null on failure, logging why). */
export function buildMorroNav(h: Float32Array, win: NavJob['win'], S: number): Promise<MorroNav | null> {
  return (building ??= new Promise<MorroNav | null>((resolve) => {
    const w = new Worker(new URL('./navWorker.ts', import.meta.url), { type: 'module' });
    w.onmessage = async (ev: MessageEvent<{ ok: boolean; data?: Uint8Array; ms?: number; tris?: number; error?: string }>) => {
      w.terminate();
      if (!ev.data.ok || !ev.data.data) { console.warn('[nav] build failed', ev.data.error); resolve(null); return; }
      await init();
      const { navMesh } = importNavMesh(ev.data.data);
      cur = new MorroNav(new NavMeshQuery(navMesh), S, ev.data.ms ?? 0, ev.data.tris ?? 0); resolve(cur);
    };
    w.onerror = (e) => { console.warn('[nav] worker error', e.message); w.terminate(); resolve(null); };
    w.postMessage({ h: h.slice(), win, S, K: 2 } satisfies NavJob);
  }));
}
