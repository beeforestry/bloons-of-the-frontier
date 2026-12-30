// t214: the swordsman in first person: what the buttons mean while a blade is in your hands, the arms and shield you see, the streak the
// edge leaves behind, the ring of steel, and the knights and blades of everybody else. The rules live in systems/Melee.ts.
import * as THREE from 'three';
import type { Game } from '../game/Game';
import type { Enemy } from '../entities/Enemy';
import { Unit } from '../entities/Unit';
import { SWINGS, bladeAt, idleMelee, type SwingKind } from '../data/melee';
import { isHammer, isKnight, MELEE, type MeleeEv } from '../systems/Melee';
import { fpArm } from '../data/arms';
import { standH } from '../data/terrain';
import { FpMelee } from './fpMelee';
import { Knight3D, longswordMesh } from './knight3d';
import type { Sparks } from './impactFx';

/** The bright streak a moving edge leaves: a ribbon through the last places of the blade. */
export class BladeTrail {
  static N = 18; readonly mesh: THREE.Mesh; private at: Float32Array; private n = 0; private age: Float32Array; private pos: THREE.BufferAttribute; private col: THREE.BufferAttribute;
  constructor(readonly life = 0.16, private tint = 0xeaf6ff) {
    const N = BladeTrail.N, g = new THREE.BufferGeometry(); this.at = new Float32Array(N * 6); this.age = new Float32Array(N);
    this.pos = new THREE.BufferAttribute(new Float32Array(N * 6), 3); this.col = new THREE.BufferAttribute(new Float32Array(N * 8), 4); this.pos.setUsage(THREE.DynamicDrawUsage); this.col.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('color', this.col); const ix: number[] = []; for (let i = 0; i < N - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 6; this.mesh.name = 'blade_trail';
  }
  /** `on`: the blade is cutting right now, from `base` to `tip`. */
  update(dt: number, on: boolean, base: THREE.Vector3, tip: THREE.Vector3) {
    const N = BladeTrail.N, A = this.at, g = this.mesh.geometry; let keep = 0;
    for (let i = 0; i < this.n; i++) { const a = this.age[i] + dt; if (a > this.life) continue; if (keep !== i) A.copyWithin(keep * 6, i * 6, i * 6 + 6); this.age[keep++] = a; } this.n = keep;
    if (on) { if (this.n === N) { A.copyWithin(0, 6, N * 6); this.age.copyWithin(0, 1, N); this.n--; } const o = this.n * 6; A[o] = base.x; A[o + 1] = base.y; A[o + 2] = base.z; A[o + 3] = tip.x; A[o + 4] = tip.y; A[o + 5] = tip.z; this.age[this.n++] = 0; }
    this.mesh.visible = this.n > 1; if (!this.mesh.visible) return;
    const p = this.pos.array as Float32Array, c = this.col.array as Float32Array, r = ((this.tint >> 16) & 255) / 255, gr = ((this.tint >> 8) & 255) / 255, b = (this.tint & 255) / 255;
    for (let i = 0; i < this.n; i++) {
      const o = i * 6, k = 1 - this.age[i] / this.life; for (let j = 0; j < 3; j++) { p[o + j] = A[o + j] * 0.45 + A[o + 3 + j] * 0.55; p[o + 3 + j] = A[o + 3 + j]; } // only the outer half of the blade glints
      for (const [v, a] of [[0, 0], [1, 0.5]] as const) { const q = (i * 2 + v) * 4; c[q] = r; c[q + 1] = gr; c[q + 2] = b; c[q + 3] = a * k * k; }
    }
    g.setDrawRange(0, (this.n - 1) * 6); this.pos.needsUpdate = this.col.needsUpdate = true;
  }
  clear() { this.n = 0; this.mesh.visible = false; }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
}

export interface MeleeHost {
  g: Game; scene: THREE.Scene; camera: THREE.Camera; root: HTMLElement; touch: boolean; S: number; low: boolean;
  obj(): unknown;
  /** view kick (rad/s) and hit-stop */ punch(pitch: number, yaw: number): void; stop(big: boolean): void;
  hit(e: Enemy, kill: boolean): void; splat(e: Enemy): void; sparks(): Sparks | null; /** a ring of dust */ dust(at: THREE.Vector3, r: number): void;
  /** take the gun out of / back into your hands */ reload(): void;
}
type Body = { k: Knight3D; trail: BladeTrail; lod: 0 | 1; seen: number; x: number; y: number; v: number };

export class MeleeKit {
  /** soldiers: sword out instead of the gun */ drawn = false;
  /** blows asked for (the sim reacts when it goes up) and what the last one was */ n = 0; k = 0;
  /** guard held by mouse / thumb / trigger */ private holds = new Set<string>(); private fp: FpMelee | null = null; private trail = new BladeTrail(0.13);
  private bodies = new Map<Unit, Body>(); private fallen = new Map<number, Knight3D>(); private blades = new Map<Unit, { m: THREE.Object3D; trail: BladeTrail }>(); private frame = 0; private wheelT = 0; private shown = -1; private bar: HTMLElement | null = null;
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private inv = new THREE.Matrix4();
  stats = { swings: 0, cuts: 0, kills: 0, blocks: 0, parries: 0, deflects: 0, sounds: 0 };
  constructor(private h: MeleeHost) {}
  private get u(): Unit | null { const o = this.h.obj(); return o instanceof Unit ? o : null; }
  get knight() { const u = this.u; return !!u && isKnight(u); }
  /** t257: a warhammer instead of a sword? */
  get hammer() { const u = this.u; return !!u && isHammer(u); }
  /** Is a blade in your hands? */
  get on(): boolean { const u = this.u; return !!u && !u.data.vehicle && !u.garrison && (isKnight(u) ? this.h.g.melee.armed(u) : this.drawn); }
  /** Can this one draw a sword? (every survivor on foot who isn't a knight already) */
  get canDraw(): boolean { const u = this.u; return !!u && !!this.h.g.overrun && !u.data.vehicle && !u.garrison && !isKnight(u); }
  /** t221: a musket with a bayonet in your hands? */
  get bayonet(): boolean { const u = this.u; return !!u && !u.garrison && !u.data.vehicle && fpArm(u.t(this.h.g)) === 'musket'; }
  stab() { if (!this.bayonet) return false; this.n++; this.k = 2; return true; }
  get guarding() { return this.on && this.holds.size > 0; }

