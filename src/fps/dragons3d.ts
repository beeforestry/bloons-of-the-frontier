// t272: Cinderwyrm in first person: the models (dragon3d.ts) put where the match has it (game/dragon.ts), its wing beat and how it leans as it
// flies, its fire, the burning ground, and how it falls when it is shot down.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { DRAKE, landed } from '../game/dragon';
import { Dragon3d, REST, beat, partsOf, type DragonPose, type DragonTpl } from './dragon3d';
import { solidScene } from './glbModels';
import type { Vfx3D } from './vfx3d';

interface One { e: Enemy; m: Dragon3d; u: number; p: DragonPose; bank: number; nose: number; yaw: number; was: number; h: number; dead: number; vy: number; x: number; y: number; z: number; spin: number; fire: number }
const to = (a: number, b: number, k: number) => a + (b - a) * Math.min(1, k), turn = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, k), V = new THREE.Vector3(), D = new THREE.Vector3(), M = new THREE.Vector3();
/** Seconds it lies there before it sinks away, and how long that takes. */
const LIE = 5, SINK = 3;

export class Dragons3d {
  private all = new Map<Enemy, One>(); private tpl: DragonTpl | null = null; private asked = false; /** test hooks */ stats = { puffs: 0, fell: 0 };
  constructor(private scene: THREE.Scene, private vfx: () => Vfx3D, private S: number, private ground: (x: number, y: number) => number, private low: boolean) {}
  get count() { return this.all.size; } get ready() { return !!this.tpl; }
  load() {
    if (this.asked) return; this.asked = true; const a = solidScene('boss_dragon_fly'), b = solidScene('boss_dragon_stand'); if (!a || !b) return;
    void Promise.all([a, b]).then(([f, s]) => { this.tpl = { fly: partsOf(f), stand: partsOf(s) }; }).catch((err) => { this.asked = false; console.warn('dragon', err); });
  }
  /** Place and move one. Returns its weak spot in the world (null while its models are on their way). */
  pose(e: Enemy, g: Game, dt: number, tint: number | null, out: THREE.Vector3): THREE.Vector3 | null {
    this.load(); if (!this.tpl) return null; let o = this.all.get(e); if (!o) { const m = new Dragon3d(this.tpl); this.scene.add(m.root); this.all.set(e, (o = { e, m, u: Math.random(), p: { ...REST }, bank: 0, nose: 0, yaw: e.ang, was: e.ang, h: e.drgH, dead: -1, vy: 0, x: 0, y: 0, z: 0, spin: 0, fire: 0 })); }
    const S = this.S, d = e.drg, s = d?.s, k = d ? Math.min(1, d.t / d.dur) : 0, p = o.p, down = landed(e), x = e.x * S, z = e.y * S; o.yaw = turn(o.yaw, e.ang, dt * 7); const rate = dt > 0 ? Math.atan2(Math.sin(o.yaw - o.was), Math.cos(o.yaw - o.was)) / dt : 0; o.was = o.yaw;
    const climb = dt > 0 ? (e.drgH - o.h) / dt : 0; o.h = e.drgH; const fast = s === 'run' || s === 'dive', amp = s === 'run' ? 0.25 : s === 'dive' ? (k < 0.25 ? 1 : k > 0.72 ? 1.25 : 0.15) : s === 'rise' ? 1.35 : 1; o.u += dt * (s === 'rise' || s === 'aim' ? 1.7 : s === 'dive' && k > 0.72 ? 2.2 : 1.05);
    const b = beat(o.u, amp); p.land = to(p.land, down || (s === 'dive' && k > 0.84) ? 1 : 0, dt * 7); p.tail += dt * (down ? 1.5 : 2.4); p.sway = to(p.sway, down ? 0.55 : 0.9, dt * 3);
    const rest = { flap: -0.35 + Math.sin(g.time * 1.3) * 0.05, tip: -0.1 }; if (s === 'roar' && d!.t > 0.35) { rest.flap = 0.3 + Math.sin(g.time * 9) * 0.05; rest.tip = 0.2; } else if (s === 'breath') rest.flap = -0.05;
    p.flap = down ? to(p.flap, rest.flap, dt * 6) : to(p.flap, b.flap, dt * 22); p.tip = down ? to(p.tip, rest.tip, dt * 6) : to(p.tip, b.tip, dt * 22);
    // the head: along the fire, up for the roar, else a look about
    const burn = s === 'run' || s === 'breath', fa = burn || s === 'tell' || s === 'aim' ? g.drakes.fireAt(d!) : e.ang, rel = Math.atan2(Math.sin(fa - o.yaw), Math.cos(fa - o.yaw)); p.yaw = to(p.yaw, burn || s === 'tell' || s === 'aim' ? Math.max(-0.9, Math.min(0.9, rel)) : Math.sin(g.time * 0.7 + e.uid) * 0.28, dt * 6);
    p.pitch = to(p.pitch, s === 'roar' && d!.t > 0.35 ? 0.42 : s === 'run' ? -0.42 : s === 'breath' ? -0.28 : s === 'tell' || s === 'aim' ? 0.25 : 0, dt * 6); p.jaw = to(p.jaw, burn || (s === 'roar' && d!.t > 0.35) ? 1 : s === 'tell' || s === 'aim' ? 0.35 + 0.3 * k : 0.06, dt * 9); p.fire = to(p.fire, burn ? 1 : s === 'tell' || s === 'aim' ? k : s === 'roar' ? 0.4 : 0, dt * 8);
    o.bank = to(o.bank, down ? 0 : Math.max(-0.7, Math.min(0.7, rate * 0.5)), dt * 3); o.nose = to(o.nose, down ? 0 : Math.max(-0.75, Math.min(0.55, climb * 0.045 - (fast ? 0.08 : 0))), dt * 4);
    o.x = x; o.z = z; o.y = this.ground(e.x, e.y) + e.drgH + (down ? 0 : b.lift * 0.55 * amp); const r = o.m.root; r.position.set(o.x, o.y, o.z); r.rotation.order = 'YZX'; r.rotation.set(o.bank, -o.yaw, o.nose); r.scale.setScalar(DRAKE.k * (e.scaleMul || 1)); if (s === 'roar' && d!.t > 0.45 && !g.reduceFlash) r.position.x += Math.sin(g.time * 61) * 0.05;
    o.m.set(p); o.m.tint(tint); if (burn && dt > 0) this.blow(o, e, g, fa, dt); return o.m.heart(out);
  }
  /** The stream: from its mouth to where the match has the fire landing. */
  private blow(o: One, e: Enemy, g: Game, a: number, dt: number) {
    const S = this.S, run = e.drg!.s === 'run', far = run ? DRAKE.ahead : DRAKE.reach * 0.82, q = Math.random, fx = this.vfx(); o.m.mouth(M); const tx = e.x + Math.cos(a) * far, ty = e.y + Math.sin(a) * far; D.set(tx * S, this.ground(tx, ty) + 0.3, ty * S).sub(M); const L = Math.max(4, D.length()); D.divideScalar(L);
    o.fire += dt * (this.low ? 34 : 85); while (o.fire >= 1) {
      o.fire--; this.stats.puffs++; const life = 0.42 + q() * 0.16, v = (L / life) * (0.85 + q() * 0.25), j = 0.11; V.set(D.x + (q() - 0.5) * j * 2, D.y + (q() - 0.5) * j, D.z + (q() - 0.5) * j * 2);
      const ago = (q() - 0.95) * Math.min(0.2, dt) * v + 0.4; fx.emit('fire', { x: M.x + V.x * ago, y: M.y + V.y * ago, z: M.z + V.z * ago, /* (between two frames it kept coming) */ vx: V.x * v, vy: V.y * v, vz: V.z * v, life, s0: 1.7, s1: 3.4 + q() * 1.8, rot: q() * 6.28, spin: (q() - 0.5) * 5, a: 0.95 });
      if (q() < 0.3) { const t = L * (0.55 + q() * 0.5); fx.emit('smoke', { x: M.x + D.x * t, y: M.y + D.y * t + 0.6, z: M.z + D.z * t, vx: (q() - 0.5) * 2, vy: 1.6 + q() * 1.4, vz: (q() - 0.5) * 2, life: 1.3 + q(), s0: 1.2, s1: 4.2, rot: q() * 6.28, spin: q() - 0.5, a: 0.3, r: 0.2, g: 0.18, b: 0.17 }); }
      if (q() < 0.35) { const t = L * q(); fx.emit('glow', { x: M.x + D.x * t, y: M.y + D.y * t, z: M.z + D.z * t, vx: (q() - 0.5) * 7, vy: 1 + q() * 5, vz: (q() - 0.5) * 7, life: 0.5 + q() * 0.6, s0: 0.13, s1: 0.03, grav: 3, r: 1, g: 0.55, b: 0.15 }); }
    }
    for (let i = 0; i < 7; i++) { const t = 0.3 + i * 0.62 + q() * 0.4, w = 0.75 + i * 0.24; fx.emit('glow', { x: M.x + D.x * t, y: M.y + D.y * t, z: M.z + D.z * t, life: 0.05, s0: w * 1.5, s1: w * 1.7, r: 1, g: 0.62 - i * 0.03, b: 0.2, a: 0.85 }); }
  }
  /** Once a frame: the burning ground, and the dragons that are no longer in the match. `shot` = it was killed (else it has simply gone). */
  sweep(g: Game, live: Set<Enemy>, dt: number, cam: THREE.Vector3, shot: (e: Enemy) => boolean) {
    const S = this.S; if (!g.paused) for (const f of g.drakes.flames) { const x = f.x * S, z = f.y * S; if ((x - cam.x) ** 2 + (z - cam.z) ** 2 < 110 * 110) { const y = this.ground(f.x, f.y), q = Math.random; this.vfx().burning(-9000 - f.id, x, y, z, 1.5 * f.k); if (q() < dt * (this.low ? 3 : 8) * f.k) { const a = q() * 6.28, d = q() * 2; this.vfx().emit('fire', { x: x + Math.cos(a) * d, y: y + 0.5, z: z + Math.sin(a) * d, vx: 0, vy: 1.4 + q(), vz: 0, life: 0.6 + q() * 0.3, s0: 0.9, s1: 2.1, rot: q() * 6.28, spin: q() - 0.5, a: 0.8 * f.k }); } } }
    for (const [e, o] of this.all) {
      if (live.has(e)) { o.dead = -1; continue; } if (o.dead < 0) { if (!shot(e)) { this.gone(e, o); continue; } o.dead = 0; o.vy = 1.5; o.spin = (Math.random() < 0.5 ? -1 : 1) * 1.1; this.stats.fell++; }
      // shot down: the wings go slack, it drops nose first, digs in and lies still; then the ground takes it
      o.dead += dt; const gh = this.ground(o.x / S, o.z / S), r = o.m.root, p = o.p; if (o.y > gh + 0.05) { o.vy -= 9 * dt; o.y = Math.max(gh, o.y + o.vy * dt); o.x += Math.cos(o.yaw) * 7 * dt; o.z += Math.sin(o.yaw) * 7 * dt; o.yaw += o.spin * dt; o.bank = to(o.bank, o.spin * 0.7, dt * 2); o.nose = to(o.nose, -0.5, dt * 2); if (o.y <= gh) { o.dead = Math.max(o.dead, 0.01); for (let i = 0; i < 14; i++) { const a = i * 0.45; this.vfx().emit('dust', { x: o.x + Math.cos(a) * 2, y: gh + 0.4, z: o.z + Math.sin(a) * 2, vx: Math.cos(a) * 6, vy: 1.5, vz: Math.sin(a) * 6, life: 1.3, s0: 1.6, s1: 5, rot: a, a: 0.5, r: 0.55, g: 0.47, b: 0.36, drag: 2 }); } g.noise('h_smash', o.x / S, o.z / S, { lift: 0.5 }); } }
      else { o.bank = to(o.bank, o.spin * 0.22, dt * 4); o.nose = to(o.nose, 0, dt * 5); }
      p.land = to(p.land, 0, dt * 3); p.flap = to(p.flap, o.y > gh + 0.1 ? 0.75 : -0.42, dt * 4); p.tip = to(p.tip, o.y > gh + 0.1 ? 0.4 : -0.15, dt * 4); p.jaw = to(p.jaw, 0.5, dt * 2); p.fire = to(p.fire, 0, dt * 3); p.sway = to(p.sway, 0.15, dt * 2); p.pitch = to(p.pitch, -0.2, dt * 2); o.m.set(p); const sink = Math.max(0, o.dead - LIE) / SINK; r.position.set(o.x, o.y - sink * 5, o.z); r.rotation.set(o.bank, -o.yaw, o.nose); if (sink >= 1) this.gone(e, o);
    }
  }
  hide(e: Enemy) { const o = this.all.get(e); if (o) this.gone(e, o); }
  private gone(e: Enemy, o: One) { o.m.dispose(); this.all.delete(e); }
  dispose() { for (const [e, o] of this.all) this.gone(e, o); }
}
