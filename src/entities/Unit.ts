import { COVER } from '../data/props';
import { WEB } from '../game/webs';
import { VINE } from '../game/vines';
import { HELD_PACE } from '../game/chupa';
import { scaledRange } from '../core/scale';
// =============================================================================
// UNITS (Halo-Wars-style troops) + WORKER UNIT (Farmhand)
//  Squad: rally point, waypoint queue (Shift-click), patrol route, stance
//   (Aggressive / Hold / Retreat), targeting mode, formation and abilities.
//  Unit: health, weapon, veterancy (XP per kill -> up to 3 stars), garrisons
//   inside any Garrisonable (reduced damage + range bonus), blocks ground bugs.
//  WorkerUnit extends Unit: collects pickups, repairs towers, grows energy orbs
//   and runs OrganizeFarms().
// Tiers are researched per troop type (g.unitTier) and apply to living units.
// =============================================================================
import { HELPER, LEECH, OV_FOE, OV_REACH, SMOKE } from '../overrun/data';
import { ARMORY_FX } from '../data/armory';
import { TargetingMode, type ManualCtl, type AbilityId, type Formation, type Launcher, type Stance, type DamageType, type UnitData, type UnitTier, type Vec } from '../core/types';
import { nextId, dist, rand } from '../core/math';
import { BuffReceiver, Health, type Buffable } from '../systems/BuffSystem';
import { pickTarget } from '../systems/TargetingSystem';
import { RALLY, STIM, VET, VET_AURA } from '../data/abilities';
import type { Game } from '../game/Game';
import { FLIGHT, ROCKET } from '../data/units';
import type { Tower } from './Tower';
import type { Pickup } from './Pickup';
import type { Enemy } from './Enemy';
import { gLeave, type Garrisonable } from './Garrison';
import type { Fighter, HurtBy, Thrust } from '../systems/Melee';
import { BOW, DART, MUSKET, armPace, bowDamage, fpArm, type FpArm } from '../data/arms';
/** The launcher as a weapon of its own: what one rocket does. */
export const rocketTier = (t: UnitTier, L: Launcher): UnitTier => ({ ...t, stats: { ...t.stats, damage: L.damage, range: L.range }, weapon: { name: L.name, type: 'explosive', projectile: 'rocket', splash: L.splash, hitsAir: true, antiAir: true, armorPiercing: true } });
/** First-person sprint speed multiplier (Shift / gamepad L3). */
export const SPRINT_MUL = 1.45;

export class Squad {
  readonly uid = nextId();
  /** Player who fielded it (multiplayer). */
  owner = 0;
  units: Unit[] = [];
  /** Structure this squad is walking to garrison (Halo Wars style 'enter building'). */
  garrisonTarget: Garrisonable | null = null;
  /** Shift-click waypoint queue. */
  waypoints: Vec[] = [];
  /** Patrol route (loops). */
  patrol: Vec[] | null = null;
  patrolIdx = 0;
  stance: Stance = 'aggressive';
  targeting: TargetingMode = TargetingMode.Close;
  /** Group formation slot layout ('circle' for a lone squad). */
  formation: Formation | 'circle' = 'circle';
  face = 0;
  abilityCd: Partial<Record<AbilityId, number>> = {};
  /** Ability flash for the selection ring pulse. */
  pulse = 0;
  /** Auto Army: this squad runs its role AI (see systems/AutoArmy). */
  auto = false;
  /** A manual order is in progress: auto pauses until it is finished. */
  manual = false;
  /** What the role AI is doing right now (HUD + tests). */
  autoTask = '';
  /** Auto AI: lane on duty, retreat-to-heal flag, next think time, no-enemy timer while garrisoned. */
  autoLane = -1; autoHeal = false; autoT = 0; autoIdle = 0; autoOrgN = 0;
  /** Where the squad really stands when another one already has this post (px beside the rally point; src/game/crowd.ts). */
  off: Vec = { x: 0, y: 0 };
  constructor(readonly data: UnitData, public rally: Vec) {}
  get alive() { return this.units.some((u) => u.alive); }
  get center(): Vec {
    const us = this.units.filter((u) => u.alive); if (!us.length) return this.rally;
    return { x: us.reduce((s, u) => s + u.x, 0) / us.length, y: us.reduce((s, u) => s + u.y, 0) / us.length };
  }
  /** Formation offsets around the rally point. */
  slot(i: number): Vec {
    const n = this.units.length || 1, at = { x: this.rally.x + this.off.x, y: this.rally.y + this.off.y };
    if (n === 1) return at;
    if (this.formation === 'line' || this.formation === 'column') {
      const k = i - (n - 1) / 2, sp = 18;
      const a = this.formation === 'line' ? this.face + Math.PI / 2 : this.face;
      return { x: at.x + Math.cos(a) * k * sp, y: at.y + Math.sin(a) * k * sp };
    }
    const a = (i / n) * Math.PI * 2 + 0.6, r = 16;
    return { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r };
  }
  /** Every unit is at its slot (drives waypoint / patrol advancement). */
  arrived(): boolean { return this.units.every((u, i) => !u.alive || !!u.garrison || dist(u, this.slot(i)) < 14); }
}

