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
export class GroundLod {
  enabled = new URLSearchParams(location.search).get('glod') !== '0'; private done = new WeakSet<THREE.Mesh>(); private list: Piece[] = []; private todo: THREE.Mesh[] = []; private look = 0; private swapped: Piece[] = []; private eye = new THREE.Vector3();
  constructor(private near = 55) {}
  private make(m: THREE.Mesh) {
    const full = m.geometry, index = full.index!, cols = full.userData.cols as number, rows = full.userData.rows as number, ball = full.boundingSphere!.clone().applyMatrix4(m.matrixWorld), with_ = (ix: THREE.BufferAttribute | null) => { if (!ix) return null; const g = new THREE.BufferGeometry(); g.attributes = full.attributes; /* the same list: what is baked into the ground later (wet shores) is in both */ g.setIndex(ix); g.boundingSphere = full.boundingSphere; g.boundingBox = full.boundingBox; return g; };
    this.list.push({ mesh: m, full, index, ver: index.version, far: with_(lighter(full, cols, rows, 4, { h: 0.06, normal: 0.2, paint: 0.12 })), water: with_(lighter(full, cols, rows, 4, { h: 0.2, normal: 0.6, paint: 0.4 })), at: ball.center, r: ball.radius });
  }
  /** One piece a frame is prepared; new ones are looked for now and then. */
  prepare(scene: THREE.Object3D) {
    if (!this.enabled) return; if (this.look-- <= 0) { this.look = 120; scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry?.userData.cols && m.geometry.index && !this.done.has(m)) { this.done.add(m); this.todo.push(m); } }); }
    const m = this.todo.shift(); if (m) this.make(m);
  }
  private own(p: Piece) { return p.mesh.geometry === p.full && p.full.index === p.index && p.index.version === p.ver; } // (a crater or a tunnel changed it: the full ground from then on)
  use(how: 'far' | 'water', cam: THREE.PerspectiveCamera) {
    this.restore(); cam.getWorldPosition(this.eye); const zoom = Math.max(1, 0.7 / Math.tan((cam.fov * Math.PI) / 360));
    for (const p of this.list) { const g = how === 'water' ? p.water ?? p.far : p.far; if (!g || !this.own(p) || (how === 'far' && this.eye.distanceTo(p.at) - p.r < this.near * zoom)) continue; p.mesh.geometry = g; this.swapped.push(p); }
  }
  restore() { for (const p of this.swapped) p.mesh.geometry = p.full; this.swapped.length = 0; }
  dispose() { this.restore(); for (const p of this.list) { p.far?.dispose(); p.water?.dispose(); } this.list = []; this.todo = []; }
  /** test hook */ stats() { const n = (g: THREE.BufferGeometry | null) => (g ? g.index!.count / 3 : 0); return this.list.reduce((a, p) => ({ pieces: a.pieces + 1, full: a.full + p.index.count / 3, far: a.far + n(p.far ?? p.full), water: a.water + n(p.water ?? p.far ?? p.full), left: this.todo.length }), { pieces: 0, full: 0, far: 0, water: 0, left: this.todo.length }); }
}
