// Test diagnostics: deformed foot vertices of the Group 4 creatures, for both the new skin and the previous shader animation.
import * as THREE from 'three';
import { STRIDE, hipDrop, footPath, type TrooperRig } from './trooper3d';

const V3 = THREE.Vector3;
type Vec = THREE.Vector3;
export interface GroundSample {
  kind: string; state: string; root: number; foot: number; lowest: number;
  feet: [number, number]; terrain: number; bindMin: number; scale: number; yOffset: number;
}
type GroundAt = (x: number, z: number) => number;

const cache = new WeakMap<THREE.BufferGeometry, number[]>();
export function m2mFootVertices(m: THREE.SkinnedMesh): number[] {
  const g = m.geometry;
  let list = cache.get(g);
  if (list) return list;
  list = [];
  const si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
  for (let i = 0; i < si.count; i++) {
    let w = 0;
    for (let k = 0; k < 4; k++) {
      const n = m.skeleton.bones[si.getComponent(i, k)]?.name ?? '';
      if (n.startsWith('foot_') || n.startsWith('ball_')) w += sw.getComponent(i, k);
    }
    if (w > 0.5) list.push(i);
  }
  cache.set(g, list);
  return list;
}

function sides(m: THREE.SkinnedMesh, i: number): 0 | 1 {
  const si = m.geometry.getAttribute('skinIndex'), sw = m.geometry.getAttribute('skinWeight');
  let l = 0, r = 0;
  for (let k = 0; k < 4; k++) {
    const n = m.skeleton.bones[si.getComponent(i, k)]?.name ?? '';
    if (n === 'foot_l' || n === 'ball_l') l += sw.getComponent(i, k);
    if (n === 'foot_r' || n === 'ball_r') r += sw.getComponent(i, k);
  }
  return l >= r ? 0 : 1;
}

export function sampleNewGround(m: THREE.SkinnedMesh, state: string, yOffset: number, terrain: number, groundAt: GroundAt): GroundSample {
  m.updateMatrixWorld(true);
  const g = m.geometry, p = new V3();
  const feet: [number, number] = [Infinity, Infinity];
  let lowest = Infinity;
  for (const i of m2mFootVertices(m)) {
    m.getVertexPosition(i, p).applyMatrix4(m.matrixWorld);
    const s = sides(m, i);
    feet[s] = Math.min(feet[s], p.y - groundAt(p.x, p.z));
    lowest = Math.min(lowest, p.y - terrain);
  }
  return { kind: 'm2m', state, root: m.position.y - terrain, foot: Math.min(...feet), lowest, feet, terrain, bindMin: g.boundingBox?.min.y ?? 0, scale: m.scale.y, yOffset };
}

const vec = (a: readonly number[]) => new V3(a[0], a[1], a[2]);
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function basis(u0: Vec, p: Vec): [Vec, Vec, Vec] {
  const u = u0.clone().normalize();
  const y = p.clone().addScaledVector(u, -u.dot(p)).normalize();
  return [u, y, new V3().crossVectors(u, y)];
}
function limbTransform(p: Vec, u0: Vec, p0: Vec, u1: Vec, p1: Vec): Vec {
  const a = basis(u0, p0), b = basis(u1, p1);
  return new V3().addScaledVector(b[0], p.dot(a[0])).addScaledVector(b[1], p.dot(a[1])).addScaledVector(b[2], p.dot(a[2]));
}
const rotY = (v: Vec, a: number) => { const c = Math.cos(a), s = Math.sin(a); return new V3(v.x * c + v.z * s, v.y, -v.x * s + v.z * c); };

