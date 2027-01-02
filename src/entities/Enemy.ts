// =============================================================================
// ENEMY: one class for bloons and hive bugs, behaviour driven by EnemyData.
//  - Bloons: layered. A popped layer DOWNGRADES IN PLACE to its child (same
//    uid, position and path progress), pays that layer's reward, and the
//    excess damage carries into the next layer. Multi-child bloons (lead,
//    ceramic, MOAB) also release extra siblings. Lead ignores Sharp, MOAB is a
//    boss blimp. Flying: can't be blocked.
//  - Bugs: ground; blocked & fought by troops. Scavengers swarm (free-roam
//    toward nearby troops), Hunters leap, Chargers have front armor, Brood Sacs
//    spawn Scavengers, Bile Titans lob acid at towers/troops.
// =============================================================================
import { FOG, charmDash, charmPowers, spawnAlly } from '../game/charmPowers';
import type { DeathCause } from '../systems/Deaths';
import type { DamageType, EnemyData, HitOpts, Vec } from '../core/types';
import { nextId, rand, dist, dist2 } from '../core/math';
import { ENEMIES, totalLeak, totalStrength } from '../data/enemies';
import { SMOKE } from '../overrun/data';
import { deathVoice, pitchOf, roarVoice } from '../game/voices';
import type { Game } from '../game/Game';
import { KNOCK } from '../systems/Boosts';
import { armK, ARMS, beheaded, BODY, crawling, HURT, legged, LEGS, LIMB_BIT, stray, zoneLimb } from '../game/limbs';

/** t177 weakspots: what a mob's legs take, both sides together (share of its full health). t293: each side has half of it; what happens then is HURT, game/limbs.ts. */
export const WEAK = { leg: 0.3, legHeavy: 0.36, legBoss: 0.42 };
/** t248: player against player: how much of a bullet's shove a monster played by another person takes, and the fastest (m/s) shots can ever slide it:
 *  slower than the slowest monster walks, so it always gains ground under fire. AI monsters and the horde keep the full shove. */
export const PVP_PUSH = { k: 0.4, capMps: 3.5 } as const;
import { setMark, upPost, upPre } from '../game/pathFx';
import { NEST } from '../overrun/nests';
import { LEVI, isLevi, turnTo } from '../game/leviathan';
import { buried } from '../game/digger';
import { newElemState, onHit as elemOnHit, preHit as elemPreHit, tick as elemTick, type ElemState } from '../systems/Elements';
/** Anything that can physically hold a ground enemy (troops, Wall-Nut barriers). */
export interface Blocker { x: number; y: number; alive: boolean; garrison: unknown; takeDamage(g: Game, n: number): unknown; /** t214: a troop can catch the jaws on its shield */ bitten?(g: Game, n: number, e: Enemy): void }


export class Enemy {
  readonly uid = nextId();
  hp: number;
  x = 0; y = 0; ang = 0;
  alive = true;
  /** false = nothing takes aim at it: in a Versus smoke screen, or under the ground (t300). */
  get targetable() { return this.plain && !buried(this); } set targetable(v: boolean) { this.plain = v; } private plain = true;
  /** t286: hidden in a Beekeeper's smoke from whoever is further off than the root of this (px); 0 = in plain sight (game/veil.ts). */
  veil = 0;
  /** Arc-length distance along the path (drives First/Last targeting). */
  progress: number;
  lateral: number;
  private phase = Math.random() * 10;
  slowT = 0; slowAmt = 0;
  /** t188 acid damage over time: seconds left, current dps (grows each tick), tick accumulator, the hit that applied it (keeps kill credit), base dps, growth per tick, spread radius. */
  acidDotT = 0; acidDps = 0; private acidAcc = 0; private acidHit?: HitOpts; private acidBase = 0; private acidGrow = 1; private acidAoe = 0;
  blockedBy: Blocker | null = null;
  /** Ironback plating left (0..1 damage reduction). Corroded by glue / arcane. */
  armor: number;
  shield: number; maxShield: number; shieldDown = false; private shieldIdle = 0;
  /** EMP / Hijack stun (also t103 Freeze). */
  stunT = 0;
  /** Upgrade paths: marked by a tower (takes `markAmt` more from everything) / game time from which it can be stunned again. */
  markT = 0; markAmt = 0; stunFree = 0;
  /** t103 element statuses + combo cooldowns (host-side). */
  el: ElemState = newElemState();
  /** EMP disable: while > 0 armor plating / front armor are offline. */
  empT = 0;
  /** Hypnotized by a Hypno-Shroom: fights for the player, walking back up the lane. */
  ally = false; allyPower = 1;
  /** Blocker interface (allies hold enemies like troops do). */
  readonly garrison = null;
  /** Boss: 1 = plated + shielded, 2 = enraged (sub-waves + attacks on your turrets). */
  bossPhase = 1; private bossSpawnT = 0; private bossAtkT = 0;
  /** Last unit that hit this enemy (veterancy XP on kill). */
  lastSrc: HitOpts['src'] = null;
  /** last troop (not tower) that hit this enemy — Overrun kill credit */
  lastUnitSrc: HitOpts['src'] = null;
  /** t107: last hit (type / source point / element) -> death-effect cause + direction. */
  lastType: DamageType = 'sharp'; lastFx = NaN; lastFy = NaN; lastElem: string | undefined; shatterT = 0;
  hitFlash = 0;
  /** t303: the last blow that came from somewhere, for the eyes only (fps/hitReact.ts): who stood where, what it hit, how hard. Guests note it too. */
  blow = { n: 0, x: 0, y: 0, zone: '', boom: false, amt: 0 }; /** the last one that was drawn */ blowSeen = 0;
  private leapT: number; leapAnim: { from: number; to: number; t: number } | null = null;
  private spawnT: number; acidT: number;
  divert = 0;
  strengthOfChildren: number;
  maxHp: number;
  /** Wave HP scaling, kept across layer downgrades. */
  readonly hpMul: number;
  /** Layers popped off this bloon so far. */
  layersPopped = 0;
  /** Old path this enemy keeps following when a shortcut opens behind it (else g.paths[lane]). */
  route: import('../systems/PathSystem').PathSystem | null = null;
  /** Bug parked at the HQ gate, mauling the base. */
  atBase = false;
  /** Which lane (Game.paths index) this enemy follows. */
  lane: number;
  pathLen = 1;
  /** Difficulty speed multiplier. */
  speedK = 1;
  /** Co-op COMBO: who slowed/glued this enemy last, and when (game time). */
  slowBy = -1; slowAt = -99;
  /** Versus: Speed Surge (+30% speed) / Smoke Screen (untargetable) timers. */
  surgeT = 0; smokeT = 0;
  /** t202 Beekeeper: seconds to the next smoke cloud. */
  fumeT = 2.5;
  /** t217 The Weaver: seconds to the next web and the next mouthful, how far it leans out of its lane (px), arm still out from a throw (s, for the models). */
  webT = 2; /** t258: metres the Hive Leviathan has walked: its feet go by it (src/game/leviathan.ts), and the way it is turning */ walked = 0; faceTo: number | null = null; webChew = 0; castT = 0; /** t244: Bramblehead's arm still up from letting a balloon go */ tossT = 0;
  /** t257: the attack it is in the middle of, for the drawings (game/acts.ts), and how many plain hits it has made. */
  act: import('../game/acts').Act | null = null; biteN = 0;
  /** t265 Mender Beetle: seconds to its next pulse, glands swelling now; and for everybody else: when one last healed it. */
  mendT = 1.2 + Math.random(); mending = false; mendedAt = -99;
  /** t269 Boulder Armadillo: the roll he is in the middle of, seconds to the next one, when he was last shot from the front and since when (game/roller.ts). */
  /** t272 Cinderwyrm: what it is doing off its lane, metres over the ground, seconds to its next attack, landings its wounds have brought, attacks made (game/dragon.ts) */ drg: import('../game/dragon').Drake | null = null; drgH = 9; /** t274: a small dragon's burst of fire */ puff: import('../game/dragon').Puff | null = null; drgT = 4; drgN = 0; drgA = 0;
  roll: import('../game/roller').Roll | null = null; /** t270: whom a Mirror Stalker hunts and what it knows (game/mirror.ts) */ mir: import('../game/mirror').Double | null = null; rollT = 2.5 + Math.random() * 2; duckAt = -99; duckFrom = -99;
  /** t289 Chupacabra: what he is in the middle of (game/chupa.ts), and seconds: to the next spring, to shying from a group again, to the next look round, of patience spent, of clawing left. */
  chu: import('../game/chupa').Chu | null = null; chuT = 1 + Math.random() * 2; shyT = 0; lookT = Math.random() * 0.2; waitT = 0; rageT = 0;
  /** t300 Changa: what it is in the middle of, seconds to the next hole (game/digger.ts). */
  dig: import('../game/digger').Dig | null = null; digT = 1 + Math.random() * 2;
  /** t265: a balloon: the layer a Mender can grow it back to (what it was, as long as nothing else came out of it), and layers grown back, which pay nothing a second time. */
  private whole: EnemyData; private grown = 0;
  markSlow(g: Game) { this.slowBy = g.curOwner; this.slowAt = g.time; }
  /** t78 Overrun: free-roaming monster that hunts survivors off-road (no lanes, no HQ). */
  hunt = false;
  /** t78 Overrun: player id controlling this monster (a turned survivor), -1 = AI. */
  turnedBy = -1; /** t237: nothing hurts it before this game time (a player who just rose) */ safeUntil = -1;
  /** t78: first-person control of a turned monster (same shape as tower / troop possession). */
  manual: import('../core/types').ManualCtl | null = null;
  possessedBy = -1;
  /** t78 Overrun per-monster AI / attack state (owned by the Overrun controller). */
  ov: { /** t244: seconds until a vine barrier or a balloon bomb is gone */ life?: number; /** t245: Bramblehead's drift, px/s */ glide?: [number, number]; /** t242: strength of an AI player's monster (1 = full) */ hiveK?: number; /** t243: the Worm King's health when it last lost a piece */ shedHp?: number; /** t240: what the last bite of a player's monster met */ bit?: 'hit' | 'kill' | 'safe' | 'far' | ''; biteCd: number; abilCd: number; dashT: number; spawnT: number; bites: number; stuckT: number; side: number; hpK?: number; /** t231: bite x (its health stays), and the share of its bounty it pays */ biteK?: number; pay?: number; reinforcement?: 'warden' | 'lancer'; windup?: number; /** t237: which power a boss is gathering */ windN?: 1 | 2; /** t258 the Leviathan went by its prey: next time under its other side */ passed?: boolean; /** t237: the Brood Sac that laid this one */ mother?: number; brute?: boolean;
    /** t210: second ability cooldown; height of a flying blimp (m, absolute) and its velocity (m/s); stride of a giant */ abil2Cd?: number; abil3Cd?: number; alt?: number; vel?: [number, number, number]; stride?: number; foot?: number; /** t211: health last step, seconds since it was last hurt, time to the next healing glow */ hpWas?: number; calm?: number; glowT?: number } = { biteCd: 0, abilCd: 0, dashT: 0, spawnT: 0, bites: 0, stuckT: 0, side: 1 };
  /** SAS 4-style near-death split state (Worm Swarm). */
  isSplitChild = false; splitDone = false; scaleMul = 1; flankSign = 0;
  /** Impact scatter pulse for Verlet 3D / 2D worm swarm visuals. */
  scatterSeq = 0; scatterPower = 0; scatterFx = NaN; scatterFy = NaN;

