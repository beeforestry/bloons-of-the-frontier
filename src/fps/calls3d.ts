// t219: what you call in from first person, drawn in 3D: drop pods falling on their rockets, the medical canister under its
// parachute, and the orbital barrage (a glowing strip along the lane, then beams walking down it with the simulation).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game, Strike } from '../game/Game';
import { MAC } from '../data/buildings';
import { type GlareSun, loadNuke, Nuke3D, type NukeStage } from './nuke3d';
import { solidPart } from './glbModels';

const PODS = 24, BEAMS = 24, FALL_M = 46, POD_S = 0.7, HEAL_S = 0.7;
const paint = (g: THREE.BufferGeometry, c: number) => { const q = g.index ? g.toNonIndexed() : g, n = q.attributes.position.count, col = new THREE.Color(c), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3)); q.deleteAttribute('uv'); return q; };
/** A one-man pod: blunt heat shield down, ribs, a yellow band (base on y = 0). */
function podGeo() {
  const P: THREE.BufferGeometry[] = [paint(new THREE.CylinderGeometry(0.42, 0.62, 1.5, 10).translate(0, 1.15, 0), 0x59636d), paint(new THREE.CylinderGeometry(0.62, 0.34, 0.4, 10).translate(0, 0.2, 0), 0x23272b),
    paint(new THREE.ConeGeometry(0.42, 0.5, 10).translate(0, 2.15, 0), 0x454e57), paint(new THREE.CylinderGeometry(0.535, 0.55, 0.14, 10).translate(0, 1.25, 0), 0xe2b23a)];
  for (let i = 0; i < 4; i++) P.push(paint(new THREE.BoxGeometry(0.1, 1.1, 0.5).translate(0, 1.1, 0.55).rotateY(i * Math.PI / 2), 0x353c43));
  return mergeGeometries(P)!;
}
/** White canister with a green cross on four sides. */
function kitGeo() {
  const P = [paint(new THREE.CylinderGeometry(0.42, 0.42, 1.1, 14).translate(0, 0.55, 0), 0xe9ece8), paint(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 14).translate(0, 0.06, 0), 0x3a4a40), paint(new THREE.CylinderGeometry(0.45, 0.45, 0.1, 14).translate(0, 1.06, 0), 0x3a4a40)];
  for (let i = 0; i < 4; i++) for (const [w, h] of [[0.34, 0.11], [0.11, 0.34]]) P.push(paint(new THREE.BoxGeometry(w, h, 0.06).translate(0, 0.56, 0.41).rotateY(i * Math.PI / 2), 0x2fae5a));
  return mergeGeometries(P)!;
}
/** The destroyer's nuke, nose up, 6 m: white body, hazard bands, red nose and fins. */
function nukeGeo() {
  const cyl = (r1: number, r0: number, h: number, y: number, c: number) => paint(new THREE.CylinderGeometry(r1, r0, h, 20).translate(0, y, 0), c), P = [cyl(0.72, 0.72, 3.3, 0, 0xe8eae6), cyl(0.68, 0.72, 0.6, 1.95, 0xd23a24), cyl(0.42, 0.68, 0.7, 2.6, 0xd23a24), cyl(0.02, 0.42, 0.7, 3.3, 0xd23a24), cyl(0.36, 0.5, 0.5, -1.9, 0x34383e)];
  for (const y of [-1.0, 1.35]) P.push(cyl(0.745, 0.745, 0.28, y, 0xf0b41c), cyl(0.75, 0.75, 0.07, y - 0.18, 0x222428), cyl(0.75, 0.75, 0.07, y + 0.18, 0x222428));
  for (let i = 0; i < 4; i++) P.push(paint(new THREE.BoxGeometry(0.75, 1.1, 0.07).translate(1.0, -1.35, 0).rotateY(i * Math.PI / 2 + 0.785), 0xd23a24));
  return mergeGeometries(P)!;
}
interface Drop { s: Strike | null; kind: Strike['kind']; x: number; y: number; ang: number; t: number; mesh: THREE.Object3D }

