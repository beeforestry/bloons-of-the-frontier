// =============================================================================
// t78 OVERRUN — first-person PvEvP survival (data only, no DOM / three.js).
//  Survivors pick a Vanguard unit (infantry or vehicle) and spawn together in first
//  person; AI hive bugs hunt them across the map. A fallen survivor picks a monster
//  class and comes back hunting the rest. Kills earn points; survivors spend points
//  on base-tier towers placed from the tactical (2D) map. Survive the timer to win.
// =============================================================================

/** Playable survivor units (internal unit ids; display names are the in-game ones). */
import { TUNNEL } from '../data/tunnels';
import { BOSS_HP_FACTOR, ENEMIES } from '../data/enemies';

export interface OvUnit { id: string; name: string; role: string; hp: number; /** armour cap + damage multiplier in Overrun */ armor: number; dmg: number; vehicle?: boolean; blurb: string; portrait: string; body: number; /** t214: perks this class starts with (ids of fps/perks.ts): the less health, the more */ perks?: string[]; /** share of the shield bar on its card; t257: also = fights with a shield and a blade or hammer */ shield?: number; /** t257: keeps its own weapon in Breakwater instead of the rack rifles */ own?: true; /** t257: walking speed x its tower defense one */ pace?: number }
export const OV_UNITS: OvUnit[] = [
  { id: 'marine', name: 'Frontier Marines', role: 'Rifleman', hp: 1500, armor: 1, dmg: 1.3, blurb: 'Assault rifle, hits air + ground. The least armour and the most training: three perks from the start.', portrait: 'assets/v3/marine_0.webp', body: 0.45, perks: ['fasthands', 'extmag', 'hollowpoint'] },
  { id: 'odst', name: 'Orbital Drop Troopers', role: 'Shock trooper', hp: 1600, armor: 1, dmg: 1.2, blurb: 'Fast SMG trooper. Q: Stim (+fire rate, +speed) · 2: EMP.', portrait: 'assets/v3/odst_0.webp', body: 0.45, perks: ['fasthands', 'sprintboost'] },
  { id: 'spartan', name: 'Aegis Operative', role: 'Heavy hero', hp: 1800, armor: 3, dmg: 1, blurb: 'Piercing Aegis Beam melts lines of bugs. Slow to turn a crowd.', portrait: 'assets/v3/spartan_0.webp', body: 0.5, perks: ['extmag'] },
  { id: 'knight', name: 'Knight', role: 'Swordsman', hp: 3600, armor: 3, dmg: 1, blurb: 'His longsword fells every normal bug it touches, whole packs at a time. The shield throws projectiles back and mends with every kill. No gun.', portrait: 'assets/v3/line_watch_1.webp', body: 0.5, shield: 1920, own: true },
  // t257: the rest of the troops on foot, each with the weapon it carries in tower defense
  { id: 'paladin', name: 'Paladin Captain', role: 'Hammer', hp: 4000, armor: 3, dmg: 1, blurb: 'A warhammer that shakes the ground: each blow also hurts and shoves whatever stands around it, and the overhead slam floors a whole pack. Slower than the Knight, harder on bosses. Shield, no gun.', portrait: 'assets/v3/paladin_0.webp', body: 0.5, shield: 1920, own: true, pace: 1.24 },
  { id: 'ranger', name: 'Frontier Ranger', role: 'Archer', hp: 1400, armor: 1, dmg: 1.35, blurb: 'Longbow: hold to draw, let go to shoot. A full draw hits hardest and reaches farther than any rifle, aircraft too. Never reloads.', portrait: 'assets/v3/ranger_0.webp', body: 0.45, perks: ['hollowpoint'], own: true },
  { id: 'musketeer', name: 'Musketeer', role: 'Musket + bayonet', hp: 1700, armor: 2, dmg: 1.2, blurb: 'One huge ball fells most bugs and tears into a boss, then the ramrod. C thrusts the bayonet through whatever got too close.', portrait: 'assets/v3/line_watch_2.webp', body: 0.45, perks: ['fasthands'], own: true },
  { id: 'monkey_soldier', name: 'Monkey Soldier', role: 'Dart thrower', hp: 1300, armor: 1, dmg: 1.3, blurb: 'The quickest on their feet. Hold to keep throwing: one dart drops a Hunter. Never reloads.', portrait: 'assets/v3/monkey_soldier_0.webp', body: 0.4, perks: ['sprintboost', 'fasthands'], own: true },
  { id: 'antitank', name: 'Anti-Tank Trooper', role: 'Rockets + AK-47', hp: 2300, armor: 3, dmg: 1.1, blurb: 'Heavy plate and two weapons. Q swaps the AK-47 for the launcher: one pull sends six rockets, aircraft too, then it loads for 7 seconds. Slow on foot, made for bosses.', portrait: 'assets/v3/antitank_0.webp', body: 0.5, perks: ['fasthands'], own: true },
  { id: 'warthog', name: 'Raider Buggy', role: 'Fast vehicle', hp: 2400, armor: 2, dmg: 1.1, vehicle: true, blurb: 'Fastest unit. Chaingun fires on the move — kite the swarm.', portrait: 'assets/v3/warthog_0.webp', body: 1.9 },
  { id: 'scorpion', name: 'Bulwark Scorpion', role: 'Heavy vehicle', hp: 3200, armor: 3, dmg: 0.7, vehicle: true, blurb: 'Slow tank. 90mm HE hits hardest of all and blasts whole packs; reloads slowly.', portrait: 'assets/v3/scorpion_0.webp', body: 2.5 },
];
export const ovUnit = (id: string) => OV_UNITS.find((u) => u.id === id) ?? OV_UNITS[0];
/** t257: the classes that hold a shield and a blade or hammer (Knight, Paladin). */
export const ovShield = (id: string) => ovUnit(id).shield != null;
/** t257: survival's guns reach farther than a thrown dart does in tower defense: x its own range here. */
export const OV_REACH: Record<string, number> = { monkey_soldier: 1.4 };
/** t257: the Farmhand can't fight and nothing can hurt it, so in survival it isn't somebody to play: one follows the team and mends its towers.
 *  followM: how far behind it stays; workM: how far from the team it goes for a damaged tower; hopM: left further behind than this, it catches up at once; mend: x its tower defense repair (towers have more health here). */
