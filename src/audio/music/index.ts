// =============================================================================
// Plays the music (tune.ts, band.ts) from the first tap or key on: in the menu, on the map and in first person. It has an audio clock of its
// own, so a hidden tab or "off" stops it dead and it goes on from the same note. It follows the volume button (muted = no music), steps back
// while a battle is loud, while the game is paused and in first person, where you need your ears. In first person a fight brings its own music (fight.ts, t301). Choice kept in localStorage: bof.music.
// =============================================================================
import { Band } from './band';
import { INTRO_BARS, LOOP_BARS } from './tune';
import { FightScore } from './fight';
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
  /** The owner's recording streams through the same music bus. It opens the playlist, then alternates with the synthesized tune. */
  private songUrl = '';
  private song: HTMLAudioElement | null = null;
  private songGain: GainNode | null = null;
  private synth: GainNode | null = null;
  private track: 'band' | 'song' = 'band';
  private songFailed = false;
  private songPending = false;
  private bandEnd = -1;
  private bandStarts = 0;
  private fadingBand = false;
  private stall = 0;
  private lastSongTime = 0;
  private fastUntil = 0;
  private muteGate: GainNode | null = null;

  enableSong(url: string) { this.songUrl = url; this.track = 'song'; }
  private createSong() {
    const c = this.c!;
    if (this.song || !this.songUrl || this.songFailed) return;
    try {
      const a = new Audio();
      a.preload = 'auto';
      a.setAttribute('playsinline', '');
      const g = c.createGain(); g.gain.value = 0.85; g.connect(this.main!);
      c.createMediaElementSource(a).connect(g);
      this.song = a; this.songGain = g;
      a.addEventListener('ended', () => { if (this.track === 'song') { a.currentTime = 0; this.toBand(); } });
      a.addEventListener('error', () => { if (this.track === 'song') this.toBand(true); else this.songFailed = true; });
      a.addEventListener('playing', () => { this.stall = 0; this.tell(); });
      a.src = this.songUrl;
    } catch {
      this.song?.pause(); this.song = null; this.songGain?.disconnect(); this.songGain = null;
      this.songFailed = true; this.track = 'band';
      if (this.synth) this.synth.gain.value = 1;
    }
  }
  private playSong() {
    const a = this.song;
    if (!a || this.held || this.track !== 'song' || !this.wanted || !a.paused || this.songPending) return;
    this.songPending = true;
    a.play().then(() => {
      this.songPending = false;
      if (this.track !== 'song' || this.held) a.pause();
      else if (!this.wanted && !this.stopping) a.pause();
    }).catch((e: DOMException) => {
      this.songPending = false;
      if (this.track !== 'song' || !this.wanted) return;
      if (e.name === 'AbortError') { if (this.wanted) this.playSong(); return; }
      if (e.name === 'NotAllowedError') return; // the next tap tries again
      this.toBand(true);
    });
  }
  private toBand(failed = false) {
    const c = this.c;
    if (failed) this.songFailed = true;
    this.song?.pause();
    if (this.song) this.song.currentTime = 0;
    this.track = 'band'; this.bandEnd = -1; this.fadingBand = false; this.stall = 0; this.lastSongTime = 0;
    if (!c) return;
    this.bar = this.bandStarts++ === 0 ? 0 : INTRO_BARS.length;
    this.next = c.currentTime + 0.15;
    if (this.synth) {
      this.synth.gain.cancelScheduledValues(c.currentTime);
      this.synth.gain.setValueAtTime(0, c.currentTime);
      this.synth.gain.linearRampToValueAtTime(1, c.currentTime + 0.4);
    }
    this.tell();
  }
  private toSong() {
    const c = this.c!;
    this.bandEnd = -1; this.fadingBand = false; this.stall = 0; this.lastSongTime = 0;
    if (this.songFailed || !this.song) { this.songFailed = true; return; }
    this.track = 'song';
    if (this.synth) { this.synth.gain.cancelScheduledValues(c.currentTime); this.synth.gain.setValueAtTime(0, c.currentTime); }
    this.song.currentTime = 0;
    const g = this.songGain!.gain;
    g.cancelScheduledValues(c.currentTime); g.setValueAtTime(0, c.currentTime); g.linearRampToValueAtTime(0.85, c.currentTime + 0.3);
    this.playSong(); this.tell();
  }

  // ---- t301: fight music. First person says how dangerous it is around you; when that stays high the tune steps aside and waits, and the
  // fight score (fight.ts) plays until things calm down. Then the tune goes on from where it stopped.
  private main: GainNode | null = null; private fight: FightScore | null = null; private held = false; private risk = 0; private riskAt = -9; private heldAt = 0;
  /** How dangerous it is around you, 0..1, a few times a second while you are in first person. Said no more = calm. */
  danger(v: number) { if (!this.c) return; this.risk = Math.max(0, Math.min(1, v)); this.riskAt = this.c.currentTime; }
  private fightStep(c: AudioContext) {
    const f = this.fight, s = this.scene?.(); if (!f) return; const t = c.currentTime, was = f.on;
    if (s?.paused) this.riskAt = Math.max(this.riskAt, t - 1); // a pause is not the end of the fight
    f.step(t, !s?.fp || s.over || t - this.riskAt > 3 ? 0 : this.risk);
    if (f.on !== was) { this.main!.gain.setTargetAtTime(f.on ? 0 : 1, t, f.on ? 0.35 : 1.1); if (f.on) this.heldAt = t + 1.8; }
    if (f.on && !this.held && t >= this.heldAt) { this.held = true; this.song?.pause(); }
    if (!f.on && this.held) { this.held = false; this.stall = 0; this.playSong(); }
  }

  private said = false;
  private tell() { this.said = this.playing; this.subs = this.subs.filter((f) => f() !== false); }
  /** the volume button: 0 = muted */
  setVolume(v: number) {
    const next = Number.isFinite(v) ? Math.max(0, v) : 0;
    const changed = next !== this.volume; this.volume = next;
    if (!this.c) return;
    if (this.wanted) {
      this.wake();
      if (changed) { this.fastUntil = this.c.currentTime + 0.4; this.out!.gain.setTargetAtTime(this.gain, this.c.currentTime, 0.025); }
    } else if (changed || this.timer) this.rest(0.1);
  }
  private get wanted() { return this.level > 0 && this.volume > 0 && !document.hidden; }
  private get gain() { return 0.93 * this.volume * (this.level === 1 ? 0.45 : 1) * backOff(this.scene?.() ?? null); }
  private wake() {
    if (!this.wanted) return; clearTimeout(this.stopping); this.stopping = 0;
    if (this.muteGate && this.muteGate.gain.value === 0) {
      this.out!.gain.cancelScheduledValues(this.c!.currentTime);
      this.out!.gain.value = 0;
      this.muteGate.gain.value = 1;
    }
    if (!this.c) {
      try {
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext; this.c = new AC({ latencyHint: 'playback' });
        this.out = this.c.createGain(); this.out.gain.value = 0;
        this.main = this.c.createGain(); this.main.connect(this.out);
        this.muteGate = this.c.createGain(); this.out.connect(this.muteGate); this.muteGate.connect(this.c.destination);
        if (this.songUrl) { this.synth = this.c.createGain(); this.synth.gain.value = 0; this.synth.connect(this.main); }
        this.band = new Band(this.c, this.synth ?? this.main); this.fight = new FightScore(this.c, this.out, this.band.clips); this.createSong(); this.prepare();
      } catch { this.c = null; return; }
    }
    if (this.c.state !== 'running') void this.c.resume().catch(() => undefined);
    if (!this.timer) this.timer = window.setInterval(() => this.tick(), 125);
    this.playSong();
  }
  private rest(fade: number) {
    const c = this.c; if (!c) return; clearInterval(this.timer); this.timer = 0; clearTimeout(this.stopping); this.out!.gain.cancelScheduledValues(c.currentTime); this.out!.gain.setTargetAtTime(0, c.currentTime, Math.max(0.005, fade / 4));
    if (this.said) this.tell();
    const stop = () => {
      this.stopping = 0;
      if (!this.wanted) {
        this.song?.pause();
        if (this.volume === 0 && this.muteGate) this.muteGate.gain.value = 0;
        void c.suspend().catch(() => undefined);
      }
    }; if (fade > 0) this.stopping = window.setTimeout(stop, fade * 1000); else stop();
  }
  /** Makes the instruments one note at a time while the page has nothing else to do: first what the opening needs, then the rest. */
  private prepare() {
    const b = this.band!, first = b.jobs(0, INTRO_BARS.length + 8), ric = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback; let rest: (() => void)[] | null = null;
    const step = () => { const j = first.shift(); if (j) j(); else { this.ready = true; rest ??= b.jobs(0, INTRO_BARS.length + LOOP_BARS.length); const k = rest.shift(); if (!k) return; k(); } setTimeout(() => (ric ? ric(step, { timeout: 250 }) : step()), 8); }; step();
  }
  private tick() {
    const c = this.c!; if (c.state !== 'running') return;
    this.out!.gain.setTargetAtTime(this.gain, c.currentTime, c.currentTime < this.fastUntil ? 0.025 : 0.25);
    this.fightStep(c); if (this.held) return;
    if (this.track === 'song') {
      const a = this.song;
      if (!a) this.toBand(true);
      else if (a.currentTime === this.lastSongTime) {
        this.stall += 0.125;
        // A slow or stalled stream should not leave the game silent. Try the recording again after the instrumental.
        if (this.stall >= 10) this.toBand(false);
      } else { this.stall = 0; this.lastSongTime = a.currentTime; }
      if (!this.said && this.playing) this.tell();
      return;
    }
    if (!this.ready) return;
    const rotate = !!this.songUrl && !this.songFailed && !!this.song;
    if (this.bandEnd < 0) {
      if (this.next < c.currentTime + 0.02) this.next = c.currentTime + 0.12; // the first bar, or the page was stuck: start the bar cleanly instead of cramming it
      while (this.next < c.currentTime + AHEAD) {
        if (rotate && this.bar >= INTRO_BARS.length + LOOP_BARS.length) { this.bandEnd = this.next; break; }
        this.next = this.band!.play(this.bar++, this.next);
      }
    }
    if (this.bandEnd >= 0) {
      if (this.synth && !this.fadingBand && c.currentTime >= this.bandEnd - 1.5) {
        this.fadingBand = true; this.synth.gain.setTargetAtTime(0, c.currentTime, 0.3);
      }
      if (c.currentTime >= this.bandEnd + 0.2) this.toSong();
    }
    if (!this.said) this.tell();
  }
  get playing() { return !!this.c && this.c.state === 'running' && (this.held || this.track === 'song' ? !!this.song && !this.song.paused : this.bar > 0) && this.timer > 0; }
  /** tests */
  info() { return { level: this.level, state: this.c?.state ?? 'none', ready: this.ready, bar: this.bar, clock: +(this.c?.currentTime ?? 0).toFixed(2), gain: +((this.out?.gain.value ?? 0) * (this.muteGate?.gain.value ?? 1)).toFixed(3), want: +this.gain.toFixed(3), clips: this.band?.size ?? 0, mb: +((this.band?.memory ?? 0) / 1e6).toFixed(1),
      fight: this.fight?.info() ?? null, held: this.held, main: +(this.main?.gain.value ?? 1).toFixed(3),
      track: this.track, song: this.song ? { src: this.song.currentSrc || this.song.src, time: this.song.currentTime, duration: Number.isFinite(this.song.duration) ? this.song.duration : 0, paused: this.song.paused } : null }; }
}
export const music = new Music();
/** A button that turns the music on, soft or off and says which it is. */
export function musicButton(b: HTMLElement, label: (name: string) => string) {
  const at = new WeakRef(b); // a first-person screen that is gone may be forgotten
  b.addEventListener('click', () => music.setLevel(((music.level + 2) % 3) as MusicLevel)); music.onChange(() => { const e = at.deref(); if (e) e.textContent = label(MUSIC_NAMES[music.level]); return !!e; });
}
