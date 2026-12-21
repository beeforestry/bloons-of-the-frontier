// Loading screen shown when a match is started before the game sprites have finished loading:
// title, a spinner + indeterminate bar, and rotating gameplay tips instead of a bare "Loading…".
// Keeps the #boot-loading id and role=status the rest of the app (and tests) look for.
const TIPS: [string, string][] = [
  ['Tower Defense', 'Space starts the next wave. Keep the HQ alive — if it falls, the frontier is lost.'],
  ['Tower Defense', 'Press F on a selected troop or tower to jump into first person and aim its shots yourself.'],
  ['Survival', 'Kills earn ★ points. Press B to build towers right where you look.'],
  ['Survival', 'Watch for supply drops: a beam of light on the map. Get there before the hive does.'],
  ['Survival', 'R reloads, V opens perks. Reload behind cover, not in the open.'],
  ['Controls', 'Controllers work in menus too: Ⓐ selects, Ⓑ goes back.'],
  ['Elements', 'Statuses combine: open the Element guide from the main menu to see every combo.'],
];

export function showLoading(label = 'Loading the frontier'): () => void {
  const el = document.createElement('div');
  el.id = 'boot-loading'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
  el.innerHTML = `<div class="bl-card">
    <p class="bl-title">Balloons <span>of the</span> Frontier</p>
    <div class="bl-status"><i class="bl-spin" aria-hidden="true"></i><span>${label}…</span></div>
    <div class="bl-bar" aria-hidden="true"><i></i></div>
    <p class="bl-tip"></p>
  </div>`;
  document.body.appendChild(el);
  const tip = el.querySelector<HTMLElement>('.bl-tip')!;
  let i = Math.floor(Math.random() * TIPS.length);
  const show = () => { const [k, t] = TIPS[i++ % TIPS.length]; tip.innerHTML = `<b>${k}</b>${t}`; tip.classList.remove('swap'); };
  show();
  const iv = window.setInterval(() => { tip.classList.add('swap'); window.setTimeout(show, 300); }, 4200);
  return () => { window.clearInterval(iv); el.remove(); };
}
