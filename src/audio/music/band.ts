// The band: turns bars of the tune (tune.ts) into notes on an audio clock. Works on a live AudioContext and on an offline one (tests and
// the preview play exactly what the game plays). Each instrument has a level, a place left to right and a share of the room.
import { isDrum, RATE, render, zoneOf } from './instruments';
import { barAt, BAR, STEP, type Inst, type Note, type Pitched } from './tune';
/** level, pan (-1 left .. 1 right), room */
export const LEVEL: Record<Inst, [number, number, number]> = {
  marimba: [0.66, 0.12, 0.3], accordion: [0.48, -0.08, 0.28], clarinet: [0.31, 0.05, 0.36], ocarina: [0.38, -0.06, 0.5], horn: [0.3, 0.2, 0.5], strings: [0.235, 0, 0.45], harp: [0.33, -0.3, 0.4], bells: [0.28, 0.3, 0.5], timpani: [0.24, 0.08, 0.35], uke: [0.3, -0.38, 0.2], bass: [0.54, 0, 0.03],
  guiroL: [0.27, 0.34, 0.12], guiroS: [0.21, 0.34, 0.12], maraca: [0.17, -0.45, 0.1], heel: [0.18, 0.22, 0.12], toe: [0.14, 0.22, 0.12], slap: [0.28, 0.22, 0.2], open: [0.42, 0.22, 0.2], tumba: [0.44, 0.3, 0.2], llama: [0.32, -0.24, 0.18],
  kick: [0.42, 0, 0.05], bell: [0.19, -0.3, 0.12], timHi: [0.27, 0.28, 0.25], timLo: [0.29, 0.36, 0.25], snare: [0.18, 0.06, 0.25], crash: [0.14, -0.2, 0.2],
};
const HELD = new Set<Inst>(['accordion', 'clarinet', 'ocarina', 'horn', 'strings']), RING = new Set<Inst>(['marimba', 'harp', 'bells', 'timpani']);
export class Band {
  private clips = new Map<string, AudioBuffer>(); private desk = new Map<Inst, GainNode>(); private room: ConvolverNode;
  constructor(private c: BaseAudioContext, private out: AudioNode) {
    this.room = c.createConvolver(); this.room.normalize = false; this.room.buffer = this.hall(0.75); this.room.connect(out);
  }
  /** A small wooden room: noise that dies away and darkens, a little different in each ear. */
  private hall(sec: number) {
    const sr = this.c.sampleRate, n = Math.round(sr * sec), b = this.c.createBuffer(2, n, sr); let s = 99;
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0, e = 0; for (let i = 0; i < n; i++) { const t = i / n; s = (s * 1103515245 + 12345) & 0x7fffffff; lp += ((s / 0x3fffffff - 1) - lp) * (0.55 - 0.4 * t); d[i] = i < sr * 0.012 ? 0 : lp * Math.exp(-6 * t); e += d[i] * d[i]; } const k = 0.8 / Math.sqrt(e); for (let i = 0; i < n; i++) d[i] *= k; }
    return b;
  }
  private bus(i: Inst): GainNode {
    let g = this.desk.get(i); if (g) return g; const [lv, pan, wet] = LEVEL[i], p = this.c.createStereoPanner(), w = this.c.createGain(); g = this.c.createGain();
    g.gain.value = lv; p.pan.value = pan; w.gain.value = wet; g.connect(p); p.connect(this.out); g.connect(w); w.connect(this.room); this.desk.set(i, g); return g;
  }
  private clip(i: Inst, z: number) { const k = i + z; let b = this.clips.get(k); if (!b) { const d = render(i, z); b = this.c.createBuffer(1, d.length, RATE); b.getChannelData(0).set(d); this.clips.set(k, b); } return b; }
  private zone(n: Note) { return isDrum(n.i) ? 0 : zoneOf(n.i as Pitched, n.m); }
  /** Jobs that make every clip these bars need, one small job each, in the order they are first heard. */
  jobs(from: number, count: number): (() => void)[] { const seen = new Set<string>(), out: (() => void)[] = []; for (let k = from; k < from + count; k++) for (const n of barAt(k).notes) { const z = this.zone(n), key = n.i + z; if (seen.has(key) || this.clips.has(key)) continue; seen.add(key); out.push(() => void this.clip(n.i, z)); } return out; }
  /** Every note of bar k, the bar starting at t0 on the context's clock. */
  play(k: number, t0: number): number {
    const c = this.c, notes = barAt(k).notes; let seed = (k * 7919 + 17) >>> 0; const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (const n of notes) {
      const z = this.zone(n), s = c.createBufferSource(), g = c.createGain(), drum = isDrum(n.i), swing = Math.floor(n.s) % 2 === 1 && n.s % 1 < 0.2 ? 0.1 : 0; // the short notes lean back a little
      const t = Math.max(c.currentTime, t0 + (n.s + swing) * STEP + (rnd() - 0.5) * (drum ? 0.005 : 0.008)), v = n.v * (0.92 + 0.16 * rnd());
      s.buffer = this.clip(n.i, z); s.playbackRate.value = drum ? 0.985 + 0.03 * rnd() : Math.pow(2, (n.m - z) / 12); g.gain.value = v; s.connect(g); g.connect(this.bus(n.i)); s.start(t);
      if (!drum && !RING.has(n.i)) { const end = t + n.d * STEP * (HELD.has(n.i) ? 0.94 : 1), rel = n.i === 'strings' ? 0.11 : n.i === 'ocarina' || n.i === 'horn' ? 0.045 : 0.028; g.gain.setValueAtTime(v, end); g.gain.setTargetAtTime(0, end, rel); s.stop(end + rel * 7); }
      s.onended = () => { try { s.disconnect(); g.disconnect(); } catch { /* gone */ } };
    }
    return t0 + BAR;
  }
  get memory() { let n = 0; for (const b of this.clips.values()) n += b.length * 4; return n; }
  get size() { return this.clips.size; }
}
