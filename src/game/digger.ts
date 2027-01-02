// t300: the Changa, Puerto Rico's own mole cricket, grown to the size of a cow. It digs under what you built.
// On the lanes it looks for the next turret, troop or wall ahead, digs in (you have that long to shoot it), and comes up again a good way behind it. Where it will come up is settled the
// moment it goes down, and the ground cracks there for all to see. Under the ground nothing aims at it and no shot reaches it, but the earth heaves over it, and an explosion there throws
// it out on its back. In survival it goes down at some distance, comes for somebody under the ground, and the spot under them cracks before it breaks through: step off it and it has
// missed, and sits there dazed.
// In every mode: lanes (also Versus), survival, Hive Rounds, Last Signal, Breakwater. The host decides; a guest's copy runs by the same steps, told of every change (Sync 'dig').
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import type { PathSystem } from '../systems/PathSystem';
import type { Overrun } from '../overrun/Overrun';
import { standH } from '../data/terrain';
import { act } from './acts';

export const DIG = {
  id: 'changa',
  /** seconds: digging in; the ground cracking before it breaks through; climbing out; on its back after an explosion; dazed after it has missed somebody */ dive: 1, crack: 0.9, up: 0.6, flung: 2.2, miss: 1.5,
  /** seconds between coming up and the next hole */ every: 8,
  /** how much of an explosion reaches it down there, and what every hit is worth while it lies on its back or sits dazed */ blast: 0.5, soft: 1.5,
  /** lanes, px: how far ahead it looks for something to go under, how far off its road that may stand, how far behind it comes up, the longest and the shortest tunnel, and how close to the gate it still digs */ see: 190, side: 120, past: 105, max: 430, min: 130, gate: 190,
  /** how fast it is down there: times its walk; metres a second in survival */ pace: 1.35, mps: 7.2,
  /** survival, metres: it digs in at somebody between these two, breaks through when this close, and after this many seconds wherever it is */ nearM: 7, farM: 26, underM: 1.1, tire: 7,
  /** breaking through: how wide, px and metres; what it does to a troop, a survivor, a turret or a wall */ r: 42, rM: 2, troop: 22, survivor: 22, tower: 28,
  /** the heap of earth over it: px between two, seconds they last, how many at most */ step: 13, last: 6, heaps: 220,
} as const;
export type DigState = 'dive' | 'under' | 'crack' | 'up' | 'flung' | 'miss';
/** What it is in the middle of. t = seconds into it, dur = how long it lasts; (tx, ty) and `to` = where it comes up (px, px along its road). */
export interface Dig { s: DigState; t: number; dur: number; a: number; tx: number; ty: number; to: number; lx: number; ly: number }
/** Earth it has thrown up, for the drawings: where, how large (1 = a full one), when, which way it went, and how the clods lie. */
export interface Heap { x: number; y: number; k: number; at: number; a: number; n: number }
const near = (a: Vec, b: Vec, r: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 < r * r;

export class Diggers {
  /** test hooks */ stats = { dives: 0, ups: 0, hits: 0, flung: 0, missed: 0, saved: 0 };
  heaps: Heap[] = []; private n = 0; private told = false;
  constructor(private g: Game) {}
  private px(e: Enemy, lane: number, m: number) { return e.hunt ? m / (this.g.map.mpp ?? 0.05) : lane; }
  private path(e: Enemy): PathSystem { return e.route ?? this.g.paths[e.lane] ?? this.g.path; }
  /** Down there: nobody sees it. */
  static buried(e: { dig: Dig | null }) { const s = e.dig?.s; return s === 'under' || s === 'crack'; }
  /** 0 = it stands on the ground .. 1 = all of it is below. */
  depth(e: Enemy) { const d = e.dig; if (!d) return 0; const k = Math.min(1, d.t / d.dur); return d.s === 'dive' ? k * k : d.s === 'up' ? (1 - k) ** 2 : d.s === 'under' || d.s === 'crack' ? 1 : 0; }
  /** Where the ground is about to open, for the marks on it (null = nowhere). `k` runs to 1 as it does. */
  mark(e: Enemy): { x: number; y: number; r: number; k: number; now: boolean } | null {
    const d = e.dig; if (!d || !(d.s === 'crack' || (!e.hunt && (d.s === 'dive' || d.s === 'under')))) return null; return { x: d.tx, y: d.ty, r: this.px(e, DIG.r, DIG.rM), k: d.s === 'crack' ? Math.min(1, d.t / d.dur) : 0, now: d.s === 'crack' };
  }

  // ------------------------------------------------------------------ changes
  private to(e: Enemy, s: DigState, dur: number, at: Vec = e, to = e.progress) { const g = this.g; this.set(e, s, dur, e.ang, at.x, at.y, to); if (!g.isClient) g.netHook.onDig?.(e); }
  private set(e: Enemy, s: DigState, dur: number, a: number, tx: number, ty: number, to: number) {
    const g = this.g; e.dig = { s, t: 0, dur, a, tx, ty, to, lx: e.x, ly: e.y }; e.blockedBy = null; e.leapAnim = null; const r = this.px(e, 30, 1.6);
    if (s === 'dive') { this.stats.dives++; act(e, 'burrow', g.time, dur); this.heap(e.x, e.y, 1.2, a); }
    else if (s === 'under') { e.slowT = e.slowAmt = 0; this.heap(e.x, e.y, 1.5, a); g.fx({ kind: 'dust', x: e.x, y: e.y, r, color: '#a98a5c', dur: 0.7 }); this.word(e); }
    else if (s === 'crack') { g.noise('h_rumble', tx, ty, { lift: 0.1 }); g.fx({ kind: 'text', x: tx, y: ty - 26, text: '!', color: '#ff5a3a', dur }); }
    else if (s === 'up') { this.stats.ups++; act(e, 'surface', g.time); g.noise('h_dirt', e.x, e.y, { lift: 0.4 }); g.fx({ kind: 'dust', x: e.x, y: e.y, r: r * 1.6, color: '#a98a5c', dur: 0.9 }); g.shock(e.x, e.y, this.px(e, 34, 2.2), 0.3); for (let i = 0; i < 5; i++) { const b = (i / 5) * 6.28 + a, q = this.px(e, 17, 0.9); this.heap(e.x + Math.cos(b) * q, e.y + Math.sin(b) * q, 0.9, b); } }
    else if (s === 'flung') { this.stats.flung++; g.noise('h_dirt', e.x, e.y, { lift: 0.6 }); g.fx({ kind: 'dust', x: e.x, y: e.y, r: r * 1.8, color: '#a98a5c', dur: 0.9 }); g.fx({ kind: 'text', x: e.x, y: e.y - 36, text: 'DUG OUT', color: '#ffd98a', dur: 1.1 }); }
    else if (s === 'miss') { this.stats.missed++; g.fx({ kind: 'text', x: e.x, y: e.y - 36, text: 'DAZED', color: '#ffd98a', dur: 1 }); }
  }
  /** The first time one goes under, a line on what to do about it. */
  private word(e: Enemy) {
    if (this.told) return; this.told = true; const g = this.g, t = e.hunt ? '⛏ A Changa is under the ground! Watch for the cracks and step off them, or blow it out.' : '⛏ The Changa digs under your first turrets. Keep some where the ground cracks, or blow it out with explosives.';
    const ov = g.overrun as unknown as { say?(t: string): void } | null; if (ov?.say) { if (!g.isClient) ov.say(t); } else g.toast(t, '#e9c98a');
  }
  drop(e: Enemy) { if (!e.dig) return; e.dig = null; e.digT = DIG.every; if (!this.g.isClient) this.g.netHook.onDig?.(e); }
  /** A guest hears from the host. */
  heard(e: Enemy, s: DigState | '', v: number[]) { const [a, dur, x, y, tx, ty, to, progress] = v; if (!e.hunt) { e.progress = progress; } if (!s) { e.dig = null; return; } e.x = x; e.y = y; this.set(e, s, dur, a, tx, ty, to); }
  private heap(x: number, y: number, k: number, a: number) { const L = this.heaps; if (L.length >= DIG.heaps) L.shift(); L.push({ x, y, k, at: this.g.time, a, n: this.n++ }); }
  /** What is left of a hit; an explosion over it throws it out. Null = it does not reach it. */
  guard(e: Enemy, type: string, from: Vec | undefined): number | null {
    const d = e.dig; if (!d) return 1; if (d.s === 'flung' || d.s === 'miss') return DIG.soft; if (!Diggers.buried(e)) return 1; if (type !== 'explosive') return null; void from;
    this.stats.saved++; if (!e.hunt) e.progress = Math.min(e.progress, this.path(e).length - 60); this.to(e, 'flung', DIG.flung); return DIG.blast;
  }
  /** Once a step: old earth settles; a stun or ice under the ground brings it up (its own step does not run then). */
  step() {
    const g = this.g, L = this.heaps; while (L.length && g.time - L[0].at > DIG.last) L.shift(); if (L.length && L[0].at > g.time) L.length = 0;
    if (!g.isClient) for (const e of g.enemies) if (e.dig && e.alive && Diggers.buried(e) && (e.stunT > 0.05 || e.el.frozenT > 0)) this.to(e, 'flung', DIG.flung);
  }

  // ------------------------------------------------------------------ the same everywhere
  /** The earth over it. */
  private trail(e: Enemy, d: Dig) { const q = this.px(e, DIG.step, 0.75), m = Math.hypot(e.x - d.lx, e.y - d.ly); if (m < q) return; const a = Math.atan2(e.y - d.ly, e.x - d.lx); d.lx = e.x; d.ly = e.y; this.heap(e.x, e.y, 1, a); }
  /** Out it comes: whoever stands there is hit. True = it got somebody. */
  private burst(e: Enemy): boolean {
    const g = this.g, ov = g.overrun as Overrun | null, r = this.px(e, DIG.r, DIG.rM), by = { x: e.x, y: e.y, k: 'blast' as const, e }, level = (o: Vec) => !e.hunt || Math.abs(standH(g.map, o.x, o.y) - standH(g.map, e.x, e.y)) < 1.8; let hit = false; if (g.isClient) return false;
    for (const u of e.hunt ? [...g.prey] : [...g.units]) {
      if (!u.alive || u.garrison || u.dropT > 0 || u.isWorker || u.data.flies || !near(u, e, r + (e.hunt ? ov!.unitBody(u) / (g.map.mpp ?? 0.05) * 0.5 : 8)) || !level(u)) continue; hit = true; this.stats.hits++; g.noise('h_bowl', u.x, u.y, { lift: 0.8 });
      if (u.takeDamage(g, ov && e.hunt ? DIG.survivor * 1.6 * (e.ov.brute ? 1.8 : e.ov.biteK ?? 1) : DIG.troop, by) > 0 && ov) { const p = ov.player(u.squad.owner); if (p) { p.hurtT = 0; ov.medals.hurt(p); } }
    }
    for (const t of [...g.towers]) if (t.alive && near(t, e, r + g.towerRadius(t.data.id) * 0.7) && level(t)) { hit = true; t.takeDamage(g, DIG.tower * (e.hunt ? e.ov.biteK ?? 1 : 1)); }
    for (const b of g.barriers) if (b.alive && near(b, e, r + 8)) { hit = true; b.takeDamage(g, DIG.tower); } return hit;
  }

  // ------------------------------------------------------------------ the lanes
  /** How far along its road the next thing stands that it would rather not walk past, and where it comes up behind it. */
  private goal(e: Enemy): number | null {
    const g = this.g, P = this.path(e), from = e.progress; let first = Infinity; const mine: Vec[] = [];
    for (const t of g.towers) if (t.alive && !t.disabled) mine.push(t); for (const u of g.units) if (u.alive && !u.garrison && u.dropT <= 0 && !u.isWorker && !u.data.flies) mine.push(u); for (const b of g.barriers) if (b.alive) mine.push(b); if (!mine.length) return null;
    const R = DIG.see + DIG.side; for (const o of mine) { if (!near(o, e, R)) continue; for (let d = 20; d <= DIG.see; d += 17) { const q = P.at(from + d); if (near(o, q, DIG.side)) { if (d < first) first = d; break; } } } if (first === Infinity) return null;
    // the far side of the group: on while something still stands beside the road
    let end = first; for (let d = first; d <= DIG.max - DIG.past; d += 17) { const q = P.at(from + d); if (mine.some((o) => near(o, q, DIG.side * 0.75))) end = d; else if (d - end > 70) break; }
    for (let d = Math.min(DIG.max, end + DIG.past); d >= DIG.min; d -= 22) { if (from + d > P.length - DIG.gate) continue; const q = P.at(from + d); if (q.x < 30 || q.y < 30 || q.x > g.map.width - 30 || q.y > g.map.height - 30 || g.isWaterAt(q.x, q.y)) continue; return this.dry(P, from, d) ? from + d : null; } return null;
  }
  /** Earth all the way (no bridge). */
  private dry(P: PathSystem, from: number, d: number) { for (let q = 0; q <= d; q += 20) { const p = P.at(from + q); if (this.g.isWaterAt(p.x, p.y)) return false; } return true; }
  /** Once a step on a lane, before it walks. True = it is busy: where it is was decided here. */
  lane(e: Enemy, dt: number): boolean {
    const g = this.g, P = this.path(e); if (e.ally) { e.dig = null; return false; }
    if (!e.dig) { if (g.isClient || (e.digT -= dt) > 0 || e.atBase || e.legsBroken || e.progress < 60) return false; const to = this.goal(e); if (to == null) { e.digT = 0.35; return false; } const q = P.at(to); this.to(e, 'dive', DIG.dive, { x: q.x - Math.sin(q.ang) * e.lateral, y: q.y + Math.cos(q.ang) * e.lateral }, to); return true; }
    const d = e.dig, host = !g.isClient; d.t += dt;
    if (d.s === 'under') {
      e.progress = Math.min(d.to, e.progress + e.data.speed * e.speedK * DIG.pace * (e.surgeT > 0 ? 1.3 : 1) * dt); const p = P.at(e.progress); e.x = p.x - Math.sin(p.ang) * e.lateral; e.y = p.y + Math.cos(p.ang) * e.lateral; e.ang = p.ang; e.divert = 0; this.trail(e, d); if (e.progress >= d.to - 0.5 && host) this.to(e, 'crack', DIG.crack, { x: e.x, y: e.y }, d.to); return true;
    }
    this.rest(e, d); return true;
  }
  /** What comes after what. */
  private rest(e: Enemy, d: Dig) {
    if (d.t < d.dur || this.g.isClient) return;
    if (d.s === 'dive') this.to(e, 'under', 99, { x: d.tx, y: d.ty }, d.to);
    else if (d.s === 'crack') { const hit = this.burst(e); this.to(e, 'up', DIG.up, e, hit || !e.hunt ? 1 : 0); }
    else if (d.s === 'up' && e.hunt && !d.to) this.to(e, 'miss', DIG.miss); else this.drop(e);
  }

  // ------------------------------------------------------------------ survival
  /** One the game plays. True = it is busy; a number = it goes that way, that fast (under the ground). `u` = whom it is after, pd = px to them. */
  hunt(e: Enemy, u: Unit | null, pd: number, dt: number): true | { a: number; mps: number } | null {
    const g = this.g, m = 1 / (g.map.mpp ?? 0.05), d = e.dig;
    if (!d) { e.digT -= dt; if (!u || e.digT > 0 || e.legsBroken || u.data.flies || pd < DIG.nearM * m || pd > DIG.farM * m || g.tunnels.where(e) || g.tunnels.hidden(u) || g.isWaterAt(e.x, e.y) || !(g.overrun as Overrun).canSee(e, u, 1, 1)) return null; this.to(e, 'dive', DIG.dive); return true; }
    d.t += dt; if (d.s !== 'under') { this.rest(e, d); return true; } this.trail(e, d);
    if (!u || d.t > DIG.tire || (pd < DIG.underM * m && !g.isWaterAt(e.x, e.y))) { this.to(e, 'crack', DIG.crack, { x: e.x, y: e.y }); return true; } return { a: Math.atan2(u.y - e.y, u.x - e.x), mps: DIG.mps };
  }
  /** A guest's copy of one in survival: the host's word moves it, the earth over it is its own. */
  mirror(e: Enemy, dt: number) { const d = e.dig; if (!d) return; d.t += dt; if (d.s === 'under') this.trail(e, d); }
}
export const buried = Diggers.buried;
