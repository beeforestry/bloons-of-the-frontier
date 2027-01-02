// Who sounds like what: the one place that says which sound a tower, a troop or a monster makes. Used by the map and by first person alike.
// The sounds themselves are made in src/audio/bank.ts (forged) and src/audio/Sfx.ts (the older, played by name).
import type { Voice } from '../audio/bank';
import type { FpSfxName } from './Game';
import type { EnemyData, UnitTier } from '../core/types';
import type { Tower } from '../entities/Tower';
import type { Unit } from '../entities/Unit';
import type { ActKind } from './acts';

const TOWER: Record<string, FpSfxName> = {
  dart_monkey: 'dart', ninja_monkey: 'shuriken', boomerang_monkey: 'glaive', wizard_monkey: 'arcane', super_monkey: 'beam', sniper_monkey: 'marksman', glue_slinger: 'glue',
  solar_pea_fusion: 'pea', gatling_cherry_bomber: 'berrygun', repeater_gatling: 'seedgun', flame_melon_mortar: 'mortar', star_emperor: 'star', frost_wallnut_bastion: 'frost', sunflower: 'sunray', chomper: 'chomp', hypno_shroom: 'spore',
  unsc_autoturret: 'chaingun', unsc_rail: 'rail', unsc_firebase: 'rifle', unsc_flak: 'flak', unsc_tank: 'cannon', unsc_destroyer: 'missile', unsc_beacon: 'beacon', langstrom_beebox: 'bee', tesla_coil: 'tesla', arcane_obelisk: 'obelisk',
};
/** A tower's shot. `second` = its other gun (the tank's roof gunner). */
export const towerVoice = (tw: Tower, second = false): FpSfxName => (second ? 'mg' : TOWER[tw.data.id] ?? 'dart');

/** A troop's or vehicle's weapon. */
export function unitVoice(u: Unit, w: UnitTier['weapon'], ranged: boolean): FpSfxName {
  const id = u.data.id; if (!ranged || w.type === 'melee') return id === 'paladin' ? (/radiant|blessed/i.test(w.name) ? 'holyhammer' : 'hammer') : id === 'farmhand' ? 'mend' : 'blade';
  if (u.data.vehicle) return w.projectile === 'shell' ? 'cannon' : /rocket/i.test(w.name) ? 'rocketgun' : w.type === 'energy' ? 'gauss' : 'chaingun';
  if (w.beam || w.type === 'energy') return 'aegis';
  if (w.projectile === 'rocket') return 'rocket'; if (/^ak-/i.test(w.name)) return 'ak';
  if (w.projectile === 'arrow') return w.type === 'magic' ? 'elfarrow' : 'arrow';
  return w.projectile === 'shell' ? 'cannon' : w.projectile === 'dart' ? 'dart' : /smg/i.test(w.name) ? 'smg' : /musket/i.test(w.name) ? 'musket' : 'rifle';
}

const ACT: Record<ActKind, Voice | null> = {
  bite: 'h_bite', claws: 'h_claws', gore: 'h_gore', punch: 'h_punch', arms: 'h_arms', maul: 'h_maul', stab: 'h_stab', club: 'h_club', feed: 'h_feed', fangs: 'h_fangs', bomb: 'h_bomb',
  skitter: 'h_skitter', pounce: 'h_pounce', charge: 'h_charge', roll: 'h_curl', lay: 'h_lay', hatch: 'h_hatch', smoke: 'h_smoke', mend: 'h_mend', leap: 'h_chuleap', hiss: 'h_chuhiss', burrow: 'h_burrow', surface: null, bees: 'h_bees', wall: null, road: null, // (the vines make their own noise where they grow: game/vines.ts)
  acid: 'h_acid', rain: 'h_rain', laser: 'h_laser', sweep: 'h_sweep', smash: 'h_smash', throw: 'h_throw', split: 'h_split', rings: 'h_rings', web: 'h_web', storm: 'h_storm', lash: 'h_lash', shed: 'h_shed', erupt: 'h_erupt',
  carpet: 'h_carpet', drop: 'h_drop', bombs: 'h_bombs', ram: 'h_ram', fireball: 'h_flame', flame: 'roar_dead', roar: 'roar_giant', slam: 'roar', // (t275)
};
/** What monster `id` does, heard. */
export const actVoice = (id: string, k: ActKind): Voice | null => (k === 'bite' ? biteVoice(id) : ACT[k]);
const BITE: Record<string, Voice> = { hunter: 'h_claws', armadillo: 'h_claws', chupacabra: 'h_claws', changa: 'h_claws', charger: 'h_gore', ironback: 'h_gore', apiarist: 'h_punch', bramble: 'h_arms', bile_titan: 'h_maul', boss_leviathan: 'h_maul', boss_scarab: 'h_stab', boss_dreadnought: 'h_club', boss_weaver: 'h_feed', boss_worms: 'h_fangs', worm_swarm: 'h_fangs', rift_lancer: 'h_lance', gargoyle: 'h_claws' };
/** Its plain hit, on the lanes too. */
export const biteVoice = (id: string): Voice => BITE[id] ?? 'h_bite';

const CALL: Record<string, Voice> = { scavenger: 'c_small', hunter: 'c_hunter', gargoyle: 'c_wing', wyrm_scout: 'c_wing', wyrm_fire: 'c_wing', wyrm_iron: 'c_wing', worm_swarm: 'c_worm', boss_worms: 'c_worm', bramble: 'c_vine', apiarist: 'c_mask', rift_lancer: 'c_hunter', warden: 'c_hunter', mender: 'c_mender', armadillo: 'c_armadillo', chupacabra: 'c_chupacabra', changa: 'c_changa', boss_weaver: 'c_hunter', hive_nest: 'nest' };
/** The noise it makes while it is about; null = none (balloons, ships, vines). */
export const callVoice = (d: EnemyData): Voice | null => (d.family === 'bloon' || d.vine || d.ship || d.mirror ? null : CALL[d.id] ?? 'c_heavy');
/** A boss showing up, or losing its temper. */
export const roarVoice = (id: string): Voice => (id === 'boss_leviathan' ? 'roar_giant' : id === 'boss_dragon' ? 'roar_giant' : id === 'boss_dreadnought' ? 'roar_dead' : id === 'boss_weaver' ? 'roar_spider' : id === 'boss_zeppelin' || id === 'moab' || id === 'rift_carrier' ? 'horn' : 'roar');
/** What it leaves behind, killed by nothing special (fire, ice, blasts have their own); null = a balloon's pop. */
export function deathVoice(d: EnemyData): Voice | null {
  if (d.id === 'lead') return 'poplead'; if (d.id === 'ceramic') return 'popclay'; if (d.family === 'bloon') return null;
  return d.vine ? 'woodbreak' : d.id === 'apiarist' ? 'down' : d.heavy || d.nest || d.radius >= 17 ? 'squash' : 'squish';
}
/** Smaller things sound higher. */
export const pitchOf = (d: EnemyData) => Math.max(0.7, Math.min(1.25, 1.32 - d.radius * 0.0125));
/** What a vehicle or ship sounds like while it runs. */
export const motorVoice = (id: string): Voice | null => (id === 'skyranger' ? 'l_rotor' : id === 'scorpion' || id === 'unsc_tank' ? 'l_tracks' : id === 'warthog' ? 'l_motor' : id === 'rift_carrier' ? 'l_ship' : id === 'boss_zeppelin' || id === 'moab' ? 'l_props' : null);
