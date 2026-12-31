// Travelling projectiles (darts, peas, shurikens, homing magic, lobbed melons, acid).
import type { DamageType, HitOpts, ProjectileKind } from '../core/types';
import { canHit } from '../systems/TargetingSystem';
import { ROCKET } from '../data/units';
import { dist2 } from '../core/math';
import type { Game } from '../game/Game';
import type { Enemy } from './Enemy';
import type { Tower } from './Tower';

export interface ProjectileOpts {
  kind: ProjectileKind; x: number; y: number; angle: number; speed: number; damage: number; type: DamageType;
  /** t209: a player's shot with nobody under the crosshair: it can only hit bodies as drawn, between these distances flown (map px) */ live?: [number, number]; /** ends against a wall above body height: it breaks the wall there, nobody is hurt */ wall?: boolean; tight?: number; /** t211: the bug the player had under the crosshair: the shot is for that one, it doesn't stop on others the crosshair passes over */ mark?: Enemy | null; /** t211: how far (map px) a bee looks for a new target; default 220 */ seek?: number;
  pierce: number; splash?: number; slow?: number; homing?: Enemy | null; lob?: { tx: number; ty: number; dur: number; arc?: number; /** t247 missile: rises and comes down nearly straight, crossing over at the top */ up?: boolean; /** a guided missile's place in its volley: how far from the target it aims (px) */ off?: { x: number; y: number } };
  /** t45 acid: lingering corrosive puddle left where it bursts. */
  pool?: { r: number; dur: number; dps: number; look?: PoolLook; by?: Tower };
  /** Upgrade paths: splinters sent out by the first body it hits; a splinter never hits that body (`not`). */
  frag?: number; not?: Enemy | null;
  hitsAir?: boolean; hitsGround?: boolean; scale?: number; hit?: HitOpts;
  /** t216: the Beebox this bee belongs to: with nobody to sting it waits around it (see HIVE in Tower.ts). */
  hive?: Tower;
  /** t104: counted in g.stats.projShots / projHits (predictive-aim hit-rate metric). */
  track?: boolean;
  /** t104: the centre (aimed) shot of a volley — counted separately in projAimShots / projAimHits. */
  aimed?: boolean;
  /** HE shell: detonates (splash) when its flight time runs out instead of just vanishing. */
  burst?: boolean;
}

/** Burning ground or honey left by an upgraded tower's shots (acid has no look of its own). */
export type PoolLook = 'fire' | 'honey';