export class Unit implements Buffable {
  readonly uid = nextId();
  x: number; y: number;
  alive = true;
  readonly buffs = new BuffReceiver();
  readonly health: Health;
  garrison: Garrisonable | null = null;
  /** Seconds left in the drop-pod landing animation. */
  dropT = 0.7;
  cooldown = rand(0, 0.4);
  /** t202: in a Beekeeper's smoke: attacks slower. */
  smokedT = 0; smokeSlow = 0; smokeBurn = 0;
  /** t217: held by the Weaver's web (kept fresh while it is), and how long it can't be hooked again. */
  webbedT = 0; webFreeT = 0; /** t272: stunned by the dragon's roar (s) */ dazeT = 0; /** t244: wading through Bramblehead's vines */ vineT = 0; /** t289: a Chupacabra has hold of it; how long none may spring at it again */ heldT = 0; chuFreeT = 0;
  specialT: number;
  attackAnim = 0;
  facing = 1;
  /** Which way its last target was and when (game time), for the map picture. */
  aimed = 0; aimedT = -9;
  /** Veterancy. */
  xp = 0; stars = 0;
  stimT = 0;
  /** Rank-3 veteran aura (+10% rate) refresh timer, and Rally buff timer. */
  vetAuraT = 0; rallyT = 0;
  /** Selection-ring pulse when hit / on ability use. */
  hitPulse = 0;
  moving = false;
  /** Current beam target (Spartan Laser continuous beam). */
  beamTo: Enemy | null = null;
  /** First-person possession (t37): WASD move + manual fire; the rest of the squad follows. */
  manual: ManualCtl | null = null;
  /** t211: a player's own survivor while they are on the tactical map: the troop AI (auto-aim through walls, chasing, scrap) keeps its hands off it.
   *  The host's autopilot steers it instead (overrun/autopilot.ts). */
  holdFire = false;
  possessedBy = -1;
  /** t216: a co-op guest's copy of somebody else's flashlight switch (`manual.lamp` on the host). */
  lampOff = false;
  /** t216 (online guest): where the teammate playing this one looks. */
  netAim: number | null = null;
  /** t78 Overrun: survivor max-HP multiplier (1 everywhere else). */
  hpMul = 1;
  /** t78 Overrun: armour cap + damage multiplier for the survivor classes (1 / Infinity elsewhere). */
  armorMax = Infinity; ovDmg = 1;
  /** Hive Rounds perks / forge: damage, fire-rate and move-speed multipliers (1 = none). */
  pkDmg = 1; pkRate = 1; pkSpeed = 1;
  /** survival perks: Hollow Point armour-piercing + extra crit chance */
  pkAp = false; pkCrit = 0; /** t257: bodies an arrow, ball or dart goes through besides the first */ pkPierce = 0;
  /** t80: driving a parked world vehicle — what to restore on stepping out (infantry data, hp fraction, Overrun stats). */
  onFoot: { data: UnitData; frac: number; hpMul: number; armorMax: number; ovDmg: number } | null = null;
  /** t214: sword drawn instead of the gun (survivors), what the sword arm and shield are doing, swing-speed multiplier */
  sword = false; mel: Fighter | null = null; pkSwing = 1;
  /** t221: seconds the bow has been pulled; the bayonet thrust under way */ bowT = 0; stab: Thrust | null = null;
  /** Shoulder launcher (UnitTier.launcher): up instead of the rifle, seconds until it is loaded, rockets of this volley still in their tubes, seconds to the next one, seconds left of the swap,
   *  how many ever left (the view kicks on each) and seconds its firing pose still shows. `pull`: the trigger was pulled a moment too early, it goes off as soon as it can. */
  alt = false; rocketT = 0; volley = 0; private volleyT = 0; swapT = 0; rockets = 0; rocketAnim = 0; private volleyAt: Enemy | null = null; private pull = false; private markT = 0;
  private appliedTier = -1;
  private appliedStars = 0;
  private appliedPlating = false;
  private appliedHpMul = 1;