/** CPU copy of the previous leg shader (trooper3d.ts), limited to foot vertices. */
export function sampleOldGround(m: THREE.Mesh, index: number, state: string, terrain: number, groundAt: GroundAt): GroundSample | null {
  const mat = m.material as THREE.Material;
  const rig = (mat.userData.creature?.skin?.rig ?? m.geometry.userData.rig) as TrooperRig | undefined;
  const g = m.geometry, pos = g.getAttribute('position'), sk = g.getAttribute('aSk');
  const im = m as THREE.InstancedMesh;
  if (!rig || !sk || !im.isInstancedMesh) return null;
  im.updateMatrixWorld(true);
  const M = new THREE.Matrix4();
  im.getMatrixAt(index, M);
  M.premultiply(im.matrixWorld);
  const walk = g.getAttribute('aWalk'), gait = g.getAttribute('aGait'), step = g.getAttribute('aStep');
  const ph = (mat.userData.walkU?.value ?? 0) + (walk ? walk.getX(index) : 0);
  const go = gait ? gait.getX(index) : 0;
  const D = step && step.getY(index) > 0.01 ? step.getY(index) : STRIDE;
  const T = step ? step.getX(index) * go : 0;
  const slv = rotY(new V3(step ? step.getZ(index) : 0, 0, step ? step.getW(index) - 1 : 0), T);
  const sl: [number, number] = [slv.x, slv.z];
  const cyc = ph / 6.2831853;
  const st = clamp(0.8 / D, 0.19, 0.6), run = clamp((0.6 - st) / 0.3);
  const sway = new V3(0, mix(0, 1, go) * (-rig.drop - 0.05 * run + mix(0.026, -0.035, run) * Math.cos((cyc - st * 0.5) * 12.5663706)) - hipDrop(rig, sl, go), 0.022 * Math.cos((cyc - st * 0.5) * 6.2831853) * go);
  const swing = Math.cos(cyc * 6.2831853) * go, hipY = rig.H[0][1];

  const legs = ([0, 1] as const).map(i => {
    const R = i === 0, sd = R ? 1 : -1;
    let t = cyc + (R ? 0 : 0.5); t -= Math.floor(t);
    const H0 = vec(rig.H[i]), K0 = vec(rig.K[i]), A0 = vec(rig.A[i]);
    // The classic foot path, with the unpitched position recovered below.
    const path = footPath(rig, t, D);
    const cp = Math.cos(path.pitch), sp = Math.sin(path.pitch);
    const px = path.pitch < 0 ? rig.ball : -rig.heel;
    const x = path.x + px * cp - px + rig.ha * sp;
    const y = path.y - rig.ha * cp + px * sp + rig.ha;
    const H = H0.clone().add(sway).add(new V3(0.03 * sd * swing, 0, 0));
    const A = A0.clone().lerp(new V3(H0.x + x, y, H0.z * 0.8), go);
    A.y += sl[0] * A.x + sl[1] * A.z;
    const l1 = H0.distanceTo(K0), l2 = K0.distanceTo(A0), u = A.clone().sub(H);
    const d = Math.min(H.distanceTo(A), (l1 + l2) * 0.998);
    u.normalize(); A.copy(H).addScaledVector(u, d);
    const u0 = A0.clone().sub(H0).normalize();
    const k0 = K0.clone().sub(H0); k0.addScaledVector(u0, -k0.dot(u0)).normalize();
    const k1 = new V3(1, 0, 0.1 * sd); k1.addScaledVector(u, -k1.dot(u)).normalize();
    k0.lerp(k1, go).normalize();
    const c = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
    const K = H.clone().addScaledVector(u, c).addScaledVector(k0, Math.sqrt(Math.max(0, l1 * l1 - c * c)));
    const pole0 = new V3(rig.fd[i][0], 0, rig.fd[i][2]).normalize(), head = new V3(1, 0, 0.14 * sd).normalize();
    const pole = pole0.clone().lerp(head, go).normalize();
    const fd = vec(rig.fd[i]).lerp(new V3(head.x * cp, sp, head.z * cp), go).normalize();
    const fu = vec(rig.fu[i]).lerp(new V3(-head.x * sp, cp, -head.z * sp), go);
    fd.y += sl[0] * fd.x + sl[1] * fd.z; fd.normalize();
    fu.x -= sl[0] * fu.y; fu.z -= sl[1] * fu.y;
    return { H0, K0, A0, H, K, A, pole0, pole, fd, fu, i };
  });

  let list = cache.get(g);
  if (!list) {
    list = [];
    for (let i = 0; i < pos.count; i++) if (Math.abs(sk.getW(i)) > 0.5 && Math.abs(sk.getW(i)) < 1.5 && sk.getZ(i) > 0.5) list.push(i);
    cache.set(g, list);
  }
  const feet: [number, number] = [Infinity, Infinity];
  let lowest = Infinity;
  for (const i of list) {
    const side = sk.getW(i) > 0 ? 0 : 1, L = legs[side];
    const p = new V3(pos.getX(i), pos.getY(i), pos.getZ(i));
    const a = sk.getX(i), b = sk.getY(i), c = sk.getZ(i);
    const up = THREE.MathUtils.smoothstep(p.y, hipY, hipY + 0.42);
    let body = rotY(p, mix(0.07, -rig.twist, up) * swing);
    const ang = -(rig.lean + 0.1 * run + 0.25 * (step ? step.getZ(index) : 0)) * go * up;
    body = new V3(body.x * Math.cos(ang) + body.y * Math.sin(ang), -body.x * Math.sin(ang) + body.y * Math.cos(ang), body.z);
    body.add(sway);
    const out = body.multiplyScalar(Math.max(0, 1 - a - b - c));
    out.addScaledVector(limbTransform(p.clone().sub(L.H0), L.K0.clone().sub(L.H0), L.pole0, L.K.clone().sub(L.H), L.pole).add(L.H), a);
    out.addScaledVector(limbTransform(p.clone().sub(L.K0), L.A0.clone().sub(L.K0), L.pole0, L.A.clone().sub(L.K), L.pole).add(L.K), b);
    out.addScaledVector(limbTransform(p.clone().sub(L.A0), vec(rig.fd[side]), vec(rig.fu[side]), L.fd, L.fu).add(L.A), c);
    const w = rotY(out, -T * (1 - up * Math.max(0, 1 - a - b - c))).applyMatrix4(M);
    feet[side] = Math.min(feet[side], w.y - groundAt(w.x, w.z));
    lowest = Math.min(lowest, w.y - terrain);
  }
  const scale = new V3(); M.decompose(new V3(), new THREE.Quaternion(), scale);
  return { kind: 'previous', state, root: M.elements[13] - terrain, foot: Math.min(...feet), lowest, feet, terrain, bindMin: g.boundingBox?.min.y ?? 0, scale: scale.y, yOffset: 0 };
}

