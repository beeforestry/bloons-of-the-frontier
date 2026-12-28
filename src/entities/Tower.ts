// =============================================================================
// TOWER = shared base (data, tier, health, buffs, placement cell, targeting)
// + COMPOSED modules. A tower gets whichever modules its tier data declares:
//   CombatTower  - targeting + projectile/hitscan attacks     (tier.combat)
//   CoverTower   - buff aura + garrison slots                 (tier.cover)
//   FarmTower    - periodic credit crates + wave bonus        (tier.farm)
// e.g. the Frost Wall-Nut Bastion is Cover + (weak) Combat.
// =============================================================================
import { WEB } from '../game/webs';
import type { ProxState } from '../systems/Proximity';
import { scaledRange } from '../core/scale';
import { TargetingMode, type CombatStats, type HypnoStats, type ManualCtl, type TowerData, type TowerTier } from '../core/types';
import { nextId, easeInOut } from '../core/math';
import { AuraEmitter, BuffReceiver, Health, type Buffable } from '../systems/BuffSystem';
import { pickTargets, canHit } from '../systems/TargetingSystem';
import { canSee, targetH, usesLOS, type LosCache } from '../systems/LineOfSight';
import type { Cell } from '../systems/PlacementSystem';
import type { Game } from '../game/Game';
import type { Unit } from './Unit';
import type { Enemy } from './Enemy';
import { gEject, type Garrisonable } from './Garrison';
import { ABILITIES, SWEEP } from '../data/abilities';
import { CHARM_BOSS_CD, LEECH, TOWER_HP } from '../overrun/data';
import { fusedTier } from '../data/fusion';
import { specsFor, branchTier, branchElement } from '../data/specs';

/** t231: towers last longer: x6 health in survival, x2 on the lanes. */
const hpK = (g: Game) => (g.overrun ? TOWER_HP.ov : TOWER_HP.td);
export class Tower implements Buffable, Garrisonable {
  readonly uid = nextId();
  tier = 0;
  /** Layers popped / bugs killed by this tower's shots (shown in the panel). */
  pops = 0;
  /** Player who built it (multiplayer; 0 = host / single player). */
  owner = 0;
  x: number; y: number;
  alive = true;
  readonly buffs = new BuffReceiver();
  readonly health: Health;
  invested: number;
  targeting = TargetingMode.First;
  /** Knocked out by acid: offline until repaired / timer runs out. */
  disabledT = 0;
  /** t202: inside (or just out of) a Beekeeper's smoke: attacks slower. */
  smokedT = 0; smokeSlow = 0; smokeBurn = 0;
  /** t217: held by the Weaver's web (kept fresh while it is), and how long it can't be hooked again. */
  webbedT = 0; webFreeT = 0;
  get smokeK() { return (this.smokedT > 0 ? 1 - this.smokeSlow : 1) * (this.webbedT > 0 ? 1 - WEB.rate : 1); }
  slide: { fx: number; fy: number; tx: number; ty: number; t: number; dur: number } | null = null;
  aim = -Math.PI / 2;
  /** Cached sniper line-of-sight table (t44). */
  los?: LosCache;
  /** Rendered aim: eases toward `aim` (smooth turret / arm tracking). */
  aimVis = -Math.PI / 2;
  recoil = 0;
  /** 0..1 wind-up toward the next shot (draw-back / plant crouch before firing). */
  charge = 0;
  /** Seconds since the last shot (throw / reload motion). */
  sinceFire = 9;
  /** Has a live target (aiming pose vs idle). */
  engaged = false;
  combat?: CombatTower;
  cover?: CoverTower;
  farm?: FarmTower;
  flora?: FloraTower;
  hypno?: HypnoTower;
  /** Troops inside (cover towers: many slots; combat towers: 1). */
  garrisoned: Unit[] = [];
  /** Repeater: fixed firing direction. */
  fixedAim: number | null = null;
  abilityCd = 0;
  sweep: { t: number; a0: number; a1: number; tick: number } | null = null;
  /** Selection-ring pulse (damage / ability). */
  pulse = 0;
  /** First-person possession (t37): player aims + fires; null = AI. */
  manual: ManualCtl | null = null;
  /** Player id possessing this tower (-1 = none; synced so allies see the 👁 badge). */
  possessedBy = -1;
  /** t57 relocatable vehicles: destination while driving / flying. */
  moveTo: { x: number; y: number } | null = null;
  /** Player cancelled auto-chase with a manual move until arrival. */
  chaseHold = false;
  /** t104: fused super-tower (two max-tier towers of this type merged). Uses the synthetic fused tier. */
  fused = false;
  /** t105: tier-3 specialization branch (0 / 1), chosen when reaching the last tier; null = none / not specialised. */
  branch: number | null = null;
  /** t105 proximity bonus from adjacent towers (src/systems/Proximity.ts). */
  prox: ProxState | null = null;

