// t289: the Chupacabra, the hive's night hunter. He looks for whoever is alone.
// By night (the match's own night, data/daycycle.ts) he crouches, the spot he will land on lights up, and at `lock` of the crouch that spot is final. Then he springs:
// whoever has stepped off it is safe and he lands sprawling; whoever hasn't is held fast while he drinks and heals. He lets go when he has been hurt enough, when a
// friend comes close, or when he is stunned. A group he does not touch: on the lanes he shies back, hissing, and then bolts past; in survival he circles out of reach
// and only loses patience after a while. By day he just walks, and everything hurts him more.
// In every mode: lanes (also Versus), survival, Hive Rounds, Last Signal, Breakwater, and as a monster a player can be (who leaps by day too). The host decides; a
// guest's copy moves by the same steps, told of every change (Sync 'chu').
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import type { PathSystem } from '../systems/PathSystem';
import type { Overrun } from '../overrun/Overrun';
import { standH } from '../data/terrain';
import { act } from './acts';
import { ARMS } from './limbs';

export const CHUPA = {
  id: 'chupacabra',
  /** how dark it has to be (0 day .. 1 night) */ dark: 0.5, /** every hit by day, and while he lies sprawled */ day: 1.25, down: 1.3,
  /** alone = nobody else within this: px on the lanes, metres in survival; there a working turret this near counts as company too */ lone: 90, loneM: 9, turretM: 6.5,
  /** how far he looks for somebody: px, metres; how far he springs in survival */ see: 230, seeM: 45, leapM: 11,
  /** seconds he crouches, the share of that after which the landing spot is final, seconds in the air (least, and more the farther) */ coil: 0.9, lock: 0.62, air: 0.34, far: 0.24, /** a player's crouch */ coilMe: 0.4,
  /** how near the spot you must be to be caught: px, metres; how far in front of him the prey is held */ catch: 27, catchM: 1.7, gap: 26, gapM: 0.78,
  /** the drink: seconds at most; share of his full health he gets back a second; what his prey loses at the bite and a second: this share of its full health, and a troop on the lanes at least that many points (armour is no help, he finds the gaps) */ drink: 4, heal: 0.1, bite: 0.06, dps: 0.09, biteMin: 8, dpsMin: 8,
  /** he lets go after losing this share of his full health, or when a friend is this near: px, metres */ letGo: 0.15, help: 62, helpM: 3.6,
  /** seconds: sprawled after a miss, after being shot off; a player's; until the next spring; the prey is left alone after one */ miss: 1.6, off: 0.9, missMe: 0.6, every: 9, free: 4,
  /** lanes, a group = this many others ... within px, ahead of him: seconds he backs off, then bolts past, and how long until he shies again */ group: 3, groupR: 150, shy: 1.8, dash: 2.2, shyEvery: 11,
  /** survival: metres he keeps from a group, seconds until he has had enough and comes in clawing, and for how long */ ringM: 14, wait: 12, rage: 6,
} as const;
/** How fast a player he has hold of still gets along. */
export const HELD_PACE = 0.12;
export type ChuState = 'coil' | 'leap' | 'drain' | 'sprawl' | 'back' | 'shy' | 'dash';
/** What he is in the middle of. t = seconds into it, dur = how long it lasts, a = the way he looks; from (x0, y0) to (tx, ty); took = health lost since he bit. */
export interface Chu { s: ChuState; t: number; dur: number; a: number; x0: number; y0: number; tx: number; ty: number; prey: Unit | null; took: number; sip: number }
/** Survival: where he wants to go (radians), how fast, where he looks. */
export interface Prowl { a: number; k: number; look: number }
const near = (a: Vec, b: Vec, r: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r, ang = (a: Vec, b: Vec) => Math.atan2(b.y - a.y, b.x - a.x);

export class Chupas {
  /** test hooks */ stats = { leaps: 0, caught: 0, missed: 0, saved: 0, shies: 0, drunk: 0 };
  constructor(private g: Game) {}
  get night() { return this.g.dayMix.n > CHUPA.dark || !!this.g.overrun?.fog?.on; } // t291: a Fog Hunt is dark enough for him
  private px(e: Enemy, lane: number, m: number) { return e.hunt ? m / (this.g.map.mpp ?? 0.05) : lane; }
  private path(e: Enemy): PathSystem { return e.route ?? this.g.paths[e.lane] ?? this.g.path; }
  private get ov() { return this.g.overrun as Overrun | null; }

  /** The spot he is about to land on, for the marks on the ground (null = none). */
  aim(e: Enemy): { x: number; y: number; r: number; k: number; locked: boolean } | null {
    const c = e.chu; if (!c || (c.s !== 'coil' && c.s !== 'leap')) return null; const k = c.s === 'leap' ? 1 : Math.min(1, c.t / c.dur), G = this.px(e, CHUPA.gap, CHUPA.gapM);
    return { x: c.tx + Math.cos(c.a) * G, y: c.ty + Math.sin(c.a) * G, r: this.px(e, CHUPA.catch, CHUPA.catchM), k, locked: k >= CHUPA.lock };
  }
  /** 0..1..0 through the spring. */
  air(e: Enemy) { const c = e.chu; if (c?.s !== 'leap') return 0; const k = Math.min(1, c.t / c.dur); return 4 * k * (1 - k); }
  /** How high that is, in metres. */
  lift(e: Enemy) { const a = this.air(e); return a ? a * Math.min(1.5, 0.45 + 0.1 * Math.hypot(e.chu!.tx - e.chu!.x0, e.chu!.ty - e.chu!.y0) * (this.g.map.mpp ?? 0.05)) : 0; }
  /** Who is about to spring at `u`. */
  after(u: object): Enemy | null { for (const e of this.g.enemies) if (e.alive && (e.chu?.s === 'coil' || e.chu?.s === 'leap') && e.chu.prey === u) return e; return null; }
  /** Who drinks from `u` right now. */
  holds(u: object): Enemy | null { for (const e of this.g.enemies) if (e.alive && e.chu?.s === 'drain' && e.chu.prey === u) return e; return null; }

  // ------------------------------------------------------------------ whom he wants
  private body(u: Unit) { return u.alive && !u.garrison && u.dropT <= 0 && !u.isWorker; }
  /** On foot, and nobody has hold of them. */
  private fair(e: Enemy, u: Unit) { return this.body(u) && !u.data.vehicle && !u.data.flies && !u.onFoot && u.chuFreeT <= 0 && !this.g.tunnels.hidden(u) && !(e.hunt && this.ov?.guarded(u)) && !this.g.enemies.some((o) => o !== e && o.chu?.prey === u); }
  private others(u: Unit, r: number) { let n = 0; for (const o of this.g.units) if (o !== u && this.body(o) && near(o, u, r)) n++; return n; }
  alone(e: Enemy, u: Unit) {
    if (this.others(u, this.px(e, CHUPA.lone, CHUPA.loneM))) return false; if (!e.hunt) return true;
    const g = this.g, r = this.px(e, 0, CHUPA.turretM); return !g.towers.some((t) => t.alive && !t.disabled && near(t, u, r + g.towerRadius(t.data.id)));
  }
  /** The nearest one that is alone. */
  loner(e: Enemy): Unit | null {
    if (e.turnedBy >= 0 || !this.night || e.legsBroken || (e.gone & ARMS) === ARMS) return null; /* (t293: he needs legs to spring and something to hold with) */ if (e.chu) return e.chu.prey; let best: Unit | null = null, bd = this.px(e, CHUPA.see, CHUPA.seeM);
    for (const u of this.g.units) { const d = Math.hypot(u.x - e.x, u.y - e.y); if (d < bd && this.fair(e, u) && this.alone(e, u) && (e.hunt || this.spot(e, u))) { bd = d; best = u; } } return best;
  }
  /** Lanes: troops standing together ahead of him. */
  private group(e: Enemy): Vec | null {
    const a = this.path(e).at(e.progress).ang, c = Math.cos(a), s = Math.sin(a), R = CHUPA.groupR; let n = 0, x = 0, y = 0;
    for (const u of this.g.units) { if (!this.body(u) || u.data.flies || !near(u, e, R) || (u.x - e.x) * c + (u.y - e.y) * s < 0) continue; n++; x += u.x; y += u.y; } return n >= CHUPA.group ? { x: x / n, y: y / n } : null;
  }
  /** Where he comes down in front of `to`: as near as the ground lets him. */
  private spot(e: Enemy, to: Vec): Vec | null {
    const g = this.g, a = ang(e, to), d = Math.hypot(to.x - e.x, to.y - e.y), G = this.px(e, CHUPA.gap, CHUPA.gapM), h = standH(g.map, to.x, to.y);
    for (const off of [0, 0.7, -0.7, 1.5, -1.5, 2.4]) { const b = a + off, x = to.x - Math.cos(b) * G, y = to.y - Math.sin(b) * G; if (x < 20 || y < 20 || x > g.map.width - 20 || y > g.map.height - 20 || g.isWaterAt(x, y)) continue; if (e.hunt && (!g.walkable(x, y, to.x, to.y) || Math.abs(standH(g.map, x, y) - h) > 1)) continue; return { x, y }; }
    return d < G * 1.4 ? { x: e.x, y: e.y } : null;
  }

  // ------------------------------------------------------------------ changes
  private to(e: Enemy, s: ChuState, dur: number, a: number, at: Vec = e, prey: Unit | null = null) {
    const g = this.g; this.set(e, s, dur, a, e.x, e.y, at.x, at.y, prey); if (!g.isClient) g.netHook.onChu?.(e);
  }
  private set(e: Enemy, s: ChuState, dur: number, a: number, x0: number, y0: number, tx: number, ty: number, prey: Unit | null) {
    const g = this.g; e.chu = { s, t: 0, dur, a, x0, y0, tx, ty, prey, took: 0, sip: 0 }; e.blockedBy = null; e.leapAnim = null; if (s !== 'dash') e.ang = a; const up = { lift: 0.8 };
    // (his growl, the cry of the spring and the hiss at a group are heard by what he is seen doing: audio/scout.ts)
    if (s === 'coil') { act(e, 'leap', g.time, dur); g.noise('h_chuhiss', e.x, e.y, up); g.fx({ kind: 'text', x: e.x, y: e.y - 34, text: '!', color: '#ff5a3a', dur: dur }); }
    else if (s === 'leap') { this.stats.leaps++; g.fx({ kind: 'dust', x: e.x, y: e.y, r: this.px(e, 22, 1.1), color: '#c8b08a', dur: 0.4 }); }
    else if (s === 'drain' && prey) { prey.heldT = 0.3; this.stats.caught++; g.noise('h_fangs', e.x, e.y, up); g.fx({ kind: 'text', x: prey.x, y: prey.y - 36, text: '🩸 DRAINED', color: '#ff6a5a', dur: 1.1 }); g.fx({ kind: 'splat', x: prey.x, y: prey.y, r: 12, color: '#c0392b', dur: 0.3 }); }
    else if (s === 'shy') { this.stats.shies++; act(e, 'hiss', g.time); }
    else if (s === 'sprawl') { this.stats.missed++; g.noise('down', e.x, e.y, up); g.fx({ kind: 'dust', x: e.x, y: e.y, r: this.px(e, 28, 1.5), color: '#c8b08a', dur: 0.6 }); }
  }
  /** Crouch: at somebody, or (a player) at a spot. */
  start(e: Enemy, u: Unit | null, at: Vec | null = null, coil: number = CHUPA.coil): boolean {
    if (e.chu || e.ally) return false; const p = u ? this.spot(e, u) : at; if (!p) return false; e.chuT = CHUPA.every; this.to(e, 'coil', coil, ang(e, u ?? p), p, u); return true;
  }
  /** A player's spring: at whoever is in front within reach, else as far that way as the ground allows. */
  spring(e: Enemy, a: number): boolean {
    const g = this.g, R = this.px(e, 0, CHUPA.leapM); let u: Unit | null = null, bd = R * 1.15;
    for (const o of g.prey) { const d = Math.hypot(o.x - e.x, o.y - e.y), b = ang(e, o) - a; if (d < bd && Math.abs(Math.atan2(Math.sin(b), Math.cos(b))) < 0.4 && this.fair(e, o) && this.ov!.canSee(e, o, 1, 1)) { bd = d; u = o; } }
    if (u && this.start(e, u, null, CHUPA.coilMe)) return true;
    for (let d = R * 0.8; d > R * 0.1; d -= R * 0.1) { const at = { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d }; if (g.walkable(at.x, at.y) && Math.abs(standH(g.map, at.x, at.y) - standH(g.map, e.x, e.y)) < 2.5 && this.ov!.canSee(e, at, 1, 1)) return this.start(e, null, at, CHUPA.coilMe); } return false;
  }
  /** Free again: who he held, and he himself. */
  drop(e: Enemy) { const c = e.chu; if (!c) return; if (c.s === 'drain' && c.prey) { c.prey.heldT = 0; c.prey.chuFreeT = CHUPA.free; } e.chu = null; if (!this.g.isClient) this.g.netHook.onChu?.(e); }
  /** A guest hears from the host. */
  told(e: Enemy, s: ChuState | '', v: number[], prey: Unit | null) {
    const c = e.chu; if (c?.s === 'drain' && c.prey) { c.prey.heldT = 0; c.prey.chuFreeT = CHUPA.free; } if (!s) { e.chu = null; e.divert = 0; if (!e.hunt) e.progress = v[6]; return; }
    const [a, dur, x0, y0, tx, ty, progress] = v; this.set(e, s, dur, a, x0, y0, tx, ty, prey); if (!e.hunt) { e.x = x0; e.y = y0; e.progress = progress; } else if (s === 'leap' || s === 'drain') { e.x = x0; e.y = y0; }
  }
  /** What a hit on him is worth; and what he loses while he drinks. */
  guard(e: Enemy, n: number): number {
    const c = e.chu, k = c?.s === 'sprawl' ? CHUPA.down : e.turnedBy < 0 && !e.ally && !this.night ? CHUPA.day : 1; if (c?.s === 'drain') c.took += n * k; return k;
  }
  /** Once a step: the timers of those he held; a stun or ice opens his jaws (his own step does not run then). */
  step(dt: number) {
    const g = this.g; for (const u of g.units) { if (u.heldT > 0) u.heldT -= dt; if (u.chuFreeT > 0) u.chuFreeT -= dt; }
    if (!g.isClient) for (const e of g.enemies) if (e.alive && (e.chu?.s === 'drain' || e.chu?.s === 'coil') && (e.stunT > 0.05 || e.el.frozenT > 0)) { if (e.chu.s === 'drain') this.stats.saved++; this.drop(e); if (!e.hunt) this.home(e); }
  }

  // ------------------------------------------------------------------ the crouch, the spring, the drink: the same everywhere
  private busy(e: Enemy, c: Chu, dt: number) {
    const g = this.g, host = !g.isClient; c.t += dt;
    if (c.s === 'coil') {
      const u = c.prey; if (host && u && c.t < c.dur * CHUPA.lock) { const p = this.body(u) ? this.spot(e, u) : null; if (!p) { this.over(e); return; } c.tx = p.x; c.ty = p.y; c.a = ang(e, u); } e.ang += Math.atan2(Math.sin(c.a - e.ang), Math.cos(c.a - e.ang)) * 0.3;
      if (c.t >= c.dur && host) { e.ang = c.a; this.to(e, 'leap', CHUPA.air + CHUPA.far * Math.min(1, Math.hypot(c.tx - e.x, c.ty - e.y) / this.px(e, CHUPA.see, CHUPA.leapM)), c.a, { x: c.tx, y: c.ty }, u); } return;
    }
    if (c.s === 'leap') {
      const k = Math.min(1, c.t / c.dur); e.x = c.x0 + (c.tx - c.x0) * k; e.y = c.y0 + (c.ty - c.y0) * k; e.ang = c.a; if (k < 1 || !host) return;
      const at = this.aim(e)!, lv = (u: Unit) => !e.hunt || Math.abs(standH(g.map, u.x, u.y) - standH(g.map, e.x, e.y)) < 1.8; let u: Unit | null = null, bd = at.r; for (const o of g.units) { if (!this.fair(e, o) || !lv(o)) continue; const d = Math.hypot(o.x - at.x, o.y - at.y) - (o === c.prey ? 4 : 0); if (d < bd) { bd = d; u = o; } }
      if (u && !g.melee.deflect(u, c.x0, c.y0, 12)) { this.to(e, 'drain', CHUPA.drink, ang(e, u), e, u); this.hurt(e, u, CHUPA.bite, CHUPA.biteMin); } else this.to(e, 'sprawl', e.manual ? CHUPA.missMe : CHUPA.miss, c.a); return;
    }
    if (c.s === 'drain') {
      const u = c.prey; if (!u) { if (host) this.over(e); return; } u.heldT = 0.3; const G = this.px(e, CHUPA.gap, CHUPA.gapM), x = u.x - Math.cos(c.a) * G, y = u.y - Math.sin(c.a) * G; if (!e.hunt || g.walkable(x, y)) { e.x = x; e.y = y; } e.ang = c.a;
      if ((c.sip -= dt) <= 0) { c.sip = 0.5; g.noise('h_drink', e.x, e.y, { lift: 0.8 }); g.fx({ kind: 'text', x: e.x, y: e.y - 38, text: '+' + Math.round(e.maxHp * CHUPA.heal * 0.5), color: '#7dffa0', dur: 0.6 }); if (host) this.hurt(e, u, CHUPA.dps * 0.5, CHUPA.dpsMin * 0.5); } if (!host) return;
      if (!this.body(u)) { this.over(e); return; }
      if (e.hp < e.maxHp) { const n = Math.min(e.maxHp - e.hp, e.maxHp * CHUPA.heal * dt); e.hp += n; this.stats.drunk += n; }
      const help = this.others(u, this.px(e, CHUPA.help, CHUPA.helpM)) > 0; if (c.took >= e.maxHp * CHUPA.letGo || help) { this.stats.saved++; g.fx({ kind: 'text', x: u.x, y: u.y - 36, text: help ? 'SAVED BY A FRIEND' : 'SHOT OFF', color: '#9ff0b0', dur: 1.1 }); this.free(u); if (help) this.over(e); else this.to(e, 'sprawl', CHUPA.off, c.a); } else if (c.t >= c.dur) this.over(e);
      return;
    }
    if (c.s === 'sprawl' && c.t >= c.dur && host) this.over(e);
  }
  private free(u: Unit) { u.heldT = 0; u.chuFreeT = CHUPA.free; }
  private hurt(e: Enemy, u: Unit, share: number, least: number) {
    const g = this.g, ov = this.ov; let n = u.health.max * share + u.health.armor; if (ov && e.hunt) n /= ov.foeHit(1, e); else n = Math.max(least + u.health.armor, n); if (u.takeDamage(g, n, { x: e.x, y: e.y, k: 'bite', e }) <= 0 || !ov) return; const p = ov.player(u.squad.owner); if (p) { p.hurtT = 0; ov.medals.hurt(p); }
  }
  /** Done here: off and away. */
  private over(e: Enemy) {
    const c = e.chu!; if (c.prey && c.s === 'drain') this.free(c.prey); if (e.turnedBy >= 0) { this.drop(e); return; } if (!e.hunt) { this.home(e); return; }
    const from = c.prey ?? { x: e.x + Math.cos(c.a), y: e.y + Math.sin(c.a) }; this.to(e, 'back', c.s === 'sprawl' ? 0.9 : 1.5, ang(from, e) + e.ov.side * 0.6);
  }
  /** Lanes: back to the spot of his road next to him. */
  private home(e: Enemy) {
    const P = this.path(e), R = CHUPA.see * 1.3, to = Math.min(P.length - 60, e.progress + R); let bs = e.progress, bd = Infinity; for (let s = Math.max(0, e.progress - R); s <= to; s += 9) { const q = P.at(s), d = Math.hypot(q.x - e.x, q.y - e.y); if (d < bd) { bd = d; bs = s; } } e.progress = bs; this.to(e, 'back', 99, ang(e, P.at(bs)));
  }

  // ------------------------------------------------------------------ the lanes
  /** Once a step on a lane, before he walks. True = he is busy: where he is was decided here. */
  lane(e: Enemy, dt: number): boolean {
    const g = this.g, P = this.path(e), c = e.chu; if (e.ally) { if (c) this.drop(e); return false; }
    if (!c) {
      if (g.isClient) return false; e.chuT -= dt; e.shyT -= dt; if ((e.lookT -= dt) > 0) return false; e.lookT = 0.2;
      if (!this.night || e.atBase || e.progress < 60 || P.length - e.progress < 120 || e.x < 40 || e.y < 40 || e.x > g.map.width - 40 || e.y > g.map.height - 40) return false;
      const many = e.shyT <= 0 ? this.group(e) : null; if (many) { e.shyT = CHUPA.shyEvery; this.to(e, 'shy', CHUPA.shy, ang(e, many)); return true; }
      const u = e.chuT <= 0 ? this.loner(e) : null; return !!u && this.start(e, u);
    }
    const v = e.data.speed * e.speedK * (1 - e.slowAmt) * e.crippleK * dt;
    if (c.s === 'shy' || c.s === 'dash') {
      c.t += dt; e.progress = c.s === 'shy' ? Math.max(20, e.progress - v * 0.4) : Math.min(P.length - 60, e.progress + v * 2.5); const p = P.at(e.progress); e.x = p.x - Math.sin(p.ang) * e.lateral; e.y = p.y + Math.cos(p.ang) * e.lateral; e.ang = c.s === 'shy' ? c.a : p.ang;
      if (c.t >= c.dur && !g.isClient) { if (c.s === 'shy') this.to(e, 'dash', CHUPA.dash, p.ang); else this.drop(e); } return true;
    }
    if (c.s === 'back') {
      const p = P.at(e.progress), x = p.x - Math.sin(p.ang) * e.lateral, y = p.y + Math.cos(p.ang) * e.lateral, d = Math.hypot(x - e.x, y - e.y), s = v * 2.2; if (d <= Math.max(5, s)) { e.divert = 0; if (!g.isClient) this.drop(e); return !!e.chu; } e.ang = Math.atan2(y - e.y, x - e.x); e.x += ((x - e.x) / d) * s; e.y += ((y - e.y) / d) * s; return true;
    }
    this.busy(e, c, dt); return true;
  }

  // ------------------------------------------------------------------ survival
  /** One the game plays. True = he is busy; a Prowl = he goes there; null = like any other bug. `u` = whom he is after, d = px to them. */
  hunt(e: Enemy, u: Unit | null, d: number, dt: number): true | Prowl | null {
    const c = e.chu; if (c) { if (c.s !== 'back') { this.busy(e, c, dt); return true; } c.t += dt; if (c.t >= c.dur) { this.drop(e); return null; } return { a: c.a, k: 2.1, look: c.a }; }
    e.chuT -= dt; if (!u || !this.night || this.g.tunnels.where(e)) return null; const m = this.px(e, 0, 1), lone = this.fair(e, u) && this.alone(e, u);
    if (e.rageT > 0) { e.rageT -= dt; if (!lone) return null; e.rageT = 0; }
    if (lone && e.chuT <= 0) { e.waitT = 0; return d < CHUPA.leapM * m && this.ov!.canSee(e, u, 1, 1) && this.start(e, u) ? true : null; }
    const ring = CHUPA.ringM * m * (lone ? 0.8 : 1); if (d > ring + 7 * m) return null; // (far off still: closer, like the rest)
    if (!lone && (e.waitT += dt) > CHUPA.wait) { e.waitT = 0; e.rageT = CHUPA.rage; return null; }
    const out = ang(u, e), k = Math.max(-1, Math.min(1, (ring - d) / (4 * m))), side = e.ov.side, tx = -Math.sin(out) * side * (1 - Math.abs(k) * 0.7) + Math.cos(out) * k, ty = Math.cos(out) * side * (1 - Math.abs(k) * 0.7) + Math.sin(out) * k; return { a: Math.atan2(ty, tx), k: k > 0.6 ? 1.7 : 1, look: Math.atan2(ty, tx) };
  }
  /** One in the middle of it that a player or a squadmate plays, or a guest's copy of anybody's. True = where he is was decided here. */
  turn(e: Enemy, dt: number): boolean { const c = e.chu; if (!c) return false; if (c.s === 'back') { c.t += dt; if (c.t >= c.dur && !this.g.isClient) this.drop(e); return false; } this.busy(e, c, dt); return c.s !== 'coil' || !this.g.isClient || !!e.manual; }
}