export const HELPER = { followM: 3.2, workM: 22, hopM: 34, mend: 5 } as const;

/** AI-monster bite stats (per bite; discrete hits so armour reads like it does in the main game). */
export const OV_BITE: Record<string, { dmg: number; every: number }> = {
  scavenger: { dmg: 5, every: 0.7 }, hunter: { dmg: 9, every: 0.8 }, charger: { dmg: 20, every: 1.0 }, brood: { dmg: 6, every: 0.8 },
  ironback: { dmg: 14, every: 1.0 }, warden: { dmg: 9, every: 0.9 }, mender: { dmg: 6, every: 1.0 }, armadillo: { dmg: 16, every: 1.0 }, chupacabra: { dmg: 11, every: 0.7 }, changa: { dmg: 11, every: 0.9 }, apiarist: { dmg: 7, every: 1.0 }, bramble: { dmg: 12, every: 1.0 }, worm_swarm: { dmg: 11, every: 0.7 }, rift_lancer: { dmg: 13, every: 0.9 },
};

/** Monster classes a turned player can pick (own enemy GLB + bite + one or two abilities). */

export interface OvMonster { id: string; name: string; /** health in the wild */ hp: number; /** t237: health as a player's body (a boss: hp x RISEN.bossHp) */ risen?: number;
  /** t210: metres per second walking and running (Shift). A survivor walks 3.5-4.5 and sprints 5-6.5. */ mps: number; run: number;
  bite: number; every: number; ability: string; abilCd: number; /** second ability (R / 2) */ /** what its click does, if not a bite */ hit?: string; ability2?: string; abil2Cd?: number; /** t237: a boss's third attack (F / 3) */ ability3?: string; abil3Cd?: number; icons: [string, string?, string?];
  blurb: string; portrait: string; /** t197: a boss: a longer wait, and only DOWN.bosses people at a time */ boss?: true; /** t210: flies over everything and rams */ fly?: true }