  constructor(readonly data: TowerData, public cell: Cell & { x?: number; y?: number }, g: Game) {
    const c = g.grid.cellCenter(cell.c, cell.r);
    this.x = cell.x ?? c.x; this.y = cell.y ?? c.y;
    this.cell = { c: cell.c, r: cell.r };
    this.invested = data.tiers[0].cost;
    this.health = new Health(Math.round(data.tiers[0].maxHp * hpK(g)));
    this.buffs.onChange = (t) => this.health.setBonus(t.bonusMaxHp);
    this.attachModules();
    if (data.defaultTargeting) this.targeting = data.defaultTargeting;
  }
  gName() { return this.t.name; }
  gSlots() { return this.t.cover?.garrisonSlots ?? (this.t.combat ? 1 : 0); }
  gProtect() { return this.t.cover?.garrisonProtect ?? 0.5; }
  gRange() { return this.t.cover?.garrisonRangePct ?? 0.35; }
  gOpen() { return this.alive && !this.disabled; }
  get t(): TowerTier {
    if (this.fused) return fusedTier(this.data, this.branch);
    if (this.branch != null && this.isMaxTier && specsFor(this.data.id)) return branchTier(this.data, this.branch);
    return this.data.tiers[this.tier];
  }
  /** t105: element status this tower stamps (its branch may add one). */
  get elem() { return branchElement(this.data, this.branch); }
  /** t105: the next upgrade is the tier-3 branch pick. */
  get branchPick() { return this.tier === this.data.tiers.length - 2 && !!specsFor(this.data.id); }
  get isMaxTier() { return this.tier >= this.data.tiers.length - 1; }
  get nextTier(): TowerTier | undefined { return this.data.tiers[this.tier + 1]; }
  get sellValue() { return Math.floor(this.invested * 0.7); }
  get isFarm() { return !!this.farm; }
  get disabled() { return this.disabledT > 0; }
  /** Buffed range (CoverTower aura adds a %). */
  range(base: number) { return scaledRange(base) * (1 + this.buffs.totals.bonusRangePct); } // t108: x SCALE.range on the big maps

  private attachModules() {
    if (this.t.combat && !this.combat) this.combat = new CombatTower();
    if (this.t.cover && !this.cover) this.cover = new CoverTower(this);
    if (this.t.farm && !this.farm) this.farm = new FarmTower();
    if ((this.t.aura || this.t.orbs) && !this.flora) this.flora = new FloraTower(this);
    if (this.t.hypno && !this.hypno) this.hypno = new HypnoTower();
  }

  orderMove(x: number, y: number) { this.moveTo = { x, y }; this.chaseHold = true; this.slide = null; }
  upgrade(g: Game, branch?: number): boolean {
    const n = this.nextTier;
    if (!n || this.disabled || !g.res.spend({ credits: n.cost })) return false;
    this.raise(g, branch); g.sfx2dCue('upgrade');
    return true;
  }
  /** One tier up without paying (t193: survival pays in ★ through Overrun). */
  raise(g: Game, branch?: number) {
    const n = this.nextTier; if (!n) return;
    if (this.branchPick) this.branch = branch === 1 ? 1 : 0; // t105: permanent tier-3 branch (default: first)
    this.tier++;
    this.invested += n.cost;
    this.health.setBase(Math.round(n.maxHp * hpK(g)), 0);
    this.attachModules();
    this.cover?.aura.refresh();
    this.flora?.aura.refresh();
    g.fx({ kind: 'ring', x: this.x, y: this.y, r: 40, color: this.t.visual.glow ?? '#fff', dur: 0.6 });
    g.fx({ kind: 'text', x: this.x, y: this.y - 40, text: this.t.name + '!', color: '#ffe27a', dur: 1 });
  }