  constructor(readonly data: UnitData, readonly squad: Squad, readonly index: number, g: Game, at: Vec) {
    this.x = at.x; this.y = at.y;
    const t = data.tiers[g.unitTier(data.id)];
    this.health = new Health(t.stats.maxHp, t.stats.armor);
    this.specialT = t.special?.every ?? 0;
    this.buffs.onChange = (tot) => this.health.setBonus(tot.bonusMaxHp);
  }
  tier(g: Game) { return g.unitTier(this.data.id); }
  t(g: Game): UnitTier {
    const t = this.data.tiers[this.tier(g)], mode = g.overrun?.rounds;
    return this.manual && mode?.active(this) ? mode.tier(t) : t;
  }
  range(g: Game, base = this.t(g).stats.range) { return scaledRange(base) * (g.overrun ? OV_REACH[this.data.id] ?? 1 : 1) * (1 + this.buffs.totals.bonusRangePct) * (this.garrison ? 1 + this.garrison.gRange() : 1); }
  get isWorker() { return this.data.role === 'worker'; }
  get blockCap() { return this.data.blockCap ?? 2; }
  get dmgMul() { return this.ovDmg * this.pkDmg * (1 + VET.dmg * this.stars) * (this.rallyT > 0 ? 1 + RALLY.dmg : 1) * (1 + this.buffs.totals.dmgPct); }
  get rateMul() { return this.pkRate * (1 + VET.rate * this.stars) * (1 + this.buffs.totals.ratePct) * (this.stimT > 0 ? STIM.rate : 1) * (this.vetAuraT > 0 ? 1 + VET_AURA.rate : 1) * (this.smokedT > 0 ? 1 - this.smokeSlow : 1) * (this.webbedT > 0 ? 1 - WEB.rate : 1); }
  addXp = (n: number) => {
    if (!this.alive) return;
    this.xp += n;
    while (this.stars < 3 && this.xp >= VET.thresholds[this.stars]) this.stars++;
  };

