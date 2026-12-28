// The Bulwark Battle Tank still has its single line of upgrades: tier 2, then one of two last tiers (as in t105).
// Its three paths come together with its new graphics; until then `LINES` (src/data/paths.ts) keeps it as it was.
import type { CombatStats, TowerTier } from '../../core/types';
import type { Line } from '../paths';

const G1 = '#7fd3ff'; // tier-2 glow
const second: TowerTier = { name: 'Main Battle Tank', cost: 950, blurb: 'Olive MBT: 120 mm gun, more armour.', visual: { level: 1, scale: 1.06, glow: G1 }, maxHp: 800,
  combat: { knockback: 16, damage: 11, fireRate: 0.6, range: 250, pierce: 4, splash: 55, projectileSpeed: 680 } };
const gunner: CombatStats = { knockback: 22, damage: 20, fireRate: 0.75, range: 275, pierce: 5, splash: 65, armorShred: 1, projectileSpeed: 740,
  secondary: { damage: 1.5, fireRate: 6, range: 200, pierce: 1 }, status: 3 };
const last = (name: string, glow: string, blurb: string, mul: { damage?: number; splash?: number; fireRate?: number; range?: number }): TowerTier => {
  const combat = { ...gunner }; for (const [k, m] of Object.entries(mul) as [keyof typeof mul, number][]) combat[k] = Math.round((combat[k] ?? 0) * m * 100) / 100;
  return { name, cost: 2200, blurb, visual: { level: 2, scale: 1.12, glow }, maxHp: 1050, combat };
};
export const TANK_LINE: Line = {
  second,
  last: [
    { icon: '💥', color: '#ffb35a', tier: last('Siege Breaker', '#ffb35a', '×1.14 damage, ×1.14 splash.', { damage: 1.14, splash: 1.14 }) },
    { icon: '🎯', color: '#7affc8', tier: last('Hunter Killer', '#7affc8', '+21% fire rate, +4% range.', { fireRate: 1.21, range: 1.04 }) },
  ],
};
