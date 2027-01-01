// t272: Cinderwyrm, the black dragon. It flies its lane too high to be blocked, and every few seconds leaves it: a strafing run that burns a
// strip of ground (marked first), or a dive onto a tower. Landed it is at its strongest and at its weakest: it roars (towers and troops near it
// stop for a moment), calls its young, sweeps the field with fire, and every hit counts for more, until it takes off again.
// One state at a time, each a function of its own clock, so a guest who hears of a change (Sync 'drg') sees the same flight; who is hurt is decided by the host.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Vec } from '../core/types';
import { dist } from '../core/math';

export const DRAKE = {
  id: 'boss_dragon', /** metres a unit of its model: 20 m from wing tip to wing tip */ k: 12, /** metres over the ground it flies */ airM: 9,
  /** seconds between two attacks (x0.65 in its last phase), before the first one; how far it looks for something to burn (px) */ every: 6.5, first: 4, see: 440, lastK: 0.65,
  /** the strafing run: seconds of warning and of fire, length and half width of the strip, how far ahead of it the fire lands, damage a tick */ aim: 1.15, run: 1.5, len: 380, w: 44, ahead: 128, dmg: 20,
  /** the dive, the slam and what it does */ dive: 1.25, slamR: 120, slam: 85, /** it lands when its health falls below these, and on every 3rd attack */ at: [0.75, 0.5, 0.25],
  /** on the ground: the roar (seconds, reach, how long it stuns), then sweeps of fire: warning, seconds, reach, half angle, half the sweep, damage a tick */ roar: 1.9, roarR: 300, stun: 2.6, whelps: 4, breaths: 2, tell: 0.8, sweep: 1.7, reach: 250, half: 0.26, arc: 0.55, hot: 14,
  /** taking off, and how fast it flies back to its lane (px/s) */ rise: 1.1, back: 210, tick: 0.16,
  /** what a hit is worth while it stands on the ground: its belly is open */ open: 1.5,
  /** burning ground: seconds, px between two patches, damage a second to who walks there */ burn: 4.5, gap: 40, hurt: 7,
} as const;
/** t274: its young. They keep to their lane and breathe a short burst at what is near it. k = metres a unit of the model; px on the map. */
export interface Wyrm { k: number; /** m over the ground */ airM: number; /** seconds between two bursts, seconds of fire, reach, half angle, damage a tick */ every: number; burst: number; reach: number; half: number; dmg: number; /** sets the ground alight */ lights?: boolean; /** wing beats a second */ beat: number; /** scales, and wings (first person multiplies the model's own colours) */ skin: [number, number, number]; wing: [number, number, number] }
export const WYRMS: Record<string, Wyrm> = {
  /** Cinder Scout: small, fast, a quick spit of fire */ wyrm_scout: { k: 3.4, airM: 6, every: 3.4, burst: 0.5, reach: 135, half: 0.2, dmg: 3, beat: 2.3, skin: [3.4, 2.5, 1.7], wing: [1.5, 0.62, 0.08] },
  /** Ember Spitter: a long burst, and the ground burns on */ wyrm_fire: { k: 4.6, airM: 6.5, every: 4.4, burst: 1, reach: 185, half: 0.24, dmg: 5, lights: true, beat: 1.7, skin: [5.2, 1.25, 0.8], wing: [1.6, 0.42, 0.05] },
  /** Ironscale: slow, plated, shielded */ wyrm_iron: { k: 6, airM: 7, every: 4.8, burst: 0.8, reach: 155, half: 0.26, dmg: 6, beat: 1.25, skin: [2.5, 3.1, 3.9], wing: [0.75, 0.06, 0.07] },
};
/** t275: the same dragon hunting survivors (overrun/dragons.ts): metres, seconds, damage. midM: the middle of its body over its feet. */
export const HUNT = {
  midM: 3.9, /** the stream: reach, half width, a tick (people and towers it catches are gone) */ len: 26, wide: 2.4, fire: 40, /** crash landing: how far, how wide it crushes */ diveM: 42, slamM: 8, slam: 60, /** sweeps of fire after it, a tick */ sweeps: 1, hot: 9,
  /** the roar */ roarM: 20, stun: 2.6, stagger: 1.6, young: 3, brood: 6, /** how it circles */ ringM: 17, highM: 9, upM: 6, gap: 2.4, /** fireballs: reach, speed, how near the aim something draws it, seconds between an AI's */ ballM: 90, ballV: 34, snapM: 3.5, ballEvery: 3,
  /** seconds of each state (`me`: with a player at the reins) */ dur: { aim: 1.1, run: 1.5, cry: 1.2, dive: 1.2, roar: 1.6, tell: 0.8, breath: 1.7, rise: 0.9, back: 1 } as Record<DrakeState, number>, me: { aim: 0.3, cry: 0.9, dive: 0.95, roar: 0.55, rise: 0.6 } as Partial<Record<DrakeState, number>>,
  /** its young in survival: health, metres a second */ hp: { wyrm_scout: 120, wyrm_fire: 260, wyrm_iron: 480 } as Record<string, number>, youngMps: { wyrm_scout: 8.5, wyrm_fire: 6.6, wyrm_iron: 5.2 } as Record<string, number>,
};
export const huntDur = (e: Enemy, s: DrakeState) => (e.turnedBy >= 0 ? HUNT.me[s] : undefined) ?? HUNT.dur[s];
/** One burst: seconds since it began, which way. */
export interface Puff { t: number; a: number; tk: number; lit: number }
export type DrakeState = 'aim' | 'run' | 'dive' | 'roar' | 'tell' | 'breath' | 'rise' | 'back' | /** t275: a roar on the wing */ 'cry';
/** What it is in the middle of: t seconds of dur, from x0, y0 to x1, y1; a = where its fire goes; n = sweeps left. */
export interface Drake { s: DrakeState; t: number; dur: number; x0: number; y0: number; x1: number; y1: number; a: number; n: number; tk: number; fell: number; /** t275: metres up as it began (survival) */ h0?: number }
export interface Flame { id: number; x: number; y: number; t: number; /** how big, 0..1 */ k: number }
export const isDrake = (e: { data: { id: string } }) => e.data.id === DRAKE.id;
const DUR: Record<DrakeState, number> = { aim: DRAKE.aim, run: DRAKE.run, dive: DRAKE.dive, roar: DRAKE.roar, tell: DRAKE.tell, breath: DRAKE.sweep, rise: DRAKE.rise, back: 9, cry: 1.2 };
export const landed = (e: Enemy) => e.drg?.s === 'roar' || e.drg?.s === 'tell' || e.drg?.s === 'breath';
const turn = (a: number, to: number, k: number) => a + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * k, ease = (k: number) => k * k * (3 - 2 * k);

