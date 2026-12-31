// t269: the Boulder Armadillo. Two things make him: his shell and his roll.
// The shell: from the front hardly anything gets through, and while he is under fire from there he ducks behind it and shuffles. From the side and from behind he
// is as soft as anybody, so what stands beside the road hurts him most. Blasts reach him anywhere.
// The roll: he curls up, the way he will go lies on the ground, and at `lock` of the wind-up that direction is final. Then he goes off along it in a dead straight
// line like a wheel, whoever has stepped aside meanwhile: troops are bowled over, and a turret, a rock, a wall or the HQ stops him hard. Unrolling he sits there
// dazed, belly out, and everything hits him harder. Then he walks back to his road.
// In every mode: lanes (also Versus), survival, Hive Rounds, Last Signal, and as a monster a player can be. The host decides who is hit; a guest's copy rolls by the
// same steps, told of every change (Sync 'rol').
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import type { DamageType, HitOpts, Vec } from '../core/types';
import type { PathSystem } from '../systems/PathSystem';
import type { Overrun } from '../overrun/Overrun';
import { rawH, standH } from '../data/terrain';
import { act } from './acts';

export const ROLL = {
  id: 'armadillo',
  /** share of a hit that gets through: from the front (within ~70 degrees of where he looks), as a ball from anywhere, dazed */ front: 0.2, frontDot: 0.35, ball: 0.35, dazed: 1.5,
  /** ducked: stays down this long after the last hit from the front, at this share of his speed; at most `duckMax` s in a row, then `duckRest` s without */ duck: 0.9, duckPace: 0.35, duckMax: 2.4, duckRest: 3.5,
  /** seconds between two rolls, seconds he curls up, and the share of that after which the direction is locked */ every: 7, wind: 1.1, lock: 0.6, /** a player's: quicker */ windMe: 0.45,
  /** lanes: px a second, how far, how far he looks for somebody to run down, how far off his heading */ v: 235, reach: 400, see: 340, fan: 1.25,
  /** survival: the same in metres; not at somebody closer than minM */ mps: 17, reachM: 32, seeM: 26, minM: 5,
  /** damage: a troop on the lanes; a survivor; any turret or barrier; the HQ. A player's roll takes this share of a survivor's full health */ troop: 36, survivor: 30, tower: 45, hq: 6, mine: 0.6,
  /** seconds dazed: after a plain roll, after hitting something that stood firm; a player's */ daze: 1.1, crash: 2.4, dazeMe: 0.45,
  /** half width of the ball: px on the lanes, metres in survival */ r: 20, rM: 0.95,
} as const;
export type RollState = 'wind' | 'roll' | 'daze' | 'back';
/** What he is in the middle of. t = seconds into it, dur = how long it lasts, a = the way he will roll, left = px still to go, x0/y0 = where the roll began. */
export interface Roll { s: RollState; t: number; dur: number; a: number; left: number; x0: number; y0: number; crash: boolean; hit: Set<object> }
export const isRoller = (e: { data: { id: string } }) => e.data.id === ROLL.id;
type Prey = Unit | Tower | { x: number; y: number; alive: boolean; takeDamage(g: Game, n: number): unknown };

export class Rollers {
  /** test hooks */ stats = { rolls: 0, hits: 0, crashes: 0, ducks: 0, blocked: 0 };
  constructor(private g: Game) {}
  private px(e: Enemy, lane: number, m: number) { return e.hunt ? m / (this.g.map.mpp ?? 0.05) : lane; }
  /** Half as wide as the strip he rolls over. */
  width(e: Enemy) { return this.px(e, ROLL.r, ROLL.rM * (e.ov.brute ? 1.6 : 1)); }
  private path(e: Enemy): PathSystem { return e.route ?? this.g.paths[e.lane] ?? this.g.path; }
  /** 0..1 of the wind-up, for the marks on the ground (null = none). */
  aim(e: Enemy): { k: number; a: number; len: number; w: number; locked: boolean } | null {
    const r = e.roll; if (!r || r.s !== 'wind') return null; const k = Math.min(1, r.t / r.dur); return { k, a: r.a, len: r.left, w: this.width(e), locked: k >= ROLL.lock };
  }

