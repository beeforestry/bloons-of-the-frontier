// t293: hurt where it was hit. Heads are weak and burst when a shot there kills; legs slow an enemy, then come off on that side, and one without legs crawls; the front limbs it attacks with
// (claws, scythes, pincers, arms) come off too and it hits that much softer. One table says where every mob has what, `BODY`: first person finds the limb under the crosshair with it and
// marks its models (fps/limbs3d.ts), the map cuts the same limbs out of its pictures (render/limbArt.ts). The host decides; everybody else is told `gone` (net/Sync.ts).
import type { DamageType, HitOpts } from '../core/types';

/** Bits of `Enemy.gone`. Left and right are the mob's own. HEAD only when it dies of it. */
export const HEAD = 1, ARM_L = 2, ARM_R = 4, LEG_L = 8, LEG_R = 16, ARMS = ARM_L | ARM_R, LEGS = LEG_L | LEG_R;
/** In the order of `Enemy.limbs` and of BodyPlan's lists: arm left, arm right, legs left, legs right. */
export const LIMB_BIT = [ARM_L, ARM_R, LEG_L, LEG_R] as const;
/** What the crosshair can be on. core = the glowing sac on a knee (and on which limb that is, if it is known), 'legs' = one of them, whichever is worse off. */
export type Zone = 'head' | 'core' | 'core0' | 'core1' | 'core2' | 'core3' | 'body' | 'legs' | 'legL' | 'legR' | 'armL' | 'armR';
export const LIMB_ZONE = ['armL', 'armR', 'legL', 'legR'] as const;

export const HURT = {
  /** a shot to the head / to the glowing sac; a boss's head */ head: 1.6, core: 1.9, headBoss: 1.35, /** how much of its plates or front shield a hit on the head still meets */ plate: 0.5,
  /** share of its full health each ARM takes; the same for heavy ones and bosses */ arm: 0.15, armHeavy: 0.18, armBoss: 0.11,
  /** a hit on a leg or an arm also hurts the body: x this */ limb: 1,
  /** what is left of its blows with one arm, with none; of a boss's */ one: 0.65, none: 0.3, oneBoss: 0.8, noneBoss: 0.6,
  /** pace: a leg side about to go, one side gone, crawling; a boss whose legs are done for only limps */ worn: 0.85, side: 0.62, crawl: 0.28, boss: 0.6,
  /** a monster a person plays: the same, softer, and what it lost grows back after so many seconds unhurt */ sideMe: 0.8, crawlMe: 0.55, back: 8,
  /** shots nobody aimed (towers, troops, squadmates): how often one finds a leg, an arm, the head; what an explosion gives its legs and its arms */ leg: 0.08, armed: 0.05, skull: 0.12, boomLeg: 0.18, boomArm: 0.08,
} as const;

/** x ahead, y up, z to its right, metres of its first-person model; r = how thick. A limb is a line of these from where it joins the body. */
export type Pt = [x: number, y: number, z: number, r: number];
export interface BodyPlan {
  /** where the head is, and how big */ head?: Pt; /** the body, tail to neck */ body: Pt[];
  /** arm left, arm right, legs left, legs right: each a few lines */ limbs: [Pt[][], Pt[][], Pt[][], Pt[][]];
  /** metres -> units of its map pictures: along, offset along, across, up */ sheet: [k: number, x: number, across: number, up: number];
  /** how far its belly drops when it crawls, metres */ drop: number; /** its blood */ blood: string; /** legs never come off: it limps */ limps?: boolean;
  /** limbs of its model that are found by these lines and not by its leg joints */ byLine?: boolean;
}
const leg = (...p: Pt[]): Pt[] => p, L = (l: Pt[]): Pt[] => l.map(([x, y, z, r]) => [x, y, -z, r]), both = (arm: Pt[][], legs: Pt[][]): BodyPlan['limbs'] => [arm.map(L), arm, legs.map(L), legs];
const T = 0.07; // how thick a bug's leg is
const knee = (h: [number, number, number], k: [number, number, number], t: [number, number, number], r = T): Pt[] => leg([...h, r * 1.3], [...k, r * 1.1], [...t, r]);

