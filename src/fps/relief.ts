// t249 real relief on the real ground (Graphics: "Displaced terrain", "Rocks and debris").
// The 0.5 m lidar grids are smooth where nature is not: a sea cliff was one flat sheet with a rock photo on it, and the beach a ramp.
//  - Cliffs and steep banks: their triangles are cut down to ~40 cm and pushed out along the surface by layered noise: broken strata (the
//    limestone ledges of the north shore), buttresses and hollows. Only what is drawn moves; nobody walks there.
//  - Sand: low wind-blown dunes in the heights themselves, so feet, props and bullets agree with what you see. Heights belong to first
//    person only (the match runs on the flat map), so players with different settings still play the same match.
//  - Rocks: thousands of boulders and stones along cliff feet, the waterline and riprap, instanced in two levels of detail.
import * as THREE from 'three';
import { ViewSource } from './viewCull';
import { MS, msUniforms } from './mapsynth';
import type { FineWin } from './morro3d';

const hash = (x: number, y: number, z: number) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
const sm = (t: number) => t * t * (3 - 2 * t), step = (a: number, b: number, x: number) => sm(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** Value noise, 0..1. */
export function noise3(x: number, y: number, z: number) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = sm(x - i), v = sm(y - j), w = sm(z - k), l = (a: number, b: number, t: number) => a + (b - a) * t;
  return l(l(l(hash(i, j, k), hash(i + 1, j, k), u), l(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), l(l(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), l(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w);
}
const ridge = (x: number, y: number, z: number) => 1 - Math.abs(noise3(x, y, z) * 2 - 1);

/** How far the rock stands out at a point, metres. */
function bulge(x: number, y: number, z: number) {
  // ledges: hard and soft beds of uneven thickness, dipping a little; then buttresses, then chips
  const bed = y + 0.07 * x + 0.9 * noise3(x / 6, 0, z / 6), ledge = noise3(bed * 0.95, 3, 0) * 0.6 + noise3(bed * 2.3, 9, 0) * 0.4;
  return 0.75 * (ridge(x / 4.6, y / 5.5, z / 4.6) - 0.5) + 0.62 * (step(0.18, 0.78, ledge) - 0.5) + 0.34 * (noise3(x / 1.15, y / 0.85, z / 1.15) - 0.5) + 0.12 * (ridge(x * 1.9, y * 2.2, z * 1.9) - 0.5);
}
/** Which cells of the grid are cliff: weight 0..1 per vertex, 0 wherever a neighbour stays as it is (so no crack can open). */
export function cliffWeights(pos: Float32Array, ok: (k: number) => boolean, cols: number, rows: number, d: number): Float32Array {
  const n = cols * rows, a = new Float32Array(n), b = new Float32Array(n), Y = (k: number) => pos[k * 3 + 1], coarse = d > 0.75, off = coarse ? [1, -1, cols, -cols] : [2, -2, 2 * cols, -2 * cols, 1, -1, cols, -cols], lo0 = coarse ? 0.55 : 0.85;   // (the 1 m grid of Medium flattens slopes)
  for (let r = 4; r < rows - 4; r++) for (let c = 4; c < cols - 4; c++) { const k = r * cols + c; if (!ok(k)) continue; let clear = true; for (const o of off) if (!ok(k + o)) { clear = false; break; }
    if (clear) a[k] = step(lo0, lo0 + 0.65, Math.hypot(Y(k + 1) - Y(k - 1), Y(k + cols) - Y(k - cols)) / (2 * d)); }
  for (let r = 1; r < rows - 1; r++) for (let c = 1; c < cols - 1; c++) { const k = r * cols + c; if (!a[k]) continue; let lo = 1, sum = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const v = a[k + y * cols + x]; lo = Math.min(lo, v); sum += v; } b[k] = lo > 0 ? Math.min(a[k], sum / 9) : a[k] * 0.35; }
  return b;
}
/** True displacement: cut the triangles that touch a weighted vertex until no edge is longer than `edge`, then push every vertex along the surface.
 *  Edges are halved by a rule both neighbours share, so the mesh stays closed, also across chunks. All attributes are carried along. */
export function displace(geo: THREE.BufferGeometry, w: Float32Array, edge: number): number {
  const idx = geo.index!.array, names = Object.keys(geo.attributes), src = names.map((n) => geo.attributes[n] as THREE.BufferAttribute), V = src[0].count;
  const pi = names.indexOf('position'), ni = names.indexOf('normal'), data = src.map((a) => Array.from(a.array as ArrayLike<number>)), W = Array.from(w), P = data[pi], keep: number[] = [], open: number[] = [], mids = new Map<number, number>();
  for (let t = 0; t < idx.length; t += 3) (W[idx[t]] || W[idx[t + 1]] || W[idx[t + 2]] ? open : keep).push(idx[t], idx[t + 1], idx[t + 2]);
  if (!open.length) return 0;
  const long = (a: number, b: number) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]) > edge;
  const mid = (a: number, b: number) => { const key = Math.min(a, b) * 4194304 + Math.max(a, b); let m = mids.get(key); if (m === undefined) { m = W.length; mids.set(key, m); W.push((W[a] + W[b]) / 2); for (let q = 0; q < data.length; q++) { const s = src[q].itemSize, D = data[q]; for (let e = 0; e < s; e++) D.push((D[a * s + e] + D[b * s + e]) / 2); } } return m; };
  while (open.length) {
    const c = open.pop()!, b = open.pop()!, a = open.pop()!; const ab = long(a, b), bc = long(b, c), ca = long(c, a);
    if (!ab && !bc && !ca) { keep.push(a, b, c); continue; }
    if (ab && bc && ca) { const x = mid(a, b), y = mid(b, c), z = mid(c, a); open.push(a, x, z, x, b, y, z, y, c, x, y, z); }
    else if (ab && bc) { const x = mid(a, b), y = mid(b, c); open.push(x, b, y, a, x, y, a, y, c); } else if (bc && ca) { const x = mid(b, c), y = mid(c, a); open.push(x, c, y, b, x, y, b, y, a); } else if (ca && ab) { const x = mid(c, a), y = mid(a, b); open.push(x, a, y, c, x, y, c, y, b); }
    else if (ab) { const x = mid(a, b); open.push(a, x, c, x, b, c); } else if (bc) { const x = mid(b, c); open.push(b, x, a, x, c, a); } else { const x = mid(c, a); open.push(c, x, b, x, a, b); }
  }
  const N = data[ni], gi = names.indexOf('aGn'), ci = names.indexOf('aCls'), G = gi >= 0 ? data[gi] : null, E = 0.18; let moved = 0;
  for (let v = 0; v < W.length; v++) {
    const k = W[v]; let nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2]; const L = Math.hypot(nx, ny, nz) || 1; nx /= L; ny /= L; nz /= L; if (v >= V) { N[v * 3] = nx; N[v * 3 + 1] = ny; N[v * 3 + 2] = nz; } if (k <= 0) continue;
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2], o = bulge(x, y, z), gx = (bulge(x + E, y, z) - o) / E * k, gy = (bulge(x, y + E, z) - o) / E * k, gz = (bulge(x, y, z + E) - o) / E * k, dot = gx * nx + gy * ny + gz * nz;
    if (ci >= 0) data[ci][v] = -k; // tells the shader: bare rock here
    P[v * 3] = x + nx * o * k; P[v * 3 + 1] = y + ny * o * k; P[v * 3 + 2] = z + nz * o * k; moved++;
    let mx = nx - (gx - nx * dot), my = ny - (gy - ny * dot), mz = nz - (gz - nz * dot); const M = Math.hypot(mx, my, mz) || 1; mx /= M; my /= M; mz /= M; N[v * 3] = mx; N[v * 3 + 1] = my; N[v * 3 + 2] = mz;
    if (G) { const h = Math.hypot(mx, mz) || 1; G[v * 4] = mx * 127; G[v * 4 + 1] = mz * 127; G[v * 4 + 2] = mx / h * 127; G[v * 4 + 3] = mz / h * 127; }
  }
  names.forEach((n, q) => { const a = src[q], A = a.array.constructor as new (x: number[]) => THREE.TypedArray; geo.setAttribute(n, new THREE.BufferAttribute(new A(data[q]), a.itemSize, a.normalized)); });
  geo.setIndex(new THREE.BufferAttribute(W.length > 65535 ? new Uint32Array(keep) : new Uint16Array(keep), 1)); return moved;
}

