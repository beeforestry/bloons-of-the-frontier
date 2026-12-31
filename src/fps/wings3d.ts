// t267: the Hive Gargoyle in first person: its own wing beat, leaning into turns and dives, and one that is shot loses the wings of a side,
// spins to the ground and dies on its back. How it moves comes from game/wings.ts, the same for the map.
import * as THREE from 'three';
import { creatureTime } from './creature';
import { remakeCreature } from './trooper3d';
import type { CreatureOpts } from './creature';
import { fallPose, type Fall, type WingPose } from '../game/wings';

type WingU = { value: THREE.Vector3 };
const BEAT = 46;
/** The tips of its feelers were marked as wings when the model was made: they stay with the head. */
function mend(g: THREE.BufferGeometry) {
  if (g.userData.feelers) return; g.userData.feelers = true; const r = g.getAttribute('aRig') as THREE.BufferAttribute | undefined, p = g.getAttribute('position'); if (!r) return;
  for (let i = 0; i < r.count; i++) if (r.getW(i) < -0.5 && p.getX(i) > 0.45) r.setW(i, 0); r.needsUpdate = true;
}
/** Its own copy of the paint, so its wings beat to their own time. */
export function ownWings(root: THREE.Object3D): WingU[] {
  const out: WingU[] = []; root.traverse((o) => { const m = o as THREE.Mesh, mat = m.material as THREE.Material | undefined; if (!m.isMesh || !mat?.userData.creature) return; mend(m.geometry); const q = remakeCreature(mat.userData.creature as CreatureOpts); m.material = q; out.push(q.userData.wing as WingU); }); return out;
}
export const beatWings = (us: WingU[], beat: number, sweep = 0, amp = 1) => { for (const u of us) u.value.set((beat - creatureTime.value * BEAT) % (Math.PI * 2), sweep, amp); };
/** Lean of the whole body. */
export function leanWings(m: THREE.Object3D, ang: number, w: Pick<WingPose, 'bank' | 'pitch'>) { m.rotation.order = 'YZX'; m.rotation.set(w.bank, -ang, w.pitch); }
export function dropWings(m: THREE.Object3D) { m.traverse((o) => { const q = o as THREE.Mesh; if (q.isMesh) (q.material as THREE.Material).dispose(); }); }

/** The triangles of `src` whose limb code passes; `loose` = nothing in it moves any more. */
function part(src: THREE.BufferGeometry, keep: (code: number) => boolean, loose: boolean): THREE.BufferGeometry | null {
  const rig = src.getAttribute('aRig') as THREE.BufferAttribute | undefined, ix = src.index; if (!rig) return null; const n = (ix ? ix.count : rig.count) / 3, out: number[] = [];
  for (let t = 0; t < n; t++) { const a = ix ? ix.getX(t * 3) : t * 3; if (keep(rig.getW(a))) out.push(a, ix ? ix.getX(t * 3 + 1) : a + 1, ix ? ix.getX(t * 3 + 2) : a + 2); }
  if (!out.length) return null; const g = new THREE.BufferGeometry(); for (const [k, v] of Object.entries(src.attributes)) g.setAttribute(k, v); g.setIndex(out);
  if (loose) { const r = rig.clone(); for (let i = 0; i < r.count; i++) r.setW(i, 0); g.setAttribute('aRig', r); } g.computeBoundingSphere(); return g;
}
interface Piece { geo: THREE.BufferGeometry; mat: THREE.Material; local: THREE.Matrix4 }
interface Kit { body: Piece[]; wing: Piece[]; at: THREE.Vector3 }
interface One { f: Fall; body: THREE.Group; wing: THREE.Group; us: WingU[]; drip: number }