  /** Projectile / acid / stomp damage. Garrisoned troops take reduced damage. */
  bitten(g: Game, n: number, e: import('./Enemy').Enemy) { this.takeDamage(g, n, { x: e.x, y: e.y, k: 'bite', e }); }
  /** t231 life steal: part of the damage it deals mends it. */
  leech(g: Game, dealt: number, type: DamageType) {
    if (!this.alive || dealt <= 0) return; const h = this.health.heal(dealt * (!g.overrun ? LEECH.troop : type === 'melee' ? LEECH.blade : LEECH.gun)); if (h <= 0) return;
    this.leeched += h; if (g.time - this.leechAt > 0.9) { this.leechAt = g.time; if (this.leeched >= 3) g.healNumber(this.x, this.y - 24, this.leeched); this.leeched = 0; }
  }
  /** t299: when a boss's big blow last hit it */ blowAt = -99;
  /** t237: nothing hurts it before this game time (a survivor who just spawned) */ safeUntil = -1;
  /** t240: the monster that last hurt it, and when; whose smoke it breathes */ lastFoe: import('./Enemy').Enemy | null = null; foeAt = -99; smoker: import('./Enemy').Enemy | null = null;
  private leeched = 0; private leechAt = 0;
  takeDamage(g: Game, n: number, by?: HurtBy): number {
    if (!this.alive || this.dropT > 0 || this.isWorker || g.isClient || g.time < this.safeUntil || (by?.e && g.tunnels.apart(by.e, this))) return 0; // collectors are immune + untargetable
    const K = g.overrun?.foeHit ? OV_FOE : 1; if (g.overrun?.foeHit) n = g.overrun.foeHit(n, by?.e);
    const raw = n; if (by && this.mel && (n = g.melee.guard(this, n / K, by) * K) <= 0) return 0; // t231: the shield keeps its own scale, health is what grew
    if (by?.slay && n > raw * 0.99) { // t299: all of its health, or a share of it from a boss the computer plays
      const k = g.overrun?.blow?.(this, by.e) ?? 1; if (k <= 0) return 0; n = this.data.vehicle ? n * 3 : k < 1 ? this.health.max * k + this.health.armor : 1e6;
    }
    if (this.garrison) n *= 1 - this.garrison.gProtect();
    else if (g.inCover(this)) n *= 1 - COVER.reduce; // sandbags / barricade cover (t42)
    const took = this.health.damage(n);
    this.hitPulse = 1; if (by?.e && took > 0) { this.lastFoe = by.e; this.foeAt = g.time; }
    if (!this.health.alive) this.kill(g);
    return took;
  }
  /** t240: smoke in the lungs: a share of its full health, whatever it wears or holds up. Returns what it lost. */
  choke(g: Game, share: number): number {
    if (!this.alive || this.dropT > 0 || this.isWorker || g.isClient || g.time < this.safeUntil) return 0;
    const n = Math.min(this.health.hp, this.health.max * share * (this.garrison ? 1 - this.garrison.gProtect() : 1)); this.health.hp -= n; this.hitPulse = 1;
    if (!this.health.alive) this.kill(g); return n;
  }
  kill(g: Game) {
    this.alive = false;
    this.buffs.clear();
    if (this.garrison) gLeave(this.garrison, this);
    g.fx({ kind: 'text', x: this.x, y: this.y - 20, text: 'KIA', color: '#ff5a5a', dur: 0.8 });
  }

  /** t80: re-apply tier stats now (after the unit's data changed: boarding / leaving a vehicle). */
  resyncTier(g: Game) { this.appliedTier = -1; this.appliedStars = this.stars; this.syncTier(g); }
  protected syncTier(g: Game) {
    const tier = this.tier(g);
    const plated = g.armory.has('plating');
    if (tier === this.appliedTier && this.stars === this.appliedStars && plated === this.appliedPlating && this.hpMul === this.appliedHpMul) return;
    if (this.appliedTier >= 0 && tier !== this.appliedTier) g.fx({ kind: 'ring', x: this.x, y: this.y, r: 24, color: this.data.tiers[tier].visual.glow ?? '#fff', dur: 0.6 });
    if (this.stars > this.appliedStars) {
      g.fx({ kind: 'ring', x: this.x, y: this.y, r: 30, color: '#ffd84a', dur: 0.7 });
      g.fx({ kind: 'text', x: this.x, y: this.y - 34, text: '★'.repeat(this.stars) + ' Veteran!', color: '#ffd84a', dur: 1.1 });
      g.stats.promotions++;
    }
    this.appliedTier = tier; this.appliedStars = this.stars; this.appliedPlating = plated; this.appliedHpMul = this.hpMul;
    const s = this.data.tiers[tier].stats;
    this.health.setBase(s.maxHp * this.hpMul * (1 + VET.hp * this.stars) * (plated ? 1 + ARMORY_FX.plating : 1), Math.min(s.armor, this.armorMax));
  }

  protected moveTo(p: Vec, speed: number, dt: number): boolean {
    const d = dist(this, p);
    if (d < 3) return true;
    const step = Math.min(d, speed * dt);
    this.x += ((p.x - this.x) / d) * step;
    this.y += ((p.y - this.y) / d) * step;
    this.moving = true;
    if (Math.abs(p.x - this.x) > 1) this.facing = p.x > this.x ? 1 : -1;
    return false;
  }