  /** t104: become the fused super-tower (no spend here: Game.fuseTowers pays the fee / Save + Sync replay it). */
  applyFusion(g: Game, addInvested: number) {
    if (this.fused) return;
    this.tier = this.data.tiers.length - 1;
    this.fused = true; this.invested += addInvested;
    const ft = this.t; this.health.setBase(Math.round(ft.maxHp * hpK(g)), 0); this.health.hp = this.health.max;
    this.attachModules(); this.cover?.aura.refresh(); this.flora?.aura.refresh();
    g.fx({ kind: 'ring', x: this.x, y: this.y, r: 70, color: ft.visual.glow ?? '#ffd84a', dur: 0.9 });
    g.fx({ kind: 'ring', x: this.x, y: this.y, r: 40, color: '#fff3b0', dur: 0.6 });
    g.fx({ kind: 'text', x: this.x, y: this.y - 52, text: '★ FUSED!', color: '#ffd84a', dur: 1.4 });
  }
  repair(g: Game, amount: number) {
    if (this.disabled) {
      this.disabledT -= amount * 0.25; // workers bring knocked-out towers back faster
      if (this.disabledT <= 0) this.revive(g);
      return;
    }
    this.health.heal(amount);
  }
  /** t231 life steal: part of the damage it deals mends it. */
  leech(_g: Game, dealt: number) { if (this.alive && !this.disabled && dealt > 0) this.health.heal(dealt * LEECH.turret); }
  takeDamage(g: Game, n: number) {
    if (!this.alive || this.disabled || g.isClient) return;
    this.health.damage(n);
    this.pulse = 1;
    if (!this.health.alive) {
      this.disabledT = 10;
      this.cover?.aura.dispose();
      this.flora?.aura.dispose();
      gEject(this);
      g.fx({ kind: 'text', x: this.x, y: this.y - 30, text: 'OFFLINE', color: '#ff5a5a', dur: 1.2 });
    }
  }
  private revive(g: Game) {
    this.disabledT = 0;
    this.health.revive(0.35);
    g.fx({ kind: 'text', x: this.x, y: this.y - 30, text: 'ONLINE', color: '#7dff7a', dur: 1 });
  }
  remove() {
    this.alive = false;
    this.cover?.aura.dispose();
    this.flora?.aura.dispose();
    gEject(this);
  }
  /** Player ability (Super Monkey Laser Sweep). */
  useAbility(g: Game): boolean {
    const id = this.data.ability; if (!id || this.abilityCd > 0 || this.disabled) return false;
    this.abilityCd = ABILITIES[id].cooldown - this.tier * 4;
    this.pulse = 1;
    this.sweep = { t: 0, a0: this.aim - SWEEP.arc / 2, a1: this.aim + SWEEP.arc / 2, tick: 0 };
    g.sfx('ability'); g.stats.abilities++;
    g.fx({ kind: 'text', x: this.x, y: this.y - 50, text: 'LASER SWEEP!', color: '#ff6b6b', dur: 1 });
    return true;
  }
  get abilityMax() { return this.data.ability ? ABILITIES[this.data.ability].cooldown - this.tier * 4 : 1; }

