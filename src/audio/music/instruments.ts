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

/** a zampoña pipe: closed at the foot (odd harmonics), a soft chiff as the breath finds the edge, no hiss after it */
const siku = (m: number) => { const f = hz(m), w = wave(f, (n) => [0, 1, 0.07, 0.3, 0.03, 0.08, 0.01, 0.03][n] ?? 0, 7), r = noise(m + 29), chiff = filter('bp', Math.min(6500, f * 3), 2.2); let ph = 0; return make(0.95, (t) => { ph += (f * (1 - 0.018 * Math.exp(-t / 0.014))) / RATE; return Math.min(1, t / 0.014) * read(w, ph) * (0.8 + 0.3 * Math.exp(-t / 0.05)) + 0.22 * chiff(r()) * Math.min(1, t * 400) * Math.exp(-t / 0.018); }); };
const PITCHED: Record<Pitched, { lo: number; hi: number; make: (m: number) => Float32Array }> = {
  // the popping synthesizer: a hollow, bright wave whose highs shut in a blink, dry and round, with a tiny "plop" up to the note
  pop: { lo: 57, hi: 96, make: (m) => { const f = hz(m), T = 0.07 * Math.pow(440 / f, 0.25), H: [number, number][] = []; for (let n = 1; n <= 15 && n * f < 9500; n++) H.push([n, (n % 2 ? 1 : 0.45) / Math.pow(n, 0.95)]); let ph = 0; return make(0.36, (t) => { ph += (f * (1 - 0.16 * Math.exp(-t / 0.004))) / RATE; let y = 0; for (const [n, a] of H) y += a * Math.sin(TAU * n * ph) * Math.exp((-t / T) * (0.55 + 0.45 * n)); return y * Math.min(1, t * 1100); }); } },
  // a quena: a reed flute with an open, slightly nasal tone, a slide up to the note and a wide vibrato on long ones
  quena: { lo: 63, hi: 90, make: (m) => { const f = hz(m), w = wave(f, (n) => [0, 1, 0.42, 0.24, 0.1, 0.05, 0.02][n] ?? 0, 6), r = noise(m + 31), air = filter('bp', Math.min(5000, f * 2), 2); let ph = 0; return make(1.55, (t) => { const v = Math.min(1, Math.max(0, (t - 0.2) / 0.3)) * Math.sin(TAU * 5.3 * t); ph += (f * (1 + 0.0075 * v - 0.03 * Math.exp(-t / 0.022))) / RATE; const x = air(r()); return Math.min(1, t / 0.028) * (read(w, ph) * (1 + 0.12 * v) + 0.025 * x) + 0.12 * x * Math.exp(-t / 0.02) * Math.min(1, t * 300); }); } },
  sikuL: { lo: 63, hi: 90, make: siku }, sikuR: { lo: 60, hi: 90, make: siku },
  // a charango: small, bright strings in pairs, the two of a pair a hair apart
  charango: { lo: 60, hi: 93, make: (m) => { const f = hz(m), H: [number, number][] = []; for (let n = 1; n <= 14 && n * f < 11000; n++) H.push([n, Math.abs(Math.sin(Math.PI * n * 0.19)) / Math.pow(n, 0.85)]); const T = 0.24 * Math.pow(440 / f, 0.35); return make(0.6, (t) => { let y = 0; for (const [n, a] of H) y += a * (Math.sin(TAU * n * f * 1.0009 * t) + 0.8 * Math.sin(TAU * n * f * 0.9989 * t + n)) * Math.exp((-t / T) * (0.7 + 0.3 * n)); return y * Math.min(1, t * 900); }); } },
  // a string section: several bows, none quite together
  strings: { lo: 54, hi: 75, make: (m) => { const f = hz(m), w = wave(f, (n) => 1 / n / (1 + Math.pow((n * f) / 2600, 2))), v = [[0.9965, 0.1, 4.7], [0.9988, 0.43, 5.2], [1.0011, 0.77, 5.6], [1.0036, 0.29, 5]]; return make(2.75, (t) => { let y = 0; for (const [d, p, h] of v) y += read(w, f * d * t + p + (0.0025 * f * Math.sin(TAU * h * t + p * 9)) / (TAU * h)); return y * 0.3 * (1 - Math.exp(-t / 0.13)); }); } },
  // a small glockenspiel
  bells: { lo: 66, hi: 96, make: (m) => { const f = hz(m); return make(0.95, (t) => Math.min(1, t * 1500) * (Math.sin(TAU * f * t) * Math.exp(-t / 0.28) + 0.32 * Math.sin(TAU * 2.76 * f * t) * Math.exp(-t / 0.09) + (5.4 * f < 14000 ? 0.14 * Math.sin(TAU * 5.4 * f * t) * Math.exp(-t / 0.03) : 0))); } },
  // the synthesizer's bass: plucked, round, its highs shutting like the lead's
  bass: { lo: 30, hi: 51, make: (m) => { const f = hz(m), H: [number, number][] = []; for (let n = 1; n <= 20; n++) H.push([n, 1 / Math.pow(n, 0.9)]); let ph = 0; return make(0.6, (t) => { ph += (f * (1 + 0.05 * Math.exp(-t / 0.008))) / RATE; let y = 0; for (const [n, a] of H) y += a * Math.sin(TAU * n * ph) * Math.exp(-t * (3.2 + 2.6 * (n - 1))); return y * Math.min(1, t * 400); }); } },
};
/** a drum skin: a few ringing modes, higher at the moment it's hit */
const skin = (sec: number, f: number, modes: [number, number, number][], bend: number, snap: [number, number, number], seed: number) => { const r = noise(seed), bp = filter('bp', snap[0], 0.9), ph = modes.map(() => 0); return make(sec, (t) => { let y = 0; const k = 1 + bend * Math.exp(-t / 0.018); modes.forEach(([q, a, T], i) => { ph[i] += (f * q * k) / RATE; y += a * Math.sin(TAU * ph[i]) * Math.exp((-6.9 * t) / T); }); return Math.min(1, t * 1500) * (y + snap[1] * bp(r()) * Math.exp(-t / snap[2])); }); };
/** a kernel bursting: a tiny bubble of sound that jumps up */
const kernel = (f0: number, f1: number) => { let ph = 0; return make(0.09, (t) => { ph += (f0 + (f1 - f0) * (1 - Math.exp(-t / 0.012))) / RATE; return Math.sin(TAU * ph) * Math.min(1, t * 900) * Math.exp(-t / 0.016); }); };
const DRUMS: Record<Drum, () => Float32Array> = {
  kick: () => skin(0.3, 58, [[1, 1, 0.28], [2.1, 0.3, 0.1], [3.4, 0.14, 0.06]], 0.9, [900, 0.3, 0.005], 43),
  bombo: () => skin(0.6, 84, [[1, 1, 0.55], [1.59, 0.4, 0.28], [2.3, 0.2, 0.15], [3.1, 0.1, 0.08]], 0.16, [500, 0.5, 0.008], 47), hoop: () => skin(0.07, 930, [[1, 1, 0.05], [1.72, 0.5, 0.03]], 0.02, [1800, 0.2, 0.003], 19),
  block: () => skin(0.12, 610, [[1, 1, 0.1], [2.42, 0.35, 0.05]], 0.03, [1500, 0.25, 0.004], 23), tomHi: () => skin(0.3, 196, [[1, 1, 0.27], [1.59, 0.35, 0.14], [2.3, 0.15, 0.08]], 0.18, [900, 0.4, 0.006], 29), tomLo: () => skin(0.36, 139, [[1, 1, 0.33], [1.59, 0.35, 0.16], [2.3, 0.15, 0.09]], 0.18, [800, 0.4, 0.007], 31),
  kernelL: () => kernel(420, 1050), kernelR: () => kernel(560, 1420),
};
/** Every clip is brought to the same loudness, so the mix lives in one place (LEVEL in band.ts). */
const LOUD = 0.2;
export const isDrum = (i: string): i is Drum => i in DRUMS;
/** the pitch a note is made at: every third semitone inside the instrument's range */
export const zoneOf = (i: Pitched, m: number) => { const p = PITCHED[i]; return Math.max(p.lo, Math.min(p.hi, Math.round(m / 3) * 3)); };
export function render(i: Pitched | Drum, zone = 0): Float32Array { return even(isDrum(i) ? DRUMS[i]() : PITCHED[i as Pitched].make(zone), LOUD); }
