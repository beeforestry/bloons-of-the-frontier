// The game's forged sounds: what each one is made of (forge.ts) and how loud it sits in the mix. A new weapon, monster or thing that makes a
// noise gets one line here and a name in src/game/voices.ts, nothing to download. Listen to them all: `npm run sounds` writes one WAV each.
import { Clip } from './forge';

/** seconds, level (0..1 beside the player, like SP_LOUD in Sfx.ts), recipe, how many takes of it (so repeats don't sound copied) */
export type Recipe = readonly [sec: number, level: number, make: (c: Clip) => Clip | void, takes?: number];

// ---- shared pieces -----------------------------------------------------------
const STEEL = [[1, 1, 0.35], [2.76, 0.7, 0.28], [5.4, 0.45, 0.2], [8.93, 0.3, 0.12]] as const, PLATE = [[1, 1, 0.5], [1.58, 0.8, 0.42], [2.24, 0.7, 0.35], [2.92, 0.5, 0.3], [4.1, 0.4, 0.2], [5.6, 0.25, 0.14]] as const,
  GLASS = [[1, 1, 0.4], [2.32, 0.8, 0.3], [4.25, 0.6, 0.22], [6.63, 0.4, 0.15]] as const, WOOD = [[1, 1, 0.09], [2.57, 0.5, 0.06], [4.9, 0.25, 0.035]] as const, BELL = [[0.5, 0.5, 1], [1, 1, 0.9], [1.19, 0.5, 0.7], [1.56, 0.4, 0.5], [2, 0.6, 0.5], [2.66, 0.3, 0.3]] as const;
/** A blow you feel: a falling low note under a dull slap, with a part of it high enough for a phone's speaker. */
const thud = (c: Clip, at: number, vol: number, f: number, dur = 0.22) => c.tone(at, dur, vol * 0.85, { f, to: f * 0.38, bend: 2 }).tone(at, dur * 0.6, vol * 0.4, { f: f * 2.6, to: f * 1.1, w: 'tri', bend: 2 }).hiss(at, dur * 0.5, vol * 0.7, { f: f * 9, to: f * 2 });
/** Wet flesh or acid: a run of little bubbles. */
const wet = (c: Clip, at: number, dur: number, n: number, vol: number, f = 700) => c.grains(at, dur, n, (t) => { const q = f * c.r(0.6, 1.9); c.tone(t, c.r(0.02, 0.055), vol * c.r(0.4, 1), { f: q, to: q * c.r(1.3, 2.2), up: 0.004 }); });
/** Hard little legs or claws on stone. */
const legs = (c: Clip, at: number, dur: number, n: number, vol: number, f = 2600) => c.grains(at, dur, n, (t) => { c.hiss(t, 0.012, vol * c.r(0.4, 1), { p: 'bp', f: f * c.r(0.7, 1.5), q: 4 }); });
/** Stones, earth or splinters coming down. */
const debris = (c: Clip, at: number, dur: number, n: number, vol: number, f = 900) => c.grains(at, dur, n, (t, k) => { c.hiss(t, c.r(0.015, 0.06), vol * (1 - 0.7 * k) * c.r(0.3, 1), { p: 'bp', f: f * c.r(0.5, 2.4), q: 2.2 }); }, 1.5);
/** Air being pushed aside; `f` = how small the thing is. */
const whoosh = (c: Clip, at: number, dur: number, vol: number, f: number, back = 0.5) => c.hiss(at, dur, vol, { p: 'bp', f: f * 0.5, to: f, q: 1.3, up: dur * 0.45, hold: 0.6 }).hiss(at + dur * 0.4, dur * 0.6, vol * 0.6, { p: 'bp', f, to: f * back, q: 1.1, up: 0.01 });
const JAW: [number, number, number][] = [[420, 4, 1], [1150, 6, 0.7], [2600, 7, 0.35]], MAW: [number, number, number][] = [[210, 4, 1], [560, 5, 0.8], [1300, 6, 0.35]], THIN: [number, number, number][] = [[900, 5, 0.8], [2300, 7, 1], [4300, 8, 0.5]];
/** Teeth meeting: a small clack. */
const clack = (c: Clip, at: number, vol: number, f: number) => c.ring(at, vol, f, WOOD, 0.9);
/** Wings or bees: a buzz made of a few that are never quite in tune. */
const buzz = (c: Clip, at: number, dur: number, vol: number, f: number, n = 4, up = 0.05, hold = 0.45) => { for (let i = 0; i < n; i++) c.tone(at + i * 0.004, dur - i * 0.004, vol / Math.sqrt(n), { f: f * c.r(0.9, 1.12), to: f * c.r(0.92, 1.14), w: 'saw', up, hold, vib: [c.r(5, 11), 0.035], am: [c.r(17, 31), 0.35] }); return c; };
const spark = (c: Clip, at: number, dur: number, n: number, vol: number) => c.grains(at, dur, n, (t) => { c.hiss(t, c.r(0.004, 0.02), vol * c.r(0.3, 1), { p: 'hp', f: c.r(2500, 7000) }); });
const roar = (c: Clip, dur: number, f: number, mouth: [number, number, number][], rough = 0.35) => { c.growl(0, dur, 1, { f, to: f * 0.7, mouth, open: 1.7, rough, breath: 0.3, up: dur * 0.18, hold: 0.32, am: [f * 0.31, 0.45] }).growl(0.02, dur * 0.9, 0.6, { f: f * 0.51, to: f * 0.36, mouth: MAW, open: 1.4, rough, breath: 0.2, up: dur * 0.2, hold: 0.32 }).hiss(0.05, dur * 0.9, 0.12, { p: 'bp', f: 900, to: 420, q: 0.8, up: dur * 0.2, hold: 0.4 }).drive(1.6); };

