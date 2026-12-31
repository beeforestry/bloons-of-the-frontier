// t268: after every fifth wave of Tower Defense you pick one small bonus out of three, and it lasts for the rest of the match. Nothing waits for
// it: the waves go on, and a pick you put off stays there until you make it. One choice is always for the towers, one for the troops and the HQ,
// one for money. Solo and co-op (the team shares it: the first to choose decides); not in Versus and not in survival.
import type { Game } from '../game/Game';
import type { EnemyData } from '../core/types';
import { isAir, isPlateTarget } from './Contracts';

export type PickId = 'sharp' | 'quick' | 'reach' | 'sky' | 'plate' | 'drill' | 'hide' | 'repair' | 'harvest' | 'purse' | 'crate';
type Kind = 'tower' | 'army' | 'money';
export interface PickDef { id: PickId; kind: Kind; icon: string; name: string; /** what it does, in full */ text: string; /** how often it can be taken */ max: number }
export const PICK = { every: 5, dmg: 0.05, rate: 0.05, range: 0.04, sky: 0.1, plate: 0.1, drill: 0.1, hide: 0.12, harvest: 0.1, purse: 0.08, hq: 0.25, crate: (wave: number) => 200 + 30 * wave } as const;
const pc = (v: number) => `${Math.round(v * 100)}%`;
export const PICKS: PickDef[] = [
  { id: 'sharp', kind: 'tower', icon: '🎯', name: 'Sharper Shots', text: `Every tower does ${pc(PICK.dmg)} more damage.`, max: 3 },
  { id: 'quick', kind: 'tower', icon: '⏱', name: 'Quick Hands', text: `Every tower fires ${pc(PICK.rate)} faster.`, max: 3 },
  { id: 'reach', kind: 'tower', icon: '🔭', name: 'Longer Reach', text: `Every tower reaches ${pc(PICK.range)} farther.`, max: 2 },
  { id: 'sky', kind: 'tower', icon: '🪁', name: 'Clear Skies', text: `Towers do ${pc(PICK.sky)} more damage to everything that flies.`, max: 3 },
  { id: 'plate', kind: 'tower', icon: '🔩', name: 'Can Opener', text: `Towers do ${pc(PICK.plate)} more damage to armor, shields and bosses.`, max: 3 },
  { id: 'drill', kind: 'army', icon: '🥾', name: 'Drill Day', text: `Every troop does ${pc(PICK.drill)} more damage.`, max: 3 },
  { id: 'hide', kind: 'army', icon: '🧱', name: 'Thick Skin', text: `Every troop has ${pc(PICK.hide)} more health.`, max: 3 },
  { id: 'repair', kind: 'army', icon: '🔧', name: 'Spare Parts', text: `The HQ gets ${pc(PICK.hq)} of its health back, and your barriers are as good as new.`, max: 99 },
  { id: 'harvest', kind: 'money', icon: '🍌', name: 'Good Harvest', text: `Farms and supply buildings pay ${pc(PICK.harvest)} more.`, max: 3 },
  { id: 'purse', kind: 'money', icon: '👛', name: 'Fat Purse', text: `Everything you pop or kill pays ${pc(PICK.purse)} more.`, max: 3 },
  { id: 'crate', kind: 'money', icon: '📦', name: 'Cash Crate', text: '', max: 99 },
];
export const PICK_BY_ID = Object.fromEntries(PICKS.map((p) => [p.id, p])) as Record<PickId, PickDef>;
const isPick = (id: unknown): id is PickId => typeof id === 'string' && id in PICK_BY_ID;
export interface PickState { /** taken, in order */ got: string[]; /** the three on the table (empty = none) */ on: string[]; /** picks still owed after this one */ owed: number; seed: number }

export class Picks {
  got: PickId[] = []; on: PickId[] = []; owed = 0; seed = (Math.random() * 1e9) | 0;
  private t = 0;
  constructor(private g: Game) {}
  /** Tower Defense, alone or together. */
  get open() { return !this.g.overrun && (this.g.mode === 'solo' || this.g.mode === 'coop'); }
  n(id: PickId) { let n = 0; for (const p of this.got) if (p === id) n++; return n; }
  /** What it says on the card. */
  text(id: PickId) { return id === 'crate' ? `¢${this.crate()} right now.` : PICK_BY_ID[id].text; }
  crate() { return PICK.crate(this.g.waves.index); }

