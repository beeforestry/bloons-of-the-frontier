// t197: the AI squadmates' heads. A bot plays through the same doors as a person: it steers its unit with a ManualCtl (same
// walking speed, magazine, reload, aim and damage rules as someone at the keyboard) and spends its own ★ through
// Overrun.action / buy, so it can never do anything a player can't. Host only, a few hundred microseconds per bot.
//   What to do (twice a second, first that applies): revive a fallen ally · back off when badly hurt · open a supply drop ·
//   buy (perks, stations, forge, gates, towers, tower upgrades) · stay with the team.
//   How to fight (every step): pick a visible bug, take a human moment to react, swing the aim onto it, fire in magazines,
//   and keep out of biting distance while doing so.
import type { Overrun, OvPlayer } from './Overrun';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { Tower } from '../entities/Tower';
import type { ManualCtl, Vec } from '../core/types';
import { FlowField } from './flow';
import { morroNav, type PathPt } from './nav';
import { rawH, standH, hasFine, CLIMB } from '../data/terrain';
import { FP_PERKS, Mag, perkCost, perkWhy } from '../fps/perks';
import { DOWN, OV_MAX_TOWERS, OV_SHOP, OV_STATIONS, ovStation, gateMid } from './data';

export const BOT = {
  /** seconds between decisions; seconds to notice a new target (min, extra); aim swing (rad/s) */
  think: 0.4, react: 0.22, reactVar: 0.2, swing: 9,
  /** chance a shot is on the bug at point-blank, what range and moving take off it, share of hits on the weak spot */
  aim: 0.93, aimFar: 0.3, aimMove: 0.07, head: 0.2,
  /** keep this far (m) from the nearest bug, healthy / badly hurt; "badly hurt" is under this share of health */
  keep: 7, keepHurt: 15, hurt: 0.35,
  /** how far (m) it lets the team get, and how far it goes for a supply drop / a shop */
  leash: 11, dropM: 60, shopM: 115,
  /** ★ it keeps in its pocket before opening gates */
  gateSpare: 1000,
} as const;
/** Perk order: stay alive, then hit harder. */
const PERK_ORDER = ['juggernaut', 'hollowpoint', 'fasthands', 'extmag', 'incendiary', 'sprintboost'];
const STATION_ORDER = ['ironhide', 'quickhand', 'secondwind', 'forge', 'fleetfoot'];
/** Towers it builds, best first for the money; it takes the first two it can pay for at random. */
const TOWER_ORDER = ['super_monkey', 'gatling_cherry_bomber', 'unsc_rail', 'repeater_gatling', 'star_emperor', 'unsc_autoturret', 'solar_pea_fusion'];

type Goal = { kind: 'revive' | 'back' | 'drop' | 'station' | 'upgrade' | 'follow'; at: Vec; id?: string; pid?: number; tower?: Tower };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const D = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

class Brain {
  unit: Unit | null = null; goal: Goal | null = null; target: Enemy | null = null;
  mag = new Mag(); lead: Vec | null = null;
  private thinkT = 0; private lookT = 0; private reactT = 0; private aim = 0; private lastCd = 0; private hit = true; private head = false;
  private flow: FlowField | null = null; private flowAt: Vec | null = null; private flowT = 0;
  private route: PathPt[] | null = null; private routeAt: Vec | null = null; private routeT = 0; private lost = 0;
  private stuckT = 0; private was: Vec = { x: 0, y: 0 }; private jink = 0; private jinkT = 0; private buildT = 0;
  /** places it couldn't get to: skipped for a while */
  private avoid = new Map<string, number>();
  bought: string[] = []; shots = 0;
  constructor(private ov: Overrun, readonly p: OvPlayer) {}
  private get g() { return this.ov.g; }
  private px(m: number) { return this.ov.px(m); }