export const BODY: Record<string, BodyPlan> = {
  scavenger: { head: [0.36, 0.31, 0, 0.15], body: [[-0.66, 0.36, 0, 0.17], [-0.31, 0.38, 0, 0.25], [0.04, 0.36, 0, 0.18], [0.25, 0.34, 0, 0.14]], blood: '#8c3a12', drop: 0.17, sheet: [2.1, 0.05, 2.1, 2.06],
    limbs: [[knee([0.14, 0.26, -0.15], [0.31, 0.51, -0.40], [0.49, 0, -0.75])], [knee([0.18, 0.26, 0.15], [0.43, 0.51, 0.40], [0.77, 0.01, 0.75])],
      [knee([0.05, 0.26, -0.15], [0.18, 0.51, -0.45], [0.35, 0, -0.86]), knee([-0.05, 0.26, -0.15], [-0.18, 0.51, -0.45], [-0.36, 0, -0.86]), knee([-0.14, 0.26, -0.15], [-0.31, 0.51, -0.40], [-0.49, 0, -0.76])],
      [knee([0.06, 0.26, 0.15], [0.07, 0.51, 0.45], [0.07, 0.01, 0.86]), knee([-0.06, 0.26, 0.15], [-0.07, 0.51, 0.45], [-0.08, 0, 0.86]), knee([-0.18, 0.26, 0.15], [-0.43, 0.51, 0.40], [-0.77, 0.01, 0.76])]] },
  hunter: { head: [0.64, 1.06, 0, 0.17], body: [[-0.94, 0.48, 0, 0.13], [-0.65, 0.50, 0, 0.17], [-0.36, 0.53, 0, 0.15], [-0.07, 0.65, 0, 0.16], [0.21, 0.89, 0, 0.2], [0.42, 1.03, 0, 0.14]], blood: '#8c3a12', drop: 0.34, sheet: [2.05, 0.05, 1.8, 1.3],
    limbs: both([leg([0.33, 0.88, 0.1, 0.1], [0.29, 1.09, 0.38, 0.1], [0.45, 1.4, 0.48, 0.1], [0.6, 1.56, 0.52, 0.1], [0.85, 1.62, 0.53, 0.1], [1.05, 1.48, 0.46, 0.1], [1.2, 1.17, 0.35, 0.09])], [knee([0.05, 0.52, 0.09], [0.18, 0.76, 0.38], [0.36, 0, 0.77]), knee([-0.15, 0.52, 0.09], [-0.28, 0.76, 0.40], [-0.47, 0, 0.83])]) },
  charger: { head: [0.72, 0.34, 0, 0.19], body: [[-0.73, 0.44, 0, 0.26], [-0.50, 0.43, 0, 0.33], [-0.1, 0.46, 0, 0.37], [0.28, 0.42, 0, 0.33], [0.5, 0.38, 0, 0.25]], blood: '#9a4a10', drop: 0.16, sheet: [2.137, 0, 2.2, 2.1], byLine: true,
    limbs: both([leg([0.5, 0.4, 0.26, 0.08], [0.62, 0.43, 0.32, 0.08], [0.8, 0.46, 0.29, 0.07], [0.98, 0.52, 0.14, 0.06])],
      [knee([0.35, 0.29, 0.18], [0.48, 0.42, 0.35], [0.66, 0, 0.59]), knee([0.11, 0.29, 0.21], [0.15, 0.42, 0.41], [0.20, 0, 0.70]), knee([-0.12, 0.29, 0.21], [-0.17, 0.42, 0.41], [-0.24, 0, 0.70]), knee([-0.33, 0.29, 0.19], [-0.47, 0.42, 0.36], [-0.66, 0, 0.60])]) },
  brood: { head: [0.69, 0.37, 0, 0.16], body: [[-0.86, 0.56, 0, 0.26], [-0.63, 0.54, 0, 0.38], [-0.40, 0.58, 0, 0.4], [-0.17, 0.54, 0, 0.35], [0.06, 0.48, 0, 0.25], [0.30, 0.45, 0, 0.22], [0.53, 0.40, 0, 0.17]], blood: '#a8741a', drop: 0.15, sheet: [1.98, 0.1, 2.03, 1.94],
    limbs: both([knee([0.38, 0.31, 0.15], [0.50, 0.44, 0.32], [0.67, 0, 0.54])], [knee([0.20, 0.31, 0.19], [0.23, 0.44, 0.39], [0.27, 0, 0.67]), knee([-0.04, 0.31, 0.21], [-0.07, 0.44, 0.42], [-0.11, 0, 0.72]), knee([-0.50, 0.26, 0.26], [-0.62, 0.41, 0.44], [-0.79, 0, 0.70])]) },
  ironback: { head: [0.67, 0.34, 0, 0.17], body: [[-0.58, 0.44, 0, 0.22], [-0.39, 0.44, 0, 0.31], [-0.19, 0.46, 0, 0.37], [0, 0.46, 0, 0.37], [0.20, 0.45, 0, 0.29], [0.39, 0.39, 0, 0.26]], blood: '#2f5a6a', drop: 0.17, sheet: [2.15, -0.12, 2.15, 2.07],
    limbs: both([knee([0.42, 0.29, 0.19], [0.57, 0.47, 0.39], [0.78, 0, 0.67])], [knee([0.18, 0.29, 0.24], [0.21, 0.47, 0.49], [0.25, 0, 0.83]), knee([-0.08, 0.29, 0.24], [-0.17, 0.47, 0.48], [-0.30, 0, 0.82]), knee([-0.30, 0.29, 0.20], [-0.49, 0.47, 0.40], [-0.76, 0, 0.68])]) },
  mender: { head: [0.57, 0.37, 0, 0.16], body: [[-0.6, 0.4, 0, 0.2], [-0.3, 0.42, 0, 0.32], [0, 0.42, 0, 0.3], [0.2, 0.4, 0, 0.25], [0.37, 0.39, 0, 0.19]], blood: '#2f8a4a', drop: 0.15, sheet: [2.2, 0.03, 2.2, 2.1],
    limbs: both([knee([0.27, 0.28, 0.16], [0.41, 0.45, 0.35], [0.61, 0, 0.60])], [knee([0.04, 0.28, 0.20], [0.06, 0.45, 0.41], [0.09, 0, 0.70]), knee([-0.22, 0.28, 0.19], [-0.34, 0.45, 0.38], [-0.51, 0, 0.64])]) },
  /** t300: what it digs and strikes with are its two spades */
  changa: { head: [0.5, 0.25, 0, 0.14], body: [[-0.72, 0.23, 0, 0.13], [-0.5, 0.24, 0, 0.18], [-0.25, 0.26, 0, 0.2], [0, 0.28, 0, 0.21], [0.2, 0.3, 0, 0.23], [0.34, 0.28, 0, 0.19]], blood: '#8a5a1a', drop: 0.1, sheet: [2.475, -0.15, 2.475, 2.475], byLine: true,
    limbs: both([leg([0.3, 0.26, 0.19, 0.1], [0.39, 0.33, 0.315, 0.11], [0.57, 0.28, 0.41, 0.14], [0.78, 0.24, 0.43, 0.15])], [knee([0.05, 0.22, 0.145], [0.1, 0.35, 0.29], [0.18, 0, 0.49]), knee([-0.19, 0.22, 0.16], [-0.19, 0.35, 0.33], [-0.19, 0, 0.57])]) },
};
BODY.warden = { ...BODY.ironback, blood: '#4a5ab0', sheet: [2.2, -0.12, 2.2, 2.12] };
/** People-shaped ones: the Beekeeper, the Rift Lancer, and El Morro's Hollow Garrison at night (which stands in for the bugs in first person). Metres of somebody 2 m tall. */
const MAN: BodyPlan = { head: [0.05, 1.76, 0, 0.19], body: [[0, 0.95, 0, 0.2], [0, 1.2, 0, 0.23], [0, 1.45, 0, 0.22]], blood: '#8a1414', drop: 0.62, sheet: [2, 0, 2, 2],
  limbs: both([leg([0, 1.45, 0.24, 0.1], [0.1, 1.15, 0.36, 0.1], [0.38, 1.1, 0.26, 0.1])], [leg([0, 0.95, 0.12, 0.13], [0.06, 0.5, 0.14, 0.12], [0, 0.06, 0.15, 0.13])]) };