interface SoleData { ids: number[]; pos: Float32Array; bones: Uint16Array; weights: Float32Array; unique: number[] }
const soles = new WeakMap<THREE.BufferGeometry, SoleData>();

/** Precompute the skinned sole in model space once per shared animation bucket. */
export function solePose(m: THREE.SkinnedMesh, out?: Float32Array): Float32Array {
  const g = m.geometry;
  let d = soles.get(g);
  if (!d) {
    const ids = m2mFootVertices(m), pos = g.getAttribute('position'), si = g.getAttribute('skinIndex'), sw = g.getAttribute('skinWeight');
    d = { ids, pos: new Float32Array(ids.length * 3), bones: new Uint16Array(ids.length * 4), weights: new Float32Array(ids.length * 4), unique: [] };
    const unique = new Set<number>();
    ids.forEach((i, j) => {
      d!.pos.set([pos.getX(i), pos.getY(i), pos.getZ(i)], j * 3);
      for (let k = 0; k < 4; k++) {
        const b = si.getComponent(i, k), w = sw.getComponent(i, k);
        d!.bones[j * 4 + k] = b; d!.weights[j * 4 + k] = w;
        if (w !== 0) unique.add(b);
      }
    });
    d.unique = [...unique];
    soles.set(g, d);
  }
  const result = out && out.length === d.pos.length ? out : new Float32Array(d.pos.length);
  const mats = new Map<number, number[]>();
  for (const b of d.unique) mats.set(b, new THREE.Matrix4().multiplyMatrices(m.skeleton.bones[b].matrixWorld, m.skeleton.boneInverses[b]).elements);
  const list: (number[] | undefined)[] = [];
  for (const [b, mat] of mats) list[b] = mat;
  for (let j = 0; j < d.ids.length; j++) {
    const x = d.pos[j * 3], y = d.pos[j * 3 + 1], z = d.pos[j * 3 + 2];
    let ox = 0, oy = 0, oz = 0;
    for (let k = 0; k < 4; k++) {
      const w = d.weights[j * 4 + k];
      if (w === 0) continue;
      const a = list[d.bones[j * 4 + k]]!;
      ox += w * (a[0] * x + a[4] * y + a[8] * z + a[12]);
      oy += w * (a[1] * x + a[5] * y + a[9] * z + a[13]);
      oz += w * (a[2] * x + a[6] * y + a[10] * z + a[14]);
    }
    result[j * 3] = ox; result[j * 3 + 1] = oy; result[j * 3 + 2] = oz;
  }
  return result;
}

const groundMatrix = new THREE.Matrix4();
/** Smallest clearance between the current sole vertices and the terrain under each one. */
export function soleClearance(m: THREE.Mesh, pose: Float32Array, groundAt: GroundAt): number {
  groundMatrix.compose(m.position, m.quaternion, m.scale);
  const a = groundMatrix.elements;
  const cx = m.position.x, cz = m.position.z, center = groundAt(cx, cz);
  const slopeX = (groundAt(cx + 0.5, cz) - groundAt(cx - 0.5, cz));
  const slopeZ = (groundAt(cx, cz + 0.5) - groundAt(cx, cz - 0.5));
  let min = Infinity, best = -1;
  for (let i = 0; i < pose.length; i += 3) {
    const x = pose[i], y = pose[i + 1], z = pose[i + 2];
    const wx = a[0] * x + a[4] * y + a[8] * z + a[12];
    const wy = a[1] * x + a[5] * y + a[9] * z + a[13];
    const wz = a[2] * x + a[6] * y + a[10] * z + a[14];
    // Local terrain approximation; the chosen contact point is checked against exact terrain below.
    const h = wy - (center + slopeX * (wx - m.position.x) + slopeZ * (wz - m.position.z));
    if (h < min) { min = h; best = i; }
  }
  if (best < 0) return Infinity;
  const x = pose[best], y = pose[best + 1], z = pose[best + 2];
  const wx = a[0] * x + a[4] * y + a[8] * z + a[12];
  const wy = a[1] * x + a[5] * y + a[9] * z + a[13];
  const wz = a[2] * x + a[6] * y + a[10] * z + a[14];
  return wy - groundAt(wx, wz);
}
