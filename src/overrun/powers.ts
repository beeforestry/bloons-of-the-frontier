// t210: what a turned player's (or AI squadmate's) monster can do besides biting: the giants' stomping steps, the blimp's flight and
// ramming, the Beekeeper's smoke and bees, and the bosses' two abilities each. Distances in metres; the host decides every hit.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import type { Overrun } from './Overrun';
import { dist } from '../core/math';
import type { Vec } from '../core/types';
import { MELEE, type HurtBy } from '../systems/Melee';
import { VINE } from '../game/vines';
import { act, POWER } from '../game/acts';
import { ROLL } from '../game/roller';
import { standH } from '../data/terrain';
import { BOSS_ABIL, KING, FLY, LOB, THROW, THIRD, RISEN, SMOKE, STOMP, HORDE, WASP, ovMonster } from './data';

export type LobKind = 'bomb' | 'rock' | 'bee' | 'shell' | 'spit' | 'fire';
/** Something thrown or dropped by a monster: map px across, metres up. */
export interface Lob { id: number; k: LobKind; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; tgt?: Unit | Tower | null; /** t212: who called the shell in; t214: whose shield threw it back */ pid?: number; back?: boolean; /** t237: who spat it */ e?: Enemy }
type Flyer = Enemy['ov'];

/** t237: a big blow on its way. */
export interface Warn { e: Enemy; t: number; dur: number; /** 3 = its third attack */ n?: 3 }
export class Powers {
  warns: Warn[] = [];
  lobs: Lob[] = []; private nextId = 1; private landed = new Set<number>();
  private drops: { e: Enemy; n: number; t: number }[] = []; private rams = new WeakMap<object, number>(); private top = NaN;
  /** test hooks */
  stats = { stomps: 0, stompHits: 0, rams: 0, booms: 0, stings: 0 };
  constructor(private ov: Overrun) {}
  private get g(): Game { return this.ov.g; }
  private px(m: number) { return this.ov.px(m); }
  /** Hurt every survivor and tower that `inside` says yes to (b = its body radius, px). Returns how many. */
  strike(dmg: number, inside: (o: Unit | Tower, b: number) => boolean, by?: HurtBy): number {
    const g = this.g; let n = 0; if (!this.ov.host) return 0;
    for (const u of [...g.prey]) if (u.alive && u.dropT <= 0 && inside(u, this.px(this.ov.unitBody(u)))) { this.hurt(u, dmg, by); n++; }
    for (const t of [...g.towers]) if (t.alive && !t.disabled && inside(t, g.towerRadius(t.data.id))) { t.takeDamage(g, by?.slay ? 1e6 : dmg); n++; }
    if (by?.e && by.e.turnedBy >= 0) for (const a of [...g.allies]) if (a.alive && a.hunt && inside(a as unknown as Unit, this.px(this.ov.bodyM(a)))) { this.ov.maul(by.e, a, by.slay ? 0.5 : 0.15); n++; } // t240: a monster on the survivors' side can be hit too
    return n;
  }
  private hurt(o: Unit | Tower, dmg: number, by?: HurtBy) { if (!this.ov.host) return; if (!(o instanceof Unit)) { o.takeDamage(this.g, by?.slay ? 1e6 : dmg); return; } if (o.takeDamage(this.g, dmg, by) > 0) { const p = this.ov.player(o.squad.owner); if (p) { p.hurtT = 0; this.ov.medals.hurt(p); } } }

