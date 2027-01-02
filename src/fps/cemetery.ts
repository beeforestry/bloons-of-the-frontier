// =============================================================================
// t134 SANTA MARÍA MAGDALENA DE PAZZIS: the cemetery between El Morro's walls and the sea, as seen from the ramparts.
// Tomb layout: art_src/tools/morro_cemetery_t134.py (rows guided by the NOAA aerial the map already drapes; public domain).
// Whitewashed and marble tombs, tall vaults and gabled family mausoleums, many with crosses, around the round domed
// chapel on its paved plaza (red dome, columned ring). All instanced; geometry and colours are original.
// =============================================================================
import * as THREE from 'three';
import TOMBS from '../data/morroCemetery.json';
import { disc } from './esplanade';
import { assetUrl } from '../assetUrl';
import { gather } from './gather';
import { Merge, weathered, tex as mtex } from './morro93';

export const CHAPEL: [number, number] = [253, 2730];
const TL = new THREE.TextureLoader();
function tex(n: string) { const t = TL.load(assetUrl(`assets/tex/${n}.webp`)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t; }

export function cemetery(h: (x: number, y: number) => number, S: number): THREE.Group {
  const g = new THREE.Group(); g.name = 'cemetery';
  const rows = TOMBS as [number, number, number, number, number, number][];
  const body = new THREE.MeshStandardMaterial({ roughness: 0.85 }) /* whitewash: the plaster scan read brown */, slabM = new THREE.MeshStandardMaterial({ color: 0x9c9a94, roughness: 0.8 });
  const crossM = new THREE.MeshStandardMaterial({ color: 0xd9d6cf, roughness: 0.7 }), roofM = new THREE.MeshStandardMaterial({ color: 0xbdb7ac, roughness: 0.85 });
  // gable roof: unit prism (1 wide in x, ridge along z, height 1)
  const gable = new THREE.BufferGeometry();
  { const v = [-0.5, 0, -0.5, 0.5, 0, -0.5, 0, 1, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0, 1, 0.5];
    gable.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); gable.setIndex([0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3]); } const gableF = gable.toNonIndexed(); gableF.computeVertexNormals(); gable.dispose();
  const cross = (() => { const a = new THREE.BoxGeometry(0.07, 0.7, 0.07).translate(0, 0.35, 0), b = new THREE.BoxGeometry(0.36, 0.07, 0.07).translate(0, 0.5, 0); const pa = [...a.toNonIndexed().attributes.position.array, ...b.toNonIndexed().attributes.position.array]; const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); c.computeVertexNormals(); return c; })();
  const N = rows.length;
  const iBody = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), body, N), iSlab = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), slabM, N);
  const iRoof = new THREE.InstancedMesh(gableF, roofM, N), iCross = new THREE.InstancedMesh(cross, crossM, N);
  const PAL = [0xf4f1ea, 0xeeeae2, 0xe6e3dc, 0xdedbd4, 0xcfcdc8, 0xf1ece0, 0xe9e4f1, 0xe3eef2, 0xf3e6e3, 0xbab7b0];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const low = new Map<number, [number, number, number, number, number, number, number][]>(); // t229: low tombs by 32 px cell: x, y, half w, half d, cos, sin, top
  let nb = 0, nr = 0, nc = 0, rnd = 134; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (const [x, y, w, d, a, k] of rows) {
    const W = w * S, D = d * S, yaw = -THREE.MathUtils.degToRad(a), hy = h(x, y) - 0.15;
    const H = k === 2 ? 2.4 + r() * 0.8 : k === 1 ? 1.5 + r() * 0.9 : 0.55 + r() * 0.5;
    q.setFromAxisAngle(up, yaw); p.set(x * S, hy, y * S);
    m.compose(p, q, sc.set(W, H, D)); iBody.setMatrixAt(nb, m); iBody.setColorAt(nb, col.setHex(PAL[Math.floor(r() * PAL.length)]));
    if (H < 1.1) { const R = Math.hypot(w, d) / 2, t: [number, number, number, number, number, number, number] = [x, y, w / 2 + 0.4, d / 2 + 0.4, Math.cos(yaw), Math.sin(yaw), hy + H + 0.1];
      for (let i = Math.floor((x - R) / 32); i <= Math.floor((x + R) / 32); i++) for (let j = Math.floor((y - R) / 32); j <= Math.floor((y + R) / 32); j++) { const c = i * 4096 + j; if (!low.has(c)) low.set(c, []); low.get(c)!.push(t); } }
    if (k === 2) { m.compose(p.set(x * S, hy + H, y * S), q, sc.set(W * 0.6, 0.9, D * 1.04)); iRoof.setMatrixAt(nr++, m); } // gable across the narrow side (front)
    m.compose(p.set(x * S, hy + H, y * S), q, sc.set(W + 0.12, 0.1, D + 0.12)); iSlab.setMatrixAt(nb, m); nb++;
    if (r() < (k === 2 ? 0.8 : 0.4)) { m.compose(p.set(x * S, hy + H + (k === 2 ? 0.9 : 0.1), y * S), q, sc.set(1, k === 2 ? 1.1 : 0.9, 1)); iCross.setMatrixAt(nc++, m); }
  }
  iBody.count = iSlab.count = nb; iRoof.count = nr; iCross.count = nc;
  for (const o of [iBody, iSlab, iRoof, iCross]) { o.castShadow = o.receiveShadow = true; o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); g.add(o); }

  // the chapel: paved round plaza, columned ring, drum with arched doors, red dome, lantern + cross
  const [cx, cy] = CHAPEL, base = h(cx, cy), X = cx * S, Z = cy * S;
  const pave = new THREE.MeshStandardMaterial({ map: tex('mr_deck'), color: 0xd2c7b8, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  g.add(new THREE.Mesh(disc([cx, cy], 0, 16.5, h, S, 0.05, 2.5), pave));
  const cream = new THREE.MeshStandardMaterial({ color: 0xf3ead6, roughness: 0.85 }), white = new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: 0.8 });
  const red = new THREE.MeshStandardMaterial({ color: 0xc4553f, roughness: 0.7 }), dark = new THREE.MeshBasicMaterial({ color: 0x1a1410 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number) => { const o = new THREE.Mesh(geo, mat); o.position.set(X, base + y, Z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  add(new THREE.CylinderGeometry(7.6, 7.9, 0.6, 40), white, 0.3);                    // platform + steps
  add(new THREE.CylinderGeometry(7.2, 7.2, 0.25, 40), white, 0.72);
  for (let i = 0; i < 20; i++) { const t = (i / 20) * Math.PI * 2, c = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 3.9, 10), white); c.position.set(X + Math.cos(t) * 6.6, base + 0.85 + 1.95, Z + Math.sin(t) * 6.6); c.castShadow = true; g.add(c); }
  add(new THREE.CylinderGeometry(7.0, 7.0, 0.55, 40, 1, true), white, 5.05).material.side = THREE.DoubleSide;   // ring entablature
  add(new THREE.RingGeometry(4.9, 7.0, 40).rotateX(-Math.PI / 2), white, 5.32).material.side = THREE.DoubleSide;
  add(new THREE.CylinderGeometry(4.9, 4.9, 7.2, 40), cream, 0.85 + 3.6);              // drum
  add(new THREE.CylinderGeometry(5.15, 5.15, 0.35, 40), white, 8.2);                  // cornice
  add(new THREE.SphereGeometry(4.95, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.82, 1), red, 8.35);   // dome
  add(new THREE.CylinderGeometry(0.75, 0.85, 1.2, 16), white, 8.35 + 4.06 + 0.6);    // lantern
  add(new THREE.SphereGeometry(0.85, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), red, 8.35 + 4.06 + 1.2);
  const cr = add(cross.clone(), white, 8.35 + 4.06 + 1.9); cr.scale.setScalar(1.6);
  for (let i = 0; i < 4; i++) {                                                       // arched doors on the drum
    const t = (i / 4) * Math.PI * 2 + Math.PI / 4, sh = new THREE.Shape(); sh.moveTo(-0.8, 0); sh.lineTo(-0.8, 2.4); sh.absarc(0, 2.4, 0.8, Math.PI, 0, true); sh.lineTo(0.8, 0); sh.closePath();
    const dm = new THREE.Mesh(new THREE.ShapeGeometry(sh, 12), dark); dm.position.set(X + Math.cos(t) * 4.92, base + 0.85, Z + Math.sin(t) * 4.92); dm.rotation.y = Math.PI / 2 - t; g.add(dm);
  }
  g.userData.tombs = nb;
  /** t229: the top of a low tomb at (x, y) in map px: you hop up onto it instead of walking through (null = none) */
  g.userData.top = (px: number, py: number): number | null => {
    for (const [x, y, w, d, c, s, top] of low.get(Math.floor(px / 32) * 4096 + Math.floor(py / 32)) ?? []) { const dx = px - x, dy = py - y; if (Math.abs(dx * c - dy * s) < w && Math.abs(dx * s + dy * c) < d) return top; }
    return null;
  };
  return gather(g); // t295
}

