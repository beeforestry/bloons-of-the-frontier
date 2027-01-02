// GMMG-48 DAY/NIGHT CYCLE: whatever time the player picks is only where the match starts. From there the clock runs on by itself:
// day -> sunset -> night -> dawn -> day, one full turn every CYCLE_SECONDS of play. Everything here is a pure function of the match
// clock (g.time, the host's in multiplayer), so every player sees the same hour and the spawns shift the same way for everyone.
import { lightOf, type DayTime, type Light } from './daytime';

/** One full day -> sunset -> night -> dawn -> day, in seconds of play. */
export const CYCLE_SECONDS = 300;

/** Where each starting light sits on the clock, in turns (0 = sunrise, 0.25 = noon, 0.5 = sunset, 0.75 = midnight). */
const START: Record<Light, number> = { morning: 0.07, day: 0.25, dusk: 0.47, sunset: 0.5, night: 0.75 };
export type Phase = 'dawn' | 'day' | 'sunset' | 'night';

export interface Clock { time: number; dayTime: DayTime; map: { id: string }; overrun: { rounds?: unknown; hiveRounds?: boolean } | null; cycleRate?: number; cycleShift?: number }

/** The light the match started in (the pick, or the mode's own). */
export const startLight = (g: Clock): Light => lightOf(g.dayTime, g.map.id, g.overrun);

/** Clock position in turns, 0..1. */
export function clockAt(g: Clock): number {
  const t = START[startLight(g)] + (g.time * (g.cycleRate ?? 1) + (g.cycleShift ?? 0)) / CYCLE_SECONDS;
  return t - Math.floor(t);
}

const sm = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** How far into the night it is: 0 = full day, 1 = full night. The sunset (0.5) is still warm and only a little dim; it gets dark
 *  just after it, and the dawn brightens before sunrise. */
export function nightness(u: number): number {
  if (u < 0.5) return 1 - sm(0.0, 0.1, u);
  return sm(0.47, 0.6, u) * (1 - sm(0.9, 1.0, u));
}
/** Visual darkness only: dawn brightens before sunrise. nightness() still controls spawning and other gameplay. */
export function visualNightness(u: number): number {
  // The gameplay curve drops back to full night at sunrise (u = 0). The picture instead keeps brightening through it.
  if (u >= 0.88) return 1 - sm(0.88, 1.0, u);
  if (u < 0.1) return 0;
  return nightness(u);
}
/** Warm dawn colours, independent of the spawn clock. */
export function dawnWeight(u: number): number {
  return u >= 0.5 ? sm(0.9, 0.96, u) : 1 - sm(0.03, 0.14, u);
}

/** 0..1 weight of the warm low-sun colours: peaks at sunrise and at sunset. */
export function goldenness(u: number): number {
  const d = (c: number) => { let x = Math.abs(u - c); if (x > 0.5) x = 1 - x; return x; };
  return Math.min(1, Math.max(0, 1 - d(0.03) / 0.12) ** 1.2 + Math.max(0, 1 - d(0.5) / 0.12) ** 1.2);
}
/** Evening side: the warm tint is the sunset one after noon, the morning one before. */
export const evening = (u: number) => u >= 0.27 && u < 0.8;

export function phaseAt(u: number): Phase {
  if (u < 0.14) return 'dawn';
  if (u < 0.42) return 'day';
  if (u < 0.6) return 'sunset';
  if (u < 0.92) return 'night';
  return 'dawn';
}
export const PHASE_ICON: Record<Phase, string> = { dawn: '🌅', day: '☀', sunset: '🌇', night: '🌙' };
export const PHASE_NAME: Record<Phase, string> = { dawn: 'Dawn', day: 'Day', sunset: 'Sunset', night: 'Night' };

/** Regular mobs: ~1.4x by day, ~0.8x at night. */
export const mobMul = (n: number) => 1.4 - 0.6 * n;
/** Bosses: fewer by day (~0.6x), ~2x at night. */
export const bossMul = (n: number) => 0.6 + 1.4 * n;

export interface Mix { u: number; n: number; phase: Phase; mob: number; boss: number }
export function mixOf(g: Clock): Mix { const u = clockAt(g), n = nightness(u); return { u, n, phase: phaseAt(u), mob: mobMul(n), boss: bossMul(n) }; }

/** Deterministic rounding: the fraction left over is kept as a carry, so a long run averages exactly the multiplier (no random, same on every machine). */
export function carryRound(x: number, carry: { v: number }): number {
  const y = x + carry.v, r = Math.floor(y + 0.5); carry.v = y - r; return Math.max(0, r);
}
