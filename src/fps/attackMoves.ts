// t257: how a monster's body moves when it attacks. Every attack is a short track of poses: it gathers itself (where the rules give it time
// to, or in the last moment of its cooldown while it keeps biting), strikes on the very frame the blow lands, follows through and settles.
// Pure numbers, no three.js: the 3D view (attacks3d.ts) and the map (render/Renderer.ts) read the same tracks.
// Nothing here changes a rule: the pose belongs to the picture, the body the game reckons with stays where it is.
import type { ActKind } from '../game/acts';

/** Lengths are shares of the body's half length, angles radians. */
export interface Pose {
  /** whole body: ahead, up (metres when it leaps), nose down, roll, turn */ fwd: number; up: number; pitch: number; roll: number; yaw: number;
  /** stretched along / up */ sx: number; sy: number;
  /** thrust ahead over planted feet */ lean: number; /** fore body up (+) or down (-) */ front: number; /** abdomen up (+) or tucked under (-) */ tail: number;
  /** forelegs, scythes or arms: raised (+), swung down past rest (-) */ claw: number;
}
export const REST: Readonly<Pose> = { fwd: 0, up: 0, pitch: 0, roll: 0, yaw: 0, sx: 1, sy: 1, lean: 0, front: 0, tail: 0, claw: 0 };
const KEYS = Object.keys(REST) as (keyof Pose)[];
/** time, how it gets there (0 eased, 1 gathering speed: a strike, 2 slowing down: a landing), pose */
type Key = [t: number, ease: 0 | 1 | 2, p: Partial<Pose>];
interface Move { /** by share of the wind-up */ wind?: Key[]; /** seconds after the blow */ go: Key[]; /** repeats this (Hz) while `hold` lasts */ shake?: { hz: number; till: number; p: Partial<Pose> } }