type P2 = [number, number];
/** t134: the city wall (muralla) along the top of the cemetery. The 3 m lidar smears its ~8 m drop into a ramp; this lays a
 *  real masonry face along the wall line (parapet, cordon, scarp) and drops the coarse ground in front of it to the foot.
 *  `ground` = shared heightfield (map px -> m); `floor` = the coarse floor geometry (world metres) to reshape in front. */
// y puts the face (0.6 m in front of the line) exactly on a row of the 24 px coarse grid, so no lidar slope crosses it
export const CITY_WALL = { y: 2443.2, x0: -40, x1: 742, thick: 3.0 };
const cwFoot = (ground: (x: number, y: number) => number, x: number) => ground(x, CITY_WALL.y + 44) - 0.6;
const cwTop = (ground: (x: number, y: number) => number, x: number) => Math.max(ground(x, CITY_WALL.y - 18), ground(x, CITY_WALL.y - 30)) + 0.15;
const RET: P2[] = [[CITY_WALL.x1 + 8, CITY_WALL.y], [790, 2510], [825, 2590], [860, 2650], [930, 2715]];
const retN = (a: P2, b: P2) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }; // perpendicular, pointing east (up the scarp)
const retLoG = (ground: (x: number, y: number) => number, c: P2, n: number[]) => (c[1] <= CITY_WALL.y + 44 ? cwFoot(ground, CITY_WALL.x1) - 0.5 : ground(c[0] - 24 * n[0], c[1] - 24 * n[1]) - 0.6);
/** the coarse floor's height at one grid node after cityWall() lowered it in front of the wall (null = untouched) */
function cwNode(ground: (x: number, y: number) => number, x: number, y: number): number {
  const W = CITY_WALL; let h = ground(x, y);
  if (x >= W.x0 && x <= W.x1 + 8 && y > W.y + 2 && y <= W.y + 44) h = Math.min(h, Math.min(cwFoot(ground, x), cwFoot(ground, W.x1)) + 0.4);
  for (let k = 0; k + 1 < RET.length; k++) {
    const a = RET[k], b = RET[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = retN(a, b);
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L), d = -((x - a[0]) * n[0] + (y - a[1]) * n[1]);
    if (t < -0.05 || t > 1.05 || d < -19 || d > 30) continue;
    const c: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    h = Math.min(h, retLoG(ground, c, n) + 0.5 + Math.max(0, d - 16) * 0.12 - (d < 4.8 ? 0.3 : 0));
  }
  return h;
}
/** t137: the walking surface the city wall makes, first person only (the 2D sim keeps the shared heightfield): the lane in
 *  front of the wall is down at its foot like the floor mesh (it used to float on the smeared lidar ramp), the wall body is a
 *  solid block at its rampart height with the parapet on top, so the climb rule stops you walking up through it.
 *  `cell` = the coarse floor's grid step in map px (the floor mesh is the heightfield on that grid). null = not near the wall. */
