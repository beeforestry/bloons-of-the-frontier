// =============================================================================
// t55 Save / resume (single player only). Versioned JSON in localStorage.
// Autosaved at each wave end and on page hide; the main menu offers "Continue".
// A save that fails the version / map-size check is ignored (and cleared).
// =============================================================================
import { fusionFee } from '../data/fusion';
import { cleanUp, mainPath, upCount, upFromTier, upKey } from '../data/paths';
import type { Game } from './Game';
import type { TargetingMode } from '../core/types';
import type { DifficultyId } from '../data/difficulty';
import type { DayTime } from '../data/daytime';
import { unitById } from '../data/units';
import { buildingById } from '../data/buildings';
import { MAPS, isAvailableMap } from '../data/maps';
import type { BlockState } from './blocks';
import type { PickState } from '../systems/Picks';
import type { CraterState } from './craters';
import type { TunnelState } from './tunnels';

export const SAVE_KEY = 'bof.save', SAVE_V = 2; // v2 (t56): towers carry exact x, y (v1 cell saves migrate to cell centres)
export interface SaveData {
  /** t215 day / night */ time?: DayTime;
  v: number; at: number; map: string; mapW: number; mapH: number; diff: DifficultyId;
  wave: number; freeplay: boolean; credits: number; scrap: number; energy: number; hq: number;
  unitTiers: Record<string, number>; armory: string[];
  /** t106 Overload Core level. */
  ov?: number;
  /** t109 one-wave contract + Overload Routing. */
  ct?: string;
  or?: string;
  towers: { id: string; c: number; r: number; x?: number; y?: number; tier: number; tg: TargetingMode; fu?: number; /** saves from before the upgrade paths: which tier-3 branch */ br?: number; /** steps owned on each path, e.g. "320" */ up?: string; /** t226 co-op: whose it is */ o?: number }[];
  /** what stands on the road, with its upgrades (missing in older saves) */
  road?: { id: string; x: number; y: number; hp: number; up?: string; o?: number }[];
  buildings: { pad: number; id: string; tier: number; o?: number }[];
  squads: { id: string; x: number; y: number; n: number; auto: boolean; tg: TargetingMode; o?: number }[];
  /** damaged walls and structures: which blocks still stand (missing in older saves: all of them) */
  bk?: BlockState;
  /** t268: the bonuses picked, and those on the table */ pb?: PickState;
  /** t258: the turrets have woken the Leviathan */ lv?: number;
  /** craters (missing in older saves: none) */
  cr?: CraterState;
  /** t288: tunnels */ tn?: TunnelState;
}
const ls = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* quota/private */ } }, del: (k: string) => { try { localStorage.removeItem(k); } catch { /* */ } } };

