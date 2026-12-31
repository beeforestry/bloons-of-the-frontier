// t268: the three cards after every fifth wave. They wait at the top of the map while the game goes on; "Later" folds them into a small button.
import './pick.css';
import type { Game } from '../game/Game';
import { PICK_BY_ID, type PickId } from '../systems/Picks';

const LABEL = { tower: 'Towers', army: 'Troops & HQ', money: 'Money' } as const;
export class PickBonus {
  private el: HTMLElement; private pill: HTMLButtonElement; private sig = ''; private folded = false; private last = '';
  constructor(private g: Game) {
    document.getElementById('pick-bonus')?.remove(); document.getElementById('pick-pill')?.remove(); const stage = document.getElementById('stage')!;
    const el = (this.el = document.createElement('div')); el.id = 'pick-bonus'; el.hidden = true; el.setAttribute('role', 'group'); el.setAttribute('aria-label', 'Pick a bonus');
    const pill = (this.pill = document.createElement('button')); pill.type = 'button'; pill.id = 'pick-pill'; pill.hidden = true; pill.onclick = () => { this.folded = false; this.refresh(); }; stage.append(el, pill);
    el.addEventListener('click', (ev) => { const t = (ev.target as HTMLElement).closest<HTMLElement>('[data-pick],.pb-later'); if (!t) return; if (t.dataset.pick) this.g.pickBonus(t.dataset.pick); else this.folded = true; this.refresh(); });
    for (const n of ['pointerdown', 'wheel'] as const) el.addEventListener(n, (ev) => ev.stopPropagation());
  }
  refresh() {
    const p = this.g.picks, on = this.g.state === 'playing' && p.open && p.on.length > 0, key = p.on.join(); if (key && key !== this.last) this.folded = false; this.last = key;
    const sig = on ? `${key}|${p.owed}|${this.folded}|${p.got.length}|${this.g.waves.index}` : ''; if (sig === this.sig) return; this.sig = sig;
    this.el.hidden = !on || this.folded; this.pill.hidden = !on || !this.folded; document.body.classList.toggle('pick-on', on && !this.folded); if (!on) return;
    this.pill.textContent = `🎁 Pick a bonus${p.owed ? ` (${p.owed + 1})` : ''}`;
    const had = [...new Set(p.got)].map((id) => `<span title="${PICK_BY_ID[id].name}">${PICK_BY_ID[id].icon}${p.n(id) > 1 ? `×${p.n(id)}` : ''}</span>`).join('');
    this.el.innerHTML = `<div class="pb-head"><b>Pick a bonus</b><span>It lasts for the rest of the match.</span><button type="button" class="pb-later">Later</button></div><div class="pb-row">${p.on.map((id: PickId) => { const d = PICK_BY_ID[id], n = p.n(id);
      return `<button type="button" class="pb-card k-${d.kind}" data-pick="${id}"><i>${d.icon}</i><em>${LABEL[d.kind]}</em><b>${d.name}${n && d.max < 99 ? ` ${n + 1}` : ''}</b><small>${p.text(id)}</small></button>`; }).join('')}</div>${had ? `<div class="pb-had">You have ${had}</div>` : ''}`;
  }
}