  /** t237: boss `e` is gathering its big blow: show where (told to the others by the host, Sync 'pow' 3). */
  warn(e: Enemy, dur: number, n?: 3) { this.warns = this.warns.filter((w) => w.e !== e); this.warns.push({ e, t: dur, dur, n }); act(e, POWER[e.data.id + (n ?? 1)], this.g.time, dur); } // (heard through audio/scout.ts, like every attack)
  /** Where that blow lands: a circle, or (len) a strip from x, y along ang, r to each side. */
  zone(w: Warn): { x: number; y: number; r: number; ang: number; len: number } {
    const e = w.e, A = BOSS_ABIL, id = e.data.id, worms = id === 'boss_worms', at = id === 'bile_titan' ? this.px(A.acidAheadM) : 0;
    if (w.n === 3) {
      const T = THIRD, c = id === 'bile_titan' || worms ? this.spot(e, T.reachM) : e;
      return { x: c.x, y: c.y, ang: e.ang, len: id === 'boss_dreadnought' ? this.px(T.splitM) : 0, r: this.px(worms ? KING.eruptM : id === 'bile_titan' ? T.rainM : id === 'boss_dreadnought' ? T.splitR : id === 'boss_leviathan' ? 18 : id === 'boss_zeppelin' ? T.spreadM : A.smashM) };
    }
    return { x: e.x + Math.cos(e.ang) * at, y: e.y + Math.sin(e.ang) * at, ang: e.ang, len: worms ? this.px(KING.lashM) : id === 'boss_scarab' ? this.px(A.laserM) : 0, r: this.px(worms ? KING.lashR : id === 'bile_titan' ? A.acidM : id === 'boss_scarab' ? A.laserWideM : id === 'boss_leviathan' ? A.bigSmashM : A.smashM) };
  }
  /** Where a boss aims something far off: under a player's crosshair, or at an AI boss's prey. */
  private spot(e: Enemy, maxM: number): Vec {
    const o = e.manual ? null : this.ov.nearest(e), d = Math.min(this.px(maxM), o ? dist(o, e) : this.px(e.manual?.far ?? 20)), a = o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang; return { x: e.x + Math.cos(a) * d, y: e.y + Math.sin(a) * d };
  }
  private later: { e: Enemy; t: number; f: () => void }[] = [];
  /** t237: the third attack of a boss: a moment's warning, then a whole string of blows. */
  private third(e: Enemy) {
    const g = this.g, T = THIRD, A = BOSS_ABIL, id = e.data.id, host = this.ov.host, px = (m: number) => this.px(m), tell = e.turnedBy >= 0 ? T.tellMe : T.tell, by: HurtBy = { x: e.x, y: e.y, k: 'blast', e };
    const go = (s: number, f: () => void) => this.later.push({ e, t: tell + s, f });
    if (id !== 'boss_scarab' && id !== 'boss_weaver') this.warn(e, tell, 3); else { act(e, POWER[id + 3], g.time, tell); g.fx({ kind: 'ring', x: e.x, y: e.y, r: px(4), color: '#ff7a5a', dur: tell }); }
    if (id === 'bile_titan') go(0, () => { const c = this.spot(e, T.reachM); g.fx({ kind: 'dust', x: c.x, y: c.y, r: px(T.rainM), color: '#8fe03a', dur: 1.2 });
      if (host) for (let i = 0; i < T.rain; i++) { const a = i * 2.4, q = px(T.rainM * Math.sqrt((i + 0.5) / T.rain)), x = c.x + Math.cos(a) * q, y = c.y + Math.sin(a) * q; this.lobs.push({ id: this.nextId++, k: 'spit', x, y, z: standH(g.map, x, y) + 12 + i * 0.9, vx: 0, vy: 0, vz: -7, t: 6, e }); } });
    else if (id === 'boss_scarab') for (let i = 0; i < T.sweep; i++) go(i * 0.13, () => this.beam(e, e.ang + T.arc * ((i / (T.sweep - 1)) * 2 - 1), A.laserDmg * T.sweepK, false));
    else if (id === 'boss_dreadnought') { let a = 0, o = { x: 0, y: 0 }; for (let i = 0; i < T.split; i++) go(i * 0.1, () => { if (!i) { a = e.ang; o = { x: e.x, y: e.y }; } const d = px(3 + (T.splitM - 3) * i / (T.split - 1)), x = o.x + Math.cos(a) * d, y = o.y + Math.sin(a) * d; this.blow(x, y, T.splitR, A.smashDmg * T.splitK, { ...by, x: o.x, y: o.y }); }); }
    else if (id === 'boss_leviathan') for (let i = 0; i < T.rings; i++) go(i * 0.35, () => { if (!i) this.g.blocks.blast(e.x, e.y, px(9), A.smashDmg * T.splitK); const r1 = px(6 * (i + 1)), r0 = r1 - px(6); this.strike(A.smashDmg * T.splitK, (q, b) => { const d = dist(q, e); return d < r1 + b && d >= r0 && this.step1(q, e.x, e.y) < 5; }, by); g.shock(e.x, e.y, r1, 0.4); g.fx({ kind: 'ring', x: e.x, y: e.y, r: r1, color: '#ffcf7a', dur: 0.5 }); this.quake(e.x, e.y, 7, 40); });
    else if (id === 'boss_weaver') go(0, () => { if (host) for (let i = 0; i < T.webs; i++) g.webs.cast(e, e.ang + (i / T.webs) * 6.2832); });
    else if (id === 'boss_worms') { let c: Vec = e; for (let i = 0; i < KING.erupt; i++) go(i * 0.1, () => { if (!i) c = this.spot(e, T.reachM); const a = i * 2.4, q = px(KING.eruptM * 0.8 * Math.sqrt(i / KING.erupt)), x = c.x + Math.cos(a) * q, y = c.y + Math.sin(a) * q; this.blow(x, y, KING.eruptR, A.smashDmg * T.splitK, by); g.fx({ kind: 'splat', x, y, r: 26, color: '#8a0d13', dur: 0.6 }); }); }
    else if (id === 'boss_zeppelin') for (let i = 0; i < T.bombs; i++) go(i * 0.09, () => { if (host) this.bomb(e, T.spreadM); });
  }
  private blow(x: number, y: number, m: number, dmg: number, by: HurtBy) {
    const g = this.g, r = this.px(m); this.strike(dmg, (o, b) => Math.hypot(o.x - x, o.y - y) < r + b && this.step1(o, x, y) < 5, by); g.blocks.blast(x, y, r, dmg);
    g.fx({ kind: 'boom', x, y, r, dur: 0.45, look: 'earth' }); g.shock(x, y, r * 1.2, 0.3); this.quake(x, y, 6, 30);
  }
  /** The way out of a danger zone for someone standing in it (radians), or null. */
  wayOut(u: { x: number; y: number }, extraM: number): number | null {
    for (const w of this.warns) { if (!w.e.alive || w.dur - w.t < 0.3) continue; const z = this.zone(w), dx = u.x - z.x, dy = u.y - z.y, r = z.r + this.px(extraM);
      if (!z.len) { if (Math.hypot(dx, dy) < r) return Math.hypot(dx, dy) < 1 ? z.ang : Math.atan2(dy, dx); continue; }
      const along = dx * Math.cos(z.ang) + dy * Math.sin(z.ang), off = dy * Math.cos(z.ang) - dx * Math.sin(z.ang); if (along > 0 && along < z.len && Math.abs(off) < r) return z.ang + (off >= 0 ? 1 : -1) * Math.PI / 2; }
    for (const e of this.g.enemies) if (e.alive && e.roll && !e.ally && (e.roll.s === 'roll' || e.roll.s === 'wind' && e.roll.t > 0.45)) { // t269: out of an armadillo's way
      const r = e.roll, dx = u.x - e.x, dy = u.y - e.y, ca = Math.cos(r.a), sa = Math.sin(r.a), al = dx * ca + dy * sa, off = dy * ca - dx * sa; if (al > 0 && al < r.left && Math.abs(off) < this.g.rollers.width(e) + this.px(extraM)) return r.a + (off >= 0 ? 1 : -1) * Math.PI / 2; }
    for (const e of this.g.enemies) { if (!e.alive || e.chu?.s !== 'coil' || e.chu.t < 0.4) continue; const q = this.g.chupas.aim(e)!, dx = u.x - q.x, dy = u.y - q.y; if (Math.hypot(dx, dy) < q.r + this.px(extraM * 0.6)) return e.chu.a + (dy * Math.cos(e.chu.a) - dx * Math.sin(e.chu.a) >= 0 ? 1 : -1) * Math.PI / 2; } // t289: off the spot he will land on
    for (const e of this.g.enemies) { const q = e.alive && e.dig ? this.g.diggers.mark(e) : null; if (!q?.now || q.k < 0.3) continue; const dx = u.x - q.x, dy = u.y - q.y; if (Math.hypot(dx, dy) < q.r + this.px(extraM * 0.6)) return Math.atan2(dy, dx || 0.01); } // t300: off the cracks
    for (const q of this.g.drakes.marks()) { // t275: out of the dragon's fire, or from under it
      const dx = u.x - q.x, dy = u.y - q.y, r = q.r + this.px(extraM); if (q.len == null) { if (Math.hypot(dx, dy) < r) return Math.atan2(dy, dx || 0.01); continue; } const c = Math.cos(q.ang!), s = Math.sin(q.ang!), al = dx * c + dy * s, off = dy * c - dx * s; if (al > 0 && al < q.len && Math.abs(off) < r) return q.ang! + (off >= 0 ? 1 : -1) * Math.PI / 2; }
    for (const f of [...this.falls(), ...this.g.levi.marks()]) { const dx = u.x - f.x, dy = u.y - f.y; if (Math.hypot(dx, dy) < f.r + this.px(extraM)) return Math.atan2(dy, dx || 0.01); }
    return null;
  }
  /** Shake the view of whoever is near (x, y): full strength up close, nothing from `far` metres. */
  quake(x: number, y: number, k: number, far = 24) { const u = this.ov.me?.unit?.alive ? this.ov.me.unit : this.ov.me?.enemy, d = u ? Math.hypot(u.x - x, u.y - y) * this.ov.S : far; if (d < far) this.g.shake(k * (1 - d / far)); }
  /** Height difference (m) between something and a spot on the ground. */
  private step1(o: { x: number; y: number }, x: number, y: number) { return Math.abs(standH(this.g.map, o.x, o.y) - standH(this.g.map, x, y)); }

