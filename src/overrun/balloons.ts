// t230: balloons in survival. They float over the walls in flocks, come down on the nearest survivor and burst on whoever they touch.
// Popping one reveals the next colour, as on the lanes. The host flies them; guests glide to its positions (Sync.ts sends `alt`).
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import { VINE } from '../game/vines';
import type { Vec } from '../core/types';
import { ENEMIES } from '../data/enemies';
import { standH } from '../data/terrain';
import { dist } from '../core/math';
import { FLY, OV_BLOONS } from './data';
import type { Overrun } from './Overrun';

export const isBalloon = (id: string) => id in OV_BLOONS;

/** A flock for how far the match has got (0..1): a few colours, tougher ones later on. */
export function flock(prog: number, rnd: () => number = Math.random): string[] {
  if (prog > 0.35 && rnd() < 0.12 + 0.2 * prog) return rnd() < 0.5 ? ['lead', 'red', 'blue'] : ['ceramic', 'green'];
  const top = Math.min(4, Math.floor(prog * 5 + rnd() * 1.6)), colours = ['red', 'blue', 'green', 'yellow', 'pink'], n = 3 + Math.floor(rnd() * (1.5 + 2 * prog));
  return Array.from({ length: n }, (_, i) => colours[Math.max(0, top - (i % 3))]);
}

