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
import type { Launcher, ManualCtl, Vec } from '../core/types';
import { ROCKET } from '../data/units';
import { FlowField } from './flow';
import { seen } from '../systems/TargetingSystem';
import { standH, floorH, hasFine, CLIMB, roofOf, inRoof, type Roof } from '../data/terrain';
import { FP_PERKS, Mag, perkCost, perkWhy } from '../fps/perks';
import { SWINGS } from '../data/melee';
import { BOW } from '../data/arms';
const STAB_M = SWINGS.stab.reach - 0.8;
import { SURV, BOT_RICH, BOT_TOWERS, DOWN, OV_GATES, OV_SHOP, ovStation, gateMid, ovUnit } from './data';

export const BOT = {
  /** seconds between decisions; seconds to notice a new target (min, extra); aim swing (rad/s) */
  think: 0.4, react: 0.28, reactVar: 0.2, swing: 8,
  /** extra time to notice a bug outside its view (rad off its aim, s) */
  view: 0.9, behind: 0.25,
  /** chance a shot is on the bug at point-blank, what range and moving take off it, share of hits on the weak spot */
  aim: 0.85, aimFar: 0.28, aimMove: 0.07, head: 0.2,
  /** keep this far (m) from the nearest bug, healthy / badly hurt; "badly hurt" is under this share of health */
  keep: 7, keepHurt: 15, hurt: 0.35,
  /** how far (m) it lets the team get, and how far it goes for a supply drop / a shop */
  leash: 11, dropM: 60, /** t302: seconds a crate is left to the people nearer to it */ dropWait: 10, shopM: 115, strayM: 35,
  /** the longest walk (m) to a shop: any time / one bot at a time, while the rest hold */
  walkM: 130, tripM: 270,
  /** ★ it keeps in its pocket after opening a gate, and from which round on it opens them */
  /** El Morro: grid cells the team's path-finding looks at per step */
  cells: 900,
  gateSpare: 500, gateRound: 3,
  /** s it saves up for the next perk when there's no safe moment to buy one, before it spends on towers instead */
  saveT: 40,
  /** timed match: with this many seconds left it stops saving */
  spendT: 80,
  /** timed match: towers standing before it saves up for a perk */
  line: 5,
  /** t214 knights: how far they go for a bug, how far from the team, and when they fall back (share of health) */
  charge: 13, stray: 9, spent: 0.25,
} as const;
/** Perk order: stay alive, then hit harder. */
const PERK_ORDER = ['juggernaut', 'hollowpoint', 'fasthands', 'extmag', 'incendiary', 'sprintboost'];
const STATION_ORDER = ['quickhand', 'ironhide', 'secondwind', 'forge', 'fleetfoot'], CORE = ['quickhand', 'ironhide'];
/** Towers it builds, best first for the money; it takes the first two it can pay for at random. */
const TOWER_ORDER = ['super_monkey', 'gatling_cherry_bomber', 'unsc_rail', 'repeater_gatling', 'star_emperor', 'unsc_autoturret'];
/** Gates in the order they pay off: the plaza first, then the ramp (the short way to the forge). */
const GATE_ORDER = ['g_stair', 'g_ramp', 'g_sally'];

export type Goal = { kind: 'revive' | 'back' | 'drop' | 'station' | 'upgrade' | 'follow'; at: Vec; id?: string; pid?: number; tower?: Tower };
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const D = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** El Morro on foot: a 0.5 m grid with the first-person climb rule (the same one that stops a person at a wall), filled in as
 *  it's needed. The bugs' navmesh is cut in two at the narrow Bastion Stair, so a bot steering by it never left the bastion. */