/** How fast a glaive's flight turns (rad/s). */
export const BOOM_TURN = 3.1;
export class Projectile {
  x: number; y: number; vx: number; vy: number; angle: number;
  alive = true; life = 2.2; spin = 0;
  /** Cosmetic bookkeeping only. */
  fxStarted = false; fxSplinter = false;
  private hit = new Set<Enemy>();
  private pierce: number;
  private lobT = 0; private sx: number; private sy: number;
  readonly origin: { x: number; y: number };
  constructor(readonly o: ProjectileOpts) {
    this.x = this.sx = o.x; this.y = this.sy = o.y; this.angle = o.angle;
    this.vx = Math.cos(o.angle) * o.speed; this.vy = Math.sin(o.angle) * o.speed;
    this.pierce = o.pierce;
    this.origin = { x: o.x, y: o.y };
    if (o.lob) this.life = Math.max(this.life, o.lob.dur + 0.5); // a missile across the whole map flies longer than any shot
    if (o.kind === 'bee') { this.life = 3.2; this.height = 14; }
  }
  /** t216: a bee with nobody to sting, circling its hive until something comes into reach. `hover` = metres over the ground in first person. */
  waiting = false; hover = 0; private orb: { r: number; a: number; w: number } | null = null;
  /** t211: start on the line the player looks down (map px), not at the 2D sprite's muzzle. */
  startAt(x: number, y: number) { this.x = this.sx = this.origin.x = x; this.y = this.sy = this.origin.y = y; }
  /** Height above ground for lobbed shots (render offset). */
  height = 0;
  /** Boomerang: arcs out and curves back to the thrower; enemies can be hit again on the return. */
  /** Player who fired it (co-op COMBO attribution). */
  owner = 0;
  private boomT = 0; private returned = false; private burstDone = false;
  update(g: Game, dt: number) {
    this.life -= dt;
    if (this.o.kind === 'boomerang') {
      this.boomT += dt;
      const turn = BOOM_TURN; // rad/s curve -> ~1s loop
      this.angle += turn * dt;
      this.vx = Math.cos(this.angle) * this.o.speed; this.vy = Math.sin(this.angle) * this.o.speed;
      if (!this.returned && this.boomT > 0.5) { this.returned = true; this.hit.clear(); }
      if (this.boomT > 1.05) { this.alive = false; return; }
    }
    this.spin += dt * 14;
    if (this.life <= 0) { this.alive = false; if (this.o.burst && this.o.splash) g.splash(this.x, this.y, this.o.splash, this.o.damage, this.o.type, this.origin, this.o.kind === 'rocket' ? g.rocketLook() : 'boom', this.o.hit); else if (this.o.wall && this.o.splash) { g.blocks.blast(this.x, this.y, this.o.splash, this.o.damage); g.fx({ kind: 'boom', x: this.x, y: this.y, r: this.o.splash * 0.6, dur: 0.4 }); g.sfx('explosion', this.x, this.y); } return; }
    const o = this.o;
    if (o.lob) {
      this.lobT += dt / o.lob.dur;
      if (o.lob.off && o.mark?.alive && this.lobT < 0.9) { // a missile corrects its course towards where its target will be
        const p = g.leadLob(o.mark, (1 - this.lobT) * o.lob.dur, 0), q = Math.min(1, dt * 5); o.lob.tx += (p.x + o.lob.off.x - o.lob.tx) * q; o.lob.ty += (p.y + o.lob.off.y - o.lob.ty) * q;
      }
      const t = Math.min(1, this.lobT), k = o.lob.up ? t * t * (3 - 2 * t) : t, x0 = this.x, y0 = this.y - this.height;
      this.x = this.sx + (o.lob.tx - this.sx) * k; this.y = this.sy + (o.lob.ty - this.sy) * k;
      this.height = Math.sin(t * Math.PI) * (o.lob.arc ?? 90);
      if (o.lob.up && dt > 0) this.angle = Math.atan2(this.y - this.height - y0, this.x - x0); // its nose follows the curve as drawn on the map
      if (t >= 1 && o.track) { const R = o.splash ?? 40; if (g.enemies.some((e) => e.alive && dist2(e, this) <= (R + e.data.radius) ** 2 && canHit(e, { hitsAir: o.hitsAir, hitsGround: o.hitsGround, antiAir: o.hit?.antiAir }))) { g.stats.projHits++; if (o.aimed) g.stats.projAimHits++; } }
      if (t >= 1) { this.alive = false; g.splash(this.x, this.y, o.splash ?? 40, o.damage, o.type, this.origin, o.kind === 'missile' ? 'blast' : o.kind === 'melon' ? 'boom_fire' : o.kind.startsWith('acid') ? 'acid' : 'boom', o.hit, o.slow); if (o.pool) g.acidPool(this.x, this.y, o.pool, o.slow, o.type, o.hit); if (o.frag) g.splinter(o, this.x, this.y, null); }
      return;
    }
    if (o.kind === 'bee') {
      // Hovering bee drone: re-acquire nearby enemy if original target died, weave gently, then dive to sting and die
      const hive = o.hive; if (this.waiting && (!hive?.alive || o.homing?.alive)) { this.waiting = false; this.orb = null; } // off it goes; with the hive sold or destroyed it looks around for itself and tires out
      if (!this.waiting && !o.homing?.alive) {
        let best: Enemy | null = null, bestD2 = (o.seek ?? 220) ** 2;
        for (const e of g.enemies) {
          if (!e.alive || !canHit(e, { hitsAir: o.hitsAir, hitsGround: o.hitsGround, antiAir: o.hit?.antiAir })) continue;
          const d2 = dist2(e, this);
          if (d2 < bestD2) { bestD2 = d2; best = e; }
        }
        o.homing = best; if (!best && hive?.alive && hive.combat!.room) { this.waiting = true; hive.combat!.guard++; o.seek = undefined; o.mark = null; } // t216: back home, to wait with the others
      }
      this.height = 14 + Math.sin(this.spin * 0.72) * 5;
      if (this.waiting) { // t216: its own lap around the hive, some close by, a few far out
        const R = hive!.range(hive!.t.combat!.range), b = (this.orb ??= { r: 22 + Math.random() ** 1.8 * R * 0.42, a: Math.atan2(this.y - hive!.y, this.x - hive!.x) + (Math.random() - 0.5) * 2, w: (Math.random() < 0.7 ? 1 : -1) * (60 + Math.random() * 50) });
        if (!this.hover) this.hover = 1.2 + Math.random() * 2.4;
        b.a += (b.w / b.r) * dt; const r = b.r * (1 + Math.sin(this.spin * 0.13 + b.w) * 0.16), tx = Math.max(0, Math.min(g.map.width, hive!.x + Math.cos(b.a) * r)), ty = Math.max(0, Math.min(g.map.height, hive!.y + Math.sin(b.a) * r * 0.85));
        const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy), v = Math.min(o.speed, d * 3.5); if (d > 0.5) { this.angle = Math.atan2(dy, dx); this.vx = (dx / d) * v; this.vy = (dy / d) * v; } else this.vx = this.vy = 0;
        this.life = 3.2; this.height = 12 + this.hover * 7 + Math.sin(this.spin * 0.72) * 5;
      } else if (o.homing && o.homing.alive) {
        const d2 = dist2(o.homing, this);
        const weave = d2 > 45 * 45 ? Math.sin(this.spin * 0.55) * 0.35 : 0;
        const want = Math.atan2(o.homing.y - this.y, o.homing.x - this.x) + weave;
        let d = want - this.angle;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        this.angle += Math.max(-11 * dt, Math.min(11 * dt, d));
        this.vx = Math.cos(this.angle) * o.speed; this.vy = Math.sin(this.angle) * o.speed;
      }
    } else if (o.homing && o.homing.alive) {
      const want = Math.atan2(o.homing.y - this.y, o.homing.x - this.x), turn = o.kind === 'rocket' ? ROCKET.turn : 8;
      let d = want - this.angle;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.angle += Math.max(-turn * dt, Math.min(turn * dt, d));
      this.vx = Math.cos(this.angle) * o.speed; this.vy = Math.sin(this.angle) * o.speed;
    }
    this.x += this.vx * dt; this.y += this.vy * dt;
    if (this.x < -50 || this.y < -50 || this.x > g.map.width + 50 || this.y > g.map.height + 50) { this.alive = false; return; }
    if (this.waiting) return;
    if (o.live) { const f = Math.hypot(this.x - this.sx, this.y - this.sy); if (f < o.live[0] || f > o.live[1]) return; }
    const only = o.mark?.alive && !this.hit.has(o.mark) ? o.mark : null;
    for (const e of g.enemies) {
      if (!e.alive || this.hit.has(e) || e === o.not || (only && e !== only) || (o.live && e.data.air)) continue;
      if (!canHit(e, { hitsAir: o.hitsAir, hitsGround: o.hitsGround, antiAir: o.hit?.antiAir })) continue;
      if (dist2(e, this) > ((e.data.radius + 6) * (e === o.mark ? 1 : o.tight ?? 1)) ** 2) continue;
      if (o.track && this.hit.size === 0) { g.stats.projHits++; if (o.aimed) g.stats.projAimHits++; }
      this.hit.add(e); if (o.frag && this.hit.size === 1 && !this.burstDone) { this.burstDone = true; g.splinter(o, this.x, this.y, o.splash ? null : e); }
      if (o.splash) { this.alive = false; g.splash(this.x, this.y, o.splash, o.damage, o.type, this.origin, o.kind === 'rocket' ? g.rocketLook() : o.kind === 'flak' ? 'boom_fire' : o.kind.startsWith('acid') ? 'acid' : 'boom', o.hit, o.slow); if (o.pool) g.acidPool(this.x, this.y, o.pool, o.slow, o.type, o.hit); return; }
      if (g.combatFx && (o.kind === 'bullet' || o.kind === 'dart' || o.kind === 'arrow' || o.kind === 'shuriken' || o.kind === 'laser' || o.kind === 'rail'))
        g.recordCombat({ type: 'impact', x: this.x, y: this.y - this.height, kind: o.kind, color: e.data.family === 'bloon' ? e.data.color : '#ffe0a0', alt: e.ov.alt });
      e.takeDamage(g, o.damage, o.type, this.origin, o.hit);
      if (o.slow) { e.slowAmt = Math.max(e.slowAmt, o.slow); e.slowT = 1.6; e.markSlow(g); }
      if (o.pool) g.acidPool(e.x, e.y, o.pool, o.slow, o.type, o.hit);
      if (--this.pierce <= 0) { this.alive = false; return; }
    }
  }
}