  // ------------------------------------------------------------------ the shell
  /** What is left of a hit. */
  guard(e: Enemy, type: DamageType, from: Vec | undefined, hit?: HitOpts): number {
    const s = e.roll?.s; if (s === 'daze') return ROLL.dazed; if (type === 'explosive' || hit?.acidDot || e.empT > 0) return 1; if (s === 'roll') return ROLL.ball;
    if (!from || s === 'back' || !this.facing(e, from)) return 1; this.stats.blocked++; return ROLL.front;
  }
  private facing(e: Enemy, from: Vec) { const dx = from.x - e.x, dy = from.y - e.y, L = Math.hypot(dx, dy) || 1; return (dx * Math.cos(e.ang) + dy * Math.sin(e.ang)) / L > ROLL.frontDot; }
  /** Somebody shot him: from the front he ducks. Every screen sees its own shots, so this runs on guests too. */
  shot(e: Enemy, from: Vec | undefined) { if (!from || e.roll || !this.facing(e, from)) return; if (this.g.time - e.duckAt > ROLL.duck) e.duckFrom = this.g.time; e.duckAt = this.g.time; }
  /** Down behind his shell right now. */
  ducked(e: Enemy) {
    const t = this.g.time; if (e.roll || e.ally || t - e.duckAt > ROLL.duck) return false; const n = (t - e.duckFrom) % (ROLL.duckMax + ROLL.duckRest); return n < ROLL.duckMax; }
  pace(e: Enemy) { return this.ducked(e) ? ROLL.duckPace : 1; }

  // ------------------------------------------------------------------ starting one
  private to(e: Enemy, s: RollState, dur: number, a: number, left: number) {
    const g = this.g, was = e.roll; e.roll = { s, t: 0, dur, a, left, x0: e.x, y0: e.y, crash: false, hit: was && s !== 'wind' ? was.hit : new Set() }; e.blockedBy = null; e.leapAnim = null; if (s === 'roll') this.stats.rolls++;
    if (!g.isClient) g.netHook.onRoll?.(e);
  }
  /** Curl up and take aim. */
  start(e: Enemy, a: number, wind: number = ROLL.wind) {
    if (e.roll) return false; e.rollT = ROLL.every; this.to(e, 'wind', wind, a, this.px(e, ROLL.reach, ROLL.reachM)); act(e, 'roll', this.g.time, wind); return true;
  }
  /** A guest hears from the host. */
  told(e: Enemy, s: RollState | '', x: number, y: number, a: number, dur: number, left: number, crash: boolean, progress: number) {
    if (!s) { e.roll = null; e.divert = 0; e.progress = progress; return; } const hit = e.roll?.hit ?? new Set<object>(); if (!e.hunt) { e.x = x; e.y = y; }
    e.roll = { s, t: 0, dur, a, left, x0: x, y0: y, crash, hit }; e.ang = a; e.progress = progress; e.blockedBy = null; if (s === 'wind') act(e, 'roll', this.g.time, dur); if (s === 'daze') this.halt(e, crash);
  }