class Ground {
  readonly cell: number; readonly cols: number; readonly rows: number;
  private h: Float32Array; private ok: Uint8Array; private gates: { x0: number; y0: number; x1: number; y1: number }[] = [];
  /** cells the whole team may still look at this step: keeps the thinking cheap */
  budget = 0;
  /** bumped when a gate opens */
  ver = 0; private open = -1;
  /** station / gate id -> the spot to stand on, for those the team can walk to from its start */
  spots = new Map<string, Vec>(); ready = false; private scan: Field | null = null; private home: Field | null = null; private best = new Map<string, number>();
  /** t209: the roof over the sally port: its cells come after the grid's own (`base` on), because the tunnel has the same x / y */
  base = 0; private roof: (Roof & { i: number; j: number; w: number; n: number }) | null = null; private up = new Map<Unit, boolean>();
  constructor(readonly ov: Overrun) {
    const m = ov.g.map; this.cell = ov.px(0.5); this.cols = Math.ceil(m.width / this.cell); this.rows = Math.ceil(m.height / this.cell);
    this.base = this.cols * this.rows; const r = roofOf(m), c = this.cell;
    if (r) { const i = Math.ceil(r.x0 / c - 0.5), j = Math.ceil(r.y0 / c - 0.5), w = Math.floor(r.x1 / c - 0.5) - i + 1; this.roof = { ...r, i, j, w, n: w * (Math.floor(r.y1 / c - 0.5) - j + 1) }; }
    this.h = new Float32Array(this.size).fill(NaN); this.ok = new Uint8Array(this.size);
  }
  get size() { return this.base + (this.roof?.n ?? 0); }
  /** The roof's cell above grid cell k (-1 = no roof there). */
  private above(k: number) { const R = this.roof; if (!R || k < 0) return -1; const i = k % this.cols - R.i, j = ((k / this.cols) | 0) - R.j; return i >= 0 && i < R.w && j >= 0 && j * R.w + i < R.n ? this.base + j * R.w + i : -1; }
  /** The grid cell a (roof) cell lies over. */
  private under(k: number) { const R = this.roof!, q = k - this.base; return q < 0 ? k : (R.j + ((q / R.w) | 0)) * this.cols + R.i + q % R.w; }
  /** Who is over and who is under the roof: whoever walks up to it from the deck is on top. */
  private levels() { const R = this.roof, m = this.ov.g.map; if (!R) return; for (const p of this.ov.players) { const u = p.unit; if (u?.alive && !inRoof(R, u.x, u.y)) this.up.set(u, floorH(m, u.x, u.y) > R.h - 2); } }
  /** At a spot on / under the roof: the level of the survivor nearest to it. */
  private over(p: Vec) { let up = false, bd = Infinity; for (const q of this.ov.players) { const u = q.unit; if (!u?.alive) continue; const d = D(u, p); if (d < bd) { bd = d; up = this.up.get(u) ?? false; } } return up; }
  /** Is that one up on the roof? */
  onTop(u: Unit) { return !!this.roof && inRoof(this.roof, u.x, u.y) && !!this.up.get(u); }
  /** Standing height at a point, on that level. */
  heightAt(x: number, y: number) { const R = this.roof; return R && inRoof(R, x, y) && this.over({ x, y }) ? R.h : floorH(this.ov.g.map, x, y); }
  at(p: Vec) { const i = Math.floor(p.x / this.cell), j = Math.floor(p.y / this.cell), k = i < 0 || j < 0 || i >= this.cols || j >= this.rows ? -1 : j * this.cols + i, a = this.above(k); return a >= 0 && this.over(p) ? a : k; }
  /** The cells next to k: on the roof they are roof cells; next to it, both levels (`step` knows which one you get to). */
  near(k: number): number[] {
    const top = k >= this.base, g = this.under(k), C = this.cols, i = g % C, out: number[] = [];
    for (const q of [i > 0 ? g - 1 : -1, i < C - 1 ? g + 1 : -1, g - C, g + C < this.base ? g + C : -1]) { if (q < 0) continue; const a = this.above(q); if (top) out.push(a >= 0 ? a : q); else { out.push(q); if (a >= 0 && this.above(k) < 0) out.push(a); } }
    return out;
  }
  /** The solid cell under someone (they may be leaning on a wall). */
  stood(p: Vec) { const k = this.at(p); if (k < 0 || k >= this.base || this.stand(k)) return k; for (let r = 1; r <= 2; r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const q = k + j * this.cols + i; if (q >= 0 && q < this.base && this.stand(q)) return q; } return k; }
  x(k: number) { return (this.under(k) % this.cols + 0.5) * this.cell; }
  y(k: number) { return (((this.under(k) / this.cols) | 0) + 0.5) * this.cell; }
  height(k: number) { const h = this.h[k]; return h === h ? h : (this.h[k] = k >= this.base ? this.roof!.h : floorH(this.ov.g.map, this.x(k), this.y(k))); }
  /** Solid ground? Towers and parked cars come and go: it walks round those on the spot. */
  stand(k: number): boolean {
    if (k >= this.base) return true; if (this.ov.g.tunnels.list.length && this.ov.g.tunnels.ramp(this.x(k), this.y(k))) return false; if (this.ok[k]) return this.ok[k] !== 2;
    const g = this.ov.g, x = this.x(k), y = this.y(k), r = this.ov.px(3.5);
    if (g.walkable(x, y)) {
      const h = this.height(k), C = this.cols, m = CLIMB.maxSlope * CLIMB.ahead; let lip = false;
      for (const q of [k - 1, k + 1, k - C, k + C, k - C - 1, k - C + 1, k + C - 1, k + C + 1]) if (q >= 0 && q < this.base && Math.abs(this.height(q) - h) > m) { lip = true; break; }
      this.ok[k] = lip ? 3 : 1; return true;
    }
    if (g.towers.some((t) => t.alive && Math.abs(t.x - x) < r && Math.abs(t.y - y) < r) || g.parked.some((t) => Math.abs(t.x - x) < r && Math.abs(t.y - y) < r)) return true;
    this.ok[k] = 2; return false;
  }
  /** Right at the lip of a wall or a drop, where the climb rule can hold you on every side: a way of last resort. */
  lip(k: number) { return k >= 0 && this.stand(k) && this.ok[k] === 3; }
  /** Can a person step from cell a to the cell b next to it? */
  step(a: number, b: number): boolean {
    if (!this.stand(b)) return false;
    const d = this.height(b) - this.height(a); if (d > CLIMB.maxSlope * CLIMB.ahead) return false; // t209: down is always open: it jumps
    if (d < -2 && a < this.base && b < this.base && this.above(b) >= 0) return false; // from the deck you step onto the roof, not under it
    if (!this.gates.length || (a >= this.base && b >= this.base)) return true; // on the roof you pass over a barricade
    const x = this.x(b), y = this.y(b); for (const q of this.gates) if (x > q.x0 && x < q.x1 && y > q.y0 && y < q.y1) return !this.ov.gateBlocks(this.x(a), this.y(a), x, y);
    return true;
  }
  /** A straight walk from a to b, every step allowed? */
  line(a: Vec, b: Vec): boolean {
    const n = Math.ceil(D(a, b) / (this.cell * 0.8)); let k = this.at(a); if (k < 0) return false;
    for (let i = 1; i <= n; i++) { const q = this.at({ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }); if (q < 0) return false; if (q !== k && (!this.step(k, q) || this.lip(q))) return false; k = q; }
    return true;
  }
  /** Ground it can walk back to the team's start from. The rest are gutters and ledges you slip into and can't climb out of. */
  safe(k: number) { return !this.home || !!this.home.d[k] || !!this.scan?.d[k]; }
  /** Keep that ground and the list of shops within reach up to date (a slice per step, again after each gate). */
  update() {
    this.levels();
    const ov = this.ov, L = ov.layout, m = ov.g.map;
    if (this.open !== ov.gatesOpen.length) {
      this.open = ov.gatesOpen.length; this.ver++; this.ready = false; const r = this.ov.px(2);
      this.gates = ov.closedGates().map((q) => ({ x0: Math.min(q.a[0], q.b[0]) - r, y0: Math.min(q.a[1], q.b[1]) - r, x1: Math.max(q.a[0], q.b[0]) + r, y1: Math.max(q.a[1], q.b[1]) + r }));
      const at = L?.start ?? m.rally ?? [m.hq[0] - 300, m.hq[1]];
      this.scan = new Field(this); this.scan.start({ x: at[0], y: at[1] }); this.best.clear();
    }
    const f = this.scan, left = Math.max(300, this.budget); this.budget = BOT.cells; if (!f) return;
    const r = ov.px(2.6), more = f.grow(left, null, (k) => {
      const x = this.x(k), y = this.y(k); for (const s of ov.stations) if (Math.abs(s.x - x) < r && Math.abs(s.y - y) < r && !this.lip(k)) {
        const d = Math.hypot(s.x - x, s.y - y); if (s.id.startsWith('g_') && ov.stDist(s, { x, y }) < ov.px(0.8)) continue; // in front of the barrier, not in it
        if (d < Math.min(r, this.best.get(s.id) ?? Infinity)) { this.best.set(s.id, d); this.spots.set(s.id, { x, y }); }
      }
    });
    if (!more) { this.home = f; f.shut(); this.scan = null; this.ready = true; }
  }
}
/** Walking distances (cells) to one place, grown a slice at a time until they reach whoever asked. Lips count eightfold. */
class Field {
  readonly d: Uint16Array; to: Vec = { x: 0, y: 0 }; ver = -1; done = false; /** went everywhere it could */ all = false;
  /** open ground and lips: two queues, each in order of distance */
  private q: number[] = []; private lips: number[] = []; private i = 0; private j = 0;
  constructor(private G: Ground) { this.d = new Uint16Array(G.size); }
  /** `m`: anywhere within this many metres will do; else the ground nearest to it */
  start(to: Vec, m = 0) {
    const G = this.G; for (const k of this.q) this.d[k] = 0; for (const k of this.lips) this.d[k] = 0;
    this.shut(); this.to = { x: to.x, y: to.y }; this.ver = G.ver; this.done = this.all = false;
    const c = G.at(to); if (c < 0) { this.done = this.all = true; return; }
    if (c >= G.base) { this.d[c] = 1; this.q.push(c); return; } // someone on the roof
    const n = Math.round(m * 2);
    for (let r = 0; r <= Math.max(6, n) && (r <= n || !this.q.length); r++) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; const k = c + j * G.cols + i; if (r <= n && Math.hypot(i, j) > n) continue; if (k > 0 && k < G.base && G.stand(k) && !G.lip(k)) { this.d[k] = 1; this.q.push(k); } }
  }
  /** Drop the queues (the distances stay). */
  shut() { this.q = []; this.lips = []; this.i = this.j = 0; }
  /** Up to n more cells, or until `from` is well inside. false = finished. */
  grow(n: number, from: number | null, visit?: (k: number) => void): boolean {
    const { G, d, q, lips } = this;
    while (n-- > 0) {
      const a = q[this.i], b = lips[this.j], k = b === undefined || (a !== undefined && d[a] <= d[b]) ? a : b;
      if (k === undefined || this.i > 400000 || d[k] > 60000) { this.done = this.all = true; return false; }
      if (from != null && d[from] && d[k] > d[from] + 12) { this.done = true; return false; }
      if (k === a) this.i++; else this.j++;
      visit?.(k); for (const b of G.near(k)) this.add(k, b);
    }
    return true;
  }
  private add(k: number, b: number) { if (this.d[b] || !this.G.stand(b) || !this.G.step(b, k)) return; const lip = this.G.lip(b); this.d[b] = this.d[k] + (lip ? 8 : 1); (lip ? this.lips : this.q).push(b); }
  /** The way from u: a point a few steps down the field it can walk straight to. */
  next(u: Vec): Vec | null { // cells start at 1
    const { G, d } = this; let k = G.at(u); if (k < 0) return null;
    if (!d[k]) return null;
    let to: Vec | null = null;
    for (let n = 1; n <= 16; n++) {
      let b = k; for (const q of G.near(k)) if (d[q] && d[q] < d[b] && G.step(k, q)) b = q;
      if (b === k) break; k = b;
      if (n < 3 || n % 3 === 1) { const p = { x: G.x(k), y: G.y(k) }; if (n > 2 && !G.line(u, p)) break; to = p; }
    }
    return to ?? this.to;
  }
}

