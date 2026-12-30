// t214: sword fighting in first person, in the spirit of Chivalry: a blow winds up (raise the guard then and it was a feint), the blade
// travels through its arc and cuts everything it passes, then it recovers or flows into the next blow. Turning with the swing drags the
// blade along, so one good cut can clear a whole pack. The knight's shield stops what comes from the front, throws projectiles back where
// he looks, wears out, and is mended by his kills. The host decides every hit; a guest runs the same steps for its own fighter so the
// blade answers at once.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import { SWINGS, SWING_IDS, bladeAt, idleMelee, type MeleeState, type SwingKind } from '../data/melee';
import { STAB, fpArm } from '../data/arms';
import { standH } from '../data/terrain';

/** What a player asks for: 0 slash (the side alternates), 1 overhead, 2 stab, 3 bash. */
export const BLOWS = ['slash', 'over', 'stab', 'bash'] as const;
export const MELEE = {
  /** what one slash does to a boss, a Hive Brute or a player turned monster; everything else it touches simply dies (survival) */
  boss: 300, soldier: 0.7,
  /** tower defense: a knight's blow is this many times his troop damage */ td: 7,
  /** knight's shield: points, gained per kill (more for a big one), share it must mend before a broken one can be raised again */
  shield: 320, perKill: 34, perBig: 110, mend: 0.3,
  /** half angle the guard covers: shield, bare blade; share of a bite the bare blade still lets through */
  arcShield: 1.35, arcBlade: 0.95, blade: 0.3,
  /** a guard raised this shortly before the hit is a perfect parry (s); the guard must have been down this long before */
  parry: 0.3, parryGap: 0.3,
  /** how long the attacker reels after one (s) */ reel: 1.6,
  /** a blow asked for early waits this long (s); a combo's wind-up, a riposte's */ buffer: 0.45, combo: 0.72, riposte: 0.45,
  /** seconds to raise or lower the guard */ raise: 0.13,
  /** step into the blow (m/s), walking speed with the guard up */ step: { slashR: 1.7, slashL: 1.7, over: 2, stab: 3.6, bash: 2.4 } as Record<SwingKind, number>, guardWalk: 0.72,
  /** metres above or below that the blade still reaches */ high: 2.4,
  /** what a projectile thrown back does to the hive */ back: 420, backR: 3.2,
} as const;
/** t257: the Paladin's warhammer: heavier and slower than the sword. `ring`: what a blow does to whoever stands within ringM of what it hit; `slam`: an overhead
 *  shakes the ground `ahead` metres in front, slamM around: damage, seconds of reeling, shove (m/s). In tower defense the shock is that share of the blow, over the tier's own splash. */
export const HAMMER = { pace: 0.8, boss: 1.4, ringM: 1.7, ring: 120, ahead: 2.2, slamM: 3.6, slam: 340, reel: 1.4, shove: 11, td: 0.5 } as const;
/** Where a hurt comes from: jaws, something thrown or fired, or a blast that washes over everything. */
export interface HurtBy { x: number; y: number; k: 'bite' | 'shot' | 'blast'; e?: Enemy | null; /** t237: a boss's big blow: kills outright, unless a shield or blade was up against it */ slay?: boolean }
export interface MeleeEv { t: 'swing' | 'cut' | 'slam' | 'block' | 'parry' | 'deflect' | 'break' | 'mend' | 'clang'; u: Unit; x: number; y: number; e?: Enemy; kill?: boolean; kind?: SwingKind }

export interface Fighter extends MeleeState {
  knight: boolean; hp: number; max: number; broken: boolean;
  /** seconds into the phase, and how long this phase lasts */ t: number; dur: number;
  /** last order seen, the blow waiting its turn and for how long */ n: number; next: number; nextT: number;
  side: 1 | -1; hit: Set<Enemy>; aim: number; guardT: number; downT: number; riposteT: number; cuts: number;
}
/** A bayonet thrust: last order seen, seconds into it (-1 = none). */
export interface Thrust { n: number; t: number; f: Fighter | null }
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Troops that fight with sword and shield by nature. */
export const isKnight = (u: Unit) => u.data.id === 'knight' || u.data.id === 'line_watch' || u.data.id === 'paladin';
/** t257: ...and who swings a warhammer instead of a sword. */
export const isHammer = (u: Unit) => u.data.id === 'paladin';

