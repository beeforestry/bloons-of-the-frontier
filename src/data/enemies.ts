// =============================================================================
// ENEMY DATA: classic layered bloons + original hive-bug designs
// (inspired by sci-fi bug swarms; original painted art in public/assets/v3).
// =============================================================================
import type { EnemyData } from '../core/types';

/** Base (red) bloon speed in px/s; layer speeds are ratios of this. */
export const BLOON_BASE_SPEED = 62;
const B = (o: Partial<EnemyData> & Pick<EnemyData, 'id' | 'name' | 'sprite' | 'hp' | 'speed' | 'color'>): EnemyData => ({
  family: 'bloon', leak: 1, bounty: 1, radius: 14, size: 44, flying: true, ...o,
});
const BUG = (o: Partial<EnemyData> & Pick<EnemyData, 'id' | 'name' | 'sprite' | 'hp' | 'speed' | 'color'>): EnemyData => ({
  family: 'bug', leak: 1, bounty: 2, radius: 12, size: 36, flying: false, meleeDps: 4, swarm: 6, dropChance: 0.04, ...o,
});

export const ENEMIES: Record<string, EnemyData> = Object.fromEntries(
  [
    // ---- Balloons: popping a layer reveals the child. Flying: troops can't block them.
    // Sebastian's BLOON_TYPES layer model: a popped layer DOWNGRADES IN PLACE to its
    // child (same position & path progress). hp / reward / colour are his values;
    // speed = his ratio × our base red speed (62 px/s), applied with dt.
    //   RED 1hp ×1.0 · BLUE 2hp ×1.4 · GREEN 3hp ×1.8 · YELLOW 4hp ×3.2 · PINK 5hp ×3.5
    // (his PINK→PINK loop is fixed: pink downgrades to yellow.)
    B({ id: 'red', name: 'Red Balloon', sprite: 'bloon_red', hp: 1, speed: BLOON_BASE_SPEED * 1.0, color: '#ff3333', bounty: 1 }),
    B({ id: 'blue', name: 'Blue Balloon', sprite: 'bloon_blue', hp: 2, speed: BLOON_BASE_SPEED * 1.4, color: '#3388ff', bounty: 2, children: { id: 'red', count: 1 }, size: 48 }),
    B({ id: 'green', name: 'Green Balloon', sprite: 'bloon_green', hp: 3, speed: BLOON_BASE_SPEED * 1.8, color: '#33cc33', bounty: 3, children: { id: 'blue', count: 1 } }),
    B({ id: 'yellow', name: 'Yellow Balloon', sprite: 'bloon_yellow', hp: 4, speed: BLOON_BASE_SPEED * 3.2, color: '#ffcc00', bounty: 4, children: { id: 'green', count: 1 } }),
    B({ id: 'pink', name: 'Pink Balloon', sprite: 'bloon_pink', hp: 5, speed: BLOON_BASE_SPEED * 3.5, color: '#ff66cc', bounty: 5, children: { id: 'yellow', count: 1 } }),
    B({ id: 'lead', name: 'Lead Balloon', sprite: 'bloon_lead', hp: 6, speed: 50, color: '#5b6270', lead: true, children: { id: 'pink', count: 2 }, bounty: 3, size: 48, scrap: 2 }),
    B({ id: 'ceramic', name: 'Ceramic Balloon', sprite: 'bloon_ceramic', hp: 22, speed: 70, color: '#e9e4dc', children: { id: 'pink', count: 2 }, bounty: 4, size: 50, radius: 16, scrap: 3 }),
    B({ id: 'moab', name: 'Sky Colossus', sprite: 'bloon_moab', hp: 400, speed: 24, color: '#5aa0e8', children: { id: 'ceramic', count: 4 }, bounty: 40, size: 124, radius: 36, boss: true, heavy: true, scrap: 30 }),
    // ---- Hive bugs: ground units; troops block & fight them.
    BUG({ id: 'scavenger', name: 'Scavenger', sprite: 'bug_scavenger', hp: 4, speed: 92, color: '#d9792b', swarm: 16, meleeDps: 3, size: 30, radius: 10 }),
    BUG({ id: 'hunter', name: 'Hunter', sprite: 'bug_hunter', hp: 14, speed: 66, color: '#c4562b', leap: { every: 3.5, distance: 95 }, meleeDps: 7, bounty: 5, size: 42, swarm: 10 }),
    BUG({ id: 'charger', name: 'Charger', sprite: 'bug_charger', heavy: true, scrap: 12, hp: 90, speed: 44, color: '#8a5a2b', frontArmor: true, meleeDps: 14, bounty: 15, leak: 5, size: 66, radius: 20, swarm: 2, dropChance: 0.3 }),
    BUG({ id: 'brood', name: 'Brood Sac', sprite: 'bug_brood', hp: 70, speed: 30, color: '#b38a2e', spawns: { id: 'scavenger', every: 5, count: 3 }, meleeDps: 4, bounty: 14, leak: 4, size: 58, radius: 18, swarm: 2, dropChance: 0.3 }),
    BUG({ id: 'bile_titan', name: 'Bile Titan', sprite: 'bug_titan', heavy: true, scrap: 40, hp: 900, speed: 18, color: '#6a7d2a', boss: true, acid: { every: 4, damage: 30, range: 170 }, meleeDps: 25, bounty: 80, leak: 40, size: 128, radius: 36, swarm: 0, children: { id: 'scavenger', count: 4 }, dropChance: 1 }),
    // ---- t24 counters: armored (pierce/explosive/AP), shielded (pop shield / EMP), aircraft (AA only)
    BUG({ id: 'ironback', name: 'Ironback', sprite: 'bug_ironback', hp: 60, speed: 40, color: '#6f7780', armored: 0.8, heavy: true, scrap: 10, meleeDps: 12, bounty: 14, leak: 4, size: 64, radius: 20, swarm: 2, dropChance: 0.2 }),
    BUG({ id: 'warden', name: 'Shield Warden', sprite: 'bug_warden', hp: 40, shield: 50, speed: 46, color: '#46c6e8', heavy: true, scrap: 8, meleeDps: 8, bounty: 12, leak: 3, size: 58, radius: 18, swarm: 3, dropChance: 0.2 }),
    // t202: area debuffer: his smoke makes towers and troops fire 30 % slower. Kill him first, or move the troops out.
    BUG({ id: 'apiarist', name: 'Futuristic Beekeeper', sprite: 'bug_apiarist', hp: 90, speed: 50, color: '#d9b36a', smoker: { every: 5.5, radius: 460, cloud: 6, last: 4.5, slow: 0.3 }, meleeDps: 5, bounty: 22, leak: 3, scrap: 6, size: 62, radius: 14, swarm: 0, dropChance: 0.25 }),
    // t265: Mender Beetle: gives hurt bugs 12 % of their health back every 3.2 s and balloons a lost layer (MEND in game/mender.ts). Kill it first.
    BUG({ id: 'mender', name: 'Mender Beetle', sprite: 'bug_mender', mender: true, hp: 80, speed: 46, color: '#2fbf6a', scrap: 6, meleeDps: 4, bounty: 20, leak: 3, size: 64, radius: 17, swarm: 3, dropChance: 0.25 }),
    // t269: Boulder Armadillo: from the front only a fifth of a hit gets through; every 7 s he curls up and rolls in a straight line (ROLL in game/roller.ts). Shoot him from the side, or while he sits dazed.
    BUG({ id: 'armadillo', name: 'Boulder Armadillo', sprite: 'bug_armadillo', roller: true, heavy: true, hp: 120, speed: 42, color: '#a8683a', scrap: 10, meleeDps: 12, bounty: 24, leak: 5, size: 72, radius: 19, swarm: 0, dropChance: 0.3 }),
    // t289: Chupacabra: at night he leaves the road for a troop that stands alone, holds it and heals on it; three troops together scare him (CHUPA in game/chupa.ts). By day he only walks and is softer.
    BUG({ id: 'chupacabra', name: 'Chupacabra', sprite: 'bug_chupacabra', prowler: true, hp: 110, speed: 62, color: '#8a7a6c', scrap: 9, meleeDps: 11, bounty: 24, leak: 4, size: 68, radius: 16, swarm: 0, dropChance: 0.3 }),
    // t300: Changa: digs in before the first turrets, troops or walls it meets and comes up behind them; only explosions reach it down there (DIG in game/digger.ts).
    BUG({ id: 'changa', name: 'Changa', sprite: 'bug_changa', digger: true, hp: 115, speed: 50, color: '#8a5a34', scrap: 7, meleeDps: 9, bounty: 20, leak: 4, size: 66, radius: 17, swarm: 0, dropChance: 0.25 }),
    // t270: Mirror Stalker: survival only. It looks like the player it hunts and moves only while they look away (MIRROR in game/mirror.ts; its picture is that player, never this one).
    BUG({ id: 'mirror', name: 'Mirror Stalker', sprite: 'bug_lancer', mirror: true, hp: 80, speed: 0, color: '#dfe6f2', scrap: 0, meleeDps: 0, bounty: 0, leak: 0, size: 40, radius: 9, swarm: 0, dropChance: 0 }),
    // t244: Bramblehead: barriers across the lane, detours that cut its corners, balloon bombs for the closest troop or tower (game/vines.ts).
    BUG({ id: 'bramble', name: 'Bramblehead', sprite: 'bug_bramble', hp: 260, speed: 32, color: '#8a8a4a', heavy: true, scrap: 14, meleeDps: 15, bounty: 38, leak: 8, size: 92, radius: 18, swarm: 0, dropChance: 0.5 }),
    BUG({ id: 'vine_wall', name: 'Vine barrier', sprite: 'vine_wall', vine: 'wall', hp: 150, speed: 0, color: '#6b7a3a', meleeDps: 0, bounty: 3, leak: 0, size: 96, radius: 17, swarm: 0, dropChance: 0 }),
    B({ id: 'vine_bomb', name: 'Balloon bomb', sprite: 'vine_bomb', vine: 'bomb', hp: 12, speed: 0, color: '#c8a06a', bounty: 1, leak: 0, size: 42, radius: 11 }),
    BUG({ id: 'hive_nest', name: 'Hive nest', sprite: 'hive_nest', nest: true, hp: 300, speed: 0, color: '#8a5a34', heavy: true, meleeDps: 0, bounty: 40, leak: 0, size: 120, radius: 26, swarm: 0, dropChance: 0 }), // t251: survival only (overrun/nests.ts)
    // t246: Rift Lancers come by dropship (game/rift.ts): shoot the ship down before its doors open and they never land.
    BUG({ id: 'rift_lancer', name: 'Rift Lancer', sprite: 'bug_lancer', hp: 56, speed: 62, color: '#8a5ad0', scrap: 3, meleeDps: 12, bounty: 9, leak: 3, size: 74, radius: 15, swarm: 4, dropChance: 0.1 }),
    BUG({ id: 'rift_carrier', name: 'Rift Carrier', sprite: 'rift_carrier', ship: true, hp: 40, speed: 0, color: '#8a5ad0', flying: true, air: true, heavy: true, scrap: 14, meleeDps: 0, bounty: 30, leak: 0, size: 190, radius: 40, swarm: 0, dropChance: 0.6 }),
    // ---- t28 multi-phase bosses. Phase 1: heavy plating + energy shield. Phase 2 (<50% HP):
    // sub-wave spawns and attacks that target YOUR turrets & troops. A Charmcap can turn them once they are nearly beaten (t235).
    BUG({ id: 'boss_scarab', name: 'Heavy Scarab Walker', sprite: 'boss_scarab', hp: 1000, shield: 200, speed: 15, color: '#8a6f4a', boss: true, heavy: true, scrap: 70,
      meleeDps: 30, bounty: 180, leak: 60, size: 230, radius: 52, swarm: 0, dropChance: 1,
      bossKit: { armor1: 0.5, armor2: 0.2, spawn: 'hunter', spawnCount: 4, spawnEvery: 7, attack: 'laser', attackEvery: 5.5, attackDamage: 50, attackRadius: 460 } }),
    B({ id: 'boss_zeppelin', name: 'Giant Balloon Zeppelin', sprite: 'boss_zeppelin', hp: 2000, shield: 350, speed: 13, color: '#7a5ae8', boss: true, heavy: true, scrap: 70,
      bounty: 200, leak: 70, size: 240, radius: 56, children: { id: 'moab', count: 2 }, dropChance: 1,
      bossKit: { armor1: 0.55, armor2: 0.15, spawn: 'ceramic', spawnCount: 3, spawnEvery: 6, attack: 'bombs', attackEvery: 4.5, attackDamage: 55, attackRadius: 380 } }),
    BUG({ id: 'boss_dreadnought', name: 'Zombie Dreadnought', sprite: 'boss_dreadnought', hp: 2400, shield: 300, speed: 11, color: '#5d7a3a', boss: true, heavy: true, scrap: 90,
      meleeDps: 40, bounty: 260, leak: 80, size: 250, radius: 58, swarm: 0, dropChance: 1, children: { id: 'charger', count: 3 },
      bossKit: { armor1: 0.65, armor2: 0.25, spawn: 'scavenger', spawnCount: 8, spawnEvery: 5, attack: 'smash', attackEvery: 4.5, attackDamage: 90, attackRadius: 210 } }),
    // t217: The Weaver. Its webs hook troops and towers from far away: they shoot (and walk) slower and are drawn in, and it eats what it reaches.
    BUG({ id: 'boss_weaver', name: 'The Weaver', sprite: 'boss_weaver', hp: 1150, shield: 200, speed: 19, color: '#2c2a30', boss: true, heavy: true, scrap: 70,
      webber: { every: 4.2, range: 330, pull: 20, stray: 110 }, meleeDps: 32, bounty: 190, leak: 60, size: 190, radius: 34, swarm: 0, dropChance: 1,
      bossKit: { armor1: 0.4, armor2: 0.15, spawn: 'scavenger', spawnCount: 6, spawnEvery: 8, attack: 'web', attackEvery: 6, attackDamage: 0, attackRadius: 380 } }),
    // t272: Cinderwyrm, the black dragon (game/dragon.ts): strafes with fire, lands on your towers, roars, calls its young. On the ground its belly is open.
    BUG({ id: 'boss_dragon', name: 'Cinderwyrm, the Black Dragon', sprite: 'boss_dragon', drake: true, flying: true, hp: 1700, shield: 250, speed: 21, color: '#2a2422', boss: true, heavy: true, scrap: 90,
      meleeDps: 40, bounty: 240, leak: 70, size: 250, radius: 50, swarm: 0, dropChance: 1,
      bossKit: { armor1: 0.35, armor2: 0.15, spawn: 'wyrm_scout', spawnCount: 4, spawnEvery: 99, attack: 'bombs', attackEvery: 99, attackDamage: 85, attackRadius: 440, frenzy: true } }),
    // t243: the Worm King: survival's own boss (and yours to turn into). Its heap tears apart as it is hurt (KING in overrun/data.ts).
    BUG({ id: 'boss_worms', name: 'Worm King', sprite: 'worm_swarm', hp: 1500, speed: 20, color: '#7a0c13', boss: true, heavy: true, scrap: 70, meleeDps: 34, bounty: 200, leak: 60, size: 150, radius: 40, swarm: 0, dropChance: 1 }),
    // FINAL BOSS (wave 100 on Hard / Impoppable; freeplay milestones): three phases via
    // bossKit (phase 2 at 50%) + a phase-3 frenzy below 20% (see Enemy.updateBoss).
    BUG({ id: 'boss_leviathan', name: 'Hive Leviathan — Final Boss', sprite: 'boss_leviathan', hp: 9000, shield: 1500, speed: 8, color: '#b03a5a', boss: true, heavy: true, scrap: 250,
      meleeDps: 80, bounty: 1500, leak: 9999, size: 380, radius: 84, swarm: 0, dropChance: 1, children: { id: 'boss_scarab', count: 2 },
      bossKit: { armor1: 0.7, armor2: 0.3, spawn: 'charger', spawnCount: 4, spawnEvery: 6, attack: 'smash', attackEvery: 4, attackDamage: 140, attackRadius: 260, frenzy: true } }),
    BUG({ id: 'gargoyle', name: 'Hive Gargoyle', sprite: 'bug_gargoyle', hp: 16, speed: 78, color: '#9a6bd1', flying: true, air: true, acid: { every: 3.2, damage: 6, range: 150 }, meleeDps: 0, bounty: 6, leak: 2, size: 54, radius: 16, swarm: 0, dropChance: 0.05 }),
    // t274: the black dragon's young (WYRMS in game/dragon.ts): they fly the air lanes and breathe short bursts of fire.
    BUG({ id: 'wyrm_scout', name: 'Cinder Scout', sprite: 'wyrm_scout', hp: 26, speed: 92, color: '#c98a3a', flying: true, air: true, wyrm: true, meleeDps: 0, bounty: 8, leak: 2, size: 62, radius: 17, swarm: 0, dropChance: 0.08 }),
    BUG({ id: 'wyrm_fire', name: 'Ember Spitter', sprite: 'wyrm_fire', hp: 90, speed: 54, color: '#b3261a', flying: true, air: true, wyrm: true, meleeDps: 0, bounty: 17, leak: 4, size: 78, radius: 21, swarm: 0, dropChance: 0.2 }),
    BUG({ id: 'wyrm_iron', name: 'Ironscale', sprite: 'wyrm_iron', hp: 170, shield: 60, armored: 0.4, speed: 38, color: '#6f8296', heavy: true, scrap: 10, flying: true, air: true, wyrm: true, meleeDps: 0, bounty: 30, leak: 6, size: 98, radius: 26, swarm: 0, dropChance: 0.3 }),
    BUG({ id: 'worm_swarm', name: 'Worm Swarm', sprite: 'worm_swarm', hp: 95, speed: 60, color: '#8e141b', meleeDps: 11, bounty: 18, leak: 4, size: 54, radius: 17, swarm: 8, dropChance: 0.25, split: { hpFrac: 0.28, count: 2, speedMul: 1.32, scale: 0.68, minHp: 14 } }),
  ].map((e) => [e.id, e]),
);

/** Boss health in every mode: three quarters of the previously tuned values. Applied once, before difficulty, wave and player scaling. */
export const BOSS_HP_FACTOR = 0.75;
for (const e of Object.values(ENEMIES)) if (e.boss) e.hp *= BOSS_HP_FACTOR;

/** Total HP including every child layer (used for Strong targeting + leak math). */
export function totalStrength(id: string): number {
  const e = ENEMIES[id];
  return e.hp + (e.children ? e.children.count * totalStrength(e.children.id) : 0);
}
/** Lives lost if this enemy (and everything inside it) leaks. */
export function totalLeak(id: string): number {
  const e = ENEMIES[id];
  return e.leak + (e.children && e.family === 'bloon' ? e.children.count * totalLeak(e.children.id) : 0);
}
