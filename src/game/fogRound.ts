// t291 FOG HUNT (t302: in Overrun without a time limit; it used to be every sixth round of Hive Rounds): a thick fog rolls over the island and one kind of mob comes out of it. Nobody (towers, troops, AI
// squadmates, people) makes out a bug further off than `sightM` metres, so the team has to stay together, near its towers, and watch for the red eyes that
// glow a little further out than that. No boss, no balloons, no worms on that round. Whoever is on the team when it is cleared, standing or down, gets a
// perk they haven't got yet, for nothing. (A round of one kind of enemy with a sure prize at the end is an old idea of round-based survival games; the fog,
// the kinds and the rest are this game's own.)
// The host decides; a guest is told only which kind it is (Overrun snapshot `rd`) and lets its own fog roll in and out.
import type { Game } from './Game';
import type { Enemy } from '../entities/Enemy';
import type { Unit } from '../entities/Unit';
import type { Vec } from '../core/types';

/** `many`: how many of them come, as a share of an ordinary round's bugs; `cap`: the same for how many are alive at once; `pack`: how many arrive together. */
export interface FogKind { id: string; many: number; cap: number; pack: number; name: string; tip: string }
export const HUNT_FOG = {
  /** every how many rounds */ every: 6,
  /** how far anybody sees a bug in it, metres */ sightM: 18, /** how far out the eyes still show */ eyesM: 34,
  /** seconds it takes to roll in, and to lift */ come: 4, go: 5,
  /** so thick it hides bugs from here on (0..1) */ hides: 0.45,
  /** seconds from the start of the round to the first bug */ first: 4,
  /** t302: in a match without rounds: seconds to the first, between two, how long one lasts */ at: 240, again: 420, lasts: 50,
  /** ★ for those who already have every perk */ stars: 2000,
  kinds: [
    { id: 'hunter', many: 0.7, cap: 0.8, pack: 3, name: 'Hunters', tip: 'They pounce.' },
    { id: 'chupacabra', many: 0.3, cap: 0.4, pack: 1, name: 'Chupacabras', tip: 'Stay close together: they go for whoever is alone.' },
    { id: 'armadillo', many: 0.3, cap: 0.45, pack: 1, name: 'Boulder Armadillos', tip: 'Step out of their way and shoot them from behind.' },
  ] as FogKind[],
} as const;
/** Which kind comes in this round (null = an ordinary round). */
export const fogKind = (round: number): FogKind | null => (round > 0 && round % HUNT_FOG.every === 0 ? HUNT_FOG.kinds[(round / HUNT_FOG.every - 1) % HUNT_FOG.kinds.length] : null);

export class FogRound {
  kind: FogKind | null = null; /** how thick it stands: 0 none .. 1 */ k = 0;
  private out = new Set<Enemy>(); private look = 0;
  constructor(private g: Game) {}
  /** Every computer calls this when the round says so; each sounds its own horn. */
  set(id: string | null | undefined) { const was = this.kind; this.kind = id ? HUNT_FOG.kinds.find((q) => q.id === id) ?? null : null; if (this.kind && !was) this.g.noise('foghorn'); }
  /** Is the one at this computer on the hive's side? They see through most of it. */
  get thin() { return !!this.g.overrun?.me?.enemy; }
  get on() { return this.k >= HUNT_FOG.hides; }
  /** Anything of it to be seen or drawn? */
  get any() { return this.k > 0.004; }
  private px(m: number) { return m / (this.g.map.mpp ?? 0.05); }
  /** How far one sees a bug now, px (Infinity without fog): it closes in from twice as far. */
  get sight() { return this.on ? this.px(HUNT_FOG.sightM * (2 - (this.k - HUNT_FOG.hides) / (1 - HUNT_FOG.hides))) : Infinity; }
  /** Every step, on every computer. */
  step(dt: number) {
    this.k = this.kind ? Math.min(1, this.k + dt / HUNT_FOG.come) : Math.max(0, this.k - dt / HUNT_FOG.go);
    if (!this.on) { if (this.out.size) this.out.clear(); return; }
    if ((this.look -= dt) <= 0) { this.look = 0.12; this.watch(); }
  }
  /** Who stands watch: everybody of the team on their feet, and the towers. */
  watchers(): Vec[] { const g = this.g, L: Vec[] = []; for (const u of g.units) if (u.alive && !(u as Unit).garrison) L.push(u); for (const t of g.towers) if (t.alive) L.push(t); return L; }
  private watch() {
    const L = this.watchers(), g = this.g; this.out.clear();
    for (const e of g.enemies) if (e.alive && e.veil && g.veils.hideable(e) && !L.some((o) => (o.x - e.x) ** 2 + (o.y - e.y) ** 2 <= e.veil)) this.out.add(e);
  }
  /** Out in the fog, where nobody of the team sees it: the map leaves it out and shows only its eyes. */
  lost(e: Enemy) { return this.out.has(e); }
  /** How bright the eyes of a lost one glow (0..1), by how far it is from the nearest of the team. */
  eyes(e: Enemy, L: Vec[]) {
    let d = Infinity; for (const o of L) d = Math.min(d, (o.x - e.x) ** 2 + (o.y - e.y) ** 2); d = Math.sqrt(d); const a = this.sight, b = Math.max(a * 1.2, this.px(HUNT_FOG.eyesM));
    return d >= b ? 0 : Math.min(1, (b - d) / (b - a) * 1.6) * this.k;
  }
}