  // ------------------------------------------------------------------ abilities
  /** Ability `n` (1 or 2) of monster `e`, once its cooldown allowed it. The host decides what it does; on the others' screens (told by the
   *  host, Sync 'pow') it is only seen and heard. */
  use(e: Enemy, n: 1 | 2 | 3) {
    if (e.data.drake) return this.ov.dragons.use(e, n); // t275
    if (n === 3) { this.third(e); return true; }
    const g = this.g, host = this.ov.host, A = BOSS_ABIL, ca = Math.cos(e.ang), sa = Math.sin(e.ang), px = (m: number) => this.px(m), at = (m: number) => ({ x: e.x + ca * px(m), y: e.y + sa * px(m) });
    act(e, POWER[e.data.id + n], g.time);
    switch (e.data.id + n) {
      case 'brood1': // t237: one more of itself; the twins hunt but lay no eggs of their own
        if (host) { const at = this.ov.landNear({ x: e.x - ca * px(1.6), y: e.y - sa * px(1.6) }), t = this.ov.spawnMob('brood', at, 1); t.ov.mother = e.uid; t.ov.pay = 0.2; t.ang = e.ang; }
        g.fx({ kind: 'splat', x: e.x - ca * px(1.4), y: e.y - sa * px(1.4), r: 16, color: '#e8c35a', dur: 0.4 }); break;
      case 'brood2': this.hatch(e, 'scavenger', 3, 0.8); break;
      case 'armadillo1': { const o = e.manual ? null : this.ov.nearest(e); g.rollers.start(e, o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang, e.manual ? ROLL.windMe : ROLL.wind); break; } // t269
      case 'chupacabra1': if (host) { const o = e.manual ? null : this.ov.nearest(e); g.chupas.spring(e, o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang); } break; // t289 (guests are told by 'chu')
      case 'apiarist1': { const c = at(SMOKE.aheadM); g.smokeCloud(c.x, c.y, px(SMOKE.r), SMOKE.dur, SMOKE.last, SMOKE.slow, false, e); g.fx({ kind: 'dust', x: c.x, y: c.y, r: px(SMOKE.r * 0.6), color: '#e9c98a', dur: 0.8 }); break; }
      case 'apiarist2':
        if (host) for (let i = 0; i < LOB.bee.n; i++) { const a = e.ang + (i - (LOB.bee.n - 1) / 2) * 0.28; this.lobs.push({ id: this.nextId++, k: 'bee', x: e.x, y: e.y, z: standH(g.map, e.x, e.y) + 1.7, vx: Math.cos(a) * px(5), vy: Math.sin(a) * px(5), vz: 1.2, t: LOB.bee.life, tgt: null, e }); }
        break;
      case 'bramble1': { // t244: a barrier where it points, or between itself and its prey
        const o = e.manual ? null : this.ov.nearest(e), a = o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang, m = e.manual ? Math.min(VINE.reachM, Math.max(VINE.aheadM, e.manual.far ?? 8)) : Math.min(VINE.reachM, Math.max(VINE.aheadM, (o ? dist(o, e) * this.ov.S : 12) * 0.6));
        const c = { x: e.x + Math.cos(a) * px(m), y: e.y + Math.sin(a) * px(m) }; e.castT = 0.55; act(e, 'wall', g.time, 0, c); if (host && !g.vines.raise(e, c.x, c.y, a, e.turnedBy >= 0 ? 2 : 1) && e.manual) g.fx({ kind: 'text', x: e.x, y: e.y - 40, text: 'No room for a barrier there', color: '#ffd98a', dur: 1 }); break;
      }
      case 'bramble2': { const o = e.manual ? null : this.ov.nearest(e); e.castT = 0.55; if (host) g.vines.road(e.x, e.y, o ? Math.atan2(o.y - e.y, o.x - e.x) : e.ang, e); break; }
      case 'bile_titan1': {
        const c = at(A.acidAheadM), r = px(A.acidM); this.strike(A.acidDmg, (o, b) => Math.hypot(o.x - c.x, o.y - c.y) < r + b, { x: e.x, y: e.y, k: 'blast', e, slay: true });
        g.fx({ kind: 'ring', x: c.x, y: c.y, r, color: '#b6ff4a', dur: 0.6 }); g.fx({ kind: 'dust', x: c.x, y: c.y, r, color: '#8fe03a', dur: 0.8, look: 'acid' }); break;
      }
      case 'boss_worms1': { // t243: the three giants whip down ahead of it
        const L = px(KING.lashM), w = px(KING.lashR), at0 = { x: e.x, y: e.y }; this.strike(A.smashDmg, (o, b) => { const dx = o.x - at0.x, dy = o.y - at0.y, al = dx * ca + dy * sa; return al > -b && al < L + b && Math.abs(dy * ca - dx * sa) < w + b && this.step1(o, e.x, e.y) < 5; }, { x: e.x, y: e.y, k: 'blast', e, slay: true });
        for (const m of [5, 8.5, 12]) { const c = at(m); g.blocks.blast(c.x, c.y, px(3), A.smashDmg); g.fx({ kind: 'dust', x: c.x, y: c.y, r: px(2.4), color: '#a89478', dur: 0.6, look: 'earth' }); g.fx({ kind: 'splat', x: c.x, y: c.y, r: 20, color: '#8a0d13', dur: 0.4 }); } g.shock(at(8).x, at(8).y, px(5), 0.3); this.quake(e.x, e.y, 7, 34); break;
      }
      case 'boss_worms2': this.ov.shed(e, KING.shed); g.fx({ kind: 'splat', x: e.x, y: e.y, r: 34, color: '#8a0d13', dur: 0.5 }); break;
      case 'bile_titan2': this.hatch(e, 'scavenger', 4, 2.6); break;
      case 'boss_scarab1': this.beam(e, e.ang, A.laserDmg, true); break;
      case 'boss_scarab2': this.hatch(e, 'hunter', 2, 3); break;
      case 'boss_leviathan2': this.hatch(e, 'charger', 2, 5); break;
      case 'boss_leviathan1': case 'boss_dreadnought1': {
        const r = px(e.data.id === 'boss_leviathan' ? A.bigSmashM : A.smashM); this.strike(A.smashDmg, (o, b) => dist(o, e) < r + b && this.step1(o, e.x, e.y) < 4, { x: e.x, y: e.y, k: 'blast', e, slay: true });
        g.blocks.blast(e.x, e.y, r, A.smashDmg); g.fx({ kind: 'boom', x: e.x, y: e.y, r, dur: 0.5, look: 'earth' }); g.shock(e.x, e.y, r * 1.2, 0.4); this.quake(e.x, e.y, 9, 40); break;
      }
      case 'boss_dreadnought2': this.throws = this.throws.filter((q) => q.e !== e); this.throws.push({ e, t: 0, gone: false }); break;
      case 'boss_weaver1': if (host) { let a = e.ang; if (!e.manual) { const o = this.ov.nearest(e); if (o) a = Math.atan2(o.y - e.y, o.x - e.x) + (Math.random() - 0.5) * 0.05; } g.webs.cast(e, a); } break; // t217
      case 'boss_weaver2': g.fx({ kind: 'dust', x: e.x, y: e.y, r: px(1.6), color: '#8d8a94', dur: 0.4 }); break; // the dash itself is in Overrun.monsterAbility
      case 'boss_zeppelin1': if (host) this.drops.push({ e, n: FLY.carpet, t: 0 }); break;
      case 'boss_zeppelin2': this.hatch(e, 'scavenger', 4, 1.6); break;
      default: return false;
    }
    return true;
  }
  /** t237: the giant scoops up a boulder; it leaves the hand THROW.at seconds later (src/fps/giant.ts moves the arm). */
  throws: { e: Enemy; t: number; gone: boolean }[] = [];
  /** seconds into its throw, -1 = not throwing */
  throwing(e: Enemy) { return this.throws.find((q) => q.e === e)?.t ?? -1; }
  /** To the spot a player points at (drawn to an enemy close by it), or where an AI giant's prey will be. */
  private hurl(e: Enemy) {
    const g = this.g, k = Math.max(1, e.data.radius * 0.045), ca = Math.cos(e.ang), sa = Math.sin(e.ang), S = this.ov.S, x = e.x + this.px(ca * 1.2 * k - sa * k), y = e.y + this.px(sa * 1.2 * k + ca * k), z = standH(g.map, e.x, e.y) + 3 * k; let to: Vec;
    if (e.manual) {
      const f = this.px(Math.max(6, Math.min(THROW.reachM, e.manual.far ?? 45))); to = { x: e.x + ca * f, y: e.y + sa * f }; let bd = this.px(THROW.snapM);
      for (const o of [...g.prey.filter((u) => u.alive && u.dropT <= 0), ...g.towers.filter((t) => t.alive && !t.disabled)]) { const d = dist(o, to); if (d < bd) { bd = d; to = o; } }
    } else to = this.ov.nearest(e) ?? { x: e.x + ca * this.px(30), y: e.y + sa * this.px(30) };
    const d = Math.min(THROW.reachM, Math.hypot(to.x - x, to.y - y) * S), t = THROW.base + d / THROW.v, h = standH(g.map, to.x, to.y) + 0.25;
    this.lobs.push({ id: this.nextId++, k: 'rock', x, y, z, vx: (to.x - x) / t, vy: (to.y - y) / t, vz: (h - z) / t + LOB.rock.g * t / 2, t: 9, e });
  }
  private marks = new Map<number, { x: number; y: number; dur: number }>();
  /** t237: where the boulders in the air will come down, for everyone to see. */
  falls(): { x: number; y: number; r: number; k: number }[] {
    const out: { x: number; y: number; r: number; k: number }[] = [], m = this.g.map, G = LOB.rock.g, live = new Set<number>();
    for (const l of this.lobs) {
      if (l.k !== 'rock' || l.back) continue; live.add(l.id); let q = this.marks.get(l.id), left = 0;
      if (!q) { let x = l.x, y = l.y, z = l.z, v = l.vz, t = 0; const h = 1 / 60; do { t += h; x += l.vx * h; y += l.vy * h; z += v * h - G * h * h / 2; v -= G * h; } while (t < 9 && z > standH(m, x, y) + 0.25); this.marks.set(l.id, q = { x, y, dur: t }); }
      const sp = Math.hypot(l.vx, l.vy); left = sp > 1 ? Math.hypot(q.x - l.x, q.y - l.y) / sp : 0; out.push({ x: q.x, y: q.y, r: this.px(LOB.rock.r), k: 1 - Math.min(1, left / Math.max(0.1, q.dur)) });
    }
    for (const id of this.marks.keys()) if (!live.has(id)) this.marks.delete(id);
    return out;
  }
  /** It changed sides: what it had begun is off. */
  release(e: Enemy) { if (e.data.drake || e.data.wyrm) this.ov.dragons.release(e); this.warns = this.warns.filter((q) => q.e !== e); this.later = this.later.filter((q) => q.e !== e); this.throws = this.throws.filter((q) => q.e !== e); this.drops = this.drops.filter((q) => q.e !== e); }
  /** The walker's laser along `a`: a wall stops it, a raised shield sends it back. */
  private beam(e: Enemy, a: number, dmg: number, slay: boolean) {
    const g = this.g, host = this.ov.host, A = BOSS_ABIL, ca = Math.cos(a), sa = Math.sin(a), px = (m: number) => this.px(m);
    const w = px(A.laserWideM); let L = px(A.laserM), draw = Infinity;
    for (let d = px(2); d < L; d += px(1)) if (!this.ov.canSee(e, { x: e.x + ca * d, y: e.y + sa * d }, 2.2, 1)) { L = d; draw = d - px(1.5); break; } // a wall stops it (drawn to its face, not onto its top)
    for (const u of g.prey) { // t214: a raised shield in the beam sends it back into the walker
      const dx = u.x - e.x, dy = u.y - e.y, along = dx * ca + dy * sa; if (!host || !u.alive || along <= 0 || along > L || Math.abs(dy * ca - dx * sa) > w + px(0.5) || !g.melee.deflect(u, e.x, e.y, dmg)) continue;
      L = along - px(0.6); e.takeDamage(g, MELEE.back, 'energy', { x: u.x, y: u.y }, { src: u, ap: true }); g.fx({ kind: 'beam', x: u.x, y: u.y, x2: e.x, y2: e.y, color: '#9fd8ff', width: 5, dur: 0.35 }); break;
    }
    this.strike(dmg, (o, b) => { const dx = o.x - e.x, dy = o.y - e.y, along = dx * ca + dy * sa; return along > 0 && along < L + b && Math.abs(dy * ca - dx * sa) < w + b; }, { x: e.x, y: e.y, k: 'blast', e, slay });
    if (draw < Infinity) g.blocks.blast(e.x + ca * L, e.y + sa * L, px(3), dmg); // it burns into the wall that stops it
    g.fx({ kind: 'beam', x: e.x, y: e.y, x2: e.x + ca * Math.min(L, draw), y2: e.y + sa * Math.min(L, draw), color: '#ff5a3a', width: 6, dur: 0.35 });
  }
  private hatch(e: Enemy, id: string, n: number, m: number) {
    let k = 0; if (e.manual) for (const o of this.ov.mobs) if (o.alive && o.ov.mother === e.uid && o.data.id === id) k++; // a player may call them every second: only so many at a time
    const most = e.turnedBy >= 0 ? HORDE.max + RISEN.brood : 44, was = k; // t240: a full island doesn't silence a player
    if (this.ov.host) for (let i = 0; i < n && this.ov.mobs.size < most && k < RISEN.brood; i++, k++) { const a = (i / n) * 6.283 + 0.4; this.ov.spawnMob(id, this.ov.landNear({ x: e.x + Math.cos(a) * this.px(m), y: e.y + Math.sin(a) * this.px(m) }), 1, 1, e.turnedBy >= 0 ? 0.2 : 1).ov.mother = e.uid; }
    if (this.ov.host && k === was && e.manual) this.g.fx({ kind: 'text', x: e.x, y: e.y - 40, text: 'Your brood is full', color: '#ffd98a', dur: 1 });
    this.g.fx({ kind: 'ring', x: e.x, y: e.y, r: this.px(m), color: '#e8c35a', dur: 0.4 });
  }
  /** The blimp's own weapon (click): one bomb straight down, carrying some of its speed. */
  /** t240: where a bomb let go right now would land. */
  bombAt(e: Enemy) { const v = e.ov.vel ?? [0, 0, 0], h = Math.max(0.1, (e.ov.alt ?? 6) - 1.6 - standH(this.g.map, e.x, e.y)), v0 = Math.max(0, -v[2]), t = (Math.sqrt(v0 * v0 + 2 * LOB.bomb.g * h) - v0) / LOB.bomb.g; return { x: e.x + this.px(v[0]) * 0.8 * t, y: e.y + this.px(v[1]) * 0.8 * t, r: this.px(LOB.bomb.r) }; }
  bomb(e: Enemy, spread = 0) {
    const v = e.ov.vel ?? [0, 0, 0], h = Math.max(1, (e.ov.alt ?? 6) - standH(this.g.map, e.x, e.y)), T = Math.max(1, Math.sqrt((2 * h) / LOB.bomb.g)), s = () => this.px((Math.random() * 2 - 1) * spread / T); // t237: as wide on the ground from any height
    this.lobs.push({ id: this.nextId++, k: 'bomb', x: e.x, y: e.y, z: (e.ov.alt ?? standH(this.g.map, e.x, e.y) + 6) - 1.6, vx: this.px(v[0]) * 0.8 + s(), vy: this.px(v[1]) * 0.8 + s(), vz: Math.min(0, v[2]), t: 9, e });
  }

