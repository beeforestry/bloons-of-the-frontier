// t212: medals, kill streaks and streak rewards (every survival mode). The host keeps the score for everyone, AI squadmates included;
// a guest's copy arrives with the snapshot. Kills you make yourself build the streak; towers and rewards don't. Falling ends it.
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import type { Overrun, OvPlayer } from './Overrun';
import { dist } from '../core/math';
import { standH } from '../data/terrain';
import { OV_POINTS, RND } from './data';

export type MedalId = 'double' | 'triple' | 'multi' | 'frenzy' | 'weak' | 'longshot' | 'guardian' | 'medic' | 'slayer' | 'traitor' | 'laststand' | 'untouched' | 'st5' | 'st10' | 'st15' | 'st25';
export interface Medal { name: string; how: string; xp: number; /** bronze, silver, gold */ tier: 1 | 2 | 3; /** drawing on the badge (medalArt.ts) */ art: string }
export const MEDALS: Record<MedalId, Medal> = {
  double: { name: 'Double Kill', how: '2 kills in quick succession', xp: 20, tier: 1, art: 'n2' },
  triple: { name: 'Triple Kill', how: '3 kills in quick succession', xp: 40, tier: 1, art: 'n3' },
  multi: { name: 'Multi Kill', how: '4 kills in quick succession', xp: 60, tier: 2, art: 'n4' },
  frenzy: { name: 'Frenzy', how: '5 or more kills in quick succession', xp: 90, tier: 3, art: 'n5' },
  weak: { name: 'Weak Spot', how: 'finish a monster on its weak spot', xp: 15, tier: 1, art: 'aim' },
  longshot: { name: 'Long Shot', how: 'a kill from 30 m or more', xp: 25, tier: 2, art: 'far' },
  guardian: { name: 'Guardian', how: 'kill a monster that is on top of a teammate', xp: 35, tier: 2, art: 'shield' },
  medic: { name: 'Field Medic', how: 'revive a teammate', xp: 75, tier: 2, art: 'cross' },
  slayer: { name: 'Brute Slayer', how: 'bring down a Hive Brute', xp: 150, tier: 3, art: 'skull' },
  traitor: { name: 'Put to Rest', how: 'kill a teammate who turned', xp: 100, tier: 3, art: 'moon' },
  laststand: { name: 'Last Stand', how: '5 kills as the only survivor', xp: 100, tier: 3, art: 'one' },
  untouched: { name: 'Untouched', how: 'hold a surge or a round without a scratch', xp: 80, tier: 2, art: 'wing' },
  st5: { name: 'Bloodthirsty', how: '5 kills without falling', xp: 40, tier: 1, art: 's5' },
  st10: { name: 'Merciless', how: '10 kills without falling', xp: 80, tier: 2, art: 's10' },
  st15: { name: 'Ruthless', how: '15 kills without falling', xp: 120, tier: 2, art: 's15' },
  st25: { name: 'Unstoppable', how: '25 kills without falling', xp: 200, tier: 3, art: 's25' },
};
export type RewardId = 'recon' | 'mortar' | 'gunship';
export interface Reward { id: RewardId; name: string; icon: string; at: number; blurb: string }
/** Streak rewards, cheapest first. After the last one the count starts over. */
export const REWARDS: Reward[] = [
  { id: 'recon', name: 'Recon Sweep', icon: '📡', at: 7, blurb: 'the whole team hits 20% harder for 18 s' },
  { id: 'mortar', name: 'Mortar Barrage', icon: '💥', at: 14, blurb: 'shells rain where you look' },
  { id: 'gunship', name: 'Gunship', icon: '🚁', at: 24, blurb: 'circles over you and shoots what comes near' },
];
export const STREAK = {
  /** s between kills that still chain; medals for the 2nd, 3rd, 4th and every one after */
  chain: 2.6, longM: 30, guardM: 3.5,
  recon: { dur: 18, dmg: 1.2 },
  mortar: { shells: 10, gap: 0.26, wait: 1.3, spread: 7.5, r: 4.6, dmg: 150, reach: 70, fall: 46 },
  gunship: { dur: 15, every: 0.13, dmg: 30, reach: 40, orbitM: 15, altM: 15, turn: 0.55 },
  /** rewards one player can hold */
  hold: 3,
} as const;
const CHAIN: MedalId[] = ['double', 'triple', 'multi', 'frenzy'], AT: Record<number, MedalId> = { 5: 'st5', 10: 'st10', 15: 'st15', 25: 'st25' };

