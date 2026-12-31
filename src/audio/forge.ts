// =============================================================================
// Sound forge: turns a recipe into a short mono clip, in the browser, the first time it is needed. No sound files, so nothing to
// download and nobody's licence to keep. A clip then plays through one buffer source, which is far cheaper in a big battle than a
// chain of oscillators per shot. Pure maths: no WebAudio in here, so tests can render every sound in node.
//
// A recipe (bank.ts) stacks layers on a clip: filtered noise (hiss), swept tones (tone), struck bodies (ring: metal, wood, glass),
// throats (growl: a rough buzz through formants) and grains (many tiny hits: legs, rubble, crackle). `finish` evens the loudness
// out, so a voice's level in the mix is set in one place (LEVEL in bank.ts) and not by how its layers happen to add up.
// =============================================================================
export const FORGE_RATE = 32000;
type Pass = 'lp' | 'bp' | 'hp';
export interface Hiss { /** filter */ p?: Pass; /** Hz at the start and the end */ f: number; to?: number; q?: number; /** seconds of rise */ up?: number; /** 1 = dies away evenly in dB; <1 holds longer */ hold?: number; /** wobble: times a second, depth 0..1 */ am?: [number, number] }
export interface Tone { f: number; to?: number; w?: 'sin' | 'tri' | 'saw' | 'sq'; up?: number; hold?: number; /** Hz of wobble, depth as a share of the pitch */ vib?: [number, number]; am?: [number, number]; /** ratio, index */ fm?: [number, number]; /** how fast the pitch falls: >1 = quicker at first */ bend?: number }
export interface Growl { f: number; to?: number; /** resonances of the throat: Hz, width, level */ mouth: [number, number, number][]; /** how much the mouth opens over the call (1 = stays) */ open?: number; rough?: number; breath?: number; up?: number; hold?: number; /** flutter Hz, depth */ am?: [number, number] }

export class Clip {
  readonly d: Float32Array; readonly sr = FORGE_RATE;
  constructor(sec: number, private seed: number) { this.d = new Float32Array(Math.ceil(sec * FORGE_RATE)); this.seed = (seed * 2654435761) >>> 0 || 1; }
  /** 0..1, the same every time for the same seed */
  rnd() { let s = this.seed; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.seed = s >>> 0; return this.seed / 4294967296; }
  /** a..b */
  r(a: number, b: number) { return a + (b - a) * this.rnd(); }
  private span(at: number, dur: number): [number, number] { const i = Math.max(0, Math.round(at * this.sr)); return [i, Math.min(this.d.length, i + Math.round(dur * this.sr))]; }
  /** Rise, then fall to -60 dB at the end. */
  private env(t: number, dur: number, up: number, hold: number) { if (t < up) return t / up; const k = (t - up) / Math.max(1e-4, dur - up); return Math.exp(-6.9 * Math.pow(k, 1 / Math.max(0.05, hold))) * Math.min(1, (1 - k) * 12); }

