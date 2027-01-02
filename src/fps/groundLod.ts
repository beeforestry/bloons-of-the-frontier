// t290 distant ground. The forts' ground is a grid of half-metre squares everywhere; two hundred metres away each is a fraction of a pixel, and the
// sea's mirror drew them all again. Here every ground piece gets a lighter index over the same corners: blocks of squares whose height, slope and
// paint (lawn, paving, worn edges) all lie in one plane become a single square. Where a block meets finer ground, or the edge of its piece, it keeps
// every corner along that side, so no crack can open. Only the draw sees them: walking, shots and craters keep the full ground.
import * as THREE from 'three';

export interface GroundTol { /** metres */ h: number; normal: number; /** of an attribute's own range */ paint: number }
const LOOSE: Record<string, number> = { aTop: 6, uv: 1e9, aGn: 2, aWet: 8 }; // (aTop, aWet.x: metres; aGn: fine bumps)

/** The lighter index of a ground piece of `rows` x `cols` corners (corners after those were added to cliffs: what hangs on them stays as it is), or null when it would save too little. `B`: squares along a block (even). */
export function lighter(g: THREE.BufferGeometry, cols: number, rows: number, B: number, tol: GroundTol): THREE.BufferAttribute | null {
  const ix = g.index!, I = ix.array, P = g.getAttribute('position') as THREE.BufferAttribute, N = rows * cols, br = Math.floor((rows - 1) / B), bc = Math.floor((cols - 1) / B); if (N > P.count) return null;
  // each triangle's own square (its corner nearest the start), when it is half of one
  const cell = new Int32Array(I.length / 3).fill(-1), halves = new Uint8Array(N); for (let t = 0; t < cell.length; t++) { const a = I[t * 3], b = I[t * 3 + 1], c = I[t * 3 + 2]; if (a >= N || b >= N || c >= N) continue; const r = Math.min(Math.floor(a / cols), Math.floor(b / cols), Math.floor(c / cols)), q = Math.min(a % cols, b % cols, c % cols), R = Math.max(Math.floor(a / cols), Math.floor(b / cols), Math.floor(c / cols)), Q = Math.max(a % cols, b % cols, c % cols); if (R === r + 1 && Q === q + 1) { cell[t] = r * cols + q; halves[cell[t]]++; } }
  // left out: aFl where the map has masks of its own (its shader doesn't read it); aGn.zw on level ground (which way a wall runs)
  const chk = Object.entries(g.attributes).map(([k, a]) => ({ a: a as THREE.BufferAttribute, t: k === 'position' ? tol.h : k === 'normal' ? tol.normal : tol.paint * (LOOSE[k] ?? 1) })).filter((q) => q.t < 1e6 && !(q.a === g.attributes.aFl && g.attributes.aM1)), Ny = g.getAttribute('normal') as THREE.BufferAttribute, flat = new Uint8Array(br * bc);
  for (let R = 0; R < br; R++) for (let C = 0; C < bc; C++) {
    const o = R * B * cols + C * B; let ok = true; for (let r = 0; r < B && ok; r++) for (let c = 0; c < B; c++) if (halves[o + r * cols + c] !== 2) { ok = false; break; }
    for (let q = 0; q < chk.length && ok; q++) { const { a, t } = chk[q]; const level = a === g.attributes.aGn && Ny.getY(o) > 0.85 && Ny.getY(o + B * cols + B) > 0.85 ? 2 : a.itemSize; for (let s = 0; s < level && ok; s++) { const v00 = a.getComponent(o, s), v01 = a.getComponent(o + B, s), v10 = a.getComponent(o + B * cols, s), v11 = a.getComponent(o + B * cols + B, s);
      for (let r = 0; r <= B && ok; r++) for (let c = 0; c <= B; c++) { const y = r / B, x = c / B; if (Math.abs(a.getComponent(o + r * cols + c, s) - ((v00 * (1 - x) + v01 * x) * (1 - y) + (v10 * (1 - x) + v11 * x) * y)) > t) { ok = false; break; } } } }
    flat[R * bc + C] = ok ? 1 : 0;
  }
  const out: number[] = [], is = (R: number, C: number) => R >= 0 && C >= 0 && R < br && C < bc && flat[R * bc + C] === 1;
  for (let t = 0; t < cell.length; t++) { const a = cell[t]; if (a < 0 || !is(Math.floor(a / cols / B), Math.floor((a % cols) / B))) out.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); }
  for (let R = 0; R < br; R++) for (let C = 0; C < bc; C++) { if (!is(R, C)) continue; const o = R * B * cols + C * B, mid = o + (B / 2) * cols + B / 2, ring: number[] = [];
    const side = (from: number, d: number, coarse: boolean) => { for (let k = 0; k < B; k += coarse ? B : 1) ring.push(from + d * k); };
    side(o, cols, is(R, C - 1)); side(o + B * cols, 1, is(R + 1, C)); side(o + B * cols + B, -cols, is(R, C + 1)); side(o + B, -1, is(R - 1, C));
    if (ring.length === 4) out.push(ring[0], ring[1], ring[2], ring[0], ring[2], ring[3]); else ring.forEach((v, k) => out.push(mid, v, ring[(k + 1) % ring.length])); }
  return out.length > I.length * 0.8 ? null : new THREE.BufferAttribute(P.count < 65536 ? new Uint16Array(out) : new Uint32Array(out), 1);
}

