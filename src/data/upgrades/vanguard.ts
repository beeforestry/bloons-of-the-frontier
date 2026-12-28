// Upgrade paths of the Vanguard (human tech). Notation: src/data/paths.ts.
import type { PathSet } from '../paths';

export const VANGUARD_PATHS: Record<string, PathSet> = {
  unsc_autoturret: [
    { key: 'hail', name: 'Hailstorm', icon: '🌧', color: '#5ad1ff', steps: [
      { name: 'Light Bolt', cost: 150, blurb: 'Fires 35% faster.', c: 'fireRate*1.35' },
      { name: 'Twin Barrel', cost: 270, blurb: 'Two barrels, two bullets.', c: 'shots+1' },
      { name: 'Hailstorm', cost: 810, blurb: 'Spins up while it fires, to twice the speed.', c: 'ramp=1 damage*1.25 pierce+1' } ] },
    { key: 'ap', name: 'Breaker Rounds', icon: '🛡', color: '#ff6b5a', steps: [
      { name: 'Heavy Slugs', cost: 150, blurb: 'Bullets hit 55% harder.', c: 'damage*1.55' },
      { name: 'Armour Drill', cost: 270, blurb: 'Goes through 1 more and strips armour.', c: 'pierce+1 armorShred+0.08 damage*1.15' },
      { name: 'Blast Rounds', cost: 810, blurb: 'Every bullet explodes.', c: 'blast=34 damage*2' } ] },
    { key: 'sensors', name: 'Field Sensors', icon: '📡', color: '#9be36a', steps: [
      { name: 'Long Optics', cost: 150, blurb: '20% more reach, +15% damage.', c: 'range*1.2 damage*1.15' },
      { name: 'Laser Tag', cost: 270, blurb: 'Whatever it hits takes 10% more damage from everyone.', c: 'mark=0.1 damage*1.15' },
      { name: 'Sister Gun', cost: 810, blurb: 'A second gun on top picks its own targets.', c: 'mgDamage=3.2 mgRate=5 mgRange=200 mgPierce=2 damage*1.4' } ] },
  ],
  unsc_rail: [
    { key: 'siege', name: 'Siege Rail', icon: '🎯', color: '#ff6b5a', steps: [
      { name: 'Dense Slug', cost: 365, blurb: 'Slugs hit 50% harder.', c: 'damage*1.5' },
      { name: 'Long Rails', cost: 665, blurb: 'Goes through 3 more and hits 35% harder.', c: 'pierce+3 damage*1.35' },
      { name: 'Colossus Lance', cost: 2000, blurb: 'Almost twice the damage, +50% to bosses.', c: 'damage*1.85 bossDmg+0.5 pierce+3 range*1.1' } ] },
    { key: 'capacitor', name: 'Capacitor Bank', icon: '⚡', color: '#ffe95a', steps: [
      { name: 'Quick Charge', cost: 365, blurb: 'Charges 30% faster.', c: 'fireRate*1.3' },
      { name: 'Loose Current', cost: 665, blurb: 'Sparks jump from each hit to 2 neighbours.', c: 'arc+2 damage*1.1' },
      { name: 'Lightning Rail', cost: 2000, blurb: 'Fires 60% faster, and sparks jump to 4 neighbours.', c: 'arc+2 fireRate*1.6 damage*1.2' } ] },
    { key: 'ion', name: 'Ion Storm', icon: '🌩', color: '#8fb8ff', steps: [
      { name: 'Charged Slug', cost: 365, blurb: 'Hits leave enemies shocked. +10% reach.', c: 'status+1.5 range*1.1 damage*1.2' },
      { name: 'Shield Breaker', cost: 665, blurb: 'Tears energy shields and strips armour.', c: 'shieldBreak=3 armorShred+0.3 damage*1.2' },
      { name: 'System Shock', cost: 2000, blurb: 'Every 4th slug stuns for a second. Finishes off anything under 12% health.', c: 'stun=1 execute=0.12 damage*2.2' } ] },
  ],
  unsc_firebase: [
    { key: 'strong', name: 'Stronghold', icon: '🧱', color: '#d6b48a', steps: [
      { name: 'Sandbags', cost: 150, blurb: 'Aura +20 HP, walls 30% tougher.', v: 'bonusMaxHp+20', hp: 1.3 },
      { name: 'Deep Shelter', cost: 270, blurb: '1 more place, troops inside better protected.', v: 'garrisonSlots+1 garrisonProtect+0.06 regen+1' },
      { name: 'Citadel', cost: 810, blurb: '2 more places, a far stronger aura, twice the walls.', v: 'garrisonSlots+2 garrisonProtect+0.1 garrisonRangePct+0.08 bonusMaxHp*1.6 regen*2 auraRadius*1.15', hp: 1.6 } ] },
    { key: 'nest', name: 'Gun Nest', icon: '🔫', color: '#ff6b5a', steps: [
      { name: 'Door Gun', cost: 150, blurb: 'The bunker shoots back with a machine gun.', c: 'damage=1.6 fireRate=3.5 range=170 pierce=1' },
      { name: 'Belt Feed', cost: 275, blurb: 'The gun fires 45% faster and hits 25% harder.', c: 'fireRate*1.45 damage*1.25' },
      { name: 'Quad Nest', cost: 825, blurb: 'Two guns with bursting rounds and more reach.', c: 'shots+1 blast=26 damage*1.5 range*1.15' } ] },
    { key: 'command', name: 'Command Post', icon: '📻', color: '#7fd3ff', steps: [
      { name: 'Field Radio', cost: 150, blurb: 'Aura +7% range, a little wider.', v: 'bonusRangePct+0.07 auraRadius*1.1' },
      { name: 'Drill Sergeant', cost: 275, blurb: 'Everyone in the aura attacks 7% faster.', v: 'ratePct=0.07' },
      { name: 'War Room', cost: 815, blurb: 'Everyone in the aura hits 12% harder, 12% faster and farther.', v: 'dmgPct=0.12 ratePct+0.05 bonusRangePct+0.06 auraRadius*1.15' } ] },
  ],
  unsc_depot: [
    { key: 'bulk', name: 'Bulk Orders', icon: '📦', color: '#ffb84a', steps: [
      { name: 'Bigger Crates', cost: 200, blurb: 'Crates are worth 35% more.', f: 'income*1.35' },
      { name: 'Second Truck', cost: 370, blurb: 'Crates come 30% faster and are worth 20% more.', f: 'payoutsPerMin*1.3 income*1.2' },
      { name: 'Orbital Requisition', cost: 1050, blurb: 'Crates are worth 55% more, and one in five pays double.', f: 'income*1.55 lucky=0.2' } ] },
    { key: 'salvage', name: 'Salvage Yard', icon: '🔩', color: '#c9d1dc', steps: [
      { name: 'Scrap Bin', cost: 200, blurb: '2 scrap and 60 credits after every wave.', f: 'scrapWave=2 waveBonus+60' },
      { name: 'War Bonds', cost: 370, blurb: '+120 credits after every wave.', f: 'waveBonus+120' },
      { name: 'Recycling Plant', cost: 1050, blurb: '8 scrap and +220 credits after every wave, and it never pays less than 70%.', f: 'scrapWave=8 waveBonus+220 steady=0.7' } ] },
    { key: 'quarter', name: 'Quartermaster', icon: '🧰', color: '#7dff9a', steps: [
      { name: 'Conveyor Belt', cost: 200, blurb: 'Crates go straight to your credits, no collecting. Worth 20% more.', f: 'auto=1 income*1.2' },
      { name: 'Spare Parts', cost: 370, blurb: 'Your towers close by upgrade 6% cheaper. Crates worth 20% more.', f: 'disc=0.06 discR=190 income*1.2' },
      { name: 'Field Workshop', cost: 1050, blurb: 'Towers in a wide circle upgrade 14% cheaper. Crates worth 60% more.', f: 'disc+0.08 discR*1.4 income*1.6' } ] },
  ],
  unsc_flak: [
    { key: 'shred', name: 'Skyshredder', icon: '✈', color: '#ff6b5a', steps: [
      { name: 'Steel Balls', cost: 175, blurb: 'Bursts hit 45% harder.', c: 'damage*1.45' },
      { name: 'Hull Cutter', cost: 320, blurb: '+40% to bosses and heavies, hits 25% harder.', c: 'bossDmg+0.4 damage*1.25' },
      { name: 'Shrapnel Cloud', cost: 955, blurb: 'Each burst throws out 5 more pieces.', c: 'frag=5 damage*1.7' } ] },
    { key: 'barrage', name: 'Flak Barrage', icon: '💥', color: '#ffd84a', steps: [
      { name: 'Auto Loader', cost: 175, blurb: 'Fires 30% faster.', c: 'fireRate*1.3' },
      { name: 'Quad Mount', cost: 320, blurb: 'Two shells at once.', c: 'shots+1' },
      { name: 'Wall of Flak', cost: 960, blurb: 'Four shells at once in wider bursts.', c: 'shots+2 splash*1.25' } ] },
    { key: 'dual', name: 'Dual Purpose', icon: '🎚', color: '#9be36a', steps: [
      { name: 'Radar Dish', cost: 175, blurb: '20% more reach, +15% damage.', c: 'range*1.2 damage*1.15' },
      { name: 'Paint the Target', cost: 320, blurb: 'Whatever it hits takes 15% more damage from everyone.', c: 'mark=0.15 damage*1.15' },
      { name: 'Level the Guns', cost: 960, blurb: 'It can fire at the ground too.', c: 'ground=1 fireRate*1.3 damage*1.3' } ] },
  ],
  unsc_tank: [
    { key: 'siege', name: 'Siege Gun', icon: '💥', color: '#ffb35a', steps: [
      { name: 'Long Gun', cost: 395, blurb: 'Shells hit 70% harder.', c: 'damage*1.7' },
      { name: 'High Explosive', cost: 720, blurb: 'Shells explode on impact and hit 25% harder.', c: 'blast=44 damage*1.25' },
      { name: 'Siege Breaker', cost: 2160, blurb: 'A giant shell: wide blast, every 4th one stuns, +30% to bosses.', c: 'damage*3.1 blast*1.35 stun=0.9 bossDmg+0.3' } ] },
    { key: 'hunter', name: 'Hunter Killer', icon: '🎯', color: '#7affc8', steps: [
      { name: 'Autoloader', cost: 395, blurb: 'Fires 50% faster.', c: 'fireRate*1.5' },
      { name: 'Tuned Engine', cost: 720, blurb: 'Drives 60% faster, 12% more reach, +45% damage.', c: 'drive=0.6 range*1.12 damage*1.45' },
      { name: 'Roof Gunner', cost: 2160, blurb: 'A gunner on the roof picks his own targets while the main gun fires faster.', c: 'mgDamage=8 mgRate=6 mgRange=220 mgPierce=2 fireRate*1.35' } ] },
    { key: 'bunker', name: 'Rolling Bunker', icon: '🛡', color: '#8fb8ff', steps: [
      { name: 'Extra Plates', cost: 390, blurb: '60% more health, +25% damage.', c: 'damage*1.25', hp: 1.6 },
      { name: 'Plate Cracker', cost: 715, blurb: 'Shells tear off armour and hit 50% harder.', c: 'armorShred+0.5 damage*1.5' },
      { name: 'Mobile Command', cost: 2155, blurb: 'Carries 2 troops and shields everyone around it wherever it drives.', c: 'damage*2.2 fireRate*1.4', v: 'auraRadius=170 bonusMaxHp=45 bonusRangePct=0.12 garrisonSlots=2 garrisonProtect=0.65 garrisonRangePct=0.25 regen=4 dmgPct=0.08', hp: 1.3 } ] },
  ],
  unsc_heli: [
    { key: 'rockets', name: 'Rocket Rails', icon: '🚀', color: '#ff8a5a', steps: [
      { name: 'Rocket Pods', cost: 335, blurb: 'Every 4th shot is an exploding rocket.', c: 'rockets=0.25 damage*1.15' },
      { name: 'Hot Warheads', cost: 620, blurb: 'Everything hits 40% harder.', c: 'damage*1.4' },
      { name: 'Rocket Storm', cost: 1855, blurb: 'Every 2nd shot is a rocket, fired two at a time.', c: 'rockets=0.5 shots+1 damage*1.1' } ] },
    { key: 'chain', name: 'Chain Guns', icon: '🔫', color: '#ffd84a', steps: [
      { name: 'Second Gun', cost: 340, blurb: 'Two guns at once.', c: 'shots+1' },
      { name: 'Hard Points', cost: 620, blurb: 'Bullets go through 1 more and hit 25% harder.', c: 'pierce+1 damage*1.25' },
      { name: 'Buzzsaw', cost: 1860, blurb: 'The guns speed up by 80% while they fire.', c: 'ramp=0.8 damage*1.35' } ] },
    { key: 'patrol', name: 'Night Patrol', icon: '🌙', color: '#8fb8ff', steps: [
      { name: 'Turbines', cost: 335, blurb: 'Flies 50% faster, 10% more reach, +15% damage.', c: 'drive=0.5 range*1.1 damage*1.15' },
      { name: 'Searchlight', cost: 620, blurb: 'Whatever it hits takes 10% more damage from everyone.', c: 'mark=0.1 damage*1.2' },
      { name: 'Hunter Patrol', cost: 1855, blurb: 'Hunts across the map by itself and finishes off anything under 12% health.', c: 'chase=1 execute=0.12 damage*3 drive+0.3' } ] },
  ],
  unsc_destroyer: [
    { key: 'tidal', name: 'Tidal Barrage', icon: '🌊', color: '#4ab8ff', steps: [
      { name: 'Wet Warheads', cost: 330, blurb: 'Blasts 25% wider; Soaked lasts 60% longer.', c: 'splash*1.25 status*1.6 damage*1.1' },
      { name: 'Second Launcher', cost: 605, blurb: 'Two missiles at once.', c: 'shots+1' },
      { name: 'Tidal Wave', cost: 1805, blurb: 'Four missiles at once that slow what they hit by 30%.', c: 'shots+2 slow+0.3 splash*1.1' } ] },
    { key: 'broadside', name: 'Broadside', icon: '💣', color: '#ff8a5a', steps: [
      { name: 'Heavy Warhead', cost: 330, blurb: 'Missiles hit 50% harder.', c: 'damage*1.5' },
      { name: 'Quick Reload', cost: 605, blurb: 'Fires 35% faster.', c: 'fireRate*1.35' },
      { name: 'Sunfall Nuke', cost: 3400, blurb: 'Ability: a nuke hits the whole map. Missiles hit 2.6 times as hard, +50% to bosses.', c: 'nuke=500 damage*2.6 bossDmg+0.5 armorShred+0.3' } ] },
    { key: 'picket', name: 'Radar Picket', icon: '📡', color: '#9be36a', steps: [
      { name: 'Tall Mast', cost: 330, blurb: '20% more reach, +15% damage.', c: 'range*1.2 damage*1.15' },
      { name: 'Satellite Link', cost: 1250, blurb: 'Missiles reach the whole map. What they hit takes 12% more damage from everyone.', c: 'global=1 mark=0.12 damage*1.15' },
      { name: 'Deck Guns', cost: 2100, blurb: 'Quick deck guns pick their own targets between missiles.', c: 'mgDamage=6 mgRate=6 mgRange=290 mgPierce=2 fireRate*1.2' } ] },
  ],
  unsc_beacon: [
    { key: 'lens', name: 'Burning Lens', icon: '🔆', color: '#ff8a3a', steps: [
      { name: 'Ground Lens', cost: 275, blurb: 'Heats up 60% faster.', c: 'lockRamp*1.6 damage*1.1' },
      { name: 'White Heat', cost: 505, blurb: 'Gets much hotter on one target.', c: 'lockRampMax+1.2 damage*1.15' },
      { name: 'Lighthouse Laser', cost: 1510, blurb: 'Hotter still, sets targets on fire, +40% to bosses.', c: 'damage*2.1 lockRampMax+1 bossDmg+0.4 status+2', el: 'burn' } ] },
    { key: 'twin', name: 'Twin Lamp', icon: '💡', color: '#ffe95a', steps: [
      { name: 'Fast Shutter', cost: 275, blurb: 'The beam burns 30% faster.', c: 'fireRate*1.3' },
      { name: 'Wide Shaft', cost: 505, blurb: 'Goes through 4 more and burns 15% harder.', c: 'pierce+4 damage*1.15' },
      { name: 'Three Beams', cost: 1510, blurb: 'Splits into three beams, each on its own target.', c: 'shots+2 damage*1.1' } ] },
    { key: 'harbour', name: 'Safe Harbour', icon: '⚓', color: '#7fd3ff', steps: [
      { name: 'Clear Lamp', cost: 275, blurb: '15% more reach, hits leave enemies shocked.', c: 'range*1.15 status+1.5 damage*1.1' },
      { name: 'Guiding Light', cost: 505, blurb: 'Towers and troops close by see 8% farther.', v: 'auraRadius=190 bonusRangePct=0.08 bonusMaxHp=15 regen=2', c: 'damage*1.15' },
      { name: 'Beacon of Hope', cost: 1510, blurb: 'Everyone close by hits 10% harder; its target takes 15% more from all.', v: 'dmgPct=0.1 bonusRangePct+0.06 regen+3 auraRadius*1.15', c: 'mark=0.15 damage*1.45' } ] },
  ],
};