BODY.apiarist = { ...MAN, head: [0.12, 1.84, 0, 0.2], blood: '#9a1a1a' };
/** The Lancer holds his lance in both hands: it goes with the right arm, which is the one that thrusts. */
BODY.rift_lancer = { ...MAN, blood: '#6a3ac0', head: [0.28, 1.9, 0, 0.18], body: [[-0.05, 1.0, 0, 0.18], [0, 1.3, 0, 0.2], [0.12, 1.6, 0, 0.2]], limbs: [[leg([0.25, 1.6, -0.22, 0.12], [0.5, 1.47, -0.1, 0.13], [0.9, 1.33, 0.18, 0.11])], [leg([0.08, 1.6, 0.25, 0.1], [0, 1.38, 0.5, 0.1], [0.33, 1.33, 0.32, 0.09]), leg([-0.93, 1.27, 0.45, 0.09], [0.88, 1.33, 0.24, 0.05], [1.3, 1.34, 0.2, 0.15], [2.0, 1.36, 0.09, 0.12])], MAN.limbs[2], MAN.limbs[3]] };
export const MAN_BODY = MAN;
/** The two whose every bone is known (armaPose.ts, chupaPose.ts): their lines are made from the pose. Here only what the rules need. */
const BONES: BodyPlan = { body: [], limbs: [[], [], [], []], blood: '#8a1414', drop: 0.3, sheet: [1, 0, 1, 1] };
BODY.armadillo = { ...BONES, blood: '#8a2a14' }; BODY.chupacabra = { ...BONES, blood: '#7a0f16' };
/** The big ones keep their legs (they limp), but what they strike with comes off. */
BODY.bile_titan = { limps: true, byLine: true, blood: '#6a8a1a', drop: 0, sheet: [1, 0, 1, 1], head: [1.8, 1.3, 0, 0.5], body: [[-1.6, 1.3, 0, 0.7], [-0.6, 1.5, 0, 0.85], [0.5, 1.4, 0, 0.8], [1.2, 1.25, 0, 0.55]], limbs: both([leg([1.32, 1.05, 0.6, 0.11], [1.5, 0.7, 0.62, 0.12], [1.8, 0.42, 0.5, 0.11], [2.1, 0.3, 0.36, 0.09]), leg([1.78, 1.1, 0.6, 0.11], [1.95, 0.85, 0.6, 0.12], [2.15, 0.55, 0.48, 0.11], [2.25, 0.32, 0.36, 0.09])], []) };
BODY.boss_scarab = { limps: true, byLine: true, blood: '#5a2a8a', drop: 0, sheet: [1, 0, 1, 1], head: [1.1, 0.85, 0, 0.27], body: [[-0.9, 0.9, 0, 0.5], [0, 0.95, 0, 0.6], [0.65, 0.95, 0, 0.45]], limbs: both([leg([0.95, 0.85, 0.4, 0.1], [1.15, 0.66, 0.5, 0.1], [1.42, 0.42, 0.36, 0.08]), leg([1.15, 0.82, 0.24, 0.08], [1.35, 0.7, 0.28, 0.08], [1.5, 0.55, 0.16, 0.07])], []) };
BODY.boss_dreadnought = { limps: true, byLine: true, blood: '#4a6a1a', drop: 0, sheet: [1, 0, 1, 1], head: [0.35, 2.75, 0, 0.42], body: [[0, 1.3, 0, 0.55], [0, 1.9, 0, 0.65], [0.05, 2.3, 0, 0.6]], limbs: [[leg([-0.3, 2.4, -0.7, 0.3], [-0.2, 1.9, -1.1, 0.28], [0.2, 1.1, -1.2, 0.28], [0.8, 0.7, -1.2, 0.3])], [leg([-0.3, 2.4, 0.7, 0.3], [-0.45, 2.0, 1.1, 0.28], [0.02, 1.1, 1.2, 0.28])], [], []] };
BODY.boss_leviathan = { limps: true, byLine: true, blood: '#8a1a3a', drop: 0, sheet: [1, 0, 1, 1], head: [1.08, 1.22, 0, 0.33], body: [[-0.8, 1.5, 0, 0.5], [0, 1.6, 0, 0.55], [0.55, 1.5, 0, 0.45]], limbs: both([leg([0.92, 1.0, 0.34, 0.1], [1.12, 0.75, 0.45, 0.1], [1.28, 0.55, 0.35, 0.09], [1.34, 0.42, 0.14, 0.07])], []) };
BODY.boss_weaver = { ...BONES, limps: true, blood: '#3a2a3a', drop: 0 }; BODY.bramble = { ...BONES, limps: true, blood: '#5a6a1a', drop: 0 };

