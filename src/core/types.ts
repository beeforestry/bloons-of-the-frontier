// =============================================================================
// Core enums + shared data shapes. This file is the browser equivalent of the
// Unity spec's Faction / TargetingMode / TowerData / UnitData / EnemyData.
// Data files in src/data/ are typed against these interfaces ("ScriptableObjects
// as plain TS objects"), so adding a tower = adding one object literal.
// =============================================================================

import type { Zone } from '../game/limbs';

/** Player factions. Every tower, troop and ability carries one. */
export enum Faction {
  Primates = 'primates', // primate towers
  Flora = 'flora', // living plant towers
  UNSC = 'unsc', // Vanguard human tech (display name; id kept for saves)
  Frontier = 'frontier', // Line Watch militia, paladins, arcane stonework
  // FUTURE HOOKS - add a value here + an entry in FACTIONS (src/data/factions.ts).
}

/** BTD-style target priority. */
export enum TargetingMode {
  First = 'first',
  Last = 'last',
  Strong = 'strong',
  Close = 'close',
  Weak = 'weak',
  /** Closest to the player's HQ (last line of defence). */
  HQ = 'hq',
}
export const TARGETING_ORDER: TargetingMode[] = [TargetingMode.First, TargetingMode.Last, TargetingMode.Strong, TargetingMode.Weak, TargetingMode.Close, TargetingMode.HQ];
export const TARGETING_LABEL: Record<TargetingMode, string> = { first: 'First', last: 'Last', strong: 'Strongest', weak: 'Weakest', close: 'Closest', hq: 'Closest to Exit' };
/** t106: icon + one-line explanation for the panel / tooltips. */
export const TARGETING_INFO: Record<TargetingMode, { icon: string; tip: string }> = {
  first: { icon: '⏩', tip: 'Furthest along its road (least distance left to walk)' },
  last: { icon: '⏪', tip: 'Newest arrival (most road left)' },
  strong: { icon: '💪', tip: 'Toughest enemy (bosses, armour, most HP)' },
  weak: { icon: '🎯', tip: 'Lowest HP + shield — finishes off stragglers' },
  close: { icon: '📍', tip: 'Nearest to this tower' },
  hq: { icon: '🏰', tip: 'Nearest to the HQ gate (the exit), as the crow flies' },
};
/** Squad stance (Halo Wars style). */
export type Stance = 'aggressive' | 'hold' | 'retreat';
export type Formation = 'line' | 'column';
/** Extra hit properties threaded through every damage source. */
export interface HitOpts {
  /** Armor-piercing (ignores Ironback plating). Explosive & pierce>=3 count too. */
  ap?: boolean;
  /** Can hit true aircraft. */
  antiAir?: boolean;
  shred?: number;
  shieldBreak?: number;
  /** Veterancy receiver (Unit). */
  /** who fired: a troop (XP) or a tower; `pops` counts the layers it popped (BTD6-style). */
  src?: { addXp?: (n: number) => void; pops?: number; readonly bounty?: number; /** t231 life steal: told how much a hit of its own really took off */ leech?: (g: import('../game/Game').Game, dealt: number, type: DamageType) => void } | null;
  /** t109: hit fired by a tower (Overload / Routing / contract multipliers apply). */
  tower?: boolean;
  crit?: boolean;
  /** t103 element status this hit applies (see src/systems/Elements.ts). */
  elem?: Element;
  /** t188 acid: corrosive damage over time this hit leaves on the target (grows exponentially every 0.5 s tick, up to 12x, splashes to bugs within aoe px and refreshes on re-hit). */
  acidDot?: { dps: number; dur: number; grow?: number; aoe?: number };
  /** t176: a player-aimed (first-person) shot from a survivor: hunting monsters get pushed back. */
  fp?: boolean;
  /** t177, t293: where the crosshair hit the aimed mob (game/limbs.ts). */
  zone?: Zone;
  /** t177: uid of the mob the crosshair was on: only that mob gets the weakspot effect (not pierce / splash victims). */
  zoneUid?: number;
  /** Seconds the element status lasts. */
  elemDur?: number;
  /** Heavy impact (explosive, rail, Marksman, tank shell, Snapjaw bite): shatters chilled enemies. */
  heavy?: boolean;
  /** t106 knockback: px pushed back along the path (Enemy.shove). */
  kb?: number;
  /** Upgrade paths: the tower's bought extras this hit carries (src/game/pathFx.ts). */
  up?: HitUp;
}
/** What a tower's upgrades add to a hit; see CombatStats for each. */
export interface HitUp { execute?: number; bossDmg?: number; hot?: boolean; mark?: number; stun?: number; arc?: number; slow?: number }
/** t103 element statuses: towers stamp them on enemies, two different ones meeting trigger a combo. */
export type Element = 'wet' | 'burn' | 'chill' | 'shock';
export type AbilityId = 'stim' | 'emp' | 'hijack' | 'laser_sweep' | 'rally' | 'nuke';

