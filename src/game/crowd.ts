// CROWDS, step 3: big groups keep apart instead of standing in each other. Runs on the simulating peer after everybody has taken their
// step; guests are sent the places like before, so all players see the same crowd.
//  - The hive's hunters and the troops: once a navmesh is there (first person open), Detour Crowd from recast-navigation steers each one
//    round the others (src/fps/detourCrowd.ts). A light spacing pass here then takes out whatever overlap is left. Without a navmesh
//    (the 2D game, or before it is built) the spacing pass does it alone.
//  - Aircraft keep apart from each other only: people on the ground stay where they are under one.
//  - Squads sent to the same post form up side by side (Squad.off).
//  - Lane enemies spread over the width of their road. Only sideways: how fast they come never changes.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Squad, Unit } from '../entities/Unit';

/** Somebody in a crowd, map px. x0, y0 = before this step; x, y = where its own step took it; nx, ny = where the crowd puts it. */
export interface Body { o: Unit | Enemy; x0: number; y0: number; x: number; y: number; nx: number; ny: number; /** radius */ r: number; /** never moved by others (a player's own body, a wall) */ fixed: boolean }
export interface CrowdEngine { solve(group: 'hive' | 'troops', L: Body[], dt: number): void; dispose(): void }
export const CROWD = {
  /** a trooper's and a vehicle's radius (m) */ troop: 0.62, vehicle: 1.9, /** the same on the map, where they are drawn bigger than life, while nobody is in first person */ mapTroop: 1.5, mapVehicle: 3.6, /** share of a monster's drawn body that others keep out of */ hive: 1, /** a horde monster stops and bites this far (m) from the gap to its prey. It was 0.9: with nobody inside anybody fewer fit around you, and 1.4 keeps survival as hard as it was (measured over 20 s sieges) */ bite: 1.4,
  /** how fast somebody may be moved aside (m/s), and at least this share of an overlap per step */ slide: 3.2, ease: 0.3, passes: 3,
  /** half of what a trooper and a vehicle take up on the map (px), how far a squad's figures are drawn apart (Renderer.unitTop), and the gap between two squads at one post */ foot: 18, hull: 40, room: 14, gap: 12,
  /** lanes: wanted distance as a share of the two radii, sideways speed (px/s), and how much of the road they use */ lane: 1.3, drift: 34, road: 0.46,
};
type Cell = Map<number, number[]>;
const key = (i: number, j: number) => (i + 512) * 4096 + (j + 512);

