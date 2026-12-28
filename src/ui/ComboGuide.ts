// t103: "Element combos" guide overlay (menu button + tower panel ⚗ button). English with Spanish subtitles.
import { COMBOS, ELEMENTS, type ComboId } from '../systems/Elements';
import { TOWERS, towerById } from '../data/towers';
import { RECIPES, discovered, isDiscovered } from '../data/recipes';
import { PATHS, isLine } from '../data/paths';
import { PROX } from '../systems/Proximity';
import type { Element, TowerData } from '../core/types';

/** Which towers stamp which element: by birth, or with the upgrade named in brackets. */
export function elementSources(el: Element): string[] {
  const out: string[] = [];
  for (const t of TOWERS) {
    if (t.element === el && t.tiers[0].combat?.status) { out.push(t.name); continue; }
    const st = PATHS[t.id]?.flatMap((p) => p.steps).find((x) => (x.el ?? t.element) === el && /status[+=]/.test(x.c ?? '')); if (st) out.push(`${t.name} (${isLine(t.id) ? 'last upgrade' : st.name})`);
  }
  return out;
}
/** Combos the given element takes part in. */
export function combosFor(el: Element): ComboId[] {
  return (Object.keys(COMBOS) as ComboId[]).filter((id) => COMBOS[id].recipe.includes(ELEMENTS[el].icon));
}
/** One-line element summary for a tower tier (tower panel / card). */
export function elemTag(td: TowerData, status?: number): string {
  if (!td.element || !status) return '';
  const e = ELEMENTS[td.element];
  return `${e.icon} ${e.name} ${status}s`;
}

export function openComboGuide() {
  document.getElementById('combo-guide')?.remove();
  const ov = document.createElement('div'); ov.id = 'combo-guide'; ov.className = 'overlay show combo-guide';
  const els = (Object.keys(ELEMENTS) as Element[]).map((k) => { const e = ELEMENTS[k];
    return `<div class="cg-el"><b style="color:${e.color}">${e.icon} ${e.name}</b> <i>${e.es}</i><div class="cg-src">${elementSources(k).join(' · ')}</div></div>`; }).join('');
  const cbs = (Object.keys(COMBOS) as ComboId[]).map((k) => { const c = COMBOS[k];
    return `<div class="cg-combo"><div class="cg-r">${c.recipe}</div><div><b style="color:${c.color}">${c.name}</b> <i>${c.es}</i><div>${c.desc}</div><div class="cg-es">${c.descEs}</div></div></div>`; }).join('');
  ov.innerHTML = `<div class="panel cg-panel"><h2>⚗ Element combos <small>· Combos de elementos</small></h2>
    <p class="cg-intro">Some towers stamp a status on what they hit. When a second, different status lands, they react.
    <br><span class="cg-es">Algunas torres marcan un estado al pegar. Si llega otro distinto, reaccionan.</span></p>
    <div class="cg-els">${els}</div><div class="cg-combos">${cbs}</div>
    <p class="cg-es">🔥 + ❄ se anulan (fire melts frost). Bosses resist freeze · Los jefes resisten el congelamiento.</p>
    <h3>🤝 Neighbours <small>· Vecinos</small></h3>
    <p class="cg-intro">Towers built right next to an ❄ ice tower add Chilled on every ${PROX.stampEvery}rd hit, next to a 🔥 fire tower add Burning, next to a ☀ support tower get +${Math.round(PROX.rate * 100)}% attack speed — so neighbours can set up combos.
    <br><span class="cg-es">Las torres pegadas a una de hielo / fuego añaden su estado cada ${PROX.stampEvery} golpes; junto a una de apoyo, +${Math.round(PROX.rate * 100)}% de velocidad.</span></p>
    <h3>⚛ Hidden fusions <small>· Fusiones ocultas</small> <span class="cg-count" id="cg-rec-count">${discovered().filter((d) => RECIPES.some((r) => r.id === d)).length}/${RECIPES.length}</span></h3>
    <div class="cg-recipes">${RECIPES.map((r) => { const k = isDiscovered(r.id), d = towerById(r.id);
      return `<div class="cg-rec ${k ? 'known' : 'unknown'}" data-recipe="${r.id}">${k ? `<b style="color:${d.mark?.color}">${d.name}</b> = ${towerById(r.a).name} + ${r.b.map((b) => towerById(b).name).join(' / ')}<div>${d.tiers[0].blurb}</div>` : `<b>???</b> <i>${r.hint}</i>`}</div>`; }).join('')}</div>
    <p class="cg-es">Two DIFFERENT towers side by side, each with a finished path, may react… · Dos torres distintas, juntas y con un camino completo, pueden reaccionar…</p>
    <p class="cg-credit">Idea inspired by <a href="https://github.com/vega-star/lightkeepers" target="_blank" rel="noopener">Lightkeepers</a> (vega-star, Apache-2.0).</p>
    <button class="btn" id="cg-close">Close · Cerrar</button></div>`;
  document.body.appendChild(ov);
  const close = () => ov.remove();
  ov.querySelector('#cg-close')!.addEventListener('click', close);
  ov.addEventListener('click', (ev) => { if (ev.target === ov) close(); });
}