/** `autopilot.ts` builds a person's stand-in on it. */
export class Brain {
  /** m: how far it lets the team get, how far past that it follows a bug with a sword, and the room it keeps from bugs */
  protected leash: number = BOT.leash; protected stray: number = BOT.stray; protected keep: number = BOT.keep; protected keepHurt: number = BOT.keepHurt;
  unit: Unit | null = null; goal: Goal | null = null; target: Enemy | null = null;
  mag = new Mag(); lead: Vec | null = null;
  private thinkT = 0; private lookT = 0; private reactT = 0; protected aim = 0; private lastCd = 0; private hit = true; private head = false;
  private flow: FlowField | null = null; private flowAt: Vec | null = null; private flowT = 0;
  private field: Field | null = null; private draft: Field | null = null; private wayT = 0; private way: number | null = null; private lost = 0; private adrift = 0;
  /** t237: it sees most of them coming, not all */
  private dodges(u: Unit) { const w = this.ov.powers.warns[this.ov.powers.warns.length - 1]; const l = w ? null : this.ov.powers.lobs.find((q) => q.k === 'rock' && !q.back); return (!!w && (u.uid * 7 + w.e.uid + w.e.ov.bites) % 5 > 0) || (!!l && (u.uid * 7 + l.id) % 5 > 0) || (!!(this.ov.g.levi.marks().length || this.ov.g.drakes.marks().length) && (u.uid * 7 + Math.floor(this.ov.g.time / 3)) % 6 > 0); }
  private built = 0; private cramped = 0; private saving = 0;
  private early = 20; private stuckT = 0; private was: Vec = { x: 0, y: 0 }; private jink = 0; private jinkT = 0; private buildT = 0;
  /** places it couldn't get to: skipped for a while */
  private avoid = new Map<string, number>();
  bought: string[] = []; shots = 0; private guardT = 0; private foe: Enemy | null = null;
  constructor(protected ov: Overrun, readonly p: OvPlayer, protected ground: () => Ground | null) {}
  protected get g() { return this.ov.g; }
  protected px(m: number) { return this.ov.px(m); }

  take(u: Unit) {
    this.unit = u; this.goal = null; this.target = null; this.way = null; this.wayT = 0; this.flowAt = null; this.aim = 0; this.was = { x: u.x, y: u.y }; this.mag = new Mag();
    u.manual = { aim: 0, fire: false, target: null, mx: 0, my: 0, pid: this.p.pid }; u.possessedBy = this.p.pid; u.squad.manual = true;
  }

