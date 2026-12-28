// =============================================================================
// UPGRADE PATHS: every tower has three paths of three steps (nine upgrades).
// A tower can go to the end of ONE path and up to step 2 of a second one; the third stays shut.
// So there are six finished builds per tower (3-2-0, 3-0-2, 2-3-0 ...), and which one you pick matters.
//
// The content is in src/data/upgrades/*.ts. A step says what it changes in a short notation, one string per
// part of the tower:  c = weapon, q = acid, v = cover, f = farm, a = aura, o = energy orbs, h = charm spores,
// z = ring of trouble around the tower, b = road object. 'damage*1.5 pierce+2 hot=1' multiplies, adds, sets.
// A tower's stats are always worked out from its base tier and the steps it owns: (set, base + adds) x multipliers,
// so the order in which steps were bought never matters. Nothing ever goes down (src/data/validate.ts checks every build).
//
// `Tower.tier` (0..2) is still there: it picks the model and the painted sprite, from how far the best path is.
// =============================================================================
import type { Element, TowerData, TowerTier } from '../core/types';

/** Steps owned on each path, 0..3. */
export type Up = [number, number, number];
export interface Step {
  name: string; cost: number; blurb: string;
  c?: string; q?: string; v?: string; f?: string; a?: string; o?: string; h?: string; z?: string; b?: string;
  /** Health multiplier on top of the general gain per step. */
  hp?: number;
  /** Element the tower's hits leave from here on (needs `status` in `c`). */
  el?: Element;
}
export interface UpPath { key: string; name: string; icon: string; color: string; steps: [Step, Step, Step] }
export type PathSet = [UpPath, UpPath, UpPath];

/** Filled by src/data/upgrades/index.ts. */
export const PATHS: Record<string, PathSet> = {};

// ------------------------------------------------------------------ a tower that still has one line of upgrades
/** Tier 2, then one of two last tiers. In `up` that is 2-0-0 and then 3-0-0 or 0-3-0, the same builds old saves turn into,
 *  so saves, rooms, fusion and the "finished path" work as for every other tower. */
export interface Line { second: TowerTier; last: { icon: string; color: string; tier: TowerTier }[] }
/** Filled by src/data/upgrades/index.ts. */
export const LINES: Record<string, Line> = {};
export const isLine = (id: string) => !!LINES[id];
/** The line as two "paths", so that everything that reads names, colours and prices finds them in PATHS. */
export function linePaths(l: Line): PathSet {
  const two: Step = { name: l.second.name, cost: l.second.cost, blurb: l.second.blurb };
  return l.last.map(({ icon, color, tier }) => ({ key: tier.name, name: tier.name, icon, color, steps: [two, two, { name: tier.name, cost: tier.cost, blurb: tier.blurb, c: tier.combat?.status ? `status=${tier.combat.status}` : undefined }] })) as unknown as PathSet;
}
export const pathsFor = (id: string): PathSet | null => PATHS[id] ?? null;

export const MAX_STEP = 3, SIDE_STEP = 2;
/** Health gained with every step, whatever it does. */
const HP_STEP = 0.12;
/** Look per best step: drawn bigger, same model until the look tier changes. */
const SCALE = [1, 1.04, 1.08, 1.14];

export const noUp = (): Up => [0, 0, 0];
export const upKey = (u: Up) => u.join('');
export const upCount = (u: Up) => u[0] + u[1] + u[2];
export const bestStep = (u: Up) => Math.max(u[0], u[1], u[2]);
/** Model / sprite tier 0..2 for a build: 0 as built, 1 from the first step, 2 once a path is finished. */
export const lookTier = (u: Up) => { const m = bestStep(u); return m >= MAX_STEP ? 2 : m > 0 ? 1 : 0; };
/** The finished path, or null. */
export const mainPath = (u: Up): number | null => { const i = u.indexOf(MAX_STEP); return i < 0 ? null : i; };
/** The path that leads (most steps; the first one on a tie), or null on a fresh tower. */
export const leadPath = (u: Up): number | null => { const m = bestStep(u); return m ? u.indexOf(m) : null; };

