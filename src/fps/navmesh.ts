// t135 Part 1: recast-navigation navmesh for first-person AI (MIT, https://github.com/isaac-mason/recast-navigation-js).
// Built lazily the first time first person opens on a map, then cached per map for the session. The input mesh is a regular
// grid of the walkable ground (land above the water line, inside the map margin) with the static solids first person draws
// cut out: rocks / logs, the HQ keep and building pads, parked Raider / Scorpion vehicles and the OpenStreetMap building
// footprints (src/data/osmBlocks.ts). Placed towers are dynamic, so they are handled by local walkable() checks while moving.
// Coordinates: recast works in metres, x = px * mpp, z = py * mpp, y = ground height.
import { init, NavMeshQuery, type NavMesh } from 'recast-navigation';
import { generateSoloNavMesh } from 'recast-navigation/generators';
import type { Game } from '../game/Game';
import { groundH } from '../data/terrain';
import { blockDepth } from '../data/osmBlocks';
import { SOLID_M, BODY_M } from '../game/Game';

export interface Nav {
  mesh: NavMesh; q: NavMeshQuery; mpp: number; cell: number;
  /** Static walkability at map px (what the mesh was built from). */
  free(x: number, y: number): boolean;
  /** Path from a to b (map px). [] when unreachable. Straight line simplified by recast. */
  path(ax: number, ay: number, bx: number, by: number): [number, number][];
  /** Straight walk on the navmesh? (no wall between a and b) */
  clear(ax: number, ay: number, bx: number, by: number): boolean;
  stats: { buildMs: number; polys: number; cols: number; rows: number; freeCells: number };
}

const cache = new Map<string, Promise<Nav | null>>();
let inited: Promise<void> | null = null;

/** Static solids only (no towers): mirrors Game.walkable minus the dynamic parts. */
export function staticFree(g: Game) {
  const m = g.map, mpp = m.mpp ?? 0.05, k = 1 / mpp, ter = m.terrain;
  const obs = g.obstacles.filter((o) => o.alive).map((o) => ({ x: o.x, y: o.y, r: ((o.kind === 'rock' ? SOLID_M.rock : SOLID_M.log) + BODY_M) * k }));
  const bld = g.buildings.filter((b) => b.alive).map((b) => ({ x: b.x, y: b.y, h: ((b.isHQ ? SOLID_M.hqHalf : SOLID_M.padHalf) + BODY_M) * k }));
  return (x: number, y: number) => {
    if (x < 12 || y < 12 || x > m.width - 12 || y > m.height - 12) return false;
    if (ter && groundH(m, x, y) < ter.water + 0.55 && !g.onShoal(x, y)) return false;
    for (const o of obs) if ((o.x - x) ** 2 + (o.y - y) ** 2 < o.r * o.r) return false;
    for (const b of bld) if (Math.abs(b.x - x) < b.h && Math.abs(b.y - y) < b.h) return false;
    if (g.parked.length && g.parkedDepth(x, y) > 0) return false;
    if (m.blocks?.length && blockDepth(m, x, y) > 0) return false;
    return true;
  };
}

async function build(g: Game): Promise<Nav | null> {
  const t0 = performance.now(), m = g.map, mpp = m.mpp ?? 0.05;
  await (inited ??= init());
  const free = staticFree(g);
  const cellM = 0.8, cell = cellM / mpp; // grid step in map px
  const cols = Math.ceil(m.width / cell) + 1, rows = Math.ceil(m.height / cell) + 1;
  const ok = new Uint8Array(cols * rows); let freeCells = 0;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) if (free(i * cell, j * cell)) { ok[j * cols + i] = 1; freeCells++; }
  const pos: number[] = [], idx: number[] = [];
  const vid = new Int32Array(cols * rows).fill(-1);
  const V = (i: number, j: number) => { const k = j * cols + i; if (vid[k] < 0) { vid[k] = pos.length / 3; const x = i * cell, y = j * cell; pos.push(x * mpp, groundH(m, x, y), y * mpp); } return vid[k]; };
  const F = (i: number, j: number) => i >= 0 && j >= 0 && i < cols && j < rows && ok[j * cols + i] === 1;
  // a grid quad is emitted when all four corners are free, so the mesh never bridges a blocked cell
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    if (!(F(i, j) && F(i + 1, j) && F(i, j + 1) && F(i + 1, j + 1))) continue;
    const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
    idx.push(a, d, b, b, d, c); // counter-clockwise seen from above
  }
  const res = generateSoloNavMesh(pos, idx, {
    cs: 0.3, ch: 0.2, walkableSlopeAngle: 50, walkableHeight: 9, walkableClimb: 4, walkableRadius: 2,
    maxEdgeLen: 40, maxSimplificationError: 1.3, minRegionArea: 8, mergeRegionArea: 20, detailSampleDist: 6,
  });
  if (!res.success) { console.warn('[navmesh] build failed', res.error); return null; }
  const mesh = res.navMesh, q = new NavMeshQuery(mesh);
  q.defaultQueryHalfExtents = { x: 2, y: 6, z: 2 };
  const P = (x: number, y: number) => ({ x: x * mpp, y: groundH(m, x, y), z: y * mpp });
  const nav: Nav = {
    mesh, q, mpp, cell, free,
    path(ax, ay, bx, by) {
      const r = q.computePath(P(ax, ay), P(bx, by));
      if (!r.success || !r.path.length) return [];
      return r.path.map((p) => [p.x / mpp, p.z / mpp] as [number, number]);
    },
    clear(ax, ay, bx, by) {
      const s = q.findClosestPoint(P(ax, ay)); if (!s.success) return false;
      const e = P(bx, by), r = q.raycast(s.polyRef, s.point, e);
      return r.success && r.t >= 1;
    },
    stats: { buildMs: 0, polys: idx.length / 3, cols, rows, freeCells },
  };
  nav.stats.buildMs = Math.round(performance.now() - t0);
  return nav;
}

export function getNav(g: Game): Promise<Nav | null> {
  const key = g.map.id + ':' + g.obstacles.length + ':' + g.buildings.length;
  let p = cache.get(key);
  if (!p) { p = build(g).catch((e) => { console.warn('[navmesh]', e); return null; }); cache.set(key, p); }
  return p;
}