  step(dt: number) {
    const u = this.p.unit;
    if (this.p.role !== 'survivor' || !u?.alive) { this.unit = null; return; }
    if (u !== this.unit || !u.manual) this.take(u);
    const m = u.manual!; if (u.dropT > 0) { m.mx = m.my = 0; m.fire = false; return; }
    this.mag.set(u.data.vehicle || u.alt ? '' : u.data.id, this.p.fp); this.mag.update(dt);
    if (m.fire && u.cooldown > this.lastCd) { this.mag.shot(); this.shots++; this.roll(u); } // the unit fired last step
    this.lastCd = u.cooldown;
    for (const [k, t] of this.avoid) if (t <= dt) this.avoid.delete(k); else this.avoid.set(k, t - dt);
    const threats = this.threats(u, this.px(18));
    if ((this.thinkT -= dt) <= 0) { this.thinkT = BOT.think * (0.8 + Math.random() * 0.4); this.goal = this.think(u, threats); this.act(u, threats); }
    if (this.g.melee.armed(u)) this.duel(u, m, dt, threats); else { this.foe = null; this.fight(u, m, dt); }
    this.walk(u, m, dt, threats.filter((q) => (!q.e.data.vine || q.e.data.vine === 'bomb') && !q.e.data.nest)); // t244: nobody runs from a fence or a nest
  }

  // ------------------------------------------------------------------ what it can see
  protected threats(u: Unit, r: number) {
    const out: { e: Enemy; d: number }[] = [];
    for (const e of this.g.enemies) if (e.alive && e.hunt && !e.ally && (!e.mir || this.g.mirrors.fair(e))) { const d = D(e, u) - this.px(this.ov.bodyM(e)); if (d < r) out.push({ e, d }); }
    return out.sort((a, b) => a.d - b.d);
  }
  private roll(u: Unit) {
    const t = this.target, k = t ? Math.min(1, D(t, u) / Math.max(1, u.range(this.g))) : 1;
    this.hit = Math.random() < BOT.aim - BOT.aimFar * k * k - (u.moving ? BOT.aimMove : 0); this.head = Math.random() < BOT.head;
  }
  private fight(u: Unit, m: ManualCtl, dt: number) {
    const g = this.g, L = u.t(g).launcher, e0 = L && u.rocketT <= 0 && u.volley <= 0 ? this.target : null; // the launcher: up when it is loaded and what he aims at is worth six rockets, down again when they are gone
    if (L) m.alt = u.volley > 0 || (!!e0?.alive && (m.alt || this.worth(u, e0, L)));
    const R = u.range(g, L && m.alt ? L.range : undefined) * 1.1;
    if ((this.lookT -= dt) <= 0 || !this.target?.alive) {
      this.lookT = 0.25;
      let best: Enemy | null = null, bs = Infinity, looked = 0;
      const fallen = this.goal?.kind === 'revive' ? this.goal.at : null;
      const air = !!u.t(g).weapon.antiAir || !!u.t(g).weapon.hitsAir;
      const near = this.threats(u, R);
      for (const { e, d } of near) {
        if ((e.data.flying && !air) || !seen(e, u)) continue; // (t286: nobody fires blind into the Beekeeper's smoke)
        let s = d; if (e === this.target) s -= this.px(3); if (e.hp < e.maxHp * 0.35) s -= this.px(2);
        if (fallen) s += D(e, fallen) * 0.5; if (e.data.flying) s += this.px(2); if ((e.data.vine === 'wall' || e.data.nest) && d > this.px(2)) s += this.px(9); // t244: a barrier only when it is in the way; t251: a nest when nothing closer bites
        if (s >= bs) continue; if (++looked > 8) break;
        if (!this.ov.canSee(u, e, 1.6, e.ov.alt != null ? Math.max(0.8, e.ov.alt - standH(this.g.map, e.x, e.y)) : 0.8)) continue;
        bs = s; best = e;
      }
      if (best !== this.target) { this.target = best; this.reactT = BOT.react + Math.random() * BOT.reactVar + (best && Math.abs(wrap(Math.atan2(best.y - u.y, best.x - u.x) - this.aim)) > BOT.view ? BOT.behind : 0); this.roll(u); }
    }
    const t = this.target; this.reactT = Math.max(0, this.reactT - dt);
    const want = t ? Math.atan2(t.y - u.y, t.x - u.x) : Math.hypot(m.mx, m.my) > 0.1 ? Math.atan2(m.my, m.mx) : this.aim, off = wrap(want - this.aim);
    this.aim = wrap(this.aim + Math.sign(off) * Math.min(Math.abs(off), BOT.swing * dt));
    if (!t && this.mag.on && this.mag.left < this.mag.size * 0.5) this.mag.reload(); // tops up when nothing is around
    const on = !!t && Math.abs(wrap(want - this.aim)) < 0.12 && this.reactT <= 0 && this.mag.canFire();
    m.fire = on && !(u.bowT >= BOW.full); // t257: a bow at full draw is let go
    if (this.g.melee.canStab(u)) { m.atk ??= 0; m.atkK = 2; if (t && !(u.stab && u.stab.t >= 0) && this.reactT <= 0 && u.cooldown > 0.2 && D(t, u) - this.px(this.ov.bodyM(t)) < this.px(STAB_M) && Math.abs(wrap(want - this.aim)) < 0.3) m.atk++; } // t257: the bayonet for whatever got close while the ball goes down the barrel
    m.aim = this.aim + (on && !this.hit ? (this.head ? 0.09 : -0.09) : 0);
    m.target = on && this.hit ? t : null; m.zone = this.head ? 'head' : undefined; // (t293: the rest of them find a leg or an arm now and then, like anybody's)
    m.reach = t ? D(t, u) + this.px(3) : undefined; m.assist = 0; // no free auto-aim on a miss
  }

  /** Six rockets for this one? A boss, something big, or a pack around it; not for what already stands at his feet. */
  private worth(u: Unit, e: Enemy, L: Launcher) { return D(e, u) > this.px(4) && (!!e.data.boss || e.hp > ROCKET.worthHp * 7 || this.g.enemies.reduce((n, o) => n + (o.alive && !o.ally && D(o, e) <= L.splash + o.data.radius ? 1 : 0), 0) >= ROCKET.worthN); }

