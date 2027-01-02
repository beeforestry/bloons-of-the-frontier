// DESTRUCTION step 1 in first person: walls and structures come apart block by block. Nothing changes until something is hit; then
// every triangle of the drawn model is given to the block it belongs to (src/data/blocks.ts), the triangles of blocks that are gone
// are left out, rough stone shows where the wall broke, rubble lies at its foot, and what just fell tumbles as rigid bodies in Jolt
// (src/fps/physics.ts; simple bounces where Jolt isn't loaded: phones, low quality). Which blocks stand is the host's word
// (src/game/blocks.ts), so everybody walks through the same opening; the flying pieces are each screen's own.
// Nothing of this may stall a frame: each model is cut into its blocks ahead of time, the closest first, a few ms a frame while nothing
// else is going on, and what a hit sets off (pieces, opening, rubble, colliders) is spread over the next frames (slices.ts).
// Loaded on demand, in its own chunk.
import * as THREE from 'three';
import { turn, unturn, type Blk, type BlockLook, type Layout } from '../data/blocks';
import type { Fall, Struct } from '../game/blocks';
import type { Game } from '../game/Game';
import type { Tower } from '../entities/Tower';
import type { Occluders } from './occlusion';
import type { Body, FpPhysics } from './physics';
import type { FarShadow } from './farShadow';
import { antiTileQuality } from './antiTile';
import type { Gathered } from './gather';
import { Kit, L, lin, noise2, rng, type Skin } from './parkKit';
import { finerSteps, slice, type Steps } from './slices';

const LIME = lin(0xe4ddcf), STONE = lin(0xcdbf9f), SACK = lin(0xe9dcc0), OLIVE = lin(0x5d6644), CANVAS = lin(0x8b8560), GREEN = lin(0x4f7a5a);
/** What the inside of each kind of block, and its rubble, is made of. */
const SKIN: Record<BlockLook, Skin> = {
  lime: { a: L.rubble, b: L.lime, w: 0.93, c: LIME, ao: 0.95 }, stone: { a: L.rubble, b: L.lime, w: 0.8, c: STONE, ao: 0.95 }, concrete: { a: L.concrete, b: L.concrete, w: 1, c: [1, 1, 1], ao: 0.95 }, wood: { a: L.wood, b: L.wood, w: 1, c: [1, 1, 1], ao: 0.9 },
  sand: { a: L.sand, b: L.sand, w: 0, c: SACK, ao: 0.95 }, metal: { a: L.rust, b: L.paint, w: 0.35, c: OLIVE, ao: 0.95 }, tile: { a: L.rust, b: L.sheet, w: 0.16, c: GREEN, ao: 0.95 }, canvas: { a: L.paint, b: L.paint, w: 0, c: CANVAS, ao: 0.95 },
};
const DUST: Record<BlockLook, number> = { lime: 0xe4dac6, stone: 0xd2c3a2, concrete: 0xbdb8ae, wood: 0xa8906c, sand: 0xdcc692, metal: 0x8f8a78, tile: 0xc9c0ae, canvas: 0xb3a983 };
/** Solid enough inside to show a core where it broke. */
const CORE = new Set<BlockLook>(['lime', 'stone', 'concrete']);
const GRAV = 15.5;

interface Part { mesh: THREE.Mesh; /** the model's own geometry when it was cut */ src: THREE.BufferGeometry; geo: THREE.BufferGeometry; /** triangles sorted by block: block i has by[from[i]] .. by[from[i + 1] - 1] */ by: Uint32Array; from: Uint32Array; tri: Int16Array; ix: Uint32Array; groups: { start: number; count: number; materialIndex?: number }[] }
interface Inst { mesh: THREE.InstancedMesh; tri: Int16Array; was: Float32Array | null }
/** A model handed out to its blocks, ready for the first hit. */
interface Ready { parts: Part[]; inst: Inst[]; bytes: number }
interface View { s: Struct; root: THREE.Object3D; /** layout metres → world */ m: THREE.Matrix4; inv: THREE.Matrix4; /** 'wall' = part of the world's walls (shots, sight, debris), 'bump' = only bumped into, '' = the game's own rule */ solid: 'wall' | 'bump' | ''; parts: Part[] | null; inst: Inst[]; ver: number; core: THREE.Mesh | null; box: THREE.Mesh | null; down?: () => void; /** being cut / cut, not hit yet */ cutting?: Steps<Ready>; ready?: Ready; /** its ruins are being put up */ busy?: boolean; dead?: boolean }
interface Chunk { o: THREE.Group; body: Body | null; v: THREE.Vector3; w: THREE.Vector3; half: number; t: number; life: number }
interface Puff { s: THREE.Sprite; v: THREE.Vector3; r: number; t: number; life: number }
export interface Blocks3dStats { views: number; opened: number; chunks: number; bodies: number; peak: number; rebuilds: number; /** longest turn in one frame */ ms: number; /** structures cut ahead of time, hits that came before that, memory they hold (bytes) */ ready: number; late: number; bytes: number }
/** Milliseconds a frame: cutting ahead, cutting what was just hit, showing a collapse; how far ahead (m) and how much memory for it. */
const PACE = { full: { ahead: 2, now: 7, show: 5, far: 90, bytes: 32e6 }, light: { ahead: 1.5, now: 6, show: 4, far: 45, bytes: 8e6 } };

