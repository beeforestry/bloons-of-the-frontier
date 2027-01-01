// t275: Cinderwyrm and its young in survival. The black dragon flies anywhere, like the blimp does (Powers.fly), and does four things: a fireball
// (click), a stream of fire along the way it looks (1), a roar that staggers people, stuns turrets and calls its young (2), and a crash landing on
// the spot it picked (3), where it stands for a while with its belly open. Its states are those of the lanes (game/dragon.ts), each a function of its
// own clock: the host begins them and decides every hit, guests are told (Sync 'drg') and show the same.
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import type { Overrun } from './Overrun';
import { DRAKE, HUNT, WYRMS, huntDur, type Drake, type DrakeState } from '../game/dragon';
import { standH } from '../data/terrain';
import { dist } from '../core/math';
import { act, POWER, actHit } from '../game/acts';
import { FLY, HORDE, LOB, WASP } from './data';

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a)), clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v)), ease = (k: number) => k * k * (3 - 2 * k);
export const isYoung = (id: string) => id in WYRMS;

export class Dragons {
  /** test hooks */ stats = { streams: 0, burnt: 0, landings: 0, slammed: 0, roars: 0, young: 0, balls: 0, puffs: 0 };
  constructor(private ov: Overrun) {}
  private get g() { return this.ov.g; }
  private px(m: number) { return this.ov.px(m); }
  private floor(x: number, y: number) { const g = this.g; return standH(g.map, x, y) + (g.blocks.depth(x, y) > 0.35 ? FLY.roofM : 0); }
  /** It holds still or is on its way somewhere: whoever steers it has to wait. */
  busy(e: Enemy) { const s = e.drg?.s; return !!s && s !== 'aim' && s !== 'run' && s !== 'cry'; }
  release(e: Enemy) { if (e.drg && this.ov.host) { e.drg = null; this.g.netHook.onDrake?.(e); } e.drg = null; e.puff = null; }