export class Calls3d {
  /** test hook: what is on screen now */
  shown = { pods: 0, strikes: 0, beams: 0 };
  private pods: THREE.InstancedMesh; private jets: THREE.InstancedMesh; private beams: THREE.InstancedMesh; private o = new THREE.Object3D();
  private live: Drop[] = []; private seen = new WeakSet<Strike>(); private kit: THREE.BufferGeometry | null = null;
  private body = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35 });
  private silk = new THREE.MeshLambertMaterial({ color: 0xf0ede2, side: THREE.DoubleSide });
  private nukes: Nuke3D[] = []; private armed = 0;
  constructor(private scene: THREE.Scene, private stage: NukeStage) {
    const glow = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.pods = new THREE.InstancedMesh(podGeo(), this.body, PODS); this.pods.castShadow = true; void solidPart('drop_pod').then((q) => { if (q) { this.pods.geometry = q.geometry; this.pods.material = q.material; } }); // t253
    this.jets = new THREE.InstancedMesh(new THREE.ConeGeometry(0.45, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0), glow(0xffa040, 0.8), PODS);
    this.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0), glow(0xffd08a, 0.75), BEAMS);
    for (const m of [this.pods, this.jets, this.beams]) { m.count = 0; m.frustumCulled = false; m.name = 'call'; m.userData.arcade = true; scene.add(m); }
  }
  private start(s: Strike, S: number, h: (x: number, y: number) => number): Drop {
    const root = new THREE.Group(); root.userData.arcade = true;
    if (s.kind === 'heal') {
      this.kit ??= kitGeo(); const kit = new THREE.Mesh(this.kit, this.body); kit.castShadow = true; root.add(kit);
      const dome = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 6, 0, Math.PI * 2, 0, Math.PI * 0.42).scale(1, 0.7, 1).translate(0, 2.6, 0), this.silk); dome.name = 'chute'; root.add(dome);
      const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([0, 1, 2, 3, 4, 5].flatMap((i) => [new THREE.Vector3(0, 1.1, 0), new THREE.Vector3(Math.cos(i * 1.047) * 1.62, 2.9, Math.sin(i * 1.047) * 1.62)])), new THREE.LineBasicMaterial({ color: 0xd8d4c6 })); dome.add(lines);
    } else { // the strip it will hit, laid over the ground
      const L = MAC.length * S, W = MAC.width * S, g = new THREE.PlaneGeometry(L, W, 40, 3).rotateX(-Math.PI / 2), a = g.attributes.position as THREE.BufferAttribute, c = Math.cos(s.ang), n = Math.sin(s.ang);
      for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), wx = x * c - z * n, wz = x * n + z * c; a.setXYZ(i, wx, h(s.x + wx / S, s.y + wz / S) + 0.12, wz); }
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xff9a3c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); m.name = 'strip'; m.frustumCulled = false; root.add(m);
      root.position.set(s.x * S, 0, s.y * S);
    }
    this.scene.add(root); return { s, kind: s.kind, x: s.x, y: s.y, ang: s.ang, t: s.t, mesh: root };
  }
  private end(d: Drop) {
    this.scene.remove(d.mesh); d.mesh.traverse((o) => { const m = o as THREE.Mesh; if ((o as THREE.Sprite).isSprite) { const q = (o as THREE.Sprite).material; q.map?.dispose(); q.dispose(); return; } if (!m.geometry || m.geometry === this.kit) return; m.geometry.dispose(); if (m.material !== this.body && m.material !== this.silk) (m.material as THREE.Material).dispose(); });
  }
  /** Per frame. `dt` = simulated seconds (0 while paused), `h` = ground height (m) under map px. */
  sync(g: Game, S: number, dt: number, h: (x: number, y: number) => number) {
    const o = this.o; let n = 0;
    for (const u of g.units) if (u.alive && u.dropT > 0 && n < PODS) {
      const k = Math.min(1, u.dropT / POD_S), big = u.data.vehicle ? 2.3 : 1;
      o.position.set(u.x * S, h(u.x, u.y) + k * k * FALL_M, u.y * S); o.rotation.set(0, u.uid, 0); o.scale.setScalar(big); o.updateMatrix(); this.pods.setMatrixAt(n, o.matrix);
      o.scale.set(big, big * (2.4 + Math.sin(g.time * 70 + u.uid) * 0.6), big); o.updateMatrix(); this.jets.setMatrixAt(n++, o.matrix);
    }
    this.pods.count = this.jets.count = this.shown.pods = n; this.pods.instanceMatrix.needsUpdate = this.jets.instanceMatrix.needsUpdate = true;
    for (const s of g.strikes) if (!this.seen.has(s)) { this.seen.add(s); if (s.kind === 'nuke') { const r = new THREE.Mesh(nukeGeo(), this.body), n = new Nuke3D(s, this.stage, S, h, r); r.castShadow = true; this.scene.add(n.root); this.nukes.push(n); } else this.live.push(this.start(s, S, h)); }
    if (!this.armed && g.towers.some((t) => t.t.combat?.nuke)) { this.armed = 1; void loadNuke(this.stage.low, this.stage.renderer); } // somebody has one: have its pictures ready
    this.nukes = this.nukes.filter((n) => { const on = n.step(dt, g.reduceFlash); if (!on) n.dispose(); return on; });
    let b = 0; const beam = (x: number, y: number, r: number, a: number) => { if (b >= BEAMS || a <= 0) return; o.position.set(x * S, h(x, y) - 0.2, y * S); o.rotation.set(0, 0, 0); o.scale.set(r * a, 120, r * a); o.updateMatrix(); this.beams.setMatrixAt(b++, o.matrix); };
    this.live = this.live.filter((d) => {
      d.t += dt;
      if (d.kind === 'heal') {
        const k = Math.max(0, 1 - d.t / HEAL_S), landed = d.t - HEAL_S, ch = d.mesh.getObjectByName('chute')!;
        d.mesh.position.set(d.x * S, h(d.x, d.y) + k * 26, d.y * S); d.mesh.rotation.y += dt * 0.8;
        if (landed > 0) { ch.scale.setScalar(Math.max(0.01, 1 - landed * 2.2)); ch.visible = landed < 0.44; }
        if (landed > 4) d.mesh.scale.setScalar(Math.max(0.01, 1 - (landed - 4) * 2));
        if (d.t > HEAL_S + 4.5) { this.end(d); return false; }
        return true;
      }
      const m = (d.mesh.getObjectByName('strip') as THREE.Mesh).material as THREE.MeshBasicMaterial, N = 7, c = Math.cos(d.ang), sn = Math.sin(d.ang);
      m.opacity = d.t < MAC.delay ? 0.12 + 0.2 * (d.t / MAC.delay) + 0.08 * Math.sin(d.t * 24) : Math.max(0, 0.5 - (d.t - MAC.delay) * 0.45);
      for (let i = 0; i < N; i++) { // the same seven steps the strike's damage takes
        const al = (i / (N - 1) - 0.5) * MAC.length, at = MAC.delay + (i / N) * MAC.sweep, k = d.t - at;
        beam(d.x + c * al, d.y + sn * al, k < 0 ? 0.05 : MAC.width * S * 0.32, k < 0 ? (d.t / MAC.delay) : 1 - k / 0.45);
      }
      if (d.t > MAC.delay + MAC.sweep + 0.7) { this.end(d); return false; }
      return true;
    });
    this.beams.count = this.shown.beams = b; this.beams.instanceMatrix.needsUpdate = true; this.shown.strikes = this.live.length + this.nukes.length;
  }
  /** The newest nuke's light on the world (see Nuke3D.glare). */
  glare(sun: THREE.DirectionalLight, hemi: THREE.HemisphereLight | null | undefined, eye: THREE.Vector3, dim: boolean): GlareSun | null { const n = this.nukes[this.nukes.length - 1]; return n ? n.glare(sun, hemi, eye, dim) : null; }
  /** test hook */ get nuke() { return this.nukes[this.nukes.length - 1] ?? null; }
  dispose() { for (const d of this.live) this.end(d); this.live = []; for (const m of [this.pods, this.jets, this.beams]) { this.scene.remove(m); m.geometry.dispose(); } for (const n of this.nukes) n.dispose(); this.nukes = []; this.kit?.dispose(); this.body.dispose(); this.silk.dispose(); }
}
