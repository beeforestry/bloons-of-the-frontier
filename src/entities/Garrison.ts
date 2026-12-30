// =============================================================================
// GARRISONS + MAP OBJECTS
//  Garrisonable: anything troops can enter (cover towers, stone walls, combat
//  towers (1 slot), and neutral map structures: bunker / watchtower / ruins).
//  Garrisoned troops take less projectile damage (protect) and gain range.
//  Obstacle: destructible rocks / fallen logs blocking build cells; explosive
//  splash, Cherry Pods and the MAC clear them and free the cells.
//  Barrier: path objects (Wall-Nut blocker, Cherry Bomb pod) placed ON the road.
// =============================================================================
import { nextId } from '../core/math';
import type { BarrierStats, TowerData, Vec } from '../core/types';
import { PATHS, buildTier, canStep, noUp, planNext, stepAt, type Up } from '../data/paths';
import { stun } from '../game/pathFx';
import type { Cell } from '../systems/PlacementSystem';
import type { Game } from '../game/Game';
import type { Unit } from './Unit';

export interface Garrisonable {
  uid: number; x: number; y: number; alive: boolean;
  garrisoned: Unit[];
  gName(): string;
  gSlots(): number;
  /** Damage reduction for troops inside (0..1). */
  gProtect(): number;
  /** Range bonus for troops inside. */
  gRange(): number;
  gOpen(): boolean;
}
export const gFree = (s: Garrisonable) => s.gSlots() - s.garrisoned.length;
export function gEnter(s: Garrisonable, u: Unit): boolean {
  if (gFree(s) <= 0 || !s.gOpen() || u.garrison || u.isWorker || u.data.vehicle) return false;
  s.garrisoned.push(u); u.garrison = s;
  return true;
}
export function gLeave(s: Garrisonable, u: Unit) {
  s.garrisoned = s.garrisoned.filter((x) => x !== u);
  if (u.garrison === s) { u.y += 30; u.garrison = null; }
}
export function gEject(s: Garrisonable) { for (const u of [...s.garrisoned]) gLeave(s, u); }

export type EnvKind = 'bunker' | 'watchtower' | 'ruins' | 'garita';
const ENV_INFO: Record<EnvKind, { name: string; slots: number; sprite: string }> = {
  bunker: { name: 'Old Bunker', slots: 4, sprite: 'env_bunker' },
  watchtower: { name: 'Stone Watchtower', slots: 2, sprite: 'env_watchtower' },
  ruins: { name: 'Ruins', slots: 3, sprite: 'env_ruins' },
  garita: { name: 'Garita (El Morro Sentry Box)', slots: 2, sprite: 'env_garita' },
};
/** Neutral map structure: +35% range, -50% projectile damage for troops inside. */
export class EnvStructure implements Garrisonable {
  readonly uid = nextId();
  alive = true;
  garrisoned: Unit[] = [];
  cells: Cell[] = [];
  /** Blown to pieces (src/game/blocks.ts): nobody can hold it any more. */
  broken = false;
  constructor(readonly kind: EnvKind, public x: number, public y: number) {}
  get sprite() { return ENV_INFO[this.kind].sprite; }
  gName() { return ENV_INFO[this.kind].name; }
  gSlots() { return this.broken ? 0 : ENV_INFO[this.kind].slots; }
  gProtect() { return 0.5; }
  gRange() { return 0.35; }
  gOpen() { return !this.broken; }
  update() { this.garrisoned = this.garrisoned.filter((u) => u.alive); }
}

export class Obstacle {
  readonly uid = nextId();
  alive = true;
  hp: number; readonly maxHp: number;
  cells: Cell[] = [];
  hitFlash = 0;
  /** Set when this obstacle chokes a blocked shortcut trail. */
  shortcut: import('../systems/Shortcuts').Shortcut | null = null;
  constructor(readonly kind: 'rock' | 'log', public x: number, public y: number, public ang = 0, hp?: number) { this.hp = this.maxHp = hp ?? (kind === 'rock' ? 140 : 90); }
  get sprite() { return this.kind === 'rock' ? 'obs_rock' : 'obs_log'; }
  /** Only explosive / fire blasts and the MAC can clear terrain. A shortcut
   *  rockslide only yields to big blasts (MAC / pods / Cherry) or Demolish,
   *  so opening it is always a deliberate choice. */
  blast(g: Game, n: number) {
    if (!this.alive || g.isClient) return;
    if (this.shortcut && n < 999) { if (Math.random() < 0.05) g.fx({ kind: 'text', x: this.x, y: this.y - 40, text: 'too solid — Orbital Barrage or Demolish', color: '#d8c8a8', dur: 0.8 }); return; }
    this.hp -= n; this.hitFlash = 0.1;
    if (this.hp <= 0) g.clearObstacle(this);
  }
}