export function cityWallH(ground: (x: number, y: number) => number, cell: number, x: number, y: number): number | null {
  const W = CITY_WALL;
  if (x < W.x0 - cell || x > 960 || y < W.y - 40 || y > 2760) return null;
  if (x >= W.x0 && x <= W.x1 + 8 + W.thick / 0.125) { // the wall itself: rampart walk behind, parapet along the face
    if (y >= W.y - 1 && y <= W.y + 5) return cwTop(ground, x) + 1.1;
    if (y > W.y - 19 && y < W.y - 1 && x <= W.x1 + 8) return cwTop(ground, x);
  }
  for (let k = 0; k + 1 < RET.length; k++) { // the east return wall: a solid block from its face back up the scarp
    const a = RET[k], b = RET[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = retN(a, b);
    const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L), d = -((x - a[0]) * n[0] + (y - a[1]) * n[1]);
    if (t < 0 || t > 1 || d > 4.8 || d < -40) continue;
    const c: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], hi = ground(c[0] + 30 * n[0], c[1] + 30 * n[1]) + 0.15;
    if (hi - retLoG(ground, c, n) >= 1.0) return Math.max(hi, ground(x, y));
  }
  // otherwise the floor as cityWall() reshaped it, bilinear between its grid nodes
  const i = Math.floor(x / cell), j = Math.floor(y / cell), u = x / cell - i, v = y / cell - j;
  const h = (a: number, b: number) => cwNode(ground, a * cell, b * cell);
  return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v;
}
export function cityWall(ground: (x: number, y: number) => number, S: number, floor: THREE.BufferGeometry | null): THREE.Group {
  const g = new THREE.Group(); g.name = 'city_wall'; const W = CITY_WALL, mg = new Merge();
  // the cemetery face looks south, away from the sun: the fort's pale plaster-washed stone (the coral rubble texture goes mud-brown in shade)
  const tPl = mtex('mr_plaster'), stone = weathered(0xffffff, tPl, 0.3, 0.04), cap = weathered(0xffffff, tPl, 0.18, 0.02);
  const foot = (x: number) => cwFoot(ground, x), top = (x: number) => cwTop(ground, x);
  /** one straight run of wall in map px from p to q (face on the left of p->q, i.e. +z for an eastward run), tops t0->t1 and
   *  feet f0->f1 in m; the top is sloped (no stair-steps), parapet/cordon/coping follow it */
  const run = (p: P2, q: P2, t0: number, t1: number, f0: number, f1: number, thick = W.thick) => {
    const dx = (q[0] - p[0]) * S, dz = (q[1] - p[1]) * S, len = Math.hypot(dx, dz) + 0.04, yaw = Math.atan2(-dz, dx);
    const mt = new THREE.Matrix4().makeTranslation(((p[0] + q[0]) / 2) * S, 0, ((p[1] + q[1]) / 2) * S).multiply(new THREE.Matrix4().makeRotationY(yaw));
    const lo = Math.min(f0, f1) - 0.5, tm = (t0 + t1) / 2;
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, uv: number, body = false) => {
      const ps = geo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < ps.count; i++) { const u = ps.getX(i) / len + 0.5, d = t0 + (t1 - t0) * u - tm; if (!body || ps.getY(i) > lo + 0.01) ps.setY(i, ps.getY(i) + d); }
      mg.add(geo, m, uv, mt);
    };
    put(new THREE.BoxGeometry(len, tm - lo, thick).translate(0, (tm + lo) / 2, -thick / 2 + 0.6), stone, 3.6, true); // body
    put(new THREE.BoxGeometry(len, 0.18, 0.5).translate(0, tm - 0.55, 0.72), cap, 1.2);                                    // cordon (squared)
    put(new THREE.CylinderGeometry(0.2, 0.2, len, 8, 4).rotateZ(Math.PI / 2).translate(0, tm - 0.75, 0.72), cap, 1.2);     // cordon roll
    put(new THREE.BoxGeometry(len, 1.05, 0.75).translate(0, tm + 0.52, 0.25), stone, 2.4);                                 // parapet
    put(new THREE.BoxGeometry(len, 0.12, 0.85).translate(0, tm + 1.1, 0.25), cap, 1.2);                                    // coping
  };
  const EX = W.x1 + 8 + W.thick / S;
  for (let x = W.x0; x < EX; x += 32) { const xb = Math.min(EX, x + 32); run([x, W.y], [xb, W.y], top(x), top(xb), foot(x), foot(xb)); }
  // east return: the wall turns down the scarp of the high esplanade ground (a steep drop on the aerial that the lidar smeared
  // into a bare bank), as a retaining wall facing the lane and the cemetery's east edge
  const nx = retN, retLo = (c: P2, n: number[]) => retLoG(ground, c, n);
  for (let k = 0; k + 1 < RET.length; k++) {
    const a = RET[k], b = RET[k + 1], n = nx(a, b), steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 24);
    for (let j = 0; j < steps; j++) {
      const p: P2 = [a[0] + ((b[0] - a[0]) * j) / steps, a[1] + ((b[1] - a[1]) * j) / steps], q: P2 = [a[0] + ((b[0] - a[0]) * (j + 1)) / steps, a[1] + ((b[1] - a[1]) * (j + 1)) / steps];
      // high side behind the face (east, +n), low side in front (west)
      const hi = (c: P2) => ground(c[0] + 30 * n[0], c[1] + 30 * n[1]) + 0.15, lo = (c: P2) => retLo(c, n);
      if (hi(q) - lo(q) < 1.0 && hi(p) - lo(p) < 1.0) continue;
      run(p, q, hi(p), hi(q), lo(p), lo(q), 6.5); // deep body: covers the lowered lidar cell behind the face; p->q heads south, so the face (local +z) looks west, toward the lane
    }
  }
  mg.build(g, 'city_wall');
  if (floor) { // drop the coarse ground between the wall line and the foot (cemetery side) to the foot height
    const pos = floor.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / S, y = pos.getZ(i) / S; if (x < W.x0 || x > W.x1 + 8 || y <= W.y + 2 || y > W.y + 44) continue; pos.setY(i, Math.min(pos.getY(i), Math.min(foot(x), foot(W.x1)) + 0.4)); }
    for (let i = 0; i < pos.count; i++) { // and in front (west) of the east return, so the smeared scarp doesn't poke through its face
      const x = pos.getX(i) / S, y = pos.getZ(i) / S;
      for (let k = 0; k + 1 < RET.length; k++) {
        const a = RET[k], b = RET[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = nx(a, b);
        const t = ((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L), d = -((x - a[0]) * n[0] + (y - a[1]) * n[1]);
        if (t < -0.05 || t > 1.05 || d < -19 || d > 30) continue; // behind the face too, under the deep body
        const c: P2 = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        pos.setY(i, Math.min(pos.getY(i), retLo(c, n) + 0.5 + Math.max(0, d - 16) * 0.12 - (d < 4.8 ? 0.3 : 0)));
      }
    }
    pos.needsUpdate = true; floor.computeVertexNormals();
  }
  return g;
}
