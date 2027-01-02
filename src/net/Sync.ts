// =============================================================================
// SYNC: host-authoritative multiplayer on top of the single-player Game.
//  * HOST runs the real simulation. Every player action (its own included) goes
//    through exec(pid, …): permission check -> swap that player's wallet into
//    g.res / energy / cooldowns -> run the normal Game method -> swap back.
//  * CLIENTS run a MIRROR: the same Game, but g.net='client' freezes the wallet,
//    blocks spawns / damage / leaks, and actions become commands sent to the
//    host. ~15 Hz snapshots reconcile entities (enemies blended along their path,
//    troops lerped), so motion stays smooth between snapshots.
//  * Events (pings, combos, telegraphs, spells, power casts, game over, toasts
//    meant for one player) are sent immediately as reliable messages.
// Single player never constructs this class, so it is completely unaffected.
// =============================================================================
import { isLevi } from '../game/leviathan';
import { charmFx, type CharmFx } from '../game/charmPowers';
import type { RollState } from '../game/roller';
import type { ChuState } from '../game/chupa'; import type { DigState } from '../game/digger';
import type { DrakeState } from '../game/dragon';
import { actHit } from '../game/acts';
import { ENEMIES } from '../data/enemies';
import type { DayTime } from '../data/daytime';
import type { Game, PingKind } from '../game/Game';
import { Tower } from '../entities/Tower';
import { cleanUp, upKey } from '../data/paths';
import { Squad, Unit, WorkerUnit } from '../entities/Unit';
import { Building, BuildPad } from '../entities/Building';
import { Enemy } from '../entities/Enemy';
import { Pickup, type PickupKind } from '../entities/Pickup';
import { Barrier, EnvStructure, Obstacle, gEnter, gLeave, type Garrisonable } from '../entities/Garrison';
import { Shortcut } from '../systems/Shortcuts';
import { towerById } from '../data/towers';
import { unitById } from '../data/units';
import { buildingById } from '../data/buildings';
import type { NetSession, Msg } from './Net';
import { Versus } from './Versus';
import type { DifficultyId } from '../data/difficulty';
import { PCOLORS } from '../core/players';
import { callOf, setNicks } from './names';
import { setLastRoom } from './Net';
import { keepRoom, dropRoom, type RoomSave } from './room';
import { applySave, snapshot as tdSnapshot } from '../game/Save';
import type { OvSave } from '../overrun/Overrun';
import { BOSS_TELL, BOSS_TELL_ME } from '../overrun/data';
import type { Vec } from '../core/types';
import { DEATH_CAUSES } from '../systems/Deaths';
import { NUKE } from '../data/abilities';

export type Mode = 'coop' | 'versus' | 'overrun';
export interface MpSettings { mode: Mode; map: string; diff: DifficultyId; credits: number; waveTimer: number; speed: 1 | 2; matchMin: number; hostRole: 'defender' | 'invader'; /** t78 Overrun: AI squadmates */ ovBots?: number; /** t242: AI players on the hive's side */ ovHive?: number; /** t215 day / night, for everybody in the room */ time?: DayTime }
export interface PlayerInfo { pid: number; name: string; ready: boolean; /** t234: their name and friend code */ nick?: string; code?: string }
export const DEFAULT_SETTINGS: MpSettings = { mode: 'coop', map: 'tropical', diff: 'medium', credits: 650, waveTimer: 25, speed: 1, matchMin: 8, hostRole: 'defender' };
export const SNAP_HZ = 15, SNAP_HZ_BIG = 10; // a phone hosting five or more players has to upload all of it

export type Wallet = { res: ReturnType<Game['res']['dump']>; energy: number; powerCd: Record<string, number>; deployCd: Record<string, number> };
type Ref = { $: string; u?: number; i?: number; p?: number; x?: number; y?: number };

/** Game methods that become network commands on a client (and permission-checked on the host). */
const G_METHODS = ['placeTower', 'placeBarrier', 'sellTower', 'moveTower', 'cycleTargeting', 'setTargeting', 'deploySquad', 'moveSquad', 'moveGroup', 'patrolSquad', 'setStance',
  'garrisonSquad', 'ungarrisonSquad', 'useAbility', 'researchUnit', 'buyArmory', 'buildOnPad', 'demolish', 'setRally', 'castPower', 'orderOrganizeFarms', 'demolishShortcut', 'startFreeplay', 'setAutoArmy', 'setSquadAuto', 'possessCtl', 'toggleVehicle', 'fuseTowers', 'fuseRecipe', 'buyOverload', 'activateRage', 'setContract', 'setOverloadRoute', 'pickBonus'] as const;
/** Applied optimistically on the client too (instant response; the snapshot corrects). */
const OPTIMISTIC = new Set(['possessCtl', 'moveSquad', 'moveGroup', 'moveTower', 'patrolSquad', 'setStance', 'setTargeting', 'cycleTargeting']);
/** Proto methods (Tower / Building instances). */
const P_METHODS: [typeof Tower | typeof Building | typeof Barrier, string, string][] = [[Tower, 'upgrade', 'tw.upgrade'], [Barrier, 'upgrade', 'br.upgrade'], [Tower, 'useAbility', 'tw.useAbility'], [Building, 'upgrade', 'bd.upgrade'], [Building, 'enqueue', 'bd.enqueue'], [Building, 'cancel', 'bd.cancel']];
let ACTIVE: Sync | null = null;
const r2 = (v: number) => Math.round(v * 100) / 100;
let patched = false;
function patchProtos() {
  if (patched) return; patched = true;
  for (const [C, m, key] of P_METHODS) {
    const proto = C.prototype as unknown as Record<string, (...a: unknown[]) => unknown>;
    const orig = proto[m];
    ORIG[key] = orig;
    proto[m] = function (this: unknown, ...a: unknown[]) {
      const g = a[0] as Game, rest = a.slice(1), s = ACTIVE;
      if (!s || s.inExec || g.net === 'solo') return orig.call(this, g, ...rest);
      return s.local(key, [this, ...rest]);
    };
  }
}
const ORIG: Record<string, (...a: unknown[]) => unknown> = {};

/** t103: element statuses packed into the enemy flag field (bits 3..8) so co-op / versus clients see icons + tints. */
const elemBits = (e: Enemy) => { const s = e.el; return (s.wet > 0 ? 8 : 0) | (s.burn > 0 ? 16 : 0) | (s.chill > 0 ? 32 : 0) | (s.shock > 0 ? 64 : 0) | (s.frozenT > 0 ? 128 : 0) | (s.steamT > 0 ? 256 : 0); };
export class Sync {
  readonly isHost: boolean;
  inExec = false;
  /** Host: wallets of every player whose money is NOT currently in g.res. */
  wallets = new Map<number, Wallet>();
  resPid = 0;
  allowAlly = new Map<number, boolean>();
  players: PlayerInfo[];
  versus: Versus | null = null;
  /** Co-op auto wave timer (host). */
  waveCountdown = 0;
  /** t107: last death-event seq already shipped in a snapshot. */
  private deSent = 0;
  private snapT = 0; private heldT = 0;
  private gOrig: Record<string, (...a: unknown[]) => unknown> = {};
  /** Client: host uid -> local object, and back. */
  private h2l = new Map<number, object>();
  private l2h = new WeakMap<object, number>();
  /** Client: last snapshot (for HUD / tests). */
  last: Record<string, unknown> | null = null;
  snaps = 0;
  allCredits: number[] = [];
  /** UI hooks (NetHud). */
  onEvent: (ev: Record<string, unknown>) => void = () => {};
  onPlayers: () => void = () => {};
  /** fractions of a coin still owed, per player and currency */
  private carry = new Map<string, number>();

