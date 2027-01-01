// t272: spent brass. Everything that fires cartridges throws its empty case out to the right; it tumbles, hits the ground, skips once or twice and
// lies there for about a minute. Only for the eye: every screen throws its own from the shots it sees anyway (nothing is sent or saved, no rule asks
// about it), the map (render/casingsFx.ts) and first person (fps/casings3d.ts) draw the same list. The way a case flies is a formula of its age, so a
// case that lies still costs nothing. Who throws what goes by the sound of the shot (game/voices.ts): a dart, a pea, a beam, a rocket or a musket
// (paper cartridges) has no voice in BRASS and leaves nothing.
import type { Game, FpSfxName } from './Game';
import type { Unit } from '../entities/Unit';
import type { Tower } from '../entities/Tower';
import { cosmeticRandom } from '../core/combatFx';
import { SCALE } from '../core/scale';
import { FLIGHT } from '../data/units';

export const enum Case { Pistol, Rifle, Steel, Heavy, Flak, Shell }
/** len, r = metres, about twice life size for rifles (true to size one doesn't see them from eye height), true for shells; px = how long it is drawn on the map, where the figures are bigger than life too; every = one in so many is drawn there;
 *  neck = how wide its mouth is; hop = how well it bounces; spin = turns a second while it flies. */
export const CASES: readonly { len: number; r: number; neck: number; px: number; every: number; hop: number; spin: number; life: number }[] = [
  { len: 0.052, r: 0.0128, neck: 1, px: 3.8, every: 3, hop: 0.34, spin: 5, life: 55 },
  { len: 0.098, r: 0.0118, neck: 0.62, px: 5.2, every: 3, hop: 0.34, spin: 4, life: 60 },
  { len: 0.086, r: 0.0128, neck: 0.72, px: 5, every: 3, hop: 0.32, spin: 4, life: 60 },
  { len: 0.165, r: 0.0182, neck: 0.64, px: 7.5, every: 2, hop: 0.3, spin: 3, life: 65 },
  { len: 0.34, r: 0.035, neck: 0.78, px: 12, every: 1, hop: 0.2, spin: 1.6, life: 75 },
  { len: 0.66, r: 0.066, neck: 0.88, px: 21, every: 1, hop: 0.14, spin: 0.9, life: 80 },
];
const BRASS: Partial<Record<FpSfxName, Case>> = { smg: Case.Pistol, rifle: Case.Rifle, ak: Case.Steel, chaingun: Case.Heavy, rocketgun: Case.Heavy, mg: Case.Heavy, marksman: Case.Heavy, flak: Case.Flak, cannon: Case.Shell };
/** What this shot leaves behind, or undefined. */
export const brassOf = (v: FpSfxName): Case | undefined => BRASS[v];

/** Where a gun throws it from: metres ahead, to the right and up from its owner's feet; which way (rad, from where it aims, right = a quarter turn), how fast out and up (m/s);
 *  k = map px to a metre of this figure as it is drawn. */
interface Port { f: number; s: number; up: number; way: number; v: number; vz: number; k: number }
const R = Math.PI / 2;
const TROOP: Port = { f: 0.4, s: 0.16, up: 1.35, way: R + 0.12, v: 1.7, vz: 1.7, k: 27 };
const UNIT: Record<string, Port> = {
  // his rifle is out on the left, the case passes in front of him
  antitank: { f: 0.7, s: -0.5, up: 1.4, way: R - 0.5, v: 2, vz: 1.8, k: 27 },
  warthog: { f: -0.7, s: 0.3, up: 2.1, way: R + 0.25, v: 2.4, vz: 1.5, k: 22 },
  scorpion: { f: -1.1, s: 0.6, up: 2.3, way: R + 0.75, v: 3, vz: 2.4, k: 15 },
  skyranger: { f: 2, s: 0.4, up: FLIGHT.m - 0.5, way: R + 0.1, v: 0.9, vz: 0.4, k: 13.5 },
};
const TOWER: Record<string, Port> = {
  unsc_autoturret: { f: 0.1, s: 0.4, up: 1.7, way: R + 0.1, v: 2.1, vz: 1.5, k: 22 },
  unsc_flak: { f: -0.5, s: 0.5, up: 1.7, way: R + 0.7, v: 2.2, vz: 1.7, k: 22 },
  unsc_firebase: { f: 2.1, s: 0.3, up: 1.3, way: R - 0.2, v: 1.7, vz: 1.4, k: 22 },
  sniper_monkey: { f: 0.5, s: 0.2, up: 1.5, way: R + 0.1, v: 1.9, vz: 1.8, k: 24 },
  unsc_tank: UNIT.scorpion,
};
/** The gun on the roof: a sister gun, the tank's gunner. (The destroyer's deck guns drop theirs on deck and overboard.) */
const ROOF: Port = { f: -0.1, s: 0.5, up: 2.7, way: R + 0.1, v: 2.3, vz: 1.4, k: 18 };

const G = 9.81, PHONE = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** How many new ones a second at most: far from who looks in first person, near (or on the map), big ones. Past that a fair share of everybody's shots leaves one. */
const RATE = PHONE ? [3, 12, 3] : [10, 40, 8];

