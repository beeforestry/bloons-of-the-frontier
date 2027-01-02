// =============================================================================
// t303: the fight score. An original eight-bar piece for the same band as the menu tune (instruments.ts), same key and tempo, darker: bombo and
// toms in a gallop, a driving bass, low strings, and when it gets really bad a charango and two zampoñas that answer each other. It is made of
// layers, and every bar takes as many as the danger asks for, so it grows with the fight instead of switching on.
//
// Heat = the danger around you, slowed down: it rises in a few seconds and falls much slower, and the score starts well above where it stops, so a
// single bug doesn't start it and a short gap in a fight doesn't end it.
// =============================================================================
import { Band } from './band';
import { chord, type Inst, type Note } from './tune';

export const HEAT = { up: 2.2, down: 6.5, on: 0.5, off: 0.22, mid: 0.56, high: 0.74, /** seconds it plays at least, and rests at least (unless it gets very bad) */ stay: 9, rest: 8, sudden: 0.7 };
export class Heat {
  heat = 0; on = false; private since = -99;
  step(t: number, dt: number, raw: number) {
    this.heat += (raw - this.heat) * (1 - Math.exp(-dt / (raw > this.heat ? HEAT.up : HEAT.down)));
    const long = t - this.since;
    if (!this.on && this.heat > HEAT.on && (long > HEAT.rest || this.heat > HEAT.sudden)) { this.on = true; this.since = t; }
    else if (this.on && this.heat < HEAT.off && long > HEAT.stay) { this.on = false; this.since = t; }
  }
  /** 1 = tense, 2 = a fight, 3 = a desperate one */
  get level(): 1 | 2 | 3 { return this.heat >= HEAT.high ? 3 : this.heat >= HEAT.mid ? 2 : 1; }
}

export const FIGHT_CH = ['Em', 'Em', 'C', 'D', 'Em', 'G', 'Am', 'B7'];
const ROOT: Record<string, number> = { Em: 40, C: 36, D: 38, G: 43, Am: 33, B7: 35 };
/** the notes of a chord from lo up */
const tones = (pcs: number[], lo: number, n: number) => { const out: number[] = []; for (let m = lo; out.length < n; m++) if (pcs.includes(m % 12)) out.push(m); return out; };
/** the drums and the bass strike together here: this brings their peaks down to the tune's */
export const FIGHT_GAIN = 0.88;
/** Bar k of the fight at a level of danger. end = its last bar: one long chord. */
export function fightBar(k: number, level: 1 | 2 | 3, end = false): Note[] {
  const out: Note[] = [], put = (i: Inst, s: number, m: number, d: number, v: number) => { out.push({ i, s, m, d, v }); };
  const ch = end ? 'Em' : FIGHT_CH[k % 8], { pcs } = chord(ch), r = ROOT[ch], low = tones(pcs, 55, 3), turn = k % 4 === 3;
  if (end) { put('bombo', 0, 0, 1, 1); put('tomLo', 0, 0, 1, 0.8); put('bass', 0, r, 10, 0.9); for (const m of low) put('strings', 0, m, 15, 0.5); return out; }
  // tense: a heartbeat on the bombo, a bass that walks on the spot, strings that hold their breath
  put('bombo', 0, 0, 1, 1); put('bombo', 3, 0, 1, 0.45); put('bombo', 8, 0, 1, 0.85); put('bombo', 11, 0, 1, 0.4);
  if (k === 0) { put('kick', 0, 0, 1, 1); put('tomLo', 0, 0, 1, 1); }
  if (level < 3) for (const m of low.slice(0, 2)) put('strings', 0, m, 16, level === 1 ? 0.55 : 0.45);
  if (level === 1) { for (const s of [0, 3, 6, 8, 11, 14]) put('bass', s, r, 2, s % 8 ? 0.6 : 0.85); return out; }
  // a fight: feet on the ground, the bass gallops, toms between
  for (const s of [0, 4, 8, 12]) put('kick', s, 0, 1, s % 8 ? 0.7 : 0.95);
  for (const s of [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]) put('bass', s, s >= 14 ? (r + 12 > 51 ? r + 7 : r + 12) : r, 1, s % 4 ? 0.62 : 0.9);
  for (const s of [2, 6, 10]) put('tomLo', s, 0, 1, 0.5);
  if (turn) for (const [s, v] of [[12, 0.55], [13, 0.6], [14, 0.75], [15, 0.9]]) put(s < 14 ? 'tomHi' : 'tomLo', s, 0, 1, v); else put('tomHi', 14, 0, 1, 0.5);
  const hi = tones(pcs, 64, 5);
  [0, 2, 1, 3, 2, 1, 3, 2].forEach((n, i) => put('charango', i * 2, hi[n], 2, (i % 4 ? 0.42 : 0.6) * (level === 3 ? 1.15 : 0.8)));
  if (level < 3) return out;
  // a desperate one: the strings strike, the two zampoñas call and answer
  for (const s of [0, 3, 6, 10, 12]) for (const m of low) put('strings', s, m, 1.5, s ? 0.5 : 0.7);
  const call = k % 8 < 4 ? [[0, 2, 3], [3, 3, 3], [6, 4, 2], [8, 3, 3], [11, 2, 5]] : [[0, 4, 3], [3, 3, 3], [6, 2, 2], [8, 1, 3], [11, 2, 5]];
  call.forEach(([s, n, d], i) => put(i % 2 ? 'sikuR' : 'sikuL', s, hi[n], d, 0.62));
  return out;
}

