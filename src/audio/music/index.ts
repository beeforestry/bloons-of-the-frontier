// =============================================================================
// Plays the music (tune.ts, band.ts) from the first tap or key on: in the menu, on the map and in first person. It has an audio clock of its
// own, so a hidden tab or "off" stops it dead and it goes on from the same note. It follows the volume button (muted = no music), steps back
// while a battle is loud, while the game is paused and in first person, where you need your ears. Choice kept in localStorage: bof.music.
// =============================================================================
import { Band } from './band';
import { INTRO_BARS, LOOP_BARS } from './tune';
export type MusicLevel = 0 | 1 | 2;
export const MUSIC_NAMES = ['Off', 'Soft', 'On'] as const;
/** What is going on, asked eight times a second. loud = how loud the game's own sounds are now (rms at full volume). */
export interface Scene { paused: boolean; fp: boolean; over: boolean; loud: number }
const KEY = 'bof.music', AHEAD = 3.2;
/** share of full level for a scene: battle noise takes up to 5 dB off */
export function backOff(s: Scene | null): number { return !s ? 1 : (s.paused ? 0.35 : s.fp ? 0.7 : 1) * (s.over ? 0.5 : 1) * (1 - 0.44 * Math.max(0, Math.min(1, (s.loud - 0.04) / 0.16))); }

export class Music {
  level: MusicLevel = 2; scene: (() => Scene) | null = null;
  private volume = 0.35; private c: AudioContext | null = null; private out: GainNode | null = null; private band: Band | null = null;
  private bar = 0; private next = 0; private timer = 0; private ready = false; private stopping = 0; private subs: (() => boolean | void)[] = [];
  constructor() { try { const v = localStorage.getItem(KEY); if (v === '0' || v === '1') this.level = Number(v) as MusicLevel; } catch { /* private browsing */ } }
  /** Browsers only let sound start from a tap or a key. */
  listen() {
    const go = () => this.wake(); for (const e of ['pointerdown', 'pointerup', 'click', 'keydown'] as const) window.addEventListener(e, go, { passive: true });
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.rest(0.05); else this.wake(); }); window.addEventListener('pagehide', () => this.rest(0));
  }
  /** f runs now and at every change, until it answers false */
  onChange(f: () => boolean | void) { this.subs.push(f); f(); }
  setLevel(v: MusicLevel) { this.level = v; try { localStorage.setItem(KEY, String(v)); } catch { /* */ } if (this.wanted) this.wake(); else this.rest(0.25); this.tell(); }
  private said = false;
  private tell() { this.said = this.playing; this.subs = this.subs.filter((f) => f() !== false); }
  /** the volume button: 0 = muted */
  setVolume(v: number) { this.volume = Math.max(0, v); if (!this.c) return; if (this.wanted) this.wake(); else this.rest(0.1); }
  private get wanted() { return this.level > 0 && this.volume > 0 && !document.hidden; }
  private get gain() { return 0.86 * this.volume * (this.level === 1 ? 0.45 : 1) * backOff(this.scene?.() ?? null); }
  private wake() {
    if (!this.wanted) return; clearTimeout(this.stopping); this.stopping = 0;
    if (!this.c) {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; this.c = new AC({ latencyHint: 'playback' });
        this.out = this.c.createGain(); this.out.gain.value = 0; this.out.connect(this.c.destination); this.band = new Band(this.c, this.out); this.prepare();
      } catch { this.c = null; return; }
    }
    if (this.c.state !== 'running') void this.c.resume().catch(() => undefined);
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), 125);
  }
  private rest(fade: number) {
    const c = this.c; if (!c) return; clearInterval(this.timer); this.timer = 0; clearTimeout(this.stopping); this.out!.gain.cancelScheduledValues(c.currentTime); this.out!.gain.setTargetAtTime(0, c.currentTime, Math.max(0.005, fade / 4));
    if (this.said) this.tell();
    const stop = () => { this.stopping = 0; if (!this.wanted) void c.suspend().catch(() => undefined); }; if (fade > 0) this.stopping = window.setTimeout(stop, fade * 1000); else stop();
  }
  /** Makes the instruments one note at a time while the page has nothing else to do: first what the opening needs, then the rest. */
  private prepare() {
    const b = this.band!, first = b.jobs(0, INTRO_BARS.length + 8), ric = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback; let rest: (() => void)[] | null = null;
    const step = () => { const j = first.shift(); if (j) j(); else { this.ready = true; rest ??= b.jobs(0, INTRO_BARS.length + LOOP_BARS.length); const k = rest.shift(); if (!k) return; k(); } setTimeout(() => (ric ? ric(step, { timeout: 250 }) : step()), 8); }; step();
  }
  private tick() {
    const c = this.c!; if (c.state !== 'running') return; this.out!.gain.setTargetAtTime(this.gain, c.currentTime, 0.25); if (!this.ready) return;
    if (this.next < c.currentTime + 0.02) this.next = c.currentTime + 0.12; // the first bar, or the page was stuck: start the bar cleanly instead of cramming it
    while (this.next < c.currentTime + AHEAD) this.next = this.band!.play(this.bar++, this.next);
    if (!this.said) this.tell();
  }
  get playing() { return !!this.c && this.c.state === 'running' && this.bar > 0 && this.timer > 0; }
  /** tests */
  info() { return { level: this.level, state: this.c?.state ?? 'none', ready: this.ready, bar: this.bar, clock: +(this.c?.currentTime ?? 0).toFixed(2), gain: +(this.out?.gain.value ?? 0).toFixed(3), want: +this.gain.toFixed(3), clips: this.band?.size ?? 0, mb: +((this.band?.memory ?? 0) / 1e6).toFixed(1) }; }
}
export const music = new Music();
/** A button that turns the music on, soft or off and says which it is. */
export function musicButton(b: HTMLElement, label: (name: string) => string) {
  const at = new WeakRef(b); // a first-person screen that is gone may be forgotten
  b.addEventListener('click', () => music.setLevel(((music.level + 2) % 3) as MusicLevel)); music.onChange(() => { const e = at.deref(); if (e) e.textContent = label(MUSIC_NAMES[music.level]); return !!e; });
}
