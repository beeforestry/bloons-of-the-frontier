// t219: what you call in from first person, drawn in 3D: drop pods falling on their rockets, the medical canister under its
// parachute, and the orbital barrage (a glowing strip along the lane, then beams walking down it with the simulation).
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Game, Strike } from '../game/Game';
import { MAC } from '../data/buildings';
import { NUKE } from '../data/abilities';
import { SCALE } from '../core/scale';
import { assetUrl } from '../assetUrl';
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
  constructor(private scene: THREE.Scene) {
    const glow = (c: number, o: number) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.pods = new THREE.InstancedMesh(podGeo(), this.body, PODS); this.pods.castShadow = true; void solidPart('drop_pod').then((q) => { if (q) { this.pods.geometry = q.geometry; this.pods.material = q.material; } }); // t253
    this.jets = new THREE.InstancedMesh(new THREE.ConeGeometry(0.45, 1, 10, 1, true).rotateX(Math.PI).translate(0, -0.5, 0), glow(0xffa040, 0.8), PODS);
    this.beams = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true).translate(0, 0.5, 0), glow(0xffd08a, 0.75), BEAMS);
    for (const m of [this.pods, this.jets, this.beams]) { m.count = 0; m.frustumCulled = false; m.name = 'call'; m.userData.arcade = true; scene.add(m); }
  }
  private start(s: Strike, S: number, h: (x: number, y: number) => number): Drop {
    const root = new THREE.Group(); root.userData.arcade = true;
    if (s.kind === 'nuke') { this.startNuke(root); this.scene.add(root); return { s, kind: s.kind, x: s.x, y: s.y, ang: 0, t: s.t, mesh: root }; }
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
  private tex = new Map<string, THREE.Texture>();
  private picture(n: string) { let t = this.tex.get(n); if (!t) { t = new THREE.TextureLoader().load(assetUrl(`assets/v3/${n}.webp`)); t.colorSpace = THREE.SRGBColorSpace; this.tex.set(n, t); } return t; }
  private startNuke(root: THREE.Group) {
    const add = (o: THREE.Object3D, name: string) => { o.name = name; o.visible = false; o.frustumCulled = false; root.add(o); return o; }, lit = (c: number, side: THREE.Side = THREE.FrontSide) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side, toneMapped: false, fog: false });
    const rocket = new THREE.Mesh(nukeGeo(), this.body); rocket.castShadow = true; add(rocket, 'rocket');
    add(new THREE.Mesh(new THREE.ConeGeometry(0.6, 5, 12, 1, true).rotateX(Math.PI).translate(0, -4.6, 0), lit(0xffa040, THREE.DoubleSide)), 'jet');
    add(new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 72).rotateX(-Math.PI / 2), lit(0xff4a2a, THREE.DoubleSide)), 'aim');
    add(new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), lit(0xfff0c8, THREE.DoubleSide)), 'flash');
    add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 72, 1, true).translate(0, 0.5, 0), lit(0xffc890, THREE.DoubleSide)), 'front');
    for (let i = 0; i < 46; i++) { const m = new THREE.SpriteMaterial({ map: this.picture('fx_puffs').clone(), transparent: true, depthWrite: false, opacity: 0 }); m.map!.repeat.set(0.25, 1); m.map!.offset.set((i % 4) * 0.25, 0); add(new THREE.Sprite(m), 'puff'); }
    const cloud = this.picture('fx_mushroom_side').clone(); cloud.repeat.set(1 / 6, 1 / 4); const c = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloud, transparent: true, depthWrite: false, fog: false, opacity: 0 })); c.center.set(0.5, 0.06); add(c, 'cloud');
  }
  /** The nuke: up off the ship on a pillar of smoke, down on its target, a flash, a front that runs out over the ground, and the cloud. */
  private stepNuke(d: Drop, S: number, h: (x: number, y: number) => number): boolean {
    const s = d.s!, n = s.nuke!, t = d.t, get = (q: string) => d.mesh.getObjectByName(q)!, op = (o: THREE.Object3D, a: number) => { const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial; m.opacity = a; o.visible = a > 0.01 && (!m.map || !!m.map.image); }, gy = h(s.x, s.y), sy = h(n.x, n.y) + 5;
    const at = (q: number) => { // the way it flies: q seconds after the press
      if (q < NUKE.up) { const u = q / NUKE.up; return [n.x * S + u * u * 6, sy + (0.12 * u + 0.88 * u ** 2.6) * 130, n.y * S]; }
      const u = Math.min(1, (q - NUKE.up) / (NUKE.fall - NUKE.up)); return [s.x * S - (1 - u) * 26, gy + (1 - u ** 1.7) * 140, s.y * S];
    }, rocket = get('rocket'), jet = get('jet'), aim = get('aim');
    if (t < NUKE.fall) {
      const [x, y, z] = at(t), [x1, y1, z1] = at(t + 0.02); rocket.visible = true; rocket.position.set(x, y, z); if (Math.hypot(x1 - x, y1 - y, z1 - z) > 1e-3) rocket.quaternion.setFromUnitVectors(this.o.up, new THREE.Vector3(x1 - x, y1 - y, z1 - z).normalize());
      jet.position.copy(rocket.position); jet.quaternion.copy(rocket.quaternion); jet.scale.set(1, 0.8 + Math.sin(t * 90) * 0.25, 1); op(jet, 0.85);
      const R = NUKE.core * SCALE.range * S; aim.position.set(s.x * S, gy + 0.6, s.y * S); aim.scale.setScalar(R * (1.2 - 0.2 * Math.min(1, t))); op(aim, 0.5 + 0.4 * Math.sin(t * 13));
    } else { rocket.visible = jet.visible = aim.visible = false; }
    let i = 0; for (const o of d.mesh.children) if (o.name === 'puff') { // the pillar of smoke, spread along the climb
      const born = (i / 46) * NUKE.up * 0.96, age = t - born - 0.04; i++; if (age < 0 || age > 4) { o.visible = false; continue; } const [x, y, z] = at(born); o.position.set(x + age * 0.8, y - 3 + age * 0.3, z); o.scale.setScalar(4 + 6 * (1 - Math.exp(-age * 1.4))); op(o, 0.8 * Math.min(1, age * 8) * (1 - age / 4));
    }
    const u = (t - NUKE.fall) / NUKE.show, flash = get('flash'), front = get('front'), cloud = get('cloud') as THREE.Sprite; if (u < 0) return true; if (u >= 1) return false;
    const e = t - NUKE.fall, W = 560 * SCALE.sprite * S; flash.position.set(s.x * S, gy + 2, s.y * S); flash.scale.setScalar(W * (0.12 + 0.5 * Math.min(1, e * 2.2))); op(flash, Math.max(0, 1 - e / 0.8) ** 1.5 * (this.dim ? 0.3 : 1));
    front.position.set(s.x * S, gy - 1, s.y * S); front.scale.set(Math.max(0.01, n.r * S), 7, Math.max(0.01, n.r * S)); op(front, Math.max(0, 0.7 - e / 2.2) * (this.dim ? 0.4 : 1));
    const f = Math.min(23, Math.floor(u ** 0.8 * 24.4)), m = cloud.material.map!; m.offset.set((f % 6) / 6, 1 - (Math.floor(f / 6) + 1) / 4); cloud.position.set(s.x * S, gy, s.y * S); cloud.scale.set(W * (0.92 + 0.16 * u), W * (0.92 + 0.16 * u), 1); op(cloud, Math.min(1, (1 - u) * 4)); return true;
  }
  private dim = false;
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
    for (const s of g.strikes) if (!this.seen.has(s)) { this.seen.add(s); this.live.push(this.start(s, S, h)); }
    let b = 0; const beam = (x: number, y: number, r: number, a: number) => { if (b >= BEAMS || a <= 0) return; o.position.set(x * S, h(x, y) - 0.2, y * S); o.rotation.set(0, 0, 0); o.scale.set(r * a, 120, r * a); o.updateMatrix(); this.beams.setMatrixAt(b++, o.matrix); };
    this.live = this.live.filter((d) => {
      d.t += dt;
      if (d.kind === 'nuke') { this.dim = g.reduceFlash; d.t = Math.max(d.t, Math.min(d.s!.t, 50)); const on = this.stepNuke(d, S, h); if (!on) this.end(d); return on; }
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
    this.beams.count = this.shown.beams = b; this.beams.instanceMatrix.needsUpdate = true; this.shown.strikes = this.live.length;
  }
  dispose() { for (const d of this.live) this.end(d); this.live = []; for (const m of [this.pods, this.jets, this.beams]) { this.scene.remove(m); m.geometry.dispose(); } for (const t of this.tex.values()) t.dispose(); this.kit?.dispose(); this.body.dispose(); this.silk.dispose(); }
}