interface Piece { mesh: THREE.Mesh; full: THREE.BufferGeometry; index: THREE.BufferAttribute; ver: number; far: THREE.BufferGeometry | null; water: THREE.BufferGeometry | null; at: THREE.Vector3; r: number }
/** t295: neighbouring pieces as one mesh, for when all of them are far away: one draw instead of nine. */
interface Slab { p: Piece[]; mesh: THREE.Mesh; geo: THREE.BufferGeometry | null; /** what its corners were copied from */ sig: number; busy: number }
const SLAB = 96, /* metres */ sigOf = (p: Piece[]) => { let s = 0; for (const q of p) for (const k in q.full.attributes) s += 1 + (q.full.attributes[k] as THREE.BufferAttribute).version; return s; };
/** The corners these indices use, and nothing else. */
function join(list: { g: THREE.BufferGeometry; ix: THREE.BufferAttribute }[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry(), from: Int32Array[] = [], n = list.reduce((s, q) => s + q.ix.count, 0), idx = new Uint32Array(n); let at = 0, total = 0;
  for (const { g, ix } of list) { const map = new Int32Array(g.getAttribute('position').count).fill(-1), used: number[] = []; for (let i = 0; i < ix.count; i++) { const v = ix.getX(i); if (map[v] < 0) { map[v] = total + used.length; used.push(v); } idx[at++] = map[v]; } from.push(Int32Array.from(used)); total += used.length; }
  for (const name of Object.keys(list[0].g.attributes)) { const a0 = list[0].g.getAttribute(name) as THREE.BufferAttribute, s = a0.itemSize, d = new (a0.array.constructor as Float32ArrayConstructor)(total * s); let o = 0; list.forEach(({ g }, k) => { const src = (g.getAttribute(name) as THREE.BufferAttribute).array; for (const v of from[k]) for (let c = 0; c < s; c++) d[o++] = src[v * s + c]; }); out.setAttribute(name, new THREE.BufferAttribute(d, s, a0.normalized)); }
  out.setIndex(new THREE.BufferAttribute(total < 65536 ? new Uint16Array(idx) : idx, 1)); out.computeBoundingSphere(); return out;
}
export class GroundLod {
  enabled = new URLSearchParams(location.search).get('glod') !== '0'; private done = new WeakSet<THREE.Mesh>(); private list: Piece[] = []; private todo: THREE.Mesh[] = []; private look = 0; private swapped: Piece[] = []; private eye = new THREE.Vector3();
  private slabs: Slab[] = []; private cells = new Map<string, Piece[]>(); private group = new THREE.Group(); private shown: Slab[] = []; private turn = 0; private joined = new URLSearchParams(location.search).get('slabs') !== '0';
  constructor(private near = 55) { this.group.name = 'ground-slabs'; }
  private make(m: THREE.Mesh) {
    const full = m.geometry, index = full.index!, cols = full.userData.cols as number, rows = full.userData.rows as number, ball = full.boundingSphere!.clone().applyMatrix4(m.matrixWorld), with_ = (ix: THREE.BufferAttribute | null) => { if (!ix) return null; const g = new THREE.BufferGeometry(); g.attributes = full.attributes; /* the same list: what is baked into the ground later (wet shores) is in both */ g.setIndex(ix); g.boundingSphere = full.boundingSphere; g.boundingBox = full.boundingBox; return g; };
    const p: Piece = { mesh: m, full, index, ver: index.version, far: with_(lighter(full, cols, rows, 4, { h: 0.06, normal: 0.2, paint: 0.12 })), water: with_(lighter(full, cols, rows, 4, { h: 0.2, normal: 0.6, paint: 0.4 })), at: ball.center, r: ball.radius }; this.list.push(p);
    const k = [Math.floor(ball.center.x / SLAB), Math.floor(ball.center.z / SLAB), (m.material as THREE.Material).uuid, m.parent?.uuid, Object.keys(full.attributes).length].join('|'), l = this.cells.get(k); if (l) l.push(p); else this.cells.set(k, [p]);
  }
  /** One piece a frame is prepared; new ones are looked for now and then. Once all are, the slabs, also one at a time. */
  prepare(scene: THREE.Object3D) {
    if (!this.enabled) return; if (this.look-- <= 0) { this.look = 120; scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.userData.cols && m.geometry.index && !this.done.has(m)) { this.done.add(m); this.todo.push(m); } }); }
    const m = this.todo.shift(); if (m) { this.make(m); return; } if (!this.joined) return;
    if (this.cells.size) { for (const p of this.cells.values()) if (p.length > 1 && p.every((q) => q.mesh.matrixWorld.equals(p[0].mesh.matrixWorld))) { const a = p[0].mesh, o = new THREE.Mesh(new THREE.BufferGeometry(), a.material); o.name = 'ground-slab'; o.castShadow = a.castShadow; o.receiveShadow = a.receiveShadow; o.renderOrder = a.renderOrder; o.matrixAutoUpdate = false; o.matrix.copy(a.matrixWorld); o.visible = false; o.raycast = () => {}; this.group.add(o); this.slabs.push({ p, mesh: o, geo: null, sig: -1, busy: 0 }); } this.cells.clear(); if (!this.group.parent) scene.add(this.group); }
    if (!this.slabs.length) return; const s = this.slabs[this.turn++ % this.slabs.length]; if (!s.p.every((p) => this.own(p))) { s.p = s.p.filter((p) => this.own(p)); s.sig = -1; this.drop(s); } /* (the one with the crater in it goes its own way) */ if (s.busy-- > 0 || s.p.length < 2) return; const sig = sigOf(s.p); if (sig === s.sig || s.p.some((p) => Object.keys(p.full.attributes).length !== Object.keys(s.p[0].full.attributes).length)) return;
    if (s.sig >= 0 && sig !== s.sig) { s.sig = -1; s.busy = 4; this.drop(s); return; } // (something is being baked into it: once that is over)
    s.sig = sig; s.geo = join(s.p.map((p) => ({ g: p.full, ix: (p.far ?? p.full).index! })));
  }
  private drop(s: Slab) { s.geo?.dispose(); s.geo = null; }
  private own(p: Piece) { return p.mesh.geometry === p.full && p.full.index === p.index && p.index.version === p.ver; } // (a crater or a tunnel changed it: the full ground from then on)
  use(how: 'far' | 'water', cam: THREE.PerspectiveCamera) {
    this.restore(); cam.getWorldPosition(this.eye); const zoom = Math.max(1, 0.7 / Math.tan((cam.fov * Math.PI) / 360)), away = (p: Piece) => how === 'water' || this.eye.distanceTo(p.at) - p.r >= this.near * zoom;
    if (how === 'far') for (const s of this.slabs) { const g = s.geo; if (!g || s.sig < 0 || !s.p.every((p) => p.mesh.visible && away(p) && this.own(p))) continue; s.mesh.geometry = g; s.mesh.visible = true; for (const p of s.p) p.mesh.visible = false; this.shown.push(s); }
    for (const p of this.list) { const g = how === 'water' ? p.water ?? p.far : p.far; if (!g || !p.mesh.visible || !this.own(p) || !away(p)) continue; p.mesh.geometry = g; this.swapped.push(p); }
  }
  restore() { for (const p of this.swapped) p.mesh.geometry = p.full; this.swapped.length = 0; for (const s of this.shown) { s.mesh.visible = false; for (const p of s.p) p.mesh.visible = true; } this.shown.length = 0; }
  dispose() { this.restore(); for (const s of this.slabs) this.drop(s); this.slabs = []; this.cells.clear(); this.group.removeFromParent(); for (const p of this.list) { p.far?.dispose(); p.water?.dispose(); } this.list = []; this.todo = []; }
  /** test hook */ stats() { const n = (g: THREE.BufferGeometry | null) => (g ? g.index!.count / 3 : 0); return this.list.reduce((a, p) => ({ ...a, pieces: a.pieces + 1, full: a.full + p.index.count / 3, far: a.far + n(p.far ?? p.full), water: a.water + n(p.water ?? p.far ?? p.full), left: this.todo.length }), { pieces: 0, full: 0, far: 0, water: 0, left: this.todo.length, slabs: this.slabs.filter((s) => s.geo).length, slabTris: this.slabs.reduce((a, s) => a + n(s.geo), 0), slabCorners: this.slabs.reduce((a, s) => a + (s.geo?.getAttribute('position').count ?? 0), 0) }); }
}
