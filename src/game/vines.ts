// t244: Bramblehead's garden. It throws up vine barriers (each bay is an enemy that stands still, so every weapon, turret and blade already
// knows how to break it), opens paths through the undergrowth and lets go of little balloon bombs that drift to whoever is closest.
// On the lanes a path is a real detour: bugs that reach its mouth while it is open take the short cut. In survival it is a strip the hive
// runs along and survivors wade through. The host decides; guests get the paths as rows (Sync VN), barriers and bombs as enemies.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import type { Vec } from '../core/types';
import { PathSystem } from '../systems/PathSystem';
import { prefix, suffix } from '../systems/Shortcuts';
import { standH } from '../data/terrain';
import { dist } from '../core/math';

export const VINE = {
  /** t245: Bramblehead floats: how high its tail hangs (m), and how fast it picks up speed and drifts to a stop (1/s) */ hoverM: 1.15, glide: 4.5,
  /** survival, metres / seconds: bays in a barrier, a bay's length, half its thickness, how long it stands, its health, bays one of them keeps up */
  bays: 4, bayM: 2, thickM: 0.35, stand: 18, hp: 900, most: 12, aheadM: 4, reachM: 22,
  /** a path: how long, how wide, how long it stays; the hive runs x fast on it, survivors x slow */
  roadM: 26, roadW: 4, roadS: 14, fast: 1.5, slow: 0.55, roads: 6,
  /** balloon bombs: seconds between two, alive at once per Bramblehead (a phone that hosts keeps fewer), blast radius, damage; a player's hit harder */
  every: 2.4, bombs: 6, phone: 4, blastM: 3.2, dmg: 130, mine: 2.2, life: 22,
  /** on the lanes, px: barrier ahead, its life, how many stand; bomb speed, sight, blast, damage; a detour must save this much and be no longer than that */
  td: { ahead: 78, stand: 15, walls: 2, wallR: 420, bombV: 58, bombR: 620, blast: 58, dmg: 42, bombs: 4, every: 3.4, save: 70, chord: 460, open: 16, /** no corner to cut: a bend this long that swings this far off the road, away from your towers; bugs run x fast on it */ flank: 440, swing: [150, 110, 80], fast: 1.5 },
} as const;
export interface VineRoad { id: number; ax: number; ay: number; bx: number; by: number; w: number; t: number; age: number }
/** A detour on lane `lane`: leaves it at d0 and rejoins it at d1 (arc length on the lane as it was). */
export interface Detour extends VineRoad { lane: number; d0: number; d1: number; /** px it swings off the road (0 = a straight short cut) */ off: number; via: Vec[]; path: PathSystem; riders: Set<Enemy> }
type Row = number[];
interface Mind { bomb: number; wall: number; road: number }