/** Damage types. Lead bloons ignore Sharp; Charger front armor ignores most non-explosive. */
export type DamageType = 'sharp' | 'explosive' | 'energy' | 'magic' | 'fire' | 'cold' | 'ballistic' | 'melee';

/** Visual description of one upgrade tier. `level` must strictly increase per tier (validated). */
export interface TierVisual {
  /** 0,1,2,... drives ring glow, pips, scale and procedural extra parts. */
  level: number;
  /** Optional sprite key override for this tier (e.g. money_monkey_l2). */
  sprite?: string;
  /** Glow color for the tier aura ring (higher tiers = flashier). */
  glow?: string;
  /** Draw scale multiplier (should be >= previous tier). */
  scale?: number;
}

/** Combat stats. All are "higher is better" so validation can compare them blindly. */
export interface CombatStats {
  damage: number;
  /** Shots per second. */
  fireRate: number;
  range: number;
  /** Targets one projectile can hit (hitscan: targets per beam). */
  pierce: number;
  /** Projectiles per shot (multishot) */
  shots?: number;
  /** Splash radius for explosive / magic bursts (0 = none). */
  splash?: number;
  /** t188 Acid Gunner: damage over time on every hit target, plus the puddle each burst leaves behind (hurts anything that crosses it). */
  acid?: { dps: number; dur: number; grow: number; aoe: number; poolDps: number; poolDur: number; poolR: number };
  projectileSpeed?: number;
  /** Every Nth shot is special (cherry bomb). Lower is better, so we store "bonusEvery" as frequency 1/N in `specialRate`. */
  specialRate?: number;
  specialDamage?: number;
  /** Slow strength 0..1 applied on hit (cold). */
  slow?: number;
  /** Armor degradation per hit (corrosive glue / arcane): permanently strips this much armor (0..1). */
  armorShred?: number;
  /** Bonus damage multiplier vs energy shields (arcane strips shields). */
  shieldBreak?: number;
  /** Tesla: extra enemies a bolt arcs to (each jump deals 80%). */
  chain?: number;
  /** Snapjaw: instantly devours a non-boss enemy with at most this much HP (else bites for `damage`). */
  devour?: number;
  /** Harbor Beacon: damage multiplier gained per second of continuous lock on the same target. */
  lockRamp?: number;
  /** t103: seconds of the tower's element status (TowerData.element) stamped per hit. Absent = this tier applies none. */
  status?: number;
  /** t106: px an impact pushes enemies back along their path (bosses resist, diminishing returns). */
  knockback?: number;
  /** Cap on lockRamp bonus multiplier (added to 1). */
  lockRampMax?: number;
  /** Independent secondary weapon (the Bulwark Tank's roof gunner, a sentry's sister gun...): bullets, on its own clock. */
  secondary?: { damage: number; fireRate: number; range: number; pierce: number };
  // ---- upgrade paths (src/data/paths.ts): everything below is bought, 0 / absent = the tower doesn't have it. All "higher is better".
  /** Extra chance of a critical hit (0..1). */
  critAdd?: number;
  /** Finishes off ordinary enemies left with this share of their health or less. Never bosses or another player. */
  execute?: number;
  /** Extra damage against bosses and heavies (0.5 = +50%). */
  bossDmg?: number;
  /** 1 = pops Lead whatever its damage type. */
  hot?: number;
  /** 1 = also reaches true aircraft / 1 = an anti-air gun may also fire at the ground. */
  air?: number; ground?: number;
  /** Enemies it hits take this much more damage from everything for MARK_S seconds. */
  mark?: number;
  /** Seconds every 4th shot stops what it hits (bosses barely; nobody twice in a row). */
  stun?: number;
  /** Lightning jumps from what was hit to this many neighbours for half the damage. */
  arc?: number;
  /** The first body a shot hits sends out this many splinters (half damage). */
  frag?: number;
  /** Every NOVA_S seconds in a fight: this many shots at once, all around. */
  nova?: number;
  /** Fire rate climbs by up to this much while it keeps firing. */
  ramp?: number;
  /** Shots that hit leave burning (or freezing, or sticky) ground. */
  poolDps?: number; poolDur?: number; poolR?: number;
  /** Ordinary shots burst: splash radius for darts, bullets, shells... */
  blast?: number;
  /** 1 = shots turn after their target. */
  homing?: number;
  /** Extra credits (survival: points) for everything it pops or kills. */
  bounty?: number;
  /** Beebox: how many bees may wait around the hive. */
  swarm?: number;
  /** Vehicles: extra driving speed. */
  drive?: number;
  /** Fixed-lane guns: 1 = turns to follow its targets. */
  swivel?: number;
  /** 1 = its main weapon reaches the whole map (`range` stays what auras, second guns and the lesser upgrades go by). */
  global?: number;
  /** Has the nuke ability: damage to every enemy on the map (src/data/abilities.ts NUKE). */
  nuke?: number;
  /** Laser Sweep: share cut off its cooldown / 1 = goes off by itself. */
  abilCut?: number; abilAuto?: number;
  /** Secondary weapon bought through a path (becomes `secondary`). */
  mgDamage?: number; mgRate?: number; mgRange?: number; mgPierce?: number;
}

