// 20 waves mixing bloons and hive bugs. Counter-check enemies arrive from wave 4:
// Ironback (armored: needs pierce/explosive/AP), Shield Warden (pop the shield / EMP),
// Hive Gargoyle (air: only what has antiAir hits it). [enemy, count, spacing s, start delay s]
import type { WaveData } from '../core/types';
type Row = [string, number, number, number];
const W = (bonus: number, ...rows: Row[]): WaveData => ({ bonus, groups: rows.map(([enemy, count, spacing, delay]) => ({ enemy, count, spacing, delay })) });

export const WAVES: WaveData[] = [
  W(100, ['red', 14, 0.9, 0], ['scavenger', 6, 0.7, 4]),
  W(110, ['red', 16, 0.6, 0], ['blue', 8, 0.9, 4], ['scavenger', 10, 0.4, 7]),
  W(120, ['blue', 14, 0.6, 0], ['scavenger', 14, 0.35, 3], ['hunter', 3, 2, 8]),
  W(130, ['green', 14, 0.6, 0], ['hunter', 6, 1.2, 4], ['scavenger', 14, 0.3, 8], ['ironback', 2, 3, 10]),
  W(140, ['blue', 22, 0.4, 0], ['green', 10, 0.6, 6], ['brood', 1, 1, 8], ['warden', 2, 3, 10]),
  W(150, ['yellow', 12, 0.7, 0], ['charger', 1, 1, 5], ['scavenger', 16, 0.3, 6], ['gargoyle', 4, 1.4, 9], ['mender', 1, 1, 7]),
  W(160, ['green', 22, 0.4, 0], ['lead', 2, 3, 6], ['hunter', 8, 0.8, 8], ['ironback', 3, 2.5, 4], ['apiarist', 1, 1, 7], ['changa', 1, 1, 10]),
  W(170, ['pink', 10, 0.6, 0], ['lead', 4, 2.2, 3], ['brood', 2, 4, 6], ['warden', 4, 2, 8], ['gargoyle', 4, 1.2, 12], ['rift_carrier', 1, 1, 10]),
  W(180, ['yellow', 24, 0.35, 0], ['ceramic', 3, 2, 8], ['hunter', 10, 0.6, 5], ['ironback', 4, 2, 10], ['gargoyle', 6, 0.9, 6], ['apiarist', 2, 5, 4], ['bramble', 1, 1, 7], ['armadillo', 1, 1, 12]),
  W(200, ['bile_titan', 1, 1, 6], ['pink', 16, 0.45, 0], ['scavenger', 22, 0.25, 3], ['warden', 6, 1.5, 9], ['worm_swarm', 1, 1, 8], ['mender', 2, 5, 5], ['changa', 2, 6, 9]),
  W(210, ['ceramic', 6, 1.4, 0], ['charger', 3, 3, 3], ['pink', 22, 0.3, 6], ['gargoyle', 5, 0.8, 4], ['wyrm_scout', 3, 1.2, 9], ['ironback', 5, 1.6, 10], ['apiarist', 2, 5, 2], ['bramble', 1, 1, 8], ['rift_carrier', 1, 1, 6], ['armadillo', 2, 6, 7]),
  W(220, ['boss_scarab', 1, 1, 12], ['lead', 8, 1.0, 0], ['brood', 3, 3, 3], ['hunter', 14, 0.5, 6], ['warden', 6, 1.4, 5], ['gargoyle', 3, 0.8, 9], ['wyrm_fire', 1, 1, 12], ['mender', 2, 5, 6]),
  W(230, ['pink', 32, 0.22, 0], ['charger', 4, 2, 4], ['ceramic', 8, 1.1, 8], ['ironback', 8, 1.2, 6], ['worm_swarm', 2, 4, 5], ['wyrm_scout', 4, 1.1, 7], ['apiarist', 3, 4, 3], ['bramble', 1, 1, 6], ['armadillo', 2, 6, 9], ['changa', 2, 6, 5]),
  W(260, ['boss_dragon', 1, 1, 10], ['lead', 12, 0.8, 0], ['scavenger', 26, 0.2, 4], ['warden', 8, 1.2, 8], ['gargoyle', 7, 0.6, 3], ['wyrm_scout', 3, 1, 5], ['rift_carrier', 2, 7, 7], ['mender', 2, 5, 6]),
  W(260, ['moab', 1, 1, 4], ['yellow', 24, 0.3, 0], ['hunter', 16, 0.5, 6], ['ironback', 8, 1, 8], ['gargoyle', 6, 0.6, 10], ['wyrm_fire', 2, 4, 9], ['apiarist', 3, 4, 5], ['armadillo', 3, 5, 7]),
  W(270, ['boss_zeppelin', 1, 1, 10], ['ceramic', 14, 0.7, 0], ['charger', 6, 1.6, 4], ['brood', 3, 3, 8], ['warden', 10, 1, 3], ['worm_swarm', 2, 3.5, 6], ['rift_carrier', 1, 1, 14], ['mender', 2, 5, 5], ['changa', 2, 6, 7]),
  W(280, ['bile_titan', 2, 8, 0], ['pink', 36, 0.2, 2], ['hunter', 18, 0.35, 6], ['gargoyle', 7, 0.5, 5], ['wyrm_scout', 4, 1, 4], ['wyrm_iron', 1, 1, 12], ['ironback', 10, 0.9, 10], ['apiarist', 4, 4, 3], ['bramble', 2, 9, 5], ['armadillo', 3, 5, 8]),
  W(300, ['boss_weaver', 1, 1, 12], ['moab', 1, 6, 10], ['charger', 8, 1.2, 0], ['ceramic', 12, 0.7, 4], ['scavenger', 36, 0.15, 6], ['warden', 12, 0.9, 8], ['rift_carrier', 2, 6, 5], ['mender', 3, 4, 5]),
  W(320, ['moab', 3, 7, 0], ['bile_titan', 2, 8, 4], ['lead', 14, 0.6, 6], ['brood', 4, 2.5, 8], ['gargoyle', 9, 0.4, 3], ['wyrm_fire', 3, 3, 6], ['wyrm_iron', 1, 1, 12], ['ironback', 12, 0.8, 9], ['worm_swarm', 3, 3, 5], ['apiarist', 4, 4, 2], ['bramble', 2, 8, 3], ['armadillo', 4, 5, 6], ['changa', 3, 5, 9]),
  W(400, ['boss_dreadnought', 1, 1, 14], ['moab', 4, 6, 0], ['bile_titan', 2, 7, 3], ['charger', 10, 1, 2], ['ceramic', 16, 0.5, 6], ['hunter', 22, 0.3, 9], ['warden', 14, 0.8, 4], ['gargoyle', 10, 0.35, 7], ['wyrm_scout', 5, 0.8, 5], ['wyrm_fire', 3, 3, 9], ['wyrm_iron', 2, 5, 13], ['ironback', 14, 0.7, 11], ['worm_swarm', 3, 2.5, 8], ['mender', 3, 5, 5], ['armadillo', 4, 5, 9]),
];

