// =============================================================================
// TOWER = shared base (data, tier, health, buffs, placement cell, targeting)
// + COMPOSED modules. A tower gets whichever modules its tier data declares:
//   CombatTower  - targeting + projectile/hitscan attacks     (tier.combat)
//   CoverTower   - buff aura + garrison slots                 (tier.cover)
//   FarmTower    - periodic credit crates + wave bonus        (tier.farm)
//   ZoneTower    - trouble for whoever walks close by          (tier.zone)
// e.g. the Frost Wall-Nut Bastion is Cover + (weak) Combat.
// Upgrades: three paths of three steps (src/data/paths.ts). `up` = steps owned; `t` = the stats that gives.
// =============================================================================
import { WEB } from '../game/webs';
import type { ProxState } from '../systems/Proximity';
import { scaledRange } from '../core/scale';
import { TargetingMode, type AbilityId, type CombatStats, type HypnoStats, type ManualCtl, type TowerData, type TowerTier } from '../core/types';
import { nextId, easeInOut } from '../core/math';
import { AuraEmitter, BuffReceiver, Health, type Buffable } from '../systems/BuffSystem';
import { pickTargets, canHit } from '../systems/TargetingSystem';
import { canSee, targetH, usesLOS, type LosCache } from '../systems/LineOfSight';
import type { Cell } from '../systems/PlacementSystem';
import type { Game } from '../game/Game';
import type { Unit } from './Unit';
import type { Enemy } from './Enemy';
import { gEject, type Garrisonable } from './Garrison';
import { ABILITIES, NUKE, SWEEP } from '../data/abilities';
import { CHARM_BOSS_CD, LEECH, TOWER_HP } from '../overrun/data';
import { fusedTier } from '../data/fusion';
import { PATHS, artLook, buildElement, buildTier, canStep, cleanUp, lookTier, mainPath, noUp, openPaths, planNext, stepAt, upCount, upKey, type Up } from '../data/paths';
import { NOVA_S, RAMP } from '../game/pathFx';

/** A reach that covers any map (px). */
export const WHOLE_MAP = 1e5;
/** t231: towers last longer: x6 health in survival, x2 on the lanes. */
const hpK = (g: Game) => (g.overrun ? TOWER_HP.ov : TOWER_HP.td);
export class Tower implements Buffable, Garrisonable {
  readonly uid = nextId();
  /** Steps owned on each upgrade path. Change it only through setUp(). */
  up: Up = noUp();
  /** Which of the three models / sprites it wears. */
  get tier() { return lookTier(this.up); }
  /** The picture / model it wears (the tank has one per upgrade step, the others one per tier). */
  get look() { return this.data.lookTier ?? artLook(this.data.id, this.up); }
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
  zone?: ZoneTower;
  /** Troops inside (cover towers: many slots; combat towers: 1). */
  garrisoned: Unit[] = [];
  /** Repeater: fixed firing direction. */
  fixedAim: number | null = null;
  abilityCd = 0;
  /** Seconds until the nuke it launched comes down (0 = none on its way). */
  nukeT = 0;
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
  /** t104: fused super-tower (two towers with the same finished path merged). */
  fused = false;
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
  gSlots() { return Math.max(this.t.cover?.garrisonSlots ?? 0, this.t.combat && !(this.data.tiers[0].cover && !this.data.tiers[0].combat) ? 1 : 0); }
  gProtect() { return this.t.cover?.garrisonProtect ?? 0.5; }
  gRange() { return this.t.cover?.garrisonRangePct ?? 0.35; }
  gOpen() { return this.alive && !this.disabled; }
  private now: TowerTier | null = null;
  /** Everything about it right now: name, look, stats. */
  get t(): TowerTier { return (this.now ??= this.fused ? fusedTier(this.data, this.up) : buildTier(this.data, this.up)); }
  /** t105: element status this tower stamps (an upgrade may add one). */
  get elem() { return buildElement(this.data, this.up); }
  /** The finished path (0..2) or null: what fusing needs. */
  get main() { return mainPath(this.up); }
  /** What it would be after one more step on path `p`. */
  after(p: number): TowerTier { const u = [...this.up] as Up; u[p]++; return this.fused ? fusedTier(this.data, u) : buildTier(this.data, u); }
  /** Paths that can still take a step. */
  get open(): number[] { return PATHS[this.data.id] ? openPaths(this.up) : []; }
  canUp(p: number) { return !!PATHS[this.data.id] && canStep(this.up, p); }
  /** Price of the next step of path `p` in credits, with a Quartermaster's discount; Infinity = shut. */
  upCost(g: Game, p: number) { return this.canUp(p) ? Math.max(5, Math.round((stepAt(this.data.id, p, this.up[p])!.cost * (1 - g.discountAt(this))) / 5) * 5) : Infinity; }
  /** The next step for whoever doesn't choose (AI squadmates, tests): the same tower always follows the same plan. */
  get plan() { return PATHS[this.data.id] ? planNext(this.up, this.uid) : null; }
  /** Reaches true aircraft / the ground, by birth or by upgrade. */
  get antiAir() { return !!this.data.antiAir || !!this.t.combat?.air; }
  get hitsGround() { return (this.data.hitsGround ?? true) || !!this.t.combat?.ground; }
  /** Extra pay for what it pops (read by Enemy through lastSrc). */
  get bounty() { return this.t.combat?.bounty ?? 0; }
  /** What the player can press: by birth (Laser Sweep) or by upgrade (the destroyer's nuke). */
  get ability(): AbilityId | undefined { return this.t.combat?.nuke ? 'nuke' : this.data.ability; }
  /** Fixed-lane guns: the direction they are stuck to, until they learn to turn. */
  get laneAim() { return this.t.combat?.swivel ? null : this.fixedAim; }
  get sellValue() { return Math.floor(this.invested * 0.7); }
  get isFarm() { return !!this.farm; }
  get disabled() { return this.disabledT > 0; }
  /** Buffed range (CoverTower aura adds a %). */
  range(base: number) { return scaledRange(base) * (1 + this.buffs.totals.bonusRangePct); } // t108: x SCALE.range on the big maps