export class Vines {
  roads: VineRoad[] = []; detours: Detour[] = []; private nextId = 1; private told = -99;
  private minds = new WeakMap<Enemy, Mind>(); private born = new WeakMap<Enemy, number>();
  /** test hooks */ stats = { bays: 0, bombs: 0, bursts: 0, roads: 0, detours: 0, rerouted: 0 };
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }
  private px(m: number) { return m / this.S; }
  /** Seconds since this screen first saw it (barriers grow out of the ground). */
  age(e: Enemy) { let b = this.born.get(e); if (b == null) this.born.set(e, b = this.g.time); return this.g.time - b; }
  private of(src: Enemy, id: string) { return this.g.enemies.filter((e) => e.alive && e.data.id === id && e.ov.mother === src.uid); }
  private gone(e: Enemy) { if (e.hunt) this.g.overrun?.recycleMob?.(e); e.alive = false; }

  // ------------------------------------------------------------------ barriers
  /** Survival: a barrier across `ang` with its middle at (x, y). Returns the bays that found ground to stand on. */
  raise(src: Enemy, x: number, y: number, ang: number, k = 1): number {
    const g = this.g, ov = g.overrun; if (!ov?.spawnMob || g.isClient) return 0;
    const h0 = standH(g.map, x, y), ca = Math.cos(ang + Math.PI / 2), sa = Math.sin(ang + Math.PI / 2); let n = 0;
    for (let i = 0; i < VINE.bays; i++) {
      const o = this.px((i - (VINE.bays - 1) / 2) * VINE.bayM), at = { x: x + ca * o, y: y + sa * o };
      if (!g.walkable(at.x, at.y) || Math.abs(standH(g.map, at.x, at.y) - h0) > 2.5 || g.enemies.some((e) => e.alive && e.data.vine === 'wall' && dist(e, at) < this.px(VINE.bayM * 0.6))) continue;
      const w = ov.spawnMob('vine_wall', at, 1); w.maxHp = w.hp = Math.round(VINE.hp * k); w.ang = ang; w.ov.mother = src.uid; w.ov.pay = 0.2; w.ov.life = VINE.stand + i * 0.15; n++; this.stats.bays++;
    }
    const mine = this.of(src, 'vine_wall'); for (const w of mine.slice(0, Math.max(0, mine.length - VINE.most))) this.gone(w); // the oldest wither
    if (n) { g.fx({ kind: 'dust', x, y, r: this.px(VINE.bays * VINE.bayM / 2), color: '#7a8a4a', dur: 0.7 }); g.noise('h_wall', x, y, { lift: 0.8 }); }
    return n;
  }
  /** Lanes: one barrier right across lane `lane` at `d`; bugs slip through it, shots do not get past it. */
  bar(lane: number, d: number, hpMul: number, src?: Enemy): Enemy | null {
    const g = this.g, p = src?.route ?? g.paths[Math.min(lane, g.paths.length - 1)]; if (g.isClient || d < 60 || d > p.length - 140) return null;
    const w = g.spawnEnemy('vine_wall', d, 0, lane, hpMul), at = p.at(d); if (src?.route) w.route = src.route;
    w.x = at.x; w.y = at.y; w.ang = at.ang; w.ov.life = VINE.td.stand; if (src) w.ov.mother = src.uid; this.stats.bays++;
    g.fx({ kind: 'dust', x: at.x, y: at.y, r: 44, color: '#7a8a4a', dur: 0.7 }); g.noise('h_wall', at.x, at.y, { lift: 0.8 }); return w;
  }
  /** Would a step from (x0, y0) to (x, y) walk someone into a barrier? Whoever stands in one may walk out of it; the hive passes. */
  blocks(x: number, y: number, x0: number, y0: number): boolean {
    if (!this.g.overrun) return false;
    for (const e of this.g.enemies) {
      if (!e.alive || e.data.vine !== 'wall' || Math.abs(e.x - x) > this.px(2.5) || Math.abs(e.y - y) > this.px(2.5)) continue;
      const c = Math.cos(e.ang), s = Math.sin(e.ang), deep = (px: number, py: number) => { const dx = (px - e.x) * this.S, dy = (py - e.y) * this.S; return Math.min(VINE.thickM + 0.4 - Math.abs(dx * c + dy * s), VINE.bayM / 2 + 0.25 - Math.abs(dy * c - dx * s)); };
      const d = deep(x, y); if (d > 0 && d > deep(x0, y0) + 1e-6) return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ paths
  /** Survival: a path of vines from (x, y) along `ang`. */
  road(x: number, y: number, ang: number, src?: Enemy) {
    const g = this.g; if (g.isClient) return; let L = 0; const step = this.px(1); let h = standH(g.map, x, y);
    for (; L < this.px(VINE.roadM); L += step) { const X = x + Math.cos(ang) * (L + step), Y = y + Math.sin(ang) * (L + step), q = X < 12 || Y < 12 || X > g.map.width - 12 || Y > g.map.height - 12 ? NaN : standH(g.map, X, Y); if (!(Math.abs(q - h) < 1.3) || !g.walkable(X, Y)) break; h = q; }
    if (L < this.px(4)) { if (src?.manual) g.fx({ kind: 'text', x, y: y - 40, text: 'No open ground that way', color: '#ffd98a', dur: 1 }); return; }
    this.roads.push({ id: this.nextId++, ax: x, ay: y, bx: x + Math.cos(ang) * L, by: y + Math.sin(ang) * L, w: this.px(VINE.roadW), t: VINE.roadS, age: 0 }); this.stats.roads++;
    if (this.roads.length > VINE.roads) this.roads.shift(); g.noise('h_road', x, y, { lift: 0.4 });
  }
  private on(r: VineRoad, o: Vec) {
    const dx = r.bx - r.ax, dy = r.by - r.ay, L2 = dx * dx + dy * dy || 1, t = ((o.x - r.ax) * dx + (o.y - r.ay) * dy) / L2; if (t < -0.02 || t > Math.min(1.02, r.age / 0.8)) return false;
    return Math.hypot(o.x - r.ax - dx * t, o.y - r.ay - dy * t) < r.w / 2;
  }
  /** How much faster the hive runs where it stands. */
  pace(e: Enemy) {
    if (!e.hunt) { const q = e.route && this.detours.find((r) => r.path === e.route); return q && e.progress > q.d0 && e.progress < q.d1 + q.path.length - this.g.paths[q.lane].length ? VINE.td.fast : 1; }
    return e.ov.alt == null && this.roads.some((r) => this.on(r, e)) ? VINE.fast : 1;
  }
  /** Can a bug walk straight from a to b? */
  clear(a: Vec, b: Vec) {
    const g = this.g, L = dist(a, b), n = Math.ceil(L / 10); let h = standH(g.map, a.x, a.y);
    for (let i = 0; i <= n; i++) {
      const x = a.x + (b.x - a.x) * i / n, y = a.y + (b.y - a.y) * i / n, q = standH(g.map, x, y); if (Math.abs(q - h) > 1.6 || g.isWaterAt(x, y) || !g.walkable(x, y)) return false; h = q;
      if (g.towers.some((t) => t.alive && Math.hypot(t.x - x, t.y - y) < g.towerRadius(t.data.id) + 14)) return false; // never through somebody's tower
    }
    return true;
  }
  /** Lanes: the best short cut that leaves `lane` at or soon after `d`, or null (straight road, water, a cliff, your buildings). */
  plan(lane: number, d: number): { d0: number; d1: number; saved: number; off: number } | null {
    const p = this.g.paths[lane], T = VINE.td; if (!p) return null; let best: { d0: number; d1: number; saved: number; off: number } | null = null;
    for (let d0 = Math.max(40, d); d0 < d + 420 && d0 < p.length - 240; d0 += 60) {
      const a = p.at(d0); for (let d1 = d0 + 160; d1 < Math.min(d0 + 1100, p.length - 120); d1 += 40) {
        const b = p.at(d1), c = dist(a, b), saved = d1 - d0 - c; if (c > T.chord || c < 60 || saved < T.save || (best && saved <= best.saved) || !this.clear(a, b)) continue; best = { d0, d1, saved, off: 0 };
      }
      if (best && d0 > d + 120) break;
    }
    if (best) return best;
    let safe = Infinity; // a bend past the guns: the side with the fewest towers near it
    for (let d0 = Math.max(40, d); d0 < d + 300 && d0 + T.flank < p.length - 140; d0 += 60) for (const k of T.swing) for (const off of [k, -k]) {
      const d1 = d0 + T.flank, v = [p.at(d0), ...this.via(p, d0, d1, off), p.at(d1)]; let near = -k / 500; for (const t of this.g.towers) if (t.alive) near += Math.max(0, 1 - dist(t, v[2]) / 320);
      if (near < safe && v.every((q, i) => !i || this.clear(v[i - 1], q))) { safe = near; best = { d0, d1, saved: 0, off }; }
    }
    return best;
  }
  private via(p: PathSystem, d0: number, d1: number, off: number): Vec[] {
    return off ? [0.18, 0.5, 0.82].map((k) => { const q = p.at(d0 + (d1 - d0) * k), o = off * (k === 0.5 ? 1 : 0.72); return { x: q.x - Math.sin(q.ang) * o, y: q.y + Math.cos(q.ang) * o }; }) : [];
  }
  open(lane: number, d: number): Detour | null {
    const g = this.g; if (g.isClient || this.detours.some((q) => q.lane === lane && q.t > 0)) return null; const b = this.plan(lane, d); if (!b) return null;
    const q = this.build(this.nextId++, lane, b.d0, b.d1, b.off, VINE.td.open, 0); this.stats.detours++;
    if (g.time - this.told > 40) { this.told = g.time; g.toast('🌿 Bramblehead opened a new path through the vines!', '#b8e06a'); } g.noise('h_road', q.ax, q.ay, { lift: 0.4 }); return q;
  }
  private build(id: number, lane: number, d0: number, d1: number, off: number, t: number, age: number): Detour {
    const g = this.g, p = g.paths[lane], a = p.at(d0), b = p.at(d1), via = this.via(p, d0, d1, off), q: Detour = { id, lane, d0, d1, off, via, ax: a.x, ay: a.y, bx: b.x, by: b.y, w: g.map.pathWidth, t, age, path: new PathSystem([...prefix(p, d0), ...via, ...suffix(p, d1)], g.map.pathWidth), riders: new Set() };
    this.detours.push(q); return q;
  }
  /** Everything the picture needs: survival's paths and the lanes' detours still open. */
  shown(): VineRoad[] {
    if (!this.detours.length) return this.roads; const out = [...this.roads];
    for (const q of this.detours) { if (q.t <= 0) continue; const v = [{ x: q.ax, y: q.ay }, ...q.via, { x: q.bx, y: q.by }]; for (let i = 1; i < v.length; i++) out.push({ id: q.id * 8 + i + 1e6, ax: v[i - 1].x, ay: v[i - 1].y, bx: v[i].x, by: v[i].y, w: q.w, t: q.t, age: Math.max(0, q.age - (i - 1) * 0.35) }); }
    return out;
  }

  // ------------------------------------------------------------------ balloon bombs
  /** Lets one go beside `src`. */
  toss(src: Enemy) {
    const g = this.g, a = src.ang + 1.1; if (g.isClient) return; src.tossT = 0.7; let b: Enemy;
    if (src.hunt && g.overrun?.balloons) { b = g.overrun.balloons.spawn('vine_bomb', { x: src.x + Math.cos(a) * this.px(1.3), y: src.y + Math.sin(a) * this.px(1.3) }, 1, standH(g.map, src.x, src.y) + 2.6 + VINE.hoverM, src.turnedBy >= 0 ? VINE.mine : src.ov.biteK ?? 1, 0.3); b.ov.life = VINE.life; }
    else { b = g.spawnEnemy('vine_bomb', src.progress, 0, src.lane, Math.max(1, src.maxHp / src.data.hp)); b.x = src.x + Math.cos(a) * 26; b.y = src.y + Math.sin(a) * 26; b.ov.life = 14; }
    b.ov.mother = src.uid; this.stats.bombs++; g.noise('h_lay', b.x, b.y, { lift: 2, rate: 1.4 });
  }
  /** Whoever a bomb is after: the closest troop or tower. */
  prey(e: Vec, r = Infinity): Unit | Tower | null {
    const g = this.g; let b: Unit | Tower | null = null, bd = r;
    for (const u of g.units) if (u.alive && u.dropT <= 0 && !u.garrison && !u.isWorker) { const d = dist(u, e); if (d < bd) { bd = d; b = u; } }
    for (const t of g.towers) if (t.alive && !t.disabled) { const d = dist(t, e) - g.towerRadius(t.data.id); if (d < bd) { bd = d; b = t; } }
    return b;
  }
  /** It touched somebody (or its wick ran out). */
  burst(e: Enemy) {
    const g = this.g, r = e.hunt ? this.px(VINE.blastM) : VINE.td.blast; if (!e.alive || g.isClient) return; this.stats.bursts++;
    if (e.hunt) g.overrun?.powers?.strike(VINE.dmg * Math.min(2.5, e.ov.biteK ?? 1), (o, b) => dist(o, e) < r + b && Math.abs(standH(g.map, o.x, o.y) + 1 - (e.ov.alt ?? 0)) < 4, { x: e.x, y: e.y, k: 'blast', e });
    else g.hurtFriendlies(e.x, e.y, r, VINE.td.dmg);
    g.fx({ kind: 'boom', x: e.x, y: e.y, r, dur: 0.45, balloon: e.data.id });
    g.recordCombat({ type: 'pop', x: e.x, y: e.y, kind: e.data.id + ':burst', color: e.data.color, ...(e.ov.alt != null ? { alt: e.ov.alt } : {}) }); g.shock(e.x, e.y, r * 1.2, 0.25); g.sfx('explosion', e.x, e.y); this.gone(e);
  }

  // ------------------------------------------------------------------ minds
  /** A Bramblehead, every step (host): bombs all by itself, also for a player; the hive's own also builds and opens paths. */
  think(e: Enemy, dt: number) {
    const g = this.g; if (g.isClient || e.ally || e.stunT > 0) return; let m = this.minds.get(e); if (!m) this.minds.set(e, m = { bomb: 1.2, wall: 2.5, road: 3.5 });
    m.bomb -= dt; m.wall -= dt; m.road -= dt; const T = VINE.td;
    if (e.hunt) {
      if (m.bomb <= 0) { const most = g.overrun?.phoneHost ? VINE.phone : VINE.bombs; m.bomb = this.prey(e) && this.of(e, 'vine_bomb').length < most ? (this.toss(e), VINE.every) : 0.5; }
      if (e.manual || e.turnedBy >= 0) return; // a player (or an AI player) picks its own moments
      const o = g.overrun?.nearest?.(e); if (!o) return; const d = dist(o, e) * this.S;
      if (m.wall <= 0 && d > 6 && d < 26) { m.wall = 11; g.overrun?.powers?.use(e, 1); g.netHook.onPower?.(e, 1); }
      if (m.road <= 0 && d > 8 && d < 40) { const n = this.stats.roads; g.overrun?.powers?.use(e, 2); m.road = this.stats.roads > n ? 16 : 2; if (m.road > 2) g.netHook.onPower?.(e, 2); }
      return;
    }
    if (m.bomb <= 0) m.bomb = this.prey(e, T.bombR) && this.of(e, 'vine_bomb').length < T.bombs ? (this.toss(e), T.every) : 0.5;
    if (m.wall <= 0) { m.wall = 1; if (this.of(e, 'vine_wall').length < T.walls && g.towers.some((t) => t.alive && !t.disabled && dist(t, e) < T.wallR) && this.bar(e.lane, e.progress + T.ahead, Math.max(1, e.maxHp / e.data.hp), e)) { m.wall = 9; e.castT = 0.55; } }
    if (m.road <= 0) { m.road = e.route ? 6 : this.open(e.lane, e.progress + 40) ? 24 : 4; }
  }
  /** A barrier or a bomb on the lanes (a survival bomb flies with the balloons). */
  tend(e: Enemy, dt: number) {
    const g = this.g, T = VINE.td; if (!g.isClient && e.ov.life != null && (e.ov.life -= dt) <= 0) { if (e.data.vine === 'bomb') this.burst(e); else { g.fx({ kind: 'dust', x: e.x, y: e.y, r: 26, color: '#7a8a4a', dur: 0.6 }); this.gone(e); } return; }
    if (e.data.vine === 'wall') { if (!e.hunt) { const p = (e.route ?? g.paths[e.lane] ?? g.path).at(e.progress); e.x = p.x; e.y = p.y; e.ang = p.ang; } return; }
    if (g.isClient) return; const o = this.prey(e, T.bombR * 1.4) ?? null, to = o ?? g.hq, d = dist(to, e), a = Math.atan2(to.y - e.y, to.x - e.x) + Math.sin(g.time * 1.3 + e.uid) * 0.35, v = T.bombV * (1 - e.slowAmt) * dt; e.ang = a;
    if (d < (o && !(o instanceof Unit) ? g.towerRadius(o.data.id) : o ? 8 : 50) + e.data.radius) { if (!o) { g.damageHQ(4, e); } this.burst(e); return; }
    e.x += Math.cos(a) * v; e.y += Math.sin(a) * v;
  }

  // ------------------------------------------------------------------ per step
  step(dt: number) {
    const g = this.g;
    if (this.roads.length) {
      for (const r of this.roads) { r.t -= dt; r.age += dt; } this.roads = this.roads.filter((r) => r.t > 0);
      for (const u of g.units) if (u.alive && u.dropT <= 0 && this.roads.some((r) => this.on(r, u))) u.vineT = 0.2;
    }
    for (const u of g.units) if (u.vineT > 0) u.vineT -= dt;
    if (!this.detours.length) return;
    for (const q of this.detours) {
      q.t -= dt; q.age += dt; for (const e of q.riders) if (!e.alive || e.route !== q.path) q.riders.delete(e);
      if (q.t <= 0 || g.isClient) continue;
      for (const e of g.enemies) if (e.alive && !e.ally && !e.hunt && !e.route && e.lane === q.lane && !e.leapAnim && !e.data.vine && e.progress >= q.d0 && e.progress < q.d0 + 30) { e.route = q.path; q.riders.add(e); this.stats.rerouted++; }
    }
    this.detours = this.detours.filter((q) => q.t > 0 || q.riders.size);
  }
  get busy() { return this.roads.length + this.detours.length > 0; }

  // ------------------------------------------------------------------ network
  snap(): Row[] {
    const r = (v: number) => Math.round(v * 10) / 10;
    return [...this.roads.map((q) => [0, q.id, r(q.ax), r(q.ay), r(q.bx), r(q.by), r(q.w), r(q.t), r(q.age)]), ...this.detours.map((q) => [1, q.id, q.lane, q.d0, q.d1, q.off, r(q.t), r(q.age), ...[...q.riders].map((e) => e.uid)])];
  }
  load(rows: Row[] | undefined, local: (uid: number) => object | undefined) {
    const was = this.detours; this.roads = []; this.detours = [];
    for (const q of rows ?? []) {
      if (q[0] === 0) { this.roads.push({ id: q[1], ax: q[2], ay: q[3], bx: q[4], by: q[5], w: q[6], t: q[7], age: q[8] }); continue; }
      let d = was.find((w) => w.id === q[1]); if (d) { d.t = q[6]; d.age = q[7]; this.detours.push(d); } else if (this.g.paths[q[2]]) d = this.build(q[1], q[2], q[3], q[4], q[5], q[6], q[7]); else continue;
      d.riders.clear(); for (const uid of q.slice(8)) { const e = local(uid) as Enemy | undefined; if (e) { e.route = d.path; d.riders.add(e); } }
    }
  }
}