  /** t275 */ launch(l: Omit<Lob, 'id'>) { this.lobs.push({ id: this.nextId++, ...l }); }

  /** t237: a wasp's gob of acid, thrown at where `u` stands (so moving dodges it). */
  spit(e: Enemy, u: Unit) {
    const m = this.g.map, z = (e.ov.alt ?? standH(m, e.x, e.y) + 4) - 0.2, d = Math.max(1, dist(e, u) * this.ov.S), t = d / WASP.spitV, a = Math.atan2(u.y - e.y, u.x - e.x), v = this.px(WASP.spitV);
    this.lobs.push({ id: this.nextId++, k: 'spit', x: e.x, y: e.y, z, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: (standH(m, u.x, u.y) + 0.4 - z) / t + LOB.spit.g * t / 2, t: 6, e }); this.g.noise('h_spit', e.x, e.y, { lift: 5 });
  }
  /** t236: a charmed monster throws bees, a boulder or bombs at the hive: they fly like ones a shield sent back. */
  send(k: 'bee' | 'rock' | 'bomb', e: Enemy, to: { x: number; y: number }, i: number) {
    const m = this.g.map, d = Math.max(1, dist(e, to)), a = Math.atan2(to.y - e.y, to.x - e.x), z = (e.ov.alt ?? standH(m, e.x, e.y) + (k === 'rock' ? 4.2 : 1.7)), base = { id: this.nextId++, k, back: true, pid: -1, tgt: null };
    if (k === 'bee') { const b = a + (i - (LOB.bee.n - 1) / 2) * 0.28; this.lobs.push({ ...base, x: e.x, y: e.y, z, vx: Math.cos(b) * this.px(5), vy: Math.sin(b) * this.px(5), vz: 1.2, t: LOB.bee.life }); return; }
    const spread = k === 'bomb' ? 4 : 0, tx = to.x + this.px((Math.random() * 2 - 1) * spread), ty = to.y + this.px((Math.random() * 2 - 1) * spread), t = Math.max(0.8, (d * this.ov.S) / 18) + i * 0.18, G = LOB[k].g;
    this.lobs.push({ ...base, x: e.x, y: e.y, z, vx: (tx - e.x) / t, vy: (ty - e.y) / t, vz: (standH(m, tx, ty) - z) / t + G * t / 2, t: 9 });
  }
  /** t212: a mortar shell of a survivor's barrage, falling from `z` (it hurts monsters, not people). */
  shell(x: number, y: number, z: number, pid: number) { this.lobs.push({ id: this.nextId++, k: 'shell', x, y, z, vx: 0, vy: 0, vz: -34, t: 9, pid }); }

