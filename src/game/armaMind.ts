// t269: one Boulder Armadillo as a view follows him: what he does in the match (game/roller.ts), turned into how he holds himself (game/armaPose.ts), without jumps.
// The map and first person each keep their own. Drawing only.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Track } from '../fps/attackTrack';
import { ARMA_UNIT, SHEET, armaRest } from './armaPose';
import { ROLL } from './roller';

/** Seconds a dead one takes to go over, lies there, sinks away; radius of the ball, metres of one whole stride. */
export const ARMA_DIE = { over: 0.6, lie: 3.6, gone: 0.8 } as const, BALL_M = 1.05 * ARMA_UNIT, STRIDE_M = 2 * ARMA_UNIT, TAU = Math.PI * 2;
/** The fastest a ball is seen to turn (rad a second): past that a screen shows it standing still or going backwards. */
const WHIRL = 34;
const to = (v: number, want: number, step: number) => (v < want ? Math.min(want, v + step) : Math.max(want, v - step));

export class ArmaMind {
  readonly q = armaRest(); /** seconds since he died, -1 = alive */ dead = -1; x = 0; y = 0; a = 0; /** how fast the ball turns, rad a second */ whirl = 0; seenAt = 0; private on = false;
  constructor(readonly e: Enemy) {}
  /** One frame. m = metres he covers, as drawn, for each px he moves. */
  step(g: Game, dt: number, m: number, tk: Track | null = null) {
    const e = this.e, q = this.q; q.t += dt; if (this.dead >= 0) return this.dying(dt); this.seenAt = g.time;
    const d = this.on && dt > 0 ? Math.min(60, Math.hypot(e.x - this.x, e.y - this.y)) * m : 0, r = e.roll, still = e.stunT > 0 || e.el?.frozenT > 0; this.on = true; this.x = e.x; this.y = e.y; this.a = e.ang;
    if (r?.s === 'wind') { // in with head and paws, then he revs up on the spot
      const k = Math.min(1, r.t / r.dur); q.curl = Math.max(q.curl, Math.min(1, k / 0.5)); this.whirl = k < 0.5 ? 0 : (k - 0.5) * 2 * 16; q.daze = 0;
    } else if (r?.s === 'roll') { q.curl = 1; q.daze = 0; this.whirl = dt > 0 ? Math.min(WHIRL, d / dt / BALL_M) : this.whirl; }
    else if (r?.s === 'daze') { this.whirl *= Math.exp(-dt * 9); q.curl = to(q.curl, 0, dt * 2.6); const left = r.dur - r.t; q.daze = to(q.daze, left > 0.35 || r.dur > 8 ? (r.crash ? 1 : 0.55) : 0, dt * 3.4); }
    else { this.whirl = 0; q.curl = to(q.curl, 0, dt * 3); q.daze = to(q.daze, 0, dt * 3.4); }
    if (q.curl > 0.4) q.spin += this.whirl * dt; else { const s = ((q.spin % TAU) + TAU) % TAU; q.spin = s < Math.PI ? to(s, 0, dt * 8) : to(s, TAU, dt * 8); } // (it comes to rest the right way up)
    q.brace = to(q.brace, r ? 0 : g.rollers.ducked(e) ? 1 : 0, dt * 7);
    const v = dt > 0 ? d / dt : 0; q.go = to(q.go, !r || r.s === 'back' ? Math.min(1, v / 0.5) : 0, dt * 5); if (!still) q.walk = (q.walk + (d / STRIDE_M) * TAU) % TAU; if (still) q.t -= dt;
    // the claws: drawn back before the next one, up and through when it lands (at 0.44 of the swipe)
    q.swipe = !r && tk && tk.k === 'claws' ? (tk.p >= 0 ? (tk.p < 0.4 ? 0.44 + tk.p * 1.4 : tk.coil > 0 ? 0.32 * tk.coil : -1) : -1) : -1;
  }
  die() { this.dead = 0; }
  private dying(dt: number) {
    const q = this.q; this.dead += dt; this.whirl *= Math.exp(-dt * 6); q.spin += this.whirl * dt; q.curl = to(q.curl, 0.12, dt * 2.4); if (q.curl < 0.4) q.spin *= Math.exp(-dt * 6); q.brace = to(q.brace, 0, dt * 4); q.daze = to(q.daze, 0, dt * 3); q.swipe = -1; q.go = to(q.go, 0, dt * 5); q.dead = Math.min(1, this.dead / ARMA_DIE.over);
    q.t -= dt * Math.min(1, this.dead / 2); // the last twitches die away
  }
  get over() { return this.dead > ARMA_DIE.lie + ARMA_DIE.gone; }
  /** 1 .. 0 while he sinks away. */
  get left() { return this.dead < ARMA_DIE.lie ? 1 : Math.max(0, 1 - (this.dead - ARMA_DIE.lie) / ARMA_DIE.gone); }
  /** The picture of the map's sheet that fits, the one that follows it, and how far towards that one it is. */
  sheet(): { p: number; next: number; f: number } {
    const q = this.q; if (this.dead >= 0) return { p: this.dead < 0.3 ? (q.curl > 0.5 ? SHEET.curl : SHEET.daze) : SHEET.dead, next: -1, f: 0 };
    if (q.curl > 0.82) { const u = ((((q.spin / TAU) % 1) + 1) % 1) * SHEET.rolls, i = Math.floor(u) % SHEET.rolls; return { p: SHEET.roll + i, next: SHEET.roll + ((i + 1) % SHEET.rolls), f: u - Math.floor(u) }; }
    if (q.curl > 0.3) return { p: SHEET.curl, next: -1, f: 0 }; if (q.daze > 0.4) return { p: SHEET.daze, next: -1, f: 0 }; if (q.brace > 0.5) return { p: SHEET.brace, next: -1, f: 0 };
    return { p: Math.floor((((q.walk / TAU) % 1) + 1) % 1 * SHEET.walk) % SHEET.walk, next: -1, f: 0 };
  }
}
/** All of them in one view. */
export class ArmaMinds {
  readonly all = new Map<Enemy, ArmaMind>();
  of(e: Enemy): ArmaMind { let m = this.all.get(e); if (!m) this.all.set(e, (m = new ArmaMind(e))); return m; }
  /** Who is dying now. One that went while nobody was looking is simply gone. */
  fallen(g: Game): ArmaMind[] {
    if (!this.all.size) return []; const out: ArmaMind[] = [];
    for (const [e, m] of this.all) { if (e.alive && (g.enemies.includes(e) || g.allies.includes(e))) continue; if (m.dead < 0) { if (e.alive || g.time - m.seenAt > 0.6 || !g.deaths.some((d) => d.uid === e.uid && !d.layer)) { this.all.delete(e); continue; } m.die(); } if (m.over) { this.all.delete(e); continue; } out.push(m); }
    return out;
  }
}
/** He goes over in one piece, so no bits of him fly (Debris.ts, popfx.ts, Possess.ts). */
export const topples = (d: { id: string; layer?: boolean }) => d.id === ROLL.id && !d.layer;