export const OV_MONSTERS: OvMonster[] = [
  { id: 'scavenger', name: 'Scavenger', hp: 80, risen: 2400, mps: 7.4, run: 9.8, bite: 10, every: 0.5, icons: ['💨'], ability: 'Skitter', abilCd: 5, blurb: 'Fastest. Weak bite: swarm with the hive.', portrait: 'assets/v3/bug_scavenger.webp' },
  { id: 'hunter', name: 'Hunter', hp: 140, risen: 3200, mps: 6.2, run: 8.6, bite: 18, every: 0.7, icons: ['🐾'], ability: 'Pounce', abilCd: 4, blurb: 'Pounce across the gap and maul a straggler.', portrait: 'assets/v3/bug_hunter.webp' },
  { id: 'charger', name: 'Charger', hp: 340, risen: 6500, mps: 5.2, run: 7.2, bite: 32, every: 0.95, icons: ['🐂'], ability: 'Charge', abilCd: 7, blurb: 'Armoured head. Charge breaks lines and towers.', portrait: 'assets/v3/bug_charger.webp' },
  { id: 'armadillo', name: 'Boulder Armadillo', hp: 420, risen: 6800, mps: 5.0, run: 7.2, bite: 30, every: 0.9, icons: ['🛞'], ability: 'Roll', abilCd: 6, hit: 'Claws', blurb: 'Curl up and roll like a wheel, dead straight the way you look. Hardly a shot gets through your front.', portrait: 'assets/v3/bug_armadillo.webp' },
  { id: 'chupacabra', name: 'Chupacabra', hp: 360, risen: 4600, mps: 6.0, run: 8.8, bite: 22, every: 0.7, icons: ['🩸'], ability: 'Leap and drain', abilCd: 7, hit: 'Claws', blurb: 'Leap on a survivor, pin them down and drink: you heal while you do, until they hurt you or a friend comes close. Pick the one who is alone.', portrait: 'assets/v3/bug_chupacabra.webp' },
  { id: 'brood', name: 'Brood Sac', hp: 260, risen: 5000, mps: 4.8, run: 6.6, bite: 10, every: 0.7, icons: ['🥚', '🪲'], ability: 'Spawn a twin', abilCd: 1.6, ability2: 'Spawn scavengers', abil2Cd: 14, blurb: 'Lays copies of itself as fast as you can press, up to ten that hunt with you. Also births three Scavengers.', portrait: 'assets/v3/bug_brood.webp' },
  { id: 'apiarist', name: 'Beekeeper', hp: 520, risen: 4500, mps: 5.0, run: 7.0, bite: 16, every: 0.7, icons: ['💨', '🐝'], ability: 'Hive smoke', abilCd: 7, ability2: 'Bee swarm', abil2Cd: 9, blurb: 'A huge choking smoke: whoever breathes it walks and shoots at half speed, cannot heal and burns away. Its thick middle hides your hive from turrets and squadmates. Its bees chase survivors over walls.', portrait: 'assets/v3/bug_apiarist.webp' },
  { id: 'bramble', name: 'Bramblehead', hp: 640, risen: 5600, mps: 5.0, run: 7.4, bite: 20, every: 0.8, icons: ['🧱', '🌿'], ability: 'Vine barrier', abilCd: 7, ability2: 'Open a path', abil2Cd: 9, hit: 'Vine arms', blurb: 'Raise barriers where you point and open paths: your hive runs along them, survivors wade. Its long arms sweep everyone in front. Balloon bombs drift to the closest target by themselves.', portrait: 'assets/v3/bug_bramble.webp' },
  { id: 'bile_titan', name: 'Bile Titan', hp: 7800, mps: 4.8, run: 7.4, bite: 42, every: 1.2, icons: ['🧪', '🥚', '🌧'], ability: 'Acid burst', abilCd: 8, ability2: 'Hatch swarm', abil2Cd: 18, ability3: 'Acid rain', abil3Cd: 12, blurb: 'Its steps crush whoever is underfoot. Spits acid over a wide patch in front of it.', portrait: 'assets/v3/bug_titan.webp', boss: true },
  { id: 'boss_scarab', name: 'Heavy Scarab Walker', hp: 9000, mps: 5.0, run: 7.2, bite: 46, every: 1.3, icons: ['🔴', '🐛', '🔥'], ability: 'Hive laser', abilCd: 9, ability2: 'Release hunters', abil2Cd: 18, ability3: 'Laser sweep', abil3Cd: 13, blurb: 'Burns everything on a 30 m line. Walls stop it.', portrait: 'assets/v3/boss_scarab.webp', boss: true },
  { id: 'boss_dreadnought', name: 'Zombie Dreadnought', hp: 12000, mps: 4.6, run: 7.8, bite: 55, every: 1.5, icons: ['💥', '🪨', '🌋'], ability: 'Ground smash', abilCd: 10, ability2: 'Throw boulder', abil2Cd: 6, ability3: 'Split the ground', abil3Cd: 11, hit: 'Swing club', blurb: 'The giant. Its boulder flies as far as you can see and lands where you point. Run (Shift): every step shakes the ground.', portrait: 'assets/v3/boss_dreadnought.webp', boss: true },
  { id: 'boss_weaver', name: 'The Weaver', hp: 8100, mps: 5.0, run: 7.2, bite: 38, every: 0.95, icons: ['🕸️', '🕷️', '🌐'], ability: 'Web shot', abilCd: 3, ability2: 'Skitter', abil2Cd: 7, ability3: 'Web storm', abil3Cd: 13, blurb: 'Hook a survivor from 48 m: the web slows them and draws them in. Skitter over and eat: a webbed bite hits harder and heals you.', portrait: 'assets/v3/boss_weaver.webp', boss: true },
  { id: 'boss_worms', name: 'Worm King', hp: 10500, mps: 5.2, run: 7.8, bite: 44, every: 1.0, icons: ['🪱', '🩸', '🕳️'], ability: 'Worm lash', abilCd: 6, ability2: 'Shed swarms', abil2Cd: 12, ability3: 'Eruption', abil3Cd: 12, blurb: 'A heap of giant fanged worms. Every wound tears a piece off, and each piece hunts whoever is closest on its own. Kill it and it bursts into more.', portrait: 'assets/v3/boss_worms.webp', boss: true },
  { id: 'boss_zeppelin', name: 'Balloon Zeppelin', hp: 8400, mps: 8.0, run: 12.5, bite: 34, every: 1.1, icons: ['💣', '🪂', '☄️'], ability: 'Carpet bombs', abilCd: 9, ability2: 'Drop the swarm', abil2Cd: 18, ability3: 'Bomb storm', abil3Cd: 14, blurb: 'Flies anywhere: look where you want to go. Ram survivors and towers, the faster the harder. Click drops a bomb.', portrait: 'assets/v3/boss_zeppelin.webp', boss: true, fly: true },
  { id: 'boss_dragon', name: 'Cinderwyrm', hp: 9600, mps: 8.4, run: 13.5, bite: 34, every: 1.0, icons: ['🔥', '🐉', '💥'], ability: 'Fire breath', abilCd: 7, ability2: 'Roar', abil2Cd: 17, ability3: 'Crash landing', abil3Cd: 13, hit: 'Fireball', blurb: 'The black dragon. Flies anywhere: look where you want to go. Burn whatever lies along your gaze, land on them where you point, or roar: turrets stop and your young come.', portrait: 'assets/v3/boss_dragon.webp', boss: true, fly: true }, // t275
];
/** t237: hunts only on the hive's own side (nobody turns into it): the last of the bosses. */
export const OV_WILD: OvMonster[] = [
  { id: 'boss_leviathan', name: 'Hive Leviathan', hp: 18000, mps: 2.1, run: 3.2, bite: 60, every: 1.5, icons: ['💥', '🥚'], ability: 'Ground smash', abilCd: 13, ability2: 'Hatch chargers', abil2Cd: 24, ability3: 'Shockwaves', abil3Cd: 19, blurb: '', portrait: 'assets/v3/boss_leviathan.webp', boss: true },
];
/** t237: the hive's bosses take turns, in this order (a timed match starts anywhere). t258: the Leviathan is not among them: it only comes at the end. */
export const BOSS_ROTA = ['boss_weaver', 'bile_titan', 'boss_worms', 'boss_scarab', 'boss_dragon', 'boss_zeppelin', 'boss_dreadnought'] as const;
export const BOSS_CALL: Record<string, string> = {
  boss_worms: '🪱 THE WORM KING crawls out of the ground! Every piece you tear off hunts on its own',
  bile_titan: '🧪 A BILE TITAN is coming. Stay out of its acid!', boss_scarab: '🔴 HEAVY SCARAB WALKER! Step off its aiming line or get behind a wall',
  boss_dragon: '🐉 CINDERWYRM, THE BLACK DRAGON! Get behind a wall when it aims its fire, and hit it hard when it lands',
  boss_zeppelin: '🎈 BALLOON ZEPPELIN overhead! It bombs and rams', boss_dreadnought: '🪨 ZOMBIE DREADNOUGHT! Keep away from its fists', boss_leviathan: '👁 THE HIVE LEVIATHAN! Watch the red marks: its feet crush everything',
};
/** t237: a boss's big blow wrecks a tower outright, and kills a survivor if a person plays the boss (the computer's: BOSS_AI). Seconds its red danger zone lies on the ground before it lands (other powers: BOSS_WINDUP),
 *  and for a boss a player controls. */
