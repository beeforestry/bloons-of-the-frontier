// t293: the limbs of the first-person models. Every point of a model is told once which part of the mob it belongs to (game/limbs.ts has the lines, a rigged leg knows by its hip, a walker by
// its skin), so the same shader that walks it can end a lost limb in a stump (creature.ts, trooper3d.ts, walk3d.ts), a dead body is drawn without it, and the piece that came off can fly.
import * as THREE from 'three';
import type { Enemy } from '../entities/Enemy';
import { BODY, HEAD, LIMB_BIT, LIMB_ZONE, MAN_BODY, PART_HEAD, PART_LIMB, limbOfHip, partAt, type BodyPlan, type Pt, type Zone } from '../game/limbs';
import { giantWeight } from './giant';
import type { TrooperRig } from './trooper3d';

/** Of every point: the part that takes it along when it comes off (0 = it stays). cap = for each part a point where it is cut. */
interface Marks { part: Uint8Array; cap: number[]; plan: BodyPlan }
const marks = (g: THREE.BufferGeometry) => g.userData.parts as Marks | undefined;
const CUT = 0.5; // as in STUMP, creature.ts

/** Mark a model's points. `man` = one of El Morro's Hollow Garrison under a bug's name. */
export function markParts(g: THREE.BufferGeometry, id: string, man = false): void {
  const B = man ? MAN_BODY : BODY[id], P = g.getAttribute('position') as THREE.BufferAttribute | undefined; if (!B || !P || marks(g)) return;
  const n = P.count, part = new Uint8Array(n), cut: number[] = Array(6).fill(Infinity), cap: number[] = Array(6).fill(-1), v = new THREE.Vector3(), rig = g.userData.rig as TrooperRig | undefined;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), along = () => { const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z; return ((v.x - a.x) * ux + (v.y - a.y) * uy + (v.z - a.z) * uz) / (ux * ux + uy * uy + uz * uz || 1); };
  const put = (i: number, c: number, t: number) => { part[i] = c; if (t < cut[c]) { cut[c] = t; cap[c] = i; } };
  if (rig) { // a walker: his skin says it
    const S = g.getAttribute('aSk') as THREE.BufferAttribute; g.computeBoundingBox(); const top = g.boundingBox!.max.y, [hx, hy, , hr] = B.head ?? MAN_BODY.head!, k0 = man ? top / 2 : 1, neck = (hy - hr) * k0;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i); const w = S.getW(i), R = w > 0, k = R ? 0 : 1;
      if (Math.abs(w) > 1.5 && rig.arm) { a.set(...rig.arm.S[k]); b.set(...rig.arm.E[k]); const t = along(); if (S.getX(i) > 0.35 && (S.getY(i) > 0.4 || t > CUT)) put(i, PART_LIMB + (R ? 1 : 0), t); }
      else if (Math.abs(w) > 0.5 && Math.abs(w) < 1.5) { a.set(...rig.H[k]); b.set(...rig.K[k]); const t = along(); if (S.getX(i) + S.getY(i) + S.getZ(i) > 0.5 && (S.getY(i) + S.getZ(i) > 0.4 || t > CUT)) put(i, PART_LIMB + (R ? 3 : 2), t); }
      else if (v.y > neck && Math.hypot(v.x - hx * k0, v.z) < hr * k0 * 1.6) put(i, PART_HEAD, v.y);
      else if (!rig.arm) { const c = partAt(B, v.x, v.y, v.z); if (c >= PART_LIMB) { const l = B.limbs[c - PART_LIMB][0]; put(i, c, Math.hypot(v.x - l[0][0], v.y - l[0][1], v.z - l[0][2])); } } // (his arms and his lance are one piece with him)
    }
  } else if (g.getAttribute('aRig')) { // a bug with rigged legs
    const r1 = g.getAttribute('aRig') as THREE.BufferAttribute, r2 = g.getAttribute('aRig2') as THREE.BufferAttribute;
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i); const code = r1.getW(i); let c: number, knee = r2.getW(i); if (knee >= 2) knee %= 2;
      if (code > 0.5 && code < 4.5) { c = PART_LIMB + limbOfHip(B, r1.getX(i), r1.getZ(i)); a.set(r1.getX(i), r1.getY(i), r1.getZ(i)); b.set(r2.getX(i), r2.getY(i), r2.getZ(i)); }
      else if (Math.abs(code) < 0.5) { c = partAt(B, v.x, v.y, v.z); if (c >= PART_LIMB) { const l = B.limbs[c - PART_LIMB][0]; a.set(l[0][0], l[0][1], l[0][2]); b.set(l[1][0], l[1][1], l[1][2]); r1.setXYZ(i, a.x, a.y, a.z); r2.setXYZ(i, b.x, b.y, b.z); } }
      else continue;
      if (!c) continue; r2.setW(i, Math.min(1, knee) + 2 * c); if (c === PART_HEAD) put(i, c, v.x); else { const t = along(); if (knee > 0.5 || t > CUT) put(i, c, t); }
    }
    r1.needsUpdate = r2.needsUpdate = true;
  } else { // a boss in one piece: where each point of an arm shrinks to
    const at = new Float32Array(n * 4), giant = id === 'boss_dreadnought';
    for (let i = 0; i < n; i++) {
      v.fromBufferAttribute(P, i); let c = partAt(B, v.x, v.y, v.z); if (giant) { const w = giantWeight(v.x, v.y, v.z); c = w > 0.5 && v.y < 2.3 ? PART_LIMB + (v.z > 0 ? 1 : 0) : c >= PART_LIMB ? 0 : c; } if (!c) continue;
      if (c === PART_HEAD) { put(i, c, v.x); continue; }
      const ls = B.limbs[c - PART_LIMB]; let l = ls[0], best = Infinity; for (const q of ls) { const d = nearLine(q, v); if (d < best) { best = d; l = q; } }
      a.set(l[0][0], l[0][1], l[0][2]); b.set(l[1][0], l[1][1], l[1][2]); const t = along(); if (!giant && t < CUT) continue; if (giant) b.copy(a).lerp(b.set(l[1][0], l[1][1], l[1][2]), 0.35); else b.lerp(a, 1 - CUT); at.set([b.x, b.y, b.z, c], i * 4); put(i, c, t);
    }
    g.setAttribute('aLost', new THREE.BufferAttribute(at, 4));
  }
  g.userData.parts = { part, cap, plan: B } satisfies Marks;
}
/** The same for a skin on bones: `lose` = the bones that go with arm left, arm right, legs left, legs right, head. */
export function markSkin(g: THREE.BufferGeometry, id: string, lose: number[][]): void {
  const I = g.getAttribute('skinIndex') as THREE.BufferAttribute | undefined, W = g.getAttribute('skinWeight') as THREE.BufferAttribute; if (!I || marks(g)) return; const n = I.count, part = new Uint8Array(n), cap: number[] = Array(6).fill(-1), cut: number[] = Array(6).fill(Infinity);
  for (let i = 0; i < n; i++) for (let l = 0; l < lose.length; l++) { let w = 0; for (let k = 0; k < 4; k++) if (lose[l].includes(I.getComponent(i, k))) w += W.getComponent(i, k); if (w <= 0.5) continue; const c = l < 4 ? PART_LIMB + l : PART_HEAD; part[i] = c; if (w < cut[c]) { cut[c] = w; cap[c] = i; } }
  g.userData.parts = { part, cap, plan: BODY[id] } satisfies Marks;
}
/** A skinned model cut clean: what stays, and the raw flesh that closes it (a mesh of its own on the same bones). */
export function cutSkin(g: THREE.BufferGeometry, gone: number): { body: THREE.BufferGeometry; flesh: THREE.BufferGeometry | null } {
  const M = marks(g); if (!M || !gone) return { body: g, flesh: null }; const kept = (g.userData.cutSkin ??= new Map()) as Map<number, { body: THREE.BufferGeometry; flesh: THREE.BufferGeometry | null }>, old = kept.get(gone); if (old) return old;
  const P = g.getAttribute('position'), I = g.getAttribute('skinIndex'), W = g.getAttribute('skinWeight'), ix = g.index, N = ix ? ix.count : P.count, at = (i: number) => (ix ? ix.getX(i) : i), off = codes(gone), ids = new Map<string, number>(), same = new Int32Array(P.count), out: number[] = [], torn = new Map<string, number>();
  for (let i = 0; i < P.count; i++) { const k = `${Math.round(P.getX(i) * 2e3)},${Math.round(P.getY(i) * 2e3)},${Math.round(P.getZ(i) * 2e3)}`; let j = ids.get(k); if (j === undefined) ids.set(k, (j = i)); same[i] = j; }
  for (let i = 0; i < N; i += 3) { const t = [at(i), at(i + 1), at(i + 2)], c = t.map((p) => M.part[p]).find((q) => off[q]); if (!c) { out.push(...t); continue; } for (let k = 0; k < 3; k++) torn.set(`${same[t[(k + 1) % 3]]} ${same[t[k]]}`, c); } // the edges a lost triangle had, seen from its neighbour
  const rim = new Map<number, [number, number][]>(); for (let i = 0; i < out.length; i += 3) for (let k = 0; k < 3; k++) { const a = out[i + k], b = out[i + (k + 1) % 3], c = torn.get(`${same[a]} ${same[b]}`); if (c) { const l = rim.get(c) ?? []; l.push([a, b]); rim.set(c, l); } }
  const pos: number[] = [], nor: number[] = [], si: number[] = [], sw: number[] = [], A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3();
  for (const l of rim.values()) { C.set(0, 0, 0); for (const [a] of l) C.add(A.fromBufferAttribute(P, a)); C.divideScalar(l.length); D.set(0, 0, 0); for (const [a, b] of l) { A.fromBufferAttribute(P, a).sub(C); B.fromBufferAttribute(P, b).sub(C); D.add(B.cross(A)); } D.normalize(); let mid = l[0][0], best = Infinity; for (const [a] of l) { const d = A.fromBufferAttribute(P, a).distanceTo(C); if (d < best) { best = d; mid = a; } } C.addScaledVector(D, best * 0.35);
    for (const [a, b] of l) for (const [k, q] of [[b, 0], [a, 0], [mid, 1]]) { if (q) pos.push(C.x, C.y, C.z); else pos.push(P.getX(k), P.getY(k), P.getZ(k)); nor.push(D.x, D.y, D.z); for (let j = 0; j < 4; j++) { si.push(I.getComponent(k, j)); sw.push(W.getComponent(k, j)); } } }
  const body = share(g); body.setIndex(new THREE.Uint32BufferAttribute(out, 1)); let flesh: THREE.BufferGeometry | null = null; if (pos.length) { flesh = new THREE.BufferGeometry(); flesh.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); flesh.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); flesh.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(si, 4)); flesh.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); }
  const r = { body, flesh }; kept.set(gone, r); return r;
}
const nearLine = (l: readonly Pt[], v: THREE.Vector3) => Math.min(...l.map((p) => Math.hypot(p[0] - v.x, p[1] - v.y, p[2] - v.z) / p[3]));
/** Which parts are missing, as `codes[part]`. */
const codes = (gone: number) => { const o = [false, !!(gone & HEAD), false, false, false, false]; LIMB_BIT.forEach((b, i) => { o[PART_LIMB + i] = !!(gone & b); }); return o; };

