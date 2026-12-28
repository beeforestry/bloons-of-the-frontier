import MIL_SPRITES from './military.sprites.json';
// =============================================================================
// UPGRADE RULE VALIDATOR
// User's game rule: "all upgrades of all towers and units must have better stats
// that match their improved looks. Higher-tier visuals = stronger stats."
//
// For every consecutive pair of tiers we require:
//   1. No numeric stat goes down (all stats are defined "higher is better").
//   2. Overall power strictly increases (DPS / aura strength / income).
//   3. visual.level strictly increases and visual.scale never shrinks,
//      so the stronger tier always looks stronger too.
//   4. A module (combat/cover/farm, special) present in a tier is kept by later tiers.
// Towers have no tiers any more but three upgrade paths (src/data/paths.ts): the same rules hold for every step from every
// build the 3-2-0 rule allows, so nobody can ever pay for something that makes a tower worse.
// Runs at dev boot (console warnings) and in `npm run validate` (CI gate).
// =============================================================================
import type { TowerData, TowerTier, UnitData, UnitTier } from '../core/types';
import { TOWERS } from './towers';
import { canFuseType, fusedTier } from './fusion';
import { PATHS, allBuilds, buildTier, canStep, mainPath, parseOps, upCount, upKey, type Up } from './paths';
import './upgrades';
import { RECIPES, recipeParents, recipeFee } from './recipes';
import { HIDDEN_TOWERS } from './towers';
import { UNITS } from './units';
import { ENEMIES } from './enemies';
import { WAVES } from './waves';
import ART_MANIFEST from '../render/art.manifest.json';
import { BUILDINGS } from './buildings';
import { MAPS } from './maps';
import type { BuildingData, BuildingTier } from '../core/types';

export interface Issue { owner: string; tier: number; msg: string }

function compareNumbers(owner: string, tier: number, label: string, prev: Record<string, any> | undefined, next: Record<string, any> | undefined, out: Issue[]) {
  if (!prev) return;
  if (!next) { out.push({ owner, tier, msg: `${label} module was removed (upgrades may not lose abilities)` }); return; }
  for (const k of Object.keys(prev)) {
    const a = prev[k], b = next[k];
    if (a && typeof a === 'object' && !Array.isArray(a)) { compareNumbers(owner, tier, `${label}.${k}`, a, b, out); continue; }
    if (typeof a !== 'number') continue;
    if (typeof b !== 'number') out.push({ owner, tier, msg: `${label}.${k} missing in upgraded tier` });
    else if (b < a - 1e-9) out.push({ owner, tier, msg: `${label}.${k} goes DOWN ${a} -> ${b}` });
  }
}