export const BOSS_WINDUP = 0.9, BOSS_TELL: Record<string, number> = { boss_worms: 0.95, bile_titan: 1.1, boss_scarab: 1, boss_dreadnought: 1.15, boss_leviathan: 1.7 }, BOSS_TELL_ME = 0.6;
/** t243: the Worm King. `step`: every share of its health lost tears off a swarm (at most `burst` at once, `max` of its own alive, fewer when a phone hosts);
 *  `death`: how many it leaves when it falls; a piece's health, bite, speed (x a Worm Swarm's) and pay; the lash reaches lashM ahead and lashR to each side; Eruption: spots over eruptM, eruptR each. */
export const KING = { step: 0.08, burst: 3, max: 14, phone: 8, death: 5, hp: 420, bite: 1.3, speed: 2.2, pay: 0.25, shed: 2, lashM: 12, lashR: 2.6, erupt: 8, eruptM: 7, eruptR: 2.8 } as const;
/** t237: wasps: metres, metres per second, seconds; most of them alive at once. */
export const WASP = { hp: 90, mps: 6.2, diveMps: 12.5, ringM: 7, highM: 3.4, diveM: 13, rearS: 0.55, diveEvery: 4.2, sting: 16, spit: 11, spitR: 1.5, spitV: 13, spitEvery: 5.5, max: 8 } as const;
/** t237: the giant's throw: seconds until the boulder leaves its hand, the whole move, how far it can reach (m), its flight (seconds = base + metres / v), and how close to the aim an enemy draws it. */
export const THROW = { at: 0.85, dur: 1.5, reachM: 120, base: 0.6, v: 40, snapM: 4 } as const;
/** t237: a player among the bugs is something to fear: health x for a boss, every power x, and what its bite (or club) does. */
export const RISEN = { bossHp: 2, dmg: 2.5, bite: 9999, /** most seconds between two uses of any attack */ cd: 1, /** most hatched bugs one of them keeps around */ brood: 12 } as const;
export const risenCd = (cd: number) => Math.min(RISEN.cd, cd);
export const risenHp = (m: OvMonster) => m.risen ?? m.hp * RISEN.bossHp;
/** t237: the third attacks. rain: globs over raM metres; sweep: beams across +-arc; split: blows along lenM; storm: webs all round; bombs over spreadM. */
export const THIRD = { tell: 0.8, tellMe: 0.45, rain: 22, rainM: 8, reachM: 45, sweep: 9, arc: 0.7, sweepK: 0.6, split: 7, splitM: 26, splitR: 3.4, splitK: 0.8, webs: 9, bombs: 16, spreadM: 11, rings: 3 } as const;
/** t237: how many bosses round r of Hive Rounds brings: one from round 3, every round from 5, two from 8, three from 12, up to five. */
export const bossesIn = (r: number) => (r < 3 || r === 4 ? 0 : r < 8 ? 1 : Math.min(5, 2 + Math.floor((r - 8) / 4)));
/** t237: twins a Brood Sac can have alive at once. */
export const TWINS = 10;
/** t237: seconds nothing can hurt a player who just spawned: as a survivor, back on their feet, or risen as a bug. */
export const SAFE_S = 10;
/** t211: bosses (yours, the AI's and the Hive Brute) heal by themselves once nobody has hurt them for `wait` s: `rate` of their health a second. */
export const BOSS_REGEN = { wait: 5, rate: 0.02 };
/** t197: boss abilities (metres / damage): acid patch ahead, laser line, smash around. */
export const BOSS_ABIL = { acidAheadM: 9, acidM: 6, acidDmg: 38, laserM: 30, laserWideM: 1.6, laserDmg: 50, smashM: 8, bigSmashM: 14, smashDmg: 48 } as const;
/** t210: the giants' steps: damage per footfall walking / running, a foot every `strideM`, reaching `reachM` past the body. */
export const STOMP: { strideM: number; reachM: number } & Record<string, { walk: number; run: number } | undefined> = { strideM: 3.1, reachM: 1.5, bile_titan: { walk: 5, run: 9 }, boss_dreadnought: { walk: 7, run: 11 } } as never;
/** t210: the blimp: hull clearance, ceiling over the highest ground, ram damage (base + per m/s), carpet of bombs. */
export const FLY = { clearM: 2.3, riseM: 9, roofM: 6, ceilM: 24, drag: 1.7, ramMin: 3, ramDmg: 18, ramPerMps: 5, ramEvery: 1.1, /** t237: a hit at this share of its full speed kills */ slayK: 0.75, /** s an AI blimp stays away after a ram */ awayS: 7, carpet: 6, carpetGap: 0.24 } as const;
/** t210: things monsters drop, throw and send. */
export const LOB = { bomb: { r: 3.6, dmg: 28, g: 14 }, rock: { r: 4.8, dmg: 55, g: 12 }, bee: { n: 6, dmg: 7, v: 10.5, seek: 28, life: 7 }, shell: { r: 4.6, dmg: 0, g: 10 }, /** t237: a wasp's acid */ spit: { r: 1.5, dmg: 11, g: 7 }, /** t275: the dragon's fireball */ fire: { r: 3, dmg: 34, g: 2 } } as const;
/** t210, t224: the playable Beekeeper's smoke; `wildR`: the radius of the clouds an AI one trails in survival (m).
 *  t240: whoever breathes it walks at `move` of their speed, cannot be healed by anything and loses a share of their full health every second:
 *  `burn` from a player's Beekeeper, `wildBurn` from an AI's in survival, `laneBurn` in tower defense, `mineBurn` the hive in a charmed one's (bosses a quarter).
 *  Clouds never add up. One Beekeeper keeps `max` of them; a new one laid within `join` of an older one's radius feeds that one instead. */