  /** t214: a knight has no gun. He goes for the closest bug, picks the blow that fits (wide into a crowd, overhead on something big, a
   *  lunge at arm's length) and lifts the shield at whatever is thrown or fired, or when he's caught between blows. */
  private duel(u: Unit, m: ManualCtl, dt: number, thr: { e: Enemy; d: number }[]) {
    const g = this.g, ov = this.ov, f = g.melee.fighter(u), px = (n: number) => this.px(n); m.atk ??= 0; m.fire = false; m.target = null; m.zone = undefined;
    if ((this.lookT -= dt) <= 0 || !this.foe?.alive) {
      this.lookT = 0.2; const was = this.foe; this.foe = null; let bs = Infinity;
      for (const { e, d } of thr.slice(0, 10)) {
        const s = d - (e === was ? px(1.5) : 0) + (e.data.flying || e.ov.alt != null ? px(6) : 0) + (e.data.vine === 'wall' && d > px(1.5) ? px(6) : 0); if (s >= bs || d > px(BOT.charge) || !ov.canSee(u, e, 1.6, 0.9)) continue;
        if (!seen(e, u)) continue;
        if (this.lead && D(e, this.lead) > px(this.leash + this.stray) && d > px(4)) continue; bs = s; this.foe = e;
      }
      if (this.foe !== was) this.reactT = BOT.react * 0.5 + Math.random() * BOT.reactVar;
    }
    this.reactT = Math.max(0, this.reactT - dt); this.guardT = Math.max(0, this.guardT - dt);
    const t = this.foe, d = t ? D(t, u) - px(ov.bodyM(t)) : Infinity, near = thr.length ? thr[0].d : Infinity;
    // something in the air towards him, or a gunner taking aim
    const lob = ov.powers.lobs.find((l) => !l.back && l.k !== 'shell' && D(l, u) < px(10) && l.vx * (u.x - l.x) + l.vy * (u.y - l.y) > 0);
    const gun = lob ? null : thr.find((q) => q.e.ov.windup != null && q.d < px(20))?.e ?? null, by = lob ?? gun;
    if (by && near > px(1.4)) this.guardT = 0.35;
    const at = by && this.guardT > 0 ? by : t, want = at ? Math.atan2(at.y - u.y, at.x - u.x) : Math.hypot(m.mx, m.my) > 0.1 ? Math.atan2(m.my, m.mx) : this.aim, off = wrap(want - this.aim);
    this.aim = wrap(this.aim + Math.sign(off) * Math.min(Math.abs(off), BOT.swing * dt)); m.aim = this.aim;
    m.guard = this.guardT > 0 && !f.broken;
    if (m.guard || !t || this.reactT > 0 || Math.abs(off) > 0.7 || f.next >= 0 || (f.swing && f.phase < 1)) return;
    const big = !!t.data.boss || !!t.ov.brute || t.turnedBy >= 0; let blow = -1;
    if (d < px(SWINGS.slashR.reach - 0.3)) blow = big ? 1 : 0; else if (d < px(SWINGS.stab.reach)) blow = 2;
    if (blow < 0) return;
    if (f.phase === 2 && f.swing && !f.broken && d < px(1.2) && Math.random() < 0.02) { this.guardT = 0.5; return; }
    m.atkK = blow; m.atk++; this.shots++;
  }

