// t212: puts a match on your service record as it is played (so leaving early keeps what you earned), announces promotions, and draws
// the XP part of the end screens. Survival counts what medals.ts scored for you; Tower Defense counts waves held.
import type { DayTime } from '../data/daytime';
import type { Game } from '../game/Game';
import type { Overrun, OvPlayer } from '../overrun/Overrun';
import type { Unlock } from '../data/looks';
import { MEDALS, type MedalId } from '../overrun/medals';
import { medalSvg } from '../overrun/medalArt';
import { gain, profile, rankBadge, rankOf, type Profile, type Rank } from './profile';
import { xpBar } from './record';

const nf = (n: number) => Math.round(n).toLocaleString('en-US');
const KIND: Record<Unlock['kind'], string> = { camo: 'paint', reticle: 'reticle', sight: 'sight' };
export const opens = (o: Unlock[]) => o.map((u) => `${u.name} ${KIND[u.kind]}`).join(', ');
/** Someone who can play the fanfare (first person); otherwise the game's own victory jingle does. */
export const fanfare: { play: (() => void) | null } = { play: null };

export class Tour {
  earned = 0; opened: Unlock[] = []; readonly from: Rank = rankOf(profile().xp); medals: Partial<Record<MedalId, number>> = {};
  constructor(private g: Game) {}
  get promoted() { return rankOf(profile().xp).level > this.from.level; }
  bank(xp: number, also?: (p: Profile) => void) {
    const up = gain(xp, also); this.earned += Math.max(0, Math.round(xp)); if (!up) return;
    this.opened.push(...up.opened); promotion(up.rank, up.opened); if (fanfare.play) fanfare.play(); else this.g.sfx('victory');
  }
}
/** The card that slides in when you're promoted. */
function promotion(r: Rank, o: Unlock[]) {
  document.getElementById('rank-up')?.remove();
  const el = document.createElement('div'); el.id = 'rank-up'; el.setAttribute('role', 'status');
  el.innerHTML = `${rankBadge(r, 58)}<div><small>Promoted</small><b>${r.name}</b>${o.length ? `<span>New: ${opens(o)}</span>` : `<span>Rank ${r.level}</span>`}</div>`;
  document.body.appendChild(el); setTimeout(() => el.classList.add('out'), 4600); setTimeout(() => el.remove(), 5100);
}
/** What the match earned: rank, bar filling up, promotion and what it opened; and the medals. */
export function endCard(t: Tour): HTMLElement {
  const box = document.createElement('div'); box.className = 'es-box'; const r = rankOf(profile().xp), up = t.promoted;
  const won = (Object.entries(t.medals) as [MedalId, number][]).filter(([, n]) => n > 0).sort((a, b) => MEDALS[b[0]].xp - MEDALS[a[0]].xp).slice(0, 8);
  box.innerHTML = `<div class="es-xp${up ? ' up' : ''}">${rankBadge(r, 58)}<div><span class="gain">+${nf(t.earned)} XP</span><b>${r.name}</b>${xpBar(r)}<small>${r.need ? `Rank ${r.level} · ${nf(r.need - r.into)} XP to rank ${r.level + 1}` : 'Top rank'}</small>${up ? `<span class="new">Promoted from ${t.from.name}${t.opened.length ? ` · New: ${opens(t.opened)}` : ''}</span>` : ''}</div></div>
    ${won.length ? `<div class="es-medals" aria-label="Medals earned">${won.map(([id, n]) => `<div title="${MEDALS[id].how}">${medalSvg(id, 44)}${n > 1 ? `<em>×${n}</em>` : ''}<br>${MEDALS[id].name}</div>`).join('')}</div>` : ''}`;
  const bar = box.querySelector<HTMLElement>('.xp-bar s')!, to = bar.style.width; bar.style.width = `${(up ? 0 : t.from.k) * 100}%`; setTimeout(() => { bar.style.width = to; }, 350);
  return box;
}