export interface Row { streak: number; best: number; chain: number; chainT: number; xp: number; ready: RewardId[]; got: Partial<Record<MedalId, number>>; /** last medals, numbered, for the player's screen */ ev: [number, MedalId][]; n: number; alone: number; hurt: number }
export interface Gunship { pid: number; x: number; y: number; a: number; t: number; fire: number; tx: number; ty: number; on: boolean }
type Net = { r: (string | number)[][]; g?: number[][]; c?: number; m?: number[] };

export class Medals {
  private rows = new Map<number, Row>(); private byReward = new WeakMap<Enemy, number>();
  ships: Gunship[] = []; reconT = 0; private shells: { pid: number; x: number; y: number; n: number; t: number }[] = [];
  /** where shells are about to fall: [x, y, seconds left] (map px), for the warning ring */
  mark: [number, number, number] | null = null;
  private botT = 0;
  /** a guest has heard from the host at least once (its XP starts counting from there) */
  heard = false;
  constructor(private ov: Overrun) {}
  private get g(): Game { return this.ov.g; }
  row(p: OvPlayer | number): Row {
    const pid = typeof p === 'number' ? p : p.pid; let r = this.rows.get(pid);
    if (!r) this.rows.set(pid, r = { streak: 0, best: 0, chain: 0, chainT: 0, xp: 0, ready: [], got: {}, ev: [], n: 0, alone: 0, hurt: 0 });
    return r;
  }
  /** The next reward on the way and how far along it is (0..1). */
  next(r: Row): { reward: Reward; left: number; k: number } {
    const top = REWARDS[REWARDS.length - 1].at, n = r.streak % top, reward = REWARDS.find((q) => q.at > n)!, i = REWARDS.indexOf(reward), from = i ? REWARDS[i - 1].at : 0;
    return { reward, left: reward.at - n, k: (n - from) / (reward.at - from) };
  }
  award(p: OvPlayer, id: MedalId) {
    const r = this.row(p); r.xp += MEDALS[id].xp; r.got[id] = (r.got[id] ?? 0) + 1; r.ev.push([++r.n, id]); if (r.ev.length > 8) r.ev.shift();
  }
  /** A monster died and `p` gets it. `mine` = with their own weapon (not a tower). */
  kill(p: OvPlayer, e: Enemy, mine: boolean) {
    const r = this.row(p), g = this.g, pts = OV_POINTS[e.data.id] ?? 10; r.xp += (6 + pts * 0.3) * (mine ? 1 : 0.4);
    if (!mine || p.role !== 'survivor' || g.time - (this.byReward.get(e) ?? -9) < 0.05) return;
    const u = p.unit; r.streak++; r.best = Math.max(r.best, r.streak);
    r.chain = r.chainT > 0 ? r.chain + 1 : 1; r.chainT = STREAK.chain; if (r.chain > 1) this.award(p, CHAIN[Math.min(3, r.chain - 2)]);
    if ((e.wsLast === 'crit' || e.wsLast === 'head')) this.award(p, 'weak');
    if (e.ov.brute) this.award(p, 'slayer');
    if (e.turnedBy >= 0) this.award(p, 'traitor');
    if (u && !e.ov.brute) {
      if (dist(u, e) * this.ov.S >= STREAK.longM) this.award(p, 'longshot');
      const near = (x: number, y: number) => Math.hypot(e.x - x, e.y - y) * this.ov.S < STREAK.guardM + this.ov.bodyM(e);
      if (!near(u.x, u.y) && this.ov.players.some((q) => q !== p && (q.role === 'survivor' ? !!q.unit?.alive && near(q.unit.x, q.unit.y) : q.role === 'down' && near(q.bodyX, q.bodyY)))) this.award(p, 'guardian');
    }
    if (this.ov.players.length > 1 && this.ov.survivors().length === 1) { if (++r.alone === 5) this.award(p, 'laststand'); } else r.alone = 0;
    if (AT[r.streak]) this.award(p, AT[r.streak]);
    const top = REWARDS[REWARDS.length - 1].at, won = REWARDS.find((q) => q.at % top === r.streak % top);
    if (won && r.ready.length < STREAK.hold) { r.ready.push(won.id); if (!p.bot) this.ov.tell(`${won.icon} ${this.ov.nameOf(p)} earned a ${won.name}`); }
  }
  revived(by: OvPlayer) { this.award(by, 'medic'); }
  /** `p` fell: the streak is over (rewards already earned stay). */
  fell(p: OvPlayer) { const r = this.row(p); r.streak = r.chain = r.alone = 0; r.chainT = 0; }
  hurt(p: OvPlayer) { this.row(p).hurt = this.g.time; }
  /** A surge or round that lasted since `t0` was held. */
  held(t0: number, xp: number) { for (const p of this.ov.survivors()) { const r = this.row(p); r.xp += xp; if (r.hurt < t0) this.award(p, 'untouched'); } }
  /** The match is over: XP for lasting, more for winning. */
  finish(minutes: number) { for (const p of this.ov.players) this.row(p).xp += Math.round(minutes * 50) + (this.ov.wonBy(p) ? 400 : 0); }
  /** t240: a monster player brought a survivor down. */
  hunted(p: OvPlayer) { this.row(p).xp += 150; }