  blow(k: 0 | 1 | 2 | 3) { if (!this.on) return; this.n++; this.k = k; }
  guard(id: string, down: boolean) { if (down) this.holds.add(id); else this.holds.delete(id); }
  letGo() { this.holds.clear(); }
  wheel(dy: number) { const t = performance.now(); if (t - this.wheelT < 160) return; this.wheelT = t; this.blow(dy < 0 ? 1 : 2); } // like Chivalry: up overhead, down stab
  toggle(on = !this.drawn) { if (!this.canDraw || on === this.drawn) return false; this.drawn = on; this.letGo(); this.h.g.fpAudio?.shot(on ? 'draw' : 'scope'); this.h.reload(); return true; }
  /** what goes to the sim with every order */
  ctl() { const on = this.on; if (!on && this.bayonet) return { atk: this.n, atkK: 2 }; return on ? { atk: this.n, atkK: this.k, guard: this.guarding, ...(this.canDraw ? { sword: true } : {}) } : this.canDraw ? { sword: false } : {}; }
  get sig() { return this.on ? this.n * 2 + (this.guarding ? 1 : 0) : this.bayonet ? this.n * 2 : -1; }

  /** The arms for the camera (null = no blade in hand). */
  arms(): FpMelee | null {
    this.fp?.dispose(); this.fp = null; this.trail.clear(); if (!this.on) return null;
    return (this.fp = new FpMelee(this.hammer ? 'paladin' : this.knight ? 'knight' : 'soldier', { rank: this.u ? this.h.g.unitTier(this.u.data.id) : 0 }));
  }
  /** Your own arms, once per frame. */
  view(dt: number, v: number, sprint: number, bob: number, slow: number) {
    const u = this.u, f = this.fp; if (!f || !u) { this.trail.clear(); return; }
    const m = u.mel ?? idleMelee(this.knight ? 1 : -1);
    f.update(dt * slow, m, { portrait: innerWidth < innerHeight, v, sprint, bob });
    if (!this.trail.mesh.parent) { this.h.camera.add(this.trail.mesh); this.trail.mesh.layers.set(1); }
    f.group.updateWorldMatrix(true, true); this.inv.copy(this.h.camera.matrixWorld).invert();
    f.base.getWorldPosition(this.b).applyMatrix4(this.inv); f.tip.getWorldPosition(this.a).applyMatrix4(this.inv);
    this.trail.update(dt * slow, !!m.swing && m.phase === 1 && m.swing !== 'bash', this.b, this.a);
  }

