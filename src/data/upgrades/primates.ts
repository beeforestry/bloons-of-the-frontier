// Upgrade paths of the Primates. Notation: src/data/paths.ts. Order inside a path = step 1, 2, 3.
import type { PathSet } from '../paths';

export const PRIMATE_PATHS: Record<string, PathSet> = {
  dart_monkey: [
    { key: 'heavy', name: 'Heavy Throw', icon: '🎯', color: '#ff6b5a', steps: [
      { name: 'Weighted Tips', cost: 95, blurb: 'Darts hit 45% harder.', c: 'damage*1.45' },
      { name: 'Red-Hot Iron', cost: 180, blurb: 'Glowing darts pop Lead and hit 30% harder.', c: 'damage*1.3 hot=1' },
      { name: 'Longshot Marksman', cost: 535, blurb: 'One huge dart: far reach, many critical hits, +40% to bosses.', c: 'damage*2.4 range*1.25 critAdd+0.2 bossDmg+0.4 pierce+1' } ] },
    { key: 'rapid', name: 'Quick Hands', icon: '💨', color: '#5ad1ff', steps: [
      { name: 'Loose Wrist', cost: 100, blurb: 'Throws 35% faster.', c: 'fireRate*1.35' },
      { name: 'Double Handful', cost: 180, blurb: 'Two darts per throw.', c: 'shots+1' },
      { name: 'Rapid Volley', cost: 535, blurb: 'A fan of four darts, thrown faster and faster while there are targets.', c: 'shots+2 fireRate*1.3 ramp=0.5' } ] },
    { key: 'craft', name: 'Trail Craft', icon: '🧭', color: '#9be36a', steps: [
      { name: 'Lookout Post', cost: 95, blurb: 'Sees 20% farther, darts go through 1 more.', c: 'range*1.2 pierce+1' },
      { name: 'Paint Darts', cost: 175, blurb: 'Whatever it hits takes 10% more damage from everyone. Reaches aircraft.', c: 'mark=0.1 air=1 damage*1.2' },
      { name: 'Splinter Darts', cost: 530, blurb: 'Every dart breaks into 3 sharp splinters on its first hit.', c: 'frag=3 damage*2.3 pierce+2' } ] },
  ],
  ninja_monkey: [
    { key: 'frost', name: 'Frost Kunai', icon: '❄', color: '#9fe8ff', steps: [
      { name: 'Cold Steel', cost: 165, blurb: 'Hits chill and slow by 20%.', c: 'slow+0.2 status+1.5 damage*1.15', el: 'chill' },
      { name: 'Numbing Edge', cost: 305, blurb: 'Hits 50% harder, slows by 30%.', c: 'damage*1.5 slow+0.1 status+0.5' },
      { name: 'Stillwater Veil', cost: 920, blurb: 'Every 4th throw freezes what it hits on the spot.', c: 'stun=0.6 damage*2 shots+1' } ] },
    { key: 'shadow', name: 'Shadow Blade', icon: '🗡', color: '#b06bff', steps: [
      { name: 'Honed Stars', cost: 170, blurb: 'Stars cut 45% deeper.', c: 'damage*1.45' },
      { name: 'Third Blade', cost: 310, blurb: 'Three stars per throw.', c: 'shots+1' },
      { name: 'Thousand Cuts', cost: 935, blurb: 'Five stars at once that go through crowds and often crit.', c: 'shots+2 pierce+2 damage*1.3 critAdd+0.1' } ] },
    { key: 'hunter', name: 'Silent Hunter', icon: '👁', color: '#ffd36a', steps: [
      { name: 'Seeking Stars', cost: 165, blurb: 'Stars turn after their target. +10% reach.', c: 'homing=1 range*1.1 damage*1.15' },
      { name: 'Last Breath', cost: 305, blurb: 'Finishes off anything under 12% health.', c: 'execute=0.12 damage*1.25' },
      { name: 'No Witnesses', cost: 920, blurb: 'Finishes off anything under 25% health, +50% to bosses, faster throws.', c: 'execute=0.25 bossDmg+0.5 fireRate*1.4 damage*1.5' } ] },
  ],
  wizard_monkey: [
    { key: 'storm', name: 'Stormcaller', icon: '⚡', color: '#d6f6ff', steps: [
      { name: 'Static Charge', cost: 165, blurb: 'Bolts leave enemies shocked and hit 20% harder.', c: 'status+1.5 damage*1.2', el: 'shock' },
      { name: 'Forked Spell', cost: 300, blurb: 'Lightning jumps from each hit to 2 neighbours.', c: 'arc+2' },
      { name: 'Thunderhead', cost: 900, blurb: 'Lightning jumps to 5 neighbours and every bolt hits twice as hard.', c: 'arc+3 damage*2.1 splash*1.2' } ] },
    { key: 'pyro', name: 'Pyromancer', icon: '🔥', color: '#ff8a3a', steps: [
      { name: 'Ember Bolt', cost: 165, blurb: 'Bolts set enemies on fire.', c: 'status+2.5 damage*1.2', el: 'burn' },
      { name: 'Wide Blaze', cost: 300, blurb: 'Bursts 35% wider and 30% harder.', c: 'splash*1.35 damage*1.3' },
      { name: 'Scorched Circle', cost: 895, blurb: 'Two bolts at once, and the ground keeps burning where they land.', c: 'shots+1 damage*1.3 poolDps=5 poolDur=3.5 poolR=42' } ] },
    { key: 'scholar', name: 'Rune Scholar', icon: '📜', color: '#c79bff', steps: [
      { name: 'Quick Chant', cost: 165, blurb: 'Casts 30% faster.', c: 'fireRate*1.3' },
      { name: 'Hex Mark', cost: 305, blurb: 'Whatever it hits takes 12% more damage from everyone.', c: 'mark=0.12 damage*1.15' },
      { name: 'Teaching Circle', cost: 910, blurb: 'Towers and troops close by attack 12% faster and hit 10% harder.', c: 'fireRate*1.35 damage*1.8', a: 'radius=150 ratePct=0.12 dmgPct=0.1' } ] },
  ],
  super_monkey: [
    { key: 'plasma', name: 'Plasma Lance', icon: '🔆', color: '#ff5ad1', steps: [
      { name: 'Hot Beam', cost: 640, blurb: 'Beams hit 45% harder.', c: 'damage*1.45' },
      { name: 'Burn Through', cost: 1175, blurb: 'Beams go through 2 more and hit 20% harder.', c: 'pierce+2 damage*1.2' },
      { name: 'Plasma Lance', cost: 3525, blurb: 'Twice the damage, +60% to bosses, melts energy shields.', c: 'damage*2.05 bossDmg+0.6 shieldBreak=2 pierce+1' } ] },
    { key: 'hyper', name: 'Hyper Beam', icon: '⚡', color: '#7affc8', steps: [
      { name: 'Fast Pulse', cost: 640, blurb: 'Fires 25% faster.', c: 'fireRate*1.25' },
      { name: 'Second Eye', cost: 1175, blurb: 'Two beams at once, each on its own target.', c: 'shots+1' },
      { name: 'Overdrive Gaze', cost: 3535, blurb: 'Three beams that speed up by 60% while they fire.', c: 'shots+1 ramp=0.6 damage*1.15' } ] },
    { key: 'overwatch', name: 'Sky Watch', icon: '🛰', color: '#8fb8ff', steps: [
      { name: 'High Hover', cost: 625, blurb: '20% more reach, +20% damage.', c: 'range*1.2 damage*1.2' },
      { name: 'Cool Lenses', cost: 1150, blurb: 'Laser Sweep is ready 35% sooner. Hits mark enemies: +8% damage from everyone.', c: 'abilCut=0.35 mark=0.08 damage*1.15' },
      { name: 'Sunfall Sweep', cost: 3445, blurb: 'Laser Sweep fires by itself, twice as often. Beams finish off anything under 10% health.', c: 'abilAuto=1 abilCut+0.15 execute=0.1 damage*1.6' } ] },
  ],
  money_monkey: [
    { key: 'trade', name: 'Day Trading', icon: '📈', color: '#7dff9a', steps: [
      { name: 'Second Screen', cost: 190, blurb: 'Crates are worth 40% more.', f: 'income*1.4' },
      { name: 'Hot Tips', cost: 350, blurb: 'Crates come 25% faster and are worth 20% more.', f: 'income*1.22 payoutsPerMin*1.25' },
      { name: 'Trading Floor', cost: 960, blurb: 'Crates are worth 55% more, and one in four pays double.', f: 'income*1.55 lucky=0.25' } ] },
    { key: 'vault', name: 'Savings Vault', icon: '🏦', color: '#ffd84a', steps: [
      { name: 'Piggy Bank', cost: 190, blurb: '+80 credits after every wave.', f: 'waveBonus+80' },
      { name: 'Interest', cost: 350, blurb: 'After each wave: 4% of the credits you hold, up to 120.', f: 'interest=0.04 interestCap=120' },
      { name: 'Golden Vault', cost: 960, blurb: '8% interest up to 400, +110 per wave, and it never pays less than 75%.', f: 'interest=0.08 interestCap=400 steady=0.75 waveBonus+110' } ] },
    { key: 'office', name: 'Auto Desk', icon: '🤖', color: '#7fd3ff', steps: [
      { name: 'Direct Deposit', cost: 190, blurb: 'Crates go straight to your credits, no collecting. Worth 20% more.', f: 'auto=1 income*1.2' },
      { name: 'Night Shift', cost: 350, blurb: 'Crates come 40% faster.', f: 'payoutsPerMin*1.4' },
      { name: 'Head Office', cost: 960, blurb: 'Crates are worth 80% more, and farms close by earn 20% more.', f: 'income*1.8', a: 'radius=170 incomePct=0.2' } ] },
  ],
  sniper_monkey: [
    { key: 'deadeye', name: 'Heavy Round', icon: '🎯', color: '#ff6b5a', steps: [
      { name: 'Long Barrel', cost: 200, blurb: 'Hits 50% harder.', c: 'damage*1.5' },
      { name: 'Soft Spot', cost: 365, blurb: 'Every fourth shot or so is critical.', c: 'critAdd+0.22 damage*1.15' },
      { name: 'Boss Hunter', cost: 1095, blurb: 'Twice the damage, +60% to bosses, goes through 2 more.', c: 'damage*2 bossDmg+0.6 pierce+2' } ] },
    { key: 'suppress', name: 'Pinning Fire', icon: '🔁', color: '#9fe8ff', steps: [
      { name: 'Oiled Bolt', cost: 200, blurb: 'Fires 35% faster.', c: 'fireRate*1.35' },
      { name: 'Leg Shot', cost: 365, blurb: 'Hits slow by 30%.', c: 'slow+0.3 fireRate*1.12' },
      { name: 'Pin Down', cost: 1095, blurb: 'Fires over twice as fast; every 4th shot stops its target cold.', c: 'stun=0.8 fireRate*2.3 damage*1.6' } ] },
    { key: 'bounty', name: 'Bounty Board', icon: '💰', color: '#ffd84a', steps: [
      { name: 'Wanted Poster', cost: 200, blurb: 'Its target takes 10% more damage from everyone.', c: 'mark=0.1 damage*1.15' },
      { name: 'Paid Work', cost: 365, blurb: 'Whatever it finishes off pays 50% more.', c: 'bounty+0.5 damage*1.2' },
      { name: 'Head Hunter', cost: 1085, blurb: 'Pays double, finishes off anything under 20% health, fires faster.', c: 'bounty+0.5 execute=0.2 fireRate*1.35 damage*2 mark+0.05' } ] },
  ],
  glue_slinger: [
    { key: 'corrode', name: 'Corrosive Vat', icon: '☣', color: '#a6ff4a', steps: [
      { name: 'Stronger Acid', cost: 130, blurb: 'The burn hurts 45% more.', q: 'dps*1.45', c: 'damage*1.2' },
      { name: 'Plate Eater', cost: 240, blurb: 'Strips armour twice as fast.', c: 'armorShred*2', q: 'dps*1.2' },
      { name: 'Runaway Reaction', cost: 720, blurb: 'The burn grows faster, lasts longer and eats through whole packs.', q: 'dps*1.7 grow+0.08 dur+1.5 aoe*1.6', c: 'damage*2.2 splash*1.3' } ] },
    { key: 'tar', name: 'Tar Pit', icon: '🫧', color: '#c8a26a', steps: [
      { name: 'Bigger Puddles', cost: 130, blurb: 'Puddles are 35% wider and last longer.', q: 'poolR*1.35 poolDur*1.35' },
      { name: 'Thick Tar', cost: 240, blurb: 'Slows by 55%, splashes 40% wider.', c: 'slow+0.15 splash*1.4' },
      { name: 'Bubbling Pit', cost: 720, blurb: 'Huge pits that stop every 4th splash of bugs and burn five times as much.', q: 'poolR*1.5 poolDps*5 poolDur*1.4', c: 'stun=0.7 slow+0.1' } ] },
    { key: 'mixer', name: 'Fast Mixer', icon: '🧪', color: '#6affd0', steps: [
      { name: 'Hand Pump', cost: 130, blurb: 'Shoots 35% faster.', c: 'fireRate*1.35' },
      { name: 'Pressure Tank', cost: 240, blurb: '25% more reach, hits aircraft.', c: 'range*1.25 air=1 damage*1.3' },
      { name: 'Weakening Mist', cost: 720, blurb: 'Whatever it soaks takes 20% more damage from everyone. Shoots faster.', c: 'mark=0.2 fireRate*1.7 splash*1.4', q: 'dps*1.4' } ] },
  ],
  banana_drop: [
    { key: 'orchard', name: 'Big Orchard', icon: '🍌', color: '#ffe14d', steps: [
      { name: 'Fuller Crates', cost: 175, blurb: 'Crates are worth 40% more.', f: 'income*1.4' },
      { name: 'Second Harvest', cost: 330, blurb: 'Crates come 25% faster and are worth 20% more.', f: 'payoutsPerMin*1.25 income*1.2' },
      { name: 'Orchard Central', cost: 955, blurb: 'Crates are worth 60% more, and one in five pays double.', f: 'income*1.6 lucky=0.2 waveBonus+30' } ] },
    { key: 'market', name: 'Market Day', icon: '🧺', color: '#ff9a5a', steps: [
      { name: 'Roadside Stand', cost: 175, blurb: '+80 credits after every wave.', f: 'waveBonus+80' },
      { name: 'Regulars', cost: 330, blurb: '+60 per wave, and it never pays less than 70%, however many you own.', f: 'steady=0.7 waveBonus+60' },
      { name: 'Fair Season', cost: 955, blurb: '+250 credits and 3 scrap after every wave. Crates worth 30% more.', f: 'waveBonus+250 scrapWave=3 income*1.3' } ] },
    { key: 'kitchen', name: 'Field Kitchen', icon: '🍲', color: '#7dff9a', steps: [
      { name: 'Fresh Fruit', cost: 175, blurb: 'Repairs your HQ by 2 after every wave. Crates worth 20% more.', f: 'hqHeal=2 income*1.2' },
      { name: 'Energy Shakes', cost: 330, blurb: 'Drops energy orbs that charge your powers. Crates worth 20% more.', f: 'income*1.2', o: 'energy=6 perMin=3' },
      { name: 'Banana Feast', cost: 955, blurb: 'Everyone close by attacks 10% faster. More orbs, HQ +6 per wave, crates +60%.', f: 'hqHeal=6 income*1.6', a: 'radius=170 ratePct=0.1', o: 'energy+3 perMin+2' } ] },
  ],
  boomerang_monkey: [
    { key: 'razor', name: 'Razor Arc', icon: '🪃', color: '#ffb35a', steps: [
      { name: 'Sharper Blade', cost: 155, blurb: 'Cuts 50% deeper.', c: 'damage*1.5' },
      { name: 'Forged Glaive', cost: 280, blurb: 'Glowing steel cuts Lead and goes through 3 more.', c: 'hot=1 pierce+3 damage*1.2' },
      { name: 'Reaper Arc', cost: 845, blurb: 'A giant glaive that goes through everything and tears armour.', c: 'damage*4 pierce+8 armorShred+0.12 bossDmg+0.3' } ] },
    { key: 'twin', name: 'Twin Glaives', icon: '✳', color: '#5ad1ff', steps: [
      { name: 'Quick Catch', cost: 155, blurb: 'Throws 30% faster.', c: 'fireRate*1.3' },
      { name: 'Second Glaive', cost: 280, blurb: 'Two glaives per throw.', c: 'shots+1' },
      { name: 'Storm of Glaives', cost: 845, blurb: 'Three glaives that keep coming faster while it fights.', c: 'shots+1 ramp=0.5 damage*2.3' } ] },
    { key: 'orbit', name: 'Close Orbit', icon: '🌀', color: '#b8ff7a', steps: [
      { name: 'Longer Arm', cost: 155, blurb: '15% more reach, cuts 20% deeper.', c: 'range*1.15 damage*1.2' },
      { name: 'Hamstring', cost: 280, blurb: 'Cuts slow by 25%.', c: 'slow+0.25 damage*1.15' },
      { name: 'Circling Blades', cost: 845, blurb: 'Blades circle the scout and cut everything that comes close.', c: 'damage*1.5', z: 'radius=125 dps=10' } ] },
  ],
};