const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();

/** Which block a point of the layout belongs to: the closest within `far` m, or -1. */
export function owner(layout: Layout, far = 0.55): (x: number, y: number, z: number) => number {
  const cell = 1.6, grid = new Map<string, number[]>(); layout.blocks.forEach((b, i) => { const r = Math.hypot(b.hx, b.hz) + far; for (let u = Math.floor((b.x - r) / cell); u <= Math.floor((b.x + r) / cell); u++) for (let v = Math.floor((b.z - r) / cell); v <= Math.floor((b.z + r) / cell); v++) { const k = u + ',' + v, l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); } });
  return (x, y, z) => {
    let best = -1, bd = far, bc = 1e9; for (const i of grid.get(Math.floor(x / cell) + ',' + Math.floor(z / cell)) ?? []) {
      const b = layout.blocks[i], [lx, lz] = unturn(x - b.x, z - b.z, b.a), dx = Math.max(0, Math.abs(lx) - b.hx), dy = Math.max(0, Math.abs(y - b.y) - b.hy), dz = Math.max(0, Math.abs(lz) - b.hz), d = Math.hypot(dx, dy, dz); if (d > bd + 1e-6) continue;
      const c = Math.hypot(lx / b.hx, (y - b.y) / b.hy, lz / b.hz); if (d < bd - 1e-6 || c < bc) { best = i; bd = d; bc = c; }
    } return best;
  };
}

export class Blocks3d {
  readonly stats: Blocks3dStats = { views: 0, opened: 0, chunks: 0, bodies: 0, peak: 0, rebuilds: 0, ms: 0, ready: 0, late: 0, bytes: 0 };
  private views = new Map<Struct, View>(); private rubble = new Map<Struct, THREE.Mesh>(); private falls: (Fall & { at: number })[] = []; private chunks: Chunk[] = []; private puffs: Puff[] = []; private holder = new THREE.Group(); private group = new THREE.Group(); private jobs: Steps[] = []; private next: View | null = null; private rest = new THREE.Vector3(1e9, 0, 0); private nap = 0;
  private readonly S: number; private readonly most: number; private readonly q = antiTileQuality(); private puffTex: THREE.Texture | null = null; private stones = new Map<string, THREE.BufferGeometry>(); private fades: { o: THREE.Object3D; t: number }[] = [];
  private listen = (f: Fall) => { if (f.s.group === 'tower' && !this.views.has(f.s)) return; if (this.falls.length < 60) this.falls.push({ ...f, at: performance.now() }); };
  constructor(private g: Game, private scene: THREE.Scene, private w: { occl: Occluders; bump: Occluders; phys: () => FpPhysics | null; far: () => FarShadow | null; ground: (px: number, py: number) => number; eye: () => THREE.Vector3 }, readonly light: boolean) {
    this.S = g.map.mpp ?? 0.05; this.most = light ? 12 : 64; this.group.name = 'blocks3d'; scene.add(this.group); g.blocks.on.add(this.listen); this.warm();
  }
  /** Never drawn: has the stone and dust shaders built behind the deploy curtain with the rest, and keeps them. */
  private warm() { const k = new Kit(1); k.skin = SKIN.stone; k.stone([0, 0, 0], 1, 1, 1, 0, rng(1)); const o = new THREE.Group(), s = new THREE.Sprite(this.dust('stone') ?? undefined); o.add(k.mesh(this.q, 'blocks_warm'), s); o.visible = false; this.group.add(o); }
  dispose() { this.jobs = []; this.next = null; for (const v of this.views.values()) v.dead = true; this.g.blocks.on.delete(this.listen); const ph = this.w.phys(); for (const c of this.chunks) if (c.body) ph?.remove(c.body); this.chunks = []; this.scene.remove(this.group); for (const g of this.stones.values()) g.dispose(); this.puffTex?.dispose(); }