export const SMOKE = { aheadM: 8, r: 28, dur: 8, last: 4.5, slow: 0.5, wildR: 24, move: 0.5, burn: 0.035, wildBurn: 0.015, laneBurn: 0.01, mineBurn: 0.02, max: 3, join: 0.5 } as const;
/** t197 going down: the first fall leaves you on the ground until an ally revives you; the second makes you a monster. */
export const DOWN = {
  /** falls before you turn */
  falls: 2,
  /** an ally within this many metres of the body, for this many seconds, gets you up with this share of your health */
  reviveM: 2.8, reviveT: 3.5, hp: 0.5, pts: 100,
  /** respawn waits (s): first time as a mob / boss, then after your monster is killed; t248: a person's first boss is quick, only a boss that fell waits `againBoss` */
  turnMob: 3, turnBoss: 6, againMob: 5, againBoss: 30,
  /** t248: how many people can be a boss at once (an AI's boss never takes a place from a person) */
  bosses: 2,
} as const;
/** t242: AI players on the hive's side: they start as monsters and stay monsters. Seconds until the first rises, between the first ones,
 *  added to every later wait, and how long nothing hurts one that just rose (a person's ten seconds would last it all the way to your throat). */
export const HIVE_AI = { max: 7, first: 10, gap: 15, wait: 7, safe: 3, /** share of a player monster's health and damage at the start; full after `ramp` s; no boss before `boss` s */ weak: 0.25, ramp: 300, boss: 150, names: ['Gnash', 'Venom', 'Mandible', 'Rot', 'Stinger', 'Ichor', 'Husk'] } as const;
// Bosses in survival (wild and player-controlled), including the Sky Colossus, use the same boss health factor as Tower Defense.
for (const m of [...OV_MONSTERS, ...OV_WILD]) {
  if (ENEMIES[m.id]?.boss || m.boss) {
    m.hp *= BOSS_HP_FACTOR;
    if (m.risen != null) m.risen *= BOSS_HP_FACTOR;
  }
}
export const ovMonster = (id: string) => OV_MONSTERS.find((m) => m.id === id) ?? OV_WILD.find((m) => m.id === id) ?? OV_MONSTERS[0];

/** t255: energy shields in survival (tower defense's would be gone after three rifle shots). */
export const SHIELD_OV: Record<string, number> = { warden: 260 };
/** Points per kill (AI monster by type; a turned player is worth the most). */
export const OV_POINTS: Record<string, number> = { bramble: 90, rift_lancer: 40, rift_carrier: 150, hive_nest: 200, vine_wall: 10, vine_bomb: 12, scavenger: 10, hunter: 25, charger: 60, brood: 45, ironback: 55, warden: 45, mender: 70, armadillo: 70, chupacabra: 75, changa: 60, mirror: 150, apiarist: 75, worm_swarm: 50, gargoyle: 25, wyrm_scout: 30, wyrm_fire: 55, wyrm_iron: 80, boss_dragon: 500, boss_weaver: 400, boss_worms: 450, bile_titan: 400, boss_scarab: 450, boss_zeppelin: 450, boss_dreadnought: 550, boss_leviathan: 1000, red: 10, blue: 12, green: 14, yellow: 16, pink: 18, lead: 30, ceramic: 40, moab: 300 };
/** t230: balloons in survival: health of each layer, metres per second, and what it does to whoever it bursts on (the Sky Colossus rams). */
export const OV_BLOONS: Record<string, { hp: number; mps: number; burst: number }> = {
  red: { hp: 40, mps: 3.2, burst: 7 }, blue: { hp: 45, mps: 3.8, burst: 8 }, green: { hp: 50, mps: 4.4, burst: 9 }, yellow: { hp: 55, mps: 5.4, burst: 10 }, pink: { hp: 60, mps: 6, burst: 11 },
  vine_bomb: { hp: 45, mps: 4.4, burst: 0 }, // t244: bursts by itself (game/vines.ts)
  lead: { hp: 190, mps: 2.7, burst: 18 }, ceramic: { hp: 260, mps: 3.5, burst: 16 }, moab: { hp: 1900, mps: 2.8, burst: 26 },
};
for (const [id, b] of Object.entries(OV_BLOONS)) if (ENEMIES[id]?.boss) b.hp *= BOSS_HP_FACTOR;
/** Every Nth round of Hive Rounds (after `from`) is a balloon raid; a Sky Colossus leads it from `boss` on. Timed: it comes once, at `bossAt` of the match. */
export const RAID = { every: 5, from: 3, boss: 8, bossAt: 0.62, weight: 0.42 } as const;
/** t235: a boss (or Hive Brute) a Charmcap turned fights for you this long (s); the least time between two such spores. */
export const CHARM_BOSS_S = 45, CHARM_BOSS_CD = 10;
export const OV_TURNED_POINTS = 120;
/** t197: a player's boss pays like a Hive Brute */
export const OV_TURNED_BOSS_POINTS = 400;
/** Share of the value paid to a tower's owner when no survivor tagged the kill. */
export const OV_TOWER_SHARE = 0.5;

/** t231: survivors have ~9x the health they used to. What a boss, a Hive Brute or a player's monster does to them is multiplied by this, so
 *  those stay dangerous; an ordinary bug bites as it always did and has to come in numbers. */
export const OV_FOE = 6;
/** t299: a boss (or Hive Brute) the computer plays is a fight, not an execution: `foe` stands in for OV_FOE, and its big blow, which ends you outright when a person plays the boss, takes this share
 *  of your full health instead (`foot`: the Leviathan's feet); one such blow at a time, the next can land `gap` s later. Towers still go down to it. */
export const BOSS_AI = { foe: 3, blow: 0.35, foot: 0.7, gap: 1.2, /** the Weaver's bite on a webbed one, x her usual bite (a person's Weaver: WEB.eat), and what she mends with it, x a person's: she used to heal faster than one rifle hurts her */ eat: 1, feed: 0.1 } as const;
/** t231: life steal: the share of the damage dealt that comes back as health. `gun` / `blade` survivors in survival, `troop` tower defense, `turret` every tower. */
export const LEECH = { gun: 0.1, blade: 0.25, troop: 0.03, turret: 0.15 } as const;
/** t231: tower health x, in survival and on the lanes. */
export const TOWER_HP = { ov: 6, td: 2 } as const;
/** t231: most ordinary bugs alive at once (a phone that hosts keeps up with fewer); `bite`: how much harder they bite survivors, who have so much more health. */
export const HORDE = { max: 60, phone: 38, bite: 1.6 } as const;

