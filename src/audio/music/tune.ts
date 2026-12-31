// =============================================================================
// The game's music: "Palomitas de la Cordillera", an instrumental written for this game (E minor and G major, 125 beats a minute): the short,
// bouncing synthesizer notes of the first pop hits made on a Moog, played by an Andean band. The tune is our own; only the styles are
// borrowed. From the Andes: a huayno's gallop (long, short-short), five-note melodies that sway between minor and major, a quena, a zampoña
// shared by two players who take turns note by note (left and right), a strummed and picked charango, and a bombo. From the synthesizer:
// every tune in dry little pops, a plucked bass, and kernels bursting in the background. No noise instruments (no güiro, maracas, snare or
// cymbals): they sounded scratchy. No sound file: instruments.ts makes the notes, band.ts plays them.
//
// Notation: "B4:3" = that note for three sixteenths, "B4:1t" = one of three notes in a beat, "-:2" = rest, "|" = next bar. A bar is 16 sixteenths.
// =============================================================================
export const BPM = 125, STEP = 60 / BPM / 4, BAR = STEP * 16;
export type Pitched = 'pop' | 'quena' | 'sikuL' | 'sikuR' | 'charango' | 'strings' | 'bells' | 'bass';
export type Drum = 'kick' | 'bombo' | 'hoop' | 'block' | 'tomHi' | 'tomLo' | 'kernelL' | 'kernelR';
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
/** the hook: up the five notes in a gallop, a breath, and back down */
const A = `
  E5:2 E5:1 G5:1 A5:2 B5:2 -:2 D6:2 B5:2 A5:2 | G5:2 A5:1 G5:1 E5:2 D5:2 E5:2 -:6 |
  G5:2 G5:1 A5:1 B5:2 D6:2 -:2 E6:2 D6:2 B5:2 | A5:2 B5:1 A5:1 G5:2 E5:2 G5:2 -:6 |
  E6:2 E6:1 D6:1 C6:2 G5:2 -:2 E5:2 G5:2 C6:2 | D6:2 D6:1 B5:1 G5:2 D5:2 -:2 G5:2 A5:2 B5:2 |
  A5:2 B5:1 A5:1 F#5:2 D#5:2 F#5:2 A5:2 B5:2 F#5:2 | G5:2 A5:1 G5:1 E5:2 B4:2 E5:2 -:2 E5:2 -:2`;
const A_CH = 'Em Em G G C G B7 Em';
/** the two zampoñas */
const B = `
  E5:2 G5:2 E5:1 E5:1 G5:2 C6:4 G5:4 | F#5:2 A5:2 F#5:1 F#5:1 A5:2 D6:4 A5:4 | G5:2 B5:2 G5:1 G5:1 B5:2 E6:3 D6:1 B5:4 | A5:2 G5:2 E5:2 D5:2 E5:4 -:4 |
  E5:2 G5:2 E5:1 E5:1 G5:2 C6:4 E6:4 | D6:2 A5:2 F#5:1 F#5:1 A5:2 D6:4 F#6:4 | D6:2 B5:2 G5:1 G5:1 B5:2 D6:4 B5:4 | A5:2 F#5:2 D#5:1 D#5:1 F#5:2 B5:4 -:4`;
const B_CH = 'C D Em Em C D G B7';
/** the quena, long and high over the valley */
const C = `
  E5:6 A5:2 C6:4 B5:2 A5:2 | B5:6 G5:2 E5:8 | A5:4 C6:4 E6:6 D6:2 | B5:10 A5:1 B5:1 -:4 |
  E6:6 D6:2 C6:4 G5:4 | D6:6 B5:2 G5:8 | A5:3 B5:1 A5:4 F#5:4 D#5:4 | E5:12 -:4`;
const C_CH = 'Am Em Am Em C G B7 Em';
/** the charango picks a dance in the major */
const F = `
  B5:1 B5:1 D6:2 B5:1 A5:1 G5:2 B5:2 G5:2 D5:4 | A5:1 A5:1 D6:2 A5:1 G5:1 F#5:2 A5:2 F#5:2 D5:4 | G5:1 G5:1 B5:2 G5:1 F#5:1 E5:2 G5:2 B5:2 E6:4 | E6:1 D6:1 C6:2 G5:2 E5:2 G5:4 -:4 |
  B5:1 B5:1 D6:2 B5:1 A5:1 G5:2 B5:2 D6:2 G6:4 | F#6:1 E6:1 D6:2 A5:1 G5:1 F#5:2 A5:2 F#5:2 D5:4 | E5:1 G5:1 C6:2 E6:2 C6:2 D6:1 C6:1 G5:2 E5:4 | D#5:1 F#5:1 A5:2 B5:2 A5:2 F#5:4 B5:4`;
