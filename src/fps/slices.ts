// Long work in short pieces, so nothing makes a frame stall: a generator that yields often, run for a few milliseconds a frame.
// Used by what comes apart in first person (blocks3d.ts) and by craters (craters3d.ts). `finerSteps` cuts a model into small triangles.
import * as THREE from 'three';

export type Steps<T = void> = Generator<void, T>;
/** Go on with `s` for about `ms`, one step at least. True once it is done. */
export function slice(s: Steps<unknown>, ms: number): boolean { const end = performance.now() + ms; do if (s.next().done) return true; while (performance.now() < end); return false; }
/** All of it, now. */
export function finish<T>(s: Steps<T>): T { for (;;) { const r = s.next(); if (r.done) return r.value; } }

/** Cut triangles longer than `lim` metres (after `m`) until each belongs to one block. Returns the geometry itself if none is.
 *  Triangles next to each other share their corners, and every vertex attribute keeps its type, so the result stays small. */
export function* finerSteps(src: THREE.BufferGeometry, m: THREE.Matrix4, lim: number, most = 60000): Steps<THREE.BufferGeometry> {
  const pos = src.getAttribute('position'), ix = src.index, n = ix ? ix.count : pos.count, p = new THREE.Vector3(), at = new Float32Array(pos.count * 3), I = (t: number) => (ix ? ix.getX(t) : t);
  for (let i = 0; i < pos.count; i++) { p.fromBufferAttribute(pos, i).applyMatrix4(m).toArray(at, i * 3); if (i % 2048 === 2047) yield; }
  const far = (a: number, b: number) => Math.hypot(at[a * 3] - at[b * 3], at[a * 3 + 1] - at[b * 3 + 1], at[a * 3 + 2] - at[b * 3 + 2]);
  let big = false; for (let t = 0; t + 2 < n && !big; t += 3) { const a = I(t), b = I(t + 1), c = I(t + 2); big = Math.max(far(a, b), far(b, c), far(c, a)) > lim * 1.35; if (t % 6144 === 6141) yield; }
  if (!big) return src;
  // a vertex = its attributes side by side (raw numbers where the array is plain), then its place in metres
  const names = Object.keys(src.attributes), A = names.map((k) => { const a = src.getAttribute(k), plain = !(a as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute; return { a, size: a.itemSize, raw: plain ? (a as THREE.BufferAttribute).array : null }; }), wide = A.reduce((s, a) => s + a.size, 0), W = wide + 3;
  let V = new Float32Array(W * Math.max(1024, n)), nv = 0; const room = () => { if ((nv + 1) * W > V.length) { const o = V; V = new Float32Array(o.length * 2); V.set(o); } return nv++; };
  const made = new Int32Array(pos.count).fill(-1), mids = new Map<number, number>(), out: number[] = [], groups: { start: number; count: number; materialIndex?: number }[] = []; let tris = 0;
  const vert = (i: number) => { if (made[i] >= 0) return made[i]; const v = room(); let o = v * W; for (const { a, size, raw } of A) for (let q = 0; q < size; q++) V[o++] = raw ? raw[i * size + q] : a.getComponent(i, q); V[o] = at[i * 3]; V[o + 1] = at[i * 3 + 1]; V[o + 2] = at[i * 3 + 2]; return (made[i] = v); };
  const mid = (a: number, b: number) => { const k = Math.min(a, b) * 67108864 + Math.max(a, b), got = mids.get(k); if (got != null) return got; const v = room(); for (let i = 0; i < W; i++) V[v * W + i] = (V[a * W + i] + V[b * W + i]) / 2; mids.set(k, v); return v; };
  const d = (a: number, b: number) => { const i = a * W + wide, j = b * W + wide; return Math.hypot(V[i] - V[j], V[i + 1] - V[j + 1], V[i + 2] - V[j + 2]); };
  const cut = (a: number, b: number, c: number, deep: number) => {
    const x = d(a, b), y = d(b, c), z = d(c, a), l = Math.max(x, y, z); if (l <= lim || deep > 9 || tris > most) { out.push(a, b, c); tris++; return; }
    if (l === x) { const h = mid(a, b); cut(a, h, c, deep + 1); cut(h, b, c, deep + 1); } else if (l === y) { const h = mid(b, c); cut(a, b, h, deep + 1); cut(a, h, c, deep + 1); } else { const h = mid(c, a); cut(a, b, h, deep + 1); cut(h, b, c, deep + 1); }
  };
  let last = 0; for (const g of src.groups.length ? src.groups : [{ start: 0, count: n, materialIndex: 0 }]) { const s0 = tris; for (let t = g.start; t + 2 < Math.min(n, g.start + g.count); t += 3) { cut(vert(I(t)), vert(I(t + 1)), vert(I(t + 2)), 0); if (tris - last > 300) { last = tris; yield; } } groups.push({ start: s0 * 3, count: (tris - s0) * 3, materialIndex: g.materialIndex }); }
  const o = new THREE.BufferGeometry(); let off = 0;
  for (let k = 0; k < A.length; k++) { const { a, size, raw } = A[k], T = (raw ? raw.constructor : Float32Array) as Float32ArrayConstructor, f = new T(nv * size), whole = !((f as ArrayLike<number>) instanceof Float32Array);
    for (let i = 0; i < nv; i++) { for (let j = 0; j < size; j++) { const x = V[i * W + off + j]; f[i * size + j] = whole ? Math.round(x) : x; } if (i % 8192 === 8191) yield; } off += size; o.setAttribute(names[k], new THREE.BufferAttribute(f, size, raw ? a.normalized : false)); }
  o.setIndex(new THREE.BufferAttribute(new Uint32Array(out), 1)); if (src.groups.length) for (const g of groups) o.addGroup(g.start, g.count, g.materialIndex);
  if (!src.boundingSphere) src.computeBoundingSphere(); o.boundingSphere = src.boundingSphere!.clone(); return o;
}