  // ------------------------------------------------------------------ the lanes
  /** Once a step on a lane, before he walks. True = he is busy: where he is was decided here. */
  lane(e: Enemy, dt: number): boolean {
    const g = this.g; if (e.ally) { e.roll = null; return false; }
    if (!e.roll) {
      if ((e.rollT -= dt) > 0 || g.isClient || e.atBase || e.progress < 60 || e.x < 40 || e.y < 40 || e.x > g.map.width - 40 || e.y > g.map.height - 40 || this.path(e).length - e.progress < 170) return false;
      const a = this.choose(e); if (a == null) { e.rollT = 0.6; return false; } this.start(e, a);
    }
    const r = e.roll!; r.t += dt;
    if (r.s === 'wind') { this.wind(e, r, () => this.choose(e)); return true; }
    if (r.s === 'roll') { this.go(e, r, dt); if (e.roll?.s === 'roll') e.progress = Math.min(this.path(e).length - 80, e.progress + ROLL.v * dt * 0.8); return true; }
    if (r.s === 'daze') { if (r.t >= r.dur && !g.isClient) this.up(e); return true; }
    // back to the road, to the point beside him
    const p = this.path(e).at(e.progress), dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy), v = e.data.speed * e.speedK * (1 - e.slowAmt) * e.crippleK * 1.25 * dt;
    if (d <= Math.max(6, v)) { e.divert = 0; e.lateral *= 0.3; e.roll = null; if (!g.isClient) g.netHook.onRoll?.(e); return false; }
    if (e.blockedBy && (!e.blockedBy.alive || e.blockedBy.garrison || Math.hypot(e.blockedBy.x - e.x, e.blockedBy.y - e.y) > 46)) e.blockedBy = null; e.blockedBy ??= g.findBlocker(e);
    if (e.blockedBy) { const b = e.blockedBy, n = (e.data.meleeDps ?? 0) * dt; if (b.bitten) b.bitten(g, n, e); else b.takeDamage(g, n); return true; }
    e.ang = Math.atan2(dy, dx); e.x += (dx / d) * v; e.y += (dy / d) * v; return true;
  }
  /** Which way: at the nearest troop, turret or barrier ahead of him that he can get at over dry ground; else down the road, if it runs straight for a while. */
  private choose(e: Enemy): number | null {
    const g = this.g, h = this.path(e).at(e.progress).ang; let best: number | null = null, bd: number = ROLL.see;
    const see = (o: Vec, extra = 0) => { const dx = o.x - e.x, dy = o.y - e.y, d = Math.hypot(dx, dy) + extra; if (d >= bd) return; const a = Math.atan2(dy, dx), off = Math.abs(Math.atan2(Math.sin(a - h), Math.cos(a - h))); if (off > ROLL.fan || !this.dry(e, a, Math.hypot(dx, dy))) return; bd = d; best = a; };
    for (const u of g.units) if (u.alive && !u.garrison && u.dropT <= 0 && !u.isWorker && !u.data.flies) see(u);
    for (const t of g.towers) if (t.alive && !t.disabled) see(t, 40); // (somebody on foot first)
    for (const b of g.barriers) if (b.alive) see(b);
    if (best != null) return best;
    const P = this.path(e), a = Math.atan2(P.at(e.progress + 260).y - e.y, P.at(e.progress + 260).x - e.x); for (let d = 40; d <= 260; d += 44) { const q = P.at(e.progress + d); if (Math.abs(-Math.sin(a) * (q.x - e.x) + Math.cos(a) * (q.y - e.y)) > 44) return null; } return a;
  }
  private dry(e: Enemy, a: number, d: number) { for (let q = 24; q < d - 20; q += 24) { const x = e.x + Math.cos(a) * q, y = e.y + Math.sin(a) * q; if (this.g.isWaterAt(x, y) || this.g.blocks.depth(x, y) > 0.35) return false; } return true; }
  private wind(e: Enemy, r: Roll, look: () => number | null) {
    const mine = !this.g.isClient || !!e.manual; if (r.t < r.dur * ROLL.lock && mine) { const a = look(); if (a != null) r.a = a; } e.ang = turn(e.ang, r.a, 0.25);
    if (r.t >= r.dur && mine) { e.ang = r.a; this.to(e, 'roll', 9, r.a, r.left); }
  }
  /** Up on his feet: the spot of the road next to him, not one he would have to cut a bend for. */
  private up(e: Enemy) {
    if (e.hunt) { e.roll = null; this.g.netHook.onRoll?.(e); return; }
    const P = this.path(e), r = e.roll!, from = Math.max(0, e.progress - ROLL.reach * 1.1), to = Math.min(P.length - 60, from + ROLL.reach * 2.2); let bs = e.progress, bd = Infinity; for (let s = from; s <= to; s += 9) { const q = P.at(s), d = Math.hypot(q.x - e.x, q.y - e.y) + Math.max(0, s - from - ROLL.reach * 1.5) * 0.5; if (d < bd) { bd = d; bs = s; } } e.progress = bs; this.to(e, 'back', 99, r.a, 0);
  }

  // ------------------------------------------------------------------ rolling
  private go(e: Enemy, r: Roll, dt: number) {
    const g = this.g, v = (e.hunt ? ROLL.mps / (g.map.mpp ?? 0.05) : ROLL.v) * (1 - 0.6 * e.slowAmt) * (r.t < 0.25 ? 0.4 + 2.4 * r.t : 1) * Math.min(1, 0.45 + r.left / this.px(e, 90, 5)); e.ang = r.a;
    let go = Math.min(r.left, v * dt); const ca = Math.cos(r.a), sa = Math.sin(r.a), W = this.width(e), one = this.px(e, 8, 0.4);
    while (go > 0.01) {
      const q = Math.min(go, one), nx = e.x + ca * q, ny = e.y + sa * q, wall = this.stop(e, nx, ny, W); if (wall) { this.end(e, wall === 'crash'); return; }
      e.x = nx; e.y = ny; go -= q; r.left -= q; this.run(e, r, W); if (e.roll !== r) return;
    }
    if (r.left <= 0.5) this.end(e, false);
  }
  /** What brings him to a halt at (x, y). Water: he digs his claws in; anything that stands firm: a crash. */
  private stop(e: Enemy, x: number, y: number, W: number): '' | 'edge' | 'crash' {
    const g = this.g, m = g.map; if (x < 26 || y < 26 || x > m.width - 26 || y > m.height - 26) return 'edge'; const ca = Math.cos(e.roll!.a), sa = Math.sin(e.roll!.a), fx = x + ca * W * 0.7, fy = y + sa * W * 0.7;
    if (g.isWaterAt(fx, fy)) return 'edge'; if (g.blocks.depth(fx, fy) > 0.3) { if (!g.isClient) g.blocks.blast(fx, fy, this.px(e, 26, 2.4), ROLL.tower); return 'crash'; }
    if (e.hunt) { const rise = rawH(m, fx, fy) - rawH(m, e.x, e.y); if (rise > 1.1 || rise < -2.2) return rise > 0 ? 'crash' : 'edge'; if (!g.walkable(x, y, e.x, e.y)) return this.towerAt(x, y, W) ? '' : 'crash'; return ''; }
    for (const o of g.obstacles) if (o.alive && o.kind === 'rock' && Math.hypot(o.x - x, o.y - y) < W + 14) return 'crash'; return '';
  }
  private towerAt(x: number, y: number, W: number) { const g = this.g; return g.towers.find((t) => t.alive && Math.hypot(t.x - x, t.y - y) < W + g.towerRadius(t.data.id)); }
  /** Whoever he runs into. */
  private run(e: Enemy, r: Roll, W: number) {
    const g = this.g, near = (o: Vec, b: number) => (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < (W + b) ** 2, ov = g.overrun as Overrun | null, level = (o: Vec) => !e.hunt || Math.abs(standH(g.map, o.x, o.y) - standH(g.map, e.x, e.y)) < 2;
    for (const u of e.hunt ? [...g.prey] : [...g.units]) {
      if (!u.alive || u.garrison || u.dropT > 0 || u.isWorker || u.data.flies || r.hit.has(u) || !near(u, e.hunt ? this.px(e, 0, ov!.unitBody(u)) : 11) || !level(u)) continue; r.hit.add(u); this.stats.hits++; this.bowl(e, u);
    }
    for (const a of e.hunt && e.turnedBy < 0 ? [] : g.allies) if (a.alive && !a.data.air && !a.data.flying && !r.hit.has(a) && near(a, a.data.radius)) { r.hit.add(a); if (!g.isClient) a.takeDamage(g, Math.max(ROLL.troop, a.maxHp * 0.3)); }
    let hard: Prey | undefined = g.towers.find((t) => t.alive && !t.disabled && near(t, g.towerRadius(t.data.id) * 0.8) && level(t)); hard ??= g.barriers.find((b) => b.alive && near(b, 14)) as Prey | undefined;
    if (hard && !r.hit.has(hard)) { r.hit.add(hard); this.stats.hits++; if (!g.isClient) hard.takeDamage(g, ROLL.tower * this.k(e) * (e.manual ? 2.5 : 1)); this.end(e, true); return; }
    if (!e.hunt) for (const b of g.buildings) if (b.alive && near(b, 34)) { if (b === g.hq) g.damageHQ(ROLL.hq, e); else b.takeDamage(g, ROLL.tower); this.end(e, true); return; }
  }
  /** Survival: how strong this one is (round, brute). */
  private k(e: Enemy) { return e.hunt ? (e.ov.brute ? 1.8 : e.turnedBy >= 0 ? 1 : e.ov.biteK ?? 1) : 1; }
  private bowl(e: Enemy, u: Unit) {
    const g = this.g, ov = g.overrun as Overrun | null; g.fx({ kind: 'dust', x: u.x, y: u.y, r: this.px(e, 26, 1.4), color: '#c8b08a', dur: 0.5 }); g.noise('h_bowl', u.x, u.y, { lift: 0.8 }); if (g.isClient) return;
    const by = { x: e.x, y: e.y, k: 'blast' as const, e }; let n: number = ROLL.troop; if (ov && e.hunt) n = e.turnedBy >= 0 ? (u.health.max * ROLL.mine) / ov.foeHit(1, e) : ROLL.survivor * 1.6 * this.k(e);
    if (u.takeDamage(g, n, by) > 0 && ov) { const p = ov.player(u.squad.owner); if (p) { p.hurtT = 0; ov.medals.hurt(p); } }
  }
  private end(e: Enemy, crash: boolean) {
    const g = this.g, r = e.roll!; this.halt(e, crash); if (g.isClient && !e.manual) { r.left = 0; r.s = 'daze'; r.t = 0; r.dur = 9; r.crash = crash; return; } // (the host's word on it is on its way)
    if (crash) this.stats.crashes++; this.to(e, 'daze', e.manual ? ROLL.dazeMe : crash ? ROLL.crash : ROLL.daze, r.a, 0); e.roll!.crash = crash; e.ov.biteCd = Math.max(e.ov.biteCd, 0.3);
  }
  private halt(e: Enemy, crash: boolean) {
    const g = this.g; if (e.roll && e.roll.s === 'daze' && e.roll.t > 0) return; g.fx({ kind: 'dust', x: e.x, y: e.y, r: this.px(e, crash ? 44 : 30, crash ? 2.8 : 1.8), color: '#c8b08a', dur: 0.7 });
    if (!crash) return; g.shock(e.x, e.y, this.px(e, 40, 3), 0.3); g.noise('h_crash', e.x, e.y, { lift: 0.8 }); g.fx({ kind: 'text', x: e.x, y: e.y - 40, text: 'DAZED', color: '#ffd98a', dur: 1.1 });
  }

  // ------------------------------------------------------------------ survival
  /** One the game plays. True = he is busy. `pd` = px to his prey. */
  hunt(e: Enemy, prey: Unit | null, pd: number, dt: number): boolean {
    const S = this.g.map.mpp ?? 0.05, ov = this.g.overrun as Overrun; e.rollT -= dt;
    if (!e.roll) { if (!prey || e.rollT > 0 || pd * S > ROLL.seeM || pd * S < ROLL.minM || !ov.canSee(e, prey, 1, 1)) return false; this.start(e, Math.atan2(prey.y - e.y, prey.x - e.x)); }
    return this.step(e, dt, () => (prey ? Math.atan2(prey.y - e.y, prey.x - e.x) : null));
  }
  /** One in the middle of it, whoever plays him. */
  step(e: Enemy, dt: number, look: () => number | null = () => null): boolean {
    const r = e.roll; if (!r) return false; r.t += dt; if (r.s === 'wind') this.wind(e, r, look); else if (r.s === 'roll') this.go(e, r, dt); else if (r.t >= r.dur && (!this.g.isClient || e.manual)) this.up(e); return true;
  }
}
const turn = (a: number, to: number, k: number) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * k;
