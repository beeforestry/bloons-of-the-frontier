// t215 DAY OR NIGHT (t250: and morning and sunset): the player picks the time of day when starting a match. Shared by the menus, the save file, the online room
// settings, the 2D map (render/nightLight.ts) and first person (fps/night.ts).
/** '' = as the game sets it: Hive Rounds on El Morro at night, Breakwater at sunset, everything else by day. */
export type DayTime = '' | 'morning' | 'day' | 'sunset' | 'night';
export type Light = 'day' | 'dusk' | 'night' | 'morning' | 'sunset';
export const asTime = (v: unknown): DayTime => (v === 'morning' || v === 'day' || v === 'sunset' || v === 'night' ? v : '');
export const DAY_NIGHT: [DayTime, string][] = [['morning', '🌅 Morning'], ['day', '☀ Day'], ['sunset', '🌇 Sunset'], ['night', '🌙 Night']];
/** The tactical map: the ground is multiplied by this light. */
export const MAP_TINT: Partial<Record<Light, string>> = { morning: '#f6e9d6', sunset: '#e8b795' };
/** El Morro's lighthouse, map px */
export const LIGHTHOUSE: [number, number] = [2300, 1980];
/** The light a match is played in. `ov` = the survival match, if it is one. */
export function lightOf(time: DayTime, map: string, ov: { rounds?: unknown; hiveRounds?: boolean } | null): Light {
  if (time) return time;
  return ov?.rounds ? 'dusk' : ov?.hiveRounds && map === 'morro' ? 'night' : 'day';
}
const KEY = { defense: 'bof.time', survival: 'bof.ovtime' };
export function lastTime(k: keyof typeof KEY): DayTime { try { return asTime(localStorage.getItem(KEY[k])); } catch { return ''; } }
export function keepTime(k: keyof typeof KEY, t: DayTime) { try { localStorage.setItem(KEY[k], t); } catch { /* private mode */ } }