/** Survivor tower shop: existing base-tier towers, priced in points. */
export interface OvShopItem { id: string; cost: number; label: string; icon: string }
export const OV_SHOP: OvShopItem[] = [
  { id: 'stone_wall', cost: 90, label: 'Barricade wall', icon: 'assets/v3/stone_wall_0.webp' },
  { id: 'dart_monkey', cost: 120, label: 'Dart sentry', icon: 'assets/v3/dart_monkey_0.webp' },
  { id: 'glue_slinger', cost: 450, label: 'Spreading acid + slow', icon: 'assets/v3/glue_slinger_0.webp' },
  { id: 'unsc_firebase', cost: 180, label: 'Cover bunker', icon: 'assets/v3/unsc_firebase_0.webp' },
  { id: 'unsc_autoturret', cost: 200, label: 'Auto MG', icon: 'assets/v3/unsc_autoturret_head_0.webp' },
  { id: 'sniper_monkey', cost: 220, label: 'Long-range', icon: 'assets/v3/sniper_monkey_0.webp' },
  { id: 'tesla_coil', cost: 300, label: 'Chain lightning', icon: 'assets/v3/tesla_coil_0.webp' },
  // t174: more survival towers (base tier, priced at ~0.55× their tower-defence cost like the rest)
  { id: 'chomper', cost: 170, label: 'Swallows small bugs', icon: 'assets/v3/chomper_0.webp' },
  { id: 'boomerang_monkey', cost: 180, label: 'Piercing boomerangs', icon: 'assets/v3/boomerang_monkey_0.webp' },
  { id: 'frost_wallnut_bastion', cost: 190, label: 'Freezing cover', icon: 'assets/v3/frost_wallnut_bastion_0.webp' },
  { id: 'wizard_monkey', cost: 210, label: 'Splash magic', icon: 'assets/v3/wizard_monkey_0.webp' },
  { id: 'ninja_monkey', cost: 220, label: 'Fast shuriken', icon: 'assets/v3/ninja_monkey_0.webp' },
  { id: 'hypno_shroom', cost: 250, label: 'Turns bugs to your side', icon: 'assets/v3/hypno_shroom_0.webp' },
  { id: 'flame_melon_mortar', cost: 300, label: 'Burning mortar', icon: 'assets/v3/flame_melon_mortar_0.webp' },
  { id: 'repeater_gatling', cost: 320, label: 'Pea minigun', icon: 'assets/v3/repeater_gatling_0.webp' },
  { id: 'arcane_obelisk', cost: 360, label: 'Armour-cracking blasts', icon: 'assets/v3/arcane_obelisk_0.webp' },
  // t192: gun towers, priced by the damage they really do to survival bugs (tests/e2e_turrets.mjs), not only by their TD cost.
  // Append only: the number keys follow this order.
  { id: 'solar_pea_fusion', cost: 140, label: 'Peas + fire-rate aura', icon: 'assets/v3/solar_pea_fusion_0.webp' },
  { id: 'star_emperor', cost: 260, label: 'Armour-piercing stars', icon: 'assets/v3/star_emperor_0.webp' },
  { id: 'unsc_rail', cost: 340, label: 'Long-range rail gun', icon: 'assets/v3/unsc_rail_head_0.webp' },
  { id: 'gatling_cherry_bomber', cost: 380, label: 'Minigun + bombs', icon: 'assets/v3/gatling_cherry_bomber_0.webp' },
  { id: 'super_monkey', cost: 700, label: 'Rapid laser beams', icon: 'assets/v3/super_monkey_0.webp' },
  { id: 'langstrom_beebox', cost: 520, label: 'Homing bee swarm', icon: 'assets/v3/langstrom_beebox_0.webp' }, // t195
  { id: 'unsc_beacon', cost: 550, label: 'Lighthouse beam, heats up', icon: 'assets/v3/unsc_beacon_0.webp' }, // t247
];
/** Players build as many towers as they can pay for, anywhere on the map (t236, t258). An AI squadmate slows down here: past this many it
 *  only builds with points to spare, so the ground stays yours. */
export const BOT_TOWERS = 8, BOT_RICH = 1500;

/** Must stay a subset of AVAILABLE_MAPS (El Morro + Isla de Cabras). */
export const OV_MAPS = ['tropical', 'morro'];
/** t223: minutes of a survival match; NO_LIMIT plays on until the whole team has fallen (0 is taken: Hive Rounds). */
export const NO_LIMIT = -1;
export const OV_DEFAULT_MIN = NO_LIMIT;
export const OV_LIMITS: [number, string][] = [[NO_LIMIT, '♾ No time limit'], [3, '3 min'], [5, '5 min'], [8, '8 min'], [15, '15 min']];
/** Without a limit: seconds until the hive is at full strength, then how much bigger the horde gets per minute (and at most; bosses get that much more health), seconds between two Weavers. */
export const ENDLESS = { ramp: 600, hpPerMin: 0.08, hpMax: 6, /** t237: seconds to the first boss, between bosses, and per one more at a time */ bossFirst: 75, bossEvery: 110, bossMore: 420 };
export const OV_DISPLAY = 'Overrun';

