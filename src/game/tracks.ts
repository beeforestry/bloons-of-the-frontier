// Marks in sand and grass: treads of the tanks, tyres, boots, bare feet and the claws of the big monsters. They fade slowly. Only for the
// eye: every screen makes its own from where everybody is (nothing is sent or saved, no rule asks about them), the map (render/tracksFx.ts)
// and first person (fps/tracks3d.ts) draw the same list. Whoever comes off soft ground carries some of it a few steps onto the paving.
import { buried } from './digger';
import type { Game } from './Game';
import type { Unit } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import { trackGround } from '../data/trackGround';
import { SCALE } from '../core/scale';

/** The pictures (render/trackArt.ts), left to right in the atlas. */
export const enum Cell { Tread, Tyre, Boot, Paw, Claw, Pit, Drag, Stomp }
/** One kind of mark. gap = metres walked per mark, which is also as long as it is; wid = how wide (m); life = seconds until it is gone; a = how deep (1 = a tank's).
 *  Figures on the map are drawn far bigger than life: there only one mark in `every` is drawn, that many times as long and `px` wide. */
export interface Print { cell: Cell; gap: number; wid: number; life: number; a: number; every: number; px: number }
const P = (cell: Cell, gap: number, wid: number, life: number, a: number, every: number, px: number): Print => ({ cell, gap, wid, life, a, every, px });
const BOOT = P(Cell.Boot, 1.5, 0.62, 45, 0.85, 7, 44), PAW = { ...BOOT, cell: Cell.Paw };
export const TANK_PRINT = P(Cell.Tread, 1, 3.7, 80, 1, 3, 84);
/** Troops and vehicles; anybody else on foot wears boots. */
const UNIT: Record<string, Print> = { scorpion: TANK_PRINT, warthog: P(Cell.Tyre, 1, 2.35, 55, 0.85, 3, 56), monkey_soldier: PAW };
/** The big ones of the hive. The small ones are too many and too light, and what floats or flies leaves nothing. */
const FOE: Record<string, Print> = {
  charger: P(Cell.Claw, 1.5, 1.7, 45, 0.8, 6, 74), ironback: P(Cell.Claw, 1.5, 1.7, 45, 0.85, 6, 72), warden: P(Cell.Claw, 1.4, 1.5, 45, 0.75, 6, 66), armadillo: P(Cell.Claw, 1.5, 1.4, 45, 0.8, 6, 62), mender: P(Cell.Claw, 1.4, 1.5, 45, 0.75, 6, 66), chupacabra: P(Cell.Claw, 1.5, 0.95, 45, 0.7, 5, 46), brood: P(Cell.Drag, 1, 1.3, 40, 0.6, 3, 52),
  changa: P(Cell.Claw, 1.4, 1.5, 45, 0.75, 6, 64), rift_lancer: P(Cell.Claw, 1.7, 0.9, 45, 0.75, 3, 40), apiarist: P(Cell.Boot, 1.6, 0.85, 45, 0.85, 7, 52),
  bile_titan: P(Cell.Claw, 2.6, 3.2, 70, 1, 7, 150), boss_scarab: P(Cell.Pit, 3, 4.4, 75, 1, 8, 210), boss_dreadnought: P(Cell.Boot, 5, 3, 75, 1, 4, 130), boss_weaver: P(Cell.Pit, 2.6, 4, 70, 0.95, 8, 170), boss_worms: P(Cell.Drag, 1.2, 2.8, 75, 1, 6, 120),
};
/** t269: what an armadillo's roll leaves: one groove. */
const FURROW = P(Cell.Drag, 1, 1.2, 60, 1, 3, 46);
/** A foot of the Hive Leviathan: as wide as what it crushes (LEVI.footM). */
const STOMP = P(Cell.Stomp, 5.8, 5.8, 110, 1, 1, 46);
/** How far (m) soft ground is carried onto the paving, and how much of a mark it makes there. */
const CARRY = 7, DUSTY = 0.42;
const PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;

