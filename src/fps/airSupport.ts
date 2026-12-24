// t212: streak rewards in the 3D world: the gunship that circles over whoever called it (its own model, rotors, searchlight, tracers and
// sound), the ring where mortar shells are about to land, and the recon sweep's marks on every monster, seen through walls.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Gunship, Medals } from '../overrun/medals';
import { STREAK } from '../overrun/medals';
import type { Enemy } from '../entities/Enemy';

const tint = (g: THREE.BufferGeometry, hex: number) => { const c = new THREE.Color(hex), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
/** Body of revolution along +x from [x, radius] pairs, squashed by (ky, kz). */
const hull = (p: [number, number][], ky: number, kz: number) => new THREE.LatheGeometry(p.map(([x, r]) => new THREE.Vector2(Math.max(0.001, r), x)), 20).rotateZ(-Math.PI / 2).scale(1, ky, kz);
/** The gunship, nose along +x, metres: an original design (slim tandem cockpit, stub wings with rocket pods, chin gun, tail fan). */
function shipGeo(): THREE.BufferGeometry {
  const O = 0x4b5240, D = 0x2c3028, K = 0x15181a, box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, rx = 0) => tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).translate(x, y, z), c);
  const parts = [
    tint(hull([[-3.2, 0.34], [-2.4, 0.62], [-1, 0.92], [0.6, 0.95], [1.9, 0.8], [2.9, 0.52], [3.6, 0.2], [3.75, 0]], 1, 0.82), O),
    tint(hull([[-8.4, 0.13], [-7.6, 0.2], [-3, 0.4], [-2.4, 0.5]], 1, 0.8).translate(0, 0.35, 0), O), // tail boom
    tint(hull([[0.2, 0], [0.6, 0.42], [1.6, 0.5], [2.5, 0.3], [2.8, 0]], 1, 0.8).translate(0.2, 0.62, 0), 0x18272e), // canopy
    tint(hull([[-2.4, 0.1], [-1.9, 0.42], [0.1, 0.46], [0.5, 0.2]], 0.8, 1.1).translate(0, 1.05, 0), D), // engines
    box(0.9, 0.09, 4.6, -0.5, -0.05, 0, O), ...[-1.55, 1.55].map((z) => tint(new THREE.CylinderGeometry(0.24, 0.24, 1.5, 14).rotateZ(Math.PI / 2).translate(-0.3, -0.34, z), D)), ...[-2.3, 2.3].map((z) => tint(new THREE.CylinderGeometry(0.07, 0.07, 1.7, 8).rotateZ(Math.PI / 2).translate(-0.2, -0.1, z), 0x9a9a8c)),
    box(1.1, 1.5, 0.12, -8.3, 1.05, 0, O), box(0.7, 0.08, 2.1, -7.4, 0.45, 0, O), tint(new THREE.CylinderGeometry(0.12, 0.16, 0.8, 10).translate(-0.7, 1.6, 0), K),
    tint(new THREE.SphereGeometry(0.3, 12, 8).translate(2.5, -0.55, 0), K), ...[-0.07, 0.07].map((z) => tint(new THREE.CylinderGeometry(0.045, 0.045, 1.3, 8).rotateZ(Math.PI / 2).translate(3.1, -0.62, z), K)),
    ...[-1, 1].flatMap((s) => [tint(new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6).rotateZ(Math.PI / 2).translate(0.2, -1.35, s * 0.85), K), box(0.07, 0.75, 0.07, 1, -1, s * 0.72, K, s * 0.35), box(0.07, 0.75, 0.07, -0.9, -1, s * 0.72, K, s * 0.35)]),
  ];
  const g = mergeGeometries(parts)!; g.computeVertexNormals(); return g;
}
interface Ship { g: THREE.Group; rotor: THREE.Object3D; tail: THREE.Object3D; light: THREE.Mesh; flash: number }