  update(g: Game, dt: number) {
    if (!this.alive) return;
    this.moving = false;
    this.syncTier(g);
    this.hitPulse = Math.max(0, this.hitPulse - dt * 2.5);
    if (this.dropT > 0) { this.dropT -= dt; if (this.dropT <= 0) { g.fx({ kind: 'dust', x: this.x, y: this.y + 8, r: 22, color: '#d8c7a0', dur: 0.4 }); g.podImpact(this); } return; }
    const t = this.t(g), sq = this.squad;
    if (this.buffs.totals.regen > 0) this.health.heal(this.buffs.totals.regen * dt);
    if (this.stimT > 0) this.stimT -= dt;
    if (this.vetAuraT > 0) this.vetAuraT -= dt;
    if (this.rallyT > 0) this.rallyT -= dt;
    if (this.garrison) {
      this.x = this.garrison.x; this.y = this.garrison.y;
      this.health.heal(4 * dt);
    }
    this.attackAnim = Math.max(0, this.attackAnim - dt);
    this.cooldown -= dt;
    if (this.specialT > 0) this.specialT -= dt;
    this.beamTo = null;
    if (this.rocketT > 0) this.rocketT -= dt; if (this.swapT > 0) this.swapT -= dt; if (this.rocketAnim > 0) this.rocketAnim -= dt;

    if (this.dazeT > 0) { this.dazeT -= dt; if (!this.manual) return; } // t272
    if (this.heldT > 0 && !this.manual) return; // t289: pinned down, no moving and no shooting
    const speed = t.stats.speed * (this.stimT > 0 ? STIM.speed : 1) * (sq.stance === 'retreat' ? 1.8 : 1) * (g.armory.has('servos') ? 1 + ARMORY_FX.servosSpeed : 1) * g.roadSpeedMul(this) * (this.heldT > 0 ? HELD_PACE : 1) * (this.webbedT > 0 ? 1 - WEB.slow : 1) * (this.vineT > 0 && !this.data.flies ? VINE.slow : 1) * (this.smokedT > 0 ? SMOKE.move : 1);
    if (this.manual && !this.garrison) { this.updateManual(g, dt, t, speed); return; }
    this.bowT = 0; this.stab = null; this.pull = false;
    if (this.mel) { if (g.isClient) g.melee.glide(this, dt); else g.melee.rest(this); }
    if (this.holdFire) { if (!this.garrison && !g.isClient) this.moveTo(sq.slot(this.index), speed, dt); return; }
    const melee = t.stats.range < 60;
    const home = sq.slot(this.index);
    const stance = sq.stance;
    let target: Enemy | null = null;
    if (t.launcher) this.rocketAi(g, dt, t.launcher, stance !== 'retreat'); else this.volley = 0;
    if (stance === 'retreat') {
      if (!this.garrison) this.moveTo(home, speed, dt);
      return; // sprinting: no shooting
    }
    if (melee && !this.garrison) {
      // Kingdom-Rush style: engage ground enemies near our post (Hold: only adjacent ones)
      const reach = stance === 'hold' ? scaledRange(t.stats.range) + 20 : 130;
      const origin = stance === 'hold' ? this : home;
      let best: Enemy | null = null, bd = reach;
      for (const e of g.enemies) {
        if (!e.alive || e.data.flying) continue;
        const d = dist(e, origin);
        if (d < bd) { bd = d; best = e; }
      }
      if (best) {
        if (dist(this, best) > scaledRange(t.stats.range) + best.data.radius) { if (stance !== 'hold') this.moveTo(best, speed, dt); }
        else target = best;
      } else this.moveTo(home, speed, dt);
    } else {
      const f = { hitsAir: t.weapon.hitsAir, hitsGround: true, antiAir: !!t.weapon.antiAir };
      // Auto Army: anti-air capable troops shoot flyers first
      target = (sq.auto && (f.antiAir || f.hitsAir) ? pickTarget(g.enemies, this, this.range(g), TargetingMode.First, { ...f, hitsGround: false }) : null)
        ?? pickTarget(g.enemies, this, this.range(g), sq.targeting, f);
      if (this.garrison) { /* fire from cover */ }
      else if (this.data.flies) this.fly(g, home, stance, f, speed, dt);
      else if (this.data.vehicle) this.moveTo(home, speed, dt); // vehicles fire on the move
      else if (!target) {
        // Aggressive: hunt enemies near the post, then gather scrap piles near
        // the post (scrap is its own currency; Hold/Retreat squads don't wander).
        let chase: Enemy | null = null;
        if (stance === 'aggressive') chase = pickTarget(g.enemies, home, this.range(g) + 90, TargetingMode.Close, f);
        const scrap = !chase && stance === 'aggressive' && dist(this, home) < 40 ? g.pickups.find((p) => p.alive && p.kind === 'scrap' && !p.claimedBy && dist(p, home) < 220) : undefined;
        if (chase) this.moveTo(chase, speed, dt);
        else if (scrap) { scrap.claimedBy = this; this.moveTo(scrap, speed, dt); }
        else {
          const claimed = g.pickups.find((p) => p.claimedBy === this && p.alive);
          if (claimed) { if (this.moveTo(claimed, speed, dt) || dist(this, claimed) < 10) claimed.collect(g, 1, 'troops'); }
          else this.moveTo(home, speed, dt);
        }
      }
    }
    // troops grab scrap they walk over
    if (!this.garrison) for (const p of g.pickups) if (p.alive && p.kind === 'scrap' && (p.x - this.x) ** 2 + (p.y - this.y) ** 2 < 18 * 18) p.collect(g, 1, 'troops');
    if (target) {
      this.facing = target.x >= this.x ? 1 : -1; this.aimed = Math.atan2(target.y - this.y, target.x - this.x); this.aimedT = g.time;
      if (t.weapon.beam) this.beamTo = target;
      if (this.cooldown <= 0 && !this.alt) {
        this.cooldown = 1 / (t.stats.attackRate * this.rateMul);
        this.attackAnim = 0.18;
        g.unitAttack(this, target, t);
      }
      if (t.special && this.specialT <= 0) {
        this.specialT = t.special.every;
        g.fx({ kind: 'text', x: this.x, y: this.y - 26, text: t.special.name + '!', color: '#ffd84a', dur: 0.7 });
        g.splash(target.x, target.y, t.special.splash, t.special.damage * this.dmgMul, t.special.type, this, 'boom', { antiAir: !!t.weapon.antiAir, src: this, ap: true });
      }
    }
  }
  /** The troop AI's launcher: a full volley as soon as it is loaded and something in reach is worth it (a boss, armour, a lot of health, or a pack inside one blast). The rifle covers the seven seconds in between. */
  private rocketAi(g: Game, dt: number, L: Launcher, free: boolean) {
    if (this.volley <= 0) {
      this.alt = false; if (!free || this.rocketT > 0 || (this.markT -= dt) > 0) return;
      this.markT = 0.15;
      const e = g.rocketMark(this, L); if (!e) return;
      this.volleyAt = e; this.volley = L.tubes; this.volleyT = 0.12; this.rocketT = L.every; this.alt = true;
    }
    if (!this.volleyAt?.alive) this.volleyAt = g.rocketMark(this, L, true) ?? this.volleyAt; // the first ones were enough: the rest find another
    const e = this.volleyAt!; this.facing = e.x >= this.x ? 1 : -1; this.aimed = Math.atan2(e.y - this.y, e.x - this.x); this.aimedT = g.time;
    this.volleyT -= dt; while (this.volley > 0 && this.volleyT <= 0) { this.volleyT += ROCKET.gap; g.fireRocket(this, L, e, L.tubes - this.volley); this.left(); }
    if (this.volley <= 0) this.cooldown = Math.max(this.cooldown, 0.25);
  }
  /** One rocket is out of its tube. */
  private left() { this.volley--; this.rockets++; this.rocketAnim = 0.3; }
  /** The launcher in a player's hands: one pull empties the tubes, each rocket down the crosshair as it is at that moment, so a volley can be swept. True while it is the launcher's turn and not the rifle's. */
  private rocketManual(g: Game, dt: number, t: UnitTier, L: Launcher): boolean {
    const m = this.manual!, up = !!m.alt; if (up !== this.alt && this.volley <= 0) { this.alt = up; this.swapT = ROCKET.swap; this.pull = false; }
    if (this.volley <= 0) {
      if (!this.alt || this.swapT > 0) return this.alt || this.swapT > 0;
      if (m.fire && this.rocketT <= 0.35) this.pull = true;
      if (!this.pull || this.rocketT > 0) return true;
      this.pull = false; this.volley = L.tubes; this.volleyT = 0; this.rocketT = L.every;
    }
    this.volleyT -= dt; while (this.volley > 0 && this.volleyT <= 0) { this.volleyT += ROCKET.gap; g.manualUnitAttack(this, rocketTier(t, L)); this.left(); }
    this.cooldown = Math.max(this.cooldown, 0.1); return true;
  }
  /** t257: an aircraft goes for whatever comes near its post and stops short of it (its gun reaches), then flies home. It gathers way first and slows down before it stops. */
  private fly(g: Game, home: Vec, stance: Stance, f: { hitsAir: boolean; hitsGround: boolean; antiAir: boolean }, speed: number, dt: number) {
    let to = home; const prey = stance === 'aggressive' ? pickTarget(g.enemies, home, this.range(g) + FLIGHT.hunt, TargetingMode.Close, f) : null;
    if (prey) { const d = dist(prey, home), stand = this.range(g) * 0.6; if (d > stand) { const k = Math.min(FLIGHT.hunt, d - stand) / d; to = { x: home.x + (prey.x - home.x) * k, y: home.y + (prey.y - home.y) * k }; } }
    const d = dist(this, to), want = d < 2 ? 0 : Math.min(speed, d * 1.6), n = Math.max(1, d), k = Math.min(1, dt * 2.6);
    this.vx += ((to.x - this.x) / n * want - this.vx) * k; this.vy += ((to.y - this.y) / n * want - this.vy) * k;
    this.x += this.vx * dt; this.y += this.vy * dt; const v = Math.hypot(this.vx, this.vy); this.moving = v > 6; if (v > 12) this.facing = this.vx >= 0 ? 1 : -1;
  }
  /** An aircraft's speed over the ground, map px a second. */ vx = 0; vy = 0;
  /** Possessed (first-person): move by input at this unit's speed, fire on the trigger. */
  updateManual(g: Game, dt: number, t: UnitTier, speed: number) {
    const m = this.manual!, L = Math.hypot(m.mx, m.my); if (m.sword != null) this.sword = m.sword;
    const armed = g.melee.armed(this); speed *= g.melee.step(this, dt);
    if (L > 0.05) {
      // t55: walk at the same metres/second on every map (El Morro is 0.125 m/px vs 0.05 elsewhere)
      const k = (Math.min(1, L) / L) * speed * this.pkSpeed * (m.sprint && !m.fire && !this.data.vehicle ? SPRINT_MUL : 1) * dt * Math.min(1, 0.05 / (g.map.mpp ?? 0.05)), nx = this.x + m.mx * k, ny = this.y + m.my * k;
      const ok = (x: number, y: number) => this.data.flies ? g.inAir(x, y) : g.walkable(x, y, this.x, this.y) && !g.vines.blocks(x, y, this.x, this.y) && !g.tunnels.wall(this, x, y) && !g.footRule?.(this, this.x, this.y, x, y);
      if (ok(nx, ny)) { this.x = nx; this.y = ny; } else if (nx !== this.x && ok(nx, this.y)) this.x = nx; else if (ny !== this.y && ok(this.x, ny)) this.y = ny;
      this.moving = true;
  }
    this.facing = Math.cos(m.aim) >= 0 ? 1 : -1;
    // the rest of the squad follows the possessed unit
    this.squad.rally = { x: this.x, y: this.y }; this.squad.waypoints = []; this.squad.patrol = null;
    for (const p of g.pickups) if (p.alive && p.kind === 'scrap' && (p.x - this.x) ** 2 + (p.y - this.y) ** 2 < 22 * 22) p.collect(g, 1, 'troops');
    if (armed) return; // the blade has done its own cutting
    const arm = this.data.vehicle ? null : fpArm(t); if (arm) { this.oldArm(g, dt, t, arm); return; } // t221
    if (t.launcher && this.rocketManual(g, dt, t, t.launcher)) return;
    if (m.fire && this.cooldown <= 0) { this.cooldown = 1 / (t.stats.attackRate * this.rateMul); this.attackAnim = 0.18; g.manualUnitAttack(this, t); }
  }
  /** t221: a bow is drawn and let go, a musket is one heavy shot and a ramrod, with a bayonet for what's close (data/arms.ts). */
  private oldArm(g: Game, dt: number, t: UnitTier, arm: FpArm) {
    const m = this.manual!, pace = armPace(arm, t, this.rateMul * this.pkSwing), loose = (k: number, cd: number) => { this.cooldown = cd / pace; this.attackAnim = 0.18; g.manualUnitAttack(this, { ...t, stats: { ...t.stats, damage: t.stats.damage * k } }); };
    if (arm === 'bow') {
      if (this.cooldown > 0) this.bowT = 0;
      else if (m.fire || (this.bowT > 0 && this.bowT < BOW.min)) this.bowT += dt * pace;
      else if (this.bowT > 0) { const k = bowDamage(this.bowT); this.bowT = 0; loose(k, BOW.nock); }
      return;
    }
    if (arm === 'dart') { if (m.fire && this.cooldown <= 0) loose(DART.dmg, DART.period); return; } // t257
    if (g.melee.thrust(this, dt)) return;
    if (m.fire && this.cooldown <= 0) loose(MUSKET.dmg, MUSKET.period);
  }
}