  update(g: Game, dt: number) {
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.sinceFire += dt;
    { // eased aim tracking (critically damped toward the logical aim)
      let d = this.aim - this.aimVis; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.aimVis += d * Math.min(1, dt * (this.sweep ? 30 : 11));
    }
    this.pulse = Math.max(0, this.pulse - dt * 2);
    if (this.abilityCd > 0) this.abilityCd -= dt;
    this.garrisoned = this.garrisoned.filter((u) => u.alive);
    if (this.sweep) this.updateSweep(g, dt);
    if (this.slide) {
      const s = this.slide;
      s.t += dt / s.dur;
      const k = easeInOut(Math.min(1, s.t));
      this.x = s.fx + (s.tx - s.fx) * k; this.y = s.fy + (s.ty - s.fy) * k;
      if (Math.random() < dt * 20) g.fx({ kind: 'dust', x: this.x + (Math.random() - 0.5) * 30, y: this.y + 18, r: 10, color: '#cdb58a', dur: 0.4 });
      if (s.t >= 1) this.slide = null;
    }
    if (this.disabled) {
      this.disabledT -= dt;
      if (this.disabledT <= 0) this.revive(g);
      return;
    }
    if (this.buffs.totals.regen > 0) this.health.heal(this.buffs.totals.regen * dt * 0.5);
    this.updateMove(g, dt);
    this.combat?.update(this, g, dt);
    this.cover?.update(this, g, dt);
    this.farm?.update(this, g, dt);
    this.flora?.update(this, g, dt);
    this.hypno?.update(this, g, dt);
  }
  /** Drive / fly toward moveTo; last-tier gunships auto-chase when idle. */
  private updateMove(g: Game, dt: number) {
    const d = this.data;
    if (!d.movable) return;
    // Hunter Patrol auto-chase: pick the furthest-along enemy in a wide bubble when no manual order.
    if (!this.moveTo && d.autoChase && d.airborne && this.tier >= 2 && !this.chaseHold && !this.disabled && !this.manual) {
      let best: { x: number; y: number; score: number } | null = null;
      for (const e of g.enemies) {
        if (!e.alive) continue;
        const dist = Math.hypot(e.x - this.x, e.y - this.y);
        if (dist > 900) continue;
        const score = e.progress * 1e6 - dist;
        if (!best || score > best.score) best = { x: e.x, y: e.y, score };
      }
      if (best && Math.hypot(best.x - this.x, best.y - this.y) > 40) {
        // hover slightly offset so we don't sit on the lane centre
        const nl = g.nearestLane(best);
        const ang = nl.dist > 1 ? Math.atan2(best.y - this.y, best.x - this.x) : (best.x > this.x ? 0 : Math.PI);
        const tx = best.x - Math.cos(ang) * 50, ty = best.y - Math.sin(ang) * 50;
        if (g.spotOk(d.id, tx, ty, this)) this.moveTo = { x: tx, y: ty };
      }
    }
    if (!this.moveTo) { this.chaseHold = false; return; }
    const spd = (d.moveSpeed ?? 60) * (d.airborne ? 1 : 1);
    const dx = this.moveTo.x - this.x, dy = this.moveTo.y - this.y, dist = Math.hypot(dx, dy);
    if (dist < 6) {
      this.x = this.moveTo.x; this.y = this.moveTo.y; this.moveTo = null; this.chaseHold = false;
      g.grid.releaseOwner(this); this.cell = g.grid.worldToCell(this); g.occupyTower(this); g.losVer++;
      return;
    }
    const step = Math.min(dist, spd * dt), nx = this.x + (dx / dist) * step, ny = this.y + (dy / dist) * step;
    // refuse to drive into an illegal cell mid-path (tank into water, etc.)
    if (!g.spotOk(d.id, nx, ny, this) && dist > 40) {
      // try a slight lateral nudge
      const px = -dy / dist, py = dx / dist;
      let ok = false;
      for (const s of [28, -28, 48, -48]) {
        const qx = nx + px * s, qy = ny + py * s;
        if (g.spotOk(d.id, qx, qy, this)) { this.x = qx; this.y = qy; ok = true; break; }
      }
      if (!ok) { this.moveTo = null; this.chaseHold = false; return; }
    } else { this.x = nx; this.y = ny; }
    if (!d.airborne) this.aim = Math.atan2(dy, dx);
    if (Math.random() < dt * (d.airborne ? 8 : 14)) g.fx({ kind: 'dust', x: this.x + (Math.random() - 0.5) * 20, y: this.y + 14, r: d.airborne ? 8 : 12, color: d.airborne ? '#cfe6ff' : '#cdb58a', dur: 0.35 });
    // refresh occupancy every ~0.25s of travel
    if (((this.uid + (g.time * 4) | 0) % 1) === 0) { /* noop keep lint quiet */ }
    const cell = g.grid.worldToCell(this);
    if (cell.c !== this.cell.c || cell.r !== this.cell.r) {
      g.grid.releaseOwner(this); this.cell = cell; g.occupyTower(this); g.losVer++;
    }
  }
  private updateSweep(g: Game, dt: number) {
    const s = this.sweep!, c = this.t.combat!;
    s.t += dt / SWEEP.dur; s.tick -= dt;
    const a = s.a0 + (s.a1 - s.a0) * Math.min(1, s.t);
    this.aim = a;
    if (s.tick <= 0) {
      s.tick = 0.05;
      const len = this.range(c.range) * SWEEP.lenMul, from = { x: this.x, y: this.y - 16 };
      g.sweepBeam(from, a, len, c.damage * SWEEP.mult, this);
    }
    if (s.t >= 1) this.sweep = null;
  }
}