export class Crowds {
  engine: CrowdEngine | null = null; stats = { hive: 0, troops: 0, moved: 0, posts: 0 };
  private was = new WeakMap<object, [number, number]>(); private postT = 0; private posts = new WeakMap<Squad, string>();
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }

  step(dt: number) {
    const g = this.g; if (g.isClient || dt <= 0) return; const ov = g.overrun, S = this.S;
    if (ov) { const L: Body[] = []; for (const e of g.enemies) if (e.alive && e.hunt && e.ov.alt == null) L.push(this.body(e, (ov.bodyM(e) * CROWD.hive) / S, !!e.manual || e.data.vine === 'wall' || !!e.data.nest || !!e.data.mirror)); this.stats.hive = L.length; this.solve('hive', L, dt); }
    else this.lanes(dt);
    const map = !ov && !this.engine; for (const air of [false, true]) { const L: Body[] = []; for (const u of g.units) if (u.alive && u.dropT <= 0 && !u.garrison && !u.isWorker && !!u.data.flies === air) L.push(this.body(u, (u.data.vehicle ? (map ? CROWD.mapVehicle : CROWD.vehicle) : map ? CROWD.mapTroop : CROWD.troop) / S, !!u.manual && !ov?.botUnit?.(u))); if (!air) this.stats.troops = L.length; this.solve(air ? 'air' : 'troops', L, dt); }
    if (!ov && (this.postT -= dt) <= 0) { this.postT = 0.25; this.stand(); }
  }
  private body(o: Unit | Enemy, r: number, fixed: boolean): Body { const w = this.was.get(o); return { o, x: o.x, y: o.y, x0: w ? w[0] : o.x, y0: w ? w[1] : o.y, nx: o.x, ny: o.y, r, fixed }; }

  private solve(group: 'hive' | 'troops' | 'air', L: Body[], dt: number) {
    if (L.length > 1) {
      if (group !== 'air') this.engine?.solve(group, L, dt); space(L, CROWD.passes);
      const most = (CROWD.slide * dt) / this.S, climb = (b: Body) => 'hunt' in b.o && b.o.data.id === 'worm_swarm';
      for (const b of L) { if (b.fixed) continue; let dx = b.nx - b.x, dy = b.ny - b.y; const d = Math.hypot(dx, dy); if (d < 0.02) continue; const cap = Math.max(most, d * CROWD.ease); if (d > cap) { dx *= cap / d; dy *= cap / d; }
        for (const [ax, ay] of [[dx, dy], [dx, 0], [0, dy]]) if ((ax || ay) && this.may(b.o, b.x + ax, b.y + ay, climb(b))) { b.o.x = b.x + ax; b.o.y = b.y + ay; this.stats.moved++; break; } }
    }
    for (const b of L) { const w = this.was.get(b.o); if (w) { w[0] = b.o.x; w[1] = b.o.y; } else this.was.set(b.o, [b.o.x, b.o.y]); }
  }
  /** Nobody is pushed into a wall, the water, or up and down a ledge. */
  private may(o: Unit | Enemy, x: number, y: number, climb: boolean) {
    const g = this.g; if (!('hunt' in o) && o.data.flies) return g.inAir(x, y); if (!g.walkable(x, y, o.x, o.y, climb)) return false; if (!g.overrun?.rounds || climb) return true;
    return g.overrun.levelStep?.(o.x, o.y, x, y) ?? true;
  }

  /** Squads whose posts lie on top of each other stand side by side: the first one there keeps its place, the next takes the closest free one. */
  private stand() {
    const g = this.g, done: { x: number; y: number; r: number; air: boolean }[] = [];
    for (const s of g.squads) {
      const n = s.units.filter((u) => u.alive && !u.garrison).length; if (!n || s.units.some((u) => u.manual || u.isWorker)) continue;
      const big = !!s.data.vehicle, air = !!s.data.flies, r = (n === 1 ? 0 : (s.formation === 'circle' ? 16 : Math.min(34, ((n - 1) / 2) * 18)) + CROWD.room) + (big ? CROWD.hull : CROWD.foot) + CROWD.gap / 2, k = s.rally.x.toFixed(0) + ',' + s.rally.y.toFixed(0);
      const free = (x: number, y: number) => done.every((q) => q.air !== air || (q.x - x) ** 2 + (q.y - y) ** 2 >= (q.r + r) ** 2);
      if (this.posts.get(s) !== k) { this.posts.set(s, k); if (s.off.x || s.off.y) s.off = { x: 0, y: 0 }; }
      if (!free(s.rally.x + s.off.x, s.rally.y + s.off.y)) { for (let i = 0; i < 600; i++) { const a = i * 2.39996, d = 7 * Math.sqrt(i), x = s.rally.x + Math.cos(a) * d, y = s.rally.y + Math.sin(a) * d; if (free(x, y) && (air ? g.inAir(x, y) : g.walkable(x, y))) { s.off = { x: Math.round(Math.cos(a) * d), y: Math.round(Math.sin(a) * d) }; this.stats.posts++; break; } } }
      done.push({ x: s.rally.x + s.off.x, y: s.rally.y + s.off.y, r, air });
    }
  }

  /** Lane enemies: whoever overlaps drifts sideways, as far as the road goes. */
  private lanes(dt: number) {
    const g = this.g, by = new Map<unknown, Enemy[]>(); for (const e of g.enemies) { if (!e.alive || e.hunt || e.ally || e.atBase || e.manual || e.roll || e.chu || e.dig || e.blockedBy || e.data.vine) continue; const p = e.route ?? e.lane; let l = by.get(p); if (!l) by.set(p, (l = [])); l.push(e); }
    const half = g.map.pathWidth * CROWD.road, most = CROWD.drift * dt;
    for (const L of by.values()) { if (L.length < 2) continue; L.sort((a, b) => a.progress - b.progress); const push = new Float32Array(L.length); let wide = 0; for (const e of L) wide = Math.max(wide, e.data.radius);
      for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j], want = (a.data.radius + b.data.radius) * CROWD.lane, along = b.progress - a.progress; if (along >= (a.data.radius + wide) * CROWD.lane) break; if (along >= want) continue;
        const side = b.lateral - a.lateral, need = Math.sqrt(want * want - along * along) - Math.abs(side); if (need <= 0) continue; const s = Math.abs(side) > 0.4 ? Math.sign(side) : a.uid < b.uid ? 1 : -1, wa = b.data.radius ** 2 / (a.data.radius ** 2 + b.data.radius ** 2); push[i] -= s * need * wa; push[j] += s * need * (1 - wa); }
      for (let i = 0; i < L.length; i++) if (push[i]) { const e = L[i], lim = Math.max(Math.abs(e.lateral), half - e.data.radius * 0.35); e.lateral = Math.max(-lim, Math.min(lim, e.lateral + Math.max(-most, Math.min(most, push[i] * 0.5)))); } }
  }
}

/** Take overlaps out of L: bodies that touch are moved apart, the lighter one more. A grid keeps it cheap for big crowds. */
export function space(L: Body[], passes: number) {
  let wide = 0; for (const b of L) wide = Math.max(wide, b.r); const cell = Math.max(8, wide * 2);
  for (let p = 0; p < passes; p++) {
    const G: Cell = new Map(); L.forEach((b, i) => { const k = key(Math.floor(b.nx / cell), Math.floor(b.ny / cell)), c = G.get(k); if (c) c.push(i); else G.set(k, [i]); }); let any = false;
    for (let i = 0; i < L.length; i++) { const a = L[i], ci = Math.floor(a.nx / cell), cj = Math.floor(a.ny / cell);
      for (let u = -1; u <= 1; u++) for (let v = -1; v <= 1; v++) for (const j of G.get(key(ci + u, cj + v)) ?? []) { if (j <= i) continue; const b = L[j]; if (a.fixed && b.fixed) continue;
        let dx = b.nx - a.nx, dy = b.ny - a.ny; const want = a.r + b.r, d2 = dx * dx + dy * dy; if (d2 >= want * want) continue; let d = Math.sqrt(d2);
        if (d < 0.05) { const q = ((i * 7 + j * 13) % 16) * 0.3927; dx = Math.cos(q); dy = Math.sin(q); d = 1; } const over = want - Math.sqrt(d2), wa = a.fixed ? 0 : b.fixed ? 1 : (b.r * b.r) / (a.r * a.r + b.r * b.r); any = true;
        a.nx -= (dx / d) * over * wa; a.ny -= (dy / d) * over * wa; b.nx += (dx / d) * over * (1 - wa); b.ny += (dy / d) * over * (1 - wa); } }
    if (!any) break;
  }
}