export class Melee {
  /** for the screen and the ears (Possess takes them every frame) */ ev: MeleeEv[] = [];
  stats = { swings: 0, cuts: 0, kills: 0, best: 0, blocks: 0, parries: 0, deflects: 0, breaks: 0, feints: 0 };
  constructor(private g: Game) {}
  private px(m: number) { return m / (this.g.map.mpp ?? 0.05); }
  private say(e: MeleeEv) { this.ev.push(e); if (this.ev.length > 48) this.ev.shift(); }

  /** Is this troop holding a sword right now? */
  armed(u: Unit): boolean {
    if (!isKnight(u)) return u.sword && !u.data.vehicle && !u.garrison;
    return u.t(this.g).weapon.type === 'melee' && !u.garrison;
  }
  fighter(u: Unit): Fighter {
    if (u.mel) return u.mel;
    const knight = isKnight(u), max = knight ? MELEE.shield : 0;
    return (u.mel = { ...idleMelee(knight ? 1 : -1), knight, hp: max, max, broken: false, t: 0, dur: 1, n: -1, next: -1, nextT: 0, side: 1, hit: new Set(), aim: 0, guardT: 9, downT: 9, riposteT: 0, cuts: 0 });
  }
  /** Shield size with the perks its owner bought (Extended Mag makes no sense on a shield: it is a thicker one). */
  setShield(u: Unit, k: number) { const f = this.fighter(u), max = f.knight ? MELEE.shield * k : 0; if (max === f.max) return; if (max > f.max) f.hp += max - f.max; f.max = max; f.hp = Math.min(f.hp, max); f.shield = max ? f.hp / max : -1; }

  /** t224: a shield taken up again is as worn as it was put down. */
  setLeft(u: Unit, k: number) { const f = this.fighter(u); f.hp = f.max * k; f.shield = f.max ? k : -1; f.broken = k <= 0; }