/** t216 Beebox: how many bees may wait around it, by tier. They come out at its normal rate while there is nothing to sting. */
export const HIVE = { cap: [10, 16, 24] };
/** Combat module: BTD-style targeting + projectile or hitscan attacks. */
export class CombatTower {
  cooldown = 0.2;
  period = 1;
  trackT = 0;
  shotCount = 0;
  lockUid = -1;
  lockT = 0;
  /** Harbor Beacon: continuous laser lock target (drawn every frame). */
  beamTo: Enemy | null = null;
  secCd = 0;
  // ---- t216 Beebox: bees keep coming out with nobody around, wait inside its reach and go for the first ones who come
  /** Bees waiting now; `room` = the cloud can take one more. */
  guard = 0; get room() { return this.guard < this.cap; } private cap = 0; private nestT = 0; private sniffT = 0;
  /** bees let out (every 4th is a blast bee); not `shotCount`: those are the shots of whoever plays it. */
  private hatched = 0;
  private nest(tw: Tower, g: Game, c: CombatStats, dt: number) {
    this.nestT -= dt; this.sniffT -= dt; if (this.nestT > 0 && this.sniffT > 0) return;
    this.cap = HIVE.cap[Math.min(tw.tier, HIVE.cap.length - 1)]; const wait = g.projectiles.filter((p) => p.alive && p.waiting && p.o.hive === tw); this.guard = wait.length;
    if (this.sniffT <= 0) {
      this.sniffT = 0.1;
      if (wait.length && !tw.manual) { // (played by someone: they wait for the shot, see manualTowerFire) each goes for the first in line that the bees already on their way won't finish twice over
        const prey = pickTargets(g.enemies, tw, tw.range(c.range), tw.targeting, { hitsAir: tw.data.hitsAir ?? true, hitsGround: tw.data.hitsGround ?? true, antiAir: !!tw.data.antiAir, see: losFilter(g, tw) }, 24);
        if (prey.length) {
          const on = new Map<Enemy, number>(); for (const p of g.projectiles) { const e = p.o.kind === 'bee' && p.alive ? p.o.homing : null; if (e?.alive) on.set(e, (on.get(e) ?? 0) + p.o.damage); }
          for (const p of wait) { const e = prey.find((q) => (on.get(q) ?? 0) < q.hp * 2); if (!e) break; p.o.homing = e; p.waiting = false; this.guard--; on.set(e, (on.get(e) ?? 0) + p.o.damage); }
        }
      }
    }
    if (this.nestT <= 0) {
      const busy = tw.manual ? tw.manual.fire : tw.engaged; if (busy || !this.room) { this.nestT = 0.15; return; }
      this.nestT = 1 / (c.fireRate * (1 + tw.buffs.totals.ratePct) * g.rateMul() * tw.smokeK); this.guard++; g.beeOut(tw, c, ++this.hatched);
    }
  }
  update(tw: Tower, g: Game, dt: number) {
    const c = tw.t.combat!;
    if (tw.data.projectile === 'bee') this.nest(tw, g, c, dt);
    this.cooldown -= dt;
    this.secCd -= dt;
    // roof MG (independent of main gun)
    if (c.secondary && this.secCd <= 0 && !tw.disabled && !tw.manual) {
      const s = c.secondary, f = { hitsAir: tw.data.hitsAir ?? true, hitsGround: tw.data.hitsGround ?? true, antiAir: !!tw.data.antiAir, see: losFilter(g, tw) };
      const tg = pickTargets(g.enemies, tw, tw.range(s.range), tw.targeting, f, 1);
      if (tg.length) {
        this.secCd = 1 / (s.fireRate * g.rateMul() * tw.smokeK);
        const fake = { ...c, damage: s.damage, fireRate: s.fireRate, range: s.range, pierce: s.pierce, shots: 1, splash: 0, projectileSpeed: 1100 };
        g.towerFire(tw, tg, fake as CombatStats, this.shotCount + 900);
      }
    }
    // wind-up: ramps 0->1 over the last 35% of the reload while engaged
    tw.charge = tw.engaged ? Math.max(0, Math.min(1, 1 - this.cooldown / Math.max(0.05, this.period * 0.35))) : Math.max(0, tw.charge - dt * 3);
    if (tw.manual) {
      const m = tw.manual; tw.engaged = true; tw.aim = m.aim;
      if (this.cooldown > 0 || !m.fire || tw.sweep) return;
      this.cooldown = 1 / (c.fireRate * (1 + tw.buffs.totals.ratePct) * g.rateMul() * tw.smokeK); this.period = this.cooldown; tw.sinceFire = 0;
      this.shotCount++; tw.recoil = 1;
      g.manualTowerFire(tw, c, this.shotCount);
      return;
    }
    if (this.cooldown > 0) {
      // keep tracking the current priority target between shots (eased in Tower.update)
      this.trackT -= dt;
      if (this.trackT <= 0 && tw.fixedAim === null && !tw.sweep) {
        this.trackT = 0.12;
        const f = { hitsAir: tw.data.hitsAir ?? true, hitsGround: tw.data.hitsGround ?? true, antiAir: !!tw.data.antiAir, see: losFilter(g, tw) };
        const t0 = pickTargets(g.enemies, tw, tw.range(c.range), tw.targeting, f, 1)[0];
        tw.engaged = !!t0;
        if (t0) tw.aim = Math.atan2(t0.y - tw.y, t0.x - tw.x);
        if (c.lockRamp) this.beamTo = t0 && t0.alive ? t0 : null;
      }
      return;
    }
    if (tw.sweep) return;
    const range = tw.range(c.range);
    const shots = c.shots ?? 1;
    const filter = { hitsAir: tw.data.hitsAir ?? true, hitsGround: tw.data.hitsGround ?? true, antiAir: !!tw.data.antiAir, see: losFilter(g, tw) };
    let targets: Enemy[];
    if (tw.fixedAim !== null) {
      // Repeater: only enemies inside the fixed firing corridor
      const ca = Math.cos(tw.fixedAim), sa = Math.sin(tw.fixedAim);
      targets = g.enemies.filter((e) => {
        if (!e.alive || !canHit(e, filter)) return false;
        const dx = e.x - tw.x, dy = e.y - tw.y, along = dx * ca + dy * sa, perp = Math.abs(-dx * sa + dy * ca);
        return along > 0 && along < range && perp < 30 + e.data.radius;
      }).slice(0, 1);
    } else targets = pickTargets(g.enemies, tw, range, tw.targeting, filter, tw.data.hitscan ? shots : 1);
    if (!targets.length) { this.cooldown = 0.05; tw.engaged = false; tw.charge = Math.max(0, tw.charge - dt * 3); this.lockUid = -1; this.lockT = 0; this.beamTo = null; return; }
    tw.engaged = true;
    if (tw.fixedAim === null) tw.aim = Math.atan2(targets[0].y - tw.y, targets[0].x - tw.x);
    // Harbor Beacon: ramp damage while locked on the same enemy
    const t0 = targets[0];
    if (c.lockRamp) {
      if (t0.uid === this.lockUid) this.lockT += this.period || (1 / c.fireRate);
      else { this.lockUid = t0.uid; this.lockT = 0; }
    } else { this.lockUid = -1; this.lockT = 0; }
    this.cooldown = 1 / (c.fireRate * (1 + tw.buffs.totals.ratePct) * g.rateMul() * tw.smokeK);
    this.period = this.cooldown; tw.sinceFire = 0;
    this.shotCount++;
    tw.aim = tw.fixedAim ?? Math.atan2(t0.y - tw.y, t0.x - tw.x);
    tw.recoil = 1;
    let stats = c;
    if (c.lockRamp) {
      const mul = 1 + Math.min(c.lockRampMax ?? 2, this.lockT * c.lockRamp);
      stats = { ...c, damage: c.damage * mul };
      this.beamTo = t0; // constant lighthouse shaft while locked
    } else this.beamTo = null;
    g.towerFire(tw, targets, stats, this.shotCount);
  }
}

