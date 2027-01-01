// t289: one Chupacabra as a view follows him: what he does in the match (game/chupa.ts), turned into how he holds himself (game/chupaPose.ts), without jumps.
// The map and first person each keep their own. Drawing only.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Track } from '../fps/attackTrack';
import { CHUPA_UNIT, CSHEET, chupaRest } from './chupaPose';
import { CHUPA } from './chupa';

/** Seconds a dead one takes to go over, lies there, sinks away; metres of one whole stride walking and bounding. */
export const CHUPA_DIE = { over: 0.55, lie: 3.6, gone: 0.8 } as const, WALK_M = 2.45 * CHUPA_UNIT, BOUND_M = 5.5 * CHUPA_UNIT;
const TAU = Math.PI * 2, to = (v: number, want: number, step: number) => (v < want ? Math.min(want, v + step) : Math.max(want, v - step)), turn1 = (x: number) => ((x % TAU) + TAU) % TAU;

export class ChupaMind {
  readonly q = chupaRest(); /** seconds since he died, -1 = alive */ dead = -1; x = 0; y = 0; a = 0; seenAt = 0; /** metres a second, smoothed */ v = 0; private on = false; private landed = 9;
  constructor(readonly e: Enemy) {}
  /** One frame. m = metres he covers, as drawn, for each px he moves. */
  step(g: Game, dt: number, m: number, tk: Track | null = null) {
    const e = this.e, q = this.q, c = e.chu; q.t += dt; if (this.dead >= 0) return this.dying(dt); this.seenAt = g.time;
    const d = this.on && dt > 0 ? Math.min(60, Math.hypot(e.x - this.x, e.y - this.y)) * m : 0, still = e.stunT > 0 || e.el?.frozenT > 0; this.on = true; this.x = e.x; this.y = e.y; this.a = e.ang; if (still) q.t -= dt;
    const s = c?.s, was = q.leap >= 0;
    q.leap = s === 'leap' ? Math.min(1, c!.t / c!.dur) : -1; if (was && q.leap < 0) this.landed = 0; else this.landed += dt;
    q.coil = s === 'coil' ? Math.min(1, (c!.t / c!.dur) * 1.5) : to(q.coil, 0, dt * 9); q.drain = to(q.drain, s === 'drain' ? 1 : 0, dt * (s === 'drain' ? 9 : 5)); q.hiss = to(q.hiss, s === 'shy' ? 1 : 0, dt * 6);
    q.miss = to(q.miss, s === 'sprawl' && c!.dur - c!.t > 0.3 ? 1 : 0, dt * (s === 'sprawl' ? 11 : 4));
    const busy = s === 'leap' || s === 'coil' || s === 'drain' || s === 'sprawl', v = dt > 0 && !busy ? d / dt : 0; this.v += (v - this.v) * Math.min(1, dt * 9); if (busy) this.v = 0;
    q.go = to(q.go, busy ? 0 : Math.min(1, this.v / 0.45), dt * 6); const fast = s === 'back' || s === 'dash' || this.v > 4.4; q.run = to(q.run, fast && this.v > 1 ? 1 : 0, dt * 5);
    if (!still && !busy) q.walk = (q.walk + (d / (WALK_M + (BOUND_M - WALK_M) * q.run)) * TAU) % TAU;
    // the claws: drawn back before the next one, across and through when it lands (at 0.44 of the swipe)
    q.swipe = !c && tk && tk.k === 'claws' ? (tk.p >= 0 ? (tk.p < 0.4 ? 0.44 + tk.p * 1.4 : tk.coil > 0 ? 0.32 * tk.coil : -1) : -1) : -1;
  }
  die() { this.dead = 0; }
  private dying(dt: number) {
    const q = this.q; this.dead += dt; for (const k of ['coil', 'drain', 'hiss', 'miss', 'go', 'run'] as const) q[k] = to(q[k], 0, dt * 5); q.leap = -1; q.swipe = -1; q.dead = Math.min(1, this.dead / CHUPA_DIE.over); q.t -= dt * Math.min(1, this.dead / 2); // the last twitches die away
  }
  get over() { return this.dead > CHUPA_DIE.lie + CHUPA_DIE.gone; }
  /** 1 .. 0 while he sinks away. */
  get left() { return this.dead < CHUPA_DIE.lie ? 1 : Math.max(0, 1 - (this.dead - CHUPA_DIE.lie) / CHUPA_DIE.gone); }
  /** The picture of the map's sheet that fits. */
  sheet(): number {
    const q = this.q, at = (n: number) => Math.floor((turn1(q.walk) / TAU) * n) % n; if (this.dead >= 0) return this.dead < 0.2 ? CSHEET.miss : CSHEET.dead;
    if (q.leap >= 0) return q.leap < 0.62 ? CSHEET.leap : CSHEET.leap + 1; if (q.drain > 0.5) return CSHEET.drain + (Math.sin(q.t * 9) > 0 ? 1 : 0); if (q.miss > 0.4) return CSHEET.miss; if (q.coil > 0.3) return CSHEET.coil; if (q.hiss > 0.5) return CSHEET.hiss; if (q.run > 0.5) return CSHEET.run + at(CSHEET.runs); return at(CSHEET.walk);
  }
}
/** All of them in one view. */
export class ChupaMinds {
  readonly all = new Map<Enemy, ChupaMind>();
  of(e: Enemy): ChupaMind { let m = this.all.get(e); if (!m) this.all.set(e, (m = new ChupaMind(e))); return m; }
  /** Who is dying now. One that went while nobody was looking is simply gone. */
  fallen(g: Game): ChupaMind[] {
    if (!this.all.size) return []; const out: ChupaMind[] = [];
    for (const [e, m] of this.all) { if (e.alive && (g.enemies.includes(e) || g.allies.includes(e))) continue; if (m.dead < 0) { if (e.alive || g.time - m.seenAt > 0.6 || !g.deaths.some((d) => d.uid === e.uid && !d.layer)) { this.all.delete(e); continue; } m.die(); } if (m.over) { this.all.delete(e); continue; } out.push(m); }
    return out;
  }
}
/** He goes over in one piece, so no bits of him fly (Debris.ts, popfx.ts, Possess.ts). */
export const dropsOver = (d: { id: string; layer?: boolean }) => d.id === CHUPA.id && !d.layer;
