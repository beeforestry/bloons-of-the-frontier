// DESTRUCTION step 1: what walls and structures are made of. Every breakable thing on the map is a list of blocks (metres, in the
// structure's own frame: x to its right, y up from its foot, z towards you). Pure data and geometry: no three.js, no DOM, no
// randomness, so the host, every guest and the unit tests build exactly the same blocks and only need to agree on which still stand.
import type { MapDef, OsmBlock } from './maps';
import { RUIN_T, inside, pavilionPosts } from './osmBlocks';
import type { PropKind } from './props';
import type { EnvKind } from '../entities/Garrison';
import { FIELDWORKS, type WorkKind } from './fieldworks';

export type BlockLook = 'lime' | 'stone' | 'concrete' | 'wood' | 'sand' | 'metal' | 'tile' | 'canvas';
/** Centre x, y, z, half sizes hx (along), hy, hz (through), turn a (three.js rotation.y), hit points, look. */
export interface Blk { x: number; y: number; z: number; hx: number; hy: number; hz: number; a: number; hp: number; look: BlockLook }
export type StructKind = 'ring' | 'pavilion' | /** the Stone Wall players build */ 'wall' | EnvKind | PropKind | WorkKind;
export interface Layout {
  blocks: Blk[];
  /** what each block rests on / leans against (indices) */ below: number[][]; side: number[][];
  /** how many blocks sideways from something that rests on the ground a block can still be carried */ span: number;
  /** half extents of the whole thing (m) and its height */ rx: number; rz: number; h: number;
}
/** One breakable structure as placed on a map: centre in map px, turn in radians, `ref` = index in its own list. */
export interface StructDef { kind: StructKind; group: 'osm' | 'env' | 'prop' | 'field' | 'tower'; ref: number; x: number; y: number; a: number; layout: Layout }

/** Hit points of one block, and how far sideways it is carried when what is under it goes. */
export const BLOCK_HP: Record<string, number> = { ruin: 45, magazine: 70, post: 50, roof: 30, bunker: 110, watchtower: 22, ruins: 45, garita: 60, sandbags: 26, crate: 12, barrel: 10, tent: 8, barrier: 55, palisade: 14, well: 45 };
/** Below this share of standing blocks a structure counts as destroyed (no cover, no garrison, cells free again). */
export const DOWN_AT = 0.45;
/** Blast: strength = base + root * sqrt(damage); radius (m) = blast radius * reach, within these limits. */
export const BLAST = { base: 14, root: 5.2, reach: 0.62, min: 1.2, max: 14 } as const;

type P2 = [number, number];
const cosSin = (a: number): P2 => [Math.cos(a), Math.sin(a)];
/** Local (x, z) of a structure turned by `a` → offsets along the world's x, z (the same turn as three.js rotation.y). */
export function turn(x: number, z: number, a: number): P2 { const [c, s] = cosSin(a); return [x * c + z * s, -x * s + z * c]; }
/** World offsets → local. */
export function unturn(x: number, z: number, a: number): P2 { return turn(x, z, -a); }

