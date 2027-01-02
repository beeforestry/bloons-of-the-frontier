// =============================================================================
// t134 THE BREAKWATER off El Morro's sea front: a rubble mound of dark boulders running south from the point and curving
// south-west toward the shore, traced from the NOAA aerial (public domain) the map drapes; surf breaks all along it.
// Boulders: the project's procedural Poly Haven Rock 06 boulders (CC0), instanced. breakwaterH() raises the ocean's shore
// field so the surf / contact foam form around the mound.
// =============================================================================
import * as THREE from 'three';
import { clusters } from './unseen';
import { boulderModel } from './flora';

type P2 = [number, number];
export const BREAKWATER = { pts: [[3935, 1300], [3965, 1450], [3990, 1600], [4005, 1750], [4000, 1850], [3960, 2000], [3900, 2120], [3800, 2230], [3680, 2320], [3550, 2420], [3400, 2520], [3280, 2610], [3180, 2680]] as P2[], half: 6.5, crest: 2.2 };

const TOT = BREAKWATER.pts.reduce((a, p, i, P) => (i ? a + Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0);
function nearest(x: number, y: number) {
  const P = BREAKWATER.pts, tot = TOT; let best = 1e9, s = 0, acc = 0;
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], ex = bx - ax, ey = by - ay, L2 = ex * ex + ey * ey, t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / L2));
    const d = Math.hypot(x - ax - ex * t, y - ay - ey * t); if (d < best) { best = d; s = acc + t * Math.sqrt(L2); } acc += Math.sqrt(L2);
  }
  return { d: best, u: s / tot };
}
/** Crest profile (m above datum) at map px, or -Infinity off the mound. mpp = 0.125. Ends taper (the head is lower). */
export function breakwaterH(x: number, y: number, water: number, mpp = 0.125): number {
  const { d, u } = nearest(x, y), r = (d * mpp) / BREAKWATER.half; if (r > 1.25) return -Infinity;
  const end = Math.min(1, u * 12, (1 - u) * 6), top = water + BREAKWATER.crest * (0.55 + 0.45 * end);
  return top - Math.max(0, r) ** 1.6 * (BREAKWATER.crest + 3.5);
}
export function breakwater(water: number, S: number, low: boolean): THREE.Group {
  const g = new THREE.Group(); g.name = 'breakwater';
  const P = BREAKWATER.pts, models = [boulderModel(11), boulderModel(23), boulderModel(37)];
  let rnd = 1234; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  const spots: [number, number, number][][] = [[], [], []];
  for (let i = 1; i < P.length; i++) {
    const [ax, ay] = P[i - 1], [bx, by] = P[i], L = Math.hypot(bx - ax, by - ay) * S, ux = (bx - ax) / (L / S), uy = (by - ay) / (L / S);
    for (let s = 0; s < L; s += low ? 3.2 : 1.9) for (let k = -3; k <= 3; k++) {
      if (r() < 0.12) continue;
      const lat = (k / 3) * BREAKWATER.half * 0.95 + (r() - 0.5) * 1.6, along = s + (r() - 0.5) * 1.6;
      const x = ax + ux * (along / S) - uy * (lat / S), y = ay + uy * (along / S) + ux * (lat / S);
      spots[Math.floor(r() * 3)].push([x, y, lat]);
    }
  }
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), p = new THREE.Vector3();
  let n = 0;
  models.forEach((md, vi) => {
    const list = spots[vi], im = new THREE.InstancedMesh(md.lod[low ? 1 : 0].clone(), md.mat, list.length);
    const tint = new THREE.Color();
    list.forEach(([x, y], i) => {
      const top = breakwaterH(x, y, water), size = 1.4 + r() * 1.9, hgt = size * (0.6 + r() * 0.4);
      e.set((r() - 0.5) * 0.5, r() * Math.PI * 2, (r() - 0.5) * 0.5); q.setFromEuler(e);
      m.compose(p.set(x * S, Math.max(top, water - 3) - hgt * 0.45, y * S), q, sc.set(size, hgt, size * (0.8 + r() * 0.4))); im.setMatrixAt(i, m);
      const dry = THREE.MathUtils.smoothstep(top - water, -.4, 1.7);
      const shade = (.94 + .06 * Math.sin(x * .17 + y * .37)) * .32; // Jan 2027: as dark as in the photo
      im.setColorAt(i, tint.setRGB(.48 + .52 * dry, .60 + .38 * dry, .58 + .39 * dry).multiplyScalar(shade));
    });
    im.castShadow = im.receiveShadow = true; n += list.length;
    for (const c of clusters(im, 20)) { if (!low) c.userData.lod = [im.geometry, md.lod[1]]; g.add(c); } im.dispose(); // t286
  });
  g.userData.rocks = n; return g;
}