export function snapshot(g: Game, diff: DifficultyId): SaveData {
  const w = g.res.dump();
  return {
    ...(g.dayTime ? { time: g.dayTime } : {}), v: SAVE_V, at: Date.now(), map: g.map.id, mapW: g.map.width, mapH: g.map.height, diff,
    wave: g.waves.index, freeplay: g.waves.freeplay, credits: Math.floor(w.credits), scrap: Math.floor(w.scrap), energy: g.energy, hq: Math.ceil(g.hq.health.hp),
    unitTiers: { ...g.unitTiers }, armory: [...g.armory], ov: g.overload, ct: g.contract, or: g.overloadRoute,
    towers: g.towers.filter((t) => t.alive).map((t) => ({ id: t.data.id, c: t.cell.c, r: t.cell.r, x: Math.round(t.x), y: Math.round(t.y), tier: t.tier, tg: t.targeting, up: upKey(t.up), ...(t.fused ? { fu: 1 } : {}), ...(t.owner ? { o: t.owner } : {}) })),
    road: g.barriers.filter((b) => b.alive).map((b) => ({ id: b.data.id, x: Math.round(b.x), y: Math.round(b.y), hp: Math.ceil(b.hp), up: upKey(b.up), ...(b.owner ? { o: b.owner } : {}) })),
    buildings: g.buildings.filter((b) => b.alive && b.built && b.pad).map((b) => ({ pad: g.pads.indexOf(b.pad!), id: b.data.id, tier: b.tier, ...(b.owner ? { o: b.owner } : {}) })).filter((b) => b.pad >= 0),
    squads: g.squads.filter((s) => s.alive).map((s) => { const c = s.center; return { id: s.data.id, x: Math.round(c.x), y: Math.round(c.y), n: s.units.filter((u) => u.alive).length, auto: s.auto, tg: s.targeting, ...(s.owner ? { o: s.owner } : {}) }; }),
    ...(g.blocks.state()?.length ? { bk: g.blocks.state()! } : {}), ...(g.craters.list.length ? { cr: g.craters.state() } : {}), ...(g.tunnels.list.length ? { tn: g.tunnels.state() } : {}), ...(g.levi.woke ? { lv: 1 } : {}), ...(g.picks.got.length || g.picks.on.length ? { pb: g.picks.state() } : {}),
  };
}
export function writeSave(g: Game, diff: DifficultyId) {
  if (g.mode !== 'solo' || g.net !== 'solo' || g.state !== 'playing') return;
  ls.set(SAVE_KEY, JSON.stringify(snapshot(g, diff)));
}
export function clearSave() { ls.del(SAVE_KEY); }
/** The stored save if it is this version and its map still has the same size; otherwise null (and cleared). */
export function readSave(): SaveData | null {
  const raw = ls.get(SAVE_KEY); if (!raw) return null;
  try {
    const s = JSON.parse(raw) as SaveData, m = MAPS.find((x) => x.id === s.map);
    if (!((s.v === SAVE_V || s.v === 1) && Array.isArray(s.towers))) { clearSave(); return null; }
    if (!m || m.width !== s.mapW || m.height !== s.mapH) { clearSave(); return null; }
    // Hidden maps are not offered (and must not crash). Keep the file so it can resume if the map returns.
    if (!isAvailableMap(s.map)) return null;
    return s;
  } catch { /* corrupt */ }
  clearSave(); return null;
}
/** Rebuild a fresh Game (same map + difficulty) to the saved state. Unknown ids are skipped. */
export function applySave(g: Game, s: SaveData) {
  const actor = g.actingPid; g.levi.woke = !!s.lv; g.blocks.load(s.bk); g.craters.load(s.cr); g.tunnels.load(s.tn); // before the towers: some may stand where a structure used to be
  g.res.load({ credits: 1e9, scrap: 1e9 }, true); // pay for the rebuild, then restore the real wallet
  const air: SaveData['squads'] = []; let airTier = 0;
  for (const t of s.towers) {
    try {
      g.actingPid = t.o ?? actor;
      if (t.id === 'unsc_heli') { // t257: the gunship used to be a tower: the same aircraft flies there as a troop now, as good as its best upgrades were
        const at = t.x != null && t.y != null ? { x: t.x, y: t.y } : g.grid.cellCenter(t.c, t.r), up = t.up != null ? upCount(cleanUp(t.up)) : t.tier; airTier = Math.max(airTier, up >= 4 ? 2 : up >= 2 ? 1 : 0);
        air.push({ id: 'skyranger', x: at.x, y: at.y, n: 1, auto: false, tg: t.tg, ...(t.o ? { o: t.o } : {}) }); continue;
      }
      // exact spot first; fall back to the saved cell (legacy cell-centre placements can fail the stricter free-spot check)
      const tw = (t.x !== undefined && !g.gridKind(t.id) ? g.placeTower(t.id, { c: t.c, r: t.r, x: t.x, y: t.y }) : null) ?? g.placeTower(t.id, { c: t.c, r: t.r }); if (!tw) continue;
      // before the paths a tower had tiers and a branch: tier 2 = two steps, the last tier = that path finished (nothing is lost)
      const up = t.up != null ? cleanUp(t.up) : upFromTier(t.tier, t.br);
      for (let n = 1; n <= 3; n++) for (const p of [0, 1, 2]) if (up[p] >= n) tw.upgrade(g, p);
      if (t.fu && mainPath(tw.up) != null) tw.applyFusion(g, tw.invested + fusionFee(tw.data, tw.up)); // t104: fused tower = two towers + fee
      tw.targeting = t.tg;
    } catch { /* tower id gone */ }
  }
  for (const b of s.road ?? []) {
    try { g.actingPid = b.o ?? actor; const q = g.placeBarrier(b.id, b); if (q) { q.setUp(cleanUp(b.up)); q.hp = Math.max(1, Math.min(q.maxHp, b.hp)); } } catch { /* id gone */ }
  }
  for (const b of s.buildings) {
    try {
      g.actingPid = b.o ?? actor; const pad = g.pads[b.pad]; buildingById(b.id as never); if (!pad) continue;
      const bb = g.buildOnPad(pad, b.id as never); if (!bb) continue;
      bb.tier = Math.min(b.tier, bb.data.tiers.length - 1); bb.build = null; bb.health.setBase(bb.t.stats.maxHp, 0); bb.health.hp = bb.health.max;
    } catch { /* building id gone */ }
  }
  for (const q of [...s.squads, ...air]) {
    try {
      g.actingPid = q.o ?? actor;
      const sq = g.spawnSquad(unitById(q.id), { x: q.x, y: q.y }, false);
      const extra = sq.units.splice(Math.max(1, q.n)); if (extra.length) g.units = g.units.filter((u) => !extra.includes(u));
      sq.auto = q.auto; sq.targeting = q.tg;
    } catch { /* unit id gone */ }
  }
  g.actingPid = actor;
  for (const [id, t] of Object.entries(s.unitTiers ?? {})) g.unitTiers[id] = t;
  if (air.length) g.unitTiers.skyranger = Math.max(airTier, g.unitTiers.skyranger ?? 0);
  for (const a of s.armory ?? []) g.armory.add(a as never);
  g.waves.freeplay = !!s.freeplay; g.waves.skipTo(s.wave + 1);
  g.overload = Math.max(0, s.ov ?? 0) | 0; g.picks.load(s.pb); g.picks.step(1);
  if (s.ct === 'sky' || s.ct === 'plate' || s.ct === 'supply' || s.ct === 'neutral') g.contract = s.ct;
  if (s.or === 'balanced' || s.or === 'sky' || s.or === 'plated' || s.or === 'rush') g.overloadRoute = s.or;
  g.energy = s.energy ?? g.energy; g.hq.health.hp = Math.max(1, Math.min(g.hq.health.max, s.hq));
  g.res.load({ credits: s.credits, scrap: s.scrap }, true);
  g.effects.length = 0;
}