  /** Tell which drawn model stands for a structure. `base` = height of its foot (m). */
  adopt(s: Struct | undefined, root: THREE.Object3D, o: { base: number; at?: [number, number]; solid: View['solid']; fit?: boolean; down?: () => void }) {
    if (!s || this.views.get(s)?.root === root) return; root.updateMatrixWorld(true); const m = new THREE.Matrix4();
    if (s.group === 'tower') m.copy(root.matrixWorld); else { const [x, z] = o.at ?? [s.x * this.S, s.y * this.S]; m.makeRotationY(s.a).setPosition(x, o.base, z); }
    if (o.fit) { // a model whose origin is not in its middle, or whose size was only measured roughly: lay the blocks over what is drawn
      const inv = m.clone().invert(), bb = new THREE.Box3(), lb = new THREE.Box3(); root.traverse((c) => { const k = c as THREE.Mesh; if (!k.isMesh) return; if (!k.geometry.boundingBox) k.geometry.computeBoundingBox(); _m.multiplyMatrices(inv, k.matrixWorld); bb.union(k.geometry.boundingBox!.clone().applyMatrix4(_m)); });
      for (const b of s.layout.blocks) for (const u of [-1, 1]) for (const v of [-1, 1]) { const [x, z] = turn(u * b.hx, v * b.hz, b.a); lb.expandByPoint(_v.set(b.x + x, b.y - b.hy, b.z + z)); lb.expandByPoint(_v.set(b.x + x, b.y + b.hy, b.z + z)); }
      if (!bb.isEmpty()) { const p = bb.getSize(new THREE.Vector3()), l = lb.getSize(new THREE.Vector3()), y0 = Math.max(bb.min.y, -0.3), kx = p.x / l.x, kz = p.z / l.z, ky = (bb.max.y - y0) / l.y; m.multiply(new THREE.Matrix4().compose(_v.set(bb.min.x - lb.min.x * kx, y0 - lb.min.y * ky, bb.min.z - lb.min.z * kz), _q.identity(), _s.set(kx, ky, kz))); }
    }
    const v: View = { s, root, m, inv: m.clone().invert(), solid: o.solid, parts: null, inst: [], ver: 0, core: null, box: null, down: o.down }; this.drop(s); this.views.set(s, v); this.stats.views = this.views.size;
  }
  private drop(s: Struct) { const v = this.views.get(s); if (!v) return; v.dead = true; this.forget(v); if (this.next === v) this.next = null; this.views.delete(s); if (v.core) { this.group.remove(v.core); v.core.geometry.dispose(); } this.unbox(v); }
  /** A player's Stone Wall, asked for every frame it is drawn. */
  wall(t: Tower, root: THREE.Object3D) { const s = this.g.blocks.wall(t); if (s.ver || this.views.has(s)) this.adopt(s, root, { base: root.position.y, solid: '' }); }

