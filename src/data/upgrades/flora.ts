// Upgrade paths of the Flora. Notation: src/data/paths.ts.
import type { PathSet } from '../paths';

export const FLORA_PATHS: Record<string, PathSet> = {
  solar_pea_fusion: [
    { key: 'sunburst', name: 'Sunburst', icon: '☀', color: '#ffd84a', steps: [
      { name: 'Warmer Glow', cost: 100, blurb: 'Peas hit 30% harder; the sun aura grows.', c: 'damage*1.3', a: 'ratePct+0.02 radius*1.15' },
      { name: 'Blazing Peas', cost: 185, blurb: 'Peas set enemies on fire and pop Lead.', c: 'damage*1.25 hot=1 status+1.5', el: 'burn' },
      { name: 'Noon Sun', cost: 565, blurb: 'A wide aura: +10% speed and +6% damage. Peas hit twice as hard.', c: 'damage*2.2 pierce+1', a: 'ratePct+0.04 radius*1.4 dmgPct=0.06' } ] },
    { key: 'pods', name: 'More Pods', icon: '💨', color: '#7aff7a', steps: [
      { name: 'Twin Pods', cost: 100, blurb: 'Two peas per volley.', c: 'shots+1' },
      { name: 'Quick Sprouts', cost: 185, blurb: 'Fires 35% faster.', c: 'fireRate*1.35' },
      { name: 'Pea Storm', cost: 565, blurb: 'Four peas per volley, faster and faster while it fires.', c: 'shots+2 ramp=0.5' } ] },
    { key: 'roots', name: 'Deep Roots', icon: '🌱', color: '#a6e06a', steps: [
      { name: 'Tall Stem', cost: 100, blurb: '20% more reach, peas go through 1 more.', c: 'range*1.2 pierce+1' },
      { name: 'Sticky Pulp', cost: 185, blurb: 'Peas slow by 25%.', c: 'slow+0.25 damage*1.25' },
      { name: 'Bursting Seeds', cost: 560, blurb: 'Every pea bursts into 3 seedlings on its first hit.', c: 'frag=3 damage*2' } ] },
  ],
  gatling_cherry_bomber: [
    { key: 'firestorm', name: 'Firestorm', icon: '🔥', color: '#ff7a3a', steps: [
      { name: 'Spiced Berries', cost: 165, blurb: 'Berries hit 50% harder and everything burns.', c: 'specialDamage*1.5 status+2', el: 'burn' },
      { name: 'Fat Berries', cost: 300, blurb: 'Berries burst 30% wider and 40% harder.', c: 'splash*1.3 specialDamage*1.4' },
      { name: 'Carpet of Fire', cost: 900, blurb: 'Every 3rd shot is a berry, and each leaves the ground burning.', c: 'specialRate=0.3334 specialDamage*1.4 poolDps=4 poolDur=2.5 poolR=46' } ] },
    { key: 'overclock', name: 'Overspin', icon: '⚙', color: '#c8c8ff', steps: [
      { name: 'Loose Bearings', cost: 165, blurb: 'Spins 30% faster.', c: 'fireRate*1.3' },
      { name: 'Hard Pits', cost: 300, blurb: 'Peas hit 40% harder and go through 1 more.', c: 'damage*1.4 pierce+1' },
      { name: 'Full Throttle', cost: 900, blurb: 'The longer it fires the faster it spins, up to twice the speed.', c: 'ramp=1 damage*1.8 fireRate*1.1' } ] },
    { key: 'jam', name: 'Jam Session', icon: '🫐', color: '#b06bff', steps: [
      { name: 'Sticky Juice', cost: 165, blurb: 'Shots slow by 20%.', c: 'slow+0.2 damage*1.15' },
      { name: 'Long Vines', cost: 300, blurb: '25% more reach, berries hit 30% harder.', c: 'range*1.25 specialDamage*1.3 damage*1.15' },
      { name: 'Berry Burst', cost: 900, blurb: 'Every few seconds a ring of 12 exploding berries flies out.', c: 'nova=12 specialDamage*1.3 damage*1.3' } ] },
  ],
  flame_melon_mortar: [
    { key: 'napalm', name: 'Napalm', icon: '🔥', color: '#ff5a2a', steps: [
      { name: 'Slow Burn', cost: 205, blurb: 'The fire lasts 60% longer, melons hit 25% harder.', c: 'status*1.6 damage*1.25' },
      { name: 'Oil Rind', cost: 375, blurb: 'Blast 25% wider and 20% harder.', c: 'splash*1.25 damage*1.2' },
      { name: 'Lake of Fire', cost: 1120, blurb: 'The ground stays on fire for 5 seconds where a melon lands.', c: 'damage*1.35 poolDps=9 poolDur=5 poolR=66' } ] },
    { key: 'siege', name: 'Siege Melons', icon: '💥', color: '#ffd84a', steps: [
      { name: 'Dense Core', cost: 205, blurb: 'Melons hit 45% harder.', c: 'damage*1.45' },
      { name: 'High Arc', cost: 375, blurb: '15% more reach, +25% to bosses.', c: 'range*1.15 damage*1.2 bossDmg+0.25' },
      { name: 'Groundshaker', cost: 1120, blurb: 'Colossal melons. Every 4th one stuns the whole blast.', c: 'damage*2 stun=0.9 knockback*1.5 bossDmg+0.25' } ] },
    { key: 'battery', name: 'Melon Battery', icon: '🍉', color: '#7dff7a', steps: [
      { name: 'Spare Sling', cost: 205, blurb: 'Lobs 30% faster.', c: 'fireRate*1.3' },
      { name: 'Double Load', cost: 375, blurb: 'Two melons per lob.', c: 'shots+1' },
      { name: 'Seed Shrapnel', cost: 1120, blurb: 'Three melons, and each throws out 6 hot seeds.', c: 'shots+1 frag=6 fireRate*1.15' } ] },
  ],
  star_emperor: [
    { key: 'nova', name: 'Royal Nova', icon: '🌟', color: '#ffd84a', steps: [
      { name: 'Brighter Stars', cost: 235, blurb: 'Stars hit 40% harder.', c: 'damage*1.4' },
      { name: 'Comet Tail', cost: 430, blurb: 'Stars go through 4 more.', c: 'pierce+4 damage*1.15' },
      { name: 'Supernova', cost: 1295, blurb: 'Every few seconds 14 stars burst out in all directions.', c: 'nova=14 damage*2' } ] },
    { key: 'constellation', name: 'Constellation', icon: '✨', color: '#8fd0ff', steps: [
      { name: 'Turning Sky', cost: 235, blurb: 'Shoots 30% faster.', c: 'fireRate*1.3' },
      { name: 'Twin Stars', cost: 430, blurb: 'Two stars at once.', c: 'shots+1' },
      { name: 'Star Shower', cost: 1295, blurb: 'Four stars at once that turn after their targets.', c: 'shots+2 homing=1 damage*1.25 pierce+2' } ] },
    { key: 'eclipse', name: 'Eclipse', icon: '🌑', color: '#b48cff', steps: [
      { name: 'Far Sight', cost: 235, blurb: '20% more reach, +15% damage.', c: 'range*1.2 damage*1.15' },
      { name: 'Omen', cost: 430, blurb: 'Whatever it hits takes 12% more damage from everyone.', c: 'mark=0.12 damage*1.15' },
      { name: 'Total Eclipse', cost: 1290, blurb: 'Finishes off anything under 15% health, +60% to bosses.', c: 'execute=0.15 bossDmg+0.6 damage*2 fireRate*1.25' } ] },
  ],
  frost_wallnut_bastion: [
    { key: 'keep', name: 'Glacier Keep', icon: '🏰', color: '#bfe8ff', steps: [
      { name: 'Thicker Ice', cost: 140, blurb: 'Aura +20 HP, more repair, tougher shell.', v: 'bonusMaxHp+20 regen+2', hp: 1.3 },
      { name: 'Inner Hall', cost: 255, blurb: 'Room for 1 more squad member, better protected.', v: 'garrisonSlots+1 garrisonProtect+0.08 bonusRangePct+0.03' },
      { name: 'Glacier Keep', cost: 765, blurb: 'A fortress: 2 more places, a much wider and stronger aura.', v: 'garrisonSlots+2 bonusMaxHp*1.7 auraRadius*1.3 regen*2 garrisonProtect+0.1', hp: 1.6 } ] },
    { key: 'permafrost', name: 'Permafrost', icon: '❄', color: '#7ad8ff', steps: [
      { name: 'Ice Shards', cost: 140, blurb: 'Shoots 60% faster.', c: 'fireRate*1.6' },
      { name: 'Deep Cold', cost: 255, blurb: 'Shards hit twice as hard and slow by 40%.', c: 'damage*2 pierce+1 slow+0.1 status+1' },
      { name: 'Winter Heart', cost: 760, blurb: 'Bugs around it freeze to the bone: slowed by 40% and hurt. Shards stun.', c: 'stun=0.7 damage*1.8', z: 'radius=150 slow=0.4 dps=5' } ] },
    { key: 'aurora', name: 'Northern Lights', icon: '🌌', color: '#8affc8', steps: [
      { name: 'Clear Air', cost: 140, blurb: 'Aura +6% range, a little wider.', v: 'bonusRangePct+0.06 auraRadius*1.12' },
      { name: 'Crisp Wind', cost: 255, blurb: 'Everyone in the aura attacks 7% faster.', v: 'ratePct=0.07' },
      { name: 'Aurora Crown', cost: 765, blurb: 'Everyone in the aura hits 12% harder, 12% faster and farther.', v: 'dmgPct=0.12 ratePct+0.05 bonusRangePct+0.06 auraRadius*1.1' } ] },
  ],
  sunflower: [
    { key: 'warm', name: 'Warm Light', icon: '☀', color: '#ffd84a', steps: [
      { name: 'Open Petals', cost: 130, blurb: 'Aura +3% attack speed.', a: 'ratePct+0.03' },
      { name: 'Taller Stem', cost: 235, blurb: 'Aura 15% wider, +4% attack speed.', a: 'ratePct+0.04 radius*1.15' },
      { name: 'Solar Bloom', cost: 700, blurb: 'Aura +26% attack speed and +8% damage.', a: 'ratePct+0.07 dmgPct=0.08 radius*1.12' } ] },
    { key: 'harvest', name: 'Golden Harvest', icon: '🌾', color: '#ffb84a', steps: [
      { name: 'Rich Soil', cost: 125, blurb: 'Farms in the aura earn 5% more.', a: 'incomePct+0.05' },
      { name: 'Sun Drops', cost: 235, blurb: 'More energy orbs, and bigger ones.', o: 'energy+2 perMin+1' },
      { name: 'Bumper Crop', cost: 700, blurb: 'Farms in the aura earn 27% more; orbs worth twice as much.', a: 'incomePct+0.12 radius*1.15', o: 'energy+6 perMin+1.5' } ] },
    { key: 'beam', name: 'Solar Beam', icon: '🌞', color: '#ff8a3a', steps: [
      { name: 'Focused Light', cost: 130, blurb: 'It starts to fight: a sunbeam that pops Lead and hits aircraft.', c: 'damage=2.5 fireRate=1.2 range=170 pierce=2 air=1' },
      { name: 'Burning Glass', cost: 240, blurb: 'The beam hits 80% harder and sets enemies on fire.', c: 'damage*1.8 status+2', el: 'burn' },
      { name: 'Midday Blaze', cost: 720, blurb: 'A searing beam through whole lines, faster while it burns.', c: 'damage*2.2 pierce+4 fireRate*1.4 ramp=0.5 range*1.15' } ] },
  ],
  repeater_gatling: [
    { key: 'torrent', name: 'Torrent', icon: '🌊', color: '#5ad1ff', steps: [
      { name: 'Plump Seeds', cost: 210, blurb: 'Seeds hit 35% harder.', c: 'damage*1.35' },
      { name: 'Twin Streams', cost: 380, blurb: 'Two streams side by side.', c: 'shots+1' },
      { name: 'Seed Flood', cost: 1145, blurb: 'Three streams that speed up by 60% while they pour.', c: 'shots+1 ramp=0.6 damage*1.1' } ] },
    { key: 'thorn', name: 'Thorn Seeds', icon: '🌵', color: '#c8e06a', steps: [
      { name: 'Long Thorns', cost: 210, blurb: 'Seeds go through 2 more.', c: 'pierce+2 damage*1.1' },
      { name: 'Iron Bark', cost: 380, blurb: 'Seeds pop Lead and chip armour.', c: 'hot=1 damage*1.3 armorShred+0.03' },
      { name: 'Bramble Hail', cost: 1145, blurb: 'Every seed splits in 2 on its first hit and goes through 4 more.', c: 'frag=2 pierce+4 damage*1.5' } ] },
    { key: 'swivel', name: 'Swivel Stem', icon: '🔄', color: '#ffb35a', steps: [
      { name: 'Stretched Stem', cost: 210, blurb: '20% more reach, +10% damage.', c: 'range*1.2 damage*1.1' },
      { name: 'Gummy Seeds', cost: 380, blurb: 'Seeds slow by 20%.', c: 'slow+0.2 damage*1.15' },
      { name: 'Free Turner', cost: 1140, blurb: 'No longer stuck to one line: it turns to follow its targets.', c: 'swivel=1 fireRate*1.05 damage*1.05' } ] },
  ],
  chomper: [
    { key: 'belly', name: 'Bottomless Belly', icon: '👄', color: '#c6ff6a', steps: [
      { name: 'Wide Jaws', cost: 190, blurb: 'Swallows enemies of up to 36 HP whole.', c: 'devour*1.8' },
      { name: 'Quick Gulp', cost: 345, blurb: 'Swallows up to 60 HP, chews 20% faster.', c: 'devour*1.7 fireRate*1.2' },
      { name: 'Bottomless Belly', cost: 1035, blurb: 'Swallows up to 160 HP, and every meal pays 50% more.', c: 'devour*2.62 bounty+0.5 damage*1.6 fireRate*1.2' } ] },
    { key: 'jaw', name: 'Iron Jaw', icon: '🦷', color: '#ffb35a', steps: [
      { name: 'Sharp Teeth', cost: 190, blurb: 'Bites twice as hard.', c: 'damage*2' },
      { name: 'Shell Cracker', cost: 345, blurb: 'Bites 40% faster and cracks armour.', c: 'fireRate*1.4 armorShred+0.12' },
      { name: 'Titan Jaw', cost: 1035, blurb: 'Monstrous bites: +60% to bosses, every 4th one stuns.', c: 'damage*3.6 bossDmg+0.6 stun=1' } ] },
    { key: 'vines', name: 'Creeping Vines', icon: '🌿', color: '#7dff9a', steps: [
      { name: 'Longer Neck', cost: 190, blurb: 'Reaches 25% farther, bites 15% harder.', c: 'range*1.25 damage*1.15' },
      { name: 'Second Head', cost: 345, blurb: 'Bites two enemies at once.', c: 'shots+1' },
      { name: 'Snapping Thicket', cost: 1035, blurb: 'Four heads, and roots that slow bugs around it by 35%.', c: 'shots+2 range*1.15 damage*1.35', z: 'radius=125 slow=0.35 dps=2' } ] },
  ],
  hypno_shroom: [
    { key: 'trance', name: 'Deep Trance', icon: '🌀', color: '#ff7ae6', steps: [
      { name: 'Sweet Spores', cost: 220, blurb: 'Turns enemies of up to 75 HP at any health.', h: 'maxHp*2.5' },
      { name: 'Weak Minds', cost: 400, blurb: 'Bigger ones turn below 48% health.', h: 'maxHp*1.8 weakPct+0.13 power*1.2' },
      { name: 'Grand Hypnotist', cost: 1200, blurb: 'Up to 405 HP at any health, others below 65%, bosses below 32%.', h: 'maxHp*3 weakPct+0.17 bossPct+0.12 power*1.6' } ] },
    { key: 'choir', name: 'Big Choir', icon: '🎶', color: '#c79bff', steps: [
      { name: 'Backing Singer', cost: 220, blurb: 'Holds 1 more convert.', h: 'maxConverted+1 power*1.1' },
      { name: 'Faster Beat', cost: 400, blurb: 'A spore every 4 seconds, 1 more convert.', h: 'perMin*1.25 maxConverted+1' },
      { name: 'Full Choir', cost: 1200, blurb: 'A spore every 2.5 seconds, holds 8 converts that fight harder.', h: 'perMin*1.6 maxConverted+3 power*1.4 maxHp*2.5' } ] },
    { key: 'volatile', name: 'Volatile Spores', icon: '💣', color: '#ffb35a', steps: [
      { name: 'Drifting Cloud', cost: 220, blurb: '20% more reach, converts fight 25% harder.', h: 'range*1.2 power*1.25' },
      { name: 'Last Dance', cost: 400, blurb: 'Converts burst when they fall: 30 damage around them.', h: 'boom=30 maxHp*1.5' },
      { name: 'Spore Storm', cost: 1200, blurb: 'Much bigger bursts, and a cloud that slows and hurts whoever comes near.', h: 'boom*4 power*1.4 maxHp*2', z: 'radius=150 slow=0.3 dps=7' } ] },
  ],
  wallnut_barrier: [
    { key: 'oak', name: 'Old Oak', icon: '🌳', color: '#d6a35a', steps: [
      { name: 'Second Ring', cost: 50, blurb: '50% more health.', b: 'hp*1.5' },
      { name: 'Wide Trunk', cost: 80, blurb: 'Holds 4 more bugs, 25% more health.', b: 'blockCap+4 hp*1.25' },
      { name: 'Ancient Oak', cost: 190, blurb: 'Twice the health, and it heals 25 a second.', b: 'hp*2 regen=25 blockCap+4' } ] },
    { key: 'thorn', name: 'Thorn Bark', icon: '🌵', color: '#a6e06a', steps: [
      { name: 'Prickles', cost: 50, blurb: 'Hurts every bug that leans on it.', b: 'thorns=5' },
      { name: 'Long Spines', cost: 85, blurb: 'Hurts twice as much.', b: 'thorns*2 hp*1.15' },
      { name: 'Spiteful Oak', cost: 190, blurb: 'Hurts far more, and breaks with a blast of splinters.', b: 'thorns*2.5 spite=120 blastRadius=120' } ] },
    { key: 'sap', name: 'Sticky Sap', icon: '🍯', color: '#ffb84a', steps: [
      { name: 'Oozing Bark', cost: 50, blurb: 'Bugs close by are slowed by 25%.', b: 'sap=0.25' },
      { name: 'Amber Crust', cost: 80, blurb: 'Slows by 40%, 30% more health.', b: 'sap+0.15 hp*1.3' },
      { name: 'Second Spring', cost: 190, blurb: 'Once it breaks, it sprouts again with half its health.', b: 'sprout=1 sap+0.1 hp*1.2' } ] },
  ],
  cherry_pod: [
    { key: 'big', name: 'Big Berry', icon: '💥', color: '#ff6b5a', steps: [
      { name: 'Ripe Berry', cost: 60, blurb: 'Blast 50% stronger.', b: 'blast*1.5' },
      { name: 'Wide Burst', cost: 95, blurb: 'Blast 30% wider and 20% stronger.', b: 'blastRadius*1.3 blast*1.2' },
      { name: 'Crater Berry', cost: 220, blurb: 'Two and a half times the blast, +100% to bosses.', b: 'blast*2.5 bossDmg=1 blastRadius*1.15' } ] },
    { key: 'again', name: 'Second Helping', icon: '♻', color: '#7dff9a', steps: [
      { name: 'Bitter Juice', cost: 60, blurb: 'Leaves the road burning for 4 seconds.', b: 'embers=8' },
      { name: 'Spare Berry', cost: 110, blurb: 'Goes off twice.', b: 'charges+1' },
      { name: 'Berry Bush', cost: 230, blurb: 'Goes off four times, a few seconds apart.', b: 'charges+2 blast*1.25' } ] },
    { key: 'stun', name: 'Stun Juice', icon: '💫', color: '#9fe8ff', steps: [
      { name: 'Fizzy Berry', cost: 55, blurb: 'The blast stuns for 1 second.', b: 'stun=1' },
      { name: 'Slippery Mess', cost: 90, blurb: 'Stuns for 1.8 seconds, 20% wider.', b: 'stun+0.8 blastRadius*1.2' },
      { name: 'Brain Freeze', cost: 220, blurb: 'Stops everything in a huge circle for 3.5 seconds.', b: 'stun+1.7 blastRadius*1.35 blast*1.5' } ] },
  ],
};
