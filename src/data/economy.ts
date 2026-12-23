// t198: tower-defense income rules, measured with scripts/econ_sim.mjs. The first waves used to be tight while late waves and
// rows of farms left tens of thousands of credits unspent, so this pays more early and trims the late pile-up.

/** What each further farm of the same player pays, best first (a fused farm takes two places). The last value repeats. */
export const FARM_SHARE = [1, 0.75, 0.5, 0.35, 0.25, 0.15];
/** Farms and Supply Pads pay for this many seconds of each wave: dragging a wave out earns nothing more. */
export const PAY_SECONDS = 120;
/** Bug and balloon rewards: full until wave `from`, then falling evenly to `floor` at wave `to`. */
export const KILL_TAPER = { from: 25, to: 50, floor: 0.5 };

/** Wave-clear bonus: ×`mul` up to wave `full`, back to ×1 at wave `end`. */
export const EARLY_BONUS = { mul: 1.75, full: 10, end: 16 };

export function earlyWaveMul(wave: number): number {
  const k = Math.max(0, Math.min(1, (wave - EARLY_BONUS.full) / (EARLY_BONUS.end - EARLY_BONUS.full)));
  return EARLY_BONUS.mul - (EARLY_BONUS.mul - 1) * k;
}
export function farmShareAt(place: number, fused = false): number {
  const at = (i: number) => FARM_SHARE[Math.min(i, FARM_SHARE.length - 1)];
  return fused ? (at(place) + at(place + 1)) / 2 : at(place);
}
export function killTaper(wave: number): number {
  const k = Math.max(0, Math.min(1, (wave - KILL_TAPER.from) / (KILL_TAPER.to - KILL_TAPER.from)));
  return 1 - (1 - KILL_TAPER.floor) * k;
}