/** Do two block footprints touch (grown by `pad`)? Separating axes over both boxes. */
function touch(p: Blk, q: Blk, pad: number) {
  const dx = q.x - p.x, dz = q.z - p.z, ax: P2[] = [];
  for (const b of [p, q]) { const [c, s] = cosSin(b.a); ax.push([c, -s], [s, c]); }
  const ext = (b: Blk, u: P2) => { const [c, s] = cosSin(b.a); return b.hx * Math.abs(c * u[0] - s * u[1]) + b.hz * Math.abs(s * u[0] + c * u[1]); };
  return ax.every((u) => Math.abs(dx * u[0] + dz * u[1]) < ext(p, u) + ext(q, u) + pad);
}
/** Lay the blocks out: who rests on whom, how far the whole thing needs to carry when it is intact (plus `spare` blocks). */
function build(blocks: Blk[], spare: number, /** a sloped roof steps up from cell to cell by up to this much (m) */ step = 0): Layout {
  const slack = step ? 0.4 : 0.1;
  const n = blocks.length, below: number[][] = [], side: number[][] = [];
  for (let i = 0; i < n; i++) {
    const b = blocks[i], lo = b.y - b.hy, bl: number[] = [], sd: number[] = [];
    for (let j = 0; j < n; j++) {
      if (j === i) continue; const q = blocks[j], top = q.y + q.hy, r = b.hx + b.hz + q.hx + q.hz + 0.2;
      if (Math.abs(q.x - b.x) > r || Math.abs(q.z - b.z) > r) continue;
      if (q.y < b.y - 0.02 && Math.abs(top - lo) <= slack + 0.02 && touch(b, q, -0.03)) bl.push(j);
      else if (q.look === b.look && Math.min(top, b.y + b.hy) - Math.max(q.y - q.hy, lo) > (step ? -step : 0.05) && touch(b, q, 0.08)) sd.push(j);
    }
    below.push(bl); side.push(sd);
  }
  let rx = 0, rz = 0, h = 0; for (const b of blocks) { const r = Math.max(b.hx, b.hz); rx = Math.max(rx, Math.abs(b.x) + r); rz = Math.max(rz, Math.abs(b.z) + r); h = Math.max(h, b.y + b.hy); }
  const L: Layout = { blocks, below, side, span: 99, rx, rz, h }, cost = carry(L, new Uint8Array(n).fill(1));
  let m = 0; for (const c of cost) if (c < 99) m = Math.max(m, c); L.span = m + spare; return L;
}
/** Is a block standing on the ground itself? */
export const footed = (b: Blk) => b.y - b.hy <= 0.16;
/** For every standing block, how many blocks sideways it is from something that stands on the ground (99 = nothing carries it). */
export function carry(L: Layout, up: Uint8Array): Uint8Array {
  const n = L.blocks.length, cost = new Uint8Array(n).fill(99), Q: number[] = [];
  const on: number[][] = Array.from({ length: n }, () => []); for (let i = 0; i < n; i++) for (const j of L.below[i]) on[j].push(i);
  for (let i = 0; i < n; i++) if (up[i] && footed(L.blocks[i])) { cost[i] = 0; Q.push(i); }
  for (let c = 0; c < 98 && Q.length; c++) { // level by level: upwards is free, sideways costs one
    for (let k = 0; k < Q.length; k++) for (const j of on[Q[k]]) if (up[j] && cost[j] > c) { cost[j] = c; Q.push(j); }
    const next: number[] = []; for (const i of Q) for (const j of L.side[i]) if (up[j] && cost[j] > c + 1) { cost[j] = c + 1; next.push(j); }
    Q.length = 0; Q.push(...next);
  }
  return cost;
}
/** The blocks nothing holds up any more. */
export function unsupported(L: Layout, up: Uint8Array): number[] { const c = carry(L, up), out: number[] = []; for (let i = 0; i < up.length; i++) if (up[i] && c[i] > L.span) out.push(i); return out; }

const box = (x: number, y0: number, z: number, w: number, h: number, d: number, a: number, hp: number, look: BlockLook): Blk => ({ x, y: y0 + h / 2, z, hx: w / 2, hy: h / 2, hz: d / 2, a, hp, look });
/** A straight wall of cols x rows blocks centred on (x, z), `a` = its turn. */
function wall(x: number, z: number, a: number, len: number, h: number, d: number, cols: number, rows: number, hp: number, look: BlockLook, y0 = 0): Blk[] {
  const out: Blk[] = [], w = len / cols;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const [ox, oz] = turn((c + 0.5) * w - len / 2, 0, a); out.push(box(x + ox, y0 + (r * h) / rows, z + oz, w, h / rows, d, a, hp, look)); }
  return out;
}

