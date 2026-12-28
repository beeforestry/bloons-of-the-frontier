// t249: MARK. Point at an enemy and mark it: everyone sees it, and every tower and troop that can reach it shoots it first, whatever its own
// priority says. One mark at a time for the whole team, the newest wins. The host keeps it; guests ask (Sync op 'mark') and get it in the
// snapshot (MK). Survivors and defenders only: nobody on the hive's side marks for the towers.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { dist } from '../core/math';

/** seconds a mark lasts; how close to an enemy a tap on the map has to be, beyond its body: map px, and at least this many px of your screen
 *  (zoomed out on a phone an enemy is smaller than a thumb) */
export const MARK = { s: 10, tap: 16, thumb: 24 } as const;

export class Mark {
  /** who is marked, seconds left, who marked it */ e: Enemy | null = null; t = 0; pid = 0;
  constructor(private g: Game) {}
  /** Can it be marked at all? */
  ok(e: Enemy | null | undefined): e is Enemy { return !!e && e.alive && !e.ally && e.data.vine !== 'bomb'; }
  /** Is this player on the towers' side? */
  may(pid: number): boolean {
    const g = this.g; if (g.invader >= 0) return pid !== g.invader; const p = (g.overrun as unknown as { players?: { pid: number; role: string; side?: string }[] } | null)?.players?.find((q) => q.pid === pid);
    return !p || (p.role !== 'turned' && p.role !== 'turning' && p.side !== 'hive');
  }
  /** Your own press: runs here, or asks the host. */
  press(e: Enemy | null | undefined): boolean { if (!this.ok(e) || !this.may(this.g.localPid)) return false; if (this.g.netMark) this.g.netMark(e); else this.put(e, this.g.localPid); return true; }
  /** Host (or alone): this one first, from now on. Marking it again renews it. */
  put(e: Enemy | null | undefined, pid: number) { if (!this.ok(e) || !this.may(pid)) return; const fresh = this.e !== e; this.show(e, MARK.s, pid); if (fresh) this.g.sfx('select'); }
  private show(e: Enemy | null, t: number, pid: number) { if (this.e && this.e !== e) this.e.marked = false; this.e = e; this.t = e ? t : 0; this.pid = pid; if (e) e.marked = true; }
  step(dt: number) { if (this.e && ((this.t -= dt) <= 0 || !this.ok(this.e))) this.show(null, 0, 0); }
  /** The enemy under a click on the map, or the closest one within a thumb's width. */
  at(p: { x: number; y: number }, zoom = 1): Enemy | null {
    const near = Math.max(MARK.tap, MARK.thumb / zoom); let best: Enemy | null = null, bd = Infinity; for (const e of this.g.enemies) { if (!this.ok(e)) continue; const y = e.data.ship ? e.y - 50 : e.y, d = dist({ x: e.x, y }, p) - Math.max(e.data.radius, e.data.size * 0.35); if (d < near && d < bd) { bd = d; best = e; } } return best;
  }
  snap() { return this.e ? [this.e.uid, Math.round(this.t * 10) / 10, this.pid] : undefined; }
  load(q: number[] | undefined, local: (uid: number) => object | undefined) { const e = q && (local(q[0]) as Enemy | undefined); if (e !== this.e && e) this.g.sfx('select'); this.show(e ?? null, q?.[1] ?? 0, q?.[2] ?? 0); }
}
