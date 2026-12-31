// t258: the Hive Leviathan, as tall as a ten storey building. It walks slowly on six legs, over walls and water, and whatever a leg's tip
// comes down on is crushed for good: troops, survivors, turrets, barriers, base buildings, rocks, walls. A red mark shows where each foot is
// about to land. Its feet follow the same walk cycle as its first person model (src/fps/walk3d.ts) and its map sheet
// (art_src/topdown/foes.py, tread()), so what you see is what hits you. The host decides who is crushed; dust, marks and shaking are local.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import { dist } from '../core/math';

export const LEVI = {
  id: 'boss_leviathan',
  /** metres per unit of its model: 35 m tall */ k: 15,
  /** how far a foot swings ahead and back (model units); metres it walks in one whole cycle: exactly what keeps the feet from sliding */ amp: 0.1729, strideM: 4 * 0.1729 * 15,
  /** the tip of a leg, and metres it still has to walk when the mark of its next step shows */ footM: 2.6, warnM: 3.2,
  /** survival: metres a second near its prey, and while it is still far; radians it turns per metre walked; how far beside it its prey should pass: right under the legs */ mps: 2.1, farMps: 3.2, farM: 40, turn: 0.1, trackM: 17,
  /** survival: metres from the survivors it rises, and the least from the edge of the map */ comeM: 72, edgeM: 14,
  /** without a time limit: seconds until the first one, and between two; Hive Rounds: the first round, and every how many after */ first: 600, every: 300, round: 12, rounds: 4,
  /** turrets that wake it: `crowd` + one for every `perM2` m2 of dry land; metres above the ground of its middle, for aiming and lines of sight */ crowd: 40, perM2: 2500, midM: 15,
} as const;
/** Rest place of each foot on its right side in model units (ahead, to the side), and how much of the swing it makes. */
const LEGS: readonly (readonly [number, number, number])[] = [[0.84, 1.13, 1], [-0.12, 1.31, 1], [-1.24, 0.58, 0.42]];
const TAU = Math.PI * 2;
export interface Foot { x: number; y: number; /** 0..1 of the way up */ up: number; /** metres it walks until this foot lands */ left: number; /** how often it has landed */ n: number }
/** Where its six feet are after `walked` metres, facing `ang` at x, y (map px; S = metres per px). */
export function feet(x: number, y: number, ang: number, walked: number, S: number): Foot[] {
  const out: Foot[] = [], ca = Math.cos(ang), sa = Math.sin(ang), ph0 = (walked / LEVI.strideM) * TAU, k = LEVI.k / S;
  for (const [ax, az, sw] of LEGS) for (const side of [1, -1]) {
    const ph = ph0 + (side > 0 ? Math.PI : 0) + (ax / 1.33) * 4.712389, a = (ax + Math.sin(ph) * LEVI.amp * sw) * k, b = side * az * k, c = Math.max(0, Math.cos(ph)), turns = (ph - Math.PI / 2) / TAU, n = Math.floor(turns);
    out.push({ x: x + ca * a - sa * b, y: y + sa * a + ca * b, up: c * c, left: (n + 1 - turns) * LEVI.strideM, n });
  }
  return out;
}
/** Where foot `i` comes down next if it keeps walking this way, turning toward `to` meanwhile. */
export function landing(x: number, y: number, ang: number, walked: number, i: number, S: number, to = ang): Vec {
  const left = feet(x, y, ang, walked, S)[i].left, d = left / 4; for (let k = 0; k < 4; k++) { ang = turnTo(ang, to, LEVI.turn * d); x += (Math.cos(ang) * d) / S; y += (Math.sin(ang) * d) / S; }
  const f = feet(x, y, ang, walked + left - 1e-6, S)[i]; return { x: f.x, y: f.y };
}
export const isLevi = (e: { data: { id: string } }) => e.data.id === LEVI.id;
/** Its health in a run of `waves`: whole on the long ones. */
export const leviK = (waves: number) => (waves >= 100 ? 1 : waves >= 60 ? 0.6 : 0.4);
export function weaken(e: Enemy, k: number) { e.maxHp = e.hp = Math.max(1, Math.round(e.maxHp * k)); e.shield = e.maxShield = Math.round(e.maxShield * k); return e; }
/** Turn `ang` toward `to`, at most `d` radians. */
export function turnTo(ang: number, to: number, d: number) { const q = Math.atan2(Math.sin(to - ang), Math.cos(to - ang)); return ang + Math.max(-d, Math.min(d, q)); }

