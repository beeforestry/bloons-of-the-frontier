// =============================================================================
// TOWER DATA ("ScriptableObjects" as typed object literals).
// tiers[0] = the tower as built. Its nine upgrades (three paths of three) are in src/data/upgrades/, see src/data/paths.ts.
// GAME RULE: every upgrade must be strictly better AND look better (visual.level up).
// src/data/validate.ts checks this at dev boot and in `npm run validate`.
// =============================================================================
import { Faction, TargetingMode, type TowerData } from '../core/types';

export const TOWERS: TowerData[] = [
  // ----------------------------------------------------------------- PRIMATES
  {
    id: 'dart_monkey', name: 'Dart Scout', faction: Faction.Primates, kind: 'combat', sprite: 'dart_monkey',
    desc: 'Cheap, reliable darts that pierce. Sharp: cannot pop Lead.', damageType: 'sharp', projectile: 'dart',
    tiers: [
      { name: 'Dart Scout', cost: 200, blurb: 'Single darts, pierce 2.', visual: { level: 0, scale: 1 }, maxHp: 120,
        combat: { damage: 1.03, fireRate: 1.47, range: 150, pierce: 2, projectileSpeed: 640 } },
    ],
  },
  {
    id: 'ninja_monkey', name: 'Shadow Scout', faction: Faction.Primates, kind: 'combat', sprite: 'ninja_monkey',
    desc: 'Fast shurikens at several targets at once.', damageType: 'sharp', projectile: 'shuriken',
    tiers: [
      { name: 'Shadow Scout', cost: 400, blurb: '2 shurikens.', visual: { level: 0, scale: 1 }, maxHp: 120,
        combat: { damage: 1, fireRate: 2.2, range: 160, pierce: 3, shots: 2, projectileSpeed: 620 } },
    ],
  },
  {
    id: 'wizard_monkey', name: 'Arcane Scout', faction: Faction.Primates, kind: 'combat', sprite: 'wizard_monkey',
    desc: 'Homing magic bolts that burst. Magic pops Lead. Hits aircraft.', antiAir: true, damageType: 'magic', projectile: 'magic',
    tiers: [
      { name: 'Arcane Scout', cost: 380, blurb: 'Homing bolt, small burst.', visual: { level: 0, scale: 1 }, maxHp: 120,
        combat: { damage: 3, fireRate: 1.2, range: 160, pierce: 1, splash: 36, projectileSpeed: 380 } },
    ],
  },
  {
    id: 'super_monkey', name: 'Apex Laser Scout', faction: Faction.Primates, kind: 'combat', sprite: 'super_monkey',
    desc: 'Laser eyes: insanely fast hitscan beams. Hits aircraft. Ability: Laser Sweep. Energy pops Lead.', damageType: 'energy', projectile: 'laser', hitscan: true, antiAir: true, ability: 'laser_sweep',
    tiers: [
      { name: 'Apex Laser Scout', cost: 1600, blurb: 'Rapid laser beams.', visual: { level: 0, scale: 1 }, maxHp: 200,
        combat: { damage: 1.08, fireRate: 11.23, range: 190, pierce: 2 } },
    ],
  },
  {
    id: 'money_monkey', name: 'Money Monkey', faction: Faction.Primates, kind: 'farm', sprite: 'money_monkey',
    desc: 'FARM. No attack. Drops credit crates; Farmhands collect them for full value. Each extra farm pays less.',
    tiers: [
      { name: 'Money Monkey', cost: 450, blurb: 'Laptop trading.', visual: { level: 0, scale: 1 }, maxHp: 100,
        farm: { income: 17, payoutsPerMin: 6, waveBonus: 40 } },
    ],
  },
  // -------------------------------------------------------------------- FLORA
  {
    id: 'solar_pea_fusion', name: 'Solar Pea Fusion', faction: Faction.Flora, kind: 'combat', sprite: 'solar_pea_fusion',
    desc: 'Glowing golden peas. Small sun aura: +attack speed nearby (flora auras never stack). Hits aircraft.', antiAir: true, damageType: 'sharp', projectile: 'pea',
    tiers: [
      { name: 'Solar Pea Fusion', cost: 250, blurb: 'Golden peas.', visual: { level: 0, scale: 1 }, maxHp: 120,
        combat: { damage: 1.13, fireRate: 1.92, range: 150, pierce: 1, projectileSpeed: 520 }, aura: { radius: 90, ratePct: 0.04, incomePct: 0 } },
    ],
  },
  {
    id: 'gatling_cherry_bomber', name: 'Gatling Berry Bomber', faction: Faction.Flora, kind: 'combat', sprite: 'gatling_cherry_bomber',
    desc: 'Rapid peas; every few shots is an exploding cherry (pops Lead). Hits aircraft.', antiAir: true, damageType: 'sharp', projectile: 'gpea',
    tiers: [
      { name: 'Gatling Berry', cost: 450, blurb: 'Berry every 6th shot.', visual: { level: 0, scale: 1 }, maxHp: 140,
        combat: { damage: 0.87, fireRate: 3.89, range: 140, pierce: 1, projectileSpeed: 620, specialRate: 1 / 6, specialDamage: 6, splash: 50 } },
    ],
  },
  {
    id: 'flame_melon_mortar', name: 'Flame Melon Mortar', faction: Faction.Flora, kind: 'combat', sprite: 'flame_melon_mortar',
    desc: 'Lobs flaming melons: huge splash, huge range. Fire pops Lead.', damageType: 'fire', element: 'burn', projectile: 'melon',
    tiers: [
      { name: 'Flame Melon', cost: 550, blurb: 'Flaming melon lobs.', visual: { level: 0, scale: 1 }, maxHp: 140,
        combat: { knockback: 10, damage: 8, fireRate: 0.45, range: 250, pierce: 1, splash: 70, status: 3 } },
    ],
  },
  {
    id: 'star_emperor', name: 'Star Emperor', faction: Faction.Flora, kind: 'combat', sprite: 'star_emperor',
    desc: 'Cosmic stars pierce whole lines of enemies. Magic pops Lead. Hits aircraft.', antiAir: true, damageType: 'magic', projectile: 'star',
    tiers: [
      { name: 'Star Emperor', cost: 600, blurb: 'Piercing stars.', visual: { level: 0, scale: 1 }, maxHp: 150,
        combat: { damage: 3, fireRate: 1.3, range: 190, pierce: 4, projectileSpeed: 560 } },
    ],
  },
  {
    // COVER TOWER (composition: cover + a weak combat module).
    id: 'frost_wallnut_bastion', name: 'Frost Oakshield Bastion', faction: Faction.Flora, kind: 'cover', sprite: 'frost_wallnut_bastion',
    desc: 'COVER. Aura gives friendly towers & troops +max HP and +range. Troops can garrison. Weak slowing ice shards. Hits aircraft.',
    antiAir: true, damageType: 'cold', element: 'chill', projectile: 'ice',
    tiers: [
      { name: 'Frost Bastion', cost: 350, blurb: 'Aura +20 HP, +10% range.', visual: { level: 0, scale: 1 }, maxHp: 300,
        cover: { auraRadius: 130, bonusMaxHp: 20, bonusRangePct: 0.1, garrisonSlots: 1, regen: 2, garrisonProtect: 0.4, garrisonRangePct: 0.15 },
        combat: { damage: 1.13, fireRate: 0.96, range: 130, pierce: 1, slow: 0.3, projectileSpeed: 480, status: 2 } },
    ],
  },
  // --------------------------------------------------------------------- UNSC
  {
    id: 'unsc_autoturret', name: 'Frontier Autoturret', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_autoturret',
    desc: 'Rapid ballistic fire. Ballistic pops Lead. Hits aircraft.', antiAir: true, damageType: 'ballistic', projectile: 'bullet',
    tiers: [
      { name: 'Autoturret', cost: 350, blurb: 'Single barrel.', visual: { level: 0, scale: 1 }, maxHp: 180,
        combat: { damage: 1, fireRate: 4.01, range: 150, pierce: 1, projectileSpeed: 900 } },
    ],
  },
  {
    id: 'unsc_rail', name: 'Rail Lance Emplacement', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_rail',
    desc: 'Long-range hitscan rail slugs that punch through lines. Great vs Chargers & Sky Colossi. Hits aircraft.', antiAir: true, damageType: 'energy', element: 'shock', projectile: 'rail', hitscan: true,
    tiers: [
      { name: 'Rail Lance', cost: 950, blurb: 'Heavy rail slug.', visual: { level: 0, scale: 1 }, maxHp: 200,
        combat: { damage: 8.57, fireRate: 0.55, range: 280, pierce: 4 } },
    ],
  },
  {
    id: 'unsc_firebase', name: 'Firebase Bunker', faction: Faction.UNSC, kind: 'cover', sprite: 'proc:unsc_firebase', damageType: 'ballistic', projectile: 'bullet', // (the gun comes with an upgrade path)
    desc: 'COVER. Aura +max HP / +range for towers & troops. Garrison troops inside: they fire from cover with +25% range.',
    tiers: [
      { name: 'Firebase', cost: 450, blurb: '2 garrison slots.', visual: { level: 0, scale: 1 }, maxHp: 400,
        cover: { auraRadius: 140, bonusMaxHp: 30, bonusRangePct: 0.15, garrisonSlots: 2, regen: 3, garrisonProtect: 0.5, garrisonRangePct: 0.25 } },
    ],
  },
  {
    id: 'unsc_depot', name: 'Supply Depot', faction: Faction.UNSC, kind: 'farm', sprite: 'proc:unsc_depot',
    desc: 'FARM. Requisitions credit crates. Farmhands collect them. Each extra farm pays less.',
    tiers: [
      { name: 'Supply Depot', cost: 500, blurb: 'Supply drops.', visual: { level: 0, scale: 1 }, maxHp: 140,
        farm: { income: 21, payoutsPerMin: 6, waveBonus: 50 } },
    ],
  },
  // ------------------------------------------------------------ PRIMATES (t25)
  {
    id: 'sniper_monkey', name: 'Marksman Scout', faction: Faction.Primates, kind: 'combat', sprite: 'sniper_monkey',
    desc: 'Infinite range. Defaults to Strongest. Armor-piercing rounds shred Ironbacks; hits aircraft.', damageType: 'ballistic', projectile: 'rail', hitscan: true,
    antiAir: true, armorPiercing: true, defaultTargeting: TargetingMode.Strong,
    tiers: [
      { name: 'Marksman Scout', cost: 450, blurb: 'Heavy AP round, map-wide.', visual: { level: 0, scale: 1 }, maxHp: 110,
        combat: { damage: 6.57, fireRate: 0.63, range: 4000, pierce: 1 } },
    ],
  },
  {
    id: 'glue_slinger', name: 'Corrosive Glue Slinger', faction: Faction.Primates, kind: 'combat', sprite: 'glue_slinger',
    desc: 'Acid that slows by 40%, corrodes armor (Ironbacks lose plating) and keeps burning: every hit leaves acid damage over time that grows exponentially and splashes onto nearby bugs. Every burst splashes and leaves a corrosive puddle that hurts every bug that crosses it.', damageType: 'sharp', element: 'wet', projectile: 'glue',
    tiers: [
      { name: 'Glue Slinger', cost: 270, blurb: 'Acid vials: splash, 4 s acid burn that ramps up and spreads, plus a puddle that eats bugs. 40% slow.', visual: { level: 0, scale: 1 }, maxHp: 110,
        combat: { damage: 1.13, fireRate: 1.32, range: 150, pierce: 2, slow: 0.4, armorShred: 0.12, splash: 26, projectileSpeed: 460, acid: { dps: 2.5, dur: 4, grow: 1.2, aoe: 34, poolDps: 3, poolDur: 4.5, poolR: 26 } } },
    ],
  },
  {
    id: 'banana_drop', name: 'Banana Supply Drop', faction: Faction.Primates, kind: 'farm', sprite: 'banana_drop', bankCrates: true,
    desc: 'FARM. Stacks banana crates on its pad during the wave; every crate converts to credits when the wave ends (no collection needed). Each extra farm pays less.',
    tiers: [
      { name: 'Banana Drop', cost: 420, blurb: 'Crates bank at wave end.', visual: { level: 0, scale: 1 }, maxHp: 110,
        farm: { income: 15, payoutsPerMin: 6, waveBonus: 45 } },
    ],
  },
  // --------------------------------------------------------------- FLORA (t25)
  {
    id: 'sunflower', name: 'Sunflower', faction: Faction.Flora, kind: 'support', sprite: 'sunflower', damageType: 'energy', projectile: 'laser', hitscan: true, // (the beam comes with an upgrade path)
    desc: 'SUPPORT. Green sun aura: +attack speed for towers & troops and +farm income. Grows energy orbs that fuel Orbital Barrage & Heal (click or they auto-collect). Flora auras never stack.',
    tiers: [
      { name: 'Sunflower', cost: 300, blurb: '+12% rate, +10% income aura.', visual: { level: 0, scale: 1 }, maxHp: 110,
        aura: { radius: 140, ratePct: 0.12, incomePct: 0.1 }, orbs: { energy: 6, perMin: 3 } },
    ],
  },
  {
    id: 'repeater_gatling', name: 'Seedstream Gatling', faction: Faction.Flora, kind: 'combat', sprite: 'repeater_gatling',
    desc: 'Locks to the nearest lane direction at placement and hoses it with seeds: very high damage density down that line. Hits aircraft.', antiAir: true, damageType: 'sharp', projectile: 'seed', fixedLane: true,
    tiers: [
      { name: 'Seedstream Gatling', cost: 520, blurb: 'Fixed-lane seed stream.', visual: { level: 0, scale: 1 }, maxHp: 140,
        combat: { damage: 1, fireRate: 6.5, range: 240, pierce: 2, projectileSpeed: 700 } },
    ],
  },
  {
    id: 'langstrom_beebox', name: 'Langstrom Beebox', faction: Faction.Frontier, kind: 'combat', sprite: 'langstrom_beebox',
    desc: 'Wooden Langstroth apiary table that spawns hovering bee drones. Bees keep coming out even with no enemy near: up to 10 wait inside its radius (more with upgrades) and swarm the first ones to come (when you possess it, they wait for your shot). They sting for sharp damage and die on contact.  Hits aircraft.',
    antiAir: true, damageType: 'sharp', projectile: 'bee', hitsAir: true, hitsGround: true,
    tiers: [
      { name: 'Langstrom Beebox', cost: 340, blurb: 'Single hive on table. Up to 10 bees gather and wait.', visual: { level: 0, scale: 1 }, maxHp: 130,
        combat: { damage: 14, fireRate: 0.8, range: 230, pierce: 1, projectileSpeed: 210, swarm: 10 } },
    ],
  },
  {
    id: 'wallnut_barrier', name: 'Oakshield Barrier Sprout', faction: Faction.Flora, kind: 'path', sprite: 'wallnut_barrier', singleUse: true,
    desc: 'PATH. Place ON the road: a high-HP blocker that holds up to 6 ground bugs. Dies when chewed through.',
    tiers: [
      { name: 'Oakshield Barrier', cost: 180, blurb: '600 HP road block.', visual: { level: 0, scale: 1 }, maxHp: 600,
        barrier: { hp: 600, blockCap: 6 } },
    ],
  },
  {
    id: 'cherry_pod', name: 'Burst Berry Blast Pod', faction: Faction.Flora, kind: 'path', sprite: 'cherry_pod', singleUse: true,
    desc: 'PATH, single use. Place ON the road; when an enemy gets close the fuse burns (0.7s) and it erupts in a huge fire blast. Also clears rocks & logs.',
    tiers: [
      { name: 'Burst Berry Pod', cost: 240, blurb: 'Huge fire AoE.', visual: { level: 0, scale: 1 }, maxHp: 80,
        barrier: { hp: 80, blockCap: 0, blast: 60, blastRadius: 120 } },
    ],
  },
  // ---------------------------------------------------------------- UNSC (t24)
  {
    id: 'unsc_flak', name: 'Flak AA Battery', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_flak',
    desc: 'ANTI-AIR. Flak bursts shred aircraft (such as Hive Gargoyles) and bloons. Cannot hit ground bugs.', damageType: 'explosive', projectile: 'flak',
    antiAir: true, hitsGround: false,
    tiers: [
      { name: 'Flak Battery', cost: 400, blurb: 'Twin flak, burst 34.', visual: { level: 0, scale: 1 }, maxHp: 170,
        combat: { damage: 2, fireRate: 2.2, range: 210, pierce: 1, splash: 34, projectileSpeed: 900 } },
    ],
  },
  // ------------------------------------------------- UNSC heavy vehicles (t42)
  // Real-size vehicles on a 3x3-cell pad (7.2 m): ~8 m tank, ~11 m gunship. Balanced to the DPS/100c curve (balance/static.md).
  {
    id: 'unsc_tank', name: 'Bulwark Battle Tank', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_tank', footprint: 3,
    placeOn: 'land', movable: true, moveSpeed: 55,
    desc: 'Heavy armour you can relocate. Click ground while selected to drive there. Slow, crushing shells that go through 3 bugs. Ground only. One of its upgrade paths ends in a gunner on the roof.', damageType: 'explosive', element: 'burn', projectile: 'shell',
    hitsAir: false, defaultTargeting: TargetingMode.Strong,
    tiers: [
      { name: 'Light Tank', cost: 1100, blurb: 'Olive light tank with a 90 mm gun. Relocatable.', visual: { level: 0, scale: 1 }, maxHp: 600,
        combat: { knockback: 12, damage: 7, fireRate: 0.5, range: 230, pierce: 3, projectileSpeed: 620 } },
    ],
  },
  {
    id: 'unsc_heli', name: 'Skyranger Gunship', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_heli', footprint: 3, airborne: true,
    placeOn: 'air', movable: true, moveSpeed: 110,
    desc: 'Hovering attack helicopter. Places over land or water. Click ground/water while selected to fly there. Chin gun hits ground AND air.', damageType: 'ballistic', projectile: 'bullet',
    antiAir: true,
    tiers: [
      { name: 'Scout Gunship', cost: 900, blurb: 'Chin cannon. Relocatable over land or water.', visual: { level: 0, scale: 1 }, maxHp: 380,
        combat: { damage: 2, fireRate: 5, range: 200, pierce: 1, projectileSpeed: 1000 } },
    ],
  },

  // ------------------------------------------------- Vanguard naval / coastal (t57)
  {
    id: 'unsc_destroyer', name: 'Tidebreaker Destroyer', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_destroyer', footprint: 3,
    placeOn: 'water',
    desc: 'Battleship, water only. Its missiles climb off the deck, tip over and dive on the target; the explosion hurts everyone around it, in the air too. Upgrades let it hit anywhere on the map, or carry a nuke.', damageType: 'explosive', element: 'wet', projectile: 'missile',
    antiAir: true, defaultTargeting: TargetingMode.First,
    tiers: [
      { name: 'Patrol Corvette', cost: 850, blurb: 'Missile cells aft, two gun turrets forward.', visual: { level: 0, scale: 1 }, maxHp: 420,
        combat: { damage: 4, fireRate: 1.1, range: 260, pierce: 2, splash: 48, projectileSpeed: 700, status: 3 } },
    ],
  },
  {
    id: 'unsc_beacon', name: 'Harbor Beacon', faction: Faction.UNSC, kind: 'combat', sprite: 'proc:unsc_beacon', footprint: 2,
    placeOn: 'amphibious', hitscan: true,
    desc: 'Lighthouse for land, shore or water. Hitscan laser beam; damage ramps the longer it stays locked on the same target.', damageType: 'energy', element: 'shock', projectile: 'laser',
    antiAir: true, defaultTargeting: TargetingMode.Strong,
    tiers: [
      { name: 'Harbor Lantern', cost: 700, blurb: 'Steady shaft; burn cap ×2.5.', visual: { level: 0, scale: 1 }, maxHp: 280,
        combat: { damage: 2.5, fireRate: 4, range: 240, pierce: 3, lockRamp: 0.25, lockRampMax: 1.5 } },
    ],
  },
  // ------------------------------------------------------------ FRONTIER (t24/25)
  {
    id: 'stone_wall', name: 'Stone Wall', faction: Faction.Frontier, kind: 'cover', sprite: 'stone_wall',
    desc: 'COVER / GARRISON. Thick masonry: garrisoned troops take far less damage and shoot farther.',
    tiers: [
      { name: 'Stone Wall', cost: 220, blurb: '2 slots, -55% dmg, +20% range.', visual: { level: 0, scale: 1 }, maxHp: 500,
        cover: { auraRadius: 90, bonusMaxHp: 15, bonusRangePct: 0.05, garrisonSlots: 2, regen: 1, garrisonProtect: 0.55, garrisonRangePct: 0.2 } },
    ],
  },
  {
    id: 'boomerang_monkey', name: 'Glaive Scout', faction: Faction.Primates, kind: 'combat', sprite: 'boomerang_monkey',
    desc: 'Curving boomerangs slice through a crowd on the way out AND back. Sharp: cannot pop Lead.', damageType: 'sharp', projectile: 'boomerang',
    tiers: [
      { name: 'Glaive Scout', cost: 325, blurb: 'Out-and-back blade, pierce 5.', visual: { level: 0, scale: 1 }, maxHp: 130,
        combat: { damage: 1.13, fireRate: 1.32, range: 165, pierce: 5, projectileSpeed: 480 } },
    ],
  },
  {
    id: 'hypno_shroom', name: 'Charmcap', faction: Faction.Flora, kind: 'hypno', sprite: 'hypno_shroom',
    desc: 'Puffs hypnotic spores: the strongest enemy it can hold switches sides and marches back down the road fighting its old friends. Small enemies turn at any health, big ones and flyers once they are weak, and even BOSSES when they are nearly beaten.',
    tiers: [
      { name: 'Charmcap', cost: 450, blurb: 'Spores every 5 s, holds 3 converts. Up to 30 HP at any health, bigger ones below 35%, bosses below 20%.', visual: { level: 0, scale: 1 }, maxHp: 90,
        hypno: { perMin: 12, maxConverted: 3, maxHp: 30, weakPct: 0.35, bossPct: 0.2, range: 150, power: 1 } },
    ],
  },
  {
    id: 'chomper', name: 'Snapjaw', faction: Faction.Flora, kind: 'combat', sprite: 'chomper', hitsAir: false, damageType: 'melee',
    desc: 'Short-range snapping plant: swallows small enemies WHOLE (no bounty lost), bites big ones hard. Ground only.',
    tiers: [
      { name: 'Snapjaw', cost: 300, blurb: 'Devours enemies up to 20 HP.', visual: { level: 0, scale: 1 }, maxHp: 180,
        combat: { damage: 7.47, fireRate: 0.35, range: 80, pierce: 1, devour: 20 } },
    ],
  },
  {
    id: 'tesla_coil', name: 'Tesla Coil', faction: Faction.Frontier, kind: 'combat', sprite: 'tesla_coil', damageType: 'energy', element: 'shock', projectile: 'tesla', hitscan: true,
    desc: 'Frontier storm-tech: lightning arcs to the target then CHAINS between nearby enemies (80% per jump). Shocks shields. Hits aircraft.', hitsAir: true, antiAir: true,
    tiers: [
      { name: 'Tesla Coil', cost: 550, blurb: 'Chains to 3 enemies.', visual: { level: 0, scale: 1 }, maxHp: 150,
        combat: { damage: 4, fireRate: 0.9, range: 160, pierce: 1, chain: 3, shieldBreak: 2, status: 1.5 } },
    ],
  },
  {
    id: 'arcane_obelisk', name: 'Arcane Mystic Obelisk', faction: Faction.Frontier, kind: 'combat', sprite: 'arcane_obelisk', armorPiercing: true,
    desc: 'Slow, heavy arcane blasts: strip energy shields, destroy armor plating, splash. Magic pops Lead. Hits aircraft.', antiAir: true, damageType: 'magic', projectile: 'magic',
    tiers: [
      { name: 'Mystic Obelisk', cost: 650, blurb: 'Shield-breaking blasts.', visual: { level: 0, scale: 1 }, maxHp: 160,
        combat: { damage: 12, fireRate: 0.4, range: 200, pierce: 1, splash: 50, armorShred: 0.5, shieldBreak: 3, projectileSpeed: 380 } },
    ],
  },
];


/** t105: hidden cross-type fusion recipe towers (src/data/recipes.ts registers them; never shown in the shop). */
export const HIDDEN_TOWERS: TowerData[] = [];
export const towerById = (id: string) => {
  const t = TOWERS.find((x) => x.id === id) ?? HIDDEN_TOWERS.find((x) => x.id === id);
  if (!t) throw new Error('Unknown tower ' + id);
  return t;
};
