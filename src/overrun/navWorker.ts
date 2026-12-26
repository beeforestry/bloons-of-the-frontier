// t141: builds El Morro's navigation mesh off the main thread (recast-navigation, MIT, Isaac Mason). Input: the fort's
// carved fine heights (0.5 m grid), sampled every 1 m into a triangle grid. Recast keeps what a bug can walk (slopes under
// ~50°, steps under ~0.6 m, 1 m clear), so wall faces and cliffs drop out and the ramps, stairs and sally port stay.
// Output: the serialized navmesh. The main thread imports it in a few ms.
import { init, exportNavMesh } from '@recast-navigation/core';
import { generateSoloNavMesh } from '@recast-navigation/generators';

export interface NavJob { h: Float32Array; win: { x0: number; y0: number; step: number; cols: number; rows: number }; S: number; K: number }
/** t237: a ground mesh that is ready made (src/fps/navmesh.ts), with its own settings. */
export interface MeshJob { pos: Float32Array; idx: Uint32Array; cfg: Parameters<typeof generateSoloNavMesh>[2] }
export const NAV_CFG = { cs: 0.4, ch: 0.2, walkableSlopeAngle: 50, walkableHeight: 5, walkableClimb: 3, walkableRadius: 1, maxEdgeLen: 24, minRegionArea: 16, mergeRegionArea: 40, maxSimplificationError: 1.3, detailSampleDist: 6, detailSampleMaxError: 1 };

self.onmessage = async (ev: MessageEvent<NavJob | MeshJob>) => {
  const t0 = performance.now();
  try {
    await init();
    if ('pos' in ev.data) {
      const j = ev.data, res = generateSoloNavMesh(j.pos, j.idx, j.cfg); if (!res.success) throw new Error(res.error);
      const data = exportNavMesh(res.navMesh); (self as unknown as Worker).postMessage({ ok: true, data, ms: performance.now() - t0, tris: j.idx.length / 3 }, [data.buffer]); return;
    }
    const { h, win, S, K } = ev.data;
    const C = Math.floor((win.cols - 1) / K) + 1, R = Math.floor((win.rows - 1) / K) + 1;
    const pos = new Float32Array(C * R * 3), idx = new Uint32Array((C - 1) * (R - 1) * 6);
    for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) {
      const k = (j * C + i) * 3, fi = i * K, fj = j * K;
      pos[k] = (win.x0 + fi * win.step) * S; pos[k + 1] = h[fj * win.cols + fi]; pos[k + 2] = (win.y0 + fj * win.step) * S;
    }
    let o = 0;
    for (let j = 0; j + 1 < R; j++) for (let i = 0; i + 1 < C; i++) { const a = j * C + i, b = a + 1, c = a + C, d = c + 1; idx[o++] = a; idx[o++] = c; idx[o++] = b; idx[o++] = b; idx[o++] = c; idx[o++] = d; }
    const res = generateSoloNavMesh(pos, idx, NAV_CFG);
    if (!res.success) throw new Error(res.error);
    const data = exportNavMesh(res.navMesh);
    (self as unknown as Worker).postMessage({ ok: true, data, ms: performance.now() - t0, tris: idx.length / 3 }, [data.buffer]);
  } catch (e) { (self as unknown as Worker).postMessage({ ok: false, error: String(e) }); }
};
