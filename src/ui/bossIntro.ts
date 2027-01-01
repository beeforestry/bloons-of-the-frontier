// t272: a boss makes its entrance: black bars close in from above and below and its name comes up, for a few seconds. Nothing of it can be
// clicked, so the game under it goes on being played. First person adds a look at the boss itself (Possess.introCam).
import type { Enemy } from '../entities/Enemy';

export const INTRO_S = 3.6;
const met = new WeakSet<Enemy>();
/** Show `e`'s name once. False = it has been introduced already. */
export function introduce(e: Enemy): boolean {
  if (met.has(e)) return false; met.add(e); const [name, sub] = e.data.name.split(', '), el = document.createElement('div'); el.className = 'boss-intro'; el.setAttribute('role', 'status'); el.style.setProperty('--s', INTRO_S + 's');
  const t = document.createElement('div'), b = document.createElement('b'), i = document.createElement('i'); b.textContent = name; i.textContent = sub ?? ''; t.append(b, i); el.append(document.createElement('s'), t, document.createElement('s')); document.body.append(el); setTimeout(() => el.remove(), INTRO_S * 1000); return true;
}
export const dropIntro = () => document.querySelectorAll('.boss-intro').forEach((q) => q.remove());