/** Charmcap: turns enemies to your side: small ones at any health, bigger ones and bosses once they are weak enough. All higher-is-better. */
export interface HypnoStats {
  /** Conversions per minute (cooldown = 60 / perMin). */
  perMin: number;
  /** Max hypnotized allies alive at once from this shroom. */
  maxConverted: number;
  /** Largest enemy (max HP of its current layer, after wave scaling) it can convert at any health. */
  maxHp: number;
  /** t235: bigger ones once this share of their health (shield included) or less is left; bosses and Brutes have their own share. */
  weakPct: number; bossPct: number;
  range: number;
  /** Ally damage multiplier. */
  power: number;
  /** A convert that falls or wears off bursts for this much damage. */
  boom?: number;
}

/** Upgrade paths: a ring of trouble around the tower (cold, spikes, circling blades, static). Ground enemies; aircraft only for anti-air towers. */
export interface ZoneStats { radius: number; /** damage per second */ dps?: number; /** 0..1 */ slow?: number }

/** Flora / sun aura: green radius that speeds up nearby towers & troops and boosts farm income. Never stacks with itself. */
export interface AuraStats { radius: number; ratePct: number; incomePct: number; /** +damage for towers and troops */ dmgPct?: number }
/** Sunflower: energy orbs that fuel Orbital Barrage / Heal Drop. */
export interface OrbStats { energy: number; perMin: number }

export interface CoverStats {
  auraRadius: number;
  /** Flat +max HP granted to friendly towers/units inside. */
  bonusMaxHp: number;
  /** +% range granted (0.15 = +15%). */
  bonusRangePct: number;
  /** Units that can garrison inside and fire from the tower. */
  garrisonSlots: number;
  /** HP regen per second for units inside the aura. */
  regen: number;
  /** Garrisoned troops take this much less damage (0.5 = -50%). */
  garrisonProtect?: number;
  /** Garrisoned troops get +range (0.35 = +35%). */
  garrisonRangePct?: number;
  /** Upgrade paths: the aura also gives +damage / +attack speed. */
  dmgPct?: number; ratePct?: number;
}

