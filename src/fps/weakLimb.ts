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
export function limbPoint(l: Limb, ph: number, broken: boolean, out: THREE.Vector3, step = 0, gait = 1): THREE.Vector3 {
  if (l.rig) { out.copy(legPose(l.rig, l.leg ?? 0, ph, gait, broken ? 1 : 0, step || undefined).K); out.x += 0.09; return out; } // on the kneecap
  out.copy(l.p); if (!l.hip) return out;
  const sd = Math.sign(l.hip.z) || 1; out.sub(l.hip);
  if (l.code > 2.5) { const s = l.code > 3.25 ? 1 : -1; out.applyAxisAngle(Z, Math.sin(ph + (l.code - 3) * Math.PI * 2) * 0.52 + 0.1).applyAxisAngle(X, -s * 0.03); }
  else { const w = ph + (l.code - 1) * Math.PI * 2, cr = broken ? 1 : 0; out.applyAxisAngle(X, -sd * (0.26 * Math.max(0, Math.cos(w)) - 0.35 * cr)).applyAxisAngle(Y, Math.sin(w) * 0.3 * (1 - cr)); }
  return out.add(l.hip);
}