// ---------------------------------------------------------------------------
// Procedural waves past the hand-authored 20 (and endless Freeplay). Deterministic
// per wave number. Every 10th wave brings a phase boss (rotating Scarab / Zeppelin /
// Dreadnought / Weaver / Cinderwyrm, two at once from wave 50), every 5th a MOAB pack. The finale of a
// difficulty is built by finaleWave().
// ---------------------------------------------------------------------------
function rng(seed: number) { let s = (seed * 2654435761) >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const POOLS: [number, string[]][] = [
  [0, ['pink', 'yellow', 'hunter', 'scavenger', 'ironback', 'warden', 'gargoyle', 'lead', 'ceramic', 'charger', 'brood', 'worm_swarm']],
  [35, ['ceramic', 'lead', 'charger', 'ironback', 'warden', 'gargoyle', 'hunter', 'brood', 'pink', 'worm_swarm']],
  [60, ['ceramic', 'charger', 'ironback', 'warden', 'gargoyle', 'moab', 'bile_titan', 'lead', 'worm_swarm']],
];
const TRIO = ['boss_scarab', 'boss_zeppelin', 'boss_dreadnought'], BOSSES = [...TRIO, 'boss_weaver', 'boss_dragon'];
const HEAVY = new Set(['moab', 'bile_titan', 'charger', 'brood', 'worm_swarm']);
export function procWave(n: number): WaveData {
  const r = rng(n * 97 + 13), pool = [...POOLS].reverse().find(([from]) => n >= from)![1];
  const groups: WaveData['groups'] = [];
  const k = 4 + Math.floor(r() * 3);
  for (let i = 0; i < k; i++) {
    const enemy = pool[Math.floor(r() * pool.length)];
    const base = HEAVY.has(enemy) ? 2 + n / 25 : 10 + n / 4;
    groups.push({ enemy, count: Math.round(base * (0.7 + r() * 0.6)), spacing: HEAVY.has(enemy) ? 2.2 : 0.35 + r() * 0.4, delay: i * 2.5 + r() * 3 });
  }
  if (n % 3 === 0) groups.push({ enemy: 'worm_swarm', count: 1 + Math.floor(n / 18), spacing: 3, delay: 7 });
  if (n % 4 === 1) groups.push({ enemy: 'apiarist', count: 2 + Math.floor(n / 20), spacing: 4, delay: 3 });
  if (n % 4 === 3) groups.push({ enemy: 'bramble', count: 1 + Math.floor(n / 30), spacing: 9, delay: 5 });
  if (n % 4 === 2) groups.push({ enemy: 'rift_carrier', count: 1 + Math.floor(n / 25), spacing: 6, delay: 7 }); // t246
  if (n % 4 === 0) groups.push({ enemy: 'mender', count: 2 + Math.floor(n / 25), spacing: 4, delay: 4 }); // t265
  if (n % 4 === 1) groups.push({ enemy: 'armadillo', count: 2 + Math.floor(n / 20), spacing: 5, delay: 6 }); // t269
  if (n % 4 === 3) groups.push({ enemy: 'changa', count: 2 + Math.floor(n / 24), spacing: 5, delay: 8 }); // t300
  // t274: a flight of small dragons: scouts first, then a spitter or a plated one
  if (n % 3 === 1) groups.push({ enemy: 'wyrm_scout', count: 3 + Math.floor(n / 15), spacing: 1, delay: 5 }, n % 2 ? { enemy: 'wyrm_fire', count: 2 + Math.floor(n / 22), spacing: 3, delay: 8 } : { enemy: 'wyrm_iron', count: 1 + Math.floor(n / 28), spacing: 5, delay: 10 });
  if (n % 5 === 0) groups.push({ enemy: 'moab', count: 1 + Math.floor(n / 30), spacing: 5, delay: 6 });
  if (n % 10 === 0) {
    groups.push({ enemy: BOSSES[(n / 10) % BOSSES.length], count: 1, spacing: 1, delay: 12 });
    if (n >= 50) groups.push({ enemy: BOSSES[(n / 10 + 1) % BOSSES.length], count: 1, spacing: 1, delay: 30 });
  }
  if (n > 100 && n % 20 === 0) groups.push({ enemy: 'boss_leviathan', count: 1, spacing: 1, delay: 20 }); // t258: freeplay
  return { groups, bonus: Math.min(900, 300 + n * 6), boss: n % 10 === 0 };
}
/** The last wave of a difficulty brings the Hive Leviathan (t258: on the shorter runs with less health, see leviK in game/leviathan.ts, and a Zeppelin). */
export function finaleWave(n: number): WaveData {
  const w = procWave(n);
  if (n >= 100) w.groups = [{ enemy: 'boss_leviathan', count: 1, spacing: 1, delay: 8 }, { enemy: 'ceramic', count: 30, spacing: 0.4, delay: 0 }, { enemy: 'charger', count: 8, spacing: 2, delay: 20 }, { enemy: 'gargoyle', count: 14, spacing: 0.8, delay: 26 }];
  else w.groups = [...w.groups.filter((g) => !g.enemy.startsWith('boss_')), { enemy: 'boss_zeppelin', count: 1, spacing: 1, delay: 10 }, { enemy: 'boss_leviathan', count: 1, spacing: 1, delay: 24 }];
  w.boss = true; w.bonus = 0;
  return w;
}
/** Wave list for a run of `total` waves. */
export function buildWaves(total: number): WaveData[] {
  const out: WaveData[] = [];
  for (let n = 1; n <= total; n++) out.push(n === total ? finaleWave(n) : n <= WAVES.length ? { ...WAVES[n - 1], bonus: WAVES[n - 1].bonus || 400 } : procWave(n));
  return out;
}
