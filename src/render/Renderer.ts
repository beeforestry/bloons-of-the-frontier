// =============================================================================
// RENDERER: draws the world onto a 2D canvas. Read-only view of Game.
// Tier visuals: a distinct painted sprite per tier + scale + glow ring + tier pips.
// =============================================================================
import { BEAT_VOICE, BossFalls, FALL, FALL_M, bossAt, fallArt, type Beat, type BossFall } from '../game/bossFall'; import { beat2d, trail2d } from './bossFallFx'; import { BUG_FALL, BUG_MAX, BugFalls, bugAt, type BugBeat, type BugFall } from '../game/bugFall';
import { GroundDetail2D } from './groundDetail2d';
import { resolveGfx } from '../ui/gfx';
import { MAP_TINT } from '../data/daytime';
import { goldenness, visualNightness, dawnWeight } from '../data/daycycle';
import { NightLight } from './nightLight';
import { BLUE, Fx2D, drawLightning2D } from './fx2d';
import { AttackTrack, type Track } from '../fps/attackTrack'; // t257 (numbers only, no 3D)
import { CombatQueue, TRACER_SHOTS } from '../core/combatFx';
import { scaledRange, SCALE } from '../core/scale';
import { SIGNAL } from '../overrun/Rounds';
import { walkFrame, clearWalkCache } from './walkCycle';
import { requestUnitWalk, unitWalkFrame, unitWalkDrawn } from './unitWalk';
import { BULWARK_FOOT, BULWARK_MUZZLE, BULWARK_W } from './bulwarkArt';
import { KING_PPM, clearKing, drawKing, kingSheet, grub } from './kingArt';
import { KING_DIE, kingAge } from '../game/kingPose';
import { KingMind } from '../fps/kingBlow';
import { FLY, LIFT, SUN, TIDE, TIDE_CELLS, TIDE_GUN, tideAt, tideFrames } from './tidebreakerArt';
import { LEVI, isLevi } from '../game/leviathan';
import { DRAKE, landed, WYRMS } from '../game/dragon';
import { LimbFx, clearLimbArt, crawlPose, cutCell, isCut, without } from './limbArt';
import { BODY, HEAD, LEGS, LIMB_BIT, crawling, LEG_L } from '../game/limbs';
import { BUGGY, BUGS, BUILT, GUNS, HEADS, HELI, RIFTTOP, SCORPION, SCOUT, SMALL, TANK, TOP, TOP_SHADE, TOP_SHARP, TROOP, TWO_GUNS, clearTopCache, fromAbove, pick, tidyTop, tinted, topArt, topFrame, towerTop, type TopArt } from './topArt';
import { NUKE } from '../data/abilities';
import { buildMark, PATHS, upCount, type Up } from '../data/paths';
import { isDiscovered } from '../data/recipes';
import type { Game, Effect, Strike, ParkedVeh } from '../game/Game';
import { RIFT, type Flight, type Wreck } from '../game/rift';
import { mendAir, mendGlow, mendGround } from './mendFx';
import { clearVeilArt, veilAir, veilShade } from './veilFx'; import { FogMap } from './fogMap';
import { ArmaMinds, type ArmaMind } from '../game/armaMind';
import { ARMA_UNIT } from '../game/armaPose';
import { ChupaMinds, type ChupaMind } from '../game/chupaMind'; import { digGround, digMound } from './digFx'; import { buried } from '../game/digger';
import { CHUPA_UNIT, ChupaPose } from '../game/chupaPose';
import { standH } from '../data/terrain';
import { Falls, WING, Wings, fallPose, winged, type Fall, type WingPose } from '../game/wings';
import { tornArt } from './wingArt';
import { unitById } from '../data/units';
import { PCOLORS } from '../core/players';
import { callOf } from '../net/names';
import { playersOnField } from '../fps/nameTags';
import type { Overrun } from '../overrun/Overrun';
import { UPLINK, type Uplink } from '../overrun/uplink';
import { shellStage } from '../fps/shellMesh';
import { SHELL_HALF, shellArt } from './shellArt';
import type { Building, BuildPad } from '../entities/Building';
import { MAC, HEAL } from '../data/buildings';
import type { Tower } from '../entities/Tower';
import { artLook } from '../data/paths';
import type { Unit, Squad } from '../entities/Unit';
import type { Enemy } from '../entities/Enemy';
import type { Projectile } from '../entities/Projectile';
import type { TierVisual } from '../core/types';
import type { Cell } from '../systems/PlacementSystem';
import { TOWERS, towerById } from '../data/towers';
const TOWER_BY_SPRITE = (k: string) => TOWERS.find((t) => t.sprite === k);
import { IMG, HEAD_PIVOT, MIL, body, flashOf, head, tintOf, clearSpriteCaches, type Img } from './sprites';
import { Faction } from '../core/types';
import { Particles, PK, QUALITY_CAPS } from './Particles';
import { Debris, type DebrisSource } from './Debris';
import { PopFx } from './popfx';
import { BlocksFx } from './blocksFx';
import { CratersFx } from './cratersFx';
import { drawTunnels } from './tunnelsFx';
import { TracksFx, clearTrackArt } from './tracksFx';
import { CasingsFx, clearCaseArt } from './casingsFx';
import { GullsFx, clearGullArt } from './gullsFx';
import type { Struct } from '../game/blocks';
import { DEATH_TUNE } from '../systems/Deaths';
import { ENEMIES } from '../data/enemies';
import type { Barrier, EnvStructure, Obstacle } from '../entities/Garrison';
import type { Pickup } from '../entities/Pickup';
import type { Shortcut } from '../systems/Shortcuts';
import type { MapProp } from '../data/props';
import { LOS, losTable, usesLOS } from '../systems/LineOfSight';
const hex = (s: string) => parseInt(s.replace('#', '').slice(0, 6), 16);
const FLORA_TOWERS = new Set(['sunflower', 'solar_pea_fusion', 'gatling_cherry_bomber', 'frost_wallnut_bastion', 'flame_melon_mortar', 'repeater_gatling', 'hypno_shroom', 'chomper', 'langstrom_beebox']);
/** Tower animation state handed to towerImg (wind-up, throw, plant sway). */
export interface TowerAnim { charge: number; since: number; engaged: boolean; /** Which way its hull points (tank). */ hull?: number }

/** A missile as the map draws it: how far off its true course it starts (at the cells), and the way it flies (over the ground, and up). */
interface MissileFlight { x: number; y: number; k: number; gx: number; gy: number; h: number; dx: number; dy: number; dh: number }
export interface ViewState {
  placing: string | null;           // tower id being placed
  deploying: string | null;         // unit id being deployed (click sets rally)
  hoverCell: (Cell & { x?: number; y?: number; bad?: boolean }) | null;
  mouse: { x: number; y: number } | null;
  selTower: Tower | null;
  /** A road object (Oakshield, Burst Berry) picked for its upgrades. */ selBarrier?: Barrier | null;
  selSquad: Squad | null;
  selBuilding: Building | null;
  selPad: BuildPad | null;
  /** Leader power being aimed. */
  power: 'mac' | 'heal' | null;
  /** Barracks whose rally point is being placed. */
  rallyFor: Building | null;
  /** Multi-selection (box select). selSquad is the primary. */
  selSquads: Squad[];
  /** Drag-select box in world coords. */
  box: { x0: number; y0: number; x1: number; y1: number } | null;
  boxMode: boolean; queueMode: boolean; patrolMode: boolean; patrolPts: { x: number; y: number }[];
  showFps: boolean;
}
export interface Camera { x: number; y: number; zoom: number }

/** Military sheets are rendered at 25 px/m; drawn at x1.1 = 27.5 px/m so vehicles read big next to the painted 44 px troopers (t42: "no tiny tanks"). */
const MIL_K = 1.1, TAU = Math.PI * 2;
const TOWER_PX = 78, UNIT_PX = 44, BLD_PX = 168, HQ_PX = 236, PAD_PX = 120;

