// The nine upgrades of a tower (or a road object) as three path rows: used by the map panel (Hud.ts) and, for the
// texts and reasons, by the first-person panel (fps/towerMenu.ts).
import type { Game } from '../game/Game';
import type { TowerData } from '../core/types';
import { PATHS, canStep, isLine, lookTier, nextStep, shut, mainPath, stepAt, upCount, type Up, type UpPath, type Step } from '../data/paths';

/** Tower and Barrier both fit. */
export interface UpHolder { uid: number; data: TowerData; up: Up; upCost(g: Game, p: number): number; canUp(p: number): boolean; upgrade(g: Game, p?: number): boolean }
export interface PathRow { p: number; path: UpPath; n: number; /** of how many */ of: number; /** what the next press buys (null = shut) */ step: Step | null; /** why it is shut */ why: string; done: boolean }

export function pathRows(id: string, up: Up): PathRow[] {
  const ps = PATHS[id]; if (!ps) return [];
  const main = mainPath(up);
  if (isLine(id)) { // one line: the next tier, then a pick of two last ones
    const n = lookTier(up), pick = n === 1, row = (p: number): PathRow => { const done = main === p, step = done ? null : nextStep(id, up, p) ?? null; return { p, path: { ...ps[p], ...(pick || done ? {} : { icon: '⬆', color: '#7fd3ff' }), name: done ? 'Last upgrade' : pick ? 'Last upgrade, pick one' : 'Next upgrade' }, n, of: 2, step, done, why: done ? 'Finished' : '' }; };
    return main != null ? [row(main)] : [0, 1].filter((p) => canStep(up, p, id)).map(row);
  }
  return ps.map((path, p) => {
    const s = shut(up, p), n = up[p];
    return { p, path, n, of: 3, step: s ? null : stepAt(id, p, n) ?? null, done: s === 'done',
      why: s === 'done' ? 'Finished' : s === 'side' ? `Stops here: ${ps[main!].name} is finished` : s === 'third' ? 'This tower already follows two paths' : '' };
  });
}
/** Steps owned as dots: ●●○ */
export const dots = (n: number, of = 3) => '●'.repeat(n) + '○'.repeat(of - n);
/** The rule in one line, for a tower without upgrades. */
export const PATH_RULE = 'Three paths, nine upgrades. One path can go all the way, a second one stops at its 2nd upgrade.';
const KEYS = [',', '.', '/'];

/** The panel's HTML: buttons carry data-path="0..2"; `delta` adds the stat changes of that step (shown on big screens). */
export function pathPanel(t: UpHolder, g: Game, all: boolean, delta?: (p: number) => string): string {
  const rows = pathRows(t.data.id, t.up); if (!rows.length) return '';
  const line = isLine(t.data.id), fresh = !line && !upCount(t.up), have = g.res.credits;
  return `<div class="up-paths">${fresh ? `<div class="sp-sub up-rule">${PATH_RULE}</div>` : ''}${rows.map(({ p, path, n, of, step, why, done }) => {
    const cost = step ? t.upCost(g, p) : 0, poor = step && have < cost, own = n ? path.steps[done ? 2 : n - 1] : null;
    const pips = `<span class="up-pips" aria-label="${n} of ${of}">${[0, 1, 2].slice(0, of).map((i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>`;
    const head = `<span class="up-ic">${path.icon}</span><span class="up-tx"><small class="up-pn">${path.name}</small>`;
    if (!step) return `<div class="up-row ${done ? 'done' : 'shut'}" style="--pc:${path.color}">${head}<b>${done ? '★ ' + own!.name : own ? own.name : 'Closed'}</b><span class="up-bl">${done ? own!.blurb : why}</span></span><span class="up-r">${pips}</span></div>`;
    return `<button class="up-row${poor ? ' poor' : ''}" data-path="${p}" style="--pc:${path.color}" ${poor ? 'aria-disabled="true"' : ''} title="Key ${KEYS[p]}">${head}<b>${step.name}</b><span class="up-bl">${step.blurb}</span>${delta ? `<span class="delta">${delta(p)}</span>` : ''}</span><span class="up-r"><em>¢${cost}</em>${pips}<kbd>${KEYS[p]}</kbd></span></button>`;
  }).join('')}</div>${line ? '' : `
  <button class="btn mini up-all" id="sp-all" aria-expanded="${all}">${all ? '▴ Hide the full list' : '▾ See all 9 upgrades'}</button>${all ? allNine(t, g) : ''}`}`;
}
/** Every upgrade of the tower, path by path, with the ones it owns ticked. */
function allNine(t: UpHolder, g: Game): string {
  return `<div class="up-nine">${PATHS[t.data.id].map((path, p) => `<div class="up-col" style="--pc:${path.color}"><div class="up-ch">${path.icon} ${path.name}</div>${path.steps.map((s, i) =>
    `<div class="up-st${i < t.up[p] ? ' on' : i === t.up[p] && t.canUp(p) ? ' next' : ''}"><b>${i < t.up[p] ? '✓ ' : ''}${s.name}</b><em>¢${i === t.up[p] && t.canUp(p) ? t.upCost(g, p) : s.cost}</em><span>${s.blurb}</span></div>`).join('')}</div>`).join('')}</div>`;
}