  /** What happened since the last frame: sound, sparks, blood, the jolt in your hands. */
  events() {
    const g = this.h.g, me = this.u, S = this.h.S, list = g.melee.ev; if (!list.length) return; g.melee.ev = []; let cuts = 0, kills = 0, big = false;
    for (const e of list) {
      const own = e.u === me; this.sound(e, own);
      if (e.t === 'cut' && e.e) { this.h.splat(e.e); if (own) { cuts++; this.h.hit(e.e, !!e.kill); if (e.kill) kills++; if (e.e.data.boss || e.e.ov.brute) big = true; } }
      else if (e.t === 'block' || e.t === 'parry' || e.t === 'deflect') {
        const a = Math.atan2(e.y - e.u.y, e.x - e.u.x), far = own ? 0.75 : 0.55, p = this.a.set(e.u.x * S + Math.cos(a) * far, standH(g.map, e.u.x, e.u.y) + (own ? 1.35 : 1.25), e.u.y * S + Math.sin(a) * far);
        if (!g.reduceFlash || e.t !== 'block') this.h.sparks()?.burst(p, this.b.set(Math.cos(a), 0.25, Math.sin(a)).normalize(), new THREE.Vector3(-Math.cos(a), 0, -Math.sin(a)), this.h.low ? 'low' : 'medium', g.reduceFlash);
        if (own) { if (e.t === 'parry') this.stats.parries++; else if (e.t === 'deflect') this.stats.deflects++; else this.stats.blocks++; this.h.punch(e.t === 'parry' ? 0.35 : 0.7, (Math.random() - 0.5) * 0.9); if (e.t === 'parry') this.h.stop(false); }
      } else if (e.t === 'swing' && own) { this.stats.swings++; const s = e.kind; this.h.punch(s === 'over' ? -0.5 : s === 'stab' ? 0.12 : 0, s === 'slashR' ? 0.55 : s === 'slashL' ? -0.55 : 0); } // the view leans into the blow
      else if (e.t === 'slam') { // t257: the hammer meets the ground
        const p = this.a.set(e.x * S, standH(g.map, e.x, e.y) + 0.12, e.y * S), d = own ? 0 : me ? Math.hypot(e.x - me.x, e.y - me.y) * S : 99; if (!g.reduceFlash) this.h.sparks()?.burst(p, this.b.set(0, 1, 0), new THREE.Vector3(0, -1, 0), this.h.low ? 'low' : 'medium', false); this.h.dust(p, 2.2); if (d < 12) this.h.punch(own ? 1.5 : 0.9 * (1 - d / 12), (Math.random() - 0.5) * 0.5); if (own) this.h.stop(false);
      }
      else if (e.t === 'break' && own) this.h.punch(1.6, 0.6);
    }
    if (cuts) { this.stats.cuts += cuts; this.stats.kills += kills; this.h.stop(big || kills > 2); this.h.punch(0.12 * Math.min(4, cuts), 0); }
  }
  private sound(e: MeleeEv, own: boolean) {
    const n = e.t === 'swing' ? 'swing' : e.t === 'slam' ? 'slam' : e.t === 'cut' ? (isHammer(e.u) ? 'thump' : 'slice') : e.t === 'block' ? 'clang' : e.t === 'parry' || e.t === 'deflect' ? 'parry' : e.t === 'break' ? 'shatter' : e.t === 'mend' ? 'draw' : 'clang';
    this.stats.sounds++; if (own) this.h.g.fpAudio?.shot(n, e.t === 'swing' && (e.kind === 'over' || e.kind === 'stab') ? 1.25 : 1); else this.h.g.sfx3d(n, e.x, e.y, 1.3);
  }