/** Survival: follows your row in the medal book. */
export class SurvivalRecord {
  readonly tour: Tour; private had: { xp: number; kills: number; got: Partial<Record<MedalId, number>> } | null = null; private t = 0; private secs = 0; private closed = false;
  private hide = () => { const p = this.ov.me; if (p) this.bank(p); };
  constructor(g: Game, private ov: Overrun) { this.tour = new Tour(g); addEventListener('pagehide', this.hide); }
  tick(p: OvPlayer, dt: number) {
    if (this.closed) return; if (this.ov.phase === 'live' && !this.ov.g.paused) this.secs += dt;
    if (!this.had) { if (!this.ov.host && !this.ov.medals.heard) return; const r = this.ov.medals.row(p); this.had = this.ov.host ? { xp: 0, kills: 0, got: {} } : { xp: r.xp, kills: p.kills, got: { ...r.got } }; } // a guest coming back: what it had was banked before
    if (this.ov.phase === 'done') return this.finish(p);
    if ((this.t += dt) >= 1.5) { this.t = 0; this.bank(p); }
  }
  private bank(p: OvPlayer, end?: (q: Profile) => void) {
    const h = this.had; if (!h) return; const r = this.ov.medals.row(p), xp = Math.floor(r.xp - h.xp), kills = Math.max(0, p.kills - h.kills); if (xp < 1 && !kills && !end) return;
    const fresh = (Object.entries(r.got) as [MedalId, number][]).map(([id, n]) => [id, n - (h.got[id] ?? 0)] as const).filter(([, n]) => n > 0), mins = this.secs / 60; this.secs = 0;
    h.xp += Math.max(0, xp); h.kills = p.kills; h.got = { ...r.got }; for (const [id, n] of fresh) this.tour.medals[id] = (this.tour.medals[id] ?? 0) + n;
    this.tour.bank(xp, (q) => { q.kills += kills; q.minutes += mins; for (const [id, n] of fresh) q.medals[id] = (q.medals[id] ?? 0) + n; q.bestStreak = Math.max(q.bestStreak, r.best); if (this.ov.hiveRounds) q.bestRound = Math.max(q.bestRound, this.ov.round); end?.(q); });
  }
  private finish(p: OvPlayer) { this.closed = true; const won = this.ov.result === 'survivors' ? p.role === 'survivor' || p.role === 'down' : !this.ov.hiveRounds && !this.ov.endless && !this.ov.rounds && (p.role === 'turned' || p.role === 'turning'); this.bank(p, (q) => { q.matches++; if (won) q.wins++; }); }
  /** The match just ended and the end screen is about to draw: put everything on the record first. */
  close(p: OvPlayer) { if (!this.closed && this.had) this.finish(p); }
  dispose() { removeEventListener('pagehide', this.hide); }
}

/** Tower Defense (alone, co-op or versus): XP for every wave held, more for winning. */
export function defenseRecord(g: Game, mul: number, versusRole: () => 'defender' | 'invader' | null) {
  const tour = new Tour(g); let waves = g.waves.index, last = performance.now(), secs = 0, over = false; const t0 = performance.now();
  const step = () => {
    const now = performance.now(), dt = Math.min(2, (now - last) / 1000); last = now; if (!g.paused && g.state === 'playing') secs += dt;
    if (g.waves.index > waves + 3) waves = g.waves.index; // joined a match under way: those waves were someone else's
    if (g.waves.index > waves) { let xp = 0; const n = g.waves.index - waves; for (let w = waves + 1; w <= g.waves.index; w++) xp += (25 + 2 * Math.min(w, 60)) * mul; waves = g.waves.index; const m = secs / 60; secs = 0; tour.bank(xp, (p) => { p.waves += n; p.minutes += m; }); }
    if (!over && g.state !== 'playing') {
      over = true; const role = versusRole(), won = role ? (role === 'defender') === (g.state === 'won') : g.state === 'won', long = performance.now() - t0 > 120_000, m = secs / 60; secs = 0;
      tour.bank(role ? (long ? (won ? 700 : 300) : 0) : won ? 500 * mul : 0, (p) => { p.matches++; p.minutes += m; if (won) p.wins++; });
    }
    const panel = document.querySelector('#gameover.show .panel'); if (over && panel && !panel.querySelector('.es-box')) panel.insertBefore(endCard(tour), panel.querySelector('.go-btns'));
  };
  const timer = window.setInterval(step, 500); g.bus.on('gameover', () => { setTimeout(step, 20); });
  return { tour, step, dispose: () => clearInterval(timer) };
}

/** "Play again" for a solo survival match: remembered across the reload that clears the old one. */
const AGAIN = 'bof.again'; export interface Again { map: string; minutes: number; bots: number; hiveRounds?: boolean; time?: DayTime }
export function playAgain(a: Again) { try { sessionStorage.setItem(AGAIN, JSON.stringify(a)); } catch { /* back to the menu then */ } location.reload(); }
export function takeAgain(): Again | null { try { const s = sessionStorage.getItem(AGAIN); sessionStorage.removeItem(AGAIN); const a = s ? (JSON.parse(s) as Again) : null; return a && typeof a.map === 'string' && Number.isFinite(a.minutes) && Number.isFinite(a.bots) ? a : null; } catch { return null; } }
