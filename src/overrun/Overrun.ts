import { FOG, charmDash } from '../game/charmPowers';
import { VINE } from '../game/vines';
import { RIFT } from '../game/rift';
import { act, actHit, POWER } from '../game/acts';
import { callOf } from '../net/names';
import { Balloons, flock, isBalloon } from './balloons';
import { Wasps, isWasp } from './wasps';
import { Dragons, isYoung } from './dragons';
import { HUNT } from '../game/dragon';
import { Nests } from './nests';
import { Uplink } from './uplink';
import { SHIELD_OV } from './data';
import { fpArm } from '../data/arms';
import type { WorkerUnit } from '../entities/Unit';
import { standH, floorH, hasFine, roofOf, inRoof } from '../data/terrain';
/** t176: hunting monsters in Overrun / Survival / Hive Rounds move 30% slower, so they are easier to track and kite on touch. */
export const FP_MOB_SPEED = 0.7;
// =============================================================================
// t78 OVERRUN controller (sim side). Host / solo are authoritative; a co-op client
// keeps a mirror (applySnap) and only predicts its own turned monster's movement.
//  * pick: every human chooses a survivor unit -> the team spawns together.
//  * live: a spawn director sends free-roaming hive bugs at the survivors; bugs
//    bite survivors and chew towers in their way, never each other / turned players.
//  * t197: a survivor's first fall leaves them down (they spectate) until an ally revives
//    them; the second makes them pick a mob or boss and hunt the rest. The last
//    survivor falling ends the match (turned win). AI squadmates follow the same rules
//    and play through the same controls and shop as a person (bots.ts).
//  * kills pay points to the survivor who tagged the bug (or 50% to the tower's
//    owner); points buy base-tier towers placed anywhere on the map.
// =============================================================================
import { WEB } from '../game/webs';
import { Rounds } from './Rounds';
import { perkFx, perkBuy, perkOnHit, perkStep } from '../fps/perks';
import type { HitOpts } from '../core/types';
import type { Game } from '../game/Game';
import { Enemy } from '../entities/Enemy';
import { Squad, Unit } from '../entities/Unit';
import { Tower } from '../entities/Tower';
import { unitById } from '../data/units';
import { towerById } from '../data/towers';
import { ownedSteps, stepAt, upFromTier, upKey } from '../data/paths';
import { BOSS_HP_FACTOR, ENEMIES } from '../data/enemies';
import { MEND } from '../game/mender'; import { FogRound, HUNT_FOG, fogKind } from '../game/fogRound';
import { MIRROR } from '../game/mirror';
import { carryRound } from '../data/daycycle';
import { dist } from '../core/math';
import { MAX_TEAM } from '../core/players';
import type { Vec } from '../core/types';
import { FlowField } from './flow';
import { PackSteer } from './pack';
import { BotBrains } from './bots';
import { Guards } from './autopilot';
import { Powers } from './powers';
import { Medals, STREAK } from './medals';
import { morroNav, type MorroNav, type PathPt } from './nav';
import type { BlockState } from '../game/blocks';
import type { CraterState } from '../game/craters';
import type { Tunnel } from '../data/tunnels';
import type { TunnelState } from '../game/tunnels';
import { CROWD } from '../game/crowd';
import { rawH } from '../data/terrain';
import { LEVI, isLevi, turnTo } from '../game/leviathan';
import { BOSS_AI, HIVE_AI, KING, OV_UNITS, OV_BITE, OV_POINTS, OV_TURNED_POINTS, OV_TOWER_SHARE, OV_SHOP, HELPER, ovShield, ovUnit, ovMonster, OV_MONSTERS, OV_WILD, BOSS_ROTA, BOSS_CALL, BOSS_WINDUP, BOSS_TELL, BOSS_TELL_ME, TWINS, SAFE_S, bossesIn, THROW, THIRD, RISEN, risenHp, risenCd, BOSS_ABIL, WASP, FLY, BOSS_REGEN, RAID, CHARM_BOSS_S, HORDE, OV_FOE, RND, ENDLESS, OV_GEAR, OV_TUNNEL, OV_STATIONS, OV_PERKS, FORGE, PERK_FX, ovStation, OV_LAYOUTS, OV_GATES, gateMid, crossesGate, SURV, OV_DROP, DOWN, OV_TURNED_BOSS_POINTS, type OvShopItem, type OvStation, type OvLayout, type OvGate } from './data';

export type OvRole = 'pick' | 'survivor' | 'down' | 'turning' | 'turned' | 'out';
export interface OvPlayer {
  /** t222: fraction of a ★ still owed from shared income */ owed?: number;
  /** t242: an AI on the hive's side for the whole match */ hive?: boolean;
  /** t246: a person who chose the hive's side at the start; in a save, anyone the hive has: nobody turns human again (t247) */ side?: 'hive';
  /** t248 (host): the wait running now is a boss's; the monster that fell last was a boss */ bossWait?: boolean; fellBoss?: boolean;
  pid: number; bot: boolean; role: OvRole; cls: string; mon: string;
  points: number; earned: number; kills: number; deaths: number; respawnT: number; towers: number;
  /** t237: a guest's copy of safeLeft; seconds the 3D view has kept a player waiting since they spawned */ safe?: number; waitT?: number; seenU?: number;
  unit: Unit | null; enemy: Enemy | null; unitUid: number; enemyUid: number; hurtT: number;
  /** Hive Rounds: perks owned, weapon forge level, Fury seconds left */
  perks: string[]; forge: number; furyT: number;
  /** survival perks + weapon mods bought in first person (src/fps/perks.ts) */
  fp: string[];
  /** t197: falls so far, where the body lies while down, revive progress (0..1), who is reviving them (pid, -1 = nobody) */
  revives?: number; /** t214: has its class's own perks; t224: which of them, so changing character swaps them and keeps what was bought */ kitted?: boolean; kit?: string[]; /** t224: how much of the knight's shield was left when he changed */ shieldK?: number; downs: number; /** t240: deaths as a monster since they turned */ falls: number; /** t240: survivors brought down as a monster */ hunts: number; bodyX: number; bodyY: number; reviveK: number; reviver: number;
}
export interface OvOpts { rounds?: boolean; hiveRounds?: boolean; minutes: number; bots: number; /** t242: AI players on the hive's side */ hive?: number; humans: number[]; localPid: number }
/** t226: what brings a survival match back after the host's page was gone. The round (or minute) under way starts over, everyone on their feet. */
export interface OvSave { round: number; el: number; tl: number; gates: string[]; sn: number; /** t237: whose turn among the bosses */ bo?: number; /** t258: the turrets have woken the Leviathan */ lv?: number; dop: number; sh: number; pl: Partial<OvPlayer>[]; /** id, x, y, look tier, branch (rooms from before the upgrade paths; now -1), owner, steps owned per path ("320") */ tw: [string, number, number, number, number, number, string?][]; /** damaged walls and structures */ bk?: BlockState; /** craters */ cr?: CraterState; tn?: TunnelState }
const KEEP = ['pid', 'bot', 'hive', 'side', 'cls', 'points', 'earned', 'kills', 'deaths', 'perks', 'forge', 'fp', 'kit', 'kitted', 'downs', 'revives', 'owed', 'shieldK'] as const;
type Snap = { ph: string; /** t223: seconds played, without a limit */ el?: number; /** t302: Fog Hunt: kind, seconds left */ fg?: [number, number]; tl: number; tt: number; res: string; pl: unknown[][]; fd: [n: number, text: string, hive?: number][]; /** t270 */ mr?: number[]; lb?: (string | number)[][]; ml?: number[][]; md?: ReturnType<Medals['snap']>; rd?: number[]; st?: [string, number, number][]; og?: string; ev?: number[] };

const AI_MIX: [string, (p: number) => number, number][] = [
  // id, weight by match progress (0..1), pack size
  ['scavenger', () => 1, 4], ['hunter', (p) => 0.25 + 0.55 * p, 1], ['charger', (p) => (p > 0.18 ? 0.12 + 0.25 * p : 0), 1],
  ['brood', (p) => (p > 0.3 ? 0.12 : 0), 1], ['warden', (p) => (p > 0.42 ? 0.1 : 0), 1], ['ironback', (p) => (p > 0.55 ? 0.12 : 0), 1],
  ['apiarist', (p) => (p > 0.25 ? 0.12 : 0), 1],
  ['bramble', (p) => (p > 0.2 ? 0.1 : 0), 1], // t244
  ['armadillo', (p) => (p > 0.12 ? 0.1 + 0.14 * p : 0), 1], // t269
  ['chupacabra', (p) => (p > 0.05 ? 0.42 + 0.2 * p : 0), 1], // t289: by night only (mixNow)
  ['mender', (p) => (p > 0.15 ? 0.12 : 0), 1], // t265
  ['changa', (p) => (p > 0.08 ? 0.16 + 0.06 * p : 0), 1], // t300
  [RIFT.ship, (p) => (p > 0.08 ? 0.16 + 0.1 * p : 0), RIFT.ov.load], // t246: comes with its lancers aboard
  ['worm_swarm', (p) => (p > 0.12 ? 0.16 + 0.24 * p : 0), 1],
  ['gargoyle', (p) => (p >= 0.05 ? 0.3 + 0.3 * p : 0), 2], // t237: wasps
  ['wyrm_scout', (p) => (p >= 0.25 ? 0.1 + 0.14 * p : 0), 2], ['wyrm_fire', (p) => (p > 0.45 ? 0.1 * p : 0), 1], ['wyrm_iron', (p) => (p > 0.6 ? 0.09 * p : 0), 1], // t275: the black dragon's young
  ['balloons', () => RAID.weight, 4], // t230: a flock
];
/** Team size for the number of bugs alive at once: past four it grows slower (their health still follows the whole team), so phones keep up. */
const crowd = (n: number) => (n <= 4 ? n : 4 + (n - 4) * 0.35);
const BODY_M: Record<string, number> = { boss_leviathan: 8 }; // monster body radius in metres (visual size)

/** AI squadmates' classes, in order (t197: on foot, so they can buy perks and take the fort's stairs). */
const BOT_CLS = ['odst', 'knight', 'antitank', 'ranger', 'paladin', 'musketeer', 'monkey_soldier', 'spartan', 'marine']; // t257: every troop on foot takes a turn
/** t246: fewest AI survivors when every person plays for the hive. */
export const SIDE_PREY = 3;

export class Overrun {
  phase: 'pick' | 'live' | 'done' = 'pick';
  total: number; timeLeft: number;
  /** t223: no time limit: the match goes on until the whole team has fallen; `elapsed` counts up. */
  readonly endless: boolean;
  get left() { return this.endless ? Infinity : this.timeLeft; }
  /** Without a limit the hive keeps growing after its full strength: health ×. */
  private get late() { return this.endless ? Math.min(ENDLESS.hpMax, 1 + ENDLESS.hpPerMin * Math.max(0, this.elapsed - ENDLESS.ramp) / 60) : 1; }
  /** 0 at the start .. 1 = the hive at full strength */
  get prog() { return this.hiveRounds ? Math.min(1, Math.max(0, this.round - 1) / 14) : this.endless ? Math.min(1, this.elapsed / ENDLESS.ramp) : 1 - this.timeLeft / Math.max(1, this.total); }
  result: '' | 'survivors' | 'turned' = '';
  players: OvPlayer[] = [];
  feed: [n: number, text: string, hive?: number][] = []; private feedN = 0;
  /** AI monsters (host). */
  mobs = new Set<Enemy>();
  /** t210: abilities, stomping, flight and thrown things of turned monsters */
  powers = new Powers(this);
  /** t212: medals, kill streaks and their rewards */
  medals = new Medals(this); private surgeAt = 0; private roundAt = 0;
  private spawnT = 4; private pickT = 45;
  /** t197: the AI squadmates' heads (bots.ts) */
  brains: BotBrains | null = null;
  /** who looks after a player's survivor while they are on the tactical map (autopilot.ts) */
  readonly guards = new Guards(this);
  /** metres per map px (positions) and the walk-speed scale (same rule as possessed troops). */
  readonly S: number; readonly K: number;
  readonly localPid: number;
  /** test hook: freeze the spawn director. */
  noSpawn = false;
  /** UI hook: an event for the local screen (kill feed, deaths...). */
  onFeed: (text: string) => void = () => {};
  // ---- Hive Rounds (match length "Rounds"): endless round-based survival
  readonly hiveRounds: boolean;
  readonly rounds?: Rounds;
  round = 0; private toSpawn = 0; roundTotal = 0; restT = 0; swarm = false; elapsed = 0; private wormQuota = 0; /** t291 */ readonly fog: FogRound;
  /** bugs still to beat this round (to spawn + alive); mirrored to clients */
  roundLeft = 0;
  /** buy stations placed around the spawn */
  stations: { id: string; x: number; y: number }[] = [];
  /** t131: zombies-style map layout (Hive Rounds on a map that has one): start zone, buyable gates, per-zone bug spawns */
  readonly layout: OvLayout | null;
  /** gates bought so far (ids) and the zones they opened; mirrored to clients */
  gatesOpen: string[] = []; zones = new Set<string>();
  // ---- t143 survival events (timed Overrun): supply drops, hive surges, Hive Brutes
  /** the supply crate on the field (t = seconds before the hive takes it), and the countdown to the next one */
  drop: { x: number; y: number; t: number } | null = null; dropT: number = SURV.dropFirst;
  /** surge: seconds left of the one running, seconds to the next, how many so far, the Final Surge */
  surgeLeft = 0; surgeT: number = SURV.surgeFirst; surgeN = 0; final = false; private warned = false;
  /** the Hive Brute leading the current surge */
  brute: Enemy | null = null;
  dropsOpened = 0; surgesHeld = 0;
  /** test hook: freeze the event clock (drops / surges) */
  noEvents = false;
  get surging() { return this.final || this.surgeLeft > 0; }
  /** run an action as the local player (solo / host directly, client via the host) — set by main */
  actLocal: (a: string, d: Record<string, unknown>) => string = (a, d) => this.action(this.localPid, a, d);

  constructor(readonly g: Game, readonly opts: OvOpts) {
    this.S = g.map.mpp ?? 0.05; this.K = Math.min(1, 0.05 / this.S); this.fog = new FogRound(g);
    this.hiveRounds = !!opts.hiveRounds || (!opts.rounds && opts.minutes === 0); this.endless = !this.hiveRounds && !opts.rounds && opts.minutes < 0;
    if (opts.rounds) this.rounds = new Rounds(this);
    this.layout = this.hiveRounds ? OV_LAYOUTS[g.map.id] ?? null : null;
    if (this.layout) this.zones.add(this.layout.zone0);
    this.total = this.timeLeft = Math.round(Math.max(0, opts.minutes) * 60);
    this.localPid = opts.localPid;
    for (const pid of opts.humans) this.players.push(this.newPlayer(pid, false));
    for (let i = 0; i < opts.bots; i++) { const p = this.newPlayer(10 + i, true); p.cls = BOT_CLS[i % BOT_CLS.length]; this.players.push(p); }
    if (!this.rounds) for (let i = 0; i < Math.min(HIVE_AI.max, opts.hive ?? 0); i++) { const p = this.newPlayer(20 + i, true); p.hive = true; this.players.push(p); }
    g.overrun = this;
  }
  private newPlayer(pid: number, bot: boolean): OvPlayer {
    return { pid, bot, role: 'pick', cls: '', mon: '', points: 0, earned: 0, kills: 0, deaths: 0, respawnT: 0, towers: 0, unit: null, enemy: null, unitUid: -1, enemyUid: -1, hurtT: 99, perks: [], forge: 0, furyT: 0, fp: [], downs: 0, falls: 0, hunts: 0, bodyX: 0, bodyY: 0, reviveK: 0, reviver: -1 };
  }
  get host() { return !this.g.isClient; }
  player(pid: number) { return this.players.find((p) => p.pid === pid) ?? null; }
  get me() { return this.player(this.localPid); }
  humans() { return this.players.filter((p) => !p.bot); }
  /** t240: did this player's side win? */
  wonBy(p: OvPlayer) { return this.result === 'survivors' ? p.role === 'survivor' || p.role === 'down' : this.result === 'turned' && (p.role === 'turned' || p.role === 'turning'); }
  /** t240: the player behind a monster: its own body, or one it laid. */
  hunterOf(e: Enemy | null | undefined): OvPlayer | null {
    if (!e) return null; if (e.turnedBy >= 0) return this.player(e.turnedBy);
    return e.ov.mother == null ? null : this.players.find((p) => p.enemy?.uid === e.ov.mother) ?? null;
  }
  /** t240: a monster player's blow on a charmed monster: a share of its health (a 9999 bite would end every charmed boss at once). */
  maul(e: Enemy, a: Enemy, k: number) { const dmg = Math.max(120, a.maxHp * k); a.takeDamage(this.g, dmg, 'melee', e, { ap: true }); this.g.fx({ kind: 'splat', x: (a.x + e.x) / 2, y: (a.y + e.y) / 2, r: 12, color: '#ff9ce8', dur: 0.3 }); }
  /** t240: a blow on this survivor does nothing right now. */
  guarded(u: Unit) { const p = this.player(u.squad.owner); return !!p && this.safeLeft(p) > 0; }
  survivors() { return this.players.filter((p) => p.role === 'survivor'); }
  /** t240: how many the hive sizes itself for (never 0). */
  crew() { return Math.max(1, this.survivors().length); }
  downed() { return this.players.filter((p) => p.role === 'down'); }
  nameOf(p: OvPlayer): string { return p.hive ? HIVE_AI.names[(p.pid - 20) % HIVE_AI.names.length] : p.bot ? ovUnit(p.cls).name : callOf(p.pid); }
  /** px from metres on this map. */
  px(m: number) { return m / this.S; }
  /** A line in everyone's event feed. */
  tell(text: string) { this.say(text); }
  say(text: string, hive = false) { this.feed.push(hive ? [++this.feedN, text, 1] : [++this.feedN, text]); if (this.feed.length > 6) this.feed.shift(); if (!hive || this.onHive) this.onFeed(text); }
  /** t237: seconds of spawn protection a player has left. */
  safeLeft(p: OvPlayer) { if (!this.host) return Math.max(0, p.safe ?? 0); const o = p.role === 'turned' ? p.enemy : p.unit; return o?.alive ? Math.max(0, o.safeUntil - this.g.time) : 0; }
  /** t237: the hive's own news (who rose as what) is not for survivors: a player among the bugs stays hidden until they fall. */
  private get onHive() { const r = this.me?.role; return r === 'turned' || r === 'turning'; }

