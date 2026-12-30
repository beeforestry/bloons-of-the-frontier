// t135 Part 1: smarter first-person AI for both teams (navmesh: recast-navigation, steering: Yuka, both MIT).
// Active ONLY while first person is open on the simulating peer (solo / co-op host). Outside first person nothing here runs,
// so the 2D tower-defense game, its lanes and balance are untouched; lane enemies keep following their lanes even in FP.
//  - Your squad (the possessed troop's squad): keeps a formation behind / around the leader (Yuka OffsetPursuit slot),
//    routed on the navmesh around buildings, rocks and water, with Yuka separation so troopers don't stack.
//  - Other friendly squads: walk back to their posts along navmesh paths when the straight line crosses a solid; idle troops
//    whose post is next to sandbags / a barricade drift into that cover. Hold squads stay at their posts.
//  - Overrun monsters (the enemy side in first person): path on the navmesh to their prey, pack hunters flank from
//    alternating sides, some others use cover (a spot hidden from the prey) on the way in.
import { Vector3, Vehicle, Path, FollowPathBehavior, OffsetPursuitBehavior, SeparationBehavior } from 'yuka';
import type { Game } from '../game/Game';
import { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import { getNav, type Nav } from './navmesh';
import { DetourCrowd } from './detourCrowd';
import { standH } from '../data/terrain';
import { COVER, PROP_DEFS } from '../data/props';

type Mover = Unit | Enemy;
interface Agent {
  v: Vehicle; path: Path; follow: FollowPathBehavior; sep: SeparationBehavior;
  pts: [number, number][]; goal: [number, number] | null; repathT: number;
  off?: OffsetPursuitBehavior;
}

export class FpAi {
  nav: Nav | null = null; ready = false; failed = false;
  agents = new Map<number, Agent>();
  leader = new Vehicle();
  stats = { frames: 0, squadFollow: 0, reroutes: 0, coverMoves: 0, monsterPaths: 0, flanks: 0, monsterCover: 0, buildMs: 0 };
  debug = new Map<number, { mode: string; pts: [number, number][] }>();
  /** Openings blown into walls: the navmesh is built anew a moment after the last one. */
  private walls: number; private navT = 0;
  private watchWalls(dt: number) {
    const g = this.g; if (g.blocks.walls !== this.walls) { this.walls = g.blocks.walls; this.navT = 2.5; }
    if (this.navT > 0 && (this.navT -= dt) <= 0) void getNav(g, true).then((n) => { if (n) { this.nav = n; this.crowd(n); } });
  }
  constructor(readonly g: Game) {
    this.walls = g.blocks.walls;
    void getNav(g).then((n) => { this.nav = n; if (n) this.crowd(n); this.ready = !!n; this.failed = !n; if (n) this.stats.buildMs = n.stats.buildMs; });
  }
  get mpp() { return this.g.map.mpp ?? 0.05; }
  /** Step 3: with the navmesh in, Detour Crowd leads the big groups (lighter on phones). */
  private crowd(n: Nav) {
    if (!this.on) return; const g = this.g, phone = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; g.crowds.engine?.dispose(); g.crowds.engine = new DetourCrowd(n, (x, y) => standH(g.map, x, y), phone ? 0 : 2);
  }
  private on = true;
  stop() { this.on = false; this.g.crowds.engine?.dispose(); this.g.crowds.engine = null; }

  private agent(uid: number): Agent {
    let a = this.agents.get(uid);
    if (!a) {
      const v = new Vehicle(), path = new Path();
      a = { v, path, follow: new FollowPathBehavior(path, 0.6), sep: new SeparationBehavior(), pts: [], goal: null, repathT: 0 };
      a.sep.weight = 1.2; a.v.maxSpeed = 4;
      this.agents.set(uid, a);
    }
    return a;
  }

  /** Move u toward (tx, ty) at `speed` px/s along the navmesh with Yuka path following. False if the navmesh isn't ready. */
  private steer(u: Mover, tx: number, ty: number, speed: number, dt: number, mode: string, neighbors: Mover[]): boolean {
    const nav = this.nav, g = this.g; if (!nav) return false;
    const a = this.agent(u.uid), mpp = this.mpp;
    a.repathT -= dt;
    const moved = !a.goal || Math.hypot(a.goal[0] - tx, a.goal[1] - ty) > 1.2 / mpp;
    if ((moved && a.repathT <= 0) || a.repathT <= -1.5) {
      a.repathT = 0.35; a.goal = [tx, ty];
      if (nav.clear(u.x, u.y, tx, ty)) a.pts = [[tx, ty]];
      else { const p = nav.path(u.x, u.y, tx, ty); a.pts = p.length > 1 ? p.slice(1) : [[tx, ty]]; if (p.length > 2) this.stats.reroutes++; }
      a.path.clear(); for (const [x, y] of a.pts) a.path.add(new Vector3(x * mpp, 0, y * mpp));
    }
    this.debug.set(u.uid, { mode, pts: a.pts });
    const d = Math.hypot(tx - u.x, ty - u.y);
    if (d < 3) return true;
    a.v.position.set(u.x * mpp, 0, u.y * mpp);
    const f = new Vector3(); a.follow.calculate(a.v, f);
    if (neighbors.length > 1) {
      a.v.neighbors.length = 0;
      for (const n of neighbors) { if (n === u || !n.alive) continue; const nv = new Vehicle(); nv.position.set(n.x * mpp, 0, n.y * mpp); a.v.neighbors.push(nv); }
      const s = new Vector3(); a.sep.calculate(a.v, s); f.add(s.multiplyScalar(a.sep.weight));
    }
    let fx = f.x, fz = f.z, L = Math.hypot(fx, fz);
    if (L < 1e-4) { const w = a.pts[a.pts.length - 1] ?? [tx, ty]; fx = w[0] - u.x; fz = w[1] - u.y; L = Math.hypot(fx, fz) || 1; }
    const step = Math.min(d, speed * dt), nx = u.x + (fx / L) * step, ny = u.y + (fz / L) * step;
    const before = u.x + u.y;
    if (g.walkable(nx, ny, u.x, u.y)) { u.x = nx; u.y = ny; }
    else if (g.walkable(nx, u.y, u.x, u.y)) u.x = nx;
    else if (g.walkable(u.x, ny, u.x, u.y)) u.y = ny;
    else { // blocked by a dynamic solid (tower): straight step toward the next waypoint, axis slides
      const w = a.pts[0] ?? [tx, ty], dx = w[0] - u.x, dy = w[1] - u.y, dl = Math.hypot(dx, dy) || 1;
      const sx = u.x + (dx / dl) * step, sy = u.y + (dy / dl) * step;
      if (g.walkable(sx, sy, u.x, u.y)) { u.x = sx; u.y = sy; }
    }
    if (u instanceof Unit) { if (u.x + u.y !== before) u.moving = true; if (Math.abs(fx) > 0.01) u.facing = fx > 0 ? 1 : -1; }
    return true;
  }

  private direct(u: Unit, tx: number, ty: number, speed: number, dt: number) {
    const g = this.g, d = Math.hypot(tx - u.x, ty - u.y); if (d < 3) return;
    const step = Math.min(d, speed * dt), nx = u.x + ((tx - u.x) / d) * step, ny = u.y + ((ty - u.y) / d) * step;
    if (g.walkable(nx, ny, u.x, u.y)) { u.x = nx; u.y = ny; } else if (g.walkable(nx, u.y, u.x, u.y)) u.x = nx; else if (g.walkable(u.x, ny, u.x, u.y)) u.y = ny;
    u.moving = true;
  }

  /** Formation slot for follower k (0-based) of n, behind the leader in the leader's facing frame. */
  slotFor(lead: Unit, k: number, n: number): [number, number] {
    const mpp = this.mpp, form = lead.squad.formation, face = lead.manual ? lead.manual.aim : 0;
    const sp = 1.7 / mpp;
    let lx: number, ly: number; // local: x forward, y right
    if (form === 'line') { const j = k - (n - 1) / 2; lx = -sp * 1.2; ly = j * sp; }
    else if (form === 'column') { lx = -sp * (1.3 + k); ly = 0; }
    else { const row = Math.floor(k / 2) + 1, side = k % 2 === 0 ? -1 : 1; lx = -sp * 0.95 * row; ly = side * sp * 0.8 * row; }
    // Yuka OffsetPursuit: the slot in the leader's local frame, rotated into the world by the leader's facing
    const a = this.agent(lead.uid * 1000003 + k + 1);
    if (!a.off) a.off = new OffsetPursuitBehavior(this.leader, new Vector3());
    a.off.offset.set(lx * mpp, 0, ly * mpp);
    const c = Math.cos(face), s = Math.sin(face);
    return [lead.x + c * lx - s * ly, lead.y + s * lx + c * ly];
  }

  /** Called after the units moved this sim step. */
  afterUnits(dt: number) {
    const g = this.g; if (g.isClient) return; this.watchWalls(dt);
    this.stats.frames++;
    const mpp = this.mpp, k05 = Math.min(1, 0.05 / mpp);
    const possessed = g.units.filter((u) => u.alive && u.manual);
    const leadSquads = new Set(possessed.map((u) => u.squad));
    for (const lead of possessed) {
      if (lead.squad.stance === 'retreat') continue;
      const mates = lead.squad.units.filter((u) => u.alive && u !== lead && !u.manual && !u.garrison && u.dropT <= 0 && !u.isWorker);
      mates.forEach((u, k) => {
        const [sx, sy] = this.slotFor(lead, k, mates.length);
        const speed = u.t(g).stats.speed * k05 * 1.2;
        const far = Math.hypot(sx - u.x, sy - u.y);
        if (far < 0.35 / mpp) { this.debug.set(u.uid, { mode: 'formed', pts: [] }); return; }
        this.stats.squadFollow++;
        this.leader.position.set(lead.x * mpp, 0, lead.y * mpp);
        if (!this.steer(u, sx, sy, speed * (far > 6 / mpp ? 1.3 : 1), dt, 'formation', mates.concat(lead))) this.direct(u, sx, sy, speed, dt);
      });
    }
    if (!this.nav) return;
    for (const u of g.units) {
      if (!u.alive || u.manual || u.garrison || u.dropT > 0 || leadSquads.has(u.squad) || u.isWorker || u.data.vehicle) continue;
      const sq = u.squad; if (sq.stance === 'retreat') continue;
      const home = sq.slot(u.index);
      const dHome = Math.hypot(home.x - u.x, home.y - u.y);
      if (dHome < 4) {
        if (!u.moving && !g.inCover(u)) {
          const pr = g.props.find((p) => !p.gone && PROP_DEFS[p.kind].cover && Math.hypot(p.x - home.x, p.y - home.y) < 4.5 / mpp);
          if (pr) {
            const dx = home.x - pr.x, dy = home.y - pr.y, L = Math.hypot(dx, dy) || 1, pad = PROP_DEFS[pr.kind].radius + COVER.pad * 0.5;
            const tx = pr.x + (dx / L) * pad * 0.5, ty = pr.y + (dy / L) * pad * 0.5;
            if (Math.hypot(tx - u.x, ty - u.y) > 4 && this.nav.free(tx, ty)) { this.stats.coverMoves++; this.steer(u, tx, ty, u.t(g).stats.speed * k05 * 0.6, dt, 'cover', []); }
          }
        }
        continue;
      }
      if (!u.moving) continue; // only reroute troops that are actually walking somewhere
      if (this.segmentFree(u.x, u.y, home.x, home.y)) continue;
      this.steer(u, home.x, home.y, u.t(g).stats.speed * k05, dt, 'reroute', []);
    }
  }

  private segmentFree(ax: number, ay: number, bx: number, by: number) {
    const nav = this.nav!; const n = Math.ceil(Math.hypot(bx - ax, by - ay) / (nav.cell * 0.5));
    for (let i = 1; i < n; i++) { const t = i / n; if (!nav.free(ax + (bx - ax) * t, ay + (by - ay) * t)) return false; }
    return nav.clear(ax, ay, bx, by);
  }

  // ------------------------------------------------------------------ Overrun monsters
  private mstate = new Map<number, { tx: number; ty: number; t: number; mode: string; px: number; py: number; stuck: number }>();
  /** Desired heading for a hunting monster walking toward prey (tx, ty), or null to keep the default straight chase. */
  monsterHeading(e: Enemy, tx: number, ty: number, dt: number): number | null {
    const nav = this.nav, g = this.g; if (!nav || g.isClient) return null;
    const mpp = this.mpp;
    let s = this.mstate.get(e.uid);
    if (!s) { s = { tx, ty, t: 0, mode: 'chase', px: e.x, py: e.y, stuck: 0 }; this.mstate.set(e.uid, s); }
    s.t -= dt;
    if (Math.hypot(e.x - s.px, e.y - s.py) < 0.02 / mpp) s.stuck += dt; else s.stuck = 0;
    s.px = e.x; s.py = e.y;
    const dp = Math.hypot(tx - e.x, ty - e.y);
    if (s.t <= 0) {
      s.t = 0.6 + (e.uid % 5) * 0.07;
      let gx = tx, gy = ty, mode = 'chase';
      const flanker = e.data.id === 'hunter' || e.data.id === 'scavenger';
      if (flanker && dp > 9 / mpp && dp < 45 / mpp) {
        const a = Math.atan2(ty - e.y, tx - e.x), side = e.uid % 2 ? 1 : -1, off = Math.min(dp * 0.45, 8 / mpp);
        const fx = tx + Math.cos(a + (side * Math.PI) / 2) * off, fy = ty + Math.sin(a + (side * Math.PI) / 2) * off;
        if (nav.free(fx, fy)) { gx = fx; gy = fy; mode = 'flank'; this.stats.flanks++; }
      } else if (!flanker && dp > 12 / mpp && dp < 50 / mpp && e.uid % 3 === 0) {
        const c = this.coverSpot(e.x, e.y, tx, ty);
        if (c) { gx = c[0]; gy = c[1]; mode = 'cover'; this.stats.monsterCover++; }
      }
      if (mode === 'cover' && Math.hypot(gx - e.x, gy - e.y) < 1.5 / mpp) { gx = tx; gy = ty; mode = 'chase'; }
      s.mode = mode;
      const los = nav.clear(e.x, e.y, gx, gy) && s.stuck < 0.6;
      if (los) { s.tx = gx; s.ty = gy; if (mode === 'chase') { this.debug.set(e.uid, { mode, pts: [] }); return null; } }
      else {
        const p = nav.path(e.x, e.y, gx, gy);
        if (p.length > 1) { let k = 1; while (k < p.length - 1 && Math.hypot(p[k][0] - e.x, p[k][1] - e.y) < 0.8 / mpp) k++; s.tx = p[k][0]; s.ty = p[k][1]; this.stats.monsterPaths++; this.debug.set(e.uid, { mode: mode + ':path', pts: p }); }
        else { s.tx = tx; s.ty = ty; return null; }
      }
      const db = this.debug.get(e.uid) ?? { mode, pts: [] }; db.mode = db.mode.endsWith(':path') && mode !== 'chase' ? mode + ':path' : db.mode; this.debug.set(e.uid, db);
    }
    if (s.mode === 'chase' && Math.hypot(s.tx - tx, s.ty - ty) < 1e-6) return null;
    return Math.atan2(s.ty - e.y, s.tx - e.x);
  }

  /** A point 3-7 m from the monster, roughly toward the prey, from which the prey has no straight navmesh line. */
  private coverSpot(ex: number, ey: number, tx: number, ty: number): [number, number] | null {
    const nav = this.nav!, mpp = this.mpp, a0 = Math.atan2(ty - ey, tx - ex);
    let best: [number, number] | null = null, bd = Infinity;
    for (const r of [3, 5, 7]) for (let k = -3; k <= 3; k++) {
      const a = a0 + k * 0.35, x = ex + Math.cos(a) * (r / mpp), y = ey + Math.sin(a) * (r / mpp);
      if (!nav.free(x, y)) continue;
      if (nav.clear(tx, ty, x, y)) continue;
      const d = Math.hypot(tx - x, ty - y); if (d < bd) { bd = d; best = [x, y]; }
    }
    return best;
  }

  info() {
    return { ready: this.ready, failed: this.failed, nav: this.nav?.stats ?? null, ...this.stats, modes: [...this.debug.entries()].map(([uid, d]) => ({ uid, mode: d.mode, n: d.pts.length })) };
  }
}

let cur: FpAi | null = null;
export function startFpAi(g: Game): FpAi {
  if (cur && cur.g === g) return cur;
  cur?.stop(); cur = new FpAi(g);
  const ai = cur;
  g.fpHooks = {
    afterUnits: (dt) => { if (cur === ai) ai.afterUnits(dt); },
    monsterHeading: (e, tx, ty, dt) => (cur === ai ? ai.monsterHeading(e, tx, ty, dt) : null),
  };
  (window as unknown as { __fpai?: unknown }).__fpai = { info: () => ai.info(), ai, nav: () => ai.nav };
  return ai;
}
export function stopFpAi(g: Game) {
  if (!cur || cur.g !== g) return;
  if (g.possessed().length) return; // co-op host: another player is still in first person
  cur.stop(); cur = null; g.fpHooks = null;
}
