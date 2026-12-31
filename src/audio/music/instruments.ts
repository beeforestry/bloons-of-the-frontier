// =============================================================================
// The band's instruments, made in code the first time the music plays (no sound files, nothing to download). Pure maths, no WebAudio, so
// tests can render them in node. Pitched instruments are made every third semitone; band.ts plays the notes between a little faster or slower.
// =============================================================================
import type { Drum, Pitched } from './tune';
export const RATE = 32000;
const TAU = Math.PI * 2;
/** noise that is the same every time */
const noise = (seed: number) => { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 2147483648 - 1; }; };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);
const make = (sec: number, f: (t: number, i: number) => number) => { const d = new Float32Array(Math.round(sec * RATE)); for (let i = 0; i < d.length; i++) d[i] = f(i / RATE, i); return d; };
/** two-pole band-pass (or high-pass) as a closure */
function filter(kind: 'bp' | 'hp' | 'lp', f: number, q: number) { const g = Math.tan(Math.PI * Math.min(0.45, f / RATE)), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2; let b = 0, l = 0; return (x: number) => { const v3 = x - l, v1 = a1 * b + a2 * v3, v2 = l + a2 * b + a3 * v3; b = 2 * v1 - b; l = 2 * v2 - l; return kind === 'lp' ? v2 : kind === 'bp' ? v1 * k : x - k * v1 - v2; }; }
/** one turn of a wave from the strengths of its harmonics, none above what the clip can hold */
function wave(f: number, amp: (n: number) => number, max = 24) { const N = 2048, w = new Float32Array(N + 1); for (let n = 1; n <= max && n * f < 13000; n++) { const a = amp(n), ph = n * n * 0.7; for (let i = 0; i <= N; i++) w[i] += a * Math.sin((TAU * n * i) / N + ph); } return w; }
const read = (w: Float32Array, ph: number) => { const x = (ph - Math.floor(ph)) * 2048, i = x | 0; return w[i] + (w[i + 1] - w[i]) * (x - i); };
/** the clip's level (loudest 50 ms, lows counted less, as the ear does) brought to `to`, and its very end faded out */
function even(d: Float32Array, to: number) { const a = Math.exp((-TAU * 150) / RATE), w = 1600; let x1 = 0, h = 0, sum = 0, best = 0; const e = new Float32Array(d.length); for (let i = 0; i < d.length; i++) { h = a * (h + d[i] - x1); x1 = d[i]; e[i] = h * h + 0.03 * d[i] * d[i]; sum += e[i] - (i >= w ? e[i - w] : 0); best = Math.max(best, sum); } const k = to / Math.sqrt(Math.max(1e-9, best / Math.min(w, d.length))), n = d.length, f = Math.min(400, n >> 2); for (let i = 0; i < n; i++) d[i] *= k * (i > n - f ? (n - i) / f : 1); return d; }