export class Balloons {
  stats = { bursts: 0, layers: 0 };
  constructor(private ov: Overrun) {}
  /** Survival's own health for a layer (the lanes' 1-5 would vanish at the first bullet). */
  dress(e: Enemy) { const b = OV_BLOONS[e.data.id]; if (b) e.maxHp = e.hp = Math.round(b.hp * (e.ov.hpK ?? 1)); }
  private floor(x: number, y: number) { const m = this.ov.g.map; return standH(m, x, y) + (this.ov.g.blocks.depth(x, y) > 0.35 ? FLY.roofM : 0); }
  spawn(id: string, at: Vec, hpMul: number, alt?: number, biteK = hpMul, pay = 1): Enemy {
    const e = this.ov.spawnMob(id, at, hpMul, biteK, pay); this.dress(e); e.ov.alt = alt ?? this.floor(at.x, at.y) + 5 + Math.random() * 3; return e;
  }
  /** A layer of `e` just popped and it became `e.data`: siblings (lead and ceramic hold two) come out beside it. */
  popped(e: Enemy, count: number) {
    this.stats.layers++; this.dress(e);
    for (let i = 1; i < count; i++) { const a = Math.random() * 6.283; this.spawn(e.data.id, { x: e.x + Math.cos(a) * this.ov.px(1.2), y: e.y + Math.sin(a) * this.ov.px(1.2) }, e.ov.hpK ?? 1, (e.ov.alt ?? 0) + 0.4, e.ov.biteK, e.ov.pay); }
  }
  /** The Sky Colossus is down: what it carried spills out. */
  spill(e: Enemy) {
    for (const [i, id] of ['ceramic', 'ceramic', 'pink', 'pink', 'yellow', 'yellow'].entries()) { const a = i * 1.047; this.spawn(id, { x: e.x + Math.cos(a) * this.ov.px(2.4), y: e.y + Math.sin(a) * this.ov.px(2.4) }, 1, (e.ov.alt ?? 0) + (i % 2) - 0.5, e.ov.biteK); }
  }
  /** t235: one that a Charmcap turned drifts over the walls to `to` (an old friend, or the survivor it follows). */
  glide(e: Enemy, to: Vec & { ov?: { alt?: number } }, dt: number) {
    const ov = this.ov, m = ov.g.map, ang = (e.ang = Math.atan2(to.y - e.y, to.x - e.x)), R = ov.bodyM(e), ahead = ov.px(1.6 + R), k = ov.px((OV_BLOONS[e.data.id]?.mps ?? (e.data.id === 'gargoyle' ? 5.5 : 4)) * 1.2) * dt;
    const need = Math.max(this.floor(e.x, e.y), this.floor(e.x + Math.cos(ang) * ahead, e.y + Math.sin(ang) * ahead)) + R + 0.25, near = dist(e, to) < ov.px(10);
    const goal = Math.max(need, near ? (to.ov?.alt ?? standH(m, to.x, to.y) + 1.6) : this.floor(e.x, e.y) + 4.5), alt = e.ov.alt!;
    e.ov.alt = alt + Math.max(-3.2 * dt, Math.min(6 * dt, goal - alt)); if (e.ov.alt < need - 0.6) return;
    e.x = Math.max(12, Math.min(m.width - 12, e.x + Math.cos(ang) * k)); e.y = Math.max(12, Math.min(m.height - 12, e.y + Math.sin(ang) * k));
  }
  /** One step of flight (host). */
  step(e: Enemy, dt: number) {
    const ov = this.ov, g = ov.g, m = g.map, b = OV_BLOONS[e.data.id], v = e.ov, S = ov.S; if (!b) return;
    let u: Unit | null = null, bd = Infinity; for (const q of g.units) if (q.alive && q.dropT <= 0) { const d = dist(q, e); if (d < bd) { bd = d; u = q; } }
    if (e.data.vine && !g.isClient) { if ((v.life = (v.life ?? VINE.life) - dt) <= 0) { g.vines.burst(e); return; } const o = g.vines.prey(e); u = o as Unit | null; bd = o ? dist(o, e) : Infinity; } // t244: a balloon bomb takes towers too
    e.progress = 0; e.pathLen = u ? bd : 99999; let alt = (v.alt ??= this.floor(e.x, e.y) + 5);
    if (!u) return;
    const d = bd * S, uh = standH(m, u.x, u.y), R = ov.bodyM(e), t = g.time + e.uid * 1.7, back = v.biteCd > 0; // a Colossus drifts off a little after a hit
    const ang = Math.atan2(u.y - e.y, u.x - e.x) + (d > 5 ? Math.sin(t * 0.7) * 0.45 : 0) + (back ? Math.PI : 0); e.ang = ang;
    let sp = b.mps * (1 - e.slowAmt) * e.crippleK * (back ? 0.5 : 1); const ahead = ov.px(1.6 + R), k = ov.px(1);
    const nx = e.x + Math.cos(ang) * sp * k * dt, ny = e.y + Math.sin(ang) * sp * k * dt;
    // never through a wall: it waits in front of one until it has risen over it
    const need = Math.max(this.floor(e.x, e.y), this.floor(e.x + Math.cos(ang) * ahead, e.y + Math.sin(ang) * ahead)) + R + 0.25;
    const goal = Math.max(need, d < 13 && !back ? uh + 1.1 : Math.max(uh, this.floor(e.x, e.y)) + 5 + Math.sin(t) * 0.8);
    alt += Math.max(-3.2 * dt, Math.min((need > alt ? 7 : 3) * dt, goal - alt)); v.alt = alt;
    if (alt < need - 0.6) sp = 0;
    if (sp > 0 && nx > 12 && ny > 12 && nx < m.width - 12 && ny < m.height - 12) { e.x = nx; e.y = ny; }
    for (const o of g.enemies) if (o !== e && o.alive && o.ov.alt != null && isBalloon(o.data.id)) { const dx = e.x - o.x, dy = e.y - o.y, l = Math.hypot(dx, dy), w = ov.px(R + ov.bodyM(o)); if (l > 0.01 && l < w) { e.x += (dx / l) * (w - l) * 0.1; e.y += (dy / l) * (w - l) * 0.1; } }
    if (e.data.vine) { if (bd * S < R + (u instanceof Unit ? ov.unitBody(u) : g.towerRadius((u as Tower).data.id) * S) + 0.6 && alt - R < uh + 3) g.vines.burst(e); return; }
    if (back || bd * S > R + ov.unitBody(u) + 0.35 || alt - R > uh + 2.1 || alt + R < uh) return;
    ov.struck(e, u, b.burst * (e.data.boss ? 1 : 3) * Math.min(2.2, v.biteK ?? 1)); this.stats.bursts++;
    if (e.data.boss) { v.biteCd = 1.6; g.sfx('smash', e.x, e.y); return; }
    g.fx({ kind: 'pop', x: e.x, y: e.y, r: 26, color: e.data.color, dur: 0.3, balloon: e.data.id });
    g.recordCombat({ type: 'pop', x: e.x, y: e.y, kind: e.data.id, color: e.data.color, alt }); if (!g.sfx3d('pop', e.x, e.y, alt - uh)) g.sfx('pop', e.x, e.y);
    ov.recycleMob(e);
  }
}
/** Colours in the order they come off, for the bestiary and tests. */
export const layersOf = (id: string): string[] => { const out = [id]; for (let c = ENEMIES[id]?.children; c && out.length < 12; c = ENEMIES[c.id]?.children) out.push(c.id); return out; };