export class Barrier {
  readonly uid = nextId();
  alive = true;
  hp: number; maxHp: number;
  readonly garrison = null;
  dropT = 0;
  fuse = -1;
  hitFlash = 0;
  /** Upgrade paths, like a tower's (src/data/paths.ts). */
  up: Up = noUp();
  private now: BarrierStats | null = null; private sprouted = false; private podT = 0; /** Pod: how many times it went off. */ private went = 0;
  constructor(readonly data: TowerData, public x: number, public y: number, readonly lane: number) {
    this.hp = this.maxHp = this.b.hp;
  }
  get b(): BarrierStats { return (this.now ??= buildTier(this.data, this.up).barrier!); }
  get t() { return buildTier(this.data, this.up); }
  get blockCap() { return this.b.blockCap; }
  get isPod() { return !!this.b.blast && !!this.data.tiers[0].barrier!.blast; }
  /** Pod: recharging between two blasts. */
  get resting() { return this.podT > 0; }
  owner = 0;
  canUp(p: number) { return this.alive && !!PATHS[this.data.id] && canStep(this.up, p); }
  upCost(g: Game, p: number) { return this.canUp(p) ? Math.max(5, Math.round((stepAt(this.data.id, p, this.up[p])!.cost * (1 - g.discountAt(this))) / 5) * 5) : Infinity; }
  get plan() { return PATHS[this.data.id] ? planNext(this.up, this.uid) : null; }
  upgrade(g: Game, p?: number): boolean {
    const path = p ?? this.plan; if (path == null || !this.canUp(path) || this.fuse >= 0) return false;
    if (!g.res.spend({ credits: this.upCost(g, path) })) return false;
    const n = [...this.up] as Up; n[path]++; this.setUp(n); this.showUp(g, path); g.sfx2dCue('upgrade');
    return true;
  }
  /** More health comes on top of what is left. */
  setUp(up: Up) { this.up = [...up] as Up; this.now = null; const gain = this.b.hp - this.maxHp; this.maxHp = this.b.hp; if (gain > 0) this.hp += gain; }
  showUp(g: Game, path: number) {
    const p = PATHS[this.data.id]![path]; if (!this.up[path]) return;
    g.fx({ kind: 'ring', x: this.x, y: this.y, r: 34 + this.up[path] * 10, color: p.color, dur: 0.6 });
    g.fx({ kind: 'text', x: this.x, y: this.y - 40, text: p.steps[this.up[path] - 1].name + '!', color: '#ffe27a', dur: 1.2 });
  }
  takeDamage(g: Game, n: number) {
    if (!this.alive || g.isClient) return;
    this.hp -= n; this.hitFlash = 0.08;
    if (this.hp > 0) return;
    if (this.isPod) { if (this.podT > 0) this.alive = false; else this.detonate(g); return; }
    if (this.b.spite) g.bigBlast(this.x, this.y, this.b.blastRadius ?? 100, this.b.spite, 'explosive', { ap: true });
    if (this.b.sprout && !this.sprouted) { this.sprouted = true; this.hp = this.maxHp * 0.5; g.fx({ kind: 'ring', x: this.x, y: this.y, r: 50, color: '#7dff9a', dur: 0.7 }); g.toast('The oak sprouts again!', '#7dff9a'); return; }
    this.alive = false; g.fx({ kind: 'splat', x: this.x, y: this.y, r: 30, color: '#b5823d', dur: 0.4 }); g.toast('Oakshield barrier broke!', '#ffb35a');
  }
  private acc = 0;
  update(g: Game, dt: number) {
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.podT > 0) this.podT -= dt;
    if (g.isClient) return;
    if (!this.isPod) {
      const b = this.b; if (b.regen) this.hp = Math.min(this.maxHp, this.hp + b.regen * dt);
      if ((b.thorns || b.sap) && (this.acc += dt) >= 0.5) {
        this.acc = 0;
        for (const e of g.enemies) {
          if (!e.alive || e.data.air || e.data.flying) continue; const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (b.thorns && d < e.data.radius + 34) e.takeDamage(g, b.thorns * 0.5, 'melee', undefined, { ap: true });
          if (b.sap && e.alive && !e.data.boss && d < 95) { e.slowAmt = Math.max(e.slowAmt, b.sap); e.slowT = Math.max(e.slowT, 0.7); e.markSlow(g); }
        }
      }
      return;
    }
    if (this.fuse < 0) {
      if (this.podT > 0) return;
      for (const e of g.enemies) if (e.alive && !e.data.air && (e.x - this.x) ** 2 + (e.y - this.y) ** 2 < 60 * 60) { this.fuse = 0.7; g.sfx('fuse'); break; }
    } else { this.fuse -= dt; if (this.fuse <= 0) this.detonate(g); }
  }
  detonate(g: Game) {
    if (!this.alive) return;
    const b = this.b, r = b.blastRadius!; this.fuse = -1;
    if (++this.went > (b.charges ?? 0)) this.alive = false; else { this.podT = 3; this.hp = this.maxHp; }
    const near = b.stun ? g.enemies.filter((e) => e.alive && !e.data.air && Math.hypot(e.x - this.x, e.y - this.y) <= r + e.data.radius) : [];
    g.bigBlast(this.x, this.y, r, b.blast!, 'fire', { ap: true, up: b.bossDmg ? { bossDmg: b.bossDmg } : undefined });
    for (const e of near) if (e.alive) { e.stunFree = 0; stun(g, e, b.stun!); }
    if (b.embers) g.acidPools.push({ x: this.x, y: this.y, r: r * 0.7, t: 0, dur: 4, dps: b.embers, type: 'fire', hit: { ap: true }, acc: 0, look: 'fire' });
  }
}

/** Helper: point at a given fraction along a lane, offset sideways. */
export function laneOffset(g: Game, lane: number, frac: number, side: number): Vec {
  const ps = g.paths[lane], p = ps.at(ps.length * frac);
  return { x: p.x - Math.sin(p.ang) * side, y: p.y + Math.cos(p.ang) * side };
}