export const BANK = {
  // ---- towers ----------------------------------------------------------------
  shuriken: [0.3, 0.42, (c) => { whoosh(c, 0, 0.13, 0.7, 3600).ring(0.012, 0.3, c.r(2700, 3100), STEEL, 0.3).tone(0, 0.2, 0.1, { f: 1500, to: 900, am: [46, 0.9] }); }, 3],
  glaive: [0.62, 0.45, (c) => { for (let i = 0; i < 5; i++) whoosh(c, i * 0.105, 0.13, 0.8 - i * 0.13, 1500 - i * 110); c.ring(0, 0.12, 1900, STEEL, 0.2); }, 2],
  arcane: [0.5, 0.48, (c) => { c.tone(0, 0.34, 0.4, { f: 520, to: 1250, fm: [1.5, 2.4], up: 0.01, bend: 2 }).tone(0.02, 0.4, 0.18, { f: 1560, to: 2300, vib: [19, 0.03] }).hiss(0, 0.28, 0.35, { p: 'bp', f: 1100, to: 4200, q: 1.6, up: 0.03 }); spark(c, 0.08, 0.35, 14, 0.12); }, 2],
  pea: [0.24, 0.42, (c) => { c.tone(0, 0.09, 0.9, { f: 330, to: 150, up: 0.002 }).hiss(0, 0.03, 0.6, { f: 2600, to: 700 }).tone(0.01, 0.2, 0.16, { f: 880, to: 1180, fm: [2, 0.8] }); }, 3],
  berrygun: [0.26, 0.45, (c) => { thud(c, 0, 0.9, 210, 0.13); c.hiss(0, 0.03, 0.5, { p: 'bp', f: 1900, q: 1.5 }); wet(c, 0.04, 0.12, 4, 0.25, 520); }, 3],
  seedgun: [0.12, 0.34, (c) => { c.hiss(0, 0.05, 0.9, { p: 'bp', f: c.r(1500, 1900), to: 900, q: 1.4 }).tone(0, 0.05, 0.5, { f: 260, to: 140 }).ring(0.004, 0.18, 1250, WOOD, 0.2); }, 4],
  mortar: [0.75, 0.75, (c) => { c.tone(0, 0.32, 1, { f: 150, to: 62, bend: 2 }).hiss(0, 0.05, 0.6, { f: 2400, to: 500 }).ring(0.004, 0.25, 240, PLATE, 0).hiss(0.05, 0.6, 0.3, { p: 'bp', f: 700, to: 1700, q: 0.9, up: 0.12, am: [23, 0.4] }); }, 2],
  star: [0.8, 0.42, (c) => { const f = c.r(1180, 1250); for (const [t, m] of [[0, 1], [0.05, 1.5], [0.1, 2.0]]) c.ring(t, 0.45, f * m, BELL, 0.05); c.hiss(0, 0.3, 0.12, { p: 'hp', f: 5000, up: 0.04 }); }, 2],
  frost: [0.6, 0.42, (c) => { c.hiss(0, 0.36, 0.5, { p: 'bp', f: 5200, to: 2200, q: 1.1, up: 0.02 }); c.grains(0.02, 0.35, 9, (t) => { c.ring(t, c.r(0.1, 0.35), c.r(2200, 4200), GLASS, 0.3); }); }, 2],
  glue: [0.46, 0.44, (c) => { c.tone(0, 0.12, 0.8, { f: 170, to: 420, up: 0.01 }).hiss(0, 0.14, 0.4, { f: 900, to: 2400, up: 0.02 }); wet(c, 0.08, 0.3, 9, 0.4, 420); }, 3],
  sunray: [0.4, 0.38, (c) => { c.tone(0, 0.34, 0.4, { f: 660, to: 990, up: 0.03, fm: [1, 1.2] }).tone(0, 0.36, 0.3, { f: 1320, to: 1980, up: 0.05, vib: [12, 0.01] }).hiss(0, 0.3, 0.14, { p: 'hp', f: 3500, up: 0.05 }); }, 2],
  bee: [0.4, 0.3, (c) => { buzz(c, 0, 0.36, 0.7, c.r(215, 250), 2, 0.04, 0.7).tone(0, 0.36, 0.16, { f: 460, to: 520, w: 'saw', up: 0.05, vib: [13, 0.05] }); }, 4],
  flak: [0.55, 0.8, (c) => { for (const t of [0, 0.095]) { c.hiss(t, 0.035, 0.9, { f: 7500, to: 1500 }); thud(c, t, 0.9, 150, 0.2); } c.hiss(0.05, 0.45, 0.2, { f: 1100, to: 260 }).ring(0.1, 0.12, 520, PLATE, 0); }, 3],
  mg: [0.13, 0.42, (c) => { c.hiss(0, 0.03, 1.5, { f: 7500, to: 2200 }).tone(0, 0.06, 0.5, { f: 230, to: 90 }).hiss(0.012, 0.1, 0.16, { f: 1300, to: 400 }); }, 4],
  gauss: [0.3, 0.6, (c) => { c.tone(0, 0.13, 0.5, { f: 2600, to: 320, w: 'saw', bend: 2 }).hiss(0, 0.03, 0.8, { p: 'hp', f: 2400 }); thud(c, 0, 0.7, 165, 0.12); spark(c, 0.02, 0.18, 9, 0.25); }, 3],
  missile: [1.35, 0.85, (c) => { c.hiss(0, 0.07, 0.8, { f: 5200, to: 900 }); thud(c, 0, 0.8, 95, 0.3); c.hiss(0.02, 1.3, 0.75, { p: 'bp', f: 520, to: 2300, q: 0.7, up: 0.09, hold: 0.55, am: [31, 0.25] }).hiss(0.02, 1.2, 0.5, { f: 260, to: 520, up: 0.06, hold: 0.5 }); }, 2],
  satlink: [1.5, 0.6, (c) => { for (const [i, f] of [1175, 1568, 1175, 2093].entries()) c.tone(i * 0.085, 0.07, 0.4, { f, w: 'sq', hold: 0.4 }); c.tone(0.36, 1.05, 0.35, { f: 3200, to: 300, up: 0.3, bend: 0.6, fm: [0.5, 1.6] }).hiss(0.36, 1.05, 0.3, { p: 'bp', f: 3800, to: 500, q: 1.4, up: 0.35 }); }],
  beacon: [0.55, 0.3, (c) => { c.tone(0, 0.5, 0.5, { f: 196, up: 0.12, hold: 0.45, am: [38, 0.35] }).tone(0, 0.5, 0.3, { f: 588, up: 0.12, hold: 0.45, vib: [7, 0.006] }).hiss(0, 0.5, 0.12, { p: 'bp', f: 2600, q: 3, up: 0.1 }); }, 2],
  chomp: [0.5, 0.62, (c) => { c.growl(0, 0.16, 0.5, { f: 95, to: 150, mouth: MAW, open: 1.6, up: 0.05 }); clack(c, 0.13, 1, 420); thud(c, 0.13, 0.7, 170, 0.12); debris(c, 0.15, 0.2, 9, 0.5, 1500); wet(c, 0.2, 0.25, 7, 0.25, 380); }, 3],
  tesla: [0.36, 0.52, (c) => { c.hiss(0, 0.02, 1, { p: 'hp', f: 3000 }); spark(c, 0, 0.26, 30, 0.6); c.tone(0, 0.3, 0.45, { f: 120, w: 'saw', am: [61, 0.9], fm: [7.1, 4] }).tone(0, 0.1, 0.3, { f: 2900, to: 700, w: 'sq' }); }, 3],
  obelisk: [0.95, 0.65, (c) => { c.tone(0, 0.8, 0.7, { f: 74, to: 52, up: 0.02 }).ring(0, 0.4, 311, BELL, 0).tone(0, 0.6, 0.3, { f: 440, to: 880, fm: [1.41, 3], up: 0.02, bend: 2 }).hiss(0, 0.5, 0.25, { p: 'bp', f: 700, to: 2600, q: 1.2, up: 0.05 }); }, 2],
  spore: [0.5, 0.36, (c) => { c.hiss(0, 0.4, 0.6, { f: 1700, to: 500, up: 0.05 }).tone(0, 0.42, 0.25, { f: 520, to: 340, vib: [6, 0.08], up: 0.05 }).tone(0.06, 0.4, 0.18, { f: 780, to: 1010, vib: [8, 0.06], up: 0.08 }); }, 2],
  lasersweep: [1.5, 0.7, (c) => { c.tone(0, 1.4, 0.4, { f: 210, to: 330, w: 'saw', up: 0.08, hold: 0.25, am: [47, 0.5] }).tone(0, 1.4, 0.3, { f: 1250, to: 2100, up: 0.1, hold: 0.25, fm: [0.5, 1.4], vib: [9, 0.02] }).hiss(0, 1.4, 0.3, { p: 'bp', f: 2400, to: 4200, q: 1.5, up: 0.1, hold: 0.25 }); }],
  nukeup: [2.4, 1, (c) => { c.hiss(0, 0.12, 0.8, { f: 4200, to: 500 }); thud(c, 0, 1, 62, 0.6); c.hiss(0.03, 2.35, 0.8, { f: 360, to: 1300, up: 0.25, hold: 0.45, am: [27, 0.3] }).hiss(0.03, 2.35, 0.4, { p: 'bp', f: 900, to: 2900, q: 0.8, up: 0.3, hold: 0.4 }).tone(0, 2.2, 0.3, { f: 46, to: 38, up: 0.1, hold: 0.4 }); }],
  nukefall: [1.25, 0.5, (c) => { c.tone(0, 1.2, 0.5, { f: 1900, to: 520, up: 0.35, hold: 0.25, vib: [6, 0.006] }).hiss(0, 1.2, 0.35, { p: 'bp', f: 2400, to: 800, q: 2, up: 0.5, hold: 0.25 }); }],
  nuke: [4.2, 1, (c) => { c.hiss(0, 0.16, 1, { f: 9000, to: 900 }); thud(c, 0, 1.2, 60, 1.2); c.hiss(0.03, 3.8, 0.9, { f: 620, to: 90, up: 0.05, hold: 0.75, am: [5.3, 0.35] }).tone(0.02, 3, 0.7, { f: 41, to: 26, up: 0.04, hold: 0.6 }).hiss(0.35, 3.4, 0.4, { f: 240, to: 1100, up: 0.9, hold: 0.45, am: [3.1, 0.3] }); debris(c, 0.7, 2.6, 46, 0.35, 600); c.drive(1.7); }],
  powerdown: [0.95, 0.5, (c) => { c.tone(0, 0.85, 0.5, { f: 420, to: 48, w: 'saw', hold: 0.6, bend: 0.8 }).ring(0, 0.4, 330, PLATE); spark(c, 0.05, 0.7, 16, 0.35); }],
  powerup: [0.62, 0.42, (c) => { c.tone(0, 0.5, 0.35, { f: 90, to: 440, w: 'saw', up: 0.05, hold: 0.5 }).ring(0.42, 0.35, 1320, BELL, 0.1); clack(c, 0, 0.5, 700); }],
  // ---- troops ----------------------------------------------------------------
  blade: [0.4, 0.5, (c) => { whoosh(c, 0, 0.14, 0.8, 2600); c.ring(0.09, 0.45, c.r(1500, 1800), STEEL, 0.5).hiss(0.09, 0.1, 0.8, { f: 2600, to: 500 }); thud(c, 0.09, 0.5, 170, 0.09); }, 3],
  hammer: [0.6, 0.72, (c) => { whoosh(c, 0, 0.17, 0.5, 900); thud(c, 0.12, 1.1, 105, 0.26); c.ring(0.12, 0.5, c.r(360, 400), PLATE, 0.5); debris(c, 0.14, 0.3, 9, 0.3, 800); }, 3],
  holyhammer: [0.95, 0.75, (c) => { whoosh(c, 0, 0.17, 0.5, 900); thud(c, 0.12, 1, 100, 0.28); c.ring(0.12, 0.4, 380, PLATE, 0.5).ring(0.13, 0.4, 660, BELL, 0).ring(0.15, 0.25, 990, BELL, 0); }, 2],
  elfarrow: [0.5, 0.42, (c) => { c.tone(0, 0.13, 0.7, { f: 190, to: 95, w: 'tri' }).hiss(0.015, 0.18, 0.5, { p: 'bp', f: 3000, to: 1700, q: 3 }).ring(0.02, 0.18, 1760, BELL, 0).tone(0.02, 0.35, 0.1, { f: 2640, to: 3500, vib: [14, 0.02] }); }, 2],
  rocketgun: [0.6, 0.72, (c) => { c.hiss(0, 0.03, 0.8, { f: 6000, to: 1500 }); thud(c, 0, 0.7, 140, 0.15); c.hiss(0.02, 0.5, 0.7, { p: 'bp', f: 800, to: 2600, q: 0.8, up: 0.03 }); }, 2],
  // the Anti-Tank Trooper: a crack, a deep bark and its echo, flatter and heavier than the rifle, with the bolt clattering behind it; a rocket out of its tube, one of six; the launcher loaded and locked; one gun down, the other up
  // (the AK is noise from end to end: a struck note under it, however quiet, rings on between shots and ten a second of those are bells. tests/sounds_unit.ts holds every gun to that)
  ak: [0.5, 0.74, (c) => { const j = c.r(0.92, 1.08); c.hiss(0, 0.014, 1.5, { p: 'hp', f: 1700, up: 0.0003 }).hiss(0, 0.06, 1.7, { f: 7200 * j, to: 850, up: 0.0003 }).hiss(0, 0.13, 1.5, { p: 'bp', f: 560 * j, to: 210, q: 0.8, up: 0.0005 }).tone(0, 0.1, 0.9, { f: 152 * j, to: 46, bend: 2, up: 0.0008 }).drive(1.6);
    c.hiss(0.012, 0.46, 0.26, { f: 1900 * j, to: 240, up: 0.01, hold: 0.85 }).hiss(0.052, 0.012, 0.14, { p: 'bp', f: 2700, q: 1 }).hiss(0.08, 0.014, 0.12, { p: 'bp', f: 1700, q: 1 }); }, 6],
  rocket: [0.9, 0.78, (c) => { c.hiss(0, 0.05, 1, { f: 5600, to: 1100 }); thud(c, 0, 0.9, 112, 0.22); c.hiss(0.02, 0.82, 0.7, { p: 'bp', f: 620 * c.r(0.92, 1.08), to: 2500, q: 0.75, up: 0.03, hold: 0.3, am: [34, 0.25] }).hiss(0.02, 0.6, 0.35, { f: 300, to: 620, up: 0.03 }); }, 4],
  tubes: [0.5, 0.44, (c) => { clack(c, 0, 0.8, 900); c.hiss(0.02, 0.12, 0.4, { p: 'bp', f: 900, to: 1700, q: 2, up: 0.03 }); clack(c, 0.16, 1.1, 640); thud(c, 0.16, 0.6, 180, 0.07); c.ring(0.165, 0.4, 520, PLATE, 0.4).tone(0.3, 0.09, 0.22, { f: 1320, up: 0.004, hold: 0.5 }); }],
  swap: [0.36, 0.42, (c) => { whoosh(c, 0, 0.16, 0.5, 1100); clack(c, 0.17, 0.9, 760); thud(c, 0.17, 0.45, 190, 0.06); c.ring(0.175, 0.25, 980, STEEL, 0.4); }, 2],
  aegis: [0.34, 0.45, (c) => { c.tone(0, 0.3, 0.45, { f: 880, to: 700, w: 'saw', up: 0.006, am: [73, 0.6] }).tone(0, 0.3, 0.4, { f: 1760, to: 1400, fm: [0.5, 2] }).hiss(0, 0.25, 0.25, { p: 'bp', f: 5200, to: 3000, q: 2 }); thud(c, 0, 0.35, 150, 0.1); }, 2],
  grenade: [0.6, 0.75, (c) => { c.hiss(0, 0.06, 1, { f: 6500, to: 900 }); thud(c, 0, 1.1, 110, 0.32); c.hiss(0.02, 0.5, 0.45, { f: 900, to: 180 }); debris(c, 0.08, 0.4, 12, 0.3, 900); }, 2],
  mend: [0.5, 0.36, (c) => { const f = c.r(900, 1150); for (const [t, v] of [[0, 0.8], [0.17, 1], [0.33, 0.7]]) { c.ring(t, v, f * c.r(0.97, 1.03), STEEL, 0.6).ring(t, v * 0.6, 420, WOOD, 0); } }, 3],
  pod: [1.1, 0.95, (c) => { c.hiss(0, 0.35, 0.5, { p: 'bp', f: 2600, to: 600, q: 0.9, up: 0.28 }); thud(c, 0.32, 1.2, 82, 0.4); c.ring(0.32, 0.5, 190, PLATE, 0.6).hiss(0.34, 0.4, 0.4, { f: 1200, to: 200 }).hiss(0.7, 0.36, 0.35, { p: 'hp', f: 3000, up: 0.03 }); debris(c, 0.36, 0.5, 14, 0.3); }],
  down: [0.5, 0.42, (c) => { thud(c, 0.02, 0.8, 95, 0.16); thud(c, 0.16, 0.6, 80, 0.18); c.hiss(0, 0.3, 0.3, { p: 'bp', f: 1300, to: 500, q: 0.8, up: 0.03 }).ring(0.15, 0.12, 900, STEEL, 0.2); }, 2],
  magout: [0.24, 0.42, (c) => { clack(c, 0, 0.8, 1500); c.hiss(0.02, 0.1, 0.4, { p: 'bp', f: 2600, to: 1500, q: 2, up: 0.02 }).ring(0.1, 0.3, 720, STEEL, 0.4); }],
  magin: [0.26, 0.48, (c) => { c.hiss(0, 0.07, 0.35, { p: 'bp', f: 1500, to: 2800, q: 2, up: 0.03 }); clack(c, 0.075, 1.1, 820); thud(c, 0.075, 0.5, 210, 0.06); c.ring(0.078, 0.3, 1300, STEEL, 0.4); }],
  bolt: [0.28, 0.46, (c) => { clack(c, 0, 0.7, 1900); c.hiss(0.01, 0.07, 0.4, { p: 'bp', f: 3200, to: 2100, q: 2.5, up: 0.02 }); clack(c, 0.11, 1, 1250); c.ring(0.11, 0.35, 1900, STEEL, 0.5); }],
  // ---- the hive: attacks (src/game/acts.ts) ------------------------------------
  h_bite: [0.2, 0.42, (c) => { clack(c, 0.02, 0.9, c.r(1500, 1900)); clack(c, 0.045, 0.6, 2300); c.growl(0, 0.14, 0.35, { f: 310, to: 220, mouth: THIN, breath: 0.5, up: 0.01 }); wet(c, 0.05, 0.1, 3, 0.25, 900); }, 4],
  h_claws: [0.34, 0.52, (c) => { for (const t of [0, 0.1]) { whoosh(c, t, 0.1, 0.7, 3000); c.hiss(t + 0.05, 0.09, 0.8, { p: 'bp', f: 3400, to: 1400, q: 1.6 }); } c.growl(0, 0.3, 0.4, { f: 190, to: 150, mouth: JAW, breath: 0.5 }); }, 3],
  h_gore: [0.45, 0.65, (c) => { c.growl(0, 0.24, 0.7, { f: 88, to: 120, mouth: MAW, open: 1.5 }); thud(c, 0.12, 1, 120, 0.2); clack(c, 0.12, 0.8, 520); debris(c, 0.14, 0.22, 8, 0.4, 1300); }, 3],
  h_punch: [0.3, 0.55, (c) => { whoosh(c, 0, 0.13, 0.5, 1300); thud(c, 0.08, 1, 145, 0.14); c.hiss(0.08, 0.05, 0.6, { p: 'bp', f: 1700, q: 1 }).ring(0.085, 0.14, 640, STEEL, 0.1); }, 2],
  h_arms: [0.5, 0.6, (c) => { whoosh(c, 0, 0.2, 0.7, 1700); c.hiss(0.16, 0.03, 1, { p: 'hp', f: 1800 }); thud(c, 0.16, 0.8, 130, 0.14); c.grains(0.02, 0.4, 9, (t) => { c.ring(t, c.r(0.15, 0.4), c.r(380, 800), WOOD, 0.4); }); }, 3],
  h_maul: [0.75, 0.85, (c) => { c.growl(0, 0.4, 0.8, { f: 62, to: 84, mouth: MAW, open: 1.6, rough: 0.35 }); thud(c, 0.2, 1.2, 84, 0.34); c.hiss(0.2, 0.25, 0.6, { f: 1600, to: 260 }); wet(c, 0.24, 0.35, 10, 0.3, 360); }, 2],
  h_stab: [0.5, 0.78, (c) => { c.tone(0, 0.16, 0.25, { f: 130, to: 340, w: 'saw', up: 0.04 }).ring(0.14, 0.8, 310, PLATE, 0.8); thud(c, 0.14, 1, 110, 0.2); debris(c, 0.17, 0.25, 9, 0.35, 1100); }, 2],
  h_club: [0.8, 0.9, (c) => { whoosh(c, 0, 0.26, 0.6, 520); thud(c, 0.2, 1.3, 74, 0.42); c.hiss(0.2, 0.3, 0.6, { f: 1300, to: 180 }); debris(c, 0.24, 0.45, 18, 0.35, 700); c.growl(0, 0.32, 0.4, { f: 58, to: 70, mouth: MAW, rough: 0.5 }); }, 2],
  h_feed: [0.55, 0.6, (c) => { clack(c, 0, 0.8, 900); clack(c, 0.06, 0.7, 1050); c.growl(0.02, 0.45, 0.5, { f: 230, to: 160, mouth: THIN, breath: 0.6, am: [26, 0.7] }); wet(c, 0.1, 0.4, 12, 0.35, 480); }, 2],
  h_fangs: [0.45, 0.58, (c) => { c.hiss(0, 0.2, 0.4, { p: 'bp', f: 1900, to: 3400, q: 1.2, up: 0.1 }); clack(c, 0.15, 1, 760); thud(c, 0.15, 0.6, 150, 0.12); wet(c, 0.17, 0.25, 9, 0.35, 420); }, 3],
  h_bomb: [0.75, 0.4, (c) => { clack(c, 0, 0.8, 480); c.tone(0.04, 0.68, 0.5, { f: 1500, to: 620, up: 0.08, hold: 0.35, vib: [7, 0.008] }); }, 2],
  h_skitter: [0.65, 0.42, (c) => { legs(c, 0, 0.6, 30, 0.8, 2800); c.growl(0, 0.4, 0.3, { f: 420, to: 520, mouth: THIN, breath: 0.4, am: [31, 0.8] }); }, 2],
  h_pounce: [0.6, 0.6, (c) => { c.growl(0, 0.42, 0.9, { f: 170, to: 290, mouth: JAW, open: 1.9, breath: 0.45, rough: 0.3, up: 0.06 }); whoosh(c, 0.12, 0.4, 0.6, 1400); }, 2],
  // t269 the Boulder Armadillo: he curls up and is off like a millstone, somebody is bowled over, he hits something that stands firm; and his voice
  h_curl: [1.5, 0.75, (c) => { c.growl(0, 0.3, 0.6, { f: 130, to: 95, mouth: JAW, breath: 0.4 }); for (let i = 0; i < 6; i++) clack(c, 0.08 + i * 0.075, 0.55 - i * 0.03, 430 - i * 28); for (let i = 0; i < 9; i++) { thud(c, 0.62 + i * 0.09, 0.4 + 0.05 * i, 84 + i * 3, 0.11); debris(c, 0.64 + i * 0.09, 0.07, 2, 0.2, 800); } }, 2],
  // t300 the Changa: both spades into the dirt, again and again; the ground grumbling over it; and the burst when it comes through
  h_burrow: [1.05, 0.6, (c) => { for (let i = 0; i < 6; i++) { thud(c, i * 0.15, 0.6 - i * 0.05, 120 - i * 7, 0.12); debris(c, i * 0.15 + 0.02, 0.16, 9, 0.5 - i * 0.05, 1100 - i * 90); } c.hiss(0.1, 0.9, 0.3, { f: 900, to: 260, up: 0.2, hold: 0.4 }); }, 2],
  h_rumble: [0.95, 0.62, (c) => { c.hiss(0, 0.9, 0.9, { f: 130, to: 260, up: 0.25, hold: 0.45, am: [17, 0.5] }).tone(0, 0.9, 0.6, { f: 44, to: 62, up: 0.2, hold: 0.5, am: [13, 0.4] }); debris(c, 0.1, 0.8, 16, 0.35, 700); }, 2],
  h_dirt: [0.9, 0.85, (c) => { thud(c, 0, 1, 84, 0.34); c.hiss(0, 0.24, 0.9, { f: 2200, to: 320 }); debris(c, 0.02, 0.5, 24, 0.6, 900); debris(c, 0.3, 0.5, 12, 0.35, 600); }, 2],
  h_bowl: [0.4, 0.7, (c) => { thud(c, 0, 1, 130, 0.2); clack(c, 0.012, 0.7, 380); clack(c, 0.09, 0.35, 520); debris(c, 0.05, 0.2, 7, 0.3, 1100); }, 3],
  h_crash: [0.9, 0.9, (c) => { thud(c, 0, 1, 92, 0.34); clack(c, 0.006, 0.9, 300); clack(c, 0.05, 0.6, 410); c.ring(0.01, 0.25, 210, PLATE, 0.2); debris(c, 0.05, 0.6, 18, 0.45, 800); c.growl(0.32, 0.4, 0.3, { f: 170, to: 120, mouth: JAW, breath: 0.5 }); }, 2],
  // t289 the Chupacabra: he crouches and hisses through his teeth, he springs, he drinks; and his voice, a dry chitter in the throat with a thin whine over it
  h_chuhiss: [0.95, 0.62, (c) => { c.hiss(0, 0.85, 0.7, { p: 'bp', f: 2300, to: 4600, q: 1.3, up: 0.3, hold: 0.4, am: [27, 0.35] }).growl(0, 0.8, 0.55, { f: 120, to: 215, mouth: JAW, open: 1.3, breath: 0.7, rough: 0.35, up: 0.3, hold: 0.35, am: [22, 0.6] }); for (let i = 0; i < 4; i++) clack(c, 0.1 + i * 0.13, 0.3, 1500 + i * 120); }, 2],
  h_chuleap: [0.7, 0.72, (c) => { c.growl(0, 0.5, 1, { f: 250, to: 520, mouth: THIN, open: 1.8, breath: 0.45, rough: 0.35, up: 0.04, hold: 0.3 }).growl(0.01, 0.4, 0.6, { f: 125, to: 190, mouth: JAW, open: 1.6, rough: 0.35, up: 0.04 }); thud(c, 0, 0.5, 120, 0.12); whoosh(c, 0.06, 0.45, 0.6, 1500); }, 2],
  h_drink: [0.5, 0.5, (c) => { wet(c, 0, 0.16, 5, 0.5, 300); c.tone(0.14, 0.14, 0.7, { f: 120, to: 300, up: 0.02, bend: 2 }).hiss(0.02, 0.14, 0.3, { p: 'bp', f: 900, to: 1700, q: 2.5, up: 0.05 }); wet(c, 0.22, 0.2, 6, 0.4, 380); c.growl(0.26, 0.2, 0.3, { f: 110, to: 92, mouth: JAW, breath: 0.5, am: [25, 0.6] }); }, 3],
  h_charge: [1.15, 0.8, (c) => { c.growl(0, 0.6, 0.9, { f: 92, to: 128, mouth: MAW, open: 1.8, rough: 0.35, up: 0.08 }); for (let i = 0; i < 6; i++) { thud(c, 0.22 + i * 0.145, 0.75, 96, 0.13); debris(c, 0.24 + i * 0.145, 0.09, 3, 0.25, 1000); } }, 2],
  h_lay: [0.75, 0.48, (c) => { c.growl(0, 0.35, 0.4, { f: 105, to: 80, mouth: MAW, breath: 0.3 }).tone(0.2, 0.2, 0.7, { f: 130, to: 360, up: 0.03 }); wet(c, 0.18, 0.5, 14, 0.45, 340); }, 2],
  h_hatch: [0.95, 0.6, (c) => { debris(c, 0, 0.3, 14, 0.5, 2100); wet(c, 0.1, 0.5, 14, 0.4, 480); c.grains(0.3, 0.5, 5, (t) => { c.growl(t, 0.13, 0.5, { f: c.r(420, 620), to: c.r(500, 800), mouth: THIN, breath: 0.3 }); }); }, 2],
  h_smoke: [1.1, 0.45, (c) => { clack(c, 0, 0.6, 640); c.hiss(0.02, 1.05, 0.8, { p: 'bp', f: 2600, to: 900, q: 0.7, up: 0.05, hold: 0.6 }).hiss(0.02, 0.9, 0.3, { f: 420, to: 200, up: 0.1, hold: 0.6 }); }],
  h_mend: [1.25, 0.6, (c) => { c.tone(0, 1.1, 0.42, { f: 196, to: 294, up: 0.12, hold: 0.35, vib: [5.5, 0.01] }).tone(0.05, 1.05, 0.26, { f: 392, to: 588, fm: [1, 0.6], up: 0.16, hold: 0.3 }); for (const [t, m] of [[0.06, 1], [0.2, 1.5], [0.36, 2]]) c.ring(t, 0.22, c.r(585, 600) * m, BELL, 0.05); wet(c, 0, 0.55, 14, 0.34, 420); c.hiss(0, 1, 0.16, { p: 'bp', f: 700, to: 2400, q: 0.9, up: 0.25, hold: 0.4 }); }, 2],
  h_bees: [1.3, 0.5, (c) => { buzz(c, 0, 1.25, 0.9, 225, 7, 0.12, 0.45).hiss(0, 1.2, 0.08, { p: 'bp', f: 3200, q: 2, up: 0.2, am: [29, 0.7], hold: 0.5 }); }, 2],
  h_wall: [1.2, 0.62, (c) => { c.hiss(0, 1.1, 0.35, { f: 420, to: 900, up: 0.3, hold: 0.5, am: [9, 0.6] }); c.grains(0, 1, 26, (t) => { c.ring(t, c.r(0.2, 0.7), c.r(260, 900), WOOD, 0.5); }); debris(c, 0.1, 0.9, 20, 0.3, 700); }, 2],
  h_road: [1.4, 0.55, (c) => { c.hiss(0, 1.3, 0.5, { f: 260, to: 520, up: 0.25, hold: 0.5, am: [13, 0.5] }); c.grains(0, 1.2, 20, (t) => { c.ring(t, c.r(0.2, 0.5), c.r(200, 620), WOOD, 0.4); }); }],
  h_acid: [1.1, 0.72, (c) => { c.growl(0, 0.45, 0.8, { f: 74, to: 108, mouth: MAW, open: 1.9, rough: 0.4, breath: 0.4 }); wet(c, 0.15, 0.4, 16, 0.45, 420); c.hiss(0.3, 0.78, 0.5, { p: 'hp', f: 2600, up: 0.08, hold: 0.7 }); }, 2],
  h_spit: [0.42, 0.45, (c) => { c.growl(0, 0.16, 0.6, { f: 260, to: 420, mouth: JAW, breath: 0.6, up: 0.02 }).tone(0.07, 0.14, 0.4, { f: 300, to: 780, up: 0.01 }); wet(c, 0.08, 0.3, 8, 0.4, 620); }, 3],
  h_splash: [0.65, 0.5, (c) => { c.hiss(0, 0.09, 0.9, { f: 1800, to: 500 }); wet(c, 0, 0.25, 10, 0.5, 460); c.hiss(0.05, 0.58, 0.5, { p: 'hp', f: 2800, up: 0.04, hold: 0.8 }); }, 3],
  h_rain: [1.7, 0.7, (c) => { c.growl(0, 0.7, 0.8, { f: 64, to: 96, mouth: MAW, open: 2, rough: 0.4, breath: 0.4 }); c.hiss(0.4, 1.2, 0.4, { p: 'bp', f: 1700, to: 3600, q: 0.8, up: 0.5, hold: 0.45 }); wet(c, 0.5, 1.1, 26, 0.3, 600); }],
  h_laser: [0.9, 0.8, (c) => { c.tone(0, 0.8, 0.5, { f: 150, to: 95, w: 'saw', up: 0.01, hold: 0.55, am: [53, 0.6] }).tone(0, 0.7, 0.4, { f: 1500, to: 380, fm: [0.5, 2.4], up: 0.005 }).hiss(0, 0.8, 0.45, { p: 'bp', f: 3600, to: 1100, q: 1, hold: 0.6 }); spark(c, 0.1, 0.7, 24, 0.3); }],
  h_sweep: [1.4, 0.75, (c) => { c.tone(0, 1.3, 0.5, { f: 110, to: 190, w: 'saw', up: 0.1, hold: 0.3, am: [44, 0.6] }).tone(0, 1.3, 0.35, { f: 700, to: 1500, fm: [0.5, 2], up: 0.1, hold: 0.3 }).hiss(0, 1.3, 0.4, { p: 'bp', f: 1900, to: 3900, q: 1.1, up: 0.1, hold: 0.3 }); }],
  h_flame: [2, 1, (c) => { c.hiss(0, 1.9, 0.9, { f: 420, to: 1500, up: 0.12, hold: 0.55 }).hiss(0, 1.8, 0.7, { p: 'bp', f: 180, to: 320, q: 0.8, up: 0.1, hold: 0.6 }); for (let i = 0; i < 12; i++) c.hiss(0.1 + i * 0.14, 0.09, 0.35, { p: 'bp', f: 900 + (i % 5) * 420, q: 1.4 }); c.drive(1.3); }, 2],
  h_smash: [1.15, 1, (c) => { thud(c, 0, 1.4, 62, 0.65); c.hiss(0, 0.06, 0.8, { f: 3600, to: 600 }).hiss(0.02, 0.7, 0.7, { f: 760, to: 120 }); debris(c, 0.08, 0.95, 34, 0.42, 620); c.drive(1.4); }, 2],
  h_throw: [1.35, 0.72, (c) => { debris(c, 0, 0.4, 14, 0.35, 700); c.growl(0.15, 0.85, 0.9, { f: 62, to: 108, mouth: MAW, open: 1.8, rough: 0.45, up: 0.45 }); whoosh(c, 0.72, 0.5, 0.9, 620); }, 2],
  h_split: [1.3, 0.95, (c) => { c.hiss(0, 0.05, 0.8, { p: 'hp', f: 900 }); for (let i = 0; i < 7; i++) { thud(c, i * 0.12, 0.9 - i * 0.06, 84 - i * 3, 0.24); c.ring(i * 0.12, 0.35, c.r(180, 300), WOOD, 0.6); } debris(c, 0.05, 1.2, 40, 0.4, 700); }],
  h_rings: [1.6, 1, (c) => { for (let i = 0; i < 4; i++) { thud(c, i * 0.35, 1.2 - i * 0.12, 58, 0.4); c.hiss(i * 0.35, 0.34, 0.55, { f: 700, to: 140 }); } debris(c, 0.1, 1.4, 34, 0.35, 560); }],
  h_web: [0.5, 0.55, (c) => { c.growl(0, 0.12, 0.4, { f: 240, to: 330, mouth: THIN, breath: 0.6, up: 0.01 }).hiss(0.03, 0.35, 0.7, { p: 'bp', f: 1100, to: 4600, q: 2.2, up: 0.02 }).tone(0.03, 0.32, 0.25, { f: 340, to: 1500, up: 0.02, vib: [33, 0.05] }); }, 2],
  h_storm: [1.5, 0.75, (c) => { roar(c, 1.0, 180, THIN, 0.3); for (let i = 0; i < 8; i++) c.hiss(0.35 + i * 0.1, 0.22, 0.4, { p: 'bp', f: 1200, to: 4400, q: 2.2, up: 0.02 }); }],
  h_lash: [1, 0.95, (c) => { for (let i = 0; i < 3; i++) { whoosh(c, i * 0.11, 0.2, 0.6, 1100); c.hiss(0.18 + i * 0.12, 0.025, 1, { p: 'hp', f: 1500 }); thud(c, 0.18 + i * 0.12, 1.1, 82, 0.32); } debris(c, 0.25, 0.65, 24, 0.4, 700); wet(c, 0.3, 0.5, 12, 0.3, 360); }],
  h_shed: [0.9, 0.6, (c) => { c.hiss(0, 0.28, 0.6, { p: 'bp', f: 900, to: 2300, q: 1.2, up: 0.1, am: [37, 0.8] }); wet(c, 0.12, 0.7, 26, 0.5, 400); c.growl(0, 0.5, 0.5, { f: 90, to: 70, mouth: MAW, rough: 0.4 }); }],
  h_erupt: [1.4, 0.95, (c) => { c.hiss(0, 0.5, 0.5, { f: 180, to: 420, up: 0.35 }); for (let i = 0; i < 6; i++) thud(c, 0.3 + i * 0.13, 1, c.r(70, 95), 0.26); debris(c, 0.3, 1.05, 46, 0.45, 640); wet(c, 0.4, 0.9, 18, 0.25, 380); }],
  h_carpet: [1.5, 0.45, (c) => { for (let i = 0; i < 4; i++) { clack(c, i * 0.2, 0.7, 460); c.tone(i * 0.2 + 0.03, 0.7, 0.35, { f: 1500 - i * 90, to: 600, up: 0.08, hold: 0.35, vib: [7, 0.008] }); } }],
  h_drop: [0.95, 0.55, (c) => { c.ring(0, 0.6, 260, PLATE, 0.6).tone(0, 0.4, 0.25, { f: 190, to: 110, w: 'saw', up: 0.03 }); c.grains(0.3, 0.55, 6, (t) => { c.growl(t, 0.12, 0.5, { f: c.r(420, 620), to: c.r(520, 800), mouth: THIN }); }); }],
  h_bombs: [1.7, 0.5, (c) => { for (let i = 0; i < 9; i++) { clack(c, i * 0.09, 0.5, 460); c.tone(i * 0.09 + 0.03, 0.75, 0.22, { f: 1600 - i * 60, to: 620, up: 0.08, hold: 0.35 }); } }],
  h_ram: [0.75, 0.9, (c) => { thud(c, 0, 1.1, 88, 0.34); c.ring(0, 0.6, 170, PLATE, 0.8).tone(0.03, 0.5, 0.4, { f: 210, to: 90, vib: [17, 0.12] }); debris(c, 0.05, 0.45, 12, 0.3, 1000); }],
  h_lance: [0.42, 0.62, (c) => { c.tone(0, 0.16, 0.35, { f: 420, to: 1900, w: 'saw', up: 0.05 }); spark(c, 0.08, 0.3, 26, 0.6); c.hiss(0.13, 0.05, 0.8, { p: 'hp', f: 1800 }); thud(c, 0.13, 0.7, 170, 0.12); c.ring(0.13, 0.2, 980, STEEL, 0.2); }, 3],
  h_bolt: [0.45, 0.58, (c) => { c.tone(0, 0.32, 0.5, { f: 1300, to: 420, fm: [2.01, 3], bend: 2 }).hiss(0, 0.2, 0.4, { p: 'bp', f: 4200, to: 1500, q: 1.4 }); thud(c, 0, 0.5, 190, 0.1); }, 2],
  // ---- the hive: voices ---------------------------------------------------------
  c_small: [0.34, 0.24, (c) => { c.grains(0, 0.28, 7, (t) => { c.growl(t, 0.05, 0.8, { f: c.r(480, 760), mouth: THIN, breath: 0.35, up: 0.006 }); }); }, 4],
  c_hunter: [0.62, 0.32, (c) => { c.growl(0, 0.58, 0.9, { f: 210, to: 165, mouth: JAW, open: 1.4, breath: 0.65, rough: 0.3, am: [28, 0.6] }); }, 3],
  c_heavy: [0.75, 0.38, (c) => { c.growl(0, 0.7, 1, { f: 78, to: 60, mouth: MAW, open: 1.5, breath: 0.35, rough: 0.4, am: [17, 0.35] }).hiss(0.05, 0.5, 0.1, { p: 'bp', f: 700, q: 1, up: 0.2 }); }, 3],
  c_worm: [0.6, 0.32, (c) => { wet(c, 0, 0.5, 16, 0.6, 330); c.growl(0, 0.5, 0.45, { f: 120, to: 95, mouth: JAW, breath: 0.55, am: [21, 0.6] }); }, 3],
  c_wing: [0.55, 0.28, (c) => { buzz(c, 0, 0.5, 0.7, c.r(118, 140), 2, 0.1, 0.5); c.growl(0.1, 0.25, 0.35, { f: 700, to: 980, mouth: THIN, breath: 0.4 }); }, 3],
  c_wingfall: [1.2, 0.42, (c) => { for (let i = 0; i < 3; i++) c.tone(i * 0.01, 1.1, 0.34, { f: 165 * c.r(0.94, 1.08), to: 58 * c.r(0.9, 1.1), w: 'saw', up: 0.02, hold: 0.5, vib: [c.r(7, 12), 0.05], am: [c.r(11, 19), 0.75] }); c.growl(0, 0.4, 0.45, { f: 760, to: 430, mouth: THIN, breath: 0.5 }); }, 3], // t267: one wing left
  c_vine: [0.6, 0.3, (c) => { c.grains(0, 0.5, 8, (t) => { c.ring(t, c.r(0.3, 0.7), c.r(240, 620), WOOD, 0.35); }); c.hiss(0, 0.5, 0.25, { p: 'bp', f: 2300, to: 1200, q: 0.8, up: 0.15 }); }, 3],
  c_armadillo: [0.6, 0.32, (c) => { c.growl(0, 0.24, 0.8, { f: 150, to: 118, mouth: JAW, breath: 0.45 }).growl(0.3, 0.26, 0.6, { f: 176, to: 126, mouth: JAW, breath: 0.45 }); legs(c, 0.1, 0.4, 7, 0.25, 1700); }, 3],
  c_chupacabra: [0.85, 0.34, (c) => { c.grains(0, 0.5, 11, (t, k) => { c.growl(t, 0.045, 0.75, { f: 260 - 70 * k, mouth: JAW, breath: 0.5, rough: 0.3, up: 0.005 }); }).growl(0.42, 0.4, 0.5, { f: 330, to: 620, mouth: THIN, open: 1.3, breath: 0.55, up: 0.1, hold: 0.3 }); }, 3],
  c_changa: [0.8, 0.32, (c) => { c.tone(0, 0.74, 0.5, { f: 196, to: 176, up: 0.05, hold: 0.6, am: [27, 0.85] }).tone(0.01, 0.72, 0.2, { f: 588, to: 540, up: 0.06, hold: 0.6, am: [27, 0.9] }).growl(0.02, 0.6, 0.22, { f: 98, to: 86, mouth: JAW, breath: 0.3, am: [27, 0.6] }); }, 3],
  c_mender: [0.7, 0.3, (c) => { c.tone(0, 0.6, 0.5, { f: 330, to: 262, up: 0.08, hold: 0.4, vib: [9, 0.03], am: [21, 0.5] }).growl(0.04, 0.5, 0.35, { f: 150, to: 120, mouth: JAW, breath: 0.4, am: [21, 0.4] }); wet(c, 0.1, 0.4, 7, 0.35, 520); }, 3],
  c_mask: [0.8, 0.26, (c) => { c.hiss(0, 0.32, 0.7, { p: 'bp', f: 900, to: 1500, q: 2.2, up: 0.14 }).hiss(0.4, 0.38, 0.8, { p: 'bp', f: 1300, to: 600, q: 2, up: 0.1 }); }, 2],
  roar: [1.7, 1, (c) => { roar(c, 1.6, 98, JAW); }, 2],
  roar_giant: [2.6, 1, (c) => { roar(c, 2.5, 52, MAW, 0.45); c.tone(0, 2.2, 0.5, { f: 44, to: 30, up: 0.3, hold: 0.4 }); }],
  roar_dead: [1.9, 0.95, (c) => { c.growl(0, 1.8, 1, { f: 82, to: 58, mouth: [[330, 5, 1], [780, 6, 0.8], [2100, 7, 0.25]], open: 1.35, rough: 0.55, breath: 0.35, up: 0.25, hold: 0.32 }).growl(0.1, 1.6, 0.4, { f: 123, to: 80, mouth: MAW, rough: 0.6, up: 0.3, hold: 0.32 }).drive(1.5); }],
  roar_spider: [1.5, 0.9, (c) => { c.growl(0, 1.4, 1, { f: 330, to: 250, mouth: THIN, open: 1.5, breath: 0.5, rough: 0.35, up: 0.12, hold: 0.32, am: [34, 0.7] }); legs(c, 0, 1.3, 26, 0.5, 1700); }],
  foghorn: [4.6, 0.62, (c) => { for (const [at, dur, f] of [[0, 1.5, 98], [1.75, 2.7, 73.5]]) for (const [m, v, w] of [[1, 0.8, 'tri'], [2, 0.42, 'sin'], [3, 0.16, 'sin'], [0.5, 0.35, 'sin']] as const) c.tone(at, dur, v * 0.6, { f: f * m * 0.985, to: f * m, w, up: 0.22, hold: 0.45, bend: 6 }); }], // t291: two long notes, far off, with no hiss in them
  horn: [2, 0.8, (c) => { for (const [f, v] of [[92, 1], [138, 0.7], [184.5, 0.5]]) c.tone(0, 1.9, v * 0.5, { f: f * 0.97, to: f, w: 'saw', up: 0.18, hold: 0.25, bend: 8 }); c.hiss(0, 1.9, 0.08, { p: 'bp', f: 900, q: 1, up: 0.2, hold: 0.25 }); }],
  // ---- hurt and broken ----------------------------------------------------------
  squish: [0.36, 0.4, (c) => { c.hiss(0, 0.05, 0.9, { f: 1500, to: 400 }); wet(c, 0, 0.26, 9, 0.5, 520); c.growl(0, 0.13, 0.4, { f: 520, to: 260, mouth: THIN, breath: 0.4, up: 0.005 }); }, 4],
  squash: [0.7, 0.62, (c) => { thud(c, 0, 0.9, 110, 0.2); c.hiss(0, 0.12, 0.8, { f: 1300, to: 260 }); wet(c, 0.02, 0.45, 18, 0.5, 360); c.growl(0, 0.42, 0.6, { f: 130, to: 62, mouth: MAW, rough: 0.4, up: 0.01 }); }, 3],
  poplead: [0.45, 0.46, (c) => { c.ring(0, 0.9, c.r(420, 470), PLATE, 0.8).tone(0, 0.07, 0.6, { f: 620, to: 180 }).hiss(0.02, 0.1, 0.25, { f: 1800, to: 500 }); }, 2],
  popclay: [0.45, 0.46, (c) => { c.ring(0, 0.7, 900, GLASS, 1).tone(0, 0.06, 0.6, { f: 700, to: 200 }); c.grains(0.02, 0.3, 11, (t) => { c.ring(t, c.r(0.1, 0.4), c.r(1100, 2600), WOOD, 0.6); }); }, 3],
  shieldhit: [0.3, 0.34, (c) => { c.ring(0, 0.7, c.r(1450, 1650), GLASS, 0.3).tone(0, 0.22, 0.3, { f: 760, to: 700, am: [60, 0.6] }); }, 3],
  shieldbreak: [1, 0.72, (c) => { c.hiss(0, 0.05, 1, { p: 'hp', f: 1600 }).tone(0, 0.4, 0.4, { f: 900, to: 120, bend: 2 }); c.grains(0, 0.7, 26, (t, k) => { c.ring(t, (1 - 0.7 * k) * c.r(0.2, 0.7), c.r(1500, 4600), GLASS, 0.4); }, 1.7); }, 2],
  woodhit: [0.22, 0.4, (c) => { c.ring(0, 1, c.r(230, 280), WOOD, 0.7); thud(c, 0, 0.6, 140, 0.09); }, 3],
  woodbreak: [0.8, 0.7, (c) => { c.hiss(0, 0.03, 1, { p: 'hp', f: 1100 }); c.grains(0, 0.5, 18, (t) => { c.ring(t, c.r(0.3, 1), c.r(220, 900), WOOD, 0.8); }, 1.6); thud(c, 0.02, 0.8, 100, 0.25); debris(c, 0.1, 0.6, 16, 0.35, 1100); }, 2],
  rubble: [0.7, 0.6, (c) => { c.hiss(0, 0.04, 0.8, { f: 3200, to: 700 }); c.grains(0, 0.5, 14, (t, k) => { thud(c, t, (1 - 0.6 * k) * c.r(0.3, 0.8), c.r(110, 260), 0.08); }, 1.4); debris(c, 0, 0.65, 26, 0.5, 1300); }, 3],
  collapse: [1.7, 0.95, (c) => { c.hiss(0, 0.06, 0.8, { f: 2600, to: 500 }).hiss(0, 1.5, 0.45, { f: 420, to: 130, up: 0.12, hold: 0.7, am: [11, 0.4] }); c.grains(0, 1.1, 24, (t, k) => { thud(c, t, (1 - 0.6 * k) * c.r(0.4, 1), c.r(60, 170), 0.16); }, 1.3); debris(c, 0.05, 1.6, 60, 0.42, 900); }, 2],
  earth: [1.05, 0.5, (c) => { debris(c, 0, 1, 60, 0.6, 520); c.hiss(0, 0.8, 0.35, { f: 1500, to: 300, up: 0.1, hold: 0.8 }); }, 2],
  basehit: [0.9, 0.72, (c) => { thud(c, 0, 1, 92, 0.3); c.ring(0, 0.6, 210, PLATE, 0.7).tone(0.12, 0.3, 0.3, { f: 620, w: 'sq', hold: 0.4 }).tone(0.44, 0.34, 0.3, { f: 520, w: 'sq', hold: 0.4 }); }],
  giantstep: [1.3, 1, (c) => { thud(c, 0, 1.6, 46, 0.8); c.hiss(0, 0.5, 0.6, { f: 520, to: 90, up: 0.01 }); debris(c, 0.06, 0.9, 24, 0.3, 480); c.ring(0, 0.18, 88, PLATE, 0).drive(1.5); }, 2],
  heavystep: [0.45, 0.42, (c) => { thud(c, 0, 1, 74, 0.24); c.hiss(0.01, 0.18, 0.35, { f: 800, to: 200 }); debris(c, 0.03, 0.2, 5, 0.25, 900); }, 3],
  nest: [1.1, 0.3, (c) => { c.tone(0, 0.5, 0.6, { f: 62, to: 48, up: 0.08 }).tone(0.28, 0.6, 0.5, { f: 56, to: 42, up: 0.08 }); wet(c, 0.1, 0.8, 12, 0.3, 300); }, 2],
  // ---- t282: the last moments of the big bosses (src/game/bossFall.ts) ----------------
  d_burst: [1.9, 0.95, (c) => { c.hiss(0, 0.16, 1, { f: 2400, to: 260 }); thud(c, 0, 1.2, 78, 0.5); wet(c, 0.03, 1.5, 54, 0.75, 300); c.hiss(0.1, 1.7, 0.4, { p: 'hp', f: 2300, up: 0.15, hold: 0.55 }).growl(0, 0.9, 0.55, { f: 92, to: 44, mouth: MAW, rough: 0.5, up: 0.02 }); }, 2],
  // t293: a head bursting; a limb coming off: a dull snap and something wet, low enough not to scratch
  h_head: [0.75, 0.8, (c) => { thud(c, 0, 1, 150, 0.14); c.hiss(0, 0.07, 0.8, { f: 1900, to: 300 }); wet(c, 0.01, 0.5, 26, 0.7, 340); c.tone(0.02, 0.2, 0.5, { f: 190, to: 70, up: 0.004 }); }, 3],
  h_limb: [0.6, 0.66, (c) => { thud(c, 0, 0.7, 210, 0.08); c.tone(0, 0.05, 0.5, { f: 520, to: 200, w: 'tri' }); wet(c, 0.02, 0.36, 15, 0.6, 300); thud(c, 0.3, 0.3, 90, 0.14); }, 3],
  d_crack: [0.9, 0.7, (c) => { c.hiss(0, 0.05, 1, { f: 6000, to: 900 }); thud(c, 0, 0.8, 120, 0.22); c.ring(0.01, 0.5, c.r(300, 360), PLATE, 0.6); spark(c, 0.02, 0.7, 26, 0.45); debris(c, 0.06, 0.6, 14, 0.35, 1200); }, 3],
  d_letgo: [2.4, 0.7, (c) => { c.tone(0, 2.3, 0.42, { f: 210, to: 520, w: 'saw', up: 0.03, hold: 0.55, vib: [7.3, 0.14], am: [38, 0.75] }).tone(0, 2.3, 0.24, { f: 316, to: 770, w: 'sq', up: 0.03, hold: 0.55, vib: [7.3, 0.14], am: [31, 0.8] }).hiss(0, 2.3, 0.55, { p: 'bp', f: 900, to: 2600, q: 0.8, up: 0.02, hold: 0.5, am: [33, 0.6] }); }, 2],
  d_tear: [1.3, 0.9, (c) => { c.grains(0, 0.6, 30, (t, k) => { c.hiss(t, 0.03, c.r(0.4, 1) * (0.5 + k), { p: 'bp', f: c.r(700, 2400), q: 1.6 }); }); c.tone(0, 0.8, 0.4, { f: 190, to: 74, w: 'saw', am: [43, 0.8], up: 0.05, hold: 0.4 }).ring(0.5, 0.7, 150, PLATE, 0.5); thud(c, 0.5, 0.9, 84, 0.4); c.hiss(0.5, 0.75, 0.35, { f: 1400, to: 260 }); }, 2],
  d_silk: [1.1, 0.5, (c) => { whoosh(c, 0, 0.9, 0.7, 2300); legs(c, 0.1, 0.85, 22, 0.5, 1900); c.grains(0.05, 0.9, 7, (t) => { c.ring(t, c.r(0.15, 0.4), c.r(260, 520), WOOD, 0.3); }); }, 2],
  // ---- t270: the Mirror Stalker ------------------------------------------------------
  m_hop: [0.8, 0.5, (c) => { c.hiss(0, 0.5, 0.55, { p: 'bp', f: 420, to: 1500, q: 2.4, up: 0.36 }).tone(0, 0.5, 0.3, { f: 98, to: 131, up: 0.3, vib: [6, 0.02] }); c.ring(0.42, 0.55, c.r(1500, 1650), GLASS, 0.2).ring(0.47, 0.3, c.r(2300, 2500), GLASS, 0.3); }, 3],
  m_heart: [0.5, 0.6, (c) => { thud(c, 0, 0.9, 66, 0.16); thud(c, 0.19, 0.65, 58, 0.18); }],
  m_meet: [2, 0.6, (c) => { for (const [f, v] of [[110, 0.5], [116.5, 0.5], [164.8, 0.3], [233, 0.22]]) c.tone(0, 1.9, v, { f, up: 0.5, hold: 0.35, vib: [4.5, 0.008] }); c.ring(0.02, 0.4, 1240, GLASS, 0.1).ring(0.1, 0.25, 1310, GLASS, 0.1); }],
  m_touch: [1.7, 1, (c) => { thud(c, 0, 1.2, 70, 0.6); c.hiss(0, 0.07, 1, { p: 'hp', f: 1500 }).tone(0, 1.3, 0.5, { f: 233, to: 58, bend: 2, vib: [7, 0.02] }); c.grains(0, 1.2, 34, (t, k) => { c.ring(t, (1 - 0.7 * k) * c.r(0.25, 0.8), c.r(1300, 4800), GLASS, 0.4); }, 1.8); }],
  m_break: [1.4, 0.85, (c) => { c.hiss(0, 0.06, 1, { p: 'hp', f: 1500 }).ring(0, 0.7, 880, GLASS, 0.2); c.grains(0, 1.15, 40, (t, k) => { c.ring(t, (1 - 0.75 * k) * c.r(0.2, 0.75), c.r(1400, 5200), GLASS, 0.4); }, 1.7); }, 2],
  // ---- things that keep going (their end runs into their beginning) ---------------
  l_rotor: [1.0, 0.6, (c) => { for (let i = 0; i < 14; i++) { const t = i / 13.33; c.hiss(t, 0.07, 0.8, { f: 620, to: 170, up: 0.012 }).tone(t, 0.06, 0.6, { f: 92, to: 58, up: 0.01 }); } c.hiss(0, 1, 0.12, { p: 'bp', f: 2600, q: 2, hold: 0.05 }).tone(0, 1, 0.07, { f: 340, w: 'saw', hold: 0.05 }); return c.loop(0.1); }],
  l_tracks: [1.12, 0.5, (c) => { c.tone(0, 1.12, 0.5, { f: 44, w: 'saw', hold: 0.05, am: [11, 0.3] }).hiss(0, 1.12, 0.3, { f: 380, hold: 0.05, am: [11, 0.5] }); for (let i = 0; i < 12; i++) c.ring(i * 0.0935, c.r(0.12, 0.24), c.r(480, 640), STEEL, 0.6); return c.loop(0.12); }],
  l_motor: [1.0, 0.42, (c) => { c.tone(0, 1, 0.5, { f: 74, w: 'saw', hold: 0.05, vib: [9, 0.012] }).tone(0, 1, 0.3, { f: 111, w: 'sq', hold: 0.05 }).hiss(0, 1, 0.35, { f: 520, hold: 0.05, am: [37, 0.6] }); return c.loop(0.1); }],
  l_ship: [1.3, 0.5, (c) => { c.tone(0, 1.3, 0.6, { f: 58, hold: 0.05, am: [3.85, 0.4] }).tone(0, 1.3, 0.35, { f: 87.5, w: 'tri', hold: 0.05 }).tone(0, 1.3, 0.15, { f: 466, hold: 0.05, fm: [0.25, 3] }).hiss(0, 1.3, 0.2, { p: 'bp', f: 900, q: 1.5, hold: 0.05 }); return c.loop(0.2); }],
  l_props: [1.2, 0.42, (c) => { c.tone(0, 1.2, 0.5, { f: 51, w: 'saw', hold: 0.05, am: [17, 0.4] }).tone(0, 1.2, 0.3, { f: 76.8, w: 'saw', hold: 0.05, am: [19, 0.4] }).hiss(0, 1.2, 0.35, { f: 480, hold: 0.05, am: [17, 0.6] }); return c.loop(0.2); }],
  l_swarm: [1.4, 0.3, (c) => { for (let i = 0; i < 6; i++) c.tone(0, 1.4, 0.35, { f: 205 + i * 9, w: 'saw', hold: 0.05, vib: [5 + i, 0.03], am: [13 + 3 * i, 0.5] }); return c.loop(0.2); }],
} satisfies Record<string, Recipe>;
export type Voice = keyof typeof BANK;

