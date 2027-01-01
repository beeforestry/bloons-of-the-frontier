// DESTRUCTION step 2: craters from heavy explosions. The host digs them (from the same blasts that break walls), everybody else is sent the
// list. They change the ground you see and stand on in first person and the map art; lanes, walking and building stay as they were.
import type { Game } from './Game';
import { CRATER, craterR, type Crater } from '../data/craters';
import { softGround } from '../data/softGround';
import { groundH } from '../data/terrain';
import { TUNNEL, along } from '../data/tunnels';

/** id, x, y (px), radius and depth (cm) */
export type CraterState = [number, number, number, number, number][];
export class Craters {
  list: Crater[] = []; /** goes up with every change */ ver = 0;
  private next = 1; private last = -9; private busy: { x: number; y: number; r: number }[] | null = null; private news = false; private look = 0;
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }

  /** The crater whose ground (x, y) is on. */
  at(x: number, y: number) { return this.list.find((c) => Math.hypot(c.x - x, c.y - y) * this.S < c.r * CRATER.edge); }

  /** An explosion of radius r (px). Host only. */
  hit(x: number, y: number, r: number, dmg: number) {
    const g = this.g, S = this.S; let R = craterR(r, dmg, S); if (g.isClient || !R) return;
    // into or right beside an older one: that one gets wider and deeper, so holes never pile up
    let near: Crater | null = null, bd = Infinity; for (const c of this.list) { const d = Math.hypot(c.x - x, c.y - y) * S - 1.15 * c.r; if (d < bd) { bd = d; near = c; } }
    if (near && bd < 1.15 * R) { if (bd > 0 || g.time - this.last < CRATER.every) return;
      const r2 = Math.min(CRATER.big, Math.sqrt(near.r * near.r + 0.3 * R * R)); if (r2 < near.r + 0.12 || !this.free(near.x, near.y, r2, near)) return;
      near.d = Math.max(near.d, this.deep(r2, near.x, near.y)); near.r = r2; this.last = g.time; this.changed(); return; }
    if (dmg < 900 && g.time - this.last < CRATER.every) return;
    const spot = this.room(x, y, R); if (!spot) return;
    this.last = g.time; this.list.push({ id: this.next++, x: Math.round(spot.x), y: Math.round(spot.y), r: spot.r, d: this.deep(spot.r, spot.x, spot.y) }); if (this.list.length > CRATER.cap) this.list.shift(); this.changed();
  }
  /** The biggest hole up to R metres that fits where the blast was or a step beside it. */
  private room(x: number, y: number, R: number) {
    for (; R >= CRATER.small; R -= 0.45) for (let i = 0; i < 9; i++) { const a = (i * Math.PI) / 4, o = i ? (R * 0.45) / this.S : 0, px = x + Math.cos(a) * o, py = y + Math.sin(a) * o; if (this.free(px, py, R)) return { x: px, y: py, r: R }; }
    return null;
  }
  /** How deep a hole of r metres gets here: never down to the water, where feet would stand higher than the ground one sees. 0 = too low for one. */
  private deep(r: number, x: number, y: number) {
    const m = this.g.map; let d: number = Math.min(CRATER.maxDeep, r * CRATER.deep); if (!m.terrain) return d;
    for (let i = 0; i < 17; i++) { const q = i ? (i < 9 ? 0.4 : 0.75) : 0, a = (i * Math.PI) / 4; d = Math.min(d, (groundH(m, x + (Math.cos(a) * q * r) / this.S, y + (Math.sin(a) * q * r) / this.S) - m.terrain.water - CRATER.dry) / (1 - Math.pow(q, 2.4))); }
    return d < CRATER.shallow ? 0 : d;
  }
  /** Room for a hole of R metres: soft level ground, and nothing standing on it that would be left hanging. */
  free(x: number, y: number, R: number, but?: Crater): boolean {
    const g = this.g, S = this.S, p = (R * 1.12) / S; if (!softGround(g.map, x, y, p) || !this.deep(R, x, y)) return false;
    for (const o of this.standing()) if (Math.hypot(o.x - x, o.y - y) < o.r + p) return false;
    for (const t of g.towers) if (t.alive && Math.hypot(t.x - x, t.y - y) < p + 14) return false;
    for (const o of g.obstacles) if (o.alive && Math.hypot(o.x - x, o.y - y) < p + 20) return false;
    const ov = g.overrun; if (ov) for (const s of [...(ov.stations ?? []), ...(ov.rounds?.racks ?? [])]) if (Math.hypot(s.x - x, s.y - y) < p + 14) return false;
    if (this.landing(x, y, R)) return false;
    for (const q of g.tunnels.list) { const a = along(q, x, y, S); if (Math.abs(a.s) < TUNNEL.w + R * 1.9 + 0.5 && a.t > -R * 1.9 && a.t < q.len + R * 1.9) return false; } // t288: no hole into a passage's roof
    for (const c of this.list) if (c !== but && Math.hypot(c.x - x, c.y - y) * S < 1.15 * (c.r + R)) return false;
    return true;
  }
  /** Where the rescue flight sets down at the end of a survival match (uplink.ts) the ground stays level. */
  private landing(x: number, y: number, R: number) { const at = this.g.overrun?.uplink?.at; return !!at && Math.hypot(at.x - x, at.y - y) * this.S < R * CRATER.edge + 4; }
  /** t288: nothing that stays put within r px? */
  bare(x: number, y: number, r: number) { for (const o of this.standing()) if (Math.hypot(o.x - x, o.y - y) < o.r + r) return false; return !this.landing(x, y, (r * this.S) / CRATER.edge); }
  /** Fill in the holes a tunnel's mouth takes the place of. */
  clear(f: (c: Crater) => boolean) { const keep = this.list.filter((c) => !f(c)); if (keep.length !== this.list.length) { this.list = keep; this.changed(); } }
  /** What never moves: the base, walls and structures (broken ones have their rubble there), trees. */
  private standing() {
    if (this.busy) return this.busy; const g = this.g, m = g.map, S = this.S, out: { x: number; y: number; r: number }[] = [{ x: g.hq.x, y: g.hq.y, r: 6.5 / S }];
    for (const p of g.pads) out.push({ x: p.x, y: p.y, r: 5 / S });
    for (const s of g.blocks.list) { const r = (Math.hypot(s.layout.rx, s.layout.rz) + 0.4) / S; out.push({ x: s.x, y: s.y, r }); if (s.seat) out.push({ x: s.seat[0], y: s.seat[1], r }); }
    for (const [, x, y] of [...(m.deco ?? []), ...(m.terrain?.props ?? [])]) out.push({ x, y, r: 0 });
    return (this.busy = out);
  }
  private changed() { this.ver++; this.news = true; }
  /** Somebody built on a hole, or the rescue flight is to land there: it is filled in first. Host only, twice a second. */
  step(dt: number) {
    if (this.g.isClient || !this.list.length || (this.look -= dt) > 0) return; this.look = 0.5; const S = this.S;
    const keep = this.list.filter((c) => !this.landing(c.x, c.y, c.r) && !this.g.towers.some((t) => t.alive && Math.hypot(t.x - c.x, t.y - c.y) * S < c.r * 1.2 + 1)); if (keep.length !== this.list.length) { this.list = keep; this.changed(); }
  }
  state(): CraterState { return this.list.map((c) => [c.id, c.x, c.y, Math.round(c.r * 100), Math.round(c.d * 100)]); }
  /** For the snapshot: the list when it changed since last time. */
  drain(): CraterState | null { if (!this.news) return null; this.news = false; return this.state(); }
  /** Take over the host's (or a save's) list. */
  load(s: unknown) {
    const m = this.g.map, out: Crater[] = [];
    if (Array.isArray(s)) for (const q of s.slice(0, CRATER.cap) as unknown[]) { if (!Array.isArray(q) || q.length < 5 || !q.every((v) => Number.isFinite(v))) continue; const [id, x, y, r, d] = q as number[];
      if (x < 0 || y < 0 || x > m.width || y > m.height || r < 50 || r > CRATER.big * 100 || d < 5 || d > CRATER.maxDeep * 100) continue; out.push({ id, x, y, r: r / 100, d: d / 100 }); }
    if (JSON.stringify(out.map((c) => [c.id, c.x, c.y, Math.round(c.r * 100)])) === JSON.stringify(this.list.map((c) => [c.id, c.x, c.y, Math.round(c.r * 100)]))) return;
    this.list = out; this.next = Math.max(this.next, ...out.map((c) => c.id + 1)); this.changed();
  }
}