const F_CH = 'G D Em C G D C B7';
/** the pan heats up: one pop at a time, then all at once */
const P = `
  E4:1 -:2 B4:1 -:2 G4:1 -:1 E4:1 -:2 D5:1 -:2 B4:1 -:1 | D4:1 -:2 A4:1 -:2 F#4:1 -:1 D4:1 -:2 C5:1 -:2 A4:1 -:1 | C4:1 -:2 G4:1 -:2 E4:1 -:1 C4:1 -:2 B4:1 -:2 G4:1 -:1 | B3:1 -:2 F#4:1 -:2 D#4:1 -:1 B4:1 -:1 D#5:1 -:1 F#5:1 -:1 A5:1 -:1 |
  E5:1 -:2 B5:1 -:2 G5:1 -:1 E5:1 -:2 D6:1 -:2 B5:1 -:1 | D5:1 -:2 A5:1 -:2 F#5:1 -:1 D5:1 -:2 C6:1 -:2 A5:1 -:1 | C5:1 -:2 G5:1 -:2 E5:1 -:1 C5:1 -:2 B5:1 -:2 G5:1 -:1 | B4:1 D#5:1 F#5:1 A5:1 B5:1 A5:1 F#5:1 D#5:1 F#5:1 A5:1 B5:1 D#6:1 F#6:1 D#6:1 B5:1 A5:1`;
const P_CH = 'Em D C B7 Em D C B7';
/** a short call before it starts */
const CALL = '-:16 | -:8 E5:2 G5:2 B5:4 | -:8 F#5:2 A5:2 D6:4 | B5:2 A5:2 F#5:2 A5:2 B5:4 -:4';

// ---- the rhythm section: one character per sixteenth -------------------------------------------------------------------------------
const HITS: Record<string, [Drum, number]> = { k: ['kick', 1], j: ['kick', 0.6], B: ['bombo', 1], b: ['bombo', 0.6], h: ['hoop', 0.6], H: ['hoop', 1], w: ['block', 0.6], W: ['block', 1], T: ['tomHi', 1], U: ['tomLo', 1], p: ['kernelL', 0.6], P: ['kernelL', 1], q: ['kernelR', 0.6], Q: ['kernelR', 1] };
interface Kit { every: string[]; /** instead of every other bar's */ odd?: string[]; /** instead of the last bar's */ last?: string[] }
const FOUR = 'k...k...k...k...', BOMBO = 'B.....b.B...b...', GALLOP = 'H.hhH.hhH.hhH.hh', BACK = '....W.......W...', BACK2 = '....W.......W.ww', POPS = '..p....q...p..q.', POPS2 = '.q....p..q....pP', ROLL = 'B...b.b.B.b.TTUU';
const KITS: Record<string, Kit> = {
  soft: { every: ['B.....b.........', '....h.......h...', '..............p.'], odd: ['B.....b.b.......', '....h.......h.hh', '.......q........'], last: ['B.....b.B.b.b.bb', '....h.......h...'] },
  main: { every: [FOUR, BOMBO, BACK, POPS], odd: [FOUR, BOMBO, BACK2, POPS2], last: ['k...k...k.......', ROLL, 'P.q.p.Q.'] },
  full: { every: [FOUR, BOMBO, GALLOP, BACK, POPS], odd: [FOUR, BOMBO, GALLOP, BACK2, POPS2], last: ['k...k...k.......', ROLL, 'H.hhH.hh', 'P.q.p.Q.'] },
};
/** bar by bar, for the parts where players come in one after another */
const INTRO: string[][] = [['p...p.Q.q...p..q'], ['..P.p.q..p..pQ.p', 'B.......B.......'], ['p.Q..P.q.p..Q.pq', 'B.....b.B...b...', '....w.......w...'], ['P.qpQ.pqP.qpQpqp', ROLL, FOUR]];
const PAN: string[][] = [['p.......Q.......', 'B...............'], ['..P.......q.....', 'B.......b.......'], ['p...Q....P....q.', 'B.....b.B.......', FOUR], ['..Q..p..P..q..Q.', 'B.....b.B...b...', FOUR], ['p.Q..P.q.p..Q.pq', BOMBO, FOUR, BACK], ['P.q..Q.p.q..P.qp', BOMBO, FOUR, BACK2], ['PqpQ.pqP.QpqP.qp', BOMBO, FOUR, BACK2, GALLOP], ['PqpQpqPqpQpqPQPQ', 'B.b.B.b.TTUUTTUU', FOUR]];

