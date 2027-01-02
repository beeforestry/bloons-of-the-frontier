// =============================================================================
// WebAudio synth SFX: no asset files. Each sound is a short oscillator/noise
// envelope. Throttled per name so a 40-tower wave doesn't turn into static.
// Audio unlocks on the first pointer/key (browser autoplay policy).
// =============================================================================
import type { AmbientKind, FpSfxName, SfxName, Listener3d, Sfx3dName } from '../game/Game';
import { Mix } from './mix';
import { BANK, clip, forget, isVoice, levelOf, REACH, takes, type Voice } from './bank';
import { FORGE_RATE } from './forge';

/** 2026-11-24: 2D recipe names that can also play positionally in first person (pops, hits, blasts). */
const SP_2D = new Set<string>(['pop', 'splat', 'explosion', 'smash', 'zap', 'boss', 'mac', 'laser', 'hypno', 'emp', 'fuse']);
/** Base loudness per positional voice (before distance): heavy guns carry, darts and pops don't. */
const SP_LOUD: Record<string, number> = { cannon: 1, explosion: 1, mac: 1, smash: 0.9, boss: 0.9, musket: 0.9, marksman: 0.85, rail: 0.8, chaingun: 0.7, rifle: 0.65, smg: 0.55, beam: 0.5, laser: 0.5,
  zap: 0.5, emp: 0.6, creak: 0.5, lap: 0.32, dart: 0.4, arrow: 0.4, melee: 0.45, bite: 0.45, pop: 0.42, splat: 0.42, hypno: 0.4, fuse: 0.35, hit: 0.3 };
/** Inverse-distance model reference (m): full level within REF, then REF / d. */
const SP_REF = 5;
/** aaa audio: own shots that briefly duck the ambience (depth, release s, optional dip of the world bus) so the report punches through. */
const OWN_DUCK: Partial<Record<FpSfxName, [number, number, number?]>> = { cannon: [0.55, 0.9, 0.25], musket: [0.4, 0.7, 0.15], marksman: [0.4, 0.7, 0.15], rail: [0.35, 0.6], rifle: [0.12, 0.3], chaingun: [0.1, 0.25], kill: [0.18, 0.4] };
/** world sounds that duck the ambience by their (distance-scaled) loudness */
const WORLD_DUCK = new Set<string>(['explosion', 'mac', 'smash', 'boss', 'cannon', 'emp']);
/** Forged sounds of your own that do the same. */
const OWN_DUCK2: Partial<Record<Voice, [number, number, number?]>> = { missile: [0.4, 0.8, 0.15], ak: [0.14, 0.3], rocket: [0.3, 0.6, 0.1], mortar: [0.35, 0.6, 0.1], flak: [0.35, 0.6, 0.1], hammer: [0.2, 0.4], holyhammer: [0.2, 0.4], h_smash: [0.5, 0.9, 0.2], h_club: [0.3, 0.6], h_split: [0.4, 0.9, 0.15], h_rings: [0.4, 0.9, 0.15] };
const BIG = new Set<string>(['nuke', 'giantstep', 'collapse', 'h_smash', 'h_split', 'h_rings', 'h_erupt', 'roar', 'roar_giant', 'roar_dead']);
/** close-up foley / feedback that bypasses the world (no muffle, no reverb) */
const FP_UI = new Set<string>(['hit', 'kill', 'scope', 'magout', 'magin', 'bolt', 'tubes', 'swap']);
/** Full level of a forged clip (forge.ts evens them out) for your own gun, from where it happens in first person, and on the map. The square
 *  puts a level of 0.4 where the older synth voices of that level already were. */
const own = (n: Voice) => levelOf(n) ** 2 * 0.95, near = (n: Voice) => levelOf(n) ** 2 * 0.66, hum = (n: Voice) => levelOf(n) ** 2 * 0.5;
/** From above everything is far away, so small things are lifted: a dart is heard as well as a cannon, just softer. The crowd is held down in map() instead. */
const onMap = (l: number) => 0.82 * l ** 0.6;
/** What the map view hears: the middle of the screen and half its size, in map px. */
export interface MapEar { x: number; y: number; hw: number; hh: number }
/** Something that keeps going (a rotor, tank tracks): `key` = whose it is. */
export interface LoopAt { key: string; n: Voice; x: number; y: number; lift: number; k: number; rate: number }
/** ?mix=0 turns off reverb / echo / wall occlusion / distance delay (A/B); the buses + limiter stay. */
const MIX_ON = (() => { try { return new URLSearchParams(location.search).get('mix') !== '0'; } catch { return true; } })();