const made = new Map<string, Float32Array>();
/** The player has copied it into the browser's audio: no need to hold it twice. */
export const forget = (n: Voice, i: number) => { made.delete(n + i); };
export const takes = (n: Voice) => (BANK[n] as Recipe)[3] ?? 1;
/** The samples (FORGE_RATE, mono) of take `i` of a voice; made once. */
export function clip(n: Voice, i = 0): Float32Array {
  const k = n + i; let d = made.get(k); if (d) return d;
  const [sec, , make] = BANK[n] as Recipe; let h = 7; for (const ch of n) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const c = new Clip(sec, h + i * 977), out = make(c) ?? c; made.set(k, (d = out.finish(n.startsWith('l_')))); return d;
}
export const isVoice = (n: string): n is Voice => n in BANK;
export const levelOf = (n: Voice): number => BANK[n][1];
/** Metres within which it is at full level (5 for everything else): what shakes the ground is heard from afar. */
export const REACH: Partial<Record<Voice, number>> = { nuke: 90, nukeup: 30, nukefall: 40, giantstep: 20, roar: 16, roar_giant: 30, roar_dead: 16, roar_spider: 14, horn: 22, collapse: 11, missile: 10, h_smash: 12, h_flame: 12, h_split: 10, h_rings: 12, h_erupt: 10, h_storm: 10, h_rain: 9, h_club: 8, m_hop: 14, m_touch: 10, flak: 8, pod: 9, mortar: 7, l_rotor: 14, l_ship: 14, l_props: 14, l_tracks: 8 };
