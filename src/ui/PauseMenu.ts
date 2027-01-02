// Pause menu: Resume, 🐞 Report a problem, Settings (screen shake Full / Reduced / Off), Main menu.
// A compact card over the battlefield (the top bar stays usable, e.g. for co-op ⏸/▶).
import type { Game } from '../game/Game';
import { getShake, setShake, SHAKE_SCALE, type ShakeLevel , getReduceFlash, setReduceFlash } from './Settings';
import { openBugReport } from './BugReport';
import { music, MUSIC_NAMES, type MusicLevel } from '../audio/music';

export const phone = () => matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
export class PauseMenu {
  readonly el: HTMLElement;
  private shown = false;
  constructor(readonly g: Game, resume: () => void) {
    this.el = document.createElement('div'); this.el.id = 'pause-menu'; this.el.hidden = true;
    this.el.innerHTML = `<h2>⏸ Paused</h2>
      <div class="pm-brief" id="pm-brief"></div><div class="room-tag" id="pm-room" hidden></div>
      <button class="btn go" id="pm-resume">▶ Resume</button>
      <div class="pm-set"><span>📳 Screen shake</span><div class="seg" id="pm-shake">${(['full', 'reduced', 'off'] as const).map((v) => `<button class="btn small" data-shake="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div>
      <div class="pm-set"><span>⚡ Reduce flashing</span><div class="seg" id="pm-flash"><button class="btn small" data-flash="0">Off</button><button class="btn small" data-flash="1">On</button></div></div>
      <div class="pm-set"><span>🎵 Music</span><div class="seg" id="pm-music">${MUSIC_NAMES.map((n, i) => `<button class="btn small" data-music="${i}">${n}</button>`).join('')}</div></div>
      <button class="btn" id="pm-audio" type="button">🔊 Audio settings</button>
      <button class="btn" id="pm-gfx">Graphics</button>
      ${phone() ? '<button class="btn" id="pm-layout">🎛 First-person buttons</button>' : ''}
      <button class="btn" id="pm-bug">🐞 Report a problem</button>
      <button class="btn" id="pm-menu">⌂ Main menu</button>`;
    (document.getElementById('stage') ?? document.body).appendChild(this.el);
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    this.el.querySelector<HTMLElement>('#pm-resume')!.onclick = resume;
    this.el.querySelector<HTMLElement>('#pm-layout')?.addEventListener('click', () => void import('./touchEditor').then((m) => m.openTouchEditor()));
    this.el.querySelector<HTMLElement>('#pm-audio')!.onclick = () => void import('./AudioMenu').then((m) => m.openAudio());
    this.el.querySelector<HTMLElement>('#pm-gfx')!.onclick = () => void import('./GraphicsMenu').then((m) => m.openGraphics());
    this.el.querySelector<HTMLElement>('#pm-bug')!.onclick = () => openBugReport();
    this.el.querySelector<HTMLElement>('#pm-menu')!.onclick = () => { location.href = location.pathname; };
    for (const b of Array.from(this.el.querySelectorAll<HTMLElement>('[data-shake]'))) b.onclick = () => this.setShake(b.dataset.shake as ShakeLevel);
    this.setShake(getShake(), false);
    for (const b of Array.from(this.el.querySelectorAll<HTMLElement>('[data-flash]'))) b.onclick = () => this.setFlash(b.dataset.flash === '1');
    this.setFlash(getReduceFlash(), false);
    const tunes = Array.from(this.el.querySelectorAll<HTMLElement>('[data-music]'));
    for (const b of tunes) b.onclick = () => music.setLevel(Number(b.dataset.music) as MusicLevel);
    music.onChange(() => { for (const b of tunes) b.classList.toggle('on', Number(b.dataset.music) === music.level); });
  }
  setFlash(on: boolean, save = true) {
    if (save) setReduceFlash(on);
    this.g.reduceFlash = on;
    for (const b of Array.from(this.el.querySelectorAll<HTMLElement>('[data-flash]'))) b.classList.toggle('on', (b.dataset.flash === '1') === on);
  }
  setShake(v: ShakeLevel, save = true) {
    if (save) setShake(v);
    this.g.shakeScale = SHAKE_SCALE[v]; this.g.resetShake();
    for (const b of Array.from(this.el.querySelectorAll<HTMLElement>('[data-shake]'))) b.classList.toggle('on', b.dataset.shake === v);
  }
  update() {
    const want = this.g.paused && this.g.state === 'playing';
    if (want !== this.shown) { this.shown = want; this.el.hidden = !want; }
    if (want) {
      const b = this.el.querySelector('#pm-brief');
      if (b) b.textContent = this.g.briefStatus();
      const c = this.el.querySelector<HTMLElement>('#pm-room')!; c.hidden = !this.g.roomCode; if (!c.hidden && !c.textContent) c.innerHTML = `Room code <b>${this.g.roomCode}</b>`;
    }
  }
}