const MOVES: Partial<Record<ActKind, Move>> = {
  // ---- plain hits: the blow lands at 0, so the strike is there within four frames; the wind-up before it is COIL
  bite: { go: [[0.06, 1, { lean: 0.42, fwd: 0.2, front: -0.34, sx: 1.12, sy: 0.93, claw: 0.75, tail: 0.25 }], [0.13, 2, { lean: 0.46, fwd: 0.2, front: -0.42, claw: 0.2, yaw: 0.2, roll: 0.16, sy: 0.95 }], [0.21, 0, { lean: 0.36, fwd: 0.14, front: -0.18, yaw: -0.24, roll: -0.18, claw: 0.1 }], [0.29, 0, { lean: 0.16, front: 0.24, yaw: 0.08, roll: 0.05, sy: 1.05 }], [0.4, 0, { lean: -0.06, front: 0.07 }], [0.52, 0, {}]] },
  claws: { go: [[0.05, 1, { lean: 0.34, fwd: 0.22, claw: -0.55, front: -0.2, pitch: 0.1, roll: 0.22, yaw: -0.24 }], [0.12, 2, { lean: 0.4, fwd: 0.24, claw: -0.8, front: -0.26, pitch: 0.14, roll: 0.3, yaw: -0.36 }], [0.22, 0, { lean: 0.22, claw: 0.55, front: 0.1, roll: -0.12, yaw: 0.16 }], [0.29, 1, { lean: 0.3, fwd: 0.16, claw: -0.5, front: -0.14, roll: -0.16, yaw: 0.2 }], [0.42, 0, { lean: 0.06, claw: 0.14, front: 0.05 }], [0.6, 0, {}]] },
  gore: { go: [[0.06, 1, { lean: 0.5, fwd: 0.26, front: -0.42, sx: 1.08, sy: 0.92, tail: 0.3 }], [0.16, 2, { lean: 0.52, fwd: 0.3, front: 0.56, pitch: -0.16, claw: 0.7, sy: 1.08, roll: 0.14 }], [0.28, 0, { lean: 0.22, front: 0.3, claw: 0.3, roll: -0.08 }], [0.4, 1, { front: -0.16, sy: 0.93 }], [0.56, 0, {}]] },
  punch: { go: [[0.06, 1, { lean: 0.26, fwd: 0.2, claw: 0.85, front: -0.16, yaw: 0.34 }], [0.14, 2, { lean: 0.34, fwd: 0.24, claw: 0.62, front: -0.3, yaw: 0.52, roll: 0.06 }], [0.26, 0, { lean: 0.1, claw: 0.2, yaw: 0.06, front: 0.04 }], [0.42, 0, {}]] },
  maul: { go: [[0.08, 1, { lean: 0.4, front: -0.34, claw: 0.7, sy: 0.96, tail: 0.18 }], [0.18, 2, { lean: 0.46, fwd: 0.06, front: -0.46, claw: 0, yaw: 0.1, roll: 0.08 }], [0.3, 0, { lean: 0.34, front: -0.2, yaw: -0.14, roll: -0.1, claw: 0.15 }], [0.44, 0, { lean: 0.12, front: 0.2, yaw: 0.05 }], [0.62, 0, { front: 0.04, lean: -0.03 }], [0.8, 0, {}]] },
  stab: { go: [[0.06, 1, { lean: 0.24, front: -0.18, claw: 0.9, sy: 0.96 }], [0.13, 1, { lean: 0.34, front: -0.3, claw: 0, sy: 0.92, pitch: 0.06 }], [0.24, 0, { lean: 0.16, front: 0.12, claw: 0.75, roll: 0.05 }], [0.32, 1, { lean: 0.26, front: -0.2, claw: 0, sy: 0.94, roll: -0.05 }], [0.5, 0, { front: 0.05 }], [0.7, 0, {}]] },
  // driven by their own joints (giant.ts, weaver3d.ts, bramble3d.ts, wormKing.ts); here only what the whole body adds
  club: { go: [[0.08, 1, { fwd: 0.1, yaw: -0.16, pitch: 0.05 }], [0.2, 2, { fwd: 0.14, yaw: -0.3, pitch: 0.1, sy: 0.97 }], [0.42, 0, { yaw: -0.08, pitch: 0.02 }], [0.7, 0, {}]] },
  arms: { go: [[0.07, 1, { fwd: 0.16, yaw: 0.1 }], [0.2, 2, { fwd: 0.22, yaw: -0.18, roll: -0.06 }], [0.5, 0, {}]] },
  feed: { go: [[0.07, 1, { fwd: 0.26, pitch: 0.12 }], [0.18, 2, { fwd: 0.3, pitch: 0.2, sy: 0.96 }], [0.34, 0, { fwd: 0.1, pitch: -0.05 }], [0.55, 0, {}]] },
  fangs: { go: [[0.5, 0, {}]] },
  bomb: { go: [[0.07, 2, { up: 0.28, sy: 1.05, pitch: -0.05 }], [0.22, 0, { up: -0.05, sy: 0.98, pitch: 0.02 }], [0.42, 0, {}]] },
  ram: { go: [[0.05, 1, { sx: 0.8, sy: 1.12, pitch: 0.12 }], [0.18, 2, { sx: 1.1, sy: 0.93, pitch: -0.2, roll: 0.12 }], [0.34, 0, { sx: 0.96, sy: 1.03, roll: -0.08 }], [0.6, 0, {}]] },
  // ---- on the move
  skitter: { go: [[0.06, 2, { sy: 0.72, sx: 1.05, front: 0.2, lean: -0.2 }], [0.15, 1, { sy: 0.8, sx: 1.2, front: -0.14, lean: 0.3, tail: 0.3 }], [1.0, 0, { sy: 0.84, sx: 1.16, front: -0.1, lean: 0.24, tail: 0.2 }], [1.2, 0, { sy: 0.94, front: 0.3, lean: -0.24, pitch: -0.1 }], [1.45, 0, {}]], shake: { hz: 9, till: 1.1, p: { yaw: 0.1, roll: 0.09 } } },
  pounce: { go: [[0.045, 2, { sy: 0.74, claw: 0.7, front: 0.2, lean: -0.2 }], [0.12, 1, { up: 0.75, pitch: -0.42, sx: 1.16, sy: 0.94, claw: 1, tail: -0.2 }], [0.22, 2, { up: 1.25, pitch: -0.12, sx: 1.18, claw: 1.1, front: 0.16 }], [0.34, 1, { up: 0.6, pitch: 0.3, sx: 1.1, claw: 0.9, front: 0.1 }], [0.41, 1, { up: 0, pitch: 0.2, sy: 0.68, sx: 1.12, claw: -0.7, front: -0.3 }], [0.52, 2, { sy: 0.82, claw: -0.5, front: -0.2, lean: 0.2 }], [0.66, 0, { sy: 1.05, claw: 0.1 }], [0.82, 0, {}]] },
  /** t289: the Chupacabra's own bones do the crouch and the spring (game/chupaPose.ts) */ leap: { wind: [[1, 0, { sy: 0.86, front: -0.1 }]], go: [[0.05, 1, { fwd: 0.34, lean: 0.3, sx: 1.08 }], [0.3, 0, { fwd: 0.2, lean: 0.1 }], [0.5, 0, {}]] }, hiss: { wind: [[1, 0, { lean: -0.16, front: 0.2 }]], go: [[0.06, 1, { lean: -0.3, front: 0.34, claw: 0.3 }], [0.5, 0, {}]] },
  /** t269: the armadillo's own bones do the rolling (game/armaPose.ts); this is what is left for anybody who has none */ roll: { wind: [[0.6, 0, { sx: 0.86, sy: 1.1, front: -0.3, fwd: -0.1 }], [1, 0, { sx: 0.84, sy: 1.12, front: -0.34, fwd: -0.14 }]], go: [[0.05, 1, { fwd: 0.3, lean: 0.3, sx: 0.9, sy: 1.05, front: -0.3 }], [0.5, 0, { fwd: 0.2, lean: 0.2, front: -0.2 }], [0.9, 0, {}]] },
  charge: { go: [[0.1, 2, { lean: -0.3, sy: 0.86, front: 0.18, tail: 0.2 }], [0.22, 1, { lean: 0.42, front: -0.38, sx: 1.12, sy: 0.92, tail: 0.32 }], [1.4, 0, { lean: 0.42, front: -0.36, sx: 1.12, sy: 0.92, tail: 0.32 }], [1.62, 0, { lean: -0.3, front: 0.4, claw: 0.5, pitch: -0.12, sy: 1.02 }], [1.9, 0, {}]], shake: { hz: 6.5, till: 1.5, p: { up: 0.13, pitch: 0.07, roll: 0.05 } } },
  // ---- the hive's own
  lay: { go: [[0.1, 2, { tail: 0.42, front: -0.22, sy: 1.1, sx: 0.92 }], [0.2, 1, { tail: -0.5, front: 0.24, sy: 0.86, sx: 1.1 }], [0.32, 0, { tail: 0.2, sy: 1.08, sx: 0.96 }], [0.44, 0, { tail: -0.1, sy: 0.97 }], [0.6, 0, {}]] },
  hatch: { wind: [[0.5, 0, { sy: 0.9, sx: 1.05, front: -0.16, tail: -0.2 }], [1, 0, { sy: 1.1, sx: 1.03, front: 0.3, tail: 0.3 }]], go: [[0.1, 1, { sy: 1.16, sx: 1.06, front: 0.42, tail: 0.44, claw: 0.5 }], [0.2, 1, { sy: 0.84, sx: 1.12, front: -0.1, tail: -0.36, claw: 0 }], [0.36, 0, { sy: 1.05, front: 0.14, tail: 0.12 }], [0.7, 0, {}]], shake: { hz: 15, till: 0.3, p: { roll: 0.035, yaw: 0.025 } } },
  smoke: { go: [[0.12, 2, { claw: 0.35, front: 0.18, lean: -0.1 }], [0.24, 1, { claw: 0.95, front: -0.34, lean: 0.22 }], [0.4, 0, { claw: 0.8, front: -0.14, lean: 0.12 }], [0.52, 1, { claw: 1.02, front: -0.36, lean: 0.24 }], [0.8, 0, { claw: 0.7, front: -0.2, lean: 0.12 }], [1.1, 0, {}]] },
  /** t300: it throws earth behind it, one spade after the other, and goes in head first; and out again with both of them up. dig3d.ts sinks the whole body. */ burrow: { go: [[0.12, 1, { front: -0.3, claw: 0.9, tail: 0.15 }], [0.26, 2, { front: -0.36, claw: -0.5, yaw: 0.16, roll: 0.12, tail: 0.2 }], [0.42, 1, { front: -0.38, claw: 0.8, yaw: -0.16, roll: -0.12, tail: 0.24 }], [0.58, 2, { front: -0.4, claw: -0.5, yaw: 0.14, tail: 0.28 }], [0.8, 0, { front: -0.4, claw: 0.3, tail: 0.3 }], [1.05, 0, { front: -0.3 }]], shake: { hz: 13, till: 0.9, p: { roll: 0.05 } } },
  surface: { go: [[0.06, 1, { front: 0.24, claw: 0.55, sy: 1.1 }], [0.24, 2, { front: 0.2, claw: 0.5, sy: 1.08 }], [0.44, 1, { front: -0.14, claw: -0.35, lean: 0.3, sy: 0.92 }], [0.7, 0, { front: 0.06 }], [0.9, 0, {}]] },
  mend: { wind: [[0.5, 0, { sy: 0.92, sx: 1.03, front: 0.1, tail: -0.12 }], [1, 0, { sy: 1.1, sx: 0.98, front: -0.12, tail: 0.34 }]], go: [[0.08, 1, { sy: 1.2, sx: 1.05, tail: 0.5, front: -0.18 }], [0.26, 2, { sy: 0.88, sx: 1.08, tail: 0.1, front: 0.08 }], [0.5, 0, { sy: 1.04, tail: 0.08 }], [0.8, 0, {}]], shake: { hz: 13, till: 0.2, p: { roll: 0.03 } } },
  bees: { go: [[0.1, 2, { claw: 0.5, yaw: -0.36, front: 0.14 }], [0.2, 1, { claw: 1.12, yaw: 0.3, front: -0.16, lean: 0.16 }], [0.55, 0, { claw: 1.05, yaw: 0.12, front: 0.06, lean: 0.06 }], [0.95, 0, {}]] },
  wall: { go: [[0.12, 2, { up: 0.14, pitch: -0.12 }], [0.26, 1, { up: -0.08, pitch: 0.16, fwd: 0.06 }], [0.6, 0, {}]] },
  road: { go: [[0.12, 2, { up: 0.16, pitch: -0.16 }], [0.28, 1, { up: -0.06, pitch: 0.2, fwd: 0.14 }], [0.7, 0, {}]] },
  acid: { wind: [[0.45, 0, { lean: -0.2, front: 0.24, sy: 0.96 }], [0.85, 0, { lean: -0.34, front: 0.44, sy: 1.04, tail: 0.24, claw: 0.3 }], [1, 1, { lean: 0.1, front: 0.1, sy: 0.98 }]], go: [[0.07, 1, { lean: 0.4, front: -0.28, sx: 1.05, sy: 0.95, claw: 0.1 }], [0.42, 0, { lean: 0.34, front: -0.2, sx: 1.03 }], [0.6, 0, { lean: 0.05, front: 0.14 }], [0.9, 0, {}]], shake: { hz: 13, till: 0.42, p: { front: 0.04, yaw: 0.03 } } },
  rain: { wind: [[0.5, 0, { lean: -0.12, front: -0.18, sy: 0.92 }], [1, 0, { lean: -0.3, front: 0.5, sy: 1.08, claw: 0.25 }]], go: [[0.1, 1, { lean: -0.1, front: 0.66, sy: 1.12, claw: 0.35, tail: -0.2 }], [0.75, 0, { lean: -0.12, front: 0.58, sy: 1.08, claw: 0.3 }], [1.0, 1, { front: -0.12, sy: 0.92, claw: 0 }], [1.3, 0, {}]], shake: { hz: 8, till: 0.8, p: { front: 0.06, sy: 0.02 } } },
  laser: { wind: [[0.5, 0, { sy: 0.88, lean: -0.1, front: -0.1 }], [1, 0, { sy: 0.82, lean: -0.16, front: -0.14 }]], go: [[0.05, 1, { lean: -0.42, fwd: -0.1, front: 0.26, sy: 0.92, pitch: -0.07 }], [0.3, 0, { lean: -0.3, front: 0.14, sy: 0.93 }], [0.6, 0, { lean: 0.06, front: -0.04 }], [0.9, 0, {}]], shake: { hz: 21, till: 0.35, p: { yaw: 0.014, roll: 0.02 } } },
  sweep: { wind: [[1, 0, { sy: 0.84, yaw: 0.6, lean: -0.08 }]], go: [[0.04, 1, { sy: 0.88, yaw: 0.7, lean: -0.24, front: 0.08 }], [1.08, 0, { sy: 0.88, yaw: -0.7, lean: -0.24, front: 0.08 }], [1.3, 0, { yaw: -0.4, lean: 0.04 }], [1.7, 0, {}]], shake: { hz: 23, till: 1.1, p: { roll: 0.018, front: 0.02 } } },
  smash: { wind: [[0.4, 0, { sy: 0.92, front: -0.1 }], [0.86, 0, { front: 0.62, claw: 0.9, lean: -0.2, sy: 1.05, tail: -0.16 }], [1, 1, { front: 0.05, claw: 0.3, lean: 0.2 }]], go: [[0.05, 1, { front: -0.34, lean: 0.3, sy: 0.84, claw: 0 }], [0.24, 2, { front: -0.2, lean: 0.2, sy: 0.93 }], [0.5, 0, { front: 0.05 }], [0.8, 0, {}]] },
  rings: { wind: [[0.86, 0, { front: 0.5, claw: 0.8, sy: 1.04 }], [1, 1, { front: 0 }]], go: [[0.04, 1, { front: -0.3, sy: 0.86 }], [0.25, 0, { front: 0.44, claw: 0.7 }], [0.36, 1, { front: -0.3, sy: 0.86 }], [0.6, 0, { front: 0.44, claw: 0.7 }], [0.71, 1, { front: -0.32, sy: 0.84 }], [1.1, 0, {}]] },
  throw: { go: [[1.5, 0, {}]] },
  split: { go: [[0.05, 1, { fwd: 0.08, pitch: 0.05 }], [0.5, 0, { fwd: 0.05 }], [1, 0, {}]] },
  web: { go: [[0.08, 1, { fwd: 0.16, yaw: -0.3, pitch: 0.06 }], [0.24, 2, { fwd: 0.12, yaw: -0.2 }], [0.36, 0, { fwd: -0.08, yaw: 0.12, pitch: -0.06 }], [0.6, 0, {}]] },
  storm: { wind: [[1, 0, { sy: 0.9, yaw: -0.5, up: -0.05 }]], go: [[0.16, 1, { up: 0.5, yaw: 2.4, sy: 1.08 }], [0.42, 2, { up: 0.55, yaw: 5.6, sy: 1.06 }], [0.62, 1, { up: 0, yaw: 6.2832, sy: 0.86 }], [0.9, 0, { yaw: 6.2832 }]] },
  lash: { go: [[0.6, 0, {}]] }, shed: { go: [[0.6, 0, {}]] }, erupt: { go: [[0.8, 0, {}]] },
  carpet: { go: [[0.1, 0, { pitch: 0.12 }], [1.4, 0, { pitch: 0.1 }], [1.9, 0, {}]], shake: { hz: 4.17, till: 1.45, p: { up: 0.16, sy: 0.025 } } },
  drop: { wind: [[1, 0, { sy: 0.94, sx: 1.03 }]], go: [[0.1, 2, { up: 0.5, sy: 1.1, sx: 0.96 }], [0.32, 0, { up: -0.1, sy: 0.97 }], [0.6, 0, {}]] },
  // t275: the black dragon (its own model moves by its state, dragons3d.ts; these are for its picture)
  fireball: { go: [[0.06, 2, { front: 0.3, pitch: 0.1 }], [0.2, 0, { front: -0.08 }], [0.42, 0, {}]] },
  flame: { wind: [[1, 0, { front: -0.16, pitch: -0.1 }]], go: [[0.1, 2, { front: 0.3, pitch: 0.14 }], [1.4, 0, { front: 0.24, pitch: 0.1 }], [1.8, 0, {}]] },
  roar: { wind: [[1, 0, { front: -0.1, pitch: 0.08 }]], go: [[0.1, 2, { up: 0.3, pitch: -0.2 }], [0.9, 0, { up: 0.24, pitch: -0.16 }], [1.3, 0, {}]] },
  slam: { wind: [[1, 0, { up: 0.2, pitch: -0.06 }]], go: [[0.1, 2, { up: -0.3, sy: 0.85, pitch: 0.1 }], [0.5, 0, { up: -0.1 }], [0.9, 0, {}]] },
  bombs: { wind: [[1, 0, { pitch: 0.1, sy: 0.95 }]], go: [[0.08, 2, { up: 0.34, pitch: 0.06 }], [1.45, 0, { up: 0.3, pitch: 0.04 }], [1.9, 0, {}]], shake: { hz: 5.5, till: 1.45, p: { roll: 0.13, up: 0.1 } } },
};
/** Gathered for the next plain hit, while it keeps hitting. */
const COIL: Partial<Record<ActKind, Partial<Pose>>> = {
  bite: { lean: -0.24, front: 0.3, claw: 0.55, sy: 0.92, sx: 0.96 }, claws: { lean: -0.18, claw: 0.95, front: 0.18, roll: -0.12, yaw: 0.2, sy: 0.95 }, gore: { lean: -0.32, front: -0.2, sy: 0.88, tail: 0.24 }, punch: { lean: -0.12, claw: 0.3, yaw: -0.42, front: 0.08 },
  maul: { lean: -0.22, front: 0.34, claw: 0.4, sy: 1.02 }, stab: { lean: -0.16, front: 0.2, claw: 0.7 }, club: { yaw: 0.22, pitch: -0.05 }, arms: { fwd: -0.08, yaw: -0.14 }, feed: { fwd: -0.1, pitch: -0.08 },
};
/** Seconds before the next hit is ready at which it draws back. */
export const COIL_S = 0.2;
export const moveLen = (k: ActKind) => { const g = MOVES[k]?.go; return g ? g[g.length - 1][0] : 0.4; };

