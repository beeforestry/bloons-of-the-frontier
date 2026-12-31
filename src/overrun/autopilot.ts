// The autopilot: while a player looks at the tactical map their survivor goes on defending itself. It is the AI squadmates' head (bots.ts)
// with the ambition taken out: it steers with the same controls as a person (same walls, magazine, reload and damage), so it sees and hits
// nothing a player couldn't, and it never buys, builds, revives, uses an ability or goes anywhere.
//   Shoots at: what comes close, what is about to shoot, and whatever hurt it a moment ago.
//   Moves: a few steps back from what wants to bite it and out of a boss's red zone, then back to the spot where you left it.
// Host only, for every player of the match; a guest's survivor is steered here too, and the guest sees it like any teammate.
import type { Overrun, OvPlayer } from './Overrun';
import { Brain, type Goal } from './bots';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { ManualCtl, Vec } from '../core/types';
import { hasFine } from '../data/terrain';

export const GUARD = {
  /** how close (m) a bug may come before it is a threat */ notice: 20,
  /** seconds it remembers who hurt it, however far off */ grudge: 6,
  /** m: room it keeps from bugs, healthy / badly hurt; the most it leaves its spot */ keep: 5, keepHurt: 12, tether: 6,
  /** a swordsman goes this far (m) from his spot for a bug */ blade: 5,
  /** pushed or dragged further than this (m), it settles where it ended up */ lost: 18,
} as const;
const D = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** Is this bug a danger to that survivor right now? */
export function threatens(ov: Overrun, u: Unit, e: Enemy, d = D(e, u) - ov.px(ov.bodyM(e))): boolean {
  if (e.data.nest) return false; // it only sits there
  if (e.data.vine === 'wall') return d < ov.px(3);
  return d < ov.px(GUARD.notice) || e.ov.windup != null || (u.lastFoe === e && ov.g.time - u.foeAt < GUARD.grudge);
}

class Guard extends Brain {
  /** where the player left it */ post: Vec | null = null;
  protected leash = GUARD.tether; protected stray = 0; protected keep = GUARD.keep; protected keepHurt = GUARD.keepHurt;

  take(u: Unit) {
    super.take(u); this.g.melee.rest(u); // the player's last blow is not ours to finish
    Object.assign(u.manual!, { auto: true, lamp: !u.lampOff, aim: (this.aim = u.aimed) }); this.post = this.lead = { x: u.x, y: u.y };
  }
  /** The player is back (or gone). */
  off() { this.unit = null; this.post = null; }

  protected threats(u: Unit, r: number) { return super.threats(u, r).filter((q) => threatens(this.ov, u, q.e, q.d)); }
  protected think(u: Unit): Goal {
    if (D(u, this.post!) > this.px(GUARD.lost)) this.post = { x: u.x, y: u.y }; this.lead = this.post;
    const q = this.ov.downed().find((o) => o.reviver === this.p.pid); // a revive the player began goes on: it stays by the body
    return q ? { kind: 'revive', at: { x: q.bodyX, y: q.bodyY }, pid: q.pid } : { kind: 'follow', at: this.post! };
  }
  protected act() { /* spends nothing, builds nothing */ }

  protected walk(u: Unit, m: ManualCtl, dt: number, thr: { e: Enemy; d: number }[]) {
    const map = this.g.map, stay = () => { m.mx = m.my = 0; m.sprint = false; };
    // a parked vehicle stays parked; and El Morro's real walls are only known while the host is in first person: without them it could step off a rampart
    if (u.data.vehicle || (map.id === 'morro' && !(hasFine(map) && this.ground()?.ready))) { stay(); return; }
    super.walk(u, m, dt, thr); m.sprint = false;
    // a red zone or a falling bomb: out of it first, wherever that is
    const out = this.ov.powers.wayOut(u, 1);
    if (out != null) { for (const k of [0, 0.5, -0.5, 1, -1]) if (this.free(u, out + k)) { m.mx = Math.cos(out + k); m.my = Math.sin(out + k); m.sprint = true; break; } return; }
    if (Math.hypot(m.mx, m.my) < 0.05) return;
    // the tether: past it only the part of the step that doesn't lead further away; never out of the landing circle it was left to hold
    const P = this.post!, d = D(u, P), at = { x: u.x + m.mx * this.px(0.5), y: u.y + m.my * this.px(0.5) }, up = this.ov.uplink;
    if (up.inside(u) && !up.inside(at)) { stay(); return; }
    if (d < this.px(GUARD.tether - 0.5) || D(at, P) <= d) return;
    const ox = (u.x - P.x) / d, oy = (u.y - P.y) / d, away = m.mx * ox + m.my * oy; if (away > 0) { m.mx -= away * ox; m.my -= away * oy; }
  }
}

export class Guards {
  private heads = new Map<number, Guard>();
  constructor(private ov: Overrun) {}
  /** somebody is on the map right now */
  busy = false;
  of(pid: number) { return this.heads.get(pid); }
  /** Host, once a step. `holdFire` marks a survivor whose player has left first person for the map. */
  step(dt: number) {
    this.busy = false;
    for (const p of this.ov.players) {
      if (p.bot) continue; const u = p.unit; let h = this.heads.get(p.pid);
      if (p.role !== 'survivor' || !u?.alive || !u.holdFire || (u.manual && !u.manual.auto)) { h?.off(); continue; }
      if (this.ov.brains?.off) { if (u.manual) { u.manual = null; u.possessedBy = -1; u.squad.manual = false; } h?.off(); continue; } // test hook: noBrains
      if (!h) this.heads.set(p.pid, (h = new Guard(this.ov, p, this.ov.brains!.ground)));
      this.busy = true; h.step(dt);
    }
  }
}

/** What the player reads on the tactical map about the survivor they left behind (works on a guest's copy too). */
export function guardLine(ov: Overrun, p: OvPlayer): { text: string; bad: boolean } | null {
  const u = p.unit; if (p.role !== 'survivor' || !u?.alive || ov.phase !== 'live') return null;
  let n = 0; for (const e of ov.g.enemies) if (e.alive && e.hunt && !e.ally && threatens(ov, u, e)) n++;
  const hp = Math.max(1, Math.round(u.health.frac * 100)), bad = u.health.frac < 0.35;
  return { bad, text: `🛡 Autopilot: ${n ? `fighting ${n} ${n === 1 ? 'bug' : 'bugs'}` : 'all quiet'} · ${hp}% health${bad ? ' · go back!' : ''}` };
}
