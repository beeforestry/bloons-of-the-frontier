// =============================================================================
// t303: what happens to your ears in first person. A blast that hurts you shuts them for a moment: everything goes dull and comes back over a
// second or two, with a faint ring after the worst ones. When you are close to dying you hear your own heart, faster the closer you are.
//
// Only your own body counts: a blast that leaves you unhurt does nothing, whoever set it off, except the few that are felt from far away (a nuke,
// an orbital strike). Everything runs through the sound effects volume. Logic and sound are apart, so tests can run the logic in node.
// =============================================================================
/** Blasts and blows that count, and from how far (m). Felt = also when they don't hurt you. */
export const BLASTS: Record<string, { r: number; felt?: boolean }> = { explosion: { r: 12 }, grenade: { r: 12 }, smash: { r: 10 }, cannon: { r: 8 }, h_smash: { r: 12 }, h_split: { r: 10 }, h_erupt: { r: 12 }, giantstep: { r: 14 }, mac: { r: 40, felt: true }, nuke: { r: 110, felt: true }, collapse: { r: 12, felt: true } };
export const HEARING = { /** a blast and the wound it makes may reach a co-op guest this far apart, s */ pair: 0.5, minLoss: 0.03, rest: 4, ringGap: 8, ringAt: 0.6, heartAt: 0.3, tire: 10 };
/** The ears' logic: says how hard they are hit (0..1) and when the heart beats. Times in seconds. */
export class Ears {
  private hp = -1; private who: unknown = null; private blastT = -9; private blastK = 0; private lossT = -9; private loss = 0; private hitT = -99; private beatT = 0; private lowT = -1; ringT = -99;
  /** A blast d metres away. Returns how hard it hits (0 = not at all). */
  blast(n: string, d: number, t: number): number {
    const b = BLASTS[n]; if (!b || d >= b.r) return 0; const k = 1 - d / b.r;
    if (b.felt) return this.strike(0.75 * k, t);
    if (t - this.lossT < HEARING.pair) { this.lossT = -9; return this.strike(0.35 + 0.4 * k + this.loss, t); }
    if (k > this.blastK || t - this.blastT > HEARING.pair) this.blastK = k; this.blastT = t; return 0;
  }
  /** Your health, 0..1, every frame; who = the body it belongs to. */
  health(hp: number, who: unknown, t: number): number {
    if (who !== this.who || this.hp < 0) { this.who = who; this.hp = hp; this.lossT = this.blastT = -9; return 0; }
    const lost = this.hp - hp; this.hp = hp; if (lost < HEARING.minLoss) return 0;
    if (t - this.blastT < HEARING.pair) { this.blastT = -9; return this.strike(0.35 + 0.4 * this.blastK + lost, t); }
    this.lossT = t; this.loss = lost; return 0;
  }
  private strike(k: number, t: number) { if (t - this.hitT < HEARING.rest) k *= 0.5; if (k < 0.2) return 0; this.hitT = t; return Math.min(1, k); } // one after the other: your ears are already half shut
  ring(k: number, t: number) { if (k < HEARING.ringAt || t - this.ringT < HEARING.ringGap) return false; this.ringT = t; return true; }
  /** Loudness of a heartbeat due now (0 = none). It gets used to: after a while at low health it is only just there. */
  beat(t: number): number {
    if (!(this.hp > 0 && this.hp < HEARING.heartAt)) { this.lowT = -1; return 0; }
    if (this.lowT < 0) { this.lowT = t; this.beatT = t; } if (t < this.beatT) return 0;
    const k = this.hp / HEARING.heartAt; this.beatT = t + 0.62 + 0.42 * k; return (1 - 0.55 * k) * Math.max(0.35, 1 - 0.65 * Math.max(0, t - this.lowT - 3) / HEARING.tire);
  }
  forget() { this.hp = -1; this.who = null; this.lowT = -1; }
}
/** The sound of it: `dull` sits at the end of the world's sounds (mix.ts), `out` is heard over it. */
export class Hearing {
  readonly ears = new Ears(); stats = { hits: 0, rings: 0, beats: 0, last: 0 };
  constructor(private c: AudioContext, private dull: BiquadFilterNode, private out: AudioNode) {}
  blast(n: string, d: number) { this.hit(this.ears.blast(n, d, this.c.currentTime)); }
  step(hp: number, who: unknown) { const t = this.c.currentTime; this.hit(this.ears.health(hp, who, t)); const b = this.ears.beat(t); if (b > 0) { this.stats.beats++; this.thump(t + 0.01, 0.2 * b, 1); this.thump(t + 0.2, 0.13 * b, 1.18); } }
  /** left first person */
  off() { this.ears.forget(); const f = this.dull.frequency, t = this.c.currentTime; f.cancelScheduledValues(t); f.setTargetAtTime(20000, t, 0.05); }
  private hit(k: number) {
    if (k <= 0) return; const t = this.c.currentTime, f = this.dull.frequency, lo = 2600 * Math.pow(550 / 2600, k), open = 0.35 + 0.5 * k; this.stats.hits++; this.stats.last = +k.toFixed(2);
    f.cancelScheduledValues(t); f.setTargetAtTime(lo, t + 0.1, 0.03); /* the crack itself is still heard whole */ f.setTargetAtTime(6000, t + open, 0.35 + 0.3 * k); f.setTargetAtTime(20000, t + open + 0.9 + 0.7 * k, 0.3);
    if (!this.ears.ring(k, t)) return; this.stats.rings++; const o = this.c.createOscillator(), g = this.c.createGain(); o.type = 'sine'; o.frequency.value = 2850; // far softer than a hit tick: just there
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.014 * k, t + 0.12); g.gain.setTargetAtTime(0, t + 0.35, 0.4); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 2.4); o.onended = () => g.disconnect();
  }
  private thump(t: number, v: number, p: number) {
    for (const [type, f, k] of [['sine', 66, 1], ['triangle', 118, 0.3]] as const) { // the second one is for small speakers
      const o = this.c.createOscillator(), g = this.c.createGain(); o.type = type; o.frequency.setValueAtTime(f * p, t); o.frequency.exponentialRampToValueAtTime(f * p * 0.62, t + 0.13);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v * k, t + 0.014); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.18); o.onended = () => g.disconnect();
    }
  }
}