  constructor(readonly g: Game, readonly net: NetSession, readonly settings: MpSettings, players: PlayerInfo[], readonly localPid: number, resume?: RoomSave) {
    this.run = net.run; g.roomCode = net.code;
    this.isHost = net.role === 'host';
    this.players = players; setNicks(players);
    ACTIVE = this; patchProtos();
    g.net = this.isHost ? 'host' : 'client';
    g.mode = settings.mode;
    g.localPid = g.actingPid = localPid;
    g.speed = settings.speed;
    if (settings.mode === 'versus') this.resPid = this.defenderPid;
    // starting resources (host setting) for every wallet
    g.res.load({ ...g.res.dump(), credits: settings.credits, scrap: 0 }, true);
    if (this.isHost) {
      for (const p of players) if (p.pid !== this.resPid) this.wallets.set(p.pid, { res: { ...g.res.dump() }, energy: g.energy, powerCd: {}, deployCd: {} });
      g.holds = (pid) => this.creditsOf(pid);
      if (settings.mode === 'coop') g.res.splitHook = (amt, type) => this.split(amt, type);
      if (settings.mode === 'overrun') g.waves.start = () => false; // t78: the Overrun director replaces waves
      if (settings.mode === 'versus') {
        this.versus = new Versus(settings.matchMin * 60, this.invaderPid, this.defenderPid);
        this.versus.emit = (ev) => this.event(ev);
        (g as unknown as { versus: Versus }).versus = this.versus;
        g.waves.start = () => false; // no scripted waves in versus: the invader is the wave
      }
      this.waveCountdown = settings.mode === 'coop' ? settings.waveTimer : 0;
      // t36: one free Sprout Farmhand per defending player (co-op: everyone; versus: the defender)
      if (settings.mode !== 'overrun' && !resume) for (const pid of settings.mode === 'versus' ? [this.defenderPid] : players.map((p) => p.pid)) g.spawnFreeCollector(pid);
      if (resume) { // t226: the same match again, after the host's page was gone
        if (resume.td) { this.inExec = true; const h = g.res.splitHook; g.res.splitHook = null; try { applySave(g, resume.td); } finally { this.inExec = false; g.res.splitHook = h; } }
        for (const [pid, w] of resume.wallets) if (pid === this.resPid) this.loadWallet(w); else this.wallets.set(pid, w);
      }
      g.netHook.onPower = (e, n) => this.event({ k: 'pow', u: e.uid, n, a: r2(e.ang) });
      g.netHook.onDrake = (e) => { const r = e.drg; this.event({ k: 'drg', u: e.uid, s: e.puff ? 'puff' : r?.s ?? '', v: [Math.round(e.x), Math.round(e.y), Math.round(r?.x1 ?? 0), Math.round(r?.y1 ?? 0), r2(e.puff?.a ?? r?.a ?? e.ang), r?.n ?? 0, Math.round(e.progress)] }); }; // t272
      g.netHook.onRoll = (e) => { const r = e.roll; this.event({ k: 'rol', u: e.uid, s: r?.s ?? '', x: Math.round(e.x), y: Math.round(e.y), a: r2(r?.a ?? e.ang), d: r2(r?.dur ?? 0), l: Math.round(r?.left ?? 0), c: r?.crash ? 1 : 0, p: Math.round(e.progress) }); }; // t269
      g.netHook.onDig = (e) => { const d = e.dig, r = Math.round; this.event({ k: 'dig', u: e.uid, s: d?.s ?? '', v: [r2(d?.a ?? e.ang), r2(d?.dur ?? 0), r(e.x), r(e.y), r(d?.tx ?? e.x), r(d?.ty ?? e.y), r(d?.to ?? e.progress), r(e.progress)] }); }; // t300
      g.netHook.onChu = (e) => { const c = e.chu, r = Math.round, prey = c?.prey ? c.prey.uid : -1; this.event({ k: 'chu', u: e.uid, s: c?.s ?? '', o: prey, v: [r2(c?.a ?? e.ang), r2(c?.dur ?? 0), r(c?.x0 ?? e.x), r(c?.y0 ?? e.y), r(c?.tx ?? e.x), r(c?.ty ?? e.y), r(e.progress)] }); }; // t289
      g.netHook.onCharmFx = (e, k, x, y) => this.event({ k: 'chm', u: e.uid, f: k, x: Math.round(x), y: Math.round(y) });
      g.netHook.onCombo = (x, y) => this.event({ k: 'combo', x: Math.round(x), y: Math.round(y) });
      net.onMsg = (pid, m) => this.hostMsg(pid, m);
      const roster = this.everyone = players.map((p) => ({ ...p })), startEnergy = g.energy, startRes = g.res.dump();
      net.onLeave = (pid) => { this.players = this.players.filter((p) => p.pid !== pid); (g.overrun as unknown as { playerLeft(p: number): void } | null)?.playerLeft(pid); g.toast(`${callOf(pid)} disconnected — their towers keep fighting (rejoin with code ${net.code})`, '#ff8a7a'); this.roster(); };
      // rejoin by code: the seat (pid) comes back with its wallet, towers and squads; the next snapshot restores everything
      net.onJoin = (pid) => {
        let info = roster.find((p) => p.pid === pid); const late = !info;
        if (!info) { // a friend who comes in while the match runs: a wallet (and a Farmhand) of their own
          roster.push(info = { pid, name: `P${pid + 1}`, ready: true });
          // co-op: half of what the others have earned on average, or they could not build anything that matters any more
          const all = [g.res.dump(), ...[...this.wallets.values()].map((w) => w.res)], earned = all.reduce((s, r) => s + (r.earned ?? 0), 0) / all.length;
          this.wallets.set(pid, { res: { ...startRes, credits: settings.credits + (settings.mode === 'coop' ? Math.round(earned / 2) : 0), scrap: 0 }, energy: startEnergy, powerCd: {}, deployCd: {} });
          if (settings.mode === 'coop') g.spawnFreeCollector(pid);
        }
        Object.assign(info, net.cards.get(pid)); setNicks([info]); // whoever sits here now
        if (!this.players.some((p) => p.pid === pid)) { this.players.push({ ...info }); this.players.sort((x, y) => x.pid - y.pid); }
        net.send(pid, { t: 'start', settings, players: this.players, rejoin: true });
        (g.overrun as unknown as { playerBack(p: number): void } | null)?.playerBack(pid);
        g.toast(`${callOf(pid)} ${late ? 'joined the match' : 'rejoined'}`, '#8affb0'); this.roster(); this.snapT = 0;
      };
      // whoever came or went while this side was still loading the match
      setTimeout(() => { for (const p of [...this.players]) if (p.pid !== localPid && !net.conns.has(p.pid)) net.onLeave(p.pid); for (const pid of net.conns.keys()) if (!this.players.some((p) => p.pid === pid)) net.onJoin(pid, true); }, 0);
    } else {
      g.res.frozen = true;
      net.onMsg = (_pid, m) => this.clientMsg(m);
      setLastRoom(net.code); dropRoom('guest'); // an older match's copy
      net.onLeave = () => {
        const why = net.endReason; if (why === 'bye') { setLastRoom(null); dropRoom('guest'); }
        g.toast(why === 'bye' ? 'The host left the match' : why === 'replaced' ? 'This match is open in another tab' : 'Lost connection to the host', '#ff6b6b');
        this.onEvent({ k: 'disconnected', why }); if (!why) void this.reconnect();
      };
      g.netCollect = (p, rate, by) => { const u = this.l2h.get(p); if (u !== undefined) { p.alive = false; this.send({ t: 'op', op: 'collect', u, rate, by }); } };
    }
    g.netPause = (on) => this.pause(on);
    // Route every player action through local() (host: permission + wallet swap; client: command)
    const gg = g as unknown as Record<string, (...a: unknown[]) => unknown>;
    for (const m of G_METHODS) { const o = gg[m].bind(g); this.gOrig[m] = o; gg[m] = (...a: unknown[]) => this.local(m, a); }
    const ws = g.waves.start.bind(g.waves); this.gOrig['waves.start'] = ws as never;
    g.waves.start = ((gm: Game) => this.local('waves.start', [gm])) as never;
  }
  get coop() { return this.settings.mode === 'coop'; }
  /** t78: Overrun (first-person survival vs the hive). */
  get ovr() { return this.settings.mode === 'overrun'; }
  get defenderPid() { return this.settings.hostRole === 'defender' ? 0 : 1; }
  get invaderPid() { return this.settings.hostRole === 'defender' ? 1 : 0; }
  get localRole(): 'coop' | 'defender' | 'invader' { return this.coop || this.ovr ? 'coop' : this.localPid === this.defenderPid ? 'defender' : 'invader'; }
  color(pid: number) { return PCOLORS[pid] ?? '#fff'; }
  dispose() { if (ACTIVE === this) ACTIVE = null; this.gone = true; if (!this.isHost) setLastRoom(null); this.net.close(); }
  private gone = false;
  private run: string;
  /** host: everybody who has a seat, connected or not */
  private everyone: PlayerInfo[] = [];
  /** guest: there is a copy of the match here to carry on with */
  haveCopy = false;
  /** t226 host: keep a checkpoint of the match; `share` also sends it to the guests. */
  checkpoint(share = false) {
    const g = this.g; if (!this.isHost || this.settings.mode === 'versus' || this.gone) return;
    const ov = (g.overrun as unknown as { checkpoint(): OvSave | null } | null)?.checkpoint();
    if (g.state !== 'playing' || (this.ovr && !ov)) return;
    const s: RoomSave = { code: this.net.code, at: Date.now(), settings: this.settings, players: this.everyone, me: 0,
      wallets: [[this.resPid, this.walletOf()], ...[...this.wallets].filter(([p]) => p !== this.resPid)], ...(ov ? { ov } : { td: tdSnapshot(g, this.settings.diff) }) };
    if (share) this.net.broadcast({ t: 'ck', d: s });
    keepRoom('host', { ...s, tok: this.net.tok, seats: this.net.seatList });
  }
  /** Client: the link dropped. Keep trying the same room for a few minutes; the host kept the seat, and its next snapshot restores everything. */
  private async reconnect() {
    const until = performance.now() + 10 * 60000, t0 = performance.now();
    for (let n = 1; !this.gone && performance.now() < until; n++) {
      this.onEvent({ k: 'reconnecting', n, take: this.haveCopy && performance.now() - t0 > 15000 });
      try {
        await this.net.rejoin();
        if (this.net.pid !== this.localPid || this.net.run !== this.run) { location.reload(); return; } // another seat, or the host's page came back and rebuilt the match: load it afresh
        this.g.toast('Back in the match', '#8affb0'); this.onEvent({ k: 'reconnected' }); return;
      } catch { if (this.gone) return; await new Promise((r) => setTimeout(r, Math.min(5000, 800 * n))); }
    }
    if (!this.gone) this.onEvent({ k: 'disconnected', why: 'gaveup', take: this.haveCopy });
  }
  /** Host: who is in the match right now, for everyone's HUD. */
  private roster() { this.onPlayers(); this.net.broadcast({ t: 'roster', players: this.players }); }