/** What these strike with grows on the head: if that goes, it goes too. */
const JAWS = new Set(['charger', 'bile_titan', 'boss_scarab', 'boss_leviathan']);
export const beheaded = (id: string) => (JAWS.has(id) ? HEAD | ARMS : HEAD);
/** It has legs to lose (a Bramblehead floats). */
export const legged = (id: string) => id in BODY && id !== 'bramble';
/** The rest of a limb mask once the two sides of its legs are gone. */
export const crawling = (gone: number) => (gone & LEGS) === LEGS;
/** What a blow is worth with the arms it has left. */
export function armK(gone: number, boss = false): number { const n = (gone & ARM_L ? 1 : 0) + (gone & ARM_R ? 1 : 0); return n ? (n > 1 ? (boss ? HURT.noneBoss : HURT.none) : boss ? HURT.oneBoss : HURT.one) : 1; }
/** Which limb a hit that nobody aimed finds: an index of LIMB_BIT, 'head', or nothing in particular. */
export function stray(type: DamageType, roll: number, side: number): number | 'head' | null {
  if (type === 'explosive') return null; const s = side < 0.5 ? 0 : 1; if (roll < HURT.leg) return 2 + s; if (roll < HURT.leg + HURT.armed) return s; return roll > 1 - HURT.skull ? 'head' : null;
}
export const zoneLimb = (z: HitOpts['zone']): number => (z?.startsWith('core') && z.length > 4 ? +z[4] : z === 'armL' ? 0 : z === 'armR' ? 1 : z === 'legL' ? 2 : z === 'legR' ? 3 : -1);

