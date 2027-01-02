// t257: what a monster is doing with its body right now, for the drawings alone (first person, third person and the map): which attack, when
// it began and how long it gathers itself before the blow. The rules never read it: damage, reach and the moment of the hit are decided
// where they always were (overrun/Overrun.ts, overrun/powers.ts).
import type { Enemy } from '../entities/Enemy';

export type ActKind =
  | 'bite' | 'claws' | 'gore' | 'punch' | 'arms' | 'maul' | 'stab' | 'club' | 'feed' | 'fangs' | 'bomb'
  | 'skitter' | 'pounce' | 'charge' | 'lay' | 'hatch' | 'smoke' | 'bees' | 'wall' | 'road' | 'acid' | 'rain' | 'laser' | 'sweep'
  | 'mend' | 'roll' | 'leap' | 'hiss' | 'burrow' | 'surface' | 'smash' | 'throw' | 'split' | 'rings' | 'web' | 'storm' | 'lash' | 'shed' | 'erupt' | 'carpet' | 'drop' | 'bombs' | 'ram' | 'fireball' | 'flame' | 'roar' | 'slam';
export interface Act { k: ActKind; /** counts up: a new number = a new attack */ n: number; /** game time it began */ at: number; /** seconds it gathers itself before the blow lands */ wind: number; /** map px it points at, if it has a spot of its own */ x?: number; y?: number; ang: number }

/** What each monster's plain hit looks like. */
const HIT: Record<string, ActKind> = { hunter: 'claws', armadillo: 'claws', chupacabra: 'claws', changa: 'claws', charger: 'gore', ironback: 'gore', apiarist: 'punch', bramble: 'arms', bile_titan: 'maul', boss_leviathan: 'maul', boss_scarab: 'stab', boss_dreadnought: 'club', boss_weaver: 'feed', boss_worms: 'fangs', boss_zeppelin: 'bomb', boss_dragon: 'fireball' };
const HITS = new Set<ActKind>(['bite', 'bomb', ...Object.values(HIT)]);
export const hitKind = (id: string): ActKind => HIT[id] ?? 'bite';
/** What ability 1, 2 or 3 of a monster looks like. */
export const POWER: Record<string, ActKind> = {
  scavenger1: 'skitter', hunter1: 'pounce', charger1: 'charge', armadillo1: 'roll', chupacabra1: 'leap', brood1: 'lay', brood2: 'hatch', apiarist1: 'smoke', apiarist2: 'bees', bramble1: 'wall', bramble2: 'road',
  bile_titan1: 'acid', bile_titan2: 'hatch', bile_titan3: 'rain', boss_scarab1: 'laser', boss_scarab2: 'hatch', boss_scarab3: 'sweep', boss_dreadnought1: 'smash', boss_dreadnought2: 'throw', boss_dreadnought3: 'split',
  boss_leviathan1: 'smash', boss_leviathan2: 'hatch', boss_leviathan3: 'rings', boss_weaver1: 'web', boss_weaver2: 'skitter', boss_weaver3: 'storm', boss_worms1: 'lash', boss_worms2: 'shed', boss_worms3: 'erupt',
  boss_zeppelin1: 'carpet', boss_zeppelin2: 'drop', boss_zeppelin3: 'bombs', boss_dragon1: 'flame', boss_dragon2: 'roar', boss_dragon3: 'slam',
};
/** Monster `e` begins attack `k` now; the blow falls `wind` seconds later. The same attack told twice (once foreseen on your own screen, once
 *  by the host) stays one. */
export function act(e: Enemy, k: ActKind | undefined, time: number, wind = 0, spot?: { x: number; y: number }) {
  if (!k) return; const a = e.act;
  if (a && a.k === k && time >= a.at && time - a.at < Math.max(a.wind + 0.3, HITS.has(k) ? 0.22 : 0.6)) { if (spot) { a.x = spot.x; a.y = spot.y; } return; }
  e.act = { k, n: (a?.n ?? 0) + 1, at: time, wind, ang: e.ang, ...(spot ? { x: spot.x, y: spot.y } : {}) };
}
/** A plain hit; `biteN` is what guests are told (one bit of it, net/Sync.ts). */
export function actHit(e: Enemy, time: number) { e.biteN++; act(e, hitKind(e.data.id), time); }