  // ------------------------------------------------------------------ what to do
  private skip(key: string) { return (this.avoid.get(key) ?? 0) > 0; }
  protected think(u: Unit, thr: { e: Enemy; d: number }[]): Goal {
    const ov = this.ov, p = this.p, hurt = u.health.frac < BOT.hurt, close = thr.find((q) => !q.e.data.nest)?.d ?? Infinity;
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
    if (d && !this.skip('drop') && D(d, u) < this.px(BOT.dropM) && !ov.survivors().some((o) => o !== p && o.unit?.alive && (o.bot || d.t > SURV.dropLife - BOT.dropWait) && D(o.unit, d) < D(u, d) * (o.bot ? 1 : 1.3))) return { kind: 'drop', at: d, id: 'drop' };
    const calm = close > this.px(this.goal?.kind === 'station' ? 5 : 12); // halfway there it doesn't turn back for the odd bug
    if (!ov.rounds && (calm || ov.restT > 0) && (ov.hiveRounds || p.towers >= BOT.line)) { const s = this.station(u); if (s) return s; }
    if (calm) { const t = this.upgradable(u); if (t) return { kind: 'upgrade', at: t, tower: t }; }
    return { kind: 'follow', at: lead };
  }
  /** Where the team is: a spot of its own around the first human standing, else around whoever is still up. */
  private leader(u: Unit): Vec {
    const up = this.ov.uplink; if (up.at) { this.lead = up.at; return up.post(this.p.pid); } // t256: the last stand: whoever leads, the squad holds the circle
    const ov = this.ov, L = ov.survivors().find((q) => !q.bot && q.unit?.alive)?.unit ?? ov.survivors().find((q) => q !== this.p && q.unit?.alive && q.pid < this.p.pid)?.unit;
    if (!L) { // nobody to follow: it holds the ground it's on (on El Morro the open ground they started from, not some rampart)
      const at = ov.layout?.start; return at && this.ground() ? (this.lead = { x: at[0], y: at[1] }) : this.lead ?? (this.lead = { x: u.x, y: u.y });
    }
    this.lead = { x: L.x, y: L.y };
    const a = (this.p.pid % 10) * 2.4 + 0.8, r = this.px(5), q = { x: L.x + Math.cos(a) * r, y: L.y + Math.sin(a) * r };
    return this.g.walkable(q.x, q.y) && Math.abs(standH(this.g.map, q.x, q.y) - standH(this.g.map, L.x, L.y)) < 1 ? q : this.lead;
  }
  private station(u: Unit): Goal | null {
    const ov = this.ov, p = this.p, G = this.ground(), spot = (id: string, s: Vec) => (G ? G.spots.get(id) : s);
    if (G && !G.ready && !G.spots.size) return null;
    let shut = false;
    for (const id of STATION_ORDER) {
      const st = ovStation(id)!, s = ov.stations.find((x) => x.id === id); if (!s) continue;
      const c = ov.stationCost(p, st); if (!isFinite(c)) continue;
      const at = spot(id, s); if (!at) { shut = true; continue; }
      if (this.skip(id) || D(at, u) >= this.px(BOT.shopM) || (!ov.hiveRounds && this.lead && D(at, this.lead) > this.px(BOT.strayM))) continue; // t302: without breathers between rounds it shops near the team
      if (p.points >= c) return { kind: 'station', at, id };
      if (CORE.includes(id)) return null; // saves up for the two that matter most
    }
    // what's left lies behind a gate: open one for the team, with ★ to spare
    if (shut && G!.ready && ov.round >= BOT.gateRound) for (const id of GATE_ORDER) {
      const gt = OV_GATES.find((q) => q.id === id)!; if (ov.gatesOpen.includes(id) || !ov.layout!.gates.includes(id)) continue;
      const [x, y] = gateMid(gt), at = spot(id, { x, y }); if (!at) continue;
      if (p.points >= gt.cost + BOT.gateSpare && !this.skip(id) && D(at, u) < this.px(BOT.shopM) && !this.mates().some((b) => b.goal?.id === id)) return { kind: 'station', at, id };
      break; // the next gate can wait for this one
    }
    return null;
  }
  /** The other AI squadmates still up. */
  private mates() { return this.ov.survivors().filter((q) => q !== this.p && q.bot && q.unit?.alive).map((q) => this.ov.brains?.of(q)).filter((b): b is Brain => !!b); }
  /** One of its towers worth raising now (it alternates between building and raising). */
  private upgradable(u: Unit): Tower | null {
    const ov = this.ov, p = this.p, mine = this.g.towers.filter((t) => t.alive && !t.disabled && t.owner === p.pid);
    if (!mine.length || (mine.length < 3 && p.towers < BOT_TOWERS)) return null;
    let best: Tower | null = null, bc = Infinity;
    for (const t of mine) { const c = ov.towerUpCost(t); if (c < bc && c <= p.points && D(t, u) < this.px(40) && !this.skip('t' + t.uid)) { bc = c; best = t; } }
    return best;
  }
  private note(what: string) { this.bought.push(what); if (this.bought.length > 60) this.bought.shift(); }
  /** What it can do from where it stands: revive, open, buy, build. */
  protected act(u: Unit, thr: { e: Enemy; d: number }[]) {
    const ov = this.ov, p = this.p, G = this.goal!;
    if (G.kind === 'revive') { if (ov.downedNear(u)?.pid === G.pid && ov.player(G.pid!)!.reviver !== p.pid) ov.startRevive(p, G.pid!); return; }
    if (G.kind === 'drop' || G.kind === 'station') {
      if (ov.stationNear(u)?.id === G.id) { const c = G.id!; if (!ov.buy(p, c)) this.note(c); else this.avoid.set(c, 15); this.goal = null; this.thinkT = 0.1; }
      if (this.goal) return;
    }
    if (G.kind === 'upgrade' && G.tower) {
      if (D(G.tower, u) - this.g.towerRadius(G.tower.data.id) < this.px(8)) { const why = ov.action(p.pid, 'upgrade', { uid: G.tower.uid }); if (why) this.avoid.set('t' + G.tower.uid, 20); else this.note('up:' + G.tower.data.id); }
      return;
    }
    // timed: a few towers first (they hold the hive off the team, and without them people fall), then it saves up for perks.
    // Hive Rounds, where they cost four times as much: perks last and towers get chewed, so one tower for each perk or station it owns.
    const next = u.data.vehicle ? undefined : PERK_ORDER.find((id) => !p.fp.includes(id) && FP_PERKS.some((f) => f.id === id)), cost = next ? perkCost(ov, next) : 0;
    if (next && p.points >= cost) {
      if (!perkWhy(ov, p) && !ov.action(p.pid, 'perk', { id: next })) { this.note(next); this.saving = 0; return; }
      this.saving += BOT.think;
    }
    const own = Math.max(0, p.fp.length - (ovUnit(p.cls).perks?.length ?? 0)) + p.perks.length + p.forge, rich = ov.hiveRounds ? this.built >= own : p.towers >= BOT.line && ov.left > BOT.spendT;
    const keep = rich && this.saving < BOT.saveT ? cost : 0;
    if ((this.buildT -= BOT.think) <= 0 && (p.towers < BOT_TOWERS || p.points > BOT_RICH) && (!thr.length || thr[0].d > this.px(7))) this.build(u, keep);
  }
  private build(u: Unit, keep: number) {
    const ov = this.ov, p = this.p, can = TOWER_ORDER.map((id) => OV_SHOP.find((s) => s.id === id)!).filter((s) => s && ov.shopCost(s) <= p.points - keep);
    if (!can.length) return;
    this.buildT = 4;
    const id = can[Math.floor(Math.random() * Math.min(2, can.length))].id, base = this.lead ?? u, h = standH(this.g.map, u.x, u.y);
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * 6.283, r = this.px(4 + Math.random() * (6 + 3 * this.cramped)), at = { x: base.x + Math.cos(a) * r, y: base.y + Math.sin(a) * r };
      if (Math.abs(standH(this.g.map, at.x, at.y) - h) > 1.2 || !this.open(at)) continue; // never plug a stair or a doorway
      if (ov.stations.some((s) => D(s, at) < this.px(5)) || ov.downed().some((q) => Math.hypot(q.bodyX - at.x, q.bodyY - at.y) < this.px(3)) || ov.survivors().some((q) => q.unit && D(q.unit, at) < this.px(2.5))) continue;
      if (!ov.action(p.pid, 'place', { id, ...at })) { this.note('tower:' + id); this.built++; this.cramped = 0; return; }
    }
    this.cramped = Math.min(4, this.cramped + 1); // no room here: looks further out next time
  }
  /** Open, level ground 3 m around a point. */
  private open(at: Vec) {
    const g = this.g, h = standH(g.map, at.x, at.y);
    for (let k = 0; k < 8; k++) { const x = at.x + Math.cos(k * 0.785) * this.px(3), y = at.y + Math.sin(k * 0.785) * this.px(3); if (!g.walkable(x, y) || Math.abs(standH(g.map, x, y) - h) > 0.8) return false; }
    return true;
  }

  // ------------------------------------------------------------------ getting around
  /** Can it step that way (walls, gates, El Morro's slope rule: the same checks as a first-person player)? It only jumps down when
   *  its route says so (`leap`), never while dodging. */
  protected free(u: Unit, a: number, m: number = CLIMB.ahead, leap = false) {
    const g = this.g, L = this.px(m), x = u.x + Math.cos(a) * L, y = u.y + Math.sin(a) * L;
    if (!g.walkable(x, y, u.x, u.y) || g.vines.blocks(x, y, u.x, u.y) || (!this.ground()?.onTop(u) && this.ov.gateBlocks(u.x, u.y, x, y))) return false;
    const G = this.ground(); if (G && !leap && (!G.safe(G.at({ x, y })) || !G.safe(G.at({ x: (x + u.x) / 2, y: (y + u.y) / 2 }))) && G.safe(G.at(u))) return false;
    if (g.map.id !== 'morro' || !hasFine(g.map)) return true;
    const n = Math.max(1, Math.round(m / CLIMB.ahead)), H = (px: number, py: number) => G ? G.heightAt(px, py) : standH(g.map, px, py); let h = H(u.x, u.y);
    for (let i = 1; i <= n; i++) { const q = H(u.x + (x - u.x) * i / n, u.y + (y - u.y) * i / n), d = q - h; if (d > CLIMB.maxSlope * CLIMB.ahead || (!leap && -d > CLIMB.maxDrop * CLIMB.ahead)) return false; h = q; }
    return true;
  }
  /** Off the edge of the known way (squeezed against a wall, in a gutter): the free heading that gets back on it soonest. */
  private edge(u: Unit, f: Field): number | null {
    const G = this.ground()!; let best: number | null = null, bs = Infinity;
    for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; if (!this.free(u, a)) continue;
      for (let m = 0.5; m <= 2; m += 0.5) { const q = f.d[G.at({ x: u.x + Math.cos(a) * this.px(m), y: u.y + Math.sin(a) * this.px(m) })]; if (q) { const s = q + m * 6; if (s < bs) { bs = s; best = a; } break; } } }
    return best;
  }
  /** Heading towards a point round the obstacles; null = no way there. */
  private heading(u: Unit, at: Vec, dt: number): number | null {
    const kind = this.goal?.kind, ov = this.ov, g = this.g, straight = Math.atan2(at.y - u.y, at.x - u.x), G = this.ground();
    if (G) {
      const d = this.draft, me = G.stood(u), fits = (f: Field | null, m: number): f is Field => !!f && f.ver === G.ver && D(f.to, at) <= this.px(m);
      if (d && !d.done) { const n = Math.min(400, G.budget); G.budget -= n; d.grow(n, me); if (d.done) { this.draft = this.field; this.field = d; this.wayT = 0; } }
      if ((this.wayT -= dt) > 0) return this.way;
      this.wayT = 0.12;
      if (D(u, at) < this.px(25) && G.line(u, at)) return (this.way = straight);
      const F = this.field, near = fits(F, 8), n = near ? F.next(u) : null;
      if (near && !n) { const a = this.edge(u, F); if (a != null) return (this.way = a); }
      if (fits(F, 2) && !n && F.all) return (this.way = D(u, at) < this.px(6) ? straight : null); // no way there on foot
      if ((!fits(F, 2) || !n) && !(this.draft && !this.draft.done && fits(this.draft, 6))) (this.draft ??= new Field(G)).start(at, kind === 'revive' ? 2.4 : kind === 'upgrade' ? 5 : kind === 'drop' ? 2.4 : 0);
      return (this.way = n ? Math.atan2(n.y - u.y, n.x - u.x) : NaN); // NaN: still working it out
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
  /** A shop on El Morro can be round the whole fort: one bot at a time goes that far, and only while the others hold. */
  private tooFar(u: Unit, G: Goal) {
    const g = this.ground(), f = this.field; if (!g || G.kind !== 'station' || !f || D(f.to, G.at) > this.px(2)) return false;
    const m = f.d[g.stood(u)] / 2; if (m <= BOT.walkM) return false;
    const mates = this.mates(); return m > BOT.tripM || u.health.frac < 0.7 || mates.length < 2 || mates.some((b) => b.goal?.kind === 'station' && b.goal.id !== undefined && b.trip);
  }
  /** on a long walk to a shop */
  get trip() { const g = this.ground(), f = this.field, u = this.unit; return !!g && !!f && !!u && this.goal?.kind === 'station' && f.d[g.stood(u)] / 2 > BOT.walkM; }
  protected walk(u: Unit, m: ManualCtl, dt: number, thr: { e: Enemy; d: number }[]) {
    const g0 = this.g, G = this.goal, hurt = u.health.frac < BOT.hurt, stop = () => { m.mx = m.my = 0; m.sprint = false; this.stuckT = 0; this.was = { x: u.x, y: u.y }; };
    const near = thr.length ? thr[0].d : Infinity, gd = G ? D(u, G.at) : 0;
    const reach = this.px(!G ? 1 : G.kind === 'revive' ? 1.2 : G.kind === 'drop' ? 2 : G.kind === 'station' ? 1.6 : G.kind === 'upgrade' ? 7 : 3);
    const reviving = G?.kind === 'revive' && this.ov.player(G.pid!)?.reviver === this.p.pid;
    // El Morro's real walls load with the first-person view: till then it holds its ground, or it would walk into a ditch it can't see
    if (this.early > 0 && this.g.map.id === 'morro' && !this.ground()) { this.early -= dt; stop(); return; }
    if (reviving) { stop(); return; } // stays by the body and keeps shooting
    const errand = !!G && G.kind !== 'follow' && G.kind !== 'back';
    let head: number | null = null, route: number | null = null; const G0 = this.ground(), out = !!G0 && !!G && !G0.safe(G0.at(G.at)); // t209: `out`: whoever it follows jumped down somewhere with no way back yet
    const foe = this.foe, gap = foe ? D(foe, u) - this.px(this.ov.bodyM(foe)) : Infinity, knight = this.g.melee.armed(u), charge = knight && !!foe?.alive && !errand && u.health.frac > BOT.spent; // t214
    if (charge) { route = null; if (gap > this.px(1.1)) head = Math.atan2(foe!.y - u.y, foe!.x - u.x); }
    else if (G && gd > reach && (errand || gd > this.px(this.leash) || near > this.px(this.keep))) {
      head = this.heading(u, G.at, dt);
      if (head != null && isNaN(head)) head = null; // hasn't found the way yet
      else if (head == null || this.tooFar(u, G)) { head = null; if ((this.lost += dt) > 1.5) { this.lost = 0; const k = G.kind === 'revive' ? 'r' + G.pid : G.tower ? 't' + G.tower.uid : G.id; if (k) this.avoid.set(k, 20); this.thinkT = 0; } } else this.lost = 0;
      route = head;
      this.adrift = head == null && G0 && !G0.safe(G0.at(u)) && !errand ? this.adrift + dt : 0;
      if (this.adrift > 4 && this.lead) { this.adrift = 0; const L = this.lead, r = this.px(1.5); for (let k = 0; k < 8; k++) { const q = { x: L.x + Math.cos(k * 0.785) * r, y: L.y + Math.sin(k * 0.785) * r }; if (g0.walkable(q.x, q.y) && !g0.isWaterAt(q.x, q.y) && Math.abs(G0!.heightAt(q.x, q.y) - G0!.heightAt(L.x, L.y)) < 1) { u.x = q.x; u.y = q.y; break; } } } // in a pit with no way out: climbs up to its leader
    }
    // bugs near: score a ring of directions by the room they leave, and by the way it wants to go
    const keep = this.px(hurt ? this.keepHurt : G?.kind === 'revive' ? 2.5 : errand ? 4 : this.keep);
    if (near < keep && !charge && !(knight && errand && u.health.frac > BOT.spent)) {
      const step = this.px(3), G1 = this.ground(); let bs = -Infinity, ba: number | null = null;
      for (let k = 0; k < 12; k++) {
        const a = k * Math.PI / 6 + 0.13; if (!this.free(u, a, 1.35)) continue;
        const x = u.x + Math.cos(a) * step, y = u.y + Math.sin(a) * step; let room = Infinity, sum = 0;
        for (const t of thr.slice(0, 8)) { const d = Math.hypot(t.e.x - x, t.e.y - y) / this.px(1); room = Math.min(room, d); sum += 1 / Math.max(1, d); }
        let s = Math.min(room, 14) - sum * 2.5; if (head != null) s += Math.cos(a - head) * (errand ? 4 : 1.5);
        else if (this.lead) s -= Math.max(0, Math.hypot(this.lead.x - x, this.lead.y - y) / this.px(1) - this.leash) * 0.4;
        if (G1?.lip(G1.at({ x: u.x + Math.cos(a) * this.px(0.45), y: u.y + Math.sin(a) * this.px(0.45) }))) s -= 5; // the edge of a drop
        if (!this.free(u, a, 2.7)) s -= 3; // a dead end two steps on
        if (s > bs) { bs = s; ba = a; }
      }
      if (ba != null) head = ba;
    }
    // slipped off the edge: straight back up while it still can
    if (G0 && !out && !G0.safe(G0.at(u))) {
      let bm = 9; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; if (!this.free(u, a)) continue; if (bm === 9) { bm = 8; head = a; }
        for (let r = 0.3; r < 2; r += 0.3) if (r < bm && G0.safe(G0.at({ x: u.x + Math.cos(a) * this.px(r), y: u.y + Math.sin(a) * this.px(r) }))) { bm = r; head = a; } }
    }
    const out2 = this.dodges(u) ? this.ov.powers.wayOut(u, 1) : null; if (out2 != null) head = out2; // t237: a boss's red zone
    else if (u.smokedT > 0 && u.health.frac < 0.7) { const c = g0.smokeClouds.find((c) => !c.mine && D(c, u) < c.r); if (c) head = Math.atan2(u.y - c.y, u.x - c.x); } // t240: hurt, out of the smoke by the shortest way
    if (head == null) { stop(); return; }
    // slide round whatever is right in front; a stuck bot tries another way for a moment
    this.jinkT = Math.max(0, this.jinkT - dt); if (this.jinkT > 0) head += this.jink;
    let a: number | null = null, lip: number | null = null;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1]) { const b = head + off; if (!this.free(u, b, CLIMB.ahead, !off && head === route)) continue; if (off && G0?.lip(G0.at({ x: u.x + Math.cos(b) * this.px(0.45), y: u.y + Math.sin(b) * this.px(0.45) }))) { lip ??= b; continue; } a = b; break; }
    a ??= lip;
    if (a == null) { m.mx = m.my = 0; } else { m.mx = Math.cos(a); m.my = Math.sin(a); }
    if (out2 != null) { m.sprint = !u.data.vehicle; return; }
    if (knight) { m.sprint = charge ? gap > this.px(4.5) : near > this.px(8) && gd > this.px(6) || u.health.frac < BOT.spent; return; }
    m.sprint = !u.data.vehicle && ((near > this.px(10) && gd > this.px(8)) || (hurt && near < this.px(5)) || (G?.kind === 'revive' && near > this.px(4)));
    if (m.sprint && !(near > this.px(10))) m.fire = false; // running for it
    if ((this.stuckT += dt) > 1) {
      if (D(u, this.was) < this.px(0.5)) { this.jink = (Math.random() < 0.5 ? 1 : -1) * (0.9 + Math.random()); this.jinkT = 0.7; this.wayT = 0; }
      this.stuckT = 0; this.was = { x: u.x, y: u.y };
    }
  }
}

