// =============================================================================
// t104 SAME-TYPE TOWER FUSION
// Two towers of the same type standing side by side, both with the SAME upgrade path finished (step 3), fuse into
// one "Fused" super-tower: one spot is freed, the survivor keeps its own upgrades with every stat multiplied (never
// lower), a gold aura, a ★ badge and a bigger model, and can still buy the steps it has left on its second path.
// Fee = 40% of what the survivor cost. Sell value stays 70% of everything invested (both towers + fee).
// =============================================================================
import type { TowerData, TowerTier } from '../core/types';
import { PATHS, buildTier, isLine, upKey, upSpent, type Up } from './paths';

export const FUSION = {
  /** Fee as a fraction of the surviving tower's price (with its upgrades). */
  feeK: 0.4,
  /** Extra reach (px) beyond the two base radii for "adjacent". */
  reach: 40,
  glow: '#ffd84a',
};
/** Stat multipliers (×) / additions (+) / caps for the fused tier. Unknown numeric keys get ×1.15. */
const MUL: Record<string, number> = {
  damage: 1.4, fireRate: 1.1, range: 1.08, splash: 1.2, projectileSpeed: 1.1, specialDamage: 1.4, specialRate: 1, shots: 1,
  shieldBreak: 1.25, devour: 1.5, lockRamp: 1.2, lockRampMax: 1.2, status: 1.25, armorShred: 1.25, slow: 1.15,
  /* upgrade paths */ critAdd: 1.15, execute: 1.1, bossDmg: 1.15, mark: 1.15, stun: 1.1, ramp: 1.1, blast: 1.15, poolDps: 1.4, poolR: 1.1, dps: 1.4, hot: 1, air: 1, ground: 1, homing: 1, swivel: 1, chase: 1, abilAuto: 1, abilCut: 1, frag: 1, nova: 1, arc: 1,
  rockets: 1, drive: 1, bounty: 1.15, swarm: 1.25, dmgPct: 1.2, auto: 1, interest: 1.3, interestCap: 2, hqHeal: 2, scrapWave: 2, steady: 1, disc: 1.1, discR: 1.1, lucky: 1.1, grow: 1.02, boom: 1.4,
  auraRadius: 1.15, bonusMaxHp: 1.5, bonusRangePct: 1.25, regen: 1.5, garrisonProtect: 1.1, garrisonRangePct: 1.2,
  income: 2.1, payoutsPerMin: 1, waveBonus: 2.1,
  radius: 1.15, ratePct: 1.3, incomePct: 1.3, energy: 2, perMin: 1.3, maxConverted: 1, maxHp: 1.6, power: 1.3,
};
const ADD: Record<string, number> = { pierce: 1, chain: 1, garrisonSlots: 1, maxConverted: 1 };
const WHOLE = new Set(['swarm', 'interestCap', 'hqHeal', 'scrapWave', 'garrisonSlots', 'maxConverted', 'chain', 'pierce']);
const CAP: Record<string, number> = { slow: 0.75, armorShred: 1, garrisonProtect: 0.85, execute: 0.3, critAdd: 0.6, mark: 0.4, lucky: 0.6, disc: 0.25, weakPct: 0.85, bossPct: 0.45 };
const round = (n: number) => Math.round(n * 100) / 100;

/** The multipliers are softened a little: a finished path is already strong, and the result should be about twice one tower, not more. */
export const FUSE_SOFT = 0.75;
/** For a tower that still has its old line of upgrades (paths.ts LINES). */
const LINE_SOFT = 0.5;
function boost(o: Record<string, unknown>, soft = FUSE_SOFT): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === 'number') {
      let n = v * (1 + ((MUL[k] ?? 1.15) - 1) * soft) + (ADD[k] ?? 0);
      if (CAP[k] != null) n = Math.max(v, Math.min(CAP[k], n));
      out[k] = Math.max(v, WHOLE.has(k) && soft !== LINE_SOFT ? Math.round(n) : round(n));
    } else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = boost(v as Record<string, unknown>, soft); // e.g. tank roof MG
    else out[k] = v;
  }
  return out;
}

const cache = new Map<string, TowerTier>();
/** The fused version of a build. */
export function fusedTier(d: TowerData, up: Up): TowerTier {
  const key = d.id + upKey(up); let t = cache.get(key); if (t) return t;
  const line = isLine(d.id), sf = line ? LINE_SOFT : FUSE_SOFT, last = buildTier(d, up), b = <K extends 'combat' | 'cover' | 'farm' | 'aura' | 'orbs' | 'hypno' | 'zone'>(k: K): TowerTier[K] => last[k] && (boost(last[k] as unknown as Record<string, unknown>, sf) as unknown as TowerTier[K]);
  t = {
    ...last,
    name: `${last.name} ★ Fused`,
    blurb: line ? 'Two same-branch towers forged into one: ×1.2 damage, +5% fire rate, +4% range, +1 pierce, ×1.4 armour (on top of the branch).' : 'Two towers with the same finished path, forged into one: ×1.3 damage, faster, farther, +1 pierce, ×1.6 armour.',
    maxHp: Math.round(last.maxHp * (1 + 0.8 * sf)),
    visual: { ...last.visual, level: last.visual.level + 1, scale: round((last.visual.scale ?? 1) * 1.15), glow: FUSION.glow },
    combat: b('combat'), cover: b('cover'), farm: b('farm'), aura: b('aura'), orbs: b('orbs'), hypno: b('hypno'), zone: b('zone'),
  };
  cache.set(key, t); return t;
}
/** Towers that can fuse (path objects / single-use pods cannot). */
export const canFuseType = (d: TowerData) => d.kind !== 'path' && !d.singleUse && !d.hidden && !!PATHS[d.id];
export const fusionFee = (d: TowerData, up: Up) => Math.round(((d.tiers[0].cost + upSpent(d.id, up)) * FUSION.feeK) / 5) * 5;
