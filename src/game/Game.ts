// =============================================================================
// GAME: owns the world + systems and implements the interactions between them
// (firing, splash, deploying squads, garrisoning, organizing farms, leaks).
// Rendering and DOM UI only READ from this object.
// =============================================================================
import { Webs } from './webs';
import { Vines } from './vines';
import { Leviathans } from './leviathan';
import { Rifts } from './rift';
import { Menders } from './mender'; import { Veils } from './veil';
import { Rollers } from './roller';
import { Chupas } from './chupa'; import { Diggers } from './digger';
import { Drakes } from './dragon';
import { Mirrors } from './mirror';
import { lightOf, type DayTime, type Light } from '../data/daytime';
import { mixOf, type Mix } from '../data/daycycle';
import { Faction, TargetingMode, TARGETING_ORDER, TARGETING_INFO, TARGETING_LABEL, type AbilityId, type ManualCtl, type CombatStats, type DamageType, type Formation, type HitOpts, type Launcher, type Stance, type UnitTier, type Vec } from '../core/types';
import { SCALE, setMapScale } from '../core/scale';
import { EventBus } from '../core/events';
import { dist, dist2, rand } from '../core/math';
import { toVec, type MapDef, resolveMap, DEFAULT_MAP } from '../data/maps';
import { footprintNear } from '../data/osmBlocks';
import { Blocks } from './blocks';
import { Craters } from './craters';
import { Tunnels } from './tunnels';
import { TUNNEL } from '../data/tunnels';
import { Tracks } from './tracks';
import { Brass } from './casings';
import { Gulls } from './gulls';
import { Crowds } from './crowd';
import { FUSION, canFuseType, fusionFee } from '../data/fusion';
import { TOWERS, towerById } from '../data/towers';
import { PROX, updateProximity } from '../systems/Proximity';
import { DEATH_TUNE, type DeathEvent } from '../systems/Deaths';
import { CombatQueue, GUN_SHOTS, hexColor } from '../core/combatFx';
import { PAY_SECONDS, earlyWaveMul, farmShareAt, killTaper } from '../data/economy';
import { BOOST_HP, CRIT, OVERLOAD, RAGE, critChance, overloadCost, overloadMul, overloadRouteMul, routingUnlocked, type OverloadRoute } from '../systems/Boosts';
import { Picks } from '../systems/Picks';
import { CONTRACT_BY_ID, SUPPLY_FARM, SUPPLY_WAVE_BONUS, briefUnlocked, contractTowerMul, contractsUnlocked, threatClass, type ContractId } from '../systems/Contracts';
import { recipeFor, recipeFee, discover, type Recipe } from '../data/recipes';
import { FLIGHT, ROCKET, UNITS, unitById } from '../data/units';
import type { Voice } from '../audio/bank';
import { towerVoice, unitVoice } from './voices';
import { Melee } from '../systems/Melee';
import { ENEMIES } from '../data/enemies';
import { buildWaves } from '../data/waves';
import { DIFFICULTIES, applyCostMul, type Difficulty } from '../data/difficulty';
import { groundH, standH } from '../data/terrain';
import { pickTarget, seen, setHQ } from '../systems/TargetingSystem';
import { PathSystem } from '../systems/PathSystem';
import { SHORTCUT, Shortcut, routeThrough, segDistance, type ShortcutDef } from '../systems/Shortcuts';
import { PlacementSystem, type Cell, type Spot } from '../systems/PlacementSystem';
import { ResourceManager, type Cost } from '../systems/ResourceManager';
import { ARMORY, ARMORY_FX, SALVAGE, type ArmoryId } from '../data/armory';
import { WaveManager } from '../systems/WaveManager';
import { autoArmyUpdate } from '../systems/AutoArmy';
import { planOrganize } from '../systems/FarmOrganizer';
import type { Buffable } from '../systems/BuffSystem';
import { Tower } from '../entities/Tower';
import { fogged } from './charmPowers';
import { Enemy } from '../entities/Enemy';
import { rocketTier, Squad, Unit, WorkerUnit } from '../entities/Unit';
import { Projectile, BOOM_TURN, type PoolLook, type ProjectileOpts } from '../entities/Projectile';
import { FRAG, hitUp } from './pathFx';
import { Pickup } from '../entities/Pickup';
import { BuildPad, Building } from '../entities/Building';
import { BUILDINGS, HEAL, MAC, MAX_ENERGY, POWERS, TRAIN_DISCOUNT, buildingById } from '../data/buildings';
import { CHARM_BOSS_S, SMOKE } from '../overrun/data';
import type { BuildingKind } from '../core/types';
import { PROP_DEFS, PROP_PLAN, COVER, type MapProp } from '../data/props';
import { Barrier, EnvStructure, Obstacle, gEnter, gFree, gLeave, laneOffset, type EnvKind, type Garrisonable } from '../entities/Garrison';
import type { PickupKind } from '../entities/Pickup';
import type { Blocker } from '../entities/Enemy';
import { ABILITIES, EMP, HIJACK, NUKE, RALLY, STIM, VET_AURA } from '../data/abilities';

/** Anything bugs / acid can hurt. */
export type Damageable = (Tower | Unit | Building | Barrier) & { takeDamage(g: Game, n: number): void };
/** t101: first-person (Possess) weapon + foley cues, played only for the local player's possessed tower/troop/monster. */
export type FpSfxName = 'rifle' | 'marksman' | 'smg' | 'chaingun' | 'cannon' | 'beam' | 'rail' | 'dart' | 'arrow' | 'melee' | 'bite' | 'hit' | 'kill' | 'step' | 'scope' | 'swing' | 'slice' | 'clang' | 'parry' | 'shatter' | 'draw' | 'slam' | 'thump' | 'musket' | 'bowdraw' | 'ramrod' | Voice;
export interface FpAudio { shot(n: FpSfxName, k?: number): void; engine(on: boolean, speed: number, heavy: boolean): void;
  volume?(): number;
  cycleVolume?(): number;
  /** ambience (2026-11-18): first-person ambience bed (sea, wind, gulls) for the current map; kind null = off. */
  ambient?(kind: AmbientKind | null, height: number, near?: number, night?: boolean): void;
  /** 2026-11-23: breaker crashes synthesized so far (cliff spray throws a big burst on each new one). */
  crashes?(): number;
  /** survival perks: the game's audio bus (master gain), so extra cues follow volume / mute */
  bus?(): { ctx: AudioContext; out: AudioNode } | null;
  /** 2026-11-24: first-person ear (camera) for positional sound, mutated in place each frame; null = left first person. */
  listener?(l: Listener3d | null): void;
  /** 2026-12-22: positional hull sound (timber creak / water lap) of a moored vessel at map px (x, y). */
  at3d?(n: 'creak' | 'lap', x: number, y: number, lift?: number): void }
/** 2026-11-24: the first-person listener. x/y/z = camera in metres (three.js axes: x = px*S, z = py*S, y up), yaw as Possess,
 *  S = metres per map px, ground(px, py) = ground height in metres, hrtf = HRTF panning (else equal-power), cap = max voices. */
export interface Listener3d { x: number; y: number; z: number; yaw: number; S: number; ground(px: number, py: number): number; hrtf: boolean; cap: number
  /** aaa audio: 0..1 hp of the possessed body (low = muffled world), walls / roof = 0..1 enclosure (reverb), los = true when a wall blocks (x, y, z) m. */
  hp?: number; walls?: number; roof?: number; touch?: boolean; /** t303: whose ears (another body = no wound) */ who?: unknown; los?(x: number, y: number, z: number): boolean }
/** Sounds that can play positionally in first person: weapon reports + world pops / blasts. */
export type Sfx3dName = FpSfxName | 'creak' | 'lap' | 'pop' | 'splat' | 'explosion' | 'smash' | 'zap' | 'boss' | 'mac' | 'laser' | 'hypno' | 'emp' | 'fuse';
/** lift = metres over the ground, own = your own weapon (first person plays that by itself), k = louder or softer, rate = higher or lower. */
export interface NoiseOpts { lift?: number; own?: boolean; k?: number; rate?: number }
export type AmbientKind = 'morro' | 'cabras';
export type SfxName = 'select' | 'command' | 'fire' | 'laser' | 'rail' | 'pop' | 'splat' | 'explosion' | 'ability' | 'mac' | 'coin' | 'orb' | 'upgrade' | 'error' | 'fuse' | 'emp' | 'hypno' | 'boss' | 'smash' | 'zap' | 'wave' | 'victory' | 'defeat' | 'radioCall' | 'radioPulse' | 'radioLock' | 'tick';
export interface Strike { kind: 'mac' | 'heal' | 'nuke'; x: number; y: number; ang: number; t: number; hit: Set<number>; segs: number; owner?: number; /** nuke: the ship, where it stood, who it is meant for, its damage and how far the blast has got (px) */ nuke?: { tw: Tower; x: number; y: number; at: Enemy; dmg: number; r: number }; /** MAC: the exact aimed point (clears terrain there even when the sweep snaps to a lane). */ aim?: Vec }
export interface Decal { x: number; y: number; r: number; ang: number; t: number }

export const START_CREDITS = 750;
export { PCOLORS } from '../core/players';
export type PingKind = 'defend' | 'attack' | 'spawn';
export interface Ping { x: number; y: number; kind: PingKind; pid: number; t: number }
export interface Telegraph { x: number; y: number; lane: number; t: number; dur: number; label: string }
/** Balance pass (sim): enemy HP ease per map. */
/** t80: a vehicle parked in the world (El Morro grounds, Overrun spawns). hp = health fraction it keeps between drivers. */
export interface ParkedVeh { id: number; kind: string; x: number; y: number; ang: number; hp: number }
/** t80: how close (metres) a trooper must be to a parked vehicle to climb in. */
export const BOARD_M = 8;
/** t101b: parked-vehicle footprint half-extents in metres [along its heading, across] (matches the t77 GLBs) + trooper body radius. */
export const PARKED_FOOT: Record<string, [number, number]> = { warthog: [2.35, 1.2], scorpion: [3.6, 1.85] };
export const BODY_M = 0.35;
/** t108: first-person solid footprints in METRES (measured from the 3D models: median radius of the model at knee..chest height).
 *  Before t108 these were fixed map-pixel radii (rock/log 26 px, tower 20 px, HQ 70 px, pad 40 px) — 2.5x too big on the
 *  0.125 m/px El Morro / Isla de Cabras maps, so every tower, log and the HQ had a wide invisible wall around it. */
export const SOLID_M = { rock: 2.0, log: 0.2, /** the watch house that stands for the HQ in survival */ hqHalf: 3, /** t213: the base's HQ, and its pad buildings (they were 3.4 m toys) */ baseHalf: 4.4, padHalf: 3.8, tower: 0.9 } as const;
/** t213: half width of the way through the sandbags to a base building's door (south side), and how deep it goes. */
export const DOOR_M = 1.0, DOOR_DEEP_M = 1.15;
/** Half size (m) of a base building's solid. */
export const buildingHalf = (b: { isHQ: boolean }, overrun: boolean) => (b.isHQ ? (overrun ? SOLID_M.hqHalf : SOLID_M.baseHalf) : SOLID_M.padHalf);
/** How deep (m) a body at dx, dy metres from its centre sits in a base building (<= 0 = outside); the way to the door is open. */
export function buildingDepthM(b: { isHQ: boolean }, overrun: boolean, dx: number, dy: number): number {
  const h = buildingHalf(b, overrun) + BODY_M, d = Math.min(h - Math.abs(dx), h - Math.abs(dy)); if (d <= 0) return d;
  if (!overrun && dy > h - DOOR_DEEP_M && Math.abs(dx) < DOOR_M - BODY_M) return 0; return d;
}
export const TOWER_SOLID_M: Record<string, number> = {
  dart_monkey: 0.35, ninja_monkey: 0.35, wizard_monkey: 0.35, super_monkey: 0.35, sniper_monkey: 0.35, boomerang_monkey: 0.35, glue_slinger: 0.4,
  money_monkey: 0.85, banana_drop: 0.95, unsc_autoturret: 1.2, unsc_rail: 1.2, unsc_flak: 1.2, unsc_firebase: 1.55, unsc_depot: 0.9,
  frost_wallnut_bastion: 1.0, stone_wall: 0.95, hypno_shroom: 1.05, langstrom_beebox: 0.95, tesla_coil: 1.0, arcane_obelisk: 0.7, unsc_beacon: 1.6,
  unsc_tank: 2.3, unsc_destroyer: 2.25,
};
export const MAP_EASE: Record<string, number> = { jungle: 0.88, fortress: 0.95, morro: 0.92, tropical: 0.8 }; // t108: El Morro 0.8 -> 0.92 offsets the x1.4 ranged reach (Cabras' bot run is bimodal at wave 19, kept)
export const START_LIVES = BUILDINGS[0].tiers[0].stats.maxHp;

export interface Effect {
  kind: 'text' | 'ring' | 'pop' | 'splat' | 'boom' | 'boom_fire' | 'beam' | 'dust' | 'acid' | 'pod' | 'slide' | 'dmg' | 'emp' | /** a missile's explosion */ 'blast';
  x: number; y: number; r?: number; color?: string; text?: string; dur: number; t?: number;
  x2?: number; y2?: number; width?: number; crit?: boolean; vx?: number;
  /** Aggregated damage-number total / hit count. */
  val?: number; hits?: number;
  /** t257: what a blow throws up when it is no explosion: earth and stones, acid, or a heavy footfall */ look?: 'earth' | 'acid' | 'step';
  /** Cosmetic metadata: balloon whose pop / blast uses the pooled system; weapon shot and its actual hit point. */
  balloon?: string; shot?: boolean; ix?: number; iy?: number;
  /** t296: game time it was born (only what first person collects, see `fxTap`) */ at?: number;
}
/** Seconds during which repeated hits on one enemy merge into a single number. */
/** t103: towers whose hits count as heavy impacts (shatter chilled enemies). */
const HEAVY_TOWERS = new Set(['sniper_monkey', 'unsc_rail', 'unsc_tank', 'chomper', 'arcane_obelisk']);
export const DMG_AGG_WINDOW = 0.35;
const fmtDmg = (n: number) => (n >= 10 ? `${Math.round(n)}` : `${Math.round(n * 10) / 10}`);

/** Camera shake tuning: max amplitude (screen px), exponential decay rate (1/s), longest continuous run (s). */
/** First-person possession: direct (crosshair) hits deal +15% damage. */
export const MANUAL_BONUS = 1.15;
/** t176: Overrun / Survival / Hive Rounds — player-aimed gun damage multiplier per class (touch-friendly time-to-kill). */
export const FP_DMG: Record<string, number> = { marine: 14, odst: 11.5, spartan: 10, warthog: 8.5, scorpion: 2.7, monkey_soldier: 25, line_watch: 3, musketeer: 7.5, ranger: 15, paladin: 2.5, antitank: 4.2, antitank_rocket: 10 }; // t299: a quarter more than before (marine and rockets 40 %), the musketeer's ball 2.4 times with MUSKET.dmg, a dart 2.6 times with DART.dmg
export const FP_DMG_DEFAULT = 7;
/** t176: Hive Rounds / Last Signal rack guns (M4 21, DMR 80, Marksman 240) are already calibre-tuned: a lighter boost. */
export const FP_DMG_ROUNDS = 2.4;
/** t257: Breakwater's rack rifles hit far harder than survival's guns; who keeps a weapon of their own there (Ranger, Musketeer, Monkey Soldier) gets this on top of FP_DMG. */
export const FP_DMG_OWN = 5, /** t299: the musketeer's ball and the thrown dart are heavy enough already */ FP_DMG_HEAVY = 3;
/** Player-aimed (possessed / first-person) weapon profiles, so heavy calibres hit like they should when YOU pull the trigger
 *  (the automatic tower-defense balance is untouched). dmg multiplies per-shot damage on top of MANUAL_BONUS; splash is a
 *  minimum blast radius (px); pierce adds targets per round; ap = armour-piercing; burst = HE shells detonate where they
 *  land (crosshair, first wall or max range) instead of flying on harmlessly.
 *  Per-shot order (tier 1, before Overrun class multipliers): rifle ~1.2 < vehicle MG ~2.2 < sniper ~14 (through 3) < tank ~66 + blast. */
export const MANUAL_KIT: Record<string, { dmg?: number; splash?: number; pierce?: number; ap?: boolean; burst?: boolean }> = {
  scorpion: { dmg: 2.6, splash: 72, ap: true, burst: true }, // 90-120 mm HE: the heaviest hit in the game, the blast clears a pack
  warthog: { dmg: 1.6, ap: true },                           // pintle heavy MG (.50 cal class) punches light armour
  unsc_autoturret: { dmg: 1.6 }, unsc_flak: { dmg: 1.5 }, skyranger: { dmg: 1.5 }, // mounted MGs / chin gun
  sniper_monkey: { dmg: 1.9, pierce: 2 },                    // full-power AP rifle round goes through the first bodies
};
/** Breakwater rack guns that over-penetrate (rounds pass through this many bodies). */
export const RACK_PIERCE: Record<string, number> = { sniper_monkey: 3, spartan: 2 };
function kitTier(t: UnitTier, k: (typeof MANUAL_KIT)[string]): UnitTier {
  const w = t.weapon;
  return { ...t, stats: { ...t.stats, damage: t.stats.damage * (k.dmg ?? 1) }, weapon: { ...w, splash: k.splash ? Math.max(w.splash ?? 0, k.splash) : w.splash, armorPiercing: !!w.armorPiercing || !!k.ap } };
}
/** t247 the destroyer's missiles: seconds spent going up and down on top of the flight across, height of the curve (px, plus a share of the distance), px between two of one volley and seconds between their hits; longest flight, and longest across the whole map (s), and the highest curve. */
export const MISSILE = { climb: 0.7, arc: 150, arcPerPx: 0.35, apart: 18, gap: 0.12, max: 1.9, maxFar: 3.4, arcMax: 620 } as const;
const SHAKE_CAP = 14, SHAKE_DECAY = 8, SHAKE_MAX_RUN = 1.2;

/** t258: players build as many towers as they can pay for. This is only the guard against a crash: 1200 towers still step in about 6 ms
 *  on a desktop and come to 5 million triangles in one first-person view (drawing keeps to the nearest, see Possess.TOWER_DRAW). */
export const TOWER_MAX = 1200;