  // ------------------------------------------------------------------ everybody else
  begin() { this.frame++; }
  /** Somebody's own fighter in survival: always drawn with his whole body, however far. */
  private solo(u: Unit) { return u.data.id === 'knight' || (isHammer(u) && !!this.h.g.overrun); }
  /** Draws `u` as a knight. False = too far for his own body: the crowd model will do. */
  body(u: Unit, dt: number, yaw: number, ex: number, ey: number): boolean {
    const S = this.h.S, d = Math.hypot(u.x - ex, u.y - ey) * S; if (d > 70 && !this.solo(u)) return false;
    let b = this.bodies.get(u); const lod = this.h.low || d > 22 ? 1 : 0;
    if (!b && this.bodies.size > (this.h.low ? 6 : 12) && !this.solo(u)) return false;
    if (!b || (b.lod === 1 && !this.h.low && d < 16) || (b.lod === 0 && d > 30)) { if (b) { b.k.root.removeFromParent(); b.k.dispose(); } const k = new Knight3D(lod, isHammer(u) ? 'paladin' : 'knight'); this.h.scene.add(k.root); b = { k, trail: b?.trail ?? new BladeTrail(), lod, seen: 0, x: u.x, y: u.y, v: 0 }; if (!b.trail.mesh.parent) this.h.scene.add(b.trail.mesh); this.bodies.set(u, b); }
    b.seen = this.frame; const v = dt > 0 ? Math.hypot(u.x - b.x, u.y - b.y) * S / dt : 0; b.v += (Math.min(9, v) - b.v) * Math.min(1, dt * 8); const mv = Math.atan2(u.y - b.y, u.x - b.x); b.x = u.x; b.y = u.y;
    const r = b.k.root; r.visible = true; r.position.set(u.x * S, standH(this.h.g.map, u.x, u.y), u.y * S); r.rotation.y = -yaw;
    const m = u.mel ?? this.act(u); b.k.update({ v: b.v, dir: mv - yaw, dt, m });
    r.updateWorldMatrix(true, true); const tip = r.getObjectByName('blade_tip'), base = r.getObjectByName('blade_base'); if (tip && base) b.trail.update(dt, !!m.swing && m.phase === 1, base.getWorldPosition(this.b), tip.getWorldPosition(this.a));
    return true;
  }
  /** Line Watch troops of the tower defense have no fighter state: their strikes are read off the attack animation. */
  private act(u: Unit) { const m = idleMelee(1); if (u.attackAnim > 0) { m.swing = u.uid % 2 ? 'slashR' : 'over'; m.phase = 1; m.k = 1 - Math.min(1, u.attackAnim / 0.18); } return m; }
  /** A fallen knight. */
  down(pid: number, x: number, y: number, dt: number, kind: 'knight' | 'paladin' = 'knight') {
    const S = this.h.S; let k = this.fallen.get(pid); if (!k) { k = new Knight3D(this.h.low ? 1 : 0, kind); this.h.scene.add(k.root); this.fallen.set(pid, k); }
    k.root.userData.seen = this.frame; k.root.visible = true; k.root.position.set(x * S, standH(this.h.g.map, x, y), y * S); k.root.rotation.y = pid * 1.9 + 0.6; k.update({ v: 0, dir: 0, dt, m: idleMelee(1), down: 1 });
  }
  /** A soldier with his sword drawn: the blade in front of him, following his blows. */
  sword(u: Unit, dt: number, yaw: number) {
    const S = this.h.S; let b = this.blades.get(u); if (!b) { b = { m: longswordMesh(), trail: new BladeTrail() }; this.h.scene.add(b.m, b.trail.mesh); this.blades.set(u, b); }
    b.m.userData.seen = this.frame; b.m.visible = true; const m = u.mel, s = m?.swing ? SWINGS[m.swing] : null, y0 = standH(this.h.g.map, u.x, u.y);
    let a = 0.5, up = 0.95, tilt = 1.15; // at rest: point up, in front of the right shoulder
    if (s && m) { const w = m.phase === 0 ? m.k : m.phase === 1 ? 1 : 1 - m.k; a = m.phase === 1 ? bladeAt(s, m.k) : (m.phase === 0 ? s.from : s.to) * w + 0.5 * (1 - w); tilt = m.swing === 'over' ? (m.phase === 0 ? 1.15 + 1.2 * m.k : m.phase === 1 ? 2.35 - 2.9 * m.k : -0.4 + 1.5 * m.k) : 1.15 * (1 - w) + 0.12 * w; up = m.swing === 'over' ? 1.45 - 0.35 * (m.phase === 1 ? m.k : 0) : 1.15; }
    if (m && m.block > 0) { a = a * (1 - m.block) - 0.25 * m.block; tilt = tilt * (1 - m.block) + 0.9 * m.block; up += 0.25 * m.block; }
    const w = yaw + a, reach = 0.5 + (m?.swing === 'stab' && m.phase === 1 ? 0.45 * Math.sin(m.k * Math.PI) : 0);
    b.m.position.set(u.x * S + Math.cos(w) * reach, y0 + up, u.y * S + Math.sin(w) * reach); // grip; the blade points outwards, raised by `tilt`
    const dir = this.a.set(Math.cos(w) * Math.cos(tilt), Math.sin(tilt), Math.sin(w) * Math.cos(tilt)).normalize(); b.m.quaternion.setFromUnitVectors(this.b.set(0, 1, 0), dir);
    b.trail.update(dt, !!m?.swing && m.phase === 1, this.b.copy(b.m.position).addScaledVector(dir, 0.25), this.a.copy(b.m.position).addScaledVector(dir, 1.05));
  }
  end() {
    for (const [u, b] of this.bodies) if (b.seen !== this.frame) { b.k.root.visible = false; b.trail.clear(); if (!u.alive || this.frame - b.seen > 600) { b.k.root.removeFromParent(); b.k.dispose(); b.trail.dispose(); this.bodies.delete(u); } }
    for (const [p, k] of this.fallen) if (k.root.userData.seen !== this.frame) { k.root.removeFromParent(); k.dispose(); this.fallen.delete(p); }
    for (const [u, b] of this.blades) if (b.m.userData.seen !== this.frame) { b.m.visible = false; b.trail.clear(); if (!u.alive) { b.m.removeFromParent(); b.trail.dispose(); this.blades.delete(u); } }
  }

