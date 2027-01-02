// =============================================================================
// Mix bus for the procedural WebAudio SFX (Sfx.ts). No asset files.
//
//   own ─┬───────────────┐                     (your gun, footsteps)
//   world┼───────────────┤                     (positional shots, pops, blasts)
//   engine ──────────────┤
//   amb ─ duck ─ ambLp ──┤→ game → muffle ─┐   (ambience bed: ducked by blasts, dulled indoors)
//   own/world sends → room (convolver) ────┤   (indoor tail, wet ∝ walls × roof)
//                   → slap (delay) ────────┘   (outdoor valley echo, wet ∝ openness)
//   ui ─────────────────────────────────────┤→ master (volume) → limiter → trim → speakers
//
// muffle = low-health lowpass (only in first person), then dull = ears shut by a blast that hurt you (t301, hearing.ts). The limiter only catches overs: a brick-wall
// DynamicsCompressor (-2 dB, 20:1) followed by a trim that cancels the compressor's automatic makeup gain,
// so ordinary levels are unchanged and stacked explosions can't clip. Low-cost mode (low quality tier, or
// ?mix=0) disconnects the reverb and echo sends entirely.
// =============================================================================

import { Hearing } from './hearing';

export type BusName = 'own' | 'world' | 'amb' | 'engine' | 'ui';

const LIM_DB = -2, LIM_RATIO = 20;
/** Blink / WebKit compressors add makeup gain = (1 / curve(full scale))^0.6; undo it so the limiter is level-neutral. */
function limiterTrim(): number {
  const th = Math.pow(10, LIM_DB / 20), curve1 = th * Math.pow(1 / th, 1 / LIM_RATIO);
  return Math.pow(curve1, 0.6);
}

export class Mix {
  readonly master: GainNode; readonly limiter: DynamicsCompressorNode; readonly trim: GainNode;
  readonly game: GainNode; readonly muffle: BiquadFilterNode;
  readonly own: GainNode; readonly world: GainNode; readonly amb: GainNode; readonly engine: GainNode; readonly ui: GainNode;
  /** t301: shut ears after a blast that hurt you */ readonly dull: BiquadFilterNode; readonly hearing: Hearing;
  readonly ambDuck: GainNode; readonly ambLp: BiquadFilterNode;
  private room: ConvolverNode | null = null; private roomWet: GainNode; private roomIn: GainNode;
  private slap: DelayNode; private slapFb: GainNode; private slapLp: BiquadFilterNode; private slapWet: GainNode; private slapIn: GainNode;
  private sendOwn: GainNode; private sendWorld: GainNode;
  private spaceOn = false;
  /** debug / tests: what the mix is doing now */
  stats = { inside: 0, ducks: 0, duckDepth: 0, duckAt: 0, wet: 0, slap: 0, walls: 0, roof: 0, muffleHz: 20000, hp: 1, irSec: 0, lowCost: false };

  constructor(private ctx: AudioContext, volume: number, private enabled = true) {
    const c = ctx, G = (v = 1) => { const g = c.createGain(); g.gain.value = v; return g; };
    this.master = G(volume);
    this.limiter = c.createDynamicsCompressor();
    this.limiter.threshold.value = LIM_DB; this.limiter.knee.value = 0; this.limiter.ratio.value = LIM_RATIO;
    this.limiter.attack.value = 0.002; this.limiter.release.value = 0.12;
    this.trim = G(limiterTrim());
    this.master.connect(this.limiter); this.limiter.connect(this.trim); this.trim.connect(c.destination);
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 20000; this.muffle.Q.value = 0.5;
    this.game = G(1); this.game.connect(this.muffle); this.dull = c.createBiquadFilter(); this.dull.type = 'lowpass'; this.dull.frequency.value = 20000; this.dull.Q.value = 0.5; this.muffle.connect(this.dull); this.dull.connect(this.master); this.hearing = new Hearing(c, this.dull, this.master);
    this.own = G(1); this.world = G(1); this.engine = G(1); this.ui = G(1); this.amb = G(1);
    this.own.connect(this.game); this.world.connect(this.game); this.engine.connect(this.game); this.ui.connect(this.master);
    this.ambDuck = G(1); this.ambLp = c.createBiquadFilter(); this.ambLp.type = 'lowpass'; this.ambLp.frequency.value = 20000; this.ambLp.Q.value = 0.4;
    this.amb.connect(this.ambDuck); this.ambDuck.connect(this.ambLp); this.ambLp.connect(this.game);
    // space sends (connected only while a listener is active and not low-cost)
    this.sendOwn = G(0.55); this.sendWorld = G(0.8);
    this.roomIn = G(1); this.roomWet = G(0);
    this.slapIn = G(1); this.slap = c.createDelay(1); this.slap.delayTime.value = 0.21;
    this.slapFb = G(0.22); this.slapLp = c.createBiquadFilter(); this.slapLp.type = 'lowpass'; this.slapLp.frequency.value = 1800; this.slapWet = G(0);
    this.slapIn.connect(this.slap); this.slap.connect(this.slapLp); this.slapLp.connect(this.slapFb); this.slapFb.connect(this.slap); this.slapLp.connect(this.slapWet);
    this.roomWet.connect(this.muffle); this.slapWet.connect(this.muffle);
  }