  /** Noise through a sweeping filter. */
  hiss(at: number, dur: number, vol: number, o: Hiss): this {
    const [a, b] = this.span(at, dur), sr = this.sr, p = o.p ?? 'lp', k = 1 / (o.q ?? 0.8), up = o.up ?? 0.001, hold = o.hold ?? 1, ratio = Math.log((o.to ?? o.f) / o.f); let lo = 0, bd = 0, g = 0, a1 = 0, a2 = 0, a3 = 0;
    for (let i = a; i < b; i++) {
      const t = (i - a) / sr;
      if (!((i - a) & 31)) { g = Math.tan(Math.PI * Math.min(0.46, (o.f * Math.exp(ratio * (t / dur))) / sr)); a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; }
      const x = this.rnd() * 2 - 1, v3 = x - lo, v1 = a1 * bd + a2 * v3, v2 = lo + a2 * bd + a3 * v3; bd = 2 * v1 - bd; lo = 2 * v2 - lo;
      let y = p === 'lp' ? v2 : p === 'bp' ? v1 * k : x - k * v1 - v2; if (o.am) y *= 1 - o.am[1] * (0.5 + 0.5 * Math.sin(6.2832 * o.am[0] * t));
      this.d[i] += y * vol * this.env(t, dur, up, hold);
    }
    return this;
  }
  /** A swept tone. */
  tone(at: number, dur: number, vol: number, o: Tone): this {
    const [a, b] = this.span(at, dur), sr = this.sr, ratio = Math.log((o.to ?? o.f) / o.f), up = o.up ?? 0.003, hold = o.hold ?? 1, w = o.w ?? 'sin'; let ph = this.rnd(), mp = 0;
    for (let i = a; i < b; i++) {
      const t = (i - a) / sr, k = 1 - Math.pow(1 - t / dur, o.bend ?? 1); let f = o.f * Math.exp(ratio * k); if (o.vib) f *= 1 + o.vib[1] * Math.sin(6.2832 * o.vib[0] * t);
      ph += f / sr; let q = ph; if (o.fm) { mp += (f * o.fm[0]) / sr; q += (o.fm[1] * (1 - 0.8 * (t / dur)) * Math.sin(6.2832 * mp)) / 6.2832; } q -= Math.floor(q);
      let y = w === 'sin' ? Math.sin(6.2832 * q) : w === 'tri' ? 1 - 4 * Math.abs(q - 0.5) : (w === 'saw' ? 2 * q - 1 : q < 0.5 ? 1 : -1) + (w === 'saw' ? -1 : 1) * this.blep(q, f / sr) - (w === 'sq' ? this.blep((q + 0.5) % 1, f / sr) : 0);
      if (o.am) y *= 1 - o.am[1] * (0.5 + 0.5 * Math.sin(6.2832 * o.am[0] * t));
      this.d[i] += y * vol * this.env(t, dur, up, hold);
    }
    return this;
  }
  /** Rounds the corner of a saw / square, so high notes don't whistle back down (aliasing). */
  private blep(q: number, dt: number) { if (q < dt) { const x = q / dt; return x + x - x * x - 1; } if (q > 1 - dt) { const x = (q - 1) / dt; return x * x + x + x + 1; } return 0; }
  /** Something struck: each mode is [times the base pitch, level, seconds it rings]. */
  ring(at: number, vol: number, base: number, modes: readonly (readonly [number, number, number])[], hard = 0.6): this {
    for (const [r, l, s] of modes) {
      const f = base * r * this.r(0.99, 1.01); if (f > this.sr * 0.46) continue; const [a, b] = this.span(at, s * 1.05), w = (6.2832 * f) / this.sr, c = 2 * Math.cos(w), dec = Math.exp(-6.9 / (s * this.sr)); let y1 = 0, y2 = -Math.sin(w), e = vol * l;
      for (let i = a; i < b; i++) { const y = c * y1 - y2; y2 = y1; y1 = y; this.d[i] += y * e * Math.min(1, (i - a) / 24); e *= dec; }
    }
    return hard > 0 ? this.hiss(at, 0.012, vol * hard, { p: 'hp', f: Math.min(5000, base * 2.5) }) : this;
  }
  /** A throat: a rough buzz (and breath) through formants that open as it calls. */
  growl(at: number, dur: number, vol: number, o: Growl): this {
    const [a, b] = this.span(at, dur), sr = this.sr, ratio = Math.log((o.to ?? o.f) / o.f), rough = o.rough ?? 0.25, breath = o.breath ?? 0.25, up = o.up ?? dur * 0.12, hold = o.hold ?? 0.5, open = Math.log(o.open ?? 1), st = o.mouth.map(() => [0, 0]), co = o.mouth.map(() => [0, 0, 0]); let ph = 0, jit = 0, sub = 1;
    for (let i = a; i < b; i++) {
      const t = (i - a) / sr, k = t / dur;
      if (!((i - a) & 31)) { jit += (this.rnd() * 2 - 1 - jit) * 0.35; o.mouth.forEach(([f, q], m) => { const g = Math.tan(Math.PI * Math.min(0.45, (f * Math.exp(open * Math.sin(3.1416 * Math.min(1, k * 1.15)))) / sr)), a1 = 1 / (1 + g * (g + 1 / q)); co[m] = [a1, g * a1, g * g * a1]; }); }
      const f = o.f * Math.exp(ratio * k) * (1 + rough * jit); ph += f / sr; if (ph >= 1) { ph -= 1; sub = this.rnd() < rough * 0.6 ? 0.35 : 1; } // a throat skips beats
      const x = (Math.pow(1 - ph, 3) * 2 - 0.5) * sub * (1 - breath) + (this.rnd() * 2 - 1) * breath * (0.4 + 0.6 * (1 - ph)); let y = 0;
      for (let m = 0; m < st.length; m++) { const s = st[m], c = co[m], v3 = x - s[1], v1 = c[0] * s[0] + c[1] * v3, v2 = s[1] + c[1] * s[0] + c[2] * v3; s[0] = 2 * v1 - s[0]; s[1] = 2 * v2 - s[1]; y += v1 * o.mouth[m][2]; }
      if (o.am) y *= 1 - o.am[1] * (0.5 + 0.5 * Math.sin(6.2832 * o.am[0] * t));
      this.d[i] += y * vol * this.env(t, dur, up, hold);
    }
    return this;
  }
  /** n little hits spread over `dur`, thinning out towards the end (thin > 1) or evenly (1). */
  grains(at: number, dur: number, n: number, each: (t: number, k: number) => void, thin = 1): this { for (let i = 0; i < n; i++) { const k = Math.pow((i + this.rnd()) / n, thin); each(at + k * dur, k); } return this; }
  /** Overdrive: thicker and louder. */
  drive(k: number): this { const n = Math.tanh(k); for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k) / n; return this; }
  /** The end runs into the beginning, for a sound that repeats without a click. Returns the shorter clip. */
  loop(over: number): Clip { const n = Math.round(over * this.sr), len = this.d.length - n, c = new Clip(len / this.sr, 1); for (let i = 0; i < len; i++) c.d[i] = this.d[i]; for (let i = 0; i < n; i++) { const k = i / n; c.d[i] = this.d[i] * Math.sqrt(k) + this.d[len + i] * Math.sqrt(1 - k); } return c; }
  /** Same loudness for every clip (what the ear hears in its loudest 60 ms), peaks rounded off below full scale. */
  finish(loop = false): Float32Array {
    if (!loop) { const a = Math.exp((-6.2832 * 28) / this.sr); let x1 = 0, y = 0; for (let i = 0; i < this.d.length; i++) { y = a * (y + this.d[i] - x1); x1 = this.d[i]; this.d[i] = y; } } // nothing below what a speaker can do
    const k = LOUD / Math.max(1e-5, loudness(this.d)), n = this.d.length, f = loop ? 0 : Math.min(n >> 2, 160);
    for (let i = 0; i < n; i++) { const x = this.d[i] * k, a = Math.abs(x), y = a < 0.6 ? a : 0.6 + 0.36 * Math.tanh((a - 0.6) / 0.36); this.d[i] = (x < 0 ? -y : y) * (i > n - f ? (n - i) / f : 1); }
    return this.d;
  }
}
const LOUD = 0.2;
/** Loudest 60 ms of a clip, with lows and the very top counted less, as the ear does (and small speakers do). */
export function loudness(d: Float32Array, sr = FORGE_RATE): number {
  const w = Math.round(sr * 0.06), hop = w >> 1, a = Math.exp((-6.2832 * 180) / sr), b = 1 - Math.exp((-6.2832 * 9000) / sr); let x1 = 0, h = 0, l = 0, sum = 0, best = 0, n = 0, prev = 0;
  for (let i = 0; i < d.length; i++) { h = a * (h + d[i] - x1); x1 = d[i]; l += (h * 1.0 + d[i] * 0.12 - l) * b; sum += l * l; if (++n === hop) { best = Math.max(best, sum + prev); prev = sum; sum = 0; n = 0; } }
  return Math.sqrt(Math.max(best, sum + prev) / w);
}
