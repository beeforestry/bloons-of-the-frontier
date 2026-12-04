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
  let nb = 0, nr = 0, nc = 0, rnd = 134; const r = () => ((rnd = (rnd * 16807) % 2147483647) / 2147483647);
  for (const [x, y, w, d, a, k] of rows) {
    const W = w * S, D = d * S, yaw = -THREE.MathUtils.degToRad(a), hy = h(x, y) - 0.15;
    const H = k === 2 ? 2.4 + r() * 0.8 : k === 1 ? 1.5 + r() * 0.9 : 0.55 + r() * 0.5;
    q.setFromAxisAngle(up, yaw); p.set(x * S, hy, y * S);
    m.compose(p, q, sc.set(W, H, D)); iBody.setMatrixAt(nb, m); iBody.setColorAt(nb, col.setHex(PAL[Math.floor(r() * PAL.length)]));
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
  return g;
}

/** t134: the city wall (muralla) along the top of the cemetery. The 3 m lidar smears its ~8 m drop into a ramp; this lays a
 *  real masonry face along the wall line (parapet, cordon, scarp) and drops the coarse ground in front of it to the foot.
 *  `ground` = shared heightfield (map px -> m); `floor` = the coarse floor geometry (world metres) to reshape in front. */
export const CITY_WALL = { y: 2436, x0: -40, x1: 742, thick: 3.0 };
export function cityWall(ground: (x: number, y: number) => number, S: number, floor: THREE.BufferGeometry | null): THREE.Group {
  const g = new THREE.Group(); g.name = 'city_wall'; const W = CITY_WALL, mg = new Merge();
  const stone = weathered(0xe6e2d8, mtex('mr_coral'), 0.4, 0.25), cap = weathered(0xf0ece2, mtex('mr_coral'), 0.25, 0.12);
  const foot = (x: number) => ground(x, W.y + 44) - 0.6, top = (x: number) => Math.max(ground(x, W.y - 18), ground(x, W.y - 30)) + 0.15;
  const z0 = W.y * S;
  for (let x = W.x0; x < W.x1; x += 32) {
    const xb = Math.min(W.x1, x + 32), cx = ((x + xb) / 2) * S, len = (xb - x) * S + 0.02, t = Math.max(top(x), top(xb)), f = Math.min(foot(x), foot(xb)) - 0.5;
    mg.add(new THREE.BoxGeometry(len, t - f, W.thick).translate(cx, (t + f) / 2, z0 - W.thick / 2 + 0.6), stone, 3.6);                // wall body (face at the line)
    mg.add(new THREE.BoxGeometry(len, 0.18, 0.5).translate(cx, t - 0.55, z0 + 0.72), cap, 1.2);                                          // cordon (squared)
    mg.add(new THREE.CylinderGeometry(0.2, 0.2, len, 8).rotateZ(Math.PI / 2).translate(cx, t - 0.75, z0 + 0.72), cap, 1.2);              // cordon roll
    mg.add(new THREE.BoxGeometry(len, 1.05, 0.75).translate(cx, t + 0.52, z0 + 0.25), stone, 2.4);                                       // parapet
    mg.add(new THREE.BoxGeometry(len, 0.12, 0.85).translate(cx, t + 1.1, z0 + 0.25), cap, 1.2);                                          // coping
  }
  // a garita at the east corner, as on the walls
  mg.build(g, 'city_wall');
  if (floor) { // drop the coarse ground between the wall line and the foot (cemetery side) to the foot height
    const pos = floor.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i) / S, y = pos.getZ(i) / S; if (x < W.x0 || x > W.x1 + 8 || y <= W.y + 2 || y > W.y + 44) continue; pos.setY(i, Math.min(pos.getY(i), foot(x) + 0.4)); }
    pos.needsUpdate = true; floor.computeVertexNormals();
  }
  return g;
}