/** The masonry ring of a ruin / the wall round the powder magazine. Heights follow the drawn wall: full at the corners, worn between. */
function ringBlocks(o: P2[], H: number, worn: boolean, hp: number): Blk[] {
  const out: Blk[] = [], n = o.length, corner = o.filter((p, i) => { const a = o[(i + n - 1) % n], b = o[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]]; return Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1) > 0.7; });
  for (let i = 0; i < n; i++) {
    const p = o[i], q = o[(i + 1) % n], ln = Math.hypot(q[0] - p[0], q[1] - p[1]); if (ln < 0.3) continue;
    const tx = (q[0] - p[0]) / ln, tz = (q[1] - p[1]) / ln; let nx = -tz, nz = tx; if (!inside((p[0] + q[0]) / 2 + nx * 0.05, (p[1] + q[1]) / 2 + nz * 0.05, o)) { nx = -nx; nz = -nz; }
    const cols = Math.max(1, Math.round(ln / 1.15)), w = ln / cols, a = Math.atan2(-tz, tx);
    for (let c = 0; c < cols; c++) {
      const s = (c + 0.5) * w, x = p[0] + tx * s + (nx * RUIN_T) / 2, z = p[1] + tz * s + (nz * RUIN_T) / 2; let near = 9; for (const k of corner) near = Math.min(near, Math.hypot(x - k[0], z - k[1]));
      const h = worn ? H * (0.7 + 0.3 * Math.max(0, 1 - near / 2.4)) : H, rows = Math.max(1, Math.round(h / 0.62));
      for (let r = 0; r < rows; r++) out.push(box(x, (r * h) / rows, z, w, h / rows, RUIN_T, a, hp, 'lime'));
    }
  }
  return out;
}
/** Centre (map px) and turn of an OSM block: the same frame the first-person builders use. */
function osmFrame(b: OsmBlock, S: number) { const cx = (b.rect[0][0] + b.rect[2][0]) / 2, cy = (b.rect[0][1] + b.rect[2][1]) / 2; return { cx, cy, loc: (p: P2): P2 => [(p[0] - cx) * S, (p[1] - cy) * S] }; }
/** Park shelter: posts, and a hipped roof in cells that hang together and lean on the posts that still stand. */
function pavilionBlocks(b: OsmBlock, S: number): Blk[] {
  const { loc } = osmFrame(b, S), r = b.rect.map((p) => loc(p as P2)), out: Blk[] = [];
  const lu = Math.hypot(r[1][0] - r[0][0], r[1][1] - r[0][1]), lv = Math.hypot(r[2][0] - r[1][0], r[2][1] - r[1][1]), ux = (r[1][0] - r[0][0]) / lu, uz = (r[1][1] - r[0][1]) / lu, vx = (r[2][0] - r[1][0]) / lv, vz = (r[2][1] - r[1][1]) / lv, a = Math.atan2(-uz, ux);
  for (const p of pavilionPosts(b, S)) { const [x, z] = loc(p); for (let k = 0; k < 2; k++) out.push(box(x, (k * b.h) / 2, z, 0.34, b.h / 2, 0.34, a, BLOCK_HP.post, 'concrete')); }
  const cell = Math.max(lu, lv) > 14 ? 2.6 : 1.7, nu = Math.max(2, Math.round(lu / cell)), nv = Math.max(2, Math.round(lv / cell)), rise = b.roof ?? 1.6, half = Math.min(lu, lv) / 2;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
    const du = ((i + 0.5) / nu - 0.5) * lu, dv = ((j + 0.5) / nv - 0.5) * lv, inn = Math.min(lu / 2 - Math.abs(du), lv / 2 - Math.abs(dv));
    out.push(box(ux * du + vx * dv, b.h + Math.max(0, (rise * inn) / half - 0.35), uz * du + vz * dv, lu / nu, 0.5, lv / nv, a, BLOCK_HP.roof, 'tile'));
  }
  return out;
}
/** El Morro's sentry box: a drum in eight staves and a dome in four. */
function garitaBlocks(): Blk[] {
  const out: Blk[] = [], hp = BLOCK_HP.garita;
  for (let r = 0; r < 4; r++) for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4, [x, z] = [Math.sin(t) * 0.84, Math.cos(t) * 0.84]; out.push(box(x, r * 0.65, z, 0.8, 0.65, 0.42, t, hp, 'stone')); }
  for (let i = 0; i < 4; i++) { const t = (i * Math.PI) / 2 + Math.PI / 4; out.push(box(Math.sin(t) * 0.5, 2.6, Math.cos(t) * 0.5, 1.05, 0.95, 0.75, t, hp, 'stone')); }
  return out;
}
function envBlocks(k: EnvKind): Blk[] {
  if (k === 'garita') return garitaBlocks();
  if (k === 'bunker') { const out: Blk[] = [], hp = BLOCK_HP.bunker;
    for (let i = 0; i < 8; i++) { const t = (i * Math.PI) / 4; out.push(...wall(Math.sin(t) * 2.2, Math.cos(t) * 2.2, t, 2.04, 1.98, 0.62, 2, 3, hp, 'concrete')); }
    for (let i = 0; i < 9; i++) { const x = (i % 3) - 1, z = Math.floor(i / 3) - 1; if (x && z) out.push(box(x * 1.62, 1.98, z * 1.62, 1.5, 0.44, 1.5, 0, hp, 'concrete')); else out.push(box(x * 1.85, 1.98, z * 1.85, 1.86, 0.44, 1.86, 0, hp, 'concrete')); }
    out.push(box(-2.4, 0, -1.9, 1.8, 0.95, 1.5, 0.5, hp, 'concrete')); return out; }
  if (k === 'watchtower') { const out: Blk[] = [], hp = BLOCK_HP.watchtower;
    for (const x of [-1, 1]) for (const z of [-1, 1]) { for (let r = 0; r < 3; r++) out.push(box(x, r * 1.31, z, 0.26, 1.31, 0.26, 0, hp, 'wood')); out.push(box(x * 0.65, 3.92, z * 0.65, 1.3, 0.16, 1.3, 0, hp, 'wood'), box(x * 0.65, 4.08, z * 0.65, 1.3, 0.9, 1.3, 0, hp, 'wood'), box(x * 0.72, 4.98, z * 0.72, 1.45, 1.55, 1.45, 0, hp, 'wood')); }
    return out; }
  const hp = BLOCK_HP.ruins;
  return [...wall(0, -1.4, 0, 3.4, 2.2, 0.5, 4, 4, hp, 'stone'), ...wall(-1.5, -0.1, Math.PI / 2, 2.6, 1.4, 0.5, 3, 3, hp, 'stone'), ...wall(1.0, 1.2, 0.2, 1.4, 1.0, 0.5, 2, 2, hp, 'stone')];
}
function propBlocks(k: PropKind): Blk[] {
  const H = BLOCK_HP;
  if (k === 'sandbags') { const t = Math.PI / 2.5; return [...wall(0, -0.95, 0, 2.6, 0.9, 0.8, 5, 3, H.sandbags, 'sand'), ...wall(-1.35, 0.15, t, 2.4, 0.9, 0.8, 4, 3, H.sandbags, 'sand'), ...wall(1.35, 0.15, -t, 2.4, 0.9, 0.8, 4, 3, H.sandbags, 'sand')]; }
  if (k === 'supply') return [box(-0.65, 0, -0.3, 1.05, 0.62, 0.6, 0.1, H.crate, 'wood'), box(0.55, 0, -0.4, 1.05, 0.62, 0.6, -0.08, H.crate, 'wood'), box(-0.6, 0.62, -0.28, 0.75, 0.2, 0.42, 0.1, H.crate, 'metal'), box(0.55, 0.62, -0.4, 0.42, 0.2, 0.3, 0, H.crate, 'metal'), box(1.45, 0, 0.55, 0.6, 0.9, 0.6, 0, H.barrel, 'metal'), box(-1.35, 0, 0.8, 0.6, 0.9, 0.6, 0, H.barrel, 'metal'), box(0.5, 0, 0.8, 0.8, 0.47, 0.3, 0, H.crate, 'metal')];
  if (k === 'fuel') return [...([[-0.62, -0.62], [0.62, -0.62], [-0.62, 0.62], [0.62, 0.62]] as P2[]).map(([x, z]) => box(x, 0, z, 0.6, 0.9, 0.6, 0, H.barrel, 'metal')), box(1.45, 0, 0.1, 0.36, 0.47, 0.36, 0, H.crate, 'metal'), box(1.45, 0, -0.35, 0.36, 0.47, 0.36, 0, H.crate, 'metal')];
  if (k === 'barrier') return [...wall(-1.05, 0, 0.12, 2, 0.98, 0.7, 3, 2, H.barrier, 'concrete'), ...wall(1.05, 0, -0.12, 2, 0.98, 0.7, 3, 2, H.barrier, 'concrete')];
  const out: Blk[] = []; for (const x of [-1, 1]) for (const z of [-1, 0, 1]) out.push(box(x * 0.75, 0, z * 1.15, 1.5, 1.1, 1.15, 0, H.tent, 'canvas'), box(x * 0.4, 1.1, z * 1.15, 0.8, 0.9, 1.15, 0, H.tent, 'canvas')); return out;
}
function workBlocks(k: WorkKind, s: number): Blk[] {
  const H = BLOCK_HP; if (k === 'sentry') return garitaBlocks();
  if (k === 'bagwall') return wall(0, 0, 0, s, 0.32 * s, 0.48 * s, 4, 3, H.sandbags, 'sand');
  if (k === 'palisade') return wall(0, 0, 0, 5.2, 2.6, 0.5, 8, 3, H.palisade, 'wood');
  if (k === 'lookout') { const out: Blk[] = [], hp = H.watchtower; // measured in src/fps/towers.ts: a cabin on four legs (its floor at 3.5 m) and the stairs up to its door
    for (const x of [-1.25, 1.25]) for (const z of [-2.3, 0.1]) for (let r = 0; r < 3; r++) out.push(box(x, r * 1.14, z, 0.4, 1.14, 0.4, 0, hp, 'wood'));
    for (const x of [-0.72, 0.72]) for (const z of [-1.8, -0.4]) out.push(box(x, 3.42, z, 1.44, 1.28, 1.4, 0, hp, 'wood'), box(x, 4.7, z, 1.44, 1.8, 1.4, 0, hp, 'wood'));
    for (let r = 0; r < 3; r++) out.push(box(0.73, 0, 2.42 - r * 0.87, 1.44, [1.15, 2.3, 3.4][r], 0.87, 0, hp, 'wood')); return out; }
  if (k === 'keg') return [box(0, 0, 0, 0.74 * s, 0.87 * s, 0.74 * s, 0, H.barrel, 'wood')];
  if (k === 'kegs') return [-1, 1].map((i) => box(0.265 * s + i * 1.05 * s, 0, -1.56 * s, 1.05 * s, 0.91 * s, 0.76 * s, 0, H.barrel, 'wood'));
  if (k === 'crate') return [box(0, 0, 0, 0.54 * s, 0.46 * s, 1.16 * s, 0, H.crate, 'wood')];
  const out: Blk[] = []; for (let i = 0; i < 6; i++) { const t = (i * Math.PI) / 3; out.push(box(Math.sin(t) * 0.24 * s, 0, Math.cos(t) * 0.24 * s, 0.3 * s, 0.32 * s, 0.13 * s, t, H.well, 'stone')); } // well: stone ring, two posts, a little roof
  for (const x of [-1, 1]) out.push(box(x * 0.24 * s, 0.32 * s, 0, 0.08 * s, 0.33 * s, 0.1 * s, 0, H.palisade, 'wood'), box(x * 0.15 * s, 0.65 * s, 0, 0.3 * s, 0.34 * s, 0.6 * s, 0, H.palisade, 'wood')); return out;
}

