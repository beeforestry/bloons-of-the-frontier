// t237: wasps in survival (the lanes' Hive Gargoyle). They circle a survivor a few metres up, spit acid from there, then rear back and
// dive to sting, and climb away again. The host flies them; guests glide to its positions like they do for balloons.
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import { standH } from '../data/terrain';
import { blockDepth } from '../data/osmBlocks';
import { dist } from '../core/math';
import { FLY, WASP } from './data';
import type { Overrun } from './Overrun';

export const isWasp = (id: string) => id === 'gargoyle';
type St = { mode: 'circle' | 'rear' | 'dive' | 'climb'; t: number; ax: number; ay: number; az: number };

export class Wasps {
  /** test hooks */
  stats = { dives: 0, stings: 0, spits: 0 };
  private st = new WeakMap<Enemy, St>();
  constructor(private ov: Overrun) {}
  mode(e: Enemy) { return this.st.get(e)?.mode ?? 'circle'; }
  private floor(x: number, y: number) { const m = this.ov.g.map; return standH(m, x, y) + (blockDepth(m, x, y) > 0.35 ? FLY.roofM : 0); }
  /** One step of flight (host). */
  step(e: Enemy, dt: number) {
    const ov = this.ov, g = ov.g, m = g.map, S = ov.S, v = e.ov; let u: Unit | null = null, bd = Infinity;
    for (const q of g.units) if (q.alive && q.dropT <= 0) { const d = dist(q, e); if (d < bd) { bd = d; u = q; } }
    const alt = (v.alt ??= this.floor(e.x, e.y) + 5), vel = (v.vel ??= [0, 0, 0]); e.progress = 0; e.pathLen = u ? bd : 99999; if (!u) return;
    let s = this.st.get(e); if (!s) this.st.set(e, s = { mode: 'circle', t: 1.2 + (e.uid % 5) * 0.5, ax: 0, ay: 0, az: 0 });
    s.t -= dt; const d = bd * S, uh = standH(m, u.x, u.y), chest = uh + 1.3, to = Math.atan2(u.y - e.y, u.x - e.x), slow = (1 - e.slowAmt) * e.crippleK, sees = () => ov.canSee(e, u!, alt - standH(m, e.x, e.y), 1.3);
    let wx = 0, wy = 0, goal = Math.max(uh, this.floor(e.x, e.y)) + WASP.highM + Math.sin(g.time * 1.3 + e.uid) * 0.7, sp: number = WASP.mps, face = to;
    if (s.mode === 'circle') {
      // in from afar, then round and round; each at its own distance, half of them the other way about
      const R = WASP.ringM + (e.uid % 4) * 0.9, off = Math.max(-1, Math.min(1, (d - R) / 4)), a = to + (e.uid % 2 ? 1 : -1) * (Math.PI / 2) * (1 - Math.abs(off)) + (off < 0 ? Math.PI : 0); wx = Math.cos(a); wy = Math.sin(a);
      if (d < 26 && v.abilCd <= 0 && s.t > 0.6 && sees()) { v.abilCd = WASP.spitEvery * (0.8 + Math.random() * 0.5); this.stats.spits++; ov.powers.spit(e, u); }
      if (s.t <= 0) { if (d < WASP.diveM && sees()) { s.mode = 'rear'; s.t = WASP.rearS; g.sfx('ability', e.x, e.y); } else s.t = 0.4; }
    } else if (s.mode === 'rear') { // the tell: it hangs still and leans back, then goes for where you stand now
      wx = -Math.cos(to) * 0.35; wy = -Math.sin(to) * 0.35; goal = alt + 1;
      if (s.t <= 0) { s.mode = 'dive'; s.t = 1.5; this.stats.dives++; s.ax = u.x + Math.cos(to) * ov.px(1.5); s.ay = u.y + Math.sin(to) * ov.px(1.5); s.az = chest; }
    } else if (s.mode === 'dive') {
      const a = Math.atan2(s.ay - e.y, s.ax - e.x), left = Math.hypot(s.ax - e.x, s.ay - e.y) * S; wx = Math.cos(a); wy = Math.sin(a); face = a; sp = WASP.diveMps; goal = s.az;
      if (d < ov.bodyM(e) + ov.unitBody(u) + 0.6 && Math.abs(alt - chest) < 1.7) { this.stats.stings++; ov.struck(e, u, WASP.sting * Math.min(2.2, v.biteK ?? 1)); s.mode = 'climb'; s.t = 1.1; }
      else if (left < 0.6 || s.t <= 0) { s.mode = 'climb'; s.t = 1.1; }
    } else { const a = e.ang; wx = Math.cos(a); wy = Math.sin(a); face = a; goal += 1.5; sp = WASP.mps * 1.3; if (s.t <= 0) { s.mode = 'circle'; s.t = WASP.diveEvery * (0.75 + Math.random() * 0.5); } }
    // over the walls, never through them
    const R = 0.5, ahead = ov.px(1.4), need = Math.max(this.floor(e.x, e.y), this.floor(e.x + wx * ahead, e.y + wy * ahead)) + R; goal = Math.max(goal, need);
    const k = 1 - Math.exp(-dt * (s.mode === 'dive' ? 9 : 4)), blocked = alt < need - 0.6; vel[0] += (wx * sp * slow * (blocked ? 0 : 1) - vel[0]) * k; vel[1] += (wy * sp * slow * (blocked ? 0 : 1) - vel[1]) * k;
    const rise = s.mode === 'dive' ? 11 : 7; vel[2] += (Math.max(-rise, Math.min(rise, (goal - alt) * (s.mode === 'dive' ? 5 : 2.4))) - vel[2]) * k; if (s.mode === 'rear') vel[2] = Math.max(vel[2], 4 * dt);
    v.alt = Math.max(this.floor(e.x, e.y) + 0.3, alt + vel[2] * dt);
    const nx = e.x + ov.px(vel[0] * dt), ny = e.y + ov.px(vel[1] * dt); if (blocked && alt < this.floor(nx, ny) + 0.3) { /* rises first */ } else { e.x = Math.max(12, Math.min(m.width - 12, nx)); e.y = Math.max(12, Math.min(m.height - 12, ny)); }
    let da = face - e.ang; da = Math.atan2(Math.sin(da), Math.cos(da)); e.ang += da * (1 - Math.exp(-dt * 8));
    for (const o of ov.mobs) if (o !== e && o.alive && isWasp(o.data.id)) { const dx = e.x - o.x, dy = e.y - o.y, l = Math.hypot(dx, dy), w = ov.px(1.8); if (l > 0.01 && l < w) { e.x += (dx / l) * (w - l) * 0.12; e.y += (dy / l) * (w - l) * 0.12; } }
  }
}
