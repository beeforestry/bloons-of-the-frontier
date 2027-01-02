import { sampleOldGround, type GroundSample } from './m2mRestGround';
import { EnemyCull } from './enemyCull';
import { M2mTroopManager, humanTroopStyle, type M2mTroopDiag } from './m2mTroops';
import { M2mBossManager, isM2mBoss, type M2mBossDiag } from './m2mBosses';
import { M2mBugManager, isM2mBug, type M2mBugDiag } from './m2mBugs';
import { M2mRestManager, isM2mRest, mirrorStyleFor, REST_RIG_SPECS, type M2mRestDiag } from './m2mRest';
import { FAR_LOD_ON, BLOON_FAR, BOSS_FAR, simplifyGeometry, lightBossGeometries } from './farLod';
import { Falls, WING, Wings, fallPose, winged } from '../game/wings';
import { BEAT_VOICE, BossFalls, FALL, ownDeath } from '../game/bossFall'; import { BossFalls3d, beat3d } from './bossFall3d'; import { BUG_FALL, BUG_MAX, BugFalls } from '../game/bugFall'; import { BugFalls3d, bugBeat3d } from './bugFall3d';
import { WingFalls3d, beatWings, dropWings, leanWings, ownWings } from './wings3d';
import { keyHtml, keysHidden, hideKeys, type KeyCtx } from './keyGuide';
import { LEVI, feet, isLevi } from '../game/leviathan';
import { askLeave } from '../ui/phone';
import { towerById } from '../data/towers';
// Possess / First-Person (t37). Select one of YOUR towers or troops and press 👁 (or E) to
// see the LIVE match through its eyes. The 2D sim keeps running underneath (host authoritative,
// co-op safe): this module only renders a lazy three.js view of the current entities and feeds
// aim / fire / move input into the possessed entity's ManualCtl (Game.possessCtl).
import { poseWeaver, weaverStrike } from './weaver3d';
import { VINE } from '../game/vines';
import { brambleWhip, poseBramble, Vines3d, type VBomb, type VWall } from './bramble3d';
import { Webs3d } from './webs3d';
import * as THREE from 'three';
import { compressedFortTextures, createFortTextureLoader } from './fortTextures';
import { ArrivalVisual } from './arrival';
import { RIFT } from '../game/rift';
import { Nests3d } from './nests3d';
import { Mender3d } from './mender3d'; import { Dig3d } from './dig3d'; import { buried } from '../game/digger';
import { Veil3d, veilSheet } from './veil3d'; import { Fog3d } from './fog3d'; import { HUNT_FOG } from '../game/fogRound';
import { smokeSoon } from '../render/billow';
import { seen } from '../systems/TargetingSystem';
import { Shells3d } from './shell3d';
import { UPLINK } from '../overrun/uplink';
import { CORE, Rift3d, TROOPER, poseTrooper, lancerHere, riftTrooper, stripTrooper, trooperParts, type RiftFx, type Trooper } from './rift3d';
import { RescueVisual, type RescueRun } from './rescue';
import { MissionHud } from './missionHud';
import { installExhibits, installGaritas, upgrade, meadow, chiringas } from './Coastal';
import { station } from './Stations';
import { FpPerkKit } from './perks';
import type { Overrun } from '../overrun/Overrun';
import { guns, SIGNAL } from '../overrun/Rounds';
import { cloudDome } from './clouds';
import { walkBox, walkMaterial, WALK_GLB, strideM } from './walk3d';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './possess.css';
import { applyControls, controls, moveZone, place, saveControls, tapButton, thumb } from '../ui/touchLayout';
import './perks.css'; // survival perks UI (kept out of perks.ts so the sim can load in node tests)
import './hud.css'; // HUD polish layer (glass panels, health number, prompts)
import type { FpSfxName, Game, Listener3d } from '../game/Game';
import { callVoice, pitchOf, roarVoice, unitVoice } from '../game/voices';
import { MANUAL_BONUS, MANUAL_KIT } from '../game/Game';
import { FLIGHT, ROCKET, unitById, unitLook } from '../data/units';
import { SCALE } from '../core/scale';
import { blockDepth } from '../data/osmBlocks';
import { Tower } from '../entities/Tower';
import { Unit } from '../entities/Unit';
import { Enemy } from '../entities/Enemy';
import { gearLocker } from './gear';
import { OV_UNITS, OV_GEAR, OV_STATIONS, ovMonster, ovUnit, ovStation, SURV, BOSS_REGEN, THROW, RISEN, risenCd } from '../overrun/data';
import { Lobs3d, ROCK_K } from './lobs3d';
import type { Lob } from '../overrun/powers';
import { clubPose, giantArms, giantBend, giantCut, giantHand, giantPose } from './giant';
import { Danger3D } from './danger3d';
import { fanfare } from '../ui/service';
import { StreakHud } from './streakHud';
import { AirSupport } from './airSupport';
import { gunLook } from '../ui/profile';
import type { AbilityId, Launcher, ManualCtl, Vec } from '../core/types';
import { factionInfo } from '../data/factions';
import { buildMark } from '../data/paths';
import { ABILITIES } from '../data/abilities';
import { PCOLORS } from '../core/players';
import { NameTags } from './nameTags';
import { assetUrl } from '../assetUrl';
import { logEvent } from '../ui/BugReport';
import { MobShade } from './mobShade';
import { Tracks3d } from './tracks3d';
import { StepDust } from './stepDust';
import { Casings3d } from './casings3d';
import { Gulls3d } from './gulls3d';
import { brassOf } from '../game/casings';
import { dentAt } from '../data/craters';
import { groundH, heights, standH, setFineHeights, setRoof, setLofts, setDents, setBores, onStairs, roofLevel, overRoof, rawH, hasFine, CLIMB } from '../data/terrain';
import { Ocean, type OceanInfo } from './ocean';
import { SeaMirror } from './seaMirror';
import { HandsScene } from './handsScene';
import { SoftShaders } from './softShaders';
import { Spray, type SprayInfo } from './spray';
import { loadFort, fortH, fortMesh, morroSet, garitaSpots, FORT, type FortGrid, type MorroSet } from './morro3d';
import { Night, NIGHT, lighthouseBeam } from './night';
import { Esplanade, onPromenade } from './esplanade';
import { cemetery, cityWall, cityWallH } from './cemetery';
import { breakwater, breakwaterH } from './breakwater';
import { UNDEAD, undeadParts, eyeMaterial } from './undead';
import { carveMorro, morroT93, tex as fortPlaster, type T93Set } from './morro93';
import { CITY_LIGHTS, oldSanJuan } from './oldsj';
import { MIST, mistAt } from './mist';
import { NightGlow, GLOW, type GlowLamp } from './nightGlow';
import { DayCycle3D } from './daycycle3d';
import { BaseLamps } from './baseLamps';
import { PHASE_ICON, PHASE_NAME, visualNightness } from '../data/daycycle';
import { osmBuildings, type OsmSet } from './osmBuildings';
import { BAY_LIGHT, CANUELO, loadCabras, cabrasH, cabrasSet, distantMorro, CABRAS, type CabrasGrid, type CabrasSet } from './cabras3d';
import { BOARD_M, TOWER_SOLID_M, buildingHalf } from '../game/Game';
import { bulwark, driveBulwark, type BulwarkRig } from './bulwark3d';
import { deckNuke, driveTidebreaker, tidebreaker } from './tidebreaker3d';
import { tank, heli, beacon, prop, gun, gunFor } from './military';
import { enemySpriteTex, ENEMY_GLB, CENTRED_GLB } from './enemies3d';
import { WormSwarm3D } from './wormSwarm';
import { WormKings, KING_TOP, lobe, lobesOf, placeLobe } from './wormKing';
import { Armadillos, ARMA_BALL, ARMA_TOP } from './arma3d';
import { MirrorFx } from './mirrorFx';
import { MIRROR } from '../game/mirror';
import { topples } from '../game/armaMind';
import { CHUPA } from '../game/chupa';
import { Chupas3d, CHUPA_TOP } from './chupa3d';
import { dropsOver } from '../game/chupaMind';
import { MeleeKit } from './meleeKit';
import { FpDeaths, type PartSrc } from './deathParts';
import { DEATH_TUNE, type DeathEvent } from '../systems/Deaths';
import { ENEMIES } from '../data/enemies';
import { DownedMarks, SpecBar } from './downed';
import { FP_GUN, fittedGunHands, fpGun } from './fpGuns';
import { fpAk, fpLauncher, type FpLauncher } from './fpHeavy';
import { loadPlates } from './fpPlates';
import { loadHands } from './fpHands';
import { handReloadPose, type GunHands } from './gripHands';
import { oldArm, type OldArm } from './fpOld';
import { armCycle, armPace, fpArm } from '../data/arms';
import { FarShadow } from './farShadow';
import { facesYou } from './bloons3d';
import { loadGlbClone, loadTowerGlb, loadGlbParts, towerGlb, buildingGlb, TRIPO_VM, unitGlb, unitVmGlb, UNIT_VM, solidGlb, isCreature, isSolid, setSolidLite, skinPending, type GlbPart } from './glbModels';
import { solidParts, twinFx } from './solid3d';
import { RockField } from './rockField';
import { gather } from './gather';
import { ViewCull } from './viewCull';
import { GroundLod } from './groundLod';
import { TowerFar, TOWER_FAR } from './towerFar';
import { Footing, FOOT as FOOTING, tilt, ownSlope } from './footing';
import { beaconSolid } from './vehicles3d';
import { creatureTime } from './creature';
import { depthFor, stepLen } from './trooper3d';
import { SmokeFx } from './smokeFx';
import { findLimbs, limbPoint, weakSac, weakSacMaterial, type Limb } from './weakLimb';
import { setMatQuality, matOf } from './mats';
import { towerMesh } from './towers3d';
import { BASE_FX, BUILDING_3D_IDS, buildingMesh3d, foundation, scaffold, type BaseFx } from './buildings3d';
import { tierFx, depotTierFx, localBox, type TierFx } from './tierFx';
import type { Building } from '../entities/Building';
import { FpBuild, type BuildOv } from './build';
import { releaseGpu } from './gpuTrack';
import { TowerMenu, type TowerMenuOv } from './towerMenu';
import { TdBuild, waveCall } from './tdBuild';
import { Calls3d } from './calls3d';
import type { GlareSun } from './nuke3d';
import { FpPhysics } from './physics';
import type { Blocks3d } from './blocks3d';
import { WORK_OF } from '../data/fieldworks';
import { newRig, poseRig, stepRig, suspSpec, type GroundFn, type Rig } from './suspension';
import { buildMorroNav, morroNav } from '../overrun/nav';
import { Occluders, type WallHit } from './occlusion';
import { detailGround, groundTime, waterNormal, groundTex, WET, PUD } from './groundTex';
import { antiTile, setAntiTileQuality } from './antiTile';
import { breezeTime, leafClear } from './breeze';
import { LAMP, Lamps, type MateLamp } from './lamps';
import type { OpenPropsRig } from './openProps';
import { watchTowers } from './towers';
import { floraField, decoTo3D, type FloraItem, type FloraKind } from './flora';
import { buildWarzone, envStructure, type WarFx } from './warzone';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShotFx, type ShotWorld } from './shots';
import { Vfx3D } from './vfx3d';
import { FxPass } from './fxPass';
import { SHEETS } from './vfxArt';
import { AttackFx, type Prey } from './attackFx'; import { Attacks3d } from './attacks3d'; import { setBend, type Bend, type BodyKind } from './attackBend'; // t257
import { CombatQueue } from '../core/combatFx';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { Look } from './grade';
import { N8AOPass } from 'n8ao';
import { thriftyAo } from './aoThrift';
import { CinePass } from './cinePass';
import { Dragons3d } from './dragons3d';
import { INTRO_S, dropIntro, introduce } from '../ui/bossIntro';
import { DRAKE, WYRMS, isDrake, landed } from '../game/dragon';
import { THIN } from './subsurface';
import { resolveGfx, readGfx } from '../ui/gfx';
import { openGraphics } from '../ui/GraphicsMenu';
import { Perf } from './perf';
import { dunes } from './relief';
import { sunLook, tintEnv } from './sunLook';
import { gfxChunks, freeChunks } from './gfxChunks';
import { startMapSynth, stopMapSynth, msTurn, msInfo } from './mapsynth';
import { pad, BTN, type PadState } from '../ui/Gamepad';
import { morroGate, gateHeights, gateLamps } from './morroGate';
import { trueOutline, battlements, onParapet } from './morroPlan';
import { morroSets } from './morroSets';
import { morroShore, morroScrub, scrubCarpet } from './morroShore';
import { FARO } from './faro';
import { AGE } from './masonry';
import { morroWalls, morroPassages, fillSlits, PASSAGES, type WallStats } from './morroWalls';
import { MuzzleFlash, Impacts } from './fx';
import { CombatFeel } from './viewmodelAnim';
import { Sparks, MuzzleSmoke } from './impactFx';
import { SpaceProbe } from '../audio/space';
import { music, musicButton } from '../audio/music';
import { DangerSense } from './dangerSense';
import { HitReact, type React } from './hitReact';
import { BODY, HEAD, LEGS, LEG_L, LEG_R, LIMB_BIT, LIMB_ZONE, MAN_BODY, PART_HEAD, PART_LIMB, crawling, limbOfHip, type Pt, type Zone } from '../game/limbs';
import { Limbs3d, armSide, markParts, pieceOf, without, type Own } from './limbs3d';
import { WEAPON_FEEL, ENEMY_FEEL, RUN_POSE, recoilProfile, spring, ease, type Spring } from './weaponFeel';

const SH_R = 22; // t51: half-size (m) of the sun's shadow box
/** Metres per map pixel for POSITIONS (garden ~110 x 74 m). t53: per map — El Morro is true scale (0.25, real lidar
 * terrain), set in the constructor from map.mpp. Object SIZES keep the game scale SZ so units/bloons look the same. */
export let S = 0.05;
const SZ = 0.05;
/** t257: half length and height of a model, for bodies that aren't warped. */
const ATKM = new THREE.Matrix4(), BOX1 = { x: 1, h: 1 }, boxOf = (o: THREE.Object3D) => { o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return b.isEmpty() ? BOX1 : { x: Math.max(0.05, b.max.x, -b.min.x), h: Math.max(0.1, b.max.y - Math.min(0, b.min.y)) }; };
/** How big a boss's model is drawn (metres per unit of it). */
const bossK = (d: { id: string; radius: number }) => (d.id === LEVI.id ? LEVI.k : Math.max(1, d.radius * SZ * 0.9));
/** Marksman sight picture: fine crosshair to the middle, heavy posts, a mil dot scale and a lit centre dot. */
const SCOPE = (() => {
  const mil = [1, 2, 3, 4].flatMap((n) => [[n, 0], [-n, 0], [0, n], [0, -n]]).map(([x, y]) => `<circle cx="${x * 7}" cy="${y * 7}" r=".62"/>`).join('');
  const post = [[-50, -1, 16, 2], [34, -1, 16, 2], [-1, -50, 2, 16], [-1, 34, 2, 16]].map(([x, y, w, h]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('');
  return `<div class="ps-scope" id="ps-scope" hidden><div class="lens"><svg viewBox="-50 -50 100 100" aria-hidden="true"><path d="M-34 0H-1.6M1.6 0H34M0 -34V-1.6M0 1.6V34"/>${mil}${post}<circle class="dot" r=".75"/></svg></div><span>×5</span></div>`;
})();
const ADS_FOV = 14; // t74: Marksman scope zoom (~5x vs 70° hipfire)
const RIDE_CAM = 0.7; // t147: share of the vehicle body's pitch / roll the driving camera takes (all of it is a bit much)
/** Fallback hex when enemy.data.color is missing — keyed to match painted v3 sprites. */
const BLOON_COL: Record<string, number> = { red: 0xff3333, blue: 0x3388ff, green: 0x33cc33, yellow: 0xffcc00, pink: 0xff66cc, lead: 0x5b6270, ceramic: 0xe9e4dc, moab: 0x5aa0e8 };
const BUG_COL: Record<string, number> = { scavenger: 0xd9792b, hunter: 0xc4562b, charger: 0x8a5a2b, brood: 0xb38a2e, bile_titan: 0x6a7d2a, ironback: 0x6f7780, warden: 0x46c6e8, mender: 0x2fbf6a, changa: 0x9a6a3a, armadillo: 0xa8683a, chupacabra: 0x8a7a6c, mirror: 0xdfe6f2, apiarist: 0xd9b36a, gargoyle: 0x9a6bd1, worm_swarm: 0x8e141b, bramble: 0x8a8a4a, vine_wall: 0x6b4a2a, hive_nest: 0x8a5a34, rift_lancer: 0x8a5ad0, rift_carrier: 0x8a5ad0 };
function enemyCol(e: { data: { id: string; color?: string; family?: string } }): number {
  const hex = e.data.color;
  if (hex && /^#?[0-9a-fA-F]{6}$/.test(hex.replace('#',''))) return parseInt(hex.replace('#',''), 16);
  return (e.data.family === 'bloon' ? BLOON_COL : BUG_COL)[e.data.id] ?? 0xe8352f;
}
const BOSS_COL: Record<string, number> = { moab: 0x2f6fd8, boss_zeppelin: 0x8a3fd8, boss_leviathan: 0x1f9a8a, boss_scarab: 0xb8862b, boss_dreadnought: 0x3a3f48, boss_weaver: 0x3a3440, boss_worms: 0x8e141b, gargoyle: 0x707070, boss_dragon: 0x2a2422, bramble: 0x8a8a4a };
const coarse = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };
const pistol = (k: string) => k === 'pistol';
const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });

export interface PossessHost { g: Game; onExit(o?: Target): void; /** t233: come straight back in, with a fresh renderer */ again?(): void }
/** t78: Overrun mode — spawn straight into first person; Esc/E/Tab opens the tactical map instead of 'leaving'. */
export interface PossessOpts { overrun?: boolean }
type Target = Tower | Unit | Enemy;

/** Enemy -> 3D centre height (m). Aircraft fly high, bloons float, bugs crawl. */
function enemyY(e: Enemy) { if (isLevi(e)) return LEVI.midM; if (isDrake(e)) return (e.drgH ?? DRAKE.airM) + (landed(e) ? 4.6 : 3.9); if (e.data.wyrm) { const W = WYRMS[e.data.id]; return W.airM + W.k * 0.33; } if (e.data.mirror) return 1.05; if (e.data.vine === 'wall') return 1.15; if (e.data.nest) return 0.85; if (e.data.id === 'bramble') return 1.5 + VINE.hoverM; const sc = (e.scaleMul || 1) * (e.ov?.brute ? SURV.bruteScale : 1); return e.data.air ? 6.5 : e.data.family === 'bloon' ? (e.data.boss || e.data.id === 'moab' ? 2.6 : 1.3) : Math.max(0.35, e.data.radius * sc * SZ * 0.8); }
/** t209: aim assist in radians off the body's edge, and its cap in metres. */
const AIM_ASSIST = { mouse: 0.004, pad: 0.022, touch: 0.026, maxM: 0.45 } as const;
function enemyR(e: Enemy) { if (isLevi(e)) return 9.5; if (isDrake(e)) return 2.4; if (e.data.wyrm) return WYRMS[e.data.id].k * 0.24; if (e.data.mirror) return 0.42; if (e.data.vine === 'wall') return 1.2; if (e.data.nest) return 1.35; if (e.data.ship) return 3.2; const sc = (e.scaleMul || 1) * (e.ov?.brute ? SURV.bruteScale : 1); return Math.max(0.38, e.data.radius * sc * SZ * 1.15); }

/** t103: first-person tint for an enemy's element status (null = none). Frozen > burning > soaked > shocked > chilled. */
const TINT_C = new THREE.Color();
const HIT_C = new THREE.Color(0xff3a2a); // enemy hit flash
/** t130b first-person climb rule: look-ahead (m) and the steepest rise a troop can walk up (m per m; stairs ~0.7, fort walls > 2). */
/** t131: the same limit going down: wall faces are walls both ways (you can't drop off a bastion past a closed gate) */
/** t177 weakspots: at/below this fraction of the drawn height = legs. The critical spot is the glowing mark on a limb (weakLimb.ts). */
export const WEAK_LEGS = 0.36;
/** t293: how much wider than it is a limb may be aimed at (m, and more with distance). */
const LIMB_AIM = 0.05;
/** What a stump of it looks like inside. */
const goreOf = (id: string) => new THREE.Color(ICHOR[id] ?? 0x8a1414).multiplyScalar(0.3).lerp(new THREE.Color(0x5a0a08), 0.55).getHex();
/** t177: native model heights (m) of the bug GLBs, for mobs whose set has not loaded yet. */
const BUG_TOP: Record<string, number> = { scavenger: 0.72, hunter: 1.68, charger: 0.9, brood: 1.08, ironback: 0.87, warden: 0.81, mender: 0.92, changa: 0.52, armadillo: ARMA_TOP / 1.52, chupacabra: CHUPA_TOP / 1.44, apiarist: 2.03, bile_titan: 2.65, boss_weaver: 2.85, boss_worms: KING_TOP / 1.8, bramble: 2.6, vine_wall: 2.4, rift_lancer: 2.2 / 1.2 };
export { CLIMB };
/** t199: metres kept clear in front of a body / a vehicle, of the map's edge, and how deep you may wade; heights of the wall rays. */
const FOOT = { body: 0.3, car: 1.3, edge: 4, wade: 0.7, rays: [0.9, 1.35], /** t229: knee height, for props */ low: 0.5, /** and how far past an edge a parapet still holds you */ beyond: 0.6 } as const;
/** t130 photo sky (art_src/tools/sky_t130.py): sun position in the source HDRI, kept height fraction, horizon colour. */
const SKY_PHOTO = { u: 0.5952, elev: (48 * Math.PI) / 180, crop: 0.56, horizon: 0xa3aab8 };
/** Ichor colour per bug (hit spray). */
const ICHOR: Record<string, number> = { scavenger: 0xb8e04a, hunter: 0x9bd34a, charger: 0xe0b33a, brood: 0xd7e86a, ironback: 0x7fc4a0, warden: 0xa8f060, mender: 0x58ff8a, changa: 0xd8a050, armadillo: 0xb8d060, chupacabra: 0xb0303a, mirror: 0xdfe6f2, apiarist: 0xe8b04a, gargoyle: 0x8fb0ff, bile_titan: 0xc6f03a, bramble: 0x9ab84a, vine_wall: 0x7a5a34, hive_nest: 0xffa53a, rift_lancer: 0xb98aff, rift_carrier: 0xffb35a };
function elemTint(e: Enemy): number | null {
  if (e.ally) return 0xff7ae6; // t190: charmed by a Charmcap
  const s = e.el;
  if (s.frozenT > 0) return 0xaee4ff;
  if (s.burn > 0) return 0xffbb88;
  if (s.steamT > 0) return 0xe6e6e6;
  if (s.wet > 0) return 0xb4d0ff;
  if (s.shock > 0) return 0xfff4b0;
  if (s.chill > 0) return 0xd8f2ff;
  return null;
}
/** t103: which badge an enemy shows in first person (most important status first). */
type Badge = 'ice' | 'burn' | 'steam' | 'wet' | 'shock' | 'chill';
function elemBadge(e: Enemy): Badge | null {
  const s = e.el;
  return s.frozenT > 0 ? 'ice' : s.burn > 0 ? 'burn' : s.steamT > 0 ? 'steam' : s.wet > 0 ? 'wet' : s.shock > 0 ? 'shock' : s.chill > 0 ? 'chill' : null;
}
const BADGES = new Map<Badge, THREE.CanvasTexture>();
/** Vector-drawn badge (no emoji font needed): dark disc + coloured glyph. */
let fusedBadgeTex: THREE.CanvasTexture | null = null;
/** t104 fused-tower decoration (world units): two flat gold rings, an additive light column, a ★ badge sprite. */
const markTex = new Map<string, THREE.CanvasTexture>();
/** t105 branch / recipe emblem texture: dark pentagon shield + coloured rim + glyph letters. */
function markTexture(color: string, glyph: string): THREE.CanvasTexture {
  const k = color + glyph; let t = markTex.get(k); if (t) return t;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
  c.fillStyle = '#141a22'; c.strokeStyle = color; c.lineWidth = 5; c.beginPath(); c.moveTo(32, 4); c.lineTo(59, 24); c.lineTo(50, 59); c.lineTo(14, 59); c.lineTo(5, 24); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = color; c.font = 'bold 24px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(glyph, 32, 36);
  t = new THREE.CanvasTexture(cv); markTex.set(k, t); return t;
}
function fusedGroup(r: number, color = '#ffd84a', glyph?: string): THREE.Group {
  const gr = new THREE.Group(), gold = new THREE.Color(color).getHex();
  const mat = (o: number) => new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide });
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(r, Math.min(r * 0.05, 0.14), 6, 48), mat(0.9)); r1.rotation.x = -Math.PI / 2;
  const r2 = new THREE.Mesh(new THREE.RingGeometry(r * 1.12, Math.min(r * 1.2, r * 1.12 + 0.22), 48, 1, 0, Math.PI * 1.6), mat(0.7)); r2.rotation.x = -Math.PI / 2;
  const col = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.35, r * 0.6, 1, 24, 1, true), mat(0.06));
  if (!fusedBadgeTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
    c.fillStyle = '#2a1d00'; c.strokeStyle = '#ffd84a'; c.lineWidth = 5; c.beginPath(); c.arc(32, 32, 27, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffd84a'; c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, rr = k % 2 ? 8 : 19; c.lineTo(32 + Math.cos(a) * rr, 33 + Math.sin(a) * rr); } c.closePath(); c.fill();
    fusedBadgeTex = new THREE.CanvasTexture(cv);
  }
  const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyph ? markTexture(color, glyph) : fusedBadgeTex, transparent: true, fog: false })); badge.scale.setScalar(Math.max(0.35, r * 0.32)); badge.renderOrder = 5;
  gr.add(r1, r2, col, badge); gr.name = 'fusedFx';
  return gr;
}
function badgeTex(k: Badge): THREE.CanvasTexture {
  let t = BADGES.get(k); if (t) return t;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
  c.fillStyle = 'rgba(10,16,24,0.72)'; c.beginPath(); c.arc(32, 32, 29, 0, 7); c.fill();
  const col = { ice: '#bff0ff', burn: '#ff8a3a', steam: '#f2f2f2', wet: '#5fb4ff', shock: '#ffe95a', chill: '#d8f4ff' }[k];
  c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.arc(32, 32, 29, 0, 7); c.stroke(); c.fillStyle = col; c.lineCap = 'round';
  if (k === 'wet') { c.beginPath(); c.moveTo(32, 12); c.bezierCurveTo(44, 28, 46, 34, 46, 39); c.arc(32, 39, 14, 0, Math.PI); c.bezierCurveTo(18, 34, 20, 28, 32, 12); c.fill(); }
  else if (k === 'burn') { c.beginPath(); c.moveTo(32, 10); c.bezierCurveTo(48, 26, 48, 40, 44, 46); c.arc(32, 44, 12, 0, Math.PI); c.bezierCurveTo(16, 38, 22, 28, 32, 10); c.fill(); c.fillStyle = '#ffe27a'; c.beginPath(); c.arc(32, 44, 6, 0, 7); c.fill(); }
  else if (k === 'shock') { c.beginPath(); c.moveTo(36, 10); c.lineTo(20, 36); c.lineTo(31, 36); c.lineTo(26, 54); c.lineTo(44, 27); c.lineTo(33, 27); c.closePath(); c.fill(); }
  else if (k === 'chill' || k === 'ice') {
    if (k === 'ice') { c.globalAlpha = 0.5; c.fillRect(17, 17, 30, 30); c.globalAlpha = 1; }
    c.lineWidth = 4; for (let i = 0; i < 3; i++) { const a = i * Math.PI / 3; c.beginPath(); c.moveTo(32 - Math.cos(a) * 17, 32 - Math.sin(a) * 17); c.lineTo(32 + Math.cos(a) * 17, 32 + Math.sin(a) * 17); c.stroke(); }
  } else { c.lineWidth = 4; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(22 + i * 10, 48); c.bezierCurveTo(16 + i * 10, 38, 28 + i * 10, 30, 22 + i * 10, 16); c.stroke(); } }
  t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; BADGES.set(k, t); return t;
}
const esc = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
/** t201: metres from the camera beyond which bugs and soldiers use their light meshes. */
const CREATURE_FAR = 16;
interface TroopLod { parts: THREE.InstancedMesh[]; n: number; walk: THREE.InstancedBufferAttribute; gait: THREE.InstancedBufferAttribute; /** t207: hip turn, metres per cycle; t284: the hill ahead, the hill to the right + 1 */ step: THREE.InstancedBufferAttribute; skel: boolean }
interface TroopSet extends TroopLod { cap: number; far: TroopLod | null }
const WEAK_UP = new THREE.Vector3(0, 1, 0);
/** t212: a lumpy wet chip for hits and deaths (was a flat bright triangle). */
function chipGeo() { const g = new THREE.IcosahedronGeometry(0.1, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.35 * Math.sin(x * 61 + y * 43) * Math.cos(z * 57); p.setXYZ(i, x * k * 1.35, y * k * 0.8, z * k); } g.computeVertexNormals(); return g; }
/** Colours of the pools on the ground: acid, burning ground, honey. */
const POOL_C = { acid: new THREE.Color(0x7ee02c), fire: new THREE.Color(0xff7a22), honey: new THREE.Color(0xe8ac2a) };
/** What the hands do with the magazine, heard when it is seen (the times of viewmodelAnim.ts): out, the next one in, the bolt. */
const RELOAD_CUES: [number, FpSfxName][] = [[0.27, 'magout'], [0.55, 'magin'], [0.74, 'bolt']];
export class Possess {
  readonly g: Game; obj: Target; isTower = false;
  /** t78: possessing a turned Overrun monster (bite + ability instead of a gun). */
  isBug = false; readonly ovr: boolean;
  /** t210: the playable blimp: flies where you look. */
  isFly = false;
  /** t210: bosses and the Beekeeper are played from behind, so you see them walk, turn and fight; insects stay in first person. t216: towers too. */
  third = false; private body = { h: 2.5, len: 3 }; private bodyOf: unknown = null; private hideMe = false; private bodyAng = 0; private faceT = 0; private faceN = 0;
  /** t78: monster ability presses (sent with the control state). */
  abN = 0; ab2N = 0; ab3N = 0; private sentAb = 0; private bugEye = 0.9;
  /** t50 warzone styling is Tropical only (terrain alone no longer implies it: El Morro has real terrain too). */
  /** t133: the hive comes as the Hollow Garrison in Hive Rounds at night on El Morro (not in a night the player picked for another game) */
  private get undead() { return !!this.night && this.g.map.id === 'morro' && !!this.g.overrun?.hiveRounds; }
  get isWar() { return this.g.map.id === 'tropical' && this.g.map.flavor !== 'cabras'; }
  /** t99: Isla de Cabras realism pass (fine lidar heights, El Canuelo, aerial-placed flora) instead of the t50 warzone. */
  get isCabras() { return this.g.map.id === 'tropical' && this.g.map.flavor === 'cabras' && !!this.g.map.terrain; }
  /** t53: true-scale map built from real elevation/imagery (El Morro). */
  get real() { return (this.g.map.mpp ?? 0.05) > 0.051; }
  /** Ground (standing) height in metres at map px — test hook. */
  groundAt(x: number, y: number) { return standH(this.g.map, x, y); }
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera; /** t297 the gun and hands, with lights of their own */ private hands3: HandsScene; /** t297 */ readonly softSh: SoftShaders;
  root: HTMLDivElement; touch = coarse();
  yaw = 0; pitch = -0.12; keys = new Set<string>(); firing = false; locked = false;
  /** t136: first-person tower placement (Overrun survivors on foot) */
  build: FpBuild | null = null;
  towerMenu: TowerMenu | null = null;
  /** t137: BVH line of sight against static world meshes (walls stop shots, holes land on walls) */
  occl = new Occluders(); /** t229: things you bump into but may shoot past: props, tree trunks, benches, huts */ bump = new Occluders(true); private wall: WallHit | null = null; wallBlocks = 0;
  /** t139: debris physics (Jolt since t146) (medium/high quality; loads lazily) */
  phys: FpPhysics | null = null;
  /** a static world object: indexed for line of sight and (when physics is on) built as colliders */
  private farSh: FarShadow | null = null;
  private solid(o: THREE.Object3D | null | undefined) { this.occl.add(o); this.phys?.add(o); this.farSh?.add(o); }
  /** Walls and structures that come apart (blocks3d.ts, its own chunk): `f` runs once it is loaded. */
  private wreck3: Blocks3d | null = null; private wreckQ: ((b: Blocks3d) => void)[] = [];
  private breakable(f: (b: Blocks3d) => void) { if (this.wreck3) f(this.wreck3); else this.wreckQ.push(f); }
  private unsolid(o: THREE.Object3D) { this.occl.drop(o); this.phys?.drop(o); this.farSh?.drop(o); }
  worldReady = false; private curtainT0 = performance.now(); private curtainDone = false; // t171 deploy curtain
  joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }; lookId = -1; lookX = 0; lookY = 0; fireId = -1; fireX = 0; fireY = 0;
  ctl: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0 };
  fps = 60; private fpsAcc = 0; private fpsN = 0; private slow = 0; private pr = 1;
  /** t101 first-person audio: per-weapon report, hit tick, kill confirm, footsteps, vehicle engine. */
  private ear: Listener3d | null = null; readonly space = new SpaceProbe();
  kills = 0; steps = 0; lastSfx = ''; private killE: Enemy | null = null; private killT = 0; private stepN = 0; private engOn = false;
  /** Which report your own weapon makes (re-read per shot, so boarding a vehicle / tier-ups switch sound). */
  private grass?: ReturnType<typeof meadow>;
  private kites?: ReturnType<typeof chiringas>;
  private stations: ReturnType<typeof station>[] = [];
  private missionHud?: MissionHud;
  private rescue?: RescueVisual;
  private modelRequest = 0;
  private get kit() {
    const mode = this.g.overrun?.rounds;
    return this.obj instanceof Unit && mode?.active(this.obj) ? mode : undefined;
  }
  private hudHpSig = '';
  /** HUD: hit-point number next to the unit name and a `.low` state on the health panel (hud.css). */
  private hudHp(hp: number, frac: number) {
    const low = frac > 0 && frac < 0.3, sig = `${hp}|${low}`;
    if (sig === this.hudHpSig) return;
    this.hudHpSig = sig;
    const me = this.el.hp.closest('.ps-me'), nm = me?.querySelector<HTMLElement>('.nm');
    if (!me || !nm) return;
    nm.dataset.hp = String(Math.max(0, hp)); me.classList.toggle('low', low);
  }
  private trade() {
    const mode = this.kit;
    if (!(this.obj instanceof Unit) || !mode) return;
    const prev = mode.weapon;
    mode.swap(this.obj);
    if (mode.weapon === prev) return;
    this.setAds(false);
    this.g.fpAudio?.shot('scope');
    void this.loadViewmodel().catch(e => console.warn('viewmodel',e));
  }
  /** How far the reload was on the last frame. */
  private rlWas = 0;
  weaponSfx(): FpSfxName {
    if (this.kit) return this.kit.weapon === 'sniper_monkey' ? 'marksman' : this.kit.weapon === 'spartan' ? 'rail' : 'rifle';
    const o = this.obj; if (o instanceof Enemy) return 'bite';
    if (o instanceof Tower) return this.g.towerVoice(o);
    if (this.launcherUp) return 'rocket'; const t = o.t(this.g); return unitVoice(o, t.weapon, t.stats.range >= 60);
  }
  hits = 0; shots = 0; private lastShot = -1; private hitT = 0; private sendT = 0; private sentFire = false;
  private bloonMeshes = new Map<string, THREE.InstancedMesh>(); private bloonMesh!: THREE.InstancedMesh; private bugMesh!: THREE.InstancedMesh; private wormSwarm!: WormSwarm3D; private wormKings!: WormKings; /** t272 */ private drakes3d: Dragons3d | null = null; /** t269 */ private armas!: Armadillos; /** t289 */ private chupas!: Chupas3d; private lobes = new WeakMap<Enemy, Enemy[]>(); private unitMesh!: THREE.InstancedMesh; private acidMesh!: THREE.InstancedMesh; private poolMesh!: THREE.InstancedMesh; private beeBodyMesh!: THREE.InstancedMesh; private beeStripeMesh!: THREE.InstancedMesh; private beeWingMesh!: THREE.InstancedMesh; private bitMesh!: THREE.InstancedMesh;
  /** t76: per-enemy-type instanced GLB sets (one InstancedMesh per GLB primitive, shared matrices) + boss/blimp templates. */
  /** survival perks, magazine, hitmarker / damage numbers (src/fps/perks.ts) — survivors on foot in Overrun modes */
  perkKit: FpPerkKit | null = null;
  /** t212: medals, kill streak and its rewards on screen / in the world */
  streak: StreakHud | null = null; air: AirSupport | null = null;
  private enemySets = new Map<string, { parts: THREE.InstancedMesh[]; n: number; cap: number; glb: string; atk?: THREE.InstancedBufferAttribute; box?: { x: number; h: number }; walk?: THREE.InstancedBufferAttribute; biped?: boolean; /** t133 undead skin */ skin?: { scale: number; lean: number; wide: number }; top?: number; limbs?: Limb[]; cripple?: THREE.InstancedBufferAttribute; eyes?: THREE.InstancedMesh; /** t201: light meshes for enemies far from the camera */ skel?: boolean; gait?: THREE.InstancedBufferAttribute; step?: THREE.InstancedBufferAttribute; far?: { parts: THREE.InstancedMesh[]; n: number; atk?: THREE.InstancedBufferAttribute; gait?: THREE.InstancedBufferAttribute; step?: THREE.InstancedBufferAttribute; walk: THREE.InstancedBufferAttribute; cripple: THREE.InstancedBufferAttribute } }>();
  /** t202: the Beekeeper's clouds and chimney trail */ fumes: SmokeFx | null = null; /** t286 */ veil3d: Veil3d | null = null; /** t291 */ fog3: Fog3d | null = null;
  /** t108: per-enemy gait phase (radians) from the distance walked; vm.walk = test hook. */
  private walkPh = new Map<Enemy, { x: number; y: number; ph: number; /** t207: smoothed speed (m/s), 0..1 walking, metres per cycle */ v?: number; g?: number; D?: number }>();
  private frameDt = 1 / 60;
  private walkPhase(e: Enemy, k: number, biped: boolean, skel = false) {
    if (isLevi(e)) return (e.walked / LEVI.strideM) * Math.PI * 2; // t258: in step with the feet that crush
    let w = this.walkPh.get(e); if (!w) { w = { x: e.x, y: e.y, ph: (e.uid * 1.37) % 6.283 }; this.walkPh.set(e, w); }
    if (this.g.paused) { w.x = e.x; w.y = e.y; return w.ph; }
    const d = Math.min(2, Math.hypot(e.x - w.x, e.y - w.y) * S), v = d / Math.max(1e-3, this.frameDt); w.x = e.x; w.y = e.y; let len = strideM(k, biped);
    if (skel) { w.v = (w.v ?? v) + (v - (w.v ?? v)) * Math.min(1, this.frameDt * 5); w.g = (w.g ?? 1) + ((w.v > 0.2 ? 1 : 0) - (w.g ?? 1)) * Math.min(1, this.frameDt * 6); w.D = stepLen(w.v / k); len = w.D * k; }
    w.ph += (d / len) * Math.PI * 2;
    if (this.walkPh.size > 1500) for (const q of this.walkPh.keys()) if (!q.alive) this.walkPh.delete(q);
    return w.ph;
  } private bossTpl = new Map<string, THREE.Group>();
  private bossModels = new Map<Enemy, THREE.Group>(); private towerModels = new Map<Tower, { root: THREE.Group; head: THREE.Group; veh?: 'tank' | 'destroyer' | 'beacon'; tier?: number; model?: THREE.Group; base?: number; fx?: TierFx }>();
  /** t169: pad buildings (Supply / Reactor / Barracks) drawn per building and tier, rebuilt when one is built or upgraded. */
  private padModels = new Map<Building, { root: THREE.Group; body: THREE.Group; key: string; gy: number; h: number; model?: THREE.Object3D; fx?: BaseFx; scaffold?: THREE.Object3D; solid?: boolean }>();
  private unitVeh = new Map<Unit, { g: THREE.Group; ang: number; x: number; y: number; glb?: string; rig?: Rig; /** the part that aims */ head?: THREE.Object3D | null; look?: number }>();
  /** t147: suspension rigs for parked vehicles and the one you drive (wheel rays on the Jolt world, else the terrain). */
  private parkedRig = new Map<number, Rig>(); private myRig: (Rig & { hd: number; ux: number; uy: number }) | null = null;
  private wheelGround: GroundFn = (x, z) => {
    const t = standH(this.g.map, x / S, z / S), y = this.phys?.groundY(x, z, t + 1.6, 4);
    return y != null && Math.abs(y - t) < 1.2 ? y : t;
  };
  /** t77: Vanguard troop GLBs — per (unit, tier) instanced sets for infantry, clone templates for Raider / Scorpion (lazy, on first sight). */
  private m2m: M2mTroopManager | null = null;
  private m2mBosses: M2mBossManager | null = null;
  private m2mBugs: M2mBugManager | null = null;
  private m2mRest: M2mRestManager | null = null;
  /** Mesh2Motion common bug & spider diagnostics for tests. */
  m2mBugStats(): M2mBugDiag | null { return this.m2mBugs?.stats() ?? null; }
  /** Mesh2Motion Group 4 biped creatures (apiarist, rift_lancer, mirror) diagnostics for tests. */
  /** Test diagnostic, filled after each rendered entity sync while a test records. */
  m2mGroundProbe: { e: Enemy; speed: number; samples: (GroundSample & { t: number; x: number; y: number; moved: number })[]; lastX: number; lastY: number } | null = null;
  private driveGroundProbe(dt: number) {
    const q = this.m2mGroundProbe; if (!q) return;
    const e = q.e, g = this.g;
    q.lastX = e.x; q.lastY = e.y;
    e.speedK = 0;
    const w = q as typeof q & { cx?: number; cy?: number; theta?: number; px?: number; py?: number };
    const radius = 1.8 / S;
    if (w.cx === undefined) {
      w.theta = 0;
      w.cx = e.x - radius; w.cy = e.y;
      w.px = e.x; w.py = e.y;
    }
    if (!g.paused && q.speed > 0) {
      w.theta! += q.speed * dt / 1.8;
      w.px = w.cx + radius * Math.cos(w.theta!);
      w.py = w.cy! + radius * Math.sin(w.theta!);
      e.ang = Math.atan2(Math.cos(w.theta!), -Math.sin(w.theta!));
    }
    e.x = w.px!; e.y = w.py!;
  }
  private recordGroundProbe(dt: number) {
    const q = this.m2mGroundProbe; if (!q) return;
    const sample = this.m2mRestGround(q.e);
    const prev = q.samples.length ? q.samples[q.samples.length - 1].t : 0;
    const previous = q.samples.length ? q.samples[q.samples.length - 1] : null;
    if (sample) q.samples.push({ ...sample, t: prev + dt, x: q.e.x, y: q.e.y, moved: previous ? Math.hypot(q.e.x - previous.x, q.e.y - previous.y) * S : 0 });
  }
  m2mRestGround(e: Enemy): GroundSample | null {
    const terrain = standH(this.g.map, e.x, e.y), groundAt = (x: number, z: number) => standH(this.g.map, x / S, z / S);
    const now = this.m2mRest?.groundSample(e, terrain, groundAt);
    if (now) return now;
    if (e.data.id === 'rift_lancer') {
      const m = this.bossModels.get(e);
      let out: GroundSample | null = null;
      if (m?.visible) m.traverse((o) => { if (!out && (o as THREE.Mesh).isMesh) out = sampleOldGround(o as THREE.Mesh, 0, 'previous', terrain, groundAt); });
      return out;
    }
    const sets: Pick<TroopLod, 'parts' | 'n'>[] = [];
    if (e.data.id === 'mirror') { for (const t of this.troopSets.values()) { sets.push(t); if (t.far) sets.push(t.far); } }
    else { const t = this.enemySets.get(e.data.id); if (t) { sets.push(t); if (t.far) sets.push(t.far); } }
    const mx = new THREE.Matrix4();
    for (const set of sets) for (const m of set.parts) for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, mx);
      if (Math.hypot(mx.elements[12] - e.x * S, mx.elements[14] - e.y * S) > 1.5) continue;
      const out = sampleOldGround(m, i, 'previous', terrain, groundAt);
      if (out) return out;
    }
    return null;
  }
  m2mRestStats(): M2mRestDiag | null { return this.m2mRest?.stats() ?? null; }
  /** Mesh2Motion human troop diagnostics for tests. */
  m2mStats(): M2mTroopDiag | null { return this.m2m?.stats() ?? null; }
  /** Mesh2Motion dragon & boss diagnostics for tests. */
  m2mBossStats(): M2mBossDiag | null {
    const drakes = this.drakes3d?.m2mDiag() ?? [];
    if (!this.m2mBosses && !drakes.length) return null;
    if (!this.m2mBosses) this.m2mBosses = new M2mBossManager(this.scene);
    return this.m2mBosses.stats(drakes);
  }
  private troopSets = new Map<string, TroopSet>(); /** t201: walk phase of each soldier from the metres it covered */ private unitPh = new Map<Unit, { x: number; y: number; ph: number; g: number; v: number; T: number; back: boolean; len?: number }>(); private vehTpl = new Map<string, THREE.Group>(); private unitGlbReq = new Set<string>();
  private sun!: THREE.DirectionalLight; private sky!: THREE.Group; private clouds: THREE.Mesh | null = null; private sunDir = new THREE.Vector3(-0.5, 0.36, -0.79).normalize();
  private gunBase = new THREE.Vector3(0.22, -0.22, -0.45); private gunRoll = 0; private bob = 0;
  /** t42 test hooks: what the first-person view actually loaded. */
  vm = { gate: 0, oldsj: null as null | { tris: number; built: number; walls?: number }, fortChunks: 0, fort: null as null | { verts: number; tris: number; garitas: number; arcades: number; lighthouse: number; masonry: number }, t93: null as null | T93Set['stats'], cabras: null as null | (CabrasSet['stats'] & { chunks: number; tris: number; window: number }), parked: 0, parkedGlb: 0, boards: 0, kind: 'box', hands: 0, props: 0, vehicles: 0, flora: 0, quality: 'high' as 'high' | 'medium' | 'low', tex: { flora: 0, lod: 0, gun: 0, glove: 0, proc: 0 }, size: {} as Record<string, number[]>, towers3d: {} as Record<string, number>, pads3d: {} as Record<string, number>, enemyGlb: {} as Record<string, string>, unitGlb: {} as Record<string, string[]>, unitGlbLoaded: [] as string[], ocean: null as null | OceanInfo, wet: null as null | { on: number; meshes: number; verts: number; band: number; soaked: number; tall: number; bakes: number; ms: number }, spray: null as null | SprayInfo, shaderErrors: 0, fineOk: null as null | boolean, walk: { sets: 0, bosses: 0 }, skyPhoto: false, walls: null as null | WallStats, undead: 0, cemetery: 0, breakwater: 0, osm: null as null | OsmSet['stats'] };
  /** 2026-11-19 living ocean (src/fps/ocean.ts): Gerstner swell + fresnel + shore foam; vm.ocean = test hook. */
  ocean: Ocean | null = null; /** t278 */ seaMirror: SeaMirror | null = null;
  /** 2026-11-23 cliff spray (src/fps/spray.ts): swell-timed white water on cliffs / sea walls / riprap; vm.spray = test hook. */
  spray: Spray | null = null;
  /** t80 El Morro: fine fort heights + set pieces; the lidar floor geometry / photo it lowers + re-uses. */
  private fort: FortGrid | null = null; private morro: MorroSet | null = null; private floorGeo: THREE.BufferGeometry | null = null; private groundPhoto: THREE.Texture | null = null;
  /** t80: parked world vehicles in the scene (by ParkedVeh id) + what the possessed trooper currently is. */
  private parkedObjs = new Map<number, { g: THREE.Group; glb?: string }>(); private vehId = '';
  private war: WarFx | null = null;
  private ctxLost = false; private lostAt = 0; private bad = 0; private badT = 0;
  /** t107: pooled GLB death parts + cursor into g.deaths. */
  deathParts!: FpDeaths; /** t267 */ private wingMind = new Wings(); private falls!: Falls; private falls3d: WingFalls3d | null = null; private fellNow = new Set<number>(); /** t282 */ private downs = new BossFalls(); private downs3d: BossFalls3d | null = null; /** t292 */ private bugsDown = new BugFalls(); private bugs3d: BugFalls3d | null = null; private deathCur = -1; private bossParts = new Map<string, PartSrc[]>(); private dyingUids = new Set<number>();
  private bits: { floor: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; c: THREE.Color; sz?: number }[] = [];
  private seen = new Map<Enemy, { x: number; y: number; z: number; c: number }>();
  private gun = new THREE.Group(); private flash!: THREE.Object3D; private flashT = 0; private kick = 0;
  // ---- combat fx (src/fps/fx.ts): layered muzzle flash + light pop, brass casings, bullet holes / dust, ichor
  private mflash = new MuzzleFlash(); private flashLight = new THREE.PointLight(0xffb060, 0, 10, 2); /** t272: everybody's spent cases, yours too */ private casings: Casings3d | null = null; /** t276: seabirds */ private birds: Gulls3d | null = null; impacts = new Impacts();
  // AAA feel pass (viewmodelAnim.ts / impactFx.ts): reload motion, kill hitstop + FOV punch, drop / landing, wall sparks, barrel smoke
  /** t214: sword, shield and the knights of the others */ melee!: MeleeKit; private meleeWas = -1;
  cfeel = new CombatFeel(); sparks = new Sparks(); smoke = new MuzzleSmoke();
  private hurtV = 0; private ddirs: { el: HTMLElement; ang: number; t: number }[] = [];
  // ---- weapon feel (src/fps/weaponFeel.ts): sway lag, spring recoil, camera punch, sprint / ADS / raise / drink poses
  private swayX: Spring = { x: 0, v: 0 }; private swayY: Spring = { x: 0, v: 0 };
  private rcZ: Spring = { x: 0, v: 0 }; private rcP: Spring = { x: 0, v: 0 }; private rcY: Spring = { x: 0, v: 0 };
  private punchP: Spring = { x: 0, v: 0 }; private punchY: Spring = { x: 0, v: 0 };
  private lookAcc = { x: 0, y: 0 }; private moveK = 0; private sprintK = 0; private raiseK = 1; private drinkT = 0; private bottle: THREE.Group | null = null;
  /** sprint held (Shift on foot / gamepad L3 toggle) */
  sprint = false; private vmSwaps = 0; private lastHp = -1; private hpOf: Target | null = null; private hpTop = 0; private perkN = -1; private fovNow = 70; private crossSp = 0; private killsSeen = 0; private killMarkT = 0;
  /** t135 Part 2: cosmetic chip / scorch decals on structures hit by shots (FP). */
  private openProps: OpenPropsRig | null = null;
  private fpMarks: { m: THREE.Mesh; t: number }[] = []; private fpBeams = new Set<object>(); private fpShotSeen = -1; private fpPrevShots = new Map<object, { x: number; y: number }>(); private fpMarkCur = -1;
  fpMarkCount() { return this.fpMarks.length; }
  /** Jolt physics summary (death chunks are rigid bodies when it is up). */
  physInfo() { return this.phys ? { ready: this.phys.ready, engine: 'jolt', statics: this.phys.statics, bodies: this.phys.count, ragdolls: this.deathParts?.stats.physical ?? 0, debris: this.deathParts?.stats.physical ?? 0 } : null; }
  /** t206: projectiles, beams, tracers and blasts (src/fps/shots.ts) */
  shotFx!: ShotFx; /** reel (a) Effects: instanced fire / smoke / sparks / arcs / shockwaves */ vfx!: Vfx3D; private ring!: THREE.Mesh;
  private tmpV = new THREE.Vector3(); private tmpV2 = new THREE.Vector3(); private dummy = new THREE.Object3D(); private tmpC = new THREE.Color(); private raf = 0; private last = 0; private alive = true;
  private el: Record<string, HTMLElement> = {}; private mini!: HTMLCanvasElement; private miniImg = new Image(); private miniT = 0;
  /** t203: this frame's weak spot (world) of every ground mob, on one of its limbs */
  private weakAt = new Map<Enemy, THREE.Vector3>(); private bossLimbs = new Map<string, Limb[]>();
  private markLimb(e: Enemy, limbs: Limb[] | undefined, m: THREE.Matrix4, ph: number, step = 0, gait = 1, slope?: [number, number]) {
    if (!limbs?.length) return; const at = this.sacOn(e, limbs); if (at < 0) { this.weakAt.delete(e); return; } let v = this.weakAt.get(e); if (!v) this.weakAt.set(e, v = new THREE.Vector3());
    limbPoint(limbs[at], ph, e.lame, v, step, gait, slope); const arm = this.bossModels.get(e)?.userData.arm as THREE.Vector4 | undefined; if (arm) giantBend(v, arm); v.applyMatrix4(m);
  }
  /** t293: who has lost what, where their limbs are in the world (limbs3d.ts). */
  private limb3 = new Limbs3d(); private down3 = new WeakMap<Enemy, number>();
  /** The knee its sac sits on, as an index of `limbs`: the other one once that leg is gone; -1 = neither is left. */
  private sacOn(e: Enemy, limbs: Limb[]): number { const n = limbs.length, a = e.uid % n, off = (i: number) => { const l = this.sacLimb(e, limbs[i]); return l >= 0 && !!(e.gone & LIMB_BIT[l]); }; return !off(a) ? a : n > 1 && !off((a + 1) % n) ? (a + 1) % n : -1; }
  /** Which of its limbs (arm left, arm right, legs left, legs right) that knee belongs to. */
  private sacLimb(e: Enemy, l: Limb): number { const B = BODY[e.data.id]; if (!B) return -1; if (l.rig) return l.leg === 0 ? 3 : 2; return l.hip && B.limbs[2].length ? limbOfHip(B, l.hip.x, l.hip.z) : l.p.z < 0 ? 2 : 3; }
  private sacZone(e: Enemy): Zone {
    const limbs = this.enemySets.get(e.data.id)?.limbs ?? this.bossLimbs.get(e.data.id), id = e.data.id; if (e.data.roller || e.data.prowler) return e.uid % 2 === (e.gone & (e.uid % 2 ? LEG_R : LEG_L) ? 1 : 0) ? 'core2' : 'core3';
    if (id === RIFT.troop || id === 'bramble' || id === 'boss_weaver' || !limbs?.length) return 'core'; const i = this.sacOn(e, limbs), l = i < 0 ? -1 : this.sacLimb(e, limbs[i]); return l < 0 ? 'core' : (`core${l}` as Zone);
  }
  /** Legs gone on one side: it leans and drags itself; on both: belly to the ground, pulling and wriggling. */
  private crawl(o: THREE.Object3D, e: Enemy, k: number, ph: number, biped: boolean, top: number) {
    const both = e.lame || crawling(e.gone), now = (this.down3.get(e) ?? 0) + Math.min(0.1, this.frameDt) * 5, K = Math.min(1, now), q = K * K * (3 - 2 * K); this.down3.set(e, Math.min(1, now)); const B = BODY[e.data.id], t = this.g.time, side = e.gone & LEG_L ? -1 : 1;
    if (e.lame) { o.position.y -= 0.08 * k; o.rotation.x += 0.1; o.rotation.z += Math.sin(ph * 0.5 + e.uid) * 0.09; return; }
    if (!biped) {
      if (both) { o.position.y -= (B?.drop ?? 0.15) * k * q; o.rotation.z += (0.05 + 0.09 * Math.sin(ph * 0.7 + e.uid)) * q; o.rotation.y += 0.16 * Math.sin(ph * 0.7 + 1.2) * q; o.rotation.x += 0.08 * Math.sin(t * 5 + e.uid) * q; }
      else { o.position.y -= (B?.drop ?? 0.15) * 0.55 * k * q; o.rotation.x += side * (0.2 + 0.07 * Math.sin(ph)) * q; o.rotation.y += side * 0.12 * q; }
    } else if (both && e.data.id === RIFT.troop) { o.rotation.z -= 0.5 * q; o.rotation.x += 0.12 * Math.sin(ph * 0.7) * q; o.position.y -= 0.72 * k * q; // he drags himself along upright: he won't let go of the lance
    } else if (both) { const a = 1.3 * q, c = Math.cos(o.rotation.y), s = Math.sin(o.rotation.y), back = top * 0.62 * k * q; o.rotation.z -= a; o.rotation.x += 0.1 * Math.sin(ph * 0.7) * q; o.rotation.y += 0.14 * Math.sin(ph * 0.7 + 1) * q; o.position.x -= c * back; o.position.z += s * back; o.position.y += 0.02 * k * q; }
    else { o.rotation.x += side * (0.16 + 0.06 * Math.sin(ph)) * q; o.rotation.z -= 0.12 * q; o.position.y += Math.abs(Math.sin(ph)) * 0.05 * k * q; }
  }
  /** The two with bones of their own: the sac on a knee he still has, and his limbs. */
  private boneLimbs(e: Enemy, a: { bone(e: Enemy, n: 'shinL' | 'shinR', out: THREE.Vector3): THREE.Vector3 | null; own(e: Enemy): Own | null }, at: THREE.Vector3) {
    if (crawling(e.gone)) this.weakAt.delete(e); else if (a.bone(e, this.sacZone(e) === 'core3' ? 'shinR' : 'shinL', at)) this.weakAt.set(e, at); const o = a.own(e); if (o) this.limb3.own(e, o); else this.limb3.drop(e);
  }
  /** Where a boss's head and arms are; what the ones built of joints have lost is folded away. */
  private bossLimbs3(e: Enemy, m: THREE.Group, id: string) {
    const B = BODY[id]; if (!B) return; if (B.byLine) { m.updateMatrixWorld(true); const c = m.children[0] ?? m, arm = m.userData.arm as THREE.Vector4 | undefined; this.limb3.put(e, c.matrixWorld, B, 1, arm && ((v) => void giantBend(v, arm))); return; }
    const n = m.userData.nodes as Record<string, THREE.Object3D> | undefined; if (!n?.head) return; const own: Own = { head: null, body: [], limbs: [[], [], [], []] }, k = m.scale.x, at = (o: THREE.Object3D | undefined, r: number, y = 0): Pt => { const v = this.tmpV.set(0, y, 0); (o ?? n.body).localToWorld(v); return [v.x, v.y, v.z, r * k]; };
    for (const i of [0, 1]) { const f = n['fore' + i]; if (!f) continue; const s = armSide(f), off = !!(e.gone & LIMB_BIT[s]); f.scale.setScalar(off ? 1e-3 : 1); }
    m.updateMatrixWorld(true); const weave = id === 'boss_weaver'; own.head = at(n.head, weave ? 0.3 : 0.62, weave ? 0.25 : 0.1); own.body = weave ? [at(n.body, 0.32), at(n.head, 0.2, -0.1)] : [];
    for (const i of [0, 1]) { const f = n['fore' + i]; if (f) own.limbs[armSide(f)] = [at(n['arm' + i], 0.14), at(f, 0.13), at(n['hand' + i], 0.17)]; } this.limb3.own(e, own);
  }
  /** Something came off `e`: it flies, and it bleeds. */
  private limbOff(e: Enemy, bits: number) {
    const c = this.camera.position, x = e.x * S, z = e.y * S; if ((x - c.x) ** 2 + (z - c.z) ** 2 > 90 * 90) return; const gh = standH(this.g.map, e.x, e.y), col = ICHOR[e.data.id] ?? 0x8a1414, h = this.limb3.matrix(e), at = this.tmpV2;
    for (let i = 0; i < 4; i++) {
      if (!(bits & LIMB_BIT[i])) continue; const arm = i < 2; if (!this.limb3.spot(e, LIMB_ZONE[i], at)) at.set(x, gh + 0.5, z); const px = at.x, py = at.y, pz = at.z; this.bleed(px, py, pz, col, 1, e.data.boss ? 2 : 1); this.g.noise('h_limb', e.x, e.y, { k: e.data.boss ? 0.8 : 0.45, rate: e.data.boss ? 0.75 : pitchOf(e.data), lift: 0.6 });
      const dx = px - x, dz = pz - z, L = Math.hypot(dx, dz) || 1, toss = (g: THREE.BufferGeometry | null, mat: THREE.Material, m: THREE.Matrix4, k = 1) => { if (g) this.deathParts.toss(g, mat, m, dx / L, dz / L, gh, k, e.data.boss ? 1.5 : 1); };
      const own = e.data.roller ? this.armas.piece(e, i) : e.data.prowler ? this.chupas.piece(e, i) : null, set = this.enemySets.get(e.data.id), boss = this.bossModels.get(e);
      if (own) toss(own.geo, own.mat, own.at); else if (!h) continue; else if (set && !e.data.boss) { for (const im of set.parts) toss(pieceOf(im.geometry, PART_LIMB + i), im.material as THREE.Material, h.m, arm || set.biped ? 1 : e.data.heavy || e.data.id === 'hunter' ? 2 : 3); }
      else if (boss) { const src = boss.userData.src as THREE.BufferGeometry | undefined; if (src) { const mat = (boss.userData.trooper as { eye: THREE.Material }).eye; toss(pieceOf(src, PART_LIMB + i), mat, h.m); } else boss.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh && q.geometry.userData.parts) toss(pieceOf(q.geometry, PART_LIMB + i), Array.isArray(q.material) ? q.material[0] : q.material, q.matrixWorld); }); }
    }
  }
  /** What it leaves on the ground behind it while it still moves. */
  private bled = new WeakMap<Enemy, { x: number; z: number }>();
  private trail(e: Enemy, dt: number) {
    const x = e.x * S, z = e.y * S, c = this.camera.position; if ((x - c.x) ** 2 + (z - c.z) ** 2 > 40 * 40) return; const col = ICHOR[e.data.id] ?? 0x8a1414, w = this.bled.get(e); if (!w) { this.bled.set(e, { x, z }); return; }
    if ((x - w.x) ** 2 + (z - w.z) ** 2 > 0.5) { w.x = x; w.z = z; if (!this.g.isWaterAt(e.x, e.y)) this.vfx.mark('splash', x, standH(this.g.map, e.x, e.y), z, 0.16, crawling(e.gone) ? 0.42 : 0.24, 7, 0.55, col); }
    if (Math.random() < dt * 2.5) { const at = this.limb3.spot(e, LIMB_ZONE[LIMB_BIT.findIndex((b) => e.gone & b)] ?? 'body', this.tmpV2); if (at) this.burst(at.x, at.y, at.z, col, 1, 0.5); }
  }
  /** A gush of what it has for blood. */
  private bleed(x: number, y: number, z: number, col: number, up: number, k = 1) {
    const c = this.tmpC.setHex(col).clone(), R = Math.random; for (const f of [0.5, 0.28, 0.14]) this.burst(x, y, z, this.tmpC.copy(c).multiplyScalar(f).getHex(), Math.round(6 * k), (0.06 + f * 0.16) * k); // wet bits, most of them dark and small
    for (let i = 0, N = this.vfx.many(34 * k); i < N; i++) { const a = R() * 6.283, v = (0.5 + R() * 2.6) * k, h = (0.6 + R() * 2.8) * up, d = 0.25 + R() * 0.4; this.vfx.emit('drop', { x, y, z, vx: Math.cos(a) * v, vy: h, vz: Math.sin(a) * v, life: 0.45 + R() * 0.6, s0: 0.014 + R() * R() * 0.05 * k, s1: 0.012, grav: 10, r: c.r * d, g: c.g * d, b: c.b * d, a: 0.95 }); }
    const X = x / S, Y = z / S; if (!this.g.isWaterAt(X, Y)) this.vfx.mark('splash', x, standH(this.g.map, X, Y), z, 0.25 * k, 0.75 * k, 9, 0.7, col);
  }
  /** A head goes: bits of it, a cloud, and a fountain from the neck. */
  private headBurst(d: DeathEvent, x: number, z: number) {
    let e: Enemy | null = null; for (const q of this.limb3.all()) if (q.uid === d.uid) { e = q; break; } const gh = standH(this.g.map, d.x, d.y), col = ICHOR[d.id] ?? 0x8a1414, data = ENEMIES[d.id], big = d.boss ? 2 : data.heavy ? 1.3 : 1, at = this.tmpV2; if (!e || !this.limb3.spot(e, 'head', at)) at.set(x + Math.cos(d.ang) * 0.5, gh + 0.8, z + Math.sin(d.ang) * 0.5);
    const px = at.x, py = at.y, pz = at.z; this.weakStats.heads++; this.bleed(px, py, pz, col, 1.5, 1.6 * big); const mist = this.tmpC.setHex(col).clone(); for (let i = 0, N = this.vfx.many(7); i < N; i++) { const a = Math.random() * 6.283; this.vfx.emit('smoke', { x: px, y: py, z: pz, vx: Math.cos(a) * 1.3 + d.dx, vy: 0.9, vz: Math.sin(a) * 1.3 + d.dy, life: 0.35 + Math.random() * 0.3, s0: 0.15 * big, s1: 0.65 * big, a: 0.5, drag: 3, r: mist.r * 0.6, g: mist.g * 0.6, b: mist.b * 0.6 }); }
    this.g.noise('h_head', d.x, d.y, { k: d.boss ? 1 : 0.7, rate: d.boss ? 0.75 : 1, lift: py - gh }); const h = e && this.limb3.matrix(e), set = this.enemySets.get(d.id); if (h && set) for (const im of set.parts) { const g = pieceOf(im.geometry, PART_HEAD); if (g) this.deathParts.toss(g, im.material as THREE.Material, h.m, d.dx, d.dy, gh, 4, 1.8, 3); }
  }
  /** aim tolerance around the weak spot (m): grows with the mob and a little with distance; wider on touch */
  /** t235: a pink halo turning over whatever a Charmcap turned, so you can tell a friendly boss from the real thing. */
  private halos: THREE.Mesh[] = []; private haloGeo: THREE.TorusGeometry | null = null; private haloMat: THREE.MeshBasicMaterial | null = null;
  private charmRings(g: Game) {
    let n = 0; const t = performance.now() / 600;
    for (const e of g.allies) {
      const p = e.alive ? this.seen.get(e) : null; if (!p || n >= 40) continue;
      let h = this.halos[n];
      if (!h) { this.haloGeo ??= new THREE.TorusGeometry(1, 0.07, 5, 20); this.haloMat ??= new THREE.MeshBasicMaterial({ color: 0xff5ad8, transparent: true, opacity: 0.85, depthWrite: false }); h = new THREE.Mesh(this.haloGeo, this.haloMat); this.halos.push(h); this.scene.add(h); }
      const r = enemyR(e), k = Math.min(2.2, Math.max(0.35, r * 0.6)), top = e.data.air || e.data.family === 'bloon' ? r + 0.5 : Math.max(0.9, r * (e.data.boss ? 2 : 1.5));
      h.visible = true; h.position.set(p.x, p.y + top + Math.sin(t * 2 + e.uid) * 0.08, p.z); h.scale.setScalar(k); h.rotation.set(Math.PI / 2 + Math.sin(t + e.uid) * 0.25, Math.cos(t + e.uid) * 0.25, 0); n++;
    }
    for (; n < this.halos.length; n++) this.halos[n].visible = false;
  }
  private weakR(e: Enemy, dist: number) { return (Math.max(0.15, e.data.radius * SZ * (e.data.boss ? 0.24 : 0.2)) * (e.ov.brute ? SURV.bruteScale : 1) + dist * 0.006) * (this.touch ? 1.45 : 1); }
  /** t177 weakspots: glowing limb markers (one instanced sac per ground mob) + feedback state. */
  private weakCore!: THREE.InstancedMesh; private weakLegs!: THREE.InstancedMesh; private weakSeen = new WeakMap<Enemy, { seq: number; broken: boolean }>();
  private wsCall: HTMLElement | null = null; private wsCallT = 0;
  readonly weakStats = { crits: 0, heads: 0, legHits: 0, armHits: 0, breaks: 0, arms: 0, zone: '' as string };
  /** t177: weakspot zone under the crosshair this frame. */
  aimZone: Zone | undefined;
  private ray = new THREE.Raycaster(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3(); private v3s = new THREE.Vector3();

  /** t237: what you are now (the world stays; this can change) */
  private become(obj: Target) { this.obj = obj; this.isTower = obj instanceof Tower; this.isBug = obj instanceof Enemy; this.isFly = obj instanceof Enemy && !!ovMonster(obj.data.id).fly; this.third = obj instanceof Tower || obj instanceof Enemy; } // t241: every monster, the small bugs too
  constructor(public host: PossessHost, obj: Target, opts: PossessOpts = {}) {
    leafClear.value = 0; this.g = host.g; this.obj = obj; this.become(obj); this.ovr = !!opts.overrun; S = this.g.map.mpp ?? 0.05;
    this.g.footRule = (u, x0, y0, x1, y1) => u === this.obj && !this.spec && this.footBlocked(x0, y0, x1, y1);
    this.root = document.createElement('div'); this.root.id = 'possess-root'; document.body.appendChild(this.root);
    document.body.classList.add('possess-on'); document.body.classList.toggle('ps-touch-on', this.touch);
    if (this.touch) { // t132: first person plays in landscape — go fullscreen and lock it there where the browser allows (Android); else a turn-your-phone card
      const el = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
      const lock = () => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
      try { if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).then(lock, () => {}); else lock(); } catch { /* not in a gesture / unsupported */ }
      const rot = document.createElement('div'); rot.className = 'ps-rotate'; rot.innerHTML = '<div><span>📱</span><b>Turn your phone sideways</b><small>First person plays in landscape · Gira tu teléfono</small><button class="btn" type="button">🐞 Report a problem · Reportar</button>'+(this.ovr ? '<button class="btn ps-rotout" type="button">✕ Exit to main menu · Salir</button>' : '')+'</div>'; rot.querySelector<HTMLElement>('.ps-rotout')?.addEventListener('click', () => this.root.querySelector<HTMLElement>('#ps-leave')?.click());
      rot.querySelector('button')!.onclick = (e) => { e.stopPropagation(); void import('../ui/BugReport').then((m) => m.openBugReport()); }; // t199: the card covers the 🐞 button
      this.root.appendChild(rot);
    }
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.touch && !this.postOn /* (then only the finished picture lands here, and its edges were smoothed before) */, powerPreference: 'high-performance', preserveDrawingBuffer: navigator.webdriver === true }); // t297: keeping the finished picture costs a full-screen copy every frame, and phones most of all. Only the browser tests read it back; a bug report's picture draws the view once more (`redraw`)
    (this.renderer.domElement as HTMLCanvasElement & { redraw?: () => void }).redraw = () => { if (this.alive && this.drawn && !this.ctxLost) this.drawView(0); };
    // GMMG-49: in production don't ask the driver for every program's info log on its first use (it waits for the compile and froze
    // frames for seconds when the day/night change brought new programs). Kept in dev, or with ?shaderlog.
    this.renderer.debug.checkShaderErrors = import.meta.env.DEV || new URLSearchParams(location.search).has('shaderlog');
    this.softSh = new SoftShaders(this.renderer, this.scene); this.perf = new Perf(this.renderer); gfxChunks(this.gfx.on);
    this.pr = this.prMax = Math.min(devicePixelRatio, this.gfx.preset === 'ultra' ? 2 : this.touch ? 1.25 : 1.75);
    if (this.gfx.on.dynres && !new URLSearchParams(location.search).get('fpq')) { let k = 1; try { k = +(localStorage.getItem(this.scaleKey) ?? 1); } catch { /* private browsing */ } if (k > 0.2 && k < 1) this.pr = Math.max(0.6, this.prMax * k); } this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.domElement.className = 'p3d';
    // t51 lighting: filmic ACES tone mapping everywhere; quality tiers — high (desktop): HDRI env + 2k sun shadows
    // + light bloom; medium (touch): HDRI env, no shadows/bloom; low (?fpq=low or slow frames): no env/bloom/shadows.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.15;
    this.vm.quality = this.gfx.tier; this.pinQ = this.gfx.pinned; // t248: a preset chosen by hand (or ?fpq=) is never lowered by the game
    // t139 debris physics (Jolt): desktop medium/high (the world colliders are ~650k triangles: too much memory for phones). ?phys=0: off
    if (this.vm.quality !== 'low' && !this.touch && new URLSearchParams(location.search).get('phys') !== '0') this.phys = new FpPhysics();
    { const low = this.vm.quality === 'low', on = this.gfx.on; setMatQuality(low ? 0 : on.normals ? 2 : 1); setAntiTileQuality(on.relief ? 2 : low ? 0 : 1); setSolidLite(low || this.touch); }
    this.msReady = startMapSynth(this.gfx.tex, this.gfx.on.parallax && this.vm.quality !== 'low'); this.msMine = msTurn();   // the ground's own textures (mapsynth.ts)
    this.root.appendChild(this.renderer.domElement);
    // t108: a shader that fails to link on the player's GPU (e.g. more samplers than MAX_TEXTURE_IMAGE_UNITS) used to make the
    // Isla de Cabras fine ground silently vanish ("no floor"). Count failures; the fine-ground material falls back to plain Lambert.
    this.renderer.debug.onShaderError = (gl, prog) => { this.vm.shaderErrors = (this.vm.shaderErrors ?? 0) + 1; console.warn('[possess] shader link failed:', (gl.getProgramInfoLog(prog) ?? '').slice(0, 240)); };
    // t48: GPU reset under heavy load -> keep the loop alive, skip rendering until three.js restores the context
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (!this.alive) return; if (parked === this) { this.free(); return; } this.ctxLost = true; this.lostAt = performance.now(); console.warn('[possess] WebGL context lost'); });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { if (this.alive) this.rebuild(); }); // t233: what was drawn into textures (sky light, shadows) is gone, so start afresh
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.03, this.isCabras ? 2800 : this.real ? 1100 : 420); // t99: El Morro is ~1.4 km across the bay from Isla de Cabras
    this.hands3 = new HandsScene(this.scene, this.camera); this.camera.rotation.order = 'YXZ'; // t101b: yaw-then-pitch keeps the horizon level (was swallowed by the comment above -> tilted horizon)
    this.buildWorld();
    // AAA look (src/fps/grade.ts): film grade + aerial perspective (high/medium), lens pass (high). ?grade=0 off
    this.fpLook = new Look(this.renderer, this.night ? 'night' : this.isWar ? 'war' : this.g.light, this.post ? 'high' : this.vm.quality === 'low' ? 'low' : 'medium', this.sunDir, { haze: this.real ? 0.3 : 0, root: this.root, grade: this.gfx.on.grade, lens: this.gfx.on.lens });
    this.stageEls = new Set(this.root.children); this.kitMelee(); this.buildPost(); this.buildGun(); this.buildPools(); this.kitHud();
    if (this.g.overrun?.rounds) {
      this.rescue = new RescueVisual();
      this.scene.add(this.rescue.root);
      this.stations = this.g.overrun.rounds.racks.map(r => station(r, () => this.alive));
      for (const s of this.stations) {
        s.root.position.set(s.rack.x*S,0,s.rack.y*S);
        this.scene.add(s.root);
      }
    }
    this.kitFace();
  }
  // ------------------------------------------------------------------ t237: one world, many bodies
  // Turning into a bug, coming back to life, changing character or opening the tactical map used to throw the whole 3D world away and build
  // it again (seconds of freeze on a phone). Now leaving `parks` the finished world and the next body `wakes` it.
  private stageEls = new Set<Element>(); private bound = false; private freeT = 0;
  private land: { fine?: (x: number, y: number) => number | null; roof?: Parameters<typeof setRoof>[1]; lofts?: Parameters<typeof setLofts>[1] } = {};
  private kitMelee() {
    this.melee = new MeleeKit({ g: this.g, scene: this.scene, camera: this.camera, root: this.root, touch: this.touch, S, low: this.touch || this.vm.quality === 'low', obj: () => (this.spec ? null : this.obj),
      punch: (p, y) => { const k = 0.4 + 0.6 * this.g.shakeScale; this.punchP.v += p * k; this.punchY.v += y * k; }, stop: (big) => { this.punchP.v += this.cfeel.onKill(big, this.g.shakeScale) * 0.5; },
      hit: (e, kill) => { this.hits++; this.hitT = 0.15; this.perkKit?.onHit(e); if (kill) { this.kills++; this.g.fpAudio?.shot('kill'); this.perkKit?.onKill(); } else { this.killE = e; this.killT = 0.9; } },
      splat: (e) => this.hitSplat(e), sparks: () => this.sparks, dust: (p, r) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; this.impacts.puff(new THREE.Vector3(p.x + Math.cos(a) * r * 0.45, p.y + 0.1, p.z + Math.sin(a) * r * 0.45), 0xb9a37e, 0.7 + Math.random() * 0.5, 0.6 + Math.random() * 0.4); } }, reload: () => { this.raiseK = 1; void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); } }); // t214
  }
  private kitHud() {
    this.buildHud(); this.bindInput();
    if (this.ovr && this.obj instanceof Unit && this.g.overrun) this.perkKit = new FpPerkKit({ root: this.root, touchLayer: this.touch ? this.root.querySelector<HTMLElement>('#ps-touch') : null, touch: this.touch, ov: this.g.overrun as unknown as Overrun, g: this.g,
      weaponKey: () => { const o = this.obj; if (!(o instanceof Unit) || o.data.vehicle || this.spec || this.melee.on || this.launcherUp) return ''; return this.kit ? 'bw:' + this.kit.weapon : o.data.id; },
      project: (e) => { const v = new THREE.Vector3(e.x * S, this.ey(e) + 0.4, e.y * S).project(this.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; } });
    if (this.perkKit) { const a = this.perkKit.audio; fanfare.play = () => a.play('rankup'); }
    if (this.perkKit && !this.spec) this.streak = new StreakHud({ root: this.root, touchLayer: this.touch ? this.root.querySelector<HTMLElement>('#ps-touch') : null, ov: this.g.overrun as unknown as Overrun, g: this.g, audio: this.perkKit.audio, aim: () => this.aimGround() });
    if (this.touch) applyControls(this.root); // t228: after every kit has added its buttons
    { // t218: tower defense gets the same build bar and tower panel, fed by its own shop and credits
      const td = !this.ovr && !this.isBug ? new TdBuild(this.g, () => this.obj, S) : null, h = (x: number, y: number) => standH(this.g.map, x, y);
      const ov = td ?? (this.ovr && this.obj instanceof Unit ? this.g.overrun as unknown as BuildOv & TowerMenuOv | null : null);
      if (ov) {
        this.build = new FpBuild({ scene: this.scene, g: this.g, S, root: this.root, h, model: (id) => this.protoModel(id), touch: this.touch }, ov);
        this.towerMenu = new TowerMenu({ g: this.g, S, root: this.root, h }, ov);
        if (td && this.obj instanceof Tower) this.towerMenu.self = this.obj;
      }
    }
  }
  private kitFace() {
    const obj = this.obj;
    // face the nearest enemy (or the HQ's lanes) on entry
    const near = (this.isBug ? this.g.units : this.g.enemies).filter((e) => e.alive).sort((a, b) => (a.x - obj.x) ** 2 + (a.y - obj.y) ** 2 - ((b.x - obj.x) ** 2 + (b.y - obj.y) ** 2))[0];
    const look = near ?? this.stations[0]?.rack ?? { x: this.g.map.width / 2, y: this.g.map.height / 2 };
    this.yaw = Math.atan2(-(look.x - obj.x), -(look.y - obj.y));
    this.ctl.aim = Math.atan2(look.y - obj.y, look.x - obj.x); if (this.isTower) { this.pitch = -0.2; this.specD = 1.6; } // t216: the camera pulls back from it
    if (this.ovr && obj instanceof Unit && this.ov2?.me?.role === 'down') { this.vehId = obj.data.id; this.startSpec(obj); } // t197: opened while you're on the ground
    else { this.ctl.load = true; this.g.possessCtl(obj, this.ctl); }
    this.g.speed = 1;
    this.resize(); addEventListener('resize', this.resize);
    logEvent(`possess: ${this.isTower ? 'tower ' : this.isBug ? 'monster ' : 'unit '}${obj.data.id}`);
    this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }
  /** The ground as first person knows it (fine walls, roofs, tower floors): on while you are in, off on the 2D map. */
  private ground(on: boolean) { const id = this.g.map.id, L = this.land; setFineHeights(on && L.fine ? id : null, L.fine); setRoof(on && L.roof ? id : null, L.roof); setLofts(on && L.lofts ? id : null, L.lofts); setDents(on ? id : null, this.dent); setBores(on ? id : null, S, () => this.g.tunnels.list, this.g.tunnels.bodies); }
  /** How far the craters lower the ground here (m). */
  private dent = (x: number, y: number) => { const L = this.g.craters.list; return L.length ? dentAt(L, x, y, S) : 0; }; private holes3: import('./craters3d').Craters3d | null = null; private holesV = 0; /** t288 */ private bores3: import('./tunnels3d').Tunnels3d | null = null; private dugAt: ((L: readonly import('../data/tunnels').Tunnel[], x: number, y: number, S: number) => boolean) | null = null;
  /** Puts the gun away, its buffers too (a shared model just uploads again). */
  private emptyHands() { for (const ch of [...this.gun.children]) { this.gun.remove(ch); ch.traverse((o) => { (o as THREE.Mesh).geometry?.dispose(); }); } }
  /** Can the world wait for the next body? */
  private get keeps() { return this.worldReady && !this.fortFailed && !this.ctxLost && !this.g.overrun?.rounds && this.g.state === 'playing' && !/[?&]park=0/.test(location.search); }
  /** Step into the parked world as somebody else. */
  wake(host: PossessHost, obj: Target) {
    clearTimeout(this.freeT); parked = null; this.host = host; document.body.appendChild(this.root); document.body.classList.add('possess-on'); document.body.classList.toggle('ps-touch-on', this.touch);
    for (const el of [...this.root.children]) if (!this.stageEls.has(el) && !el.classList.contains('p3d-look')) el.remove();
    this.become(obj); leafClear.value = 0; this.ground(true); this.g.footRule = (u, x0, y0, x1, y1) => u === this.obj && !this.spec && this.footBlocked(x0, y0, x1, y1);
    // nothing of the last body stays on this one
    this.spec = false; this.root.classList.remove('spec'); this.keys.clear(); this.firing = this.padFire = this.sprint = this.sentFire = this.ads = false; this.adsK = 0; this.joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }; this.lookId = this.fireId = -1; this.padMove = { x: 0, y: 0 };
    this.ctl = { aim: 0, fire: false, target: null, mx: 0, my: 0 }; this.pitch = -0.12; this.abN = this.ab2N = this.ab3N = this.sentAb = this.faceN = 0; this.faceT = 0; this.bugEye = 0.9; this.body = { h: 2.5, len: 3 }; this.bodyOf = null; this.hideMe = false; this.specD = 4.2; this.lostT = 0;
    this.vehId = ''; this.lastHp = this.lastShot = this.perkN = this.stepN = this.deathCur = -1; this.hurtV = 0; this.moveK = this.sprintK = 0; this.raiseK = 1; this.myRig = null; this.wall = null; this.killE = null; this.meleeWas = -1;
    this.tags = null; this.specBar = null; this.wsCall = null; this.ddirs = []; this.hudHpSig = ''; this.el = {}; this.cfeel = new CombatFeel();
    this.camera.fov = this.fovNow = 70; this.emptyHands(); this.gun.visible = true; this.gun.scale.setScalar(1); this.vm.kind = 'box'; this.flash.visible = false;
    this.flashT = this.kick = this.hitT = this.killMarkT = this.flashLight.intensity = 0; this.killsSeen = this.kills; this.ownEnd = null; this.g.fxTap = []; this.vfx?.clear(); this.shotFx?.clear(); // t296: nor its last shot, or what was in the air when it left
    if (this.flashLight.parent !== this.camera) { this.flashLight.position.set(0.15, -0.05, -0.9); this.camera.add(this.flashLight); }
    this.curtainDone = false; this.curtainT0 = this.last0 = performance.now(); this.fpsAcc = this.fpsN = this.slow = 0;
    this.kitMelee(); void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); this.kitHud();
    if (this.lamps) { this.root.querySelector('#ps-lamp')?.classList.toggle('off', !Lamps.on); this.root.querySelector('#ps-tlamp')?.classList.toggle('on', Lamps.on); }
    this.kitFace(); void import('./fpai').then((m) => { if (cur === this) m.startFpAi(this.g); }).catch((e) => console.warn('fp ai', e));
    if (this.touch) try { const el = document.documentElement; if (!document.fullscreenElement && el.requestFullscreen) el.requestFullscreen({ navigationUI: 'hide' }).catch(() => {}); } catch { /* not in a gesture */ }
  }
  /** Let go of a parked world (the match is over, the phone took the graphics back, or nobody came back for a while). */
  free() {
    if (!this.alive) return; clearTimeout(this.freeT); this.alive = false; if (parked === this) parked = null; this.ground(false); this.glow?.dispose(); this.glow = null; this.baseLamps?.dispose(); this.baseLamps = null; this.veil3d?.dispose(); this.veil3d = null; this.fog3?.dispose(); this.fog3 = null; this.air?.dispose(); this.air = null; this.calls3d?.dispose(); this.falls3d?.dispose(); this.falls3d = null; this.downs3d?.dispose(); this.downs3d = null; this.bugs3d?.dispose(); this.bugs3d = null; this.m2mBugs?.dispose(); this.m2mBugs = null; this.m2mRest?.dispose(); this.m2mRest = null; this.vines3d?.dispose(); this.vines3d = null; this.prints3?.dispose(); this.prints3 = null; this.casings?.dispose(); this.casings = null; this.birds?.dispose(); this.birds = null; this.rift3d?.dispose(); this.rift3d = null; this.nests3d?.dispose(); this.nests3d = null; this.shells3d?.dispose(); this.shells3d = null; this.mender3d?.dispose(); this.mender3d = null; this.dig3?.dispose(); this.dig3 = null; this.calls3d = null; this.danger?.dispose(); this.danger = null; this.towersFar?.dispose(); this.towersFar = null;
    try { this.release(); } catch (e) { console.error('[possess] clean-up', e); } // whatever happens, the way back to the map stays open
    releaseGpu(); this.root.remove();
  }

  // ------------------------------------------------------------------ world (built once from the live map)
  private buildWorld() {
    const { scene, g } = this, W = g.map.width * S, D = g.map.height * S;
    // warm late-afternoon light (t42, after the user's FPS reference): soft sky fill + low golden sun, shadows on desktop
    const war = this.isWar; // t50: Tropical = warzone (smoky, dimmer, orange sun through haze)
    const hemi = war ? new THREE.HemisphereLight(0xd8cfc0, 0x3a342c, 1.05) : new THREE.HemisphereLight(0xe9eef4, 0x5d6440, 1.0); hemi.layers.enableAll(); scene.add(hemi);
    const sun = new THREE.DirectionalLight(war ? 0xffb878 : 0xfff0dc, war ? 2.2 : 3.0);
    const lk = this.lowSun; if (lk) { this.sunDir.set(...lk.dir).normalize(); sun.color.setHex(lk.sun); sun.intensity = lk.power; hemi.color.setHex(lk.hemi); hemi.groundColor.setHex(lk.ground); hemi.intensity = lk.fill; }
    sun.position.copy(this.sunDir).multiplyScalar(80); scene.add(sun, sun.target); this.sun = sun; sun.layers.enableAll();
    if (this.gfx.on.shadows) {
      const size = this.gfx.preset === 'ultra' ? 4096 : 2048;
      // t51: 2k map over a tighter box that follows the possessed view (see placeSun) -> ~2.7 cm texels near you
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      sun.castShadow = true; sun.shadow.mapSize.set(size, size); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2;
      Object.assign(sun.shadow.camera, { left: -SH_R, right: SH_R, top: SH_R, bottom: -SH_R, near: 1, far: 200 });
      this.farSh = new FarShadow(scene, sun); // t200: long shadows of the fort, houses and palms
    }
    if (!this.gfx.on.env && this.vm.quality !== 'low') hemi.intensity *= 1.4; // no sky light: the plain fill takes over
    if (this.gfx.on.env) {
      new RGBELoader().load(assetUrl('assets/tex/sky_env.hdr'), (hdr) => {
        if (!this.alive) { hdr.dispose(); return; }
        tintEnv(hdr, lk); const pm = new THREE.PMREMGenerator(this.renderer), rt = pm.fromEquirectangular(hdr); hdr.dispose(); pm.dispose();
        scene.environment = rt.texture; scene.environmentIntensity = war ? 0.45 : lk?.env ?? 0.6; this.envRT = rt; this.night?.envLoaded();
      }, undefined, (e) => console.warn('hdri', e));
    }
    THIN.value = this.gfx.on.thin ? 1 : 0; // t260
    { // t251: how much of the last shower is still standing. Before the ground's shaders are built
      PUD.on = this.gfx.on.puddles && this.vm.quality !== 'low' && !war; PUD.ssr = PUD.on && this.gfx.on.ssr && this.gfx.on.ao && this.vm.quality === 'high'; PUD.rain.value = { morning: 1, day: 0.3, dusk: 0.6, sunset: 0.55, night: 0.8 }[g.light];
      PUD.sky.value = null; PUD.cover.value = 0; PUD.crop.value = SKY_PHOTO.crop; PUD.tint.value.setHex(lk?.photo ?? 0xffffff); PUD.hor.value.setHex(lk?.hor ?? SKY_PHOTO.horizon); PUD.zen.value.setHex(lk?.zen ?? 0x5f97cf);
      if (g.light === 'night') { PUD.hor.value.setHex(0x26344f); PUD.zen.value.setHex(0x0c1426); }
    }
    const T = g.map.terrain, flora: FloraItem[] = [];
    if (T) { this.buildTerrain(W, D, flora); } else {
    // floor: the map image itself (lanes, paths and decor are painted into it)
    const tex = new THREE.TextureLoader().load(assetUrl(g.map.image)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2), detailGround(new THREE.MeshLambertMaterial({ map: tex }), { stone: g.map.id === 'morro' || g.map.id === 'fortress' ? 1 : 0.5 }));
    floor.name = 'floor'; floor.userData.detail = true; scene.add(floor); this.solid(floor);
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), detailGround(lam(0x5f8f3a))); skirt.position.set(W / 2, -0.05, D / 2); scene.add(skirt);
    // boundary walls + a tree ring outside the map
    const wallM = lam(0x6b5a44);
    const stoneWall = g.map.id === 'morro' || g.map.id === 'fortress'; // t46: masonry walls, tiled at ~2.4 m per cobble tile
    const wallFor = (len: number) => { if (!stoneWall) return wallM; const c = groundTex('cobble').clone(); c.repeat.set(len / 2.4, 0.46); c.needsUpdate = true; return antiTile(new THREE.MeshLambertMaterial({ map: c, color: 0xd8cbb4 }), 'NT_STONES'); };
    for (const [x, z, w, d] of [[W / 2, -0.4, W + 1.6, 0.8], [W / 2, D + 0.4, W + 1.6, 0.8], [-0.4, D / 2, 0.8, D], [W + 0.4, D / 2, 0.8, D]]) scene.add(at(new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wallFor(Math.max(w, d))), x, 0.55, z));
    // t50: a ring of real 3D trees outside the walls (Kenney Nature Kit), mixed per map theme
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const RING: Record<string, FloraKind[]> = { garden: ['oak', 'tree', 'pine', 'oak', 'tree_detailed'], jungle: ['palm', 'palm_bend', 'tree_detailed', 'palm_tall'], fortress: ['pine', 'pine_round', 'pine', 'tree'], morro: ['palm', 'palm_bend', 'palm_tall'] };
    const kinds = RING[g.map.id] ?? RING.garden;
    for (let i = 0; i < 110; i++) {
      const a = (i / 110) * Math.PI * 2, rr = 1.04 + rnd() * 0.32, k = kinds[Math.floor(rnd() * kinds.length)];
      flora.push({ k, x: W / 2 + Math.cos(a) * W * 0.6 * rr, y: 0, z: D / 2 + Math.sin(a) * D * 0.66 * rr, h: (k.startsWith('pine') ? 12 : k.startsWith('palm') ? 10 : 9) * (0.8 + rnd() * 0.5), rot: rnd() * 6.28, burnt: g.map.id === 'fortress' && rnd() < 0.3 });
    }
    }
    this.buildSky(W, D);
    CITY_LIGHTS.value = g.light === 'night' ? 1 : lk?.city ?? 0;
    if (g.light === 'night') { // t215: the player's choice (Hive Rounds on El Morro by default); only those keep the thick fog
      const morroN = g.map.id === 'morro', B = this.isCabras ? BAY_LIGHT : null;
      this.night = new Night({ scene, renderer: this.renderer, sun: this.sun, sky: this.sky, sunDir: this.sunDir, h: (x, y) => standH(g.map, x, y), S, low: this.touch || this.vm.quality === 'low', clear: !(morroN && g.overrun?.hiveRounds),
        lighthouse: morroN ? [FARO.at[0] * S, null, FARO.at[1] * S] : B, far: !!B, clouds: this.clouds, ocean: this.ocean, spray: this.spray });
    }
    { const q = this.vm.quality; this.lamps = new Lamps(scene, this.camera, q === 'low' ? 0 : q === 'high' && !this.touch ? 2 : 1, this.undead); } // t216
    const fl = scene.getObjectByName('floor'); if (fl) fl.receiveShadow = true;
    // t80: El Morro's real walls (fine lidar fort mesh, garitas, lighthouse, plaza) — everything seated on it waits for it
    const morro = g.map.id === 'morro' && !!T;
    const cabras = this.isCabras;
    const fortP: Promise<unknown> = morro ? loadFort().then((f) => this.addFort(f)).catch((e) => { console.warn('fort3d', e); this.fortFailed = true; })
      : cabras ? loadCabras().then((f) => this.addCabras(f)).catch((e) => { console.warn('cabras3d', e); this.fortFailed = true; }) : Promise.resolve();
    if (this.gfx.on.glow && !this.isWar) { // t271: lamps that come on when it gets dark, whenever the match began
      const gl = this.glow = new NightGlow((x, z) => standH(g.map, x / S, z / S), this.post, this.undead ? 0.7 : 1); scene.add(gl.group);
      const at = g.map.id === 'morro' ? [FARO.at[0] * S, null, FARO.at[1] * S] as [number, null, number] : this.isCabras ? BAY_LIGHT : null;
      if (!this.night && at) void fortP.then(() => { if (!this.alive) return; const b = lighthouseBeam({ h: (x, y) => standH(g.map, x, y), S, lighthouse: at, far: this.isCabras }); this.faroBeam = b; this.setFaro(); gl.also(b, (dt) => { b.rotation.y += dt * NIGHT.beam.speed; }); });
      for (const b of g.map.blocks ?? []) if (b.kind === 'pavilion' || b.kind === 'hall') { // a lamp under each shelter's roof, two in the hall
        const r = b.rect, cx = (r[0][0] + r[2][0]) / 2, cy = (r[0][1] + r[2][1]) / 2, l = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]) > Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]), dx = (l ? r[1][0] - r[0][0] : r[2][0] - r[1][0]) * 0.25, dy = (l ? r[1][1] - r[0][1] : r[2][1] - r[1][1]) * 0.25, st = g.blocks.of('osm', b.id);
        void fortP.then(() => { if (!this.alive) return; for (const k of b.kind === 'hall' ? [-1, 1] : [0]) { const x = cx + dx * k, y = cy + dy * k; gl.add({ p: new THREE.Vector3(x * S, standH(g.map, x, y) + b.h - 0.35, y * S), body: 'hang', cone: true, power: 1.2, alive: () => !st?.down }); } });
      }
    }
    if (!this.undead) void fortP.finally(() => { // t215: lamps round the base (GMMG-48: always built, shown once it gets dark)
      if (!this.alive) return; const o = (buildingHalf({ isHQ: true }, !!g.overrun) + 0.9) / S, p = (buildingHalf({ isHQ: false }, !!g.overrun) + 0.7) / S;
      const at: [number, number][] = [[g.hq.x + o, g.hq.y + o], [g.hq.x - o, g.hq.y - o], [g.hq.x - o, g.hq.y + o], [g.hq.x + o, g.hq.y - o], ...g.pads.map((q): [number, number] => [q.x - p, q.y - p])];
      if (this.glow) this.glow.add(...at.map(([x, y], i): GlowLamp => ({ p: new THREE.Vector3(x * S, standH(g.map, x, y) + GLOW.post - 0.25, y * S), body: 'post', yaw: i * 2.4, flame: true, cone: true }))); else if (!this.isWar) { this.baseLamps = new BaseLamps(at, S, (x, y) => standH(g.map, x, y), visualNightness(g.dayMix.u)); scene.add(this.baseLamps.group); }
      else this.night?.addLamps(at);
    });
    void fortP.then(() => import('./blocks3d')).then((m) => {
      if (!this.alive) return; this.wreck3 = new m.Blocks3d(g, scene, { occl: this.occl, bump: this.bump, phys: () => this.phys, far: () => this.farSh, ground: (x, y) => standH(g.map, x, y), eye: () => this.camera.position }, this.touch || this.vm.quality === 'low');
      for (const f of this.wreckQ.splice(0)) f(this.wreck3);
    }).catch((e) => console.warn('blocks', e));
    void fortP.then(() => Promise.all([import('./craters3d'), import('./tunnels3d')])).then(([m, tm]) => {
      if (!this.alive) return; if (parked !== this) { setDents(g.map.id, this.dent); setBores(g.map.id, S, () => g.tunnels.list, g.tunnels.bodies); } this.holes3 = new m.Craters3d(g, scene, { occl: this.occl, phys: () => this.phys, ground: () => [scene.getObjectByName('floor'), this.fineMesh], before: () => this.bores3?.close(), under: (m) => this.bores3?.under(m) ?? [], dug: (c, y) => { for (let i = 0; i < 5; i++) { const a = i * 1.26; this.burst(c.x * S + Math.cos(a) * c.r * 0.5, y + 0.4, c.y * S + Math.sin(a) * c.r * 0.5, 0x6b5238, this.touch ? 3 : 7, 1.6); } } }, this.touch || this.vm.quality === 'low');
      const H3 = this.holes3; this.dugAt = tm.dug; this.bores3 = new tm.Tunnels3d(g, scene, { occl: this.occl, phys: () => this.phys, ground: () => H3.grounds(), collide: (q, at) => H3.collide(q, at), burst: (x, y, z) => { for (let i = 0; i < 6; i++) this.burst(x + Math.cos(i) * 1.2, y + 0.3, z + Math.sin(i) * 1.2, 0x6b5238, this.touch ? 3 : 8, 1.7); } }, this.touch || this.vm.quality === 'low');
    }).catch((e) => console.warn('craters', e));
    void fortP.finally(() => Promise.race([this.msReady, new Promise((r) => setTimeout(r, 4000))])).finally(() => { this.worldReady = true; }); // t171: the deploy curtain waits for the fort / island set
    void fortP.then(() => import('./fpai')).then((m) => {
      if (this.alive) m.startFpAi(this.g);
    }).catch((e) => console.warn('fp ai', e));
    if (morro || cabras) void fortP.then(async () => { // Batch 1 open-source props (cannons, ship, lanterns, crates, boats, tropical plants)
      if (!this.alive) return;
      const m = await import('./openProps');
      if (!this.alive) return;
      const rig = await m.placeOpenProps(g.map.id, this.scene, { stand: (x, y) => standH(g.map, x, y), raw: (x, y) => rawH(g.map, x, y), water: g.map.terrain!.water, S }, () => this.alive);
      if (this.alive) { this.openProps = rig; if (rig) { this.land.lofts = watchTowers(rig.group, S); if (parked !== this) setLofts(g.map.id, this.land.lofts); this.bump.add(rig.group); this.fieldworks(rig.group); } } else rig?.dispose();
    }).catch((e) => console.warn('open props', e));
    if (morro || cabras) void fortP.then(() => {
      if (!this.alive || !this.groundPhoto) return;
      // t172: no grass blades on the fine grid's floor classes (Cabras 2-7: deck, sand, riprap, asphalt, stone, brick; El Morro 1-2: earth, deck)
      const fw = cabras ? CABRAS : FORT, ffl = cabras ? (this.fort as CabrasGrid | null)?.fl : (this.fort as (FortGrid & { t93?: { fl: Uint8Array } }) | null)?.t93?.fl;
      const paved = ffl ? (px: number, py: number) => { const i = Math.round((px - fw.x0) / fw.step), j = Math.round((py - fw.y0) / fw.step);
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b = j + dj; if (a >= 0 && b >= 0 && a < fw.cols && b < fw.rows && ffl[b * fw.cols + a] > 0) return true; } return false; } : undefined;
      this.grass = meadow(g.map, this.groundPhoto, this.touch || !this.gfx.on.props ? 0 : this.vm.quality !== 'high' ? 1 : 2, morro ? (px, py) => onPromenade(px, py, S) || !!paved?.(px, py) : paved, (px, py) => g.craters.list.some((c) => Math.hypot(c.x - px, c.y - py) * S < c.r * 1.22) || !!this.dugAt?.(g.tunnels.list, px, py, S));
      scene.add(this.grass.mesh);
      if (morro && !this.night) this.kites = chiringas(scene,g.map); // nobody flies one after dark
    });
    const gy = (x: number, y: number) => standH(g.map, x, y);
    // t42 military prop clusters: the real CC0 3D models (sandbag nests, crates, barrels, tents, barricades)
    for (const pr of g.props) void fortP.then(() => prop(pr.kind)).then((o) => {
      if (!this.alive) return;
      o.position.set(pr.x * S, gy(pr.x, pr.y), pr.y * S); o.rotation.y = (pr.kind === 'tent' ? 0.5 : 0.25) + (pr.flip ? Math.PI : 0);
      o.userData.mil = pr.kind; o.traverse((m) => { m.castShadow = true; m.receiveShadow = true; }); gather(o); scene.add(o); this.farSh?.add(o); this.bump.add(o); this.vm.props++;
      this.breakable((b) => b.adopt(g.blocks.of('prop', g.props.indexOf(pr)), o, { base: o.position.y, solid: 'bump' }));
    }).catch((e) => console.warn('prop load', e));
    // t50: the painted 2D plants/rocks become real 3D models on the same spots (+ obstacle rocks/logs)
    let fs = 11; const fr = () => ((fs = (fs * 16807) % 2147483647) / 2147483647);
    for (const [k, x, y, size] of g.map.deco ?? []) {
      const m = decoTo3D(k, size); if (!m) continue;
      flora.push({ k: m.k, h: m.h * (0.9 + fr() * 0.2), burnt: m.burnt, x: x * S, y: gy(x, y) - 0.05, z: y * S, rot: fr() * 6.28 });
      // t51: textured grass clumps around living plants (not in the warzone)
      if (!T && !m.burnt && /^(oak|tree|pine|palm|bush|fern)/.test(m.k)) for (let i = 0; i < 2; i++) { const a = fr() * 6.28, r = 0.6 + fr() * 1.6; flora.push({ k: 'grass', h: 0.35 + fr() * 0.3, x: x * S + Math.cos(a) * r, y: gy(x, y) - 0.02, z: y * S + Math.sin(a) * r, rot: fr() * 6.28 }); }
    }
    for (const o of g.obstacles) if (o.alive) flora.push(o.kind === 'rock' ? { k: 'rock_big', h: 1.5, x: o.x * S, y: gy(o.x, o.y) - 0.1, z: o.y * S, rot: -o.ang } : { k: 'log', h: 0.55, x: o.x * S, y: gy(o.x, o.y), z: o.y * S, rot: -o.ang + Math.PI / 2 });
    void fortP.then(() => { if (morro && !this.touch && this.vm.quality !== 'low' && this.gfx.on.props) for (const q of morroScrub((x, y) => standH(g.map, x, y), S, this.vm.quality === 'high' ? 3 : 4.5)) flora.push({ k: 'bush_big', h: q.h, x: q.x * S, y: 0, z: q.y * S, rot: q.rot }); if (morro) for (let i = flora.length - 1; i >= 0; i--) if (onParapet(flora[i].x / S, flora[i].z / S)) flora.splice(i, 1); if (morro || cabras) for (const it of flora) it.y = standH(g.map, it.x / S, it.z / S) - 0.05; return floraField(flora, !this.touch && this.vm.quality !== 'low', { high: 2, medium: 1, low: 0 }[this.vm.quality], { proc: morro || cabras, prCoast: morro || cabras }); }).then((f) => {
      if (!this.alive) return; scene.add(f); this.farSh?.add(f); this.trunks(flora); this.vm.flora = flora.length; this.floraGrp = f;
      (f.userData.updateLod as (c: THREE.Camera, force?: boolean) => void)(this.camera, true);
      this.vm.tex.flora = f.userData.texKinds as number; this.vm.tex.lod = f.children.filter((m) => m.userData.lod === 1).length; this.vm.tex.proc = (f.userData.procTrees as number) ?? 0;
    }).catch((e) => console.warn('flora', e));
    // t123: real buildings from OpenStreetMap footprints, seated on the (fine) first-person ground once it is in
    if (g.map.blocks?.length) void fortP.then(() => {
      if (!this.alive) return;
      const ob = osmBuildings(g.map.blocks!, S, g.map.width, g.map.height, (x, y) => rawH(g.map, x, y), this.groundPhoto);
      scene.add(ob.group); this.vm.osm = ob.stats; this.solid(ob.group);
      this.breakable((b) => { for (const o of ob.group.children) if (o.userData.osm != null) b.adopt(g.blocks.of('osm', o.userData.osm as number), o, { base: o.position.y, solid: 'wall' }); });
    }).catch((e) => console.warn('osm buildings', e));
    // t51: garrisonable bunkers/watchtowers/ruins/garitas as real shapes (was a stray placeholder box)
    // t80: on El Morro the garitas are real domed sentry boxes on the bastion salients (morro3d), seated once the fort loads
    for (const e of g.envs) {
      if (morro && e.kind === 'garita') { void fortP.then(() => { if (!this.fortFailed || !this.alive) return; void envModel(e.kind).then((b) => { if (!this.alive) return; at(b, e.x * S, gy(e.x, e.y) - 0.05, e.y * S); scene.add(b); }); }); continue; }
      void fortP.then(() => { if (!this.alive) return; void envModel(e.kind).then((b) => { if (!this.alive) return; at(b, e.x * S, gy(e.x, e.y) - 0.05, e.y * S); b.rotation.y = ((e.x * 13 + e.y * 7) % 628) / 100; scene.add(b); this.bump.add(b); this.breakable((q) => q.adopt(g.blocks.of('env', g.envs.indexOf(e)), b, { base: b.position.y, solid: 'bump' })); }); });
    }
    // buildings: in survival the watch house stands for the HQ; the base (HQ + pads) is drawn per tier by syncPads() (t169, t213)
    const stone = lam(g.map.id === 'morro' ? 0xc9a462 : 0x8b8f99), roof = lam(g.map.id === 'morro' ? 0x8a4a2e : 0x3a6fd0); // t80: El Morro HQ in ochre plaster + terracotta
    const colonial = g.map.id === 'morro' ? colonialMats() : null;
    for (const b of g.buildings) if (b.alive && !this.baseModel(b)) {
      const grp = new THREE.Group();
      if (colonial) { grp.add(b.isHQ ? guardhouse(colonial) : hut(colonial)); grp.rotation.y = 0.35; }
      else if (b.isHQ) {
        grp.add(at(new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), stone), 0, 2, 0));
        grp.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 7, 8), stone), 0, 5.5, 0));
        grp.add(at(new THREE.Mesh(new THREE.ConeGeometry(2, 2.5, 8), roof), 0, 10.2, 0));
        grp.add(at(new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshLambertMaterial({ color: 0xffd84a, side: THREE.DoubleSide })), 1, 12, 0));
      } else { grp.add(at(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 3.4), stone), 0, 1.2, 0)); grp.add(at(new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 4).rotateY(Math.PI / 4), roof), 0, 3.1, 0)); }
      at(grp, b.x * S, gy(b.x, b.y), b.y * S); scene.add(grp); this.solid(grp);
      if (b.isHQ && (morro || cabras)) {
        upgrade(grp,'coast_watch',()=>this.alive);
        void fortP.then(() => { if (this.alive) grp.position.y = gy(b.x,b.y); });
      }
    }
    // range ring on the ground around the possessed entity
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.ring.position.y = 0.04; scene.add(this.ring);
  }

  /** The sandbag walls, palisades, lookouts, kegs, crates and wells of the open props: each to the structure it is (data/fieldworks.ts). */
  private fieldworks(rig: THREE.Object3D) {
    const g = this.g; for (const o of rig.children) { const kind = WORK_OF[o.name.replace('openprop_', '')]; if (!kind) continue;
      const s = g.blocks.list.find((q) => q.group === 'field' && q.kind === kind && Math.hypot(q.x * S - o.position.x, q.y * S - o.position.z) < 0.6); if (!s) continue;
      this.breakable((b) => b.adopt(s, o, { base: kind === 'lookout' ? o.position.y : standH(g.map, s.x, s.y), solid: 'bump', fit: kind !== 'lookout', down: () => { if (kind !== 'lookout' || !this.land.lofts) return; // nobody stands on a deck that is gone
        this.land.lofts = this.land.lofts.filter((l) => Math.hypot(l.x - s.x, l.y - s.y) > 1 / S); if (parked !== this) setLofts(g.map.id, this.land.lofts); } })); }
  }
  /** Gradient sky dome + sun glow + horizon fog + a ring of distant hazy hills (cheap: ~3 draw calls). */
  private buildSky(W: number, D: number) {
    const war = this.isWar, photo = !war;
    const lk = this.lowSun; // t250: the sun is low (morning, sunset, Breakwater's evening)
    if (photo && !lk) { // t130: the photo sky's sun is 48° up: keep the old compass direction, raise the light to match (shadows agree with the sky)
      const az = Math.atan2(this.sunDir.z, this.sunDir.x), e = SKY_PHOTO.elev;
      this.sunDir.set(Math.cos(az) * Math.cos(e), Math.sin(e), Math.sin(az) * Math.cos(e)).normalize();
      this.sun?.position.copy(this.sunDir).multiplyScalar(80);
    }
    const { scene } = this, HOR = new THREE.Color(war ? 0x9b9387 : photo ? SKY_PHOTO.horizon : 0xdde4df), ZEN = new THREE.Color(war ? 0x5e646c : 0x5f97cf), WARM = new THREE.Color(war ? 0xe0a060 : 0xffe2b8), LOW = new THREE.Color(war ? 0x6a645a : 0xa9b5a6);
    if (lk) { HOR.setHex(lk.hor); ZEN.setHex(lk.zen); WARM.setHex(lk.warm); LOW.setHex(lk.low); }
    scene.background = HOR.clone(); scene.fog = this.isCabras ? new THREE.Fog(HOR.getHex(), 260, 3200) : this.real ? new THREE.Fog(HOR.getHex(), 180, 1000) : new THREE.Fog(HOR.getHex(), war ? 28 : 40, war ? 150 : 185);
    const sky = new THREE.Group(); sky.name = 'sky';
    const geo = new THREE.SphereGeometry(360, 32, 16), pos = geo.attributes.position, col = new Float32Array(pos.count * 3), c = new THREE.Color(), n = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      n.fromBufferAttribute(pos, i).normalize();
      if (n.y < 0) c.copy(HOR).lerp(LOW, Math.min(1, -n.y * 4)); else c.copy(HOR).lerp(ZEN, Math.pow(n.y, 0.55));
      c.lerp(WARM, Math.pow(Math.max(0, n.dot(this.sunDir)), 5) * 0.75);
      col.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const dome = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
    dome.renderOrder = -2; sky.add(dome);
    if (photo) {
      // t130: photographed sky (Poly Haven CC0 pure-sky HDRI, upper hemisphere) over the gradient; the gradient stays as the
      // below-horizon fill and as the fallback until the texture arrives. Rotated so the photo's sun sits where the light comes from.
      const pg = new THREE.SphereGeometry(355, 64, 24, 0, Math.PI * 2, 0, Math.PI * SKY_PHOTO.crop);
      if (lk) {
        // Lower the photographed sun to the mission light while keeping the horizon and zenith fixed.
        const pos = pg.getAttribute('position'), v = new THREE.Vector3();
        const ratio = Math.tan(Math.asin(this.sunDir.y)) / Math.tan(SKY_PHOTO.elev);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i); v.y *= ratio; v.setLength(355);
          pos.setXYZ(i, v.x, v.y, v.z);
        }
      }
      const pm = new THREE.MeshBasicMaterial({ side: THREE.BackSide, fog: false, depthWrite: false, transparent: true, opacity: 0 });
      if (lk) pm.color.setHex(lk.photo);
      const pd = new THREE.Mesh(pg, pm); pd.renderOrder = -1; pd.name = 'skyphoto';
      const phi = SKY_PHOTO.u * Math.PI * 2, azLocal = Math.atan2(Math.sin(phi), -Math.cos(phi));
      pd.rotation.y = azLocal - Math.atan2(this.sunDir.z, this.sunDir.x);
      new THREE.TextureLoader().load(assetUrl('assets/tex/sky_photo.webp'), (t) => {
        if (!this.alive) { t.dispose(); return; }
        t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; pm.map = t; pm.opacity = lk?.cover ?? 1; pm.transparent = !!lk; pm.needsUpdate = true; this.vm.skyPhoto = true;
        if (!this.night) { PUD.sky.value = t; PUD.rot.value = pd.rotation.y; PUD.cover.value = lk?.cover ?? 1; }
      }, undefined, (e) => console.warn('sky photo', e));
      sky.add(pd);
    }
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d')!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.07, 'rgba(255,252,236,1)'); gr.addColorStop(0.22, 'rgba(255,224,170,0.5)'); gr.addColorStop(1, 'rgba(255,205,150,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sg.position.copy(this.sunDir).multiplyScalar(330); sg.scale.setScalar(150); sg.name = 'sunglow'; sg.userData.treatAsOpaque = true; sky.add(sg);
    if (this.g.map.id === 'morro' || this.isCabras) { this.clouds = cloudDome(this.sunDir, this.vm.quality, lk); sky.add(this.clouds); }
    scene.add(sky); this.sky = sky;
    // two rings of low-poly hills beyond the map edge, pre-hazed toward the horizon colour (fog-free so they stay visible)
    const hills = new THREE.Group(); hills.name = 'hills';
    const R0 = Math.max(W, D) * 0.5 + 85;
    for (let ring = 0; ring < 2; ring++) {
      const N = 72, R = R0 + ring * 70, vs: number[] = [], cs: number[] = [], idx: number[] = [];
      const top = new THREE.Color(war ? (ring ? 0x7c776e : 0x4e4a43) : ring ? 0xa7b8b6 : 0x7d9580).lerp(HOR, ring ? 0.35 : 0.15), bot = top.clone().lerp(HOR, 0.55);
      for (let i = 0; i <= N; i++) {
        const a = (i / N) * Math.PI * 2, h = (12 + 9 * Math.sin(a * 3 + ring * 2) + 6 * Math.sin(a * 7 + 1.3) + 3.5 * Math.sin(a * 17)) * (ring ? 1.7 : 1) + 4;
        const px = W / 2 + Math.cos(a) * R, pz = D / 2 + Math.sin(a) * R * 0.92;
        vs.push(px, -3, pz, px, h, pz); cs.push(bot.r, bot.g, bot.b, top.r, top.g, top.b);
        if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
      }
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(vs, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(cs, 3)); hg.setIndex(idx);
      const hm = new THREE.Mesh(hg, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide })); hm.renderOrder = -1 + ring * -0.5; hills.add(hm);
    }
    if (!this.real) scene.add(hills); // t53: El Morro looks out over the real sea horizon instead
  }
  /** Tropical Island: heightfield mesh (shared groundH), sea plane, prop billboards at the 2D decor spots. */
  private buildTerrain(W: number, D: number, flora: FloraItem[]) {
    const { scene, g } = this, T = g.map.terrain!, h = heights(T), lk = this.lowSun;
    scene.background = new THREE.Color(0x8fd0f2); scene.fog = new THREE.Fog(0x8fd0f2, 70, 200);
    const geo = new THREE.PlaneGeometry(W, D, T.cols - 1, T.rows - 1).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute; // PlaneGeometry rows run top (z=0) -> bottom after rotateX
    for (let i = 0; i < pos.count; i++) pos.setY(i, h[i]);
    geo.computeVertexNormals();
    const tex = new THREE.TextureLoader().load(assetUrl(T.ground)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // t53 El Morro: the real NOAA aerial photo drapes the real USGS lidar mesh; CC0 detail textures blend in up close
    const floor = new THREE.Mesh(geo, detailGround(new THREE.MeshLambertMaterial({ map: tex }), { slope: true, stone: this.real ? 0.25 : 0.4, war: this.isWar, wet: true, lawn: this.real })); floor.name = 'floor'; floor.userData.detail = true; scene.add(floor); this.solid(floor);
    this.floorGeo = geo; this.groundPhoto = tex;
    const SEA = this.real ? 3200 : 900; // sea plane at sea level (El Morro: out to the horizon)
    // 2026-11-19 living ocean: animated Gerstner swell, fresnel sky reflection + sun glint, shore foam / surf from the terrain heights
    const ocean = new Ocean(g.map.id === 'morro' ? 'morro' : 'cabras', !this.gfx.on.water ? 'low' : this.vm.quality === 'high' ? 'full' : 'medium', SEA, W, D, T.water, waterNormal(), this.sunDir, this.isWar);
    if (lk) { const u = ocean.mat.uniforms; u.uHor.value.setHex(lk.hor); u.uZen.value.setHex(lk.zen); u.uWarm.value.setHex(lk.warm); u.uSunCol.value.setHex(lk.glint); u.uFoamCol.value.setHex(lk.foam); } // the water mirrors this sky
    ocean.setShore((xm, zm) => groundH(g.map, xm / S, zm / S)); scene.add(ocean.mesh); this.ocean = ocean; this.vm.ocean = ocean.info;
    // 2026-11-25 wet shore: per-map wet band / spray-soak heights (El Morro: tall Atlantic spray + algae film; Cabras: wet sand)
    const mo = ocean.kind === 'morro';
    WET.on.value = 1; WET.sea.value = T.water; WET.time.value = 0; WET.reach.value = mo ? 7 : 9; WET.bandH.value = mo ? 1.2 : 0.75; WET.sprayH.value = mo ? 5.5 : 1.5; WET.algae.value = mo ? 1 : 0.25;
    WET.sun.value.copy(this.sunDir).normalize(); WET.sunCol.value.set(this.isWar ? 0xffb878 : lk?.glint ?? 0xffe6c4); WET.sky.value.set(this.isWar ? 0x9b9387 : lk?.hor ?? 0xdde4df); WET.gloss.value = this.isWar ? 0.7 : 1; if (g.light === 'night') { WET.sunCol.value.set(0x8fa6d8); WET.sky.value.set(0x26344f); } // (wet rock used to shine with noon's sky at night)
    this.vm.wet = { on: 1, meshes: 0, verts: 0, band: 0, soaked: 0, tall: 0, bakes: 0, ms: 0 }; this.bakeWet(floor);
    const spray = new Spray(ocean, ocean.kind, this.isWar); scene.add(spray.points); this.spray = spray; if (lk) { const u = (spray.points.material as THREE.ShaderMaterial).uniforms; u.uCol.value.setHex(lk.foam); u.uShade.value.setHex(lk.mist); } this.vm.spray = spray.info;
    const sea2 = new THREE.Mesh(new THREE.PlaneGeometry(SEA, SEA).rotateX(-Math.PI / 2), lam(0x1c2c2e)); sea2.position.set(W / 2, this.real ? T.off - 0.3 : -1.7, D / 2); scene.add(sea2);
    // t50 warzone: plants/rocks -> 3D flora (burnt palms, dead trees), wrecks/bunkers/wire/sandbags -> models; flag stays a billboard
    const gy = (x: number, y: number) => groundH(g.map, x, y);
    for (const [k, x, y, size] of T.props) {
      const m = decoTo3D(k, size);
      if (m) { flora.push({ k: m.k, h: m.h, burnt: m.burnt, x: x * S, y: gy(x, y) - 0.08, z: y * S, rot: ((x * 7 + y * 3) % 628) / 100, tilt: m.burnt ? (((x + y) % 9) - 4) * 0.02 : 0 }); continue; }
      if (k !== 'prflag') continue;
      const t = new THREE.TextureLoader().load(assetUrl(`assets/maps/tropical/${k}.png`)); t.colorSpace = THREE.SRGBColorSpace;
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, alphaTest: 0.4 })), s2 = size * SZ * 0.9; sp.center.set(0.5, 0.04); sp.scale.set(s2, s2, 1);
      sp.position.set(x * S, gy(x, y) - 0.1, y * S); sp.userData.prop = k; scene.add(sp);
    }
    if (this.isWar) this.war = buildWarzone(scene, T.props, gy, S, this.touch, groundTex('cobble'));
  }

  private fortFailed = false;
  private fortTextures: ReturnType<typeof createFortTextureLoader> | null = null;
  private compressFortTextures(root: THREE.Object3D) {
    // Keep the direct WebP path for the offline single-file build and for devices
    // without usable GPU compression. Compare both on the same renderer with ?forttex=webp.
    if (location.protocol === 'file:' || new URLSearchParams(location.search).get('forttex') === 'webp') return;
    if (!['WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_s3tc',
      'WEBGL_compressed_texture_etc1', 'EXT_texture_compression_bptc'].some(ext => this.renderer.extensions.has(ext))) return;
    root.traverse(object => {
      if (!(object instanceof THREE.Mesh)) return;
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) {
        if (!(material instanceof THREE.MeshStandardMaterial) || !material.map) continue;
        const original = material.map;
        const name = original.name;
        if (!compressedFortTextures.has(name)) continue;
        this.fortTextures ??= createFortTextureLoader(this.renderer);
        void this.fortTextures.load(name).then(texture => {
          if (!this.alive || !(texture instanceof THREE.CompressedTexture)) return;
          material.map = texture;
          material.needsUpdate = true;
          original.dispose();
        }).catch(() => { /* WebP is already installed. */ });
      }
    });
  }
  private cabras: CabrasSet | null = null;
  /** t250: a low sun's look, null at noon, at night and in the warzone */
  private get lowSun() { return this.isWar ? null : sunLook(this.g.light); }
  private get landOpts() { return { displace: this.gfx.on.displace, rocks: (this.gfx.on.rocks ? (this.touch || this.vm.quality !== 'high' ? 1 : 2) : 0) as 0 | 1 | 2 }; }
  /** t99: Isla de Cabras — the 0.5 m lidar + El Canuelo fine grid replaces the 3 m terrain in first person; El Morro across the bay. */
  private addCabras(f: CabrasGrid) {
    if (!this.alive) return;
    const g = this.g, W = g.map.width, H = g.map.height;
    setFineHeights(g.map.id, this.land.fine = (x, y) => cabrasH(f, x, y)); this.fort = f;
    { // t249 dunes: in the heights, drawn and walked on; the grid is kept between visits, so what they add is taken off first
      const fd = f as CabrasGrid & { dune?: Float32Array }, was = fd.dune, hs = new Set([f.h, f.walk ?? f.h]); if (was) for (const h of hs) for (let k = 0; k < h.length; k++) h[k] -= was[k]; fd.dune = undefined;
      if (this.gfx.on.displace) { const spots = [g.hq, ...g.pads].map((p) => [p.x, p.y]), add = fd.dune = dunes(f.h, (k) => f.fl[k] === 3, CABRAS, S, 0.35, (x, y) => { let n = 1e9; for (const [a, b] of spots) n = Math.min(n, Math.hypot(a - x, b - y) * S); return Math.max(0, Math.min(1, (n - 9) / 8)); }); for (const h of hs) for (let k = 0; k < h.length; k++) h[k] += add[k]; }
    }
    const step = this.vm.quality === 'high' ? 1 : 2;
    const mat = detailGround(new THREE.MeshLambertMaterial({ map: this.groundPhoto }), { slope: true, stone: 0.25, wet: true });
    AGE.value = 0;
    const mesh = fortMesh(f, this.groundPhoto!, S, W, H, step, mat, f.fl, { win: CABRAS, ext: true, skipBelow: -3.2, quadBelow: -1.5, ...this.landOpts }); mesh.name = 'cabras3d'; this.scene.add(mesh); this.solid(mesh); this.fineMesh = mesh;
    const geo = this.floorGeo, T = g.map.terrain!;
    if (geo) { // sink the 3 m lidar floor under the fine window (its border ring keeps the seam closed)
      const pos = geo.attributes.position as THREE.BufferAttribute, x0 = CABRAS.x0 * S, z0 = CABRAS.y0 * S, x1 = (CABRAS.x0 + (CABRAS.cols - 1) * CABRAS.step) * S, z1 = (CABRAS.y0 + (CABRAS.rows - 1) * CABRAS.step) * S;
      const pad = (W * S) / (T.cols - 1) * 1.05;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad) pos.setY(i, pos.getY(i) - 9); }
      pos.needsUpdate = true; geo.computeVertexNormals();
    }
    this.ocean?.setShore((xm, zm) => rawH(g.map, xm / S, zm / S), true); // foam follows the 0.5 m riprap / beach
    this.bakeWet(mesh, true);
    const set = cabrasSet(f, S); this.scene.add(set.group); this.cabras = set; this.solid(set.group);
    this.compressFortTextures(set.group);
    installExhibits(set.group, () => this.alive);
    this.vm.cabras = { ...set.stats, chunks: mesh.userData.chunks as number, tris: mesh.userData.tris as number, window: CABRAS.cols * CABRAS.rows };
    this.vm.fortChunks = mesh.userData.chunks as number;
    if (this.vm.quality !== 'low') void distantMorro(S).then((m) => { if (!this.alive) return; this.scene.add(m); set.stats.morro = 1; if (this.vm.cabras) this.vm.cabras.morro = 1; }).catch((e) => console.warn('distant morro', e));
    logEvent(`possess: Isla de Cabras fine grid ${this.vm.cabras.tris} tris, El Canuelo garita ${set.stats.garitas}`);
  }
  /** t80: El Morro — swap the smoothed 3 m lidar inside the fort window for the 0.5 m extruded fort, add the set pieces. */
  private addFort(f: FortGrid) {
    if (!this.alive) return;
    const g = this.g, W = g.map.width, H = g.map.height;
    // t93: carve the first-person-only fine heights (ramp, wide stair, casemate wall, garita walks) + classify floors, once per grid
    const envG = g.envs.filter((e) => e.kind === 'garita').map((e) => [e.x, e.y] as [number, number]);
    AGE.value = 1; trueOutline(f); // Jan 2027: straight walls and sharp corners, before anything is seated on them
    const fc = f as FortGrid & { t93?: ReturnType<typeof carveMorro> }, lay = fc.t93 ?? carveMorro(f, garitaSpots(f, envG));
    this.fort = f; setFineHeights(g.map.id, this.land.fine = (x, y) => fortH(f, x, y));
    // t130b: steep battered masonry faces + cordon (reshapes the fine heights in front of each wall first, so the mesh follows)
    { const fs = f as typeof f & { slits?: boolean }; if (!fs.slits) { fs.slits = true; fillSlits(f); } } // once: the grid is kept, and by the next visit the passages are cut into it
    { const ps = morroPassages(f, S); setRoof(g.map.id, this.land.roof = PASSAGES.roof); this.scene.add(ps); this.solid(ps); } // t130b: sally port cut + lighthouse ramp (real routes), before the walls are traced
    { const w = morroWalls(f, S); this.scene.add(w.group); this.vm.walls = w.stats; this.wallObjs.push(w.group); this.solid(w.group); }
    { gateHeights(f); const gt = morroGate(f, S); this.scene.add(gt); this.wallObjs.push(gt); this.solid(gt); this.vm.gate = gt.userData.tris as number; this.glow?.add(...gateLamps(f, S, gt)); } // the front gate, its tunnel and the bridge over the moat
    { const bt = battlements(f, S); this.scene.add(bt); this.wallObjs.push(bt); this.solid(bt); }
    const low = this.touch || this.vm.quality === 'low', sets = morroSets(f, S, low); this.scene.add(sets.group); this.wallObjs.push(sets.group); this.solid(sets.group); this.setFaro(sets.light);
    const step = this.vm.quality === 'high' ? 1 : 2;
    const mat = detailGround(new THREE.MeshLambertMaterial({ map: this.groundPhoto }), { slope: true, stone: 0.25, wet: true });
    const mesh = fortMesh(f, this.groundPhoto!, S, W, H, step, mat, lay.fl, { heights: (f as { vis?: Float32Array }).vis, ...this.landOpts }); this.scene.add(mesh); this.solid(mesh); this.fineMesh = mesh; mesh.userData.chunks && (this.vm.fortChunks = mesh.userData.chunks as number);
    // sink the coarse lidar floor under the fort window (keep its border ring so the seam stays closed)
    const geo = this.floorGeo, T = g.map.terrain!;
    if (geo) {
      const pos = geo.attributes.position as THREE.BufferAttribute, x0 = FORT.x0 * S, z0 = FORT.y0 * S, x1 = (FORT.x0 + (FORT.cols - 1) * FORT.step) * S, z1 = (FORT.y0 + (FORT.rows - 1) * FORT.step) * S;
      const pad = (W * S) / (T.cols - 1) * 1.05, cpx = W / (T.cols - 1);
      // t134: -9 m was not enough next to the 20 m+ bastions: the smoothed 3 m lidar smears the wall tops outward and poked
      // through the fine ground at their feet (dark, stretched 'wood-grain' wedges). Also keep it 2 m under the lowest fine
      // height within a coarse cell.
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad) {
        let lo = 1e9; for (let dy = -1.25; dy <= 1.25; dy += 0.125) for (let dx = -1.25; dx <= 1.25; dx += 0.125) { const h = fortH(f, x / S + dx * cpx, z / S + dy * cpx); if (h != null && h < lo) lo = h; }
        pos.setY(i, Math.min(pos.getY(i) - 9, lo - 2)); } }
      pos.needsUpdate = true; geo.computeVertexNormals();
    }
    const wl = g.map.terrain!.water; // t134: the breakwater's crest counts as shore, so the surf breaks along it
    this.ocean?.setShore((xm, zm) => Math.max(rawH(g.map, xm / S, zm / S), breakwaterH(xm / S, zm / S, wl)), true); // surf follows the 0.5 m cliffs / sea walls
    const bw = breakwater(wl, S, this.touch || this.vm.quality === 'low');
    { const e = new Esplanade((x, y) => standH(g.map, x, y), S, !!this.night && !this.glow, false); if (this.glow) { this.glow.add(...e.lamps.map((p): GlowLamp => ({ p, body: 'none', cone: true, power: 2.2 }))); if (e.glass) this.glow.glassOf(e.glass); } this.scene.add(e.group); this.farSh?.add(e.group); this.bump.add(e.group); this.esplanade = e; } // t134
    let tombTop: (x: number, y: number) => number | null = () => null;
    { const c = cemetery((x, y) => standH(g.map, x, y), S); this.scene.add(c); this.solid(c); this.occl.addInstanced(c); tombTop = c.userData.top; this.vm.cemetery = c.userData.tombs as number; } // t134
    { const gh = (x: number, y: number) => groundH(g.map, x, y), cw = cityWall(gh, S, this.floorGeo); this.scene.add(cw); this.solid(cw); // t134
      const cell = W / (g.map.terrain!.cols - 1); setFineHeights(g.map.id, this.land.fine = (x, y) => fortH(f, x, y) ?? tombTop(x, y) ?? cityWallH(gh, cell, x, y)); } // t137: walk on the lane, not through the wall
    { const sh = morroShore((x, y) => groundH(g.map, x, y), wl, S, low); this.scene.add(sh.walk); const rk = new RockField([...bw.kinds, ...sh.rocks], this.sun); this.scene.add(rk.group); this.farSh?.add(rk.wide, true); this.scene.add(...scrubCarpet((x, y) => groundH(g.map, x, y), S, low)); this.vm.breakwater = bw.count + sh.count; } // Jan 2027: the seaside walk and the black boulders under it
    if (g.overrun) void buildMorroNav(f.h, FORT, S); // t141: the bugs' navmesh, from the carved heights (worker)
    this.occl.add(mesh);
    this.bakeWet(mesh, true);
    const set = morroSet(f, S, envG, true), t93: T93Set = morroT93(f, S, lay);
    this.glow?.add(...t93.lanterns.map((l): GlowLamp => ({ p: l.p, yaw: l.yaw, body: 'hang', flame: true, surf: l.surf?.() })));
    this.compressFortTextures(t93.group);
    installExhibits(t93.group, () => this.alive, (b) => this.occl.addInstanced(b));
    set.group.add(t93.group); this.wallObjs.push(t93.group); this.night?.setWalls(this.wallObjs); set.garitas = t93.stats.garitas; set.arcades = t93.stats.bays; this.vm.t93 = t93.stats;
    set.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.arcade) o.castShadow = true; });
    this.scene.add(set.group); this.morro = set; this.solid(set.group);
    installGaritas(t93.group, fortPlaster('mr_plaster'), () => this.alive, model => {
      this.compressFortTextures(model);
      this.occl.add(model);
      this.breakable((b) => { // the sentry box on this corner
        const p = model.getWorldPosition(new THREE.Vector3()), s = this.g.blocks.list.find((q) => (q.kind === 'garita' || q.kind === 'sentry') && Math.hypot((q.seat?.[0] ?? q.x) * S - p.x, (q.seat?.[1] ?? q.y) * S - p.z) < 4);
        b.adopt(s, model, { base: p.y, at: [p.x, p.z], solid: 'wall' });
      });
    });
    let mas = 0; for (let i = 0; i < f.cls.length; i++) if (f.cls[i]) mas++;
    this.vm.fort = { verts: mesh.userData.verts as number, tris: mesh.userData.tris as number, garitas: set.garitas, arcades: set.arcades, lighthouse: 1, masonry: +(mas / f.cls.length).toFixed(3) };
    logEvent(`possess: El Morro fort ${this.vm.fort.tris} tris, ${set.garitas} garitas`);
    // t101b: Old San Juan beyond the esplanade (real lidar terrain + NOAA aerial + extruded roofs), hazy in the distance
    if (this.vm.quality !== 'low') void oldSanJuan(S, W, H, { eyes: new THREE.Box3(new THREE.Vector3(-60, -250, -60), new THREE.Vector3(W * S + 60, 250, H * S + 60)) }).then((m) => {
      if (!this.alive) return; this.scene.add(m); this.farSh?.add(m); this.vm.oldsj = { tris: m.userData.tris as number, built: m.userData.built as number, walls: m.userData.walls as number };
      this.camera.far = 1700; this.camera.updateProjectionMatrix(); const fog = this.scene.fog as THREE.Fog | null; if (fog && !this.night) fog.far = Math.max(fog.far, 1450);
    }).catch((e) => console.warn('old san juan', e));
  }

  /** 2026-11-25 wet shore: bake aWet = (metres to open water, spray exposure) per vertex of the wet-ground meshes
   *  under `root` from the Ocean's shore grids (re-run after the fine heights rebuild them). `fine` = also re-bake the 3 m floor. */
  /** Test hook: wet shore on / off (pixel comparisons). */
  setWet(on: boolean) { WET.on.value = on ? 1 : 0; if (this.vm.wet) this.vm.wet.on = on ? 1 : 0; }
  private bakeWet(root: THREE.Object3D, fine = false) {
    const o = this.ocean, vw = this.vm.wet; if (!o || !vw) return;
    const t0 = performance.now(), v = new THREE.Vector3(), roots = fine && this.floorGeo ? [root, this.scene.getObjectByName('floor')] : [root];
    if (fine) { vw.meshes = 0; vw.verts = 0; vw.band = 0; vw.soaked = 0; vw.tall = 0; }
    for (const r of roots) r?.traverse((ob) => {
      const m = ob as THREE.Mesh; if (!m.isMesh || !(m.material as THREE.Material).userData?.wet) return;
      m.updateMatrixWorld(true); const pos = m.geometry.attributes.position as THREE.BufferAttribute, a = new Float32Array(pos.count * 2);
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld); const [d, s] = o.wetAt(v.x, v.z); a[i * 2] = d; a[i * 2 + 1] = s;
        const h = v.y - o.level; if (h > -0.5 && h < 1.2 && d < 6) vw.band++; if (s > 0.2 && h > -0.5 && h < WET.sprayH.value) { vw.soaked++; if (h > 2) vw.tall++; }
      }
      m.geometry.setAttribute('aWet', new THREE.BufferAttribute(a, 2)); vw.meshes++; vw.verts += pos.count;
    });
    vw.bakes++; vw.ms = +(performance.now() - t0).toFixed(1);
  }

  private buildGun() {
    const dark = lam(0x2c3328), olive = lam(0x55663f), visor = new THREE.MeshBasicMaterial({ color: 0xffb53a });
    const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); this.gun.add(b); return b; };
    if (this.isTower) { /* t216: nothing in your hands: the tower itself stands in the view */
    } else if (this.isBug) {
      this.gun.position.set(0, -0.5, -0.4); // t78: the monster's own head / jaws load in loadViewmodel
    } else {
      box(0.11, 0.13, 0.62, olive, 0, 0, -0.1); box(0.05, 0.05, 0.38, dark, 0, 0.02, -0.55); box(0.07, 0.17, 0.09, dark, 0, -0.13, 0.02);
      box(0.06, 0.05, 0.14, dark, 0, 0.1, -0.05); box(0.03, 0.02, 0.06, visor, 0, 0.13, -0.05);
      box(0.15, 0.13, 0.5, lam(0x4f6b3a), 0.06, -0.2, 0.12).rotation.x = 0.35;
      this.gun.scale.setScalar(0.85); this.gun.position.set(0.22, -0.22, -0.45);
    }
    this.flash = this.mflash.group;
    this.flashLight.position.set(0.15, -0.05, -0.9); this.camera.add(this.flashLight); 
    this.flash.position.set(0, 0.02, -0.78); this.flash.visible = false; this.gun.add(this.flash);
    this.gunBase.copy(this.gun.position); this.gun.traverse((x) => x.layers.set(1));
    // muzzle flash / light, and impacts come from fx.ts (MuzzleFlash, Impacts), brass from casings3d.ts
    // t158: dedicated layer-1 viewmodel fill & rim lights so gunmetal, optics & gloves read crisply at any sun angle
    const vmKey = new THREE.DirectionalLight(0xfff4e0, 1.35); vmKey.position.set(1.2, 1.4, 0.9); vmKey.layers.set(1); this.camera.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0xb8d4ff, 0.75); vmRim.position.set(-1.3, 0.8, -0.6); vmRim.layers.set(1); this.camera.add(vmRim);
    this.camera.add(this.gun); this.scene.add(this.camera);
    void this.loadViewmodel().catch((e) => console.warn('viewmodel', e));
  }
  /** t42 viewmodels: real CC0 gun (Kenney Weapon Pack) in gloved hands for troops, the main gun for the
   *  Tank, the chin gun + cockpit for the Gunship, a mounted MG for Vanguard gun turrets. Box gun stays as fallback. */
  private async loadViewmodel() {
    const request = ++this.modelRequest; let held: GunHands | null = null;
    const o = this.obj, swap = (grp: THREE.Group, muzzle: THREE.Vector3, base: THREE.Vector3, kind: string, flashK = 1, torch?: OldArm['torch']) => {
      if (!this.alive || request !== this.modelRequest) return;
      this.emptyHands();
      if (this.lamps && o instanceof Unit && !o.data.vehicle && !this.melee.on) torch === undefined ? this.lamps.mount(grp, muzzle) : torch && this.lamps.mount(torch.on, muzzle, torch.at); // t216
      this.gun.add(grp); grp.add(this.flash); this.flash.position.copy(muzzle); this.flash.scale.setScalar(flashK);
      this.gun.position.copy(base); this.gunBase.copy(base); this.vm.kind = kind; this.gun.traverse((x) => x.layers.set(1));
      this.liftViewmodel(grp); this.sightLine = 0; this.sightGrp = null; this.sightAim = null; this.hands = held;
      if (!kind.startsWith('bug_') && this.vmSwaps++ > 0) this.raiseK = 1; // weapon comes up into view (the first model just continues the spawn raise)
    };
    if (o instanceof Enemy) {
      // t78: a turned monster sees its own head, mandibles and front legs (its t76 GLB) at the bottom of the view
      if (o.data.id === 'boss_worms') { this.body = { h: KING_TOP, len: 4.4 }; this.bugEye = KING_TOP; swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), 'bug_worms', 0.01); return; }
      if (o.data.drake) { this.drakes3d ??= new Dragons3d(this.scene, () => this.vfx, S, (a, b) => standH(this.g.map, a, b), this.fewFx); this.drakes3d.load(); this.body = { h: 6, len: 11 }; this.bugEye = 1.6; swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), 'bug_dragon', 0.01); return; } // t275
      if (o.data.roller) { this.body = { h: ARMA_TOP, len: 2.4 }; this.bugEye = ARMA_TOP * 1.06; swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), 'bug_armadillo', 0.01); return; } // t269
      if (o.data.prowler) { this.body = { h: CHUPA_TOP, len: 1.9 }; this.bugEye = CHUPA_TOP * 1.12; swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), 'bug_chupacabra', 0.01); return; } // t289
      const glb = ENEMY_GLB[o.data.id]; if (!glb) return;
      const model = await loadGlbClone(glb); if (!this.alive) return;
      const k = o.data.boss ? bossK(o.data) : Math.max(0.6, o.data.radius * SZ * 1.6); // t197: bosses at the size others see them
      model.scale.setScalar(k); model.rotation.y = Math.PI / 2; model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y, len = box.max.z - box.min.z;
      this.bugEye = Math.max(0.55, h * 0.95);
      // eye just behind the head: the front ~third of the body shows under the crosshair
      model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y - this.bugEye - h * 0.14, -box.min.z - len * 0.4);
      if (this.third) { // t210: its own body stands in the world like everyone else's: the camera turns around a point over its head
        const q = o.data.id === 'apiarist' ? 2 / h : 1; this.body = { h: h * q, len: len * q }; this.bugEye = this.isFly ? h * 0.42 : Math.max(1.05, h * q * 1.06);
        if (o.data.id === 'bramble') { this.body = { h: h * 1.3, len: 4.2 }; this.bugEye = h * 0.86; } // t245: far enough back to see it hang and drift
        return swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), 'bug_' + glb, 0.01);
      }
      model.traverse((x) => { x.castShadow = false; });
      const g = new THREE.Group(); g.add(model);
      return swap(g, new THREE.Vector3(0, -this.bugEye * 0.6, -len * 0.4), new THREE.Vector3(0, 0, 0), 'bug_' + glb, 0.01);
    }
    if (o instanceof Tower) { // t216: seen from behind; its shots, flash and smoke leave its own model (towerMuzzle)
      const id = o.data.id, pk = o.data.projectile ?? 'bullet';
      swap(new THREE.Group(), new THREE.Vector3(), new THREE.Vector3(), id === 'unsc_tank' || pk === 'shell' || pk === 'missile' ? 'tank_cannon' : id === 'unsc_autoturret' || id === 'unsc_flak' ? 'mounted_mg' : id === 'sniper_monkey' ? 'tower_marksman' : 'tower_' + id);
      this.flash.traverse((x) => x.layers.set(0)); this.flash.scale.setScalar(id === 'unsc_tank' ? 6 : 2.4); this.scene.add(this.flash, this.flashLight); return;
    }
    if (o instanceof Unit) { await Promise.all([loadHands(this.touch || this.vm.quality === 'low'), this.launcher && loadPlates(this.g.unitTier(o.data.id))]); if (!this.alive || request !== this.modelRequest) return; } // jointed gloves; without them, the hands made of code
    if (o instanceof Unit && this.melee.on) { // t214: sword (and shield) in hand
      const arms = this.melee.arms(); this.old = null; if (arms) { this.vm.hands = 2; this.gun.scale.setScalar(1); swap(arms.group, new THREE.Vector3(0, -0.2, -0.6), new THREE.Vector3(), 'melee_' + (this.melee.hammer ? 'paladin' : this.melee.knight ? 'knight' : 'soldier'), 0.01); return; }
    }
    this.old = null; const arm = o instanceof Unit && !o.data.vehicle && !this.kit ? fpArm(o.t(this.g)) : null;
    if (arm) { // t221: bow or bayonet musket, after this tier's own art
      const a = (this.old = oldArm(arm, this.g.unitTier(o.data.id))), g = new THREE.Group(), b = innerWidth < innerHeight ? a.fg.phoneBase : a.fg.base; g.add(a.fg.group); this.gun.scale.setScalar(1); this.vm.hands = 2; this.vm.tex.gun++; this.vm.tex.glove++;
      swap(g, a.fg.muzzle.clone(), new THREE.Vector3(...b), 'own_' + arm, 1.5, a.torch); this.sightLine = a.fg.sight; this.sightAim = a.fg.aim ?? null; return;
    }
    if (this.launcher && o instanceof Unit) { // the Anti-Tank Trooper: the launcher or the AK-47
      const tier = this.g.unitTier(o.data.id), up = this.launcherUp, fg = up ? (this.tubes = fpLauncher(tier, gunLook())) : fpAk(tier, gunLook()), g = new THREE.Group(), b = innerWidth < innerHeight ? fg.phoneBase : fg.base; g.add(fg.group); this.gun.scale.setScalar(1); this.vm.hands = 2; this.vm.tex.gun++; this.vm.tex.glove++;
      if (!up) this.tubes = null; swap(g, fg.muzzle.clone(), new THREE.Vector3(...b), up ? 'own_rocket' : 'own_ak', up ? 1.1 : 0.8); if (fg.torch) g.getObjectByName('gun-torch')?.position.set(...fg.torch); this.sightLine = fg.sight; this.sightAim = fg.aim ?? null; this.sightGrp = fg.group; this.hands = fg.hands ?? null; return;
    }
    // t200: crisp weapons modelled in code (fpGuns.ts); the melted-looking Tripo models stay as a fallback (?vm=tripo)
    const wid = this.kit?.weapon ?? o.data.id, own = !(o instanceof Enemy) && !(o instanceof Unit && o.data.vehicle) && new URLSearchParams(location.search).get('vm') !== 'tripo' ? FP_GUN[wid] : undefined;
    if (own) {
      const fg = fpGun(own, gunLook()), g = new THREE.Group(); g.add(fg.group); this.gun.scale.setScalar(1); this.vm.hands = 2; this.vm.tex.gun++; this.vm.tex.glove++;
      const b = innerWidth < innerHeight ? fg.phoneBase : fg.base;
      swap(g, fg.muzzle.clone(), new THREE.Vector3(b[0], b[1], b[2]), 'own_' + (own === 'marksman' ? 'marksman' : own), own === 'heavy' ? 1.25 : own === 'marksman' ? 1.1 : 0.75);
      this.sightLine = fg.sight; this.sightGrp = fg.group; this.hands = fg.hands ?? null; return;
    }
    // t158: Tripo3D H2.5 hands+weapon FPS viewmodels (marine/odst, sniper_monkey, spartan/super_monkey) — no procedural blocky hands
    const tripoSpec = !(o instanceof Enemy) && !(o instanceof Unit && o.data.vehicle) ? TRIPO_VM[this.kit?.weapon ?? o.data.id] : undefined;
    if (tripoSpec) {
      try {
        const model = await loadGlbClone(tripoSpec.glb); if (!this.alive || request !== this.modelRequest) return;
        model.scale.setScalar(tripoSpec.scale);
        model.rotation.set(tripoSpec.rot[0], tripoSpec.rot[1], tripoSpec.rot[2]);
        model.traverse((x) => {
          const m = x as THREE.Mesh;
          if (!m.isMesh) return;
          m.castShadow = false;
          m.receiveShadow = false;
          const mat = m.material as THREE.MeshStandardMaterial;
          if (mat && 'envMapIntensity' in mat) mat.envMapIntensity = 1.25;
        });
        const g = new THREE.Group(); g.add(model);
        this.gun.scale.setScalar(1);
        this.vm.hands = 2; this.vm.tex.gun++; this.vm.tex.glove++;
        const narrow = innerWidth < innerHeight;
        const b = narrow ? tripoSpec.phoneBase : tripoSpec.base;
        const mz = new THREE.Vector3(tripoSpec.muzzle[0], tripoSpec.muzzle[1], tripoSpec.muzzle[2]).multiplyScalar(tripoSpec.scale);
        return swap(g, mz, new THREE.Vector3(b[0], b[1], b[2]), 'tripo_' + tripoSpec.glb, tripoSpec.flashK);
      } catch (e) { console.warn('tripo vm', tripoSpec.glb, e); }
    }
    if (o instanceof Unit) {
      const veh = !!o.data.vehicle, kind = gunFor(o.data.id, veh); this.vm.hands = 0;
      // t77: Vanguard troops hold the gun from their own sprite / world model (rifle, SMG, battle rifle, Aegis Beam);
      // Raider gunners get the pintle MG / rotary, Scorpion commanders the turret roof + main gun.
      const vgName = unitVmGlb(o.data.id, this.g.unitTier(o.data.id)), meta = vgName ? UNIT_VM[vgName] : undefined;
      let vg: THREE.Group | null = null;
      // t130: on foot, infantry hold the photo-scanned Poly Haven rifle / pistol (gun() below) instead of the low-poly Blender guns;
      // vehicles and the Aegis Beam keep their own models
      if (vgName && meta && (veh || vgName === 'gun_aegis_beam')) {
        try {
          const model = await loadGlbClone(vgName); if (!this.alive) return;
          model.rotation.y = Math.PI / 2; model.updateMatrixWorld(true); // our Blender guns face +X; camera looks down -Z
          model.traverse((x) => { x.castShadow = true; });
          if (veh) {
            const g = new THREE.Group(); g.add(model);
            const scorp = o.data.id === 'scorpion', base = scorp ? new THREE.Vector3(0, -1.0, -0.8) : new THREE.Vector3(0.05, -0.78, -1.15);
            this.vm.vehicles++; this.vm.tex.gun++;
            return swap(g, new THREE.Vector3(0, meta.barrel, -meta.tip - 0.05), base, vgName, scorp ? 4 : 1.6);
          }
          const box = new THREE.Box3().setFromObject(model);
          model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
          const L = box.max.z - box.min.z;
          vg = new THREE.Group(); vg.add(model);
          vg.userData = { len: L, h: box.max.y - box.min.y, muzzle: new THREE.Vector3(0, meta.barrel - box.min.y, -L / 2 - 0.02), gunKind: kind, textured: true };
        } catch (e) { console.warn('glb unit gun', vgName, e); }
      }
      const gm = vg ?? await gun(kind);
      // Kenney guns are chunky extruded silhouettes: flatten the profile a bit so it reads like a real rifle
      const fy = gm.userData.textured ? 1 : 0.78; gm.scale.set(1, fy, 1);
      const L = gm.userData.len as number, mz = (gm.userData.muzzle as THREE.Vector3).clone(); mz.y *= fy;
      if (gm.userData.textured) this.vm.tex.gun++;
      const g = new THREE.Group(); g.add(gm);
      if (!veh) {
        const sleeve = new THREE.Color(factionInfo(o.data.faction).color).lerp(new THREE.Color(0x4a5236), 0.7).getHex();
        const pistol = kind === 'pistol';
        const hands = fittedGunHands(kind, L, sleeve, !!(vg && vgName === 'gun_aegis_beam'));
        for (const h of hands) { g.add(h); held = (h.userData.hands as GunHands) ?? held; }
        this.vm.tex.glove++; this.vm.hands = pistol ? 1 : 2;
        g.rotation.set(0.02, 0.07, 0.03);
      }
      // sights sit a little under and right of the eye line; the stock reaches back toward the shoulder (bottom-right, like the reference M4)
      const beam = vgName === 'gun_aegis_beam' && !!vg;
      const base = veh ? new THREE.Vector3(0, -0.45 - mz.y * 1.4, -0.75) : new THREE.Vector3(pistol(kind) ? 0.1 : beam ? 0.24 : 0.17, (beam ? -0.2 : -0.1) - mz.y, -(L * 0.5) - (beam ? 0.22 : 0.12));
      if (veh) gm.scale.multiplyScalar(1.4);
      return swap(g, mz.multiplyScalar(veh ? 1.4 : 1), base, vg && vgName ? vgName : 'gun_' + kind, vgName === 'gun_aegis_beam' || kind === 'rocket' ? 2 : 0.7);
    }
  }

  private buildPools() {
    const bloonGeo = new THREE.SphereGeometry(0.62, 12, 9); bloonGeo.scale(1, 1.18, 1);
    const knot = new THREE.ConeGeometry(0.12, 0.2, 6).translate(0, -0.78, 0).rotateX(Math.PI);
    const bloonMerged = mergeGeometries([bloonGeo, knot])!;
    // t68: per-bloon InstancedMesh painted from own v3 sprite (red/blue/green/…), not one shared red albedo
    const BLOON_IDS = ['red', 'blue', 'green', 'yellow', 'pink', 'lead', 'ceramic'];
    for (const id of BLOON_IDS) {
      const mat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: enemySpriteTex(id) });
      const mesh = new THREE.InstancedMesh(bloonMerged, mat, 200);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(200 * 3), 3);
      mesh.count = 0; mesh.frustumCulled = false; this.scene.add(mesh);
      this.bloonMeshes.set(id, mesh);
    }
    // fallback mesh (unknown bloon ids) keeps red sprite + instance tint
    const bloonMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: enemySpriteTex('red') });
    this.bloonMesh = new THREE.InstancedMesh(bloonMerged.clone(), bloonMat, 200);
    const body = new THREE.SphereGeometry(0.55, 10, 8).scale(1.3, 0.7, 1).translate(0, 0.55, 0);
    const headG = new THREE.SphereGeometry(0.32, 8, 6).translate(0.75, 0.62, 0);
    const legs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 6; i++) { const lx = -0.4 + (i % 3) * 0.4, s = i < 3 ? 1 : -1; legs.push(new THREE.BoxGeometry(0.08, 0.08, 0.7).translate(lx, 0.25, s * 0.55).rotateX(s * 0.3)); }
    // t68: bug body lit with own painted v3 scavenger sprite; instanceColor tints to each bug's 2D hex
    const bugMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: enemySpriteTex('scavenger') });
    this.bugMesh = new THREE.InstancedMesh(mergeGeometries([body, headG, ...legs].map((x) => x.index ? x.toNonIndexed() : x))!, bugMat, 300);
    { this.weakCore = new THREE.InstancedMesh(weakSac(0.085), weakSacMaterial(), 300); this.weakCore.count = 0; this.weakCore.frustumCulled = false; this.weakCore.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(900).fill(1), 3); this.scene.add(this.weakCore); }
    { // t177: broken-off leg chunks lying by a crippled mob's feet (dark, charred)
      const parts = [0, 1, 2].map((i) => new THREE.BoxGeometry(0.34, 0.05, 0.06).rotateY(i * 1.1).translate(Math.cos(i * 2.1) * 0.42, 0.03, Math.sin(i * 2.1) * 0.42));
      this.weakLegs = new THREE.InstancedMesh(mergeGeometries(parts.map((x) => x.toNonIndexed()))!, new THREE.MeshLambertMaterial({ color: 0x2a160e }), 300); this.weakLegs.count = 0; this.weakLegs.frustumCulled = false; this.scene.add(this.weakLegs);
    }
    this.armas = new Armadillos(this.scene, this.touch || this.vm.quality === 'low', S, (x, y) => standH(this.g.map, x, y), (x, y, z, r, a) => { const c = this.camera.position; if ((x - c.x) ** 2 + (z - c.z) ** 2 < 80 * 80) this.impacts.puff(new THREE.Vector3(x - Math.cos(a) * 0.3 + (Math.random() - 0.5) * 0.5, y + 0.15, z - Math.sin(a) * 0.3 + (Math.random() - 0.5) * 0.5), 0xc8b08a, r * (0.8 + Math.random() * 0.5), 0.6 + Math.random() * 0.4, 0.7); }); // t269
    this.chupas = new Chupas3d(this.scene, this.touch || this.vm.quality === 'low', S, (x, y) => standH(this.g.map, x, y), (x, y, z, r, a) => { const c = this.camera.position; if ((x - c.x) ** 2 + (z - c.z) ** 2 < 70 * 70) this.impacts.puff(new THREE.Vector3(x, y + 0.1, z), 0xc8b08a, r * (0.8 + Math.random() * 0.5), 0.5 + Math.random() * 0.3, 0.6); void a; }); // t289
    this.wormKings = new WormKings(this.scene, this.touch || this.vm.quality === 'low', S, (x, z) => standH(this.g.map, x / S, z / S)); this.wormKings.fx = (k, x, y, z, r) => { const c = this.camera.position; if ((x - c.x) ** 2 + (z - c.z) ** 2 < 90 * 90) this.atk.fxs.king(k, x, y, z, r); }; // t266
    this.wormSwarm = new WormSwarm3D(this.scene, this.touch || this.vm.quality === 'low');
    // troops: capsule body + helmet visor (t64: cloth-tint material so distant troops still read textured)
    const ub = new THREE.CapsuleGeometry(0.32, 0.9, 4, 10).translate(0, 0.78, 0), uh = new THREE.BoxGeometry(0.34, 0.14, 0.22).translate(0.2, 1.4, 0);
    const shoulder = new THREE.BoxGeometry(0.7, 0.18, 0.35).translate(0, 1.25, 0);
    const um = (matOf('cloth') as THREE.MeshStandardMaterial).clone(); // t219: no vertexColors: this body has none, so it came out black (instance colours need no flag)
    this.unitMesh = new THREE.InstancedMesh(mergeGeometries([ub.toNonIndexed(), uh.toNonIndexed(), shoulder.toNonIndexed()])!, um, 300);
    this.shotFx = new ShotFx(this.scene, this.fewFx);
    this.vfx = new Vfx3D(this.scene, !this.gfx.on.particles ? 'low' : this.vm.quality, this.touch); this.impacts.fx = this.sparks.fx = this.smoke.fx = this.vfx; this.vfx.floor = (x, z) => standH(this.g.map, x / S, z / S); if (this.ocean) this.vfx.sea = this.ocean.level;
    void this.vfx.sheets.then(() => { if (this.alive && !this.ctxLost) for (const t of [SHEETS.a.value, SHEETS.b.value]) if (t) this.renderer.initTexture(t); }); // t292: on the graphics card before the first blast
    this.atk = new Attacks3d(new AttackFx(this.vfx, (x, y, z, c, n, s) => this.burst(x, y, z, c, n, s), (x, z) => standH(this.g.map, x / S, z / S), S), (e, L) => this.preyOf(e, L)); // t257
    this.g.combatFx ??= new CombatQueue();
    this.fxCombatCur = this.g.combatFx.seq;
    this.shotFx.vfx = this.vfx;
    this.shotFx.onStart = (p, at, toward) => {
      const from = this.shotFrom(p.origin.x, p.origin.y);
      if (from?.own || at.distanceToSquared(this.camera.position) > 140 * 140) return; // own gun: the existing viewmodel star flash
      this.vfx.muzzle(at, toward, p.o.kind === 'laser' ? '#ff4545' : p.o.kind === 'rail' ? '#7ec8ff' : p.o.kind === 'tesla' ? '#9fe7ff' : '#ffd784', p.o.kind === 'shell' || p.o.kind === 'missile' || p.o.kind === 'rocket');
    };
    this.bitMesh = new THREE.InstancedMesh(chipGeo(), new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0, flatShading: true }), 500);
    for (const m of [this.bloonMesh, this.bugMesh, this.unitMesh, this.bitMesh]) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
    // t45 acid: glowing green vial / jet / canister bodies + flat corrosive puddles
    this.acidMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), new THREE.MeshBasicMaterial({ color: 0x8cff3a }), 200);
    this.poolMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.6, depthWrite: false }), 48); this.poolMesh.setColorAt(0, POOL_C.acid);
    // Cute 3D hovering bee drones (yellow plump body + dark stripes/head + fluttering white wings)
    const beeBodyGeo = new THREE.SphereGeometry(0.18, 10, 8); beeBodyGeo.scale(1.35, 0.92, 0.92);
    this.beeBodyMesh = new THREE.InstancedMesh(beeBodyGeo, new THREE.MeshLambertMaterial({ color: 0xffce1c, emissive: 0x4a3400 }), 200);
    const s1 = new THREE.CylinderGeometry(0.168, 0.168, 0.06, 10).rotateZ(Math.PI / 2).translate(-0.07, 0, 0);
    const s2 = new THREE.CylinderGeometry(0.168, 0.168, 0.06, 10).rotateZ(Math.PI / 2).translate(0.06, 0, 0);
    const hd = new THREE.SphereGeometry(0.105, 8, 6).translate(0.22, 0.02, 0);
    this.beeStripeMesh = new THREE.InstancedMesh(mergeGeometries([s1.toNonIndexed(), s2.toNonIndexed(), hd.toNonIndexed()])!, new THREE.MeshLambertMaterial({ color: 0x181410 }), 200);
    const wGeo = new THREE.PlaneGeometry(0.20, 0.28); wGeo.rotateX(-Math.PI / 2);
    this.beeWingMesh = new THREE.InstancedMesh(wGeo, new THREE.MeshBasicMaterial({ color: 0xf0f8ff, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }), 400);
    if (solidGlb('bug_bee')) void loadGlbParts('bug_bee').then(([q]) => { if (!q || !this.alive) return; const old = this.beeBodyMesh; this.beeBodyMesh = new THREE.InstancedMesh(q.geometry, q.material, 200); this.beeBodyMesh.count = 0; this.beeBodyMesh.frustumCulled = false; this.scene.remove(old); this.scene.add(this.beeBodyMesh); this.beeTwin = true; }).catch(() => {}); // t253: a real bee, its wings beat in the shader
    for (const m of [this.acidMesh, this.poolMesh, this.beeBodyMesh, this.beeStripeMesh, this.beeWingMesh]) { m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    for (const m of [this.bloonMesh, this.bugMesh, this.unitMesh, this.bitMesh]) { m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    // t71: swap procedural bloon/bug geos for Blender GLBs when ready (keep pools usable immediately)
    void this.upgradeEnemyGlbs();
    this.deathParts = new FpDeaths(this.scene, this.fewFx ? DEATH_TUNE.caps3d[1] : DEATH_TUNE.caps3d[0]);
    this.deathParts.phys = this.phys;
  }
  /** t76: load each enemy's own Blender GLB. Common bloons/bugs -> instanced multi-material sets; bosses/blimps/flyer -> clone templates. */
  private beeTwin = false;
  private met = new Set<string>(); private meet = new Map<string, () => void>();
  /** t253: an enemy's painted model is fetched when the first of its kind shows up (until then, and while it downloads, the sculpted one stands in).
   *  Bosses have only a rough stand-in, so theirs come by themselves, one after the other, once the player has settled in. */
  private firstMet(id: string, by = 0) { return this.met.has(id) ? Promise.resolve() : new Promise<void>((f) => { this.meet.set(id, f); if (by) setTimeout(f, by); }); }
  private async upgradeEnemyGlbs() {
    let bosses = 0; const isBossType = (id: string) => id === 'moab' || id === 'gargoyle' || id === 'bile_titan' || id === 'bramble' || id.startsWith('boss_');
    await Promise.all(Object.entries(ENEMY_GLB).map(async ([id, glb]) => {
      try {
        if (isBossType(id)) {
          if (isSolid(glb)) await this.firstMet(id, 12000 + 2500 * bosses++); if (!this.alive) return;
          const tpl = await loadGlbClone(glb); if (!this.alive) return; if (id !== 'boss_weaver') seat(tpl); /* t257: the Weaver is built of joints; seated, her arms, legs and head stayed behind when she moved */ if (id === 'boss_dreadnought') tpl.traverse((q) => { if (q instanceof THREE.Mesh) giantCut(q.geometry); }); if (BODY[id]?.byLine) tpl.traverse((q) => { if (q instanceof THREE.Mesh) markParts(q.geometry, id); }); // t293
          this.bossTpl.set(id, tpl); tpl.updateMatrixWorld(true);
          if (FAR_LOD_ON && this.vm.quality === 'high' && !this.bossFar.has(id)) { this.bossFar.set(id, null); const key = glb.startsWith('solid/') ? glb.slice(6) : ''; if (key) void lightBossGeometries(key, seat, id === 'boss_dreadnought').then((gs) => { if (gs && BODY[id]?.byLine) for (const q of gs) markParts(q, id); if (gs) this.bossFar.set(id, gs); }); else if (id === 'moab') { const ms: THREE.Mesh[] = []; tpl.traverse((q) => { if ((q as THREE.Mesh).isMesh) ms.push(q as THREE.Mesh); }); void Promise.all(ms.map((q) => simplifyGeometry(q.geometry, 0.45))).then((gs) => { if (gs.every((g) => g)) this.bossFar.set(id, gs as THREE.BufferGeometry[]); }); } } // P2
          { const ps: { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4 }[] = []; tpl.traverse((q) => { if (q instanceof THREE.Mesh) ps.push({ geometry: q.geometry, matrix: q.matrixWorld.clone() }); }); this.bossLimbs.set(id, findLimbs(ps)); }
        } else {
          const sk = this.undead ? UNDEAD[id] : undefined; // t133: El Morro at night: the hive comes as the Hollow Garrison
          const src = sk ? sk.glb : glb, made = isCreature(src), weak = made && this.vm.quality !== 'high'; // weak devices: the light meshes everywhere
          for (const early of skinPending(src) ? [true, false] : [false]) { // t207: the sculpted stand-in first, then the skin
          if (!early && skinPending(src)) await this.firstMet(id);
          const raw = await loadGlbParts(early ? src + '@sc' : weak ? src + '@lo' : src); if (!this.alive || !raw.length) return;
          const ud = sk ? undeadParts(raw, sk) : null, parts = ud ? ud.parts : raw;
          const cap = glb.startsWith('bloon_') ? 200 : 300;
          const gait = sk ? 'biped' : WALK_GLB[glb];
          for (const p of parts) markParts(p.geometry, id, !!sk); // t293
          const near = this.enemyParts(parts, cap, gait, made && gait === 'biped', id === 'hunter' && !sk ? 2 : undefined);
          let eyes: THREE.InstancedMesh | undefined;
          if (ud) { eyes = new THREE.InstancedMesh(ud.eyes, eyeMaterial(), cap); eyes.count = 0; eyes.frustumCulled = false; this.scene.add(eyes); }
          let top = 0.1; for (const p of parts) { p.geometry.computeBoundingBox(); top = Math.max(top, p.geometry.boundingBox!.max.y); }
          let far: { parts: THREE.InstancedMesh[]; n: number; atk?: THREE.InstancedBufferAttribute; gait?: THREE.InstancedBufferAttribute; step?: THREE.InstancedBufferAttribute; walk: THREE.InstancedBufferAttribute; cripple: THREE.InstancedBufferAttribute } | undefined;
          if (made && !weak && gait && !early) {
            const lo = await loadGlbParts(src + '@lo'); if (!this.alive) return;
            const lp = sk ? undeadParts(lo, sk).parts : lo; for (const p of lp) markParts(p.geometry, id, !!sk); const f = this.enemyParts(lp, cap, gait, gait === 'biped', id === 'hunter' && !sk ? 2 : undefined); far = { parts: f.meshes, n: 0, atk: f.atk, walk: f.walk!, cripple: f.cripple!, gait: f.on, step: f.step };
          }
          { const old = this.enemySets.get(id); if (old) { this.dropMeshes(old.parts); if (old.eyes) this.dropMeshes([old.eyes]); if (old.far) this.dropMeshes(old.far.parts); } }
          for (const im of [...near.meshes, ...(far?.parts ?? [])]) ((im.material as THREE.Material).userData.goreU as { value: THREE.Color } | undefined)?.value.setHex(goreOf(id));
          let bloonFar: { parts: THREE.InstancedMesh[]; n: number } | undefined;
          if (FAR_LOD_ON && glb.startsWith('bloon_') && glb !== 'bloon_moab' && this.vm.quality === 'high') { // P2: balloons far from the eye
            const parts: THREE.InstancedMesh[] = [];
            for (const im of near.meshes) { const g = await simplifyGeometry(im.geometry, 0.4); if (!g) break; const fm = new THREE.InstancedMesh(g, im.material, cap); fm.count = 0; fm.visible = false; fm.frustumCulled = false; fm.castShadow = im.castShadow; fm.receiveShadow = im.receiveShadow; fm.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); parts.push(fm); }
            if (parts.length === near.meshes.length) { for (const fm of parts) this.scene.add(fm); bloonFar = { parts, n: 0 }; } else for (const fm of parts) fm.geometry.dispose();
          }
          this.enemySets.set(id, { parts: near.meshes, n: 0, cap, glb: src, atk: near.atk, box: near.box, walk: near.walk, biped: gait === 'biped', skin: ud && sk ? { scale: ud.scale, lean: sk.lean, wide: sk.wide ?? 1 } : undefined, eyes, top, limbs: findLimbs(parts), cripple: near.cripple, far: far ?? (bloonFar as typeof far), skel: parts.some((q) => !!q.geometry.userData.rig), gait: near.on, step: near.step });
          if (early) continue;
          if (!sk && id in BUG_FALL && parts.length === 1) (this.bugs3d ??= new BugFalls3d(this.scene, S, (x, y) => standH(this.g.map, x, y), this.renderer.shadowMap.enabled)).learn(id, parts[0].geometry, parts[0].material as THREE.Material); // t292
          if (sk) this.vm.undead = (this.vm.undead ?? 0) + 1;
          if (gait) this.vm.walk.sets++;
          }
        }
        this.vm.towers3d['glb_' + glb] = 1;
      } catch (err) { console.warn('glb enemy', glb, err); }
    }));
  }
  /** P2: a boss far from the eye shows the light copy of its model; its shadows use it too. */
  private bossLod(e: Enemy, m: THREE.Group, id: string, x: number, z: number) {
    const gs = this.bossFar.get(id); if (!gs) return; const c = this.camera.position, d2 = (x - c.x) ** 2 + (z - c.z) ** 2, was = this.farWas.has(e), size = m.userData.size as { x: number; h: number } | undefined, big = Math.max(size?.x ?? 0, size?.h ?? 0) * Math.abs(m.scale.y), zoom = Math.max(1, 0.7 / Math.tan((this.camera.fov * Math.PI) / 360)); const lim = Math.max(was ? BOSS_FAR.far - BOSS_FAR.back : BOSS_FAR.far, big * (was ? 4.5 : 5)) * zoom, on = e !== this.obj && d2 > lim * lim;
    if (on) this.farWas.add(e); else this.farWas.delete(e);
    let list = m.userData.lodPair as [THREE.Mesh, THREE.BufferGeometry, THREE.BufferGeometry][] | undefined;
    if (!list) { const ms: THREE.Mesh[] = []; m.traverse((q) => { if ((q as THREE.Mesh).isMesh) ms.push(q as THREE.Mesh); }); if (ms.length !== gs.length) { this.bossFar.set(id, null); return; } list = m.userData.lodPair = ms.map((q, i) => [q, q.geometry, gs[i]] as [THREE.Mesh, THREE.BufferGeometry, THREE.BufferGeometry]); }
    for (const [q, near, far] of list) { const want = on ? far : near; if (q.geometry !== want) q.geometry = want; }
  }
  private dropMeshes(ms: THREE.InstancedMesh[]) { for (const m of ms) { this.scene.remove(m); m.geometry.dispose(); m.dispose(); } }
  /** One InstancedMesh per part, with the per-enemy walk phase / broken-legs attributes. */
  private enemyParts(parts: GlbPart[], cap: number, gait: 'many' | 'biped' | undefined, soldier: boolean, kind?: BodyKind) {
    const box = gait ? walkBox(parts.map((p) => p.geometry)) : null; // t108: legged bugs walk
    const at1 = (v: number) => new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(v), 1), walk = gait ? at1(0) : undefined, cripple = gait ? at1(0) : undefined, on = soldier ? at1(1) : undefined, step = soldier ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : undefined;
    const atk = gait ? new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4) : undefined; if (atk) for (let i = 0; i < cap; i++) setBend(atk, i, null); // t257
    const meshes = parts.map((p) => {
      if (atk) p.geometry.setAttribute('aAtk', atk); if (walk) p.geometry.setAttribute('aWalk', walk); if (cripple) p.geometry.setAttribute('aCripple', cripple); if (on) p.geometry.setAttribute('aGait', on); if (step) p.geometry.setAttribute('aStep', step);
      const im = new THREE.InstancedMesh(p.geometry, gait ? walkMaterial(p.material, box!, gait === 'biped', kind) : p.material, cap); im.count = 0; im.frustumCulled = false; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      if (p.material.userData.creature) { im.castShadow = true; im.receiveShadow = true; im.customDepthMaterial = depthFor(p.geometry, (im.material as THREE.Material).userData.bend as Bend | undefined); } else if (!gait && !p.material.transparent) im.castShadow = true; // the balloons
      this.scene.add(im); return im;
    });
    return { meshes, walk, cripple, on, step, atk, box: box ?? undefined };
  }
  /** t207: the model for a soldier of this type and tier. While a new tier downloads they keep wearing the one they had; the next tier is fetched ahead. */
  private troopSet(id: string, glb: string): TroopSet | null {
    const set = this.troopSets.get(glb), t0 = this.troopAsk.get(glb); if (t0 == null) { this.troopAsk.set(glb, performance.now()); this.requestUnitGlb(glb, false); }
    if (set) { const next = unitGlb(id, +glb.slice(-1) + 1); if (next && next !== glb && performance.now() - (t0 ?? 0) > 6000) this.requestUnitGlb(next, false); return set; }
    for (const [k, v] of this.troopSets) if (k.startsWith(`unit_${id}_`)) return v;
    return null;
  }
  private troopAsk = new Map<string, number>();
  /** t77: lazily load one Vanguard troop GLB (infantry -> instanced parts, vehicles -> clone template). */
  private requestUnitGlb(glb: string, vehicle: boolean) {
    if (this.unitGlbReq.has(glb)) return; this.unitGlbReq.add(glb);
    void (async () => {
      try {
        if (vehicle) {
          let tpl: THREE.Group = await loadGlbClone(glb); if (!this.alive) return;
          if (glb.startsWith('solid/bulwark')) { tpl.scale.setScalar(0.87); tpl = new THREE.Group().add(tpl); } // the Scorpion is a smaller tank
          tpl.traverse((x) => { x.castShadow = true; }); this.vehTpl.set(glb, tpl);
        } else {
          const made = isCreature(glb), cap = 300, mk = async (name: string): Promise<TroopLod | null> => {
            const parts = await loadGlbParts(name); if (!this.alive || !parts.length) return null;
            const walk = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1), gait = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1), step = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4);
            return { n: 0, walk, gait, step, skel: parts.some((q) => !!q.geometry.userData.rig), parts: parts.map((p) => {
              const geo = made ? p.geometry.clone() : p.geometry; if (made) { geo.setAttribute('aWalk', walk); geo.setAttribute('aGait', gait); geo.setAttribute('aStep', step); }
              const im = new THREE.InstancedMesh(geo, p.material, cap); im.count = 0; im.frustumCulled = false; im.castShadow = !p.material.transparent; if (made && im.castShadow) { im.receiveShadow = true; im.customDepthMaterial = depthFor(geo); } this.scene.add(im); return im;
            }) };
          };
          if (skinPending(glb) && ![...this.troopSets.keys()].some((k) => k.startsWith(glb.slice(0, -1)))) { const s = await mk(glb + '@sc'); if (s && !this.troopSets.has(glb)) this.troopSets.set(glb, { ...s, far: null, cap }); } // t207: something to look at until the skin is here
          const near = await mk(made && this.vm.quality !== 'high' ? glb + '@lo' : glb); if (!near) return;
          const far = made && this.vm.quality === 'high' ? await mk(glb + '@lo') : null; if (!this.alive) return;
          { const old = this.troopSets.get(glb); if (old) this.dropMeshes(old.parts); } this.troopSets.set(glb, { ...near, far, cap });
        }
        this.vm.unitGlbLoaded.push(glb); this.vm.towers3d['glb_' + glb] = 1;
      } catch (err) { console.warn('glb unit', glb, err); }
    })();
  }
  // ------------------------------------------------------------------ t217 The Weaver
  private webs3d: Webs3d | null = null; private webEl: HTMLElement | null = null; private weaverV = new WeakMap<Enemy, { x: number; y: number; ph: number; v: number }>();
  /** Walk from the ground really covered, arm out while a web leaves it, and the weak spot kept on a moving knee. */
  private weaver(e: Enemy, m: THREE.Group, k: number, dt: number) {
    let w = this.weaverV.get(e); if (!w) this.weaverV.set(e, w = { x: e.x, y: e.y, ph: 0, v: 0 });
    const d = Math.min(2, Math.hypot(e.x - w.x, e.y - w.y) * S), v = d / Math.max(1e-3, dt); w.x = e.x; w.y = e.y; if (!this.g.paused && dt > 0) { w.v += (v - w.v) * Math.min(1, dt * 6); w.ph += (d / (k * (1.5 + Math.min(1, w.v / 7) * 0.9))) * Math.PI * 2; }
    const lg = this.eAnim.get(e)?.lunge ?? 0, c = Math.max(0, e.castT) / 0.55;
    poseWeaver(m, { ph: w.ph, g: Math.min(1, w.v / 0.8), run: Math.min(1, Math.max(0, w.v - 4.5) / 3), t: this.g.time + e.uid, cast: Math.sin(Math.min(1, c * 1.6) * Math.PI * 0.5), bite: e.act ? 0 : Math.sin(Math.min(1, lg / ENEMY_FEEL.lungeDur) * Math.PI) }); { const tk = this.atk.now; if (tk) weaverStrike(m, tk.k, tk.p, tk.side, tk.coil); } // t257
    m.updateMatrixWorld(true); const n = m.userData.nodes as Record<string, THREE.Object3D> | undefined; if (!n) return;
    let at = this.weakAt.get(e); if (!at) this.weakAt.set(e, at = new THREE.Vector3()); const knee = n[`shin${e.uid % 2}`]; if (knee) knee.getWorldPosition(at);
  }
  // ------------------------------------------------------------------ t244 Bramblehead
  /** t255 */ private shells3d: Shells3d | null = null; /** t256: what rescue.ts is shown at the end of a timed match */ private upRun: RescueRun | null = null;
  private shade: MobShade | null = null; private shapes = new Map<string, [number, number]>(); /** half the length and width of a mob, m: its model's, else its hit circle's */
  private shapeOf(e: Enemy, k: number): [number, number] {
    if (e.data.roller) { const c = this.armas.curl(e), b = e.ov.brute ? 1.6 : 1; return [(1.1 - 0.5 * c) * b, 0.6 * b]; } // t269
    if (e.data.prowler) return [0.85, 0.42]; // t289
    if (e.data.drake) return [4, 5.5]; if (e.data.wyrm) { const q = WYRMS[e.data.id].k; return [q * 0.35, q * 0.5]; } // t272
    if (e.data.mirror) return [0.42, 0.34]; // t270
    const id = e.data.id, set = this.enemySets.get(id), tpl = this.bossTpl.get(id), key = set?.glb ?? (tpl ? id : ''); let q = this.shapes.get(key);
    if (!q && key) { const b = new THREE.Box3(), s = new THREE.Vector3(); if (tpl) b.setFromObject(tpl); else for (const m of set!.parts) { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); b.union(m.geometry.boundingBox!); } b.getSize(s); this.shapes.set(key, q = [s.x * 0.48, s.z * 0.42]); } // (legs and tips reach further than the dark does)
    const r = enemyR(e); return q ? [Math.max(0.25, q[0] * k), Math.max(0.22, q[1] * k)] : [r, r * 0.8];
  }
  /** Phones and Low have no sun shadows: every mob gets a patch on the ground instead (mobShade.ts). */
  private prints3: Tracks3d | null = null; private steps3: StepDust | null = null;
  /** t277: how high a flyer hangs, metres */
  private flyAt(o: Enemy | Unit) { if (o instanceof Unit) return this.airOf(o); const gh = standH(this.g.map, o.x, o.y); return o.ov.alt ?? (o.data.drake ? gh + o.drgH + 3.9 : o.data.wyrm ? gh + WYRMS[o.data.id].airM : this.ey(o)); }
  private syncShade(me: unknown) {
    const sunny = this.renderer.shadowMap.enabled; const g = this.g, h = (x: number, z: number) => standH(g.map, x / S, z / S), sh = (this.shade ??= new MobShade(this.scene, g.light === 'night' ? 0.42 : 0.68)); sh.begin(this.sunDir);
    if (sunny) { // t277: the sun's own shadows reach 20 m: what flies further off (dragons, blimps, balloons, helicopters) still gets its dark on the ground, so you can tell where it is
      const f = this.sun.target.position, out = (x: number, z: number, up: number) => { const k = up / Math.max(0.35, this.sunDir.y); return Math.hypot(x - this.sunDir.x * k - f.x, z - this.sunDir.z * k - f.z) > SH_R - 1; };
      for (const L of [g.enemies, g.allies]) for (const e of L) { const d = e.data, bloon = d.family === 'bloon'; if (!e.alive || (e === me && !this.third) || !(bloon || d.air || d.drake || d.wyrm || e.ov.alt != null)) continue; const x = e.x * S, z = e.y * S, gh = standH(g.map, e.x, e.y), up = this.flyAt(e) - gh; if (up < 0.6 || !out(x, z, up)) continue; const m = this.bossModels.get(e), [hl, hw] = this.shapeOf(e, m ? m.scale.x : bloon ? (enemyR(e) / 0.62) * 0.95 : 1); sh.put({ x, z, up, ang: e.ang, hl, hw }, h); }
      for (const u of g.units) if (u.alive && u.data.flies && u !== me) { const x = u.x * S, z = u.y * S, up = this.airOf(u) - standH(g.map, u.x, u.y); if (up > 0.6 && out(x, z, up)) sh.put({ x, z, up, ang: 0, hl: 2.8, hw: 2.8 }, h); }
      sh.end(); return;
    }
    for (const e of g.allies.length ? [...g.enemies, ...g.allies] : g.enemies) {
      if (!e.alive || (e === me && (!this.third || this.hideMe)) || e.data.ship) continue; const d = e.data, x = e.x * S, z = e.y * S, gh = standH(g.map, e.x, e.y), bloon = d.family === 'bloon', m = this.bossModels.get(e), big = !!(d.boss || d.id === 'moab' || d.id === 'bramble' || d.air);
      if (d.nest) { sh.put({ x, z, up: 0, ang: 0, hl: 3, hw: 3 }, h); continue; }
      if (d.vine === 'wall') { sh.put({ x, z, up: 0, ang: e.ang + Math.PI / 2, hl: e.hunt ? 1.2 : 3, hw: 0.8 }, h); continue; }
      const k = m ? m.scale.x : bloon ? (enemyR(e) / 0.62) * 0.95 : big ? bossK(d) : Math.max(0.6, d.radius * SZ * 1.6) * (e.ov.brute ? SURV.bruteScale : 1), [hl, hw] = this.shapeOf(e, k);
      const fl = !!(d.drake || d.wyrm), air = bloon || d.air || !!d.vine || fl, y = m ? m.position.y : fl ? this.flyAt(e) : air ? this.ey(e) : gh; sh.put({ x, z, up: Math.max(0, y - gh - (air ? hw * 0.8 : 0)), ang: e.ang, hl, hw }, h);
    }
    if (this.bugs3d?.n) for (const q of this.bugs3d.shades()) sh.put({ ...q, up: 0 }, h); // t292
    sh.end();
  }
  /** t265 */ private mender3d: Mender3d | null = null; /** t300 */ private dig3: Dig3d | null = null;
  private nests3d: Nests3d | null = null; private nestList: Enemy[] = []; /** t251: seconds to the next puff from a blimp that is badly hurt */ private smokeT = 0;
  private rift3d: Rift3d | null = null; private riftFx: RiftFx = { puff: (x, y, z, c, size, life, rise) => this.impacts.puff(new THREE.Vector3(x, y, z), c, size, life, rise), burst: (x, y, z, c, n, sz) => this.burst(x, y, z, c, n, sz) }; // t246
  private vines3d: Vines3d | null = null; private vWalls: VWall[] = []; private vBombs: VBomb[] = []; private vHit = new WeakMap<Enemy, { hp: number; at: number }>();
  /** Seconds since a barrier last lost health. */
  private vineHit(e: Enemy) { let q = this.vHit.get(e); if (!q) this.vHit.set(e, q = { hp: e.hp, at: -99 }); if (e.hp < q.hp - 0.5) q.at = this.g.time; q.hp = e.hp; return this.g.time - q.at; }
  /** t245: how high (m above sea level) its tail hangs: it floats, gliding over steps and bumps instead of following every one. */
  private hoverAt = new WeakMap<Enemy, number>(); /** t246: a trooper striding (1) or standing (0) */ private riftGo = new WeakMap<Enemy, number>();
  private hover(e: Enemy, gh: number, dt: number) {
    const was = this.hoverAt.get(e), to = gh + VINE.hoverM, y = was == null || Math.abs(was - to) > 6 ? to : Math.max(gh + VINE.hoverM * 0.45, was + (to - was) * Math.min(1, dt * 3.5)); this.hoverAt.set(e, y);
    const t = this.g.time + e.uid * 1.7; return y + Math.sin(t * 1.5) * 0.16 + Math.sin(t * 2.7) * 0.05;
  }
  private bramble(e: Enemy, m: THREE.Group, dt: number) {
    let w = this.weaverV.get(e); if (!w) this.weaverV.set(e, w = { x: e.x, y: e.y, ph: 0, v: 0 });
    const v = Math.min(12, (Math.hypot(e.x - w.x, e.y - w.y) * S) / Math.max(1e-3, dt)); w.x = e.x; w.y = e.y; if (!this.g.paused && dt > 0) w.v += (v - w.v) * Math.min(1, dt * 6);
    const lg = this.eAnim.get(e)?.lunge ?? 0; poseBramble(m, { t: this.g.time + e.uid, go: Math.min(1, w.v / 5), bite: e.act ? 0 : Math.sin(Math.min(1, lg / ENEMY_FEEL.lungeDur) * Math.PI), whip: this.atk.now?.k === 'arms' ? brambleWhip(this.atk.now.p, this.atk.now.side, this.atk.now.coil) : undefined, toss: Math.sin(Math.min(1, Math.max(0, e.tossT) / 0.7) * Math.PI), cast: Math.sin(Math.min(1, Math.max(0, e.castT) / 0.55) * Math.PI) });
    m.updateMatrixWorld(true); const R0 = m.getObjectByName('fore0'), hand = m.getObjectByName(!R0 || !(e.gone & LIMB_BIT[armSide(R0)]) ? 'hand0' : !(e.gone & LIMB_BIT[1 - armSide(R0)]) ? 'hand1' : 'hand2'); if (!hand) return; let at = this.weakAt.get(e); if (!at) this.weakAt.set(e, at = new THREE.Vector3()); hand.getWorldPosition(at);
  }
  /** Where the silk leaves it: the left hand of its model, or chest height when that isn't drawn. */
  private webHand(e: Enemy, out: THREE.Vector3) {
    const n = this.bossModels.get(e)?.userData.nodes as Record<string, THREE.Object3D> | undefined; if (n?.hand1) n.hand1.getWorldPosition(out); else out.set(e.x * S, standH(this.g.map, e.x, e.y) + 2.4, e.y * S);
  }
  /** t289: a Chupacabra is about to spring at you: step aside. Or he drinks from you: red from the edges, how far you are with shooting him off, and how to get free. */
  private biteEl: HTMLDivElement | null = null;
  private biteNote(e: Enemy | null) {
    if (!e && !this.biteEl) return; if (!this.biteEl) { const el = this.biteEl = document.createElement('div'); el.id = 'ps-bite'; el.innerHTML = '<b></b><i><u></u></i>'; this.root.appendChild(el); }
    const el = this.biteEl; el.classList.toggle('on', !!e); if (!e) return; el.classList.toggle('calm', !!this.g.reduceFlash); el.classList.toggle('guest', this.g.isClient); const now = e.chu!.s === 'drain'; el.classList.toggle('warn', !now); el.querySelector('b')!.textContent = now ? '🩸 DRAINED · hurt the Chupacabra to get free' : '🩸 A Chupacabra is about to leap at you · step aside'; (el.querySelector('u') as HTMLElement).style.width = `${Math.round(100 * Math.min(1, e.chu!.took / (e.maxHp * CHUPA.letGo)))}%`;
  }
  /** Caught yourself: silk over the edges of the view and how to get free. */
  private webNote() {
    const o = this.obj, bit = !(o instanceof Enemy) && !this.spec ? this.g.chupas.holds(o) : null, on = !(o instanceof Enemy) && !this.spec && !!this.g.webs.hold(o); this.biteNote(bit ?? (o instanceof Enemy || this.spec ? null : this.g.chupas.after(o))); if (!on && !this.webEl) return;
    if (!this.webEl) {
      const el = this.webEl = document.createElement('div'); el.id = 'ps-web'; let s = '';
      for (const [x, y, sx, sy] of [[0, 0, 1, 1], [100, 0, -1, 1], [0, 100, 1, -1], [100, 100, -1, -1]]) { const p = (a: number, r: number) => `${(x + sx * Math.cos(a) * r).toFixed(1)} ${(y + sy * Math.sin(a) * r).toFixed(1)}`, A = [0, 0.39, 0.78, 1.18, 1.57]; for (const a of A) s += `M${x} ${y}L${p(a, 34)}`; for (const r of [9, 17, 25, 32]) for (let i = 0; i < 4; i++) s += `M${p(A[i], r)}Q${p((A[i] + A[i + 1]) / 2, r * 0.86)} ${p(A[i + 1], r)}`; }
      el.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><path d="${s}"/></svg><b></b>`; this.root.appendChild(el);
    }
    this.webEl.classList.toggle('on', on); if (on) this.webEl.querySelector('b')!.textContent = `🕸 WEBBED · ${o instanceof Unit && o.mel ? 'swing your sword to cut free' : 'hurt the Weaver to snap it'}`;
  }
  /** t237: boulders still in a giant's hand (drawn with the thrown ones, one frame later) */
  private held: Lob[] = []; private blows = new WeakMap<Enemy, number>();
  /** t237: the Zombie Dreadnought throws, smashes and swings with its own arms (giant.ts). */
  private giant(e: Enemy, m: THREE.Group, k: number, dt: number) {
    const pw = this.ov2?.powers, thr = pw ? pw.throwing(e) : -1, w = pw?.warns.find((q) => q.e === e); let b = this.blows.get(e) ?? -1;
    if (w && w.t > 0) b = 1 - w.t / w.dur; else if (b >= 0) { b = Math.max(b, 1) + (this.g.paused ? 0 : dt); if (b > 1.75) b = -1; } this.blows.set(e, b);
    const lg = this.eAnim.get(e)?.lunge ?? 0, tk = this.atk.now, p = tk?.k === 'club' && thr < 0 && b < 0 ? clubPose(tk.p, tk.coil) : giantPose(thr, b, e.act ? 0 : Math.sin(Math.min(1, lg / ENEMY_FEEL.lungeDur) * Math.PI)); (m.userData.arm as THREE.Vector4).set(p.sh, p.el, p.csh, p.cel); m.rotation.z += p.lean;
    if (thr < 0.16 || thr >= THROW.at) return;
    const h = giantHand(p, ROCK_K * 0.85 / k), up = Math.min(1, (thr - 0.16) / 0.24), a = -m.rotation.y, ca = Math.cos(a), sa = Math.sin(a), y = h[1] * k;
    this.held.push({ id: -e.uid, k: 'rock', x: (m.position.x + (ca * h[0] - sa * h[2]) * k) / S, y: (m.position.z + (sa * h[0] + ca * h[2]) * k) / S, z: m.position.y + (-1.2 + (y + 1.2) * up * up), vx: ca, vy: sa, vz: 0, t: 0 });
  }
  private bossModel(e: Enemy): THREE.Group {
    let m = this.bossModels.get(e);
    const tpl = this.bossTpl.get(e.data.id);
    if (m && (m.userData.glb || !tpl)) return m;
    if (m) { this.scene.remove(m); this.bossModels.delete(e); } // procedural placeholder -> GLB now loaded
    if (tpl) {
      m = new THREE.Group(); const c = tpl.clone(true); m.add(c); m.userData.glb = ENEMY_GLB[e.data.id]; { const q = (tpl.userData.size ??= boxOf(tpl)) as { x: number; h: number }; m.userData.size = q; }
      const gait = WALK_GLB[m.userData.glb as string];
      if (gait) { // t108: own leg-warp materials per boss (phase uniform)
        const ms: THREE.Mesh[] = []; c.updateMatrixWorld(true); c.traverse((o) => { if ((o as THREE.Mesh).isMesh) ms.push(o as THREE.Mesh); });
        const box = walkBox(ms.map((x) => x.geometry.clone().applyMatrix4(x.matrixWorld))), us: { value: number }[] = [], bends: Bend[] = (m.userData.bends = []);
        for (const x of ms) { const wm = walkMaterial(Array.isArray(x.material) ? x.material[0] : x.material, box, gait === 'biped'); x.material = wm; us.push(wm.userData.walkU); if (wm.userData.bend) bends.push(wm.userData.bend as Bend); if (wm.userData.goneU) { ((m.userData.gones ??= []) as { value: number }[]).push(wm.userData.goneU as { value: number }); (wm.userData.goreU as { value: THREE.Color }).value.setHex(goreOf(e.data.id)); } if (e.data.id === 'boss_dreadnought') giantArms(wm, (m.userData.arm ??= new THREE.Vector4()) as THREE.Vector4); }
        m.userData.walkU = us; m.userData.biped = gait === 'biped'; this.vm.walk.bosses++;
      }
      this.scene.add(m); this.bossModels.set(e, m); return m;
    }
    m = new THREE.Group(); const col = enemyCol(e) || (BOSS_COL[e.data.id] ?? 0x8a3fd8);
    if (e.data.family === 'bloon' || e.data.air) { // blimp
      m.add(new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10).scale(1.9, 0.85, 0.85), lam(col)));
      for (const s of [-1, 1]) m.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.9), lam(0x222838)), -1.6, 0, s * 0.6));
      m.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.9, 0.06), lam(0x222838)), -1.6, 0.4, 0));
    } else { // armoured boss bug
      m.add(new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10).scale(1.5, 0.75, 1.1), lam(col)));
      m.add(at(new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), lam(0x2a2a2a)), 1.4, 0.15, 0));
      for (let i = 0; i < 6; i++) { const lx = -0.7 + (i % 3) * 0.7, s = i < 3 ? 1 : -1; m.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 1.3), lam(0x222222)), lx, -0.45, s * 1.0)); }
    }
    this.scene.add(m); this.bossModels.set(e, m); return m;
  }
  /** t136: a tier-0 model of tower `id` with no Tower behind it (the first-person build ghost), scaled like a placed one. */
  private protoModel(id: string): THREE.Object3D {
    const root = new THREE.Group(), glb = towerGlb(id, 0);
    root.scale.setScalar(towerById(id).tiers[0].visual?.scale ?? 1);
    if (glb) void loadGlbClone(glb).then((m) => { if (!this.alive) return; m.scale.setScalar(isSolid(glb) ? 1 : 1.15); root.add(m); });
    else { const tm = towerMesh(id, 0, this.towerDetail()); if (tm) root.add(tm.root); else { root.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 10), lam(0x6d5a44)), 0, 0.25, 0)); root.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.9), lam(0x888888)), 0, 2.0, 0)); } }
    return root;
  }
  private towersFar: TowerFar | null = null;
  private towerDetail() { return this.vm.quality === 'high' ? 1 : this.vm.quality === 'medium' ? 0.85 : 0.6; }
  /** t236: there is no cap on towers any more, so only the nearest few throw shadows (a shadow draws the whole tower again). */
  private towerShT = 0;
  /** t258: towers drawn in first person, nearest first; the rest of a huge base stays out of the picture until you walk up. */
  private get towerDraw() { return this.vm.quality === 'high' ? 600 : this.vm.quality === 'medium' ? 350 : 200; }
  private towerShadows(dt: number) {
    if ((this.towerShT -= dt) > 0) return; this.towerShT = 0.4; const c = this.camera.position, max = this.vm.quality === 'high' ? 24 : 12;
    const near = [...this.towerModels.values()].map((m) => ({ m, d: (m.root.position.x - c.x) ** 2 + (m.root.position.z - c.z) ** 2 })).sort((a, b) => a.d - b.d);
    const draw = this.towerDraw;
    near.forEach(({ m }, i) => {
      m.root.userData.far = i >= draw;
      const on = i < max; if (on && m.root.userData.shOff !== true) return; // never touched: as its model was made
      m.root.traverse((o) => { const u = o.userData; if (u.sh === undefined) u.sh = o.castShadow; o.castShadow = on && !!u.sh; }); m.root.userData.shOff = !on; // (every time while off: its model may load later)
    });
  }
  private towerModel(t: Tower) {
    let m = this.towerModels.get(t);
    if (m && m.tier !== t.look) { this.scene.remove(m.root); this.towerModels.delete(t); m = undefined; }
    if (m) return m;
    const mid = t.data.lookId ?? t.data.id, mt = t.look; // t105 recipe towers borrow a parent's max-tier model
    if (mid === 'unsc_tank' || mid === 'unsc_destroyer' || mid === 'unsc_beacon') {
      const root = new THREE.Group(), head = new THREE.Group(); root.add(head);
      const veh = (mid === 'unsc_tank' ? 'tank' : mid === 'unsc_destroyer' ? 'destroyer' : 'beacon') as 'tank' | 'destroyer' | 'beacon';
      const mm: { root: THREE.Group; head: THREE.Group; veh: typeof veh; tier: number; model: THREE.Group | undefined; base?: number; fx?: TierFx } = { root, head, veh, tier: t.look, model: undefined };
      const load = veh === 'tank' ? bulwark(mt) : veh === 'destroyer' ? tidebreaker(mt) : beaconSolid(mt).then((q) => q ?? beacon(mt));
      void load.then((model) => { if (!this.alive) return; model.traverse((x) => { x.castShadow = true; }); head.add(model); mm.model = model; this.vm.vehicles++; const z = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()); this.vm.size[veh] = [z.x, z.y, z.z].map((n) => +n.toFixed(2)); });
      root.userData.veh = veh; this.scene.add(root); this.towerModels.set(t, mm); return mm;
    }
    // t71: Blender hero GLB for key towers (sprite-projected); head group aims with turret
    const glbName = towerGlb(mid, mt); // t169: TRELLIS.2 / tiered towers load per-tier GLBs
    if (glbName) {
      const root = new THREE.Group(), head = new THREE.Group(); root.add(head);
      const mm: { root: THREE.Group; head: THREE.Group; veh?: undefined; tier: number; model?: THREE.Group; base?: number; fx?: TierFx } = { root, head, tier: t.look, base: 1, model: undefined };
      void loadTowerGlb(glbName).then((model) => {
        if (!this.alive || this.towerModels.get(t) !== mm) return;
        const twin = isSolid(glbName);
        // Model stands on y=0 facing +X; put in head so aim yaw rotates the whole hero (t253: the map's own models say what turns: `head` aims, everything else stands)
        model.scale.setScalar(twin ? 1 : 1.15);
        // t168/t169: one GLB per tower + procedural accents that grow with the tier (tierFx.ts: obelisk crystals, tesla rings, …)
        if (mid === 'unsc_depot') model.userData.depotGlb = glbName;
        const fx = mid === 'unsc_depot' && !twin ? depotTierFx(mt) : tierFx(mid, mt, localBox(model), twin); if (fx) { model.add(fx.group); mm.fx = fx; }
        if (twin) {
          root.userData.solid = glbName.slice(6); // t285
          const own = solidParts(model); if (own) { const was = mm.fx; mm.fx = { group: was?.group ?? new THREE.Group(), update: (d) => { was?.update(d); own(d); } }; }
          root.add(model); for (const c of [...model.children]) if (c.name.startsWith('head')) head.add(c);
        } else head.add(model);
        mm.model = model; this.vm.towers3d['glb_' + glbName] = (this.vm.towers3d['glb_' + glbName] ?? 0) + 1;
        const z = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
        this.vm.size[glbName] = [z.x, z.y, z.z].map((n) => +n.toFixed(2));
      });
      this.scene.add(root); this.towerModels.set(t, mm); return mm;
    }
    const tm = towerMesh(mid, mt, this.towerDetail()); // t44: per-tower, per-tier procedural model (merged + cached geometry)
    if (tm) { this.vm.towers3d[tm.root.userData.tower3d] = (this.vm.towers3d[tm.root.userData.tower3d] ?? 0) + 1; this.scene.add(tm.root);
      const fx = tierFx(mid, mt, localBox(tm.root)); if (fx) tm.root.add(fx.group); // t169: the same animated tier accents as on the GLB
      m = { root: tm.root, head: tm.head, tier: t.look, base: tm.root.scale.x, ...(fx ? { fx } : {}) }; this.towerModels.set(t, m); return m; }
    const root = new THREE.Group(), head = new THREE.Group(); root.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 10), lam(0x6d5a44)), 0, 0.25, 0));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.9), lam(new THREE.Color(factionInfo(t.data.faction).color).getHex()))); head.position.y = 2.0; root.add(head);
    this.scene.add(root); m = { root, head, tier: t.look }; this.towerModels.set(t, m); return m;
  }

  /** t213: drawn by syncPads(); the HQ too, except in survival, where the island's watch house stands in its place. */
  private baseModel(b: Building) { return BUILDING_3D_IDS.includes(b.data.id) && !(b.isHQ && this.g.overrun); }
  /** t169: draw every built / constructing base building at its tier, seated on the first-person ground (standH).
   *  A new tier (build finished, upgrade finished) swaps the model; a construction grows up out of the pad with its progress. */
  private syncPads(dt: number) {
    const g = this.g, seen = new Set<Building>();
    for (const b of g.buildings) {
      if (!b.alive || !this.baseModel(b)) continue;
      seen.add(b);
      const tier = Math.max(0, b.tier), key = b.data.id + ':' + tier;
      let m = this.padModels.get(b);
      // rebuild on a new tier, or when the ground under the pad changed (El Morro's fine heights arrive after the scene)
      if (m && (m.key !== key || Math.abs(standH(g.map, b.x, b.y) - m.gy) > 0.05)) { this.scene.remove(m.root); if (m.solid) this.unsolid(m.body); this.padModels.delete(b); m = undefined; }
      if (!m) m = this.padModel(b, tier, key);
      const vs = b.t.visual?.scale ?? 1, grow = b.tier < 0 ? 0.12 + 0.88 * b.progress : 1;
      m.root.position.set(b.x * S, m.gy, b.y * S);
      m.body.scale.set(1, vs * grow, 1); // rises out of the pad inside its scaffold
      if (b.tier >= 0 && m.model && !m.solid) { m.solid = true; m.root.updateMatrixWorld(true); this.solid(m.body); } // shots, line of sight and debris meet the walls once it stands
      if (b.build && !m.scaffold) { m.scaffold = scaffold(buildingHalf(b, false), Math.min(5.7, m.h)); m.root.add(m.scaffold); } else if (!b.build && m.scaffold) { m.root.remove(m.scaffold); m.scaffold = undefined; }
      if (m.fx) { m.fx.group.visible = b.tier >= 0; m.fx.gun?.(b.aim, b.recoil); m.fx.update(g.paused || b.tier < 0 ? 0 : dt); }
    }
    for (const [b, m] of this.padModels) if (!seen.has(b)) { if (!b.alive && b.health.hp <= (g.isClient ? b.health.max * 0.2 : 0)) this.wreck3?.shatter(m.body); this.scene.remove(m.root); if (m.solid) this.unsolid(m.body); this.padModels.delete(b); }
  }
  private padModel(b: Building, tier: number, key: string) {
    const root = new THREE.Group(); root.name = 'pad_' + key; root.userData.building3d = key;
    // seat on the ground under the pad's centre; where the ground falls away under a corner (pads on El Morro's slopes),
    // a concrete foundation runs down to the lowest corner so the building never overhangs a drop
    const H = buildingHalf(b, false), C = H - 1.1, gy = standH(this.g.map, b.x, b.y), low = Math.min(...[[H, C], [H, -C], [C, -H], [-C, -H], [-H, -C], [-H, C], [-C, H], [C, H]].map(([dx, dz]) => standH(this.g.map, b.x + dx / S, b.y + dz / S)));
    const body = new THREE.Group(); root.add(body);
    const m: { root: THREE.Group; body: THREE.Group; key: string; gy: number; h: number; model?: THREE.Object3D; fx?: BaseFx; scaffold?: THREE.Object3D; solid?: boolean } = { root, body, key, gy, h: 3 };
    if (gy - low > 0.08) root.add(foundation(H, Math.min(12, gy - low) + 0.1));
    const glb = buildingGlb(b.data.id, tier), use = (model: THREE.Object3D, src: string) => {
      const own = src === 'glb' && isSolid(glb ?? '') ? solidParts(model) : null, fx = own || isSolid(glb ?? '') && src === 'glb' ? twinFx(model, own) : BASE_FX[b.data.id]?.(tier, src === 'glb'); if (fx) { model.add(fx.group); m.fx = fx; }
      m.body.add(model); m.model = model; const k = src + ':' + key; this.vm.pads3d[k] = (this.vm.pads3d[k] ?? 0) + 1;
    };
    const proc = () => { const bm = buildingMesh3d(b.data.id, tier); if (bm) { m.h = bm.height; use(bm.root, 'proc'); } };
    if (glb) void loadGlbClone(glb).then((model) => { if (this.alive && this.padModels.get(b) === m) use(model, 'glb'); }).catch(() => { if (this.alive && this.padModels.get(b) === m && !m.model) proc(); });
    else proc();
    this.scene.add(root); this.padModels.set(b, m); return m;
  }

  // ------------------------------------------------------------------ HUD + input
  private abilHtml(ids: AbilityId[]) { return ids.map((id, i) => `<button data-ab="${id}">${ABILITIES[id].icon} ${ABILITIES[id].name}<br><small>${this.launcher ? i + 3 : i === 0 ? 'Q / 1' : String(i + 1)}</small><i></i></button>`).join(''); } // (Q, 1 and 2 are the Anti-Tank Trooper's two weapons)
  /** Make the ability buttons work (and, given `ids`, build them anew first). */
  private abilButtons(ids?: AbilityId[]) {
    if (ids) this.el.abil.innerHTML = this.abilHtml(ids);
    this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onpointerdown = (e) => e.stopPropagation(); b.onclick = () => b.dataset.bug === '0' ? undefined : b.dataset.bug ? this.bugAbility(+b.dataset.bug) : this.ability(b.dataset.ab as AbilityId); });
  }
  private buildHud() {
    const o = this.obj, name = o instanceof Tower ? o.t.name : o instanceof Enemy ? ovMonster(o.data.id).name : this.ovr ? ovUnit(o.data.id).name : o.squad.data.tiers[this.g.unitTier(o.squad.data.id)].name;
    const abil = o instanceof Unit ? this.g.squadAbilities(o.squad) : this.towerAbil();
    const mon = o instanceof Enemy ? ovMonster(o.data.id) : null;
    // the scope sits under the HUD and the touch buttons: its black surround used to hide FIRE and AIM on a phone
    if (this.canScope || this.g.overrun?.rounds) this.root.insertAdjacentHTML('beforeend', SCOPE);
        this.root.insertAdjacentHTML('beforeend', `
      <div class="ps-hud">
        <div class="ps-blood" id="ps-blood"></div><div class="ps-ddir" id="ps-ddir"></div><div class="ps-cross" id="ps-cross"><s class="t"></s><s class="b"></s><s class="l"></s><s class="r"></s><em class="hm"><u></u><u></u><u></u><u></u></em></div>
        <div class="ps-top"><span class="ps-tag">${this.ovr ? '🪲 OVERRUN' : '👁 POSSESSED'}</span><span class="ps-chip">🌊 Wave <b id="ps-wave"></b></span>
          <span class="ps-chip">🏰 HQ <b id="ps-hq"></b><span class="ps-bar"><b id="ps-hqb"></b></span></span><span class="ps-chip">💰 <b id="ps-cash"></b></span><span class="ps-chip">🎯 <b id="ps-hits">0</b> hits</span><span class="ps-chip ps-clock" id="ps-clock" title="Time of day"></span>${!this.ovr && !mon ? '<button class="ps-chip ps-go" id="ps-go" hidden></button><span class="ps-chip ps-next" id="ps-next" hidden></span>' : ''}${!mon && !this.touch ? `<span class="ps-chip${Lamps.on ? '' : ' off'}" id="ps-lamp" hidden>🔦 <b>L</b></span>` : ''}</div>
        <div class="ps-btns"><button id="ps-bug" title="Report a bug (F8) · Reportar un error">🐞</button><button id="ps-pause" title="Pause">⏸</button><button class="ps-exit" id="ps-exit">${this.ovr ? (this.touch ? '🗺 Map' : '🗺 Tactical map (E/Tab)') : '⏏ Exit (Esc/E)'}</button>${this.ovr ? '<button id="ps-leave" title="Leave the match" aria-label="Leave the match">✕<span> Exit</span></button>' : ''}</div>
        <div class="ps-me"><div class="nm">${name}</div><div class="hp"><b id="ps-hp"></b></div><div class="cd"><b id="ps-cd"></b></div>
          <small>${mon ? `${mon.blurb} ${mon.fly ? '' : ` · ${mon.hit ? 'club' : 'bite'} ${RISEN.bite}`}${mon.boss ? ` · heals after ${BOSS_REGEN.wait} s unhurt` : ''}` : this.ovr && !this.isTower ? 'H controls · P pause' : `${this.isTower ? 'Stationary turret' : 'WASD move · squad follows'} · direct hits +${Math.round((MANUAL_BONUS - 1) * 100)}% dmg · ammo ∞ · H controls`}</small></div>
        <div class="ps-abil${mon ? ' bug' : ''}" id="ps-abil">${this.abilHtml(abil)}${mon ? this.attackHtml(mon) : ''}</div>
        <div class="ps-tubes" id="ps-tubes" hidden></div>
        <div class="ps-help"></div><div class="ps-keychip"><kbd>H</kbd> Controls</div>
        <div class="ps-msg" id="ps-msg" hidden></div>
        <div class="ps-veh" id="ps-veh" hidden></div>
      </div>
      <canvas class="ps-mini" id="ps-mini" width="180" height="${Math.round(180 * this.g.map.height / this.g.map.width)}"></canvas>
      <div class="ps-touch" id="ps-touch" ${this.touch ? '' : 'hidden'}>${this.isTower ? '' : '<div class="ps-joy home" id="ps-joy"><i></i></div>'}<button class="ps-fire" id="ps-fire">${mon ? (mon.fly ? (mon.hit ? 'FIRE' : 'BOMB') : mon.hit ? 'CLUB' : 'BITE') : 'FIRE'}</button>${this.isBug ? '<button class="ps-tb ps-tsprint" id="ps-tsprint">🏃<small>RUN</small></button>' : `<button class="ps-tb ps-tsprint" id="ps-tsprint" hidden>🏃<small>SPRINT</small></button><button class="ps-tb ps-tads" id="ps-tads" hidden>🎯<small>AIM</small></button><button class="ps-tb ps-tover" id="ps-tover" hidden>⤵<small>OVERHEAD</small></button><button class="ps-tb ps-tstab" id="ps-tstab" hidden>➹<small>STAB</small></button><button class="ps-tb ps-tsword" id="ps-tsword" hidden>🗡<small>SWORD</small></button><button class="ps-tb ps-tswap" id="ps-tswap" hidden>🚀<small>ROCKETS</small></button>${!this.ovr || !this.isTower ? '<button class="ps-tb ps-tbuild" id="ps-tbuild">🛠<small>BUILD</small></button>' : ''}<button class="ps-tb ps-tlamp${Lamps.on ? ' on' : ''}" id="ps-tlamp" hidden>🔦</button><button class="ps-tuse" id="ps-tuse" hidden></button>`}</div>
      <div class="ps-pause" id="ps-pause-ov" hidden><div class="panel"><h2>⏸ Paused</h2>${this.g.roomCode ? `<div class="room-tag">Room code <b>${this.g.roomCode}</b></div>` : ''}<div class="row"><button class="btn primary" id="ps-resume">▶ Resume</button><button class="btn" id="ps-pexit">${this.ovr ? '🗺 Tactical map' : '⏏ Exit first-person'}</button>${this.ovr ? '<button class="btn" id="ps-pleave">✕ Exit to main menu</button>' : ''}</div><div class="row" id="ps-ctl"></div><div class="row"><button class="btn" id="ps-music"></button><button class="btn" id="ps-gfx">Graphics</button></div>${this.touch ? '' : '<div class="ps-keys"></div>'}</div></div>`);
    this.keyPanel(); if (keysHidden()) this.root.querySelector('.ps-help')!.classList.add('gone'); // t237
    // t171: deploy curtain over everything (HUD, minimap, touch controls) until the scene is ready; see hud()
    this.root.insertAdjacentHTML('beforeend', `<div class="ps-curtain" id="ps-curtain" aria-hidden="true"><div><small>${this.g.overrun?.rounds ? 'Breakwater' : (this.g.overrun as unknown as { hiveRounds?: boolean } | null)?.hiveRounds ? 'Hive Rounds' : this.ovr ? 'Overrun' : 'Deploying'} · ${esc(this.g.map.name)}</small><b>${esc(name)}</b><i><em></em></i></div></div>`);
    this.root.querySelector<HTMLElement>('#ps-bug')!.onclick = (e) => { e.stopPropagation(); void import('../ui/BugReport').then((m) => m.openBugReport()); };
    for (const id of ['blood', 'ddir', 'cross', 'wave', 'hq', 'hqb', 'cash', 'hits', 'hp', 'cd', 'abil', 'msg', 'pause-ov', 'joy', 'fire', 'veh', 'curtain', 'go']) this.el[id] = this.root.querySelector('#ps-' + id) as HTMLElement;
    if (this.g.overrun?.rounds) {
      const hud = this.root.querySelector('.ps-hud')!;
      this.root.classList.add('last-signal');
      this.root.querySelector<HTMLElement>('#ps-exit')!.textContent = this.touch ? 'Map' : 'Tactical map · E';
      this.el.healthText = this.root.querySelector<HTMLElement>('.ps-me small')!;
      hud.insertAdjacentHTML('beforeend','<button hidden class="ps-trade" id="ps-trade"></button><button class="ps-begin" id="ps-begin">Start R1 · G</button><button hidden class="ps-zoom" id="ps-zoom">Scope</button>');
      const begin = this.el.begin = this.root.querySelector<HTMLButtonElement>('#ps-begin')!;
      begin.onclick = () => this.g.overrun?.rounds?.begin();
      this.missionHud = new MissionHud(hud, begin);
      const marker = this.el.beacon = document.createElement('div');
      marker.className = 'ps-beacon'; marker.hidden = true; marker.setAttribute('aria-hidden', 'true');
      marker.innerHTML = '<i></i>';
      hud.appendChild(marker);
      const pauseActions = this.el['pause-ov'].querySelector('.row')!;
      const audio = this.g.fpAudio;
      if (audio?.volume && audio.cycleVolume) {
        const volume = document.createElement('button');
        volume.className = 'btn'; volume.id = 'ps-sound';
        const showVolume = (v: number) => { volume.textContent = v ? 'Sound ' + Math.round(v * 100) + '%' : 'Sound muted'; };
        showVolume(audio.volume());
        volume.onclick = () => showVolume(audio.cycleVolume!());
        pauseActions.appendChild(volume);
      }
      const leave = document.createElement('button');
      leave.className = 'btn'; leave.textContent = 'Main menu';
      leave.onclick = () => location.assign(location.pathname);
      pauseActions.appendChild(leave);
      for (const id of ['trade','zoom']) {
        const b = this.el[id] = this.root.querySelector<HTMLButtonElement>('#ps-'+id)!;
        b.onpointerdown = e => e.stopPropagation();
        b.onclick = () => id === 'trade' ? this.trade() : this.setAds(!this.ads);
      }
    }
    this.mini = this.root.querySelector('#ps-mini') as HTMLCanvasElement; this.miniImg.src = assetUrl(this.g.map.image);
  }
  private padRow = () => {};
  private setPause(on: boolean) { this.padRow(); const g = this.g; if (g.netPause) g.netPause(on); else g.paused = on; }
  private bindInput() {
    const once = <K extends keyof HTMLElementEventMap>(t: K, f: (e: HTMLElementEventMap[K]) => void, o?: AddEventListenerOptions) => { if (!this.bound) this.renderer.domElement.addEventListener(t, f, o); };
    const cv = this.renderer.domElement, $ = (id: string) => this.root.querySelector('#ps-' + id) as HTMLElement;
    $('exit').onclick = $('pexit').onclick = () => this.exit();
    $('pause').onclick = () => this.setPause(true);
    if (this.ovr) { // t236: out of the match from where you stand; a solo match holds while you decide
      const leave = () => { const g = this.g, solo = !g.roomCode, was = g.paused; if (solo && !was) this.setPause(true); askLeave(solo ? 'This match ends here.' : 'Your team plays on without you.', () => { if (solo && !was) this.setPause(false); }); };
      $('leave').onclick = $('pleave').onclick = leave; $('leave').onpointerdown = (e) => e.stopPropagation();
    }
    $('gfx').onclick = this.graphics; musicButton($('music'), (n) => `Music: ${n}`);
    { const b = document.createElement('button'); b.className = 'btn'; b.id = 'ps-audio'; b.type = 'button'; b.textContent = 'Audio settings'; b.onclick = (e) => { e.stopPropagation(); void import('../ui/AudioMenu').then((m) => m.openAudio()); }; const row = $('music').parentElement!; row.style.flexWrap = 'wrap'; row.appendChild(b); }
    $('resume').onclick = () => { this.setPause(false); if (!this.touch) void cv.requestPointerLock?.(); };
    { // t228: your own controls
      const row = $('ctl'), add = (label: () => string, fn: () => void) => { const b = document.createElement('button'); b.className = 'btn'; b.textContent = label(); b.onclick = () => { fn(); b.textContent = label(); }; row.append(b); return b; };
      if (this.touch) add(() => '🎛 Button layout', () => void import('../ui/touchEditor').then((m) => m.openTouchEditor(() => applyControls(this.root)))).id = 'ps-layout';
      const steps = [0.5, 0.75, 1, 1.25, 1.5, 2], pads = [add(() => `🎮 Look speed ${Math.round(controls.padLook * 100)}%`, () => { controls.padLook = steps[(steps.indexOf(controls.padLook) + 1) % steps.length]; saveControls(); }), add(() => `🎮 Sticks: ${controls.swap ? 'swapped' : 'normal'}`, () => { controls.swap = !controls.swap; saveControls(); })];
      this.padRow = () => { for (const b of pads) b.hidden = !pad.connected && !pad.active; };
    }
    for (const id of ['exit', 'pause']) $(id).onpointerdown = (e) => e.stopPropagation();
    this.abilButtons();
    once('wheel', (e) => { if (this.build?.active) { e.preventDefault(); this.build.cycle(e.deltaY > 0 ? 1 : -1); } else if (this.melee.on && !this.spec && !this.g.paused) { e.preventDefault(); this.melee.wheel(e.deltaY); } }, { passive: false });
    once('mousedown', (e) => {
      if (this.build?.active && !this.touch) { // building: left builds, right cancels (no shots, no aim)
        if (e.button === 2) this.build.toggle(false);
        else if (e.button === 0) { if (!this.locked) void cv.requestPointerLock?.(); else this.build.confirm(e.shiftKey); }
        return;
      }
      if (!this.touch && e.button === 2) { if (this.spec) this.specStep(-1); else this.setAds(true); return; }
      if (!this.touch && e.button === 1 && this.bayonet()) { e.preventDefault(); return; }
      if (!this.touch && e.button === 1 && this.melee.on) { e.preventDefault(); this.melee.blow(3); return; }
      if (this.touch || e.button !== 0) return;
      if (this.spec) { if (this.locked) this.specStep(1); else void cv.requestPointerLock?.(); return; }
      if (!this.locked) { void cv.requestPointerLock?.(); }
      this.firing = true; this.melee.blow(0);
    });
    addEventListener('mouseup', this.onUp); addEventListener('blur', this.letGo); document.addEventListener('visibilitychange', this.letGo);
    once('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', this.onLock);
    addEventListener('mousemove', this.onMouse);
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true);
    this.bound = true;
    // touch: left 40% = move stick (troops), elsewhere = look drag; FIRE button
    const tl = $('touch');
    thumb.look = (dx, dy) => { const k = 2.2 * this.onTarget * controls.look; this.look(dx * k, dy * k); };
    tl.addEventListener('pointerdown', (e) => {
      if (!this.isTower && !this.spec && moveZone(e.clientX, innerWidth) && this.joy.id < 0 && this.el.joy) { this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }; this.el.joy.classList.remove('home'); Object.assign(this.el.joy.style, { display: 'block', left: e.clientX - 60 + 'px', top: e.clientY - 60 + 'px', right: 'auto', bottom: 'auto', translate: 'none', scale: '1' }); }
      else if (this.lookId < 0) { this.lookId = e.pointerId; this.lookX = e.clientX; this.lookY = e.clientY; }
    });
    tl.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joy.id) {
        let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy; const L = Math.hypot(dx, dy); if (L > 50) { dx *= 50 / L; dy *= 50 / L; }
        this.joy.x = dx / 50; this.joy.y = dy / 50; (this.el.joy.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`;
        if (this.joy.y < -0.92 && Math.abs(this.joy.x) < 0.45 && this.canRun && !this.ads && !this.sprint) this.sprint = true; // t142: stick pushed to the top edge = sprint
      } else if (e.pointerId === this.lookId) { thumb.look(e.clientX - this.lookX, e.clientY - this.lookY); this.lookX = e.clientX; this.lookY = e.clientY; }
    });
    const up = (e: PointerEvent) => { if (e.pointerId === this.joy.id) { this.joy.id = -1; this.joy.x = this.joy.y = 0; this.el.joy.removeAttribute('style'); place(this.el.joy, 'joy'); this.el.joy.classList.add('home'); (this.el.joy.firstElementChild as HTMLElement).style.transform = ''; } if (e.pointerId === this.lookId) this.lookId = -1; };
    tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', up);
    const fire = this.el.fire;
    // fire like a mobile shooter: hold to shoot, and drag the same thumb on the button to aim while firing
    fire.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); e.preventDefault();
      if (this.fireId < 0) { this.fireId = e.pointerId; this.fireX = e.clientX; this.fireY = e.clientY; try { fire.setPointerCapture(e.pointerId); } catch { /* synthetic pointers */ } }
      if (this.build?.active) { this.build.confirm(); return; } this.firing = true; this.melee.blow(0);
    });
    fire.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.fireId) return; e.stopPropagation();
      thumb.look(e.clientX - this.fireX, e.clientY - this.fireY); this.fireX = e.clientX; this.fireY = e.clientY;
    });
    // t142 touch action buttons: sprint (toggle; also full forward on the stick), aim (toggle), use (vehicle / buy), build
    const tb = (id: string, fn: () => void, now?: () => boolean) => { const b = this.root.querySelector<HTMLElement>('#ps-' + id); if (b) tapButton(b, fn, now); }; // t228: tap = press, slide = look
    tb('tsprint', () => { if (!this.canRun) return; this.sprint = !this.sprint; if (this.sprint) this.setAds(false); });
    tb('tads', () => { if (this.melee.on) { this.sprint = false; this.melee.guard('touch', true); return; } this.setAds(!this.ads); if (this.ads) this.sprint = false; }, () => this.melee.on);
    { const g = $('tads'); for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) g?.addEventListener(ev, () => this.melee.guard('touch', false)); } // t214: the guard is up while your thumb is
    tb('tover', () => this.melee.blow(1), () => true); tb('tstab', () => this.melee.blow(2), () => true); tb('tsword', () => { if (this.bayonet()) return; if (this.melee.knight) this.melee.blow(3); else this.swordToggle(); }, () => this.melee.bayonet || this.melee.knight);
    tb('tswap', () => { this.swapWeapon(); }, () => true);
    tb('go', () => this.startWave());
    tb('tlamp', () => this.lampToggle());
    tb('tuse', () => { if (!this.interact()) this.toggleVehicle(); });
    tb('tbuild', () => { if (!this.build) return; if (!this.build.toggle()) { this.g.toast(!this.ovr ? "You can't build right now" : this.inVehicle ? 'Step out of the vehicle to build' : 'Only survivors can build', '#ff8a7a'); this.g.sfx('error'); } });
    const fireUp = (e: PointerEvent) => { e.stopPropagation(); if (e.pointerId === this.fireId) this.fireId = -1; this.firing = false; };
    fire.addEventListener('pointerup', fireUp); fire.addEventListener('pointercancel', fireUp); fire.addEventListener('lostpointercapture', fireUp);
    pad.fp = (s, dt) => this.padInput(s, dt);
  }
  // ------------------------------------------------------------------ controller
  /** Light aim assist: looking around slows down while the crosshair is on an enemy (thumb on glass). */
  private get onTarget() { return this.ctl.target?.alive ? 0.7 : 1; }
  private padMove = { x: 0, y: 0 }; private padFire = false; private padAds = false;
  /** Gamepad in first person: left stick move, right stick look (slower on target), RT fire, LT scope,
   *  A / X / D-pad abilities, Y vehicle, B exit, Start pause. Returns the hint line. */
  private padInput(s: PadState, dt: number): string {
    if (!this.alive) return '';
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
    if (controls.swap) s = { ...s, lx: s.rx, ly: s.ry, rx: s.lx, ry: s.ly };
    const px = (2.9 / 0.0022) * dt * controls.padLook * (this.ctl.target ? 0.55 : 1); // ~2.9 rad/s at full tilt
    if (s.rx || s.ry) this.look(curve(s.rx) * px, curve(s.ry) * px * 0.75);
    if (this.spec) {
      if (s.pressed(BTN.B)) { this.exit(); return ''; } if (s.pressed(BTN.START)) { this.setPause(true); return ''; }
      if (s.pressed(BTN.RB) || s.pressed(BTN.A)) this.specStep(1); if (s.pressed(BTN.LB)) this.specStep(-1);
      return 'LB/RB Switch ally · Ⓡ Look · Ⓑ Tactical map · ☰ Pause';
    }
    this.padMove.x = this.isTower ? 0 : s.lx; this.padMove.y = this.isTower ? 0 : s.ly;
    if (this.melee.on && s.rt > 0.35 && !this.padFire && !this.build?.active && !this.perkKit?.open) this.melee.blow(0);
    this.padFire = s.rt > 0.35;
    const ads = s.lt > 0.35; if (ads !== this.padAds) { this.padAds = ads; this.setAds(ads); }
    if (s.pressed(BTN.L3) && this.canRun) { this.sprint = !this.sprint; if (this.sprint) this.setAds(false); }
    if (this.sprint && Math.hypot(s.lx, s.ly) < 0.3 && this.keys.size === 0) this.sprint = false; // stopped: sprint ends (CoD-style toggle)
    if (this.build && s.pressed(BTN.BACK)) { if (!this.build.toggle()) { this.g.toast(this.ovr ? 'Only survivors on foot can build' : "You can't build right now", '#ff8a7a'); this.g.sfx('error'); } }
    if (this.build?.active) { // building: LB/RB pick, RT/Ⓐ build, Ⓑ cancel; no shots, no abilities
      this.padFire = false;
      if (s.pressed(BTN.LB)) this.build.cycle(-1); if (s.pressed(BTN.RB)) this.build.cycle(1);
      if (s.pressed(BTN.RT) || s.pressed(BTN.A)) this.build.confirm();
      if (s.pressed(BTN.B)) this.build.toggle(false);
      if (s.pressed(BTN.LEFT)) this.build.turnTab(-1); if (s.pressed(BTN.Y)) this.build.research(); if (s.pressed(BTN.RIGHT)) this.build.turnTab(1);
      if (s.pressed(BTN.START)) this.setPause(true);
      return `LB/RB Pick tower · ${this.ovr ? '' : '◀ ▶ Tab · '}RT/Ⓐ Build · Ⓑ Cancel · ☰ Pause`;
    }
    const ph = this.perkKit?.pad(s); if (ph != null) { this.padFire = false; return ph; } // LB perks · RB reload (the shop owns the pad while open)
    if (this.launcher && !this.melee.on && s.pressed(BTN.X)) this.swapWeapon(); // rockets or rifle
    if (s.pressed(BTN.RB)) this.bayonet(); // t221
    if (this.melee.on && !this.spec) { // t214: RB overhead, X stab, A bash
      if (s.pressed(BTN.RB)) this.melee.blow(1); if (s.pressed(BTN.X)) this.melee.blow(2); if (s.pressed(BTN.A)) this.melee.blow(3);
    }
    if (this.melee.canDraw && s.pressed(BTN.LEFT) && !this.g.overrun?.rounds?.exploring) this.swordToggle();
    if (s.pressed(BTN.B)) { if (!this.towerMenu?.toggle(false)) this.exit(); return ''; }
    if (s.pressed(BTN.START)) { this.setPause(true); return ''; }
    if (this.g.overrun?.rounds?.exploring && s.pressed(BTN.LEFT)) { this.g.overrun.rounds.begin(); return 'Round starting'; }
    if (s.pressed(BTN.R3)) { if (this.kit && this.obj instanceof Unit && this.kit.near(this.obj)) this.trade(); else this.streak?.call(); }
    const wv = !this.ovr && !this.el.go?.hidden; if (wv && s.pressed(BTN.LEFT)) { this.startWave(); return 'Wave called'; } // t218
    const near = this.towerMenu?.focus ? this.towerMenu : null, tm = near?.open ? near : null; // t193: looking at your own tower, Y opens its panel (t232), then Y and D-pad up / down work on it
    if (!this.isBug && s.pressed(BTN.Y) && !this.interact() && !near?.upgrade(0)) this.toggleVehicle();
    if (tm && s.pressed(BTN.UP)) tm.upgrade(1);
    if (tm && s.pressed(BTN.RIGHT)) tm.upgrade(2);
    if (tm && s.pressed(BTN.DOWN)) tm.sell();
    if (this.isBug) { if (s.pressed(BTN.A)) this.bugAbility(); if (s.pressed(BTN.X)) this.bugAbility(2); if (s.pressed(BTN.Y)) this.bugAbility(3); return `RT ${ovMonster(this.obj.data.id).hit ?? (this.isFly ? 'Bomb' : 'Bite')} · L3 Run · Ⓐ/Ⓧ/Ⓨ Attacks${this.isFly ? ' · Look up / down to climb / dive' : ''} · Ⓑ Tactical map · ☰ Pause`; }
    if (this.isTower && !tm && s.pressed(BTN.X) && this.towerAbil().length) this.ability('nuke');
    if (!this.isTower) {
      const ab = this.g.squadAbilities((this.obj as Unit).squad);
      const order = this.melee.on ? [BTN.UP, BTN.RIGHT] : [BTN.A, BTN.X, BTN.UP, BTN.RIGHT, BTN.DOWN, ...(this.melee.canDraw ? [] : [BTN.LEFT])];
      order.forEach((b, i) => { if (s.pressed(b) && ab[i] && !(tm && (b === BTN.UP || b === BTN.DOWN || b === BTN.RIGHT))) this.ability(ab[i]); });
      const dn = order.indexOf(BTN.DOWN), light = this.lamps && !(dn >= 0 && ab[dn]) ? ' · ▼ Light' : ''; if (light && !tm && s.pressed(BTN.DOWN)) this.lampToggle(); // t216
      const missionKeys = light + (wv ? ' · ◀ Start wave' : '') + (this.g.overrun?.rounds ? (this.g.overrun.rounds.exploring ? ' · D-pad left Start · R3 Swap at a rack' : ' · R3 Swap at a rack') : '');
      if (this.melee.on) return `RT Slash (hold) · RB Overhead · Ⓧ Stab · Ⓐ Bash · LT ${this.melee.knight ? 'Shield' : 'Parry'} · L3 Sprint · Ⓨ Vehicle/Buy${this.build ? ' · ⧉ Build' : ''}${this.perkKit ? ' · LB Perks · R3 Streak' : ''}${this.melee.canDraw ? ' · ◀ Gun' : ''}${light} · Ⓑ Tactical map`;
      return `${this.old?.arm === 'bow' ? 'RT Hold: draw, let go: shoot' : this.old?.arm === 'dart' ? 'RT Throw (hold)' : 'RT Fire'}${this.launcher ? (this.launcherUp ? ' · Ⓧ AK-47' : ' · Ⓧ Rockets') : ''}${this.melee.bayonet ? ' · RB Bayonet' : ''} · LT Aim · L3 Sprint · Ⓐ/Ⓧ/✚ Abilities${ab.length ? ` (${ab.length})` : ''} · Ⓨ Vehicle/Buy${this.build ? ' · ⧉ Build' : ''}${this.perkKit ? ' · RB Reload · LB Perks · R3 Streak' : ''}${this.melee.canDraw ? ' · ◀ Sword' : ''}${missionKeys} · Ⓑ Tactical map`;
    }
    if (this.lamps && s.pressed(BTN.DOWN) && (!tm || tm.focus === tm.self)) this.lampToggle();
    return `RT Fire${wv ? ' · ◀ Start wave' : ''}${this.build ? ' · ⧉ Build' : ''}${near ? ' · Ⓨ Upgrade' : ''}${this.canScope ? ' · LT Scope' : ''}${this.lamps ? ' · ▼ Light' : ''} · Ⓡ Aim · Ⓑ Tactical map · ☰ Pause`;
  }
  private onUp = (e?: MouseEvent) => { if (e && e.button === 2) { this.setAds(false); return; } this.firing = false; };
  // t74: Marksman Scout aim-down-scope (hold RMB or Shift): FOV zoom, slower look, scope sight picture
  get canScope(): boolean { return this.kit?.weapon === "sniper_monkey" || this.obj instanceof Tower && this.obj.data.id === 'sniper_monkey'; }
  ads = false; adsK = 0;
  /** t200: height of the held weapon's sight line (0 = no real sight) and its model. */
  /** t221: the bow or musket in your hands, and where it sits while aiming */ private old: OldArm | null = null; private sightAim: [number, number, number] | null = null; private oldWas = { pull: false, busy: 0 }; private tierWas = -1;
  private sightLine = 0; private sightGrp: THREE.Object3D | null = null;
  /** t218 tower defense: send the next wave (or call it early) without going back to the map. */
  private startWave() {
    if (this.ovr || this.g.paused || !waveCall(this.g).go) return;
    if (this.g.waves.start(this.g)) this.goT = 0;
  }
  private makeCalls() { return new Calls3d(this.scene, { vfx: this.vfx!, camera: this.camera, low: this.touch || this.vm.quality === 'low', renderer: this.renderer, jolt: (k) => { const q = k * this.g.shakeScale; this.punchP.v += q * (2.2 + Math.random() * 2) * (Math.random() < 0.5 ? -1 : 1); this.punchY.v += q * (Math.random() - 0.5) * 5; } }); }
  private goT = 0; private calls3d: Calls3d | null = null; private armT = 0; /** t293: a nuke's light in place of the sun's */ private glareNow: GlareSun | null = null;
  /** The start-wave button and what is coming, a few times a second. */
  private waveButton(dt: number) {
    const b = this.el.go as HTMLButtonElement | undefined; if (!b || (this.goT -= dt) > 0) return; this.goT = 0.25;
    const w = waveCall(this.g), n = this.root.querySelector<HTMLElement>('#ps-next')!, hint = this.touch ? '' : pad.active ? ' · D-pad ◀' : ' · G';
    b.hidden = !w.go; n.hidden = !w.next; if (w.go && b.textContent !== w.go + hint) b.textContent = w.go + hint; if (n.textContent !== w.next) n.textContent = w.next;
  }
  /** t218: the trooper you play fell: step into the next one of that squad (or of another squad of the same kind). */
  private nextBody(): boolean {
    const o = this.obj, g = this.g; if (this.ovr || !(o instanceof Unit) || g.state !== 'playing') return false;
    let best: Unit | null = null, bd = Infinity;
    for (const u of g.units) {
      if (!u.alive || u === o || u.garrison || u.possessedBy >= 0 || u.data.id !== o.data.id || u.squad.owner !== g.localPid) continue;
      const d = Math.hypot(u.x - o.x, u.y - o.y) + (u.squad === o.squad ? 0 : 1e6); if (d < bd) { bd = d; best = u; }
    }
    if (!best) return false;
    const n = best.squad.units.filter((u) => u.alive).length;
    this.firing = this.padFire = false; this.setAds(false); this.endSpec(best); this.behind(best);
    g.toast(`You fell — taking over the next trooper (${n} left)`, '#ffd84a'); return true;
  }
  private get inVehicle() { const o = this.obj; return (o instanceof Unit && !!o.data.vehicle) || (o instanceof Tower && o.data.id === 'unsc_tank'); }
  /** Per-frame viewmodel + camera motion: look sway (the gun lags your aim), figure-8 walk bob, spring recoil
   *  with camera punch, sprint pose, iron-sight ADS pose, weapon raise, perk drink, flinch when hurt. */
  /** jointed hands on the gun, if it has them */ private hands: GunHands | null = null;
  private weaponFeel(dt: number, bobA: number) {
    dt = Math.max(0, dt);
    const F = WEAPON_FEEL, st = Math.min(dt, 0.1) * this.cfeel.timeScale;
    // sway: look velocity pushes the gun the other way, a spring brings it back
    const lvx = this.lookAcc.x / Math.max(dt, 1e-3), lvy = this.lookAcc.y / Math.max(dt, 1e-3); this.lookAcc.x = this.lookAcc.y = 0;
    const sk = (1 - 0.8 * this.adsK) * (this.inVehicle || this.isTower ? 0.35 : 1);
    const tx = Math.max(-F.swayMax, Math.min(F.swayMax, -lvx * F.sway)) * sk, ty = Math.max(-F.swayMax, Math.min(F.swayMax, lvy * F.sway)) * sk;
    spring(this.swayX, tx, F.swayK, F.swayC, st); spring(this.swayY, ty, F.swayK, F.swayC, st);
    spring(this.rcZ, 0, F.recoilK, F.recoilC, st); spring(this.rcP, 0, F.recoilK, F.recoilC, st); spring(this.rcY, 0, F.recoilK, F.recoilC, st);
    spring(this.punchP, 0, F.punchK, F.punchC, st); spring(this.punchY, 0, F.punchK, F.punchC, st);
    // hurt flinch: a jolt of the view when your health drops
    const o = this.obj, hp = o instanceof Enemy ? o.hp : o.health.hp;
    const top = o instanceof Enemy ? o.maxHp : o.health.max; if (o !== this.hpOf || top < this.hpTop) this.lastHp = -1; this.hpOf = o; this.hpTop = top; // t296: another body, or a class with less health, is no wound
    if (this.lastHp >= 0 && hp < this.lastHp - 0.5) { const k = Math.min(1, (this.lastHp - hp) / 25); this.hurtFx(k); this.punchP.v -= F.hurtPunch * k * 30; this.punchY.v += (Math.random() - 0.5) * F.hurtPunch * k * 40; }
    this.lastHp = hp;
    // perk drink (Hive Rounds): a new perk -> the gun drops, a bottle comes up, tips back
    const ov = this.g.overrun as unknown as { me?: { perks?: string[] } | null; stationLabel?: (id: string) => { color: string } | undefined } | null;
    const pk = ov?.me?.perks; if (pk) { if (this.perkN >= 0 && pk.length > this.perkN && !this.isBug) this.startDrink(ov?.stationLabel?.(pk[pk.length - 1])?.color ?? '#ffd84a'); this.perkN = pk.length; }
    this.raiseK = Math.max(0, this.raiseK - dt * F.raiseSpeed);
    this.drinkT = Math.max(0, this.drinkT - dt);
    const down = Math.max(ease(this.raiseK), this.drinkT > 0 ? Math.sin(Math.min(1, (F.drinkDur - this.drinkT) / 0.2) * Math.PI / 2) * Math.min(1, this.drinkT / 0.25) : 0);
    if (this.vm.kind.startsWith('melee')) { // t214: the arms pose themselves; only sway, landing and raising come on top
      const dp = this.cfeel.dip.x * 0.6; this.gun.position.set(this.swayX.x * 1.4, this.swayY.x * 1.2 - down * 0.5 + dp, 0); this.gun.rotation.set(this.swayY.x * 1.4 - down * 0.5, -this.swayX.x * 1.8, this.swayX.x * 2);
      if (this.bottle) this.bottle.visible = false; return;
    }
    // poses
    const a = ease(this.adsK), sp = this.sprintK * (1 - a), b = this.gunBase;
    const mg = this.perkKit?.mag, rlp = mg && mg.reloadT > 0 && mg.dur > 0 ? 1 - mg.reloadT / mg.dur : 0, rl0 = this.cfeel.reload(mg?.reloadT ?? 0, mg?.dur ?? 0), rl = this.hands && this.sightGrp ? handReloadPose(rlp, rl0) : rl0, dip = this.cfeel.dip.x * 0.6;
    for (const [at, n] of RELOAD_CUES) if (rlp >= at && this.rlWas < at) this.g.fpAudio?.shot(n); this.rlWas = rlp;
    const sa = this.sightAim, ax = b.x * (1 - a) + (sa ? sa[0] : 0) * a, ay = b.y * (1 - a) + (sa ? sa[1] : this.sightLine ? -this.sightLine : b.y * F.adsY) * a, // t200: own weapons bring the red dot exactly to the crosshair
      az = b.z * (1 - a) + (sa ? sa[2] : this.sightLine ? -0.195 : b.z * F.adsZ) * a;
    const fig = this.bob, bx = Math.cos(fig) * bobA * (1 - 0.75 * a), by = Math.abs(Math.sin(fig)) * bobA * 1.3 * (1 - 0.75 * a);
    this.gun.position.set(
      ax + bx + this.swayX.x + sp * RUN_POSE.x + this.rcY.x * 0.2 + rl.x,
      ay + by + this.swayY.x + sp * RUN_POSE.y - down * 0.42 + this.rcP.x * 0.15 + rl.y + dip,
      az + this.rcZ.x + sp * RUN_POSE.z + rl.z);
    this.gun.rotation.set(
      this.rcP.x + this.swayY.x * 2 + sp * RUN_POSE.rx - down * 0.9 + rl.rx + dip * 1.5,
      this.rcY.x - this.swayX.x * 2.5 + sp * RUN_POSE.ry + rl.ry,
      this.gunRoll * this.kick + this.swayX.x * 3 + sp * RUN_POSE.rz + rl.rz);
    this.hands?.update(st, this.kick, rlp);
    if (this.old) this.oldArms(st, a);
    if (this.sightGrp) { const lean = 1 - a; this.sightGrp.rotation.set(0.015 * lean, 0.055 * lean, 0.02 * lean); }
    if (this.bottle) {
      const t = F.drinkDur - this.drinkT, show = this.drinkT > 0;
      this.bottle.visible = show;
      if (show) { const up = Math.min(1, t / 0.3), tip = Math.max(0, Math.min(1, (t - 0.35) / 0.35)), away = Math.max(0, 1 - this.drinkT / 0.25);
        this.bottle.position.set(0.09 - tip * 0.05, -0.4 + up * 0.22 - away * 0.3, -0.42); this.bottle.rotation.set(-0.25 - tip * 1.1, 0, 0.2); this.bottle.scale.setScalar(0.8); }
    }
  }
  /** The held gun read as a black silhouette: give its materials a little self-light and a stronger
   *  reflection so the shape, edges and parts show (each material cloned once, so the world copy is untouched). */
  private liftViewmodel(root: THREE.Object3D) {
    root.traverse((o) => {
      const m = o as THREE.Mesh; if (!m.isMesh || m === (this.flash as unknown) || m.userData.lifted) return;
      const lift = (mat: THREE.Material) => {
        const s = mat as THREE.MeshStandardMaterial; if (!('emissive' in s) || (s as unknown as { blending: number }).blending === THREE.AdditiveBlending) return mat;
        const c = s.clone(), base = (c.color ?? new THREE.Color(0x444444)).clone();
        if (c.map) { c.emissiveMap = c.map; c.emissive = base.multiplyScalar(c.normalMap ? 0.04 : 0.32); } // scanned PBR guns (normal-mapped) need only a touch // glow follows the texture: parts / edges keep their contrast
        else { const lum = base.r * 0.3 + base.g * 0.59 + base.b * 0.11; c.emissive = lum < 0.12 ? new THREE.Color(0x15171b) : base.multiplyScalar(0.14); }
        if ('envMapIntensity' in c) c.envMapIntensity = Math.max(c.envMapIntensity ?? 1, 1.3);
        if ('roughness' in c && c.metalness > 0.5) c.roughness = Math.max(0.3, c.roughness * 0.85);
        return c;
      };
      m.material = Array.isArray(m.material) ? m.material.map(lift) : lift(m.material); m.userData.lifted = true;
    });
  }
  /** t221: the hands on the bow or musket follow what the sim is doing with it. */
  private oldArms(dt: number, aim: number) {
    const a = this.old!, u = this.obj; if (!(u instanceof Unit)) return; const t = u.t(this.g), w = this.oldWas, pull = a.arm !== 'musket' && (this.firing || this.padFire || u.bowT > 0) && (u.cooldown <= 0 || a.arm === 'dart') && !this.build?.active && !this.g.paused;
    if (pull && !w.pull && a.arm === 'bow') this.g.fpAudio?.shot('bowdraw'); w.pull = pull;
    const pace = armPace(a.arm, t, u.rateMul * u.pkSwing), load = Math.min(1, Math.max(0, 1 - (u.cooldown * pace) / armCycle(a.arm)));
    a.update(this.g.paused ? 0 : dt, { pull, pace, sprint: this.sprintK, aim, sim: { load, back: u.bowT } });
    if (a.arm === 'musket') { const r = load < 1 ? load : 0; for (const at of [0.42, 0.56]) if (w.busy < at && r >= at) this.g.fpAudio?.shot('ramrod'); w.busy = r; }
  }
  private startDrink(color: string) {
    if (!this.bottle) {
      const grp = new THREE.Group(), glass = new THREE.MeshStandardMaterial({ color: 0xcfe8ff, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false }), cap = lam(0x2a2a2a);
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.16, 14), glass);
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.036, 0.11, 14), new THREE.MeshBasicMaterial({ color: 0xffffff })); liquid.position.y = -0.02; liquid.name = 'liquid'; liquid.renderOrder = -1;
      const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0405, 0.0405, 0.05, 14, 1, true), lam(0xf2efe6)); label.position.y = -0.01; grp.add(label);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.03, 0.06, 12), glass); neck.position.y = 0.11;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.02, 10), cap); top.position.y = 0.15;
      grp.add(body, liquid, neck, top); grp.traverse((x) => x.layers.set(1)); grp.visible = false;
      this.camera.add(grp); this.bottle = grp;
    }
    ((this.bottle.getObjectByName('liquid') as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set(color);
    this.drinkT = WEAPON_FEEL.drinkDur; this.g.fpAudio?.shot('scope');
  }
  /** Aim down sights with the gun itself (troops on foot): iron-sight zoom, gun to the centre. */
  /** Who can run: troops on foot, and every monster. */
  get canRun(): boolean { return this.canIron || this.isBug; }
  get canIron(): boolean { return this.obj instanceof Unit && !this.obj.data.vehicle; }
  setAds(on: boolean) {
    if (this.melee.on) { this.melee.guard('aim', on && this.alive); if (on) this.sprint = false; this.ads = false; return; } // t214: aim = guard
    this.melee.guard('aim', false);
    const was = this.ads; this.ads = on && this.alive && (this.canScope || this.canIron);
    if (this.ads) this.sprint = false;
    if (this.ads && !was) this.g.fpAudio?.shot('scope');
  }
  private updateAds(dt: number) {
    const k = Math.max(0, Math.min(1, this.adsK + (this.ads ? 1 : -1) * dt * (this.canScope ? 7 : 9)));
    const ek = ease(k), fov = (this.canScope ? 70 + (ADS_FOV - 70) * ek : 70 + (WEAPON_FEEL.adsFov - 70) * ek + WEAPON_FEEL.sprintFov * this.sprintK) + this.cfeel.fov.x;
    if (Math.abs(fov - this.fovNow) > 0.01) { this.fovNow = fov; this.camera.fov = fov; this.camera.updateProjectionMatrix(); }
    if (k === this.adsK) return; this.adsK = k;
    if (this.canScope) {
      this.gun.visible = k < 0.55;
      const sc = this.root.querySelector<HTMLElement>('#ps-scope'); if (sc) { sc.hidden = k < 0.55; }
    }
    this.el.cross.style.display = k >= 0.55 ? 'none' : '';
  }
  /** t209: the window lost focus (a call, another app, alt-tab): nothing stays pressed, so the gun never fires by itself. */
  /** t214: survivors on foot carry a sword besides the gun. */
  /** t221: thrust with the bayonet, if there is one. */
  private bayonet() { if (this.spec || this.g.paused || this.build?.active || !this.melee.stab()) return false; this.sprint = false; this.old?.thrust(); return true; }
  private swordToggle() { if (this.melee.toggle()) { this.firing = false; this.setAds(false); this.sayHelp(); } }
  // ---- the Anti-Tank Trooper's second weapon
  /** What the soldier you play has on the shoulder besides the rifle, if anything. */
  private get launcher(): Launcher | undefined { const o = this.obj; return o instanceof Unit && !o.data.vehicle && !this.kit ? o.t(this.g).launcher : undefined; }
  /** The launcher is up (and no sword is out). */
  get launcherUp(): boolean { return this.altOn && !!this.launcher && !this.melee.on; }
  private altOn = false; private tubes: FpLauncher | null = null; private rocketWas = 0;
  /** Rifle down, launcher up, or back. `to` = that one. With a sword in hand it goes away first. */
  swapWeapon(to?: 'rifle' | 'rockets'): boolean {
    if (!this.launcher || this.spec || this.g.paused || this.build?.active || (this.obj as Unit).garrison) return false;
    if (this.melee.on) { if (!this.melee.canDraw) return false; this.altOn = to ? to === 'rockets' : this.altOn; this.melee.toggle(false); this.firing = false; this.sayHelp(); return true; }
    const on = to ? to === 'rockets' : !this.altOn; if (on === this.altOn) return false; if ((this.obj as Unit).volley > 0) return false; // the volley leaves first
    this.altOn = on; this.firing = false; this.setAds(false); this.g.fpAudio?.shot('swap'); void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); this.sayHelp(); return true;
  }
  /** Six dots for six tubes, and the seconds until they are full again: there with either weapon. */
  private tubeHud(o: Target) {
    const el = this.root.querySelector<HTMLElement>('#ps-tubes'), L = this.launcher, b = this.root.querySelector<HTMLElement>('#ps-tswap'); if (!el) return;
    const show = !!L && !this.spec && !this.build?.active; if (el.hidden === show) el.hidden = !show; if (b && b.hidden === (show && !this.melee.on)) b.hidden = !(show && !this.melee.on); if (!L || !(o instanceof Unit)) return;
    const up = this.launcherUp, wait = Math.max(0, o.rocketT), n = o.volley > 0 ? o.volley : wait > 0 ? Math.min(L.tubes - 1, Math.floor((1 - wait / L.every) * L.tubes)) : L.tubes, sec = o.volley > 0 ? '' : wait > 0 ? wait.toFixed(1) + ' s' : 'READY';
    this.tubes?.load(n, o.volley > 0); if (o.volley > 0) this.rocketWas = 1; else if (this.rocketWas && wait <= 0) { this.rocketWas = 0; this.g.fpAudio?.shot('tubes'); }
    const key = `${up ? 1 : 0}|${n}|${sec}`; if (el.dataset.k === key) return; el.dataset.k = key; el.classList.toggle('up', up); el.classList.toggle('ready', !wait);
    el.innerHTML = `<b>${up ? 'ROCKETS' : 'AK-47'}</b><span>${Array.from({ length: L.tubes }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span><em>${sec}</em>${this.touch ? '' : `<small><kbd>Q</kbd><kbd class="pad">Ⓧ</kbd> ${up ? 'AK-47' : 'Rockets'}</small>`}`;
    if (b) { const h = up ? '🔫<small>AK-47</small>' : `🚀<small>${wait > 0 ? sec : 'ROCKETS'}</small>`; if (b.dataset.h !== h) { b.dataset.h = h; b.innerHTML = h; } b.classList.toggle('on', up); }
  }
  /** t237: the controls of whoever you are now, as keycaps (keyGuide.ts), on the HUD and in the pause menu */
  private keyPanel() {
    const h = this.root.querySelector('.ps-help'), k = this.root.querySelector('.ps-keys'); if (this.touch || !h) return;
    const o = this.obj, mon = o instanceof Enemy ? ovMonster(o.data.id) : null, foot = o instanceof Unit && !o.data.vehicle, a = foot ? fpArm(o.t(this.g)) : null;
    const c: KeyCtx = { who: mon ? (mon.fly ? 'flyer' : 'bug') : this.isTower ? 'tower' : 'trooper', survival: this.ovr, sword: this.melee.on, knight: this.melee.knight, canSword: this.melee.canDraw, arm: a ?? 'gun', ...(this.launcher ? { rockets: this.launcherUp } : {}), hammer: this.melee.hammer, scope: this.canScope,
      night: this.g.light === 'night', breakwater: !!this.g.overrun?.rounds, hit: mon?.hit, powers: mon ? [mon.ability, ...(mon.ability2 ? [mon.ability2] : []), ...(mon.ability3 ? [mon.ability3] : [])] : o instanceof Unit ? this.g.squadAbilities(o.squad).map((id) => ABILITIES[id].name) : [] };
    h.innerHTML = keyHtml(c); if (k) k.innerHTML = keyHtml(c, false);
  }
  private helpT = 0;
  /** Another weapon in hand, other keys: shown for a while even to someone who hid them. */
  private sayHelp(_old = false) { const h = this.root.querySelector('.ps-help'); if (!h || this.touch) return; this.keyPanel(); h.classList.remove('gone'); clearTimeout(this.helpT); this.helpT = window.setTimeout(() => { if (keysHidden()) h.classList.add('gone'); }, 9000); }
  private letGo = () => { this.melee.letGo(); this.firing = this.padFire = false; this.fireId = -1; this.keys.clear(); this.sprint = false; this.padMove.x = this.padMove.y = 0; if (!this.spec && this.alive && this.obj.manual) this.g.possessCtl(this.obj, { ...this.ctl, fire: false, mx: 0, my: 0, mz: 0 }); }; // the sim goes on without frames
  private onLock = () => { this.locked = document.pointerLockElement === this.renderer.domElement; if (!this.locked) { this.firing = false; this.setAds(false); } };
  private onMouse = (e: MouseEvent) => { if (this.locked && !this.g.paused) this.look(e.movementX, e.movementY); };
  private look(dx: number, dy: number) {
    const sens = 1 - (this.canScope ? 0.78 : 0.35) * this.adsK; dx *= sens; dy *= sens; // t74: slower look while scoped / aiming
    this.lookAcc.x += dx; this.lookAcc.y += dy;
    this.yaw -= dx * 0.0022;
    // towers: turret pitch limits (can't look straight up/down); troops: wider head range
    const [lo, hi] = this.isTower ? [-0.85, 0.45] : [-1.2, 1.2];
    this.pitch = Math.max(lo, Math.min(hi, this.pitch - dy * 0.0022));
  }
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input,textarea,#bug-report,.br-overlay')) return;
    this.intro?.end(); const k = e.key.toLowerCase();
    if (this.spec) { /* handled below */ } else if (k === 'shift' && this.canScope) this.setAds(true);
    else if (k === 'shift' && this.canRun) { this.sprint = true; this.setAds(false); }
    if (this.spec) { // t197: watching: switch ally, tactical map, pause
      e.stopImmediatePropagation(); if (k === 'tab' || k === ' ') e.preventDefault(); if (e.repeat) return;
      if (k === 'escape' || k === 'e' || k === 'tab') this.exit(); else if (k === 'p') this.setPause(!this.g.paused);
      else if (k === 'd' || k === 'arrowright' || k === ' ') this.specStep(1); else if (k === 'a' || k === 'arrowleft') this.specStep(-1);
      return;
    }
    e.stopImmediatePropagation(); // the 2D game's hotkeys (WASD pan, Space, Q...) don't apply while possessed
    if (!this.build?.active && this.perkKit?.key(k, e.repeat)) return; // V perks (and the shop's own keys while it is open)
    if (k === 'escape' && this.build?.active) { this.build.toggle(false); return; } // Esc first closes the build bar
    if (k === 'escape' && this.towerMenu?.toggle(false)) return; // t232: then the tower panel
    if (k === 'escape' || k === 'e' || (this.ovr && k === 'tab')) { if (k === 'tab') e.preventDefault(); if (!e.repeat) this.exit(); return; }
    if (k === 'b' && this.build && !e.repeat) { if (!this.build.toggle()) { this.g.toast(!this.ovr ? "You can't build right now" : this.inVehicle ? 'Step out of the vehicle to build' : 'Only survivors can build', '#ff8a7a'); this.g.sfx('error'); } return; }
    if (this.build?.active && /^Digit[0-9]$/.test(e.code)) { const d = +e.code.slice(5); this.build.select((d || 10) - 1 + (e.shiftKey ? 10 : 0)); return; } // 1-9, 0 = 10th, Shift+1.. = 11th.. tower while building
    if (!e.repeat && !this.g.paused && (k === 'u' ? this.build?.research() || this.towerMenu?.upgrade(0) : k === 'i' ? this.towerMenu?.upgrade(1) : k === 'k' ? this.towerMenu?.upgrade(2) : k === 'x' ? this.towerMenu?.sell() : k === 'o' ? this.towerMenu?.toggle() : false)) return; // t193
    if (!this.ovr && this.build && !e.repeat && (k === 'n' || k === 'm' || k === 'j')) { // t219: straight to the troops / barrage / heal drop (M and J as on the map)
      if (!this.g.paused) { if (k === 'n') this.build.open(TdBuild.TROOPS, 0); else this.build.open(TdBuild.POWERS, k === 'm' ? 0 : 1); } return;
    }
    if (k === 'p') { this.setPause(!this.g.paused); return; }
    if (k === 'h') { if (!e.repeat) { clearTimeout(this.helpT); hideKeys(!!this.root.querySelector('.ps-help')?.classList.toggle('gone')); } return; } // t212: controls again, or away
    if (k === 't' && this.streak) { if (!e.repeat) this.streak.call(); return; }
    if (k === 'tab' && !this.ovr) { e.preventDefault(); if (!e.repeat) this.build?.turnTab(e.shiftKey ? -1 : 1); return; } // t218: next faction in the build bar
    if (k === 'g' && !e.repeat) { if (this.ovr) this.g.overrun?.rounds?.begin(); else this.startWave(); return; }
    if (k === 'r' && !e.repeat) { if (this.kit && this.obj instanceof Unit && this.kit.near(this.obj)) this.trade(); else this.perkKit?.reload(); }
    if (k === 'f' && !e.repeat && !this.isBug) { if (!this.interact()) this.toggleVehicle(); return; }
    if (k === 'c' && !e.repeat && this.bayonet()) return; // t221
    if (k === 'c' && !e.repeat && !this.isBug && (this.melee.on || this.melee.canDraw)) { if (this.melee.knight) this.melee.blow(3); else this.swordToggle(); return; } // t214
    if (this.launcher && (k === 'q' || k === '1' || k === '2')) { if (!e.repeat) this.swapWeapon(k === 'q' ? undefined : k === '1' ? 'rifle' : 'rockets'); return; }
    if (k === 'l') { if (!e.repeat) this.lampToggle(); return; } // t216
    this.keys.add(k);
    if (k === ' ') e.preventDefault();
    if (this.isBug) { if (!e.repeat) { if (k === 'q' || k === '1' || (k === ' ' && !this.isFly)) this.bugAbility(); else if (k === 'r' || k === '2') this.bugAbility(2); else if (k === 'f' || k === '3') this.bugAbility(3); } }
    else if (this.isTower) { if (!e.repeat && (k === 'q' || k === '1') && this.towerAbil().length) this.ability('nuke'); }
    else { const ab = this.g.squadAbilities((this.obj as Unit).squad); const i = k === 'q' ? 0 : /^[1-9]$/.test(k) ? +k - (this.launcher ? 3 : 1) : -1; if (i >= 0 && ab[i]) this.ability(ab[i]); }
  };
  private onKeyUp = (e: KeyboardEvent) => { if (e.key === 'Shift') { if (this.canScope) this.setAds(false); this.sprint = false; } this.keys.delete(e.key.toLowerCase()); e.stopImmediatePropagation(); };
  /** Hive Rounds: F / gamepad Y at a buy station buys there (true = handled, else the key toggles vehicles). */
  /** t199: may the trooper you play not walk from (x0, y0) to (x1, y1)? The sim asks for every small step it takes (Game.footRule),
   *  so a slow frame, a sprint or a vehicle can't jump past a wall. Only ever stops you going in or further out, never coming back. */
  /** t229: tree trunks and boulders as upright cylinders. */
  private trunks(items: { k: string; h: number; x: number; y: number; z: number }[]) {
    const parts: THREE.BufferGeometry[] = [];
    for (const t of items) {
      const tree = /^(oak|pine|tree|palm)/.test(t.k), r = tree ? THREE.MathUtils.clamp(t.h * 0.022, 0.12, 0.3) : t.k === 'rock_big' && t.h > 1 ? t.h * 0.4 : 0; if (!r) continue;
      const H = t.k === 'palm_bend' ? 1 : tree ? 2.2 : t.h * 0.8; parts.push(new THREE.CylinderGeometry(r, r, H, 7, 1, true).translate(t.x, t.y + H / 2, t.z));
    }
    if (parts.length) this.bump.addHidden(new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshBasicMaterial()));
  }
  footBlocked(x0: number, y0: number, x1: number, y1: number): boolean {
    const g = this.g, m = g.map, mpp = m.mpp ?? 0.05, dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy); if (L < 1e-6) return false;
    const morro = m.id === 'morro'; if (morro && !this.fort && !this.fortFailed) return true; // the walls are still loading
    const ux = dx / L, uy = dy / L, a = Math.max(L, CLIMB.ahead / mpp), qx = x0 + ux * a, qy = y0 + uy * a;
    const ov = g.overrun as unknown as { gateBlocks?: (px: number, py: number, qx: number, qy: number) => boolean } | null;
    if (!overRoof(m, x0, y0) && ov?.gateBlocks?.(x0, y0, qx, qy)) return true; // (the walk over the sally port passes above its barricade)
    const e = FOOT.edge / mpp, out = (x: number, y: number) => Math.max(e - x, e - y, x - (m.width - e), y - (m.height - e)); // the world ends a few metres past this
    if (out(x1, y1) > 0 && out(x1, y1) > out(x0, y0)) return true;
    const w = m.terrain?.water; // wade in the shallows, but not out to sea
    if (w != null && g.isWaterAt(x1, y1)) { const h = Math.min(rawH(m, qx, qy), rawH(m, x1, y1)), was = rawH(m, x0, y0); if (h < w - FOOT.wade && (was >= w - FOOT.wade || h <= was || !g.isWaterAt(x0, y0))) return true; }
    const h0 = standH(m, x0, y0), h1 = standH(m, qx, qy); let hop = false;
    if ((morro && this.fort) || (hasFine(m) && this.fortWindow(x0, y0) && this.fortWindow(qx, qy))) {
      // t209: a drop never stops you (you jump down); a rise does, unless it's a stair's slope or low enough to hop onto
      const up = (onStairs(m, qx, qy) || onStairs(m, x0, y0) ? 1.7 : CLIMB.maxSlope) * CLIMB.ahead; // the step itself, half way and the look-ahead: thin wall tops too
      for (const d of [h1 - h0, standH(m, x1, y1) - h0, standH(m, (x0 + qx) / 2, (y0 + qy) / 2) - h0]) if (d > up) { if (this.vaults(x0, y0, ux, uy, h0)) { hop = true; break; } return true; }
    }
    // the walls as drawn, with a body's room in front. t229: a wall that reaches either your hip or your chest stops you (both, while you
    // hop onto a ledge), so a parapet no longer lets you through; stepping off an edge looks further out, for the parapet beyond it
    const room = L * mpp + (this.inVehicle ? FOOT.car : FOOT.body), off = h1 < h0 - CLIMB.maxDrop * CLIMB.ahead, rise = off ? 0 : (h1 - h0) * (room / (a * mpp)); // level when jumping off: a parapet still holds you
    const wall = (set: Occluders, up: number, far: number) => {
      const h = set.hit(this.footO.set(x0 * S, h0 + up, y0 * S), this.footD.set(ux * room, rise, uy * room).normalize(), far * Math.hypot(1, rise / room), 0);
      return !!h && !h.back && Math.abs(h.normal.y) <= 0.5 && !(h.normal.y < -0.08 && h1 < h0 - 0.5 && standH(m, x0 - ux * 0.35 / mpp, y0 - uy * 0.35 / mpp) > h0 + 0.25); // t209: hanging on a battered face with the wall leaning over you: you may always drop off it (t211: but from level ground a leaning parapet holds)
    };
    // El Morro: don't step into the inside of a wall or a floor slab (a spot whose eye height is under the back of a surface)
    if (morro && this.fort && this.insideSolid(x1, y1) && !this.insideSolid(x0, y0)) return true;
    const far = room + (off && !this.inVehicle ? FOOT.beyond : 0), hip = wall(this.occl, FOOT.rays[0], far);
    if (hop ? hip && wall(this.occl, FOOT.rays[1], far) : hip || wall(this.occl, FOOT.rays[1], far)) return true;
    return this.bump.count > 0 && (wall(this.bump, FOOT.low, room) || wall(this.bump, FOOT.rays[0], room) || wall(this.bump, FOOT.rays[1], room));
  }
  /** t209: over or under the sally port's roof? */
  level(x: number, y: number) { roofLevel(this.g.map, x, y); }
  /** t209: is what's in front low enough to hop onto, with level ground on top? (Looking past the edge keeps you from hopping up a steep face.) */
  private vaults(x0: number, y0: number, ux: number, uy: number, h0: number): boolean {
    if (this.inVehicle) return false;
    const m = this.g.map, k = 1 / (m.mpp ?? 0.05); for (let d = 0.15; d <= 1.1; d += 0.19) if (standH(m, x0 + ux * d * k, y0 + uy * d * k) - h0 > CLIMB.vault) return false;
    return true;
  }
  /** t209: on the face of a wall or a cliff (steep above and below): the way down, so you never hang there. */
  private slide(): [number, number] | null {
    const o = this.obj, m = this.g.map; if (!(o instanceof Unit) || o.dropT > 0 || !this.fort || !hasFine(m)) return null;
    const r = 0.2 / (m.mpp ?? 0.05), h = (a: number, b: number) => standH(m, o.x + a * r, o.y + b * r), gx = h(-1, 0) - h(1, 0), gy = h(0, -1) - h(0, 1), L = Math.hypot(gx, gy); if (L < 0.5) return null;
    const ux = gx / L, uy = gy / L, h0 = h(0, 0); return h(-ux, -uy) - h0 > 0.28 && h0 - h(ux, uy) > 0.28 ? [ux, uy] : null;
  }
  /** t199: the ground you can reach on foot from here, on a 0.5 m grid; null = plenty (t209: 80 m²; you can jump down anywhere, so
   *  less than that is a pit you jumped into). */
  private pit(x0: number, y0: number, home?: Set<number>, ox = 0, oy = 0): Set<number> | null {
    const g = this.g, st = 0.5 / (g.map.mpp ?? 0.05), seen = new Set<number>([0]), q: [number, number][] = [[0, 0]];
    for (let n = 0; n < q.length; n++) {
      const [i, j] = q[n], x = x0 + i * st, y = y0 + j * st;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (i + a) * 4096 + j + b; if (seen.has(k)) continue;
        if (home?.has(Math.round((x + a * st - ox) / st) * 4096 + Math.round((y + b * st - oy) / st))) continue; // back into the pit it left: known ground
        if (!g.walkable(x + a * st, y + b * st, x, y) || this.footBlocked(x, y, x + a * st, y + b * st)) continue;
        seen.add(k); if (seen.size >= 320) return null; q.push([i + a, j + b]);
      }
    }
    return seen;
  }
  /** t199: orders from the map can leave a trooper on top of a wall, and you can jump into a pit with no way out on foot: get to the
   *  nearest open ground (t209: the easiest climb first). */
  private unstick() {
    const o = this.obj, g = this.g; if (!(o instanceof Unit) || o.garrison) return;
    const pit = this.pit(o.x, o.y); if (!pit) return;
    const mpp = g.map.mpp ?? 0.05, st = 0.5 / mpp, h0 = standH(g.map, o.x, o.y), at: [number, number, number][] = [];
    for (let r = 0.75; r <= 7; r += 0.75) for (let k = 0, n = Math.ceil(r * 6); k < n; k++) { // 7 m: as far as the host lets a co-op guest move at once
      const a = (k / n) * Math.PI * 2, dx = Math.cos(a) * r / mpp, dy = Math.sin(a) * r / mpp, x = o.x + dx, y = o.y + dy;
      if (pit.has(Math.round(dx / st) * 4096 + Math.round(dy / st)) || !g.walkable(x, y) || g.isWaterAt(x, y)) continue;
      at.push([r + Math.abs(standH(g.map, x, y) - h0) * 0.8, x, y]);
    }
    at.sort((a, b) => a[0] - b[0]);
    for (const [, x, y] of at.slice(0, 24)) if (!this.pit(x, y, pit, o.x, o.y)) { o.x = x; o.y = y; this.rescues++; return; }
  }
  rescues = 0; private pushT = 0; private pushX = 0; private pushY = 0; private landed = false;
  /** Once when the walls have loaded, then whenever you push for a second and get nowhere. */
  private watchStuck(dt: number, push: boolean) {
    const o = this.obj; if (this.g.paused || !this.fort || !(o instanceof Unit) || o.dropT > 0) return;
    if (!this.landed) { this.landed = true; this.unstick(); }
    if (!push || Math.hypot(o.x - this.pushX, o.y - this.pushY) * S > 0.6) { this.pushT = 0; this.pushX = o.x; this.pushY = o.y; return; }
    if ((this.pushT += dt) > 1) { this.pushT = -2; const r0 = this.rescues; this.unstick(); if (this.rescues === r0 && this.g.map.id === 'morro') this.freeStuck(); }
  }
  private inO = new THREE.Vector3(); private inD = new THREE.Vector3(0, 1, 0);
  /** El Morro: is a body standing at (x, y) inside a wall or under a floor slab? Looking straight up from eye height, the first
   *  surface is then seen from behind. Ceilings you walk under (sally port, tunnels) are seen from the front. */
  insideSolid(x: number, y: number): boolean {
    if (this.g.map.id !== 'morro' || !this.fort || this.occl.pending) return false;
    const h = standH(this.g.map, x, y);
    const u = this.occl.hit(this.inO.set(x * S, h + 1.5, y * S), this.inD, 30, 0);
    return !!u && !!u.back;
  }
  private inT = 0; private inCheckT = 0; private inBad = false; safeMoves = 0;
  /** Stuck for more than a second where the pit check found nothing to do (boxed in by drawn walls on every side): step to the
   *  nearest spot you can walk away from, if there is one within 6 m and no way out from here. */
  private freeStuck() {
    const o = this.obj; if (!(o instanceof Unit) || !this.fort) return;
    const mpp = this.g.map.mpp ?? 0.05;
    let free = 0; for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; if (!this.footBlocked(o.x, o.y, o.x + Math.cos(a) * 0.5 / mpp, o.y + Math.sin(a) * 0.5 / mpp)) free++; }
    if (free > 0) return; // can still walk somewhere: not boxed in
    for (let r = 0.75; r <= 6; r += 0.75) for (let k = 0, n = Math.ceil(r * 8); k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = o.x + Math.cos(a) * r / mpp, y = o.y + Math.sin(a) * r / mpp;
      if (!this.g.walkable(x, y) || this.g.isWaterAt(x, y) || this.insideSolid(x, y) || this.pit(x, y)) continue;
      let f = 0; for (let q = 0; q < 8; q++) { const b = (q / 8) * Math.PI * 2; if (!this.footBlocked(x, y, x + Math.cos(b) * 0.5 / mpp, y + Math.sin(b) * 0.5 / mpp)) f++; }
      if (f < 2) continue;
      o.x = x; o.y = y; this.safeMoves++; this.rescues++; return;
    }
  }
  /** Safety net: inside a wall or under a floor slab for more than a second: step to the nearest good standing spot. */
  private watchInside(dt: number) {
    const o = this.obj; if (this.g.paused || !this.fort || this.g.map.id !== 'morro' || !(o instanceof Unit) || o.dropT > 0 || this.spec) return;
    this.inCheckT += dt;
    if (this.inCheckT >= 0.25) { this.inCheckT = 0; this.inBad = this.insideSolid(o.x, o.y); }
    if (!this.inBad) { this.inT = 0; return; }
    if ((this.inT += dt) < 1) return;
    this.inBad = false;
    this.inT = 0;
    const mpp = this.g.map.mpp ?? 0.05;
    for (let r = 0.5; r <= 8; r += 0.5) for (let k = 0, n = Math.ceil(r * 8); k < n; k++) {
      const a = (k / n) * Math.PI * 2, x = o.x + Math.cos(a) * r / mpp, y = o.y + Math.sin(a) * r / mpp;
      if (!this.g.walkable(x, y) || this.g.isWaterAt(x, y) || this.insideSolid(x, y)) continue;
      if (this.pit(x, y)) continue; // still a pocket with no way out
      o.x = x; o.y = y; this.safeMoves++; this.rescues++; return;
    }
  }
  private footO = new THREE.Vector3(); private footD = new THREE.Vector3();
  /** Isla de Cabras: on or around the little fort (its walls are 4-7 m high). */
  private fortWindow(x: number, y: number) { return Math.hypot(x - CANUELO.x, y - CANUELO.y) < 480; }
  /** Climb rule for possessed troops (fine first-person heights): block any move that rises faster than CLIMB.maxSlope
   *  over a short look-ahead (t209: except onto a low ledge); try sliding along each axis before stopping. */
  climbBlocks = 0;
  private climbFilter(mx: number, my: number): [number, number] {
    const o = this.obj; if (!(o instanceof Unit)) return [mx, my];
    if (Math.abs(mx) + Math.abs(my) < 1e-3) return this.slide() ?? [mx, my];
    const ahead = CLIMB.ahead / (this.g.map.mpp ?? 0.05);
    const steep = (dx: number, dy: number) => { const L = Math.hypot(dx, dy); return L >= 1e-4 && this.footBlocked(o.x, o.y, o.x + (dx / L) * ahead, o.y + (dy / L) * ahead); };
    if (!steep(mx, my)) return [mx, my];
    this.climbBlocks++;
    if (Math.abs(mx) > 0.05 && !steep(mx, 0)) return [mx, 0];
    if (Math.abs(my) > 0.05 && !steep(0, my)) return [0, my];
    for (const a of [0.6, -0.6, 1.1, -1.1]) { // slide along a slanted wall: the nearest turned direction that is free, slowed by cos
      const c = Math.cos(a), s2 = Math.sin(a), rx = (mx * c - my * s2) * c, ry = (mx * s2 + my * c) * c;
      if (!steep(rx, ry)) return [rx, ry];
    }
    return this.slide() ?? [0, 0];
  }
  /** t212: where the crosshair meets a wall or the ground (map px), at most 90 m away: the spot a mortar barrage is called on. */
  private aimGround(): { x: number; y: number } {
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera); const o = this.ray.ray.origin, d = this.ray.ray.direction, w = this.occl.hit(o, d, 90), far = w ? w.dist : 90; let t = 1.5;
    for (; t < far; t += 0.75) if (o.y + d.y * t < standH(this.g.map, (o.x + d.x * t) / S, (o.z + d.z * t) / S)) break;
    t = Math.min(t, far) - 0.3; return { x: (o.x + d.x * t) / S, y: (o.z + d.z * t) / S };
  }
  private interact(): boolean {
    const ov = this.g.overrun as unknown as { interact?: () => boolean } | null;
    return !!ov?.interact?.();
  }
  /** A shot hit an enemy: a spray of ichor (bugs) / rubber (bloons) bits and a mist puff at the hit. */
  private hitSplat(e: Enemy) {
    const x = e.x * S, z = e.y * S, y = this.ey(e), bloon = e.data.family === 'bloon';
    const col = bloon ? enemyCol(e) : ICHOR[e.data.id] ?? 0x9bd34a;
    this.burst(x, y, z, col, bloon ? 3 : 6, 0.3);
    if (e.alive) this.vfx?.impact(x, y, z, '#' + col.toString(16).padStart(6, '0'));
    if (!bloon) this.impacts.puff(new THREE.Vector3(x, y, z), col, 0.35, 0.35, 0.3);
  }
  /** t137: true line of sight from the eye to a bug's body (its middle or its top), through the BVH-indexed world. */
  private inSight(e: Enemy) {
    const o = this.ray.ray.origin, r = enemyR(e);
    for (const up of [0, r * 0.8]) {
      const to = this.v2.set(e.x * S, this.ey(e) + up, e.y * S).sub(o), len = to.length();
      if (len < 0.5) return true;
      const h = this.occl.hit(o, to.divideScalar(len), len);
      if (!h || h.dist > len - r * 0.7 - 0.2) return true;
    }
    return false;
  }
  /** t270: the Mirror Stalkers to draw this frame, and what the one that hunts you does to your screen. */
  private doubles: Enemy[] = []; private mirFx: MirrorFx | null = null;
  /** t270: is the one that hunts this player on the screen, with no wall in between? Zooming in or a narrow phone never makes the view count as narrower than MIRROR.eye. */
  private mirrorLook(): { sees?: boolean; eyes?: [number, number] } {
    const e = this.ovr && !this.isBug && !this.isTower ? this.g.mirrors.of(this.g.localPid) : null, m = e?.mir; if (!e || !m) return {};
    const vh = (this.camera.fov * Math.PI) / 360, hh = Math.atan(Math.tan(vh) * this.camera.aspect); m.mine = this.beholds(e, Math.max(hh, MIRROR.eye), Math.max(vh, MIRROR.eye)); return { sees: m.mine, eyes: [Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)), hh] };
  }
  private beholds(e: Enemy, hh: number, vh: number): boolean {
    const o = this.camera.position, gh = standH(this.g.map, e.x, e.y), q = this.camera.quaternion.clone().invert(), v = new THREE.Vector3(), w = new THREE.Vector3();
    for (const up of [1.65, 1.1, 0.4]) {
      v.set(e.x * S, gh + up, e.y * S).sub(o); const len = v.length(); if (len < 0.7) return true; w.copy(v).applyQuaternion(q);
      if (Math.abs(Math.atan2(w.x, -w.z)) > hh + Math.atan(0.4 / len) || Math.abs(Math.atan2(w.y, Math.max(0.01, Math.hypot(w.x, w.z)))) > vh + 0.02) continue;
      const h = this.occl.hit(o, v.divideScalar(len), len); if (!h || h.dist > len - 0.5) return true;
    }
    return false;
  }
  private mirrorScreen(dt: number) {
    if (!this.ovr) return; const g = this.g, e = this.isBug || this.spec ? null : g.mirrors.of(g.localPid); if (!this.mirFx) { this.mirFx = new MirrorFx(this.root, (n, k) => g.fpAudio?.shot(n as never, k), () => !!g.reduceFlash); }
    g.mirrors.onTouch = () => this.mirFx?.crack(); g.mirrors.onMeet = () => g.fpAudio?.shot('m_meet' as never); this.mirFx.update(g.paused ? 0 : dt, e?.mir?.met ? Math.hypot(e.x - this.obj.x, e.y - this.obj.y) * S : null, !!e?.mir?.mine);
  }
  /** t209: a weapon that swings or arcs (blades, the Tesla Coil, the Chomper) finds what's in front of it; guns hit only what you aim at. */
  private swings() { const o = this.obj; return o instanceof Tower ? !!o.t.combat?.chain || o.t.combat?.devour != null : o instanceof Unit && o.t(this.g).stats.range < 60; }
  /** t209: from where to where (map px, top-down) a shot down the crosshair is at body height, and where it hits the ground / a wall. */
  private skim(d: THREE.Vector3, range: number): [number, number, number] {
    const e = this.ray.ray.origin, k = Math.hypot(d.x, d.z) / S, lim = Math.min(range, this.wall ? this.wall.dist : Infinity); let from = -1, to = -1, t = 0;
    for (; t <= lim; t += 0.5) {
      const above = e.y + d.y * t - standH(this.g.map, (e.x + d.x * t) / S, (e.z + d.z * t) / S);
      if (above < -0.1) break; if (above < 2.1) { if (to < 0 || t - to > 0.6) from = t; to = t; } // the last stretch: over the edge of your own ledge and down to where it lands
    }
    return [from < 0 ? 1e9 : from * k, to * k, t * k].map(Math.round) as [number, number, number];
  }
  /** t137: how far (map px, top-down) the crosshair ray stays within ~3 m of the ground: a swing or a flying dart may only hit
   *  bugs that far, so a shot that sails over a parapet into the sky can't tag a bug behind it. */
  private assistReach(d: THREE.Vector3, range: number) {
    if (d.y > 0.6) return 0; // looking up into the sky
    const e = this.ray.ray.origin, hz = Math.hypot(d.x, d.z), lim = Math.min(range, this.wall ? this.wall.dist : Infinity);
    for (let t = 1; t <= lim; t += 1) {
      const x = (e.x + d.x * t) / S, z = (e.z + d.z * t) / S, above = e.y + d.y * t - standH(this.g.map, x, z);
      if (above < -0.2 || above > 3.2) return (t * hz) / S;
    }
    return (lim * hz) / S;
  }
  /** t221: where a player's arrow that hit nobody ends up: in the wall, or in the ground. */
  private stickArrow(eye: THREE.Vector3, d: THREE.Vector3, maxM: number) {
    const w = this.wall, end = w ? Math.min(maxM, w.dist) : maxM, p = new THREE.Vector3(), h = () => standH(this.g.map, p.x / S, p.z / S);
    for (let t = 0.5; t <= end; t += 0.25) { p.copy(eye).addScaledVector(d, t); if (p.y <= h()) { if (!this.g.isWaterAt(p.x / S, p.z / S)) this.shotFx.stick(p, d); return; } }
    if (w && w.dist <= maxM) this.shotFx.stick(w.point, d);
  }
  /** A miss: march the ray to where it meets the ground -> bullet hole + dust. */
  private missImpact(eye: THREE.Vector3, d: THREE.Vector3, maxM: number) {
    if (d.y > -0.005) return;
    const p = new THREE.Vector3();
    for (let t = 0.5; t <= maxM; t += 0.5) {
      p.copy(eye).addScaledVector(d, t);
      const gh = standH(this.g.map, p.x / S, p.z / S);
      if (p.y <= gh) { // refine between the last two samples
        let lo = t - 0.5, hi = t; for (let i = 0; i < 5; i++) { const m = (lo + hi) / 2; p.copy(eye).addScaledVector(d, m); if (p.y <= standH(this.g.map, p.x / S, p.z / S)) hi = m; else lo = m; }
        p.copy(eye).addScaledVector(d, hi); p.y = standH(this.g.map, p.x / S, p.z / S);
        if (this.g.isWaterAt(p.x / S, p.z / S)) { this.impacts.puff(p, 0xdff3ff, 0.3, 0.5, 1.4); return; } // splash
        const gh2 = (x: number, z: number) => standH(this.g.map, x / S, z / S), e = 0.3;
        const nrm = new THREE.Vector3(gh2(p.x - e, p.z) - gh2(p.x + e, p.z), 2 * e, gh2(p.x, p.z - e) - gh2(p.x, p.z + e)).normalize();
        this.impacts.ground(p, 0xb9a37e, 0.16, nrm);
        this.vfx?.impact(p.x, p.y + 0.1, p.z, '#d8c4a0', true); return;
      }
    }
  }
  private cue: HTMLElement | null = null; private cueT = 0;
  /** t240: a word under the crosshair when a bite could not land. */
  private biteCue(t: string) { if (!this.cue) { this.cue = document.createElement('div'); this.cue.className = 'ps-cue'; this.el.cross.parentElement!.appendChild(this.cue); } this.cue.textContent = t; this.cueT = t ? 0.7 : 0; }
  /** Damage feedback HUD: red edge vignette (hit flash + low health pulse) and a direction arc toward the attacker. */
  private hurtFx(k: number) {
    this.hurtV = Math.min(1, this.hurtV + 0.45 + k * 0.5);
    const o = this.obj; let best: { x: number; y: number } | null = null, bd = Infinity;
    if (o instanceof Enemy) { // t240: you are the bug: where the shot came from, or the nearest gun that can have fired it
      if (Number.isFinite(o.lastFx)) best = { x: o.lastFx, y: o.lastFy };
      else for (const u of [...this.g.units, ...this.g.towers]) if (u.alive) { const dd = Math.hypot(u.x - o.x, u.y - o.y); if (dd < bd) { bd = dd; best = u; } }
      bd = 0;
    } else for (const e of this.g.enemies) if (e.alive && (e.hunt || e.blockedBy === o)) { const dd = Math.hypot(e.x - o.x, e.y - o.y); if (dd < bd) { bd = dd; best = e; } }
    if (!best || bd * S > 14) return;
    const ang = Math.atan2(best.y - o.y, best.x - o.x), same = this.ddirs.find((d) => Math.cos(d.ang - ang) > 0.94) ?? (this.ddirs.length >= 6 ? this.ddirs[0] : null); if (same) { same.ang = ang; same.t = 1.4; return; } // t297: a pack biting from one side is one arc, not one more for every bite
    const el = document.createElement('div'); el.className = 'ps-dd'; this.el.ddir?.appendChild(el);
    this.ddirs.push({ el, ang, t: 1.4 });
  }
  private hurtHud(dt: number) {
    const o = this.obj, frac = o instanceof Enemy ? o.hp / Math.max(1, o.maxHp) : o.health.frac;
    this.hurtV = Math.max(0, this.hurtV - dt * 1.6);
    const low = frac < 0.35 && this.alive && !this.spec ? (0.35 - frac) / 0.35 * (0.55 + 0.25 * Math.sin(performance.now() / 180)) : 0;
    const v = Math.min(1, Math.max(this.hurtV, low)); if (this.el.blood && Math.abs(+this.el.blood.style.opacity - v) > 0.01) this.el.blood.style.opacity = v.toFixed(2);
    // screen-space angle: 0 = straight ahead (top of the screen)
    const camAng = Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)); // map-space facing of the camera
    for (const d of this.ddirs) { d.t -= dt; const rel = d.ang - camAng; d.el.style.transform = `translate(-50%, -50%) rotate(${(rel * 180 / Math.PI).toFixed(1)}deg)`; d.el.style.opacity = Math.min(1, d.t).toFixed(2); if (d.t <= 0) d.el.remove(); }
    this.ddirs = this.ddirs.filter((d) => d.t > 0);
  }
  /** Hive Rounds buy stations in 3D: a dark pedestal, a glowing rim in the station colour, a floating
   *  spinning gem and a name / price label. Rebuilt when the station list arrives or changes. */
  private stationSign(name: string, line: string, color: string) {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d')!;
    c.fillStyle = 'rgba(10,14,20,0.82)'; c.beginPath(); c.roundRect?.(4, 4, 504, 120, 22); c.fill(); c.strokeStyle = color; c.lineWidth = 5; c.stroke();
    c.fillStyle = '#fff'; c.font = 'bold 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(name, 256, 46);
    c.fillStyle = color; c.font = 'bold 36px sans-serif'; c.fillText(line, 256, 96);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true })); label.scale.set(3.4, 0.85, 1); return label;
  }
  private stGrp: THREE.Group | null = null; private locker: THREE.Group | null = null; private stSig = '';
  private syncStations(dt: number) {
    const ov = this.g.overrun as unknown as { stations?: { id: string; x: number; y: number }[]; stationLabel?: (id: string) => { name: string; icon: string; color: string; price: string; kind: string } } | null;
    const list = ov?.stations ?? [];
    const sig = (this.fort ? 'F' : '') + (this.vm.walls ? 'W' : '') + list.map((s) => `${s.id}@${s.x},${s.y}:${s.id === 'drop' ? '' : ov?.stationLabel?.(s.id)?.price ?? ''}`).join('|');
    if (sig !== this.stSig) {
      this.stSig = sig;
      this.locker?.removeFromParent();
      if (this.stGrp) { this.scene.remove(this.stGrp); this.stGrp.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
      this.stGrp = null;
      if (list.length) {
        const grp = new THREE.Group(); grp.name = 'ov-stations';
        for (const st of list) {
          const lb = ov?.stationLabel?.(st.id); if (!lb || lb.kind === 'gate') continue; // gates: their own barricade (syncGates)
          const col = new THREE.Color(lb.color), gy = standH(this.g.map, st.x, st.y);
          const one = new THREE.Group(); one.position.set(st.x * S, gy, st.y * S);
          if (lb.kind === 'drop') { // t143 supply crate: olive box with straps + a tall beam you can see across the map
            const wood = new THREE.MeshStandardMaterial({ color: 0x5d6b3a, roughness: 0.85 }), strap = new THREE.MeshStandardMaterial({ color: 0x2b2b26, roughness: 0.6, metalness: 0.4 });
            const box = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.8, 0.8), wood); box.position.y = 0.4; box.rotation.y = 0.5;
            for (const dx of [-0.32, 0.32]) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.84, 0.84), strap); sp.position.set(dx, 0, 0); box.add(sp); }
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 8), new THREE.MeshBasicMaterial({ color: col })); lamp.position.y = 0.95; lamp.name = 'gem';
            const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.6, 40, 16, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); beam.position.y = 20; beam.name = 'beam';
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 40, 8, 1, true), new THREE.MeshBasicMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.5), transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); core.position.y = 20; one.add(core);
            const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d')!;
            c.fillStyle = 'rgba(10,14,20,0.82)'; c.beginPath(); c.roundRect?.(4, 4, 504, 120, 22); c.fill(); c.strokeStyle = lb.color; c.lineWidth = 5; c.stroke();
            c.fillStyle = '#fff'; c.font = 'bold 50px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lb.name, 256, 64);
            const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
            const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true })); label.scale.set(3.0, 0.75, 1); label.position.y = 2.2;
            one.add(box, lamp, beam, label); grp.add(one); continue;
          }
          if (lb.kind === 'gear') { // t224: the locker, its open side towards where the team starts
            const o = this.obj, had = this.locker, box = had ?? (this.locker = new THREE.Group()); one.add(box); grp.add(one); if (had) continue; // kept for the whole match: a supply drop rebuilds the other stations
            const body = gearLocker(OV_UNITS.filter((u) => !u.vehicle), col.getHex()); body.rotation.y = Math.atan2(o.x - st.x, o.y - st.y); body.name = 'gear';
            const label = this.stationSign(lb.name, 'Change character', lb.color); label.position.y = 3.55; box.add(body, label); continue;
          }
          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.0, 20), new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.6, metalness: 0.5 })); base.position.y = 0.5;
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: col })); rim.rotation.x = -Math.PI / 2; rim.position.y = 1.02;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 0.3 })); gem.position.y = 1.65; gem.name = 'gem';
          const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false })); glow.position.y = 3.5;
          const label = this.stationSign(lb.name, lb.price, lb.color); label.position.y = 2.9;
          one.add(base, rim, gem, glow, label); grp.add(one);
        }
        this.scene.add(grp); this.stGrp = grp;
      }
    }
    if (this.stGrp) {
      const t = performance.now() / 1000, cp = this.camera.position;
      for (const one of this.stGrp.children) one.visible = Math.hypot(one.position.x - cp.x, one.position.z - cp.z) > 0.9; // standing inside it: don't draw it around the camera
      this.stGrp.traverse((o) => { if (o.name === 'gear') (o.userData.tick as (t: number) => void)(t); if (o.name === 'beam') ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.3 + 0.12 * Math.sin(t * 4); if (o.name === 'gem') { o.rotation.y += dt * 1.6; o.position.y = 1.65 + Math.sin(t * 2 + o.parent!.position.x) * 0.08; } });
    }
  }
  /** t131: Hive Rounds gates in 3D — a timber barricade (posts, planks, X-brace, iron bands) across the way with a
   *  name / price board; it comes down (dust + a short sink) when the gate is bought. Collision: Overrun.gateBlocks. */
  /** t132: night on El Morro (Hive Rounds) */
  night: Night | null = null; esplanade: Esplanade | null = null;
  /** El Morro wall / arcade meshes (night: bullet holes are raycast into them) */
  private wallObjs: THREE.Object3D[] = [];
  private gtGrp: THREE.Group | null = null; private gtSig = ''; private gtFall: { o: THREE.Object3D; t: number }[] = [];
  private syncGates(dt: number) {
    const ov = this.g.overrun as unknown as { closedGates?: () => { id: string; a: [number, number]; b: [number, number] }[]; stationLabel?: (id: string) => { name: string; price: string; color: string } | undefined } | null;
    const list = ov?.closedGates?.() ?? [];
    const sig = (this.fort ? 'F' : '') + (this.vm.walls ? 'W' : '') + list.map((g) => g.id + ':' + (ov?.stationLabel?.(g.id)?.price ?? '')).join('|'); // rebuilt once the fort's cuts are in (heights change)
    if (sig !== this.gtSig) {
      const old = new Map((this.gtGrp?.children ?? []).map((o) => [o.name, o]));
      this.gtSig = sig;
      if (!this.gtGrp) { this.gtGrp = new THREE.Group(); this.gtGrp.name = 'ov-gates'; this.scene.add(this.gtGrp); }
      for (const [id, o] of old) if (!list.some((g) => 'gate:' + g.id === id)) { this.gtFall.push({ o, t: 0 }); o.name = ''; this.burst(o.position.x, o.position.y + 1, o.position.z, 0xd8c8a0, 14, 1.2); }
      const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b2c, roughness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.95 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.55, metalness: 0.7 });
      for (const gt of list) {
        const key = 'gate:' + gt.id, prev = old.get(key);
        if (prev) { this.gtGrp.remove(prev); prev.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
        const lb = ov?.stationLabel?.(gt.id);
        const ax = gt.a[0] * S, az = gt.a[1] * S, bx = gt.b[0] * S, bz = gt.b[1] * S, L = Math.hypot(bx - ax, bz - az) + 0.6;
        const mids = [0.35, 0.5, 0.65].map((t) => standH(this.g.map, gt.a[0] + (gt.b[0] - gt.a[0]) * t, gt.a[1] + (gt.b[1] - gt.a[1]) * t)).sort((p, q) => p - q), base = mids[1]; // the floor of the way (the ends sit in its walls)
        const one = new THREE.Group(); one.name = key; one.position.set((ax + bx) / 2, base, (az + bz) / 2); one.rotation.y = -Math.atan2(bz - az, bx - ax);
        const H = 2.7, add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, rz = 0) => { const me = new THREE.Mesh(geo, m); me.position.set(x, y, z); me.rotation.z = rz; me.castShadow = true; one.add(me); };
        for (const sx of [-1, 1]) add(new THREE.BoxGeometry(0.32, H + 3, 0.32), dark, sx * (L / 2 - 0.16), (H + 3) / 2 - 3, 0);
        for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(L - 0.1, 0.3, 0.09), wood, 0, 0.3 + i * 0.4, 0.2 * (i % 2 ? 1 : -1) * 0.4 + 0.12, (i % 2 ? 1 : -1) * 0.012);
        const dg = Math.atan2(H - 0.6, L - 0.6), dl = Math.hypot(H - 0.6, L - 0.6);
        for (const sg of [-1, 1]) add(new THREE.BoxGeometry(dl, 0.24, 0.08), dark, 0, H / 2, 0.24, sg * dg);
        for (const y of [0.55, H - 0.45]) add(new THREE.BoxGeometry(L - 0.05, 0.07, 0.24), iron, 0, y, 0.12);
        if (lb) {
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const c = cv.getContext('2d')!;
          c.fillStyle = '#2b1d12'; c.fillRect(0, 0, 512, 160); c.strokeStyle = '#a07a4a'; c.lineWidth = 8; c.strokeRect(6, 6, 500, 148);
          c.fillStyle = '#f3e6c8'; c.font = 'bold 50px serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lb.name.replace(/^\S+\s/, ''), 256, 56);
          c.fillStyle = lb.color; c.font = 'bold 40px sans-serif'; c.fillText(`${lb.price}  ·  F to open`, 256, 116);
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
          for (const sz of [1, -1]) { const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 })); board.position.set(0, 1.55, sz * 0.36); if (sz < 0) board.rotation.y = Math.PI; one.add(board); }
        }
        this.gtGrp.add(one);
      }
    }
    for (const f of this.gtFall) { f.t += dt; f.o.position.y -= dt * 2.4 * f.t; f.o.rotation.x = Math.min(1.4, f.t * 1.6); }
    for (const f of this.gtFall.filter((f) => f.t > 1.2)) { this.gtGrp?.remove(f.o); f.o.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
    this.gtFall = this.gtFall.filter((f) => f.t <= 1.2);
  }
  /** t78: turned monster ability (Pounce / Charge / Skitter / Spawn brood) — counted press, applied by the host. */
  bugAbility(n = 1) { if (this.isBug) { if (n === 3) this.ab3N++; else if (n === 2) this.ab2N++; else this.abN++; logEvent('possess: monster ability ' + n); } }
  /** t80: F — climb into the parked Raider / Scorpion you stand next to, or step out of the one you drive. */
  toggleVehicle(): boolean {
    const o = this.obj; if (!(o instanceof Unit) || !o.alive) return false;
    const ok = this.g.toggleVehicle(o) as boolean | undefined;
    logEvent('possess: vehicle ' + (o.data.vehicle ? 'enter ' : 'exit ') + o.data.id);
    return ok !== false;
  }
  /** What the tower you play can launch: the destroyer's nuke. */
  private towerAbil(): AbilityId[] { const o = this.obj; return o instanceof Tower && o.ability === 'nuke' ? ['nuke'] : []; }
  private ability(id: AbilityId) { if (this.obj instanceof Tower) { if (this.obj.useAbility(this.g)) logEvent('possess: tower ability ' + id); return; } if (this.obj instanceof Unit && this.g.useAbility(this.obj.squad, id)) logEvent('possess: ability ' + id); }
  private resize = () => { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.composer?.setPixelRatio(this.pr); this.composer?.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };

  // ------------------------------------------------------------------ per-frame
  private last0 = performance.now(); private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null; private ao: N8AOPass | null = null; /** t295 */ aoStats: ReturnType<typeof thriftyAo> | null = null; private cine: CinePass | null = null; private fxPass: FxPass | null = null; private hemi3: THREE.HemisphereLight | undefined;
  private envRT: THREE.WebGLRenderTarget | null = null; private floraGrp: THREE.Group | null = null; private lodT = 0;
  /** t51 post: two render passes (world, then viewmodel over cleared depth) + half-res bloom + ACES output. High quality only. */
  private buildPost() {
    if (!this.post) return; const on = this.gfx.on, ultra = this.gfx.preset === 'ultra';
    const c = this.camera, scene = this.scene, mistCol = new THREE.Color(), MOONMIST = new THREE.Color(0.05, 0.065, 0.095);
    const world = new RenderPass(scene, c);
    const vm = new RenderPass(this.hands3, c); vm.clear = false; vm.clearDepth = true;
    const wr = world.render.bind(world), vr = vm.render.bind(vm);
    world.render = (...a: Parameters<RenderPass['render']>) => { c.layers.set(0); wr(...a); };
    vm.render = (...a: Parameters<RenderPass['render']>) => this.hands3.render(this.renderer, () => vr(...a)); // t297
    const comp = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.touch ? 0 : 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.35, 0.92); { const hp = this.bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('float v = luminance( texel.xyz );', 'if ( ! ( texel.r >= 0.0 && texel.g >= 0.0 && texel.b >= 0.0 && texel.r + texel.g + texel.b < 3000.0 ) ) texel = vec4( 0.0 ); float v = luminance( texel.xyz );'); } /* one pixel that is no number became a black block */
    // t138: ambient occlusion (n8ao, CC0, N8python) replaces the world render pass: contact shadows where walls meet the
    // deck, inside embrasures and arcades, under cannons and tombs. Half-res with depth-aware upsampling keeps it ~1-2 ms.
    // ?ao=0 turns it off (A/B); the viewmodel pass stays un-occluded on top.
    if (on.ao && new URLSearchParams(location.search).get('ao') !== '0') {
      try {
        const ao = new N8AOPass(scene, c, innerWidth, innerHeight), cf = ao.configuration;
        ao.setQualityMode(ultra ? 'High' : 'Medium'); cf.halfRes = !ultra; cf.gammaCorrection = false;
        cf.aoRadius = 2.0; cf.distanceFalloff = 1.0; cf.intensity = 2.2;
        ao.beautyRenderTarget.samples = this.touch ? 0 : 4;
        const ar = ao.render.bind(ao);
        ao.render = (...a: Parameters<N8AOPass['render']>) => { c.layers.set(0); ar(...a); };
        this.aoStats = thriftyAo(ao); this.ao = ao; comp.addPass(ao);
      } catch { comp.addPass(world); }
    } else comp.addPass(world);
    if (on.rays || on.dof || on.motion || on.mist || on.ssr) { // t259: the sun's own direction and colour, as the day cycle moves them
      this.cine = new CinePass(c, { rays: on.rays, dof: on.dof, motion: on.motion, depth: () => this.ao?.beautyRenderTarget.depthTexture ?? null, sun: this.sunDir, colour: this.sun.color,
        strength: () => { const low = 0.2 + 0.6 * THREE.MathUtils.smoothstep(-this.sunDir.y, -0.7, -0.38), n = this.g.dayMix.n; return low + (0.45 - low) * n; },
        puddles: PUD.on && PUD.ssr && this.ao ? { on: () => PUD.rain.value > 0.02, hor: PUD.hor.value, zen: PUD.zen.value } : null,
        mist: on.mist && this.ao && !this.undead ? { sea: this.ocean?.level ?? 0, ground: () => standH(this.g.map, c.position.x / S, c.position.z / S), amount: () => Math.max(mistAt(this.g.dayMix.u), this.g.overrun?.fog?.k ?? 0), colour: () => { const n = visualNightness(this.g.dayMix.u); return mistCol.copy((scene.fog as THREE.Fog).color).multiplyScalar(0.9).lerp(MOONMIST, n * 0.7); }, lights: (e) => this.glow?.around(e, MIST.lamps) ?? { k: 0, l: [] } } : null }); comp.addPass(this.cine);
    }
    if (this.ao && on.particles) comp.addPass(this.fxPass = new FxPass(c, () => this.vfx, () => this.ao?.beautyRenderTarget.depthTexture ?? null)); // t292: fire, smoke and their light
    comp.addPass(vm); comp.addPass(this.bloom); comp.addPass(this.fpLook && (this.fpLook.info.on || this.fpLook.info.lens || this.gfx.look !== 'natural') ? this.fpLook.pass(this.gfx.look) : new OutputPass());
    for (const p of comp.passes) { const n = p === this.ao ? 'world+AO' : p === world ? 'world' : p === vm ? 'hands' : p === this.cine ? 'camera' : p === this.fxPass ? 'particles' : p === this.bloom ? 'bloom' : 'colour', f = p.render.bind(p); p.render = (...a: Parameters<typeof f>) => this.perf.pass(n, () => f(...a)); } // t248
    this.composer = comp;
  }
  readonly gfx = resolveGfx(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window); private perf!: Perf; private prMax = 1; private showPerf = !!readGfx().perf;
  /** t248: anything that needs the picture after it is drawn (ambient occlusion, bloom, lens). */
  private get post() { return this.vm.quality !== 'low' && this.postOn; }
  private get postOn() { const o = this.gfx.on; return this.gfx.tier !== 'low' && (o.ao || o.bloom || o.lens || o.rays || o.mist || o.ssr || o.dof || o.motion); }
  private get fewFx() { return this.touch || !this.gfx.on.particles; }
  /** t248 the Graphics menu; what changed there needs a fresh world. */
  private graphics = () => openGraphics(() => { this.showPerf = !!readGfx().perf; if (JSON.stringify(resolveGfx(this.touch)) === JSON.stringify(this.gfx)) return; const again = this.host.again; if (this.g.paused) this.setPause(false); this.exit(undefined, true); again?.(); });
  private pinQ = false; fpLook: Look | null = null;
  /** Slow frames even without bloom: no HDRI env, no sun shadows, Lambert plants. */
  private dropToLow() {
    this.fpLook?.dropToLow(); this.vm.quality = 'low'; setMatQuality(0); setAntiTileQuality(0); this.scene.environment = null; this.sun.castShadow = false; this.farSh?.off(); this.renderer.shadowMap.enabled = false; this.ocean?.setMode('low'); (this.clouds?.userData.setLow as (() => void) | undefined)?.();
    (this.floraGrp?.userData.setDetail as ((d: number) => void) | undefined)?.(0);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    console.info('[possess] slow frames: low quality');
  }
  private dropPost() {
    if (!this.composer) return; this.ao?.dispose(); this.ao = null; this.cine?.dispose(); this.cine = null; this.fxPass?.dispose(); this.fxPass = null; this.composer.dispose(); this.composer = null; this.bloom = null; this.fpLook?.dropPost(this.root); this.vm.quality = 'medium'; setMatQuality(1); setAntiTileQuality(1); this.ocean?.setMode('medium');
    console.info('[possess] slow frames: bloom + AO off');
  }
  /** 2026-11-19: 0..1 how close the eye is to open water (distance to the nearest water cell, +a bit when facing the sea) — surf ambience level. */
  private seaNear(): number {
    const o = this.ocean; if (!o) return 0.5;
    const c = this.camera.position, d = o.waterDist(c.x, c.z), ss = (e0: number, e1: number, x: number) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const ahead = o.waterDist(c.x - Math.sin(this.yaw) * 35, c.z - Math.cos(this.yaw) * 35);
    const near = Math.min(1, (1 - ss(4, 80, d)) * 0.8 + (1 - ss(2, 30, ahead)) * 0.3);
    o.info.near = +near.toFixed(2); return near;
  }
  /** Sun shadow box centred ~40% of its radius ahead of the eye, snapped to texels so edges don't shimmer. */
  private placeSun(eye: THREE.Vector3) {
    const f = this.v2.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(SH_R * 0.4).add(eye);
    const tx = (SH_R * 2) / 2048; f.x = Math.round(f.x / tx) * tx; f.z = Math.round(f.z / tx) * tx;
    this.glareNow = this.calls3d?.glare(this.sun, this.hemi3, eye, this.g.reduceFlash) ?? null; const dir = this.glareNow?.dir ?? this.sunDir; // t293
    this.farSh?.place(eye, dir);
    this.sun.position.copy(f).addScaledVector(dir, 80); this.sun.target.position.copy(f); this.sun.target.updateMatrixWorld();
  }
  private loop = (now: number) => {
    if (!this.alive) return;
    this.raf = requestAnimationFrame(this.loop); // t233: first, so an error in this frame can't stop the picture for good
    try { this.frame(now); this.bad = 0; } catch (e) {
      if (now - this.badT > 1000) { this.badT = now; console.error('[fp loop]', e); logEvent('fp error: ' + String((e as Error)?.message ?? e).slice(0, 120)); }
      if (++this.bad >= 90) this.rebuild();
    }
  };
  /** t233: leave and come back with a fresh renderer (the phone took the graphics away, or every frame fails). At most three times in a minute. */
  private rebuild() {
    if (!this.alive) return; const t = performance.now(); while (rebuilds.length && t - rebuilds[0] > 60000) rebuilds.shift();
    const again = rebuilds.length < 3 ? this.host.again : undefined; rebuilds.push(t); console.warn('[possess] rebuilding the view'); this.exit(again ? undefined : 'The 3D view had a problem', true); again?.();
  }
  private warmed = false; private warming = false; private drawn = false;
  /** t237: nothing is drawn behind the deploy curtain until the scene is in, and then its materials are prepared by the graphics driver in the background. False = not yet. */
  private warm(): boolean {
    if (this.curtainDone) return (this.warmed = true);
    if (this.warming || !this.worldReady || this.vm.kind === 'box') return false;
    this.warming = true; const r = this.renderer, rt = r.getRenderTarget(), cube = r.getActiveCubeFace(), mip = r.getActiveMipmapLevel();
    type Prog = { isReady(): boolean; program?: unknown };
    type Props = { currentProgram?: Prog; programs?: Map<string, Prog> };
    let left: [THREE.Material, Prog][] = [];
    const compiled = new Set<Prog>();
    const compile = (hands = false) => {
      let mats: unknown; if (hands) this.hands3.render(r, () => { mats = r.compile(this.hands3, this.camera); }); else mats = r.compile(this.scene, this.camera);
      for (const m of mats as Iterable<THREE.Material>) {
        const p = (r.properties.get(m) as Props).currentProgram;
        if (p && !compiled.has(p)) { compiled.add(p); left.push([m, p]); }
      }
    };
    try {
      if (this.composer) r.setRenderTarget(this.composer.readBuffer);
      // GMMG-49: night lights remain hidden by day, so daytime materials pay no extra per-pixel cost.
      // Prepare the alternate day/night light setup behind the curtain; three keeps both programs on each material.
      const g = this.cycle3d ? this.night?.group : undefined;
      if (g && !this.ctxLost) {
        const tops: THREE.Object3D[] = [g], was = tops.map((o) => o.visible), lit = this.g.dayMix.n > 0.3;
        try {
          for (const o of tops) o.visible = !lit;
          try { compile(); } catch (e) { console.warn('[possess] warm day/night', e); }
        } finally { tops.forEach((o, i) => { o.visible = was[i]!; }); }
      }
      // Pre-warm SkinnedMesh PBR + depth shader programs behind the loading curtain so first M2M spawn doesn't hitch.
      const skinGeo = new THREE.BufferGeometry();
      skinGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.01, 0, 0, 0, 0.01, 0], 3));
      skinGeo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
      skinGeo.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1], 2));
      skinGeo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 4));
      skinGeo.setAttribute('skinWeight', new THREE.Float32BufferAttribute([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0], 4));
      const skinTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
      skinTex.needsUpdate = true;
      const skinMat = new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.7, metalness: 0.1 });
      const b0 = new THREE.Bone(), b1 = new THREE.Bone(); b0.add(b1);
      const skinMesh = new THREE.SkinnedMesh(skinGeo, skinMat);
      skinMesh.castShadow = r.shadowMap.enabled;
      const skinSkel = new THREE.Skeleton([b0, b1]);
      skinMesh.add(b0); skinMesh.bind(skinSkel);
      skinMesh.position.set(0, -500, 0);
      this.scene.add(skinMesh);
      try {
        compile(); compile(true); // t297: and the gun under its own lights
      } finally {
        this.scene.remove(skinMesh);
        skinSkel.dispose();
        skinGeo.dispose();
        skinMat.dispose();
        skinTex.dispose();
      }
    } catch (e) { console.warn('[possess] warm', e); }
    finally { r.setRenderTarget(rt, cube, mip); compiled.clear(); }
    // three's own compileAsync throws from a timer when a material goes away while it waits (you left, a placeholder model was swapped)
    const wait = () => {
      if (!this.alive) { this.warming = false; return; }
      if (this.ctxLost) { left = []; }
      else left = left.filter(([m, p]) => {
        const props = r.properties.get(m) as Props;
        let kept = false; if (props.programs) for (const q of props.programs.values()) if (q === p) { kept = true; break; }
        return kept && !p.isReady();
      });
      if (left.length) setTimeout(wait, 15); else this.warmed = true;
    };
    setTimeout(wait, 15);
    return false;
  }
  /** t237: metres from the body to the ground under the crosshair (a very long way if it points at the sky). */
  private crossGround(d: THREE.Vector3): number {
    const c = this.ray.ray.origin, o = this.obj, m = this.g.map, L = Math.max(0.05, Math.hypot(d.x, d.z));
    for (let t = 4; t < 220; t += t < 40 ? 0.7 : 1.6) { const x = c.x + d.x * t, z = c.z + d.z * t; if (c.y + d.y * t < standH(m, x / S, z / S)) return Math.round(Math.max(4, Math.hypot(x - o.x * S, z - o.y * S) * 10)) / 10; }
    return Math.round(THROW.reachM * Math.min(1, 0.6 + Math.max(0, d.y / L)));
  }
  private frame(now: number) {
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    groundTime.value += dt; this.war?.update(dt, this.camera); this.ocean?.update(dt); if (this.ocean) WET.time.value = this.ocean.mat.uniforms.uTime.value as number;
    if (this.spray) { const cr = this.g.fpAudio?.crashes?.(); this.spray.update(this.g.paused ? 0 : dt, this.camera, this.renderer.domElement.height, this.g.paused ? -1 : (cr ?? -1)); }
    this.fpsAcc += Math.min(1, (now - this.last0) / 1000); if (this.curtainDone && !document.hidden) this.perf.frame(now - this.last0); this.last0 = now; this.fpsN++; if (this.fpsAcc >= 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; if (!this.curtainDone) this.calmAt = now + 2000; else if (now > this.calmAt) this.governor(); }
    if (!this.tick(dt)) return; this.introCam(dt);
    if (!this.warmed && !this.warm()) return;
    if (this.ctxLost) { if (document.hidden) this.lostAt = now; else if (now - this.lostAt > 2500) this.rebuild(); return; }
    // two passes: world, then the viewmodel (layer 1) over a cleared depth buffer so walls never clip the gun/hands
    this.lodT -= dt; if (this.lodT <= 0 && this.floraGrp) { this.lodT = 0.12; (this.floraGrp.userData.updateLod as (c: THREE.Camera) => void)(this.camera); }
    if (this.g.net !== 'solo') { this.camera.updateMatrixWorld(); (this.tags ??= new NameTags(this.root, S, { top: (o) => this.headTop(o), blocked: (x, y, z) => !!this.space.blocked(this.occl, this.camera.position, x, y, z) })).sync(this.g, this.ov2 ?? null, this.camera, this.obj); }
    const r = this.renderer, c = this.camera; this.perf.show(this.root, this.showPerf, () => `${Math.round(this.renderer.domElement.width)}x${this.renderer.domElement.height}`);
    const cull = this.enemyCull, dark = this.glareNow?.on();
    try {
      this.softSh.hard = true; try { this.farSh?.draw(r); } finally { this.softSh.hard = false; }
      if (this.curtainDone) {
        const t0 = performance.now();
        cull.begin(c, r, this.sun, this.scene, this.g);
        if (cull.enabled) {
          for (const set of this.enemySets.values()) {
            cull.cull(set.parts);
            if (set.far) cull.cull(set.far.parts);
            if (set.eyes && set.eyes.visible && set.eyes.count > 0) {
              cull.cull(this.singleList(set.eyes), set.far ? this.eyeBody(set.eyes, set.parts, set.far.parts) : set.parts);
            }
          }
          for (const m of this.bloonMeshes.values()) if (m.count > 0) cull.cull(this.singleList(m));
          if (this.bloonMesh?.count > 0) cull.cull(this.singleList(this.bloonMesh));
          if (this.bugMesh?.count > 0) cull.cull(this.singleList(this.bugMesh));
        }
        cull.stats.ms = performance.now() - t0;
        cull.finish(this.scene, c, r);
      }
      this.drawView(dt);
    } finally { cull.restore(); dark?.(); }
    if (this.fineMesh && this.fineOk == null) this.checkFine(); this.drawn = true;
  }
  private enemyCull = new EnemyCull(); private viewCull = new ViewCull(); private groundLod = new GroundLod();
  /** P2: balloons and bosses that showed their light far copy last frame (hysteresis) */ private farWas = new WeakSet<Enemy>(); private bossFar = new Map<string, THREE.BufferGeometry[] | null>();
  private enemySingle = new WeakMap<THREE.InstancedMesh, THREE.InstancedMesh[]>();
  private enemyEyeBodies = new WeakMap<THREE.InstancedMesh, THREE.InstancedMesh[]>();
  private eyeBody(eyes: THREE.InstancedMesh, near: THREE.InstancedMesh[], far: THREE.InstancedMesh[]) { let l = this.enemyEyeBodies.get(eyes); if (!l) { l = [...near, ...far]; this.enemyEyeBodies.set(eyes, l); } return l; }
  private singleList(m: THREE.InstancedMesh) { let l = this.enemySingle.get(m); if (!l) { l = [m]; this.enemySingle.set(m, l); } return l; }
  /** t272: the dragon makes its entrance: playing alone, the camera leaves you for a moment and flies round it (any key or touch brings you straight back). */
  private intro: { e: Enemy; t: number; fov: number; gun: boolean; end: () => void } | null = null;
  private introCam(dt: number) {
    const g = this.g; if (!this.intro) {
      const e = g.enemies.find((q) => q.data.drake && q.alive && !q.ally && !q.hunt && q.progress > 30); if (!e || !this.drakes3d?.ready || !this.obj.alive || !introduce(e) || g.net !== 'solo' || g.paused || this.isBug || this.spec || e.drg || e.hp < e.maxHp * 0.8 || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const end = () => { if (this.intro && this.intro.t > 0.35) this.intro.t = INTRO_S; }; this.intro = { e, t: 0, fov: this.camera.fov, gun: this.gun.visible, end }; addEventListener('pointerdown', end, true); this.root.classList.add('intro');
    }
    const q = this.intro, e = q.e; q.t += dt; const c = this.camera; if (q.t >= INTRO_S || !e.alive || !this.obj.alive) { this.introOver(); return; }
    const k = q.t / INTRO_S, s = k * k * (3 - 2 * k), a = e.ang + 0.35 + 1.25 * s, d = 27 - 8 * s, x = e.x * S, z = e.y * S, y = this.ey(e), cx = x + Math.cos(a) * d, cz = z + Math.sin(a) * d; c.position.set(cx, Math.max(standH(g.map, cx / S, cz / S) + 1.8, y - 5 + 6 * s), cz); c.lookAt(x + Math.cos(e.ang) * 3, y + 1, z + Math.sin(e.ang) * 3); c.fov = 58; c.updateProjectionMatrix(); this.gun.visible = false;
  }
  private introOver() { const q = this.intro; if (!q) return; this.intro = null; removeEventListener('pointerdown', q.end, true); this.root.classList.remove('intro'); dropIntro(); this.camera.fov = q.fov; this.camera.updateProjectionMatrix(); this.gun.visible = q.gun; }
  private drawView(dt: number) {
    const r = this.renderer, c = this.camera; this.viewCull.update(this.scene, c, this.seaMirror ? this.ocean!.level : null, [this.grass, this.ocean]); this.groundLod.prepare(this.scene); // t290
    if (this.gfx.on.mirror && this.gfx.on.water && this.ocean && this.composer) { this.seaMirror ??= new SeaMirror(this.ocean, this.gfx.preset === 'ultra' ? { scale: 0.6, every: 1 } : { scale: this.touch ? 0.3 : 0.4, every: this.touch ? 3 : 2 }); const m = this.seaMirror; this.groundLod.use('water', c); try { this.perf.pass('sea mirror', () => m.update(r, this.scene, c)); } finally { this.groundLod.restore(); } } else if (this.seaMirror) { this.seaMirror.dispose(); this.seaMirror = null; } // t278
    this.groundLod.use('far', c); try {
    if (this.composer && this.bloom) {
      if (this.cine) this.cine.dof = this.intro ? 0.9 : this.canScope ? 0 : this.adsK * 0.7; // a scope's picture stays sharp from edge to edge
      // high quality: world + viewmodel render passes -> light bloom (off with '⚡ Reduce flashing') -> ACES/sRGB output
      this.bloom.enabled = this.gfx.on.bloom && !this.g.reduceFlash; this.composer.render(dt);
    } else {
      c.layers.set(0); r.autoClear = true; this.perf.pass('world', () => r.render(this.scene, c));
      r.autoClear = false; r.clearDepth(); this.hands3.render(r, () => r.render(this.hands3, c)); // t297
    }
    } finally { this.groundLod.restore(); }
  }
  private tags: NameTags | null = null; private tops = new WeakMap<object, number>();
  /** t234: where a name floats over a body, in metres. Models are measured once. */
  private headTop(o: Unit | Enemy | Tower): number {
    const gh = standH(this.g.map, o.x, o.y), of = (m: THREE.Object3D | undefined, base: number) => {
      if (!m) return 0; let h = this.tops.get(m); if (h == null) { m.updateWorldMatrix(true, true); h = new THREE.Box3().setFromObject(m).max.y - base; if (!(h > 0.3 && h < 60)) return 0; this.tops.set(m, h); } return h;
    };
    if (o instanceof Tower) { const m = this.towerModels.get(o); return gh + (of(m && (m.model ?? m.head), gh) || 3) + 0.35; }
    if (o instanceof Enemy) { const y = this.ey(o); return y + (of(this.bossModels.get(o), y) || enemyR(o) * 1.2) + 0.35; }
    if (o.data.flies) return this.airOf(o) + 4.4;
    return gh + (o.data.vehicle ? of(this.unitVeh.get(o)?.g, gh) || 2.6 : 1.9) + 0.12;
  }
  /** t108: the fine El Morro / Isla de Cabras ground mesh + whether its custom shader linked (null = not drawn yet). */
  private fineMesh: THREE.Group | null = null; private fineOk: boolean | null = null;
  private checkFine() {
    let mat: THREE.Material | null = null; this.fineMesh!.traverse((o) => { if (!mat && (o as THREE.Mesh).isMesh) mat = (o as THREE.Mesh).material as THREE.Material; });
    if (!mat) return;
    const prog = (this.renderer.properties.get(mat) as { currentProgram?: { diagnostics?: { runnable: boolean } } }).currentProgram;
    if (!prog) return; // not compiled yet
    this.fineOk = prog.diagnostics?.runnable !== false;
    if (!this.fineOk) { // plain photo-draped ground: no detail textures, but the player always has a floor
      const plain = new THREE.MeshLambertMaterial({ map: this.groundPhoto });
      this.fineMesh!.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = plain; });
      console.warn('[possess] fine ground shader failed -> plain material');
    }
    this.vm.fineOk = this.fineOk;
  }
  /** t248 test hook: settings, frame times, GPU time per pass, resolution scale. */
  gfxState() { return { gfx: this.gfx, post: this.composer?.passes.length ?? 0, ao: !!this.ao, cine: this.cine ? { ...this.cine.info } : null, glow: this.glow?.stats ?? null, bloom: !!this.bloom?.enabled, env: !!this.scene.environment, shadows: this.renderer.shadowMap.enabled, look: this.fpLook?.info, tex: { ...msInfo }, puddles: PUD.on ? { rain: PUD.rain.value, sky: !!PUD.sky.value } : null, land: { rocks: this.fineMesh?.userData.rocks ?? 0, moved: this.fineMesh?.userData.moved ?? 0 }, pr: this.pr, prMax: this.prMax, perf: this.perf.stats(), gpu: { ...this.perf.gpu }, timers: this.perf.timers, errors: this.vm.shaderErrors ?? 0 }; }
  /** t108 test hook: most texture samplers any linked program uses vs the GPU limit. */
  samplerAudit() {
    const gl = this.renderer.getContext(); let max = 0, name = '';
    for (const p of (this.renderer.info.programs ?? []) as unknown as { program: WebGLProgram; name: string }[]) {
      const n = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) as number; let k = 0;
      for (let i = 0; i < n; i++) { const u = gl.getActiveUniform(p.program, i); if (u && (u.type === gl.SAMPLER_2D || u.type === gl.SAMPLER_CUBE || u.type === 0x8B62 /* SAMPLER_2D_SHADOW */ || u.type === 0x8DC1 /* 2D_ARRAY */ || u.type === 0x8B5F /* 3D */)) k += u.size; }
      if (k > max) { max = k; name = p.name; }
    }
    return { max, name, limit: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number, fineOk: this.fineOk, errors: this.vm.shaderErrors ?? 0 };
  }
  private msReady: Promise<unknown> = Promise.resolve(); private msMine = -1;
  private upAt = -1e9; private upWait = 12; private fast = 0; /** t296: loading stutters, behind the curtain and right after it, say nothing about the machine: they used to lower the resolution (and remember it) or switch effects off */ private calmAt = 0;
  /** Day and night cost differently, so each remembers its own scale (per preset). */
  private scaleWas = '';
  private get scaleKey() { return `bof.scale.${this.gfx.preset}.${this.g.dayMix.n > 0.45 ? 'night' : 'day'}`; } // (t296: in a match with day and night, whichever it is now)
  private setScale(pr: number) { this.pr = pr; this.renderer.setPixelRatio(pr); this.resize(); try { localStorage.setItem(this.scaleKey, (pr / this.prMax).toFixed(3)); } catch { /* private browsing */ } }
  private governor() {
    if (this.gfx.on.dynres && this.scaleWas !== this.scaleKey) { // t296: nightfall or daybreak: back to what this machine managed at that hour
      const first = !this.scaleWas; this.scaleWas = this.scaleKey; let k = 0; try { k = +(localStorage.getItem(this.scaleKey) ?? 0); } catch { /* private browsing */ }
      const pr = Math.max(0.6, this.prMax * k); if (!first && k > 0.2 && k <= 1 && Math.abs(pr - this.pr) > 0.02) { this.setScale(pr); this.slow = this.fast = 0; return; }
    }
    if (this.fps < 45) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    const lo = Math.min(0.6, this.prMax), least = !this.gfx.on.dynres || this.pr <= lo + 0.001; // (t296: effects go only once fewer pixels did not help)
    if (least && !this.pinQ && this.slow >= 3 && this.fps < (this.composer ? 38 : 24) /* (t297: a laptop used to stay at 25 to 37 frames with every effect on and the picture already at its coarsest) */ && this.vm.quality !== 'low') { if (this.composer) this.dropPost(); else this.dropToLow(); this.slow = 0; return; }
    // t248 dynamic resolution: 10 % steps down when slow, 6 % back up after a steady while; a step up that didn't hold makes the next try wait longer
    if (!this.gfx.on.dynres) return;
    if (this.slow >= 3 && this.pr > lo) { if (performance.now() - this.upAt < 6000) this.upWait = Math.min(240, this.upWait * 2); this.setScale(Math.max(lo, this.pr * (this.fps < 24 ? 0.8 : 0.9))); this.slow = this.fast = 0; }
    else if (this.fps < 56 || this.slow) this.fast = 0;
    else if (++this.fast >= this.upWait && this.pr < this.prMax) { this.fast = 0; this.upAt = performance.now(); this.setScale(Math.min(this.prMax, this.pr * 1.06)); }
  }
  /** Eye point (metres) of the possessed entity. */
  private eye(): THREE.Vector3 {
    const o = this.obj;
    const gh = standH(this.g.map, o.x, o.y);
    if (o instanceof Enemy) return this.v.set(o.x * S, (o.ov.alt ?? (o.data.id === 'bramble' ? this.hoverAt.get(o) ?? gh + VINE.hoverM : gh)) + this.bugEye, o.y * S);
    if (o instanceof Tower) return this.v.set(o.x * S, gh + this.body.h + 0.3 + this.body.h * 0.1, o.y * S);
    if (o.data.flies) return this.v.set(o.x * S, this.airOf(o) + 1.5, o.y * S);
    return this.v.set(o.x * S, gh + (o.data.id === 'scorpion' ? 3.3 : o.data.vehicle ? 2.4 : 1.65), o.y * S);
  }
  // ------------------------------------------------------------------ t197: watching the team while you're down
  /** Watching an ally from outside (you're on the ground); `obj` is then that ally. */
  spec = false; private specBar: SpecBar | null = null; private downed: DownedMarks | null = null; private lostT = 0; private specD = 4.2;
  private lobs3d: Lobs3d | null = null; danger: Danger3D | null = null;
  private get ov2() { return this.g.overrun as unknown as Overrun | null; }
  private allies() { return this.ov2?.survivors().filter((p) => p.unit?.alive) ?? []; }
  private startSpec(u: Unit) {
    this.spec = true; this.obj = u; this.setAds(false); this.firing = this.padFire = false; this.sprint = false; this.keys.clear();
    this.build?.toggle(false); this.perkKit?.close();
    this.flashT = 0; this.flash.visible = false; this.flashLight.intensity = 0; // the last shot's light must not hang over the ally you watch
    this.root.classList.add('spec'); this.gun.visible = false; this.specName(); this.behind(u);
    if (this.engOn) { this.engOn = false; this.g.fpAudio?.engine(false, 0, false); }
  }
  private endSpec(u: Unit) {
    this.spec = false; leafClear.value = 0; this.obj = u; this.lostT = 0; this.lastHp = -1; this.lastShot = -1; this.gun.visible = true; this.raiseK = 1; this.root.classList.remove('spec'); if (this.specBar) this.specBar.el.hidden = true;
    this.pitch = 0; this.specName(); this.g.possessCtl(u, this.ctl);
  }
  /** Turn the view to look the way `u` is looking. */
  private behind(u: Unit) { const a = u.manual?.aim ?? (u.facing > 0 ? 0 : Math.PI); this.yaw = Math.atan2(-Math.cos(a), -Math.sin(a)); this.pitch = -0.12; }
  private specName() { const nm = this.root.querySelector('.ps-me .nm'), o = this.obj; if (nm && this.ovr && o instanceof Unit && !this.kit) nm.textContent = ovUnit(o.data.id).name; }
  /** Watch the next (1) / previous (-1) ally still standing. */
  specStep(d: number) {
    const L = this.allies(); if (!this.spec || !L.length) return;
    const i = L.findIndex((p) => p.unit === this.obj), u = L[(i + d + L.length * 2) % L.length].unit!; if (u === this.obj) return;
    this.obj = u; this.specName(); this.behind(u);
  }
  /** Follow the local player's fate: down -> watch, revived (or Second Wind) -> back in your own shoes, turned -> leave. False = left. */
  private specSync(dt: number): boolean {
    const p = this.ov2?.me, o = this.obj; if (!p || !(o instanceof Unit)) return true;
    if (p.role === 'survivor' && p.unit?.alive) { if (p.unit !== o) this.endSpec(p.unit); return true; }
    if (p.role === 'down') {
      const L = this.allies(); this.lostT = 0;
      if (!this.spec) this.startSpec(L[0]?.unit ?? o); else if (!o.alive && L.length) { this.obj = L[0].unit!; this.specName(); this.behind(L[0].unit!); }
      return true;
    }
    if (p.role === 'survivor' && (this.lostT += dt) < 1.5) { if (!this.spec && !o.alive) this.startSpec(o); return true; } // just fell: the host's verdict is a moment away
    if (this.spec || !o.alive) { this.exit(); return false; }
    return true;
  }
  /** One frame of watching: a camera over the ally's shoulder that you can turn freely. */
  private specTick(dt: number): boolean {
    this.level(this.obj.x, this.obj.y);
    const g = this.g, o = this.obj as Unit, S0 = S, h = o.data.flies ? this.airOf(o) : standH(g.map, o.x, o.y), pivot = new THREE.Vector3(o.x * S0, h + (o.data.vehicle ? 2.8 : 1.9), o.y * S0);
    this.camera.rotation.set(this.pitch, this.yaw, 0); const back = new THREE.Vector3(0, 0, 1).applyEuler(this.camera.rotation);
    const far = o.data.flies ? 15 : o.data.vehicle ? 7.5 : 4.2, w = this.occl.hit(pivot, back, far + 0.3), want = Math.max(0.6, w ? w.dist - 0.3 : far);
    this.specD = want < this.specD ? want : this.specD + (want - this.specD) * Math.min(1, dt * 4);
    const eye = pivot.clone().addScaledVector(back, this.specD); eye.y = Math.max(eye.y, standH(g.map, eye.x / S0, eye.z / S0) + 0.35);
    this.camera.position.copy(eye); this.gun.visible = false; this.wall = null; leafClear.value = this.specD > 2 ? this.specD : 0;
    if (this.fovNow !== 70) { this.fovNow = 70; this.camera.fov = 70; this.camera.updateProjectionMatrix(); }
    this.sky.position.copy(eye); this.placeSun(eye); (this.clouds?.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    this.occl.pump(this.locked || pad.active ? 4 : 8); if (!this.occl.pending) this.bump.pump(3); this.ctl.aim = Math.atan2(-Math.cos(this.yaw), -Math.sin(this.yaw)); this.ctl.fire = false; this.ctl.target = null;
    g.fpAudio?.ambient?.(g.paused ? null : g.map.id === 'morro' ? 'morro' : this.isCabras ? 'cabras' : null, eye.y, this.seaNear(), !!this.night);
    const ear = this.earOf(); ear.x = eye.x; ear.y = eye.y; ear.z = eye.z; ear.yaw = this.yaw; ear.hp = 1; ear.who = null; g.fpAudio?.listener?.(ear);
    this.ambient(dt, eye); const ov = this.ov2, me = ov?.me;
    if (ov && me?.role === 'down') {
      const bar = (this.specBar ??= new SpecBar(this.root, (d) => this.specStep(d))), L = this.allies(); bar.el.hidden = false;
      bar.update(ov, me, L.find((p) => p.unit === o) ?? null, L.length > 1, this.touch, pad.active);
    }
    this.hud(dt); return true;
  }
  private earOf() { const g = this.g; return this.ear ??= { x: 0, y: 0, z: 0, yaw: 0, S, ground: (px: number, py: number) => standH(g.map, px, py), hrtf: true, cap: 14 }; }
  /** The living world around the view, whoever is looking. */
  private ambient(dt: number, eye: THREE.Vector3) {
    const g = this.g; breezeTime.value = g.time;
    this.grass?.tick(eye, g.time); this.kites?.(g.time);
    this.morro?.update(dt); this.cabras?.update(dt); this.openProps?.update(dt, g.paused, g.reduceFlash, this.ocean);
    // 2026-12-22: moored vessels creak and lap positionally (nothing requested while paused: the rig holds still)
    if (this.openProps && g.fpAudio?.at3d) for (const hs of this.openProps.drainSounds()) g.fpAudio.at3d(hs.kind, hs.px, hs.py, 0.6);
    else this.openProps?.drainSounds();
    this.syncParked(); if (this.m2mGroundProbe) this.driveGroundProbe(dt); this.syncEntities(dt); if (this.m2mGroundProbe) this.recordGroundProbe(dt); this.syncElemIcons(); this.syncFused(); this.mirrorScreen(dt); // t270
    if (this.ov2?.downed) (this.downed ??= new DownedMarks(this.scene, S, (x, y) => standH(g.map, x, y))).sync(this.ov2, this.camera.position);
  }
  /** Returns false once possession ended. */
  tick(dt: number): boolean {
    if (this.ovr && !this.isBug && !this.isTower && this.g.state === 'playing') { if (!this.specSync(dt)) return false; if (this.spec) { if (this.g.speed !== 1) this.g.speed = 1; return this.specTick(dt); } }
    const g = this.g, o = this.obj; if (!pad.active && (this.padFire || this.padMove.x || this.padMove.y)) { this.padFire = false; this.padMove.x = this.padMove.y = 0; } // the pad went away
    if (!o.alive && this.nextBody()) return true;
    if (!o.alive || g.state !== 'playing' || (o.possessedBy >= 0 && o.possessedBy !== g.localPid && g.net !== 'solo')) { this.exit(o.alive ? undefined : this.ovr ? undefined : `${this.isTower ? 'Tower' : 'Troop'} lost — back to the map`); return false; }
    if (g.speed !== 1) g.speed = 1;
    // camera
    if (o instanceof Tower) this.sizeUp(o);
    const eye = this.eye(); eye.y = this.cfeel.eye(eye.y, dt, !this.isTower && !this.isFly && !this.aloft, g.shakeScale, eye.x, eye.z, !this.inVehicle); if (this.isBug && !this.isFly) eye.y = Math.max(eye.y, standH(g.map, o.x, o.y) + 0.35); this.cfeel.update(dt); this.camera.position.copy(eye); this.camera.position.y += this.cfeel.dip.x; this.camera.rotation.set(this.pitch + this.punchP.x, this.yaw + this.punchY.x, 0);
    if (!this.isTower && !this.inVehicle && !this.third) this.camera.position.y += Math.abs(Math.sin(this.bob)) * WEAPON_FEEL.headBob * this.moveK * (1 + this.sprintK) * (1 - 0.7 * this.adsK);
    this.rideCamera(dt); if (this.cycle3d) this.cycle3d.keen = this.isBug; else this.night?.eyes(this.isBug); if (this.third) this.follow(dt, eye);
    this.sky.position.copy(eye); this.placeSun(eye); (this.clouds?.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    // crosshair ray -> enemy under the crosshair (manual direct hit) / aim point on the ground
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    if (this.isTower) this.ray.ray.origin.addScaledVector(this.ray.ray.direction, this.specD); // t216: the crosshair line passes just over its head: everything behind that point is not in front of it
    const from = this.isTower ? this.ray.ray.origin.clone() : eye;
    const range = this.rangePx() * S * 1.3, hit = this.pick(range), { core, bt, bestHy } = hit; let best = hit.best;
    const zone: Zone | undefined = best && this.weakColumn(best) ? (core === best ? this.sacZone(best) : hit.part ?? (bestHy <= WEAK_LEGS && best.data.id !== 'bramble' && !best.data.mirror && !crawling(best.gone) ? 'legs' : 'body')) : undefined;
    this.aimZone = zone;
    const d = this.ray.ray.direction;
    // t137: the first wall along the crosshair: a bug behind it can't be picked, and the sim's hitscan stops there too
    this.occl.pump(this.locked || pad.active ? 4 : 8); if (!this.occl.pending) this.bump.pump(3);
    if (this.phys?.ready) this.phys.pump(this.occl.pending ? 2 : 4);
    let wall = this.isBug ? null : this.occl.hit(this.ray.ray.origin, d, range + 3);
    if (o instanceof Tower ? o.t.combat?.splash : o instanceof Unit && MANUAL_KIT[o.data.id]?.burst) wall = this.bump.hit(this.ray.ray.origin, d, Math.min(range + 3, wall?.dist ?? Infinity), 1.5) ?? wall; // a shell goes off against sandbags, crates and bunkers too
    this.wall = wall;
    if (best && wall && wall.dist < bt - enemyR(best) * 0.6 - 0.3) { best = null; this.wallBlocks++; }
    else if (best && !this.inSight(best)) { best = null; this.wallBlocks++; } // the crosshair grazes over the wall, but the bug itself is hidden
    // Breakwater rifles follow the reticle. Do not acquire through lidar ridges.
    if (best && this.kit) {
      for (let m = .5; m < bt-.35; m += .5) {
        if (standH(g.map,(eye.x+d.x*m)/S,(eye.z+d.z*m)/S) > eye.y+d.y*m) {
          best = null; break;
        }
      }
    }
    let aim = Math.atan2(d.z, d.x);
    if (this.third && !this.isTower) { /* the camera looks past its head: straight ahead of both */ } else if (best) aim = Math.atan2(best.y - o.y, best.x - o.x);
    else if (d.y < -0.02) { const t = -(from.y - standH(g.map, o.x, o.y)) / d.y; aim = Math.atan2(from.z + d.z * t - o.y * S, from.x + d.x * t - o.x * S); }
    this.el.cross.classList.toggle('on', !!best || (o instanceof Enemy && !!this.g.overrun?.prey?.(o, aim)));
    if (this.build?.active && !g.paused) this.build.update(this.ray.ray, dt, this.wall?.dist);
    this.towerMenu?.update(this.ray.ray, dt, !this.build?.active && !g.paused && (this.isTower || !this.inVehicle) && !this.perkKit?.open, this.wall?.dist);
    // movement (troops): camera-relative WASD / stick -> world axes (map px)
    let fx = 0, sx = 0;
    if (!this.isTower) {
      if (this.keys.has('w') || this.keys.has('arrowup')) fx += 1; if (this.keys.has('s') || this.keys.has('arrowdown')) fx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) sx += 1; if (this.keys.has('a') || this.keys.has('arrowleft')) sx -= 1;
      fx -= this.joy.y; sx += this.joy.x;
      fx -= this.padMove.y; sx += this.padMove.x;
    }
    const fwx = -Math.sin(this.yaw), fwz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    // t130b: walls are solid where they are drawn: troops can't walk up anything steeper than a stair (the drawn fine heights),
    // they slide along the wall instead; ramps / stairs / gate passages stay open, dropping down is allowed. Bugs still climb.
    this.level(o.x, o.y);
    const wish = this.climbFilter(fwx * fx + rx * sx, fwz * fx + rz * sx);
    let mz = 0;
    if (this.isFly) { // t210: the blimp goes where you look: forward is up when you look up; Space / C climb and sink on the spot
      const cp = Math.cos(this.pitch), up = (this.keys.has(' ') ? 1 : 0) - (this.keys.has('c') || this.keys.has('control') ? 1 : 0);
      wish[0] = fwx * fx * cp + rx * sx; wish[1] = fwz * fx * cp + rz * sx; mz = Math.max(-1, Math.min(1, Math.sin(this.pitch) * fx + up));
    }
    this.watchStuck(dt, Math.abs(fx) + Math.abs(sx) > 0.3); this.watchInside(dt);
    if (this.third) { if (this.firing || this.padFire || this.abN + this.ab2N + this.ab3N !== this.faceN) { this.faceN = this.abN + this.ab2N + this.ab3N; this.faceT = this.obj.data.id === 'boss_dreadnought' ? 1.3 : 0.9; } this.faceT -= dt; this.bodyAng = this.faceT <= 0 && Math.abs(wish[0]) + Math.abs(wish[1]) > 0.1 ? Math.atan2(wish[1], wish[0]) : aim; } // it turns the way it walks, and to where you aim when it strikes
    const sprinting = this.sprint && this.canRun && fx > 0.3 && this.adsK < 0.2;
    // trigger while sprinting: drop out of the sprint first (the shot comes once the gun is back up)
    const blade = this.melee.on; if (sprinting && !this.isBug && (blade ? this.melee.guarding : this.firing || this.padFire)) this.sprint = false; // a blade swings at full run
    const ctl: ManualCtl = { ...(this.curtainDone ? {} : { load: true }), ...(zone ? { zone } : {}), ...(this.isBug || this.isTower ? {} : this.melee.ctl()), ...(this.launcherUp ? { alt: true } : {}), ...(g.net === 'client' && !(o instanceof Tower) ? { at: [Math.round(o.x * 10) / 10, Math.round(o.y * 10) / 10] as [number, number] } : {}), ...(this.wall ? { reach: (this.wall.dist * Math.hypot(d.x, d.z)) / S } : {}), ...(this.isFly ? { mz } : {}), ...this.mirrorLook(), ...(this.isBug ? { ab2: this.ab2N, ab3: this.ab3N } : { assist: this.swings() ? this.assistReach(d, range) : 0, skim: this.skim(d, range) }), lamp: Lamps.on ? undefined : false, ...(o instanceof Enemy && o.data.boss ? { far: this.crossGround(d) } : {}), aim, fire: (this.firing || this.padFire) && !g.paused && !this.build?.active && (this.isBug || blade || this.sprintK < 0.35) && this.raiseK < 0.6 && (this.perkKit?.canFire() ?? true), target: best, mx: wish[0], my: wish[1], ...(sprinting ? { sprint: true } : {}), ...(this.isBug ? { ab: this.abN } : {}) };
    this.moveK += ((Math.abs(fx) + Math.abs(sx) > 0.1 ? 1 : 0) - this.moveK) * Math.min(1, dt * 8);
    this.sprintK += ((sprinting ? 1 : 0) - this.sprintK) * Math.min(1, dt * 9);
    // host / solo: write straight into the sim every frame; co-op client: send ~15 Hz (+ instantly on trigger changes)
    this.sendT -= dt;
    if (g.net !== 'client' || this.sendT <= 0 || ctl.fire !== this.sentFire || this.abN + this.ab2N + this.ab3N !== this.sentAb || this.melee.sig !== this.meleeWas) { this.meleeWas = this.melee.sig; this.sendT = 1 / 15; this.sentFire = ctl.fire; this.sentAb = this.abN + this.ab2N + this.ab3N; this.ctl = ctl; g.possessCtl(o, ctl); }
    else if (o.manual) { o.manual.alt = ctl.alt; o.manual.lamp = ctl.lamp; o.manual.aim = aim; o.manual.sprint = ctl.sprint; o.manual.mz = ctl.mz; o.manual.mx = ctl.mx; o.manual.my = ctl.my; o.manual.target = best; } // local prediction
    // shot feedback (muzzle flash, tracer, hit marker)
    const shotNo = o instanceof Tower ? o.combat?.shotCount ?? 0 : o instanceof Enemy ? o.ov.bites : g.stats.manualShots;
    if (this.lastShot < 0) this.lastShot = shotNo;
    if (shotNo !== this.lastShot) {
      this.lastShot = shotNo; this.shots++; this.flashT = this.isBug ? 0 : 0.045; this.kick = 1; this.perkKit?.onShot();
      if (o instanceof Tower) { // t216: powder smoke and a flash only from what fires powder; a dart, a melon or a spell has none
        const pw = /^(bullet|shell|missile|flak|rail)$/.test(o.data.projectile ?? 'bullet') && !o.t.combat?.chain && o.t.combat?.devour == null, at = this.towerMuzzle(o); if (pw) { this.mflash.pop(1); this.smoke.shot(at, o.data.id === 'unsc_tank' ? 3 : 1); } else this.flashT = 0; this.flash.position.copy(at); this.flashLight.position.copy(at); }
      else if (this.old && this.old.arm !== 'musket') { this.old.shot(); this.flashT = 0; } // t221: no powder in a bow
      else if (!this.isBug) { this.old?.shot(); this.mflash.pop(1); if (!/beam/.test(this.vm.kind)) this.smoke.shot(this.flash.getWorldPosition(new THREE.Vector3()), /cannon|scorpion|rocket|tank|musket/.test(this.vm.kind) ? 3 : 1); if (o instanceof Unit && this.handGun(o)) this.ownCase(o); }
      if (this.tubes) { this.flash.position.copy(this.tubes.mouths[(o as Unit).rockets % this.tubes.mouths.length]); } // the next one leaves by the next tube
      { const rp = recoilProfile(this.vm.kind, this.isBug), a = 1 - 0.45 * this.adsK, r = () => Math.random() - 0.5;
        this.rcZ.v += rp.back * a * 32; this.rcP.v += rp.climb * a * 32; this.rcY.v += r() * rp.side * a * 32;
        this.punchP.v += rp.cam * a * 30; this.punchY.v += r() * rp.cam * a * 18; }
      const bit = o instanceof Enemy && !this.isFly ? o.ov.bit ?? '' : null, ws = bit != null && (!bit || bit === 'far') ? 'swing' as FpSfxName : this.weaponSfx(); this.lastSfx = ws; // t240: a miss sounds like one
      if (!(o instanceof Enemy) || ws === 'swing') g.fpAudio?.shot(ws); // (what your monster does with its body is heard through audio/scout.ts)
      if (o instanceof Enemy) { if (bit === 'hit' || bit === 'kill') { this.hits++; this.hitT = 0.15; g.fpAudio?.shot(bit); if (bit === 'kill') this.kills++; } this.biteCue(bit === 'safe' ? '🛡 Protected' : bit === 'far' ? 'Too far' : ''); }
      else {
      const end = best ? new THREE.Vector3(best.x * S, this.ey(best), best.y * S) : from.clone().addScaledVector(d, Math.min(range, 40, this.wall ? this.wall.dist : Infinity));
      const pk = this.obj instanceof Tower ? (this.obj.data.projectile ?? 'bullet') : 'bullet';
      const railish = pk === 'rail' || pk === 'laser';
this.ownEnd = { p: end, t: performance.now() }; // t206: the shot itself (projectile, beam or tracer) is drawn by shotFx from the muzzle to here
      this.gunRoll = (Math.random() - 0.5) * 0.05;
      // t101: hit tick from the enemy the sim actually resolved this shot against (crosshair target or hitscan ray)
      const hitE = best ?? g.manualTgt; g.manualTgt = null;
      if (hitE) { this.hits++; this.hitT = 0.15; g.fpAudio?.shot('hit'); this.killE = hitE; this.killT = 0.9; this.hitSplat(hitE); this.perkKit?.onHit(hitE); }
      else if (!railish) { const w = this.wall; if (this.old?.arm === 'bow') this.stickArrow(from, d, Math.min(range, 60)); if (w && w.dist < Math.min(range, 60) && w.normal.y < 0.7) { this.impacts.ground(w.point, 0xc9bca2, 0.14, w.normal); this.sparks.burst(w.point, w.normal, d, this.touch && this.vm.quality === 'high' ? 'medium' : this.vm.quality, g.reduceFlash); this.vfx.sparks(w.point, w.normal, d, g.reduceFlash ? 0.5 : 1); } else this.missImpact(from, d, Math.min(range, 60, w ? w.dist + 0.3 : Infinity)); }
      }
    }
    this.melee.events();
    if (this.cue) { this.cueT -= dt; this.cue.hidden = this.cueT <= 0; }
    this.hitT -= dt; this.el.cross.classList.toggle('hit', this.hitT > 0);
    // dynamic crosshair: spreads while moving / sprinting / firing; red X hitmarker on a kill
    { const sp = Math.round((this.old?.arm === 'bow' ? 20 - 15 * this.old.draw : 6) + this.moveK * 7 + this.sprintK * 14 + this.kick * 9); if (sp !== this.crossSp) { this.crossSp = sp; this.el.cross.style.setProperty('--sp', sp + 'px'); } }
    if (this.kills !== this.killsSeen) { this.killsSeen = this.kills; this.killMarkT = 0.32; }
    this.killMarkT -= dt; this.el.cross.classList.toggle('kill', this.killMarkT > 0);
    // t101: kill confirm when the enemy you just hit goes down (within ~0.9 s of your hit)
    if (this.killE) { this.killT -= dt; if (!this.killE.alive) { this.kills++; g.fpAudio?.shot('kill'); this.perkKit?.onKill(); this.punchP.v += this.cfeel.onKill(!!(this.killE.data.boss || this.killE.ov?.brute), g.shakeScale); this.killE = null; } else if (this.killT <= 0) this.killE = null; }
    this.flash.visible = this.flashT > 0; this.flashT -= dt; /* (shown before it is counted down: below 17 frames a second there was no flash at all) */ if (this.flash.visible) { if (this.isTower) { this.flash.quaternion.copy(this.camera.quaternion); this.flash.rotateZ(Math.random() * 3); } else this.flash.rotation.z = Math.random() * 3; }
    this.flashLight.intensity = this.flash.visible && this.vm.quality !== 'low' ? 14 * Math.min(2, this.flash.scale.x) : 0;
    this.perkKit?.update(dt, (this.firing || this.padFire) && !g.paused && !this.build?.active); this.streak?.update(g.paused ? 0 : dt);
    // recoil: kick back + muzzle climb + a little random roll; walking bob for troops
    const moving = !this.isTower && (Math.abs(ctl.mx) + Math.abs(ctl.my) > 0.1); this.bob += dt * (moving ? (this.sprintK > 0.5 ? 12.5 : 9) : 1.5);
    const bobA = moving ? WEAPON_FEEL.bobWalk + (WEAPON_FEEL.bobSprint - WEAPON_FEEL.bobWalk) * this.sprintK : WEAPON_FEEL.bobIdle;
    // t101: footsteps on each stride (troops on foot + turned monsters); engine loop in Raider / Scorpion / Tank
    const inVeh = (o instanceof Unit && !!o.data.vehicle) || (o instanceof Tower && o.data.id === 'unsc_tank');
    const sn = Math.floor(this.bob / Math.PI);
    if (sn !== this.stepN) { this.stepN = sn; if (moving && !inVeh && !this.isFly && !(o instanceof Enemy && o.data.id === 'bramble') && !g.paused) { this.steps++; g.fpAudio?.shot('step', this.isBug ? 0.7 : 1); } }
    if (inVeh) { this.engOn = true; g.fpAudio?.engine(!g.paused, moving ? 1 : 0, (o instanceof Unit && (o.data.id === 'scorpion' || !!o.data.flies)) || o instanceof Tower); }
    else if (this.engOn) { this.engOn = false; g.fpAudio?.engine(false, 0, false); }
    // ambience (2026-11-18): sea / wind / gull ambience bed for the coastal maps (stronger wind up on the walls)
    g.fpAudio?.ambient?.(g.paused ? null : g.map.id === 'morro' ? 'morro' : this.isCabras ? 'cabras' : null, this.camera.position.y, this.seaNear(), !!this.night);
    // 2026-11-24: positional sound: the camera is the ear (HRTF unless on the low tier; fewer voices on touch / low)
    const ear = this.earOf();
    ear.x = eye.x; ear.y = eye.y; ear.z = eye.z; ear.yaw = this.yaw; ear.S = S; ear.hrtf = this.vm.quality !== 'low'; ear.cap = this.vm.quality === 'low' ? 6 : this.touch ? 8 : 14;
    // aaa audio: surroundings (reverb / ambience dulling), health (low-hp muffle) and wall occlusion for the mix
    this.space.losBudget = this.touch ? 3 : 4; this.space.update(this.occl, eye, this.vm.quality === 'low' ? 0 : this.touch ? 11 : 22); ear.walls = this.space.walls; ear.roof = this.space.roof; ear.touch = this.touch;
    ear.hp = o instanceof Enemy ? o.hp / Math.max(1, o.maxHp) : o.health.frac; ear.who = o; if (!g.paused && this.sense.update(dt, g, o, ear.hp, S)) music.danger(this.sense.now); /* t301 */ ear.los ??= (x, y, z) => this.space.blocked(this.occl, this.camera.position, x, y, z);
    g.fpAudio?.listener?.(ear);
    this.kick = Math.max(0, this.kick - dt * 9);
    this.weaponFeel(dt, bobA); this.melee.view(g.paused ? 0 : dt, moving ? this.moveK * (1 + this.sprintK * 0.8) : 0, this.sprintK, this.bob, this.cfeel.timeScale); this.melee.hud(this.root.querySelector('.ps-me'));
    this.updateAds(dt);
    if (o instanceof Unit && !o.data.vehicle) { const tr = g.unitTier(o.data.id); if (this.tierWas >= 0 && tr !== this.tierWas && (this.old || this.launcher || fpArm(o.t(g)))) { this.setAds(false); void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); this.sayHelp(true); } this.tierWas = tr; } // t221: upgraded while you hold it
    if (o instanceof Unit && o.data.id !== this.vehId) { const first = !this.vehId; this.vehId = o.data.id; if (!first) { this.setAds(false); this.melee.drawn = false; this.altOn = false; this.tubes = null; this.melee.letGo(); this.vm.boards++; void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); const nm = this.root.querySelector('.ps-me .nm'); if (nm) nm.textContent = this.ovr ? ovUnit(o.data.id).name : o.data.tiers[g.unitTier(o.data.id)].name; } }
    this.ambient(dt, eye);
    this.hud(dt);
    return true;
  }
  private rangePx(): number {
    const o = this.obj;
    if (o instanceof Tower) return o.t.combat ? Math.min(o.reach, Math.hypot(this.g.map.width, this.g.map.height)) : 200;
    if (o instanceof Enemy) return 4 / S; // bite reach ~4 m
    return this.launcherUp ? o.range(this.g, this.launcher!.range) : o.range(this.g);
  }
  /** t206: where the player's last shot went, so its beam ends exactly under the crosshair. */
  private ownEnd: { p: THREE.Vector3; t: number } | null = null;
  private muzzles = new Map<Tower, { key: unknown; up: number; out: number }>(); private shotEnds: THREE.Vector3[] = [];
  /** How high on its model each tower fires from (fraction of its height), and how far out from its axis (of its half width). */
  private static MUZZLE: Record<string, [number, number]> = { flame_melon_mortar: [0.92, 0.1], tesla_coil: [0.94, 0], arcane_obelisk: [0.86, 0], star_emperor: [0.72, 0.4], langstrom_beebox: [0.6, 0.6], unsc_beacon: [0.88, 0.1], sniper_monkey: [0.62, 0.8], super_monkey: [0.86, 0.3] };
  /** t272: is a gun that throws cases on screen in your hands? (A vehicle's are thrown where its gun stands, like everybody else's.) */
  private handGun(u: Unit) { return !this.spec && !u.data.vehicle && !this.third && brassOf(this.weaponSfx()) !== undefined; }
  /** Your own case: out of the gun's port as you hold it, to the right, up and a little back. */
  private ownCase(u: Unit) {
    this.gun.updateWorldMatrix(true, false); const p = new THREE.Vector3(0.045, 0.035, -0.08).applyMatrix4(this.gun.matrixWorld), q = Math.random, out = 1.4 + q() * 0.8, back = 0.3 + q() * 0.4, a = u.manual?.aim ?? 0;
    this.g.brass.hand(this.weaponSfx(), p.x / S, p.z / S, Math.max(0.3, p.y - standH(this.g.map, u.x, u.y)), u, a + Math.PI / 2 + Math.atan2(back, out), Math.hypot(out, back), 1.2 + q() * 0.6);
  }
  private towerMuzzle(t: Tower): THREE.Vector3 {
    const m = this.towerModels.get(t), gh = standH(this.g.map, t.x, t.y), out = new THREE.Vector3(t.x * S, gh + 1.8, t.y * S);
    if (!m) return out;
    const rig = m.model?.userData.rig as BulwarkRig | undefined; if (rig) { m.root.updateWorldMatrix(true, true); return rig.muzzle.getWorldPosition(out); } // the tank fires from the end of its gun, the destroyer's missiles rise out of its cells
    const key = m.model ?? (m.head.children.length ? m.root : null);
    let z = this.muzzles.get(t);
    if (key && z?.key !== key) {
      m.root.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(m.head.children.length ? m.head : m.root), h = b.max.y - b.min.y, [u, o] = Possess.MUZZLE[t.data.lookId ?? t.data.id] ?? [0.64, 0.6];
      if (Number.isFinite(h) && h > 0) { z = { key, up: b.min.y + h * u - m.root.position.y, out: Math.min(b.max.x - b.min.x, b.max.z - b.min.z) / 2 * o }; this.muzzles.set(t, z); }
    }
    if (z) { out.y = m.root.position.y + z.up; out.x += Math.cos(t.aim) * z.out; out.z += Math.sin(t.aim) * z.out; }
    return out;
  }
  /** The end of somebody else's AK-47 (the Anti-Tank Trooper holds it out on the left, the launcher is on the other shoulder). */
  private akEnd(u: Unit): THREE.Vector3 { const a = this.yaws.get(u)?.a ?? u.manual?.aim ?? 0, c = Math.cos(a), s = Math.sin(a); return new THREE.Vector3(u.x * S + c * 1.06 + s * 0.66, standH(this.g.map, u.x, u.y) + 1.44, u.y * S + s * 1.06 - c * 0.66); }
  /** Who fired from this sim position: the player's own gun, a soldier's rifle, or a tower's muzzle. */
  private shotFrom(x: number, y: number): { p: THREE.Vector3; own: boolean } | null {
    const o = this.obj; let u: Unit | null = null, bu = 11, t: Tower | null = null, bt = 74;
    for (const q of this.g.units) { if (!q.alive) continue; if (q.data.flies) { const k = SCALE.sprite, r = Math.hypot(q.x - x, (q.y - FLIGHT.px * 0.33 * k - y) / 0.93); if (Math.abs(r - FLIGHT.nose * k) < 2.5) { u = q; break; } continue; } if (q.data.tiers[0].launcher && Math.abs(Math.hypot(q.x - x, q.y - ROCKET.rifle[2] * SCALE.sprite - y) - Math.hypot(ROCKET.rifle[0], ROCKET.rifle[1]) * SCALE.sprite) < 0.5) { u = q; break; } const d = Math.hypot(q.x - x, q.y - 11 - y); if (d < bu) { bu = d; u = q; } }
    if (!u) for (const q of this.g.towers) { if (!q.alive) continue; const d = Math.hypot(q.x - x, q.y - 14 - y); if (d < bt) { bt = d; t = q; } }
    if (t && t === o) return { p: this.towerMuzzle(t), own: true };
    if (u && u === o) return { p: this.flash.getWorldPosition(new THREE.Vector3()), own: true };
    if (u?.data.flies) { const a = Math.atan2((y - u.y + FLIGHT.px * 0.33 * SCALE.sprite) / 0.93, x - u.x); return { p: new THREE.Vector3(u.x * S + Math.cos(a) * 5, this.airOf(u) - 0.4, u.y * S + Math.sin(a) * 5), own: false }; }
    if (u) return { p: u.data.tiers[0].launcher ? this.akEnd(u) : new THREE.Vector3(u.x * S, standH(this.g.map, u.x, u.y) + 1.3, u.y * S), own: false };
    return t ? { p: this.towerMuzzle(t), own: false } : null;
  }
  private shotTarget(p: { x: number; y: number }, ang: number, own = false): { dist: number; y: number } | null {
    const c = Math.cos(ang), s = Math.sin(ang); let best: Enemy | null = null, bd = Infinity;
    for (const e of this.g.enemies) { if (!e.alive) continue; const dx = e.x - p.x, dy = e.y - p.y, a = dx * c + dy * s; if (a > 0 && a < bd && Math.abs(dy * c - dx * s) < e.data.radius + 14) { bd = a; best = e; } }
    if (best) return { dist: bd * S, y: this.ey(best) };
    if (!own) return null;
    const d = this.camera.getWorldDirection(new THREE.Vector3()), e = this.isTower ? this.ray.ray.origin : this.camera.position, flat = Math.hypot(d.x, d.z) || 1; return { dist: 20, y: Math.max(e.y + d.y / flat * 20, standH(this.g.map, p.x + c * 20 / S, p.y + s * 20 / S) + 0.2) };
  }
  private shotWorld: ShotWorld | null = null;
  /** t206: projectiles, hitscan beams, the Harbor Beacon's shaft and explosions. */
  private syncShots(dt: number) {
    const g = this.g, F = this.shotFx, gh = (x: number, y: number) => standH(g.map, x, y);
    this.shotWorld ??= { S, h: gh, muzzle: (x, y) => this.shotFrom(x, y)?.p ?? null, target: (p, a) => this.shotTarget(p, a, !!this.shotFrom(p.x, p.y)?.own), bodyY: (e) => this.ey(e) };
    for (const t of this.muzzles.keys()) if (!t.alive) this.muzzles.delete(t);
    // the lighthouse keeps its light on the target, whiter to amber as it heats up
    for (const tw of g.towers) {
      const bt = tw.combat?.beamTo; if (!bt || !bt.alive || tw.data.id !== 'unsc_beacon' || tw === this.obj) continue;
      const heat = Math.min(1, tw.combat!.lockT * (tw.t.combat?.lockRamp ?? 0.25) / Math.max(0.01, tw.t.combat?.lockRampMax ?? 2));
      F.beam(this.towerMuzzle(tw), new THREE.Vector3(bt.x * S, this.ey(bt), bt.y * S), heat > 0.6 ? 0xffa040 : heat > 0.25 ? 0xffc860 : 0xffe6a0, 0.12 + heat * 0.12, 1e-4);
    }
    const born = g.fxTap ?? []; g.fxTap = []; // everything fired since the last frame
    for (let i = born.length - 1; i >= 0; i--) if (g.time - (born[i].at ?? g.time) > 0.5) born.splice(i, 1); // t296: the page was in the background meanwhile: old shots don't all go off now
    for (const e of born) if (e.kind === 'beam' && e.x2 != null && e.y2 != null) {
      const from = this.shotFrom(e.x, e.y), jag = !!(e as { jag?: number }).jag;
      const mine = from?.own && this.obj instanceof Tower ? { laser: '#ff4040', rail: '#7ec8ff', tesla: '#9fe7ff' }[this.obj.data.projectile as string] : undefined, c = mine ?? (e.color ?? '').toLowerCase(); // a miss down the crosshair keeps the weapon's own light
      const L = Math.hypot(e.x2 - e.x, e.y2 - e.y), a = from?.p ?? new THREE.Vector3(e.x * S, this.shotEndY(e.x, e.y), e.y * S); let b: THREE.Vector3;
      if (from?.own && !jag && this.ownEnd && performance.now() - this.ownEnd.t < 250) b = this.ownEnd.p.clone();
      else if (jag || L < 1) b = new THREE.Vector3(e.x2 * S, this.shotEndY(e.x2, e.y2), e.y2 * S);
      else { // through the body it hit, then on to the end of its reach
        const tg = this.shotTarget(e, Math.atan2(e.y2 - e.y, e.x2 - e.x)), k = tg && tg.dist > 0.5 ? L * S / tg.dist : 0;
        b = new THREE.Vector3(e.x2 * S, k ? a.y + (tg!.y - a.y) * Math.min(k, 3) : gh(e.x2, e.y2) + 1.2, e.y2 * S); 
      }
      if (c === '#ff5a3a') { // t257: the walker's laser leaves the muzzle of the gun on its back and burns where it ends
        const w = g.enemies.find((q) => q.alive && q.data.id === 'boss_scarab' && Math.hypot(q.x - e.x, q.y - e.y) < 3), m = w && this.bossModels.get(w), B = m?.userData.size as { x: number; h: number } | undefined, dx = (e.x2 - e.x) / L, dz = (e.y2 - e.y) / L;
        if (w && m && B) { const k = m.scale.x; a.set(w.x * S + dx * B.x * 0.86 * k, m.position.y + B.h * 0.745 * k, w.y * S + dz * B.x * 0.86 * k); }
        const y1 = gh(e.x2, e.y2); b.set(e.x2 * S, y1 + 0.3, e.y2 * S); F.beam(a, b, 0xffe0c8, 0.1, 0.16, 'beam'); if ((b.x - this.camera.position.x) ** 2 + (b.z - this.camera.position.z) ** 2 < 90 * 90) this.atk.fxs.burn(b.x, y1, b.z, dx, dz, (this.atk.at(w ?? (this.obj as Enemy))?.k === 'sweep' ? 0.8 : 1.4));
      }
      const round = /^#(ffe08a|fff6d0|ffb35a)$/.test(c), col = /^#(c8f0ff|9adfff|7ec8ff)$/.test(c) ? 0x4ab0ff : /^#(ff4040|ff3355|ff5040)$/.test(c) ? 0xff1c24 : jag ? 0x5cc4ff : /^#[0-9a-f]{6}$/.test(c) ? parseInt(c.slice(1), 16) : 0xffe08a;
      if (round) F.beam(a, b, 0xffb84a, c === '#fff6d0' ? 0.11 : 0.06, c === '#fff6d0' ? 0.16 : 0.11, 'streak');
      else F.beam(a, b, col, Math.min(0.3, Math.max(0.13, (e.width ?? 3) * 0.028)), Math.max(0.14, e.dur ?? 0.1), jag ? 'bolt' : 'beam', !!from?.own && !this.isTower);
      if (jag) this.vfx.arc(a, b, g.reduceFlash ? 0.5 : 1);
      else if (e.shot) {
        this.vfx.reduceFlash = !!g.reduceFlash;
        if (!round) {
          // Replace the legacy beam just added for this shot; render energy shots in the pooled system.
          F.dropLastBeam();
          this.vfx.tracer(a, b, col, Math.min(0.3, Math.max(0.1, (e.width ?? 3) * 0.028)), Math.max(0.14, e.dur ?? 0.1), false);
        }
        if (from && !from.own && a.distanceToSquared(this.camera.position) < 140 * 140)
          this.vfx.muzzle(a, b, round ? '#ffd784' : '#' + col.toString(16).padStart(6, '0'), (e.width ?? 2) >= 3 && c === '#ffb35a');
        if (e.ix != null && e.iy != null && !from?.own) {
          const L = Math.hypot(e.x2 - e.x, e.y2 - e.y), f = L > 0 ? Math.min(1, Math.hypot(e.ix - e.x, e.iy - e.y) / L) : 1;
          const hit = a.clone().lerp(b, f);
          if (hit.distanceToSquared(this.camera.position) < 140 * 140) this.vfx.impact(hit.x, hit.y, hit.z, round ? '#ffe0a0' : c.startsWith('#') ? c : '#ffe0a0');
        }
      }
    }
    this.syncCombatFx();
    this.shotEnds.length = 0;
    F.update(g.paused ? 0 : dt, g.projectiles, this.shotWorld, (k, x, y, z) => {
      this.shotEnds.push(new THREE.Vector3(x, y, z));
      if (k === 'melon') { this.burst(x, y + 0.2, z, 0xff3348, 9, 0.8); this.burst(x, y + 0.2, z, 0x2f7a2f, 7, 0.9); this.burst(x, y + 0.2, z, 0x1a1410, 4, 0.4); }
      else if (k === 'gpea') this.burst(x, y, z, 0xd01830, 6, 0.6); else if (k === 'pea' || k === 'seed') this.burst(x, y, z, 0x6fd04a, 3, 0.4); else if (k === 'ice') this.burst(x, y, z, 0xdff8ff, 5, 0.6);
    });
    for (const e of born) if (e.kind !== 'beam') {
      const x = e.x * S, z = e.y * S, c = this.camera.position; if ((x - c.x) ** 2 + (z - c.z) ** 2 > 140 * 140) continue;
      if (e.kind === 'splat') { if (e.color === '#ff9ce8') this.burst(x, gh(e.x, e.y) + 1.2, z, 0xb8e05a, 8, 0.45); continue; } // t240: a bite (t257: a survivor's wound is drawn by attackFx.ts)
      if (e.look || e.kind === 'acid') { // t257: blows that are no explosion: broken ground, acid, a giant's foot
        const r = Math.max(0.6, (e.r ?? 20) * S), y = gh(e.x, e.y), A = this.atk.fxs; if (e.kind === 'acid' || e.look === 'acid') A.acid(x, y, z, r); else if (e.look === 'step') A.step(x, y, z, r); else A.earth(x, y, z, r); continue;
      }
      if (e.kind === 'dust') { // t240: acid, a giant's step or a boulder throws up what it hits, all over the ground it covers
        const r = (e.r ?? 30) * S; if (r < 1) continue; const col = parseInt((e.color ?? '#a89478').slice(1), 16), acid = e.color === '#8fe03a', n = Math.min(acid ? 18 : 12, (acid ? 12 : 4) + Math.round(r));
        for (let i = 0; i < n; i++) { const a = i * 2.4 + e.x, d = r * 0.85 * Math.sqrt((i + 0.4) / n), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d, py = gh(px / S, pz / S) + 0.3 + (acid ? (i % 4) * 1.1 : 0); this.impacts.puff(new THREE.Vector3(px, py, pz), acid ? 0xa6f23c : col, Math.min(2.6, 0.6 + r * 0.2), 0.9 + (i % 3) * 0.25, acid ? 2.4 : 1.1); if (acid) this.burst(px, py + 0.4, pz, 0xb4ff3a, 9, 1.1); }
        continue;
      }
      const by = this.shotEnds.find((q) => Math.hypot(q.x - x, q.z - z) < 1.6)?.y ?? gh(e.x, e.y) + 0.2;
      this.vfx.explosion(x, by, z, (e.r ?? 30) * S * 0.8, e.kind !== 'boom', g.reduceFlash ? 0.45 : 1, gh(e.x, e.y));
    }
  }
  private fxCombatCur = -1;
  /** Cosmetic impacts and balloon bursts that are not ordinary death events. */
  private syncCombatFx() {
    const g = this.g, Q = g.combatFx, c = this.camera.position;
    if (!Q) return;
    if (this.fxCombatCur < 0 || this.fxCombatCur > Q.seq) this.fxCombatCur = Q.seq;
    for (const e of Q.items) {
      if (e.seq <= this.fxCombatCur) continue;
      if (g.time - e.time > 0.75) continue;
      const x = e.x * S, z = e.y * S;
      if ((x - c.x) ** 2 + (z - c.z) ** 2 > 140 * 140) continue;
      const gh = standH(g.map, e.x, e.y);
      if (e.type === 'pop') {
        const burst = e.kind.endsWith(':burst'), data = ENEMIES[burst ? e.kind.slice(0, -6) : e.kind];
        if (!data) continue;
        const y = e.alt ?? gh + enemyY({ data } as unknown as Enemy);
        this.vfx.balloonPop(x, y, z, data, false, 'normal', gh, burst);
      } else if (e.type === 'start' && e.projectile && !e.projectile.alive) {
        // The shot was fired and ended between two rendered frames.
        const from = this.shotFrom(e.x, e.y);
        if (from && !from.own) {
          const to = new THREE.Vector3(e.x2 * S, from.p.y, e.y2 * S);
          this.vfx.muzzle(from.p, to, e.color, e.kind === 'shell' || e.kind === 'missile');
          if (e.kind === 'bullet' || e.kind === 'flak') this.vfx.tracer(from.p, to, 0xffc45a, 0.1, 0.1, true);
        }
      } else if (e.type === 'impact') {
        let y = e.alt ?? gh + 1.3;
        // Match the height of the projectile drawn by ShotFx when it is still available.
        for (const pr of g.projectiles) {
          if (pr.o.kind !== e.kind || Math.abs(pr.x - e.x) > 0.01 || Math.abs(pr.y - pr.height - e.y) > 0.01) continue;
          const at = this.shotFx.at(pr); if (at) { y = at.y; break; }
        }
        this.vfx.impact(x, y, z, e.color);
      }
    }
    this.fxCombatCur = Q.seq;
  }

  /** Height of a chain-lightning joint: the body standing there, else chest height. */
  private shotEndY(x: number, y: number) { let b: Enemy | null = null, bd = 26; for (const e of this.g.enemies) { const d = Math.hypot(e.x - x, e.y - y); if (d < bd) { bd = d; b = e; } } return b ? this.ey(b) : standH(this.g.map, x, y) + 1.4; }
  /** t103: floating status badges (drop / flame / snowflake / bolt / ice / steam) over the nearest enemies that carry one. */
  private elemIcons: THREE.Sprite[] = [];
  /** t104: fused towers get a gold double halo ring, a soft light column and a ★ medallion over the model. */
  fusedFx = new Map<Tower, THREE.Group>();
  private syncFused() {
    const g = this.g, live = new Set<Tower>(), now = performance.now() / 1000;
    for (const t of g.towers) {
      const bm = t.alive && !t.fused ? buildMark(t) : null; // t105: specialized / recipe towers get a coloured ring + emblem
      if (!t.alive || (!t.fused && !bm)) continue; live.add(t);
      const fk = t.fused ? 'fused' : bm!.color + bm!.glyph;
      let fx = this.fusedFx.get(t);
      if (fx && fx.userData.k !== fk) { this.scene.remove(fx); fx = undefined; }
      if (!fx) { fx = t.fused ? fusedGroup(g.towerRadius(t.data.id) * S * 1.7) : fusedGroup(g.towerRadius(t.data.id) * S * (t.data.hidden ? 1.8 : 1.45), bm!.color, bm!.glyph); fx.userData.k = fk; fx.name = t.fused ? 'fusedFx' : t.data.hidden ? 'recipeFx' : 'branchFx'; this.scene.add(fx); this.fusedFx.set(t, fx); }
      const m = this.towerModels.get(t);
      if (m && (!fx.userData.h || now - (fx.userData.at as number) > 1)) { const bb = new THREE.Box3().setFromObject(m.root); fx.userData.h = Math.max(0.6, bb.max.y - bb.min.y); fx.userData.at = now; }
      const h = (fx.userData.h as number) || 1.2, mine = t === this.obj;
      fx.position.set(t.x * S, standH(g.map, t.x, t.y) + 0.04, t.y * S);
      const [r1, r2, col, badge] = fx.children as [THREE.Mesh, THREE.Mesh, THREE.Mesh, THREE.Sprite];
      r1.rotation.z = now * 0.8; r2.rotation.z = -now * 1.3; r2.position.y = 0.15 + Math.sin(now * 2.2) * 0.08;
      col.scale.y = h * 1.6; col.position.y = h * 0.8; (col.material as THREE.MeshBasicMaterial).opacity = 0.05 + 0.03 * Math.sin(now * 3);
      badge.position.y = h + 0.3; badge.visible = !mine; col.visible = !mine; (r1.material as THREE.MeshBasicMaterial).opacity = mine ? 0.16 : 0.9; (r2.material as THREE.MeshBasicMaterial).opacity = mine ? 0.12 : 0.7; // (under your own feet it only gets in the way)
    }
    for (const [t, fx] of this.fusedFx) if (!live.has(t)) { this.scene.remove(fx); this.fusedFx.delete(t); }
  }
  private syncElemIcons() {
    const cam = this.camera.position, list: [number, Enemy, { x: number; y: number; z: number }][] = [];
    for (const [e, p] of this.seen) { if (!e.alive || !elemBadge(e)) continue; list.push([(p.x - cam.x) ** 2 + (p.z - cam.z) ** 2, e, p]); }
    list.sort((a, b) => a[0] - b[0]);
    const N = Math.min(40, list.length);
    for (let i = 0; i < N; i++) {
      let sp = this.elemIcons[i];
      if (!sp) { sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTex('wet'), depthTest: true, transparent: true, fog: false })); sp.renderOrder = 5; this.scene.add(sp); this.elemIcons.push(sp); }
      const [, e, p] = list[i], k = elemBadge(e)!, tex = badgeTex(k);
      if (sp.material.map !== tex) { sp.material.map = tex; sp.material.needsUpdate = true; }
      const h = e.data.family === 'bloon' ? p.y + Math.max(0.9, e.data.radius * SZ * 1.6) : p.y + Math.max(1.4, e.data.radius * SZ * 2.4);
      sp.position.set(p.x, h + Math.sin(performance.now() / 260 + e.uid) * 0.06, p.z); sp.scale.setScalar(0.55); sp.visible = true;
    }
    for (let i = N; i < this.elemIcons.length; i++) this.elemIcons[i].visible = false;
  }
  private nearStructure(x: number, y: number, pad: number) {
    const g = this.g;
    for (const o of g.obstacles) if (o.alive && Math.hypot(o.x - x, o.y - y) < (o.kind === 'rock' ? 2.2 : 0.6) / S + pad) return true;
    for (const b of g.buildings) if (b.alive) { const h = (buildingHalf(b, !!g.overrun) + 0.2) / S; if (Math.abs(b.x - x) < h + pad && Math.abs(b.y - y) < h + pad) return true; }
    return false;
  }
  private addFpMark(x: number, y: number, scorch: boolean, z?: number) {
    if (this.fpMarks.some((k) => (k.m.position.x - x * S) ** 2 + (k.m.position.z - y * S) ** 2 < 0.6 && k.t < 2)) return;
    const cap = this.touch || this.vm.quality === 'low' ? 16 : 40;
    if (this.fpMarks.length >= cap) { const k = this.fpMarks.shift()!; this.scene.remove(k.m); (k.m.material as THREE.Material).dispose(); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d')!;
    const gr = c.createRadialGradient(32, 32, 2, 32, 32, 30); gr.addColorStop(0, scorch ? 'rgba(8,6,4,0.9)' : 'rgba(28,22,16,0.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(0, 0, 64, 64);
    c.strokeStyle = 'rgba(225,215,190,0.8)'; c.lineWidth = 2;
    for (let i = 0; i < 5; i++) { const a = Math.random() * 6.28, L = 8 + Math.random() * 14; c.beginPath(); c.moveTo(32, 32); c.lineTo(32 + Math.cos(a) * L, 32 + Math.sin(a) * L); c.stroke(); }
    const tex = new THREE.CanvasTexture(cv);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    m.position.set(x * S, z ?? standH(this.g.map, x, y) + 0.04, y * S); if (z != null) { m.rotation.x = Math.PI / 2; const c = this.camera.position; m.rotation.y = Math.atan2(c.x - m.position.x, c.z - m.position.z); } if (z == null) m.rotation.y = Math.random() * 6.28; m.renderOrder = 2;
    this.scene.add(m); this.fpMarks.push({ m, t: 0 });
  }
  /** First structure along a hitscan beam; returns a point just on its near face (z = height for upright decals on rocks / walls). */
  private beamStructureHit(x1: number, y1: number, x2: number, y2: number) {
    const g = this.g, L = Math.hypot(x2 - x1, y2 - y1) || 1, dx = (x2 - x1) / L, dy = (y2 - y1) / L;
    let best: { t: number; x: number; y: number; z: number } | null = null;
    const consider = (cx: number, cy: number, r: number, tall: number) => {
      const ox = cx - x1, oy = cy - y1, t = ox * dx + oy * dy; if (t < 0 || t > L + r) return;
      const px = Math.abs(ox * dy - oy * dx); if (px > r) return;
      const th = Math.max(0, t - Math.sqrt(Math.max(0, r * r - px * px)));
      if (best && th >= best.t) return;
      const hx = x1 + dx * th, hy = y1 + dy * th;
      const nx = hx - cx, ny = hy - cy, nl = Math.hypot(nx, ny) || 1;
      best = { t: th, x: hx + nx / nl * 1.2 / S, y: hy + ny / nl * 1.2 / S, z: standH(g.map, cx, cy) + tall };
    };
    for (const o of g.obstacles) if (o.alive) consider(o.x, o.y, (o.kind === 'rock' ? 2.2 : 0.6) / S, o.kind === 'rock' ? 1.0 : 0.4);
    for (const b of g.buildings) if (b.alive) consider(b.x, b.y, (buildingHalf(b, !!g.overrun) + 0.1) / S, 1.2);
    return best as { t: number; x: number; y: number; z: number } | null;
  }
  private syncFpMarks(dt: number) {
    const g = this.g;
    if (this.fpShotSeen < 0) this.fpShotSeen = this.shots;
    if (this.shots !== this.fpShotSeen) {
      this.fpShotSeen = this.shots;
      const me = this.obj, fx = -Math.sin(this.yaw), fy = -Math.cos(this.yaw), R = 45 / S;
      const h = this.beamStructureHit(me.x, me.y, me.x + fx * R, me.y + fy * R);
      if (h) {
        // only if the crosshair ray meets the structure before any enemy it hit
        const tgt = g.manualTgt as { x: number; y: number } | null;
        if (!tgt || Math.hypot(tgt.x - me.x, tgt.y - me.y) > h.t) this.addFpMark(h.x, h.y, Math.random() < 0.5, h.z);
      }
    }
    const now = new Map<object, { x: number; y: number }>();
    for (const p of g.projectiles) now.set(p, { x: p.x, y: p.y });
    // hitscan weapons (Marine rifles etc.) leave beams, not projectiles: a new beam whose line reaches a structure marks its near side
    for (const e of g.effects) if (e.kind === 'beam' && e.x2 != null && e.y2 != null && !this.fpPrevShots.has(e)) {
      now.set(e, { x: e.x, y: e.y });
      if (!this.fpBeams.has(e)) { this.fpBeams.add(e); const h = this.beamStructureHit(e.x, e.y, e.x2, e.y2); if (h) this.addFpMark(h.x, h.y, Math.random() < 0.5, h.z); }
    }
    if (this.fpBeams.size > 400) for (const b of this.fpBeams) if (!g.effects.includes(b as Game['effects'][number])) this.fpBeams.delete(b);
    for (const [p, at] of this.fpPrevShots) if (!now.has(p) && !this.fpBeams.has(p) && this.nearStructure(at.x, at.y, 12)) this.addFpMark(at.x, at.y, Math.random() < 0.5);
    this.fpPrevShots = now;
    if (this.fpMarkCur < 0 || this.fpMarkCur > g.deathSeq) this.fpMarkCur = g.deathSeq;
    for (const d of g.deaths) { if (d.seq <= this.fpMarkCur) continue; this.fpMarkCur = d.seq; if (d.cause === 'boom' && this.nearStructure(d.x, d.y, 40)) this.addFpMark(d.x, d.y, true); }
    this.fpMarkCur = Math.max(this.fpMarkCur, g.deathSeq);
    for (let i = 0; i < this.fpMarks.length;) {
      const k = this.fpMarks[i]; k.t += dt;
      if (k.t > 25) { this.scene.remove(k.m); (k.m.material as THREE.Material).dispose(); this.fpMarks.splice(i, 1); continue; }
      (k.m.material as THREE.MeshBasicMaterial).opacity = k.t < 18 ? 1 : 1 - (k.t - 18) / 7;
      i++;
    }
  }

  /** t107: break freshly killed enemies into GLB parts (+ cause particles). */
  private syncDeaths() {
    const g = this.g; if (this.deathCur < 0 || this.deathCur > g.deathSeq) this.deathCur = g.deathSeq; // only kills after entering
    this.dyingUids.clear(); this.fellNow.clear(); const gh = (x: number, y: number) => standH(g.map, x, y), fs = (this.falls ??= new Falls(this.touch ? WING.maxTouch : WING.max3d)); // t267
    for (const f of fs.take(g.deaths, g.deathSeq, gh, g.time)) { const tpl = this.bossTpl.get('gargoyle'), c = this.camera.position; if (tpl && (f.x * S - c.x) ** 2 + (f.y * S - c.z) ** 2 < 140 * 140 && (this.falls3d ??= new WingFalls3d(this.scene, S, gh)).start(f, tpl, bossK(ENEMIES.gargoyle))) { this.fellNow.add(f.seq); g.noise('c_wingfall', f.x, f.y, { lift: 3 }); } else fs.list = fs.list.filter((q) => q !== f); }
    for (const f of this.downs.take(g.deaths, g.deathSeq, (d) => { const G = gh(d.x, d.y); return FALL[d.id].air ? Math.max((d.alt ?? enemyY({ data: ENEMIES[d.id] } as unknown as Enemy) + G) - G, 1.25 * bossK(ENEMIES[d.id])) : 0; }, g.time)) { // t282
      const tpl = this.bossTpl.get(f.id), c = this.camera.position; if (tpl && (f.x * S - c.x) ** 2 + (f.y * S - c.z) ** 2 < 220 * 220 && (this.downs3d ??= new BossFalls3d(this.scene, S, gh)).start(f, tpl, bossK(ENEMIES[f.id]))) this.fellNow.add(f.seq); else this.downs.list = this.downs.list.filter((q) => q !== f);
    }
    for (const f of this.bugsDown.take(g.deaths, g.deathSeq, this.touch ? BUG_MAX.phone : BUG_MAX.near, g.time, (d) => !!this.bugs3d?.ready(d.id) && !this.m2mRest?.hasActiveUid(d.uid) && !this.enemySets.get(d.id)?.skin && (d.x * S - this.camera.position.x) ** 2 + (d.y * S - this.camera.position.z) ** 2 < 70 * 70)) if (!this.bugs3d!.start(f, Math.max(0.6, ENEMIES[f.id].radius * SZ * 1.6))) this.bugsDown.now.delete(f.seq); // t292
    const cam = this.camera.position;
    for (const d of g.deaths) {
      if (d.seq <= this.deathCur) continue; this.deathCur = d.seq;
      const x = d.x * S, z = d.y * S; if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > 140 * 140) continue; // too far to matter
      this.dyingUids.add(d.uid); this.deathFx3d(d, x, z);
    }
  }
  private deathFx3d(d: DeathEvent, x: number, z: number) {
    const data = ENEMIES[d.id]; if (!data) return;
    if ((d.gone ?? 0) & HEAD && !d.layer) this.headBurst(d, x, z); // t293
    if (this.fellNow.has(d.seq) && ownDeath(d)) { this.burst(x, (d.alt ?? enemyY({ data } as unknown as Enemy) + standH(this.g.map, d.x, d.y)) + 0.6, z, BOSS_COL[d.id] ?? 0x8a3fd8, 12); return; } // t282: it goes down its own way (bossFall3d.ts)
    if (this.bugsDown.now.has(d.seq)) { if (!((d.gone ?? 0) & HEAD)) this.burst(x, 0.6 + standH(this.g.map, d.x, d.y), z, d.cause === 'burn' ? 0xff7a2a : d.cause === 'shock' ? 0xfff27a : ICHOR[d.id], 9); return; } // t292: it goes down in one piece (bugFall3d.ts)
    if (this.fellNow.has(d.seq)) { this.burst(x, d.alt ?? enemyY({ data } as unknown as Enemy) + standH(this.g.map, d.x, d.y), z, ICHOR.gargoyle, 9); return; } // t267: it spins to the ground instead
    if (topples(d)) { this.burst(x, 0.8 + standH(this.g.map, d.x, d.y), z, d.cause === 'boom' ? 0xffa040 : d.cause === 'ice' ? 0xdff8ff : d.cause === 'shock' ? 0xfff27a : ICHOR.armadillo, 9); return; } // t269: he goes over on his back (arma3d.ts)
    if (dropsOver(d)) { this.burst(x, 0.8 + standH(this.g.map, d.x, d.y), z, d.cause === 'boom' ? 0xffa040 : d.cause === 'ice' ? 0xdff8ff : d.cause === 'shock' ? 0xfff27a : ICHOR.chupacabra, 9); return; } // t289
    if (d.id === MIRROR.id) { const y = standH(this.g.map, d.x, d.y); for (const [h, n] of [[1.6, 9], [1.1, 14], [0.5, 9]]) this.burst(x, y + h, z, n > 9 ? 0xeaf1ff : 0x9fb0cc, n, 0.8); this.impacts.puff(new THREE.Vector3(x, y + 1, z), 0x2a2733, 1.2, 0.9, 0.5); return; } // t270: it breaks like glass
    if (data.wyrm) { const W = WYRMS[d.id]; this.burst(x, d.alt ?? W.airM + standH(this.g.map, d.x, d.y), z, 0xff7a2a, 9); return; } // t274: it falls in one piece too
    if (data.drake && !d.layer) { this.burst(x, d.alt ?? 6 + standH(this.g.map, d.x, d.y), z, 0xff6a2a, 16); return; } // t272: it comes down in one piece (dragons3d.ts)
    if (data.ship || data.nest) return; // t246: it falls in one piece (rift3d.ts); t251: nests3d.ts blows it up
    if ((d.id === RIFT.troop || d.reinforcement) && !d.layer) {
      const gh = standH(this.g.map, d.x, d.y);
      const alienCol = d.reinforcement === 'warden' ? 0x60c8dd : 0x8a5ad0;
      if (d.cause !== 'boom' && d.cause !== 'ice') {
        if (!this.m2mRest?.hasActiveUid(d.uid)) {
          (this.rift3d ??= new Rift3d(this.scene)).fallTrooper(x, gh, z, -d.ang, d.dx, d.dy, d.reinforcement === 'warden');
        }
        this.burst(x, gh + 0.9, z, d.cause === 'burn' ? 0xff7a2a : d.cause === 'shock' ? 0xfff27a : alienCol, 10);
        return;
      }
    }
    const fake = { data } as unknown as Enemy, gh = standH(this.g.map, d.x, d.y), D = this.dummy, bloon = data.family === 'bloon';
    const y = enemyY(fake) + gh, col = enemyCol(fake);
    let parts: PartSrc[] = [];
    if (!d.layer) {
      if (data.boss || d.id === 'moab' || data.air) {
        const tpl = this.bossTpl.get(d.id), k = bossK(data), glb = ENEMY_GLB[d.id];
        if (tpl) {
          let ps = this.bossParts.get(d.id);
          if (!ps) { ps = []; tpl.updateMatrixWorld(true); tpl.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) ps!.push({ geometry: m.geometry, material: Array.isArray(m.material) ? m.material[0] : m.material, local: m.matrixWorld.clone() }); }); this.bossParts.set(d.id, ps); }
          parts = ps;
        }
        D.position.set(x, glb && CENTRED_GLB.has(glb) ? Math.max(y, gh + 1.25 * k) : glb ? gh : y, z); D.rotation.set(0, -d.ang, 0); D.scale.setScalar(k);
      } else {
        const set = this.enemySets.get(d.id);
        if (d.id === RIFT.troop || d.reinforcement) parts = trooperParts();
        else if (set) parts = set.parts.map((im) => ({ geometry: im.geometry, material: im.material as THREE.Material }));
        else { const im = bloon ? (this.bloonMeshes.get(d.id) ?? this.bloonMesh) : this.bugMesh; parts = [{ geometry: im.geometry, material: im.material as THREE.Material }]; }
        if (bloon) { D.position.set(x, y, z); D.rotation.set(0, d.uid * 1.7, 0); D.scale.setScalar((enemyR(fake) / 0.62) * 0.95); }
        else { D.position.set(x, gh, z); D.rotation.set(0, -d.ang, 0); D.scale.setScalar(d.id === RIFT.troop || d.reinforcement ? 1 : Math.max(0.6, data.radius * SZ * 1.6)); }
      }
      D.updateMatrix(); if (d.gone) parts = parts.map((p) => ({ ...p, geometry: without(p.geometry, d.gone!) }));
      this.deathParts.spawn(parts, D.matrix, d.dx, d.dy, d.cause, d.boss, gh + 0.05);
    }
    if (bloon) {
      this.vfx.reduceFlash = !!this.g.reduceFlash;
      this.vfx.balloonPop(x, d.alt ?? y, z, data, d.layer, d.cause, gh);
      return;
    }
    // t135 Part 2: ragdoll-style death for bugs / monsters (Rapier), plus physical debris on explosions
    const n = d.layer ? 5 : d.boss ? 30 : 8, py = bloon ? y : gh + 0.6;
    switch (d.cause) {
      case 'burn': this.burst(x, py, z, 0xff7a2a, n); this.burst(x, py, z, 0x3a3430, Math.ceil(n / 2)); break;
      case 'ice': this.burst(x, py, z, 0xdff8ff, n + (d.shatter ? 8 : 4)); this.burst(x, py, z, 0x8fd4ff, 4); break;
      case 'shock': this.burst(x, py, z, 0xfff27a, n + 4); this.burst(x, py, z, 0xbff4ff, 4); break;
      case 'boom': this.burst(x, py, z, 0xffa040, n + 6); this.burst(x, py, z, 0x555048, 6); break;
      default: this.burst(x, py, z, col, n);
    }
  }
  // ---- enemy reactions (ENEMY_FEEL): smooth turning, hit flinch + red flash, bite lunge, rising out of the ground, step bob
  /** t257: movement and effects of the monsters' attacks */ private atk!: Attacks3d;
  /** t269: which way an armadillo faces: he turns, he doesn't jump round. */
  private armaAt = new WeakMap<Enemy, number>();
  private armaTurn(e: Enemy, dt: number): number { const want = e === this.obj ? this.bodyAng : e.ang, was = this.armaAt.get(e) ?? want, now = was + Math.atan2(Math.sin(want - was), Math.cos(want - was)) * Math.min(1, dt * 10); this.armaAt.set(e, now); return -now; }
  /** Who a blow of `e` meets: the nearest soldier, vehicle or tower ahead of it within reach. Only for the drawing. */
  private preyOf(e: Enemy, L: number): Prey | null {
    const g = this.g, ca = Math.cos(e.ang), sa = Math.sin(e.ang); let best: Unit | Tower | null = null, bd = L + 2.6, metal = false, h = 1.2, br = 0.4;
    const see = (o: Unit | Tower, r: number, m: boolean, y: number) => { const dx = (o.x - e.x) * S, dz = (o.y - e.y) * S, d = Math.hypot(dx, dz), q = d - r; if (q < bd && (d < L * 0.7 + r || (dx * ca + dz * sa) / d > 0.2)) { bd = q; best = o; metal = m; h = y; br = r; } };
    for (const u of g.units) if (u.alive && !u.garrison && u.dropT <= 0) see(u, u.data.vehicle ? 1.5 : 0.4, !!u.data.vehicle, u.data.vehicle ? 1.1 : 1.25);
    for (const t of g.towers) if (t.alive) see(t, g.towerRadius(t.data.id) * S, true, 1.3);
    const o = best as Unit | Tower | null; if (!o) return null; const dx = (o.x - e.x) * S, dz = (o.y - e.y) * S, d = Math.hypot(dx, dz) || 1, gy = standH(g.map, o.x, o.y), self = o === this.obj && !this.third, k = self ? Math.max(0.35, d - 1.1) / d : Math.max(0.2, d - br) / d; // on its near side; your own not in your eyes
    return { x: e.x * S + dx * k, y: gy + (self ? 0.95 : h), z: e.y * S + dz * k, metal, gy, self };
  }
  /** t284 */ private foot = new Footing((x, z) => standH(this.g.map, x / S, z / S), this.touch ? FOOTING.farPhone : FOOTING.far);
  private eAnim = new Map<Enemy, { yaw: number; fl: number; hf: number; hp: number; bite: number; lunge: number; born: number; r?: React }>();
  /** t301 */ private sense = new DangerSense(); private react = new HitReact((e, boss) => { const v = boss ? roarVoice(e.data.id) : callVoice(e.data); if (v) this.g.noise(v, e.x, e.y, { lift: 0.8 + e.data.radius * 0.04, k: boss ? 0.6 : 1.25, rate: boss ? 1.3 : pitchOf(e.data) * 1.2 }); });
  private fpStart = performance.now() / 1000;
  /** Pose a walking enemy into `o` (position / rotation / scale); returns the hit-flash amount 0..1 for tinting. */
  private enemyPose(o: THREE.Object3D, e: Enemy, x: number, gh: number, z: number, k: number, ph: number | null, dt: number, /** half length, m */ L = k): number {
    const A = ENEMY_FEEL, now = performance.now() / 1000, want = -(e === this.obj ? this.bodyAng : e.ang);
    let a = this.eAnim.get(e);
    if (!a) {
      a = { yaw: want, fl: 0, hf: 0, hp: e.hp, bite: e.ov?.biteCd ?? 0, lunge: 0, born: e.hunt && now - this.fpStart > 1.5 ? now : -1 };
      this.eAnim.set(e, a); if (a.born > 0) this.burst(x, gh + 0.1, z, 0x7a6a4a, 7);
    }
    let dy = want - a.yaw; dy = (((dy + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI; a.yaw += dy * Math.min(1, dt * A.turn);
    // a hit = the sim's hit flash OR lost HP since the last frame (works at any frame rate / on co-op mirrors)
    a.fl = Math.max(0, a.fl - dt * A.flinchDecay);
    if ((e.hitFlash > 0 && a.hf <= 0) || e.hp < a.hp - 0.01) a.fl = 1; a.hf = e.hitFlash; a.hp = e.hp;
    const bc = e.ov?.biteCd ?? 0; if (bc > a.bite + 0.05) a.lunge = A.lungeDur; a.bite = bc; a.lunge = Math.max(0, a.lunge - dt);
    const act = this.atk.now, lt = !e.act && a.lunge > 0 ? Math.sin((1 - a.lunge / A.lungeDur) * Math.PI) : 0;
    const em = a.born > 0 ? Math.max(0, 1 - (now - a.born) / A.emergeDur) : 0;
    const fx = Math.cos(a.yaw), fz = -Math.sin(a.yaw), push = lt * A.lungeReach * k, cam = this.camera.position, q = this.react.step(a.r ??= this.react.fresh(e), e, a.yaw, dt, Math.hypot(x - cam.x, z - cam.z), !!e.act || lt > 0, this.g.net === 'client'); // t301: it gives way to the side the shot pushed it
    const bob = ph != null ? Math.abs(Math.sin(ph)) * A.stepBob * k : 0, rock = ph != null ? Math.sin(ph) * A.stepRock : 0;
    o.position.set(x + fx * push + q.px * k, gh + bob + q.up * 0.5 * k - em * em * A.emergeDepth * k, z + fz * push + q.pz * k);
    o.rotation.order = 'YXZ'; o.rotation.set(rock + q.roll, a.yaw + q.twist, q.lean - lt * A.lungeDip);
    o.scale.setScalar(k * (1 + q.swell * A.flinchSwell));
    if (act) this.atk.rigid(o, act.pose, L, e.data.boss || e.data.id === 'bramble' || e.data.id === 'bile_titan' ? k * 0.6 : 1); // t257
    // t284: beasts lean with the hill; two-legged ones with joints get it into their feet instead, giants only hint at it
    const id = e.data.id, lean = id === 'bramble' || id === 'boss_weaver' || e.data.air || this.enemySets.get(id)?.skel ? 0 : o.userData.biped || this.enemySets.get(id)?.biped ? 0.25 : e.data.boss ? 0.6 : 0.9;
    if (lean) tilt(o, this.foot.of(e, x, z, Math.min(6, Math.max(0.35, L * 0.7)), this.camera.position, dt), lean * (1 - em));
    return a.fl;
  }
  /** Bloon hit: a quick squash + flash. */
  private bloonHit(e: Enemy, dt: number): number {
    let a = this.eAnim.get(e); if (!a) { a = { yaw: 0, fl: 0, hf: 0, hp: e.hp, bite: 0, lunge: 0, born: -1 }; this.eAnim.set(e, a); }
    a.fl = Math.max(0, a.fl - dt * ENEMY_FEEL.flinchDecay * 1.4);
    if ((e.hitFlash > 0 && a.hf <= 0) || e.hp < a.hp - 0.01) a.fl = 1; a.hf = e.hitFlash; a.hp = e.hp;
    return a.fl;
  }
  /** Mirror the live sim into the instanced meshes. */
  private arrivalVisual: ArrivalVisual | null = null;
  /** t256: the landing spot's beacon, ring and aircraft: Last Signal's own, told by the match clock. */
  private syncUplink() {
    const up = this.ov2?.uplink, at = up?.at; if (!up || !at) { if (this.rescue && this.upRun) this.rescue.root.visible = false; return; }
    if (!this.rescue) { this.rescue = new RescueVisual(); this.scene.add(this.rescue.root); }
    const r = (this.upRun ??= { signal: null, pickup: null, exploring: false, elapsed: 0, racks: [] }), g = this.g; if (r.signal?.x !== at.x || r.signal.y !== at.y) r.signal = { x: at.x, y: at.y, kind: 'rescue', seconds: 0, required: 1, inRange: false, radiusM: UPLINK.radiusM };
    r.signal!.seconds = up.done; r.signal!.inRange = up.held > 0; r.pickup = SIGNAL.pickupSeconds * Math.max(0, up.flight * 1.5 - 0.5); r.away = up.flight <= 0; this.rescue.root.visible = true;
    this.rescue.sync(r, this.obj, S, (x, y) => standH(g.map, x, y), g.time);
  }
  /** A marker on the screen over a spot on the ground, while you are not in it. */
  private pin(post: Vec | null, on: boolean, supply = false) {
    let marker = this.el.beacon; if (!marker) { if (!post) return; marker = this.el.beacon = document.createElement('div'); marker.className = 'ps-beacon'; marker.setAttribute('aria-hidden', 'true'); marker.innerHTML = '<i></i>'; this.root.appendChild(marker); }
    marker.hidden = true; if (!post || !on) return; const p = this.v2.set(post.x * S, standH(this.g.map, post.x, post.y) + 5.1, post.y * S).project(this.camera);
    if (p.z > -1 && p.z < 1 && Math.abs(p.x) < 0.94 && Math.abs(p.y) < 0.88) { marker.hidden = false; marker.style.left = 50 + p.x * 50 + '%'; marker.style.top = 50 - p.y * 50 + '%'; marker.classList.toggle('supply', supply); }
  }
  private syncEntities(dt: number) {
    this.frameDt = Math.max(1e-3, dt);
    const g = this.g, D = this.dummy, me = this.obj;
    if (g.overrun?.rounds) {
      this.rescue?.sync(g.overrun.rounds, me, S, (x, y) => standH(g.map, x, y), g.time);
      if (!this.arrivalVisual && g.overrun.rounds.arrival) {
        this.arrivalVisual = new ArrivalVisual();
        this.scene.add(this.arrivalVisual.root);
      }
      this.arrivalVisual?.sync(g.overrun.rounds.arrival, g.effects, S, (x, y) => standH(g.map, x, y));
    }
    this.syncUplink(); this.shells3d?.begin();
    this.syncDeaths();
    if (this.webs3d || g.webs.shots.length || g.webs.ties.length) (this.webs3d ??= new Webs3d(this.scene)).sync(g.webs, S, g.time, (x, y) => standH(g.map, x, y), (e, out) => this.webHand(e, out), this.obj);
    this.webNote();
    if (this.rift3d || g.rifts.busy) (this.rift3d ??= new Rift3d(this.scene)).sync(g.rifts, S, (x, y) => standH(g.map, x, y), g.time, g.paused ? 0 : dt, this.riftFx); // t246
    if (!this.ovr && (this.calls3d || g.strikes.length || g.units.some((u) => u.dropT > 0) || ((this.armT -= dt) < 0 && ((this.armT = 1), g.towers.some((t) => t.t.combat?.nuke))))) (this.calls3d ??= this.makeCalls()).sync(g, S, g.paused ? 0 : dt, (x, y) => standH(g.map, x, y)); // t219
    if (this.ov2?.powers) (this.lobs3d ??= new Lobs3d(this.scene)).sync(this.held.length ? [...this.ov2.powers.lobs, ...this.held] : this.ov2.powers.lobs, S, g.time); this.held.length = 0;
    if (this.ov2?.powers && !g.paused) for (const l of this.ov2.powers.lobs) { const c = this.camera.position, x = l.x * S, z = l.y * S; if ((x - c.x) ** 2 + (z - c.z) ** 2 < 70 * 70) this.atk.fxs.trail(l.k, x, l.z, z, dt); } // t257
    const sight = this.isFly && this.obj.alive && !(this.obj as Enemy).data.drake ? this.ov2?.powers.bombAt(this.obj as Enemy) : null; // t240
    const steps: { x: number; y: number; r: number; k: number; ang?: number; len?: number }[] = [...g.levi.marks(), ...g.drakes.marks()], pw = this.ov2?.powers; for (const e of g.enemies) { const q = e.alive && e.roll?.s === 'wind' ? g.rollers.aim(e) : null; if (q) steps.push({ x: e.x, y: e.y, r: q.w * 1.25, k: q.locked ? 1 : q.k, ang: q.a, len: q.len }); } /* t269: the way he is going to roll */ for (const e of g.enemies) { const q = e.alive && e.chu ? g.chupas.aim(e) : null; if (q) steps.push({ x: q.x, y: q.y, r: q.r, k: q.locked ? 1 : q.k }); } /* t289: where he will land */ for (const e of g.enemies) { const q = e.alive && e.dig ? g.diggers.mark(e) : null; if (q?.now) steps.push({ x: q.x, y: q.y, r: q.r, k: q.k > 0.55 ? 1 : q.k }); } /* t300: where the ground opens */ if (sight || this.danger || steps.length || pw?.warns.length || pw?.lobs.some((l) => l.k === 'rock')) (this.danger ??= new Danger3D(this.scene, S, (x, y) => standH(g.map, x, y))).sync(pw, steps, sight);
    const md = this.ov2?.medals; if (md && (this.air || md.ships.length || md.mark || md.reconT > 0)) (this.air ??= new AirSupport({ scene: this.scene, S, h: (x, y) => standH(g.map, x, y), beam: (a, b, c, w, t) => this.shotFx.beam(a, b, c, w, t, 'streak'), audio: () => g.fpAudio?.bus?.() ?? null, low: this.vm.quality === 'low' })).update(dt, md, this.camera, g.paused);
    this.syncFpMarks(dt);
    this.react.tick(dt); let nb = 0, ng = 0; const live = new Set<Enemy>(); const liveWorms: Enemy[] = [];
    for (const m of this.bloonMeshes.values()) m.userData._n = 0; this.bloonMesh.userData._n = 0;
    const eg: Record<string, string> = {};
    if (!this.m2mBosses) this.m2mBosses = new M2mBossManager(this.scene); this.m2mBosses.beginFrame();
    if (!this.m2mBugs) this.m2mBugs = new M2mBugManager(this.scene, this.touch ? 12 : this.fewFx ? 16 : 24); this.m2mBugs.beginFrame();
    if (!this.m2mRest) this.m2mRest = new M2mRestManager(this.scene, this.touch ? 10 : this.fewFx ? 16 : 24); this.m2mRest.beginFrame(); this.m2mRest.setMetresPerPixel(S);
    for (const e of g.allies.length ? [...g.enemies, ...g.allies] : g.enemies) { // t190: charmed bugs live in g.allies
      if (!e.alive) continue; live.add(e); if (!this.met.has(e.data.id)) { this.met.add(e.data.id); this.meet.get(e.data.id)?.(); } const tk = this.atk.begin(e, g.time, g.paused ? 0 : dt), cam = this.camera.position; // t257
      if (e === me && (!this.third || this.hideMe)) { const m = this.bossModels.get(e); if (m) m.visible = false; this.wormKings.hide(e); this.armas.hide(e); if (e.data.roller) this.armas.minds.of(e).step(g, g.paused ? 0 : dt, S, tk); this.chupas.hide(e); if (e.data.prowler) this.chupas.minds.of(e).step(g, g.paused ? 0 : dt, S, tk); continue; } // t78: an insect doesn't render its own body (the viewmodel shows its head)
      const gh = standH(g.map, e.x, e.y), x = e.x * S, z = e.y * S, y = this.ey(e), id = e.data.id; if (e.dig && buried(e)) { this.seen.delete(e); continue; } // t300: under the ground
      if (e.data.ship) { this.seen.set(e, { x, y, z, c: 0x8a5ad0 }); continue; } // t246: drawn by rift3d.ts
      if (e.data.nest) { this.nestList.push(e); this.seen.set(e, { x, y, z, c: 0xffa53a }); continue; } // t251: drawn together after the loop
      if (e.ov.reinforcement || id === RIFT.troop) {
        const warden = e.ov.reinforcement === 'warden'; let model = this.bossModels.get(e);
        if (model && !warden && !model.userData.src && lancerHere()) { this.scene.remove(model); this.bossModels.delete(e); model = undefined; } // t293: his own model is here now
        if (!model) { model = riftTrooper(warden); this.bossModels.set(e, model); this.scene.add(model); }
        const was = this.walkPh.get(e)?.ph, gait = this.walkPhase(e, 1, true), a = this.riftGo.get(e) ?? 0, go = a + ((was != null && gait - was > 1e-4 ? 1 : 0) - a) * Math.min(1, dt * 7); this.riftGo.set(e, go);
        this.enemyPose(model, e, x, gh, z, 1, gait, dt); model.position.y = Math.max(gh, model.position.y); // it came down from the sky, not up out of the ground
        const an = this.eAnim.get(e), stab = an && an.lunge > 0 ? Math.sin((1 - an.lunge / ENEMY_FEEL.lungeDur) * Math.PI) : 0; poseTrooper(model, gait, go, stab, Math.max(stab, e.ov.windup !== undefined ? 1 : 0, an?.fl ?? 0));
        if (id === RIFT.troop) { if (e.gone & LEGS) this.crawl(model, e, 1, gait, true, 2.2); stripTrooper(model, e.gone); model.updateMatrixWorld(true); this.limb3.put(e, model.matrixWorld, BODY.rift_lancer); } // t293
        if (id === RIFT.troop) { const at = this.weakAt.get(e) ?? new THREE.Vector3(); model.updateMatrixWorld(true); at.set(CORE.x, CORE.y, 0).applyMatrix4(model.matrixWorld); this.weakAt.set(e, at); }
        if ((id === RIFT.troop || e.ov.reinforcement === 'lancer') && !warden && !e.gone && isM2mRest('rift_lancer')) {
          const spec = REST_RIG_SPECS.rift_lancer, atkNow = !!tk || stab > 0.05 || e.ov.windup !== undefined;
          const tn = elemTint(e); this.tmpC.setHex(tn ?? 0xffffff); if ((an?.fl ?? 0) > 0) this.tmpC.lerp(HIT_C, (an?.fl ?? 0) * ENEMY_FEEL.flinchTint);
          const handled = this.m2mRest!.updateRest(e, 'rift_lancer', spec.glbKey, spec.style, model.position, model.quaternion, model.scale, this.tmpC.getHex(), atkNow, false, cam, dt, g.paused);
          model.visible = !handled;
        } else model.visible = true;
        this.seen.set(e, { x, y: gh + 1.2, z, c: warden ? 0x60c8dd : 0x8a5ad0 }); continue;
      }
      if (e.data.mirror) { // t270: drawn with the troops below: it is one of them to look at
        this.doubles.push(e); const at = this.weakAt.get(e) ?? new THREE.Vector3(); this.weakAt.set(e, at.set(x, gh + 1.62, z)); this.seen.set(e, { x, y: gh + 1.1, z, c: 0xdfe6f2 });
        if (!g.paused && Math.random() < dt * 5 && (x - cam.x) ** 2 + (z - cam.z) ** 2 < 45 * 45) { const a = Math.random() * 6.283; this.impacts.puff(new THREE.Vector3(x + Math.cos(a) * 0.35, gh + 0.15, z + Math.sin(a) * 0.35), 0x2a2733, 0.55, 1.1, 0.25); }
        continue;
      }
      if (e.data.roller) { // t269
        const yaw = e.roll ? e.roll.a : -this.armaTurn(e, dt), a = this.armas; a.pose(g, e, x, gh, z, yaw, g.paused ? 0 : dt, elemTint(e), tk); if (tk && !e.roll) this.atk.fx(e, x, gh, z, yaw, 1.5, 1.9, cam, e === me);
        const at = this.weakAt.get(e) ?? new THREE.Vector3(); this.boneLimbs(e, a, at); if (e.roll?.s === 'daze' && e.roll.crash && !this.g.reduceFlash && Math.random() < dt * 9) this.burst(x + Math.cos(yaw) * 0.5, gh + 2.1, z + Math.sin(yaw) * 0.5, 0xfff27a, 1, 0.6);
        this.seen.set(e, { x, y: gh + 0.7, z, c: enemyCol(e) }); continue;
      }
      if (e.data.prowler) { // t289
        const yaw = -this.armaTurn(e, dt), a = this.chupas, mine = !this.third && e.chu?.s === 'drain' && e.chu.prey === this.obj ? Math.min(1, e.chu.t * 5) : 0; /* (at arm's length from your own eyes, or you would look into his throat) */ a.pose(g, e, x - Math.cos(yaw) * 0.8 * mine, gh - 0.05 * mine, z - Math.sin(yaw) * 0.8 * mine, yaw, g.paused ? 0 : dt, elemTint(e), tk, mine); if (tk && !e.chu) this.atk.fx(e, x, gh, z, yaw, 1.2, 1.5, cam, e === me);
        const at = this.weakAt.get(e) ?? new THREE.Vector3(); this.boneLimbs(e, a, at); if (e.chu?.s === 'drain' && !g.paused && Math.random() < dt * 14) this.burst(x + Math.cos(yaw) * 0.7, gh + 1.25, z + Math.sin(yaw) * 0.7, 0xb01820, 1, 0.5);
        this.seen.set(e, { x, y: gh + 0.7 + g.chupas.lift(e), z, c: enemyCol(e) }); continue;
      }
      if (id === 'worm_swarm') {
        liveWorms.push(e);
        this.seen.set(e, { x, y: gh + 0.45 * (e.scaleMul || 1), z, c: 0x8e141b });
        continue;
      }
      if (e.data.drake || e.data.wyrm) { // t272
        const D3 = (this.drakes3d ??= new Dragons3d(this.scene, () => this.vfx, S, (a, b) => standH(g.map, a, b), this.fewFx)), at = this.weakAt.get(e) ?? new THREE.Vector3(); if (D3[e.data.wyrm ? 'wyrm' : 'pose'](e, g, g.paused ? 0 : dt, elemTint(e), at)) this.weakAt.set(e, at); this.seen.set(e, { x, y, z, c: 0xd0401c }); continue;
      }
      if (id === 'boss_worms') { // t243: a heap of several lobes, the first ones drawn whatever else crawls about, and the giants that rear up out of it
        const max = this.touch ? 5 : 7, L = this.lobes.get(e) ?? []; this.lobes.set(e, L); L.length = Math.min(L.length, lobesOf(e, max)); while (L.length < lobesOf(e, max)) L.push(lobe(e, L.length + 7 * Math.floor(g.time)));
        L.forEach((l, i) => placeLobe(l, e, i, g.time, S)); liveWorms.unshift(...L);
        const w = this.ov2?.powers.warns.find((q) => q.e === e); this.wormKings.pose(e, x, gh, z, e === me ? this.bodyAng : e.ang, g.time, g.paused ? 0 : dt, w && w.t > 0 ? 1 - w.t / w.dur * 0.6 : 0, elemTint(e), tk); if (tk) this.atk.fx(e, x, gh, z, e === me ? this.bodyAng : e.ang, 1.6, 3.4, cam, e === me); // t257
        this.seen.set(e, { x, y: gh + 1.4, z, c: 0x8e141b }); continue;
      }
      if (e.data.vine) { // t244: drawn together after the loop
        if (e.data.vine === 'wall') { const L = e.hunt ? 2 / S : 5.6 / S; this.vWalls.push({ id: e.uid, x: e.x, y: e.y, ang: e.ang + Math.PI / 2, len: L, hp: e.hp / e.maxHp, grow: Math.min(1, g.vines.age(e) / 0.5), hit: this.vineHit(e) }); }
        else { const o = g.vines.prey(e), d = o ? Math.hypot(o.x - e.x, o.y - e.y) * S : 99; this.vBombs.push({ id: e.uid, x: e.x, y: e.y, z: y, fuse: Math.min(1, Math.max(0, (6 - d) / 5)) }); }
        this.seen.set(e, { x, y: e.data.vine === 'wall' ? gh + 1 : y, z, c: enemyCol(e) }); continue;
      }
      if (e.data.boss || id === 'moab' || id === 'bramble' || e.data.air) {
        const m = this.bossModel(e), k = bossK(e.data), glb = m.userData.glb as string | undefined; if (e === me) m.visible = true;
        // t76: walker GLBs stand on the ground; centred blimp/flyer GLBs float high enough not to clip terrain
        const yy = !glb ? y : CENTRED_GLB.has(glb) ? Math.max(y, gh + 1.25 * k) : gh, bx = (m.userData.size ?? BOX1) as { x: number; h: number }, BL = bx.x * k, BH = bx.h * k;
        if (glb && !CENTRED_GLB.has(glb)) this.enemyPose(m, e, x, id === 'bramble' ? this.hover(e, gh, g.paused ? 0 : dt) : isLevi(e) ? this.leviFloor(e, dt) : gh, z, k, null, dt, BL); // walkers: smooth turn + flinch (no step bob on giants)
        else if (winged(id)) { // t267
          const w = this.wingMind.pose(e, g.time, S, gh), q = w.side * 0.5; m.position.set(x - Math.sin(e.ang) * q, e.ov.alt != null ? yy : yy + w.alt - WING.laneM, z + Math.cos(e.ang) * q); leanWings(m, e.ang, w); m.scale.setScalar(k); beatWings(m.userData.wingU ??= ownWings(m), w.beat, w.sweep);
        } else { m.position.set(x, yy, z); m.rotation.set(0, -e.ang, Math.max(-0.35, Math.min(0.35, (e.ov.vel?.[2] ?? 0) * 0.05))); m.scale.setScalar(k); if (tk) this.atk.rigid(m, tk.pose, BL, k * 0.9); }
        this.atk.bend(m.userData.bends as Bend[] | undefined, tk && tk.pose, !!m.userData.arm); if (tk) this.atk.fx(e, x, CENTRED_GLB.has(glb ?? '') ? yy : gh, z, e === me ? this.bodyAng : e.ang, BL, BH, cam, e === me); // t257
        if (m.userData.walkU) { const ph = this.walkPhase(e, k, !!m.userData.biped); for (const u of m.userData.walkU as { value: number }[]) u.value = ph; }
        if (m.userData.arm) this.giant(e, m, k, dt);
        if (glb === 'bloon_moab' && e.hp < e.maxHp * 0.5 && !g.paused && (this.smokeT -= dt) <= 0) { this.smokeT = 0.1 + 0.2 * (e.hp / e.maxHp); const a = Math.random() * 6.28; this.riftFx.puff(x - Math.cos(e.ang) * k * 0.6 + Math.cos(a) * 0.4, yy + 0.6 * k, z - Math.sin(e.ang) * k * 0.6 + Math.sin(a) * 0.4, e.hp < e.maxHp * 0.25 ? 0x2a2622 : 0x5a5650, 1.6, 1.4, 1.5); } // t251: a holed airship smokes
        if (glb === 'weaver') this.weaver(e, m, k, dt);
        if (glb === 'bramble') this.bramble(e, m, dt);
        if (glb) eg[id] = glb; if (glb && glb !== 'weaver' && glb !== 'bramble' && !CENTRED_GLB.has(glb)) { m.updateMatrix(); this.markLimb(e, this.bossLimbs.get(id), m.matrix, 0); }
        if (m.userData.gones) for (const u of m.userData.gones as { value: number }[]) u.value = e.gone >> 1; if (glb) this.bossLimbs3(e, m, id); // t293
        if (glb && this.bossFar.get(id)) this.bossLod(e, m, id, x, z); // P2
        if (e.legsBroken) { // t177
          const cu = m.userData.crippleU as { value: number } | undefined; m.traverse((q) => { const mm = (q as THREE.Mesh).material as THREE.Material | undefined; const c2 = mm?.userData.crippleU as { value: number } | undefined; if (c2) c2.value = 1; }); void cu;
          if (id !== 'bramble') { m.position.y -= 0.12 * k; m.rotation.z += 0.08; }
        } else m.traverse((q) => { const c2 = ((q as THREE.Mesh).material as THREE.Material | undefined)?.userData.crippleU as { value: number } | undefined; if (c2 && c2.value) c2.value = 0; });
        if (isM2mBoss(id)) {
          const atkNow = !!tk || (this.eAnim.get(e)?.lunge ?? 0) > 0 || (id === 'boss_dreadnought' && ((this.blows.get(e) ?? -1) >= 0 || !!e.act));
          const gl = winged(id) && this.wingMind.pose(e, g.time, S, gh).sweep < 0.25;
          const q = this.eAnim.get(e)?.r ? this.react.out : null; this.m2mBosses!.tiltX = q?.roll ?? 0; this.m2mBosses!.tiltZ = q?.lean ?? 0; // t301
          const handled = this.m2mBosses!.updateBoss(e, m.position.x, m.position.y, m.position.z, -m.rotation.y, k, atkNow, false, gl, cam, dt, g.paused);
          m.visible = !handled;
        }
        this.seen.set(e, { x, y, z, c: BOSS_COL[id] ?? 0x8a3fd8 }); continue;
      }
      const set = this.enemySets.get(id); let hf = 0, hill: [number, number] | undefined, far: { parts: THREE.InstancedMesh[]; n: number } | null = null;
      if (set) { // t76: per-type GLB instancing
        if (set.n + (set.far?.n ?? 0) >= set.cap) continue;
        if (e.data.family === 'bloon') {
          const k = (enemyR(e) / 0.62) * 0.95, t = performance.now() / 300 + e.uid, bob = Math.sin(t) * 0.12;
          hf = this.bloonHit(e, dt);
          D.position.set(x, y + bob, z); D.rotation.order = 'XYZ'; D.rotation.set(Math.sin(t * 0.7) * 0.06, facesYou(set.glb) ? Math.atan2(this.camera.position.x - x, this.camera.position.z - z) + Math.sin(t * 0.3) * 0.16 : e.uid * 1.7, Math.cos(t * 0.6) * 0.06); D.scale.set(k * (1 + 0.1 * hf), k * (1 - 0.14 * hf), k * (1 + 0.1 * hf));
          this.seen.set(e, { x, y, z, c: enemyCol(e) }); nb++;
          if (set.far) { const d2 = (x - cam.x) ** 2 + (z - cam.z) ** 2, lim = (this.farWas.has(e) ? BLOON_FAR.far - BLOON_FAR.back : BLOON_FAR.far) * Math.max(1, 0.7 / Math.tan((this.camera.fov * Math.PI) / 360)); if (d2 > lim * lim) { far = set.far; this.farWas.add(e); } else this.farWas.delete(e); } // P2
        } else {
          const k = (set.skin ? set.skin.scale : Math.max(0.6, e.data.radius * SZ * 1.6)) * (e.ov.brute ? SURV.bruteScale : 1), ph = this.limbPh = this.walkPhase(e, k, !!set.biped, !!set.skel), wk = set.skel ? this.walkPh.get(e) : undefined;
          hf = this.enemyPose(D, e, x, gh, z, k, set.walk && !set.skel ? ph : null, dt, (set.box?.x ?? 1) * k); // a skeleton does its own bobbing
          if (set.skin) { D.rotation.z -= (set.skel ? 0 : set.skin.lean) + Math.sin(ph * 0.5 + e.uid) * (set.skel ? 0.02 : 0.05); D.scale.x *= set.skin.wide; D.scale.z *= set.skin.wide; } // hunched, swaying stagger
          if (e.dig) Dig3d.pose(g, e, D, (set.box?.h ?? 1) * k, (set.box?.x ?? 1) * k); // t300
          const lod = set.far && (x - this.camera.position.x) ** 2 + (z - this.camera.position.z) ** 2 > CREATURE_FAR ** 2 ? set.far : set;
          if (lod.walk) lod.walk.setX(lod.n, ph);
          if (lod.atk) setBend(lod.atk, lod.n, tk && tk.pose); if (tk) this.atk.fx(e, x, gh, z, e === me ? this.bodyAng : e.ang, (set.box?.x ?? 1) * k, (set.box?.h ?? 1) * k, cam, e === me); // t257
          if (wk) { lod.gait?.setX(lod.n, wk.g ?? 1); D.updateMatrix(); const q = hill = ownSlope(this.foot.of(e, x, z, 0.4 * k, this.camera.position, dt), D.matrix); lod.step?.setXYZW(lod.n, 0, wk.D ?? 0, q[0], 1 + q[1]); } // t284
          if (lod.atk && crawling(e.gone)) { const q = this.down3.get(e) ?? 0; lod.atk.setW(lod.n, lod.atk.getW(lod.n) - q * (set.biped ? 1.75 + 0.28 * Math.sin(ph * 0.7) : 0.2 + 0.3 * Math.sin(ph * 0.7))); } // t293: it pulls itself along with its arms
          if (lod.cripple) lod.cripple.setX(lod.n, (e.lame ? 1 : 0) + (e.gone >> 1) * 2);
          far = lod === set ? null : set.far!;
        if (e.gone & LEGS || e.lame) { this.crawl(D, e, k, ph, !!set.biped, set.top ?? 1); D.updateMatrix(); } // t293
          this.seen.set(e, { x, y: gh + 0.5, z, c: enemyCol(e) });
        }
        D.updateMatrix(); if (id === 'warden' && (e.shield > 0 || this.shells3d)) { if (!this.shells3d) { this.shells3d = new Shells3d(this.scene); this.shells3d.begin(); } this.shells3d.put(e, D.matrix, D.scale.x, gh); } // t255
        const tn = elemTint(e); this.tmpC.setHex(tn ?? 0xffffff); if (hf > 0) this.tmpC.lerp(HIT_C, hf * ENEMY_FEEL.flinchTint);
        if (e.data.family === 'bug' && !set.skin && !e.gone && !e.lame && isM2mBug(id)) {
          const atkNow = !!tk || (this.eAnim.get(e)?.lunge ?? 0) > 0;
          if (this.m2mBugs!.updateBug(e, D.position, D.quaternion, D.scale, this.tmpC.getHex(), atkNow, cam, dt, g.paused)) {
            const B = BODY[id]; if (B) this.limb3.put(e, D.matrix, B, 1);
            eg[id] = set.glb; continue;
          }
        }
        if (id === 'apiarist' && !set.skin && !e.gone && !e.lame && isM2mRest('apiarist')) {
          const spec = REST_RIG_SPECS.apiarist, atkNow = !!tk || (this.eAnim.get(e)?.lunge ?? 0) > 0;
          if (this.m2mRest!.updateRest(e, 'apiarist', spec.glbKey, spec.style, D.position, D.quaternion, D.scale, this.tmpC.getHex(), atkNow, false, cam, dt, g.paused)) {
            const B = BODY[id]; if (B) this.limb3.put(e, D.matrix, B, 1);
            eg[id] = set.glb; continue;
          }
        }
        const dst = far ?? set; for (const im of dst.parts) { im.setMatrixAt(dst.n, D.matrix); im.setColorAt(dst.n, this.tmpC); }
        if (e.data.family === 'bug') { const B = set.skin ? MAN_BODY : BODY[id]; if (B) this.limb3.put(e, D.matrix, B, set.skin ? (set.top ?? 2) / 2 : 1); const w = set.skel ? this.walkPh.get(e) : undefined; this.markLimb(e, set.limbs, D.matrix, set.walk ? this.limbPh : 0, w?.D, w?.g, hill); }
        if (set.eyes) { const p = tk?.pose, B = set.box; if (p && B) { const c = Math.cos(p.front), s = Math.sin(p.front), y = 0.5 * B.h; D.matrix.multiply(ATKM.set(c, -s, 0, s * y + p.lean * B.x, s, c, 0, y - c * y, 0, 0, 1, 0, 0, 0, 0, 1)); } set.eyes.setMatrixAt(set.n + (set.far?.n ?? 0), D.matrix); } // t257: the eyes go with the head
        dst.n++; eg[id] = set.glb; continue;
      }
      if (e.data.family === 'bloon') {
        const mesh = this.bloonMeshes.get(id) ?? this.bloonMesh;
        const slot = (mesh.userData._n as number) || 0;
        if (slot >= mesh.instanceMatrix.count) continue;
        const k = (enemyR(e) / 0.62) * 0.95, bob = Math.sin(performance.now() / 300 + e.uid) * 0.12;
        hf = this.bloonHit(e, dt);
        D.position.set(x, y + bob, z); D.rotation.order = 'XYZ'; D.rotation.set(0, 0, 0); D.scale.set(k * (1 + 0.1 * hf), k * (1 - 0.14 * hf), k * (1 + 0.1 * hf)); D.updateMatrix();
        // Keep instance color near-white so the painted v3 sprite albedo reads true; slight tint for variety
        mesh.setMatrixAt(slot, D.matrix); this.tmpC.setHex(elemTint(e) ?? 0xffffff); if (hf > 0) this.tmpC.lerp(HIT_C, hf * 0.4); mesh.setColorAt(slot, this.tmpC);
        mesh.userData._n = slot + 1; nb++;
        this.seen.set(e, { x, y, z, c: enemyCol(e) });
      } else {
        if (ng >= 300) continue;
        const k = Math.max(0.6, e.data.radius * SZ * 1.6) * (e.ov.brute ? SURV.bruteScale : 1);
        hf = this.enemyPose(D, e, x, gh, z, k, null, dt); if (tk) this.atk.fx(e, x, gh, z, e.ang, k, k, cam, e === me); D.updateMatrix();
        this.bugMesh.setMatrixAt(ng, D.matrix); { const tn = elemTint(e); this.tmpC.setHex(enemyCol(e)); if (tn != null) this.tmpC.lerp(TINT_C.setHex(tn), 0.6); if (hf > 0) this.tmpC.lerp(HIT_C, hf * ENEMY_FEEL.flinchTint); } this.bugMesh.setColorAt(ng++, this.tmpC);
        this.seen.set(e, { x, y: gh + 0.5, z, c: enemyCol(e) });
      }
    }
    if (this.vines3d || this.vWalls.length || this.vBombs.length || g.vines.busy) (this.vines3d ??= new Vines3d(this.scene)).sync(this.vWalls, this.vBombs, g.vines.shown(), S, g.time, (x, y) => standH(g.map, x, y));
    if (this.falls?.list.length || this.falls3d?.n) { // t267
      this.falls.step(g.paused ? 0 : dt * g.speed, (f) => { const p = fallPose(f, S), y = standH(g.map, p.x, p.y), X = p.x * S, Z = p.y * S; if (g.isWaterAt(p.x, p.y)) this.impacts.puff(new THREE.Vector3(X, y + 0.2, Z), 0xdff3ff, 0.9, 0.9, 1.6); else { this.atk.fxs.step(X, y, Z, 2); this.vfx.mark('splash', X, y, Z, 0.6, 1.5, 9, 0.75, 0x4a5a9c); } this.burst(X, y + 0.3, Z, ICHOR.gargoyle, 8); g.noise('squash', p.x, p.y, { rate: 1.25 }); });
      this.falls3d?.sync(this.falls.list, g.paused ? 0 : dt, (x, y, z, burn) => { if (burn) this.riftFx.puff(x, y, z, 0x2a2622, 0.7, 0.9, 0.8); else this.burst(x, y, z, ICHOR.gargoyle, 1, 0.7); });
    }
    if (this.downs.list.length || this.downs3d?.n) { // t282
      this.downs.step(g.paused ? 0 : dt * g.speed * (g.slowT > 0 ? DEATH_TUNE.bossSlow.k : 1), (f, b) => { const s = this.downs3d?.spot(f, b); if (!s) return; const X = s.x / S, Y = s.z / S, big = f.id === 'boss_leviathan'; if (b.k === 'thud') g.shake(Math.max(0, b.r * (big ? 16 : 9) * (1 - Math.hypot(s.x - this.camera.position.x, s.z - this.camera.position.z) / (big ? 90 : 45)))); s.gh = standH(g.map, X, Y); beat3d(this.vfx, b, s, g.isWaterAt(X, Y), (x, y, z, c, n, sp) => this.burst(x, y, z, c, n, sp)); g.noise(BEAT_VOICE[b.k], X, Y, { k: Math.min(1, 0.45 + 0.6 * b.r), rate: big ? 0.8 : 1 }); });
      this.downs3d?.sync(this.downs.list, g.paused ? 0 : dt, this.vfx, this.vm.quality === 'low');
    }
    if (this.bugs3d) { // t292
      this.bugs3d.prepare(this.touch ? 1 : 2);
      if (this.bugsDown.list.length || this.bugs3d.n) {
        this.bugsDown.step(g.paused ? 0 : dt * g.speed, (f, b) => { const s = this.bugs3d!.spot(f, b); if (!s) return; const X = s.x / S, Y = s.z / S; bugBeat3d(this.vfx, f.id, b, s, g.isWaterAt(X, Y), (x, y, z, c, n, sp) => this.burst(x, y, z, c, n, sp)); if (b.k === 'thud') g.noise('squash', X, Y, { k: 0.35, rate: 1.35 - 0.3 * b.r }); else if (b.r > 0.8) g.noise(b.k === 'goo' ? 'd_burst' : 'd_crack', X, Y, { k: 0.4, rate: 1.6 }); });
        this.bugs3d.sync(this.bugsDown.list);
      }
    }
    this.vWalls.length = this.vBombs.length = 0; this.shells3d?.end(g.paused ? 0 : dt);
    if (this.mender3d || g.menders.pulses.length || eg.mender) (this.mender3d ??= new Mender3d(this.scene)).sync(g, S, this.camera, (x, y) => standH(g.map, x, y), me); // t265
    if (this.nestList.length || this.nests3d?.busy) (this.nests3d ??= new Nests3d(this.scene)).sync(this.nestList, S, (x, y) => standH(g.map, x, y), g.time, g.paused ? 0 : dt, this.riftFx); this.nestList.length = 0; // t251
    if (this.dig3 || g.diggers.heaps.length || eg.changa) (this.dig3 ??= new Dig3d(this.scene, this.touch || this.vm.quality === 'low')).sync(g, S, this.camera, (x, y) => standH(g.map, x, y), this.vfx, g.paused ? 0 : dt); // t300
    if (this.worldReady && g.map.terrain && this.gfx.on.steps) (this.steps3 ??= new StepDust(g, S, this.touch || this.vm.quality === 'low' ? 22 : 45, () => (PUD.on ? PUD.rain.value * 0.7 : 0), g.map.terrain.water)).update(g.paused ? 0 : dt, { x: this.camera.position.x, z: this.camera.position.z }, this.vfx, me, (o) => this.flyAt(o as Enemy | Unit)); // t277
    this.syncShade(me); this.charmRings(g); if (this.worldReady && g.map.terrain) (this.prints3 ??= new Tracks3d(g, this.scene, this.sunDir, this.touch || this.vm.quality === 'low' ? 28 : 45)).update(1 - 0.6 * g.dayMix.n); // treads, footprints, claw marks
    if (this.worldReady && g.map.terrain) { const c = this.camera.position, lean = this.touch || this.vm.quality === 'low'; g.brass.look(c.x / S, c.z / S, (lean ? 14 : 24) / S, me instanceof Unit && this.handGun(me) ? me : null); (this.casings ??= new Casings3d(g, this.scene, this.sunDir, lean)).update(this.camera, 1 - 0.55 * g.dayMix.n); } // t272
    if (this.worldReady && g.map.terrain) (this.birds ??= new Gulls3d(g, this.scene, this.sunDir, this.touch || this.vm.quality === 'low')).update(this.camera, 1 - 0.8 * g.dayMix.n); // t276
    this.syncWeakspots(dt, live);
    // popped / killed since last frame -> burst of bits
    for (const [e, p] of this.seen) if (!live.has(e)) { this.seen.delete(e); if (!this.dyingUids.has(e.uid)) this.burst(p.x, p.y, p.z, p.c, e.data.boss ? 30 : 8); } // t107: kills already broke apart
    for (const [e, m] of this.bossModels) if (!live.has(e)) {
      this.scene.remove(m); if (m.userData.wingU?.length) dropWings(m);
      this.bossModels.delete(e);
      if (m.name === TROOPER) (m.userData.trooper as Trooper).eye.dispose(); // the rest is shared
    }
    for (const e of this.eAnim.keys()) if (!live.has(e)) this.eAnim.delete(e);
    for (const m of this.bloonMeshes.values()) { m.count = (m.userData._n as number) || 0; m.userData._n = 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.bloonMesh.count = (this.bloonMesh.userData._n as number) || 0; this.bloonMesh.userData._n = 0;
    this.bloonMesh.instanceMatrix.needsUpdate = true; if (this.bloonMesh.instanceColor) this.bloonMesh.instanceColor.needsUpdate = true;
    this.bugMesh.count = ng;
    for (const set of this.enemySets.values()) { for (const im of set.parts) { im.count = set.n; im.visible = set.n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } const all = set.n + (set.far?.n ?? 0); if (set.eyes) { set.eyes.count = all; set.eyes.visible = all > 0; set.eyes.instanceMatrix.needsUpdate = true; } if (set.walk) set.walk.needsUpdate = true; if (set.n && set.atk) set.atk.needsUpdate = true; if (set.far?.n && set.far.atk) set.far.atk.needsUpdate = true; for (const q of [set, set.far]) if (q?.step) { q.step.needsUpdate = true; if (q.gait) q.gait.needsUpdate = true; } if (set.cripple) set.cripple.needsUpdate = true; set.n = 0; const f = set.far; if (f) { for (const im of f.parts) { im.count = f.n; im.visible = f.n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } if (f.walk) f.walk.needsUpdate = true; if (f.cripple) f.cripple.needsUpdate = true; f.n = 0; } }
    if (!g.paused) creatureTime.value = (creatureTime.value + dt) % 600; // hornet wings
    this.vm.enemyGlb = eg;
    this.bugMesh.instanceMatrix.needsUpdate = true;
    if (this.bugMesh.instanceColor) this.bugMesh.instanceColor.needsUpdate = true;
    this.armas.sweep(g, g.paused ? 0 : dt); this.chupas.sweep(g, g.paused ? 0 : dt); // t269, t289
    if (this.drakes3d || g.drakes.flames.length) (this.drakes3d ??= new Dragons3d(this.scene, () => this.vfx, S, (a, b) => standH(g.map, a, b), this.fewFx)).sweep(g, live, g.paused ? 0 : dt, this.camera.position, (e) => g.deaths.some((d) => d.uid === e.uid && !d.layer)); // t272
    this.wormKings.sweep(live, g.time, g.paused ? 0 : dt, (e) => g.deaths.some((d) => d.uid === e.uid && !d.layer)); this.wormSwarm.update(dt, g, S, liveWorms, elemTint);
    // towers
    const tl = new Set<Tower>(), TF = (this.towersFar ??= new TowerFar(this.scene, this.vm.quality === 'high' ? TOWER_FAR.high : TOWER_FAR.other)); TF.begin(this.camera);
    for (const t of g.towers) {
      if (!t.alive) continue; tl.add(t); const m = this.towerModel(t); if (t.data.id === 'stone_wall') this.wreck3?.wall(t, m.root);
      m.root.visible = t === me ? !this.hideMe : !m.root.userData.far && !this.inWay(t); m.root.position.set(t.x * S, standH(g.map, t.x, t.y), t.y * S);
      if (t.data.id !== 'langstrom_beebox' && (t.data.lookId ?? t.data.id) !== 'unsc_depot') { // t216: a shot rocks it back a little
        const a = t === me ? this.ctl.aim : t.aim, k = Math.min(1, Math.max(0, t.recoil)) ** 2, hp = (m.head.userData.at ??= m.head.position.clone()) as THREE.Vector3, d = k * (m.veh === 'tank' ? 0.16 : m.veh ? 0 : 0.07);
        const rig = m.model?.userData.rig as BulwarkRig | undefined;
        if (rig && m.veh === 'destroyer') { driveTidebreaker(m.head, rig, !!m.model!.userData.radar, { aim: a, recoil: t.recoil }, g.paused ? 0 : dt, g.time + t.uid); if (m.model!.userData.rocket) deckNuke(m.model!.userData.rocket, t.abilityCd); }
        else if (rig) driveBulwark(m.head, rig, { x: t.x, y: t.y, aim: a, recoil: t.recoil, engaged: t.engaged, moving: !!t.moveTo }, g.paused ? 0 : dt, g.time + t.uid);
        else m.head.rotation.set(0, -a, k * (m.veh ? 0.02 : 0.05)); m.head.position.set(hp.x - Math.cos(a) * d, hp.y, hp.z - Math.sin(a) * d);
      } else m.head.rotation.y = 0;
      if (!m.veh) m.root.scale.setScalar((m.base ?? 1) * (t.t.visual.scale ?? 1));
      const sg = m.veh ? undefined : m.root.userData.solid as string | undefined; if (sg) TF.put(sg, m, this.camera.position, m.root.visible, t === me); // t285
      m.fx?.update(g.paused ? 0 : dt); // t169: tier accents freeze while paused
    }
    TF.end();
    for (const [t, m] of this.towerModels) if (!tl.has(t)) { this.scene.remove(m.root); this.towerModels.delete(t); }
    this.towerShadows(dt);
    this.syncPads(dt);
    // troops (instanced), coloured by faction / co-op owner. t77: Vanguard troops use their own per-tier Blender GLB set.
    let nu = 0; const ug: Record<string, string[]> = {}; this.melee.begin(); if (!this.m2m) this.m2m = new M2mTroopManager(this.scene); this.m2m.beginFrame();
    for (const u of g.units) {
      if (!u.alive || u.garrison || (u === me && !this.spec) || nu >= 300 || (!this.ovr && u.dropT > 0)) continue; // t219: still inside its drop pod
      if (!this.isBug && !this.isTower && !this.spec && (u.x - me.x) ** 2 + (u.y - me.y) ** 2 < (1.3 / S) ** 2) continue; // don't block the camera (t108: metres, was 26 px = 3.25 m on the 0.125 m/px maps)
      const uid = u.squad.data.id, [look, lookT] = unitLook(u.squad.data, g.unitTier(uid)), glb = unitGlb(look, lookT);
      if (uid === 'knight' || (uid === 'line_watch' && lookT === 1) || (uid === 'paladin' && (this.ovr || (lookT === 0 && !solidGlb('paladin_0'))))) { if (this.melee.body(u, dt, this.unitYaw(u, dt), me.x, me.y)) continue; } // t214
      else if (u.sword) this.melee.sword(u, dt, this.unitYaw(u, dt));
      if (u.squad.data.vehicle) { this.vehicleUnit(u, dt); const vg = this.unitVeh.get(u)?.glb; if (vg) (ug[uid] ??= []).includes(vg) || ug[uid].push(vg); continue; }
      const wy = standH(g.map, u.x, u.y), yaw = this.unitYaw(u, dt);
      D.position.set(u.x * S, wy, u.y * S); D.rotation.set(0, -yaw, 0); D.scale.setScalar(1); D.updateMatrix();
      if (glb) {
        if (humanTroopStyle(look)) {
          let w = this.unitPh.get(u); if (!w) { w = { x: u.x, y: u.y, ph: (u.uid * 1.7) % 6.283, g: 0, v: 0, T: 0, back: false }; this.unitPh.set(u, w); }
          const d = Math.min(1, Math.hypot(u.x - w.x, u.y - w.y) * S), v = d / Math.max(1e-3, dt);
          if (!this.g.paused) w.v += (v - w.v) * Math.min(1, dt * 6);
          const attacking = u.attackAnim > 0 || !!u.beamTo || u.rocketAnim > 0 || u.bowT > 0 || (this.g.time - u.aimedT < 0.35);
          if (this.m2m.updateUnit(u, look, glb, u.x * S, wy, u.y * S, yaw, w.v, attacking, this.camera.position, dt, this.g.paused)) {
            w.x = u.x; w.y = u.y;
            (ug[uid] ??= []).includes(glb) || ug[uid].push(glb);
            continue;
          }
        }
        const set = this.troopSet(look, glb);
        if (set && this.putTroop(set, D.matrix, u.x, u.y, u, dt)) { (ug[uid] ??= []).includes(glb) || ug[uid].push(glb); continue; }
      }
      this.unitMesh.setMatrixAt(nu, D.matrix);
      const col = g.net !== 'solo' && g.mode === 'coop' ? PCOLORS[u.squad.owner] ?? '#fff' : factionInfo(u.squad.data.faction).color;
      this.unitMesh.setColorAt(nu++, this.tmpC.set(col));
    }
    for (const e of this.doubles) { // t270: the same model, class and weapon as the player it hunts
      const u = g.mirrors.double(e); if (!u || (!g.mirrors.still(e) && !g.reduceFlash && Math.floor(g.time * 11 + e.uid) % 3 === 0)) continue;
      const uid = u.data.id, [look, lookT] = unitLook(u.data, g.unitTier(uid)), glb = unitGlb(look, lookT);
      if (uid === 'knight' || uid === 'paladin') { if (this.melee.body(u, dt, e.ang, me.x, me.y)) continue; } else if (u.sword) this.melee.sword(u, dt, e.ang);
      D.position.set(e.x * S, standH(g.map, e.x, e.y), e.y * S); D.rotation.set(0, -e.ang, 0); D.scale.setScalar(1); D.updateMatrix();
      if (glb && isM2mRest('mirror') && this.m2mRest!.updateRest(e, 'mirror', glb, mirrorStyleFor(look), D.position, D.quaternion, D.scale, 0xd8e2f5, false, g.mirrors.still(e), this.camera.position, dt, g.paused)) continue;
      const set = glb ? this.troopSet(look, glb) : null;
      if (set && this.putTroop(set, D.matrix, e.x, e.y, null, dt)) continue; this.unitMesh.setMatrixAt(nu, D.matrix); this.unitMesh.setColorAt(nu++, this.tmpC.set(factionInfo(u.data.faction).color));
    }
    this.doubles.length = 0;
    if (this.ov2?.downed) for (const p of this.ov2.downed()) { // t197: fallen squadmates lie where they fell
      if (p.cls === 'knight' || p.cls === 'paladin') { this.melee.down(p.pid, p.bodyX, p.bodyY, dt, p.cls); continue; }
      const cid = ovUnit(p.cls).vehicle ? 'marine' : p.cls, [cls, ct] = unitLook(unitById(cid), g.unitTier(cid)), glb = unitGlb(cls, ct), set = glb ? this.troopSet(cls, glb) : null; if (!set) continue;
      D.position.set(p.bodyX * S, standH(g.map, p.bodyX, p.bodyY) + 0.22, p.bodyY * S); D.rotation.order = 'YXZ'; D.rotation.set(0, p.pid * 1.9 + 0.6, Math.PI / 2); D.scale.setScalar(1); D.updateMatrix(); D.rotation.order = 'XYZ';
      this.putTroop(set, D.matrix, p.bodyX, p.bodyY, null, dt);
    }
    this.melee.end(); this.m2m.endFrame(dt, this.g.paused); this.m2mBosses?.endFrame(dt, this.g.paused); this.m2mBugs?.endFrame(dt, this.g.paused, (id) => !!this.bugs3d?.ready(id)); this.m2mRest?.setMetresPerPixel(S); this.m2mRest?.endFrame(dt, this.g.paused, (x, z) => standH(g.map, x / S, z / S));
    for (const [u, v] of this.unitVeh) if (!u.alive || u.garrison || (u === me && !this.spec)) { if (!u.alive) { this.scene.remove(v.g); this.unitVeh.delete(u); } else v.g.visible = false; }
    this.unitMesh.count = nu; this.unitMesh.instanceMatrix.needsUpdate = true; if (this.unitMesh.instanceColor) this.unitMesh.instanceColor.needsUpdate = true;
    for (const s0 of this.troopSets.values()) for (const set of [s0, s0.far]) if (set) { for (const im of set.parts) { im.count = set.n; im.visible = set.n > 0; im.instanceMatrix.needsUpdate = true; } set.walk.needsUpdate = true; set.gait.needsUpdate = true; set.step.needsUpdate = true; set.n = 0; }
    if (this.unitPh.size > 400) for (const u of this.unitPh.keys()) if (!u.alive) this.unitPh.delete(u);
    this.vm.unitGlb = ug;
    // projectiles (t67: visible in FP, colored/scaled to match shooter kind)
    this.syncShots(dt);
    { // reel (a) Effects: burning enemies carry animated flames and smoke
      const V = this.vfx, c = this.camera.position;
      V.reduceFlash = !!g.reduceFlash;
      if (!g.paused) for (const e of g.enemies) {
        if (!e.alive || !(e.el.burn > 0)) continue;
        const x = e.x * S, z = e.y * S; if ((x - c.x) ** 2 + (z - c.z) ** 2 > 70 * 70) continue;
        V.burning(e.uid, x, this.ey(e) - 0.2, z, Math.max(0.5, Math.min(2.2, e.data.radius * S * 1.6)));
      }
      this.atk.fxs.update(g.paused ? 0 : dt); V.pass = this.fxPass; V.mirror = !!this.seaMirror?.stats.on; V.sky(this.sun, this.sunDir, (this.hemi3 ??= this.scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight | undefined), this.scene.fog as THREE.Fog | null, this.scene.environment ? this.scene.environmentIntensity : 0.25); V.update(g.paused ? 0 : dt, this.camera);
    }
    let na = 0;
    for (const p of g.projectiles) { const k = p.o.kind; if (!p.alive || k !== 'acid_spray' || na >= 200) continue;
      const at = this.shotFx.at(p); if (!at) continue; D.position.set(at.x, at.y, at.z);
      D.rotation.set(0, -Math.atan2(p.vy, p.vx), Math.PI / 2); D.scale.set(0.16, 0.9, 0.16);
      D.updateMatrix(); this.acidMesh.setMatrixAt(na++, D.matrix); }
    this.acidMesh.count = na; this.acidMesh.instanceMatrix.needsUpdate = true;
    (this.fumes ??= new SmokeFx(this.vfx, this.vm.quality === 'high' ? 22 : 11)).update(g, S, this.camera, g.paused ? 0 : dt, (x, y) => standH(g.map, x, y), (this.isBug ? 0.3 : 1) * 0.6); // (t286: a haze; its thick heart is next)
    if (!this.veil3d && !g.veils.list.length && smokeSoon(g)) veilSheet(160); else if (this.veil3d || g.veils.list.length) (this.veil3d ??= new Veil3d(this.scene, this.vm.quality === 'high')).update(g, S, this.camera, (x, y) => standH(g.map, x, y), this.isBug ? 0.35 : 1, g.light === 'night' ? 0.42 : 1);
    let nq = 0;
    for (const pl of g.acidPools) { if (nq >= 48) break; const k = Math.min(1, (pl.dur - pl.t) / 0.6); D.position.set(pl.x * S, standH(g.map, pl.x, pl.y) + 0.06, pl.y * S); D.rotation.set(0, 0, 0); D.scale.set(pl.r * S * k, 1, pl.r * S * k); D.updateMatrix(); this.poolMesh.setColorAt(nq, POOL_C[pl.look ?? 'acid']); this.poolMesh.setMatrixAt(nq++, D.matrix); }
    if (this.poolMesh.instanceColor) this.poolMesh.instanceColor.needsUpdate = true; this.poolMesh.count = nq; this.poolMesh.instanceMatrix.needsUpdate = true;
    let nbBee = 0, nwBee = 0;
    for (const p of g.projectiles) {
      if (!p.alive || p.o.kind !== 'bee' || nbBee >= 200) continue;
      const at = this.shotFx.at(p); if (!at) continue; const y = at.y;
      const ang = Math.atan2(p.vy, p.vx), sc = (p.o.scale ?? 1) * 1.15 * Math.min(1, Math.max(0.02, (this.camera.position.distanceTo(D.position.set(at.x, y, at.z)) - 0.6) / 1.6)); // one that passes right by the camera doesn't fill the screen
      D.position.set(at.x, y, at.z);
      D.rotation.set(0, -ang, Math.sin(p.spin * 1.2) * 0.14);
      D.scale.setScalar(sc); D.updateMatrix();
      this.beeBodyMesh.setMatrixAt(nbBee, D.matrix);
      this.beeStripeMesh.setMatrixAt(nbBee++, D.matrix); if (this.beeTwin) continue;
      // Left & right rapidly fluttering wings
      const flap = Math.sin(p.spin * 5.2) * 0.65;
      for (const side of [-1, 1]) {
        if (nwBee >= 400) break;
        const wx = at.x - Math.sin(ang) * side * 0.16 * sc;
        const wz = at.z + Math.cos(ang) * side * 0.16 * sc;
        D.position.set(wx, y + 0.18 * sc, wz);
        D.rotation.set(side * (0.45 + flap), -ang, 0);
        D.scale.setScalar(sc); D.updateMatrix();
        this.beeWingMesh.setMatrixAt(nwBee++, D.matrix);
      }
    }
    this.beeBodyMesh.count = nbBee; this.beeBodyMesh.instanceMatrix.needsUpdate = true;
    this.beeStripeMesh.count = this.beeTwin ? 0 : nbBee; this.beeStripeMesh.instanceMatrix.needsUpdate = true;
    this.beeWingMesh.count = nwBee; this.beeWingMesh.instanceMatrix.needsUpdate = true;
    this.syncStations(dt); this.syncGates(dt); this.esplanade?.update(dt);
    this.tickCycle(dt);
    if (this.night) {
      this.night.update(dt);
    }
    { const f = g.overrun?.fog; if (f && (this.fog3 || f.any)) (this.fog3 ??= new Fog3d(this.scene, this.sun, this.scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight | undefined ?? null)).update(f, g, this.camera, S, (x, y) => standH(g.map, x, y), f.thin, me, (e) => (this.undead && e.data.id === 'hunter' ? 1.55 : null)); } // t291
    if (this.lamps) { this.syncLamps(dt);
      const ov = this.g.overrun as unknown as { stations?: { id: string; x: number; y: number }[]; layout?: { spawns: Record<string, [number, number][]> } | null } | null;
      if (this.g.overrun?.hiveRounds && (this.isCabras ? this.worldReady : this.fort && this.vm.walls)) this.night?.syncStations(ov?.stations ?? [], Object.values(ov?.layout?.spawns ?? {}).flat());
    }
    { const fdt = dt * this.cfeel.timeScale; this.sparks.update(fdt);
      this.smoke.update(fdt, this.isBug ? null : this.flash.getWorldPosition(this.v3s), (this.firing || this.padFire) && !this.g.paused, this.touch && this.vm.quality === 'high' ? 'medium' : this.vm.quality); }
    this.hurtHud(dt);
    // particles
    let nbits = 0;
    for (const b of this.bits) {
      if (b.life <= 0) continue; b.life -= dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y = Math.max(b.floor, b.y + b.vy * dt); b.z += b.vz * dt;
      D.position.set(b.x, b.y, b.z); D.rotation.set(b.life * 9, b.life * 7, 0); D.scale.setScalar(Math.max(0.1, b.life * 2) * (b.sz ?? 1) * Math.min(1, Math.max(0.12, (this.camera.position.distanceTo(D.position) - 0.5) / 2.2))); D.updateMatrix(); // t212: a chip flying past your eyes no longer fills the screen
      this.bitMesh.setMatrixAt(nbits, D.matrix); this.bitMesh.setColorAt(nbits++, b.c);
    }
    if (this.bits.length > 400) this.bits = this.bits.filter((b) => b.life > 0);
    this.wreck3?.update(this.g.paused ? 0 : dt); if (this.holes3 && this.holesV !== this.g.craters.ver + this.g.tunnels.ver) { this.holesV = this.g.craters.ver + this.g.tunnels.ver; this.grass?.redo(); } this.holes3?.update(); this.bores3?.update(); this.phys?.step(dt); this.deathParts.update(dt);
    this.bitMesh.count = nbits; this.bitMesh.instanceMatrix.needsUpdate = true; if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
    // range ring
    const r = this.rangePx() * S; this.ring.visible = r < 15 && !this.spec; // t55/t171: a wide ring floats over lower ground and reads as a cyan line across the horizon -> only short ranges
    this.ring.position.set(me.x * S, standH(g.map, me.x, me.y) + 0.06, me.y * S); this.ring.scale.set(r, 1, r);
  }
  /** t216: flashlights at night: yours on your gun, and the ones of the other players and AI squadmates. */
  private glow: NightGlow | null = null; private faroY = NaN; private faroBeam: THREE.Object3D | null = null;
  /** t271: the real tower is taller than its stand-in: the light belongs in its lantern. */
  private setFaro(y = this.faroY) { this.faroY = y; if (Number.isNaN(y)) return; this.night?.setLantern(y); if (this.faroBeam) this.faroBeam.position.y = y; }
  private lamps: Lamps | null = null; private cycle3d: DayCycle3D | null = null; private baseLamps: BaseLamps | null = null; private lampShown = false;
  /** GMMG-48: follow the match clock through the day. */
  private tickCycle(dt: number) {
    if (this.isWar) return;
    if (!this.cycle3d) {
      const g = this.g, startedNight = !!this.night;
      this.cycle3d = new DayCycle3D({ scene: this.scene, renderer: this.renderer, sun: this.sun, sky: this.sky, sunDir: this.sunDir, ocean: this.ocean, spray: this.spray, clouds: this.clouds,
        env: () => this.envRT, night: this.night, startedNight, low: this.touch || this.vm.quality === 'low', clearNight: !(g.map.id === 'morro' && !!g.overrun?.hiveRounds), hemiBoost: !this.gfx.on.env && this.vm.quality !== 'low' ? 1.4 : 1 });
    }
    const m = this.g.dayMix; this.cycle3d.update(dt, m); this.glow?.update(this.g.paused ? 0 : dt, visualNightness(m.u)); this.baseLamps?.update(visualNightness(m.u));
    const dark = m.n > 0.45;
    if (dark !== this.lampShown) { this.lampShown = dark; for (const id of ['ps-lamp', 'ps-tlamp']) { const el = this.root.querySelector<HTMLElement>('#' + id); if (el) el.hidden = !dark; } }
    const chip = this.root.querySelector<HTMLElement>('#ps-clock'); if (chip) { const txt = `${PHASE_ICON[m.phase]} ${PHASE_NAME[m.phase]}`; if (chip.textContent !== txt) chip.textContent = txt; }
  } private static readonly noLamps: MateLamp[] = [];
  private syncLamps(dt: number) {
    if (!this.lamps) return; const me = this.obj, L: MateLamp[] = [];
    for (const u of this.g.units) {
      if (!u.alive || u.garrison || u.possessedBy < 0 || (u === me && !this.spec) || (u.manual ? u.manual.lamp === false : u.lampOff)) continue;
      const veh = !!u.data.vehicle, a = veh ? this.unitVeh.get(u)?.ang ?? 0 : this.yaws.get(u)?.a ?? u.manual?.aim ?? 0, f = veh ? 2 : 0.72, x = u.x * S, z = u.y * S;
      if (u.data.tiers[0].launcher) { const p = this.akEnd(u); L.push({ id: u.uid, x: p.x, y: p.y, z: p.z, yaw: a, big: false }); continue; }
      L.push({ id: u.uid, x: x + Math.cos(a) * f, y: (u.data.flies ? this.airOf(u) : standH(this.g.map, u.x, u.y)) + (veh ? 1 : 1.36), z: z + Math.sin(a) * f, yaw: a, big: veh });
    }
    const d = this.ray.ray.direction, ground = d.y < -0.03 ? 1.7 / -d.y : 99;
    this.lamps.update(this.g.paused ? 0 : dt, this.spec || !me.alive || this.isBug || (!this.isWar && this.g.dayMix.n < 0.45) ? 0 : this.isTower ? LAMP.tower : 1, Math.min(this.wall?.dist ?? 99, ground), L.length && !(this.g.overrun?.fog?.any && this.g.dayMix.n < 0.45) ? L : Possess.noLamps); // (t291: by day their beams would only blind you in the fog)
  }
  private lampToggle() {
    if (!this.lamps || this.isBug || this.spec) return; const on = this.lamps.toggle(); this.g.sfx('select');
    this.root.querySelector('#ps-lamp')?.classList.toggle('off', !on); this.root.querySelector('#ps-tlamp')?.classList.toggle('on', on);
  }
  /** t197: which way a soldier faces: their aim when somebody (or an AI squadmate) steers them, else the way they walk, smoothed. */
  private yaws = new WeakMap<Unit, { a: number; x: number; y: number }>();
  /** t201: one soldier into its instanced set (near or far mesh), legs stepping by the distance it covered. u = null: lying still. */
  private putTroop(set: TroopSet, M: THREE.Matrix4, x: number, y: number, u: Unit | null, dt: number): boolean {
    const t = set.far && (x * S - this.camera.position.x) ** 2 + (y * S - this.camera.position.z) ** 2 > CREATURE_FAR ** 2 ? set.far : set; if (t.n >= set.cap) return false;
    let ph = 0, g = 0, turn = 0, len = 0;
    if (u) {
      let w = this.unitPh.get(u); if (!w) { w = { x, y, ph: (u.uid * 1.7) % 6.283, g: 0, v: 0, T: 0, back: false }; this.unitPh.set(u, w); }
      const dx = x - w.x, dy = y - w.y, d = Math.min(1, Math.hypot(dx, dy) * S), v = d / Math.max(1e-3, dt); w.x = x; w.y = y;
      if (!this.g.paused) {
        w.v += (v - w.v) * Math.min(1, dt * 6); w.g += ((w.v > 0.25 ? 1 : 0) - w.g) * Math.min(1, dt * 7); let dir = 1;
        if (t.skel) { // t207: the hips face where the soldier goes, the rifle where it aims; walking backwards runs the steps in reverse
          len = stepLen(w.v);
          if (v > 0.25) { let a = Math.atan2(dy, dx) - Math.atan2(M.elements[2], M.elements[0]); a = Math.atan2(Math.sin(a), Math.cos(a)); w.back = Math.abs(a) > (w.back ? 1.4 : 1.8); if (w.back) a -= Math.sign(a) * Math.PI; w.T += (a - w.T) * Math.min(1, dt * 9); }
          turn = w.T; if (w.back) dir = -1;
        }
        w.ph += dir * (d / (len || strideM(1, true))) * Math.PI * 2; w.len = len;
      } else { turn = w.T; len = w.len ?? 0; }
      ph = w.ph; g = w.g;
    }
    for (const im of t.parts) im.setMatrixAt(t.n, M); t.walk.setX(t.n, ph); t.gait.setX(t.n, g); { const q = u && t.skel ? ownSlope(this.foot.of(u, x * S, y * S, 0.4, this.camera.position, dt), M) : null; t.step.setXYZW(t.n, turn, len, q ? q[0] : 0, q ? 1 + q[1] : 1); } t.n++; return true;
  }
  private unitYaw(u: Unit, dt: number) {
    let r = this.yaws.get(u); if (!r) { r = { a: u.manual?.aim ?? (u.facing > 0 ? 0 : Math.PI), x: u.x, y: u.y }; this.yaws.set(u, r); }
    const aim = u.manual?.aim ?? (u.possessedBy >= 0 ? u.netAim : null); let want = aim ?? (this.g.net === 'client' || this.ovr || u.moving ? r.a : u.facing > 0 ? 0 : Math.PI);
    if (aim == null && Math.hypot(u.x - r.x, u.y - r.y) > 2) { want = Math.atan2(u.y - r.y, u.x - r.x); r.a += Math.atan2(Math.sin(want - r.a), Math.cos(want - r.a)) * 0.35; r.x = u.x; r.y = u.y; return r.a; }
    if (aim != null) { r.x = u.x; r.y = u.y; }
    r.a += Math.atan2(Math.sin(want - r.a), Math.cos(want - r.a)) * Math.min(1, dt * 12); return r.a;
  }
  /** t257: how high (m) an aircraft flies here: over the ground and the roofs under it, gently up and down with them. */
  private airY = new Map<Unit, { y: number; at: number }>(); private bank = 0; private dive = 0;
  private get aloft() { const o = this.obj; return o instanceof Unit && !!o.data.flies; }
  private airOf(u: Unit): number {
    const m = this.g.map, now = performance.now(), roof = (x: number, y: number) => standH(m, x, y) + (blockDepth(m, x, y) > 0.35 ? 5 : 0), h = roof(u.x, u.y), want = Math.max(h, roof(u.x + u.vx * 0.6, u.y + u.vy * 0.6)) + FLIGHT.m;
    let a = this.airY.get(u); if (!a) { this.airY.set(u, a = { y: want, at: now }); if (this.airY.size > 40) for (const q of this.airY.keys()) if (!q.alive) this.airY.delete(q); }
    const dt = this.g.paused ? 0 : Math.min(0.1, (now - a.at) / 1000); a.at = now; a.y = Math.max(a.y + (want - a.y) * (1 - Math.exp(-dt * 1.8)), h + 3); return a.y;
  }
  /** t257: the Skyranger Gunship: nose to what it shoots at, else to where it flies; it leans into its way, its rotors turn. */
  private aircraft(u: Unit, dt: number) {
    const tier = Math.max(0, Math.min(2, this.g.unitTier(u.data.id))), key = 'sky' + tier; let v = this.unitVeh.get(u);
    if (!v) { v = { g: new THREE.Group(), ang: u.facing > 0 ? 0 : Math.PI, x: u.x, y: u.y }; v.g.rotation.order = 'YXZ'; this.unitVeh.set(u, v); this.scene.add(v.g); }
    if (v.g.userData.sky !== key) { const g = v.g; g.userData.sky = key; void heli(tier).then((m) => { if (!this.alive || g.userData.sky !== key) return; g.clear(); m.traverse((x) => { x.castShadow = true; }); m.position.y = -1.6; g.add(m); g.userData.model = m; this.vm.vehicles++; }); }
    const q = 1 - Math.exp(-dt * 6), sx = dt > 0 ? (u.x - v.x) / dt * S : 0, sy = dt > 0 ? (u.y - v.y) / dt * S : 0, D = v.g.userData as { vx?: number; vy?: number; model?: THREE.Group }; v.x = u.x; v.y = u.y; D.vx = (D.vx ?? 0) + (Math.max(-40, Math.min(40, sx)) - (D.vx ?? 0)) * q; D.vy = (D.vy ?? 0) + (Math.max(-40, Math.min(40, sy)) - (D.vy ?? 0)) * q;
    const sp = Math.hypot(D.vx, D.vy), want = u.manual?.aim ?? u.netAim ?? (this.g.time - u.aimedT < 1.2 ? u.aimed : sp > 1.5 ? Math.atan2(D.vy, D.vx) : v.ang); v.ang += Math.atan2(Math.sin(want - v.ang), Math.cos(want - v.ang)) * Math.min(1, dt * 4);
    const ca = Math.cos(v.ang), sa = Math.sin(v.ang), ahead = D.vx * ca + D.vy * sa, side = D.vy * ca - D.vx * sa, t = performance.now() / 1000 + u.uid;
    v.g.visible = true; v.g.position.set(u.x * S, this.airOf(u) + Math.sin(t * 1.5) * 0.18, u.y * S); v.g.rotation.set(Math.max(-0.35, Math.min(0.35, side * 0.016)) + Math.sin(t * 1.1) * 0.012, -v.ang, Math.max(-0.3, Math.min(0.3, -ahead * 0.014)));
    const md = D.model?.userData; if (md?.rotor && !this.g.paused) { (md.rotor as THREE.Object3D).rotation.y += dt * 24; (md.tail as THREE.Object3D).rotation.z += dt * 40; }
  }
  /** Vehicle troops at real size. t77: Raider Buggy / Bulwark Scorpion = own per-tier Blender GLB (warthog_*, scorpion_* sprites);
   *  the old Bulwark tank / box jeep only stand in until the GLB has loaded. */
  private vehicleUnit(u: Unit, dt: number) {
    if (u.data.flies) { this.aircraft(u, dt); return; }
    let v = this.unitVeh.get(u);
    const id = u.squad.data.id, want = unitGlb(id, this.g.unitTier(id));
    if (!v) {
      const g = new THREE.Group(); v = { g, ang: u.facing > 0 ? 0 : Math.PI, x: u.x, y: u.y }; this.unitVeh.set(u, v); this.scene.add(g);
    }
    if (want && v.glb !== want) {
      const tpl = this.vehTpl.get(want);
      if (tpl) { v.g.clear(); v.g.add(tpl.clone(true)); v.glb = want; v.head = v.g.getObjectByName('turret') ?? v.g.getObjectByName('head') ?? null; v.g.userData.textured = true; this.vm.vehicles++; }
      else this.requestUnitGlb(want, true);
    }
    if (!v.glb && !v.g.userData.ph) {
      const g = v.g, vv = v; g.userData.ph = true;
      if (id === 'scorpion') void tank(Math.min(2, this.g.unitTier(id))).then((m) => { if (vv.glb || !this.alive) return; m.traverse((x) => { x.castShadow = true; }); g.add(m); this.vm.vehicles++; });
      else {
        const body = (() => { const m = (matOf('metal') as THREE.MeshStandardMaterial).clone(); m.color.setHex(0x6a7a52); return m; })();
        const dark = (() => { const m = (matOf('iron') as THREE.MeshStandardMaterial).clone(); m.color.setHex(0x22261f); return m; })();
        const rust = (() => { const m = (matOf('rust') as THREE.MeshStandardMaterial).clone(); m.color.setHex(0x6a4a30); return m; })();
        g.add(at(new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.9, 2.0), body), 0, 1.0, 0), at(new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.9), body), 1.5, 1.6, 0));
        g.add(at(new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 2.1), rust), 0, 0.55, 0));
        for (const [wx, wz] of [[1.4, 1], [1.4, -1], [-1.4, 1], [-1.4, -1]] as [number, number][]) g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 0.4, 12).rotateX(Math.PI / 2), dark), wx, 0.48, wz));
        g.add(at(new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.0, 1.9), dark), 0.2, 2.0, 0), at(new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 6).rotateZ(Math.PI / 2), dark), -0.6, 2.2, 0));
        // roll cage + spare
        g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 14), dark), -2.0, 1.3, 0));
        g.traverse((x) => { x.castShadow = true; });
      }
    }
    const dx = u.x - v.x, dy = u.y - v.y; if (dx * dx + dy * dy > 0.2) { const na = Math.atan2(dy, dx); v.ang += Math.atan2(Math.sin(na - v.ang), Math.cos(na - v.ang)) * Math.min(1, dt * 5); }
    v.x = u.x; v.y = u.y; v.g.visible = true;
    if (v.head) { // t253: the gun turns on its own, as on the map
      const to = u.manual?.aim ?? u.netAim ?? (this.g.time - u.aimedT < 1.2 ? u.aimed : null) ?? v.ang, off = to - (v.look ??= v.ang); v.look += Math.atan2(Math.sin(off), Math.cos(off)) * Math.min(1, dt * 9); v.head.rotation.y = v.ang - v.look;
    }
    const r = (v.rig ??= newRig()), base = standH(this.g.map, u.x, u.y);
    stepRig(r, suspSpec(id), u.x * S, u.y * S, v.ang, base, dt, this.wheelGround); poseRig(v.g, r, u.x * S, u.y * S, v.ang);
  }
  /** t80: parked Raider Buggies / Bulwark Scorpions (the t77 GLBs, same per-tier model the driven ones use). */
  private syncParked() {
    const g = this.g, live = new Set<number>(); let glbN = 0;
    for (const p of g.parked) {
      live.add(p.id); let v = this.parkedObjs.get(p.id);
      if (!v) { v = { g: new THREE.Group() }; v.g.userData.parked = p.kind; this.parkedObjs.set(p.id, v); this.scene.add(v.g); }
      const want = unitGlb(p.kind, g.unitTier(p.kind));
      if (want && v.glb !== want) { const tpl = this.vehTpl.get(want); if (tpl) { v.g.clear(); const m = tpl.clone(true); m.traverse((x) => { x.castShadow = true; }); v.g.add(m); v.glb = want; } else this.requestUnitGlb(want, true); }
      if (v.glb) glbN++;
      let pr = this.parkedRig.get(p.id); if (!pr) { pr = newRig(); this.parkedRig.set(p.id, pr); }
      stepRig(pr, suspSpec(p.kind), p.x * S, p.y * S, p.ang, standH(g.map, p.x, p.y), 1 / 60, this.wheelGround); poseRig(v.g, pr, p.x * S, p.y * S, p.ang);
    }
    for (const [id, v] of this.parkedObjs) if (!live.has(id)) { this.scene.remove(v.g); this.parkedObjs.delete(id); this.parkedRig.delete(id); }
    this.vm.parked = g.parked.length; this.vm.parkedGlb = glbN;
  }
  /** Particle bits; `sz` scales size and speed (hit droplets are small, death chunks full size). */
  private burst(x: number, y: number, z: number, color: number, n: number, sz = 1) {
    for (let i = 0; i < n; i++) { if (this.bits.length > 480) break; const a = Math.random() * 6.283, s = (2 + Math.random() * 4) * (0.5 + sz * 0.5); this.bits.push({ floor: standH(this.g.map, x / S, z / S) + 0.05, x, y, z, vx: Math.cos(a) * s, vy: (2 + Math.random() * 4) * (0.6 + sz * 0.4), vz: Math.sin(a) * s, life: 0.5 + Math.random() * 0.3, c: new THREE.Color(color), sz }); }
  }
  /** t177 weakspots: draw the glowing marker on a limb of every ground mob, and react to weakspot hits
   *  (crit spark burst on the spot, leg hits, leg-break burst + callout). Runs on the render clock, which stops while paused. */
  private weakT = 0; private limbPh = 0;
  private syncWeakspots(dt: number, live: Set<Enemy>) {
    if (!this.g.paused) this.weakT += dt;
    const pulse = 1 + Math.sin(this.weakT * 5) * 0.18;
    let n = 0, nl = 0; const ml = new THREE.Matrix4(); const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), pos = new THREE.Vector3();
    for (const e of live) {
      if (e === this.obj) continue;
      const col = this.weakColumn(e);
      if (col && n < 300 && !e.data.mirror && (this.weakAt.has(e) || !e.gone)) { // (t293: the sac goes with the leg it sat on)
        const set = this.enemySets.get(e.data.id);
        const k = e.data.boss || e.data.id === 'bramble' ? bossK(e.data) : (set?.skin ? set.skin.scale : Math.max(0.6, e.data.radius * SZ * 1.6)) * (e.ov.brute ? SURV.bruteScale : 1);
        const at = this.weakAt.get(e);
        if (at) pos.copy(at); else pos.set(e.x * S - Math.sin(e.ang) * 0.35 * k, col.gy + col.h * 0.3, e.y * S + Math.cos(e.ang) * 0.35 * k); // model still loading
        const fogT = e.veil && this.g.overrun?.fog?.on ? Math.max(0.001, Math.min(1, 2.1 - 2 * pos.distanceTo(this.camera.position) / (HUNT_FOG.sightM * 0.95))) : 1; // t291: the fog swallows its glow as well
        const sz = Math.max(1.5, k * (e.scaleMul || 1)) * pulse * (e.data.boss ? 1.8 : 1) * fogT;
        q.setFromAxisAngle(WEAK_UP, e.uid * 2.4 - e.ang); // t212: grown onto the limb: it turns with the body instead of spinning
        const beat = Math.sin(this.weakT * 5 + e.uid); m.compose(pos, q, sc.set(sz * (1 + beat * 0.05), sz * (1 - beat * 0.05), sz * (1 + beat * 0.05))); this.weakCore.setMatrixAt(n, m);
        this.weakCore.setColorAt(n, this.tmpC.setRGB(1, 1, 1).multiplyScalar(0.85 + 0.35 * Math.pow(0.5 + 0.5 * beat, 2))); n++;
        if (e.lame && nl < 300) { const kk = Math.max(0.6, k * (e.scaleMul || 1)); ml.compose(new THREE.Vector3(e.x * S, col.gy, e.y * S), q, sc.set(kk, 1, kk)); this.weakLegs.setMatrixAt(nl++, ml); }
      }
      const seen = this.weakSeen.get(e);
      const off = this.limb3.lost(e); if (off) this.limbOff(e, off); if (e.gone && !this.g.paused) this.trail(e, dt); // t293
      if (!seen) { this.weakSeen.set(e, { seq: e.wsSeq, broken: e.legsBroken }); continue; }
      if (e.wsSeq !== seen.seq) {
        seen.seq = e.wsSeq;
        const x = e.x * S, z = e.y * S;
        if (e.wsKind === 'crit' || e.wsKind === 'head') {
          this.weakStats.crits++; const head = e.wsKind === 'head';
          const at = (head ? this.limb3.spot(e, 'head', new THREE.Vector3()) : this.weakAt.get(e)) ?? new THREE.Vector3(x, this.ey(e), z);
          this.burst(at.x, at.y, at.z, 0xffd23a, 12, 0.7);
          this.sparks.burst(at.clone(), new THREE.Vector3(0, 1, 0), this.ray.ray.direction, this.vm.quality === 'low' ? 'low' : 'medium', this.g.reduceFlash);
          this.vfx.sparks(at, new THREE.Vector3(0, 1, 0), this.ray.ray.direction, this.g.reduceFlash ? 0.5 : 1);
          this.weakMark('crit'); this.weakCall(head ? 'HEADSHOT!' : 'CRITICAL!', '#ffd23a');
        } else if (e.wsKind === 'break') {
          this.weakStats.breaks++;
          this.burst(x, col ? col.gy + 0.15 : this.ey(e) - 0.3, z, 0xff8a2a, 18, 0.9); this.burst(x, col ? col.gy + 0.2 : this.ey(e) - 0.3, z, 0x6b3a1a, 8, 0.6);
          this.impacts.puff(new THREE.Vector3(x, (col?.gy ?? this.ey(e)) + 0.25, z), 0x8a5a2a, 0.8, 0.6, 0.5);
          this.weakMark('break'); this.weakCall(e.lame ? 'LEGS BROKEN!' : crawling(e.gone) ? 'IT CAN ONLY CRAWL!' : 'LEGS OFF!', '#ff9a3a'); this.perkKit?.audio.play('crit');
        } else if (e.wsKind === 'armoff') {
          this.weakStats.arms++; this.weakMark('break'); this.weakCall('ARM OFF!', '#ff9a3a'); this.perkKit?.audio.play('crit');
        } else if (e.wsKind === 'arm') { this.weakStats.armHits++; const at = this.limb3.spot(e, e.limbs[0] >= 0 && !(e.gone & LIMB_BIT[0]) ? 'armL' : 'armR', this.tmpV2); if (at) this.burst(at.x, at.y, at.z, 0xffb35a, 4, 0.4);
        } else if (e.wsKind === 'legs') {
          this.weakStats.legHits++;
          this.burst(x, col ? col.gy + 0.15 : this.ey(e) - 0.3, z, 0xffb35a, 4, 0.4);
        }
      }
      seen.broken = e.legsBroken;
    }
    for (const e of this.weakAt.keys()) if (!live.has(e)) this.weakAt.delete(e); this.limb3.sweep(live);
    this.weakLegs.count = nl; this.weakLegs.instanceMatrix.needsUpdate = true;
    this.weakCore.count = n; this.weakCore.instanceMatrix.needsUpdate = true; if (this.weakCore.instanceColor) this.weakCore.instanceColor.needsUpdate = true;
    if (this.wsCallT > 0 && !this.g.paused) { this.wsCallT -= dt; if (this.wsCallT <= 0 && this.wsCall) this.wsCall.style.opacity = '0'; }
  }
  private weakMark(kind: 'crit' | 'break') {
    const hm = this.root.querySelector<HTMLElement>('#pk-hm');
    if (hm) { hm.classList.remove('show', 'red', 'big', 'gold', 'brk'); void hm.offsetWidth; hm.classList.add('show', kind === 'crit' ? 'gold' : 'brk'); if (kind === 'break') hm.classList.add('big'); }
    if (kind === 'crit') this.perkKit?.audio.play('crit');
  }
  /** t237: a monster's attacks as cards: what to press, and what it does. */
  private attackHtml(mon: ReturnType<typeof ovMonster>) {
    const card = (n: number, keys: string, padKey: string, icon: string, name: string) => `<button data-bug="${n}"><span class="k">${keys.split(' ').map((k) => `<kbd>${k}</kbd>`).join('')}<kbd class="pad">${padKey}</kbd></span><em>${icon}</em><b>${name}</b><i></i><u></u></button>`;
    return (this.touch ? '' : card(0, 'Click', 'RT', mon.fly ? (mon.hit ? '☄️' : '💣') : mon.hit ? '🔨' : '🦷', mon.hit ?? (mon.fly ? 'Drop a bomb' : 'Bite'))) + card(1, mon.fly ? 'Q' : 'Q Space', 'Ⓐ', mon.icons[0], mon.ability) + (mon.ability2 ? card(2, 'R', 'Ⓧ', mon.icons[1]!, mon.ability2) : '') + (mon.ability3 ? card(3, 'F', 'Ⓨ', mon.icons[2]!, mon.ability3) : '');
  }
  private weakCall(text: string, color: string) {
    if (!this.wsCall) { const d = document.createElement('div'); d.id = 'ps-weak'; d.style.cssText = 'position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);pointer-events:none;font:900 22px/1 Fredoka,sans-serif;letter-spacing:1px;text-shadow:0 2px 4px #000,0 0 10px rgba(255,180,40,.8);transition:opacity .25s;z-index:7'; this.root.appendChild(d); this.wsCall = d; }
    this.wsCall.textContent = text; this.wsCall.style.color = color; this.wsCall.style.opacity = '1'; this.wsCallT = 0.8;
  }
  private hud(dt: number) {
    const g = this.g, o = this.obj, w = g.waves;
    // t171: hold a curtain over the first frames until the real weapon and the fort / island set are in (no box-gun pop-in)
    if (!this.curtainDone && this.el.curtain) {
      const t = performance.now() - this.curtainT0, ready = this.worldReady && this.vm.kind !== 'box' && this.drawn;
      this.el.curtain.style.setProperty('--p', String(Math.min(0.95, (this.worldReady ? 0.5 : 0) + (this.vm.kind !== 'box' ? 0.45 : 0) + Math.min(0.1, t / 20000))));
      if ((ready && t > 300) || t > 9000) { this.curtainDone = true; const c = this.el.curtain; c.classList.add('out'); this.raiseK = 1; setTimeout(() => c.remove(), 650); }
    }
    if (this.upRun || this.ov2?.uplink?.at) { const up = this.ov2?.uplink; this.pin(up?.at ?? null, !!up?.at && !up.inside(o) && !this.ads && !g.paused); } // t256
    if (g.overrun?.rounds && o instanceof Unit) {
      const t = g.time;
      const post = g.overrun.rounds.signal; this.pin(post, !!post && !post.inRange && !this.ads && !g.paused, post?.kind === 'supply');
      for (const s of this.stations) s.tick(t,standH(g.map,s.rack.x,s.rack.y),this.camera.position);
      const kit = this.kit, near = kit?.near(o);
      const healthText = Math.ceil(o.health.hp) + ' / ' + Math.ceil(o.health.max) + ' HP';
      if (this.el.healthText.textContent !== healthText) this.el.healthText.textContent = healthText;
      this.el.begin.hidden = !g.overrun.rounds.exploring || g.paused || this.ads;
      if (!this.el.begin.hidden) {
        const startText = 'Start round' + (pad.active ? ' · D-pad left' : this.touch ? '' : ' · G');
        if (this.el.begin.textContent !== startText) this.el.begin.textContent = startText;
      }
      const swap = this.el.trade;
      swap.hidden = !near || g.paused || this.ads;
      if (near) {
        const label = (pad.active ? '[R3] Swap · ' : this.touch ? 'Swap · ' : '[R] Swap · ') + guns[near.gun].name;
        if (swap.textContent !== label) swap.textContent = label;
      }
      this.el.zoom.hidden = true; // the AIM button in the same corner does this now
      if (kit) {
        const label = this.root.querySelector<HTMLElement>('.ps-me .nm')!;
        const name = guns[kit.weapon].name + (this.canScope && !this.touch ? ' · Shift ×5' : '');
        if (label.textContent !== name) { label.textContent = name; label.style.color = guns[kit.weapon].color; }
      }
    }
    this.tubeHud(o);
    this.waveButton(dt);
    const say = (el: HTMLElement, t: string) => { if (el.textContent !== t) el.textContent = t; }, hqw = `${(Math.max(0, g.hq.health.frac) * 100).toFixed(1)}%`; // t297: the same words written again cost a new layout of the page on every frame
    say(this.el.wave, w.freeplay ? `${w.current} (free)` : `${w.current}/${w.total}`);
    say(this.el.hq, String(Math.ceil(g.hq.health.hp))); if (this.el.hqb.style.width !== hqw) this.el.hqb.style.width = hqw;
    say(this.el.cash, String(Math.floor(g.res.credits))); say(this.el.hits, String(this.hits));
    const hpFrac = Math.max(0, o instanceof Enemy ? o.hp / Math.max(1, o.maxHp) : o.health.frac);
    this.el.hp.style.width = `${hpFrac * 100}%`;
    this.hudHp(Math.ceil(o instanceof Enemy ? o.hp : o.health.hp), hpFrac);
    const cd = o instanceof Enemy ? 1 - Math.max(0, o.ov.biteCd) / ovMonster(o.data.id).every : o instanceof Tower ? (o.combat ? 1 - Math.max(0, o.combat.cooldown) / Math.max(0.01, o.combat.period) : 1) : (() => { const per = 1 / (o.t(g).stats.attackRate * o.rateMul); return 1 - Math.max(0, o.cooldown) / per; })();
    this.el.cd.style.width = `${Math.max(0, Math.min(1, cd)) * 100}%`;
    if (g.paused && this.el['pause-ov'].hidden) { this.perkKit?.close(); this.padRow(); } // t228: an open shop lay over RESUME
    this.el['pause-ov'].hidden = !g.paused;
    if (g.paused && document.pointerLockElement) void document.exitPointerLock();
    if (o instanceof Enemy) this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const n = +b.dataset.bug!; if (!n) return; const mon = ovMonster(o.data.id), left = Math.max(0, (n === 3 ? o.ov.abil3Cd : n === 2 ? o.ov.abil2Cd : o.ov.abilCd) ?? 0), tot = risenCd((n === 3 ? mon.abil3Cd : n === 2 ? mon.abil2Cd : mon.abilCd) ?? 1);
      const u = b.querySelector('u')!, t = left > 0.05 ? left.toFixed(left < 3 ? 1 : 0) : ''; if (u.textContent !== t) u.textContent = t;
      b.disabled = left > 0; (b.querySelector('i') as HTMLElement).style.width = `${(1 - Math.min(1, left / tot)) * 100}%`;
    });
    if (o instanceof Tower && this.towerAbil().length !== this.el.abil.childElementCount) this.abilButtons(this.towerAbil()); // bought (or sold) while you play it
    if (o instanceof Unit || o instanceof Tower) this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const id = b.dataset.ab as AbilityId, left = o instanceof Tower ? Math.max(0, o.abilityCd) : o.squad.abilityCd[id] ?? 0, tot = o instanceof Tower ? o.abilityMax : ABILITIES[id].cooldown ?? 1;
      b.disabled = left > 0; (b.querySelector('i') as HTMLElement).style.width = `${(1 - Math.min(1, left / tot)) * 100}%`;
    });
    this.el.msg.hidden = this.locked || this.touch || g.paused || pad.active; if (!this.el.msg.hidden) this.el.msg.textContent = this.isBug ? `Click to look & ${this.isFly ? (this.obj.data.id === 'boss_dragon' ? 'throw fire' : 'drop bombs') : ovMonster(this.obj.data.id).hit?.toLowerCase() ?? 'bite'} · E/Tab: tactical map` : `Click to aim & ${this.melee.on ? 'swing' : 'fire'}${this.ovr ? '' : ' · Esc/E to exit'}`;
    if (this.el.veh) {
      let t = '';
      if (o instanceof Unit && !o.isWorker) {
        if (o.data.vehicle && (o.onFoot || g.net === 'client')) t = '<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> exit ' + o.data.tiers[g.unitTier(o.data.id)].name;
        else if (!o.data.vehicle) { const p = g.nearParked(o); if (p) { const d = unitById(p.kind); t = '<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> enter ' + (d?.tiers[g.unitTier(p.kind)].name ?? p.kind); } }
      }
      this.el.veh.hidden = !t; if (t && this.el.veh.innerHTML !== t) this.el.veh.innerHTML = t;
      if (this.touch) this.touchButtons(t);
    }
    this.miniT -= dt;
    if (this.miniT <= 0) {
      this.miniT = 0.1;
      this.drawMini();
      if (g.overrun?.rounds) this.missionHud?.update(g.overrun.rounds, o, this.yaw, S);
    }
  }
  /** t142: the phone's action buttons follow what you can do right now. `veh` = the vehicle prompt ('' = none). */
  private sprintMoved = false;
  private touchButtons(veh: string) {
    const q = (id: string) => this.root.querySelector<HTMLElement>('#ps-' + id), show = (el: HTMLElement | null, on: boolean) => { if (el && el.hidden === on) el.hidden = !on; };
    const sp = q('tsprint'), ad = q('tads'), use = q('tuse'), bd = q('tbuild'), building = !!this.build?.active;
    // armed by the button, it runs once you move; letting go of the stick after that ends it
    const m = Math.hypot(this.joy.x, this.joy.y); if (!this.sprint) this.sprintMoved = false; else if (m > 0.3) this.sprintMoved = true; else if (this.sprintMoved) this.sprint = this.sprintMoved = false;
    show(sp, this.canRun && !building); sp?.classList.toggle('on', this.sprint);
    show(ad, (this.canIron || this.canScope) && !building); ad?.classList.toggle('on', this.ads || this.melee.guarding);
    const bl = this.melee.on, kn = this.melee.knight, put = (el: HTMLElement | null, html: string) => { if (el && el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; } }; // t214
    put(ad, bl ? `🛡<small>${kn ? 'SHIELD' : 'PARRY'}</small>` : '🎯<small>AIM</small>'); show(q('tover'), bl && !building); show(q('tstab'), bl && !building);
    const sw = q('tsword'); show(sw, (bl || this.melee.canDraw || this.melee.bayonet) && !building); put(sw, this.melee.bayonet ? '🗡<small>STAB</small>' : kn ? '💥<small>BASH</small>' : bl ? '🔫<small>GUN</small>' : '🗡<small>SWORD</small>');
    bd?.classList.toggle('on', building);
    const ov = this.g.overrun as unknown as { myStation?: () => { id: string } | null; myDowned?: () => { reviver: number } | null } | null, st = ov?.myStation?.(), dn = ov?.myDowned?.();
    const label = dn ? (dn.reviver === this.g.localPid ? '🩹 Reviving…' : '🩹 Revive') : st ? (st.id === 'drop' ? '📦 Open drop' : st.id === 'gear' ? '🧰 Change character' : st.id === 'tunnel' ? `⛏ Tunnel ${ovStation('tunnel')!.cost} ★` : `🛒 ${ovStation(st.id)?.name ?? 'Buy'}`) : veh ? veh.replace('<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> enter', '🚙 Enter').replace('<kbd>F</kbd><kbd class="pad">Ⓨ</kbd> exit', '🚶 Exit') : '';
    show(use, !!label && !building); if (use && label && use.textContent !== label) use.textContent = label;
    if (this.el.veh && !this.el.veh.hidden) this.el.veh.hidden = true; // the USE button says it
    const f = this.el.fire, mon = this.isBug ? ovMonster(this.obj.data.id) : null, fl = mon ? (mon.fly ? (mon.hit ? 'FIRE' : 'BOMB') : mon.hit ? 'CLUB' : 'BITE') : building ? this.build!.verb : this.melee.on ? (this.melee.hammer ? 'SWING' : 'SLASH') : this.old?.arm === 'bow' ? 'DRAW' : this.old?.arm === 'dart' ? 'THROW' : 'FIRE'; if (f.textContent !== fl) { f.textContent = fl; f.classList.toggle('build', building); }
  }
  private drawMini() {
    const c = this.mini.getContext('2d'); if (!c) return;
    const g = this.g, k = this.mini.width / g.map.width;
    if (this.miniImg.complete && this.miniImg.naturalWidth) c.drawImage(this.miniImg, 0, 0, this.mini.width, this.mini.height); else { c.fillStyle = '#3d5a2a'; c.fillRect(0, 0, this.mini.width, this.mini.height); }
    for (const {rack} of this.stations) {
      c.fillStyle = guns[rack.gun].color; c.strokeStyle = '#071626'; c.lineWidth = 1;
      c.beginPath(); c.arc(rack.x*k,rack.y*k,4,0,Math.PI*2); c.fill(); c.stroke();
    }
    const signal = g.overrun?.rounds?.signal ?? this.upRun?.signal;
    if (signal) {
      const x = signal.x * k, y = signal.y * k;
      c.fillStyle = signal.kind === 'rescue' ? '#7affe1' : '#ffcb73';
      c.strokeStyle = '#142c31'; c.lineWidth = 1.5;
      c.beginPath(); c.moveTo(x, y - 6); c.lineTo(x + 5, y); c.lineTo(x, y + 6); c.lineTo(x - 5, y); c.closePath(); c.fill(); c.stroke();
    }
    const arrival = g.overrun?.rounds?.arrival;
    if (arrival && arrival.elapsed < arrival.unloadAt) {
      c.strokeStyle = arrival.kind === 'carrier' ? '#b984ff' : '#c4ec83';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(arrival.x * k, arrival.y * k, 6, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#fff'; for (const t of g.towers) if (t.alive) c.fillRect(t.x * k - 1.5, t.y * k - 1.5, 3, 3);
    c.fillStyle = '#7fd3ff'; for (const u of g.units) if (u.alive && !u.garrison) c.fillRect(u.x * k - 1, u.y * k - 1, 2, 2);
    for (const e of g.enemies) if (e.alive && !e.data.mirror && !buried(e) && (!e.veil || this.isBug || (g.overrun?.fog?.on && (e.x - this.obj.x) ** 2 + (e.y - this.obj.y) ** 2 <= e.veil))) { /* t270: you have to look for that one; t286: and for whoever is in the Beekeeper's smoke; t291: or too far off in the fog */ c.fillStyle = e.data.boss ? '#c070ff' : '#ff4a3a'; c.fillRect(e.x * k - 1.5, e.y * k - 1.5, e.data.boss ? 5 : 3, e.data.boss ? 5 : 3); }
    c.fillStyle = '#ff7ae6'; for (const e of g.allies) if (e.alive) c.fillRect(e.x * k - 1.5, e.y * k - 1.5, 3, 3);
    for (const s of (g.overrun as unknown as Overrun | null)?.stations ?? []) { const st = OV_STATIONS.find((q) => q.id === s.id); if (!st) continue; c.fillStyle = st.color; c.strokeStyle = '#071626'; c.lineWidth = 1; c.beginPath(); c.arc(s.x * k, s.y * k, 3, 0, 7); c.fill(); c.stroke(); } // t302: where to buy
    const gs = (g.overrun as unknown as Overrun | null)?.stations.find((s) => s.id === OV_GEAR.id); if (gs) { c.fillStyle = OV_GEAR.color; c.strokeStyle = '#071626'; c.lineWidth = 1; c.beginPath(); c.rect(gs.x * k - 3.5, gs.y * k - 3.5, 7, 7); c.fill(); c.stroke(); }
    // t143: the supply drop (pulsing) and the Hive Brute
    const ovx = g.overrun as unknown as { drop?: { x: number; y: number } | null; brute?: Enemy | null } | null;
    if (ovx?.drop) { const r = 4 + 2 * Math.sin(performance.now() / 150); c.fillStyle = '#46e0c4'; c.strokeStyle = '#000'; c.beginPath(); c.rect(ovx.drop.x * k - r, ovx.drop.y * k - r, r * 2, r * 2); c.fill(); c.stroke(); }
    for (const e of g.enemies) if (e.alive && e.data.nest) { const r = 5 + 1.5 * Math.sin(performance.now() / 180); c.fillStyle = '#ff9a2e'; c.strokeStyle = '#000'; c.lineWidth = 1; c.beginPath(); c.moveTo(e.x * k, e.y * k - r); c.lineTo(e.x * k + r, e.y * k + r * 0.8); c.lineTo(e.x * k - r, e.y * k + r * 0.8); c.closePath(); c.fill(); c.stroke(); } // t251
    if (ovx?.brute?.alive) { c.fillStyle = '#ff6a4a'; c.beginPath(); c.arc(ovx.brute.x * k, ovx.brute.y * k, 5, 0, 6.283); c.fill(); c.stroke(); }
    // t197: fallen squadmates: a blinking rose cross
    for (const p of this.ov2?.downed?.() ?? []) { const x = p.bodyX * k, y = p.bodyY * k, r = 4 + Math.sin(performance.now() / 200); c.fillStyle = '#ff5a78'; c.strokeStyle = '#000'; c.lineWidth = 1; for (const [a, b] of [[r, 1.6], [1.6, r]]) { c.beginPath(); c.rect(x - a, y - b, a * 2, b * 2); c.stroke(); c.fill(); } }
    // me + view cone
    const o = this.obj, x = o.x * k, y = o.y * k, a = this.ctl.aim;
    c.fillStyle = '#ffe14a33'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 26, a - 0.6, a + 0.6); c.closePath(); c.fill();
    c.fillStyle = '#ffe14a'; c.strokeStyle = '#000'; c.beginPath(); c.arc(x, y, 4, 0, 6.283); c.fill(); c.stroke();
  }

  // ------------------------------------------------------------------ test hooks (window.__possess.cur)
  /** Standing height (m) the player gets at a map point. */
  standAt(x: number, y: number, raw = false) { return (raw ? rawH : standH)(this.g.map, x, y); }
  /** Turn the camera onto an enemy (or map point) — same as the player dragging the mouse there. */
  aimAt(x: number, y: number, h = 1.3) {
    const eye = this.eye().clone(), dx = x * S - eye.x, dz = y * S - eye.z;
    this.yaw = Math.atan2(-dx, -dz); this.pitch = 0; this.look(0, -Math.atan2(h - eye.y, Math.hypot(dx, dz)) / 0.0022);
    if (this.isBug && this.third) for (let i = 0; i < 5; i++) { // t240: the camera hangs behind and above: aim from where it will be
      const L = Math.hypot(dx, dz) + Math.cos(this.pitch) * this.specD, y0 = eye.y - Math.sin(this.pitch) * this.specD + this.liftM(); this.pitch = Math.max(-1.4, Math.min(1.4, Math.atan2(h - y0, L)));
    }
  }
  /** t240: how far the camera rises over the back of the monster you play. */
  private liftM(far = this.specD) { return this.isBug ? this.body.h * (this.isFly ? (this.obj.data.id === 'boss_dragon' ? 0.72 : 0.3) : 0.2) * Math.min(1, this.specD / Math.max(0.1, far)) : 0; }
  aimNearest(): boolean {
    const o = this.obj, r = this.rangePx() * 1.2;
    if (this.isBug) {
      const u = (this.g.units as { x: number; y: number; alive: boolean }[]).concat(this.g.towers).filter((x) => x.alive).sort((a, b) => (a.x - o.x) ** 2 + (a.y - o.y) ** 2 - ((b.x - o.x) ** 2 + (b.y - o.y) ** 2))[0];
      if (!u) return false; this.aimAt(u.x, u.y, standH(this.g.map, u.x, u.y) + 1); return true;
    }
    const e = this.g.enemies.filter((x) => x.alive && (x.x - o.x) ** 2 + (x.y - o.y) ** 2 < r * r).sort((a, b) => (a.x - o.x) ** 2 + (a.y - o.y) ** 2 - ((b.x - o.x) ** 2 + (b.y - o.y) ** 2))[0];
    if (!e) return false; this.aimAt(e.x, e.y, this.ey(e)); return true;
  }
  /** The enemy on the aim ray (this.ray), within `range` metres: exactly, else with a little aim assist. `core` = its weak spot. */
  private pick(range: number) {
    let best: Enemy | null = null, core: Enemy | null = null, bt = Infinity, bestHy = 0, part: Zone | undefined;
    const ro = this.ray.ray.origin, rd = this.ray.ray.direction, hh = Math.hypot(rd.x, rd.z);
    // t209: aim assist, not an aimbot: only when nothing is under the crosshair, a second look a hair wider than the bodies (an angle, so
    // it doesn't grow into a net up close; a thumb gets more than a mouse). Anything further off is a miss.
    const tol = this.touch ? AIM_ASSIST.touch : pad.active ? AIM_ASSIST.pad : AIM_ASSIST.mouse, wide = (t: number) => Math.min(AIM_ASSIST.maxM, t * tol * (1 - 0.5 * this.adsK));
    for (let pass = 0; pass < 2 && !best; pass++) for (const e of this.isBug ? [] : this.g.enemies) {
      if (!e.alive || e === this.obj || (pass && !seen(e, this.obj)) || (e.data.mirror && !this.g.mirrors.still(e))) continue; // (t286: no help with the aim into thick smoke) // (t270: shots go through one that isn't being looked at)
      const c = this.v2.set(e.x * S, this.ey(e), e.y * S), r = enemyR(e) * (e.data.boss || e.data.id === 'moab' ? 1.3 : 1.25);
      { const ex = c.x - ro.x, ez = c.z - ro.z, d = Math.hypot(ex, ez); if (hh > 0.35 && d < r * 1.4 && ex * rd.x + ez * rd.z < d * hh * 0.45) continue; } // t211: right up against your back or side is not in front of you
      // t177 weakspots: ground mobs are picked along their whole drawn body (a vertical capsule from the feet to the head),
      // so aiming high at the head or low at the legs still counts; bloons / flyers keep the old centre sphere.
      const col = this.weakColumn(e), ws = col ? this.weakAt.get(e) : undefined;
      if (ws) { // t203: the weak spot is hit first, even on a leg that sticks out of the body capsule
        const t = (ws.x - ro.x) * rd.x + (ws.y - ro.y) * rd.y + (ws.z - ro.z) * rd.z, wr = this.weakR(e, t);
        if (t > 0 && t <= range + r && t < bt && this.ray.ray.distanceSqToPoint(ws) < wr * wr) { bt = t; best = core = e; part = undefined; continue; }
      }
      if (col && this.ray.ray.distanceSqToPoint(c) < (Math.max(r * 1.8, col.h) + 0.6) ** 2) { const h = this.limb3.hit(e, ro, rd, (t) => (pass ? wide(t) : 0) + LIMB_AIM + t * 0.0035 * (this.touch ? 1.6 : 1)); if (h && h.t < range + r && h.t < bt - (h.loose ? 0.15 : 0)) { bt = h.t; best = e; core = null; part = h.zone === 'body' ? undefined : h.zone; bestHy = 1; continue; } } // t293: the head, an arm or a leg itself
      if (col && hh > 1e-4) {
        const t = ((e.x * S - ro.x) * rd.x + (e.y * S - ro.z) * rd.z) / (hh * hh);
        if (t <= 0 || t > range + r || t >= bt) continue;
        const px = ro.x + rd.x * t - e.x * S, pz = ro.z + rd.z * t - e.y * S, py = ro.y + rd.y * t;
        const cy = Math.max(col.y0, Math.min(col.y1, py)), dy = py - cy;
        const q = r + (pass ? wide(t) : 0);
        if (px * px + pz * pz + dy * dy < q * q) { bt = t; best = e; core = null; part = undefined; bestHy = (Math.max(col.y0 - r * 0.3, Math.min(col.y1, py)) - col.gy) / col.h; }
        continue;
      }
      const t = c.clone().sub(this.ray.ray.origin).dot(this.ray.ray.direction);
      if (t <= 0 || t > range + r || t >= bt) continue;
      { const q = r + (pass ? wide(t) : 0); if (this.ray.ray.distanceSqToPoint(c) < q * q) { bt = t; best = e; } }
    }
    return { best, core, bt, bestHy, part } as { best: Enemy | null; core: Enemy | null; bt: number; bestHy: number; part?: Zone };
  }
  /** t258: the ground the Leviathan stands on: what is under its feet, evened out. */
  private leviAt = new WeakMap<Enemy, number>();
  private leviFloor(e: Enemy, dt: number) {
    const m = this.g.map, F = feet(e.x, e.y, e.ang, e.walked, S), h = F.reduce((q, f) => q + standH(m, f.x, f.y), 0) / F.length, was = this.leviAt.get(e) ?? h, now = was + (h - was) * (1 - Math.exp(-dt * 0.9)); this.leviAt.set(e, now); return now;
  }
  /** Enemy centre height including the ground under it. */
  private ey(e: Enemy) { return e.ov.alt ?? enemyY(e) + standH(this.g.map, e.x, e.y); }
  /** t177: vertical body column of a ground mob (metres): ground, feet, top of the drawn model, drawn height. Null for bloons / flyers. */
  weakColumn(e: Enemy): { gy: number; y0: number; y1: number; h: number } | null {
    if (e.data.air || e.dig && buried(e) || e.data.family === 'bloon' || e.data.id === 'worm_swarm' || e.data.id === 'boss_worms' || e.data.vine || e.data.nest || e.ov.reinforcement) return null;
    if (e.data.drake) { const c = this.ey(e); return { gy: c - 10, y0: c - 1.5, y1: c + 2, h: 12.5 }; } // t272: a body in the air: no legs to break
    if (e.data.mirror) { const gy = standH(this.g.map, e.x, e.y); return { gy, y0: gy + 0.2, y1: gy + MIRROR.tall - 0.05, h: MIRROR.tall }; } // t270
    const gy = e.data.id === 'bramble' ? this.hoverAt.get(e) ?? standH(this.g.map, e.x, e.y) + VINE.hoverM : standH(this.g.map, e.x, e.y);
    let h: number;
    if (e.data.boss || e.data.id === 'bramble') { const k = bossK(e.data); h = (BUG_TOP[e.data.id] ?? 2.2) * k; }
    else {
      const set = this.enemySets.get(e.data.id);
      const k = (set?.skin ? set.skin.scale : Math.max(0.6, e.data.radius * SZ * 1.6)) * (e.ov.brute ? SURV.bruteScale : 1);
      h = (set?.top ?? BUG_TOP[e.data.id] ?? 1) * k;
    }
    if (e.data.roller) h = (ARMA_TOP + (ARMA_BALL - ARMA_TOP) * this.armas.curl(e)) * (e.ov.brute ? 1.6 : 1); // t269
    if (e.data.prowler) h = CHUPA_TOP; // t289
    h = Math.max(0.5, h * (e.scaleMul || 1));
    return { gy, y0: gy + h * 0.12, y1: gy + h * 0.97, h };
  }
  setFire(on: boolean) { this.firing = on; }
  setMove(fwd: number, side: number) { this.joy.x = side; this.joy.y = -fwd; }
  state() {
    const o = this.obj;
    const pk = this.perkKit;
    return { perk: pk ? { mag: pk.mag.left, size: pk.mag.size, reloadT: +pk.mag.reloadT.toFixed(2), reloads: pk.mag.reloads, key: pk.mag.key, shop: pk.open, toast: pk.fb.lastToast, fb: { ...pk.fb.stats }, audio: { ...pk.audio.count } } : null, kind: this.isTower ? 'tower' : this.isBug ? 'bug' : 'unit', ovr: this.ovr, nav: (() => { const n = morroNav(); return n ? { ms: Math.round(n.buildMs), tris: n.tris, queries: n.queries, found: n.found } : null; })(), phys: this.phys ? { ready: this.phys.ready, statics: this.phys.statics, pending: this.phys.pending, tris: Math.round(this.phys.tris), buildMs: Math.round(this.phys.buildMs), bodies: this.phys.count, made: this.phys.bodies, deaths: this.deathParts?.stats } : null, occl: { meshes: this.occl.ready.length, pending: this.occl.pending, tris: Math.round(this.occl.tris), buildMs: Math.round(this.occl.buildMs), blocks: this.wallBlocks, wall: this.wall ? +this.wall.dist.toFixed(2) : null }, build: this.build ? { active: this.build.active, id: this.build.active ? this.build.id : '', ok: this.build.ok, why: this.build.why, at: this.build.at, placed: this.build.placed, refused: this.build.refused, spots: this.build.spots.length, spotMs: +this.build.spotMs.toFixed(1), firstSpot: this.build.spots[0] ?? null } : null, abN: this.abN, hp: o instanceof Enemy ? o.hp : o.health.hp, id: o instanceof Tower ? o.data.id : o.data.id, x: o.x, y: o.y, hits: this.hits, shots: this.shots, fps: Math.round(this.fps), locked: this.locked, target: !!this.ctl.target, manual: !!o.manual, possessedBy: o.possessedBy, touch: this.touch, adsActive: this.ads, adsK: +this.adsK.toFixed(2), fov: +this.camera.fov.toFixed(1), ao: !!this.ao, night: !!this.night, lamps: this.lamps?.stats ?? null, post: !!this.composer, quality: this.vm.quality, canScope: this.canScope, veh: o instanceof Unit ? !!o.data.vehicle : false, unitId: o instanceof Unit ? o.data.id : '', nearParked: o instanceof Unit ? this.g.nearParked(o)?.kind ?? '' : '', boardM: BOARD_M, fort: !!this.fort, kills: this.kills, steps: this.steps, sfx: this.lastSfx, weaponSfx: this.weaponSfx(), engine: this.engOn, roll: this.horizonRoll(), pitch: +this.pitch.toFixed(3),
      feel: { ads: +this.adsK.toFixed(2), sprint: +this.sprintK.toFixed(2), sprintOn: this.sprint, raise: +this.raiseK.toFixed(2), drink: +this.drinkT.toFixed(2), bottle: !!this.bottle?.visible, punch: +this.punchP.x.toFixed(4), recoil: +this.rcZ.x.toFixed(4), sway: +this.swayX.x.toFixed(4), gun: this.gun.position.toArray().map((v) => +v.toFixed(3)), gunRz: +this.gun.rotation.z.toFixed(3), fov: +this.camera.fov.toFixed(1), spread: this.crossSp, cross: this.el.cross.className, cf: this.cfeel.state(), sparks: this.sparks.spawned, sparksLive: this.sparks.liveCount, smoke: this.smoke.emitted, smokeLive: this.smoke.live, heat: +this.smoke.heat.toFixed(2) } };
  }
  /** t177 test hook: weakspot zones / state of the live mobs, and where the crosshair ray passes each one's body. */
  weakInfo() {
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    const ro = this.ray.ray.origin, rd = this.ray.ray.direction, hh = Math.hypot(rd.x, rd.z);
    const mobs = this.g.enemies.filter((e) => e.alive && e !== this.obj).map((e) => {
      const col = this.weakColumn(e); let frac: number | null = null, off: number | null = null, t = 0;
      if (col && hh > 1e-4) {
        t = ((e.x * S - ro.x) * rd.x + (e.y * S - ro.z) * rd.z) / (hh * hh);
        const py = ro.y + rd.y * t; off = Math.hypot(ro.x + rd.x * t - e.x * S, ro.z + rd.z * t - e.y * S);
        frac = (Math.max(col.y0 - 0.2, Math.min(col.y1, py)) - col.gy) / col.h;
      }
      return { uid: e.uid, id: e.data.id, x: e.x, y: e.y, hp: +e.hp.toFixed(2), maxHp: e.maxHp, gone: e.gone, limbs: e.limbs.map((n) => +n.toFixed(2)), legsBroken: e.legsBroken, crippleK: e.crippleK, wsSeq: e.wsSeq, wsKind: e.wsKind, col: col ? { gy: +col.gy.toFixed(2), h: +col.h.toFixed(2) } : null, frac: frac == null ? null : +frac.toFixed(3), off: off == null ? null : +off.toFixed(2), dist: +t.toFixed(2) };
    });
    return { zone: this.aimZone ?? null, target: !!this.ctl.target, stats: { ...this.weakStats }, cores: this.weakCore?.count ?? 0, call: this.wsCall?.style.opacity === '1' ? this.wsCall.textContent : null, mobs };
  }
  /** t203 test hook: aim at the weak spot of enemy uid; returns where it is, relative to the mob. */
  aimLimb(uid: number) {
    const e = this.g.enemies.find((q) => q.uid === uid && q.alive), v = e && this.weakAt.get(e); if (!e || !v) return null;
    this.aimAt(v.x / S, v.z / S, v.y); const c = this.weakColumn(e)!; return { frac: (v.y - c.gy) / c.h, off: Math.hypot(v.x - e.x * S, v.z - e.y * S), at: v.toArray(), limbs: (this.enemySets.get(e.data.id)?.limbs ?? this.bossLimbs.get(e.data.id) ?? []).length };
  }
  /** t293 test hook: aim at a part of enemy uid. */
  aimPart(uid: number, zone: Zone) { const e = this.g.enemies.find((q) => q.uid === uid && q.alive), v = e && this.limb3.spot(e, zone, new THREE.Vector3()); if (!v) return null; this.aimAt(v.x / S, v.z / S, v.y); return v.toArray(); }
  /** t177 test hook: aim at a body fraction (0 = feet, 1 = top) of enemy uid. */
  aimWeak(uid: number, frac: number) {
    const e = this.g.enemies.find((q) => q.uid === uid && q.alive); if (!e) return false;
    const col = this.weakColumn(e); this.aimAt(e.x, e.y, col ? col.gy + col.h * frac : this.ey(e)); return true;
  }
  /** t101b: horizon tilt in degrees = how far the camera's right axis leans out of the horizontal plane (0 = level). */
  /** t147: while you drive a Raider / Scorpion, the cabin rides its suspension: the camera rises and falls with the body and
   *  takes its pitch / roll, seen from wherever you are looking (look out the side on a camber and the view tips that way). */
  /** t210: third person: behind and above the boss you play, closer when a wall is in the way. Moves `eye` to where the camera is. */
  private follow(dt: number, eye: THREE.Vector3) {
    if (this.isBug && this.undead) { const w = this.enemySets.get(this.obj.data.id); if (w?.skin) { const h = (w.top ?? 1) * w.skin.scale; this.body = { h, len: h * 0.5 }; this.bugEye = Math.max(1.05, h * 1.06); } } // t241: at night on El Morro its body is one of the Hollow Garrison
    const B = this.body, back = new THREE.Vector3(0, 0, 1).applyEuler(this.camera.rotation), far = this.isTower ? Math.min(24, Math.max(4.2, B.h * 1.3 + B.len * 0.75)) * (this.canScope ? 1 - ease(this.adsK) : 1) : Math.max(3.6, this.isFly ? B.len * 0.95 + B.h * 0.5 : B.h * 1.75 + B.len * 0.55);
    const w = this.occl.hit(this.camera.position, back, far + 0.4), b = this.isTower ? this.baseBehind(this.camera.position, back, far + 0.4) : Infinity, want = Math.max(this.isTower ? 0.05 : 0.5, Math.min(w ? w.dist - 0.35 : far, b - 0.35, far));
    this.specD = want < this.specD ? want : this.specD + (want - this.specD) * Math.min(1, dt * 4);
    const c = this.camera.position.addScaledVector(back, this.specD); c.y += this.liftM(far); // t240: over its shoulders, or its own back hides what it hunts
    c.y = Math.max(c.y, standH(this.g.map, c.x / S, c.z / S) + 0.6, 0.6);
    leafClear.value = this.specD > 2 ? this.specD : 0;
    this.hideMe = this.specD < Math.max(1.4, this.isTower ? B.len * 0.55 : far * 0.3); eye.copy(c);
  }
  /** t216: how tall and how long the tower you play is, once its model is there (and again after an upgrade). The camera eases to the new size. */
  private sizeUp(t: Tower) {
    const m = this.towerModels.get(t), key = m && (m.model ?? (m.head.children.length ? m.root : null)); if (!m || !key || key === this.bodyOf) return;
    m.root.updateWorldMatrix(true, true); const b = new THREE.Box3().setFromObject(m.head.children.length ? m.head : m.root), z = b.getSize(new THREE.Vector3()), gh = standH(this.g.map, t.x, t.y);
    if (!(z.y > 0.2) || !Number.isFinite(z.y)) return; this.bodyOf = key; this.body = { h: Math.max(1.2, b.max.y - gh), len: Math.max(z.x, z.z) };
  }
  /** t216: metres to the first base building along a ray (they are solid blocks: the camera stays outside). */
  private baseBehind(o: THREE.Vector3, d: THREE.Vector3, far: number) {
    let best = Infinity;
    for (const b of this.g.buildings) {
      if (!b.alive) continue; const h = buildingHalf(b, !!this.g.overrun) + 0.2, y0 = standH(this.g.map, b.x, b.y), lo = [b.x * S - h, y0 - 1, b.y * S - h], hi = [b.x * S + h, y0 + 3.8, b.y * S + h], p = [o.x, o.y, o.z], v = [d.x, d.y, d.z];
      let t0 = 0, t1 = far; for (let i = 0; i < 3 && t0 <= t1; i++) { if (Math.abs(v[i]) < 1e-6) { if (p[i] < lo[i] || p[i] > hi[i]) t1 = -1; continue; } const a = (lo[i] - p[i]) / v[i], c = (hi[i] - p[i]) / v[i]; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
      if (t0 <= t1 && t0 > 0) best = Math.min(best, t0);
    }
    return best;
  }
  /** t216: another tower standing between the camera and the one you play would fill the screen: it steps out of the picture. */
  private inWay(t: Tower) {
    if (!this.isTower || t === this.obj) return false;
    const c = this.camera.position, ox = this.obj.x * S, oz = this.obj.y * S, dx = ox - c.x, dz = oz - c.z, L2 = dx * dx + dz * dz; if (L2 < 0.01) return false;
    const x = t.x * S, z = t.y * S, r = (TOWER_SOLID_M[t.data.id] ?? 1) + 0.5, u = Math.max(0, Math.min(1, ((x - c.x) * dx + (z - c.z) * dz) / L2));
    return u < 0.8 && Math.hypot(c.x + dx * u - x, c.z + dz * u - z) < r;
  }
  private rideCamera(dt: number) {
    const o = this.obj;
    if (!(o instanceof Unit) || !o.data.vehicle) { this.myRig = null; return; }
    if (o.data.flies) { this.myRig = null; const k = Math.min(1, dt * 3); this.camera.rotation.z += (this.bank += ((this.ctl.my * Math.sin(this.yaw) - this.ctl.mx * Math.cos(this.yaw)) * 0.05 - this.bank) * k); this.camera.rotation.x -= (this.dive += (Math.min(1, Math.hypot(this.ctl.mx, this.ctl.my)) * 0.04 - this.dive) * k); this.camera.position.y += Math.sin(performance.now() / 700) * 0.08; return; } // t257: it leans into its way and hangs a little unsteady
    const r = this.myRig ??= Object.assign(newRig(), { hd: o.facing > 0 ? 0 : Math.PI, ux: o.x, uy: o.y });
    const dx = o.x - r.ux, dy = o.y - r.uy;
    if (dx * dx + dy * dy > 0.04) { const na = Math.atan2(dy, dx); r.hd += Math.atan2(Math.sin(na - r.hd), Math.cos(na - r.hd)) * Math.min(1, dt * 6); }
    r.ux = o.x; r.uy = o.y;
    const base = standH(this.g.map, o.x, o.y);
    stepRig(r, suspSpec(o.data.id), o.x * S, o.y * S, r.hd, base, dt, this.wheelGround);
    // body tilt seen from the camera: F = body forward, R = body right (+z), f = where the camera looks (all in x/z)
    const ca = Math.cos(r.hd), sa = Math.sin(r.hd), fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);
    const cd = fx * ca + fz * sa, sd = fx * -sa + fz * ca, K = RIDE_CAM;
    this.camera.position.y += r.y - base;
    this.camera.rotation.x += (r.pitch * cd - r.roll * sd) * K;
    this.camera.rotation.z += (-r.roll * cd - r.pitch * sd) * K;
  }
  /** 2026-12-21: read-only inspector for live Batch 1 openProps (buoyancy, lantern glow, plant sway). */
  openPropsInfo() { return this.openProps?.info() ?? null; }
  /** t147: test hook — the suspension state of what you drive / of parked vehicles. */
  suspState() {
    const p = [...this.parkedRig.entries()].map(([id, r]) => ({ id, y: +r.y.toFixed(3), pitch: +r.pitch.toFixed(4), roll: +r.roll.toFixed(4), hits: r.hits.map((h) => +h.toFixed(3)) }));
    const m = this.myRig, u = [...this.unitVeh.values()].filter((v) => v.rig).map((v) => ({ y: +v.rig!.y.toFixed(3), pitch: +v.rig!.pitch.toFixed(4), roll: +v.rig!.roll.toFixed(4) }));
    return { rays: this.phys?.rays ?? 0, jolt: !!this.phys?.ready && (this.phys?.statics ?? 0) > 0, parked: p, units: u, me: m ? { y: +m.y.toFixed(3), pitch: +m.pitch.toFixed(4), roll: +m.roll.toFixed(4), speed: +m.speed.toFixed(2), hd: +m.hd.toFixed(3) } : null, cam: { pitch: +this.camera.rotation.x.toFixed(4), roll: +this.camera.rotation.z.toFixed(4) } };
  }
  horizonRoll(): number {
    this.camera.updateMatrixWorld(); const r = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    return +(Math.asin(Math.max(-1, Math.min(1, r.y))) * 180 / Math.PI).toFixed(2);
  }

  private release() {
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.(); });
    this.wormSwarm?.dispose(); this.wormKings?.dispose(); this.drakes3d?.dispose(); this.introOver(); this.armas?.dispose(); this.chupas?.dispose(); this.melee?.dispose();
    fanfare.play = null; this.perkKit?.dispose(); this.perkKit = null; this.streak?.dispose(); this.streak = null; this.air?.dispose(); this.air = null;
    freeChunks(); stopMapSynth(this.msMine); this.seaMirror?.dispose(); this.seaMirror = null; this.groundLod.dispose(); this.perf.dispose(); this.wreck3?.dispose(); this.wreck3 = null; this.bores3?.dispose(); this.bores3 = null; this.holes3?.dispose(); this.holes3 = null; this.wreckQ = []; this.phys?.dispose(); this.phys = null; this.ao?.dispose(); this.cine?.dispose(); this.cine = null; this.farSh?.dispose(); this.composer?.dispose(); this.envRT?.dispose(); this.fpLook?.dispose(); this.fpLook = null; this.ocean?.dispose(); this.ocean = null; this.spray?.dispose(); this.spray = null;
    this.openProps?.dispose(); this.openProps = null;
    this.fortTextures?.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss?.();
    this.renderer.debug.onShaderError = null;
  }
  /** Leave first person: release the entity back to its AI and restore the 2D view. */
  exit(msg?: string, hard = false) {
    if (!this.alive || cur !== this && cur) return; const keep = !hard && this.keeps; this.ads = false; this.ground(false); this.g.footRule = null; this.g.fxTap = null;
    if (this.engOn) { this.engOn = false; this.g.fpAudio?.engine(false, 0, false); }
    this.g.fpAudio?.ambient?.(null, 0); this.g.fpAudio?.listener?.(null);
    cancelAnimationFrame(this.raf); this.build?.dispose(); this.build = null; this.towerMenu?.dispose(); this.towerMenu = null; clearTimeout(this.helpT);
    removeEventListener('resize', this.resize); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true);
    removeEventListener('mousemove', this.onMouse); removeEventListener('mouseup', this.onUp); removeEventListener('blur', this.letGo); document.removeEventListener('visibilitychange', this.letGo); document.removeEventListener('pointerlockchange', this.onLock);
    if (document.pointerLockElement) void document.exitPointerLock();
    if (this.obj.alive && !this.spec) this.g.possessCtl(this.obj, null);
    if (keep) { // t237: the world waits, off the page, for whoever you are next
      fanfare.play = null; this.perkKit?.dispose(); this.perkKit = null; this.streak?.dispose(); this.streak = null; this.melee.dispose(); this.m2m?.dispose(); this.m2m = null; this.m2mBosses?.dispose(); this.m2mBosses = null; this.m2mBugs?.dispose(); this.m2mBugs = null; this.m2mRest?.dispose(); this.m2mRest = null; this.root.remove();
      parked = this; this.freeT = window.setTimeout(() => { if (parked === this) this.free(); }, this.touch ? 90000 : 240000);
    } else this.free();
    document.body.classList.remove('possess-on', 'ps-touch-on');
    if (cur === this) cur = null;
    if (pad.fp && !cur) pad.fp = null;
    void import('./fpai').then((m) => { if (!cur) m.stopFpAi(this.g); }).catch(() => {});
    logEvent('possess: exit' + (msg ? ' (' + msg + ')' : ''));
    if (msg) this.g.toast(msg, '#ffd84a');
    this.host.onExit(this.obj);
  }
}

let parked: Possess | null = null;
let cur: Possess | null = null; const rebuilds: number[] = [];
/** Enter first person from one of your towers / troops (replaces any current possession). */
/** t237: a boss model's packed numbers, turn, size and offset go into its geometry, so what bends its legs and arms can count metres from the ground, facing +x. */
function seat(tpl: THREE.Object3D) {
  tpl.updateMatrixWorld(true); const inv = tpl.matrixWorld.clone().invert(), ms: THREE.Mesh[] = []; tpl.traverse((o) => { if ((o as THREE.Mesh).isMesh) ms.push(o as THREE.Mesh); });
  const id = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const m of ms) {
    const M = inv.clone().multiply(m.matrixWorld); if ((m as THREE.SkinnedMesh).isSkinnedMesh || m === tpl || m.children.length || M.equals(id)) continue;
    const g = m.geometry.clone(), N = new THREE.Matrix3().getNormalMatrix(M), R = new THREE.Matrix3().setFromMatrix4(M);
    for (const [k, X] of [['position', null], ['normal', N], ['tangent', R]] as const) {
      const a = g.attributes[k]; if (!a) continue; const n = a.itemSize, out = new Float32Array(a.count * n);
      for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (X) v.applyMatrix3(X).normalize(); else v.applyMatrix4(M); v.toArray(out, i * n); if (n > 3) out[i * n + 3] = a.getW(i); }
      g.setAttribute(k, new THREE.BufferAttribute(out, n));
    }
    g.boundingBox = g.boundingSphere = null; m.geometry = g; tpl.add(m); m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1); m.updateMatrix();
  }
}
/** t253: a lookout from its map picture's own model, or the plain one. */
async function envModel(kind: string): Promise<THREE.Group> { const n = solidGlb('env_' + kind), b = n ? await loadGlbClone(n).catch(() => null) : null; if (!b) return envStructure(kind, groundTex('cobble')); b.userData.env = kind; return b; }
/** t237: the map's shape and the bugs' models are fetched while the player still reads the start screen. */
export function prefetch(g: Game) {
  if (g.map.id === 'morro') void loadFort().catch(() => {}); else if (g.map.id === 'tropical') void loadCabras().catch(() => {});
  const weak = matchMedia('(pointer: coarse)').matches;
  void (async () => { for (const glb of new Set(Object.values(ENEMY_GLB))) if (!skinPending(glb) && !isSolid(glb)) await loadGlbParts(weak && isCreature(glb) ? glb + '@lo' : glb).catch(() => {}); })();
}
export function possess(host: PossessHost, obj: Target, opts: PossessOpts = {}): Possess | null {
  cur?.exit();
  const p = parked;
  if (p) { if (p.g === host.g && p.ovr === !!opts.overrun && JSON.stringify(p.gfx) === JSON.stringify(resolveGfx(p.touch))) { cur = p; try { p.wake(host, obj); return p; } catch (e) { console.error('possess wake', e); cur = null; p.free(); } } else p.free(); }
  try { cur = new Possess(host, obj, opts); } catch (e) { console.error('possess failed', e); document.getElementById('possess-root')?.remove(); document.body.classList.remove('possess-on', 'ps-touch-on'); host.g.possessCtl(obj, null); host.g.toast('3D view unavailable on this device', '#ff8a6a'); cur = null; }
  (window as unknown as { __possess?: unknown }).__possess = { get cur() { return cur; }, get parked() { return parked; }, exit: () => cur?.exit() };
  return cur;
}
export function current() { return cur; }

// ---------------------------------------------------------------- t130 El Morro: colonial HQ / base buildings
type ColonialMats = { plaster: THREE.MeshStandardMaterial; stone: THREE.MeshStandardMaterial; trim: THREE.MeshStandardMaterial; dark: THREE.MeshBasicMaterial; wood: THREE.MeshStandardMaterial; iron: THREE.MeshStandardMaterial };
let colonialCache: ColonialMats | null = null;
/** Poly Haven CC0 scans: yellow_plaster (lime wash) and coral_fort_wall_02 (plinth), as on the fort walls. */
function colonialMats(): ColonialMats {
  if (colonialCache) return colonialCache;
  const L = new THREE.TextureLoader(), t = (n: string, r: number) => { const x = L.load(assetUrl(`assets/tex/${n}.webp`)); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.repeat.set(r, r); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x; };
  colonialCache = {
    plaster: new THREE.MeshStandardMaterial({ map: t('mr_ochre', 2), color: 0xf2d79a, roughness: 0.95 }),
    stone: new THREE.MeshStandardMaterial({ map: t('mr_coral', 1.5), color: 0xe6ddcc, roughness: 0.95 }),
    trim: new THREE.MeshStandardMaterial({ color: 0xefe8d8, roughness: 0.9 }),
    dark: new THREE.MeshBasicMaterial({ color: 0x15110c }),
    wood: new THREE.MeshStandardMaterial({ color: 0x5a3d26, roughness: 0.85 }),
    iron: new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5, metalness: 0.6 }),
  };
  return colonialCache;
}
const box3 = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; return o; };
/** Arched opening (dark) with a white plaster surround, on the +Z face at x. */
function archDoor(M: ColonialMats, x: number, z: number, w: number, h: number): THREE.Group {
  const g = new THREE.Group(), r = w / 2;
  const sh = new THREE.Shape(); sh.moveTo(-r, 0); sh.lineTo(-r, h - r); sh.absarc(0, h - r, r, Math.PI, 0, true); sh.lineTo(r, 0); sh.closePath();
  const hole = new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), M.dark); hole.position.set(x, 0, z + 0.02); g.add(hole);
  const outer = new THREE.Shape(); const R = r + 0.22; outer.moveTo(-R, 0); outer.lineTo(-R, h - r); outer.absarc(0, h - r, R, Math.PI, 0, true); outer.lineTo(R, 0); outer.closePath(); outer.holes.push(sh);
  const sur = new THREE.Mesh(new THREE.ExtrudeGeometry(outer, { depth: 0.08, bevelEnabled: false, curveSegments: 12 }), M.trim); sur.position.set(x, 0, z); g.add(sur);
  return g;
}
/** HQ: a Spanish colonial guardhouse (cuerpo de guardia) — ochre lime-washed walls on a coral-stone plinth, white cornice,
 *  arched doors and windows with iron grilles, crenellated flat roof and a small bell gable (espadaña). */
function guardhouse(M: ColonialMats): THREE.Group {
  const g = new THREE.Group(), W = 8, D = 6, H = 4.4;
  g.add(box3(W + 0.4, 0.7, D + 0.4, M.stone, 0, 0.35, 0));                 // plinth
  g.add(box3(W, H, D, M.plaster, 0, 0.7 + H / 2, 0));                       // walls
  g.add(box3(W + 0.3, 0.25, D + 0.3, M.trim, 0, 0.7 + H + 0.12, 0));        // cornice
  for (let i = 0; i < 7; i++) for (const z of [-1, 1]) g.add(box3(0.5, 0.55, 0.35, M.plaster, -W / 2 + 0.6 + i * ((W - 1.2) / 6), 0.7 + H + 0.5, z * (D / 2 - 0.05))); // merlons
  for (let i = 0; i < 5; i++) for (const x of [-1, 1]) g.add(box3(0.35, 0.55, 0.5, M.plaster, x * (W / 2 - 0.05), 0.7 + H + 0.5, -D / 2 + 0.6 + i * ((D - 1.2) / 4)));
  for (const x of [-2.4, 0, 2.4]) { const d = archDoor(M, x, D / 2, x === 0 ? 1.5 : 1.1, x === 0 ? 2.9 : 2.0); d.position.y = x === 0 ? 0.7 : 1.6; g.add(d); }
  for (const x of [-2.4, 2.4]) for (let k = -2; k <= 2; k++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.9, 5), M.iron); bar.position.set(x + k * 0.18, 2.55, D / 2 + 0.1); g.add(bar); }
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 2.1), M.wood); door.position.set(0, 0.7 + 1.05, D / 2 + 0.03); g.add(door);
  // espadaña: stepped bell gable over the front wall with one arched bell opening
  const ga = new THREE.Shape(); ga.moveTo(-1.4, 0); ga.lineTo(-1.4, 1.6); ga.lineTo(-0.9, 1.6); ga.lineTo(-0.9, 2.3); ga.absarc(0, 2.3, 0.9, Math.PI, 0, true); ga.lineTo(0.9, 1.6); ga.lineTo(1.4, 1.6); ga.lineTo(1.4, 0); ga.closePath();
  const hole = new THREE.Path(); hole.moveTo(-0.45, 0.6); hole.lineTo(-0.45, 1.75); hole.absarc(0, 1.75, 0.45, Math.PI, 0, true); hole.lineTo(0.45, 0.6); hole.closePath(); ga.holes.push(hole);
  const gable = new THREE.Mesh(new THREE.ExtrudeGeometry(ga, { depth: 0.45, bevelEnabled: false, curveSegments: 10 }), M.plaster); gable.position.set(0, 0.7 + H + 0.25, D / 2 - 0.45); gable.castShadow = true; g.add(gable);
  const bell = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 0.45, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x6b4a24, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide })); bell.position.set(0, 0.7 + H + 0.25 + 1.4, D / 2 - 0.22); g.add(bell);
  g.add(box3(0.12, 0.12, 0.6, M.wood, 0, 0.7 + H + 0.25 + 1.68, D / 2 - 0.22));
  g.add(box3(3, 0.08, 0.5, M.stone, 0, 0.74, D / 2 + 0.6)); g.add(box3(2.4, 0.16, 0.5, M.stone, 0, 0.62, D / 2 + 1.0)); // steps
  g.userData.colonial = 'guardhouse'; return g;
}
/** Base pad building: a small flat-roofed plastered storehouse with a parapet and one arched door. */
function hut(M: ColonialMats): THREE.Group {
  const g = new THREE.Group(), W = 4, D = 3.6, H = 2.8;
  g.add(box3(W + 0.25, 0.4, D + 0.25, M.stone, 0, 0.2, 0)); g.add(box3(W, H, D, M.plaster, 0, 0.4 + H / 2, 0));
  g.add(box3(W + 0.2, 0.18, D + 0.2, M.trim, 0, 0.4 + H + 0.09, 0)); g.add(box3(W, 0.35, 0.18, M.plaster, 0, 0.4 + H + 0.35, D / 2 - 0.09));
  const d = archDoor(M, 0, D / 2, 1.1, 2.0); d.position.y = 0.4; g.add(d);
  g.userData.colonial = 'hut'; return g;
}