/** The turn first person gives each prop / structure (src/fps/Possess.ts places them with the same numbers). */
export const propTurn = (kind: PropKind, flip: boolean) => (kind === 'tent' ? 0.5 : 0.25) + (flip ? Math.PI : 0);
export const envTurn = (x: number, y: number) => ((x * 13 + y * 7) % 628) / 100;
const memo = new Map<string, Layout>();
const once = (k: string, f: () => Layout) => { let l = memo.get(k); if (!l) memo.set(k, (l = f())); return l; };
export const envLayout = (k: EnvKind) => once('env:' + k, () => build(envBlocks(k), 1));
export const propLayout = (k: PropKind) => once('prop:' + k, () => build(propBlocks(k), k === 'barrier' ? 0 : 1));
/** The OSM walls and shelters of a map (the fort's own walls, the battery and the magazine's core stay solid). */
export function osmLayouts(m: MapDef): (Layout | null)[] {
  const S = m.mpp ?? 0.05;
  return (m.blocks ?? []).map((b) => (b.kind === 'pavilion' ? once('osm:' + b.id, () => build(pavilionBlocks(b, S), 1, 2)) : b.kind !== 'ruin' && b.kind !== 'magazine' ? null
    : once('osm:' + b.id, () => build(ringBlocks((b.poly as P2[]).map(osmFrame(b, S).loc), b.kind === 'ruin' ? b.h : b.wall ?? 2.6, b.kind === 'ruin', b.kind === 'ruin' ? BLOCK_HP.ruin : BLOCK_HP.magazine), 1))));
}
/** The players' Stone Wall by its look tier (0..2): four sides, battlements, and a keep on the last one. */
export const wallLayout = (tier: number) => once('wall:' + tier, () => { const h = 0.9 + 0.25 * tier + (tier ? 0.25 : 0), hp = 1; return build([
  ...[-0.8, 0.8].flatMap((z) => wall(0, z, 0, 2.2, h, 0.34, 5, tier ? 4 : 3, hp, 'stone')), ...[-0.95, 0.95].flatMap((x) => wall(x, 0, Math.PI / 2, 1.26, h - (tier ? 0.25 : 0), 0.34, 3, 3, hp, 'stone')), ...(tier > 1 ? [0, 1, 2].map((r) => box(-0.2, r * 0.68, 0, 0.95, 0.68, 0.95, 0, hp, 'stone' as const)) : [])], 1); });