/** Wind-blown sand: metres to add at each cell. `flat` = places that stay level (buildings, pads, lanes), in map px. */
export function dunes(h: Float32Array, sand: (k: number) => boolean, W: FineWin, S: number, sea: number, flat: (x: number, y: number) => number): Float32Array {
  const C = W.cols, R = W.rows, out = new Float32Array(C * R), m = new Float32Array(C * R), t = new Float32Array(C * R), rad = 4;
  for (let k = 0; k < C * R; k++) m[k] = sand(k) ? 1 : 0;
  for (let pass = 0; pass < 2; pass++) { // how deep inside the sand: dunes die out at its rim
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let a = 1; for (let i = Math.max(0, c - rad), e = Math.min(C - 1, c + rad); i <= e; i++) a = Math.min(a, m[r * C + i]); t[r * C + c] = a * 0.5 + m[r * C + c] * 0.5; }
    for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) { let a = 0, n = 0; for (let i = Math.max(0, r - rad), e = Math.min(R - 1, r + rad); i <= e; i++) { a += t[i * C + c]; n++; } m[r * C + c] = sand(r * C + c) ? a / n : 0; }
  }
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const k = r * C + c; if (m[k] <= 0.05) continue; const px = W.x0 + c * W.step, py = W.y0 + r * W.step, x = px * S, z = py * S, wob = noise3(x / 9, 1, z / 9) * 5;
    const big = Math.pow(ridge((x * 0.8 + z * 0.6 + wob) / 7.5, 0, (z * 0.8 - x * 0.6) / 19), 1.6), small = 0.5 + 0.5 * Math.sin((x * 0.8 + z * 0.6 + wob * 0.7) * 2.1 + noise3(x / 3, 7, z / 3) * 4);
    out[k] = step(0.1, 0.8, m[k]) * step(sea + 0.25, sea + 1.1, h[k]) * flat(px, py) * (0.36 * big + 0.05 * small * (0.4 + big));
  }
  return out;
}