export class Drakes {
  flames: Flame[] = []; /** test hooks */ stats = { runs: 0, dives: 0, roars: 0, breaths: 0, stunned: 0, burnt: 0, whelps: 0, puffs: 0 }; private nextId = 1; private hurtT = 0;
  constructor(private g: Game) {}
  /** What is left of a hit (armour comes after). */
  guard(e: Enemy) { return landed(e) ? DRAKE.open : 1; }
  /** Which way the fire points while it sweeps. */
  fireAt(d: Drake) { return d.s === 'breath' ? d.a + DRAKE.arc * Math.sin((Math.min(1, d.t / d.dur) * 2 - 1) * 1.5) * (d.n % 2 ? 1 : -1) : d.a; }
  /** Marks on the ground: where fire or claws are about to come down. A strip has ang and len. */
  marks(): { x: number; y: number; r: number; k: number; ang?: number; len?: number }[] {
    const out: ReturnType<Drakes['marks']> = []; for (const e of this.g.enemies) { const d = e.alive ? e.drg : null; if (!d) continue; const k = Math.min(1, d.t / d.dur);
      if (e.hunt) { const px = 1 / (this.g.map.mpp ?? 0.05); if (d.s === 'aim' || d.s === 'run') out.push({ x: e.x + Math.cos(d.a) * 3 * px, y: e.y + Math.sin(d.a) * 3 * px, r: HUNT.wide * px, k: d.s === 'run' ? 1 : k, ang: d.a, len: (HUNT.len - 3) * px }); else if (d.s === 'dive') out.push({ x: d.x1, y: d.y1, r: HUNT.slamM * px, k }); else if (d.s === 'tell') out.push({ x: e.x + Math.cos(d.a) * 5 * px, y: e.y + Math.sin(d.a) * 5 * px, r: 8 * px, k, ang: d.a, len: (HUNT.len - 5) * px }); continue; } // t275
      if (d.s === 'aim') out.push({ x: d.x0 + Math.cos(d.a) * 40, y: d.y0 + Math.sin(d.a) * 40, r: DRAKE.w, k, ang: d.a, len: DRAKE.len + DRAKE.ahead - 40 }); else if (d.s === 'dive') out.push({ x: d.x1, y: d.y1, r: DRAKE.slamR * 0.8, k });
      else if (d.s === 'tell') out.push({ x: e.x + Math.cos(d.a) * 60, y: e.y + Math.sin(d.a) * 60, r: DRAKE.reach * 0.42, k, ang: d.a, len: DRAKE.reach - 60 }); } return out;
  }
  private path(e: Enemy) { return e.route ?? this.g.paths[e.lane] ?? this.g.path; }
  private to(e: Enemy, s: DrakeState, a: number, x1 = e.x, y1 = e.y, n = 0) {
    const g = this.g; e.drg = { s, t: 0, dur: DUR[s], x0: e.x, y0: e.y, x1, y1, a, n, tk: 0, fell: 0 }; this.begin(e); if (!g.isClient) g.netHook.onDrake?.(e);
  }
  /** What everybody sees and hears as it starts something. */
  private begin(e: Enemy) {
    const g = this.g, d = e.drg!, st = this.stats; e.blockedBy = null;
    if (d.s === 'aim') g.noise('roar_dead', e.x, e.y, { lift: DRAKE.airM, rate: 1.25, k: 0.7 });
    else if (d.s === 'run') { st.runs++; g.noise('h_flame', e.x, e.y, { lift: DRAKE.airM }); }
    else if (d.s === 'dive') { st.dives++; g.noise('roar', e.x, e.y, { lift: DRAKE.airM, rate: 0.8 }); }
    else if (d.s === 'roar') { // it has just come down
      st.roars++; g.fx({ kind: 'dust', x: e.x, y: e.y, r: DRAKE.slamR * 1.1, color: '#a8926a', dur: 0.9 }); g.shake(13); g.shock(e.x, e.y, 320, 0.7); g.noise('h_smash', e.x, e.y, { lift: 0.5 });
      if (!g.isClient) { g.hurtFriendlies(e.x, e.y, DRAKE.slamR, DRAKE.slam); g.stats.bossAttacks++; }
    } else if (d.s === 'breath') { st.breaths++; g.noise('h_flame', e.x, e.y, { lift: 3 }); }
    else if (d.s === 'rise') { g.fx({ kind: 'dust', x: e.x, y: e.y, r: 90, color: '#a8926a', dur: 0.7 }); g.shock(e.x, e.y, 200, 0.4); }
  }
  /** A guest hears from the host. */
  told(e: Enemy, s: DrakeState | '' | 'puff', v: number[]) {
    const [x, y, x1, y1, a, n, progress] = v; if (s === 'puff') { if (e.data.wyrm) this.spit(e, a); return; } if (!e.data.drake) return; if (e.hunt) { e.drg = s ? { s, t: 0, dur: huntDur(e, s), x0: e.x, y0: e.y, x1, y1, a, n, tk: 0, fell: 0 } : null; if (s) this.g.overrun?.dragons?.begin(e); return; } e.progress = progress; if (!s) { e.drg = null; return; } e.x = x; e.y = y; e.drg = { s, t: 0, dur: DUR[s], x0: x, y0: y, x1, y1, a, n, tk: 0, fell: 0 }; this.begin(e);
  }