export interface FarmStats {
  /** Credits per payout. */
  income: number;
  /** Payouts per minute (higher = better). */
  payoutsPerMin: number;
  /** End-of-wave bonus credits. */
  waveBonus: number;
  // ---- upgrade paths
  /** 1 = crates go straight to your credits, nobody has to collect them. */
  auto?: number;
  /** Chance that a crate pays double. */
  lucky?: number;
  /** Share of the credits you hold paid at the end of each wave, up to `interestCap`. */
  interest?: number; interestCap?: number;
  /** Never pays less than this share, however many farms you own. */
  steady?: number;
  /** Scrap / HQ health at the end of each wave. */
  scrapWave?: number; hqHeal?: number;
  /** Your towers within `discR` upgrade this much cheaper. */
  disc?: number; discR?: number;
}

export interface TowerTier {
  name: string;
  /** Cost to buy this tier (tier 0 = build cost). */
  cost: number;
  blurb: string;
  visual: TierVisual;
  /** Tower structural HP (bugs can damage towers). */
  maxHp: number;
  combat?: CombatStats;
  cover?: CoverStats;
  farm?: FarmStats;
  aura?: AuraStats;
  orbs?: OrbStats;
  hypno?: HypnoStats;
  zone?: ZoneStats;
  /** Path objects (Oakshield barrier / Burst Berry pod). */
  barrier?: BarrierStats;
}
export interface BarrierStats {
  hp: number; blockCap: number; blast?: number; blastRadius?: number;
  // ---- upgrade paths
  /** Health it grows back per second / damage per second to whatever leans on it. */
  regen?: number; thorns?: number;
  /** Damage of the burst when it breaks. */
  spite?: number;
  /** 1 = grows back once at half health. */
  sprout?: number;
  /** Slows bugs within reach of it (0..1). */
  sap?: number;
  /** Pod: goes off this many more times. */
  charges?: number;
  /** Pod: burning ground left behind (per second) / seconds the blast stops what it hits / extra damage to bosses. */
  embers?: number; stun?: number; bossDmg?: number;
}

export type TowerKind = 'combat' | 'cover' | 'farm' | 'support' | 'path' | 'hypno';
export type ProjectileKind = 'dart' | 'pea' | 'gpea' | 'shuriken' | 'magic' | 'melon' | 'star' | 'bullet' | 'laser' | 'rail' | 'ice' | 'glue' | 'acid_vial' | 'acid_spray' | 'acid_can' | 'flak' | 'seed' | 'boomerang' | 'tesla' | 'arrow' | 'shell' | 'missile' | 'rocket' | 'bee';

export interface TowerData {
  id: string;
  name: string;
  faction: Faction;
  kind: TowerKind;
  sprite: string;
  desc: string;
  hotkey?: string;
  damageType?: DamageType;
  /** t103: element status this tower applies from the first tier whose combat stats have `status`. */
  element?: Element;
  projectile?: ProjectileKind;
  /** Hitscan beams instead of travelling projectiles. */
  hitscan?: boolean;
  /** Can it hit fliers (bloons)? default true. */
  hitsAir?: boolean;
  /** Can it hit ground (bugs)? default true. */
  hitsGround?: boolean;
  /** Anti-air: can hit true aircraft (Hive Gargoyles). Only AA towers / units can. */
  antiAir?: boolean;
  /** Armor-piercing shots ignore Ironback plating. */
  armorPiercing?: boolean;
  /** Fires straight down a fixed lane direction chosen at placement (Repeater). */
  fixedLane?: boolean;
  defaultTargeting?: TargetingMode;
  /** Single-use path object. */
  singleUse?: boolean;
  /** Farm crates stack on the tower and bank at the end of the wave (Orchard Drop). */
  bankCrates?: boolean;
  /** Player-triggered tower ability. */
  ability?: AbilityId;
  /** Footprint in grid cells per side (odd; default 1). Big vehicles (Tank/Gunship) use 3 = 3x3 cells. */
  footprint?: number;
  /** Where the tower may be placed: land (default), open water, amphibious (t247: land, shoreline and water), or air (land+water). */
  placeOn?: 'land' | 'water' | 'amphibious';
  /** Select + click ground to relocate (tank / gunship). */
  movable?: boolean;
  /** Relocation speed in px/s while moving. */
  moveSpeed?: number;
  /** t105 hidden cross-type fusion recipe tower (never in the shop). */
  hidden?: boolean;
  /** t105 recipe looks: 2D/FP art tier to draw for `sprite`, plus the aura colour + emblem glyph. */
  lookTier?: number;
  lookId?: string;
  mark?: { color: string; glyph: string };
  /** t105: second element, stamped on alternate hits (Storm Core: shock / chill). */
  element2?: Element;
  /** tiers[0] = the tower as built; its upgrades are paths (src/data/paths.ts). */
  tiers: TowerTier[];
}