  /** Host: wave `n` was cleared. */
  waveDone(n: number, last: boolean) {
    if (!this.open || this.g.isClient || last || n % PICK.every) return;
    if (this.on.length) this.owed++; else this.deal();
    this.g.toast('🎁 Pick a bonus for the rest of the match', '#ffe14d'); this.g.sfx('coin');
  }
  private rnd() { this.seed = (Math.imul(this.seed ^ (this.seed >>> 15), 0x2c1b3c6d) + 0x9e3779b9) | 0; let t = this.seed; t = Math.imul(t ^ (t >>> 12), 0x297a2d39); return ((t ^ (t >>> 15)) >>> 0) / 4294967296; }
  private deal() {
    const g = this.g, fits = (p: PickDef) => this.n(p.id) < p.max && (p.id !== 'harvest' || g.towers.some((t) => t.alive && t.farm) || g.buildings.some((b) => b.built && !!b.t.stats.waveBonus))
      && (p.id !== 'repair' || g.hq.health.frac < 0.9 || g.barriers.some((b) => b.alive && b.hp < b.maxHp * 0.7));
    this.on = (['tower', 'army', 'money'] as Kind[]).flatMap((k) => { const l = PICKS.filter((p) => p.kind === k && fits(p)); return l.length ? [l[Math.floor(this.rnd() * l.length)].id] : []; });
  }
  /** Take one of the three. */
  take(id: string): boolean {
    const g = this.g; if (!isPick(id) || !this.on.includes(id)) return false; const d = PICK_BY_ID[id], text = this.text(id);
    this.got.push(id); this.on = [];
    if (id === 'crate') { const n = this.crate(); g.res.add(n); } // in co-op everybody gets a share, as with a wave's pay
    if (id === 'repair') { g.hq.health.heal(g.hq.health.max * PICK.hq); for (const b of g.barriers) if (b.alive) b.hp = b.maxHp; g.bus.emit('lives', { lives: g.lives }); }
    this.apply(); if (this.owed > 0) { this.owed--; this.deal(); }
    g.toast(`${d.icon} ${d.name}: ${text}`, '#8fe36f'); g.sfx('coin'); return true;
  }

  // ------------------------------------------------------------ what they do
  towerMul(d: EnemyData) { if (!this.got.length) return 1; return (isAir(d) ? 1 + PICK.sky * this.n('sky') : 1) * (isPlateTarget(d) ? 1 + PICK.plate * this.n('plate') : 1); }
  get income() { return 1 + PICK.harvest * this.n('harvest'); }
  get bounty() { return 1 + PICK.purse * this.n('purse'); }
  /** Everybody else gets theirs like a buff from a tower beside them; whoever is new gets it within half a second. */
  step(dt: number) { if (!this.got.length || (this.t -= dt) > 0) return; this.apply(); }
  private apply() {
    this.t = 0.5; const g = this.g, base = { sourceId: 'pick', stackKey: 'pick', bonusMaxHp: 0, bonusRangePct: 0, regen: 0, ratePct: 0, incomePct: 0, dmgPct: 0 };
    const tw = { ...base, dmgPct: PICK.dmg * this.n('sharp'), ratePct: PICK.rate * this.n('quick'), bonusRangePct: PICK.range * this.n('reach') }, drill = PICK.drill * this.n('drill'), hide = PICK.hide * this.n('hide');
    if (tw.dmgPct || tw.ratePct || tw.bonusRangePct) for (const t of g.towers) if (t.alive) t.buffs.apply(tw);
    if (drill || hide) for (const u of g.units) if (u.alive) u.buffs.apply({ ...base, dmgPct: drill, bonusMaxHp: Math.round(u.data.tiers[u.tier(g)].stats.maxHp * hide) });
  }

  // ------------------------------------------------------------ saves and guests
  state(): PickState { return { got: [...this.got], on: [...this.on], owed: this.owed, seed: this.seed }; }
  load(s: Partial<PickState> | null | undefined) {
    if (!s) return; const n = this.got.length; this.got = (s.got ?? []).filter(isPick).slice(0, 400); this.on = (s.on ?? []).filter(isPick).slice(0, 3); this.owed = Math.max(0, Math.min(99, s.owed ?? 0)) | 0; if (typeof s.seed === 'number') this.seed = s.seed | 0;
    if (this.got.length !== n) this.t = 0;
  }
}