export class WingFalls3d {
  private kits = new Map<string, Kit>(); private live = new Map<number, One>();
  constructor(private scene: THREE.Scene, /** metres per map px */ private S: number, private ground: (x: number, y: number) => number) {}
  private kit(tpl: THREE.Object3D, lost: number): Kit | null {
    const key = tpl.uuid + lost; let k = this.kits.get(key); if (k) return k; k = { body: [], wing: [], at: new THREE.Vector3() }; const box = new THREE.Box3(); tpl.updateMatrixWorld(true); const gone = (c: number) => (lost > 0 ? c < -1.5 : c < -0.5 && c > -1.5);
    tpl.traverse((o) => { const m = o as THREE.Mesh; if (!m.isMesh) return; const mat = m.material as THREE.Material; if (!mat.userData.creature) return; mend(m.geometry); const b = part(m.geometry, (c) => !gone(c), false), w = part(m.geometry, gone, true), local = m.matrixWorld.clone(); if (b) k!.body.push({ geo: b, mat, local });
      if (w) { k!.wing.push({ geo: w, mat, local }); const p = w.getAttribute('position'), v = new THREE.Vector3(), ix = w.index!; for (let i = 0; i < ix.count; i++) box.expandByPoint(v.fromBufferAttribute(p, ix.getX(i)).applyMatrix4(local)); } });
    if (!k.body.length || !k.wing.length) return null; box.getCenter(k.at); this.kits.set(key, k); return k;
  }
  /** False = this model can't be taken apart (an older file): it breaks as before. `k` = how large it is drawn. */
  start(f: Fall, tpl: THREE.Object3D, k: number): boolean {
    const kit = this.kit(tpl, f.lost); if (!kit) return false; const us: WingU[] = [];
    const make = (ps: Piece[], off?: THREE.Vector3) => { const g = new THREE.Group(); for (const p of ps) { const mat = remakeCreature(p.mat.userData.creature as CreatureOpts); us.push(mat.userData.wing as WingU); if (f.burn) { mat.color.setHex(0x3a2c22); } const m = new THREE.Mesh(p.geo, mat); m.matrixAutoUpdate = false; m.matrix.copy(p.local); if (off) m.matrix.premultiply(new THREE.Matrix4().makeTranslation(-off.x, -off.y, -off.z)); m.frustumCulled = false; m.castShadow = true; g.add(m); } g.scale.setScalar(k); this.scene.add(g); return g; };
    this.live.set(f.seq, { f, body: make(kit.body), wing: make(kit.wing, kit.at), us, drip: 0 }); return true;
  }
  /** `trail` is asked now and then where a falling one is; metres. */
  sync(list: readonly Fall[], dt: number, trail: (x: number, y: number, z: number, burn: boolean) => void) {
    for (const [id, o] of this.live) if (!list.includes(o.f)) { for (const g of [o.body, o.wing]) { this.scene.remove(g); dropWings(g); } this.live.delete(id); }
    const S = this.S; for (const o of this.live.values()) {
      const p = fallPose(o.f, S), gh = this.ground(p.x, p.y), k = o.body.scale.x; o.body.rotation.order = 'YZX'; o.body.rotation.set(p.roll, -p.yaw, p.pitch); o.body.position.set(p.x * S, gh + p.h + 0.22 * k * Math.min(1, o.f.t / o.f.T) - (1 - p.k) * 0.9, p.y * S); beatWings(o.us, p.beat, 0, 1.25);
      const w = p.wing; o.wing.rotation.order = 'YZX'; o.wing.rotation.set(w.roll, -w.yaw, 0); o.wing.position.set(w.x * S, this.ground(w.x, w.y) + w.h + 0.08 - (1 - w.k) * 0.3, w.y * S);
      if (o.f.t < o.f.T && (o.drip -= dt) <= 0) { o.drip = 0.045; trail(p.x * S, gh + p.h, p.y * S, o.f.burn); }
    }
  }
  get n() { return this.live.size; }
  dispose() { for (const o of this.live.values()) for (const g of [o.body, o.wing]) { this.scene.remove(g); dropWings(g); } this.live.clear(); for (const k of this.kits.values()) for (const p of [...k.body, ...k.wing]) p.geo.dispose(); this.kits.clear(); }
}