/** Plays it on the music's own clock. Notes are handed over at most one bar ahead, so it follows the danger from bar to bar. */
export class FightScore {
  readonly heat = new Heat(); private out: GainNode; private band: Band | null = null; private next = 0; private bar = 0; private last = -1; private jobs: (() => void)[] | null = null; starts = 0; bars = 0;
  constructor(private c: AudioContext, dest: AudioNode, private clips: Map<string, AudioBuffer>) { this.out = c.createGain(); this.out.gain.value = FIGHT_GAIN; this.out.connect(dest); }
  get on() { return this.playing; } private playing = false;
  /** Eight times a second. raw = danger now, 0..1. */
  step(t: number, raw: number) {
    const dt = this.last < 0 ? 0 : Math.min(1, t - this.last); this.last = t; this.heat.step(t, dt, raw);
    if (raw > 0.05 && !this.band) { this.band = new Band(this.c, this.out, this.clips); const all: Note[][] = []; for (const l of [1, 2, 3] as const) for (let k = 0; k < 8; k++) all.push(fightBar(k, l)); this.jobs = this.band.jobsOf(all); }
    if (this.jobs?.length) this.jobs.shift()!(); // one clip at a time, long before the first fight needs them (most are the tune's own)
    const want = this.heat.on && !!this.jobs && !this.jobs.length;
    if (want && !this.playing) { this.playing = true; this.starts++; this.bar = 0; this.next = t + 0.12; this.out.gain.cancelScheduledValues(t); this.out.gain.setTargetAtTime(FIGHT_GAIN, t, 0.1); }
    if (!want && this.playing) { this.playing = false; const at = Math.max(t + 0.05, this.next); this.band!.playNotes(fightBar(this.bar, 1, true), this.bar, at); this.out.gain.setTargetAtTime(0, at + 1.2, 0.5); }
    if (!this.playing) return;
    if (this.next < t + 0.02) this.next = t + 0.1; // the page was stuck
    while (this.next < t + 0.6) { this.next = this.band!.playNotes(fightBar(this.bar, this.heat.level), this.bar, this.next); this.bar++; this.bars++; }
  }
  info() { return { on: this.playing, heat: +this.heat.heat.toFixed(2), level: this.playing ? this.heat.level : 0, starts: this.starts, bars: this.bars, ready: !!this.jobs && !this.jobs.length }; }
}