export type Shut = '' | 'done' | 'third' | 'side';
/** Why path `p` can't take another step: '' = it can, 'done' = finished, 'third' = two other paths are open, 'side' = another path is finished. */
export function shut(u: Up, p: number): Shut {
  if (u[p] >= MAX_STEP) return 'done';
  if (!u[p] && u.filter((n, i) => i !== p && n > 0).length >= 2) return 'third';
  if (u[p] >= SIDE_STEP && u.some((n, i) => i !== p && n >= MAX_STEP)) return 'side';
  return '';
}
export const canStep = (u: Up, p: number, id = '') => (isLine(id) ? (u[0] === 2 ? p === 0 || p === 1 : p === 0 && !upCount(u)) : p >= 0 && p < 3 && !shut(u, p));
export const openPaths = (u: Up, id = ''): number[] => [0, 1, 2].filter((p) => canStep(u, p, id));
/** The build after one more step on path `p`. */
export function stepUp(u: Up, p: number, id = ''): Up {
  if (isLine(id)) return u[0] === 2 ? (p === 1 ? [0, 3, 0] : [3, 0, 0]) : [2, 0, 0];
  const n = [...u] as Up; n[p]++; return n;
}
/** A build that the rule allows (saves and the network are checked with this). */
export function cleanUp(v: unknown, id = ''): Up {
  const u = noUp(), want = Array.isArray(v) ? v : typeof v === 'string' ? [...v].map(Number) : [];
  if (isLine(id)) return want[1] >= 3 ? [0, 3, 0] : want[0] >= 3 ? [3, 0, 0] : want[0] > 0 || want[1] > 0 ? [2, 0, 0] : u;
  for (let n = 1; n <= MAX_STEP; n++) for (let p = 0; p < 3; p++) if ((Number(want[p]) || 0) >= n && u[p] === n - 1 && canStep(u, p)) u[p] = n;
  return u;
}
/** Every build the rule allows. */
export function allBuilds(id = ''): Up[] {
  if (isLine(id)) return [[0, 0, 0], [2, 0, 0], [3, 0, 0], [0, 3, 0]];
  const out: Up[] = [];
  for (let a = 0; a <= 3; a++) for (let b = 0; b <= 3; b++) for (let c = 0; c <= 3; c++) { const u: Up = [a, b, c]; if (upKey(cleanUp(u)) === upKey(u)) out.push(u); }
  return out;
}
/** Builds saved before the paths existed: tier 1 = two steps, tier 2 = the finished path its branch (or the first) became. */
export function upFromTier(tier: number, branch?: number | null): Up {
  const u = noUp(), p = branch === 1 ? 1 : 0;
  if (tier >= 2) u[p] = 3; else if (tier === 1) u[p] = 2;
  return u;
}
/** What a tower nobody chooses for goes for (AI squadmates, "upgrade all"): one path to the end, a second one along the way.
 *  Four times out of five one of the first two paths leads (the plain fighting ones); the third is usually about reach, marks or helping others. */
export function planNext(u: Up, seed: number, id = ''): number | null {
  if (isLine(id)) return !upCount(u) ? 0 : u[0] === 2 ? Math.abs(Math.floor(seed)) % 2 : null;
  const s = Math.abs(Math.floor(seed)) || 0, lead = leadPath(u), main = lead ?? [0, 1, 0, 1, 2][s % 5];
  let side = [0, 1, 2].find((p) => p !== main && u[p] > 0); if (side == null) side = main === 2 ? s % 2 : s % 3 === 0 ? 2 : 1 - main;
  const order = u[main] < 2 ? [main] : u[side] < 1 ? [side, main] : u[main] < 3 ? [main] : [side];
  for (const p of [...order, main, side, 0, 1, 2]) if (canStep(u, p)) return p;
  return null;
}

