// DESTRUCTION step 1: walls and structures made of blocks. The host decides which blocks a blast breaks and which then have nothing
// left to stand on (src/data/blocks.ts); guests only take over which blocks still stand, so everyone ends up with the same ruins.
// What follows from it (an opening you can walk through, cover that is gone, a bunker nobody can garrison) is worked out by the
// same code on every screen. Falling pieces are for show: src/render/blocksFx.ts on the map, src/fps/blocks3d.ts in first person.
import { BLAST, DOWN_AT, packUp, structDefs, turn, unpackUp, unsupported, unturn, wallLayout, type StructDef } from '../data/blocks';
import { GARITA_SEAT } from '../data/fieldworks';
import { BODY, blockDepth, coreDepth } from '../data/osmBlocks';
import { PROP_DEFS } from '../data/props';
import { gEject } from '../entities/Garrison';
import type { Tower } from '../entities/Tower';
import type { Game } from './Game';

/** One structure in play. `up[i]` = block i stands. */
export interface Struct extends StructDef {
  i: number; up: Uint8Array; hp: Float32Array; /** standing blocks */ n: number; /** destroyed: most of it is down */ down: boolean; ver: number;
  /** a second place it stands (El Morro's sentry boxes: the 2D spot and the first-person seat, map px) */ seat?: [number, number];
  /** the 2D sprites are drawn bigger than life: how much further out its blocks lie on the map */ spread: number;
}
/** Blocks that just went down, and the blast that did it (map px). */
export interface Fall { s: Struct; lost: number[]; x: number; y: number; r: number }
/** Net: [structure, standing blocks, blast x, y, radius] / [structure, standing blocks]. */
export type BlockEvent = [number, string, number, number, number];
export type BlockState = [number, string][];

const DUST: Record<string, string> = { sand: '#d9c08c', wood: '#a88658', canvas: '#b5a57a', metal: '#8d8672', tile: '#c9b9a0', concrete: '#b9b4aa', lime: '#e2d8c4', stone: '#cdbd9c' };

