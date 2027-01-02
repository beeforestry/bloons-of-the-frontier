import './graphics.css';
import './audio.css';
import { getVolume, setChannelVolume, onVolumeChange, type VolumeChannel } from '../audio/volumes';
import { music, MUSIC_NAMES, type MusicLevel } from '../audio/music';
import { menuSfx } from './mainMenu';
import { onEscape } from './modalKeys';

const ROWS: [VolumeChannel, string, string][] = [
  ['music', 'Music volume', 'Songs and background music'],
  ['sfx', 'Sound effects volume', 'Weapons, monsters, ambience, voices and menu sounds'],
];

export function openAudio() {
  if (document.getElementById('audio-menu')) return;
  const previous = document.activeElement as HTMLElement | null;
  const el = document.createElement('div');
  el.id = 'audio-menu'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-labelledby', 'audio-title');
  el.innerHTML = `<div class="gm-card audio-card"><header><h2 id="audio-title">Audio settings</h2><button class="btn" id="audio-close" type="button">Done</button></header>
    <div class="audio-body">
    ${ROWS.map(([ch, name, note]) => `<div class="audio-row"><label for="audio-${ch}"><b>${name}</b><small>${note}</small></label><output id="audio-${ch}-value" for="audio-${ch}"></output>
      <input id="audio-${ch}" data-volume="${ch}" type="range" min="0" max="100" step="1" aria-label="${name}"></div>`).join('')}
    <div class="audio-mode"><span>Music playback</span><div role="group" aria-label="Music playback">${MUSIC_NAMES.map((n, i) => `<button class="btn" type="button" data-audio-music="${i}">${n}</button>`).join('')}</div></div>
    <p>Set a slider to 0 to mute it. Changes apply immediately and are saved on this device.</p>
    </div></div>`;
  document.body.appendChild(el);
  const paint = () => {
    for (const [ch] of ROWS) {
      const v = getVolume(ch), input = el.querySelector<HTMLInputElement>(`#audio-${ch}`)!, output = el.querySelector<HTMLOutputElement>(`#audio-${ch}-value`)!;
      input.value = String(v); input.setAttribute('aria-valuetext', v === 0 ? 'Muted' : `${v}%`);
      output.textContent = v === 0 ? '0 · Muted' : `${v}%`;
      input.style.setProperty('--fill', `${v}%`);
    }
    for (const b of Array.from(el.querySelectorAll<HTMLElement>('[data-audio-music]'))) {
      const on = Number(b.dataset.audioMusic) === music.level;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    }
  };
  for (const input of Array.from(el.querySelectorAll<HTMLInputElement>('[data-volume]'))) {
    const ch = input.dataset.volume as VolumeChannel;
    input.addEventListener('input', () => {
      const v = Number(input.value);
      setChannelVolume(ch, v);
      // Raising the music slider also turns music back on if its playback switch was off.
      if (ch === 'music' && v > 0 && music.level === 0) music.setLevel(2);
      paint();
    });
    input.addEventListener('change', () => { if (ch === 'sfx' && getVolume('sfx') > 0) { menuSfx.unlock(); menuSfx.play('select'); } });
  }
  for (const b of Array.from(el.querySelectorAll<HTMLElement>('[data-audio-music]'))) b.onclick = () => { music.setLevel(Number(b.dataset.audioMusic) as MusicLevel); paint(); };
  const unsubscribe = onVolumeChange(paint);
  const close = () => { el.remove(); unsubscribe(); stop(); if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  const stop = onEscape(close);
  el.querySelector<HTMLElement>('#audio-close')!.onclick = close;
  el.addEventListener('pointerdown', (e) => { if (e.target === el) close(); });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      const items = Array.from(el.querySelectorAll<HTMLElement>('button, input'));
      const i = items.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
    }
  });
  paint();
  el.querySelector<HTMLElement>('#audio-close')!.focus({ preventScroll: true });
}