// ---- who plays what in each part ----------------------------------------------------------------------------------------------------
/** 'siku' = the two zampoñas, taking turns */
interface Voice { i: Pitched | 'siku'; tune: string; v: number; /** a second voice below, from the chord */ under?: Pitched; uv?: number; /** octaves up or down */ oct?: number }
interface Part { ch: string; lead: Voice[]; kit?: string; bars?: string[][]; /** synth chords on the off-beats */ comp?: number; /** synth running through the chord */ arp?: number; /** charango strumming the gallop */ strum?: number; /** strings holding the chord */ pad?: number; bassFrom?: number; bass?: number }
export const PARTS: Record<string, Part> = {
  intro: { ch: 'Em Em D B7', lead: [{ i: 'siku', tune: CALL, v: 0.85 }], bars: INTRO, comp: 0.6, bassFrom: 2 },
  A: { ch: A_CH, lead: [{ i: 'pop', tune: A, v: 1 }], kit: 'main', comp: 0.42 },
  A2: { ch: A_CH, lead: [{ i: 'pop', tune: A, v: 0.95 }, { i: 'siku', tune: A, v: 0.75 }], kit: 'full', strum: 0.8, comp: 0.3 },
  B: { ch: B_CH, lead: [{ i: 'siku', tune: B, v: 1 }], kit: 'main', strum: 0.8, comp: 0.35 },
  B2: { ch: B_CH, lead: [{ i: 'siku', tune: B, v: 0.95 }, { i: 'pop', tune: B, v: 0.55, oct: -1 }, { i: 'quena', tune: B, v: 0.4 }], kit: 'full', strum: 0.8, pad: 0.4 },
  F: { ch: F_CH, lead: [{ i: 'charango', tune: F, v: 1 }], kit: 'main', comp: 0.5 },
  F2: { ch: F_CH, lead: [{ i: 'charango', tune: F, v: 0.85 }, { i: 'pop', tune: F, v: 0.75, under: 'pop', uv: 0.35 }, { i: 'bells', tune: F, v: 0.4 }], kit: 'full', strum: 0.55, pad: 0.35 },
  C: { ch: C_CH, lead: [{ i: 'quena', tune: C, v: 0.95 }], kit: 'soft', arp: 0.5, pad: 0.8, bass: 0.8 },
  C2: { ch: C_CH, lead: [{ i: 'quena', tune: C, v: 1, under: 'sikuR', uv: 0.4 }], kit: 'full', arp: 0.5, strum: 0.75, pad: 0.7 },
  P: { ch: P_CH, lead: [{ i: 'pop', tune: P, v: 1 }], bars: PAN, bassFrom: 2 },
};
/** The intro is heard once; after that LOOP goes round and round (96 bars, 3 minutes 4). */
export const LOOP = ['A', 'A2', 'B', 'F', 'A', 'C', 'C2', 'P', 'B2', 'A2', 'F2', 'C2'];

/** chords of a bar: [first half, second half] */
const chordsOf = (ch: string) => ch.split(' ').map((c) => { const [a, b] = c.split('/'); return [a, b ?? a] as [string, string]; });
/** the lowest note with this pitch class at or above `lo` */
const above = (pc: number, lo: number) => lo + ((((pc - lo) % 12) + 12) % 12);
/** the chord note nearest below a melody note, a third or more down: a second voice that always fits */
export const under = (m: number, pcs: number[]) => { for (let k = m - 3; k > m - 12; k--) if (pcs.includes(((k % 12) + 12) % 12)) return k; return m - 12; };

