// First-person weapon feel: the tuning for how the gun in your hands moves (look sway, walk bob,
// spring recoil with camera punch, sprint / aim-down-sights poses, weapon raise, perk drink) and
// how enemies react on screen (smooth turning, hit flinch, bite lunge, spawning out of the ground).
// All procedural — no new art. Possess.ts drives it every frame.

/** A damped spring (semi-implicit Euler): x chases `target`, v is its velocity. */
export interface Spring { x: number; v: number }
export function spring(s: Spring, target: number, k: number, c: number, dt: number) {
  // fixed 1/120 s sub-steps: stable (and the same feel) at any frame rate
  const n = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (-(s.x - target) * k - s.v * c) * h; s.x += s.v * h; }
}
/** Smoothstep-style ease for 0..1 poses. */
export const ease = (t: number) => t * t * (3 - 2 * t);

export const WEAPON_FEEL = {
  /** gun lag per (px/s) of look speed, and its cap (m) */
  sway: 0.000035, swayMax: 0.045, swayK: 160, swayC: 18,
  /** walk bob amplitude (m): idle breathing / walking / sprinting; camera head bob (m) */
  bobIdle: 0.004, bobWalk: 0.016, bobSprint: 0.034, headBob: 0.035,
  /** recoil springs (gun) and camera punch springs */
  recoilK: 220, recoilC: 22, punchK: 130, punchC: 15,
  /** view jolt when you take damage (rad, scaled by the hit) */
  hurtPunch: 0.05,
  /** iron-sight ADS: FOV, and gun position as a fraction of the hip position (x goes to 0 = centre) */
  adsFov: 54, adsY: 0.95, adsZ: 1.3,
  /** sprint: extra FOV */
  sprintFov: 6,
  /** weapon raise speed (1/s) and perk drink length (s) */
  raiseSpeed: 2.6, drinkDur: 1.15,
};

/** How a gun is carried at a run: where it shifts to (m) and how it turns (rad, XYZ). */
export const RUN_POSE = { x: 0.06, y: -0.05, z: 0.03, rx: -0.32, ry: 0.55, rz: -0.25 };

/** Per-weapon recoil: gun kick back (m), muzzle climb (rad), random side (rad), camera punch (rad). */
export interface RecoilProfile { back: number; climb: number; side: number; cam: number }
export function recoilProfile(kind: string, bug = false): RecoilProfile {
  if (bug) return { back: -0.05, climb: -0.1, side: 0.04, cam: -0.006 }; // jaws snap forward
  if (kind === 'own_bow') return { back: -0.03, climb: 0.02, side: 0.02, cam: 0.004 }; // t221: the bow springs forward
  if (kind === 'own_dart') return { back: -0.02, climb: -0.03, side: 0.02, cam: 0.005 }; // t257: the throw pulls the view along
  if (kind === 'own_musket') return { back: 0.13, climb: 0.2, side: 0.05, cam: 0.034 };
  if (kind === 'own_rocket') return { back: 0.045, climb: 0.055, side: 0.05, cam: 0.011 }; // six in a row: each a short push
  if (kind === 'own_ak') return { back: 0.06, climb: 0.075, side: 0.045, cam: 0.011 };
  if (/cannon|scorpion|rocket|sniper|marksman/.test(kind)) return { back: 0.11, climb: 0.16, side: 0.05, cam: 0.03 };
  if (/chingun|rotary|mounted_mg|raider_mg|beam/.test(kind)) return { back: 0.025, climb: 0.025, side: 0.03, cam: 0.004 };
  return { back: 0.05, climb: 0.06, side: 0.035, cam: 0.009 };
}

/** Enemy reactions in first person. */
export const ENEMY_FEEL = {
  /** turn rate toward the facing the sim wants (1/s) */
  turn: 9,
  /** hit flinch: decay (1/s), lean back (rad), push back (× body size), swell, red tint */
  flinchDecay: 7, flinchLean: 0.26, flinchPush: 0.1, flinchSwell: 0.06, flinchTint: 0.55,
  /** bite lunge: length (s), reach (× body size), dip (rad) */
  lungeDur: 0.3, lungeReach: 0.45, lungeDip: 0.28,
  /** spawn: rise out of the ground (s), how deep it starts (× body size) */
  emergeDur: 0.75, emergeDepth: 1.1,
  /** body bob / rock in step with the leg gait (× body size, rad) */
  stepBob: 0.035, stepRock: 0.05,
};