  /** The meshes of a model; of an LOD only the near version, which is the one that comes apart. */
  private meshes(root: THREE.Object3D): THREE.Mesh[] {
    const out: THREE.Mesh[] = [], go = (o: THREE.Object3D) => { const m = o as THREE.Mesh, lod = o as THREE.LOD; if (m.isMesh && m.geometry?.getAttribute('position')) out.push(m); for (const c of o.children) if (!lod.isLOD || !lod.levels.some((l, i) => i && l.object === c)) go(c); }; go(root); return out;
  }
  /** Hand every triangle to a block. Changes nothing that is drawn. */
  private *cut(v: View): Steps<Ready> {
    const lay = v.s.layout, own = owner(lay), size = lay.blocks.map((b) => Math.max(b.hx, b.hy) * 2).sort((a, b) => a - b)[lay.blocks.length >> 1], lim = Math.max(0.4, Math.min(1.2, size * 0.8)), rag = Math.min(1, size), R: Ready = { parts: [], inst: [], bytes: 0 };
    v.root.updateMatrixWorld(true);
    for (const mesh of this.meshes(v.root)) {
      yield; const m = new THREE.Matrix4().multiplyMatrices(v.inv, mesh.matrixWorld), im = mesh as THREE.InstancedMesh, src = mesh.geometry;
      if (im.isInstancedMesh) { const tri = new Int16Array(im.count), k = new THREE.Matrix4(), p = new THREE.Vector3(); for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, k); p.setFromMatrixPosition(k.premultiply(m)); tri[i] = own(p.x, p.y, p.z); if (i % 64 === 63) yield; } R.inst.push({ mesh: im, tri, was: null }); continue; }
      if (!src.boundingSphere) src.computeBoundingSphere(); const ball = src.boundingSphere!, many = src.userData.pieces as Gathered[] | undefined, whole = !!many || ball.radius * m.getMaxScaleOnAxis() < 0.75; // a sandbag, a drum, a crate: it goes as one piece (also when it was baked together with others: gather.ts)
      const geo = whole ? src : yield* finerSteps(src, m, lim, this.light ? 14000 : 60000), pos = geo.getAttribute('position'), idx = geo.index, n = idx ? idx.count : pos.count, ix = new Uint32Array(n), tri = new Int16Array(Math.floor(n / 3));
      for (let i = 0; i < n; i++) ix[i] = idx ? idx.getX(i) : i;
      if (many) for (const q of many) { const p = q.at.clone().applyMatrix4(m); tri.fill(own(p.x, p.y, p.z), q.from, q.to); }
      else if (whole) { const p = ball.center.clone().applyMatrix4(m); tri.fill(own(p.x, p.y, p.z)); }
      else for (let t = 0; t < tri.length; t++) { _a.fromBufferAttribute(pos, ix[t * 3]); _b.fromBufferAttribute(pos, ix[t * 3 + 1]); _c.fromBufferAttribute(pos, ix[t * 3 + 2]); _v.copy(_a).add(_b).add(_c).multiplyScalar(1 / 3).applyMatrix4(m); const f = 0.3 * rag, u = noise2(_v.x * 3 + _v.z * 2, _v.y * 3, 3) - 0.5, w = noise2(_v.z * 3 - _v.x * 2, _v.y * 3, 4) - 0.5; tri[t] = own(_v.x + f * u, _v.y + f * 0.8 * w, _v.z + f * u); if (t % 256 === 255) yield; } // ragged edges, not a saw cut
      const from = new Uint32Array(lay.blocks.length + 1), by = new Uint32Array(tri.length); for (const b of tri) if (b >= 0) from[b + 1]++; for (let i = 1; i < from.length; i++) from[i] += from[i - 1]; const put = from.slice(); for (let t = 0; t < tri.length; t++) if (tri[t] >= 0) by[put[tri[t]]++] = t;
      R.bytes += ix.byteLength + tri.byteLength + by.byteLength; if (geo !== src) for (const a of Object.values(geo.attributes)) R.bytes += a.array.byteLength;
      R.parts.push({ mesh, src, geo, tri, ix, by, from, groups: geo.groups.map((g) => ({ ...g })) });
    }
    return R;
  }
  /** Is what was cut still what is drawn? */
  private fits(v: View) { const r = v.ready; if (!r) return false; const now = this.meshes(v.root); return now.length === r.parts.length + r.inst.length && r.parts.every((p) => p.mesh.geometry === p.src && now.includes(p.mesh)) && r.inst.every((q) => now.includes(q.mesh)); }
  private forget(v: View) { if (v.ready) { this.stats.bytes -= v.ready.bytes; this.stats.ready--; v.ready = undefined; } }
  /** Go on cutting v for `ms`; true once it is ready. */
  private work(v: View, ms: number): boolean { if (v.ready || v.parts) return true; const s = (v.cutting ??= this.cut(v)), end = performance.now() + ms; do { const r = s.next(); if (r.done) { v.cutting = undefined; v.ready = r.value; this.stats.ready++; this.stats.bytes += r.value.bytes; return true; } } while (performance.now() < end); return false; }
  /** It was hit: false = it still has to be cut, which goes on next frame. */
  private open(v: View, ms: number): boolean {
    if (v.parts) return true; if (v.ready && !this.fits(v)) this.forget(v); // (another model was put in)
    if (!v.ready && !v.cutting) this.stats.late++; if (!this.work(v, ms)) return false; const r = v.ready!; this.forget(v);
    v.root.traverse((o) => { const lod = o as THREE.LOD; if (lod.isLOD && lod.levels.length > 1) { for (const l of lod.levels.splice(1)) { this.w.occl.drop(l.object); this.w.phys()?.drop(l.object); lod.remove(l.object); } lod.levels[0].object.visible = true; } }); // the plain far version would show it whole
    for (const q of r.inst) q.was = q.mesh.instanceMatrix.array.slice() as Float32Array; v.parts = r.parts; v.inst = r.inst; this.stats.opened++; return true;
  }
  /** Nothing is going on: cut the closest model that isn't yet. */
  private ahead(P: (typeof PACE)['full']) {
    if (this.next) { if (!this.work(this.next, P.ahead)) return; this.next = null; if (this.stats.bytes <= P.bytes) return;
      let far: View | null = null, fd = -1; const e = this.w.eye(); for (const v of this.views.values()) if (v.ready) { const d = this.away(v, e); if (d > fd) { fd = d; far = v; } } if (far) this.forget(far); this.rest.copy(e); return; } // full: enough until the player has moved on
    if (this.nap-- > 0) return; const e = this.w.eye(); if (this.rest.distanceTo(e) < 12) { this.nap = 30; return; }
    let bd: number = P.far; for (const v of this.views.values()) { if (v.ready || v.parts) continue; const d = this.away(v, e); if (d < bd) { bd = d; this.next = v; } } if (!this.next) this.nap = 30;
  }
  private away(v: View, e: THREE.Vector3) { return Math.hypot(v.m.elements[12] - e.x, v.m.elements[14] - e.z); }
  /** The same vertices, only the triangles wanted. */
  private pick(p: Part, want: (block: number) => boolean): THREE.BufferGeometry | null {
    const out: number[] = [], g = new THREE.BufferGeometry(); const G = p.groups.length ? p.groups : [{ start: 0, count: p.ix.length, materialIndex: undefined as number | undefined }];
    for (const q of G) { const s0 = out.length; for (let t = q.start / 3; t < Math.min(p.tri.length, (q.start + q.count) / 3); t++) if (want(p.tri[t])) out.push(p.ix[t * 3], p.ix[t * 3 + 1], p.ix[t * 3 + 2]); if (p.groups.length && out.length > s0) g.addGroup(s0, out.length - s0, q.materialIndex); }
    if (!out.length) return null; for (const k of Object.keys(p.geo.attributes)) g.setAttribute(k, p.geo.getAttribute(k)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); g.boundingSphere = p.geo.boundingSphere ?? (p.geo.computeBoundingSphere(), p.geo.boundingSphere); return g;
  }
  /** Only the triangles of one block. */
  private piece(p: Part, block: number): THREE.BufferGeometry | null {
    const a = p.from[block], n = p.from[block + 1] - a; if (!n) return null; const out = new Uint32Array(n * 3), g = new THREE.BufferGeometry();
    for (let i = 0; i < n; i++) { const t = p.by[a + i] * 3; out[i * 3] = p.ix[t]; out[i * 3 + 1] = p.ix[t + 1]; out[i * 3 + 2] = p.ix[t + 2]; }
    for (const q of p.groups) { let s0 = -1, k = 0; for (let i = 0; i < n; i++) { const t = p.by[a + i] * 3; if (t < q.start || t >= q.start + q.count) continue; if (s0 < 0) s0 = i; k++; } if (k) g.addGroup(s0 * 3, k * 3, q.materialIndex); } // (sorted, so a group's triangles lie together)
    for (const k of Object.keys(p.geo.attributes)) g.setAttribute(k, p.geo.getAttribute(k)); g.setIndex(new THREE.BufferAttribute(out, 1)); g.boundingSphere = p.geo.boundingSphere ?? (p.geo.computeBoundingSphere(), p.geo.boundingSphere); return g;
  }
  /** Show and collide with what stands now. */
  private *apply(v: View): Steps {
    if (v.dead) return; const s = v.s, up = s.up; v.ver = s.ver; this.stats.rebuilds++; // (hit again meanwhile: done again)
    for (const p of v.parts!) { const g = this.pick(p, (b) => b < 0 || !!up[b]); p.mesh.visible = !!g; if (g) p.mesh.geometry = g; if (p.tri.length > 4000) { yield; if (v.dead) return; } } // (the vertices are shared, so nothing is disposed of)
    for (const q of v.inst) { const a = q.mesh.instanceMatrix; a.array.set(q.was!); for (let i = 0; i < q.tri.length; i++) if (q.tri[i] >= 0 && !up[q.tri[i]]) for (let k = 0; k < 12; k++) a.array[i * 16 + k] = 0; a.needsUpdate = true; }
    yield; if (v.dead) return;
    // the broken faces: rough stone where the neighbour is gone
    if (v.core) { this.group.remove(v.core); v.core.geometry.dispose(); v.core = null; }
    const lay = s.layout, bare = new Set<number>(); lay.blocks.forEach((b, i) => { for (const j of [...lay.side[i], ...lay.below[i]]) { if (up[i] && !up[j]) bare.add(i); if (up[j] && !up[i]) bare.add(j); } });
    const k = new Kit(s.i + 11), r = rng(s.i * 31 + 7); for (const i of bare) { const b = lay.blocks[i]; for (let n = 0; n < 3; n++) r(); if (CORE.has(b.look) && s.kind !== 'well') { k.skin = SKIN[b.look]; k.stone([b.x, b.y, b.z], b.hx * 1.94, b.hy * 1.96, b.hz * 1.8, b.a, r); } }
    yield; if (v.dead) return; if (k.tris) { const m = k.mesh(this.q, 'blocks_core'); m.matrixAutoUpdate = false; m.matrix.copy(v.m); this.group.add(m); m.updateMatrixWorld(true); v.core = m; }
    yield; if (v.dead) return; this.heap(v); yield; if (v.dead) return; this.solidify(v); v.busy = false; if (s.down) v.down?.();
  }
  /** Rubble at the foot: the same stones on every screen. */
  private heap(v: View) {
    const s = v.s, old = this.rubble.get(s); if (old) { this.group.remove(old); old.geometry.dispose(); this.rubble.delete(s); }
    const lay = s.layout, lost: number[] = []; for (let i = 0; i < s.up.length; i++) if (!s.up[i]) lost.push(i); if (!lost.length) return;
    const k = new Kit(s.i + 5), S = this.S, cap = this.light ? 60 : 300, each = Math.min(1, cap / (lost.length * 3)); _v.setFromMatrixPosition(v.m); const ox = _v.x, oz = _v.z;
    for (const i of lost) { const b = lay.blocks[i], r = rng(s.i * 977 + i + 1); _v.set(b.x, b.y, b.z).applyMatrix4(v.m); const X = _v.x - ox, Z = _v.z - oz, size = Math.min(b.hx, b.hz, 0.42); k.skin = SKIN[b.look];
      for (let n = 0; n < 3; n++) { if (r() > each) continue; const t = r() * 6.28, d = (0.1 + 0.9 * r() * r() + b.y * 0.13) * (b.look === 'tile' ? 1.8 : 1), x = X + Math.cos(t) * d, z = Z + Math.sin(t) * d, y = this.w.ground((x + ox) / S, (z + oz) / S), u = size * (n ? 0.5 + 0.5 * r() : 0.9 + 0.5 * r()), a = r() * 3.14, si = Math.sin(a), co = Math.cos(a);
        if (b.look === 'wood') { const l = Math.min(1.1, b.hy * (0.6 + 0.6 * r())), h = 0.04 + 0.12 * r(); k.bar([x - si * l, y + 0.05, z - co * l], [x + si * l, y + 0.05 + h, z + co * l], Math.min(0.16, u * 0.5), Math.min(0.1, u * 0.35)); }
        else if (b.look === 'tile') { const l = 0.35 + 0.5 * r(); k.bar([x - si * l, y + 0.03, z - co * l], [x + si * l, y + 0.05 + 0.25 * r(), z + co * l], 0.4 + 0.5 * r(), 0.035); }
        else k.stone([x, y + u * (b.look === 'sand' ? 0.16 : 0.3), z], u * 1.5, u * (b.look === 'sand' || b.look === 'canvas' ? 0.5 : 0.95), u * 1.15, a, r); } }
    if (!k.tris) return; const m = k.mesh(this.q, 'blocks_rubble'); m.position.set(ox, 0, oz); if (this.light) m.castShadow = false; this.group.add(m); this.rubble.set(s, m);
  }
  private unbox(v: View) { if (!v.box) return; const b = v.box; (v.solid === 'wall' ? this.w.occl : this.w.bump).drop(b); if (v.solid === 'wall') this.w.phys()?.drop(b); b.removeFromParent(); b.geometry.dispose(); v.box = null; }
  /** Bodies, shots and debris meet the standing blocks (and whatever of the model never breaks). */
  private solidify(v: View) {
    if (!v.solid) return; const O = v.solid === 'wall' ? this.w.occl : this.w.bump, ph = v.solid === 'wall' ? this.w.phys() : null; O.drop(v.root); ph?.drop(v.root); this.unbox(v);
    const pos: number[] = [], put = (x: number, y: number, z: number) => pos.push(x, y, z), F = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [2, 6, 7, 3], [0, 2, 3, 1], [4, 5, 7, 6]];
    v.s.layout.blocks.forEach((b, i) => { if (!v.s.up[i]) return; const c = Array.from({ length: 8 }, (_, n) => { const [x, z] = turn((n & 4 ? 1 : -1) * b.hx, (n & 1 ? 1 : -1) * b.hz, b.a); return new THREE.Vector3(b.x + x, b.y + (n & 2 ? 1 : -1) * b.hy, b.z + z).applyMatrix4(v.m); }); for (const f of F) for (const n of [f[0], f[1], f[2], f[0], f[2], f[3]]) put(c[n].x, c[n].y, c[n].z); });
    for (const p of v.parts!) { const a = p.geo.getAttribute('position'); for (let t = 0; t < p.tri.length; t++) if (p.tri[t] < 0) for (let j = 0; j < 3; j++) { _v.fromBufferAttribute(a, p.ix[t * 3 + j]).applyMatrix4(p.mesh.matrixWorld); put(_v.x, _v.y, _v.z); } }
    const far = this.w.far(); if (far) { far.drop(v.root); far.add(v.root); }
    if (!pos.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial()); m.name = 'blocks_solid'; this.holder.add(m); v.box = m; O.addHidden(m); this.holder.add(m); ph?.add(m); // (never drawn: its parent is not in the scene)
  }

  // ------------------------------------------------------------------ what falls
  private stoneGeo(look: BlockLook, n: number) { const key = look + n; let g = this.stones.get(key); if (!g) { const k = new Kit(n + 3), r = rng(n * 17 + 3); k.skin = SKIN[look]; k.stone([0, 0, 0], 1, 1, 1, 0, r); this.stones.set(key, (g = k.geometry())); } return g; }
  private *launch(v: View, list: number[], from: THREE.Vector3, reach: number, most: number, core = true): Steps {
    const lay = v.s.layout, step = Math.max(1, list.length / most);
    for (let n = 0; n < list.length; n += step) {
      if (n) yield; if (v.dead) return;
      if (this.chunks.length >= this.most) { let k = 0; for (let i = 1; i < this.chunks.length; i++) if (this.chunks[i].t > this.chunks[k].t) k = i; this.end(k); }
      const i = list[n | 0], b = lay.blocks[i], o = new THREE.Group(); _m.copy(v.m).multiply(new THREE.Matrix4().makeRotationY(b.a).setPosition(b.x, b.y, b.z)); _m.decompose(o.position, o.quaternion, _s); const sx = _s.x, sy = _s.y, sz = _s.z, inv = new THREE.Matrix4().compose(o.position, o.quaternion, _a.set(1, 1, 1)).invert();
      for (const p of v.parts!) { const g = this.piece(p, i); if (!g) continue; const m = new THREE.Mesh(g, p.mesh.material); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, p.mesh.matrixWorld); m.frustumCulled = false; m.castShadow = !this.light; o.add(m); }
      const full = core && CORE.has(b.look); if (!full && !o.children.length) continue; // nothing is drawn there
      if (full) { const m = new THREE.Mesh(this.stoneGeo(b.look, (i % 5) + 1), this.material()); m.scale.set(b.hx * 1.9 * sx, b.hy * 1.9 * sy, b.hz * 1.76 * sz); m.castShadow = !this.light; o.add(m); }
      const near = Math.max(0, 1 - o.position.distanceTo(from) / Math.max(1.5, reach)), d = _b.copy(o.position).sub(from); d.y = Math.max(0.2, d.y * 0.4); d.normalize(); const V = new THREE.Vector3(d.x * (0.6 + 7 * near) + (Math.random() - 0.5) * 1.6, 0.4 + 5.2 * near * Math.random(), d.z * (0.6 + 7 * near) + (Math.random() - 0.5) * 1.6), W = new THREE.Vector3().randomDirection().multiplyScalar(1 + 6 * near);
      const half = new THREE.Vector3(Math.min(1, b.hx * 0.86 * sx), Math.min(1, b.hy * 0.86 * sy), Math.min(1, b.hz * 0.86 * sz)), body = this.w.phys()?.spawnBox(o.position, o.quaternion, half, V, W) ?? null; if (body) this.stats.bodies++;
      this.group.add(o); this.chunks.push({ o, body, v: V, w: W, half: Math.min(half.x, half.y, half.z), t: 0, life: (this.light ? 2.6 : 5.5) + Math.random() * 2.5 }); this.stats.chunks++; if (n % (step * 3) < step) this.puff(o.position, V, b.look); this.stats.peak = Math.max(this.stats.peak, this.chunks.length);
    }
  }
  private material() { return (this.mat ??= new Kit(1).mesh(this.q, '').material as THREE.Material); } private mat: THREE.Material | null = null;
  private end(k: number) { const c = this.chunks[k]; if (c.body) this.w.phys()?.remove(c.body); this.group.remove(c.o); this.chunks.splice(k, 1); }
  private dust(look: BlockLook) {
    if (!this.puffTex) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); if (!x) return null; const g = x.createRadialGradient(32, 32, 1, 32, 32, 31); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.5, 'rgba(255,255,255,0.42)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); this.puffTex = new THREE.CanvasTexture(c); }
    return new THREE.SpriteMaterial({ map: this.puffTex, color: DUST[look], transparent: true, opacity: 0, depthWrite: false, rotation: Math.random() * 6.28 });
  }
  private puff(at: THREE.Vector3, v: THREE.Vector3, look: BlockLook) {
    if (this.puffs.length > (this.light ? 10 : 36)) return;
    const mat = this.dust(look); if (!mat) return; const s = new THREE.Sprite(mat); s.position.copy(at); this.group.add(s); this.puffs.push({ s, v: v.clone().multiplyScalar(0.25).setY(0.5 + Math.random() * 0.6), r: 1 + Math.random() * 1.3, t: 0, life: 1.6 + Math.random() * 1.4 });
  }
  /** A base building that was just destroyed: its model breaks up where it stood. */
  shatter(root: THREE.Object3D, look: BlockLook = 'concrete') {
    root.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(root), sz = bb.getSize(new THREE.Vector3()); if (bb.isEmpty() || sz.x > 40) return; const n = [sz.x, sz.y, sz.z].map((v) => Math.max(1, Math.min(this.light ? 2 : 5, Math.round(v / 1.3)))), blocks: Blk[] = [];
    for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) blocks.push({ x: ((i + 0.5) / n[0] - 0.5) * sz.x, y: ((j + 0.5) / n[1]) * sz.y, z: ((k + 0.5) / n[2] - 0.5) * sz.z, hx: sz.x / n[0] / 2, hy: sz.y / n[1] / 2, hz: sz.z / n[2] / 2, a: 0, hp: 1, look });
    const m = new THREE.Matrix4().makeTranslation((bb.min.x + bb.max.x) / 2, bb.min.y, (bb.min.z + bb.max.z) / 2), s = { i: 7, layout: { blocks, below: [], side: [], span: 0, rx: sz.x, rz: sz.z, h: sz.y }, up: new Uint8Array(blocks.length), n: 0 } as unknown as Struct;
    const v: View = { s, root, m, inv: m.clone().invert(), solid: '', parts: null, inst: [], ver: 0, core: null, box: null }; const self = this;
    this.jobs.unshift((function* (): Steps { const r = yield* self.cut(v); v.parts = r.parts; const used = blocks.map((_, i) => i).filter((i) => r.parts.some((p) => p.from[i + 1] > p.from[i])); yield* self.launch(v, used, new THREE.Vector3(m.elements[12], bb.min.y + 0.5, m.elements[14]), sz.x, self.light ? 10 : 34, false); yield; self.heap(v);
      const h = self.rubble.get(s); if (h) { self.rubble.delete(s); self.fades.push({ o: h, t: 45 }); } })());
  }

  /** Every frame (dt = 0 while paused). */
  update(dt: number) {
    const t0 = performance.now(), P = this.light ? PACE.light : PACE.full; let wait = false;
    if (this.falls.length) { const F = this.falls; this.falls = []; for (const f of F) { const v = this.views.get(f.s); if (!v || !f.lost.length || t0 - f.at > 1500) continue; // (nobody was looking then)
      if (wait || !this.open(v, P.now)) { wait = true; f.at = t0; this.falls.push(f); continue; }
      const seat = f.s.seat, near = seat && Math.hypot(seat[0] - f.x, seat[1] - f.y) > Math.hypot(f.s.x - f.x, f.s.y - f.y) ? [seat[0] + f.x - f.s.x, seat[1] + f.y - f.s.y] : [f.x, f.y]; // hit at its 2D spot: shown at its real one
      this.jobs.push(this.launch(v, f.lost, new THREE.Vector3(near[0] * this.S, v.m.elements[13] + 0.6, near[1] * this.S), Math.max(2.5, f.r * this.S * 0.7), this.light ? 7 : 30)); } }
    if (!wait) for (const v of this.views.values()) if (v.ver !== v.s.ver && !v.busy) { if (!this.open(v, P.now)) { wait = true; break; } v.busy = true; this.jobs.push(this.apply(v)); }
    const busy = wait || this.jobs.length > 0; if (!wait) while (this.jobs.length) { const left = P.show - (performance.now() - t0); if (left <= 0) break; if (slice(this.jobs[0], left)) this.jobs.shift(); }
    if (!busy) this.ahead(P); this.stats.ms = Math.max(this.stats.ms, performance.now() - t0);
    if (dt <= 0) return; const ph = this.w.phys();
    for (let i = this.chunks.length - 1; i >= 0; i--) { const c = this.chunks[i]; c.t += dt; if (c.t > c.life) { this.end(i); continue; } if (c.t > c.life - 0.7) c.o.scale.setScalar(Math.max(0.01, (c.life - c.t) / 0.7));
      if (c.body && ph?.read(c.body, c.o)) continue; const p = c.o.position; c.v.y -= GRAV * dt; p.addScaledVector(c.v, dt); c.o.quaternion.premultiply(_q.setFromAxisAngle(_a.copy(c.w).normalize(), c.w.length() * dt)); const fl = this.w.ground(p.x / this.S, p.z / this.S) + c.half; if (p.y < fl) { p.y = fl; if (c.v.y < -1.5) { c.v.y *= -0.28; c.v.x *= 0.55; c.v.z *= 0.55; c.w.multiplyScalar(0.5); } else { c.v.set(0, 0, 0); c.w.multiplyScalar(0.7); } } }
    for (let i = this.puffs.length - 1; i >= 0; i--) { const p = this.puffs[i], m = p.s.material; p.t += dt; const t = p.t / p.life; if (t >= 1) { this.group.remove(p.s); m.dispose(); this.puffs.splice(i, 1); continue; } p.s.position.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - 1.2 * dt); p.s.scale.setScalar(p.r * (1 + 2.6 * Math.sqrt(t))); m.opacity = 0.5 * Math.min(1, p.t * 8) * (1 - t) * (1 - t); }
    for (let i = this.fades.length - 1; i >= 0; i--) { const f = this.fades[i]; f.t -= dt; if (f.t < 1) f.o.position.y -= dt * 0.6; if (f.t <= 0) { this.group.remove(f.o); this.fades.splice(i, 1); } }
  }
  /** Tests / overlay. */
  info() { return { ...this.stats, live: this.chunks.length, rubble: this.rubble.size, damaged: [...this.views.values()].filter((v) => v.s.n < v.s.up.length).map((v) => v.s.kind) }; }
}