  // ------------------------------------------------------------------ its young
  spit(e: Enemy, a: number) { e.puff = { t: 0, a, tk: 0, lit: 0 }; this.stats.puffs++; this.g.noise('h_flame', e.x, e.y, { lift: 6, rate: 1.7, k: 0.5 }); }
  /** Once a step: they never leave their lane, and hang back a little while they breathe. */
  wyrm(e: Enemy, dt: number) {
    const g = this.g, W = WYRMS[e.data.id]; if (!W) return; if (e.ally) { e.puff = null; return; } const p = e.puff;
    if (!p) { if ((e.drgT -= dt) > 0 || g.isClient || e.stunT > 0 || e.progress < 40) return; const o = g.nearestFriendly(e, W.reach * 0.9); if (!o) { e.drgT = 0.4; return; } e.drgT = W.every * (0.85 + Math.random() * 0.3); this.spit(e, Math.atan2(o.y - e.y, o.x - e.x)); g.netHook.onDrake?.(e); return; }
    p.t += dt; if (W.lights && p.t > 0.35 && !p.lit) { p.lit = 1; this.light(e.x + Math.cos(p.a) * W.reach * 0.75, e.y + Math.sin(p.a) * W.reach * 0.75); }
    if (!g.isClient && (p.tk -= dt) <= 0) { p.tk = DRAKE.tick; this.scorch(e, W.dmg, (o, r) => { const dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy), q = Math.atan2(dy, dx) - p.a; return L < W.reach + r && (L < 24 || Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) < W.half + r / L); }); }
    if (p.t >= W.burst) e.puff = null;
  }

  // ------------------------------------------------------------------ the lanes
  /** Once a step, before it flies on. True = it is busy: where it is was decided here. */
  lane(e: Enemy, dt: number): boolean {
    const g = this.g, D = DRAKE; if (e.ally) { e.drg = null; e.drgH = D.airM; return false; }
    if (!e.drg) {
      e.drgH += (D.airM - e.drgH) * Math.min(1, dt * 2); if ((e.drgT -= dt) > 0 || g.isClient || e.atBase || e.progress < 90 || this.path(e).length - e.progress < 160) return false;
      const frac = e.hp / Math.max(1, e.maxHp), due = e.drgN < D.at.length && frac < D.at[e.drgN], down = due || e.drgA % 3 === 2, o = this.prey(e);
      if (!o) { e.drgT = 0.7; return false; } e.drgA++; const a = Math.atan2(o.y - e.y, o.x - e.x), at = down ? this.spot(e, o) : null;
      if (at) { if (due) e.drgN++; this.to(e, 'dive', a, at.x, at.y); } else this.to(e, 'aim', a); return true;
    }
    const d = e.drg, mine = !g.isClient; d.t += dt; const k = Math.min(1, d.t / d.dur), done = d.t >= d.dur && mine;
    switch (d.s) {
      case 'aim': e.ang = turn(e.ang, d.a, Math.min(1, dt * 7)); e.drgH += (D.airM - 2 - e.drgH) * Math.min(1, dt * 3); if (done) this.to(e, 'run', d.a); break;
      case 'run': {
        e.ang = d.a; const q = k * D.len; e.x = d.x0 + Math.cos(d.a) * q; e.y = d.y0 + Math.sin(d.a) * q; e.drgH = D.airM - 2 - 1.5 * Math.sin(k * Math.PI); const fx = e.x + Math.cos(d.a) * D.ahead, fy = e.y + Math.sin(d.a) * D.ahead;
        if (q >= d.fell) { d.fell += D.gap; this.light(fx, fy); } if (mine && (d.tk -= dt) <= 0) { d.tk = D.tick; this.scorch(e, D.dmg, (o, r) => dist(o, { x: fx, y: fy }) < D.w + r); } if (done) this.home(e); break;
      }
      case 'dive': { const q = ease(k); e.ang = turn(e.ang, d.a, Math.min(1, dt * 6)); e.x = d.x0 + (d.x1 - d.x0) * q; e.y = d.y0 + (d.y1 - d.y0) * q; e.drgH = Math.max(0, (D.airM + 3 * Math.sin(Math.min(1, k * 2) * Math.PI)) * (1 - k * k * k)); if (done) { e.drgH = 0; this.to(e, 'roar', d.a, e.x, e.y, D.breaths + (e.bossPhase === 3 ? 1 : 0)); } break; }
      case 'roar': e.drgH = 0; if (!d.fell && d.t > 0.55) { d.fell = 1; this.roar(e); } if (done) this.next(e, d.n); break;
      case 'tell': e.drgH = 0; e.ang = turn(e.ang, d.a, Math.min(1, dt * 5)); if (done) this.to(e, 'breath', d.a, e.x, e.y, d.n); break;
      case 'breath': {
        e.drgH = 0; const a = this.fireAt(d); e.ang = turn(e.ang, a, Math.min(1, dt * 3)); if (d.t >= d.fell) { d.fell += 0.28; this.light(e.x + Math.cos(a) * (90 + 130 * ((d.fell * 7.3) % 1)), e.y + Math.sin(a) * (90 + 130 * ((d.fell * 7.3) % 1))); }
        if (mine && (d.tk -= dt) <= 0) { d.tk = D.tick; this.scorch(e, D.hot, (o, r) => { const dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy), q = Math.atan2(dy, dx) - a; return L < D.reach + r && (L < 40 || Math.abs(Math.atan2(Math.sin(q), Math.cos(q))) < D.half + r / L); }); } if (done) this.next(e, d.n - 1); break;
      }
      case 'rise': e.drgH = D.airM * ease(k); if (done) this.home(e); break;
      case 'back': { const p = this.path(e).at(e.progress), dx = p.x - e.x, dy = p.y - e.y, L = Math.hypot(dx, dy), v = D.back * (1 - e.slowAmt) * dt; e.drgH += (D.airM - e.drgH) * Math.min(1, dt * 2); if (L <= Math.max(5, v)) { if (mine) this.free(e); return false; } e.ang = turn(e.ang, Math.atan2(dy, dx), Math.min(1, dt * 5)); e.x += (dx / L) * v; e.y += (dy / L) * v; break; }
    }
    return true;
  }
  /** On the ground: another sweep of fire if there is somebody to burn, else up again. */
  private next(e: Enemy, n: number) { const o = n > 0 ? this.prey(e, DRAKE.reach + 60) : null; if (o) this.to(e, 'tell', Math.atan2(o.y - e.y, o.x - e.x), e.x, e.y, n); else this.to(e, 'rise', e.ang); }
  private home(e: Enemy) { this.to(e, 'back', e.ang); }
  private free(e: Enemy) { e.drg = null; e.divert = 0; e.lateral *= 0.3; e.drgT = DRAKE.every * (e.bossPhase === 3 ? DRAKE.lastK : 1); this.g.netHook.onDrake?.(e); }
  /** Whom it goes for: the tower or troop with the most others around it, near things first. */
  private prey(e: Enemy, see: number = DRAKE.see): Vec | null {
    const g = this.g, all: Vec[] = [...g.towers.filter((t) => t.alive && !t.disabled), ...g.units.filter((u) => u.alive && !u.garrison && u.dropT <= 0 && !u.isWorker && !u.data.flies), ...g.barriers.filter((b) => b.alive)]; let best: Vec | null = null, bs = -Infinity;
    for (const o of all) { const q = dist(o, e); if (q > see) continue; let n = 0; for (const p of all) if (dist(p, o) < 90) n++; const s = Math.min(6, n) * 45 - q; if (s > bs) { bs = s; best = o; } } return best;
  }
  /** Dry, open ground next to its prey. */
  private spot(e: Enemy, o: Vec): Vec | null {
    const g = this.g, m = g.map, a0 = Math.atan2(e.y - o.y, e.x - o.x); for (const r of [46, 80]) for (const s of [0, 0.7, -0.7, 1.5, -1.5, 2.4, -2.4, 3.1]) { const x = o.x + Math.cos(a0 + s) * r, y = o.y + Math.sin(a0 + s) * r; if (x < 60 || y < 60 || x > m.width - 60 || y > m.height - 60 || g.isWaterAt(x, y) || g.blocks.depth(x, y) > 0.3) continue; return { x, y }; } return null;
  }
  private roar(e: Enemy) {
    const g = this.g, D = DRAKE; g.noise('roar_giant', e.x, e.y, { lift: 5, rate: 1.2 }); g.shake(16); g.shock(e.x, e.y, D.roarR * 1.5, 0.9); g.fx({ kind: 'ring', x: e.x, y: e.y, r: D.roarR, color: '#ff8a4a', dur: 0.8 });
    for (const t of g.towers) if (t.alive && dist(t, e) < D.roarR) { t.dazeT = D.stun; this.stats.stunned++; } for (const u of g.units) if (u.alive && !u.garrison && dist(u, e) < D.roarR) { u.dazeT = D.stun; this.stats.stunned++; }
    if (g.isClient) return; const P = this.path(e), from = Math.max(0, e.progress - 150); for (let i = 0; i < D.whelps; i++) { const q = g.spawnEnemy('wyrm_scout', Math.min(P.length - 60, from + i * 16), (i - (D.whelps - 1) / 2) * 16, e.lane, e.hpMul); q.route = e.route; this.stats.whelps++; }
  }
  /** Burn whoever `hit` says is in the fire. */
  private scorch(e: Enemy, n: number, hit: (o: Vec, body: number) => boolean) {
    const g = this.g, st = this.stats; for (const t of g.towers) if (t.alive && !t.disabled && hit(t, 12)) { t.takeDamage(g, n); st.burnt++; } for (const u of [...g.units]) if (u.alive && u.dropT <= 0 && !u.isWorker && !u.garrison && hit(u, 8)) { u.takeDamage(g, n, { x: e.x, y: e.y, k: 'blast' }); st.burnt++; }
    for (const b of g.barriers) if (b.alive && hit(b, 12)) b.takeDamage(g, n); for (const b of g.buildings) if (b.alive && hit(b, 36)) b.takeDamage(g, n * 0.5);
  }
  light(x: number, y: number) { const m = this.g.map; if (x < 8 || y < 8 || x > m.width - 8 || y > m.height - 8 || this.g.isWaterAt(x, y)) return; this.flames.push({ id: this.nextId++, x, y, t: 0, k: 0 }); if (this.flames.length > 40) this.flames.shift(); }
  /** Once a tick: the burning ground. */
  step(dt: number) {
    const F = this.flames, g = this.g; if (!F.length) return; for (const f of F) { f.t += dt; f.k = Math.min(1, f.t * 5) * Math.min(1, (DRAKE.burn - f.t) * 0.8); } this.flames = F.filter((f) => f.t < DRAKE.burn);
    if (g.isClient || (this.hurtT -= dt) > 0) return; this.hurtT = 0.5; for (const u of [...g.units]) if (u.alive && !u.garrison && u.dropT <= 0 && !u.data.flies) for (const f of this.flames) if (dist(u, f) < 24) { u.takeDamage(g, DRAKE.hurt * 0.5, { x: f.x, y: f.y, k: 'blast' }); break; }
  }
}
