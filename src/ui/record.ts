// t212: the service record: your rank and XP, what you've done, the medals you've won, and the looks your rank has opened for your gun.
import { CAMOS, SIGHTS, UNLOCKS, type CamoId, type ReticleId, type SightId, type Unlock } from '../data/looks';
import { MEDALS, type MedalId } from '../overrun/medals';
import { medalSvg } from '../overrun/medalArt';
import { gunLook, onProfile, pickLook, profile, rankBadge, rankOf, TOP, unlocked, type Rank } from './profile';
import './record.css';

const hex = (n: number) => '#' + n.toString(16).padStart(6, '0'), nf = (n: number) => Math.round(n).toLocaleString('en-US');
export const xpBar = (r: Rank) => `<i class="xp-bar" role="progressbar" aria-label="XP to the next rank" aria-valuenow="${Math.round(r.k * 100)}" aria-valuemin="0" aria-valuemax="100"><s style="width:${(r.k * 100).toFixed(1)}%"></s></i>`;
/** A small drawing of a reticle, the same shapes as on the glass. */
export function reticleSvg(id: ReticleId, col = '#ff5a44'): string {
  const d: Record<ReticleId, string> = {
    ring: '<circle cx="20" cy="20" r="11" fill="none"/><circle cx="20" cy="20" r="1.6" class="f"/><path d="M20 4V8M20 32V36M4 20H8M32 20H36"/>', dot: '<circle cx="20" cy="20" r="3" class="f"/>', cross: '<circle cx="20" cy="20" r="1.2" class="f"/><path d="M20 5V15M20 25V35M5 20H15M25 20H35"/>',
    chevron: '<path d="M12 29L20 19L28 29M20 33V38" fill="none"/>', horseshoe: '<path d="M14 31A12 12 0 1 1 26 31" fill="none"/><circle cx="20" cy="20" r="1.6" class="f"/>' };
  return `<svg viewBox="0 0 40 40" width="34" height="34" style="--c:${col}" aria-hidden="true">${d[id]}</svg>`;
}
const camoCss = (id: string) => { const c = id === 'none' ? [0x3a3b38, 0x23231f, 0x55564f] : CAMOS[id as Exclude<CamoId, 'none'>].c; return `background:radial-gradient(circle at 22% 30%,${hex(c[1])} 0 22%,transparent 23%),radial-gradient(circle at 74% 24%,${hex(c[2])} 0 17%,transparent 18%),radial-gradient(circle at 62% 76%,${hex(c[1])} 0 24%,transparent 25%),radial-gradient(circle at 14% 84%,${hex(c[2])} 0 18%,transparent 19%),${hex(c[0])}`; };
const pick = (u: Unlock, on: boolean) => { const open = unlocked(u.kind, u.id);
  return `<button type="button" class="lk-pick${on ? ' on' : ''}${open ? '' : ' locked'}" data-kind="${u.kind}" data-id="${u.id}" aria-pressed="${on}" ${open ? '' : 'aria-disabled="true"'}><span class="lk-sw"${u.kind === 'camo' ? ` style="${camoCss(u.id)}"` : ''}>${u.kind === 'reticle' ? reticleSvg(u.id as ReticleId) : u.kind === 'sight' ? `<i style="background:${hex(SIGHTS[u.id as SightId].hex)}"></i>` : ''}${open ? '' : '<em>🔒</em>'}</span><b>${u.name}</b><small>${open ? (on ? 'In use' : 'Use') : `Rank ${u.level}`}</small></button>`; };

