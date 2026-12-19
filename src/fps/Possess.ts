import { towerById } from '../data/towers';
// Possess / First-Person (t37). Select one of YOUR towers or troops and press 👁 (or E) to
// see the LIVE match through its eyes. The 2D sim keeps running underneath (host authoritative,
// co-op safe): this module only renders a lazy three.js view of the current entities and feeds
// aim / fire / move input into the possessed entity's ManualCtl (Game.possessCtl).
import * as THREE from 'three';
import { compressedFortTextures, createFortTextureLoader } from './fortTextures';
import { ArrivalVisual, circuitUnit } from './arrival';
import { installExhibits, installGaritas, upgrade, meadow, chiringas } from './Coastal';
import { station } from './Stations';
import { FpPerkKit } from './perks';
import type { Overrun } from '../overrun/Overrun';
import { guns } from '../overrun/Rounds';
import { cloudDome } from './clouds';
import { GunFx } from './gunfx';
import { walkBox, walkMaterial, WALK_GLB, strideM } from './walk3d';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import './possess.css';
import type { FpSfxName, Game, Listener3d } from '../game/Game';
import { MANUAL_BONUS } from '../game/Game';
import { unitById } from '../data/units';
import { Tower } from '../entities/Tower';
import { Unit } from '../entities/Unit';
import { Enemy } from '../entities/Enemy';
import { ovMonster, ovUnit } from '../overrun/data';
import type { AbilityId, ManualCtl } from '../core/types';
import { factionInfo } from '../data/factions';
import { branchMark } from '../data/specs';
import { ABILITIES } from '../data/abilities';
import { PCOLORS } from '../core/players';
import { assetUrl } from '../assetUrl';
import { logEvent } from '../ui/BugReport';
import { groundH, heights, standH, setFineHeights, rawH } from '../data/terrain';
import { Ocean, type OceanInfo } from './ocean';
import { Spray, type SprayInfo } from './spray';
import { loadFort, fortH, fortMesh, morroSet, garitaSpots, FORT, LIGHTHOUSE, type FortGrid, type MorroSet } from './morro3d';
import { Night } from './night';
import { Esplanade } from './esplanade';
import { cemetery, cityWall, cityWallH } from './cemetery';
import { breakwater, breakwaterH } from './breakwater';
import { UNDEAD, undeadParts, eyeMaterial } from './undead';
import { FpBuild, type BuildOv } from './build';
import { Occluders, type WallHit } from './occlusion';
import { carveMorro, morroT93, tex as fortPlaster, type T93Set } from './morro93';
import { oldSanJuan } from './oldsj';
import { osmBuildings, type OsmSet } from './osmBuildings';
import { loadCabras, cabrasH, cabrasSet, distantMorro, CABRAS, type CabrasGrid, type CabrasSet } from './cabras3d';
import { BOARD_M } from '../game/Game';
import { tank, heli, destroyer, beacon, prop, gun, hand, gunFor } from './military';
import { enemySpriteTex, ENEMY_GLB, CENTRED_GLB } from './enemies3d';
import { WormSwarm3D } from './wormSwarm';
import { FpDeaths, type PartSrc } from './deathParts';
import { DEATH_TUNE, type DeathEvent } from '../systems/Deaths';
import { ENEMIES } from '../data/enemies';
import { loadGlbClone, loadGlbParts, TOWER_GLB, GUN_GLB, TRIPO_VM, unitGlb, unitVmGlb, UNIT_VM } from './glbModels';
import { setMatQuality, matOf } from './mats';
import { towerMesh } from './towers3d';
import { detailGround, groundTime, waterNormal, groundTex, WET } from './groundTex';
import { floraField, decoTo3D, type FloraItem, type FloraKind } from './flora';
import { buildWarzone, envStructure, type WarFx } from './warzone';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { N8AOPass } from 'n8ao';
import { pad, BTN, type PadState } from '../ui/Gamepad';

const SH_R = 22; // t51: half-size (m) of the sun's shadow box
/** Metres per map pixel for POSITIONS (garden ~110 x 74 m). t53: per map — El Morro is true scale (0.25, real lidar
 * terrain), set in the constructor from map.mpp. Object SIZES keep the game scale SZ so units/bloons look the same. */