function partBars(name: string): Bar[] {
  const p = PARTS[name], ch = chordsOf(p.ch), n = ch.length, bars: Bar[] = ch.map(() => ({ notes: [], part: name })), put = (b: number, i: Inst, s: number, m: number, d: number, v: number) => bars[b].notes.push({ i, s, m, d, v });
  const at = (b: number, s: number) => chord(ch[b][s < 8 ? 0 : 1]);
  /** the chord's notes from `lo` up */
  const stack = (b: number, s: number, lo: number, k: number) => { const c = at(b, s), t: number[] = []; for (let m = lo; t.length < k; m++) if (c.pcs.includes(m % 12)) t.push(m); return t; };
  for (const l of p.lead) { let turn = 0; melody(l.tune).forEach((bar, b) => bar.forEach(([s, m, d]) => {
    const i: Pitched = l.i === 'siku' ? (turn++ % 2 ? 'sikuR' : 'sikuL') : l.i, up = 12 * (l.oct ?? 0); put(b, i, s, m + up, d, l.v * (s % 4 === 0 ? 1.06 : 0.94)); if (l.under) put(b, l.under, s, under(m, at(b, s).pcs) + up, d, l.uv ?? 0.5);
  })); }
  for (let b = 0; b < n; b++) {
    const k = p.kit ? KITS[p.kit] : null, rows = p.bars ? p.bars[b] : b === n - 1 ? k!.last! : b % 2 ? k!.odd! : k!.every;
    for (const r of rows) for (let s = 0; s < r.length; s++) if (r[s] !== '.') { const h = HITS[r[s]]; put(b, h[0], s, 0, 1, h[1]); }
    // bass: the root bounces, answers with the fifth, and steps to the next chord
    if (b >= (p.bassFrom ?? 0)) {
      const v = p.bass ?? 1, c = at(b, 0), r = above(c.root, 33), next = above(chord(ch[(b + 1) % n][0]).root, 33), five = r + 7 > 48 ? r - 5 : r + 7;
      put(b, 'bass', 0, r, 3, v); put(b, 'bass', 6, r, 1.6, 0.75 * v); put(b, 'bass', 8, five, 3, 0.92 * v);
      if (next !== r) put(b, 'bass', 12, r, 1.6, 0.8 * v), put(b, 'bass', 14, next + (next > r ? -2 : 2), 1.6, 0.85 * v); else put(b, 'bass', 12, r + 12 > 50 ? r : r + 12, 1.6, 0.8 * v), put(b, 'bass', 14, r, 1.6, 0.75 * v);
    }
    if (p.comp) for (const s of [2, 6, 10, 14]) for (const m of stack(b, s, 59, 3)) put(b, 'pop', s, m, 1, p.comp * (s % 8 === 6 ? 0.9 : 0.75));
    if (p.arp) for (let s = 0; s < 16; s++) if (s % 8 !== 7) put(b, 'pop', s, stack(b, s, 64, 5)[[0, 2, 1, 3, 2, 4, 3, 1][s % 8]], 1, p.arp * (s % 4 === 0 ? 1 : 0.7));
    // charango: long, short-short; down on the beat, up on the last
    if (p.strum) for (const s of [0, 2, 3, 4, 6, 7, 8, 10, 11, 12, 14, 15]) { const t = stack(b, s, 64, 4), g = s % 4 === 0 ? 1 : s % 4 === 2 ? 0.6 : 0.72; if (s % 4 === 3) t.reverse(); t.forEach((m, k) => put(b, 'charango', s + k * 0.1, m, s % 4 === 0 ? 1.6 : 0.9, 0.42 * p.strum! * g)); }
    if (p.pad) for (const m of stack(b, 0, 55, 3)) put(b, 'strings', 0, m, 15.6, p.pad);
  }
  for (const b of bars) b.notes.sort((x, y) => x.s - y.s);
  return bars;
}
export const INTRO_BARS: Bar[] = partBars('intro');
const made = new Map<string, Bar[]>(), part = (n: string) => { let b = made.get(n); if (!b) made.set(n, (b = partBars(n))); return b; };
export const LOOP_BARS: Bar[] = LOOP.flatMap(part);
/** Bar n of the music, counted from the start; it never ends. */
export const barAt = (n: number): Bar => (n < INTRO_BARS.length ? INTRO_BARS[n] : LOOP_BARS[(n - INTRO_BARS.length) % LOOP_BARS.length]);
