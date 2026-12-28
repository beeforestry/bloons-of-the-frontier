// t218: tower defense from first person. The survival build bar (build.ts) and tower panel (towerMenu.ts) run on this
// adapter: the whole tower list by faction, paid in credits, placed / upgraded / sold through the same Game calls as the
// 2D map, so co-op (host checks, own wallet, own towers) works as it does there. Also words the "start wave" button.
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import type { Vec } from '../core/types';
import type { BuildItem, BuildOv } from './build';
import type { TowerMenuOv } from './towerMenu';
import { TOWERS, towerById } from '../data/towers';
import { FACTIONS } from '../data/factions';
import { ENEMIES } from '../data/enemies';
import { UNITS, unitById } from '../data/units';
import { HEAL, MAC, POWERS } from '../data/buildings';
import { OVERLOAD, RAGE, overloadCost } from '../systems/Boosts';
import { sprite } from '../render/sprites';

const CALL_M = 75;    // drop pods, barrages and heal drops land where you can still see them
const REACH_M = 45;   // you build what you can walk up to, not the far side of the map
const CUR = '¢';
type Body = { x: number; y: number; alive: boolean };
type Me = { pid: number; role: string; points: number; towers: number; unit: Body };

const icons = new Map<string, string>();
/** The shop card's picture: the same sprite the 2D cards use (procedural ones are drawn to a data URL once). */
function icon(key: string): string {
  let s = icons.get(key); if (s) return s;
  const im = sprite(key, 0); if (!im) return ''; // not loaded yet: ask again next time
  s = im instanceof HTMLImageElement ? im.src : (im as HTMLCanvasElement).toDataURL(); icons.set(key, s); return s;
}
const isPath = (id: string) => towerById(id).kind === 'path';