// ------------------------------------------------------------------ working out a build
type Num = Record<string, number>;
interface Op { k: string; op: '*' | '+' | '='; n: number }
const parsed = new Map<string, Op[]>();
export function parseOps(s: string): Op[] {
  let o = parsed.get(s); if (o) return o;
  o = s.trim().split(/\s+/).map((w) => { const m = /^([a-zA-Z]+)([*+=])(-?[\d.]+)$/.exec(w); if (!m || !isFinite(+m[3])) throw new Error(`Bad upgrade "${w}" in "${s}"`); return { k: m[1], op: m[2] as Op['op'], n: +m[3] }; });
  parsed.set(s, o); return o;
}
const WHOLE = new Set(['pierce', 'shots', 'chain', 'arc', 'frag', 'nova', 'swarm', 'garrisonSlots', 'blockCap', 'maxConverted', 'maxHp', 'income', 'waveBonus', 'interestCap', 'charges', 'hp', 'bonusMaxHp',
  'range', 'splash', 'blast', 'poolR', 'radius', 'auraRadius', 'blastRadius', 'discR', 'devour', 'mgRange', 'mgPierce', 'aoe', 'boom', 'spite', 'blast']);
/** Things a tower has one of when its data says nothing. */
const ONE: Num = { shots: 1, pierce: 1 };
export const CAPS: Num = { slow: 0.75, armorShred: 1, garrisonProtect: 0.85, critAdd: 0.6, execute: 0.3, mark: 0.4, weakPct: 0.85, bossPct: 0.45, disc: 0.25, lucky: 0.6, sap: 0.7, steady: 1 };
/** What a part starts from when a step gives the tower one it was not built with. */
const BLANK: Record<string, Num> = { combat: { damage: 0, fireRate: 0, range: 0, pierce: 1 }, cover: { auraRadius: 0, bonusMaxHp: 0, bonusRangePct: 0, garrisonSlots: 0, regen: 0 }, farm: { income: 0, payoutsPerMin: 0, waveBonus: 0 },
  aura: { radius: 0, ratePct: 0, incomePct: 0 }, orbs: { energy: 0, perMin: 0 }, zone: { radius: 0 } };
function build(base: object | undefined, ops: Op[], part = ''): Num | undefined {
  if (!ops.length) return base as Num | undefined;
  const b = (base ?? BLANK[part] ?? {}) as Num, out: Num = { ...b }, add: Num = {}, mul: Num = {};
  for (const { k, op, n } of ops) {
    if (op === '=') out[k] = Math.max(out[k] ?? 0, n); else if (op === '+') add[k] = (add[k] ?? 0) + n; else mul[k] = (mul[k] ?? 1) * n;
  }
  for (const k of new Set([...Object.keys(add), ...Object.keys(mul)])) {
    const v = ((out[k] ?? ONE[k] ?? 0) + (add[k] ?? 0)) * (mul[k] ?? 1), r = WHOLE.has(k) ? Math.round(v) : Math.round(v * 1000) / 1000;
    out[k] = CAPS[k] != null ? Math.max(b[k] ?? 0, Math.min(CAPS[k], r)) : r;
  }
  return out;
}
const PARTS = [['c', 'combat'], ['v', 'cover'], ['f', 'farm'], ['a', 'aura'], ['o', 'orbs'], ['h', 'hypno'], ['z', 'zone'], ['b', 'barrier']] as const;
const cache = new Map<string, TowerTier>();
/** The steps a build owns. */
export function ownedSteps(id: string, u: Up): Step[] {
  const ps = PATHS[id]; if (isLine(id)) { const m = leadPath(u); return m == null ? [] : u[m] >= 3 ? [ps[m].steps[0], ps[m].steps[2]] : [ps[m].steps[0]]; }
  return ps ? ps.flatMap((p, i) => p.steps.slice(0, u[i])) : []; }
