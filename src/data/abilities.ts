// Player-triggered abilities (HUD cooldown icons, hotkeys 1-3).
import type { AbilityId } from '../core/types';
export interface AbilityData { id: AbilityId; name: string; icon: string; cooldown: number; desc: string }
export const ABILITIES: Record<AbilityId, AbilityData> = {
  stim: { id: 'stim', name: 'Stim', icon: '💉', cooldown: 20, desc: 'Stim pack: +60% fire rate and +40% speed for 6 s (costs 10% HP).' },
  emp: { id: 'emp', name: 'EMP', icon: '⚡', cooldown: 28, desc: 'Local EMP (radius 130): strips energy shields for good and stuns heavy / armored bugs for 2 s.' },
  hijack: { id: 'hijack', name: 'EMP Drop', icon: '🌀', cooldown: 35, desc: 'Aegis Hijack / EMP Drop (radius 180): stuns every heavy or armored enemy for 4 s, pops shields and DISABLES armor while stunned, 30 damage.' },
  rally: { id: 'rally', name: 'Rally', icon: '📯', cooldown: 30, desc: 'Rank-3 veteran war cry (radius 180): heals nearby troops 30% and grants +25% damage for 6 s.' },
  laser_sweep: { id: 'laser_sweep', name: 'Laser Sweep', icon: '🔆', cooldown: 30, desc: 'Apex Laser Scout sweeps a massive laser across a 140° arc (hits aircraft).' },
  nuke: { id: 'nuke', name: 'Sunfall Nuke', icon: '☢', cooldown: 75, desc: 'The destroyer launches a nuke at the strongest enemy. The blast hits every enemy on the map, up to 3 times as hard near the middle.' },
};
export const STIM = { dur: 6, rate: 1.6, speed: 1.4, hpCost: 0.1 };
export const EMP = { radius: 130, stun: 2 };
export const HIJACK = { radius: 180, stun: 4, damage: 30 };
/** Rank-3 veterans: passive +10% fire-rate aura (radius) and the Rally active. */
export const VET_AURA = { radius: 120, rate: 0.1 };
export const RALLY = { radius: 180, heal: 0.3, dmg: 0.25, dur: 6 };
export const SWEEP = { dur: 1.3, arc: 2.45, mult: 4, lenMul: 1.35 };
/** The destroyer's nuke: seconds up off the deck and down on the target, then a blast front that crosses the map (px/s) and hits each enemy
 *  once as it passes. Within `core` px (x the map's reach scale) it hits up to `coreK` times as hard. `first` = seconds before a new ship can
 *  launch, `show` = seconds the cloud stands. */
export const NUKE = { up: 1.3, fall: 2.9, speed: 3600, core: 200, coreK: 3, first: 20, show: 6 };
/** Veterancy: XP per kill; 3 stars max. Each star: +10% dmg, +15% fire rate, +10% max HP. */
export const VET = { thresholds: [5, 15, 35], dmg: 0.1, rate: 0.15, hp: 0.1 };
