// =============================================================================
// The game's music: "Cumbia de la Frontera", an instrumental cumbia with the sound of a fantasy adventure, written for this game (D major,
// 100 beats a minute). The tune is our own; only the styles are borrowed. From cumbia: güiro and congas, a bass that climbs root - third -
// fifth, a ukulele on the off-beats, accordion, clarinet and marimba. From adventure games: an ocarina and a horn with wide, rising melodies,
// harp, strings, a march on the snare, kettledrums, and the chords that lift (C and B flat on the way home to D).
// No sound file: instruments.ts makes the notes, band.ts plays them.
//
// Notation: "B4:3" = that note for three sixteenths, "B4:1t" = one of three notes in a beat, "-:2" = rest, "|" = next bar. A bar is 16 sixteenths.
// =============================================================================
export const BPM = 100, STEP = 60 / BPM / 4, BAR = STEP * 16;
export type Pitched = 'marimba' | 'accordion' | 'clarinet' | 'ocarina' | 'horn' | 'strings' | 'harp' | 'bells' | 'timpani' | 'uke' | 'bass';
export type Drum = 'guiroL' | 'guiroS' | 'maraca' | 'heel' | 'toe' | 'slap' | 'open' | 'tumba' | 'llama' | 'kick' | 'bell' | 'timHi' | 'timLo' | 'snare' | 'crash';
export type Inst = Pitched | Drum;
export interface Note { i: Inst; /** sixteenths from the start of the bar */ s: number; /** midi pitch (0 = a drum) */ m: number; /** length in sixteenths */ d: number; /** how hard, 0..1.2 */ v: number }
export interface Bar { notes: Note[]; part: string }