  /** How far its main weapon reaches: the whole map once it has a satellite link. */
  get reach() { const c = this.t.combat; return !c ? 0 : c.global ? WHOLE_MAP : this.range(c.range); }

  private attachModules() {
    if (this.t.combat && !this.combat) this.combat = new CombatTower();
    if (this.t.cover && !this.cover) this.cover = new CoverTower(this);
    if (this.t.farm && !this.farm) this.farm = new FarmTower();
    if ((this.t.aura || this.t.orbs) && !this.flora) this.flora = new FloraTower(this);
    if (this.t.hypno && !this.hypno) this.hypno = new HypnoTower();
    if (this.t.zone && !this.zone) this.zone = new ZoneTower();
  }
  /** Set the steps owned and everything that follows from them (no payment, no effects). */
  setUp(g: Game, up: Up) {
    const could = this.ability; this.up = [...up] as Up; this.now = null;
    if (this.ability === 'nuke' && could !== 'nuke') this.abilityCd = NUKE.first; // loading it takes a while
    this.health.setBase(Math.round(this.t.maxHp * hpK(g)), 0);
    this.attachModules(); this.cover?.aura.refresh(); this.flora?.aura.refresh();
  }

  orderMove(x: number, y: number) { this.moveTo = { x, y }; this.chaseHold = true; this.slide = null; }
  /** Buy the next step of path `p` (none given = the plan). */
  upgrade(g: Game, p?: number): boolean {
    const path = p ?? this.plan; if (path == null || !this.canUp(path) || this.disabled || !this.alive) return false;
    const cost = this.upCost(g, path); if (!g.res.spend({ credits: cost })) return false;
    this.raise(g, path, cost); g.sfx2dCue('upgrade');
    return true;
  }
  /** One step up without paying (t193: survival pays in ★ through Overrun). */
  raise(g: Game, p?: number, paid?: number) {
    const path = p ?? this.plan; if (path == null || !this.canUp(path)) return;
    const s = stepAt(this.data.id, path, this.up[path])!, n = [...this.up] as Up; n[path]++;
    this.invested += paid ?? s.cost; this.setUp(g, n); this.showUp(g, path);
  }
  /** Ring in the path's colour and the upgrade's name over the tower. */
  showUp(g: Game, path: number) {
    const ps = PATHS[this.data.id]; if (!ps || !this.up[path]) return;
    g.fx({ kind: 'ring', x: this.x, y: this.y, r: 34 + this.up[path] * 10, color: ps[path].color, dur: 0.6 });
    g.fx({ kind: 'text', x: this.x, y: this.y - 40, text: ps[path].steps[this.up[path] - 1].name + '!', color: '#ffe27a', dur: 1.2 });
  }
  /** A saved or networked build; anything the rule forbids is dropped. */
  loadUp(g: Game, up: unknown) { const u = cleanUp(up); if (upKey(u) !== upKey(this.up)) this.setUp(g, u); return upCount(u); }