export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  /** Camera: world point at the top-left of the view + zoom (CSS px per world px). */
  readonly cam: Camera = { x: 0, y: 0, zoom: 1 };
  /** View size in CSS px. */
  vw = 1; vh = 1; private dpr = 1;
  /** Pooled particles (trails, sparks, dust, pollen, leaves). */
  readonly parts = new Particles();
  /** t107 physics-lite death debris (pooled, capped by quality / mobile). */
  readonly debris = new Debris();
  /** t135 Part 2: Matter.js pop shards + structure chip / scorch decals (cosmetic). */
  readonly popfx = new PopFx();
  /** t267: how the gargoyles fly, and those coming down. */
  private readonly wings = new Wings(); readonly falls = new Falls(WING.max2d);
  private coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  private dlook = new Map<string, ReturnType<DebrisSource['look']>>();
  private readonly dsrc: DebrisSource = {
    look: (id) => {
      if (this.dlook.has(id)) return this.dlook.get(id)!;
      const d = ENEMIES[id]; if (!d) return null;
      const top = TOP[d.sprite] && topArt(d.sprite); if (top) { const im = this.cutTop(top), q = this.foeK(d.sprite, top), v = { im, w: im.width * q, h: im.height * q, family: d.family ?? 'bug', color: d.color ?? '#c33', size: d.size }; this.dlook.set(id, v); return v; }
      const im = body(d.sprite) ?? null; if (!im) return { im: null, w: d.size, h: d.size, family: d.family ?? 'bug', color: d.color ?? '#c33', size: d.size };
      const [w, h] = this.fitWH(im, d.family === 'bug' ? d.size * 1.15 : d.boss ? d.size : d.size * 1.1);
      const v = { im, w, h, family: d.family ?? 'bug', color: d.color ?? '#c33', size: d.size };
      if (im.width > 1 && !TOP[d.sprite]) this.dlook.set(id, v); return v;
    },
    tint: (im, cause) => cause === 'burn' ? tintOf(im, '#1e120a', 0.72) : tintOf(im, '#d4f6ff', 0.5),
    spark: (x, y, vx, vy, life, size, rgb, kind) => this.parts.spawn(kind === 'ember' ? PK.Ember : kind === 'dust' ? PK.Dust : PK.Glow, x, y, vx, vy, life, size, rgb),
  };
  /** 0 = full, 1 = reduced, 2 = minimal (set by the FPS governor in main.ts). */
  quality = 0;
  /** White hit-flash silhouette (plain sprite when Reduce flashing is on). */
  /** t108: per-enemy walked distance (2D gait phase). */
  private ewalk = new Map<number, { x: number; y: number; d: number }>();
  /** t293: limbs that came off; who had lost what when it was last drawn. */
  private limbFx = new LimbFx(); private limbSeen = new WeakMap<Enemy, { gone: number; at: number; low: number; x: number; y: number }>(); private headSeq = -1;
  private fl(im: Img): Img | HTMLCanvasElement { return this.g.reduceFlash ? im : flashOf(im); }
  /** t48: 2D canvas context loss (GPU reset under heavy load): skip drawing while lost, rebuild caches on restore. */
  lost = false;
  private scratch: HTMLCanvasElement | null = null;
  /** t297: a phone or tablet that can't keep up even with the fewest effects draws the map a little less fine from then on (1.5 instead of 2 dots per point): 44 % fewer pixels. */
  private dprMax = 2; private born = performance.now();
  setQuality(q: number) { if (q >= 2 && this.quality < 2 && this.coarse && this.dprMax > 1.5 && performance.now() - this.born > 15000) { this.dprMax = 1.5; this.resize(); } this.quality = Math.max(0, Math.min(2, q)); this.parts.cap = QUALITY_CAPS[this.quality]; this.g.dmgNumbers = this.quality < 2; }
  private lastT = 0;
  /** reel (a) Effects: flipbook fire / smoke / embers / shock rings / scorch on the 2D map */
  readonly fx2d = new Fx2D(); /** t257 */ private atk = new AttackTrack();
  private fx2dSeen = new WeakSet<Effect>();
  private fx2dDt = 0.016;
  private fxDeathCur = -1; private fxCombatCur = -1;
  /** View bounds in world px (culling). */
  private vx0 = 0; private vy0 = 0; private vx1 = 0; private vy1 = 0;
  private inView(x: number, y: number, m = 120) { return x > this.vx0 - m && x < this.vx1 + m && y > this.vy0 - m && y < this.vy1 + m; }
  private shadowSprite: HTMLCanvasElement | null = null;
  private ghosts = new Map<number, number>();
  /** Per-frame draw stats (FPS overlay). */
  drawn = { objs: 0, parts: 0 };
  constructor(readonly canvas: HTMLCanvasElement, readonly g: Game) {
    this.ctx = canvas.getContext('2d')!;
    this.g.combatFx ??= new CombatQueue();
    canvas.addEventListener('contextlost', (e) => { e.preventDefault(); this.lost = true; console.warn('[render] 2D canvas context lost'); });
    canvas.addEventListener('contextrestored', () => { this.lost = false; clearSpriteCaches(); clearWalkCache(); clearTopCache(); clearLimbArt(); clearTrackArt(); clearCaseArt(); clearGullArt(); clearVeilArt(); clearKing(); this.roadCol = ''; this.still = null; });
    this.resize();
    this.cam.zoom = this.minZoom; this.clamp();
  }
  /** Match the backing store to the element size (crisp on HiDPI / mobile). */
  resize() {
    const r = this.canvas.getBoundingClientRect();
    const fit = this.vw > 0 && Math.abs(this.cam.zoom - this.minZoom) < 1e-6;
    this.vw = Math.max(1, r.width || this.canvas.clientWidth || 800); this.vh = Math.max(1, r.height || this.canvas.clientHeight || 500);
    this.dpr = Math.min(this.dprMax, window.devicePixelRatio || 1);
    const W = Math.round(this.vw * this.dpr), H = Math.round(this.vh * this.dpr);
    if (this.canvas.width !== W || this.canvas.height !== H) { this.canvas.width = W; this.canvas.height = H; }
    // stay "fit to map" across layout changes (HUD panels / rotation) if we were fitted
    if (fit) this.cam.zoom = this.minZoom;
    this.clamp();
  }
  /** Zoom at which the whole map fits the view. */
  get minZoom() { const b = this.bounds; return Math.min(this.vw / (b.x1 - b.x0), this.vh / (b.y1 - b.y0)); }
  private _b: { x0: number; y0: number; x1: number; y1: number } | null = null;
  /** Camera bounds: the map, grown to include every lane entry/exit that lies off the map
   *  (e.g. El Morro's sea lane starts below the image) + a margin, so full zoom-out shows it. */
  get bounds() {
    if (this._b) return this._b;
    const m = this.g.map, P = 70; let x0 = 0, y0 = 0, x1 = m.width, y1 = m.height;
    for (const ln of m.lanes) for (const [x, y] of ln) {
      if (x < 0) x0 = Math.min(x0, x - P); if (y < 0) y0 = Math.min(y0, y - P);
      if (x > m.width) x1 = Math.max(x1, x + P); if (y > m.height) y1 = Math.max(y1, y + P);
    }
    return (this._b = { x0, y0, x1, y1 });
  }
  /** Fill the off-map margin with a mirror of the adjoining map strip (sea continues as sea). */
  private edgeFill(c: CanvasRenderingContext2D, bg: CanvasImageSource & { width: number; height: number }) {
    const b = this.bounds, m = this.g.map, kx = bg.width / m.width, ky = bg.height / m.height;
    const mir = (sx: number, sy: number, sw: number, sh: number, dx: number, dy: number, fx: number, fy: number) => {
      c.save(); c.translate(dx, dy); c.scale(fx, fy); c.drawImage(bg, sx * kx, sy * ky, sw * kx, sh * ky, 0, 0, sw, sh); c.restore();
    };
    const dB = b.y1 - m.height, dT = -b.y0, dR = b.x1 - m.width, dL = -b.x0;
    if (dB > 0) mir(0, m.height - dB, m.width, dB, 0, m.height + dB, 1, -1);
    if (dT > 0) mir(0, 0, m.width, dT, 0, 0, 1, -1);
    if (dR > 0) mir(m.width - dR, 0, dR, m.height, m.width + dR, 0, -1, 1);
    if (dL > 0) mir(0, 0, dL, m.height, 0, 0, -1, 1);
    if (dB > 0 && dL > 0) mir(0, m.height - dB, dL, dB, 0, m.height + dB, -1, -1);
    if (dB > 0 && dR > 0) mir(m.width - dR, m.height - dB, dR, dB, m.width + dR, m.height + dB, -1, -1);
    if (dT > 0 && dL > 0) mir(0, 0, dL, dT, 0, 0, -1, -1);
    if (dT > 0 && dR > 0) mir(m.width - dR, 0, dR, dT, m.width + dR, 0, -1, -1);
    // fade the margin so it reads as "beyond the map edge", not more map
    const fade = (x0: number, y0: number, x1: number, y1: number, rx: number, ry: number, rw: number, rh: number) => {
      const gr = c.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(10,14,20,0.15)'); gr.addColorStop(1, 'rgba(10,14,20,0.8)');
      c.fillStyle = gr; c.fillRect(rx, ry, rw, rh);
    };
    if (dB > 0) fade(0, m.height, 0, b.y1, b.x0, m.height, b.x1 - b.x0, dB);
    if (dT > 0) fade(0, 0, 0, b.y0, b.x0, b.y0, b.x1 - b.x0, dT);
    if (dR > 0) fade(m.width, 0, b.x1, 0, m.width, 0, dR, m.height);
    if (dL > 0) fade(0, 0, b.x0, 0, b.x0, 0, dL, m.height);
  }
  get maxZoom() { return 2.2; }
  clamp() {
    const c = this.cam, b = this.bounds, W = b.x1 - b.x0, H = b.y1 - b.y0;
    c.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, c.zoom));
    const vwW = this.vw / c.zoom, vhW = this.vh / c.zoom;
    c.x = vwW >= W ? b.x0 + (W - vwW) / 2 : Math.max(b.x0, Math.min(b.x1 - vwW, c.x));
    c.y = vhW >= H ? b.y0 + (H - vhW) / 2 : Math.max(b.y0, Math.min(b.y1 - vhW, c.y));
  }
  screenToWorld(sx: number, sy: number) { return { x: this.cam.x + sx / this.cam.zoom, y: this.cam.y + sy / this.cam.zoom }; }
  worldToScreen(wx: number, wy: number) { return { x: (wx - this.cam.x) * this.cam.zoom, y: (wy - this.cam.y) * this.cam.zoom }; }
  /** Zoom keeping the world point under (sx, sy) fixed. */
  zoomAt(sx: number, sy: number, factor: number) {
    const before = this.screenToWorld(sx, sy);
    this.cam.zoom = Math.max(this.minZoom, Math.min(this.maxZoom, this.cam.zoom * factor));
    this.cam.x = before.x - sx / this.cam.zoom; this.cam.y = before.y - sy / this.cam.zoom;
    this.clamp();
  }
  /** Centre the view on a world point (optionally at a zoom). */
  focus(wx: number, wy: number, zoom?: number) {
    if (zoom) this.cam.zoom = zoom;
    this.clamp();
    this.cam.x = wx - this.vw / this.cam.zoom / 2; this.cam.y = wy - this.vh / this.cam.zoom / 2;
    this.clamp();
  }
  pan(dxScreen: number, dyScreen: number) { this.cam.x += dxScreen / this.cam.zoom; this.cam.y += dyScreen / this.cam.zoom; this.clamp(); }

  private nightL: NightLight | null = null; readonly wreck = new BlocksFx(); private holes = new CratersFx(); readonly prints = new TracksFx(); readonly cases = new CasingsFx(); readonly gulls = new GullsFx(); private wallT: Tower | null = null;
  private tidyT = 0;
  /** The ground's grain when zoomed in (groundDetail2d.ts). Texture quality Low, or a device already struggling, keeps the plain map. */
  private gd: GroundDetail2D | null | undefined;
  private closeUp(c: CanvasRenderingContext2D, bg: CanvasImageSource, z: number, dt: number) {
    if (!this.g.map.terrain || this.quality >= 2) return;
    if (this.gd === undefined) this.gd = resolveGfx(this.coarse).tex === 256 ? null : new GroundDetail2D(this.coarse ? 140 : 280);
    this.gd?.draw(c, bg, this.g.map, z, this.vx0, this.vy0, this.vx1, this.vy1, dt < 0.03);
  }
  /** t297: the painted map, its mirrored margins and the ground's grain, kept as one picture while the camera stands still (that is nearly always): one copy
   * instead of up to a dozen scaled pictures and fades on every frame, a third of the whole map view's drawing. */
  private still: { cv: HTMLCanvasElement; c: CanvasRenderingContext2D; key: string; bg: unknown } | null = null; private stillKey = ''; private stillN = 0;
  private ground(c: CanvasRenderingContext2D, bg: CanvasImageSource & { width: number; height: number }, z: number, dt: number, shaking: boolean) {
    const g = this.g, W = this.canvas.width, H = this.canvas.height, key = `${this.cam.x.toFixed(3)} ${this.cam.y.toFixed(3)} ${z.toFixed(5)} ${W} ${H} ${this.quality >= 2}`, k = this.still;
    if (!shaking) { this.stillN = key === this.stillKey ? this.stillN + 1 : 0; this.stillKey = key; if (k && k.key === key && k.bg === bg) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(k.cv, 0, 0); c.restore(); return; } }
    this.edgeFill(c, bg); c.drawImage(bg, 0, 0, g.map.width, g.map.height); this.closeUp(c, bg, z, dt);
    if (shaking || this.stillN < 4 || (this.gd && !this.gd.still)) return; // (only what was just drawn in full is kept: nothing else is on the canvas yet)
    let q = k; if (!q) { const cv = document.createElement('canvas'), x = cv.getContext('2d', { alpha: false }); if (!x) return; q = this.still = { cv, c: x, key: '', bg: null }; }
    if (q.cv.width !== W || q.cv.height !== H) { q.cv.width = W; q.cv.height = H; } q.c.drawImage(this.canvas, 0, 0); q.key = key; q.bg = bg;
  }
  draw(v: ViewState) {
    const { ctx: c, g } = this;
    const now = performance.now(), rdt = this.lastT ? Math.min(0.1, (now - this.lastT) / 1000) : 0.016; this.lastT = now;
    const gdt = g.paused ? 0 : rdt * g.speed * (g.slowT > 0 ? DEATH_TUNE.bossSlow.k : 1);
    if (this.lost) return; if (now - this.tidyT > 1000) { this.tidyT = now; tidyTop(); }
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; c.filter = 'none';
    c.fillStyle = '#141a14'; c.fillRect(0, 0, this.canvas.width, this.canvas.height);
    const z = this.cam.zoom * this.dpr;
    const sh = g.shakeAmt / this.cam.zoom, sx = sh ? (Math.random() * 2 - 1) * sh : 0, sy = sh ? (Math.random() * 2 - 1) * sh : 0;
    c.setTransform(z, 0, 0, z, (-this.cam.x + sx) * z, (-this.cam.y + sy) * z);
    this.fx2d.beginAttached();
    this.vx0 = this.cam.x; this.vy0 = this.cam.y; this.vx1 = this.cam.x + this.vw / this.cam.zoom; this.vy1 = this.cam.y + this.vh / this.cam.zoom;
    const bg = IMG['map:' + g.map.image];
    if (bg) this.ground(c, bg as never, z, rdt, !!sh); else { c.fillStyle = '#6aa84f'; c.fillRect(0, 0, g.map.width, g.map.height); }
    this.holes.light = this.coarse || this.vw < 800 || this.quality >= 2; this.holes.draw(c, g, gdt, (x, y, m) => this.inView(x, y, m)); drawTunnels(c, g, (x, y, m) => this.inView(x, y, m)); // craters, under the light of the hour
    this.prints.level = this.coarse || this.vw < 800 || this.quality >= 2 ? 2 : this.quality; this.prints.draw(c, g, z, this.vx0, this.vy0, this.vx1, this.vy1); // treads, footprints, claw marks
    const mix = g.dayMix, visualN = visualNightness(mix.u), night = visualN > 0.02 ? (this.nightL ??= new NightLight()) : null, nx = 40; // t215 (nx: the screen shake must not uncover an edge) GMMG-48: fades in with the night
    if (night) { night.update(g, this.vx0 - nx, this.vy0 - nx, this.vx1 + nx, this.vy1 + nx, this.vw, gdt); night.lay(c, this.vx0 - nx, this.vy0 - nx, this.vx1 + nx, this.vy1 + nx, visualN); }
    const dw = dawnWeight(mix.u);
    const tint = dw > 0 || mix.phase === 'dawn' ? '#ffe0bc' : MAP_TINT[mix.phase === 'sunset' ? 'sunset' : g.light];
    const tk = dw > 0 || mix.phase === 'dawn' ? dw : goldenness(mix.u); if (tint && tk > 0.02) { c.globalAlpha = tk; c.globalCompositeOperation = 'multiply'; c.fillStyle = tint; c.fillRect(this.vx0 - nx, this.vy0 - nx, this.vx1 - this.vx0 + nx * 2, this.vy1 - this.vy0 + nx * 2); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; } // t250
    for (const sc of g.shortcuts) this.shortcutTrail(sc);
    for (const d of g.decals) if (this.inView(d.x, d.y) && !g.craters.at(d.x, d.y)) this.decal(d.x, d.y, d.r, d.ang, d.t); // (where a hole opened, one sees the hole)
    this.cases.level = this.prints.level; this.cases.ground(c, g, z, this.vx0, this.vy0, this.vx1, this.vy1); // t272: spent cartridge cases (over the dark of the night, like the troops: brass catches what light there is)
    this.wreck.light = this.coarse || this.vw < 800 || this.quality >= 2; this.wreck.update(gdt); this.wreck.drawGround(c, g, (x, y, m) => this.inView(x, y, m)); // walls and structures blown apart
    this.gulls.level = this.prints.level; this.gulls.ground(c, g, z, this.cam.zoom, this.vx0, this.vy0, this.vx1, this.vy1, mix.n); // t276: the gulls' shadows
    if ((v.placing && towerById(v.placing).kind === 'farm') || v.selTower?.isFarm) this.gridOverlay(v);
    this.auras(v);
    for (const p of g.pads) if (!p.building) this.pad(p, p === v.selPad);
    for (const p of g.pickups) if (this.inView(p.x, p.y)) this.pickup(p);
    // y-sorted world objects (culled)
    this.fx2d.drawMarks(c); // t257
    for (const pl of g.acidPools) if (this.inView(pl.x, pl.y, 80)) this.acidPool(pl);
    if (g.vines.busy) this.vineRoads(g);
    mendGround(c, g, (x, y, r) => this.inView(x, y, r)); veilShade(c, g, (x, y, r) => this.inView(x, y, r), mix.n); // t265, t286
    if (g.diggers.heaps.length || g.enemies.some((e) => e.dig)) digGround(c, g, (x, y, r) => this.inView(x, y, r), SCALE.sprite); // t300
    if (g.drakes.flames.length) this.drakeFires(); for (const m of g.drakes.marks()) if (this.inView(m.x, m.y, 460)) this.drakeMark(m); // t272
    for (const e of g.enemies) if (e.roll?.s === 'wind' && this.inView(e.x, e.y, 460)) this.rollMark(e); // t269
    for (const e of g.enemies) if (e.chu && this.inView(e.x, e.y, 300)) this.chupaMark(e); // t289
    for (const f of g.rifts.flights) this.riftRing(f);
    const up = (g.overrun as unknown as Overrun | null)?.uplink; if (up?.at && this.inView(up.at.x, up.at.y, 260)) this.landing(up); // t256
    // t107: death debris — new events, physics, scorch marks under the world
    const mob = this.coarse || this.vw < 800;
    this.debris.cap = mob ? DEATH_TUNE.capMobile : DEATH_TUNE.caps2d[this.quality];
    this.debris.heavy = mob || this.quality >= 2 || g.enemies.length > DEATH_TUNE.heavyFoes;
    this.bugs.take(g.deaths, g.deathSeq, Math.round(BUG_MAX.map[this.quality] * (mob ? 0.6 : 1)), g.time, (d) => this.inView(d.x, d.y, 60) && !!topArt(fallArt(ENEMIES[d.id].sprite))); this.bugs.step(gdt, (f, b) => this.bugBeat(f, b)); // t292
    this.debris.consume(g.deaths, g.deathSeq, this.dsrc, (x, y) => this.inView(x, y, 120), this.bugs.now);
    this.falls.take(g.deaths, g.deathSeq, (x, y) => standH(g.map, x, y), g.time).forEach((f) => { if (this.inView(f.x, f.y, 60)) g.noise('c_wingfall', f.x, f.y, { lift: 4 }); }); this.falls.step(gdt, (f) => this.fallLands(f)); // t267
    this.downs.take(g.deaths, g.deathSeq, (d) => { const B = BUGS[FALL[d.id].sprite]; return FALL[d.id].air ? (B.fly + 5) * FALL_M / (B.ppu ?? 20) : 0; }, g.time); this.downs.step(gdt, (f, b) => this.downBeat(f, b)); // t282
    this.debris.update(gdt); this.heads(); this.limbFx.step(gdt);
    this.debris.drawGround(c); this.limbFx.ground(c, (x, y, r) => this.inView(x, y, r));
    this.popfx.cap = mob ? 30 : this.quality >= 2 ? 45 : 90;
    this.popfx.consume(g, (x, y) => this.inView(x, y, 120), mob || this.quality >= 2, this.bugs.now);
    this.popfx.update(gdt);
    this.popfx.drawMarks(c);
    const objs: { y: number; f: () => void }[] = [];
    const sel = new Set(v.selSquads);
    for (const b of g.buildings) objs.push({ y: b.y + 30, f: () => this.building(b, b === v.selBuilding) });
    for (const t of g.towers) if (this.inView(t.x, t.y, 200)) objs.push({ y: t.y, f: () => this.tower(t, t === v.selTower, v.selTower) });
    for (const pr of g.props) if (this.inView(pr.x, pr.y, 120)) objs.push({ y: pr.y, f: () => this.prop(pr) });
    for (const e of g.envs) if (this.inView(e.x, e.y, 160)) objs.push({ y: e.y + 20, f: () => this.env(e, v) });
    for (const o of g.obstacles) if (this.inView(o.x, o.y)) objs.push({ y: o.y, f: () => this.obstacle(o) });
    for (const b of g.barriers) if (this.inView(b.x, b.y)) objs.push({ y: b.y, f: () => this.barrier(b, b === v.selBarrier) });
    for (const p of g.parked) if (this.inView(p.x, p.y, 120)) objs.push({ y: p.y, f: () => this.parkedVeh(p) });
    const mp = g.net !== 'solo';
    for (const u of g.units) if (!u.garrison && this.inView(u.x, u.y, u.data.flies ? 220 : undefined)) objs.push({ y: u.y + (u.data.flies ? 400 : 0), f: () => this.scaled(u.x, u.y + 14, () => { if (mp && g.mode === 'coop') this.ownerRing(u.x, u.y + 12, 13, PCOLORS[u.squad.owner] ?? '#fff'); this.unit(u, sel.has(u.squad) || v.selSquad === u.squad); if (u.possessedBy >= 0 && !mp) this.possessBadge(u.x, u.y - 34, u.possessedBy); }) });
    for (const m of g.levi.marks()) if (this.inView(m.x, m.y, 60)) objs.push({ y: 9e3, f: () => this.stepMark(m) }); // t258: over the towers, under its body
    const fog = g.overrun?.fog?.any ? g.overrun.fog : null, lost: Enemy[] = fog && !fog.thin ? g.enemies.filter((e) => fog.lost(e)) : [], gone = new Set(lost); // t291: out in the fog of a Fog Hunt
    const over = g.enemies.filter((e) => !e.data.flying && g.veils.above(e)); // t286: who stands in the Beekeeper's smoke and can still be shot: drawn over it
    for (const e of g.enemies) if (!e.data.flying && !over.includes(e) && !gone.has(e) && this.inView(e.x, e.y, isLevi(e) ? 260 : e.data.id === 'boss_worms' ? 170 : undefined)) objs.push({ y: isLevi(e) ? e.y + 1e4 : e.chu?.s === 'drain' ? e.y + 60 : e.y, f: () => this.scaled(e.x, e.y, () => this.enemy(e)) });
    for (const m of this.armas.fallen(g)) if (this.inView(m.x, m.y, 60)) objs.push({ y: m.y - 8, f: () => this.scaled(m.x, m.y, () => this.armaFall(m)) }); // t269
    for (const m of this.chupas.fallen(g)) if (this.inView(m.x, m.y, 60)) objs.push({ y: m.y - 8, f: () => this.scaled(m.x, m.y, () => this.chupaFall(m)) }); // t289
    for (const m of this.fallen(g)) objs.push({ y: m.e.y, f: () => this.scaled(m.e.x, m.e.y, () => this.kingFall(m)) }); // t266
    for (const f of this.downs.list) if (this.inView(f.x, f.y, 260)) objs.push({ y: f.kind.air || (f.id === 'boss_leviathan' && f.t < f.kind.move * 0.66) ? f.y + 1e4 : f.y - 10, f: () => this.down(f) }); // t282
    for (const f of this.bugs.list) if (this.inView(f.x, f.y, 60)) objs.push({ y: f.y - 14, f: () => this.scaled(f.x, f.y, () => this.bugDown(f)) }); // t292
    for (const e of g.allies) if (this.inView(e.x, e.y)) objs.push({ y: e.y, f: () => this.scaled(e.x, e.y, () => this.enemy(e)) });
    objs.sort((a, b) => a.y - b.y).forEach((o) => o.f());
    this.wreck.drawAir(c); this.cases.over(c, g);
    this.webs(g);
    mendAir(c, g, (x, y, r) => this.inView(x, y, r), this.quality >= 2 || g.enemies.length > 90); // t265
    for (const s of g.smokeClouds) if (this.inView(s.x, s.y, s.r)) this.smokeCloud(s);
    veilAir(c, g, (x, y, r) => this.inView(x, y, r), mob || this.quality >= 2); for (const e of over) this.scaled(e.x, e.y, () => this.enemy(e)); // t286
    night?.lay(c, this.vx0 - nx, this.vy0 - nx, this.vx1 + nx, this.vy1 + nx, 0.3);
    this.drawn.objs = objs.length;
    // Auto Army badge: green ⟳ when the squad runs its role AI, amber ⏸ while a manual order overrides it
    for (const q of g.squads) if (q.auto && q.alive) {
      const u = q.units.find((x) => x.alive); if (!u || !this.inView(u.x, u.y)) continue;
      const bx = u.x + 13, by = u.y - 30, c = this.ctx;
      c.beginPath(); c.arc(bx, by, 7.5, 0, Math.PI * 2); c.fillStyle = q.manual ? 'rgba(80,50,0,0.85)' : 'rgba(10,60,30,0.85)'; c.fill();
      c.lineWidth = 2; c.strokeStyle = q.manual ? '#ffc04a' : '#6cf59a'; c.stroke();
      c.fillStyle = q.manual ? '#ffc04a' : '#bfffd5'; c.font = 'bold 10px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(q.manual ? 'II' : 'A', bx, by + 0.5); c.textBaseline = 'alphabetic';
    }
    this.debris.draw(c, this.vx0 - 60, this.vy0 - 60, this.vx1 + 60, this.vy1 + 60); this.limbFx.draw(c, (x, y, r) => this.inView(x, y, r));
    this.popfx.drawShards(c);
    for (const f of this.falls.list) if (this.inView(f.x, f.y, 160)) this.falling(f, gdt); // t267
    for (const e of g.enemies) if (e.data.flying && this.inView(e.x, e.y)) this.scaled(e.x, e.y, () => this.enemy(e));
    for (const w of g.rifts.wrecks) if (this.inView(w.x, w.y, 200)) this.riftWreck(w, gdt);
    if (up?.at && up.flight > 0) this.rescueFlight(up);
    this.gulls.over(c, g); // t276
    this.emitAmbient(gdt);
    // Harbor Beacon: constant lighthouse shaft (not a blink) while locked
    for (const tw of g.towers) {
      const bt = tw.combat?.beamTo;
      if (!bt || !bt.alive || tw.data.id !== 'unsc_beacon') continue;
      const lock = tw.combat!.lockT, cap = tw.t.combat?.lockRampMax ?? 2;
      const heat = Math.min(1, lock * (tw.t.combat?.lockRamp ?? 0.25) / Math.max(0.01, cap));
      const vk = tw.t.visual.scale ?? 1, mx = tw.x, my = tw.y + 6 + (12 - 77 * vk * vk) * SCALE.sprite; // t247: from the lantern as drawn (naval() below), also on the big maps
      this.lighthouseBeam(mx, my, bt.x, bt.y, 5 + tw.tier * 2.5 + heat * 6, heat);
    }
    for (const p of g.projectiles) if (this.inView(p.x, p.y, 40 + p.height)) this.projectile(p, gdt);
    for (const a of g.acids) this.acid(a);
    const fewFx2d = mob || this.quality >= 2 || g.enemies.length > 90;
    this.fx2dDt = gdt; this.fx2d.cap = fewFx2d ? 260 : 700; this.fx2d.reduceFlash = !!g.reduceFlash; this.fx2d.update(gdt);
    this.combatEffects();
    this.fx2d.drawGround(c);
    this.parts.update(gdt);
    this.parts.draw(c, this.vx0 - 20, this.vy0 - 20, this.vx1 + 20, this.vy1 + 20);
    this.drawn.parts = this.parts.n;
    for (const e of g.effects) if (e.kind === 'beam' || this.inView(e.x, e.y, 200)) this.effect(e);
    this.fx2d.draw(c, this.vx0 - 80, this.vy0 - 80, this.vx1 + 80, this.vy1 + 80);
    for (const t of g.towers) if (t.sweep) this.sweepFx(t);
    for (const st of g.strikes) this.strike(st, gdt);
    if (fog) { (this.fogMap ??= new FogMap()).draw(c, g, fog, this.vx0 - nx, this.vy0 - nx, this.vx1 + nx, this.vy1 + nx, this.vw, gdt, mix.n, fog.thin); this.fogMap.eyes(c, g, fog, lost.filter((e) => this.inView(e.x, e.y)), g.time); } // t291
    // Hive Rounds buy stations (Overrun): coloured pad + icon + name on the tactical map
    { const ov = g.overrun as unknown as { stations?: { id: string; x: number; y: number }[]; stationLabel?: (id: string) => { name: string; color: string; price: string } | undefined } | null;
      for (const st of ov?.stations ?? []) { const lb = ov?.stationLabel?.(st.id); if (!lb) continue;
        c.globalAlpha = 0.35; c.fillStyle = lb.color; c.beginPath(); c.arc(st.x, st.y, 22, 0, 7); c.fill(); c.globalAlpha = 1;
        this.ringAt(st.x, st.y, 22, lb.color, 3); this.label(st.x, st.y - 30, `${lb.name} · ${lb.price}`, '#fff', 12); } }
    // t234: players' names over whoever they are playing (towers carry their own badge)
    for (const p of playersOnField(g, g.overrun as unknown as Overrun | null)) if (!('cell' in p.o) && this.inView(p.o.x, p.o.y)) this.possessBadge(p.o.x, p.o.y - ('lateral' in p.o ? p.o.data.radius + 16 : 34), p.pid);
    // t197: fallen squadmates waiting for a revive
    for (const p of (g.overrun as unknown as { downed?: () => { bodyX: number; bodyY: number; reviveK: number; reviver: number }[]; nameOf(p: unknown): string } | null)?.downed?.() ?? []) {
      const nm = (g.overrun as unknown as { nameOf(p: unknown): string }).nameOf(p); this.ringAt(p.bodyX, p.bodyY, 16, '#ff5a78', 4);
      this.label(p.bodyX, p.bodyY - 26, p.reviver >= 0 ? `${nm} · reviving ${Math.round(p.reviveK * 100)}%` : `${nm} is down`, '#ffb3c1', 13);
    }
    if (up?.at) this.label(up.at.x, up.at.y - up.ov.px(UPLINK.radiusM) * TIDE.squash - 16, up.held ? 'Landing spot' : 'Landing spot: get in the circle', up.held ? '#81ffe1' : '#ffb3a6', 15);
    const mission = g.overrun?.rounds, post = mission?.signal;
    if (mission && post) {
      const rescue = post.kind === 'rescue', color = rescue ? '#81ffe1' : '#ffd085';
      const radius = mission.ov.px(SIGNAL.radiusM);
      this.ringAt(post.x, post.y, radius, color, 3);
      this.label(post.x, post.y - radius - 10, rescue ? 'Rescue beacon' : 'Field relay', color, 14);
    }
    // rally points: barracks always (faint), selected squads full with waypoint / patrol lines
    for (const b of g.buildingsOf('barracks')) if (b !== v.selBuilding) { c.globalAlpha = 0.5; this.flag(b.door, b.rally, '#ffd84a'); c.globalAlpha = 1; }
    for (const q of (v.selSquads.length ? v.selSquads : v.selSquad ? [v.selSquad] : [])) if (q.alive) this.rally(q);
    const rb = v.rallyFor ?? (v.selBuilding?.data.id === 'barracks' ? v.selBuilding : null);
    if (rb) this.flag(rb.door, rb.rally, '#ffd84a');
    if (v.patrolMode) for (let i = 0; i < v.patrolPts.length; i++) { const p = v.patrolPts[i]; this.ringAt(p.x, p.y, 12, '#b6f78f', 3); this.label(p.x, p.y - 18, `${i + 1}`, '#b6f78f', 12); }
    if (v.power === 'mac' && v.mouse) this.macPreview(v.mouse.x, v.mouse.y);
    if (v.power === 'heal' && v.mouse) { c.setLineDash([8, 6]); this.ringAt(v.mouse.x, v.mouse.y, HEAL.radius, '#9ff7b0', 3); c.setLineDash([]); }
    if (v.rallyFor && v.mouse) { c.globalAlpha = 0.7; this.ringAt(v.mouse.x, v.mouse.y, 22, '#ffd84a', 3); c.globalAlpha = 1; }
    if (v.placing && v.mouse && towerById(v.placing).kind === 'path') this.roadGhost(v.placing, v.mouse);
    else if (v.placing && v.hoverCell) { this.waterZones(v.placing); this.ghost(v.placing, v.hoverCell); }
    if (v.deploying && v.mouse) { c.globalAlpha = 0.7; this.ringAt(v.mouse.x, v.mouse.y, 24, '#7fd3ff', 3); c.globalAlpha = 1; }
    if (v.box) this.dragBox(v.box);
    for (const t of g.telegraphs) this.telegraph(t);
    for (const p of g.pings) this.ping(p);
    this.shockwaves();
    for (const st of g.strikes) if (st.kind === 'nuke') this.nukeLight(st);
  }
  /** Owner colour ellipse under co-op towers / troops. */
  /** 👁 badge over a tower / troop someone is driving in first person (co-op allies see who). */
  private possessBadge(x: number, y: number, pid: number) {
    const c = this.ctx, col = PCOLORS[pid] ?? '#fff', mp = this.g.net !== 'solo';
    c.save(); c.font = 'bold 12px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    const label = mp ? callOf(pid) : '👁', w = c.measureText(label).width + 10;
    c.fillStyle = 'rgba(10,14,24,.78)'; c.strokeStyle = col; c.lineWidth = 1.5;
    c.beginPath(); c.roundRect(x - w / 2, y - 9, w, 18, 9); c.fill(); c.stroke();
    c.fillStyle = '#fff'; c.fillText(label, x, y + 1); c.restore();
  }
  private ownerRing(x: number, y: number, r: number, col: string) {
    const c = this.ctx; c.globalAlpha = 0.85; c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.ellipse(x, y, r, r * 0.42 * this.rnd, 0, 0, 7); c.stroke();
    c.globalAlpha = 0.18; c.fillStyle = col; c.fill(); c.globalAlpha = 1;
  }
  /** Versus: red pulsing warning where a major / boss card is about to spawn (2 s ahead). */
  private telegraph(t: { x: number; y: number; t: number; dur: number; label: string }) {
    const c = this.ctx, k = t.t / t.dur, pulse = 0.5 + 0.5 * Math.sin(t.t * 14);
    c.globalAlpha = 0.25 + 0.35 * pulse; c.fillStyle = '#ff2a2a'; c.beginPath(); c.arc(t.x, t.y, 70 + 30 * k, 0, 7); c.fill();
    c.globalAlpha = 1; this.ringAt(t.x, t.y, 70 + 30 * k, '#ff4a4a', 4);
    c.setLineDash([10, 8]); this.ringAt(t.x, t.y, 110 - 40 * k, '#ffb0b0', 2); c.setLineDash([]);
    this.label(t.x, t.y - 96, `⚠ ${t.label} in ${Math.max(0, t.dur - t.t).toFixed(1)}s`, '#ff6b6b', 18, 4);
  }
  private ping(p: { x: number; y: number; kind: string; pid: number; t: number }) {
    const c = this.ctx, col = PCOLORS[p.pid] ?? '#fff', k = (p.t % 1.2) / 1.2;
    const info = p.kind === 'defend' ? { icon: '🛡', text: 'DEFEND HERE', c2: '#7fd3ff' } : p.kind === 'attack' ? { icon: '⚔', text: 'ATTACK HERE', c2: '#ffb35a' } : { icon: '⚠', text: 'ENEMY SPAWNING', c2: '#ff6b6b' };
    c.globalAlpha = Math.max(0, 1 - k); this.ringAt(p.x, p.y, 20 + k * 60, info.c2, 4); c.globalAlpha = 1;
    this.ringAt(p.x, p.y, 18, col, 4);
    c.fillStyle = col; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - 10, p.y - 26); c.lineTo(p.x + 10, p.y - 26); c.closePath(); c.fill();
    this.label(p.x, p.y - 40, `${info.icon} ${info.text}`, info.c2, 16, 4);
    this.label(p.x, p.y - 58, callOf(p.pid), col, 13, 3);
  }
  /** Shockwave ripple: the frame inside an expanding annulus is redrawn slightly magnified
   *  (cheap refraction) plus a bright ring. Screen-space, one drawImage per ripple. */
  private shockwaves() {
    const c = this.ctx, g = this.g;
    if (!g.shocks.length) return;
    const z = this.cam.zoom * this.dpr, refr = this.quality < 2 && !g.reduceFlash, first = g.shocks.length - 3;
    let snap: HTMLCanvasElement | null = null;
    if (refr) {
      const W = this.canvas.width >> 1, H = this.canvas.height >> 1;
      snap = this.scratch ??= document.createElement('canvas');
      if (snap.width !== W || snap.height !== H) { snap.width = W; snap.height = H; }
      const sc = snap.getContext('2d')!; sc.globalCompositeOperation = 'copy'; sc.drawImage(this.canvas, 0, 0, W, H);
    }
    for (let i = 0; i < g.shocks.length; i++) {
      const s = g.shocks[i];
      const k = s.t / s.dur, r = s.r * (0.15 + 0.85 * Math.sqrt(k)), w = Math.max(10, s.r * 0.18) * (1 - k * 0.5);
      if (snap && i >= first) {
        const p = this.worldToScreen(s.x, s.y), cx = p.x * this.dpr, cy = p.y * this.dpr, R = r * z, W = w * z, m = 1.06 - 0.04 * k;
        c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
        c.beginPath(); c.arc(cx, cy, R + W, 0, 6.283); c.arc(cx, cy, Math.max(1, R - W), 0, 6.283, true); c.clip();
        c.globalAlpha = 0.9 * (1 - k);
        c.drawImage(snap, cx - cx * m, cy - cy * m, this.canvas.width * m, this.canvas.height * m);
        c.restore();
      }
      c.globalAlpha = (g.reduceFlash ? 0.3 : 0.7) * (1 - k); c.globalCompositeOperation = 'lighter';
      this.ringAt(s.x, s.y, r, '#fff3d0', Math.max(2, w * 0.35));
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1;
    }
  }
  private dragBox(b: { x0: number; y0: number; x1: number; y1: number }) {
    const c = this.ctx, x = Math.min(b.x0, b.x1), y = Math.min(b.y0, b.y1), w = Math.abs(b.x1 - b.x0), h = Math.abs(b.y1 - b.y0);
    const t = this.g.time;
    c.fillStyle = 'rgba(127,211,255,0.12)'; c.fillRect(x, y, w, h);
    c.strokeStyle = '#7fd3ff'; c.lineWidth = 2 / this.cam.zoom; c.setLineDash([8 / this.cam.zoom, 5 / this.cam.zoom]); c.lineDashOffset = -t * 30;
    c.strokeRect(x, y, w, h); c.setLineDash([]); c.lineDashOffset = 0;
    // corner brackets
    c.lineWidth = 3 / this.cam.zoom; const L = Math.min(14 / this.cam.zoom, w / 3, h / 3);
    c.beginPath();
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { c.moveTo(cx + dx * L, cy); c.lineTo(cx, cy); c.lineTo(cx, cy + dy * L); }
    c.stroke();
    // highlight troops inside
    for (const u of this.g.units) if (!u.garrison && u.alive && u.data.role !== 'worker' && u.x >= x && u.x <= x + w && u.y >= y && u.y <= y + h) this.ringAt(u.x, u.y + 12, 13, 'rgba(255,255,255,0.8)', 2);
  }
  /** Ambient flora pollen + drifting leaves, Marine dust kick-up. */
  private emitAmbient(dt: number) {
    if (!dt) return;
    const P = this.parts, q = this.quality;
    if (q < 2) for (const t of this.g.towers) {
      if (!FLORA_TOWERS.has(t.data.id) || !this.inView(t.x, t.y, 60)) continue;
      const rate = (t.data.id === 'sunflower' ? 2.6 : 1.1) * (q ? 0.4 : 1) * (1 + t.tier * 0.4);
      if (Math.random() < rate * dt) P.spawn(PK.Pollen, t.x + (Math.random() - 0.5) * 50, t.y - 10 - Math.random() * 30, (Math.random() - 0.5) * 8, -6 - Math.random() * 8, 3 + Math.random() * 2, 1.4 + Math.random(), t.data.id === 'sunflower' ? 0xfff27a : 0xe9ffb0);
      if (Math.random() < rate * 0.35 * dt) P.spawn(PK.Leaf, t.x + (Math.random() - 0.5) * 60, t.y - 30 - Math.random() * 20, 6 + Math.random() * 10, 10 + Math.random() * 8, 3.5, 3 + Math.random() * 2, Math.random() < 0.5 ? 0x6fae3c : 0x9cc94a);
    }
    for (const u of this.g.units) {
      if (!u.moving || u.garrison || u.dropT > 0 || u.data.flies || !this.inView(u.x, u.y, 30)) continue;
      const vehicle = !!u.data.vehicle, rate = (vehicle ? 14 : 5) * (q === 2 ? 0.3 : 1);
      if (Math.random() < rate * dt) P.spawn(PK.Dust, u.x + (Math.random() - 0.5) * (vehicle ? 26 : 10), u.y + 13, (Math.random() - 0.5) * 20 - u.facing * 15, -4 - Math.random() * 6, 0.6, vehicle ? 5 : 3, 0xcdb894);
      if (u.stimT > 0 && Math.random() < 10 * dt) P.spawn(PK.Glow, u.x, u.y - 8, (Math.random() - 0.5) * 20, -20, 0.4, 7, 0xff7ad1);
    }
  }
  private sweepFx(t: Tower) {
    const c = this.ctx, a = t.aim, len = t.range(t.t.combat!.range) * 1.35, fx = t.x, fy = t.y - 16, ex = fx + Math.cos(a) * len, ey = fy + Math.sin(a) * len;
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = 'rgba(255,40,70,0.45)'; c.lineWidth = 22; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = 'rgba(255,200,210,0.95)'; c.lineWidth = 6; c.beginPath(); c.moveTo(fx, fy); c.lineTo(ex, ey); c.stroke();
    c.restore();
    for (let i = 0; i < 4; i++) { const k = Math.random(); this.parts.spawn(PK.Glow, fx + (ex - fx) * k, fy + (ey - fy) * k, (Math.random() - 0.5) * 60, (Math.random() - 0.5) * 60, 0.35, 10, 0xff4466); }
    this.additive(IMG.fx_boom_fire, ex, ey, 60, this.g.time * 4, 0.7);
  }
  private roadGhost(id: string, m: { x: number; y: number }) {
    const spot = this.g.roadSpot(m), d = towerById(id), b = d.tiers[0].barrier!;
    const p = spot ?? m;
    if (b.blastRadius) { this.range(p.x, p.y, b.blastRadius, !!spot); } else this.ringAt(p.x, p.y, 26, spot ? '#b6f78f' : '#ff8a7a', 3);
    this.ctx.globalAlpha = 0.7; const bt = topArt(d.sprite + '_0'), im = body(d.sprite, 0); if (bt) this.putTop(this.ctx, bt, 0, 0, p.x, p.y + 6, 1 / TOP_SHARP); else if (im) { const [w, h] = this.fitWH(im, 58); this.feet(im, p.x, p.y + 16, w, h); } this.ctx.globalAlpha = 1;
  }
  private env(e: EnvStructure, v: ViewState) {
    const w = this.wreck.struct(this.g, 'env', this.g.envs.indexOf(e)), sz = e.kind === 'watchtower' ? 150 : e.kind === 'garita' ? 120 : 130, footY = e.y + 36;
    const et = w && !w.n ? null : this.builtTop(e.sprite, e.sprite, e.x, e.y + 8, 0, 0, 1, true, w); if (!et) { if (!e.broken) this.shadowAt(e.x + 8, footY - 6, sz * 0.46, sz * 0.15, 0.42); const whole = IMG[e.sprite] ?? body(e.sprite), im = whole && this.wreck.sprite(this.g, 'env', this.g.envs.indexOf(e), whole); if (im) { const [iw, ih] = this.fitWH(im, sz); this.feet(im, e.x, footY, iw, ih); } }
    if (e.broken) return;
    const n = e.garrisoned.length, slots = e.gSlots();
    const hot = v.selSquads.length > 0 && v.mouse && Math.hypot(v.mouse.x - e.x, v.mouse.y - e.y) < 70;
    if (hot) { this.ctx.setLineDash([6, 5]); this.ringAt(e.x, e.y + 10, 66, '#ffd84a', 2.5); this.ctx.setLineDash([]); }
    this.label(e.x, footY + 10, `${'●'.repeat(n)}${'○'.repeat(slots - n)}`, n ? '#7fd3ff' : 'rgba(255,255,255,0.7)', 11);
    if (hot || n) this.label(e.x, footY - sz * 0.82, `${e.gName()} · −50% dmg · +35% range`, '#fff', 11);
  }
  /** Road colour sampled from the map art (so an opened shortcut matches the roads). */
  private roadCol: string | null = null;
  private roadColor(): string {
    if (this.roadCol) return this.roadCol;
    const bg = IMG['map:' + this.g.map.image];
    if (!bg) return '#8a6c48';
    try {
      const cv = document.createElement('canvas'); cv.width = cv.height = 1;
      const x = cv.getContext('2d')!, P = this.g.paths[0];
      let r = 0, gg = 0, b = 0; const N = 9;
      for (let i = 1; i <= N; i++) {
        const q = P.at(P.length * i / (N + 1));
        x.drawImage(bg, q.x - 4, q.y - 4, 8, 8, 0, 0, 1, 1);
        const d = x.getImageData(0, 0, 1, 1).data; r += d[0]; gg += d[1]; b += d[2];
      }
      this.roadCol = `rgb(${Math.round(r / N)},${Math.round(gg / N)},${Math.round(b / N)})`;
    } catch { this.roadCol = '#8a6c48'; }
    return this.roadCol;
  }
  /** Blocked shortcut: overgrown dashed trail + sign. Open: a real road with direction chevrons. */
  private shortcutTrail(sc: Shortcut) {
    const c = this.ctx, W = this.g.map.pathWidth, z = this.cam.zoom, { a, b } = sc;
    const ang = Math.atan2(b.y - a.y, b.x - a.x), m = sc.mid;
    c.save(); c.lineCap = 'round';
    if (sc.open) {
      c.strokeStyle = 'rgba(40,28,16,0.55)'; c.lineWidth = W + 10; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.strokeStyle = this.roadColor(); c.lineWidth = W; c.stroke();
      c.strokeStyle = 'rgba(255,255,255,0.08)'; c.lineWidth = W * 0.45; c.stroke();
      // chevrons show the enemy direction
      c.strokeStyle = 'rgba(255,210,122,0.55)'; c.lineWidth = 4;
      const L = sc.length, off = (this.g.time * 40) % 70;
      for (let d = 50 + off; d < L - 40; d += 70) {
        const px = a.x + Math.cos(ang) * d, py = a.y + Math.sin(ang) * d;
        c.beginPath();
        c.moveTo(px - Math.cos(ang - 0.6) * 12, py - Math.sin(ang - 0.6) * 12); c.lineTo(px, py);
        c.lineTo(px - Math.cos(ang + 0.6) * 12, py - Math.sin(ang + 0.6) * 12); c.stroke();
      }
    } else {
      c.setLineDash([W * 0.55, W * 0.4]);
      c.strokeStyle = 'rgba(60,42,24,0.42)'; c.lineWidth = W * 0.8; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke();
      c.setLineDash([10, 12]); c.strokeStyle = 'rgba(255,200,90,0.75)'; c.lineWidth = 3; c.stroke();
      c.setLineDash([]);
      for (const p of [a, b]) { c.fillStyle = 'rgba(255,200,90,0.9)'; c.beginPath(); c.arc(p.x, p.y, 7, 0, 7); c.fill(); }
      const sec = sc.preview.seconds;
      const px = 13 / z;
      this.label(m.x, m.y - 70, '⛔ BLOCKED SHORTCUT', '#ffd27a', Math.max(px, 14));
      this.label(m.x, m.y - 70 + Math.max(px, 14) * 1.25, `clear it: enemies save ~${sec.toFixed(1)}s · troops +35% road`, '#f3e6c8', Math.max(px * 0.85, 11));
    }
    c.restore();
  }
  private obstacle(o: Obstacle) {
    const rk = topArt('obs_rock'), lg = topArt('obs_log'); if (rk && lg) { // seen from above
      const fl = o.hitFlash * 5, put = (t: TopArt, u: number, a: number, x: number, y: number) => this.drawTop(t, 0, a, x, y, u / t.s.u, 0, 0, fl, undefined, false), big = !!o.shortcut;
      if (big) { put(lg, 29, o.ang + 0.5, o.x + 6, o.y + 14); put(rk, 25, 1.2, o.x - 26, o.y + 4); put(rk, 18, 4, o.x + 38, o.y - 2); } else put(o.kind === 'log' ? lg : rk, o.kind === 'log' ? BUILT.obs_log : BUILT.obs_rock, o.ang, o.x, o.y + 6);
      if (o.hp < o.maxHp) this.bar(o.x, o.y - (big ? 66 : 48), big ? 60 : 46, o.hp / o.maxHp, '#c9a36a', o.uid); return;
    }
    if (o.shortcut) { // rockslide: boulders + a fallen trunk across the trail
      const rock = IMG.obs_rock ?? body('obs_rock'), log = IMG.obs_log ?? body('obs_log');
      this.shadowAt(o.x + 4, o.y + 18, 70, 18, 0.45);
      const fl = o.hitFlash > 0;
      if (log) { const [w, h] = this.fitWH(log, 130); this.feet(fl ? this.fl(log) : log, o.x + 6, o.y + 30, w, h, true); }
      if (rock) { const [w, h] = this.fitWH(rock, 104); this.feet(fl ? this.fl(rock) : rock, o.x - 24, o.y + 22, w, h, false); const [w2, h2] = this.fitWH(rock, 76); this.feet(fl ? this.fl(rock) : rock, o.x + 34, o.y + 16, w2, h2, true); }
      if (o.hp < o.maxHp) this.bar(o.x, o.y - 60, 60, o.hp / o.maxHp, '#c9a36a', o.uid);
      return;
    }
    const im = IMG[o.sprite] ?? body(o.sprite), sz = o.kind === 'log' ? 110 : 84;
    this.shadowAt(o.x + 4, o.y + 14, sz * 0.45, sz * 0.14, 0.4);
    if (im) { const [w, h] = this.fitWH(im, sz); this.feet(o.hitFlash > 0 ? this.fl(im) : im, o.x, o.y + 22, w, h, o.ang > 1.5); }
    if (o.hp < o.maxHp) this.bar(o.x, o.y - sz * 0.45, 46, o.hp / o.maxHp, '#c9a36a', o.uid);
  }
  private barrier(b: Barrier, sel = false) {
    const c = this.ctx, im = body(b.data.sprite, 0), pod = b.isPod;
    const sz = (pod ? 50 : 62) * (b.t.visual.scale ?? 1), fuse = b.fuse > 0 ? 1 + Math.sin(this.g.time * 40) * 0.08 : 1;
    const bt = topArt(b.data.sprite + '_0'); if (!bt) this.shadowAt(b.x + 3, b.y + 12, sz * 0.4, sz * 0.13, 0.42);
    if (sel) { c.strokeStyle = '#fff'; c.lineWidth = 2; c.setLineDash([5, 4]); c.beginPath(); c.ellipse(b.x, b.y + 14, 30, 12, 0, 0, 7); c.stroke(); c.setLineDash([]); if (pod) this.ringAt(b.x, b.y, b.b.blastRadius!, 'rgba(255,140,90,0.7)', 2); }
    c.globalAlpha = b.resting ? 0.5 : 1;
    if (bt) this.drawTop(bt, 0, 0, b.x, b.y + 6, (b.t.visual.scale ?? 1) * fuse / TOP_SHARP, 0, 0, b.hitFlash * 5, undefined, false);
    else if (im) { const [w, h] = this.fitWH(im, sz); this.feet(b.hitFlash > 0 ? this.fl(im) : im, b.x, b.y + 16, w, h, false, fuse, fuse); }
    c.globalAlpha = 1; if (upCount(b.up)) this.stepPips(b.x, b.y + 24, b.data.id, b.up);
    if (b.fuse > 0) { this.additive(IMG.fx_spark, b.x + 8, b.y - sz * 0.7, 26, this.g.time * 9, 0.9); c.globalAlpha = 0.4; this.ringAt(b.x, b.y, b.b.blastRadius!, '#ff7040', 2); c.globalAlpha = 1; }
    if (!pod && b.hp < b.maxHp) this.bar(b.x, b.y - sz * 0.75, 40, b.hp / b.maxHp, '#e3b35a', b.uid);
  }
  // ---------------------------------------------------------------- overlays
  private gridOverlay(v: ViewState) {
    const { ctx: c, g } = this, gr = g.grid, s = gr.cell;
    for (let r = 0; r < gr.rows; r++) for (let col = 0; col < gr.cols; col++) {
      if (!gr.isBuildable(col, r)) continue;
      const free = gr.isFree(col, r);
      const occ = gr.occupant(col, r);
      c.fillStyle = free ? 'rgba(255,255,255,0.10)' : (occ as Tower | null)?.isFarm ? 'rgba(255,215,64,0.22)' : 'rgba(255,80,80,0.14)';
      c.fillRect(gr.ox + col * s + 1, gr.oy + r * s + 1, s - 2, s - 2);
      c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 1;
      c.strokeRect(gr.ox + col * s + 1.5, gr.oy + r * s + 1.5, s - 3, s - 3);
    }
    void v;
  }
  private auras(v: ViewState) {
    const c = this.ctx;
    for (const t of this.g.towers) { // a tower with a ring of trouble around it (upgrade paths): thorns, sparks, cold
      const z = t.t.zone; if (!z || t.disabled || !this.inView(t.x, t.y, z.radius)) continue;
      const sel = t === v.selTower, col = t.t.visual.glow ?? '#ffb35a', gr = c.createRadialGradient(t.x, t.y, z.radius * 0.4, t.x, t.y, z.radius);
      gr.addColorStop(0, hexA(col, 0)); gr.addColorStop(1, hexA(col, sel ? 0.26 : 0.12)); c.fillStyle = gr; c.beginPath(); c.arc(t.x, t.y, z.radius, 0, 7); c.fill();
      if (sel) this.ringAt(t.x, t.y, z.radius, hexA(col, 0.8), 2);
    }
    for (const t of this.g.towers) {
      const a = t.t.aura; if (!a || t.disabled || !this.inView(t.x, t.y, a.radius)) continue;
      const sel = t === v.selTower, r = a.radius * (1 + Math.sin(this.g.time * 1.8 + t.uid) * 0.015);
      const gr = c.createRadialGradient(t.x, t.y, r * 0.15, t.x, t.y, r);
      gr.addColorStop(0, 'rgba(140,255,120,0)'); gr.addColorStop(0.8, sel ? 'rgba(140,255,120,0.16)' : 'rgba(140,255,120,0.07)'); gr.addColorStop(1, sel ? 'rgba(140,255,120,0.3)' : 'rgba(140,255,120,0.14)');
      c.fillStyle = gr; c.beginPath(); c.arc(t.x, t.y, r, 0, 7); c.fill();
      c.setLineDash([3, 7]); this.ringAt(t.x, t.y, r, sel ? 'rgba(170,255,140,0.9)' : 'rgba(170,255,140,0.4)', 2); c.setLineDash([]);
    }
    for (const t of this.g.towers) {
      if (!t.cover || t.disabled) continue;
      const r = t.t.cover!.auraRadius, sel = t === v.selTower;
      const gr = c.createRadialGradient(t.x, t.y, r * 0.2, t.x, t.y, r);
      gr.addColorStop(0, 'rgba(120,200,255,0)'); gr.addColorStop(1, sel ? 'rgba(120,200,255,0.28)' : 'rgba(120,200,255,0.12)');
      c.fillStyle = gr; c.beginPath(); c.arc(t.x, t.y, r, 0, 7); c.fill();
      c.setLineDash([8, 6]); this.ringAt(t.x, t.y, r, sel ? 'rgba(160,220,255,0.9)' : 'rgba(160,220,255,0.35)', 2); c.setLineDash([]);
    }
  }
  /** t44: dark wedges where the sniper's line of sight is blocked (palms, tents, vehicles, hills, walls). */
  private losShadow(t: Tower, r: number) {
    const c = this.ctx, L = losTable(this.g, t), NS = L.need.length / LOS.bins, da = (Math.PI * 2) / LOS.bins; let best = -1, bestN = 0, run = 0;
    c.save(); c.fillStyle = 'rgba(25,0,0,0.5)'; c.beginPath();
    for (let b = 0; b < LOS.bins; b++) {
      const a0 = b * da, a1 = a0 + da + 0.002; let s0 = -1;
      for (let s = 0; s <= NS; s++) {
        const blocked = s < NS && (s + 1) * LOS.step <= r && L.need[b * NS + s] > LOS.target * 10;
        if (blocked && s0 < 0) s0 = s;
        if (!blocked && s0 >= 0) { const d0 = (s0 + 0.5) * LOS.step, d1 = (s + 0.5) * LOS.step; c.moveTo(t.x + Math.cos(a0) * d0, t.y + Math.sin(a0) * d0); c.arc(t.x, t.y, d1, a0, a1); c.arc(t.x, t.y, d0, a1, a0, true); c.closePath(); s0 = -1; }
      }
      if (L.firstBlock[b] < r) { run++; if (run > bestN) { bestN = run; best = b - (run >> 1); } } else run = 0;
    }
    c.fill();
    c.strokeStyle = 'rgba(255,90,70,0.85)'; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath();
    for (let b = 0; b < LOS.bins; b++) { const d = L.firstBlock[b]; if (d < r) { const a0 = b * da; c.moveTo(t.x + Math.cos(a0) * d, t.y + Math.sin(a0) * d); c.arc(t.x, t.y, d, a0, a0 + da); } }
    c.stroke(); c.setLineDash([]);
    if (best >= 0) { const a = (best + 0.5) * da, d = Math.min(r - 30, L.firstBlock[best] + 50, 300), x = t.x + Math.cos(a) * d, y = t.y + Math.sin(a) * d;
      c.font = 'bold 15px sans-serif'; c.textAlign = 'center'; c.lineWidth = 4; c.strokeStyle = 'rgba(0,0,0,0.8)'; c.strokeText('LOS BLOCKED', x, y); c.fillStyle = '#ff8a70'; c.fillText('LOS BLOCKED', x, y); }
    c.restore();
  }
  private ringAt(x: number, y: number, r: number, col: string, w = 2) { const c = this.ctx; c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); }
  private range(x: number, y: number, r: number, ok = true) {
    const c = this.ctx;
    c.fillStyle = ok ? 'rgba(255,255,255,0.12)' : 'rgba(255,60,60,0.16)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    this.ringAt(x, y, r, ok ? 'rgba(255,255,255,0.6)' : 'rgba(255,80,80,0.7)', 2);
  }
  /** t100: while placing a water / amphibious tower, tint every spot it may use (open water, land) — cached per tower + layout. */
  private zoneCache: { key: string; cv: HTMLCanvasElement; s: number } | null = null;
  private waterZones(id: string) {
    const g = this.g, d = towerById(id), place = d.placeOn;
    if ((place !== 'water' && place !== 'amphibious') || !g.map.terrain) return;
    const key = `${id}|${g.towers.length}|${g.buildings.length}|${g.map.id}`;
    if (this.zoneCache?.key !== key) {
      const s = place === 'amphibious' ? 36 : 24, W = Math.ceil(g.map.width / s), H = Math.ceil(g.map.height / s);
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const x = cv.getContext('2d')!; const im = x.createImageData(W, H);
      for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
        const px = (i + 0.5) * s, py = (j + 0.5) * s; if (!g.spotOk(id, px, py)) continue;
        const k = (j * W + i) * 4, shore = !g.isWaterAt(px, py);
        im.data[k] = shore ? 255 : 60; im.data[k + 1] = shore ? 214 : 200; im.data[k + 2] = shore ? 90 : 255; im.data[k + 3] = 95;
      }
      x.putImageData(im, 0, 0); this.zoneCache = { key, cv, s };
    }
    const c = this.ctx, z = this.zoneCache!; c.save(); c.imageSmoothingEnabled = true; c.drawImage(z.cv, 0, 0, z.cv.width * z.s, z.cv.height * z.s); c.restore();
  }
  private ghost(id: string, cell: Cell & { x?: number; y?: number; bad?: boolean }) {
    const g = this.g, d = towerById(id), t0 = d.tiers[0], p = cell.x !== undefined ? { x: cell.x, y: cell.y! } : g.grid.cellCenter(cell.c, cell.r);
    const ok = g.canPlace(id, cell);
    const r = t0.combat ? scaledRange(t0.combat.range) : t0.cover?.auraRadius ?? 40;
    this.range(p.x, p.y, r, ok);
    const fp = d.footprint ?? 1;
    if (!g.gridKind(id)) { // t56 BTD6-style base circle: green = OK, red = blocked
      const c = this.ctx, R = g.towerRadius(id);
      c.fillStyle = ok ? 'rgba(90,255,120,0.30)' : 'rgba(255,50,50,0.38)'; c.beginPath(); c.arc(p.x, p.y, R, 0, 7); c.fill();
      c.strokeStyle = ok ? '#7f7' : '#f55'; c.lineWidth = 2; c.stroke();
    } else if (fp > 1) { const s = g.grid.cell, h = (fp * s) / 2; this.ctx.fillStyle = ok ? 'rgba(120,255,140,0.18)' : 'rgba(255,70,70,0.25)'; this.ctx.fillRect(p.x - h, p.y - h, fp * s, fp * s); this.ctx.strokeStyle = ok ? '#8f8' : '#f66'; this.ctx.lineWidth = 2; this.ctx.strokeRect(p.x - h, p.y - h, fp * s, fp * s); }
    this.ctx.globalAlpha = 0.65;
    this.scaled(p.x, p.y + (fp > 1 ? 6 : 18), () => this.towerImg(d.sprite, 0, p.x, p.y, t0.visual, fromAbove(d.sprite, 0) ? 1.2 : 0, false));
    this.ctx.globalAlpha = 1;
  }
  private flag(from: { x: number; y: number }, r: { x: number; y: number }, col: string) {
    const c = this.ctx;
    c.strokeStyle = col; c.lineWidth = 2; c.setLineDash([6, 5]); c.beginPath(); c.moveTo(from.x, from.y); c.lineTo(r.x, r.y); c.stroke(); c.setLineDash([]);
    c.fillStyle = col; c.beginPath(); c.moveTo(r.x, r.y); c.lineTo(r.x, r.y - 30); c.lineTo(r.x + 20, r.y - 23); c.lineTo(r.x, r.y - 16); c.fill();
    c.strokeStyle = '#1d2128'; c.lineWidth = 2; c.beginPath(); c.moveTo(r.x, r.y); c.lineTo(r.x, r.y - 30); c.stroke();
  }
  // ---------------------------------------------------------------- base layer
  private decal(x: number, y: number, r: number, ang: number, t: number) {
    const im = IMG.fx_crater; if (!im) return;
    const c = this.ctx; c.globalAlpha = Math.max(0, Math.min(0.85, (40 - t) / 10));
    this.img(im, x, y, r * 2.1, false, ang); c.globalAlpha = 1;
  }
  private pad(p: BuildPad, sel: boolean) {
    const c = this.ctx, im = IMG.pad_empty;
    if (this.builtTop('pad_0', 'pad', p.x, p.y)) { /* drawn */ } else if (im) { const [w, h] = this.fitWH(im, PAD_PX); c.drawImage(im, p.x - w / 2, p.y - h / 2, w, h); }
    const pulse = 0.5 + 0.5 * Math.sin(this.g.time * 3 + p.index);
    this.ringAt(p.x, p.y, 50 + pulse * 4, sel ? '#ffd84a' : `rgba(127,211,255,${0.25 + pulse * 0.3})`, sel ? 3 : 2);
    this.label(p.x, p.y, '+', sel ? '#ffd84a' : '#cfeeff', 26);
  }
  private building(b: Building, sel: boolean) {
    const c = this.ctx, g = this.g, px = b.isHQ ? HQ_PX : BLD_PX;
    const tier = Math.max(0, b.tier), vis = b.t.visual, sz = px * (vis.scale ?? 1), footY = b.y + (b.isHQ ? 70 : 46);
    if (sel && b.t.stats.gun) this.range(b.x, b.y, b.t.stats.gun.range);
    if (this.buildingTop(b, sel, tier, vis)) return;
    if (b.pad && IMG.pad_empty) { const [w, h] = this.fitWH(IMG.pad_empty, PAD_PX); c.drawImage(IMG.pad_empty, b.x - w / 2, b.y - h / 2, w, h); }
    if (vis.glow && b.built) {
      const gr = c.createRadialGradient(b.x, footY - 6, 6, b.x, footY - 6, sz * 0.55);
      gr.addColorStop(0, vis.glow + '88'); gr.addColorStop(1, vis.glow + '00');
      c.fillStyle = gr; c.beginPath(); c.ellipse(b.x, footY - 6, sz * 0.6, sz * 0.24, 0, 0, 7); c.fill();
    }
    this.shadowAt(b.x + 6, footY - 8, sz * 0.48, sz * 0.16, 0.4);
    const im = body(b.data.sprite, tier);
    if (im) {
      const [w, h] = this.fitWH(im, sz);
      if (!b.built) { // first construction: the structure rises out of the scaffold
        const k = b.progress, sc = IMG.pad_build;
        c.save(); c.beginPath(); c.rect(b.x - w, footY - h * k, w * 2, h * k + 4); c.clip();
        c.globalAlpha = 0.55 + 0.45 * k; this.feet(im, b.x, footY, w, h, false, 0.85 + 0.15 * k, 0.85 + 0.15 * k); c.restore(); c.globalAlpha = 1;
        if (sc) { const [sw, sh] = this.fitWH(sc, sz * 0.9); this.feet(sc, b.x, footY + 4, sw, sh); }
      } else {
        const breathe = 1 + Math.sin(g.time * 1.6 + b.uid) * 0.006;
        this.feet(b.hitFlash > 0 ? this.fl(im) : im, b.x, footY, w, h, false, 1, breathe);
        if (b.build && IMG.pad_build) { c.globalAlpha = 0.75; const [sw, sh] = this.fitWH(IMG.pad_build, sz * 0.8); this.feet(IMG.pad_build, b.x + sz * 0.18, footY + 6, sw * 0.6, sh * 0.6); c.globalAlpha = 1; }
        if (b.recoil > 0.5) this.fx2d.attachedMuzzle(b.x + Math.cos(b.aim) * 34, b.y - 70 + Math.sin(b.aim) * 10, 30 + tier * 8, b.aim, b.recoil);
        if (b.data.id === 'reactor') this.additive(IMG.fx_magic ?? IMG.fx_spark, b.x, footY - h * 0.62, 40 + tier * 14, g.time, 0.3 + 0.2 * Math.sin(g.time * 3));
      }
    }
    if (b.build) this.bar(b.x, footY - sz * 0.92, 70, b.progress, '#ffd84a');
    if (b.built) this.pips(b.x, footY + 10, tier, vis.glow);
    if (b.health.frac < 0.999 || b.isHQ) this.bar(b.x, footY - sz * 0.92 - (b.build ? 9 : 0), b.isHQ ? 110 : 64, b.health.frac, b.isHQ ? '#ff6b6b' : '#5fe06a');
    if (b.data.id === 'barracks' && b.queue.length) {
      const o = b.queue[0];
      this.label(b.x, footY - sz * 0.92 - 16, o.held ? `⏸ ${o.held}` : `🪖 ${Math.round((o.t / o.dur) * 100)}% (+${b.queue.length - 1})`, o.held ? '#ff8a7a' : '#cfeeff', 12);
    }
    if (sel) { c.strokeStyle = '#ffd84a'; c.lineWidth = 2.5; c.setLineDash([7, 5]); c.beginPath(); c.ellipse(b.x, footY - 6, sz * 0.5, sz * 0.2, 0, 0, 7); c.stroke(); c.setLineDash([]); }
  }
  /** A building of the base from above, square to the map. False = no pictures. */
  private buildingTop(b: Building, sel: boolean, tier: number, vis: TierVisual): boolean {
    const kind = b.data.sprite, id = `${kind}_${tier}`, t = TOP[id] ? topArt(id) : null; if (t === null) return false; const c = this.ctx, g = this.g, grow = vis.scale ?? 1, R = 2.02 * (BUILT[kind] ?? 35) * grow, fl = b.hitFlash * 5;
    if (vis.glow && b.built) this.groundGlow(b.x, b.y, R * 1.45, vis.glow, '77');
    if (!b.built) { c.globalAlpha = 0.25 + 0.6 * b.progress; this.builtTop(id, kind, b.x, b.y, 0, fl, grow * (0.86 + 0.14 * b.progress)); c.globalAlpha = 1 - 0.35 * b.progress; this.builtTop('pad_1', kind, b.x, b.y, 0, 0, grow); c.globalAlpha = 1; }
    else {
      if (!t) this.shadowAt(b.x, b.y, R, R * 0.8, 0.4); this.builtTop(id, kind, b.x, b.y, 0, fl, grow); if (b.build) this.builtTop('pad_1', kind, b.x + R * 0.62, b.y + R * 0.5, 0, 0, grow * 0.42);
      if (b.recoil > 0.5) this.fx2d.attachedMuzzle(b.x + Math.cos(b.aim) * 40, b.y - 30 + Math.sin(b.aim) * 34, 30 + tier * 8, b.aim, b.recoil);
      if (b.data.id === 'reactor') this.additive(IMG.fx_magic ?? IMG.fx_spark, b.x, b.y - (tier === 1 ? -4 : 30) * grow, 34 + tier * 12, g.time, 0.25 + 0.18 * Math.sin(g.time * 3));
    }
    const top = b.y - R * 1.02 - 12, low = b.y + R * 0.98 + 10; if (b.build) this.bar(b.x, top, 70, b.progress, '#ffd84a'); if (b.built) this.pips(b.x, low, tier, vis.glow);
    if (b.health.frac < 0.999 || b.isHQ) this.bar(b.x, top - (b.build ? 9 : 0), b.isHQ ? 110 : 64, b.health.frac, b.isHQ ? '#ff6b6b' : '#5fe06a');
    if (b.data.id === 'barracks' && b.queue.length) { const o = b.queue[0]; this.label(b.x, top - 16, o.held ? `⏸ ${o.held}` : `🪖 ${Math.round((o.t / o.dur) * 100)}% (+${b.queue.length - 1})`, o.held ? '#ff8a7a' : '#cfeeff', 12); }
    if (sel) { c.strokeStyle = '#ffd84a'; c.lineWidth = 2.5; c.setLineDash([7, 5]); c.beginPath(); c.roundRect(b.x - R * 1.08, b.y - R * 1.02, R * 2.16, R * 2.04, 14); c.stroke(); c.setLineDash([]); } return true;
  }
  private macStripPath(x: number, y: number, ang: number) {
    const c = this.ctx; c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.rect(-MAC.length / 2, -MAC.width / 2, MAC.length, MAC.width); c.restore();
  }
  private macPreview(mx: number, my: number) {
    const g = this.g, nl = g.nearestLane({ x: mx, y: my });
    const p = g.paths[nl.lane].at(nl.d), on = nl.dist < 160;
    const x = on ? p.x : mx, y = on ? p.y : my, c = this.ctx;
    this.macStripPath(x, y, p.ang);
    c.fillStyle = 'rgba(255,80,40,0.18)'; c.fill(); c.strokeStyle = 'rgba(255,120,60,0.9)'; c.lineWidth = 3; c.setLineDash([12, 8]); c.stroke(); c.setLineDash([]);
  }
  private strike(st: Strike, dt: number) {
    const c = this.ctx;
    if (st.kind === 'nuke') { this.nuke(st, dt); return; }
    if (st.kind === 'mac') {
      if (st.t < MAC.delay) {
        const k = st.t / MAC.delay, pulse = 0.5 + 0.5 * Math.sin(st.t * 30);
        this.macStripPath(st.x, st.y, st.ang);
        c.fillStyle = `rgba(255,60,30,${0.12 + 0.2 * pulse})`; c.fill(); c.strokeStyle = '#ff5030'; c.lineWidth = 3; c.stroke();
        // incoming round: a white-hot streak dropping from orbit
        const ty = st.y - (1 - k) * 900;
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = 'rgba(255,120,60,0.35)'; c.lineWidth = 26 + 20 * k; c.beginPath(); c.moveTo(st.x - 40, ty - 300); c.lineTo(st.x, ty); c.stroke();
        c.strokeStyle = 'rgba(255,240,200,0.9)'; c.lineWidth = 6 + 10 * k; c.stroke(); c.restore();
        if (dt) for (let i = 0; i < 6; i++) { const q = Math.random(); this.parts.spawn(PK.Glow, st.x - 40 * q + (Math.random() - 0.5) * 10, ty - 300 * q, (Math.random() - 0.5) * 40, -40, 0.45, 12 + 10 * k, Math.random() < 0.5 ? 0xffb060 : 0xfff0c0); }
        this.additive(IMG.fx_spark ?? IMG.fx_boom, st.x, ty, 60 + 60 * k, st.t * 5);
      } else if (st.segs < 7) {
        this.additive(IMG.fx_boom_fire, st.x, st.y, MAC.width * 3, st.t, 0.6);
      }
    } else if (st.kind === 'heal' && st.t < 0.7) {
      const k = st.t / 0.7, im = IMG.fx_heal_pod, py = st.y - (1 - k) * 500;
      this.shadowAt(st.x, st.y + 10, 30 * k + 6, 9 * k + 3, 0.4);
      c.setLineDash([6, 6]); this.ringAt(st.x, st.y, HEAL.radius, 'rgba(159,247,176,0.8)', 2); c.setLineDash([]);
      if (im) { const [w, h] = this.fitWH(im, 64); this.feet(im, st.x, py + 14, w, h); }
    }
  }
  /** The way a destroyer's bow points on the map: it comes about slowly when its target is far off the bow, and lies still otherwise. */
  private hulls = new WeakMap<Tower, { a: number; t: number; turning: boolean }>();
  private hull(t: Tower): number {
    let h = this.hulls.get(t); const now = this.g.time; const tank = t.data.id === 'unsc_tank', slack = tank ? 1.0 : 0.3; if (!h) { h = { a: t.engaged ? t.aimVis : tank ? 0.4 : -0.35, t: now, turning: false }; this.hulls.set(t, h); }
    const dt = Math.max(0, Math.min(0.1, now - h.t)); h.t = now; const rest = () => { const st = TAU / TIDE.n, d = h!.a / st - Math.round(h!.a / st); if (Math.abs(d) > 0.38) h!.a -= Math.sign(d) * 0.12 * dt; return h!.a; }; // it comes to rest where one of its pictures fits, not halfway between two
    if (!t.engaged && t.possessedBy < 0) { h.turning = false; return rest(); }
    const off = Math.atan2(Math.sin(t.aimVis - h.a), Math.cos(t.aimVis - h.a)), far = Math.abs(off); if (far > slack) h.turning = true; else if (far < 0.04) h.turning = false;
    if (h.turning) h.a += Math.sign(off) * Math.min(far, Math.min(0.42, 0.1 + far * 0.9) * dt); return h.turning ? h.a : rest();
  }
  /** From a destroyer's spot to the cells its missiles rise from, as drawn (px). */
  private cell(t: Tower) { const [ahead, up] = TIDE_CELLS[artLook(t.data.id, t.up)] ?? TIDE_CELLS[0], k = SCALE.sprite, [x, y] = tideAt(this.hull(t), ahead, up); return { x: x * k, y: y * k }; }
  /** A missile is drawn leaving the cells and is back on its true course (k = 0) once it is well up. */
  private cells = new WeakMap<object, MissileFlight>();
  private fromCell(p: Projectile) {
    let f = this.cells.get(p); if (f) return f; const t = this.g.towers.find((q) => q.data.id === 'unsc_destroyer' && Math.hypot(q.x - p.origin.x, q.y - 16 - p.origin.y) < 6), c = t && p.height < 200 ? this.cell(t) : null;
    f = { gx: p.x, gy: p.y, h: p.height, dx: 0, dy: 0, dh: 1, ...(c ? { x: c.x, y: c.y + 16, k: 1 } : { x: 0, y: 0, k: 0 }) }; this.cells.set(p, f); return f;
  }
  /** Smoke along the way a rocket has come since the last frame, thick and even at any speed. */
  private lastAt = new WeakMap<object, { x: number; y: number }>();
  private trail(o: object, x: number, y: number, size: number, gap: number, life: number, h = 0) {
    const q = this.lastAt.get(o); if (!q) { this.lastAt.set(o, { x, y }); return true; }
    const step = gap * (this.quality === 0 ? 1 : this.quality === 1 ? 1.7 : 3), L = Math.hypot(x - q.x, y - q.y), n = Math.min(24, Math.floor(L / step)); if (!n) return false;
    const dx = (x - q.x) / L, dy = (y - q.y) / L, r = () => (Math.random() - 0.5) * 2, s = size * (this.quality === 0 ? 1 : 1.25);
    for (let i = 1; i <= n; i++) { const px = q.x + dx * step * i, py = q.y + dy * step * i; this.parts.spawn(PK.Smoke, px + r() * s * 0.18, py + r() * s * 0.18, r() * 14 - dx * 12, r() * 14 - dy * 12, life * (0.75 + Math.random() * 0.5), s * (0.8 + Math.random() * 0.45), Math.random() < 0.6 ? 0xf2f3f4 : 0xcfd4d9, h); }
    q.x += dx * step * n; q.y += dy * step * n; return false;
  }
  /** Smoke that rolls out over the deck as a rocket leaves. */
  private liftOff(x: number, y: number, size: number, n: number) {
    for (let i = 0; i < (this.quality ? n >> 1 : n); i++) { const a = (i / n) * TAU + Math.random(), v = size * (1.6 + Math.random() * 2.2); this.parts.spawn(PK.Smoke, x + Math.cos(a) * size * 0.4, y + Math.sin(a) * size * 0.38, Math.cos(a) * v, Math.sin(a) * v * 0.9, 1.1 + Math.random() * 0.7, size * (0.8 + Math.random() * 0.5), i % 3 ? 0xf2f3f4 : 0xcfd4d9, size * 1.2); }
  }
  /** A rocket's flame: white core, orange tongue, flickering. `a` = the way it flies, (x, y) = its tail. */
  private flame(x: number, y: number, a: number, w: number, len = 1) {
    const c = this.ctx, L = w * (4.2 + Math.random() * 1.6) * Math.max(0.45, len); c.save(); c.translate(x, y); c.rotate(a); c.globalCompositeOperation = 'lighter';
    for (const [k, col] of [[1, 'rgba(255,96,16,0.75)'], [0.68, 'rgba(255,190,70,0.9)'], [0.36, 'rgba(255,255,235,1)']] as const) { c.fillStyle = col; c.beginPath(); c.moveTo(w * 0.3, -w * 0.62 * k); c.quadraticCurveTo(-L * 0.35 * k, -w * 0.7 * k, -L * k, 0); c.quadraticCurveTo(-L * 0.35 * k, w * 0.7 * k, w * 0.3, w * 0.62 * k); c.closePath(); c.fill(); }
    c.restore(); this.ctx.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.55; c.drawImage(this.parts.glow(0xff9a3a), x - w * 4, y - w * 4, w * 8, w * 8); c.restore();
  }
  /** A rocket seen from almost above: the picture for the way it points (climbing = its nose comes towards you), its flame, and its shadow far below on the ground.
   *  (x, y) = where it is drawn, (gx, gy) = the ground under it, h = its height, (dx, dy, dh) = the way it flies. Gives its tail. */
  private rocket(im: Img | undefined, x: number, y: number, gx: number, gy: number, h: number, dx: number, dy: number, dh: number, L: number, fl: number, dark = 0.55): [number, number] {
    const v = Math.hypot(dx, dy, dh) || 1, sx = dx / v, sy = (dy - dh * LIFT) / v, a = Math.atan2(sy, sx), near = Math.max(-1, Math.min(1, (dy * LIFT + dh * TIDE.squash) / v)), len = Math.max(0.34, Math.sqrt(1 - near * near)), tx = x - Math.cos(a) * L * 0.47 * len, ty = y - Math.sin(a) * L * 0.47 * len, c = this.ctx;
    const shx = (dx + dh * SUN.x * FLY) / v, shy = (dy + dh * SUN.y * FLY) / v, SH = this.black('fx_missile'), soft = 1 / (1 + h / 900); // (its shadow: the same shape laid along the ground, paler from high up)
    if (SH) { const w = SH.width / 7, W = L * Math.max(0.5, Math.min(1.1, Math.hypot(shx, shy))), H = L * SH.height / w * (im === IMG.fx_nuke ? 1.7 : 1); c.save(); c.globalAlpha *= dark * soft; c.translate(gx + SUN.x * FLY * h, gy + SUN.y * FLY * h); c.rotate(Math.atan2(shy, shx)); c.drawImage(SH, 3 * w, 0, w, SH.height, -W / 2, -H / 2, W, H); c.restore(); }
    const draw = () => { if (!im) return; const w = im.width / 7, p = Math.asin(near) * 57.3, i = p < -57 ? 0 : p < -32 ? 1 : p < -10 ? 2 : p < 10 ? 3 : p < 32 ? 4 : p < 57 ? 5 : 6, H = L * im.height / w; c.save(); c.translate(x, y); c.rotate(a); c.drawImage(im, i * w, 0, w, im.height, -L / 2, -H / 2, L, H); c.restore(); };
    if (near > -0.15) { this.flame(tx, ty, a, fl, len); draw(); } else { draw(); this.flame(tx, ty, a, fl, len); } return [tx, ty];
  }
  private dimmed = new WeakMap<object, number>(); private boomAt = { x: 0, y: 0, t: -9 };
  /** A picture as a black shape, for shadows (made once). */
  private blacks = new Map<string, HTMLCanvasElement>();
  private black(key: string): HTMLCanvasElement | undefined {
    let b = this.blacks.get(key); const im = IMG[key]; if (b || !im) return b; b = document.createElement('canvas'); b.width = im.width; b.height = im.height; const x = b.getContext('2d')!; x.drawImage(im, 0, 0); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#040c12'; x.fillRect(0, 0, b.width, b.height); this.blacks.set(key, b); return b;
  }
  /** One frame of a sheet of frames (fx_blast 4 x 4, fx_mushroom 6 x 6), its foot or middle at (x, y). */
  private frame(im: Img | undefined, cols: number, rows: number, k: number, x: number, y: number, w: number, fy = 0.5) {
    if (!im) return; const n = cols * rows, i = Math.max(0, Math.min(n - 1, Math.floor(k * n))), fw = im.width / cols, fh = im.height / rows, h = w * fh / fw; this.ctx.drawImage(im, (i % cols) * fw, Math.floor(i / cols) * fh, fw, fh, x - w / 2, y - h * fy, w, h);
  }
  /** The destroyer's nuke: up off the ship, down on its target, then a cloud over it. */
  private nuke(st: Strike, dt: number) {
    const c = this.ctx, n = st.nuke!, t = st.t, K = SCALE.sprite, S = K * 1.5, im = IMG.fx_nuke;
    if (t < NUKE.fall) {
      const up = t < NUKE.up, k = up ? t / NUKE.up : (t - NUKE.up) / (NUKE.fall - NUKE.up), pulse = 0.5 + 0.5 * Math.sin(t * 13), R = NUKE.core * SCALE.range;
      c.save(); c.strokeStyle = '#ff4a2a'; c.fillStyle = `rgba(255,60,20,${0.05 + 0.08 * pulse})`; c.lineWidth = 5; c.setLineDash([26, 16]); c.lineDashOffset = -t * 60; c.beginPath(); c.arc(st.x, st.y, R * (1.25 - 0.25 * Math.min(1, t * 1.6)), 0, 7); c.fill(); c.stroke(); c.setLineDash([]);
      c.globalAlpha = 0.55 + 0.45 * pulse; this.label(st.x, st.y - R - 16, '☢', '#ffcf5a', 46, 6); c.restore();
      const top = 1500 * K, cell = this.cell(n.tw), out = (1 - k) * 260 * K, gx = up ? n.x + cell.x : st.x - out, gy = up ? n.y + cell.y : st.y - out * 0.25, h = up ? (0.10 * k + 0.90 * k ** 2.6) * top : (1 - k ** 1.6) * top, x = gx, y = gy - LIFT * h, L = 62 * S * ((up ? 0.62 : 0.85) + 0.95 * h / top) * (up ? Math.min(1, 0.72 + k) : 1); // higher = nearer to you = bigger
      const far = Math.max(0, Math.min(1, (h / top - 0.62) / 0.3)); c.save(); c.globalAlpha = 1 - far; // up into the haze, and out of it again
      const [tx, ty] = up ? this.rocket(im, x, y, gx, gy, h, 0.02, 0, 1, L, 8 * S * (0.7 + 0.6 * h / top), 0.55) : this.rocket(im, x, y, gx, gy, h, 0.34, 0.08, -1, L, 5 * S, 0.62); c.restore();
      if (dt && this.trail(up ? st : n, tx, ty, (up ? 17 : 13) * S * (0.8 + 0.5 * h / top), 9 * S, up ? 2.4 : 1.5, h) && up) this.liftOff(gx, gy, 11 * S, 15);
      if (up && dt && k < 0.35) this.liftOff(gx, gy, 8 * S, 2);
      return;
    }
    const u = (t - NUKE.fall) / NUKE.show, w = 560 * K, fade = Math.min(1, (1 - u) * 4), low = this.g.reduceFlash; if (u >= 1) return;
    c.save(); c.globalAlpha = Math.max(0, 1 - u * 1.8) * (low ? 0.35 : 0.8); c.globalCompositeOperation = 'lighter'; const g0 = c.createRadialGradient(st.x, st.y, 10, st.x, st.y, w * 0.8); g0.addColorStop(0, 'rgba(255,170,70,0.95)'); g0.addColorStop(0.4, 'rgba(255,90,20,0.4)'); g0.addColorStop(1, 'rgba(255,60,0,0)'); c.fillStyle = g0; c.beginPath(); c.ellipse(st.x, st.y, w * 0.8, w * 0.76, 0, 0, 7); c.fill(); c.restore();
    const f = 35 * Math.min(1, u * 1.12) ** 0.645, i = Math.min(34, Math.floor(f)), m = f - i, cw = 790 * K * (1 + 0.05 * u), dusk = Math.min(1, Math.max(0, (u - 0.03) * 9)); // t294: filmed from the same gas as the one in first person (tools/fxbake/nuke.py map); one picture melts into the next
    c.save(); c.globalAlpha = fade * dusk * 0.62; this.frame(IMG.fx_mushroom_sh, 6, 6, f / 36, st.x, st.y, cw * 1.7); for (const [q, a] of [[i, 1], [i + 1, m]]) if (a > 0.02) { c.globalAlpha = fade * a; this.frame(IMG.fx_mushroom, 6, 6, (q + 0.5) / 36, st.x, st.y, cw, 0.73); } c.restore();
    if (dt && u < 0.25 && this.quality < 2) for (let i = 0; i < 5; i++) { const q = Math.random() * TAU, v = 260 + Math.random() * 420; this.parts.spawn(PK.Ember, st.x, st.y - 20 * K, Math.cos(q) * v, Math.sin(q) * v * 0.94, 0.7 + Math.random() * 0.6, 9 * K, 0xff9a3a); }
  }
  /** The flash that lights the whole map, and the front that runs across it. */
  private nukeLight(st: Strike) {
    const c = this.ctx, k = st.t - NUKE.fall, r = st.nuke!.r; if (k < 0) return; const soft = this.g.reduceFlash, x = this.vx0, y = this.vy0, w = this.vx1 - x, h = this.vy1 - y;
    if (k < 1.1) { c.globalAlpha = (soft ? 0.18 : 0.92) * (k < 0.07 ? k / 0.07 : (1 - (k - 0.07) / 1.03) ** 2.4); c.fillStyle = '#fff6e0'; c.fillRect(x, y, w, h); }
    const far = Math.hypot(this.g.map.width, this.g.map.height), a = Math.max(0, 1 - r / far); c.globalAlpha = 1; if (!a || !r) return;
    c.save(); c.globalCompositeOperation = 'lighter'; const band = 150; for (const [d, q, col] of [[0, 0.9, '255,240,210'], [band * 0.35, 0.5, '255,170,90'], [band * 0.8, 0.28, '255,110,50']] as const) { c.strokeStyle = `rgba(${col},${q * a * (soft ? 0.5 : 1)})`; c.lineWidth = band * (d ? 0.6 : 0.16); c.beginPath(); c.arc(st.x, st.y, Math.max(1, r - d), 0, 7); c.stroke(); } c.restore();
  }
  private rally(sq: Squad) {
    const c = this.ctx, r = sq.rally, ctr = sq.center;
    c.strokeStyle = '#7fd3ff'; c.lineWidth = 2; c.setLineDash([4, 4]); c.lineDashOffset = -this.g.time * 20;
    c.beginPath(); c.moveTo(ctr.x, ctr.y); c.lineTo(r.x, r.y); c.stroke();
    if (sq.waypoints.length) {
      c.strokeStyle = '#ffd84a'; c.beginPath(); c.moveTo(r.x, r.y); for (const w of sq.waypoints) c.lineTo(w.x, w.y); c.stroke();
      sq.waypoints.forEach((w, i) => { this.ringAt(w.x, w.y, 9, '#ffd84a', 2.5); this.label(w.x, w.y - 15, `${i + 1}`, '#ffd84a', 11); });
    }
    if (sq.patrol) {
      c.strokeStyle = '#b6f78f'; c.beginPath(); sq.patrol.forEach((w, i) => (i ? c.lineTo(w.x, w.y) : c.moveTo(w.x, w.y))); c.closePath(); c.stroke();
      for (const w of sq.patrol) this.ringAt(w.x, w.y, 8, '#b6f78f', 2.5);
    }
    if (sq.garrisonTarget) { c.strokeStyle = '#ffd84a'; c.beginPath(); c.moveTo(ctr.x, ctr.y); c.lineTo(sq.garrisonTarget.x, sq.garrisonTarget.y); c.stroke(); }
    c.setLineDash([]); c.lineDashOffset = 0;
    c.fillStyle = '#7fd3ff'; c.beginPath(); c.moveTo(r.x, r.y); c.lineTo(r.x, r.y - 26); c.lineTo(r.x + 16, r.y - 20); c.lineTo(r.x, r.y - 14); c.fill();
    c.strokeStyle = '#1d2128'; c.lineWidth = 2; c.beginPath(); c.moveTo(r.x, r.y); c.lineTo(r.x, r.y - 26); c.stroke();
  }

  // ---------------------------------------------------------------- towers
  /** Fit an image into a square box (largest side = sz). */
  private fitWH(im: Img, sz: number) { const k = sz / Math.max(im.width, im.height); return [im.width * k, im.height * k]; }
  /** Draw an image with its FEET at (x, footY), optional flip / squash / rotation about the feet. */
  private feet(im: Img, x: number, footY: number, w: number, h: number, flip = false, sx = 1, sy = 1, rot = 0) {
    const c = this.ctx;
    c.save(); c.translate(x, footY); if (rot) c.rotate(rot); c.scale(flip ? -sx : sx, sy); c.drawImage(im, -w / 2, -h, w, h); c.restore();
  }
  /** Soft contact shadow from one cached radial sprite (no per-call gradient). */
  private shadowAt(x: number, y: number, rx: number, ry: number, a = 0.3) {
    if (!this.shadowSprite) {
      const s = document.createElement('canvas'); s.width = s.height = 64;
      const x2 = s.getContext('2d')!, gr = x2.createRadialGradient(32, 32, 1, 32, 32, 32);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,0.55)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x2.fillStyle = gr; x2.fillRect(0, 0, 64, 64); this.shadowSprite = s;
    }
    const c = this.ctx, ga = c.globalAlpha; c.globalAlpha = ga * a;
    c.drawImage(this.shadowSprite, x - rx, y - ry, rx * 2, ry * 2); c.globalAlpha = ga;
  }
  private additive(im: Img | undefined, x: number, y: number, sz: number, rot = 0, alpha = 1) {
    if (!im) return; const c = this.ctx, [w, h] = this.fitWH(im, sz);
    c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha *= alpha; c.translate(x, y); if (rot) c.rotate(rot); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
  }
  /** Tower art: painted 3/4 body (flips to face the target), turret heads rotate on their base,
   *  idle breathing, fire recoil (squash + kick back), muzzle flash for gun-type towers. */
  private towerImg(key: string, tier: number, x: number, y: number, vis: TierVisual, aim: number, flash: boolean, recoil = 0, phase = 0, an?: TowerAnim) {
    const tt = towerTop(key, tier); if (tt && (tt.head ? this.headTop(tt.foot, tt.head, key.replace('proc:', ''), x, y, vis, aim, recoil, phase, an) : TOP[tt.foot].n === 1 ? this.stillTop(tt.foot, key, tier, x, y, vis, recoil, phase, an) : this.scoutTop(tt.foot, x, y, vis, aim, recoil, phase, an, key, tier))) return;
    if (key === 'proc:unsc_tank' && (this.bulwarkTop(tier, x, y, vis, aim, recoil, an?.hull ?? aim) || this.bulwark(tier, x, y, vis, aim, recoil))) return;
    if (key === 'proc:unsc_tank') { this.vehicle(key.slice(10), tier, x, y, vis, aim, recoil, phase); return; }
    if (key === 'proc:unsc_destroyer' && this.tidebreaker(tier, x, y, vis, aim, recoil, phase)) return;
    if (key === 'proc:unsc_destroyer' || key === 'proc:unsc_beacon') { this.naval(key.slice(10), tier, x, y, vis, aim, recoil, phase); return; }
    const c = this.ctx, sz = TOWER_PX * (vis.scale ?? 1), footY = y + 20;
    const im0 = body(key, tier), im = im0 && this.wallT ? this.wreck.wall(this.g, this.wallT, im0) : im0, hd = head(key, tier), time = this.g.time + phase;
    if (vis.glow) {
      const gr = c.createRadialGradient(x, footY - 2, 4, x, footY - 2, sz * 0.55);
      gr.addColorStop(0, vis.glow + '99'); gr.addColorStop(1, vis.glow + '00');
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, footY - 2, sz * 0.55, sz * 0.24, 0, 0, 7); c.fill();
    }
    this.shadowAt(x + 4, footY - 2, sz * 0.42, sz * 0.15);
    if (!im) { c.fillStyle = '#888'; c.fillRect(x - 20, y - 20, 40, 40); return; }
    const td = TOWER_BY_SPRITE(key);
    const hover = td?.id === 'super_monkey' ? Math.sin(time * 2.4) * 3 - 6 : 0;
    const breathe = 1 + Math.sin(time * 2.1) * 0.012;
    const [w, h] = this.fitWH(im, hd ? sz * 0.92 : sz); this.topY = footY - h;
    const img = flash ? this.fl(im) : im;
    if (hd) { // static base + rotating head with barrel recoil
      this.feet(img, x, footY, w, h);
      const [hw, hh] = this.fitWH(hd, sz * (key.includes('rail') ? 1.05 : 0.9));
      const py = footY - h * 0.62, kick = recoil * 6; this.topY = Math.min(this.topY, py - hh * 0.4);
      c.save(); c.translate(x, py); c.rotate(aim); c.translate(-kick, 0);
      c.drawImage(hd, -hw * HEAD_PIVOT, -hh / 2, hw, hh); c.restore();
      if (recoil > 0.55 && td?.projectile === 'bullet') this.fx2d.attachedMuzzle(x + Math.cos(aim) * hw * (1 - HEAD_PIVOT), py + Math.sin(aim) * hw * (1 - HEAD_PIVOT), 30 + tier * 6, aim, (recoil - 0.55) / 0.45);
      return;
    }
    const flip = Math.cos(aim) < -0.2, dir = flip ? -1 : 1;
    const sq = recoil * 0.07; // squash on fire
    const flora = td?.faction === Faction.Flora, monkey = td?.faction === Faction.Primates && td.id !== 'super_monkey' && td.kind === 'combat';
    const ch = an ? an.charge : 0, wind = ch > 0 ? ch * ch : 0; // eased wind-up
    const since = an ? an.since : 9, thr = since < 0.28 ? 1 - since / 0.28 : 0; // follow-through after a shot
    if (td?.id === 'langstrom_beebox') {
      // wooden Langstroth apiary table stays solidly planted; subtle buzz pulse when spawning a bee
      const buzz = recoil * 0.028;
      this.feet(img, x, footY, w, h, false, 1 + buzz, 1 - buzz * 0.7, 0);
    } else if (flora) {
      // plants: idle sway about the root, coil back during wind-up, snap forward on fire
      const sway = Math.sin(time * 1.7) * 0.045 + Math.sin(time * 3.9) * 0.015;
      const rot = sway - dir * wind * 0.16 + dir * thr * thr * 0.2;
      this.feet(img, x, footY, w, h, flip, breathe + sq * 0.5 + wind * 0.04, breathe - sq - wind * 0.06, rot);
    } else if (monkey && an) {
      // part-based monkey: legs/base band static, torso + arms band pivots at the waist.
      // Wind-up = arm drawn back, fire = overhand throw arc, then settle; idle = breathing + look.
      const tilt = Math.max(-0.18, Math.min(0.18, Math.sin(aim) * 0.22)) * dir; // aim the weapon up/down
      const idle = an.engaged ? 0 : Math.sin(time * 0.9) * 0.05;
      const gun = td.id === 'glue_slinger' && tier >= 1; // t45: sprayer / canister cannon fire from the hip: brace + recoil, no throw
      const upRot = gun ? tilt - dir * wind * 0.05 - dir * recoil * (tier === 2 ? 0.16 : 0.07) + idle : tilt - dir * wind * 0.26 + dir * thr * Math.sin(thr * Math.PI) * 0.42 + idle;
      this.splitFeet(img, x - dir * recoil * 3, footY + hover, w, h, flip, upRot, breathe - sq);
    } else this.feet(img, x - dir * recoil * 3, footY + hover, w, h, flip, breathe + sq * 0.6 + wind * 0.03, breathe - sq - wind * 0.04);
    if (td?.id === 'hypno_shroom') this.additive(IMG.fx_magic, x, footY - h * 0.75, 22 + tier * 8 + Math.sin(time * 4) * 4, time * 1.5, 0.35 + wind * 0.5);
    if (td?.id === 'tesla_coil' && (wind > 0.2 || thr > 0)) this.additive(IMG.fx_spark, x, footY - h * 0.92, 26 + tier * 8, time * 9, 0.4 + wind * 0.6);
    const pj = td?.projectile;
    if (recoil > 0.6 && (pj === 'pea' || pj === 'gpea' || pj === 'bullet')) {
      const dir = flip ? -1 : 1;
      const mx = x + dir * w * 0.42, my = footY + hover - h * (pj === 'pea' ? 0.66 : 0.62);
      this.fx2d.attachedMuzzle(mx, my, 26 + tier * 4, flip ? Math.PI : 0, (recoil - 0.6) / 0.4);
    }
    if (td?.id === 'glue_slinger' && tier >= 1 && recoil > 0.45) { // acid nozzle / cannon flash at release
      const d2 = flip ? -1 : 1; this.additive(IMG.fx_magic, x + d2 * w * 0.4, footY + hover - h * (tier === 2 ? 0.42 : 0.48), (tier === 2 ? 30 : 18) * recoil, 0, (recoil - 0.45) / 0.55);
    }
    if (td?.id === 'wizard_monkey' || td?.id === 'star_emperor') { // magical shimmer that grows per tier
      this.additive(td.id === 'wizard_monkey' ? IMG.fx_magic : IMG.fx_star, x + (flip ? -1 : 1) * w * 0.3, footY - h * 0.85, 12 + tier * 5, time, 0.35 + 0.25 * Math.sin(time * 3));
    }
  }
  // ---------------------------------------------------------------- units seen from above (topArt.ts)
  /** One picture of a sheet with its spot on the ground at (x, y); k = map px per picture px. `sh` = its shadow instead. */
  private putTop(c: CanvasRenderingContext2D, t: TopArt, pose: number, heading: number, x: number, y: number, k: number, sh = false) { this.putCell(c, t, topFrame(t.s, pose, heading), x, y, k, sh); }
  private putCell(c: CanvasRenderingContext2D, t: TopArt, f: { i: number; turn: number }, x: number, y: number, k: number, sh = false) {
    const o = ((sh ? t.s.c * t.s.n : 0) + f.i) * 6, r = t.s.r, w = r[o + 2], h = r[o + 3], q = sh ? 2 * k : k; if (!(w > 0)) return;
    c.save(); c.translate(x, y); if (Math.abs(f.turn) > 0.004) c.rotate(f.turn); const own = isCut(t) ? t.base : t, [im, z] = c === this.ctx && !sh ? pick(own, k * this.sk * this.cam.zoom * this.dpr) : [own.im, SMALL] as const, cell = isCut(t) ? cutCell(t, f.i, sh, im, z) : null;
    if (cell) c.drawImage(cell, r[o + 4] * k, r[o + 5] * k, cell.width / z * (sh ? 2 : 1) * k, cell.height / z * (sh ? 2 : 1) * k); else c.drawImage(im, r[o] * z, r[o + 1] * z, w * z, h * z, r[o + 4] * k, r[o + 5] * k, w * q, h * q); c.restore();
  }
  /** A unit from above: soft dark where it touches the ground, its shadow down the sun's way, then itself. `up` = px it flies above the ground. Lit up when it is hit. */
  private drawTop(t: TopArt, pose: number, heading: number, x: number, y: number, k: number, wide: number, up = 0, flash = 0, col?: string, feet = true) {
    const c = this.ctx, ga = c.globalAlpha; if (!feet && (this.quality || this.g.enemies.length > 60)) heading = Math.round(heading / (TAU / t.s.n)) * (TAU / t.s.n); // (a crowd or a slow device: bugs turn in steps, but everybody keeps a shadow of their own shape: it costs no more than a plain spot, which hides under the body)
    if (!up && feet) this.shadowAt(x, y, wide * 0.42, wide * 0.34, 0.34);
    c.globalAlpha = ga * TOP_SHADE * (up ? 0.8 : 1); this.putTop(c, t, pose, heading, x + SUN.x * up, y + SUN.y * up, k, true); c.globalAlpha = ga; y -= up * LIFT; if (col) t = isCut(t) ? without(tinted(t.base, col), t.gone) : tinted(t, col); this.putTop(c, t, pose, heading, x, y, k);
    if (flash > 0 && !this.g.reduceFlash) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = ga * Math.min(1, flash); this.putTop(c, t, pose, heading, x, y, k); c.globalCompositeOperation = 'source-over'; c.globalAlpha = ga; }
  }
  /** t267: a flyer that leans: narrower across when it banks, shorter when its nose is up or down, its shadow with it. */
  private drawWing(t: TopArt, pose: number, a: number, x: number, y: number, k: number, up: number, w: WingPose, flash: number, col?: string) {
    const c = this.ctx, ga = c.globalAlpha, sx = Math.cos(w.pitch) * (1 + 0.1 * w.sweep), sy = Math.max(0.5, Math.cos(w.bank)) * (1 - 0.3 * w.sweep), near = 1 + (up - WING.laneM * WING.pxM) * 0.0022;
const lean = Math.abs(w.bank) > 0.1 && this.quality < 2 ? 0.3 * Math.sin(w.bank) : 0; a += w.bank * 0.22;
    const half = (q: TopArt, z: number, sh: boolean, ky: number, side: number) => { c.save(); c.rotate(a); if (side) { c.beginPath(); c.rect(-200, side > 0 ? 0 : -200, 400, 200); c.clip(); } c.scale(sx, sy * ky); c.rotate(-a); this.putTop(c, q, pose, a, 0, 0, z, sh); c.restore(); }; // the wing that points up is nearer to you
    const put = (q: TopArt, X: number, Y: number, z: number, sh: boolean) => { c.save(); c.translate(X, Y); if (lean && !sh) { half(q, z, sh, 1 + lean, -1); half(q, z, sh, 1 - lean, 1); } else half(q, z, sh, 1, 0); c.restore(); };
    c.globalAlpha = ga * TOP_SHADE * 0.8; put(t, x + SUN.x * up, y + SUN.y * up, k, true); c.globalAlpha = ga; const Y = y - up * LIFT; put(col ? tinted(t, col) : t, x, Y, k * near, false);
    if (flash > 0 && !this.g.reduceFlash) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = ga * Math.min(1, flash); put(t, x, Y, k * near, false); c.globalCompositeOperation = 'source-over'; c.globalAlpha = ga; }
  }
  /** t267: a shot gargoyle on its way down: one wing gone, spinning, trailing what it is made of, then on its back in the dirt. */
  private falling(f: Fall, dt: number) {
    const sp = ENEMIES.gargoyle.sprite, top = topArt(sp); if (!top) return; const art = tornArt(top, f.lost); if (!art) return; const c = this.ctx, mpp = this.g.map.mpp ?? 0.125, p = fallPose(f, mpp), K = this.foeK(sp, top) * SCALE.sprite, sun = WING.pxM * SCALE.sprite;
    const put = (im: HTMLCanvasElement, x: number, y: number, h: number, yaw: number, sx: number, sy: number, k: number) => {
      const w = im.width * art.px * K, q = im.height * art.px * K, one = (dark: HTMLCanvasElement | Img, X: number, Y: number, a: number) => { c.globalAlpha = a * k; c.save(); c.translate(X, Y); c.rotate(yaw); c.scale(sx, sy); c.drawImage(dark, -w / 2, -q / 2, w, q); c.restore(); };
      one(tintOf(im, '#000000', 1), x + (SUN.x * h + 1.5) * sun, y + (SUN.y * h + 0.3) * sun, TOP_SHADE * 0.8); one(im, x, y - h * sun * LIFT, 1); c.globalAlpha = 1;
    };
    const w = p.wing, down = f.t > f.T; put(art.wing[Math.abs(Math.sin(p.beat)) > 0.5 ? 1 : 0] ?? art.wing[0], w.x, w.y, w.h, w.yaw, 1, Math.max(0.3, Math.cos(w.roll)), w.k);
    const flat = Math.abs(Math.cos(p.roll)); put(art.body[Math.floor((((p.beat / TAU) % 1) + 1) % 1 * art.body.length)], p.x, p.y, p.h, p.yaw, Math.cos(p.pitch) * (0.85 + 0.15 * p.k), Math.max(0.5, down ? 0.86 : flat), p.k);
    if (down || this.quality >= 2) return; const Y = p.y - p.h * sun * LIFT; if (f.burn) this.fx2d.burn(p.x, Y, 34, 26, dt, 1.4); if (Math.random() < dt * 34) this.fx2d.drip(p.x, Y, BLUE);
  }
  private fallLands(f: Fall) {
    const p = fallPose(f, this.g.map.mpp ?? 0.125); if (!this.inView(p.x, p.y, 120)) return; if (this.g.isWaterAt(p.x, p.y)) this.fx2d.blow(p.x, p.y, 20, 'step', 0.6); else this.fx2d.fell(p.x, p.y, 34, '#5a6cab', this.quality >= 1 ? 0.5 : 1); this.g.noise('squash', p.x, p.y, { rate: 1.25, k: 0.7 });
  }
  /** t282: a big boss on its way down, and lying there until it sinks away. */
  private downs = new BossFalls();
  private down(f: BossFall) {
    const sp = f.kind.sprite, t0 = topArt(fallArt(sp)), t = t0 && without(t0, f.gone), c = this.ctx, ppu = BUGS[sp].ppu ?? 20, pm = ppu / FALL_M, p = bossAt(f, 1 / (pm * SCALE.sprite)); this.scaled(p.x, p.y, () => {
      const up = p.h * pm, near = 1 + up * 0.002, y = p.y + (1 - p.k) * 3, K = ppu * near * (0.95 + 0.05 * p.k), sx = p.x + SUN.x * up, sy = y + SUN.y * up; c.save();
      if (!t) { const was = topArt(sp); if (was) { c.globalAlpha = p.k * Math.max(0, 1 - p.q); this.drawTop(without(was, f.gone), 0, p.yaw, p.x, y, this.foeK(sp, was), BUGS[sp].wide, up, 0, undefined, false); } c.restore(); return; } // (its pictures are still on their way)
      const z = K / t.s.u, n = t.s.c - 1, at = p.q * n, i = Math.min(n, Math.floor(at)), m = this.quality >= 2 ? 0 : at - i; c.globalAlpha = TOP_SHADE * p.k * (up ? 0.85 : 1); this.putTop(c, t, m > 0.5 ? i + 1 : i, p.yaw, sx, sy, z / near, true); c.globalAlpha = p.k; if (p.roll) { c.translate(p.x, y - up * LIFT); c.rotate(p.yaw); c.scale(1, Math.cos(p.roll)); c.rotate(-p.yaw); c.translate(-p.x, up * LIFT - y); }
      this.putTop(c, t, i, p.yaw, p.x, y - up * LIFT, z); if (m > 0.02 && i < n) { c.globalAlpha = p.k * m; this.putTop(c, t, i + 1, p.yaw, p.x, y - up * LIFT, z); } c.restore();
    }); if (this.quality < 2) trail2d(this.fx2d, f, p.q, p.x, p.y, p.yaw, ppu * SCALE.sprite, p.h * pm * SCALE.sprite, this.quality ? 0.5 : 1, this.fx2dDt);
  }
  private downBeat(f: BossFall, b: Beat) {
    const u = (BUGS[f.kind.sprite].ppu ?? 20) * SCALE.sprite, p = bossAt(f, FALL_M / u), [dx, dy] = [(Math.cos(p.yaw) * b.x + Math.sin(p.yaw) * b.y) * u, (Math.sin(p.yaw) * b.x - Math.cos(p.yaw) * b.y) * u], x = p.x + dx, y = p.y + dy; if (!this.inView(x, y, 260)) return;
    beat2d(this.fx2d, f, b, x, y, u, p.h * u / FALL_M, this.quality >= 1 ? 0.5 : 1, this.g.isWaterAt(x, y)); if (b.k === 'thud' || b.k === 'rip' || b.k === 'bile') this.g.shake(b.r * (f.id === 'boss_leviathan' ? 14 : 7)); this.g.noise(BEAT_VOICE[b.k], x, y, { k: Math.min(1, 0.45 + 0.6 * b.r), rate: f.id === 'boss_leviathan' ? 0.8 : 1 });
  }
  /** t292: a common bug going down, and lying there (game/bugFall.ts). Inside `scaled`. */
  private bugs = new BugFalls();
  private bugDown(f: BugFall) {
    const sp = f.kind.sprite, t0 = topArt(fallArt(sp)); if (!t0) return; const t = without(t0, f.gone), c = this.ctx, K = this.foeK(sp, t), u = t.s.u * K, p = bugAt(f), d = p.run * u, x = f.x + (Math.cos(f.a) * d + f.dx * d * 0.3), y = f.y + (Math.sin(f.a) * d + f.dy * d * 0.3) * 0.94 + (1 - p.k) * 2, n = t.s.c - 1, at = Math.max(0, p.q) * n, i = Math.min(n, Math.floor(at)), m = this.quality || f.t > f.kind.move ? 0 : at - i, a = this.quality >= 2 ? 1 : 0.95 + 0.05 * p.k;
    c.globalAlpha = TOP_SHADE * p.k; this.putTop(c, t, m > 0.5 ? i + 1 : i, f.a, x, y, K, true); c.globalAlpha = p.k; this.putTop(c, t, i, f.a, x, y, K * a); if (m > 0.05 && i < n) { c.globalAlpha = p.k * m; this.putTop(c, t, i + 1, f.a, x, y, K * a); } c.globalAlpha = 1;
    if (f.burn && !this.quality && Math.random() < this.fx2dDt * 9 * p.k) this.fx2d.fume(x, y - 4, 9);
  }
  private bugBeat(f: BugFall, b: BugBeat) {
    if (!this.inView(f.x, f.y, 60)) return; const t = topArt(fallArt(f.kind.sprite)); if (!t) return; const u = t.s.u * this.foeK(f.kind.sprite, t) * SCALE.sprite, d = (b.x + bugAt(f).run) * u, x = f.x + Math.cos(f.a) * d, y = f.y + Math.sin(f.a) * d * 0.94, r = u * 1.5 * b.r, low = this.quality >= 2 || this.debris.heavy, R = Math.random;
    if (b.k === 'thud') { const wet = this.g.isWaterAt(x, y); for (let i = 0, N = low ? 2 : 6; i < N && !wet; i++) { const a = (i / N) * 6.283 + R(); this.fx2d.dust(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.45, r * 0.5, Math.cos(a) * r * 1.6, Math.sin(a) * r * 1.4); } }
    else if (b.k === 'goo') { for (let i = 0, N = low ? 1 : Math.ceil(5 * b.r); i < N; i++) { const a = R() * 6.283, q = r * (0.3 + 0.9 * R()); this.g.fx({ kind: 'splat', x: x + Math.cos(a) * q, y: y + Math.sin(a) * q * 0.85, r: r * (0.25 + 0.3 * R()), color: f.id === 'brood' ? '#e0a52c' : f.id === 'mender' ? '#3fe070' : '#d8681c', dur: 0.5 + 0.3 * R() }); } if (b.r > 0.8) this.g.noise('d_burst', x, y, { k: 0.3, rate: 1.7 }); }
    else if (b.k === 'smoke') { for (let i = 0, N = low ? 2 : 6; i < N; i++) { const a = R() * 6.283; this.fx2d.fume(x + Math.cos(a) * r * 0.3, y - 4 + Math.sin(a) * r * 0.25, r * (0.45 + 0.3 * R())); } }
    else { this.fx2d.sparks(x, y - 8, low ? 3 : 9, f.id === 'rift_lancer' ? '#c9a0ff' : '#9ff4ff'); if (b.r > 0.8) this.g.noise('d_crack', x, y, { k: 0.3, rate: 1.5 }); }
  }
  /** One picture cut out of its sheet (the bits a dead bug breaks into). */
  private cutTop(t: TopArt): HTMLCanvasElement { const [x, y, w, h] = t.s.r, b = document.createElement('canvas'); b.width = w; b.height = h; b.getContext('2d')!.drawImage(t.im, x * SMALL, y * SMALL, w * SMALL, h * SMALL, 0, 0, w, h); return Object.assign(b, { src: 'cut:' + t.key }); }
  /** A round glow on the ground under a tower seen from above. */
  private groundGlow(x: number, y: number, r: number, col: string, a = '66') { const c = this.ctx, gr = c.createRadialGradient(x, y, 4, x, y, r); gr.addColorStop(0, col + a); gr.addColorStop(1, col + '00'); c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r, r * TIDE.squash, 0, 0, 7); c.fill(); }
  /** Which way somebody on the map faces: a new tower looks towards you, turns to its target and stays that way. */
  private faces = new WeakMap<object, { a: number; t: number }>();
  private face(o: object, want: number | null, rate = 14, first = 1.2): number {
    const now = this.g.time; let f = this.faces.get(o); if (!f) this.faces.set(o, (f = { a: want ?? first, t: now })); const dt = Math.max(0, Math.min(0.1, now - f.t)); f.t = now;
    if (want !== null) { const d = Math.atan2(Math.sin(want - f.a), Math.cos(want - f.a)); f.a += d * Math.min(1, dt * rate); } return f.a;
  }
  /** A point of a unit seen from above, u map px to its unit: ahead of its spot, to its left, up. */
  private spot(heading: number, ahead: number, left: number, up: number, u: number): [number, number] { const ca = Math.cos(heading), sa = Math.sin(heading); return [(ca * ahead + sa * left) * u, (sa * ahead - ca * left) * u * TIDE.squash - up * u * LIFT]; }
  /** Somebody who turns to the target. Three poses: ready, arm drawn back, let go; two: at rest, the blow; one: a gun that kicks. False = no pictures. */
  private scoutTop(key: string, x: number, y: number, vis: TierVisual, aim: number, recoil: number, phase: number, an?: TowerAnim, sprite = '', tier = 0): boolean {
    const t = topArt(key); if (t === null) return false; const z = vis.scale ?? 1, up = sprite === 'super_monkey' ? 26 + Math.sin((this.g.time + phase) * 2.4) * 5 : 0, gy = y + 8, W = 62 * z; this.topY = gy - 52 * z - up * LIFT; if (vis.glow) this.groundGlow(x, gy, W * 0.72, vis.glow); if (!t) { this.shadowAt(x, gy, W * 0.4, W * 0.32, 0.4); return true; }
    const let_go = an && an.since < SCOUT.throw, pose = t.s.c > 2 ? (let_go ? 2 : an && an.charge > SCOUT.draw ? 1 : 0) : t.s.c > 1 && let_go ? 1 : 0, gun = t.s.c === 1, sway = an?.engaged ? 0 : Math.sin((this.g.time + phase) * 0.9) * (gun ? 0.04 : 0.07), hop = recoil * (gun ? -3.5 : 2.5); this.drawTop(t, pose, aim + sway, x + Math.cos(aim) * hop, gy + Math.sin(aim) * hop, z / TOP_SHARP * (1 + Math.sin((this.g.time + phase) * 2.1) * 0.006), W, up);
    const G = GUNS[sprite]; if (G && recoil > 0.5 && (gun || sprite === 'super_monkey')) { const [mx, my] = this.spot(aim, G[0], G[1], G[2], SCOUT.ppu * z), glue = sprite === 'glue_slinger'; this.additive(glue ? IMG.fx_magic : IMG.fx_muzzle, x + mx, gy - up * LIFT + my, 24 + tier * 5, aim, (recoil - 0.5) / 0.5); }
    if (sprite === 'wizard_monkey') { const [mx, my] = this.spot(aim, 0.9, -0.7, 2.9, SCOUT.ppu * z); this.additive(IMG.fx_magic, x + mx, gy + my, 14 + tier * 6, this.g.time + phase, 0.32 + 0.22 * Math.sin((this.g.time + phase) * 3)); } return true;
  }
  /** What never turns: walls, coils, flowers, bee boxes. False = no pictures. */
  private stillTop(id: string, key: string, tier: number, x: number, y: number, vis: TierVisual, recoil: number, phase: number, an?: TowerAnim): boolean {
    let t = topArt(id); if (t === null) return false; const z = vis.scale ?? 1, gy = y + 8, W = 70 * z, tm = this.g.time + phase; if (vis.glow) this.groundGlow(x, gy, W * 0.72, vis.glow); if (!t) { this.topY = gy - 60 * z; this.shadowAt(x, gy, W * 0.42, W * 0.34, 0.4); return true; }
    let k = z / TOP_SHARP; if (this.wallT) { const w = this.wreck.above(this.wreck.wallOf(this.g, this.wallT), t, 0, k * this.sk * this.cam.zoom * this.dpr); if (w && w !== t) { k *= t.s.u / w.s.u; t = w; } }
    const plant = FLORA_TOWERS.has(key) && key !== 'langstrom_beebox', q = k * (1 + recoil * 0.03 + (plant ? Math.sin(tm * 1.7) * 0.008 : 0)), top = (this.topY = gy + t.s.r[5] * k), ch = an?.charge ?? 0, hot = Math.max(ch * ch, an && an.since < 0.28 ? 1 - an.since / 0.28 : 0); this.drawTop(t, 0, plant ? Math.sin(tm * 0.9) * 0.025 : 0, x, gy, q, W);
    if (key === 'hypno_shroom') this.additive(IMG.fx_magic, x, top + 24 * z, 26 + tier * 9 + Math.sin(tm * 4) * 4, tm * 1.5, 0.3 + hot * 0.5); else if (key === 'tesla_coil') { if (hot > 0.15) this.additive(IMG.fx_spark, x, top + 13 * z, 28 + tier * 9, tm * 9, 0.4 + hot * 0.6); }
    else if (key === 'star_emperor') this.additive(IMG.fx_star, x, top + 16 * z, 16 + tier * 6, tm, 0.3 + 0.25 * Math.sin(tm * 3) + hot * 0.4); else if (key === 'arcane_obelisk' && tier) this.additive(IMG.fx_magic, x, top + 12 * z, 18 + tier * 6, tm, 0.3 + hot * 0.6);
    else if (key === 'proc:unsc_beacon') { const L = 60 + tier * 14, ly = top + 14 * z, c = this.ctx, gr = c.createRadialGradient(x, ly, 2, x, ly, L); gr.addColorStop(0, `rgba(255,232,150,${0.42 + tier * 0.08})`); gr.addColorStop(1, 'rgba(255,220,100,0)'); const a = tm * 0.8; c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.moveTo(x, ly); c.arc(x, ly, L, a - 0.16, a + 0.16); c.closePath(); c.fill(); c.beginPath(); c.moveTo(x, ly); c.arc(x, ly, L, a + Math.PI - 0.16, a + Math.PI + 0.16); c.closePath(); c.fill(); c.restore(); } return true;
  }
  /** Two pictures, one shadow: a lower part and what turns on it (px apart). */
  private shadePad: HTMLCanvasElement | null = null;
  private twoTop(b: TopArt, g: TopArt, x: number, y: number, ha: number, hb: number, gx: number, gy: number, kb: number, kg: number, pose = 0, span = 190) {
    const c = this.ctx, S = 256, q = S / span, pad = (this.shadePad ??= Object.assign(document.createElement('canvas'), { width: S, height: S })), p = pad.getContext('2d')!; p.setTransform(1, 0, 0, 1, 0, 0); p.clearRect(0, 0, S, S); p.setTransform(q, 0, 0, q, S / 2, S * 0.42); this.putTop(p, b, 0, ha, 0, 0, kb, true); this.putTop(p, g, pose, hb, gx - x, gy - y, kg, true);
    const ga = c.globalAlpha; c.globalAlpha = ga * TOP_SHADE; c.drawImage(pad, x - S / 2 / q, y - S * 0.42 / q, S / q, S / q); c.globalAlpha = ga; this.putTop(c, b, 0, ha, x, y, kb); this.putTop(c, g, pose, hb, gx, gy, kg);
  }
  /** A gun turret, or a plant whose head follows its target while its leaves stay put. False = no pictures. */
  private headTop(foot: string, head: string, kind: string, x: number, y: number, vis: TierVisual, aim: number, recoil: number, phase: number, an?: TowerAnim): boolean {
    const b = topArt(foot), g = topArt(head); if (b === null || g === null) return false; const z = vis.scale ?? 1, gy = y + 8, W = 62 * z, k = z / TOP_SHARP, plant = FLORA_TOWERS.has(kind), [ahead, up, flash] = HEADS[kind] ?? [1, 1, false]; this.topY = gy - (plant ? 58 : 44) * z; if (vis.glow) this.groundGlow(x, gy, W * 0.72, vis.glow); if (!b || !g) { this.shadowAt(x, gy, W * 0.4, W * 0.32, 0.4); return true; }
    const sway = plant ? Math.sin((this.g.time + phase) * 1.7) * 0.05 : an?.engaged ? 0 : Math.sin((this.g.time + phase) * 0.5) * 0.06, kick = g.s.c > 1 ? 0 : recoil * (plant ? 4 : 5), a = aim + sway; this.shadowAt(x, gy, W * 0.46, W * 0.38, 0.3); this.twoTop(b, g, x, gy, 0, a, x - Math.cos(aim) * kick, gy - Math.sin(aim) * kick, k, k, an && an.since < SCOUT.throw ? 1 : 0, 170 * z);
    if (flash && recoil > 0.55) { const [mx, my] = this.spot(aim, ahead + 0.25, 0, up, SCOUT.ppu * z); this.fx2d.attachedMuzzle(x + mx, gy + my, 30, aim, (recoil - 0.55) / 0.45); } return true;
  }
  /** The aircraft itself `up` px above (x, gy): picture, spinning rotor (black blades, yellow tips), and the shadows of both. */
  private heliAt(t: TopArt, look: number, x: number, gy: number, aim: number, z: number, up: number, tm: number, flash = 0) {
    const c = this.ctx, u = HELI.ppu * z, R = HELI.rotor * u, [mx, my] = this.spot(aim, HELI.mast[0], 0, HELI.mast[1], u), hx = x + mx, hy = gy - up * LIFT + my, n = look >= 2 ? 5 : 4, H = up + HELI.mast[1] * u;
    const blades = (dx: number, dy: number, shade: boolean) => {
      c.save(); c.translate(dx, dy); c.scale(1, TIDE.squash); const ga = c.globalAlpha; c.fillStyle = `rgba(14,16,18,${shade ? 0.1 : 0.12})`; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.lineCap = 'butt';
      for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { // each blade and the smear it leaves behind
        const q = tm * 24 + i * TAU / n - j * 0.075, cs = Math.cos(q), sn = Math.sin(q); c.globalAlpha = ga * (shade ? 0.22 : 0.62) * 0.5 ** j; c.lineWidth = 5.2 * z; c.strokeStyle = shade ? '#000' : '#15181c'; c.beginPath(); c.moveTo(cs * R * 0.07, sn * R * 0.07); c.lineTo(cs * R * 0.93, sn * R * 0.93); c.stroke();
        c.strokeStyle = shade ? '#000' : '#ffc928'; c.beginPath(); c.moveTo(cs * R * 0.92, sn * R * 0.92); c.lineTo(cs * R, sn * R); c.stroke();
      }
      if (!shade) { c.globalAlpha = ga * 0.22; c.strokeStyle = '#ffd860'; c.lineWidth = 1.4 * z; c.beginPath(); c.arc(0, 0, R * 0.965, 0, 7); c.stroke(); }
      c.restore();
    };
    blades(x + mx + SUN.x * H, gy + SUN.y * H, true); this.drawTop(t, 0, aim, x, gy, z / TOP_SHARP, 60, up, flash); blades(hx, hy, false); c.fillStyle = '#2a2f35'; c.beginPath(); c.arc(hx, hy, 5 * z, 0, 7); c.fill(); c.fillStyle = '#59626b'; c.beginPath(); c.arc(hx - z, hy - z, 2.4 * z, 0, 7); c.fill();
  }
  /** t257: the Skyranger Gunship: it hangs over its shadow, nose to what it shoots at, else to where it flies. False = no pictures. */
  private skyranger(u: Unit, look: number, st: { ang?: number }, vis: TierVisual, sel: boolean): boolean {
    const t = topArt('heli_' + look); if (t === null) return false; const c = this.ctx, g = this.g, z = vis.scale ?? 1, tm = g.time + u.uid, up = (HELI.fly + Math.sin(tm * 1.6) * 7) * z, gy = u.y + 6, pu = Math.max(u.hitPulse, u.squad.pulse), atk = u.attackAnim > 0 ? Math.min(1, u.attackAnim / 0.18) : 0;
    const aim = this.face(u, u.manual?.aim ?? u.netAim ?? (g.time - u.aimedT < 1.2 ? u.aimed : st.ang ??= 0), 7, st.ang ?? 0);
    if (sel || pu > 0) { c.strokeStyle = u.hitPulse > u.squad.pulse ? '#ff9a8a' : '#7fd3ff'; c.lineWidth = 2 + pu * 2; c.beginPath(); c.ellipse(u.x, gy, 58, 58 * TIDE.squash, 0, 0, 7); c.stroke(); }
    if (vis.glow) this.groundGlow(u.x, gy, 70 * z, vis.glow); if (!t) return true; this.heliAt(t, look, u.x, gy, aim, z, up, tm, u.hitPulse * 0.35);
    if (atk > 0.4) { const [nx, ny] = this.spot(aim, HELI.nose[0], 0, HELI.nose[1], HELI.ppu * z); this.fx2d.attachedMuzzle(u.x + nx, gy - up * LIFT + ny, 28 + look * 4, aim, atk); }
    const ty = gy - up * LIFT - 78 * z; if (u.health.frac < 0.999) this.bar(u.x, ty, 56, u.health.frac, '#7fd3ff', u.uid); if (u.stars) this.label(u.x, ty - 8, '★'.repeat(u.stars), '#ffd84a', 10); return true;
  }
  /** The Raider Buggy: the body goes where it drives, the gun turns on its own. False = no pictures. */
  private buggyTop(look: number, x: number, y: number, vis: TierVisual, hull: number, aim: number, recoil: number): boolean {
    const b = topArt('warthog_' + look), g = topArt(`warthog_${look}_gun`); if (b === null || g === null) return false; const z = vis.scale ?? 1, gy = y + 6, u = TROOP.ppu * z, k = z / TOP_SHARP; if (!b || !g) { this.shadowAt(x, gy, 34, 26, 0.42); return true; }
    const [ax, ay] = this.spot(hull, BUGGY.axis, 0, 0, u), gx = x + ax - Math.cos(aim) * recoil * 2.5, gz = gy + ay - Math.sin(aim) * recoil * 2.5; this.shadowAt(x, gy, 40 * z, 32 * z, 0.32); this.twoTop(b, g, x, gy, hull, aim, gx, gz, k, k, 0, 190 * z);
    if (recoil > 0.35) { const [mx, my] = this.spot(aim, BUGGY.gun[look] + 0.3, 0, BUGGY.high, u); this.fx2d.attachedMuzzle(gx + mx, gz + my, 18 + look * 4, aim, recoil); } return true;
  }
  /** What is built on the base, and the old stones: one picture, k map px to a picture px. undefined = none, or not here yet. */
  private builtTop(id: string, kind: string, x: number, y: number, heading = 0, flash = 0, grow = 1, shade = true, s?: Struct): TopArt | undefined | null {
    if (!TOP[id]) return null; let t = topArt(id); if (!t) return t; let k = (BUILT[kind] ?? 24) / t.s.u * grow; if (s) { const w = this.wreck.above(s, t, heading, k * this.sk * this.cam.zoom * this.dpr); if (!w) return t; if (w !== t) { k *= t.s.u / w.s.u; t = w; heading = 0; } } if (shade) this.drawTop(t, 0, heading, x, y, k, 0, 0, flash, undefined, false); else this.putTop(this.ctx, t, 0, heading, x, y, k); return t;
  }
  /** The Bulwark Battle Tank from above: the hull comes about slowly, the turret turns to the target on its own. Their two shadows are one. False = no pictures. */
  private bulwarkTop(look: number, x: number, y: number, vis: TierVisual, aim: number, recoil: number, hull: number): boolean {
    const b = topArt('bulwark_' + look), g = topArt('bulwarkgun_' + look); if (b === null || g === null) return false;
    const z = vis.scale ?? 1, gy = y + 6, W = 100 * z, u = TANK.ppu * z, k = z / TOP_SHARP; this.topY = gy - 58 * z; if (vis.glow) this.groundGlow(x, gy, W * 0.7, vis.glow, '55'); if (!b || !g) { this.shadowAt(x, gy, W * 0.42, W * 0.3, 0.45); return true; }
    const kick = recoil * 3.5, tx = Math.cos(hull) * TANK.axis * u, ty = Math.sin(hull) * TANK.axis * u * TIDE.squash, gx = x + tx - Math.cos(aim) * kick, gz = gy + ty - Math.sin(aim) * kick;
    this.shadowAt(x, gy, W * 0.5, W * 0.38, 0.35); this.twoTop(b, g, x, gy, hull, aim, gx, gz, k, k, 0, 190 * z);
    if (recoil > 0.55) { const d = TANK.gun[look] * u; this.fx2d.attachedMuzzle(gx + Math.cos(aim) * (d + 8), gz + Math.sin(aim) * (d + 8) * TIDE.squash - TANK.high * u * LIFT, look % 3 === 0 && look ? 58 : 46, aim, (recoil - 0.55) / 0.45); } return true;
  }
  /** The Tidebreaker Destroyer in the look of its upgrades, seen almost from above (tidebreakerArt.ts). `aim` = the way its bow points. It lies in the swell with foam round
   *  its hull and its shadow on the water. False = no pictures. */
  private tideSeen: TopArt | null = null;
  private tidebreaker(look: number, x: number, y: number, vis: TierVisual, aim: number, recoil: number, phase: number): boolean {
    const got = topArt('ship_' + look), im = got ?? this.tideSeen; if (got === null && !im) return false; if (got) this.tideSeen = got;
    const c = this.ctx, tm = this.g.time + phase, z = vis.scale ?? 1, W = TIDE.m * TIDE.ppm * z, gy = y + 4, hd = aim + Math.sin(tm * 0.6) * 0.012, up = Math.abs(Math.sin(hd)); this.topY = gy - (26 + 44 * up) * z;
    if (vis.glow) { const r = W * 0.5, gr = c.createRadialGradient(x, gy, 6, x, gy, r); gr.addColorStop(0, vis.glow + '30'); gr.addColorStop(1, vis.glow + '00'); c.fillStyle = gr; c.beginPath(); c.arc(x, gy, r, 0, 7); c.fill(); }
    const wash = IMG.tidebreaker_foam; if (wash) { const s = 1 + 0.02 * Math.sin(tm * 1.3); c.save(); c.globalAlpha *= 0.62 + 0.2 * Math.sin(tm * 1.7); c.translate(x, gy); c.scale(s, s * TIDE.squash); c.rotate(hd); c.drawImage(wash, -W / 2, -W / 2, W, W); c.restore(); }
    if (!im) return true; // its picture is on the way
    const f = tideFrames(hd), k = TIDE.ppm * z / im.s.u, put = (i: number, turn: number, a: number) => { c.save(); c.globalAlpha *= a; const ga = c.globalAlpha; c.globalAlpha = ga * TOP_SHADE; this.putCell(c, im, { i, turn }, x, gy, k, true); c.globalAlpha = ga; this.putCell(c, im, { i, turn }, x, gy, k); c.restore(); };
    put(f.a, f.ra, 1); const mix = (f.k - 0.44) / 0.12; if (mix > 0) put(f.b, f.rb, mix); // (one blends into the other just before they change places)
    if (recoil > 0.45) {
      const q = (recoil - 0.45) / 0.55, [ahead, high] = TIDE_CELLS[look] ?? TIDE_CELLS[0], [mx, my] = tideAt(hd, ahead, high); this.additive(IMG.fx_boom_fire, x + mx * z, y + my * z, 30 * q + 10, recoil * 9, q);
      if (look > 3 && look < 7) { const [ux, uy] = tideAt(hd, ...TIDE_GUN); this.fx2d.attachedMuzzle(x + ux * z, y + uy * z, 34, hd, q); }
    }
    return true;
  }
  /** t57/t64: painted Harbor Beacon when loaded; procedural fallback for it and the destroyer. */
  private naval(k: string, tier: number, x: number, y: number, vis: TierVisual, aim: number, recoil: number, phase: number) {
    const c = this.ctx, time = this.g.time + phase, sc = (vis.scale ?? 1);
    const kind = (k === 'unsc_beacon' || k === 'beacon') ? 'beacon' : 'destroyer';
    if (kind === 'destroyer') tier = tier ? Math.min(2, (tier + 2) % 3) : 0; // (ten looks)
    const painted = kind === 'beacon' ? body('unsc_beacon', tier) : undefined;
    if (painted) {
      const [w, h] = this.fitWH(painted, 88 * sc * (vis.scale ?? 1));
      this.shadowAt(x, y + 6, w * 0.42, h * 0.18, 0.38); this.topY = y + 18 - h;
      {
        const breathe = 1 + Math.sin(time * 2.1) * 0.01;
        this.feet(painted, x, y + 18, w, h, false, breathe, breathe);
        // rotating lantern beam preview
        c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(255,220,100,${0.22 + tier * 0.1})`;
        c.lineWidth = 3 + tier; c.beginPath(); c.moveTo(x, y + 18 - h * 0.88);
        c.lineTo(x + Math.cos(aim) * (50 + tier * 12), y + 18 - h * 0.88 + Math.sin(aim) * (50 + tier * 12) * 0.55); c.stroke(); c.restore();
        if (vis.glow) { c.fillStyle = vis.glow + '44'; c.beginPath(); c.arc(x, y + 18 - h * 0.88, 22 + tier * 4, 0, 7); c.fill(); }
      }
      return;
    }
    if (k === 'unsc_beacon' || k === 'beacon') {
      const H = 78 * sc + tier * 10, W = 28 * sc + tier * 3;
      this.shadowAt(x, y + 6, 26 * sc, 12 * sc, 0.35);
      // rocky base / pier
      c.fillStyle = '#5a6570'; c.beginPath(); c.ellipse(x, y + 4, 22 + tier * 3, 12 + tier, 0, 0, 7); c.fill();
      c.fillStyle = '#3e4650'; c.fillRect(x - W * 0.35, y - H * 0.15, W * 0.7, H * 0.2);
      // tower shaft
      const g = c.createLinearGradient(x - W / 2, 0, x + W / 2, 0);
      g.addColorStop(0, '#d8d2c4'); g.addColorStop(0.5, '#f4efe3'); g.addColorStop(1, '#b8b09e');
      c.fillStyle = g; c.fillRect(x - W / 2, y - H, W, H * 0.85);
      // red/white bands escalate with tier
      const bands = 2 + tier;
      for (let i = 0; i < bands; i++) {
        c.fillStyle = i % 2 ? '#c62828' : '#f5f0e6';
        c.fillRect(x - W / 2, y - H + 8 + i * (H * 0.7 / bands), W, H * 0.7 / bands * 0.55);
      }
      // lantern room
      c.fillStyle = '#2a3038'; c.fillRect(x - W * 0.55, y - H - 6, W * 1.1, 14 + tier * 2);
      c.fillStyle = `rgba(255,${200 - tier * 20},${80 + tier * 40},${0.55 + Math.sin(time * 6) * 0.2})`;
      c.beginPath(); c.arc(x, y - H, 10 + tier * 2, 0, 7); c.fill();
      // rotating beam preview
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = `rgba(255,220,100,${0.25 + tier * 0.1})`;
      c.lineWidth = 3 + tier; c.beginPath(); c.moveTo(x, y - H);
      c.lineTo(x + Math.cos(aim) * (50 + tier * 12), y - H + Math.sin(aim) * (50 + tier * 12) * 0.55); c.stroke(); c.restore();
      if (vis.glow) { c.fillStyle = vis.glow + '44'; c.beginPath(); c.arc(x, y - H, 22 + tier * 4, 0, 7); c.fill(); }
      return;
    }
    // destroyer ship
    const L = (95 + tier * 18) * sc, B = (28 + tier * 4) * sc;
    this.shadowAt(x, y + 8, L * 0.45, B * 0.55, 0.4);
    // wake
    c.strokeStyle = 'rgba(180,220,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x - Math.cos(aim) * L * 0.35, y - Math.sin(aim) * L * 0.2 + 6, L * 0.35, B * 0.7, aim, 0, 7); c.stroke();
    c.save(); c.translate(x, y); c.rotate(aim);
    // hull
    const hull = c.createLinearGradient(0, -B, 0, B);
    hull.addColorStop(0, '#3a4652'); hull.addColorStop(0.5, '#6a7888'); hull.addColorStop(1, '#2e3844');
    c.fillStyle = hull; c.beginPath();
    c.moveTo(L * 0.48, 0); c.quadraticCurveTo(L * 0.35, -B * 0.95, -L * 0.35, -B * 0.75);
    c.lineTo(-L * 0.48, -B * 0.2); c.lineTo(-L * 0.48, B * 0.2); c.lineTo(-L * 0.35, B * 0.75);
    c.quadraticCurveTo(L * 0.35, B * 0.95, L * 0.48, 0); c.fill();
    // deck
    c.fillStyle = '#4a5560'; c.fillRect(-L * 0.32, -B * 0.35, L * 0.55, B * 0.7);
    // superstructure
    c.fillStyle = '#d8dce0'; c.fillRect(-L * 0.08, -B * 0.28, L * 0.22, B * 0.56);
    c.fillStyle = '#2a3340'; c.fillRect(-L * 0.02, -B * 0.18, L * 0.1, B * 0.36);
    // turrets (tier = more)
    const guns = 1 + tier;
    for (let i = 0; i < guns; i++) {
      const gx = L * (0.18 - i * 0.2) - recoil * 4;
      c.fillStyle = '#1e242c'; c.beginPath(); c.arc(gx, 0, 6 + tier, 0, 7); c.fill();
      c.fillStyle = '#11151a'; c.fillRect(gx, -2.5, 18 + tier * 3, 5);
    }
    // mast / radar escalate
    c.strokeStyle = '#cfd5da'; c.lineWidth = 2; c.beginPath(); c.moveTo(L * 0.02, 0); c.lineTo(L * 0.02, -B * (0.9 + tier * 0.15)); c.stroke();
    if (tier >= 1) { c.fillStyle = '#8fa0b0'; c.fillRect(-4, -B * 1.05, 12, 5); }
    if (tier >= 2) { c.fillStyle = '#ffb35a'; c.beginPath(); c.arc(L * 0.02, -B * 1.15, 4, 0, 7); c.fill(); }
    c.restore();
    if (vis.glow) {
      const gr = c.createRadialGradient(x, y, 4, x, y, L * 0.5);
      gr.addColorStop(0, vis.glow + '55'); gr.addColorStop(1, vis.glow + '00');
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, L * 0.5, B * 0.9, 0, 0, 7); c.fill();
    }
  }
  /** The Bulwark Battle Tank in the look of its upgrades (bulwarkArt.ts); it faces left or right. False = pictures not there yet. */
  private bulwark(look: number, x: number, y: number, vis: TierVisual, aim: number, recoil: number): boolean {
    const im = IMG['bulwark_' + look]; if (!im) return false;
    const c = this.ctx, w = BULWARK_W * (vis.scale ?? 1), h = w * im.height / im.width, [fx, fy] = BULWARK_FOOT, dir = Math.cos(aim) < -0.15 ? -1 : 1, gy = y + 6, bx = x - dir * recoil * 6;
    if (vis.glow) {
      const gr = c.createRadialGradient(x, gy, 6, x, gy, w * 0.62); gr.addColorStop(0, vis.glow + '55'); gr.addColorStop(1, vis.glow + '00');
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, gy, w * 0.62, w * 0.4, 0, 0, 7); c.fill();
    }
    this.shadowAt(x + 3, gy + h * 0.07, w * 0.46, h * 0.24, 0.45); this.topY = gy - h * (fy - 0.06);
    c.save(); c.translate(bx, gy); c.scale(dir, 1); c.drawImage(im, -fx * w, -fy * h, w, h); c.restore();
    if (recoil > 0.55) { const m = BULWARK_MUZZLE[look] ?? BULWARK_MUZZLE[0]; this.fx2d.attachedMuzzle(bx + dir * (m[0] - fx + 0.05) * w, gy + (m[1] - fy) * h, look % 3 === 0 && look ? 66 : 52, dir < 0 ? Math.PI - 0.35 : 0.35, (recoil - 0.55) / 0.45); }
    return true;
  }
  /** t42/t64: the painted v3 tank when available (flips to face its target); else its 16-yaw sheet. */
  private vehicle(k: string, tier: number, x: number, y: number, vis: TierVisual, aim: number, recoil: number, _phase: number) {
    const c = this.ctx; tier = tier ? Math.min(2, tier > 2 ? ((tier - 1) % 3 ? 1 : 2) : tier) : 0;
    const painted = body('unsc_' + k, tier), m = MIL[`${k}_${tier}`], im = IMG[`mil:${k}_${tier}`], ppm = (m?.ppm ?? 25) * MIL_K, el = m?.elev ?? 0.72, se = Math.sin(el), ce = Math.cos(el), L = [7.6, 8.6, 9.6][tier] * ppm;
    if (vis.glow) {
      const gr = c.createRadialGradient(x, y + 4, 6, x, y + 4, L * 0.6);
      gr.addColorStop(0, vis.glow + '66'); gr.addColorStop(1, vis.glow + '00');
      c.fillStyle = gr; c.beginPath(); c.ellipse(x, y + 4, L * 0.6, L * 0.6 * se, 0, 0, 7); c.fill();
    }
    if (painted) {
      const [w, h] = this.fitWH(painted, 108 * (vis.scale ?? 1)), flip = Math.cos(aim) < -0.15, dir = flip ? -1 : 1;
      this.shadowAt(x, y + 6, w * 0.42, h * 0.16, 0.4); this.topY = y + 8 - h * 0.84;
      this.feet(painted, x - dir * recoil * 6, y + 8, w, h, flip, 1, 1);
      if (recoil > 0.55) this.fx2d.attachedMuzzle(x + dir * w * 0.48, y + 8 - h * 0.45, 50 + tier * 8, flip ? Math.PI : 0, (recoil - 0.55) / 0.45);
      return;
    }
    if (!im || !m) { c.fillStyle = '#556b2f'; c.fillRect(x - 60, y - 40, 120, 70); return; }
    const n = m.n ?? 16, a = ((aim % TAU) + TAU) % TAU, i = Math.round(a / (TAU / n)) % n, fa = i * TAU / n, ox = x - Math.cos(fa) * recoil * 6, oy = y + 4 - Math.sin(fa) * recoil * 6 * se, w = m.fw * MIL_K, h = m.fh * MIL_K;
    c.drawImage(im, (i % 4) * m.fw, ((i / 4) | 0) * m.fh, m.fw, m.fh, ox - w / 2, oy - m.ay * MIL_K, w, h);
    if (recoil > 0.55 && m.muzzle) this.fx2d.attachedMuzzle(ox + Math.cos(fa) * (m.muzzle[0] + 0.5) * ppm, oy + Math.sin(fa) * (m.muzzle[0] + 0.5) * ppm * se - m.muzzle[1] * ppm * ce, 50 + tier * 8, fa, (recoil - 0.55) / 0.45);
  }
  /** Military prop cluster (sprite rendered off the 3D model, baked shadow). */
  private prop(pr: MapProp) {
    const s = this.wreck.struct(this.g, 'prop', this.g.props.indexOf(pr)); if (s && !s.n) return; if (this.builtTop('prop_' + pr.kind, 'prop', pr.x, pr.y, pr.flip ? Math.PI : 0, 0, 1, true, s)) return;
    const c = this.ctx, whole = IMG['mil:prop_' + pr.kind], m = MIL['prop_' + pr.kind], im = whole && this.wreck.sprite(this.g, 'prop', this.g.props.indexOf(pr), whole, pr.flip); if (!im || !m) return;
    const w = m.fw * MIL_K, h = m.fh * MIL_K;
    c.save(); c.translate(pr.x, pr.y); if (pr.flip) c.scale(-1, 1); c.drawImage(im, -w / 2, -m.ay * MIL_K, w, h); c.restore();
  }
  /** Two-part body: bottom 46% (legs / base) drawn upright, top part rotated around the waist
   *  so arms + weapon visibly swing, aim and throw. Slight overlap hides the seam. */
  private splitFeet(im: Img, x: number, footY: number, w: number, h: number, flip: boolean, upRot: number, sy = 1) {
    const c = this.ctx, iw = im.width, ih = im.height, cut = 0.54, ov = 0.04;
    c.save(); c.translate(x, footY); c.scale(flip ? -1 : 1, sy);
    c.drawImage(im, 0, ih * cut, iw, ih * (1 - cut), -w / 2, -h * (1 - cut), w, h * (1 - cut)); // legs
    c.translate(0, -h * (1 - cut)); c.rotate(flip ? -upRot : upRot);
    c.drawImage(im, 0, 0, iw, ih * (cut + ov), -w / 2, -h * cut, w, h * (cut + ov)); // torso + arms
    c.restore();
  }
  private img(im: Img, x: number, y: number, sz: number, flip = false, rot = 0) {
    const c = this.ctx, [w, h] = this.fitWH(im, sz);
    c.save(); c.translate(x, y); if (rot) c.rotate(rot); if (flip) c.scale(-1, 1); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
  }
  private sk = 1; /** The rings at a tower's feet are flat ellipses; under the destroyer, which is seen from above, they are this much rounder. */ private rnd = 1; /** t216: where the tower sprite drawn last ends at the top (its health bar sits just above). */ private topY = 0;
  /** t108: draw f() scaled by SCALE.sprite about (x, y) (the feet), so towers / troops / mobs read bigger on the big maps. */
  private scaled(x: number, y: number, f: () => void) {
    const k = SCALE.sprite; if (k === 1) { f(); return; }
    const c = this.ctx, was = this.sk; c.save(); this.sk = k; c.translate(x, y); c.scale(k, k); c.translate(-x, -y); try { f(); } finally { this.sk = was; c.restore(); }
  }
  private tower(t: Tower, sel: boolean, selT: Tower | null = null) {
    if (sel) { // range ring + LOS stay in world units (not sprite-scaled)
      const r = t.combat ? t.range(t.t.combat!.range) : t.cover ? t.t.cover!.auraRadius : 0;
      if (t.t.combat?.global) this.wholeMap(t); else if (r) this.range(t.x, t.y, r);
      if (r && usesLOS(t.data.id)) this.losShadow(t, Math.min(r, LOS.maxDist));
    }
    this.scaled(t.x, t.y + ((t.data.footprint ?? 1) > 1 ? 6 : 18), () => this.towerBody(t, sel, selT));
  }
  /** A tower that reaches everywhere: a frame round the whole map and slow rings going out from it. */
  private wholeMap(t: Tower) {
    const c = this.ctx, m = this.g.map, tm = this.g.time, z = this.cam.zoom, col = t.t.visual.glow ?? '#9be36a', R = Math.hypot(m.width, m.height) * 0.6;
    c.save(); c.strokeStyle = col; c.lineWidth = 5 / z; c.setLineDash([22 / z, 14 / z]); c.lineDashOffset = -tm * 30 / z; c.globalAlpha = 0.85; c.strokeRect(5 / z, 5 / z, m.width - 10 / z, m.height - 10 / z); c.setLineDash([]);
    for (let i = 0; i < 3; i++) { const k = (tm * 0.22 + i / 3) % 1; c.globalAlpha = 0.4 * (1 - k); c.lineWidth = 3 / z; c.beginPath(); c.arc(t.x, t.y, R * k, 0, 7); c.stroke(); }
    c.restore();
  }
  private towerBody(t: Tower, sel: boolean, selT: Tower | null) {
    const c = this.ctx, afloat = t.data.sprite === 'proc:unsc_destroyer', bow = afloat ? Math.abs(Math.sin(this.hull(t))) : 0, above = fromAbove(t.data.sprite, t.look); this.rnd = afloat || above ? 2.2 : 1;
    if (t.slide) { // dust trail while sliding into the organized grid
      c.fillStyle = 'rgba(230,210,160,0.55)';
      for (let i = 0; i < 4; i++) { const k = i / 4; c.beginPath(); c.arc(t.slide.fx + (t.x - t.slide.fx) * k, t.slide.fy + (t.y - t.slide.fy) * k + 18, 4 + i * 2, 0, 7); c.fill(); }
    }
    const big = (t.data.footprint ?? 1) > 1, tank = t.data.id === 'unsc_tank', top = tank && above ? 62 : tank || t.data.sprite === 'proc:unsc_destroyer' ? 84 : big ? 140 : above ? 46 : 38, pw = tank && above ? 2.1 : big ? 2.6 : 1, dy = big || above ? 6 : 18;
    if (this.g.net !== 'solo' && this.g.mode === 'coop') this.ownerRing(t.x, t.y + (above ? 6 : 18), 30 * pw, PCOLORS[t.owner] ?? '#fff');
    const bm = buildMark(t);
    if (this.g.rageT > 0 && t.t.combat) { // t106 Rage: flickering red-orange heat ring under every gun
      const c = this.ctx, T = this.g.time, k = 0.55 + 0.45 * Math.sin(T * 14 + t.uid);
      c.save(); c.strokeStyle = `rgba(255,${Math.round(70 + 60 * k)},40,${0.55 + 0.35 * k})`; c.lineWidth = 3;
      c.beginPath(); c.ellipse(t.x, t.y + dy, 26 * pw + k * 4, (10 * pw + k * 2) * this.rnd, 0, 0, 7); c.stroke(); c.restore();
      if (t.engaged && (t.uid + Math.floor(T * 8)) % 5 === 0) this.additive(IMG.fx_spark, t.x, t.y - 20, 16, T * 5, 0.7);
    }
    if (t.prox) this.proxLinks(t, sel || (!!selT && (selT === t.prox.elemFrom || selT === t.prox.support)));
    if (t.fused) this.fusedAura(t, pw, dy); else if (bm) this.specAura(t, pw, dy, bm.color, !!t.data.hidden);
    if (sel && !t.fused && t.main != null) { const fp = this.g.fusionPartner(t); if (fp) this.fusionLink(t, fp); const rp = this.g.recipePartner(t); if (rp) this.fusionLink(t, rp.o, isDiscovered(rp.r.id) ? towerById(rp.r.id).mark?.color ?? '#c9a6ff' : '#c9a6ff'); }
    if (t.disabled) c.globalAlpha = 0.55;
    this.topY = t.y - top; this.wallT = t.data.id === 'stone_wall' ? t : null; this.towerImg(t.data.sprite, t.look, t.x, t.y, t.t.visual, afloat ? this.hull(t) : above ? this.face(t, t.engaged || t.possessedBy >= 0 || t.sinceFire < 1 ? t.aimVis : null, 14, tank ? 0.4 : 1.2) : t.aimVis, false, t.recoil, (t.uid % 7) * 0.9, { charge: t.charge, since: t.sinceFire, engaged: t.engaged, ...(tank ? { hull: this.hull(t) } : {}) }); this.wallT = null;
    if (t.hypno) { const n = t.hypno.mine.filter((e) => e.alive).length; if (n) this.label(t.x, t.y - 44, '🌀'.repeat(n), '#ff7ae6', 11); }
    c.globalAlpha = 1;
    this.stepPips(t.x, t.y + (tank ? (above ? 60 : 54) : above ? 42 : afloat ? 52 + 38 * bow : big ? 74 : 26), t.data.id, t.up);
    if (t.fused) this.fusedBadge(t.x + 22 * pw, t.y - top + 6);
    if (bm) this.specBadge(t.x - (t.fused ? 22 : -22) * pw, t.y - top + 6, bm.color, bm.glyph);
    if (t.possessedBy >= 0) this.possessBadge(t.x, t.y - top - 16, t.possessedBy);
    if (t.health.frac < 0.999) this.bar(t.x, this.topY - 6, big ? 84 : 40, t.health.frac, t.disabled ? '#888' : this.g.net !== 'solo' && this.g.mode === 'coop' ? PCOLORS[t.owner] ?? '#5fe06a' : '#5fe06a', t.uid); // t216: over its head, only once hurt (the ring at its feet says whose it is)
    if (t.disabled) this.label(t.x, t.y - 46, 'OFFLINE', '#ff8a7a');
    if (t.garrisoned.length) this.label(t.x, t.y + 40, '●'.repeat(t.garrisoned.length) + '○'.repeat(Math.max(0, t.gSlots() - t.garrisoned.length)), '#7fd3ff', 11);
    if (t.farm && t.farm.crates > 0) { const n = Math.min(6, Math.ceil(t.farm.crates / 15)); for (let i = 0; i < n; i++) if (IMG.fx_crate) this.img(IMG.fx_crate, t.x + 26 + (i % 2) * 12, t.y + 14 - Math.floor(i / 2) * 11, 18); this.label(t.x + 32, t.y - 24, `¢${t.farm.crates}`, '#ffe14d', 11); }
    if (t.ability && t.abilityCd <= 0) this.additive(IMG.fx_spark, t.x, t.y - 46, 22 + Math.sin(this.g.time * 6) * 4, this.g.time * 2, 0.8);
    if (sel || t.pulse > 0) {
      const pu = t.pulse; c.strokeStyle = pu > 0 ? `rgba(255,${Math.round(220 - pu * 120)},120,${0.6 + pu * 0.4})` : '#fff'; c.lineWidth = 2 + pu * 3;
      c.setLineDash(sel ? [5, 4] : []); c.beginPath(); c.ellipse(t.x, t.y + dy, 30 * pw + pu * 10, (12 * pw + pu * 4) * this.rnd, 0, 0, 7); c.stroke(); c.setLineDash([]);
    }
    this.rnd = 1;
  }
  /** t104 fused super-tower: pulsing gold ground glow + two counter-rotating dashed rings + orbiting sparks. */
  private fusedAura(t: Tower, pw: number, dy: number) {
    const c = this.ctx, T = this.g.time, R = 34 * pw, y = t.y + dy, pulse = 0.5 + 0.5 * Math.sin(T * 3 + t.uid);
    c.save();
    const gr = c.createRadialGradient(t.x, y, 2, t.x, y, R * 1.5);
    gr.addColorStop(0, `rgba(255,216,74,${0.35 + pulse * 0.2})`); gr.addColorStop(1, 'rgba(255,216,74,0)');
    c.fillStyle = gr; c.beginPath(); c.ellipse(t.x, y, R * 1.5, R * 0.62 * this.rnd, 0, 0, 7); c.fill();
    c.lineWidth = 2.5; c.strokeStyle = '#ffd84a'; c.setLineDash([9, 6]); c.lineDashOffset = -T * 30;
    c.beginPath(); c.ellipse(t.x, y, R * 1.12, R * 0.45 * this.rnd, 0, 0, 7); c.stroke();
    c.strokeStyle = 'rgba(255,243,176,0.8)'; c.lineWidth = 1.5; c.setLineDash([4, 8]); c.lineDashOffset = T * 40;
    c.beginPath(); c.ellipse(t.x, y, R * 1.32, R * 0.53 * this.rnd, 0, 0, 7); c.stroke(); c.setLineDash([]);
    for (let i = 0; i < 3; i++) { const a = T * 1.6 + (i * Math.PI * 2) / 3; this.additive(IMG.fx_spark, t.x + Math.cos(a) * R * 1.2, y + Math.sin(a) * R * 0.48 * this.rnd - 6, 14, a, 0.85); }
    c.restore();
  }
  /** t105 proximity: faint animated link to the adjacent ice / fire / support tower (brighter when either end is selected). */
  private proxLinks(t: Tower, hi: boolean) {
    const c = this.ctx, T = this.g.time, p = t.prox!;
    const one = (o: Tower | null, col: string) => {
      if (!o || !o.alive) return;
      c.strokeStyle = col; c.globalAlpha = hi ? 0.85 : 0.22; c.lineWidth = hi ? 2.5 : 1.5; c.setLineDash([2, 6]); c.lineDashOffset = -T * 18;
      c.beginPath(); c.moveTo(o.x, o.y + 12); c.lineTo(t.x, t.y + 12); c.stroke();
      const k = (T * 0.8 + t.uid * 0.13) % 1; c.fillStyle = col; c.beginPath(); c.arc(o.x + (t.x - o.x) * k, o.y + 12 + (t.y - o.y) * k, hi ? 3 : 2, 0, 7); c.fill();
    };
    c.save();
    one(p.elemFrom, p.elem === 'chill' ? '#9fe8ff' : '#ff8a3a');
    if (p.support !== p.elemFrom) one(p.support, '#9aff7a');
    c.setLineDash([]); c.restore();
  }
  /** t105 specialized / recipe tower: a steady coloured ground ring (recipes: a slowly turning double ring with motes). */
  private specAura(t: Tower, pw: number, dy: number, col: string, recipe: boolean) {
    const c = this.ctx, T = this.g.time, R = 32 * pw, y = t.y + dy;
    c.save();
    const gr = c.createRadialGradient(t.x, y, 2, t.x, y, R * 1.35);
    gr.addColorStop(0, hexA(col, recipe ? 0.42 : 0.28)); gr.addColorStop(1, hexA(col, 0));
    c.fillStyle = gr; c.beginPath(); c.ellipse(t.x, y, R * 1.35, R * 0.56 * this.rnd, 0, 0, 7); c.fill();
    c.strokeStyle = col; c.lineWidth = 2; c.beginPath(); c.ellipse(t.x, y, R * 1.05, R * 0.42 * this.rnd, 0, 0, 7); c.stroke();
    if (recipe) {
      c.lineWidth = 1.5; c.setLineDash([3, 5]); c.lineDashOffset = T * 25; c.beginPath(); c.ellipse(t.x, y, R * 1.3, R * 0.52 * this.rnd, 0, 0, 7); c.stroke(); c.setLineDash([]);
      for (let i = 0; i < 4; i++) { const a = -T * 1.2 + (i * Math.PI) / 2; c.fillStyle = col; c.beginPath(); c.arc(t.x + Math.cos(a) * R * 1.18, y + Math.sin(a) * R * 0.47 * this.rnd - 4, 2.6, 0, 7); c.fill(); }
    }
    c.restore();
  }
  /** t105 branch emblem: coloured disc with the branch glyph (vector letter, no emoji font needed). */
  private specBadge(x: number, y: number, col: string, glyph: string) {
    const c = this.ctx;
    c.save(); c.fillStyle = '#141a22'; c.strokeStyle = col; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y - 10); c.lineTo(x + 9, y - 3); c.lineTo(x + 6, y + 9); c.lineTo(x - 6, y + 9); c.lineTo(x - 9, y - 3); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = col; c.font = 'bold 10px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(glyph, x, y + 1); c.restore();
  }
  /** Gold ★ medallion over a fused tower. */
  private fusedBadge(x: number, y: number) {
    const c = this.ctx;
    c.save(); c.fillStyle = '#2a1d00'; c.strokeStyle = '#ffd84a'; c.lineWidth = 2;
    c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffd84a'; c.beginPath();
    for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 2.8 : 6.6; c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    c.closePath(); c.fill(); c.restore();
  }
  /** Selected max-tier tower: dashed gold link to the neighbour it can fuse with. */
  private fusionLink(a: Tower, b: Tower, col = 'rgba(255,216,74,0.9)') {
    const c = this.ctx, T = this.g.time;
    c.save(); c.strokeStyle = col; c.lineWidth = 3; c.setLineDash([6, 6]); c.lineDashOffset = -T * 24;
    c.beginPath(); c.moveTo(a.x, a.y + 10); c.lineTo(b.x, b.y + 10); c.stroke(); c.setLineDash([]);
    c.beginPath(); c.ellipse(b.x, b.y + 18, 30, 12, 0, 0, 7); c.stroke();
    c.restore();
    this.label((a.x + b.x) / 2, (a.y + b.y) / 2 - 8, '⚛ fuse', '#ffd84a', 11);
  }
  private pips(x: number, y: number, tier: number, glow?: string) {
    const c = this.ctx;
    for (let i = 0; i <= tier; i++) {
      const px = x + (i - tier / 2) * 10;
      c.fillStyle = tier === 0 ? '#ddd' : glow ?? '#ffd24a'; c.strokeStyle = '#1d2128'; c.lineWidth = 1.5;
      c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 2 : 4.6; c.lineTo(px + Math.cos(a) * r, y + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke();
    }
  }
  /** Upgrades owned: one star per step in its path's colour, a small gap between the paths (one grey star = none yet). */
  private stepPips(x: number, y: number, id: string, up: Up) {
    const ps = PATHS[id], cols: string[] = []; if (ps) up.forEach((n, p) => { for (let i = 0; i < n; i++) cols.push(ps[p].color); });
    if (!cols.length) { this.pips(x, y, 0); return; }
    const c = this.ctx, gap = up.filter((n) => n > 0).length > 1 ? 4 : 0, w = (cols.length - 1) * 9 + gap; let px = x - w / 2;
    c.strokeStyle = '#1d2128'; c.lineWidth = 1.5;
    cols.forEach((col, i) => {
      if (i && col !== cols[i - 1]) px += gap; c.fillStyle = col; c.beginPath();
      for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + (k * Math.PI) / 5, r = k % 2 ? 2 : 4.6; c.lineTo(px + Math.cos(a) * r, y + Math.sin(a) * r); }
      c.closePath(); c.stroke(); c.fill(); px += 9;
    });
  }
  /** Marked by a tower (it takes more damage from everyone): small red brackets over its body. */
  private markFx(e: Enemy, y: number, r: number) {
    if (e.markT <= 0) return;
    const c = this.ctx, s = r * (1 + 0.08 * Math.sin(this.g.time * 7)); c.save(); c.globalAlpha = Math.min(1, e.markT * 2); c.strokeStyle = '#ff5a6a'; c.lineWidth = 2;
    for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + (k * Math.PI) / 2; c.beginPath(); c.arc(e.x, y, s, a - 0.32, a + 0.32); c.stroke(); }
    c.restore();
  }
  /** Crisp health bar, pixel-snapped, with a damage ghost that drains behind. t216: a hairline (3 px on screen, 4 for bosses and the base) and
   *  about half as wide as what it belongs to, at every zoom, so it never hides a tower or a trooper. `y` = its lower edge; shown sizes in `barSeen`. */
  private bar(x: number, y: number, w: number, f: number, col: string, id?: number) {
    const c = this.ctx, z = this.cam.zoom * this.sk, px = 1 / z, big = w >= 70;
    f = Math.max(0, Math.min(1, f));
    let gf = f;
    if (id !== undefined) { const prev = this.ghosts.get(id) ?? f; gf = prev > f ? prev - Math.max(0.004, (prev - f) * 0.06) : f; this.ghosts.set(id, gf); if (this.ghosts.size > 3000) this.ghosts.clear(); }
    const W = Math.round(Math.max(big ? 26 : 12, Math.min(big ? 84 : 40, w * z * (big ? 0.7 : 0.55)))) * px, h = (big ? 4 : 3) * px, X = Math.round((x - W * 0.5) * z) * px, Y = Math.round(y * z) * px - h;
    c.fillStyle = 'rgba(8,10,14,0.7)'; c.fillRect(X - px, Y - px, W + 2 * px, h + 2 * px);
    if (gf > f) { c.fillStyle = 'rgba(255,255,255,0.75)'; c.fillRect(X, Y, W * gf, h); }
    c.fillStyle = col; c.fillRect(X, Y, W * f, h);
    this.barSeen.w = Math.max(this.barSeen.w, W * z); this.barSeen.h = Math.max(this.barSeen.h, h * z); this.barSeen.n++;
  }
  /** t216: the widest / thickest health bar drawn since the last reset, in screen px (test hook). */
  barSeen = { w: 0, h: 0, n: 0 };
  /** Damage-number screen sizes drawn since the last reset (test hook). */
  dmgPxSeen = { min: Infinity, max: 0, n: 0 };
  private label(x: number, y: number, s: string, col: string, size = 12, stroke = 3) {
    const c = this.ctx; c.font = `bold ${size}px Fredoka, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = stroke; c.strokeStyle = 'rgba(0,0,0,0.75)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y);
  }

  // ---------------------------------------------------------------- units
  private prev = new Map<number, { x: number; y: number; walk: number; moving: number; ang?: number }>();
  /** Part-based unit motion: walk hop + sway while moving, breathing idle, recoil + muzzle flash
   *  (ranged) or a forward lunge (melee) when attacking. Drop pods fall with a burn trail. */
  /** t80: a parked (empty) Raider Buggy / Bulwark Scorpion on the map — same sprites as the driven ones, no crew glow. */
  private parkedVeh(p: ParkedVeh) {
    const c = this.ctx, g = this.g, d = unitById(p.kind); if (!d) return;
    const tier = g.unitTier(p.kind), t = d.tiers[tier];
    if (p.kind === 'warthog' && TOP['warthog_' + tier] && this.buggyTop(tier, p.x, p.y, t.visual, p.ang, p.ang, 0)) { /* drawn */ } else if (p.kind === 'scorpion' && TOP['bulwark_' + SCORPION[Math.min(2, tier)]] && this.bulwarkTop(SCORPION[Math.min(2, tier)], p.x, p.y, t.visual, p.ang, 0, p.ang)) { /* drawn */ }
    else if (p.kind === 'scorpion' && body('unsc_tank', Math.min(2, tier))) this.vehicle('tank', Math.min(2, tier), p.x, p.y, t.visual, p.ang, 0, p.id);
    else {
      const im = body(d.sprite, tier), sz = UNIT_PX * (t.visual.scale ?? 1) * 1.8;
      this.shadowAt(p.x + 2, p.y + 13, sz * 0.32, sz * 0.11, 0.35);
      if (im) { const [w, h] = this.fitWH(im, sz); this.feet(im, p.x, p.y + 14, w, h, Math.cos(p.ang) < 0, 1, 1, 0); }
    }
    c.save(); c.globalAlpha = 0.85; this.label(p.x, p.y + 30, 'F', '#ffd84a', 10); c.restore();
  }
  private unit(u: Unit, sel: boolean) {
    const c = this.ctx, g = this.g, tt = g.unitTier(u.data.id), t = u.data.tiers[tt], tier = u.data.lookTier ?? tt;
    if (u.dropT > 0) { // orbital drop pod falling
      const k = u.dropT / 0.7, pod = IMG.drop_pod, py = u.y - k * 240, tp = topArt('drop_pod');
      if (tp) { const q = 0.62 / TOP_SHARP; c.globalAlpha = TOP_SHADE * (1 - k * 0.7); this.putTop(c, tp, 0, 0, u.x + SUN.x * k * 120, u.y + 8 + SUN.y * k * 60, q, true); c.globalAlpha = 1; this.additive(IMG.fx_boom_fire ?? IMG.fx_boom, u.x, py - 26, 36, 0, 0.8); this.putTop(c, tp, 0, 0, u.x, py + 8, q); return; }
      this.shadowAt(u.x, u.y + 12, 18 * (1 - k * 0.5), 6, 0.45 * (1 - k));
      if (pod) {
        this.additive(IMG.fx_boom_fire ?? IMG.fx_boom, u.x, py - 30, 34, 0, 0.8);
        this.feet(pod, u.x, py + 14, 22, 30);
      }
      return;
    }
    const st = this.prev.get(u.uid) ?? { x: u.x, y: u.y, walk: Math.random() * 6, moving: 0 };
    const d = Math.hypot(u.x - st.x, u.y - st.y);
    st.moving = d > 0.05 ? Math.min(1, st.moving + 0.25) : Math.max(0, st.moving - 0.1);
    if (d > 0.4) { const na = Math.atan2(u.y - st.y, u.x - st.x), pa = st.ang ?? na; st.ang = pa + Math.atan2(Math.sin(na - pa), Math.cos(na - pa)) * 0.25; }
    st.walk += d * 0.22; st.x = u.x; st.y = u.y; this.prev.set(u.uid, st);
    // t42 real scale: the M808 Scorpion is drawn from the same ~8 m tank sheets as the Tank tower; the Warthog jeep is ~1.7x a trooper
    const veh = u.data.id === 'warthog' ? 1.8 : u.data.flies ? 3 : 1;
    if (u.data.flies && this.skyranger(u, Math.min(2, tier), st, t.visual, sel)) return;
    if (u.data.vehicle && !u.data.flies && (u.data.id === 'warthog' ? TOP['warthog_' + tier] : TOP['bulwark_' + SCORPION[Math.min(2, tier)]])) { // both turn their gun on their own
      const atk = u.attackAnim > 0 ? Math.min(1, u.attackAnim / 0.18) : 0, jeep = u.data.id === 'warthog'; if (st.ang === undefined) st.ang = u.facing < 0 ? Math.PI : 0;
      const look = u.manual?.aim ?? u.netAim ?? (g.time - u.aimedT < 1.2 ? u.aimed : null), a = this.face(u, look ?? st.ang, 9, st.ang), R = jeep ? 44 : 66, pu = Math.max(u.hitPulse, u.squad.pulse);
      if (sel || pu > 0) { c.strokeStyle = u.hitPulse > u.squad.pulse ? '#ff9a8a' : '#7fd3ff'; c.lineWidth = 2 + pu * 2; c.beginPath(); c.ellipse(u.x, u.y + 6, R, R * 0.92, 0, 0, 7); c.stroke(); }
      if (jeep ? this.buggyTop(tier, u.x, u.y, t.visual, st.ang, a, atk) : this.bulwarkTop(SCORPION[Math.min(2, tier)], u.x, u.y, t.visual, a, atk, st.ang)) {
        if (u.health.frac < 0.999) this.bar(u.x, u.y - R - 8, jeep ? 36 : 60, u.health.frac, '#7fd3ff', u.uid); if (u.stars) this.label(u.x, u.y - R - 16, '★'.repeat(u.stars), '#ffd84a', 10); return;
      }
    }
    if (u.data.id === 'scorpion' && body('unsc_tank', Math.min(2, tier))) {
      const atk = u.attackAnim > 0 ? Math.min(1, u.attackAnim / 0.18) : 0;
      if (st.ang === undefined) st.ang = u.facing < 0 ? Math.PI : 0;
      this.vehicle('tank', Math.min(2, tier), u.x, u.y, t.visual, st.ang, atk, u.uid);
      if (sel) { c.strokeStyle = '#7fd3ff'; c.lineWidth = 2; c.beginPath(); c.ellipse(u.x, u.y + 6, 105, 40, 0, 0, 7); c.stroke(); }
      if (u.health.frac < 0.999) this.bar(u.x, u.y - 130, 60, u.health.frac, '#7fd3ff', u.uid);
      if (u.stars) this.label(u.x, u.y - 140, '★'.repeat(u.stars), '#ffd84a', 10);
      return;
    }
    if (TOP[`${u.data.sprite}_${tier}`] && this.unitTop(u, `${u.data.sprite}_${tier}`, st, t.visual, sel)) return;
    const im = body(u.data.sprite, tier), sz = UNIT_PX * (t.visual.scale ?? 1) * (u.isWorker ? 0.9 : 1) * veh;
    const footY = u.y + 14;
    if (t.visual.glow) { c.fillStyle = t.visual.glow + '44'; c.beginPath(); c.ellipse(u.x, footY - 1, sz * 0.42, sz * 0.15, 0, 0, 7); c.fill(); }
    this.shadowAt(u.x + 2, footY - 1, sz * 0.32, sz * 0.11, 0.35);
    if (sel || u.hitPulse > 0 || u.squad.pulse > 0) {
      const pu = Math.max(u.hitPulse, u.squad.pulse);
      const col = u.squad.pulse > u.hitPulse ? `rgba(127,232,255,${0.5 + pu * 0.5})` : u.hitPulse > 0 ? `rgba(255,${Math.round(200 - pu * 140)},${Math.round(200 - pu * 140)},${0.55 + pu * 0.45})` : '#7fd3ff';
      c.strokeStyle = col; c.lineWidth = 2 + pu * 2; c.beginPath(); c.ellipse(u.x, footY - 2, sz * 0.45 + pu * 6, sz * 0.18 + pu * 2, 0, 0, 7); c.stroke();
    }
    if (u.beamTo && u.beamTo.alive) {
      c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,60,40,0.5)'; c.lineWidth = 7; c.beginPath(); c.moveTo(u.x + u.facing * 10, u.y - 12); c.lineTo(u.beamTo.x, u.beamTo.y); c.stroke();
      c.strokeStyle = 'rgba(255,230,220,0.95)'; c.lineWidth = 2; c.stroke(); c.restore();
      if (Math.random() < 0.5) this.parts.spawn(PK.Glow, u.beamTo.x, u.beamTo.y, (Math.random() - 0.5) * 80, (Math.random() - 0.5) * 80, 0.3, 8, 0xff5040);
    }
    if (im) {
      const [w, h] = this.fitWH(im, sz);
      requestUnitWalk(u.data.sprite, tier);
      const hop = Math.abs(Math.sin(st.walk)) * 2.6 * st.moving;
      const sway = Math.sin(st.walk) * 0.07 * st.moving;
      const breathe = 1 + Math.sin(g.time * 2.6 + u.uid) * 0.015 * (1 - st.moving);
      const atk = u.attackAnim > 0 ? Math.min(1, u.attackAnim / 0.18) : 0;
      const ranged = t.stats.range >= 60, dir = u.facing < 0 ? -1 : 1;
      const lunge = ranged ? -atk * 2 : atk * 6, rot = sway + (ranged ? 0 : atk * 0.18 * dir);
      // t122: baked 6-frame walk at ~8 FPS while moving; original idle when stopped or attacking
      const walkIm = !u.data.vehicle && st.moving > 0.3 && atk === 0 ? unitWalkFrame(u.data.sprite, tier, g.time + u.uid * 0.13) : undefined;
      if (walkIm) { unitWalkDrawn.walk++; this.feet(walkIm, u.x, footY, w, h, u.facing < 0); }
      else if (u.data.vehicle) this.feet(im, u.x + lunge * dir, footY - hop * 0.4 - Math.sin(st.walk * 3) * 0.8 * st.moving, w, h, u.facing < 0, 1, breathe, sway * 0.3);
      else { unitWalkDrawn.other++; this.limbs(im, u.x + lunge * dir, footY - hop, w, h, u.facing < 0, breathe, rot, st.walk, st.moving, ranged ? -atk * 0.12 : atk * 0.3); }
      if (ranged && atk > 0.35 && !u.isWorker) this.fx2d.attachedMuzzle(u.x + dir * w * 0.5, footY - hop - h * 0.66, 16 + tier * 3, dir < 0 ? Math.PI : 0, atk);
    }
    if (u.health.frac < 0.999) this.bar(u.x, u.y - sz * 0.75, 24, u.health.frac, '#7fd3ff', u.uid);
    if (u.stars) this.label(u.x, u.y - sz * 0.75 - (u.health.frac < 0.999 ? 9 : 2), '★'.repeat(u.stars), '#ffd84a', 10);
    if (u.isWorker && (u as Unit & { status?: string }).status && (u as Unit & { status: string }).status !== 'idle')
      this.label(u.x, u.y - sz * 0.9, ({ 'organizing farms': '🧹', collecting: '¢', repairing: '🔧' } as Record<string, string>)[(u as Unit & { status: string }).status] ?? '', '#ffe14d', 12);
  }

  /** A trooper seen from above: he walks the way he goes and turns to what he shoots at. False = no pictures. */
  private unitTop(u: Unit, key: string, st: { walk: number; moving: number; ang?: number }, vis: TierVisual, sel: boolean): boolean {
    const t = topArt(key); if (t === null) return false; const c = this.ctx, z = vis.scale ?? 1, mid = u.garrison || u.manual || u.squad.units.length < 2 ? u : u.squad.center, off = (d: number) => Math.max(-14, Math.min(14, d * TROOP.room)), x = u.x + off(u.x - mid.x), y = u.y + 8 + off(u.y - mid.y), W = 36 * z, pu = Math.max(u.hitPulse, u.squad.pulse), atk = u.attackAnim > 0 ? Math.min(1, u.attackAnim / 0.18) : 0;
    if (vis.glow) { c.fillStyle = vis.glow + '38'; c.beginPath(); c.ellipse(x, y, W * 0.62, W * 0.56, 0, 0, 7); c.fill(); }
    if (sel || pu > 0) { c.strokeStyle = u.squad.pulse > u.hitPulse ? `rgba(127,232,255,${0.5 + pu * 0.5})` : u.hitPulse > 0 ? `rgba(255,${Math.round(200 - pu * 140)},${Math.round(200 - pu * 140)},${0.55 + pu * 0.45})` : '#7fd3ff'; c.lineWidth = 2 + pu * 2; c.beginPath(); c.ellipse(x, y, W * 0.66 + pu * 6, W * 0.6 + pu * 5, 0, 0, 7); c.stroke(); }
    const look = u.manual?.aim ?? u.netAim ?? (this.g.time - u.aimedT < 0.7 ? u.aimed : null), a = this.face(u, look ?? (st.moving > 0.3 ? st.ang ?? null : null), 16, u.facing < 0 ? Math.PI - 0.5 : 0.5);
    if (t) { // a gun kicks; a blade or a bow has a picture of its own for the blow
      const walk = st.moving > 0.3, two = TWO_GUNS[u.data.sprite], blow = !two && t.s.c > TROOP.aim + 1, pose = two && u.rocketAnim > 0 ? TROOP.aim + 1 : atk > 0 && blow ? TROOP.aim + 1 : walk ? ((Math.floor((st.walk / 0.22 / (TROOP.stride * SCALE.sprite)) * 6) % 6) + 6) % 6 : TROOP.aim, kick = blow ? -atk * 4 : two && u.rocketAnim > 0 ? 2.2 : atk * 1.6; this.drawTop(t, pose, a, x - Math.cos(a) * kick, y - Math.sin(a) * kick, z / TOP_SHARP, W);
      if (atk > 0.35 && !blow && !u.isWorker) { const [f, s, h] = two ?? TROOP.muzzle, q = (t.s.u / TOP_SHARP) * z, ca = Math.cos(a), sa = Math.sin(a); this.fx2d.attachedMuzzle(x + (ca * (f + 0.4) - sa * -s) * q, y + (sa * (f + 0.4) + ca * -s) * q * TIDE.squash - h * q * LIFT, 15 + (vis.level ?? 0) * 3, a, atk); }
      unitWalkDrawn[walk ? 'walk' : 'other']++;
    } else this.shadowAt(x, y, W * 0.4, W * 0.34, 0.4);
    if (u.beamTo && u.beamTo.alive) { c.save(); c.globalCompositeOperation = 'lighter'; c.strokeStyle = 'rgba(255,60,40,0.5)'; c.lineWidth = 7; c.beginPath(); c.moveTo(x + Math.cos(a) * 20, y - 8 + Math.sin(a) * 20); c.lineTo(u.beamTo.x, u.beamTo.y); c.stroke(); c.strokeStyle = 'rgba(255,230,220,0.95)'; c.lineWidth = 2; c.stroke(); c.restore(); }
    if (u.health.frac < 0.999) this.bar(x, y - W * 1.05, 24, u.health.frac, '#7fd3ff', u.uid);
    if (u.stars) this.label(x, y - W * 1.05 - (u.health.frac < 0.999 ? 9 : 2), '★'.repeat(u.stars), '#ffd84a', 10); return true;
  }
  /** Troop rig: legs band skews alternately with the walk phase (stride), torso bobs and
   *  counter-rotates (arm swing), weapon arm kicks on recoil / swings on melee. */
  private limbs(im: Img, x: number, footY: number, w: number, h: number, flip: boolean, breathe: number, rot: number, walk: number, moving: number, arm: number) {
    const c = this.ctx, iw = im.width, ih = im.height, cut = 0.62;
    const stride = Math.sin(walk) * 0.32 * moving, f = flip ? -1 : 1;
    c.save(); c.translate(x, footY); if (rot) c.rotate(rot); c.scale(f, 1);
    // legs: two half-width slices sheared in opposite directions = alternating steps
    const lh = h * (1 - cut);
    for (let side = 0; side < 2; side++) {
      const sk = (side ? -stride : stride);
      c.save(); c.transform(1, 0, sk, 1, 0, 0);
      c.drawImage(im, side * iw / 2, ih * cut, iw / 2, ih * (1 - cut), -w / 2 + side * w / 2, -lh, w / 2, lh);
      c.restore();
    }
    c.translate(0, -lh); c.scale(1, breathe); c.rotate(-stride * 0.18 + arm);
    c.drawImage(im, 0, 0, iw, ih * (cut + 0.04), -w / 2, -h * cut, w, h * (cut + 0.04));
    c.restore();
  }
  // ---------------------------------------------------------------- enemies
  /** Bloons float (bob + sway, string wiggle via rotation); bugs scuttle (stride-synced
   *  bob + alternating squash that reads as leg motion) and flip to face their heading. */
  /** t293: its sheet without what it has lost. What came off since the last look flies away from it; without legs it lies lower, and leaves a trail. `low` = px it has sunk so far. */
  private hurtArt(e: Enemy, t: TopArt, pose: number, a: number, k: number): { t: TopArt; low: number; man: number } {
    const now = this.g.time, gone = e.gone & 30; let s = this.limbSeen.get(e); if (!s || now - s.at > 0.6) this.limbSeen.set(e, s = { gone, at: now, low: crawling(gone) ? 1 : 0, x: e.x, y: e.y }); if (!gone && !s.gone && !s.low) { s.at = now; s.x = e.x; s.y = e.y; return { t, low: 0, man: 0 }; } const off = gone & ~s.gone, dt = Math.max(0, Math.min(0.1, now - s.at)), K = k * SCALE.sprite, lie = crawlPose(e.data.sprite), u = t.s.u * k; s.at = now; s.gone = gone;
    s.low = Math.max(0, Math.min(1, s.low + (crawling(gone) ? dt * 3.2 : -dt * 3)));
    if (off) { const few = this.quality >= 2 || this.g.enemies.length > 90; for (const bit of LIMB_BIT) if (off & bit) this.limbFx.toss(t, pose, a, bit, e.x, e.y, t.s.u * K, 0, 0, t.s.u * K * 0.7 * LIFT); this.g.fx({ kind: 'splat', x: e.x, y: e.y, r: BUGS[e.data.sprite].wide * 0.2, color: BODY[e.data.id]?.blood ?? '#8a1414', dur: 0.5 }); if (!few) for (let i = 0; i < 6; i++) this.fx2d.drip(e.x, e.y - 4, BODY[e.data.id]?.blood ?? '#8a1414'); this.g.noise('h_limb', e.x, e.y, { k: e.data.boss ? 1 : 0.55, rate: e.data.boss ? 0.75 : 1 }); }
    if (gone & LEGS) { const d = Math.hypot(e.x - s.x, e.y - s.y), low = crawling(gone), step = (low ? 8 : 20) * (this.quality >= 2 ? 1.7 : 1) * Math.max(0.8, BUGS[e.data.sprite].wide / 60); if (d > 90) { s.x = e.x; s.y = e.y; } else if (d > step) { const r = t.s.u * K; this.limbFx.smear((e.x + s.x) / 2 - Math.cos(a) * r * 0.5 + (Math.random() - 0.5) * r * 0.5, (e.y + s.y) / 2 - Math.sin(a) * r * 0.5 + (Math.random() - 0.5) * r * 0.5, Math.atan2(e.y - s.y, e.x - s.x), low ? d * 0.75 : 2.6, low ? r * (0.16 + Math.random() * 0.12) : 2, t.key); s.x = e.x; s.y = e.y; } }
    return { t: without(t, gone), low: -lie.drop * u * s.low, man: lie.man ? s.low : 0 };
  }
  /** Heads that a shot has just burst. */
  private heads() {
    const g = this.g; if (this.headSeq < 0 || this.headSeq > g.deathSeq) { this.headSeq = g.deathSeq; return; } for (const d of g.deaths) {
      if (d.seq <= this.headSeq || !((d.gone ?? 0) & HEAD) || (d.time != null && g.time - d.time > 0.75) || !this.inView(d.x, d.y, 60)) continue; const sp = ENEMIES[d.id].sprite, t = topArt(sp); if (!t) continue; const K = this.foeK(sp, t) * SCALE.sprite, low = crawling(d.gone!) ? 0.4 : 1;
      const size = this.limbFx.burst(t, 0, d.ang, d.x, d.y, t.s.u * K, d.dx, d.dy, t.s.u * K * LIFT * 0.7 * low, this.quality >= 2 || g.enemies.length > 90); if (size) { const x = d.x + Math.cos(d.ang) * t.s.u * K, y = d.y + Math.sin(d.ang) * t.s.u * K * 0.9; g.fx({ kind: 'splat', x, y, r: Math.max(8, size * 0.7), color: BODY[d.id]?.blood ?? '#8a1414', dur: 0.55 }); g.noise('h_head', d.x, d.y, { k: d.boss ? 1 : 0.6, rate: d.boss ? 0.75 : 1 }); }
    } this.headSeq = g.deathSeq;
  }
  private enemy(e: Enemy) {
    if (e.smokeT > 0) { this.ctx.globalAlpha = 0.4; this.enemyBody(e); this.ctx.globalAlpha = 1; return; }
    if (e.surgeT > 0) { const c = this.ctx; c.globalAlpha = 0.5; c.fillStyle = '#ff9a2a'; c.beginPath(); c.ellipse(e.x - Math.cos(e.ang) * 14, e.y - Math.sin(e.ang) * 14 + 6, e.data.radius * 1.4, e.data.radius * 0.6, e.ang, 0, 7); c.fill(); c.globalAlpha = 1; }
    if (e.dig) { this.digging(e); return; } this.enemyBody(e);
  }
  /** t300: a Changa going down, coming up, under the ground, or on its back. */
  private digging(e: Enemy) {
    const c = this.ctx, w = BUGS[e.data.sprite]?.wide ?? 60, z = this.g.diggers.depth(e), s = e.dig!.s, ga = c.globalAlpha; if (buried(e)) { topArt(e.data.sprite); digMound(c, this.g, e, w); return; }
    if (s === 'flung') { const t0 = topArt(fallArt(e.data.sprite)); if (t0) { const t = without(t0, e.gone), q = e.dig!.t, K = this.foeK(e.data.sprite, t), hop = q < 0.45 ? Math.sin((q / 0.45) * Math.PI) * 30 : 0, n = t.s.c - 1, i = q > e.dig!.dur - 0.35 ? 2 : q < 0.12 ? 2 : q < 0.25 ? 4 : n - 1 - (Math.sin(q * 21) > 0 ? 1 : 0); this.drawTop(t, i, e.ang + Math.sin(q * 15) * 0.07, e.x, e.y, K, w, hop, e.hitFlash * 5.6, undefined, false); this.bar(e.x, e.y - w * 0.5 - hop, 30, e.hp / e.maxHp, '#ffb347', e.uid); for (let j = 0; j < 3; j++) { const a = this.g.time * 5 + j * 2.1; this.label(e.x + Math.cos(a) * 15, e.y - w * 0.42 - hop + Math.sin(a) * 4, '✦', '#fff27a', 11); } return; } }
    if (!z) { this.enemyBody(e); if (s === 'miss') for (let j = 0; j < 3; j++) { const a = this.g.time * 5 + j * 2.1; this.label(e.x + Math.cos(a) * 15, e.y - w * 0.42 + Math.sin(a) * 4, '✦', '#fff27a', 11); } return; }
    const k = 1 - 0.16 * z; c.save(); c.globalAlpha = ga * Math.max(0, 1 - z * z); c.translate(e.x, e.y); c.scale(k, k); c.translate(-e.x + Math.sin(this.g.time * 47) * 1.1, -e.y); this.enemyBody(e); c.restore(); digMound(c, this.g, e, w);
  }
  /** t257: the stroke of a claw in the air and the dust of a rush, on the map. */
  private blowFx(e: Enemy, s: Track, a: number, L: number) {
    const p = s.p, c = this.ctx, low = this.quality >= 2, k = s.k; if (p < 0) return;
    const two = k === 'claws' || k === 'arms' || k === 'stab' || k === 'feed', hit = two || k === 'bite' || k === 'gore' || k === 'maul' || k === 'club' || k === 'punch' || k === 'fangs' || k === 'lash';
    if (hit && !low) for (let i = 0; i < (two ? 2 : 1); i++) { const t = (p - i * 0.2) / 0.2; if (t <= 0 || t >= 1) continue; const q = (i ? -1 : 1) * s.side, R = L * (k === 'club' || k === 'lash' ? 2.4 : 1.55), a0 = a - q * 1.1, a1 = a0 + q * 2.2 * Math.min(1, t * 1.6), a2 = a0 + q * 2.2 * Math.max(0, t * 1.6 - 0.6);
      c.save(); c.globalAlpha = (1 - t) * 0.75; c.strokeStyle = k === 'arms' ? '#b8e07a' : k === 'maul' ? '#dff5b0' : k === 'lash' || k === 'fangs' ? '#f0b0a8' : '#fff4e4'; c.lineCap = 'round'; for (let n = 0; n < (k === 'claws' ? 3 : 1); n++) { c.lineWidth = Math.max(1.5, L * (k === 'claws' ? 0.07 : 0.14)) * (1 - t * 0.6); c.beginPath(); c.arc(e.x, e.y, R - n * L * 0.2, a2, a1, q < 0); c.stroke(); } c.restore(); }
    const D = k === 'skitter' ? 1.05 : k === 'charge' ? 1.4 : k === 'pounce' ? 0.36 : 0; if (D && p > 0.06 && p < D && Math.random() < this.fx2dDt * (low ? 8 : 26)) this.fx2d.dust(e.x - Math.cos(a) * L, e.y - Math.sin(a) * L, L * 0.6, -Math.cos(a) * 40, -Math.sin(a) * 40);
    if ((k === 'pounce' && s.p0 < 0.4 && p >= 0.4) || (k === 'charge' && s.p0 < 1.5 && p >= 1.5)) for (let i = 0; i < (low ? 4 : 9); i++) { const q = i * 0.7; this.fx2d.dust(e.x, e.y, L * 0.7, Math.cos(q) * 70, Math.sin(q) * 70); }
  }
  /** Map px to a picture px of an enemy's sheet. */
  /** t258: where a foot of the Leviathan is about to come down: a red patch that fills up until it does. */
  private stepMark(m: { x: number; y: number; r: number; k: number }) {
    const c = this.ctx; c.save(); c.translate(m.x, m.y); c.fillStyle = 'rgba(255,40,20,0.22)'; c.beginPath(); c.arc(0, 0, m.r * 1.25, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,60,25,0.42)'; c.beginPath(); c.arc(0, 0, m.r * 1.25 * m.k, 0, 7); c.fill(); c.lineWidth = 3.5; c.strokeStyle = '#ffb347'; c.beginPath(); c.arc(0, 0, m.r * 1.25, 0, 7); c.stroke(); c.restore();
  }
  private foeK(sprite: string, t: TopArt): number { const p = BUGS[sprite]?.ppu; return p ? p / t.s.u : 1 / TOP_SHARP; }
  private enemyBody(e: Enemy) {
    const c = this.ctx, d = e.data, im0 = body(d.sprite), time = this.g.time + (e.uid % 13) * 0.7;
    const bram = d.id === 'bramble', im1 = bram && e.tossT > 0 ? body('bug_bramble_toss') ?? im0 : im0, im = im1 && e.ally ? tintOf(im1, '#ff3fd2') : im1; // t244
    if (d.bossKit && e.bossPhase >= 2) { const R = d.size * 0.55; c.globalAlpha = 0.35 + 0.2 * Math.sin(time * 8); this.additive(IMG.fx_spark, e.x, e.y, R * 2.2, time, e.bossPhase === 3 ? 0.9 : 0.5); c.globalAlpha = 1; }
    if (d.id === 'boss_worms' && this.king(e, time)) return; // t266
    if (d.roller && this.armadillo(e, time)) return; // t269
    if (d.prowler && this.chupacabra(e, time)) return; // t289
    if (d.drake && this.dragon(e, time)) return; // t272
    if (d.wyrm && this.wyrm(e, time)) return; // t274
    if (d.mirror) { this.mirror(e, time); return; } // t270
    if (d.id === 'worm_swarm' || d.id === 'boss_worms') { this.drawWormSwarm(e, time); return; }
    if (d.vine === 'wall') { this.vineWall(e); return; }
    if (d.nest) { this.nest(e, time); return; } // t251
    if (d.ship) { this.riftShip(e, time); return; }
    const bug = d.family === 'bug';
    if (!im) { c.fillStyle = d.color; c.beginPath(); c.arc(e.x, e.y, d.radius, 0, 7); c.fill(); return; }
    const flip = Math.cos(e.ang) < -0.05;
    let w: number, h: number, footY: number, ey = e.y; const above = TOP[d.sprite] && BUGS[d.sprite] ? topArt(d.sprite) : null;
    if (above !== null) { // seen from above: it turns the way it goes, on its own legs or wings
      const B = BUGS[d.sprite]; w = h = B.wide; footY = e.y; const ws = this.ewalk.get(e.uid) ?? { x: e.x, y: e.y, d: 0 }; ws.d += Math.min(40, Math.hypot(e.x - ws.x, e.y - ws.y)); ws.x = e.x; ws.y = e.y; this.ewalk.set(e.uid, ws); if (this.ewalk.size > 3000) this.ewalk.clear();
      const wp = winged(d.id) ? this.wings.pose(e, this.g.time, this.g.map.mpp ?? 0.125, e.ov.alt != null ? standH(this.g.map, e.x, e.y) : 0) : null; // t267
      const go = wp ? (wp.sweep > 0.5 ? 0.1 : wp.beat / TAU) : B.beat ? time * B.beat : isLevi(e) ? e.walked / LEVI.strideM : B.stride ? -ws.d / (B.stride * SCALE.sprite) - (e.blockedBy ? time * 2 : 0) : 0, hang = B.round || !bug || bram, pose = bram ? (e.tossT > 0 ? 1 : 0) : Math.floor((((go % 1) + 1) % 1) * B.poses), a = B.round ? Math.sin(time * 2.3) * 0.08 : this.face(e, e.ang, d.boss ? 5 : 12) + (e.blockedBy ? Math.sin(time * 14) * 0.1 : 0), up = wp ? wp.alt * WING.pxM : B.fly || hang ? B.fly + (hang ? 5 : 0) + Math.sin(time * 3.1) * (d.boss ? 3 : 4) : 0;
      if (d.id in BUG_FALL) topArt(fallArt(d.sprite)); // t292: likewise
      if (d.id in FALL && above) { const ft = topArt(fallArt(d.sprite)); if (ft) pick(ft, this.foeK(d.sprite, above) * this.sk * this.cam.zoom * this.dpr); } // t282: how it dies, here before it does, and as sharp as it is now
      if (above) { const q = above.s.r, k = this.foeK(d.sprite, above); ey += (q[5] + q[3] / 2) * k - up * LIFT; h = (w + Math.min(w, q[3] * k)) / 2; } // the middle of what you see: bars and domes go round that
      const tk = e.act ? this.atk.step(e, this.g.time, this.fx2dDt) : null, q = tk?.pose, L = w * 0.4, go2 = q ? (q.fwd + q.lean * 0.55 + (q.sx - 1)) * L : 0, X = e.x + Math.cos(a) * go2, Y = e.y + Math.sin(a) * go2; if (tk) this.blowFx(e, tk, a, L); // t257
      if (above && wp) this.drawWing(above, pose, a, e.x - Math.sin(a) * wp.side / (this.g.map.mpp ?? 0.125) / SCALE.sprite, e.y + Math.cos(a) * wp.side / (this.g.map.mpp ?? 0.125) / SCALE.sprite, (e.scaleMul || 1) * this.foeK(d.sprite, above), up, wp, e.hitFlash * 8 * 0.7, e.ally ? '#ff3fd2' : undefined);
      else if (above) {
        const K = (e.scaleMul || 1) * this.foeK(d.sprite, above), H = this.hurtArt(e, above, pose, a, K), l = H.low ? Math.min(1, -H.low / 3) : 0, side = e.gone & LEGS && !l ? 1 : 0, A = (q ? a + q.yaw : a) + (l ? Math.sin(ws.d * 0.2) * 0.13 * l : side ? 0.09 * Math.sin(ws.d * 0.28) + (e.gone & LEG_L ? -0.07 : 0.07) : 0), lx = l ? Math.sin(ws.d * 0.4) * 1.6 : 0; // t293: it drags itself along, or keels to the side it has no legs on
        if (H.man) { c.save(); c.translate(X, Y); c.rotate(A); c.scale(1 + 0.34 * H.man, 1 - 0.04 * H.man); c.rotate(-A); c.translate(-X, -Y); }
        this.drawTop(H.t, pose, A, X + Math.cos(a) * lx, Y + Math.sin(a) * lx, K * (q ? Math.sqrt(q.sx / q.sy) * (1 + q.up * 0.07) : 1), w, up + H.low + (q ? Math.max(0, q.up) * 12 : 0), e.hitFlash * 8 * 0.7, e.ally ? '#ff3fd2' : undefined, false); if (H.man) c.restore();
      } else this.shadowAt(e.x, e.y, w * 0.4, w * 0.3, 0.4);
    } else if (bug) {
      [w, h] = this.fitWH(im, d.size * 1.15);
      footY = e.y + h * 0.42;
      // t108: gait phase from the distance actually walked (lane progress, free-roam hunts and Overrun alike)
      const ws = this.ewalk.get(e.uid) ?? { x: e.x, y: e.y, d: 0 }; ws.d += Math.min(40, Math.hypot(e.x - ws.x, e.y - ws.y)); ws.x = e.x; ws.y = e.y; this.ewalk.set(e.uid, ws);
      if (this.ewalk.size > 3000) this.ewalk.clear();
      const stride = ws.d / Math.max(8, d.size * 0.22);
      const fighting = !!e.blockedBy;
      const legs = d.flying || bram ? im : walkFrame(d.sprite + (e.ally ? ':ally' : ''), im, stride); // t108 GMMG-3: leg walk cycle
      const bob = bram ? h * 0.26 + Math.sin(time * 1.9) * h * 0.045 : Math.abs(Math.sin(stride)) * (d.boss ? 2 : 1.6) + (fighting ? Math.abs(Math.sin(time * 14)) * 2 : 0);
      const sq = bram ? Math.sin(time * 1.9 + 1) * 0.015 : Math.sin(stride * 2) * 0.035, sx = 1 + sq, sy = 1 - sq; // t245: it floats, no steps
      const rot = (bram ? Math.sin(time * 1.1) * 0.06 : Math.sin(stride) * 0.04) + (fighting ? Math.sin(time * 14) * 0.06 : 0);
      if (bram) this.shadowAt(e.x, footY, w * (0.27 - Math.sin(time * 1.9) * 0.02), Math.max(4, h * 0.08), 0.42); else this.shadowAt(e.x, footY - 2, w * 0.45, Math.max(4, h * 0.14), 0.38);
      this.feet(legs, e.x, footY - bob, w, h, flip, sx, sy, rot);
      if (e.hitFlash > 0) { c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.6; this.feet(this.fl(legs), e.x, footY - bob, w, h, flip, sx, sy, rot); c.globalAlpha = 1; }
    } else {
      const moab = d.boss;
      [w, h] = this.fitWH(im, moab ? d.size : d.size * 1.1);
      const bob = Math.sin(time * 3.1) * (moab ? 2 : 3), sway = moab ? Math.sin(time * 1.3) * 0.03 : Math.sin(time * 2.3) * 0.08;
      this.shadowAt(e.x, e.y + h * 0.55 + 10, w * 0.32, w * 0.1, 0.22);
      c.save(); c.translate(e.x, e.y + bob); c.rotate(sway); if (moab && flip) c.scale(-1, 1);
      c.drawImage(im, -w / 2, -h / 2, w, h);
      if (e.hitFlash > 0) { c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.6; c.drawImage(this.fl(im), -w / 2, -h / 2, w, h); }
      c.restore();
      footY = e.y;
    }
    if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.3)'; c.beginPath(); c.ellipse(e.x, ey, w * 0.5, h * 0.45, 0, 0, 7); c.fill(); }
    this.elemFx(e, w, h, time);
    if (d.mender) mendGlow(c, this.g, e, ey, w); // t265
    if (e.shield > 0 && d.id === 'warden') { // t255: a shell of plates that cracks
      const im = shellArt(shellStage(e.shield / Math.max(1, e.maxShield))), R = SHELL_HALF * w * 0.6; c.save(); c.translate(e.x, ey - 2); c.rotate(this.faces.get(e)?.a ?? e.ang); c.drawImage(im, -R, -R, R * 2, R * 2);
      if (e.hitFlash > 0 && !this.g.reduceFlash) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.7; c.drawImage(im, -R, -R, R * 2, R * 2); } c.restore();
    } else if (e.shield > 0) { // energy dome
      const k = e.shield / e.maxShield, R = Math.max(w, h) * 0.62, gr = c.createRadialGradient(e.x, ey - 4, R * 0.5, e.x, ey - 4, R);
      gr.addColorStop(0, 'rgba(120,230,255,0)'); gr.addColorStop(0.85, `rgba(120,230,255,${0.18 + 0.2 * k})`); gr.addColorStop(1, `rgba(200,250,255,${0.5 + 0.3 * k})`);
      c.fillStyle = gr; c.beginPath(); c.arc(e.x, ey - 4, R, 0, 7); c.fill();
      c.globalAlpha = 0.5 + 0.3 * Math.sin(time * 6); this.ringAt(e.x, ey - 4, R, '#bff4ff', 1.5); c.globalAlpha = 1;
    }
    if (e.armor > 0.05 && !bug) this.label(e.x + w * 0.4, ey - h * 0.4, '⛨', '#cfd6de', 11);
    else if (e.armor > 0.05) { c.globalAlpha = 0.85; this.label(e.x + w * 0.42, ey - h * 0.5, '⛨', e.armor < (d.armored ?? 0) ? '#ff9a6a' : '#cfd6de', 12); c.globalAlpha = 1; }
    this.markFx(e, ey - h * 0.15, Math.max(14, h * 0.5));
    if (e.stunT > 0) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; this.label(e.x + Math.cos(a) * 14, ey - h * 0.6 + Math.sin(a) * 4, '✦', '#fff27a', 10); }
    if (d.air && above === null) { this.shadowAt(e.x, e.y + h + 26, w * 0.35, w * 0.1, 0.25); }
    if (e.ally) { // hypnotized: swirl + magenta ring, fights for you
      c.globalAlpha = 0.8; this.ringAt(e.x, e.y + h * 0.3, d.radius + 6, '#ff4dd8', 2); c.globalAlpha = 1;
      this.label(e.x, ey - h * 0.6 - 14, '🌀', '#ff7ae6', 13);
      this.bar(e.x, ey - h * 0.6 - 4, 28, e.hp / e.maxHp, '#ff7ae6', e.uid);
      return;
    }
    if (e.empT > 0) { c.globalAlpha = 0.6; this.ringAt(e.x, ey, d.radius + 8, '#7fe8ff', 2); c.globalAlpha = 1; }
    if (e.maxShield > 0 && e.shield > 0) this.bar(e.x, ey - h * 0.6 - 4 - Math.max(6, 6 / (this.cam.zoom * this.sk)), d.boss ? 70 : 28, e.shield / e.maxShield, '#7fe8ff');
    if (d.boss || (e.maxHp > 1 && e.hp < e.maxHp)) this.bar(e.x, ey - h * 0.6 - 4, d.boss ? 70 : 28, e.hp / e.maxHp, d.boss ? '#ff5a5a' : '#ffb347', e.uid);
    void footY;
  }

  // ---------------------------------------------------------------- t246: the Rift Carrier
  /** The landing ring: it closes as the doors get ready, so you can see how long is left to shoot. */
  private riftRing(f: Flight) {
    const c = this.ctx, left = Math.max(0, 1 - f.t / f.drop), t = this.g.time, R = 46; if (!this.inView(f.x, f.y) || f.t > f.drop + 0.5) return;
    c.save(); c.translate(f.x, f.y); c.scale(1, 0.62); c.globalAlpha = 0.16 + 0.05 * Math.sin(t * 7); c.fillStyle = '#b46bff'; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.globalAlpha = 0.9; c.strokeStyle = '#c79aff'; c.lineWidth = 3; c.setLineDash([12, 9]); c.lineDashOffset = -t * 26; c.beginPath(); c.arc(0, 0, R, 0, 7); c.stroke(); c.setLineDash([]);
    c.strokeStyle = left < 0.3 ? '#ff6b8a' : '#f0dcff'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, R + 8, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2); c.stroke(); c.restore();
  }
  /** t256: the landing spot: a circle on the ground whose rim fills as the flight gets closer, pale red while nobody holds it. */
  private landing(up: Uplink) {
    const c = this.ctx, { x, y } = up.at!, R = up.ov.px(UPLINK.radiusM), t = this.g.time, col = up.held ? '#81ffe1' : '#ff9a8a', q = TIDE.squash;
    c.save(); c.translate(x, y); c.scale(1, q); const gr = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R); gr.addColorStop(0, col + '14'); gr.addColorStop(1, col + '4a'); c.fillStyle = gr; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill();
    c.strokeStyle = col + '66'; c.lineWidth = 7; c.stroke(); c.strokeStyle = col; c.lineWidth = 7; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, R, -Math.PI / 2, -Math.PI / 2 + up.done * TAU); c.stroke();
    c.lineWidth = 3; c.setLineDash([14, 12]); c.lineDashOffset = up.held ? -t * 22 : 0; c.beginPath(); c.arc(0, 0, R - 11, 0, 7); c.stroke(); c.setLineDash([]);
    c.lineWidth = Math.max(4, R * 0.06); c.globalAlpha = 0.75; const h = R * 0.26; c.beginPath(); c.moveTo(-h * 0.8, -h); c.lineTo(-h * 0.8, h); c.moveTo(h * 0.8, -h); c.lineTo(h * 0.8, h); c.moveTo(-h * 0.8, 0); c.lineTo(h * 0.8, 0); c.stroke(); c.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, on = up.held && Math.floor(t * 3) % 4 === i; c.fillStyle = on ? '#ffffff' : col; c.beginPath(); c.arc(Math.cos(a) * R, Math.sin(a) * R, on ? 8 : 6, 0, 7); c.fill(); } c.restore();
  }
  /** Its flight: in from the sea in a wide turn, lower and lower, down into the circle as the clock runs out. */
  private rescueFlight(up: Uplink) {
    const t = topArt('heli_1') ?? topArt('heli_0'); if (!t) return; const k = up.flight, far = (1 - k) ** 1.4, a = 2.2 + far * 3.1, R = up.ov.px(46) * far, x = up.at!.x + Math.cos(a) * R, y = up.at!.y + Math.sin(a) * R * TIDE.squash, z = 1.15, high = HELI.fly * z * (0.12 + 0.88 * Math.min(1, (1 - k) * 4)); // it flies anticlockwise, so its nose is a quarter turn back
    this.heliAt(t, 1, x, y, a - Math.PI / 2 + 0.3 * far, z, high, this.g.time);
  }
  private riftGlow(x: number, y: number, r: number, a: number, col = '180,107,255') {
    const c = this.ctx, g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, `rgba(245,230,255,${a})`); g.addColorStop(0.35, `rgba(${col},${a * 0.7})`); g.addColorStop(1, `rgba(${col},0)`);
    c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.restore();
  }
  /** Height above the ground (m) -> px up the screen. */
  private riftLift(up: number) { return 56 + (up - RIFT.hoverM) * 6; }
  private riftShip(e: Enemy, time: number) {
    const c = this.ctx, g = this.g, f = g.rifts.of(e), p = f && g.rifts.pose(f); if (!f || !p) return;
    const rt = topArt('rift_carrier'); if (rt !== null) { this.riftTop(e, f, rt, p, time); return; }
    const open = g.rifts.doors(f), im = body(open > 0.35 ? 'rift_carrier_open' : 'rift_carrier') ?? body('rift_carrier'); if (!im) return;
    const [w, h] = this.fitWH(im, e.data.size), flip = Math.cos(e.ang) < -0.05, s = flip ? -1 : 1, lift = this.riftLift(p.up), y = e.y - lift + Math.sin(time * 2.3) * 2.5;
    this.shadowAt(e.x, e.y + 6, w * 0.36, w * 0.13, Math.max(0.06, 0.34 - (p.up - RIFT.hoverM) * 0.012));
    if (open > 0) { // light from the bay, and the lancers riding it down
      const gr = c.createLinearGradient(0, y, 0, e.y); gr.addColorStop(0, `rgba(220,180,255,${0.55 * open})`); gr.addColorStop(1, `rgba(180,107,255,${0.1 * open})`); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.moveTo(e.x - 12, y + h * 0.12); c.lineTo(e.x + 12, y + h * 0.12); c.lineTo(e.x + 44, e.y); c.lineTo(e.x - 44, e.y); c.fill(); c.restore();
      const lim = body('bug_lancer'), k = (f.t - (f.drop - 0.45)) / 0.45;
      if (lim && f.aboard && k > 0) f.sites.forEach((q, i) => { const z = Math.max(0, Math.min(1, k * 1.25 - i * 0.08)); if (z <= 0) return; const [lw, lh] = this.fitWH(lim, 85 * (0.35 + 0.65 * z)), Y0 = y + h * 0.42, X = e.x + (q.x - e.x) * z, Y = Y0 + (q.y + 30 - Y0) * z * z; this.riftGlow(X, Y - lh * 0.9, 14, 0.7 * (1 - z * 0.5)); this.feet(lim, X, Y, lw, lh, flip); });
    }
    for (const [ex, ey, r] of [[0.036, 0.38, 19], [-0.3, 0.15, 14], [0.237, 0.1, 13]] as const) this.riftGlow(e.x + ex * w * s, y + ey * h, r * (1 + 0.15 * Math.sin(time * 31 + ex * 9)), 0.75); // engines
    c.save(); c.translate(e.x, y); c.rotate(s * (p.lean * 0.12 + Math.sin(time * 1.4) * 0.015)); if (flip) c.scale(-1, 1); c.drawImage(im, -w / 2, -h / 2, w, h);
    if (e.hitFlash > 0) { c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.22; c.drawImage(this.fl(im), -w / 2, -h / 2, w, h); } c.restore(); // a light flash: a whole battery hits it at once
    const hurt = 1 - e.hp / e.maxHp; if (hurt > 0.35 && Math.random() < hurt * 0.22) this.parts.spawn(PK.Dust, e.x - w * 0.2 * s + (Math.random() - 0.5) * w * 0.2, y, -s * 20, -26, 0.9, 5 + hurt * 5, 0x686070);
    this.elemFx(e, w * 0.6, h * 0.6, time); this.markFx(e, y, Math.max(24, h * 0.45)); if (e.stunT > 0) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; this.label(e.x + Math.cos(a) * 30, y - h * 0.4 + Math.sin(a) * 6, '✦', '#fff27a', 12); }
    this.bar(e.x, y - h * 0.5 - 8, 64, e.hp / e.maxHp, '#c79aff', e.uid);
    if (f.aboard && f.t < f.drop) this.label(e.x, y - h * 0.5 - 20, `${f.aboard} aboard`, '#ecd9ff', 11);
  }
  /** The Rift Carrier from above, over its own shadow; its engines burn at their places, its bay glows once the doors part. */
  private riftTop(e: Enemy, f: Flight, t: TopArt | undefined, p: { up: number; lean: number }, time: number) {
    const c = this.ctx, open = this.g.rifts.doors(f), lift = this.riftLift(p.up), x = e.x, y = e.y - lift + Math.sin(time * 2.3) * 2.5, u = RIFTTOP.ppu, a = e.ang + p.lean * 0.05 + Math.sin(time * 1.4) * 0.012, far = lift / LIFT * FLY, W = 190, h = 90;
    if (t) { c.globalAlpha = TOP_SHADE * Math.max(0.35, 1 - (p.up - RIFT.hoverM) * 0.02); this.putTop(c, t, 0, a, e.x + SUN.x * far, e.y + SUN.y * far * 0.6, u / t.s.u, true); c.globalAlpha = 1; }
    if (open > 0) { // light from the bay, and the lancers riding it down
      const [bx, by] = this.spot(a, RIFTTOP.bay, 0, 0.8, u), X0 = x + bx, Y1 = y + by, gr = c.createLinearGradient(0, Y1, 0, e.y); gr.addColorStop(0, `rgba(220,180,255,${0.55 * open})`); gr.addColorStop(1, `rgba(180,107,255,${0.1 * open})`); c.save(); c.globalCompositeOperation = 'lighter'; c.fillStyle = gr; c.beginPath(); c.moveTo(X0 - 12, Y1); c.lineTo(X0 + 12, Y1); c.lineTo(e.x + 44, e.y); c.lineTo(e.x - 44, e.y); c.fill(); c.restore();
      const lim = topArt('bug_lancer'), k = (f.t - (f.drop - 0.45)) / 0.45;
      if (lim && f.aboard && k > 0) f.sites.forEach((q, i) => { const z = Math.max(0, Math.min(1, k * 1.25 - i * 0.08)); if (z <= 0) return; const X = X0 + (q.x - X0) * z, Y = Y1 + (q.y - Y1) * z * z; this.riftGlow(X, Y - 10, 16, 0.7 * (1 - z * 0.5)); this.drawTop(lim, 0, e.ang, X, Y, this.foeK('bug_lancer', lim) * (0.5 + 0.5 * z), 40, 0, 0, undefined, false); });
    }
    if (t) this.putTop(c, t, open > 0.35 ? 1 : 0, a, x, y, u / t.s.u);
    for (const [ex, ey, ez] of RIFTTOP.engines) { const [gx, gy] = this.spot(a, ex, ey, ez, u); this.riftGlow(x + gx, y + gy, 15 * (1 + 0.15 * Math.sin(time * 31 + ex * 9)), 0.7); }
    if (t && e.hitFlash > 0 && !this.g.reduceFlash) { c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.3; this.putTop(c, t, 0, a, x, y, u / t.s.u); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; }
    const hurt = 1 - e.hp / e.maxHp; if (hurt > 0.35 && Math.random() < hurt * 0.22) this.parts.spawn(PK.Dust, x - Math.cos(a) * W * 0.2 + (Math.random() - 0.5) * W * 0.2, y, -Math.cos(a) * 20, -26, 0.9, 5 + hurt * 5, 0x686070);
    this.elemFx(e, W * 0.6, h * 0.8, time); this.markFx(e, y, 40); if (e.stunT > 0) for (let i = 0; i < 3; i++) { const q = time * 5 + i * 2.1; this.label(x + Math.cos(q) * 30, y - 40 + Math.sin(q) * 6, '✦', '#fff27a', 12); }
    this.bar(x, y - 84, 64, e.hp / e.maxHp, '#c79aff', e.uid); if (f.aboard && f.t < f.drop) this.label(x, y - 96, `${f.aboard} aboard`, '#ecd9ff', 11);
  }
  /** Shot down: it tumbles out of the sky burning, and lies smoking where it hit. */
  private riftWreck(w: Wreck, dt: number) {
    const im0 = body('rift_carrier'); if (!im0) return; const c = this.ctx, gh = standH(this.g.map, w.x, w.y), up = Math.max(0, w.alt - gh), k = Math.min(1, w.t / w.dur), lift = w.down ? 0 : this.riftLift(up) * Math.min(1, up / 3), [W, H] = this.fitWH(im0, 190), flip = Math.cos(w.ang) < -0.05, s = flip ? -1 : 1, y = w.y - lift;
    const age = w.t - w.dur, gone = Math.max(0, Math.min(1, (age - RIFT.wreckS + 1.4) / 1.4)), im = w.down ? tintOf(im0, '#120c14', 0.62) : im0;
    const tw = topArt('rift_carrier'); if (tw) { const q = RIFTTOP.ppu / tw.s.u, a = w.ang + (w.down ? 0.5 : k * 1.1 + Math.sin(w.t * 9) * 0.08), far = lift / LIFT * FLY; c.save(); c.globalAlpha = (1 - gone) * TOP_SHADE; this.putTop(c, tw, 0, a, w.x + SUN.x * far, w.y + SUN.y * far * 0.6, q, true); c.globalAlpha = 1 - gone; this.putTop(c, w.down ? tinted(tw, '#120c14', 0.62) : tw, 0, a, w.x, y, q); c.restore(); }
    if (!w.down && !tw) this.shadowAt(w.x, w.y + 6, W * (0.22 + 0.16 * k), W * (0.08 + 0.06 * k), 0.2 + 0.25 * k);
    if (!tw) { c.save(); c.globalAlpha = 1 - gone; c.translate(w.x, y - (w.down ? H * 0.16 : 0)); c.rotate(s * (w.down ? 0.3 : k * 0.62 + Math.sin(w.t * 9) * 0.05)); if (flip) c.scale(-1, 1); if (w.down) c.scale(1, 0.86); c.drawImage(im, -W / 2, -H / 2, W, H); c.restore(); }
    const burn = w.down ? Math.max(0, 1 - age / 3.2) : 1, rnd = () => Math.random() - 0.5;
    for (const [ex, ey] of [[-0.3, 0], [0.15, 0.15]] as const) this.riftGlow(w.x + ex * W * s, y + ey * H, (20 + 10 * Math.sin(w.t * 27 + ex * 9)) * (0.4 + 0.6 * burn), 0.75 * burn, '255,140,60');
    if (dt > 0 && this.quality < 2) for (let i = 0; i < (w.down ? 1 : 2); i++) { const px = w.x + rnd() * W * 0.55, py = y + rnd() * H * 0.4; if (Math.random() < (w.down ? 0.14 : 0.4)) this.parts.spawn(PK.Dust, px, py, rnd() * 18, -30 - Math.random() * 20, 1.1, 8 + Math.random() * 7, 0x5c5462); if (Math.random() < 0.7 * burn) this.parts.spawn(PK.Ember, px, py, rnd() * 40, -30 - Math.random() * 40, 0.6, 3 + Math.random() * 3, 0xffa046); }
  }

  /** t269: the Boulder Armadillos, the ones that have just been killed too. */
  private armas = new ArmaMinds();
  /** Draw one; false while his pictures are on their way. */
  /** t270: the double of the player it hunts, over a silver ring: whole while that player looks at it, half there while they don't. */
  private mirror(e: Enemy, time: number) {
    const u = this.g.mirrors.double(e), c = this.ctx, on = this.g.mirrors.solid(e); if (!u) return; const y = e.y + 8; c.save(); c.globalAlpha = on ? 0.95 : 0.55; c.fillStyle = 'rgba(28,24,44,0.42)'; c.beginPath(); c.ellipse(e.x, y, 27, 24, 0, 0, 7); c.fill();
    c.strokeStyle = on ? '#eef3ff' : '#a99fd0'; c.lineWidth = on ? 3 : 2; if (!on) { c.setLineDash([7, 8]); c.lineDashOffset = -time * 14; } c.beginPath(); c.ellipse(e.x, y, 27, 24, 0, 0, 7); c.stroke(); c.restore();
    c.globalAlpha = on ? 1 : this.g.reduceFlash ? 0.5 : 0.42 + 0.2 * Math.sin(time * 9); this.unit(u, false); c.globalAlpha = 1; if (e.hp < e.maxHp) this.bar(e.x, y - 40, 30, e.hp / e.maxHp, '#ff8a9a', e.uid);
  }
  private armadillo(e: Enemy, time: number): boolean {
    const key = e.data.sprite, t0 = topArt(key); if (!t0) return false; const c = this.ctx, B = BUGS[key], K = this.foeK(key, t0), m = this.armas.of(e), tk = e.act ? this.atk.step(e, this.g.time, this.fx2dDt) : null, low = this.quality >= 2, w = B.wide;
    m.step(this.g, this.fx2dDt, ARMA_UNIT / ((B.ppu ?? 20) * SCALE.sprite), tk); const s = m.sheet(), rolling = s.next >= 0, a = this.face(e, e.ang, rolling ? 30 : 12), q = tk?.pose, L = w * 0.4, go = q && !e.roll ? (q.fwd + q.lean * 0.55) * L : 0, X = e.x + Math.cos(a) * go, Y = e.y + Math.sin(a) * go, r = e.roll;
    if (tk && !r) this.blowFx(e, tk, a, L); const k = (e.scaleMul || 1) * K, { t, low: sunk } = this.hurtArt(e, t0, s.p, a, k), col = e.ally ? '#ff3fd2' : undefined, fl = e.hitFlash * 8 * 0.7, shake = r?.s === 'wind' && rolling ? Math.sin(time * 47) * 0.9 : 0, ox = X - Math.sin(a) * shake, oy = Y + Math.cos(a) * shake;
    if (rolling && r?.s === 'roll' && !low) for (let i = 2; i > 0; i--) { c.globalAlpha = 0.16 / i; this.putTop(c, t, s.p, a, ox - Math.cos(a) * 15 * i, oy - Math.sin(a) * 15 * i, k); c.globalAlpha = 1; } // so fast that he smears
    this.drawTop(t, s.p, a + (sunk ? Math.sin(time * 5) * 0.08 : 0), ox, oy, k, w, m.q.curl > 0.3 ? 0 : sunk, fl, col, false); if (rolling && !low && !col) { c.globalAlpha = s.f; this.putTop(c, t, s.next, a, ox, oy, k); c.globalAlpha = 1; }
    if (rolling && Math.random() < this.fx2dDt * (low ? 10 : r?.s === 'roll' ? 42 : 20)) { const b = r?.s === 'roll' ? 60 : 45, z = (Math.random() - 0.5) * 24; this.fx2d.dust(e.x - Math.cos(a) * 14 - Math.sin(a) * z, e.y - Math.sin(a) * 14 + Math.cos(a) * z, 17, -Math.cos(a) * b, -Math.sin(a) * b); }
    const h = w * (m.q.curl > 0.5 ? 0.72 : 1), top = e.y - h * 0.62; if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.3)'; c.beginPath(); c.ellipse(e.x, e.y - 6, w * 0.42, h * 0.42, 0, 0, 7); c.fill(); }
    this.elemFx(e, w, h, time); this.markFx(e, e.y - h * 0.15, Math.max(14, h * 0.5)); if (e.stunT > 0 || r?.s === 'daze' && r.crash) for (let i = 0; i < 3; i++) { const z = time * 5 + i * 2.1; this.label(e.x + Math.cos(z) * 16, top + 8 + Math.sin(z) * 5, '✦', '#fff27a', 11); }
    if (m.q.brace > 0.5) { c.globalAlpha = 0.85; this.label(e.x + w * 0.36, top + 6, '⛨', '#ffcf9a', 12); c.globalAlpha = 1; } if (e.empT > 0) { c.globalAlpha = 0.6; this.ringAt(e.x, e.y, e.data.radius + 8, '#7fe8ff', 2); c.globalAlpha = 1; }
    if (e.ally) { c.globalAlpha = 0.8; this.ringAt(e.x, e.y + 6, e.data.radius + 8, '#ff4dd8', 2); c.globalAlpha = 1; this.label(e.x, top - 12, '🌀', '#ff7ae6', 13); } if (e.shield > 0) this.bar(e.x, top - 10, 28, e.shield / e.maxShield, '#7fe8ff'); if (e.ally || (e.maxHp > 1 && e.hp < e.maxHp)) this.bar(e.x, top - 2, 32, e.hp / e.maxHp, e.ally ? '#ff7ae6' : '#ffb347', e.uid); return true;
  }
  /** Over on his back, a last kick, then he sinks away. */
  private armaFall(m: ArmaMind) {
    const key = m.e.data.sprite, t0 = topArt(key); if (!t0) return; const t = without(t0, m.e.gone), c = this.ctx, was = m.dead; m.step(this.g, this.fx2dDt, 0); const s = m.sheet(); if (was < 0.3 && m.dead >= 0.3) for (let i = 0; i < (this.quality >= 2 ? 3 : 8); i++) { const q = i * 0.8; this.fx2d.dust(m.x, m.y, 20, Math.cos(q) * 55, Math.sin(q) * 50); }
    const hop = m.dead < 0.3 ? Math.sin(m.dead / 0.3 * Math.PI) * 9 : 0, twitch = m.dead < 1.6 ? Math.sin(m.dead * 31) * 0.05 * (1.6 - m.dead) : 0; c.save(); c.globalAlpha = m.left; this.drawTop(t, s.p, m.a + twitch, m.x, m.y, this.foeK(key, t) * (0.9 + 0.1 * m.left), BUGS[key].wide, hop, 0, undefined, false); c.restore();
  }
  /** Where a curled-up one is going to roll: a lane on the ground that fills up, amber while he still aims and red once the direction is final. */
  private rollMark(e: Enemy) {
    const q = this.g.rollers.aim(e); if (!q) return; const c = this.ctx, len = q.len * Math.min(1, 0.35 + q.k), w = q.w * 1.5, col = q.locked ? '255,70,40' : '255,184,70'; c.save(); c.translate(e.x, e.y); c.rotate(q.a);
    const gr = c.createLinearGradient(0, 0, len, 0); gr.addColorStop(0, `rgba(${col},0.42)`); gr.addColorStop(0.75, `rgba(${col},0.24)`); gr.addColorStop(1, `rgba(${col},0)`); c.fillStyle = gr; c.fillRect(0, -w, len, w * 2); c.strokeStyle = `rgba(${col},0.75)`; c.lineWidth = 2.5; c.beginPath(); c.moveTo(0, -w); c.lineTo(len * 0.8, -w); c.moveTo(0, w); c.lineTo(len * 0.8, w); c.stroke();
    c.lineWidth = 6; c.lineJoin = 'round'; c.lineCap = 'round'; const run = (this.g.time * (q.locked ? 260 : 90)) % 62; for (let x = 34 + run; x < len * 0.86; x += 62) { c.globalAlpha = Math.min(1, (len - x) / len * 1.4); c.beginPath(); c.moveTo(x - 10, -w * 0.5); c.lineTo(x + 6, 0); c.lineTo(x - 10, w * 0.5); c.stroke(); } c.restore();
  }
  /** t289: the Chupacabras, the ones that have just been killed too. */
  private chupas = new ChupaMinds(); private chupaBones = new ChupaPose();
  /** Draw one; false while his pictures are on their way. */
  private chupacabra(e: Enemy, time: number): boolean {
    const key = e.data.sprite, t0 = topArt(key); if (!t0) return false; const c = this.ctx, B = BUGS[key], K = this.foeK(key, t0), m = this.chupas.of(e), tk = e.act ? this.atk.step(e, this.g.time, this.fx2dDt) : null, w = B.wide, s = e.chu?.s, low = this.quality >= 2;
    m.step(this.g, this.fx2dDt, CHUPA_UNIT / ((B.ppu ?? 20) * SCALE.sprite), tk); const p = m.sheet(), a = this.face(e, e.ang, s === 'leap' || s === 'drain' ? 40 : 12), q = tk?.pose, L = w * 0.4, go = q && !s ? (q.fwd + q.lean * 0.55) * L : 0, shake = s === 'coil' ? Math.sin(time * 53) * 0.7 : s === 'drain' ? Math.sin(time * 18) * 1.1 : 0;
    const x = e.x + Math.cos(a) * go - Math.sin(a) * shake, y = e.y + Math.sin(a) * go + Math.cos(a) * shake - (s === 'drain' ? 7 : 0), up = this.g.chupas.air(e) * 46, col = e.ally ? '#ff3fd2' : undefined, k = (e.scaleMul || 1) * K * (1 + up * 0.0022), { t, low: sunk } = this.hurtArt(e, t0, p, a, k); if (tk && !s) this.blowFx(e, tk, a, L);
    if (s === 'leap' && !low) for (let i = 2; i > 0; i--) { c.globalAlpha = 0.18 / i; this.putTop(c, t, p, a, x - Math.cos(a) * 17 * i, y - Math.sin(a) * 17 * i - up * LIFT, k); c.globalAlpha = 1; } // so fast that he smears
    this.drawTop(t, p, a + (sunk ? Math.sin(time * 5) * 0.08 : 0), x, y, k, w, up + sunk, e.hitFlash * 8 * 0.7, col, false);
    { // his eyes: two embers in the dark, flaring up before he springs
      const wake = s === 'coil' ? 1.1 + 1.3 * Math.min(1, e.chu!.t / e.chu!.dur) : s === 'shy' ? 1.5 : 0.6, n = this.g.dayMix.n * 0.85 + 0.1, u = (B.ppu ?? 20) * (e.scaleMul || 1), flick = this.g.reduceFlash ? 1 : 1 + 0.12 * Math.sin(time * 19), E = this.chupaBones.set(m.q); c.save(); c.globalCompositeOperation = 'lighter';
      for (const z of [-0.18, 0.18]) { const [X, Y, Z] = E.at(6, 0.36, 0.10, z), hx = x + (Math.cos(a) * X - Math.sin(a) * Z) * u, hy = y + (Math.sin(a) * X + Math.cos(a) * Z) * u * 0.94 - Y * u * LIFT - (up + sunk) * LIFT, r = 2.3 + 0.8 * wake, gr = c.createRadialGradient(hx, hy, 0, hx, hy, r); gr.addColorStop(0, `rgba(255,170,80,${Math.min(0.8, 0.6 * wake * n * flick)})`); gr.addColorStop(0.3, `rgba(255,70,20,${Math.min(0.45, 0.3 * wake * n)})`); gr.addColorStop(1, 'rgba(255,40,10,0)'); c.fillStyle = gr; c.fillRect(hx - r, hy - r, r * 2, r * 2); } c.restore();
    }
    if (s === 'drain' && !low && Math.random() < this.fx2dDt * 16) { const z = (Math.random() - 0.5) * 12; this.g.fx({ kind: 'splat', x: e.x + Math.cos(a) * 17 - Math.sin(a) * z, y: e.y + Math.sin(a) * 17 + Math.cos(a) * z, r: 4, color: '#a31521', dur: 0.35 }); }
    const yy = e.y - up * LIFT, top = yy - w * 0.52; if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.3)'; c.beginPath(); c.ellipse(e.x, yy - 6, w * 0.4, w * 0.36, 0, 0, 7); c.fill(); }
    this.elemFx(e, w, w * 0.8, time); this.markFx(e, yy - w * 0.15, w * 0.45); if (e.stunT > 0 || s === 'sprawl') for (let i = 0; i < 3; i++) { const z = time * 5 + i * 2.1; this.label(e.x + Math.cos(z) * 16, top + 8 + Math.sin(z) * 5, '✦', '#fff27a', 11); }
    if (e.empT > 0) { c.globalAlpha = 0.6; this.ringAt(e.x, e.y, e.data.radius + 8, '#7fe8ff', 2); c.globalAlpha = 1; }
    if (e.ally) { c.globalAlpha = 0.8; this.ringAt(e.x, e.y + 6, e.data.radius + 8, '#ff4dd8', 2); c.globalAlpha = 1; this.label(e.x, top - 12, '🌀', '#ff7ae6', 13); } if (e.shield > 0) this.bar(e.x, top - 10, 28, e.shield / e.maxShield, '#7fe8ff'); if (e.ally || s === 'drain' || (e.maxHp > 1 && e.hp < e.maxHp)) this.bar(e.x, top - 2, 32, e.hp / e.maxHp, e.ally ? '#ff7ae6' : s === 'drain' ? '#7dffa0' : '#ffb347', e.uid); return true;
  }
  /** Down on his side, a last kick, then he sinks away. */
  private chupaFall(m: ChupaMind) {
    const key = m.e.data.sprite, t0 = topArt(key); if (!t0) return; const t = without(t0, m.e.gone), c = this.ctx, was = m.dead; m.step(this.g, this.fx2dDt, 0); if (was < 0.25 && m.dead >= 0.25) for (let i = 0; i < (this.quality >= 2 ? 3 : 7); i++) { const q = i * 0.9; this.fx2d.dust(m.x, m.y, 17, Math.cos(q) * 48, Math.sin(q) * 44); }
    const hop = m.dead < 0.2 ? Math.sin((m.dead / 0.2) * Math.PI) * 6 : 0, twitch = m.dead < 1.6 ? Math.sin(m.dead * 29) * 0.05 * (1.6 - m.dead) : 0; c.save(); c.globalAlpha = m.left; this.drawTop(t, m.sheet(), m.a + twitch, m.x, m.y, this.foeK(key, t) * (0.9 + 0.1 * m.left), BUGS[key].wide, hop, 0, undefined, false); c.restore();
  }
  /** Where a crouching one is going to land: a ring that closes in, amber while he still follows you and red once the spot is final; and a red pulse round whoever he has hold of. */
  private chupaMark(e: Enemy) {
    const c = this.ctx, h = e.chu!, q = this.g.chupas.aim(e); if (h.s === 'drain' && h.prey) { const k = (this.g.time * 1.7) % 1, r = this.g.reduceFlash ? 0.5 : k; c.save(); c.globalAlpha = 0.85 * (1 - r); this.ringAt(h.prey.x, h.prey.y - 6, 17 + 26 * r, '#ff3a2a', 4); c.globalAlpha = 0.5; this.ringAt(h.prey.x, h.prey.y - 6, 21, '#ff3a2a', 2.5); c.restore(); return; }
    if (!q) return; const col = q.locked ? '255,64,40' : '255,184,70', r = Math.max(26, q.r), x = q.x, y = q.y - 6; c.save(); const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${col},${0.12 + 0.3 * q.k})`); gr.addColorStop(1, `rgba(${col},0.1)`); c.fillStyle = gr; c.beginPath(); c.ellipse(x, y, r, r * 0.94, 0, 0, 7); c.fill();
    c.strokeStyle = `rgba(${col},0.9)`; c.lineWidth = 3; c.stroke(); if (h.s === 'coil') { const o = r * (1 + 1.3 * (1 - q.k)); c.globalAlpha = 0.7 * q.k; c.lineWidth = 2; c.beginPath(); c.ellipse(x, y, o, o * 0.94, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
    const X = h.x0, Y = h.y0, d = Math.hypot(x - X, y - Y); if (d > r + 20) { c.setLineDash([9, 9]); c.lineDashOffset = -this.g.time * 60; c.lineWidth = 2.5; c.strokeStyle = `rgba(${col},0.6)`; c.beginPath(); c.moveTo(X + ((x - X) / d) * 22, Y + ((y - Y) / d) * 22); c.quadraticCurveTo((X + x) / 2, (Y + y) / 2 - Math.min(40, d * 0.22), x - ((x - X) / d) * r, y - ((y - Y) / d) * r); c.stroke(); } c.restore();
  }
  /** t272: Cinderwyrm seen from above: beating its wings over the lane, gliding as it burns a strip, standing among your towers. False while its pictures are on their way. */
  private dragon(e: Enemy, time: number): boolean {
    const key = e.data.sprite, t = topArt(key); if (!t) return false; const c = this.ctx, B = BUGS[key], d = e.drg, K = this.foeK(key, t) * (e.scaleMul || 1), down = landed(e), low = this.quality >= 2, k = d ? Math.min(1, d.t / d.dur) : 0, gone = d?.s;
    const u = ((time * (gone === 'rise' || gone === 'aim' ? 1.7 : 1.05)) % 1 + 1) % 1, pose = gone === 'roar' || gone === 'breath' ? 8 : down || (gone === 'dive' && k > 0.82) ? 7 : gone === 'rise' && k < 0.2 ? 8 : gone === 'run' || (gone === 'dive' && k > 0.25) ? 6 : Math.floor(u * 6) % 6;
    const a = this.face(e, e.ang, 6), up = e.drgH * 8 + (pose < 6 ? Math.sin(u * TAU) * 7 : 0), shake = gone === 'roar' && k > 0.25 ? Math.sin(time * 60) * 1.6 : 0, x = e.x + shake, near = 1 + up * 0.0016, half = (B.ppu ?? 80) * near;
    if (d?.s === 'aim' || d?.s === 'tell') { c.globalAlpha = 0.25 + 0.5 * k; this.additive(IMG.fx_spark, x + Math.cos(a) * half * 0.7, e.y + Math.sin(a) * half * 0.62 - up * LIFT, 40 + 50 * k, time, 0.9); c.globalAlpha = 1; }
    this.drawTop(t, pose, a, x, e.y, K * near, B.wide, up, e.hitFlash * 8 * 0.7, e.ally ? '#ff3fd2' : undefined, false);
    if ((d?.s === 'run' || d?.s === 'breath') && !this.g.paused) { const q = d.s === 'run' ? d.a : this.g.drakes.fireAt(d), m = half * (d.s === 'run' ? 0.8 : 0.55), ux = Math.cos(q), uy = Math.sin(q); this.fx2d.breath(e.x + Math.cos(a) * m * SCALE.sprite, e.y + (Math.sin(a) * m * 0.94 - up * LIFT - (d.s === 'breath' ? 12 : 0)) * SCALE.sprite, Math.atan2(uy, ux), d.s === 'run' ? 66 : DRAKE.reach * 0.68, up * LIFT * SCALE.sprite + 8, this.fx2dDt, low ? 0.4 : 1); }
    const y = e.y - up * LIFT, w = B.wide, top = y - w * 0.5; if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.25)'; c.beginPath(); c.ellipse(x, y, w * 0.4, w * 0.3, 0, 0, 7); c.fill(); }
    this.elemFx(e, w, w * 0.7, time); this.markFx(e, y - 8, w * 0.3); if (e.stunT > 0) for (let i = 0; i < 3; i++) { const z = time * 5 + i * 2.1; this.label(x + Math.cos(z) * 18, top + 14 + Math.sin(z) * 5, '✦', '#fff27a', 11); }
    if (e.ally) { c.globalAlpha = 0.8; this.ringAt(x, e.y + 6, 60, '#ff4dd8', 2); c.globalAlpha = 1; } if (e.shield > 0) { const q = e.shield / Math.max(1, e.maxShield); c.globalAlpha = 0.35 + 0.15 * Math.sin(time * 6); this.ringAt(x, y, w * 0.52, '#bff4ff', 2.5); c.globalAlpha = 1; this.bar(x, top - 11, 70, q, '#7fe8ff'); }
    this.bar(x, top, 70, e.hp / e.maxHp, e.ally ? '#ff7ae6' : '#ff5a5a', e.uid); if (down) this.label(x, top - (e.shield > 0 ? 24 : 14), '▼', '#ffd23a', 12); return true;
  }
  /** t274: one of its young. */
  private wyrm(e: Enemy, time: number): boolean {
    const key = e.data.sprite, t = topArt(key); if (!t) return false; const c = this.ctx, B = BUGS[key], W = WYRMS[e.data.id], K = this.foeK(key, t) * (e.scaleMul || 1), f = e.puff, u = ((time * W.beat) % 1 + 1) % 1, glide = !f && Math.sin(time * 0.5 + e.uid) > 0.72, w = B.wide;
    const turnTo = f ? e.ang + Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(f.a - e.ang), Math.cos(f.a - e.ang)))) : e.ang, a = this.face(e, turnTo, 7), side = 7 * Math.sin(time * 0.9 + e.uid * 2.1), x = e.x - Math.sin(e.ang) * side, y = e.y + Math.cos(e.ang) * side, up = (e.ov.alt != null ? Math.max(1, e.ov.alt - standH(this.g.map, e.x, e.y)) : W.airM) * 8 + (glide ? 0 : Math.sin(u * TAU) * 4), half = (B.ppu ?? 30) * 0.8;
    this.drawTop(t, glide ? 6 : Math.floor(u * 6) % 6, a, x, y, K, w, up, e.hitFlash * 8 * 0.7, e.ally ? '#ff3fd2' : undefined, false); const Y = y - up * LIFT, top = Y - w * 0.42;
    if (f && !this.g.paused) this.fx2d.breath(x + Math.cos(a) * half, Y + Math.sin(a) * half * 0.94, f.a, W.reach * 0.6, up * LIFT * 0.6, this.fx2dDt, this.quality >= 2 ? 0.25 : 0.55, 0.22 + w / 320);
    if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.28)'; c.beginPath(); c.ellipse(x, Y, w * 0.4, w * 0.3, 0, 0, 7); c.fill(); } this.elemFx(e, w, w * 0.7, time); this.markFx(e, Y, Math.max(14, w * 0.3)); if (e.stunT > 0) for (let i = 0; i < 3; i++) { const z = time * 5 + i * 2.1; this.label(x + Math.cos(z) * 14, top + 8 + Math.sin(z) * 5, '✦', '#fff27a', 11); }
    if (e.ally) { c.globalAlpha = 0.8; this.ringAt(x, e.y + 6, e.data.radius + 8, '#ff4dd8', 2); c.globalAlpha = 1; this.label(x, top - 12, '🌀', '#ff7ae6', 13); } if (e.shield > 0) this.bar(x, top - 9, 30, e.shield / e.maxShield, '#7fe8ff'); if (e.ally || e.hp < e.maxHp) this.bar(x, top - 2, 32, e.hp / e.maxHp, e.ally ? '#ff7ae6' : '#ffb347', e.uid); return true;
  }
  /** Where its fire or its claws are about to come down. */
  private drakeMark(m: { x: number; y: number; r: number; k: number; ang?: number; len?: number }) {
    if (m.len == null) { this.stepMark(m); return; } const c = this.ctx, L = m.len, w = m.r, hot = m.k > 0.75; c.save(); c.translate(m.x, m.y); c.rotate(m.ang ?? 0); c.fillStyle = 'rgba(255,60,20,0.2)'; c.beginPath(); c.roundRect(0, -w, L, w * 2, w * 0.5); c.fill(); c.fillStyle = hot ? 'rgba(255,90,30,0.42)' : 'rgba(255,120,40,0.3)'; c.beginPath(); c.roundRect(0, -w, L * m.k, w * 2, w * 0.5); c.fill();
    c.lineWidth = 3; c.strokeStyle = hot ? '#ff5a30' : '#ffb347'; c.setLineDash([16, 10]); c.lineDashOffset = -this.g.time * 60; c.beginPath(); c.roundRect(0, -w, L, w * 2, w * 0.5); c.stroke(); c.restore();
  }
  /** Ground its fire has set alight: charred, with flames on it. */
  private drakeFires() {
    const c = this.ctx, low = this.quality >= 2; for (const f of this.g.drakes.flames) { if (!this.inView(f.x, f.y, 60)) continue; const gr = c.createRadialGradient(f.x, f.y, 3, f.x, f.y, 34); gr.addColorStop(0, `rgba(20,12,8,${0.62 * f.k})`); gr.addColorStop(1, 'rgba(20,12,8,0)'); c.fillStyle = gr; c.beginPath(); c.arc(f.x, f.y, 34, 0, 7); c.fill(); if (!this.g.paused) this.fx2d.burn(f.x, f.y, 36 * (0.4 + 0.6 * f.k), 18, this.fx2dDt, (low ? 0.4 : 0.8) * f.k); }
  }
  /** t266: the Worm Kings on the map, the ones that have just been killed too. */
  private kings = new Map<Enemy, KingMind & { at?: number }>();
  /** Draw one; false while his pictures are on their way (the plain heap stands in). */
  private king(e: Enemy, time: number): boolean {
    let m = this.kings.get(e); const im = kingSheet(), g = this.g; if (!im) { kingAge(e, g.time, true); return false; } if (!m) this.kings.set(e, (m = new KingMind(e, 1 / KING_PPM)));
    const tk = e.act ? this.atk.step(e, g.time, this.fx2dDt) : null, w = (g.overrun as unknown as Overrun | null)?.powers?.warns.find((q) => q.e === e), hp = Math.max(0, e.hp / Math.max(1, e.maxHp)); m.at = performance.now();
    const p = m.step(g.time, this.fx2dDt, e.ang, w && w.t > 0 ? 1 - (w.t / w.dur) * 0.6 : 0, tk); this.kingEarth(m); if (tk) this.blowFx(e, tk, p.yaw, 42);
    drawKing(this.ctx, im, p, e.x, e.y, { hp, time, seed: (e.uid * 1.73) % 6.28, quality: this.quality, ally: e.ally, flash: this.g.reduceFlash ? 0 : e.hitFlash * 2, heap: Math.min(1, m.age / 0.7) }, TOP_SHADE);
    const R = 62 * p.size, top = e.y - 92 * p.size; if (e.slowAmt > 0) { const c = this.ctx; c.fillStyle = 'rgba(150,220,255,0.28)'; c.beginPath(); c.ellipse(e.x, e.y - 14, R, R * 0.8, 0, 0, 7); c.fill(); }
    this.elemFx(e, R * 2, R * 1.7, time); this.markFx(e, e.y - 24, R * 0.8); if (e.stunT > 0) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; this.label(e.x + Math.cos(a) * 14, top + 14 + Math.sin(a) * 4, '✦', '#fff27a', 10); }
    if (e.ally) { this.ctx.globalAlpha = 0.8; this.ringAt(e.x, e.y + 6, R * 0.8, '#ff4dd8', 2); this.ctx.globalAlpha = 1; } if (e.ally || (e.maxHp > 1 && e.hp < e.maxHp)) this.bar(e.x, top, 70, hp, e.ally ? '#ff7ae6' : '#ff5a5a', e.uid); return true;
  }
  /** The earth he throws about as he comes, goes and moves. */
  private kingEarth(m: KingMind) {
    const ca = Math.cos(m.pose.yaw), sa = Math.sin(m.pose.yaw), K = KING_PPM * SCALE.sprite, low = this.quality >= 2;
    m.tell((k, a, b, r) => { const x = m.e.x + (a * ca - b * sa) * K, y = m.e.y + (a * sa + b * ca) * K; if (!this.inView(x, y, 80)) return; if (k === 'break' && !low) this.fx2d.blow(x, y, r * K * 0.8, 'earth', 0.7); const n = k === 'dust' && r < 2 ? 1 : low ? 4 : 9; for (let i = 0; i < n; i++) { const q = (i / n) * 6.28 + Math.random(); this.fx2d.dust(x, y, r * K * 0.4, Math.cos(q) * 55 * (n > 1 ? 1 : 0.3), Math.sin(q) * 50 * (n > 1 ? 1 : 0.3)); } });
  }
  /** Who of them is dying now. One that went while nobody looked at the map is simply gone. */
  private fallen(g: Game): KingMind[] {
    if (!this.kings.size) return []; const out: KingMind[] = []; for (const [e, m] of this.kings) { if (e.alive) continue; if (m.dead < 0) { if (performance.now() - (m.at ?? 0) > 600 || !g.deaths.some((d) => d.uid === e.uid && !d.layer)) { this.kings.delete(e); continue; } m.die(); } if (m.dead >= KING_DIE) { this.kings.delete(e); continue; } out.push(m); } return out;
  }
  private kingFall(m: KingMind) {
    const im = kingSheet(), g = this.g, p = m.step(g.time, this.fx2dDt, m.pose.yaw, 0, null); this.kingEarth(m); if (im && this.inView(m.e.x, m.e.y, 170)) drawKing(this.ctx, im, p, m.e.x, m.e.y, { hp: 0, time: g.time, seed: 0, quality: this.quality, ally: false, flash: 0, heap: Math.max(0, 1 - m.dead / 0.5) }, TOP_SHADE * (1 - Math.max(0, m.dead - 3.4) / 1.2));
  }
  /** t291 */ private fogMap: FogMap | null = null;
  /** t215: where each 2D worm swarm has been (map px, newest first) and its last hit: when, how hard, which way. */
  private wormMem = new WeakMap<Enemy, { x: number[]; y: number[]; seq: number; t: number; big: boolean; dx: number; dy: number }>();
  /** Bespoke 2D worm heap: slimy crimson worms piled up around the middle that string out along the lane (each follows the path the swarm
   *  really took), burst apart when hit (a bullet throws the near side, a blast or the split throws all of them in a hop) and crawl back in. */
  private drawWormSwarm(e: Enemy, time: number) {
    const c = this.ctx, d = e.data, king = d.id === 'boss_worms', sc = king ? 1.45 + 0.75 * Math.max(0, e.hp / e.maxHp) : e.scaleMul || 1, now = this.g.time; // t243: the Worm King is a far bigger heap that shrinks as it loses pieces
    const R = king ? 17 * sc : d.radius * sc, w = (king ? 54 : d.size) * sc, h = w * 0.8;
    const count = king ? 30 : e.isSplitChild ? 9 : this.quality >= 2 ? 12 : 16;
    let m = this.wormMem.get(e); if (!m) this.wormMem.set(e, (m = { x: [e.x], y: [e.y], seq: 0, t: -9, big: false, dx: 0, dy: 0 }));
    if (Math.hypot(e.x - m.x[0], e.y - m.y[0]) > 90) { m.x.length = m.y.length = 1; m.x[0] = e.x; m.y[0] = e.y; } // moved in one jump: no trail
    if (Math.hypot(e.x - m.x[0], e.y - m.y[0]) > 3) { m.x.unshift(e.x); m.y.unshift(e.y); if (m.x.length > 9) { m.x.pop(); m.y.pop(); } }
    if (e.scatterSeq !== m.seq) {
      const dx = e.x - e.scatterFx, dy = e.y - e.scatterFy, L = Math.hypot(dx, dy), big = e.scatterPower >= 1.5; m.seq = e.scatterSeq;
      if (big || now - m.t > (m.big ? 1.2 : 0.12)) { m.t = now; m.big = big; m.dx = L > 1 ? dx / L : 0; m.dy = L > 1 ? dy / L : 0; } // rapid fire keeps them stirred instead of freezing them at the first frame of every burst
    }
    const since = now - m.t, back = m.big ? 1.5 : 0.75;
    this.shadowAt(e.x, e.y + R * 0.3, R * 1.2, R * 0.7, 0.3);
    c.save(); c.lineCap = c.lineJoin = 'round'; const shade = new Path2D();
    const cols = ['#45090d', '#5a0c12', '#6c161a', '#4f0a10', '#72201f', '#610e15'];
    for (const dark of [true, false]) { if (!dark) { c.globalAlpha = TOP_SHADE; c.strokeStyle = '#000'; c.lineWidth = 6 * sc; c.stroke(shade); c.globalAlpha = 1; } // the heap's shadow first, all of it in one stroke, then the worms
    for (let i = 0; i < count; i++) { // outer worms first, the ones on top of the heap last
      const u = 1 - (i + 0.5) / count, seed = (e.uid * 1.73 + i * 2.39996) % 6.28318, k = (i * 37 % 100) / 100, turn = i % 2 ? 1 : -1;
      const orbit = seed + time * (0.7 + k * 0.8) * turn + Math.sin(time * 1.7 + seed * 3) * 0.35, ring = R * (0.05 + 0.78 * Math.sqrt(u)) * (1 + 0.08 * Math.sin(time * 3 + seed));
      // the heap strings out: this worm sits a little way back on the path just crawled
      let lag = Math.max(0, k * 1.25 - 0.2) * R * 1.1, px = e.x, py = e.y;
      for (let j = 0; j < m.x.length && lag > 0; j++) { const sx = m.x[j] - px, sy = m.y[j] - py, l = Math.hypot(sx, sy); if (l > lag) { px += sx / l * lag; py += sy / l * lag; lag = 0; } else { px = m.x[j]; py = m.y[j]; lag -= l; } }
      let ox = Math.cos(orbit) * ring, oy = Math.sin(orbit) * ring * 0.66, up = (1 - u) * R * 0.55, fly = 0;
      const span = back * (0.75 + k * 0.5);
      if (since < span) { // out fast, then a slow crawl home; a blast also lifts them
        const s = since / span, near = m.big ? 1 : Math.max(0, -(Math.cos(orbit) * m.dx + Math.sin(orbit) * m.dy) + 0.25) / 1.25, out = s < 0.22 ? Math.sin(s / 0.22 * Math.PI / 2) : (1 + Math.cos((s - 0.22) / 0.78 * Math.PI)) / 2; fly = out * near;
        const far = R * (m.big ? 0.9 + k * 1.5 : 0.75 + k * 0.5) * fly, a = orbit + (k - 0.5) * 0.8, pu = m.big ? 0.35 : 0.75;
        ox += (Math.cos(a) + m.dx * pu) * far; oy += (Math.sin(a) + m.dy * pu) * far * 0.8; if (s < 0.4) up += Math.sin(s / 0.4 * Math.PI) * R * (m.big ? 1.5 : 0.5) * near;
      }
      const wx = px + ox, wy = py + oy - up, len = (23 + k * 9) * sc, wave = time * (7 + k * 3) + seed;
      // heads point round the heap while it churns, along the lane at its rim, and home again after a hit
      const home = Math.atan2(-oy, -ox), rim = orbit + turn * 1.45, dir = fly > 0.15 && since > back * 0.35 ? home : rim + Math.sin(time * 1.3 + seed) * 0.6;
      // six points head to tail: most lie curled round the heap, with a wave running back along it
      const p = this.wormP, curl = (i % 5 === 4 ? turn : -turn) * (1.7 + (i * 53 % 100) / 100 * 1.6), wag = fly > 0.1 ? 0.75 : 0.45; let x = 0, y = 0, mx = 0, my = 0;
      for (let j = 0; j < 6; j++) { p[j * 2] = x; p[j * 2 + 1] = y; mx += x / 6; my += y / 6; const q = dir + Math.PI + curl * (j / 5 - 0.5) + wag * Math.sin(wave - j * 1.3); x += Math.cos(q) * len / 5; y += Math.sin(q) * len / 5 * 0.8; }
      for (let j = 0; j < 6; j++) { p[j * 2] += wx - mx; p[j * 2 + 1] += wy - my; }
      if (dark) { const H = (up + R * 0.45) / LIFT * 0.5, X = SUN.x * H, Y = up + SUN.y * H; shade.moveTo(p[0] + X, p[1] + Y); for (let j = 1; j < 6; j++) shade.lineTo(p[j * 2] + X, p[j * 2 + 1] + Y); continue; }
      if (!e.ally) { const T = (3.7 + k * 1.2) * sc, q = this.wormQ; for (let j = 0; j < 12; j++) q[j] = p[11 - (j ^ 1)]; grub(c, q, 6, T, e.hitFlash > 0 && (m.big || fly > 0.3) ? '#d8343c' : cols[(i * 5 + e.uid) % cols.length], this.quality >= 2); continue; } // t266: the hide of the great ones
      const lw = (3.3 + k * 1.1) * sc, base = e.ally ? '#c934c4' : e.hitFlash > 0 && (m.big || fly > 0.3) ? '#e23b44' : cols[(i * 5 + e.uid) % cols.length];
      this.wormStroke(0, 5, '#22030a', lw * 0.72 + 2 * sc); this.wormStroke(0.7, 3.7, '#22030a', lw + 2 * sc); // thin head and tail, thick middle
      this.wormStroke(0, 5, base, lw * 0.72); this.wormStroke(0.7, 3.7, base, lw);
      c.translate(-0.2 * lw, -0.24 * lw); this.wormStroke(0.9, 3, 'rgba(255,190,190,0.55)', Math.max(0.9, lw * 0.2)); c.translate(0.2 * lw, 0.24 * lw); // wet shine
    } }
    c.restore();
    if (e.slowAmt > 0) { c.fillStyle = 'rgba(150,220,255,0.28)'; c.beginPath(); c.ellipse(e.x, e.y, w * 0.48, h * 0.42, 0, 0, 7); c.fill(); }
    this.elemFx(e, w, h, time);
    this.markFx(e, e.y - h * 0.15, Math.max(14, h * 0.5));
    if (e.stunT > 0) for (let i = 0; i < 3; i++) { const a = time * 5 + i * 2.1; this.label(e.x + Math.cos(a) * 14, e.y - h * 0.6 + Math.sin(a) * 4, '✦', '#fff27a', 10); }
    if (e.ally) { c.globalAlpha = 0.8; this.ringAt(e.x, e.y + h * 0.25, R + 6, '#ff4dd8', 2); c.globalAlpha = 1; this.bar(e.x, e.y - h * 0.6 - 4, 28, e.hp / e.maxHp, '#ff7ae6', e.uid); return; }
    if (e.maxHp > 1 && e.hp < e.maxHp) this.bar(e.x, e.y - h * 0.6 - 4, king ? 70 : e.isSplitChild ? 22 : 30, e.hp / e.maxHp, '#ff5a5a', e.uid);
  }

  private wormP = new Float32Array(12); private wormQ = new Float32Array(12);
  /** Stroke the current worm (wormP) from point a to point b (fractions allowed) as one smooth curve. */
  private wormStroke(a: number, b: number, col: string, lw: number) {
    const c = this.ctx, p = this.wormP, X = (t: number, o: number) => { const i = Math.min(4, Math.floor(t)), f = t - i; return p[i * 2 + o] * (1 - f) + p[i * 2 + 2 + o] * f; };
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(X(a, 0), X(a, 1)); let q = Math.floor(a) + 1;
    for (; q < b; q++) { const e = Math.min(b, q + 1), l = e >= b; c.quadraticCurveTo(p[q * 2], p[q * 2 + 1], l ? X(e, 0) : (p[q * 2] + p[q * 2 + 2]) / 2, l ? X(e, 1) : (p[q * 2 + 1] + p[q * 2 + 3]) / 2); }
    c.stroke();
  }

  /** t251: a hive nest: it swells out of the ground, breathes, and its throat flares when a brood is about to crawl out. */
  private nest(e: Enemy, time: number) {
    const c = this.ctx, im = IMG.hive_nest; if (!im) return; const m = this.g.map.mpp ?? 0.05, [w, h] = this.fitWH(im, 6.2 / m), k = e.hp / e.maxHp, beat = 0.5 + 0.5 * Math.sin(time * (2.2 + 3 * (1 - k)));
    const nt = topArt('hive_nest'); if (nt) { const z = 1.127 / m / nt.s.u * (1 + 0.012 * beat) * (0.92 + 0.08 * k), far = 0.9 / m; c.globalAlpha = TOP_SHADE; this.putTop(c, nt, 0, 0, e.x + SUN.x * far, e.y + SUN.y * far, z, true); c.globalAlpha = 1; /* (a low mound hides its own shadow: throw it a little further) */ this.drawTop(nt, 0, 0, e.x, e.y, z, 0, 0, e.hitFlash * 5, undefined, false); this.riftGlow(e.x, e.y - 0.62 * LIFT * 1.127 / m, w * (0.2 + 0.06 * beat), 0.3 + 0.3 * beat, '255,150,50'); this.bar(e.x, e.y - w * 0.56, 44, k, '#ff9a2e', e.uid); return; }
    this.shadowAt(e.x, e.y + h * 0.06, w * 0.52, h * 0.36, 0.45);
    c.save(); c.translate(e.x, e.y + h * 0.42); c.scale(1 + 0.015 * beat, 0.9 + 0.1 * k + 0.02 * beat); c.drawImage(im, -w / 2, -h, w, h); if (e.hitFlash > 0) { c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.6; c.drawImage(this.fl(im), -w / 2, -h, w, h); } c.restore(); c.globalAlpha = 1;
    this.riftGlow(e.x, e.y - h * 0.2, w * (0.24 + 0.06 * beat), 0.35 + 0.3 * beat, '255,150,50');
    this.bar(e.x, e.y - h * 0.68, 44, k, '#ff9a2e', e.uid);
  }
  /** t244: a vine barrier: the painted wall growing out of the ground, holed once it is half gone, its green net flashing when hit. */
  private vineWall(e: Enemy) {
    const c = this.ctx, k = e.hp / e.maxHp, im = IMG[k < 0.5 ? 'vine_wall_hurt' : 'vine_wall'] ?? IMG.vine_wall; if (!im) return;
    const grow = Math.min(1, this.g.vines.age(e) / 0.5), [w, h] = this.fitWH(im, e.hunt ? 2.4 / (this.g.map.mpp ?? 0.05) : e.data.size), flip = Math.sin(e.ang) * Math.cos(e.ang) > 0;
    const wt = topArt('vine_wall'); if (wt) { const u = w / 5.3; this.drawTop(wt, k < 0.5 ? 1 : 0, e.ang, e.x, e.y, u / wt.s.u * (0.35 + 0.65 * grow), 0, 0, e.hitFlash * 5, undefined, false); if (k < 1) this.bar(e.x, e.y - 30, 28, k, '#a8d86a', e.uid); return; }
    this.shadowAt(e.x, e.y + h * 0.3, w * 0.5, h * 0.2, 0.35);
    c.save(); c.translate(e.x, e.y + h * 0.4); if (flip) c.scale(-1, 1); c.beginPath(); c.rect(-w, -h * 2, w * 2, h * 2); c.clip(); c.translate(0, h * (1 - grow)); c.drawImage(im, -w / 2, -h, w, h);
    const s = IMG.vine_shield; if (s && e.hitFlash > 0) { c.globalAlpha = Math.min(1, e.hitFlash * 8) * 0.85; c.drawImage(s, -w * 0.55, -h * 1.05, w * 1.1, h * 1.15); }
    c.restore(); c.globalAlpha = 1; if (k < 1) this.bar(e.x, e.y - h * 0.75, 28, k, '#a8d86a', e.uid);
  }
  /** t244: Bramblehead's paths: a woven strip with arrows running along it; it grows, and withers at the end. */
  private vineRoads(g: Game) {
    const c = this.ctx;
    for (const r of g.vines.shown()) {
      const L0 = Math.hypot(r.bx - r.ax, r.by - r.ay), ang = Math.atan2(r.by - r.ay, r.bx - r.ax), L = L0 * Math.min(1, r.age / 0.8), w = Math.min(r.w, 46); if (L < 4 || !this.inView((r.ax + r.bx) / 2, (r.ay + r.by) / 2, L0)) continue;
      c.save(); c.globalAlpha = Math.min(1, r.t); c.translate(r.ax, r.ay); c.rotate(ang); c.lineCap = 'round'; c.fillStyle = 'rgba(38,46,18,0.55)'; c.fillRect(0, -w * 0.45, L, w * 0.9);
      for (let i = 0; i < 6; i++) { c.beginPath(); for (let x = 0; x <= L; x += 9) { const y = Math.sin(x * 0.055 + i * 1.7) * w * 0.4 + Math.sin(x * 0.13 + i) * 2; if (!x) c.moveTo(x, y); else c.lineTo(x, y); } c.strokeStyle = '#2c3414'; c.lineWidth = 6.5; c.stroke(); c.strokeStyle = i % 2 ? '#7d8a3e' : '#63722f'; c.lineWidth = 4; c.stroke(); }
      for (let x = (g.time * 26) % 74; x < L - 14; x += 74) { const s = w * 0.62; c.save(); c.translate(x, 0); c.globalAlpha *= 0.9; c.strokeStyle = '#d8ee8a'; c.lineWidth = 5; c.beginPath(); c.moveTo(-s * 0.3, -s * 0.5); c.lineTo(s * 0.3, 0); c.lineTo(-s * 0.3, s * 0.5); c.stroke(); c.restore(); }
      c.restore();
    }
  }
  /** t103 element statuses: tint/overlay per status + a small icon row above the HP bar. */
  private elemFx(e: Enemy, w: number, h: number, time: number) {
    const s = e.el, c = this.ctx;
    if (!(s.wet > 0 || s.burn > 0 || s.chill > 0 || s.shock > 0 || s.frozenT > 0 || s.steamT > 0)) return;
    const rx = w * 0.5, ry = h * 0.45;
    if (s.frozenT > 0) { // ice block
      c.save(); c.globalAlpha = 0.55; c.fillStyle = '#bfefff'; c.strokeStyle = '#ffffff'; c.lineWidth = 2;
      const bw = w * 0.95, bh = h * 0.95; c.beginPath(); c.roundRect(e.x - bw / 2, e.y - bh / 2, bw, bh, 6); c.fill(); c.globalAlpha = 0.9; c.stroke();
      c.globalAlpha = 0.8; c.beginPath(); c.moveTo(e.x - bw * 0.3, e.y - bh * 0.35); c.lineTo(e.x - bw * 0.1, e.y - bh * 0.15); c.moveTo(e.x + bw * 0.15, e.y - bh * 0.4); c.lineTo(e.x + bw * 0.3, e.y - bh * 0.25); c.stroke(); c.restore();
    } else if (s.chill > 0) { c.fillStyle = 'rgba(200,240,255,0.28)'; c.beginPath(); c.ellipse(e.x, e.y, rx, ry, 0, 0, 7); c.fill(); }
    if (s.wet > 0) { // dripping water sheen
      c.fillStyle = 'rgba(70,150,255,0.26)'; c.beginPath(); c.ellipse(e.x, e.y, rx, ry, 0, 0, 7); c.fill();
      c.fillStyle = '#7cc4ff'; for (let i = 0; i < 2; i++) { const t = (time * 1.6 + i * 0.5) % 1; c.globalAlpha = 1 - t; c.beginPath(); c.arc(e.x + (i ? rx * 0.4 : -rx * 0.35), e.y + ry * 0.4 + t * 12, 2.2, 0, 7); c.fill(); } c.globalAlpha = 1;
    }
    if (s.burn > 0) { // flicker + rising embers + animated flame tongues and smoke (reel (a) Effects)
      if (this.fx2dDt > 0) this.fx2d.burn(e.x, e.y, w, h, this.fx2dDt, this.fx2d.cap <= 260 ? 0.5 : 1);
      c.globalAlpha = 0.5 + 0.2 * Math.sin(time * 19); this.additive(IMG.fx_boom_fire, e.x, e.y - h * 0.15, Math.max(18, w * 0.7), time * 2, 0.5); c.globalAlpha = 1;
      c.fillStyle = '#ffb347'; for (let i = 0; i < 3; i++) { const t = (time * 1.3 + i * 0.33) % 1; c.globalAlpha = 1 - t; c.beginPath(); c.arc(e.x + Math.sin(i * 2.4 + time * 3) * rx * 0.5, e.y - t * h * 0.7, 1.8, 0, 7); c.fill(); } c.globalAlpha = 1;
    }
    if (s.shock > 0) { // crackling sparks
      c.strokeStyle = '#fff27a'; c.lineWidth = 1.5; c.globalAlpha = 0.85; c.beginPath();
      for (let i = 0; i < 2; i++) { const a = time * 9 + i * 3.1 + e.uid; const x0 = e.x + Math.cos(a) * rx * 0.8, y0 = e.y + Math.sin(a) * ry * 0.8; c.moveTo(x0, y0); c.lineTo(x0 + 5, y0 - 4); c.lineTo(x0 + 2, y0 - 7); c.lineTo(x0 + 7, y0 - 11); }
      c.stroke(); c.globalAlpha = 1;
    }
    if (s.steamT > 0) { c.fillStyle = 'rgba(245,245,245,0.35)'; for (let i = 0; i < 3; i++) { const t = (time * 0.9 + i * 0.33) % 1; c.beginPath(); c.arc(e.x + (i - 1) * rx * 0.45, e.y - h * 0.3 - t * 16, 4 + t * 5, 0, 7); c.fill(); } }
    // icon row
    const icons: string[] = [];
    if (s.frozenT > 0) icons.push('🧊'); else if (s.chill > 0) icons.push('❄');
    if (s.wet > 0) icons.push('💧'); if (s.burn > 0) icons.push('🔥'); if (s.shock > 0) icons.push('⚡'); if (s.steamT > 0) icons.push('♨');
    const y = e.y - h * 0.6 - 17, x0 = e.x - (icons.length - 1) * 7;
    icons.forEach((ic, i) => this.label(x0 + i * 14, y, ic, '#fff', 12));
  }

  // ---------------------------------------------------------------- projectiles & fx
  /** t217: the Weaver's silk: webs in flight, the strands to its catch and the net over them. */
  private webs(g: Game) {
    if (!g.webs.shots.length && !g.webs.ties.length) return;
    const c = this.ctx, tm = g.time, hand = (e: Enemy): [number, number] => [e.x + Math.cos(e.ang) * e.data.size * 0.18, e.y - e.data.size * 0.12], line = (x0: number, y0: number, x1: number, y1: number, k: number, w: number) => {
      const L = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / L, ny = (x1 - x0) / L, b = Math.sin(tm * 5 + k * 2) * Math.min(9, L * 0.05) + (k - 1) * 3; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo((x0 + x1) / 2 + nx * b, (y0 + y1) / 2 + ny * b + L * 0.05, x1, y1); c.stroke();
    };
    c.save(); c.lineCap = 'round'; c.shadowColor = 'rgba(0,0,0,0.55)'; c.shadowBlur = this.quality >= 2 ? 0 : 3; c.strokeStyle = 'rgba(244,247,255,0.92)';
    for (const t of g.webs.ties) {
      const [x, y] = hand(t.src), u = t.tgt, tower = 'cell' in u, r = tower ? 34 : 17, cy = u.y - (tower ? 14 : 6); for (let k = 0; k < 3; k++) line(x, y, u.x, cy, k, k === 1 ? 2.2 : 1.1);
      c.lineWidth = 1.1; c.beginPath(); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.2; c.moveTo(u.x, cy); c.lineTo(u.x + Math.cos(a) * r, cy + Math.sin(a) * r * 0.85); }
      for (const q of [0.4, 0.7, 1]) for (let i = 0; i <= 8; i++) { const a = i * 0.785 + 0.2, X = u.x + Math.cos(a) * r * q, Y = cy + Math.sin(a) * r * q * 0.85; if (!i) c.moveTo(X, Y); else c.quadraticCurveTo(u.x + Math.cos(a - 0.39) * r * q * 0.82, cy + Math.sin(a - 0.39) * r * q * 0.7, X, Y); } c.stroke();
    }
    for (const s of g.webs.shots) { const [x, y] = hand(s.src); line(x, y, s.x, s.y - 8, 1, 1.8); c.lineWidth = 1.6; c.beginPath(); for (let i = 0; i < 6; i++) { const a = i * 1.047 + tm * 9; c.moveTo(s.x, s.y - 8); c.lineTo(s.x + Math.cos(a) * 11, s.y - 8 + Math.sin(a) * 11); } c.stroke(); }
    c.restore();
  }
  /** t202: the Beekeeper's cloud: a dozen soft amber-grey puffs rolling outward, thinning as it ages. */
  private smokeCloud(s: { x: number; y: number; r: number; t: number; dur: number; mine?: boolean }) {
    const c = this.ctx, grow = Math.min(1, 0.35 + s.t * 1.1), k = Math.min(1, s.t / 0.4) * Math.min(1, (s.dur - s.t) / 1.2), n = this.quality >= 2 ? 9 : 18;
    c.save();
    for (let i = 0; i < n; i++) {
      const a = i * 2.4 + s.x * 0.13 + s.t * (i % 2 ? 0.16 : -0.12), d = s.r * 0.72 * Math.sqrt((i + 0.4) / n) * grow, r = s.r * (0.3 + 0.12 * ((i * 0.37) % 1)) * grow, x = s.x + Math.cos(a) * d, y = s.y + Math.sin(a) * d * 0.72 - s.t * 5, g = c.createRadialGradient(x, y, 0, x, y, r), col = s.mine ? (i % 2 ? '224,150,212' : '190,130,196') : i % 3 === 0 ? '214,176,112' : i % 3 === 1 ? '176,164,146' : '150,140,128';
      g.addColorStop(0, `rgba(${col},${(s.mine ? 0.5 : 0.3) * k})`); g.addColorStop(0.55, `rgba(${col},${(s.mine ? 0.32 : 0.2) * k})`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
    }
    c.fillStyle = `rgba(255,214,140,${0.75 * k})`; for (let i = 0; i < n; i++) { const p = (s.t * 0.35 + i * 0.173) % 1, a = i * 1.9 + s.y; c.fillRect(s.x + Math.cos(a) * s.r * 0.75 * p, s.y + Math.sin(a) * s.r * 0.55 * p - p * 16, 2, 2); } // embers
    c.restore();
  }
  /** t45: bubbling corrosive acid puddle (fades in, shrinks out). */
  private acidPool(pl: { x: number; y: number; r: number; t: number; dur: number; look?: 'fire' | 'honey' }) {
    const [c0, c1, c2, c3] = pl.look === 'fire' ? ['#fff0a0', '#ff8a2a', 'rgba(180,40,10,0)', '#ffe27a'] : pl.look === 'honey' ? ['#ffe89a', '#e0a020', 'rgba(150,90,10,0)', '#fff0b8'] : ['#c8ff5a', '#6ccf2a', 'rgba(60,140,20,0)', '#e6ffb0'];
    const c = this.ctx, k = Math.min(1, pl.t / 0.15) * Math.min(1, (pl.dur - pl.t) / 0.6), r = pl.r * (0.85 + 0.15 * Math.min(1, pl.t / 0.3));
    c.save(); c.globalAlpha = 0.55 * k; const gr = c.createRadialGradient(pl.x, pl.y, 0, pl.x, pl.y, r);
    gr.addColorStop(0, c0); gr.addColorStop(0.6, c1); gr.addColorStop(1, c2);
    c.fillStyle = gr; c.beginPath(); c.ellipse(pl.x, pl.y, r, r * 0.62, 0, 0, 7); c.fill();
    c.globalAlpha = 0.8 * k; c.fillStyle = c3; const tm = performance.now() / 1000;
    for (let i = 0; i < 4; i++) { const a = i * 2.4 + pl.x, ph = (tm * 1.3 + i * 0.37) % 1, d = r * 0.55 * ((i * 0.37 + 0.2) % 1);
      c.beginPath(); c.arc(pl.x + Math.cos(a) * d, pl.y + Math.sin(a) * d * 0.62, 1.5 + ph * 3, 0, 7); c.globalAlpha = 0.8 * k * (1 - ph); c.fill(); }
    c.restore();
  }
  /** Warm continuous lighthouse shaft (2D). Heat 0..1 brightens / thickens toward the burn cap. */
  private lighthouseBeam(x: number, y: number, x2: number, y2: number, w: number, heat: number) {
    const c = this.ctx;
    c.save(); c.globalCompositeOperation = 'lighter';
    c.strokeStyle = `rgba(255,${Math.round(210 - heat * 40)},${Math.round(140 - heat * 60)},${0.22 + heat * 0.2})`;
    c.lineWidth = w * 2.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = `rgba(255,245,210,${0.55 + heat * 0.35})`; c.lineWidth = w;
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.95)'; c.lineWidth = Math.max(1.5, w * 0.28);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x2, y2); c.stroke();
    c.restore();
    this.additive(IMG.fx_spark, x2, y2, 18 + heat * 22, heat * 4, 0.55 + heat * 0.35);
  }
  /** What flies throws a shadow on the ground, down the sun's way: the same shape for darts, blades, arrows and shells, a small round one for lobbed and soft things. Light throws none. */
  private shotShadow(p: Projectile, k: string, s: number, ang: number) {
    if (this.quality >= 2 || k === 'missile' || k === 'rocket' || k === 'laser' || k === 'rail' || k === 'tesla' || k === 'magic' || k === 'star' || k === 'acid_spray') return;
    const c = this.ctx, h = Math.max(16, p.height), x = p.x + SUN.x * h * 0.7, y = p.y + SUN.y * h * 0.7 * (p.height > 16 ? 0.6 : 1), a = 0.42 / (1 + h / 260); c.save(); c.globalAlpha *= a;
    const pic = k === 'dart' ? ['fx_dart', 24, ang] : k === 'shuriken' ? ['fx_shuriken', 15, p.spin] : k === 'ice' ? ['fx_ice', 18, ang] : k === 'melon' ? ['fx_melon', 20 / s, p.spin * 0.3] : k === 'bullet' ? ['fx_bullet', 9, ang] : null, B = pic && this.black(pic[0] as string);
    if (B) this.img(B, x, y, (pic![1] as number) * s, false, pic![2] as number);
    else if (k === 'arrow') { c.strokeStyle = '#040c12'; c.lineWidth = 2.2; c.beginPath(); c.moveTo(x + Math.cos(ang) * 5, y + Math.sin(ang) * 5); c.lineTo(x - Math.cos(ang) * 18, y - Math.sin(ang) * 18); c.stroke(); }
    else if (k === 'boomerang') { c.strokeStyle = '#040c12'; c.lineWidth = 4 * s; c.translate(x, y); c.rotate(p.spin * 1.6); c.beginPath(); c.arc(0, 0, 9 * s, 0.2, Math.PI - 0.2); c.stroke(); }
    else { c.fillStyle = '#040c12'; const r = (k === 'bee' ? 5 : k === 'acid_can' ? 9 : k === 'gpea' || k === 'pea' || k === 'seed' ? 5 : 5.5) * s; c.beginPath(); c.ellipse(x, y, r, r * 0.82, ang, 0, 7); c.fill(); } c.restore();
  }
  private projectile(p: Projectile, dt: number) {
    const c = this.ctx, k = p.o.kind, s = p.o.scale ?? 1, y = p.y - p.height;
    const ang = Math.atan2(p.vy, p.vx);
    // glowing trails on high-tier / magical shots
    if (dt && this.quality < 2 && k !== 'bee') { // t216: bees leave none
      const trail: Record<string, number> = { magic: 0xc77dff, star: 0xffe066, flak: 0xffa040, glue: 0xa6ff4d, acid_vial: 0xa6ff4d, acid_spray: 0xa6ff4d, acid_can: 0x9cff3a, seed: 0xb6f78f, gpea: 0xff5a5a, melon: 0xff8a3a };
      const col = trail[k] ?? (s > 1.3 ? 0xfff0b0 : 0);
      if (col && Math.random() < (this.quality ? 0.5 : 1)) this.parts.spawn(k === 'melon' ? PK.Ember : PK.Glow, p.x + (Math.random() - 0.5) * 4, y + (Math.random() - 0.5) * 4, -p.vx * 0.05 + (Math.random() - 0.5) * 20, -p.vy * 0.05 + (Math.random() - 0.5) * 20, 0.35, (k === 'magic' ? 9 : 6) * s, col);
    }
    this.shotShadow(p, k, s, ang);
    switch (k) {
      case 'flak': this.additive(IMG.fx_boom_fire, p.x, y, 16 * s, p.spin, 0.9); c.fillStyle = '#ffd08a'; c.beginPath(); c.arc(p.x, y, 3, 0, 7); c.fill(); break;
      case 'glue': c.fillStyle = '#9be04a'; c.beginPath(); c.ellipse(p.x, y, 7 * s, 5 * s, ang, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,0.6)'; c.beginPath(); c.arc(p.x - 2, y - 2, 2, 0, 7); c.fill(); break;
      case 'acid_vial': { // glass vial tumbling in its arc: cork, glass, green acid
        c.save(); c.translate(p.x, y); c.rotate(p.spin * 0.8); c.fillStyle = 'rgba(210,240,230,0.55)'; c.strokeStyle = '#eaffff'; c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(-4.5, -9, 9, 16, 3.5); c.fill(); c.stroke(); c.fillStyle = '#7dff2a'; c.beginPath(); c.roundRect(-3.5, -2, 7, 8, 3); c.fill();
        c.fillStyle = '#8a5a2e'; c.fillRect(-2.5, -12, 5, 4); c.restore(); this.additive(IMG.fx_magic, p.x, y, 12, 0, 0.25); break; }
      case 'acid_spray': { // sprayer jet: stretched glowing droplet streak
        const tx = p.x - p.vx * 0.045, ty = y - p.vy * 0.045; c.save(); c.lineCap = 'round';
        c.strokeStyle = 'rgba(140,255,60,0.45)'; c.lineWidth = 8; c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, y); c.stroke();
        c.strokeStyle = '#c8ff6a'; c.lineWidth = 3.5; c.beginPath(); c.moveTo(tx, ty); c.lineTo(p.x, y); c.stroke(); c.restore(); break; }
      case 'acid_can': { // hazmat canister: steel shell, glowing acid band
        c.save(); c.translate(p.x, y); c.rotate(p.spin * 0.45); c.fillStyle = '#6b7376'; c.strokeStyle = '#2a3032'; c.lineWidth = 1.5;
        c.beginPath(); c.roundRect(-7, -12, 14, 24, 4); c.fill(); c.stroke(); c.fillStyle = '#9cff3a'; c.fillRect(-7, -3, 14, 6); c.fillStyle = '#ffd23a'; c.fillRect(-4, -12, 8, 3);
        c.restore(); this.additive(IMG.fx_magic, p.x, y, 26, p.spin, 0.45); break; }
      case 'seed': this.additive(IMG.fx_pea, p.x, y, 18 * s, ang); break;
      case 'bee': {
        const tilt = Math.sin(p.spin * 1.4) * 0.14;
        const bt = topArt('bee_drone'); if (bt) { const q = 0.8 * s / TOP_SHARP; this.putTop(c, bt, Math.floor(this.g.time * 34 + p.x * 0.1) & 1, ang, p.x, y + 4, q); } else if (IMG.bee_drone) {
          this.img(IMG.bee_drone, p.x, y, 22 * s, Math.cos(ang) > 0, tilt);
        } else {
          c.save(); c.translate(p.x, y); c.rotate(ang);
          c.fillStyle = '#ffd22a'; c.beginPath(); c.ellipse(0, 0, 6 * s, 4 * s, 0, 0, 7); c.fill();
          c.fillStyle = '#181410'; c.fillRect(-2 * s, -4 * s, 2 * s, 8 * s); c.fillRect(2 * s, -3.5 * s, 1.8 * s, 7 * s);
          c.fillStyle = 'rgba(235,248,255,0.85)'; c.beginPath(); c.ellipse(0, -4.5 * s, 3.5 * s, 2 * s, -0.3, 0, 7); c.fill();
          c.restore();
        }
        break;
      }
      case 'dart': if (IMG.fx_dart) this.img(IMG.fx_dart, p.x, y, 24 * s, false, ang); break;
      case 'pea': this.additive(IMG.fx_pea, p.x, y, 22 * s, ang); break;
      case 'gpea': if (IMG.fx_cherry) { this.additive(IMG.fx_pea_cherry, p.x, y, 22 * s, ang, 0.7); this.img(IMG.fx_cherry, p.x, y, 12 * s, false, p.spin * 0.3); } break;
      case 'ice': if (IMG.fx_ice) this.img(IMG.fx_ice, p.x, y, 18 * s, false, ang); break;
      case 'shuriken': if (IMG.fx_shuriken) this.img(IMG.fx_shuriken, p.x, y, 15 * s, false, p.spin); break;
      case 'star': this.additive(IMG.fx_star, p.x, y, 22 * s, p.spin); break;
      case 'magic': this.additive(IMG.fx_magic, p.x, y, 24 * s, p.spin); break;
      case 'melon':
        this.additive(IMG.fx_boom_fire, p.x, y - 4, 30, p.spin * 0.5, 0.75);
        if (IMG.fx_melon) this.img(IMG.fx_melon, p.x, y, 20, false, p.spin * 0.3); break;
      case 'bullet': if (IMG.fx_bullet) { this.fx2d.flightTracer(p, p.x, y, ang, Math.min(34, Math.max(10, Math.hypot(p.vx, p.vy) * 0.035)), '#ffc45a', 2 * s); this.img(IMG.fx_bullet, p.x, y, 9 * s, false, ang); } break;
      case 'boomerang': { // spinning crescent
        c.save(); c.translate(p.x, y); c.rotate(p.spin * 1.6);
        c.fillStyle = '#d7a35a'; c.strokeStyle = '#6b4a22'; c.lineWidth = 1.5;
        c.beginPath(); c.arc(0, 0, 11 * s, 0.2, Math.PI - 0.2); c.arc(0, 3 * s, 8 * s, Math.PI - 0.35, 0.35, true); c.closePath(); c.fill(); c.stroke(); c.restore(); break;
      }
      case 'arrow':
        c.strokeStyle = '#6b4a22'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, y); c.lineTo(p.x - Math.cos(ang) * 18, y - Math.sin(ang) * 18); c.stroke();
        c.fillStyle = '#d9dde2'; c.beginPath(); c.moveTo(p.x + Math.cos(ang) * 5, y + Math.sin(ang) * 5); c.lineTo(p.x + Math.cos(ang + 2.4) * 5, y + Math.sin(ang + 2.4) * 5); c.lineTo(p.x + Math.cos(ang - 2.4) * 5, y + Math.sin(ang - 2.4) * 5); c.fill(); break;
      case 'shell':
        this.additive(IMG.fx_boom_fire, p.x - Math.cos(ang) * 8, y - Math.sin(ang) * 8, 18, p.spin, 0.6);
        c.fillStyle = '#3a3f45'; c.beginPath(); c.ellipse(p.x, y, 6, 4, ang, 0, 7); c.fill(); break;
      case 'missile': { // climbs off the deck towards you, tips over, dives. Its shadow leaves the ship, runs over the ground and meets it where it hits
        const f = this.fromCell(p), h = p.height, S = SCALE.sprite * s; if (dt) { const vx = p.x - f.gx, vy = p.y - f.gy, vh = h - f.h; if (vx || vy || vh) { f.dx = vx; f.dy = vy; f.dh = vh; } f.gx = p.x; f.gy = p.y; f.h = h; }
        f.k = Math.min(f.k, Math.max(0, 1 - h / 260)); const gx = p.x + f.x * f.k, gy = p.y + f.y * f.k, X = gx, Y = gy - LIFT * h, z = S * (0.9 + Math.min(620, h) / 560), [tx, ty] = this.rocket(IMG.fx_missile, X, Y, gx, gy, h, f.dx, f.dy, f.dh, 34 * z, 3 * z);
        if (dt && this.trail(p, tx, ty, 4.2 * z, 3.2 * z, 1.45, h)) this.liftOff(gx, gy, 5 * S, 8); break;
      }
      case 'rocket': { // from a shoulder launcher: level over the ground, a flame and a thin trail of smoke
        const h = 20, S = SCALE.sprite * s, [tx, ty] = this.rocket(IMG.fx_missile, p.x, p.y - h * LIFT, p.x, p.y, h, p.vx, p.vy, 0, 17 * S, 1.5 * S, 0.45);
        if (dt && this.trail(p, tx, ty, 2.5 * S, 3.4 * S, 0.75, h)) this.liftOff(tx, ty, 2.6 * S, 4); break;
      }
      case 'laser':
      case 'rail':
      case 'tesla': { // rare travelling energy bolt
        this.fx2d.flightTracer(p, p.x, y, ang, 26 * s, TRACER_SHOTS[k], 3 * s);
        c.save(); c.globalCompositeOperation = 'lighter';
        c.strokeStyle = k === 'tesla' ? '#9fe7ff' : k === 'rail' ? '#8fd0ff' : '#ff6060';
        c.lineWidth = 3 * s; c.lineCap = 'round';
        c.beginPath(); c.moveTo(p.x - Math.cos(ang) * 16 * s, y - Math.sin(ang) * 16 * s); c.lineTo(p.x, y); c.stroke();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(p.x, y, 2.5 * s, 0, 7); c.fill(); c.restore(); break;
      }
      default: c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(p.x, y, 3 * s, 0, 7); c.fill();
    }
  }
  private acid(a: { x: number; y: number; tx: number; ty: number; t: number }) {
    const x = a.x + (a.tx - a.x) * a.t, y = a.y + (a.ty - a.y) * a.t - Math.sin(a.t * Math.PI) * 110;
    this.additive(IMG.fx_acid, x, y, 30, a.t * 6);
  }
  private pickup(p: Pickup) {
    const { x, y, age } = p, bob = Math.sin(age * 4) * 2;
    if (p.kind === 'orb') {
      const pulse = 1 + Math.sin(age * 6) * 0.12;
      this.shadowAt(x, y + 14, 10, 3, 0.25);
      this.ctx.drawImage(this.parts.glow(0xfff27a), x - 18 * pulse, y - 18 * pulse + bob - 6, 36 * pulse, 36 * pulse);
      this.additive(IMG.fx_star, x, y + bob - 6, 16, age * 2, 0.9);
      if (Math.random() < 0.15) this.parts.spawn(PK.Glow, x, y - 6, (Math.random() - 0.5) * 20, -15, 0.5, 5, 0xfff27a);
      return;
    }
    if (p.kind === 'scrap') {
      const im = IMG.fx_scrap; this.shadowAt(x, y + 8, 12, 4, 0.35);
      if (age > 16) this.ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(age * 10));
      if (im) this.img(im, x, y, 26, false, (p.uid % 5) * 0.6); else { this.ctx.fillStyle = '#8a8f96'; this.ctx.fillRect(x - 7, y - 5, 14, 10); }
      this.ctx.globalAlpha = 1; return;
    }
    const im = IMG.fx_crate; if (!im) return;
    this.shadowAt(x, y + 10, 12, 4, 0.35);
    if (age > 11) this.ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(age * 10));
    this.img(im, x, y + bob, 28); this.additive(IMG.fx_coin, x + 6, y + bob - 12 - (age * 8) % 6, 10, 0, 0.6); this.ctx.globalAlpha = 1;
  }
  /** Cosmetic events -> pooled balloon pops, muzzle flashes, tracers and impacts. */
  private combatEffects() {
    const g = this.g, F = this.fx2d;
    if (this.fxDeathCur < 0) this.fxDeathCur = g.deathSeq;
    else if (this.fxDeathCur > g.deathSeq) this.fxDeathCur = 0;
    for (const d of g.deaths) {
      if (d.seq <= this.fxDeathCur) continue;
      const data = ENEMIES[d.id];
      if (!data || data.family !== 'bloon' || !this.inView(d.x, d.y, 120)) continue;
      if (d.time != null && g.time - d.time > 0.75) continue;
      F.balloonPop(d.x, d.y, data, d.layer, d.cause);
    }
    this.fxDeathCur = g.deathSeq;
    const Q = g.combatFx;
    if (Q) {
      if (this.fxCombatCur < 0 || this.fxCombatCur > Q.seq) this.fxCombatCur = Q.seq;
      for (const e of Q.items) {
        if (e.seq <= this.fxCombatCur) continue;
        if (g.time - e.time > 0.75) continue;
        const start = this.inView(e.x, e.y, 120);
        if (e.type === 'pop') {
          if (!start) continue;
          const burst = e.kind.endsWith(':burst'), data = ENEMIES[burst ? e.kind.slice(0, -6) : e.kind];
          if (data) F.balloonPop(e.x, e.y, data, false, 'normal', burst);
        } else if (e.type === 'impact') {
          if (start) F.impact(e.x, e.y, 0, e.color);
        } else if (e.type === 'start') {
          if (start) { const heavy = e.kind === 'shell' || e.kind === 'missile'; F.muzzle(e.x, e.y, Math.atan2(e.y2 - e.y, e.x2 - e.x), heavy ? 44 : e.kind === 'bullet' ? 28 : 24, e.color, heavy); }
        } else if (e.type === 'beam') {
          const angle = Math.atan2(e.y2 - e.y, e.x2 - e.x);
          if (start || this.inView(e.x2, e.y2, 120)) {
            F.tracer(e.x, e.y, e.x2, e.y2, e.color, e.width, e.dur);
            if (start) F.muzzle(e.x, e.y, angle, e.width >= 3 ? 38 : 28, e.color, e.width >= 3 && e.color === '#ffb35a');
          }
          if (e.hit && e.hitX != null && e.hitY != null && this.inView(e.hitX, e.hitY, 120)) F.impact(e.hitX, e.hitY, angle, e.color);
        }
      }
      this.fxCombatCur = Q.seq;
    }
  }

  private effect(e: Effect) {
    const c = this.ctx, k = Math.min(1, e.t! / e.dur);
    if (e.look && !this.fx2dSeen.has(e)) { this.fx2dSeen.add(e); this.fx2d.blow(e.x, e.y, e.r ?? 30, e.look, this.fx2d.cap <= 260 ? 0.5 : 1); } if (e.look) { c.globalAlpha = 1; return; } // t257: no fireball where nothing burns
    c.globalAlpha = 1 - k;
    switch (e.kind) {
      case 'text': this.label(e.x, e.y - k * 22, e.text ?? '', e.color ?? '#fff', 14); break;
      case 'ring': this.ringAt(e.x, e.y, (e.r ?? 20) * (0.5 + k), e.color ?? '#fff', 3); break;
      case 'pop': { // balloon pop: shockwave + rubber shreds in the balloon's color
        if (e.balloon) break; // drawn by the pooled Fx2D system
        c.globalAlpha = 1;
        this.additive(IMG.fx_pop, e.x, e.y, (e.r ?? 20) * 2.4 * (0.5 + k * 0.9), k, 1 - k);
        c.globalAlpha = 1 - k; c.fillStyle = e.color ?? '#fff';
        for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.3, rr = (e.r ?? 20) * (0.4 + k * 1.2); c.save(); c.translate(e.x + Math.cos(a) * rr, e.y + Math.sin(a) * rr + k * k * 10); c.rotate(a + k * 4); c.fillRect(-3, -1.5, 6, 3); c.restore(); }
        break;
      }
      case 'splat': { // bug death: ichor splash + carapace chips
        c.globalAlpha = 1;
        this.additive(IMG.fx_acid, e.x, e.y, (e.r ?? 16) * 2.2 * (0.5 + k * 0.6), 0, (1 - k) * 0.6);
        c.globalAlpha = 1 - k; c.fillStyle = e.color ?? '#8a5a2b';
        for (let i = 0; i < 6; i++) { const a = i * 1.05; c.beginPath(); c.arc(e.x + Math.cos(a) * (6 + k * 14), e.y + Math.sin(a) * (6 + k * 14), 3.2, 0, 7); c.fill(); }
        break;
      }
      case 'boom': case 'boom_fire': case 'blast': { // an explosion from above: flash, fireball that burns out into smoke, sparks, a ring over the ground it hurts, and its shadow
        const big = e.kind === 'blast', R = (e.r ?? (big ? 48 : 40)) * (big ? 1 : 0.78); let dim = this.dimmed.get(e); if (dim == null) { const l = this.boomAt, t = this.g.time; dim = t >= l.t && t - l.t < 0.45 && Math.hypot(e.x - l.x, e.y - l.y) < R * 1.6 ? 1 : 0; this.dimmed.set(e, dim); this.boomAt = { x: e.x, y: e.y, t }; } const rf = (this.g.reduceFlash ? 0.45 : 1) * (dim ? 0.22 : 1); c.globalAlpha = 1; // (one blast on top of another adds fire, not more white light)
        if (!this.lastAt.has(e)) {
          this.lastAt.set(e, { x: e.x, y: e.y }); const q = this.quality; if (q < 2) for (let i = 0; i < (q ? 7 : 16); i++) { const a = Math.random() * TAU, v = R * (2.5 + Math.random() * 4); this.parts.spawn(PK.Ember, e.x, e.y, Math.cos(a) * v, Math.sin(a) * v * 0.94, 0.35 + Math.random() * 0.45, 5 + Math.random() * 5, i % 2 ? 0xffb040 : 0xff7a20); }
          for (let i = 0; i < (big ? (q ? 3 : 6) : 0); i++) { const a = (i / 6) * TAU + Math.random(), v = R * (0.5 + Math.random() * 0.7); this.parts.spawn(PK.Smoke, e.x + Math.cos(a) * R * 0.3, e.y + Math.sin(a) * R * 0.3, Math.cos(a) * v, Math.sin(a) * v * 0.94, 1.5 + Math.random() * 0.9, R * (0.26 + Math.random() * 0.16), i % 2 ? 0x8b8178 : 0x5f5852, R * 0.3); }
        }
        if (k < 0.22) this.additive(this.parts.glow(0xffd890), e.x, e.y, R * 5 * (1 - k * 2), 0, (1 - k / 0.22) * rf);
        if (k < 0.45) { const q = k / 0.45; c.globalAlpha = (1 - q) * 0.8; c.strokeStyle = '#ffe9c0'; c.lineWidth = 5 * (1 - q) + 1; c.beginPath(); c.ellipse(e.x, e.y, R * (0.35 + 0.8 * q), R * (0.35 + 0.8 * q) * 0.94, 0, 0, 7); c.stroke(); c.globalAlpha = 1; }
        if (!this.fx2dSeen.has(e)) { this.fx2dSeen.add(e); this.fx2d.explosion(e.x, e.y, big ? R * 0.9 : R, e.kind !== 'boom', rf, this.fx2d.cap <= 260 ? 0.5 : 1); } // reel (a) Effects: the flipbook fireball, smoke plume, embers and scorch too
        { const w = dim ? 0.24 + 0.76 * k ** 0.85 : k ** 0.85, dusk = Math.max(0, Math.min(1, (k - 0.12) * 6)); const out = big ? 1 : Math.min(1, (1 - k) * 2.2); c.globalAlpha = 0.6 * dusk * out; this.frame(IMG.fx_blast_sh, 4, 4, w, e.x, e.y, R * 3.1 * 1.7); c.globalAlpha = out; this.frame(IMG.fx_blast, 4, 4, w, e.x, e.y, R * 3.1, 0.56); } break; // (its own light drowns the shadow at first)
      }
      case 'acid': c.globalAlpha = 1; this.additive(IMG.fx_acid, e.x, e.y, (e.r ?? 24) * 2 * (0.6 + k * 0.6), 0, 1 - k); break;
      case 'beam': {
        if (e.shot && !(e as Effect & { jag?: number }).jag) break; // muzzle flash, tracer and impact are pooled Fx2D particles
        if ((e as Effect & { jag?: number }).jag) { // lightning: glowing core, blue sheath, side branches, impact glow
          drawLightning2D(c, e.x, e.y, e.x2!, e.y2!, e.width ?? 2, 1 - k * 0.6, this.g.reduceFlash ? 0.5 : 1, this.quality < 2);
          this.additive(IMG.fx_spark, e.x2!, e.y2!, 22, k * 5, 0.9); break;
        }
        c.strokeStyle = e.color ?? '#fff'; c.lineWidth = (e.width ?? 2) * (1 - k * 0.5); c.shadowColor = e.color ?? '#fff'; c.shadowBlur = 10;
        c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.x2!, e.y2!); c.stroke(); c.shadowBlur = 0;
        c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = Math.max(1, (e.width ?? 2) * 0.35); c.beginPath(); c.moveTo(e.x, e.y); c.lineTo(e.x2!, e.y2!); c.stroke();
        if ((e.width ?? 2) >= 4) { c.globalAlpha = 1; this.additive(IMG.fx_spark, e.x, e.y, 34, k * 3, 1 - k); }
        if ((e.width ?? 2) >= 4 && k < 0.2 && this.quality < 2) for (let i = 0; i < 2; i++) { const q = Math.random(); this.parts.spawn(PK.Glow, e.x + (e.x2! - e.x) * q, e.y + (e.y2! - e.y) * q, (Math.random() - 0.5) * 40, (Math.random() - 0.5) * 40, 0.3, 8, hex(e.color ?? '#ffffff')); }
        if (k < 0.2) { c.globalAlpha = 1; this.additive(IMG.fx_spark, e.x2!, e.y2!, 14 + (e.width ?? 2) * 3, k * 5, 0.8); }
        break;
      }
      case 'dust': c.fillStyle = e.color ?? '#e8d8b0'; for (let i = 0; i < 5; i++) { const a = i * 1.26; c.beginPath(); c.arc(e.x + Math.cos(a) * (e.r ?? 20) * k, e.y + Math.sin(a) * 6 * k, 5 * (1 + k), 0, 7); c.fill(); } break;
      case 'pod': this.ringAt(e.x, e.y + 10, (e.r ?? 24) * (0.4 + k), e.color ?? '#9fb3c8', 4); break;
      case 'dmg': { // floating damage number: pop-in scale, rise, fade
        c.globalAlpha = k < 0.7 ? 1 : (1 - k) / 0.3;
        const pop = k < 0.15 ? 0.6 + k / 0.15 * 0.6 : 1.2 - Math.min(0.2, (k - 0.15));
        // Zoom-independent: size is chosen in SCREEN pixels (clamped to a readable
        // minimum when zoomed out) and converted back to world units.
        const z = this.cam.zoom, px = dmgTextPx(z, !!e.crit, e.hits ?? 1), sz = px * pop / z;
        this.dmgPxSeen.min = Math.min(this.dmgPxSeen.min, px); this.dmgPxSeen.max = Math.max(this.dmgPxSeen.max, px); this.dmgPxSeen.n++;
        this.label(e.x + (e.vx ?? 0) * k / z, e.y - 10 / z - k * 30 / z, e.text ?? '', e.color ?? '#fff', sz, Math.max(2, sz * 0.22));
        break;
      }
      case 'emp': {
        c.globalAlpha = 1 - k; const R = (e.r ?? 100) * (0.2 + 0.8 * Math.sqrt(k));
        const gr = c.createRadialGradient(e.x, e.y, R * 0.6, e.x, e.y, R);
        gr.addColorStop(0, 'rgba(127,232,255,0)'); gr.addColorStop(1, 'rgba(127,232,255,0.45)');
        c.fillStyle = gr; c.beginPath(); c.arc(e.x, e.y, R, 0, 7); c.fill(); this.ringAt(e.x, e.y, R, '#dff9ff', 3);
        for (let i = 0; i < 8; i++) { const a = i * 0.785 + k * 3; c.strokeStyle = '#bff4ff'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(e.x + Math.cos(a) * R * 0.3, e.y + Math.sin(a) * R * 0.3); c.lineTo(e.x + Math.cos(a + 0.2) * R * 0.7, e.y + Math.sin(a - 0.1) * R * 0.7); c.lineTo(e.x + Math.cos(a) * R, e.y + Math.sin(a) * R); c.stroke(); }
        break;
      }
      default: break;
    }
    c.globalAlpha = 1;
  }
}

/** Damage-number sizing (screen px). Scales gently with zoom but is clamped so
 *  numbers stay readable fully zoomed out and never balloon when zoomed in.
 *  Aggregated numbers (many merged hits) grow a little. */
export const DMG_TEXT = { base: 15, critBase: 20, min: 14, critMin: 18, max: 24, critMax: 30 };
export function dmgTextPx(zoom: number, crit: boolean, hits = 1): number {
  const T = DMG_TEXT, grow = 1 + Math.min(0.35, Math.log2(Math.max(1, hits)) * 0.08);
  const raw = (crit ? T.critBase : T.base) * Math.sqrt(Math.max(0.05, zoom));
  return Math.max(crit ? T.critMin : T.min, Math.min(crit ? T.critMax : T.max, raw)) * grow;
}

function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