  /** Ability `n`. Only the host begins it. */
  use(e: Enemy, n: 1 | 2 | 3): boolean {
    const g = this.g; if (n !== 3) act(e, POWER[e.data.id + n], g.time); if (!this.ov.host) { if (n === 3) act(e, POWER[e.data.id + 3], g.time); return true; } if (e.drg) return true;
    if (n === 1) this.to(e, 'aim', this.toward(e)); else if (n === 2) this.to(e, 'cry', e.ang);
    else { const at = this.spot(e); if (!at) { if (e.manual) g.fx({ kind: 'text', x: e.x, y: e.y - 40, text: 'No room to land there', color: '#ffd98a', dur: 1 }); e.ov.abil3Cd = 1; return true; } act(e, POWER[e.data.id + 3], g.time); this.to(e, 'dive', Math.atan2(at.y - e.y, at.x - e.x), at.x, at.y); }
    return true;
  }
  private toward(e: Enemy) { const o = e.manual ? null : this.ov.nearest(e); return o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang; }
  private to(e: Enemy, s: DrakeState, a: number, x1 = e.x, y1 = e.y, n = 0) { e.drg = { s, t: 0, dur: huntDur(e, s), x0: e.x, y0: e.y, x1, y1, a, n, tk: 0, fell: 0, h0: e.ov.alt ?? undefined }; this.begin(e); this.g.netHook.onDrake?.(e); }
  /** What everybody sees and hears as it starts something (guests: from Drakes.told). */
  begin(e: Enemy) {
    const g = this.g, d = e.drg!, px = (m: number) => this.px(m); d.h0 ??= e.ov.alt ?? undefined;
    if (d.s === 'run') { this.stats.streams++; g.noise('h_flame', e.x, e.y, { lift: 8 }); }
    else if (d.s === 'breath') g.noise('h_flame', e.x, e.y, { lift: 3 });
    else if (d.s === 'roar') { // it has just come down
      this.stats.landings++; g.fx({ kind: 'dust', x: e.x, y: e.y, r: px(HUNT.slamM * 1.2), color: '#a8926a', dur: 0.9, look: 'earth' }); g.shock(e.x, e.y, px(HUNT.slamM * 2.4), 0.6); g.noise('h_smash', e.x, e.y, { lift: 0.5 }); this.ov.powers.quake(e.x, e.y, 11, 45);
      if (this.ov.host) { this.stats.slammed += this.ov.powers.strike(HUNT.slam, (o, b) => dist(o, e) < px(HUNT.slamM) + b && Math.abs(standH(g.map, o.x, o.y) - standH(g.map, e.x, e.y)) < 5, { x: e.x, y: e.y, k: 'blast', e, slay: true }); g.blocks.blast(e.x, e.y, px(HUNT.slamM), HUNT.slam); }
    } else if (d.s === 'rise') { g.fx({ kind: 'dust', x: e.x, y: e.y, r: px(7), color: '#a8926a', dur: 0.7 }); g.shock(e.x, e.y, px(12), 0.4); }
  }
  /** Once a step on every screen. Where it is, is decided here only for the host and for the player who steers it; True = nobody else moves it now. */
  tick(e: Enemy, dt: number): boolean {
    const g = this.g, m = g.map, v = e.ov, host = this.ov.host, mine = host || !!e.manual, H = HUNT, gh = standH(m, e.x, e.y); v.alt ??= gh + 9; const d = e.drg; let busy = false;
    if (d) {
      d.t += dt; const k = Math.min(1, d.t / d.dur), done = host && d.t >= d.dur, far = this.px(H.len);
      if (!host && d.t > d.dur + 1.5) { e.drg = null; return false; }
      switch (d.s) {
        case 'aim': if (e.manual) d.a = e.ang; else if (host) { e.ang += clamp(wrap(d.a - e.ang), -3.2 * dt, 3.2 * dt); this.ov.powers.fly(e, dt, 0, 0, 0, false); busy = true; } if (done) this.to(e, 'run', d.a); break;
        case 'run': {
          if (e.manual) d.a = e.ang; else if (host) { e.ang = d.a; this.ov.powers.fly(e, dt, Math.cos(d.a), Math.sin(d.a), 0, false, 0.35); busy = true; }
          const a = d.a, ca = Math.cos(a), sa = Math.sin(a); if (d.t >= d.fell) { d.fell += 0.24; const q = this.px(8 + 17 * ((d.fell * 3.7) % 1)), o = this.px(((d.fell * 9.1) % 1 - 0.5) * 3); g.drakes.light(e.x + ca * q - sa * o, e.y + sa * q + ca * o); }
          if (host && (d.tk -= dt) <= 0) { d.tk = DRAKE.tick; const w = this.px(H.wide), ha = v.alt! - gh; this.stats.burnt += this.ov.powers.strike(H.fire, (o, b) => { const dx = o.x - e.x, dy = o.y - e.y, al = dx * ca + dy * sa; return al > 0 && al < far + b && Math.abs(dy * ca - dx * sa) < w + b && this.ov.canSee(e, o, ha, 1.3); }, { x: e.x, y: e.y, k: 'blast', e, slay: true }); }
          if (done) this.free(e); break;
        }
        case 'cry': if (host && !e.manual) { this.ov.powers.fly(e, dt, 0, 0, 0.15, false); busy = true; } if (!d.fell && d.t > 0.4) { d.fell = 1; this.roar(e, H.young); } if (done) this.free(e); break;
        case 'dive': {
          busy = true; if (mine) { const q = ease(k), x = d.x0 + (d.x1 - d.x0) * q, y = d.y0 + (d.y1 - d.y0) * q, h1 = standH(m, d.x1, d.y1) + H.midM, h0 = d.h0 ?? v.alt!; e.x = x; e.y = y; if (!e.manual) e.ang += wrap(d.a - e.ang) * Math.min(1, dt * 6);
            v.alt = Math.max(h0 + (h1 - h0) * k * k * k + 2.5 * Math.sin(Math.min(1, k * 2) * Math.PI), k > 0.85 ? h1 : this.floor(x, y) + 2); v.vel = [0, 0, 0]; if (done) { v.alt = h1; this.to(e, 'roar', e.ang, x, y, e.manual ? 0 : H.sweeps); } } break;
        }
        case 'roar': busy = true; if (mine) v.alt = gh + H.midM; if (!d.fell && !e.manual && e.turnedBy < 0 && d.t > 0.55) { d.fell = 1; this.roar(e, 0); } if (done) this.next(e, d.n); break;
        case 'tell': busy = true; if (mine) { v.alt = gh + H.midM; e.ang += wrap(d.a - e.ang) * Math.min(1, dt * 5); } if (done) this.to(e, 'breath', d.a, e.x, e.y, d.n); break;
        case 'breath': {
          busy = true; const a = g.drakes.fireAt(d); if (mine) { v.alt = gh + H.midM; e.ang += wrap(a - e.ang) * Math.min(1, dt * 3); } if (d.t >= d.fell) { d.fell += 0.28; const q = this.px(9 + 14 * ((d.fell * 7.3) % 1)); g.drakes.light(e.x + Math.cos(a) * q, e.y + Math.sin(a) * q); }
          if (host && (d.tk -= dt) <= 0) { d.tk = DRAKE.tick; this.stats.burnt += this.ov.powers.strike(H.hot, (o, b) => { const dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy); return L < far * 0.95 + b && (L < this.px(4) || Math.abs(wrap(Math.atan2(dy, dx) - a)) < DRAKE.half + b / L) && this.ov.canSee(e, o, 3.5, 1.3); }, { x: e.x, y: e.y, k: 'blast', e }); }
          if (done) this.next(e, d.n - 1); break;
        }
        case 'rise': busy = true; if (mine) { const h = this.floor(e.x, e.y) + H.midM; v.alt = h + H.upM * ease(k); v.vel = [0, 0, 0]; } if (done) this.free(e); break;
        default: if (host) this.free(e);
      }
    }
    e.drgH = this.grounded(e) ? 0 : Math.max(0, v.alt! - standH(m, e.x, e.y) - H.midM); return busy;
  }
  private grounded(e: Enemy) { const s = e.drg?.s; return s === 'roar' || s === 'tell' || s === 'breath'; }
  private free(e: Enemy) { e.drg = null; e.drgT = HUNT.gap; this.g.netHook.onDrake?.(e); }
  /** On the ground: another sweep of fire if there is somebody to burn, else up again. */
  private next(e: Enemy, n: number) { const o = n > 0 && !e.manual ? this.ov.nearest(e) : null; if (o && dist(o, e) < this.px(HUNT.len)) this.to(e, 'tell', Math.atan2(o.y - e.y, o.x - e.x), e.x, e.y, n); else this.to(e, 'rise', e.ang); }
  /** Where it can come down: what its player points at, or right by its prey. */
  private spot(e: Enemy): Vec | null {
    const g = this.g, m = g.map, o = e.manual ? null : this.ov.nearest(e), M = this.px(HUNT.diveM); if (!e.manual && !o) return null;
    const a = o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang, f = Math.min(M, o ? dist(o, e) : this.px(Math.max(4, e.manual?.far ?? 20))), c = { x: e.x + Math.cos(a) * f, y: e.y + Math.sin(a) * f };
    for (const r of e.manual ? [0, 3, 6, 10] : [9.5, 12, 15, 7]) /* (beside its prey, not on its head) */ for (let i = 0; i < (r ? 8 : 1); i++) { const b = a + Math.PI + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 0.785, x = c.x + Math.cos(b) * this.px(r), y = c.y + Math.sin(b) * this.px(r); if (x > 40 && y > 40 && x < m.width - 40 && y < m.height - 40 && g.walkable(x, y) && !g.isWaterAt(x, y) && g.blocks.depth(x, y) < 0.3) return { x, y }; } return null;
  }
  /** Turrets near it stop for a moment, people stagger; `n` of its young come. */
  private roar(e: Enemy, n: number) {
    const g = this.g, R = this.px(HUNT.roarM); this.stats.roars++; this.ov.powers.quake(e.x, e.y, 13, 60); g.shock(e.x, e.y, R * 1.3, 0.8); g.fx({ kind: 'ring', x: e.x, y: e.y, r: R, color: '#ff8a4a', dur: 0.8 }); if (this.grounded(e)) g.noise('roar_giant', e.x, e.y, { lift: 5, rate: 1.2 });
    for (const t of g.towers) if (t.alive && dist(t, e) < R) t.dazeT = HUNT.stun; for (const u of g.prey) if (u.alive && dist(u, e) < R && !(u.safeUntil > g.time)) u.vineT = Math.max(u.vineT, HUNT.stagger);
    if (!this.ov.host || !n) return; let own = 0; for (const o of this.ov.mobs) if (o.alive && o.ov.mother === e.uid) own++; n = Math.min(n, HUNT.brood - own);
    for (let i = 0; i < n; i++) { const a = e.ang + Math.PI + (i - (n - 1) / 2) * 0.9, q = this.ov.spawnMob('wyrm_scout', { x: clamp(e.x + Math.cos(a) * this.px(6), 20, g.map.width - 20), y: clamp(e.y + Math.sin(a) * this.px(6), 20, g.map.height - 20) }, 1, 1, e.turnedBy >= 0 ? 0.2 : 1); q.ov.mother = e.uid; q.ov.alt = (e.ov.alt ?? 8) + 1; this.stats.young++; }
  }
  /** Its plain shot: a ball of fire at what its player points at, or at where its prey stands now. */
  ball(e: Enemy, u?: Unit | null) {
    const g = this.g, m = g.map, a = u ? Math.atan2(u.y - e.y, u.x - e.x) : e.ang, f = Math.min(this.px(HUNT.ballM), u ? dist(u, e) : this.px(Math.max(4, e.manual?.far ?? 40))); let to: Vec = { x: e.x + Math.cos(a) * f, y: e.y + Math.sin(a) * f };
    if (e.manual) { let bd = this.px(HUNT.snapM); for (const o of [...g.prey.filter((q) => q.alive && q.dropT <= 0), ...g.towers.filter((t) => t.alive && !t.disabled)]) { const d = dist(o, to); if (d < bd) { bd = d; to = o; } } }
    const x = e.x + Math.cos(a) * this.px(5), y = e.y + Math.sin(a) * this.px(5), z = e.ov.alt ?? standH(m, e.x, e.y) + 6, t = Math.max(0.25, Math.hypot(to.x - x, to.y - y) * this.ov.S / HUNT.ballV), h = standH(m, to.x, to.y) + 0.4; this.stats.balls++;
    this.ov.powers.launch({ k: 'fire', x, y, z, vx: (to.x - x) / t, vy: (to.y - y) / t, vz: (h - z) / t + LOB.fire.g * t / 2, t: 7, e });
  }
  /** The hive's own, or an AI squadmate's (host): circles high up, throws fire, and every now and then does one of its three big things. */
  drive(e: Enemy, dt: number, k: number) {
    const g = this.g, H = HUNT, v = e.ov, P = this.ov.powers, u = this.ov.nearest(e), alt = v.alt!; if (!u) { P.fly(e, dt, 0, 0, 0, false, k); return; }
    const d = dist(u, e) * this.ov.S, to = Math.atan2(u.y - e.y, u.x - e.x), sees = () => this.ov.canSee(e, u, alt - standH(g.map, e.x, e.y), 1.3); e.pathLen = dist(u, e);
    if (!e.drg && (e.drgT -= dt) <= 0) {
      if ((v.abil3Cd ?? 0) <= 0 && d < H.diveM - 4) this.ov.monsterAbility(g, e, 3); else if (v.abilCd <= 0 && d < H.len - 2 && d > 5 && sees()) this.ov.monsterAbility(g, e, 1); else if ((v.abil2Cd ?? 0) <= 0 && d < H.roarM) this.ov.monsterAbility(g, e, 2); else e.drgT = 0.3;
      if (e.drg) return;
    }
    if (v.biteCd <= 0 && d < 46 && d > 6 && Math.abs(wrap(to - e.ang)) < 1.3 && sees()) { v.biteCd = H.ballEvery * (0.8 + Math.random() * 0.4); v.bites++; actHit(e, g.time); this.ball(e, u); }
    const R = H.ringM, off = clamp((d - R) / 8, -1, 1), a = to + v.side * (Math.PI / 2) * (1 - Math.abs(off)) + (off < 0 ? Math.PI : 0), goal = Math.max(standH(g.map, u.x, u.y), this.floor(e.x, e.y)) + H.highM + Math.sin(g.time * 0.7 + e.uid) * 1.2;
    e.ang += clamp(wrap(a - e.ang), -1.7 * dt, 1.7 * dt); P.fly(e, dt, Math.cos(e.ang), Math.sin(e.ang), clamp((goal - alt) / 4, -0.8, 0.8), d > 30, k);
  }

  // ------------------------------------------------------------------ its young
  /** Every screen: a burst of fire goes on. */
  puff(e: Enemy, dt: number) {
    const p = e.puff, W = WYRMS[e.data.id]; if (!p) return; p.t += dt; if (W.lights && p.t > 0.35 && !p.lit) { p.lit = 1; this.g.drakes.light(e.x + Math.cos(p.a) * W.reach * 0.75, e.y + Math.sin(p.a) * W.reach * 0.75); }
    if (this.ov.host && (p.tk -= dt) <= 0) { p.tk = DRAKE.tick; const R = W.reach, ha = (e.ov.alt ?? 6) - standH(this.g.map, e.x, e.y); this.ov.powers.strike(W.dmg * HORDE.bite * Math.min(2.2, e.ov.biteK ?? 1), (o, b) => { const dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy); return L < R + b && (L < 20 || Math.abs(wrap(Math.atan2(dy, dx) - p.a)) < W.half + b / L) && this.ov.canSee(e, o, ha, 1.3); }, { x: e.x, y: e.y, k: 'shot', e }); }
    if (p.t >= W.burst) e.puff = null;
  }
  /** One step of flight (host): in from afar, round and round its prey, and a burst of fire whenever it faces it. */
  young(e: Enemy, dt: number) {
    const ov = this.ov, g = ov.g, m = g.map, S = ov.S, v = e.ov, W = WYRMS[e.data.id], u = ov.nearest(e), alt = (v.alt ??= this.floor(e.x, e.y) + W.airM), vel = (v.vel ??= [0, 0, 0]); e.progress = 0; e.pathLen = u ? dist(u, e) : 99999; if (!u) return;
    const d = dist(u, e) * S, reach = W.reach * S, to = Math.atan2(u.y - e.y, u.x - e.x), slow = (1 - e.slowAmt) * e.crippleK, mps = HUNT.youngMps[e.data.id] ?? 6;
    if (!e.puff && (v.abilCd <= 0) && d < reach * 0.9 && Math.abs(wrap(to - e.ang)) < 1 && e.stunT <= 0 && ov.canSee(e, u, alt - standH(m, e.x, e.y), 1.3)) { v.abilCd = W.every * (0.85 + Math.random() * 0.4); this.stats.puffs++; g.drakes.spit(e, to); g.netHook.onDrake?.(e); }
    // towards its prey until it has breathed, then past it and round again
    const turnIn = v.abilCd < 1.1 || d > reach * 1.5, R = reach * 0.75, off = clamp((d - R) / 5, -1, 1), a = e.puff ? to : turnIn && d > 5 ? to : to + v.side * (Math.PI / 2) * (1 - Math.abs(off)) + (off < 0 ? Math.PI : 0);
    e.ang += clamp(wrap(a - e.ang), -2.8 * dt, 2.8 * dt); const sp = mps * slow * (e.puff ? 0.4 : 1), wx = Math.cos(e.ang), wy = Math.sin(e.ang), ahead = this.px(1.8), need = Math.max(this.floor(e.x, e.y), this.floor(e.x + wx * ahead, e.y + wy * ahead)) + 1, goal = Math.max(need, standH(m, u.x, u.y) + W.airM - 1 + Math.sin(g.time * 1.1 + e.uid) * 0.6), blocked = alt < need - 0.8, k = 1 - Math.exp(-dt * 4);
    vel[0] += (wx * sp * (blocked ? 0 : 1) - vel[0]) * k; vel[1] += (wy * sp * (blocked ? 0 : 1) - vel[1]) * k; vel[2] += (clamp((goal - alt) * 2.2, -6, 7) - vel[2]) * k; v.alt = Math.max(this.floor(e.x, e.y) + 0.6, alt + vel[2] * dt);
    const nx = e.x + this.px(vel[0] * dt), ny = e.y + this.px(vel[1] * dt); if (!(blocked && v.alt < this.floor(nx, ny) + 0.5)) { e.x = clamp(nx, 12, m.width - 12); e.y = clamp(ny, 12, m.height - 12); }
    for (const o of ov.mobs) if (o !== e && o.alive && o.data.wyrm) { const dx = e.x - o.x, dy = e.y - o.y, l = Math.hypot(dx, dy), w = this.px(3.2); if (l > 0.01 && l < w) { e.x += (dx / l) * (w - l) * 0.06; e.y += (dy / l) * (w - l) * 0.06; } }
  }
  /** No more of them at once than the sky (and a phone) can take. */
  full(phone: boolean) { let n = 0; for (const e of this.ov.mobs) if (isYoung(e.data.id)) n++; return n >= (phone ? 4 : WASP.max); }
}
export type { Drake };