/** The flight of one case: seconds to the ground from `h` m up, and the two skips after it. */
export interface Fall { t1: number; t2: number; t3: number; /** seconds until it lies still */ rest: number; /** metres it gets in all */ far: number; vi: number }
export function fallOf(h: number, v: number, vz: number, hop: number, out = {} as Fall): Fall {
  const vi = Math.sqrt(Math.max(0, vz * vz + 2 * G * Math.max(0, h))), t1 = (vz + vi) / G, t2 = (2 * vi * hop) / G, t3 = (2 * vi * hop * hop) / G;
  out.t1 = t1; out.t2 = t2; out.t3 = t3; out.rest = t1 + t2 + t3; out.vi = vi; out.far = v * (t1 + 0.45 * t2 + 0.25 * t3); return out;
}
/** Where it is after `t` seconds: d = metres along its way, z = metres over the spot where it lands. */
export function flyAt(o: Fall, t: number, h: number, v: number, vz: number, hop: number, out: { d: number; z: number }) {
  if (t < o.t1) { out.d = v * t; out.z = h + vz * t - (G / 2) * t * t; return out; } let q = t - o.t1, u = o.vi * hop; out.d = v * o.t1;
  if (q < o.t2) { out.d += v * 0.45 * q; out.z = u * q - (G / 2) * q * q; return out; } q -= o.t2; out.d += v * 0.45 * o.t2; u *= hop;
  if (q < o.t3) { out.d += v * 0.25 * q; out.z = u * q - (G / 2) * q * q; return out; } out.d = o.far; out.z = 0; return out;
}

