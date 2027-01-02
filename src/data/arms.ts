// t221: the old weapons a player really handles in first person. A Ranger's bow is drawn while the trigger is held and looses when it is let
// go: the further back the string, the harder the arrow hits. A musketeer's musket is one heavy ball, then the ramrod; the bayonet is for
// whatever got too close. Everybody the player isn't steering keeps shooting at the tier's own rate.
import type { UnitTier } from '../core/types';

export type FpArm = 'bow' | 'musket' | 'dart';
/** What this troop tier holds in its hands (null = anything else). */
export const fpArm = (t: UnitTier): FpArm | null => (t.weapon.type === 'melee' ? null : /bow\b/i.test(t.weapon.name) ? 'bow' : /musket/i.test(t.weapon.name) ? 'musket' : /\bdarts?\b/i.test(t.weapon.name) ? 'dart' : null);

export const BOW = {
  /** seconds from string to cheek, to put the next arrow on the string, and the least a tap draws; at the first tier's rate */ full: 0.7, nock: 0.42, min: 0.2, rate: 1.6,
  /** damage of a snap shot and of a full draw, times the tier's own */ lo: 0.6, hi: 2.4,
};
export const MUSKET = { /** seconds between two shots at the first musket's rate */ period: 1.75, rate: 1.3, /** damage, times the tier's own */ dmg: 5 };
/** t257: Monkey Soldiers throw darts: seconds between two throws at the first tier's rate. */
export const DART = { period: 0.66, rate: 1.5, /** t299: damage of one thrown by hand, times the tier's own: few of them fly, so each one counts */ dmg: 2 };
/** Bayonet thrust: seconds of each part. */
export const STAB = { windup: 0.12, release: 0.16, recover: 0.34 };

/** How fast this tier (stims, stars…) handles its weapon, 1 = first tier. */
export const armPace = (arm: FpArm, t: UnitTier, rateMul: number) => Math.max(0.2, (t.stats.attackRate / { bow: BOW, musket: MUSKET, dart: DART }[arm].rate) * rateMul);
/** Seconds from one shot to the next at the first tier's pace. */
export const armCycle = (arm: FpArm) => (arm === 'bow' ? BOW.nock : arm === 'musket' ? MUSKET.period : DART.period);
/** How far the string is back, 0..1, after `s` seconds of pulling: quick at first, heavy at the end. */
export const drawn = (s: number) => { const k = Math.min(1, Math.max(0, s / BOW.full)); return k * (1.55 - 0.55 * k); };
export const bowDamage = (s: number) => BOW.lo + (BOW.hi - BOW.lo) * Math.min(1, Math.max(0, s / BOW.full));