export class BotBrains {
  off = false; private heads = new Map<number, Brain>();
  private foot: Ground | null = null;
  /** El Morro's walking grid, once its real heights are in (elsewhere, and before that, the hive's flow field does) */
  readonly ground = () => this.foot;
  /** ms spent per step, smoothed (tests) */
  ms = 0;
  constructor(private ov: Overrun) {}
  of(p: OvPlayer) { return this.heads.get(p.pid); }
  step(dt: number) {
    const t0 = performance.now(), map = this.ov.g.map;
    if (!this.off && map.id === 'morro' && hasFine(map) && (this.ov.guards.busy || this.ov.players.some((p) => p.bot && !p.hive))) (this.foot ??= new Ground(this.ov)).update();
    for (const p of this.ov.players) {
      if (!p.bot || p.hive) continue;
      let b = this.heads.get(p.pid); if (!b) { b = new Brain(this.ov, p, this.ground); this.heads.set(p.pid, b); }
      if (this.off) { const u = p.unit; if (u?.alive) { if (!u.manual) b.take(u); const m = u.manual!; m.mx = m.my = 0; m.fire = false; } continue; }
      b.step(dt);
    }
    this.ms += (performance.now() - t0 - this.ms) * 0.02;
  }
  info() { return [...this.heads.values()].map((b) => ({ pid: b.p.pid, goal: b.goal?.kind ?? null, id: b.goal?.id ?? null, target: b.target?.alive ? b.target.data.id : null, mag: b.mag.left, shots: b.shots, bought: [...b.bought], ms: +this.ms.toFixed(3) })); }
}