export class Sfx {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  /** aaa audio: bus graph (buses, ducking, reverb, limiter); master above = its UI bus. */
  mix: Mix | null = null;
  private noise: AudioBuffer | null = null;
  private last = new Map<string, number>();
  muted = false;
  volume = 0.35;
  /** t55: modest default, saved by the 🔉 button (0 = muted). */
  /** survival perks: the running context + master gain for extra procedural cues (null while muted / suspended). */
  bus(): { ctx: AudioContext; out: AudioNode } | null { return this.ctx && this.master && !this.muted && this.ctx.state === 'running' ? { ctx: this.ctx, out: this.mix?.ui ?? this.master } : null; }
  setVolume(v: number) { this.volume = v; this.muted = v <= 0; this.mix?.setVolume(v); }
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      this.mix = new Mix(this.ctx, this.volume, MIX_ON); this.master = this.mix.ui;
      const len = this.ctx.sampleRate * 0.6, b = this.ctx.createBuffer(1, len, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = b;
    } catch { this.ctx = null; }
  }
  /** 2026-11-24: while a positional voice is being built, recipes route into its chain (dst) at scale vs; spEnd = last stop time. */
  private dst: AudioNode | null = null; private vs = 1; private spEnd = 0;
  /** aaa audio: extra start delay for far positional voices (sound travels ~343 m/s) */
  private dOff = 0;
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay + this.dOff, o = c.createOscillator(), g = c.createGain(); vol *= this.vs; this.spEnd = Math.max(this.spEnd, t + dur + 0.02);
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.dst ?? this.master!); o.start(t); o.stop(t + dur + 0.02);
  }
  private burst(dur: number, vol: number, freq: number, q = 0.8, delay = 0) {
    const c = this.ctx!, t = c.currentTime + delay + this.dOff, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); vol *= this.vs; this.spEnd = Math.max(this.spEnd, t + dur);
    s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(60, freq * 0.15), t + dur); f.Q.value = q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.dst ?? this.master!); s.start(t); s.stop(t + dur);
  }
  play(n: SfxName) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = performance.now(), gap = n === 'wave' || n === 'victory' || n === 'defeat' ? 500 : n === 'fire' || n === 'pop' || n === 'laser' ? 45 : n === 'explosion' ? 90 : 60;
    if (now - (this.last.get(n) ?? 0) < gap) return;
    this.last.set(n, now);
    this.recipe2d(n);
  }
  private recipe2d(n: SfxName) {
    switch (n) {
      case 'radioCall':
        this.burst(.14, .065, 2100);
        this.tone('triangle', 440, 442, .14, .15, .08);
        this.tone('sine', 660, 660, .32, .16, .26);
        break;
      case 'radioPulse':
        this.tone('sine', 740, 748, .12, .14);
        break;
      case 'radioLock':
        [440, 554, 659, 880].forEach((f, i) => this.tone('triangle', f, f * 1.002, i === 3 ? .55 : .19, .14, i * .15));
        break;
      case 'select': this.tone('sine', 880, 1320, 0.07, 0.18); break;
      case 'tick': this.tone('sine', 1500, 1180, 0.028, 0.05); break;
      case 'command': this.tone('triangle', 520, 780, 0.06, 0.16); this.tone('triangle', 780, 1040, 0.05, 0.12, 0.06); break;
      case 'fire': this.burst(0.05, 0.12, 3500, 1.5); break;
      case 'laser': this.tone('sawtooth', 1600, 400, 0.09, 0.06); break;
      case 'rail': this.tone('square', 2400, 200, 0.18, 0.08); this.burst(0.12, 0.1, 6000); break;
      case 'pop': this.tone('sine', 900 + Math.random() * 500, 200, 0.06, 0.14); break;
      case 'splat': this.burst(0.09, 0.14, 900); break;
      // heavier boom: sharp crack, sub-bass thump, rolling debris tail
      case 'explosion': this.burst(0.08, 0.55, 7000, 1.2); this.burst(0.7, 0.6, 1100); this.tone('sine', 95, 28, 0.6, 0.55); this.tone('triangle', 60, 24, 0.8, 0.3, 0.03); this.burst(0.5, 0.18, 500, 0.6, 0.18); break;
      case 'smash': this.tone('sine', 70, 22, 0.7, 0.65); this.burst(0.6, 0.5, 700); this.burst(0.3, 0.2, 2400, 1, 0.1); break;
      case 'boss': this.tone('sawtooth', 110, 55, 0.9, 0.2); this.tone('sawtooth', 116, 58, 0.9, 0.16); this.tone('sine', 55, 30, 1.1, 0.4); break;
      case 'hypno': for (let i = 0; i < 4; i++) this.tone('sine', 400 + i * 180, 900 - i * 120, 0.22, 0.1, i * 0.07); break;
      case 'zap': this.tone('square', 3200, 600, 0.06, 0.06); this.burst(0.08, 0.12, 8000, 4); break;
      case 'mac': this.tone('sawtooth', 3000, 60, 0.35, 0.18); this.burst(0.9, 0.7, 2200); this.tone('sine', 80, 30, 0.9, 0.5); break;
      case 'ability': this.tone('triangle', 400, 1200, 0.25, 0.2); this.tone('sine', 1200, 1600, 0.15, 0.12, 0.12); break;
      case 'emp': this.tone('square', 200, 1800, 0.12, 0.12); this.tone('sine', 1800, 90, 0.5, 0.18, 0.1); break;
      case 'coin': this.tone('square', 1320, 1320, 0.05, 0.07); this.tone('square', 1760, 1760, 0.08, 0.07, 0.05); break;
      case 'orb': this.tone('sine', 660, 1980, 0.18, 0.14); break;
      case 'upgrade': for (let i = 0; i < 3; i++) this.tone('triangle', 520 * (1 + i * 0.25), 520 * (1 + i * 0.25), 0.08, 0.14, i * 0.06); break;
      case 'error': this.tone('square', 200, 140, 0.15, 0.1); break;
      case 'wave': this.tone('square', 392, 392, 0.12, 0.09); this.tone('square', 523, 523, 0.12, 0.09, 0.13); this.tone('square', 784, 784, 0.25, 0.1, 0.26); break;
      case 'victory': [523, 659, 784, 1047].forEach((f, i) => this.tone('triangle', f, f, i === 3 ? 0.6 : 0.16, 0.16, i * 0.15)); break;
      case 'defeat': [392, 330, 262, 196].forEach((f, i) => this.tone('sawtooth', f, f * 0.97, i === 3 ? 0.8 : 0.22, 0.1, i * 0.24)); break;
      case 'fuse': this.burst(0.6, 0.12, 5000, 3); break;
    }
  }

  // ---------------------------------------------------------------------------
  // t101: first-person audio. Your own gun is close to your ear, so it gets a
  // fuller report than the 2D map ticks: a sharp crack, a body thump and a short
  // echo tail, tuned per weapon (rifle, Marksman scope rifle, SMG, chaingun,
  // tank cannon, beam, rail, darts, bow, melee, monster bite). Plus hit tick,
  // kill confirm, footsteps, scope-in click, and a vehicle engine loop.
  // ---------------------------------------------------------------------------
  private fpLast = new Map<string, number>();
  fpPlayed = 0;
  fp(n: FpSfxName, k = 1) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const now = performance.now(), gap = n === 'step' ? 120 : n === 'chaingun' ? 38 : n === 'hit' || n === 'kill' ? 50 : 28;
    if (now - (this.fpLast.get(n) ?? 0) < gap) return;
    this.fpLast.set(n, now); this.fpPlayed++;
    const m = this.mix;
    // own gun + steps → own bus (reverb send, low-hp muffle); hit / kill / scope ticks stay dry and clear.
    // ±0.8 dB per-shot level jitter on top of the recipe's pitch jitter, so full auto never sounds looped
    this.dst = m ? (FP_UI.has(n) ? m.ui : m.own) : null; this.vs = FP_UI.has(n) || n === 'step' ? 1 : 0.91 + Math.random() * 0.18;
    try { if (isVoice(n)) this.forged(n, own(n) * Math.min(1.4, k)); else this.fpRecipe(n, k); } finally { this.dst = null; this.vs = 1; }
    const dk = isVoice(n) ? OWN_DUCK2[n] : OWN_DUCK[n]; if (dk && m && this.sp) { m.duck(dk[0], dk[1], dk[2] ?? 0); this.mixStats.ownDucks++; }
  }
  /** 2026-12-22: moored wooden hulls. creak = strained timber groan (slow stick-slip pitch wobble, a couple of ticks);
   *  lap = soft water slap against the planks (low noise swell + a brighter splash). */
  private hullRecipe(n: 'creak' | 'lap') {
    const c = this.ctx!, t = c.currentTime + this.dOff;
    if (n === 'creak') {
      const f0 = 95 + Math.random() * 70, dur = 0.55 + Math.random() * 0.5;
      for (const [mul, vol, type] of [[1, 0.16, 'sawtooth'], [2.01, 0.06, 'triangle']] as const) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), lfo = c.createOscillator(), lg = c.createGain();
        o.type = type; o.frequency.setValueAtTime(f0 * mul, t); o.frequency.exponentialRampToValueAtTime(f0 * mul * (0.72 + Math.random() * 0.2), t + dur);
        lfo.frequency.value = 9 + Math.random() * 9; lg.gain.value = f0 * mul * 0.035; lfo.connect(lg); lg.connect(o.frequency);
        f.type = 'lowpass'; f.frequency.value = 900; f.Q.value = 1.2;
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol * this.vs, t + dur * 0.25); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(f); f.connect(g); g.connect(this.dst ?? this.master!);
        o.start(t); lfo.start(t); o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
      }
      const ticks = 1 + Math.floor(Math.random() * 3);
      for (let i = 0; i < ticks; i++) this.burst(0.025, 0.05, 1100 + Math.random() * 900, 4, dur * (0.15 + 0.7 * Math.random()));
      this.spEnd = Math.max(this.spEnd, t + dur + 0.1);
    } else {
      this.burst(0.32, 0.22, 420 + Math.random() * 200, 0.7);
      this.burst(0.16, 0.08, 1900 + Math.random() * 700, 0.9, 0.03);
      this.tone('sine', 260 + Math.random() * 80, 120, 0.12, 0.04, 0.01);
    }
  }
  // ---------------------------------------------------------------------------
  // Forged sounds (bank.ts): each is a short clip made on this device the first time it is wanted and played through one buffer source.
  // ---------------------------------------------------------------------------
  private bufs = new Map<string, AudioBuffer>();
  /** Fewer takes of each and fewer voices at once (phones). */
  lite = (() => { try { return matchMedia('(pointer: coarse)').matches; } catch { return false; } })();
  private buffer(n: Voice, i: number): AudioBuffer {
    const k = n + i; let b = this.bufs.get(k); if (b) return b; const d = clip(n, i); b = this.ctx!.createBuffer(1, d.length, FORGE_RATE); b.getChannelData(0).set(d); forget(n, i); this.bufs.set(k, b); return b;
  }
  private forged(n: Voice, vol: number, rate = 1) {
    const c = this.ctx!, t = c.currentTime + this.dOff, s = c.createBufferSource(), g = c.createGain(), r = rate * (0.955 + Math.random() * 0.09);
    s.buffer = this.buffer(n, Math.floor(Math.random() * Math.min(takes(n), this.lite ? 2 : 9))); s.playbackRate.value = r; g.gain.value = vol * this.vs; s.connect(g); g.connect(this.dst ?? this.master!); s.start(t); this.spEnd = Math.max(this.spEnd, t + s.buffer.duration / r);
    s.onended = () => { try { s.disconnect(); g.disconnect(); } catch { /* */ } };
  }
  /** Makes the clips ahead of time, one whenever the page has nothing else to do, so the first shot of a battle costs nothing. */
  warm() {
    if (!this.ctx || this.warming) return; this.warming = true; const todo = Object.keys(BANK) as Voice[], ric = (window as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
    const next = () => { const n = todo.shift(); if (!n) return; try { this.buffer(n, 0); } catch { return; } setTimeout(() => (ric ? ric(next, { timeout: 4000 }) : next()), 60); }; setTimeout(next, 1500);
  }
  private warming = false;
  // ---- the map from above -------------------------------------------------------
  /** Where the player is looking (main.ts); null = everything at full level. */
  mapEar: (() => MapEar) | null = null;
  private mapV: { end: number; pri: number; out: GainNode }[] = []; private heat = new Map<string, { h: number; t: number }>(); private hot = { h: 0, t: 0 };
  mapStats = { played: 0, dropped: 0, throttled: 0, far: 0, peak: 0, byName: {} as Record<string, number> };
  private place(x: number | undefined, y: number | undefined, big: boolean) {
    const e = x != null && y != null ? this.mapEar?.() : null; if (!e) return { g: 1, pan: 0 };
    const dx = (x! - e.x) / e.hw, dy = (y! - e.y) / e.hh, off = Math.max(0, Math.max(Math.abs(dx), Math.abs(dy)) - 1); // off the screen: softer, and gone a screen away unless it's huge
    return { g: Math.max(big ? 0.35 : 0, 1 - off) * Math.max(0.55, Math.min(1, Math.sqrt(1000 / e.hw))), pan: Math.max(-0.7, Math.min(0.7, dx * 0.6)) };
  }
  /** A sound on the map. Many of one kind at once grow softer and rarer, so a big battle stays a battle and not a wall of noise. */
  map(n: Sfx3dName, x?: number, y?: number, k = 1, rate = 1) {
    const c = this.ctx; if (!c || this.muted || c.state !== 'running') return; const now = performance.now(), cap = this.lite ? 9 : 16;
    let h = this.heat.get(n); if (!h) this.heat.set(n, (h = { h: 0, t: -1e9 })); const dt = now - h.t; if (dt < Math.min(170, 42 + 14 * h.h)) { this.mapStats.throttled++; return; }
    const f = isVoice(n), lv = f ? levelOf(n) : SP_LOUD[n] ?? 0.5, at = this.place(x, y, lv >= 0.95); if (at.g < 0.06) { this.mapStats.far++; return; }
    h.h = h.h * Math.exp(-dt / 700) + 1; h.t = now; this.hot.h = this.hot.h * Math.exp(-(now - this.hot.t) / 700) + 1; this.hot.t = now;
    const v = Math.min(1.5, k) * at.g / ((1 + 0.22 * (h.h - 1)) * (1 + this.hot.h / 7) ** 0.75), pri = lv * v, t = c.currentTime;
    this.mapV = this.mapV.filter((q) => q.end > t); if (this.mapV.length >= cap) { let q = 0; for (let i = 1; i < this.mapV.length; i++) if (this.mapV[i].pri < this.mapV[q].pri) q = i; if (pri <= this.mapV[q].pri * 1.2) { this.mapStats.dropped++; return; } this.mapV[q].out.gain.setTargetAtTime(0, t, 0.012); this.mapV.splice(q, 1); }
    const out = c.createGain(), pan = c.createStereoPanner(); out.connect(pan); pan.pan.value = at.pan; pan.connect(this.mix?.world ?? this.master!); this.dst = out; this.spEnd = t;
    try { if (f) { this.vs = v; this.forged(n, onMap(lv), rate); } else if (SP_2D.has(n)) { this.vs = v; this.recipe2d(n as SfxName); } else if (n !== 'creak' && n !== 'lap') { this.vs = v * 1.25 * onMap(lv) / lv ** 2; this.fpRecipe(n as FpSfxName); } } finally { this.dst = null; this.vs = 1; }
    const end = this.spEnd + 0.05; this.mapV.push({ end, pri, out }); this.mapStats.peak = Math.max(this.mapStats.peak, this.mapV.length); this.mapStats.played++; this.mapStats.byName[n] = (this.mapStats.byName[n] ?? 0) + 1;
    setTimeout(() => { try { pan.disconnect(); out.disconnect(); } catch { /* */ } }, (end - t) * 1000 + 120);
  }
  // ---- things that keep going ----------------------------------------------------
  private loopV = new Map<string, { n: Voice; s: AudioBufferSourceNode; g: GainNode; p3: PannerNode | null; p2: StereoPannerNode | null }>();
  /** Everything that runs now, asked for a few times a second; the loudest few are heard. */
  loops(all: LoopAt[]) {
    const c = this.ctx; if (!c || c.state !== 'running') return; const l = this.sp, t = c.currentTime, S = l?.S ?? 1;
    const L = (this.muted ? [] : all).map((o) => { const ref = REACH[o.n] ?? SP_REF, d = l ? Math.hypot(o.x * S - l.x, o.y * S - l.z, l.ground(o.x, o.y) + o.lift - l.y) : 0, at = l ? null : this.place(o.x, o.y, false); return { o, ref, at, v: (l ? near(o.n) : hum(o.n) * at!.g) * o.k, h: l ? (d <= ref ? 1 : ref / d) : 1 }; }).filter((q) => q.v * q.h > 0.004).sort((a, b) => b.v * b.h - a.v * a.h).slice(0, this.lite || (l && !l.hrtf) ? 2 : 4), on = new Set(L.map((q) => q.o.key));
    for (const [key, v] of this.loopV) if (!on.has(key) || !!v.p3 !== !!l) { this.loopV.delete(key); v.g.gain.setTargetAtTime(0, t, 0.12); v.s.stop(t + 0.7); v.s.onended = () => { try { v.g.disconnect(); v.p3?.disconnect(); v.p2?.disconnect(); } catch { /* */ } }; }
    const many = 1 / Math.sqrt(Math.max(1, L.length));
    for (const { o, ref, at, v: vol } of L) {
      let v = this.loopV.get(o.key); if (!v) {
        const s = c.createBufferSource(), g = c.createGain(); s.buffer = this.buffer(o.n, 0); s.loop = true; g.gain.value = 0; s.connect(g); let p3: PannerNode | null = null, p2: StereoPannerNode | null = null;
        if (l) { p3 = c.createPanner(); p3.panningModel = l.hrtf ? 'HRTF' : 'equalpower'; p3.distanceModel = 'inverse'; p3.refDistance = ref; p3.maxDistance = 10000; g.connect(p3); p3.connect(this.spBus ?? this.master!); } else { p2 = c.createStereoPanner(); g.connect(p2); p2.connect(this.mix?.world ?? this.master!); }
        s.start(t, Math.random() * s.buffer.duration); this.loopV.set(o.key, (v = { n: o.n, s, g, p3, p2 }));
      }
      v.g.gain.setTargetAtTime(vol * many, t, 0.15); v.s.playbackRate.setTargetAtTime(o.rate, t, 0.2); if (v.p2) v.p2.pan.setTargetAtTime(at!.pan, t, 0.1);
      if (v.p3 && l) { const y = l.ground(o.x, o.y) + o.lift; if (v.p3.positionX) { v.p3.positionX.setTargetAtTime(o.x * S, t, 0.06); v.p3.positionY.setTargetAtTime(y, t, 0.06); v.p3.positionZ.setTargetAtTime(o.y * S, t, 0.06); } else v.p3.setPosition(o.x * S, y, o.y * S); }
    }
  }
  /** tests: what the map view and the loops did */
  mapInfo() { return { ...this.mapStats, byName: { ...this.mapStats.byName }, loops: [...this.loopV.values()].map((v) => v.n), clips: this.bufs.size, mb: +([...this.bufs.values()].reduce((a, b) => a + b.length * 4, 0) / 1e6).toFixed(1) }; }
  private fpRecipe(n: FpSfxName, k = 1) {
    const j = 0.94 + Math.random() * 0.12; // small per-shot pitch jitter so auto fire doesn't sound like a loop
    switch (n) {
      case 'rifle': this.burst(0.035, 0.5, 6500 * j, 1.2); this.tone('sine', 170 * j, 48, 0.13, 0.36); this.burst(0.28, 0.12, 1400, 0.7, 0.03); this.burst(0.35, 0.04, 700, 0.6, 0.16); break;
      case 'marksman': // big supersonic crack, chest thump, long valley echo, then the bolt cycling
        this.burst(0.05, 0.62, 9000, 1.3); this.tone('sine', 125, 32, 0.28, 0.5); this.burst(0.5, 0.14, 1000, 0.6, 0.1); this.burst(0.7, 0.06, 600, 0.6, 0.38);
        this.tone('square', 2300, 1700, 0.025, 0.05, 0.55); this.burst(0.03, 0.08, 5000, 2, 0.56); this.tone('square', 1900, 1500, 0.025, 0.05, 0.7); this.burst(0.03, 0.08, 4200, 2, 0.71); break;
      case 'smg': this.burst(0.04, 0.26, 2400 * j, 1); this.tone('triangle', 320 * j, 110, 0.05, 0.12); this.burst(0.03, 0.05, 6000, 3, 0.025); break;
      case 'chaingun': this.burst(0.03, 0.34, 5200 * j, 1.1); this.tone('sine', 130 * j, 55, 0.07, 0.26); break;
      case 'cannon': this.burst(0.1, 0.7, 5000, 1); this.tone('sine', 72, 24, 0.95, 0.72); this.tone('triangle', 48, 22, 1.1, 0.3, 0.02); this.burst(1.0, 0.36, 700, 0.6, 0.05); this.burst(0.8, 0.12, 320, 0.5, 0.45);
        this.tone('square', 900, 700, 0.04, 0.05, 0.9); this.burst(0.05, 0.1, 3500, 2, 0.92); break; // shell casing clank + breech
      case 'beam': this.tone('sawtooth', 1900 * j, 480, 0.13, 0.12); this.tone('sine', 3600 * j, 1100, 0.1, 0.07); this.burst(0.06, 0.08, 9000, 4); break;
      case 'rail': this.tone('sine', 300, 2400, 0.12, 0.07); this.tone('square', 2600, 150, 0.24, 0.13, 0.11); this.burst(0.16, 0.28, 8500, 2, 0.11); this.tone('sine', 90, 30, 0.4, 0.3, 0.11); break;
      case 'dart': this.burst(0.11, 0.22, 3200 * j, 4); this.tone('sine', 720 * j, 280, 0.09, 0.07); break;
      case 'arrow': this.tone('triangle', 180 * j, 95, 0.12, 0.2); this.burst(0.16, 0.14, 2600, 5, 0.02); break; // string thrum + flight hiss
      // t221: flint, a flash in the pan, then a deep black-powder boom that rolls away; the bow's wood creaking as it bends; the ramrod
      case 'musket': this.burst(0.015, 0.16, 6500, 3); this.burst(0.05, 0.2, 4200, 1.2, 0.022); this.burst(0.09, 0.66, 3600 * j, 0.9, 0.05); this.tone('sine', 104 * j, 27, 0.42, 0.6, 0.05); this.burst(0.55, 0.3, 850, 0.6, 0.07); this.burst(0.8, 0.08, 420, 0.5, 0.35); break;
      case 'bowdraw': for (let i = 0; i < 5; i++) this.burst(0.03, 0.05 + i * 0.008, (620 + i * 90) * j, 7, i * 0.085 + Math.random() * 0.03); this.tone('triangle', 92 * j, 148 * j, 0.42, 0.035); break;
      case 'ramrod': this.burst(0.16, 0.09, 3800 * j, 5); this.tone('sine', 1350 * j, 980, 0.07, 0.04, 0.13); this.burst(0.04, 0.16, 1500 * j, 2.5, 0.15); break;
      case 'melee': this.burst(0.18, 0.3, 2600 * j, 3); this.tone('triangle', 230 * j, 85, 0.13, 0.22, 0.05); break;
      // t214 steel: the blade through the air, into a bug, on a shield, a clean parry, a broken shield, drawn from the scabbard
      case 'swing': this.burst(0.2 * k, 0.26, 1500 * j, 1.6); this.burst(0.12, 0.16, 3800 * j, 2.4, 0.05); this.tone('sine', 420 * j, 170, 0.16, 0.05, 0.02); break;
      case 'slice': this.burst(0.05, 0.4, 5200 * j, 2.2); this.burst(0.14, 0.42, 900 * j, 1, 0.02); this.tone('sine', 150 * j, 46, 0.13, 0.4, 0.01); this.burst(0.1, 0.14, 2200, 2, 0.06); break;
      case 'clang': this.burst(0.03, 0.4, 6000 * j, 1.5); this.tone('triangle', 640 * j, 610, 0.22, 0.16); this.tone('sine', 1490 * j, 1470, 0.3, 0.09); this.tone('sine', 190 * j, 80, 0.12, 0.34); break;
      // t257: a warhammer into a bug, and into the ground
      case 'thump': this.burst(0.04, 0.5, 1800 * j, 1.2); this.tone('sine', 120 * j, 40, 0.2, 0.55); this.burst(0.12, 0.3, 700 * j, 1, 0.02); this.tone('triangle', 520 * j, 500, 0.14, 0.05); break;
      case 'slam': this.burst(0.05, 0.7, 2600 * j, 1); this.tone('sine', 78 * j, 24, 0.55, 0.8); this.burst(0.5, 0.42, 620, 0.8, 0.03); this.tone('triangle', 430 * j, 415, 0.35, 0.07, 0.01); break;
      case 'parry': this.burst(0.02, 0.4, 8500, 2); this.tone('sine', 2350 * j, 2330, 0.55, 0.13); this.tone('sine', 3720 * j, 3700, 0.42, 0.08, 0.004); this.tone('triangle', 1180 * j, 1165, 0.3, 0.1); break;
      case 'shatter': this.burst(0.16, 0.5, 2600, 0.9); this.burst(0.3, 0.3, 700, 0.8, 0.04); this.tone('sawtooth', 260, 60, 0.3, 0.2); this.tone('sine', 1100, 500, 0.24, 0.1, 0.03); break;
      case 'draw': this.burst(0.26, 0.12, 5200 * j, 5); this.tone('sine', 1500 * j, 2650 * j, 0.24, 0.05, 0.02); this.tone('sine', 2700 * j, 2690 * j, 0.4, 0.05, 0.2); break;
      case 'bite': this.burst(0.08, 0.42, 1600 * j, 2); this.tone('sawtooth', 150 * j, 55, 0.11, 0.2); this.burst(0.05, 0.2, 3000, 3, 0.07); break;
      case 'hit': this.tone('square', 2500, 2400, 0.03, 0.06); this.burst(0.025, 0.08, 7000, 3); break;
      case 'kill': this.tone('triangle', 1320, 1320, 0.05, 0.13); this.tone('triangle', 1980, 1980, 0.1, 0.13, 0.06); break;
      case 'step': this.burst(0.07, 0.11 * k, 650 + Math.random() * 350, 0.8); this.tone('sine', 85 + Math.random() * 20, 50, 0.06, 0.06 * k); break;
      case 'scope': this.tone('square', 1500, 1300, 0.025, 0.05); this.burst(0.04, 0.09, 4500, 2); this.tone('sine', 400, 380, 0.05, 0.03, 0.04); break;
    }
  }
  // ---------------------------------------------------------------------------
  // 2026-11-24: positional 3D sound in first person. While you're possessing something, every
  // other tower's / troop's / teammate's shot and every nearby pop, splat and blast plays from where
  // it happens: an HRTF PannerNode per voice (equal-power on the low quality tier), inverse-distance
  // falloff (full within 5 m, then 5/d), a distance lowpass for air absorption (far guns go dull),
  // and a hard cap on simultaneous voices (14 desktop / 8 touch / 6 low). When the cap is full a new
  // sound steals the quietest voice only if it is clearly louder; inaudible sounds (< 2.5% after
  // falloff) are culled before any node is created. Your own gun stays the close, unpanned report.
  // ---------------------------------------------------------------------------
  private sp: Listener3d | null = null;
  private spBus: GainNode | null = null;
  private spVoices: { n: string; out: GainNode; pan: PannerNode; lp: BiquadFilterNode; end: number; pri: number; d: number; az: number }[] = [];
  private spLast = new Map<string, number>();
  private spMeterN: { l: AnalyserNode; r: AnalyserNode } | null = null;
  spStats = { played: 0, culled: 0, stolen: 0, dropped: 0, throttled: 0, own: 0, peak: 0, byName: {} as Record<string, number>, last: null as null | { n: string; d: number; gain: number; az: number; lp: number; occ: boolean } };
  mixStats = { ownDucks: 0, worldDucks: 0, occluded: 0, delayed: 0, coqui: 0, birds: 0, insects: 0 };
  /** Possess hands over its (mutated-in-place) listener each frame; null = left first person. */
  listen(l: Listener3d | null) {
    const c = this.ctx;
    if (!l) { if (this.sp) { this.sp = null; for (const v of this.spVoices) this.spKill(v, 0.03); this.spVoices = []; this.mixFp(null); } return; }
    this.sp = l;
    if (!c) return;
    this.mixFp(l);
    if (!this.spBus) {
      this.spBus = c.createGain(); this.spBus.gain.value = 0.9; this.spBus.connect(this.mix?.world ?? this.master!);
      // the browser loads its HRTF database lazily (first HRTF panner); warm it up on entry so the first shots are already panned
      try { const w = c.createPanner(), z = c.createGain(); w.panningModel = 'HRTF'; z.gain.value = 0; w.connect(z); z.connect(c.destination); setTimeout(() => { try { w.disconnect(); z.disconnect(); } catch { /* */ } }, 3000); } catch { /* */ }
    }
    const L = c.listener, fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw);
    if (L.positionX) { L.positionX.value = l.x; L.positionY.value = l.y; L.positionZ.value = l.z; L.forwardX.value = fx; L.forwardY.value = 0; L.forwardZ.value = fz; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(l.x, l.y, l.z); L.setOrientation(fx, 0, fz, 0, 1, 0); }
  }
  get spOn() { return !!this.sp; }
  /** The first-person ears, or null on the map. */
  get ear() { return this.sp; }
  private mixLast = { w: -1, r: -1, hp: -1 };
  /** aaa audio: hand the listener's surroundings + health to the mix (only when they change). */
  private mixFp(l: Listener3d | null) {
    const m = this.mix; if (!m) return;
    m.setSpaceActive(!!l, !l || !l.hrtf, !!l?.touch || (l?.cap ?? 14) <= 8);
    const w = l?.walls ?? 0, r = l?.roof ?? 0, hp = l ? l.hp ?? 1 : -1, L = this.mixLast;
    if (Math.abs(w - L.w) > 0.02 || Math.abs(r - L.r) > 0.02) { L.w = w; L.r = r; m.setSpace(w, r); }
    if (!l) m.hearing.off(); else if (!this.muted) m.hearing.step(hp, l.who); // t301
    if (Math.abs(hp - L.hp) > 0.01) { L.hp = hp; m.setHealth(l ? hp : null); }
  }
  /** tests / debug: the mix graph state */
  mixInfo() { return this.mix ? { ...this.mix.info(), ...this.mixStats, ctx: this.ctx?.state ?? 'none' } : null; }
  private spKill(v: { out: GainNode; pan: PannerNode }, fade: number) {
    const c = this.ctx!; try { v.out.gain.cancelScheduledValues(c.currentTime); v.out.gain.setTargetAtTime(0, c.currentTime, fade / 3); } catch { /* */ }
    setTimeout(() => { try { v.pan.disconnect(); v.out.disconnect(); } catch { /* */ } }, fade * 1000 + 80);
  }
  /** Play n at map pixel (px, py), lift metres above the ground there. Returns true when first person owns the sound
   *  (played, culled or dropped), false when not in first person (the caller falls back to the 2D sound). */
  at3d(n: Sfx3dName, px: number, py: number, lift = 1.5, own = false, k = 1, rate = 1): boolean {
    const l = this.sp; if (!l) return false;
    if (own) { this.spStats.own++; return true; } // your own gun already has its close-up report
    const c = this.ctx;
    if (!c || this.muted || c.state !== 'running' || !this.spBus) return true;
    const x = px * l.S, z = py * l.S, y = l.ground(px, py) + lift;
    const dx = x - l.x, dy = y - l.y, dz = z - l.z, d = Math.hypot(dx, dy, dz);
    const v = isVoice(n) ? n : null, ref = v ? REACH[v] ?? SP_REF : SP_REF, loud = (v ? levelOf(v) : SP_LOUD[n] ?? 0.5) * k, gain = loud * (d <= ref ? 1 : ref / d);
    this.mix?.hearing.blast(n, d); // t301: before anything can drop the sound: it is about your ears, not about the voice
    if (gain < 0.025) { this.spStats.culled++; return true; }
    // same sound from the same ~8 m cell within 70 ms = one voice (a 40-tower volley isn't 40 voices)
    const key = n + ((x / 8) | 0) + ':' + ((z / 8) | 0), now = performance.now();
    if (now - (this.spLast.get(key) ?? -1e9) < 70) { this.spStats.throttled++; return true; }
    this.spLast.set(key, now); if (this.spLast.size > 400) this.spLast.clear();
    const t = c.currentTime;
    this.spVoices = this.spVoices.filter((v) => { if (v.end > t) return true; try { v.pan.disconnect(); v.out.disconnect(); } catch { /* */ } return false; });
    if (this.spVoices.length >= l.cap) {
      let qi = 0; for (let i = 1; i < this.spVoices.length; i++) if (this.spVoices[i].pri < this.spVoices[qi].pri) qi = i;
      if (gain <= this.spVoices[qi].pri * 1.25) { this.spStats.dropped++; return true; }
      this.spKill(this.spVoices[qi], 0.03); this.spVoices.splice(qi, 1); this.spStats.stolen++;
    }
    const fx = -Math.sin(l.yaw), fz = -Math.cos(l.yaw), rx = Math.cos(l.yaw), rz = -Math.sin(l.yaw);
    const az = Math.round(Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz) * 180 / Math.PI); // + = to your right
    const out = c.createGain(), lp = c.createBiquadFilter(), pan = c.createPanner();
    let lpf = Math.round(Math.max(1600, Math.min(20000, 22000 * Math.exp(-d / 70))));
    // aaa audio: a wall between you and the sound: dull + quieter (BVH ray, budgeted; never on the low tier)
    const occ = MIX_ON && l.hrtf && d > 3 && !!l.los?.(x, y, z);
    if (occ) { lpf = Math.min(lpf, 750); this.mixStats.occluded++; }
    lp.Q.value = occ ? 0.7 : 0.5;
    lp.type = 'lowpass'; lp.frequency.value = lpf;
    pan.panningModel = l.hrtf ? 'HRTF' : 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = ref; pan.rolloffFactor = 1; pan.maxDistance = 10000;
    if (pan.positionX) { pan.positionX.value = x; pan.positionY.value = y; pan.positionZ.value = z; } else pan.setPosition(x, y, z);
    out.connect(lp); lp.connect(pan); pan.connect(this.spBus);
    const jit = 0.9 + Math.random() * 0.2;
    this.dst = out; this.vs = v ? (occ ? 0.55 : 1) * jit : (SP_2D.has(n) ? Math.min(1.4, loud * 1.6) : loud * 0.85) * (occ ? 0.55 : 1) * jit; this.spEnd = t;
    // far shots arrive late (speed of sound), capped so a 300 m volley doesn't feel laggy
    this.dOff = MIX_ON && d > 20 ? Math.min(0.25, d / 343) : 0; if (this.dOff) this.mixStats.delayed++;
    try { if (v) this.forged(v, near(v) * k, rate); else if (n === 'creak' || n === 'lap') this.hullRecipe(n); else if (SP_2D.has(n)) this.recipe2d(n as SfxName); else this.fpRecipe(n as FpSfxName); }
    finally { this.dst = null; this.vs = 1; this.dOff = 0; }
    if ((WORLD_DUCK.has(n) || BIG.has(n)) && this.mix && gain > 0.2) { this.mix.duck(Math.min(0.6, gain * 0.7), 0.8); this.mixStats.worldDucks++; }
    this.spVoices.push({ n, out, pan, lp, end: this.spEnd + 0.05, pri: gain, d, az });
    this.spStats.played++; this.spStats.byName[n] = (this.spStats.byName[n] ?? 0) + 1; this.spStats.peak = Math.max(this.spStats.peak, this.spVoices.length);
    this.spStats.last = { n, d: +d.toFixed(1), gain: +gain.toFixed(3), az, lp: lpf, occ };
    return true;
  }
  spInfo() {
    const t = this.ctx?.currentTime ?? 0, live = this.spVoices.filter((v) => v.end > t);
    return { on: !!this.sp, hrtf: !!this.sp?.hrtf, cap: this.sp?.cap ?? 0, active: live.length, voices: live.map((v) => ({ n: v.n, d: +v.d.toFixed(1), az: v.az })), ...this.spStats, byName: { ...this.spStats.byName } };
  }
  /** Tests: left / right RMS of the positional bus over ms (proves HRTF panning + falloff on the real audio graph). */
  async spMeter(ms = 500): Promise<{ l: number; r: number }> {
    const c = this.ctx; if (!c || !this.spBus) return { l: 0, r: 0 };
    if (!this.spMeterN) { const sp = c.createChannelSplitter(2), l = c.createAnalyser(), r = c.createAnalyser(); l.fftSize = r.fftSize = 2048; this.spBus.connect(sp); sp.connect(l, 0); sp.connect(r, 1); this.spMeterN = { l, r }; }
    const { l, r } = this.spMeterN, bl = new Float32Array(2048), br = new Float32Array(2048); let sl = 0, sr = 0; const end = performance.now() + ms;
    while (performance.now() < end) { l.getFloatTimeDomainData(bl); r.getFloatTimeDomainData(br); for (let i = 0; i < 2048; i++) { sl += bl[i] * bl[i]; sr += br[i] * br[i]; } await new Promise((res) => setTimeout(res, 20)); }
    return { l: +Math.sqrt(sl).toFixed(4), r: +Math.sqrt(sr).toFixed(4) };
  }
  private eng: { o1: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode } | null = null;
  engineLevel = 0;
  /** Vehicle engine loop: idles low when parked, revs with speed; heavy = tank. */
  engine(on: boolean, speed: number, heavy: boolean) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!on && !this.eng) return;
    if (!this.eng) {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.Q.value = 2; g.gain.value = 0.0001;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(this.mix?.engine ?? this.master!); o1.start(); o2.start();
      this.eng = { o1, o2, f, g };
    }
    const e = this.eng, t = c.currentTime, s = Math.max(0, Math.min(1, speed));
    const base = heavy ? 34 + 26 * s : 52 + 64 * s;
    e.o1.frequency.setTargetAtTime(base, t, 0.18); e.o2.frequency.setTargetAtTime(base * 0.503, t, 0.18);
    e.f.frequency.setTargetAtTime((heavy ? 260 : 380) + 520 * s, t, 0.2);
    this.engineLevel = on && !this.muted ? (heavy ? 0.2 : 0.14) * (0.6 + 0.4 * s) : 0;
    e.g.gain.setTargetAtTime(Math.max(0.0001, this.engineLevel), t, on ? 0.15 : 0.08);
    if (!on) { const old = e; this.eng = null; setTimeout(() => { try { old.o1.stop(); old.o2.stop(); old.g.disconnect(); } catch { /* already stopped */ } }, 600); }
  }
  // ---------------------------------------------------------------------------
  // ambience (2026-11-18): first-person ambience. A quiet looping bed under the guns so the
  // fort and the island don't feel like a silent box:
  //  - El Morro: deep surf booming against the cliffs below the walls, a strong
  //    Atlantic wind that gusts harder the higher you stand (ramparts, garita),
  //    the odd gull.
  //  - Isla de Cabras: brighter, faster lapping surf on the riprap, a lighter
  //    breeze, gulls calling often.
  // All synthesized (looped filtered noise + LFO swells, glided sine gull
  // calls), so no audio files and no licensing questions.
  // ---------------------------------------------------------------------------
  private amb: { kind: AmbientKind; src: AudioBufferSourceNode; surfF: BiquadFilterNode; surfG: GainNode; windF: BiquadFilterNode; windG: GainNode; lfos: AudioScheduledSourceNode[]; out: GainNode; bugG?: GainNode } | null = null;
  private ambBuf: AudioBuffer | null = null;
  private ambNext = 0; private ambGullAt = 0; private ambCrashAt = 0; private ambFrogAt = 0; private ambBirdAt = 0; private bugBuf: AudioBuffer | null = null;
  ambKind: AmbientKind | null = null; ambLevel = 0; ambWind = 0; ambSurf = 0; ambNear = 0.5; gulls = 0; crashes = 0;
  private gullCall(pan: number, vol: number, delay = 0) {
    // "kyow-kyow": 2-3 falling glides with a fast vibrato, slightly panned
    const c = this.ctx!, n = 2 + (Math.random() < 0.5 ? 1 : 0), f0 = 1500 + Math.random() * 500;
    const p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.amb ? this.amb.out : this.master!);
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + delay + i * (0.2 + Math.random() * 0.06), o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), g = c.createGain(), bp = c.createBiquadFilter();
      o.type = 'triangle'; o.frequency.setValueAtTime(f0 * 0.82, t); o.frequency.linearRampToValueAtTime(f0, t + 0.04); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 0.17);
      v.frequency.value = 28 + Math.random() * 8; vg.gain.value = 45; v.connect(vg); vg.connect(o.frequency);
      bp.type = 'bandpass'; bp.frequency.value = f0; bp.Q.value = 1.4;
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
      o.connect(bp); bp.connect(g); g.connect(p); o.start(t); v.start(t); o.stop(t + 0.22); v.stop(t + 0.22);
    }
    this.gulls++;
  }
  /** aaa audio: the coquí (Puerto Rico's tree frog): a short "ko" then a rising "kee", far off in the brush. */
  private coqui(pan: number, vol: number) {
    const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.amb!.out);
    const t0 = c.currentTime, f = 1050 + Math.random() * 120;
    ([[f, f * 0.97, 0, 0.09], [f * 1.82, f * 1.95, 0.13, 0.16]] as const).forEach(([a, b, dt, len]) => {
      const t = t0 + dt, o = c.createOscillator(), g = c.createGain(); o.type = 'sine';
      o.frequency.setValueAtTime(a, t); o.frequency.linearRampToValueAtTime(b, t + len);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.setValueAtTime(vol, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + len + 0.02);
    });
    this.mixStats.coqui++;
  }
  /** aaa audio: a quick tropical songbird trill (4-7 fast up-sweeps) for Isla de Cabras' trees. */
  private bird(pan: number, vol: number) {
    const c = this.ctx!, p = c.createStereoPanner(); p.pan.value = pan; p.connect(this.amb!.out);
    const n = 4 + ((Math.random() * 4) | 0), f0 = 2600 + Math.random() * 1400, gap = 0.055 + Math.random() * 0.03;
    for (let i = 0; i < n; i++) {
      const t = c.currentTime + i * gap, o = c.createOscillator(), g = c.createGain(), f = f0 * (1 + 0.04 * Math.sin(i * 1.7));
      o.type = 'sine'; o.frequency.setValueAtTime(f * 0.8, t); o.frequency.exponentialRampToValueAtTime(f * 1.25, t + gap * 0.7);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + gap * 0.8);
      o.connect(g); g.connect(p); o.start(t); o.stop(t + gap);
    }
    this.mixStats.birds++;
  }
  private waveCrash(vol: number) {
    // a single breaker hitting rock: rising hiss, low thud, foam tail
    const c = this.ctx!, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.ambBuf; f.type = 'lowpass'; f.frequency.setValueAtTime(300, t); f.frequency.linearRampToValueAtTime(1400, t + 0.5); f.frequency.exponentialRampToValueAtTime(260, t + 2.6);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    s.connect(f); f.connect(g); g.connect(this.amb!.out); s.start(t, Math.random() * 2); s.stop(t + 2.9);
    const o = c.createOscillator(), og = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(70, t + 0.4); o.frequency.exponentialRampToValueAtTime(32, t + 1.2);
    og.gain.setValueAtTime(0.0001, t + 0.4); og.gain.exponentialRampToValueAtTime(vol * 0.8, t + 0.46); og.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
    o.connect(og); og.connect(this.amb!.out); o.start(t + 0.4); o.stop(t + 1.4);
    this.crashes++;
  }
  private ambStop() {
    const a = this.amb; if (!a) return; this.amb = null; this.ambKind = null; this.ambLevel = 0; this.ambWind = 0; this.ambSurf = 0;
    const t = this.ctx!.currentTime; a.out.gain.setTargetAtTime(0.0001, t, 0.25);
    setTimeout(() => { try { a.src.stop(); a.lfos.forEach((l) => l.stop()); a.out.disconnect(); } catch { /* already stopped */ } }, 1500);
  }
  /** Ambience bed for first person. height = eye height above sea level in metres (more wind up high);
   *  near = 0..1 closeness to / facing open water (2026-11-19: surf louder at the shore, softer inland). */
  ambient(kind: AmbientKind | null, height = 0, near = 0.5, night = false) {
    const c = this.ctx;
    if (!c || c.state !== 'running') return;
    if (!kind || this.muted) { this.ambStop(); return; }
    const now = performance.now();
    if (this.amb && this.amb.kind === kind && now < this.ambNext) return;
    this.ambNext = now + 250;
    if (this.amb && this.amb.kind !== kind) this.ambStop();
    if (!this.ambBuf) {
      // 4 s of brown-ish noise (integrated white noise): a soft, rumbly sea that loops without a click
      const len = Math.floor(c.sampleRate * 4), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.5; }
      const fade = Math.floor(c.sampleRate * 0.05); for (let i = 0; i < fade; i++) { const k = i / fade; d[len - fade + i] = d[len - fade + i] * (1 - k) + d[i] * k; }
      this.ambBuf = b;
    }
    const morro = kind === 'morro';
    if (!this.amb) {
      const out = c.createGain(); out.gain.value = 0.0001; out.connect(this.mix?.amb ?? this.master!);
      const src = c.createBufferSource(); src.buffer = this.ambBuf; src.loop = true;
      // surf: lowpassed bed whose loudness swells with two slow, detuned LFOs (sets of waves)
      const surfF = c.createBiquadFilter(), surfG = c.createGain(); surfF.type = 'lowpass'; surfF.frequency.value = morro ? 420 : 760; surfF.Q.value = 0.6; surfG.gain.value = morro ? 0.5 : 0.42;
      const l1 = c.createOscillator(), l1g = c.createGain(), l2 = c.createOscillator(), l2g = c.createGain();
      l1.frequency.value = morro ? 0.09 : 0.16; l1g.gain.value = morro ? 0.28 : 0.22; l2.frequency.value = morro ? 0.053 : 0.11; l2g.gain.value = 0.14;
      l1.connect(l1g); l1g.connect(surfG.gain); l2.connect(l2g); l2g.connect(surfG.gain);
      // wind: bandpassed noise with a wandering centre frequency (gusts whistle up and down)
      const windF = c.createBiquadFilter(), windG = c.createGain(); windF.type = 'bandpass'; windF.frequency.value = morro ? 620 : 900; windF.Q.value = 0.9; windG.gain.value = 0.0001;
      const l3 = c.createOscillator(), l3g = c.createGain(); l3.frequency.value = 0.07; l3g.gain.value = morro ? 260 : 200; l3.connect(l3g); l3g.connect(windF.frequency);
      src.connect(surfF); surfF.connect(surfG); surfG.connect(out); src.connect(windF); windF.connect(windG); windG.connect(out);
      src.start(0, Math.random() * 3); [l1, l2, l3].forEach((l) => l.start());
      const lfos: AudioScheduledSourceNode[] = [l1, l2, l3]; let bugG: GainNode | undefined;
      if (!morro) {
        // aaa audio: insects in the island scrub: narrow-band hiss, amplitude-chopped ~23 Hz (cicada / cricket buzz), slowly swelling
        if (!this.bugBuf) { const len = c.sampleRate * 2, b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; this.bugBuf = b; }
        const bs = c.createBufferSource(), bf = c.createBiquadFilter(), am = c.createGain(), sw = c.createGain(), ao = c.createOscillator(), aog = c.createGain(), so = c.createOscillator(), sog = c.createGain();
        bs.buffer = this.bugBuf; bs.loop = true; bf.type = 'bandpass'; bf.frequency.value = 5200; bf.Q.value = 7;
        am.gain.value = 0.5; ao.type = 'square'; ao.frequency.value = 23; aog.gain.value = 0.5; ao.connect(aog); aog.connect(am.gain);
        sw.gain.value = 0.3; so.frequency.value = 0.045; sog.gain.value = 0.12; so.connect(sog); sog.connect(sw.gain);
        bs.connect(bf); bf.connect(am); am.connect(sw); sw.connect(out); bs.start(0, Math.random()); ao.start(); so.start();
        lfos.push(bs, ao, so); bugG = sw; this.mixStats.insects++;
        this.ambFrogAt = now + 2000 + Math.random() * 3000; this.ambBirdAt = now + 3000 + Math.random() * 4000;
      }
      this.amb = { kind, src, surfF, surfG, windF, windG, lfos, out, bugG };
      this.ambGullAt = now + 1500 + Math.random() * 3000; this.ambCrashAt = now + 2500 + Math.random() * 3000;
      this.ambKind = kind;
    }
    const a = this.amb, t = c.currentTime, h = Math.max(0, Math.min(1, height / 45));
    // up on the walls the wind takes over and the surf below gets a bit farther away
    this.ambWind = +((morro ? 0.16 : 0.09) + (morro ? 0.3 : 0.16) * h).toFixed(3);
    a.windG.gain.setTargetAtTime(this.ambWind, t, 0.8);
    this.ambLevel = 0.32;
    a.out.gain.setTargetAtTime(this.ambLevel, t, 0.6);
    a.surfF.frequency.setTargetAtTime((morro ? 420 : 760) * (1 - 0.25 * h) * (0.85 + 0.3 * near), t, 0.8);
    this.ambNear = +near.toFixed(2); this.ambSurf = +((morro ? 0.5 : 0.42) * (0.55 + 0.75 * near)).toFixed(3);
    a.surfG.gain.setTargetAtTime(this.ambSurf, t, 0.9);
    if (now >= this.ambGullAt && !night) { this.gullCall(Math.random() * 1.6 - 0.8, (morro ? 0.05 : 0.08) * (0.6 + Math.random() * 0.4)); this.ambGullAt = now + (morro ? 9000 : 4500) + Math.random() * (morro ? 12000 : 7000); }
    if (night && now >= this.ambFrogAt) { // t215: a Puerto Rican night belongs to the coquís (on the fort's lawns they are farther off)
      this.coqui(Math.random() * 1.6 - 0.8, (morro ? 0.022 : 0.045) * (1.1 - 0.6 * near) * (0.6 + Math.random() * 0.4)); this.ambFrogAt = now + 500 + Math.random() * (morro ? 2600 : 1300);
    }
    if (!morro) {
      // coquís + birds inland, fewer right at the shoreline (the surf covers them)
      if (now >= this.ambFrogAt) { this.coqui(Math.random() * 1.4 - 0.7, 0.035 * (1.1 - 0.6 * near)); this.ambFrogAt = now + 2500 + Math.random() * 5000; }
      if (now >= this.ambBirdAt && !night) { this.bird(Math.random() * 1.6 - 0.8, 0.03 * (1.1 - 0.5 * near) * (0.6 + Math.random() * 0.4)); this.ambBirdAt = now + 7000 + Math.random() * 9000; }
      if (a.bugG) a.bugG.gain.setTargetAtTime(0.3 * (1.15 - 0.7 * near), t, 1.2);
    }
    if (now >= this.ambCrashAt) { this.waveCrash((morro ? 0.4 : 0.2) * (1 - 0.4 * h) * (0.6 + 0.6 * near)); this.ambCrashAt = now + (morro ? 6000 : 4500) + Math.random() * 5000; }
  }
}