  take(u: Unit) {
    this.unit = u; this.goal = null; this.target = null; this.route = null; this.flowAt = null; this.aim = 0; this.was = { x: u.x, y: u.y }; this.mag = new Mag();
    u.manual = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: this.p.pid }; u.possessedBy = this.p.pid; u.squad.manual = true;
  }

  step(dt: number) {
    const u = this.p.unit;
    if (this.p.role !== 'survivor' || !u?.alive) { this.unit = null; return; }
    if (u !== this.unit || !u.manual) this.take(u);
    const m = u.manual!; if (u.dropT > 0) { m.mx = m.my = 0; m.fire = false; return; }
    this.mag.set(u.data.vehicle ? '' : u.data.id, this.p.fp); this.mag.update(dt);
    if (m.fire && u.cooldown > this.lastCd) { this.mag.shot(); this.shots++; this.roll(u); } // the unit fired last step
    this.lastCd = u.cooldown;
    for (const [k, t] of this.avoid) if (t <= dt) this.avoid.delete(k); else this.avoid.set(k, t - dt);
    const threats = this.threats(u, this.px(18));
    if ((this.thinkT -= dt) <= 0) { this.thinkT = BOT.think * (0.8 + Math.random() * 0.4); this.goal = this.think(u, threats); this.act(u, threats); }
    this.fight(u, m, dt);
    this.walk(u, m, dt, threats);
  }

  // ------------------------------------------------------------------ what it can see
  private threats(u: Unit, r: number) {
    const out: { e: Enemy; d: number }[] = [];
    for (const e of this.g.enemies) if (e.alive && e.hunt && !e.ally) { const d = D(e, u) - this.px(this.ov.bodyM(e)); if (d < r) out.push({ e, d }); }
    return out.sort((a, b) => a.d - b.d);
  }
  private roll(u: Unit) {
    const t = this.target, k = t ? Math.min(1, D(t, u) / Math.max(1, u.range(this.g))) : 1;
    this.hit = Math.random() < BOT.aim - BOT.aimFar * k * k - (u.moving ? BOT.aimMove : 0); this.head = Math.random() < BOT.head;
  }
  private fight(u: Unit, m: ManualCtl, dt: number) {
    const g = this.g, R = u.range(g) * 1.1;
    if ((this.lookT -= dt) <= 0 || !this.target?.alive) {
      this.lookT = 0.25;
      let best: Enemy | null = null, bs = Infinity, looked = 0;
      const fallen = this.goal?.kind === 'revive' ? this.goal.at : null;
      const air = !!u.t(g).weapon.antiAir || !!u.t(g).weapon.hitsAir;
      const near = this.threats(u, R);
      for (const { e, d } of near) {
        if (e.data.flying && !air) continue;
        let s = d; if (e === this.target) s -= this.px(3); if (e.hp < e.maxHp * 0.35) s -= this.px(2);
        if (fallen) s += D(e, fallen) * 0.5; if (e.data.flying) s += this.px(2);
        if (s >= bs) continue; if (++looked > 8) break;
        if (!this.ov.canSee(u, e, 1.6, 0.8)) continue;
        bs = s; best = e;
      }
      if (best !== this.target) { this.target = best; this.reactT = BOT.react + Math.random() * BOT.reactVar; this.roll(u); }
    }
    const t = this.target; this.reactT = Math.max(0, this.reactT - dt);
    const want = t ? Math.atan2(t.y - u.y, t.x - u.x) : Math.hypot(m.mx, m.my) > 0.1 ? Math.atan2(m.my, m.mx) : this.aim, off = wrap(want - this.aim);
    this.aim = wrap(this.aim + Math.sign(off) * Math.min(Math.abs(off), BOT.swing * dt));
    if (!t && this.mag.on && this.mag.left < this.mag.size * 0.5) this.mag.reload(); // tops up when nothing is around
    const on = !!t && Math.abs(wrap(want - this.aim)) < 0.12 && this.reactT <= 0 && this.mag.canFire();
    m.fire = on; m.aim = this.aim + (on && !this.hit ? (this.head ? 0.09 : -0.09) : 0);
    m.target = on && this.hit ? t : null; m.zone = this.head ? 'head' : 'body';
    m.reach = t ? D(t, u) + this.px(3) : undefined; m.assist = 0; // no free auto-aim on a miss
  }

  // ------------------------------------------------------------------ what to do
  private skip(key: string) { return (this.avoid.get(key) ?? 0) > 0; }
  private think(u: Unit, thr: { e: Enemy; d: number }[]): Goal {
    const ov = this.ov, p = this.p, hurt = u.health.frac < BOT.hurt, close = thr.length ? thr[0].d : Infinity;
    // someone is down: the closest free squadmate goes
    let fallen: OvPlayer | null = null, fd = Infinity;
    for (const q of ov.downed()) {
      const at = { x: q.bodyX, y: q.bodyY }, d = D(u, at); if (this.skip('r' + q.pid) || (q.reviver >= 0 && q.reviver !== p.pid)) continue;
      if (ov.survivors().some((o) => o !== p && o.bot && o.unit?.alive && ov.brains?.of(o)?.goal?.pid === q.pid && D(o.unit, at) <= d)) continue;
      if (d < fd) { fd = d; fallen = q; }
    }
    if (fallen && !(hurt && close < this.px(5) && fd > this.px(DOWN.reviveM + 2))) return { kind: 'revive', at: { x: fallen.bodyX, y: fallen.bodyY }, pid: fallen.pid };
    const lead = this.leader(u);
    if (hurt && close < this.px(BOT.keepHurt)) return { kind: 'back', at: lead };
    const d = ov.drop;
    if (d && !this.skip('drop') && D(d, u) < this.px(BOT.dropM) && !ov.survivors().some((o) => o !== p && o.unit?.alive && D(o.unit, d) < D(u, d) * (o.bot ? 1 : 1.3))) return { kind: 'drop', at: d, id: 'drop' };
    const calm = close > this.px(12);
    if (ov.hiveRounds && (calm || ov.restT > 0)) { const s = this.station(u); if (s) return s; }
    if (calm) { const t = this.upgradable(u); if (t) return { kind: 'upgrade', at: t, tower: t }; }
    return { kind: 'follow', at: lead };
  }
  /** Where the team is: a spot of its own around the first human standing, else around whoever is still up. */
  private leader(u: Unit): Vec {
    const ov = this.ov, L = ov.survivors().find((q) => !q.bot && q.unit?.alive)?.unit ?? ov.survivors().find((q) => q !== this.p && q.unit?.alive && q.pid < this.p.pid)?.unit;
    if (!L) return this.lead ?? (this.lead = { x: u.x, y: u.y });
    this.lead = { x: L.x, y: L.y };
    const a = (this.p.pid % 10) * 2.4 + 0.8, r = this.px(5), q = { x: L.x + Math.cos(a) * r, y: L.y + Math.sin(a) * r };
    return this.g.walkable(q.x, q.y) && Math.abs(standH(this.g.map, q.x, q.y) - standH(this.g.map, L.x, L.y)) < 1 ? q : this.lead;
  }
  private station(u: Unit): Goal | null {
    const ov = this.ov, p = this.p; let gate: Goal | null = null;
    for (const id of STATION_ORDER) {
      const st = ovStation(id)!, s = ov.stations.find((x) => x.id === id); if (!s || this.skip(id)) continue;
      const c = ov.stationCost(p, st); if (!isFinite(c) || p.points < c) continue;
      if (D(s, u) < this.px(BOT.shopM)) return { kind: 'station', at: s, id };
    }
    // what's left lies behind a gate: open one for the team, with ★ to spare
    if (ov.round >= 3 && OV_STATIONS.some((s) => this.skip(s.id))) for (const gt of ov.closedGates()) if (p.points >= gt.cost + BOT.gateSpare && !this.skip(gt.id)) {
      const [x, y] = gateMid(gt), d = D({ x, y }, u); if (d < this.px(BOT.shopM) && (!gate || d < D(gate.at, u))) gate = { kind: 'station', at: { x, y }, id: gt.id };
    }
    return gate;
  }
  /** One of its towers worth raising now (it alternates between building and raising). */
  private upgradable(u: Unit): Tower | null {
    const ov = this.ov, p = this.p, mine = this.g.towers.filter((t) => t.alive && !t.disabled && t.owner === p.pid);
    if (!mine.length || (mine.length < 3 && p.towers < OV_MAX_TOWERS)) return null;
    let best: Tower | null = null, bc = Infinity;
    for (const t of mine) { const c = t.nextTier ? ov.towerUpCost(t) : Infinity; if (c < bc && c <= p.points && D(t, u) < this.px(40) && !this.skip('t' + t.uid)) { bc = c; best = t; } }
    return best;
  }
  private note(what: string) { this.bought.push(what); if (this.bought.length > 60) this.bought.shift(); }
  /** What it can do from where it stands: revive, open, buy, build. */
  private act(u: Unit, thr: { e: Enemy; d: number }[]) {
    const ov = this.ov, p = this.p, G = this.goal!;
    if (G.kind === 'revive') { if (ov.downedNear(u)?.pid === G.pid && ov.player(G.pid!)!.reviver !== p.pid) ov.startRevive(p, G.pid!); return; }
    if (G.kind === 'drop' || G.kind === 'station') {
      if (ov.stationNear(u)?.id === G.id) { const c = G.id!; if (!ov.buy(p, c)) this.note(c); else this.avoid.set(c, 15); this.goal = null; this.thinkT = 0.1; }
      if (this.goal) return;
    }
    if (G.kind === 'upgrade' && G.tower) {
      if (D(G.tower, u) - this.g.towerRadius(G.tower.data.id) < this.px(8)) { const why = ov.action(p.pid, 'upgrade', { uid: G.tower.uid, b: Math.random() < 0.5 ? 1 : 0 }); if (why) this.avoid.set('t' + G.tower.uid, 20); else this.note('up:' + G.tower.data.id); }
      return;
    }
    // perks (when the shop is open to it) and towers take turns, so neither starves the other
    if (u.data.vehicle || !perkWhy(ov, p)) {
      const next = u.data.vehicle ? undefined : PERK_ORDER.find((id) => !p.fp.includes(id) && FP_PERKS.some((f) => f.id === id));
      if (next && p.fp.length <= p.towers) { if (p.points >= perkCost(ov, next) && !ov.action(p.pid, 'perk', { id: next })) this.note(next); return; } // or saves up for it
    }
    if ((this.buildT -= BOT.think) <= 0 && p.towers < OV_MAX_TOWERS && (!thr.length || thr[0].d > this.px(7))) this.build(u);
  }
  private build(u: Unit) {
    const ov = this.ov, p = this.p, can = TOWER_ORDER.map((id) => OV_SHOP.find((s) => s.id === id)!).filter((s) => s && ov.shopCost(s) <= p.points);
    if (!can.length) return;
    this.buildT = 4;
    const id = can[Math.floor(Math.random() * Math.min(2, can.length))].id, base = this.lead ?? u, h = standH(this.g.map, u.x, u.y);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.283, r = this.px(4 + Math.random() * 6), at = { x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r };
      if (Math.abs(standH(this.g.map, at.x, at.y) - h) > 1.2 || !this.open(at)) continue; // never plug a stair or a doorway
      if (ov.stations.some((s) => D(s, at) < this.px(5)) || ov.downed().some((q) => Math.hypot(q.bodyX - at.x, q.bodyY - at.y) < this.px(3)) || ov.survivors().some((q) => q.unit && D(q.unit, at) < this.px(2.5))) continue;
      if (!ov.action(p.pid, 'place', { id, ...at })) { this.note('tower:' + id); return; }
    }
  }
  /** Open, level ground 3 m around a point. */
  private open(at: Vec) {
    const g = this.g, h = standH(g.map, at.x, at.y);
    for (let k = 0; k < 8; k++) { const x = at.x + Math.cos(k * 0.785) * this.px(3), y = at.y + Math.sin(k * 0.785) * this.px(3); if (!g.walkable(x, y) || Math.abs(standH(g.map, x, y) - h) > 0.8) return false; }
    return true;
  }

  // ------------------------------------------------------------------ getting around
  /** Can it step that way (walls, gates, El Morro's slope rule: the same checks as a first-person player)? */
  private free(u: Unit, a: number, m = CLIMB.ahead) {
    const g = this.g, L = this.px(m), x = u.x + Math.cos(a) * L, y = u.y + Math.sin(a) * L;
    if (!g.walkable(x, y, u.x, u.y) || this.ov.gateBlocks(u.x, u.y, x, y)) return false;
    if (g.map.id !== 'morro' || !hasFine(g.map)) return true;
    const n = Math.max(1, Math.round(m / CLIMB.ahead)); let h = standH(g.map, u.x, u.y);
    for (let i = 1; i <= n; i++) { const q = standH(g.map, u.x + (x - u.x) * i / n, u.y + (y - u.y) * i / n), d = q - h; if (d > CLIMB.maxSlope * CLIMB.ahead || -d > CLIMB.maxDrop * CLIMB.ahead) return false; h = q; }
    return true;
  }
  /** Heading towards a point round the obstacles; null = no way there. */
  private heading(u: Unit, at: Vec, dt: number): number | null {
    const ov = this.ov, g = this.g, straight = Math.atan2(at.y - u.y, at.x - u.x), nav = g.map.id === 'morro' ? morroNav() : null;
    if (nav) {
      this.routeT -= dt;
      if (!this.routeAt || this.routeT <= 0 || D(this.routeAt, at) > this.px(3)) {
        this.routeT = 0.8; this.routeAt = { x: at.x, y: at.y };
        const r = nav.path(u.x, u.y, rawH(g.map, u.x, u.y), at.x, at.y, rawH(g.map, at.x, at.y));
        let from: Vec = u, shut = false; for (const q of r ?? []) { if (this.crosses(from, q)) shut = true; from = q; }
        this.route = shut ? null : r;
      }
      const r = this.route; if (!r) return D(u, at) < this.px(6) ? straight : null;
      while (r.length > 1 && D(r[0], u) < this.px(0.8)) r.shift();
      return Math.atan2(r[0].y - u.y, r[0].x - u.x);
    }
    const f = ov.flow; if (!f?.ready) return straight;
    if (f.clear(u.x, u.y, at.x, at.y) && !this.crosses(u, at)) return straight;
    const own = (this.flow ??= new FlowField(g.map.width, g.map.height, this.px(2)));
    if ((this.flowT -= dt) <= 0 || !this.flowAt || D(this.flowAt, at) > this.px(4)) {
      this.flowT = 0.8; this.flowAt = { x: at.x, y: at.y }; own.pass = f.pass; // the ground is the hive's own map of it
      own.flood([at], ov.layout ? (ax, ay, bx, by) => ov.gateBlocks(ax, ay, bx, by) : undefined);
    }
    return own.dir(u.x, u.y) ?? (D(u, at) < this.px(6) ? straight : null);
  }
  /** Does the straight leg a -> b go through a closed gate? */
  private crosses(a: Vec, b: Vec) {
    if (!this.ov.layout || !this.ov.closedGates().length) return false;
    const n = Math.max(1, Math.ceil(D(a, b) / this.px(0.6)));
    for (let i = 0; i < n; i++) if (this.ov.gateBlocks(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n, a.x + (b.x - a.x) * (i + 1) / n, a.y + (b.y - a.y) * (i + 1) / n)) return true;
    return false;
  }
  private walk(u: Unit, m: ManualCtl, dt: number, thr: { e: Enemy; d: number }[]) {
    const G = this.goal, hurt = u.health.frac < BOT.hurt, stop = () => { m.mx = m.my = 0; m.sprint = false; this.stuckT = 0; this.was = { x: u.x, y: u.y }; };
    const near = thr.length ? thr[0].d : Infinity, gd = G ? D(u, G.at) : 0;
    const reach = this.px(!G ? 1 : G.kind === 'revive' ? 1.2 : G.kind === 'drop' ? 2 : G.kind === 'station' ? 1.6 : G.kind === 'upgrade' ? 7 : 3);
    const reviving = G?.kind === 'revive' && this.ov.player(G.pid!)?.reviver === this.p.pid;
    if (reviving) { stop(); return; } // stays by the body and keeps shooting
    const errand = !!G && G.kind !== 'follow' && G.kind !== 'back';
    let head: number | null = null;
    if (G && gd > reach && (errand || gd > this.px(BOT.leash) || near > this.px(BOT.keep))) {
      head = this.heading(u, G.at, dt);
      if (head == null) { if ((this.lost += dt) > 1.5) { this.lost = 0; const k = G.kind === 'revive' ? 'r' + G.pid : G.tower ? 't' + G.tower.uid : G.id; if (k) this.avoid.set(k, 20); this.thinkT = 0; } } else this.lost = 0;
    }
    // bugs near: score a ring of directions by the room they leave, and by the way it wants to go
    const keep = this.px(hurt ? BOT.keepHurt : G?.kind === 'revive' ? 2.5 : errand ? 4 : BOT.keep);
    if (near < keep) {
      const step = this.px(3); let bs = -Infinity, ba: number | null = null;
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6 + 0.13; if (!this.free(u, a, 1.35)) continue;
        const x = u.x + Math.cos(a) * step, y = u.y + Math.sin(a) * step; let room = Infinity, sum = 0;
        for (const t of thr.slice(0, 8)) { const d = Math.hypot(t.e.x - x, t.e.y - y) / this.px(1); room = Math.min(room, d); sum += 1 / Math.max(1, d); }
        let s = Math.min(room, 14) - sum * 2.5; if (head != null) s += Math.cos(a - head) * (errand ? 4 : 1.5);
        else if (this.lead) s -= Math.max(0, Math.hypot(this.lead.x - x, this.lead.y - y) / this.px(1) - BOT.leash) * 0.4;
        if (!this.free(u, a, 2.7)) s -= 3; // a dead end two steps on
        if (s > bs) { bs = s; ba = a; }
      }
      if (ba != null) head = ba;
    }
    if (head == null) { stop(); return; }
    // slide round whatever is right in front; a stuck bot tries another way for a moment
    this.jinkT = Math.max(0, this.jinkT - dt); if (this.jinkT > 0) head += this.jink;
    let a: number | null = null; for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) if (this.free(u, head + off)) { a = head + off; break; }
    if (a == null) { m.mx = m.my = 0; } else { m.mx = Math.cos(a); m.my = Math.sin(a); }
    m.sprint = !u.data.vehicle && ((near > this.px(10) && gd > this.px(8)) || (hurt && near < this.px(5)) || (G?.kind === 'revive' && near > this.px(4)));
    if (m.sprint && !(near > this.px(10))) m.fire = false; // running for it
    if ((this.stuckT += dt) > 1) {
      if (D(u, this.was) < this.px(0.5)) { this.jink = (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random()); this.jinkT = 0.7; this.routeT = 0; }
      this.stuckT = 0; this.was = { x: u.x, y: u.y };
    }
  }
}

export class BotBrains {
  off = false; private heads = new Map<number, Brain>();
  /** ms spent per step, smoothed (tests) */
  ms = 0;
  constructor(private ov: Overrun) {}
  of(p: OvPlayer) { return this.heads.get(p.pid); }
  step(dt: number) {
    const t0 = performance.now();
    for (const p of this.ov.players) {
      if (!p.bot) continue;
      let b = this.heads.get(p.pid); if (!b) { b = new Brain(this.ov, p); this.heads.set(p.pid, b); }
      if (this.off) { const u = p.unit; if (u?.alive) { if (!u.manual) b.take(u); const m = u.manual!; m.mx = m.my = 0; m.fire = false; } continue; }
      b.step(dt);
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.02;
  }
  info() { return [...this.heads.values()].map((b) => ({ pid: b.p.pid, goal: b.goal?.kind ?? null, id: b.goal?.id ?? null, target: b.target?.alive ? b.target.data.id : null, mag: b.mag.left, shots: b.shots, bought: [...b.bought], ms: +this.ms.toFixed(3) })); }
}