  // ------------------------------------------------------------------ actions (host / solo)
  /** Player action. Returns a reason string on refusal, '' on success. */
  action(pid: number, a: string, d: Record<string, unknown>): string {
    if (!this.host) return 'host only';
    const p = this.player(pid); if (!p) return 'not in this match';
    if (a === 'pick') {
      const id = String(d.id ?? '');
      if (d.side === 'hive') return this.pickHive(p, id);
      if (!OV_UNITS.some((u) => u.id === id)) return 'unknown unit';
      if (ovUnit(id).vehicle) return 'Survivors deploy on foot'; // t214: the parked vehicles wait on the map
      if (this.phase === 'done' || p.role !== 'pick') return 'already deployed';
      p.cls = id; p.side = undefined; p.mon = '';
      if (this.phase === 'live') { this.spawnSurvivor(p, this.joinSpot()); this.applyPerks(p); p.hurtT = 0; this.say(`${this.nameOf(p)} joined the fight`); return ''; }
      if (this.humans().every((h) => h.cls)) this.beginLive();
      return '';
    }
    if (a === 'unpick') { if (this.phase !== 'pick') return 'The match has started'; p.cls = p.mon = ''; p.side = undefined; return ''; } // t246: back from the waiting screen
    if (a === 'turn') {
      const id = String(d.id ?? '');
      if (!OV_MONSTERS.some((m) => m.id === id)) return 'unknown monster';
      if (p.role !== 'turning') return 'not respawning';
      const boss = !!ovMonster(id).boss;
      const full = boss ? this.bossFull(p) : ''; if (full) return full;
      if (boss && !p.bot) for (const q of this.players) if (q.bot && !q.hive && q.role === 'turning' && q.mon && ovMonster(q.mon).boss) { q.mon = 'hunter'; q.respawnT = Math.min(q.respawnT, DOWN.againMob); q.bossWait = false; } // t240: a person goes before an AI that is still waiting
      // a boss takes longer to rise; switching back to a mob gives the difference back. t248: the long wait is only for a boss that fell (an AI: after any fall)
      const extra = p.fellBoss || (p.bot && p.falls > 0) ? DOWN.againBoss - DOWN.againMob : DOWN.turnBoss - DOWN.turnMob;
      if (boss !== !!p.bossWait) p.respawnT = Math.max(0, p.respawnT + (boss ? extra : -extra)); p.bossWait = boss;
      p.mon = id; if (p.respawnT <= 0) this.spawnTurned(p);
      return '';
    }
    if (a === 'revive') return this.startRevive(p, Number(d.pid));
    if (a === 'streak') return this.medals.use(p, String(d.id ?? ''), Number(d.x), Number(d.y));
    if (a === 'place') return this.place(p, String(d.id ?? ''), { x: +(d.x as number), y: +(d.y as number) });
    if (a === 'upgrade' || a === 'sell') return this.manageTower(p, a, Number(d.uid), d.b === 0 || d.b === 1 || d.b === 2 ? d.b : null);
    if (a === 'gear') return this.changeClass(p, String(d.id ?? ''));
    if (a === 'tunnel') return this.blastTunnel(p, Number(d.a));
    if (a === 'buy') return this.buy(p, String(d.id ?? ''));
    if (a === 'perk') { const why = perkBuy(this, p, String(d.id ?? '')); if (!why) { this.applyPerks(p); this.say(`${this.nameOf(p)} picked up a perk`); } return why; }
    return 'unknown action';
  }
  /** t246: on the hive's side from the first minute. */
  private pickHive(p: OvPlayer, id: string): string {
    if (this.rounds) return 'Breakwater is played as a survivor';
    if (!OV_MONSTERS.some((m) => m.id === id)) return 'unknown monster';
    if (this.phase === 'done' || p.role !== 'pick') return 'already deployed';
    const full = ovMonster(id).boss ? this.bossFull(p) : ''; if (full) return full;
    p.side = 'hive'; p.mon = id; p.cls = 'marine'; // = has chosen
    if (this.phase === 'live') { this.joinHive(p); return ''; }
    if (this.humans().every((h) => h.cls)) this.beginLive();
    return '';
  }
  private joinHive(p: OvPlayer) { p.role = 'turning'; p.bossWait = !!p.mon && !!ovMonster(p.mon).boss; p.fellBoss = false; p.respawnT = p.bossWait ? DOWN.turnBoss : DOWN.turnMob; this.say(`🪲 ${this.nameOf(p)} plays for the hive`); }
  /** Nobody human among the survivors: the hive's players still need a team to hunt. */
  private fillTeam() {
    if (this.humans().some((p) => p.side !== 'hive')) return;
    for (let i = 0; this.players.filter((p) => p.bot && !p.hive).length < SIDE_PREY; i++) if (!this.player(10 + i)) { const b = this.newPlayer(10 + i, true); b.cls = BOT_CLS[i % BOT_CLS.length]; this.players.push(b); }
  }
  /** Tower price in points (×RND.shopMul in Hive Rounds, where every hit pays). */
  shopCost(it: OvShopItem) { return this.hiveRounds ? it.cost * RND.shopMul : it.cost; }
  /** Price of a station for this player right now (Infinity = nothing left to buy there). */
  stationCost(p: OvPlayer, st: OvStation): number {
    if (st.kind === 'forge') return this.stationPrice(FORGE.cost[p.forge] ?? Infinity);
    if (st.kind === 'perk' && p.perks.includes(st.id)) return Infinity;
    if (st.kind === 'gate' && this.gatesOpen.includes(st.id)) return Infinity;
    if (st.kind === 'drop' && !this.drop) return Infinity;
    return this.stationPrice(st.cost);
  }
  /** t302: Overrun has the stations too; hits pay nothing there, so they cost a quarter. */
  private stationPrice(c: number) { return this.hiveRounds ? c : Math.round(c * SURV.stationK / 25) * 25; }
  /** The station within reach of a map point, if any. */
  /** t288: the tunnel that could be blasted from the crater this survivor stands in, the way it looks (looked up four times a second). */
  private tunAt = -9; private tunFor: unknown = null; private tun: Tunnel | null = null;
  tunnelFrom(u: Unit, a = u.manual?.aim ?? 0, fresh = false): Tunnel | null {
    const g = this.g; if (u.data.vehicle || g.tunnels.where(u) || !g.craters.at(u.x, u.y)) return null;
    if (!fresh && this.tunFor === u && g.time - this.tunAt < 0.25 && g.time >= this.tunAt) return this.tun; this.tunFor = u; this.tunAt = g.time;
    return (this.tun = g.tunnels.plan(u.x + Math.cos(a) * this.px(1.2), u.y + Math.sin(a) * this.px(1.2), a));
  }
  /** Could one go some other way from this crater? (Then the prompt says to turn.) Worked out once per crater. */
  private tunTurn = new Map<string, boolean>();
  tunnelTurn(u: Unit): boolean {
    const g = this.g, c = u.data.vehicle || g.tunnels.where(u) ? undefined : g.craters.at(u.x, u.y); if (!c) return false; const key = `${c.id},${c.x},${c.y},${g.tunnels.ver}`; let y = this.tunTurn.get(key);
    if (y == null) { y = false; for (let i = 0; i < 8 && !y; i++) y = !!g.tunnels.plan(c.x, c.y, (i * Math.PI) / 4); if (this.tunTurn.size > 40) this.tunTurn.clear(); this.tunTurn.set(key, y); } return y;
  }
  private blastTunnel(p: OvPlayer, a: number): string {
    const u = p.unit; if (this.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can dig';
    if (!this.g.craters.at(u.x, u.y)) return 'Stand in a crater to blast a tunnel'; const q = this.tunnelFrom(u, Number.isFinite(a) ? a : undefined, true);
    if (!q) return 'No room for a tunnel that way: turn a little'; if (p.points < OV_TUNNEL.cost) return `A tunnel costs ${OV_TUNNEL.cost} ★ (you have ${p.points})`;
    if (!this.g.tunnels.dig(q)) return 'All the tunnels are in use'; p.points -= OV_TUNNEL.cost; this.say(`⛏ ${this.nameOf(p)} blasted a tunnel`); return '';
  }
  stationNear(at: Vec): { id: string; x: number; y: number } | null {
    let best: { id: string; x: number; y: number } | null = null, bd = this.px(RND.reachM);
    for (const s of this.stations) { const d = this.stDist(s, at); if (d <= bd) { bd = d; best = s; } }
    return best;
  }
  /** Distance to a station (a gate: to its barrier line, so a wide gate works from anywhere along it). */
  stDist(s: { id: string; x: number; y: number }, at: Vec) {
    const gt = s.id.startsWith('g_') ? OV_GATES.find((x) => x.id === s.id) : undefined; if (!gt) return dist(s, at);
    const [ax, ay] = gt.a, ux = gt.b[0] - ax, uy = gt.b[1] - ay, t = Math.max(0, Math.min(1, ((at.x - ax) * ux + (at.y - ay) * uy) / (ux * ux + uy * uy || 1)));
    return Math.hypot(at.x - ax - ux * t, at.y - ay - uy * t);
  }
  /** Label for a station as the LOCAL player sees it (first-person sign + prompt). */
  stationLabel(id: string) {
    const st = ovStation(id), p = this.me; if (!st) return undefined;
    const c = p ? this.stationCost(p, st) : st.cost;
    if (st.id === OV_TUNNEL.id) { const u = p?.unit, fits = !!u && !!this.tunnelFrom(u); return { kind: st.kind, name: `${st.icon} ${st.name}`, icon: st.icon, color: st.color, blurb: fits ? st.blurb : 'no room this way: turn', cost: fits ? c : Infinity, price: `${c} ★` }; }
    return { kind: st.kind, name: `${st.icon} ${st.name}`, icon: st.icon, color: st.color, blurb: st.blurb, cost: c, price: st.kind === 'drop' ? `OPEN · ${Math.max(0, Math.ceil(this.drop?.t ?? 0))}s` : st.kind === 'gear' ? 'FREE' : isFinite(c) ? `${c.toLocaleString()} ★` : st.kind === 'forge' ? 'MAX' : 'OWNED' };
  }
  /** The station the local survivor stands at (for the prompt), if any. */
  myStation() { const u = this.me?.role === 'survivor' ? this.me.unit : null; const s = u?.alive ? this.stationNear(u) : null; return s ? (s.id === OV_GEAR.id && u!.data.vehicle ? null : s) : u?.alive && this.phase === 'live' && (this.tunnelFrom(u) || this.tunnelTurn(u)) ? { id: OV_TUNNEL.id, x: u.x, y: u.y } : null; }
  /** Players who lost their connection (host): what they steered goes back to the AI, and they don't hold the boss slot. */
  private gone = new Set<number>();
  playerLeft(pid: number) {
    const p = this.player(pid); if (!p) return; this.gone.add(pid);
    for (const o of [p.unit, p.enemy]) if (o) { o.manual = null; o.possessedBy = -1; } if (p.unit) p.unit.holdFire = false;
    if (p.unit) p.unit.squad.manual = false;
    if (p.role === 'turning') p.mon = '';
  }
  /** A player is back, or a friend came in while the match runs: they pick a unit and land beside the team. */
  playerBack(pid: number) {
    this.gone.delete(pid); if (this.player(pid) || !this.host) return;
    if (this.players.filter((q) => !q.hive).length >= MAX_TEAM) this.dropBot();
    const p = this.newPlayer(pid, false), on = this.humans().filter((h) => h.role !== 'pick');
    // half of what the others have earned on average, so they can buy something too
    if (this.phase === 'live' && on.length) p.points = Math.round(on.reduce((s, h) => s + h.earned, 0) / on.length / 2);
    this.players.push(p); if (this.phase === 'live') this.say(`${this.nameOf(p)} is joining the team`);
  }
  /** A full team makes room for a person: the AI squadmate worst off leaves. */
  private dropBot() {
    const worth = (p: OvPlayer) => (p.role === 'survivor' ? 2 : p.role === 'down' ? 1 : 0), b = this.players.filter((p) => p.bot && !p.hive).sort((x, y) => worth(x) - worth(y) || y.pid - x.pid)[0]; if (!b) return;
    if (b.unit) for (const u of b.unit.squad.units) u.alive = false;
    if (b.enemy) b.enemy.alive = false;
    this.players = this.players.filter((p) => p !== b); this.say(`${this.nameOf(b)} makes room`);
  }
  /** Where someone joining a running match lands: beside a survivor on foot, a person first. */
  private joinSpot(): Vec {
    const sv = this.survivors().filter((p) => p.unit?.alive), u = (sv.find((p) => !p.bot) ?? sv[0])?.unit, r = this.px(2.5);
    return this.landNear(u ? { x: u.x + r, y: u.y } : { x: this.g.map.rally?.[0] ?? this.g.hq.x, y: this.g.map.rally?.[1] ?? this.g.hq.y });
  }
  /** t197: the others who are (or are about to rise as) a boss. t242, t248: an AI never takes the place from a person, so people only see people. */
  bossesBut(p: OvPlayer) { return this.players.filter((q) => q !== p && (p.bot || !q.bot) && !this.gone.has(q.pid) && (q.role === 'turned' || q.role === 'turning' || (q.role === 'pick' && q.side === 'hive')) && !!q.mon && !!ovMonster(q.mon).boss); }
  /** t248: why this player can't be a boss right now ('' = they can). People share DOWN.bosses places; an AI wants the hive without any. */
  bossFull(p: OvPlayer): string {
    const L = this.bossesBut(p); if (L.length < (p.bot ? 1 : DOWN.bosses)) return '';
    return `Boss places are full: ${L.map((q) => this.nameOf(q)).join(' and ')}. One opens when a boss falls`;
  }
  /** How far (px) a unit can stand from a body and still revive. */
  private reviveReach(u: Unit) { return this.px(DOWN.reviveM + (u.data.vehicle ? this.unitBody(u) : 0)); }
  /** The downed ally a unit stands at, if any (nearest first). */
  downedNear(u: Unit | null | undefined): OvPlayer | null {
    if (!u?.alive) return null;
    let best: OvPlayer | null = null, bd = this.reviveReach(u);
    for (const q of this.players) if (q.role === 'down') { const dd = Math.hypot(q.bodyX - u.x, q.bodyY - u.y); if (dd <= bd) { bd = dd; best = q; } }
    return best;
  }
  /** The downed ally the local survivor stands at (prompt / USE button). */
  myDowned() { return this.phase === 'live' && this.me?.role === 'survivor' ? this.downedNear(this.me.unit) : null; }
  startRevive(p: OvPlayer, pid: number): string {
    const q = this.player(pid), u = p.unit;
    if (this.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can revive';
    if (!q || q.role !== 'down') return 'Nobody to revive here';
    if (Math.hypot(q.bodyX - u.x, q.bodyY - u.y) > this.reviveReach(u) * 1.2) return `Get closer to ${this.nameOf(q)}`;
    if (q.reviver >= 0 && q.reviver !== p.pid) return `${this.nameOf(this.player(q.reviver)!)} is already on it`;
    if (this.players.some((o) => o !== q && o.reviver === p.pid)) return 'You are already reviving someone';
    q.reviver = p.pid; return '';
  }
  /** Revives run on their own while the reviver stays by the body; walking off (or falling) drops the progress. */
  private stepRevives(dt: number) {
    for (const q of this.downed()) {
      if (q.reviver < 0) continue;
      const p = this.player(q.reviver), u = p?.unit;
      if (!p || p.role !== 'survivor' || !u?.alive || Math.hypot(q.bodyX - u.x, q.bodyY - u.y) > this.reviveReach(u) * 1.2) { q.reviver = -1; q.reviveK = 0; continue; }
      q.reviveK += dt / DOWN.reviveT;
      if (q.reviveK >= 1) this.revive(q, p);
    }
  }
  private revive(q: OvPlayer, by: OvPlayer) {
    const g = this.g, at = { x: q.bodyX, y: q.bodyY };
    q.reviveK = 0; q.reviver = -1; q.hurtT = 0;
    this.spawnSurvivor(q, this.landNear(at)); this.applyPerks(q);
    const u = q.unit!; u.dropT = 0; u.resyncTier(g); u.health.hp = Math.max(1, u.health.max * DOWN.hp);
    for (const e of this.mobs) if (e.alive && dist(e, at) < this.px(6)) { e.ov.biteCd = Math.max(e.ov.biteCd, 1.5); e.ov.dashT = 0; } // a breath before the next bite
    by.points += DOWN.pts; by.earned += DOWN.pts; by.revives = (by.revives ?? 0) + 1; this.medals.revived(by);
    g.fx({ kind: 'ring', x: at.x, y: at.y, r: 70, color: '#9ff7b0', dur: 0.7 }); g.sfx('ability', at.x, at.y);
    this.say(`🩹 ${this.nameOf(by)} revived ${this.nameOf(q)}`);
  }
  /** Local F / gamepad Y: revive the ally or buy at the station you stand at. true = there was one (the key is used). */
  interact(): boolean {
    const q = this.myDowned();
    if (q) {
      if (q.reviver === this.localPid) return true;
      const why = this.actLocal('revive', { pid: q.pid });
      if (why) { this.g.toast(why, '#ff8a7a'); this.g.sfx('error'); }
      return true;
    }
    const st = this.myStation(); if (!st) return false;
    if (st.id === OV_GEAR.id) { this.onGear?.(); return true; }
    const why = st.id === OV_TUNNEL.id ? this.actLocal('tunnel', { a: Math.round((this.me!.unit!.manual?.aim ?? 0) * 1000) / 1000 }) : this.actLocal('buy', { id: st.id });
    if (why) { this.g.toast(why, '#ff8a7a'); this.g.sfx('error'); }
    return true;
  }
  /** Hive Rounds: buy a perk / forge / cache roll at a station the survivor stands next to. */
  buy(p: OvPlayer, id: string): string {
    if (id === OV_GEAR.id) return 'Choose a character';
    const st = ovStation(id), at = this.stations.find((s) => s.id === id), u = p.unit;
    if (!st || !at) return 'Unknown station';
    if (this.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can buy';
    if (this.stDist(at, u) > this.px(RND.reachM) * 1.5) return `Walk up to the ${st.name}`;
    const cost = this.stationCost(p, st);
    if (!isFinite(cost)) return st.kind === 'gate' ? `The ${st.name} is already open` : st.kind === 'forge' ? 'Your weapon is fully forged' : `You already have ${st.name}`;
    if (p.points < cost) return `${st.name} costs ${cost} ★ (you have ${p.points})`;
    p.points -= cost;
    const who = this.nameOf(p);
    if (st.kind === 'drop') { this.openDrop(p, at); return ''; }
    if (st.kind === 'gate') { this.openGate(st.id); this.say(`${who} opened the ${st.name}`); this.g.fx({ kind: 'dust', x: at.x, y: at.y, r: 40, color: '#e8d8b0', dur: 0.6 }); return ''; }
    if (st.kind === 'perk') { p.perks.push(st.id); this.say(`${who} drank ${st.icon} ${st.name}`); }
    else if (st.kind === 'forge') { p.forge++; this.say(`${who} reforged their weapon — ×${FORGE.mul[p.forge]} damage`); }
    else this.say(`${who} opened the Hive Cache: ${this.rollCache(p)}`);
    this.applyPerks(p);
    this.g.fx({ kind: 'ring', x: at.x, y: at.y, r: 40, color: st.color, dur: 0.5 }); this.g.sfx('ability', at.x, at.y);
    return '';
  }
  /** t131: a gate opens for everyone: its barrier goes, its zone's bug spawns join the director. */
  openGate(id: string) {
    const gt = OV_GATES.find((x) => x.id === id); if (!gt || this.gatesOpen.includes(id)) return;
    this.gatesOpen.push(id); this.zones.add(gt.opens);
    this.stations = this.stations.filter((s) => s.id !== id);
  }
  /** t209: you can jump down off the walls past a closed gate. The gate stays shut (it is the way back up), but the hive comes in
   *  wherever you landed: that zone's spawn points open. */
  private stepZones() {
    const L = this.layout; if (!L?.zoneOf || !hasFine(this.g.map)) return; const R = roofOf(this.g.map); // over the sally port the ground is the tunnel's
    for (const p of this.survivors()) {
      const u = p.unit; if (!u?.alive || u.dropT > 0 || (R && inRoof(R, u.x, u.y))) continue; const z = L.zoneOf(u.x, u.y, floorH(this.g.map, u.x, u.y));
      if (z && L.spawns[z] && !this.zones.has(z)) { this.zones.add(z); this.say(`${this.nameOf(p)} jumped the wall: the hive comes in there too`); }
    }
  }
  /** Closed gates on this map (first-person barriers). */
  closedGates(): OvGate[] { return this.layout ? this.layout.gates.filter((id) => !this.gatesOpen.includes(id)).map((id) => OV_GATES.find((x) => x.id === id)!).filter(Boolean) : []; }
  /** Would a survivor's step p -> q run into a closed gate? */
  gateBlocks(px: number, py: number, qx: number, qy: number): boolean {
    if (!this.layout || this.phase !== 'live') return false;
    const pad = this.px(0.45);
    return this.closedGates().some((gt) => crossesGate(gt, px, py, qx, qy, pad));
  }
  private rollCache(p: OvPlayer): string {
    const missing = OV_PERKS.filter((k) => !p.perks.includes(k)), r = Math.random();
    if (r < 0.3 && missing.length) { const k = missing[Math.floor(Math.random() * missing.length)]; p.perks.push(k); const st = ovStation(k)!; return `${st.icon} ${st.name}!`; }
    if (r < 0.6) { p.furyT = PERK_FX.furyDur; return `🔥 Fury — double damage for ${PERK_FX.furyDur}s!`; }
    if (r < 0.85) { const u = p.unit; if (u) u.health.heal(u.health.max); const n = this.stationPrice(750); p.points += n; p.earned += n; return `❤ full heal + ${n} ★`; }
    return 'empty… it just hisses at you';
  }
  /** Perks / forge / Fury -> unit multipliers (re-applied every step; vehicles swap stats). */
  applyPerks(p: OvPlayer) {
    const u = p.unit; if (!u) return;
    const ou = OV_UNITS.find((x) => x.id === u.data.id);
    if (ou) u.hpMul = (ou.hp / u.data.tiers[0].stats.maxHp) * (p.perks.includes('ironhide') ? PERK_FX.ironhide : 1);
    u.pkRate = p.perks.includes('quickhand') ? PERK_FX.quickhand : 1;
    u.pkSpeed = (p.perks.includes('fleetfoot') ? PERK_FX.fleetfoot : 1) * (ou?.pace ?? 1);
    u.pkDmg = (FORGE.mul[p.forge] ?? 1) * (p.furyT > 0 ? PERK_FX.fury : 1) * (this.medals.reconT > 0 ? STREAK.recon.dmg : 1);
    // survival perks (src/fps/perks.ts) stack on top
    const fx = perkFx(p.fp); u.hpMul *= fx.hp; u.pkDmg *= fx.dmg; u.pkSpeed *= fx.speed; u.pkAp = fx.ap; u.pkCrit = fx.crit;
    u.pkSwing = fx.swing; u.pkPierce = fx.pierce && fpArm(u.data.tiers[0]) ? 1 : 0; if (ovShield(u.data.id)) this.g.melee.setShield(u, fx.shield);
  }
  /** Hive Rounds: points for every hit a survivor lands (rate-limited per bug). */
  onHit(e: Enemy, src: unknown, hit?: HitOpts) {
    if (this.host && this.phase === 'live' && src instanceof Unit) perkOnHit(this, e, src, hit); // incendiary / cryo ammo
    if (!this.hiveRounds || !this.host || this.phase !== 'live' || !(src instanceof Unit)) return;
    const p = this.player(src.squad.owner); if (!p || p.role !== 'survivor') return;
    const o = e.ov as Enemy['ov'] & { ptT?: number };
    if (o.ptT != null && this.g.time - o.ptT < RND.hitEvery) return;
    o.ptT = this.g.time; this.earn(RND.hitPts);
  }
  /** Can the local survivor afford / reach a tower spot (placement ghost colour). */
  placeOk(id: string, at: Vec): boolean {
    const p = this.me, it = OV_SHOP.find((s) => s.id === id), u = p?.unit;
    return !!p && !!it && p.role === 'survivor' && p.points >= this.shopCost(it) && !!u && u.alive;
  }
  /** Why `p` can't build `id` at `at` ('' = it can), and the snapped spot. No side effects: the first-person build
   *  preview and the real placement share it, so the ghost's colour never disagrees with the result. */
  placeCheck(p: OvPlayer, id: string, at: Vec): { why: string; spot: ReturnType<Game['placementSpot']>; cost: number } {
    const it = OV_SHOP.find((s) => s.id === id), cost = it ? this.shopCost(it) : 0, no = (why: string) => ({ why, spot: null, cost });
    if (!it) return no('Not in the Overrun shop');
    if (this.phase !== 'live') return no('Wait for the match to start');
    if (p.role !== 'survivor' || !p.unit?.alive) return no('Only survivors can place towers');
    if (p.points < cost) return no(`Need ${cost} ★ (have ${p.points})`);
    const g = this.g, spot = g.placementSpot(id, at);
    return spot ? { why: '', spot, cost } : no((!g.gridKind(id) && g.spotWhy(id, Math.round(at.x), Math.round(at.y))) || "Can't build there");
  }
  // ---- t193: upgrade / sell your own towers for ★ (first person: src/fps/towerMenu.ts)
  /** ★ for an upgrade of a shop tower: priced like in tower defence, in proportion to its shop price. */
  private stepStars(t: Tower, credits: number): number {
    const it = OV_SHOP.find((s) => s.id === t.data.id); if (!it) return Infinity;
    return Math.max(10, Math.round((credits / t.data.tiers[0].cost) * it.cost / 10) * 10) * (this.shopCost(it) / it.cost);
  }
  /** ★ for the next step of path `p` (none given = the one an AI would take); Infinity = shut. */
  towerUpCost(t: Tower, p: number | null = t.plan) { return p == null || !t.canUp(p) ? Infinity : this.stepStars(t, stepAt(t.data.id, p, t.up[p])!.cost); }
  /** Selling gives back half of what the tower and its upgrades cost. */
  towerSell(t: Tower) { const it = OV_SHOP.find((s) => s.id === t.data.id); return it ? Math.floor((this.shopCost(it) + ownedSteps(t.data.id, t.up).reduce((a, s) => a + this.stepStars(t, s.cost), 0)) / 2) : 0; }
  private manageTower(p: OvPlayer, a: 'upgrade' | 'sell', uid: number, path: number | null): string {
    const g = this.g, t = g.towers.find((x) => x.uid === uid), u = p.unit;
    if (this.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can manage towers';
    if (!t?.alive || t.disabled) return 'That tower is gone';
    if (t.owner !== p.pid) return 'Not your tower';
    if (dist(t, u) - g.towerRadius(t.data.id) > this.px(10)) return 'Get closer to the tower';
    if (a === 'sell') {
      const back = this.towerSell(t); g.grid.releaseOwner(t); t.remove(); g.towers = g.towers.filter((x) => x !== t); g.losVer++;
      p.points += back; p.towers = Math.max(0, p.towers - 1);
      g.fx({ kind: 'dust', x: t.x, y: t.y + 16, r: 26, color: '#e8d8b0', dur: 0.4 }); g.sfx('command', t.x, t.y);
      return '';
    }
    const p2 = path ?? t.plan, cost = this.towerUpCost(t, p2);
    if (!t.open.length) return 'Already fully upgraded';
    if (p2 == null || !isFinite(cost)) return 'That path is closed: one path to the end, a second one up to step 2';
    if (p.points < cost) return `Need ${cost} ★ (have ${p.points})`;
    p.points -= cost; t.raise(g, p2); g.sfx('upgrade', t.x, t.y);
    return '';
  }
  place(p: OvPlayer, id: string, at: Vec): string {
    const g = this.g, chk = this.placeCheck(p, id, at), s = chk.spot, cost = chk.cost;
    if (chk.why || !s) return chk.why || "Can't build there";
    const t = new Tower(towerById(id), { ...g.grid.worldToCell({ x: s.x ?? at.x, y: s.y ?? at.y }), x: s.x, y: s.y }, g);
    t.owner = p.pid; g.occupyTower(t); g.towers.push(t); g.losVer++;
    p.points -= cost; p.towers++;
    g.fx({ kind: 'dust', x: t.x, y: t.y + 16, r: 26, color: '#e8d8b0', dur: 0.4 }); g.sfx('command', t.x, t.y);
    g.stats.built = (g.stats.built ?? 0) + 1;
    return '';
  }

  // ------------------------------------------------------------------ match flow
  private beginLive(fill = true) {
    const g = this.g, L = this.layout, base = this.rounds && g.map.id === 'morro' ? [1380, 1560] : L ? L.start : g.map.rally ?? [g.map.hq[0] - 300, g.map.hq[1]];
    // El Morro's rally point is at the foot of a 4 m wall: a team spawned around it came out on both levels, a walk round the
    // fort apart, and the AI squadmates never got to you. Timed matches start on the open terrace just above it.
    const from = !L && !this.rounds && g.map.id === 'morro' ? [2280, 1662] : base;
    if (this.host && fill) this.fillTeam();
    const team = this.players.filter((p) => p.cls && p.side !== 'hive');
    team.forEach((p, i) => {
      const a = (i / Math.max(1, team.length)) * Math.PI * 2, r = team.length > 1 ? this.px(L ? 2.5 : 3.5) : 0;
      const at = this.landNear({ x: from[0] + Math.cos(a) * r, y: from[1] + Math.sin(a) * r });
      this.spawnSurvivor(p, at);
    });
    // t80: everyone deploys on foot (or in their picked class); parked Raider Buggies + a Bulwark Scorpion wait by the spawn (F to enter)
    if (this.host && !L) [['warthog', -150, 70], ['scorpion', 160, 110], ['warthog', 40, -170]].forEach(([k, dx, dy], i) => {
      const at = this.landNear({ x: base[0] + (dx as number), y: base[1] + (dy as number) });
      if (!g.parked.some((p) => dist(p, at) < 60)) g.park(k as string, at.x, at.y, i * 1.7);
    });
    if (this.host) this.spawnHelper(from[0], from[1]);
    this.phase = 'live'; this.spawnT = 5;
    for (const p of this.players) if (p.side === 'hive') { this.joinHive(p); if (p.bot && this.host) this.botTurn(p); }
    this.players.filter((p) => p.hive).forEach((p, i) => { p.role = 'turning'; p.mon = ''; p.bossWait = false; p.respawnT = HIVE_AI.first + i * HIVE_AI.gap; if (this.host) this.botTurn(p); });
    if (this.rounds) { this.rounds.start(this.me!.unit!); this.placeGear({ x: from[0], y: from[1] }); return; }
    if (this.hiveRounds) {
      this.stations = L
        ? [...Object.entries(L.stations).map(([id, [x, y]]) => ({ id, ...this.landNear({ x, y }) })),
           ...L.gates.map((id) => { const [x, y] = gateMid(OV_GATES.find((gt) => gt.id === id)!); return { id, x, y }; })]
        : OV_STATIONS.map((st) => ({ id: st.id, ...this.landNear({ x: base[0] + st.dx, y: base[1] + st.dy }) }));
      this.placeGear({ x: from[0], y: from[1] }); this.restT = RND.firstRest; this.round = 0;
      g.toast('Hive Rounds — hold out as long as you can!', '#ffd84a');
      return;
    }
    { const at = OV_LAYOUTS[g.map.id]?.stations; this.stations = OV_STATIONS.map((st) => ({ id: st.id, ...this.landNear(at?.[st.id] ? { x: at[st.id][0], y: at[st.id][1] } : { x: base[0] + st.dx, y: base[1] + st.dy }) })); } // t302
    this.placeGear({ x: from[0], y: from[1] });
    if (this.endless) g.toast('Overrun — no time limit: hold out as long as you can!', '#ffd84a');
    else g.toast(`Overrun — survive ${Math.round(this.total / 60)} minutes!`, '#ffd84a');
  }
  /** The perks a class comes with, beside the ones you bought. */
  private giveKit(p: OvPlayer) {
    p.fp = p.fp.filter((k) => !p.kit?.includes(k)); p.kit = (ovUnit(p.cls).perks ?? []).filter((k) => !p.fp.includes(k)); p.fp.push(...p.kit);
  }
  /** t224: the characters you can change into here. */
  gearChoices() { return OV_UNITS.filter((u) => !u.vehicle); }
  /** t224: opens the character menu in first person (set by the first-person view). */
  onGear: (() => void) | null = null;
  /** Why the character menu is shut for this player right now ('' = open). */
  gearWhy(p: OvPlayer): string {
    const u = p.unit, at = this.stations.find((s) => s.id === OV_GEAR.id);
    if (this.phase !== 'live' || p.role !== 'survivor' || !u?.alive) return 'Only survivors can change character';
    if (u.data.vehicle) return 'Step out of the vehicle first';
    return !at || dist(at, u) > this.px(RND.reachM) * 1.5 ? `Walk up to the ${OV_GEAR.name}` : '';
  }
  /** t224: change character on the spot: same body on the map, same ★, towers, bought perks and share of health. */
  private changeClass(p: OvPlayer, id: string): string {
    const why = this.gearWhy(p); if (why) return why;
    if (!this.gearChoices().some((x) => x.id === id)) return 'unknown unit';
    if (p.cls === id) return `You already are the ${ovUnit(id).name}`;
    const g = this.g, u = p.unit!, frac = u.health.frac, ou = ovUnit(id);
    if (ovShield(u.data.id) && u.mel?.max) p.shieldK = u.mel.hp / u.mel.max;
    u.sword = false; u.mel = null;
    p.cls = id; if (!this.rounds) this.giveKit(p);
    g.swapData(u, { ...unitById(id), squadSize: 1 }); u.armorMax = ou.armor; u.ovDmg = ou.dmg;
    this.applyPerks(p); if (ovShield(id)) g.melee.setLeft(u, p.shieldK ?? 1);
    u.resyncTier(g); u.health.hp = Math.max(1, u.health.max * frac); u.cooldown = Math.max(u.cooldown, 0.5);
    this.say(`🧰 ${this.nameOf(p)} is now the ${ou.name}`); g.fx({ kind: 'ring', x: u.x, y: u.y, r: 40, color: OV_GEAR.color, dur: 0.5 }); g.sfx('ability', u.x, u.y);
    return '';
  }
  /** Could someone walk straight from a to b? (steps, walls, water) */
  clearWalk(a: Vec, b: Vec) {
    const n = Math.ceil(dist(a, b) / this.px(0.45)), g = this.g; let x = a.x, y = a.y;
    for (let i = 1; i <= n; i++) {
      const nx = a.x + (b.x - a.x) * i / n, ny = a.y + (b.y - a.y) * i / n;
      if (Math.abs(standH(g.map, nx, ny) - standH(g.map, x, y)) > 0.95 || !g.walkable(nx, ny, x, y) || !g.grid.isLandAt(nx, ny)) return false;
      x = nx; y = ny;
    }
    return true;
  }
  /** The gear station: a few steps from where the team starts, in the open and clear of the other stations and racks. */
  private placeGear(from: Vec) {
    const o = this.landNear(from), busy = [...this.stations, ...(this.rounds?.racks ?? [])], flat = (q: Vec) => Math.abs(standH(this.g.map, q.x, q.y) - standH(this.g.map, o.x, o.y)) < 0.8;
    let at: Vec | null = null;
    for (const m of [7, 9, 5.5, 12, 4]) for (let i = 0; i < 16 && !at; i++) { const a = 0.6 + i * 2.4, q = { x: o.x + Math.cos(a) * this.px(m), y: o.y + Math.sin(a) * this.px(m) }; if (flat(q) && this.clearWalk(o, q) && !busy.some((s) => dist(s, q) < this.px(6))) at = q; }
    at ??= o; this.stations.push({ id: OV_GEAR.id, x: at.x, y: at.y });
  }
  private spawnSurvivor(p: OvPlayer, at: Vec) {
    const g = this.g, d = { ...unitById(p.cls), squadSize: 1 };
    const prev = g.actingPid; g.actingPid = p.pid;
    if (!p.kitted) { p.kitted = true; if (!this.rounds) this.giveKit(p); } // t214: lighter classes come with perks of their own
    const sq: Squad = g.spawnSquad(d, at, false);
    g.actingPid = prev;
    sq.stance = 'aggressive';
    const u = sq.units[0], ou = ovUnit(p.cls); u.armorMax = ou.armor; u.ovDmg = ou.dmg; u.hpMul = ou.hp / d.tiers[0].stats.maxHp;
    p.unit = u; p.unitUid = u.uid; p.role = 'survivor'; if (!this.noSpawn) u.safeUntil = g.time + SAFE_S;
  }
  /** t257: the team's Farmhand: unhurt and unhunted, it stays close behind and mends the towers around you. */
  helper: Unit | null = null; private helperT = 0;
  private spawnHelper(x: number, y: number) {
    const at = this.landNear({ x: x - this.px(HELPER.followM), y: y + this.px(1.5) }), sq = this.g.spawnSquad(unitById('farmhand'), at, false);
    this.helper = sq.units[0]; sq.owner = this.humans()[0]?.pid ?? 0;
  }
  private stepHelper(dt: number) {
    const u = this.helper; if (!u?.alive || (this.helperT -= dt) > 0) return; this.helperT = 0.4;
    const team = this.survivors().filter((p) => p.unit?.alive), lead = team.find((p) => !p.bot)?.unit ?? team[0]?.unit; if (!lead) return;
    const w = u as WorkerUnit, far = (q: Vec) => dist(q, lead) > this.px(HELPER.workM);
    if (w.task?.kind === 'repair' && far(w.task.tower)) w.task = null;
    const hurt = this.g.towers.filter((t) => t.alive && !t.disabled && t.health.frac < 0.98 && !far(t)).sort((a, b) => dist(a, u) - dist(b, u)), to = hurt.find((t) => this.clearWalk(u, t)) ?? hurt[0] ?? null;
    if (to && w.task?.kind !== 'repair') w.task = { kind: 'repair', tower: to }; else if (!to) w.task = null;
    // it walks where it can and is simply there again when a wall or a long run left it behind
    const back = (lead.manual?.aim ?? 0) + Math.PI * 0.8, spot = to ?? { x: lead.x + Math.cos(back) * this.px(HELPER.followM), y: lead.y + Math.sin(back) * this.px(HELPER.followM) };
    const d = dist(u, spot); if (d > this.px(HELPER.hopM) || (d > this.px(2.5) && !this.clearWalk(u, spot))) { const at = this.landNear(to ? { x: to.x + this.px(1.4), y: to.y + this.px(1.4) } : spot); if (dist(at, u) > this.px(2)) { u.x = at.x; u.y = at.y; this.g.fx({ kind: 'dust', x: at.x, y: at.y, r: 14, color: '#b8d88a', dur: 0.35 }); } }
    u.squad.rally = { x: to ? u.x : spot.x, y: to ? u.y : spot.y };
  }
  /** t80: a survivor climbed into (on) a parked vehicle — use that vehicle's Overrun armour / damage / HP (restored on exit). */
  vehicleSwap(u: Unit, on: boolean) {
    if (!on) return;
    const ou = ovUnit(u.data.id); u.armorMax = ou.armor; u.ovDmg = ou.dmg; u.hpMul = ou.hp / u.data.tiers[0].stats.maxHp;
  }
  /** The nearest walkable dry spot to p (spiral search). */
  landNear(p: Vec): Vec {
    const g = this.g;
    for (let r = 0; r < 900; r += 24) for (let k = 0; k < Math.max(1, r / 6); k++) {
      const a = (k / Math.max(1, r / 6)) * Math.PI * 2, q = { x: p.x + Math.cos(a) * r, y: p.y + Math.sin(a) * r };
      if (g.walkable(q.x, q.y) && g.grid.isLandAt(q.x, q.y)) return q;
    }
    return p;
  }
  /** A monster spawn point: dry land 380-720 px from the team, never close to any survivor. */
  spawnPoint(): Vec {
    const g = this.g, sv = this.survivors().map((p) => p.unit).filter((u): u is Unit => !!u?.alive);
    if (this.layout) { // t131: one of the open zones' spawn points — not on top of anyone, preferably within earshot
      const pts = [...this.zones].flatMap((z) => this.layout!.spawns[z] ?? []).map(([x, y]) => ({ x, y }));
      const near = (q: Vec) => sv.length ? Math.min(...sv.map((u) => dist(u, q))) : this.px(30);
      const ok = pts.filter((q) => near(q) >= this.px(9)), close = ok.filter((q) => near(q) <= this.px(75));
      const pool = close.length ? close : ok.length ? ok : pts;
      if (pool.length) { const q = pool[Math.floor(Math.random() * pool.length)]; return g.walkable(q.x, q.y) ? q : this.landNear(q); }
    }
    const c = sv.length ? { x: sv.reduce((s, u) => s + u.x, 0) / sv.length, y: sv.reduce((s, u) => s + u.y, 0) / sv.length } : { x: g.map.width / 2, y: g.map.height / 2 };
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, r = 380 + Math.random() * 340, q = { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r };
      if (!g.walkable(q.x, q.y) || !g.grid.isLandAt(q.x, q.y)) continue;
      if (i < 30 && this.flow?.ready && this.flow.dir(q.x, q.y) == null) continue; // t240: no way from there to the team
      if (sv.some((u) => dist(u, q) < 330)) continue;
      return q;
    }
    return this.landNear({ x: c.x + 500, y: c.y });
  }
  /** t230: balloons (see balloons.ts). */
  balloons = new Balloons(this); readonly wasps = new Wasps(this); /** t275 */ readonly dragons = new Dragons(this); /** t251 */ readonly nests = new Nests(this); /** t256 */ readonly uplink = new Uplink(this); raid = false; private colossusCame = false;
  private spawnFlock(at: Vec, prog: number, biteK: number, pay: number, max: number): number {
    const ids = flock(prog).slice(0, max); ids.forEach((id, i) => this.balloons.spawn(id, { x: at.x + Math.cos(i * 2.1) * this.px(1.6 * Math.sqrt(i)), y: at.y + Math.sin(i * 2.1) * this.px(1.6 * Math.sqrt(i)) }, 1, undefined, biteK, pay)); return ids.length;
  }
  private spawnColossus(hpMul: number) { this.balloons.spawn('moab', this.spawnPoint(), hpMul); this.say('🎈 A SKY COLOSSUS is drifting in. Bring it down before it reaches you!'); this.g.sfx('boss'); }
  /** A balloon ran into a survivor (host). */
  struck(e: Enemy, u: Unit, dmg: number) {
    const took = u.takeDamage(this.g, dmg, { x: e.x, y: e.y, k: 'blast', e }); if (took <= 0) return;
    const p = this.player(u.squad.owner); if (p) { p.hurtT = 0; this.medals.hurt(p); }
  }
  /** A layer came off: half its value, straight away (the last one pays as a kill). */
  layerPopped(e: Enemy, was: { id: string }) { if (this.mobs.has(e)) this.credit(e, (OV_POINTS[was.id] ?? 10) / 2 * (e.ov.pay ?? 1), true); }
  // ---- t246: dropships (game/rift.ts)
  /** A ship with `n` lancers for a survivor: it lands them in the open, close enough to be seen coming and shot at. */
  sendShip(n: number, biteK = 1, pay = 1): Enemy | null {
    const g = this.g, R = RIFT.ov, who = this.survivors().map((p) => p.unit).filter((u): u is Unit => !!u?.alive); if (!who.length || n < 1) return null;
    const u = who[Math.floor(Math.random() * who.length)]; let at: Vec | null = null;
    for (let i = 0; i < 50 && !at; i++) {
      const a = Math.random() * Math.PI * 2, r = this.px(R.nearM + Math.random() * (R.farM - R.nearM)), q = { x: u.x + Math.cos(a) * r, y: u.y + Math.sin(a) * r };
      if (q.x < 40 || q.y < 40 || q.x > g.map.width - 40 || q.y > g.map.height - 40 || !g.walkable(q.x, q.y) || !g.grid.isLandAt(q.x, q.y) || who.some((o) => dist(o, q) < this.px(10))) continue;
      if (this.layout?.zoneOf && !this.zones.has(this.layout.zoneOf(q.x, q.y, floorH(g.map, q.x, q.y)) ?? '')) continue; // behind a closed gate
      if (this.flow?.ready && !this.flow.clear(u.x, u.y, q.x, q.y) && this.flow.dir(q.x, q.y) == null) continue;
      at = q;
    }
    at ??= this.spawnPoint(); const sites: Vec[] = [];
    for (let i = 0; i < n; i++) { const a = i * 2.1; sites.push(i ? this.landNear({ x: at.x + Math.cos(a) * this.px(2.4), y: at.y + Math.sin(a) * this.px(2.4) }) : at); }
    this.say('🛸 Rift Carrier inbound: shoot it down before the doors open!');
    return g.rifts.launch(at, R.hp * (1 + 0.5 * this.prog) * (1 + R.hpMate * (this.crew() - 1)) * this.late, { ang: Math.atan2(at.y - u.y, at.x - u.x), aboard: n, sites, bite: biteK, pay });
  }
  /** It was shot down with `n` of them still aboard: the ship pays, and so does everyone in it. */
  shipDown(e: Enemy, n: number) {
    const per = (OV_POINTS[RIFT.troop] + (this.hiveRounds ? RND.killPts : 0)) * (this.g.rifts.of(e)?.pay ?? 1);
    this.credit(e, OV_POINTS[RIFT.ship] + Math.round(per * n)); this.say(n ? `💥 Dropship down with ${n} aboard!` : '💥 Dropship down!');
  }
  /** t231: how much bigger the horde is by now (and how much harder bosses are); team size counts too. */
  private grow() { return (this.hiveRounds ? Math.min(RND.growMax, 1 + RND.growPerRound * Math.max(0, this.round - 1)) : (1 + 0.5 * this.prog) * this.late); }
  private lostT = 0;
  private get horde() { return this.phoneHost ? HORDE.phone : HORDE.max; }
  phoneHost = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  /** t231: what `n` damage means to a survivor: only ordinary hive bugs hit at face value (no attacker given = something a boss or a turned player threw). */
  foeHit(n: number, e?: Enemy | null) { if (e && this.tamed(e)) return n * BOSS_AI.foe; return e && e.turnedBy < 0 && !e.ov.brute && !e.data.boss ? n : n * OV_FOE * (e && e.turnedBy >= 0 ? RISEN.dmg * (e.ov.hiveK ?? 1) : 1); }
  /** t299: a boss or brute with nobody but the computer behind it. */
  tamed(e: Enemy) { if (!e.data.boss && !e.ov.brute) return false; const p = e.turnedBy >= 0 ? this.player(e.turnedBy) : null; return !p || p.bot || this.gone.has(p.pid); }
  /** t299: the share of a survivor's full health that a big blow of `e` takes: 1 = all of it, 0 = they are still reeling from the last one. */
  blow(u: Unit, e?: Enemy | null): number { if (!e || !this.tamed(e)) return 1; const t = this.g.time; if (t - u.blowAt < BOSS_AI.gap && t >= u.blowAt) return 0; u.blowAt = t; return isLevi(e) ? BOSS_AI.foot : BOSS_AI.blow; }
  /** Seconds this match has been going. */
  get played() { return this.hiveRounds || this.endless ? this.elapsed : this.total - this.timeLeft; }
  spawnMob(id: string, at: Vec, hpMul: number, biteK = hpMul, pay = 1): Enemy {
    const g = this.g, e = g.spawnEnemy(id, 0, 0, 0, hpMul);
    e.hunt = true; e.x = at.x; e.y = at.y; e.ov.side = Math.random() < 0.5 ? 1 : -1;
    e.ov.spawnT = (ENEMIES[id].spawns?.every ?? 0) * 0.8;
    // Overrun uses OV_MONSTERS HP (`hp`: scavenger 80, hunter 140, …), not the 4–14 HP
    // tower-defense stats. Without this, a squadmate's SMG erased packs before
    // they could bite, and the player got no kills or points.
    const ov = OV_MONSTERS.find((m) => m.id === id) ?? OV_WILD.find((m) => m.id === id);
    const baseHp = isWasp(id) ? WASP.hp : isYoung(id) ? HUNT.hp[id] : id === 'worm_swarm' ? 240 : id === 'apiarist' ? 300 : id === 'mender' ? 260 : id === 'changa' ? 320 : id === RIFT.troop ? RIFT.ov.troopHp : id === MIRROR.id ? MIRROR.hp : ov ? ov.hp : Math.max(e.maxHp, 80);
    const hp = Math.round(baseHp * hpMul);
    e.maxHp = e.hp = hp; e.ov.hpK = hpMul; e.ov.biteK = biteK; e.ov.pay = pay; if (isBalloon(id)) { this.balloons.dress(e); e.ov.alt = standH(g.map, at.x, at.y) + 4; }
    if (SHIELD_OV[id]) e.shield = e.maxShield = Math.round(SHIELD_OV[id] * hpMul); // t255: made for guns, as the health is
    if (isWasp(id)) { e.ov.alt = standH(g.map, at.x, at.y) + 5; e.ov.abilCd = 2 + Math.random() * 3; }
    if (isYoung(id)) { e.ov.alt = standH(g.map, at.x, at.y) + 7; e.ov.abilCd = 1.5 + Math.random() * 2; } // t275
    this.mobs.add(e);
    return e;
  }
  /** t237: the hive's own bugs: what a boss or a player's monster hatched holds up neither a round nor the next spawns. */
  private get wildN() { let n = this.g.rifts.aboard; // t246: whoever is still in the air, too
    for (const e of this.mobs) if (e.ov.mother == null && !e.data.mirror) n++; return n; } // t270: no round waits for a player's double
  /** t190: whatever of the hive a Charmcap may turn; t235: Brutes, bosses, worms and balloons too, only never another player. */
  charmable(e: Enemy) { return this.mobs.has(e) && !e.manual && e.turnedBy < 0 && !e.data.vine && !e.data.nest && !e.data.mirror; }
  /** t190: a charmed bug leaves the hive: it stops counting towards the round and pays like a kill. */
  onCharmed(e: Enemy) {
    if (!this.mobs.delete(e)) return; e.ov.windup = undefined; this.powers.release(e); const pts = Math.max(1, Math.round(((OV_POINTS[e.data.id] ?? 10) + (this.hiveRounds ? RND.killPts : 0)) * (e.ov.pay ?? 1)));
    if (e === this.brute) { this.brute = null; e.charmT = CHARM_BOSS_S; this.credit(e, SURV.brutePts); this.say('🌀 The Hive Brute is on your side now!'); this.g.shake(10); return; }
    this.credit(e, e.isSplitChild ? Math.round(pts * 0.55) : pts); if (e.data.boss) this.say(`🌀 ${e.data.name} is on your side now!`);
  }
  /** t190: a charmed bug runs at the nearest hive bug within 30 m, else it follows the nearest survivor. */
  stepCharmed(g: Game, e: Enemy, dt: number) {
    const flies = e.data.air || e.ov.alt != null;
    let to: { x: number; y: number } | null = null, bd = this.px(30);
    for (const o of g.enemies) if (o.alive && (flies || !o.data.air)) { const dd = dist(o, e); if (dd < bd) { bd = dd; to = o; } }
    if (!to) {
      bd = Infinity; for (const u of g.prey) if (u.alive && u.dropT <= 0) { const dd = dist(u, e); if (dd < bd) { bd = dd; to = u; } }
      if (bd < this.px(4)) return;
    }
    if (!to) return;
    if (e.ov.alt != null) { this.balloons.glide(e, to, dt); return; }
    // around walls like the hive does: El Morro's navmesh, or the flow field (it leads to the survivors) elsewhere
    const nav = g.map.id === 'morro' ? morroNav() : null, f = this.flow;
    const routed = nav ? this.navHeading(g, e, to, nav, dt) : to instanceof Unit && f?.ready && !f.clear(e.x, e.y, to.x, to.y) ? f.dir(e.x, e.y) : null;
    e.ang = routed ?? Math.atan2(to.y - e.y, to.x - e.x);
    this.moveMonster(g, e, e.ang, e.data.speed * e.speedK * this.K * FP_MOB_SPEED * charmDash(e) * dt);
  }
  recycleMob(enemy: Enemy) {
    if (!this.mobs.delete(enemy)) return;
    enemy.alive = false;
  }
  /** Register a split child spawned mid-combat so round/wave counters never lose track. */
  registerSplitChild(e: Enemy, parent?: Enemy) {
    if (parent) this.mobs.delete(parent);
    this.mobs.add(e);
    if (this.hiveRounds) this.roundLeft = this.toSpawn + this.wildN;
  }
  /** t237: a monster passes between its player and the AI: a blow the one began is not finished by the other. */
  handOver(e: Enemy) { e.ov.windup = e.ov.windN = undefined; this.powers.release(e); }
  /** t240: the smoke burned a survivor. */
  choked(u: Unit) { const p = this.player(u.squad.owner); if (p) { p.hurtT = 0; this.medals.hurt(p); } }
  private spawnTurned(p: OvPlayer) {
    const g = this.g, m = ovMonster(p.mon || 'hunter'), at = this.spawnPoint();
    const e = g.spawnEnemy(m.id, 0, 0, 0, 1);
    e.hunt = true; e.turnedBy = p.pid; e.x = at.x; e.y = at.y;
    e.maxHp = e.hp = risenHp(m); e.ov.hpK = e.ov.biteK = 1;
    if (p.hive) { e.ov.hiveK = Math.min(1, HIVE_AI.weak + (1 - HIVE_AI.weak) * this.played / HIVE_AI.ramp); e.maxHp = e.hp = Math.round(e.maxHp * e.ov.hiveK); } // t242: the team needs time to arm itself
    if (m.fly) { e.ov.alt = standH(g.map, at.x, at.y) + 9; e.ov.vel = [0, 0, 0]; }
    if (m.boss) { e.shield = 0; e.shieldDown = true; e.armor = 0.15; } // a player's boss: a big health pool instead of the wave boss's plating
    if (m.boss && p.bot) { e.ov.abilCd = 3; e.ov.abil2Cd = 5; e.ov.abil3Cd = 9; } // t237: an AI's boss gives you a moment first
    p.enemy = e; p.enemyUid = e.uid; p.role = 'turned'; p.mon = m.id; if (!this.noSpawn) e.safeUntil = g.time + (p.hive ? HIVE_AI.safe : SAFE_S);
    g.fx({ kind: 'splat', x: at.x, y: at.y, r: 40, color: '#8fdc5a', dur: 0.6 });
    this.say(`${this.nameOf(p)} rises as a ${m.name}!`, true); if (m.boss) { g.sfx('boss'); this.say(BOSS_CALL[m.id] ?? `⚠ ${m.name}!`); }
  }
  private end(res: 'survivors' | 'turned') {
    const g = this.g; if (this.phase === 'done') return;
    this.phase = 'done'; this.result = res; this.medals.finish((this.rounds?.elapsed ?? (this.hiveRounds || this.endless ? this.elapsed : this.total - this.timeLeft)) / 60);
    if (res === 'survivors') g.win();
    else if (g.state === 'playing') { g.state = 'lost'; g.bus.emit('gameover', { won: false }); }
  }

  // ------------------------------------------------------------------ per step
  update(g: Game, dt: number) {
    // survivor HP scaling also on client mirrors (snapshot carries hp, not max)
    for (const u of g.units) if (u.alive && u.hpMul === 1) { const ou = OV_UNITS.find((x) => x.id === u.data.id); if (ou) { u.armorMax = ou.armor; u.ovDmg = ou.dmg; u.hpMul = ou.hp / u.data.tiers[0].stats.maxHp; } }
    if (this.host && this.phase === 'live') perkStep(this, dt);
    for (const p of this.players) if (p.role === 'survivor' && p.unit?.alive && (this.hiveRounds || p.furyT > 0 || p.unit.pkDmg !== 1 || p.fp.length || ovShield(p.cls) || ovUnit(p.cls).pace || this.medals.reconT > 0)) { if (this.host) p.furyT = Math.max(0, p.furyT - dt); this.applyPerks(p); } // t143: Fury from a supply drop in timed Overrun too
    if (this.phase === 'live') { this.powers.step(dt); this.medals.step(dt); }
    if (!this.rounds) this.fog.step(dt); // t291
    g.mirrors.screen(); // t270
    if (!this.host) return;
    if (this.phase === 'pick') {
      if (this.humans().length > 1) { this.pickT -= dt; if (this.pickT <= 0) { for (const h of this.humans()) if (!h.cls) h.cls = 'marine'; this.beginLive(); } }
      return;
    }
    if (this.phase !== 'live') return;
    for (const p of this.players) if (!p.bot && this.safeLeft(p) > 0) { const o = p.role === 'turned' ? p.enemy! : p.unit!; if (o.manual && !o.manual.load && !o.manual.auto) p.seenU = o.uid; else if (p.seenU !== o.uid && (p.waitT = (p.waitT ?? 0) + dt) < 20) o.safeUntil = g.time + SAFE_S; } else p.waitT = 0; // the ten seconds start once they can see
    this.stepFlow(g, dt); this.stepZones();
    this.stepPack(g, dt); this.stepHelper(dt);
    if (this.hiveRounds || this.endless) this.elapsed += dt; else if (!this.rounds) { this.timeLeft = Math.max(0, this.timeLeft - dt * this.uplink.rate()); this.uplink.step(dt); } // t256: an empty landing spot all but stops the clock
    const prog = this.prog;
    // ---- deaths & kills
    for (const e of [...this.mobs]) if (!e.alive) {
      this.mobs.delete(e);
      if (e.data.id === 'boss_worms') this.shed(e, KING.death);
      if (e.data.nest) this.nests.blown(e); // t251
      if (e.data.mirror) this.g.mirrors.broke(e); // t270
      if (e.data.id === 'moab') { this.balloons.spill(e); this.say('💥 The Sky Colossus is down!'); this.g.shake(12); }
      if (e === this.brute) { this.brute = null; this.say('💀 The Hive Brute is down!'); this.g.shake(10); }
      if (e.splitDone && !e.isSplitChild) continue; // split parent hands its kill points to its two children
      const rawPts = e.ov.brute ? SURV.brutePts : Math.max(1, Math.round(((OV_POINTS[e.data.id] ?? 10) + (this.hiveRounds ? RND.killPts : 0)) * (e.ov.pay ?? 1))); // t231: a bigger horde pays the same in all
      this.credit(e, e.isSplitChild ? Math.round(rawPts * 0.55) : rawPts);
    }
    for (const p of this.players) {
      if (p.role === 'survivor' && p.unit && !p.unit.alive) this.survivorDown(p);
      else if (p.role === 'turned' && p.enemy && !p.enemy.alive) {
        const boss = !!ovMonster(p.mon).boss; if (p.enemy.data.id === 'boss_worms') this.shed(p.enemy, KING.death);
        this.credit(p.enemy, boss ? OV_TURNED_BOSS_POINTS : OV_TURNED_POINTS);
        p.enemy = null; p.enemyUid = -1; p.role = 'turning'; p.bossWait = p.fellBoss = boss; p.respawnT = (boss ? DOWN.againBoss : DOWN.againMob) + (p.hive ? HIVE_AI.wait : 0); p.deaths++; p.falls++;
        this.say(`${this.nameOf(p)}'s ${ovMonster(p.mon).name} was killed`);
        if (boss && !p.bot && this.players.some((q) => q !== p && !q.bot && !this.gone.has(q.pid) && (q.role === 'turned' || q.role === 'turning'))) p.mon = ''; // t240: with others in the hive a boss is chosen anew: nobody keeps the place all match
        if (this.gone.has(p.pid)) p.mon = ''; else if (p.bot) this.botTurn(p);
      }
      else if (p.role === 'turning') { p.respawnT = Math.max(0, p.respawnT - dt); if (p.respawnT <= 0 && p.mon) this.spawnTurned(p); }
    }
    if (this.phase !== 'live') return;
    this.stepRevives(dt);
    // ---- survivor regen out of combat; the AI squadmates play their turn
    for (const p of this.survivors()) {
      const u = p.unit; if (!u?.alive) continue;
      p.hurtT += dt;
      if (p.hurtT > 4) u.health.heal(u.health.max * 0.04 * dt);
      if (u.manual) u.squad.rally = { x: u.x, y: u.y }; // released later -> hold where the player left it
    }
    (this.brains ??= new BotBrains(this)).step(dt); this.guards.step(dt);
    // ---- broken towers are gone for good in Overrun (no Farmhand to revive them)
    for (const t of [...g.towers]) if (t.alive && t.disabled) { g.grid.releaseOwner(t); t.remove(); g.towers = g.towers.filter((x) => x !== t); g.losVer++; const o = this.player(t.owner); if (o) o.towers = Math.max(0, o.towers - 1); g.fx({ kind: 'boom', x: t.x, y: t.y, r: 30, dur: 0.5 }); }
    g.mirrors.direct(dt); // t270
    // ---- win / lose
    if (!this.survivors().length) { this.end('turned'); return; }
    if (this.rounds) {
      if (!this.noSpawn && this.rounds.step(dt, (id, at, hp) => this.spawnMob(id, at, hp))) this.end('survivors');
      return;
    }
    if (!this.hiveRounds && this.left <= 0) { this.end('survivors'); return; }
    // ---- spawn director
    if (this.hiveRounds) { this.roundDirector(dt); return; }
    this.events(dt, prog); const fk = this.fog.kind;
    if (this.noSpawn) return;
    this.spawnT -= dt;
    const n = this.crew(), grow = this.grow() * (1 + 0.25 * (n - 1)), cap = Math.min(this.horde, Math.round((6 + 13 * prog) * (1 + 0.35 * (crowd(n) - 1)) * this.grow() * (this.surging ? SURV.surgeCap : 1) * this.g.dayMix.mob * (fk?.cap ?? 1))); // GMMG-48: more bugs by day, fewer at night
    if (this.spawnT <= 0) {
      this.spawnT = (3.0 - 1.8 * prog) / Math.sqrt(n) / grow * (this.surging ? SURV.surgeGap : 1) / this.g.dayMix.mob;
      if (this.wildN < cap) {
        const at = this.spawnPoint(), pay = 1 / grow;
        const ws = this.mixNow(prog), tot = ws.reduce((a, b) => a + b, 0);
        let r = Math.random() * tot, k = 0; while (k < ws.length - 1 && (r -= ws[k]) > 0) k++;
        let [id, , pack] = AI_MIX[k]; if (fk) { id = fk.id; pack = fk.pack; } else if ((isWasp(id) && this.waspsFull()) || (isYoung(id) && this.dragons.full(this.phoneHost)) || (id === RIFT.ship && !this.g.rifts.room)) { id = 'scavenger'; pack = 4; }
        if (id === 'balloons') this.spawnFlock(at, prog, grow, pay, cap - this.wildN);
        else if (id === RIFT.ship) this.sendShip(Math.min(pack, cap - this.wildN), grow, pay);
        else for (let i = 0; i < Math.min(pack, cap - this.wildN); i++) this.spawnMob(id, { x: at.x + (i % 2) * 18 - 9, y: at.y + Math.floor(i / 2) * 18 }, 1, grow, pay);
      }
    }
  }
  /** How likely each kind is right now: t289: Chupacabras come out at night, and not many at once. */
  private mixNow(prog: number) { let n = 0; for (const e of this.mobs) if (e.alive && e.data.prowler) n++; const dark = this.g.chupas.night && n < 2 + Math.floor((this.crew() - 1) / 2); return AI_MIX.map(([id, w]) => (id === 'chupacabra' && !dark ? 0 : w(prog))); }
  /** t143: the timed match's events: supply drops and hive surges (each surge from the 2nd, and the Final one, led by a Brute). */
  private events(dt: number, prog: number) {
    if (this.noEvents) return;
    if (this.fogHunt(dt)) return; // t302: no bosses and no surge while the fog stands
    // t237: bosses all through a match: every couple of minutes without a time limit, at set moments with one
    if (this.endless) { if (!this.noSpawn && (this.weaverCame ? (this.weaverT -= dt) <= 0 : this.elapsed >= ENDLESS.bossFirst)) { this.weaverCame = true; this.weaverT = ENDLESS.bossEvery; const k = this.dayBosses(1 + Math.floor(this.elapsed / ENDLESS.bossMore)); if (k) this.spawnBosses(k, prog); else this.weaverT = ENDLESS.bossEvery * 0.5; } }
    else if (!this.noSpawn) { let n = 0; while (this.bossStep < SURV.bossAt.length && prog >= SURV.bossAt[this.bossStep][0]) n = SURV.bossAt[this.bossStep++][1]; if (n) { const k = this.dayBosses(n); if (k) this.spawnBosses(k, prog); } }
    if (this.endless && !this.noSpawn && this.elapsed >= this.leviAt) { this.leviAt = this.elapsed + LEVI.every; this.spawnLeviathan(prog); } // t258
    if (!this.colossusCame && !this.noSpawn && prog >= RAID.bossAt) { this.colossusCame = true; this.spawnColossus((1 + 0.25 * (this.crew() - 1)) * this.late); }
    if (!this.noSpawn) this.nests.step(dt, this.left, this.final); // t251
    // supply drops
    if (this.drop) { this.drop.t -= dt; if (this.drop.t <= 0) { this.clearDrop(); this.say('📦 The hive took the supply drop'); } }
    else if ((this.dropT -= dt) <= 0) { this.dropT = SURV.dropEvery; if (this.left > 25) this.landDrop(prog); }
    // surges
    if (!this.final && this.left <= SURV.finalLen) {
      this.final = true; this.surgeLeft = 0; this.surgeN++;
      this.say('⚠ FINAL SURGE — hold on to the end!'); this.g.sfx('boss'); if (!this.noSpawn) this.spawnLeviathan(prog); // t258: it leads the last minute
    } else if (this.final) return;
    else if (this.surgeLeft > 0) {
      this.surgeLeft -= dt;
      if (this.surgeLeft <= 0) {
        this.surgeLeft = 0; this.surgesHeld++; this.medals.held(this.surgeAt, 60);
        for (const p of this.survivors()) { p.points += SURV.surgePts; p.earned += SURV.surgePts; }
        this.say(`Surge ${this.surgeN} held — +${SURV.surgePts} ★`);
      }
    } else if (this.left - SURV.surgeLen > SURV.finalLen + 15) {
      this.surgeT -= dt;
      if (!this.warned && this.surgeT <= SURV.surgeWarn) { this.warned = true; this.say('The hive is stirring…'); }
      if (this.surgeT <= 0) {
        this.surgeT = SURV.surgeEvery; this.warned = false; this.surgeN++; this.surgeLeft = SURV.surgeLen; this.surgeAt = this.g.time;
        this.say(`⚠ HIVE SURGE ${this.surgeN}!`); this.g.sfx('wave');
        if (this.surgeN >= SURV.bruteFrom) this.spawnBrute(prog);
      }
    }
  }
  /** t302: seconds into a match without a limit at which the next Fog Hunt rolls in; how long this one still lasts; how many there were. */
  private fogAt: number = HUNT_FOG.at; fogLeft = 0; private fogN = 0;
  /** t302: the Fog Hunt of a match without rounds: for a while one kind of bug comes out of a thick fog, then it lifts and the team gets its prize. */
  private fogHunt(dt: number): boolean {
    if (!this.endless) return false;
    if (this.fog.kind) {
      if ((this.fogLeft -= dt) > 0) return true;
      this.fogLeft = 0; this.fog.set(null); for (const p of this.team()) this.fogPerk(p); this.say('The fog lifts, and everybody on the team gets a perk'); return false;
    }
    if (this.noSpawn || this.surging || this.elapsed < this.fogAt) return false; if (this.elapsed > this.fogAt + 120) { this.fogAt += HUNT_FOG.again; return false; } // (put off too long: the next one then)
    const k = HUNT_FOG.kinds[this.fogN++ % HUNT_FOG.kinds.length]; this.fogAt = this.elapsed + HUNT_FOG.again; this.fogLeft = HUNT_FOG.lasts; this.spawnT = HUNT_FOG.first;
    this.fog.set(k.id); this.say(`🌫 FOG HUNT! ${k.name} are coming out of the fog. ${k.tip}`); return true;
  }
  /** t258: seconds into a match without a limit at which the next Leviathan rises. */
  private leviAt: number = LEVI.first;
  /** t258: the Hive Leviathan, one at a time: out of the ground or the sea, some way off. Null when one is about, or nobody is left to hunt. */
  spawnLeviathan(prog: number): Enemy | null {
    const g = this.g, m = g.map, sv = this.survivors().map((p) => p.unit).filter((u): u is Unit => !!u?.alive); if (!sv.length || g.levi.all.length) return null;
    const c = sv[Math.floor(Math.random() * sv.length)], edge = this.px(LEVI.edgeM); let at: Vec | null = null, best = -Infinity;
    for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = this.px(LEVI.comeM), x = Math.max(edge, Math.min(m.width - edge, c.x + Math.cos(a) * r)), y = Math.max(edge, Math.min(m.height - edge, c.y + Math.sin(a) * r)), near = Math.min(...sv.map((u) => Math.hypot(u.x - x, u.y - y))) * this.S, q = Math.min(near, LEVI.comeM) + Math.random() * 12; if (q > best) { best = q; at = { x, y }; } }
    const e = this.spawnWild(LEVI.id, prog, at!); e.ang = Math.atan2(c.y - e.y, c.x - e.x); e.ov.side = Math.random() < 0.5 ? 1 : -1; e.ov.abilCd = 9; e.ov.abil2Cd = 14; e.ov.abil3Cd = 18;
    g.shake(10); g.shock(e.x, e.y, this.px(16), 0.8); g.fx({ kind: 'dust', x: e.x, y: e.y, r: this.px(14), color: '#a89478', dur: 1.6 }); return e;
  }
  /** t258: too many turrets on the map (Leviathans.watch). */
  callLeviathan() { if (!this.host || this.phase !== 'live' || this.noSpawn || this.rounds) return false; return !!this.spawnLeviathan(Math.min(1, this.hiveRounds ? this.round / 15 : this.endless ? this.elapsed / ENDLESS.ramp : this.elapsed / Math.max(1, this.elapsed + this.left))); }
  /** t258: it walks slowly and straight, over walls and water, so that its prey passes under the legs of one side; once by, it comes round again. */
  private stalk(g: Game, e: Enemy, dt: number) {
    let prey: Unit | null = null, pd = Infinity, goal: Vec | null = null, gd = Infinity; const v = e.ov, S = this.S;
    for (const u of g.units) if (u.alive && u.dropT <= 0) { const d = dist(u, e); if (d < pd) { pd = d; prey = u; } }
    e.progress = 0; e.pathLen = prey ? pd : 99999; goal = prey; gd = pd;
    for (const t of g.towers) if (t.alive) { const d = dist(t, e) * 1.6; if (d < gd) { gd = d; goal = t; } } // a turret well closer than anybody
    if (this.gather(g, e, prey, pd, this.bodyM(e), dt) || !goal) return;
    const d = dist(goal, e) * S, to = Math.atan2(goal.y - e.y, goal.x - e.x);
    const sp = this.px(d > LEVI.farM ? LEVI.farMps : LEVI.mps) * (1 - e.slowAmt) * e.crippleK * dt, m = g.map, q = this.px(6);
    if (d > LEVI.trackM + 4) { if (v.passed) { v.passed = false; v.side = -v.side; } e.faceTo = to - v.side * Math.asin(Math.min(0.95, LEVI.trackM / d)); e.ang = turnTo(e.ang, e.faceTo, LEVI.turn * sp * S); } else { v.passed = true; e.faceTo = e.ang; }
    e.x = Math.max(q, Math.min(m.width - q, e.x + Math.cos(e.ang) * sp)); e.y = Math.max(q, Math.min(m.height - q, e.y + Math.sin(e.ang) * sp));
  }
  /** t217: the Weaver comes hunting by itself, once a match (Hive Rounds: every few rounds). */
  private weaverCame = false; private weaverT = 0;
  private bossStep = 0; private rota = -1; private bossCarry = { v: 0 };
  /** GMMG-48: bosses by the hour: ~0.6x by day (one sits out now and then), ~2x at night. Their health is untouched. */
  private dayBosses(n: number) { return Math.min(n * 2 + 1, carryRound(n * this.g.dayMix.boss, this.bossCarry)); }
  /** t237: whose turn it is among the hive's bosses. */
  spawnBoss(prog: number): Enemy {
    if (this.rota < 0) this.rota = this.hiveRounds || this.endless ? 0 : Math.floor(Math.random() * BOSS_ROTA.length);
    const id = BOSS_ROTA[this.rota++ % BOSS_ROTA.length]; return id === 'boss_weaver' ? this.spawnWeaver(prog) : this.spawnWild(id, prog);
  }
  /** t237: several at once, each a different one, later in a match. */
  spawnBosses(n: number, prog: number) { let on = 0; for (const e of this.mobs) if (e.alive && e.data.boss && e.data.id !== 'moab') on++; n = Math.min(SURV.bossMax - on, Math.max(1, n)); const L: Enemy[] = []; for (let i = 0; i < n; i++) L.push(this.spawnBoss(prog)); if (n > 1) this.say(`⚠ ${n} BOSSES AT ONCE: ${L.map((e) => e.data.name).join(' + ')}`); return L; }
  /** t237: any other boss of the lanes, hunting by itself: a big health pool instead of plating, and it winds up before its powers. */
  spawnWild(id: string, prog: number, at: Vec = this.spawnPoint()): Enemy {
    const n = this.crew(), e = this.spawnMob(id, at, (SURV.bossHp + SURV.bossHpProg * prog) * (1 + SURV.bossHpMate * (n - 1)) * this.late);
    e.ov.hpK = e.ov.biteK = 1 + 0.25 * prog; e.shield = 0; e.shieldDown = true; e.armor = 0.15; e.ov.abilCd = 4; e.ov.abil2Cd = 8; e.ov.abil3Cd = 11;
    if (ovMonster(id).fly) { e.ov.alt = standH(this.g.map, at.x, at.y) + 9; e.ov.vel = [0, 0, 0]; }
    this.say(BOSS_CALL[id] ?? `⚠ ${e.data.name}!`); this.g.sfx('boss'); return e;
  }
  spawnWeaver(prog: number): Enemy {
    const n = this.crew(), e = this.spawnMob('boss_weaver', this.spawnPoint(), (SURV.bossHp + SURV.bossHpProg * prog) * (1 + SURV.bossHpMate * (n - 1)) * this.late);
    e.ov.hpK = e.ov.biteK = 1 + 0.25 * prog; e.shield = 0; e.shieldDown = true; e.armor = 0.15; this.say('🕸 THE WEAVER is hunting you. Hurt it to snap its webs!'); this.g.sfx('boss'); return e;
  }
  /** A Hive Brute: a charger (an ironback late on) with ×7 HP, ×1.7 size and a harder bite. */
  private spawnBrute(prog: number) {
    if (this.noSpawn || this.brute?.alive) return;
    const n = this.crew(), hpMul = (1 + 0.5 * prog + 0.25 * (n - 1)) * SURV.bruteHp * this.late;
    const e = this.spawnMob(prog > 0.55 ? 'ironback' : 'charger', this.spawnPoint(), hpMul, hpMul);
    e.maxHp = e.hp = Math.round(e.maxHp * BOSS_HP_FACTOR); // health only: its bite stays as it was
    e.ov.brute = true; this.brute = e;
    this.say('🪲 A HIVE BRUTE leads the surge!');
  }
  /** t251: the horde holds back for `s` seconds (a surge goes on). */
  calm(s: number) { if (!this.surging) this.spawnT = Math.max(this.spawnT, s); }
  /** On the map, dry, open ground that somebody at `from` can walk to. */
  reachable(from: Vec, q: Vec): boolean {
    const g = this.g; if (q.x < 40 || q.y < 40 || q.x > g.map.width - 40 || q.y > g.map.height - 40) return false;
    if (!g.walkable(q.x, q.y) || !g.grid.isLandAt(q.x, q.y) || this.gateBlocks(from.x, from.y, q.x, q.y)) return false;
    return !(this.flow?.ready && !this.flow.clear(from.x, from.y, q.x, q.y) && this.flow.dir(q.x, q.y) == null);
  }
  /** Drop a supply crate 18-40 m from a survivor, on open walkable ground, with a few bugs already on it. */
  private landDrop(prog: number) {
    const g = this.g, sv = this.survivors().filter((p) => p.unit?.alive), who = (sv.filter((p) => !p.bot)[0] ?? sv[0])?.unit; if (!who) return;
    let at: Vec | null = null;
    for (let i = 0; i < 60 && !at; i++) {
      const a = Math.random() * Math.PI * 2, r = this.px(SURV.dropMinM + Math.random() * (SURV.dropMaxM - SURV.dropMinM)), q = { x: who.x + Math.cos(a) * r, y: who.y + Math.sin(a) * r };
      if (this.reachable(who, q)) at = q; // somewhere a survivor can walk to
    }
    if (!at) at = this.landNear({ x: who.x + this.px(20), y: who.y });
    this.drop = { x: at.x, y: at.y, t: SURV.dropLife }; this.stations = [...this.stations.filter((s) => s.id !== OV_DROP.id), { id: OV_DROP.id, x: at.x, y: at.y }];
    const m = Math.round(dist(who, at) * this.S), dir = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE'][Math.round(((Math.atan2(at.y - who.y, at.x - who.x) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI / 4)) % 8];
    this.say(`📦 Supply drop — ${m} m ${dir}. Get there first!`);
    g.fx({ kind: 'ring', x: at.x, y: at.y, r: 60, color: OV_DROP.color, dur: 0.8 }); g.sfx('command', at.x, at.y);
    if (!this.noSpawn) { // the hive smells it too
      const G = SURV.dropGuards + Math.round(4 * prog);
      for (let i = 0; i < G + 1; i++) { const a = (i / (G + 1)) * Math.PI * 2, q = this.landNear({ x: at.x + Math.cos(a) * this.px(9), y: at.y + Math.sin(a) * this.px(9) }); this.spawnMob(i === G ? 'hunter' : 'scavenger', q, 1, 1 + 0.5 * prog); }
    }
  }
  private clearDrop() { this.drop = null; this.stations = this.stations.filter((s) => s.id !== OV_DROP.id); }
  /** Open the crate: full heal, ★ and one boon (Fury / airstrike / team heal / a free auto-MG). */
  private openDrop(p: OvPlayer, at: Vec) {
    const g = this.g, u = p.unit!, who = this.nameOf(p);
    this.clearDrop(); this.dropsOpened++;
    u.health.heal(u.health.max); this.earn(SURV.dropPts); p.hurtT = 99;
    const boons = ['fury', 'strike', 'medic', 'turret'];
    let b = boons[Math.floor(Math.random() * boons.length)], text = '';
    if (b === 'turret') {
      const id = 'unsc_autoturret'; let s = g.placementSpot(id, at);
      for (let i = 0; !s && i < 16; i++) { const a = i * 0.785, r = this.px(2.5 + (i >> 3) * 3); s = g.placementSpot(id, { x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r }); } // a ring round the crate
      if (s) { const t = new Tower(towerById(id), { ...g.grid.worldToCell({ x: s.x ?? at.x, y: s.y ?? at.y }), x: s.x, y: s.y }, g); t.owner = p.pid; g.occupyTower(t); g.towers.push(t); g.losVer++; p.towers++; text = '🔫 a free Auto MG, set up on the spot'; }
      else b = 'fury';
    }
    if (b === 'fury') { p.furyT = SURV.furyDur; this.applyPerks(p); text = `💢 Fury — double damage for ${SURV.furyDur}s`; }
    if (b === 'strike') {
      let n = 0;
      for (const e of this.mobs) if (e.alive && dist(e, at) < this.px(SURV.strikeM)) { e.lastUnitSrc = u as unknown as Enemy['lastUnitSrc']; e.takeDamage(g, SURV.strikeDmg * (e.ov.brute ? 0.35 : 1), 'explosive', at); n++; }
      for (let i = 0; i < 6; i++) { const a = i * 1.05, r = this.px(4 + (i % 3) * 5); g.fx({ kind: 'boom', x: at.x + Math.cos(a) * r, y: at.y + Math.sin(a) * r, r: 50, dur: 0.7 }); }
      g.shake(14); g.sfx('mac', at.x, at.y); text = `💥 an airstrike on the crate (${n} bug${n === 1 ? '' : 's'} hit)`;
    }
    if (b === 'medic') { for (const q of this.survivors()) { const v = q.unit; if (v?.alive) v.health.heal(v.health.max); } text = '❤ field medic — the whole team healed'; }
    this.say(`${who} opened the supply drop: ${text} (+${SURV.dropPts} ★${this.team().length > 1 ? ' for the team' : ''})`);
    g.fx({ kind: 'ring', x: at.x, y: at.y, r: 60, color: OV_DROP.color, dur: 0.6 }); g.sfx('ability', at.x, at.y);
  }
  /** Hive Rounds: breather -> round r (fixed bug count, spawned under an on-field cap) -> cleared. */
  private roundDirector(dt: number) {
    this.roundLeft = this.toSpawn + this.wildN;
    if (this.restT > 0 || this.round === 0) { // breather before the next round
      this.restT -= dt;
      if (this.restT <= 0 && !this.noSpawn) this.startRound();
      return;
    }
    if (!this.toSpawn && !this.wildN) { this.endRound(); return; }
    // t231: the last few of a big round come back to the team if they got lost or stuck somewhere: a round can't hang on one bug
    if (!this.toSpawn && this.wildN <= 4) {
      if ((this.lostT += dt) > 35) { this.lostT = 0; for (const e of this.mobs) if (e.alive && !e.ov.brute && !isLevi(e) && !e.data.mirror && e.turnedBy < 0 && e.pathLen > this.px(e.data.boss ? 35 : 4)) { const q = this.spawnPoint(); e.x = q.x; e.y = q.y; e.ov.stuckT = 0; if (e.ov.alt != null) e.ov.alt = standH(this.g.map, q.x, q.y) + 5; } }
    } else this.lostT = 0;
    if (this.noSpawn || !this.toSpawn) return;
    const n = this.crew(), r = this.round, fk = fogKind(r);
    const cap = Math.min(this.horde, Math.round((fk?.cap ?? 1) * (RND.capBase + RND.capPerRound * r) * (1 + 0.35 * (crowd(n) - 1)) * this.g.dayMix.mob)); // GMMG-48
    this.spawnT -= dt;
    if (this.spawnT > 0 || this.wildN >= cap) return;
    this.spawnT = Math.max(RND.gapMin, RND.gap0 * Math.pow(0.9, r - 1)) / Math.sqrt(n) / Math.sqrt(this.grow()) * (this.swarm ? 0.5 : fk ? 0.8 * fk.pack / 2 / fk.many : 1) / this.g.dayMix.mob;
    const grow = this.grow() * (1 + 0.25 * (n - 1)), hpMul = this.swarm ? 0.6 : 1, biteK = grow * hpMul, pay = 1 / grow;
    let id = 'scavenger', pack = 2;
    if (fk) { id = fk.id; pack = fk.pack; } // t291
    else if (!this.swarm && this.wormQuota > 0 && (this.toSpawn <= this.wormQuota + 2 || Math.random() < 0.35)) {
      id = 'worm_swarm'; pack = 1; this.wormQuota--;
    } else if (!this.swarm) {
      const prog = Math.min(1, (r - 1) / 14), ws = this.mixNow(prog), tot = ws.reduce((a, b) => a + b, 0);
      let x = Math.random() * tot, k = 0; while (k < ws.length - 1 && (x -= ws[k]) > 0) k++;
      id = AI_MIX[k][0]; pack = Math.min(AI_MIX[k][2], r < 6 ? 2 : 4); if ((isWasp(id) && this.waspsFull()) || (isYoung(id) && this.dragons.full(this.phoneHost)) || (id === RIFT.ship && !this.g.rifts.room)) id = 'scavenger';
    }
    const at = this.spawnPoint(); if (this.raid) id = 'balloons';
    if (id === 'balloons') this.toSpawn -= this.spawnFlock(at, Math.min(1, (r - 1) / 14), biteK, pay, Math.min(this.toSpawn, Math.max(1, cap - this.wildN)));
    else if (id === RIFT.ship) { const n = Math.min(RIFT.ov.load, this.toSpawn, cap - this.wildN); this.sendShip(n, biteK, pay); this.toSpawn -= n; }
    else for (let i = 0; i < Math.min(pack, this.toSpawn, cap - this.wildN); i++) { this.spawnMob(id, { x: at.x + (i % 2) * 18 - 9, y: at.y + Math.floor(i / 2) * 18 }, hpMul, biteK, pay); this.toSpawn--; }
    this.roundLeft = this.toSpawn + this.wildN;
  }
  private startRound() {
    const n = this.crew();
    this.round++; const fk = fogKind(this.round); this.fog.set(fk?.id); // t291: a Fog Hunt has the round to itself
    this.swarm = !fk && this.round % RND.swarmEvery === 0; this.raid = !fk && this.round >= RAID.from && this.round % RAID.every === RAID.from;
    if (this.raid && this.round >= RAID.boss) this.spawnColossus(Math.min(RND.growMax, 1 + 0.1 * (this.round - RAID.boss)) * (1 + 0.25 * (n - 1)));
    { const n = fk ? 0 : bossesIn(this.round); if (n) { const k = this.dayBosses(n); if (k) this.spawnBosses(k, Math.min(1, this.round / 15)); } }
    const giant = (r: number) => r >= LEVI.round && (r - LEVI.round) % LEVI.rounds === 0; if (!fk && (giant(this.round) || (fogKind(this.round - 1) && giant(this.round - 1)))) this.spawnLeviathan(Math.min(1, this.round / 15)); // t258 (t291: the one due in the fog comes a round later)
    let count = Math.round((RND.base + RND.perRound * this.round) * (1 + RND.perPlayer * (n - 1)) * this.grow() * (1 + 0.25 * (n - 1)) * this.g.dayMix.mob); // GMMG-48
    if (this.swarm) count = Math.round(count * 1.3); if (fk) count = Math.max(4, Math.round(count * fk.many));
    this.toSpawn = this.roundTotal = Math.min(RND.maxCount, count); this.roundLeft = this.toSpawn;
    this.wormQuota = !fk && !this.swarm && !this.raid && this.round >= 2 && (this.round % 2 === 0 || this.round >= 6) ? Math.min(3, 1 + Math.floor(this.round / 4)) : 0;
    this.spawnT = fk ? HUNT_FOG.first : 1.2; this.restT = 0; this.roundAt = this.g.time;
    this.say(fk ? `🌫 Round ${this.round}: FOG HUNT! ${fk.name} are coming out of the fog. ${fk.tip}` : this.swarm ? `⚠ Round ${this.round}: SKITTER SWARM!` : this.raid ? `🎈 Round ${this.round}: BALLOON RAID! Look up` : `Round ${this.round}`);
    if (!fk) this.g.sfx(this.swarm ? 'boss' : 'wave'); // (a Fog Hunt has its own horn)
  }
  private endRound() {
    this.restT = RND.rest; this.medals.held(this.roundAt, 40 + this.round * 10);
    if (this.swarm) for (const p of this.survivors()) { const u = p.unit; if (u?.alive) u.health.heal(u.health.max); p.points += RND.swarmBonus; p.earned += RND.swarmBonus; }
    if (this.fog.kind) { this.fog.set(null); for (const p of this.team()) this.fogPerk(p); this.say(`Round ${this.round} cleared. The fog lifts, and everybody on the team gets a perk`); }
    else this.say(`Round ${this.round} cleared${this.swarm ? ` — health refilled, +${RND.swarmBonus} ★` : ''}`);
    this.swarm = false;
  }
  get fogStars() { return this.stationPrice(HUNT_FOG.stars); }
  /** t291: the sure prize of a Fog Hunt: a perk they haven't got yet, in the order of the stations; with all of them, ★. */
  private fogPerk(p: OvPlayer) {
    const k = OV_PERKS.find((q) => !p.perks.includes(q)); if (!k) { p.points += this.fogStars; p.earned += this.fogStars; return; }
    p.perks.push(k); if (p.unit?.alive) { this.applyPerks(p); this.g.fx({ kind: 'ring', x: p.unit.x, y: p.unit.y, r: 46, color: ovStation(k)?.color ?? '#ffd84a', dur: 0.7 }); this.g.sfx('ability', p.unit.x, p.unit.y); }
  }
  /** t222: everybody still on the survivors' side, also while down. */
  private team() { return this.players.filter((p) => p.role === 'survivor' || p.role === 'down'); }
  /** t222: ★ income belongs to the team: whoever earns it, humans and AI squadmates get the same share (fractions carry over). Returns that share. */
  earn(amount: number): number {
    const team = this.team(), each = amount / Math.max(1, team.length);
    for (const p of team) { const sum = (p.owed ?? 0) + each, whole = Math.floor(sum + 1e-9); p.owed = sum - whole; p.points += whole; p.earned += whole; }
    return Math.max(1, Math.round(each));
  }
  /** Points for a dead monster: the survivor who last hit it, else half to the nearest tower's owner. */
  private credit(e: Enemy, pts: number, layer = false) {
    const src = e.lastUnitSrc as unknown; // towers carry src for pop counts; kill credit stays with the troop that tagged it
    let pid = -1, val = pts;
    if (src instanceof Unit) pid = src.squad.owner;
    if (pid < 0 || this.player(pid)?.role !== 'survivor') {
      pid = -1;
      const t = this.g.towers.filter((x) => x.alive).sort((a, b) => dist(a, e) - dist(b, e))[0];
      if (t && dist(t, e) < 520) { pid = t.owner; val = Math.round(pts * OV_TOWER_SHARE * (1 + (e.lastSrc?.bounty ?? 0))); }
    }
    const p = pid >= 0 ? this.player(pid) : null;
    if (!p) return;
    const each = this.earn(val); if (layer || e.data.vine || (p.role !== 'survivor' && p.role !== 'down')) return; p.kills++; // t240: a turret you left behind earns for the team, not for you
    this.medals.kill(p, e, src instanceof Unit && src.squad.owner === pid);
    if (p.bot) return;
    this.g.fx({ kind: 'text', x: e.x, y: e.y - 30, text: `+${each}`, color: '#ffd84a', dur: 1 });
  }
  private survivorDown(p: OvPlayer) {
    const g = this.g, at = p.unit ? { x: p.unit.x, y: p.unit.y } : null;
    if (this.hiveRounds && at && p.perks.includes('secondwind')) { // Hive Rounds perk: get back up once, the swarm reels
      p.perks = p.perks.filter((k) => k !== 'secondwind');
      this.spawnSurvivor(p, this.landNear(at)); this.applyPerks(p); p.hurtT = 0;
      for (const e of this.mobs) if (e.alive && dist(e, at) < this.px(9)) { e.ov.biteCd = 2.5; e.ov.dashT = 0; }
      g.fx({ kind: 'ring', x: at.x, y: at.y, r: 90, color: '#ff9ad5', dur: 0.7 }); g.sfx('ability', at.x, at.y);
      this.say(`${this.nameOf(p)} catches a Second Wind!`);
      return;
    }
    const hunter = p.unit && g.time - p.unit.foeAt < 8 ? this.hunterOf(p.unit.lastFoe) : null;
    if (hunter && hunter !== p) { hunter.hunts++; this.medals.hunted(hunter); this.say(`🍖 ${this.nameOf(hunter)} brought down ${this.nameOf(p)}!`, true); }
    this.medals.fell(p); p.unit = null; p.unitUid = -1; p.deaths++; p.downs++; p.furyT = 0; p.reviveK = 0; p.reviver = -1;
    const left = this.survivors().filter((q) => q !== p).length, who = this.nameOf(p);
    if (!left) p.role = 'out';
    else if (p.downs < DOWN.falls && at) { // t197: the first fall: down until an ally gets there
      const b = this.landNear(at); p.role = 'down'; p.bodyX = b.x; p.bodyY = b.y;
      this.say(`🩸 ${who} is down — revive them!`);
    } else { p.role = 'turning'; p.respawnT = DOWN.turnMob; p.bossWait = p.fellBoss = false; p.mon = ''; this.say(`${who} was overrun — turning…`); if (p.bot) this.botTurn(p); }
    g.sfx('splat', at?.x, at?.y);
  }

  /** An AI squadmate picks what it rises as: mostly mobs, a boss when the hive has none. */
  private botTurn(p: OvPlayer) {
    const boss = Math.random() < 0.3 && !this.bossFull(p) && !(p.hive && this.played < HIVE_AI.boss), pool = OV_MONSTERS.filter((m) => !!m.boss === boss);
    this.action(p.pid, 'turn', { id: pool[Math.floor(Math.random() * pool.length)].id });
  }
  // ------------------------------------------------------------------ monster behaviour (Enemy.update -> here)
  stepMonster(g: Game, e: Enemy, dt: number) {
    this.stepHunt(g, e, dt);
    this.pushStep(g, e, dt);
  }
  /** t176: bullet pushback — slide the monster along its shove velocity with damping, never through walls / off the map. */
  pushStep(g: Game, e: Enemy, dt: number) {
    if (e.ov.alt != null) { e.pushX = e.pushY = 0; return; }
    e.pushRes = Math.max(0, e.pushRes - 0.9 * dt);
    const v = Math.hypot(e.pushX, e.pushY);
    if (v < 0.5 || !e.alive) { e.pushX = e.pushY = 0; return; }
    const step = v * dt, a = Math.atan2(e.pushY, e.pushX), nx = e.x + Math.cos(a) * step, ny = e.y + Math.sin(a) * step;
    const inMap = nx > 8 && ny > 8 && nx < g.map.width - 8 && ny < g.map.height - 8;
    if (inMap && g.walkable(nx, ny, e.x, e.y)) { e.x = nx; e.y = ny; }
    else if (inMap && g.walkable(nx, e.y, e.x, e.y)) e.x = nx;
    else if (inMap && g.walkable(e.x, ny, e.x, e.y)) e.y = ny;
    else { e.pushX = e.pushY = 0; return; }
    const k = Math.exp(-7 * dt); e.pushX *= k; e.pushY *= k;
  }
  /** t211: a boss left alone heals (host); every screen sees the glow. Broken legs knit once it is whole again. */
  private mend(g: Game, e: Enemy, dt: number) {
    const v = e.ov, was = v.hpWas ?? e.hp; v.calm = e.hp < was - 0.01 ? 0 : (v.calm ?? 0) + dt;
    if (this.host && v.calm > BOSS_REGEN.wait && e.hp < e.maxHp) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * BOSS_REGEN.rate * dt); if (e.hp >= e.maxHp) e.regrow1(true); }
    if (e.hp > was + 0.01) { v.glowT = (v.glowT ?? 0) - dt; if (v.glowT <= 0) { v.glowT = 1; g.fx({ kind: 'ring', x: e.x, y: e.y, r: this.px(this.bodyM(e) * 1.6), color: '#7dffa0', dur: 0.8 }); g.fx({ kind: 'text', x: e.x, y: e.y - 30, text: `+${Math.round(e.maxHp * BOSS_REGEN.rate)}`, color: '#7dffa0', dur: 0.8 }); } }
    v.hpWas = e.hp;
    if (e.data.id === 'boss_worms' && this.host) { // t243: every wound tears pieces off
      const step = e.maxHp * KING.step; v.shedHp = Math.max(v.shedHp ?? e.hp, e.hp); const n = Math.floor((v.shedHp - e.hp) / step); if (n > 0) { v.shedHp -= n * step; this.shed(e, Math.min(KING.burst, n)); }
    }
  }
  /** t243: `n` pieces tear off the Worm King and hunt by themselves. */
  shed(e: Enemy, n: number) {
    if (!this.host) return; const g = this.g; let own = 0; for (const o of this.mobs) if (o.alive && o.ov.mother === e.uid) own++;
    n = Math.min(n, (this.phoneHost ? KING.phone : KING.max) - own, this.horde + KING.max - this.mobs.size);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.2832, r = this.px(2.4), c = this.spawnMob('worm_swarm', this.landNear({ x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r }), 1);
      c.maxHp = c.hp = Math.round(KING.hp * Math.max(1, Math.min(2, e.ov.hpK ?? 1))); c.ov.biteK = KING.bite * (e.ov.biteK ?? 1); c.ov.pay = KING.pay; c.ov.mother = e.uid; c.ang = a; c.speedK *= KING.speed;
      c.scatterSeq = 1; c.scatterPower = 2.2; c.scatterFx = e.x; c.scatterFy = e.y; g.fx({ kind: 'splat', x: c.x, y: c.y, r: 22, color: '#8a0d13', dur: 0.5 });
    }
    if (n > 0) g.sfx('splat', e.x, e.y);
  }
  private stepHunt(g: Game, e: Enemy, dt: number) {
    const ov = e.ov, d = e.data; if (d.mirror) { if (this.host) g.mirrors.step(e, dt); return; } // t270
    if (d.vine === 'wall') { if (this.host) g.vines.tend(e, dt); return; } if (d.nest) { if (this.host) this.nests.tend(e, dt); return; } // t251
     if (d.id === 'bramble') g.vines.think(e, dt); // t244
    ov.biteCd -= dt; ov.abilCd -= dt; ov.dashT -= dt; if (ov.abil2Cd != null) ov.abil2Cd -= dt; if (ov.abil3Cd != null) ov.abil3Cd -= dt;
    if (this.host && d.boss && !e.manual && !e.ally && !d.drake && (d.webber || ovMonster(d.id).fly) && (ov.abil3Cd ??= 11) <= 0) { const o = this.nearest(e); if (o && dist(o, e) < this.px(d.webber ? 25 : 9)) this.monsterAbility(g, e, 3); } // t237: the two that do not stop to gather
    if (d.wyrm) this.dragons.puff(e, dt); const held = !!d.drake && this.dragons.tick(e, dt); // t275
    const wild = !!d.boss && e.turnedBy < 0 && d.id !== 'moab'; // t237: the hive's own bosses play by the same rules as a player's
    if (ov.brute || wild || (e.turnedBy >= 0 && d.boss)) this.mend(g, e, dt);
    if (e.turnedBy >= 0 && e.manual) { // t237: no wait of over a second carries over from when the AI played it
      const c = RISEN.cd; ov.abilCd = Math.min(ov.abilCd, c); if (ov.abil2Cd != null) ov.abil2Cd = Math.min(ov.abil2Cd, c); if (ov.abil3Cd != null) ov.abil3Cd = Math.min(ov.abil3Cd, c); this.stepTurned(g, e, dt); return;
    }
    if (this.host && e.turnedBy >= 0 && g.time < e.safeUntil) { const p = this.player(e.turnedBy); if (p && !p.bot && p.seenU !== e.uid) return; } // it waits for its player to see through its eyes
    if (e.roll && !this.host) e.roll.t += dt; // t269
    if (e.dig && !this.host) g.diggers.mirror(e, dt); // t300
    if (e.chu && !this.host && g.chupas.turn(e, dt)) return; // t289: a guest's copy springs by the same steps
    if (!this.host) { // mirror: glide to the host position between snapshots
      const t = e.ov as unknown as { tx?: number; ty?: number; ta?: number };
      if (t.tx != null) { const k = 1 - Math.exp(-12 * dt), x0 = e.x, y0 = e.y; e.x += (t.tx - e.x) * k; e.y += (t.ty! - e.y) * k; if (e.turnedBy >= 0 && dt > 0) { const m = Math.hypot(e.x - x0, e.y - y0) * this.S; if (m < 3) this.powers.stomp(e, m, m / dt > 6.2); } if (ov.alt != null && t.ta != null) ov.alt += (t.ta - ov.alt) * k; }
      return;
    }
    if (isLevi(e)) { this.stalk(g, e, dt); return; } // t258
    const me = this.bodyM(e), turned = e.turnedBy >= 0 || wild ? ovMonster(d.id) : null;
    if (isBalloon(d.id)) { this.balloons.step(e, dt); return; }
    if (isWasp(d.id)) { this.wasps.step(e, dt); return; }
    if (d.wyrm) { this.dragons.young(e, dt); return; } if (d.drake) { if (!held) this.dragons.drive(e, dt, FP_MOB_SPEED); return; } // t275
    if (turned?.fly) { this.powers.drive(e, dt, FP_MOB_SPEED); if (e.pathLen < this.px(9)) this.monsterAbility(g, e); if (e.pathLen < this.px(20)) this.monsterAbility(g, e, 2); return; }
    // prey: nearest survivor (a split flanker targets a second survivor when present); a tower in the way gets chewed first
    let prey: Unit | null = null, pd = Infinity, prey2: Unit | null = null, pd2 = Infinity;
    for (const u of g.prey) if (u.alive && u.dropT <= 0) {
      const dd = dist(u, e);
      if (dd < pd) { prey2 = prey; pd2 = pd; prey = u; pd = dd; }
      else if (dd < pd2) { prey2 = u; pd2 = dd; }
    }
    if (e.isSplitChild && e.flankSign !== 0 && prey2) { prey = prey2; pd = pd2; }
    if (d.prowler && e.turnedBy < 0) { const q = g.chupas.loner(e); if (q) { prey = q; pd = dist(q, e); } } // t289: whoever is alone
    let tw: Tower | null = null, td = Infinity;
    for (const t of g.towers) if (t.alive && !t.disabled) { const dd = dist(t, e) - g.towerRadius(t.data.id); if (dd < td) { td = dd; tw = t; } }
    e.progress = 0; e.pathLen = prey ? pd : 99999; // 'First' targeting = closest to the survivors
    if (prey && this.rounds && ov.reinforcement === 'warden') {
      if (this.stepWarden(g, e, prey, pd, dt)) return;
    }
    if (prey && g.tunnels.list.length && ov.alt == null) { // t288: prey under the ground, or this one is: through the mouths
      const w = g.tunnels.way(e, prey), far = w ? dist(w, e) : 0;
      if (w && w !== prey && (far < this.px(40) || pd < this.px(8))) {
        ov.biteCd = Math.max(ov.biteCd, 0.1); let a = Math.atan2(w.y - e.y, w.x - e.x); const inside = !!g.tunnels.where(e);
        if (!inside) { const nav = g.map.id === 'morro' ? morroNav() : null, r = nav && far > this.px(6) ? this.navHeading(g, e, w, nav, dt) : null; if (r != null) a = r; }
        this.moveMonster(g, e, a, FP_MOB_SPEED * (1 - e.slowAmt) * e.crippleK * (turned ? this.px(turned.run) : d.speed * e.speedK * this.K) * dt); e.ang = a; this.separate(g, e, me); return;
      }
    }
    const isWorm = d.id === 'worm_swarm' && ov.mother == null; // t243: a piece of the Worm King takes whatever is closest, a tower too
    if (d.roller && (e.turnedBy < 0 ? g.rollers.hunt(e, prey, pd, dt) : g.rollers.step(e, dt, () => (prey ? Math.atan2(prey.y - e.y, prey.x - e.x) : null)))) return; // t269
    if (d.prowler) { // t289
      const q = e.turnedBy < 0 ? g.chupas.hunt(e, prey, pd, dt) : g.chupas.turn(e, dt); if (q === true) return;
      if (q) { this.moveMonster(g, e, q.a, FP_MOB_SPEED * (1 - e.slowAmt) * e.crippleK * d.speed * e.speedK * this.K * q.k * g.vines.pace(e) * dt); e.ang = q.look; this.separate(g, e, me); return; }
    }
    if (d.digger && e.turnedBy < 0) { // t300
      const q = g.diggers.hunt(e, prey, pd, dt); if (q === true) return;
      if (q) { this.moveMonster(g, e, q.a, this.px(q.mps) * (1 - e.slowAmt) * dt); e.ang = q.a; return; }
    }
    if (d.mender && prey && pd < this.px(MEND.holdM) && g.menders.company(e)) { e.ang = Math.atan2(prey.y - e.y, prey.x - e.x); this.separate(g, e, me); return; } // t265: it keeps behind the others and heals them
    const towerFirst = !isWorm && !!tw && td < this.px(me + 1.4) && (!prey || td < pd);
    const tgt: Unit | Tower | null = towerFirst ? tw : prey;
    if (!tgt) return;
    if (d.boss && turned && !d.webber && this.gather(g, e, prey, pd, me, dt)) return;
    const reach = towerFirst ? td : pd - this.px(this.unitBody(tgt as Unit));
    let ang = Math.atan2(tgt.y - e.y, tgt.x - e.x);
    if (reach > this.px(me + CROWD.bite)) {
      // t137 pack flanking (boids-style, after Reynolds' steering behaviours): each bug keeps its own approach slot, a bend
      // of up to ~50 deg off the straight line within ~3-45 m of the prey, so a pack fans out and closes from
      // several sides instead of queueing single file down one lane. Leaps, charges and tower chewing stay straight.
      // t137: no straight line to the prey (a building, the water, a closed gate): follow the flow field around it
      // t141: El Morro's navmesh: when the walkable route bends (ramps, stairs, the sally port), follow it
      const nav = !towerFirst && g.map.id === 'morro' ? morroNav() : null, routed = nav ? this.navHeading(g, e, tgt, nav, dt) : null;
      const f = this.flow, around = routed == null && !towerFirst && !!f?.ready && !f.clear(e.x, e.y, tgt.x, tgt.y) ? f.dir(e.x, e.y) : null;
      if (routed != null) { ang = routed; this.navSteps++; }
      else if (around != null) { ang = around; this.flowSteps++; }
      else if (!towerFirst && ov.dashT <= 0 && !(d.id === 'charger' && pd < this.px(22))) {
        // t140: yuka pack steering (pursuit + separation + alignment, see pack.ts) proposes the heading beyond ~2.5 m
        const yh = pd > this.px(2.5) ? this.pack?.heading(e, tgt, dt) ?? null : null; if (yh != null) ang = yh;
        const dm = pd / this.px(1), cl = (v: number) => Math.min(1, Math.max(0, v));
        const slot = e.isSplitChild && e.flankSign !== 0 ? e.flankSign * 1.25 : ((e.uid * 0.6180339) % 1) * 2 - 1;
        ang += slot * 0.9 * cl((dm - 2.5) / 5) * cl((45 - dm) / 15); // straight in from afar and for the final lunge
        // t243: the bend feeds back into the pack's steering, which follows the way a bug really went: uncapped it grew until slow ones walked sideways or off for good
        { const to = Math.atan2(tgt.y - e.y, tgt.x - e.x), off = Math.atan2(Math.sin(ang - to), Math.cos(ang - to)); ang = to + Math.max(-0.9, Math.min(0.9, off)); }
        // t141: on El Morro's real heights, don't let the bend walk a bug off its route onto a ledge or up a wall face
        if (nav) {
          const h0 = rawH(g.map, e.x, e.y), ahead = this.px(1.5), steep = (a: number) => Math.abs(rawH(g.map, e.x + Math.cos(a) * ahead, e.y + Math.sin(a) * ahead) - h0) > 1.0;
          if (steep(ang)) ang = Math.atan2(tgt.y - e.y, tgt.x - e.x);
        }
      }
      if (!nav && g.fpHooks && !towerFirst && prey && ov.dashT <= 0) { const h = g.fpHooks.monsterHeading(e, prey.x, prey.y, dt); if (h != null) ang = h; }
      if (!ov.reinforcement && d.leap && !e.legsBroken && ov.abilCd <= 0 && pd < this.px(16) && pd > this.px(4)) { ov.dashT = 0.35; ov.abilCd = d.leap.every; act(e, 'pounce', g.time); }
      const run = !!turned && pd > this.px(10); // an AI squadmate's monster runs until it is close
      let sp = FP_MOB_SPEED * (1 - e.slowAmt) * e.crippleK * (turned ? this.px(run ? turned.run : turned.mps) * this.dashMul(e) : d.speed * e.speedK * this.K * (ov.dashT > 0 ? 3.6 : 1)) * g.vines.pace(e) * (d.roller ? g.rollers.pace(e) : 1);
      if ((d.id === 'charger' && !turned || ov.reinforcement === 'lancer' || d.id === RIFT.troop) && pd < this.px(22)) sp *= 1.7;
      const x0 = e.x, y0 = e.y; this.moveMonster(g, e, ang, sp * dt, false, isWorm); if (turned) this.powers.stomp(e, Math.hypot(e.x - x0, e.y - y0) * this.S, run);
    } else if (ov.biteCd <= 0 && (!this.rounds || this.rounds.clearFire(e, tgt))) {
      const cls = turned, b = cls ? { dmg: cls.bite, every: cls.every } : OV_BITE[d.id] ?? { dmg: (d.meleeDps ?? 4) * 0.8, every: 0.8 };
      ov.biteCd = b.every; actHit(e, g.time); this.bite(g, e, tgt, b.dmg * (e.ov.brute ? SURV.bruteBite : !(tgt instanceof Unit) ? 1 : (e.ov.biteK ?? 1) * (turned ? 1 : HORDE.bite))); // t231: towers are bitten at early-game strength all match
    }
    e.ang = ang;
    if (d.webber) { // t217: hook them from afar when nothing stands between, then skitter in for the meal
      if (prey) { const held = g.webs.tied(e, prey); if (!held && ov.abilCd <= 0 && prey.webFreeT <= 0 && pd < this.px(WEB.aiM) && pd > this.px(3) && this.canSee(e, prey, 2.6, 1.2)) { this.monsterAbility(g, e); ov.abilCd = 4.5; } if (held && pd > this.px(4) && pd < this.px(18)) this.monsterAbility(g, e, 2); }
      this.separate(g, e, me); return;
    }
    if (d.boss && turned) { this.separate(g, e, me); return; }
    if (e.turnedBy >= 0 && ov.abilCd <= 0 && prey && pd < this.px(d.id === 'brood' || d.id === 'boss_scarab' ? 22 : d.id === 'boss_dreadnought' ? 6 : 13)) this.monsterAbility(g, e); // an AI squadmate's monster uses its ability too
    if (turned?.ability2 && prey && pd < this.px(20)) this.monsterAbility(g, e, 2);
    if (d.spawns && ov.mother == null) { ov.spawnT -= dt; if (ov.spawnT <= 0) { ov.spawnT = d.spawns.every * 1.6; if (this.mobs.size < this.horde) for (let i = 0; i < 2; i++) this.spawnMob(d.spawns.id, { x: e.x + (i ? 14 : -14), y: e.y + 10 }, 1); } }
    this.separate(g, e, me);
  }
  /** t237: a hunting boss stops, shows what is coming (a ring, or the laser's aiming line), and lets go. True while it stands there. */
  private gather(g: Game, e: Enemy, prey: Unit | null, pd: number, me: number, dt: number): boolean {
    const v = e.ov, id = e.data.id, A = BOSS_ABIL, big = id === 'boss_leviathan', giant = id === 'boss_dreadnought', th = giant ? this.powers.throwing(e) : -1;
    if (th >= 0) { if (prey && th < THROW.at) e.ang = Math.atan2(prey.y - e.y, prey.x - e.x); this.separate(g, e, me); return true; }
    if (v.windup != null) {
      if ((v.windup -= dt) <= 0) { v.windup = undefined; if (v.windN) this.monsterAbility(g, e, v.windN); }
      this.separate(g, e, me); return true;
    }
    if (!prey) return false;
    const m = pd * this.S, near = id === 'boss_worms' ? KING.lashM - 2 : id === 'bile_titan' ? A.acidAheadM + 4 : id === 'boss_scarab' ? A.laserM - 6 : (big ? A.bigSmashM : A.smashM) - 2, n = v.abilCd <= 0 && m < near ? 1 : (v.abil2Cd ?? 0) <= 0 && m < (giant ? THROW.reachM * 0.8 : 26) ? 2 : (v.abil3Cd ?? 0) <= 0 && m < 20 ? 3 : 0;
    if (!n || (id === 'boss_scarab' && n === 1) && !this.canSee(e, prey, 2.4, 1.2)) return false;
    if (n === 3) { if (!big) e.ang = Math.atan2(prey.y - e.y, prey.x - e.x); this.monsterAbility(g, e, 3); v.windN = undefined; v.windup = THIRD.tell + 0.8; return true; } // it tells by itself (Powers.third)
    if (!big) e.ang = Math.atan2(prey.y - e.y, prey.x - e.x); v.windN = n; const tell = n === 1 ? BOSS_TELL[id] : undefined; v.windup = tell ?? (giant ? 0.05 : BOSS_WINDUP); if (tell) { this.warnOf(e, tell); return true; } if (!giant) act(e, POWER[id + n], g.time, BOSS_WINDUP);
    g.fx({ kind: 'ring', x: e.x, y: e.y, r: this.px(3), color: '#e8c35a', dur: BOSS_WINDUP }); return true;
  }
  /** t237: a boss's big blow is coming: the red zone, on everybody's screen. */
  private warnOf(e: Enemy, dur: number) { this.powers.warn(e, dur); if (this.host) this.g.netHook.onPower?.(e, 3); }
  private waspsFull() { let n = 0; for (const e of this.mobs) if (isWasp(e.data.id)) n++; return n >= WASP.max; }
  private stepWarden(g: Game, enemy: Enemy, target: Unit, distance: number, dt: number) {
    const state = enemy.ov;
    if (distance > this.px(20) || !this.rounds!.clearFire(enemy, target)) {
      state.windup = undefined;
      return false;
    }
    enemy.ang = Math.atan2(target.y - enemy.y, target.x - enemy.x);
    if (state.windup !== undefined) {
      state.windup -= dt;
      if (state.windup <= 0) {
        state.windup = undefined;
        state.biteCd = 1.7;
        const dmg = 9 * HORDE.bite * (state.biteK ?? 1), back = g.melee.deflect(target, enemy.x, enemy.y, dmg); // t214: a raised shield sends the bolt home
        if (back) { enemy.takeDamage(g, 420, 'energy', { x: target.x, y: target.y }, { src: target, ap: true }); g.fx({ kind: 'beam', x: target.x, y: target.y, x2: enemy.x, y2: enemy.y, color: '#ffe9a0', width: 3, dur: .22 }); if (!enemy.alive) g.melee.reward(target, enemy); }
        const took = back ? 0 : target.takeDamage(g, dmg, { x: enemy.x, y: enemy.y, k: 'shot', e: enemy });
        const player = this.player(target.squad.owner);
        if (player && took > 0) { player.hurtT = 0; this.medals.hurt(player); }
        g.fx({ kind: 'beam', x: enemy.x, y: enemy.y, x2: target.x, y2: target.y, color: '#66e2ff', width: 3, dur: .16 });
        g.noise('h_bolt', enemy.x, enemy.y, { lift: 1.4 });
      }
    } else if (state.biteCd <= 0) {
      state.windup = .68;
    } else if (distance < this.px(6)) {
      this.moveMonster(g, enemy, enemy.ang + Math.PI * .64 * state.side, this.px(2.2) * FP_MOB_SPEED * enemy.crippleK * dt);
    }
    this.separate(g, enemy, this.bodyM(enemy));
    return true;
  }
  /** A turned player's monster: WASD prowl, Shift run, click bite, abilities on Q and R. */
  private stepTurned(g: Game, e: Enemy, dt: number) {
    const m = e.manual!, cls = ovMonster(e.data.id), ov = e.ov as Enemy['ov'] & { ab?: number; ab2?: number; ab3?: number }, L = Math.hypot(m.mx, m.my);
    e.ang = m.aim; { const o = this.nearest(e); e.progress = 0; e.pathLen = o ? dist(o, e) : this.px(30); } // t240: turrets take the closest first: that is you, too
    if (e.chu) { ov.ab = m.ab ?? ov.ab; if (g.chupas.turn(e, dt)) return; } // t289
    if (e.roll) { ov.ab = m.ab ?? ov.ab; g.rollers.step(e, dt, () => m.aim); return; } // t269: he goes where he was looking, and nowhere else
    if (m.ab != null && m.ab !== ov.ab) { const first = ov.ab == null; ov.ab = m.ab; if (!first) { if (BOSS_TELL[e.data.id]) { if (ov.abilCd <= 0 && ov.windup == null) { ov.windup = BOSS_TELL_ME; this.warnOf(e, BOSS_TELL_ME); } } else this.monsterAbility(g, e); } }
    if (ov.windup != null && (ov.windup -= dt) <= 0) { ov.windup = undefined; this.monsterAbility(g, e); }
    if (m.ab2 != null && m.ab2 !== ov.ab2) { const first = ov.ab2 == null; ov.ab2 = m.ab2; if (!first) this.monsterAbility(g, e, 2); }
    if (m.ab3 != null && m.ab3 !== ov.ab3) { const first = ov.ab3 == null; ov.ab3 = m.ab3; if (!first) this.monsterAbility(g, e, 3); }
    if (cls.fly && this.dragons.busy(e)) { /* t275: it is on its way down, or standing */ } else if (cls.fly) this.powers.fly(e, dt, m.mx, m.my, m.mz ?? 0, !!m.sprint);
    else if (e.data.id === 'bramble') { // t245: it floats: gathers way, drifts on for a moment when you let go
      const sp = L > 0.05 ? this.px(m.sprint ? cls.run : cls.mps) * (1 - e.slowAmt) * e.crippleK * this.dashMul(e) * g.vines.pace(e) * Math.min(1, L) : 0, v = ov.glide ??= [0, 0], k = Math.min(1, dt * VINE.glide), n = Math.max(1e-6, L);
      v[0] += ((m.mx / n) * sp - v[0]) * k; v[1] += ((m.my / n) * sp - v[1]) * k; const q = Math.hypot(v[0], v[1]); if (q > this.px(0.15)) this.moveMonster(g, e, Math.atan2(v[1], v[0]), q * dt, true);
    } else if (L > 0.05) {
      const sp = this.px(m.sprint ? cls.run : cls.mps) * (1 - e.slowAmt) * e.crippleK * this.dashMul(e) * g.vines.pace(e), x0 = e.x, y0 = e.y;
      this.moveMonster(g, e, Math.atan2(m.my, m.mx), sp * Math.min(1, L) * dt, true); this.powers.stomp(e, Math.hypot(e.x - x0, e.y - y0) * this.S, !!m.sprint);
    }
    if (m.fire && ov.biteCd <= 0) {
      ov.biteCd = risenCd(cls.every); ov.bites++; ov.bit = ''; actHit(e, g.time);
      if (!cls.fly) { const t = this.biteTarget(g, e, m.aim), o = t ? null : this.nearest(e); ov.bit = t ? (t instanceof Unit && this.guarded(t) ? 'safe' : 'hit') : o && dist(o, e) < this.px(this.bodyM(e) + 7) ? 'far' : ''; }
      if (cls.fly) { if (this.host) { if (e.data.drake) this.dragons.ball(e); else this.powers.bomb(e); } }
      else if (this.host) {
        const tgt = this.biteTarget(g, e, m.aim);
        if (e.data.id === 'bramble') { const all: (Unit | Tower | Enemy)[] = []; this.biteTarget(g, e, m.aim, all); for (const o of all) if (o !== tgt && !(o instanceof Enemy) && !(o instanceof Unit && this.guarded(o))) this.bite(g, e, o, RISEN.bite / (o instanceof Unit ? OV_FOE * RISEN.dmg : 1)); } // t244: its arms sweep
        if (tgt instanceof Enemy) this.maul(e, tgt, e.data.boss ? 0.3 : 0.2);
        else if (tgt instanceof Unit && this.guarded(tgt)) g.fx({ kind: 'text', x: tgt.x, y: tgt.y - 30, text: '🛡 PROTECTED', color: '#9fe9ff', dur: 0.6 });
        else if (tgt) this.bite(g, e, tgt, RISEN.bite / (tgt instanceof Unit ? OV_FOE * RISEN.dmg : 1));
        if (tgt instanceof Unit && !tgt.alive) ov.bit = 'kill';
        else g.fx({ kind: 'text', x: e.x + Math.cos(m.aim) * 20, y: e.y + Math.sin(m.aim) * 20 - 10, text: '·', color: '#ccc', dur: 0.2 });
      }
    }
    if (this.host && !cls.fly) this.separate(g, e, this.bodyM(e));
  }
  /** t217: the survivor nearest to a monster. */
  nearest(e: Enemy): Unit | null { let b: Unit | null = null, bd = Infinity; for (const u of this.g.prey) if (u.alive && u.dropT <= 0) { const d = dist(u, e); if (d < bd) { bd = d; b = u; } } return b; }
  private dashMul(e: Enemy) { return e.ov.dashT > 0 ? (e.data.webber ? 2.3 : e.data.id === 'hunter' ? 2.9 : e.data.id === 'charger' ? 2.2 : 1.7) : 1; }
  /** Survivor / tower in front of a turned monster within bite reach. */
  /** First-person crosshair feedback: would a bite now land? */
  prey(e: Enemy, aim: number) { return ovMonster(e.data.id).fly ? null : this.biteTarget(this.g, e, aim); }
  biteTarget(g: Game, e: Enemy, aim: number, /** gets everyone in reach */ all?: (Unit | Tower | Enemy)[]): Unit | Tower | Enemy | null {
    const me = this.bodyM(e) + (e.data.id === 'bramble' ? 2.4 : 0); // t244: long arms
    const h = standH(g.map, e.x, e.y);
    let best: Unit | Tower | Enemy | null = null, bd = Infinity;
    const consider = (o: Unit | Tower | Enemy, body: number) => {
      const dd = dist(o, e), reach = this.px(me + body + 1.8);
      if (dd > reach) return;
      let da = Math.abs(Math.atan2(o.y - e.y, o.x - e.x) - aim); if (da > Math.PI) da = 2 * Math.PI - da;
      if (da > 1.0 && dd > this.px(me + body + 0.2)) return;
      if ((all || dd < bd) && Math.abs(standH(g.map, o.x, o.y) - h) < 1.8 + me && this.canSee(e, o, Math.max(1.6, me * 1.4), 1.4)) { all?.push(o); if (dd < bd) { bd = dd; best = o; } } // t240: not through a wall, nor up a cliff
    };
    for (const u of g.prey) if (u.alive && u.dropT <= 0) consider(u, this.unitBody(u));
    for (const t of g.towers) if (t.alive && !t.disabled) consider(t, g.towerRadius(t.data.id) * this.S);
    if (e.turnedBy >= 0) for (const a of g.allies) if (a.alive && a.hunt) consider(a, this.bodyM(a)); // t240: charmed ones fight you: bite back
    return best;
  }
  /** Use a turned monster's ability 1 or 2 (false = still recharging, or it has none). */
  monsterAbility(g: Game, e: Enemy, n: 1 | 2 | 3 = 1) {
    const ov = e.ov, cls = ovMonster(e.data.id), cd = e.manual ? risenCd : (s: number) => s;
    if (e.roll || e.chu) return false; // t269, t289
    if (n === 1 && e.data.id === 'brood') { let k = 0; for (const o of this.host ? this.mobs : g.enemies) if (o.alive && o.ov.mother === e.uid && o.data.id === 'brood') k++; if (k >= TWINS || (this.host && this.mobs.size >= this.horde + TWINS)) return false; }
    if (n === 3) { if (!cls.ability3 || (ov.abil3Cd ?? 0) > 0) return false; ov.abil3Cd = cd(cls.abil3Cd ?? 14); }
    else if (n === 2) { if (!cls.ability2 || (ov.abil2Cd ?? 0) > 0) return false; ov.abil2Cd = cd(cls.abil2Cd ?? 12); if (e.data.webber) ov.dashT = 0.9; }
    else { if (ov.abilCd > 0) return false; ov.abilCd = cd(cls.abilCd); if (e.data.id === 'hunter' || e.data.id === 'charger' || e.data.id === 'scavenger') ov.dashT = e.data.id === 'hunter' ? 0.4 : e.data.id === 'charger' ? 1.6 : 1.2; }
    if (n < 3) act(e, POWER[e.data.id + n], g.time); // t257: your own monster moves at once, also as a guest
    if (this.host) { this.powers.use(e, n); g.netHook.onPower?.(e, n === 3 ? 4 : n); }
    return true;
  }
  /** Is there a clear line between two points (eye `ha` m up at a, `hb` m at b)? Ground, fort walls and buildings block it. */
  canSee(a: Vec, b: Vec, ha = 1.6, hb = 1): boolean {
    const m = this.g.map, L = dist(a, b), n = Math.max(1, Math.ceil(L / this.px(1))), za = (this.g.tunnels.floorOf(a) ?? standH(m, a.x, a.y)) + ha, zb = (this.g.tunnels.floorOf(b) ?? standH(m, b.x, b.y)) + hb;
    for (let i = 1; i < n; i++) {
      const t = i / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      const shut = this.g.tunnels.earth(x, y, za + (zb - za) * t); if (shut) return false;
      if (shut == null && standH(m, x, y) > za + (zb - za) * t || (this.g.blocks.depth(x, y) > 0.35 && za + (zb - za) * t < standH(m, x, y) + FLY.roofM)) return false;
    }
    return true;
  }
  private bite(g: Game, e: Enemy, tgt: Unit | Tower, dmg: number) {
    if (tgt instanceof Unit && g.tunnels.apart(e, tgt)) return; // t288: not through the ground
    dmg *= e.armK * g.webs.meal(e, tgt) * (e.fogT > 0 ? FOG.bite : 1);
    const took = tgt instanceof Unit ? tgt.takeDamage(g, dmg, { x: e.x, y: e.y, k: 'bite', e, slay: e.data.webber && !this.tamed(e) && g.webs.tied(e, tgt) }) : (tgt.takeDamage(g, e.data.webber && g.webs.tied(e, tgt) ? 1e6 : dmg), dmg); if (took <= 0) return; // t214: caught on the shield
    if (tgt instanceof Unit) { const p = this.player(tgt.squad.owner); if (p) { p.hurtT = 0; this.medals.hurt(p); } }
    if (Math.random() < 0.35) g.fx({ kind: 'text', x: tgt.x, y: tgt.y - 24, text: 'CHOMP', color: '#ff8a5a', dur: 0.45 });
    g.fx({ kind: 'splat', x: (tgt.x + e.x) / 2, y: (tgt.y + e.y) / 2, r: 10, color: '#c0392b', dur: 0.25 });
  }
  /** Step toward `ang`, sliding around rocks / towers / water (tries ±35° / 70° / 105°). */
  private moveMonster(g: Game, e: Enemy, ang: number, step: number, axes = false, climb = false) {
    if (step <= 0) return;
    const side = e.ov.side;
    for (const off of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const a = ang + off * side, nx = e.x + Math.cos(a) * step, ny = e.y + Math.sin(a) * step;
      if (this.rounds && !climb && Math.abs(standH(g.map, nx, ny) - standH(g.map, e.x, e.y)) > Math.max(.26, step * this.S * 1.35)) continue;
      if (g.tunnels.wall(e, nx, ny)) continue; // t288
      if (g.walkable(nx, ny, e.x, e.y, climb)) { e.x = nx; e.y = ny; if (off) { e.ov.stuckT += step; if (e.ov.stuckT > 220) { e.ov.side = -side; e.ov.stuckT = 0; } } else e.ov.stuckT = 0; return; }
      if (axes) break;
    }
    if (axes) { const nx = e.x + Math.cos(ang) * step, ny = e.y + Math.sin(ang) * step; if (g.walkable(nx, e.y, e.x, e.y)) e.x = nx; else if (g.walkable(e.x, ny, e.x, e.y)) e.y = ny; }
  }
  /** t137: the hunting flow field (see flow.ts): a few grid rows reclassified per tick, re-flooded from the survivors ~3x/s. */
  flow: FlowField | null = null; private flowT = 0; flowSteps = 0;
  private stepFlow(g: Game, dt: number) {
    const f = (this.flow ??= new FlowField(g.map.width, g.map.height, this.px(2)));
    f.classify((x, y) => g.walkable(x, y), 4);
    if (!f.ready || (this.flowT -= dt) > 0) return;
    this.flowT = 0.3;
    const src = g.prey.filter((u) => u.alive && u.dropT <= 0);
    f.flood(src, this.layout ? (ax, ay, bx, by) => this.gateBlocks(ax, ay, bx, by) : undefined);
  }
  /** t141: per-bug navmesh routes (re-planned every ~0.7 s or when the prey moves 3 m). */
  private routes = new WeakMap<Enemy, { pts: PathPt[] | null; t: number; tx: number; ty: number }>(); navSteps = 0;
  /** Heading along the navmesh route to the prey, or null when the route is a straight line / there is none (see nav.ts). */
  private navHeading(g: Game, e: Enemy, tgt: { x: number; y: number }, nav: MorroNav, dt: number): number | null {
    let r = this.routes.get(e);
    if (!r) { r = { pts: null, t: (e.uid % 7) * 0.1, tx: tgt.x, ty: tgt.y }; this.routes.set(e, r); } // staggered first plan
    r.t -= dt;
    if (r.t <= 0 || Math.hypot(tgt.x - r.tx, tgt.y - r.ty) > this.px(3)) {
      r.t = 0.7; r.tx = tgt.x; r.ty = tgt.y;
      r.pts = nav.path(e.x, e.y, rawH(g.map, e.x, e.y), tgt.x, tgt.y, rawH(g.map, tgt.x, tgt.y));
    }
    const p = r.pts; if (!p) return null;
    while (p.length > 1 && Math.hypot(p[0].x - e.x, p[0].y - e.y) < this.px(1)) p.shift();
    if (p.length < 2) return null; // the last leg is straight: pack steering / flanking take it from here
    return Math.atan2(p[0].y - e.y, p[0].x - e.x);
  }
  /** t140: yuka pack steering, synced once per sim step (host only). */
  pack: PackSteer | null = null;
  private stepPack(g: Game, dt: number) {
    const p = (this.pack ??= new PackSteer(this.S));
    const bugs = g.enemies.filter((e) => e.alive && e.hunt && !e.manual && !e.data.mirror).map((e) => ({ key: e, x: e.x, y: e.y, speedM: e.data.speed * this.K * this.S }));
    p.update(dt, g.prey.filter((u) => u.alive && u.dropT <= 0), bugs);
  }
  /** Is this survivor led by the computer? (then others may nudge it aside) */
  botUnit(u: Unit) { return this.players.some((p) => p.bot && p.unit === u); }
  /** Is a step sideways level enough for a walking monster (the rule of moveMonster)? */
  levelStep(x0: number, y0: number, x: number, y: number) { const m = this.g.map; return Math.abs(standH(m, x, y) - standH(m, x0, y0)) <= Math.max(0.26, Math.hypot(x - x0, y - y0) * this.S * 1.35); }
  /** Keep the flyers from stacking into one blob (whoever walks: src/game/crowd.ts). */
  private separate(g: Game, e: Enemy, me: number) {
    if (e.ov.alt == null) return;
    for (const o of g.enemies) {
      if (o === e || !o.alive || !o.hunt || (o.ov.alt != null) !== (e.ov.alt != null) || (e.manual && o.ov.mother === e.uid)) continue; // t240: a blimp overhead shoves nobody; your own brood makes way
      const dx = e.x - o.x, dy = e.y - o.y, dd = Math.hypot(dx, dy), want = this.px((me + this.bodyM(o)) * 0.9);
      if (dd > 0.01 && dd < want) { const push = (want - dd) * 0.25, nx = e.x + (dx / dd) * push, ny = e.y + (dy / dd) * push; if (g.walkable(nx, ny, e.x, e.y)) { e.x = nx; e.y = ny; } }
    }
  }
  /** Visual body radius (m) of a monster, matching the first-person model scale. */
  bodyM(e: Enemy) { return (BODY_M[e.data.id] ??= Math.max(0.35, e.data.radius * 0.05 * 1.15)) * (e.ov.brute ? SURV.bruteScale : 1); }
  unitBody(u: Unit) { return ovUnit(u.data.id).body; }

  // ------------------------------------------------------------------ network (host -> clients)
  snapshot(uidOf: (o: object) => number = (o) => (o as { uid: number }).uid): Snap {
    return {
      ph: this.phase, tl: Math.round(this.timeLeft * 10) / 10, tt: this.total, ...(this.endless ? { el: Math.round(this.elapsed * 10) / 10, ...(this.fog.kind ? { fg: [HUNT_FOG.kinds.indexOf(this.fog.kind), Math.ceil(this.fogLeft)] } : {}) } : {}), res: this.result, fd: this.feed, ...((mr) => (mr ? { mr } : {}))(this.g.mirrors.snap(uidOf)), ...(this.powers.lobs.length ? { lb: this.powers.snap() } : {}), ml: this.players.flatMap((p) => { const u = p.unit; const dark = u?.manual?.lamp === false; return u?.alive && (u.mel || u.sword || dark) ? [[uidOf(u), (u.sword ? 1 : 0) | (dark ? 2 : 0), ...(this.g.melee.snap(u) ?? [])]] : []; }), md: this.medals.snap(),
      pl: this.players.map((p) => [p.pid, p.hive ? 2 : p.bot ? 1 : 0, p.role, p.cls, p.mon, p.points, p.earned, p.kills, p.deaths, Math.round(p.respawnT * 10) / 10, p.towers, p.unit ? uidOf(p.unit) : -1, p.enemy ? uidOf(p.enemy) : -1, p.perks.join(','), p.forge, Math.round(p.furyT), p.fp.join(','), p.downs, Math.round(p.bodyX), Math.round(p.bodyY), Math.round(p.reviveK * 100) / 100, p.reviver, Math.ceil(this.safeLeft(p)), p.falls, p.hunts, p.side ? 1 : 0]),
      ...(this.hiveRounds ? {} : { st: this.stations.map((s) => [s.id, Math.round(s.x), Math.round(s.y)] as [string, number, number]), ev: [this.drop ? Math.round(this.drop.x) : -1, this.drop ? Math.round(this.drop.y) : -1, Math.round((this.drop?.t ?? 0) * 10) / 10, Math.round(this.surgeLeft * 10) / 10, Math.round(this.surgeT * 10) / 10, this.final ? 1 : 0, this.brute?.alive ? uidOf(this.brute) : -1, this.surgeN, this.dropsOpened, this.surgesHeld, ...this.uplink.snap()] }),
      ...(this.hiveRounds ? { rd: [this.round, this.roundLeft, Math.round(this.restT * 10) / 10, this.swarm ? 1 : 0, this.roundTotal, Math.round(this.elapsed), this.fog.kind ? HUNT_FOG.kinds.indexOf(this.fog.kind) + 1 : 0], st: this.stations.map((s) => [s.id, Math.round(s.x), Math.round(s.y)] as [string, number, number]), og: this.gatesOpen.join(',') } : {}),
    };
  }
  /** Client: mirror the host state; `local(hostUid)` resolves to the mirrored entity. */
  applySnap(s: Snap, local: (uid: number) => object | undefined) {
    this.phase = s.ph as Overrun['phase']; this.timeLeft = s.tl; this.total = s.tt; if (s.el != null) { this.elapsed = s.el; this.fogLeft = s.fg?.[1] ?? 0; this.fog.set(s.fg ? HUNT_FOG.kinds[s.fg[0]]?.id : null); } this.result = s.res as Overrun['result'];
    for (const [n, t, hv] of s.fd) if (n > this.feedN) { this.feedN = n; this.feed.push([n, t]); if (this.feed.length > 6) this.feed.shift(); if (!hv || this.onHive) this.onFeed(t); }
    if (s.rd) { [this.round, this.roundLeft, this.restT] = s.rd; this.swarm = !!s.rd[3]; this.roundTotal = s.rd[4]; this.elapsed = s.rd[5] ?? 0; this.fog.set(HUNT_FOG.kinds[(s.rd[6] ?? 0) - 1]?.id); }
    for (const p of this.players) if (p.unit) p.unit.lampOff = false;
    if (s.ml) for (const [uid, sw, ...m] of s.ml) { const u = local(uid) as Unit | undefined; if (!u) continue; const own = u === this.me?.unit && !!u.manual; if (!own) { u.sword = !!(sw & 1); u.lampOff = !!(sw & 2); } this.g.melee.load(u, m.length ? m : null, own); }
    this.powers.load(s.lb ?? []); this.medals.load(s.md); if (s.mr) this.g.mirrors.load(s.mr, local); // t270
    if (s.st) this.stations = s.st.map(([id, x, y]) => ({ id, x, y }));
    if (s.og != null) for (const id of s.og ? s.og.split(',') : []) this.openGate(id);
    if (s.ev) {
      const [dx, dy, dt, sl, st, fi, bu, sn, dop, sh, ux, uy, uh] = s.ev; this.uplink.load(ux ?? -1, uy ?? -1, uh ?? 0);
      this.drop = dx >= 0 ? { x: dx, y: dy, t: dt } : null; this.surgeLeft = sl; this.surgeT = st; this.final = !!fi; this.surgeN = sn; this.dropsOpened = dop; this.surgesHeld = sh;
      const b = bu >= 0 ? (local(bu) as Enemy | undefined) ?? null : null; if (b) b.ov.brute = true; this.brute = b;
    }
    if (this.players.length > s.pl.length) { const on = new Set(s.pl.map((r) => r[0])); this.players = this.players.filter((p) => on.has(p.pid)); }
    for (const row of s.pl) {
      const [pid, bot, role, cls, mon, pts, earned, kills, deaths, rt, towers, uu, eu, pk, fg, fy, fp, dn, bx, by, rk, rv, sf, fl, hu, sd] = row as [number, number, OvRole, string, string, number, number, number, number, number, number, number, number, string?, number?, number?, string?, number?, number?, number?, number?, number?, number?, number?, number?, number?];
      let p = this.player(pid); if (!p) { p = this.newPlayer(pid, !!bot); this.players.push(p); }
      Object.assign(p, { hive: bot === 2, role, cls, mon, points: pts, earned, kills, deaths, respawnT: rt, towers, unitUid: uu, enemyUid: eu, perks: pk ? pk.split(',') : [], forge: fg ?? 0, furyT: fy ?? 0, fp: fp ? fp.split(',') : [], downs: dn ?? 0, bodyX: bx ?? 0, bodyY: by ?? 0, reviveK: rk ?? 0, reviver: rv ?? -1, safe: sf ?? 0, falls: fl ?? 0, hunts: hu ?? 0, side: sd ? 'hive' : undefined });
      p.unit = uu >= 0 ? (local(uu) as Unit | undefined) ?? null : null;
      p.enemy = eu >= 0 ? (local(eu) as Enemy | undefined) ?? null : null;
    }
  }

  checkpoint(): OvSave | null {
    if (this.phase !== 'live' || this.rounds || !this.host) return null;
    return { round: this.hiveRounds && this.restT <= 0 ? Math.max(0, this.round - 1) : this.round, el: Math.round(this.elapsed), tl: Math.round(this.timeLeft), gates: [...this.gatesOpen], sn: this.surgeN, bo: this.rota, ...(this.g.levi.woke ? { lv: 1 } : {}), dop: this.dropsOpened, sh: this.surgesHeld,
      pl: this.players.map((p) => ({ ...Object.fromEntries(KEEP.map((k) => [k, p[k]])), ...(!p.hive && (p.role === 'turned' || p.role === 'turning') ? { side: 'hive' } : {}) }) as Partial<OvPlayer>),
      tw: this.g.towers.filter((t) => t.alive).map((t) => [t.data.id, Math.round(t.x), Math.round(t.y), t.tier, -1, t.owner, upKey(t.up)]), ...(this.g.blocks.state()?.length ? { bk: this.g.blocks.state()! } : {}), ...(this.g.craters.list.length ? { cr: this.g.craters.state() } : {}), ...(this.g.tunnels.list.length ? { tn: this.g.tunnels.state() } : {}) };
  }
  restore(c: OvSave) {
    const g = this.g; g.blocks.load(c.bk); g.craters.load(c.cr); g.tunnels.load(c.tn);
    this.players = c.pl.map((k) => ({ ...this.newPlayer(k.pid!, !!k.bot), ...k, downs: Math.min(k.downs ?? 0, DOWN.falls - 1) }));
    if (this.players.some((p) => p.cls)) this.beginLive(false); this.rota = c.bo ?? -1;
    for (const p of this.players) if (p.unit) { this.applyPerks(p); p.unit.resyncTier(g); p.unit.health.hp = p.unit.health.max; }
    for (const id of c.gates) this.openGate(id);
    for (const [id, x, y, tier, br, owner, up] of c.tw) {
      try {
        const s = g.placementSpot(id, { x, y }); if (!s) continue;
        const t = new Tower(towerById(id), { ...g.grid.worldToCell({ x: s.x ?? x, y: s.y ?? y }), x: s.x, y: s.y }, g);
        t.owner = owner; g.occupyTower(t); g.towers.push(t); g.losVer++; const p = this.player(owner); if (p) p.towers++;
        t.loadUp(g, up ?? upFromTier(tier, br));
      } catch { /* tower id gone */ }
    }
    this.round = c.round; this.elapsed = c.el; this.timeLeft = c.tl; if (c.lv) this.g.levi.woke = true; while (this.leviAt <= this.elapsed) this.leviAt += LEVI.every; while (this.fogAt <= this.elapsed) { this.fogAt += HUNT_FOG.again; this.fogN++; } this.weaverCame = this.endless && this.elapsed >= ENDLESS.bossFirst; this.weaverT = ENDLESS.bossEvery; while (this.bossStep < SURV.bossAt.length && this.prog >= SURV.bossAt[this.bossStep][0]) this.bossStep++; this.surgeN = c.sn; this.dropsOpened = c.dop; this.surgesHeld = c.sh;
    this.restT = this.spawnT = 12; // time for the others to get back in
  }

  // ------------------------------------------------------------------ test hooks
  hooks() {
    const g = this.g;
    return {
      ov: this,
      state: () => ({ phase: this.phase, timeLeft: this.timeLeft, endless: this.endless, elapsed: this.elapsed, total: this.total, result: this.result, gstate: g.state, mobs: this.mobs.size,
        monsters: g.enemies.filter((e) => e.alive && e.hunt).length, towers: g.towers.filter((t) => t.alive).map((t) => ({ id: t.data.id, owner: t.owner, x: Math.round(t.x), y: Math.round(t.y) })),
        players: this.players.map((p) => ({ pid: p.pid, bot: p.bot, hive: !!p.hive, role: p.role, cls: p.cls, mon: p.mon, points: p.points, earned: p.earned, kills: p.kills, deaths: p.deaths, respawnT: p.respawnT, towers: p.towers, downs: p.downs, body: p.role === 'down' ? { x: Math.round(p.bodyX), y: Math.round(p.bodyY) } : null, reviveK: p.reviveK, reviver: p.reviver, revives: p.revives ?? 0, fp: [...p.fp], perks: [...p.perks], forge: p.forge,
          unit: p.unit ? { id: p.unit.data.id, x: Math.round(p.unit.x), y: Math.round(p.unit.y), hp: Math.round(p.unit.health.hp), max: Math.round(p.unit.health.max), manual: !!p.unit.manual } : null,
          enemy: p.enemy ? { id: p.enemy.data.id, x: Math.round(p.enemy.x), y: Math.round(p.enemy.y), hp: Math.round(p.enemy.hp), max: p.enemy.maxHp, manual: !!p.enemy.manual } : null })) }),
      setTime: (s: number) => { if (this.endless) { this.elapsed = s; return; } this.timeLeft = Math.max(0, s); if (this.timeLeft <= 0 && this.phase === "live") this.end("survivors"); },
      noSpawn: (on: boolean) => { this.noSpawn = on; if (on) for (const p of this.players) { if (p.unit) p.unit.safeUntil = -1; if (p.enemy) p.enemy.safeUntil = -1; } },
      /** t214: take away the perks everybody started with */
      bare: () => { for (const p of this.players) { p.fp = []; if (p.unit?.alive) this.applyPerks(p); } },
      /** t141: the navmesh route between two map points (null = none reaches) */
      navPath: (ax: number, ay: number, bx: number, by: number) => morroNav()?.path(ax, ay, rawH(g.map, ax, ay), bx, by, rawH(g.map, bx, by)) ?? null,
      addPoints: (n: number, pid = this.localPid) => { const p = this.player(pid); if (p) { p.points += n; p.earned += n; } return p?.points ?? 0; },
      /** Spawn AI monsters right next to a survivor (default: the local one). */
      spawnNear: (id: string, n = 1, distPx = 60, pid = this.localPid) => {
        const u = this.player(pid)?.unit ?? this.survivors()[0]?.unit; if (!u) return 0;
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; this.spawnMob(id, this.landNear({ x: u.x + Math.cos(a) * distPx, y: u.y + Math.sin(a) * distPx }), 1); }
        return n;
      },
      killUnit: (pid = this.localPid) => { const u = this.player(pid)?.unit; if (!u?.alive) return false; u.safeUntil = -1; u.takeDamage(g, 1e6); return !u.alive; },
      /** t197: how many times a player has already fallen (1 = the next fall turns them) */
      setDowns: (n: number, pid = this.localPid) => { const p = this.player(pid); if (p) p.downs = n; },
      revive: (pid: number, by = this.localPid) => { const p = this.player(by); return p ? this.startRevive(p, pid) : 'no player'; },
      /** t197: what the AI squadmates are doing; and a switch that leaves them standing still */
      brains: () => this.brains?.info() ?? [],
      noBrains: (on: boolean) => { (this.brains ??= new BotBrains(this)).off = on; },
      /** t212: medals and streaks */
      medals: (pid = this.localPid) => { const r = this.medals.row(pid); return { ...r, ready: [...r.ready], got: { ...r.got }, ev: r.ev.map((q) => q[1]), ships: this.medals.ships.length, recon: this.medals.reconT, mark: this.medals.mark }; },
      giveReward: (id: 'recon' | 'mortar' | 'gunship', pid = this.localPid) => { this.medals.row(pid).ready.push(id); },
      killMobs: () => { let n = 0; for (const e of this.mobs) if (e.alive) { e.alive = false; n++; } return n; },
      skipRespawn: () => { for (const p of this.players) if (p.role === 'turning') p.respawnT = 0; },
      rounds: () => ({ on: this.hiveRounds, round: this.round, left: this.roundLeft, toSpawn: this.toSpawn, rest: this.restT, swarm: this.swarm, total: this.roundTotal, stations: this.stations.map((s) => ({ ...s })) }),
      /** test: skip the breather / jump to a round (the next round to start is n) */
      nextRound: (n?: number) => { for (const e of this.mobs) e.alive = false; this.mobs.clear(); this.round = (n ?? this.round + 1) - 1; this.startRound(); return this.round; },
      gates: () => ({ open: [...this.gatesOpen], zones: [...this.zones], closed: this.closedGates().map((gt) => ({ id: gt.id, a: gt.a, b: gt.b })) }),
      openGate: (id: string) => { this.openGate(id); return [...this.gatesOpen]; },
      buy: (id: string, pid = this.localPid) => { const p = this.player(pid); return p ? this.buy(p, id) : 'no player'; },
      perks: (pid = this.localPid) => { const p = this.player(pid), u = p?.unit; return p ? { perks: [...p.perks], forge: p.forge, furyT: p.furyT, dmg: u?.pkDmg, rate: u?.pkRate, speed: u?.pkSpeed, hpMax: u ? Math.round(u.health.max) : 0 } : null; },
      /** t143: event state, and test triggers */
      events: () => ({ drop: this.drop ? { ...this.drop } : null, dropT: this.dropT, surging: this.surging, surgeLeft: this.surgeLeft, surgeT: this.surgeT, surgeN: this.surgeN, final: this.final, dropsOpened: this.dropsOpened, surgesHeld: this.surgesHeld,
        brute: this.brute?.alive ? { hp: Math.round(this.brute.hp), max: this.brute.maxHp, id: this.brute.data.id, x: Math.round(this.brute.x), y: Math.round(this.brute.y) } : null }),
      noEvents: (on: boolean) => { this.noEvents = on; },
      landDrop: () => { this.landDrop(0.3); return this.drop ? { ...this.drop } : null; },
      surgeNow: (n?: number) => { if (n != null) this.surgeN = n - 1; this.surgeT = 0.01; this.warned = true; this.surgeLeft = 0; },
      teleport: (x: number, y: number, pid = this.localPid) => { const u = this.player(pid)?.unit; if (u) { u.x = x; u.y = y; } return !!u; },
    };
  }
}
