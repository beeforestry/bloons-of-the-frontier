// t203: the glowing weak spot sits on a limb, not on the body: a knee of one of the legs (which one changes from enemy to enemy), and it
// moves with that leg. Sculpted models carry their joints in the vertex data, so the spot follows the same motion as the shader in creature.ts;
// models without joints (bosses, old GLBs) get the outermost point of a leg.
import * as THREE from 'three';
import { legPose, type TrooperRig } from './trooper3d';

export interface Limb { p: THREE.Vector3; hip?: THREE.Vector3; code: number; /** t207: a leg on a real skeleton */ rig?: TrooperRig; leg?: 0 | 1 }
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);

/** Limb points of a model. `parts`: geometry + its transform inside the model. */
export function findLimbs(parts: { geometry: THREE.BufferGeometry; matrix?: THREE.Matrix4 }[]): Limb[] {
  const out = new Map<string, Limb>();
  for (const { geometry: g } of parts) {
    const rg = g.userData.rig as TrooperRig | undefined; if (rg) return ([0, 1] as const).map((leg) => ({ p: new THREE.Vector3(...rg.K[leg]), code: 0, rig: rg, leg }));
    const a = g.getAttribute('aRig'), b = g.getAttribute('aRig2'); if (!a || !b) continue;
    for (let i = 0; i < a.count; i++) {
      const code = a.getW(i); if (code < 0.5 || code > 4.5) continue;
      const key = code.toFixed(3) + '|' + a.getX(i).toFixed(2) + '|' + a.getZ(i).toFixed(2); if (out.has(key)) continue;
      const hip = new THREE.Vector3(a.getX(i), a.getY(i), a.getZ(i)), p = new THREE.Vector3(b.getX(i), b.getY(i), b.getZ(i)), sd = Math.sign(hip.z) || 1;
      if (code > 2.5) p.x += 0.1; else { p.y += 0.02; p.z += 0.03 * sd; } // on the knee, not inside it
      out.set(key, { p, hip, code });
    }
  }
  if (out.size) return [...out.values()].sort((a, b) => b.hip!.x - a.hip!.x || a.hip!.z - b.hip!.z).slice(0, 2); // the front pair, always in the player's view
  const box = new THREE.Box3(), v = new THREE.Vector3(), each = (f: () => void) => { for (const { geometry: g, matrix: m } of parts) { const q = g.getAttribute('position'), st = Math.max(1, Math.floor(q.count / 6000)); for (let i = 0; i < q.count; i += st) { v.fromBufferAttribute(q, i); if (m) v.applyMatrix4(m); f(); } } };
  each(() => box.expandByPoint(v)); if (box.isEmpty()) return [];
  const h = box.max.y - box.min.y, cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, best: [Limb | null, Limb | null] = [null, null];
  each(() => { const f = (v.y - box.min.y) / h; if (f < 0.2 || f > 0.36 || v.x < cx - (box.max.x - box.min.x) * 0.12) return; const s = v.z > cz ? 1 : 0, o = best[s]; if (!o || Math.abs(v.z - cz) > Math.abs(o.p.z - cz)) best[s] = { p: v.clone(), code: 0 }; });
  return best.filter((l): l is Limb => !!l);
}

/** Where the limb point is right now in model space (same turns as bofRig). ph = walk phase. */
export function limbPoint(l: Limb, ph: number, broken: boolean, out: THREE.Vector3, step = 0, gait = 1, slope?: readonly [number, number]): THREE.Vector3 {
  if (l.rig) { out.copy(legPose(l.rig, l.leg ?? 0, ph, gait, broken ? 1 : 0, step || undefined, slope).K); out.x += 0.09; return out; } // on the kneecap
  out.copy(l.p); if (!l.hip) return out;
  const sd = Math.sign(l.hip.z) || 1; out.sub(l.hip);
  if (l.code > 2.5) { const s = l.code > 3.25 ? 1 : -1; out.applyAxisAngle(Z, Math.sin(ph + (l.code - 3) * Math.PI * 2) * 0.52 + 0.1).applyAxisAngle(X, -s * 0.03); }
  else { const w = ph + (l.code - 1) * Math.PI * 2, cr = broken ? 1 : 0; out.applyAxisAngle(X, -sd * (0.26 * Math.max(0, Math.cos(w)) - 0.35 * cr)).applyAxisAngle(Y, Math.sin(w) * 0.3 * (1 - cr)); }
  return out.add(l.hip);
}