/** Cover module: aura of +max HP / +range % / regen, plus garrison slots. */
export class CoverTower {
  readonly aura: AuraEmitter;
  constructor(tw: Tower) {
    this.aura = new AuraEmitter(
      'cover:' + tw.uid,
      () => ({ sourceId: 'cover:' + tw.uid, stackKey: 'cover', bonusMaxHp: tw.t.cover!.bonusMaxHp, bonusRangePct: tw.t.cover!.bonusRangePct, regen: tw.t.cover!.regen }),
      () => tw.t.cover!.auraRadius,
    );
  }
  update(tw: Tower, g: Game, dt: number) {
    this.aura.tick(dt, tw, g.buffables(), tw);
  }
}

/** Farm module: drops credit crates (Farmhands collect them) + wave-end bonus.
 *  Banana Drop (bankCrates): crates stack on the pad and all bank at wave end. */
export class FarmTower {
  timer = 3;
  crates = 0;
  update(tw: Tower, g: Game, dt: number) {
    if (!g.payTime()) return; // farms work during waves (King-Rush pacing), for a set time
    const f = tw.t.farm!;
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = 60 / f.payoutsPerMin;
      const v = Math.round(f.income * (1 + tw.buffs.totals.incomePct) * g.incomeMul() * g.farmShare(tw));
      if (tw.data.bankCrates) { this.crates += v; g.fx({ kind: 'text', x: tw.x, y: tw.y - 34, text: '📦', color: '#ffe14d', dur: 0.6 }); return; }
      const a = Math.random() * Math.PI * 2;
      g.spawnPickup(tw.x + Math.cos(a) * 30, tw.y + 12 + Math.sin(a) * 18, v);
    }
  }
  onWaveEnd(tw: Tower, g: Game) {
    const b = Math.round(tw.t.farm!.waveBonus * (1 + tw.buffs.totals.incomePct) * g.incomeMul() * g.farmShare(tw)) + this.crates;
    if (this.crates) g.stats.bananaBank += this.crates;
    this.crates = 0;
    g.res.add(b);
    g.fx({ kind: 'text', x: tw.x, y: tw.y - 36, text: `+${b}`, color: '#ffe14d', dur: 1.2 });
  }
}