export class Leviathans {
  /** the turrets woke it once this match */ woke = false; /** crowded, and waiting for a wave to come with */ due = false;
  /** test hooks */ stats = { steps: 0, troops: 0, towers: 0, other: 0 };
  private limit = 0; private t = 0; private seen = new Map<number, { x: number; y: number; w: number; n: number[] }>(); private mk: ReturnType<Leviathans['marks']> = []; private mkAt = -1;
  constructor(private g: Game) {}
  private get S() { return this.g.map.mpp ?? 0.05; }
  get all(): Enemy[] { const L = this.g.enemies.filter((e) => e.alive && isLevi(e)); for (const e of this.g.allies) if (e.alive && isLevi(e)) L.push(e); return L; }
  /** How many turrets wake it on this map. */
  get crowd(): number {
    if (!this.limit) { const m = this.g.map, q = 48; let n = 0; for (let y = q / 2; y < m.height; y += q) for (let x = q / 2; x < m.width; x += q) if (this.g.grid.isLandAt(x, y) && !this.g.isWaterAt(x, y)) n++; this.limit = Math.round(LEVI.crowd + (n * (q * this.S) ** 2) / LEVI.perM2); }
    return this.limit;
  }
  /** Where a foot is about to land: x, y, radius (px), k = 0..1 until it does. */
  marks(): { x: number; y: number; r: number; k: number }[] {
    if (this.mkAt === this.g.time) return this.mk; this.mkAt = this.g.time;
    const out: { x: number; y: number; r: number; k: number }[] = (this.mk = []), S = this.S;
    for (const e of this.g.enemies) if (e.alive && isLevi(e) && e.stunT <= 0) feet(e.x, e.y, e.ang, e.walked, S).forEach((f, i) => { if (f.left < LEVI.warnM && f.up > 0) out.push({ ...landing(e.x, e.y, e.ang, e.walked, i, S, e.faceTo ?? e.ang), r: LEVI.footM / S, k: 1 - f.left / LEVI.warnM }); });
    return out;
  }
  /** Once a tick, after everybody moved. */
  step(dt: number) {
    const g = this.g, S = this.S, L = this.all;
    for (const e of L) {
      let w = this.seen.get(e.uid); if (!w || Math.abs(e.walked - w.w) > 3) this.seen.set(e.uid, (w = { x: e.x, y: e.y, w: e.walked, n: feet(e.x, e.y, e.ang, e.walked, S).map((f) => f.n) }));
      const dx = e.x - w.x, dy = e.y - w.y, m = Math.hypot(dx, dy) * S; w.x = e.x; w.y = e.y;
      if (m > 0 && m < 3) e.walked += m; w.w = e.walked; // further = pushed back or put somewhere else
      feet(e.x, e.y, e.ang, e.walked, S).forEach((f, i) => { if (f.n > w!.n[i]) { w!.n[i] = f.n; if (dt > 0 && m > 0) this.land(e, f); } });
    }
    if (this.seen.size > L.length) for (const id of this.seen.keys()) if (!L.some((e) => e.uid === id)) this.seen.delete(id);
    if (!g.isClient && (this.t -= dt) <= 0) { this.t = 1; this.watch(); }
  }
  /** Too many turrets: it comes, once a match (tower defense: with the wave under way or the next one). */
  private watch() {
    const g = this.g; if (this.woke || g.mode === 'versus' || g.state !== 'playing') return;
    if (!this.due) { if (g.towers.length < this.crowd) return; this.due = true; g.toast(`${g.towers.length} turrets on the map… something huge has woken up`, '#ff8a7a'); g.shake(6); g.sfx('boss'); }
    if (this.all.length) return;
    if (g.overrun) { if (g.overrun.callLeviathan?.()) this.woke = true; return; }
    const W = g.waves; if (!W.active || W.elapsed < 4) return; this.woke = true;
    const total = Math.max(1, W.total), e = g.spawnEnemy(LEVI.id, 0, 0, 0, W.hpMul); weaken(e, leviK(total) * Math.max(0.35, Math.min(1, W.index / total)));
    g.toast('👁 Your turrets woke the Hive Leviathan. Watch its feet!', '#ff6b6b');
  }
  /** A foot comes down. */
  private land(e: Enemy, f: Vec) {
    const g = this.g, S = this.S, r = LEVI.footM / S, ov = g.overrun; this.stats.steps++; g.tracks.stomp(e, f.x, f.y);
    g.fx({ kind: 'dust', x: f.x, y: f.y, r: r * 2.4, color: '#b59c7a', dur: 0.9 }); g.shock(f.x, f.y, r * 2.6, 0.45);
    const me = ov ? ov.me?.unit?.alive ? ov.me.unit : ov.me?.enemy : g.units.find((u) => u.alive && u.manual) ?? g.towers.find((t) => t.alive && t.manual), near = me ? dist(me, f) * S : Infinity;
    if (near < 90) { g.shake(9 * (1 - near / 95)); } g.noise('giantstep', f.x, f.y, { lift: 0.3 });
    if (!g.isClient && !e.ally) this.crush(e, f, r);
  }
  private crush(e: Enemy, f: Vec, r: number) {
    const g = this.g, S = this.S, ov = g.overrun, by = { x: e.x, y: e.y, k: 'blast' as const, e, slay: true }, hit = (o: Vec, body: number) => dist(o, f) < r + body; let n = 0;
    for (const u of [...g.units] as Unit[]) {
      if (!u.alive || u.garrison || u.dropT > 0 || u.data.flies || !hit(u, ov?.unitBody ? ov.unitBody(u) / S : u.data.vehicle ? 16 : 6)) continue;
      if (u.takeDamage(g, 99999, by) > 0) { const p = ov?.player?.(u.squad.owner) as { hurtT?: number } | null | undefined; if (p) p.hurtT = 0; this.stats.troops++; n++; }
    }
    for (const a of [...g.allies]) if (a.alive && !a.data.air && !a.data.boss && hit(a, a.data.radius * 0.5)) { a.takeDamage(g, 99999); n++; }
    for (const t of [...g.towers]) if (t.alive && hit(t, g.towerRadius(t.data.id) * 0.6)) { g.crushTower(t); this.stats.towers++; n++; }
    for (const b of [...g.barriers]) if (b.alive && hit(b, 14)) { b.takeDamage(g, 99999); this.stats.other++; n++; }
    for (const b of [...g.buildings]) if (b.alive && !b.isHQ && hit(b, 26)) { b.takeDamage(g, 99999); this.stats.other++; n++; }
    for (const o of [...g.obstacles]) if (o.alive && hit(o, 30)) { g.clearObstacle(o); this.stats.other++; n++; }
    const parked = g.parked.length; g.parked = g.parked.filter((p) => !hit(p, 14)); if (g.parked.length < parked) { this.stats.other++; n++; g.fx({ kind: 'boom_fire', x: f.x, y: f.y, r: 50, dur: 0.5 }); }
    g.blocks.blast(f.x, f.y, r * 1.5, 420);
    if (n) { g.fx({ kind: 'text', x: f.x, y: f.y - 26, text: 'CRUSHED', color: '#ffb35a', dur: 0.8 }); g.noise('collapse', f.x, f.y, { lift: 0.8, k: 0.8 }); }
  }
}