type WorkerTask =
  | { kind: 'organize'; at: Vec }
  | { kind: 'collect'; pickup: Pickup }
  | { kind: 'repair'; tower: Tower };

export class WorkerUnit extends Unit {
  task: WorkerTask | null = null;
  status = 'idle';
  private orbT = 12;

  /** Order this worker to walk over and pack nearby FarmTowers into a tight grid. */
  orderOrganize(at: Vec) {
    if (this.task?.kind === 'collect') this.task.pickup.claimedBy = null;
    this.task = { kind: 'organize', at };
  }

  update(g: Game, dt: number) {
    if (!this.alive) return;
    this.moving = false;
    this.syncTier(g);
    if (this.dropT > 0) { this.dropT -= dt; return; }
    const s = this.t(g).stats;
    if (this.buffs.totals.regen > 0) this.health.heal(this.buffs.totals.regen * dt);
    // Sprout Farmhands grow energy orbs while a wave is on
    if (g.waves.active) { this.orbT -= dt; if (this.orbT <= 0) { this.orbT = 22; g.spawnPickup(this.x + rand(-14, 14), this.y + 10, 4 + this.tier(g) * 2, 'orb'); } }
    // pick a job when idle: collect > repair
    if (!this.task) {
      const pk = g.pickups.filter((p) => p.alive && !p.claimedBy && dist(p, this) < (s.pickupRadius ?? 150))
        .sort((a, b) => dist(a, this) - dist(b, this))[0];
      if (pk) { pk.claimedBy = this; this.task = { kind: 'collect', pickup: pk }; }
      else {
        const tw = g.towers.filter((t) => t.alive && t.health.frac < 0.999 && dist(t, this.squad.rally) < 300)
          .sort((a, b) => a.health.frac - b.health.frac)[0];
        if (tw) this.task = { kind: 'repair', tower: tw };
      }
    }
    const task = this.task;
    if (!task) { this.status = 'idle'; this.moveTo(this.squad.slot(this.index), s.speed, dt); return; }
    if (task.kind === 'organize') {
      this.status = 'organizing farms';
      if (this.moveTo(task.at, s.speed * 1.2, dt)) { g.executeOrganize(this); this.task = null; }
    } else if (task.kind === 'collect') {
      this.status = 'collecting';
      if (!task.pickup.alive) { this.task = null; return; }
      if (this.moveTo(task.pickup, s.speed, dt) || dist(this, task.pickup) < 10) { task.pickup.collect(g, 1, 'Farmhand'); this.task = null; }
    } else if (task.kind === 'repair') {
      this.status = 'repairing';
      const tw = task.tower;
      if (!tw.alive || tw.health.frac >= 0.999) { this.task = null; return; }
      if (dist(this, tw) > 34) this.moveTo(tw, s.speed, dt);
      else {
        tw.repair(g, (s.repair ?? 5) * (g.overrun ? HELPER.mend : 1) * dt);
        this.attackAnim = 0.1;
        if (Math.random() < dt * 3) g.healNumber(tw.x + rand(-10, 10), tw.y - 30, (s.repair ?? 5) / 3);
      }
    }
  }
}