/** Everything breakable on a map in a fixed order (host and guests number structures the same way). */
export function structDefs(m: MapDef, envs: readonly { kind: EnvKind; x: number; y: number }[], props: readonly { kind: PropKind; x: number; y: number; flip: boolean }[]): StructDef[] {
  const S = m.mpp ?? 0.05, out: StructDef[] = [];
  osmLayouts(m).forEach((layout, i) => { if (!layout) return; const b = m.blocks![i], f = osmFrame(b, S); out.push({ kind: b.kind === 'pavilion' ? 'pavilion' : 'ring', group: 'osm', ref: i, x: f.cx, y: f.cy, a: 0, layout }); });
  envs.forEach((e, ref) => out.push({ kind: e.kind, group: 'env', ref, x: e.x, y: e.y, a: e.kind === 'garita' ? 0 : envTurn(e.x, e.y), layout: envLayout(e.kind) }));
  props.forEach((p, ref) => out.push({ kind: p.kind, group: 'prop', ref, x: p.x, y: p.y, a: propTurn(p.kind, p.flip), layout: propLayout(p.kind) }));
  (FIELDWORKS[m.id] ?? []).forEach((w, ref) => out.push({ kind: w.kind, group: 'field', ref, x: w.x, y: w.y, a: w.a, layout: once(`work:${w.kind}:${w.s}`, () => build(workBlocks(w.kind, w.s), 1)) }));
  return out;
}

/** Which blocks stand, as a short text (6 blocks a letter) for snapshots and saves. */
const AZ = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function packUp(up: Uint8Array): string { let s = ''; for (let i = 0; i < up.length; i += 6) { let v = 0; for (let k = 0; k < 6; k++) if (up[i + k]) v |= 1 << k; s += AZ[v]; } return s; }
export function unpackUp(s: string, n: number): Uint8Array | null { if (typeof s !== 'string' || s.length !== Math.ceil(n / 6)) return null; const up = new Uint8Array(n); for (let i = 0; i < n; i++) { const v = AZ.indexOf(s[(i / 6) | 0]); if (v < 0) return null; up[i] = (v >> i % 6) & 1; } return up; }