  // ------------------------------------------------------------------ the giants' steps
  /** `m` metres walked: every stride puts a foot down, and whoever is under it gets hurt. */
  stomp(e: Enemy, m: number, run: boolean) {
    const st = STOMP[e.data.id]; if (!st || m <= 0) return;
    const ov = e.ov, g = this.g; ov.stride = (ov.stride ?? 0) + m; if (ov.stride < STOMP.strideM) return;
    ov.stride = 0; ov.foot = -(ov.foot ?? 1); this.stats.stomps++;
    const r = this.px(this.ov.bodyM(e) + STOMP.reachM), side = this.px(this.ov.bodyM(e) * 0.4) * ov.foot, x = e.x - Math.sin(e.ang) * side, y = e.y + Math.cos(e.ang) * side;
    g.fx({ kind: 'dust', x, y, r: r * (run ? 0.8 : 0.55), color: '#b59c7a', dur: 0.5, look: 'step' }); if (run) g.shock(x, y, r * 1.1, 0.3);
    const me = this.ov.me, mine = me?.enemy === e, near = mine ? 0 : me?.unit ? dist(me.unit, e) * this.ov.S : 99;
    if (near < 22) { g.shake((run ? 5 : 2.5) * (1 - near / 24)); } g.noise('heavystep', x, y, { lift: 0.2, k: run ? 1.7 : 1.2, rate: 0.85 });
    if (this.ov.host) this.stats.stompHits += this.strike(run ? st.run : st.walk, (o, b) => Math.hypot(o.x - x, o.y - y) < r + b && this.step1(o, x, y) < 2.5, { x: e.x, y: e.y, k: 'blast', e }); // not through the wall they stand on
  }