export function towerPower(t: TowerTier): number {
  let p = t.maxHp * 0.01;
  if (t.combat) {
    const c = t.combat;
    const extra = 1 + (c.critAdd ?? 0) + (c.execute ?? 0) + (c.bossDmg ?? 0) * 0.3 + (c.mark ?? 0) * 2 + (c.stun ?? 0) * 0.3 + (c.arc ?? 0) * 0.2 + (c.frag ?? 0) * 0.15 + (c.ramp ?? 0) * 0.7 + (c.blast ?? 0) / 60
      + (c.homing ?? 0) * 0.1 + (c.hot ?? 0) * 0.1 + (c.air ?? 0) * 0.1 + (c.ground ?? 0) * 0.5 + (c.swivel ?? 0) * 0.5 + (c.bounty ?? 0) * 0.2 + (c.rockets ?? 0) + (c.drive ?? 0) * 0.2 + (c.chase ?? 0) * 0.4 + (c.abilCut ?? 0) * 0.3 + (c.abilAuto ?? 0) * 0.3 + (c.global ?? 0) * 0.6 + (c.swarm ?? 0) * 0.01 + (c.status ?? 0) * 0.02;
    p += c.damage * c.fireRate * (c.shots ?? 1) * (1 + 0.25 * (c.pierce - 1)) * (1 + (c.splash ?? 0) / 60) * (c.range / 150) * extra;
    p += (c.nova ?? 0) * c.damage / 4 + (c.poolDps ?? 0) * (c.poolR ?? 0) / 40 + (c.secondary ? c.secondary.damage * c.secondary.fireRate : 0) + (c.lockRamp ?? 0) + (c.lockRampMax ?? 0) + (c.projectileSpeed ?? 0) / 1000;
    p += (c.nuke ?? 0) / 10;
    if (c.acid) p += c.acid.dps * c.acid.dur * c.acid.grow * (1 + c.acid.aoe / 100) / 4 + c.acid.poolDps * c.acid.poolDur * c.acid.poolR / 400;
    p += (c.specialRate ?? 0) * (c.specialDamage ?? 0) * c.fireRate + (c.slow ?? 0);
  }
  if (t.cover) p += (t.cover.auraRadius / 100) * (t.cover.bonusMaxHp / 10 + t.cover.bonusRangePct * 20) + t.cover.garrisonSlots + t.cover.regen;
  if (t.cover) p += (t.cover.auraRadius / 100) * ((t.cover.dmgPct ?? 0) + (t.cover.ratePct ?? 0)) * 20;
  if (t.farm) { const f = t.farm; p += (f.income * f.payoutsPerMin * (1 + (f.lucky ?? 0))) / 10 + f.waveBonus / 20 + (f.auto ?? 0) + (f.interestCap ?? 0) * (f.interest ?? 0) + (f.steady ?? 0) * 3 + (f.scrapWave ?? 0) + (f.hqHeal ?? 0) + (f.disc ?? 0) * (f.discR ?? 0) / 10; }
  if (t.aura) p += (t.aura.radius / 100) * (t.aura.ratePct * 20 + t.aura.incomePct * 20 + (t.aura.dmgPct ?? 0) * 20);
  if (t.zone) p += (t.zone.radius / 100) * ((t.zone.dps ?? 0) + (t.zone.slow ?? 0) * 10);
  if (t.orbs) p += (t.orbs.energy * t.orbs.perMin) / 10;
  if (t.hypno) p += t.hypno.perMin * t.hypno.maxConverted * Math.sqrt(t.hypno.maxHp) * t.hypno.power / 10 + t.hypno.range / 100 + t.hypno.weakPct * 10 + t.hypno.bossPct * 10 + (t.hypno.boom ?? 0) / 10;
  if (t.combat) p += (t.combat.chain ?? 0) * t.combat.damage * t.combat.fireRate * 0.8 + (t.combat.devour ?? 0) * t.combat.fireRate / 10;
  if (t.barrier) { const b = t.barrier; p += b.hp / 50 + b.blockCap + (b.blast ?? 0) * (b.blastRadius ?? 0) * (1 + (b.charges ?? 0)) / 1000 + (b.regen ?? 0) / 5 + (b.thorns ?? 0) + (b.spite ?? 0) / 20 + (b.sprout ?? 0) * 5 + (b.sap ?? 0) * 10 + (b.embers ?? 0) + (b.stun ?? 0) * 3 + (b.bossDmg ?? 0) * 3; }
  if (t.combat) p += (t.combat.armorShred ?? 0) * 5 + (t.combat.shieldBreak ?? 0);
  if (t.cover) p += (t.cover.garrisonProtect ?? 0) * 5 + (t.cover.garrisonRangePct ?? 0) * 5;
  return p;
}
export function unitPower(t: UnitTier): number {
  const s = t.stats;
  return s.maxHp * (1 + s.armor * 0.1) * 0.05 + s.damage * s.attackRate * (s.range > 60 ? 1.5 : 1) + (t.weapon.hitsAir ? 2 : 0) + (t.weapon.splash ?? 0) / 20 +
    (t.special ? t.special.damage / t.special.every : 0) + (s.repair ?? 0) + (s.pickupRadius ?? 0) / 50 + s.speed / 100;
}

function checkVisual(owner: string, i: number, a: { level: number; scale?: number }, b: { level: number; scale?: number }, out: Issue[]) {
  if (!(b.level > a.level)) out.push({ owner, tier: i, msg: `visual.level must increase (${a.level} -> ${b.level}) so the upgrade looks better` });
  if ((b.scale ?? 1) < (a.scale ?? 1)) out.push({ owner, tier: i, msg: `visual.scale shrinks (${a.scale} -> ${b.scale})` });
}

