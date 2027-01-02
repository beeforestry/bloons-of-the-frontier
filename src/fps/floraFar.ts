// t290 plants a few pixels tall. Beyond 30 to 40 m a scanned bush is smaller than its own leaves are many (1,500 triangles on a dozen pixels), and a
// phone spent more than half of its triangles on them. Far off, a bush keeps a share of its leaves, each a little bigger, so that it covers as much
// and looks as dense as before. Which leaves stay is fixed, so nothing flickers.
import * as THREE from 'three';

/** A share of a plant's separate pieces (leaves, blades), grown about their own middle to cover about as much. */
export function sparse(g: THREE.BufferGeometry, keep: number): THREE.BufferGeometry {
  const p = g.getAttribute('position'), ix = g.index, n = ix ? ix.count : p.count, at = (i: number) => (ix ? ix.getX(i) : i), ids = new Map<string, number>(), weld = new Int32Array(p.count);
  for (let i = 0; i < p.count; i++) { const k = `${Math.round(p.getX(i) * 4000)},${Math.round(p.getY(i) * 4000)},${Math.round(p.getZ(i) * 4000)}`; let q = ids.get(k); if (q === undefined) ids.set(k, (q = ids.size)); weld[i] = q; }
  const up = Int32Array.from({ length: ids.size }, (_, i) => i), root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let t = 0; t < n; t += 3) { const a = root(weld[at(t)]), b = root(weld[at(t + 1)]), c = root(weld[at(t + 2)]); up[b] = a; up[root(c)] = a; }
  const parts = new Map<number, number[]>(); for (let t = 0; t < n; t += 3) { const r = root(weld[at(t)]); let l = parts.get(r); if (!l) parts.set(r, (l = [])); l.push(t); }
  const all = [...parts.values()]; if (all.length < 8) return g;
  // spread over the plant: sorted by height, one of every so many is kept
  const mid = (l: number[]) => { const m = new THREE.Vector3(), v = new THREE.Vector3(); for (const t of l) for (let k = 0; k < 3; k++) m.add(v.fromBufferAttribute(p as THREE.BufferAttribute, at(t + k))); return m.divideScalar(l.length * 3); };
  const list = all.map((l) => ({ l, m: mid(l) })).sort((a, b) => a.m.y - b.m.y || a.m.x - b.m.x), out: Record<string, number[]> = {}, names = Object.keys(g.attributes); for (const k of names) out[k] = []; let owed = 0, kept = 0, total = 0;
  const pick: typeof list = []; for (const q of list) { total += q.l.length; owed += q.l.length * keep; if (owed >= q.l.length * 0.5 && kept + q.l.length * 0.5 <= total * keep + 1) { pick.push(q); kept += q.l.length; owed -= q.l.length; } }
  const grow = Math.min(1.9, Math.sqrt(total / Math.max(1, kept))); for (const { l, m } of pick) for (const t of l) for (let k = 0; k < 3; k++) { const v = at(t + k); for (const a of names) { const s = g.getAttribute(a); for (let c = 0; c < s.itemSize; c++) { const x = s.getComponent(v, c); out[a].push(a === 'position' ? m.getComponent(c) + (x - m.getComponent(c)) * grow : x); } } }
  const r = new THREE.BufferGeometry(); for (const k of names) r.setAttribute(k, new THREE.Float32BufferAttribute(out[k], g.getAttribute(k).itemSize)); r.computeBoundingSphere(); return r;
}
