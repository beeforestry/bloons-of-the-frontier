// t213: what collects at the foot of the old walls: stones fallen out of the masonry and tufts of coarse grass rooted where the rain runs
// off. Real little models along the line where wall and ground meet (which in the 0.5 m scan is a staircase, and looked it). Medium and
// high only, two draw calls: one list for the whole fort, of which only what is within ~35 m of the eye is drawn. Nothing here collides.
import * as THREE from 'three';
import { antiTileQuality } from './antiTile';
import { breezeTime, gustGLSL } from './breeze';
import { groundTex } from './groundTex';

interface Win { x0: number; y0: number; step: number; cols: number; rows: number }
type Spot = [x: number, y: number, z: number, rot: number, size: number, tint: number];

/** `fl` = floor classes (0 = natural ground, 1 = packed earth of the courts, 2 = paved deck); `alt` = Cabras: all its floors are paved or sand, keep off them;
 *  `drawn` = the heights on screen where they differ from the walkable ones (t212: under the rebuilt walls): nothing grows there. */
export function groundScatter(h: Float32Array, drawn: Float32Array, cls: ArrayLike<number>, fl: ArrayLike<number> | undefined, W: Win, S: number, sea: number, alt = false): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'ground_scatter'; const q = antiTileQuality(); if (!q) return grp;
  const C = W.cols, R = W.rows, tufts: Spot[] = [], stones: Spot[] = [], cell = W.step * S; let sd = 4711; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
  const at = (c: number, r: number) => { const i = Math.min(C - 2, c | 0), j = Math.min(R - 2, r | 0), u = c - i, v = r - j, k = j * C + i; return (h[k] * (1 - u) + h[k + 1] * u) * (1 - v) + (h[k + C] * (1 - u) + h[k + C + 1] * u) * v; };
  for (let r = 4; r < R - 4; r++) for (let c = 4; c < C - 4; c++) {
    const k = r * C + c, y = h[k], f = fl?.[k] ?? 0; if (y < sea + 1.2 || drawn[k] < y - 0.05 || f === 1 || (alt && f > 2)) continue;
    // level here, and masonry standing at least 1.2 m higher within a metre
    let wx = 0, wz = 0, n = 0, flat = 0;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) { const j = k + dr * C + dc, d = h[j] - y; if (d > 1.2 && cls[j] >= 1) { wx += dc; wz += dr; n++; } else if (Math.abs(d) < 0.22) flat++; }
    if (!n || flat < 3) continue;
    const L = Math.hypot(wx, wz) || 1, clump = Math.sin(c * 0.31 + r * 0.17) + Math.sin(c * 0.13 - r * 0.23 + 2) > 0.1 ? 1 : 0.35; wx /= L; wz /= L;
    const put = (list: Spot[], near: number, size: number) => { const cc = c + wx * near + (rnd() - 0.5) * 1.1, rr = r + wz * near + (rnd() - 0.5) * 1.1, yy = at(cc, rr); if (Math.abs(yy - y) < 0.25) list.push([(W.x0 + cc * W.step) * S, yy, (W.y0 + rr * W.step) * S, rnd() * 6.283, size, rnd()]); };
    const g = (f === 2 ? 0.22 : 0.75) * clump; for (let i = 0; i < 2; i++) if (rnd() < g) put(tufts, 0.35 / cell * rnd(), 0.55 + rnd() * rnd() * 1.1);
    if (rnd() < 0.5 * clump) put(stones, 0.2 / cell, 0.03 + 0.13 * rnd() ** 3); if (rnd() < 0.6 * clump) put(stones, -0.3 / cell, 0.02 + 0.05 * rnd() ** 2);
  }
  // coarse grass: a dozen curved blades, dark at the root and straw at the tips, lit from above like the lawn
  const pos: number[] = [], rgb: number[] = [], B = q > 1 ? 13 : 8;
  for (let i = 0; i < B; i++) {
    const a = i * 2.4, x = Math.sin(a), z = Math.cos(a), b0 = 0.015 + 0.004 * i, H = 0.13 + 0.05 * (i % 4), w = 0.006 + 0.002 * (i % 3), lean = 0.05 + 0.028 * (i % 5);
    const p = (t: number, sg: number) => [x * (b0 + lean * t * t) - z * w * sg * (1 - t * 0.7), H * t * (1 - 0.18 * t) - 0.02 * (1 - t), z * (b0 + lean * t * t) + x * w * sg * (1 - t * 0.7)], tip = p(1, 0), v = [0.35, 0.8, 1.35 + 0.12 * (i % 3)];
    const [l0, l1, m0, m1] = [p(0, -1), p(0, 1), p(0.55, -1), p(0.55, 1)]; pos.push(...l0, ...l1, ...m0, ...l1, ...m1, ...m0, ...m0, ...m1, ...tip);
    for (const t of [0, 0, 1, 0, 1, 1, 1, 1, 2]) rgb.push(v[t] * (t === 2 ? 1.3 : 1), v[t], v[t] * 0.9);
  }
  const tg = new THREE.BufferGeometry(); tg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tg.setAttribute('color', new THREE.Float32BufferAttribute(rgb, 3)); tg.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  const tm = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  tm.onBeforeCompile = (sh) => { sh.uniforms.gustTime = breezeTime; sh.vertexShader = 'uniform float gustTime;\n' + gustGLSL + '\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec3 o = instanceMatrix[3].xyz; transformed.xz += vec2(0.895, 0.446) * max(0.0, position.y) * (0.05 + 0.22 * coastGust(o.xz, gustTime)); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 2.4;'); };   // most of them stand in the wall's shade: the same share of sky as the ground there
  tm.customProgramCacheKey = () => 'scatter-tuft';
  const sg = new THREE.IcosahedronGeometry(1, 1); { const p = sg.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.22 * Math.sin(x * 3.1 + y * 2.3 + 1) + 0.16 * Math.sin(z * 4.3 - x * 2.1) - 0.2 * Math.max(0, Math.sin(y * 3.7 + z * 2.9)); p.setXYZ(i, x * k, y * k * 0.62, z * k * 0.86); } sg.computeVertexNormals(); }
  const sm = new THREE.MeshLambertMaterial({ map: groundTex('sand') }), cap = q > 1 ? 900 : 420, D = q > 1 ? 36 : 26;
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, name: string) => { const o = new THREE.InstancedMesh(g, m, cap); o.name = name; o.count = 0; o.frustumCulled = false; o.receiveShadow = true; o.raycast = () => {}; o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); grp.add(o); return o; };
  const mt = mk(tg, tm, 'foot_tufts'), ms = mk(sg, sm, 'foot_stones'), o = new THREE.Object3D(), col = new THREE.Color(), eye = new THREE.Vector3(1e9, 0, 0);
  const fill = (m: THREE.InstancedMesh, list: Spot[], tint: (t: number) => void, tuft: boolean) => {
    let n = 0; for (const [x, y, z, rot, size, t] of list) {
      const d = Math.hypot(x - eye.x, z - eye.z); if (d > D || n >= cap || Math.abs(y - eye.y) > 14) continue; const k = Math.min(1, (D - d) / 6);   // grow in at the far edge
      o.position.set(x, y - (tuft ? 0.01 : size * 0.18), z); o.rotation.set(tuft ? 0 : t * 0.5, rot, 0); o.scale.setScalar(size * k); o.updateMatrix(); m.setMatrixAt(n, o.matrix); tint(t); m.setColorAt(n++, col); }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor!.needsUpdate = true; };
  mt.onBeforeRender = (_r, _s, cam) => { if (!antiTileQuality()) { mt.visible = ms.visible = false; return; } if ((cam as THREE.PerspectiveCamera).fov <= 1) return;   /* the far shadow map's stand-in eye */ const e = cam.matrixWorld.elements; if (Math.hypot(e[12] - eye.x, e[14] - eye.z) < 4 && Math.abs(e[13] - eye.y) < 4) return; eye.set(e[12], e[13], e[14]);
    fill(mt, tufts, (t) => col.setRGB(0.125 + 0.15 * t * t, 0.175 + 0.08 * t * t, 0.05), true); fill(ms, stones, (t) => col.setRGB(1.55 + t * 0.7, 1.5 + t * 0.62, 1.42 + t * 0.4), false); };
  grp.userData.stats = { tufts: tufts.length, stones: stones.length };
  return grp;
}