export function openRecord(from?: HTMLElement | null) {
  document.getElementById('service-record')?.remove();
  const ov = document.createElement('div'); ov.id = 'service-record'; ov.className = 'overlay show'; ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-modal', 'true'); ov.setAttribute('aria-labelledby', 'sr-title');
  const p = profile(), r = rankOf(p.xp), next = UNLOCKS.find((u) => u.level > r.level);
  const stat = (v: string, l: string) => `<div><dd>${v}</dd><dt>${l}</dt></div>`;
  ov.innerHTML = `<div class="panel sr">
    <header class="sr-head">${rankBadge(r, 76)}<div class="sr-rank"><small>SERVICE RECORD</small><h2 id="sr-title">${r.name}</h2><div class="sr-xp">${xpBar(r)}<span>${r.level >= TOP ? `Top rank · ${nf(p.xp)} XP` : `Rank ${r.level} · ${nf(r.into)} / ${nf(r.need)} XP`}</span></div>${next ? `<p>Next unlock at rank ${next.level}: <b>${next.name}</b> ${next.kind === 'camo' ? 'paint' : next.kind === 'sight' ? 'sight colour' : 'reticle'}</p>` : '<p>Every look is yours.</p>'}</div>
      <button type="button" class="btn sr-x" id="sr-close" aria-label="Close">✕</button></header>
    <dl class="sr-stats">${stat(nf(p.kills), 'Kills')}${stat(String(p.bestStreak), 'Best streak')}${stat(p.bestRound ? String(p.bestRound) : '–', 'Best hive round')}${stat(nf(p.waves), 'Waves held')}${stat(`${p.wins} / ${p.matches}`, 'Wins')}${stat(p.minutes >= 60 ? `${Math.floor(p.minutes / 60)} h ${Math.round(p.minutes % 60)} m` : `${Math.round(p.minutes)} m`, 'Field time')}</dl>
    <section class="sr-look"><canvas id="sr-gun" aria-label="Your gun"></canvas><div class="sr-picks"></div></section>
    <h3>Medals <small>${Object.keys(p.medals).filter((k) => k in MEDALS).length} of ${Object.keys(MEDALS).length}</small></h3>
    <div class="sr-medals">${(Object.keys(MEDALS) as MedalId[]).map((id) => `<div class="${p.medals[id] ? '' : 'none'}" title="${MEDALS[id].how}">${medalSvg(id, 52)}<b>${MEDALS[id].name}</b><small>${p.medals[id] ? '×' + nf(p.medals[id]) : MEDALS[id].how}</small></div>`).join('')}</div>
    <p class="hint">Medals and streaks come from Survival; Tower Defense waves earn XP too. Paints and sights only change looks. Saved in this browser.</p></div>`;
  document.body.appendChild(ov);
  let view: { show(l: ReturnType<typeof gunLook>): void; dispose(): void } | null = null, gone = false;
  const picks = () => {
    const q = profile(), had = document.activeElement as HTMLElement | null, key = had?.dataset?.kind ? `[data-kind="${had.dataset.kind}"][data-id="${had.dataset.id}"]` : '';
    const row = (t: string, kind: Unlock['kind'], cur: string) => `<div class="lk-row"><h4>${t}</h4><div>${UNLOCKS.filter((u) => u.kind === kind).map((u) => pick(u, u.id === cur)).join('')}</div></div>`;
    const box = ov.querySelector<HTMLElement>('.sr-picks')!; box.innerHTML = row('Paint', 'camo', q.camo) + row('Reticle', 'reticle', q.reticle) + row('Sight colour', 'sight', q.sight || 'red');
    box.querySelectorAll<HTMLButtonElement>('.lk-pick').forEach((b) => b.onclick = () => { if (pickLook(b.dataset.kind as Unlock['kind'], b.dataset.id!)) { picks(); view?.show(gunLook()); } else { b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope'); } });
    if (key) box.querySelector<HTMLElement>(key)?.focus({ preventScroll: true });
  };
  picks();
  void import('../fps/gunPreview').then((m) => { if (gone) return; view = m.gunPreview(ov.querySelector('#sr-gun')!); if (view) view.show(gunLook()); else ov.querySelector('#sr-gun')!.remove(); }).catch(() => ov.querySelector('#sr-gun')?.remove());
  const close = () => { gone = true; view?.dispose(); ov.remove(); removeEventListener('keydown', key, true); from?.focus?.({ preventScroll: true }); };
  const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  addEventListener('keydown', key, true); ov.addEventListener('pointerdown', (e) => { if (e.target === ov) close(); });
  const x = ov.querySelector<HTMLButtonElement>('#sr-close')!; x.onclick = close; x.focus({ preventScroll: true });
}
/** The rank plate: badge, rank and XP bar; opens the service record. Keeps itself up to date. */
export function rankPlate(id: string): HTMLButtonElement {
  const b = document.createElement('button'); b.type = 'button'; b.id = id; b.className = 'rank-plate'; b.title = 'Service record: rank, medals, gun looks';
  const paint = () => { const r = rankOf(profile().xp); b.innerHTML = `${rankBadge(r, 44)}<span><b>${r.name}</b>${xpBar(r)}<small>Rank ${r.level} · Service record</small></span>`; };
  paint(); const off = onProfile(() => { if (b.isConnected) paint(); else off(); }); b.onclick = () => openRecord(b); return b;
}