export interface UnitStats {
  maxHp: number;
  damage: number;
  /** Attacks per second. */
  attackRate: number;
  /** Weapon range: different weapons = different range. */
  range: number;
  speed: number;
  armor: number;
  /** Worker only: repair HP/s and pickup radius. */
  repair?: number;
  pickupRadius?: number;
}

export interface UnitTier {
  name: string;
  /** Research cost to unlock this tier for the whole troop type (tier 0 = squad deploy cost). */
  cost: number;
  blurb: string;
  visual: TierVisual;
  stats: UnitStats;
  /** Weapon at this tier. */
  weapon: { name: string; type: DamageType; hitsAir: boolean; projectile?: ProjectileKind; hitscan?: boolean; splash?: number; antiAir?: boolean; armorPiercing?: boolean; beam?: boolean; /** hitscan rounds: bodies a round passes through (default 1) */ pierce?: number };
  /** Reactor tech level required to research this tier (defaults to tier index). */
  tech?: number;
  /** Optional special every N seconds (Line Watch Power Shot). */
  special?: { name: string; every: number; damage: number; type: DamageType; splash: number };
  /** A second weapon: a shoulder launcher that empties all its tubes at one pull, then loads for `every` seconds whatever else speeds the soldier up (Anti-Tank Trooper). */
  launcher?: Launcher;
}
/** `damage` and `splash` (px) are for each rocket; `range` in px like UnitStats.range. */
export interface Launcher { name: string; damage: number; splash: number; range: number; every: number; tubes: number }

export interface UnitData {
  /** t214: draw this tier of `sprite` whatever the tier is */ lookTier?: number;
  id: string;
  name: string;
  faction: Faction;
  role: 'troop' | 'worker';
  sprite: string;
  /** Sprite shown while attacking (optional). */
  attackSprite?: string;
  desc: string;
  squadSize: number;
  /** Max squads alive at once (0 = unlimited). */
  maxSquads: number;
  /** Granted free at match start (not bought from the troop bar). */
  free?: boolean;
  cooldown: number;
  /** Army population per squad (PopulationManager cap: HQ + Reactors). */
  population: number;
  /** Reactor tech level required to train / drop this troop. */
  tech: number;
  /** Barracks training time (s) at Barracks tier 1. */
  trainTime: number;
  tiers: UnitTier[];
  /** Enemies one unit can hold (default 2). */
  blockCap?: number;
  /** Vehicle: fires while moving. */
  vehicle?: boolean;
  /** t257: an aircraft: it flies straight over water, walls, towers and bugs. Nothing on the ground stops it, bites it or steps on it; shots, acid and webs still reach it. */
  flies?: boolean;
  /** Scrap needed (on top of credits) to field / train this squad. */
  scrapCost?: number;
  hero?: boolean;
  abilities?: AbilityId[];
}