export let S = 0.05;
const SZ = 0.05;
const ADS_FOV = 14; // t74: Marksman scope zoom (~5x vs 70° hipfire)
/** Fallback hex when enemy.data.color is missing — keyed to match painted v3 sprites. */
const BLOON_COL: Record<string, number> = { red: 0xff3333, blue: 0x3388ff, green: 0x33cc33, yellow: 0xffcc00, pink: 0xff66cc, lead: 0x5b6270, ceramic: 0xe9e4dc, moab: 0x5aa0e8 };
const BUG_COL: Record<string, number> = { scavenger: 0xd9792b, hunter: 0xc4562b, charger: 0x8a5a2b, brood: 0xb38a2e, bile_titan: 0x6a7d2a, ironback: 0x6f7780, warden: 0x46c6e8, gargoyle: 0x9a6bd1, worm_swarm: 0x8e141b };
function enemyCol(e: { data: { id: string; color?: string; family?: string } }): number {
  const hex = e.data.color;
  if (hex && /^#?[0-9a-fA-F]{6}$/.test(hex.replace('#',''))) return parseInt(hex.replace('#',''), 16);
  return (e.data.family === 'bloon' ? BLOON_COL : BUG_COL)[e.data.id] ?? 0xe8352f;
}
const SHOT_COL: Record<string, number> = {
  dart: 0xd9c48a, pea: 0x5adf4a, gpea: 0xff5a5a, shuriken: 0xc0c6d0, magic: 0xc77dff, melon: 0xff8a3a,
  star: 0xffe066, bullet: 0xffe08a, laser: 0xff5050, rail: 0x8fd0ff, ice: 0xa8e8ff, glue: 0xa6ff4d,
  acid_vial: 0xa6ff4d, acid_spray: 0xa6ff4d, acid_can: 0x9cff3a, flak: 0xffa040, seed: 0xb6f78f,
  boomerang: 0xd7a35a, tesla: 0x9fe7ff, arrow: 0xd9dde2, shell: 0x6a7078,
};
const BOSS_COL: Record<string, number> = { moab: 0x2f6fd8, boss_zeppelin: 0x8a3fd8, boss_leviathan: 0x1f9a8a, boss_scarab: 0xb8862b, boss_dreadnought: 0x3a3f48, gargoyle: 0x707070 };
const coarse = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T => { o.position.set(x, y, z); return o; };
const pistol = (k: string) => k === 'pistol';
const lam = (c: number) => new THREE.MeshLambertMaterial({ color: c });

export interface PossessHost { g: Game; onExit(): void }
/** t78: Overrun mode — spawn straight into first person; Esc/E/Tab opens the tactical map instead of 'leaving'. */
export interface PossessOpts { overrun?: boolean }
type Target = Tower | Unit | Enemy;

/** Enemy -> 3D centre height (m). Aircraft fly high, bloons float, bugs crawl. */
function enemyY(e: Enemy) { const sc = e.scaleMul || 1; return e.data.air ? 6.5 : e.data.family === 'bloon' ? (e.data.boss || e.data.id === 'moab' ? 2.6 : 1.3) : Math.max(0.35, e.data.radius * sc * SZ * 0.8); }
function enemyR(e: Enemy) { const sc = e.scaleMul || 1; return Math.max(0.38, e.data.radius * sc * SZ * 1.15); }

/** t103: first-person tint for an enemy's element status (null = none). Frozen > burning > soaked > shocked > chilled. */
const TINT_C = new THREE.Color();
function elemTint(e: Enemy): number | null {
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
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.05, 6, 48), mat(0.9)); r1.rotation.x = -Math.PI / 2;
  const r2 = new THREE.Mesh(new THREE.RingGeometry(r * 1.12, r * 1.2, 48, 1, 0, Math.PI * 1.6), mat(0.7)); r2.rotation.x = -Math.PI / 2;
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
export class Possess {
  readonly g: Game; readonly obj: Target; readonly isTower: boolean;
  /** t78: possessing a turned Overrun monster (bite + ability instead of a gun). */
  readonly isBug: boolean; readonly ovr: boolean;
  /** t78: monster ability presses (sent with the control state). */
  abN = 0; private sentAb = 0; private bugEye = 0.9;
  /** t50 warzone styling is Tropical only (terrain alone no longer implies it: El Morro has real terrain too). */
  get isWar() { return this.g.map.id === 'tropical' && this.g.map.flavor !== 'cabras'; }
  /** t99: Isla de Cabras realism pass (fine lidar heights, El Canuelo, aerial-placed flora) instead of the t50 warzone. */
  get isCabras() { return this.g.map.id === 'tropical' && this.g.map.flavor === 'cabras' && !!this.g.map.terrain; }
  /** t53: true-scale map built from real elevation/imagery (El Morro). */
  get real() { return (this.g.map.mpp ?? 0.05) > 0.051; }
  /** Ground (standing) height in metres at map px — test hook. */
  groundAt(x: number, y: number) { return standH(this.g.map, x, y); }
  renderer: THREE.WebGLRenderer; scene = new THREE.Scene(); camera: THREE.PerspectiveCamera;
  root: HTMLDivElement; touch = coarse();
  yaw = 0; pitch = -0.12; keys = new Set<string>(); firing = false; locked = false;
  joy = { id: -1, ox: 0, oy: 0, x: 0, y: 0 }; lookId = -1; lookX = 0; lookY = 0;
  ctl: ManualCtl = { aim: 0, fire: false, target: null, mx: 0, my: 0 };
  fps = 60; private fpsAcc = 0; private fpsN = 0; private slow = 0; private pr = 1;
  /** t101 first-person audio: per-weapon report, hit tick, kill confirm, footsteps, vehicle engine. */
  private ear: Listener3d | null = null;
  kills = 0; steps = 0; lastSfx = ''; private killE: Enemy | null = null; private killT = 0; private stepN = 0; private engOn = false;
  /** Which report your own weapon makes (re-read per shot, so boarding a vehicle / tier-ups switch sound). */
  private grass?: ReturnType<typeof meadow>;
  private kites?: ReturnType<typeof chiringas>;
  private stations: ReturnType<typeof station>[] = [];
  private modelRequest = 0;
  private get kit() {
    const mode = this.g.overrun?.rounds;
    return this.obj instanceof Unit && mode?.active(this.obj) ? mode : undefined;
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
  weaponSfx(): FpSfxName {
    if (this.kit) return this.kit.weapon === 'sniper_monkey' ? 'marksman' : this.kit.weapon === 'spartan' ? 'rail' : 'rifle';
    const o = this.obj;
    if (o instanceof Enemy) return 'bite';
    if (o instanceof Tower) {
      const id = o.data.id, pk = o.data.projectile ?? 'bullet';
      if (id === 'sniper_monkey') return 'marksman';
      if (id === 'unsc_tank' || pk === 'shell') return 'cannon';
      if (id === 'unsc_heli' || id === 'unsc_autoturret' || id === 'unsc_flak' || pk === 'flak') return 'chaingun';
      if (pk === 'rail' || id === 'unsc_rail') return 'rail';
      if (pk === 'laser' || pk === 'tesla' || pk === 'magic') return 'beam';
      if (pk === 'bullet') return 'rifle';
      return 'dart';
    }
    const w = o.t(this.g).weapon;
    if (o.data.vehicle) return w.projectile === 'shell' ? 'cannon' : 'chaingun';
    if (w.type === 'melee') return 'melee';
    if (w.beam || w.type === 'energy') return 'beam';
    if (w.projectile === 'arrow') return 'arrow';
    if (w.projectile === 'shell') return 'cannon';
    if (w.projectile === 'dart') return 'dart';
    if (/smg/i.test(w.name)) return 'smg';
    return 'rifle';
  }
  hits = 0; shots = 0; private lastShot = -1; private hitT = 0; private sendT = 0; private sentFire = false;
  private bloonMeshes = new Map<string, THREE.InstancedMesh>(); private bloonMesh!: THREE.InstancedMesh; private bugMesh!: THREE.InstancedMesh; private wormSwarm!: WormSwarm3D; private unitMesh!: THREE.InstancedMesh; private shotMesh!: THREE.InstancedMesh; private acidMesh!: THREE.InstancedMesh; private poolMesh!: THREE.InstancedMesh; private bitMesh!: THREE.InstancedMesh;
  /** t76: per-enemy-type instanced GLB sets (one InstancedMesh per GLB primitive, shared matrices) + boss/blimp templates. */
  build: FpBuild | null = null;
  /** survival perks, magazine, hitmarker / damage numbers (src/fps/perks.ts) — survivors on foot in Overrun modes */
  perkKit: FpPerkKit | null = null;
  occl = new Occluders(); private wall: WallHit | null = null; wallBlocks = 0;
  night: Night | null = null; esplanade: Esplanade | null = null;
  private wallObjs: THREE.Object3D[] = [];
  private stGrp: THREE.Group | null = null; private stSig = '';
  private gtGrp: THREE.Group | null = null; private gtSig = ''; private gtFall: { o: THREE.Object3D; t: number }[] = [];
  private enemySets = new Map<string, { parts: THREE.InstancedMesh[]; n: number; cap: number; glb: string; walk?: THREE.InstancedBufferAttribute; biped?: boolean; skin?: { scale: number; lean: number; wide: number }; eyes?: THREE.InstancedMesh }>();
  /** t108: per-enemy gait phase (radians) from the distance walked; vm.walk = test hook. */
  private walkPh = new Map<Enemy, { x: number; y: number; ph: number }>();
  private walkPhase(e: Enemy, k: number, biped: boolean) {
    let w = this.walkPh.get(e); if (!w) { w = { x: e.x, y: e.y, ph: (e.uid * 1.37) % 6.283 }; this.walkPh.set(e, w); }
    const d = Math.min(2, Math.hypot(e.x - w.x, e.y - w.y) * S); w.x = e.x; w.y = e.y; w.ph += (d / strideM(k, biped)) * Math.PI * 2;
    if (this.walkPh.size > 1500) for (const q of this.walkPh.keys()) if (!q.alive) this.walkPh.delete(q);
    return w.ph;
  } private bossTpl = new Map<string, THREE.Group>();
  private bossModels = new Map<Enemy, THREE.Group>(); private towerModels = new Map<Tower, { root: THREE.Group; head: THREE.Group; veh?: 'tank' | 'heli' | 'destroyer' | 'beacon'; tier?: number; model?: THREE.Group; base?: number }>();
  private unitVeh = new Map<Unit, { g: THREE.Group; ang: number; x: number; y: number; glb?: string }>();
  /** t77: Vanguard troop GLBs — per (unit, tier) instanced sets for infantry, clone templates for Raider / Scorpion (lazy, on first sight). */
  private troopSets = new Map<string, { parts: THREE.InstancedMesh[]; n: number; cap: number }>(); private vehTpl = new Map<string, THREE.Group>(); private unitGlbReq = new Set<string>();
  private sun!: THREE.DirectionalLight; private sky!: THREE.Group; private clouds: THREE.Mesh | null = null; private sunDir = new THREE.Vector3(-0.5, 0.36, -0.79).normalize();
  private gunBase = new THREE.Vector3(0.22, -0.22, -0.45); private gunRoll = 0; private bob = 0;
  /** t42 test hooks: what the first-person view actually loaded. */
  vm = { oldsj: null as null | { tris: number; built: number; walls?: number }, fortChunks: 0, breakwater: 0, cemetery: 0, undead: 0, fort: null as null | { verts: number; tris: number; garitas: number; arcades: number; lighthouse: number; masonry: number }, t93: null as null | T93Set['stats'], cabras: null as null | (CabrasSet['stats'] & { chunks: number; tris: number; window: number }), parked: 0, parkedGlb: 0, boards: 0, kind: 'box', hands: 0, props: 0, vehicles: 0, flora: 0, quality: 'high' as 'high' | 'medium' | 'low', tex: { flora: 0, lod: 0, gun: 0, glove: 0, proc: 0 }, size: {} as Record<string, number[]>, towers3d: {} as Record<string, number>, enemyGlb: {} as Record<string, string>, unitGlb: {} as Record<string, string[]>, unitGlbLoaded: [] as string[], ocean: null as null | OceanInfo, wet: null as null | { on: number; meshes: number; verts: number; band: number; soaked: number; tall: number; bakes: number; ms: number }, spray: null as null | SprayInfo, shaderErrors: 0, fineOk: null as null | boolean, walk: { sets: 0, bosses: 0 }, osm: null as null | OsmSet['stats'] };
  /** 2026-11-19 living ocean (src/fps/ocean.ts): Gerstner swell + fresnel + shore foam; vm.ocean = test hook. */
  ocean: Ocean | null = null;
  /** 2026-11-23 cliff spray (src/fps/spray.ts): swell-timed white water on cliffs / sea walls / riprap; vm.spray = test hook. */
  spray: Spray | null = null;
  /** t80 El Morro: fine fort heights + set pieces; the lidar floor geometry / photo it lowers + re-uses. */
  private fort: FortGrid | null = null; private morro: MorroSet | null = null; private floorGeo: THREE.BufferGeometry | null = null; private groundPhoto: THREE.Texture | null = null;
  /** t80: parked world vehicles in the scene (by ParkedVeh id) + what the possessed trooper currently is. */
  private parkedObjs = new Map<number, { g: THREE.Group; glb?: string }>(); private vehId = '';
  private war: WarFx | null = null;
  private ctxLost = false;
  /** t107: pooled GLB death parts + cursor into g.deaths. */
  deathParts!: FpDeaths;
  /** t135 Part 2: Rapier cosmetic physics (ragdoll deaths, debris, vehicle feel); null on low quality / until loaded. */
  phys: import('./fpphys').FpPhysics | null = null;
  /** t135 Part 2: cosmetic chip / scorch decals on structures hit by shots (FP). */
  private fpMarks: { m: THREE.Mesh; t: number }[] = []; private fpBeams = new Set<object>(); private fpShotSeen = -1; private fpPrevShots = new Map<object, { x: number; y: number }>(); private fpMarkCur = -1;
  fpMarkCount() { return this.fpMarks.length; } private physFeel: typeof import('./fpphys').VehicleFeel | null = null; private vehFeel = new Map<Unit, import('./fpphys').VehicleFeel>();
  physInfo() { return this.phys ? { ready: this.phys.ready, ...this.phys.stats, liveRags: this.phys.rags.length, liveDebris: this.phys.debris.length } : null; } private deathCur = -1; private bossParts = new Map<string, PartSrc[]>(); private dyingUids = new Set<number>();
  private bits: { floor: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; c: THREE.Color }[] = [];
  private seen = new Map<Enemy, { x: number; y: number; z: number; c: number }>();
  private gun = new THREE.Group(); private flash!: THREE.Mesh; private flashT = 0; private kick = 0;
  private gunFx: GunFx | null = null;
  /** test hook (2026-12-19 gun juice) */
  holdGunFx(on: boolean) { if (this.gunFx) this.gunFx.hold = on; }
    gunFxInfo() { return this.gunFx ? { ...this.gunFx.stats, casingPos: this.gunFx.casingPositions() } : null; }
  private tracers: { line: THREE.Line; life: number }[] = []; private ring!: THREE.Mesh;
  private dummy = new THREE.Object3D(); private tmpC = new THREE.Color(); private raf = 0; private last = 0; private alive = true;
  private el: Record<string, HTMLElement> = {}; private mini!: HTMLCanvasElement; private miniImg = new Image(); private miniT = 0;
  private ray = new THREE.Raycaster(); private v = new THREE.Vector3(); private v2 = new THREE.Vector3();

  constructor(readonly host: PossessHost, obj: Target, opts: PossessOpts = {}) {
    this.g = host.g; this.obj = obj; this.isTower = obj instanceof Tower; this.isBug = obj instanceof Enemy; this.ovr = !!opts.overrun; S = this.g.map.mpp ?? 0.05;
    this.root = document.createElement('div'); this.root.id = 'possess-root'; document.body.appendChild(this.root);
    document.body.classList.add('possess-on'); document.body.classList.toggle('ps-touch-on', this.touch);
    this.renderer = new THREE.WebGLRenderer({ antialias: !this.touch, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.pr = Math.min(devicePixelRatio, this.touch ? 1.25 : 1.75); this.renderer.setPixelRatio(this.pr);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace; this.renderer.domElement.className = 'p3d';
    // t51 lighting: filmic ACES tone mapping everywhere; quality tiers — high (desktop): HDRI env + 2k sun shadows
    // + light bloom; medium (touch): HDRI env, no shadows/bloom; low (?fpq=low or slow frames): no env/bloom/shadows.
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.15;
    const fq = new URLSearchParams(location.search).get('fpq');
    this.vm.quality = fq === 'low' || fq === 'medium' || fq === 'high' ? fq : this.touch ? 'medium' : 'high';
    this.pinQ = !!fq; // an explicit ?fpq= disables the automatic downgrade
    setMatQuality({ high: 2, medium: 1, low: 0 }[this.vm.quality]);
    this.root.appendChild(this.renderer.domElement);
    // t108: a shader that fails to link on the player's GPU (e.g. more samplers than MAX_TEXTURE_IMAGE_UNITS) used to make the
    // Isla de Cabras fine ground silently vanish ("no floor"). Count failures; the fine-ground material falls back to plain Lambert.
    this.renderer.debug.onShaderError = (gl, prog) => { this.vm.shaderErrors = (this.vm.shaderErrors ?? 0) + 1; console.warn('[possess] shader link failed:', (gl.getProgramInfoLog(prog) ?? '').slice(0, 240)); };
    // t48: GPU reset under heavy load -> keep the loop alive, skip rendering until three.js restores the context
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ctxLost = true; console.warn('[possess] WebGL context lost'); });
    this.renderer.domElement.addEventListener('webglcontextrestored', () => { this.ctxLost = false; if (this.composer) this.composer.setSize(innerWidth, innerHeight); });
    this.camera = new THREE.PerspectiveCamera(70, 1, 0.03, this.isCabras ? 2800 : this.real ? 1100 : 420); // t99: El Morro is ~1.4 km across the bay from Isla de Cabras
    this.camera.rotation.order = 'YXZ'; // t101b: yaw-then-pitch keeps the horizon level (was swallowed by the comment above -> tilted horizon)
    this.buildWorld(); this.buildPost(); this.buildGun(); this.buildPools(); this.buildHud(); this.bindInput();
    if (this.ovr && this.obj instanceof Unit && this.g.overrun) this.perkKit = new FpPerkKit({ root: this.root, touchLayer: this.touch ? this.root.querySelector<HTMLElement>('#ps-touch') : null, touch: this.touch, ov: this.g.overrun as unknown as Overrun, g: this.g,
      weaponKey: () => { const o = this.obj; if (!(o instanceof Unit) || o.data.vehicle) return ''; return this.kit ? 'bw:' + this.kit.weapon : o.data.id; },
      project: (e) => { const v = new THREE.Vector3(e.x * S, this.ey(e) + 0.4, e.y * S).project(this.camera); return v.z > 1 ? null : { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight }; } });
    if (this.ovr && this.obj instanceof Unit && this.g.overrun) this.build = new FpBuild({ scene: this.scene, g: this.g, S, root: this.root, h: (x, y) => standH(this.g.map, x, y), model: (id) => this.protoModel(id) }, this.g.overrun as unknown as BuildOv);
    if (this.g.overrun?.rounds) {
      this.stations = this.g.overrun.rounds.racks.map(r => station(r, () => this.alive));
      for (const s of this.stations) {
        s.root.position.set(s.rack.x*S,0,s.rack.y*S);
        this.scene.add(s.root);
      }
    }
    // face the nearest enemy (or the HQ's lanes) on entry
    const near = (this.isBug ? this.g.units : this.g.enemies).filter((e) => e.alive).sort((a, b) => (a.x - obj.x) ** 2 + (a.y - obj.y) ** 2 - ((b.x - obj.x) ** 2 + (b.y - obj.y) ** 2))[0];
    const look = near ?? this.stations[0]?.rack ?? { x: this.g.map.width / 2, y: this.g.map.height / 2 };
    this.yaw = Math.atan2(-(look.x - obj.x), -(look.y - obj.y));
    this.ctl.aim = Math.atan2(look.y - obj.y, look.x - obj.x);
    this.g.possessCtl(obj, this.ctl); this.g.speed = 1;
    this.resize(); addEventListener('resize', this.resize);
    logEvent(`possess: ${this.isTower ? 'tower ' : this.isBug ? 'monster ' : 'unit '}${obj.data.id}`);
    this.last = performance.now(); this.raf = requestAnimationFrame(this.loop);
  }

  // ------------------------------------------------------------------ world (built once from the live map)
  private buildWorld() {
    const { scene, g } = this, W = g.map.width * S, D = g.map.height * S;
    // warm late-afternoon light (t42, after the user's FPS reference): soft sky fill + low golden sun, shadows on desktop
    const war = this.isWar; // t50: Tropical = warzone (smoky, dimmer, orange sun through haze)
    const hemi = war ? new THREE.HemisphereLight(0xd8cfc0, 0x3a342c, 1.05) : new THREE.HemisphereLight(0xfff0d8, 0x56603a, 1.25); hemi.layers.enableAll(); scene.add(hemi);
    const sun = new THREE.DirectionalLight(war ? 0xffb878 : 0xffd9a8, war ? 2.0 : 2.4); sun.position.copy(this.sunDir).multiplyScalar(80); scene.add(sun, sun.target); this.sun = sun; sun.layers.enableAll();
    if (!this.touch && this.vm.quality !== 'low') {
      // t51: 2k map over a tighter box that follows the possessed view (see placeSun) -> ~2.7 cm texels near you
      this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.025; sun.shadow.radius = 2;
      Object.assign(sun.shadow.camera, { left: -SH_R, right: SH_R, top: SH_R, bottom: -SH_R, near: 1, far: 200 });
    }
    if (this.vm.quality !== 'low') {
      new RGBELoader().load(assetUrl('assets/tex/sky_env.hdr'), (hdr) => {
        if (!this.alive) { hdr.dispose(); return; }
        const pm = new THREE.PMREMGenerator(this.renderer), rt = pm.fromEquirectangular(hdr); hdr.dispose(); pm.dispose();
        scene.environment = rt.texture; scene.environmentIntensity = war ? 0.45 : 0.6; this.envRT = rt;
      }, undefined, (e) => console.warn('hdri', e));
    }
    const T = g.map.terrain, flora: FloraItem[] = [];
    if (T) { this.buildTerrain(W, D, flora); } else {
    // floor: the map image itself (lanes, paths and decor are painted into it)
    const tex = new THREE.TextureLoader().load(assetUrl(g.map.image)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2), detailGround(new THREE.MeshLambertMaterial({ map: tex }), { stone: g.map.id === 'morro' || g.map.id === 'fortress' ? 1 : 0.5 }));
    floor.name = 'floor'; floor.userData.detail = true; scene.add(floor); this.occl.add(floor);
    const skirt = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), detailGround(lam(0x5f8f3a))); skirt.position.set(W / 2, -0.05, D / 2); scene.add(skirt);
    // boundary walls + a tree ring outside the map
    const wallM = lam(0x6b5a44);
    const stoneWall = g.map.id === 'morro' || g.map.id === 'fortress'; // t46: masonry walls, tiled at ~2.4 m per cobble tile
    const wallFor = (len: number) => { if (!stoneWall) return wallM; const c = groundTex('cobble').clone(); c.repeat.set(len / 2.4, 0.46); c.needsUpdate = true; return new THREE.MeshLambertMaterial({ map: c, color: 0xd8cbb4 }); };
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
    if (this.ovr && g.map.id === 'morro' && (g.overrun as unknown as { hiveRounds?: boolean } | null)?.hiveRounds) {
      this.night = new Night({ scene, renderer: this.renderer, sun: this.sun, sky: this.sky, sunDir: this.sunDir, h: (x, y) => standH(g.map, x, y), S, low: this.touch || this.vm.quality === 'low', lighthouse: LIGHTHOUSE });
    }
    const fl = scene.getObjectByName('floor'); if (fl) fl.receiveShadow = true;
    // t80: El Morro's real walls (fine lidar fort mesh, garitas, lighthouse, plaza) — everything seated on it waits for it
    const morro = g.map.id === 'morro' && !!T;
    const cabras = this.isCabras;
    const fortP: Promise<unknown> = morro ? loadFort().then((f) => this.addFort(f)).catch((e) => { console.warn('fort3d', e); this.fortFailed = true; })
      : cabras ? loadCabras().then((f) => this.addCabras(f)).catch((e) => { console.warn('cabras3d', e); this.fortFailed = true; }) : Promise.resolve();
    void fortP.then(() => import('./fpai')).then((m) => {
      if (this.alive) m.startFpAi(this.g);
    }).catch((e) => console.warn('fp ai', e));
    if (morro || cabras) void fortP.then(() => {
      if (!this.alive || !this.groundPhoto) return;
      this.grass = meadow(g.map,this.groundPhoto,this.touch || this.vm.quality === 'low');
      scene.add(this.grass.mesh);
      if (morro) this.kites = chiringas(scene,g.map);
    });
    const gy = (x: number, y: number) => standH(g.map, x, y);
    // t42 military prop clusters: the real CC0 3D models (sandbag nests, crates, barrels, tents, barricades)
    for (const pr of g.props) void fortP.then(() => prop(pr.kind)).then((o) => {
      if (!this.alive) return;
      o.position.set(pr.x * S, gy(pr.x, pr.y), pr.y * S); o.rotation.y = (pr.kind === 'tent' ? 0.5 : 0.25) + (pr.flip ? Math.PI : 0);
      o.userData.mil = pr.kind; o.traverse((m) => { m.castShadow = true; m.receiveShadow = true; }); scene.add(o); this.vm.props++;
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
    void fortP.then(() => { if (morro || cabras) for (const it of flora) it.y = standH(g.map, it.x / S, it.z / S) - 0.05; return floraField(flora, !this.touch && this.vm.quality !== 'low', { high: 2, medium: 1, low: 0 }[this.vm.quality], { proc: morro || cabras }); }).then((f) => {
      if (!this.alive) return; scene.add(f); this.vm.flora = flora.length; this.floraGrp = f;
      (f.userData.updateLod as (c: THREE.Camera, force?: boolean) => void)(this.camera, true);
      this.vm.tex.flora = f.userData.texKinds as number; this.vm.tex.lod = f.children.filter((m) => m.userData.lod === 1).length; this.vm.tex.proc = (f.userData.procTrees as number) ?? 0;
    }).catch((e) => console.warn('flora', e));
    // t123: real buildings from OpenStreetMap footprints, seated on the (fine) first-person ground once it is in
    if (g.map.blocks?.length) void fortP.then(() => {
      if (!this.alive) return;
      const ob = osmBuildings(g.map.blocks!, S, g.map.width, g.map.height, (x, y) => rawH(g.map, x, y), this.groundPhoto);
      scene.add(ob.group); this.vm.osm = ob.stats; this.occl.add(ob.group);
    }).catch((e) => console.warn('osm buildings', e));
    // t51: garrisonable bunkers/watchtowers/ruins/garitas as real shapes (was a stray placeholder box)
    // t80: on El Morro the garitas are real domed sentry boxes on the bastion salients (morro3d), seated once the fort loads
    for (const e of g.envs) {
      if (morro && e.kind === 'garita') { void fortP.then(() => { if (!this.fortFailed || !this.alive) return; const b = envStructure(e.kind, groundTex('cobble')); at(b, e.x * S, gy(e.x, e.y) - 0.05, e.y * S); scene.add(b); }); continue; }
      void fortP.then(() => { if (!this.alive) return; const b = envStructure(e.kind, groundTex('cobble')); at(b, e.x * S, gy(e.x, e.y) - 0.05, e.y * S); b.rotation.y = ((e.x * 13 + e.y * 7) % 628) / 100; scene.add(b); });
    }
    // buildings (HQ keep + pads)
    const stone = lam(g.map.id === 'morro' ? 0xc9a462 : 0x8b8f99), roof = lam(g.map.id === 'morro' ? 0x8a4a2e : 0x3a6fd0); // t80: El Morro HQ in ochre plaster + terracotta
    for (const b of g.buildings) if (b.alive) {
      const grp = new THREE.Group();
      if (b.isHQ) {
        grp.add(at(new THREE.Mesh(new THREE.BoxGeometry(6, 4, 6), stone), 0, 2, 0));
        grp.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.5, 7, 8), stone), 0, 5.5, 0));
        grp.add(at(new THREE.Mesh(new THREE.ConeGeometry(2, 2.5, 8), roof), 0, 10.2, 0));
        grp.add(at(new THREE.Mesh(new THREE.PlaneGeometry(2, 1.2), new THREE.MeshLambertMaterial({ color: 0xffd84a, side: THREE.DoubleSide })), 1, 12, 0));
      } else { grp.add(at(new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.4, 3.4), stone), 0, 1.2, 0)); grp.add(at(new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.4, 4).rotateY(Math.PI / 4), roof), 0, 3.1, 0)); }
      at(grp, b.x * S, gy(b.x, b.y), b.y * S); scene.add(grp);
      if (b.isHQ && (morro || cabras)) {
        upgrade(grp,'coast_watch',()=>this.alive);
        void fortP.then(() => { if (this.alive) grp.position.y = gy(b.x,b.y); });
      }
    }
    // range ring on the ground around the possessed entity
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7fe8ff, transparent: true, opacity: 0.55, depthWrite: false }));
    this.ring.position.y = 0.04; scene.add(this.ring);
  }

  /** Gradient sky dome + sun glow + horizon fog + a ring of distant hazy hills (cheap: ~3 draw calls). */
  private buildSky(W: number, D: number) {
    const war = this.isWar;
    const { scene } = this, HOR = new THREE.Color(war ? 0x9b9387 : 0xdde4df), ZEN = new THREE.Color(war ? 0x5e646c : 0x5f97cf), WARM = new THREE.Color(war ? 0xe0a060 : 0xffe2b8), LOW = new THREE.Color(war ? 0x6a645a : 0xa9b5a6);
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
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const x = cv.getContext('2d')!, gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,250,1)'); gr.addColorStop(0.07, 'rgba(255,252,236,1)'); gr.addColorStop(0.22, 'rgba(255,224,170,0.5)'); gr.addColorStop(1, 'rgba(255,205,150,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    const sg = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
    sg.position.copy(this.sunDir).multiplyScalar(330); sg.scale.setScalar(150); sg.name = 'sunglow'; sky.add(sg);
    if (this.g.map.id === 'morro' || this.isCabras) { this.clouds = cloudDome(this.sunDir, this.vm.quality); sky.add(this.clouds); } // t143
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
    const { scene, g } = this, T = g.map.terrain!, h = heights(T);
    scene.background = new THREE.Color(0x8fd0f2); scene.fog = new THREE.Fog(0x8fd0f2, 70, 200);
    const geo = new THREE.PlaneGeometry(W, D, T.cols - 1, T.rows - 1).rotateX(-Math.PI / 2).translate(W / 2, 0, D / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute; // PlaneGeometry rows run top (z=0) -> bottom after rotateX
    for (let i = 0; i < pos.count; i++) pos.setY(i, h[i]);
    geo.computeVertexNormals();
    const tex = new THREE.TextureLoader().load(assetUrl(T.ground)); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    // t53 El Morro: the real NOAA aerial photo drapes the real USGS lidar mesh; CC0 detail textures blend in up close
    const floor = new THREE.Mesh(geo, detailGround(new THREE.MeshLambertMaterial({ map: tex }), { slope: true, stone: this.real ? 0.25 : 0.4, war: this.isWar, wet: true })); floor.name = 'floor'; floor.userData.detail = true; scene.add(floor);
    this.floorGeo = geo; this.groundPhoto = tex;
    const SEA = this.real ? 3200 : 900; // sea plane at sea level (El Morro: out to the horizon)
    // 2026-11-19 living ocean: animated Gerstner swell, fresnel sky reflection + sun glint, shore foam / surf from the terrain heights
    const ocean = new Ocean(g.map.id === 'morro' ? 'morro' : 'cabras', ({ high: 'full', medium: 'medium', low: 'low' } as const)[this.vm.quality], SEA, W, D, T.water, waterNormal(), this.sunDir, this.isWar);
    ocean.setShore((xm, zm) => groundH(g.map, xm / S, zm / S)); scene.add(ocean.mesh); this.ocean = ocean; this.vm.ocean = ocean.info;
    // 2026-11-25 wet shore: per-map wet band / spray-soak heights (El Morro: tall Atlantic spray + algae film; Cabras: wet sand)
    const mo = ocean.kind === 'morro';
    WET.on.value = 1; WET.sea.value = T.water; WET.time.value = 0; WET.reach.value = mo ? 7 : 9; WET.bandH.value = mo ? 1.2 : 0.75; WET.sprayH.value = mo ? 5.5 : 1.5; WET.algae.value = mo ? 1 : 0.25;
    WET.sun.value.copy(this.sunDir).normalize(); WET.sunCol.value.set(this.isWar ? 0xffb878 : 0xffe6c4); WET.sky.value.set(this.isWar ? 0x9b9387 : 0xdde4df); WET.gloss.value = this.isWar ? 0.7 : 1;
    this.vm.wet = { on: 1, meshes: 0, verts: 0, band: 0, soaked: 0, tall: 0, bakes: 0, ms: 0 }; this.bakeWet(floor);
    const spray = new Spray(ocean, ocean.kind, this.isWar); scene.add(spray.points); this.spray = spray; this.vm.spray = spray.info;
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
  /** t99: Isla de Cabras — the 0.5 m lidar + El Canuelo fine grid replaces the 3 m terrain in first person; El Morro across the bay. */
  private addCabras(f: CabrasGrid) {
    if (!this.alive) return;
    const g = this.g, W = g.map.width, H = g.map.height;
    setFineHeights(g.map.id, (x, y) => cabrasH(f, x, y)); this.fort = f;
    const step = this.vm.quality === 'high' ? 1 : 2;
    const mat = detailGround(new THREE.MeshLambertMaterial({ map: this.groundPhoto }), { slope: true, stone: 0.25, wet: true });
    const mesh = fortMesh(f, this.groundPhoto!, S, W, H, step, mat, f.fl, { win: CABRAS, ext: true, skipBelow: -3.2, quadBelow: -1.5 }); mesh.name = 'cabras3d'; this.scene.add(mesh); this.fineMesh = mesh;
    const geo = this.floorGeo, T = g.map.terrain!;
    if (geo) { // sink the 3 m lidar floor under the fine window (its border ring keeps the seam closed)
      const pos = geo.attributes.position as THREE.BufferAttribute, x0 = CABRAS.x0 * S, z0 = CABRAS.y0 * S, x1 = (CABRAS.x0 + (CABRAS.cols - 1) * CABRAS.step) * S, z1 = (CABRAS.y0 + (CABRAS.rows - 1) * CABRAS.step) * S;
      const pad = (W * S) / (T.cols - 1) * 1.05;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad) pos.setY(i, pos.getY(i) - 9); }
      pos.needsUpdate = true; geo.computeVertexNormals();
    }
    this.ocean?.setShore((xm, zm) => rawH(g.map, xm / S, zm / S), true); // foam follows the 0.5 m riprap / beach
    this.bakeWet(mesh, true);
    const set = cabrasSet(f, S); this.scene.add(set.group); this.cabras = set; this.occl.add(set.group);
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
    const fc = f as FortGrid & { t93?: ReturnType<typeof carveMorro> }, lay = fc.t93 ?? carveMorro(f, garitaSpots(f, envG));
    this.fort = f; setFineHeights(g.map.id, (x, y) => fortH(f, x, y));
    const step = this.vm.quality === 'high' ? 1 : 2;
    const mat = detailGround(new THREE.MeshLambertMaterial({ map: this.groundPhoto }), { slope: true, stone: 0.25, wet: true });
    const mesh = fortMesh(f, this.groundPhoto!, S, W, H, step, mat, lay.fl); this.scene.add(mesh); this.fineMesh = mesh; mesh.userData.chunks && (this.vm.fortChunks = mesh.userData.chunks as number);
    // sink the coarse lidar floor under the fort window (keep its border ring so the seam stays closed)
    const geo = this.floorGeo, T = g.map.terrain!;
    if (geo) {
      const pos = geo.attributes.position as THREE.BufferAttribute, x0 = FORT.x0 * S, z0 = FORT.y0 * S, x1 = (FORT.x0 + (FORT.cols - 1) * FORT.step) * S, z1 = (FORT.y0 + (FORT.rows - 1) * FORT.step) * S;
      const pad = (W * S) / (T.cols - 1) * 1.05;
      for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); if (x > x0 + pad && x < x1 - pad && z > z0 + pad && z < z1 - pad) pos.setY(i, pos.getY(i) - 9); }
      pos.needsUpdate = true; geo.computeVertexNormals();
    }
    const wl = g.map.terrain!.water;
    this.ocean?.setShore((xm, zm) => Math.max(rawH(g.map, xm / S, zm / S), breakwaterH(xm / S, zm / S, wl)), true);
    { const b = breakwater(wl, S, this.touch || this.vm.quality === 'low'); this.scene.add(b); this.vm.breakwater = b.userData.rocks as number; }
    { const e = new Esplanade((x, y) => standH(g.map, x, y), S, !!this.night, false); this.scene.add(e.group); this.esplanade = e; }
    { const c = cemetery((x, y) => standH(g.map, x, y), S); this.scene.add(c); this.occl.add(c); this.vm.cemetery = c.userData.tombs as number; }
    { const gh = (x: number, y: number) => groundH(g.map, x, y), cw = cityWall(gh, S, this.floorGeo); this.scene.add(cw); this.occl.add(cw);
      const cell = (W * S) / (g.map.terrain!.cols - 1); setFineHeights(g.map.id, (x, y) => fortH(f, x, y) ?? cityWallH(gh, cell, x, y)); }
    this.occl.add(mesh);
    this.bakeWet(mesh, true);
    const set = morroSet(f, S, envG, true), t93: T93Set = morroT93(f, S, lay);
    this.compressFortTextures(t93.group);
    installExhibits(t93.group, () => this.alive);
    set.group.add(t93.group); set.garitas = t93.stats.garitas; set.arcades = t93.stats.bays; this.vm.t93 = t93.stats;
    set.group.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.arcade) o.castShadow = true; });
    const beacon = set.group.children.find(c => c.userData.lighthouse);
    if (beacon instanceof THREE.Group) upgrade(beacon,'coast_faro',()=>this.alive);
    this.wallObjs.push(t93.group); this.night?.setWalls(this.wallObjs);
    this.scene.add(set.group); this.morro = set; this.occl.add(set.group);
    installGaritas(t93.group, fortPlaster('mr_plaster'), () => this.alive, model => {
      this.compressFortTextures(model);
      this.occl.add(model);
    });
    let mas = 0; for (let i = 0; i < f.cls.length; i++) if (f.cls[i]) mas++;
    this.vm.fort = { verts: mesh.userData.verts as number, tris: mesh.userData.tris as number, garitas: set.garitas, arcades: set.arcades, lighthouse: 1, masonry: +(mas / f.cls.length).toFixed(3) };
    logEvent(`possess: El Morro fort ${this.vm.fort.tris} tris, ${set.garitas} garitas`);
    // t101b: Old San Juan beyond the esplanade (real lidar terrain + NOAA aerial + extruded roofs), hazy in the distance
    if (this.vm.quality !== 'low') void oldSanJuan(S, W, H).then((m) => {
      if (!this.alive) return; this.scene.add(m); this.vm.oldsj = { tris: m.userData.tris as number, built: m.userData.built as number, walls: m.userData.walls as number };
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
    if (this.isTower) {
      const fc = new THREE.Color(factionInfo((this.obj as Tower).data.faction).color).getHex(), body = lam(fc);
      box(0.5, 0.2, 0.55, body, 0, -0.08, 0.05); for (const s of [-0.1, 0.1]) box(0.06, 0.06, 0.7, dark, s, 0, -0.45);
      box(0.2, 0.03, 0.04, visor, 0, 0.04, -0.2); this.gun.position.set(0, -0.32, -0.5);
    } else if (this.isBug) {
      this.gun.position.set(0, -0.5, -0.4); // t78: the monster's own head / jaws load in loadViewmodel
    } else {
      box(0.11, 0.13, 0.62, olive, 0, 0, -0.1); box(0.05, 0.05, 0.38, dark, 0, 0.02, -0.55); box(0.07, 0.17, 0.09, dark, 0, -0.13, 0.02);
      box(0.06, 0.05, 0.14, dark, 0, 0.1, -0.05); box(0.03, 0.02, 0.06, visor, 0, 0.13, -0.05);
      box(0.15, 0.13, 0.5, lam(0x4f6b3a), 0.06, -0.2, 0.12).rotation.x = 0.35;
      this.gun.scale.setScalar(0.85); this.gun.position.set(0.22, -0.22, -0.45);
    }
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.flash.position.set(0, 0.02, this.isTower ? -0.85 : -0.78); this.flash.visible = false; this.gun.add(this.flash);
    this.gunBase.copy(this.gun.position); this.gun.traverse((x) => x.layers.set(1));
    // 2026-12-19: star muzzle flash + muzzle light, ejected brass, muzzle smoke (gunfx.ts)
    if (!this.isBug) this.gunFx = new GunFx({ scene: this.scene, camera: this.camera, flash: this.flash, touch: this.touch, ground: (wx, wz) => standH(this.g.map, wx / S, wz / S) });
    // t158: dedicated layer-1 viewmodel fill & rim lights so gunmetal, optics & gloves read crisply at any sun angle
    const vmKey = new THREE.DirectionalLight(0xfff4e0, 1.35); vmKey.position.set(1.2, 1.4, 0.9); vmKey.layers.set(1); this.camera.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0xb8d4ff, 0.75); vmRim.position.set(-1.3, 0.8, -0.6); vmRim.layers.set(1); this.camera.add(vmRim);
    this.camera.add(this.gun); this.scene.add(this.camera);
    void this.loadViewmodel().catch((e) => console.warn('viewmodel', e));
  }
  /** t42 viewmodels: real CC0 gun (Kenney Weapon Pack) in gloved hands for troops, the main gun for the
   *  Tank, the chin gun + cockpit for the Gunship, a mounted MG for Vanguard gun turrets. Box gun stays as fallback. */
  private async loadViewmodel() {
    const request = ++this.modelRequest;
    const o = this.obj, swap = (grp: THREE.Group, muzzle: THREE.Vector3, base: THREE.Vector3, kind: string, flashK = 1) => {
      if (!this.alive || request !== this.modelRequest) return;
      for (const ch of [...this.gun.children]) this.gun.remove(ch);
      this.gun.add(grp); grp.add(this.flash); this.flash.position.copy(muzzle); this.flash.scale.setScalar(flashK);
      this.gun.position.copy(base); this.gunBase.copy(base); this.vm.kind = kind; this.gun.traverse((x) => x.layers.set(1));
    };
    const dark = lam(0x23271f);
    if (o instanceof Enemy) {
      // t78: a turned monster sees its own head, mandibles and front legs (its t76 GLB) at the bottom of the view
      const glb = ENEMY_GLB[o.data.id]; if (!glb) return;
      const model = await loadGlbClone(glb); if (!this.alive) return;
      const k = Math.max(0.6, o.data.radius * SZ * 1.6);
      model.scale.setScalar(k); model.rotation.y = Math.PI / 2; model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model), h = box.max.y - box.min.y, len = box.max.z - box.min.z;
      this.bugEye = Math.max(0.55, h * 0.95);
      // eye just behind the head: the front ~third of the body shows under the crosshair
      model.position.set(-(box.min.x + box.max.x) / 2, -box.min.y - this.bugEye - h * 0.14, -box.min.z - len * 0.4);
      model.traverse((x) => { x.castShadow = false; });
      const g = new THREE.Group(); g.add(model);
      return swap(g, new THREE.Vector3(0, -this.bugEye * 0.6, -len * 0.4), new THREE.Vector3(0, 0, 0), 'bug_' + glb, 0.01);
    }
    if (o instanceof Tower && o.data.id === 'unsc_tank') {
      const g = new THREE.Group(), hull = lam([0xb59c6c, 0x5d6b45, 0x56653f][Math.min(2, o.tier)]);
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 1.6), hull), 0, -0.98, -0.45)); // turret roof
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.55, 0.7), hull), 0, -0.88, -1.15)); // mantlet
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.6, 12).rotateX(Math.PI / 2), dark), 0, -0.78, -2.9)); // main gun
      g.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.5, 12).rotateX(Math.PI / 2), dark), 0, -0.78, -3.3)); // fume extractor
      g.add(at(new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 6, 16).rotateX(Math.PI / 2), dark), 0, -0.9, 0.05)); // hatch ring
      // t51: no rifle viewmodel in the tank cockpit (the T1 roof MG is on the 3D tank model itself)
      this.vm.vehicles++; return swap(g, new THREE.Vector3(0, -0.78, -4.8), new THREE.Vector3(0, 0, 0), 'tank_cannon', 4);
    }
    if (o instanceof Tower && o.data.id === 'unsc_heli') {
      const g = new THREE.Group(), frame = lam(0x2b3126), glow = new THREE.MeshBasicMaterial({ color: 0x8cff9a });
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.3, 0.55), frame), 0, -0.62, -0.75)); // dashboard
      for (let i = 0; i < 3; i++) g.add(at(new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.16), glow), -0.45 + i * 0.45, -0.46, -0.47));
      for (const sx of [-1, 1]) { const p = at(new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.8, 0.07), frame), sx * 0.95, 0.05, -0.75); p.rotation.z = sx * 0.28; p.rotation.x = -0.35; g.add(p); }
      g.add(at(new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.07, 0.07), frame), 0, 0.82, -0.55));
      const chin = new THREE.Group(); chin.add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), dark));
      for (const sx of [-0.06, 0.06]) chin.add(at(new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.3, 6).rotateX(Math.PI / 2), dark), sx, 0, -0.65));
      at(chin, 0, -1.25, -1.5); g.add(chin);
      this.vm.vehicles++; return swap(g, new THREE.Vector3(0, -1.25, -2.25), new THREE.Vector3(0, 0, 0), 'heli_chingun', 1.6);
    }
    if (o instanceof Tower && (o.data.id === 'unsc_autoturret' || o.data.id === 'unsc_flak')) {
      const mg = await gun('rifle'), g = new THREE.Group(); mg.scale.setScalar(1.25); g.add(mg); if (mg.userData.textured) this.vm.tex.gun++;
      if (o.data.id === 'unsc_flak') { const m2 = await gun('rifle'); m2.scale.setScalar(1.25); m2.position.x = -0.32; g.add(m2); }
      const mz = (mg.userData.muzzle as THREE.Vector3).clone().multiplyScalar(1.25);
      return swap(g, mz, new THREE.Vector3(0.12, -0.3, -0.42), 'mounted_mg');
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
    if (o instanceof Tower && o.t.combat) {
      const proj = o.data.projectile ?? 'dart';
      const gunName = GUN_GLB[proj] ?? GUN_GLB[o.data.id === 'unsc_rail' ? 'rail' : ''] ?? null;
      if (gunName) {
        try {
          const model = await loadGlbClone(gunName);
          // Our Blender guns face +X; Possess camera looks down -Z — rotate so muzzle is -Z
          model.rotation.y = -Math.PI / 2;
          model.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(model);
          const size = box.getSize(new THREE.Vector3());
          const L = Math.max(size.x, size.z, 0.4);
          const g = new THREE.Group(); g.add(model);
          const mz = new THREE.Vector3(0, 0.02, -L * 0.55);
          this.vm.tex.gun++;
          return swap(g, mz, new THREE.Vector3(0.15, -0.22, -0.35), 'glb_' + gunName, proj === 'laser' || proj === 'rail' ? 1.4 : 0.9);
        } catch (e) { console.warn('glb gun', gunName, e); }
      }
    }
    if (o instanceof Unit) {
      const veh = !!o.data.vehicle, kind = gunFor(o.data.id, veh); this.vm.hands = 0;
      // t77: Vanguard troops hold the gun from their own sprite / world model (rifle, SMG, battle rifle, Aegis Beam);
      // Raider gunners get the pintle MG / rotary, Scorpion commanders the turret roof + main gun.
      const vgName = unitVmGlb(o.data.id, this.g.unitTier(o.data.id)), meta = vgName ? UNIT_VM[vgName] : undefined;
      let vg: THREE.Group | null = null;
      if (vgName && meta) {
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
        const rh = hand(sleeve); rh.scale.setScalar(0.9); at(rh, 0.035, mz.y - 0.1, pistol ? 0.02 : L * 0.17); rh.rotation.set(-1.0, 0.15, 0.3); g.add(rh);
        this.vm.tex.glove++;
        if (!pistol) { const lh = hand(sleeve); lh.scale.setScalar(0.9); at(lh, gm.userData.textured ? -0.012 : -0.035, mz.y - 0.095, -L * 0.2); lh.rotation.set(-0.55, -0.25, -0.45); g.add(lh); this.vm.hands = 2; } else this.vm.hands = 1;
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
    this.wormSwarm = new WormSwarm3D(this.scene, this.touch || this.vm.quality === 'low');
    // troops: capsule body + helmet visor (t64: cloth-tint material so distant troops still read textured)
    const ub = new THREE.CapsuleGeometry(0.32, 0.9, 4, 10).translate(0, 0.78, 0), uh = new THREE.BoxGeometry(0.34, 0.14, 0.22).translate(0.2, 1.4, 0);
    const shoulder = new THREE.BoxGeometry(0.7, 0.18, 0.35).translate(0, 1.25, 0);
    const um = (matOf('cloth') as THREE.MeshStandardMaterial).clone(); um.vertexColors = true;
    this.unitMesh = new THREE.InstancedMesh(mergeGeometries([ub.toNonIndexed(), uh.toNonIndexed(), shoulder.toNonIndexed()])!, um, 300);
    // t67: elongated shot body (oriented along velocity) + per-instance color for kind matching
    const shotGeo = new THREE.CapsuleGeometry(0.08, 0.55, 3, 6); shotGeo.rotateZ(Math.PI / 2);
    this.shotMesh = new THREE.InstancedMesh(shotGeo, new THREE.MeshBasicMaterial({ vertexColors: true }), 500);
    this.shotMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(500 * 3), 3);
    this.bitMesh = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.16), new THREE.MeshBasicMaterial(), 500);
    for (const m of [this.bloonMesh, this.bugMesh, this.unitMesh, this.bitMesh]) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3), 3);
    // t45 acid: glowing green vial / jet / canister bodies + flat corrosive puddles
    this.acidMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 8), new THREE.MeshBasicMaterial({ color: 0x8cff3a }), 200);
    this.poolMesh = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x7ee02c, transparent: true, opacity: 0.6, depthWrite: false }), 48);
    for (const m of [this.acidMesh, this.poolMesh]) { m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    for (const m of [this.bloonMesh, this.bugMesh, this.unitMesh, this.shotMesh, this.bitMesh]) { m.count = 0; m.frustumCulled = false; this.scene.add(m); }
    // t71: swap procedural bloon/bug geos for Blender GLBs when ready (keep pools usable immediately)
    void this.upgradeEnemyGlbs();
    if (this.vm.quality !== 'low') void import('./fpphys').then(async (m) => {
      if (!this.alive || this.vm.quality === 'low') return;
      const g = this.g, S2 = S;
      const ph = new m.FpPhysics({
        scene: this.scene, low: false,
        ground: (x, z) => standH(g.map, x / S2, z / S2),
        solids: () => {
          const out: { x: number; z: number; hx: number; hz: number; h: number; yaw: number }[] = [];
          const bb = (P: [number, number][]) => { const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]); return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) }; };
          for (const b of g.map.blocks ?? []) {
            const P = (b.kind === 'pavilion' ? b.rect : b.poly) as [number, number][];
            if (b.kind === 'ruin' || b.kind === 'magazine') {
              for (let i = 0; i < P.length; i++) { const a = P[i], c = P[(i + 1) % P.length]; const len = Math.hypot(c[0] - a[0], c[1] - a[1]) * S2; out.push({ x: ((a[0] + c[0]) / 2) * S2, z: ((a[1] + c[1]) / 2) * S2, hx: len / 2, hz: 0.4, h: Math.max(1.2, b.h || 2), yaw: -Math.atan2(c[1] - a[1], c[0] - a[0]) }); }
              if (b.kind === 'magazine' && b.core) { const q = bb(b.core); out.push({ x: ((q.x0 + q.x1) / 2) * S2, z: ((q.y0 + q.y1) / 2) * S2, hx: ((q.x1 - q.x0) / 2) * S2, hz: ((q.y1 - q.y0) / 2) * S2, h: Math.max(2, b.h || 3), yaw: 0 }); }
            } else if (b.kind === 'pavilion') { const q = bb(P); out.push({ x: ((q.x0 + q.x1) / 2) * S2, z: ((q.y0 + q.y1) / 2) * S2, hx: ((q.x1 - q.x0) / 2) * S2, hz: ((q.y1 - q.y0) / 2) * S2, h: 0.3, yaw: 0 }); }
            else { const q = bb((b.core ?? P) as [number, number][]); out.push({ x: ((q.x0 + q.x1) / 2) * S2, z: ((q.y0 + q.y1) / 2) * S2, hx: ((q.x1 - q.x0) / 2) * S2, hz: ((q.y1 - q.y0) / 2) * S2, h: Math.max(2, b.h || 3), yaw: 0 }); }
          }
          for (const b of g.buildings) if (b.alive) { const h = b.isHQ ? 3 : 1.7; out.push({ x: b.x * S2, z: b.y * S2, hx: h, hz: h, h: b.isHQ ? 4 : 2.4, yaw: 0 }); }
          for (const o of g.obstacles) if (o.alive && o.kind === 'rock') out.push({ x: o.x * S2, z: o.y * S2, hx: 2, hz: 2, h: 1.8, yaw: 0 });
          return out;
        },
      });
      await ph.init(); if (!this.alive) { ph.dispose(); return; }
      this.phys = ph; this.physFeel = m.VehicleFeel;
    }).catch((e) => console.warn('[possess] rapier', e));
    this.deathParts = new FpDeaths(this.scene, this.touch || this.vm.quality === 'low' ? DEATH_TUNE.caps3d[1] : DEATH_TUNE.caps3d[0]);
    // t67: more tracers for rail/laser/beacon + other towers firing nearby
    const tm = new THREE.LineBasicMaterial({ color: 0xfff0a0, transparent: true, depthWrite: false });
    for (let i = 0; i < 48; i++) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]), tm.clone());
      line.visible = false; line.frustumCulled = false; this.scene.add(line);
      this.tracers.push({ line, life: 0 });
    }
  }
  /** t76: load each enemy's own Blender GLB. Common bloons/bugs -> instanced multi-material sets; bosses/blimps/flyer -> clone templates. */
  private async upgradeEnemyGlbs() {
    const isBossType = (id: string) => id === 'moab' || id === 'gargoyle' || id === 'bile_titan' || id.startsWith('boss_');
    await Promise.all(Object.entries(ENEMY_GLB).map(async ([id, glb]) => {
      try {
        if (isBossType(id)) {
          const tpl = await loadGlbClone(glb); if (!this.alive) return;
          this.bossTpl.set(id, tpl);
        } else {
          const sk = this.night ? UNDEAD[id] : undefined;
          const raw = await loadGlbParts(sk ? sk.glb : glb); if (!this.alive || !raw.length) return;
          const ud = sk ? undeadParts(raw, sk) : null, parts = ud ? ud.parts : raw;
          const cap = glb.startsWith('bloon_') ? 200 : 300;
          const gait = sk ? 'biped' : WALK_GLB[glb], box = gait ? walkBox(parts.map((p) => p.geometry)) : null;
          const walk = gait ? new THREE.InstancedBufferAttribute(new Float32Array(cap), 1) : undefined;
          const meshes = parts.map((p) => {
            if (walk) p.geometry.setAttribute('aWalk', walk);
            const im = new THREE.InstancedMesh(p.geometry, gait ? walkMaterial(p.material as THREE.Material, box!, gait === 'biped') : p.material, cap); im.count = 0; im.frustumCulled = false; im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); this.scene.add(im); return im;
          });
          let eyes: THREE.InstancedMesh | undefined;
          if (ud) { eyes = new THREE.InstancedMesh(ud.eyes, eyeMaterial(), cap); eyes.count = 0; eyes.frustumCulled = false; this.scene.add(eyes); }
          this.enemySets.set(id, { parts: meshes, n: 0, cap, glb: sk ? sk.glb : glb, walk, biped: gait === 'biped', skin: ud && sk ? { scale: ud.scale, lean: sk.lean, wide: sk.wide ?? 1 } : undefined, eyes });
          if (sk) this.vm.undead = (this.vm.undead ?? 0) + 1;
          if (gait) this.vm.walk.sets++;
        }
        this.vm.towers3d['glb_' + glb] = 1;
      } catch (err) { console.warn('glb enemy', glb, err); }
    }));
  }
  /** t77: lazily load one Vanguard troop GLB (infantry -> instanced parts, vehicles -> clone template). */
  private requestUnitGlb(glb: string, vehicle: boolean) {
    if (this.unitGlbReq.has(glb)) return; this.unitGlbReq.add(glb);
    void (async () => {
      try {
        if (vehicle) {
          const tpl = await loadGlbClone(glb); if (!this.alive) return;
          tpl.traverse((x) => { x.castShadow = true; }); this.vehTpl.set(glb, tpl);
        } else {
          const parts = await loadGlbParts(glb); if (!this.alive || !parts.length) return;
          const cap = 300;
          const meshes = parts.map((p) => { const im = new THREE.InstancedMesh(p.geometry, p.material, cap); im.count = 0; im.frustumCulled = false; im.castShadow = true; this.scene.add(im); return im; });
          this.troopSets.set(glb, { parts: meshes, n: 0, cap });
        }
        this.vm.unitGlbLoaded.push(glb); this.vm.towers3d['glb_' + glb] = 1;
      } catch (err) { console.warn('glb unit', glb, err); }
    })();
  }
  private bossModel(e: Enemy): THREE.Group {
    let m = this.bossModels.get(e);
    const tpl = this.bossTpl.get(e.data.id);
    if (m && (m.userData.glb || !tpl)) return m;
    if (m) { this.scene.remove(m); this.bossModels.delete(e); } // procedural placeholder -> GLB now loaded
    if (tpl) {
      m = new THREE.Group(); const c = tpl.clone(true); m.add(c); m.userData.glb = ENEMY_GLB[e.data.id];
      const gait = WALK_GLB[m.userData.glb as string];
      if (gait) { // t108: own leg-warp materials per boss (phase uniform)
        const ms: THREE.Mesh[] = []; c.updateMatrixWorld(true); c.traverse((o) => { if ((o as THREE.Mesh).isMesh) ms.push(o as THREE.Mesh); });
        const box = walkBox(ms.map((x) => x.geometry.clone().applyMatrix4(x.matrixWorld))), us: { value: number }[] = [];
        for (const x of ms) { const wm = walkMaterial(Array.isArray(x.material) ? x.material[0] : x.material, box, gait === 'biped'); x.material = wm; us.push(wm.userData.walkU); }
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
  private protoModel(id: string): THREE.Object3D {
    const root = new THREE.Group(), glb = TOWER_GLB[id];
    root.scale.setScalar(towerById(id).tiers[0].visual?.scale ?? 1);
    if (glb) void loadGlbClone(glb).then((m) => { if (!this.alive) return; m.scale.setScalar(1.15); root.add(m); });
    else { const tm = towerMesh(id, 0); if (tm) root.add(tm.root); else { root.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 10), lam(0x6d5a44)), 0, 0.25, 0)); root.add(at(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.9), lam(0x888888)), 0, 2.0, 0)); } }
    return root;
  }
  private towerModel(t: Tower) {
    let m = this.towerModels.get(t);
    if (m && m.tier !== t.tier) { this.scene.remove(m.root); this.towerModels.delete(t); m = undefined; }
    if (m) return m;
    const mid = t.data.lookId ?? t.data.id, mt = t.data.lookTier ?? t.tier; // t105 recipe towers borrow a parent's max-tier model
    if (mid === 'unsc_tank' || mid === 'unsc_heli' || mid === 'unsc_destroyer' || mid === 'unsc_beacon') {
      const root = new THREE.Group(), head = new THREE.Group(); root.add(head);
      const veh = (mid === 'unsc_tank' ? 'tank' : mid === 'unsc_heli' ? 'heli' : mid === 'unsc_destroyer' ? 'destroyer' : 'beacon') as 'tank' | 'heli' | 'destroyer' | 'beacon';
      const mm: { root: THREE.Group; head: THREE.Group; veh: typeof veh; tier: number; model: THREE.Group | undefined; base?: number } = { root, head, veh, tier: t.tier, model: undefined };
      const load = veh === 'tank' ? tank(mt) : veh === 'heli' ? heli(mt) : Promise.resolve(veh === 'destroyer' ? destroyer(mt) : beacon(mt));
      void load.then((model) => { if (!this.alive) return; model.traverse((x) => { x.castShadow = true; }); head.add(model); mm.model = model; this.vm.vehicles++; const z = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()); this.vm.size[veh] = [z.x, z.y, z.z].map((n) => +n.toFixed(2)); });
      root.userData.veh = veh; this.scene.add(root); this.towerModels.set(t, mm); return mm;
    }
    // t71: Blender hero GLB for key towers (sprite-projected); head group aims with turret
    const glbName = TOWER_GLB[mid];
    if (glbName) {
      const root = new THREE.Group(), head = new THREE.Group(); root.add(head);
      const mm: { root: THREE.Group; head: THREE.Group; veh?: undefined; tier: number; model?: THREE.Group; base?: number } = { root, head, tier: t.tier, base: 1, model: undefined };
      void loadGlbClone(glbName).then((model) => {
        if (!this.alive || !this.towerModels.get(t)) return;
        // Model stands on y=0 facing +X; put in head so aim yaw rotates the whole hero
        model.scale.setScalar(1.15);
        head.add(model); mm.model = model; this.vm.towers3d['glb_' + glbName] = (this.vm.towers3d['glb_' + glbName] ?? 0) + 1;
        const z = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
        this.vm.size[glbName] = [z.x, z.y, z.z].map((n) => +n.toFixed(2));
      });
      this.scene.add(root); this.towerModels.set(t, mm); return mm;
    }
    const tm = towerMesh(mid, mt); // t44: per-tower, per-tier procedural model (merged + cached geometry)
    if (tm) { this.vm.towers3d[tm.root.userData.tower3d] = (this.vm.towers3d[tm.root.userData.tower3d] ?? 0) + 1; this.scene.add(tm.root); m = { root: tm.root, head: tm.head, tier: t.tier, base: tm.root.scale.x }; this.towerModels.set(t, m); return m; }
    const root = new THREE.Group(), head = new THREE.Group(); root.add(at(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.5, 10), lam(0x6d5a44)), 0, 0.25, 0));
    head.add(new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.6, 0.9), lam(new THREE.Color(factionInfo(t.data.faction).color).getHex()))); head.position.y = 2.0; root.add(head);
    this.scene.add(root); m = { root, head, tier: t.tier }; this.towerModels.set(t, m); return m;
  }

  // ------------------------------------------------------------------ HUD + input
  private buildHud() {
    const o = this.obj, name = o instanceof Tower ? o.t.name : o instanceof Enemy ? ovMonster(o.data.id).name : this.ovr ? ovUnit(o.data.id).name : o.squad.data.tiers[this.g.unitTier(o.squad.data.id)].name;
    const abil = o instanceof Unit ? this.g.squadAbilities(o.squad) : [];
    const mon = o instanceof Enemy ? ovMonster(o.data.id) : null;
        this.root.insertAdjacentHTML('beforeend', `
      <div class="ps-hud">
        <div class="ps-cross" id="ps-cross"><i></i></div>
        ${this.canScope || this.g.overrun?.rounds ? '<div class="ps-scope" id="ps-scope" hidden><div class="lens"><i class="h"></i><i class="v"></i><b></b></div><span>SCOPED · ×5</span></div>' : ''}
        <div class="ps-top"><span class="ps-tag">${this.ovr ? '🪲 OVERRUN' : '👁 POSSESSED'}</span><span class="ps-chip">🌊 Wave <b id="ps-wave"></b></span>
          <span class="ps-chip">🏰 HQ <b id="ps-hq"></b><span class="ps-bar"><b id="ps-hqb"></b></span></span><span class="ps-chip">💰 <b id="ps-cash"></b></span><span class="ps-chip">🎯 <b id="ps-hits">0</b> hits</span></div>
        <div class="ps-btns"><button id="ps-bug" title="Report a bug (F8) · Reportar un error">🐞</button><button id="ps-pause" title="Pause">⏸</button><button class="ps-exit" id="ps-exit">${this.ovr ? '🗺 Tactical map (E/Tab)' : '⏏ Exit (Esc/E)'}</button></div>
        <div class="ps-me"><div class="nm">${name}</div><div class="hp"><b id="ps-hp"></b></div><div class="cd"><b id="ps-cd"></b></div>
          <small>${mon ? `${mon.blurb} · bite ${mon.bite}` : `${this.isTower ? 'Stationary turret' : this.ovr ? 'WASD move' : 'WASD move · squad follows'} · direct hits +${Math.round((MANUAL_BONUS - 1) * 100)}% dmg · ${this.ovr && !this.isTower ? 'R reload · V perks' : 'ammo ∞'}`}</small></div>
        <div class="ps-abil" id="ps-abil">${abil.map((id, i) => `<button data-ab="${id}">${ABILITIES[id].icon} ${ABILITIES[id].name}<br><small>${i === 0 ? 'Q / 1' : String(i + 1)}</small><i></i></button>`).join('')}${mon ? `<button data-bug="1">🦷 ${mon.ability}<br><small>Q / Space</small><i></i></button>` : ''}</div>
        <div class="ps-help">${mon ? 'Mouse look · click/hold: bite · WASD prowl · Q/Space: ' + mon.ability : `Mouse aim · click/hold fire${this.canScope ? ' · <b>hold Right-click / Shift: aim down scope</b>' : ''}${this.isTower ? '' : ' · WASD move · Q/1-2 abilities · F: enter/exit parked vehicle'}`}<br>${this.ovr ? `E / Tab: tactical map (place towers)${this.isTower || mon ? '' : ' · R reload · V perks'}` : 'Esc or E: back to the 2D map'} · P pause</div>
        <div class="ps-msg" id="ps-msg" hidden></div>
        <div class="ps-veh" id="ps-veh" hidden></div>
      </div>
      <canvas class="ps-mini" id="ps-mini" width="180" height="${Math.round(180 * this.g.map.height / this.g.map.width)}"></canvas>
      <div class="ps-touch" id="ps-touch" ${this.touch ? '' : 'hidden'}>${this.isTower ? '' : '<div class="ps-joy home" id="ps-joy"><i></i></div>'}<button class="ps-fire" id="ps-fire">FIRE</button></div>
      <div class="ps-pause" id="ps-pause-ov" hidden><div class="panel"><h2>⏸ Paused</h2><div class="row"><button class="btn primary" id="ps-resume">▶ Resume</button><button class="btn" id="ps-pexit">${this.ovr ? '🗺 Tactical map' : '⏏ Exit first-person'}</button></div></div></div>`);
    this.root.querySelector<HTMLElement>('#ps-bug')!.onclick = (e) => { e.stopPropagation(); void import('../ui/BugReport').then((m) => m.openBugReport()); };
    for (const id of ['cross', 'wave', 'hq', 'hqb', 'cash', 'hits', 'hp', 'cd', 'abil', 'msg', 'pause-ov', 'joy', 'fire', 'veh']) this.el[id] = this.root.querySelector('#ps-' + id) as HTMLElement;
    if (this.g.overrun?.rounds) {
      const hud = this.root.querySelector('.ps-hud')!;
      hud.insertAdjacentHTML('beforeend','<button hidden class="ps-trade" id="ps-trade"></button><button class="ps-begin" id="ps-begin">Start R1 · G</button><button hidden class="ps-zoom" id="ps-zoom">Scope</button>');
      const begin = this.el.begin = this.root.querySelector<HTMLButtonElement>('#ps-begin')!;
      begin.textContent = this.touch ? 'Start R1' : 'Start R1 · G';
      begin.onclick = () => this.g.overrun?.rounds?.begin();
      for (const id of ['trade','zoom']) {
        const b = this.el[id] = this.root.querySelector<HTMLButtonElement>('#ps-'+id)!;
        b.onpointerdown = e => e.stopPropagation();
        b.onclick = () => id === 'trade' ? this.trade() : this.setAds(!this.ads);
      }
    }
    this.mini = this.root.querySelector('#ps-mini') as HTMLCanvasElement; this.miniImg.src = assetUrl(this.g.map.image);
  }
  private setPause(on: boolean) { const g = this.g; if (g.netPause) g.netPause(on); else g.paused = on; }
  private bindInput() {
    const cv = this.renderer.domElement, $ = (id: string) => this.root.querySelector('#ps-' + id) as HTMLElement;
    $('exit').onclick = $('pexit').onclick = () => this.exit();
    $('pause').onclick = () => this.setPause(true);
    $('resume').onclick = () => { this.setPause(false); if (!this.touch) void cv.requestPointerLock?.(); };
    for (const id of ['exit', 'pause']) $(id).onpointerdown = (e) => e.stopPropagation();
    this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => { b.onpointerdown = (e) => e.stopPropagation(); b.onclick = () => b.dataset.bug ? this.bugAbility() : this.ability(b.dataset.ab as AbilityId); });
    cv.addEventListener('wheel', (e) => { if (this.build?.active) { e.preventDefault(); this.build.cycle(e.deltaY > 0 ? 1 : -1); } }, { passive: false });
    cv.addEventListener('mousedown', (e) => {
      if (this.build?.active && !this.touch) {
        if (e.button === 2) this.build.toggle(false);
        else if (e.button === 0) { if (!this.locked) void cv.requestPointerLock?.(); else this.build.confirm(e.shiftKey); }
        return;
      }
      if (!this.touch && e.button === 2) { this.setAds(true); return; }
      if (this.touch || e.button !== 0) return;
      if (!this.locked) { void cv.requestPointerLock?.(); }
      this.firing = true;
    });
    addEventListener('mouseup', this.onUp);
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', this.onLock);
    addEventListener('mousemove', this.onMouse);
    addEventListener('keydown', this.onKey, true); addEventListener('keyup', this.onKeyUp, true);
    // touch: left 40% = move stick (troops), elsewhere = look drag; FIRE button
    const tl = $('touch');
    tl.addEventListener('pointerdown', (e) => {
      if (!this.isTower && e.clientX < innerWidth * 0.4 && this.joy.id < 0 && this.el.joy) { this.joy = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 }; this.el.joy.classList.remove('home'); Object.assign(this.el.joy.style, { display: 'block', left: e.clientX - 60 + 'px', top: e.clientY - 60 + 'px' }); }
      else if (this.lookId < 0) { this.lookId = e.pointerId; this.lookX = e.clientX; this.lookY = e.clientY; }
    });
    tl.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.joy.id) {
        let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy; const L = Math.hypot(dx, dy); if (L > 50) { dx *= 50 / L; dy *= 50 / L; }
        this.joy.x = dx / 50; this.joy.y = dy / 50; (this.el.joy.firstElementChild as HTMLElement).style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === this.lookId) { this.look((e.clientX - this.lookX) * 2.2, (e.clientY - this.lookY) * 2.2); this.lookX = e.clientX; this.lookY = e.clientY; }
    });
    const up = (e: PointerEvent) => { if (e.pointerId === this.joy.id) { this.joy.id = -1; this.joy.x = this.joy.y = 0; this.el.joy.removeAttribute('style'); this.el.joy.classList.add('home'); (this.el.joy.firstElementChild as HTMLElement).style.transform = ''; } if (e.pointerId === this.lookId) this.lookId = -1; };
    tl.addEventListener('pointerup', up); tl.addEventListener('pointercancel', up);
    const fire = this.el.fire;
    fire.addEventListener('pointerdown', (e) => { e.stopPropagation(); this.firing = true; });
    fire.addEventListener('pointerup', () => { this.firing = false; }); fire.addEventListener('pointercancel', () => { this.firing = false; });
    pad.fp = (s, dt) => this.padInput(s, dt);
  }
  // ------------------------------------------------------------------ controller
  private padMove = { x: 0, y: 0 }; private padFire = false; private padAds = false;
  private padInput(s: PadState, dt: number): string {
    if (!this.alive) return '';
    const curve = (v: number) => Math.sign(v) * Math.pow(Math.abs(v), 1.7);
    const assist = this.ctl.target ? 0.55 : 1;
    const px = (2.9 / 0.0022) * dt * assist;
    if (s.rx || s.ry) this.look(curve(s.rx) * px, curve(s.ry) * px * 0.75);
    this.padMove.x = this.isTower ? 0 : s.lx; this.padMove.y = this.isTower ? 0 : s.ly;
    this.padFire = s.rt > 0.35;
    const ads = s.lt > 0.35; if (ads !== this.padAds) { this.padAds = ads; this.setAds(ads); }
    if (this.build && s.pressed(BTN.BACK)) { if (!this.build.toggle()) { this.g.toast('Only survivors on foot can build', '#ff8a7a'); this.g.sfx('error'); } }
    if (this.build?.active) {
      this.padFire = false;
      if (s.pressed(BTN.LB)) this.build.cycle(-1); if (s.pressed(BTN.RB)) this.build.cycle(1);
      if (s.pressed(BTN.RT) || s.pressed(BTN.A)) this.build.confirm();
      if (s.pressed(BTN.B)) this.build.toggle(false);
      if (s.pressed(BTN.START)) this.setPause(true);
      return 'LB/RB Pick · RT/Ⓐ Place · Ⓑ Cancel';
    }
    const ph = this.perkKit?.pad(s); if (ph != null) { this.padFire = false; return ph; } // LB perks · RB reload (the shop owns the pad while open)
    if (s.pressed(BTN.B)) { this.exit(); return ''; }
    if (s.pressed(BTN.START)) { this.setPause(true); return ''; }
    if (s.pressed(BTN.Y) && !this.interact()) this.toggleVehicle();
    if (this.isBug) { if (s.pressed(BTN.A) || s.pressed(BTN.X)) this.bugAbility(); return 'RT Bite · Ⓐ Ability · Ⓑ Tactical map · ☰ Pause'; }
    if (!this.isTower) {
      const ab = this.g.squadAbilities((this.obj as Unit).squad);
      const order = [BTN.A, BTN.X, BTN.UP, BTN.RIGHT, BTN.DOWN, BTN.LEFT];
      order.forEach((b, i) => { if (s.pressed(b) && ab[i]) this.ability(ab[i]); });
      return `RT Fire · Ⓐ/Ⓧ/✚ Abilities${ab.length ? ` (${ab.length})` : ''} · Ⓨ Vehicle${this.perkKit ? ' · RB Reload · LB Perks' : ''} · Ⓑ Exit · ☰ Pause`;
    }
    return `RT Fire${this.canScope ? ' · LT Scope' : ''} · Ⓡ Aim · Ⓑ Exit · ☰ Pause`;
  }
  private onUp = (e?: MouseEvent) => { if (e && e.button === 2) { this.setAds(false); return; } this.firing = false; };
  // t74: Marksman Scout aim-down-scope (hold RMB or Shift): FOV zoom, slower look, scope sight picture
  get canScope(): boolean { return this.kit?.weapon === "sniper_monkey" || this.obj instanceof Tower && this.obj.data.id === 'sniper_monkey'; }
  ads = false; adsK = 0;
  setAds(on: boolean) { const was = this.ads; this.ads = on && this.canScope && this.alive; if (this.ads && !was) this.g.fpAudio?.shot('scope'); }
  private updateAds(dt: number) {
    const k = Math.max(0, Math.min(1, this.adsK + (this.ads ? 1 : -1) * dt * 7));
    if (k === this.adsK) return; this.adsK = k;
    this.camera.fov = 70 + (ADS_FOV - 70) * k; this.camera.updateProjectionMatrix();
    this.gun.visible = k < 0.55;
    const sc = this.root.querySelector<HTMLElement>('#ps-scope'); if (sc) { sc.hidden = k < 0.55; }
    this.el.cross.style.display = k >= 0.55 ? 'none' : '';
  }
  private onLock = () => { this.locked = document.pointerLockElement === this.renderer.domElement; if (!this.locked) { this.firing = false; this.setAds(false); } };
  private onMouse = (e: MouseEvent) => { if (this.locked && !this.g.paused) this.look(e.movementX, e.movementY); };
  private look(dx: number, dy: number) {
    const sens = 1 - 0.78 * this.adsK; dx *= sens; dy *= sens; // t74: slower look while scoped
    this.yaw -= dx * 0.0022;
    // towers: turret pitch limits (can't look straight up/down); troops: wider head range
    const [lo, hi] = this.isTower ? [-0.85, 0.45] : [-1.2, 1.2];
    this.pitch = Math.max(lo, Math.min(hi, this.pitch - dy * 0.0022));
  }
  private onKey = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement)?.closest?.('input,textarea,#bug-report,.br-overlay')) return;
    const k = e.key.toLowerCase();
    if (k === 'shift' && this.canScope) this.setAds(true);
    e.stopImmediatePropagation(); // the 2D game's hotkeys (WASD pan, Space, Q...) don't apply while possessed
    if (!this.build?.active && this.perkKit?.key(k, e.repeat)) return; // V perks (and the shop's own keys while it is open)
    if (k === 'escape' && this.build?.active) { this.build.toggle(false); return; }
    if (k === 'b' && this.build && !e.repeat) { if (!this.build.toggle()) { this.g.toast((this.obj instanceof Unit && !!this.obj.data.vehicle) ? 'Step out of the vehicle to build' : 'Only survivors can build', '#ff8a7a'); this.g.sfx('error'); } return; }
    if (this.build?.active && /^[1-9]$/.test(k)) { this.build.select(+k - 1); return; }
    if (k === 'escape' || k === 'e' || (this.ovr && k === 'tab')) { if (k === 'tab') e.preventDefault(); if (!e.repeat) this.exit(); return; }
    if (k === 'p') { this.setPause(!this.g.paused); return; }
    if (k === 'g' && !e.repeat) this.g.overrun?.rounds?.begin();
    if (k === 'r' && !e.repeat) { if (this.kit && this.obj instanceof Unit && this.kit.near(this.obj)) this.trade(); else this.perkKit?.reload(); }
    if (k === 'f' && !e.repeat) { if (!this.interact()) this.toggleVehicle(); return; }
    this.keys.add(k);
    if (k === ' ') e.preventDefault();
    if (this.isBug) { if ((k === 'q' || k === ' ') && !e.repeat) this.bugAbility(); }
    else if (!this.isTower) { const ab = this.g.squadAbilities((this.obj as Unit).squad); const i = k === 'q' ? 0 : /^[1-9]$/.test(k) ? +k - 1 : -1; if (i >= 0 && ab[i]) this.ability(ab[i]); }
  };
  private onKeyUp = (e: KeyboardEvent) => { if (e.key === 'Shift') this.setAds(false); this.keys.delete(e.key.toLowerCase()); e.stopImmediatePropagation(); };
  /** t78: turned monster ability (Pounce / Charge / Skitter / Spawn brood) — counted press, applied by the host. */

  private interact(): boolean {
    const ov = this.g.overrun as unknown as { interact?: () => boolean } | null;
    return !!ov?.interact?.();
  }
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
  private assistReach(d: THREE.Vector3, range: number) {
    const e = this.ray.ray.origin, hz = Math.hypot(d.x, d.z), lim = Math.min(range, this.wall ? this.wall.dist : Infinity);
    for (let t = 1; t <= lim; t += 1) {
      const x = (e.x + d.x * t) / S, z = (e.z + d.z * t) / S, above = e.y + d.y * t - standH(this.g.map, x, z);
      if (above < -0.2 || above > 3.2) return (t * hz) / S;
    }
    return (lim * hz) / S;
  }
  private syncStations(dt: number) {
    const ov = this.g.overrun as unknown as { stations?: { id: string; x: number; y: number }[]; stationLabel?: (id: string) => { name: string; icon: string; color: string; price: string; kind: string } } | null;
    const list = ov?.stations ?? [];
    const sig = (this.fort ? 'F' : '') + list.map((s) => `${s.id}@${s.x},${s.y}:${ov?.stationLabel?.(s.id)?.price ?? ''}`).join('|');
    if (sig !== this.stSig) {
      this.stSig = sig;
      if (this.stGrp) { this.scene.remove(this.stGrp); this.stGrp.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
      this.stGrp = null;
      if (list.length) {
        const grp = new THREE.Group(); grp.name = 'ov-stations';
        for (const st of list) {
          const lb = ov?.stationLabel?.(st.id); if (!lb || lb.kind === 'gate') continue;
          const col = new THREE.Color(lb.color), gy = standH(this.g.map, st.x, st.y);
          const one = new THREE.Group(); one.position.set(st.x * S, gy, st.y * S);
          const base = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.7, 1.0, 20), new THREE.MeshStandardMaterial({ color: 0x232a33, roughness: 0.6, metalness: 0.5 })); base.position.y = 0.5;
          const rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.06, 8, 32), new THREE.MeshBasicMaterial({ color: col })); rim.rotation.x = -Math.PI / 2; rim.position.y = 1.02;
          const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 0.3 })); gem.position.y = 1.65; gem.name = 'gem';
          const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.62, 7, 20, 1, true), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide, fog: false })); glow.position.y = 3.5;
          const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const c = cv.getContext('2d')!;
          c.fillStyle = 'rgba(10,14,20,0.82)'; c.beginPath(); c.roundRect?.(4, 4, 504, 120, 22); c.fill(); c.strokeStyle = lb.color; c.lineWidth = 5; c.stroke();
          c.fillStyle = '#fff'; c.font = 'bold 46px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(lb.name, 256, 46);
          c.fillStyle = lb.color; c.font = 'bold 36px sans-serif'; c.fillText(lb.price, 256, 96);
          const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
          const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: true, transparent: true })); label.scale.set(3.4, 0.85, 1); label.position.y = 2.9;
          one.add(base, rim, gem, glow, label); grp.add(one);
        }
        this.scene.add(grp); this.stGrp = grp;
      }
    }
    if (this.stGrp) {
      const t = performance.now() / 1000, cp = this.camera.position;
      for (const one of this.stGrp.children) one.visible = Math.hypot(one.position.x - cp.x, one.position.z - cp.z) > 0.9;
      this.stGrp.traverse((o) => { if (o.name === 'gem') { o.rotation.y += dt * 1.6; o.position.y = 1.65 + Math.sin(t * 2 + o.parent!.position.x) * 0.08; } });
    }
  }
  private syncGates(dt: number) {
    const ov = this.g.overrun as unknown as { closedGates?: () => { id: string; a: [number, number]; b: [number, number] }[]; stationLabel?: (id: string) => { name: string; price: string; color: string } | undefined } | null;
    const list = ov?.closedGates?.() ?? [];
    const sig = (this.fort ? 'F' : '') + list.map((g) => g.id + ':' + (ov?.stationLabel?.(g.id)?.price ?? '')).join('|');
    if (sig !== this.gtSig) {
      const old = new Map((this.gtGrp?.children ?? []).map((o) => [o.name, o]));
      this.gtSig = sig;
      if (!this.gtGrp) { this.gtGrp = new THREE.Group(); this.gtGrp.name = 'ov-gates'; this.scene.add(this.gtGrp); }
      for (const [id, o] of old) if (!list.some((g) => 'gate:' + g.id === id)) { this.gtFall.push({ o, t: 0 }); o.name = ''; this.burst(o.position.x, o.position.y + 1, o.position.z, 0xd8c8a0, 14); }
      const wood = new THREE.MeshStandardMaterial({ color: 0x6e4b2c, roughness: 0.92 }), dark = new THREE.MeshStandardMaterial({ color: 0x4a3220, roughness: 0.95 });
      const iron = new THREE.MeshStandardMaterial({ color: 0x2c2c2e, roughness: 0.55, metalness: 0.7 });
      for (const gt of list) {
        const key = 'gate:' + gt.id, prev = old.get(key);
        if (prev) { this.gtGrp.remove(prev); prev.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); }); }
        const lb = ov?.stationLabel?.(gt.id);
        const ax = gt.a[0] * S, az = gt.a[1] * S, bx = gt.b[0] * S, bz = gt.b[1] * S, L = Math.hypot(bx - ax, bz - az) + 0.6;
        const mids = [0.35, 0.5, 0.65].map((t) => standH(this.g.map, gt.a[0] + (gt.b[0] - gt.a[0]) * t, gt.a[1] + (gt.b[1] - gt.a[1]) * t)).sort((p, q) => p - q), base = mids[1];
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
  bugAbility() { if (this.isBug) { this.abN++; logEvent('possess: monster ability'); } }
  /** t80: F — climb into the parked Raider / Scorpion you stand next to, or step out of the one you drive. */
  toggleVehicle(): boolean {
    const o = this.obj; if (!(o instanceof Unit) || !o.alive) return false;
    const ok = this.g.toggleVehicle(o) as boolean | undefined;
    logEvent('possess: vehicle ' + (o.data.vehicle ? 'enter ' : 'exit ') + o.data.id);
    return ok !== false;
  }
  private ability(id: AbilityId) { if (this.obj instanceof Unit && this.g.useAbility(this.obj.squad, id)) logEvent('possess: ability ' + id); }
  private resize = () => { const w = innerWidth, h = innerHeight; this.renderer.setSize(w, h, false); this.composer?.setPixelRatio(this.pr); this.composer?.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); };

  // ------------------------------------------------------------------ per-frame
  private last0 = performance.now(); private composer: EffectComposer | null = null; private bloom: UnrealBloomPass | null = null; private ao: N8AOPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null; private floraGrp: THREE.Group | null = null; private lodT = 0;
  /** t51 post: two render passes (world, then viewmodel over cleared depth) + half-res bloom + ACES output. High quality only. */
  private buildPost() {
    if (this.vm.quality !== 'high') return;
    const c = this.camera, scene = this.scene;
    const world = new RenderPass(scene, c);
    const vm = new RenderPass(scene, c); vm.clear = false; vm.clearDepth = true;
    const wr = world.render.bind(world), vr = vm.render.bind(vm);
    world.render = (...a: Parameters<RenderPass['render']>) => { c.layers.set(0); wr(...a); };
    vm.render = (...a: Parameters<RenderPass['render']>) => { const bg = scene.background; scene.background = null; c.layers.set(1); vr(...a); c.layers.set(0); scene.background = bg; };
    const comp = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: this.touch ? 0 : 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.35, 0.92);
    if (new URLSearchParams(location.search).get('ao') !== '0') {
      try {
        const ao = new N8AOPass(scene, c, innerWidth, innerHeight), cf = ao.configuration;
        ao.setQualityMode('Medium'); cf.halfRes = true; cf.gammaCorrection = false;
        cf.aoRadius = 2.0; cf.distanceFalloff = 1.0; cf.intensity = 2.2;
        ao.beautyRenderTarget.samples = this.touch ? 0 : 4;
        const ar = ao.render.bind(ao);
        ao.render = (...a: Parameters<N8AOPass['render']>) => { c.layers.set(0); ar(...a); };
        this.ao = ao; comp.addPass(ao);
      } catch { comp.addPass(world); }
    } else comp.addPass(world);
    comp.addPass(vm); comp.addPass(this.bloom); comp.addPass(new OutputPass());
    this.composer = comp;
  }
  private pinQ = false;
  /** Slow frames even without bloom: no HDRI env, no sun shadows, Lambert plants. */
  private dropToLow() {
    this.vm.quality = 'low'; setMatQuality(0); this.scene.environment = null; this.sun.castShadow = false; this.renderer.shadowMap.enabled = false; this.ocean?.setMode('low'); (this.clouds?.userData.setLow as (() => void) | undefined)?.();
    (this.floraGrp?.userData.setDetail as ((d: number) => void) | undefined)?.(0);
    this.scene.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m) m.needsUpdate = true; });
    console.info('[possess] slow frames: low quality');
  }
  private dropPost() {
    if (!this.composer) return; this.ao?.dispose(); this.ao = null; this.composer.dispose(); this.composer = null; this.bloom = null; this.vm.quality = 'medium'; setMatQuality(1); this.ocean?.setMode('medium');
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
    this.sun.position.copy(f).addScaledVector(this.sunDir, 80); this.sun.target.position.copy(f); this.sun.target.updateMatrixWorld();
  }
  private loop = (now: number) => {
    if (!this.alive) return;
    const dt = Math.min(0.1, (now - this.last) / 1000); this.last = now;
    groundTime.value += dt; this.war?.update(dt, this.camera); this.ocean?.update(dt); if (this.ocean) WET.time.value = this.ocean.mat.uniforms.uTime.value as number;
    if (this.spray) { const cr = this.g.fpAudio?.crashes?.(); this.spray.update(this.g.paused ? 0 : dt, this.camera, this.renderer.domElement.height, this.g.paused ? -1 : (cr ?? -1)); }
    this.fpsAcc += Math.min(1, (now - this.last0) / 1000); this.last0 = now; this.fpsN++; if (this.fpsAcc >= 0.5) { this.fps = this.fpsN / this.fpsAcc; this.fpsAcc = 0; this.fpsN = 0; this.governor(); }
    if (!this.tick(dt)) return;
    if (this.ctxLost) { this.raf = requestAnimationFrame(this.loop); return; }
    // two passes: world, then the viewmodel (layer 1) over a cleared depth buffer so walls never clip the gun/hands
    this.lodT -= dt; if (this.lodT <= 0 && this.floraGrp) { this.lodT = 0.12; (this.floraGrp.userData.updateLod as (c: THREE.Camera) => void)(this.camera); }
    const r = this.renderer, c = this.camera;
    if (this.composer && this.bloom) {
      // high quality: world + viewmodel render passes -> light bloom (off with '⚡ Reduce flashing') -> ACES/sRGB output
      this.bloom.enabled = !this.g.reduceFlash; this.composer.render(dt);
    } else {
      c.layers.set(0); r.autoClear = true; r.render(this.scene, c);
      const bg = this.scene.background; this.scene.background = null;
      c.layers.set(1); r.autoClear = false; r.clearDepth(); r.render(this.scene, c); c.layers.set(0); this.scene.background = bg;
    }
    if (this.fineMesh && this.fineOk == null) this.checkFine();
    this.raf = requestAnimationFrame(this.loop);
  };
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
  private governor() {
    if (this.fps < 45) this.slow++; else this.slow = Math.max(0, this.slow - 1);
    if (!this.pinQ && this.slow >= 3 && this.fps < 24 && this.vm.quality !== 'low') { if (this.composer) this.dropPost(); else this.dropToLow(); this.slow = 0; return; }
    if (this.slow >= 3 && this.pr > 0.6) { this.pr = Math.max(0.6, this.pr - 0.25); this.renderer.setPixelRatio(this.pr); this.resize(); this.slow = 0; }
  }
  /** Eye point (metres) of the possessed entity. */
  private eye(): THREE.Vector3 {
    const o = this.obj;
    const gh = standH(this.g.map, o.x, o.y);
    if (o instanceof Enemy) return this.v.set(o.x * S, gh + this.bugEye, o.y * S);
    if (o instanceof Tower) return this.v.set(o.x * S, gh + (o.data.id === 'unsc_tank' ? 3.4 : o.data.id === 'unsc_heli' ? 7.6 + Math.sin(performance.now() / 640) * 0.15 : o.data.id === 'unsc_destroyer' ? 4.2 : o.data.id === 'unsc_beacon' ? 9.5 + o.tier * 0.4 : 2.7 + o.tier * 0.15), o.y * S);
    return this.v.set(o.x * S, gh + (o.data.id === 'scorpion' ? 3.3 : o.data.vehicle ? 2.4 : 1.65), o.y * S);
  }
  /** Returns false once possession ended. */
  tick(dt: number): boolean {
    const g = this.g, o = this.obj;
    if (!o.alive || g.state !== 'playing' || (o.possessedBy >= 0 && o.possessedBy !== g.localPid && g.net !== 'solo')) { this.exit(o.alive ? undefined : this.ovr ? undefined : `${this.isTower ? 'Tower' : 'Troop'} lost — back to the map`); return false; }
    if (g.speed !== 1) g.speed = 1;
    // camera
    const eye = this.eye(); this.camera.position.copy(eye); this.camera.rotation.set(this.pitch, this.yaw, 0);
    this.sky.position.copy(eye); this.placeSun(eye); (this.clouds?.userData.tick as ((dt: number) => void) | undefined)?.(dt);
    // crosshair ray -> enemy under the crosshair (manual direct hit) / aim point on the ground
    this.ray.setFromCamera(new THREE.Vector2(0, 0), this.camera);
    let best: Enemy | null = null, bt = Infinity;
    const range = this.rangePx() * S * 1.3;
    for (const e of this.isBug ? [] : g.enemies) {
      if (!e.alive || e === o) continue;
      const c = this.v2.set(e.x * S, this.ey(e), e.y * S), r = enemyR(e) * (e.data.boss || e.data.id === 'moab' ? 2.2 : 1.25);
      const t = c.clone().sub(this.ray.ray.origin).dot(this.ray.ray.direction);
      if (t <= 0 || t > range + r || t >= bt) continue;
      if (this.ray.ray.distanceSqToPoint(c) < r * r) { bt = t; best = e; }
    }
    const d = this.ray.ray.direction;
    this.occl.pump(this.locked || pad.active ? 4 : 8);
    const wall = this.isBug ? null : this.occl.hit(this.ray.ray.origin, d, range + 3); this.wall = wall;
    if (best && wall && wall.dist < bt - enemyR(best) * 0.6 - 0.3) { best = null; this.wallBlocks++; }
    else if (best && !this.inSight(best)) { best = null; this.wallBlocks++; }
    // Breakwater rifles follow the reticle. Do not acquire through lidar ridges.
    if (best && this.kit) {
      for (let m = .5; m < bt-.35; m += .5) {
        if (standH(g.map,(eye.x+d.x*m)/S,(eye.z+d.z*m)/S) > eye.y+d.y*m) {
          best = null; break;
        }
      }
    }
    let aim = Math.atan2(d.z, d.x);
    if (best) aim = Math.atan2(best.y - o.y, best.x - o.x);
    else if (d.y < -0.02) { const t = -(eye.y - standH(g.map, o.x, o.y)) / d.y; aim = Math.atan2(eye.z + d.z * t - o.y * S, eye.x + d.x * t - o.x * S); }
    this.el.cross.classList.toggle('on', !!best || (o instanceof Enemy && !!this.g.overrun?.prey?.(o, aim)));
    if (this.build?.active && !g.paused) this.build.update(this.ray.ray, dt, this.wall?.dist);
    // movement (troops): camera-relative WASD / stick -> world axes (map px)
    let fx = 0, sx = 0;
    if (!this.isTower) {
      if (this.keys.has('w') || this.keys.has('arrowup')) fx += 1; if (this.keys.has('s') || this.keys.has('arrowdown')) fx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) sx += 1; if (this.keys.has('a') || this.keys.has('arrowleft')) sx -= 1;
      fx -= this.joy.y; sx += this.joy.x;
      fx -= this.padMove.y; sx += this.padMove.x;
    }
    const fwx = -Math.sin(this.yaw), fwz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
    const ctl: ManualCtl = { ...(this.wall ? { reach: (this.wall.dist * Math.hypot(d.x, d.z)) / S } : {}), ...(this.isBug ? {} : { assist: this.assistReach(d, range) }), aim, fire: (this.firing || this.padFire) && !g.paused && !this.build?.active && (this.perkKit?.canFire() ?? true), target: best, mx: fwx * fx + rx * sx, my: fwz * fx + rz * sx, ...(this.isBug ? { ab: this.abN } : {}) };
    // host / solo: write straight into the sim every frame; co-op client: send ~15 Hz (+ instantly on trigger changes)
    this.sendT -= dt;
    if (g.net !== 'client' || this.sendT <= 0 || ctl.fire !== this.sentFire || this.abN !== this.sentAb) { this.sendT = 1 / 15; this.sentFire = ctl.fire; this.sentAb = this.abN; this.ctl = ctl; g.possessCtl(o, ctl); }
    else if (o.manual) { o.manual.aim = aim; o.manual.mx = ctl.mx; o.manual.my = ctl.my; o.manual.target = best; } // local prediction
    // shot feedback (muzzle flash, tracer, hit marker)
    const shotNo = o instanceof Tower ? o.combat?.shotCount ?? 0 : o instanceof Enemy ? o.ov.bites : g.stats.manualShots;
    if (this.lastShot < 0) this.lastShot = shotNo;
    if (shotNo !== this.lastShot) {
      this.lastShot = shotNo; this.shots++; this.flashT = this.isBug ? 0 : 0.06; this.kick = 1; this.perkKit?.onShot();
      const ws = this.weaponSfx(); this.lastSfx = ws; g.fpAudio?.shot(ws);
      if (this.gunFx) { this.gunFx.setReduced(g.reduceFlash); this.gunFx.onShot(ws, this.adsK); }
      if (o instanceof Enemy) { if (this.g.overrun?.prey?.(o, aim)) { this.hits++; this.hitT = 0.15; g.fpAudio?.shot('hit'); } }
      else {
      const end = best ? new THREE.Vector3(best.x * S, this.ey(best), best.y * S) : eye.clone().addScaledVector(d, Math.min(range, 40));
      const pk = this.obj instanceof Tower ? (this.obj.data.projectile ?? 'bullet') : 'bullet';
      const railish = pk === 'rail' || pk === 'laser';
      this.tracer(this.flash.getWorldPosition(new THREE.Vector3()), end, SHOT_COL[pk] ?? 0xfff0a0, railish ? 0.22 : 0.1);
      this.gunRoll = (Math.random() - 0.5) * 0.05;
      // t101: hit tick from the enemy the sim actually resolved this shot against (crosshair target or hitscan ray)
      const hitE = best ?? g.manualTgt; g.manualTgt = null;
      if (hitE) { this.hits++; this.hitT = 0.15; g.fpAudio?.shot('hit'); this.killE = hitE; this.killT = 0.9; this.perkKit?.onHit(hitE); }
      }
    }
    this.hitT -= dt; this.el.cross.classList.toggle('hit', this.hitT > 0);
    // t101: kill confirm when the enemy you just hit goes down (within ~0.9 s of your hit)
    if (this.killE) { this.killT -= dt; if (!this.killE.alive) { this.kills++; g.fpAudio?.shot('kill'); this.perkKit?.onKill(); this.killE = null; } else if (this.killT <= 0) this.killE = null; }
    this.gunFx?.update(dt);
    this.perkKit?.update(dt, (this.firing || this.padFire) && !g.paused && !this.build?.active);
    if (!this.gunFx?.owns) { this.flashT -= dt; this.flash.visible = this.flashT > 0 && !this.gunFx?.flashOn; if (this.flash.visible) this.flash.rotation.z = Math.random() * 3; }
    // recoil: kick back + muzzle climb + a little random roll; walking bob for troops
    const moving = !this.isTower && (Math.abs(ctl.mx) + Math.abs(ctl.my) > 0.1); this.bob += dt * (moving ? 9 : 1.5);
    const bobA = moving ? 0.012 : 0.003;
    // t101: footsteps on each stride (troops on foot + turned monsters); engine loop in Raider / Scorpion / Tank
    const inVeh = (o instanceof Unit && !!o.data.vehicle) || (o instanceof Tower && o.data.id === 'unsc_tank');
    const sn = Math.floor(this.bob / Math.PI);
    if (sn !== this.stepN) { this.stepN = sn; if (moving && !inVeh && !g.paused) { this.steps++; g.fpAudio?.shot('step', this.isBug ? 0.7 : 1); } }
    if (inVeh) { this.engOn = true; g.fpAudio?.engine(!g.paused, moving ? 1 : 0, (o instanceof Unit && o.data.id === 'scorpion') || o instanceof Tower); }
    else if (this.engOn) { this.engOn = false; g.fpAudio?.engine(false, 0, false); }
    // ambience (2026-11-18): sea / wind / gull ambience bed for the coastal maps (stronger wind up on the walls)
    g.fpAudio?.ambient?.(g.paused ? null : g.map.id === 'morro' ? 'morro' : this.isCabras ? 'cabras' : null, this.camera.position.y, this.seaNear());
    // 2026-11-24: positional sound: the camera is the ear (HRTF unless on the low tier; fewer voices on touch / low)
    const ear = this.ear ??= { x: 0, y: 0, z: 0, yaw: 0, S, ground: (px: number, py: number) => standH(g.map, px, py), hrtf: true, cap: 14 };
    ear.x = eye.x; ear.y = eye.y; ear.z = eye.z; ear.yaw = this.yaw; ear.S = S; ear.hrtf = this.vm.quality !== 'low'; ear.cap = this.vm.quality === 'low' ? 6 : this.touch ? 8 : 14;
    g.fpAudio?.listener?.(ear);
    this.kick = Math.max(0, this.kick - dt * 9); const big = this.vm.kind === 'tank_cannon' ? 2.5 : 1;
    this.gun.position.set(this.gunBase.x + Math.cos(this.bob) * bobA, this.gunBase.y + Math.abs(Math.sin(this.bob)) * bobA - this.kick * 0.01, this.gunBase.z + this.kick * 0.06 * big);
    this.gun.rotation.set(this.kick * 0.09, 0, this.gunRoll * this.kick);
    this.updateAds(dt);
    if (o instanceof Unit && o.data.id !== this.vehId) { const first = !this.vehId; this.vehId = o.data.id; if (!first) { this.setAds(false); this.vm.boards++; void this.loadViewmodel().catch((e) => console.warn('viewmodel', e)); const nm = this.root.querySelector('.ps-me .nm'); if (nm) nm.textContent = this.ovr ? ovUnit(o.data.id).name : o.data.tiers[g.unitTier(o.data.id)].name; } }
    this.grass?.tick(eye,g.time);
    this.kites?.(g.time);
    this.morro?.update(dt); this.cabras?.update(dt);
    this.syncParked();
    // t135 Part 2: the driven vehicle is the camera itself (not drawn by vehicleUnit) — crash burst when it hits a solid at speed
    if (o instanceof Unit && o.data.vehicle && this.physFeel && this.phys?.ready) {
      let f = this.vehFeel.get(o); if (!f) { f = new this.physFeel(); this.vehFeel.set(o, f); f.update(o.x * S, o.y * S, 0, 0, false); }
      const vv = this.unitVeh.get(o), ang = vv ? vv.ang : Math.atan2(o.manual?.my ?? 0, o.manual?.mx ?? 1);
      const near = [2.6, 3.6, 4.6, 5.6].some((dm) => !this.g.walkable(o.x + Math.cos(ang) * dm / S, o.y + Math.sin(ang) * dm / S) || !this.g.walkable(o.x - Math.cos(ang) * dm / S, o.y - Math.sin(ang) * dm / S));
      const cr = f.update(o.x * S, o.y * S, -ang, dt, near);
      if (cr.crash > 0) {
        this.phys.stats.crashes++;
        const fx = Math.cos(ang), fy = Math.sin(ang), gh = standH(this.g.map, o.x, o.y);
        this.phys.burst(o.x * S + fx * 2.4, gh + 0.5, o.y * S + fy * 2.4, this.touch ? 6 : 12, 0x6b6258, 0.8 + cr.crash);
        this.burst(o.x * S + fx * 2.2, gh + 0.8, o.y * S + fy * 2.2, 0xc9b48a, 16);
        this.kick = 1.6;
      }
    }
    this.syncEntities(dt);
    this.syncElemIcons();
    this.syncFused();
    this.hud(dt);
    return true;
  }
  private rangePx(): number {
    const o = this.obj;
    if (o instanceof Tower) return o.t.combat ? o.range(o.t.combat.range) : 200;
    if (o instanceof Enemy) return 4 / S; // bite reach ~4 m
    return o.range(this.g);
  }
  private tracer(a: THREE.Vector3, b: THREE.Vector3, col = 0xfff0a0, life = 0.12) {
    const tr = this.tracers.find((t) => t.life <= 0) ?? this.tracers[0];
    (tr.line.geometry as THREE.BufferGeometry).setFromPoints([a, b]);
    (tr.line.material as THREE.LineBasicMaterial).color.setHex(col);
    (tr.line.material as THREE.LineBasicMaterial).opacity = 1;
    tr.life = life; tr.line.visible = true;
  }
  /** Mirror hitscan beams + Harbor Beacon lock shaft into the Possess scene. */
  private syncBeams(_dt: number) {
    const g = this.g, gh = (x: number, y: number) => standH(g.map, x, y);
    // Continuous lighthouse laser
    for (const tw of g.towers) {
      const bt = tw.combat?.beamTo;
      if (!bt || !bt.alive || tw.data.id !== 'unsc_beacon') continue;
      const lock = tw.combat!.lockT, cap = tw.t.combat?.lockRampMax ?? 2;
      const heat = Math.min(1, lock * (tw.t.combat?.lockRamp ?? 0.25) / Math.max(0.01, cap));
      const a = new THREE.Vector3(tw.x * S, gh(tw.x, tw.y) + 9.2 + tw.tier * 0.35, tw.y * S);
      const b = new THREE.Vector3(bt.x * S, this.ey(bt), bt.y * S);
      // warm white → hotter as burn ramps (reuse tracer slots each frame via short life refresh)
      const col = heat > 0.6 ? 0xffc878 : heat > 0.25 ? 0xffe8b0 : 0xfff6e0;
      this.tracer(a, b, col, 0.08);
    }
    // Brief FX beams (rail slug streaks, laser eyes, tesla, etc.)
    for (const e of g.effects) {
      if (e.kind !== 'beam' || (e.t ?? 0) > 0.05) continue;
      const a = new THREE.Vector3(e.x * S, gh(e.x, e.y) + 2.2, e.y * S);
      const b = new THREE.Vector3((e.x2 ?? e.x) * S, gh(e.x2 ?? e.x, e.y2 ?? e.y) + 1.8, (e.y2 ?? e.y) * S);
      let col = 0xfff0a0;
      const c = e.color ?? '';
      if (c.includes('8fd0') || c.includes('c8f0') || c.includes('7ec8') || c.includes('9adf')) col = 0x9adfff; // rail
      else if (c.includes('ffd2') || c.includes('ffe9') || c.includes('fff6')) col = 0xffe9a0; // beacon / sniper
      else if (c.includes('ff4') || c.includes('ff60') || c.includes('ff50')) col = 0xff6060; // apex laser
      else if (c.includes('9fe7')) col = 0x9fe7ff; // tesla
      else if (c.includes('d6f6')) col = 0xd6f6ff; // t103 Conduct chain lightning
      this.tracer(a, b, col, Math.max(0.12, e.dur ?? 0.1));
    }
  }
  /** t103: floating status badges (drop / flame / snowflake / bolt / ice / steam) over the nearest enemies that carry one. */
  private elemIcons: THREE.Sprite[] = [];
  /** t104: fused towers get a gold double halo ring, a soft light column and a ★ medallion over the model. */
  fusedFx = new Map<Tower, THREE.Group>();
  private syncFused() {
    const g = this.g, live = new Set<Tower>(), now = performance.now() / 1000;
    for (const t of g.towers) {
      const bm = t.alive && !t.fused ? branchMark(t) : null; // t105: specialized / recipe towers get a coloured ring + emblem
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
      badge.position.y = h + 0.3; badge.visible = !mine; col.visible = !mine;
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
    for (const b of g.buildings) if (b.alive) { const h = (b.isHQ ? 3.2 : 1.9) / S; if (Math.abs(b.x - x) < h + pad && Math.abs(b.y - y) < h + pad) return true; }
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
    for (const b of g.buildings) if (b.alive) consider(b.x, b.y, (b.isHQ ? 3.2 : 1.9) / S, 1.2);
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
    this.dyingUids.clear();
    const cam = this.camera.position;
    for (const d of g.deaths) {
      if (d.seq <= this.deathCur) continue; this.deathCur = d.seq;
      const x = d.x * S, z = d.y * S; if ((x - cam.x) ** 2 + (z - cam.z) ** 2 > 140 * 140) continue; // too far to matter
      this.dyingUids.add(d.uid); this.deathFx3d(d, x, z);
    }
  }
  private deathFx3d(d: DeathEvent, x: number, z: number) {
    const data = ENEMIES[d.id]; if (!data) return;
    const fake = { data } as unknown as Enemy, gh = standH(this.g.map, d.x, d.y), D = this.dummy, bloon = data.family === 'bloon';
    const y = enemyY(fake) + gh, col = enemyCol(fake);
    let parts: PartSrc[] = [];
    if (!d.layer) {
      if (data.boss || d.id === 'moab' || data.air) {
        const tpl = this.bossTpl.get(d.id), k = Math.max(1, data.radius * SZ * 0.9), glb = ENEMY_GLB[d.id];
        if (tpl) {
          let ps = this.bossParts.get(d.id);
          if (!ps) { ps = []; tpl.updateMatrixWorld(true); tpl.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry) ps!.push({ geometry: m.geometry, material: Array.isArray(m.material) ? m.material[0] : m.material, local: m.matrixWorld.clone() }); }); this.bossParts.set(d.id, ps); }
          parts = ps;
        }
        D.position.set(x, glb && CENTRED_GLB.has(glb) ? Math.max(y, gh + 1.25 * k) : glb ? gh : y, z); D.rotation.set(0, -d.ang, 0); D.scale.setScalar(k);
      } else {
        const set = this.enemySets.get(d.id);
        if (set) parts = set.parts.map((im) => ({ geometry: im.geometry, material: im.material as THREE.Material }));
        else { const im = bloon ? (this.bloonMeshes.get(d.id) ?? this.bloonMesh) : this.bugMesh; parts = [{ geometry: im.geometry, material: im.material as THREE.Material }]; }
        if (bloon) { D.position.set(x, y, z); D.rotation.set(0, d.uid * 1.7, 0); D.scale.setScalar((enemyR(fake) / 0.62) * 0.95); }
        else { D.position.set(x, gh, z); D.rotation.set(0, -d.ang, 0); D.scale.setScalar(Math.max(0.6, data.radius * SZ * 1.6)); }
      }
      D.updateMatrix();
      this.deathParts.spawn(parts, D.matrix, d.dx, d.dy, d.cause, d.boss, gh + 0.05);
    }
    // t135 Part 2: ragdoll-style death for bugs / monsters (Rapier), plus physical debris on explosions
    if (this.phys?.ready && !d.layer && !bloon && !data.boss && !data.air) this.phys.ragdoll(x, gh, z, d.dx, d.dy, col, Math.max(0.7, Math.min(1.8, data.radius * SZ * 1.3)), d.cause === 'boom');
    if (this.phys?.ready && d.cause === 'boom') this.phys.burst(x, gh, z, this.touch ? 5 : 9, 0x5a5046, 1.1);
    const n = d.layer ? 5 : d.boss ? 30 : 8, py = bloon ? y : gh + 0.6;
    switch (d.cause) {
      case 'burn': this.burst(x, py, z, 0xff7a2a, n); this.burst(x, py, z, 0x3a3430, Math.ceil(n / 2)); break;
      case 'ice': this.burst(x, py, z, 0xdff8ff, n + (d.shatter ? 8 : 4)); this.burst(x, py, z, 0x8fd4ff, 4); break;
      case 'shock': this.burst(x, py, z, 0xfff27a, n + 4); this.burst(x, py, z, 0xbff4ff, 4); break;
      case 'boom': this.burst(x, py, z, 0xffa040, n + 6); this.burst(x, py, z, 0x555048, 6); break;
      default: this.burst(x, py, z, col, n);
    }
  }
  /** Mirror the live sim into the instanced meshes. */
  private arrivalVisual: ArrivalVisual | null = null;
  private syncEntities(dt: number) {
    const g = this.g, D = this.dummy, me = this.obj;
    if (g.overrun?.rounds) {
      if (!this.arrivalVisual && g.overrun.rounds.arrival) {
        this.arrivalVisual = new ArrivalVisual();
        this.scene.add(this.arrivalVisual.root);
      }
      this.arrivalVisual?.sync(g.overrun.rounds.arrival, g.effects, S, (x, y) => standH(g.map, x, y));
    }
    this.syncDeaths();
    if (this.phys?.ready) { const c = this.camera.position; this.phys.update(dt, c.x, c.z); }
    this.syncFpMarks(dt);
    let nb = 0, ng = 0; const live = new Set<Enemy>(); const liveWorms: Enemy[] = [];
    for (const m of this.bloonMeshes.values()) m.userData._n = 0; this.bloonMesh.userData._n = 0;
    const eg: Record<string, string> = {};
    for (const e of g.enemies) {
      if (!e.alive) continue; live.add(e);
      if (e === me) continue; // t78: a turned monster doesn't render its own body (the viewmodel shows its head)
      const gh = standH(g.map, e.x, e.y), x = e.x * S, z = e.y * S, y = enemyY(e) + gh, id = e.data.id;
      if (e.ov.reinforcement) {
        let model = this.bossModels.get(e);
        if (!model) {
          model = circuitUnit();
          this.bossModels.set(e, model);
          this.scene.add(model);
        }
        model.position.set(x, gh, z);
        model.rotation.y = -e.ang;
        const gait = this.walkPhase(e, 1, true);
        model.rotation.z = Math.sin(gait) * .04;
        model.position.y += Math.abs(Math.sin(gait)) * .045;
        (model.userData.eye as THREE.MeshBasicMaterial).color.setHex(e.ov.windup !== undefined ? 0xffdb73 : 0x66deff);
        this.seen.set(e, { x, y: gh + .9, z, c: 0x60c8dd });
        continue;
      }
      if (id === 'worm_swarm') {
        liveWorms.push(e);
        this.seen.set(e, { x, y: gh + 0.45 * (e.scaleMul || 1), z, c: 0x8e141b });
        continue;
      }
      if (e.data.boss || id === 'moab' || e.data.air) {
        const m = this.bossModel(e), k = Math.max(1, e.data.radius * SZ * 0.9), glb = m.userData.glb as string | undefined;
        // t76: walker GLBs stand on the ground; centred blimp/flyer GLBs float high enough not to clip terrain
        const yy = !glb ? y : CENTRED_GLB.has(glb) ? Math.max(y, gh + 1.25 * k) : gh;
        m.position.set(x, yy, z); m.rotation.set(0, -e.ang, 0); m.scale.setScalar(k);
        if (m.userData.walkU) { const ph = this.walkPhase(e, k, !!m.userData.biped); for (const u of m.userData.walkU as { value: number }[]) u.value = ph; }
        if (glb) eg[id] = glb;
        this.seen.set(e, { x, y, z, c: BOSS_COL[id] ?? 0x8a3fd8 }); continue;
      }
      const set = this.enemySets.get(id);
      if (set) { // t76: per-type GLB instancing
        if (set.n >= set.cap) continue;
        if (e.data.family === 'bloon') {
          const k = (enemyR(e) / 0.62) * 0.95, t = performance.now() / 300 + e.uid, bob = Math.sin(t) * 0.12;
          D.position.set(x, y + bob, z); D.rotation.set(Math.sin(t * 0.7) * 0.06, e.uid * 1.7, Math.cos(t * 0.6) * 0.06); D.scale.setScalar(k);
          this.seen.set(e, { x, y, z, c: enemyCol(e) }); nb++;
        } else {
          const k = Math.max(0.6, e.data.radius * SZ * 1.6);
          D.position.set(x, gh, z); D.rotation.set(0, -e.ang, 0); D.scale.setScalar(k);
          if (set.walk) set.walk.setX(set.n, this.walkPhase(e, k, !!set.biped));
          this.seen.set(e, { x, y: gh + 0.5, z, c: enemyCol(e) });
        }
        D.updateMatrix(); const tn = elemTint(e); this.tmpC.setHex(tn ?? 0xffffff); for (const im of set.parts) { im.setMatrixAt(set.n, D.matrix); im.setColorAt(set.n, this.tmpC); }
        set.eyes?.setMatrixAt(set.n, D.matrix); set.n++; eg[id] = set.glb; continue;
      }
      if (e.data.family === 'bloon') {
        const mesh = this.bloonMeshes.get(id) ?? this.bloonMesh;
        const slot = (mesh.userData._n as number) || 0;
        if (slot >= mesh.instanceMatrix.count) continue;
        const k = (enemyR(e) / 0.62) * 0.95, bob = Math.sin(performance.now() / 300 + e.uid) * 0.12;
        D.position.set(x, y + bob, z); D.rotation.set(0, 0, 0); D.scale.setScalar(k); D.updateMatrix();
        // Keep instance color near-white so the painted v3 sprite albedo reads true; slight tint for variety
        mesh.setMatrixAt(slot, D.matrix); mesh.setColorAt(slot, this.tmpC.setHex(elemTint(e) ?? 0xffffff));
        mesh.userData._n = slot + 1; nb++;
        this.seen.set(e, { x, y, z, c: enemyCol(e) });
      } else {
        if (ng >= 300) continue;
        const k = Math.max(0.6, e.data.radius * SZ * 1.6);
        D.position.set(x, gh, z); D.rotation.set(0, -e.ang, 0); D.scale.setScalar(k); D.updateMatrix();
        this.bugMesh.setMatrixAt(ng, D.matrix); { const tn = elemTint(e); this.tmpC.setHex(enemyCol(e)); if (tn != null) this.tmpC.lerp(TINT_C.setHex(tn), 0.6); } this.bugMesh.setColorAt(ng++, this.tmpC);
        this.seen.set(e, { x, y: gh + 0.5, z, c: enemyCol(e) });
      }
    }
    // popped / killed since last frame -> burst of bits
    for (const [e, p] of this.seen) if (!live.has(e)) { this.seen.delete(e); if (!this.dyingUids.has(e.uid)) this.burst(p.x, p.y, p.z, p.c, e.data.boss ? 30 : 8); } // t107: kills already broke apart
    for (const [e, m] of this.bossModels) if (!live.has(e)) {
      this.scene.remove(m);
      this.bossModels.delete(e);
      if (e.ov.reinforcement) m.traverse(part => {
        if (part instanceof THREE.Mesh) {
          part.geometry.dispose();
          (part.material as THREE.Material).dispose();
        }
      });
    }
    for (const m of this.bloonMeshes.values()) { m.count = (m.userData._n as number) || 0; m.userData._n = 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
    this.bloonMesh.count = (this.bloonMesh.userData._n as number) || 0; this.bloonMesh.userData._n = 0;
    this.bloonMesh.instanceMatrix.needsUpdate = true; if (this.bloonMesh.instanceColor) this.bloonMesh.instanceColor.needsUpdate = true;
    this.bugMesh.count = ng;
    for (const set of this.enemySets.values()) { for (const im of set.parts) { im.count = set.n; im.visible = set.n > 0; im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } if (set.eyes) { set.eyes.count = set.n; set.eyes.visible = set.n > 0; set.eyes.instanceMatrix.needsUpdate = true; } if (set.walk) set.walk.needsUpdate = true; set.n = 0; }
    this.vm.enemyGlb = eg;
    this.bugMesh.instanceMatrix.needsUpdate = true;
    if (this.bugMesh.instanceColor) this.bugMesh.instanceColor.needsUpdate = true;
    this.wormSwarm.update(dt, g, S, liveWorms, elemTint);
    // towers
    const tl = new Set<Tower>();
    for (const t of g.towers) {
      if (!t.alive) continue; tl.add(t); const m = this.towerModel(t);
      m.root.visible = t !== me; m.root.position.set(t.x * S, standH(g.map, t.x, t.y), t.y * S); m.head.rotation.y = -t.aim;
      if (m.veh === 'heli') { m.root.position.y += 6 + Math.sin(performance.now() / 640 + t.uid) * 0.3; const md = m.model?.userData; if (md) { (md.rotor as THREE.Object3D).rotation.y += dt * 24; (md.tail as THREE.Object3D).rotation.z += dt * 40; } }
      else if (!m.veh) m.root.scale.setScalar((m.base ?? 1) * (t.t.visual.scale ?? 1));
    }
    for (const [t, m] of this.towerModels) if (!tl.has(t)) { this.scene.remove(m.root); this.towerModels.delete(t); }
    // troops (instanced), coloured by faction / co-op owner. t77: Vanguard troops use their own per-tier Blender GLB set.
    let nu = 0; const ug: Record<string, string[]> = {};
    for (const u of g.units) {
      if (!u.alive || u.garrison || u === me || nu >= 300) continue;
      if (!this.isBug && (u.x - me.x) ** 2 + (u.y - me.y) ** 2 < (1.3 / S) ** 2) continue; // don't block the camera (t108: metres, was 26 px = 3.25 m on the 0.125 m/px maps)
      const uid = u.squad.data.id, glb = unitGlb(uid, g.unitTier(uid));
      if (u.squad.data.vehicle) { this.vehicleUnit(u, dt); const vg = this.unitVeh.get(u)?.glb; if (vg) (ug[uid] ??= []).includes(vg) || ug[uid].push(vg); continue; }
      D.position.set(u.x * S, standH(g.map, u.x, u.y), u.y * S); D.rotation.set(0, u.facing > 0 ? 0 : Math.PI, 0); D.scale.setScalar(1); D.updateMatrix();
      if (glb) {
        const set = this.troopSets.get(glb);
        if (!set) this.requestUnitGlb(glb, false);
        else if (set.n < set.cap) { for (const im of set.parts) im.setMatrixAt(set.n, D.matrix); set.n++; (ug[uid] ??= []).includes(glb) || ug[uid].push(glb); continue; }
      }
      this.unitMesh.setMatrixAt(nu, D.matrix);
      const col = g.net !== 'solo' && g.mode === 'coop' ? PCOLORS[u.squad.owner] ?? '#fff' : factionInfo(u.squad.data.faction).color;
      this.unitMesh.setColorAt(nu++, this.tmpC.set(col));
    }
    for (const [u, v] of this.unitVeh) if (!u.alive || u.garrison || u === me) { if (!u.alive) { this.scene.remove(v.g); this.unitVeh.delete(u); } else v.g.visible = false; }
    this.unitMesh.count = nu; this.unitMesh.instanceMatrix.needsUpdate = true; if (this.unitMesh.instanceColor) this.unitMesh.instanceColor.needsUpdate = true;
    for (const set of this.troopSets.values()) { for (const im of set.parts) { im.count = set.n; im.visible = set.n > 0; im.instanceMatrix.needsUpdate = true; } set.n = 0; }
    this.vm.unitGlb = ug;
    // projectiles (t67: visible in FP, colored/scaled to match shooter kind)
    let np = 0;
    let na = 0;
    for (const p of g.projectiles) { const k = p.o.kind; if (!p.alive || !k.startsWith('acid') || na >= 200) continue;
      D.position.set(p.x * S, standH(g.map, p.x, p.y) + 1.6 + p.height * SZ, p.y * S);
      if (k === 'acid_spray') { D.rotation.set(0, -Math.atan2(p.vy, p.vx), Math.PI / 2); D.scale.set(0.16, 0.9, 0.16); }
      else { D.rotation.set(p.spin * 0.8, 0, p.spin * 0.5); if (k === 'acid_vial') D.scale.set(0.2, 0.42, 0.2); else D.scale.set(0.38, 0.75, 0.38); }
      D.updateMatrix(); this.acidMesh.setMatrixAt(na++, D.matrix); }
    this.acidMesh.count = na; this.acidMesh.instanceMatrix.needsUpdate = true;
    let nq = 0;
    for (const pl of g.acidPools) { if (nq >= 48) break; const k = Math.min(1, (pl.dur - pl.t) / 0.6); D.position.set(pl.x * S, standH(g.map, pl.x, pl.y) + 0.06, pl.y * S); D.rotation.set(0, 0, 0); D.scale.set(pl.r * S * k, 1, pl.r * S * k); D.updateMatrix(); this.poolMesh.setMatrixAt(nq++, D.matrix); }
    this.poolMesh.count = nq; this.poolMesh.instanceMatrix.needsUpdate = true;
    for (const p of g.projectiles) {
      if (!p.alive || np >= 500 || p.o.kind.startsWith('acid')) continue;
      const k = p.o.kind, ang = Math.atan2(p.vy, p.vx), sc = p.o.scale ?? 1;
      const y = standH(g.map, p.x, p.y) + 1.5 + p.height * SZ;
      D.position.set(p.x * S, y, p.y * S);
      D.rotation.set(0, -ang, 0);
      // size by kind so darts/shells/peas read differently
      const sx = k === 'shell' || k === 'melon' ? 2.4 * sc : k === 'boomerang' || k === 'star' ? 1.8 * sc : k === 'dart' || k === 'arrow' ? 1.6 * sc : k === 'bullet' ? 1.1 * sc : 1.35 * sc;
      const sy = k === 'shell' ? 1.6 : k === 'pea' || k === 'gpea' || k === 'seed' ? 1.5 : 1.0;
      D.scale.set(sx, sy, sy); D.updateMatrix();
      this.shotMesh.setMatrixAt(np, D.matrix);
      this.shotMesh.setColorAt(np++, this.tmpC.setHex(SHOT_COL[k] ?? 0xffe08a));
    }
    this.shotMesh.count = np; this.shotMesh.instanceMatrix.needsUpdate = true;
    if (this.shotMesh.instanceColor) this.shotMesh.instanceColor.needsUpdate = true;
    // Sync 2D beam FX + continuous Harbor Beacon shaft into FP tracers
    this.syncBeams(dt);
    this.syncStations(dt); this.syncGates(dt); this.esplanade?.update(dt);
    if (this.night) {
      this.night.update(dt);
      const ov = this.g.overrun as unknown as { stations?: { id: string; x: number; y: number }[]; layout?: { spawns: Record<string, [number, number][]> } | null } | null;
      if (this.fort) this.night.syncStations(ov?.stations ?? [], Object.values(ov?.layout?.spawns ?? {}).flat());
    }
    // particles
    let nbits = 0;
    for (const b of this.bits) {
      if (b.life <= 0) continue; b.life -= dt; b.vy -= 14 * dt; b.x += b.vx * dt; b.y = Math.max(b.floor, b.y + b.vy * dt); b.z += b.vz * dt;
      D.position.set(b.x, b.y, b.z); D.rotation.set(b.life * 9, b.life * 7, 0); D.scale.setScalar(Math.max(0.1, b.life * 2)); D.updateMatrix();
      this.bitMesh.setMatrixAt(nbits, D.matrix); this.bitMesh.setColorAt(nbits++, b.c);
    }
    if (this.bits.length > 400) this.bits = this.bits.filter((b) => b.life > 0);
    this.deathParts.update(dt);
    this.bitMesh.count = nbits; this.bitMesh.instanceMatrix.needsUpdate = true; if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
    for (const tr of this.tracers) if (tr.life > 0) { tr.life -= dt; if (tr.life <= 0) tr.line.visible = false; }
    // range ring
    const r = this.rangePx() * S; this.ring.visible = r < 60; // t55: a huge ring on terrain reads as a cyan horizon line
    this.ring.position.set(me.x * S, standH(g.map, me.x, me.y) + 0.06, me.y * S); this.ring.scale.set(r, 1, r);
  }
  /** Vehicle troops at real size. t77: Raider Buggy / Bulwark Scorpion = own per-tier Blender GLB (warthog_*, scorpion_* sprites);
   *  the old Bulwark tank / box jeep only stand in until the GLB has loaded. */
  private vehicleUnit(u: Unit, dt: number) {
    let v = this.unitVeh.get(u);
    const id = u.squad.data.id, want = unitGlb(id, this.g.unitTier(id));
    if (!v) {
      const g = new THREE.Group(); v = { g, ang: u.facing > 0 ? 0 : Math.PI, x: u.x, y: u.y }; this.unitVeh.set(u, v); this.scene.add(g);
    }
    if (want && v.glb !== want) {
      const tpl = this.vehTpl.get(want);
      if (tpl) { v.g.clear(); v.g.add(tpl.clone(true)); v.glb = want; v.g.userData.textured = true; this.vm.vehicles++; }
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
    v.g.position.set(u.x * S, standH(this.g.map, u.x, u.y), u.y * S); v.g.rotation.y = -v.ang;
    // t135 Part 2: suspension lean + crash burst when a driven vehicle hits a solid at speed (visual only)
    if (this.physFeel && this.phys?.ready) {
      let f = this.vehFeel.get(u); if (!f) { f = new this.physFeel(); this.vehFeel.set(u, f); }
      const near = [2.6, 3.6, 4.6].some((dm) => !this.g.walkable(u.x + Math.cos(v.ang) * dm / S, u.y + Math.sin(v.ang) * dm / S) || !this.g.walkable(u.x - Math.cos(v.ang) * dm / S, u.y - Math.sin(v.ang) * dm / S));
      const r = f.update(u.x * S, u.y * S, -v.ang, dt, near);
      v.g.rotation.order = 'YXZ'; v.g.rotation.x = f.pitch; v.g.rotation.z = f.roll;
      if (r.crash > 0) {
        this.phys.stats.crashes++; this.phys.burst(u.x * S + Math.cos(v.ang) * 2.2, standH(this.g.map, u.x, u.y) + 0.4, u.y * S + Math.sin(v.ang) * 2.2, this.touch ? 6 : 12, 0x6b6258, 0.8 + r.crash);
        this.burst(u.x * S, standH(this.g.map, u.x, u.y) + 0.8, u.y * S, 0xc9b48a, 14);
        if (u === this.obj) this.g.shake?.(4 + 4 * r.crash);
      }
    }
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
      v.g.position.set(p.x * S, standH(g.map, p.x, p.y), p.y * S); v.g.rotation.y = -p.ang;
    }
    for (const [id, v] of this.parkedObjs) if (!live.has(id)) { this.scene.remove(v.g); this.parkedObjs.delete(id); }
    this.vm.parked = g.parked.length; this.vm.parkedGlb = glbN;
  }
  private burst(x: number, y: number, z: number, color: number, n: number) {
    for (let i = 0; i < n; i++) { if (this.bits.length > 480) break; const a = Math.random() * 6.283, s = 2 + Math.random() * 4; this.bits.push({ floor: standH(this.g.map, x / S, z / S) + 0.05, x, y, z, vx: Math.cos(a) * s, vy: 2 + Math.random() * 4, vz: Math.sin(a) * s, life: 0.5 + Math.random() * 0.3, c: new THREE.Color(color) }); }
  }
  private hud(dt: number) {
    const g = this.g, o = this.obj, w = g.waves;
    if (g.overrun?.rounds && o instanceof Unit) {
      const t = g.time;
      for (const s of this.stations) s.tick(t,standH(g.map,s.rack.x,s.rack.y),this.camera.position);
      const kit = this.kit, near = kit?.near(o);
      this.el.begin.hidden = !g.overrun.rounds.exploring || g.paused || this.ads;
      const swap = this.el.trade;
      swap.hidden = !near || g.paused || this.ads;
      if (near && swap.dataset.gun !== near.gun) {
        swap.dataset.gun = near.gun;
        swap.textContent = (this.touch ? 'Swap · ' : '[R] Swap · ') + guns[near.gun].name;
      }
      this.el.zoom.hidden = !this.touch || !this.canScope || g.paused;
      if (kit) {
        const label = this.root.querySelector<HTMLElement>('.ps-me .nm')!;
        const name = guns[kit.weapon].name + (this.canScope && !this.touch ? ' · Shift ×5' : '');
        if (label.textContent !== name) { label.textContent = name; label.style.color = guns[kit.weapon].color; }
      }
    }
    this.el.wave.textContent = w.freeplay ? `${w.index} (free)` : `${w.index}/${w.total}`;
    this.el.hq.textContent = String(Math.ceil(g.hq.health.hp)); this.el.hqb.style.width = `${Math.max(0, g.hq.health.frac) * 100}%`;
    this.el.cash.textContent = String(Math.floor(g.res.credits)); this.el.hits.textContent = String(this.hits);
    this.el.hp.style.width = `${Math.max(0, o instanceof Enemy ? o.hp / Math.max(1, o.maxHp) : o.health.frac) * 100}%`;
    const cd = o instanceof Enemy ? 1 - Math.max(0, o.ov.biteCd) / ovMonster(o.data.id).every : o instanceof Tower ? (o.combat ? 1 - Math.max(0, o.combat.cooldown) / Math.max(0.01, o.combat.period) : 1) : (() => { const per = 1 / (o.t(g).stats.attackRate * o.rateMul); return 1 - Math.max(0, o.cooldown) / per; })();
    this.el.cd.style.width = `${Math.max(0, Math.min(1, cd)) * 100}%`;
    this.el['pause-ov'].hidden = !g.paused;
    if (g.paused && document.pointerLockElement) void document.exitPointerLock();
    if (o instanceof Enemy) this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const left = Math.max(0, o.ov.abilCd), tot = ovMonster(o.data.id).abilCd;
      b.disabled = left > 0; (b.querySelector('i') as HTMLElement).style.width = `${(1 - Math.min(1, left / tot)) * 100}%`;
    });
    if (o instanceof Unit) this.el.abil.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      const id = b.dataset.ab as AbilityId, left = o.squad.abilityCd[id] ?? 0, tot = ABILITIES[id].cooldown ?? 1;
      b.disabled = left > 0; (b.querySelector('i') as HTMLElement).style.width = `${(1 - Math.min(1, left / tot)) * 100}%`;
    });
    this.el.msg.hidden = this.locked || this.touch || g.paused || pad.active; if (!this.el.msg.hidden) this.el.msg.textContent = this.isBug ? 'Click to look & bite · E/Tab: tactical map' : this.ovr ? 'Click to aim & fire · E/Tab: tactical map' : 'Click to aim & fire · Esc/E to exit';
    if (this.el.veh) {
      let t = '';
      if (o instanceof Unit && !o.isWorker) {
        if (o.data.vehicle && (o.onFoot || g.net === 'client')) t = '<b>F</b> exit ' + o.data.tiers[g.unitTier(o.data.id)].name;
        else if (!o.data.vehicle) { const p = g.nearParked(o); if (p) { const d = unitById(p.kind); t = '<b>F</b> enter ' + (d?.tiers[g.unitTier(p.kind)].name ?? p.kind); } }
      }
      this.el.veh.hidden = !t; if (t && this.el.veh.innerHTML !== t) this.el.veh.innerHTML = t;
    }
    this.miniT -= dt; if (this.miniT <= 0) { this.miniT = 0.1; this.drawMini(); }
  }
  private drawMini() {
    const c = this.mini.getContext('2d'); if (!c) return;
    const g = this.g, k = this.mini.width / g.map.width;
    if (this.miniImg.complete && this.miniImg.naturalWidth) c.drawImage(this.miniImg, 0, 0, this.mini.width, this.mini.height); else { c.fillStyle = '#3d5a2a'; c.fillRect(0, 0, this.mini.width, this.mini.height); }
    for (const {rack} of this.stations) {
      c.fillStyle = guns[rack.gun].color; c.strokeStyle = '#071626'; c.lineWidth = 1;
      c.beginPath(); c.arc(rack.x*k,rack.y*k,4,0,Math.PI*2); c.fill(); c.stroke();
    }
    const arrival = g.overrun?.rounds?.arrival;
    if (arrival && arrival.elapsed < arrival.unloadAt) {
      c.strokeStyle = arrival.kind === 'carrier' ? '#ffc368' : '#c4ec83';
      c.lineWidth = 1.5;
      c.beginPath();
      c.arc(arrival.x * k, arrival.y * k, 6, 0, Math.PI * 2);
      c.stroke();
    }
    c.fillStyle = '#fff'; for (const t of g.towers) if (t.alive) c.fillRect(t.x * k - 1.5, t.y * k - 1.5, 3, 3);
    c.fillStyle = '#7fd3ff'; for (const u of g.units) if (u.alive && !u.garrison) c.fillRect(u.x * k - 1, u.y * k - 1, 2, 2);
    for (const e of g.enemies) if (e.alive) { c.fillStyle = e.data.boss ? '#c070ff' : '#ff4a3a'; c.fillRect(e.x * k - 1.5, e.y * k - 1.5, e.data.boss ? 5 : 3, e.data.boss ? 5 : 3); }
    // me + view cone
    const o = this.obj, x = o.x * k, y = o.y * k, a = this.ctl.aim;
    c.fillStyle = '#ffe14a33'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, 26, a - 0.6, a + 0.6); c.closePath(); c.fill();
    c.fillStyle = '#ffe14a'; c.strokeStyle = '#000'; c.beginPath(); c.arc(x, y, 4, 0, 6.283); c.fill(); c.stroke();
  }

  // ------------------------------------------------------------------ test hooks (window.__possess.cur)
  /** Turn the camera onto an enemy (or map point) — same as the player dragging the mouse there. */
  aimAt(x: number, y: number, h = 1.3) {
    const eye = this.eye().clone(), dx = x * S - eye.x, dz = y * S - eye.z;
    this.yaw = Math.atan2(-dx, -dz); this.pitch = 0; this.look(0, -Math.atan2(h - eye.y, Math.hypot(dx, dz)) / 0.0022);
  }
  aimNearest(): boolean {
    const o = this.obj, r = this.rangePx() * 1.2;
    if (this.isBug) {
      const u = (this.g.units as { x: number; y: number; alive: boolean }[]).concat(this.g.towers).filter((x) => x.alive).sort((a, b) => (a.x - o.x) ** 2 + (a.y - o.y) ** 2 - ((b.x - o.x) ** 2 + (b.y - o.y) ** 2))[0];
      if (!u) return false; this.aimAt(u.x, u.y, standH(this.g.map, u.x, u.y) + 1); return true;
    }
    const e = this.g.enemies.filter((x) => x.alive && (x.x - o.x) ** 2 + (x.y - o.y) ** 2 < r * r).sort((a, b) => (a.x - o.x) ** 2 + (a.y - o.y) ** 2 - ((b.x - o.x) ** 2 + (b.y - o.y) ** 2))[0];
    if (!e) return false; this.aimAt(e.x, e.y, this.ey(e)); return true;
  }
  /** Enemy centre height including the ground under it. */
  private ey(e: Enemy) { return enemyY(e) + standH(this.g.map, e.x, e.y); }
  setFire(on: boolean) { this.firing = on; }
  setMove(fwd: number, side: number) { this.joy.x = side; this.joy.y = -fwd; }
  state() {
    const o = this.obj;
    const pk = this.perkKit;
    return { perk: pk ? { mag: pk.mag.left, size: pk.mag.size, reloadT: +pk.mag.reloadT.toFixed(2), reloads: pk.mag.reloads, key: pk.mag.key, shop: pk.open, toast: pk.fb.lastToast, fb: { ...pk.fb.stats }, audio: { ...pk.audio.count } } : null, kind: this.isTower ? 'tower' : this.isBug ? 'bug' : 'unit', ovr: this.ovr, abN: this.abN, hp: o instanceof Enemy ? o.hp : o.health.hp, id: o instanceof Tower ? o.data.id : o.data.id, x: o.x, y: o.y, hits: this.hits, shots: this.shots, fps: Math.round(this.fps), locked: this.locked, target: !!this.ctl.target, manual: !!o.manual, possessedBy: o.possessedBy, touch: this.touch, adsActive: this.ads, ao: !!this.ao, night: !!this.night, occl: { meshes: this.occl.ready.length, pending: this.occl.pending, blocks: this.wallBlocks }, build: this.build ? { active: this.build.active, id: this.build.active ? this.build.id : '', ok: this.build.ok, placed: this.build.placed } : null, post: !!this.composer, quality: this.vm.quality, adsK: +this.adsK.toFixed(2), fov: +this.camera.fov.toFixed(1), canScope: this.canScope, veh: o instanceof Unit ? !!o.data.vehicle : false, unitId: o instanceof Unit ? o.data.id : '', nearParked: o instanceof Unit ? this.g.nearParked(o)?.kind ?? '' : '', boardM: BOARD_M, fort: !!this.fort, kills: this.kills, steps: this.steps, sfx: this.lastSfx, weaponSfx: this.weaponSfx(), engine: this.engOn, roll: this.horizonRoll(), pitch: +this.pitch.toFixed(3) };
  }
  /** t101b: horizon tilt in degrees = how far the camera's right axis leans out of the horizontal plane (0 = level). */
  horizonRoll(): number {
    this.camera.updateMatrixWorld(); const r = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    return +(Math.asin(Math.max(-1, Math.min(1, r.y))) * 180 / Math.PI).toFixed(2);
  }

  /** Leave first person: release the entity back to its AI and restore the 2D view. */
  exit(msg?: string) {
    if (!this.alive) return; this.ads = false; this.alive = false; setFineHeights(null);
    if (this.engOn) { this.engOn = false; this.g.fpAudio?.engine(false, 0, false); }
    this.g.fpAudio?.ambient?.(null, 0); this.g.fpAudio?.listener?.(null);
    cancelAnimationFrame(this.raf); this.build?.dispose(); this.build = null;
    removeEventListener('resize', this.resize); removeEventListener('keydown', this.onKey, true); removeEventListener('keyup', this.onKeyUp, true);
    removeEventListener('mousemove', this.onMouse); removeEventListener('mouseup', this.onUp); document.removeEventListener('pointerlockchange', this.onLock);
    if (document.pointerLockElement) void document.exitPointerLock();
    if (this.obj.alive) this.g.possessCtl(this.obj, null);
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose?.(); const mat = m.material as THREE.Material | THREE.Material[] | undefined; if (Array.isArray(mat)) mat.forEach((x) => x.dispose()); else mat?.dispose?.(); });
    this.wormSwarm?.dispose();
    this.perkKit?.dispose(); this.perkKit = null;
    this.phys?.dispose(); this.phys = null;
    this.ao?.dispose(); this.composer?.dispose(); this.envRT?.dispose(); this.ocean?.dispose(); this.ocean = null; this.spray?.dispose(); this.spray = null;
    this.fortTextures?.dispose();
    this.renderer.dispose(); this.renderer.forceContextLoss?.();
    this.root.remove(); document.body.classList.remove('possess-on', 'ps-touch-on');
    if (cur === this) cur = null;
    if (pad.fp && !cur) pad.fp = null;
    void import('./fpai').then((m) => m.stopFpAi(this.g)).catch(() => {});
    logEvent('possess: exit' + (msg ? ' (' + msg + ')' : ''));
    if (msg) this.g.toast(msg, '#ffd84a');
    this.host.onExit();
  }
}

let cur: Possess | null = null;
/** Enter first person from one of your towers / troops (replaces any current possession). */
export function possess(host: PossessHost, obj: Target, opts: PossessOpts = {}): Possess | null {
  cur?.exit();
  try { cur = new Possess(host, obj, opts); } catch (e) { console.error('possess failed', e); document.getElementById('possess-root')?.remove(); document.body.classList.remove('possess-on', 'ps-touch-on'); host.g.possessCtl(obj, null); host.g.toast('3D view unavailable on this device', '#ff8a6a'); cur = null; }
  (window as unknown as { __possess?: unknown }).__possess = { get cur() { return cur; }, exit: () => cur?.exit() };
  return cur;
}
export function current() { return cur; }