  // ------------------------------------------------------------------ the blimp
  /** Ground (or roof of a building) under a map point, metres. */
  private floor(x: number, y: number) { return standH(this.g.map, x, y) + (this.g.blocks.depth(x, y) > 0.35 ? FLY.roofM : 0); }
  /** Highest it can float: a fair way over the highest point of the map. */
  private ceil() {
    if (Number.isNaN(this.top)) { const m = this.g.map; let h = -Infinity; for (let y = 0; y < m.height; y += 40) for (let x = 0; x < m.width; x += 40) h = Math.max(h, standH(m, x, y)); this.top = h + FLY.ceilM; }
    return this.top;
  }
  /** One step of flight. (wx, wy, wz) = where it wants to go (world axes, -1..1), `k` scales its speed. */
  fly(e: Enemy, dt: number, wx: number, wy: number, wz: number, run: boolean, k = 1) {
    const g = this.g, m = g.map, ov: Flyer = e.ov, c = ovMonster(e.data.id), max = (run ? c.run : c.mps) * (1 - e.slowAmt) * k;
    const L = Math.max(1, Math.hypot(wx, wy, wz)), v = (ov.vel ??= [0, 0, 0]), f = 1 - Math.exp(-dt * FLY.drag); ov.alt ??= this.floor(e.x, e.y) + 8;
    v[0] += ((wx / L) * max - v[0]) * f; v[1] += ((wy / L) * max - v[1]) * f; v[2] += ((wz / L) * max * 0.8 - v[2]) * f;
    let nx = e.x + this.px(v[0] * dt), ny = e.y + this.px(v[1] * dt), alt = ov.alt + v[2] * dt;
    if (nx < 12 || nx > m.width - 12) { nx = e.x; v[0] *= -0.3; } if (ny < 12 || ny > m.height - 12) { ny = e.y; v[1] *= -0.3; }
    const need = this.floor(nx, ny) + (e.data.drake ? 4.2 : FLY.clearM);
    if (alt < need) {
      if (need - alt > 1.5) { nx = e.x; ny = e.y; v[0] *= 0.6; v[1] *= 0.6; } // a wall face: it can't go through, it rises over it
      alt = Math.max(this.floor(nx, ny) + Math.min(FLY.clearM, 1), Math.min(need, alt + FLY.riseM * dt)); if (v[2] < 0) v[2] = 0;
    }
    e.x = nx; e.y = ny; ov.alt = Math.min(alt, this.ceil()); if (ov.alt >= this.ceil() && v[2] > 0) v[2] = 0;
    e.progress = 0; this.ram(e, v); // a guest's own blimp bounces off on its screen too; only the host's copy hurts
  }
  /** Whoever its hull runs into gets hurt, the faster the harder; it bounces off. */
  private ram(e: Enemy, v: [number, number, number]) {
    const g = this.g, sp = Math.hypot(v[0], v[1], v[2]); if (sp < FLY.ramMin) return;
    const R = this.ov.bodyM(e), nx = e.x + Math.cos(e.ang) * this.px(R * 0.6), ny = e.y + Math.sin(e.ang) * this.px(R * 0.6), z = e.ov.alt!; let hit = 0;
    const touch = (o: Unit | Tower, body: number, h: number) => {
      const d = Math.min(Math.hypot(o.x - e.x, o.y - e.y), Math.hypot(o.x - nx, o.y - ny)) * this.ov.S, top = standH(g.map, o.x, o.y) + h;
      if (d > R * 0.8 + body || z - R * 0.75 > top || z + R < top - h) return;
      if (g.time - (this.rams.get(o) ?? -9) < FLY.ramEvery) return;
      this.rams.set(o, g.time); this.hurt(o, FLY.ramDmg + FLY.ramPerMps * sp, { x: e.x, y: e.y, k: 'blast', e, slay: sp >= ovMonster(e.data.id).run * FLY.slayK }); hit++;
      g.fx({ kind: 'splat', x: o.x, y: o.y, r: 14, color: '#c0392b', dur: 0.3 });
      if (this.ov.host && o instanceof Unit && o.alive) for (let i = 0; i < 5; i++) { const x = o.x + this.px(v[0] / sp * 0.4), y = o.y + this.px(v[1] / sp * 0.4); if (!g.walkable(x, y, o.x, o.y) || (g.footRule && o.manual && g.footRule(o, o.x, o.y, x, y))) break; o.x = x; o.y = y; } // shoved along
    };
    for (const u of [...g.prey]) if (u.alive && u.dropT <= 0) touch(u, this.ov.unitBody(u), u.data.vehicle ? 2.4 : 1.9);
    for (const t of [...g.towers]) if (t.alive && !t.disabled) touch(t, g.towerRadius(t.data.id) * this.ov.S, 3.4);
    if (!hit) return; act(e, 'ram', g.time);
    this.stats.rams += hit; v[0] *= -0.35; v[1] *= -0.35; v[2] = Math.max(1.5, v[2] * -0.4);
    this.quake(e.x, e.y, 7); g.shock(e.x, e.y, this.px(R * 1.3), 0.35);
  }
  /** An AI squadmate's blimp: cruises over the walls to the nearest survivor, dives to ram, climbs away and comes round again. */
  drive(e: Enemy, dt: number, k: number) {
    const g = this.g, ov = e.ov; let u: Unit | null = null, bd = Infinity;
    for (const q of g.prey) if (q.alive && q.dropT <= 0) { const d = dist(q, e); if (d < bd) { bd = d; u = q; } }
    if (!u) { this.fly(e, dt, 0, 0, 0, false, k); return; }
    const d = bd * this.ov.S, want = Math.atan2(u.y - e.y, u.x - e.x), since = g.time - (this.rams.get(u) ?? -9), away = since < FLY.awayS, alt = ov.alt ?? 0, uh = standH(g.map, u.x, u.y);
    let da = want - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); e.ang += Math.max(-1.6 * dt, Math.min(1.6 * dt, da));
    const goal = away || d > 16 ? Math.max(uh, this.floor(e.x, e.y)) + 9 : uh + 1.8, a = e.ang;
    this.fly(e, dt, Math.cos(a), Math.sin(a), Math.max(-1, Math.min(1, (goal - alt) / 3)), d > 22 || (!away && Math.abs(da) < 0.3), k);
    e.pathLen = bd;
    if (d < 3.5 && ov.biteCd <= 0) { ov.biteCd = ovMonster(e.data.id).every; ov.bites++; this.bomb(e); }
  }

  // ------------------------------------------------------------------ per step
  step(dt: number) {
    const g = this.g, host = this.ov.host; for (const w of this.warns) w.t -= dt; this.warns = this.warns.filter((w) => w.t > -0.1 && w.e.alive);
    if (!host) for (const l of [this.warns, this.later, this.throws, this.drops]) for (const q of l) if (q.e.ally) { this.release(q.e); break; }
    for (const q of this.later) if ((q.t -= dt) <= 0 && q.e.alive) q.f(); this.later = this.later.filter((q) => q.t > 0 && q.e.alive);
    for (const q of this.throws) { q.t += dt; if (!q.gone && q.t >= THROW.at && q.e.alive) { q.gone = true; if (host) this.hurl(q.e); } }
    if (this.throws.length) this.throws = this.throws.filter((q) => q.t < THROW.dur && q.e.alive);
    for (const d of this.drops) if ((d.t -= dt) <= 0) { d.t = FLY.carpetGap; d.n--; if (d.e.alive && host) this.bomb(d.e, 5); }
    this.drops = this.drops.filter((d) => d.n > 0 && d.e.alive);
    for (const l of this.lobs) {
      l.t -= dt; if (host && !l.back && l.k !== 'shell') this.parry(l);
      if (l.k === 'bee') { this.bee(l, dt, host); continue; }
      const P = LOB[l.k as Exclude<LobKind, 'bee'>]; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt - P.g * dt * dt / 2; l.vz -= P.g * dt; // the true curve at any frame rate, so it lands where falls() says
      if (l.z > standH(g.map, l.x, l.y) + 0.25 && l.t > 0) continue;
      l.t = 0; this.land(l);
    }
    this.lobs = this.lobs.filter((l) => l.t > 0); if (this.lobs.length > 60) this.lobs.splice(0, this.lobs.length - 60);
  }
  /** A bomb or boulder comes down. */
  private land(l: Lob) {
    const g = this.g, P = LOB[l.k as Exclude<LobKind, 'bee'>], r = this.px(P.r); if (!this.ov.host) { if (this.landed.has(l.id)) return; this.landed.add(l.id); }
    if (l.k !== 'spit') g.blocks.blast(l.x, l.y, r, P.dmg);
    if (l.k === 'shell') { this.ov.medals.land(l.x, l.y, l.pid ?? -1); g.fx({ kind: 'boom', x: l.x, y: l.y, r, dur: 0.6 }); g.shock(l.x, l.y, r * 1.4, 0.4); g.sfx('explosion', l.x, l.y); this.quake(l.x, l.y, 7, 34); return; }
    if (l.k === 'spit') { // hurts at face value, like any ordinary bug's bite
      if (l.back) this.pay(l.x, l.y, r, 200, l.pid!); else this.strike(P.dmg * HORDE.bite * Math.min(2.2, l.e?.ov.biteK ?? 1), (o, b) => Math.hypot(o.x - l.x, o.y - l.y) < r + b && this.step1(o, l.x, l.y) < 3, { x: l.x - l.vx * 0.3, y: l.y - l.vy * 0.3, k: 'shot', e: l.e });
      g.fx({ kind: 'acid', x: l.x, y: l.y, r, dur: 0.5 }); g.noise('h_splash', l.x, l.y, { lift: 0.3 }); return;
    }
    if (l.k === 'fire' && !l.back) g.drakes.light(l.x, l.y);
    this.stats.booms++; if (l.back) this.pay(l.x, l.y, this.px(MELEE.backR), MELEE.back, l.pid!); else {
      const by: HurtBy = { x: l.x - l.vx * 0.3, y: l.y - l.vy * 0.3, k: 'blast', e: l.e }, under = l.k === 'rock' ? this.px(1.2) : -99, d = (o: Unit | Tower) => Math.hypot(o.x - l.x, o.y - l.y), near = (o: Unit | Tower) => this.step1(o, l.x, l.y) < 5;
      if (l.k === 'rock') this.strike(P.dmg, (o, b) => d(o) < under + b && near(o), { ...by, slay: true }); // t237: under the boulder itself
      this.strike(P.dmg, (o, b) => d(o) < r + b && d(o) >= under + b && near(o), by);
    }
      g.fx({ kind: l.k === 'rock' ? 'dust' : 'boom', x: l.x, y: l.y, r, dur: 0.5, ...(l.k === 'rock' ? { color: '#a89478', look: 'earth' as const } : {}) }); if (l.k === 'rock') g.shock(l.x, l.y, r * 1.2, 0.35);
      if (l.k === 'rock') g.noise('h_smash', l.x, l.y, { lift: 0.5 }); else g.sfx('explosion', l.x, l.y); this.quake(l.x, l.y, l.k === 'rock' ? 5 : 3, 18);
  }
  // ------------------------------------------------------------------ t214: thrown back
  /** A raised shield in the way of something thrown: off it flies, where its bearer looks. */
  private parry(l: Lob) {
    const g = this.g; for (const u of g.prey) {
      if (!u.mel || !u.alive || (u.x - l.x) ** 2 + (u.y - l.y) ** 2 > this.px(l.k === 'bee' ? 1.4 : 2) ** 2) continue;
      const h = l.z - standH(g.map, u.x, u.y); if (h > 3.4 || h < -0.5) continue;
      const v = Math.hypot(l.vx, l.vy) || 1, from = l.k === 'bomb' ? { x: u.x + Math.cos(u.manual?.aim ?? 0) * 9, y: u.y + Math.sin(u.manual?.aim ?? 0) * 9 } : { x: u.x - (l.vx / v) * 20, y: u.y - (l.vy / v) * 20 };
      if (!g.melee.deflect(u, from.x, from.y, l.k === 'bee' ? LOB.bee.dmg : LOB[l.k as Exclude<LobKind, 'bee'>].dmg)) continue;
      const a = u.manual?.aim ?? 0, s = this.px(l.k === 'bee' ? 13 : 20); l.back = true; l.pid = u.squad.owner; l.tgt = null; l.t = l.k === 'bee' ? 4 : 6;
      l.x = u.x + Math.cos(a) * this.px(0.9); l.y = u.y + Math.sin(a) * this.px(0.9); l.z = Math.max(l.z, standH(g.map, u.x, u.y) + 1.3); l.vx = Math.cos(a) * s; l.vy = Math.sin(a) * s; l.vz = l.k === 'bee' ? 0.5 : 4; return;
    }
  }
  /** What a thrown-back shot does to the hive around (x, y): the bearer's kills, and they mend the shield. */
  private pay(x: number, y: number, r: number, dmg: number, pid: number) {
    const g = this.g, u = this.ov.player(pid)?.unit; let n = 0;
    for (const e of [...g.enemies]) if (e.alive && !e.ally && Math.hypot(e.x - x, e.y - y) < r + this.px(this.ov.bodyM(e))) { e.takeDamage(g, dmg, 'explosive', { x, y }, { src: u ?? null, ap: true, antiAir: true, shieldBreak: 4 }); n++; if (!e.alive && u) g.melee.reward(u, e); }
    return n;
  }
  /** A bee homes in on the nearest survivor (or tower) in sight, stings once and is spent. */
  private bee(l: Lob, dt: number, host: boolean) {
    const g = this.g, B = LOB.bee;
    if (host && l.back) { // sent back: it goes for the hive now
      let o: Enemy | null = null, bd = this.px(B.seek); for (const e of g.enemies) if (e.alive && !e.ally) { const d = dist(e, l); if (d < bd) { bd = d; o = e; } }
      if (o) { const a = Math.atan2(o.y - l.y, o.x - l.x), k = 1 - Math.exp(-dt * 6); l.vx += (Math.cos(a) * this.px(B.v) - l.vx) * k; l.vy += (Math.sin(a) * this.px(B.v) - l.vy) * k; if (bd < this.px(this.ov.bodyM(o) + 0.6)) { l.t = 0; this.pay(l.x, l.y, this.px(0.7), 120, l.pid!); return; } }
    } else if (host) {
      if (!l.tgt?.alive) {
        l.tgt = null; let bd = this.px(B.seek);
        for (const u of g.prey) if (u.alive && u.dropT <= 0) { const d = dist(u, l); if (d < bd) { bd = d; l.tgt = u; } }
        if (!l.tgt) for (const t of g.towers) if (t.alive && !t.disabled) { const d = dist(t, l); if (d < bd * 0.6) { bd = d; l.tgt = t; } }
      }
      const o = l.tgt;
      if (o) {
        const dx = (o.x - l.x) * this.ov.S, dy = (o.y - l.y) * this.ov.S, dz = standH(g.map, o.x, o.y) + 1.3 - l.z, d = Math.hypot(dx, dy, dz) || 1, k = 1 - Math.exp(-dt * 5);
        l.vx += (this.px(dx / d * B.v) - l.vx) * k; l.vy += (this.px(dy / d * B.v) - l.vy) * k; l.vz += (dz / d * B.v - l.vz) * k;
        if (d < 0.9) { l.t = 0; this.stats.stings++; this.hurt(o, B.dmg, { x: l.x - l.vx * 0.2, y: l.y - l.vy * 0.2, k: 'shot', e: l.e }); g.fx({ kind: 'splat', x: o.x, y: o.y, r: 5, color: '#ffd84a', dur: 0.2 }); return; }
      }
    }
    l.x += l.vx * dt; l.y += l.vy * dt; l.z = Math.max(standH(g.map, l.x, l.y) + 0.6, l.z + l.vz * dt); // over the walls, never through the ground
  }
  // ------------------------------------------------------------------ network
  snap(): (string | number)[][] { const r = (v: number) => Math.round(v * 10) / 10; return this.lobs.map((l) => [l.id, l.k, r(l.x), r(l.y), r(l.z), r(l.vx), r(l.vy), r(l.vz)]); }
  load(s: (string | number)[][]) {
    const now = new Set(s.map((r) => +r[0])); for (const l of this.lobs) if (l.k !== 'bee' && !now.has(l.id)) this.land(l); // came down between two snapshots
    this.lobs = s.filter((r) => !this.landed.has(+r[0])).map(([id, k, x, y, z, vx, vy, vz]) => ({ id: +id, k: k as LobKind, x: +x, y: +y, z: +z, vx: +vx, vy: +vy, vz: +vz, t: 9 }));
    if (!s.length) this.landed.clear();
  }
}
