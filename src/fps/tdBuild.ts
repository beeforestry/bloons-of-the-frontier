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
import { sprite } from '../render/sprites';

const REACH_M = 30;   // you build what you can walk up to, not the far side of the map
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
  phase = 'live'; cur = CUR; maxTowers = Infinity; range: number; tab = 0; tabs: NonNullable<BuildOv['tabs']>;
  private lists: BuildItem[][];
  constructor(private g: Game, private body: () => Body, S: number) {
    this.range = REACH_M / S;
    this.tabs = FACTIONS.map((f) => ({ label: f.name, icon: f.icon, color: f.color }));
    this.lists = FACTIONS.map((f) => TOWERS.filter((t) => t.faction === f.id).map((t) => ({ id: t.id, cost: t.tiers[0].cost, label: t.kind === 'path' ? 'goes on the road' : t.kind, get icon() { return icon(t.sprite); } })));
  }
  get shop() { return this.lists[this.tab]; }
  get me(): Me {
    const g = this.g, pid = g.localPid; let n = 0; for (const t of g.towers) if (t.alive && t.owner === pid) n++;
    return { pid, role: 'survivor', points: Math.floor(g.res.credits), towers: n, unit: this.body() };
  }
  shopCost(it: { cost: number }) { return it.cost; }
  placeCheck(p: { points: number; unit: Body | null }, id: string, at: Vec) {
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
  towerUpCost(t: Tower) { return t.nextTier?.cost ?? Infinity; }
  towerSell(t: Tower) { return t.sellValue; }
  /** Same contract as Overrun.actLocal: '' = done (or sent to the host), else why not. */
  actLocal = (a: string, d: Record<string, unknown>): string => {
    const g = this.g;
    if (g.paused) return 'Paused';
    if (a === 'place') {
      const id = d.id as string, at = { x: d.x as number, y: d.y as number };
      if (isPath(id)) return g.placeBarrier(id, at) ? '' : "Can't build there";
      const s = g.placementSpot(id, at); return s && g.placeTower(id, s) ? '' : "Can't build there";
    }
    const t = g.towers.find((x) => x.uid === d.uid && x.alive); if (!t) return 'That tower is gone';
    if (a === 'sell') { g.sellTower(t); return ''; }
    if (a === 'upgrade') {
      const c = this.towerUpCost(t); if (!isFinite(c)) return 'Fully upgraded';
      if (g.res.credits < c) return `Need ${CUR}${c} (have ${CUR}${Math.floor(g.res.credits)})`;
      return t.upgrade(g, t.branchPick ? (d.b as number) : undefined) ? '' : "Can't upgrade right now";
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
