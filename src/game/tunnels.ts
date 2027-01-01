// t288: tunnels. The host blasts them (bought at a crater in survival, or two craters joined by a really heavy explosion) and everybody else is sent
// the list. The map has one height per spot, so every body that can go below remembers for itself which level it is on: whoever comes to
// the covered part through a mouth is below, whoever steps on it from the side is above. That follows from the way it walked, so it needs
// no messages. Hunters have to come in through the mouths, nobody is bitten through the ground, and what is too heavy breaks through.
import type { Game } from './Game';
import { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import { softGround } from '../data/softGround';
import { bareH, groundH } from '../data/terrain';
import { TUNNEL, along, covered, floorAt, mppOf, over, rampAt, spot, type Tunnel } from '../data/tunnels';

type Vec = { x: number; y: number }; type Body = Unit | Enemy;
/** id, x, y (px), angle (mrad), length (cm) */
export type TunnelState = [number, number, number, number, number][];
interface Where { q: Tunnel; t: number; s: number; below: boolean }
export class Tunnels {
  list: Tunnel[] = []; /** goes up with every change */ ver = 0;
  /** the bodies on or under a passage now (terrain.ts asks for their height) */ readonly bodies: { o: Body; below: boolean }[] = [];
  private lvl = new WeakMap<object, { id: number; below: boolean }>(); private next = 1; private news = false; private weight = new Map<number, number>(); private look = 0;
  constructor(private g: Game) {}
  private get S() { return mppOf(this.g.map); }
  private ground = (x: number, y: number) => groundH(this.g.map, x, y);

  // ---------------------------------------------------------------- who is where
  /** In / on which tunnel is this one, and is it below? Null = on plain ground. */
  where(o: Vec): Where | null {
    for (const q of this.list) { const { t, s } = along(q, o.x, o.y, this.S); if (Math.abs(s) > TUNNEL.w || t <= 0 || t >= q.len) continue;
      const k = this.lvl.get(o); return { q, t, s, below: covered(q, t) ? !!k && k.id === q.id && k.below : rampAt(q, t) > 1 }; }
    return null;
  }
  /** Under the ground, out of sight of everything above? */
  hidden(o: Vec): boolean { if (!this.list.length) return false; const w = this.where(o); return !!w && w.below && covered(w.q, w.t); }
  /** The floor someone stands on down there; null = not below. */
  floorOf(o: Vec): number | null { const w = this.list.length ? this.where(o) : null; return w?.below ? covered(w.q, w.t) ? floorAt(w.q, w.t, this.S, (a, b) => bareH(this.g.map, a, b)) : bareH(this.g.map, o.x, o.y) - rampAt(w.q, w.t) : null; }
  /** Is there earth between these two? (One under the roof, the other neither below nor in line with a mouth.) */
  apart(a: Vec, b: Vec): boolean {
    if (!this.list.length) return false; const ha = this.hidden(a), hb = this.hidden(b); if (!ha && !hb) return false;
    const [u, o, both] = ha ? [a, b, hb] : [b, a, false], q = this.where(u)!.q; if (both) return this.where(o)!.q !== q; const p = along(q, o.x, o.y, this.S); return Math.abs(p.s) > TUNNEL.w * 1.6 || covered(q, p.t);
  }
  /** Is a line between two heights stopped by the ground over or beside a passage at this spot? Null = no passage here: the plain ground decides. */
  earth(x: number, y: number, z: number): boolean | null { const c = this.list.length ? over(this.list, x, y, this.S) : null; if (!c) return null; const f = floorAt(c.q, c.t, this.S, (a, b) => bareH(this.g.map, a, b)); return z < f || (z > f + TUNNEL.head && z < bareH(this.g.map, x, y)); }
  /** An open ramp: AI squadmates walk round it. */
  ramp(x: number, y: number) { for (const q of this.list) { const { t, s } = along(q, x, y, this.S); if (Math.abs(s) <= TUNNEL.w + 0.5 && t > 0 && t < q.len && !covered(q, t)) return true; } return false; }
  /** May a body below not go from here to there? The earth walls hold it. */
  wall(o: Vec, x: number, y: number): boolean { if (!this.list.length) return false; const w = this.where(o); if (!w?.below) return false; const p = along(w.q, x, y, this.S); return Math.abs(p.s) > TUNNEL.w - 0.25 && Math.abs(p.s) > Math.abs(w.s) && p.t > 0 && p.t < w.q.len; }
  /** Where a hunter has to go first to get at its prey on another level. Null = straight on. */
  way(e: Body, prey: Vec): Vec | null {
    if (!this.list.length) return null; const S = this.S, a = this.where(e), low = !!a?.below, b = this.where(prey), u = !!b && b.below && covered(b.q, b.t); if (!low && !u) return null;
    if (low && b && b.below && b.q === a!.q) return prey; // both in the same one: along it
    const q = low ? a!.q : b!.q, far = low ? prey : e, near = low ? a!.t : b!.t, end = (t: number) => { const p = spot(q, t, 0, S); return { p, d: Math.hypot(p.x - far.x, p.y - far.y) * S + Math.abs(t - near) }; };
    const A = end(-1.4), B = end(q.len + 1.4); if (low) return A.d < B.d ? A.p : B.p;
    const m = along(q, e.x, e.y, S); if (Math.abs(m.s) < TUNNEL.w * 0.7 && ((m.t > -3 && m.t < TUNNEL.ramp) || (m.t < q.len + 3 && m.t > q.len - TUNNEL.ramp))) return spot(q, b!.t, 0, S); // in line with a mouth: in
    return A.d < B.d ? A.p : B.p;
  }

  // ---------------------------------------------------------------- digging
  /** A tunnel from (x, y) about the way `a`, as long as the ground allows. */
  plan(x: number, y: number, a: number, len?: number): Tunnel | null {
    if (!softGround(this.g.map, x, y, 4)) return null;
    for (const L of len ? [len] : TUNNEL.lens) for (const d of len ? [0] : TUNNEL.turn) { const q = { id: 0, x: Math.round(x), y: Math.round(y), a: Math.round((a + d) * 1000) / 1000, len: L }; if (this.fits(q)) return q; }
    return null;
  }
  private fits(q: Tunnel): boolean {
    const g = this.g, m = g.map, S = this.S, W = TUNNEL.w + 0.7, sea = m.terrain?.water ?? -99;
    for (let t = -0.8; t <= q.len + 0.8; t += 0.8) {
      const p = spot(q, t, 0, S), open = !covered(q, t); if (!softGround(m, p.x, p.y, W / S)) return false;
      const gate = g.overrun?.stations; if (gate && open) for (const s of gate) if (Math.hypot(s.x - p.x, s.y - p.y) * S < W + 2) return false;
      for (const o of this.list) for (let k = -1; k < o.len + 1; k += 1.5) { const r = spot(o, k, 0, S); if (Math.hypot(r.x - p.x, r.y - p.y) * S < 2 * TUNNEL.w + TUNNEL.apart) return false; }
      for (const o of g.towers) if (o.alive && Math.hypot(o.x - p.x, o.y - p.y) * S < W + 1.4) return false;
      for (const o of g.obstacles) if (o.alive && Math.hypot(o.x - p.x, o.y - p.y) * S < W + 1) return false;
      if (!g.craters.bare(p.x, p.y, W / S)) return false;
      if (open) { const c = this.ground(p.x, p.y); for (const s of [-W, W]) { const r = spot(q, t, s, S); if (Math.abs(this.ground(r.x, r.y) - c) > 1) return false; } if (c - TUNNEL.deep < sea + TUNNEL.dry) return false; continue; }
      const f = floorAt(q, t, S, this.ground); if (f < sea + TUNNEL.dry) return false; for (const s of [-W, 0, W]) { const r = spot(q, t, s, S), h = this.ground(r.x, r.y) - f; if (h < TUNNEL.min || h > TUNNEL.max) return false; }
    }
    return true;
  }
  /** Blast it. Host only. False = no room for one more. */
  dig(q: Tunnel): boolean {
    const g = this.g, S = this.S; if (g.isClient) return false;
    if (this.list.length >= TUNNEL.cap) { const old = this.list.find((o) => !this.inside(o).length); if (!old) return false; this.list = this.list.filter((o) => o !== old); }
    this.list.push({ ...q, id: this.next++ }); g.craters.clear((c) => { const p = along(q, c.x, c.y, S), r = c.r * 1.6 + TUNNEL.w; return Math.abs(p.s) < r && p.t > -r && p.t < q.len + r; }); this.changed();
    for (const t of [TUNNEL.ramp * 0.6, q.len / 2, q.len - TUNNEL.ramp * 0.6]) { const p = spot(q, t, 0, S); g.fx({ kind: 'dust', x: p.x, y: p.y, r: 60, color: '#8a6d4a', dur: 1 }); }
    g.sfx('explosion', q.x, q.y); g.shake(6, true); return true;
  }
  /** A really heavy blast into a hole breaks through to the next one. */
  join(at: Vec) {
    const g = this.g, S = this.S; if (g.isClient || this.list.length >= TUNNEL.cap) return;
    const near = g.craters.list.map((c) => ({ c, d: Math.hypot(c.x - at.x, c.y - at.y) * S })).filter((o) => o.d >= TUNNEL.join[0] && o.d <= TUNNEL.join[1]).sort((p, q) => p.d - q.d);
    for (const { c, d } of near) { const q = this.plan(at.x, at.y, Math.atan2(c.y - at.y, c.x - at.x), Math.round(d * 10) / 10); if (q) { this.dig(q); return; } }
  }
  /** Everybody below in this one. */
  inside(q: Tunnel): Body[] { return [...this.g.units, ...this.g.enemies].filter((o) => o.alive && this.where(o)?.q === q && this.where(o)!.below); }
  /** The roof comes down: whoever was below is dug out on top, hurt. Host only. */
  collapse(q: Tunnel, at: Vec) {
    const g = this.g, hurt = this.inside(q); if (g.isClient || !this.list.includes(q)) return;
    this.list = this.list.filter((o) => o !== q); this.weight.delete(q.id); this.changed();
    for (const o of hurt) { if (o instanceof Unit) o.takeDamage(g, o.health.max * TUNNEL.bury); else if (!o.data.boss) o.takeDamage(g, o.maxHp * TUNNEL.bury, 'melee', at); }
    for (let t = TUNNEL.ramp; t < q.len; t += 5) { const p = spot(q, t, 0, this.S); g.fx({ kind: 'dust', x: p.x, y: p.y, r: 70, color: '#8a6d4a', dur: 1.2 }); }
    g.sfx('explosion', at.x, at.y); g.shake(8, true);
  }
  /** An explosion of radius r (px). Host only. */
  blast(x: number, y: number, r: number, dmg: number) { if (this.g.isClient || dmg < 300 || r < 66 || !this.list.length) return; const c = over(this.list, x, y, this.S); if (c) this.collapse(c.q, { x, y }); }

  // ---------------------------------------------------------------- each step
  step(dt: number) {
    const g = this.g, S = this.S; this.bodies.length = 0; if (!this.list.length) return;
    const track = (o: Body, fits: boolean) => { let hit = false;
      for (const q of this.list) { const p = along(q, o.x, o.y, S); if (p.t < -25 || p.t > q.len + 25 || Math.abs(p.s) > 25) continue; const k = this.lvl.get(o), c = covered(q, p.t); hit = true;
        if (!c) { this.lvl.set(o, { id: q.id, below: fits && Math.abs(p.s) <= TUNNEL.w }); continue; }
        if (Math.abs(p.s) > TUNNEL.w) { if (k?.id === q.id && k.below && Math.abs(p.s) > TUNNEL.w + 1.5) this.lvl.delete(o); else if (k?.id === q.id && k.below) { const r = spot(q, p.t, Math.sign(p.s) * (TUNNEL.w - 0.3), S); o.x = r.x; o.y = r.y; this.bodies.push({ o, below: true }); } continue; } // shoved into the earth: back into the passage
        if (k?.id !== q.id) this.lvl.set(o, { id: q.id, below: false }); this.bodies.push({ o, below: !!this.lvl.get(o)?.below }); return; }
      if (!hit) this.lvl.delete(o); };
    for (const u of g.units) if (u.alive && !u.data.flies && !(u.dropT > 0)) track(u, !u.data.vehicle);
    for (const e of g.enemies) if (e.alive && e.hunt && e.ov.alt == null && !e.data.air) track(e, this.small(e));
    if (g.isClient) return;
    for (const q of [...this.list]) { let w = 0, at: Vec | null = null; for (const e of g.enemies) if (e.alive && e.hunt && e.data.boss && e.ov.alt == null && !e.data.air && !this.small(e)) { const p = along(q, e.x, e.y, S); if (Math.abs(p.s) < TUNNEL.w + 0.4 && p.t > 1 && p.t < q.len - 1) { w = 1; at = e; } }
      const n = w ? (this.weight.get(q.id) ?? 0) + dt : Math.max(0, (this.weight.get(q.id) ?? 0) - dt); this.weight.set(q.id, n); if (w && n > TUNNEL.heavy) this.collapse(q, at!); }
    if ((this.look -= dt) > 0) return; this.look = 0.5; // somebody built on a ramp: it is filled in first
    const keep = this.list.filter((q) => !g.towers.some((t) => { if (!t.alive) return false; const p = along(q, t.x, t.y, S); return Math.abs(p.s) < TUNNEL.w + 0.8 && p.t > -0.8 && p.t < q.len + 0.8 && !covered(q, p.t); })); if (keep.length !== this.list.length) { this.list = keep; this.changed(); }
  }
  private small(e: Enemy) { return (this.g.overrun?.bodyM?.(e) ?? 0.5) <= TUNNEL.fit; }

  // ---------------------------------------------------------------- saves, network
  private changed() { this.ver++; this.news = true; }
  state(): TunnelState { return this.list.map((q) => [q.id, q.x, q.y, Math.round(q.a * 1000), Math.round(q.len * 100)]); }
  /** For the snapshot: the list when it changed since last time. */
  drain(): TunnelState | null { if (!this.news) return null; this.news = false; return this.state(); }
  /** Take over the host's (or a save's) list. */
  load(s: unknown) {
    const m = this.g.map, out: Tunnel[] = [];
    if (Array.isArray(s)) for (const r of s.slice(0, TUNNEL.cap) as unknown[]) { if (!Array.isArray(r) || r.length < 5 || !r.every((v) => Number.isFinite(v))) continue; const [id, x, y, a, len] = r as number[];
      if (x < 0 || y < 0 || x > m.width || y > m.height || Math.abs(a) > 20000 || len < 1400 || len > 4000) continue; out.push({ id, x, y, a: a / 1000, len: len / 100 }); }
    if (JSON.stringify(out) === JSON.stringify(this.list)) return; this.list = out; this.next = Math.max(this.next, ...out.map((q) => q.id + 1)); this.changed();
  }
}