const PITCHED: Record<Pitched, { lo: number; hi: number; make: (m: number) => Float32Array }> = {
  // a wooden bar over a tube: a strong fundamental and a quick fourth harmonic, hit with a soft mallet
  marimba: { lo: 54, hi: 87, make: (m) => { const f = hz(m), T = Math.min(1.25, 0.95 * Math.pow(440 / f, 0.55)), r = noise(m), lp = filter('lp', 1900, 0.7); return make(Math.min(1.3, T + 0.1), (t) => Math.min(1, t * 900) * (Math.sin(TAU * f * t) * Math.exp((-6.9 * t) / T) + 0.3 * Math.sin(TAU * 3.985 * f * t) * Math.exp((-6.9 * t) / (T * 0.3)) + (f * 9.7 < 14000 ? 0.08 * Math.sin(TAU * 9.7 * f * t) * Math.exp(-t / 0.012) : 0)) + 0.5 * lp(r()) * Math.exp(-t / 0.005)); } },
  // two reeds a hair apart, so it shimmers, and a softer one an octave down
  accordion: { lo: 57, hi: 87, make: (m) => { const f = hz(m), w = wave(f, (n) => (Math.pow(n, -0.85) * (n % 2 ? 1 : 0.8)) / (1 + Math.pow((n * f) / 4300, 3))), lo = wave(f / 2, (n) => Math.pow(n, -1.1) / (1 + Math.pow((n * f) / 5200, 3))), r = noise(m + 7), bp = filter('bp', 2600, 1); return make(1.4, (t) => { const up = 1 - Math.exp(-t / 0.014), swell = 0.86 + 0.14 * Math.min(1, t / 0.18); return up * swell * (read(w, f * 0.9992 * t) + 0.55 * read(w, f * 1.0046 * t + 0.31) + 0.35 * read(lo, (f / 2) * t)) * 0.5 + 0.12 * bp(r()) * Math.exp(-t / 0.008); }); } },
  // odd harmonics (a closed pipe), a warm start and a little vibrato once the note is held
  clarinet: { lo: 57, hi: 87, make: (m) => { const f = hz(m), soft = wave(f, (n) => (n % 2 ? Math.pow(n, -1.5) : 0.05 / n)), full = wave(f, (n) => (n % 2 ? Math.pow(n, -0.95) : 0.09 / Math.sqrt(n)) / (1 + Math.pow((n * f) / 3600, 2))), r = noise(m + 13), bp = filter('bp', 1700, 0.8); let ph = 0; return make(1.2, (t) => { ph += (f * (1 + 0.0042 * Math.min(1, Math.max(0, (t - 0.2) / 0.25)) * Math.sin(TAU * 5.1 * t) - 0.012 * Math.exp(-t / 0.016))) / RATE; const k = 0.25 + 0.55 * Math.min(1, t / 0.12); return Math.min(1, t / 0.026) * (read(soft, ph) * (1 - k) + read(full, ph) * k + 0.03 * bp(r())); }); } },
  // a clay flute: nearly a pure tone, a puff of breath and a scoop up to the note
  ocarina: { lo: 57, hi: 90, make: (m) => { const f = hz(m), w = wave(f, (n) => [0, 1, 0.1, 0.16, 0.02, 0.03][n] ?? 0, 5), r = noise(m + 29), air = filter('bp', Math.min(7000, f * 2), 1.2), puff = filter('bp', 2100, 0.9); let ph = 0; return make(1.5, (t) => { const v = Math.min(1, Math.max(0, (t - 0.22) / 0.3)) * Math.sin(TAU * 5.6 * t); ph += (f * (1 + 0.0065 * v - 0.022 * Math.exp(-t / 0.02))) / RATE; const x = r(); return Math.min(1, t / 0.03) * (read(w, ph) * (1 + 0.1 * v) + 0.07 * air(x)) + 0.2 * puff(x) * Math.exp(-t / 0.02) * Math.min(1, t * 300); }); } },
  // a French horn: dark at first, brighter as the note opens
  horn: { lo: 48, hi: 78, make: (m) => { const f = hz(m), dark = wave(f, (n) => Math.pow(n, -0.6) / (1 + Math.pow((n * f) / 700, 2.6))), open = wave(f, (n) => Math.pow(n, -0.45) / (1 + Math.pow((n * f) / 1500, 2.4))), r = noise(m + 31), lp = filter('lp', 900, 0.7); let ph = 0; return make(1.5, (t) => { ph += (f * (1 - 0.014 * Math.exp(-t / 0.03) + 0.0022 * Math.min(1, Math.max(0, (t - 0.35) / 0.3)) * Math.sin(TAU * 4.8 * t))) / RATE; const k = 0.75 * Math.min(1, t / 0.07) * (0.7 + 0.3 * Math.exp(-t / 0.4)); return Math.min(1, t / 0.045) * (read(dark, ph) * (1 - k) + read(open, ph) * k + 0.05 * lp(r())); }); } },
  // a string section: several bows, none quite together
  strings: { lo: 54, hi: 75, make: (m) => { const f = hz(m), w = wave(f, (n) => 1 / n / (1 + Math.pow((n * f) / 2600, 2))), v = [[0.9965, 0.1, 4.7], [0.9988, 0.43, 5.2], [1.0011, 0.77, 5.6], [1.0036, 0.29, 5]]; return make(2.75, (t) => { let y = 0; for (const [d, p, h] of v) y += read(w, f * d * t + p + (0.0025 * f * Math.sin(TAU * h * t + p * 9)) / (TAU * h)); return y * 0.3 * (1 - Math.exp(-t / 0.13)); }); } },
  // harp: a string that rings on, plucked with the finger
  harp: { lo: 54, hi: 90, make: (m) => { const f = hz(m), T = Math.min(1.5, 1.35 * Math.pow(330 / f, 0.4)), r = noise(m + 37), lp = filter('lp', 2600, 0.7); return make(1.15, (t) => { let y = 0; for (let n = 1; n <= 7 && n * f < 12000; n++) y += (Math.sin(Math.PI * n * 0.31) / Math.pow(n, 1.15)) * Math.sin(TAU * n * f * t * (1 + 0.00012 * n * n)) * Math.exp((-6.9 * t * (0.75 + 0.45 * n)) / T); return y * Math.min(1, t * 700) + 0.12 * lp(r()) * Math.exp(-t / 0.006); }); } },
  // a small glockenspiel
  bells: { lo: 66, hi: 96, make: (m) => { const f = hz(m); return make(0.95, (t) => Math.min(1, t * 1500) * (Math.sin(TAU * f * t) * Math.exp(-t / 0.28) + 0.32 * Math.sin(TAU * 2.76 * f * t) * Math.exp(-t / 0.09) + (5.4 * f < 14000 ? 0.14 * Math.sin(TAU * 5.4 * f * t) * Math.exp(-t / 0.03) : 0))); } },
  // a kettledrum: tuned skin over a bowl
  timpani: { lo: 36, hi: 51, make: (m) => { const f = hz(m), r = noise(m + 47), bp = filter('bp', 420, 0.8), md: [number, number, number][] = [[1, 1, 0.42], [1.5, 0.6, 0.3], [1.98, 0.38, 0.2], [2.44, 0.2, 0.14]]; return make(1.05, (t) => Math.min(1, t * 500) * (md.reduce((y, [q, a, d]) => y + a * Math.sin(TAU * f * q * t) * Math.exp(-t / d), 0) + 0.9 * bp(r()) * Math.exp(-t / 0.018))); } },
  // a plucked nylon string: a burst of noise going round a loop that loses its highs
  uke: { lo: 57, hi: 75, make: (m) => { const f = hz(m), len = RATE / f - 0.5, N = Math.floor(len), fr = len - N, r = noise(m + 41), lp = filter('lp', 5200, 0.7), buf = new Float32Array(N + 2); let avg = 0; for (let i = 0; i <= N; i++) { buf[i] = lp(r()); avg += buf[i] / (N + 1); } for (let i = 0; i <= N; i++) buf[i] -= avg; const L = N + 2, body = filter('bp', 420, 1.2); let p = N + 1, y1 = 0; const g = Math.pow(0.001, 1 / (0.75 * f)); return make(0.62, (t) => { const a = buf[(p - N + L * 2) % L], b = buf[(p - N - 1 + L * 2) % L], y = a * (1 - fr) + b * fr; buf[p] = g * 0.5 * (y + y1); y1 = y; p = (p + 1) % L; return (y + 0.7 * body(y)) * Math.min(1, t * 1500) * Math.exp(-t / 0.3); }); } },
  // an upright, plucked: round, with enough middle to be heard on a phone
  bass: { lo: 30, hi: 51, make: (m) => { const f = hz(m), round = wave(f, (n) => [0, 1, 0.42, 0.2, 0.09, 0.04][n] ?? 0, 5), bright = wave(f, (n) => Math.pow(n, -0.8) / (1 + Math.pow((n * f) / 900, 2)), 16), r = noise(m + 53), bp = filter('bp', 900, 0.9); let ph = 0; return make(1.15, (t) => { ph += (f * (1 + 0.012 * Math.exp(-t / 0.03))) / RATE; return Math.min(1, t / 0.005) * Math.exp(-t / 0.62) * (read(round, ph) + 0.75 * read(bright, ph) * Math.exp(-t / 0.13)) + 0.35 * bp(r()) * Math.exp(-t / 0.007); }); } },
};
/** a drum skin: a few ringing modes, higher at the moment it's hit */
const skin = (sec: number, f: number, modes: [number, number, number][], bend: number, snap: [number, number, number], seed: number) => { const r = noise(seed), bp = filter('bp', snap[0], 0.9), ph = modes.map(() => 0); return make(sec, (t) => { let y = 0; const k = 1 + bend * Math.exp(-t / 0.018); modes.forEach(([q, a, T], i) => { ph[i] += (f * q * k) / RATE; y += a * Math.sin(TAU * ph[i]) * Math.exp((-6.9 * t) / T); }); return Math.min(1, t * 1500) * (y + snap[1] * bp(r()) * Math.exp(-t / snap[2])); }); };
/** a stick drawn over the notches of a gourd: a row of tiny ticks */
const scrape = (sec: number, r0: number, r1: number, up: number, seed: number) => { const r = noise(seed), a = filter('bp', 3300, 1.6), b = filter('bp', 6200, 1.8); let ph = 0; return make(sec, (t) => { const k = t / sec; ph += (r0 + (r1 - r0) * k) / RATE; const tick = Math.exp((-(ph % 1) * 5) / (1 + k)), x = r() * tick * Math.min(1, t / 0.004) * (up + (1 - up) * k) * Math.min(1, (1 - k) * 7); return a(x) + 0.7 * b(x); }); };
const DRUMS: Record<Drum, () => Float32Array> = {
  guiroL: () => scrape(0.19, 95, 150, 0.35, 3), guiroS: () => scrape(0.065, 130, 170, 0.8, 5),
  maraca: () => { const r = noise(11), hp = filter('hp', 5600, 0.8); return make(0.07, (t) => hp(r()) * Math.min(1, t / 0.007) * Math.exp(-t / 0.014)); },
  heel: () => skin(0.12, 128, [[1, 1, 0.09], [1.6, 0.3, 0.06]], 0.1, [500, 0.5, 0.008], 17), toe: () => skin(0.06, 320, [[1, 0.5, 0.05]], 0.05, [1300, 1, 0.007], 19),
  slap: () => skin(0.16, 345, [[1, 0.6, 0.1], [2.3, 0.35, 0.06], [3.6, 0.2, 0.04]], 0.06, [2100, 1.8, 0.013], 23), open: () => skin(0.42, 212, [[1, 1, 0.38], [1.59, 0.3, 0.16], [2.3, 0.14, 0.09]], 0.08, [1100, 0.7, 0.008], 29),
  tumba: () => skin(0.5, 158, [[1, 1, 0.46], [1.59, 0.26, 0.18], [2.3, 0.1, 0.1]], 0.08, [900, 0.6, 0.009], 31), llama: () => skin(0.26, 292, [[1, 1, 0.2], [1.6, 0.35, 0.12], [2.2, 0.2, 0.08]], 0.1, [1700, 0.8, 0.007], 37),
  kick: () => skin(0.36, 56, [[1, 1, 0.34], [2.1, 0.3, 0.12], [3.4, 0.14, 0.07]], 0.9, [1000, 0.5, 0.006], 43),
  bell: () => { const m: [number, number, number][] = [[562, 1, 0.24], [847, 0.8, 0.2], [1405, 0.35, 0.1], [2260, 0.25, 0.07], [3470, 0.12, 0.04]]; return make(0.27, (t) => m.reduce((y, [f, a, T], i) => y + a * Math.sin(TAU * f * t + i) * Math.exp((-6.9 * t) / T), 0) * Math.min(1, t * 2500)); },
  timHi: () => skin(0.26, 405, [[1, 1, 0.22], [1.5, 0.5, 0.16], [1.98, 0.35, 0.12], [2.44, 0.2, 0.09]], 0.05, [3000, 1.1, 0.02], 59), timLo: () => skin(0.34, 285, [[1, 1, 0.3], [1.5, 0.5, 0.2], [1.98, 0.3, 0.14]], 0.05, [2300, 1, 0.022], 61),
  snare: () => { const r = noise(67), hp = filter('hp', 1700, 0.7), lp = filter('lp', 7500, 0.7); return make(0.17, (t) => Math.min(1, t * 1500) * (lp(hp(r())) * Math.exp(-t / 0.036) + 0.5 * Math.sin(TAU * 205 * t) * Math.exp(-t / 0.025))); },
  crash: () => { const r = noise(71), hp = filter('hp', 3800, 0.7), a = filter('bp', 5200, 3); return make(1.3, (t) => { const x = r(); return (hp(x) + 0.9 * a(x)) * Math.min(1, t * 700) * Math.exp(-t / 0.27); }); },
};
/** Every clip is brought to the same loudness, so the mix lives in one place (LEVEL in band.ts). */
const LOUD = 0.2;
export const isDrum = (i: string): i is Drum => i in DRUMS;
/** the pitch a note is made at: every third semitone inside the instrument's range */
export const zoneOf = (i: Pitched, m: number) => { const p = PITCHED[i]; return Math.max(p.lo, Math.min(p.hi, Math.round(m / 3) * 3)); };
export function render(i: Pitched | Drum, zone = 0): Float32Array { return even(isDrum(i) ? DRUMS[i]() : PITCHED[i as Pitched].make(zone), LOUD); }