// =============================================================================
// HIVE ROUNDS (Overrun, match length "Rounds"): endless round-based survival.
//  * Each round sends a fixed number of hive bugs; kill them all to end the round,
//    then a short breather before the next one. The bugs keep their health; there are more and more of them (t231), and
//    every 5th round is a Skitter Swarm (fast scavengers only) that refills health.
//  * Points for every hit and every kill; spend them at buy stations around the
//    spawn (walk up, F / gamepad Y) on perks and a weapon forge, or on towers.
//  * Last survivor down = game over; the score is the round you reached.
// =============================================================================
export const RND = {
  /** breather between rounds (s) */
  rest: 12, firstRest: 6,
  /** bugs per round: base + perRound × r, ×(1 + perPlayer × extra survivors) */
  base: 6, perRound: 3.2, perPlayer: 0.55, maxCount: 420,
  /** bugs alive at once */
  capBase: 7, capPerRound: 3.2,
  /** t231: the horde: ×(1 + growPerRound × (r − 1)) more bugs, capped (this used to be their health); their bite follows it too, bosses' health as well */
  growPerRound: 0.17, growMax: 9,
  /** spawn gap (s) at round 1 → floor */
  gap0: 1.8, gapMin: 0.35,
  /** every Nth round is a Skitter Swarm */
  swarmEvery: 5,
  /** points: per hit (rate-limited per bug), per kill on top of the bug's own value, swarm-round bonus */
  hitPts: 10, hitEvery: 0.25, killPts: 50, swarmBonus: 500,
  /** tower shop prices are ×this in Hive Rounds (hits pay points, so points come faster) */
  shopMul: 4,
  /** buy stations: reach (m) */
  reachM: 3.2,
} as const;

export type OvStationKind = 'perk' | 'forge' | 'cache' | 'gate' | 'drop' | 'gear' | 'tunnel';
export interface OvStation { id: string; kind: OvStationKind; name: string; icon: string; color: string; cost: number; blurb: string; /** offset from the rally point (px) */ dx: number; dy: number }
export const OV_STATIONS: OvStation[] = [
  { id: 'ironhide', kind: 'perk', name: 'Ironhide Tonic', icon: '🛡', color: '#e0503c', cost: 2500, blurb: '+60% max health', dx: -230, dy: -120 },
  { id: 'quickhand', kind: 'perk', name: 'Quickhand Brew', icon: '⚡', color: '#3cb4e0', cost: 2000, blurb: '+35% fire rate', dx: 230, dy: -110 },
  { id: 'fleetfoot', kind: 'perk', name: 'Fleetfoot Fizz', icon: '👟', color: '#6fe05a', cost: 1500, blurb: '+25% move speed', dx: -200, dy: 170 },
  { id: 'secondwind', kind: 'perk', name: 'Second Wind', icon: '❤', color: '#ff9ad5', cost: 1500, blurb: 'Get back up once when you go down', dx: 210, dy: 180 },
  { id: 'forge', kind: 'forge', name: 'Weapon Forge', icon: '🔥', color: '#ffb02e', cost: 5000, blurb: 'Reforge your weapon: ×1.8 damage (a second forge: ×2.6)', dx: 0, dy: -260 },
  { id: 'cache', kind: 'cache', name: 'Hive Cache', icon: '🎁', color: '#b07cff', cost: 950, blurb: 'Random: a perk, Fury (×2 damage 45 s), a heal + points, or a dud', dx: 0, dy: 250 },
];
/** t224: near the start in every survival mode: change character (free, as often as you like). */
export const OV_GEAR: OvStation = { id: 'gear', kind: 'gear', name: 'Gear Station', icon: '🧰', color: '#5fd0ff', cost: 0, blurb: 'Change your character', dx: 0, dy: 0 };
/** t288: bought standing in a crater: a tunnel the way you look. */
export const OV_TUNNEL: OvStation = { id: 'tunnel', kind: 'tunnel', name: 'Blast a tunnel', icon: '⛏', color: '#e0b070', cost: TUNNEL.cost, blurb: 'the way you look', dx: 0, dy: 0 };
export const ovStation = (id: string) => OV_STATIONS.find((s) => s.id === id) ?? OV_GATES.find((s) => s.id === id) ?? (id === OV_DROP.id ? OV_DROP : id === OV_GEAR.id ? OV_GEAR : id === OV_TUNNEL.id ? OV_TUNNEL : undefined);
export const OV_PERKS = OV_STATIONS.filter((s) => s.kind === 'perk').map((s) => s.id);
/** Weapon forge levels: damage multiplier and the price of the NEXT level. */
export const FORGE = { mul: [1, 1.8, 2.6], cost: [5000, 9000] } as const;
export const PERK_FX = { ironhide: 1.6, quickhand: 1.35, fleetfoot: 1.25, fury: 2, furyDur: 45 } as const;

// =============================================================================
// t131 HIVE ROUNDS MAP LAYOUTS: a zombies-style map instead of "stations around the rally point".
//  The team starts in one zone; buyable gates (walk up, F / Y, the whole team's way opens) lead to
//  the next. Bugs only come in at the spawn points of the zones that are open (over the sea walls,
//  down off the arcade roofs, across the esplanade). Gates block survivors in first person (and
//  the El Morro slope rule keeps you from going round them); bugs climb over everything.
// =============================================================================
export interface OvGate extends OvStation { kind: 'gate'; /** the barrier across the way (map px) */ a: [number, number]; b: [number, number]; /** zone it opens */ opens: string }
const gate = (id: string, name: string, cost: number, a: [number, number], b: [number, number], opens: string, blurb: string): OvGate =>
  ({ id, kind: 'gate', name, icon: '🚪', color: '#d8b36a', cost, blurb, dx: 0, dy: 0, a, b, opens });