  // ------------------------------------------------------------------ actions
  /** Entry point for every local action. */
  local(name: string, args: unknown[]): unknown {
    if (this.g.aiDepth > 0 && this.gOrig[name]) return this.gOrig[name](...args); // Auto Army (host sim) orders
    if (this.isHost) return this.exec(this.localPid, name, args);
    // client: optimistic visuals for orders, then ship the command
    let ret: unknown = null;
    if (OPTIMISTIC.has(name)) { this.inExec = true; try { ret = this.gOrig[name](...args); } finally { this.inExec = false; } }
    if (!this.allowedLocal(name, args)) return name === 'deploySquad' || name === 'buildOnPad' ? null : false;
    this.send({ t: 'cmd', n: name, a: this.ser(args) });
    if (name === 'castPower') this.g.sfx('command');
    // truthy results let the UI leave placement mode; object-returning calls return null (snapshot brings the object)
    if (name === 'deploySquad' || name === 'buildOnPad') return null;
    return ret ?? true;
  }
  /** Client-side early rejection with a friendly toast (the host re-checks everything). */
  private allowedLocal(name: string, args: unknown[]): boolean {
    const why = this.deny(this.localPid, name, args);
    if (why) { this.g.toast(why, '#ff8a7a'); this.g.sfx('error'); return false; }
    return true;
  }
  /** Permission rules. Returns a reason string when the action is not allowed. */
  deny(pid: number, name: string, args: unknown[]): string | null {
    const g = this.g;
    if (this.ovr) {
      // t78 Overrun: you drive only your own survivor / turned monster; towers are bought through the 'ov' op
      const a0 = args[0];
      if (name === 'possessCtl') return (a0 instanceof Unit && a0.squad.owner === pid) || (a0 instanceof Enemy && a0.turnedBy === pid) ? null : 'You can only control your own survivor or monster';
      if (['useAbility', 'setTargeting', 'setStance'].includes(name)) return a0 instanceof Squad && a0.owner === pid ? null : 'Not your unit';
      // Parked Raider Buggies / Bulwark Scorpions: climb into / out of your own survivor only (the host decides, one driver per vehicle)
      if (name === 'toggleVehicle') return a0 instanceof Unit && a0.squad.owner === pid ? null : 'You can only use your own vehicle';
      return 'Not available in Overrun';
    }
    if (!this.coop) {
      const inv = pid === this.invaderPid;
      if (inv && !name.startsWith('vs.')) return 'You are the Invader — play cards and spells from your hand';
      if (!inv && name.startsWith('vs.')) return 'Only the Invader can do that';
      if (name === 'startFreeplay') return 'No freeplay in Versus';
      return null;
    }
    if (name === 'startFreeplay' && pid !== 0) return 'Only the host can start Freeplay';
    const a0 = args[0];
    const ownTower = (t: unknown) => !(t instanceof Tower) || t.owner === pid;
    if (['sellTower', 'moveTower', 'cycleTargeting', 'tw.upgrade', 'tw.useAbility', 'fuseTowers', 'fuseRecipe'].includes(name) && (!ownTower(a0) || ((name === 'fuseTowers' || name === 'fuseRecipe') && !ownTower(args[1])))) return `That's ${callOf((a0 as Tower).owner)}'s tower — only its owner can upgrade or sell it`;
    if (name === 'setTargeting' && a0 instanceof Tower && !ownTower(a0)) return `That's ${callOf(a0.owner)}'s tower`;
    if (['demolish', 'setRally', 'bd.upgrade', 'bd.enqueue', 'bd.cancel'].includes(name) && a0 instanceof Building && !a0.isHQ && a0.owner !== pid) return `That's ${callOf(a0.owner)}'s building`;
    if (name === 'br.upgrade' && a0 instanceof Barrier && a0.owner !== pid) return `That's ${callOf(a0.owner)}'s — only its owner can upgrade it`;
    const canSq = (s: unknown) => !(s instanceof Squad) || s.owner === pid || !!this.allowAlly.get(s.owner);
    if (['moveSquad', 'patrolSquad', 'setStance', 'garrisonSquad', 'ungarrisonSquad', 'useAbility', 'setSquadAuto'].includes(name) && !canSq(a0)) return `${callOf((a0 as Squad).owner)} hasn't allowed ally control`;
    if (name === 'setTargeting' && !canSq(a0)) return 'Not your squad';
    if (name === 'possessCtl' && ((a0 instanceof Tower && a0.owner !== pid) || (a0 instanceof Unit && a0.squad.owner !== pid))) return 'You can only possess your own towers and troops';
    if (name === 'moveGroup' && Array.isArray(a0) && !a0.some(canSq)) return 'Not your squads';
    void g;
    return null;
  }
  /** HOST: run an action as player `pid` with that player's wallet. */
  exec(pid: number, name: string, args: unknown[]): unknown {
    const g = this.g;
    const why = this.deny(pid, name, args);
    if (why) { this.toastTo(pid, why); return name === 'deploySquad' || name === 'buildOnPad' ? null : false; }
    if (name === 'moveGroup' && Array.isArray(args[0])) args[0] = (args[0] as unknown[]).filter((s) => !(s instanceof Squad) || s.owner === pid || this.allowAlly.get(s.owner));
    const swap = pid !== this.resPid && this.wallets.has(pid);
    const saved = swap ? this.walletOf() : null;
    const hook = g.res.splitHook, toast = g.toast.bind(g);
    if (swap) this.loadWallet(this.wallets.get(pid)!);
    const income: [number, 'credits' | 'power' | 'scrap'][] = []; // t222: earned by this very action (a wave called early, scrap picked up): shared once the wallets are back in place
    g.res.splitHook = hook && ((amt, type) => { income.push([amt, type]); return 0; }); g.actingPid = pid; this.inExec = true;
    if (pid !== this.localPid) g.toast = (text: string, color?: string) => this.toastTo(pid, text, color);
    let ret: unknown;
    try {
      if (name === 'waves.start') ret = (this.gOrig['waves.start'] as (g: Game) => boolean)(g);
      else if (ORIG[name]) { const [self, ...rest] = args; ret = ORIG[name].call(self, g, ...rest); }
      else if (name === 'vs.card') ret = this.versus?.playCard(g, args[0] as string, args[1] as number);
      else if (name === 'vs.spell') ret = this.versus?.castSpell(g, args[0] as string, args[1] as Vec, (args[2] as Tower) ?? null);
      else if (name === 'collect') { const p = args[0] as Pickup; if (p?.alive) p.collect(g, args[1] as number, args[2] as string); }
      else ret = this.gOrig[name](...args);
    } finally {
      this.inExec = false; g.actingPid = this.localPid; g.res.splitHook = hook; g.toast = toast;
      if (swap) { const w = this.wallets.get(pid)!; Object.assign(w, this.walletOf()); this.loadWallet(saved!); }
      for (const [amt, type] of income) g.res.add(amt, type);
    }
    if (typeof ret === 'string' && name.startsWith('vs.')) { this.toastTo(pid, ret); ret = false; }
    if (name === 'castPower' && ret) { const at = args[1] as Vec; this.event({ k: 'power', id: args[0], x: at.x, y: at.y, pid }); }
    return ret;
  }
  private walletOf(): Wallet { const g = this.g; return { res: g.res.dump(), energy: g.energy, powerCd: { ...g.powerCd }, deployCd: { ...g.deployCd } }; }
  private loadWallet(w: Wallet) { const g = this.g; g.res.load(w.res, true); g.energy = w.energy; g.powerCd = { ...w.powerCd }; g.deployCd = { ...w.deployCd }; }
  /** t222 co-op income: whoever earns it, every player gets the same share. Fractions carry over, so nothing is lost.
   *  Returns the share of the wallet that is in g.res; the others are paid here. */
  private split(amount: number, type: 'credits' | 'power' | 'scrap') {
    const each = amount / this.players.length; let mine = 0;
    for (const { pid } of this.players) {
      const key = pid + type, sum = (this.carry.get(key) ?? 0) + each, whole = Math.floor(sum + 1e-9); this.carry.set(key, sum - whole);
      if (pid === this.resPid) { mine = whole; continue; }
      const w = this.wallets.get(pid); if (!w) continue;
      if (type === 'credits') { w.res.credits += whole; w.res.earned = (w.res.earned ?? 0) + whole; } else if (type === 'scrap') w.res.scrap += whole;
    }
    return mine;
  }
  toastTo(pid: number, text: string, color = '#ff8a7a') {
    if (pid === this.localPid) { this.g.bus.emit('toast', { text, color }); return; }
    this.net.send(pid, { t: 'ev', k: 'toast', text, color });
  }
  /** Ping / donate / ally-control / versus ops (same API on host and client). */
  op(op: string, data: Record<string, unknown>) {
    if (this.isHost) this.hostOp(this.localPid, op, data);
    else this.send({ t: 'op', op, ...data });
  }
  ping(kind: PingKind, at: Vec) { this.op('ping', { kind, x: Math.round(at.x), y: Math.round(at.y) }); }
  donate(to: number, amount: number) { this.op('donate', { to, amount }); }
  setAllow(on: boolean) { this.op('allow', { on }); }
  card(id: string, lane: number) { this.op('card', { id, lane }); }
  spell(id: string, at: Vec) { this.op('spell', { id, x: at.x, y: at.y }); }
  /** t78 Overrun action (pick / turn / place) — host runs it, a client asks the host. */
  ovAct(a: string, d: Record<string, unknown>) {
    if (typeof d.uid === 'number') { const t = this.g.towers.find((x) => x.uid === d.uid); d = { ...d, uid: (t && this.l2h.get(t)) ?? -1 }; } // t193: a guest's tower ids are its own
    this.op('ov', { a, d });
  }
  pause(on: boolean) { if (this.isHost) this.setPause(this.localPid, on); else if (this.coop || this.ovr) this.op('pause', { on }); else this.g.toast('Only the host can pause a Versus match', '#ffd24a'); }
  private setPause(pid: number, on: boolean) { if (this.g.paused === on) return; this.g.paused = on; this.event({ k: 'paused', pid, on }); this.snapT = 0; }

