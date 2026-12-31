// t251: hive nests. In a survival match against the clock (and in one without a limit) the ground breaks open every so often and a nest
// grows there. Bugs crawl out of it, on top of the horde, for as long as it stands; blown up, it takes whoever is next to it along and the
// horde holds back for a while. A nest is an ordinary enemy that stands still, so every gun, blade and tower already works on it;
// explosives do it `boom` times the harm. The host decides everything; guests see it as they see any enemy.
import type { Overrun } from './Overrun';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';
import { dist } from '../core/math';

export const NEST = {
  id: 'hive_nest',
  /** seconds into the match for the first, between two, and how many stand at once */ first: 55, every: 75, max: 2,
  /** metres from the survivor it opens for, and between two nests */ minM: 20, maxM: 38, apartM: 18,
  /** health, + this share over a match, + this per extra survivor; what an explosion does to it */ hp: 1500, hpProg: 0.8, hpMate: 0.35, boom: 2.5,
  /** seconds from one brood to the next (at the start, at the end of a match), bugs in one, most of its own alive (a phone that hosts: fewer) */ gap0: 8, gap1: 5.5, brood: 2, own: 8, ownPhone: 5,
  /** seconds it needs to open before the first brood */ open: 3,
  /** blown up: metres and damage around it, seconds the horde holds back */ blastM: 6, blast: 420, lull: 9,
} as const;
const WAYS = ['east', 'southeast', 'south', 'southwest', 'west', 'northwest', 'north', 'northeast'] as const;

export class Nests {
  /** seconds to the next one */ t: number = NEST.first;
  /** test hooks */ stats = { opened: 0, blown: 0, hatched: 0 };
  constructor(private ov: Overrun) {}
  private get g() { return this.ov.g; }
  /** The nests standing now (guests too). */
  get open(): Enemy[] { return this.g.enemies.filter((e) => e.alive && !!e.data.nest); }
  /** The one closest to a survivor, for the HUD. */
  nearest(u: Vec): { e: Enemy; m: number } | null { let b: Enemy | null = null, bd = Infinity; for (const e of this.open) { const d = dist(e, u); if (d < bd) { bd = d; b = e; } } return b && { e: b, m: bd * this.ov.S }; }

  /** Host, every step of a timed match. `left`: seconds until it ends. */
  step(dt: number, left: number, final: boolean) {
    if ((this.t -= dt) > 0) return; this.t = NEST.every;
    if (final || left < 45 || this.open.length >= NEST.max) return;
    const at = this.spot(); if (at) this.dig(at);
  }
  /** Open ground a survivor can walk to, off everybody's toes. */
  private spot(): { at: Vec; who: Unit } | null {
    const ov = this.ov, g = this.g, all = ov.survivors().filter((p) => p.unit?.alive), who = (all.find((p) => !p.bot) ?? all[0])?.unit; if (!who) return null;
    for (let i = 0; i < 80; i++) {
      const a = Math.random() * Math.PI * 2, r = ov.px(NEST.minM + Math.random() * (NEST.maxM - NEST.minM)), q = { x: who.x + Math.cos(a) * r, y: who.y + Math.sin(a) * r };
      if (!ov.reachable(who, q)) continue;
      if (all.some((p) => dist(p.unit!, q) < ov.px(12)) || this.open.some((e) => dist(e, q) < ov.px(NEST.apartM)) || ov.stations.some((s) => dist(s, q) < ov.px(5)) || g.towers.some((t) => t.alive && dist(t, q) < ov.px(4))) continue;
      if (dist(g.hq, q) < ov.px(12) || g.parked.some((v) => dist(v, q) < ov.px(6)) || g.obstacles.some((o) => dist(o, q) < ov.px(5)) || g.map.pads.some(([x, y]) => dist({ x, y }, q) < ov.px(4))) continue; // not under a jeep, a log or the command post
      return { at: q, who };
    }
    return null;
  }
  dig({ at, who }: { at: Vec; who: Vec }): Enemy {
    const ov = this.ov, g = this.g, e = ov.spawnMob(NEST.id, at, 1); this.stats.opened++;
    e.maxHp = e.hp = Math.round(NEST.hp * (1 + NEST.hpProg * ov.prog) * (1 + NEST.hpMate * (ov.crew() - 1))); e.ov.spawnT = NEST.open; e.ov.mother = e.uid; // its own mother: neither it nor its brood holds up the horde
    const m = Math.round(dist(who, at) * ov.S), dir = WAYS[Math.round(((Math.atan2(at.y - who.y, at.x - who.x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
    ov.say(`🕳 A hive nest broke open ${m} m ${dir}. Blow it up to stop its bugs!`);
    g.fx({ kind: 'dust', x: at.x, y: at.y, r: ov.px(3), color: '#8a6a44', dur: 0.9 }); g.shake(6); g.noise('h_erupt', at.x, at.y, { lift: 0.5 }); return e;
  }
  /** Host: a nest's own step: a brood now and then. */
  tend(e: Enemy, dt: number) {
    const ov = this.ov; let bd = Infinity; for (const u of this.g.prey) if (u.alive) bd = Math.min(bd, dist(u, e)); e.progress = 0; e.pathLen = Number.isFinite(bd) ? bd : 99999;
    if (e.stunT > 0 || (e.ov.spawnT -= dt) > 0) return; e.ov.spawnT = NEST.gap0 + (NEST.gap1 - NEST.gap0) * ov.prog; if (ov.noSpawn) return;
    let own = 0; for (const o of ov.mobs) if (o.alive && o !== e && o.ov.mother === e.uid) own++;
    const n = Math.min(NEST.brood + (ov.prog > 0.5 ? 1 : 0), (ov.phoneHost ? NEST.ownPhone : NEST.own) - own);
    for (let i = 0; i < n; i++) { const a = Math.random() * 6.2832, r = ov.px(2.4), b = ov.spawnMob(i === 2 || (i === 1 && ov.prog > 0.25 && Math.random() < 0.5) ? 'hunter' : 'scavenger', ov.landNear({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r }), 1); b.ov.mother = e.uid; b.ov.pay = 0.6; b.ang = a; this.stats.hatched++; }
    if (n > 0) { this.g.fx({ kind: 'splat', x: e.x, y: e.y, r: 30, color: '#e8a83a', dur: 0.4 }); this.g.noise('h_hatch', e.x, e.y, { lift: 0.8 }); }
  }
  /** Host: it was destroyed. */
  blown(e: Enemy) {
    const ov = this.ov, g = this.g, r = ov.px(NEST.blastM); this.stats.blown++;
    g.splash(e.x, e.y, r, NEST.blast, 'explosive', { x: e.x, y: e.y }, 'boom_fire', { src: e.lastUnitSrc ?? e.lastSrc, ap: true } as never);
    for (let i = 0; i < 4; i++) { const a = i * 1.6 + e.uid; g.fx({ kind: 'boom', x: e.x + Math.cos(a) * r * 0.4, y: e.y + Math.sin(a) * r * 0.3, r: r * 0.4, dur: 0.45 + i * 0.12 }); }
    g.shake(12); g.sfx('mac', e.x, e.y); ov.calm(NEST.lull); this.t = Math.max(this.t, NEST.every * 0.5);
    ov.say(`💥 Nest destroyed! The horde holds back for ${NEST.lull} seconds`);
  }
}