/** The triangles that are left without those parts: the rim of a cut is drawn together. null = nothing is missing. */
export function leftIndex(g: THREE.BufferGeometry, gone: number): THREE.BufferAttribute | null {
  const M = marks(g); if (!M || !gone) return null; const kept = (g.userData.left ??= new Map()) as Map<number, THREE.BufferAttribute>, old = kept.get(gone); if (old) return old;
  const off = codes(gone), ix = g.index, N = ix ? ix.count : M.part.length, out: number[] = [], at = (i: number) => (ix ? ix.getX(i) : i);
  for (let i = 0; i < N; i += 3) { const t = [at(i), at(i + 1), at(i + 2)], q = t.map((p) => (off[M.part[p]] ? 1 : 0)), s = q[0] + q[1] + q[2]; if (s === 3) continue; const r = s ? t.map((p, k) => (q[k] ? M.cap[M.part[p]] : p)) : t; if (r[0] !== r[1] && r[1] !== r[2] && r[0] !== r[2]) out.push(r[0], r[1], r[2]); }
  const a = new THREE.Uint32BufferAttribute(out, 1); kept.set(gone, a); return a;
}
/** The same model without those parts, for a dead one that breaks up. Shares everything but the list of triangles. */
export function without(g: THREE.BufferGeometry, gone: number): THREE.BufferGeometry {
  const ix = leftIndex(g, gone); if (!ix) return g; const kept = (g.userData.bare ??= new Map()) as Map<number, THREE.BufferGeometry>; let q = kept.get(gone); if (!q) { q = share(g); q.setIndex(ix); kept.set(gone, q); } return q;
}
const share = (g: THREE.BufferGeometry) => { const q = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) if (!(a as unknown as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute) q.setAttribute(k, a); if (g.userData.rig) q.userData.rig = g.userData.rig; return q; };
/** What came off: the points of one part (PART_HEAD, or PART_LIMB + which limb) by themselves. null = this model has none. */
export function pieceOf(g: THREE.BufferGeometry, c: number): THREE.BufferGeometry | null {
  const M = marks(g); if (!M) return null; const kept = (g.userData.pieces ??= new Map()) as Map<number, THREE.BufferGeometry | null>; if (kept.has(c)) return kept.get(c)!;
  const ix = g.index, N = ix ? ix.count : M.part.length, out: number[] = [], at = (i: number) => (ix ? ix.getX(i) : i); for (let i = 0; i < N; i += 3) { const t = [at(i), at(i + 1), at(i + 2)]; if (t.every((p) => M.part[p] === c)) out.push(...t); }
  let q: THREE.BufferGeometry | null = null; if (out.length) { const s = share(g); s.setIndex(out); q = s.toNonIndexed(); q.userData = {}; } kept.set(c, q); return q;
}
/** A model built of joints (the Weaver, Bramblehead): is this piece on something that was shot off? */
export function lostNode(o: THREE.Object3D, root: THREE.Object3D, gone: number): boolean {
  for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) { if (q.name === 'head' && gone & HEAD) return true; const k = /^fore([01])$/.exec(q.name); if (k) return !!(gone & LIMB_BIT[armSide(q)]); } return false;
}
/** 0 = the mob's left arm, 1 = its right: by the side its shoulder is on. */
export const armSide = (fore: THREE.Object3D) => ((fore.parent?.position.z ?? 0) < 0 ? 0 : 1);
/** What hangs on these bones of a skinned model, by itself, as it lies when nothing bends it. */
export function bonePiece(g: THREE.BufferGeometry, bones: number[]): THREE.BufferGeometry {
  const I = g.getAttribute('skinIndex'), W8 = g.getAttribute('skinWeight'), ix = g.index, N = ix ? ix.count : I.count, out: number[] = [], on = (p: number) => { let w = 0; for (let k = 0; k < 4; k++) if (bones.includes(I.getComponent(p, k))) w += W8 ? W8.getComponent(p, k) : 0; return w > 0.5; };
  for (let i = 0; i < N; i += 3) { const t = [0, 1, 2].map((k) => (ix ? ix.getX(i + k) : i + k)); if (t.every(on)) out.push(...t); } const s = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'color']) { const a = g.getAttribute(k); if (a) s.setAttribute(k, a); } s.setIndex(out); return s.toNonIndexed();
}
/** A bone drawn together to a stub at the joint `at` (both by number, in a skeleton's matrices). */
export function shrink(M: Float32Array, n: number, at: number) { const i = n * 16, j = at * 16, x = M[j + 12], y = M[j + 13], z = M[j + 14]; for (let k = 0; k < 12; k++) M[i + k] *= n === at ? 0.2 : 0.004; /* never quite nothing: a normal without a length paints white */ M[i + 12] = x; M[i + 13] = y; M[i + 14] = z; }
/** The middle of what would be cut, in the model's own metres (where the blood comes from). */
export function cutOf(id: string, i: number, out: THREE.Vector3, man = false, top = 2): THREE.Vector3 | null {
  const B = man ? MAN_BODY : BODY[id], l = B?.limbs[i]?.[0]; if (!l) return null; const k = man ? top / 2 : 1; return out.set((l[0][0] + l[1][0]) * 0.5 * k, (l[0][1] + l[1][1]) * 0.5 * k, (l[0][2] + l[1][2]) * 0.5 * k);
}