type Rock = [x: number, y: number, z: number, size: number, rot: number, tone: number];
/** Boulders and stones: where they lie, near ones in detail, far ones as twenty triangles. Nothing here collides, so they keep off level ground. */
export function rocks(pos: Float32Array, ok: (k: number) => boolean, rip: (k: number) => boolean, cols: number, rows: number, d: number, sea: number, rich: boolean): THREE.Group {
  const grp = new THREE.Group(); grp.name = 'rocks'; const list: Rock[] = [], Y = (k: number) => pos[k * 3 + 1]; let sd = 90210; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647), every = Math.max(1, Math.round(0.5 / d));
  for (let r = 6; r < rows - 6; r += every) for (let c = 6; c < cols - 6; c += every) {
    const k = r * cols + c, y = Y(k); if (y < sea - 0.9 || !(ok(k) || rip(k))) continue;
    const s = Math.hypot(Y(k + 1) - Y(k - 1), Y(k + cols) - Y(k - cols)) / (2 * d); let up = 0; for (const o of [4, -4, 4 * cols, -4 * cols]) if (ok(k + o)) up = Math.max(up, Y(k + o) - y);
    const shore = y < sea + 1.1 ? step(0.12, 0.5, s) : 0, bank = step(0.6, 1.2, s) * (1 - step(2.2, 3.4, s)), foot = up > 2 && s < 0.8 ? 1 : 0, p = rip(k) ? 0.2 : Math.max(shore * 0.17, bank * 0.06, foot * 0.13);
    if (rnd() > p) continue; const big = rnd(), size = (rip(k) ? 0.24 : 0.14) + (rip(k) ? 0.3 : 0.62) * big * big * big;
    list.push([pos[k * 3] + (rnd() - 0.5) * d, y - size * 0.18, pos[k * 3 + 2] + (rnd() - 0.5) * d, size, rnd() * 6.283, rnd()]);
  }
  const geo = (det: number) => { const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position as THREE.BufferAttribute, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const q = 0.78 + 0.42 * noise3(v.x * 1.3 + 9, v.y * 1.3 + 9, v.z * 1.3 + 9) + (det > 1 ? 0.12 * (ridge(v.x * 3 + 5, v.y * 3 + 5, v.z * 3 + 5) - 0.5) : 0); // split flat along a few planes, as limestone breaks
      v.multiplyScalar(q); for (const [a, b, c, e] of [[0.8, 0.5, 0.33, 0.72], [-0.7, 0.1, 0.7, 0.75], [0.1, 0.98, -0.1, 0.62], [-0.2, 0.3, -0.93, 0.78]]) { const o = v.x * a + v.y * b + v.z * c - e; if (o > 0) { v.x -= a * o; v.y -= b * o; v.z -= c * o; } }
      p.setXYZ(i, v.x, v.y * 0.74, v.z); } g.computeVertexNormals(); return g; };
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0, envMapIntensity: 0.55 }), S0 = { value: sea };
  mat.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, { tMsC: MS.col, tMsS: MS.surf, msGain: msUniforms().msGain }); sh.uniforms.uSea = S0;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk, vRn; varying float vRy;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 rkS = vec3(length(instanceMatrix[0].xyz)); vRk = position * rkS + instanceMatrix[3].xyz * 0.37; vRn = normal; vRy = (instanceMatrix * vec4(position, 1.0)).y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRk, vRn; varying float vRy; uniform highp sampler2DArray tMsC, tMsS; uniform vec3 msGain[8]; uniform float uSea; float rkWet, rkR;')
      .replace('#include <map_fragment>', `vec3 rw = pow(abs(vRn), vec3(4.0)); rw /= rw.x + rw.y + rw.z; vec3 rc = (texture(tMsC, vec3(vRk.zy * 0.9, 4.0)).rgb * rw.x + texture(tMsC, vec3(vRk.xz * 0.9, 4.0)).rgb * rw.y + texture(tMsC, vec3(vRk.xy * 0.9, 4.0)).rgb * rw.z) * msGain[4];
  rkR = rw.y > 0.5 ? texture(tMsS, vec3(vRk.xz * 0.9, 4.0)).b : texture(tMsS, vec3((rw.x > rw.z ? vRk.zy : vRk.xy) * 0.9, 4.0)).b;
  float rl = dot(rc, vec3(0.2126, 0.7152, 0.0722)); diffuseColor.rgb *= mix(vec3(rl), rc, 0.4) * 0.66; rkWet = 1.0 - smoothstep(0.15, 0.75, vRy - uSea + (rl - 0.13) * 2.0); diffuseColor.rgb *= 1.0 - 0.58 * rkWet;`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(rkR, 0.22, rkWet);'); };
  mat.customProgramCacheKey = () => 'relief-rock-ms';
  const caps = rich ? [420, 3200] : [160, 1100], D = rich ? [32, 210] : [18, 110], mk = (det: number, cap: number, name: string) => { const m = new THREE.InstancedMesh(geo(det), mat, cap); m.name = name; m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.raycast = () => {}; m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); grp.add(m); return m; };
  const near = mk(rich ? 3 : 2, caps[0], 'rocks_near'), far = mk(1, caps[1], 'rocks_far'), o = new THREE.Object3D(), col = new THREE.Color(), eye = new THREE.Vector3(1e9, 0, 0); far.castShadow = false; const src = new ViewSource(far); // t290
  far.onBeforeRender = (_r, _s, cam) => { if ((cam as THREE.PerspectiveCamera).fov <= 1) return; const e = cam.matrixWorld.elements; if (Math.hypot(e[12] - eye.x, e[14] - eye.z) < 3) return; eye.set(e[12], e[13], e[14]);
    let a = 0, b = 0; for (const [x, y, z, size, rot, tone] of list) { const q = Math.hypot(x - eye.x, z - eye.z); if (q > D[1] || (q > D[1] * 0.4 && size < 0.22)) continue; const nr = q < D[0]; if (nr ? a >= caps[0] : b >= caps[1]) continue;
      o.position.set(x, y, z); o.rotation.set(tone * 2 - 1, rot, (tone * 7 % 1) - 0.5); o.scale.set(size, size * (0.8 + 0.4 * tone), size * (0.75 + 0.5 * (tone * 3 % 1))).multiplyScalar(Math.min(1, (D[1] - q) / 12)); o.updateMatrix(); col.setRGB(1.0 + tone * 0.25, 0.97 + tone * 0.22, 0.88 + tone * 0.2); if (nr) { near.setMatrixAt(a, o.matrix); near.setColorAt(a++, col); } else { o.matrix.toArray(src.m, b * 16); col.toArray(src.c!, b++ * 3); } }
    near.count = a; src.commit(b); near.instanceMatrix.needsUpdate = true; near.instanceColor!.needsUpdate = true; };
  grp.userData.stats = { rocks: list.length }; return grp;
}