  /** One step of a possessed fighter. Returns how fast it may walk (1 = as always). */
  step(u: Unit, dt: number): number {
    const m = u.manual; if (!m || !this.armed(u)) { if (u.mel) this.rest(u); return 1; }
    const f = this.fighter(u), rate = u.rateMul * u.pkSwing * (isHammer(u) ? HAMMER.pace : 1);
    if (m.atk != null && m.atk !== f.n) { if (f.n >= 0) { f.next = m.atkK ?? 0; f.nextT = MELEE.buffer; } f.n = m.atk; }
    if ((f.nextT -= dt) <= 0) f.next = -1;
    f.jolt = Math.max(0, f.jolt - dt / 0.25); f.parry = Math.max(0, f.parry - dt / 0.5); f.riposteT = Math.max(0, f.riposteT - dt);
    const order = f.next >= 0 ? f.next : m.fire ? 0 : -1;
    // ---- guard: raised while asked for, unless a blow is on its way; raising it in the wind-up calls the blow off
    if (m.guard && f.next < 0 && f.swing && f.phase === 0) { f.swing = null; f.k = 0; f.riposteT = 0; this.stats.feints++; }
    const up = !!m.guard && !f.broken && (!f.swing || f.phase === 2) && f.next < 0;
    if (up) { if (f.swing) f.swing = null; if (f.guardT > 1e3) f.guardT = f.downT > MELEE.parryGap ? 0 : 1; f.guardT = Math.min(1e3, f.guardT + dt); f.downT = 0; }
    else { f.guardT = 1e4; f.downT += dt; }
    f.block = Math.max(0, Math.min(1, f.block + (up ? dt : -dt) / MELEE.raise));
    // ---- the blow
    if (!f.swing) { if (order >= 0 && !up) this.begin(u, f, order, false); }
    else {
      f.t += dt * rate;
      while (f.swing) {
        const was = f.k, s: SwingKind = f.swing, spec = SWINGS[s]; f.k = Math.min(1, f.t / f.dur);
        if (f.phase === 1) { this.cut(u, f, was, f.k); this.lean(u, m.aim, MELEE.step[s] * dt); }
        if (f.t < f.dur) break;
        f.t -= f.dur; f.k = 0;
        if (f.phase === 0) { f.phase = 1; f.dur = spec.release; f.hit.clear(); f.cuts = 0; f.aim = m.aim; this.stats.swings++; u.attackAnim = 0.18; this.say({ t: 'swing', u, x: u.x, y: u.y, kind: s }); }
        else if (f.phase === 1) { if (s === 'over' && isHammer(u)) this.slam(u, f, m.aim); if (order >= 0) this.begin(u, f, order, true); else { f.phase = 2; f.dur = spec.recover; } }
        else f.swing = null;
        if (f.phase === 2 && order >= 0) this.begin(u, f, order, false);
      }
    }
    return f.block > 0.3 ? MELEE.guardWalk : f.swing && f.phase < 2 ? 0.88 : 1;
  }
  /** Nobody is steering (tactical map, sword put away): the arms come down, the shield keeps its wear. */
  rest(u: Unit) { const f = u.mel; if (!f) return; if (!f.knight) { u.mel = null; return; } f.swing = null; f.k = 0; f.next = -1; f.block = f.jolt = f.parry = 0; f.guardT = 1e4; f.n = -1; }
  /** Does this one carry a bayonet? */
  canStab(u: Unit) { return fpArm(u.t(this.g)) === 'musket'; }
  /** t221: a musketeer's bayonet: every press is one thrust that runs through whatever stands in line. True while it's under way. */
  thrust(u: Unit, dt: number): boolean {
    const m = u.manual!, n = m.atk ?? -1, s = (u.stab ??= { n, t: -1, f: null }); if (n !== s.n) { if (s.n >= 0 && s.t < 0) s.t = 0; s.n = n; }
    if (s.t < 0) return false;
    const was = s.t; s.t += dt * u.rateMul; const a = STAB.windup, b = a + STAB.release;
    if (was < a && s.t >= a) { s.f = { ...idleMelee(), knight: false, hp: 0, max: 0, broken: false, t: 0, dur: 1, n: 0, next: -1, nextT: 0, side: 1, hit: new Set(), aim: m.aim, guardT: 9, downT: 9, riposteT: 0, cuts: 0, swing: 'stab', phase: 1 }; u.attackAnim = 0.18; this.stats.swings++; this.say({ t: 'swing', u, x: u.x, y: u.y, kind: 'stab' }); }
    if (s.f && was < b) { this.cut(u, s.f, Math.max(0, (was - a) / STAB.release), Math.min(1, (s.t - a) / STAB.release)); this.lean(u, m.aim, MELEE.step.stab * dt); }
    if (s.t >= b + STAB.recover) { s.t = -1; s.f = null; }
    return s.t >= 0;
  }
  private begin(u: Unit, f: Fighter, order: number, combo: boolean) {
    const s: SwingKind = order === 1 ? 'over' : order === 2 ? 'stab' : order === 3 ? 'bash' : f.side > 0 ? 'slashR' : 'slashL';
    // the next slash comes back from where this blow ends
    if (s === 'slashR') f.side = -1; else if (s === 'slashL') f.side = 1;
    f.swing = s; f.phase = 0; f.k = 0; f.t = combo ? Math.max(0, f.t) : 0; f.dur = SWINGS[s].windup * (f.riposteT > 0 ? MELEE.riposte : combo ? MELEE.combo : 1); f.riposteT = 0; f.next = -1; f.nextT = 0; void u;
  }
  /** The fighter steps into the blow (never through a wall). */
  private lean(u: Unit, aim: number, m: number) {
    const g = this.g, d = this.px(m); if (!(d > 0)) return;
    for (const e of g.enemies) if (e.alive && Math.hypot(e.x - u.x, e.y - u.y) < this.body(e) + this.px(0.7) && Math.cos(Math.atan2(e.y - u.y, e.x - u.x) - aim) > 0.5) return; // already chest to chest
    const x = u.x + Math.cos(aim) * d, y = u.y + Math.sin(aim) * d;
    if (g.walkable(x, y, u.x, u.y) && !g.vines.blocks(x, y, u.x, u.y) && !g.footRule?.(u, u.x, u.y, x, y)) { u.x = x; u.y = y; }
  }
  private body(e: Enemy) { const ov = this.g.overrun; return ov ? this.px(ov.bodyM(e)) : e.data.radius; }
  /** The blade went from k0 to k1 of its release: whatever stands in between is cut, once per blow. */
  private cut(u: Unit, f: Fighter, k0: number, k1: number) {
    const g = this.g, m = u.manual!, s = SWINGS[f.swing!], dir = Math.sign(s.to - s.from) || 1, R = this.px(s.reach);
    const a0 = f.aim + bladeAt(s, k0), turn = wrap(m.aim - f.aim), a1 = f.aim + turn + bladeAt(s, k1); f.aim += turn; // the view turned in between: the blade was dragged along
    const mid = (a0 + a1) / 2, span = Math.abs(a1 - a0) / 2 + s.half, z = standH(g.map, u.x, u.y); void dir;
    for (const e of [...g.enemies]) {
      if (!e.alive || e.ally || f.hit.has(e)) continue;
      const dx = e.x - u.x, dy = e.y - u.y, d = Math.hypot(dx, dy), b = this.body(e); if (d > R + b) continue;
      const off = Math.abs(wrap(Math.atan2(dy, dx) - mid)), wide = d > b ? Math.asin(Math.min(1, b / d)) : Math.PI;
      if (off > span + wide && !(d < b + this.px(0.5) && Math.abs(wrap(Math.atan2(dy, dx) - m.aim)) < 1.2)) continue;
      const up = e.ov.alt != null ? e.ov.alt - this.px(0) - z - b * (g.map.mpp ?? 0.05) * 0.8 : standH(g.map, e.x, e.y) - z;
      if (up > (e.ov.alt != null ? 3.4 : MELEE.high) || up < -MELEE.high - (e.ov.alt != null ? 9 : 0)) continue;
      if (g.overrun && d > b + this.px(1) && !g.overrun.canSee(u, e, 1.5, Math.max(0.9, up + 0.9))) continue; // the wall stops the blade
      const first = !f.cuts; f.hit.add(e); this.strike(u, f, e); if (first && isHammer(u) && f.swing !== 'over' && f.swing !== 'bash') this.shock(u, f, e.x, e.y, HAMMER.ringM, HAMMER.ring, 4, 0.4);
    }
  }
  /** t257: the hammer head meets the ground: everything around it is hurt, thrown back and left reeling. */
  private slam(u: Unit, f: Fighter, aim: number) {
    const x = u.x + Math.cos(aim) * this.px(HAMMER.ahead), y = u.y + Math.sin(aim) * this.px(HAMMER.ahead); this.say({ t: 'slam', u, x, y });
    this.shock(u, f, x, y, HAMMER.slamM, HAMMER.slam, HAMMER.shove, HAMMER.reel); if (!this.g.isClient) this.g.fx({ kind: 'dust', x, y, r: Math.min(60, this.px(HAMMER.slamM)), color: '#d8c7a0', dur: 0.45 });
  }
  private shock(u: Unit, f: Fighter, x: number, y: number, rM: number, dmg: number, shove: number, reel: number) {
    const g = this.g, ov = g.overrun, w = u.t(g), R = ov ? this.px(rM) : Math.max(this.px(rM), w.weapon.splash ?? 0), z = standH(g.map, x, y);
    for (const e of [...g.enemies]) {
      if (!e.alive || e.ally || f.hit.has(e) || e.ov.alt != null || e.data.flying || Math.hypot(e.x - x, e.y - y) > R + this.body(e) || Math.abs(standH(g.map, e.x, e.y) - z) > MELEE.high) continue;
      if (ov && !ov.canSee(u, e, 1.5, 0.9)) continue; // a wall stops it
      f.hit.add(e); const a = Math.atan2(e.y - y, e.x - x);
      e.takeDamage(g, ov ? dmg * u.dmgMul / Math.max(1, u.ovDmg) : w.stats.damage * MELEE.td * HAMMER.td * u.dmgMul, 'melee', { x, y }, { src: u, ap: true, shieldBreak: ov ? 2 : 1 });
      if (!e.alive) { this.stats.kills++; if (!g.isClient) this.reward(u, e); } else if (ov && !e.data.boss) { const v = this.px(shove) / (e.ov.brute ? 4 : 1); e.pushX = Math.cos(a) * v; e.pushY = Math.sin(a) * v; e.ov.biteCd = Math.max(e.ov.biteCd, reel); e.ov.dashT = 0; }
    }
  }
  private strike(u: Unit, f: Fighter, e: Enemy) {
    const g = this.g, s = f.swing!, spec = SWINGS[s], ov = g.overrun, a = Math.atan2(e.y - u.y, e.x - u.x), from: Vec = { x: u.x, y: u.y };
    const tough = !!e.data.boss || !!e.ov.brute || e.turnedBy >= 0, hit = { src: u, ap: true, antiAir: true, shieldBreak: 99, crit: s === 'over' };
    f.cuts++; this.stats.cuts++;
    if (ov) {
      const dmg = s === 'bash' ? 60 : tough ? MELEE.boss * spec.boss * u.dmgMul / Math.max(1, u.ovDmg) * (isHammer(u) ? HAMMER.boss : f.knight ? 1 : MELEE.soldier) : (e.hp + e.shield) * 6 + 400;
      e.takeDamage(g, dmg, 'melee', from, hit);
      if (e.alive && !e.data.boss) { const v = this.px(s === 'bash' ? 13 : 7) / (e.ov.brute ? 4 : 1); e.pushX = Math.cos(a) * v; e.pushY = Math.sin(a) * v; e.ov.biteCd = Math.max(e.ov.biteCd, s === 'bash' ? 1.3 : 0.5); e.ov.dashT = 0; }
    } else e.takeDamage(g, u.t(g).stats.damage * MELEE.td * spec.boss * u.dmgMul, 'melee', from, { ...hit, shieldBreak: 1 });
    const kill = !e.alive || (g.isClient && !tough && s !== 'bash');
    if (kill) { this.stats.kills++; this.stats.best = Math.max(this.stats.best, f.cuts); if (!g.isClient) this.reward(u, e); }
    this.say({ t: 'cut', u, e, x: e.x, y: e.y, kill, kind: s });
    if (!g.isClient) g.fx({ kind: 'splat', x: e.x, y: e.y, r: 14, color: '#c0392b', dur: 0.25 });
  }
  /** The knight's kills mend his shield, whoever's blow or thrown-back shot it was. */
  reward(u: Unit, e: Enemy) {
    const f = u.mel; if (!f?.knight || !f.max || !u.alive) return;
    f.hp = Math.min(f.max, f.hp + (e.data.boss || e.ov.brute || e.maxHp > 900 ? MELEE.perBig : MELEE.perKill)); f.shield = f.hp / f.max;
    if (f.broken && f.shield >= MELEE.mend) { f.broken = false; this.say({ t: 'mend', u, x: u.x, y: u.y }); }
  }