export const OV_GATES: OvGate[] = [
  gate('g_stair', 'Bastion Stair', 750, [2483, 1900], [2519, 1900], 'plaza', 'Clear the barricade down to the Plaza de Armas'),
  gate('g_sally', 'Sally Port', 1000, [2420, 1590], [2420, 1626], 'outer', 'Unbar the west tunnel out to the esplanade'),
  gate('g_ramp', 'Main Ramp', 1250, [2860, 1562], [2860, 1618], 'outer', 'Open the ramp down to the lower batteries'),
];
export interface OvLayout {
  /** team spawn (map px) and the zone it is in */
  start: [number, number]; zone0: string;
  /** station id -> position (map px) — every station that is not a gate */
  stations: Record<string, [number, number]>;
  /** gate ids on this map */
  gates: string[];
  /** zone -> bug spawn points (map px), used once the zone is open */
  spawns: Record<string, [number, number][]>;
  /** t209: the zone a spot belongs to (height above the sea in metres) */
  zoneOf?(x: number, y: number, h: number): string;
}
/** t209: the bastion's lower yard (map px), where the team starts */
const BASTION_YARD: [number, number][] = [[2360, 1955], [2480, 1955], [2560, 2015], [2705, 2035], [2695, 2085], [2600, 2165], [2505, 2250], [2440, 2305], [2335, 2305], [2255, 2205], [2224, 2150], [2232, 2085], [2295, 2035]];
const inside = (x: number, y: number, P: [number, number][]) => { let k = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > y) !== (P[j][1] > y) && x < ((P[j][0] - P[i][0]) * (y - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) k = !k; return k; };
/** Picked from the first-person height field (zone flood fill with the climb rule, gates closed): art_src/tools/morro_zones_t131.py + morro_zones_pick_t131.py */
export const OV_LAYOUTS: Record<string, OvLayout> = {
  morro: {
    start: [2330, 1960], zone0: 'bastion',
    stations: { quickhand: [2204, 1948], cache: [2290, 1926], ironhide: [2558, 1758], fleetfoot: [2574, 1558], forge: [2922, 1830], secondwind: [2670, 1194] },
    gates: ['g_stair', 'g_sally', 'g_ramp'],
    zoneOf: (x, y, h) => h > 39 || (h > 27 && inside(x, y, BASTION_YARD)) ? 'bastion' // the yard falls to 28 m at its low end
      : (h > 34 && x >= 2420 && x < 2700 && y > 1340 && y < 1970) || (h > 28 && x >= 2700 && x < 2860 && Math.abs(y - 1590) < 30) ? 'plaza' : 'outer', // with the foot of the Bastion Stair and the Main Ramp down to its gate
    spawns: {
      bastion: [[2434, 1634], [2012, 2126], [2534, 2166], [2182, 1858], [2262, 2114], [2354, 2262]],
      plaza: [[2526, 1358], [2606, 1790], [2666, 1578], [2510, 1654]],
      outer: [[2078, 654], [2182, 2626], [3390, 1618], [2282, 1646], [2858, 2202], [2846, 1130], [1698, 2274], [2862, 1670], [2050, 1182], [2434, 942], [3230, 2010]], // t241: two were shut in by the walls
    },
  },
};
/** The gate's segment, as a station point (its middle). */
export const gateMid = (gt: OvGate): [number, number] => [(gt.a[0] + gt.b[0]) / 2, (gt.a[1] + gt.b[1]) / 2];
/** Does the move p -> q cross a closed gate (with `pad` px of thickness)? */
export function crossesGate(gt: OvGate, px: number, py: number, qx: number, qy: number, pad: number): boolean {
  const [ax, ay] = gt.a, [bx, by] = gt.b, ux = bx - ax, uy = by - ay, L = Math.hypot(ux, uy) || 1, nx = -uy / L, ny = ux / L;
  const sp = (px - ax) * nx + (py - ay) * ny, sq = (qx - ax) * nx + (qy - ay) * ny;
  const t = ((qx - ax) * ux + (qy - ay) * uy) / (L * L);
  if (t < -pad / L || t > 1 + pad / L) return false;
  if (sp !== 0 && Math.sign(sp) !== Math.sign(sq)) return true; // jumps across it
  return Math.abs(sq) <= pad && Math.abs(sq) < Math.abs(sp); // walks into it (walking back out is fine)
}

// =============================================================================
// t143 SURVIVAL EVENTS (timed Overrun): the clock used to be one straight ramp. Now it has a rhythm.
//  * Supply drops: a crate lands 18-40 m from a survivor under a tall beam, with a few bugs on it. Walk up, F / Y / USE:
//    a heal, ★ and a random boon. Nobody opens it in time and the hive takes it.
//  * Hive surges: every ~2 min the hive pushes (warned a few seconds ahead): bugs come twice as fast and more at once.
//    Hold it and every survivor gets ★. The last minute is one long Final Surge.
//  * Hive Brutes: from the second surge on, a huge armoured bug leads it (its own health bar, a big bounty).
// =============================================================================
export const SURV = {
  /** supply drops: first one (s into the match), then every, how long it waits, distance from the survivor (m), ★, guards */
  dropFirst: 45, dropEvery: 70, dropLife: 45, dropMinM: 18, dropMaxM: 40, dropPts: 100, dropGuards: 3,
  /** surges: first start (s into the match), then every, length, warning, spawn gap ×, on-field cap ×, ★ for holding one */
  surgeFirst: 95, surgeEvery: 110, surgeLen: 24, surgeWarn: 6, surgeGap: 0.45, surgeCap: 1.6, surgePts: 150,
  /** the Final Surge: the last this-many seconds */
  finalLen: 60,
  /** Hive Brute: HP ×, size ×, bite ×, bounty, from which surge on (the Final Surge always has one) */
  bruteHp: 9, bruteScale: 1.7, bruteBite: 1.8, brutePts: 400, bruteFrom: 2,
  /** t217: the Weaver hunts on its own: how far into the match it comes, Hive Rounds: every so many rounds, its health × */
/** t237: a timed match's bosses: [share of the match gone, how many] */ bossAt: [[0.18, 1], [0.36, 1], [0.52, 1], [0.68, 2], [0.84, 1]] as [number, number][], /** t237: a boss's health: x this at the start, + this over a match, + this per extra survivor */ bossHp: 0.6, bossHpProg: 1, bossHpMate: 0.3, /** most bosses that come together */ bossMax: 5,
  /** t302: what the buy stations cost here, as a share of their round-based price */ stationK: 0.25,
  /** boons: Fury length (s), airstrike radius (m) and damage */
  furyDur: 30, strikeM: 22, strikeDmg: 900,
} as const;
export const OV_DROP: OvStation = { id: 'drop', kind: 'drop', name: 'Supply Drop', icon: '📦', color: '#46e0c4', cost: 0, blurb: `Heal + ${SURV.dropPts} ★ + a random boon`, dx: 0, dy: 0 };
