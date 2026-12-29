// t256: the end of a survival match against the clock is a stand at a landing spot. With a minute and a half left a circle opens near the team and the
// rescue flight is called. The clock runs at full speed while a survivor stands in the circle and crawls while it is empty, so somebody has to hold it;
// over the last seconds the flight is overhead and shoots at whatever is around the circle. At zero it lands and the survivors win.
// The host decides; guests get the spot and who is in it with the snapshot, and work out the rest from the clock.
import type { Overrun } from './Overrun';
import type { Vec } from '../core/types';
import { dist } from '../core/math';
import { standH } from '../data/terrain';

export const UPLINK = {
  /** seconds left when it opens, but never more than this share of the match */ len: 90, share: 0.4,
  /** the circle (m); how far from the team it opens (m) */ radiusM: 10, minM: 16, maxM: 50,
  /** how fast the clock runs while nobody is in it */ crawl: 0.25,
  /** the flight is in sight for the last `fly` seconds, and shoots for the last `cover`: every so often, how far round the circle (m), how wide a hit is (m), damage */ fly: 24, cover: 14, every: 0.55, coverM: 16, hitM: 2.4, dmg: 260,
} as const;
const WAYS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'] as const;

export class Uplink {
  /** the middle of the circle; null = not called yet */ at: Vec | null = null;
  /** survivors in the circle now */ held = 0;
  /** seconds the clock crawled, shots from the flight (tests) */ stats = { empty: 0, shots: 0 };
  private coverT = 0; private toldEmpty = 0;
  constructor(readonly ov: Overrun) {}
  private get g() { return this.ov.g; }
  /** Seconds left at which it opens in this match. */
  get opens() { return Math.min(UPLINK.len, this.ov.total * UPLINK.share); }
  /** Only a match with a clock ends this way. */
  get used() { const o = this.ov; return !o.hiveRounds && !o.endless && !o.rounds; }
  /** How much of the wait is over (0..1). */
  get done() { return this.at ? Math.max(0, Math.min(1, 1 - this.ov.timeLeft / Math.max(1, this.opens))) : 0; }
  /** 0 = the flight is out of sight, 1 = it touches down. */
  get flight() { return this.at ? Math.max(0, Math.min(1, 1 - this.ov.timeLeft / UPLINK.fly)) : 0; }
  inside(p: Vec): boolean { const at = this.at; return !!at && dist(at, p) <= this.ov.px(UPLINK.radiusM) && Math.abs(standH(this.g.map, at.x, at.y) - standH(this.g.map, p.x, p.y)) < 3; }
  /** Where an AI squadmate stands to hold it. */
  post(pid: number): Vec { const at = this.at!, a = (pid % 10) * 2.4 + 0.8, r = this.ov.px(UPLINK.radiusM * (pid % 2 ? 0.55 : 0.32)), q = { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r }; return this.g.walkable(q.x, q.y) && this.inside(q) ? q : at; }

  /** Host, every step before the clock moves: how fast it runs. */
  rate(): number {
    if (!this.used) return 1; if (!this.at && this.ov.timeLeft <= this.opens && !this.ov.noEvents) this.call(); if (!this.at) return 1;
    this.held = this.ov.survivors().filter((p) => p.unit?.alive && this.inside(p.unit)).length; return this.held ? 1 : UPLINK.crawl;
  }
  /** Host, after the clock moved. */
  step(dt: number) {
    const at = this.at, ov = this.ov, g = this.g; if (!at) return;
    if (this.held) this.toldEmpty = 0; else { this.stats.empty += dt; if ((this.toldEmpty += dt) >= 12) { this.toldEmpty = -18; ov.say('🚁 The landing spot is empty: the clock almost stands still until someone is in the circle'); } }
    if (ov.timeLeft > UPLINK.cover || ov.timeLeft <= 0 || (this.coverT -= dt) > 0) return; this.coverT = UPLINK.every;
    let e = null, bd = ov.px(UPLINK.coverM); for (const q of ov.mobs) if (q.alive && !q.ally) { const d = dist(q, at); if (d < bd) { bd = d; e = q; } } if (!e) return; this.stats.shots++; // whatever is closest to the circle
    g.fx({ kind: 'boom', x: e.x, y: e.y, r: ov.px(UPLINK.hitM), dur: 0.35 }); g.splash(e.x, e.y, ov.px(UPLINK.hitM), UPLINK.dmg, 'explosive', at, 'boom', { ap: true, antiAir: true } as never);
  }
  /** Open it: level, open ground a survivor can walk to, at about their own height (not down in El Morro's moat or up on another rampart). */
  call(): Vec | null {
    const ov = this.ov, g = this.g, sv = ov.survivors().filter((p) => p.unit?.alive), who = (sv.find((p) => !p.bot) ?? sv[0])?.unit; if (!who) return null;
    let best: Vec | null = null, bs = -Infinity; const h0 = standH(g.map, who.x, who.y);
    for (let i = 0; i < 260; i++) {
      const a = i * 2.4, r = ov.px(UPLINK.minM + (UPLINK.maxM - UPLINK.minM) * ((i + 0.5) / 260)), q = { x: who.x + Math.cos(a) * r, y: who.y + Math.sin(a) * r }; if (!ov.reachable(who, q)) continue;
      let room = 0; const h = standH(g.map, q.x, q.y); for (let k = 0; k < 16; k++) { const b = k * Math.PI / 8, m = ov.px(UPLINK.radiusM * (k % 2 ? 0.95 : 0.5)), x = q.x + Math.cos(b) * m, y = q.y + Math.sin(b) * m; if (g.walkable(x, y) && g.grid.isLandAt(x, y) && Math.abs(standH(g.map, x, y) - h) < 1.1) room++; }
      const near = (L: Vec[], m: number) => L.some((o) => dist(o, q) < ov.px(m)), s = room + Math.random() * 1.5 - r * ov.S * 0.05 - (near([g.hq], 24) ? 9 : 0) - (near(g.parked, 9) ? 3 : 0) - (near(g.obstacles, 7) ? 3 : 0) - (near(g.props, 11) ? 4 : 0) - (near(ov.nests.open, 10) ? 5 : 0) - (near(ov.stations, 15) ? 3 : 0);
      if (room >= 9 && Math.abs(h - h0) <= 2 && s > bs) { bs = s; best = q; }
    }
    const at = (this.at = best ?? ov.landNear(who)), m = Math.round(dist(who, at) * ov.S), dir = WAYS[Math.round(((Math.atan2(at.y - who.y, at.x - who.x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8]; // nowhere better: right where they stand
    ov.say(m > UPLINK.radiusM ? `🚁 The rescue flight is coming! Landing spot ${m} m ${dir}: hold the circle` : '🚁 The rescue flight is coming! Hold the circle you stand in');
    g.fx({ kind: 'ring', x: at.x, y: at.y, r: ov.px(UPLINK.radiusM), color: '#81ffe1', dur: 1 }); g.sfx('radioCall', at.x, at.y); return at;
  }
  /** For the snapshot. */
  snap(): number[] { return this.at ? [Math.round(this.at.x), Math.round(this.at.y), this.held] : [-1, -1, 0]; }
  load(x: number, y: number, held: number) { this.at = x >= 0 ? (this.at && this.at.x === x && this.at.y === y ? this.at : { x, y }) : null; this.held = held ?? 0; }
}