  bus(n: BusName): GainNode { return this[n]; }
  setVolume(v: number) {
    const g = this.master.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(v, t, 0.01);
    if (v <= 0) g.setValueAtTime(0, t + 0.1);
  }

  /** Generated room impulse: stereo decorrelated noise, exponential decay, darker as it decays (air + stone absorption). */
  private makeIr(sec: number) {
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * sec), b = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, k = 0.15 + 0.8 * t; // one-pole smoothing grows with time: highs die first
        lp += (Math.random() * 2 - 1 - lp) * (1 - k);
        const early = i < sr * 0.06 && Math.random() < 0.004 ? (Math.random() * 2 - 1) * 2.5 : 0; // a few discrete early reflections
        d[i] = (lp * 1.6 + early) * Math.exp(-6.2 * t);
      }
      const fi = Math.floor(sr * 0.002); for (let i = 0; i < fi; i++) d[i] *= i / fi;
    }
    // normalize to ~unit energy so wet gains mean the same at any length
    let e = 0; for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) e += d[i] * d[i]; }
    const s = 1 / Math.sqrt(Math.max(1e-9, e / 2)); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < len; i++) d[i] *= s; }
    return b;
  }

  /** First person on/off + cost tier. lowCost (low quality tier) = no reverb/echo at all. */
  setSpaceActive(on: boolean, lowCost: boolean, touch: boolean) {
    const want = on && !lowCost && this.enabled;
    this.stats.lowCost = lowCost || !this.enabled;
    if (want === this.spaceOn) return;
    this.spaceOn = want;
    if (want) {
      if (!this.room) {
        try {
          this.room = this.ctx.createConvolver(); this.room.normalize = false;
          const sec = touch ? 0.9 : 1.5; this.room.buffer = this.makeIr(sec); this.stats.irSec = sec;
          this.roomIn.connect(this.room); this.room.connect(this.roomWet);
        } catch { this.room = null; }
      }
      this.own.connect(this.sendOwn); this.world.connect(this.sendWorld);
      this.sendOwn.connect(this.roomIn); this.sendWorld.connect(this.roomIn); this.sendOwn.connect(this.slapIn); this.sendWorld.connect(this.slapIn);
    } else {
      try { this.own.disconnect(this.sendOwn); this.world.disconnect(this.sendWorld); this.sendOwn.disconnect(); this.sendWorld.disconnect(); } catch { /* not connected */ }
      const t = this.ctx.currentTime; this.roomWet.gain.setTargetAtTime(0, t, 0.05); this.slapWet.gain.setTargetAtTime(0, t, 0.05);
      this.stats.wet = 0; this.stats.slap = 0;
    }
  }
  get spaceActive() { return this.spaceOn; }

  /** walls = 0..1 how boxed in you are sideways, roof = 0..1 overhead cover. Indoors: big room tail, dull + quieter
   *  ambience. Outdoors: no room, a faint far echo instead. */
  setSpace(walls: number, roof: number) {
    // "inside" = under a roof between walls, or deep in a narrow passage (the fort's tunnels and ramps are open to the
    // sky in 3D, but a 3-4 m wide stone cut still rings like a room)
    const ss = Math.max(0, Math.min(1, (walls - 0.5) / 0.4)), t = this.ctx.currentTime, inside = Math.max(walls * roof, ss * ss * (3 - 2 * ss));
    this.stats.walls = +walls.toFixed(2); this.stats.roof = +roof.toFixed(2); this.stats.inside = +inside.toFixed(2);
    // ambience muffling applies even on low cost (it's one filter that already exists)
    this.ambLp.frequency.setTargetAtTime(20000 * Math.pow(900 / 20000, inside), t, 0.3);
    this.amb.gain.setTargetAtTime(1 - 0.45 * inside, t, 0.3);
    if (!this.spaceOn) return;
    const wet = 0.04 + 0.12 * walls + 0.36 * inside, slap = 0.1 * (1 - inside) * (1 - 0.5 * walls);
    this.stats.wet = +wet.toFixed(3); this.stats.slap = +slap.toFixed(3);
    this.roomWet.gain.setTargetAtTime(this.room ? wet : 0, t, 0.25);
    this.slapWet.gain.setTargetAtTime(slap, t, 0.25);
    this.slap.delayTime.setTargetAtTime(0.16 + 0.12 * (1 - walls), t, 0.5); // open ground: the echo comes back from farther away
  }

  /** Brief dip of the ambience (and a little of everything else for really big hits) so blasts punch through. */
  duck(depth: number, release = 0.6, all = 0) {
    depth = Math.max(0, Math.min(0.8, depth)); if (depth < 0.05) return;
    const t = this.ctx.currentTime, p = this.ambDuck.gain;
    p.cancelScheduledValues(t); p.setTargetAtTime(1 - depth, t, 0.012); p.setTargetAtTime(1, t + 0.09, release / 3);
    if (all > 0.05) { const w = this.world.gain; w.cancelScheduledValues(t); w.setTargetAtTime(1 - Math.min(0.4, all), t, 0.01); w.setTargetAtTime(1, t + 0.06, release / 4); }
    this.stats.ducks++; this.stats.duckDepth = +depth.toFixed(2); this.stats.duckAt = performance.now();
  }

  /** Low health in first person: the world dulls below 35% hp (UI stays clear). hp = null → off. */
  setHealth(hp: number | null) {
    const f = hp == null ? 1 : Math.max(0, Math.min(1, hp)), k = Math.min(1, f / 0.35);
    const hz = f >= 0.35 ? 20000 : Math.round(650 * Math.pow(20000 / 650, k * k));
    this.stats.hp = +f.toFixed(2); this.stats.muffleHz = hz;
    this.muffle.frequency.setTargetAtTime(hz, this.ctx.currentTime, 0.25);
  }

  private meters: { pre: AnalyserNode; post: AnalyserNode; buf: Float32Array<ArrayBuffer> } | null = null;
  /** How loud the game's own sounds are now (rms of the last ~43 ms, as if the volume were full): the music steps back by it. */
  loud() {
    const v = this.master.gain.value; if (v < 0.01) return 0; if (!this.ear) { this.ear = this.ctx.createAnalyser(); this.ear.fftSize = 2048; this.master.connect(this.ear); }
    this.ear.getFloatTimeDomainData(this.earBuf); let e = 0; for (const x of this.earBuf) e += x * x; return Math.sqrt(e / this.earBuf.length) / v;
  }
  private ear: AnalyserNode | null = null; private earBuf = new Float32Array(2048);
  /** tests: peak |sample| before the limiter and after the trim over the last ~43 ms (analysers made on first call). */
  peaks() {
    if (!this.meters) { const pre = this.ctx.createAnalyser(), post = this.ctx.createAnalyser(); pre.fftSize = post.fftSize = 2048; this.master.connect(pre); this.trim.connect(post); this.meters = { pre, post, buf: new Float32Array(2048) }; }
    const { pre, post, buf } = this.meters, pk = (a: AnalyserNode) => { a.getFloatTimeDomainData(buf); let m = 0; for (let i = 0; i < buf.length; i++) m = Math.max(m, Math.abs(buf[i])); return m; };
    return { pre: +pk(pre).toFixed(3), post: +pk(post).toFixed(3) };
  }
  info() {
    return { ...this.stats, space: this.spaceOn, limiterReduction: +this.limiter.reduction.toFixed(2), trim: +this.trim.gain.value.toFixed(3),
      ambDuck: +this.ambDuck.gain.value.toFixed(3), worldGain: +this.world.gain.value.toFixed(3), roomWet: +this.roomWet.gain.value.toFixed(3),
      slapWet: +this.slapWet.gain.value.toFixed(3), muffle: Math.round(this.muffle.frequency.value), ambLp: Math.round(this.ambLp.frequency.value), master: +this.master.gain.value.toFixed(3), dull: Math.round(this.dull.frequency.value), hearing: { ...this.hearing.stats } };
  }
}