  // ------------------------------------------------------------------ the guard
  /** Would the guard of `u` meet something coming from (x, y)? */
  covers(u: Unit, x: number, y: number): boolean {
    const f = u.mel, m = u.manual; if (!f || !m || !u.alive || f.block < 0.5) return false;
    return Math.abs(wrap(Math.atan2(y - u.y, x - u.x) - m.aim)) < (f.knight ? MELEE.arcShield : MELEE.arcBlade) || Math.hypot(x - u.x, y - u.y) < this.px(0.4);
  }
  /** What's left of a hit of `n` after the guard (host). */
  guard(u: Unit, n: number, by: HurtBy): number {
    const f = u.mel; if (!f || !this.covers(u, by.x, by.y)) return n;
    if (!f.knight && by.k === 'blast') return n; // a blade doesn't stop a blast
    const g = this.g, e = by.e, perfect = f.guardT < MELEE.parry && by.k !== 'blast';
    if (perfect) {
      this.stats.parries++; f.parry = 1; f.riposteT = 1.1; this.say({ t: 'parry', u, x: by.x, y: by.y, ...(e ? { e } : {}) });
      if (e && by.k === 'bite') { const a = Math.atan2(e.y - u.y, e.x - u.x), v = this.px(8) / (e.data.boss || e.ov.brute ? 6 : 1); e.pushX = Math.cos(a) * v; e.pushY = Math.sin(a) * v; e.ov.biteCd = Math.max(e.ov.biteCd, e.data.boss ? MELEE.reel * 0.5 : MELEE.reel); e.ov.dashT = 0; }
      g.fx({ kind: 'text', x: u.x, y: u.y - 30, text: 'PARRY!', color: '#ffe9a0', dur: 0.6 });
      return 0;
    }
    f.jolt = 1; this.stats.blocks++; this.say({ t: 'block', u, x: by.x, y: by.y, ...(e ? { e } : {}) });
    if (!f.knight) return n * MELEE.blade;
    const cost = n * (by.k === 'blast' ? 1.2 : 1), over = Math.max(0, cost - f.hp); f.hp = Math.max(0, f.hp - cost); f.shield = f.hp / f.max;
    if (f.hp <= 0) { f.broken = true; f.block = 0; this.stats.breaks++; this.say({ t: 'break', u, x: u.x, y: u.y }); g.fx({ kind: 'text', x: u.x, y: u.y - 30, text: 'SHIELD BROKEN', color: '#ff8a5a', dur: 0.9 }); }
    return over;
  }
  /** Something thrown or fired from (x, y) is about to hit `u`: true if the shield sends it back (costs the shield `n`, nothing on a perfect parry). */
  deflect(u: Unit, x: number, y: number, n: number): boolean {
    const f = u.mel; if (!f || !this.covers(u, x, y) || (!f.knight && f.guardT >= MELEE.parry)) return false; // a bare blade only turns it with a perfect parry
    if (f.guardT < MELEE.parry) { this.stats.parries++; f.parry = 1; f.riposteT = 1.1; }
    else { f.jolt = 1; f.hp = Math.max(1, f.hp - n * 0.4); f.shield = f.hp / f.max; }
    this.stats.deflects++; this.say({ t: 'deflect', u, x, y });
    this.g.fx({ kind: 'text', x: u.x, y: u.y - 30, text: 'DEFLECTED', color: '#9fd8ff', dur: 0.6 });
    return true;
  }