const ez = (q: number, k: 0 | 1 | 2) => (k === 1 ? q * q * q : k === 2 ? 1 - (1 - q) * (1 - q) : q * q * (3 - 2 * q));
function track(out: Pose, K: Key[], t: number, from: Readonly<Pose>) {
  let i = 0; while (i < K.length && t > K[i][0]) i++;
  const b = K[Math.min(i, K.length - 1)], t0 = i ? K[i - 1][0] : 0, q = i >= K.length ? 1 : Math.max(0, Math.min(1, (t - t0) / Math.max(1e-4, b[0] - t0))), e = ez(q, b[1]);
  for (const k of KEYS) { const A = i ? K[i - 1][2][k] ?? REST[k] : from[k], B = b[2][k] ?? REST[k]; out[k] = A + (B - A) * e; }
}
/** Pose of attack `k`, `t` seconds after it began, with `wind` seconds of gathering first; `from` = how it stood when it began.
 *  `side` = +1 or -1: every other plain hit goes the other way. */
export function attackPose(out: Pose, k: ActKind, t: number, wind: number, from: Readonly<Pose>, side = 1): Pose {
  const m = MOVES[k]; if (!m) return Object.assign(out, REST);
  if (t < wind && m.wind) track(out, m.wind, t / wind, from);
  else { const w = m.wind && wind > 0 ? { ...REST, ...m.wind[m.wind.length - 1][2] } : from, s = t - wind; track(out, m.go, s, w);
    if (m.shake && s >= 0 && s < m.shake.till) { const a = Math.min(1, s * 8) * Math.min(1, (m.shake.till - s) * 5), w2 = s * m.shake.hz * Math.PI * 2; let i = 0; for (const q in m.shake.p) { const c = q as keyof Pose; out[c] += (m.shake.p[c] ?? 0) * a * (c === 'up' ? Math.abs(Math.sin(w2 / 2)) : Math.sin(w2 + i++ * 1.3)); } } }
  if (side < 0) { out.yaw = -out.yaw; out.roll = -out.roll; }
  return out;
}
/** Drawing back for the next plain hit: `k` 0..1. */
export function coilPose(out: Pose, kind: ActKind, k: number, side = 1): Pose { const c = COIL[kind], e = k * k * (3 - 2 * k); for (const q of KEYS) out[q] = REST[q] + ((c?.[q] ?? REST[q]) - REST[q]) * e; if (side < 0) { out.yaw = -out.yaw; out.roll = -out.roll; } return out; }
export function mixPose(out: Pose, a: Readonly<Pose>, b: Readonly<Pose>, k: number): Pose { for (const q of KEYS) out[q] = a[q] + (b[q] - a[q]) * k; return out; }
/** A value along keys [seconds, value], eased between them; strikes gather speed where the third number is 1. */
export function curve(K: readonly (readonly [number, number, (0 | 1)?])[], t: number): number { if (t <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (t < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * ez((t - K[i - 1][0]) / (K[i][0] - K[i - 1][0]), K[i][2] ?? 0); return K[K.length - 1][1]; }
export const restPose = (): Pose => ({ ...REST });