export class Brass {
  /** how many are kept: past that the oldest go first (they have faded out by then: see `fade`) */ readonly cap: number;
  /** how many were ever thrown; number i lies at i % cap */ n = 0;
  /** goes up when some were wiped out (a crater opened under them) */ wiped = 0;
  /** seconds, runs with the match */ time = 0;
  readonly kind: Uint8Array; /** where it left the gun (true map px) and its height over its owner's feet (m) */ readonly x: Float32Array; readonly y: Float32Array; readonly up: Float32Array;
  /** its owner's feet: the ground it is measured from */ readonly fx: Float32Array; readonly fy: Float32Array;
  /** which way it flies, how fast out and up (m/s) */ readonly way: Float32Array; readonly v: Float32Array; readonly vz: Float32Array;
  /** how it lies in the end, and its tumbling */ readonly ang: Float32Array; readonly spin: Float32Array; readonly at: Float32Array; readonly life: Float32Array;
  /** on the map: where it left the gun as drawn, px to a metre, drawn at all? */ readonly mx: Float32Array; readonly my: Float32Array; readonly k: Float32Array; readonly big: Uint8Array;
  /** thrown by the gun in the player's own hands (first person) */ readonly own: Uint8Array; private wet: Uint8Array;
  /** Who is looked through in first person, and from where (map px, r = how far a case can be seen); first person keeps it fresh. */
  private eye = { x: 0, y: 0, r: 0, t: -1e9, hand: null as unknown };
  private asked = [0, 0, 0]; private rate = [0, 0, 0]; private nth = 0; private holes = -1;
  constructor(private g: Game, cap = PHONE ? 700 : 2400) {
    this.cap = cap; const f = () => new Float32Array(cap), b = () => new Uint8Array(cap); this.kind = b(); this.x = f(); this.y = f(); this.up = f(); this.fx = f(); this.fy = f(); this.way = f(); this.v = f(); this.vz = f(); this.ang = f(); this.spin = f(); this.at = f(); this.life = f();
    this.mx = f(); this.my = f(); this.k = f(); this.big = b(); this.own = b(); this.wet = b();
  }
  private get S() { return this.g.map.mpp ?? 0.05; }
  /** First person looks from here now; `hand` = the soldier whose gun is on screen: that view throws his cases itself, from the gun as it is held. */
  look(x: number, y: number, r: number, hand: unknown) { const e = this.eye; e.x = x; e.y = y; e.r = r; e.hand = hand; e.t = performance.now(); }
  private get fp() { return performance.now() - this.eye.t < 400; }
  /** How much of number i is left, 0..1: whole for most of its time, then it goes; the oldest go sooner when there are too many. */
  fade(i: number): number {
    const k = i % this.cap, q = (this.time - this.at[k]) / this.life[k]; if (!(q < 1)) return 0; const old = (i - (this.n - this.cap)) / (this.cap * 0.08);
    return Math.min(1, (1 - q) / 0.14) * (old < 1 ? Math.max(0, old) : 1);
  }
  /** Once a tick. */
  step(dt: number) {
    this.time += dt; if (dt > 0) for (let i = 0; i < 3; i++) { const q = Math.min(1, dt / 0.6); this.rate[i] += (this.asked[i] / dt - this.rate[i]) * q; this.asked[i] = 0; }
    if (this.holes !== this.g.craters.ver) { if (this.holes >= 0) this.wipe(); this.holes = this.g.craters.ver; }
  }
  /** May this shot leave one? Everybody's shots have the same chance, so a full house throws as many as the screen can show and nobody goes without. */
  private may(x: number, y: number, c: Case): boolean {
    const e = this.eye, near = !this.fp || (x - e.x) ** 2 + (y - e.y) ** 2 < e.r * e.r, i = c >= Case.Flak ? 2 : near ? 1 : 0; this.asked[i]++; const r = this.rate[i]; return r <= RATE[i] || cosmeticRandom() < RATE[i] / r;
  }
  /** A troop or vehicle fired. */
  unit(u: Unit, v: FpSfxName) {
    const c = BRASS[v]; if (c === undefined || u.garrison || !this.g.map.terrain || (this.fp && this.eye.hand === u) || !this.may(u.x, u.y, c)) return;
    let ox = 0, oy = 0; const K = SCALE.sprite; if (!u.manual && !u.data.vehicle && u.squad.units.length > 1) { const q = u.squad.center; ox = Math.max(-14, Math.min(14, (u.x - q.x) * 0.6)); oy = Math.max(-14, Math.min(14, (u.y - q.y) * 0.6)); } // (TROOP.room in render/topArt.ts)
    this.throw(c, UNIT[u.data.id] ?? TROOP, u.x, u.y, u.manual?.aim ?? u.netAim ?? u.aimed, u.x + ox * K, u.y + 14 + (oy - (u.data.vehicle ? 8 : 6)) * K);
  }
  /** A tower fired: one case for every barrel. */
  tower(t: Tower, v: FpSfxName, second = false) {
    const c = BRASS[v], p = second ? (t.data.id === 'unsc_destroyer' ? null : ROOF) : TOWER[t.data.id]; if (c === undefined || !p || !this.g.map.terrain) return;
    const foot = (t.data.footprint ?? 1) > 1 ? 6 : 18 - 10 * SCALE.sprite; for (let i = second ? 1 : Math.min(4, t.t.combat?.shots ?? 1); i > 0; i--) if (this.may(t.x, t.y, c)) this.throw(c, p, t.x, t.y, t.aim, t.x, t.y + foot);
  }
  private throw(c: Case, p: Port, x: number, y: number, aim: number, mx: number, my: number) {
    const q = cosmeticRandom, ca = Math.cos(aim), sa = Math.sin(aim), dx = ca * p.f - sa * p.s, dy = sa * p.f + ca * p.s, S = this.S, k = p.k * SCALE.sprite;
    this.put(c, x + dx / S, y + dy / S, p.up, x, y, aim + p.way + (q() - 0.5) * 0.7, p.v * (0.75 + q() * 0.5), p.vz * (0.8 + q() * 0.4), mx + dx * k, my + dy * k, k, this.nth++ % CASES[c].every === 0, false);
  }
  /** Out of the gun in the player's hands: `h` = how high over his feet, `way`, `v`, `vz` = as the gun on screen throws it. */
  hand(v: FpSfxName, x: number, y: number, h: number, u: { x: number; y: number }, way: number, out: number, vz: number) {
    const c = BRASS[v]; if (c === undefined || !this.g.map.terrain) return; const S = this.S, k = TROOP.k * SCALE.sprite; this.put(c, x, y, h, u.x, u.y, way, out, vz, u.x + (x - u.x) * S * k, u.y + 14 - 6 * SCALE.sprite + (y - u.y) * S * k, k, this.nth++ % CASES[c].every === 0, true);
  }
  private put(c: Case, x: number, y: number, up: number, fx: number, fy: number, way: number, v: number, vz: number, mx: number, my: number, mk: number, big: boolean, own: boolean) {
    const k = this.n++ % this.cap, q = cosmeticRandom, C = CASES[c]; this.kind[k] = c; this.x[k] = x; this.y[k] = y; this.up[k] = up; this.fx[k] = fx; this.fy[k] = fy; this.way[k] = way; this.v[k] = v; this.vz[k] = vz; this.ang[k] = q() * Math.PI * 2; this.spin[k] = C.spin * (0.6 + q() * 0.8) * Math.PI * 2 * (q() < 0.5 ? -1 : 1);
    this.at[k] = this.time; this.life[k] = C.life * (0.88 + q() * 0.24); this.mx[k] = mx; this.my[k] = my; this.k[k] = mk; this.big[k] = big ? 1 : 0; this.own[k] = own ? 1 : 0; this.wet[k] = 0;
  }
  /** On the map: does it end up in the sea (drawn at x, y)? Asked once. */
  sinks(j: number, x: number, y: number): boolean { if (!this.wet[j]) this.wet[j] = this.g.isWaterAt(x, y) ? 2 : 1; return this.wet[j] === 2; }
  /** A hole opened: what lay there is gone. */
  private wipe() {
    const S = this.S, L = this.g.craters.list; let any = false;
    for (let k = 0; k < Math.min(this.n, this.cap); k++) if (this.life[k] > 0) for (const c of L) if (Math.hypot(c.x - this.x[k], c.y - this.y[k]) * S < c.r * 1.3) { this.life[k] = 0; any = true; break; }
    if (any) this.wiped++;
  }
}