  // ------------------------------------------------------------------ other people's fighters on this screen
  snap(u: Unit): number[] | null { const f = u.mel; if (!f) return null; const r = (v: number) => Math.round(v * 100) / 100; return [f.swing ? SWING_IDS.indexOf(f.swing) : -1, f.phase, r(f.k), r(f.block), r(f.shield), r(f.jolt), r(f.parry), f.broken ? 1 : 0, r(f.dur)]; }
  /** `own` = the fighter this screen steers: only the wear of its shield and what hit it come from the host. */
  load(u: Unit, s: number[] | null, own: boolean) {
    if (!s) { if (!own && u.mel && !isKnight(u)) u.mel = null; return; }
    const f = this.fighter(u), [sw, ph, k, bl, sh, jo, pa, br, du] = s;
    if (jo > f.jolt + 0.3) { f.jolt = jo; this.say({ t: 'block', u, x: u.x, y: u.y }); } if (pa > f.parry + 0.3) { f.parry = pa; f.riposteT = 1; this.say({ t: 'parry', u, x: u.x, y: u.y }); }
    if (br && !f.broken) this.say({ t: 'break', u, x: u.x, y: u.y }); else if (!br && f.broken) this.say({ t: 'mend', u, x: u.x, y: u.y });
    f.shield = sh; f.broken = !!br; f.hp = Math.max(0, sh) * f.max; if (own) return;
    const swing = sw >= 0 ? SWING_IDS[sw] : null; if (swing && ph === 1 && (f.swing !== swing || f.phase !== 1)) this.say({ t: 'swing', u, x: u.x, y: u.y, kind: swing });
    if (isHammer(u) && f.swing === 'over' && f.phase === 1 && ph !== 1) { const a = u.manual?.aim ?? 0; this.say({ t: 'slam', u, x: u.x + Math.cos(a) * this.px(HAMMER.ahead), y: u.y + Math.sin(a) * this.px(HAMMER.ahead) }); }
    f.swing = swing; f.phase = ph as 0 | 1 | 2; f.k = k; f.dur = du || 1; f.t = k * f.dur; f.block = bl;
  }
  /** Between two snapshots a teammate's blow carries on. */
  glide(u: Unit, dt: number) { const f = u.mel; if (!f) return; if (f.swing && (f.t += dt) < f.dur) f.k = f.t / f.dur; f.jolt = Math.max(0, f.jolt - dt / 0.25); f.parry = Math.max(0, f.parry - dt / 0.5); }
}