  // ------------------------------------------------------------------ HUD
  hud(me: HTMLElement | null) {
    const u = this.u, f = this.on ? u?.mel : null, k = f && f.max > 0 ? Math.round((f.hp / f.max) * 100) + (f.broken ? 1000 : 0) : -1;
    if (k === this.shown && (k < 0 || this.bar?.isConnected)) return; this.shown = k;
    if (k < 0) { this.bar?.remove(); this.bar = null; return; }
    if (!this.bar?.isConnected) { this.bar = document.createElement('div'); this.bar.className = 'ps-shield'; this.bar.innerHTML = '<span>🛡</span><i><b></b></i><em></em>'; me?.querySelector('.hp')?.after(this.bar); }
    this.bar!.classList.toggle('broken', !!f!.broken); (this.bar!.querySelector('b') as HTMLElement).style.width = Math.round((f!.hp / f!.max) * 100) + '%'; this.bar!.querySelector('em')!.textContent = f!.broken ? `Broken · kills mend it (${Math.round(MELEE.mend * 100)}%)` : String(Math.round(f!.hp));
  }
  /** The control line for the sword. */
  help(): string { return `<b>Click: ${this.hammer ? 'swing' : 'slash'}</b> (hold: keep swinging, turn with it) · <b>Wheel up: ${this.hammer ? 'ground slam' : 'overhead'} · Wheel down: stab</b> · <b>Right-click: ${this.knight ? 'shield, sends projectiles back' : 'parry'}</b>, just in time = perfect parry · raise it mid wind-up to feint · C ${this.knight ? 'shield bash' : 'gun / sword'}`; }
  state() { const f = this.u?.mel; return { on: this.on, knight: this.knight, drawn: this.drawn, swing: f?.swing ?? null as SwingKind | null, phase: f?.phase ?? 0, k: +(f?.k ?? 0).toFixed(2), block: +(f?.block ?? 0).toFixed(2), hp: Math.round(f?.hp ?? 0), max: f?.max ?? 0, broken: !!f?.broken, arms: !!this.fp, bodies: this.bodies.size, blades: this.blades.size, fallen: this.fallen.size, trail: this.trail.mesh.visible, ...this.stats, sim: this.h.g.melee.stats }; }
  dispose() { this.fp?.dispose(); this.trail.dispose(); for (const b of this.bodies.values()) { b.k.dispose(); b.trail.dispose(); } for (const k of this.fallen.values()) k.dispose(); for (const b of this.blades.values()) { b.m.removeFromParent(); b.trail.dispose(); } this.bodies.clear(); this.fallen.clear(); this.blades.clear(); this.bar?.remove(); }
}