export class Game {
  /** t135: first-person AI hooks, set only while first person is open (src/fps/fpai.ts); null otherwise. */
  /** t135: co-op host — asks for the FP AI module when a (remote) player is in first person. */
  fpWanted: (() => void) | null = null;
  fpHooks: { afterUnits(dt: number): void; monsterHeading(e: import('../entities/Enemy').Enemy, tx: number, ty: number, dt: number): number | null } | null = null;
  readonly bus = new EventBus();
  readonly res: ResourceManager;
  readonly grid: PlacementSystem<Tower>;
  readonly paths: PathSystem[];
  /** Lane 0 (legacy accessor). */
  get path() { return this.paths[0]; }
  readonly waves: WaveManager;
  /** Hypnotized enemies fighting for the player (never in `enemies`, so nothing targets them). */
  allies: Enemy[] = [];
  /** Voice-line hook (main.ts wires speechSynthesis). */
  voiceHook: (line: string) => void = () => {};
  towers: Tower[] = [];
  units: Unit[] = [];
  squads: Squad[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  pickups: Pickup[] = [];
  effects: Effect[] = [];
  /** Halo Wars base layer. */
  readonly hq: Building;
  pads: BuildPad[] = [];
  buildings: Building[] = [];
  energy = 40;
  powerCd: Record<string, number> = {};
  strikes: Strike[] = [];
  decals: Decal[] = [];
  /** HQ hit points double as "lives" for the HUD / tests. */
  get lives() { return Math.ceil(this.hq.health.hp); }
  state: 'playing' | 'won' | 'lost' = 'playing';
  time = 0;
  speed = 1;
  paused = false;
  /** Researched tier per troop type (Halo Wars style: upgrades all squads of that type). */
  unitTiers: Record<string, number> = {};
  /** Deploy cooldown per troop type. */
  deployCd: Record<string, number> = {};
  stats = { kills: 0, stuns: 0, earlyCalls: 0, leaked: 0, organizes: 0, pickups: {} as Record<string, number>, supplyIncome: 0, trained: 0, macHits: 0, built: 0,
    combos: 0, powers: 0, hover: 0, hypno: 0, allyKills: 0, bossPhase2: 0, bossAttacks: 0, bossKills: 0, chain: 0, devoured: 0, vetAura: 0, rally: 0,
    orbs: 0, scrap: 0, promotions: 0, abilities: 0, possessions: 0, manualShots: 0, manualHits: 0, bananaBank: 0, cleared: 0, shieldsPopped: 0, crits: 0, layers: 0, shortcuts: 0, armory: 0, freeCollectors: 0, scrapBy: {} as Record<string, number>,
    /** t103 element combos triggered, by combo id, and element stamps applied. */
    elem: {} as Record<string, number>, elemApplied: 0, elemFirst: false,
    /** t104 fusions done; projectile shots fired / that hit something (predictive-aim metric). */
    fusions: 0, recipes: 0, proxStamps: 0, overloads: 0, rages: 0, knockbacks: 0, deathFx: {} as Record<string, number>, projShots: 0, projHits: 0, projAimShots: 0, projAimHits: 0 };
  acids: { x: number; y: number; tx: number; ty: number; t: number; target: Damageable; dmg: number }[] = [];
  /** Map objects: neutral garrisonable structures, destructible terrain, path barriers. */
  envs: EnvStructure[] = [];
  obstacles: Obstacle[] = [];
  /** t42 military prop clusters (block building, sandbags/barricades give troops cover). */
  props: MapProp[] = [];
  /** Which blocks of every wall and structure still stand. */
  readonly blocks: Blocks;
  /** Holes that heavy explosions left in the ground. */
  /** t288 */ readonly tunnels = new Tunnels(this); readonly craters = new Craters(this); /** treads, footprints and claw marks, only to look at */ readonly tracks = new Tracks(this); /** t272: spent cartridge cases, only to look at */ readonly brass = new Brass(this); /** t276: seabirds, only to look at */ readonly gulls = new Gulls(this);
  /** Keeps big groups from standing in each other. */
  readonly crowds = new Crowds(this);
  /** t80: parked world vehicles (enter / exit with F in first person). */
  parked: ParkedVeh[] = []; private parkN = 0;
  /** Bumped whenever towers are placed / sold so cached sniper line-of-sight tables rebuild. */
  losVer = 0;
  /** Blocked / opened shortcut trails (one or more per map). */
  shortcuts: Shortcut[] = [];
  barriers: Barrier[] = [];
  /** Juice: camera shake amplitude (px) + shockwave ripples, read by the renderer. */
  shakeAmt = 0;
  /** Screen-shake setting multiplier (Settings: Full 1 / Reduced 0.4 / Off 0). */
  shakeScale = 1;
  /** Settings: Reduce flashing (t48). */
  reduceFlash = false;
  /** Real (unscaled) seconds the camera has been shaking without a break, plus a cooldown
   *  that ignores new shakes after a long run, so sustained retriggers can never lock it on. */
  private shakeRun = 0;
  private shakeCool = 0;
  private realT = 0;
  private lastMinorShake = -1;
  private wasPaused = false;
  /** Shake call counter (tests). */
  shakeCalls = 0;
  shocks: { x: number; y: number; r: number; t: number; dur: number }[] = [];
  /** WebAudio hook (main.ts wires Sfx); no-op headless. */
  sfxHook: (n: SfxName, x?: number, y?: number) => void = () => {};
  /** Procedural 2D SFX (main.ts wires sfx2d.ts); no-op until wired. */
  sfx2dFire: (type: string, tier?: number, voice?: FpSfxName, x?: number, y?: number) => void = () => {};
  sfx2dDeath: (kind: string) => void = () => {};
  sfx2dCue: (kind: string) => void = () => {};
  /** 2026-11-24: positional first-person sound at map px (lift m above ground). Returns true when first person handled it
   *  (then the flat 2D sound is skipped); false outside first person. own = the local player's possessed shooter. */
  sfx3d: (n: Sfx3dName, x: number, y: number, lift?: number, own?: boolean) => boolean = () => false;
  /** Any sound of the game world, on the map and in first person alike (main.ts wires it). Without a place it is heard everywhere. */
  noiseHook: (n: Sfx3dName, x?: number, y?: number, o?: NoiseOpts) => void = () => {};
  noise(n: Sfx3dName, x?: number, y?: number, o?: NoiseOpts) { this.noiseHook(n, x, y, o); }
  /** Which report a tower's shot makes (the same when you play it yourself). */
  towerVoice(tw: Tower): FpSfxName { return towerVoice(tw); }
  /** Tower shot sound: positional in first person (skipped for your own possessed tower), else on the map. */
  private towerShotSfx(tw: Tower, second = false) {
    const own = !!tw.manual && tw.manual.pid === this.localPid, n = towerVoice(tw, second); this.brass.tower(tw, n, second);
    const lift = tw.data.id === 'unsc_beacon' ? 9.5 : 2.7;
    if (!this.sfx3d(n, tw.x, tw.y, lift, own && !second)) this.sfx2dFire(tw.data.id, tw.tier, n, tw.x, tw.y);
    if (tw.t.combat?.global && n === 'missile') this.noise('satlink', tw.x, tw.y, { lift: 6 }); // the shot across the whole map: the link comes first
  }
  /** Troop shot (AI, yours on the map, or a teammate possessing it). */
  private unitShotSfx(u: Unit, w: UnitTier['weapon'], ranged: boolean) {
    const n = unitVoice(u, w, ranged); this.brass.unit(u, n);
    this.noise(n, u.x, u.y, { lift: u.data.flies ? FLIGHT.m : u.data.vehicle ? 2.2 : 1.4, own: !!u.manual && u.manual.pid === this.localPid });
  }
  /** t101: first-person audio (set by main.ts; null in headless tools). */
  fpAudio: FpAudio | null = null;
  /** t101: the real enemy the last manual (possessed) shot was resolved against — first-person hit tick / kill confirm. */
  manualTgt: Enemy | null = null;
  /** t177: weakspot zone of the manual shot being resolved (stamped onto its HitOpts). */
  shotWeak: { zone: HitOpts['zone']; zoneUid: number } | null = null;
  /** Floating damage numbers on/off (quality governor) + live count. */
  dmgNumbers = true;
  private dmgLive = 0;
  /** Group-move formation for multi-select. */
  formation: Formation = 'line';
  private blockLoad = new Map<Blocker, number>();
  // ------------------------------------------------------------------ multiplayer (phase 2)
  /** 'solo' = single player (untouched), 'host' = authoritative sim, 'client' = mirror that only renders/interpolates. */
  net: 'solo' | 'host' | 'client' = 'solo';
  mode: 'solo' | 'coop' | 'versus' | 'overrun' = 'solo';
  /** t215: the time of day the player picked, and the light the match is played in. */
  dayTime: DayTime = '';
  get light(): Light { return lightOf(this.dayTime, this.map.id, this.overrun); }
  /** GMMG-48: test hooks for the day/night cycle (clock speed, and seconds added to the clock). */
  cycleRate = 1; cycleShift = 0;
  /** Where the day/night clock is now, and how the spawns lean (see data/daycycle.ts). */
  get dayMix(): Mix { return mixOf(this); }
  /** Player whose wallet / ownership applies to the action being executed (host swaps wallets per command). */
  actingPid = 0;
  /** Auto Army toggle per player (new squads inherit it). */
  autoArmy: boolean[] = [false, false];
  /** >0 while the Auto Army AI is issuing orders (host-internal: bypasses MP command routing). */
  aiDepth = 0;
  /** Run a squad order on behalf of the Auto Army AI (doesn't count as a manual override). */
  aiOrder<T>(f: () => T): T { this.aiDepth++; try { return f(); } finally { this.aiDepth--; } }
  private manualOrder(sq: Squad) { if (!this.aiDepth && sq.auto) { sq.manual = true; sq.autoIdle = 0; sq.autoHeal = false; } }
  /** HUD toggle: Auto Army on/off for the acting player's squads. */
  setAutoArmy(on: boolean) {
    const pid = this.actingPid; this.autoArmy[pid] = on;
    for (const sq of this.ownedSquads(pid)) this.applySquadAuto(sq, on);
    this.toast(on ? '🤖 Auto Army ON — squads act on their own' : 'Auto Army OFF — squads wait for orders', on ? '#8ff7b0' : '#ffd84a');
    this.sfx('command');
  }
  /** Unit panel toggle for one squad. */
  setSquadAuto(sq: Squad, on: boolean) { this.applySquadAuto(sq, on); }
  private applySquadAuto(sq: Squad, on: boolean) { sq.auto = on; sq.manual = false; sq.autoHeal = false; sq.autoLane = -1; sq.autoT = 0; sq.autoTask = on ? 'thinking' : ''; }
  /** This tab's player id (0 = host). */
  localPid = 0;
  /** Client mirror: true only while applying a host snapshot (allows entity creation). */
  syncing = false;
  /** Network hooks: client actions become commands, the host reports events (pings, combos, telegraphs). */
  netHook: { /** t211: a turned monster used ability n */ onPower?: (e: Enemy, n: 1 | 2 | 3 | 4) => void; /** t236: a charmed enemy used a power */ onCharmFx?: (e: Enemy, k: string, x: number, y: number) => void; /** t272: the dragon too */ onDrake?: (e: Enemy) => void; /** t269: an armadillo began something else */ onRoll?: (e: Enemy) => void; /** t289 */ onChu?: (e: Enemy) => void; /** t300 */ onDig?: (e: Enemy) => void; onSpawnEnemy?: (e: Enemy) => void; onCombo?: (x: number, y: number) => void } = {};
  get isClient() { return this.net === 'client'; }
  /** t214: swords, shields and what they stop */
  readonly melee = new Melee(this);
  /** Map pings (Defend Here / Attack Here / Enemy Spawning) and versus spawn telegraphs; rendered for everyone. */
  pings: Ping[] = [];
  telegraphs: Telegraph[] = [];
  addPing(p: Omit<Ping, 't'>) { this.pings.push({ ...p, t: 0 }); if (this.pings.length > 12) this.pings.shift(); this.sfx('select'); }
  /** Client: clicking / hovering a pickup asks the host to bank it. */
  netCollect: ((p: Pickup, rate: number, by: string) => void) | null = null;
  /** MP: pause/resume for everyone (client -> host request; host broadcasts via snapshots). */
  netPause: ((on: boolean) => void) | null = null;
  /** t226 online: the room code, so it can be read out during the match. */
  roomCode = '';
  /** Per-player collector cap etc.: squads owned by the acting player (solo: all). */
  ownedSquads(pid = this.actingPid) { return this.squads.filter((s) => s.alive && (this.net === 'solo' || s.owner === pid)); }

  constructor(readonly map: MapDef = resolveMap(DEFAULT_MAP), readonly diff: Difficulty = DIFFICULTIES[1]) {
    setMapScale(map); // t108: bigger sprites + longer ranged reach on the 0.125 m/px maps
    applyCostMul(diff.cost);
    this.waves = new WaveManager(buildWaves(diff.waves), diff.hp, diff.count, diff.late);
    this.waves.boostHp = BOOST_HP[diff.id] ?? 0; // t106
    this.waves.mapEase = MAP_EASE[map.id] ?? 1;
    this.waves.mapId = map.id;
    this.res = new ResourceManager(this.bus, diff.cash ?? START_CREDITS);
    this.grid = new PlacementSystem<Tower>(map);
    const lanes = map.lanes?.length ? map.lanes : [map.waypoints];
    this.paths = lanes.map((l) => new PathSystem(l.map(toVec), map.pathWidth));
    const rally = toVec(map.rally ?? [map.hq[0] - 300, map.hq[1]]);
    this.hq = new Building(buildingById('hq'), map.hq[0], map.hq[1], null, rally);
    this.hq.tier = 0;
    if (diff.hq !== 1) { const m = Math.round(this.hq.health.max * diff.hq); this.hq.health.setBase(m, this.hq.health.armor); this.hq.health.hp = m; }
    setHQ(this.hq);
    this.buildings.push(this.hq);
    this.pads = (map.pads ?? []).map((p, i) => new BuildPad(i, p[0], p[1]));
    this.setupMapObjects();
    this.blocks = new Blocks(this);
  }

  // ------------------------------------------------------------------ map objects
  /** Claim free buildable cells around p (env structures / obstacles); null if the spot is bad. */
  private claimCells(p: Vec, radius: number) {
    const cc = this.grid.worldToCell(p);
    if (!this.grid.isFree(cc.c, cc.r)) return null;
    for (const pd of this.pads) if (dist(pd, p) < 140) return null;
    if (dist(this.hq, p) < 220) return null;
    for (const e of [...this.envs, ...this.obstacles]) if (dist(e, p) < 150) return null;
    for (const e of this.props) if (dist(e, p) < 120) return null;
    for (const sc of this.shortcuts) if (segDistance(p, sc.a, sc.b) < radius + this.map.pathWidth * 0.5 + 24) return null;
    const cells: Cell[] = [], n = Math.ceil(radius / this.grid.cell) + 1;
    for (let dc = -n; dc <= n; dc++) for (let dr = -n; dr <= n; dr++) {
      const c = cc.c + dc, r = cc.r + dr, q = this.grid.cellCenter(c, r);
      if (dist(q, p) <= radius && this.grid.block(c, r)) cells.push({ c, r });
    }
    return cells;
  }
  private setupMapObjects() {
    const L = this.paths.length;
    for (const [k, x, y, a] of this.map.parked ?? []) this.park(k, x, y, a);
    this.setupShortcuts();
    // fixed structures authored into the map (El Morro's garitas)
    for (const [k, x, y] of (this.map.envs ?? [])) {
      const e = new EnvStructure(k as EnvKind, x, y), cc = this.grid.worldToCell(e);
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) if (this.grid.block(cc.c + dc, cc.r + dr)) e.cells.push({ c: cc.c + dc, r: cc.r + dr });
      this.envs.push(e);
    }
    const kinds: EnvKind[] = this.map.envs?.length ? ['bunker', 'ruins'] : ['bunker', 'watchtower', 'ruins'];
    const fr = [0.34, 0.55, 0.74];
    kinds.forEach((k, i) => {
      for (const side of [110, -110, 140, -140, 85, -85, 175, -175]) {
        for (const df of [0, 0.04, -0.04, 0.08]) {
          const p = laneOffset(this, i % L, fr[i] + df, side);
          const cells = this.claimCells(p, 40);
          if (cells) { const e = new EnvStructure(k, p.x, p.y); e.cells = cells; this.envs.push(e); return; }
        }
      }
    });
    const of = [0.2, 0.45, 0.64, 0.86, 0.3];
    of.forEach((f, i) => {
      const kind = i % 2 ? 'log' : 'rock';
      for (const side of [95, -95, 125, -125, 160, -160]) {
        const p = laneOffset(this, (i + 1) % L, f, side);
        const cells = this.claimCells(p, kind === 'log' ? 46 : 34);
        if (cells) { const o = new Obstacle(kind, p.x, p.y, (i * 1.3) % 3); o.cells = cells; this.obstacles.push(o); return; }
      }
    });
    // military prop clusters beside the lanes (deterministic so co-op clients match)
    PROP_PLAN.forEach(([kind, f, sd], i) => {
      for (const side of [120, 150, 95, 185, 220]) for (const df of [0, 0.03, -0.03]) {
        const p = laneOffset(this, i % L, f + df, side * sd);
        if (p.x < 60 || p.y < 60 || p.x > this.map.width - 60 || p.y > this.map.height - 60) continue;
        const cells = this.claimCells(p, PROP_DEFS[kind].radius);
        if (cells) { this.props.push({ kind, x: p.x, y: p.y, flip: i % 2 === 1, cells }); return; }
      }
    });
  }
  /** Troop cover: standing next to sandbags / a barricade cuts incoming damage. */
  inCover(p: Vec) { if (p instanceof Unit && p.data.flies) return false; for (const pr of this.props) if (!pr.gone && PROP_DEFS[pr.kind].cover && dist(pr, p) < PROP_DEFS[pr.kind].radius + COVER.pad) return true; return false; }
  /** Reserve the trail's cells (never buildable) and choke it with a rockslide blocker. */
  private setupShortcuts() {
    const defs = ((this.map as { shortcuts?: ShortcutDef[] }).shortcuts ?? []);
    const W = this.map.pathWidth;
    for (const def of defs) {
      const sc = new Shortcut(def);
      const g = this.grid, n = Math.ceil(sc.length / g.cell) + 2;
      const c0 = g.worldToCell({ x: Math.min(sc.a.x, sc.b.x), y: Math.min(sc.a.y, sc.b.y) });
      for (let c = c0.c - 2; c <= c0.c + n; c++) for (let r = c0.r - 2; r <= c0.r + n; r++) {
        if (segDistance(g.cellCenter(c, r), sc.a, sc.b) < W * 0.5 + g.cell * 0.35 && g.block(c, r)) sc.cells.push({ c, r });
      }
      const m = sc.mid;
      const o = new Obstacle('rock', m.x, m.y, 0, SHORTCUT.blockerHp);
      o.shortcut = sc; sc.blocker = o;
      this.obstacles.push(o);
      this.shortcuts.push(sc);
      sc.preview = this.shortcutPreview(sc);
    }
  }
  /** Seconds a red bloon saves on lane `k` if this shortcut opens (for the UI). */
  shortcutPreview(sc: Shortcut) {
    const r = routeThrough(this.paths, sc, this.map.pathWidth).saved, best = Math.max(0, ...Object.values(r));
    return { lanes: Object.keys(r).map(Number), saved: best, seconds: best / ENEMIES.red.speed };
  }
  /** Open a shortcut: re-route lanes, carry enemies over, salvage scrap, fast troop road. */
  openShortcut(sc: Shortcut) {
    if (sc.open) return;
    const { paths, saved } = routeThrough(this.paths, sc, this.map.pathWidth);
    sc.open = true; sc.rerouted = saved;
    for (const [ks, s] of Object.entries(saved)) {
      const k = Number(ks), oldP = this.paths[k], newP = paths[k];
      const entry = oldP.project(sc.a).d;
      for (const e of this.enemies) {
        if (!e.alive || e.lane !== k || e.route) continue;
        if (e.progress <= entry) continue; // still before the fork: takes the shortcut
        // already past the fork: if it's on the shared tail, shift its progress; else keep the old road
        const here = oldP.at(e.progress), pr = newP.project(here);
        if (pr.dist < 3 && pr.d > entry + sc.length - 1) e.progress = pr.d;
        else e.route = oldP;
      }
      this.paths[k] = newP;
      void s;
    }
    this.stats.shortcuts++;
    const m = sc.mid, sec = Math.max(0, ...Object.values(saved)) / ENEMIES.red.speed;
    for (let i = 0; i < 5; i++) this.spawnPickup(m.x + rand(-40, 40), m.y + rand(-24, 24), Math.round(SALVAGE.shortcut / 5), 'scrap');
    this.toast(`Shortcut opened! Enemies now save ~${sec.toFixed(1)}s on lane ${Object.keys(saved).map((k) => +k + 1).join(' & ')} — troops get a fast road (+${Math.round((SHORTCUT.roadSpeed - 1) * 100)}% speed). Salvage +${SALVAGE.shortcut}🔩 to gather.`, '#ffd27a');
    this.fx({ kind: 'text', x: m.x, y: m.y - 50, text: 'SHORTCUT OPEN!', color: '#ffd27a', dur: 2 });
    this.shock(m.x, m.y, 260, 0.6);
  }
  /** Scrap-paid demolition order on a shortcut blocker. */
  demolishShortcut(sc: Shortcut): boolean {
    if (sc.open || !sc.blocker) return false;
    if (!this.res.spend({ credits: 0, scrap: SHORTCUT.demolishScrap })) { this.toast(`Demolish needs ${SHORTCUT.demolishScrap}🔩 scrap (have ${this.res.scrap})`, '#ff8a7a'); return false; }
    this.clearObstacle(sc.blocker);
    return true;
  }
  /** Friendly troops move faster on an opened shortcut road. */
  roadSpeedMul(p: Vec) {
    if (p instanceof Unit && p.data.flies) return 1;
    for (const sc of this.shortcuts) if (sc.open && segDistance(p, sc.a, sc.b) < this.map.pathWidth * 0.75) return SHORTCUT.roadSpeed;
    return 1;
  }
  clearObstacle(o: Obstacle) {
    if (!o.alive || (this.isClient && !this.syncing)) return;
    o.alive = false;
    for (const c of o.cells) this.grid.unblock(c.c, c.r);
    this.obstacles = this.obstacles.filter((x) => x !== o);
    this.stats.cleared++;
    this.fx({ kind: 'dust', x: o.x, y: o.y, r: 60, color: '#bfae8e', dur: 0.8 });
    if (o.shortcut) this.openShortcut(o.shortcut);
    else {
      const salv = SALVAGE[o.kind];
      this.spawnPickup(o.x + rand(-10, 10), o.y + rand(-6, 6), salv, 'scrap');
      this.fx({ kind: 'text', x: o.x, y: o.y - 30, text: `${o.kind === 'rock' ? 'Rocks' : 'Fallen tree'} cleared! +${o.cells.length} build spots`, color: '#b6f78f', dur: 1.6 });
    }
    this.shake(5);
    this.sfx('explosion', o.x, o.y);
  }
  /** Explosive damage chips terrain, breaks walls and structures and, when heavy, digs a crater. */
  private blastTerrain(x: number, y: number, r: number, dmg: number) {
    this.blocks.blast(x, y, r, dmg); this.tunnels.blast(x, y, r, dmg); this.craters.hit(x, y, r, dmg); if (dmg >= TUNNEL.joinDmg) { const c = this.craters.at(x, y); if (c) this.tunnels.join(c); } this.veils.blast(x, y, r);
    for (const o of [...this.obstacles]) if (dist(o, { x, y }) < r + 40) o.blast(this, dmg);
  }
  garrisonables(): Garrisonable[] { return [...this.towers.filter((t) => t.alive && t.gSlots() > 0 && !t.disabled), ...this.envs.filter((e) => e.gOpen())]; }

  // ------------------------------------------------------------------ base layer
  /** Debug/test-only tech + pop override (never set by gameplay). */
  techBonus = 0; popBonus = 0;
  get tech() { return this.techBonus + this.buildings.filter((b) => b.built && b.data.id === 'reactor').reduce((s, b) => s + (b.t.stats.tech ?? 0), 0); }
  get popCap() { return this.popBonus + this.buildings.filter((b) => b.built && (b.isHQ || b.data.id === 'reactor')).reduce((s, b) => s + (b.t.stats.pop ?? 0), 0); }
  get pop() { return this.squads.filter((s) => s.alive && !s.data.free).reduce((n, s) => n + (s.data.population ?? 0), 0); }
  get energyRegen() { return this.buildings.filter((b) => b.built && (b.isHQ || b.data.id === 'reactor')).reduce((s, b) => s + (b.t.stats.energyRegen ?? 0), 0); }
  buildingsOf(id: BuildingKind) { return this.buildings.filter((b) => b.alive && b.data.id === id); }
  buildOnPad(pad: BuildPad, id: BuildingKind): Building | null {
    if (pad.building) { this.toast('Pad already in use'); return null; }
    const d = buildingById(id);
    if (d.id === 'hq') return null;
    if (!this.res.spend({ credits: d.tiers[0].cost })) { this.toast('Not enough credits', '#ff8a7a'); return null; }
    const b = new Building(d, pad.x, pad.y, pad, toVec(this.map.rally ?? [pad.x - 200, pad.y]));
    b.startConstruction(0);
    b.owner = this.actingPid;
    pad.building = b;
    this.buildings.push(b);
    this.stats.built++;
    this.fx({ kind: 'dust', x: pad.x, y: pad.y + 20, r: 40, color: '#e8d8b0', dur: 0.6 });
    this.toast(`Constructing ${d.name} (${d.tiers[0].buildTime}s)`);
    return b;
  }
  demolish(b: Building) {
    if (b.isHQ || !b.alive) return;
    const refund = Math.round(b.invested * 0.5);
    this.res.refund(refund);
    for (const o of b.queue) { const c = this.deployCost(o.unitId, true); this.res.refund(c.credits); this.res.refund(c.scrap ?? 0, 'scrap'); }
    this.removeBuilding(b);
    this.fx({ kind: 'text', x: b.x, y: b.y - 30, text: `+${refund}`, color: '#ffe14d', dur: 1 });
  }
  private removeBuilding(b: Building) {
    b.alive = false;
    if (b.pad) b.pad.building = null;
    this.buildings = this.buildings.filter((x) => x !== b);
  }
  destroyBuilding(b: Building) {
    this.fx({ kind: 'boom_fire', x: b.x, y: b.y, r: 80, dur: 0.6 });
    this.decals.push({ x: b.x, y: b.y + 10, r: 70, ang: Math.random() * 6, t: 0 });
    if (b.isHQ) {
      this.bus.emit('lives', { lives: 0 });
      if (this.state === 'playing') { this.toast('The HQ has fallen!', '#ff6b6b'); this.state = 'lost'; this.bus.emit('gameover', { won: false }); }
      return;
    }
    this.toast(`${b.t.name} destroyed!`, '#ff6b6b');
    this.removeBuilding(b);
  }
  /** Leaky bucket: bugs mauling the HQ gate deal at most ~3.5% of max HQ per second combined,
   *  so a single swarm can't wipe a full base in one wave (sim: one-wave 190 -> 0 deaths). */
  private hqMelee = 0; private hqMeleeT = 0;
  /** Hard/Impoppable early-game catch-up: +25% pop bounty through wave 20 (sim: bots that
   *  spent every credit still went broke by wave 10-11 vs the first Bile Titan). */
  get bountyMul() { return (this.diff.hp > 1 && this.waves.index <= 20 ? 1.25 : 1) * killTaper(this.waves.index) * this.picks.bounty; }
  damageHQ(n: number, _src?: Enemy) {
    if (this.state !== 'playing' || this.isClient || this.overrun) return;
    if (_src?.atBase) {
      const cap = this.hq.health.max * 0.035;
      this.hqMelee = Math.min(cap, this.hqMelee + cap * (this.time - this.hqMeleeT)); this.hqMeleeT = this.time;
      n = Math.min(n, this.hqMelee); this.hqMelee -= n; if (n <= 0) return;
    }
    this.hq.takeDamage(this, n);
    this.bus.emit('lives', { lives: this.lives });
  }
  setRally(b: Building, at: Vec) { b.rally = { x: Math.max(10, Math.min(this.map.width - 10, at.x)), y: Math.max(10, Math.min(this.map.height - 10, at.y)) }; this.fx({ kind: 'ring', x: at.x, y: at.y, r: 22, color: '#ffd84a', dur: 0.6 }); }
  /** Nearest lane + arc-length position to a point (MAC Blast aiming, deploy helpers). */
  nearestLane(p: Vec) {
    let best = { lane: 0, d: 0, dist: Infinity };
    this.paths.forEach((ps, lane) => { const pr = ps.project(p); if (pr.dist < best.dist) best = { lane, d: pr.d, dist: pr.dist }; });
    return best;
  }
  canCast(id: string) { const p = POWERS.find((x) => x.id === id)!; return this.energy >= p.energy && (this.powerCd[id] ?? 0) <= 0; }
  /** Leader powers (Energy). MAC: strip strike along the lane tangent under `at`. Heal: canister drop. */
  castPower(id: 'mac' | 'heal', at: Vec): boolean {
    const p = POWERS.find((x) => x.id === id)!;
    if ((this.powerCd[id] ?? 0) > 0) { this.toast(`${p.name} recharging`); return false; }
    if (this.energy < p.energy) { this.toast(`Need ${p.energy} energy`, '#ff8a7a'); return false; }
    this.energy -= p.energy; this.powerCd[id] = p.cooldown; this.stats.powers++;
    this.voice(id === 'mac' ? 'Orbital Barrage inbound!' : 'Medic drop away!');
    let ang = 0, x = at.x, y = at.y;
    if (id === 'mac') {
      const nl = this.nearestLane(at);
      if (nl.dist < 160) { const pp = this.paths[nl.lane].at(nl.d); ang = pp.ang; x = pp.x; y = pp.y; }
      else { const prev = this.paths[nl.lane].at(nl.d); ang = prev.ang; }
    }
    this.strikes.push({ kind: id, x, y, ang, t: 0, hit: new Set(), segs: 0, owner: this.actingPid, aim: { x: at.x, y: at.y } });
    this.toast(id === 'mac' ? 'Orbital Barrage inbound!' : 'Medical canister away!', id === 'mac' ? '#ffd84a' : '#9ff7b0');
    return true;
  }
  /** The destroyer's nuke: off the deck, down on the strongest enemy, then a blast front across the whole map. False = nobody to aim at. */
  launchNuke(tw: Tower): boolean {
    const at = pickTarget(this.enemies, tw, 1e6, TargetingMode.Strong, { hitsAir: true, hitsGround: true, antiAir: true }) ?? this.enemies.find((e) => e.alive), c = tw.t.combat; if (!at || !c?.nuke) return false;
    this.strikes.push({ kind: 'nuke', x: at.x, y: at.y, ang: 0, t: 0, hit: new Set(), segs: 0, owner: tw.owner, nuke: { tw, x: tw.x, y: tw.y, at, dmg: c.nuke * overloadMul(this.overload) * (1 + tw.buffs.totals.dmgPct), r: 0 } });
    this.noise('nukeup', tw.x, tw.y, { lift: 6 }); this.shake(6); this.toast('☢ Nuke launched!', '#ffb35a'); return true;
  }
  private stepNuke(s: Strike, dt: number) {
    const n = s.nuke!;
    if (s.t < NUKE.fall) { if (n.at.alive && s.t < NUKE.fall - 0.35) { const k = Math.min(1, dt * 6); s.x += (n.at.x - s.x) * k; s.y += (n.at.y - s.y) * k; } return; } // it follows its target almost to the end
    if (!s.segs) {
      s.segs = 1; const R = NUKE.core * SCALE.range; this.curOwner = s.owner ?? 0;
      this.shake(SHAKE_CAP); this.shock(s.x, s.y, R * 3.2, 1.1); this.noise('nuke', s.x, s.y); this.gulls.blast(s.x, s.y, R * 3.2); this.sfx('explosion', s.x, s.y);
      this.blastTerrain(s.x, s.y, R * 0.6, 999);
      if (!this.isWaterAt(s.x, s.y)) this.decals.push({ x: s.x, y: s.y, r: R * 0.55, ang: Math.random() * 6, t: 0 });
    }
    const far = Math.hypot(Math.max(s.x, this.map.width - s.x), Math.max(s.y, this.map.height - s.y)) + 200;
    if (n.r < far) { // everyone the front passes this step, once (what bursts out of them is behind it)
      const r0 = n.r ? n.r : -1; n.r += NUKE.speed * dt; const core = NUKE.core * SCALE.range, tc = n.tw.t.combat; this.curOwner = s.owner ?? 0;
      const up = tc ? hitUp({ ...tc, stun: 0, arc: 0 }, 1, false) : undefined;
      for (const e of [...this.enemies]) {
        const d = dist(e, s); if (!e.alive || s.hit.has(e.uid) || d <= r0 || d > n.r) continue; s.hit.add(e.uid);
        e.takeDamage(this, n.dmg * (1 + (NUKE.coreK - 1) * Math.max(0, 1 - d / core)), 'explosive', { x: s.x, y: s.y }, { antiAir: true, ap: true, tower: true, heavy: true, src: n.tw, up });
      }
    }
    if (s.t > NUKE.fall + NUKE.show) s.t = 99;
  }
  private updateStrikes(dt: number) {
    for (const s of this.strikes) {
      s.t += dt;
      if (s.kind === 'nuke') { this.stepNuke(s, dt); continue; }
      if (s.kind === 'mac') {
        if (s.t < MAC.delay) continue;
        const N = 7, k = Math.min(N, Math.floor(((s.t - MAC.delay) / MAC.sweep) * N) + 1);
        const c = Math.cos(s.ang), sn = Math.sin(s.ang);
        while (s.segs < k) {
          this.curOwner = s.owner ?? 0;
          const along = (s.segs / (N - 1) - 0.5) * MAC.length, px = s.x + c * along, py = s.y + sn * along, r = MAC.length / N * 0.9 * this.comboMul(s.x + c * along, s.y + sn * along, MAC.width);
          this.fx({ kind: 'boom_fire', x: px, y: py, r: MAC.width, dur: 0.55 });
          this.blastTerrain(px, py, MAC.width, 999);
          if (s.segs === 0) {
            this.shake(16); this.sfx('mac', px, py);
            if (s.aim && dist(s.aim, { x: px, y: py }) > MAC.width) { this.blastTerrain(s.aim.x, s.aim.y, MAC.width * 0.8, 999); this.fx({ kind: 'boom_fire', x: s.aim.x, y: s.aim.y, r: MAC.width * 0.8, dur: 0.55 }); }
          }
          if (s.segs % 2 === 0) this.shock(px, py, MAC.width * 2.2, 0.6);
          this.decals.push({ x: px, y: py, r: MAC.width * 0.9, ang: Math.random() * 6, t: 0 });
          for (const e of this.enemies) {
            if (!e.alive || s.hit.has(e.uid)) continue;
            const dx = e.x - px, dy = e.y - py, a = dx * c + dy * sn, l = -dx * sn + dy * c;
            if (Math.abs(a) <= r * 0.6 + e.data.radius && Math.abs(l) <= MAC.width / 2 + e.data.radius) {
              s.hit.add(e.uid); this.stats.macHits++;
              e.knockback(e.data.boss ? MAC.bossKnockback : MAC.knockback);
              e.takeDamage(this, e.data.boss ? MAC.bossDamage : MAC.damage, 'explosive', { x: px, y: py });
            }
          }
          s.segs++;
        }
        if (s.segs >= N) s.t = 99;
      } else if (s.kind === 'heal' && s.t >= 0.7 && s.segs === 0) {
        s.segs = 1;
        const r2 = HEAL.radius ** 2;
        for (const u of this.units) if (u.alive && dist2(u, s) <= r2) { const h = u.health.heal(HEAL.unitHeal); if (h > 0) this.healNumber(u.x, u.y - 24, h); }
        this.sfx('ability', s.x, s.y);
        for (const t of this.towers) if (t.alive && dist2(t, s) <= r2) { if (t.disabled) t.repair(this, 999); t.health.heal(HEAL.towerHeal); }
        for (const b of this.buildings) if (b.alive && dist2(b, s) <= (HEAL.radius + 60) ** 2) b.repair(this, HEAL.towerHeal);
        this.bus.emit('lives', { lives: this.lives });
        this.fx({ kind: 'ring', x: s.x, y: s.y, r: HEAL.radius, color: '#9ff7b0', dur: 0.9 });
        this.fx({ kind: 'text', x: s.x, y: s.y - 40, text: '+HEAL', color: '#9ff7b0', dur: 1.2 });
        s.t = 99;
      }
    }
    this.strikes = this.strikes.filter((s) => s.t < 50);
    for (const d of this.decals) d.t += dt;
    this.decals = this.decals.filter((d) => d.t < 40);
    if (this.decals.length > 80) this.decals.splice(0, this.decals.length - 80);
  }