/** How far (x, y, z) is from a line of points, in its own thicknesses (1 = on its skin). */
export function lineDist(l: readonly Pt[], x: number, y: number, z: number): number {
  let best = Infinity; if (l.length === 1) return Math.hypot(x - l[0][0], y - l[0][1], z - l[0][2]) / l[0][3];
  for (let i = 0; i < l.length - 1; i++) {
    const a = l[i], b = l[i + 1], ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], t = Math.max(0, Math.min(1, ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / (ux * ux + uy * uy + uz * uz || 1)));
    best = Math.min(best, Math.hypot(x - a[0] - ux * t, y - a[1] - uy * t, z - a[2] - uz * t) / (a[3] + (b[3] - a[3]) * t));
  } return best;
}
/** Parts of a model, one code per point: 0 body, 1 head, 2 + i = limb i. */
export const PART_HEAD = 1, PART_LIMB = 2;
/** The part a point of a model without leg joints belongs to (its front limbs and its head; the rest is body). */
export function partAt(B: BodyPlan, x: number, y: number, z: number): number {
  for (let i = 0; i < 2; i++) for (const l of B.limbs[i]) { const d = lineDist(l, x, y, z); if (d < 1.35 && d < lineDist(B.body, x, y, z) * 1.1) return PART_LIMB + i; }
  return B.head && ((lineDist([B.head], x, y, z) < 1.3 && lineDist(B.body, x, y, z) > 0.85) || (!B.limps && x > B.head[0])) ? PART_HEAD : 0; // (what sticks out in front of it goes with the head)
}
/** The limb whose root is nearest to a leg's hip. */
export function limbOfHip(B: BodyPlan, x: number, z: number): number {
  let best = -1, bd = Infinity; for (let i = 0; i < 4; i++) if (!(B.byLine && i < 2)) for (const l of B.limbs[i]) { const d = Math.hypot(l[0][0] - x, l[0][2] - z); if (d < bd) { bd = d; best = i; } } return best;
}
