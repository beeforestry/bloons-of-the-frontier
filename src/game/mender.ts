// t265: the Mender Beetle. Hurt bugs and balloons around it get health back: it opens its wing cases, its glands swell for a moment (that is
// when to shoot it), and a green pulse runs over the ground. A balloon that has lost layers grows one back. It never heals itself or another
// Mender, so killing it always ends the healing, and pulses of several do not add up. In every mode: lanes (also Versus), survival, Hive
// Rounds and Last Signal. One that a Charmcap turned heals your troops and towers instead. Every screen runs its own pulse; only the host
// hands out the health.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import { act } from './acts';

export const MEND = {
  /** seconds between two pulses; the last `wind` of them its glands swell, for all to see */ every: 3.2, wind: 0.75,
  /** how far a pulse reaches: px on the lanes, metres in survival */ r: 140, ovM: 18,
  /** share of full health a pulse gives back: ordinary bugs and balloons, a person's monster, bosses and Brutes */ share: 0.12, turned: 0.04, boss: 0.012,
  /** charmed: your troops, your towers */ troop: 0.08, tower: 0.04,
  /** survival: it stays this far (m) from its prey while others of the hive are within `packM` of it, and only bites when it is the last */ holdM: 14, packM: 30,
  /** seconds a pulse is seen */ show: 0.9,
} as const;
/** A pulse on its way over the ground: who got something from it, and what. `at` = game time. */
export interface Pulse { x: number; y: number; r: number; at: number; from: Enemy; ally: boolean; hits: { o: Enemy | Unit | Tower; n: number; layer: boolean }[] }

export class Menders {
  pulses: Pulse[] = [];
  /** test hooks */ stats = { pulses: 0, healed: 0, layers: 0 };
  constructor(private g: Game) {}
  /** Reach of a pulse, map px. */
  reach(e: Enemy) { return e.hunt ? MEND.ovM / (this.g.map.mpp ?? 0.05) : MEND.r; }
  /** 0..1: how far its glands have swollen. */
  swell(e: Enemy) { return e.mending ? Math.max(0, Math.min(1, 1 - e.mendT / MEND.wind)) : 0; }
  /** Worth a pulse: hurt, or a balloon short of a layer; not one that another Mender has just seen to. */
  private needs(o: Enemy) { const d = o.data; return o.alive && !o.ally && !d.mender && !d.vine && !d.nest && !d.ship && !d.mirror && this.g.time - o.mendedAt > MEND.every * 0.9 && (o.hp < o.maxHp - 0.01 || o.canRegrow || o.gone > 0); }
  private near(e: Enemy, o: { x: number; y: number }, r: number) { return (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < r * r; }
  private patients(e: Enemy): (Enemy | Unit | Tower)[] {
    const g = this.g, r = this.reach(e);
    if (e.ally) return [...g.units.filter((u) => u.alive && !u.garrison && u.dropT <= 0 && u.health.hp < u.health.max - 0.5 && this.near(e, u, r)), ...g.towers.filter((t) => t.alive && t.health.hp < t.health.max - 0.5 && this.near(e, t, r))];
    return g.enemies.filter((o) => o !== e && this.needs(o) && this.near(e, o, r + o.data.radius));
  }
  /** Once a step for every Mender (Enemy.ts). */
  tick(e: Enemy, dt: number) {
    const g = this.g; if (!e.mending) {
      e.mendT = Math.max(MEND.wind, e.mendT - dt); if (e.mendT > MEND.wind || !this.patients(e).length) return; // it waits, glands ready, until somebody is hurt
      e.mending = true; act(e, 'mend', g.time, MEND.wind);
    }
    if ((e.mendT -= dt) > 0) return; e.mending = false; e.mendT = MEND.every; this.pulse(e);
  }
  private pulse(e: Enemy) {
    const g = this.g, p: Pulse = { x: e.x, y: e.y, r: this.reach(e), at: g.time, from: e, ally: e.ally, hits: [] }; this.stats.pulses++;
    for (const o of this.patients(e)) {
      if (!('data' in o && 'hpMul' in o)) { const h = (o as Unit | Tower).health, n = h.max * ('cell' in o ? MEND.tower : MEND.troop); if (!g.isClient) h.heal(n); p.hits.push({ o: o as Unit | Tower, n, layer: false }); continue; }
      const f = o as Enemy; f.mendedAt = g.time; const layer = f.canRegrow && f.hp >= f.maxHp - 0.01, limb = f.gone > 0 && f.hp >= f.maxHp - 0.01, big = f.data.boss || f.ov.brute;
      const n = layer ? 0 : Math.min(f.maxHp - f.hp, Math.max(1, f.maxHp * (f.turnedBy >= 0 ? Math.min(MEND.turned, f.data.boss ? MEND.boss : 1) : big ? MEND.boss : MEND.share)));
      if (!g.isClient) { if (limb) f.regrow1(); /* t293: whole again, it gets back what it lost, one at a time */ if (layer) { f.regrow(g); this.stats.layers++; } else { f.hp += n; this.stats.healed += n; } } p.hits.push({ o: f, n, layer });
    }
    this.pulses = this.pulses.filter((q) => g.time - q.at < MEND.show); this.pulses.push(p);
    let k = 0; for (const h of p.hits) if (h.n >= 1 && k++ < 6) g.fx({ kind: 'text', x: h.o.x, y: h.o.y - 26, text: `+${Math.round(h.n)}`, color: '#8dffb0', dur: 0.8 });
  }
  /** Survival: is there anybody of the hive around for it to hide behind? */
  company(e: Enemy) { const r = MEND.packM / (this.g.map.mpp ?? 0.05); return this.g.enemies.some((o) => o !== e && o.alive && !o.ally && !o.data.mender && !o.data.vine && !o.data.nest && !o.data.ship && this.near(e, o, r)); }
}
