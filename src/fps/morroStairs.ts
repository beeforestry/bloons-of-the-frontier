// Stone stairs out of the dry moat north of the front bridge, beside its barred arches, up onto the esplanade's west wall.
// Solid masonry from below the moat floor to each tread; walking uses a smooth ramp in the fort's height field.
import * as THREE from 'three';
import { FORT, type FortGrid } from './morro3d';
import { Merge, tex, weathered } from './morro93';

/** Map px. The flight runs south along the wall; its landing opens west onto the esplanade. */
export const MOAT_STAIRS = { west: 1998, east: 2046, bottom: 1486, top: 1550, end: 1578, low: 31.7, high: 35.53, steps: 20, pathX: 2038 };

export function moatStairProfile(y: number): number {
  const Q = MOAT_STAIRS, u = Math.max(0, Math.min(1, (y - Q.bottom) / (Q.top - Q.bottom)));
  return Q.low + (Q.high - Q.low) * u;
}

export function morroStairs(f: FortGrid & { vis?: Float32Array; moatStairs?: boolean }, S: number): THREE.Group {
  const Q = MOAT_STAIRS, C = FORT.cols;
  if (!f.moatStairs) {
    // Keep the drawn ground as it was: the staircase itself covers the new walking surface.
    f.vis ??= f.h.slice();
    for (let r = 0; r < FORT.rows; r++) {
      const y = FORT.y0 + r * FORT.step; if (y < Q.bottom || y > Q.end) continue;
      for (let c = 0; c < C; c++) {
        const x = FORT.x0 + c * FORT.step; if (x < Q.west || x > Q.east) continue;
        const k = r * C + c;
        // The first row meets the moat floor; never lower the esplanade or the existing wall.
        if (y === Q.bottom) continue;
        f.h[k] = Math.max(f.h[k], moatStairProfile(y));
      }
    }
    f.moatStairs = true;
  }

  const grp = new THREE.Group(); grp.name = 'morro_moat_stairs'; grp.userData.stairs = Q;
  const mg = new Merge();
  const body = weathered(0xc8c1b2, tex('mr_coral'), 0.45, 0.35);
  const tread = weathered(0xd9d2c2, tex('mr_coral'), 0.25, 0.2);
  const tread2 = weathered(0xd0c8b8, tex('mr_coral'), 0.3, 0.2);
  const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material) => {
    const g = new THREE.BoxGeometry((x1 - x0) * S, y1 - y0, (z1 - z0) * S).translate((x0 + x1) / 2 * S, (y0 + y1) / 2, (z0 + z1) / 2 * S);
    mg.add(g, m, 2.4);
  };
  const base = 30.6, run = (Q.top - Q.bottom) / Q.steps, rise = (Q.high - Q.low) / Q.steps;
  for (let i = 0; i < Q.steps; i++) {
    const z0 = Q.bottom + i * run, z1 = z0 + run, h = Q.low + (i + 0.5) * rise;
    box(Q.west, Q.east, base, h - 0.06, z0, z1, body);
    // Dressed stone nosing, laid in separate slabs across the width.
    const cuts = [Q.west, 2014, 2030 + (i % 2 ? 2 : -1), Q.east];
    for (let j = 0; j < cuts.length - 1; j++) box(cuts[j], cuts[j + 1] + (j === cuts.length - 2 ? 0.4 : 0), h - 0.09, h, z0 - 0.24, z1, (i + j) % 2 ? tread2 : tread);
  }
  // Landing: reaches over the wall's edge onto the upper ground, so there is no gap to cross.
  box(Q.west, Q.east, base, Q.high - 0.06, Q.top, Q.end, body);
  box(Q.west, Q.east + 0.4, Q.high - 0.09, Q.high, Q.top, Q.end, tread);
  grp.userData.tris = mg.build(grp, 'morro_moat_stairs');
  return grp;
}