/** One limb line in the world, and how far along the aim it is. */
interface Found { zone: Zone; t: number }
interface Held { m: THREE.Matrix4; plan: BodyPlan; /** the plan's metres -> the model's */ k: number; bend?: (v: THREE.Vector3) => void; /** lines already in the world (somebody with real bones) */ own?: Own | null }
export interface Own { head: Pt | null; body: Pt[]; limbs: Pt[][] }
const A = new THREE.Vector3(), B2 = new THREE.Vector3(), W = new THREE.Vector3();

/** Where everybody's limbs are this frame: what the crosshair is on, and what has just come off. */
export class Limbs3d {
  private held = new Map<Enemy, Held>(); private was = new WeakMap<Enemy, number>();
  /** A model that stands at `m` this frame. `k` = its size against the plan's. */
  put(e: Enemy, m: THREE.Matrix4, plan: BodyPlan, k = 1, bend?: (v: THREE.Vector3) => void) { const h = this.held.get(e); if (h) { h.m.copy(m); h.plan = plan; h.k = k; h.bend = bend; h.own = null; } else this.held.set(e, { m: m.clone(), plan, k, bend }); }
  own(e: Enemy, own: Own) { const h = this.held.get(e); if (h) h.own = own; else this.held.set(e, { m: new THREE.Matrix4(), plan: BODY[e.data.id], k: 1, own }); }
  sweep(live: Set<Enemy>) { for (const e of this.held.keys()) if (!live.has(e)) this.held.delete(e); }
  matrix(e: Enemy) { return this.held.get(e) ?? null; }
  /** A point of its plan in the world. */
  private world(h: Held, p: Pt, out: THREE.Vector3) { out.set(p[0], p[1], p[2]); if (h.own) return out; out.multiplyScalar(h.k); h.bend?.(out); return out.applyMatrix4(h.m); }
  /** What of `e` the line from `o` along `d` meets first. `near(t)` = how much wider than it is a limb may be taken at that distance; loose = only that made it a hit. */
  hit(e: Enemy, o: THREE.Vector3, d: THREE.Vector3, near: (t: number) => number): (Found & { loose: boolean }) | null {
    const h = this.held.get(e); if (!h) return null; const S = h.own ? 1 : h.k * W.setFromMatrixColumn(h.m, 1).length(), P = h.own ?? h.plan; let best: Found | null = null, soft: (Found & { off: number }) | null = null;
    const line = (l: readonly Pt[], zone: Zone, wide: number) => {
      for (let i = 0; i < (l.length > 1 ? l.length - 1 : l.length); i++) {
        const p = l[i], q = l[i + 1] ?? p; this.world(h, p, A); this.world(h, q, B2); const { dist, t, s } = lineToLine(o, d, A, B2); if (t <= 0) continue; const r = (p[3] + (q[3] - p[3]) * s) * S;
        if (dist < r) { const at = t - Math.sqrt(r * r - dist * dist); if (!best || at < best.t) best = { zone, t: at }; } else if (wide > 0 && dist < r + wide * near(t)) { const off = (dist - r) / near(t); if (!soft || off < soft.off) soft = { zone, t, off }; }
      }
    };
    if (P.head && !(e.gone & HEAD)) line([P.head], 'head', 0.8); line(P.body, 'body', 0); for (let i = 0; i < 4; i++) if (!(e.gone & LIMB_BIT[i])) { const L = h.own ? [h.own.limbs[i] ?? []] : h.plan.limbs[i]; for (const l of L) if (l.length) line(l, LIMB_ZONE[i], 1); }
    return best ? { ...(best as Found), loose: false } : soft ? { zone: (soft as Found).zone, t: (soft as Found).t, loose: true } : null;
  }
  /** The middle of a part in the world (tests, and the pictures of this). */
  spot(e: Enemy, zone: Zone, out: THREE.Vector3): THREE.Vector3 | null {
    const h = this.held.get(e); if (!h) return null; const P = h.own ?? h.plan; if (zone === 'head') return P.head ? this.world(h, P.head, out) : null; if (zone === 'body') { const b = P.body[P.body.length >> 1]; return b ? this.world(h, b, out) : null; }
    const i = LIMB_ZONE.indexOf(zone as (typeof LIMB_ZONE)[number]), l = i < 0 ? null : h.own ? h.own.limbs[i] : h.plan.limbs[i][0]; if (!l?.length) return null; this.world(h, l[Math.min(1, l.length - 1)], out); return out;
  }
  /** What it has lost since the last look (bits), and where the cut is. */
  lost(e: Enemy): number { const w = this.was.get(e), now = e.gone; this.was.set(e, now); return w == null ? 0 : now & ~w; }
  drop(e: Enemy) { this.held.delete(e); }
  all() { return this.held.keys(); }
  clear() { this.held.clear(); }
}
/** Nearest approach of a ray to a piece of a line: how far apart, how far along the ray, where on the piece. */
function lineToLine(o: THREE.Vector3, d: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3): { dist: number; t: number; s: number } {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z, c = ux * ux + uy * uy + uz * uz, e = d.x * ux + d.y * uy + d.z * uz, f = d.x * wx + d.y * wy + d.z * wz, g = ux * wx + uy * wy + uz * wz, D = c - e * e;
  const s = c < 1e-9 ? 0 : Math.max(0, Math.min(1, D < 1e-9 ? 0 : (g - e * f) / D)), t = Math.max(0, e * s - f); return { dist: Math.hypot(wx + d.x * t - ux * s, wy + d.y * t - uy * s, wz + d.z * t - uz * s), t, s };
}