const MODULES = ['combat', 'cover', 'farm', 'aura', 'orbs', 'hypno', 'zone', 'barrier'] as const;
/** One upgrade: `b` must be `a` or better in every number, stronger overall and better-looking. */
function checkStep(owner: string, i: number, a: TowerTier, b: TowerTier, out: Issue[]) {
  if (b.maxHp < a.maxHp) out.push({ owner, tier: i, msg: `maxHp goes DOWN ${a.maxHp} -> ${b.maxHp}` });
  for (const m of MODULES) compareNumbers(owner, i, m, a[m] as Record<string, any> | undefined, b[m] as Record<string, any> | undefined, out);
  if (!(towerPower(b) > towerPower(a))) out.push({ owner, tier: i, msg: 'overall power did not increase' });
  checkVisual(owner, i, a.visual, b.visual, out);
}
/** What each part of a step may change (a typo here would be an upgrade that does nothing). */
const KEYS: Record<string, string> = {
  c: 'damage fireRate range pierce shots splash projectileSpeed specialRate specialDamage slow armorShred shieldBreak chain devour lockRamp lockRampMax status knockback critAdd execute bossDmg hot air ground mark stun arc frag nova ramp poolDps poolDur poolR blast homing bounty swarm rockets drive chase swivel abilCut abilAuto global nuke mgDamage mgRate mgRange mgPierce',
  q: 'dps dur grow aoe poolDps poolDur poolR', v: 'auraRadius bonusMaxHp bonusRangePct garrisonSlots regen garrisonProtect garrisonRangePct dmgPct ratePct',
  f: 'income payoutsPerMin waveBonus auto lucky interest interestCap steady scrapWave hqHeal disc discR', a: 'radius ratePct incomePct dmgPct', o: 'energy perMin',
  h: 'perMin maxConverted maxHp weakPct bossPct range power boom', z: 'radius dps slow', b: 'hp blockCap blast blastRadius regen thorns spite sprout sap charges embers stun bossDmg',
};
export function validateTower(t: TowerData): Issue[] {
  const out: Issue[] = [], base = t.tiers[0], bad = (tier: number, msg: string) => out.push({ owner: t.id, tier, msg });
  if (!t.faction) bad(0, 'missing faction');
  if (t.tiers.length !== 1) bad(0, 'a tower has one base tier; upgrades are paths');
  if (!(base.cost > 0)) bad(0, 'cost must be > 0');
  if (t.kind === 'combat' && !base.combat) bad(0, 'combat tower without combat stats');
  if (t.kind === 'cover' && !base.cover) bad(0, 'cover tower without cover stats');
  if (t.kind === 'farm' && !base.farm) bad(0, 'farm tower without farm stats');
  if (t.kind === 'support' && !base.aura) bad(0, 'support tower without an aura');
  if (t.kind === 'hypno' && !base.hypno) bad(0, 'hypno tower without hypno stats');
  if (t.kind === 'path' && !base.barrier) bad(0, 'path object without barrier stats');
  const ps = PATHS[t.id];
  if (!ps || ps.length !== 3 || ps.some((p) => p.steps.length !== 3)) { bad(0, 'needs three upgrade paths of three steps'); return out; }
  const names = ps.flatMap((p) => p.steps.map((s) => s.name)); if (new Set(names).size !== 9) bad(0, 'two upgrades share a name');
  if (new Set(ps.map((p) => p.color)).size !== 3 || new Set(ps.map((p) => p.icon)).size !== 3) bad(0, 'two paths look the same');
  ps.forEach((p) => p.steps.forEach((s, i) => {
    if (!(s.cost > 0) || (i && s.cost <= p.steps[i - 1].cost)) bad(i, `${s.name}: cost must grow along the path`);
    if (!s.blurb || s.blurb.length > 96) bad(i, `${s.name}: blurb missing or too long for a phone (${s.blurb?.length})`);
    for (const [part, keys] of Object.entries(KEYS)) { const ops = (s as unknown as Record<string, string | undefined>)[part]; if (ops) for (const o of parseOps(ops)) if (!keys.split(' ').includes(o.k)) bad(i, `${s.name}: unknown stat ${part}.${o.k}`); }
  }));
  // every step from every build it can be bought in
  const seen = new Set<string>(), add = (label: string, sub: Issue[]) => { for (const x of sub) { const m = `${label}: ${x.msg}`; if (!seen.has(m)) { seen.add(m); out.push({ ...x, msg: m }); } } };
  for (const u of allBuilds()) {
    const a = buildTier(t, u);
    for (const p of [0, 1, 2]) if (canStep(u, p)) { const n = [...u] as Up; n[p]++; const sub: Issue[] = []; checkStep(t.id, upCount(n), a, buildTier(t, n), sub); add(`${upKey(u)} -> ${ps[p].steps[u[p]].name}`, sub); }
    // t104: fused must be strictly better than the build it came from, and bigger
    if (mainPath(u) != null && canFuseType(t)) { const f = fusedTier(t, u), sub: Issue[] = []; checkStep(t.id, 9, a, f, sub); if (!((f.visual.scale ?? 1) > (a.visual.scale ?? 1))) sub.push({ owner: t.id, tier: 9, msg: 'fused model is not bigger' }); add(`fused ${upKey(u)}`, sub); }
  }
  return out;
}