  constructor(public data: EnemyData, progress: number, lateral = 0, lane = 0, hpMul = 1) {
    this.hpMul = hpMul; this.whole = data;
    this.hp = this.maxHp = Math.max(1, Math.round(data.hp * hpMul));
    this.armor = data.armored ?? 0;
    this.shield = this.maxShield = Math.round((data.shield ?? 0) * hpMul);
    this.lane = lane;
    this.progress = progress;
    this.lateral = lateral || (data.swarm ? rand(-data.swarm, data.swarm) : 0);
    this.leapT = data.leap ? data.leap.every * rand(0.5, 1) : 0;
    this.spawnT = data.spawns?.every ?? 0;
    this.acidT = data.acid ? data.acid.every * 0.6 : 0;
    this.strengthOfChildren = data.children ? data.children.count * totalStrength(data.children.id) : 0;
    if (data.bossKit) { this.armor = data.bossKit.armor1; this.bossSpawnT = data.bossKit.spawnEvery * 0.5; this.bossAtkT = data.bossKit.attackEvery * 0.6; }
  }
  get blockCap() { return this.data.boss ? 8 : 2; }
  /** t235: seconds a charmed boss still fights for you */
  charmT = 0;
  /** t236: seconds left in a charmed Beekeeper's smoke: it bites at half strength */
  fogT = 0;
  get strength() { return this.hp + this.shield + this.strengthOfChildren; }
  /** EMP: strips the energy shield for good, stuns heavies. */
  emp(g: Game, stun: number) {
    if (!this.alive) return;
    if (this.maxShield > 0 && !this.shieldDown) { this.shield = 0; this.shieldDown = true; g.fx({ kind: 'ring', x: this.x, y: this.y, r: 34, color: '#7fe8ff', dur: 0.4 }); g.fx({ kind: 'text', x: this.x, y: this.y - 30, text: 'SHIELD DOWN', color: '#7fe8ff', dur: 0.8 }); }
    if (this.data.heavy || this.data.armored || this.data.shield) {
      const s = this.data.boss ? stun * 0.4 : stun; // bosses shrug most of it off
      this.stunT = Math.max(this.stunT, s); this.empT = Math.max(this.empT, stun);
    }
  }
  /** Distance left to the HQ: comparable across lanes of different lengths (First/Last targeting). */
  get remaining() { return this.pathLen - this.progress; }
  /** MAC Blast knockback. */
  /** t106 knockback resistance (0..KNOCK.resMax): each shove adds some, it fades over time -> no stun-lock. */
  kbRes = 0;
  /** t176 bullet pushback velocity (map px/s, world axes) for free-roaming Overrun monsters; decays with damping. */
  pushX = 0; pushY = 0; pushRes = 0;
  /** t293: what it has lost (bits, game/limbs.ts), the host's word on every screen; what is left of each limb (arm left, arm right, legs left, legs right; -1 = untouched);
   *  a boss whose legs are done for (they stay on: it limps); seconds since a limb of it was hurt. */
  gone = 0; limbs = [-1, -1, -1, -1]; lame = false; limbT = 0;
  /** t177: it can't walk any more: both sides gone (it crawls), or a boss that limps. */
  get legsBroken() { return this.lame || crawling(this.gone); }
  /** t177: last weakspot event for the first-person feedback (seq bumps on every weakspot hit). arm / legs = hurt there, armoff / break = something came off. */
  wsSeq = 0; wsKind: '' | 'head' | 'crit' | 'legs' | 'break' | 'arm' | 'armoff' = ''; wsDmg = 0;
  /** t212: where the last hit landed ('' = the body): a finish on the weak spot is worth a medal */
  wsLast: Enemy['wsKind'] = '';
  /** t177: hurt legs slow it down, and it crawls without them (bosses shrug off more, a monster somebody plays too). */
  get crippleK() {
    if (this.lame) return HURT.boss; const me = this.turnedBy >= 0; if (!(this.gone & LEGS)) { if (!(this.limbs[2] >= 0 || this.limbs[3] >= 0) || this.data.boss) return 1; const m = this.limbMax(2) * 0.5; return (this.limbs[2] >= 0 && this.limbs[2] < m) || (this.limbs[3] >= 0 && this.limbs[3] < m) ? HURT.worn : 1; }
    return crawling(this.gone) ? (me ? HURT.crawlMe : HURT.crawl) : me ? HURT.sideMe : HURT.side;
  }
  /** t293: what its blows are worth with the arms it has left. */
  get armK() { return this.gone & ARMS ? armK(this.gone, !!this.data.boss) : 1; }
  /** What one limb takes before it comes off. */
  limbMax(i: number) { const d = this.data; return this.maxHp * (i < 2 ? (d.boss ? HURT.armBoss : d.heavy ? HURT.armHeavy : HURT.arm) : (d.boss ? WEAK.legBoss : d.heavy ? WEAK.legHeavy : WEAK.leg) / 2); }
  /** t293 (host): limb `i` takes `n`. 'hurt', 'off', or '' when it has none to lose there. */
  hurtLimb(i: number, n: number): '' | 'hurt' | 'off' {
    const d = this.data, B = BODY[d.id]; if (!B || n <= 0 || (i > 1 && !legged(d.id))) return ''; if (i > 1 && B.limps) { if (this.lame) return ''; } else if (this.gone & LIMB_BIT[i]) return '';
    const plate = this.armor > 0 && this.empT <= 0 ? 1 - this.armor * HURT.plate : 1, was = this.limbs[i] < 0 ? this.limbMax(i) : this.limbs[i], left = (this.limbs[i] = Math.max(0, was - n * plate)); this.limbT = 0; if (left > 0) return 'hurt';
    if (i > 1 && B.limps) { const o = i === 2 ? 3 : 2; if (this.limbs[o] !== 0) return 'hurt'; this.lame = true; return 'off'; } this.gone |= LIMB_BIT[i]; if (this.leapAnim && crawling(this.gone)) this.leapT = 1; return 'off';
  }
  /** t293: what it lost grows back: all of it, or the next one (arms first). True = something did. */
  regrow1(all = false): boolean {
    if (!this.gone && !this.lame) { if (all) this.limbs.fill(-1); return false; } if (all) { this.gone = 0; this.lame = false; this.limbs.fill(-1); return true; }
    if (this.lame) { this.lame = false; this.limbs[2] = this.limbs[3] = -1; return true; } for (let i = 0; i < 4; i++) if (this.gone & LIMB_BIT[i]) { this.gone &= ~LIMB_BIT[i]; this.limbs[i] = -1; return true; } return false;
  }
  /** t176: a player bullet shoves a hunting monster away from the shooter along the shot's horizontal direction. */
  private bulletPush(g: Game, from: Vec | undefined, hit: HitOpts) {
    if (this.data.nest || this.data.mirror || isLevi(this)) return; // t251: it is part of the ground; t258: 35 m tall
    let dx = from ? this.x - from.x : Math.cos(this.ang), dy = from ? this.y - from.y : Math.sin(this.ang);
    let L = Math.hypot(dx, dy);
    if (L < 1) { dx = Math.cos(this.ang); dy = Math.sin(this.ang); L = 1; }
    const src = hit.src as { data?: { id?: string; vehicle?: boolean } } | null | undefined;
    const id = src?.data?.id ?? '';
    // impulse in metres/second by weapon class
    const mps = id === 'scorpion' ? 9 : id === 'sniper_monkey' ? 6.5 : id === 'spartan' ? 4.5 : id === 'warthog' ? 2.6 : 3.2;
    const heavy = this.data.boss ? 0.35 : this.data.heavy ? 0.6 : 1;
    const mpp = g.map.mpp ?? 0.05;
    // t248: a monster another person is playing is shoved much less, and no hail of bullets outpaces its walk
    const foe = this.turnedBy >= 0 ? g.overrun?.player?.(this.turnedBy) : null, pvp = !!foe && !foe.bot;
    const v = (mps / mpp) * (pvp ? PVP_PUSH.k : 1) * heavy * (1 - this.pushRes) * (hit.crit ? 1.2 : 1);
    this.pushRes = Math.min(0.7, this.pushRes + 0.12);
    const cap = pvp ? Math.max(PVP_PUSH.capMps / mpp, Math.hypot(this.pushX, this.pushY)) : 11 / mpp, nx = this.pushX + (dx / L) * v, ny = this.pushY + (dy / L) * v, n = Math.hypot(nx, ny);
    if (n > cap) { this.pushX = nx * cap / n; this.pushY = ny * cap / n; } else { this.pushX = nx; this.pushY = ny; }
    this.hitFlash = Math.max(this.hitFlash, 0.12);
  }
  /** t106: impact shove back ALONG THE PATH (path distance; never leaves the road). Bosses resist. */
  shove(g: Game, px: number) {
    if (!this.alive || this.ally || this.hunt || this.leapAnim || this.data.air) return 0;
    const d = px * (this.data.boss ? KNOCK.bossK : 1) * (1 - this.kbRes) * (this.data.size > 60 ? 0.6 : 1);
    this.kbRes = Math.min(KNOCK.resMax, this.kbRes + KNOCK.resAdd);
    if (d < 0.5) return 0;
    this.progress = Math.max(0, this.progress - d); this.atBase = false; this.blockedBy = null;
    g.stats.knockbacks++;
    return d;
  }
  knockback(d: number) { if (!this.alive) return; this.progress = Math.max(0, this.progress - d); this.atBase = false; this.blockedBy = null; this.leapAnim = null; }