/** Flora / sun module: green aura (+attack speed, +farm income; stackKey 'flora' never stacks)
 *  and Sunflower energy orbs. */
export class FloraTower {
  readonly aura: AuraEmitter;
  orbT = 6;
  constructor(tw: Tower) {
    const id = 'flora:' + tw.uid;
    this.aura = new AuraEmitter(id,
      () => ({ sourceId: id, stackKey: 'flora', bonusMaxHp: 0, bonusRangePct: 0, regen: 0, ratePct: tw.t.aura?.ratePct ?? 0, incomePct: tw.t.aura?.incomePct ?? 0 }),
      () => tw.t.aura?.radius ?? 0);
  }
  update(tw: Tower, g: Game, dt: number) {
    if (tw.t.aura) this.aura.tick(dt, tw, g.buffables(), tw);
    const o = tw.t.orbs;
    if (o && g.waves.active) {
      this.orbT -= dt;
      if (this.orbT <= 0) { this.orbT = 60 / o.perMin; const a = Math.random() * 6.28; g.spawnPickup(tw.x + Math.cos(a) * 26, tw.y + 14 + Math.sin(a) * 14, o.energy, 'orb'); }
    }
  }
}

/** t235: what a Charmcap may turn right now: the share of its health the enemy wakes up with on your side, 0 = not (yet).
 *  Small enemies at any health, whatever is too big for the tier once it is weak, bosses and Brutes when they are nearly beaten. */
