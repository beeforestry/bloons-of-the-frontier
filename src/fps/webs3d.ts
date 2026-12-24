// t217: the Weaver's silk in 3D: flying webs, the strands from its hand to whoever it caught, and the net around them (game/webs.ts).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Webs } from '../game/webs';
import { Unit } from '../entities/Unit';

const SEG = 12, STRANDS = 3, CAP = 700, NETS = 16;
/** Loose rings and lines around a body one metre wide and one tall. */
function net(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [], pt = (a: number, y: number) => { const r = 0.5 * (0.62 + 0.38 * Math.sin(Math.PI * (0.12 + y * 0.8))) * (1 + 0.07 * Math.sin(a * 5 + y * 9)); return new THREE.Vector3(Math.cos(a) * r, y + 0.04 * Math.sin(a * 3 + y * 7), Math.sin(a) * r); };
  for (let i = 0; i < 6; i++) parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, k) => pt((k / 12) * 6.283, 0.06 + i * 0.17)), true), 24, 0.011, 4, true));
  for (let i = 0; i < 9; i++) parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 6 }, (_, k) => pt((i / 9) * 6.283 + k * 0.22 * (i % 2 ? 1 : -1), k * 0.19))), 12, 0.011, 4));
  return mergeGeometries(parts)!;
}
export class Webs3d {
  private line: THREE.InstancedMesh; private nets: THREE.InstancedMesh; private balls: THREE.InstancedMesh; private o = new THREE.Object3D(); private a = new THREE.Vector3(); private b = new THREE.Vector3(); private p = new THREE.Vector3(); private q = new THREE.Vector3(); private n = 0;
  /** test hook */ stats = { strands: 0, nets: 0, shots: 0 };
  constructor(scene: THREE.Scene) {
    const silk = new THREE.MeshLambertMaterial({ color: 0xf2f4fa, emissive: 0xb8c0d0, emissiveIntensity: 0.4, transparent: true, opacity: 0.92 });
    this.line = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2), silk, CAP); this.nets = new THREE.InstancedMesh(net(), silk, NETS); this.balls = new THREE.InstancedMesh(net().translate(0, -0.5, 0), silk, 24);
    for (const m of [this.line, this.nets, this.balls]) { m.count = 0; m.frustumCulled = false; m.name = 'web'; scene.add(m); }
  }
  private strand(A: THREE.Vector3, B: THREE.Vector3, sag: number, k: number, time: number, r0: number, r1 = r0) {
    const L = A.distanceTo(B); this.p.copy(A);
    for (let i = 1; i <= SEG && this.n < CAP; i++) {
      const t = i / SEG, r = r0 + (r1 - r0) * t, w = Math.sin(Math.PI * t), tw = t * 9 + k * 2.09 + time * 2; this.q.lerpVectors(A, B, t); this.q.y -= sag * w; const f = Math.min(0.13, L * 0.02) * w; this.q.x += Math.cos(tw) * f; this.q.y += Math.sin(tw) * f; this.q.z += Math.sin(tw * 0.8) * f;
      this.o.position.copy(this.p).add(this.q).multiplyScalar(0.5); this.o.lookAt(this.q); this.o.scale.set(r, r, this.p.distanceTo(this.q) * 1.04); this.o.updateMatrix(); this.line.setMatrixAt(this.n++, this.o.matrix); this.p.copy(this.q);
    }
  }
  /** `hand` = where the silk leaves a Weaver (world), `h` = ground, `own` = what you steer: you see the strand, not the net around your eyes. */
  sync(w: Webs, S: number, time: number, h: (x: number, y: number) => number, hand: (e: Webs['ties'][number]['src'], out: THREE.Vector3) => void, own: object) {
    this.n = 0; let nets = 0, balls = 0; const { a, b, o } = this;
    for (const t of w.ties) {
      const u = t.tgt instanceof Unit, big = t.tgt instanceof Unit && !!t.tgt.data.vehicle, gy = h(t.tgt.x, t.tgt.y); hand(t.src, a); b.set(t.tgt.x * S, gy + (u ? 1.05 : 1.5), t.tgt.y * S);
      for (let k = 0; k < STRANDS; k++) this.strand(a, b, 0.05 + a.distanceTo(b) * 0.012, k, time, 0.016 + (k ? 0 : 0.012), t.tgt === own ? 0.004 : undefined);
      if (t.tgt !== own && nets < NETS) { o.position.set(b.x, gy, b.z); o.rotation.set(0, time * 0.2, 0); const s = u ? (big ? 3.4 : 1.15) : 2.7; o.scale.set(s, u ? (big ? 2.2 : 1.8) : 3, s); o.updateMatrix(); this.nets.setMatrixAt(nets++, o.matrix); }
    }
    for (const s of w.shots) {
      hand(s.src, a); b.set(s.x * S, s.src.hunt ? s.z : h(s.x, s.y) + 1.4, s.y * S); this.strand(a, b, 0.1, 0, time * 4, 0.022);
      if (balls < 24) { o.position.copy(b); o.rotation.set(time * 9, time * 7, 0); o.scale.setScalar(0.75); o.updateMatrix(); this.balls.setMatrixAt(balls++, o.matrix); }
    }
    this.line.count = this.n; this.nets.count = nets; this.balls.count = balls; this.stats = { strands: this.n, nets, shots: balls };
    for (const m of [this.line, this.nets, this.balls]) if (m.count) m.instanceMatrix.needsUpdate = true;
  }
}
