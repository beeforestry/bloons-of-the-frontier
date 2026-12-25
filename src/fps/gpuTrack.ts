// t233: three.js links every texture, material and geometry a renderer has drawn to that renderer (a 'dispose' listener). The ones we keep between
// visits to first person (skins, sculpted towers, sprites…) therefore kept every old renderer alive, with its whole world: ~40 MB per visit, until the
// phone closed the page. This remembers what is linked, so leaving first person can cut all those links; what is used again is simply uploaded again.
import * as THREE from 'three';

interface WeakRef<T extends object> { deref(): T | undefined }
declare const WeakRef: { new <T extends object>(o: T): WeakRef<T> };
type D = THREE.EventDispatcher<{ dispose: object }>;
const refs = new WeakMap<object, WeakRef<object>>(), live = new Set<WeakRef<object>>();
const P = THREE.EventDispatcher.prototype as unknown as { addEventListener(t: string, f: unknown): void };
const add = P.addEventListener;
let since = 0;
P.addEventListener = function (this: object, t: string, f: unknown) {
  add.call(this, t, f);
  if (t !== 'dispose' || refs.has(this)) return;
  const r = new WeakRef(this); refs.set(this, r); live.add(r);
  if (++since > 4000) { since = 0; for (const q of live) if (!q.deref()) live.delete(q); }
};
/** Unlink everything from the renderers that drew it (call when a renderer goes away). */
export function releaseGpu(): number {
  let n = 0;
  for (const r of [...live]) {
    const o = r.deref() as D | undefined; live.delete(r); if (!o) continue;
    refs.delete(o); n++; try { o.dispatchEvent({ type: 'dispose' }); } catch { /* its renderer is gone already */ }
  }
  return n;
}