export class TdBuild implements BuildOv, TowerMenuOv {
  phase = 'live'; cur = CUR; range: number; tab = 0; tabs: NonNullable<BuildOv['tabs']>;
  private lists: BuildItem[][]; private callR: number;
  constructor(private g: Game, private body: () => Body, S: number) {
    this.range = REACH_M / S; this.callR = CALL_M / S;
    this.tabs = FACTIONS.map((f) => ({ label: f.name, icon: f.icon, color: f.color }));
    this.lists = FACTIONS.map((f) => TOWERS.filter((t) => t.faction === f.id).map((t) => ({ id: t.id, cost: t.tiers[0].cost, label: t.kind === 'path' ? 'goes on the road' : t.kind, get icon() { return icon(t.sprite); } })));
    this.tabs.push({ label: 'Troops', icon: '👥', color: '#e0c050' }, { label: 'Powers', icon: '⚡', color: '#7fd3ff' });
    this.lists.push(UNITS.filter((u) => !u.free).map((u) => this.troop(u.id)), [...POWERS.map((p) => this.power(p.id as 'mac' | 'heal')), this.rage(), this.overload()]);
  }
  static TROOPS = FACTIONS.length; static POWERS = FACTIONS.length + 1;
  // ---- t219: troops and leader powers. The cards read the match live, so cooldowns and prices are always current.
  private troop(id: string): BuildItem {
    const g = this.g, d = unitById(id);
    return {
      id, get cost() { return g.deployCost(id).credits; },
      get label() { const cd = g.deployCd[id] ?? 0; return cd > 0 ? `ready in ${Math.ceil(cd)} s` : g.tech < d.tech ? `needs Tech ${d.tech}` : `${d.squadSize}× · ${g.squadCount(id)}/${d.maxSquads} squads`; },
      get icon() { const t = d.tiers[g.unitTier(id)]; return icon(t.visual.sprite ?? d.sprite); },
      get call() {
        const n = d.tiers[g.unitTier(id) + 1], need = g.researchTech(id);
        return { name: d.tiers[g.unitTier(id)].name, verb: 'DROP', price: g.costLabel(g.deployCost(id)), poor: !g.canDeploy(id), r: 45, up: n ? { text: `${n.name} ${CUR}${n.cost}${g.tech < need ? ` · Tech ${need}` : ''}`, poor: g.res.credits < n.cost || g.tech < need } : null };
      },
    };
  }
  private power(id: 'mac' | 'heal'): BuildItem {
    const g = this.g, p = POWERS.find((x) => x.id === id)!;
    /** the strip the barrage will really hit: Game.castPower snaps it to the nearest lane */
    const strip = (at: Vec): Vec[] => {
      const nl = g.nearestLane(at), q = g.paths[nl.lane].at(nl.d), o = nl.dist < 160 ? q : at, c = Math.cos(q.ang), s = Math.sin(q.ang), L = MAC.length / 2, W = MAC.width / 2;
      return [[-L, -W], [L, -W], [L, W], [-L, W]].map(([a, b]) => ({ x: o.x + a * c - b * s, y: o.y + a * s + b * c }));
    };
    return {
      id, cost: 0, icon: '', get label() { const cd = g.powerCd[id] ?? 0; return cd > 0 ? `ready in ${Math.ceil(cd)} s` : id === 'mac' ? 'strike along a lane' : 'heals troops + towers'; },
      get call() { return { name: p.name, verb: 'CALL', price: `⚡${p.energy}`, poor: !g.canCast(id), glyph: p.icon, ...(id === 'mac' ? { shape: strip } : { r: HEAL.radius }) }; },
    };
  }
  private rage(): BuildItem {
    const g = this.g;
    return { id: 'rage', cost: 0, icon: '', get label() { return g.rageT > 0 ? `active ${Math.ceil(g.rageT)} s` : g.rageCd > 0 ? `ready in ${Math.ceil(g.rageCd)} s` : `towers fire +${Math.round((RAGE.mul - 1) * 100)}%`; },
      get call() { return { name: 'Rage', verb: 'USE', price: 'free', poor: g.rageT > 0 || g.rageCd > 0, self: true, glyph: '🔥' }; } };
  }
  private overload(): BuildItem {
    const g = this.g;
    return { id: 'overload', cost: 0, icon: '', get label() { return `Lv ${g.overload}/${OVERLOAD.max} · damage`; },
      get call() { const c = overloadCost(g.overload), max = g.overload >= OVERLOAD.max; return { name: 'Overload Core', verb: 'BUY', price: max ? 'max' : `${CUR}${c}`, poor: max || g.res.credits < c, self: true, glyph: '⚙' }; } };
  }
  state() {
    if (this.tab < FACTIONS.length) return '';
    const g = this.g; return this.shop.map((s) => s.label + s.call!.price + +s.call!.poor + (s.call!.up?.text ?? '') + +!!s.call!.up?.poor).join() + Math.floor(g.energy);
  }
  /** Why a troop or power can't be used at `at` right now ('' = it can). */
  private callWhy(id: string, at: Vec, u: Body): string {
    const g = this.g, wait = (s: number) => `Ready in ${Math.ceil(s)} s`;
    if (id === 'rage') return g.rageT > 0 ? 'Rage is already on' : g.rageCd > 0 ? wait(g.rageCd) : '';
    if (id === 'overload') { const c = overloadCost(g.overload); return g.overload >= OVERLOAD.max ? 'Overload Core is maxed' : g.res.credits < c ? `Need ${CUR}${c} (have ${CUR}${Math.floor(g.res.credits)})` : ''; }
    const p = POWERS.find((x) => x.id === id);
    if (p) { if ((g.powerCd[id] ?? 0) > 0) return wait(g.powerCd[id]); if (g.energy < p.energy) return `Need ⚡${p.energy} energy (have ${Math.floor(g.energy)})`; }
    else {
      const cd = g.deployCd[id] ?? 0, c = g.deployCost(id); if (cd > 0) return wait(cd);
      const b = g.fieldBlock(id); if (b) return b; if (!g.res.canAfford(c)) return `Need ${CUR}${c.credits} (have ${CUR}${Math.floor(g.res.credits)})`;
      if (g.isWaterAt(at.x, at.y)) return 'Troops need dry land to drop on';
    }
    if (at.x < 10 || at.y < 10 || at.x > g.map.width - 10 || at.y > g.map.height - 10) return 'Outside the map';
    return Math.hypot(u.x - at.x, u.y - at.y) > this.callR ? 'Too far away' : '';
  }
  get shop() { return this.lists[this.tab]; }
  get me(): Me {
    const g = this.g, pid = g.localPid; let n = 0; for (const t of g.towers) if (t.alive && t.owner === pid) n++;
    return { pid, role: 'survivor', points: Math.floor(g.res.credits), towers: n, unit: this.body() };
  }
  shopCost(it: { cost: number }) { return it.cost; }
  placeCheck(p: { points: number; unit: Body | null }, id: string, at: Vec) {
    if (this.tab >= FACTIONS.length) {
      const why = this.g.state !== 'playing' || !p.unit?.alive ? 'The match is over' : this.callWhy(id, at, p.unit); return { why, spot: why ? null : { x: at.x, y: at.y, c: 0, r: 0 }, cost: 0 };
    }
    const g = this.g, cost = towerById(id).tiers[0].cost, no = (why: string) => ({ why, spot: null, cost });
    if (g.state !== 'playing' || !p.unit?.alive) return no('The match is over');
    if (p.points < cost) return no(`Need ${CUR}${cost} (have ${CUR}${p.points})`);
    if (Math.hypot(p.unit.x - at.x, p.unit.y - at.y) > this.range) return no('Too far away — walk closer');
    if (isPath(id)) { const s = g.roadSpot(at); return s ? { why: '', spot: { x: s.x, y: s.y, c: 0, r: 0 }, cost } : no('This one goes on the road'); }
    const spot = g.placementSpot(id, at);
    return spot ? { why: '', spot, cost } : no((!g.gridKind(id) && g.spotWhy(id, Math.round(at.x), Math.round(at.y))) || "Can't build there");
  }
  /** Is this lattice point buildable (the green ground markers)? */
  spotOk(id: string, x: number, y: number) { const g = this.g; return isPath(id) ? !!g.roadSpot({ x, y }) : g.gridKind(id) ? !!g.placementSpot(id, { x, y }) : !g.spotWhy(id, Math.round(x), Math.round(y)); }
  towerUpCost(t: Tower, p: number | null = t.plan) { return p == null ? Infinity : t.upCost(this.g, p); }
  towerSell(t: Tower) { return t.sellValue; }
  /** Same contract as Overrun.actLocal: '' = done (or sent to the host), else why not. */
  actLocal = (a: string, d: Record<string, unknown>): string => {
    const g = this.g;
    if (g.paused) return 'Paused';
    if (a === 'place') {
      const id = d.id as string, at = { x: d.x as number, y: d.y as number };
      if (id === 'mac' || id === 'heal') return g.castPower(id, at) ? '' : "Can't call that now";
      if (id === 'rage') return g.activateRage() ? '' : 'Rage is not ready';
      if (id === 'overload') return g.buyOverload() ? '' : "Can't buy that now";
      if (this.tab === TdBuild.TROOPS) { const sq = g.deploySquad(id, at); if (!sq && g.net !== 'client') return "Can't drop them now"; g.toast(`${unitById(id).name} dropping in`, '#9ff7b0'); return ''; }
      if (isPath(id)) return g.placeBarrier(id, at) ? '' : "Can't build there";
      const s = g.placementSpot(id, at); return s && g.placeTower(id, s) ? '' : "Can't build there";
    }
    if (a === 'research') {
      const id = d.id as string, n = unitById(id).tiers[g.unitTier(id) + 1], need = g.researchTech(id); if (!n) return 'Fully upgraded';
      if (g.tech < need) return `${n.name} needs Tech ${need} — build a Reactor on the map`; if (g.res.credits < n.cost) return `Need ${CUR}${n.cost} (have ${CUR}${Math.floor(g.res.credits)})`;
      return g.researchUnit(id) ? '' : "Can't upgrade right now";
    }
    const t = g.towers.find((x) => x.uid === d.uid && x.alive); if (!t) return 'That tower is gone';
    if (a === 'sell') { g.sellTower(t); return ''; }
    if (a === 'upgrade') {
      const p = d.b === 0 || d.b === 1 || d.b === 2 ? d.b : t.plan, c = this.towerUpCost(t, p); if (p == null || !isFinite(c)) return 'That path is closed';
      if (g.res.credits < c) return `Need ${CUR}${c} (have ${CUR}${Math.floor(g.res.credits)})`;
      return t.upgrade(g, p) ? '' : "Can't upgrade right now";
    }
    return 'Not available here';
  };
}

/** What the start-wave button says right now ('' = hidden: a wave is still coming in, or the match is over). */
export function waveCall(g: Game): { go: string; next: string } {
  const w = g.waves; if (g.state !== 'playing') return { go: '', next: '' };
  const early = w.earlyBonus(g);
  if (w.active) return early ? { go: `⏭ Call wave ${w.index + 2} early +${CUR}${early}`, next: '' } : { go: '', next: '' };
  const p = w.plan(g); if (!p) return { go: '', next: '' };
  const by = new Map<string, number>(); for (const s of p.groups) by.set(s.id, (by.get(s.id) ?? 0) + s.count);
  const top = [...by].sort((a, b) => +!!ENEMIES[b[0]].boss - +!!ENEMIES[a[0]].boss || b[1] - a[1]);
  return { go: `▶ Start wave ${w.index + 1}`, next: 'Next: ' + top.slice(0, 3).map(([id, n]) => `${n}× ${ENEMIES[id].name}${ENEMIES[id].boss ? ' ☠' : ''}`).join(', ') + (top.length > 3 ? '…' : '') };
}
