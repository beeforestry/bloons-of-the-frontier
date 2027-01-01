// t277 PARTICLES under feet, wheels and wings: sand and dust kicked up by every step and turn of a wheel, blades of grass thrown by a heavy foot,
// water where somebody wades, and the ring of dust or spray that big wings and rotors press out of the ground when they pass low over it.
// Works from where everybody is (nothing sent or saved). The particles are those of vfx3d.ts, so they share its caps and its one draw call;
// damp ground after the rain (the puddles' own number) keeps most of the dust down.
import type { Game } from '../game/Game';
import type { Vfx3D } from './vfx3d';
import { trackGround } from '../data/trackGround';
import { standH } from '../data/terrain';

type Cam = { x: number; z: number };
interface Walk { x: number; y: number; d: number; seen: number; side: number }
const TAU = Math.PI * 2, R = Math.random, DRY: [number, number, number] = [0.74, 0.63, 0.45], STONE: [number, number, number] = [0.62, 0.59, 0.53], TURF: [number, number, number] = [0.5, 0.47, 0.33];
/** metres between puffs, how big one is: by who walks */
const gait = (kg: number) => (kg > 2 ? { gap: 2.4, k: 1.7 } : kg > 1 ? { gap: 1.5, k: 1.15 } : { gap: 1.35, k: 0.6 });

