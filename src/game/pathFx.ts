// =============================================================================
// What the upgrade paths (src/data/paths.ts) add to a hit: marks, stuns, sparks that jump on, finishing blows, extra damage to
// bosses. The tower side packs them into HitOpts.up; Enemy.takeDamage unpacks them here. Host only, except the mark, which
// guests set too so they see it.
// =============================================================================
import type { CombatStats, HitOpts, HitUp, Vec } from '../core/types';
import type { Enemy } from '../entities/Enemy';
import type { Effect, Game } from './Game';

/** Seconds a mark lasts / between two stuns of the same enemy / a boss's share of a stun. */
export const MARK_S = 3, STUN_FREE_S = 3, STUN_BOSS = 0.25;
/** Every Nth shot stuns. */
export const STUN_EVERY = 4;
/** Sparks jump this far (px) for this share of the hit. */
export const ARC = { reach: 110, k: 0.5 };
/** Splinters: share of the shot's damage, how long they fly (s) and how fast (px/s). */
export const FRAG = { k: 0.5, life: 0.32, speed: 430 };
/** Seconds between two rings of shots / seconds of firing until a gun is at full speed, and to cool off. */
export const NOVA_S = 4, RAMP = { up: 4, down: 2 };

/** The extras of one shot, or undefined when the tower has none (most hits). */
export function hitUp(c: CombatStats, shotNo: number, hitscan: boolean): HitUp | undefined {
  const stun = c.stun && shotNo % STUN_EVERY === 0 ? c.stun : 0, slow = hitscan && !c.chain ? c.slow : 0;
  if (!(c.execute || c.bossDmg || c.hot || c.mark || stun || c.arc || slow)) return undefined;
  return { execute: c.execute, bossDmg: c.bossDmg, hot: !!c.hot, mark: c.mark, stun, arc: c.arc, slow };
}
const big = (e: Enemy) => !!(e.data.boss || e.data.bossKit || e.data.heavy || e.ov.brute);
/** Another player's monster is never finished off or stunned by a turret's extras. */
const person = (e: Enemy) => !!e.manual || e.turnedBy >= 0 || e.possessedBy >= 0;

/** Damage multiplier before shields and armour. */
export function upPre(e: Enemy, up?: HitUp): number {
  return (e.markT > 0 ? 1 + e.markAmt : 1) * (up?.bossDmg && big(e) ? 1 + up.bossDmg : 1);
}
export function setMark(e: Enemy, up?: HitUp) { if (up?.mark && !e.ally) { e.markAmt = e.markT > 0 ? Math.max(e.markAmt, up.mark) : up.mark; e.markT = MARK_S; } }
/** After a hit that the enemy (or its next layer) survived. `raw` = damage before shields and armour. */
export function upPost(g: Game, e: Enemy, raw: number, hit: HitOpts) {
  const up = hit.up!; setMark(e, up);
  if (up.slow && !e.data.boss) { e.slowAmt = Math.max(e.slowAmt, up.slow); e.slowT = Math.max(e.slowT, 1.6); e.markSlow(g); }
  if (up.stun) stun(g, e, up.stun);
  if (up.arc) arc(g, e, raw * ARC.k, up.arc, hit);
  if (e.alive && up.execute && !big(e) && !person(e) && !(e.data.split && !e.splitDone) && e.hp + e.shield <= e.maxHp * up.execute) e.finish(g);
}
export function stun(g: Game, e: Enemy, s: number) {
  if (g.time < e.stunFree || person(e)) return; // nobody is held forever
  const t = s * (e.data.boss || e.data.bossKit ? STUN_BOSS : e.data.heavy ? 0.6 : 1);
  e.stunT = Math.max(e.stunT, t); e.stunFree = g.time + t + STUN_FREE_S; g.stats.stuns++;
  g.fx({ kind: 'text', x: e.x, y: e.y - e.data.size * 0.5 - 8, text: '💫', color: '#fff3a0', dur: 0.7 });
}
function arc(g: Game, e: Enemy, dmg: number, n: number, hit: HitOpts) {
  const next: HitOpts = { ...hit, up: { ...hit.up, arc: 0, stun: 0 }, elem: undefined, kb: 0, zone: undefined, crit: false }; let from: Vec = { x: e.x, y: e.y - 6 };
  const near = g.enemies.filter((o) => o !== e && o.alive && o.targetable && (!o.data.air || hit.antiAir) && (o.x - e.x) ** 2 + (o.y - e.y) ** 2 < (ARC.reach + o.data.radius) ** 2)
    .sort((a, b) => (a.x - e.x) ** 2 + (a.y - e.y) ** 2 - (b.x - e.x) ** 2 - (b.y - e.y) ** 2).slice(0, n);
  for (const o of near) { g.fx({ kind: 'beam', x: from.x, y: from.y, x2: o.x, y2: o.y - 6, color: '#d6f6ff', width: 2.5, dur: 0.14, jag: 1 } as Effect); from = { x: o.x, y: o.y - 6 }; o.takeDamage(g, dmg, 'energy', e, next); }
}
