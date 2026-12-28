// t212: medals, the kill streak and its rewards on your screen: medal pop-ups under the match timer, the streak meter by your ammo with
// three rewards on it (T, a tap or the right stick button calls the best one in), and the sounds that go with them.
import type { Game } from '../game/Game';
import type { Overrun } from '../overrun/Overrun';
import { MEDALS, REWARDS, type MedalId, type RewardId } from '../overrun/medals';
import { medalSvg } from '../overrun/medalArt';
import type { PerkAudio } from './perks';
import './streak.css';
import { tapButton } from '../ui/touchLayout';

export interface StreakHost { root: HTMLElement; touchLayer: HTMLElement | null; ov: Overrun; g: Game; audio: PerkAudio; /** where the crosshair meets the ground, map px */ aim(): { x: number; y: number } }
const SHOW = 3, HOLD = 1.7;

export class StreakHud {
  private meter: HTMLElement; private row: HTMLElement; private seen = -1; private queue: MedalId[] = []; private live: { el: HTMLElement; t: number }[] = []; private gap = 0;
  private sig = ''; private ready = 0;
  stats = { shown: 0, calls: 0 };
  constructor(private h: StreakHost) {
    this.row = document.createElement('div'); this.row.className = 'md-row'; this.row.setAttribute('aria-live', 'polite'); h.root.appendChild(this.row);
    this.meter = document.createElement('div'); this.meter.className = 'sk'; this.meter.id = 'ps-streak'; this.meter.hidden = true;
    this.meter.innerHTML = `<div class="sk-n"><b>0</b><small>streak</small></div>${REWARDS.map((r) => `<button type="button" class="sk-r" data-id="${r.id}" title="${r.name}: ${r.at} kills without falling. ${r.blurb}"><span>${r.icon}</span><i></i><em>${r.at}</em><kbd>T</kbd></button>`).join('')}`;
    (h.touchLayer ?? h.root).appendChild(this.meter);
    this.meter.querySelectorAll<HTMLButtonElement>('.sk-r').forEach((b) => tapButton(b, () => this.call(b.dataset.id as RewardId)));
  }
  private get me() { const p = this.h.ov.me; return p ? this.h.ov.medals.row(p) : null; }
  /** Call in a reward where you look (none given = the best you hold). */
  /** a reward is waiting to be called */ get waiting() { return !!this.me?.ready.length; }
  call(id?: RewardId): boolean {
    const m = this.me, { ov, g } = this.h; if (!m || g.paused) return false;
    const best = id ?? [...REWARDS].reverse().find((r) => m.ready.includes(r.id))?.id;
    if (!best || !m.ready.includes(best)) { const n = ov.medals.next(m); g.toast(`${n.reward.icon} ${n.reward.name} in ${n.left} more kill${n.left === 1 ? '' : 's'} without falling`, '#ffd98a'); this.h.audio.play('deny'); return false; }
    const a = this.h.aim(), why = ov.actLocal('streak', { id: best, x: Math.round(a.x), y: Math.round(a.y) });
    if (why) { g.toast(why, '#ff8a7a'); this.h.audio.play('deny'); return false; }
    this.stats.calls++; this.h.audio.play('callin'); return true;
  }
  update(dt: number) {
    const m = this.me, alive = this.h.ov.me?.role === 'survivor' && this.h.ov.phase === 'live'; this.meter.hidden = !alive || !m; if (!m) return;
    if (this.seen < 0) this.seen = m.n; // reopened first person: old medals stay old
    for (const [n, id] of m.ev) if (n > this.seen) this.queue.push(id);
    this.seen = Math.max(this.seen, m.n); if (this.queue.length > 6) this.queue.splice(0, this.queue.length - 6);
    this.gap -= dt; if (this.queue.length && this.gap <= 0 && this.live.length < SHOW) { this.gap = 0.18; this.pop(this.queue.shift()!); }
    for (const l of this.live) { const was = l.t; l.t -= dt; if (was > 0.3 && l.t <= 0.3) l.el.classList.add('out'); if (l.t <= 0) l.el.remove(); }
    this.live = this.live.filter((l) => l.t > 0);
    if (m.ready.length > this.ready) this.h.audio.play('ready'); this.ready = m.ready.length;
    const nx = this.h.ov.medals.next(m), sig = `${m.streak}|${m.ready.join()}|${nx.k.toFixed(2)}`; if (sig === this.sig) return; this.sig = sig;
    const n = this.meter.querySelector('.sk-n b')!; if (+n.textContent! < m.streak) { n.classList.remove('tick'); void (n as HTMLElement).offsetWidth; n.classList.add('tick'); } n.textContent = String(m.streak);
    const best = [...REWARDS].reverse().find((r) => m.ready.includes(r.id))?.id;
    this.meter.querySelectorAll<HTMLElement>('.sk-r').forEach((b, i) => {
      const r = REWARDS[i], on = m.ready.includes(r.id), next = nx.reward.id === r.id, held = m.ready.filter((q) => q === r.id).length; b.classList.toggle('on', on); b.classList.toggle('best', best === r.id); b.classList.toggle('next', next);
      b.style.setProperty('--k', String(on ? 1 : next ? nx.k : 0)); b.querySelector('em')!.textContent = on ? (held > 1 ? '×' + held : 'READY') : next ? String(nx.left) : String(r.at);
    });
  }
  private pop(id: MedalId) {
    const m = MEDALS[id], el = document.createElement('div'); el.className = `md t${m.tier}`; el.dataset.id = id; el.innerHTML = `${medalSvg(id, 58)}<b>${m.name}</b><small>+${m.xp} XP</small>`;
    this.row.appendChild(el); this.live.push({ el, t: HOLD }); this.stats.shown++; this.h.audio.play(m.tier === 3 ? 'gold' : 'medal');
  }
  dispose() { this.meter.remove(); this.row.remove(); }
}
