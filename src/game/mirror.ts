// t270: the Mirror Stalker. It picks one player, looks exactly like them (class, tier, weapon), and starts far away.
// While that player has it on their screen it is a statue: it doesn't move, turn or fight, and it can be shot, by them and by everybody else. As soon as it is off
// their screen (or behind a wall) nothing can hurt it, and it is suddenly somewhere closer, every time, until it touches them: down at once, whatever health,
// shield or armour they have. Running away doesn't help: it remembers how close it has been.
// Fair play: it never moves while it is watched, never comes up in the middle of the view, never through a wall for the last steps, and it can't touch
// somebody who has not yet seen it once.
// The host decides everything. Whether it is being watched comes from the hunted player's own screen (ManualCtl.sees), where the camera and the real walls are.
// Survival only: Overrun, Hive Rounds, Last Signal / Breakwater. There is nobody to look away in tower defense.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Overrun, OvPlayer } from '../overrun/Overrun';
import type { Vec } from '../core/types';
import { unitById } from '../data/units';
import { standH } from '../data/terrain';

export const MIRROR = {
  id: 'mirror',
  /** health at the start of a match, and how much more at full strength and for every other survivor (shares) */ hp: 450, hpProg: 0.5, hpMate: 0.2,
  /** when: seconds into a match, or from this round on (and some seconds into it); then this long after the last one is gone */ first: 60, round: 3, into: 12, again: [75, 110],
  /** metres: where it starts, what is left of the distance after each move, and how close its last stop is: from there the next move is the touch */ startM: 50, step: 0.72, lastM: 2.6, touchM: 4.2,
  /** seconds: out of sight before it moves, between two moves at least, and between two while nobody looks */ lead: 0.45, gap: 1.1, every: 2.6,
  /** before it has been seen once: slower, and it waits at shyM; the same while its player is on the tactical map, at awayM */ shy: 4.5, shyM: 8, awayM: 10, /** seconds on the screen that count as "seen" */ meet: 0.3,
  /** unwatched and this close (m) is a touch as well: backing into it */ bodyM: 1, /** half the angle (rad) that always counts as looking, however far you zoom in or narrow the phone is */ eye: 0.49,
  /** AI squadmates and turrets join in when it is this close (m) to its player */ helpM: 15, /** how tall it stands (m) */ tall: 1.85,
  /** one at a time per this many players */ per: 3,
} as const;
/** Who it hunts, and what it knows. solid = its player is looking: it stands still and can be hurt. */
export interface Double {
  pid: number; solid: boolean; met: boolean; /** closest it has been, m */ stage: number; /** seconds out of sight, since its last move, looked at so far; moves since it was last looked at */ out: number; gap: number; look: number; run: number; hops: number;
  /** on the hunted player's own screen: in view right now (ahead of the host's word) */ mine?: boolean;
}
export const newDouble = (pid: number): Double => ({ pid, solid: false, met: false, stage: MIRROR.startM / MIRROR.step, out: 0, gap: 0, look: 0, run: 0, hops: 0 });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class Mirrors {
  stats = { came: 0, hops: 0, touches: 0, broken: 0 };
  /** what the screens show: the touches so far and whom the last one took */ kills = 0; lastPid = -1; private shown = 0;
  /** first person: the hunted player's own screen when it is touched / first sees it */ onTouch: (() => void) | null = null; onMeet: (() => void) | null = null;
  private wait: number = MIRROR.into; private lastPrey = -1; private told = new WeakMap<Enemy, string>(); private twins = new WeakMap<Enemy, Unit>();
  constructor(private g: Game) {}
  private get ov() { return this.g.overrun as Overrun | null; }
  private get S() { return this.g.map.mpp ?? 0.05; }
  /** The ones about. */
  all(): Enemy[] { return this.g.enemies.filter((e) => e.alive && !!e.data.mirror && !!e.mir); }
  /** The one that hunts this player. */
  of(pid: number): Enemy | null { return this.g.enemies.find((e) => e.alive && e.mir?.pid === pid) ?? null; }
  /** Can a shot hurt it? */
  solid(e: Enemy) { return !!e.mir?.solid; }
  /** The same for first person: the hunted player's own screen knows first. */
  still(e: Enemy) { const m = e.mir; return !!m && (m.pid === this.g.localPid && m.mine != null ? m.mine : m.solid); }
  /** AI squadmates and turrets take it on: standing still, and near its player. */
  fair(e: Enemy) { const m = e.mir, u = m && this.ov?.player(m.pid)?.unit; return !m || (m.solid && !!u && Math.hypot(u.x - e.x, u.y - e.y) * this.S <= MIRROR.helpM); }

  // ------------------------------------------------------------------ host: when and whom
  private prey(not = -1): OvPlayer[] {
    const ov = this.ov!, busy = new Set(this.all().map((e) => e.mir!.pid)), ok = ov.humans().filter((p) => p.role === 'survivor' && !!p.unit?.alive && p.unit.dropT <= 0 && !!p.unit.manual && !p.unit.manual.auto && !p.unit.manual.load && ov.safeLeft(p) <= 0 && !busy.has(p.pid));
    const rest = ok.filter((p) => p.pid !== not); return rest.length ? rest : ok;
  }
  private get due() { const ov = this.ov!; return ov.rounds ? ov.rounds.round >= MIRROR.round && ov.rounds.pickup === null : ov.hiveRounds ? ov.round >= MIRROR.round : ov.played >= MIRROR.first; }
  /** Once a step, host. */
  direct(dt: number) {
    const ov = this.ov; if (!ov || ov.noSpawn || !this.due || (this.wait -= dt) > 0) return;
    const team = ov.humans().filter((p) => p.role === 'survivor').length; if (this.all().length >= Math.max(1, Math.ceil(team / MIRROR.per))) { this.wait = 5; return; }
    const L = this.prey(this.lastPrey); if (!L.length || !this.send(L[Math.floor(Math.random() * L.length)])) this.wait = 4; else this.wait = 40;
  }
  /** One for this player, far off and out of their sight. */
  send(p: OvPlayer): Enemy | null {
    const ov = this.ov!, u = p.unit; if (!u) return null; const m = newDouble(p.pid), at = this.far(u, m); if (!at) return null;
    const e = ov.spawnMob(MIRROR.id, at, (1 + MIRROR.hpProg * ov.prog) * (1 + MIRROR.hpMate * (ov.crew() - 1)), 1); e.mir = m; e.ang = Math.atan2(u.y - e.y, u.x - e.x); m.stage = Math.hypot(u.x - e.x, u.y - e.y) * this.S; this.lastPrey = p.pid; this.stats.came++; return e;
  }
  private far(u: Unit, m: Double): Vec | null { const back = (u.manual?.aim ?? 0) + Math.PI; for (const k of [1, 0.84, 0.68, 0.52, 0.4]) { const q = this.spot(u, m, back, MIRROR.startM * k, false, true); if (q) return q; } return null; }
  private rest() { this.wait = MIRROR.again[0] + Math.random() * (MIRROR.again[1] - MIRROR.again[0]); }
  /** Somebody shot it to pieces. */
  broke(e: Enemy) { this.stats.broken++; this.rest(); const p = e.mir && this.ov?.player(e.mir.pid); if (p) this.ov!.say(`🪞 ${this.ov!.nameOf(p)}'s double is in pieces`); }

  // ------------------------------------------------------------------ host: one of them, once a step
  step(e: Enemy, dt: number) {
    const ov = this.ov!, m = e.mir; if (!m) { ov.recycleMob(e); return; } const p = ov.player(m.pid), u = p?.unit; e.progress = 0; e.targetable = false; e.pushX = e.pushY = 0;
    if (!p || p.role !== 'survivor' || !u?.alive) { m.solid = false; this.lose(e); return; }
    const d = Math.hypot(u.x - e.x, u.y - e.y), dm = d * this.S, c = u.manual, away = !c || !!c.auto || !!c.load; e.pathLen = d; m.gap += dt; m.solid = !away && !!c.sees;
    if (m.solid) { m.out = 0; m.run = 0; m.look += dt; if (m.look >= MIRROR.meet) m.met = true; e.targetable = dm <= MIRROR.helpM; return; }
    m.out += dt; e.ang = Math.atan2(u.y - e.y, u.x - e.x); if (u.dropT > 0 || ov.safeLeft(p) > 0) return;
    const sure = m.met && !away; if (sure && m.out > 0.3 && dm < MIRROR.bodyM && Math.abs(this.up(e, u)) < 1.5) { this.touch(e, p); return; }
    if (m.out < MIRROR.lead || m.gap < (m.run || !sure ? (sure ? MIRROR.every : MIRROR.shy) : MIRROR.gap)) return;
    const near = Math.min(dm, m.stage), least = sure ? 0 : away ? MIRROR.awayM : MIRROR.shyM; if (least && dm <= least * 1.1) return;
    let want = near * MIRROR.step; if (least) want = Math.max(least, want);
    else if (want < MIRROR.lastM) { if (dm <= MIRROR.touchM && ov.clearWalk(e, u)) { this.touch(e, p); return; } want = MIRROR.lastM; }
    const q = this.spot(u, m, Math.atan2(e.y - u.y, e.x - u.x), want, away, false); if (!q) { m.gap = Math.max(0, MIRROR.gap - 0.6); m.run = 0; return; } // nowhere to stand that they wouldn't see: a moment later
    m.gap = 0; m.run++; m.hops++; this.stats.hops++; this.jump(e, q.x, q.y); e.ang = Math.atan2(u.y - e.y, u.x - e.x); m.stage = Math.min(m.stage, Math.hypot(u.x - e.x, u.y - e.y) * this.S);
  }
  private up(a: Vec, b: Vec) { return standH(this.g.map, a.x, a.y) - standH(this.g.map, b.x, b.y); }
  /** Dry open ground about `want` m from the player, near the way it came from, where they are not looking (or can't see for a wall). */
  private spot(u: Unit, m: Double, b0: number, want: number, away: boolean, first: boolean): Vec | null {
    const g = this.g, ov = this.ov!, c = u.manual, look = c?.eyes?.[0] ?? c?.aim ?? 0, half = Math.max(MIRROR.eye, Math.min(1.3, c?.eyes?.[1] ?? 0.95)) + 0.14; let best: Vec | null = null, bs = Infinity;
    for (let i = 0; i < 40; i++) {
      const off = (Math.random() * 2 - 1) * (first ? 1.2 + i * 0.05 : i < 5 ? 0.3 : 0.4 + i * 0.07), r = (want * (i < 20 ? 0.94 + Math.random() * 0.08 : 0.8 + Math.random() * 0.3)) / this.S, a = b0 + off, q = { x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r };
      const inCone = Math.abs(wrap(a - look)) < half; let s = Math.abs(off) + (inCone ? 1.5 : 0); if (s >= bs) continue;
      if (!ov.reachable(u, q)) continue; const hid = !ov.canSee(u, q, 1.6, 1.3); if (inCone && !hid && !away) continue; if ((s += hid ? 1.2 : 0) >= bs) continue;
      if (want < 7 && !ov.clearWalk(q, u)) continue; // never on the other side of a wall for the last steps
      if (g.units.some((o) => o.alive && o !== u && Math.hypot(o.x - q.x, o.y - q.y) * this.S < 2) || g.enemies.some((o) => o.alive && o.mir && o.mir !== m && Math.hypot(o.x - q.x, o.y - q.y) * this.S < 3)) continue;
      best = q; bs = s;
    }
    return best;
  }
  /** Its player is down, gone or a monster now: another one, from afar, or none. */
  private lose(e: Enemy) {
    const ov = this.ov!, was = e.mir!.pid, L = this.prey(was).filter((p) => p.pid !== was), p = L[Math.floor(Math.random() * L.length)], m = p && newDouble(p.pid), at = m && this.far(p.unit!, m);
    if (!at) { ov.recycleMob(e); this.rest(); return; } e.mir = m; this.lastPrey = p.pid; this.jump(e, at.x, at.y); m.stage = Math.hypot(p.unit!.x - at.x, p.unit!.y - at.y) * this.S;
  }
  /** Down at once: no health, shield or armour counts. */
  private touch(e: Enemy, p: OvPlayer) {
    const g = this.g, ov = this.ov!, u = p.unit!; this.stats.touches++; this.kills++; this.lastPid = p.pid; g.fx({ kind: 'ring', x: u.x, y: u.y, r: 46, color: '#dfe6f2', dur: 0.6 }); g.noise('m_touch', u.x, u.y, { lift: 1.2 });
    ov.say(`🪞 ${ov.nameOf(p)} was touched by their own double`); u.lastFoe = e; u.foeAt = g.time; p.hurtT = 0; ov.medals.hurt(p); u.health.hp = 0; u.kill(g); ov.recycleMob(e); this.rest(); this.screen(); // (alone that was the match: there may be no next step)
  }

  // ------------------------------------------------------------------ every screen
  /** From one place to the next, with nothing in between. */
  jump(e: Enemy, x: number, y: number) {
    const g = this.g; g.fx({ kind: 'dust', x: e.x, y: e.y, r: 15, color: '#3a3646', dur: 0.5 }); e.x = x; e.y = y; g.fx({ kind: 'dust', x, y, r: 15, color: '#3a3646', dur: 0.5 }); g.noise('m_hop', x, y, { lift: 1.4 });
  }
  /** What is told, once each: that it has come, that it was seen for the first time, that it touched somebody. */
  screen() {
    const g = this.g, ov = this.ov; if (!ov) return;
    for (const e of this.all()) {
      const m = e.mir!, me = m.pid === g.localPid, was = this.told.get(e) ?? '', now = m.pid + (m.met ? '!' : ''); if (was === now) continue; this.told.set(e, now);
      if (parseInt(was) !== m.pid) { const p = ov.player(m.pid); ov.onFeed(me ? '🪞 Something out there looks exactly like you…' : `🪞 Something out there looks exactly like ${p ? ov.nameOf(p) : 'one of you'}…`); }
      if (m.met && me) { g.toast('It only moves when you look away. Keep your eyes on it and shoot!', '#dfe6f2'); this.onMeet?.(); }
    }
    if (this.kills !== this.shown) { this.shown = this.kills; if (this.lastPid === g.localPid) this.onTouch?.(); }
  }
  /** Host -> guests, with the Overrun snapshot. */
  snap(uidOf: (o: object) => number): number[] | null { const L = this.all(); return L.length || this.kills ? [this.kills, this.lastPid, ...L.flatMap((e) => [uidOf(e), e.mir!.pid, (e.mir!.solid ? 1 : 0) | (e.mir!.met ? 2 : 0)])] : null; }
  load(r: number[], local: (uid: number) => object | undefined) {
    this.kills = r[0] ?? 0; this.lastPid = r[1] ?? -1;
    for (let i = 2; i + 2 < r.length; i += 3) { const e = local(r[i]) as Enemy | undefined; if (!e) continue; if (e.mir?.pid !== r[i + 1]) e.mir = newDouble(r[i + 1]); e.mir.solid = !!(r[i + 2] & 1); e.mir.met = !!(r[i + 2] & 2); }
  }
  /** The player it copies, standing where it stands: only to be drawn (map and first person). It changes class when they do. */
  double(e: Enemy): Unit | null {
    const g = this.g, p = e.mir && this.ov?.player(e.mir.pid); if (!p?.cls) return null; let t = this.twins.get(e);
    if (!t || t.data.id !== p.cls) {
      const data = { ...unitById(p.cls), squadSize: 1 }, squad = { data, owner: p.pid, pulse: 0, units: [] as Unit[], center: e, uid: -e.uid, alive: true };
      t = Object.assign(Object.create(Unit.prototype) as Unit, { uid: -1e6 - e.uid, data, squad, index: 0, alive: true, garrison: null, manual: null, netAim: null, possessedBy: -1, dropT: 0, hitPulse: 0, attackAnim: 0, rocketAnim: 0, rockets: 0, facing: 1, moving: false, beamTo: null, stars: 0, aimed: 0, aimedT: -9, health: { frac: 1 }, sword: false, mel: null, alt: false, lampOff: true, vx: 0, vy: 0 } as unknown as Partial<Unit>); squad.units.push(t); this.twins.set(e, t);
    }
    const src = p.unit; t.x = e.x; t.y = e.y; t.netAim = e.ang; t.sword = !!src?.sword && !src.data.vehicle; t.alive = e.alive; (t as { hitPulse: number }).hitPulse = g.reduceFlash ? 0 : Math.min(1, e.hitFlash * 8); return t;
  }
}