export class Blocks {
  readonly list: Struct[]; /** bumped whenever anything breaks (caches of what is solid) */ ver = 0; /** the same for the map's walls and shelters only (the troops' navmesh) */ walls = 0;
  /** Pieces that come down are drawn by whoever listens. */
  readonly on = new Set<(f: Fall) => void>();
  private ev: BlockEvent[] = []; private touched = false; private osm = new Map<number, Struct>(); private lastSfx = -1;
  constructor(readonly g: Game) {
    const S = this.S, seats = GARITA_SEAT[g.map.id];
    this.list = structDefs(g.map, g.envs, g.props).map((d, i): Struct => {
      const big = Math.max(d.layout.rx, d.layout.rz) / S, art = d.group === 'env' ? 48 : d.group === 'prop' ? PROP_DEFS[g.props[d.ref].kind].radius : big;
      return { ...d, i, up: new Uint8Array(d.layout.blocks.length).fill(1), hp: Float32Array.from(d.layout.blocks, (b) => b.hp), n: d.layout.blocks.length, down: false, ver: 0, seat: d.group === 'env' ? seats?.[d.ref] : undefined, spread: Math.max(1, Math.min(3, art / big)) };
    });
    for (const s of this.list) if (s.group === 'osm') this.osm.set(s.ref, s);
  }
  private get S() { return this.g.map.mpp ?? 0.05; }
  /** Metres from a blast centre (map px) to block k of s: to where it really stands, or where its drawing on the map has it, whichever is closer. */
  private reach(s: Struct, k: number, x: number, y: number) {
    const b = s.layout.blocks[k], S = this.S, [ox, oz] = turn(b.x, b.z, s.a); let d = Math.hypot(s.x + ox / S - x, s.y + oz / S - y);
    if (s.spread > 1) d = Math.min(d, Math.hypot(s.x + (ox * s.spread) / S - x, s.y + (oz * s.spread) / S - y));
    if (s.seat) d = Math.min(d, Math.hypot(s.seat[0] + ox / S - x, s.seat[1] + oz / S - y));
    return Math.hypot(Math.max(0, d * S - Math.min(b.hx, b.hz)), Math.max(0, b.y - 1) * 0.45);
  }
  /** An explosion at map px (x, y), radius r px, damage dmg: breaks blocks and brings down what they carried. Host only. */
  blast(x: number, y: number, r: number, dmg: number) {
    if (this.g.isClient || !(dmg > 0) || !(r > 0)) return;
    const S = this.S, R = Math.max(BLAST.min, Math.min(BLAST.max, r * S * BLAST.reach)), F = BLAST.base + BLAST.root * Math.sqrt(dmg);
    for (const s of this.list) {
      if (!s.n) continue; const far = (Math.hypot(s.layout.rx, s.layout.rz) * s.spread + R) / S;
      if (Math.hypot(s.x - x, s.y - y) > far && !(s.seat && Math.hypot(s.seat[0] - x, s.seat[1] - y) < far)) continue;
      const up = s.up.slice(); let hit = false;
      for (let k = 0; k < up.length; k++) { if (!up[k]) continue; const d = this.reach(s, k, x, y); if (d >= R) continue; s.hp[k] -= F * (0.25 + 0.75 * (1 - d / R)); if (s.hp[k] <= 0) { up[k] = 0; hit = true; } }
      if (!hit) continue; for (const k of unsupported(s.layout, up)) up[k] = 0;
      this.ev.push([s.i, packUp(up), Math.round(x), Math.round(y), Math.round(r)]); this.set(s, up, { x, y, r });
    }
  }
  /** Take over which blocks of s stand; `at` = the blast to show it with (absent: no show, e.g. a late joiner catching up). */
  private set(s: Struct, up: Uint8Array, at?: { x: number; y: number; r: number }) {
    const lost: number[] = []; let n = 0; for (let k = 0; k < up.length; k++) { if (up[k]) { n++; if (!s.up[k]) s.hp[k] = s.layout.blocks[k].hp; } else if (s.up[k]) { lost.push(k); s.hp[k] = 0; } }
    if (!lost.length && n === s.n) return;
    s.up = up; s.n = n; s.ver++; this.ver++; if (s.group === 'osm') this.walls++; this.touched = true; this.settle(s); this.g.losVer++;
    if (!at) { for (const f of this.on) f({ s, lost: [], x: s.x, y: s.y, r: 0 }); return; }
    if (lost.length) { this.show(s, lost); for (const f of this.on) f({ s, lost, ...at }); }
  }
  /** What a structure's state means for the game: cover, garrison, building cells. The same on every screen. */
  private settle(s: Struct) {
    const g = this.g, down = s.n < s.layout.blocks.length * DOWN_AT; if (down === s.down) return; s.down = down;
    const o = s.group === 'env' ? g.envs[s.ref] : s.group === 'prop' ? g.props[s.ref] : null; if (!o) return;
    if ('garrisoned' in o) { o.broken = down; if (down) gEject(o); } else o.gone = down;
    for (const c of o.cells) if (down) g.grid.unblock(c.c, c.r); else g.grid.block(c.c, c.r);
  }
  private show(s: Struct, lost: number[]) {
    const g = this.g, S = this.S; let x = 0, z = 0; for (const k of lost) { const [ox, oz] = turn(s.layout.blocks[k].x, s.layout.blocks[k].z, s.a); x += ox; z += oz; }
    const px = s.x + (x / lost.length / S) * s.spread, py = s.y + (z / lost.length / S) * s.spread;
    if (s.group !== 'field') g.fx({ kind: 'dust', x: px, y: py, r: Math.min(90, 22 + 5 * Math.sqrt(lost.length) + (1.2 / S)), color: DUST[s.layout.blocks[lost[0]].look], dur: 0.9 });
    if (g.time - this.lastSfx > 0.12 || g.time < this.lastSfx) { this.lastSfx = g.time; const at = s.seat ?? [px, py], wood = s.layout.blocks[lost[0]].look === 'wood'; g.noise(wood ? 'woodbreak' : lost.length >= 12 ? 'collapse' : 'rubble', at[0], at[1], { lift: 1, k: Math.min(1.2, 0.6 + lost.length * 0.04) }); }
  }
  // ------------------------------------------------------------------ what is solid
  /** How deep (m) a body at (x, y) sits in the map's walls and shelters, openings counted (<= 0 = free). */
  depth(x: number, y: number): number { return blockDepth(this.g.map, x, y, this.left); }
  private left = (ref: number, x: number, y: number): number | null => {
    const s = this.osm.get(ref); if (!s || s.n === s.layout.blocks.length) return null; // untouched: the plain outline
    const S = this.S, [lx, lz] = unturn((x - s.x) * S, (y - s.y) * S, s.a); let d = coreDepth(this.g.map.blocks![ref], x, y, S);
    for (const k of this.low(s)) { const b = s.layout.blocks[k], dx = lx - b.x, dz = lz - b.z; if (Math.abs(dx) > 2.5 || Math.abs(dz) > 2.5) continue; const [u, v] = unturn(dx, dz, b.a); d = Math.max(d, Math.min(b.hx + BODY - Math.abs(u), b.hz + BODY - Math.abs(v))); }
    return d;
  };
  private lows = new Map<Struct, { v: number; k: number[] }>();
  /** Standing blocks at body height. */
  private low(s: Struct) { let c = this.lows.get(s); if (!c || c.v !== s.ver) { const k: number[] = []; s.layout.blocks.forEach((b, i) => { if (s.up[i] && b.y - b.hy < 1.7) k.push(i); }); this.lows.set(s, (c = { v: s.ver, k })); } return c.k; }
  /** The structure standing for a prop / env of this game. */
  of(group: 'env' | 'prop' | 'field' | 'osm', ref: number) { return this.list.find((s) => s.group === group && s.ref === ref); }
  private walls3 = new WeakMap<Tower, Struct>();
  /** A player's Stone Wall crumbles with its health, which co-op players share anyway: the same blocks are missing on every screen.
   *  Asked for by whoever draws it. */
  wall(t: Tower): Struct {
    const tier = Math.min(2, t.look), layout = wallLayout(tier), n = layout.blocks.length; let s = this.walls3.get(t);
    if (!s || s.layout !== layout) { s = { kind: 'wall', group: 'tower', ref: tier, x: t.x, y: t.y, a: 0, layout, i: 1000 + (Math.round(t.x) % 97), up: new Uint8Array(n).fill(1), hp: new Float32Array(n), n, down: false, ver: 0, spread: 2.4 }; this.walls3.set(t, s); }
    s.x = t.x; s.y = t.y; const gone = t.disabled ? Math.round(n * 0.8) : Math.round((1 - t.health.frac) * 0.55 * n); if (gone === s.hp[0]) return s; s.hp[0] = gone;
    const up = new Uint8Array(n).fill(1), seed = Math.round(t.x) * 31 + Math.round(t.y); layout.blocks.map((b, i) => ({ i, k: b.y * 2.6 + (((Math.sin(seed + i * 12.9898) * 43758.5453) % 1) + 1) % 1 })).sort((p, q) => q.k - p.k).slice(0, gone).forEach((q) => { up[q.i] = 0; }); for (const k of unsupported(layout, up)) up[k] = 0;
    const lost: number[] = []; for (let k = 0; k < n; k++) if (s.up[k] && !up[k]) lost.push(k); s.up = up; s.n = up.reduce((a, b) => a + b, 0); s.ver++; if (lost.length) for (const f of this.on) f({ s, lost, x: t.x, y: t.y, r: 40 }); return s;
  }
  // ------------------------------------------------------------------ co-op + saves
  /** Host: what broke since the last snapshot. */
  drain(): BlockEvent[] { const e = this.ev; this.ev = []; return e; }
  /** Every structure that is not whole (late joiners, saves). null = nothing ever broke. */
  state(): BlockState | null { return this.touched ? this.list.filter((s) => s.n < s.layout.blocks.length).map((s) => [s.i, packUp(s.up)]) : null; }
  /** Guest: a snapshot's news. */
  apply(ev: unknown) {
    if (!Array.isArray(ev)) return;
    for (const e of ev) { if (!Array.isArray(e)) continue; const s = this.list[e[0]], up = s && unpackUp(e[1], s.layout.blocks.length); if (s && up) this.set(s, up, e.length > 4 && [e[2], e[3], e[4]].every(Number.isFinite) ? { x: e[2], y: e[3], r: e[4] } : undefined); }
  }
  /** Take over a whole state: structures it doesn't name are intact. */
  load(st: unknown) {
    const m = new Map<number, unknown>(Array.isArray(st) ? st.filter(Array.isArray).map((e) => [e[0], e[1]]) : []);
    for (const s of this.list) { const v = m.get(s.i), up = v == null ? null : unpackUp(v as string, s.layout.blocks.length); if (up || s.n < s.layout.blocks.length) this.set(s, up ?? new Uint8Array(s.layout.blocks.length).fill(1)); }
    this.ev = [];
  }
}