export type EnemyFamily = 'bloon' | 'bug';
export interface EnemyData {
  id: string;
  name: string;
  family: EnemyFamily;
  sprite: string;
  hp: number;
  speed: number;
  /** Lives lost on leak (should include children). */
  leak: number;
  bounty: number;
  radius: number;
  size: number;
  /** Flying enemies (bloons) cannot be blocked by troops. */
  flying: boolean;
  /** Popping spawns these. */
  children?: { id: string; count: number };
  lead?: boolean;
  /** Front-armored (Charger): non-explosive hits from the front deal 25%. */
  frontArmor?: boolean;
  boss?: boolean;
  /** Bug melee DPS vs troops blocking it. */
  meleeDps?: number;
  /** Hunter leap: jumps `distance` px along the path every `every` seconds. */
  leap?: { every: number; distance: number };
  /** Spawner: births `id` x count every N seconds. */
  spawns?: { id: string; every: number; count: number };
  /** Bile Titan: lobs acid at towers/troops. */
  acid?: { every: number; damage: number; range: number };
  /** Futuristic Beekeeper: drops a smoke cloud every N s; towers and troops it touches attack `slow` slower for `last` s (refreshed inside). */
  smoker?: { every: number; radius: number; cloud: number; last: number; slow: number };
  /** t272: the black dragon: flies, strafes, lands, roars (game/dragon.ts). */
  drake?: boolean;
  /** t274: one of its young (WYRMS in game/dragon.ts). */
  wyrm?: boolean;
  /** t269: Boulder Armadillo: front armour he ducks behind, and a roll in a straight line (game/roller.ts). */
  roller?: boolean;
  /** t289: Chupacabra: at night he leaps on whoever is alone and drinks (game/chupa.ts). */
  prowler?: boolean;
  /** t300: Changa: digs under turrets, troops and walls (game/digger.ts). */
  digger?: boolean;
  /** t270: Mirror Stalker: a double of one player that only moves while they look away (game/mirror.ts). */
  mirror?: boolean;
  /** t265: Mender Beetle: heals the hive around it (game/mender.ts). */
  mender?: boolean;
  /** The Weaver: throws a web every N s at whatever is within `range` px, draws troops in at `pull` px/s and leaves its lane by up to `stray` px to eat what it caught (game/webs.ts). */
  webber?: { every: number; range: number; pull: number; stray: number };
  /** t244: Bramblehead's handiwork (game/vines.ts): a barrier that stands still, or a balloon bomb. */
  vine?: 'wall' | 'bomb';
  /** t246: a dropship: flies by game/rift.ts, never walks a lane. */
  ship?: boolean;
  /** t251: a hive nest: stands still and hatches bugs (overrun/nests.ts). */
  nest?: boolean;
  /** Swarm wander amplitude (px) off the path centerline. */
  swarm?: number;
  /** Chance (0..1) to drop a credit shard pickup on death. */
  dropChance?: number;
  /** True aircraft: only anti-air towers / units can hit it. */
  air?: boolean;
  /** Ironback plating: damage reduction vs non-piercing, non-explosive hits. */
  armored?: number;
  /** Energy shield HP that must be popped first (EMP strips it). */
  shield?: number;
  /** Multi-phase boss kit. Phase 1 (> 50% HP): heavy plating + shield. Phase 2: sub-wave spawns + attacks on your towers. */
  bossKit?: BossKit;
  /** Heavy / mechanical: drops scrap troops can gather. */
  scrap?: number;
  /** Heavy: EMP / Hijack stun works on it. */
  heavy?: boolean;
  /** Near-death split (SAS 4-style): splits into faster smaller sub-swarms below hpFrac. */
  split?: { hpFrac: number; count: number; speedMul: number; scale: number; minHp: number };
  color: string;
}

export interface BossKit {
  /** Phase-1 armor (0..1) — drops to `armor2` in phase 2. */
  armor1: number; armor2: number;
  /** Phase-2 sub-wave. */
  spawn: string; spawnCount: number; spawnEvery: number;
  /** Phase-2 attack vs player turrets/troops. */
  attack: 'laser' | 'bombs' | 'smash' | 'web'; attackEvery: number; attackDamage: number; attackRadius: number;
  /** Phase 3 below 20% HP: attacks twice as often, double sub-waves, every attack style. */
  frenzy?: boolean;
}