  // ------------------------------------------------------------------ queries
  unitTier(id: string) { return this.unitTiers[id] ?? 0; }
  *buffables(): Iterable<Buffable> { yield* this.towers; yield* this.units; }
  troops() { return this.units.filter((u) => u.alive && !u.isWorker); }
  /** t257: everybody the hive can hunt or hurt: all units but the Farmhands (the list itself when there are none). */
  get prey(): Unit[] { return this.units.some((u) => u.isWorker) ? this.units.filter((u) => !u.isWorker) : this.units; }
  workers() { return this.units.filter((u): u is WorkerUnit => u.alive && u instanceof WorkerUnit); }
  farms() { return this.towers.filter((t) => t.alive && t.isFarm); }
  nearestTroop(p: Vec, r: number): Unit | null {
    let best: Unit | null = null, bd = r;
    for (const u of this.units) if (u.alive && !u.garrison && u.dropT <= 0 && !u.isWorker && !u.data.flies) { const d = dist(u, p); if (d < bd) { bd = d; best = u; } }
    return best;
  }
  /** A troop or Wall-Nut barrier standing in this bug's way (each holds blockCap bugs). */
  findBlocker(e: Enemy): Blocker | null {
    for (const b of this.barriers) {
      if (!b.alive || !b.blockCap || dist2(b, e) > (e.data.radius + 24) ** 2) continue;
      const load = this.blockLoad.get(b) ?? 0;
      if (load < b.blockCap) { this.blockLoad.set(b, load + 1); return b; }
    }
    for (const a of this.allies) {
      if (!a.alive || a.data.flying || a.data.air || dist2(a, e) > (e.data.radius + a.data.radius + 6) ** 2) continue;
      const load = this.blockLoad.get(a) ?? 0;
      if (load < a.blockCap) { this.blockLoad.set(a, load + 1); return a; }
    }
    for (const u of this.units) {
      if (!u.alive || u.garrison || u.dropT > 0 || u.isWorker || u.data.flies) continue;
      if (dist2(u, e) > (e.data.radius + 14) ** 2) continue;
      const load = this.blockLoad.get(u) ?? 0;
      if (load < u.blockCap) { this.blockLoad.set(u, load + 1); return u; }
    }
    return null;
  }
  // ------------------------------------------------------------------ t28: hypnosis, bosses, vet aura
  /** Charmcap: the enemy switches sides and marches back down the road, with `share` of its health back (what it may turn: Tower.ts charmShare). */
  hypnotize(e: Enemy, tw: Tower | null, power: number, share = 1): boolean {
    if (!e.alive || e.data.mirror || e.ally || e.manual || e.turnedBy >= 0 || e.possessedBy >= 0 || this.isClient) return false;
    const boss = !!e.data.boss;
    e.ally = true; e.allyPower = power;
    // sturdier converts: tiny bloons get a hypno HP floor, still converted at FULL health
    e.maxHp = Math.max(e.maxHp, Math.round(30 + 40 * power));
    e.hp = Math.max(e.hp, e.maxHp * share); if (share >= 1) { e.shield = e.maxShield; e.shieldDown = false; } else e.shield = 0;
    e.stunT = 0; e.slowT = 0; e.blockedBy = null; e.atBase = false; e.leapAnim = null; e.roll = null; this.chupas.drop(e); this.diggers.drop(e); this.webs.release(e);
    if (boss) {
      e.charmT = CHARM_BOSS_S; this.shake(12); this.sfx('boss', e.x, e.y); this.toast(`🌀 ${e.data.name} is on your side now!`, '#ff7ae6');
      if (!e.hunt) { this.res.add(e.data.bounty * this.bountyMul); this.stats.kills++; if (e.data.bossKit) this.stats.bossKills++; if (e.data.scrap) this.spawnPickup(e.x, e.y, e.data.scrap, 'scrap'); } // as good as beaten
    }
    this.enemies = this.enemies.filter((x) => x !== e);
    this.allies.push(e);
    if (e.hunt) this.overrun?.onCharmed?.(e);
    this.stats.hypno++;
    this.fx({ kind: 'ring', x: e.x, y: e.y, r: 40, color: '#ff4dd8', dur: 0.7 });
    if (tw) this.fx({ kind: 'beam', x: tw.x, y: tw.y - 20, x2: e.x, y2: e.y, color: '#ff4dd8', width: 5, dur: 0.25 });
    this.fx({ kind: 'text', x: e.x, y: e.y - e.data.radius - 16, text: boss ? 'BOSS HYPNOTIZED!' : 'HYPNOTIZED!', color: '#ff7ae6', dur: boss ? 2.2 : 1.2 });
    this.sfx('hypno', e.x, e.y);
    return true;
  }
  /** Boss crossed a phase threshold. */
  bossPhaseChange(e: Enemy) {
    this.stats.bossPhase2++;
    const p3 = e.bossPhase === 3;
    this.toast(p3 ? `${e.data.name}: PHASE 3 — FRENZY!` : `${e.data.name}: PHASE 2 — shield down, it's calling reinforcements!`, '#ff6b6b');
    this.fx({ kind: 'ring', x: e.x, y: e.y, r: e.data.radius * 3, color: p3 ? '#ff3355' : '#ffb35a', dur: 0.9 });
    this.fx({ kind: 'boom', x: e.x, y: e.y, r: e.data.radius * 1.4, dur: 0.6 });
    this.shake(14); this.shock(e.x, e.y, 320, 0.7);
    this.sfx('boss', e.x, e.y); this.voice(p3 ? 'It is enraged! Hold the line!' : 'Shield is down! Light it up!');
  }
  /** Damage every friendly (tower / troop / barrier / building) near a point. */
  hurtFriendlies(x: number, y: number, r: number, dmg: number) {
    const p = { x, y }, r2 = r * r;
    for (const t of this.towers) if (t.alive && !t.disabled && dist2(t, p) <= r2) t.takeDamage(this, dmg);
    for (const u of this.units) if (u.alive && u.dropT <= 0 && !u.isWorker && dist2(u, p) <= r2) u.takeDamage(this, dmg, { x: p.x, y: p.y, k: 'blast' });
    for (const b of this.barriers) if (b.alive && dist2(b, p) <= r2) b.takeDamage(this, dmg);
    for (const b of this.buildings) if (b.alive && dist2(b, p) <= (r + 40) ** 2) b.takeDamage(this, dmg * 0.5);
    this.blocks.blast(x, y, r, dmg); this.tunnels.blast(x, y, r, dmg); this.craters.hit(x, y, r, dmg); if (dmg >= TUNNEL.joinDmg) { const c = this.craters.at(x, y); if (c) this.tunnels.join(c); }
  }
  /** Phase-2 boss attack on the player's defenses. Returns false if nothing in reach. */
  bossAttack(e: Enemy): boolean {
    const k = e.data.bossKit!, tgt = this.nearestFriendly(e, k.attackRadius);
    if (!tgt) return false;
    this.stats.bossAttacks++;
    const style = e.bossPhase === 3 ? (['laser', 'bombs', 'smash'] as const)[this.stats.bossAttacks % 3] : k.attack;
    if (style === 'web') return this.webs.volley(e, 3) > 0;
    if (style === 'laser') {
      // sweeping laser: a beam from the boss through the target and beyond
      const a = Math.atan2(tgt.y - e.y, tgt.x - e.x), L = Math.hypot(tgt.x - e.x, tgt.y - e.y) + 120;
      const x2 = e.x + Math.cos(a) * L, y2 = e.y + Math.sin(a) * L;
      for (let i = 0; i <= 8; i++) { const f = i / 8; this.hurtFriendlies(e.x + (x2 - e.x) * f, e.y + (y2 - e.y) * f, 26, k.attackDamage / 4); }
      this.fx({ kind: 'beam', x: e.x, y: e.y - e.data.radius * 0.4, x2, y2, color: '#ff3355', width: 14, dur: 0.35 });
      this.fx({ kind: 'boom_fire', x: tgt.x, y: tgt.y, r: 40, dur: 0.4 });
      this.noise('h_laser', e.x, e.y, { lift: 3 });
    } else if (style === 'bombs') {
      for (let i = 0; i < 3; i++) {
        const bx = tgt.x + rand(-50, 50), by = tgt.y + rand(-50, 50);
        this.hurtFriendlies(bx, by, 60, k.attackDamage);
        this.fx({ kind: 'boom', x: bx, y: by, r: 60, dur: 0.5 });
      }
      this.shake(8); this.sfx('explosion', tgt.x, tgt.y);
    } else {
      const r = Math.min(k.attackRadius, 160 + e.data.radius);
      this.hurtFriendlies(e.x, e.y, r, k.attackDamage * e.armK);
      this.fx({ kind: 'ring', x: e.x, y: e.y, r, color: '#c9b48a', dur: 0.6 });
      this.fx({ kind: 'dust', x: e.x, y: e.y + 10, r: r * 0.8, color: '#a8926a', dur: 0.7 });
      this.shake(12); this.shock(e.x, e.y, r * 1.5, 0.6); this.noise('h_smash', e.x, e.y, { lift: 0.5 });
    }
    if (this.stats.bossAttacks % 3 === 1) this.voice('Under attack!');
    return true;
  }
  /** 3-star veterans inspire nearby troops (+10% fire rate). */
  private vetAuraTick() {
    const vets = this.units.filter((u) => u.alive && u.stars >= 3);
    if (!vets.length) return;
    const r2 = VET_AURA.radius ** 2;
    for (const u of this.units) if (u.alive && vets.some((v) => v !== u && dist2(v, u) <= r2)) u.vetAuraT = 0.25;
  }
  /** Abilities a squad can use now: its kit + Rally once it has a 3-star veteran. */
  squadAbilities(sq: Squad): AbilityId[] {
    const a = [...(sq.data.abilities ?? [])];
    if (sq.units.some((u) => u.alive && u.stars >= 3)) a.push('rally');
    return a;
  }
  nearestFriendly(p: Vec, r: number): Damageable | null {
    let best: Damageable | null = null, bd = r;
    for (const b of this.buildings) if (b.alive) { const d = dist(b, p) - 40; if (d < bd) { bd = d; best = b; } }
    for (const t of this.towers) if (t.alive && !t.disabled) { const d = dist(t, p); if (d < bd) { bd = d; best = t; } }
    for (const u of this.units) if (u.alive && u.dropT <= 0 && !u.isWorker) { const d = dist(u, p); if (d < bd) { bd = d; best = u; } }
    for (const b of this.barriers) if (b.alive) { const d = dist(b, p); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // ------------------------------------------------------------------ effects
  /** t107 death events (cosmetic queue, consumed by the 2D debris + first-person view). */
  deaths: DeathEvent[] = []; deathSeq = 0;
  /** t107: real-time seconds of boss-kill slow motion left (solo only; applied by the frame loop). */
  slowT = 0;
  emitDeath(ev: Omit<DeathEvent, 'seq'>) {
    const d: DeathEvent = { ...ev, seq: ++this.deathSeq };
    this.deaths.push(d); if (this.deaths.length > DEATH_TUNE.queue) this.deaths.splice(0, this.deaths.length - DEATH_TUNE.queue);
    const st = this.stats.deathFx; st[d.cause] = (st[d.cause] ?? 0) + 1;
    if (d.layer) return;
    if (ENEMIES[d.id]?.ship) this.rifts.fall(d); // t246: also a guest's copy
    if (d.boss) { this.shake(16); if (this.net === 'solo') this.slowT = DEATH_TUNE.bossSlow.dur; }
    else if (d.cause === 'boom') this.shake(2.5, true);
  }
  /** Cosmetic queue for muzzle flashes, tracers and impacts. Only created by a visual renderer. */
  combatFx: CombatQueue | null = null;
  recordCombat(e: Parameters<CombatQueue['push']>[0]) { this.combatFx?.push(e, this.time); }
  /** t206: first person collects beams and blasts as they are born: at a low frame rate a 0.1 s beam ends before it is ever drawn.
   *  null = nobody is in first person (t296: it used to go on collecting, and the next time you stepped in up to 300 old shots went off at once). */
  fxTap: Effect[] | null = null;
  fx(e: Effect) { e.t = 0; if (e.kind === 'boom' || e.kind === 'boom_fire' || e.kind === 'blast') this.gulls.blast(e.x, e.y, e.r ?? 0);
    if (this.combatFx && e.kind === 'beam' && e.shot && e.x2 != null && e.y2 != null && !(e as Effect & { jag?: number }).jag)
      this.combatFx.push({ type: 'beam', x: e.x, y: e.y, x2: e.x2, y2: e.y2, kind: '', color: hexColor(e.color), dur: e.dur, width: e.width ?? 2, hit: e.ix != null && e.iy != null, hitX: e.ix, hitY: e.iy }, this.time);
    if (this.fxTap && this.fxTap.length < 300 && (e.kind === 'beam' || e.kind === 'boom' || e.kind === 'boom_fire' || e.kind === 'blast' || (this.overrun && (e.kind === 'dust' || e.kind === 'acid' || (e.kind === 'splat' && (e.color === '#c0392b' || e.color === '#ff9ce8')))))) { e.at = this.time; this.fxTap.push(e); } this.effects.push(e); if (this.effects.length > 600) this.effects.splice(0, 100); }
  sfx(n: SfxName, x?: number, y?: number) { this.sfxHook(n, x, y); }
  /** Camera shake (screen px). Max-combined (never additive), hard-capped, and rate-limited for
   *  routine splash shakes; a run longer than SHAKE_MAX_RUN forces a quiet cooldown. */
  shake(a: number, minor = false) {
    this.shakeCalls++;
    if (this.shakeScale <= 0 || !(a > 0) || this.shakeCool > 0) return;
    if (minor) { if (this.realT - this.lastMinorShake < 0.6) return; this.lastMinorShake = this.realT; a = Math.min(a, 6); }
    this.shakeAmt = Math.min(SHAKE_CAP * this.shakeScale, Math.max(this.shakeAmt, a * this.shakeScale));
  }
  /** Stop all camera shake now (pause, menu, map change, settings change). */
  resetShake() { this.shakeAmt = 0; this.shakeRun = 0; this.shakeCool = 0; }
  shock(x: number, y: number, r: number, dur = 0.5) { this.shocks.push({ x, y, r, t: 0, dur }); if (this.shocks.length > 8) this.shocks.shift(); }
  /**
   * Floating damage numbers: crit yellow, normal white, shield cyan. Rapid hits
   * on the same enemy (key = enemy uid) within DMG_AGG_WINDOW merge into one
   * growing number instead of a spray of tiny ones. Throttled.
   */
  private dmgAgg = new Map<string, Effect>();
  /** survival perks: every damage number (host and mirrors), for the first-person floating numbers / crit marker */
  onDmg: ((key: number | undefined, n: number, crit: boolean, color: string) => void) | null = null;
  dmgNumber(x: number, y: number, n: number, color: string, crit = false, key?: number) {
    this.onDmg?.(key, n, crit, color);
    if (!this.dmgNumbers || n < 0.05) return;
    const k = key !== undefined ? `${key}:${color}` : '';
    const prev = k ? this.dmgAgg.get(k) : undefined;
    if (prev && prev.t! < DMG_AGG_WINDOW && prev.t! < prev.dur) {
      prev.val = (prev.val ?? 0) + n; prev.hits = (prev.hits ?? 1) + 1;
      prev.crit = prev.crit || crit;
      prev.text = (prev.crit ? '✦' : '') + fmtDmg(prev.val) + (prev.crit ? '!' : '');
      prev.x = x; prev.y = y;
      prev.t = Math.min(prev.t!, 0.06); // stay fresh while the hits keep coming
      return;
    }
    if (this.dmgLive > (crit ? 90 : 60)) return;
    if (!k && !crit && n < 1 && Math.random() > 0.35) return;
    this.dmgLive++;
    const e: Effect = { kind: 'dmg', x: x + rand(-8, 8), y, text: (crit ? '✦' : '') + fmtDmg(n) + (crit ? '!' : ''), color, crit, dur: crit ? 0.9 : 0.75, vx: rand(-20, 20), val: n, hits: 1 };
    this.fx(e);
    if (k) { this.dmgAgg.set(k, e); if (this.dmgAgg.size > 400) this.dmgAgg.clear(); }
  }
  healNumber(x: number, y: number, n: number) { if (n >= 0.5) this.fx({ kind: 'dmg', x: x + rand(-6, 6), y, text: `+${Math.round(n)}`, color: '#7dff7a', dur: 0.8, vx: 0 }); }
  /** Big explosion: damage + terrain + shake + shockwave (Cherry Pod, ODST pods, Spartan). */
  bigBlast(x: number, y: number, r: number, dmg: number, type: DamageType, hit?: HitOpts) {
    this.splash(x, y, r, dmg, type, { x, y }, 'boom_fire', { antiAir: false, ...hit });
    this.blastTerrain(x, y, r, 999);
    this.shake(Math.min(14, 4 + r / 12)); this.shock(x, y, r * 1.6, 0.5);
    this.sfx('explosion', x, y);
  }
  /** Drop-pod landing: ODST / Spartan pods hit the ground hard. */
  podImpact(u: Unit) {
    if (u.index !== 0 || !(u.data.id === 'odst' || u.data.hero)) return;
    this.bigBlast(u.x, u.y, 55, 20, 'explosive', { src: u });
  }
  /** Super Monkey Laser Sweep tick: a long line hitting everything (incl. aircraft). */
  sweepBeam(from: Vec, ang: number, len: number, dmg: number, tw: Tower) {
    const ex = from.x + Math.cos(ang) * len, ey = from.y + Math.sin(ang) * len;
    for (const e of this.enemies) if (e.alive && segDist(e, from, { x: ex, y: ey }) < e.data.radius + 10) e.takeDamage(this, dmg, 'energy', from, { antiAir: true, ap: true });
    this.fx({ kind: 'beam', x: from.x, y: from.y, x2: ex, y2: ey, color: '#ff3355', width: 9, dur: 0.07, shot: true });
    void tw;
  }
  toast(text: string, color?: string) { this.bus.emit('toast', { text, color }); }

  // ------------------------------------------------------------------ combat
  /** t216: a Beebox lets a bee out with nobody to sting yet: it waits around the hive. */
  beeOut(tw: Tower, c: CombatStats, shotNo: number) {
    const a = Math.random() * Math.PI * 2; this.quietBee = true;
    this.towerFire(tw, [{ x: tw.x + Math.cos(a) * 80, y: tw.y + Math.sin(a) * 80, ang: a, alive: false, data: { speed: 0, boss: false, radius: 0 }, maxHp: Infinity } as unknown as Enemy], c, shotNo); this.quietBee = false;
  }
  private quietBee = false;
  towerFire(tw: Tower, targets: Enemy[], c: CombatStats, shotNo: number, weak?: { zone: HitOpts['zone']; zoneUid: number }) {
    if (!this.quietBee) this.towerShotSfx(tw, shotNo >= 900 && !!c.secondary);
    const type = tw.data.damageType ?? 'sharp';
    const kind = tw.data.projectile ?? 'dart';
    const muzzle = { x: tw.x + Math.cos(tw.aim) * 18, y: tw.y - 14 + Math.sin(tw.aim) * 12 };
    // t106: Overload Core (+5% damage per level) is baked into the shot so projectiles,
    // splash, beams, and e2e_t106 (which wraps takeDamage and records `amount`) all see it.
    // t109: per-target residual (Routing + contracts) is applied in Enemy.takeDamage via hit.tower.
    const om = overloadMul(this.overload) * (1 + tw.buffs.totals.dmgPct); if (om !== 1) c = { ...c, damage: c.damage * om, specialDamage: c.specialDamage != null ? c.specialDamage * om : undefined };
    const crit = Math.random() < critChance(this.waves.index) + (c.critAdd ?? 0); if (crit) this.stats.crits++;
    const hit: HitOpts = { antiAir: tw.antiAir, ap: !!tw.data.armorPiercing || c.pierce >= 3, shred: c.armorShred, shieldBreak: c.shieldBreak, crit, tower: true, src: tw };
    if (weak) { hit.zone = weak.zone; hit.zoneUid = weak.zoneUid; } // t177 weakspots (possessed tower aimed by the player)
    // t103 element status + heavy-impact flag (Shatter); the tank's roof MG (secondary) carries neither
    { const el = tw.data.element2 && shotNo % 2 === 1 ? tw.data.element2 : tw.elem; if (el && c.status && shotNo < 900) { hit.elem = el; hit.elemDur = c.status; }
      // t105 proximity: every 3rd shot carries the adjacent ice / fire tower's element instead (combo setups)
      const pe = tw.prox?.elem; if (pe && shotNo < 900 && shotNo % PROX.stampEvery === 0) { hit.elem = pe; hit.elemDur = PROX.dur; this.stats.proxStamps++; } }
    if (type === 'explosive' || HEAVY_TOWERS.has(tw.data.id)) hit.heavy = shotNo < 900;
    if (shotNo < 900) { const up = hitUp(c, shotNo, !!tw.data.hitscan); if (up) hit.up = up; } // what its upgrades add
    if (c.knockback && shotNo < 900) hit.kb = c.knockback; // t106 Melon Mortar / Battle Tank shove (path distance)
    const dmg0 = c.damage * (crit ? CRIT.mul : 1);
    // Second weapon (shotNo >= 900: a roof gunner, a sister gun): bullets of its own, not the main gun's shell / rail / dart.
    if (shotNo >= 900 && c.secondary) {
      const lp = this.leadPoint(muzzle, targets[0], c.projectileSpeed ?? 1100), ang = Math.atan2(lp.y - muzzle.y, lp.x - muzzle.x);
      this.shoot({ kind: 'bullet', x: muzzle.x, y: muzzle.y, angle: ang, speed: c.projectileSpeed ?? 1100, damage: dmg0, type: 'ballistic', pierce: c.pierce, hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround, hit });
      return;
    }
    if (c.chain) { this.teslaChain(tw, targets[0], dmg0, c, hit); return; }
    if (c.devour != null) {
      for (const tgt of targets) if (!tgt.data.boss && tgt.maxHp <= c.devour && !tgt.data.children) {
        this.stats.devoured++;
        tgt.takeDamage(this, tgt.hp + tgt.shield + 9999, 'magic', tw, { ...hit, ap: true, shieldBreak: 99 });
        this.fx({ kind: 'text', x: tgt.x, y: tgt.y - 26, text: 'CHOMP!', color: '#c6ff6a', dur: 0.8 });
      } else tgt.takeDamage(this, dmg0, 'melee', tw, hit);
      for (const tgt of targets) this.fx({ kind: 'splat', x: tgt.x, y: tgt.y, r: 20, color: '#8fdc5a', dur: 0.3 });
      return;
    }
    if (tw.data.hitscan) {
      const sniper = tw.data.id === 'sniper_monkey';
      const beacon = tw.data.id === 'unsc_beacon';
      const rail = tw.data.id === 'unsc_rail';
      // Beacon: lock beam is drawn continuously from CombatTower.beamTo — only deal damage here.
      if (beacon) {
        for (const tgt of targets) this.beam(muzzle, tgt, dmg0, type, c.pierce, '#ffe9a0', 0, hit, { reach: dist(muzzle, tgt) + 40, silent: true });
        return;
      }
      // Rail Lance: keep acquire range, but the slug travels/pierces far across the map (cooler long streak).
      const col = sniper ? '#fff6d0' : tw.data.id === 'sunflower' ? '#ffd84a' : rail ? (tw.tier >= 2 ? '#c8f0ff' : tw.tier >= 1 ? '#9adfff' : '#7ec8ff') : '#ff4040';
      const w = sniper ? 2.2 : rail ? 5.5 + tw.tier * 2.2 : 2.5;
      const reach = rail ? 950 + tw.tier * 280 : sniper ? 4200 : undefined;
      const dur = rail ? 0.22 + tw.tier * 0.04 : 0.1;
      for (const tgt of targets) this.beam(muzzle, tgt, dmg0, type, c.pierce, col, w, hit, { reach, dur });
      return;
    }
    const tgt = targets[0], pool = c.poolDps && c.poolDur && c.poolR ? { r: c.poolR, dur: c.poolDur, dps: c.poolDps, by: tw, look: (hit.elem === 'burn' ? 'fire' : 'honey') as PoolLook } : undefined;
    const extra = { ...(pool ? { pool } : {}), ...(c.frag ? { frag: c.frag } : {}) };
    const special = c.specialRate && shotNo % Math.round(1 / c.specialRate) === 0;
    if (kind === 'glue') { this.fireAcid(tw, tgt, c, muzzle, dmg0, type, hit); return; }
    if (kind === 'bee') {
      const pSpeed = c.projectileSpeed ?? 220;
      const boxSpan = tw.tier === 0 ? 0 : tw.tier === 1 ? 14 : 22;
      const boxOff = boxSpan ? ((shotNo % (tw.tier + 1)) - tw.tier * 0.5) * (boxSpan * 2 / tw.tier) : 0;
      const sx = muzzle.x + boxOff, sy = muzzle.y - 6 - tw.tier * 3;
      const launchAng = Math.atan2(tgt.y - sy, tgt.x - sx) + (Math.random() - 0.5) * 0.7;
      const bee: ProjectileOpts = {
        kind: 'bee', x: sx, y: sy, angle: launchAng, speed: pSpeed,
        damage: dmg0, type, pierce: 1, splash: c.splash, homing: tgt,
        scale: 1 + tw.tier * 0.08, slow: c.slow, ...extra, hit, hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround, ...(tw.manual && !this.quietBee ? {} : { hive: tw }),
      };
      if (this.quietBee) { const p = new Projectile(bee); p.waiting = true; this.projectiles.push(p); } else this.shoot(bee, true);
      return;
    }
    if (kind === 'melon') {
      const lp = this.leadLob(tgt, 0.75, 0.5), n = c.shots ?? 1, ang = Math.atan2(lp.y - muzzle.y, lp.x - muzzle.x);
      for (let i = 0; i < n; i++) { // t105 Inferno Battery: a volley of melons spread across the lane
        const k = n > 1 ? (i - (n - 1) / 2) * 34 : 0, tx = lp.x - Math.sin(ang) * k, ty = lp.y + Math.cos(ang) * k;
        this.shoot({ kind, x: muzzle.x, y: muzzle.y, angle: 0, speed: 0, damage: dmg0, type: 'fire', pierce: 1, splash: c.splash, ...extra, hit: i ? { ...hit } : hit,
          lob: { tx, ty, dur: 0.75 + i * 0.06 } }, i === (n >> 1));
      }
      return;
    }
    if (kind === 'missile') { // t247 destroyer: up off the deck, over the top, down on where the target will be
      const n = c.shots ?? 1, deck = { x: tw.x, y: tw.y - 16 }, d = dist(deck, tgt), dur = Math.min(c.global ? MISSILE.maxFar : MISSILE.max, MISSILE.climb + d / (c.projectileSpeed ?? 700)), lp = this.leadLob(tgt, dur, dur), ang = Math.atan2(lp.y - deck.y, lp.x - deck.x);
      for (let i = 0; i < n; i++) {
        const k = i - (n - 1) / 2, side = k * MISSILE.apart;
        this.shoot({ kind, x: deck.x + k * 16, y: deck.y, angle: -Math.PI / 2, speed: 0, damage: dmg0, type, pierce: 1, splash: c.splash, slow: c.slow, ...extra, hit: i ? { ...hit } : hit, hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround, mark: tgt.alive ? tgt : null,
          lob: { tx: lp.x - Math.sin(ang) * side, ty: lp.y + Math.cos(ang) * side, dur: dur + i * MISSILE.gap, arc: Math.min(MISSILE.arcMax, MISSILE.arc + d * MISSILE.arcPerPx), up: true, off: { x: -Math.sin(ang) * side, y: Math.cos(ang) * side } } });
      }
      return;
    }
    const shots = c.shots ?? 1;
    // t104: lead the target (boomerangs curve and fixed-lane guns don't aim, so they keep the old aim)
    const pSpeed = c.projectileSpeed ?? 600;
    const lane = tw.manual ? null : tw.laneAim, aimAt = kind === 'boomerang' || lane != null ? tgt : this.leadPoint(muzzle, tgt, pSpeed);
    const base = (lane ?? Math.atan2(aimAt.y - muzzle.y, aimAt.x - muzzle.x)) + (kind === 'boomerang' ? -0.8 : 0);
    for (let i = 0; i < shots; i++) {
      const spread = shots > 1 ? (i - (shots - 1) / 2) * (kind === 'shuriken' ? 0.22 : kind === 'boomerang' ? 0.5 : 0.16) : 0;
      const pk = special ? 'gpea' : kind;
      (kind === 'boomerang' ? (o: ProjectileOpts) => { this.projectiles.push(new Projectile(o)); } : (o: ProjectileOpts) => this.shoot(o, Math.abs(i - (shots - 1) / 2) < 0.6))({
        kind: pk, x: muzzle.x, y: muzzle.y, angle: base + spread, speed: pSpeed,
        damage: (special ? c.specialDamage ?? c.damage : c.damage) * (crit ? CRIT.mul : 1), type: special ? 'explosive' : type, pierce: c.pierce,
        splash: special ? c.splash : kind === 'magic' || kind === 'flak' ? c.splash : c.blast || undefined, slow: c.slow, ...(!c.specialRate || special ? extra : {}),
        homing: kind === 'magic' || c.homing ? tgt : null, scale: special ? 1.8 : tw.data.id === 'arcane_obelisk' ? 2 : 1, hit,
        hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround,
      });
    }
  }
  /** Upgrade path: a ring of shots in every direction at once (guests see their own copy, like every projectile). */
  towerNova(tw: Tower, c: CombatStats) {
    const n = c.nova!, bomb = !!c.specialDamage, a0 = Math.random() * Math.PI * 2, om = overloadMul(this.overload) * (1 + tw.buffs.totals.dmgPct), hit: HitOpts = { antiAir: tw.antiAir, ap: c.pierce >= 3, tower: true, src: tw, up: hitUp(c, 1, false) };
    for (let i = 0; i < n; i++) this.projectiles.push(new Projectile({ kind: bomb ? 'gpea' : tw.data.projectile ?? 'dart', x: tw.x, y: tw.y - 14, angle: a0 + (i * Math.PI * 2) / n, speed: (c.projectileSpeed ?? 600) * 0.7, damage: (bomb ? c.specialDamage! : c.damage) * om,
      type: bomb ? 'explosive' : tw.data.damageType ?? 'sharp', pierce: c.pierce, splash: bomb ? c.splash : undefined, slow: c.slow, scale: 1.5, hit, hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround }));
    this.fx({ kind: 'ring', x: tw.x, y: tw.y, r: 70, color: tw.t.visual.glow ?? '#fff', dur: 0.5 }); this.towerShotSfx(tw);
  }
  /** Upgrade path: the first body a shot hits sends splinters flying. `not` = that body (it was hit already). */
  splinter(o: ProjectileOpts, x: number, y: number, not: Enemy | null) {
    const n = o.frag!, a0 = Math.random() * Math.PI * 2, kind = o.kind === 'melon' || o.kind === 'flak' || o.lob ? 'seed' : o.kind, { stun: _s, arc: _a, ...up } = o.hit?.up ?? {};
    for (let i = 0; i < n; i++) { const p = new Projectile({ kind, x, y, angle: a0 + (i * Math.PI * 2) / n + (Math.random() - 0.5) * 0.3, speed: FRAG.speed, damage: o.damage * FRAG.k, type: o.type, pierce: 1, scale: 0.7, hit: { ...o.hit, kb: 0, up }, hitsAir: o.hitsAir, hitsGround: o.hitsGround, not }); p.life = FRAG.life; p.owner = this.curOwner; p.fxSplinter = true; this.projectiles.push(p); }
  }
  /** Upgrade path (Quartermaster): the best discount one of the owner's depots gives a tower standing here. */
  discountAt(t: { x: number; y: number; owner: number }): number {
    let d = 0; for (const o of this.towers) if (o !== t && o.alive && !o.disabled && o.owner === t.owner && o.t.farm?.disc && dist(o, t) <= (o.t.farm.discR ?? 0)) d = Math.max(d, o.t.farm.disc);
    return d;
  }
  /** Credits a player holds (co-op: each has a wallet of their own; Sync sets this). */
  holds: (pid: number) => number = () => this.res.credits;
  // ------------------------------------------------------------------ t104 predictive aiming
  /** Lead finite-speed shots (false = old aim-at-current-position; test/sim toggle). */
  leadAim = true;
  /** Aim point for a projectile of `speed` px/s fired from `from` at `e`: iterate time-of-flight -> predicted path position. */
  leadPoint(from: Vec, e: Enemy, speed: number): Vec {
    const real = typeof (e as Partial<Enemy>).predict === 'function';
    if (!this.leadAim || !real || !(speed > 0) || !e.alive) return { x: e.x, y: e.y };
    let p: Vec = { x: e.x, y: e.y };
    for (let i = 0; i < 4; i++) p = e.predict(this, Math.min(2.5, dist(from, p) / speed));
    return p;
  }
  /** Landing point for a lobbed shot that lands after `dur` s (old behaviour: crude heading guess `oldK` s ahead). */
  leadLob(e: Enemy, dur: number, oldK: number): Vec {
    if (this.leadAim && typeof (e as Partial<Enemy>).predict === 'function') return e.predict(this, dur);
    return { x: e.x + Math.cos(e.ang) * e.data.speed * oldK, y: e.y + Math.sin(e.ang) * e.data.speed * oldK };
  }
  private shoot(o: ProjectileOpts, aimed = true) { this.stats.projShots++; if (aimed) this.stats.projAimShots++; this.projectiles.push(new Projectile({ ...o, track: true, aimed })); }
  // ------------------------------------------------------------------ first-person possession (t37)
  /** Every tower / unit currently possessed (any player). */
  possessed(): (Tower | Unit | Enemy)[] { return [...this.towers.filter((t) => t.alive && t.manual), ...this.units.filter((u) => u.alive && u.manual), ...this.enemies.filter((e) => e.alive && e.manual)]; }
  /** Take (ctl) or release (null) manual control of one of YOUR towers / units. Networked in co-op (Sync G_METHODS). */
  possessCtl(o: Tower | Unit | Enemy, ctl: ManualCtl | null): boolean {
    if (!o || !o.alive) return false;
    const pid = this.actingPid ?? 0;
    if (ctl) {
      for (const k of ['mx', 'my', 'mz', 'aim', 'ab', 'ab2', 'ab3', 'far'] as const) if (ctl[k] != null && !Number.isFinite(ctl[k])) return false; // from a broken or tampered client
      if (ctl.eyes && !(Number.isFinite(ctl.eyes[0]) && Number.isFinite(ctl.eyes[1]))) delete ctl.eyes;
      if (o instanceof Tower && !o.t.combat) return false;
      if (o.possessedBy >= 0 && o.possessedBy !== pid) return false;
      if (!o.manual && o instanceof Enemy) this.overrun?.handOver?.(o);
      if (!o.manual && o instanceof Enemy) Object.assign(o.ov, { ab: ctl.ab, ab2: ctl.ab2, ab3: ctl.ab3 }); // t211: back from the map: the presses start counting anew, none goes off by itself
      if (o instanceof Unit) o.holdFire = false;
      if (o instanceof Unit && o.manual?.auto) this.melee.rest(o); // you take over from the autopilot: no blow of its own is still on the way
      if (!o.manual || o.manual.auto) { this.stats.possessions++; this.bus.emit('possess', { on: true, pid }); }
      o.manual = { ...ctl, pid }; o.possessedBy = pid;
      if (o instanceof Unit) o.squad.manual = true;
      if (o instanceof Unit || (o instanceof Enemy && o.stunT <= 0)) { // t240: a guest's monster too: its bites landed where the host thought it was, metres off
        // t199: a co-op guest walks on the guest's own machine, where the walls are; walking a second copy here let it drift through them and then snap the guest there
        const at = ctl.at;
        if (at && !this.isClient && pid !== 0 && !(o instanceof Enemy && o.chu) && Number.isFinite(at[0]) && Number.isFinite(at[1]) && Math.hypot(at[0] - o.x, at[1] - o.y) < 60 && (o instanceof Unit && o.data.flies ? this.inAir(at[0], at[1]) : this.walkable(at[0], at[1], o.x, o.y))) { o.x = at[0]; o.y = at[1]; }
      }
    } else {
      if (o instanceof Unit && o.manual) { o.aimed = o.manual.aim; o.aimedT = this.time; o.lampOff = o.manual.lamp === false; } // it keeps facing that way, flashlight as it was
      o.manual = null; o.possessedBy = -1;
      if (o instanceof Enemy) this.overrun?.handOver?.(o);
      if (o instanceof Unit) { o.squad.manual = false; o.squad.rally = { x: o.x, y: o.y }; o.holdFire = !!this.overrun && pid < 10; } // t211: no free auto-aim while you look at the map; the autopilot (overrun/autopilot.ts) takes it from here
    }
    return true;
  }
  /** t199: extra rule for the trooper you play in first person (walls as drawn, drops, deep water), checked on every small step. */
  footRule: ((u: Unit, x0: number, y0: number, x1: number, y1: number) => boolean) | null = null;
  /** t257: an aircraft may be anywhere over the map. */
  inAir(x: number, y: number) { return x > 12 && y > 12 && x < this.map.width - 12 && y < this.map.height - 12; }
  /** Can a possessed troop stand here? Inside the map, off rocks/logs, towers and buildings. */
  walkable(x: number, y: number, fx?: number, fy?: number, climb = false): boolean {
    if (x < 12 || y < 12 || x > this.map.width - 12 || y > this.map.height - 12) return false;
    if (this.overrun && this.isWaterAt(x, y)) return false; // t78: Overrun is fought on foot / wheels — no wading into the sea
    if (climb) return true; // Worm Swarm climbs over barricades, rocks, and low cover while staying on land
    // t108: solids in metres, matching what first person draws (see SOLID_M); boxes for the HQ keep / pads
    const k = 1 / (this.map.mpp ?? 0.05);
    for (const o of this.obstacles) if (o.alive) { const r = ((o.kind === 'rock' ? SOLID_M.rock : SOLID_M.log) + BODY_M) * k; if ((o.x - x) ** 2 + (o.y - y) ** 2 < r * r) return false; }
    for (const t of this.towers) if (t.alive) { const r = ((TOWER_SOLID_M[t.data.id] ?? SOLID_M.tower) + BODY_M) * k; const d = (t.x - x) ** 2 + (t.y - y) ** 2; if (d < r * r && (fx == null || fy == null || d <= (t.x - fx) ** 2 + (t.y - fy) ** 2)) return false; } // t236: whoever stands where one goes up may walk out of it
    for (const b of this.buildings) if (b.alive) { // t213: someone standing where a building goes up may walk out of it
      const ov = !!this.overrun, d = buildingDepthM(b, ov, (x - b.x) / k, (y - b.y) / k); if (d > 0 && (fx == null || fy == null || d >= buildingDepthM(b, ov, (fx - b.x) / k, (fy - b.y) / k) - 1e-6)) return false; }
    // t101b: parked Raider Buggies / Bulwark Scorpions are solid. A body already overlapping one (spawned / just stepped out) may only move outward.
    if (this.parked.length) { const d = this.parkedDepth(x, y); if (d > 0 && (fx == null || fy == null || d >= this.parkedDepth(fx, fy) - 1e-6)) return false; }
    // t123: OSM buildings first person draws (ruin walls, magazine, battery, park hall, pavilion posts) — same "only outward" rule
    if (this.map.blocks?.length) { const d = this.blocks.depth(x, y); if (d > 0 && (fx == null || fy == null || d >= this.blocks.depth(fx, fy) - 1e-6)) return false; }
    return true;
  }
  /** t101b: how deep (metres) a point sits inside the nearest parked vehicle's footprint (oriented box grown by a body radius); <= 0 = outside. */
  parkedDepth(x: number, y: number): number {
    const mpp = this.map.mpp ?? 0.05; let best = 0;
    for (const p of this.parked) {
      const f = PARKED_FOOT[p.kind] ?? PARKED_FOOT.warthog, dx = (x - p.x) * mpp, dy = (y - p.y) * mpp;
      if (dx * dx + dy * dy > 64) continue;
      const c = Math.cos(p.ang), s = Math.sin(p.ang), lx = Math.abs(dx * c + dy * s), ly = Math.abs(-dx * s + dy * c);
      const d = Math.min(f[0] + BODY_M - lx, f[1] + BODY_M - ly); if (d > best) best = d;
    }
    return best;
  }
  // ------------------------------------------------------------------ t80: parked world vehicles
  park(kind: string, x: number, y: number, ang = 0, hp = 1): ParkedVeh {
    const p = { id: ++this.parkN, kind, x, y, ang, hp }; this.parked.push(p); return p;
  }
  /** Nearest parked vehicle within BOARD_M metres of a unit (or null). */
  nearParked(u: Vec, m = BOARD_M): ParkedVeh | null {
    const r = m / (this.map.mpp ?? 0.05); let best: ParkedVeh | null = null, bd = r * r;
    for (const p of this.parked) { const d = (p.x - u.x) ** 2 + (p.y - u.y) ** 2; if (d <= bd) { bd = d; best = p; } }
    return best;
  }
  /** Climb into the nearest parked Raider Buggy / Bulwark Scorpion, or step out of the one you drive (leaving it parked).
   *  The trooper's own Unit becomes the vehicle (same uid, so first person / co-op possession follow it). Networked (Sync G_METHODS). */
  toggleVehicle(u: Unit): boolean {
    if (!u || !u.alive || !(u instanceof Unit) || u.isWorker) return false;
    if (this.isClient && !this.syncing) return false;
    const mpp = this.map.mpp ?? 0.05, ov = this.overrun as unknown as { vehicleSwap?(u: Unit, on: boolean): void } | null;
    if (u.onFoot) { // step out: the vehicle stays where it is
      const vd = u.data, keep = u.health.frac, of = u.onFoot, ang = Math.atan2(u.manual?.my ?? 0, u.manual?.mx ?? 1);
      this.park(vd.id, u.x, u.y, u.manual ? u.manual.aim : ang, Math.max(0.05, keep));
      this.swapData(u, of.data); u.hpMul = of.hpMul; u.armorMax = of.armorMax; u.ovDmg = of.ovDmg; u.onFoot = null;
      u.resyncTier(this); u.health.hp = Math.max(1, u.health.max * of.frac);
      const side = (u.manual ? u.manual.aim : 0) + Math.PI / 2, d = 3.6 / mpp;
      for (const k of [1, -1, 2, -2]) { const nx = u.x + Math.cos(side) * d * Math.sign(k) * Math.abs(k), ny = u.y + Math.sin(side) * d * Math.sign(k) * Math.abs(k); if (this.walkable(nx, ny)) { u.x = nx; u.y = ny; break; } }
      ov?.vehicleSwap?.(u, false);
      this.fx({ kind: 'dust', x: u.x, y: u.y, r: 20, color: '#e8d8b0', dur: 0.35 }); this.sfx('command', u.x, u.y);
      this.bus.emit('vehicle', { on: false, uid: u.uid, kind: vd.id });
      return true;
    }
    if (u.data.vehicle) return false;
    const p = this.nearParked(u); if (!p) return false;
    const vd = unitById(p.kind); if (!vd) return false;
    // a trooper from a multi-man squad drives off on his own (the rest of the squad stays a squad)
    const old = u.squad;
    if (old.units.filter((x) => x.alive).length > 1) {
      const sq = new Squad(u.data, { x: u.x, y: u.y }); sq.owner = old.owner; sq.stance = old.stance; sq.targeting = old.targeting; sq.manual = old.manual;
      old.units = old.units.filter((x) => x !== u); old.manual = false; old.rally = old.center;
      (u as unknown as { squad: Squad; index: number }).squad = sq; (u as unknown as { index: number }).index = 0; sq.units.push(u); this.squads.push(sq);
    }
    u.onFoot = { data: u.data, frac: u.health.frac, hpMul: u.hpMul, armorMax: u.armorMax, ovDmg: u.ovDmg };
    if (u.garrison) gLeave(u.garrison, u);
    this.swapData(u, vd); u.hpMul = 1; u.armorMax = Infinity; u.ovDmg = 1;
    ov?.vehicleSwap?.(u, true);
    u.resyncTier(this); u.health.hp = Math.max(1, u.health.max * p.hp);
    u.x = p.x; u.y = p.y; u.dropT = 0;
    this.parked = this.parked.filter((x) => x !== p);
    this.fx({ kind: 'ring', x: u.x, y: u.y, r: 34, color: '#7fe8ff', dur: 0.5 }); this.sfx('command', u.x, u.y);
    this.bus.emit('vehicle', { on: true, uid: u.uid, kind: vd.id });
    return true;
  }
  /** Change a unit's (and its own squad's) unit type in place — keeps uid, owner, possession. */
  swapData(u: Unit, d: Unit['data']) {
    (u as unknown as { data: Unit['data'] }).data = d;
    if (u.squad.units.every((x) => x === u || !x.alive)) (u.squad as unknown as { data: Unit['data'] }).data = d;
  }
  /** The first enemy along a top-down ray (manual swings), within 40° of where you look: never beside or behind you. */
  private rayEnemy(from: Vec, ang: number, len: number, antiAir: boolean, pad = 4): Enemy | null {
    const ca = Math.cos(ang), sa = Math.sin(ang), to = { x: from.x + ca * len, y: from.y + sa * len }, K = this.slim;
    let best: Enemy | null = null, bd = Infinity;
    for (const e of this.enemies) if (e.alive && (!e.data.air || antiAir) && (e.x - from.x) * ca + (e.y - from.y) * sa > dist(e, from) * 0.766 && segDist(e, from, to) < (e.data.radius + pad) * K) { const d = dist2(e, from); if (d < bd) { bd = d; best = e; } }
    return best;
  }
  /** t209: a shot with nobody under the crosshair flies on, but it isn't an aimbot: it stops where the crosshair meets the ground or a
   *  wall, and only hits a body it really passes through on the way. */
  private freeShot(p: Projectile, m: ManualCtl, range: number, by: Vec) {
    if (!m.skim) return; const o = p.o; o.live = [m.skim[0], Math.min(range, m.skim[1])]; o.tight = this.slim;
    if (o.kind === 'boomerang') { this.curveTo(p, Math.min(range, m.skim[2])); if (m.skim[1] < 0) o.live = [1e9, 0]; else delete o.live; return; } // it curves: only a throw into the sky is a miss for sure
    p.startAt(by.x + Math.cos(p.angle) * 14, by.y + Math.sin(p.angle) * 14);
    if (o.kind === 'bee') { o.homing = null; o.seek = 0; p.angle = m.aim; p.vx = Math.cos(m.aim) * o.speed; p.vy = Math.sin(m.aim) * o.speed; } // nobody to chase: it flies where you point
    const end = Math.min(range, m.skim[2]); if (end - o.live[1] > 16) o.burst = false; // ended up in the air or high on a wall
    if (m.reach != null && end >= m.reach - 8 && !o.burst && o.splash && (o.type === 'explosive' || o.type === 'fire')) o.wall = true; // it still goes off against that wall
    p.life = Math.min(p.life, Math.max(20, end) / Math.max(1, o.speed));
  }
  /** t211: a shot at the bug under the crosshair is for that bug: the ones beside the line are only hit if it touches them as drawn. */
  private aimedShot(p: Projectile, tgt: Enemy) { const o = p.o; o.tight = this.slim; if (o.kind === 'boomerang') { this.curveTo(p, dist(p, tgt)); return; } // a glaive cuts all along its curve
    if (o.aimed !== false) o.mark = tgt; if (o.kind === 'bee') o.seek = 3 / (this.map.mpp ?? 0.05); }
  /** t211: throw a glaive wide by just enough that its curve crosses the line of sight at the distance aimed at. */
  private curveTo(p: Projectile, d: number) { const R = p.o.speed / BOOM_TURN; p.angle += 0.8 - Math.asin(Math.min(1, d / (2 * R))); }
  /** How much narrower than the 2D game's hit circles bodies are drawn in first person (the big maps have few px per metre). */
  private get slim() { return Math.min(1, 0.05 / (this.map.mpp ?? 0.05)); }
  /** A possessed tower pulls the trigger: its own projectile / damage / rate, aimed by the player. */
  manualTowerFire(tw: Tower, c: CombatStats, shotNo: number) {
    const kit = MANUAL_KIT[tw.data.id];
    if (kit) c = { ...c, damage: c.damage * (kit.dmg ?? 1), pierce: (c.pierce ?? 1) + (kit.pierce ?? 0), splash: kit.splash ? Math.max(c.splash ?? 0, kit.splash) : c.splash };
    const m = tw.manual!, range = tw.reach, antiAir = tw.antiAir || (tw.data.hitsAir ?? true);
    const reach = m.reach ?? Infinity; // t137: the first wall along the crosshair (first person)
    let tgt = m.target && m.target.alive && dist(m.target, tw) <= Math.min(range * 1.25, reach) + m.target.data.radius ? m.target : null;
    if (!tgt && m.assist !== 0 && (tw.data.hitscan || c.chain || c.devour != null)) tgt = this.rayEnemy({ x: tw.x, y: tw.y }, m.aim, Math.min(range * 1.1, reach, m.assist ?? Infinity), antiAir, 10);
    const own = this.ownShot(m); if (own) { this.stats.manualShots++; this.manualTgt = tgt ?? this.manualTgt; } // t211: the screen clears it once shown; a miss later in the same slow frame doesn't hide a kill
    const direct = !!tgt && tgt === m.target;
    const c2: CombatStats = direct ? { ...c, damage: c.damage * MANUAL_BONUS, specialDamage: c.specialDamage != null ? c.specialDamage * MANUAL_BONUS : undefined } : c;
    if (!tgt) {
      const lobs = tw.data.projectile === 'melon' || tw.data.projectile === 'glue' || tw.data.projectile === 'missile', far = lobs && m.skim ? Math.max(3 / (this.map.mpp ?? 0.05), Math.min(range, m.skim[2])) : Math.min(range, tw.range(c.range)); // t211: a lob lands where you point
      const ex = tw.x + Math.cos(m.aim) * far, ey = tw.y + Math.sin(m.aim) * far;
      if (tw.data.hitscan || c.chain || c.devour != null) { this.fx({ kind: 'beam', x: tw.x, y: tw.y - 14, x2: ex, y2: ey, color: '#ffe08a', width: 2, dur: 0.08, shot: true }); this.towerShotSfx(tw); return; }
      // a free shot down the crosshair: fake 'target' at the aim point (projectiles fly on and can still hit)
      tgt = { x: ex, y: ey, ang: m.aim, alive: false, data: { speed: 0, boss: false, radius: 0 }, maxHp: Infinity } as unknown as Enemy;
    }
    if (direct && own) this.stats.manualHits++;
    const n0 = this.projectiles.length;
    this.towerFire(tw, [tgt], c2, shotNo, direct && m.zone && tgt ? { zone: m.zone, zoneUid: tgt.uid } : undefined);
    if (direct && tw.data.projectile === 'bee') for (const p of this.projectiles) if (p.waiting && p.o.hive === tw) { p.o.homing = p.o.mark = tgt; p.o.seek = 3 / (this.map.mpp ?? 0.05); p.waiting = false; } // t216: the whole cloud goes where you point
    if (m.skim) for (const p of this.projectiles.slice(n0)) if (!p.o.lob) { if (direct) this.aimedShot(p, tgt); else this.freeShot(p, m, Math.min(range, reach), tw); }
  }
  /** Fired by the player at this screen? */
  private ownShot(m: ManualCtl) { return (m.pid ?? this.localPid) === this.localPid; }
  /** A possessed troop fires its own weapon down the crosshair. */
  manualUnitAttack(u: Unit, t: UnitTier) {
    const kit = MANUAL_KIT[u.data.id];
    if (kit) t = kitTier(t, kit);
    // t176: in Overrun / Survival / Hive Rounds the survivor's own gun hits much harder (TD balance untouched)
    if (this.overrun) { const r = this.overrun.rounds, k = r?.active(u) ? FP_DMG_ROUNDS : (FP_DMG[t.weapon.projectile === 'rocket' ? u.data.id + '_rocket' : u.data.id] ?? FP_DMG_DEFAULT) * (!r ? 1 : u.data.id === 'musketeer' || u.data.id === 'monkey_soldier' ? FP_DMG_HEAVY : FP_DMG_OWN); t = { ...t, stats: { ...t.stats, damage: t.stats.damage * k } }; }
    const m = u.manual!, own = this.ownShot(m), w = t.weapon, rocket = w.projectile === 'rocket', range = u.range(this, rocket ? t.stats.range : undefined), antiAir = !!w.antiAir || !!w.hitsAir, reach = m.reach ?? Infinity; // t137: walls stop shots
    let tgt = m.target && m.target.alive && dist(m.target, u) <= Math.min(range * 1.3, reach) + m.target.data.radius ? m.target : null;
    const direct = !!tgt;
    if (!tgt && m.assist !== 0 && !this.overrun?.rounds?.active(u) && (t.stats.range < 60 || w.hitscan)) tgt = this.rayEnemy(u, m.aim, Math.min(Math.max(range, 40) * 1.1, reach + 4, (m.assist ?? Infinity) + 4), antiAir, t.stats.range < 60 ? 18 : 8);
    if (own) { this.stats.manualShots++; this.manualTgt = tgt ?? this.manualTgt; } // t197: an AI squadmate's shots aren't this screen's (t296: nor are a friend's: your gun flashed, kicked and banged when they fired)
    if (tgt) {
      if (direct && own) this.stats.manualHits++;
      this.shotWeak = direct && m.zone && tgt === m.target ? { zone: m.zone, zoneUid: tgt.uid } : null; // t177 weakspots
      const n0 = this.projectiles.length; this.unitAttack(u, tgt, t, direct ? MANUAL_BONUS : 1); this.shotWeak = null;
      if (direct && m.skim) for (const p of this.projectiles.slice(n0)) this.aimedShot(p, tgt);
      return;
    }
    if (t.stats.range < 60) { this.fx({ kind: 'text', x: u.x + Math.cos(m.aim) * 20, y: u.y - 12, text: '⚔', color: '#fff', dur: 0.2 }); return; }
    const from = u.data.flies ? this.noseOf(u, m.aim) : this.rifleOf(u, m.aim);
    this.unitShotSfx(u, w, true); // a teammate's free shot down their crosshair is heard too
    if (w.hitscan) { this.fx({ kind: 'beam', x: from.x, y: from.y, x2: u.x + Math.cos(m.aim) * range, y2: u.y + Math.sin(m.aim) * range, color: '#ffe08a', width: 1.5, dur: 0.08, shot: true }); return; }
    const crit = Math.random() < 0.08, dmg = t.stats.damage * u.dmgMul * (crit ? 2 : 1) * (this.armory.has('servos') ? 1 + ARMORY_FX.servosDmg : 1);
    const pr = new Projectile({ kind: w.projectile ?? 'bullet', x: u.x, y: m.skim ? u.y : u.y - 10, angle: m.aim, speed: rocket ? ROCKET.speed : 800, damage: dmg, type: w.type, pierce: 1 + u.pkPierce, splash: w.splash, hitsAir: w.hitsAir,
      hit: { antiAir: !!w.antiAir, ap: !!w.armorPiercing || this.armory.has('ap'), src: u, crit, fp: true }, burst: kit?.burst || rocket });
    if (pr.o.burst) pr.life = Math.max(40, Math.min(range, reach)) / pr.o.speed; // the shell lands where the crosshair meets the ground / wall
    this.freeShot(pr, m, Math.min(range, reach), u);
    this.projectiles.push(pr);
  }
  /** Tesla Coil: lightning jumps target -> nearest unhit enemy (80% damage per jump). */
  teslaChain(tw: Tower, first: Enemy, dmg: number, c: CombatStats, hit: HitOpts) {
    let from: Vec = { x: tw.x, y: tw.y - 40 }, cur: Enemy | null = first;
    const done = new Set<Enemy>();
    for (let j = 0; j <= (c.chain ?? 0) && cur; j++) {
      done.add(cur);
      cur.takeDamage(this, dmg, 'energy', tw, hit);
      if (c.slow) { cur.slowAmt = Math.max(cur.slowAmt, c.slow); cur.slowT = 0.5; cur.markSlow(this); }
      this.fx({ kind: 'beam', x: from.x, y: from.y, x2: cur.x, y2: cur.y, color: '#9fe7ff', width: j ? 2.5 : 4, dur: 0.12, jag: 1 } as Effect);
      if (j) this.stats.chain++;
      from = cur; dmg *= 0.8;
      let best: Enemy | null = null, bd = 120 * 120;
      for (const e of this.enemies) if (e.alive && !done.has(e) && (!e.data.air || hit.antiAir)) { const d = dist2(e, from); if (d < bd) { bd = d; best = e; } }
      cur = best;
    }
  }
  beam(from: Vec, tgt: Enemy, dmg: number, type: DamageType, pierce: number, color: string, width: number, hit?: HitOpts, opts?: { reach?: number; dur?: number; silent?: boolean }) {
    // hitscan: hit target + up to (pierce-1) enemies along the line (reach can exceed lock range for long rail streaks)
    const ang = Math.atan2(tgt.y - from.y, tgt.x - from.x);
    const len = Math.max(dist(from, tgt) + 40, opts?.reach ?? (dist(from, tgt) + 60));
    const ex = from.x + Math.cos(ang) * len, ey = from.y + Math.sin(ang) * len;
    const K = (hit?.src as Unit | Tower | undefined)?.manual?.skim ? this.slim : 0; // t211: a player's own shot: the one under the crosshair, and with a piercing round whoever it really goes through
    const hits = this.enemies.filter((e) => e.alive && (!e.data.air || hit?.antiAir) && (!K || pierce > 1 || e === tgt) && segDist(e, from, { x: ex, y: ey }) < (e.data.radius + 4) * (K || 1))
      .sort((a, b) => dist2(a, from) - dist2(b, from)).slice(0, pierce);
    if (!hits.includes(tgt) && tgt.alive) hits.unshift(tgt);
    for (const e of hits) e.takeDamage(this, dmg, type, from, hit);
    if (!opts?.silent && width > 0) { const struck = hits[0] ?? tgt; this.fx({ kind: 'beam', x: from.x, y: from.y, x2: ex, y2: ey, color, width, dur: opts?.dur ?? 0.1, shot: true, ix: struck.x, iy: struck.y }); }
  }
  /** Versus host controller (cards, threat energy, spells, telegraphs, Boss Push); null otherwise. */
  versus: { update(g: Game, dt: number): void } | null = null;
  /** t78 Overrun (first-person PvEvP survival). Null in every other mode. */
  overrun: { me?: { unit?: Unit | null; enemy?: Enemy | null } | null; unitBody?(u: Unit): number; /** t258: the turrets woke it: false = not now */ /** t275 */ dragons?: { begin(e: Enemy): void }; callLeviathan?(): boolean; rounds?: import("../overrun/Rounds").Rounds; hiveRounds?: boolean; /** t291 */ fog?: import('./fogRound').FogRound; stations?: { x: number; y: number }[]; uplink?: { at: { x: number; y: number } | null }; update(g: Game, dt: number): void; stepMonster(g: Game, e: Enemy, dt: number): void; px?(m: number): number; placeOk?(id: string, at: Vec): boolean; charmable?(e: Enemy): boolean; onCharmed?(e: Enemy): void; stepCharmed?(g: Game, e: Enemy, dt: number): void; prey?(e: Enemy, aim: number): unknown; bodyM(e: Enemy): number; botUnit?(u: Unit): boolean; levelStep?(x0: number, y0: number, x: number, y: number): boolean; spawnMob?(id: string, at: Vec, hpMul: number, biteK?: number, pay?: number): Enemy; /** t246 */ landNear?(p: Vec): Vec; shipDown?(e: Enemy, aboard: number): void; recycleMob?(e: Enemy): void; nearest?(e: Enemy): Unit | null; phoneHost?: boolean; powers?: import('../overrun/powers').Powers; canSee(a: Vec, b: Vec, ha?: number, hb?: number): boolean; onHit?(e: Enemy, src: unknown, hit?: HitOpts, from?: Vec): void;
    /** t176: integrate bullet pushback on a hunting monster. */
    pushStep?(g: Game, e: Enemy, dt: number): void; handOver?(e: Enemy): void; choked?(u: Unit): void; player?(pid: number): { hurtT: number; bot?: boolean } | null; foeHit?(n: number, e?: Enemy | null): number; /** t299 */ blow?(u: Unit, e?: Enemy | null): number; tamed?(e: Enemy): boolean; layerPopped?(e: Enemy, was: { id: string }): void; balloons?: import("../overrun/balloons").Balloons; registerSplitChild?(e: Enemy, parent?: Enemy): void } | null = null;
  /** Owner (player id) of whatever is currently firing (towers / units / projectiles / MAC). */
  curOwner = -1;
  private comboT = 0;
  /** Co-op synergy: an explosion on enemies an ALLY slowed/glued in the last 2.5 s gets +20% AoE. */
  comboMul(x: number, y: number, r: number): number {
    if (this.mode !== 'coop') return 1;
    for (const e of this.enemies) if (e.alive && e.slowBy >= 0 && e.slowBy !== this.curOwner && this.time - e.slowAt < 2.5 && dist2(e, { x, y }) <= (r + e.data.radius) ** 2) {
      this.stats.combos++;
      if (this.time - this.comboT > 0.4) { this.comboT = this.time; this.fx({ kind: 'text', x, y: y - 40, text: 'COMBO! +20% AoE', color: '#ffd84a', dur: 1.1 }); this.netHook.onCombo?.(x, y); }
      return 1.2;
    }
    return 1;
  }
  /** t45: lingering acid puddles (Glue Slinger) - corrode + slow whatever crosses them, ticking every 0.5 s. */
  acidPools: { x: number; y: number; r: number; t: number; dur: number; dps: number; slow?: number; type: DamageType; hit?: HitOpts; acc: number; /** burning ground / honey (upgrade paths); none = acid */ look?: PoolLook; by?: Tower }[] = [];
  acidPool(x: number, y: number, p: { r: number; dur: number; dps: number; look?: PoolLook; by?: Tower }, slow: number | undefined, type: DamageType, hit?: HitOpts) {
    if (p.by) { // burning ground of one tower doesn't pile up: a new patch on an old one keeps it alight
      const old = this.acidPools.find((q) => q.by === p.by && dist2(q, { x, y }) < (q.r * 0.7) ** 2); if (old) { old.t = Math.min(old.t, 0.2); old.dps = p.dps; return; }
      this.acidPools.push({ x, y, r: p.r, t: 0, dur: p.dur, dps: p.dps, slow, type: p.look === 'fire' ? 'fire' : 'magic', hit: hit ? { src: hit.src, tower: true, antiAir: false, ap: true } : undefined, acc: 0, look: p.look, by: p.by });
      if (this.acidPools.length > 60) this.acidPools.shift(); return;
    }
    if (this.acidPools.length > 40) this.acidPools.shift();
    this.acidPools.push({ x, y, r: p.r, t: 0, dur: p.dur, dps: p.dps, slow, type, hit: hit ? { ...hit, crit: false } : undefined, acc: 0 });
  }
  /** t202 Futuristic Beekeeper: drifting amber smoke. Towers and troops it touches attack slower for `last` s, refreshed while they stay in it.
   *  t240: they also walk slower, cannot heal and lose `burn` of their full health a second. `by` = who laid it. */
  smokeClouds: { x: number; y: number; r: number; t: number; dur: number; last: number; slow: number; acc: number; burn: number; by?: Enemy; /** t236: from a charmed Beekeeper: it slows the hive */ mine?: boolean }[] = [];
  smokeCloud(x: number, y: number, r: number, dur: number, last: number, slow: number, mine = false, by?: Enemy) {
    if (by && !mine) this.veils.lay(x, y, by); // t286
    const burn = mine ? SMOKE.mineBurn : by && by.turnedBy >= 0 ? SMOKE.burn : by?.hunt ? SMOKE.wildBurn : SMOKE.laneBurn;
    if (by) {
      const own = this.smokeClouds.filter((c) => c.by === by && c.dur - c.t > 1.3), old = own.find((c) => dist2(c, { x, y }) < (r * SMOKE.join) ** 2);
      if (old) { old.dur = old.t + dur; return; }
      if (own.length >= SMOKE.max) own[0].dur = own[0].t + 1.3; // the oldest drifts away
    }
    if (this.smokeClouds.length > 24) this.smokeClouds.shift();
    this.smokeClouds.push({ x, y, r, t: 0, dur, last, slow, acc: 1, mine, by, burn });
  }
  /** t217: the Weaver's webs in the air and the prey they hold. */
  webs = new Webs(this);
  /** t244: Bramblehead's paths, barriers and balloon bombs. */
  vines = new Vines(this);
  /** t265: Mender Beetles' pulses. */
  menders = new Menders(this);
  /** t286: the thick heart of a Beekeeper's smoke, and who is hidden in it. */
  veils = new Veils(this);
  /** t269: Boulder Armadillos: their shell and their roll. */
  rollers = new Rollers(this); /** t289 */ chupas = new Chupas(this); /** t300 */ diggers = new Diggers(this); /** t272 */ drakes = new Drakes(this);
  /** t270: the Mirror Stalker: a player's double that moves only while they look away. */
  mirrors = new Mirrors(this);
  /** t268: one bonus out of three after every fifth wave */
  readonly picks = new Picks(this);
  pickBonus(id: string) { return this.picks.take(id); }
  /** t246: dropships and what is left of them. */
  rifts = new Rifts(this);
  /** t258: the feet of the Hive Leviathan, and the turrets that wake it. */
  levi = new Leviathans(this);
  /** What one of these pays right now. */
  troopBounty(id: string) { return ENEMIES[id].bounty * this.bountyMul; }
  private chokeT = 0;
  private tickSmoke(dt: number) {
    let any = false;
    for (const o of this.towers) { if (o.smokedT > 0) { o.smokedT -= dt; any = true; } o.health.foul = o.smokedT > 0; }
    for (const o of this.units) { if (o.smokedT > 0) { o.smokedT -= dt; any = true; } o.health.foul = o.smokedT > 0; }
    if (any && !this.isClient && (this.chokeT += dt) >= 0.5) { // twice a second; however many clouds, once
      const t = this.chokeT; this.chokeT = 0;
      for (const o of this.towers) if (o.smokedT > 0 && o.alive && !o.disabled) o.takeDamage(this, o.health.max * o.smokeBurn * t);
      for (const o of this.units) if (o.smokedT > 0) { if (o.smoker) { o.lastFoe = o.smoker; o.foeAt = this.time; } if (o.choke(this, o.smokeBurn * t) > 0) this.overrun?.choked?.(o); }
    }
    if (!this.smokeClouds.length) return;
    for (const c of this.smokeClouds) {
      c.t += dt; c.acc += dt; if (c.acc < 0.25) continue; const gone = Math.min(0.25, c.acc); c.acc = 0;
      const r = c.r * Math.min(1, 0.4 + c.t * 1.2), hit = (o: Tower | Unit) => {
        if (!o.alive || dist2(o, c) > r * r || (o instanceof Unit && this.time < o.safeUntil)) return;
        const fresh = o.smokedT <= 0; if (fresh) this.fx({ kind: 'text', x: o.x, y: o.y - 34, text: `💨 -${Math.round(c.slow * 100)}% · no healing`, color: '#e9c98a', dur: 1.1 });
        o.smokedT = c.last; o.smokeSlow = c.slow; o.smokeBurn = fresh ? c.burn : Math.max(o.smokeBurn, c.burn); o.health.foul = true; if (o instanceof Unit) o.smoker = c.by ?? null;
      };
      if (c.mine) { if (!this.isClient) for (const e of this.enemies) if (e.alive && !e.ally && dist2(e, c) <= r * r) { fogged(this, e); e.takeDamage(this, e.maxHp * c.burn * (e.data.boss ? 0.25 : 1) * gone, 'magic', undefined, { ap: true }); } continue; }
      for (const t of this.towers) hit(t); for (const u of this.units) hit(u);
    }
    this.smokeClouds = this.smokeClouds.filter((c) => c.t < c.dur);
  }
  private tickPools(dt: number) {
    for (const p of this.acidPools) {
      p.t += dt; p.acc += dt; if (p.acc < 0.5) continue; p.acc -= 0.5;
      for (const e of this.enemies) if (e.alive && !e.data.air && dist2(e, p) <= (p.r + e.data.radius * 0.5) ** 2) {
        e.takeDamage(this, p.dps * 0.5, p.type, p, p.hit);
        if (p.slow && !e.data.boss) { e.slowAmt = Math.max(e.slowAmt, p.slow * 0.75); e.slowT = Math.max(e.slowT, 0.6); e.markSlow(this); }
      }
    }
    this.acidPools = this.acidPools.filter((p) => p.t < p.dur);
  }
  /** t45 Glue Slinger delivery per tier, matching the sprite: T1 slingshot-lobbed glass vial, T2 hand sprayer stream, T3 hazmat cannon canister. */
  private fireAcid(tw: Tower, tgt: Enemy, c: CombatStats, muzzle: Vec, dmg: number, type: DamageType, hit: HitOpts) {
    const d = Math.cos(tw.aim) >= 0 ? 1 : -1; muzzle = { x: tw.x + d * 22, y: tw.y - [42, 32, 30][tw.tier] }; // slingshot pouch / sprayer nozzle / cannon mouth on the sprite
    const lead = (s: number) => this.leadLob(tgt, s, s); // t104: true path prediction over the lob time
    const ac = c.acid, apool = ac ? { r: ac.poolR, dur: ac.poolDur, dps: ac.poolDps } : undefined;
    if (ac) hit = { ...hit, acidDot: { dps: ac.dps, dur: ac.dur, grow: ac.grow, aoe: ac.aoe } };
    const base = { x: muzzle.x, y: muzzle.y, angle: 0, speed: 0, damage: dmg, type, pierce: 1, splash: c.splash, slow: c.slow, hit, hitsAir: tw.data.hitsAir, hitsGround: tw.hitsGround };
    if (tw.tier === 0) { const p = this.leadAim ? lead(0.55) : lead(0.4); this.shoot({ ...base, kind: 'acid_vial', lob: { tx: p.x, ty: p.y, dur: 0.55, arc: 70 }, pool: apool ?? { r: (c.splash ?? 28) * 0.75, dur: 2, dps: dmg * 0.3 } }); return; }
    if (tw.tier === 1) {
      const sp = c.projectileSpeed ?? 500, lp = this.leadPoint(muzzle, tgt, sp * 0.93), a = Math.atan2(lp.y - muzzle.y, lp.x - muzzle.x);
      for (let i = 0; i < 3; i++) { const pr = new Projectile({ ...base, kind: 'acid_spray', angle: a + (i - 1) * 0.05, speed: sp * (1 - i * 0.07), damage: dmg / 3, pool: i === 0 ? (apool ?? { r: (c.splash ?? 40) * 0.6, dur: 2.5, dps: dmg * 0.3 }) : undefined, track: true, aimed: i === 0 }); pr.life = (c.range * 1.25) / (sp * (1 - i * 0.07)); this.stats.projShots++; if (i === 0) this.stats.projAimShots++; this.projectiles.push(pr); }
      return;
    }
    const p = this.leadAim ? lead(0.48) : lead(0.3); this.shoot({ ...base, kind: 'acid_can', lob: { tx: p.x, ty: p.y, dur: 0.48, arc: 42 }, pool: apool ?? { r: (c.splash ?? 60) * 0.8, dur: 3, dps: dmg * 0.3 } });
  }
  splash(x: number, y: number, r: number, dmg: number, type: DamageType, from?: Vec, look: 'boom' | 'boom_fire' | 'acid' | 'blast' = 'boom', hit?: HitOpts, slow?: number) {
    if (type === 'explosive' || type === 'fire') r *= this.comboMul(x, y, r);
    for (const e of this.enemies) if (e.alive && dist2(e, { x, y }) <= (r + e.data.radius) ** 2) {
      e.takeDamage(this, dmg, type, from, hit);
      if (slow && !e.data.boss) { e.slowAmt = Math.max(e.slowAmt, slow); e.slowT = 1.6; e.markSlow(this); }
    }
    if (type === 'explosive' || type === 'fire') {
      this.blastTerrain(x, y, r, dmg);
      if (r >= 70) { this.shake(r / 14, true); this.shock(x, y, r * 1.4, 0.4); }
      if (r >= 45) this.sfx('explosion', x, y); else if (type === 'explosive' && r >= 14) this.noise('grenade', x, y);
    }
    if (look === 'acid') { this.fx({ kind: 'dust', x, y, r, color: '#8fe03a', dur: 0.5 }); this.fx({ kind: 'ring', x, y, r, color: '#b6ff4a', dur: 0.4 }); }
    else this.fx({ kind: look, x, y, r, dur: look === 'blast' ? 0.95 : 0.35 });
  }
  /** t257: where an aircraft's gun is on the map picture. */
  private noseOf(u: Unit, a: number): Vec { const k = SCALE.sprite; return { x: u.x + Math.cos(a) * FLIGHT.nose * k, y: u.y + (Math.sin(a) * FLIGHT.nose * 0.93 - FLIGHT.px * 0.33) * k }; }
  /** Where a trooper's rifle ends on the map picture. The Anti-Tank Trooper holds his far out on the left, the launcher is on the other shoulder. */
  private rifleOf(u: Unit, a: number): Vec { if (!u.data.tiers[0].launcher) return { x: u.x + u.facing * 8, y: u.y - 12 }; const [f, s, up] = ROCKET.rifle.map((q) => q * SCALE.sprite); return { x: u.x + Math.cos(a) * f + Math.sin(a) * s, y: u.y - up + Math.sin(a) * f - Math.cos(a) * s }; }
  unitAttack(u: Unit, tgt: Enemy, t: UnitTier, mul = 1) {
    const w = t.weapon, crit = Math.random() < 0.08 + u.pkCrit, dmg = mul * t.stats.damage * u.dmgMul * (crit ? 2 : 1) * (this.armory.has('servos') ? 1 + ARMORY_FX.servosDmg : 1);
    if (crit) this.stats.crits++;
    this.unitShotSfx(u, w, t.stats.range >= 60);
    const hit: HitOpts = { antiAir: !!w.antiAir, ap: !!w.armorPiercing || this.armory.has('ap') || u.pkAp, src: u, crit, fp: !!u.manual };
    if (this.shotWeak && u.manual) { hit.zone = this.shotWeak.zone; hit.zoneUid = this.shotWeak.zoneUid; }
    if (t.stats.range < 60) {
      const K = u.manual?.skim ? this.slim : 1; // t211: seen from behind the hammer, its shockwave is as wide as it looks (it reached 6 m around you on the big maps)
      if (w.splash) this.splash(tgt.x, tgt.y, K < 1 ? Math.max(6, w.splash * K - 14 * (1 - K)) : w.splash, dmg, w.type, u, 'boom', { ...hit, ap: true });
      else tgt.takeDamage(this, dmg, w.type, u, hit);
      this.fx({ kind: 'text', x: tgt.x, y: tgt.y - 12, text: '⚔', color: '#fff', dur: 0.25 }); return;
    }
    const to = Math.atan2(tgt.y - u.y, tgt.x - u.x), from = u.data.flies ? this.noseOf(u, to) : this.rifleOf(u, to);
    if (w.hitscan) {
      if (w.splash) { this.splash(tgt.x, tgt.y, w.splash, dmg, w.type, from, 'boom', hit); this.fx({ kind: 'beam', x: from.x, y: from.y, x2: tgt.x, y2: tgt.y, color: '#ffb35a', width: 3, dur: 0.1, shot: true }); return; }
      if (w.beam) this.beam(from, tgt, dmg, w.type, 6, '#ff5040', 3, hit);
      else this.beam(from, tgt, dmg, w.type, w.pierce ?? 1, '#ffe08a', 1.5, hit, w.pierce ? { reach: Math.max(dist(from, tgt) + 60, t.stats.range) } : undefined);
      return;
    }
    // a player-aimed shot flies at the bug under the crosshair; path-based lead is for the AI (Overrun bugs roam off the lanes,
    // so leading them along the path threw shells sideways)
    const rocket = w.projectile === 'rocket', v = rocket ? ROCKET.speed : 800, ulp = u.manual && this.overrun ? { x: tgt.x, y: tgt.y } : this.leadPoint({ x: u.x, y: u.y - 10 }, tgt, v), ang = Math.atan2(ulp.y - (u.y - 10), ulp.x - u.x);
    this.projectiles.push(new Projectile({ kind: w.projectile ?? 'bullet', x: u.x, y: u.y - 10, angle: ang, speed: v, damage: dmg, type: w.type, pierce: 1 + u.pkPierce, splash: w.splash, hitsAir: w.hitsAir, hit, ...(rocket ? { burst: true, homing: tgt } : {}) }));
  }
  /** Six rockets land within half a second: a big ball of fire now and then, small ones between, so a volley stays something you can see through. */
  rocketLook(): 'blast' | 'boom' { if (this.time - this.bigAt < 0.24 && this.time >= this.bigAt) return 'boom'; this.bigAt = this.time; return 'blast'; }
  private bigAt = -9;
  /** What is worth a volley of the Anti-Tank Trooper's rockets, the best first; `any` = whatever is left in reach. */
  rocketMark(u: Unit, L: Launcher, any = false): Enemy | null {
    const R = u.range(this, L.range); let best: Enemy | null = null, bs = 0;
    for (const e of this.enemies) {
      if (!e.alive || !e.targetable || e.ally || !seen(e, u) || dist2(e, u) > (R + e.data.radius) ** 2) continue;
      let pack = 0; for (const o of this.enemies) if (o.alive && !o.ally && dist2(o, e) <= (L.splash + o.data.radius) ** 2) pack++;
      const big = !!e.data.boss || !!e.data.heavy || !!e.data.armored || e.hp >= ROCKET.worthHp * (this.overrun ? 7 : 1);
      if (!any && !big && pack < ROCKET.worthN) continue;
      const s = (e.data.boss ? 40 : 0) + (big ? 12 : 0) + Math.min(12, pack) + Math.min(10, e.hp / ROCKET.worthHp) + (any ? 1 : 0); if (s > bs) { bs = s; best = e; }
    }
    return best;
  }
  /** One rocket of a volley leaves its tube (the troop AI's; a player's goes through manualUnitAttack). They fan out a little and bend back onto the mark. */
  fireRocket(u: Unit, L: Launcher, tgt: Enemy, i: number) {
    const crit = Math.random() < 0.08 + u.pkCrit, dmg = L.damage * u.dmgMul * (crit ? 2 : 1) * (this.armory.has('servos') ? 1 + ARMORY_FX.servosDmg : 1); if (crit) this.stats.crits++;
    this.unitShotSfx(u, rocketTier(u.t(this), L).weapon, true);
    const a0 = Math.atan2(tgt.y - u.y, tgt.x - u.x), k = SCALE.sprite * (this.overrun ? this.slim : 1), x = u.x + (Math.cos(a0) * 17 - Math.sin(a0) * 13) * k, y = u.y + (-9 + Math.sin(a0) * 17 + Math.cos(a0) * 13) * k, p = tgt.alive ? this.leadPoint({ x, y }, tgt, ROCKET.speed) : tgt; // out of the right shoulder
    const pr = new Projectile({ kind: 'rocket', x, y, angle: Math.atan2(p.y - y, p.x - x) + ((i % 3) - 1) * 0.09 + (i > 2 ? 0.03 : -0.03), speed: ROCKET.speed, damage: dmg, type: 'explosive', pierce: 1, splash: L.splash, hitsAir: true, homing: tgt, burst: true, hit: { antiAir: true, ap: true, src: u, crit } });
    pr.life = (u.range(this, L.range) * 1.15 + 40) / ROCKET.speed; this.projectiles.push(pr);
  }
  lobAcid(from: Enemy, target: Damageable, dmg: number) {
    this.acids.push({ x: from.x, y: from.y - 30, tx: target.x, ty: target.y, t: 0, target, dmg }); this.noise('h_spit', from.x, from.y, { lift: 3, rate: 0.75 });
  }
  stompUnits(e: Enemy, dmg: number) {
    for (const u of this.units) if (u.alive && !u.garrison && !u.isWorker && !u.data.flies && dist2(u, e) < (e.data.radius + 18) ** 2) u.takeDamage(this, dmg, { x: e.x, y: e.y, k: 'blast', e });
    for (const b of this.barriers) if (b.alive && dist2(b, e) < (e.data.radius + 24) ** 2) b.takeDamage(this, dmg * 3);
  }

  // ------------------------------------------------------------------ spawning
  spawnEnemy(id: string, progress: number, lateral = 0, lane = 0, hpMul = 1): Enemy {
    lane = Math.min(lane, this.paths.length - 1);
    // bosses scale at ~half the wave HP curve so late bosses stay beatable (final boss ~70k on Hard)
    if (ENEMIES[id].bossKit && hpMul > 1) hpMul = 1 + (hpMul - 1) * 0.45;
    const e = new Enemy(ENEMIES[id], progress, lateral, lane, hpMul);
    if (this.isClient && !this.syncing) { e.alive = false; return e; } // host owns spawning
    e.speedK = this.diff.speed > 1 ? 1 + (this.diff.speed - 1) * Math.min(1, 0.35 + this.waves.index / 25) : this.diff.speed;
    if (e.data.bossKit && !this.overrun) { this.toast(`⚠ ${e.data.name} approaches! Phase 1: plated + shielded`, '#ff6b6b'); this.sfx('boss'); this.voice('Under attack! Boss inbound!'); }
    const ps = this.paths[lane]; e.pathLen = ps.length;
    const p = ps.at(progress);
    e.x = p.x; e.y = p.y;
    this.enemies.push(e);
    this.netHook.onSpawnEnemy?.(e);
    return e;
  }
  spawnPickup(x: number, y: number, value: number, kind: PickupKind = 'credit') {
    x = Math.max(16, Math.min(this.map.width - 16, x)); y = Math.max(16, Math.min(this.map.height - 16, y));
    const p = new Pickup(x, y, value, kind);
    if (this.isClient && !this.syncing) { p.alive = false; return p; }
    this.pickups.push(p);
    return p;
  }
  /** A bloon reached the HQ: it slams into the base for its total layer value. */
  leak(e: Enemy, lives: number) {
    if (this.isClient) return;
    // Non-boss leaks are capped at 20% of max HQ so one MOAB/Titan slipping through hurts
    // badly but can't end a healthy run on its own (sim showed all-or-nothing wave walls).
    if (!e.data.boss) lives = Math.min(lives, Math.max(1, Math.round(this.hq.health.max * 0.2)));
    this.stats.leaked += lives;
    this.fx({ kind: 'boom', x: e.x, y: e.y, r: 24 + Math.min(60, lives), dur: 0.35 });
    if (e.data.boss) this.toast(`${e.data.name} rammed the HQ! -${lives}`, '#ff6b6b');
    this.damageHQ(lives, e);
  }
  win() { if (this.state === 'playing') { this.state = 'won'; this.bus.emit('gameover', { won: true }); } }
  /** BTD6-style Freeplay: keep going after victory with endless procedural waves. */
  startFreeplay() {
    if (this.state !== 'won') return false;
    this.state = 'playing'; this.waves.freeplay = true;
    this.toast('FREEPLAY — waves keep scaling forever. How long can the frontier hold?', '#ffd84a');
    return true;
  }
  voice(line: string) { this.voiceHook(line); }
  onWaveEnd() {
    for (const t of this.towers) if (t.alive && t.farm && !t.disabled) t.farm.onWaveEnd(t, this);
    for (const b of this.buildings) if (b.built && b.t.stats.waveBonus) {
      const n = Math.round(b.t.stats.waveBonus * this.incomeMul());
      this.res.add(n); this.stats.supplyIncome += n; this.fx({ kind: 'text', x: b.x, y: b.y - 60, text: `+${n}`, color: '#ffe14d', dur: 1.4 });
    }
  }
  /** t109: lock the picked (or Neutral) contract for the wave that just started. */
  onWaveStart() { /* contract already set; Auto Waves keeps Neutral if nobody picked */ }
  /** t109: contracts last one wave, then reset to Neutral. */
  onWaveContractClear() { this.contract = 'neutral'; }

  /** Next wave number (1-based), even mid-wave (the one after the wave in progress). */
  get nextWaveNum() { return this.waves.index + 1; }
  /** t198: farms and Supply Pads pay during a wave, for its first PAY_SECONDS. */
  payTime() { return this.waves.active && this.waves.elapsed < PAY_SECONDS; }
  /** t198: the share a farm pays: its owner's best farm in full, each further one less. */
  farmShare(t: Tower): number {
    const val = (f: Tower) => f.t.farm!.income * f.t.farm!.payoutsPerMin, me = val(t); let place = 0;
    for (const f of this.towers) if (f !== t && f.alive && !f.disabled && f.t.farm && f.owner === t.owner) { const v = val(f); if (v > me || (v === me && f.uid < t.uid)) place += f.fused ? 2 : 1; }
    return Math.max(farmShareAt(place, t.fused), t.t.farm!.steady ?? 0);
  }
  incomeMul() { return (this.contract === 'supply' ? SUPPLY_FARM : 1) * this.picks.income; }
  waveBonusMul() { return (this.contract === 'supply' ? SUPPLY_WAVE_BONUS : 1) * earlyWaveMul(this.waves.index + 1); }
  /** Combined tower damage multiplier (Overload Routing × one-wave contract) vs this enemy. */
  towerDmgMul(e: { data: import('../core/types').EnemyData }): number {
    return contractTowerMul(this.contract, e.data) * overloadRouteMul(this.overload, this.overloadRoute, threatClass(e.data)) * this.picks.towerMul(e.data);
  }
  /** Residual after the fire-time Overload Core mul (routing + contracts only). */
  towerHitMul(e: { data: import('../core/types').EnemyData }): number {
    return this.towerDmgMul(e) / overloadMul(this.overload);
  }
  briefUnlocked() { return briefUnlocked(this.nextWaveNum); }
  contractsUnlocked() { return contractsUnlocked(this.nextWaveNum); }
  routingUnlocked() { return routingUnlocked(this.nextWaveNum, this.overload); }
  briefStatus() {
    const ct = CONTRACT_BY_ID[this.contract].name;
    const ov = this.overload ? `Overload ${this.overloadRoute[0].toUpperCase() + this.overloadRoute.slice(1)} Lv ${this.overload}` : 'Overload off';
    const w = this.waves.active ? `Wave ${this.waves.current}` : `Next wave ${this.nextWaveNum}`;
    return `${w} · ${ct} · ${ov}`;
  }
  /** Pick a one-wave contract between waves (no-op during a wave or before unlock). Networked (G_METHODS). */
  setContract(id: ContractId): boolean {
    if (this.waves.active) { this.toast('Contracts lock in when the wave starts', '#ff8a7a'); return false; }
    if (!this.contractsUnlocked()) { this.toast('Contracts unlock at wave 21', '#ff8a7a'); return false; }
    if (!CONTRACT_BY_ID[id]) return false;
    this.contract = id;
    const d = CONTRACT_BY_ID[id];
    this.toast(id === 'neutral' ? 'Neutral — no contract this wave' : `${d.name}: ${d.short}`, '#ffe14d');
    return true;
  }
  /** Change Overload Routing between waves once unlocked. Networked (G_METHODS). */
  setOverloadRoute(route: OverloadRoute): boolean {
    if (this.waves.active) { this.toast('Overload Routing can only change between waves', '#ff8a7a'); return false; }
    if (!this.routingUnlocked()) { this.toast('Overload Routing unlocks at wave 31 with Overload Core Lv 4+', '#ff8a7a'); return false; }
    if (!['balanced', 'sky', 'plated', 'rush'].includes(route)) return false;
    this.overloadRoute = route;
    const pct = (cls: 'sky' | 'plated' | 'rush') => Math.round((overloadRouteMul(this.overload, route, cls) - 1) * 100);
    this.toast(route === 'balanced'
      ? `⚙ Routing: Balanced (+${pct('rush')}% all classes)`
      : `⚙ Routing: ${route[0].toUpperCase() + route.slice(1)} (+${pct(route)}% ${route} / +${pct(route === 'sky' ? 'rush' : 'sky')}% others)`, '#7fd3ff');
    return true;
  }

  // ------------------------------------------------------------------ player actions
  // ------------------------------------------------------------------ t56 free placement (BTD6 style)
  /** Collision radius of a tower's base (px). Big vehicles (3x3) are ~3x wider. */
  towerRadius(id: string) { return (towerById(id).footprint ?? 1) * this.grid.cell * 0.4; }
  /** t236: how close (px, centre to centre) two towers may stand: half a base apart, or as far as their 3D bodies need. */
  towerGap(a: string, b: string) {
    const m = (id: string) => TOWER_SOLID_M[id] ?? SOLID_M.tower;
    return Math.max((this.towerRadius(a) + this.towerRadius(b)) * 0.46, (m(a) + m(b) + 0.1) / (this.map.mpp ?? 0.05));
  }
  /** t236: open ground the traced map mask left out (inside El Morro, under the palms, shores, breakwaters): fine for a tower
   *  as long as it is dry, no obstacle claims it and no tree trunk stands there. Steep faces: see spotWhy. */
  private openGround(x: number, y: number) {
    if (!this.map.terrain || this.grid.isBlockedAt(x, y) || this.isWaterAt(x, y)) return false;
    const k = 1 / (this.map.mpp ?? 0.05), near = (px: number, py: number, m: number) => (px - x) ** 2 + (py - y) ** 2 < (m * k) ** 2;
    for (const o of this.obstacles) if (o.alive && near(o.x, o.y, o.kind === 'rock' ? SOLID_M.rock : 0.8)) return false;
    this.trunks ??= (this.map.deco ?? []).filter((d) => /tree|palm/.test(d[0]));
    return !this.trunks.some((d) => near(d[1], d[2], 0.5));
  }
  private trunks: NonNullable<Game['map']['deco']> | null = null;
  /** Height difference (m) under a tower's feet. */
  private tilt(id: string, x: number, y: number) {
    const r = Math.max(0.5, TOWER_SOLID_M[id] ?? SOLID_M.tower) / (this.map.mpp ?? 0.05); let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < 9; i++) { const a = i * Math.PI / 4, q = i === 8 ? 0 : r, h = standH(this.map, x + Math.cos(a) * q, y + Math.sin(a) * q); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hi - lo;
  }
  /** Farms stay on the light internal grid so the Farmhand can pack them; everything else is free-placed. */
  gridKind(id: string) { return towerById(id).kind === 'farm'; }
  /** Open water (terrain below the water plane). Flat maps without terrain have no water pads. */
  isWaterAt(x: number, y: number) {
    const ter = this.map.terrain; if (!ter) return false;
    return groundH(this.map, x, y) < ter.water + 0.55 && !this.onShoal(x, y);
  }
  /** t100: on a rubble breakwater (map.water.shoals) — the bare-earth lidar reads it as sea. */
  onShoal(x: number, y: number) {
    const w = this.map.water; if (!w?.shoals) return false;
    // t224: asked for every step of every hunting bug, so 16 px cells remember "none of it" / "all of it"; only cells the edge runs through measure
    const N = 16, cols = Math.ceil(this.map.width / N) + 1, rows = Math.ceil(this.map.height / N) + 1, i = Math.floor(x / N), j = Math.floor(y / N), hw = w.shoalW ?? 40;
    if (!(i >= 0 && j >= 0 && i < cols && j < rows)) return this.shoalDist(x, y) < hw;
    if (this.shoalOf !== w.shoals) { this.shoalOf = w.shoals; this.shoalCells = new Uint8Array(cols * rows); }
    const c = this.shoalCells, k = j * cols + i;
    if (!c[k]) { const d = this.shoalDist((i + 0.5) * N, (j + 0.5) * N), r = N * 0.708; c[k] = d > hw + r ? 1 : d < hw - r ? 2 : 3; }
    return c[k] === 3 ? this.shoalDist(x, y) < hw : c[k] === 2;
  }
  private shoalOf: unknown = null; private shoalCells = new Uint8Array(0);
  /** Distance (px) to the spine of the nearest breakwater. */
  private shoalDist(x: number, y: number) {
    let best = Infinity;
    for (const L of this.map.water?.shoals ?? []) for (let k = 0; k < L.length - 1; k++) {
      const [ax, ay] = L[k], [bx, by] = L[k + 1], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
      best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    }
    return best;
  }
  /** t100: unbuildable shoreline (beach, riprap, breakwater) next to open water — amphibious towers only (map.water.shore). */
  isShoreAt(x: number, y: number) {
    const w = this.map.water; if (!w?.shore || this.isWaterAt(x, y) || this.grid.isBlockedAt(x, y)) return false;
    if (x < 0 || y < 0 || x > this.map.width || y > this.map.height) return false;
    for (const [wx, wy, wr] of this.map.walls ?? []) if (Math.hypot(wx - x, wy - y) < wr + 34) return false;   // El Canuelo's walls / interior edge
    return this.onShoal(x, y) || this.nearWater(x, y, 40);
  }
  /** Land within `r` px of open water. */
  nearWater(x: number, y: number, r = 36) {
    if (this.isWaterAt(x, y)) return true;
    for (let a = 0; a < 8; a++) {
      const nx = x + Math.cos(a * Math.PI / 4) * r, ny = y + Math.sin(a * Math.PI / 4) * r;
      if (this.isWaterAt(nx, ny)) return true;
    }
    return false;
  }
  /** Surface allowed by the tower's placeOn (default land). */
  surfaceOk(id: string, x: number, y: number) {
    const d = towerById(id);
    const place = d.placeOn ?? 'land';
    const water = this.isWaterAt(x, y), land = this.grid.isLandAt(x, y) || this.openGround(x, y);
    if (place === 'land') return land && !water;
    if (place === 'water') return water;
    if (place === 'amphibious') return water || land || this.isShoreAt(x, y); // t247: the lighthouse stands anywhere
    return land;
  }
  /** t258: no limit on towers, except where the game itself would give out (see TOWER_MAX). */
  get towersFull() { return this.towers.length >= TOWER_MAX; }
  /** Is a tower of `id` allowed with its centre at (x, y)? */
  spotOk(id: string, x: number, y: number, ignore?: Tower): boolean { return this.spotWhy(id, x, y, ignore) === ''; }
  /** Why a free-placed tower can't stand at (x, y): '' = it can (t136: the first-person build preview shows the reason). */
  spotWhy(id: string, x: number, y: number, ignore?: Tower): string {
    if (!ignore && this.towersFull) return `${TOWER_MAX} towers is all the game can carry`;
    const R = this.towerRadius(id), m = this.map;
    if (x < R || y < R || x > m.width - R || y > m.height - R) return 'Off the edge of the map';
    if (this.nearestLane({ x, y }).dist < m.pathWidth / 2 + R * 0.3) return "That's the bugs' path — keep it clear";
    const k = R * 0.45;
    for (const [sx, sy] of [[x, y], [x + k, y], [x - k, y], [x, y + k], [x, y - k]]) {
      if (!this.surfaceOk(id, sx, sy)) return this.isWaterAt(sx, sy) && !this.isWaterAt(x, y) ? 'Too close to the water' : this.isWaterAt(x, y) ? "That's water" : "This ground isn't buildable";
      const o = this.grid.occupant(...(Object.values(this.grid.worldToCell({ x: sx, y: sy })) as [number, number]));
      if (o && o !== ignore && o.alive && this.gridKind(o.data.id)) return 'A wall is in the way';
    }
    for (const t of this.towers) if (t.alive && t !== ignore && Math.hypot(t.x - x, t.y - y) < this.towerGap(id, t.data.id)) return `Too close to the ${t.data.name}`;
    if (!this.gridKind(id) && !this.isWaterAt(x, y) && !this.grid.isLandAt(x, y) && this.tilt(id, x, y) > 1) return 'Too steep here';
    if (!this.overrun) for (const p of this.pads) if (!p.building?.alive && Math.hypot(p.x - x, p.y - y) < R + 30) return 'Kept free for a base building';
    for (const b of this.buildings) if (b.alive && Math.hypot(b.x - x, b.y - y) < R * 0.5 + (b.isHQ ? 62 : 38)) return b.isHQ ? 'Too close to the HQ' : 'Too close to a building';
    for (const e of this.envs) if (Math.hypot(e.x - x, e.y - y) < R * 0.5 + 34) return 'Too close to a structure';
    for (const [wx, wy, wr] of this.map.walls ?? []) if (Math.hypot(wx - x, wy - y) < wr * 0.5 + R * 0.2) return 'Up against the fort wall';
    if (this.nearOsm(id, x, y)) return 'Up against a building or vehicle';
    return '';
  }
  /** t123: a tower's solid (plus a trooper's width either side) may not touch an OSM building or a parked vehicle that first
   *  person draws, so no tower ends up wedged against one (the moved lanes freed grid cells next to some parked vehicles). */
  private nearOsm(id: string, x: number, y: number) {
    const r = (TOWER_SOLID_M[id] ?? SOLID_M.tower) + 0.5;
    if (this.map.blocks?.length && footprintNear(this.map, x, y, r)) return true;
    if (this.parked.length) { const k = (r - BODY_M) / (this.map.mpp ?? 0.05); for (let a = 0; a < 12; a++) if (this.parkedDepth(x + Math.cos(a * 0.5236) * k, y + Math.sin(a * 0.5236) * k) > 0) return true; if (this.parkedDepth(x, y) > 0) return true; }
    return false;
  }
  /** Spot for the placement ghost / click: farms snap to the grid; others are free (nudged up to ~12px if just off). */
  placementSpot(id: string, p: Vec): Spot | null {
    if (this.towersFull) return null;
    const fp = towerById(id).footprint ?? 1;
    if (this.gridKind(id)) {
      const c = this.grid.snap(p, fp); if (!c) return null;
      const q = this.grid.cellCenter(c.c, c.r);
      if (this.nearOsm(id, q.x, q.y)) return null;
      return this.towers.some((t) => t.alive && !this.gridKind(t.data.id) && Math.hypot(t.x - q.x, t.y - q.y) < this.towerGap(id, t.data.id)) ? null : c;
    }
    // test the rounded point that is handed back, so placeTower's re-check of the same spot can't disagree (t123)
    const tryAt = (x: number, y: number): Spot | null => { x = Math.round(x); y = Math.round(y); return this.spotOk(id, x, y) ? { ...this.grid.worldToCell({ x, y }), x, y } : null; };
    const s = tryAt(p.x, p.y); if (s) return s;
    for (const d of [6, 12, 20]) for (let a = 0; a < 8; a++) { const r = tryAt(p.x + Math.cos(a * Math.PI / 4) * d, p.y + Math.sin(a * Math.PI / 4) * d); if (r) return r; }
    return null;
  }
  /** Alive tower whose base is under p (free-placed towers aren't one-per-cell). */
  towerAt(p: Vec): Tower | null {
    let best: Tower | null = null, bd = Infinity;
    for (const t of this.towers) { if (!t.alive) continue; const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < this.towerRadius(t.data.id) + 8 && d < bd) { bd = d; best = t; } }
    if (best) return best;
    const c = this.grid.worldToCell(p); return this.grid.occupant(c.c, c.r);
  }
  /** Validity of a spot (spot.x set = free placement; bare cell = legacy cell-centre). */
  private spotValid(id: string, s: Spot) {
    if (this.towersFull) return false;
    const fp = towerById(id).footprint ?? 1;
    if (this.gridKind(id)) { const c = this.grid.cellCenter(s.c, s.r); return this.grid.fits(s.c, s.r, fp) && !this.nearOsm(id, c.x, c.y); }
    const q = s.x !== undefined ? { x: s.x, y: s.y! } : this.grid.cellCenter(s.c, s.r);
    return this.spotOk(id, q.x, q.y) || (s.x === undefined && this.grid.fits(s.c, s.r, fp) && !this.nearOsm(id, q.x, q.y));
  }
  canPlace(id: string, cell: Spot | null) {
    if (this.overrun?.placeOk && cell) return !(cell as { bad?: boolean }).bad && this.spotValid(id, cell) && this.overrun.placeOk(id, cell.x !== undefined ? { x: cell.x, y: cell.y! } : this.grid.cellCenter(cell.c, cell.r));
    return !!cell && !(cell as { bad?: boolean }).bad && this.spotValid(id, cell) && this.res.canAfford({ credits: towerById(id).tiers[0].cost });
  }
  /** Path objects go ON the road: returns the snapped road point or null. */
  roadSpot(p: Vec): (Vec & { lane: number }) | null {
    const nl = this.nearestLane(p);
    if (nl.dist > this.map.pathWidth * 0.75 + 10) return null;
    const q = this.paths[nl.lane].at(nl.d);
    if (nl.d < 60 || nl.d > this.paths[nl.lane].length - 120) return null;
    for (const b of this.barriers) if (b.alive && dist(b, q) < 34) return null;
    return { x: q.x, y: q.y, lane: nl.lane };
  }
  placeBarrier(id: string, at: Vec): Barrier | null {
    const data = towerById(id), spot = this.roadSpot(at);
    if (!spot) { this.toast('Place it ON the road (not too close to the gate)', '#ff8a7a'); this.sfx('error'); return null; }
    if (!this.res.spend({ credits: data.tiers[0].cost })) { this.toast('Not enough credits', '#ff8a7a'); return null; }
    const b = new Barrier(data, spot.x, spot.y, spot.lane);
    b.owner = this.actingPid;
    this.barriers.push(b);
    this.fx({ kind: 'dust', x: b.x, y: b.y + 10, r: 26, color: '#c9b48a', dur: 0.5 });
    this.sfx('command');
    return b;
  }
  placeTower(id: string, cell: Spot): Tower | null {
    const data = towerById(id);
    if (data.kind === 'path') return null;
    const fp = data.footprint ?? 1;
    if (cell.x !== undefined) cell = { ...cell, ...this.grid.worldToCell({ x: cell.x, y: cell.y! }) };
    if (!this.spotValid(id, cell)) { const need = data.placeOn === 'water' ? 'open water' : data.placeOn === 'amphibious' ? 'clear land or water' : 'clear ground'; if (fp > 1 || data.placeOn) this.toast(`${data.name} needs ${need}`, '#ff8a7a'); return null; }
    if (!this.res.spend({ credits: data.tiers[0].cost })) { this.toast('Not enough credits', '#ff8a7a'); return null; }
    const t = new Tower(data, cell, this);
    t.owner = this.actingPid;
    this.occupyTower(t);
    this.towers.push(t); this.losVer++;
    if (data.fixedLane) {
      const nl = this.nearestLane(t), q = this.paths[nl.lane].at(nl.d);
      t.fixedAim = t.aim = Math.atan2(q.y - t.y, q.x - t.x);
      if (nl.dist < 20) t.fixedAim = t.aim = q.ang + Math.PI;
    }
    this.sfx2dCue('place');
    this.fx({ kind: 'dust', x: t.x, y: t.y + 16, r: 26, color: '#e8d8b0', dur: 0.4 });
    return t;
  }
  /** Grid kinds hold their n x n cells; free towers hold the free cells under their base circle. */
  occupyTower(t: Tower) {
    const fp = t.data.footprint ?? 1;
    if (this.gridKind(t.data.id)) { for (const q of this.grid.area(t.cell.c, t.cell.r, fp)) if (this.grid.isFree(q.c, q.r)) this.grid.occupy(t, q.c, q.r); }
    else this.grid.occupyCircle(t, t.x, t.y, this.towerRadius(t.data.id) * 0.9);
  }
  /** t258: flattened: gone for good, nothing paid back. */
  crushTower(t: Tower) {
    if (!t.alive || this.isClient) return;
    this.grid.releaseOwner(t); t.remove(); this.towers = this.towers.filter((x) => x !== t); this.losVer++;
    this.fx({ kind: 'boom_fire', x: t.x, y: t.y, r: 46, dur: 0.5 }); this.decals.push({ x: t.x, y: t.y, r: 40, ang: Math.random() * 6, t: 0 });
  }
  sellTower(t: Tower) {
    if (!t.alive) return;
    this.res.refund(t.sellValue);
    this.grid.releaseOwner(t);
    t.remove();
    this.towers = this.towers.filter((x) => x !== t); this.losVer++;
    this.fx({ kind: 'text', x: t.x, y: t.y - 20, text: `+${t.sellValue}`, color: '#ffe14d', dur: 1 });
    this.sfx2dCue('sell');
  }
  /** t104: the nearest tower `t` can fuse with right now (same type + owner, the same path finished on both, unfused, adjacent), or null. */
  fusionPartner(t: Tower): Tower | null {
    if (!t.alive || t.fused || t.main == null || !canFuseType(t.data)) return null;
    let best: Tower | null = null, bd = Infinity;
    for (const o of this.towers) {
      if (o === t || !o.alive || o.fused || o.data.id !== t.data.id || o.main !== t.main || o.owner !== t.owner) continue; // the same path finished on both
      const d = dist(o, t), reach = this.towerRadius(t.data.id) + this.towerRadius(o.data.id) + FUSION.reach;
      if (d <= reach && d < bd) { bd = d; best = o; }
    }
    return best;
  }
  /** t104: fuse `b` into `a` (a keeps its spot and becomes the Fused super-tower; b's spot is freed). Networked (Sync G_METHODS). */
  fuseTowers(a: Tower, b?: Tower | null): boolean {
    const p = b ?? this.fusionPartner(a);
    if (!p || !a.alive || a.fused || a.main == null || !canFuseType(a.data) || p.data.id !== a.data.id || p === a || !p.alive || p.fused || p.main !== a.main || p.owner !== a.owner
      || dist(a, p) > this.towerRadius(a.data.id) * 2 + FUSION.reach) { this.toast('Fusion needs two towers of the same type side by side, with the same path finished', '#ff8a7a'); this.sfx('error'); return false; }
    if (a.disabled || p.disabled) { this.toast('Repair the tower before fusing', '#ff8a7a'); this.sfx('error'); return false; }
    const fee = fusionFee(a.data, a.up);
    if (!this.res.spend({ credits: fee })) { this.toast(`Fusion costs ¢${fee}`, '#ff8a7a'); this.sfx('error'); return false; }
    // the partner's troops hop over, then it dissolves into the survivor (beam of light toward it)
    this.fx({ kind: 'beam', x: p.x, y: p.y - 20, x2: a.x, y2: a.y - 20, color: '#ffd84a', width: 6, dur: 0.45 });
    this.fx({ kind: 'dust', x: p.x, y: p.y + 10, r: 34, color: '#ffe9a0', dur: 0.6 });
    const add = p.invested + fee;
    this.grid.releaseOwner(p); p.remove();
    this.towers = this.towers.filter((x) => x !== p); this.losVer++;
    a.pops += p.pops; // the merged tower keeps both pop counts
    a.applyFusion(this, add);
    this.stats.fusions++;
    this.sfx2dCue('fusion'); this.shake(5);
    return true;
  }
  /** t105: an adjacent DIFFERENT tower, a path finished on both, that forms a hidden recipe with `t`, or null. */
  recipePartner(t: Tower): { o: Tower; r: Recipe } | null {
    if (!t.alive || t.fused || t.data.hidden || t.main == null) return null;
    let best: { o: Tower; r: Recipe } | null = null, bd = Infinity;
    for (const o of this.towers) {
      if (o === t || !o.alive || o.fused || o.data.hidden || o.main == null || o.owner !== t.owner || o.data.id === t.data.id) continue;
      const r = recipeFor(t.data.id, o.data.id); if (!r) continue;
      const d = dist(o, t), reach = this.towerRadius(t.data.id) + this.towerRadius(o.data.id) + FUSION.reach;
      if (d <= reach && d < bd) { bd = d; best = { o, r }; }
    }
    return best;
  }
  /** t105: fuse two different adjacent towers, a path finished on both, into their hidden recipe tower (takes the recipe's `a` tower spot). Networked (Sync G_METHODS). */
  fuseRecipe(x: Tower, y?: Tower | null): Tower | null {
    const rp = y ? (recipeFor(x.data.id, y.data.id) ? { o: y, r: recipeFor(x.data.id, y.data.id)! } : null) : this.recipePartner(x);
    const o = rp?.o;
    if (!rp || !o || !x.alive || !o.alive || x.fused || o.fused || x.data.hidden || o.data.hidden || x.main == null || o.main == null || x.owner !== o.owner
      || dist(x, o) > this.towerRadius(x.data.id) + this.towerRadius(o.data.id) + FUSION.reach) { this.toast('Nothing happens… (needs two different matching towers side by side, a path finished on both)', '#ff8a7a'); this.sfx('error'); return null; }
    if (x.disabled || o.disabled) { this.toast('Repair the towers before fusing', '#ff8a7a'); this.sfx('error'); return null; }
    const r = rp.r, base = x.data.id === r.a ? x : o, other = base === x ? o : x, fee = recipeFee(r, other.data.id);
    if (!this.res.spend({ credits: fee })) { this.toast(`This fusion costs ¢${fee}`, '#ff8a7a'); this.sfx('error'); return null; }
    const data = towerById(r.id);
    this.fx({ kind: 'beam', x: other.x, y: other.y - 20, x2: base.x, y2: base.y - 20, color: data.mark?.color ?? '#fff', width: 7, dur: 0.5 });
    this.fx({ kind: 'ring', x: base.x, y: base.y, r: 70, color: data.mark?.color ?? '#fff', dur: 0.7 });
    const inv = base.invested + other.invested + fee, at = { c: base.cell.c, r: base.cell.r, x: base.x, y: base.y }, owner = base.owner, aim = base.aim;
    for (const t of [base, other]) { this.grid.releaseOwner(t); t.remove(); }
    this.towers = this.towers.filter((t) => t !== base && t !== other);
    const nt = new Tower(data, at, this);
    nt.pops = base.pops + other.pops;
    nt.owner = owner; nt.invested = inv; nt.aim = aim; nt.targeting = base.targeting; // t106: keeps the base tower's priority
    this.occupyTower(nt); this.towers.push(nt); this.losVer++;
    this.stats.recipes++;
    const fresh = discover(r.id);
    this.toast(fresh ? `⚛ Hidden fusion discovered: ${data.name}!` : `⚛ ${data.name} fused`, data.mark?.color ?? '#fff');
    this.sfx2dCue('fusion'); this.shake(7);
    return nt;
  }
  /** Relocate a movable vehicle (the tank). */
  moveTower(t: Tower, at: Vec): boolean {
    if (!t.alive || !t.data.movable || t.disabled) return false;
    if (!this.spotOk(t.data.id, at.x, at.y, t)) { this.toast(`Can't move ${t.data.name} there`, '#ff8a7a'); this.sfx('error'); return false; }
    t.orderMove(at.x, at.y);
    this.sfx('command');
    this.fx({ kind: 'ring', x: at.x, y: at.y, r: 28, color: '#7fd3ff', dur: 0.45 });
    return true;
  }
  cycleTargeting(t: Tower) {
    const order = TARGETING_ORDER;
    t.targeting = order[(order.indexOf(t.targeting) + 1) % order.length];
    this.fx({ kind: 'text', x: t.x, y: t.y - 40, text: `${TARGETING_INFO[t.targeting].icon} ${TARGETING_LABEL[t.targeting]}`, color: '#bfe8ff', dur: 0.9 });
  }
  setTargeting(o: Tower | Squad, m: TargetingMode) { o.targeting = m; this.sfx('command'); }
  squadCount(id: string) { return this.ownedSquads().filter((s) => s.data.id === id).length; }
  /** Credits + scrap to field a squad (Barracks training discounts credits only). */
  deployCost(id: string, train = false): Cost {
    const d = unitById(id);
    return { credits: train ? Math.round(d.tiers[0].cost * TRAIN_DISCOUNT) : d.tiers[0].cost, scrap: d.scrapCost ?? 0 };
  }
  // ------------------------------------------------------------------ Salvage Armory (scrap-only tech)
  readonly armory = new Set<ArmoryId>();
  buyArmory(id: ArmoryId): boolean {
    const a = ARMORY.find((x) => x.id === id);
    if (!a || this.armory.has(id)) return false;
    if (!this.res.spend({ credits: 0, scrap: a.scrap })) { this.toast(`${a.name} needs ${a.scrap}🔩 scrap (have ${this.res.scrap})`, '#ff8a7a'); return false; }
    this.armory.add(id);
    this.stats.armory++;
    this.toast(`Salvage Armory: ${a.name} — ${a.desc}`, '#cfe3f0');
    this.sfx('upgrade');
    for (const sq of this.squads) for (const u of sq.units) if (u.alive) this.fx({ kind: 'ring', x: u.x, y: u.y, r: 22, color: '#cfe3f0', dur: 0.6 });
    return true;
  }
  /** "520¢ + 30🔩" style label. */
  costLabel(c: Cost) { return `¢${c.credits}${c.scrap ? ` + ${c.scrap}🔩` : ''}`; }
  /** Short reason a cost can't be paid. */
  poorReason(c: Cost) { return this.res.scrap < (c.scrap ?? 0) ? `Need ${c.scrap}🔩 scrap (have ${this.res.scrap}) — troops gather scrap` : 'Not enough credits'; }
  canDeploy(id: string) {
    const d = unitById(id);
    return (this.deployCd[id] ?? 0) <= 0 && (!d.maxSquads || this.squadCount(id) < d.maxSquads) && this.res.canAfford(this.deployCost(id)) && this.tech >= d.tech && this.pop + d.population <= this.popCap;
  }
  /** Why a troop can't be fielded right now (pop / tech / squad cap), or null. */
  fieldBlock(id: string): string | null {
    const d = unitById(id);
    if (this.tech < d.tech) return `Needs Tech ${d.tech} — build a Reactor`;
    if (this.pop + d.population > this.popCap) return `Population cap ${this.pop}/${this.popCap} — build a Reactor or upgrade the HQ`;
    if (d.maxSquads && this.squadCount(id) >= d.maxSquads) return `Max ${d.maxSquads} ${d.name} squads`;
    if (this.res.scrap < (d.scrapCost ?? 0)) return `Needs ${d.scrapCost}🔩 scrap (have ${this.res.scrap}) — troops gather scrap`;
    return null;
  }
  /** t36: every player starts with ONE free Sprout Farmhand collector beside their HQ
   *  (host / solo only; clients receive it in the snapshot). */
  spawnFreeCollector(pid = 0): Squad | null {
    if (this.isClient) return null;
    if (this.squads.some((s) => s.alive && s.data.id === 'farmhand' && (this.net === 'solo' || s.owner === pid))) return null;
    const prev = this.actingPid; this.actingPid = pid;
    const sq = this.spawnSquad(unitById('farmhand'), { x: this.hq.x - 150 + pid * 45, y: this.hq.y + 95 - pid * 20 }, false);
    this.actingPid = prev;
    this.stats.freeCollectors++;
    return sq;
  }
  /** Halo-Wars-style deployment: a drop pod lands the squad at the rally point. */
  deploySquad(id: string, at: Vec): Squad | null {
    const d = unitById(id);
    if ((this.deployCd[id] ?? 0) > 0) { this.toast(`${d.name} on cooldown`); return null; }
    const block = this.fieldBlock(id);
    if (block) { this.toast(block, '#ff8a7a'); return null; }
    const cost = this.deployCost(id);
    if (!this.res.spend(cost)) { this.toast(this.poorReason(cost), '#ff8a7a'); return null; }
    const sq = this.spawnSquad(d, at, !d.flies); if (d.flies) this.flyIn(sq);
    this.deployCd[id] = d.cooldown;
    return sq;
  }
  /** t257: an aircraft doesn't fall in a pod: it comes in over the nearest edge of the map. */
  private flyIn(sq: Squad) {
    const m = this.map, p = sq.rally, d = [p.x, m.width - p.x, p.y, m.height - p.y], k = d.indexOf(Math.min(...d));
    for (const u of sq.units) { u.x = k === 0 ? 14 : k === 1 ? m.width - 14 : p.x; u.y = k === 2 ? 14 : k === 3 ? m.height - 14 : p.y; }
    this.fx({ kind: 'ring', x: p.x, y: p.y, r: 30, color: '#7fd3ff', dur: 0.8 });
  }
  /** Create a squad at a point (drop pod, or walking out of a Barracks door). */
  spawnSquad(d: ReturnType<typeof unitById>, at: Vec, pod: boolean): Squad {
    at = { x: Math.max(20, Math.min(this.map.width - 20, at.x)), y: Math.max(20, Math.min(this.map.height - 20, at.y)) };
    const sq = new Squad(d, at);
    sq.owner = this.actingPid;
    sq.auto = !!this.autoArmy[sq.owner];
    if (this.isClient && !this.syncing) return sq; // host fields squads; the snapshot brings them
    for (let i = 0; i < d.squadSize; i++) {
      const U = d.role === 'worker' ? WorkerUnit : Unit;
      sq.units.push(new U(d, sq, i, this, at));
    }
    sq.units.forEach((u, i) => { const s = sq.slot(i); u.x = s.x; u.y = s.y; });
    this.units.push(...sq.units);
    this.squads.push(sq);
    if (pod) this.fx({ kind: 'pod', x: at.x, y: at.y, r: 26, color: '#9fb3c8', dur: 0.7 });
    else for (const u of sq.units) u.dropT = 0;
    return sq;
  }
  private clampMap(p: Vec): Vec { return { x: Math.max(10, Math.min(this.map.width - 10, p.x)), y: Math.max(10, Math.min(this.map.height - 10, p.y)) }; }
  /** Move order. queue=true (Shift-click / Queue mode) appends a waypoint instead. */
  moveSquad(sq: Squad, to: Vec, queue = false) {
    to = this.clampMap(to);
    this.manualOrder(sq);
    if (sq.stance === 'retreat') sq.stance = 'aggressive';
    if (queue && (sq.waypoints.length || !sq.arrived())) { sq.waypoints.push(to); this.fx({ kind: 'ring', x: to.x, y: to.y, r: 12, color: '#ffd84a', dur: 0.5 }); return; }
    sq.garrisonTarget = null; sq.waypoints = []; sq.patrol = null;
    for (const u of sq.units) if (u.garrison) gLeave(u.garrison, u);
    sq.rally = to;
    this.fx({ kind: 'ring', x: to.x, y: to.y, r: 18, color: '#7fd3ff', dur: 0.5 });
  }
  /** Patrol between the squad's post and the given points (loops). */
  patrolSquad(sq: Squad, pts: Vec[]) {
    if (!pts.length) return;
    this.manualOrder(sq);
    sq.garrisonTarget = null; sq.waypoints = [];
    for (const u of sq.units) if (u.garrison) gLeave(u.garrison, u);
    sq.patrol = [{ ...sq.rally }, ...pts.map((p) => this.clampMap(p))]; sq.patrolIdx = 1;
    sq.rally = sq.patrol[1];
    for (const p of pts) this.fx({ kind: 'ring', x: p.x, y: p.y, r: 14, color: '#b6f78f', dur: 0.6 });
  }
  /** Multi-select move: squads spread into a line or column across the move direction. */
  moveGroup(sqs: Squad[], to: Vec, queue = false, formation: Formation = this.formation) {
    if (sqs.length) this.voice(queue ? 'Orders received!' : 'Moving out!');
    sqs = sqs.filter((s) => s.alive);
    if (sqs.length <= 1) { if (sqs[0]) this.moveSquad(sqs[0], to, queue); return; }
    const cx = sqs.reduce((s, q) => s + q.center.x, 0) / sqs.length, cy = sqs.reduce((s, q) => s + q.center.y, 0) / sqs.length;
    const ang = Math.atan2(to.y - cy, to.x - cx), sp = 46;
    // assign slots by projection so squads don't cross paths
    const across = (q: Squad) => formation === 'line' ? -(q.center.x - cx) * Math.sin(ang) + (q.center.y - cy) * Math.cos(ang) : -((q.center.x - cx) * Math.cos(ang) + (q.center.y - cy) * Math.sin(ang));
    const order = [...sqs].sort((a, b) => across(a) - across(b));
    order.forEach((q, i) => {
      const k = i - (order.length - 1) / 2;
      const a = formation === 'line' ? ang + Math.PI / 2 : ang;
      const off = formation === 'line' ? k * sp : -i * sp;
      q.formation = formation; q.face = ang;
      this.moveSquad(q, { x: to.x + Math.cos(a) * off, y: to.y + Math.sin(a) * off }, queue);
    });
  }
  setStance(sq: Squad, st: Stance) {
    if (st === 'retreat') this.manualOrder(sq);
    if (st === 'retreat') {
      const c = sq.center, home = this.hq.door, dh = dist(c, home);
      const cover = sq.data.role === 'worker' || sq.data.vehicle ? undefined : this.garrisonables().filter((x) => gFree(x) >= 1 && dist(x, c) < Math.min(700, dh))
        .sort((a, b) => dist(a, c) - dist(b, c))[0];
      sq.waypoints = []; sq.patrol = null;
      if (cover) this.garrisonSquad(sq, cover); else { this.moveSquad(sq, home); }
      sq.stance = 'retreat';
      this.fx({ kind: 'text', x: c.x, y: c.y - 30, text: 'RETREAT!', color: '#ffb35a', dur: 0.9 });
    } else sq.stance = st;
    this.sfx('command');
  }
  /** Order a squad into the nearest Garrisonable (cover tower, stone wall, combat tower, bunker / watchtower / ruins). */
  garrisonSquad(sq: Squad, target?: Garrisonable): number {
    const c = target ?? this.garrisonables().filter((t) => gFree(t) > 0)
      .sort((a, b) => dist(a, sq.center) - dist(b, sq.center))[0];
    if (!c || sq.data.role === 'worker' || sq.data.vehicle) { this.toast(sq.data.vehicle ? 'Vehicles cannot garrison' : 'No structure with free slots'); return 0; }
    this.manualOrder(sq);
    sq.garrisonTarget = c; sq.waypoints = []; sq.patrol = null;
    if (sq.stance !== 'retreat') sq.stance = 'aggressive';
    sq.rally = { x: c.x, y: c.y + 30 };
    this.updateGarrisons();
    this.sfx('command');
    return sq.units.filter((u) => u.garrison === c).length || sq.units.length;
  }
  private updateGarrisons() {
    for (const sq of this.squads) {
      const c = sq.garrisonTarget;
      if (!c) continue;
      if (!c.alive || !c.gOpen()) { sq.garrisonTarget = null; continue; }
      for (const u of sq.units) if (!u.garrison && u.dropT <= 0 && dist(u, c) < 72) gEnter(c, u);
      if (sq.units.every((u) => u.garrison) || gFree(c) <= 0) sq.garrisonTarget = null;
    }
  }
  ungarrisonSquad(sq: Squad) { this.manualOrder(sq); sq.garrisonTarget = null; for (const u of sq.units) if (u.garrison) gLeave(u.garrison, u); }
  /** Waypoints, patrol loops, retreat completion. */
  private updateSquads() {
    for (const sq of this.squads) {
      sq.pulse = Math.max(0, sq.pulse - 1 / 60 * 2);
      for (const k of Object.keys(sq.abilityCd) as AbilityId[]) sq.abilityCd[k] = Math.max(0, (sq.abilityCd[k] ?? 0) - 1 / 60);
      if (sq.garrisonTarget) continue;
      if (sq.stance === 'retreat') { if (sq.arrived() || sq.units.every((u) => u.garrison)) sq.stance = 'hold'; continue; }
      if (!sq.arrived()) continue;
      if (sq.waypoints.length) sq.rally = sq.waypoints.shift()!;
      else if (sq.patrol) { sq.patrolIdx = (sq.patrolIdx + 1) % sq.patrol.length; sq.rally = sq.patrol[sq.patrolIdx]; }
    }
  }
  /** Squad abilities: ODST Stim / EMP, Spartan EMP Drop (Hijack). */
  useAbility(sq: Squad, id: AbilityId): boolean {
    if (!sq.alive || !this.squadAbilities(sq).includes(id) || (sq.abilityCd[id] ?? 0) > 0) return false;
    const a = ABILITIES[id], c = sq.center;
    sq.abilityCd[id] = a.cooldown; sq.pulse = 1; this.stats.abilities++;
    if (id === 'rally') {
      for (const u of this.units) if (u.alive && dist(u, c) <= RALLY.radius) { u.rallyT = RALLY.dur; u.health.heal(u.health.max * RALLY.heal); u.hitPulse = 1; this.healNumber(u.x, u.y - 20, u.health.max * RALLY.heal); }
      this.stats.rally++;
      this.fx({ kind: 'ring', x: c.x, y: c.y, r: RALLY.radius, color: '#ffd84a', dur: 0.8 });
      this.fx({ kind: 'text', x: c.x, y: c.y - 40, text: 'RALLY!', color: '#ffd84a', dur: 1 });
      this.sfx('ability', c.x, c.y); this.voice('Rally on me!');
    } else if (id === 'stim') {
      for (const u of sq.units) { u.stimT = STIM.dur; u.health.damage(u.health.hp * STIM.hpCost); u.hitPulse = 1; }
      this.fx({ kind: 'text', x: c.x, y: c.y - 34, text: 'STIM!', color: '#ff7ad1', dur: 0.9 });
      this.sfx('ability', c.x, c.y);
    } else {
      const R = id === 'emp' ? EMP.radius : HIJACK.radius, stun = id === 'emp' ? EMP.stun : HIJACK.stun;
      for (const e of this.enemies) if (e.alive && dist(e, c) <= R + e.data.radius) {
        const had = e.shield > 0; e.emp(this, stun); if (had) this.stats.shieldsPopped++;
        if (id === 'hijack' && (e.data.heavy || e.data.armored)) e.takeDamage(this, HIJACK.damage, 'energy', c, { ap: true, antiAir: true, src: sq.units[0] });
      }
      this.fx({ kind: 'emp', x: c.x, y: c.y, r: R, color: '#7fe8ff', dur: 0.7 });
      this.fx({ kind: 'text', x: c.x, y: c.y - 40, text: a.name + '!', color: '#7fe8ff', dur: 1 });
      this.shock(c.x, c.y, R * 1.2, 0.55); this.shake(id === 'hijack' ? 9 : 5);
      this.sfx('emp', c.x, c.y);
    }
    for (const u of sq.units) u.hitPulse = 1;
    return true;
  }
  /** Tech required for the NEXT research tier of a troop. */
  researchTech(id: string) { const d = unitById(id), n = d.tiers[this.unitTier(id) + 1]; return n ? n.tech ?? this.unitTier(id) + 1 : 0; }
  researchUnit(id: string): boolean {
    const d = unitById(id), tier = this.unitTier(id), next = d.tiers[tier + 1];
    if (!next) return false;
    const need = this.researchTech(id);
    if (this.tech < need) { this.toast(`${next.name} needs Tech ${need} — build/upgrade a Reactor`, '#ff8a7a'); return false; }
    if (!this.res.spend({ credits: next.cost })) return false;
    this.unitTiers[id] = tier + 1;
    this.toast(`${d.name} upgraded to ${next.name}!`, next.visual.glow);
    return true;
  }

  // ------------------------------------------------------------------ Organize Farms
  /** UI button: send the nearest idle Farmhand to organize all farms in range. */
  orderOrganizeFarms(): boolean {
    const farms = this.farms();
    if (farms.length < 2) { this.toast('Build at least 2 farms (Money Monkey / Supply Depot) first'); return false; }
    const ws = this.workers();
    if (!ws.length) { this.toast('Your Sprout Farmhand is busy or missing'); return false; }
    const cx = farms.reduce((s, f) => s + f.x, 0) / farms.length, cy = farms.reduce((s, f) => s + f.y, 0) / farms.length;
    const w = ws.sort((a, b) => (a.task ? 1 : 0) - (b.task ? 1 : 0) || dist(a, { x: cx, y: cy }) - dist(b, { x: cx, y: cy }))[0];
    w.orderOrganize({ x: cx, y: cy + 20 });
    this.toast('Farmhand is heading over to organize the farms');
    return true;
  }
  /** Called when the worker arrives: pack farms within a large radius into a tight grid. */
  executeOrganize(w: WorkerUnit, radius = 1600) {
    const farms = this.farms().filter((f) => dist(f, w) <= radius && !f.slide);
    const beforeRegion = this.grid.largestFreeRegion();
    const plan = planOrganize(this.grid, farms);
    if (!plan) { this.toast('Farms are already as tight as they can be'); return; }
    // occupancy: release all, then occupy targets (atomic swap, no collisions)
    for (const m of plan.moves) this.grid.release(m.farm.cell.c, m.farm.cell.r);
    let moved = 0;
    for (const m of plan.moves) {
      this.grid.occupy(m.farm, m.to.c, m.to.r);
      if (m.to.c !== m.farm.cell.c || m.to.r !== m.farm.cell.r) {
        const to = this.grid.cellCenter(m.to.c, m.to.r);
        m.farm.slide = { fx: m.farm.x, fy: m.farm.y, tx: to.x, ty: to.y, t: 0, dur: 0.9 + Math.min(1.2, dist(m.farm, to) / 400) };
        moved++;
      }
      m.farm.cell = m.to;
    }
    const tc = plan.targets.reduce((a, t) => { const p = this.grid.cellCenter(t.c, t.r); return { x: a.x + p.x / plan.targets.length, y: a.y + p.y / plan.targets.length }; }, { x: 0, y: 0 });
    w.squad.rally = { x: tc.x, y: tc.y + 10 };
    this.stats.organizes++;
    const afterRegion = this.grid.largestFreeRegion();
    const note = `Farms packed: footprint ${plan.bboxBefore} -> ${plan.bboxAfter} cells, biggest open build area ${beforeRegion} -> ${afterRegion}`;
    this.bus.emit('organized', { moved, freedNote: note });
    this.toast(moved ? `Organized ${moved} farm(s)! ${note}` : 'Farms already organized', '#b6f78f');
  }

  // ------------------------------------------------------------------ main update
  private proxT = 0;
  // ------------------------------------------------------------------ t106 Overload Core + Rage (team-wide, synced)
  overload = 0;
  /** t109 Overload Routing (Balanced until the player picks Sky / Plated / Rush). */
  overloadRoute: OverloadRoute = 'balanced';
  /** t109 one-wave contract (Neutral by default / Auto Waves). */
  contract: ContractId = 'neutral';
  rageT = 0;
  rageCd = 0;
  /** Global attack-speed multiplier (Rage). */
  rateMul() { return this.rageT > 0 ? RAGE.mul : 1; }
  get critPct() { return critChance(this.waves.index); }
  /** Buy the next Overload Core level (+5% damage for every tower). Networked (G_METHODS). */
  buyOverload(): boolean {
    if (this.overload >= OVERLOAD.max) { this.toast('Overload Core is maxed', '#ff8a7a'); return false; }
    const cost = overloadCost(this.overload);
    if (!this.res.spend({ credits: cost })) { this.toast(`Overload Core costs ¢${cost}`, '#ff8a7a'); this.sfx('error'); return false; }
    this.overload++; this.stats.overloads++;
    this.toast(`⚙ Overload Core Lv ${this.overload}: towers +${Math.round(OVERLOAD.dmgPer * this.overload * 100)}% damage` + (this.routingUnlocked() ? ' (Routing unlocked — change between waves)' : ''), '#7fd3ff');
    this.fx({ kind: 'ring', x: this.hq.x, y: this.hq.y, r: 120, color: '#7fd3ff', dur: 0.7 }); this.sfx2dCue('overload-level');
    return true;
  }
  /** Rage: every tower fires RAGE.mul× faster for RAGE.dur s, then RAGE.cd s cooldown. Team-shared. Networked (G_METHODS). */
  activateRage(): boolean {
    if (this.rageT > 0 || this.rageCd > 0) { this.toast(this.rageT > 0 ? 'Rage already active' : `Rage recharging (${Math.ceil(this.rageCd)}s)`, '#ff8a7a'); return false; }
    this.rageT = RAGE.dur; this.rageCd = RAGE.dur + RAGE.cd; this.stats.rages++;
    for (const t of this.towers) if (t.alive && t.t.combat) { const cb = t.combat as unknown as { cooldown: number } | undefined; if (cb) cb.cooldown = Math.min(cb.cooldown, cb.cooldown / RAGE.mul); }
    this.toast(`🔥 RAGE! Towers fire ${Math.round((RAGE.mul - 1) * 100)}% faster for ${RAGE.dur}s`, '#ff5a3a'); this.shake(6); this.sfx2dCue('rage-start');
    return true;
  }
  update(dtReal: number) {
    if (this.paused !== this.wasPaused) { this.wasPaused = this.paused; this.resetShake(); }
    if (this.paused || this.state !== 'playing') { this.updateEffects(dtReal); return; }
    if (this.speed !== 1 && (this.overrun || this.towers.some((t) => t.manual) || this.units.some((u) => u.manual))) this.speed = 1; // possession forces 1x
    let left = Math.min(0.1, dtReal) * this.speed;
    while (left > 1e-6) { const dt = Math.min(1 / 60, left); left -= dt; this.step(dt); }
    this.updateEffects(dtReal);
  }
  private step(dt: number) {
    this.time += dt;
    if (!this.fpHooks && !this.isClient && (this.overrun || this.towers.some((t) => t.manual) || this.units.some((u) => u.manual) || this.enemies.some((e) => e.manual))) this.fpWanted?.();
    for (const k of Object.keys(this.deployCd)) this.deployCd[k] = Math.max(0, this.deployCd[k] - dt);
    for (const k of Object.keys(this.powerCd)) this.powerCd[k] = Math.max(0, this.powerCd[k] - dt);
    this.energy = Math.min(MAX_ENERGY, this.energy + this.energyRegen * dt);
    for (const b of [...this.buildings]) if (b.alive) b.update(this, dt);
    this.updateStrikes(dt);
    if (this.state !== 'playing') return;
    if (!this.isClient && !this.overrun) this.waves.update(this, dt);
    this.versus?.update(this, dt);
    this.overrun?.update(this, dt);
    if (this.rageT > 0) {
      this.rageT = Math.max(0, this.rageT - dt);
      if (this.rageT <= 0) this.sfx2dCue('rage-end');
    }
    if (this.rageCd > 0) this.rageCd = Math.max(0, this.rageCd - dt);
    this.proxT -= dt; if (this.proxT <= 0) { this.proxT = PROX.every; updateProximity(this); }
    for (const t of this.towers) { const n0 = this.projectiles.length; this.curOwner = t.owner; t.update(this, dt); for (let i = n0; i < this.projectiles.length; i++) this.projectiles[i].owner = t.owner; }
    const fpPre = this.fpHooks ? this.units.map((u) => [u.x, u.y] as const) : null;
    for (const u of this.units) { const n0 = this.projectiles.length; this.curOwner = u.squad.owner; u.update(this, dt); for (let i = n0; i < this.projectiles.length; i++) this.projectiles[i].owner = u.squad.owner; }
    if (this.fpHooks && fpPre && !this.isClient) {
      // t135: followers of a possessed troop are re-placed by the FP formation AI (undo their straight-line step first)
      this.units.forEach((u, k) => { const lead = u.squad.units.find((m) => m.manual); if (lead && lead !== u && !u.manual && fpPre[k]) { u.x = fpPre[k][0]; u.y = fpPre[k][1]; } });
      this.fpHooks.afterUnits(dt);
    }
    this.curOwner = -1;
    this.vetAuraTick();
    this.updateGarrisons();
    this.updateSquads();
    autoArmyUpdate(this, dt);
    for (const b of this.barriers) b.update(this, dt);
    for (const e of this.envs) e.update();
    for (const o of this.obstacles) o.hitFlash = Math.max(0, o.hitFlash - dt);
    this.blockLoad.clear();
    for (const e of this.enemies) if (e.alive && e.blockedBy) this.blockLoad.set(e.blockedBy, (this.blockLoad.get(e.blockedBy) ?? 0) + 1);
    for (const e of this.enemies) if (e.alive) e.update(this, dt);
    for (const a of this.allies) if (a.alive) a.updateAlly(this, dt);
    this.crowds.step(dt);
    for (const p of this.projectiles) {
      this.curOwner = p.owner;
      if (this.combatFx && !p.fxStarted && p.alive) {
        p.fxStarted = true;
        if (!p.fxSplinter && GUN_SHOTS.has(p.o.kind)) this.combatFx.push({ type: 'start', x: p.origin.x, y: p.origin.y, x2: p.origin.x + Math.cos(p.angle) * 100, y2: p.origin.y + Math.sin(p.angle) * 100, kind: p.o.kind, color: p.o.kind === 'laser' ? '#ff4545' : p.o.kind === 'rail' ? '#7ec8ff' : p.o.kind === 'tesla' ? '#9fe7ff' : '#ffd784', projectile: p }, this.time);
      }
      p.update(this, dt);
    }
    this.tickPools(dt); this.tickSmoke(dt); this.veils.step(dt); this.webs.step(dt); this.chupas.step(dt); this.diggers.step(); this.vines.step(dt); this.rifts.step(dt); this.levi.step(dt); this.drakes.step(dt); this.picks.step(dt); this.craters.step(dt); this.tunnels.step(dt); this.tracks.step(dt); this.brass.step(dt);
    this.curOwner = -1;
    for (const p of this.pickups) p.update(this, dt);
    for (const a of this.acids) {
      a.t += dt / 0.9;
      if (a.t >= 1) {
        if ((a.target as { alive: boolean }).alive) a.target.takeDamage(this, a.dmg);
        this.fx({ kind: 'acid', x: a.tx, y: a.ty, r: 28, dur: 0.5 });
      }
    }
    this.acids = this.acids.filter((a) => a.t < 1);
    this.enemies = this.enemies.filter((e) => e.alive && !e.ally);
    this.allies = this.allies.filter((a) => a.alive);
    this.projectiles = this.projectiles.filter((p) => p.alive);
    this.pickups = this.pickups.filter((p) => p.alive);
    this.units = this.units.filter((u) => u.alive);
    for (const s of this.squads) s.units = s.units.filter((u) => u.alive);
    this.squads = this.squads.filter((s) => s.units.length);
    this.barriers = this.barriers.filter((b) => b.alive);
  }
  /** Exponential, real-time shake decay (dt is unscaled frame time, so 4x speed or a slow
   *  tab can't keep it alive). */
  private decayShake(dtReal: number) {
    const dt = Number.isFinite(dtReal) && dtReal > 0 ? Math.min(0.25, dtReal) : 0;
    this.realT += dt;
    if (this.shakeCool > 0) this.shakeCool = Math.max(0, this.shakeCool - dt);
    if (this.shakeAmt > 0) {
      this.shakeRun += dt;
      this.shakeAmt *= Math.exp(-SHAKE_DECAY * dt);
      if (this.shakeRun > SHAKE_MAX_RUN) { this.shakeCool = 0.8; this.shakeRun = 0; this.shakeAmt *= 0.5; }
      if (this.shakeAmt < 0.25) { this.shakeAmt = 0; this.shakeRun = 0; }
    } else this.shakeRun = 0;
  }
  private updateEffects(dt: number) {
    for (const e of this.effects) e.t! += dt;
    this.effects = this.effects.filter((e) => e.t! < e.dur);
    for (const [k, e] of this.dmgAgg) if (e.t! >= DMG_AGG_WINDOW || e.t! >= e.dur) this.dmgAgg.delete(k);
    let n = 0; for (const e of this.effects) if (e.kind === 'dmg') n++;
    this.dmgLive = n;
    this.decayShake(dt);
    for (const s of this.shocks) s.t += dt;
    this.shocks = this.shocks.filter((s) => s.t < s.dur);
    for (const p of this.pings) p.t += dt;
    this.pings = this.pings.filter((p) => p.t < 6);
    for (const t of this.telegraphs) t.t += dt;
    this.telegraphs = this.telegraphs.filter((t) => t.t < t.dur);
  }
}

function segDist(p: Vec, a: Vec, b: Vec) {
  const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}

// Re-export data for UI convenience.
export { TOWERS, UNITS, Faction, rand };