  /** t104: become the fused super-tower (no spend here: Game.fuseTowers pays the fee / Save + Sync replay it). */
  applyFusion(g: Game, addInvested: number) {
    if (this.fused) return;
    this.fused = true; this.invested += addInvested;
    this.setUp(g, this.up); this.health.hp = this.health.max; const ft = this.t;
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
  useAbility(g: Game): boolean { return this.cast(g); }
  private cast(g: Game): boolean {
    const id = this.ability; if (!id || this.abilityCd > 0 || this.disabled) return false;
    if (id === 'nuke') {
      if (!g.launchNuke(this)) { if (!g.isClient) g.toast('No enemy on the map to aim the nuke at'); return false; }
      this.abilityCd = this.abilityMax; this.pulse = 1; this.nukeT = NUKE.fall; g.stats.abilities++; return true;
    }
    this.abilityCd = this.abilityMax;
    this.pulse = 1;
    this.sweep = { t: 0, a0: this.aim - SWEEP.arc / 2, a1: this.aim + SWEEP.arc / 2, tick: 0 };
    g.sfx('ability'); g.stats.abilities++;
    g.fx({ kind: 'text', x: this.x, y: this.y - 50, text: 'LASER SWEEP!', color: '#ff6b6b', dur: 1 });
    return true;
  }
  get abilityMax() { const id = this.ability; return id ? (ABILITIES[id].cooldown - (id === 'nuke' ? 0 : this.tier * 4)) * (1 - (this.t.combat?.abilCut ?? 0)) : 1; }

  update(g: Game, dt: number) {
    this.recoil = Math.max(0, this.recoil - dt * 6);
    this.sinceFire += dt;
    { // eased aim tracking (critically damped toward the logical aim)
      let d = this.aim - this.aimVis; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.aimVis += d * Math.min(1, dt * (this.sweep ? 30 : 11));
    }
    this.pulse = Math.max(0, this.pulse - dt * 2);
    if (this.abilityCd > 0) this.abilityCd -= dt;
    if (this.nukeT > 0) this.nukeT -= dt;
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
    if (this.t.combat?.abilAuto && this.abilityCd <= 0 && this.engaged && !g.isClient && !this.manual) this.cast(g); // (guests get it with the snapshot)
    this.combat?.update(this, g, dt);
    this.cover?.update(this, g, dt);
    this.farm?.update(this, g, dt);
    this.flora?.update(this, g, dt);
    this.hypno?.update(this, g, dt);
    this.zone?.update(this, g, dt);
  }
  /** Drive / fly toward moveTo; gunships with Hunter Patrol auto-chase when idle. */
  private updateMove(g: Game, dt: number) {
    const d = this.data;
    if (!d.movable) return;
    // Hunter Patrol auto-chase: pick the furthest-along enemy in a wide bubble when no manual order.
    if (!this.moveTo && this.t.combat?.chase && d.airborne && !this.chaseHold && !this.disabled && !this.manual) {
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
        // the nearest place beside them where it may stop (not over the road itself); nearer than where it is now, or it stays
        const far = Math.hypot(best.x - this.x, best.y - this.y);
        search: for (const off of [50, 80, 110, 150]) { if (off > far - 20) break; for (const da of [0, 0.8, -0.8, 1.6, -1.6]) { const tx = best.x - Math.cos(ang + da) * off, ty = best.y - Math.sin(ang + da) * off; if (g.spotOk(d.id, tx, ty, this)) { this.moveTo = { x: tx, y: ty }; break search; } } }
      }
    }
    if (!this.moveTo) { this.chaseHold = false; return; }
    const spd = (d.moveSpeed ?? 60) * (1 + (this.t.combat?.drive ?? 0));
    const dx = this.moveTo.x - this.x, dy = this.moveTo.y - this.y, dist = Math.hypot(dx, dy);
    if (dist < 6) {
      this.x = this.moveTo.x; this.y = this.moveTo.y; this.moveTo = null; this.chaseHold = false;
      g.grid.releaseOwner(this); this.cell = g.grid.worldToCell(this); g.occupyTower(this); g.losVer++;
      return;
    }
    const step = Math.min(dist, spd * dt), nx = this.x + (dx / dist) * step, ny = this.y + (dy / dist) * step;
    // refuse to drive into an illegal cell mid-path (tank into water, etc.); what flies only needs a legal place to stop at
    if (!d.airborne && !g.spotOk(d.id, nx, ny, this) && dist > 40) {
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
    const cell = g.grid.worldToCell(this); if (d.airborne) return; // (in the air it takes no ground: its old place is given up when it arrives)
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
  /** Upgrade paths: how hot the barrels are (0..1, `ramp`), and the time to the next ring of shots (`nova`). */
  heat = 0; private novaT = NOVA_S * 0.5;
  private reload(tw: Tower, g: Game, c: CombatStats) { return 1 / (c.fireRate * (1 + tw.buffs.totals.ratePct) * (1 + (c.ramp ?? 0) * this.heat) * g.rateMul() * tw.smokeK); }
  private nest(tw: Tower, g: Game, c: CombatStats, dt: number) {
    this.nestT -= dt; this.sniffT -= dt; if (this.nestT > 0 && this.sniffT > 0) return;
    this.cap = c.swarm ?? 10; // t216: how many bees may wait around it; they come out at its normal rate while there is nothing to sting
    const wait = g.projectiles.filter((p) => p.alive && p.waiting && p.o.hive === tw); this.guard = wait.length;
    if (this.sniffT <= 0) {
      this.sniffT = 0.1;
      if (wait.length && !tw.manual) { // (played by someone: they wait for the shot, see manualTowerFire) each goes for the first in line that the bees already on their way won't finish twice over
        const prey = pickTargets(g.enemies, tw, tw.range(c.range), tw.targeting, sights(g, tw), 24);
        if (prey.length) {
          const on = new Map<Enemy, number>(); for (const p of g.projectiles) { const e = p.o.kind === 'bee' && p.alive ? p.o.homing : null; if (e?.alive) on.set(e, (on.get(e) ?? 0) + p.o.damage); }
          for (const p of wait) { const e = prey.find((q) => (on.get(q) ?? 0) < q.hp * 2); if (!e) break; p.o.homing = e; p.waiting = false; this.guard--; on.set(e, (on.get(e) ?? 0) + p.o.damage); }
        }
      }
    }
    if (this.nestT <= 0) {
      const busy = tw.manual ? tw.manual.fire : tw.engaged; if (busy || !this.room) { this.nestT = 0.15; return; }
      this.nestT = this.reload(tw, g, c); this.guard++; g.beeOut(tw, c, ++this.hatched);
    }
  }
  update(tw: Tower, g: Game, dt: number) {
    const c = tw.t.combat!;
    if (tw.data.projectile === 'bee') this.nest(tw, g, c, dt);
    this.cooldown -= dt;
    this.secCd -= dt;
    if (c.ramp) this.heat = tw.engaged && (!tw.manual || tw.manual.fire) ? Math.min(1, this.heat + dt / RAMP.up) : Math.max(0, this.heat - dt / RAMP.down);
    if (c.nova && (this.novaT -= dt) <= 0) { if (tw.engaged && (!tw.manual || tw.manual.fire)) { this.novaT = NOVA_S / g.rateMul(); g.towerNova(tw, c); } else this.novaT = 0; }
    // roof MG (independent of main gun)
    if (c.secondary && this.secCd <= 0 && !tw.disabled && !tw.manual) {
      const s = c.secondary, f = sights(g, tw);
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
      this.cooldown = this.reload(tw, g, c); this.period = this.cooldown; tw.sinceFire = 0;
      this.shotCount++; tw.recoil = 1;
      g.manualTowerFire(tw, c, this.shotCount);
      return;
    }
    if (this.cooldown > 0) {
      // keep tracking the current priority target between shots (eased in Tower.update)
      this.trackT -= dt;
      if (this.trackT <= 0 && tw.laneAim === null && !tw.sweep) {
        this.trackT = 0.12;
        const f = sights(g, tw);
        const t0 = pickTargets(g.enemies, tw, tw.reach, tw.targeting, f, 1)[0];
        tw.engaged = !!t0;
        if (t0) tw.aim = Math.atan2(t0.y - tw.y, t0.x - tw.x);
        if (c.lockRamp) this.beamTo = t0 && t0.alive ? t0 : null;
      }
      return;
    }
    if (tw.sweep) return;
    const range = tw.reach;
    const shots = c.shots ?? 1;
    const filter = sights(g, tw);
    let targets: Enemy[];
    if (tw.laneAim !== null) {
      // Repeater: only enemies inside the fixed firing corridor
      const ca = Math.cos(tw.laneAim), sa = Math.sin(tw.laneAim);
      targets = g.enemies.filter((e) => {
        if (!e.alive || !canHit(e, filter)) return false;
        const dx = e.x - tw.x, dy = e.y - tw.y, along = dx * ca + dy * sa, perp = Math.abs(-dx * sa + dy * ca);
        return along > 0 && along < range && perp < 30 + e.data.radius;
      }).slice(0, 1);
    } else targets = pickTargets(g.enemies, tw, range, tw.targeting, filter, tw.data.hitscan || c.devour != null ? shots : 1);
    if (!targets.length) { this.cooldown = 0.05; tw.engaged = false; tw.charge = Math.max(0, tw.charge - dt * 3); this.lockUid = -1; this.lockT = 0; this.beamTo = null; return; }
    tw.engaged = true;
    if (tw.laneAim === null) tw.aim = Math.atan2(targets[0].y - tw.y, targets[0].x - tw.x);
    // Harbor Beacon: ramp damage while locked on the same enemy
    const t0 = targets[0];
    if (c.lockRamp) {
      if (t0.uid === this.lockUid) this.lockT += this.period || (1 / c.fireRate);
      else { this.lockUid = t0.uid; this.lockT = 0; }
    } else { this.lockUid = -1; this.lockT = 0; }
    this.cooldown = this.reload(tw, g, c);
    this.period = this.cooldown; tw.sinceFire = 0;
    this.shotCount++;
    tw.aim = tw.laneAim ?? Math.atan2(t0.y - tw.y, t0.x - tw.x);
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
      () => ({ sourceId: 'cover:' + tw.uid, stackKey: 'cover', bonusMaxHp: tw.t.cover!.bonusMaxHp, bonusRangePct: tw.t.cover!.bonusRangePct, regen: tw.t.cover!.regen, ratePct: tw.t.cover!.ratePct ?? 0, dmgPct: tw.t.cover!.dmgPct ?? 0 }),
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
      const lucky = !!f.lucky && Math.random() < f.lucky, v = Math.round(f.income * (1 + tw.buffs.totals.incomePct + (tw.t.aura?.incomePct ?? 0)) * g.incomeMul() * g.farmShare(tw)) * (lucky ? 2 : 1);
      if (lucky) g.fx({ kind: 'text', x: tw.x, y: tw.y - 48, text: '×2!', color: '#7dff7a', dur: 0.9 });
      if (f.auto) { if (!g.isClient) g.res.add(v); g.fx({ kind: 'text', x: tw.x, y: tw.y - 34, text: `+${v}`, color: '#ffe14d', dur: 0.8 }); return; }
      if (tw.data.bankCrates) { this.crates += v; g.fx({ kind: 'text', x: tw.x, y: tw.y - 34, text: '📦', color: '#ffe14d', dur: 0.6 }); return; }
      const a = Math.random() * Math.PI * 2;
      g.spawnPickup(tw.x + Math.cos(a) * 30, tw.y + 12 + Math.sin(a) * 18, v);
    }
  }
  onWaveEnd(tw: Tower, g: Game) {
    const b = Math.round(tw.t.farm!.waveBonus * (1 + tw.buffs.totals.incomePct) * g.incomeMul() * g.farmShare(tw)) + this.crates;
    if (this.crates) g.stats.bananaBank += this.crates;
    this.crates = 0;
    const f = tw.t.farm!, tip = f.interest ? Math.min(f.interestCap ?? 0, Math.floor(g.holds(tw.owner) * f.interest)) : 0;
    g.res.add(b + tip);
    if (f.scrapWave) g.res.add(f.scrapWave, 'scrap');
    if (f.hqHeal) g.hq.health.heal(f.hqHeal);
    g.fx({ kind: 'text', x: tw.x, y: tw.y - 36, text: `+${b + tip}`, color: '#ffe14d', dur: 1.2 });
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
      () => ({ sourceId: id, stackKey: 'flora', bonusMaxHp: 0, bonusRangePct: 0, regen: 0, ratePct: tw.t.aura?.ratePct ?? 0, incomePct: tw.t.aura?.incomePct ?? 0, dmgPct: tw.t.aura?.dmgPct ?? 0 }),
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
  if (e.data.vine || e.data.ship || e.data.nest) return 0; // t244: a fence has no mind to turn, nor has a ship or a nest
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
  /** Upgrade path: a convert that falls or wears off bursts. */
  private burst(tw: Tower, g: Game, e: Enemy) { const n = tw.t.hypno!.boom; if (n && !g.isClient) { g.splash(e.x, e.y, 80, n, 'magic', e, 'boom', { src: tw, tower: true, ap: true }); g.fx({ kind: 'ring', x: e.x, y: e.y, r: 80, color: '#ff7ae6', dur: 0.4 }); } }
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
    if (h.boom) for (const e of this.mine) if (!e.alive) this.burst(tw, g, e);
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
    while (this.mine.length > h.maxConverted) { const old = this.mine.shift()!; old.alive = false; this.burst(tw, g, old); g.fx({ kind: 'ring', x: old.x, y: old.y, r: 24, color: '#d86bff', dur: 0.4 }); }
  }
}

/** Upgrade paths: cold ground, spikes, circling blades, static: hurts and slows whoever walks close by, twice a second. */
export class ZoneTower {
  static readonly every = 0.5;
  private acc = 0; private ringT = 0;
  update(tw: Tower, g: Game, dt: number) {
    const z = tw.t.zone; if (!z) return;
    this.ringT -= dt; if ((this.acc += dt) < ZoneTower.every) return; this.acc = 0;
    const cold = tw.elem === 'chill', type = tw.data.damageType === 'energy' ? 'energy' : cold ? 'cold' : 'melee', air = tw.antiAir && type !== 'melee'; let any = false;
    for (const e of g.enemies) {
      if (!e.alive || !e.targetable || (e.data.air && !air) || (e.x - tw.x) ** 2 + (e.y - tw.y) ** 2 > (z.radius + e.data.radius * 0.5) ** 2) continue;
      any = true; if (g.isClient) continue;
      if (z.slow && !e.data.boss) { e.slowAmt = Math.max(e.slowAmt, z.slow); e.slowT = Math.max(e.slowT, 0.7); e.markSlow(g); }
      if (z.dps) e.takeDamage(g, z.dps * ZoneTower.every * (1 + tw.buffs.totals.dmgPct), type, undefined, { antiAir: air, ap: true, src: tw, tower: true, up: { hot: true } });
    }
    if (any && this.ringT <= 0) { this.ringT = 1.2; g.fx({ kind: 'ring', x: tw.x, y: tw.y + 12, r: z.radius, color: tw.t.visual.glow ?? '#fff', dur: 0.7 }); }
  }
}
/** What a tower may shoot at. */
function sights(g: Game, tw: Tower) { return { hitsAir: tw.data.hitsAir ?? true, hitsGround: tw.hitsGround, antiAir: tw.antiAir, see: losFilter(g, tw) }; }
/** t44: Sniper Monkey needs a clear line of sight to its target (aircraft fly above cover). */
function losFilter(g: Game, tw: Tower): ((e: Enemy) => boolean) | undefined {
  return usesLOS(tw.data.id) ? (e) => canSee(g, tw, e, targetH(e)) : undefined;
}