export function validateUnit(u: UnitData): Issue[] {
  const out: Issue[] = [];
  if (!u.faction) out.push({ owner: u.id, tier: 0, msg: 'missing faction' });
  u.tiers.forEach((tier, i) => {
    if (!(tier.cost > 0)) out.push({ owner: u.id, tier: i, msg: 'cost must be > 0' });
    if (i === 0) return;
    const a = u.tiers[i - 1];
    compareNumbers(u.id, i, 'stats', a.stats, tier.stats, out);
    compareNumbers(u.id, i, 'special', a.special, tier.special, out);
    if (a.weapon.hitsAir && !tier.weapon.hitsAir) out.push({ owner: u.id, tier: i, msg: 'weapon loses anti-air' });
    if (!(unitPower(tier) > unitPower(a))) out.push({ owner: u.id, tier: i, msg: 'overall power did not increase' });
    checkVisual(u.id, i, a.visual, tier.visual, out);
  });
  return out;
}

export function buildingPower(t: BuildingTier): number {
  const s = t.stats, g = s.gun;
  return s.maxHp * 0.01 + (s.income ?? 0) * (s.payoutsPerMin ?? 0) / 10 + (s.waveBonus ?? 0) / 20 + (s.tech ?? 0) * 3 + (s.pop ?? 0) +
    (s.energyRegen ?? 0) * 4 + (s.trainSpeed ?? 0) * 3 + (s.queue ?? 0) + (g ? g.damage * g.fireRate * g.pierce * (g.range / 150) : 0);
}
/** Buildings follow the same rule: every tier strictly stronger and visibly more advanced. */
export function validateBuilding(b: BuildingData): Issue[] {
  const out: Issue[] = [];
  b.tiers.forEach((tier, i) => {
    if (!(tier.cost > 0) || !(tier.buildTime > 0)) out.push({ owner: b.id, tier: i, msg: 'cost and buildTime must be > 0' });
    if (!ART.has(`${b.sprite}_${i}`)) out.push({ owner: b.id, tier: i, msg: `no tier art ${b.sprite}_${i}` });
    if (i === 0) return;
    const a = b.tiers[i - 1];
    const { gun: ga, ...sa } = a.stats, { gun: gb, ...sb } = tier.stats;
    compareNumbers(b.id, i, 'stats', sa, sb, out);
    compareNumbers(b.id, i, 'gun', ga, gb, out);
    if (!(buildingPower(tier) > buildingPower(a))) out.push({ owner: b.id, tier: i, msg: 'overall power did not increase' });
    checkVisual(b.id, i, a.visual, tier.visual, out);
  });
  return out;
}

/** Art rule: every tier ships its own painted sprite (so each upgrade visibly changes). */
const ART = new Set(Object.keys(ART_MANIFEST as Record<string, number[]>));
// t42 vehicle towers: per-tier 16-yaw sheets rendered from the GLBs (tank_0 -> unsc_tank_0 ...)
for (const k of Object.keys(MIL_SPRITES)) ART.add('unsc_' + k);
// t57 procedural naval towers (drawn in Renderer.naval; icons generated in sprites.ts)
for (let i = 0; i < 3; i++) ART.add(`unsc_beacon_${i}`);
// the destroyer's ten looks (src/render/tidebreakerArt.ts)
for (let i = 0; i < 10; i++) if (ART.has(`tidebreaker_${i}`)) ART.add(`unsc_destroyer_${i}`);
// Procedural Verlet worm swarm (3D instanced capsules + 2D animated cluster + procedural HUD icon)
ART.add('worm_swarm');
const artKey = (k: string) => k.replace(/^proc:/, '');
export function validateArt(): Issue[] {
  const out: Issue[] = [];
  for (const t of TOWERS) (t.kind === 'path' ? [0] : [0, 1, 2]).forEach((i) => { const k = artKey(t.sprite); if (!ART.has(`${k}_${i}`) && !ART.has(`${k}_head_${i}`)) out.push({ owner: t.id, tier: i, msg: `no tier art ${k}_${i}` }); });
  for (const t of HIDDEN_TOWERS) { const k = artKey(t.sprite), i = t.lookTier ?? 0; if (!ART.has(`${k}_${i}`) && !ART.has(`${k}_head_${i}`)) out.push({ owner: t.id, tier: 0, msg: `no look art ${k}_${i}` }); }
  for (const u of UNITS) u.tiers.forEach((_, i) => { const k = artKey(u.sprite); if (!ART.has(`${k}_${i}`)) out.push({ owner: u.id, tier: i, msg: `no tier art ${k}_${i}` }); });
  for (const e of Object.values(ENEMIES)) if (!ART.has(artKey(e.sprite))) out.push({ owner: e.id, tier: 0, msg: `no art ${e.sprite}` });
  return out;
}