export interface WaveGroup {
  enemy: string;
  count: number;
  spacing: number;
  delay: number;
}
export interface WaveData { groups: WaveGroup[]; bonus: number; boss?: boolean }

export interface Vec { x: number; y: number }

/** Halo-Wars base layer: HQ + pad buildings. All tier stats are "higher is better" (validated). */
export interface BuildingStats {
  maxHp: number;
  /** Credits per payout (Supply). Safe base income: paid straight into the bank during waves. */
  income?: number;
  payoutsPerMin?: number;
  waveBonus?: number;
  /** Tech level provided (Reactor). */
  tech?: number;
  /** Population cap provided (HQ base cap, Reactor +5...). */
  pop?: number;
  /** Leader-power energy regen / s. */
  energyRegen?: number;
  /** Barracks training speed multiplier. */
  trainSpeed?: number;
  /** Barracks: queue length. */
  queue?: number;
  /** HQ defence gun. */
  gun?: { damage: number; fireRate: number; range: number; pierce: number };
}
export interface BuildingTier {
  name: string;
  /** Credits to build (tier 0) / upgrade to this tier. */
  cost: number;
  /** Seconds of construction. */
  buildTime: number;
  blurb: string;
  visual: TierVisual;
  stats: BuildingStats;
}
export type BuildingKind = 'hq' | 'supply' | 'reactor' | 'barracks';
export interface BuildingData {
  id: BuildingKind;
  name: string;
  sprite: string;
  desc: string;
  icon: string;
  tiers: BuildingTier[];
}
export interface PowerData { id: 'mac' | 'heal'; name: string; icon: string; energy: number; cooldown: number; desc: string }

/** First-person possession input for one tower / unit (t37). Angles are top-down radians. */
export interface ManualCtl { /** t237: still behind the loading curtain */ load?: boolean; /** t237: metres to the ground under the crosshair (a thrown boulder goes there) */ far?: number;/** Aim yaw (top-down) and whether the trigger is held. */
  aim: number; fire: boolean;
  /** Enemy under the crosshair (3D ray pick), if any: direct hits get MANUAL_BONUS. */
  target: import('../entities/Enemy').Enemy | null;
  /** t137: distance (map px, top-down) to the first wall along the crosshair: shots stop there. Absent = clear. */
  reach?: number;
  /** t199: where a co-op guest's own trooper really stands (the guest checks the walls; the host may not have them loaded). */
  at?: [number, number];
  /** t137: how far a 2D swing may look for a bug (the crosshair is still near the ground there). 0 = never: guns hit only `target` (t209). */
  assist?: number;
  /** t209: where a shot down the crosshair is at body height over the ground (map px from the muzzle: from, to) and where it ends: a dart that
   *  flies on after a miss can only hit in between, never someone the crosshair passes over. */
  skim?: [number, number, number];
  /** t177, t293: what of `target` the crosshair is on (game/limbs.ts). */
  zone?: Zone;
  /** Move input in world axes (-1..1), units only. */
  mx: number; my: number;
  /** t210: up / down input of a flying monster (-1..1). */
  mz?: number;
  /** t78: Overrun monster ability press counters (first, second ability). */
  ab?: number; ab2?: number; ab3?: number;
  /** t216: the flashlight at night (absent = on). */
  lamp?: boolean;
  /** First person: sprinting (troops on foot; can't fire while sprinting). */
  sprint?: boolean;
  /** t214 sword fighting: blows asked for so far and what the last one was (index into BLOWS), guard held up, sword in hand (soldiers) */
  atk?: number; atkK?: number; guard?: boolean; sword?: boolean;
  /** the shoulder launcher is up instead of the rifle (troops with one: UnitTier.launcher) */ alt?: boolean;
  /** t270: the Mirror Stalker that hunts this player is on their screen, not behind a wall; which way they look and half the width of their view (radians) */
  sees?: boolean; eyes?: [number, number];
  /** Player id controlling it. */
  pid?: number;
  /** The autopilot is steering while that player is on the tactical map (overrun/autopilot.ts). */
  auto?: boolean; }