  private hostOp(pid: number, op: string, d: Record<string, unknown>) {
    const g = this.g;
    if (op === 'ov') { const why = g.overrun ? (g.overrun as unknown as { action(pid: number, a: string, d: Record<string, unknown>): string }).action(pid, String(d.a), (d.d ?? {}) as Record<string, unknown>) : 'no match'; if (why) this.toastTo(pid, why); else this.snapT = 0; return; }
    if (op === 'pause') { if (this.coop || this.ovr) this.setPause(pid, !!d.on); return; }
    if (op === 'ping') { const ev = { k: 'ping', kind: d.kind, x: d.x, y: d.y, pid }; this.event(ev); return; }
    if (op === 'allow') { this.allowAlly.set(pid, !!d.on); this.event({ k: 'allow', pid, on: !!d.on }); return; }
    if (op === 'donate') {
      if (!this.coop) return;
      const to = d.to as number, amt = Math.max(0, Math.floor(d.amount as number));
      if (to === pid || !this.players.some((p) => p.pid === to)) return;
      const have = this.creditsOf(pid), give = Math.min(have, amt);
      if (give <= 0) { this.toastTo(pid, 'Nothing to donate'); return; }
      this.addCredits(pid, -give); this.addCredits(to, give);
      this.event({ k: 'donate', from: pid, to, amount: give });
      return;
    }
    if (op === 'card') { this.exec(pid, 'vs.card', [d.id, d.lane]); return; }
    if (op === 'spell') {
      const at = { x: d.x as number, y: d.y as number };
      const tw = g.towers.filter((t) => t.alive).sort((a, b) => Math.hypot(a.x - at.x, a.y - at.y) - Math.hypot(b.x - at.x, b.y - at.y))[0] ?? null;
      this.exec(pid, 'vs.spell', [d.id, at, tw]); return;
    }
    if (op === 'collect') { const p = g.pickups.find((k) => k.uid === d.u); if (p) this.exec(pid, 'collect', [p, d.rate, d.by]); }
  }
  /** Credits in a player's own wallet. */
  creditsOf(pid: number) { return pid === this.resPid ? this.g.res.credits : this.wallets.get(pid)?.res.credits ?? 0; }
  private addCredits(pid: number, n: number) {
    if (pid === this.resPid) { const w = this.g.res.dump(); w.credits += n; this.g.res.load(w, pid !== this.localPid); }
    else { const w = this.wallets.get(pid); if (w) w.res.credits += n; }
  }
  /** Broadcast an event and apply it locally. */
  event(ev: Record<string, unknown>) { if (this.isHost) this.net.broadcast({ t: 'ev', ...ev }); this.applyEvent(ev); }
  private applyEvent(ev: Record<string, unknown>) {
    const g = this.g;
    switch (ev.k) {
      case 'paused': g.paused = !!ev.on; g.toast(`${ev.on ? '⏸ Paused' : '▶ Resumed'} by ${callOf(ev.pid as number)}`, '#ffd24a'); break;
      case 'ping': g.addPing({ x: ev.x as number, y: ev.y as number, kind: ev.kind as PingKind, pid: ev.pid as number }); break;
      case 'combo': if (!this.isHost) g.fx({ kind: 'text', x: ev.x as number, y: (ev.y as number) - 30, text: 'COMBO! +20% AoE', color: '#ffd84a', dur: 1.2 }); break;
      case 'pow': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined, pw = (g.overrun as unknown as { powers?: { use(e: Enemy, n: 1 | 2 | 3): void; warn(e: Enemy, dur: number): void } } | null)?.powers; if (e?.alive && pw && ev.n === 3) { if (!e.manual) { e.ang = ev.a as number; pw.warn(e, e.turnedBy >= 0 ? BOSS_TELL_ME : BOSS_TELL[e.data.id] ?? 1); } } else if (e?.alive && pw) { const a = e.ang; e.ang = ev.a as number; pw.use(e, ev.n === 4 ? 3 : ev.n as 1 | 2); e.ang = a; } } break;
      case 'drg': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined; if (e?.alive && (!e.manual || e.hunt)) g.drakes.told(e, ev.s as DrakeState | '' | 'puff', ev.v as unknown as number[]); } break; // t272
      case 'rol': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined; if (e?.alive && !e.manual) g.rollers.told(e, ev.s as RollState | '', ev.x as number, ev.y as number, ev.a as number, ev.d as number, ev.l as number, !!ev.c, ev.p as number); } break; // t269
      case 'dig': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined; if (e?.alive) g.diggers.heard(e, ev.s as DigState | '', ev.v as unknown as number[]); } break; // t300
      case 'chu': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined; if (e?.alive) g.chupas.told(e, ev.s as ChuState | '', ev.v as unknown as number[], (this.h2l.get(ev.o as number) as Unit | undefined) ?? null); } break; // t289
      case 'chm': if (!this.isHost) { const e = this.h2l.get(ev.u as number) as Enemy | undefined; charmFx(g, e ?? { x: ev.x as number, y: ev.y as number }, ev.f as CharmFx, ev.x as number, ev.y as number); } break;
      case 'toast': g.bus.emit('toast', { text: ev.text as string, color: ev.color as string }); break;
      case 'tele': if (!this.isHost) { g.telegraphs.push({ x: ev.x as number, y: ev.y as number, lane: ev.lane as number, t: 0, dur: ev.dur as number, label: ev.label as string }); g.sfx('boss'); } break;
      case 'spell': if (!this.isHost) this.spellFx(ev); break;
      case 'power': if (!this.isHost) this.powerFx(ev); break;
      case 'allow': this.allowAlly.set(ev.pid as number, !!ev.on); break;
      case 'donate': g.toast(`${callOf(ev.from as number)} donated ¢${ev.amount} to ${callOf(ev.to as number)}`, PCOLORS[ev.from as number]); break;
      case 'vsend': break;
    }
    this.onEvent(ev);
  }
  private spellFx(ev: Record<string, unknown>) {
    const g = this.g, x = ev.x as number, y = ev.y as number;
    if (ev.id === 'emp') { const tw = ev.tw != null ? (this.h2l.get(ev.tw as number) as Tower | undefined) : undefined; const p = tw ?? { x, y }; g.fx({ kind: 'emp', x: p.x, y: p.y, r: 60, dur: 0.6 }); g.fx({ kind: 'text', x: p.x, y: p.y - 50, text: 'JAMMED 5s', color: '#7fe8ff', dur: 1.2 }); g.sfx('emp'); }
    else { g.fx({ kind: 'ring', x, y, r: 170, color: ev.id === 'surge' ? '#ff9a2a' : '#c8c8c8', dur: 0.8 }); g.fx({ kind: 'text', x, y: y - 30, text: ev.id === 'surge' ? 'SPEED SURGE' : 'SMOKE SCREEN', color: '#ffb35a', dur: 1.2 }); }
  }
  /** Client: replay a MAC / heal cast locally for the visuals (damage is host-only). */
  private powerFx(ev: Record<string, unknown>) {
    const g = this.g, e = g.energy, cd = { ...g.powerCd };
    g.energy = 999; g.powerCd = {}; this.inExec = true;
    try { this.gOrig.castPower(ev.id, { x: ev.x, y: ev.y }); } finally { this.inExec = false; g.energy = e; g.powerCd = cd; }
  }

  // ------------------------------------------------------------------ messages
  private send(m: Msg) { this.net.send(0, m); }
  private hostMsg(pid: number, m: Msg) {
    if (m.t === 'cmd') { const args = this.deser(m.a as unknown[]); if (args) this.exec(pid, m.n as string, args); }
    else if (m.t === 'op') this.hostOp(pid, m.op as string, m);
    else if (m.t === 'digest') this.net.send(pid, { t: 'digest', d: this.digest() });
  }
  private clientMsg(m: Msg) {
    if (this.net.run !== this.run && (m.t === 's' || m.t === 'ev')) return; // t234: the host's page came back with a new copy of the match, whose ids mean other things here; this page is about to load it
    if (m.t === 's') this.apply(m);
    else if (m.t === 'ck') { this.haveCopy = true; keepRoom('guest', { ...(m.d as RoomSave), at: Date.now(), me: this.localPid }); }
    else if (m.t === 'ev') this.applyEvent(m);
    else if (m.t === 'roster') { this.players = m.players as PlayerInfo[]; setNicks(this.players); this.onPlayers(); }
    else if (m.t === 'digest') this.hostDigest = m.d as ReturnType<Sync['digest']>;
  }
  hostDigest: ReturnType<Sync['digest']> | null = null;
  requestDigest() { this.hostDigest = null; this.send({ t: 'digest' }); }

  // ------------------------------------------------------------------ refs
  private hid(o: object) { return this.isHost ? (o as { uid: number }).uid : this.l2h.get(o); }
  ser(v: unknown): unknown {
    const g = this.g;
    if (v === null || v === undefined || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map((x) => this.ser(x));
    if (v instanceof Tower) return { $: 'tw', u: this.hid(v) };
    if (v instanceof Barrier) return { $: 'br', u: this.hid(v) };
    if (v instanceof Squad) return { $: 'sq', u: this.hid(v) };
    if (v instanceof Unit) return { $: 'un', u: this.hid(v) };
    if (v instanceof Building) return { $: 'bd', p: v.isHQ ? -1 : v.pad?.index ?? -2 };
    if (v instanceof BuildPad) return { $: 'pad', i: v.index };
    if (v instanceof EnvStructure) return { $: 'env', i: g.envs.indexOf(v) };
    if (v instanceof Shortcut) return { $: 'sc', i: g.shortcuts.indexOf(v) };
    if (v instanceof Obstacle) return { $: 'ob', x: v.x, y: v.y };
    if (v instanceof Pickup) return { $: 'pk', u: this.hid(v) };
    if (v instanceof Enemy) return { $: 'en', u: this.hid(v) };
    if (v === this.g) return { $: 'g' };
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = this.ser(x);
    return o;
  }
  /** HOST: resolve refs; returns null if something referenced no longer exists. */
  deser(a: unknown[]): unknown[] | null {
    const g = this.g; let bad = false;
    const r = (v: unknown): unknown => {
      if (v === null || typeof v !== 'object') return v;
      if (Array.isArray(v)) return v.map(r);
      const ref = v as Ref;
      if (ref.$) {
        let o: unknown;
        switch (ref.$) {
          case 'tw': o = g.towers.find((t) => t.uid === ref.u); break;
          case 'br': o = g.barriers.find((t) => t.uid === ref.u); break;
          case 'sq': o = g.squads.find((s) => s.uid === ref.u); break;
          case 'un': o = g.units.find((s) => s.uid === ref.u); break;
          case 'bd': o = ref.p === -1 ? g.hq : g.pads[ref.p!]?.building ?? undefined; break;
          case 'pad': o = g.pads[ref.i!]; break;
          case 'env': o = g.envs[ref.i!]; break;
          case 'sc': o = g.shortcuts[ref.i!]; break;
          case 'ob': o = g.obstacles.find((b) => Math.abs(b.x - ref.x!) < 1 && Math.abs(b.y - ref.y!) < 1); break;
          case 'pk': o = g.pickups.find((p) => p.uid === ref.u); break;
          case 'en': o = g.enemies.find((e) => e.uid === ref.u); break;
          case 'g': o = g; break;
        }
        if (o === undefined) bad = true;
        return o;
      }
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(v)) out[k] = r(x);
      return out;
    };
    const res = a.map(r);
    return bad ? null : res;
  }

  // ------------------------------------------------------------------ host loop
  update(dt: number) {
    const g = this.g;
    if (!this.isHost) return;
    // HQ fell inside Game.step (which stops stepping once lost): settle the versus result here.
    if (this.versus && g.state === 'lost' && this.versus.s.phase !== 'done') this.versus.finish(g, 'invader');
    // other wallets regenerate energy + tick cooldowns like the local one
    const scaled = dt * g.speed;
    if (g.state === 'playing' && !g.paused) for (const w of this.wallets.values()) {
      w.energy = Math.min(100, w.energy + g.energyRegen * scaled);
      for (const k of Object.keys(w.powerCd)) w.powerCd[k] = Math.max(0, w.powerCd[k] - scaled);
      for (const k of Object.keys(w.deployCd)) w.deployCd[k] = Math.max(0, w.deployCd[k] - scaled);
    }
    // co-op wave timer: auto-send the next wave
    if (this.coop && this.settings.waveTimer > 0 && g.state === 'playing') {
      if (g.waves.active) this.waveCountdown = this.settings.waveTimer;
      else { this.waveCountdown -= scaled; if (this.waveCountdown <= 0) { this.waveCountdown = this.settings.waveTimer; this.exec(this.localPid, 'waves.start', [g]); } }
    }
    this.snapT -= dt;
    if (this.snapT <= 0 && this.net.conns.size && this.net.clogged?.() && (this.heldT += dt) < 0.4) return; // t297: a friend's line is still busy with the last ones: one fresh state a moment later, not a growing queue of old ones
    if (this.snapT <= 0 && this.net.conns.size) { this.heldT = 0; this.snapT = 1 / (this.net.conns.size > 3 ? SNAP_HZ_BIG : SNAP_HZ); this.broadcastSnap(); }
  }
  private r1 = (n: number) => Math.round(n * 10) / 10;
  /** t258: a big base is hundreds of rows, 15 times a second to every guest. Over 80 towers the whole list goes once a second or when one
   *  is gone, and only the rows that changed in between. */
  private towRows = new Map<number, string>(); private towN = 0;
  private towerRows(all: unknown[][]): { T: unknown[][] } | { TD: unknown[][] } {
    if (all.length <= 80) { this.towRows.clear(); this.towN = 0; return { T: all }; }
    const out: unknown[][] = [], next = new Map<number, string>(); let known = 0;
    for (const row of all) { const id = row[0] as number, k = JSON.stringify(row), was = this.towRows.get(id); next.set(id, k); if (was !== undefined) known++; if (was !== k) out.push(row); }
    const full = this.towN++ % (this.net.conns.size > 3 ? SNAP_HZ_BIG : SNAP_HZ) === 0 || known < this.towRows.size; // or one was sold
    this.towRows = next; return full ? { T: all } : { TD: out };
  }
  private broadcastSnap() {
    const g = this.g, r1 = this.r1;
    const en = (e: Enemy) => [e.uid, e.data.id, e.lane, r1(e.progress), r1(e.lateral), r1(e.hp), Math.round(e.maxHp), r1(e.shield), (e.ally ? 1 : 0) | (e.atBase ? 2 : 0) | (e.shieldDown ? 4 : 0) | elemBits(e) | (e.lame ? 512 : 0) | (e.hunt && e.biteN & 1 ? 1024 : 0) | (e.gone >> 1) * 2048 /* t293: two arms, two sides of legs */, r1(e.stunT), r1(e.slowT), r1(e.smokeT), r1(e.surgeT), e.bossPhase, r1(e.allyPower), Math.round(e.x), Math.round(e.y), e.hunt ? e.turnedBy + 2 : 0, isLevi(e) ? Math.round(e.ang * 1000) / 1000 : r1(e.ang), e.possessedBy, ...(isLevi(e) ? [null, r2(e.slowAmt), r1(e.walked)] : e.hunt && (e.turnedBy >= 0 || e.ov.alt != null) ? [e.ov.alt != null ? r1(e.ov.alt) : null, r2(e.slowAmt)] : [])];
    const garCode = (u: Unit) => { const ga = u.garrison; if (!ga) return 0; if (ga instanceof Tower) return 't' + ga.uid; const i = g.envs.indexOf(ga as EnvStructure); return i >= 0 ? 'e' + i : 0; };
    const base = {
      t: 's', tm: r1(g.time), st: g.state, sp: g.speed, pa: g.paused ? 1 : 0,
      w: [g.waves.index, g.waves.active ? 1 : 0, g.waves.freeplay ? 1 : 0, Math.ceil(this.waveCountdown), g.waves.remainingToSpawn],
      hq: [r1(g.hq.health.hp), Math.round(g.hq.health.max)],
      all: this.players.map((p) => [p.pid, Math.floor(this.creditsOf(p.pid))]),
      E: [...g.enemies.filter((e) => e.alive).map(en), ...g.allies.filter((e) => e.alive).map(en)],
      // t107: death events since the last snapshot (cosmetic: clients replay the break-apart locally)
      DE: g.deaths.filter((d) => d.seq > this.deSent).slice(-30).map((d) => [d.uid, d.id, DEATH_CAUSES.indexOf(d.cause), r2(d.dx), r2(d.dy), (d.layer ? 1 : 0) | (d.shatter ? 2 : 0) | (d.boss ? 4 : 0) | (d.gone ?? 0) * 8, Math.round(d.x), Math.round(d.y), r2(d.ang)]),
      ...this.towerRows(g.towers.filter((t) => t.alive).map((t) => [t.uid, t.data.id, t.cell.c, t.cell.r, t.tier, t.owner, t.targeting, r1(t.health.hp), r1(t.disabledT), r1(t.abilityCd), t.sweep ? 1 : t.nukeT > NUKE.fall / 2 ? 2 : 0, t.farm?.crates ?? 0, t.possessedBy, t.possessedBy >= 0 ? r1(t.aim) : 0, Math.round(t.x), Math.round(t.y), t.fused ? 1 : 0, upKey(t.up), t.invested])),
      S: g.squads.filter((s) => s.alive).map((s) => [s.uid, s.data.id, s.owner, s.stance, s.targeting, Math.round(s.rally.x), Math.round(s.rally.y), s.units.filter((u) => u.alive).map((u) => [u.uid, u.index, Math.round(u.x), Math.round(u.y), r1(u.health.hp), u.stars, garCode(u), u.dropT > 0 ? 1 : 0, u.possessedBy, ...(u.manual ? [r2(u.manual.aim), u.manual.lamp === false ? 1 : 0] : [])]), (s.auto ? 1 : 0) | (s.manual ? 2 : 0), s.autoTask, ...(s.off.x || s.off.y ? [s.off.x, s.off.y] : [])]),
      B: g.buildings.filter((b) => b.alive).map((b) => [b.isHQ ? -1 : b.pad!.index, b.data.id, b.tier, r1(b.health.hp), b.build ? [r1(b.build.t), b.build.dur, b.build.to] : 0, b.queue.map((q) => [q.unitId, r1(q.t), q.dur, q.held]), Math.round(b.rally.x), Math.round(b.rally.y), b.owner]),
      X: g.barriers.filter((b) => b.alive).map((b) => [b.uid, b.data.id, Math.round(b.x), Math.round(b.y), b.lane, r1(b.hp), b.owner, upKey(b.up)]),
      P: g.pickups.filter((p) => p.alive).map((p) => [p.uid, Math.round(p.x), Math.round(p.y), p.value, p.kind]),
      O: g.obstacles.map((o) => (o.alive ? r1(o.hp) : -1)),
      U: (g as unknown as { unitTiers: Record<string, number> }).unitTiers,
      A: [...g.armory],
      AA: g.autoArmy,
      CO: [g.overload, r1(g.rageT), r1(g.rageCd)],
      CT: g.contract, OR: g.overloadRoute, ...(g.picks.got.length || g.picks.on.length ? { PB: g.picks.state() } : {}),
      V: this.versus ? this.versus.s : null,
      OV: g.overrun ? (g.overrun as unknown as { snapshot(): unknown }).snapshot() : null,
      ...(g.vines.busy ? { VN: g.vines.snap() } : {}), ...(g.veils.list.length ? { VL: g.veils.snap() } : {}), ...(g.rifts.flights.length ? { RF: g.rifts.snap() } : {}), ...(g.rifts.tracks.length ? { RT: g.rifts.snapTracks() } : {}),
      ...(g.webs.shots.length || g.webs.ties.length ? { WB: g.webs.snap() } : {}),
      AL: [...this.allowAlly].filter(([, v]) => v).map(([k]) => k),
      ...this.blockSnap(),
      PV: g.parked.map((p) => [p.id, p.kind, Math.round(p.x), Math.round(p.y), r1(p.ang), r1(p.hp)]),
    };
    this.deSent = g.deathSeq;
    for (const pid of this.net.conns.keys()) {
      const w = pid === this.resPid ? this.walletOf() : this.wallets.get(pid);
      if (!w) continue;
      this.net.send(pid, { ...base, wl: { res: w.res, en: r1(w.energy), pcd: w.powerCd, dcd: w.deployCd } });
    }
  }

  // ------------------------------------------------------------------ client reconcile
  private map<T extends object>(hostUid: number, o: T) { this.h2l.set(hostUid, o); this.l2h.set(o, hostUid); return o; }
  apply(s: Msg) {
    const g = this.g;
    this.last = s; this.snaps++;
    g.syncing = true;
    try {
      g.speed = s.sp as number; g.paused = !!s.pa;
      if (typeof s.tm === 'number') g.time = s.tm; // GMMG-48: the host's clock drives the day/night cycle everywhere // host pause freezes every mirror
      const [wi, wa, wf, cd, wLeft] = s.w as number[];
      g.waves.index = wi; g.waves.active = !!wa; g.waves.freeplay = !!wf; this.waveCountdown = cd;
      g.waves.remoteLeft = wLeft ?? 1; // older hosts: never offer the early call
      const [hp, hmax] = s.hq as number[];
      if (g.hq.health.max !== hmax) g.hq.health.setBase(hmax, g.hq.health.armor);
      g.hq.health.hp = hp;
      const wl = s.wl as { res: Wallet['res']; en: number; pcd: Record<string, number>; dcd: Record<string, number> };
      g.res.frozen = false; g.res.load(wl.res); g.res.frozen = true;
      g.energy = wl.en; g.powerCd = wl.pcd; g.deployCd = wl.dcd;
      this.allCredits = [];
      for (const [pid, c] of s.all as number[][]) this.allCredits[pid] = c;
      (g as unknown as { unitTiers: Record<string, number> }).unitTiers = s.U as Record<string, number>;
      g.armory.clear(); for (const a of s.A as string[]) g.armory.add(a as never);
      if (Array.isArray(s.AA)) g.autoArmy = (s.AA as boolean[]).map(Boolean);
      if (Array.isArray(s.CO)) { const co = s.CO as number[]; g.overload = co[0] | 0; g.rageT = +co[1] || 0; g.rageCd = +co[2] || 0; } // t106
      if (s.PB) g.picks.load(s.PB as object);
      if (s.CT === 'sky' || s.CT === 'plate' || s.CT === 'supply' || s.CT === 'neutral') g.contract = s.CT;
      if (s.OR === 'balanced' || s.OR === 'sky' || s.OR === 'plated' || s.OR === 'rush') g.overloadRoute = s.OR;
      this.allowAlly.clear(); for (const p of s.AL as number[]) this.allowAlly.set(p, true);
      if (s.V) this.vs = s.V as Versus['s'];
      if (Array.isArray(s.DE)) this.replayDeaths(s.DE as unknown[][]); // t107 (before the vanished enemies are dropped)
      if (s.BK) g.blocks.apply(s.BK); if (s.BF) g.blocks.load(s.BF); if (s.CR) g.craters.load(s.CR); if (s.TN) g.tunnels.load(s.TN); // before the towers: one may stand where a structure used to be
      this.syncEnemies(s.E as unknown[][]);
      if (s.T) this.syncTowers(s.T as unknown[][]); else this.syncTowers(s.TD as unknown[][], true);
      this.syncSquads(s.S as unknown[][]);
      if (s.PV) g.parked = (s.PV as [number, string, number, number, number, number][]).map(([id, kind, x, y, ang, hp]) => ({ id, kind, x, y, ang, hp }));
      this.syncBuildings(s.B as unknown[][]);
      this.syncBarriers(s.X as unknown[][]);
      this.syncPickups(s.P as unknown[][]);
      this.syncObstacles(s.O as number[]);
      if (s.RF || g.rifts.flights.length) g.rifts.load(s.RF as never, (u) => this.h2l.get(u)); // t246
      if (s.RT || g.rifts.tracks.length) g.rifts.loadTracks(s.RT as never, (u) => this.h2l.get(u)); // t248
      if (s.VL || g.veils.list.length) g.veils.load(s.VL as never); // t286
      if (s.VN || g.vines.busy) g.vines.load(s.VN as never, (u) => this.h2l.get(u));
      if (s.WB || g.webs.ties.length || g.webs.shots.length) g.webs.load(s.WB as never, (u) => this.h2l.get(u));
      if (s.OV && g.overrun) (g.overrun as unknown as { applySnap(s: unknown, l: (u: number) => object | undefined): void }).applySnap(s.OV, (u) => this.h2l.get(u));
      const st = s.st as Game['state'];
      if (st !== g.state) { const was = g.state; g.state = st; if (st !== 'playing') g.bus.emit('gameover', { won: st === 'won' }); else if (was === 'won') g.waves.freeplay = true; }
    } finally { g.syncing = false; }
  }
  /** Client copy of the versus state (TE, timer, cooldowns). */
  vs: Versus['s'] | null = null;
  /** t107: host death events -> local death effects (positions from the local mirror when it still exists). */
  private replayDeaths(DE: unknown[][]) {
    const g = this.g;
    for (const row of DE) {
      const [uid, id, ci, dx, dy, fl, x, y, ang] = row as [number, string, number, number, number, number, number, number, number];
      const e = this.h2l.get(uid) as Enemy | undefined;
      g.emitDeath({ uid: e ? e.uid : -uid, id, x: e ? e.x : x, y: e ? e.y : y, dx, dy, ang, cause: DEATH_CAUSES[ci] ?? 'normal', layer: !!(fl & 1), shatter: !!(fl & 2), boss: !!(fl & 4), ...(fl >> 3 ? { gone: fl >> 3 } : {}), time: g.time, ...(e?.ov.alt != null ? { alt: e.ov.alt } : {}), ...(e?.ov.reinforcement ? { reinforcement: e.ov.reinforcement } : {}) });
    }
  }
  private bitten = new WeakMap<Enemy, number>();
  private syncEnemies(E: unknown[][]) {
    const g = this.g, seen = new Set<number>();
    for (const row of E) {
      const [uid, id, lane, prog, lat, hp, maxHp, sh, fl, stun, slow, smoke, surge, phase, ap, hx, hy, hunt, ang, pby, alt, slowK, walked] = row as [number, string, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number?, number?, number?, (number | null)?, number?, number?];
      seen.add(uid);
      let e = this.h2l.get(uid) as Enemy | undefined;
      if (!e || !e.alive) {
        e = g.spawnEnemy(id, prog, lat, lane, 1);
        if (hunt || e.data.vine || e.data.ship) { e.hunt = !!hunt; e.x = hx; e.y = hy; }
        this.map(uid, e);
        if (e.data.vine === 'bomb') for (const o of g.enemies) if (o.data.id === 'bramble' && Math.hypot(o.x - hx, o.y - hy) < 60) o.tossT = 0.7; // t244
      }
      if (hunt && e.data.id !== id && ENEMIES[id]) { e.setType(ENEMIES[id]); e.hitFlash = 0.12; } // t230: a balloon lost a layer
      e.gone = ((fl >> 11) & 15) << 1; e.lame = !!(fl & 512); // t293
      if (walked != null) e.walked += (walked - e.walked) * (Math.abs(walked - e.walked) > 2 ? 1 : 0.25); // t258
      if (hunt) { // t78 Overrun monster: free-roaming, glide to the host position (your own turned monster is predicted)
        e.hunt = true; e.turnedBy = hunt - 2; e.maxHp = maxHp; e.hp = hp; e.shield = sh; if (sh > e.maxShield) e.maxShield = sh; e.shieldDown = !!(fl & 4); e.stunT = stun; e.slowT = slow; if ((fl & 1) && !e.ally) { e.ally = true; e.allyPower = ap; g.allies.push(e); } // t236: guests see who was charmed
        { const b = fl & 1024 ? 1 : 0, was = this.bitten.get(e); if (was != null && was !== b && !(e.turnedBy === this.localPid && e.manual)) actHit(e, g.time); this.bitten.set(e, b); } // t257: guests see every bite, not only their own
        const mine = e.turnedBy === this.localPid && !!e.manual, off = Math.hypot(hx - e.x, hy - e.y), t = e.ov as unknown as { tx?: number; ty?: number; ta?: number };
        if (alt != null) { if (e.ov.alt == null || Math.abs(alt - e.ov.alt) > 7) e.ov.alt = alt; t.ta = alt; }
        if (e.turnedBy >= 0) { if (slowK != null) e.slowAmt = slowK; } // or its own player would run ahead of the host's copy
        if (mine) { delete t.tx; const c = e.manual!; if (off > Math.max(60, 5 / (g.map.mpp ?? 0.05))) { e.x = hx; e.y = hy; } else if (Math.hypot(c.mx, c.my, c.mz ?? 0) < 0.05) { e.x += (hx - e.x) * 0.12; e.y += (hy - e.y) * 0.12; if (alt != null && e.ov.alt != null) e.ov.alt += (alt - e.ov.alt) * 0.12; } }
        else if (e.data.mirror) { if (off > 1.5) g.mirrors.jump(e, hx, hy); e.ang = ang ?? e.ang; } // t270: it is never seen on its way
        else { t.tx = hx; t.ty = hy; if (off > 200) { e.x = hx; e.y = hy; } e.ang = ang ?? e.ang; e.possessedBy = pby ?? -1; }
        continue;
      }
      const ally = !!(fl & 1);
      if (ally && !e.ally) { e.ally = true; g.allies.push(e); g.fx({ kind: 'ring', x: e.x, y: e.y, r: 34, color: '#d86bff', dur: 0.6 }); }
      e.maxHp = maxHp; e.hp = hp; e.shield = sh; if (sh > e.maxShield) e.maxShield = sh; e.atBase = !!(fl & 2); e.shieldDown = !!(fl & 4);
      { const el = e.el; el.wet = fl & 8 ? 1 : 0; el.burn = fl & 16 ? 1 : 0; el.chill = fl & 32 ? 1 : 0; el.shock = fl & 64 ? 1 : 0; el.frozenT = fl & 128 ? 1 : 0; el.steamT = fl & 256 ? 1 : 0; }
      e.stunT = stun; if (slow > 0) e.slowT = Math.max(e.slowT, slow);
      e.smokeT = smoke; e.surgeT = surge; e.targetable = smoke <= 0; e.bossPhase = phase; e.allyPower = ap;
      const dp = prog - e.progress;
      if (Math.abs(dp) > 80 || Math.abs(dp) < 0.05 || ally) e.progress = prog; else e.progress += dp * 0.3;
      if (e.roll || e.chu || e.dig) e.progress = prog; // t269, t289: where he is, his roll says
      e.lateral = lat; if (e.data.vine) { const k = e.data.vine === 'wall' ? 1 : 0.35; e.x += (hx - e.x) * k; e.y += (hy - e.y) * k; if (ang != null) e.ang = ang; }
      if (ally) { e.x += (hx - e.x) * 0.5; e.y += (hy - e.y) * 0.5; }
    }
    for (const list of [g.enemies, g.allies]) for (const e of list) {
      const u = this.l2h.get(e);
      if (e.alive && (u === undefined || !seen.has(u))) { e.alive = false; g.fx({ kind: 'pop', x: e.x, y: e.y, r: e.data.radius, color: e.data.color, dur: 0.3, ...(e.data.family === 'bloon' ? { balloon: e.data.id } : {}) } as never); if (u !== undefined) this.h2l.delete(u); }
    }
    g.enemies = g.enemies.filter((e) => e.alive && !e.ally);
    g.allies = g.allies.filter((e) => e.alive);
  }
  private syncTowers(T: unknown[][], some = false) {
    const g = this.g, seen = new Set<number>();
    for (const row of T) {
      const [uid, id, c, r, , owner, targeting, hp, dis, acd, sweep, crates, pby, aim, tx, ty, fu, up, inv] = row as [number, string, number, number, number, number, Tower['targeting'], number, number, number, number, number, number, number, number?, number?, number?, string?, number?];
      seen.add(uid);
      let t = this.h2l.get(uid) as Tower | undefined; const born = !t;
      if (!t) {
        const fp = towerById(id).footprint ?? 1;
        for (const q of g.grid.area(c, r, fp)) { const occ = g.grid.occupant(q.c, q.r); if (occ && !this.l2h.has(occ)) g.grid.release(q.c, q.r); }
        t = new Tower(towerById(id), tx !== undefined && !g.gridKind(id) ? { c, r, x: tx, y: ty } : { c, r }, g);
        g.occupyTower(t);
        g.towers.push(t); this.map(uid, t);
        g.fx({ kind: 'dust', x: t.x, y: t.y + 16, r: 26, color: '#e8d8b0', dur: 0.4 });
      }
      if (tx !== undefined && ty !== undefined && !g.gridKind(id)) {
        if (t.cell.c !== c || t.cell.r !== r) { g.grid.releaseOwner(t); t.cell = { c, r }; g.occupyTower(t); }
        if (Math.hypot(t.x - tx, t.y - ty) > 1.5) { t.x += (tx - t.x) * 0.45; t.y += (ty - t.y) * 0.45; }
      } else if (t.cell.c !== c || t.cell.r !== r) { // moved by Organize Farms
        g.grid.releaseOwner(t); const fx = t.x, fy = t.y; t.cell = { c, r };
        const q = g.grid.cellCenter(c, r); t.x = q.x; t.y = q.y; g.occupyTower(t);
        t.slide = { fx, fy, tx: q.x, ty: q.y, t: 0, dur: 0.6 };
      }
      if (up && up !== upKey(t.up)) { // the host's build is the build: show what was just bought
        const was = t.up, seenIt = born ? null : [0, 1, 2].find((i) => +up[i] > was[i]); t.loadUp(g, up); if (seenIt != null) { t.showUp(g, seenIt); g.sfx('upgrade'); }
      }
      if (fu && !t.fused) { t.applyFusion(g, 0); if (!born) g.sfx('upgrade'); } // t104 fused super-tower
      if (inv != null) t.invested = inv;
      t.owner = owner; t.targeting = targeting; t.health.hp = hp; t.disabledT = dis;
      if (sweep === 2 ? !(t.nukeT > 0) : sweep && !t.sweep) { this.inExec = true; try { t.abilityCd = 0; ORIG['tw.useAbility'].call(t, g); } finally { this.inExec = false; } }
      t.abilityCd = acd;
      if (t.farm) t.farm.crates = crates;
      if (!(t.manual && pby === this.localPid)) { t.possessedBy = pby ?? -1; if (pby >= 0 && aim != null) t.aim = aim; }
    }
    if (!some) for (const t of [...g.towers]) { const u = this.l2h.get(t); if (u === undefined || !seen.has(u)) { g.grid.releaseOwner(t); t.remove(); if (u !== undefined) this.h2l.delete(u); } }
    g.towers = g.towers.filter((t) => t.alive);
  }
  private syncSquads(S: unknown[][]) {
    const g = this.g, seen = new Set<number>();
    const allU = new Set<number>(); for (const row of S) for (const ur of (row[7] as unknown[][])) allU.add(ur[0] as number);
    for (const row of S) {
      const [uid, id, owner, stance, targeting, rx, ry, units, af, atask, ox, oy] = row as [number, string, number, Squad['stance'], Squad['targeting'], number, number, unknown[][], number, string, number?, number?];
      seen.add(uid);
      let sq = this.h2l.get(uid) as Squad | undefined;
      const d = unitById(id);
      if (!sq) {
        sq = g.spawnSquad(d, { x: rx, y: ry }, false); this.map(uid, sq);
        sq.units.length = 0; g.units = g.units.filter((u) => u.squad !== sq);
      }
      sq.owner = owner; sq.targeting = targeting;
      sq.auto = !!(af & 1); sq.manual = !!(af & 2); sq.autoTask = atask ?? '';
      if (sq.stance !== stance) sq.stance = stance;
      sq.off.x = ox ?? 0; sq.off.y = oy ?? 0; // beside another squad at the same post
      const moved = Math.hypot(sq.rally.x - rx, sq.rally.y - ry) > 4;
      if (moved && (sq.owner !== this.localPid || (sq.auto && !sq.manual))) { sq.rally = { x: rx, y: ry }; sq.waypoints = []; }
      const useen = new Set<number>();
      // t80: a trooper climbed into / out of a parked vehicle -> the squad's unit type changed in place (same uids)
      if (sq.data.id !== id) { (sq as unknown as { data: typeof d }).data = d; for (const x of sq.units) { (x as unknown as { data: typeof d }).data = d; x.mel = null; } }
      for (const ur of units) {
        const [uuid, index, x, y, hp, stars, gar, drop, pby, aim, dark] = ur as [number, number, number, number, number, number, string | 0, number, number, number?, number?];
        useen.add(uuid);
        let u = this.h2l.get(uuid) as Unit | undefined;
        if (u && u.squad !== sq) { // t80: split off from its squad to drive alone — move the same Unit object (keeps possession)
          const from = u.squad; from.units = from.units.filter((x) => x !== u);
          (u as unknown as { squad: Squad }).squad = sq; sq.units.push(u);
        }
        if (u && u.data.id !== id) { (u as unknown as { data: typeof d }).data = d; u.mel = null; }
        if (!u) {
          const U = d.role === 'worker' ? WorkerUnit : Unit;
          u = new U(d, sq, index, g, { x, y }); u.x = x; u.y = y; u.dropT = drop ? 0.4 : 0;
          sq.units.push(u); g.units.push(u); this.map(uuid, u);
        }
        const far = Math.hypot(u.x - x, u.y - y);
        const mine = !!u.manual && pby === this.localPid; if (!mine) { u.possessedBy = pby ?? -1; u.netAim = aim ?? null; if (dark != null) u.lampOff = !!dark; } // t216: where a teammate looks, for their body and flashlight
        if (mine && far < 60) { /* client-predicted possessed unit: keep local position */ }
        else if (far > 60 || far < 0.3) { u.x = x; u.y = y; } else { u.x += (x - u.x) * 0.35; u.y += (y - u.y) * 0.35; }
        u.health.hp = hp; u.stars = stars;
        const tgt: Garrisonable | null = !gar ? null : gar[0] === 't' ? (this.h2l.get(+gar.slice(1)) as Tower | undefined) ?? null : g.envs[+gar.slice(1)] ?? null;
        if (u.garrison !== tgt) { if (u.garrison) gLeave(u.garrison, u); if (tgt) gEnter(tgt, u); }
      }
      for (const u of sq.units) { const h = this.l2h.get(u); if (h === undefined || (!useen.has(h) && !allU.has(h))) { u.alive = false; if (u.garrison) gLeave(u.garrison, u); if (h !== undefined) this.h2l.delete(h); } }
      sq.units = sq.units.filter((u) => u.alive);
    }
    for (const sq of g.squads) { const u = this.l2h.get(sq); if (u === undefined || !seen.has(u)) { for (const x of sq.units) { x.alive = false; if (x.garrison) gLeave(x.garrison, x); } sq.units = []; } }
    g.units = g.units.filter((u) => u.alive);
    g.squads = g.squads.filter((s) => s.units.length);
  }
  private syncBuildings(B: unknown[][]) {
    const g = this.g, seen = new Set<Building>();
    for (const row of B) {
      const [pad, id, tier, hp, build, queue, rx, ry, owner] = row as [number, string, number, number, number[] | 0, [string, number, number, string | null][], number, number, number];
      let b: Building | undefined | null = pad === -1 ? g.hq : g.pads[pad]?.building;
      if (!b || b.data.id !== id) {
        const pd = g.pads[pad]; if (!pd) continue;
        if (b) { b.alive = false; g.buildings = g.buildings.filter((x) => x !== b); }
        b = new Building(buildingById(id as 'supply'), pd.x, pd.y, pd, { x: rx, y: ry });
        pd.building = b; g.buildings.push(b);
        g.fx({ kind: 'dust', x: pd.x, y: pd.y + 20, r: 40, color: '#e8d8b0', dur: 0.6 });
      }
      seen.add(b);
      if (b.tier !== tier) { const first = b.tier < 0; b.tier = tier; if (tier >= 0) { b.health.setBase(b.t.stats.maxHp, 0); if (first) b.health.hp = b.health.max; } }
      b.health.hp = hp; b.owner = owner; b.rally = { x: rx, y: ry };
      b.build = build ? { t: build[0], dur: build[1], to: build[2] } : null;
      b.queue = queue.map(([unitId, t, dur, held]) => ({ unitId, t, dur, held }));
    }
    for (const b of [...g.buildings]) if (!seen.has(b)) { b.alive = false; if (b.pad) b.pad.building = null; g.fx({ kind: 'boom_fire', x: b.x, y: b.y, r: 70, dur: 0.6 }); }
    g.buildings = g.buildings.filter((b) => b.alive || b.isHQ);
  }
  private syncBarriers(X: unknown[][]) {
    const g = this.g, seen = new Set<number>();
    for (const [uid, id, x, y, lane, hp, owner, up] of X as [number, string, number, number, number, number, number, string?][]) {
      seen.add(uid);
      let b = this.h2l.get(uid) as Barrier | undefined;
      if (!b) { b = new Barrier(towerById(id), x, y, lane); g.barriers.push(b); this.map(uid, b); }
      if (up && up !== upKey(b.up)) { const was = b.up, now = cleanUp(up); b.setUp(now); const p = [0, 1, 2].find((i) => now[i] > was[i]); if (p != null && was !== now) { b.showUp(g, p); g.sfx('upgrade'); } }
      b.hp = hp; b.owner = owner;
    }
    for (const b of g.barriers) { const u = this.l2h.get(b); if (u === undefined || !seen.has(u)) { b.alive = false; g.fx({ kind: 'boom', x: b.x, y: b.y, r: 30, dur: 0.35 }); } }
    g.barriers = g.barriers.filter((b) => b.alive);
  }
  private syncPickups(P: unknown[][]) {
    const g = this.g, seen = new Set<number>();
    for (const [uid, x, y, value, kind] of P as [number, number, number, number, PickupKind][]) {
      seen.add(uid);
      let p = this.h2l.get(uid) as Pickup | undefined;
      if (!p) { p = g.spawnPickup(x, y, value, kind); this.map(uid, p); }
      if (p.alive) { p.x += (x - p.x) * 0.5; p.y += (y - p.y) * 0.5; }
    }
    for (const p of g.pickups) { const u = this.l2h.get(p); if (u === undefined || !seen.has(u)) p.alive = false; }
    g.pickups = g.pickups.filter((p) => p.alive);
  }
  /** Walls and structures: what just broke (BK), and every couple of seconds all that is damaged (BF), for whoever joined late. Craters (CR) go whole, when they change and with BF. */
  private blockSnap(): { BK?: unknown; BF?: unknown; CR?: unknown; /** t288: tunnels */ TN?: unknown } {
    const b = this.g.blocks, ev = b.drain(), full = this.blockN++ % 24 === 0, all = full ? b.state() : null, dug = this.g.craters.drain() ?? (full ? this.g.craters.state() : null), bore = this.g.tunnels.drain() ?? (full ? this.g.tunnels.state() : null);
    return { ...(ev.length ? { BK: ev } : {}), ...(all ? { BF: all } : {}), ...(dug ? { CR: dug } : {}), ...(bore ? { TN: bore } : {}) };
  }
  private blockN = 0;
  private syncObstacles(O: number[]) {
    const g = this.g;
    O.forEach((hp, i) => { const o = g.obstacles[i]; if (!o) return; if (hp < 0 && o.alive) g.clearObstacle(o); else if (hp >= 0) o.hp = hp; });
  }

  // ------------------------------------------------------------------ desync check
  /** Compact state digest; the test compares host vs client. */
  digest() {
    const g = this.g;
    return {
      towers: g.towers.filter((t) => t.alive).map((t) => `${t.data.id}@${t.cell.c},${t.cell.r}:${upKey(t.up)}${t.fused ? 'F' : ''}:${t.owner}`).sort(),
      buildings: g.buildings.filter((b) => b.alive).map((b) => `${b.data.id}:${b.tier}:${b.owner}`).sort(),
      squads: g.squads.filter((s) => s.alive).map((s) => `${s.data.id}:${s.owner}:${s.units.length}`).sort(),
      enemies: g.enemies.filter((e) => e.alive).length,
      hq: Math.round(g.hq.health.hp), wave: g.waves.index, state: g.state,
    };
  }
}