/** The tower's stats, name and look for a build (cached; `cost` is the price of the base tower only). */
export function buildTier(d: TowerData, u: Up): TowerTier {
  const base = d.tiers[0], n = upCount(u); if (!n || !PATHS[d.id]) return base;
  if (isLine(d.id)) return u[1] >= 3 ? LINES[d.id].last[1].tier : u[0] >= 3 ? LINES[d.id].last[0].tier : LINES[d.id].second;
  const key = d.id + upKey(u); let t = cache.get(key); if (t) return t;
  const ps = PATHS[d.id], steps = ownedSteps(d.id, u), lead = ps[leadPath(u)!], best = bestStep(u), top = lead.steps[best - 1];
  t = { name: best >= MAX_STEP ? top.name : base.name, cost: base.cost, blurb: top.blurb, visual: { level: n, scale: SCALE[best], glow: lead.color },
    maxHp: Math.round(base.maxHp * (1 + HP_STEP * n) * steps.reduce((k, s) => k * (s.hp ?? 1), 1)) };
  for (const [f, part] of PARTS) {
    const v = build(base[part], steps.flatMap((s) => (s[f] ? parseOps(s[f]!) : [])), part); if (v) (t as unknown as Record<string, unknown>)[part] = v;
  }
  const c = t.combat;
  if (c) {
    const q = steps.flatMap((s) => (s.q ? parseOps(s.q) : [])); if (q.length) c.acid = build(base.combat?.acid, q) as unknown as typeof c.acid;
    if (c.mgDamage && c.mgRate) c.secondary = { damage: c.mgDamage, fireRate: c.mgRate, range: c.mgRange ?? c.range, pierce: c.mgPierce ?? 1 };
  }
  cache.set(key, t); return t;
}
/** Element its hits leave: the finished (or leading) path decides, then the other one, then the tower's own. */
export function buildElement(d: TowerData, u: Up): Element | undefined {
  const ps = PATHS[d.id], lead = leadPath(u); if (!ps || lead == null) return d.element;
  for (const p of [lead, ...[0, 1, 2].filter((i) => i !== lead)]) for (let i = u[p] - 1; i >= 0; i--) if (ps[p].steps[i].el) return ps[p].steps[i].el;
  return d.element;
}
export const stepAt = (id: string, p: number, i: number): Step | undefined => PATHS[id]?.[p]?.steps[i];
/** What the next press on path `p` buys. */
export const nextStep = (id: string, u: Up, p: number): Step | undefined => stepAt(id, p, isLine(id) && upCount(u) ? 2 : u[p]);
/** The paths to press, in order, to get from a new tower to build `u`. */
export function buyOrder(u: Up, id = ''): number[] {
  if (isLine(id)) return [...(upCount(u) ? [0] : []), ...(mainPath(u) != null ? [mainPath(u)!] : [])];
  return [1, 2, 3].flatMap((n) => [0, 1, 2].filter((p) => u[p] >= n));
}
/** "3/5 upgrades" (a tower on the old line: "Tier 2/3"). */
export const upLabel = (id: string, u: Up) => (isLine(id) ? `Tier ${lookTier(u) + 1}/3` : `${upCount(u)}/5 upgrades`);
/** What the build cost on top of the tower itself. */
export const upSpent = (id: string, u: Up) => ownedSteps(id, u).reduce((a, s) => a + s.cost, 0);

/** Colour + two letters for a tower with a finished path (or a hidden recipe tower), else null (2D badge + first-person emblem). */
export function buildMark(t: { data: TowerData; up: Up }): { color: string; glyph: string } | null {
  if (t.data.hidden && t.data.mark) return t.data.mark;
  const m = mainPath(t.up), p = m == null ? null : PATHS[t.data.id]?.[m]; if (!p) return null;
  return { color: p.color, glyph: p.steps[2].name.split(/[\s-]+/).filter((w) => /^[A-Z]/.test(w)).map((w) => w[0]).join('').slice(0, 2).toUpperCase() };
}
