// Upgrade paths of the Frontier. Notation: src/data/paths.ts.
import type { PathSet } from '../paths';

export const FRONTIER_PATHS: Record<string, PathSet> = {
  langstrom_beebox: [
    { key: 'sting', name: 'Fierce Sting', icon: '🐝', color: '#ff8a3a', steps: [
      { name: 'Angry Bees', cost: 230, blurb: 'Stings hurt 45% more.', c: 'damage*1.45' },
      { name: 'Giant Killers', cost: 360, blurb: '+50% to bosses and heavies, stings strip armour.', c: 'bossDmg+0.5 armorShred+0.15 damage*1.15' },
      { name: 'Burning Venom', cost: 800, blurb: 'Every sting bursts and hurts the bugs around it.', c: 'damage*3 splash=38' } ] },
    { key: 'swarm', name: 'Full Hive', icon: '🍯', color: '#ffd84a', steps: [
      { name: 'Second Box', cost: 225, blurb: 'Bees come 35% faster; 14 can wait.', c: 'fireRate*1.35 swarm+4' },
      { name: 'Honey Supers', cost: 365, blurb: '30% faster again; 18 can wait.', c: 'fireRate*1.3 swarm+4' },
      { name: 'Triple Apiary', cost: 800, blurb: 'Bees come twice as fast; 30 can wait.', c: 'fireRate*2 swarm+12 damage*2.5' } ] },
    { key: 'keeper', name: 'Wise Keeper', icon: '🌼', color: '#9be36a', steps: [
      { name: 'Scout Bees', cost: 220, blurb: '20% more reach, faster bees, +15% damage.', c: 'range*1.2 projectileSpeed*1.3 damage*1.15' },
      { name: 'Sticky Feet', cost: 370, blurb: 'Stings slow by 25%.', c: 'slow+0.25 damage*1.2' },
      { name: 'Honey Trap', cost: 800, blurb: 'Stung bugs drip honey: puddles that slow and hurt everyone behind them.', c: 'damage*1.9 poolDps=9 poolDur=4 poolR=44 slow+0.15 fireRate*1.2' } ] },
  ],
  stone_wall: [
    { key: 'thick', name: 'Thick Stone', icon: '🧱', color: '#c9b48a', steps: [
      { name: 'Double Course', cost: 140, blurb: '50% more health.', hp: 1.5, v: 'regen+0.5' },
      { name: 'Inner Walk', cost: 220, blurb: 'Troops inside take much less damage.', v: 'garrisonProtect+0.1 regen+1.5' },
      { name: 'Keep Wall', cost: 490, blurb: 'Twice the health; everyone close by gets +60 HP.', hp: 1.9, v: 'bonusMaxHp+45 auraRadius*1.4 regen*1.5 garrisonProtect+0.05' } ] },
    { key: 'slits', name: 'Firing Slits', icon: '🏹', color: '#7fd3ff', steps: [
      { name: 'Narrow Slits', cost: 140, blurb: 'Troops inside shoot 10% farther.', v: 'garrisonRangePct+0.1' },
      { name: 'Longer Wall', cost: 220, blurb: 'Room for 1 more.', v: 'garrisonSlots+1' },
      { name: 'Great Rampart', cost: 490, blurb: 'Room for 2 more; everyone on and near it hits 10% harder, 10% faster.', v: 'garrisonSlots+2 garrisonRangePct+0.08 dmgPct=0.1 ratePct=0.1 auraRadius*1.35' } ] },
    { key: 'spikes', name: 'Spiked Rampart', icon: '🌵', color: '#a6e06a', steps: [
      { name: 'Stakes', cost: 140, blurb: 'Bugs that come close get hurt.', z: 'radius=95 dps=4' },
      { name: 'Trench', cost: 220, blurb: 'It also slows them by 25%.', z: 'slow=0.25 dps*1.3' },
      { name: 'Field of Spikes', cost: 490, blurb: 'Spikes all around: far more damage, slowed by 40%.', z: 'radius*1.4 dps*2.8 slow+0.15' } ] },
  ],
  tesla_coil: [
    { key: 'web', name: 'Arc Web', icon: '🕸', color: '#9fd8ff', steps: [
      { name: 'Longer Arcs', cost: 325, blurb: 'Chains to 2 more.', c: 'chain+2 damage*1.05' },
      { name: 'Tall Spire', cost: 520, blurb: 'Chains to 2 more, 12% more reach.', c: 'chain+2 range*1.12 damage*1.1' },
      { name: 'Storm Net', cost: 1150, blurb: 'Chains to 12 and slows them all by 45%.', c: 'chain+5 slow+0.45 damage*1.9 fireRate*1.1' } ] },
    { key: 'overcharge', name: 'Overcharge', icon: '⚡', color: '#fff36a', steps: [
      { name: 'Thick Coils', cost: 330, blurb: 'Lightning hits 40% harder.', c: 'damage*1.4' },
      { name: 'Lasting Shock', cost: 515, blurb: 'Hits 25% harder, Shocked lasts 60% longer.', c: 'damage*1.25 status*1.6' },
      { name: 'Thunder Citadel', cost: 1150, blurb: 'Nearly three times the damage; every 4th bolt stuns the whole chain.', c: 'damage*2.8 stun=0.7 shieldBreak+1' } ] },
    { key: 'field', name: 'Static Field', icon: '🌐', color: '#b48cff', steps: [
      { name: 'Fast Capacitor', cost: 325, blurb: 'Fires 25% faster.', c: 'fireRate*1.25' },
      { name: 'Humming Ground', cost: 520, blurb: 'The ground around it shocks whoever walks there.', z: 'radius=140 dps=3.5' },
      { name: 'Living Storm', cost: 1150, blurb: 'A wide field that hurts three times as much and slows. Fires faster.', c: 'fireRate*1.3 damage*1.25', z: 'dps*3.2 radius*1.25 slow=0.2' } ] },
  ],
  arcane_obelisk: [
    { key: 'weight', name: 'Astral Weight', icon: '☄', color: '#ffb35a', steps: [
      { name: 'Heavy Rune', cost: 375, blurb: 'Blasts hit 45% harder.', c: 'damage*1.45' },
      { name: 'Wide Rune', cost: 595, blurb: 'Blasts 30% wider and 15% harder.', c: 'splash*1.3 damage*1.15' },
      { name: 'Falling Star', cost: 1330, blurb: 'Nearly twice the damage; every 4th blast stuns for a second.', c: 'damage*1.8 stun=1 splash*1.15' } ] },
    { key: 'cycle', name: 'Rune Cycle', icon: '♾', color: '#7affc8', steps: [
      { name: 'Turning Stones', cost: 375, blurb: 'Casts 30% faster.', c: 'fireRate*1.3' },
      { name: 'Echo', cost: 600, blurb: 'The blast jumps to 2 neighbours.', c: 'arc+2 damage*1.1' },
      { name: 'Twin Moons', cost: 1325, blurb: 'Two blasts at once, cast faster.', c: 'shots+1 fireRate*1.2' } ] },
    { key: 'unmake', name: 'Unmaking', icon: '🕳', color: '#c79bff', steps: [
      { name: 'Rust Rune', cost: 370, blurb: 'Destroys armour and shields faster.', c: 'armorShred+0.25 shieldBreak+1.5 damage*1.2' },
      { name: 'Open Wound', cost: 600, blurb: 'Whatever it hits takes 15% more damage from everyone.', c: 'mark=0.15 damage*1.1' },
      { name: 'Erase', cost: 1330, blurb: 'Finishes off anything under 15% health, +60% to bosses.', c: 'execute=0.15 bossDmg+0.6 mark+0.08 damage*2' } ] },
  ],
};