export interface AirHost { scene: THREE.Scene; S: number; h(x: number, y: number): number; beam(a: THREE.Vector3, b: THREE.Vector3, col: number, w: number, dur: number): void; ey(e: Enemy): number; audio(): { ctx: AudioContext; out: AudioNode } | null; low: boolean }
export class AirSupport {
  private ships: Ship[] = []; private geo: THREE.BufferGeometry | null = null; private marks: THREE.Points | null = null; private ring: THREE.Group | null = null; private t = 0;
  private snd: { src: AudioBufferSourceNode; rot: GainNode; gun: GainNode; pan: StereoPannerNode } | null = null; private a = new THREE.Vector3(); private b = new THREE.Vector3();
  /** what is on screen now (tests) */
  shown = { ships: 0, marks: 0, ring: false, tracers: 0 };
  constructor(private h: AirHost) {}
  private make(): Ship {
    this.geo ??= shipGeo(); const g = new THREE.Group(); g.name = 'gunship';
    const body = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.25, envMapIntensity: 0.8 })); body.castShadow = true; g.add(body);
    const blade = tint(new THREE.BoxGeometry(5.6, 0.04, 0.34).translate(2.8, 0, 0), 0x1b1d1e), rotor = new THREE.Group(); for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(blade, new THREE.MeshLambertMaterial({ vertexColors: true })); m.rotation.y = i * Math.PI / 2; rotor.add(m); }
    const disc = new THREE.Mesh(new THREE.CircleGeometry(5.7, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x20262a, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide })); rotor.add(disc); rotor.position.set(-0.7, 2.02, 0); g.add(rotor);
    const tail = new THREE.Group(); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.03), new THREE.MeshLambertMaterial({ color: 0x1b1d1e })); m.rotation.z = i * Math.PI / 3; tail.add(m); } tail.position.set(-8.3, 1.2, 0.2); g.add(tail);
    for (const [z, c] of [[-2.35, 0xff3a2a], [2.35, 0x3aff6a]] as const) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: c, toneMapped: false })); l.position.set(-0.2, 0.05, z); g.add(l); }
    // searchlight: a soft cone from the chin down to where it looks (unit length along -y, stretched each frame)
    const cone = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0), n = cone.attributes.position.count, al = new Float32Array(n * 3); for (let i = 0; i < n; i++) al.fill(1 + cone.attributes.position.getY(i), i * 3, i * 3 + 3); cone.setAttribute('color', new THREE.BufferAttribute(al, 3));
    const light = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xfff0c8, vertexColors: true, transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); light.name = 'gunship_light'; light.frustumCulled = false; this.h.scene.add(light);
    this.h.scene.add(g); return { g, rotor, tail, light, flash: 0 };
  }
  private drop(s: Ship) { this.h.scene.remove(s.g, s.light); s.light.geometry.dispose(); s.g.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { if (m.geometry !== this.geo) m.geometry.dispose(); (m.material as THREE.Material).dispose(); } }); (s.light.material as THREE.Material).dispose(); }
  update(dt: number, M: Medals, foes: readonly Enemy[], cam: THREE.Camera, paused: boolean) {
    this.t += paused ? 0 : dt;
    while (this.ships.length > M.ships.length) this.drop(this.ships.pop()!); while (this.ships.length < M.ships.length) this.ships.push(this.make());
    this.shown.ships = M.ships.length; let near = Infinity, gun = false;
    M.ships.forEach((s, i) => { const at = this.fly(this.ships[i], s, paused ? 0 : dt), d = at.distanceTo(cam.position); if (d < near) near = d; gun ||= s.on; });
    this.sound(M.ships.length && !paused ? near : Infinity, gun, M.ships.length ? this.ships[0].g.position : null, cam);
    this.mark(M.mark); this.recon(M.reconT > 0 ? foes : null, M.reconT);
  }
  private fly(v: Ship, s: Gunship, dt: number): THREE.Vector3 {
    const { S, h } = this.h, G = STREAK.gunship, age = G.dur - s.t, off = Math.max(0, 1 - age / 2.2, 1 - s.t / 2.4), r = G.orbitM + off * off * 70; // comes in from far away and leaves the same way
    const x = s.x * S + Math.cos(s.a) * r, z = s.y * S + Math.sin(s.a) * r, y = Math.max(h(s.x, s.y), h(x / S, z / S)) + G.altM + off * 10 + Math.sin(this.t * 1.3) * 0.4;
    if (v.g.userData.init) v.g.position.lerp(this.a.set(x, y, z), 1 - Math.exp(-Math.max(dt, 1e-3) * 8)); else { v.g.position.set(x, y, z); v.g.userData.init = true; }
    v.g.rotation.set(0.24, -(s.a + Math.PI / 2), -0.1 - off * 0.12, 'YXZ'); // banks into its circle, nose a little down
    v.rotor.rotation.y += dt * 34; v.tail.rotation.z += dt * 40;
    const tx = s.on ? s.tx : s.x, ty = s.on ? s.ty : s.y, to = this.b.set(tx * S, h(tx, ty) + 0.4, ty * S), from = v.g.localToWorld(this.a.set(2.6, -0.8, 0)), L = from.distanceTo(to);
    v.light.position.copy(from); v.light.scale.set(L * 0.13, L, L * 0.13); v.light.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize()); (v.light.material as THREE.MeshBasicMaterial).opacity = 0.17 * (1 - off);
    if (s.on && dt > 0) { v.flash -= dt; for (let k = 0; v.flash <= 0 && k < 3; k++) { v.flash += G.every / 2; const q = () => (Math.random() - 0.5) * 2.2; this.h.beam(from.clone(), to.clone().add(new THREE.Vector3(q(), 0, q())), 0xffb040, 0.09, 0.14); this.shown.tracers++; } }
    return v.g.position;
  }
  /** Rotor wash (noise chopped 13 times a second) and the chin gun, louder the closer it is. */
  private sound(d: number, gun: boolean, at: THREE.Vector3 | null, cam: THREE.Camera) {
    try {
      if (d === Infinity) { if (this.snd) { this.snd.rot.gain.value = this.snd.gun.gain.value = 0; this.snd.src.stop(); this.snd = null; } return; }
      if (!this.snd) {
        const b = this.h.audio(); if (!b) return; const { ctx: c, out } = b, buf = c.createBuffer(1, c.sampleRate, c.sampleRate), q = buf.getChannelData(0); for (let i = 0; i < q.length; i++) q[i] = Math.random() * 2 - 1;
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true; const lp = c.createBiquadFilter(), bp = c.createBiquadFilter(), chop = c.createGain(), rat = c.createGain(), rot = c.createGain(), gn = c.createGain(), pan = c.createStereoPanner(); lp.type = 'lowpass'; lp.frequency.value = 260; bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.6;
        for (const [g, f] of [[chop, 13], [rat, 21]] as [GainNode, number][]) { const o = c.createOscillator(), k = c.createGain(); o.type = 'sawtooth'; o.frequency.value = f; k.gain.value = 0.5; g.gain.value = 0.5; o.connect(k); k.connect(g.gain); o.start(); src.addEventListener('ended', () => o.stop()); }
        rot.gain.value = gn.gain.value = 0; src.connect(lp); lp.connect(chop); chop.connect(rot); src.connect(bp); bp.connect(rat); rat.connect(gn); rot.connect(pan); gn.connect(pan); pan.connect(out); src.start(); this.snd = { src, rot, gun: gn, pan };
      }
      const k = Math.min(1, 16 / Math.max(8, d)); this.snd.rot.gain.value += (k * 0.9 - this.snd.rot.gain.value) * 0.15; this.snd.gun.gain.value += ((gun ? k * 0.35 : 0) - this.snd.gun.gain.value) * 0.5;
      if (at) this.snd.pan.pan.value = Math.max(-0.8, Math.min(0.8, this.a.copy(at).applyMatrix4(cam.matrixWorldInverse).x / 18));
    } catch { /* sound is best-effort */ }
  }
  /** Red ring and a flare's column of light where shells will fall. */
  private mark(m: [number, number, number] | null) {
    this.shown.ring = !!m; if (!m) { if (this.ring) this.ring.visible = false; return; }
    if (!this.ring) {
      const mat = (o: number) => new THREE.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false }), g = this.ring = new THREE.Group(); g.name = 'mortar_mark';
      const R = STREAK.mortar.spread + 1; g.add(new THREE.Mesh(new THREE.RingGeometry(R - 0.22, R, 56).rotateX(-Math.PI / 2), mat(0.75)), new THREE.Mesh(new THREE.RingGeometry(0.3, 0.55, 24).rotateX(-Math.PI / 2), mat(0.9)), new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.2, 26, 10, 1, true).translate(0, 13, 0), mat(0.45)));
      for (const a of [0, 1, 2, 3]) g.add(new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.16).rotateX(-Math.PI / 2).translate(R - 0.9, 0, 0).rotateY(a * Math.PI / 2), mat(0.75))); this.h.scene.add(g);
    }
    const { S, h } = this.h; this.ring.visible = true; this.ring.position.set(m[0] * S, h(m[0], m[1]) + 0.22, m[1] * S); this.ring.rotation.y = this.t * 0.7; const k = 1 + 0.05 * Math.sin(this.t * 9); this.ring.scale.set(k, 1, k);
  }
  private recon(foes: readonly Enemy[] | null, left: number) {
    if (!foes) { if (this.marks) this.marks.visible = false; this.shown.marks = 0; return; }
    if (!this.marks) {
      const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d')!; x.lineJoin = 'round'; for (const [w, s] of [[11, 'rgba(0,0,0,.55)'], [6, '#ff4a34']] as [number, string][]) { x.lineWidth = w; x.strokeStyle = s; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.beginPath(); x.moveTo(32 + a * 24, 32 + b * 9); x.lineTo(32 + a * 24, 32 + b * 24); x.lineTo(32 + a * 9, 32 + b * 24); x.stroke(); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3 * 80), 3));
      this.marks = new THREE.Points(g, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 30 * Math.min(2, devicePixelRatio || 1), sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, fog: false, toneMapped: false })); this.marks.renderOrder = 60; this.marks.frustumCulled = false; this.marks.name = 'recon_marks'; this.h.scene.add(this.marks);
    }
    const P = this.marks.geometry.attributes.position as THREE.BufferAttribute; let n = 0; for (const e of foes) if (e.alive && e.hunt && !e.ally && n < 80) P.setXYZ(n++, e.x * this.h.S, this.h.ey(e), e.y * this.h.S);
    P.needsUpdate = true; this.marks.geometry.setDrawRange(0, n); this.marks.visible = n > 0; this.shown.marks = n; (this.marks.material as THREE.PointsMaterial).opacity = Math.min(1, left / 2) * (0.75 + 0.25 * Math.sin(this.t * 6));
  }
  dispose() { while (this.ships.length) this.drop(this.ships.pop()!); this.geo?.dispose(); this.sound(Infinity, false, null, null as unknown as THREE.Camera); for (const o of [this.marks, this.ring]) if (o) { this.h.scene.remove(o); o.traverse((q) => { const m = q as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose?.(); }); } this.marks = this.ring = null; }
}