  // ------------------------------------------------------------------ rewards
  /** Call in a reward (id, or the best one held) at the spot `p` looks at. '' = done, else why not. */
  use(p: OvPlayer, id: string, x: number, y: number): string {
    const r = this.row(p), u = p.unit, best = REWARDS.filter((q) => r.ready.includes(q.id)).pop(), w = id ? REWARDS.find((q) => q.id === id) : best;
    if (this.ov.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can call that in';
    if (!w || !r.ready.includes(w.id)) return best || id ? 'Not earned yet' : `Get ${this.next(r).left} more kills without falling`;
    if (w.id === 'gunship' && this.ships.length >= 2) return 'Two gunships are up already';
    r.ready.splice(r.ready.indexOf(w.id), 1);
    if (w.id === 'recon') { this.reconT = STREAK.recon.dur; for (const q of this.ov.survivors()) this.ov.applyPerks(q); }
    else if (w.id === 'gunship') this.ships.push({ pid: p.pid, x: u.x, y: u.y, a: Math.random() * 6.28, t: STREAK.gunship.dur, fire: 1.2, tx: 0, ty: 0, on: false });
    else {
      const M = STREAK.mortar, d = Math.hypot(x - u.x, y - u.y), k = Math.min(1, this.ov.px(M.reach) / Math.max(1, d)), ok = Number.isFinite(d);
      this.shells.push({ pid: p.pid, x: ok ? u.x + (x - u.x) * k : u.x, y: ok ? u.y + (y - u.y) * k : u.y, n: M.shells, t: M.wait });
    }
    this.ov.tell(`${w.icon} ${this.ov.nameOf(p)} called in a ${w.name}`); this.g.sfx('command', u.x, u.y); return '';
  }
  /** Keeps up with the bosses, which do get tougher (t231: ordinary bugs don't). */
  private power() { return this.ov.hiveRounds ? Math.min(RND.growMax, 1 + RND.growPerRound * Math.max(0, this.ov.round - 1)) ** 0.8 : 1 + 0.4 * this.ov.prog; }
  private hit(p: OvPlayer | null, e: Enemy, dmg: number, type: 'explosive' | 'sharp', at?: { x: number; y: number }) {
    if (p?.unit) e.lastUnitSrc = p.unit as unknown as Enemy['lastUnitSrc']; this.byReward.set(e, this.g.time);
    e.takeDamage(this.g, dmg * (e.ov.brute || e.data.boss ? 0.6 * this.power() : 1), type, at, { antiAir: true });
  }
  private foes(at: { x: number; y: number }, m: number) { const r = this.ov.px(m); return this.g.enemies.filter((e) => e.alive && e.hunt && !e.ally && Math.hypot(e.x - at.x, e.y - at.y) < r); }
  /** A mortar shell (Powers' lob 'shell') came down. */
  land(x: number, y: number, pid: number) {
    const M = STREAK.mortar, p = this.ov.player(pid); if (!this.ov.host) return;
    for (const e of this.foes({ x, y }, M.r + 2)) { const d = Math.max(0, Math.hypot(e.x - x, e.y - y) * this.ov.S - this.ov.bodyM(e)); if (d < M.r) this.hit(p, e, M.dmg * (1 - 0.55 * (d / M.r)), 'explosive', { x, y }); }
  }
  step(dt: number) {
    const G = STREAK.gunship; this.reconT = Math.max(0, this.reconT - dt);
    for (const r of this.rows.values()) if (r.chainT > 0) r.chainT -= dt;
    if (this.mark && (this.mark[2] -= dt) <= 0) this.mark = null;
    for (const s of this.ships) {
      s.t -= dt; s.a += G.turn * dt; const u = this.ov.player(s.pid)?.unit; if (u?.alive) { const k = 1 - Math.exp(-dt * 0.9); s.x += (u.x - s.x) * k; s.y += (u.y - s.y) * k; }
      if (!this.ov.host) continue;
      const near = s.t < G.dur - 1 ? this.foes(s, G.reach).sort((a, b) => dist(a, s) - dist(b, s)).slice(0, 4) : []; s.on = near.length > 0;
      if (!s.on) continue; s.tx = near[0].x; s.ty = near[0].y; s.fire -= dt;
      for (let i = 0; s.fire <= 0 && i < 4; i++) { s.fire += G.every; const e = near[i % near.length]; if (e.alive) this.hit(this.ov.player(s.pid), e, G.dmg, 'sharp'); }
    }
    this.ships = this.ships.filter((s) => s.t > 0);
    if (!this.ov.host) return;
    const M = STREAK.mortar;
    for (const b of this.shells) {
      b.t -= dt; this.mark = [b.x, b.y, Math.max(0.1, b.n * M.gap + Math.max(0, b.t) + 0.9)];
      if (b.t > 0 || !b.n) continue;
      b.t += M.gap; const n = M.shells - b.n--, a = n * 2.4 + b.x, d = this.ov.px(M.spread * Math.sqrt((n + 0.3) / M.shells));
      const x = b.x + Math.cos(a) * d, y = b.y + Math.sin(a) * d; this.ov.powers.shell(x, y, standH(this.g.map, x, y) + M.fall, b.pid);
    }
    this.shells = this.shells.filter((b) => b.n > 0);
    if ((this.botT -= dt) <= 0) { this.botT = 0.7; for (const p of this.ov.survivors()) if (p.bot) this.bot(p); }
  }
  /** An AI squadmate calls its reward in when there's a crowd to use it on. */
  private bot(p: OvPlayer) {
    const r = this.row(p), u = p.unit; if (!r.ready.length || !u?.alive) return;
    const near = this.foes(u, 34); if (near.length < 4) return;
    let best = near[0], bn = 0; for (const e of near) { const n = near.filter((q) => dist(q, e) < this.ov.px(7)).length; if (n > bn) { bn = n; best = e; } }
    if (bn >= 3 && r.ready.includes('mortar')) this.use(p, 'mortar', best.x, best.y);
    else if (near.length >= 6) this.use(p, r.ready.includes('gunship') ? 'gunship' : 'recon', best.x, best.y);
  }

  // ------------------------------------------------------------------ network
  snap(): Net {
    const i = Math.round;
    return { r: this.ov.players.map((p) => { const r = this.row(p); return [p.pid, r.streak, r.best, i(r.xp), r.ready.join(','), r.n, r.ev.map((e) => e[1]).join(','), Object.entries(r.got).map(([k, v]) => `${k}:${v}`).join(',')]; }),
      ...(this.ships.length ? { g: this.ships.map((s) => [s.pid, i(s.x), i(s.y), i(s.a * 100) / 100, i(s.t * 10) / 10, s.on ? 1 : 0, i(s.tx), i(s.ty)]) } : {}),
      ...(this.reconT > 0 ? { c: i(this.reconT * 10) / 10 } : {}), ...(this.mark ? { m: this.mark.map((v) => i(v * 10) / 10) } : {}) };
  }
  load(s: Net | undefined) {
    if (!s) return; this.heard = true;
    for (const [pid, streak, best, xp, ready, n, ev, got] of s.r) {
      const r = this.row(+pid), ids = ev ? (String(ev).split(',') as MedalId[]) : [];
      Object.assign(r, { streak: +streak, best: +best, xp: +xp, ready: ready ? String(ready).split(',') : [], n: +n, ev: ids.map((id, k) => [+n - ids.length + 1 + k, id]), got: got ? Object.fromEntries(String(got).split(',').map((q) => { const [a, b] = q.split(':'); return [a, +b]; })) : {} });
    }
    this.reconT = s.c ?? 0; this.mark = s.m ? [s.m[0], s.m[1], s.m[2]] : null;
    const old = this.ships; this.ships = (s.g ?? []).map(([pid, x, y, a, t, on, tx, ty]) => { const o = old.find((q) => q.pid === pid); return { pid, x: o?.x ?? x, y: o?.y ?? y, a: o && Math.abs(o.a - a) < 0.6 ? o.a : a, t, on: !!on, tx, ty, fire: 0 }; });
  }
}