export function charmShare(g: Game, e: Enemy, h: HypnoStats): number {
  if (e.data.vine || e.data.ship) return 0; // t244: a fence has no mind to turn, nor has a ship
  if (!e.alive || e.ally || e.manual || e.turnedBy >= 0 || e.possessedBy >= 0 || (e.hunt && !g.overrun?.charmable?.(e))) return 0; // never another player
  const left = (e.hp + e.shield) / e.maxHp;
  if (isBig(e)) return left <= h.bossPct ? 0.4 : 0;
  // survival bugs carry ~10-20x the HP of their tower-defence version: judge them by species
  if ((e.hunt ? e.data.hp : e.maxHp) <= h.maxHp) return 1;
  return left <= h.weakPct ? 0.6 : 0;
}
const isBig = (e: Enemy) => !!(e.data.boss || e.data.bossKit || e.ov.brute);
/** Charmcap: puffs hypnotic spores at an enemy, turning it to your side (it walks back up the lane brawling). Tiers raise how many
 *  it can hold and how big / how healthy they may be. t190: it never stalls when full: the oldest convert wears off to make room, so
 *  there is a spore every 60 / perMin seconds. t235: bosses get a spore of their own, or the moment they are weak would fall
 *  between two puffs; they take no room and fight for CHARM_BOSS_S seconds. */
export class HypnoTower {
  timer = 2.5; bossT = 0;
  mine: Enemy[] = [];
  private pick(tw: Tower, g: Game, h: HypnoStats, big: boolean): Enemy | null {
    const r = tw.range(h.range); let best: Enemy | null = null, bs = -Infinity;
    for (const e of g.enemies) {
      if (isBig(e) !== big || (e.x - tw.x) ** 2 + (e.y - tw.y) ** 2 > (r + e.data.radius) ** 2 || !charmShare(g, e, h)) continue;
      const s = e.maxHp * 1e4 - e.remaining; // strongest it can hold
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  }
  private puff(tw: Tower, g: Game, h: HypnoStats, e: Enemy) {
    tw.engaged = true; tw.aim = Math.atan2(e.y - tw.y, e.x - tw.x); tw.recoil = 1; tw.sinceFire = 0;
    return g.hypnotize(e, tw, h.power, charmShare(g, e, h));
  }
  update(tw: Tower, g: Game, dt: number) {
    const h = tw.t.hypno!;
    this.mine = this.mine.filter((e) => e.alive);
    if ((this.bossT -= dt) <= 0) { const b = this.pick(tw, g, h, true); this.bossT = b && this.puff(tw, g, h, b) ? CHARM_BOSS_CD : 0.15; }
    this.timer -= dt;
    const period = 60 / h.perMin;
    tw.charge = Math.max(0, Math.min(1, 1 - this.timer / Math.max(0.3, period * 0.35)));
    if (this.timer > 0) return;
    const best = this.pick(tw, g, h, false);
    if (!best) { this.timer = 0.25; tw.engaged = false; return; }
    this.timer = period / (1 + tw.buffs.totals.ratePct);
    if (!this.puff(tw, g, h, best)) return;
    this.mine.push(best);
    while (this.mine.length > h.maxConverted) { const old = this.mine.shift()!; old.alive = false; g.fx({ kind: 'ring', x: old.x, y: old.y, r: 24, color: '#d86bff', dur: 0.4 }); }
  }
}

/** t44: Sniper Monkey needs a clear line of sight to its target (aircraft fly above cover). */
function losFilter(g: Game, tw: Tower): ((e: Enemy) => boolean) | undefined {
  return usesLOS(tw.data.id) ? (e) => canSee(g, tw, e, targetH(e)) : undefined;
}