  update(g: Game, dt: number) {
    const d = this.data;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    if (this.markT > 0) this.markT -= dt;
    if (this.shatterT > 0) this.shatterT -= dt; if (this.castT > 0) this.castT -= dt; if (this.tossT > 0) this.tossT -= dt; if (this.fogT > 0) this.fogT -= dt;
    if (this.turnedBy >= 0 && !g.isClient && (this.limbT += dt) > HURT.back && (this.limbT = 0, this.gone || this.lame || this.limbs.some((n) => n >= 0))) this.regrow1(true); // t293: somebody plays it
    if (this.slowT > 0) { this.slowT -= dt; if (this.slowT <= 0) this.slowAmt = 0; }
    if (!g.isClient) { elemTick(g, this, dt); if (!this.alive) return; }
    if (this.acidDotT > 0 && !g.isClient) {
      this.acidDotT -= dt; this.acidAcc += dt;
      if (this.acidDotT <= 0) { this.acidDps = 0; this.acidAcc = 0; this.acidHit = undefined; }
      else if (this.acidAcc >= 0.5) {
        this.acidAcc -= 0.5;
        const tick = this.acidDps * 0.5, hit: HitOpts = { ...this.acidHit, acidDot: undefined, ap: true, crit: false };
        g.fx({ kind: 'dust', x: this.x + (Math.random() - 0.5) * d.size * 0.4, y: this.y - d.size * 0.3, r: 9 + Math.min(14, this.acidDps * 0.4), color: '#8fe03a', dur: 0.4 });
        // t188 AOE: the corrosion splashes onto bugs around it (half the tick) and infects clean ones
        if (this.acidAoe > 0) {
          let n = 0;
          for (const o of g.enemies) {
            if (o === this || !o.alive || o.ally || o.data.air || dist2(o, this) > (this.acidAoe + o.data.radius) ** 2) continue;
            o.takeDamage(g, tick * 0.5, 'magic', undefined, { ...hit, acidDot: o.acidDotT > 0 ? undefined : { dps: this.acidBase * 0.6, dur: Math.min(3, this.acidDotT + 1), grow: this.acidGrow, aoe: this.acidAoe } });
            if (++n >= 6) break;
          }
        }
        this.takeDamage(g, tick, 'magic', undefined, hit);
        if (!this.alive) return;
        this.acidDps = Math.min(this.acidBase * 12, this.acidDps * this.acidGrow); // exponential ramp while it burns
      }
    }
    if (this.maxShield > 0 && !this.shieldDown && this.shield < this.maxShield) { this.shieldIdle += dt; if (this.shieldIdle > 4) this.shield = Math.min(this.maxShield, this.shield + 10 * dt); }
    const path = this.route ?? g.paths[this.lane] ?? g.path; this.pathLen = path.length;
    if (this.empT > 0) this.empT -= dt;
    if (this.surgeT > 0) this.surgeT -= dt;
    if (this.kbRes > 0) this.kbRes = Math.max(0, this.kbRes - KNOCK.resDecay * dt);
    if (this.smokeT > 0) { this.smokeT -= dt; this.targetable = this.smokeT <= 0; }
    if (d.mirror) this.stunT = 0; // t270: nothing holds it but being looked at
    if (this.stunT > 0) { this.stunT -= dt; return; }
    if (d.smoker && !this.ally && this.turnedBy < 0 && (this.fumeT -= dt) <= 0) { // t202: also runs on co-op clients, so everyone sees the cloud
      const s = d.smoker; this.fumeT = s.every; g.smokeCloud(this.x, this.y, this.hunt ? g.overrun?.px?.(SMOKE.wildR) ?? s.radius : s.radius, s.cloud, s.last, s.slow, false, this);
    }
    if (d.mender && !this.ally) g.menders.tick(this, dt); // t265
    if (d.ship) { g.rifts.fly(this, dt); return; } // t246
    if (d.vine && !this.hunt) { g.vines.tend(this, dt); return; } // t244
    if (this.hunt) { g.overrun?.stepMonster(g, this, dt); return; }
    if (d.roller && g.rollers.lane(this, dt)) return; // t269
    if (d.prowler && g.chupas.lane(this, dt)) return; // t289
    if (d.digger && g.diggers.lane(this, dt)) return; // t300
    if (d.id === 'bramble') g.vines.think(this, dt);
    if (d.bossKit && !g.isClient) this.updateBoss(g, dt);
    if (d.drake && g.drakes.lane(this, dt)) return; // t272
    if (d.wyrm) g.drakes.wyrm(this, dt); // t274
    const eating = !!d.webber && g.webs.think(this, dt); if (d.webber && !eating) this.webChew = Math.max(0, this.webChew - dt);
    const speedMul = (this.route && !this.ally ? g.vines.pace(this) : 1) * (1 - this.slowAmt) * (this.surgeT > 0 ? 1.3 : 1) * this.crippleK * (d.roller ? g.rollers.pace(this) : 1) * (this.puff ? 0.45 : 1);

    // --- blocking by troops (ground only; Bile Titans stomp through)
    if (!d.flying && !this.leapAnim) {
      if (this.blockedBy && (!this.blockedBy.alive || this.blockedBy.garrison || dist(this.blockedBy, this) > 46)) this.blockedBy = null;
      if (!this.blockedBy && !(d.boss && d.family === 'bug')) this.blockedBy = g.findBlocker(this);
    }

    // --- special behaviours
    if (d.leap && !this.leapAnim && !this.legsBroken) { // (t293: nobody leaps without legs)
      this.leapT -= dt;
      if (this.leapT <= 0) {
        this.leapT = d.leap.every;
        this.leapAnim = { from: this.progress, to: this.progress + d.leap.distance, t: 0 };
        this.blockedBy = null;
      }
    }
    if (d.spawns && !g.isClient) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) {
        this.spawnT = d.spawns.every;
        for (let i = 0; i < d.spawns.count; i++) g.spawnEnemy(d.spawns.id, Math.max(0, this.progress - 10 - i * 8), 0, this.lane);
        g.fx({ kind: 'ring', x: this.x, y: this.y, r: 30, color: '#e8c35a', dur: 0.4 });
      }
    }
    if (d.acid && !g.isClient) {
      this.acidT -= dt;
      if (this.acidT <= 0) {
        const tgt = g.nearestFriendly(this, d.acid.range);
        if (tgt) { this.acidT = d.acid.every; g.lobAcid(this, tgt, d.acid.damage); } else this.acidT = 0.5;
      }
    }

    // --- movement
    if (this.leapAnim) {
      const L = this.leapAnim;
      L.t += dt / 0.45;
      this.progress = L.from + (L.to - L.from) * Math.min(1, L.t);
      if (L.t >= 1) this.leapAnim = null;
    } else if (this.blockedBy) {
      // melee the blocker
      const b = this.blockedBy, n = (d.meleeDps ?? 0) * this.armK * (this.fogT > 0 ? FOG.bite : 1) * dt; if (b.bitten) b.bitten(g, n, this); else b.takeDamage(g, n);
    } else if (this.atBase) {
      // bugs that reach the gate maul the HQ until killed
      g.damageHQ((d.meleeDps ?? 0) * this.armK * 0.25 * dt, this);
      if (Math.random() < dt * 1.5) g.fx({ kind: 'text', x: this.x, y: this.y - 20, text: '⚔', color: '#ff8a7a', dur: 0.3 });
    } else if (!eating) {
      this.progress += d.speed * this.speedK * speedMul * dt;
      if (d.boss && d.family === 'bug' && d.meleeDps && !isLevi(this)) g.stompUnits(this, d.meleeDps * dt);
    }
    // swarm free-roam: scavengers veer toward nearby troops, then rejoin the path
    if (d.swarm && d.swarm > 10 && !this.blockedBy) {
      const u = g.nearestTroop(this, 80);
      if (u) {
        const p = path.at(this.progress), nx = -Math.sin(p.ang), ny = Math.cos(p.ang);
        const side = (u.x - p.x) * nx + (u.y - p.y) * ny;
        this.divert += Math.sign(side) * 60 * dt;
        this.divert = Math.max(-36, Math.min(36, this.divert));
      } else this.divert *= 1 - Math.min(1, dt * 1.5);
    }
    this.phase += dt * 6;
    const p = path.at(this.progress);
    const wob = d.swarm ? Math.sin(this.phase) * Math.min(4, d.swarm * 0.25) : 0;
    const off = this.lateral + wob + this.divert;
    this.x = p.x - Math.sin(p.ang) * off;
    this.y = p.y + Math.cos(p.ang) * off;
    if (this.leapAnim) this.y -= Math.sin(Math.min(1, this.leapAnim.t) * Math.PI) * 30;
    if (isLevi(this)) { this.ang = this.faceTo == null ? p.ang : turnTo(this.ang, p.ang, LEVI.turn * d.speed * this.speedK * speedMul * (g.map.mpp ?? 0.05) * dt); this.faceTo = p.ang; } else this.ang = p.ang;
    if (this.progress >= path.length - (d.family === 'bug' && d.meleeDps ? 6 + (this.uid % 5) * 8 : 0)) {
      if (d.family === 'bug' && d.meleeDps) { this.atBase = true; this.progress = Math.min(this.progress, path.length - 6); }
      else if (g.isClient) this.progress = path.length; // the host decides leaks; the mirror just waits
      else { this.alive = false; g.leak(this, totalLeak(d.id)); }
    }
  }

  /** Apply damage; returns damage actually dealt. `from` is used for Charger front armor. */
  takeDamage(g: Game, amount: number, type: DamageType = 'melee', from?: Vec, hit?: HitOpts): number {
    if (!this.alive || amount <= 0 || (g.time < this.safeUntil && !g.isClient)) return 0;
    const d = this.data; if (d.mirror && !g.mirrors.solid(this)) return 0; // t270: it is only there while its player looks at it
    if (from) { const b = this.blow; b.amt = b.n === this.blowSeen ? amount : b.amt + amount; b.n++; b.x = from.x; b.y = from.y; b.boom = type === 'explosive'; b.zone = hit?.zone && hit.zoneUid === this.uid ? hit.zone : ''; } // t303
    if (d.roller && !this.ally && !hit?.acidDot) g.rollers.shot(this, from); // t269
    if (this.dig) { if (g.isClient) { if (buried(this) && type !== 'explosive') return 0; } else { const k = g.diggers.guard(this, type, from); if (k == null) return 0; amount *= k; } } // t300
    if (g.isClient) { // mirror: visuals only, the host's snapshot owns HP / pops
      setMark(this, hit?.up); this.hitFlash = 0.08; this.wormHit(type, from); // t215: a guest sees the worms fly too
      if (!this.ally && !(d.air && !hit?.antiAir)) g.dmgNumber(this.x, this.y - d.size * 0.4, amount, hit?.crit ? '#ffe14d' : '#ffffff', hit?.crit, this.uid);
      return 0;
    }
    if (hit?.acidDot && !this.ally) { // t188: acid sticks: re-hits refresh the timer and add to the (already grown) dps; bosses take half
      const k = d.boss ? 0.5 : 1, a = hit.acidDot, base = a.dps * k;
      this.acidDps = this.acidDotT > 0 ? Math.min(Math.max(this.acidBase, base) * 12, this.acidDps + base * 0.25) : base;
      this.acidBase = Math.max(this.acidDotT > 0 ? this.acidBase : 0, base); this.acidGrow = a.grow ?? 1.25; this.acidAoe = a.aoe ?? 0;
      this.acidDotT = Math.max(this.acidDotT, a.dur); this.acidHit = hit;
    }
    if (this.ally) { // hypnotized: hurt by the enemies it brawls
      this.hp -= amount; this.hitFlash = 0.08;
      if (this.hp <= 0 && d.split && !this.isSplitChild && !this.splitDone) { this.splitDone = true; for (let i = 0; i < d.split.count; i++) { const c = spawnAlly(g, this, d.id, i, d.split.count, Math.round(this.maxHp * 0.3)); c.isSplitChild = c.splitDone = true; c.scaleMul = d.split.scale; } } // t236: a charmed Worm Swarm splits for you
      if (this.hp <= 0) { this.alive = false; g.fx({ kind: 'pop', x: this.x, y: this.y, r: d.size * 0.5, color: '#d86bff', dur: 0.4 }); }
      return amount;
    }
    if (d.air && !hit?.antiAir) return 0;
    // t109: Overload Routing + contracts — only tower-sourced hits (units / leaks unchanged)
    if (hit?.tower) amount *= g.towerHitMul(this);
    if (hit?.src) { this.lastSrc = hit.src; if (hit.src.addXp) this.lastUnitSrc = hit.src; }
    if (this.hunt && hit?.src) g.overrun?.onHit?.(this, hit.src, hit, from);
    // t177 weakspots, t293 limbs: the crosshair zone on the aimed mob (head / sac = crit, legs and arms = what is left of that limb)
    let ws: Enemy['wsKind'] = '', skull = false, limb = -1; const B = BODY[d.id];
    if (hit?.zone && hit.zone !== 'body' && hit.zoneUid === this.uid && !this.ally && !(this.data.air && this.data.family === 'bloon')) {
      const z = hit.zone; limb = zoneLimb(z); if (z === 'legs') limb = this.worse();
      if (z === 'head' || z.startsWith('core')) { skull = z === 'head' && !!B; if (!hit.crit) amount *= z !== 'head' || !B ? HURT.core : d.boss ? HURT.headBoss : HURT.head; hit = { ...hit, crit: true }; ws = skull ? 'head' : 'crit'; g.stats.crits++; }
      else if (B) { amount *= HURT.limb; ws = limb < 2 ? 'arm' : 'legs'; }
    } else if (B && from && !this.ally && !hit?.acidDot && this.shield <= 0) { // nobody aimed: now and then it finds a limb, and an explosion finds them all. It does no more harm than it would have
      if (type === 'explosive') { const l = amount * HURT.boomLeg * 0.5, a = amount * HURT.boomArm * 0.5; this.hurtLimb(2, l); this.hurtLimb(3, l); this.hurtLimb(0, a); this.hurtLimb(1, a); }
      else if (hit?.src) { const s = stray(type, Math.random(), Math.random()); if (s === 'head') skull = true; else if (s != null) limb = s; if (hit.crit) skull = true; }
    }
    if (limb >= 0 && this.shield <= 0) { const r = this.hurtLimb(limb, amount); if (r === 'off' && ws) ws = limb < 2 ? 'armoff' : 'break'; }
    this.wsLast = ws; if (ws) { this.wsSeq++; this.wsKind = ws; this.wsDmg = amount; }
    if (this.hunt && hit?.fp && !g.isClient) this.bulletPush(g, from, hit); // Hive Rounds: points per hit
    this.lastType = type; this.lastElem = hit?.elem; if (from) { this.lastFx = from.x; this.lastFy = from.y; } else { this.lastFx = NaN; }
    if (d.nest && type === 'explosive') amount *= NEST.boom; // t251
    amount *= elemPreHit(g, this, type, hit) * upPre(this, hit?.up);
    const raw = amount;
    // energy shield soaks everything first (arcane shieldBreak multiplies)
    if (this.shield > 0) {
      this.shieldIdle = 0;
      const sb = hit?.shieldBreak ?? 1, take = Math.min(this.shield, amount * sb);
      this.shield -= take; amount -= take / sb; this.hitFlash = 0.08;
      g.dmgNumber(this.x, this.y - d.size * 0.4, take, '#7fe8ff', false, this.uid);
      if (this.shield <= 0) { this.shieldDown = true; g.fx({ kind: 'pop', x: this.x, y: this.y, r: d.size * 0.6, color: '#7fe8ff', dur: 0.35 }); }
      if (amount <= 0.001) { elemOnHit(g, this, raw, type, hit); if (hit?.up && this.alive) upPost(g, this, raw, hit); return take; }
    }
    if (this.armor > 0 && this.empT <= 0 && this.el.steamT <= 0) {
      if (hit?.shred) this.armor = Math.max(0, this.armor - hit.shred * (d.bossKit ? 0.25 : 1));
      const pierces = hit?.ap || type === 'explosive';
      if (pierces && d.bossKit && this.bossPhase === 1) amount *= 1 - this.armor * 0.5; // boss plating resists even AP
      else if (!pierces) { amount *= 1 - this.armor * (skull && ws ? HURT.plate : 1); if (Math.random() < 0.06) g.fx({ kind: 'text', x: this.x, y: this.y - 28, text: 'PLATED', color: '#c9d1dc', dur: 0.5 }); }
    }
    if (d.lead && type === 'sharp' && !hit?.up?.hot) { g.fx({ kind: 'text', x: this.x, y: this.y - 16, text: 'clink', color: '#c9d1dc', dur: 0.5 }); return 0; }
    if (d.frontArmor && from && type !== 'explosive' && this.empT <= 0) {
      const fx = from.x - this.x, fy = from.y - this.y, L = Math.hypot(fx, fy) || 1;
      const dot = (fx / L) * Math.cos(this.ang) + (fy / L) * Math.sin(this.ang);
      if (dot > 0.35) { amount *= skull ? HURT.plate : 0.25; if (Math.random() < 0.15) g.fx({ kind: 'text', x: this.x, y: this.y - 24, text: 'armored!', color: '#ffb35a', dur: 0.5 }); }
    }
    if (d.drake) amount *= g.drakes.guard(this); // t272
    if (d.prowler && !this.ally) amount *= g.chupas.guard(this, amount); // t289
    if (d.roller) { const k = g.rollers.guard(this, type, from, hit); amount *= k; if (k < 0.5 && Math.random() < 0.15) g.fx({ kind: 'text', x: this.x, y: this.y - 24, text: 'armored!', color: '#ffb35a', dur: 0.5 }); } // t269
    this.hitFlash = 0.08;
    this.wormHit(type, from);
    const dealt = Math.min(this.hp, amount); hit?.src?.leech?.(g, dealt, type); // t231 life steal
    g.dmgNumber(this.x, this.y - d.size * 0.4, amount, hit?.crit ? '#ffe14d' : '#ffffff', hit?.crit, this.uid);
    const nextHp = this.hp - amount;
    // SAS 4-style near-death split: triggers at <= hpFrac even on a lethal overkill hit
    if (d.split && !this.isSplitChild && !this.splitDone && nextHp <= this.maxHp * d.split.hpFrac) {
      this.hp = Math.max(1, nextHp);
      this.splitSwarm(g, Math.max(0, nextHp), from);
      return dealt;
    }
    this.hp = nextHp;
    if (this.hp <= 0) { if (skull && type !== 'explosive') this.gone |= beheaded(d.id); this.popLayers(g, -this.hp); } // t293: a headshot
    elemOnHit(g, this, raw, type, hit);
    if (hit?.kb && this.alive) this.shove(g, hit.kb);
    if (hit?.up && this.alive) upPost(g, this, raw, hit);
    return dealt;
  }
  /** The side of its legs that is worse off and still there. */
  private worse() { const a = this.gone & LIMB_BIT[2] ? 9 : this.limbs[2] < 0 ? 1 : this.limbs[2] / this.limbMax(2), b = this.gone & LIMB_BIT[3] ? 9 : this.limbs[3] < 0 ? 1 : this.limbs[3] / this.limbMax(3); return a <= b ? 2 : 3; }
  /** Upgrade paths: a finishing blow. A balloon loses the layer it is on, like any other pop. */
  finish(g: Game) { if (!this.alive || g.isClient) return; this.shield = 0; this.hp = 0; g.fx({ kind: 'pop', x: this.x, y: this.y, r: this.data.size * 0.4, color: '#ffffff', dur: 0.25 }); this.popLayers(g, 0); }

  /** Tell the Worm Swarm drawings (3D and 2D) where and how hard it was just hit. */
  private wormHit(type: DamageType, from?: Vec) {
    if (this.data.id !== 'worm_swarm') return;
    this.scatterSeq++; this.scatterPower = type === 'explosive' ? 1.85 : 0.72;
    this.scatterFx = from ? from.x : NaN; this.scatterFy = from ? from.y : NaN;
  }
  /** The bloon this layer downgrades into (null for red bloons and bugs). */
  private get childLayer(): EnemyData | null {
    const c = this.data.family === 'bloon' ? this.data.children : undefined;
    return c ? ENEMIES[c.id] : null;
  }
  /** Become another enemy type in place (keeps uid, lane, progress, slow/stun). */
  setType(next: EnemyData) {
    this.data = next;
    this.maxHp = this.hp = Math.max(1, Math.round(next.hp * this.hpMul));
    this.armor = next.armored ?? 0;
    this.strengthOfChildren = next.children ? next.children.count * totalStrength(next.children.id) : 0;
  }
  /** t265: a layer it lost can grow back. */
  get canRegrow() { return this.data !== this.whole && this.data.family === 'bloon' && !this.data.vine; }
  /** t265: one layer back, whole (a Mender Beetle's pulse). */
  regrow(g: Game) {
    let d: EnemyData = this.whole; for (let i = 0; i < 8 && d.children && d.children.id !== this.data.id; i++) d = ENEMIES[d.children.id];
    if (!d.children || d === this.data) return; this.setType(d); this.grown++; if (this.hunt) g.overrun?.balloons?.dress(this);
  }
  /**
   * Layer pop loop (fixes for the pasted model): reward is paid once PER LAYER
   * popped (not per hit), overflow carries into the next layer, and the chain
   * always terminates (pink -> yellow -> green -> blue -> red -> gone).
   */
  private popLayers(g: Game, overflow: number) {
    let over = overflow;
    for (let guard = 0; guard < 16; guard++) {
      const child = this.hunt && (this.data.boss || this.manual) ? null : this.childLayer; // t211: in survival a blimp (yours too) goes down in one piece
      if (!child) { this.die(g, over); return; }
      const d = this.data, count = d.children!.count, again = this.grown > 0; // t265: a layer a Mender grew back pays nothing
      this.reward(g, d, again); if (again) this.grown--;
      this.emitDeath(g, true);
      this.layersPopped++;
      if (this.hunt) { // t230: survival keeps its own health and points per layer
        if (!again) g.overrun?.layerPopped?.(this, d); if (count > 1) this.whole = child; this.setType(child); g.overrun?.balloons?.popped(this, count);
        this.hitFlash = 0.12; this.hp -= over; if (this.hp > 0) return; over = -this.hp; continue;
      }
      // extra siblings (lead / ceramic / MOAB hold more than one bloon)
      for (let i = 1; i < count; i++) {
        const e = g.spawnEnemy(child.id, Math.max(0, this.progress - i * 10), this.lateral + (i - (count - 1) / 2) * 10, this.lane, this.hpMul);
        e.route = this.route;
      }
      if (count > 1) this.whole = child; this.setType(child);
      this.hitFlash = 0.12;
      this.hp -= over;
      if (this.hp > 0) return;
      over = -this.hp;
    }
    this.die(g, 0);
  }
  /** Split a near-death parent swarm into smaller, faster sub-swarms carrying the remaining low HP. */
  private splitSwarm(g: Game, remHp: number, from?: Vec) {
    const d = this.data, sp = d.split!;
    this.splitDone = true;
    const count = sp.count;
    const minEach = Math.round(sp.minHp * (this.hunt ? 1.6 : 1));
    const pool = Math.max(minEach * count, Math.min(this.maxHp * sp.hpFrac, Math.max(remHp, this.maxHp * 0.2)));
    const childHp = Math.max(minEach, Math.round(pool / count));
    const childMaxHp = Math.max(childHp, Math.round(this.maxHp * 0.45));
    const perp = this.ang + Math.PI / 2;
    const flankDir = Math.random() < 0.5 ? 1 : -1;

    for (let i = 0; i < count; i++) {
      const side = i === 0 ? -1 : 1;
      const progOff = this.hunt ? 0 : (i === 0 ? 6 : -10);
      const latOff = this.hunt ? 0 : this.lateral + side * 15;
      const child = g.spawnEnemy(d.id, Math.max(0, this.progress + progOff), latOff, this.lane, this.hpMul);
      child.route = this.route;
      child.isSplitChild = true;
      child.splitDone = true;
      child.scaleMul = sp.scale;
      child.speedK = this.speedK * sp.speedMul;
      child.maxHp = childMaxHp;
      child.hp = childHp;
      child.hunt = this.hunt;
      child.ov.hpK = this.ov.hpK; child.ov.biteK = this.ov.biteK; child.ov.pay = this.ov.pay; child.ov.mother = this.ov.mother;
      child.ov.side = side;
      child.flankSign = i === 0 ? 0 : flankDir;
      child.lastSrc = this.lastSrc;
      child.lastUnitSrc = this.lastUnitSrc;
      child.scatterSeq = 1;
      child.scatterPower = 2.2;
      child.scatterFx = from ? from.x : this.x;
      child.scatterFy = from ? from.y : this.y;
      if (this.hunt) {
        const off = 22 * side;
        const nx = this.x + Math.cos(perp) * off, ny = this.y + Math.sin(perp) * off;
        if (g.walkable(nx, ny, this.x, this.y, true)) { child.x = nx; child.y = ny; }
        else { child.x = this.x; child.y = this.y; }
        child.ang = this.ang;
        g.overrun?.registerSplitChild?.(child, this);
      } else {
        const path = child.route ?? g.paths[child.lane] ?? g.path;
        const p = path.at(child.progress);
        child.x = p.x - Math.sin(p.ang) * child.lateral;
        child.y = p.y + Math.cos(p.ang) * child.lateral;
        child.ang = p.ang;
      }
    }
    this.alive = false;
    if (!g.sfx3d('splat', this.x, this.y, 1.0)) g.sfx('splat');
    g.fx({ kind: 'splat', x: this.x, y: this.y, r: d.size * 0.72, color: '#a8141c', dur: 0.45 });
    g.fx({ kind: 'text', x: this.x, y: this.y - 26, text: 'SPLIT!', color: '#ff4d5a', dur: 0.65 });
  }

  /** Bounty / kill / XP / scrap / pop fx for one popped layer. */
  private reward(g: Game, d: EnemyData, again = false) {
    if (!again) g.res.add(d.bounty * (this.isSplitChild ? 0.55 : 1) * g.bountyMul * (1 + (this.lastSrc?.bounty ?? 0)));
    if (!again) g.stats.kills++;
    if (d.bossKit) { g.stats.bossKills++; g.toast(`💀 ${d.name} destroyed!`, '#ffd84a'); g.shake(18); g.fx({ kind: 'boom', x: this.x, y: this.y, r: d.size * 0.7, dur: 0.9 }); g.voice('Target down! Outstanding!'); }
    g.stats.layers = (g.stats.layers ?? 0) + 1;
    if (!again) this.lastSrc?.addXp?.(d.boss ? 10 : d.heavy ? 3 : 1);
    if (this.lastSrc && !again) this.lastSrc.pops = (this.lastSrc.pops ?? 0) + 1;
    if (d.scrap && !again) g.spawnPickup(this.x + rand(-8, 8), this.y + rand(-8, 8), d.scrap, 'scrap');
    // 2026-11-24: in first person the pop / splat plays from where the enemy died
    const dc = d.bossKit || d.boss ? 'boss' : this.deathCause();
    const n3 = dc === 'boss' ? 'explosion' : dc === 'shock' ? 'zap' : d.family === 'bloon' ? 'pop' : 'splat';
    const own = d.mirror ? 'm_break' as const : dc === 'normal' ? deathVoice(d) : null; if (own) g.noise(own, this.x, this.y, { lift: d.air ? 6 : 0.9, rate: pitchOf(d) });
    else if (!g.sfx3d(n3, this.x, this.y, d.boss ? 3 : d.air ? 6 : 0.9)) g.sfx2dDeath(dc);
    if (d.boss) g.noise(roarVoice(d.id), this.x, this.y, { lift: 3, rate: 0.82, k: 0.9 });
    g.fx({ kind: d.family === 'bloon' ? 'pop' : 'splat', x: this.x, y: this.y, r: d.size * 0.5, color: d.color, dur: d.boss ? 0.7 : 0.3, ...(d.family === 'bloon' ? { balloon: d.id } : {}) });
    if (d.dropChance && Math.random() < d.dropChance) g.spawnPickup(this.x, this.y, d.boss ? 60 : 10 + Math.round(d.bounty));
  }

  private die(g: Game, overflow: number) {
    const d = this.data;
    this.alive = false;
    this.reward(g, d);
    if (d.ship) g.rifts.downed(this); // t246: before the wreck takes over its flight
    this.emitDeath(g, false);
    if (d.children && !this.hunt) { // (a survival monster has no lane for them) bugs (Bile Titan) burst into separate children
      const child = ENEMIES[d.children.id];
      for (let i = 0; i < d.children.count; i++) {
        const e = g.spawnEnemy(child.id, Math.max(0, this.progress - i * 10), d.family === 'bloon' ? (i - (d.children.count - 1) / 2) * 10 : 0, this.lane, this.maxHp / Math.max(1, d.hp));
        e.route = this.route;
        if (i === 0 && overflow > 0 && d.family === 'bloon') e.takeDamage(g, overflow, 'magic');
      }
    }
  }

  /** t107: cause of death from the last hit + element state (SHATTER > explosion > fire > shock > plain). */
  deathCause(): DeathCause {
    const s = this.el, t = this.lastType;
    if (this.data.mirror || this.shatterT > 0 || s.frozenT > 0 || t === 'cold' || this.lastElem === 'chill') return 'ice';
    if (t === 'explosive') return 'boom';
    if (t === 'fire' || s.burn > 0 || this.lastElem === 'burn') return 'burn';
    if (this.lastElem === 'shock' || s.shock > 0 || (t === 'energy' && s.wet > 0)) return 'shock';
    return 'normal';
  }
  private emitDeath(g: Game, layer: boolean) {
    let dx = this.x - this.lastFx, dy = this.y - this.lastFy, L = Math.hypot(dx, dy);
    if (!(L > 0.5)) { dx = -Math.cos(this.ang); dy = -Math.sin(this.ang); L = 1; } // no source: knocked back against its walk
    g.emitDeath({ uid: this.uid, id: this.data.id, x: this.x, y: this.y, dx: dx / L, dy: dy / L, ang: this.ang, cause: this.deathCause(), boss: !!this.data.boss, layer, ...(this.ov.alt != null ? { alt: this.ov.alt } : {}), time: g.time, shatter: this.shatterT > 0 || !!this.data.mirror, ...(this.gone && !layer ? { gone: this.gone } : {}), ...(this.ov.reinforcement ? { reinforcement: this.ov.reinforcement } : {}) });
  }

  // ---------------------------------------------------------------- boss phases
  private updateBoss(g: Game, dt: number) {
    const k = this.data.bossKit; if (!k || !this.alive) return; // t105: data can change mid-update (layer pop from a burn tick)
    if (this.bossPhase === 1 && this.hp <= this.maxHp * 0.5) {
      this.bossPhase = 2;
      this.armor = Math.min(this.armor, k.armor2);
      this.shield = 0; this.shieldDown = true;
      g.bossPhaseChange(this);
    }
    if (this.bossPhase === 2 && k.frenzy && this.hp <= this.maxHp * 0.2) { this.bossPhase = 3; g.bossPhaseChange(this); }
    if (this.bossPhase < 2 || this.data.drake) return; // (t272: the dragon has attacks of its own)
    const fz = this.bossPhase === 3 ? 0.5 : 1;
    this.bossSpawnT -= dt; this.bossAtkT -= dt;
    if (this.bossSpawnT <= 0) {
      this.bossSpawnT = k.spawnEvery * fz;
      for (let i = 0; i < k.spawnCount / fz; i++) { const e = g.spawnEnemy(k.spawn, Math.max(0, this.progress - 14 - i * 12), (i - (k.spawnCount / fz - 1) / 2) * 14, this.lane, this.hpMul); e.route = this.route; }
      g.fx({ kind: 'ring', x: this.x, y: this.y, r: 70, color: '#ff6b6b', dur: 0.5 });
    }
    if (this.bossAtkT <= 0) this.bossAtkT = g.bossAttack(this) ? k.attackEvery * fz : 0.6;
  }

  // ---------------------------------------------------------------- t104 predictive aiming
  /** Where this enemy will be in `t` seconds if it keeps walking its lane at its current (slowed/surged) speed.
   *  Stunned time, blocked/at-gate/leaping/hunting/ally enemies stay put. Lateral offset is kept; swarm wobble ignored. */
  predict(g: Game, t: number): Vec {
    if (this.data.ship && this.alive && t > 0) return g.rifts.ahead(this, t);
    if (!this.alive || t <= 0 || this.ally || this.hunt || this.blockedBy || this.atBase || this.leapAnim) return { x: this.x, y: this.y };
    const mv = Math.max(0, t - Math.max(0, this.stunT));
    if (mv <= 0) return { x: this.x, y: this.y };
    const slowFor = this.slowT > 0 ? Math.min(mv, this.slowT) : 0, surgeFor = this.surgeT > 0 ? Math.min(mv, this.surgeT) : 0;
    const base = this.data.speed * this.speedK * this.crippleK;
    // integrate piecewise: slow and surge expire on their own timers
    const dist = base * (mv - slowFor * this.slowAmt + surgeFor * 0.3 * (1 - this.slowAmt));
    const path = this.route ?? g.paths[this.lane] ?? g.path;
    const p = path.at(Math.min(path.length, this.progress + Math.max(0, dist)));
    const off = this.lateral + this.divert;
    return { x: p.x - Math.sin(p.ang) * off, y: p.y + Math.cos(p.ang) * off };
  }
  // ---------------------------------------------------------------- hypnotized ally
  /** Walks BACKWARD along its lane, stopping to brawl the nearest enemy. */
  updateAlly(g: Game, dt: number) {
    const d = this.data;
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    const path = this.route ?? g.paths[this.lane] ?? g.path; this.pathLen = path.length;
    if (this.charmT > 0 && (this.charmT -= dt) <= 0) { this.alive = false; g.fx({ kind: 'boom', x: this.x, y: this.y, r: d.size * 0.5, dur: 0.6 }); g.fx({ kind: 'ring', x: this.x, y: this.y, r: d.radius * 2.5, color: '#d86bff', dur: 0.7 }); return; }
    if (d.mender && this.stunT <= 0) g.menders.tick(this, dt); // t265
    if (g.isClient && this.hunt) { g.overrun?.stepMonster(g, this, dt); return; } // t236: a guest's copy glides to where the host has it
    if (this.stunT > 0) this.stunT -= dt;
    charmPowers(g, this, dt);
    let foe: Enemy | null = null, bd = Infinity; const flies = d.air || d.flying || this.ov.alt != null, all: Enemy[] = [];
    for (const e of g.enemies) {
      if (!e.alive || (!flies && (e.data.air || e.data.flying))) continue;
      const d2 = (e.x - this.x) ** 2 + (e.y - this.y) ** 2, reach = d.radius + e.data.radius + 16;
      if (d2 < reach * reach) { if (d.boss) all.push(e); if (d2 < bd) { bd = d2; foe = e; } }
    }
    if (foe) {
      const dps = Math.max(d.meleeDps ?? 0, 6, Math.sqrt(this.maxHp) * 1.6) * this.allyPower;
      foe.takeDamage(g, dps * dt, 'magic', this, { ap: true });
      for (const e of all) if (e !== foe) e.takeDamage(g, dps * 0.6 * dt, 'magic', this, { ap: true }); // t235: a boss on your side crushes everything around it
      // bloon foes don't block, so they "bump" the ally instead
      if (foe.blockedBy !== this) this.takeDamage(g, Math.max(foe.data.meleeDps ?? 0, 2 + foe.maxHp * 0.06) * dt * 0.6);
      if (Math.random() < dt * 3) g.fx({ kind: 'text', x: (this.x + foe.x) / 2, y: (this.y + foe.y) / 2 - 16, text: '💥', color: '#d86bff', dur: 0.3 });
    } else if (!this.hunt) {
      this.progress -= d.speed * 0.75 * charmDash(this) * dt;
      if (this.progress <= 0) { this.alive = false; g.fx({ kind: 'ring', x: this.x, y: this.y, r: 24, color: '#d86bff', dur: 0.4 }); return; }
    }
    this.phase += dt * 6;
    if (this.hunt) { if (foe) this.ang = Math.atan2(foe.y - this.y, foe.x - this.x); else g.overrun?.stepCharmed?.(g, this, dt); return; } // t190 survival: no lanes, it hunts the hive
    const p = path.at(Math.max(0, this.progress));
    this.x = p.x - Math.sin(p.ang) * this.lateral;
    this.y = p.y + Math.cos(p.ang) * this.lateral;
    this.ang = p.ang + Math.PI;
  }
}