export function validateAll(): Issue[] {
  const out: Issue[] = validateArt();
  for (const t of TOWERS) out.push(...validateTower(t));
  for (const u of UNITS) out.push(...validateUnit(u));
  // t105 hidden recipes: registered, never in the shop, single tier, strictly stronger than every parent's strongest build, cost = parents + fee
  for (const r of RECIPES) {
    const h = HIDDEN_TOWERS.find((x) => x.id === r.id);
    if (!h) { out.push({ owner: r.id, tier: 0, msg: 'recipe tower not registered' }); continue; }
    if (TOWERS.some((x) => x.id === r.id) || !h.hidden) out.push({ owner: r.id, tier: 0, msg: 'recipe tower must be hidden (not in the shop)' });
    if (h.tiers.length !== 1) out.push({ owner: r.id, tier: 0, msg: 'recipe tower must have exactly one tier' });
    const hp = towerPower(h.tiers[0]);
    for (const pd of recipeParents(r)) {
      const done = allBuilds().filter((u) => mainPath(u) != null).map((u) => buildTier(pd, u)), best = Math.max(...done.map(towerPower)), lt = done.reduce((a, x) => (x.maxHp > a.maxHp ? x : a));
      if (!(hp > best * 1.1)) out.push({ owner: r.id, tier: 0, msg: `not clearly stronger than parent ${pd.id} (${hp.toFixed(1)} vs ${best.toFixed(1)})` });
      if (h.tiers[0].maxHp <= lt.maxHp) out.push({ owner: r.id, tier: 0, msg: `HP not above parent ${pd.id}` });
      if ((h.tiers[0].visual.scale ?? 1) <= (lt.visual.scale ?? 1)) out.push({ owner: r.id, tier: 0, msg: `does not look bigger than parent ${pd.id}` });
    }
    if (!(recipeFee(r) > 0)) out.push({ owner: r.id, tier: 0, msg: 'fee must be > 0' });
  }
  for (const b of BUILDINGS) out.push(...validateBuilding(b));
  for (const k of ['pad_empty', 'pad_build', 'fx_heal_pod', 'fx_crater']) if (!ART.has(k)) out.push({ owner: 'base', tier: 0, msg: `no art ${k}` });
  for (const u of UNITS) {
    if (!(u.population > 0)) out.push({ owner: u.id, tier: 0, msg: 'population must be > 0' });
    let prev = -1;
    u.tiers.forEach((t, i) => { const need = t.tech ?? i; if (need < prev) out.push({ owner: u.id, tier: i, msg: 'research tech requirement goes down' }); prev = need; });
  }
  for (const m of MAPS) {
    if (!m.lanes?.length) out.push({ owner: m.id, tier: 0, msg: 'map has no lanes' });
    for (const [li, l] of (m.lanes ?? []).entries()) { const e = l[l.length - 1]; if (Math.hypot(e[0] - m.hq[0], e[1] - m.hq[1]) > 260) out.push({ owner: m.id, tier: li, msg: 'lane does not end at the HQ' }); }
    if ((m.pads?.length ?? 0) < 4) out.push({ owner: m.id, tier: 0, msg: 'needs at least 4 build pads' });
  }
  for (const e of Object.values(ENEMIES)) {
    if (e.children && !ENEMIES[e.children.id]) out.push({ owner: e.id, tier: 0, msg: `unknown child ${e.children.id}` });
    if (e.spawns && !ENEMIES[e.spawns.id]) out.push({ owner: e.id, tier: 0, msg: `unknown spawn ${e.spawns.id}` });
  }
  WAVES.forEach((w, i) => w.groups.forEach((g) => { if (!ENEMIES[g.enemy]) out.push({ owner: `wave${i + 1}`, tier: 0, msg: `unknown enemy ${g.enemy}` }); }));
  return out;
}
