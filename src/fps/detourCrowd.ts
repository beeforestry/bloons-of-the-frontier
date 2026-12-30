// CROWDS, step 3: Detour Crowd (recast-navigation, zlib / MIT, already in the game) on the first-person navmesh. Everybody's own step stays
// their own (lanes of attack, formations, routes): it is handed to Detour as the speed they would like, and Detour answers with one that
// goes round the others and keeps off walls. src/game/crowd.ts applies the answer. Loaded with the first-person AI, simulating peer only.
import { Crowd, type CrowdAgent } from 'recast-navigation';
import type { Body, CrowdEngine } from '../game/crowd';
import type { Nav } from './navmesh';

interface Agent { a: CrowdAgent; x: number; z: number; r: number; seen: number; /** seconds it wanted to go but hardly got anywhere */ stuck: number; /** left alone until it is free again */ rest: number }
/** Detour's own separation push stays off: it slowed the hive's attack (measured), and the spacing pass does that part. */
const MAX = 128, OBSTACLES = 2;
export class DetourCrowd implements CrowdEngine {
  private crowds = new Map<string, { c: Crowd; m: Map<object, Agent> }>(); private tick = 0; stats = { agents: 0, off: 0, ms: 0, stuck: 0 };
  /** `quality` 0..3: how many speeds Detour tries per body (phones 0). */
  constructor(private nav: Nav, private ground: (x: number, y: number) => number, private quality: number) {}
  solve(group: string, L: Body[], dt: number) {
    if (L.length < 3) return; const t0 = performance.now(), S = this.nav.mpp, t = ++this.tick; let k = this.crowds.get(group);
    if (!k) { k = { c: new Crowd(this.nav.mesh, { maxAgents: MAX, maxAgentRadius: 4 }), m: new Map() }; k.c.navMeshQuery.defaultQueryHalfExtents = { x: 1, y: 3, z: 1 }; this.crowds.set(group, k); }
    const { c, m } = k; this.stats.off = 0;
    for (const b of L) {
      const x = b.x0 * S, z = b.y0 * S, r = b.r * S; let e = m.get(b.o); const vx = ((b.x - b.x0) * S) / dt, vz = ((b.y - b.y0) * S) / dt, v = Math.hypot(vx, vz);
      if (e && (e.a.state() !== 1 || Math.hypot(e.x - x, e.z - z) > 1.5 || Math.abs(e.r - r) > 0.05)) { c.removeAgent(e.a); m.delete(b.o); e = undefined; } // a leap, a respawn, off the navmesh
      if (v > 25 || (!e && m.size >= MAX)) { this.stats.off++; continue; }
      if (!e) { const a = c.addAgent({ x, y: this.ground(b.x0, b.y0), z }, { radius: r, height: 1.8, maxAcceleration: 400, maxSpeed: Math.max(0.1, v), collisionQueryRange: r * 6 + 1.5, pathOptimizationRange: 0, separationWeight: 0, updateFlags: OBSTACLES, obstacleAvoidanceType: this.quality });
        if (a.agentIndex < 0) { this.stats.off++; continue; } e = { a, x, z, r, seen: t, stuck: 0, rest: 0 }; m.set(b.o, e); }
      e.seen = t; e.rest -= dt; e.a.raw.set_npos(0, x); e.a.raw.set_npos(2, z); e.a.raw.set_vel(0, vx); e.a.raw.set_vel(2, vz); e.a.maxSpeed = Math.max(0.1, v * 1.05); e.a.requestMoveVelocity({ x: vx, y: 0, z: vz }); e.x = x; e.z = z;
    }
    for (const [o, e] of m) if (e.seen !== t) { c.removeAgent(e.a); m.delete(o); }
    c.update(dt); this.stats.agents = m.size;
    for (const b of L) { const e = m.get(b.o); if (!e || b.fixed || e.a.state() !== 1 || !e.a.raw.get_nneis()) { if (e) e.stuck = 0; continue; } // nobody near: its own step stands
      const wx = b.x - b.x0, wy = b.y - b.y0, w = Math.hypot(wx, wy), nx = e.a.raw.get_npos(0) / S, ny = e.a.raw.get_npos(2) / S; if (e.rest > 0) continue;
      if (w > 0.01) { const got = ((nx - b.x0) * wx + (ny - b.y0) * wy) / (w * w); e.stuck = got < 0.2 ? e.stuck + dt : Math.max(0, e.stuck - dt * 2); if (e.stuck > 1.2) { e.stuck = 0; e.rest = 0.8; this.stats.stuck++; continue; } } // a jam at a gate: go on by itself for a moment
      b.nx = nx; b.ny = ny; }
    this.stats.ms = this.stats.ms * 0.95 + (performance.now() - t0) * 0.05;
  }
  dispose() { for (const k of this.crowds.values()) k.c.destroy(); this.crowds.clear(); }
}