interface Walker { p: Print; x: number; y: number; n: number; soil: number; seen: number }
export class Tracks {
  /** how many marks are kept: past that the oldest go first (they have faded out by then: see `fade`) */ readonly cap: number;
  /** how many were ever made; mark number i lies at i % cap */ n = 0;
  /** goes up when marks were wiped out (a crater opened under them) */ wiped = 0;
  readonly x: Float32Array; readonly y: Float32Array; readonly ang: Float32Array; /** game clock when it was made */ readonly at: Float32Array; readonly life: Float32Array; readonly a: Float32Array;
  /** beside it on the map (px): squads are drawn further apart than they stand */ readonly ox: Float32Array; readonly oy: Float32Array;
  readonly kind: (Print | null)[]; /** drawn on the map as well? */ readonly big: Uint8Array;
  /** seconds, runs with the match */ time = 0;
  private who = new Map<number, Walker>(); private turn = 0; private holes = -1;
  constructor(private g: Game, cap = PHONE ? 1000 : 3000) {
    this.cap = cap; const f = () => new Float32Array(cap); this.x = f(); this.y = f(); this.ang = f(); this.at = f(); this.life = f(); this.a = f(); this.ox = f(); this.oy = f(); this.kind = new Array(cap).fill(null); this.big = new Uint8Array(cap);
  }
  private get S() { return this.g.map.mpp ?? 0.05; }
  /** How much of mark number i is left, 0..1: it stays a while, then goes slowly; the oldest go sooner when there are too many. */
  fade(i: number): number {
    const k = i % this.cap, q = (this.time - this.at[k]) / this.life[k]; if (!(q < 1)) return 0; const old = (i - (this.n - this.cap)) / (this.cap * 0.15);
    return this.a[k] * (q < 0.3 ? 1 : 1 - ((q - 0.3) / 0.7) ** 1.3) * (old < 1 ? Math.max(0, old) : 1);
  }
  /** Once a tick, after everybody moved. */
  step(dt: number) {
    const g = this.g; if (!g.map.terrain) return; this.time += dt; this.turn++;
    if (this.holes !== g.craters.ver) { if (this.holes >= 0) this.wipe(); this.holes = g.craters.ver; }
    for (const u of g.units) if (u.alive && !u.garrison && !u.data.flies && !(u.dropT > 0)) this.walk(u.uid, UNIT[u.data.id] ?? BOOT, u.x, u.y, u);
    for (const L of [g.enemies, g.allies]) for (const e of L) { const p = FOE[e.data.id]; if (p && e.alive && !buried(e)) this.walk(e.uid, e.roll?.s === 'roll' ? FURROW : p, e.x, e.y); }
    for (const t of g.towers) if (t.data.movable && t.alive) this.walk(t.uid, TANK_PRINT, t.x, t.y);
    if (this.turn % 240 === 0) for (const [k, w] of this.who) if (w.seen < this.turn - 200) this.who.delete(k);
  }
  private walk(id: number, p: Print, x: number, y: number, u?: Unit) {
    let w = this.who.get(id); if (!w || w.p !== p || w.seen < this.turn - 40) { this.who.set(id, { p, x, y, n: 0, soil: 0, seen: this.turn }); return; }
    w.seen = this.turn; const S = this.S, gap = p.gap / S; let dx = x - w.x, dy = y - w.y; const d2 = dx * dx + dy * dy; if (d2 < gap * gap) return;
    const d = Math.sqrt(d2), m = Math.floor(d / gap); if (m > 6) { w.x = x; w.y = y; return; } // put somewhere else
    dx *= gap / d; dy *= gap / d; const ang = Math.atan2(dy, dx);
    for (let i = 0; i < m; i++) { const mx = w.x + dx / 2, my = w.y + dy / 2, on = trackGround(this.g.map, mx, my); w.x += dx; w.y += dy; w.n++;
      w.soil = on ? 1 : Math.max(0, w.soil - p.gap / CARRY); const a = p.a * (on === 2 ? 1 : on ? 0.85 : w.soil * DUSTY); if (a < 0.05) continue;
      let ox = 0, oy = 0; if (u && !u.manual && !u.data.vehicle && u.squad.units.length > 1) { const c = u.squad.center, k = SCALE.sprite; ox = Math.max(-14, Math.min(14, (u.x - c.x) * 0.6)) * k; oy = Math.max(-14, Math.min(14, (u.y - c.y) * 0.6)) * k; } // (TROOP.room in render/topArt.ts)
      this.put(p, mx, my, ang, a, w.n % p.every === 0, ox, oy);
    }
  }
  private put(p: Print, x: number, y: number, ang: number, a: number, big: boolean, ox = 0, oy = 0) {
    const k = this.n++ % this.cap; this.x[k] = x; this.y[k] = y; this.ang[k] = ang; this.at[k] = this.time; this.life[k] = p.life; this.a[k] = a; this.kind[k] = p; this.big[k] = big ? 1 : 0; this.ox[k] = ox; this.oy[k] = oy;
  }
  /** A foot of the Leviathan came down here. */
  stomp(e: Enemy, x: number, y: number) { const on = trackGround(this.g.map, x, y); if (on) this.put(STOMP, x, y, e.ang, on === 2 ? 1 : 0.9, true); }
  /** A hole opened: what was printed there is gone. */
  private wipe() {
    const S = this.S, L = this.g.craters.list; let any = false;
    for (let k = 0; k < Math.min(this.n, this.cap); k++) if (this.life[k] > 0) for (const c of L) if (Math.hypot(c.x - this.x[k], c.y - this.y[k]) * S < c.r * 1.5) { this.life[k] = 0; any = true; break; }
    if (any) this.wiped++;
  }
}
