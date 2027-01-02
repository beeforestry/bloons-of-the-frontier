// P2: lighter versions of models that are far from the eye, for first person. Only the far copy is lighter; the near model is untouched.
// Balloons (and the MOAB) are simplified from their own drawn mesh with meshoptimizer (MIT); the big bosses use the light file of their own
// model (assets/solid/lite), the same one phones already draw. ?farlod=0 turns all of this off for comparison.
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer';
import { lightSolid } from './glbModels';
import { still } from './solid3d';
import { giantCut } from './giant';

export const FAR_LOD_ON = typeof location === 'undefined' || new URLSearchParams(location.search).get('farlod') !== '0';
/** metres from the eye: balloons switch to their light copy past FAR, and back to the full one inside FAR - BACK (no flicker on the line) */
export const BLOON_FAR = { far: 20, back: 3 };
/** bosses are big, so their light copy only shows further away */
export const BOSS_FAR = { far: 38, back: 5 };

/** A lighter copy of `src` with about `ratio` of its triangles, same attributes; null when it can't be made lighter safely. */
export async function simplifyGeometry(src: THREE.BufferGeometry, ratio: number, error = 0.02): Promise<THREE.BufferGeometry | null> {
  try {
    await MeshoptSimplifier.ready;
    const names = Object.keys(src.attributes), n = src.getAttribute('position').count, map = new Map<string, number>(), remap = new Uint32Array(n), cols: number[][] = names.map(() => []);
    let nv = 0;
    for (let i = 0; i < n; i++) {
      let k = '';
      for (const name of names) { const a = src.getAttribute(name); for (let c = 0; c < a.itemSize; c++) k += Math.round(a.getComponent(i, c) * 1e5) + ','; k += ';'; }
      let j = map.get(k);
      if (j === undefined) { j = nv++; map.set(k, j); names.forEach((name, q) => { const a = src.getAttribute(name); for (let c = 0; c < a.itemSize; c++) cols[q].push(a.getComponent(i, c)); }); }
      remap[i] = j;
    }
    const srcIx = src.index, triCount = (srcIx ? srcIx.count : n) / 3, idx = new Uint32Array(triCount * 3);
    for (let t = 0; t < triCount * 3; t++) idx[t] = remap[srcIx ? srcIx.getX(t) : t];
    const P = new Float32Array(cols[names.indexOf('position')]);
    const target = Math.max(3, Math.floor((triCount * ratio) / 1) * 3);
    const [out] = MeshoptSimplifier.simplify(idx, P, 3, target, error);
    if (out.length < 3 || out.length > triCount * 3 * 0.85) return null; // (not worth a second mesh)
    // keep only the vertices still used
    const at = new Map<number, number>(), kept: number[] = [], ni = new Uint32Array(out.length);
    for (let i = 0; i < out.length; i++) { let j = at.get(out[i]); if (j === undefined) { j = kept.length; at.set(out[i], j); kept.push(out[i]); } ni[i] = j; }
    const g = new THREE.BufferGeometry();
    names.forEach((name, q) => { const a = src.getAttribute(name), s = a.itemSize, d = new Float32Array(kept.length * s); kept.forEach((v, i) => { for (let c = 0; c < s; c++) d[i * s + c] = cols[q][v * s + c]; }); g.setAttribute(name, new THREE.BufferAttribute(d, s)); });
    g.setIndex(new THREE.BufferAttribute(kept.length < 65536 ? new Uint16Array(ni) : ni, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  } catch (err) { console.warn('far lod', err); return null; }
}

/** The light file of a solid boss, baked like the full one (seat), as geometry per mesh in the same order. */
export async function lightBossGeometries(key: string, seat: (tpl: THREE.Object3D) => void, cut: boolean): Promise<THREE.BufferGeometry[] | null> {
  const p = lightSolid(key); if (!p) return null;
  try {
    const tpl = still((await p).clone(true)); seat(tpl); tpl.updateMatrixWorld(true);
    const out: THREE.BufferGeometry[] = [];
    tpl.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const g = m.geometry.clone(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'uv' && k !== 'normal') g.deleteAttribute(k); if (cut) giantCut(g); g.computeBoundingBox(); g.computeBoundingSphere(); out.push(g); });
    return out.length ? out : null;
  } catch (err) { console.warn('far boss', key, err); return null; }
}