const PC: Record<string, number> = { C: 0, 'C#': 1, D: 2, 'D#': 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, 'A#': 10, B: 11 };
export const midi = (n: string) => { const m = /^([A-G]#?)(\d)$/.exec(n); if (!m) throw new Error('not a note: ' + n); return PC[m[1]] + 12 * (Number(m[2]) + 1); };
/** chord name → root and the notes in it (pitch classes) */
export function chord(n: string): { root: number; pcs: number[] } {
  const m = /^([A-G]#?)(m7|m|7|6)?$/.exec(n); if (!m) throw new Error('not a chord: ' + n); const r = PC[m[1]], q = m[2] ?? '';
  return { root: r, pcs: (q === 'm' ? [0, 3, 7] : q === 'm7' ? [0, 3, 7, 10] : q === '7' ? [0, 4, 7, 10] : q === '6' ? [0, 4, 7, 9] : [0, 4, 7]).map((x) => (r + x) % 12) };
}
/** "B4:3 -:1 | …" → per bar: [step, midi, length] */
export function melody(txt: string): [number, number, number][][] {
  return txt.trim().split('|').map((b) => { let s = 0; const out: [number, number, number][] = []; for (const w of b.trim().split(/\s+/)) { const [n, l] = w.split(':'), d = l.endsWith('t') ? (Number(l.slice(0, -1)) * 4) / 3 : Number(l); if (n !== '-') out.push([s, midi(n), d]); s += d; } if (Math.abs(s - 16) > 1e-6) throw new Error(`bar of ${s} sixteenths: ${b}`); return out; });
}

// ---- the melodies --------------------------------------------------------------------------------------------------------------------
const A = `
  D5:3 E5:1 F#5:4 A5:6 G5:1 F#5:1 | G5:6 E5:2 C5:4 D5:2 E5:2 | D5:3 G5:1 B5:6 A5:2 G5:2 A5:2 | F#5:6 D5:2 A4:6 -:2 |
  A#4:3 D5:1 F5:4 A#5:4 A5:1t G5:1t F5:1t | G5:3 E5:1 C5:4 E5:4 G5:1t A5:1t C6:1t | D6:8 A5:4 F#5:4 | E5:3 F#5:1 E5:4 C#5:2 E5:2 A4:2 -:2`;
const A_CH = 'D C G D A# C D A7';
const B = `
  E5:2 G5:2 -:1 B5:3 A5:2 G5:2 F#5:2 E5:2 | E5:2 C#5:2 -:1 E5:3 A4:6 -:2 | G5:2 F#5:2 -:1 E5:3 B4:2 E5:2 G5:4 | A5:3 B5:1 A5:2 E5:2 C#5:4 -:4 |
  E5:2 G5:2 -:1 C6:3 B5:2 A5:2 G5:4 | F#5:2 A5:2 -:1 D6:3 C6:2 A5:2 F#5:4 | B5:4 A5:2 F#5:2 D5:3 E5:1 F#5:4 | E5:6 C#5:2 A4:4 -:4`;
const B_CH = 'Em A Em A C D Bm A7';
/** call (horn) and answer (ocarina) */
const C_CALL = `
  B4:3 D5:1 G5:6 F#5:2 D5:4 | -:16 | A4:3 C#5:1 F#5:6 E5:2 C#5:4 | -:16 |
  B4:3 D5:1 G5:4 B5:4 A5:2 G5:2 | C#5:3 E5:1 A5:4 C#6:4 B5:2 A5:2 | D5:1t F5:1t A#5:1t D6:4 E5:1t G5:1t C6:1t E6:4 | D6:6 -:2 A5:1 A5:1 D5:2 -:4`;
const C_ANSWER = `
  -:16 | E5:2 A5:2 C#6:3 B5:1 A5:4 E5:4 | -:16 | D5:2 F#5:2 B5:3 A5:1 F#5:4 D5:4 |
  B4:3 D5:1 G5:4 B5:4 A5:2 G5:2 | C#5:3 E5:1 A5:4 C#6:4 B5:2 A5:2 | D5:1t F5:1t A#5:1t D6:4 E5:1t G5:1t C6:1t E6:4 | D6:6 -:2 A5:1 A5:1 D5:2 -:4`;
const C_CH = 'G A F#m Bm G A A#/C D';
const D = `
  B5:8 A5:2 G5:2 D5:4 | A5:6 F#5:2 D5:8 | G5:8 F#5:2 E5:2 B4:4 | F#5:6 D5:2 B4:8 |
  D5:4 G5:4 B5:6 A5:2 | C#6:8 B5:2 A5:2 E5:4 | F#5:4 A5:4 D6:6 A5:2 | A5:6 -:10`;
const D_CH = 'G D Em Bm G A D D/A7';
/** harp up to the next part */
const RUN = '-:16 | -:16 | -:16 | -:16 | -:16 | -:16 | -:16 | -:8 A4:1 B4:1 C#5:1 E5:1 F#5:1 G5:1 A5:1 C#6:1';
/** a short horn call over the intro */
const CALL = '-:16 | -:16 | D5:3 G5:1 B5:8 -:4 | C#6:3 B5:1 A5:8 -:4';

// ---- the rhythm section: one character per sixteenth -------------------------------------------------------------------------------
const HITS: Record<string, [Drum, number]> = { L: ['guiroL', 1], s: ['guiroS', 0.7], S: ['guiroS', 1], m: ['maraca', 0.6], M: ['maraca', 1], h: ['heel', 0.7], t: ['toe', 0.7], P: ['slap', 1], o: ['open', 0.8], O: ['open', 1], U: ['tumba', 1], l: ['llama', 0.9], k: ['kick', 1], j: ['kick', 0.6], b: ['bell', 0.75], B: ['bell', 1], r: ['snare', 0.45], R: ['snare', 1], T: ['timHi', 1], i: ['timHi', 0.55], W: ['timLo', 1], X: ['crash', 1] };
interface Kit { every: string[]; /** instead of the last bar's */ last?: string[] }
const GUIRO = 'L.ssL.sSL.ssL.sS', CONGA = 'h.t.P.t.h.t.O.O.', CONGA2 = 'h.t.P.tUh.t.O.OU', LLAMA = '....l.......l...', KICK = 'k.......k.....j.', SHAKE = '..M...M...M...M.', SHAKE2 = 'm.Mmm.Mmm.Mmm.Mm';
/** a march under the cumbia */
const MARCH = 'R..rR.rrR..rR.R.', MARCH2 = 'R.rrR.rrR.rrRrRr';
const FILL = ['L.ssL.sSL.......', 'h.t.P.t.', '........TiTiT.W.', KICK], FILL2 = [GUIRO, CONGA, 'T..T..T.TiiiTiW.', KICK];
const KITS: Record<string, Kit> = {
  soft: { every: ['L.s.L.s.L.s.L.s.', SHAKE, 'h.t...t.h.t.o.o.', 'k.......j.......'], last: ['L.s.L.s.L.......', '........r.r.rrRR', 'k.......j.......'] },
  sly: { every: [GUIRO, CONGA, LLAMA, KICK, SHAKE], last: [...FILL, SHAKE] },
  main: { every: [GUIRO, CONGA, LLAMA, KICK, SHAKE, MARCH], last: [...FILL, SHAKE, 'R..rR.rr........'] },
  full: { every: [GUIRO, CONGA2, LLAMA, KICK, SHAKE2, 'b...b...b...b.b.', MARCH], last: [...FILL2, SHAKE2, MARCH2] },
};
/** bar by bar, for the parts where players come in one after another */
const INTRO: string[][] = [[GUIRO, SHAKE], [GUIRO, SHAKE, CONGA, LLAMA], [GUIRO, SHAKE, CONGA2, LLAMA, KICK], ['L.ssL.sSL.......', CONGA, 'T..T..T.TiTiT.W.', KICK]];
const BREAK: string[][] = [[GUIRO, SHAKE2, CONGA2, KICK, 'b...b...b...b.b.', 'X...............', MARCH], [GUIRO, SHAKE2, 'h.t.P.tUP.OOU.OU', KICK, 'b...b...b...b.b.'], [GUIRO, SHAKE2, CONGA2, KICK, 'b...b...b...b.b.', '....T.i.T.....T.'], [GUIRO, SHAKE2, 'P.OOU.OUP.P.O.U.', KICK, 'b.b.b.b.b.b.b...', MARCH2, '........TiTiTTW.']];

// ---- who plays what in each part ----------------------------------------------------------------------------------------------------
interface Voice { i: Pitched; tune: string; v: number; /** a second voice below, from the chord */ under?: Pitched; uv?: number }
interface Part { ch: string; lead: Voice[]; kit?: string; bars?: string[][]; crash?: boolean; uke?: number; stab?: number; roll?: number; bassFrom?: number; /** strings holding the chord */ pad?: number; /** harp, up and down the chord */ harp?: number; /** notes a bar */ pluck?: 8 | 16; /** kettledrums on the big beats */ timp?: number }
export const PARTS: Record<string, Part> = {
  intro: { ch: 'D C G A7', lead: [{ i: 'horn', tune: CALL, v: 0.8 }], bars: INTRO, uke: 0.7, bassFrom: 2, pad: 0.8, harp: 1, pluck: 16, timp: 0.7 },
  A: { ch: A_CH, lead: [{ i: 'ocarina', tune: A, v: 1 }], kit: 'main', crash: true, uke: 1, pad: 0.55, harp: 0.7, pluck: 8, timp: 0.7 },
  A2: { ch: A_CH, lead: [{ i: 'accordion', tune: A, v: 0.75 }, { i: 'ocarina', tune: A, v: 0.7, under: 'horn', uv: 0.8 }], kit: 'full', crash: true, uke: 0.9, pad: 0.8, timp: 1, roll: 0.35 },
  B: { ch: B_CH, lead: [{ i: 'clarinet', tune: B, v: 1 }], kit: 'sly', uke: 0.9, stab: 0.5, roll: 0.45 },
  B2: { ch: B_CH, lead: [{ i: 'clarinet', tune: B, v: 0.8, under: 'ocarina', uv: 0.5 }, { i: 'bells', tune: B, v: 0.5 }], kit: 'sly', crash: true, uke: 0.9, stab: 0.45, pad: 0.45 },
  C: { ch: C_CH, lead: [{ i: 'horn', tune: C_CALL, v: 1, under: 'horn', uv: 0.55 }, { i: 'ocarina', tune: C_ANSWER, v: 0.9 }], kit: 'full', crash: true, uke: 0.9, pad: 0.7, timp: 1 },
  D: { ch: D_CH, lead: [{ i: 'ocarina', tune: D, v: 0.72 }, { i: 'harp', tune: RUN, v: 1 }, { i: 'bells', tune: D, v: 0.35 }], kit: 'soft', uke: 0.45, pad: 0.75, harp: 0.8, pluck: 16 },
  P: { ch: 'D C G D', lead: [], bars: BREAK, uke: 0.9, roll: 0.95, pad: 0.4, timp: 0.9 },
};
/** The intro is heard once; after that LOOP goes round and round (80 bars, 3 minutes 12). */
export const LOOP = ['A', 'A2', 'B', 'A', 'C', 'P', 'B2', 'D', 'C', 'A2', 'P'];

/** chords of a bar: [first half, second half] */
const chordsOf = (ch: string) => ch.split(' ').map((c) => { const [a, b] = c.split('/'); return [a, b ?? a] as [string, string]; });
/** the lowest note with this pitch class at or above `lo` */
const above = (pc: number, lo: number) => lo + ((((pc - lo) % 12) + 12) % 12);
/** the chord note nearest below a melody note, a third or more down: a second voice that always fits */
export const under = (m: number, pcs: number[]) => { for (let k = m - 3; k > m - 12; k--) if (pcs.includes(((k % 12) + 12) % 12)) return k; return m - 12; };

function partBars(name: string): Bar[] {
  const p = PARTS[name], ch = chordsOf(p.ch), n = ch.length, bars: Bar[] = ch.map(() => ({ notes: [], part: name })), put = (b: number, i: Inst, s: number, m: number, d: number, v: number) => bars[b].notes.push({ i, s, m, d, v });
  const at = (b: number, s: number) => chord(ch[b][s < 8 ? 0 : 1]);
  const oct = (i: Pitched) => (i === 'horn' ? -12 : 0); // the horn sounds an octave below what is written, as a real one does
  for (const l of p.lead) melody(l.tune).forEach((bar, b) => bar.forEach(([s, m, d]) => { put(b, l.i, s, m + oct(l.i), d, l.v * (s % 4 === 0 ? 1.05 : 0.95)); if (l.under) put(b, l.under, s, under(m, at(b, s).pcs) + oct(l.under), d, l.uv ?? 0.5); }));
  for (let b = 0; b < n; b++) {
    const rows = p.bars ? p.bars[b] : b === n - 1 ? KITS[p.kit!].last! : KITS[p.kit!].every;
    for (const r of rows) for (let s = 0; s < r.length; s++) if (r[s] !== '.') { const h = HITS[r[s]]; put(b, h[0], s, 0, 1, h[1]); }
    if (b === 0 && p.crash) put(b, 'crash', 0, 0, 1, 0.8);
    // bass, the cumbia way: a long root, then two steps up the chord (or, every other bar, a fifth and a step towards the next root)
    if (b >= (p.bassFrom ?? 0)) {
      const c1 = at(b, 0), c2 = at(b, 8), r1 = above(c1.root, 35), next = above(chord(ch[(b + 1) % n][0]).root, 35), up = (r: number, pc: number) => { const m = above(pc, r); return m > 50 ? m - 12 : m; };
      if (c1.root !== c2.root) { const r2 = above(c2.root, 35); put(b, 'bass', 0, r1, 6, 1); put(b, 'bass', 8, r2, 3, 0.95); put(b, 'bass', 12, up(r2, c2.pcs[2]), 3, 0.9); }
      else if (b % 2 === 0) { put(b, 'bass', 0, r1, 6, 1); put(b, 'bass', 8, up(r1, c1.pcs[1]), 3, 0.88); put(b, 'bass', 12, up(r1, c1.pcs[2]), 3, 0.92); }
      else { const walk = next !== r1; put(b, 'bass', 0, r1, b % 4 === 3 ? 4 : 6, 1); if (b % 4 === 3) put(b, 'bass', 6, r1, 1.5, 0.7); put(b, 'bass', 8, up(r1, c1.pcs[2]), 3, 0.9); put(b, 'bass', 12, walk ? next + (next > r1 ? -2 : 2) : r1, 3.5, 0.9); }
    }
    // ukulele chops on the off-beats, accordion stabs with them
    if (p.uke && b >= (p.bassFrom ?? 0)) for (const s of b % 2 ? [2, 6, 10, 14, 15] : [2, 6, 10, 14]) { const c = at(b, s), g = s === 15 ? 0.45 : s % 8 === 6 ? 1 : 0.8; [59, 63, 67].forEach((lo, k) => { let m = lo; while (!c.pcs.includes(m % 12)) m++; put(b, 'uke', s + k * 0.09, m, s === 15 ? 0.7 : 1.5, p.uke! * g); }); }
    if (p.stab) for (const s of [2, 6, 10, 14]) { const c = at(b, s); [59, 63].forEach((lo) => { let m = lo; while (!c.pcs.includes(m % 12)) m++; put(b, 'accordion', s, m, 1.2, p.stab!); }); }
    if (p.pad) for (const [lo, from, len] of (ch[b][0] === ch[b][1] ? [[55, 0, 15.6], [60, 0, 15.6], [64, 0, 15.6]] : [[55, 0, 7.8], [60, 0, 7.8], [64, 0, 7.8], [55, 8, 7.8], [60, 8, 7.8], [64, 8, 7.8]])) { const c = at(b, from); let m = lo; while (!c.pcs.includes(m % 12)) m++; put(b, 'strings', from, m, len, p.pad); }
    if (p.harp) { const n = p.pluck ?? 8, step = 16 / n; for (let k = 0; k < n; k++) { const s = k * step; if (name === 'D' && b === ch.length - 1 && s >= 8) break; const c = at(b, s), t: number[] = []; for (let m = 57; t.length < 7; m++) if (c.pcs.includes(m % 12)) t.push(m); const q = k % 12, y = q < 7 ? q : 12 - q; put(b, 'harp', s, t[y], 4, p.harp * (k % 4 === 0 ? 1 : 0.8)); } }
    if (p.timp) { const r = above(at(b, 0).root, 38), v = p.timp; if (b % 4 === 0) put(b, 'timpani', 0, r, 8, v); if (b === n - 1) { const r2 = above(at(b, 8).root, 38); [8, 10, 12, 13, 14, 15].forEach((s, k) => put(b, 'timpani', s, r2, 4, v * (0.45 + 0.1 * k))); } }
    // marimba rolling through the chord (a montuno)
    if (p.roll) [0, 3, 6, 8, 11, 14].forEach((s, k) => { const c = at(b, s), t: number[] = []; for (let m = 66; t.length < 4; m++) if (c.pcs.includes(m % 12)) t.push(m); const up = t[[0, 2, 3, 1, 2, 3][(k + (b % 2) * 2) % 6]]; put(b, 'marimba', s, up, 2, p.roll! * (s % 8 === 0 ? 1 : 0.85)); if (p.roll! > 0.6) put(b, 'marimba', s, up - 12, 2, p.roll! * 0.6); });
  }
  for (const b of bars) b.notes.sort((x, y) => x.s - y.s);
  return bars;
}
export const INTRO_BARS: Bar[] = partBars('intro');
const made = new Map<string, Bar[]>(), part = (n: string) => { let b = made.get(n); if (!b) made.set(n, (b = partBars(n))); return b; };
export const LOOP_BARS: Bar[] = LOOP.flatMap(part);
/** Bar n of the music, counted from the start; it never ends. */
export const barAt = (n: number): Bar => (n < INTRO_BARS.length ? INTRO_BARS[n] : LOOP_BARS[(n - INTRO_BARS.length) % LOOP_BARS.length]);