/** t212: what the weak spot looks like: a swollen, half-see-through sac in a ragged collar of flesh, with three pustules budding off it.
 *  (It was a flat red / yellow diamond.) aSac = 0 collar .. 1 membrane. */
export function weakSac(r: number): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], sac: number[] = [];
  const v = new THREE.Vector3(), push = (g: THREE.BufferGeometry, k: number, f: (p: THREE.Vector3) => void) => {
    const q = g.index ? g.toNonIndexed() : g, a = q.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < a.count; i++) { f(v.fromBufferAttribute(a, i)); a.setXYZ(i, v.x, v.y, v.z); }
    q.computeVertexNormals(); const n = q.attributes.normal; // smooth: average the normals of coincident corners
    const at = new Map<string, THREE.Vector3>(), key = (i: number) => `${a.getX(i).toFixed(4)},${a.getY(i).toFixed(4)},${a.getZ(i).toFixed(4)}`;
    for (let i = 0; i < a.count; i++) { const s = at.get(key(i)) ?? new THREE.Vector3(); s.x += n.getX(i); s.y += n.getY(i); s.z += n.getZ(i); at.set(key(i), s); }
    for (let i = 0; i < a.count; i++) { const s = at.get(key(i))!.clone().normalize(); pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(s.x, s.y, s.z); sac.push(k); }
  };
  const lump = (p: THREE.Vector3) => 1 + 0.1 * Math.sin(p.x * 3.1 / r + 1.3) * Math.sin(p.y * 2.7 / r) + 0.07 * Math.sin(p.z * 4.3 / r + 0.6);
  push(new THREE.IcosahedronGeometry(r, 2), 1, (p) => p.multiplyScalar(lump(p)));
  for (const [x, y, z, s] of [[0.72, 0.5, 0.2, 0.42], [-0.5, 0.62, 0.55, 0.34], [0.1, -0.55, 0.8, 0.38]]) push(new THREE.IcosahedronGeometry(r * s, 1), 1, (p) => p.multiplyScalar(lump(p)).add(new THREE.Vector3(x * r, y * r, z * r)));
  push(new THREE.TorusGeometry(r * 0.84, r * 0.2, 5, 14), 0, (p) => { const a = Math.atan2(p.y, p.x), w = 1 + 0.14 * Math.sin(a * 5) + 0.08 * Math.sin(a * 9 + 1); p.x *= w; p.y *= w; p.applyAxisAngle(X, 1.15); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aSac', new THREE.Float32BufferAttribute(sac, 1));
  return g;
}
/** Membrane: a hot core seen through the middle, a dark blood-red skin toward the rim, veins, a wet highlight. */
export function weakSacMaterial(): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSac; varying float vSac; varying vec3 vSN, vSP, vSO;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvSac = aSac; vSO = position; vSN = normalize(normalMatrix * mat3(instanceMatrix) * normal); vSP = mvPosition.xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vSac; varying vec3 vSN, vSP, vSO;')
      .replace('#include <color_fragment>', `
  float beat = vColor.r; vec3 N = normalize(vSN), V = normalize(-vSP); float f = clamp(dot(N, V), 0.0, 1.0);
  vec3 q = vSO * 62.0; float vein = abs(sin(q.x + 1.7 * sin(q.y * 0.9 + q.z)) + sin(q.y * 1.3 + 1.4 * sin(q.z * 0.8 - q.x)));
  float vn = smoothstep(0.32, 0.05, vein);
  vec3 sacC = mix(vec3(0.30, 0.012, 0.01), vec3(1.0, 0.16, 0.02), smoothstep(0.05, 0.6, f));
  sacC = mix(sacC, vec3(1.5, 0.78, 0.16), pow(f, 3.2)) * beat;
  sacC *= 1.0 - 0.62 * vn * (1.0 - 0.6 * pow(f, 4.0));
  sacC += vec3(1.0, 0.9, 0.75) * pow(max(dot(N, normalize(V + vec3(0.25, 0.85, 0.3))), 0.0), 42.0) * 0.8;
  vec3 skinC = vec3(0.075, 0.03, 0.026) * (0.5 + 0.9 * f) + vec3(0.35, 0.05, 0.01) * beat * (1.0 - f) * 0.35;
  diffuseColor.rgb = mix(skinC, sacC, vSac);`);
  };
  m.customProgramCacheKey = () => 'weakSac';
  return m;
}
