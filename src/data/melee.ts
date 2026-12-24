// t214: sword fighting. Every blow has a wind-up (it can be feinted), a release in which the blade itself travels through space and cuts
// whatever it meets, and a recovery that a combo skips. Shared by the rules (overrun/melee.ts), the first-person arms and the 3D knight.
export type SwingKind = 'slashR' | 'slashL' | 'over' | 'stab' | 'bash';
export const SWING_IDS: readonly SwingKind[] = ['slashR', 'slashL', 'over', 'stab', 'bash'];
export interface SwingSpec {
  /** seconds */ windup: number; release: number; recover: number;
  /** metres from the fighter's middle to the tip */ reach: number;
  /** bearing of the blade at the start and end of the release, radians from the aim (+ = to the fighter's right) */ from: number; to: number;
  /** how wide the blade counts to either side of its bearing (radians) */ half: number;
  /** damage to what one blow doesn't simply kill (bosses, players turned monster) */ boss: number;
}
/** slashR starts on the fighter's right and cuts to the left; slashL comes back; `over` falls from above; `stab` runs through a line; `bash` is the shield / a kick (no kill: it shoves and stuns). */
export const SWINGS: Record<SwingKind, SwingSpec> = {
  slashR: { windup: 0.30, release: 0.26, recover: 0.34, reach: 3.3, from: 1.45, to: -1.45, half: 0.12, boss: 1 },
  slashL: { windup: 0.28, release: 0.26, recover: 0.34, reach: 3.3, from: -1.45, to: 1.45, half: 0.12, boss: 1 },
  over: { windup: 0.38, release: 0.22, recover: 0.42, reach: 3.7, from: 0.12, to: -0.12, half: 0.34, boss: 1.6 },
  stab: { windup: 0.30, release: 0.20, recover: 0.36, reach: 4.6, from: 0, to: 0, half: 0.17, boss: 1.3 },
  bash: { windup: 0.14, release: 0.14, recover: 0.30, reach: 2.6, from: 0.5, to: -0.5, half: 0.3, boss: 0.15 },
};
/** What a fighter is doing right now. The models only read it; everything they show is a function of this. */
export interface MeleeState {
  /** the blow under way, its phase (0 wind-up, 1 release, 2 recovery) and how far through that phase, 0..1 */
  swing: SwingKind | null; phase: 0 | 1 | 2; k: number;
  /** guard: 0 down, 1 fully raised (shield, or the flat of the blade for those without one) */ block: number;
  /** what's left of the shield, 0..1 (0 = broken: hangs low until it recovers); -1 = no shield */ shield: number;
  /** just stopped something: 1 falling to 0 in about a quarter of a second */ jolt: number;
  /** perfect parry: 1 falling to 0 in about half a second */ parry: number;
}
export const idleMelee = (shield = -1): MeleeState => ({ swing: null, phase: 0, k: 0, block: 0, shield, jolt: 0, parry: 0 });
/** The blade's bearing in the release, k = 0..1: it accelerates out of the wind-up and carries through. */
export const bladeAt = (s: SwingSpec, k: number) => { const e = k * k * (3 - 2 * k) * 0.55 + k * 0.45; return s.from + (s.to - s.from) * e; };