export class StepDust {
  private who = new Map<number, Walk>(); private turn = 0; private budget = 0; private blown = new Map<number, number>();
  /** test hooks */ stats = { steps: 0, wheels: 0, splashes: 0, wash: 0, made: 0 };
  constructor(private g: Game, private S: number, private far: number, private damp: () => number, private sea: number) {}
  /** Once a frame. `me` = whoever you are: seen from inside, your own steps stay small and behind you. */
  update(dt: number, cam: Cam, fx: Vfx3D, me: unknown, alt: (o: object) => number) {
    const g = this.g, S = this.S, lim = this.far * this.far; this.turn++; this.budget = Math.min(40, this.budget + dt * 240); if (dt <= 0) return;
    const near = (x: number, y: number) => (x * S - cam.x) ** 2 + (y * S - cam.z) ** 2 < lim;
    for (const u of g.units) { if (!u.alive || u.garrison || u.dropT > 0 || !near(u.x, u.y)) continue; if (u.data.flies) this.wash(u.uid, u.x, u.y, alt(u), 3, dt, fx); else if (u.data.vehicle) this.wheels(u.uid, u.x, u.y, u.data.id === 'scorpion' ? 1.5 : 1, fx); else this.walk(u.uid, u.x, u.y, 0.8, fx, u === me); }
    for (const L of [g.enemies, g.allies]) for (const e of L) {
      if (!e.alive || !near(e.x, e.y)) continue; const d = e.data; if (d.family === 'bloon' || d.nest || d.mirror || d.vine) continue;
      if (d.drake || d.wyrm || d.air || e.ov.alt != null) { const big = d.drake ? 5.5 : d.boss ? 4 : d.wyrm ? 1.6 : 0; if (big) this.wash(e.uid, e.x, e.y, alt(e), big, dt, fx); continue; }
      if (e.roll?.s === 'roll') this.wheels(e.uid, e.x, e.y, 0.9, fx); else this.walk(e.uid, e.x, e.y, d.boss ? 3 : d.radius > 15 ? 1.5 : 0.7, fx, e === me);
    }
    for (const t of g.towers) if (t.data.movable && t.alive && near(t.x, t.y)) this.wheels(t.uid, t.x, t.y, 1.5, fx);
    if (this.turn % 300 === 0) for (const [k, w] of this.who) if (w.seen < this.turn - 200) { this.who.delete(k); this.blown.delete(k); }
  }
  /** Metres since the last puff, if it is time for another; the way it goes. */
  private gone(id: number, x: number, y: number, gap: number): { w: Walk; c: number; s: number } | null {
    let w = this.who.get(id); if (!w || w.seen < this.turn - 30) { this.who.set(id, w = { x, y, d: R() * gap, seen: this.turn, side: 1 }); return null; } w.seen = this.turn;
    const dx = (x - w.x) * this.S, dy = (y - w.y) * this.S, l = Math.hypot(dx, dy); if (l < 0.02) return null; w.x = x; w.y = y; if (l > 4) return null; if ((w.d += l) < gap) return null; w.d = Math.min(w.d - gap, gap * 0.5); w.side = -w.side; return { w, c: dx / l, s: dy / l };
  }
  /** 3 = water, 2 = sand or earth, 1 = grass, 0 = stone; and how high it stands. */
  private on(x: number, y: number) { const g = this.g, h = standH(g.map, x, y); return { h, k: g.isWaterAt(x, y) && h < this.sea + 0.6 ? 3 : trackGround(g.map, x, y) }; }
  private take(n: number) { if (this.budget < n) return 0; this.budget -= n; this.stats.made += n; return n; }
  private puff(fx: Vfx3D, x: number, y: number, z: number, c: [number, number, number], s: number, a: number, vx: number, vz: number, up: number) { const l = 0.9 + R() * 0.2; fx.emit('dust', { x, y, z, vx, vy: up, vz, life: 0.75 + s * 0.6 + R() * 0.3, s0: s * 0.7, s1: s * 2.3, rot: R() * TAU, spin: (R() - 0.5) * 1.6, r: c[0] * l, g: c[1] * l, b: c[2] * l, a: a * 3.6, f0: 2, f1: 5.5, drag: 2.4, grav: -0.25 }); } // (the smoke picture is thin: as in attackFx.ts)
  private splash(fx: Vfx3D, x: number, z: number, k: number) {
    const n = this.take(fx.many(Math.round(9 + 9 * k))); if (!n) return; this.stats.splashes++; const y = this.sea + 0.05;
    for (let i = 0; i < n; i++) { const a = R() * TAU, v = (0.7 + R() * 1.3) * Math.sqrt(k); fx.emit('drop', { x: x + Math.cos(a) * 0.25 * k, y, z: z + Math.sin(a) * 0.25 * k, vx: Math.cos(a) * v, vy: (1.5 + R() * 1.8) * Math.sqrt(k), vz: Math.sin(a) * v, life: 0.6 + R() * 0.25, s0: 0.04 + R() * 0.05 * k, s1: 0.03, r: 0.86, g: 0.95, b: 1, a: 0.8, grav: 9.8 }); }
    for (let i = 0; i < 3; i++) this.puff(fx, x + (R() - 0.5) * k, y + 0.05, z + (R() - 0.5) * k, [0.9, 0.96, 1], (0.3 + R() * 0.3) * k, 0.13, 0, 0, 0.35);
  }
  private walk(id: number, x: number, y: number, kg: number, fx: Vfx3D, me: boolean) {
    const q = gait(kg), go = this.gone(id, x, y, q.gap); if (!go) return; const S = this.S, X = x * S - go.c * (me ? 0.5 : 0.1) - go.s * 0.14 * go.w.side * q.k, Z = y * S - go.s * (me ? 0.5 : 0.1) + go.c * 0.14 * go.w.side * q.k, at = this.on(X / S, Z / S); this.stats.steps++;
    if (at.k === 3) { this.splash(fx, X, Z, q.k); return; } const dry = 1 - 0.7 * this.damp(), c = at.k === 2 ? DRY : at.k ? TURF : STONE, a = (at.k === 2 ? 0.75 : at.k ? 0.3 : 0.18) * dry * (kg > 2 ? 1.4 : 1); if (a < 0.07) return;
    const n = this.take(fx.many(kg > 2 ? 9 : kg > 1 ? 7 : 3)); for (let i = 0; i < n; i++) { const b = (i + R()) / n * q.gap; this.puff(fx, X - go.c * b + (R() - 0.5) * 0.7 * q.k, at.h + 0.05 + R() * 0.12 * q.k, Z - go.s * b + (R() - 0.5) * 0.7 * q.k, c, q.k * (0.26 + R() * R() * 0.5), a * (0.45 + R() * 0.4), -go.c * 0.5 + (R() - 0.5) * 0.7 * q.k, -go.s * 0.5 + (R() - 0.5) * 0.7 * q.k, 0.3 + R() * 0.4); } // (strung out along the stride, so they run together into one trail)
    if (at.k === 2 && n && kg > 0.7) for (let i = fx.many(kg > 2 ? 6 : 2); i > 0; i--) fx.emit('drop', { x: X, y: at.h + 0.05, z: Z, vx: -go.c * (0.6 + R()) + (R() - 0.5), vy: 1 + R() * 1.2, vz: -go.s * (0.6 + R()) + (R() - 0.5), life: 0.4, s0: 0.03 * q.k + 0.01, s1: 0.02, r: 0.6, g: 0.5, b: 0.34, a: 0.9, grav: 9.8 });
  }
  /** A plume behind every wheel or tread. */
  private wheels(id: number, x: number, y: number, k: number, fx: Vfx3D) {
    const go = this.gone(id, x, y, 0.8); if (!go) return; const S = this.S, back = 1.7 * k, half = 0.85 * k; this.stats.wheels++;
    for (const sd of [-1, 1]) { const X = x * S - go.c * back - go.s * half * sd, Z = y * S - go.s * back + go.c * half * sd, at = this.on(X / S, Z / S); if (at.k === 3) { this.splash(fx, X, Z, 1.3 * k); continue; }
      const a = (at.k === 2 ? 0.55 : at.k ? 0.28 : 0.18) * (1 - 0.7 * this.damp()); if (a < 0.07 || !this.take(1)) continue; this.puff(fx, X, at.h + 0.2, Z, at.k === 2 ? DRY : at.k ? TURF : STONE, k * (0.9 + R() * 0.5), a, -go.c * (1 + R()) + (R() - 0.5), -go.s * (1 + R()) + (R() - 0.5), 0.6 + R() * 0.5); }
  }
  /** Wings and rotors low over the ground. `r` = half their span (m). */
  private wash(id: number, x: number, y: number, alt: number, r: number, dt: number, fx: Vfx3D) {
    const S = this.S, at = this.on(x, y), over = alt - Math.max(at.h, at.k === 3 ? this.sea : -99), reach = r * 2 + 2; if (over > reach || over < 0) return; const k = 1 - over / reach, w = (this.blown.get(id) ?? 0) - dt; if (w > 0) { this.blown.set(id, w); return; } this.blown.set(id, 0.09 + 0.1 * (1 - k));
    const n = this.take(fx.many(r > 3 ? 8 : 3)), c: [number, number, number] = at.k === 3 ? [0.94, 0.98, 1] : at.k === 2 ? DRY : at.k ? TURF : STONE, a = (at.k === 3 ? 0.5 : (at.k === 2 ? 0.55 : 0.26) * (1 - 0.6 * this.damp())) * k; if (!n || a < 0.05) return; this.stats.wash++; // (many small ones in a ring)
    for (let i = 0; i < n; i++) { const b = R() * TAU, d = r * (0.5 + R() * 0.5), X = x * S + Math.cos(b) * d, Z = y * S + Math.sin(b) * d, h = at.k === 3 ? this.sea : standH(this.g.map, X / S, Z / S), v = 3 + 3 * k; this.puff(fx, X, h + 0.15, Z, c, (0.6 + R() * 0.9) * (0.7 + r * 0.2), a * (0.5 + R() * 0.5), Math.cos(b) * v, Math.sin(b) * v, 0.4 + R() * 0.5); }
  }
}
