// =============================================================================
// t105 PROXIMITY EFFECTS
// Towers standing right next to an elemental or support tower pick up a small bonus:
//   ❄ next to an ice tower (element chill)  -> every 3rd hit also stamps Chilled (1 s)
//   🔥 next to a fire tower (element burn)  -> every 3rd hit also stamps Burning (1 s)
//   ☀ next to a support tower (aura)        -> +6% attack speed (own 'prox' stack, never stacks with itself)
// The stamp goes through the normal element system (src/systems/Elements.ts), so proximity can set
// up combos (e.g. a Soaking destroyer beside a Frost Bastion -> Freeze; a Shocking tesla beside a fire
// tower doesn't combo, burn + chill cancel). Only the NEAREST elemental neighbour counts, never one that
// matches the tower's own element. Recomputed every 0.5 s.
// =============================================================================
import type { Element } from '../core/types';
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import { dist } from '../core/math';

export const PROX = {
  /** Extra gap allowed between the two tower bases (px) — "next to". */
  gap: 70,
  every: 0.5,
  /** Every Nth shot carries the neighbour's element. */
  stampEvery: 3,
  /** Seconds of the proximity status. */
  dur: 1,
  /** Attack speed from an adjacent support tower. */
  rate: 0.06,
  elems: ['chill', 'burn'] as Element[],
};

export interface ProxState { elem: Element | null; elemFrom: Tower | null; support: Tower | null }

const isSupport = (t: Tower) => !!t.t.aura && t.data.kind !== 'combat';
export function proxReach(g: Game, a: Tower, b: Tower) { return g.towerRadius(a.data.id) + g.towerRadius(b.data.id) + PROX.gap; }

export function updateProximity(g: Game) {
  // t258: there is no tower limit, so only towers with something to give are looked at, by columns wide enough for the longest reach
  // (every tower against every other cost a third of a step with 500 of them).
  const ts = g.towers.filter((t) => t.alive), r = new Map<string, number>(); let far = 0;
  const rad = (t: Tower) => { let v = r.get(t.data.id); if (v === undefined) { v = g.towerRadius(t.data.id); r.set(t.data.id, v); } return v; };
  for (const t of ts) far = Math.max(far, rad(t));
  const W = far * 2 + PROX.gap, cols = new Map<number, { o: Tower; i: number; oe: Element | null; sup: boolean }[]>();
  ts.forEach((o, i) => {
    if (o.disabled) return;
    const e = o.elem, oe = e && PROX.elems.includes(e) && o.t.combat?.status ? e : null, sup = isSupport(o);
    if (oe || sup) { const k = Math.floor(o.x / W); (cols.get(k) ?? cols.set(k, []).get(k)!).push({ o, i, oe, sup }); }
  });
  for (const t of ts) {
    if (!t.t.combat || t.data.kind === 'path') { if (t.prox) { t.prox = null; t.buffs.remove('prox'); } continue; }
    let elem: Element | null = null, from: Tower | null = null, ed = Infinity, ei = 0, sup: Tower | null = null, sd = Infinity, si = 0;
    const own = t.elem, k = Math.floor(t.x / W), R = rad(t) + PROX.gap;
    for (let q = k - 1; q <= k + 1; q++) for (const n of cols.get(q) ?? []) {
      const o = n.o; if (o === t || Math.abs(o.y - t.y) > W) continue;
      const d = dist(o, t); if (d > R + rad(o)) continue;
      if (n.oe && n.oe !== own && (d < ed || (d === ed && n.i < ei))) { ed = d; ei = n.i; elem = n.oe; from = o; }
      if (n.sup && (d < sd || (d === sd && n.i < si))) { sd = d; si = n.i; sup = o; }
    }
    t.prox = elem || sup ? { elem, elemFrom: from, support: sup } : null;
    if (sup) t.buffs.apply({ sourceId: 'prox', stackKey: 'prox', bonusMaxHp: 0, bonusRangePct: 0, regen: 0, ratePct: PROX.rate, incomePct: 0 });
    else t.buffs.remove('prox');
  }
}
/** Tower panel lines ("Neighbour effects"). */
export function proxLines(t: Tower): string[] {
  const p = t.prox; if (!p) return [];
  const out: string[] = [];
  if (p.elem && p.elemFrom) out.push(`${p.elem === 'chill' ? '❄ Chill' : '🔥 Burn'} on every ${PROX.stampEvery}rd hit <i>(${p.elemFrom.t.name})</i>`);
  if (p.support) out.push(`☀ +${Math.round(PROX.rate * 100)}% attack speed <i>(${p.support.t.name})</i>`);
  return out;
}
